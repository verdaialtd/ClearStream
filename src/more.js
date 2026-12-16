/* ---------------- inspection priority, freeboard forecast, acknowledgement timers, monthly return export,
   open data and sensor API page, public river page, installable app ----------------
   All figures are demonstration values. Nothing here sends a message or changes a compliance record. */
var ACKT = { 'Limit breach': 2, 'Early warning': 8, 'Required action': 48, other: 24 }; /* hours allowed before an alert should be acknowledged */
var FB = { rise: 0.0035, pump: 0.02, days: 7 }; /* demonstration: metres of rise per mm of rain, metres lowered per day by pumping */
function lastInspection(opId) {
  var t = 0; S.inspections.forEach(function (r) { if (r.op === opId) { var x = r.date || r.t || 0; if (x > t) { t = x; } } }); return t;
}
/* ---- inspection priority ---- */
function priorityOf(opId) {
  var st = opStats(opId), cr = climateRisk(opId), li = lastInspection(opId), since = li ? Math.round((now() - li) / DAY) : 365, why = [];
  var sc = cr * 0.35 + Math.min(st.breach, 3) / 3 * 25 + Math.min(st.overdue, 4) / 4 * 20 + Math.min(st.schedOver, 3) / 3 * 10 + Math.min(since, 180) / 180 * 10;
  if (st.breach) { why.push(st.breach + ' open limit breach' + (st.breach > 1 ? 'es' : '')); }
  if (st.overdue) { why.push(st.overdue + ' overdue action' + (st.overdue > 1 ? 's' : '')); }
  if (st.schedOver) { why.push(st.schedOver + ' overdue sample' + (st.schedOver > 1 ? 's' : '')); }
  if (cr >= 35) { why.push('Climate risk index ' + cr); }
  if (since > 90) { why.push(li ? 'Last inspection ' + since + ' days ago' : 'No inspection recorded'); }
  return { op: opId, score: Math.round(sc), why: why, since: li ? since : null, when: sc >= 60 ? 'Within 7 days' : sc >= 35 ? 'Within 30 days' : 'Routine round' };
}
function priorityList() { return scopeOps().map(priorityOf).sort(function (a, b) { return b.score - a.score; }); }
R.priority = function () {
  var list = priorityList(), h = '<h2 class="page">Inspection priority</h2><p class="lead">Ranks the mines in view for a ZEMA visit. The score from 0 to 100 combines the climate risk index (35 percent), open limit breaches (25), overdue actions (20), overdue samples (10) and time since the last inspection (10). It is a guide for planning and does not replace the inspector\'s judgement.</p>';
  h += '<div class="bar no-print"><button class="btn alt" id="pr-csv">Export ranking (CSV)</button></div><div class="card"><table class="tbl"><thead><tr><th>Rank</th><th>Mine</th><th>Score</th><th>Why</th><th>Visit</th></tr></thead><tbody>';
  list.forEach(function (r, i) {
    var cl = r.score >= 60 ? 'bad' : r.score >= 35 ? 'warn' : 'ok';
    h += '<tr><td>' + (i + 1) + '</td><td>' + esc(opName(r.op)) + '</td><td>' + pill(r.score + ' of 100', cl) + '</td><td>' + (r.why.length ? esc(r.why.join('; ')) : 'No open concerns') + '</td><td>' + esc(r.when) + '</td></tr>';
  });
  return h + '</tbody></table><p class="small muted mt">Weights are demonstration values and can be agreed with ZEMA during the pilot.</p></div>';
};
/* ---- freeboard forecast ---- */
function fbForecast(opId) {
  var fb = freeboardOf(opId); if (!fb) { return null; }
  var rn = rainFor(opId), day = [], v = fb.v, cross = null;
  for (var d = 1; d <= FB.days; d++) {
    var rain = d <= 3 ? rn.rain3 / 3 : 0;
    v = v - FB.rise * rain + FB.pump; day.push(v);
    if (cross === null && v < fb.min) { cross = d; }
  }
  return { now: fb.v, min: fb.min, days: day, cross: cross, rain: rn, p: fb.p, low: Math.min.apply(null, day.concat([fb.v])) };
}
function fbChart(f) {
  var W = 420, H = 150, all = [f.now].concat(f.days).concat([f.min]), lo = Math.min.apply(null, all) - 0.1, hi = Math.max.apply(null, all) + 0.1;
  function X(i) { return 40 + i * (W - 60) / FB.days; } function Y(v) { return 12 + (hi - v) / (hi - lo) * (H - 40); }
  var pts = [f.now].concat(f.days).map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' ');
  return '<svg class="rdchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Seven day freeboard forecast"><line x1="40" x2="' + (W - 20) + '" y1="' + Y(f.min).toFixed(1) + '" y2="' + Y(f.min).toFixed(1) + '" stroke="#c62828" stroke-dasharray="5 4"/><polyline fill="none" stroke="#1a7f9c" stroke-width="2.5" points="' + pts + '"/>' +
    '<text x="4" y="' + (Y(hi - 0.1) + 4).toFixed(1) + '" font-size="10" fill="#5b6770">' + (hi - 0.1).toFixed(2) + ' m</text><text x="4" y="' + (Y(lo + 0.1) + 4).toFixed(1) + '" font-size="10" fill="#5b6770">' + (lo + 0.1).toFixed(2) + ' m</text>' +
    '<text x="40" y="' + (H - 6) + '" font-size="10" fill="#5b6770">Today</text><text x="' + (W - 60) + '" y="' + (H - 6) + '" font-size="10" fill="#5b6770">Day ' + FB.days + '</text></svg>';
}
R.freeboard = function () {
  var h = '<h2 class="page">Dam freeboard forecast</h2><div class="note"><b>Demonstration water balance.</b> The forecast uses the rainfall for the next three days, a rise of <input type="number" id="fb-rise" step="0.0005" min="0" value="' + FB.rise + '" style="width:80px"> m for each millimetre of rain and <input type="number" id="fb-pump" step="0.005" min="0" value="' + FB.pump + '" style="width:80px"> m lowered each day by pumping. Real values come from each dam\'s survey and pumping records during the pilot.</div>';
  scopeOps().forEach(function (id) {
    var f = fbForecast(id), cl;
    if (!f) { h += '<div class="card"><h3>' + esc(opName(id)) + '</h3><p class="muted">No freeboard readings yet.</p></div>'; return; }
    cl = f.cross ? 'bad' : f.low < f.min * CLIMATE.freeboardFactor ? 'warn' : 'ok';
    h += '<div class="card"><h3>' + esc(opName(id)) + ' ' + (cl === 'bad' ? pill('Below limit on day ' + f.cross, 'bad') : cl === 'warn' ? pill('Close to the limit', 'warn') : pill('Holds above the limit', 'ok')) + '</h3><div class="two"><div>' + fbChart(f) +
      '<p class="small muted">Blue line: forecast freeboard. Red dashed line: licence minimum of ' + esc(fmtVal(f.p, f.min)) + '.</p></div><div><div class="kpis kpis2">' + kpi(f.now.toFixed(2) + ' m', 'Freeboard now') + kpi(f.low.toFixed(2) + ' m', 'Lowest in ' + FB.days + ' days', !!f.cross) + '</div>' +
      '<p class="small">Rain in the next three days: ' + f.rain.rain3 + ' mm. ' + (f.cross ? 'Freeboard is forecast to fall below the limit on day ' + f.cross + ', so pumping or a spillway check should be planned now.' : 'No crossing of the limit is forecast in the next ' + FB.days + ' days.') + '</p></div></div></div>';
  });
  return h;
};
/* ---- acknowledgement timers ---- */
function ackRows() {
  var ops = scopeOps(), out = [];
  S.items.forEach(function (it) {
    if (ops.indexOf(it.op) < 0 || it.status !== 'Open' || it.ackAt) { return; }
    var tgt = (ACKT[it.level] || ACKT.other) * 3600000, age = now() - it.t, ratio = age / tgt, st = ratio >= 1 ? 'Overdue' : ratio >= 0.75 ? 'Due soon' : 'On time';
    var esc_ = ratio >= 3 ? 'ZEMA senior officer' : ratio >= 2 ? 'ZEMA inspector' : ratio >= 1 ? 'Operator manager' : 'Operator officer';
    out.push({ it: it, tgt: tgt, age: age, ratio: ratio, st: st, to: esc_ });
  });
  return out.sort(function (a, b) { return b.ratio - a.ratio; });
}
function hmText(ms) { var m = Math.round(Math.abs(ms) / 60000), h = Math.floor(m / 60); return h >= 48 ? Math.round(h / 24) + ' days' : h + ' h ' + (m % 60) + ' min'; }
R.timers = function () {
  var rows = ackRows(), over = rows.filter(function (r) { return r.st === 'Overdue'; }).length;
  var h = '<h2 class="page">Acknowledgement timers</h2><p class="lead">Every open alert should be acknowledged within a set time. Past that time it moves up to the next person. Targets: limit breach ' + ACKT['Limit breach'] + ' hours, early warning ' + ACKT['Early warning'] + ' hours, required action ' + ACKT['Required action'] + ' hours. Past the target it goes to the operator manager, at twice the target to the ZEMA inspector, and at three times to a senior ZEMA officer. Nothing is sent from the prototype.</p>';
  h += '<div class="kpis">' + kpi(rows.length, 'Waiting to be acknowledged') + kpi(over, 'Past their target', over > 0) + kpi(rows.filter(function (r) { return r.st === 'Due soon'; }).length, 'Due soon') + '</div>';
  h += '<div class="card"><table class="tbl"><thead><tr><th>Mine</th><th>Alert</th><th>Level</th><th>Waiting</th><th>Target</th><th>Status</th><th>With</th></tr></thead><tbody>';
  if (!rows.length) { h += '<tr><td colspan="7">Every open alert has been acknowledged.</td></tr>'; }
  rows.forEach(function (r) { h += '<tr><td>' + esc(opName(r.it.op)) + '</td><td>' + esc(r.it.text || r.it.id) + '</td><td>' + esc(r.it.level || '') + '</td><td>' + hmText(r.age) + '</td><td>' + hmText(r.tgt) + '</td><td>' + pill(r.st, r.st === 'Overdue' ? 'bad' : r.st === 'Due soon' ? 'warn' : 'ok') + '</td><td>' + esc(r.to) + '</td></tr>'; });
  return h + '</tbody></table></div>';
};
/* ---- monthly return export ---- */
function returnRows(opId) {
  var out = [];
  POINTS.forEach(function (pt) { pt.live.forEach(function (pm) {
    var s = series[skey(opId, pt.id, pm)], p = pfor(param(pm), opId); if (!s || !p) { return; }
    out.push({ point: pt.code + ' ' + pt.name, param: p.label, unit: p.unit || '', limit: limitText(p), n: s.values.length, min: Math.min.apply(null, s.values), mean: s.values.reduce(function (a, b) { return a + b; }, 0) / (s.values.length || 1), max: Math.max.apply(null, s.values), exceed: s.values.filter(function (v) { return !within(p, v); }).length });
  }); });
  return out;
}
function returnLab(opId) {
  var cut = now() - 35 * DAY, out = [];
  S.results.forEach(function (r) { if (r.op !== opId || (r.sampled || r.t || 0) < cut || !r.values) { return; } Object.keys(r.values).forEach(function (k) { var p = param(k); if (p) { out.push({ date: fdate(r.sampled || r.t), id: r.sampleId || r.id, param: p.label, unit: p.unit || '', value: r.values[k], limit: limitText(pfor(p, opId)), ok: within(pfor(p, opId), r.values[k]) }); } }); });
  return out;
}
function returnHtml(opId) {
  var o = opById(opId), rows = returnRows(opId), lab = returnLab(opId), st = opStats(opId);
  var h = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Monthly return, ' + esc(o.name) + '</title><style>body{font:13px Arial,sans-serif;margin:24px;color:#1c2630}table{border-collapse:collapse;width:100%;margin:6px 0 14px}td,th{border:1px solid #bbb;padding:4px;text-align:left}h1{font-size:18px}h2{font-size:14px;margin-top:16px}</style></head><body>';
  h += '<h1>Monthly monitoring return</h1><p>' + esc(o.company) + ', ' + esc(o.name) + ', ' + esc(o.town) + '. Licence ' + esc(o.licence.no) + '. Generated ' + esc(ftime(now())) + '. Demonstration layout: the official ZEMA return template replaces this layout once ZEMA supplies it.</p>';
  h += '<h2>1. Continuous monitoring</h2><table><tr><th>Point</th><th>Parameter</th><th>Limit</th><th>Readings</th><th>Lowest</th><th>Mean</th><th>Highest</th><th>Readings outside limit</th></tr>' + rows.map(function (r) { return '<tr><td>' + esc(r.point) + '</td><td>' + esc(r.param) + '</td><td>' + esc(r.limit) + '</td><td>' + r.n + '</td><td>' + r.min.toFixed(2) + '</td><td>' + r.mean.toFixed(2) + '</td><td>' + r.max.toFixed(2) + '</td><td>' + r.exceed + '</td></tr>'; }).join('') + '</table>';
  h += '<h2>2. Laboratory results, last 35 days</h2><table><tr><th>Date</th><th>Sample</th><th>Parameter</th><th>Result</th><th>Limit</th><th>Within limit</th></tr>' + (lab.length ? lab.map(function (r) { return '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.id) + '</td><td>' + esc(r.param) + '</td><td>' + esc(r.value + ' ' + r.unit) + '</td><td>' + esc(r.limit) + '</td><td>' + (r.ok ? 'Yes' : 'No') + '</td></tr>'; }).join('') : '<tr><td colspan="6">No laboratory results in the period.</td></tr>') + '</table>';
  h += '<h2>3. Open items</h2><p>Open limit breaches: ' + st.breach + '. Open early warnings: ' + st.warn + '. Overdue actions: ' + st.overdue + '. Overdue samples: ' + st.schedOver + '. Open incidents: ' + st.incidents + '.</p>';
  h += '<h2>4. Licence conditions</h2><table><tr><th>Condition</th><th>Status</th></tr>' + o.licence.conditions.map(function (c) { return '<tr><td>' + esc(c) + '</td><td>Operator to confirm</td></tr>'; }).join('') + '</table>';
  h += '<p>Prepared by: ______________________ Signature: ______________________ Date: ______________</p></body></html>';
  return h;
}
R.zemareturn = function () {
  var h = '<h2 class="page">Monthly return export</h2><p class="lead">Builds the monthly monitoring return for a mine from the records: continuous monitoring summary, laboratory results of the last 35 days, open items and the licence conditions with a confirmation column. Download it as a web page to print or save as PDF, or as a table (CSV). The layout is a demonstration until ZEMA supplies its official return template.</p>';
  scopeOps().forEach(function (id) {
    var rows = returnRows(id);
    h += '<div class="card"><h3>' + esc(opName(id)) + '</h3><div class="bar no-print"><button class="btn" data-ret-html="' + id + '">Download return (web page)</button> <button class="btn alt" data-ret-csv="' + id + '">Download table (CSV)</button></div><table class="tbl"><thead><tr><th>Point</th><th>Parameter</th><th>Limit</th><th>Readings</th><th>Highest</th><th>Outside limit</th></tr></thead><tbody>' +
      rows.slice(0, 6).map(function (r) { return '<tr><td>' + esc(r.point) + '</td><td>' + esc(r.param) + '</td><td>' + esc(r.limit) + '</td><td>' + r.n + '</td><td>' + r.max.toFixed(2) + '</td><td>' + r.exceed + '</td></tr>'; }).join('') + '</tbody></table><p class="small muted">Preview of the first rows. The download holds every point and parameter.</p></div>';
  });
  return h;
};
/* ---- open data and sensor API ---- */
var PWA = { ev: null };
function sampleObs(opId) {
  var s = series[skey(opId, 'out', 'ec')]; if (!s) { return {}; }
  return { value: s.values.slice(-2).map(function (v, i) { return { '@iot.id': 1000 + i, phenomenonTime: new Date(now() - (1 - i) * 3000).toISOString().replace(/\.\d+Z$/, 'Z'), result: Math.round(v * 10) / 10, parameters: { state: 'ok' } }; }) };
}
function dataStandard() {
  return { name: 'ClearStream open data standard', version: '0.1', based_on: 'OGC SensorThings API, read only subset', objects: { Thing: 'A monitoring point (for example the final effluent outlet of a mine)', Datastream: 'One parameter at one point, with its unit', Observation: 'One reading with its time and result' }, id_format: 'mine.point.parameter, for example c.out.ec', points: POINTS.map(function (p) { return { id: p.id, code: p.code, name: p.name }; }), parameters: S.params.map(function (p) { return { id: p.id, label: p.label, unit: p.unit || '', kind: p.kind }; }), licence: 'CC BY 4.0 for data and documents, Apache 2.0 for code', access: 'Signed in users only in the pilot. Public release follows the data protection review.' };
}
R.opendata = function () {
  var id = scopeOps()[0], h = '<h2 class="page">Open data and sensor API</h2><p class="lead">Other tools can read ClearStream readings through a read only interface shaped like the OGC SensorThings API. It runs on the backend server, not in this browser demonstration. Access needs a sign in during the pilot, and public release follows the data protection review.</p>';
  h += '<div class="two"><div class="card"><h3>Endpoints</h3><table class="tbl"><thead><tr><th>Address</th><th>Returns</th></tr></thead><tbody><tr><td><code>/api/v1</code></td><td>Service description</td></tr><tr><td><code>/api/v1/Things</code></td><td>Monitoring points</td></tr><tr><td><code>/api/v1/Datastreams</code></td><td>Parameter streams with units</td></tr><tr><td><code>/api/v1/Datastreams/c.out.ec/Observations?top=100</code></td><td>Latest readings</td></tr></tbody></table><p class="small muted">Operators see their own mine and ZEMA sees all mines. Reading only: there is no way to write through this interface.</p></div>';
  h += '<div class="card"><h3>Sample response</h3><pre class="ussd">' + esc(JSON.stringify(sampleObs(id), null, 2)) + '</pre><div class="bar no-print"><button class="btn alt" id="od-std">Download data standard (JSON)</button></div></div></div>';
  h += '<div class="card"><h3>Data sources</h3><table class="tbl"><thead><tr><th>Source</th><th>Status</th><th>Note</th></tr></thead><tbody>' +
    '<tr><td>Handheld meter readings</td><td>' + pill('Working', 'ok') + '</td><td>Typed, pasted or uploaded on My readings</td></tr>' +
    '<tr><td>Laboratory results</td><td>' + pill('Working', 'ok') + '</td><td>Entered on Monitoring results</td></tr>' +
    '<tr><td>Rainfall from Open-Meteo</td><td>' + pill('Optional', 'warn') + '</td><td>Switch on the Climate risk screen</td></tr>' +
    '<tr><td>Cellular logger probes</td><td>' + pill('Funded stage', 'warn') + '</td><td>Posts to the backend with a device key</td></tr>' +
    '<tr><td>Satellite turbidity check</td><td>' + pill('Design only', 'warn') + '</td><td>Not connected</td></tr></tbody></table></div>';
  h += '<div class="two"><div class="card"><h3>Satellite turbidity check, design</h3><p>Between inspections, open Sentinel-2 images would give a turbidity index for the river upstream and downstream of each mine. A rise downstream that the upstream stretch does not show would be listed on the inspection priority screen for a site visit. Cloud cover limits how often an image is usable, so it supports the planning of visits and never replaces a measured result. Nothing is connected in this prototype.</p></div>';
  h += '<div class="card"><h3>Install on a phone</h3><p>Open this page in Chrome on a phone and choose Install app, or Add to Home screen. Field mode then opens like an app, and entries made without signal wait in the queue until the phone is back online.</p><div class="bar no-print"><button class="btn" id="pwa-install"' + (PWA.ev ? '' : ' disabled') + '>' + (PWA.ev ? 'Install app' : 'Install is offered by the browser on the https address') + '</button></div></div></div>';
  return h;
};
/* ---- public river page ---- */
function riverStatus(opId) {
  var st = opStats(opId), c = climateRule(opId);
  if (st.breach > 0) { return { cl: 'bad', t: 'Action needed', say: 'River water near ' + opById(opId).town + ' may be unsafe. Do not drink it or use it for crops or animals until ZEMA says it is safe.' }; }
  if (st.overdue > 0 || c.level !== 'clear') { return { cl: 'warn', t: 'Under watch', say: 'Heavy rain or late checks mean the river near ' + opById(opId).town + ' is being watched. Boil or treat water and wait for updates.' }; }
  return { cl: 'ok', t: 'Compliant', say: 'River water tests near ' + opById(opId).town + ' are within limits. Normal use can continue.' };
}
function publicHtml() {
  var h = '<div class="pubhead"><b>ClearStream river status</b> <span class="muted">Demonstration data. Status only, no raw readings are shown.</span></div><div class="pubgrid">';
  OPERATORS.forEach(function (o) { var s = riverStatus(o.id); h += '<div class="card pubcard ' + s.cl + '"><h3>' + esc(o.town) + ' ' + pill(s.t, s.cl) + '</h3><p>' + esc(s.say) + '</p><p class="small muted">' + esc(o.river) + '. Updated ' + esc(ftime(now())) + '.</p></div>'; });
  h += '</div><p class="small muted">Language: English. Bemba and Nyanja versions are still to be supplied. To raise a concern, contact ZEMA. Statuses follow ZEMA\'s licence limits and a person confirms every alert.</p>';
  return h;
}
R.publicpage = function () {
  return '<h2 class="page">Public river page</h2><p class="lead">The read only page communities would see. It shows a plain status for each mine area and never shows raw readings or operator detail. Open it on its own at the address ending #public. It is a design for the pilot, and ZEMA decides what is published.</p><div class="bar no-print"><a class="btn" href="#public" target="_blank" rel="noopener">Open the public page</a></div><div class="card">' + publicHtml() + '</div>';
};
function showPublic() {
  var d = document.getElementById('pubwrap'); if (!d) { d = document.createElement('div'); d.id = 'pubwrap'; document.body.appendChild(d); }
  d.innerHTML = '<div class="pubinner">' + publicHtml() + '<p><a href="#" id="pub-close">Sign in to ClearStream</a></p></div>';
}
function hidePublic() { var d = document.getElementById('pubwrap'); if (d) { d.remove(); } }
window.addEventListener('hashchange', function () { if (location.hash === '#public') { showPublic(); } else { hidePublic(); } });
var finishStartOrig = finishStart;
finishStart = function () { finishStartOrig(); if (location.hash === '#public') { showPublic(); } };
/* ---- installable app ---- */
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); PWA.ev = e; if (ui.tab === 'opendata') { render(); } });
try { if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) { navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ }); } } catch (e) { /* ignore */ }
/* ---- events ---- */
document.addEventListener('click', function (e) {
  var t = e.target, a;
  if (!t || !t.getAttribute) { return; }
  if (t.id === 'pr-csv') { download('clearstream-inspection-priority.csv', 'Rank,Mine,Score,Why,Visit\n' + priorityList().map(function (r, i) { return [i + 1, opName(r.op), r.score, r.why.join('; '), r.when].map(csvCell).join(','); }).join('\n'), 'text/csv'); return; }
  if ((a = t.getAttribute('data-ret-html'))) { download('monthly-return-' + a + '.html', returnHtml(a), 'text/html'); return; }
  if ((a = t.getAttribute('data-ret-csv'))) { download('monthly-return-' + a + '.csv', 'Point,Parameter,Unit,Limit,Readings,Lowest,Mean,Highest,Outside limit\n' + returnRows(a).map(function (r) { return [r.point, r.param, r.unit, r.limit, r.n, r.min.toFixed(2), r.mean.toFixed(2), r.max.toFixed(2), r.exceed].map(csvCell).join(','); }).join('\n'), 'text/csv'); return; }
  if (t.id === 'od-std') { download('clearstream-data-standard.json', JSON.stringify(dataStandard(), null, 2), 'application/json'); return; }
  if (t.id === 'pwa-install' && PWA.ev) { PWA.ev.prompt(); PWA.ev = null; return; }
  if (t.id === 'pub-close') { e.preventDefault(); history.replaceState(null, '', location.pathname + location.search); hidePublic(); }
});
document.addEventListener('change', function (e) {
  var t = e.target; if (!t) { return; }
  if (t.id === 'fb-rise' || t.id === 'fb-pump') { var v = parseFloat(t.value); if (!isNaN(v) && v >= 0) { if (t.id === 'fb-rise') { FB.rise = v; } else { FB.pump = v; } } render(); }
});
