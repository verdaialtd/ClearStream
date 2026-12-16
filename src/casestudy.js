/* ---------------- published cases, spill replay, compliance gap scorecard and action queue ----------------
   The incident dates and the summary statistics in PUB are published figures with the source named beside them.
   The hourly replay series is a dummy reconstruction and is labelled as such. Nothing here sends a message. */
var PUB = {
  source: 'ZEMA, Environmental and Social Incident Impact Assessment and Health Risk Assessment, Sino Metals Leach Zambia tailings dam failure of 18 February 2025 (Table 4, surface water, mg per litre; mean with maximum)',
  limitNote: 'ZS 1182 limits as quoted in the same report',
  rows: [
    { site: 'Mwambashi River', n: 110, co: [0.010, 0.247], cu: [0.01, 0.51], zn: [0.042, 1.983] },
    { site: 'Chambishi Stream', n: 105, co: [2.475, 53.59], cu: [3.74, 79.95], zn: [0.172, 3.886] },
    { site: 'Other streams', n: 82, co: [0.446, 1.823], cu: [0.05, 0.23], zn: [0.010, 0.045] },
    { site: 'Kafue River', n: 235, co: [0.027, 0.906], cu: [0.00, 0.05], zn: [0.005, 0.064] }
  ],
  lim: { co: 0.10, cu: 1.5, zn: 0.02 }
};
var RP = { phDrop: 1.0, phDropHours: 3, phLimit: 6.0, ecJump: 2.0, step: 1 }; /* demonstration rules for the replay, not ZEMA limits */
function replaySeries() {
  /* dummy hourly pH and conductivity at a monitoring point downstream of the dam, hour 0 = time of the dam failure (time of day not published) */
  var out = [], h, ph, ec;
  for (h = -6; h <= 30; h++) {
    if (h < 2) { ph = 7.3 + 0.05 * Math.sin(h); ec = 420 + 8 * Math.cos(h); }
    else if (h < 8) { ph = 7.3 - (h - 1) * 0.6; ec = 420 + (h - 1) * 380; }
    else if (h < 20) { ph = 3.7 + (h - 8) * 0.12; ec = 2700 - (h - 8) * 60; }
    else { ph = 5.1 + (h - 20) * 0.18; ec = 1980 - (h - 20) * 90; }
    out.push({ h: h, ph: Math.round(ph * 100) / 100, ec: Math.round(ec) });
  }
  return out;
}
function replayFlags(s) {
  var warn = null, breach = null, i, j, k;
  for (i = 0; i < s.length; i++) {
    k = Math.max(0, i - RP.phDropHours);
    if (warn === null && (s[k].ph - s[i].ph >= RP.phDrop || s[i].ec >= s[k].ec * RP.ecJump)) { warn = s[i].h; }
    if (breach === null && s[i].ph < RP.phLimit) { breach = s[i].h; }
  }
  return { warn: warn, breach: breach };
}
function replayChart(s, f) {
  var W = 520, H = 190, lo = 3, hi = 8, i;
  function X(h) { return 40 + (h + 6) * (W - 60) / 36; } function Y(v) { return 14 + (hi - v) / (hi - lo) * (H - 44); }
  var pts = s.map(function (r) { return X(r.h).toFixed(1) + ',' + Y(r.ph).toFixed(1); }).join(' ');
  var g = '<svg class="rdchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Replay of pH after the dam failure">';
  for (i = 3; i <= 8; i++) { g += '<line x1="40" x2="' + (W - 20) + '" y1="' + Y(i).toFixed(1) + '" y2="' + Y(i).toFixed(1) + '" stroke="#e1e6ea"/><text x="10" y="' + (Y(i) + 4).toFixed(1) + '" font-size="10" fill="#5b6770">' + i + '</text>'; }
  g += '<line x1="40" x2="' + (W - 20) + '" y1="' + Y(RP.phLimit).toFixed(1) + '" y2="' + Y(RP.phLimit).toFixed(1) + '" stroke="#b3261e" stroke-dasharray="5 4"/>';
  g += '<polyline fill="none" stroke="#1a6fb5" stroke-width="2" points="' + pts + '"/>';
  g += '<line x1="' + X(0).toFixed(1) + '" x2="' + X(0).toFixed(1) + '" y1="14" y2="' + (H - 30) + '" stroke="#5b6770"/><text x="' + (X(0) - 4).toFixed(1) + '" y="24" text-anchor="end" font-size="10" fill="#5b6770">Dam failure</text>';
  if (f.warn !== null) { g += '<line x1="' + X(f.warn).toFixed(1) + '" x2="' + X(f.warn).toFixed(1) + '" y1="14" y2="' + (H - 30) + '" stroke="#b7791f"/><text x="' + (X(f.warn) + 4).toFixed(1) + '" y="40" font-size="10" fill="#b7791f">Early warning</text>'; }
  if (f.breach !== null) { g += '<line x1="' + X(f.breach).toFixed(1) + '" x2="' + X(f.breach).toFixed(1) + '" y1="14" y2="' + (H - 30) + '" stroke="#b3261e"/><text x="' + (X(f.breach) + 4).toFixed(1) + '" y="56" font-size="10" fill="#b3261e">Limit breach</text>'; }
  g += '<line x1="' + X(24).toFixed(1) + '" x2="' + X(24).toFixed(1) + '" y1="14" y2="' + (H - 30) + '" stroke="#2f7d4f"/><text x="' + (X(24) - 118).toFixed(1) + '" y="24" font-size="10" fill="#2f7d4f">ZEMA inspection (next day)</text>';
  g += '<text x="40" y="' + (H - 8) + '" font-size="10" fill="#5b6770">6 hours before</text><text x="' + (W - 100) + '" y="' + (H - 8) + '" font-size="10" fill="#5b6770">30 hours after</text></svg>';
  return g;
}
function ratioCell(v, lim) { var r = lim ? v / lim : 0; return v.toFixed(3) + ' ' + pill(r >= 1 ? Math.round(r) + 'x limit' : 'within', r >= 1 ? 'bad' : 'ok'); }
R.replay = function () {
  var s = replaySeries(), f = replayFlags(s), h = '<h2 class="page">Spill replay and published values</h2>';
  h += '<div class="note"><b>Real event, dummy readings.</b> The dates and the table of values are published. The hourly readings in the replay are a dummy reconstruction, because no hourly record of the spill has been published.</div>';
  h += '<div class="card"><h3>1 What was published</h3><p>On 18 February 2025 a tailings dam at the Sino Metals Leach Zambia plant in Chambishi failed and released acidic leach residue into the Chambishi Stream, the Mwambashi River and then the Kafue River. A government statement says ZEMA made a physical inspection on 19 February. ZEMA later commissioned an incident impact assessment, the source of Table 1.</p></div>';
  h += '<div class="card"><h3>Table 1. Published surface water values after the spill</h3><div class="bar no-print"><button class="btn alt" id="pub-csv">Download batch (CSV)</button></div><table class="tbl"><thead><tr><th>Site</th><th>Samples</th><th>Cobalt mean</th><th>Cobalt maximum</th><th>Copper mean</th><th>Copper maximum</th><th>Zinc mean</th><th>Zinc maximum</th></tr></thead><tbody>';
  PUB.rows.forEach(function (r) { h += '<tr><td>' + esc(r.site) + '</td><td>' + r.n + '</td><td>' + ratioCell(r.co[0], PUB.lim.co) + '</td><td>' + ratioCell(r.co[1], PUB.lim.co) + '</td><td>' + ratioCell(r.cu[0], PUB.lim.cu) + '</td><td>' + ratioCell(r.cu[1], PUB.lim.cu) + '</td><td>' + ratioCell(r.zn[0], PUB.lim.zn) + '</td><td>' + ratioCell(r.zn[1], PUB.lim.zn) + '</td></tr>'; });
  h += '</tbody></table><p class="small muted mt">Limits in mg per litre: cobalt ' + PUB.lim.co + ', copper ' + PUB.lim.cu + ', zinc ' + PUB.lim.zn + '. Source: ' + esc(PUB.source) + '. The report gives no sampling dates for these figures, so they are summary values and not a time series.</p></div>';
  h += '<div class="card"><h3>2 Replay with ClearStream rules</h3><div class="kpis">' + kpi(f.warn !== null ? 'Hour ' + f.warn : 'None', 'Early warning raised') + kpi(f.breach !== null ? 'Hour ' + f.breach : 'None', 'Limit breach raised') + kpi(f.warn !== null ? (24 - f.warn) + ' h' : 'n/a', 'Earlier than the next day inspection') + '</div>' + replayChart(s, f) +
    '<p class="small">Figure 1. Dummy pH readings at a point downstream of the dam. The early warning rule fires when pH falls by ' + RP.phDrop + ' unit within ' + RP.phDropHours + ' hours or conductivity doubles in the same window. The breach rule fires when pH is below ' + RP.phLimit + '. Both are demonstration rules, not ZEMA limits.</p>' +
    '<p>With a continuous probe at the downstream point, the early warning rule would reach the duty officer within the first hour of the pH fall. Under the periodic sampling pattern, the first confirmed check in this case is the physical inspection about a day later.</p></div>';
  return h;
};
R.gaps = function () {
  var ops = scopeOps(), rows = ackRows(), h = '<h2 class="page">Compliance gaps and action queue</h2><p class="lead">Shows where records are late or missing for each mine and turns open alerts into a ranked queue with an owner and an escalation level. Demonstration records.</p>';
  h += '<div class="card"><h3>Table 1. Compliance gap scorecard</h3><table class="tbl"><thead><tr><th>Mine</th><th>Open limit breaches</th><th>Overdue actions</th><th>Overdue samples</th><th>Alerts past target</th><th>Days since inspection</th><th>Gap status</th></tr></thead><tbody>';
  ops.forEach(function (id) {
    var st = opStats(id), p = priorityOf(id), pa = rows.filter(function (r) { return r.it.op === id && r.st === 'Overdue'; }).length, gaps = (st.breach ? 1 : 0) + (st.overdue ? 1 : 0) + (st.schedOver ? 1 : 0) + (pa ? 1 : 0), cl = gaps >= 3 ? 'bad' : gaps >= 1 ? 'warn' : 'ok';
    h += '<tr><td>' + esc(opName(id)) + '</td><td>' + st.breach + '</td><td>' + st.overdue + '</td><td>' + st.schedOver + '</td><td>' + pa + '</td><td>' + (p.since === null ? 'None recorded' : p.since) + '</td><td>' + pill(gaps + ' of 4 gaps', cl) + '</td></tr>';
  });
  h += '</tbody></table></div><div class="card"><h3>Table 2. Flag for action queue</h3><table class="tbl"><thead><tr><th>Priority</th><th>Mine</th><th>Alert</th><th>Level</th><th>Waiting</th><th>Owner now</th><th>Next step</th></tr></thead><tbody>';
  if (!rows.length) { h += '<tr><td colspan="7">No open alerts waiting.</td></tr>'; }
  rows.slice(0, 12).forEach(function (r, i) { h += '<tr><td>' + (i + 1) + '</td><td>' + esc(opName(r.it.op)) + '</td><td>' + esc(r.it.text || r.it.id) + '</td><td>' + esc(r.it.level || '') + '</td><td>' + hmText(r.age) + '</td><td>' + esc(r.to) + '</td><td>' + (r.st === 'Overdue' ? 'Acknowledge now or escalate' : 'Acknowledge within ' + hmText(r.tgt - r.age)) + '</td></tr>'; });
  return h + '</tbody></table><p class="small muted mt">Ranked by how far each alert is past its acknowledgement target. Nothing is sent from this screen.</p></div>';
};
document.addEventListener('click', function (e) {
  var t = e.target; if (t && t.id === 'pub-csv') {
    download('clearstream-published-zema-batch.csv', 'site,samples,parameter,mean_mg_per_l,max_mg_per_l,limit_mg_per_l,source\n' + PUB.rows.map(function (r) { return ['co', 'cu', 'zn'].map(function (k) { return [r.site, r.n, { co: 'Cobalt', cu: 'Copper', zn: 'Zinc' }[k], r[k][0], r[k][1], PUB.lim[k], 'ZEMA incident impact assessment Table 4'].map(csvCell).join(','); }).join('\n'); }).join('\n'), 'text/csv');
  }
});
