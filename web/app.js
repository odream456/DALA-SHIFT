/* DalaShift — Green Spark 2026 Edition Web Application
 * Static web application with a browser-based JavaScript calculation engine, preprocessed environmental
 * datasets, browser localStorage persistence, and optional NASA POWER monthly climatology lookup.
 * Preserves DalaShift identity, bilingual UX (O'zbekcha / English), and archived NASA Space Apps assets
 * (deck/ and video/).
 */
(function () {
  'use strict';

  var E = window.DalaEngine;
  var D = null;

  var ICON = {
    pin: "<path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/>",
    thermo: "<path d='M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z'/>",
    rain: "<path d='M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242'/><path d='M16 14v6'/><path d='M8 14v6'/><path d='M12 16v6'/>",
    drop: "<path d='M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z'/>",
    sprout: "<path d='M7 20h10'/><path d='M10 20c5.5-2.5.8-6.4 3-10'/><path d='M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z'/><path d='M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z'/>",
    satellite: "<path d='m13.5 6.5-3.148-3.148a1.205 1.205 0 0 0-1.704 0L6.352 5.648a1.205 1.205 0 0 0 0 1.704L9.5 10.5'/><path d='M16.5 7.5 19 5'/><path d='m17.5 10.5 3.148 3.148a1.205 1.205 0 0 1 0 1.704l-2.296 2.296a1.205 1.205 0 0 1-1.704 0L13.5 14.5'/><path d='M9 21a6 6 0 0 0-6-6'/>",
    shield: "<path d='M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'/>",
    file: "<path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/>",
    play: "<polygon points='5 3 19 12 5 21 5 3'/>",
    alert: "<path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/><path d='M12 9v4'/><path d='M12 17h.01'/>",
    check: "<polyline points='20 6 9 17 4 12'/>",
    plus: "<line x1='12' y1='5' x2='12' y2='19'/><line x1='5' y1='12' x2='19' y2='12'/>",
    locate: "<line x1='2' x2='5' y1='12' y2='12'/><line x1='19' x2='22' y1='12' y2='12'/><line x1='12' x2='12' y1='2' y2='5'/><line x1='12' x2='12' y1='19' y2='22'/><circle cx='12' cy='12' r='7'/><circle cx='12' cy='12' r='3'/>",
    refresh: "<polyline points='23 4 23 10 17 10'/><path d='M20.49 15a9 9 0 1 1-2.12-9.36L23 10'/>"
  };

  var FAM_COLOR = {
    Poaceae: '#c8a24a', Fabaceae: '#2e7d4f', Malvaceae: '#4f7cac',
    Solanaceae: '#b5523b', Amaryllidaceae: '#8a5a9e', Asteraceae: '#d2a12b', Cucurbitaceae: '#7aa63f'
  };

  function icon(name, color, size) {
    size = size || 16;
    return "<svg xmlns='http://www.w3.org/2000/svg' width='" + size + "' height='" + size + "' viewBox='0 0 24 24' fill='none' stroke='" +
      (color || 'currentColor') + "' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>" + (ICON[name] || '') + "</svg>";
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function num(n, lang) {
    return Math.round(Number(n) || 0).toLocaleString('en-US').replace(/,/g, lang === 'uz' ? ' ' : ',');
  }
  function fmt1(n, lang) {
    var s = (Math.round(Number(n) * 10) / 10).toFixed(1).replace(/\.0$/, '');
    return lang === 'uz' ? s.replace('.', ',') : s;
  }
  function toMlnSoum(usd) {
    return Math.max(Math.floor(usd * (D ? D.uzs_per_usd : 12000) / 1e6 * 2) / 2, 0);
  }
  function tip(text) {
    return "<span class='tip' tabindex='0' role='note' aria-label='" + esc(text) + "'>?<span class='tipbox'>" + esc(text) + "</span></span>";
  }

  // ------------------------------------------------------------------ State
  var STORAGE_KEY = 'dalashift_gs2026_v1';
  var S = {
    lang: 'uz',
    view: 'home',
    fields: [],
    activeFieldId: null,
    editingField: false,
    editIsNew: false,
    formErrors: [],
    selectedScenario: 'soil_sustainability',
    climateMode: 'baseline',
    customBaseline: ['winter_wheat', 'cotton', 'winter_wheat', 'cotton', 'winter_wheat'],
    waterCalc: {
      crop: 'cotton',
      kc_ini: null,
      kc_mid: null,
      kc_end: null,
      et0_factor: null,
      custom_eff: '',
      soil_buffer_mm: ''
    },
    livePower: null,
    livePowerState: 'idle', // idle | loading | ok | error
    livePowerErr: '',
    showDeckPreview: false
  };

  function loadState() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (raw.lang === 'uz' || raw.lang === 'en') { S.lang = raw.lang; }
      if (Array.isArray(raw.fields)) { S.fields = raw.fields; }
      if (raw.activeFieldId) { S.activeFieldId = raw.activeFieldId; }
      if (Array.isArray(raw.customBaseline) && raw.customBaseline.length === 5) {
        S.customBaseline = raw.customBaseline;
      }
    } catch (e) { /* ignore storage errors */ }
  }
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        lang: S.lang,
        fields: S.fields,
        activeFieldId: S.activeFieldId,
        customBaseline: S.customBaseline
      }));
    } catch (e) { /* ignore */ }
  }

  function makeDemoField() {
    var f = D.sample_demo_farm;
    return {
      id: f.id,
      field_name: S.lang === 'uz' ? f.field_name_uz : f.field_name,
      region: f.region,
      district: f.district,
      area_ha: f.area_ha,
      lat: f.lat,
      lon: f.lon,
      water_budget_m3_ha: f.water_budget_m3_ha,
      irrigation_method: f.irrigation_method,
      irrigation_efficiency: null,
      previous_crops: f.previous_crops.slice(),
      soil_type: f.soil_type,
      soil_salinity_ece: f.soil_salinity_ece,
      soil_organic_matter_pct: f.soil_organic_matter_pct,
      must_cotton_years: f.must_cotton_years,
      must_wheat_years: f.must_wheat_years,
      max_fresh_years: f.max_fresh_years,
      priority: f.priority,
      is_demo: true
    };
  }

  function ensureActiveField() {
    if (!S.fields.length) {
      var demo = makeDemoField();
      S.fields = [demo];
      S.activeFieldId = demo.id;
    }
    var found = S.fields.filter(function (f) { return f.id === S.activeFieldId; })[0];
    if (!found) {
      found = S.fields[0];
      S.activeFieldId = found.id;
    }
    return found;
  }

  function stationForField(field) {
    var reg = D.regions[field.region];
    if (reg && D.stations[reg.district]) {
      return {
        key: reg.district,
        station: D.stations[reg.district],
        distanceKm: Math.round(E.haversineKm(field.lat, field.lon, D.stations[reg.district].lat, D.stations[reg.district].lon))
      };
    }
    return E.nearestStation(field.lat, field.lon, D);
  }

  function activateDemoFarm(targetView) {
    var demo = makeDemoField();
    var idx = -1;
    S.fields.forEach(function (f, i) { if (f.id === demo.id) { idx = i; } });
    if (idx >= 0) { S.fields[idx] = demo; } else { S.fields.unshift(demo); }
    S.activeFieldId = demo.id;
    S.editingField = false;
    S.selectedScenario = 'soil_sustainability';
    S.climateMode = 'baseline';
    S.customBaseline = ['winter_wheat', 'cotton', 'winter_wheat', 'cotton', 'winter_wheat'];
    if (targetView) { S.view = targetView; }
    saveState();
    render();
  }

  // ------------------------------------------------------------------ SVG Charts
  function svgLineChart(opts) {
    var w = 620, h = 215, l = 46, r = 14, t0 = 14, b = 32;
    var vals = opts.values, n = vals.length;
    var good = vals.filter(function (v) { return v !== null && v !== undefined && isFinite(v); });
    if (!good.length) { return "<div class='field-hint'>No series data</div>"; }
    var lo = opts.lo !== undefined ? opts.lo : Math.min.apply(null, good);
    var hi = opts.hi !== undefined ? opts.hi : Math.max.apply(null, good);
    var pad = opts.lo !== undefined ? 0 : ((hi - lo) * 0.1 || 1);
    lo -= pad; hi += pad;
    function X(i) { return l + i * (w - l - r) / Math.max(n - 1, 1); }
    function Y(v) { return t0 + (hi - v) / (hi - lo) * (h - t0 - b); }
    var s = "<svg class='chart' viewBox='0 0 " + w + " " + h + "' role='img' aria-label='" + esc(opts.title) + "'>";
    for (var k = 0; k <= 4; k++) {
      var q = lo + (hi - lo) * k / 4;
      s += "<line x1='" + l + "' x2='" + (w - r) + "' y1='" + Y(q).toFixed(1) + "' y2='" + Y(q).toFixed(1) + "' stroke='#ecebe6'/>" +
        "<text x='" + (l - 6) + "' y='" + (Y(q) + 4).toFixed(1) + "' text-anchor='end'>" + q.toFixed(opts.digits || 0) + "</text>";
    }
    var lastY = null;
    opts.labels.forEach(function (lb, i) {
      var yr = String(lb).slice(0, 4);
      var show = opts.allLabels || (yr !== lastY && (!opts.step || i === 0 || (+yr) % opts.step === 0));
      if (show) {
        s += "<text x='" + X(i).toFixed(1) + "' y='" + (h - 10) + "' text-anchor='middle'>" + esc(opts.allLabels ? lb : yr) + "</text>";
      }
      lastY = yr;
    });
    s += "<line x1='" + l + "' x2='" + (w - r) + "' y1='" + (h - b) + "' y2='" + (h - b) + "' stroke='#c8c5bc'/>";
    (opts.refs || []).forEach(function (rf) {
      s += "<line x1='" + X(rf.i0).toFixed(1) + "' x2='" + X(rf.i1).toFixed(1) + "' y1='" + Y(rf.y).toFixed(1) + "' y2='" + Y(rf.y).toFixed(1) + "' stroke='" + rf.color + "' stroke-width='2' stroke-dasharray='5 4'/>" +
        "<text x='" + (X(rf.i0) + 4).toFixed(1) + "' y='" + (Y(rf.y) - 6).toFixed(1) + "' class='lbl' style='fill:" + rf.color + "'>" + esc(rf.label) + "</text>";
    });
    var pts = vals.map(function (v, i) { return (v === null || v === undefined) ? null : X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).filter(Boolean).join(' ');
    s += "<polyline points='" + pts + "' fill='none' stroke='" + opts.color + "' stroke-width='2' stroke-linejoin='round'/>";
    if (opts.values2) {
      var pts2 = opts.values2.map(function (v, i) { return (v === null || v === undefined) ? null : X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).filter(Boolean).join(' ');
      s += "<polyline points='" + pts2 + "' fill='none' stroke='" + opts.color2 + "' stroke-width='2' stroke-dasharray='6 3' stroke-linejoin='round'/>";
    }
    return s + "</svg>";
  }

  function svgHBarChart(items, budgetLine, unit) {
    var w = 640, rowH = 28, padL = 135, padR = 96, top = 12, bot = 24;
    var h = top + items.length * rowH + bot;
    var maxV = Math.max.apply(null, items.map(function (it) { return it.value; }).concat([budgetLine || 0, 1]));
    function X(v) { return padL + (v / maxV) * (w - padL - padR); }
    var s = "<svg class='chart' viewBox='0 0 " + w + " " + h + "' role='img'>";
    items.forEach(function (it, i) {
      var y = top + i * rowH;
      var bw = Math.max(X(it.value) - padL, 2);
      s += "<text x='" + (padL - 8) + "' y='" + (y + 16) + "' text-anchor='end' style='fill:#1d2521;font-weight:" + (it.bold ? 700 : 500) + "'>" + esc(it.label) + "</text>" +
        "<rect x='" + padL + "' y='" + (y + 4) + "' width='" + bw.toFixed(1) + "' height='18' rx='4' fill='" + it.color + "'/>" +
        "<text x='" + (padL + bw + 6).toFixed(1) + "' y='" + (y + 16) + "' style='fill:#3d4641;font-weight:600'>" + esc(it.text || (num(it.value, S.lang) + ' ' + unit)) + "</text>";
    });
    if (budgetLine && budgetLine > 0) {
      var bx = X(budgetLine);
      s += "<line x1='" + bx.toFixed(1) + "' x2='" + bx.toFixed(1) + "' y1='" + top + "' y2='" + (h - bot + 4) + "' stroke='#1d2521' stroke-width='1.5' stroke-dasharray='4 3'/>" +
        "<text x='" + bx.toFixed(1) + "' y='" + (h - 6) + "' text-anchor='middle' style='fill:#1d2521;font-weight:700'>" + num(budgetLine, S.lang) + " " + esc(unit) + "</text>";
    }
    return s + "</svg>";
  }

  function ecoRingSvg(score, grade) {
    var col = score >= 80 ? '#2e7d4f' : (score >= 65 ? '#1f5f3f' : (score >= 50 ? '#b97d14' : '#c0442f'));
    var r = 62, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    return "<div class='eco-ring'>" +
      "<svg width='156' height='156' viewBox='0 0 156 156'>" +
      "<circle cx='78' cy='78' r='" + r + "' fill='none' stroke='#ece9df' stroke-width='12'/>" +
      "<circle cx='78' cy='78' r='" + r + "' fill='none' stroke='" + col + "' stroke-width='12' stroke-linecap='round' " +
      "stroke-dasharray='" + c.toFixed(1) + "' stroke-dashoffset='" + off.toFixed(1) + "' transform='rotate(-90 78 78)'/>" +
      "</svg>" +
      "<div class='eco-center'><div class='eco-num' style='color:" + col + "'>" + score + "</div>" +
      "<div class='eco-lbl'>EcoScore · " + grade + "</div></div></div>";
  }

  // ------------------------------------------------------------------ Leaflet Map Manager
  var activeMap = null;
  function mountMap(containerId, lat, lon, label, showPowerCell) {
    if (!window.L) { return; }
    var el = document.getElementById(containerId);
    if (!el) { return; }
    if (activeMap) {
      try { activeMap.remove(); } catch (e) { /* ignore */ }
      activeMap = null;
    }
    var map = L.map(el, { scrollWheelZoom: false }).setView([lat, lon], 9);
    var osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 16, attribution: '© OpenStreetMap' });
    var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Esri World Imagery' });
    osm.addTo(map);
    L.control.layers({ 'Map': osm, 'Satellite': sat }, null, { collapsed: true }).addTo(map);
    L.circleMarker([lat, lon], { radius: 9, color: '#fff', weight: 3, fillColor: '#1f5f3f', fillOpacity: 1 })
      .bindPopup('<b>' + esc(label) + '</b><br>' + Number(lat).toFixed(4) + '° N, ' + Number(lon).toFixed(4) + '° E')
      .addTo(map);
    if (showPowerCell) {
      var clat = Math.round(lat / 0.5) * 0.5, clon = Math.round(lon / 0.625) * 0.625;
      L.rectangle([[clat - 0.25, clon - 0.3125], [clat + 0.25, clon + 0.3125]], {
        color: '#2a78d6', weight: 1.5, dashArray: '6 4', fillOpacity: 0.06
      }).bindTooltip('NASA POWER MERRA-2 grid cell (~50 km)').addTo(map);
    }
    activeMap = map;
    setTimeout(function () { if (activeMap) { activeMap.invalidateSize(); } }, 80);
  }

  // ------------------------------------------------------------------ VIEW 1: HOME
  function renderHome() {
    var uz = S.lang === 'uz';
    var karshi = D.stations.Karshi;
    var h = "<section class='hero'><div class='hero-grid'>" +
      "<div>" +
      "<div class='eyebrow'>" + (uz ? 'GREEN SPARK 2026 · INNOVATSION EKOLOGIK TEXNOLOGIYALAR' : 'GREEN SPARK 2026 · INNOVATIVE ENVIRONMENTAL TECHNOLOGIES') + "</div>" +
      "<h1>" + (uz ? 'Aqlli dehqonchilik. Sogʻlom tuproq. Tejamkor suv.' : 'Smarter Agriculture. Healthier Soil. More Efficient Water Use.') + "</h1>" +
      "<p class='lead'>" + (uz
        ? 'DalaShift Oʻzbekiston fermerlariga sunʼiy yoʻldosh kuzatuvlari, FAO-56 suv hisob-kitoblari va barqaror 5 yillik almashlab ekish rejalashtirish vositalarini taqdim etadi.'
        : 'DalaShift empowers farmers in Uzbekistan with satellite-powered environmental insights, FAO-56 crop water calculations, and sustainable five-year crop rotation planning.') + "</p>" +
      "<div class='hero-ctas'>" +
      "<button class='btn primary-inv' data-go='dashboard' type='button'>" + icon('sprout', '#15452d', 17) + ' ' + (uz ? 'Dalangizni tahlil qiling' : 'Analyze Your Field') + "</button>" +
      "<button class='btn ghost-inv' data-act='demo-go' data-target='dashboard' type='button'>" + icon('play', '#fff', 16) + ' ' + (uz ? 'Namuna dalani ochish (Demo)' : 'Try Green Spark Demo Farm') + "</button>" +
      "</div></div>" +
      "<div class='hero-stats'>" +
      "<div class='hero-stat'><div class='k'>" + (uz ? 'NASA POWER · QARSHI (1991–2026)' : 'NASA POWER · KARSHI (1991–2026)') + "</div>" +
      "<div class='v'>" + Math.round(karshi.then.hot_days) + " → " + Math.round(karshi.now.hot_days) + " " + (uz ? 'jazirama kun/yil' : 'very hot days/yr') + "</div>" +
      "<div class='d'>" + (uz ? '35 °C dan issiq kunlar soni oshmoqda; mavsumiy yomgʻir ' + Math.round(karshi.then.gs_rain) + ' → ' + Math.round(karshi.now.gs_rain) + ' mm.' : 'Days above 35 °C rising; Apr–Oct rain shifted ' + Math.round(karshi.then.gs_rain) + ' → ' + Math.round(karshi.now.gs_rain) + ' mm.') + "</div></div>" +
      "<div class='hero-stat'><div class='k'>" + (uz ? 'NASA SMAP L4 · TUPROQ NAMLIGI (QARSHI)' : 'NASA SMAP L4 · KARSHI REFERENCE GRID') + "</div>" +
      "<div class='v'>" + (karshi.smap ? ('~' + karshi.smap.drop_pct + '% ' + (uz ? 'pasayish' : 'decline')) : '9 km') + "</div>" +
      "<div class='d'>" + (uz
        ? 'Qarshi tayanch katagi uchun 2026-yil bahor–yoz oraligʻida taxminiy ildiz qatlami namligi pasayishi (mintaqaviy katakli baho, alohida dala oʻlchovi emas).'
        : 'Estimated spring-to-summer 2026 root-zone soil moisture decline (0.150 → 0.089 m³/m³); regional gridded estimate, not a farm-level measurement.') + "</div></div>" +
      "<div class='hero-stat'><div class='k'>" + (uz ? 'SHAFFOF ILMIY HISOB' : 'TRANSPARENT SCIENCE ENGINE') + "</div>" +
      "<div class='v'>FAO-56 + EcoScore 0–100</div>" +
      "<div class='d'>" + (uz ? 'Barcha 5 yillik almashlab ekish rejalarini tekshiradi — taxminiy AI javobi emas.' : 'Evaluates every valid 5-year rotation with documented formulas — no black-box guesses.') + "</div></div>" +
      "</div></div></section>";

    // Environmental Challenge in Uzbekistan
    h += "<h2 class='sec-h'>" + (uz ? 'Oʻzbekistonda ekologik muammo va uning ahamiyati' : 'The Environmental Challenge in Uzbekistan') + "</h2>" +
      "<div class='grid4'>" +
      "<div class='card'><h3>" + (uz ? '1. Suv tanqisligi va samarasiz sarf' : '1. Agricultural Water Pressure') + "</h3><p class='field-hint'>" + (uz
        ? 'Sugʻoriladigan dehqonchilik chuchuk suvning asosiy isteʼmolchisidir. Yuqori harorat bugʻlanish (ET0) va suv talabini oshirmoqda.'
        : 'Irrigated agriculture accounts for the majority of freshwater withdrawals (~70% globally, FAO AQUASTAT), while rising heat increases crop evaporative demand (ET0).') + "</p></div>" +
      "<div class='card'><h3>" + (uz ? '2. Tuproq degradatsiyasi' : '2. Long-Term Soil Degradation') + "</h3><p class='field-hint'>" + (uz
        ? 'Bir xil ekinlarni qayta-qayta ekish va dukkakli tanaffussiz foydalanish tuproq unumdorligini kamaytiradi va shoʻrlanish xavfini kuchaytiradi.'
        : 'Repeated monoculture without legume breaks or winter cover accelerates organic-matter decline, pest buildup, and salinity stress.') + "</p></div>" +
      "<div class='card'><h3>" + (uz ? '3. Qisqa muddatli rejalashtirish' : '3. One-Season Planning') + "</h3><p class='field-hint'>" + (uz
        ? 'Koʻpchilik dalalar faqat keyingi mavsum foydasiga qarab rejalashtiriladi, 5 yillik suv va tuproq oqibatlari koʻrinmaydi.'
        : 'Most fields are planned one harvest at a time, leaving multi-year soil fatigue and irrigation deficits invisible until yield drops.') + "</p></div>" +
      "<div class='card'><h3>" + (uz ? '4. Maʼlumot yetishmasligi' : '4. Lack of Accessible Data') + "</h3><p class='field-hint'>" + (uz
        ? 'Sunʼiy yoʻldosh iqlim va vegetatsiya kuzatuvlari ochiq boʻlsa-da, fermerlar uchun tushunarli qaror vositalari yetarli emas.'
        : 'Satellite climate and vegetation datasets exist, but farmers lack practical, local-language tools connecting them to field rotation decisions.') + "</p></div>" +
      "</div>";

    // How DalaShift works
    h += "<h2 class='sec-h'>" + (uz ? 'DalaShift qanday ishlaydi?' : 'How DalaShift Works') + "</h2>" +
      "<div class='grid4'>" +
      "<div class='card soft'><div class='eyebrow'>01</div><h3>" + (uz ? 'Dalani roʻyxatdan oʻtkazish' : 'Register Your Field') + "</h3><p class='field-hint'>" + (uz ? 'Maydon (ga), hudud, ekin tarixi, sugʻorish usuli va mavjud boʻlsa tuproq tahlili.' : 'Area (ha), coordinates, 2–5 yr crop history, irrigation method, and optional lab soil tests.') + "</p></div>" +
      "<div class='card soft'><div class='eyebrow'>02</div><h3>" + (uz ? 'Yer kuzatuvi maʼlumotlari' : 'Earth Observation Data') + "</h3><p class='field-hint'>" + (uz ? 'NASA POWER iqlimi, NASA SMAP namligi va ESA/Copernicus Sentinel-2 + Landsat NDVI.' : 'NASA POWER meteorology, NASA SMAP moisture, and ESA/Copernicus Sentinel-2 + Landsat HLS NDVI.') + "</p></div>" +
      "<div class='card soft'><div class='eyebrow'>03</div><h3>" + (uz ? 'FAO-56 suv hisob-kitobi' : 'FAO-56 Water Calculator') + "</h3><p class='field-hint'>" + (uz ? 'ETc = Kc × ET0 formulasi, 1 mm/ga = 10 m³ va sugʻorish FIK boʻyicha brutto talab.' : 'Transparent ETc = Kc × ET0, 1 mm/ha = 10 m³, net & gross field delivery by irrigation efficiency.') + "</p></div>" +
      "<div class='card soft'><div class='eyebrow'>04</div><h3>" + (uz ? '5 yillik reja va EcoScore' : '5-Year Plans & EcoScore') + "</h3><p class='field-hint'>" + (uz ? 'Iqtisodiy, Suv tejamkor va Tuproq barqarorligi ssenariylarini 0–100 EcoScore bilan solishtiring.' : 'Compare Economic, Water Efficiency, and Soil Sustainability plans scored with EcoScore 0–100.') + "</p></div>" +
      "</div>";

    // Dedicated Navigation Cards for Green Spark vs Original Project
    h += "<h2 class='sec-h'>" + (uz ? 'Taqdimotlar va loyiha tarixi' : 'Competition Edition & Project Heritage') + "</h2>" +
      "<div class='grid2'>" +
      "<div class='card scen-card scen-soil'>" +
      "<div class='eyebrow'>GREEN SPARK 2026</div>" +
      "<h3>" + (uz ? 'DalaShift for Green Spark 2026' : 'DalaShift for Green Spark 2026') + "</h3>" +
      "<p class='field-hint'>" + (uz
        ? 'Suvni tejash, tuproqni muhofaza qilish va ekologik taʼsirga qaratilgan yangi taqdimot, video ssenariy (Markdown storibord) va hakamlar uchun 7 bosqichli demo qoʻllanma.'
        : 'Dedicated environmental presentation deck, Green Spark video script/storyboard (Markdown — not yet rendered as MP4), and a 7-step zero-login Judge Demo Walkthrough.') + "</p>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-top:12px'>" +
      "<button class='btn sm' data-go='greenspark' type='button'>" + (uz ? 'Green Spark boʻlimini ochish' : 'Open Green Spark Section') + "</button>" +
      "<a class='btn secondary sm' href='greenspark-deck/index.html' target='_blank' rel='noopener'>" + (uz ? 'Green Spark taqdimoti' : 'Green Spark Deck') + "</a>" +
      "</div></div>" +
      "<div class='card'>" +
      "<div class='eyebrow'>" + (uz ? 'ASL LOYIHA ARXIVI' : 'ORIGINAL PROJECT ARCHIVE') + "</div>" +
      "<h3>" + (uz ? 'NASA Space Apps 2026 — Original DalaShift' : 'Original Project — NASA Space Apps Challenge 2026') + "</h3>" +
      "<p class='field-hint'>" + (uz
        ? 'DalaShift dastlab «Field Shift: Adapting Farms with NASA Data» yoʻnalishida yaratilgan. Asl taqdimot va 30 soniyalik video oʻzgarishsiz saqlangan.'
        : 'DalaShift originated in NASA Space Apps ("Field Shift: Adapting Farms with NASA Data"). The original pitch deck and demonstration video remain preserved unchanged.') + "</p>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-top:12px'>" +
      "<button class='btn subtle sm' data-go='methodology' type='button'>" + (uz ? 'Asl loyiha va arxiv' : 'View Original Project') + "</button>" +
      "<a class='btn secondary sm' href='deck/index.html' target='_blank' rel='noopener'>" + (uz ? 'Asl taqdimot' : 'Original Deck') + "</a>" +
      "<a class='btn secondary sm' href='video/index.html' target='_blank' rel='noopener'>" + (uz ? 'Asl video' : 'Original Video') + "</a>" +
      "</div></div>" +
      "</div>";

    return h;
  }

  // ------------------------------------------------------------------ VIEW 2: DASHBOARD & FIELD REGISTRATION
  function renderFieldForm(field, isNew) {
    var uz = S.lang === 'uz';
    var f = isNew ? {
      field_name: '',
      region: 'Kashkadarya',
      district: 'Karshi',
      area_ha: 15,
      lat: 38.92,
      lon: 65.62,
      water_budget_m3_ha: 8000,
      irrigation_method: 'furrow',
      previous_crops: ['', '', ''],
      soil_type: 'unknown',
      soil_salinity_ece: '',
      soil_organic_matter_pct: '',
      must_cotton_years: 0,
      must_wheat_years: 0,
      max_fresh_years: 2,
      priority: 'soil_sustainability'
    } : field;
    var prev = (f.previous_crops || []).slice();
    while (prev.length < 3) { prev.push(''); }

    var cropOpts = "<option value=''>" + (uz ? '— tanlanmagan —' : '— none / skip —') + "</option>" +
      Object.keys(D.crop_catalog).map(function (ck) {
        return "<option value='" + ck + "'>" + esc(D.crop_catalog[ck].name[S.lang]) + "</option>";
      }).join('');

    function cropSelect(id, val) {
      return "<select id='" + id + "'>" + cropOpts.replace("value='" + val + "'", "value='" + val + "' selected") + "</select>";
    }

    var errHtml = S.formErrors.length
      ? "<div class='notice bad' style='margin-bottom:12px'>" + icon('alert', '#8c281b', 18) + "<div>" + S.formErrors.map(esc).join('<br>') + "</div></div>"
      : '';

    return "<div class='card' style='margin-bottom:18px;border-color:var(--green)'>" +
      "<div class='card-head'><div><div class='eyebrow'>" + (uz ? 'DALA ROʻYXATGA OLISH' : 'FIELD REGISTRATION') + "</div>" +
      "<h3>" + (isNew ? (uz ? 'Yangi dala qoʻshish' : 'Register a New Field') : (uz ? 'Dala maʼlumotlarini tahrirlash' : 'Edit Field Profile')) + "</h3></div>" +
      "<button class='btn subtle sm' data-act='cancel-edit' type='button'>" + (uz ? 'Bekor qilish' : 'Cancel') + "</button></div>" +
      errHtml +
      "<form id='fieldForm'>" +
      "<div class='form-grid'>" +
      "<div class='field-grp span2'><label>" + (uz ? 'Dala nomi *' : 'Field Name *') + "</label>" +
      "<input id='ff_name' required value='" + esc(f.field_name) + "' placeholder='" + (uz ? 'Masalan: 4-kontur, Qarshi' : 'e.g. Plot 4, Kasbi District') + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Dala maydoni (gektar) *' : 'Field Area (hectares) *') + "</label>" +
      "<input id='ff_area' type='number' step='0.1' min='0.1' max='100000' required value='" + esc(f.area_ha) + "'></div>" +

      "<div class='field-grp'><label>" + (uz ? 'Viloyat / Hudud' : 'Region (Uzbekistan)') + "</label>" +
      "<select id='ff_region'>" + Object.keys(D.regions).map(function (rk) {
        var r = D.regions[rk];
        return "<option value='" + rk + "'" + (f.region === rk ? ' selected' : '') + ">" + esc(r[S.lang]) + "</option>";
      }).join('') + "</select></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Tuman' : 'District') + "</label>" +
      "<input id='ff_district' value='" + esc(f.district) + "' placeholder='" + (uz ? 'Tuman nomi' : 'District name') + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Koordinatalar (Lat, Lon)' : 'Coordinates (Lat, Lon)') + " <button class='btn subtle sm' style='padding:2px 8px;font-size:.72rem' data-act='form-geo' type='button'>" + icon('locate', 'currentColor', 12) + " GPS</button></label>" +
      "<div style='display:grid;grid-template-columns:1fr 1fr;gap:6px'><input id='ff_lat' type='number' step='0.001' value='" + esc(f.lat) + "'><input id='ff_lon' type='number' step='0.001' value='" + esc(f.lon) + "'></div></div>" +

      "<div class='field-grp'><label>" + (uz ? 'Yillik sof suv imkoniyati (m³/ga)' : 'Annual Net Water Availability (m³/ha)') + " " + tip(uz ? 'Odatda: Kam 6 000, Oʻrtacha 8 000, Koʻp 12 000 m³/ga.' : 'Typical indicative levels: Low 6,000, Medium 8,000, High 12,000 m³/ha.') + "</label>" +
      "<input id='ff_water' type='number' step='250' min='500' max='30000' value='" + esc(f.water_budget_m3_ha) + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Sugʻorish usuli' : 'Existing Irrigation Method') + "</label>" +
      "<select id='ff_irr'>" + Object.keys(D.irrigation_methods).map(function (mk) {
        var m = D.irrigation_methods[mk];
        return "<option value='" + mk + "'" + (f.irrigation_method === mk ? ' selected' : '') + ">" + esc((uz ? m.label_uz : m.label_en) + ' (~' + Math.round(m.efficiency * 100) + '%)') + "</option>";
      }).join('') + "</select></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Asosiy maqsad' : 'Main Agricultural Priority') + "</label>" +
      "<select id='ff_prio'>" +
      "<option value='soil_sustainability'" + (f.priority === 'soil_sustainability' ? ' selected' : '') + ">" + (uz ? 'Tuproq barqarorligi (EcoScore)' : 'Soil Sustainability (EcoScore)') + "</option>" +
      "<option value='water'" + (f.priority === 'water' ? ' selected' : '') + ">" + (uz ? 'Suv tejamkorligi' : 'Water Efficiency') + "</option>" +
      "<option value='balanced'" + (f.priority === 'balanced' ? ' selected' : '') + ">" + (uz ? 'Muvozanatli reja' : 'Balanced') + "</option>" +
      "<option value='profit'" + (f.priority === 'profit' ? ' selected' : '') + ">" + (uz ? 'Iqtisodiy ustuvorlik' : 'Economic Priority') + "</option>" +
      "</select></div>" +

      "<div class='field-grp'><label>" + (uz ? '3 yil oldingi ekin (ixtiyoriy)' : 'Crop 3 Years Ago (optional)') + "</label>" + cropSelect('ff_h1', prev[0]) + "</div>" +
      "<div class='field-grp'><label>" + (uz ? '2 yil oldingi ekin (ixtiyoriy)' : 'Crop 2 Years Ago (optional)') + "</label>" + cropSelect('ff_h2', prev[1]) + "</div>" +
      "<div class='field-grp'><label>" + (uz ? 'Oʻtgan yilgi ekin (ixtiyoriy)' : 'Last Season Crop (optional)') + "</label>" + cropSelect('ff_h3', prev[2]) + "</div>" +
      "</div>" +

      "<details class='adv'" + (f.soil_salinity_ece || f.soil_organic_matter_pct || f.must_cotton_years || f.must_wheat_years ? ' open' : '') + ">" +
      "<summary>" + (uz ? 'Ixtiyoriy ilgʻor parametrlar: tuproq laboratoriyasi va majburiy ekin yillari (oʻtkazib yuborish mumkin)' : 'Optional Advanced Fields: Soil Laboratory Measurements & Custom Crop Quotas (Safe to Skip)') + "</summary>" +
      "<p class='field-hint' style='margin:8px 0 10px'>" + (uz
        ? 'Agar laboratoriya tahlilingiz boʻlmasa, bu maydonlarni boʻsh qoldiring — DalaShift tuproq koʻrsatkichlarini oʻylab topmaydi.'
        : 'Leave soil laboratory measurements blank if unavailable — DalaShift never fabricates missing soil salinity or organic matter.') + "</p>" +
      "<div class='form-grid'>" +
      "<div class='field-grp'><label>" + (uz ? 'Tuproq turi (agar maʼlum boʻlsa)' : 'Soil Type (if known)') + "</label>" +
      "<select id='ff_soil'>" +
      [['unknown', uz ? 'Nomaʼlum / Oʻtkazib yuborish' : 'Unknown / Skip'],
       ['sandy', uz ? 'Qumoq / Qumli' : 'Sandy'],
       ['loam', uz ? 'Oʻrta qumoq (Loam)' : 'Loam'],
       ['silt_loam', uz ? 'Changli qumoq' : 'Silt loam'],
       ['clay_loam', uz ? 'Ogʻir qumoq' : 'Clay loam'],
       ['clay', uz ? 'Gilli' : 'Clay']].map(function (o) {
        return "<option value='" + o[0] + "'" + (f.soil_type === o[0] ? ' selected' : '') + ">" + esc(o[1]) + "</option>";
      }).join('') + "</select></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Tuproq shoʻrlanishi ECe (dS/m)' : 'Measured Soil Salinity ECe (dS/m)') + "</label>" +
      "<input id='ff_ece' type='number' step='0.1' min='0' max='30' placeholder='" + (uz ? 'Boʻsh qoldirish mumkin' : 'Optional, e.g. 3.2') + "' value='" + esc(f.soil_salinity_ece == null ? '' : f.soil_salinity_ece) + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Tuproq organik moddasi / Gumus (%)' : 'Soil Organic Matter (%)') + "</label>" +
      "<input id='ff_om' type='number' step='0.1' min='0' max='20' placeholder='" + (uz ? 'Boʻsh qoldirish mumkin' : 'Optional, e.g. 1.1') + "' value='" + esc(f.soil_organic_matter_pct == null ? '' : f.soil_organic_matter_pct) + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Majburiy paxta (5 yildan necha yil)' : 'Minimum Cotton Years (0–5)') + "</label>" +
      "<input id='ff_mcot' type='number' min='0' max='5' value='" + esc(f.must_cotton_years || 0) + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Majburiy kuzgi bugʻdoy (0–5 yil)' : 'Minimum Wheat Years (0–5)') + "</label>" +
      "<input id='ff_mwht' type='number' min='0' max='5' value='" + esc(f.must_wheat_years || 0) + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Meva-sabzavot limiti (yillar, 0–5)' : 'Max Fresh-Market Years (0–5)') + "</label>" +
      "<input id='ff_fresh' type='number' min='0' max='5' value='" + esc(f.max_fresh_years !== undefined ? f.max_fresh_years : 2) + "'></div>" +
      "</div></details>" +
      "<div style='margin-top:14px;display:flex;gap:10px;flex-wrap:wrap'>" +
      "<button class='btn' type='submit'>" + icon('check', '#fff', 16) + ' ' + (uz ? 'Saqlash va tahlil qilish' : 'Save & Analyze Field') + "</button>" +
      "<button class='btn subtle' data-act='cancel-edit' type='button'>" + (uz ? 'Bekor qilish' : 'Cancel') + "</button>" +
      "</div></form></div>";
  }

  function renderDashboard() {
    var uz = S.lang === 'uz';
    var field = ensureActiveField();
    var stInfo = stationForField(field);
    var station = stInfo.station;
    var planRun = E.optimizeFieldRotation(station, field, D, S.lang, S.customBaseline, 'baseline');
    var prefKey = planRun.status === 'ok' ? (planRun.plans[field.priority] ? field.priority : 'soil_sustainability') : 'least_harm';
    var activePlan = planRun.plans[prefKey];
    var basePlan = planRun.baseline;
    var methodInfo = D.irrigation_methods[field.irrigation_method || 'furrow'];

    var h = "<div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? 'FERMER BOSHQARUV PANELI' : 'FARMER & ENVIRONMENTAL DASHBOARD') + "</div>" +
      "<h1 class='page-title'>" + esc(field.field_name) + "</h1>" +
      "<p class='page-sub'>" + esc(field.region) + " · " + esc(field.district) + " · <b>" + field.area_ha + " ha</b> · " +
      (uz ? 'Mintaqaviy tayanch stansiya: ' : 'Regional reference station: ') + esc(station.name[S.lang]) + " (~" + stInfo.distanceKm + " km)</p>" +
      "</div><div style='display:flex;gap:8px;flex-wrap:wrap'>" +
      "<button class='btn sm' data-act='new-field' type='button'>" + icon('plus', '#fff', 15) + ' ' + (uz ? 'Yangi dala' : 'Register Field') + "</button>" +
      "<button class='btn secondary sm' data-act='edit-field' type='button'>" + (uz ? 'Tahrirlash' : 'Edit Field') + "</button>" +
      "<button class='btn subtle sm' data-act='export-report' type='button'>" + icon('file', 'currentColor', 15) + ' ' + (uz ? 'PDF hisobot' : 'Export PDF Report') + "</button>" +
      "</div></div>";

    if (S.editingField) {
      h += renderFieldForm(field, S.editIsNew);
    }

    // Top 4 KPIs
    var waterDiffPct = basePlan.water_total > 0 ? Math.round(100 * (activePlan.water_total - basePlan.water_total) / basePlan.water_total) : 0;
    h += "<div class='grid4' style='margin-bottom:16px'>" +
      "<div class='kpi-card'><div class='l'>" + icon('shield', '#1f5f3f', 15) + " DalaShift EcoScore</div>" +
      "<div class='v' style='color:var(--green)'>" + activePlan.ecoscore.score + "/100 <span class='badge ok'>" + activePlan.ecoscore.grade + "</span></div>" +
      "<div class='s'>" + (uz ? 'Odatiy reja: ' : 'Baseline plan: ') + basePlan.ecoscore.score + "/100 (" + basePlan.ecoscore.grade + ")</div></div>" +
      "<div class='kpi-card'><div class='l'>" + icon('drop', '#2a78d6', 15) + " " + (uz ? 'Oʻrtacha sof suv talabi' : 'Est. Annual Net Water') + "</div>" +
      "<div class='v'>" + num(activePlan.water_per_year, S.lang) + " <small style='font-size:.6em;font-weight:600'>m³/ha</small></div>" +
      "<div class='s'>" + (waterDiffPct <= 0 ? (waterDiffPct + '% ') : ('+' + waterDiffPct + '% ')) + (uz ? 'odatiy rejaga nisbatan' : 'vs baseline plan') + "</div></div>" +
      "<div class='kpi-card'><div class='l'>" + icon('drop', '#1f5f3f', 15) + " " + (uz ? '5 yillik brutto (' + field.area_ha + ' ga)' : '5-Yr Gross (' + field.area_ha + ' ha)') + "</div>" +
      "<div class='v'>" + num(activePlan.field_gross_total / 1000, S.lang) + " <small style='font-size:.6em;font-weight:600'>" + (uz ? 'ming m³' : 'k m³') + "</small></div>" +
      "<div class='s'>" + esc(uz ? methodInfo.label_uz : methodInfo.label_en) + " (" + Math.round(methodInfo.efficiency * 100) + "%)</div></div>" +
      "<div class='kpi-card'><div class='l'>" + icon('thermo', '#c0442f', 15) + " " + (uz ? 'Jazirama kunlar (>35 °C)' : 'Hot Days (>35 °C)') + "</div>" +
      "<div class='v'>" + Math.round(station.then.hot_days) + " → " + Math.round(station.now.hot_days) + "</div>" +
      "<div class='s'>NASA POWER 1991–2005 vs 2011–2026</div></div>" +
      "</div>";

    h += "<div class='grid2-wide'>";

    // Left: Active 5-year rotation plan + EcoScore summary
    h += "<div class='stack'><div class='card'>" +
      "<div class='card-head'><div><div class='eyebrow'>" + (uz ? 'TAVSIYA ETILGAN 5 YILLIK REJA' : 'RECOMMENDED 5-YEAR ROTATION') + "</div>" +
      "<h3>" + (prefKey === 'soil_sustainability' ? (uz ? 'Ssenariy C — Tuproq barqarorligi' : 'Scenario C — Soil Sustainability')
        : prefKey === 'water' ? (uz ? 'Ssenariy B — Suv tejamkorligi' : 'Scenario B — Water Efficiency')
        : prefKey === 'profit' ? (uz ? 'Ssenariy A — Iqtisodiy ustuvorlik' : 'Scenario A — Economic Priority')
        : (uz ? 'Muvozanatli reja' : 'Balanced Plan')) + "</h3></div>" +
      "<button class='btn secondary sm' data-go='planner' type='button'>" + (uz ? 'Barcha 3 ssenariyni solishtirish →' : 'Compare All 3 Scenarios →') + "</button></div>" +
      "<div class='steps'>" + activePlan.years.map(function (y) {
        var fam = D.crop_catalog[y.crops[0]].family;
        var sh = Math.min(y.water / Number(field.water_budget_m3_ha || 8000), 1);
        var wcol = y.water <= 0.8 * field.water_budget_m3_ha ? '#2e7d4f' : (y.water <= field.water_budget_m3_ha ? '#b97d14' : '#c0442f');
        return "<div class='step'><div class='y'><span class='dot' style='background:" + (FAM_COLOR[fam] || '#1f5f3f') + "'></span>" +
          (uz ? y.year + '-yil' : 'Year ' + y.year) + "</div>" +
          "<div class='c'>" + esc(y.name) + "</div>" +
          "<div class='m'>" + esc(y.sow + ' → ' + y.harvest) + "</div>" +
          "<div class='m'>" + num(y.water, S.lang) + " m³/ha</div>" +
          "<div class='wbar'><div style='width:" + Math.round(sh * 100) + "%;background:" + wcol + "'></div></div>" +
          "<div class='r'>" + esc(y.reason) + "</div></div>";
      }).join('') + "</div>" +
      "<div class='notice info' style='margin-top:10px'>" + icon('shield', '#18442c', 17) + "<div>" +
      "<b>" + (uz ? 'Muhim tushuntirish:' : 'Key takeaways:') + "</b> " +
      esc(activePlan.ecoscore.positives.slice(0, 2).join(' ')) +
      (activePlan.ecoscore.uncertainty.length ? '<br><span style="opacity:.85">' + esc(activePlan.ecoscore.uncertainty[0]) + '</span>' : '') +
      "</div></div></div>";

    // Environmental Data Summary Card
    h += "<div class='card'><div class='card-head'><div><div class='eyebrow'>" + (uz ? 'EKOLOGIK KUZATUV XULOSASI' : 'ENVIRONMENTAL TELEMETRY SNAPSHOT') + "</div>" +
      "<h3>" + (uz ? 'Iqlim, sunʼiy yoʻldosh va tuproq' : 'Climate, Satellite & Soil Inputs') + "</h3></div>" +
      "<button class='btn subtle sm' data-go='monitoring' type='button'>" + (uz ? 'Toʻliq monitoring →' : 'Full Monitoring →') + "</button></div>" +
      "<div class='tablewrap'><table>" +
      "<tr><th>" + (uz ? 'Koʻrsatkich' : 'Indicator') + "</th><th>" + (uz ? 'Qiymat' : 'Value') + "</th><th>" + (uz ? 'Manba / Turi' : 'Source / Type') + "</th></tr>" +
      "<tr><td>" + (uz ? 'Vegetatsiya yomgʻiri (Apr–Okt)' : 'Growing-season rain (Apr–Oct)') + "</td><td><b>" + Math.round(station.then.gs_rain) + " → " + Math.round(station.now.gs_rain) + " mm</b></td><td><span class='badge blue'>NASA POWER (Historical)</span></td></tr>" +
      "<tr><td>" + (uz ? 'Referens ET0 (Apr–Okt)' : 'Reference ET0 (Apr–Oct)') + "</td><td><b>" + Math.round(station.then.gs_et0) + " → " + Math.round(station.now.gs_et0) + " mm</b></td><td><span class='badge blue'>FAO-56 / NASA POWER</span></td></tr>" +
      "<tr><td>" + (uz ? 'Ildiz qatlami namligi (bahor → yoz, tayanch katak)' : 'Root-zone soil moisture (spring → summer, reference grid)') + "</td><td><b>" + (station.smap ? (station.smap.spring + ' → ' + station.smap.summer + ' m³/m³ (~' + station.smap.drop_pct + '% ' + (uz ? 'pasayish' : 'decline') + ')') : (uz ? 'Tayyorlangan qator mavjud emas (faqat Qarshi/Fargʻona pilot)' : 'Not available (Karshi & Fergana pilots only)')) + "</b></td><td><span class='badge blue'>NASA SMAP L4 (9 km gridded)</span></td></tr>" +
      "<tr><td>" + (uz ? 'Vegetatsiya yashilligi (NDVI nuqta choʻqqisi)' : 'Vegetation greenness (point NDVI peak)') + "</td><td><b>" + (station.hls ? (station.hls.peak + ' (' + station.hls.peak_date + ')') : (uz ? 'Tayyorlangan qator mavjud emas (faqat Qarshi/Fargʻona pilot)' : 'Not available (Karshi & Fergana pilots only)')) + "</b></td><td><span class='badge ok'>ESA Sentinel-2 + Landsat HLS (30 m point)</span></td></tr>" +
      "<tr><td>" + (uz ? 'Tuproq shoʻrlanishi (ECe)' : 'Measured soil salinity (ECe)') + "</td><td><b>" + (field.soil_salinity_ece ? (field.soil_salinity_ece + ' dS/m') : (uz ? 'Kiritilmagan' : 'Not provided')) + "</b></td><td><span class='badge " + (field.is_demo ? 'demo' : '') + "'>" + (field.is_demo ? (uz ? 'Namuna demo' : 'Simulated Demo') : (uz ? 'Foydalanuvchi kiritmasi' : 'User-provided')) + "</span></td></tr>" +
      "</table></div></div></div>";

    // Right: Registered Fields Manager + Quick Actions
    h += "<div class='stack'><div class='card'><div class='card-head'><h3>" + (uz ? 'Roʻyxatdan oʻtgan dalalar' : 'Registered Fields') + " (" + S.fields.length + ")</h3>" +
      "<button class='btn sm' data-act='new-field' type='button'>" + icon('plus', '#fff', 14) + "</button></div>" +
      "<div class='field-list'>" + S.fields.map(function (f) {
        var active = f.id === field.id;
        return "<div class='field-item" + (active ? ' active' : '') + "'>" +
          "<div><div class='fi-name'>" + esc(f.field_name) + (f.is_demo ? " <span class='badge demo'>Demo</span>" : '') + "</div>" +
          "<div class='fi-meta'>" + esc(f.region) + " · " + f.area_ha + " ha · " + num(f.water_budget_m3_ha, S.lang) + " m³/ha</div></div>" +
          "<div style='display:flex;gap:6px'>" +
          (active ? "<span class='badge ok'>" + (uz ? 'Faol' : 'Active') + "</span>" : "<button class='btn subtle sm' data-act='select-field' data-id='" + esc(f.id) + "' type='button'>" + (uz ? 'Tanlash' : 'Open') + "</button>") +
          (S.fields.length > 1 ? "<button class='btn danger sm' data-act='del-field' data-id='" + esc(f.id) + "' type='button' title='Delete'>×</button>" : '') +
          "</div></div>";
      }).join('') + "</div></div>";

    // Recommendations Card
    h += "<div class='card'><h3>" + (uz ? 'Ekologik tavsiyalar' : 'Actionable Recommendations') + "</h3>" +
      "<ul style='margin:6px 0;padding-left:18px;font-size:.86rem'>" +
      (activePlan.ecoscore.recommendations.length ? activePlan.ecoscore.recommendations : [uz ? 'Tanlangan reja suv va almashlab ekish qoidalariga yaxshi mos keladi.' : 'Selected plan balances water limits and rotation diversity well.']).map(function (r) {
        return "<li style='margin:5px 0'>" + esc(r) + "</li>";
      }).join('') + "</ul>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-top:12px'>" +
      "<button class='btn secondary sm' data-go='water' type='button'>" + (uz ? 'Suv kalkulyatori →' : 'Open Water Calculator →') + "</button>" +
      "<button class='btn subtle sm' data-act='export-report' type='button'>" + (uz ? 'Hisobotni yuklab olish' : 'Export Report') + "</button>" +
      "</div></div></div>";

    h += "</div>";
    return h;
  }

  // ------------------------------------------------------------------ VIEW 3: FIELD MONITORING (EARTH OBSERVATION)
  function renderMonitoring() {
    var uz = S.lang === 'uz';
    var field = ensureActiveField();
    var stInfo = stationForField(field);
    var st = stInfo.station;
    var months = uz
      ? ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']
      : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    var h = "<div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? 'YER KUZATUVI VA EKOLOGIK MAʼLUMOTLAR' : 'EARTH OBSERVATION & ENVIRONMENTAL DATA') + "</div>" +
      "<h1 class='page-title'>" + (uz ? 'Dala monitoringi: ' : 'Field Monitoring: ') + esc(field.field_name) + "</h1>" +
      "<p class='page-sub'>" + (uz
        ? 'NASA POWER meteorologiyasi, NASA SMAP tuproq namligi, ESA/Copernicus Sentinel-2 + NASA/USGS Landsat (HLS) NDVI va toʻliq maʼlumot shaffofligi.'
        : 'NASA POWER meteorology, NASA SMAP soil moisture, ESA/Copernicus Sentinel-2 + NASA/USGS Landsat (HLS) vegetation monitoring, and full provenance.') + "</p>" +
      "</div><div style='display:flex;gap:8px;flex-wrap:wrap'>" +
      "<button class='btn sm' data-act='fetch-power' type='button'>" + icon('refresh', '#fff', 15) + ' ' + (uz ? 'NASA POWER iqlim maʼlumotlarini olish' : 'Fetch NASA POWER Climate Data') + "</button>" +
      "</div></div>";

    // Optional NASA POWER Climatology API status banner
    if (S.livePowerState === 'loading') {
      h += "<div class='notice info' style='margin-bottom:14px'>" + icon('satellite', '#18442c', 17) + "<div>" + (uz ? 'NASA POWER oylik iqlim meʼyorlari olinmoqda (/api/temporal/climatology/point)…' : 'Fetching NASA POWER monthly climatological normals (/api/temporal/climatology/point) for (' + Number(field.lat).toFixed(3) + ', ' + Number(field.lon).toFixed(3) + ')…') + "</div></div>";
    } else if (S.livePowerState === 'ok' && S.livePower) {
      var lp = S.livePower;
      h += "<div class='notice info' style='margin-bottom:14px'>" + icon('check', '#18442c', 17) + "<div>" +
        "<b>" + (uz ? 'NASA POWER oylik iqlim meʼyorlari olindi' : 'NASA POWER Monthly Climatology Retrieved') + "</b> (" + esc(lp.retrieved_at) + " · " + lp.lat.toFixed(3) + "° N, " + lp.lon.toFixed(3) + "° E · <span class='badge ok'>" + (uz ? 'Oylik iqlim meʼyorlari' : 'Monthly climate normals') + "</span>)<br>" +
        (uz ? 'Iyul oʻrtacha Tmax: ' : 'July mean Tmax: ') + "<b>" + lp.tmax[6].toFixed(1) + " °C</b> · " +
        (uz ? 'Yillik shamol: ' : 'Mean wind (2 m): ') + "<b>" + (lp.wind.reduce(function (a, b) { return a + b; }, 0) / 12).toFixed(1) + " m/s</b> · " +
        (uz ? 'Iyul quyosh radiatsiyasi: ' : 'July solar radiation: ') + "<b>" + lp.solar[6].toFixed(1) + " MJ/m²/day</b> · " +
        (uz ? 'Iyul nisbiy namlik: ' : 'July RH: ') + "<b>" + lp.rh[6].toFixed(0) + "%</b><br>" +
        "<span class='field-hint'>" + (uz
          ? 'Izoh: Bular koʻp yillik oylik iqlim meʼyorlari boʻlib, real vaqt ob-havo oʻlchovi emas. Ushbu soʻrov faqat maʼlumot uchun va 5 yillik almashlab ekish mexanizmini qayta hisoblamaydi.'
          : 'Note: These are multi-year monthly climatological values from /api/temporal/climatology/point, not real-time weather observations. This lookup is informational and does not recalculate the crop rotation engine.') + "</span>" +
        "</div></div>";
    } else if (S.livePowerState === 'error') {
      h += "<div class='notice warn' style='margin-bottom:14px'>" + icon('alert', '#6b4c08', 17) + "<div>" +
        "<b>" + (uz ? 'NASA POWER iqlim API ulanmadi:' : 'NASA POWER Climatology API unavailable:') + "</b> " + esc(S.livePowerErr) + ". " +
        (uz ? 'Oldindan tayyorlangan 1991–2026 NASA POWER arxivi koʻrsatilmoqda (hech qanday sunʼiy maʼlumot yaratilmadi).' : 'Displaying the preprocessed 1991–2026 NASA POWER archive instead (no synthetic data substituted).') +
        "</div></div>";
    }

    // Map + Station Metadata
    h += "<div class='grid2-wide' style='margin-bottom:16px'>" +
      "<div class='card'><div class='card-head'><h3>" + (uz ? 'Dala xaritasi va NASA POWER katagi (~50 km)' : 'Field Location & NASA POWER Grid Cell (~50 km)') + "</h3><span class='badge blue'>OSM + Esri Imagery</span></div>" +
      "<div id='monMap' class='mapbox'></div>" +
      "<p class='field-hint' style='margin-top:8px'>" + (uz ? 'Koʻk punktir toʻrtburchak — yirik (~50 km) MERRA-2 meteorologik katak. Mavjud 30 m HLS kuzatuvi alohida tayanch nuqta uchun boʻlib, butun dala poligoni oʻrtachasi emas.' : 'Dashed blue box shows the coarse (~50 km) NASA POWER MERRA-2 meteorological grid. Existing 30 m HLS series are point-based reference observations, not whole-farm polygon averages.') + "</p></div>" +
      "<div class='card'><h3>" + (uz ? 'Mintaqaviy tayanch stansiya (1991–2005 → 2011–2026)' : 'Regional Reference Station Climate Shift (1991–2005 → 2011–2026)') + "</h3>" +
      "<p class='field-hint' style='margin-bottom:10px'>" + esc(st.name[S.lang]) + " (" + st.station_id + ") · " + st.elevation_m + " m · ~" + stInfo.distanceKm + " km</p>" +
      "<table><tr><th>" + (uz ? 'Koʻrsatkich' : 'Metric') + "</th><th class='num'>1991–2005</th><th class='num'>2011–2026</th><th class='num'>Δ</th></tr>" +
      [[uz ? 'Jazirama kunlar (>35 °C)' : 'Hot days (>35 °C)', st.then.hot_days, st.now.hot_days, ''],
       [uz ? 'GDD (baza 10 °C)' : 'Growing degree days (>10 °C)', st.then.gdd10, st.now.gdd10, ''],
       [uz ? 'Sovuqsiz davr (kun)' : 'Frost-free days', st.then.frost_free_days, st.now.frost_free_days, ''],
       [uz ? 'Mavsum yomgʻiri (Apr–Okt)' : 'Season rain (Apr–Oct)', st.then.gs_rain, st.now.gs_rain, ' mm'],
       [uz ? 'Referens ET0 (Apr–Okt)' : 'Reference ET0 (Apr–Oct)', st.then.gs_et0, st.now.gs_et0, ' mm']].map(function (r) {
        if (r[1] == null || r[2] == null) { return ''; }
        var d = Math.round(r[2] - r[1]);
        return "<tr><td>" + r[0] + "</td><td class='num'>" + Math.round(r[1]) + r[3] + "</td><td class='num'><b>" + Math.round(r[2]) + r[3] + "</b></td><td class='num'>" + (d > 0 ? '+' : '') + d + "</td></tr>";
      }).join('') + "</table></div></div>";

    // Climate Charts
    var yrs = st.annual.year, i0 = yrs.indexOf(1991), i1 = yrs.indexOf(2005), j0 = yrs.indexOf(2011), j1 = yrs.length - 1;
    h += "<div class='grid2' style='margin-bottom:16px'>" +
      "<div class='card'><div class='card-head'><h3>" + (uz ? 'Jazirama kunlar (Tmax > 35 °C), 1991–2026' : 'Very Hot Days per Year (Tmax > 35 °C), 1991–2026') + "</h3><span class='badge blue'>NASA POWER</span></div>" +
      svgLineChart({
        title: 'Hot days', labels: yrs, values: st.annual.hot_days, color: '#c0442f', step: 5,
        refs: [{ i0: i0, i1: i1, y: st.then.hot_days, color: '#646c67', label: '1991–2005: ' + Math.round(st.then.hot_days) },
               { i0: j0, i1: j1, y: st.now.hot_days, color: '#c0442f', label: '2011–2026: ' + Math.round(st.now.hot_days) }]
      }) + "</div>" +
      "<div class='card'><div class='card-head'><h3>" + (uz ? 'Oylik ET0 (suv talabi) va yogʻin (mm)' : 'Monthly Reference ET0 vs Rainfall (mm)') + "</h3><span class='badge blue'>FAO-56 / POWER</span></div>" +
      svgLineChart({
        title: 'Monthly ET0 and rain', labels: months, allLabels: true,
        values: st.monthly.now.ET0, color: '#c0442f',
        values2: st.monthly.now.P, color2: '#2a78d6', lo: 0
      }) + "<p class='field-hint'>" + (uz ? 'Qizil chiziq: 2011–2026 oylik ET0 (mm). Koʻk punktir: oylik yogʻingarchilik (mm).' : 'Solid red: 2011–2026 monthly ET0 (mm). Dashed blue: monthly precipitation (mm).') + "</p></div></div>";

    // Satellite Vegetation (Sentinel-2 + Landsat HLS) & Soil Moisture (SMAP)
    h += "<div class='grid2' style='margin-bottom:16px'>";
    h += "<div class='card'><div class='card-head'><h3>" + (uz ? 'Vegetatsiya monitoringi: NDVI (30 m nuqta qatori)' : 'Vegetation Monitoring: NDVI (30 m Point Series)') + "</h3><span class='badge ok'>ESA/Copernicus Sentinel-2 + NASA/USGS Landsat</span></div>";
    if (st.hls) {
      h += svgLineChart({ title: 'HLS NDVI', labels: st.hls.weekly_dates, values: st.hls.weekly, color: '#2e7d4f', digits: 2, lo: 0, hi: 1 }) +
        "<p class='field-hint' style='margin-top:6px'><b>" + esc(st.hls_line[S.lang]) + "</b> (" + (uz ? 'Choʻqqi: ' : 'Peak: ') + st.hls.peak + " · " + st.hls.peak_date + "). " +
        (uz ? 'Sentinel-2 ESA/Copernicus tomonidan taqdim etiladi va Landsat bilan HLS (30 m, Fmask) tarkibida birlashtirilgan. Bu alohida tayanch nuqta seriyasi boʻlib, butun dala poligoni oʻrtachasi emas.' : 'Sentinel-2 is provided by ESA/Copernicus and harmonized with USGS Landsat in HLS (30 m, Fmask cloud-screened). This point-based series represents a reference point, not an average across an entire farm polygon.') + "</p>";
    } else {
      h += "<div class='notice warn'>" + icon('satellite', '#6b4c08', 17) + "<div>" + (uz
        ? 'Bu mintaqaviy profil uchun tayyorlangan 30 m HLS (Sentinel-2 + Landsat) NDVI qatori mavjud emas (hozircha faqat Qarshi va Fargʻona pilot tayanch nuqtalari tayyorlangan). Sunʼiy NDVI yaratilmaydi.'
        : 'Prepared 30 m Sentinel-2/Landsat HLS NDVI time series currently cover Karshi and Fergana pilot reference locations only. Other regional profiles do not have equivalent prepared series.') + "</div></div>";
    }
    h += "</div>";

    h += "<div class='card'><div class='card-head'><h3>" + (uz ? 'Ildiz qatlami tuproq namligi (9 km katakli baho)' : 'Root-Zone Soil Moisture (9 km Gridded Estimate)') + "</h3><span class='badge blue'>NASA SMAP L4</span></div>";
    if (st.smap) {
      h += svgLineChart({ title: 'SMAP soil moisture', labels: st.smap.weekly_dates, values: st.smap.weekly, color: '#2a78d6', digits: 2 }) +
        "<p class='field-hint' style='margin-top:6px'>" + (uz
          ? 'Qarshi/tayanch katak uchun NASA SMAP L4 maʼlumotlari ' + st.smap.year + '-yil bahoridan (' + st.smap.spring + ' m³/m³) yozigacha (' + st.smap.summer + ' m³/m³) taxminiy ildiz qatlami tuproq namligi taxminan ' + st.smap.drop_pct + '% ga pasayganini koʻrsatadi. Bu alohida fermer xoʻjaligi yoki sugʻorish taʼminotining bevosita oʻlchovi emas, balki model-assimilyatsiyalangan mintaqaviy katakli bahodir.'
          : 'NASA SMAP L4 data for this reference grid indicate an approximately ' + st.smap.drop_pct + '% decline in estimated root-zone soil moisture between spring (' + st.smap.spring + ' m³/m³) and summer (' + st.smap.summer + ' m³/m³) ' + st.smap.year + '. This is a regional gridded model-assimilated estimate, not a direct measurement of an individual farm or its irrigation supply.') + "</p>";
    } else {
      h += "<div class='notice warn'>" + icon('satellite', '#6b4c08', 17) + "<div>" + (uz
        ? 'Bu mintaqaviy profil uchun tayyorlangan NASA SMAP L4 vaqt qatori mavjud emas (hozircha faqat Qarshi va Fargʻona pilot tayanch nuqtalari tayyorlangan).'
        : 'Prepared NASA SMAP L4 time series currently cover Karshi and Fergana pilot reference locations only. Unsupported locations are never fabricated.') + "</div></div>";
    }
    h += "</div></div>";

    // Explicit Soil Transparency Disclaimer + Provenance Table
    h += "<div class='notice warn' style='margin-bottom:16px'>" + icon('alert', '#6b4c08', 18) + "<div><b>" +
      (uz ? 'Tuproq maʼlumotlari boʻyicha ilmiy shaffoflik:' : 'Soil Data Transparency Notice:') + "</b> " +
      (uz ? 'Sunʼiy yoʻldosh tasvirlarining oʻzi dala darajasidagi aniq tuproq shoʻrlanishini (ECe) oʻlchay olmaydi. DalaShift faqat fermer yoki laboratoriya kiritgan haqiqiy tuproq oʻlchovlaridan foydalanadi va yetishmayotgan koʻrsatkichlarni hech qachon oʻylab topmaydi.'
          : 'Satellite imagery alone does not provide accurate field-level soil salinity measurements. DalaShift uses only farmer/laboratory-provided soil measurements and explicitly flags unmeasured parameters rather than fabricating them.') +
      "</div></div>";

    h += "<div class='card'><h3>" + (uz ? 'Tashqi maʼlumot manbalari va shaffoflik jadvali' : 'External Data Sources & Provenance Transparency') + "</h3>" +
      "<div class='tablewrap'><table><tr><th>" + (uz ? 'Maʼlumot manbai' : 'Data Source') + "</th><th>" + (uz ? 'Kuzatuv davri / Sana' : 'Observation / Retrieval') + "</th><th>" + (uz ? 'Fazoviy aniqlik' : 'Spatial Resolution') + "</th><th>" + (uz ? 'Maʼlumot turi' : 'Status / Type') + "</th></tr>" +
      Object.keys(D.provenance).map(function (pk) {
        var pv = D.provenance[pk];
        return "<tr><td><b>" + esc(pv.source) + "</b></td><td>" + esc(pv.period + ' (' + pv.retrieved + ')') + "</td><td>" + esc(pv.resolution) + "</td><td><span class='badge'>" + esc(pv.type.replace(/_/g, ' ')) + "</span></td></tr>";
      }).join('') + "</table></div></div>";

    return h;
  }

  // ------------------------------------------------------------------ VIEW 4: WATER CALCULATOR (FAO-56)
  function renderWaterCalc() {
    var uz = S.lang === 'uz';
    var field = ensureActiveField();
    var st = stationForField(field).station;
    var wc = S.waterCalc;
    var meta = D.crop_catalog[wc.crop] || D.crop_catalog.cotton;
    var siteFac = (st.et0_correction && st.et0_correction.factor) ? st.et0_correction.factor : 0.80;

    var inputs = {
      area_ha: field.area_ha,
      irrigation_method: field.irrigation_method,
      irrigation_efficiency: wc.custom_eff !== '' ? Number(wc.custom_eff) / 100 : null,
      et0_factor: wc.et0_factor !== null ? Number(wc.et0_factor) : siteFac,
      kc_ini: wc.kc_ini !== null ? Number(wc.kc_ini) : meta.kc_ini,
      kc_mid: wc.kc_mid !== null ? Number(wc.kc_mid) : meta.kc_mid,
      kc_end: wc.kc_end !== null ? Number(wc.kc_end) : meta.kc_end,
      available_soil_water_mm: wc.soil_buffer_mm !== '' ? Number(wc.soil_buffer_mm) : null,
      soil_salinity_ece: field.soil_salinity_ece
    };
    var res = E.calculateCropWater(wc.crop, st, inputs, D);
    var allCrops = E.compareAllCropsWater(st, {
      area_ha: field.area_ha,
      irrigation_method: field.irrigation_method,
      irrigation_efficiency: inputs.irrigation_efficiency,
      et0_factor: inputs.et0_factor,
      available_soil_water_mm: inputs.available_soil_water_mm,
      soil_salinity_ece: field.soil_salinity_ece
    }, D);

    var h = "<div class='card-head'><div>" +
      "<div class='eyebrow'>FAO-56 · ETc = Kc × ET0</div>" +
      "<h1 class='page-title'>" + (uz ? 'FAO-56 asosidagi taxminiy ekin suv talabi kalkulyatori' : 'FAO-56-Based Estimated Crop Water Requirement Calculator') + "</h1>" +
      "<p class='page-sub'>" + (uz
        ? 'FAO-56 metodologiyasi (Allen va boshq., 1998) va USDA-SCS samarali yogʻin modeli asosida ' + esc(field.field_name) + ' (' + field.area_ha + ' ga) uchun taxminiy suv ehtiyojini hisoblang. Natijalar model baholaridir.'
        : 'Estimate seasonal crop evapotranspiration, net irrigation, and gross field delivery for ' + esc(field.field_name) + ' (' + field.area_ha + ' ha) using FAO-56 methodology. All outputs are model estimates, not metered consumption.') + "</p>" +
      "</div><button class='btn subtle sm' data-act='wc-reset' type='button'>" + (uz ? 'FAO-56 standart qiymatlarga qaytarish' : 'Reset to FAO-56 Defaults') + "</button></div>";

    h += "<div class='grid2-wide' style='margin-bottom:16px'>";
    // Controls
    h += "<div class='card'><h3>" + (uz ? 'Hisoblash parametrlari (tahrirlanadigan)' : 'Editable Calculation Parameters') + "</h3>" +
      "<div class='form-grid' style='margin-top:10px'>" +
      "<div class='field-grp span2'><label>" + (uz ? 'Ekinni tanlang' : 'Select Crop') + "</label>" +
      "<select id='wc_crop'>" + Object.keys(D.crop_catalog).map(function (ck) {
        return "<option value='" + ck + "'" + (ck === wc.crop ? ' selected' : '') + ">" + esc(D.crop_catalog[ck].name[S.lang]) + "</option>";
      }).join('') + "</select></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Dala maydoni (ga)' : 'Field Area (ha)') + "</label>" +
      "<input id='wc_area' type='number' step='0.5' min='0.1' max='100000' value='" + esc(field.area_ha) + "'></div>" +

      "<div class='field-grp'><label>Kc_ini <span class='field-hint'>(" + meta.kc_ini + ")</span></label>" +
      "<input id='wc_kci' type='number' step='0.05' min='0.1' max='1.6' value='" + esc(res.coefficients.kc_ini) + "'></div>" +
      "<div class='field-grp'><label>Kc_mid <span class='field-hint'>(" + meta.kc_mid + ")</span></label>" +
      "<input id='wc_kcm' type='number' step='0.05' min='0.2' max='1.6' value='" + esc(res.coefficients.kc_mid) + "'></div>" +
      "<div class='field-grp'><label>Kc_end <span class='field-hint'>(" + meta.kc_end + ")</span></label>" +
      "<input id='wc_kce' type='number' step='0.05' min='0.1' max='1.6' value='" + esc(res.coefficients.kc_end) + "'></div>" +

      "<div class='field-grp'><label>" + (uz ? 'Sugʻorish usuli' : 'Irrigation Method') + "</label>" +
      "<select id='wc_irr'>" + Object.keys(D.irrigation_methods).map(function (mk) {
        var m = D.irrigation_methods[mk];
        return "<option value='" + mk + "'" + (field.irrigation_method === mk ? ' selected' : '') + ">" + esc((uz ? m.label_uz : m.label_en) + ' (' + Math.round(m.efficiency * 100) + '%)') + "</option>";
      }).join('') + "</select></div>" +
      "<div class='field-grp'><label>" + (uz ? 'Maxsus FIK (% ixtiyoriy)' : 'Custom Efficiency (% opt.)') + "</label>" +
      "<input id='wc_eff' type='number' step='1' min='15' max='100' placeholder='" + Math.round(D.irrigation_methods[field.irrigation_method].efficiency * 100) + "' value='" + esc(wc.custom_eff) + "'></div>" +
      "<div class='field-grp'><label>" + (uz ? 'ET0 tuzatma koeff.' : 'ET0 Bias Factor') + " " + tip('MERRA-2 oasis bias factor (default ×0.80, editable 0.4–1.2).') + "</label>" +
      "<input id='wc_et0' type='number' step='0.05' min='0.4' max='1.2' value='" + esc(res.coefficients.et0_factor) + "'></div>" +

      "<div class='field-grp span3'><label>" + (uz ? 'Mavsum oldi foydali tuproq namligi zahirasi (mm, ixtiyoriy)' : 'Pre-Season Available Soil Water Buffer (mm, optional — leave blank if unmeasured)') + "</label>" +
      "<input id='wc_sbuf' type='number' step='5' min='0' max='250' placeholder='" + (uz ? 'Oʻlchanmagan boʻlsa 0 / boʻsh' : 'Leave blank if unmeasured (0 mm assumed)') + "' value='" + esc(wc.soil_buffer_mm) + "'></div>" +
      "</div>" +
      "<p class='field-hint' style='margin-top:10px'><b>" + (uz ? 'Koeffitsiyent manbai:' : 'Coefficient source:') + "</b> " + esc(res.coefficients.kc_source) + " (" + esc(res.coefficients.kc_status) + "). " +
      (uz ? 'Birlik: 1 mm suv 1 gektarda = 10 m³.' : 'Unit conversion: 1 mm of water over 1 hectare = 10 m³.') + "</p></div>";

    // Results Card
    var salBadge = res.salinity.status === 'suitable' ? "<span class='badge ok'>" + (uz ? 'Shoʻrlanishga mos' : 'Salinity Suitable') + "</span>"
      : res.salinity.status === 'marginal' ? "<span class='badge warn'>" + (uz ? 'Chegaraviy shoʻrlanish' : 'Marginal Salinity') + "</span>"
      : res.salinity.status === 'unsuitable' ? "<span class='badge bad'>" + (uz ? 'Yuqori shoʻrlanish xavfi' : 'High Salinity Stress') + "</span>"
      : "<span class='badge'>" + (uz ? 'Shoʻrlanish oʻlchanmagan' : 'Salinity Unmeasured') + "</span>";

    h += "<div class='card'><div class='card-head'><div><div class='eyebrow'>" + esc(res.name[S.lang]) + " · " + esc(res.sow + ' → ' + res.harvest) + "</div>" +
      "<h3>" + (uz ? 'Hisoblangan suv balansi (FAO-56)' : 'Estimated Seasonal Water Balance') + "</h3></div>" + salBadge + "</div>" +
      "<div class='grid2' style='margin-bottom:12px'>" +
      "<div class='kpi-card'><div class='l'>" + (uz ? 'Sof sugʻorish ehtiyoji (1 ga)' : 'Net Irrigation Need (per ha)') + "</div><div class='v' style='color:var(--green)'>" + num(res.per_ha.net_m3, S.lang) + " m³/ha</div><div class='s'>" + res.mm.net + " mm (" + res.mm.etc + " ETc − " + res.mm.peff + " Peff" + (res.mm.extra ? ' + ' + res.mm.extra + ' paddy' : '') + ")</div></div>" +
      "<div class='kpi-card'><div class='l'>" + (uz ? 'Brutto sugʻorish (FIK ' + Math.round(res.irrigation.efficiency * 100) + '%)' : 'Gross Field Delivery (' + Math.round(res.irrigation.efficiency * 100) + '% eff.)') + "</div><div class='v' style='color:var(--blue)'>" + num(res.per_ha.gross_m3, S.lang) + " m³/ha</div><div class='s'>" + res.mm.gross + " mm</div></div>" +
      "<div class='kpi-card'><div class='l'>" + (uz ? 'Butun dala — sof (' + field.area_ha + ' ga)' : 'Whole Field — Net (' + field.area_ha + ' ha)') + "</div><div class='v'>" + num(res.field_total.net_m3, S.lang) + " m³</div><div class='s'>" + fmt1(res.field_total.net_m3 / 1000, S.lang) + (uz ? ' ming m³' : ' thousand m³') + "</div></div>" +
      "<div class='kpi-card'><div class='l'>" + (uz ? 'Butun dala — brutto (' + field.area_ha + ' ga)' : 'Whole Field — Gross (' + field.area_ha + ' ha)') + "</div><div class='v'>" + num(res.field_total.gross_m3, S.lang) + " m³</div><div class='s'>" + fmt1(res.field_total.gross_m3 / 1000, S.lang) + (uz ? ' ming m³' : ' thousand m³') + "</div></div>" +
      "</div>" +
      "<div class='notice warn'>" + icon('alert', '#6b4c08', 17) + "<div>" + (uz
        ? 'Bu <b>FAO-56 asosidagi taxminiy ekin suv talabi</b> (model bahosi) boʻlib, oʻlchangan faktik suv sarfi emas. Haqiqiy suv sarfi hisoblagich yoki dala oʻlchovini talab qiladi; brutto hajm sugʻorish FIK taxminiga, sof hisob esa mahalliy kalibrlashni talab qiluvchi vaqtinchalik 0,80 ET0 tuzatmasiga bogʻliq. Yetishmayotgan parametrlar: ' + res.missing.join(', ') + '.'
        : 'These are <b>FAO-56-based estimated crop water requirements</b> (model estimates). Actual farm water use requires metered or field-measured data; gross delivery depends on assumed irrigation efficiency, and the provisional 0.80 ET0 bias factor requires local validation. Missing parameters: ' + res.missing.join(', ') + '.') + "</div></div>" +
      "</div></div>";

    // Comparison chart across all 14 crops
    h += "<div class='card'><div class='card-head'><h3>" + (uz ? 'Barcha ekinlar boʻyicha sof sugʻorish ehtiyoji taqqoslashi (m³/ga)' : 'Crop Water Requirement Comparison Across All 14 Crops (Net m³/ha)') + "</h3><span class='badge'>" + esc(st.name[S.lang]) + "</span></div>" +
      svgHBarChart(allCrops.map(function (c) {
        return {
          label: c.name[S.lang],
          value: c.per_ha.net_m3,
          bold: c.crop === wc.crop,
          color: c.crop === wc.crop ? '#1f5f3f' : (c.per_ha.net_m3 > field.water_budget_m3_ha ? '#c0442f' : '#2a78d6'),
          text: num(c.per_ha.net_m3, S.lang) + ' m³/ha (' + num(c.field_total.gross_m3 / 1000, S.lang) + 'k ' + (uz ? 'brutto' : 'gross') + ')'
        };
      }), field.water_budget_m3_ha, 'm³/ha') +
      "<div class='tablewrap' style='margin-top:12px'><table><tr><th>" + (uz ? 'Ekin' : 'Crop') + "</th><th>Kc (ini/mid/end)</th><th class='num'>ETc (mm)</th><th class='num'>Peff (mm)</th><th class='num'>" + (uz ? 'Sof (m³/ga)' : 'Net (m³/ha)') + "</th><th class='num'>" + (uz ? 'Brutto (m³/ga)' : 'Gross (m³/ha)') + "</th><th class='num'>" + (uz ? field.area_ha + ' ga brutto (m³)' : field.area_ha + ' ha Gross (m³)') + "</th><th>FAO-29 ECe</th></tr>" +
      allCrops.map(function (c) {
        return "<tr" + (c.crop === wc.crop ? " class='hl'" : '') + "><td><b>" + esc(c.name[S.lang]) + "</b></td><td>" +
          c.coefficients.kc_ini + ' / ' + c.coefficients.kc_mid + ' / ' + c.coefficients.kc_end +
          "</td><td class='num'>" + c.mm.etc + "</td><td class='num'>" + c.mm.peff + "</td><td class='num'><b>" + num(c.per_ha.net_m3, S.lang) +
          "</b></td><td class='num'>" + num(c.per_ha.gross_m3, S.lang) + "</td><td class='num'>" + num(c.field_total.gross_m3, S.lang) +
          "</td><td>" + c.salinity.threshold + " dS/m</td></tr>";
      }).join('') + "</table></div></div>";

    return h;
  }

  // ------------------------------------------------------------------ VIEW 5: CROP ROTATION PLANNER + ECOSCORE + COMPARISON
  function renderPlanner() {
    var uz = S.lang === 'uz';
    var field = ensureActiveField();
    var st = stationForField(field).station;
    var run = E.optimizeFieldRotation(st, field, D, S.lang, S.customBaseline, S.climateMode);
    var base = run.baseline;
    var ok = run.status === 'ok';
    var scenDefs = ok ? [
      { key: 'profit', cls: 'scen-profit', tag: 'A', title: uz ? 'Ssenariy A — Iqtisodiy ustuvorlik' : 'Scenario A — Economic Priority', desc: uz ? 'Agronomik va suv qoidalarini saqlagan holda taxminiy daromadni maksimallashtiradi.' : 'Prioritizes estimated economic return while obeying all agronomic and water constraints.' },
      { key: 'water', cls: 'scen-water', tag: 'B', title: uz ? 'Ssenariy B — Suv tejamkorligi' : 'Scenario B — Water Efficiency', desc: uz ? '5 yillik jami sugʻorish talabini minimallashtiradi.' : 'Minimizes total estimated 5-year irrigation water demand.' },
      { key: 'soil_sustainability', cls: 'scen-soil', tag: 'C', title: uz ? 'Ssenariy C — Tuproq barqarorligi' : 'Scenario C — Soil Sustainability', desc: uz ? 'DalaShift EcoScore, xilma-xillik, dukkaklilar, tuproq qoplami va shoʻrlanish mosligini ustuvor qiladi.' : 'Prioritizes EcoScore: rotation diversity, legumes, soil cover, and salinity compatibility.' }
    ] : [{ key: 'least_harm', cls: 'scen-base', tag: '!', title: uz ? 'Eng kam zararli muqobil (cheklov yumshatilgan)' : 'Least-Harmful Alternative (Relaxed)', desc: uz ? 'Joriy suv va majburiyatlar bilan barcha qoidalarga mos reja topilmadi.' : 'No sequence satisfies every hard rule simultaneously; showing closest alternative.' }];

    var activeKey = ok ? (run.plans[S.selectedScenario] ? S.selectedScenario : 'soil_sustainability') : 'least_harm';
    var selPlan = run.plans[activeKey];

    var h = "<div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? '5 YILLIK ALMASHLAB EKISH VA ECOSCORE' : '5-YEAR ROTATION ENGINE, ECOSCORE & PLAN COMPARISON') + "</div>" +
      "<h1 class='page-title'>" + esc(field.field_name) + " (" + field.area_ha + " ha)</h1>" +
      "<p class='page-sub'>" + (uz
        ? num(run.n_sequences, S.lang) + ' ta 5 yillik ketma-ketlik tekshirildi (' + num(run.n_feasible, S.lang) + ' ta barcha qoidalarga mos).' + (run.history_enforced ? ' Avvalgi ekin tarixi hisobga olindi.' : '')
        : 'Evaluated ' + num(run.n_sequences, S.lang) + ' five-year sequences (' + num(run.n_feasible, S.lang) + ' feasible).' + (run.history_enforced ? ' Prior crop history continuity enforced into Year 1.' : '')) + "</p>" +
      "</div><div style='display:flex;gap:8px;flex-wrap:wrap;align-items:center'>" +
      "<div class='seg' data-seg='climateMode'>" +
      "<button data-v='baseline' class='" + (S.climateMode === 'baseline' ? 'on' : '') + "' type='button'>" + (uz ? 'Hozirgi iqlim' : 'Baseline Climate') + "</button>" +
      "<button data-v='hotter' class='" + (S.climateMode === 'hotter' ? 'on' : '') + "' type='button'>+1.5 °C</button>" +
      "<button data-v='less_water' class='" + (S.climateMode === 'less_water' ? 'on' : '') + "' type='button'>" + (uz ? '−20% suv' : '−20% Water') + "</button>" +
      "</div>" +
      "<button class='btn subtle sm' data-act='export-report' type='button'>" + icon('file', 'currentColor', 15) + " PDF</button>" +
      "</div></div>";

    // Quick inline water budget slider for active field
    h += "<div class='card soft' style='margin-bottom:16px;padding:12px 16px'><div style='display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap'>" +
      "<div style='display:flex;align-items:center;gap:10px;flex-wrap:wrap'><b>" + (uz ? 'Suv byudjeti:' : 'Water budget:') + "</b>" +
      "<input id='pl_budget' type='range' min='4000' max='16000' step='500' value='" + field.water_budget_m3_ha + "' style='width:180px;accent-color:var(--green)'>" +
      "<span id='pl_bval' style='font-weight:700'>" + num(run.effectiveBudget, S.lang) + " m³/ha/yr</span>" +
      (S.climateMode === 'less_water' ? " <span class='badge warn'>−20% stress test</span>" : '') + "</div>" +
      "<div style='display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:.84rem'>" +
      "<span>" + (uz ? 'Tarix: ' : 'History: ') + "<b>" + esc((field.previous_crops && field.previous_crops.length) ? field.previous_crops.map(function (c) { return D.crop_catalog[c] ? D.crop_catalog[c].name[S.lang] : c; }).join(' → ') : (uz ? 'yoʻq' : 'none')) + "</b></span>" +
      "<button class='btn secondary sm' data-act='edit-field-go' type='button'>" + (uz ? 'Dala sozlamalari' : 'Edit Field Constraints') + "</button>" +
      "</div></div></div>";

    if (!ok) {
      h += "<div class='notice bad' style='margin-bottom:16px'>" + icon('alert', '#8c281b', 18) + "<div>" + (uz
        ? 'Tanlangan suv byudjeti va majburiy ekin cheklovlari bilan barcha qoidalarga mos reja mavjud emas. Quyida eng kam zararli reja va buzilgan qoidalar koʻrsatilgan: ' + selPlan.broken_rules.join(', ') + '.'
        : 'No sequence meets every hard rule under current budget/obligations. Showing the least-harmful plan; rules broken: ' + selPlan.broken_rules.join(', ') + '.') + "</div></div>";
    }

    // 3 Scenario Cards (selectable)
    h += "<div class='grid3' style='margin-bottom:16px'>" + scenDefs.map(function (sd) {
      var p = run.plans[sd.key];
      if (!p) { return ''; }
      var isSel = sd.key === activeKey;
      var wPct = base.water_total > 0 ? Math.round(100 * (p.water_total - base.water_total) / base.water_total) : 0;
      return "<div class='card scen-card " + sd.cls + "' style='" + (isSel ? 'box-shadow:0 0 0 2px var(--green)' : '') + "'>" +
        "<div class='card-head'><div><div class='eyebrow'>" + esc(sd.tag) + "</div><h3>" + esc(sd.title) + "</h3></div>" +
        "<span class='badge " + (p.ecoscore.score >= 70 ? 'ok' : 'warn') + "'>Eco " + p.ecoscore.score + "/100</span></div>" +
        "<p class='field-hint' style='margin:0 0 10px'>" + esc(sd.desc) + "</p>" +
        "<div style='font-size:.86rem;font-weight:600;margin-bottom:10px;color:var(--ink)'>" + esc(p.years.map(function (y) { return y.name; }).join(' → ')) + "</div>" +
        "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:.8rem;margin-bottom:12px'>" +
        "<div><span style='color:var(--muted)'>" + (uz ? 'Sof suv/yil' : 'Net water/yr') + "</span><br><b>" + num(p.water_per_year, S.lang) + " m³/ha</b> (" + (wPct > 0 ? '+' : '') + wPct + "%)</div>" +
        "<div><span style='color:var(--muted)'>" + (uz ? 'Daromad (±15%)' : 'Est. return (±15%)') + "</span><br><b>≈ " + fmt1(toMlnSoum(p.profit_per_year_range.low), S.lang) + " " + (uz ? 'mln soʻm' : 'mln UZS') + "</b></div>" +
        "</div>" +
        "<button class='btn " + (isSel ? '' : 'secondary') + " sm' style='width:100%' data-act='pick-scen' data-k='" + sd.key + "' type='button'>" +
        (isSel ? (uz ? 'Tanlangan (tafsilot quyida)' : 'Selected (Details Below)') : (uz ? 'Tafsilot va EcoScore' : 'Inspect Plan & EcoScore')) + "</button></div>";
    }).join('') + "</div>";

    // Detailed Timeline for Selected Scenario
    h += "<div class='card' style='margin-bottom:16px'><div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? 'TANLANGAN SSENARIY TAFSILOTI' : 'SELECTED SCENARIO — 5-YEAR EXPLANATION') + "</div>" +
      "<h3>" + esc(scenDefs.filter(function (s) { return s.key === activeKey; })[0].title) + "</h3></div>" +
      "<span class='badge'>" + (uz ? '5 yillik jami brutto (' + field.area_ha + ' ga): ' : '5-yr field gross (' + field.area_ha + ' ha): ') + num(selPlan.field_gross_total, S.lang) + " m³</span></div>" +
      "<div class='steps'>" + selPlan.years.map(function (y) {
        var fam = D.crop_catalog[y.crops[0]].family;
        var sh = Math.min(y.water / Math.max(run.effectiveBudget, 1), 1);
        var wcol = y.water <= 0.8 * run.effectiveBudget ? '#2e7d4f' : (y.water <= run.effectiveBudget ? '#b97d14' : '#c0442f');
        return "<div class='step'><div class='y'><span class='dot' style='background:" + (FAM_COLOR[fam] || '#1f5f3f') + "'></span>" +
          (uz ? y.year + '-yil' : 'Year ' + y.year) + "</div>" +
          "<div class='c'>" + esc(y.name) + "</div>" +
          "<div class='m'>" + esc(y.sow + ' → ' + y.harvest) + "</div>" +
          "<div class='m'>" + num(y.water, S.lang) + " m³/ha · $" + num(y.low, S.lang) + "–" + num(y.high, S.lang) + "</div>" +
          "<div class='wbar'><div style='width:" + Math.round(sh * 100) + "%;background:" + wcol + "'></div></div>" +
          "<div class='r'>" + esc(y.reason) + "</div></div>";
      }).join('') + "</div></div>";

    // EcoScore Breakdown Panel
    var eco = selPlan.ecoscore;
    h += "<div class='card' style='margin-bottom:16px'><div class='card-head'><div>" +
      "<div class='eyebrow'>DALASHIFT ECOSCORE (0–100)</div>" +
      "<h3>" + (uz ? 'Shaffof ekologik baholash tizimi' : 'Transparent Environmental Assessment') + "</h3></div>" +
      "<span class='badge'>" + (uz ? 'Qaror qoʻllab-quvvatlash koʻrsatkichi' : 'Decision-Support Indicator') + "</span></div>" +
      "<div class='eco-wrap'>" +
      "<div>" + ecoRingSvg(eco.score, eco.grade) + "</div>" +
      "<div>" + eco.components.map(function (c) {
        var pct = Math.round(100 * c.score / c.max);
        return "<div class='ebar-row'><div class='ebar-head'><b>" + esc(c.label) + " (" + c.weight + "%)</b><span><b>" + c.score + "</b> / " + c.max + "</span></div>" +
          "<div class='ebar-track'><div style='width:" + pct + "%'></div></div>" +
          "<div class='ebar-detail'>" + esc(c.detail) + "</div></div>";
      }).join('') + "</div></div>" +
      "<div class='grid3' style='margin-top:14px'>" +
      "<div class='card soft'><h3>" + (uz ? 'Ijobiy omillar' : 'Positive Factors') + "</h3><ul style='padding-left:16px;margin:4px 0;font-size:.82rem'>" +
      (eco.positives.length ? eco.positives : ['—']).map(function (p) { return "<li style='margin:4px 0'>" + esc(p) + "</li>"; }).join('') + "</ul></div>" +
      "<div class='card soft'><h3>" + (uz ? 'Ekologik xavflar' : 'Environmental Risks') + "</h3><ul style='padding-left:16px;margin:4px 0;font-size:.82rem'>" +
      (eco.risks.length ? eco.risks : [uz ? 'Asosiy qoidalar buzilmagan.' : 'No major structural risks flagged.']).map(function (r) { return "<li style='margin:4px 0'>" + esc(r) + "</li>"; }).join('') + "</ul></div>" +
      "<div class='card soft'><h3>" + (uz ? 'Yaxshilash va noaniqlik' : 'Recommendations & Uncertainty') + "</h3><ul style='padding-left:16px;margin:4px 0;font-size:.82rem'>" +
      eco.recommendations.concat(eco.uncertainty).slice(0, 4).map(function (u) { return "<li style='margin:4px 0'>" + esc(u) + "</li>"; }).join('') + "</ul></div>" +
      "</div>" +
      "<p class='field-hint' style='margin-top:10px'>" + esc(eco.disclaimer) + "</p></div>";

    // Plan Comparison (Existing/Custom Baseline vs Recommended Scenarios)
    var optChoices = run.options.map(function (o) {
      return { key: o.key, label: o.crops.map(function (c) { return D.crop_catalog[c].name[S.lang]; }).join(' + ') };
    });
    h += "<div class='card'><div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? 'REJALARNI TAQQOSLASH' : 'INTERACTIVE PLAN COMPARISON') + "</div>" +
      "<h3>" + (uz ? 'Mavjud / Taklif etilgan rejangiz vs DalaShift ssenariylari' : 'Your Existing / Proposed Plan vs DalaShift Alternatives') + "</h3></div>" +
      "<button class='btn subtle sm' data-act='reset-base' type='button'>" + (uz ? 'Odatiy (Bugʻdoy ↔ Paxta)' : 'Reset to Wheat ↔ Cotton') + "</button></div>" +
      "<p class='field-hint' style='margin-bottom:8px'>" + (uz ? 'Oʻzingizning joriy yoki rejalashtirgan 5 yillik ekin ketma-ketligingizni tahrirlang:' : 'Customize your existing or proposed 5-year rotation below to compare directly:') + "</p>" +
      "<div class='steps' style='margin-bottom:14px'>" + [0, 1, 2, 3, 4].map(function (idx) {
        var cur = S.customBaseline[idx];
        return "<div class='field-grp'><label>" + (uz ? (idx + 1) + '-yil' : 'Year ' + (idx + 1)) + "</label>" +
          "<select data-base-y='" + idx + "'>" + optChoices.map(function (o) {
            return "<option value='" + o.key + "'" + (o.key === cur ? ' selected' : '') + ">" + esc(o.label) + "</option>";
          }).join('') + "</select></div>";
      }).join('') + "</div>";

    var cmpList = [{ label: uz ? 'Sizning rejangiz' : 'Existing / Proposed', plan: base, color: '#c0442f', cls: 'base-hl' }];
    scenDefs.forEach(function (sd) {
      if (run.plans[sd.key]) {
        cmpList.push({ label: sd.tag + ': ' + (sd.key === 'profit' ? (uz ? 'Iqtisodiy' : 'Economic') : sd.key === 'water' ? (uz ? 'Suv tejamkor' : 'Water Eff.') : sd.key === 'soil_sustainability' ? (uz ? 'Tuproq barq.' : 'Soil Sust.') : 'Closest'),
          plan: run.plans[sd.key], color: sd.key === 'profit' ? '#2a78d6' : (sd.key === 'water' ? '#169873' : '#1f5f3f'), cls: sd.key === activeKey ? 'hl' : '' });
      }
    });

    h += "<div class='grid2' style='margin-bottom:14px'>" +
      "<div><div class='field-hint' style='font-weight:600;margin-bottom:4px'>" + (uz ? 'Oʻrtacha yillik sof suv talabi (m³/ga/yil)' : 'Estimated Annual Net Water Demand (m³/ha/yr)') + "</div>" +
      svgHBarChart(cmpList.map(function (it) { return { label: it.label, value: it.plan.water_per_year, color: it.color, bold: Boolean(it.cls) }; }), run.effectiveBudget, 'm³/ha') + "</div>" +
      "<div><div class='field-hint' style='font-weight:600;margin-bottom:4px'>DalaShift EcoScore (0–100)</div>" +
      svgHBarChart(cmpList.map(function (it) { return { label: it.label, value: it.plan.ecoscore.score, color: it.color, bold: Boolean(it.cls), text: it.plan.ecoscore.score + '/100 (' + it.plan.ecoscore.grade + ')' }; }), null, '') + "</div>" +
      "</div>";

    h += "<div class='tablewrap'><table><tr><th>" + (uz ? 'Reja' : 'Plan') + "</th><th>" + (uz ? '5 yillik ketma-ketlik' : '5-Year Sequence') + "</th><th class='num'>" + (uz ? 'Jami sof (m³/ga)' : '5-Yr Net (m³/ha)') + "</th><th class='num'>" + (uz ? 'Butun dala brutto (m³)' : 'Field Gross (' + field.area_ha + ' ha)') + "</th><th class='num'>" + (uz ? 'Oʻrtacha foyda (±15%)' : 'Est. Profit/yr (±15%)') + "</th><th class='num'>" + (uz ? 'Oilalar' : 'Families') + "</th><th class='num'>EcoScore</th></tr>" +
      cmpList.map(function (it) {
        var p = it.plan;
        return "<tr class='" + it.cls + "'><td><b>" + esc(it.label) + "</b></td><td>" +
          esc(p.years.map(function (y) { return y.name; }).join(' → ')) + "</td><td class='num'>" +
          num(p.water_total, S.lang) + "</td><td class='num'>" + num(p.field_gross_total, S.lang) + " m³</td><td class='num'>$" +
          num(p.profit_per_year_range.low, S.lang) + "–" + num(p.profit_per_year_range.high, S.lang) + "</td><td class='num'>" +
          p.n_families + "</td><td class='num'><b>" + p.ecoscore.score + "/100</b></td></tr>";
      }).join('') + "</table></div>" +
      "<p class='field-hint' style='margin-top:10px'>" + (uz
        ? 'Eslatma: Suv farqlari model hisob-kitobidir. Haqiqiy suv tejalishi va hosil natijalari yogʻingarchilik, sugʻorish amaliyoti, dala holati va agrotexnikaga bogʻliq. Xarajatlar taxminiy.'
        : 'Disclaimer: Water and return comparisons are model estimates, not guaranteed savings or yields. Actual outcomes depend on rainfall, irrigation management, drainage, and field implementation.') + "</p></div>";

    return h;
  }

  // ------------------------------------------------------------------ VIEW 6: DALASHIFT FOR GREEN SPARK 2026
  function renderGreenSpark() {
    var uz = S.lang === 'uz';
    var steps = [
      { n: 1, title: uz ? 'Namuna dalani ochish (Roʻyxatdan oʻtishsiz)' : 'Open the Simulated Sample Farm (Zero Login)', desc: uz ? 'Qashqadaryo (Beshkent, 25 ga) namuna dalasini faollashtiring.' : 'Load Beshkent Illustrative Field (25 ha, Kashkadarya, furrow irrigation).', act: 'demo-go', target: 'dashboard' },
      { n: 2, title: uz ? 'Sunʼiy yoʻldosh va iqlim maʼlumotlarini koʻrish' : 'Inspect Environmental & Satellite Telemetry', desc: uz ? 'NASA POWER (1991–2026), Qarshi pilot NASA SMAP va ESA Sentinel-2 + Landsat HLS NDVI hamda ixtiyoriy NASA POWER oylik iqlim soʻrovini tekshiring.' : 'Review NASA POWER (1991–2026), Karshi pilot NASA SMAP gridded moisture, ESA/Copernicus Sentinel-2 + Landsat HLS point NDVI, and optional NASA POWER monthly climatology.', act: 'demo-go', target: 'monitoring' },
      { n: 3, title: uz ? 'Avvalgi ekin tarixi va tuproq kiritmalarini koʻrish' : 'Explore Assumed Crop History & Optional Soil Inputs', desc: uz ? 'Paxta → Bugʻdoy → Paxta tarixi va ECe 3,2 dS/m (simulyatsiya) kiritmalarini koʻring.' : 'Inspect assumed Cotton → Wheat → Cotton history and illustrative ECe 3.2 dS/m soil test.', act: 'demo-go', target: 'dashboard' },
      { n: 4, title: uz ? 'FAO-56 suv kalkulyatorini ishga tushirish' : 'Run the FAO-56 Crop Water Requirement Calculator', desc: uz ? 'ETc = Kc × ET0, 1 mm/ga = 10 m³ va 25 ga brutto sugʻorish hajmini hisoblang.' : 'Test editable Kc values, furrow vs drip efficiency, and compare all 14 crops across 25 ha.', act: 'demo-go', target: 'water' },
      { n: 5, title: uz ? '3 ta 5 yillik almashlab ekish ssenariysini solishtirish' : 'Generate & Compare 3 Five-Year Rotation Scenarios', desc: uz ? 'Iqtisodiy, Suv tejamkor va Tuproq barqarorligi ssenariylarini odatiy reja bilan solishtiring.' : 'Compare Scenario A (Economic), B (Water Efficiency), and C (Soil Sustainability) vs usual Wheat ↔ Cotton.', act: 'demo-go', target: 'planner' },
      { n: 6, title: uz ? 'DalaShift EcoScore (0–100) tahlilini tekshirish' : 'Examine DalaShift EcoScore (0–100) & Explanations', desc: uz ? '6 ta mezon ulushi, xavflar, tavsiyalar va noaniqlik izohlarini oʻqing.' : 'Inspect the 6 transparent weights, positive factors, risks, recommendations, and uncertainty notes.', act: 'demo-go', target: 'planner' },
      { n: 7, title: uz ? 'Chop etiladigan PDF dala hisobotini yaratish' : 'Export the Printable PDF Field Analysis Report', desc: uz ? 'Hakamlar va agronomlar uchun toʻliq hisobotni bir tugma bilan oching.' : 'Generate a publication-ready printable field analysis report in one click.', act: 'export-report', target: '' }
    ];

    var storyboard = [
      ['0:00–0:10', uz ? 'Ekologik muammo' : 'Environmental Crisis', uz ? 'Qarshi vohasining NASA tasviri — quruq iqlimdagi suv va tuproq bosimi.' : 'NASA MODIS Terra view of Karshi oasis — rising heat and water pressure on irrigated land.'],
      ['0:10–0:22', uz ? 'Iqlim va tuproq dalillari' : 'Climate & Soil Evidence', uz ? 'NASA POWER: 96 → 104 jazirama kun; NASA SMAP L4 (Qarshi katagi): 2026 bahor–yozda taxminiy namlik ~41% pasaygan (mintaqaviy katakli baho).' : 'NASA POWER 96 → 104 hot days/yr; NASA SMAP L4 Karshi reference grid indicates ~41% seasonal moisture decline in 2026 (regional gridded estimate).'],
      ['0:22–0:34', uz ? 'Dala roʻyxatga olish (Demo)' : 'Field Registration (Demo)', uz ? '25 ga Beshkent namuna dalasi: ekin tarixi, sugʻorish usuli va ixtiyoriy ECe.' : 'Load Beshkent Simulated Demo (25 ha): crop history, furrow method, optional lab ECe.'],
      ['0:34–0:48', uz ? 'Yer kuzatuvi shaffofligi' : 'EO Data Transparency', uz ? 'NASA POWER + SMAP + ESA/Copernicus Sentinel-2/Landsat HLS NDVI va manbalar jadvali.' : 'NASA POWER, SMAP, ESA/Copernicus Sentinel-2 + Landsat HLS 30 m NDVI & provenance table.'],
      ['0:48–1:02', uz ? 'FAO-56 suv kalkulyatori' : 'FAO-56 Water Calculator', uz ? 'ETc = Kc × ET0, 1 mm/ga = 10 m³, 14 ekin boʻyicha sof va brutto suv taqqoslashi.' : 'ETc = Kc × ET0, 1 mm/ha = 10 m³, net & gross field delivery across Uzbekistan crops.'],
      ['1:02–1:18', uz ? '3 ssenariy va EcoScore' : '3 Scenarios & EcoScore', uz ? 'A/B/C ssenariylar, odatiy reja bilan taqqoslash va 0–100 EcoScore tahlili.' : 'Economic, Water Efficiency, and Soil Sustainability plans vs usual rotation + EcoScore 0–100.'],
      ['1:18–1:30', uz ? 'PDF hisobot va yakun' : 'PDF Report & Closing', uz ? 'Bir tugma bilan hisobot eksporti — Aqlli dehqonchilik. Sogʻlom tuproq. Tejamkor suv.' : 'One-click printable field report — Smarter Agriculture. Healthier Soil. More Efficient Water Use.']
    ];

    var h = "<div class='card-head'><div>" +
      "<div class='eyebrow'>GREEN SPARK 2026 · UZBEKISTAN</div>" +
      "<h1 class='page-title'>DalaShift for Green Spark 2026</h1>" +
      "<p class='page-sub'>" + (uz
        ? 'Yoʻnalish: Innovatsion ekologik texnologiyalar. Oʻzbekistonda sugʻorish suvidan oqilona foydalanish va uzoq muddatli tuproq muhofazasi uchun ilmiy asoslangan qaror qoʻllab-quvvatlash platformasi.'
        : 'Category: Innovative Environmental Technologies. An explainable, satellite-powered decision-support platform supporting efficient agricultural water use and long-term soil conservation in Uzbekistan.') + "</p>" +
      "</div><div style='display:flex;gap:8px;flex-wrap:wrap'>" +
      "<a class='btn sm' href='greenspark-deck/index.html' target='_blank' rel='noopener'>" + icon('play', '#fff', 15) + ' ' + (uz ? 'Green Spark taqdimotini ochish' : 'Open Green Spark Pitch Deck') + "</a>" +
      "<button class='btn secondary sm' data-act='demo-go' data-target='dashboard' type='button'>" + (uz ? 'Hakamlar demosini boshlash' : 'Launch Judge Demo Farm') + "</button>" +
      "</div></div>";

    // 5 Green Spark Evaluation Pillars
    h += "<div class='grid3' style='margin-bottom:16px'>" +
      "<div class='card scen-card scen-soil'><h3>" + (uz ? 'Ekologik muhofaza' : 'Environmental Protection') + "</h3><p class='field-hint'>" + (uz ? 'FAO-56 suv byudjeti, dukkakli tanaffuslar, qishki/koʻp yillik tuproq qoplami va takroriy ekishni cheklash orqali suv va tuproqqa yuklamani kamaytirishga yordam beradi.' : 'Directly addresses agricultural water pressure and soil degradation through FAO-56 water budgeting, legume breaks, soil cover, and monoculture avoidance.') + "</p></div>" +
      "<div class='card scen-card scen-water'><h3>" + (uz ? 'Texnik amalga oshirish va innovatsiya' : 'Innovation & Technical Feasibility') + "</h3><p class='field-hint'>" + (uz ? 'Brauzerda ishlovchi hisoblash mexanizmli ikki tilli veb-ilova, oldindan tayyorlangan ekologik maʼlumotlar, ixtiyoriy NASA POWER oylik iqlim soʻrovi va avtomatlashtirilgan testlar.' : 'Bilingual web application with a browser-based calculation engine, preprocessed environmental datasets, optional NASA POWER climatology lookup, and automated tests.') + "</p></div>" +
      "<div class='card scen-card scen-profit'><h3>" + (uz ? 'Iqtisodiy va ijtimoiy taʼsir' : 'Economic & Social Impact') + "</h3><p class='field-hint'>" + (uz ? 'Fermer daromadini ekologik barqarorlik bilan birga shaffof taqqoslaydi (±15% taxminiy oraliq), oʻzbek tilida tushunarli tahlil va PDF hisobot beradi.' : 'Supports farmers with transparent trade-offs between water, soil, and estimated returns (±15% range) in Uzbek Latin and English — without fabricating savings.') + "</p></div>" +
      "</div>";

    // Judge Demo Guided Walkthrough
    h += "<div class='card' style='margin-bottom:16px'><div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? 'HAKAMLAR UCHUN QOʻLLANMA (ROʻYXATDAN OʻTISHSIZ)' : 'JUDGE DEMONSTRATION WORKFLOW (NO LOGIN REQUIRED)') + "</div>" +
      "<h3>" + (uz ? 'Beshkent namuna dalasi (Simulyatsiya) boʻyicha 7 bosqichli tekshiruv' : '7-Step Walkthrough on Simulated Sample Farm (Beshkent, 25 ha)') + "</h3></div>" +
      "<span class='badge demo'>" + (uz ? 'Namuna maʼlumotlar belgilangan' : 'Simulated Demo Labelled') + "</span></div>" +
      "<ol class='checklist'>" + steps.map(function (st) {
        return "<li><div style='display:flex;gap:10px;align-items:flex-start'><span class='step-n'>" + st.n + "</span><div><b>" + esc(st.title) + "</b><div class='field-hint'>" + esc(st.desc) + "</div></div></div>" +
          "<button class='btn secondary sm' data-act='" + st.act + "' data-target='" + st.target + "' type='button'>" + (uz ? 'Ochish →' : 'Open →') + "</button></li>";
      }).join('') + "</ol></div>";

    // Green Spark Presentation & Video Script / Storyboard
    h += "<div class='grid2'>" +
      "<div class='card'><div class='card-head'><div><div class='eyebrow'>" + (uz ? 'YANGI TAQDIMOT' : 'NEW GREEN SPARK DECK') + "</div>" +
      "<h3>" + (uz ? 'Green Spark 2026 taqdimoti (7 slayd)' : 'Green Spark 2026 Presentation Deck (7 Slides)') + "</h3></div>" +
      "<button class='btn subtle sm' data-act='toggle-deck' type='button'>" + (S.showDeckPreview ? (uz ? 'Yashirish' : 'Hide Preview') : (uz ? 'Sahifada koʻrish' : 'Inline Preview')) + "</button></div>" +
      "<p class='field-hint' style='margin-bottom:10px'>" + (uz
        ? 'Suvni tejash, tuproq muhofazasi, sunʼiy yoʻldosh shaffofligi va EcoScore ga bagʻishlangan alohida Reveal.js taqdimot (asl NASA Space Apps taqdimoti alohida saqlangan).'
        : 'Dedicated environmental Reveal.js deck generated directly from verified DalaShift calculations (original NASA Space Apps deck preserved separately).') + "</p>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px'><a class='btn sm' href='greenspark-deck/index.html' target='_blank' rel='noopener'>" + (uz ? 'Toʻliq ekranda ochish' : 'Open Fullscreen Deck') + "</a></div>" +
      (S.showDeckPreview ? "<iframe src='greenspark-deck/index.html' title='Green Spark 2026 Deck' style='width:100%;height:340px;border:1px solid var(--line);border-radius:10px'></iframe>" : '') +
      "</div>" +
      "<div class='card'><div class='eyebrow'>" + (uz ? 'VIDEO SSENARIY VA STORIBORD (MARKDOWN — TAYYOR MP4 EMAS)' : 'GREEN SPARK VIDEO SCRIPT & STORYBOARD (SCRIPT ONLY)') + "</div>" +
      "<h3>" + (uz ? '90 soniyalik ekologik video ssenariysi (hali montaj qilinmagan)' : '90-Second Environmental Video Storyboard (Markdown Script)') + "</h3>" +
      "<p class='field-hint' style='margin-bottom:8px'>" + (uz
        ? 'Green Spark videosi hozircha faqat Markdown ssenariy va storibord koʻrinishida mavjud (yangi MP4 fayl hali yaratilmagan). Asl NASA Space Apps videosi (web/video/dalashift.mp4) oʻzgarishsiz Original Project arxivida saqlangan:'
        : 'The Green Spark video currently exists as a Markdown script and storyboard only (no new rendered MP4 file exists yet). The original NASA Space Apps video remains preserved unchanged in Original Project:') + "</p>" +
      "<div class='tablewrap'><table><tr><th>" + (uz ? 'Vaqt' : 'Time') + "</th><th>" + (uz ? 'Sahna' : 'Scene') + "</th><th>" + (uz ? 'Mazmun' : 'Visual & Message') + "</th></tr>" +
      storyboard.map(function (r) {
        return "<tr><td style='white-space:nowrap'><b>" + r[0] + "</b></td><td>" + esc(r[1]) + "</td><td class='field-hint'>" + esc(r[2]) + "</td></tr>";
      }).join('') + "</table></div></div></div>";

    return h;
  }

  // ------------------------------------------------------------------ VIEW 7: METHODOLOGY & ORIGINAL PROJECT ARCHIVE
  function renderMethodology() {
    var uz = S.lang === 'uz';
    var h = "<div class='eyebrow'>" + (uz ? 'ILMIY ASOS VA SHARH' : 'SCIENTIFIC CREDIBILITY & HERITAGE') + "</div>" +
      "<h1 class='page-title'>" + (uz ? 'Metodologiya, maʼlumot manbalari va asl loyiha' : 'Methodology, Data Sources & Original Project') + "</h1>" +
      "<p class='page-sub'>" + (uz
        ? 'DalaShift qanday hisob-kitob qilishi, qaysi tashqi maʼlumotlardan foydalanishi, cheklovlari va NASA Space Apps 2026 asl materiallari arxivi.'
        : 'How DalaShift calculates climate, water, rotation plans, and EcoScores — plus preserved access to the original NASA Space Apps 2026 pitch deck and video.') + "</p>";

    // Scientific Methodology Cards
    h += "<div class='grid2' style='margin-bottom:16px'>" +
      "<div class='card'><h3>1. " + (uz ? 'Iqlim va FAO-56 suv hisob-kitobi' : 'Climate & FAO-56 Estimated Crop Water Methodology') + "</h3>" +
      "<ul style='padding-left:18px;font-size:.86rem'>" +
      "<li><b>Reference ET0:</b> FAO-56 Penman-Monteith (Allen et al., 1998, Eq. 6) computed from preprocessed daily NASA POWER meteorology (coarse ~50 km MERRA-2 grid). Optional in-app NASA POWER queries use <code>/api/temporal/climatology/point</code> (monthly climate normals, informational only).</li>" +
      "<li><b>Crop Water Estimates:</b> FAO-56-based estimated crop water requirement (<code>ETc = Kc × ET0</code>) using Table 12 crop coefficients adjusted for local wind and humidity (Eq. 62) minus USDA-SCS effective precipitation. All outputs are model estimates, not metered farm consumption.</li>" +
      "<li><b>Units &amp; Gross Delivery:</b> Unit conversion <code>1 mm × 1 ha = 10 m³</code>. Gross irrigation divides net estimate by assumed field application efficiency (Brouwer et al., 1989, editable).</li>" +
      "<li><b>Provisional ET0 Factor &amp; ECOSTRESS Status:</b> Crop calculations currently use a provisional <code>×0.80</code> bias factor for MERRA-2 arid-oasis bias, which requires local validation. ECOSTRESS calibration requires ≥5 clear summer scenes; the current Karshi dataset has only 2 clear scenes, so ECOSTRESS is an additional exploratory observation source (not used to calibrate the current 0.80 factor; calibration remains supported when sufficient data arrive).</li>" +
      "</ul></div>" +
      "<div class='card'><h3>2. " + (uz ? 'Almashlab ekish, EcoScore va arxitektura' : 'Rotation Engine, EcoScore & Architecture Notes') + "</h3>" +
      "<ul style='padding-left:18px;font-size:.86rem'>" +
      "<li><b>5-Year Enumeration:</b> Evaluates valid 5-year sequences against agronomic rules: max 2 consecutive cotton years, no same botanical family 3 years running (alfalfa exempt), alfalfa stands 2–3 years, fresh-market cap (≤25%), and user water budget &amp; crop history.</li>" +
      "<li><b>EcoScore (0–100):</b> Rule-based decision-support indicator (not a lab soil measurement): Water Efficiency (30%), Rotation Diversity (20%), Monoculture Avoidance (15%), Legume Integration (15%), Soil Conservation (10%), Field Compatibility (10%, per-crop-year FAO-29 salinity penalty when measured).</li>" +
      "<li><b>Satellite Coverage Limits:</b> Prepared SMAP L4 (9 km gridded model-assimilated estimate) and HLS (30 m point-based series, not a whole-farm polygon average) currently cover Karshi and Fergana pilot reference locations only. Other regions map to predefined regional reference stations.</li>" +
      "<li><b>Static Architecture &amp; Local Storage:</b> Deployed as a static bilingual web application (<code>https://dala-shift.netlify.app/</code>) with a browser-based JavaScript calculation engine and preprocessed JSON datasets. Saved fields are stored in browser <code>localStorage</code> and are not synchronized across devices or accounts. A separate standalone Streamlit app exists in the repository and is not connected as a backend to the Netlify frontend.</li>" +
      "</ul></div></div>";

    // Limitations
    h += "<div class='card' style='margin-bottom:22px'><h3>" + (uz ? 'Maʼlumot cheklovlari va ilmiy halollik' : 'Known Data Limitations & Scientific Integrity') + "</h3>" +
      "<div class='limits' style='font-size:.86rem'>" + D.limits[S.lang] + "</div></div>";

    // DEDICATED SECTION: ORIGINAL PROJECT (PRESERVED INTACT)
    h += "<section id='original-project' class='card' style='border:2px solid #d2cec2;background:#fcfbf8'>" +
      "<div class='card-head'><div>" +
      "<div class='eyebrow'>" + (uz ? 'ASL LOYIHA · NASA SPACE APPS CHALLENGE 2026' : 'ORIGINAL PROJECT · NASA SPACE APPS CHALLENGE 2026 ARCHIVE') + "</div>" +
      "<h2 style='margin:0;font-size:1.35rem'>" + (uz ? 'Original Project: Asl DalaShift taqdimoti va videosi' : 'Original Project: Preserved NASA Space Apps Pitch & Video') + "</h2>" +
      "<p class='field-hint' style='margin:4px 0 0'>" + (uz
        ? 'Ushbu boʻlimdagi asl taqdimot va 30 soniyalik namoyish videosi «Field Shift: Adapting Farms with NASA Data» loyihasidan oʻzgarishsiz saqlangan.'
        : 'Both assets below are preserved unchanged from the original NASA Space Apps Challenge 2026 submission ("Field Shift: Adapting Farms with NASA Data") by Team KarPS.') + "</p>" +
      "</div><span class='badge'>Preserved Unchanged</span></div>" +
      "<div class='grid2' style='margin-top:12px'>" +
      "<div class='card'><h3>" + (uz ? 'Asl taqdimot (NASA Space Apps Pitch Deck)' : 'Original Pitch Presentation (Reveal.js & PDF)') + "</h3>" +
      "<p class='field-hint' style='margin-bottom:12px'>" + (uz
        ? '7 slaydli asl taqdimot va PDF versiyasi — oʻzining asl manzillarida (deck/index.html va deck/DalaShift_deck.pdf) toʻliq ishlaydi.'
        : 'Original 7-slide Reveal.js pitch deck and printable PDF, preserved intact at their original URLs.') + "</p>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap'>" +
      "<a class='btn sm' href='deck/index.html' target='_blank' rel='noopener'>" + icon('play', '#fff', 15) + ' ' + (uz ? 'Asl taqdimotni ochish' : 'Open Original Pitch Deck') + "</a>" +
      "<a class='btn secondary sm' href='deck/DalaShift_deck.pdf' target='_blank' rel='noopener'>" + icon('file', 'currentColor', 15) + ' ' + (uz ? 'PDF yuklab olish' : 'Original Deck PDF') + "</a>" +
      "</div>" +
      "<div style='margin-top:14px;font-size:.82rem;color:var(--muted)'><b>Team KarPS:</b> Ahmedov Zuhriddin · Alisherov Azimbek · Shermaxmatov Ozodbek · Botirxonov Faxriyor · Boyqulov Afzalbek<br>" +
      "<a href='https://t.me/dalashiftbot' target='_blank' rel='noopener'>Telegram: @dalashiftbot</a> · <a href='https://github.com/FynamicUZ/dalashift' target='_blank' rel='noopener'>GitHub</a></div>" +
      "</div>" +
      "<div class='card'><h3>" + (uz ? 'Asl loyiha videosi (30 soniya)' : 'Original Project Demonstration Video (30 s)') + "</h3>" +
      "<video class='archive-video' src='video/dalashift.mp4' controls playsinline preload='metadata'></video>" +
      "<div style='margin-top:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px'>" +
      "<span class='field-hint'>video/dalashift.mp4 (NASA Space Apps 2026)</span>" +
      "<a class='btn subtle sm' href='video/index.html' target='_blank' rel='noopener'>" + (uz ? 'Alohida sahifada ochish' : 'Open Video Page') + "</a>" +
      "</div></div>" +
      "</div></section>";

    return h;
  }

  // ------------------------------------------------------------------ Report Export
  function exportCurrentReport() {
    var field = ensureActiveField();
    var st = stationForField(field).station;
    var planRun = E.optimizeFieldRotation(st, field, D, S.lang, S.customBaseline, S.climateMode);
    var waterList = E.compareAllCropsWater(st, {
      area_ha: field.area_ha,
      irrigation_method: field.irrigation_method,
      soil_salinity_ece: field.soil_salinity_ece
    }, D);
    var html = E.generateFieldReportHtml(field, st, planRun, waterList, S.lang, D);
    var win = window.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      // Fallback: direct downloadable HTML report if popups are blocked
      var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'DalaShift_Report_' + field.field_name.replace(/[^a-zA-Z0-9_-]+/g, '_') + '.html';
      a.click();
    }
  }

  // ------------------------------------------------------------------ Shell Render
  function render() {
    if (!D) { return; }
    var uz = S.lang === 'uz';
    var field = ensureActiveField();
    document.documentElement.lang = S.lang;

    // Language toggle
    document.querySelectorAll('#lang button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.v === S.lang);
    });

    // Nav tabs
    document.querySelectorAll('#nav button').forEach(function (b) {
      if (b.dataset[S.lang]) { b.textContent = b.dataset[S.lang]; }
      b.classList.toggle('on', b.dataset.v === S.view);
    });

    // Demo quick button
    var demoBtn = document.getElementById('demoQuickBtn');
    if (demoBtn) {
      demoBtn.classList.toggle('active', Boolean(field.is_demo));
      demoBtn.innerHTML = icon('sprout', field.is_demo ? '#fff' : '#15452d', 15) + ' ' +
        (field.is_demo ? (uz ? 'Demo rejim faol' : 'Demo Mode Active') : (uz ? 'Namuna dala (Demo)' : 'Open Demo Farm'));
    }

    // Demo banner (whenever viewing simulated sample farm outside home)
    var slot = document.getElementById('demoBannerSlot');
    if (slot) {
      if (field.is_demo && S.view !== 'home') {
        slot.innerHTML = "<div class='demo-strip'><div class='d-left'>" + icon('alert', '#614700', 17) +
          "<div><b>" + (uz ? 'Namuna / Simulyatsiya rejimi:' : 'Simulated Demonstration Mode:') + "</b> " +
          esc(uz ? D.sample_demo_farm.data_label_uz : D.sample_demo_farm.data_label) + "</div></div>" +
          "<button class='btn subtle sm' data-act='new-field-go' type='button'>" + (uz ? 'Oʻz dalangizni kiritish' : 'Register Your Own Field') + "</button></div>";
      } else {
        slot.innerHTML = '';
      }
    }

    // Render active view
    var root = document.getElementById('viewRoot');
    if (S.view === 'home') { root.innerHTML = renderHome(); }
    else if (S.view === 'dashboard') { root.innerHTML = renderDashboard(); }
    else if (S.view === 'monitoring') { root.innerHTML = renderMonitoring(); }
    else if (S.view === 'water') { root.innerHTML = renderWaterCalc(); }
    else if (S.view === 'planner') { root.innerHTML = renderPlanner(); }
    else if (S.view === 'greenspark') { root.innerHTML = renderGreenSpark(); }
    else if (S.view === 'methodology') { root.innerHTML = renderMethodology(); }

    // Post-render map mount
    if (S.view === 'monitoring') {
      mountMap('monMap', field.lat, field.lon, field.field_name, true);
    }

    // Footer (preserves links to original deck & video + Green Spark deck)
    document.getElementById('foot').innerHTML =
      "<div>" + esc(D.credits[S.lang]) + " · <b>DalaShift — Green Spark 2026</b> (Team KarPS)</div>" +
      "<div class='foot-links'>" +
      "<a href='greenspark-deck/index.html' target='_blank' rel='noopener'>" + (uz ? 'Green Spark taqdimoti' : 'Green Spark Deck') + "</a>" +
      "<a href='deck/index.html' target='_blank' rel='noopener'>" + (uz ? 'Asl taqdimot' : 'Original Deck') + "</a>" +
      "<a href='video/index.html' target='_blank' rel='noopener'>" + (uz ? 'Asl video' : 'Original Video') + "</a>" +
      "<a href='https://t.me/dalashiftbot' target='_blank' rel='noopener'>@dalashiftbot</a>" +
      "</div>";

    saveState();
  }

  // ------------------------------------------------------------------ Event Handling
  document.addEventListener('click', function (e) {
    var brand = e.target.closest('#brandHome');
    if (brand) { e.preventDefault(); S.view = 'home'; render(); return; }

    var b = e.target.closest('button');
    if (!b) { return; }

    if (b.id === 'demoQuickBtn') {
      activateDemoFarm(S.view === 'home' ? 'dashboard' : S.view);
      return;
    }
    if (b.closest('#lang')) {
      S.lang = b.dataset.v;
      // Keep demo field name synced to language
      S.fields.forEach(function (f) {
        if (f.is_demo && D && D.sample_demo_farm) {
          f.field_name = S.lang === 'uz' ? D.sample_demo_farm.field_name_uz : D.sample_demo_farm.field_name;
        }
      });
      render();
      return;
    }
    if (b.closest('#nav')) {
      S.view = b.dataset.v;
      window.scrollTo(0, 0);
      render();
      return;
    }
    if (b.dataset.go) {
      S.view = b.dataset.go;
      window.scrollTo(0, 0);
      render();
      return;
    }
    var seg = b.closest('[data-seg]');
    if (seg && seg.dataset.seg === 'climateMode') {
      S.climateMode = b.dataset.v;
      render();
      return;
    }

    var act = b.dataset.act;
    if (!act) { return; }

    if (act === 'demo-go') {
      activateDemoFarm(b.dataset.target || 'dashboard');
      window.scrollTo(0, 0);
    } else if (act === 'new-field') {
      S.editingField = true; S.editIsNew = true; S.formErrors = []; render();
    } else if (act === 'new-field-go') {
      S.view = 'dashboard'; S.editingField = true; S.editIsNew = true; S.formErrors = []; render();
    } else if (act === 'edit-field') {
      S.editingField = true; S.editIsNew = false; S.formErrors = []; render();
    } else if (act === 'edit-field-go') {
      S.view = 'dashboard'; S.editingField = true; S.editIsNew = false; S.formErrors = []; render();
    } else if (act === 'cancel-edit') {
      S.editingField = false; S.formErrors = []; render();
    } else if (act === 'select-field') {
      S.activeFieldId = b.dataset.id; S.editingField = false; S.livePowerState = 'idle'; render();
    } else if (act === 'del-field') {
      if (S.fields.length > 1) {
        S.fields = S.fields.filter(function (f) { return f.id !== b.dataset.id; });
        ensureActiveField();
        render();
      }
    } else if (act === 'pick-scen') {
      S.selectedScenario = b.dataset.k; render();
    } else if (act === 'reset-base') {
      S.customBaseline = ['winter_wheat', 'cotton', 'winter_wheat', 'cotton', 'winter_wheat']; render();
    } else if (act === 'wc-reset') {
      S.waterCalc.kc_ini = null; S.waterCalc.kc_mid = null; S.waterCalc.kc_end = null;
      S.waterCalc.et0_factor = null; S.waterCalc.custom_eff = ''; S.waterCalc.soil_buffer_mm = '';
      render();
    } else if (act === 'export-report') {
      exportCurrentReport();
    } else if (act === 'toggle-deck') {
      S.showDeckPreview = !S.showDeckPreview; render();
    } else if (act === 'fetch-power') {
      var fld = ensureActiveField();
      S.livePowerState = 'loading'; S.livePowerErr = ''; render();
      E.fetchLiveNasaPower(fld.lat, fld.lon).then(function (res) {
        S.livePower = res; S.livePowerState = 'ok'; render();
      }).catch(function (err) {
        S.livePowerState = 'error'; S.livePowerErr = err && err.message ? err.message : 'Network error'; render();
      });
    } else if (act === 'form-geo') {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(function (pos) {
          var la = document.getElementById('ff_lat'), lo = document.getElementById('ff_lon');
          if (la && lo) { la.value = pos.coords.latitude.toFixed(4); lo.value = pos.coords.longitude.toFixed(4); }
        });
      }
    }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'fieldForm') { return; }
    e.preventDefault();
    var prev = ['ff_h1', 'ff_h2', 'ff_h3'].map(function (id) {
      var el = document.getElementById(id); return el ? el.value : '';
    }).filter(Boolean);

    var eceRaw = document.getElementById('ff_ece').value.trim();
    var omRaw = document.getElementById('ff_om').value.trim();
    var rec = {
      id: S.editIsNew ? ('fld-' + Date.now()) : ensureActiveField().id,
      field_name: document.getElementById('ff_name').value.trim(),
      region: document.getElementById('ff_region').value,
      district: document.getElementById('ff_district').value.trim() || document.getElementById('ff_region').value,
      area_ha: Number(document.getElementById('ff_area').value),
      lat: Number(document.getElementById('ff_lat').value),
      lon: Number(document.getElementById('ff_lon').value),
      water_budget_m3_ha: Number(document.getElementById('ff_water').value),
      irrigation_method: document.getElementById('ff_irr').value,
      irrigation_efficiency: null,
      previous_crops: prev,
      soil_type: document.getElementById('ff_soil').value,
      soil_salinity_ece: eceRaw === '' ? null : Number(eceRaw),
      soil_organic_matter_pct: omRaw === '' ? null : Number(omRaw),
      must_cotton_years: Number(document.getElementById('ff_mcot').value || 0),
      must_wheat_years: Number(document.getElementById('ff_mwht').value || 0),
      max_fresh_years: Number(document.getElementById('ff_fresh').value || 2),
      priority: document.getElementById('ff_prio').value,
      is_demo: false
    };
    var errs = E.validateFieldProfile(rec, D, S.lang);
    if (errs.length) {
      S.formErrors = errs;
      render();
      return;
    }
    S.formErrors = [];
    if (S.editIsNew) {
      S.fields.unshift(rec);
    } else {
      S.fields = S.fields.map(function (f) { return f.id === rec.id ? rec : f; });
    }
    S.activeFieldId = rec.id;
    S.editingField = false;
    S.livePowerState = 'idle';
    render();
  });

  document.addEventListener('change', function (e) {
    var id = e.target.id;
    var fld = ensureActiveField();
    if (id === 'ff_region' && D.regions[e.target.value]) {
      var rg = D.regions[e.target.value];
      var dEl = document.getElementById('ff_district'), la = document.getElementById('ff_lat'), lo = document.getElementById('ff_lon');
      if (dEl) { dEl.value = rg.district; }
      if (la) { la.value = rg.lat; }
      if (lo) { lo.value = rg.lon; }
      return;
    }
    if (id === 'pl_budget') {
      fld.water_budget_m3_ha = Number(e.target.value);
      render();
      return;
    }
    if (e.target.dataset && e.target.dataset.baseY !== undefined) {
      S.customBaseline[Number(e.target.dataset.baseY)] = e.target.value;
      render();
      return;
    }
    if (id === 'wc_crop') {
      S.waterCalc.crop = e.target.value;
      S.waterCalc.kc_ini = null; S.waterCalc.kc_mid = null; S.waterCalc.kc_end = null;
      render();
    } else if (id === 'wc_area') {
      var a = Number(e.target.value);
      if (isFinite(a) && a > 0) { fld.area_ha = a; render(); }
    } else if (id === 'wc_irr') {
      fld.irrigation_method = e.target.value; render();
    } else if (id === 'wc_eff') {
      S.waterCalc.custom_eff = e.target.value; render();
    } else if (id === 'wc_et0') {
      S.waterCalc.et0_factor = Number(e.target.value); render();
    } else if (id === 'wc_kci') {
      S.waterCalc.kc_ini = Number(e.target.value); render();
    } else if (id === 'wc_kcm') {
      S.waterCalc.kc_mid = Number(e.target.value); render();
    } else if (id === 'wc_kce') {
      S.waterCalc.kc_end = Number(e.target.value); render();
    } else if (id === 'wc_sbuf') {
      S.waterCalc.soil_buffer_mm = e.target.value; render();
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'pl_budget') {
      var v = document.getElementById('pl_bval');
      if (v) { v.textContent = num(e.target.value, S.lang) + ' m³/ha/yr'; }
    }
  });

  // ------------------------------------------------------------------ Boot
  loadState();
  fetch('data.json')
    .then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    })
    .then(function (data) {
      D = data;
      ensureActiveField();
      render();
    })
    .catch(function (err) {
      var root = document.getElementById('viewRoot');
      if (root) {
        root.innerHTML = "<div class='notice bad'>Could not load <code>data.json</code> (" + esc(err.message) + "). Run via a local server (<code>run.bat</code> or <code>python -m http.server -d web 8601</code>).</div>";
      }
    });
})();
