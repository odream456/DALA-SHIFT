"""DalaShift EcoScore (0-100) — transparent environmental decision-support indicator.

IMPORTANT SCIENTIFIC NOTE
-------------------------
EcoScore is a transparent, rule-based decision-support indicator derived from user-provided field
inputs, FAO-56 water requirement estimates, FAO-29 salinity thresholds, and agronomic rotation rules.
It is NOT a scientifically validated laboratory measurement of soil health, soil carbon, or actual
water savings. Uncertainty from missing field measurements is communicated explicitly.

Dimension weights (total = 100 points)
--------------------------------------
1. Water efficiency (30 pts):
   Net irrigation requirement vs local cotton baseline and farm water budget.
2. Crop rotation diversity (20 pts):
   Number of distinct botanical families and distinct crops over the 5-year horizon.
3. Avoidance of monoculture / repeated cultivation (15 pts):
   Consecutive same-crop repeats (accounting for prior crop history; multi-year alfalfa exempt)
   and 3-year same-family streaks.
4. Legume integration (15 pts):
   Nitrogen-fixing legumes (chickpea, mung bean, alfalfa) where compatible with field conditions.
5. Soil conservation potential (10 pts):
   Winter ground cover (winter wheat, barley), perennial root cover (alfalfa), double-crop residue.
6. Field condition compatibility (10 pts):
   Climate fit (GDD, frost, flowering heat stress) and measured soil salinity (FAO-29 ECe) when provided.
"""
from __future__ import annotations

import math
from typing import Any

import pandas as pd

from .crops import BASELINE, load_crop_table


def _round1(x: float) -> float:
    """Deterministic half-up rounding to 1 decimal place (matches JS Math.round(x * 10) / 10)."""
    return math.floor(x * 10.0 + 0.5 + 1e-12) / 10.0


def _round0(x: float) -> int:
    """Deterministic half-up rounding to nearest integer (matches JS Math.round(x))."""
    return int(math.floor(x + 0.5 + 1e-12))

ECOSCORE_WEIGHTS = {
    "water_efficiency": 30,
    "rotation_diversity": 20,
    "monoculture_avoidance": 15,
    "legume_integration": 15,
    "soil_conservation": 10,
    "field_compatibility": 10,
}

WINTER_COVER_CROPS = {"winter_wheat", "barley"}
PERENNIAL_CROPS = {"alfalfa"}


def _grade(score: int) -> str:
    if score >= 80:
        return "A"
    if score >= 65:
        return "B"
    if score >= 50:
        return "C"
    return "D"


def compute_ecoscore(
    plan: dict[str, Any],
    point_baseline: dict[str, dict[str, Any]],
    water_budget_m3_ha: float,
    *,
    previous_crops: list[str] | None = None,
    soil_salinity_ece: float | None = None,
    soil_organic_matter_pct: float | None = None,
    soil_type: str | None = None,
    irrigation_method: str | None = None,
    table: pd.DataFrame | None = None,
) -> dict[str, Any]:
    """Compute a transparent 0-100 EcoScore with component breakdown, risks, and uncertainty notes."""
    table = load_crop_table() if table is None else table
    years = plan["years"]
    n_years = len(years)
    seq = [y["option"] for y in years]
    all_crops = [c for y in years for c in y["crops"]]
    prev = [c for c in (previous_crops or []) if c in table.index]

    positives: list[str] = []
    risks: list[str] = []
    recommendations: list[str] = []
    uncertainty: list[str] = []

    # ---- 1. Water efficiency (0-30)
    cotton_need = float(point_baseline[BASELINE]["need_m3ha"])
    mean_water = float(plan["water_per_year"])
    max_year_water = max(float(y["water"]) for y in years)
    years_over_budget = sum(1 for y in years if float(y["water"]) > water_budget_m3_ha + 1e-6)

    # Relative reduction vs local cotton reference (0% reduction -> 12 pts; >=55% reduction -> 24 pts)
    rel_vs_cotton = max(min(1.0 - (mean_water / cotton_need if cotton_need > 0 else 1.0), 0.70), -0.30)
    water_rel_pts = max(0.0, min(22.0, 10.0 + rel_vs_cotton * 22.0))
    # Budget compliance (0-8 pts)
    if years_over_budget == 0:
        margin_ratio = (water_budget_m3_ha - max_year_water) / water_budget_m3_ha if water_budget_m3_ha > 0 else 0
        budget_pts = 6.0 + min(max(margin_ratio, 0.0) * 6.0, 2.0)
    else:
        budget_pts = max(0.0, 4.0 - 2.0 * years_over_budget)
    water_score = _round1(min(30.0, max(0.0, water_rel_pts + budget_pts)))

    if years_over_budget == 0:
        positives.append(
            f"Estimated annual irrigation need ({mean_water:,.0f} m³/ha/yr) stays within the "
            f"{water_budget_m3_ha:,.0f} m³/ha/yr budget in all {n_years} years."
        )
    else:
        risks.append(
            f"Estimated irrigation demand exceeds the {water_budget_m3_ha:,.0f} m³/ha/yr water budget "
            f"in {years_over_budget} of {n_years} years (peak {max_year_water:,.0f} m³/ha)."
        )
        recommendations.append("Replace high-demand summer crops or improve irrigation efficiency to avoid water deficit years.")

    if cotton_need > 0 and mean_water < cotton_need * 0.7:
        positives.append(
            f"Estimated crop water demand is {100 * (1 - mean_water / cotton_need):.0f}% lower than "
            "continuous cotton under local FAO-56 climate estimates."
        )

    # ---- 2. Crop rotation diversity (0-20)
    families = {str(table.loc[c, "family"]) for c in all_crops if c in table.index}
    unique_crops = set(all_crops)
    fam_pts = min(len(families), 4) * 3.5  # up to 14 pts for 4+ botanical families
    crop_pts = min(len(unique_crops), 4) * 1.5  # up to 6 pts for 4+ distinct crops
    diversity_score = _round1(min(20.0, fam_pts + crop_pts))

    if len(families) >= 3:
        positives.append(f"Rotates across {len(families)} distinct botanical families and {len(unique_crops)} crops.")
    else:
        risks.append(f"Low botanical diversity ({len(families)} families across {n_years} years) increases pest and soil-fatigue risk.")
        recommendations.append("Introduce a crop from an underrepresented family (e.g., Fabaceae or Asteraceae).")

    # ---- 3. Avoidance of repeated cultivation / monoculture (0-15)
    repeats = 0
    # Check transition from most recent historical crop into Year 1
    if prev and years[0]["crops"][0] == prev[-1] and prev[-1] != "alfalfa":
        repeats += 1
    for i in range(1, n_years):
        if seq[i] == seq[i - 1] and seq[i] != "alfalfa":
            repeats += 1
    # Check 3-year same-family runs (exempting alfalfa)
    fam_seq = [{str(table.loc[c, "family"]) for c in y["crops"] if c in table.index and c != "alfalfa"} for y in years]
    fam_streaks = 0
    for i in range(max(0, n_years - 2)):
        if set.intersection(fam_seq[i], fam_seq[i + 1], fam_seq[i + 2]):
            fam_streaks += 1
    cotton_run_broken = "cotton_run" in (plan.get("broken_rules") or [])
    mono_score = _round1(max(0.0, 15.0 - 4.0 * repeats - 4.0 * fam_streaks - (3.0 if cotton_run_broken else 0.0)))

    if repeats == 0 and fam_streaks == 0:
        positives.append("No consecutive single-crop repeats or 3-year same-family streaks.")
    else:
        if repeats > 0:
            risks.append(f"Detected {repeats} consecutive repeat transition(s) of the same crop (including prior history if provided).")
            recommendations.append("Separate identical crops by at least one break year to reduce soil-borne pathogen buildup.")
        if fam_streaks > 0:
            risks.append("Same botanical family appears 3 years in a row.")

    # ---- 4. Legume integration (0-15)
    legume_years = sum(1 for y in years if any(bool(table.loc[c, "legume"]) for c in y["crops"] if c in table.index))
    if legume_years >= 2:
        legume_score = 15.0
        positives.append(f"Includes nitrogen-fixing legumes in {legume_years} of {n_years} years.")
    elif legume_years == 1:
        legume_score = 9.0
        positives.append("Includes 1 legume break year for biological nitrogen fixation.")
        recommendations.append("Adding a second legume year (or wheat + mung bean double crop) could further reduce synthetic nitrogen needs.")
    else:
        legume_score = 0.0
        risks.append("No legume crop in the 5-year plan; misses biological nitrogen fixation benefits.")
        recommendations.append("Include chickpea, mung bean (after winter wheat), or alfalfa where salinity permits.")

    # ---- 5. Soil conservation potential (0-10)
    winter_cover_years = sum(1 for y in years if any(c in WINTER_COVER_CROPS for c in y["crops"]))
    perennial_years = sum(1 for y in years if any(c in PERENNIAL_CROPS for c in y["crops"]))
    double_crop_years = sum(1 for y in years if len(y["crops"]) > 1)
    soil_pts = min(4.0, winter_cover_years * 2.0) + min(4.0, perennial_years * 2.0) + min(2.0, double_crop_years * 1.5)
    # Give modest credit for general residue diversity if winter cover + legumes both exist
    if winter_cover_years >= 1 and legume_years >= 1 and soil_pts < 6.0:
        soil_pts = min(10.0, soil_pts + 2.0)
    soil_score = _round1(min(10.0, soil_pts))

    if winter_cover_years >= 2 or perennial_years >= 2:
        positives.append("Provides winter and/or perennial vegetative soil cover that helps protect against wind and water erosion.")
    else:
        recommendations.append("Include winter cereals (wheat/barley) or perennial alfalfa to increase year-round soil cover.")

    # ---- 6. Field condition compatibility (0-10)
    # Climate sub-score (0-6) + soil salinity sub-score (0-4)
    high_heat_years = sum(1 for y in years if y.get("heat_risk") == "high")
    frost_years = sum(1 for y in years if max(float(y.get("p_frost", 0)), float(y.get("p_winterkill", 0))) > 0.10)
    unfit_climate = "climate" in (plan.get("broken_rules") or [])
    climate_pts = max(0.0, 6.0 - (3.0 if unfit_climate else 0.0) - 1.2 * high_heat_years - 1.0 * frost_years)

    salinity_mismatches = []
    if soil_salinity_ece is not None:
        for y in years:
            for c in y["crops"]:
                if c in table.index:
                    thr = float(table.loc[c, "salinity_ece_threshold_ds_m"])
                    if soil_salinity_ece > thr:
                        salinity_mismatches.append((y["year"], c, thr))
        if not salinity_mismatches:
            sal_pts = 4.0
            positives.append(f"All planned crops match measured soil salinity (ECe {soil_salinity_ece:.1f} dS/m, FAO-29 thresholds).")
        else:
            sal_pts = max(0.0, 4.0 - 1.5 * len(salinity_mismatches))
            bad_crops = sorted({m[1] for m in salinity_mismatches})
            risks.append(
                f"Measured soil salinity (ECe {soil_salinity_ece:.1f} dS/m) exceeds FAO-29 thresholds for: "
                + ", ".join(bad_crops) + "."
            )
            recommendations.append("Favor salt-tolerant crops (barley, cotton, sorghum, winter wheat) or verify drainage/leaching capacity.")
    else:
        sal_pts = 2.5  # neutral partial score when salinity is unmeasured
        uncertainty.append("Soil salinity (ECe) was not provided — salinity compatibility uses a neutral baseline and should be verified with a local soil test.")

    compat_score = _round1(min(10.0, climate_pts + sal_pts))

    if not prev:
        uncertainty.append("Previous crop history was not entered — Year 1 continuity is evaluated without prior-season context.")
    if soil_organic_matter_pct is None or not soil_type or soil_type == "unknown":
        uncertainty.append("Laboratory soil organic matter and/or soil texture not provided — soil conservation score reflects rotation structure only.")
    if irrigation_method in (None, "furrow"):
        uncertainty.append("Field delivery volumes depend strongly on actual furrow efficiency (typically 50-60%) and canal losses.")
    if soil_organic_matter_pct is not None and soil_organic_matter_pct < 1.0:
        recommendations.append(
            f"Low reported soil organic matter ({soil_organic_matter_pct:.1f}%): prioritize alfalfa, legumes, and residue retention."
        )

    total_score = _round0(min(100.0, max(0.0, water_score + diversity_score + mono_score + legume_score + soil_score + compat_score)))

    components = {
        "water_efficiency": {
            "score": water_score, "max": 30, "weight_pct": 30,
            "label_en": "Water Efficiency", "label_uz": "Suv samaradorligi",
            "detail": f"{mean_water:,.0f} m³/ha/yr avg vs {water_budget_m3_ha:,.0f} budget ({years_over_budget} yr over)",
        },
        "rotation_diversity": {
            "score": diversity_score, "max": 20, "weight_pct": 20,
            "label_en": "Rotation Diversity", "label_uz": "Almashlab ekish xilma-xilligi",
            "detail": f"{len(families)} families, {len(unique_crops)} distinct crops",
        },
        "monoculture_avoidance": {
            "score": mono_score, "max": 15, "weight_pct": 15,
            "label_en": "Monoculture Avoidance", "label_uz": "Takroriy ekishdan qochish",
            "detail": f"{repeats} consecutive repeat(s), {fam_streaks} family streak(s)",
        },
        "legume_integration": {
            "score": legume_score, "max": 15, "weight_pct": 15,
            "label_en": "Legume Integration", "label_uz": "Dukkakli ekinlar ulushi",
            "detail": f"{legume_years} of {n_years} years with nitrogen-fixing legumes",
        },
        "soil_conservation": {
            "score": soil_score, "max": 10, "weight_pct": 10,
            "label_en": "Soil Conservation Potential", "label_uz": "Tuproqni muhofaza qilish",
            "detail": f"{winter_cover_years} winter-cover yr, {perennial_years} perennial yr, {double_crop_years} double-crop yr",
        },
        "field_compatibility": {
            "score": compat_score, "max": 10, "weight_pct": 10,
            "label_en": "Field Compatibility", "label_uz": "Dala sharoitiga moslik",
            "detail": (f"Climate heat/frost check + salinity ECe {soil_salinity_ece:.1f} dS/m"
                       if soil_salinity_ece is not None else "Climate heat/frost check (salinity unmeasured)"),
        },
    }

    return {
        "score": total_score,
        "grade": _grade(total_score),
        "weights": ECOSCORE_WEIGHTS,
        "components": components,
        "positive_factors": positives,
        "environmental_risks": risks,
        "recommendations": recommendations,
        "uncertainty_notes": uncertainty,
        "methodology_disclaimer": (
            "DalaShift EcoScore (0-100) is a transparent rule-based environmental decision-support indicator "
            "combining FAO-56 water estimates, rotation diversity, legume breaks, soil cover, and FAO-29 salinity "
            "thresholds where measured. It is NOT a laboratory soil-health measurement."
        ),
    }
