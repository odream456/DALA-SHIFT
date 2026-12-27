"""Farm & field registration model, validation, Green Spark sample demo farm, and history-aware
multi-scenario 5-year rotation planning (Economic Priority, Water Efficiency, Soil Sustainability).

Preserves all existing dalashift.planner rules and extends them cleanly with:
* Validated farmer field profiles (area, region, coordinates, crop history, optional soil tests,
  water budget, irrigation method, configurable priorities — never hardcoded quotas).
* History-aware continuity checks entering Year 1 (e.g. if previous 2 years were cotton, Year 1
  cannot be cotton under the max-2-consecutive-cotton rule).
* Scenario C (Soil Sustainability) maximizing EcoScore while obeying all agronomic and water rules.
* Clearly labelled illustrative sample farm for competition judges (simulated field inputs paired
  with real NASA POWER / SMAP / HLS data for Karshi_field1).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from .baseline import compare, evaluate_usual
from .crops import CROPS, load_crop_table
from .ecoscore import compute_ecoscore
from .planner import (
    T,
    _plan_dict,
    enumerate_sequences,
    evaluate,
    evaluate_plan,
    least_harmful,
    load_planner_config,
    load_rules,
    make_context,
)
from .water_calc import IRRIGATION_METHODS

VALID_SOIL_TYPES = ("unknown", "sandy", "loam", "silt_loam", "clay_loam", "clay")

# Uzbekistan regions mapped to the nearest available NASA POWER station in data/points.csv
UZBEKISTAN_REGIONS: dict[str, dict[str, Any]] = {
    "Kashkadarya": {"uz": "Qashqadaryo", "en": "Kashkadarya", "station": "Karshi_field1", "district": "Karshi", "lat": 38.92, "lon": 65.62},
    "Fergana": {"uz": "Fargʻona", "en": "Fergana", "station": "Fergana_field1", "district": "Fergana", "lat": 40.49, "lon": 71.63},
    "Khorezm": {"uz": "Xorazm", "en": "Khorezm", "station": "Urgench_field1", "district": "Urgench", "lat": 41.49, "lon": 60.49},
    "Karakalpakstan": {"uz": "Qoraqalpogʻiston", "en": "Karakalpakstan", "station": "Nukus_field1", "district": "Nukus", "lat": 42.70, "lon": 59.65},
    "Syrdarya": {"uz": "Sirdaryo", "en": "Syrdarya", "station": "Gulistan_field1", "district": "Gulistan", "lat": 40.45, "lon": 68.60},
    "Navoi": {"uz": "Navoiy", "en": "Navoi", "station": "Navoi_field1", "district": "Navoi", "lat": 40.10, "lon": 65.40},
    "Samarkand": {"uz": "Samarqand", "en": "Samarkand", "station": "Navoi_field1", "district": "Navoi", "lat": 39.65, "lon": 66.96},
    "Bukhara": {"uz": "Buxoro", "en": "Bukhara", "station": "Navoi_field1", "district": "Navoi", "lat": 39.77, "lon": 64.43},
    "Jizzakh": {"uz": "Jizzax", "en": "Jizzakh", "station": "Gulistan_field1", "district": "Gulistan", "lat": 40.12, "lon": 67.84},
    "Tashkent": {"uz": "Toshkent", "en": "Tashkent", "station": "Gulistan_field1", "district": "Gulistan", "lat": 41.30, "lon": 69.24},
    "Namangan": {"uz": "Namangan", "en": "Namangan", "station": "Fergana_field1", "district": "Fergana", "lat": 41.00, "lon": 71.67},
    "Andijan": {"uz": "Andijon", "en": "Andijan", "station": "Fergana_field1", "district": "Fergana", "lat": 40.78, "lon": 72.34},
    "Surkhandarya": {"uz": "Surxondaryo", "en": "Surkhandarya", "station": "Karshi_field1", "district": "Karshi", "lat": 37.94, "lon": 67.57},
}


@dataclass
class FieldProfile:
    field_name: str
    region: str
    district: str
    area_ha: float
    lat: float
    lon: float
    water_budget_m3_ha: float = 8000.0
    irrigation_method: str = "furrow"
    irrigation_efficiency: float | None = None
    previous_crops: list[str] = field(default_factory=list)   # oldest -> most recent (0-5 entries)
    soil_type: str = "unknown"                                # optional
    soil_salinity_ece: float | None = None                    # optional lab ECe (dS/m)
    soil_organic_matter_pct: float | None = None              # optional lab OM (%)
    must_cotton_years: int = 0                                # farmer-configurable (0-5)
    must_wheat_years: int = 0                                 # farmer-configurable (0-5)
    max_fresh_years: int = 2
    priority: str = "balanced"                                # profit | water | soil_sustainability | balanced
    is_demo: bool = False


# Clearly labelled ILLUSTRATIVE / SIMULATED sample farm for Green Spark 2026 competition judges.
SAMPLE_DEMO_FARM: dict[str, Any] = {
    "id": "demo-beshkent-karshi",
    "field_name": "Beshkent Illustrative Field (Simulated Demo)",
    "field_name_uz": "Beshkent namuna dalasi (Simulyatsiya — Demo)",
    "region": "Kashkadarya",
    "district": "Karshi",
    "station_id": "Karshi_field1",
    "area_ha": 25.0,
    "lat": 38.919,
    "lon": 65.620,
    "water_budget_m3_ha": 8000.0,
    "irrigation_method": "furrow",
    "previous_crops": ["cotton", "winter_wheat", "cotton"],
    "soil_type": "loam",
    "soil_salinity_ece": 3.2,          # illustrative lab reading (moderate salinity)
    "soil_organic_matter_pct": 1.1,    # illustrative lab reading
    "must_cotton_years": 0,
    "must_wheat_years": 0,
    "max_fresh_years": 2,
    "priority": "soil_sustainability",
    "is_demo": True,
    "data_label": "Illustrative / Simulated Demo Field (paired with real NASA POWER, SMAP & HLS records for Karshi_field1)",
    "data_label_uz": "Namuna / Simulyatsiya qilingan dala (Karshi_field1 uchun haqiqiy NASA POWER, SMAP va HLS maʼlumotlari bilan)",
}


def validate_field_profile(profile: FieldProfile) -> list[str]:
    """Validate field registration inputs. Returns a list of human-readable error strings (empty = valid)."""
    errors: list[str] = []
    if not profile.field_name or not profile.field_name.strip():
        errors.append("Field name is required.")
    if profile.area_ha <= 0 or profile.area_ha > 100_000:
        errors.append("Field area must be between 0.01 and 100,000 hectares.")
    if not (-90.0 <= profile.lat <= 90.0) or not (-180.0 <= profile.lon <= 180.0):
        errors.append("Latitude must be in [-90, 90] and longitude in [-180, 180].")
    if profile.water_budget_m3_ha < 500 or profile.water_budget_m3_ha > 30_000:
        errors.append("Annual water budget must be between 500 and 30,000 m³/ha.")
    if profile.irrigation_method not in IRRIGATION_METHODS:
        errors.append(f"Unsupported irrigation method: {profile.irrigation_method}.")
    if profile.irrigation_efficiency is not None and not (0.10 <= profile.irrigation_efficiency <= 1.0):
        errors.append("Custom irrigation efficiency must be between 10% and 100%.")
    if profile.soil_type not in VALID_SOIL_TYPES:
        errors.append(f"Unsupported soil type: {profile.soil_type}.")
    if profile.soil_salinity_ece is not None and not (0.0 <= profile.soil_salinity_ece <= 30.0):
        errors.append("Measured soil salinity ECe must be between 0 and 30 dS/m.")
    if profile.soil_organic_matter_pct is not None and not (0.0 <= profile.soil_organic_matter_pct <= 20.0):
        errors.append("Soil organic matter (%) must be between 0% and 20%.")
    if len(profile.previous_crops) > 5:
        errors.append("Crop history supports up to 5 previous years.")
    bad_crops = [c for c in profile.previous_crops if c not in CROPS]
    if bad_crops:
        errors.append(f"Unknown crop(s) in history: {', '.join(bad_crops)}.")
    if not (0 <= profile.must_cotton_years <= T) or not (0 <= profile.must_wheat_years <= T):
        errors.append("Required cotton/wheat years must be between 0 and 5.")
    if profile.must_cotton_years + profile.must_wheat_years > T:
        errors.append("Sum of required cotton years and required wheat years cannot exceed 5.")
    return errors


def _history_mask(seq: np.ndarray, ctx, previous_crops: list[str], table: pd.DataFrame) -> np.ndarray:
    """Boolean mask (N,) of sequences that respect rotation continuity from previous_crops into Year 1."""
    n = len(seq)
    ok = np.ones(n, dtype=bool)
    prev = [c for c in previous_crops if c in table.index]
    if not prev:
        return ok
    hr = ctx.rules["hard_rules"]
    max_cot = int(hr["max_consecutive_cotton_years"])
    # Trailing cotton streak from history
    cot_trail = 0
    for c in reversed(prev):
        if c == "cotton":
            cot_trail += 1
        else:
            break
    if cot_trail >= max_cot:
        ok &= ~ctx.arr["cotton"][seq[:, 0]]
    elif cot_trail == max_cot - 1 and max_cot >= 2:
        # 1 cotton before + cotton in year 1 + cotton in year 2 = 3 in a row -> disallow
        ok &= ~(ctx.arr["cotton"][seq[:, 0]] & ctx.arr["cotton"][seq[:, 1]])

    # Trailing same-family streak from history (exempting alfalfa)
    exempt = set(hr.get("family_rule_exempt", []))
    max_fam = int(hr["max_same_family_run_years"])
    if len(prev) >= max_fam:
        recent = prev[-max_fam:]
        if all(c not in exempt for c in recent):
            fams = {str(table.loc[c, "family"]) for c in recent}
            if len(fams) == 1:
                blocked_fam = next(iter(fams))
                bad_opts = np.array([
                    any(str(table.loc[c, "family"]) == blocked_fam and c not in exempt for c in o.crops)
                    for o in ctx.options
                ])
                ok &= ~bad_opts[seq[:, 0]]
    return ok


def plan_field_greenspark(
    point: dict[str, Any],
    profile: FieldProfile,
    custom_baseline_seq: list[str] | None = None,
) -> dict[str, Any]:
    """Generate Green Spark 2026 multi-scenario 5-year rotation plans with EcoScores & comparison.

    Generates:
      * Scenario A — Economic Priority (`profit`)
      * Scenario B — Water Efficiency (`water`)
      * Scenario C — Soil Sustainability (`soil_sustainability`)
      * Balanced (`balanced`)
    """
    errors = validate_field_profile(profile)
    if errors:
        raise ValueError("Invalid field profile: " + "; ".join(errors))

    cfg, rules, table = load_planner_config(), load_rules(), load_crop_table()
    must_years = {}
    if profile.must_cotton_years > 0:
        must_years["cotton"] = profile.must_cotton_years
    if profile.must_wheat_years > 0:
        must_years["winter_wheat"] = profile.must_wheat_years

    metrics = point["baseline"]
    ctx = make_context(
        metrics,
        profile.water_budget_m3_ha,
        cfg["discount_rate"],
        profile.max_fresh_years,
        must_years,
        table,
        rules,
        cfg,
    )

    cands = [i for i, o in enumerate(ctx.options) if o.fits and o.water <= ctx.budget + 1e-6]
    if not cands:
        lh = least_harmful(ctx)
        plans = lh["plans"]
        status = lh["status"]
        n_seq, n_feas = 0, 0
    else:
        seq = enumerate_sequences(cands)
        ev = evaluate(seq, ctx)
        hist_ok = _history_mask(seq, ctx, profile.previous_crops, table)
        feas_mask = ev["feasible"] & hist_ok
        # Fallback to ignoring history only if history constraint leaves zero feasible plans
        history_applied = bool(feas_mask.any())
        if not history_applied:
            feas_mask = ev["feasible"]
        feas = np.flatnonzero(feas_mask)
        n_seq, n_feas = int(len(seq)), int(len(feas))
        if len(feas) == 0:
            lh = least_harmful(ctx)
            plans = lh["plans"]
            status = lh["status"]
        else:
            npv, water, health = ev["npv"][feas], ev["water"][feas], ev["health"][feas]
            n_fam = ev["n_families"][feas]
            leg_years = ctx.arr["legume"][seq[feas]].sum(1)
            winter_cover = np.isin(
                np.array([o.crops[0] for o in ctx.options])[seq[feas]],
                ["winter_wheat", "barley", "alfalfa"],
            ).sum(1)
            # Vectorised salinity penalty when measured salinity is supplied
            sal_pen = np.zeros(len(feas), dtype=float)
            if profile.soil_salinity_ece is not None:
                opt_sal_bad = np.array([
                    sum(1 for c in o.crops if profile.soil_salinity_ece > float(table.loc[c, "salinity_ece_threshold_ds_m"]))
                    for o in ctx.options
                ])
                sal_pen = opt_sal_bad[seq[feas]].sum(1)

            # Scenario A: Economic Priority
            i_profit = feas[np.lexsort((water, -npv))[0]]
            # Scenario B: Water Efficiency
            i_water = feas[np.lexsort((-health, -npv, water))[0]]
            # Scenario C: Soil Sustainability (maximize health + diversity + legumes + cover - salinity mismatch, tie-break less water)
            soil_obj = 3.0 * health + 2.0 * n_fam + 2.5 * np.minimum(leg_years, 2) + 1.5 * np.minimum(winter_cover, 3) - 6.0 * sal_pen
            i_soil = feas[np.lexsort((water, -npv, -soil_obj))[0]]
            # Balanced
            w = cfg["balanced_weights"]
            span = lambda x: (x.max() - x.min()) or 1.0  # noqa: E731
            bal_score = (
                w["profit"] * (npv - npv.min()) / span(npv)
                + w["water"] * (water.max() - water) / span(water)
                + w["health"] * health / 10.0
            )
            i_bal = feas[np.lexsort((-npv, -bal_score))[0]]

            status = "ok"
            plans = {
                "profit": _plan_dict(i_profit, seq, ev, ctx, "profit"),
                "water": _plan_dict(i_water, seq, ev, ctx, "water"),
                "soil_sustainability": _plan_dict(i_soil, seq, ev, ctx, "soil_sustainability"),
                "balanced": _plan_dict(i_bal, seq, ev, ctx, "balanced"),
            }

    # Evaluate baseline / farmer's existing or proposed rotation
    if custom_baseline_seq and len(custom_baseline_seq) == T and all(k in ctx.index for k in custom_baseline_seq):
        baseline_plan = evaluate_plan(custom_baseline_seq, ctx, "custom_baseline")
    else:
        baseline_plan = evaluate_usual(metrics, profile.water_budget_m3_ha, cfg["discount_rate"], profile.max_fresh_years)

    baseline_eco = compute_ecoscore(
        baseline_plan, metrics, profile.water_budget_m3_ha,
        previous_crops=profile.previous_crops,
        soil_salinity_ece=profile.soil_salinity_ece,
        soil_organic_matter_pct=profile.soil_organic_matter_pct,
        soil_type=profile.soil_type,
        irrigation_method=profile.irrigation_method,
        table=table,
    )
    baseline_plan["ecoscore"] = baseline_eco

    eff = float(
        IRRIGATION_METHODS[profile.irrigation_method]["efficiency"]
        if profile.irrigation_efficiency is None
        else profile.irrigation_efficiency
    )

    for k, p in plans.items():
        p["ecoscore"] = compute_ecoscore(
            p, metrics, profile.water_budget_m3_ha,
            previous_crops=profile.previous_crops,
            soil_salinity_ece=profile.soil_salinity_ece,
            soil_organic_matter_pct=profile.soil_organic_matter_pct,
            soil_type=profile.soil_type,
            irrigation_method=profile.irrigation_method,
            table=table,
        )
        p["comparison_vs_baseline"] = compare(p, baseline_plan)
        p["field_water_total_net_m3"] = round(p["water_total"] * profile.area_ha)
        p["field_water_total_gross_m3"] = round((p["water_total"] / eff) * profile.area_ha)

    return {
        "status": status,
        "n_sequences": n_seq,
        "n_feasible": n_feas,
        "field_area_ha": profile.area_ha,
        "irrigation_efficiency": eff,
        "plans": plans,
        "baseline": baseline_plan,
        "previous_crops": list(profile.previous_crops),
    }
