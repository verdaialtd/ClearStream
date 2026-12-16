/* ---------------- impact dashboard, community alert design, model card and evidence pack ---------------- */
function median(a) { if (!a.length) { return null; } var s = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function hoursText(ms) { if (ms === null) { return 'None yet'; } var h = ms / 3600000; return h < 48 ? h.toFixed(1) + ' hours' : (h / 24).toFixed(1) + ' days'; }
function impactNumbers(ops) {
  var items = S.items.filter(function (it) { return ops.indexOf(it.op) >= 0; }), closed = items.filter(function (it) { return it.closedAt; });
  var resp = closed.map(function (it) { return it.closedAt - it.t; }), ack = items.filter(function (it) { return it.ackAt; }).map(function (it) { return it.ackAt - it.t; });
  var warn = items.filter(function (it) { return it.level === 'Early warning'; }).length, breach = items.filter(function (it) { return it.level === 'Limit breach'; }).length;
  var cmp = S.complaints.filter(function (c) { return !c.op || ops.indexOf(c.op) >= 0; }), rd = rdStore().filter(function (r) { return ops.indexOf(r.op) >= 0; });
  var pts = 0, live = 0; ops.forEach(function (id) { POINTS.forEach(function (pt) { pt.live.forEach(function (pm) { pts++; if (liveFeed(id, pt.id, pm)) { live++; } }); }); });
  var nres = S.results.filter(function (r) { return ops.indexOf(r.op) >= 0; }).length, sc = 0; ops.forEach(function (id) { sc += score(id); });
  var catch_ = Object.keys(catchmentsOf(ops)).length, res = 0, climateAlerts = 0; ops.forEach(function (id) { res += resilienceOf(id); if (climateRule(id).level === 'alert') { climateAlerts++; } });
  return { mines: ops.length, catchments: catch_, points: pts, live: live, results: nres, readings: rd.length, items: items.length, warn: warn, breach: breach, warnShare: items.length ? Math.round(100 * warn / (warn + breach || 1)) : 0, resp: median(resp), ack: median(ack), complaints: cmp.length, resolved: cmp.filter(function (c) { return c.status === 'Resolved'; }).length, within: ops.length ? sc / ops.length : 100, resilience: ops.length ? Math.round(res / ops.length) : 0, climateAlerts: climateAlerts };
}
function bars(rows, max) {
  return '<div class="bars">' + rows.map(function (r) { var w = max ? Math.round(100 * r[1] / max) : 0; return '<div class="barrow"><span class="barlab">' + esc(r[0]) + '</span><span class="bartrack"><span class="barfill" style="width:' + w + '%;background:' + (r[2] || '#1a7f9c') + '"></span></span><span class="barnum">' + esc(r[3] !== undefined ? r[3] : r[1]) + '</span></div>'; }).join('') + '</div>';
}
R.impact = function () {
  var ops = scopeOps(), n = impactNumbers(ops), h = '<h2 class="page">Impact dashboard</h2><p class="lead">What ClearStream is doing, counted from the records and readings in this browser. Demonstration records are included until real readings are entered, so read each figure as an example of what the platform measures.</p>';
  h += '<div class="kpis">' + kpi(n.mines, 'Mines monitored') + kpi(n.catchments, 'River catchments') + kpi(n.live + ' of ' + n.points, 'Live sensor feeds') + kpi(n.within.toFixed(1) + '%', 'Readings within limits') + kpi(n.resilience, 'Resilience score') + '</div>';
  h += '<div class="two"><div class="card"><h3>Warning before breach</h3>' + bars([['Early warnings', n.warn, '#b26a00'], ['Limit breaches', n.breach, '#c62828']], Math.max(n.warn, n.breach, 1)) + '<p class="small muted">Early warnings are raised while a reading is still inside its limit. A higher share of warnings than breaches means problems are caught earlier.</p></div>';
  h += '<div class="card"><h3>Response times</h3><div class="kpis kpis2">' + kpi(hoursText(n.ack), 'Median time to acknowledge') + kpi(hoursText(n.resp), 'Median time to close') + '</div><p class="small muted">Measured from the time an alert is raised, using the acknowledgement and closing times recorded on each item.</p></div></div>';
  h += '<div class="two"><div class="card"><h3>Evidence collected</h3>' + bars([['Laboratory results', n.results, '#7b3fa0'], ['Entered or imported readings', n.readings, '#1a7f9c'], ['Items tracked', n.items, '#4C9F38']], Math.max(n.results, n.readings, n.items, 1)) + '</div>';
  h += '<div class="card"><h3>Communities and climate</h3><div class="kpis kpis2">' + kpi(n.complaints, 'Community concerns, ' + n.resolved + ' resolved') + kpi(n.climateAlerts, 'Open climate alerts', n.climateAlerts > 0) + '</div><p class="small muted">Climate alerts come from the rainfall linked alert rule. Rainfall source: ' + esc(rainSource(ops[0])) + '.</p></div></div>';
  h += '<div class="card"><h3>Goals this supports</h3><div class="sdg-chips">' + SDGS.filter(function (g) { return !g.project; }).map(function (g) { return '<span style="background:' + g.col + ';color:#fff">SDG ' + g.n + '</span>'; }).join('') + '</div><p class="small muted">Counts support reporting toward these goals and are not a certified SDG assessment.</p></div>';
  return h;
};
/* community alert design */
var ALERT_TEXT = {
  watch: 'ClearStream WATCH: heavy rain is expected near {mine}. River water may change. Boil or treat water and wait for updates.',
  alert: 'ClearStream ALERT: river water near {mine} may be unsafe. Do not drink or use it for crops or animals until ZEMA says it is safe.',
  clear: 'ClearStream CLEAR: river water tests near {mine} are within limits. Normal use can continue.'
};
R.alerts = function () {
  var ops = scopeOps(), h = '<h2 class="page">Community alerts, design</h2><div class="note"><b>Design only.</b> This screen shows what communities would receive. No message is sent from this prototype. Sending by SMS, USSD or radio, and the translations, are tasks for the funded stage with the university and innovation hubs.</div>';
  h += '<p class="lead">Alerts reach people who use river water by short message, by a menu on any phone (USSD), and by community radio and health workers. Each message states what to do and who decides when it is safe.</p>';
  h += '<div class="card"><h3>Message preview for each mine</h3><table><tr><th>Mine</th><th>Level now</th><th>English message</th><th>Characters</th></tr>';
  ops.forEach(function (id) {
    var c = climateRule(id), st = opStatus(id), lv = c.level === 'alert' || st === 'bad' ? 'alert' : (c.level === 'watch' || st === 'warn' ? 'watch' : 'clear'), msg = ALERT_TEXT[lv].replace('{mine}', opById(id).town);
    h += '<tr><td>' + esc(opName(id)) + '</td><td>' + (lv === 'alert' ? pill('Alert', 'bad') : lv === 'watch' ? pill('Watch', 'warn') : pill('Clear', 'ok')) + '</td><td>' + esc(msg) + '</td><td>' + msg.length + (msg.length > 160 ? ' (two messages)' : ' of 160') + '</td></tr>';
  });
  h += '</table></div><div class="two"><div class="card"><h3>USSD menu (draft)</h3><pre class="ussd">*123# ClearStream\n1 River water status near me\n2 Report a pollution concern\n3 Alerts in my language\n   1 English\n   2 Bemba\n   3 Nyanja\n0 Exit</pre><p class="small muted">The short code is a placeholder. A real code needs a mobile operator agreement.</p></div>';
  h += '<div class="card"><h3>Languages</h3><table><tr><th>Language</th><th>Status</th></tr><tr><td>English</td><td>' + pill('Drafted above', 'ok') + '</td></tr><tr><td>Bemba</td><td>' + pill('Translation to be supplied', 'warn') + '</td></tr><tr><td>Nyanja</td><td>' + pill('Translation to be supplied', 'warn') + '</td></tr></table><p class="small muted">Translations will be written and tested with community members through the Living Lab hubs, and checked by native speakers, before any message is sent.</p></div></div>';
  return h;
};
/* model card and evidence pack */
function modelCardRows() {
  return [
    ['Surrogate estimates', 'Estimates copper, manganese and sulphate from conductivity, pH and turbidity', 'Fixed demonstration coefficients, not trained on Zambian data', 'To be trained and tested on paired probe and laboratory data from the pilot station'],
    ['Trend forecast', 'Looks ahead a few minutes from the last 20 readings to warn before a limit is crossed', 'Straight line trend on simulated readings', 'To be tested against real series and its false alarm rate reported'],
    ['Sensor fault checks', 'Flags a stuck probe, an isolated spike and drift against a field or laboratory value', 'Rule based checks', 'To be tuned on real probe faults'],
    ['Rainfall linked alert rule', 'Raises a climate alert when heavy rain meets low dam freeboard or an open warning', 'Rule with stated thresholds, demonstration or live rainfall', 'To be checked against past storm events with ZEMA'],
    ['Baseline check', 'Flags readings more than three spreads from an early baseline', 'Plain statistics on the readings you enter', 'Replaced by a learned baseline on the paired series']
  ];
}
function evidenceHtml(ops) {
  var n = impactNumbers(ops), op = ui.rd && ops.indexOf(ui.rd.op) >= 0 ? ui.rd.op : ops[0], rows = rdStore().filter(function (r) { return r.op === op; }), t = '<h1>ClearStream evidence pack</h1><p>Generated ' + esc(ftime(now())) + ' for ' + esc(ops.map(opName).join(', ')) + '. Readings below are those stored in this browser. Demonstration records are labelled.</p>';
  t += '<h2>Platform figures</h2><ul><li>Mines: ' + n.mines + ', catchments: ' + n.catchments + '</li><li>Readings within limits: ' + n.within.toFixed(1) + '%</li><li>Early warnings: ' + n.warn + ', limit breaches: ' + n.breach + '</li><li>Median time to close: ' + esc(hoursText(n.resp)) + '</li><li>Entered or imported readings: ' + n.readings + '</li><li>Resilience score: ' + n.resilience + ' of 100</li></ul>';
  t += '<h2>Model card</h2><table border="1" cellpadding="4"><tr><th>Model</th><th>What it does</th><th>How it works now</th><th>Needed for TRL 7</th></tr>' + modelCardRows().map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
  t += '<h2>Readings and field against laboratory</h2>';
  var any = false; ['ph', 'ec', 'turb'].forEach(function (pm) { var ps = rdPairStats(rdPairs(op, pm), pm), p = param(pm); if (ps) { any = true; t += '<p>' + esc(p.label) + ': ' + ps.n + ' pairs, average difference ' + ps.bias.toFixed(p.dec + 1) + ', average absolute error ' + ps.mae.toFixed(p.dec + 1) + ', within tolerance ' + ps.within + '%.</p>'; } });
  if (!any) { t += '<p>' + rows.length + ' readings stored, no field and laboratory pairs yet.</p>'; }
  t += '<h2>Limits and WHO benchmark</h2><table border="1" cellpadding="4"><tr><th>Parameter</th><th>Limit</th><th>WHO guideline value</th></tr>' + S.params.map(function (p) { var w = WHO[p.id]; return '<tr><td>' + esc(p.label) + '</td><td>' + esc(limitText(p)) + '</td><td>' + (w ? esc(w.v + ', ' + w.note) : 'No WHO health based value') + '</td></tr>'; }).join('') + '</table><p>' + esc(WHO_SRC) + '</p>';
  t += '<h2>Sustainable Development Goals</h2><p>Supports reporting toward SDG 6, 3, 12, 13, 15 and 9. This is not a certified assessment.</p><p>Software licence Apache 2.0, data and documents CC BY 4.0. Copyright holder Verdaia Consulting Ltd.</p>';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>ClearStream evidence pack</title><style>body{font-family:Arial,sans-serif;max-width:860px;margin:24px auto;line-height:1.4}table{border-collapse:collapse;width:100%}td,th{vertical-align:top;font-size:13px}</style></head><body>' + t + '</body></html>';
}
R.modelcard = function () {
  var h = '<h2 class="page">Model card and evidence pack</h2><p class="lead">What each AI or rule based component does, what it was built on and what is still needed. ClearStream outputs are indicative and never replace a ZEMA decision. A person always reviews an alert before any action.</p>';
  h += '<div class="card"><table><tr><th>Component</th><th>What it does</th><th>How it works now</th><th>Needed next</th></tr>' + modelCardRows().map(function (r) { return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td></tr>'; }).join('') + '</table></div>';
  h += '<div class="card mt"><h3>Intended use and limits</h3><ul><li>Intended use: early warning and record keeping for mining effluent and tailings at licensed sites, used by operators and ZEMA inspectors.</li><li>Not for: legal compliance decisions, drinking water safety certification or automatic enforcement.</li><li>Data: readings you enter or import stay in this browser. Real data must not include personal details.</li><li>Known limits: components marked demonstration use fixed settings and have not been validated on Zambian data.</li></ul></div>';
  h += '<div class="card mt"><h3>Evidence pack</h3><p class="small muted">Downloads one page with the figures on the impact dashboard, this model card, field against laboratory results and the WHO benchmark. Open it in a browser and print to PDF.</p><div class="bar no-print"><button class="btn" type="button" data-evidence="1">Download evidence pack</button></div></div>';
  return h;
};
document.addEventListener('click', function (e) { var b = e.target && e.target.closest ? e.target.closest('[data-evidence]') : null; if (b) { download('clearstream-evidence-pack.html', evidenceHtml(scopeOps()), 'text/html'); } });
