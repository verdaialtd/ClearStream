/* ---------------- lively view: river strip, map, status rings, alert ticker, themes, tour, sustainability and SDGs ---------------- */
var SDGS = [
  { n: 6, col: '#26BDE2', name: 'Clean water and sanitation', tg: '6.3, 6.6', how: 'Continuous pH, conductivity and turbidity at effluent outlets, laboratory metal results against licence limits, and early warning before a breach reaches the river.' },
  { n: 3, col: '#4C9F38', name: 'Good health and well-being', tg: '3.9', how: 'Community pollution reports in local languages, alerts for water used for drinking and irrigation, and a public compliance status page.' },
  { n: 12, col: '#BF8B2E', name: 'Responsible consumption and production', tg: '12.4', how: 'Effluent limits, tailings dam freeboard, monthly and quarterly reports, notices and tracked corrective actions.' },
  { n: 13, col: '#3F7E44', name: 'Climate action', tg: '13.1', how: 'Rainfall linked alert rule, climate risk index and catchment resilience score that warn of spill and overflow risk during heavy rain, with a time stamped record for response and adaptation planning.' },
  { n: 15, col: '#56C02B', name: 'Life on land', tg: '15.1', how: 'Protection of river catchments and freshwater habitats through incident records, downstream checks and open results for researchers.' },
  { n: 9, col: '#FD6925', name: 'Industry, innovation and infrastructure', tg: '9.5', how: 'Locally trained AI, an open sensor interface and a sensor approval chain that local innovators and hubs can build on.' },
  { n: 4, col: '#C5192D', name: 'Quality education', tg: '4.4', how: 'Student placements, the Living Lab and training material. Tracked at project level, not measured inside this prototype.', project: true },
  { n: 17, col: '#19486A', name: 'Partnerships for the goals', tg: '17.6', how: 'Data and results shared between ZEMA, operators, universities, innovation hubs and European partners. Tracked at project level.', project: true }
];
function scopeOps() { return ui.role === 'operator' ? [ui.op] : OPERATORS.filter(function (o) { return !ui.focus || o.id === ui.focus; }).map(function (o) { return o.id; }); }
function ratioOf(p, v) {
  if (p.max !== null && p.min !== null) { return Math.abs(v - (p.min + p.max) / 2) / ((p.max - p.min) / 2); }
  if (p.max !== null) { return v / p.max; }
  if (p.min !== null && v) { return p.min / v; }
  return 0;
}
function stateOf(s, p, v) {
  if (s && s.state === 'breach') { return 'bad'; }
  if (s && s.state === 'warn') { return 'warn'; }
  var r = ratioOf(p, v); return r >= 1 ? 'bad' : r >= 0.85 ? 'warn' : 'ok';
}
function sparkSvg(vals) {
  var v = vals.slice(-30); if (v.length < 2) { return ''; }
  var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), sp = (hi - lo) || 1, pts = v.map(function (x, i) { return (i * 100 / (v.length - 1)).toFixed(1) + ',' + (22 - 20 * (x - lo) / sp).toFixed(1); }).join(' ');
  return '<svg class="spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
function ringHtml(opId, ptId, pm) {
  var s = series[skey(opId, ptId, pm)]; if (!s || !s.values.length) { return ''; }
  var p = param(pm), v = s.values[s.values.length - 1], on = liveFeed(opId, ptId, pm), st = stateOf(s, p, v), r = Math.min(ratioOf(p, v), 1.2), C = 2 * Math.PI * 34, fill = on ? Math.max(0.04, Math.min(r, 1)) * C : 0;
  return '<div class="ring ' + (on ? st : 'off') + '" data-ring="' + pm + '"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="34" class="trk"/><circle cx="42" cy="42" r="34" class="val" stroke-dasharray="' + fill.toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 42 42)"/></svg>' +
    '<div class="rv">' + (on ? esc(Number(v).toFixed(p.dec)) : '-') + '</div><div class="rl">' + esc(p.label) + '</div><div class="ru">' + esc(p.unit || 'within range') + '</div>' + (on ? sparkSvg(s.values) : '<div class="ru">No live sensor</div>') + '</div>';
}
function ringsFor(opId) {
  var h = '<div class="rings">';
  ['ph', 'ec', 'turb'].forEach(function (pm) { h += ringHtml(opId, 'out', pm); });
  h += ringHtml(opId, 'dam', 'free');
  return h + '</div>';
}
var _dash = R.dashboard;
R.dashboard = function () {
  var h = _dash(), op = opById(ui.op);
  return h.replace('<div class="grid">', '<div class="card mt"><h3>Status rings, ' + esc(op.name) + '</h3><p class="small muted">Each ring fills towards its licence limit. Green is well within, amber is near, red is at or past the limit.</p>' + ringsFor(op.id) + '</div><div class="grid mt">');
};

/* ---------------- map landing ---------------- */
function opStatus(id) { var st = opStats(id); return st.overdue || st.breach ? 'bad' : st.open || st.warn ? 'warn' : 'ok'; }
function mapBig() {
  var s = '<svg viewBox="0 0 800 520" class="map" role="img" aria-label="Map of monitored mines"><defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--tint)"/><stop offset="1" stop-color="var(--card)"/></linearGradient></defs><rect x="1" y="1" width="798" height="518" rx="10" fill="url(#mg)" stroke="var(--line)"/>';
  s += '<path class="riverline" d="M40 120 C180 90 240 190 360 200 C470 210 520 330 640 350 C720 362 760 420 790 470" fill="none" stroke="#26BDE2" stroke-width="7" stroke-linecap="round" opacity=".55"/>';
  s += '<path class="riverline flow" d="M40 120 C180 90 240 190 360 200 C470 210 520 330 640 350 C720 362 760 420 790 470" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-dasharray="10 18"/>';
  s += '<text x="28" y="104" class="mapnote">Kafue River catchment, schematic</text>';
  var halos = '';
  OPERATORS.forEach(function (o) {
    var st = opStatus(o.id), x = 70 + o.x * 660, y = 60 + o.y * 400, sel = ui.mapSel === o.id;
    halos += '<circle class="halo ' + st + '" cx="' + x + '" cy="' + y + '" r="16" pointer-events="none"/>';
    s += '<g class="mine ' + st + (sel ? ' sel' : '') + '" data-map-op="' + o.id + '" tabindex="0" role="button" aria-label="' + esc(o.name + ', ' + o.town) + '"><circle class="dot" cx="' + x + '" cy="' + y + '" r="11"/><text x="' + x + '" y="' + (y + 34) + '" text-anchor="middle" class="mname">' + esc(o.town) + '</text></g>';
  });
  s = s.replace('<text x="28" y="104"', '<g class="halos">' + halos + '</g><text x="28" y="104"');
  return s + '<text x="28" y="505" class="mapnote">Schematic, not to scale. Click a mine for its live rings.</text></svg>';
}
R.map = function () {
  var id = ui.mapSel || (OPERATORS[2] || OPERATORS[0]).id, o = opById(id), st = opStats(id);
  var h = '<h2 class="page">Map of monitored mines</h2><p class="lead">Colour shows status: green clear, amber action in progress, red attention needed. Pulsing means the mine has open items.</p>';
  h += '<div class="two"><div class="card">' + mapBig() + '</div><div class="card"><h3>' + esc(o.name) + ', ' + esc(o.town) + '</h3><p class="small muted">' + esc(o.company) + '. Licence ' + esc(o.licence.no) + '.</p>' +
    '<div class="kpis kpis2">' + kpi(score(id).toFixed(1) + '%', 'Readings within limits') + kpi(st.open, 'Open items', st.open > 0) + kpi(st.overdue, 'Overdue', st.overdue > 0) + '</div>' + ringsFor(id) +
    '<div class="bar no-print"><button class="btn" data-focus-op="' + id + '">Focus on this mine</button><button class="btn alt" data-open-tab="overview">Open overview</button></div></div></div>';
  return h;
};

/* ---------------- sustainability and SDGs ---------------- */
function sdgMetric(n, ops) {
  var items = S.items.filter(function (it) { return ops.indexOf(it.op) >= 0; }), closed = items.filter(function (it) { return it.status === 'Closed'; }).length;
  var sum = function (k) { var t = 0; ops.forEach(function (id) { t += opStats(id)[k]; }); return t; };
  var avg = 0; ops.forEach(function (id) { avg += score(id); }); avg = ops.length ? avg / ops.length : 100;
  var cmp = S.complaints.filter(function (c) { return !c.op || ops.indexOf(c.op) >= 0; }), res = cmp.filter(function (c) { return c.status === 'Resolved'; }).length;
  var dev = S.devices.filter(function (d) { return ops.indexOf(d.op) >= 0; }), live = dev.filter(function (d) { return d.status === 'Live'; }).length;
  switch (n) {
    case 6: return [avg.toFixed(1) + '%', 'Live readings within licence limits'];
    case 3: return [cmp.length, 'Community concerns received, ' + res + ' resolved'];
    case 12: return [items.length ? Math.round(100 * closed / items.length) + '%' : '100%', 'Of tracked items closed'];
    case 13: return [sum('warn'), 'Open early warnings'];
    case 15: return [sum('incidents'), 'Open incidents on the catchment'];
    case 9: return [live + ' of ' + dev.length, 'Approved sensors sending live data'];
    default: return ['Project', 'Tracked in the project plan'];
  }
}
R.sdg = function () {
  var ops = scopeOps(), h = '<h2 class="page">Environmental sustainability and the SDGs</h2><p class="lead">ClearStream protects river water used by communities, farms and wildlife by catching pollution early and keeping a clear record. The cards show which Sustainable Development Goals the data supports. Figures come from the demonstration data on this screen.</p>';
  h += '<div class="card"><h3>Sustainability snapshot</h3><div class="snap">';
  ops.forEach(function (id) { var o = opById(id), st = opStatus(id); h += '<div class="snapcell ' + st + '"><b>' + esc(o.name) + '</b><span>' + score(id).toFixed(1) + '% within limits</span></div>'; });
  h += '</div></div><div class="sdggrid">';
  SDGS.forEach(function (g) {
    var m = sdgMetric(g.n, ops);
    h += '<div class="sdgcard" data-sdg="' + g.n + '"><div class="sdgtile" style="background:' + g.col + '"><span>' + g.n + '</span></div><div class="sdgbody"><h3>SDG ' + g.n + ', ' + esc(g.name) + '</h3><div class="small muted">Targets ' + esc(g.tg) + '</div><p>' + esc(g.how) + '</p><div class="sdgm"><b>' + esc(m[0]) + '</b> <span class="muted small">' + esc(m[1]) + '</span></div></div></div>';
  });
  return h + '</div><p class="small muted mt">Goal names follow the United Nations Sustainable Development Goals. The mapping shows which goals ClearStream data supports and is not a certified SDG assessment.</p>';
};

/* ---------------- river strip and alert ticker ---------------- */
function riverOp() { if (ui.role === 'operator') { return ui.op; } if (ui.focus) { return ui.focus; } return OPERATORS[Math.floor(now() / 8000) % OPERATORS.length].id; }
function tickerText() {
  var ops = scopeOps(), list = S.items.filter(function (it) { return it.status !== 'Closed' && ops.indexOf(it.op) >= 0; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 8);
  var cl = typeof climateTicker === 'function' ? climateTicker() : [];
  if (!list.length && !cl.length) { return 'No open alerts. All monitored mines are clear.'; }
  return cl.concat(list.map(function (it) { return opName(it.op) + ': ' + (it.level || 'Item') + ', ' + String(it.text || '').slice(0, 80); })).join('     |     ');
}
function riverUpdate() {
  var el = $('river'), acct = currentAccount();
  if (!el) { return; }
  if (!acct || ui.role === 'community') { el.style.display = 'none'; return; }
  el.style.display = '';
  var id = riverOp(), o = opById(id), chips = '';
  ['ph', 'ec', 'turb'].forEach(function (pm) {
    var s = series[skey(id, 'out', pm)]; if (!s || !s.values.length) { return; }
    var p = param(pm), v = s.values[s.values.length - 1], on = liveFeed(id, 'out', pm);
    chips += '<span class="rchip ' + (on ? stateOf(s, p, v) : 'off') + '"><i></i>' + esc(p.label) + ' ' + (on ? esc(fmtVal(p, v)) : 'no data') + '</span>';
  });
  var tt = tickerText(), sig = id + '|' + chips + '|' + tt;
  if (el.getAttribute('data-sig') === sig) { return; }
  el.setAttribute('data-sig', sig);
  var tk = el.getAttribute('data-tt') === tt ? null : tt;
  var head = '<div class="rtop"><svg class="rwave" viewBox="0 0 120 24" aria-hidden="true"><path d="M0 12 q15 -12 30 0 t30 0 t30 0 t30 0 t30 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M0 18 q15 -12 30 0 t30 0 t30 0 t30 0 t30 0" fill="none" stroke="#c9a227" stroke-width="2.4" stroke-linecap="round"/></svg><span class="rname">Live river strip, ' + esc(o.name) + ' outlet</span>' + chips + '</div>';
  var existing = el.querySelector('.rtick');
  if (existing && !tk) { el.querySelector('.rtop').outerHTML = head; return; }
  el.setAttribute('data-tt', tt);
  el.innerHTML = head + '<div class="rtick" aria-live="off"><span class="rlab">Alerts</span><div class="rmask"><div class="rtrack"><span>' + esc(tt) + '</span><span aria-hidden="true">' + esc(tt) + '</span></div></div></div>';
}
setInterval(riverUpdate, 1000);

/* ---------------- day and night view ---------------- */
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  var b = $('theme-btn'); if (b) { b.textContent = t === 'dark' ? 'Day view' : 'Night view'; }
  try { localStorage.setItem('clearstream-theme', t); } catch (e) { /* storage not available */ }
  if (ui.tab === 'dashboard' && currentAccount()) { drawChart(); }
}
(function () { var t = 'light'; try { t = localStorage.getItem('clearstream-theme') === 'dark' ? 'dark' : 'light'; } catch (e) { /* ignore */ } applyTheme(t); })();

/* ---------------- guided tour ---------------- */
var TOUR = [
  ['#river', 'Live river strip', 'Shows the latest pH, conductivity and turbidity at the outlet, coloured by status, with a scrolling feed of open alerts below.'],
  ['#tabs', 'Tabs', 'Each tab is a part of the compliance cycle. Inspectors start on the Map, operators on the Live dashboard. Sustainability and SDGs shows the goals this data supports.'],
  ['#main', 'Main screen', 'Status rings fill towards each licence limit. Click a row or a mine on the map to see its trend and open items.'],
  ['#theme-btn', 'Day and night view', 'Switch to the dark view for control rooms and field use at night.'],
  ['#signout-btn', 'Sign out', 'Sessions end after 30 minutes without activity. Use Data and export to save a copy of the records.']
];
function tourClose() { var c = $('tour-card'); if (c) { c.parentNode.removeChild(c); } var h = document.querySelector('.tour-hi'); if (h) { h.classList.remove('tour-hi'); } }
function tourStep(i) {
  tourClose();
  if (i < 0 || i >= TOUR.length) { return; }
  var st = TOUR[i], t = document.querySelector(st[0]);
  if (t && t.offsetParent !== null) { t.classList.add('tour-hi'); try { t.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
  var c = document.createElement('div'); c.id = 'tour-card'; c.className = 'tour-card'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Guided tour');
  c.innerHTML = '<div class="small muted">Step ' + (i + 1) + ' of ' + TOUR.length + '</div><h3>' + esc(st[1]) + '</h3><p>' + esc(st[2]) + '</p><div class="bar"><button class="btn alt small" data-tour="close">Close</button><button class="btn alt small" data-tour="' + (i - 1) + '"' + (i === 0 ? ' disabled' : '') + '>Back</button><button class="btn small" data-tour="' + (i + 1) + '">' + (i === TOUR.length - 1 ? 'Finish' : 'Next') + '</button></div>';
  document.body.appendChild(c);
}
document.addEventListener('click', function (e) {
  var t = e.target; if (!t || !t.closest) { return; }
  var b;
  if ((b = t.closest('#theme-btn'))) { applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); return; }
  if ((b = t.closest('#tour-btn'))) { tourStep(0); return; }
  if ((b = t.closest('[data-tour]'))) { var v = b.getAttribute('data-tour'); if (v === 'close') { tourClose(); } else { tourStep(parseInt(v, 10)); } return; }
  if ((b = t.closest('[data-map-op]'))) { ui.mapSel = b.getAttribute('data-map-op'); render(); return; }
  if ((b = t.closest('[data-focus-op]'))) { ui.focus = b.getAttribute('data-focus-op'); $('focus').value = ui.focus; ui.tab = 'overview'; render(); return; }
  if ((b = t.closest('[data-open-tab]'))) { ui.tab = b.getAttribute('data-open-tab'); render(); window.scrollTo(0, 0); return; }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { tourClose(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('data-map-op')) { e.preventDefault(); ui.mapSel = e.target.getAttribute('data-map-op'); render(); }
});
