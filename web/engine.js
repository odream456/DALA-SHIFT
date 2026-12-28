/* DalaShift Scientific Calculation & Rotation Engine (browser module, mirrors dalashift/*.py).
 * Separated cleanly from UI components.
 * Implements:
 *   1. Field profile validation (mirrors dalashift/field_profile.py)
 *   2. FAO-56 Crop Water Requirement Calculator (mirrors dalashift/water_calc.py)
 *   3. DalaShift EcoScore 0-100 (mirrors dalashift/ecoscore.py)
 *   4. History-aware 5-year rotation optimizer across Economic, Water Efficiency,
 *      Soil Sustainability, and Balanced scenarios + Custom Baseline comparison (mirrors dalashift/planner.py)
 *   5. Optional NASA POWER monthly climatology API fetch (/api/temporal/climatology/point) with error handling
 *   6. Printable / PDF Field Analysis Report generator
 */
(function (global) {
  'use strict';

  var MM_TO_M3_HA = 10.0;
  var T_YEARS = 5;
  var WINTER_COVER = { winter_wheat: true, barley: true };
  var PERENNIAL = { alfalfa: true };
  var RISK_ORDER = { low: 0, medium: 1, high: 2 };

  function mmToM3Ha(mm) { return Number(mm) * MM_TO_M3_HA; }
  function m3HaToFieldM3(m3ha, areaHa) { return Number(m3ha) * Number(areaHa); }

  function haversineKm(lat1, lon1, lat2, lon2) {
    var r = Math.PI / 180;
    var x = (lon2 - lon1) * r * Math.cos((lat1 + lat2) / 2 * r);
    var y = (lat2 - lat1) * r;
    return 6371 * Math.sqrt(x * x + y * y);
  }

  function nearestStation(lat, lon, D) {
    var best = 'Karshi', bestKm = 1e9;
    var stations = D.stations || {};
    Object.keys(stations).forEach(function (k) {
      var st = stations[k];
      var d = haversineKm(lat, lon, st.lat, st.lon);
      if (d < bestKm) { bestKm = d; best = k; }
    });
    return { key: best, distanceKm: Math.round(bestKm), station: stations[best] };
  }

  // ------------------------------------------------------------------ 1. Validation
  function validateFieldProfile(p, D, lang) {
    var uz = lang === 'uz';
    var errs = [];
    if (!p.field_name || !String(p.field_name).trim()) {
      errs.push(uz ? 'Dala nomini kiriting.' : 'Field name is required.');
    }
    var area = Number(p.area_ha);
    if (!isFinite(area) || area <= 0 || area > 100000) {
      errs.push(uz ? 'Dala maydoni 0,01 dan 100 000 gektargacha boʻlishi kerak.' : 'Field area must be between 0.01 and 100,000 ha.');
    }
    var lat = Number(p.lat), lon = Number(p.lon);
    if (!isFinite(lat) || lat < -90 || lat > 90 || !isFinite(lon) || lon < -180 || lon > 180) {
      errs.push(uz ? 'Koordinatalar notoʻgʻri (kenglik −90..90, uzunlik −180..180).' : 'Coordinates must be valid (lat −90..90, lon −180..180).');
    }
    var wb = Number(p.water_budget_m3_ha);
    if (!isFinite(wb) || wb < 500 || wb > 30000) {
      errs.push(uz ? 'Yillik suv chegarasi 500 dan 30 000 m³/ga gacha boʻlishi kerak.' : 'Annual water budget must be between 500 and 30,000 m³/ha.');
    }
    if (p.soil_salinity_ece !== null && p.soil_salinity_ece !== '' && p.soil_salinity_ece !== undefined) {
      var ece = Number(p.soil_salinity_ece);
      if (!isFinite(ece) || ece < 0 || ece > 30) {
        errs.push(uz ? 'Tuproq shoʻrlanishi (ECe) 0 dan 30 dS/m gacha boʻlishi kerak.' : 'Soil salinity (ECe) must be between 0 and 30 dS/m.');
      }
    }
    if (p.soil_organic_matter_pct !== null && p.soil_organic_matter_pct !== '' && p.soil_organic_matter_pct !== undefined) {
      var om = Number(p.soil_organic_matter_pct);
      if (!isFinite(om) || om < 0 || om > 20) {
        errs.push(uz ? 'Gumush / organik modda 0% dan 20% gacha boʻlishi kerak.' : 'Soil organic matter must be between 0% and 20%.');
      }
    }
    var mc = Number(p.must_cotton_years || 0), mw = Number(p.must_wheat_years || 0);
    if (mc < 0 || mw < 0 || mc + mw > T_YEARS) {
      errs.push(uz ? 'Majburiy paxta va bugʻdoy yillari yigʻindisi 5 yildan oshmasligi kerak.' : 'Required cotton + wheat years cannot exceed 5.');
    }
    return errs;
  }

  // ------------------------------------------------------------------ 2. FAO-56 Crop Water Calculator
  function weightedKc(stages, kcIni, kcMid, kcEnd) {
    var total = stages[0] + stages[1] + stages[2] + stages[3];
    if (!total) { return kcMid; }
    return (
      stages[0] * kcIni +
      stages[1] * 0.5 * (kcIni + kcMid) +
      stages[2] * kcMid +
      stages[3] * 0.5 * (kcMid + kcEnd)
    ) / total;
  }

  function salinityCheck(cropMeta, soilEce) {
    var thr = cropMeta.salinity_ece_threshold;
    if (soilEce === null || soilEce === '' || soilEce === undefined || !isFinite(Number(soilEce))) {
      return {
        measured: false, soil_ece: null, threshold: thr, crop_class: cropMeta.salinity_class,
        status: 'unmeasured', leaching_advisory: false, source: cropMeta.salinity_source
      };
    }
    var val = Number(soilEce);
    var status = val <= thr ? 'suitable' : (val <= thr * 1.5 ? 'marginal' : 'unsuitable');
    return {
      measured: true, soil_ece: val, threshold: thr, crop_class: cropMeta.salinity_class,
      status: status, leaching_advisory: status !== 'suitable', source: cropMeta.salinity_source
    };
  }

  function calculateCropWater(cropKey, station, inputs, D) {
    var meta = D.crop_catalog[cropKey];
    var metric = station.baseline_crops[cropKey];
    if (!meta || !metric) { return null; }

    var areaHa = Math.max(Number(inputs.area_ha) || 1, 0.01);
    var methodKey = inputs.irrigation_method && D.irrigation_methods[inputs.irrigation_method] ? inputs.irrigation_method : 'furrow';
    var methodInfo = D.irrigation_methods[methodKey];
    var eff = inputs.irrigation_efficiency ? Math.min(Math.max(Number(inputs.irrigation_efficiency), 0.1), 1.0) : methodInfo.efficiency;
    var siteEt0Factor = (station.et0_correction && station.et0_correction.factor) ? station.et0_correction.factor : 0.80;
    var et0Factor = inputs.et0_factor ? Math.min(Math.max(Number(inputs.et0_factor), 0.4), 1.3) : siteEt0Factor;

    var kcIni = inputs.kc_ini ? Number(inputs.kc_ini) : meta.kc_ini;
    var kcMid = inputs.kc_mid ? Number(inputs.kc_mid) : meta.kc_mid;
    var kcEnd = inputs.kc_end ? Number(inputs.kc_end) : meta.kc_end;
    var baseW = weightedKc(meta.stages, meta.kc_ini, meta.kc_mid, meta.kc_end);
    var adjW = weightedKc(meta.stages, kcIni, kcMid, kcEnd);
    var kcRatio = baseW > 0 ? adjW / baseW : 1.0;
    var et0Ratio = siteEt0Factor > 0 ? et0Factor / siteEt0Factor : 1.0;

    var baseEtc = metric.etc_mm !== null && metric.etc_mm !== undefined ? Number(metric.etc_mm) : Math.max(metric.need_m3ha / 10 - meta.extra_water_mm, 0);
    var basePeff = metric.peff_mm !== null && metric.peff_mm !== undefined ? Number(metric.peff_mm) : 0;

    var etcMm = baseEtc * kcRatio * et0Ratio;
    var impliedEt0Mm = adjW > 0 ? etcMm / adjW : 0;
    var peffMm = Math.min(basePeff, etcMm);
    var soilBuf = (inputs.available_soil_water_mm !== null && inputs.available_soil_water_mm !== '' && inputs.available_soil_water_mm !== undefined)
      ? Math.min(Math.max(Number(inputs.available_soil_water_mm), 0), 300) : 0;

    var netMm = Math.max(etcMm - peffMm - soilBuf, 0) + (meta.extra_water_mm || 0);
    var netM3Ha = mmToM3Ha(netMm);
    var grossMm = netMm / eff;
    var grossM3Ha = mmToM3Ha(grossMm);

    var missing = [];
    if (!(inputs.available_soil_water_mm !== null && inputs.available_soil_water_mm !== '' && inputs.available_soil_water_mm !== undefined)) {
      missing.push('pre_season_soil_water');
    }
    if (!(inputs.soil_salinity_ece !== null && inputs.soil_salinity_ece !== '' && inputs.soil_salinity_ece !== undefined)) {
      missing.push('soil_salinity_ece');
    }
    if (!inputs.irrigation_efficiency) { missing.push('measured_irrigation_efficiency'); }
    missing.push('irrigation_water_ecw');

    return {
      crop: cropKey,
      name: meta.name,
      family: meta.family,
      legume: meta.legume,
      area_ha: areaHa,
      sow: metric.sow,
      harvest: metric.harvest,
      season_days: meta.season_days,
      stages: meta.stages,
      fits: metric.fits,
      heat_risk: metric.heat_risk,
      coefficients: {
        kc_ini: Number(kcIni.toFixed(2)),
        kc_mid: Number(kcMid.toFixed(2)),
        kc_mid_adj: Number(((metric.kc_mid_adj || kcMid) * kcRatio).toFixed(2)),
        kc_end: Number(kcEnd.toFixed(2)),
        kc_weighted: Number(adjW.toFixed(3)),
        kc_source: meta.kc_source,
        kc_status: meta.kc_status,
        et0_factor: Number(et0Factor.toFixed(2))
      },
      mm: {
        et0: Math.round(impliedEt0Mm),
        etc: Math.round(etcMm),
        peff: Math.round(peffMm),
        soil_buffer: Math.round(soilBuf),
        extra: Math.round(meta.extra_water_mm || 0),
        net: Math.round(netMm),
        gross: Math.round(grossMm)
      },
      per_ha: {
        etc_m3: Math.round(mmToM3Ha(etcMm)),
        peff_m3: Math.round(mmToM3Ha(peffMm)),
        net_m3: Math.round(netM3Ha),
        gross_m3: Math.round(grossM3Ha)
      },
      field_total: {
        net_m3: Math.round(m3HaToFieldM3(netM3Ha, areaHa)),
        gross_m3: Math.round(m3HaToFieldM3(grossM3Ha, areaHa))
      },
      irrigation: {
        method: methodKey,
        efficiency: eff,
        custom: Boolean(inputs.irrigation_efficiency),
        source: methodInfo.source
      },
      salinity: salinityCheck(meta, inputs.soil_salinity_ece),
      missing: missing
    };
  }

  function compareAllCropsWater(station, inputs, D) {
    return Object.keys(D.crop_catalog).map(function (k) {
      return calculateCropWater(k, station, inputs, D);
    }).filter(Boolean).sort(function (a, b) {
      return a.per_ha.net_m3 - b.per_ha.net_m3;
    });
  }

  // ------------------------------------------------------------------ 3. EcoScore (0-100)
  function computeEcoScore(plan, station, profile, D, lang) {
    var uz = lang === 'uz';
    var cat = D.crop_catalog;
    var years = plan.years;
    var n = years.length;
    var seq = years.map(function (y) { return y.option; });
    var allCrops = [];
    years.forEach(function (y) { y.crops.forEach(function (c) { allCrops.push(c); }); });
    var prev = (profile.previous_crops || []).filter(function (c) { return Boolean(cat[c]); });
    var budget = Number(profile.water_budget_m3_ha || 8000);
    var soilEce = (profile.soil_salinity_ece !== null && profile.soil_salinity_ece !== '' && profile.soil_salinity_ece !== undefined)
      ? Number(profile.soil_salinity_ece) : null;
    var soilOm = (profile.soil_organic_matter_pct !== null && profile.soil_organic_matter_pct !== '' && profile.soil_organic_matter_pct !== undefined)
      ? Number(profile.soil_organic_matter_pct) : null;

    var positives = [], risks = [], recs = [], uncertainty = [];

    // 1. Water efficiency (0-30)
    var cottonNeed = station.baseline_crops.cotton ? station.baseline_crops.cotton.need_m3ha : 12000;
    var meanWater = plan.water_per_year;
    var maxWater = Math.max.apply(null, years.map(function (y) { return y.water; }));
    var overYears = years.filter(function (y) { return y.water > budget + 1e-6; }).length;
    var relVsCotton = Math.max(Math.min(1 - (cottonNeed > 0 ? meanWater / cottonNeed : 1), 0.70), -0.30);
    var waterRelPts = Math.max(0, Math.min(22, 10 + relVsCotton * 22));
    var budgetPts = overYears === 0
      ? 6 + Math.min(Math.max((budget - maxWater) / budget, 0) * 6, 2)
      : Math.max(0, 4 - 2 * overYears);
    var waterScore = Math.round(Math.min(30, Math.max(0, waterRelPts + budgetPts)) * 10) / 10;

    if (overYears === 0) {
      positives.push(uz
        ? 'Taxminiy yillik sugʻorish talabi (' + Math.round(meanWater).toLocaleString('en-US').replace(/,/g, ' ') + ' m³/ga) barcha 5 yilda suv byudjetiga sigʻadi.'
        : 'Estimated annual irrigation demand (' + Math.round(meanWater).toLocaleString('en-US') + ' m³/ha/yr) stays within the farm water budget in all 5 years.');
    } else {
      risks.push(uz
        ? '5 yildan ' + overYears + ' yilida suv ehtiyoji byudjetdan (' + Math.round(budget).toLocaleString('en-US').replace(/,/g, ' ') + ' m³/ga) oshib ketadi.'
        : 'Estimated water need exceeds the ' + Math.round(budget).toLocaleString('en-US') + ' m³/ha budget in ' + overYears + ' of 5 years.');
      recs.push(uz
        ? 'Suv tanqisligini oldini olish uchun suv talabi yuqori ekinlarni almashtiring yoki sugʻorish samaradorligini oshiring.'
        : 'Replace high-demand summer crops or improve irrigation efficiency to avoid deficit years.');
    }

    // 2. Rotation diversity (0-20)
    var famSet = {}, cropSet = {};
    allCrops.forEach(function (c) { if (cat[c]) { famSet[cat[c].family] = true; cropSet[c] = true; } });
    var nFam = Object.keys(famSet).length, nCrops = Object.keys(cropSet).length;
    var divScore = Math.round(Math.min(20, Math.min(nFam, 4) * 3.5 + Math.min(nCrops, 4) * 1.5) * 10) / 10;
    if (nFam >= 3) {
      positives.push(uz
        ? nFam + ' ta botanik oila va ' + nCrops + ' ta ekin turi boʻyicha almashlab ekish.'
        : 'Rotates across ' + nFam + ' botanical families and ' + nCrops + ' distinct crops.');
    } else {
      risks.push(uz
        ? 'Botanik xilma-xillik past (' + nFam + ' oila) — tuproq charchashi va zararkunanda xavfi oshadi.'
        : 'Low botanical diversity (' + nFam + ' families across 5 years) elevates pest and soil-fatigue risks.');
      recs.push(uz
        ? 'Boshqa botanik oiladagi ekinlarni (masalan, dukkakli yoki kungaboqar) qoʻshing.'
        : 'Introduce crops from underrepresented botanical families (e.g., Fabaceae or Asteraceae).');
    }

    // 3. Monoculture avoidance (0-15)
    var repeats = 0;
    if (prev.length && years[0].crops[0] === prev[prev.length - 1] && prev[prev.length - 1] !== 'alfalfa') {
      repeats += 1;
    }
    for (var i = 1; i < n; i++) {
      if (seq[i] === seq[i - 1] && seq[i] !== 'alfalfa') { repeats += 1; }
    }
    var famStreaks = 0;
    for (var j = 0; j < n - 2; j++) {
      var f0 = years[j].crops.filter(function (c) { return c !== 'alfalfa' && cat[c]; }).map(function (c) { return cat[c].family; });
      var f1 = years[j + 1].crops.filter(function (c) { return c !== 'alfalfa' && cat[c]; }).map(function (c) { return cat[c].family; });
      var f2 = years[j + 2].crops.filter(function (c) { return c !== 'alfalfa' && cat[c]; }).map(function (c) { return cat[c].family; });
      if (f0.some(function (f) { return f1.indexOf(f) >= 0 && f2.indexOf(f) >= 0; })) { famStreaks += 1; }
    }
    var cottonBroken = (plan.broken_rules || []).indexOf('cotton_run') >= 0;
    var monoScore = Math.round(Math.max(0, 15 - 4 * repeats - 4 * famStreaks - (cottonBroken ? 3 : 0)) * 10) / 10;
    if (repeats === 0 && famStreaks === 0) {
      positives.push(uz ? 'Bir ekinning ketma-ket takrorlanishi va 3 yillik oila zanjiri yoʻq.' : 'No consecutive same-crop repeats or 3-year same-family streaks.');
    } else {
      risks.push(uz ? repeats + ' marta ketma-ket takroriy ekish aniqlandi (avvalgi ekin tarixi bilan).' : repeats + ' consecutive repeat transition(s) detected (including prior history if provided).');
      recs.push(uz ? 'Bir xil ekinlar orasida kamida bir yil tanaffus qiling.' : 'Separate identical crops by at least one break year.');
    }

    // 4. Legume integration (0-15)
    var legYears = years.filter(function (y) {
      return y.crops.some(function (c) { return cat[c] && cat[c].legume; });
    }).length;
    var legScore = legYears >= 2 ? 15 : (legYears === 1 ? 9 : 0);
    if (legYears >= 2) {
      positives.push(uz ? '5 yildan ' + legYears + ' yilida azot toʻplovchi dukkakli ekinlar kiritilgan.' : 'Includes nitrogen-fixing legumes in ' + legYears + ' of 5 years.');
    } else if (legYears === 1) {
      positives.push(uz ? 'Rejada 1 yil dukkakli ekin bor.' : 'Includes 1 legume break year for biological nitrogen fixation.');
      recs.push(uz ? 'Ikkinchi dukkakli yil (yoki bugʻdoy + mosh) qoʻshish mineral azot sarfini kamaytirishi mumkin.' : 'Adding a second legume year (or wheat + mung bean) can further support soil nitrogen.');
    } else {
      risks.push(uz ? '5 yillik rejada dukkakli ekin yoʻq — biologik azot toʻplash imkoniyati boy berilgan.' : 'No legume crop in the 5-year plan; misses biological nitrogen fixation benefits.');
      recs.push(uz ? 'Shoʻrlanish mos kelsa, noʻxat, mosh (takroriy ekin) yoki beda qoʻshing.' : 'Include chickpea, mung bean (after wheat), or alfalfa where salinity permits.');
    }

    // 5. Soil conservation potential (0-10)
    var winterYrs = years.filter(function (y) { return y.crops.some(function (c) { return WINTER_COVER[c]; }); }).length;
    var perYrs = years.filter(function (y) { return y.crops.some(function (c) { return PERENNIAL[c]; }); }).length;
    var dblYrs = years.filter(function (y) { return y.crops.length > 1; }).length;
    var soilPts = Math.min(4, winterYrs * 2) + Math.min(4, perYrs * 2) + Math.min(2, dblYrs * 1.5);
    if (winterYrs >= 1 && legYears >= 1 && soilPts < 6) { soilPts = Math.min(10, soilPts + 2); }
    var soilScore = Math.round(Math.min(10, soilPts) * 10) / 10;
    if (winterYrs >= 2 || perYrs >= 2) {
      positives.push(uz ? 'Kuzgi ekinlar va/yoki koʻp yillik beda tuproqni shamol va suv eroziyasidan himoya qiladi.' : 'Winter and/or perennial cover helps protect topsoil against wind and water erosion.');
    }

    // 6. Field compatibility (0-10)
    var highHeat = years.filter(function (y) { return y.heat_risk === 'high'; }).length;
    var frostYrs = years.filter(function (y) { return Math.max(y.p_frost || 0, y.p_winterkill || 0) > 0.1; }).length;
    var unfitClim = (plan.broken_rules || []).indexOf('climate') >= 0;
    var climPts = Math.max(0, 6 - (unfitClim ? 3 : 0) - 1.2 * highHeat - 1.0 * frostYrs);

    var salPts = 2.5, salMismatches = 0, salBad = [];
    if (soilEce !== null) {
      years.forEach(function (y) {
        y.crops.forEach(function (c) {
          if (cat[c] && soilEce > cat[c].salinity_ece_threshold) {
            salMismatches += 1;
            if (salBad.indexOf(c) < 0) { salBad.push(c); }
          }
        });
      });
      if (salMismatches === 0) {
        salPts = 4.0;
        positives.push(uz ? 'Barcha ekinlar kiritilgan shoʻrlanish darajasiga (ECe ' + soilEce.toFixed(1) + ' dS/m) mos keladi.' : 'All planned crops fit measured soil salinity (ECe ' + soilEce.toFixed(1) + ' dS/m, FAO-29).');
      } else {
        salPts = Math.max(0, 4 - 1.5 * salMismatches);
        var badNames = salBad.map(function (c) { return cat[c].name[lang]; }).join(', ');
        risks.push(uz ? 'Tuproq shoʻrlanishi (' + soilEce.toFixed(1) + ' dS/m) FAO-29 chegarasidan ' + salMismatches + ' ekin-yilda yuqori: ' + badNames + '.' : 'Measured soil salinity (' + soilEce.toFixed(1) + ' dS/m) exceeds FAO-29 thresholds in ' + salMismatches + ' crop-year(s): ' + badNames + '.');
        recs.push(uz ? 'Shoʻrga chidamli ekinlar (arpa, paxta, joʻxori, bugʻdoy) yoki drenaj/shoʻr yuvishni koʻrib chiqing.' : 'Favor salt-tolerant crops (barley, cotton, sorghum, winter wheat) or verify field drainage.');
      }
    } else {
      uncertainty.push(uz ? 'Tuproq shoʻrlanishi (ECe) kiritilmagan — neytral baza qoʻllanildi; laboratoriya tahlili tavsiya etiladi.' : 'Soil salinity (ECe) not provided — neutral baseline used; verify with a soil laboratory test.');
    }
    var compatScore = Math.round(Math.min(10, climPts + salPts) * 10) / 10;

    if (!prev.length) {
      uncertainty.push(uz ? 'Avvalgi ekinlar tarixi kiritilmagan — 1-yil almashinuv tekshiruvi tarixsiz bajarildi.' : 'Previous crop history omitted — Year 1 transition evaluated without prior-season context.');
    }
    if (soilOm === null || !profile.soil_type || profile.soil_type === 'unknown') {
      uncertainty.push(uz ? 'Tuproq organik moddasi yoki turi kiritilmagan — tuproq bahosi faqat almashlab ekish tarkibiga asoslanadi.' : 'Soil organic matter and/or texture omitted — soil score reflects rotation structure only.');
    }
    if (soilOm !== null && soilOm < 1.0) {
      recs.push(uz ? 'Organik modda past (' + soilOm.toFixed(1) + '%): beda, dukkaklilar va oʻsimlik qoldiqlarini saqlashga ustuvorlik bering.' : 'Low soil organic matter (' + soilOm.toFixed(1) + '%): prioritize alfalfa, legumes, and residue retention.');
    }

    var total = Math.round(Math.min(100, Math.max(0, waterScore + divScore + monoScore + legScore + soilScore + compatScore)));
    var grade = total >= 80 ? 'A' : (total >= 65 ? 'B' : (total >= 50 ? 'C' : 'D'));

    return {
      score: total,
      grade: grade,
      components: [
        { key: 'water_efficiency', score: waterScore, max: 30, weight: 30, label: uz ? 'Suv samaradorligi' : 'Water Efficiency', detail: Math.round(meanWater).toLocaleString('en-US') + ' m³/ha/yr (' + overYears + (uz ? ' yil oshiq' : ' yr over') + ')' },
        { key: 'rotation_diversity', score: divScore, max: 20, weight: 20, label: uz ? 'Almashlab ekish xilma-xilligi' : 'Rotation Diversity', detail: nFam + (uz ? ' oila, ' : ' families, ') + nCrops + (uz ? ' ekin' : ' crops') },
        { key: 'monoculture_avoidance', score: monoScore, max: 15, weight: 15, label: uz ? 'Takroriy ekishdan qochish' : 'Monoculture Avoidance', detail: repeats + (uz ? ' takror, ' : ' repeat(s), ') + famStreaks + (uz ? ' oila zanjiri' : ' family streak(s)') },
        { key: 'legume_integration', score: legScore, max: 15, weight: 15, label: uz ? 'Dukkakli ekinlar ulushi' : 'Legume Integration', detail: legYears + ' / 5 ' + (uz ? 'yil' : 'years') },
        { key: 'soil_conservation', score: soilScore, max: 10, weight: 10, label: uz ? 'Tuproqni muhofaza qilish' : 'Soil Conservation Potential', detail: winterYrs + (uz ? ' kuzgi, ' : ' winter, ') + perYrs + (uz ? ' koʻp yillik' : ' perennial') },
        { key: 'field_compatibility', score: compatScore, max: 10, weight: 10, label: uz ? 'Dala sharoitiga moslik' : 'Field Compatibility', detail: soilEce !== null ? ('ECe ' + soilEce.toFixed(1) + ' dS/m + ' + (uz ? 'iqlim' : 'climate')) : (uz ? 'Iqlim (shoʻrlanish nomaʼlum)' : 'Climate (salinity unmeasured)') }
      ],
      positives: positives,
      risks: risks,
      recommendations: recs,
      uncertainty: uncertainty,
      disclaimer: uz
        ? 'DalaShift EcoScore (0–100) mavjud kiritmalar va ochiq qoidalarga asoslangan qaror qoʻllab-quvvatlash koʻrsatkichidir; u laboratoriya tuproq tahlili emas.'
        : 'DalaShift EcoScore (0–100) is a transparent decision-support indicator based on documented rules and available inputs, not a validated laboratory soil-health measurement.'
    };
  }

  // ------------------------------------------------------------------ 4. Client-side 5-Year Rotation Engine
  function climateFactor(m, losses) {
    var f = 1 - (losses.heat_risk[m.heat_risk] || 0);
    f *= 1 - losses.frost_loss_when_hit * (m.p_frost || 0);
    f *= 1 - losses.winterkill_loss_when_hit * (m.p_winterkill || 0);
    f *= 1 - losses.gdd_shortfall_loss * (1 - (m.p_gdd_ok !== undefined ? m.p_gdd_ok : 1));
    return f;
  }

  function buildOptions(metrics, D) {
    var cat = D.crop_catalog;
    var cfg = D.planner_config.cfg;
    var rules = D.planner_config.rules;
    var losses = cfg.climate_yield_losses;
    var exempt = {};
    (rules.hard_rules.family_rule_exempt || []).forEach(function (c) { exempt[c] = true; });
    var realismCrops = {};
    (cfg.yield_realism_crops || []).forEach(function (c) { realismCrops[c] = true; });
    var realismFac = cfg.yield_realism_factor || 1.0;

    var fams = [];
    Object.keys(cat).forEach(function (k) {
      if (fams.indexOf(cat[k].family) < 0) { fams.push(cat[k].family); }
    });
    fams.sort();
    var famBit = {};
    fams.forEach(function (f, i) { famBit[f] = 1 << i; });

    var groups = [];
    Object.keys(cat).forEach(function (k) {
      if (cat[k].planner_enabled && cat[k].role !== 'second_crop' && metrics[k]) {
        groups.push([k]);
      }
    });
    (rules.hard_rules.double_crops || []).forEach(function (pair) {
      if (pair.every(function (c) { return cat[c] && cat[c].planner_enabled && metrics[c]; })) {
        groups.push(pair.slice());
      }
    });

    return groups.map(function (crops) {
      var fits = true, water = 0, revenue = 0, cost = 0, fBits = 0, fRuleBits = 0;
      var legume = false, fresh = false, maxRisk = 'low', pFrost = 0, pWk = 0;
      var areaCap = {};
      crops.forEach(function (c) {
        var r = cat[c], m = metrics[c];
        var cf = climateFactor(m, losses);
        fits = fits && Boolean(m.fits);
        water += Number(m.need_m3ha);
        revenue += r.yield_t_ha * r.price_usd_t * cf * (realismCrops[c] ? realismFac : 1.0);
        cost += r.cost_usd_ha;
        fBits |= famBit[r.family];
        if (!exempt[c]) { fRuleBits |= famBit[r.family]; }
        if (r.legume) { legume = true; }
        if (String(r.local_market_tag || '').indexOf('fresh') === 0) { fresh = true; }
        if (RISK_ORDER[m.heat_risk] > RISK_ORDER[maxRisk]) { maxRisk = m.heat_risk; }
        if ((m.p_frost || 0) > pFrost) { pFrost = m.p_frost || 0; }
        if ((m.p_winterkill || 0) > pWk) { pWk = m.p_winterkill || 0; }
        if (r.max_area_share < 1) { areaCap[c] = Math.floor(r.max_area_share * T_YEARS + 1e-9); }
      });
      return {
        key: crops.join('+'),
        crops: crops,
        fits: fits,
        water: water,
        revenue: revenue,
        cost: cost,
        famBits: fBits,
        famRuleBits: fRuleBits,
        legume: legume,
        mainLegume: Boolean(cat[crops[0]].legume),
        cotton: crops.indexOf('cotton') >= 0,
        wheat: crops.indexOf('winter_wheat') >= 0,
        alfalfa: crops.length === 1 && crops[0] === 'alfalfa',
        winterCover: Boolean(WINTER_COVER[crops[0]] || PERENNIAL[crops[0]]),
        fresh: fresh,
        heat_risk: maxRisk,
        p_frost: pFrost,
        p_winterkill: pWk,
        areaCap: areaCap
      };
    });
  }

  function bitCount(x) {
    var c = 0;
    while (x) { x &= x - 1; c += 1; }
    return c;
  }

  function evaluateSequence(seqIdx, opts, profile, D, disc, salBadCount) {
    var rules = D.planner_config.rules;
    var cfg = D.planner_config.cfg;
    var hr = rules.hard_rules, hs = rules.health_score, eff = rules.rotation_effects;
    var budget = Number(profile.water_budget_m3_ha || 8000);
    var maxFresh = profile.max_fresh_years !== undefined ? Number(profile.max_fresh_years) : cfg.max_fresh_market_years;
    var mustCot = Number(profile.must_cotton_years || 0);
    var mustWht = Number(profile.must_wheat_years || 0);
    var maxCotRun = hr.max_consecutive_cotton_years;
    var alfMin = hr.multi_year_crops.alfalfa.min_years;
    var alfMax = hr.multi_year_crops.alfalfa.max_years;

    var o0 = opts[seqIdx[0]], o1 = opts[seqIdx[1]], o2 = opts[seqIdx[2]], o3 = opts[seqIdx[3]], o4 = opts[seqIdx[4]];
    var arr = [o0, o1, o2, o3, o4];

    var broken = [];
    if (!(o0.fits && o1.fits && o2.fits && o3.fits && o4.fits)) { broken.push('climate'); }
    var waterTotal = 0, waterExcess = 0, cotCount = 0, whtCount = 0, freshCount = 0, legCount = 0, winterCov = 0, salPen = 0;
    var cotRun = 0, maxCot = 0, alfRun = 0, maxAlf = 0, badAlf = false;
    var cropCounts = {};

    for (var t = 0; t < 5; t++) {
      var o = arr[t];
      waterTotal += o.water;
      if (o.water > budget + 1e-6) { waterExcess += (o.water - budget); }
      if (o.cotton) { cotCount++; cotRun++; if (cotRun > maxCot) { maxCot = cotRun; } } else { cotRun = 0; }
      if (o.wheat) { whtCount++; }
      if (o.fresh) { freshCount++; }
      if (o.legume) { legCount++; }
      if (o.winterCover) { winterCov++; }
      salPen += salBadCount[seqIdx[t]];
      if (o.alfalfa) {
        alfRun++;
        if (alfRun > maxAlf) { maxAlf = alfRun; }
      } else {
        if (alfRun > 0 && alfRun < alfMin) { badAlf = true; }
        alfRun = 0;
      }
      for (var ci = 0; ci < o.crops.length; ci++) {
        var ck = o.crops[ci];
        cropCounts[ck] = (cropCounts[ck] || 0) + 1;
      }
    }
    if (waterExcess > 0) { broken.push('water'); }
    if (maxCot > maxCotRun) { broken.push('cotton_run'); }
    var famBroken = ((o0.famRuleBits & o1.famRuleBits & o2.famRuleBits) !== 0) ||
      ((o1.famRuleBits & o2.famRuleBits & o3.famRuleBits) !== 0) ||
      ((o2.famRuleBits & o3.famRuleBits & o4.famRuleBits) !== 0);
    if (famBroken) { broken.push('family_run'); }
    if (badAlf || maxAlf > alfMax) { broken.push('alfalfa_stand'); }
    if (freshCount > maxFresh) { broken.push('market'); }

    // area caps
    var areaBroken = false;
    for (var ai = 0; ai < 5; ai++) {
      var caps = arr[ai].areaCap;
      for (var ck2 in caps) {
        if (Object.prototype.hasOwnProperty.call(caps, ck2) && (cropCounts[ck2] || 0) > caps[ck2]) {
          areaBroken = true; break;
        }
      }
      if (areaBroken) { break; }
    }
    if (areaBroken) { broken.push('area'); }
    if (cotCount < mustCot) { broken.push('must_cotton'); }
    if (whtCount < mustWht) { broken.push('must_wheat'); }

    // profit with rotation effects
    var npv = 0, profitTotal = 0, sameRepeats = 0, repRun = 0;
    var profitY = [0, 0, 0, 0, 0], yfY = [1, 1, 1, 1, 1];
    for (var y = 0; y < 5; y++) {
      var cur = arr[y], prev = y > 0 ? arr[y - 1] : null;
      var isSame = prev && seqIdx[y] === seqIdx[y - 1] && !cur.alfalfa;
      if (isSame) { sameRepeats++; repRun++; } else { repRun = 0; }
      var mult = 1 - Math.min(eff.same_crop_repeat_penalty_per_year * repRun, eff.same_crop_repeat_penalty_max);
      var bonus = 1.0;
      if (prev && prev.alfalfa && !cur.alfalfa) { bonus = 1 + eff.after_alfalfa_bonus; }
      else if (prev && prev.legume && !cur.mainLegume) { bonus = 1 + eff.after_legume_bonus; }
      var est = (cur.alfalfa && !(prev && prev.alfalfa)) ? eff.alfalfa_establishment_yield_factor : 1.0;
      var fac = mult * bonus * est;
      var py = cur.revenue * fac - cur.cost;
      yfY[y] = fac;
      profitY[y] = py;
      profitTotal += py;
      npv += py * disc[y];
    }

    var nFam = bitCount(o0.famBits | o1.famBits | o2.famBits | o3.famBits | o4.famBits);
    var agrBroken = (maxCot > maxCotRun ? 1 : 0) + (famBroken ? 1 : 0) + ((badAlf || maxAlf > alfMax) ? 1 : 0);
    var health = hs.start - hs.per_same_crop_next_year * sameRepeats
      - (legCount === 1 ? hs.only_one_legume_year : 0)
      - (legCount === 0 ? hs.no_legume_year : 0)
      - (nFam < 4 ? hs.fewer_than_4_families : 0)
      - (nFam < 3 ? hs.fewer_than_3_families : 0)
      - hs.per_broken_hard_rule * agrBroken;
    health = Math.max(0, Math.min(10, health));

    return {
      seqIdx: seqIdx.slice(),
      feasible: broken.length === 0,
      broken: broken,
      waterTotal: waterTotal,
      waterExcess: waterExcess,
      npv: npv,
      profitTotal: profitTotal,
      profitY: profitY,
      yfY: yfY,
      health: health,
      nFam: nFam,
      legCount: legCount,
      winterCov: winterCov,
      salPen: salPen,
      soilObj: 3.0 * health + 2.0 * nFam + 2.5 * Math.min(legCount, 2) + 1.5 * Math.min(winterCov, 3) - 6.0 * salPen
    };
  }

  function hydratePlan(ev, kind, opts, station, profile, D, lang) {
    var u = D.planner_config.cfg.money.profit_uncertainty;
    var area = Math.max(Number(profile.area_ha) || 1, 0.01);
    var methodInfo = D.irrigation_methods[profile.irrigation_method || 'furrow'] || D.irrigation_methods.furrow;
    var eff = profile.irrigation_efficiency ? Number(profile.irrigation_efficiency) : methodInfo.efficiency;
    var metrics = station.baseline_crops;
    var uz = lang === 'uz';

    var years = ev.seqIdx.map(function (idx, y) {
      var o = opts[idx];
      var p = ev.profitY[y];
      var lo = Math.min(p * (1 - u), p * (1 + u)), hi = Math.max(p * (1 - u), p * (1 + u));
      var reasonParts = [];
      if (o.legume) { reasonParts.push(uz ? 'Azot toʻplovchi dukkakli tanaffus' : 'Nitrogen-fixing legume break'); }
      if (o.alfalfa) { reasonParts.push(uz ? 'Koʻp yillik ildiz qoplami' : 'Perennial soil-restoring stand'); }
      if (o.wheat && o.crops.length > 1) { reasonParts.push(uz ? 'Qishki qoplam + takroriy dukkakli' : 'Winter cover + double-crop legume'); }
      else if (o.wheat || o.crops[0] === 'barley') { reasonParts.push(uz ? 'Kam suvli kuzgi don' : 'Low-water winter cereal'); }
      if (o.water <= 0.65 * Number(profile.water_budget_m3_ha || 8000)) { reasonParts.push(uz ? 'Suvni tejaydi' : 'Water-efficient choice'); }
      if (ev.yfY[y] > 1.01) { reasonParts.push(uz ? 'Dukkaklidan keyingi hosil ustamasi' : 'Post-legume rotation yield credit'); }
      if (!reasonParts.length) { reasonParts.push(uz ? 'Iqlim va suv chegarasiga mos' : 'Fits local climate and water budget'); }

      return {
        year: y + 1,
        option: o.key,
        crops: o.crops.slice(),
        name: o.crops.map(function (c) { return D.crop_catalog[c].name[lang]; }).join(' + '),
        sow: metrics[o.crops[0]].sow,
        harvest: metrics[o.crops[o.crops.length - 1]].harvest,
        water: Math.round(o.water),
        gross_water: Math.round(o.water / eff),
        field_net_m3: Math.round(o.water * area),
        field_gross_m3: Math.round((o.water / eff) * area),
        profit: p,
        low: Math.round(lo),
        high: Math.round(hi),
        yield_factor: ev.yfY[y],
        heat_risk: o.heat_risk,
        p_frost: o.p_frost,
        p_winterkill: o.p_winterkill,
        legume: o.legume,
        reason: reasonParts.join(' · ')
      };
    });

    var py = ev.profitTotal / 5;
    var plan = {
      kind: kind,
      sequence: years.map(function (y) { return y.option; }),
      years: years,
      feasible: ev.feasible,
      broken_rules: ev.broken.slice(),
      npv: ev.npv,
      profit_total: ev.profitTotal,
      profit_per_year: py,
      profit_per_year_range: { low: Math.min(py * (1 - u), py * (1 + u)), high: Math.max(py * (1 - u), py * (1 + u)) },
      water_total: Math.round(ev.waterTotal),
      water_per_year: ev.waterTotal / 5,
      gross_water_total: Math.round(ev.waterTotal / eff),
      gross_water_per_year: Math.round((ev.waterTotal / 5) / eff),
      field_net_total: Math.round(ev.waterTotal * area),
      field_gross_total: Math.round((ev.waterTotal / eff) * area),
      health: ev.health,
      n_families: ev.nFam
    };
    plan.ecoscore = computeEcoScore(plan, station, profile, D, lang);
    return plan;
  }

  function checkHistoryAllowed(seqIdx, opts, prevCrops, D) {
    if (!prevCrops || !prevCrops.length) { return true; }
    var cat = D.crop_catalog;
    var prev = prevCrops.filter(function (c) { return Boolean(cat[c]); });
    if (!prev.length) { return true; }
    var hr = D.planner_config.rules.hard_rules;
    var maxCot = hr.max_consecutive_cotton_years;
    var cotTrail = 0;
    for (var i = prev.length - 1; i >= 0; i--) {
      if (prev[i] === 'cotton') { cotTrail++; } else { break; }
    }
    if (cotTrail >= maxCot && opts[seqIdx[0]].cotton) { return false; }
    if (cotTrail === maxCot - 1 && maxCot >= 2 && opts[seqIdx[0]].cotton && opts[seqIdx[1]].cotton) { return false; }

    var maxFam = hr.max_same_family_run_years;
    if (prev.length >= maxFam) {
      var recent = prev.slice(prev.length - maxFam);
      var allNonAlf = recent.every(function (c) { return c !== 'alfalfa'; });
      if (allNonAlf) {
        var f0 = cat[recent[0]].family;
        if (recent.every(function (c) { return cat[c].family === f0; })) {
          var firstOpt = opts[seqIdx[0]];
          if (firstOpt.crops.some(function (c) { return c !== 'alfalfa' && cat[c].family === f0; })) {
            return false;
          }
        }
      }
    }
    return true;
  }

  function optimizeFieldRotation(station, profile, D, lang, customBaselineSeq, climateMode) {
    var metrics = climateMode === 'hotter' ? station.hotter_crops : station.baseline_crops;
    var effProfile = Object.assign({}, profile);
    if (climateMode === 'less_water') {
      effProfile.water_budget_m3_ha = Math.round(Number(profile.water_budget_m3_ha || 8000) * 0.8);
    }
    var opts = buildOptions(metrics, D);
    var cfg = D.planner_config.cfg;
    var r = cfg.discount_rate;
    var disc = [1, 2, 3, 4, 5].map(function (t) { return 1 / Math.pow(1 + r, t); });
    var budget = Number(effProfile.water_budget_m3_ha || 8000);
    var soilEce = (effProfile.soil_salinity_ece !== null && effProfile.soil_salinity_ece !== '' && effProfile.soil_salinity_ece !== undefined)
      ? Number(effProfile.soil_salinity_ece) : null;
    var salBadCount = opts.map(function (o) {
      if (soilEce === null) { return 0; }
      return o.crops.filter(function (c) { return soilEce > D.crop_catalog[c].salinity_ece_threshold; }).length;
    });

    var optIndex = {};
    opts.forEach(function (o, i) { optIndex[o.key] = i; });

    var cands = [];
    opts.forEach(function (o, i) {
      if (o.fits && o.water <= budget + 1e-6) { cands.push(i); }
    });

    var feasHist = [], feasAny = [], nSeq = 0;
    if (cands.length > 0) {
      var k = cands.length;
      nSeq = Math.pow(k, 5);
      var seq = [0, 0, 0, 0, 0];
      for (var a = 0; a < k; a++) {
        seq[0] = cands[a];
        for (var b = 0; b < k; b++) {
          seq[1] = cands[b];
          for (var c = 0; c < k; c++) {
            seq[2] = cands[c];
            for (var d = 0; d < k; d++) {
              seq[3] = cands[d];
              for (var e = 0; e < k; e++) {
                seq[4] = cands[e];
                var ev = evaluateSequence(seq, opts, effProfile, D, disc, salBadCount);
                if (ev.feasible) {
                  feasAny.push(ev);
                  if (checkHistoryAllowed(seq, opts, effProfile.previous_crops, D)) {
                    feasHist.push(ev);
                  }
                }
              }
            }
          }
        }
      }
    }

    var pool = feasHist.length ? feasHist : feasAny;
    var historyEnforced = Boolean(feasHist.length && effProfile.previous_crops && effProfile.previous_crops.length);
    var status = pool.length ? 'ok' : 'relaxed';
    var plans = {};

    if (pool.length) {
      // Scenario A: Economic Priority
      var bestProfit = pool[0], bestWater = pool[0], bestSoil = pool[0];
      var minNpv = Infinity, maxNpv = -Infinity, minWat = Infinity, maxWat = -Infinity;
      for (var i = 0; i < pool.length; i++) {
        var cur = pool[i];
        if (cur.npv < minNpv) { minNpv = cur.npv; }
        if (cur.npv > maxNpv) { maxNpv = cur.npv; }
        if (cur.waterTotal < minWat) { minWat = cur.waterTotal; }
        if (cur.waterTotal > maxWat) { maxWat = cur.waterTotal; }
        if (cur.npv > bestProfit.npv || (cur.npv === bestProfit.npv && cur.waterTotal < bestProfit.waterTotal)) {
          bestProfit = cur;
        }
        if (cur.waterTotal < bestWater.waterTotal ||
            (cur.waterTotal === bestWater.waterTotal && (cur.health > bestWater.health || (cur.health === bestWater.health && cur.npv > bestWater.npv)))) {
          bestWater = cur;
        }
        if (cur.soilObj > bestSoil.soilObj ||
            (cur.soilObj === bestSoil.soilObj && (cur.waterTotal < bestSoil.waterTotal || (cur.waterTotal === bestSoil.waterTotal && cur.npv > bestSoil.npv)))) {
          bestSoil = cur;
        }
      }
      var npvSpan = (maxNpv - minNpv) || 1;
      var watSpan = (maxWat - minWat) || 1;
      var bw = cfg.balanced_weights;
      var bestBal = pool[0], bestBalScore = -Infinity;
      for (var j = 0; j < pool.length; j++) {
        var p = pool[j];
        var sc = bw.profit * (p.npv - minNpv) / npvSpan + bw.water * (maxWat - p.waterTotal) / watSpan + bw.health * p.health / 10;
        if (sc > bestBalScore || (sc === bestBalScore && p.npv > bestBal.npv)) {
          bestBalScore = sc; bestBal = p;
        }
      }
      plans.profit = hydratePlan(bestProfit, 'profit', opts, station, effProfile, D, lang);
      plans.water = hydratePlan(bestWater, 'water', opts, station, effProfile, D, lang);
      plans.soil_sustainability = hydratePlan(bestSoil, 'soil_sustainability', opts, station, effProfile, D, lang);
      plans.balanced = hydratePlan(bestBal, 'balanced', opts, station, effProfile, D, lang);
    } else {
      // Least-harmful fallback over climate-fit crops (capped to keep fast in browser)
      var fitCands = [];
      opts.forEach(function (o, i) { if (o.fits) { fitCands.push(i); } });
      fitCands.sort(function (a, b) { return opts[a].water - opts[b].water; });
      if (fitCands.length > 8) { fitCands = fitCands.slice(0, 8); }
      // ensure cotton/wheat included if required
      ['cotton', 'winter_wheat'].forEach(function (rk) {
        if (optIndex[rk] !== undefined && opts[optIndex[rk]].fits && fitCands.indexOf(optIndex[rk]) < 0) {
          fitCands.push(optIndex[rk]);
        }
      });
      var bestLH = null;
      var fk = fitCands.length;
      if (fk > 0) {
        var s2 = [0, 0, 0, 0, 0];
        for (var a2 = 0; a2 < fk; a2++) {
          s2[0] = fitCands[a2];
          for (var b2 = 0; b2 < fk; b2++) {
            s2[1] = fitCands[b2];
            for (var c2 = 0; c2 < fk; c2++) {
              s2[2] = fitCands[c2];
              for (var d2 = 0; d2 < fk; d2++) {
                s2[3] = fitCands[d2];
                for (var e2 = 0; e2 < fk; e2++) {
                  s2[4] = fitCands[e2];
                  var ev2 = evaluateSequence(s2, opts, effProfile, D, disc, salBadCount);
                  if (!bestLH || ev2.broken.length < bestLH.broken.length ||
                    (ev2.broken.length === bestLH.broken.length && (ev2.waterExcess < bestLH.waterExcess ||
                      (ev2.waterExcess === bestLH.waterExcess && ev2.npv > bestLH.npv)))) {
                    bestLH = ev2;
                  }
                }
              }
            }
          }
        }
      }
      if (bestLH) {
        plans.least_harm = hydratePlan(bestLH, 'least_harm', opts, station, effProfile, D, lang);
      }
    }

    // Evaluate baseline / custom proposed rotation
    var baseSeqKeys = (customBaselineSeq && customBaselineSeq.length === 5 && customBaselineSeq.every(function (k) { return optIndex[k] !== undefined; }))
      ? customBaselineSeq
      : ['winter_wheat', 'cotton', 'winter_wheat', 'cotton', 'winter_wheat'];
    var baseIdx = baseSeqKeys.map(function (k) { return optIndex[k]; });
    var baseEv = evaluateSequence(baseIdx, opts, effProfile, D, disc, salBadCount);
    var baseline = hydratePlan(baseEv, customBaselineSeq ? 'custom_baseline' : 'usual', opts, station, effProfile, D, lang);

    return {
      status: status,
      climateMode: climateMode || 'baseline',
      effectiveBudget: budget,
      n_sequences: nSeq,
      n_feasible: pool.length,
      history_enforced: historyEnforced,
      options: opts,
      plans: plans,
      baseline: baseline
    };
  }

  // ------------------------------------------------------------------ 5. NASA POWER Monthly Climatology API
  function fetchLiveNasaPower(lat, lon) {
    var url = 'https://power.larc.nasa.gov/api/temporal/climatology/point'
      + '?parameters=T2M_MAX,T2M_MIN,PRECTOTCORR,RH2M,WS2M,ALLSKY_SFC_SW_DWN'
      + '&community=AG&longitude=' + encodeURIComponent(Number(lon).toFixed(4))
      + '&latitude=' + encodeURIComponent(Number(lat).toFixed(4)) + '&format=JSON';
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;
    return fetch(url, controller ? { signal: controller.signal } : {})
      .then(function (r) {
        if (timer) { clearTimeout(timer); }
        if (!r.ok) { throw new Error('HTTP ' + r.status); }
        return r.json();
      })
      .then(function (json) {
        var params = json && json.properties && json.properties.parameter;
        if (!params || !params.T2M_MAX) { throw new Error('Unexpected NASA POWER payload'); }
        var months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        var daysInMo = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        return {
          retrieved_at: new Date().toISOString().slice(0, 10),
          lat: Number(lat),
          lon: Number(lon),
          tmax: months.map(function (m) { return Number(params.T2M_MAX[m]); }),
          tmin: months.map(function (m) { return Number(params.T2M_MIN[m]); }),
          rain_mm: months.map(function (m, i) { return Math.round(Number(params.PRECTOTCORR[m]) * daysInMo[i]); }),
          rh: months.map(function (m) { return Number(params.RH2M[m]); }),
          wind: months.map(function (m) { return Number(params.WS2M[m]); }),
          solar: months.map(function (m) { return Number(params.ALLSKY_SFC_SW_DWN[m]); })
        };
      });
  }

  // ------------------------------------------------------------------ 6. Printable / PDF Report Generator
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function generateFieldReportHtml(field, station, planRun, waterList, lang, D) {
    var uz = lang === 'uz';
    var today = new Date().toISOString().slice(0, 10);
    var scenarios = planRun.status === 'ok'
      ? [
        { key: 'profit', title: uz ? 'Ssenariy A — Iqtisodiy ustuvorlik' : 'Scenario A — Economic Priority' },
        { key: 'water', title: uz ? 'Ssenariy B — Suv tejamkorligi' : 'Scenario B — Water Efficiency' },
        { key: 'soil_sustainability', title: uz ? 'Ssenariy C — Tuproq barqarorligi' : 'Scenario C — Soil Sustainability' }
      ]
      : [{ key: 'least_harm', title: uz ? 'Eng kam zararli reja (cheklov yumshatilgan)' : 'Least-Harmful Plan (Relaxed)' }];

    var base = planRun.baseline;
    var bestEco = planRun.plans.soil_sustainability || planRun.plans.balanced || planRun.plans.least_harm;
    var methodInfo = D.irrigation_methods[field.irrigation_method || 'furrow'];
    var demoBanner = field.is_demo
      ? "<div class='demo-banner'>" + escHtml(uz
          ? 'DIQQAT: Bu hisobot namuna (simulyatsiya) dala uchun tayyorlangan. Dala kiritmalari illyustrativ; iqlim va sunʼiy yoʻldosh maʼlumotlari Qarshi stansiyasi uchun haqiqiy NASA/ESA kuzatuvlaridir.'
          : 'NOTICE: This report is generated for an ILLUSTRATIVE / SIMULATED DEMO FIELD. Field registration inputs are illustrative; climate and satellite telemetry come from real NASA/ESA archives for Karshi_field1.') + '</div>'
      : '';

    var scenRows = [
      "<tr><td><b>" + escHtml(uz ? 'Mavjud / Odatiy reja' : 'Existing / Baseline Plan') + "</b></td><td>" +
      escHtml(base.years.map(function (y) { return y.name; }).join(' → ')) + "</td><td>" +
      base.water_per_year.toLocaleString('en-US') + " m³/ha</td><td>" +
      base.field_gross_total.toLocaleString('en-US') + " m³</td><td><b>" +
      base.ecoscore.score + "/100 (" + base.ecoscore.grade + ")</b></td></tr>"
    ];
    scenarios.forEach(function (sc) {
      var p = planRun.plans[sc.key];
      if (!p) { return; }
      scenRows.push("<tr><td><b>" + escHtml(sc.title) + "</b></td><td>" +
        escHtml(p.years.map(function (y) { return y.name; }).join(' → ')) + "</td><td>" +
        p.water_per_year.toLocaleString('en-US') + " m³/ha</td><td>" +
        p.field_gross_total.toLocaleString('en-US') + " m³</td><td><b>" +
        p.ecoscore.score + "/100 (" + p.ecoscore.grade + ")</b></td></tr>");
    });

    var waterRows = waterList.slice(0, 10).map(function (w) {
      return "<tr><td>" + escHtml(w.name[lang]) + "</td><td>" + w.coefficients.kc_ini + " / " + w.coefficients.kc_mid + " / " + w.coefficients.kc_end +
        "</td><td>" + w.mm.etc + " mm</td><td>" + w.per_ha.net_m3.toLocaleString('en-US') + " m³/ha</td><td>" +
        w.per_ha.gross_m3.toLocaleString('en-US') + " m³/ha</td><td>" + w.field_total.gross_m3.toLocaleString('en-US') + " m³</td></tr>";
    }).join('');

    var ecoCompRows = bestEco.ecoscore.components.map(function (c) {
      return "<tr><td>" + escHtml(c.label) + " (" + c.weight + "%)</td><td><b>" + c.score + " / " + c.max + "</b></td><td>" + escHtml(c.detail) + "</td></tr>";
    }).join('');

    return "<!doctype html><html lang='" + lang + "'><head><meta charset='utf-8'>" +
      "<title>DalaShift Report — " + escHtml(field.field_name) + "</title>" +
      "<style>" +
      "body{font-family:'Inter',system-ui,Segoe UI,sans-serif;color:#1d2521;margin:0;padding:28px;background:#fff;line-height:1.45;font-size:13px}" +
      ".bar{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f5f3f;padding-bottom:12px;margin-bottom:18px}" +
      ".brand{font-size:20px;font-weight:800;color:#1f5f3f}.meta{font-size:11px;color:#5f6661;text-align:right}" +
      ".noprint{margin-bottom:18px;display:flex;gap:10px}.btn{background:#1f5f3f;color:#fff;border:0;padding:9px 16px;border-radius:8px;font-weight:600;cursor:pointer}" +
      ".btn2{background:#f3f1ea;color:#1d2521;border:1px solid #d7d3c8;padding:9px 16px;border-radius:8px;font-weight:600;cursor:pointer}" +
      ".demo-banner{background:#fff4db;border:1px solid #e6c678;color:#6b4e00;padding:10px 14px;border-radius:8px;margin-bottom:16px;font-weight:600}" +
      "h2{font-size:15px;color:#1f5f3f;border-bottom:1px solid #e4e1d8;padding-bottom:4px;margin:20px 0 8px}" +
      ".grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0 12px}" +
      ".kv{background:#faf9f6;border:1px solid #e4e1d8;border-radius:8px;padding:8px 10px}.kv span{display:block;font-size:11px;color:#6b716d}.kv b{font-size:13px}" +
      "table{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:12px}th,td{border:1px solid #e4e1d8;padding:6px 8px;text-align:left}th{background:#f6f3ea;font-weight:600}" +
      "ul{margin:6px 0;padding-left:18px}li{margin:3px 0}.foot{margin-top:24px;padding-top:10px;border-top:1px solid #e4e1d8;font-size:11px;color:#6b716d}" +
      "@media print{.noprint{display:none!important}body{padding:0}@page{margin:14mm}}" +
      "</style></head><body>" +
      "<div class='noprint'><button class='btn' onclick='window.print()'>" + escHtml(uz ? 'Chop etish / PDF saqlash' : 'Print / Save as PDF') + "</button>" +
      "<button class='btn2' onclick='window.close()'>" + escHtml(uz ? 'Yopish' : 'Close') + "</button></div>" +
      "<div class='bar'><div><div class='brand'>DalaShift — Green Spark 2026</div><div>" + escHtml(uz ? 'Ekologik dala tahlili va 5 yillik almashlab ekish hisoboti' : 'Environmental Field Analysis & 5-Year Crop Rotation Report') + "</div></div>" +
      "<div class='meta'>" + escHtml(uz ? 'Sana: ' : 'Date: ') + today + "<br>" + escHtml(station.name[lang]) + " (" + station.station_id + ")</div></div>" +
      demoBanner +
      "<h2>1. " + escHtml(uz ? 'Dala maʼlumotlari' : 'Field Information') + "</h2>" +
      "<div class='grid'>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Dala nomi' : 'Field Name') + "</span><b>" + escHtml(field.field_name) + "</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Hudud / Maydon' : 'Region / Area') + "</span><b>" + escHtml(field.region) + " · " + field.area_ha + " ha</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Koordinatalar' : 'Coordinates') + "</span><b>" + Number(field.lat).toFixed(4) + "° N, " + Number(field.lon).toFixed(4) + "° E</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Sugʻorish usuli va FIK' : 'Irrigation Method & Efficiency') + "</span><b>" + escHtml(uz ? methodInfo.label_uz : methodInfo.label_en) + " (" + Math.round(methodInfo.efficiency * 100) + "%)</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Suv byudjeti (sof)' : 'Net Water Budget') + "</span><b>" + Number(field.water_budget_m3_ha).toLocaleString('en-US') + " m³/ha/yr</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Tuproq maʼlumotlari' : 'Soil Inputs (Optional)') + "</span><b>" +
        escHtml((field.soil_type && field.soil_type !== 'unknown' ? field.soil_type : (uz ? 'Kiritilmagan' : 'Not provided')) +
        (field.soil_salinity_ece ? ' · ECe ' + field.soil_salinity_ece + ' dS/m' : '') +
        (field.soil_organic_matter_pct ? ' · OM ' + field.soil_organic_matter_pct + '%' : '')) + "</b></div>" +
      "</div>" +
      "<p><b>" + escHtml(uz ? 'Avvalgi ekinlar tarixi:' : 'Previous Crop History:') + "</b> " +
      escHtml((field.previous_crops && field.previous_crops.length) ? field.previous_crops.map(function (c) { return D.crop_catalog[c] ? D.crop_catalog[c].name[lang] : c; }).join(' → ') : (uz ? 'Kiritilmagan' : 'Not provided')) + "</p>" +

      "<h2>2. " + escHtml(uz ? 'Maʼlumot manbalari va shaffoflik' : 'Data Sources & Provenance') + "</h2>" +
      "<table><tr><th>" + escHtml(uz ? 'Manba' : 'Dataset') + "</th><th>" + escHtml(uz ? 'Davr' : 'Period') + "</th><th>" + escHtml(uz ? 'Aniqlik' : 'Resolution') + "</th><th>" + escHtml(uz ? 'Turi' : 'Classification') + "</th></tr>" +
      Object.keys(D.provenance).map(function (pk) {
        var pv = D.provenance[pk];
        return "<tr><td>" + escHtml(pv.source) + "</td><td>" + escHtml(pv.period) + "</td><td>" + escHtml(pv.resolution) + "</td><td>" + escHtml(pv.type) + "</td></tr>";
      }).join('') + "</table>" +

      "<h2>3. " + escHtml(uz ? 'Ekologik va iqlim koʻrsatkichlari' : 'Environmental & Climate Indicators') + "</h2>" +
      "<div class='grid'>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Jazirama kunlar (>35 °C)' : 'Hot days (>35 °C)') + "</span><b>" + Math.round(station.then.hot_days) + " → " + Math.round(station.now.hot_days) + " / yr</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Vegetatsiya yomgʻiri (Apr–Okt)' : 'Growing-Season Rain (Apr–Oct)') + "</span><b>" + Math.round(station.then.gs_rain) + " → " + Math.round(station.now.gs_rain) + " mm</b></div>" +
      "<div class='kv'><span>" + escHtml(uz ? 'Referens ET0 (Apr–Okt)' : 'Reference ET0 (Apr–Oct)') + "</span><b>" + Math.round(station.then.gs_et0) + " → " + Math.round(station.now.gs_et0) + " mm</b></div>" +
      "</div>" +
      (station.smap ? "<p><b>NASA SMAP L4 (9 km gridded estimate):</b> " + escHtml(uz
        ? 'Tayanch katak uchun NASA SMAP L4 maʼlumotlari ' + station.smap.year + '-yil bahoridan (' + station.smap.spring + ' m³/m³) yozigacha (' + station.smap.summer + ' m³/m³) taxminiy ildiz qatlami namligi ~' + station.smap.drop_pct + '% ga pasayganini koʻrsatadi (mintaqaviy katakli baho, alohida dala yoki sugʻorish oʻlchovi emas).'
        : 'NASA SMAP L4 data for the reference grid indicate an approximately ' + station.smap.drop_pct + '% decline in estimated root-zone soil moisture between spring (' + station.smap.spring + ' m³/m³) and summer (' + station.smap.summer + ' m³/m³) ' + station.smap.year + '. Regional gridded estimate, not a direct farm or irrigation measurement.') + "</p>" : '') +
      (station.hls ? "<p><b>ESA/Copernicus Sentinel-2 + NASA/USGS Landsat (HLS 30 m point series):</b> " + escHtml(station.hls_line[lang]) + " (Peak NDVI " + station.hls.peak + " on " + station.hls.peak_date + "; point reference observation, not a farm polygon average).</p>" : '') +

      "<h2>4. " + escHtml(uz ? '5 yillik almashlab ekish ssenariylari va taqqoslash' : '5-Year Crop Rotation Scenarios & Comparison') + "</h2>" +
      "<table><tr><th>" + escHtml(uz ? 'Ssenariy' : 'Scenario') + "</th><th>" + escHtml(uz ? '5 yillik ketma-ketlik' : '5-Year Sequence') + "</th><th>" + escHtml(uz ? 'Oʻrtacha sof suv' : 'Avg Net Water') + "</th><th>" + escHtml(uz ? '5 yillik brutto (' + field.area_ha + ' ga)' : '5-Yr Gross (' + field.area_ha + ' ha)') + "</th><th>EcoScore</th></tr>" +
      scenRows.join('') + "</table>" +

      "<h2>5. " + escHtml(uz ? 'FAO-56 suv ehtiyoji taqqoslashi (ekinlarga koʻra)' : 'FAO-56 Estimated Crop Water Requirements') + "</h2>" +
      "<table><tr><th>" + escHtml(uz ? 'Ekin' : 'Crop') + "</th><th>Kc (ini/mid/end)</th><th>ETc</th><th>" + escHtml(uz ? 'Sof (m³/ga)' : 'Net (m³/ha)') + "</th><th>" + escHtml(uz ? 'Brutto (m³/ga)' : 'Gross (m³/ha)') + "</th><th>" + escHtml(uz ? 'Butun dala (' + field.area_ha + ' ga)' : 'Whole Field (' + field.area_ha + ' ha)') + "</th></tr>" +
      waterRows + "</table>" +

      "<h2>6. " + escHtml(uz ? 'DalaShift EcoScore ekologik bahosi (Tuproq barqarorligi ssenariysi)' : 'Environmental Assessment — DalaShift EcoScore (Soil Sustainability Plan)') + "</h2>" +
      "<p><b>EcoScore: " + bestEco.ecoscore.score + "/100 (" + bestEco.ecoscore.grade + ")</b> — " + escHtml(bestEco.ecoscore.disclaimer) + "</p>" +
      "<table><tr><th>" + escHtml(uz ? 'Mezon va ulush' : 'Dimension & Weight') + "</th><th>" + escHtml(uz ? 'Ball' : 'Score') + "</th><th>" + escHtml(uz ? 'Tafsilot' : 'Detail') + "</th></tr>" + ecoCompRows + "</table>" +

      "<h2>7. " + escHtml(uz ? 'Model taxminlari, cheklovlar va tavsiyalar' : 'Model Assumptions, Limitations & Recommendations') + "</h2>" +
      "<ul>" +
      "<li>" + escHtml(uz ? 'Suv ehtiyoji FAO-56 asosidagi taxminiy ekin suv talabi (ETc = Kc × ET0 va USDA-SCS model bahosi) boʻlib, oʻlchangan faktik suv sarfi emas. Vaqtinchalik 0,80 ET0 tuzatmasi mahalliy tekshiruvni talab qiladi.' : 'Water figures are FAO-56-based estimated crop water requirements (model estimates), NOT metered farm consumption. The provisional 0.80 ET0 correction requires local validation.') + "</li>" +
      "<li>" + escHtml(uz ? '1 mm suv 1 gektarda = 10 m³. Brutto hajm kiritilgan sugʻorish samaradorligiga bogʻliq va kanal yoʻqotishlarini oʻz ichiga olmaydi.' : '1 mm over 1 ha = 10 m³. Gross volumes depend on field irrigation efficiency and exclude upstream canal losses.') + "</li>" +
      "<li>" + escHtml(uz ? 'Sunʼiy yoʻldosh tasvirlari dala darajasidagi tuproq shoʻrlanishini mustaqil oʻlchamaydi; faqat foydalanuvchi kiritgan tahlil hisobga olinadi.' : 'Satellite imagery alone does not measure field-level soil salinity; salinity checks apply only when user laboratory ECe is supplied.') + "</li>" +
      "<li>" + escHtml(uz ? 'Haqiqiy suv tejash va hosil natijalari yogʻingarchilik, sugʻorish amaliyoti, drenaj va agrotexnikaga bogʻliq.' : 'Actual water savings and yield outcomes depend on rainfall, irrigation practice, field drainage, and management.') + "</li>" +
      bestEco.ecoscore.uncertainty.map(function (u) { return "<li><b>" + escHtml(uz ? 'Noaniqlik: ' : 'Uncertainty: ') + "</b>" + escHtml(u) + "</li>"; }).join('') +
      bestEco.ecoscore.recommendations.map(function (r) { return "<li><b>" + escHtml(uz ? 'Tavsiya: ' : 'Recommendation: ') + "</b>" + escHtml(r) + "</li>"; }).join('') +
      "</ul>" +
      "<div class='foot'>DalaShift — Green Spark 2026 Edition · Team KarPS · " + escHtml(uz ? 'Ekin tarkibini oʻzgartirishdan oldin mahalliy agronom va suv isteʼmolchilari uyushmasi bilan maslahatlashing.' : 'Decision-support prototype. Consult a local agronomist and Water User Association before changing field plans.') + "</div>" +
      "</body></html>";
  }

  global.DalaEngine = {
    MM_TO_M3_HA: MM_TO_M3_HA,
    mmToM3Ha: mmToM3Ha,
    m3HaToFieldM3: m3HaToFieldM3,
    haversineKm: haversineKm,
    nearestStation: nearestStation,
    validateFieldProfile: validateFieldProfile,
    calculateCropWater: calculateCropWater,
    compareAllCropsWater: compareAllCropsWater,
    computeEcoScore: computeEcoScore,
    optimizeFieldRotation: optimizeFieldRotation,
    fetchLiveNasaPower: fetchLiveNasaPower,
    generateFieldReportHtml: generateFieldReportHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
