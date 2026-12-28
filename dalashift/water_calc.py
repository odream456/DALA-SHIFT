"""Scientific FAO-56 crop water requirement and irrigation calculator for DalaShift.

Scientific foundation
---------------------
* Reference evapotranspiration (ET0): FAO-56 Penman-Monteith (dalashift.et0), using NASA POWER daily
  meteorology (Tmax, Tmin, RH2M, WS2M, ALLSKY_SFC_SW_DWN).
* Crop evapotranspiration: ETc = Kc x ET0 (FAO-56 single crop coefficient, Eq. 56; Table 12 Kc values;
  Eq. 62 wind/humidity climatic adjustment for Kc_mid and Kc_end).
* Effective precipitation: USDA-SCS monthly method (FAO CROPWAT 8 default), capped at monthly ETc.
* Unit conversions: 1 mm of water over 1 hectare = 10 m3/ha (exact).
* Irrigation delivery: Gross irrigation = Net irrigation / irrigation_efficiency.
  Indicative field application efficiencies follow Brouwer, Prins & Heibloem (1989), FAO Irrigation
  Water Management Training Manual No. 4 (user-editable).

Transparency
------------
All results are MODEL ESTIMATES of crop water requirements, never measured farm water consumption.
Missing field parameters (e.g., soil moisture, lab salinity, measured conveyance losses) are reported
explicitly rather than fabricated.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import pandas as pd

from .crops import CROPS, load_crop_table

MM_TO_M3_PER_HA = 10.0  # 1 mm depth over 10,000 m2 (1 ha) = 10 m3

# Indicative field application efficiencies (FAO Training Manual No. 4, Brouwer et al. 1989; editable)
IRRIGATION_METHODS: dict[str, dict[str, Any]] = {
    "furrow": {
        "efficiency": 0.55,
        "range": (0.45, 0.65),
        "label_en": "Traditional furrow irrigation",
        "label_uz": "Anʼanaviy egatlab sugʻorish",
        "source": "FAO Irrigation Water Management Training Manual No. 4 (Brouwer et al., 1989), indicative 50-60%",
    },
    "laser_furrow": {
        "efficiency": 0.68,
        "range": (0.60, 0.75),
        "label_en": "Laser-levelled furrow irrigation",
        "label_uz": "Lazer tekislangan egatlab sugʻorish",
        "source": "FAO / Central Asia improved surface irrigation literature, indicative 65-72%",
    },
    "sprinkler": {
        "efficiency": 0.75,
        "range": (0.70, 0.82),
        "label_en": "Sprinkler irrigation",
        "label_uz": "Yomgʻirlatib sugʻorish",
        "source": "FAO Irrigation Water Management Training Manual No. 4 (Brouwer et al., 1989), indicative 70-80%",
    },
    "drip": {
        "efficiency": 0.90,
        "range": (0.85, 0.95),
        "label_en": "Drip / micro-irrigation",
        "label_uz": "Tomchilatib sugʻorish",
        "source": "FAO Irrigation Water Management Training Manual No. 4 (Brouwer et al., 1989), indicative 85-95%",
    },
}


def mm_to_m3_per_ha(mm: float) -> float:
    """Convert water depth in millimetres to cubic metres per hectare (1 mm = 10 m3/ha)."""
    return float(mm) * MM_TO_M3_PER_HA


def m3_per_ha_to_field_m3(m3_per_ha: float, area_ha: float) -> float:
    """Scale per-hectare volume (m3/ha) to whole-field volume (m3)."""
    if area_ha <= 0:
        raise ValueError("Field area (ha) must be greater than zero.")
    return float(m3_per_ha) * float(area_ha)


@dataclass(frozen=True)
class WaterCalcInputs:
    crop_key: str
    area_ha: float = 1.0
    irrigation_method: str = "furrow"
    irrigation_efficiency: float | None = None   # optional custom override in (0.1, 1.0]
    et0_factor: float | None = None              # optional override of site ET0 bias factor
    kc_scale: float = 1.0                        # optional multiplier on crop Kc (default 1.0)
    kc_overrides: dict[str, float] | None = None # optional {"kc_ini", "kc_mid", "kc_end"}
    available_soil_water_mm: float | None = None # optional pre-season usable soil water buffer (mm)
    soil_salinity_ece: float | None = None       # optional measured lab ECe (dS/m)


def _salinity_assessment(crop_row: pd.Series, soil_ece: float | None) -> dict[str, Any]:
    threshold = float(crop_row["salinity_ece_threshold_ds_m"])
    sal_class = str(crop_row["salinity_class"])
    sal_source = str(crop_row["salinity_source"])
    if soil_ece is None:
        return {
            "measured": False,
            "soil_ece_ds_m": None,
            "crop_threshold_ds_m": threshold,
            "crop_class": sal_class,
            "status": "unmeasured",
            "leaching_advisory": False,
            "note": "Soil salinity (ECe) not provided. No salinity stress or leaching volume assumed.",
            "source": sal_source,
        }
    if soil_ece <= threshold:
        status = "suitable"
        leaching = False
        note = f"Measured ECe ({soil_ece:.1f} dS/m) is within crop threshold ({threshold:.1f} dS/m)."
    elif soil_ece <= threshold * 1.5:
        status = "marginal"
        leaching = True
        note = (f"Measured ECe ({soil_ece:.1f} dS/m) exceeds crop threshold ({threshold:.1f} dS/m). "
                "Yield reduction and extra leaching water are likely; consult local soil-water ECw tests.")
    else:
        status = "unsuitable"
        leaching = True
        note = (f"Measured ECe ({soil_ece:.1f} dS/m) substantially exceeds crop threshold ({threshold:.1f} dS/m). "
                "High salinity stress risk; consider more salt-tolerant crops.")
    return {
        "measured": True,
        "soil_ece_ds_m": round(float(soil_ece), 2),
        "crop_threshold_ds_m": threshold,
        "crop_class": sal_class,
        "status": status,
        "leaching_advisory": leaching,
        "note": note,
        "source": sal_source,
    }


def calculate_crop_water(
    crop_metrics: dict[str, Any],
    inputs: WaterCalcInputs,
    site_et0_factor: float = 0.80,
    table: pd.DataFrame | None = None,
) -> dict[str, Any]:
    """Calculate seasonal ETc, net irrigation need, and gross irrigation delivery for one crop.

    Parameters
    ----------
    crop_metrics : dict
        Precomputed FAO-56 metrics for this crop at the target climate point (from data/planner.json
        or dalashift.engine.evaluate_crop): must contain etc_mm, peff_mm, need_mm, kc_mid_adj, sow, harvest.
    inputs : WaterCalcInputs
        Field area, irrigation method/efficiency, optional Kc/ET0/soil-water/salinity parameters.
    site_et0_factor : float
        ET0 bias-correction factor already applied when computing crop_metrics (default 0.80).
    """
    if inputs.area_ha <= 0:
        raise ValueError("Field area must be positive (> 0 ha).")
    if inputs.crop_key not in CROPS:
        raise ValueError(f"Unsupported crop key: {inputs.crop_key}")
    if inputs.irrigation_method not in IRRIGATION_METHODS:
        raise ValueError(f"Unknown irrigation method: {inputs.irrigation_method}")

    table = load_crop_table() if table is None else table
    row = table.loc[inputs.crop_key]
    crop = CROPS[inputs.crop_key]

    eff_info = IRRIGATION_METHODS[inputs.irrigation_method]
    eff = float(eff_info["efficiency"] if inputs.irrigation_efficiency is None else inputs.irrigation_efficiency)
    if not (0.10 <= eff <= 1.0):
        raise ValueError("Irrigation efficiency must be between 0.10 and 1.00 (10% to 100%).")

    et0_factor = float(site_et0_factor if inputs.et0_factor is None else inputs.et0_factor)
    if not (0.4 <= et0_factor <= 1.3):
        raise ValueError("ET0 bias factor must be between 0.40 and 1.30.")

    # Scale seasonal ETc transparently if user adjusted Kc or ET0 bias factor relative to baseline
    has_etc = "etc_mm" in crop_metrics and "peff_mm" in crop_metrics
    if has_etc:
        base_etc_mm = float(crop_metrics["etc_mm"])
        base_peff_mm = float(crop_metrics["peff_mm"])
    else:
        base_etc_mm = max(float(crop_metrics["need_m3ha"]) / MM_TO_M3_PER_HA - float(crop.extra_mm), 0.0)
        base_peff_mm = 0.0
    base_kc_weighted = (
        crop.stages[0] * crop.kc_ini
        + crop.stages[1] * 0.5 * (crop.kc_ini + crop.kc_mid)
        + crop.stages[2] * crop.kc_mid
        + crop.stages[3] * 0.5 * (crop.kc_mid + crop.kc_end)
    ) / crop.season_days

    kc_ini = float((inputs.kc_overrides or {}).get("kc_ini", crop.kc_ini)) * inputs.kc_scale
    kc_mid = float((inputs.kc_overrides or {}).get("kc_mid", crop.kc_mid)) * inputs.kc_scale
    kc_end = float((inputs.kc_overrides or {}).get("kc_end", crop.kc_end)) * inputs.kc_scale
    if any(k <= 0 or k > 2.0 for k in (kc_ini, kc_mid, kc_end)):
        raise ValueError("Crop coefficients (Kc) must be in (0, 2.0].")

    adj_kc_weighted = (
        crop.stages[0] * kc_ini
        + crop.stages[1] * 0.5 * (kc_ini + kc_mid)
        + crop.stages[2] * kc_mid
        + crop.stages[3] * 0.5 * (kc_mid + kc_end)
    ) / crop.season_days

    kc_ratio = adj_kc_weighted / base_kc_weighted if base_kc_weighted > 0 else 1.0
    et0_ratio = et0_factor / site_et0_factor if site_et0_factor > 0 else 1.0

    etc_mm = base_etc_mm * kc_ratio * et0_ratio
    implied_et0_mm = etc_mm / adj_kc_weighted if adj_kc_weighted > 0 else 0.0
    peff_mm = min(base_peff_mm, etc_mm)

    soil_buffer_mm = 0.0
    missing_params = []
    if inputs.available_soil_water_mm is not None:
        if inputs.available_soil_water_mm < 0 or inputs.available_soil_water_mm > 300:
            raise ValueError("Available soil water must be between 0 and 300 mm.")
        soil_buffer_mm = float(inputs.available_soil_water_mm)
    else:
        missing_params.append("pre_season_available_soil_water_mm")

    if inputs.soil_salinity_ece is None:
        missing_params.append("measured_soil_salinity_ece")
    if inputs.irrigation_efficiency is None:
        missing_params.append("field_measured_irrigation_efficiency")
    missing_params.append("irrigation_water_salinity_ecw")

    net_mm = max(etc_mm - peff_mm - soil_buffer_mm, 0.0) + float(crop.extra_mm)
    net_m3_ha = mm_to_m3_per_ha(net_mm)
    gross_mm = net_mm / eff
    gross_m3_ha = mm_to_m3_per_ha(gross_mm)

    salinity = _salinity_assessment(row, inputs.soil_salinity_ece)

    return {
        "crop": inputs.crop_key,
        "crop_name_en": str(row["name_en"]),
        "area_ha": round(float(inputs.area_ha), 2),
        "season": {
            "sow": crop_metrics["sow"],
            "harvest": crop_metrics["harvest"],
            "season_days": int(crop.season_days),
            "stages_days": {"ini": crop.stages[0], "dev": crop.stages[1], "mid": crop.stages[2], "late": crop.stages[3]},
        },
        "coefficients": {
            "kc_ini": round(kc_ini, 2),
            "kc_mid": round(kc_mid, 2),
            "kc_mid_adj": round(float(crop_metrics.get("kc_mid_adj", kc_mid)) * kc_ratio, 2),
            "kc_end": round(kc_end, 2),
            "kc_weighted": round(adj_kc_weighted, 3),
            "kc_source": str(row["kc_source"]),
            "kc_status": str(row["kc_status"]),
            "stages_source": str(row["stages_source"]),
            "et0_factor": round(et0_factor, 3),
        },
        "water_balance_mm": {
            "implied_seasonal_et0_mm": round(implied_et0_mm, 1),
            "etc_mm": round(etc_mm, 1),
            "peff_mm": round(peff_mm, 1),
            "soil_water_credit_mm": round(soil_buffer_mm, 1),
            "extra_paddy_mm": round(float(crop.extra_mm), 1),
            "net_irrigation_mm": round(net_mm, 1),
            "gross_irrigation_mm": round(gross_mm, 1),
        },
        "per_hectare_m3": {
            "etc_m3_ha": round(mm_to_m3_per_ha(etc_mm)),
            "peff_m3_ha": round(mm_to_m3_per_ha(peff_mm)),
            "net_m3_ha": round(net_m3_ha),
            "gross_m3_ha": round(gross_m3_ha),
        },
        "whole_field_m3": {
            "net_m3": round(m3_per_ha_to_field_m3(net_m3_ha, inputs.area_ha)),
            "gross_m3": round(m3_per_ha_to_field_m3(gross_m3_ha, inputs.area_ha)),
        },
        "irrigation": {
            "method": inputs.irrigation_method,
            "efficiency": round(eff, 2),
            "efficiency_is_custom": inputs.irrigation_efficiency is not None,
            "source": eff_info["source"],
        },
        "salinity": salinity,
        "missing_parameters": missing_params,
        "assumptions": [
            "FAO-56-based estimated crop water requirement (ETc = Kc x ET0, Allen et al., 1998).",
            f"Unit conversion: 1 mm over 1 ha = {MM_TO_M3_PER_HA:.0f} m3/ha.",
            f"Provisional MERRA-2 ET0 bias factor applied: x{et0_factor:.2f} (requires local calibration/validation).",
            f"Assumed irrigation application efficiency: {eff * 100:.0f}% ({'user-supplied' if inputs.irrigation_efficiency is not None else 'FAO indicative default'}).",
            "Does not include upstream canal conveyance losses or salt-leaching volumes unless measured.",
        ],
        "disclaimer": (
            "FAO-56-based estimated crop water requirement (model estimate). "
            "This is NOT measured water consumption; actual farm water use requires metered or field-measured data, "
            "and both irrigation efficiency and the provisional 0.80 ET0 correction affect delivery estimates."
        ),
    }


def compare_crops_water(
    point_baseline_metrics: dict[str, dict[str, Any]],
    area_ha: float = 1.0,
    irrigation_method: str = "furrow",
    irrigation_efficiency: float | None = None,
    site_et0_factor: float = 0.80,
    soil_salinity_ece: float | None = None,
    crop_keys: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Compute and sort water requirements across multiple crops for side-by-side comparison."""
    table = load_crop_table()
    keys = crop_keys if crop_keys is not None else [k for k in point_baseline_metrics if k in CROPS]
    results = []
    for k in keys:
        res = calculate_crop_water(
            point_baseline_metrics[k],
            WaterCalcInputs(
                crop_key=k,
                area_ha=area_ha,
                irrigation_method=irrigation_method,
                irrigation_efficiency=irrigation_efficiency,
                soil_salinity_ece=soil_salinity_ece,
            ),
            site_et0_factor=site_et0_factor,
            table=table,
        )
        res["fits_climate"] = bool(point_baseline_metrics[k].get("fits", True))
        res["heat_risk"] = str(point_baseline_metrics[k].get("heat_risk", "low"))
        results.append(res)
    return sorted(results, key=lambda r: r["per_hectare_m3"]["net_m3_ha"])
