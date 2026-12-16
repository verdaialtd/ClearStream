/* ---------------- climate risk, catchment resilience and rainfall linked alert rule ----------------
   Rainfall values are demonstration values, not a forecast. A live rainfall feed can replace rainFor() later.
   Outputs are indicative only and never create compliance actions on their own. */
var CLIMATE = {
  heavyRainMm: 40,        /* three day rainfall that makes a spill or overflow more likely */
  veryHeavyMm: 80,
  freeboardFactor: 1.3,   /* freeboard below this multiple of the limit counts as low */
  drySpellDays: 14,
  ecWatch: 0.85,          /* conductivity ratio to its limit that counts as high during a dry spell */
  weights: { limits: 0.4, freeboard: 0.3, warnings: 0.2, rain: 0.1 }
};
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function hashStr(s) { var h = 7; for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) % 1000003; } return h; }
/* Demonstration rainfall: the same value for the same mine on the same day, higher for mines with more stress. */
var RAIN = { live: false, cache: {}, pending: {} };
try { RAIN.live = localStorage.getItem('clearstream-liverain') === '1'; } catch (e) { /* ignore */ }
function rainLoad(opId) {
  var o = opById(opId); if (!RAIN.live || !o || o.lat == null || RAIN.pending[opId] || (RAIN.cache[opId] && now() - RAIN.cache[opId].at < 3 * 3600000)) { return; }
  RAIN.pending[opId] = true;
  var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + o.lat + '&longitude=' + o.lon + '&daily=precipitation_sum&past_days=14&forecast_days=3&timezone=Africa%2FLusaka';
  fetch(u).then(function (r) { if (!r.ok) { throw new Error('rain'); } return r.json(); }).then(function (j) {
    var v = (j.daily && j.daily.precipitation_sum) || [], past = v.slice(0, 14).map(function (x) { return x || 0; }), next = v.slice(14, 17).map(function (x) { return x || 0; }), dry = 0;
    for (var i = past.length - 1; i >= 0 && past[i] < 1; i--) { dry++; }
    RAIN.cache[opId] = { at: now(), rain3: Math.round(next.reduce(function (a, b) { return a + b; }, 0)), rain7: Math.round(past.slice(-7).reduce(function (a, b) { return a + b; }, 0)), dry: dry };
  }).catch(function () { RAIN.cache[opId] = { at: now() - 2.5 * 3600000, fail: true }; }).then(function () { RAIN.pending[opId] = false; if (ui.tab === 'climate' || ui.tab === 'impact') { render(); } });
}
function rainSource(opId) { return RAIN.live && RAIN.cache[opId] && !RAIN.cache[opId].fail && RAIN.cache[opId].rain3 !== undefined ? 'Live rainfall from Open-Meteo' : 'Demonstration rainfall'; }
function rainFor(opId) {
  rainLoad(opId); if (RAIN.live && RAIN.cache[opId] && !RAIN.cache[opId].fail && RAIN.cache[opId].rain3 !== undefined) { return RAIN.cache[opId]; }
  var o = opById(opId), day = Math.floor(now() / DAY), m = new Date(now()).getMonth(), wet = (m >= 10 || m <= 3) ? 1 : 0.25;
  var h = hashStr(opId + ':' + day), r = (h % 1000) / 1000, stress = o && o.stress ? o.stress : 0.2;
  var rain3 = Math.round(wet * (15 + 90 * clamp(r * 0.6 + stress * 0.7, 0, 1)));
  var rain7 = Math.round(rain3 * (1.4 + (h % 7) / 10));
  var dry = wet > 0.5 ? (h % 5) : 10 + (h % 14);
  return { rain3: rain3, rain7: rain7, dry: dry };
}
function freeboardOf(opId) {
  var s = series[skey(opId, 'dam', 'free')], p = param('free'); if (!s || !s.values.length || !p) { return null; }
  var v = s.values[s.values.length - 1]; return { v: v, min: p.min, ratio: p.min ? v / p.min : 2, p: p };
}
function ecRatio(opId) {
  var s = series[skey(opId, 'out', 'ec')], p = param('ec'); if (!s || !s.values.length || !p) { return 0; }
  return ratioOf(p, s.values[s.values.length - 1]);
}
/* Rainfall linked alert rule. Returns level clear, watch or alert with the reasons. */
function climateRule(opId) {
  var rn = rainFor(opId), fb = freeboardOf(opId), st = opStats(opId), why = [], level = 'clear';
  var lowFree = fb && fb.ratio < CLIMATE.freeboardFactor, openRisk = (st.warn + st.breach) > 0;
  if (rn.rain3 >= CLIMATE.heavyRainMm && (lowFree || openRisk)) { level = 'alert'; why.push('Heavy rain of ' + rn.rain3 + ' mm in three days with ' + (lowFree ? 'low dam freeboard' : 'an open warning or breach')); }
  else if (rn.rain3 >= CLIMATE.veryHeavyMm) { level = 'watch'; why.push('Very heavy rain of ' + rn.rain3 + ' mm in three days'); }
  else if (rn.rain3 >= CLIMATE.heavyRainMm) { level = 'watch'; why.push('Heavy rain of ' + rn.rain3 + ' mm in three days'); }
  if (rn.dry >= CLIMATE.drySpellDays && ecRatio(opId) >= CLIMATE.ecWatch) { if (level === 'clear') { level = 'watch'; } why.push('Dry spell of ' + rn.dry + ' days with conductivity near its limit'); }
  return { level: level, why: why, rain: rn, free: fb, stats: st };
}
function climateRisk(opId) {
  var c = climateRule(opId), fb = c.free, rainPart = clamp(c.rain.rain3 / 100, 0, 1) * 40, freePart = fb ? clamp((2 - fb.ratio), 0, 1) * 30 : 0, itemPart = clamp(c.stats.warn + c.stats.breach, 0, 4) / 4 * 20, dryPart = (c.rain.dry >= CLIMATE.drySpellDays && ecRatio(opId) >= CLIMATE.ecWatch) ? 10 : 0;
  return Math.round(rainPart + freePart + itemPart + dryPart);
}
function resilienceOf(opId) {
  var w = CLIMATE.weights, fb = freeboardOf(opId), c = climateRule(opId);
  var limits = score(opId), free = fb ? clamp((fb.ratio - 1) / 1 * 100, 0, 100) : 50, warn = 100 - clamp(c.stats.warn + c.stats.breach, 0, 4) * 25, rain = 100 - clamp(c.rain.rain3, 0, 100);
  return Math.round(w.limits * limits + w.freeboard * free + w.warnings * warn + w.rain * rain);
}
function catchmentsOf(ops) {
  var m = {}; ops.forEach(function (id) { var r = opById(id).river || 'Catchment'; (m[r] = m[r] || []).push(id); }); return m;
}
function climateTicker() {
  return scopeOps().map(function (id) { var c = climateRule(id); return c.level === 'alert' ? opName(id) + ': Climate alert, ' + c.why[0] : ''; }).filter(Boolean);
}
R.climate = function () {
  var ops = scopeOps(), h = '<h2 class="page">Climate risk and resilience</h2><div class="note"><label><input type="checkbox" id="rain-live"' + (RAIN.live ? ' checked' : '') + '> Use live rainfall from Open-Meteo when online</label> <span class="small muted">Sends each mine\'s coordinates to open-meteo.com, a free weather service. Off by default. Rainfall source now: ' + esc(rainSource(ops[0])) + '.</span></div><p class="lead">Heavy rain after a recent exceedance, or with low tailings dam freeboard, raises the risk of a spill or overflow. Long dry spells concentrate effluent. ClearStream joins rainfall to the readings already collected and shows a resilience score for each river catchment. Rainfall values are demonstration values unless live rainfall is switched on, are not a forecast, and every output is indicative only.</p>';
  h += '<div class="card"><h3>Rainfall linked alert rule</h3><table class="tbl"><thead><tr><th>Mine</th><th>Rain, next 3 days</th><th>Rain, last 7 days</th><th>Dry days</th><th>Dam freeboard</th><th>Open warnings</th><th>Level</th><th>Reason</th></tr></thead><tbody>';
  ops.forEach(function (id) {
    var c = climateRule(id), pl = c.level === 'alert' ? pill('Climate alert', 'bad') : c.level === 'watch' ? pill('Watch', 'warn') : pill('Clear', 'ok');
    h += '<tr><td>' + esc(opName(id)) + '</td><td>' + c.rain.rain3 + ' mm</td><td>' + c.rain.rain7 + ' mm</td><td>' + c.rain.dry + '</td><td>' + (c.free ? esc(fmtVal(c.free.p, c.free.v)) : 'No data') + '</td><td>' + (c.stats.warn + c.stats.breach) + '</td><td>' + pl + '</td><td>' + esc(c.why.join('; ') || 'No rainfall linked risk') + '</td></tr>';
  });
  h += '</tbody></table><p class="small muted mt">Alert: three day rain of at least ' + CLIMATE.heavyRainMm + ' mm with freeboard below ' + CLIMATE.freeboardFactor + ' times the limit or an open early warning or limit breach. Watch: very heavy rain of at least ' + CLIMATE.veryHeavyMm + ' mm, heavy rain without a second factor, or a dry spell of ' + CLIMATE.drySpellDays + ' days with conductivity near its limit.</p></div>';
  h += '<div class="card"><h3>Climate risk index per mine</h3><div class="snap">';
  ops.forEach(function (id) { var r = climateRisk(id), st = r >= 60 ? 'bad' : r >= 35 ? 'warn' : 'ok'; h += '<div class="snapcell ' + st + '"><b>' + esc(opName(id)) + '</b><span>' + r + ' of 100</span></div>'; });
  h += '</div><p class="small muted mt">Index from 0 to 100: 40 points for three day rainfall, 30 for low freeboard, 20 for open warnings and breaches, 10 for a dry spell with high conductivity. Higher means more climate related risk.</p></div>';
  var cm = catchmentsOf(ops);
  h += '<div class="card"><h3>Catchment resilience score</h3><div class="sdggrid">';
  Object.keys(cm).forEach(function (name) {
    var ids = cm[name], sc = Math.round(ids.reduce(function (a, id) { return a + resilienceOf(id); }, 0) / ids.length), st = sc >= 75 ? 'ok' : sc >= 55 ? 'warn' : 'bad';
    h += '<div class="sdgcard"><div class="sdgtile" style="background:' + (st === 'ok' ? '#2e7d32' : st === 'warn' ? '#b26a00' : '#c62828') + '"><span>' + sc + '</span></div><div class="sdgbody"><h3>' + esc(name) + '</h3><div class="small muted">' + ids.map(function (id) { return esc(opName(id)) + ' ' + resilienceOf(id); }).join(', ') + '</div><p>' + (st === 'ok' ? 'Good capacity to absorb heavy rain without a breach.' : st === 'warn' ? 'Moderate capacity. Watch freeboard and open warnings before the next storm.' : 'Low capacity. Act on open warnings and freeboard before the next heavy rain.') + '</p></div></div>';
  });
  h += '</div><p class="small muted mt">Resilience score from 0 to 100: ' + Math.round(CLIMATE.weights.limits * 100) + ' percent readings within limits, ' + Math.round(CLIMATE.weights.freeboard * 100) + ' percent dam freeboard margin, ' + Math.round(CLIMATE.weights.warnings * 100) + ' percent absence of open warnings, ' + Math.round(CLIMATE.weights.rain * 100) + ' percent low rain exposure. It supports climate adaptation planning and reporting toward SDG 13.1 and is not a certified assessment.</p></div>';
  return h;
};

document.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'rain-live') { RAIN.live = !!e.target.checked; try { localStorage.setItem('clearstream-liverain', RAIN.live ? '1' : '0'); } catch (x) { /* ignore */ } RAIN.cache = {}; render(); }
});
