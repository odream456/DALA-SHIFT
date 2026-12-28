"""Comprehensive unit and integration tests for DalaShift — Green Spark 2026 Edition.

Covers:
  * FAO-56 crop water requirement calculator & unit conversions (dalashift/water_calc.py)
  * DalaShift EcoScore 0-100 transparency, weights, risks & uncertainty (dalashift/ecoscore.py)
  * Field registration validation, history-aware 5-year rotation & demo farm (dalashift/field_profile.py)
  * Preserved original NASA Space Apps assets (pitch deck + video) & new Green Spark assets
  * Browser engine (web/engine.js) execution and syntax checks via Node.js
"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from dalashift.ecoscore import ECOSCORE_WEIGHTS, compute_ecoscore
from dalashift.field_profile import (
    FieldProfile,
    SAMPLE_DEMO_FARM,
    plan_field_greenspark,
    validate_field_profile,
)
from dalashift.water_calc import (
    IRRIGATION_METHODS,
    MM_TO_M3_PER_HA,
    WaterCalcInputs,
    calculate_crop_water,
    compare_crops_water,
    m3_per_ha_to_field_m3,
    mm_to_m3_per_ha,
)

ROOT = Path(__file__).resolve().parents[1]
PLANNER = json.loads((ROOT / "data/planner.json").read_text(encoding="utf-8"))["points"]
RECS = json.loads((ROOT / "data/recommendations.json").read_text(encoding="utf-8"))["points"]


# ------------------------------------------------------------------ 1. FAO-56 Water Calculator
def test_unit_conversions_are_exact():
    assert MM_TO_M3_PER_HA == 10.0
    assert mm_to_m3_per_ha(1.0) == pytest.approx(10.0)
    assert mm_to_m3_per_ha(650.0) == pytest.approx(6500.0)
    assert m3_per_ha_to_field_m3(8000.0, 25.0) == pytest.approx(200_000.0)
    with pytest.raises(ValueError):
        m3_per_ha_to_field_m3(8000.0, 0.0)


def test_water_calculator_furrow_vs_drip_and_whole_field_scaling():
    karshi_rec = RECS["Karshi_field1"]["crops"]["now"]["cotton"]
    furrow = calculate_crop_water(karshi_rec, WaterCalcInputs("cotton", area_ha=25.0, irrigation_method="furrow"))
    drip = calculate_crop_water(karshi_rec, WaterCalcInputs("cotton", area_ha=25.0, irrigation_method="drip"))

    assert furrow["per_hectare_m3"]["net_m3_ha"] == drip["per_hectare_m3"]["net_m3_ha"]
    assert furrow["per_hectare_m3"]["gross_m3_ha"] > drip["per_hectare_m3"]["gross_m3_ha"]
    assert furrow["whole_field_m3"]["gross_m3"] == pytest.approx(furrow["per_hectare_m3"]["gross_m3_ha"] * 25, rel=0.01)
    assert "NOT measured water consumption" in furrow["disclaimer"]
    assert "FAO-56" in furrow["coefficients"]["kc_source"]
    assert "measured_soil_salinity_ece" in furrow["missing_parameters"]


def test_water_calculator_kc_override_and_soil_buffer_and_salinity():
    karshi_rec = RECS["Karshi_field1"]["crops"]["now"]["chickpea"]
    base = calculate_crop_water(karshi_rec, WaterCalcInputs("chickpea", area_ha=10.0))
    scaled = calculate_crop_water(
        karshi_rec,
        WaterCalcInputs(
            "chickpea",
            area_ha=10.0,
            kc_overrides={"kc_mid": 1.15},
            available_soil_water_mm=40.0,
            soil_salinity_ece=4.5,  # chickpea FAO-29 threshold is 2.0 -> unsuitable
        ),
    )
    assert scaled["water_balance_mm"]["etc_mm"] > base["water_balance_mm"]["etc_mm"]
    assert scaled["water_balance_mm"]["soil_water_credit_mm"] == 40.0
    assert scaled["salinity"]["measured"] is True
    assert scaled["salinity"]["status"] == "unsuitable"
    assert scaled["salinity"]["leaching_advisory"] is True


def test_water_calculator_rejects_invalid_inputs():
    karshi_rec = RECS["Karshi_field1"]["crops"]["now"]["cotton"]
    with pytest.raises(ValueError):
        calculate_crop_water(karshi_rec, WaterCalcInputs("cotton", area_ha=-5.0))
    with pytest.raises(ValueError):
        calculate_crop_water(karshi_rec, WaterCalcInputs("not_a_crop", area_ha=5.0))
    with pytest.raises(ValueError):
        calculate_crop_water(karshi_rec, WaterCalcInputs("cotton", area_ha=5.0, irrigation_efficiency=1.5))


def test_compare_crops_water_sorted_ascending():
    karshi_now = RECS["Karshi_field1"]["crops"]["now"]
    rows = compare_crops_water(karshi_now, area_ha=10.0, irrigation_method="furrow")
    assert len(rows) == 14
    needs = [r["per_hectare_m3"]["net_m3_ha"] for r in rows]
    assert needs == sorted(needs)
    assert rows[0]["per_hectare_m3"]["net_m3_ha"] < rows[-1]["per_hectare_m3"]["net_m3_ha"]


# ------------------------------------------------------------------ 2. Field Validation & Rotation Engine
def test_field_profile_validation_catches_edge_cases():
    bad = FieldProfile(
        field_name="",
        region="Kashkadarya",
        district="Karshi",
        area_ha=-10.0,
        lat=120.0,
        lon=65.0,
        water_budget_m3_ha=100.0,
        irrigation_method="unknown_method",
        previous_crops=["alien_crop"],
        soil_salinity_ece=45.0,
        soil_organic_matter_pct=30.0,
        must_cotton_years=3,
        must_wheat_years=3,
    )
    errs = validate_field_profile(bad)
    assert len(errs) >= 8


def test_sample_demo_farm_end_to_end_and_three_scenarios():
    assert SAMPLE_DEMO_FARM["is_demo"] is True
    assert "Simulated" in SAMPLE_DEMO_FARM["data_label"]
    prof = FieldProfile(
        field_name=SAMPLE_DEMO_FARM["field_name"],
        region=SAMPLE_DEMO_FARM["region"],
        district=SAMPLE_DEMO_FARM["district"],
        area_ha=SAMPLE_DEMO_FARM["area_ha"],
        lat=SAMPLE_DEMO_FARM["lat"],
        lon=SAMPLE_DEMO_FARM["lon"],
        water_budget_m3_ha=SAMPLE_DEMO_FARM["water_budget_m3_ha"],
        irrigation_method=SAMPLE_DEMO_FARM["irrigation_method"],
        previous_crops=list(SAMPLE_DEMO_FARM["previous_crops"]),
        soil_type=SAMPLE_DEMO_FARM["soil_type"],
        soil_salinity_ece=SAMPLE_DEMO_FARM["soil_salinity_ece"],
        soil_organic_matter_pct=SAMPLE_DEMO_FARM["soil_organic_matter_pct"],
        is_demo=True,
    )
    assert validate_field_profile(prof) == []
    res = plan_field_greenspark(PLANNER["Karshi_field1"], prof)
    assert res["status"] == "ok"
    assert {"profit", "water", "soil_sustainability", "balanced"} <= set(res["plans"])
    assert res["plans"]["water"]["water_total"] <= res["plans"]["profit"]["water_total"]
    assert res["plans"]["soil_sustainability"]["ecoscore"]["score"] >= res["baseline"]["ecoscore"]["score"]
    assert res["plans"]["soil_sustainability"]["field_water_total_gross_m3"] > res["plans"]["soil_sustainability"]["field_water_total_net_m3"]


def test_previous_crop_history_enforces_cotton_continuity():
    """If the previous 2 years were cotton, Year 1 must not be cotton under the max-2-cotton rule."""
    prof = FieldProfile(
        field_name="Fergana History Test",
        region="Fergana",
        district="Fergana",
        area_ha=10.0,
        lat=40.49,
        lon=71.63,
        water_budget_m3_ha=14000.0,
        previous_crops=["cotton", "cotton"],
        must_cotton_years=2,
    )
    res = plan_field_greenspark(PLANNER["Fergana_field1"], prof)
    assert res["status"] == "ok"
    for p in res["plans"].values():
        assert "cotton" not in p["years"][0]["crops"]


def test_insufficient_water_returns_relaxed_plan_transparently():
    prof = FieldProfile(
        field_name="Extreme Drought Test",
        region="Kashkadarya",
        district="Karshi",
        area_ha=5.0,
        lat=38.92,
        lon=65.62,
        water_budget_m3_ha=600.0,
    )
    res = plan_field_greenspark(PLANNER["Karshi_field1"], prof)
    assert res["status"] == "relaxed"
    assert "least_harm" in res["plans"]
    assert "water" in res["plans"]["least_harm"]["broken_rules"]


# ------------------------------------------------------------------ 3. EcoScore Transparency & Uncertainty
def test_ecoscore_weights_uncertainty_and_salinity_sensitivity():
    assert sum(ECOSCORE_WEIGHTS.values()) == 100
    prof_missing = FieldProfile(
        field_name="Unmeasured Soil Field",
        region="Fergana",
        district="Fergana",
        area_ha=12.0,
        lat=40.49,
        lon=71.63,
        water_budget_m3_ha=12000.0,
        previous_crops=[],
        soil_type="unknown",
        soil_salinity_ece=None,
        soil_organic_matter_pct=None,
    )
    res = plan_field_greenspark(PLANNER["Fergana_field1"], prof_missing)
    eco = res["plans"]["soil_sustainability"]["ecoscore"]
    assert 0 <= eco["score"] <= 100
    assert eco["grade"] in ("A", "B", "C", "D")
    assert any("salinity" in u.lower() for u in eco["uncertainty_notes"])
    assert any("history" in u.lower() for u in eco["uncertainty_notes"])
    assert "NOT a laboratory soil-health measurement" in eco["methodology_disclaimer"]

    # High salinity (ECe 7.0 dS/m) must flag risks on salt-sensitive crops if evaluated
    eco_salty = compute_ecoscore(
        res["plans"]["profit"],
        PLANNER["Fergana_field1"]["baseline"],
        12000.0,
        soil_salinity_ece=7.0,
    )
    assert any("7.0" in r for r in eco_salty["environmental_risks"])


# ------------------------------------------------------------------ 4. Preserved Assets & Web Engine Parity
def test_preserved_original_assets_and_new_greenspark_assets_exist():
    # Original NASA Space Apps pitch deck & video MUST remain intact
    for rel in [
        "web/deck/index.html",
        "web/deck/DalaShift_deck.pdf",
        "web/video/index.html",
        "web/video/dalashift.mp4",
        "docs/deck/index.html",
        "docs/deck/DalaShift_deck.pdf",
        "docs/deck/video/dalashift.mp4",
        "docs/video_script.md",
        # New Green Spark 2026 assets
        "web/greenspark-deck/index.html",
        "docs/greenspark_deck/index.html",
        "docs/greenspark_video_script.md",
        "web/engine.js",
    ]:
        p = ROOT / rel
        assert p.exists() and p.stat().st_size > 100, f"Missing or empty asset: {rel}"

    # Verify index.html & app.js reference both original and Green Spark assets with relative paths
    web_src = (ROOT / "web/index.html").read_text(encoding="utf-8") + (ROOT / "web/app.js").read_text(encoding="utf-8")
    assert "deck/index.html" in web_src
    assert "video/dalashift.mp4" in web_src
    assert "greenspark-deck/index.html" in web_src
    assert 'src="/' not in web_src and 'href="/' not in web_src


def test_web_js_files_have_valid_syntax_and_engine_runs():
    node = shutil.which("node")
    if not node:
        pytest.skip("node not installed")
    for js in ("web/engine.js", "web/app.js"):
        code = "new Function(require('fs').readFileSync(process.argv[1], 'utf8'))"
        r = subprocess.run([node, "-e", code, str(ROOT / js)], capture_output=True, text=True)
        assert r.returncode == 0, f"{js}: {r.stderr}"

    # Functional smoke check: execute web/engine.js against web/data.json in Node
    script = """
    const fs = require('fs');
    const vm = require('vm');
    const ctx = { window: {}, globalThis: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(process.argv[1], 'utf8'), ctx);
    const E = ctx.window.DalaEngine;
    const D = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    if (E.mmToM3Ha(100) !== 1000) throw new Error('mmToM3Ha mismatch');
    const st = D.stations.Karshi;
    const wc = E.calculateCropWater('cotton', st, { area_ha: 25, irrigation_method: 'furrow' }, D);
    if (!wc || wc.field_total.gross_m3 <= wc.field_total.net_m3) throw new Error('water calc invalid');
    const demo = Object.assign({}, D.sample_demo_farm);
    const run = E.optimizeFieldRotation(st, demo, D, 'en', null, 'baseline');
    if (run.status !== 'ok') throw new Error('demo optimize failed');
    if (!run.plans.profit || !run.plans.water || !run.plans.soil_sustainability) throw new Error('missing scenarios');
    if (run.plans.water.water_total > run.plans.profit.water_total) throw new Error('water scenario > profit');
    if (run.plans.soil_sustainability.ecoscore.score < 0 || run.plans.soil_sustainability.ecoscore.score > 100) throw new Error('bad ecoscore');
    const html = E.generateFieldReportHtml(demo, st, run, [wc], 'en', D);
    if (!html.includes('DalaShift — Green Spark 2026')) throw new Error('report html invalid');
    console.log(JSON.stringify({
      cotton_net: wc.per_ha.net_m3,
      cotton_gross_25ha: wc.field_total.gross_m3,
      soil_eco: run.plans.soil_sustainability.ecoscore.score,
      base_eco: run.baseline.ecoscore.score,
      n_seq: run.n_sequences
    }));
    """
    r = subprocess.run([node, "-e", script, str(ROOT / "web/engine.js"), str(ROOT / "web/data.json")],
                       capture_output=True, text=True)
    assert r.returncode == 0, f"JS engine execution failed: {r.stderr}"
    payload = json.loads(r.stdout.strip())
    assert payload["soil_eco"] >= payload["base_eco"]
    assert payload["cotton_gross_25ha"] > 0


def test_python_and_js_ecoscore_parity_across_all_scenarios_and_repeated_salinity():
    """Python and browser JS EcoScore implementations must match identically on every component
    and overall score across Economic, Water, Soil Sustainability, Balanced, and Baseline plans,
    including repeated crop-year salinity violations."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node not installed")

    f = SAMPLE_DEMO_FARM
    prof = FieldProfile(
        field_name=f["field_name"], region=f["region"], district=f["district"],
        area_ha=f["area_ha"], lat=f["lat"], lon=f["lon"],
        water_budget_m3_ha=f["water_budget_m3_ha"], irrigation_method=f["irrigation_method"],
        previous_crops=list(f["previous_crops"]), soil_type=f["soil_type"],
        soil_salinity_ece=f["soil_salinity_ece"], soil_organic_matter_pct=f["soil_organic_matter_pct"],
        is_demo=True,
    )
    py_res = plan_field_greenspark(PLANNER["Karshi_field1"], prof)

    # Also test an explicit repeated salt-sensitive crop sequence (chickpea x2 under ECe=3.2 dS/m)
    from dalashift.planner import evaluate_plan, make_context
    ctx = make_context(PLANNER["Karshi_field1"]["baseline"], 8000.0, 0.1, 2)
    rep_plan = evaluate_plan(["chickpea", "winter_wheat", "chickpea", "winter_wheat", "barley"], ctx, "repeat_sal")
    py_rep_eco = compute_ecoscore(
        rep_plan, PLANNER["Karshi_field1"]["baseline"], 8000.0,
        previous_crops=list(f["previous_crops"]), soil_salinity_ece=3.2,
        soil_organic_matter_pct=1.1, soil_type="loam", irrigation_method="furrow",
    )

    script = """
    const fs = require('fs'), vm = require('vm');
    const ctx = { window: {}, globalThis: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(process.argv[1], 'utf8'), ctx);
    const E = ctx.window.DalaEngine;
    const D = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const st = D.stations.Karshi;
    const demo = Object.assign({}, D.sample_demo_farm);
    const run = E.optimizeFieldRotation(st, demo, D, 'en', null, 'baseline');
    const out = {};
    for (const [k, p] of Object.entries(run.plans).concat([['baseline', run.baseline]])) {
      const comps = {};
      p.ecoscore.components.forEach(c => { comps[c.key] = c.score; });
      out[k] = { sequence: p.sequence, score: p.ecoscore.score, grade: p.ecoscore.grade, components: comps };
    }
    const repRun = E.optimizeFieldRotation(st, demo, D, 'en', ['chickpea', 'winter_wheat', 'chickpea', 'winter_wheat', 'barley'], 'baseline');
    const repComps = {};
    repRun.baseline.ecoscore.components.forEach(c => { repComps[c.key] = c.score; });
    out.repeat_sal = { score: repRun.baseline.ecoscore.score, grade: repRun.baseline.ecoscore.grade, components: repComps };
    console.log(JSON.stringify(out));
    """
    r = subprocess.run([node, "-e", script, str(ROOT / "web/engine.js"), str(ROOT / "web/data.json")],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    js_out = json.loads(r.stdout.strip())

    for k in ("profit", "water", "soil_sustainability", "balanced"):
        py_p = py_res["plans"][k]
        js_p = js_out[k]
        assert js_p["sequence"] == py_p["sequence"], f"Sequence mismatch for {k}"
        assert js_p["score"] == py_p["ecoscore"]["score"], f"Score mismatch for {k}: JS={js_p['score']} PY={py_p['ecoscore']['score']}"
        assert js_p["grade"] == py_p["ecoscore"]["grade"], f"Grade mismatch for {k}"
        for ck, cv in py_p["ecoscore"]["components"].items():
            assert js_p["components"][ck] == pytest.approx(cv["score"], abs=1e-9), f"{k}.{ck}: JS={js_p['components'][ck]} PY={cv['score']}"

    # Baseline parity
    assert js_out["baseline"]["score"] == py_res["baseline"]["ecoscore"]["score"]
    for ck, cv in py_res["baseline"]["ecoscore"]["components"].items():
        assert js_out["baseline"]["components"][ck] == pytest.approx(cv["score"], abs=1e-9)

    # Repeated salinity-violation regression parity (chickpea appears 2x at ECe 3.2 > 2.0)
    assert py_rep_eco["components"]["field_compatibility"]["score"] == pytest.approx(4.6, abs=1e-9)
    assert js_out["repeat_sal"]["score"] == py_rep_eco["score"]
    assert js_out["repeat_sal"]["components"]["field_compatibility"] == pytest.approx(4.6, abs=1e-9)

    # Verify Green Spark HTML presentation displays the exact matching EcoScores
    deck_html = (ROOT / "web/greenspark-deck/index.html").read_text(encoding="utf-8")
    for k in ("profit", "water", "soil_sustainability"):
        sc = py_res["plans"][k]["ecoscore"]["score"]
        assert f"{sc}/100" in deck_html, f"Expected {k} EcoScore {sc}/100 in Green Spark deck"


def test_audit_scientific_claims_api_labels_coverage_and_urls():
    """Guardrail regression test for the Green Spark scientific & technical audit findings."""
    app_js = (ROOT / "web/app.js").read_text(encoding="utf-8")
    deck_html = (ROOT / "web/greenspark-deck/index.html").read_text(encoding="utf-8")
    script_md = (ROOT / "docs/greenspark_video_script.md").read_text(encoding="utf-8")
    readme = (ROOT / "README.md").read_text(encoding="utf-8")

    # 1. No unsupported "without canal water" causal claim in Green Spark materials
    for name, txt in [("app.js", app_js), ("greenspark-deck", deck_html), ("video_script", script_md)]:
        assert "without canal water" not in txt.lower(), f"Unsupported SMAP causal claim in {name}"
        assert "without canal irrigation" not in txt.lower(), f"Unsupported SMAP causal claim in {name}"

    # 2. Accurate NASA POWER climatology labels (not "Fetch Live NASA POWER API")
    assert "Fetch Live NASA POWER API" not in app_js
    assert "Fetch NASA POWER Climate Data" in app_js
    assert "NASA POWER Monthly Climatology Retrieved" in app_js
    assert "Monthly climate normals" in app_js

    # 3. No misleading "Streamlit backend" claim; accurate static architecture & localStorage note
    assert "Streamlit backend" not in deck_html
    assert "Streamlit backend" not in app_js
    assert "localStorage" in app_js and "localStorage" in deck_html

    # 4. Accurate website URL in active Green Spark docs and deck
    assert "https://dala-shift.netlify.app/" in readme
    assert "https://dala-shift.netlify.app/" in deck_html
    assert "https://dala-shift.netlify.app/" in script_md
    assert "https://dalashift.netlify.app" not in deck_html
    assert "https://dalashift.netlify.app" not in script_md

    # 5. Unsupported satellite locations must never fabricate SMAP or HLS coverage
    web_data = json.loads((ROOT / "web/data.json").read_text(encoding="utf-8"))
    assert web_data["stations"]["Karshi"]["smap"] is not None
    assert web_data["stations"]["Karshi"]["hls"] is not None
    assert web_data["stations"]["Navoi"]["smap"] is None
    assert web_data["stations"]["Navoi"]["hls"] is None
    assert web_data["stations"]["Nukus"]["smap"] is None
    assert web_data["stations"]["Nukus"]["hls"] is None

    # 6. NASA POWER climatology API error handling in JS engine
    node = shutil.which("node")
    if node:
        err_test = """
        const fs = require('fs'), vm = require('vm');
        const ctx = {
          window: {}, globalThis: {},
          fetch: () => Promise.resolve({ ok: false, status: 503 })
        };
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(process.argv[1], 'utf8'), ctx);
        ctx.window.DalaEngine.fetchLiveNasaPower(38.92, 65.62).then(
          () => { process.exit(2); },
          (err) => { if (!String(err.message).includes('503')) process.exit(3); console.log('HANDLED_503'); }
        );
        """
        r = subprocess.run([node, "-e", err_test, str(ROOT / "web/engine.js")], capture_output=True, text=True)
        assert r.returncode == 0 and "HANDLED_503" in r.stdout, r.stderr

