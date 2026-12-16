/* ---------------- import, enter and analyse real readings; WHO guideline benchmark ----------------
   Readings are kept in this browser only (S.readings) until the backend is connected.
   Do not enter personal data. Outputs are indicative and never create compliance actions on their own. */
var WHO = {
  as: { v: 0.01, note: 'provisional guideline value' },
  cd: { v: 0.003, note: 'health based' },
  pb: { v: 0.01, note: 'health based' },
  cu: { v: 2, note: 'health based' },
  mn: { v: 0.08, note: 'health based, 2022 update' }
};
var WHO_SRC = 'World Health Organization, Guidelines for drinking-water quality, fourth edition incorporating the first and second addenda (2022). WHO sets no health based value for pH, conductivity, turbidity, iron, zinc, sulphate or cobalt. Check each value against the current edition before relying on it.';
var RD_ALIAS = { date: 'date', time: 'date', datetime: 'date', sampled: 'date', mine: 'mine', operator: 'mine', site: 'mine', point: 'point', location: 'point', parameter: 'parameter', param: 'parameter', determinand: 'parameter', value: 'value', result: 'value', reading: 'value', source: 'source', method: 'source', type: 'source', note: 'note', notes: 'note', comment: 'note' };
var RD_TOL = { ph: [0.2, 'abs'], ec: [0.1, 'rel'], turb: [0.15, 'rel'] };
function rdSplit(line, d) {
  var out = [], cur = '', q = false;
  for (var i = 0; i < line.length; i++) {
    var c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') { q = false; } else { cur += c; } }
    else if (c === '"') { q = true; } else if (c === d) { out.push(cur); cur = ''; } else { cur += c; }
  }
  out.push(cur); return out.map(function (x) { return x.trim(); });
}
function rdDate(v) {
  if (!v) { return null; }
  var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(v);
  if (m) { var t = new Date(+m[3], +m[2] - 1, +m[1], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0).getTime(); return isNaN(t) ? null : t; }
  var t2 = Date.parse(v.length === 10 ? v + 'T12:00' : v.replace(' ', 'T')); return isNaN(t2) ? null : t2;
}
function rdMine(v, fallback) {
  if (!v) { return fallback; }
  var k = v.toLowerCase().replace(/^demo mine\s*/, '').trim();
  for (var i = 0; i < OPERATORS.length; i++) { if (OPERATORS[i].id === k || OPERATORS[i].name.toLowerCase() === v.toLowerCase()) { return OPERATORS[i].id; } }
  return S.sites && S.sites.filter(function (s) { return s.id === v || String(s.name).toLowerCase() === v.toLowerCase(); }).length ? v : null;
}
function rdPoint(v) {
  if (!v) { return 'out'; }
  var k = v.toLowerCase();
  for (var i = 0; i < POINTS.length; i++) { if (POINTS[i].id === k || POINTS[i].code.toLowerCase() === k || POINTS[i].name.toLowerCase() === k) { return POINTS[i].id; } }
  return null;
}
function rdParam(v) {
  if (!v) { return null; }
  var k = v.toLowerCase().replace(/\s*\(.*\)$/, '').trim(), alias = { conductivity: 'ec', 'electrical conductivity': 'ec', turbidity: 'turb', freeboard: 'free', 'dam freeboard': 'free', copper: 'cu', cobalt: 'co', manganese: 'mn', zinc: 'zn', iron: 'fe', lead: 'pb', cadmium: 'cd', arsenic: 'as', sulphate: 'so4', sulfate: 'so4', tss: 'tss' };
  if (alias[k]) { k = alias[k]; }
  for (var i = 0; i < S.params.length; i++) { if (S.params[i].id === k || S.params[i].label.toLowerCase() === k) { return S.params[i].id; } }
  return null;
}
function rdSource(v) { var k = String(v || '').toLowerCase(); return /lab/.test(k) ? 'Laboratory' : /probe|logger|sensor/.test(k) ? 'Probe' : 'Handheld'; }
function rdNum(v) { if (v == null || v === '') { return NaN; } var s = String(v).trim(); if (/^-?\d+,\d+$/.test(s)) { s = s.replace(',', '.'); } return /^-?\d*\.?\d+(e-?\d+)?$/i.test(s) ? parseFloat(s) : NaN; }
/* Returns { rows, errors } from CSV text. mineFixed forces the mine for operator accounts. */
function rdParse(text, mineFixed) {
  var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim(); }), rows = [], errors = [];
  if (!lines.length) { return { rows: rows, errors: ['No text to read.'] }; }
  var d = lines[0].indexOf('\t') >= 0 ? '\t' : (lines[0].split(';').length > lines[0].split(',').length ? ';' : ',');
  var head = rdSplit(lines[0], d).map(function (h) { return RD_ALIAS[h.toLowerCase().replace(/[^a-z ]/g, '').trim()] || ''; });
  ['date', 'parameter', 'value'].forEach(function (k) { if (head.indexOf(k) < 0) { errors.push('The header row needs a column named ' + k + '.'); } });
  if (errors.length) { return { rows: rows, errors: errors }; }
  for (var i = 1; i < lines.length; i++) {
    var c = rdSplit(lines[i], d), r = {}; head.forEach(function (k, j) { if (k) { r[k] = c[j]; } });
    var t = rdDate(r.date), op = mineFixed || rdMine(r.mine, ui.rd.op), pt = rdPoint(r.point), pm = rdParam(r.parameter), v = rdNum(r.value), bad = [];
    if (t === null) { bad.push('date'); } else if (t > now() + DAY) { bad.push('date in the future'); }
    if (!op) { bad.push('mine'); } if (!pt) { bad.push('point'); } if (!pm) { bad.push('parameter'); } if (isNaN(v)) { bad.push('value'); }
    if (pm === 'ph' && !isNaN(v) && (v < 0 || v > 14)) { bad.push('pH outside 0 to 14'); }
    if (bad.length) { errors.push('Row ' + (i + 1) + ': check ' + bad.join(', ')); } else { rows.push({ t: t, op: op, point: pt, pm: pm, v: v, src: rdSource(r.source), note: String(r.note || '').slice(0, 120) }); }
  }
  return { rows: rows, errors: errors };
}
function rdStore() { if (!S.readings) { S.readings = []; } return S.readings; }
function rdAdd(rows) {
  var list = rdStore(), by = currentAccount() ? currentAccount().name : '', seen = {};
  list.forEach(function (r) { seen[r.t + '|' + r.op + '|' + r.point + '|' + r.pm + '|' + r.src] = true; });
  var added = 0, dup = 0;
  rows.forEach(function (r) { var k = r.t + '|' + r.op + '|' + r.point + '|' + r.pm + '|' + r.src; if (seen[k]) { dup++; return; } seen[k] = true; r.by = by; r.at = now(); list.push(r); added++; });
  if (list.length > 20000) { list.splice(0, list.length - 20000); }
  save(); return { added: added, dup: dup };
}
function rdMean(a) { var s = 0; a.forEach(function (x) { s += x; }); return a.length ? s / a.length : 0; }
function rdSd(a) { if (a.length < 2) { return 0; } var m = rdMean(a), s = 0; a.forEach(function (x) { s += (x - m) * (x - m); }); return Math.sqrt(s / (a.length - 1)); }
function rdSlope(rs) { if (rs.length < 3) { return null; } var x = rs.map(function (r) { return r.t / DAY; }), y = rs.map(function (r) { return r.v; }), mx = rdMean(x), my = rdMean(y), n = 0, d = 0; for (var i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); d += (x[i] - mx) * (x[i] - mx); } return d ? n / d : null; }
function rdPairs(op, pm) {
  var all = rdStore().filter(function (r) { return r.op === op && r.pm === pm; }), labs = all.filter(function (r) { return r.src === 'Laboratory'; }), field = all.filter(function (r) { return r.src !== 'Laboratory'; }), out = [];
  labs.forEach(function (l) {
    var best = null; field.forEach(function (f) { if (f.point === l.point && Math.abs(f.t - l.t) <= DAY && (!best || Math.abs(f.t - l.t) < Math.abs(best.t - l.t))) { best = f; } });
    if (best) { out.push({ t: l.t, point: l.point, field: best.v, lab: l.v }); }
  });
  return out;
}
function rdPairStats(pairs, pm) {
  var n = pairs.length; if (!n) { return null; }
  var d = pairs.map(function (p) { return p.field - p.lab; }), bias = rdMean(d), mae = rdMean(d.map(Math.abs)), rmse = Math.sqrt(rdMean(d.map(function (x) { return x * x; })));
  var fx = pairs.map(function (p) { return p.field; }), lx = pairs.map(function (p) { return p.lab; }), mf = rdMean(fx), ml = rdMean(lx), sf = 0, sl = 0, sp = 0;
  for (var i = 0; i < n; i++) { sf += (fx[i] - mf) * (fx[i] - mf); sl += (lx[i] - ml) * (lx[i] - ml); sp += (fx[i] - mf) * (lx[i] - ml); }
  var tol = RD_TOL[pm] || [0.15, 'rel'], ok = pairs.filter(function (p) { return tol[1] === 'abs' ? Math.abs(p.field - p.lab) <= tol[0] : Math.abs(p.field - p.lab) <= tol[0] * Math.abs(p.lab || 1); }).length;
  return { n: n, bias: bias, mae: mae, rmse: rmse, r: sf && sl ? sp / Math.sqrt(sf * sl) : null, within: Math.round(100 * ok / n), tol: tol };
}
function rdChart(rows, p, op) {
  var W = 680, H = 230, L = 46, B = 26, T = 10, R2 = 10;
  if (rows.length < 2) { return '<p class="small muted">Add at least two readings to draw the trend.</p>'; }
  var lim = pfor(p, op), who = WHO[p.id] ? WHO[p.id].v : null, xs = rows.map(function (r) { return r.t; }), ys = rows.map(function (r) { return r.v; });
  var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
  [lim.min, lim.max, who].forEach(function (x) { if (x !== null && x !== undefined) { lo = Math.min(lo, x); hi = Math.max(hi, x); } });
  var pad = (hi - lo) * 0.1 || 1; lo -= pad; hi += pad;
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), sx = function (t) { return L + (x1 === x0 ? 0.5 : (t - x0) / (x1 - x0)) * (W - L - R2); }, sy = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
  var s = '<svg class="rdchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Trend of ' + esc(p.label) + '"><rect x="' + L + '" y="' + T + '" width="' + (W - L - R2) + '" height="' + (H - T - B) + '" fill="none" stroke="currentColor" opacity="0.2"/>';
  for (var g = 0; g <= 4; g++) { var gv = lo + (hi - lo) * g / 4; s += '<text x="' + (L - 6) + '" y="' + (sy(gv) + 4) + '" text-anchor="end" font-size="10" fill="currentColor">' + gv.toFixed(p.dec > 2 ? 2 : p.dec) + '</text>'; }
  s += '<text x="' + L + '" y="' + (H - 8) + '" font-size="10" fill="currentColor">' + esc(fdate(x0)) + '</text><text x="' + (W - R2) + '" y="' + (H - 8) + '" text-anchor="end" font-size="10" fill="currentColor">' + esc(fdate(x1)) + '</text>';
  [[lim.min, '#c62828', '6 4', 'licence minimum'], [lim.max, '#c62828', '6 4', 'licence maximum'], [who, '#b26a00', '2 3', 'WHO guideline']].forEach(function (l) { if (l[0] !== null && l[0] !== undefined) { s += '<line x1="' + L + '" x2="' + (W - R2) + '" y1="' + sy(l[0]) + '" y2="' + sy(l[0]) + '" stroke="' + l[1] + '" stroke-dasharray="' + l[2] + '" stroke-width="1.4"><title>' + l[3] + '</title></line>'; } });
  var sorted = rows.slice().sort(function (a, b) { return a.t - b.t; });
  s += '<polyline fill="none" stroke="#1a7f9c" stroke-width="1.8" points="' + sorted.map(function (r) { return sx(r.t).toFixed(1) + ',' + sy(r.v).toFixed(1); }).join(' ') + '"/>';
  sorted.forEach(function (r) { s += '<circle cx="' + sx(r.t).toFixed(1) + '" cy="' + sy(r.v).toFixed(1) + '" r="' + (r.src === 'Laboratory' ? 4 : 3) + '" fill="' + (r.src === 'Laboratory' ? '#7b3fa0' : '#1a7f9c') + '"><title>' + esc(fdate(r.t) + ', ' + r.v + ', ' + r.src) + '</title></circle>'; });
  return s + '</svg><p class="small muted">Solid line: readings. Dark purple dots: laboratory results. Red dashed: licence limit. Amber dotted: WHO drinking water guideline value, a reference only.</p>';
}
function whoText(pid) { var w = WHO[pid]; return w ? w.v + ' (' + w.note + ')' : 'No WHO health based value'; }
R.readings = function () {
  if (!ui.rd) { ui.rd = { op: ui.role === 'operator' ? ui.op : (OPERATORS[2] || OPERATORS[0]).id, pm: 'ph', pt: '' }; }
  if (ui.role === 'operator') { ui.rd.op = ui.op; }
  var rd = ui.rd, list = rdStore(), mineRows = list.filter(function (r) { return r.op === rd.op; });
  var h = '<h2 class="page">My readings: import, enter and analyse</h2><div class="note"><b>Stays in this browser.</b> Readings you enter or import are stored only in this browser until the backend is connected. Enter water readings only, never personal data. Results are indicative and do not create compliance actions.</div>';
  h += '<div class="two"><div class="card"><h3>Enter a reading</h3><form id="rd-manual">';
  if (ui.role === 'inspector') { h += row('Mine', '<select name="mine">' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (o.id === rd.op ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select>'); }
  h += row('Date and time', '<input type="datetime-local" name="when" required value="' + isoLocal(now()) + '">') + row('Point', '<select name="point">' + POINTS.map(function (p) { return '<option value="' + p.id + '"' + (p.id === 'str' ? ' selected' : '') + '>' + esc(p.code + ' ' + p.name) + '</option>'; }).join('') + '</select>') +
    row('Source', '<select name="src"><option>Handheld</option><option>Probe</option><option>Laboratory</option></select>') +
    '<div class="form-grid">' + ['ph', 'ec', 'turb'].map(function (id) { var p = param(id); return row(p.label + (p.unit ? ' (' + p.unit + ')' : ''), '<input type="text" inputmode="decimal" name="v_' + id + '" placeholder="leave blank if not measured">'); }).join('') + '</div>' +
    row('Another parameter', '<div class="form-grid"><select name="xp"><option value="">None</option>' + S.params.filter(function (p) { return ['ph', 'ec', 'turb'].indexOf(p.id) < 0; }).map(function (p) { return '<option value="' + p.id + '">' + esc(p.label) + '</option>'; }).join('') + '</select><input type="text" inputmode="decimal" name="xv" placeholder="value"></div>') +
    '<div class="err" id="rd-err"></div><div class="form-actions"><button class="btn" type="submit">Save reading</button></div></form></div>';
  h += '<div class="card"><h3>Upload or paste a file</h3><p class="small muted">Columns: date, mine, point, parameter, value, source, note. Only date, parameter and value are required. Point is dam, out or str, or its code. Source is handheld, probe or laboratory. Dates as 2027-01-04 or 04/01/2027.</p><div class="bar"><button class="btn alt" type="button" data-rd="template">Download template</button><label class="btn alt" style="display:inline-block">Choose a file <input type="file" id="rd-file" accept=".csv,.txt,.tsv,text/csv,text/plain" style="display:none"></label></div><form id="rd-paste"><textarea name="csv" rows="6" placeholder="date,mine,point,parameter,value,source&#10;2027-01-04,c,str,ph,7.4,handheld"></textarea><div class="err" id="rd-perr"></div><div class="form-actions"><button class="btn" type="submit">Check and import</button></div></form></div></div>';
  /* analysis */
  h += '<div class="card"><h3>Analysis</h3><div class="bar no-print">' + (ui.role === 'inspector' ? '<select data-rd-sel="op">' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (o.id === rd.op ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select>' : '') +
    '<select data-rd-sel="pm">' + S.params.map(function (p) { return '<option value="' + p.id + '"' + (p.id === rd.pm ? ' selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') + '</select><select data-rd-sel="pt"><option value="">All points</option>' + POINTS.map(function (p) { return '<option value="' + p.id + '"' + (p.id === rd.pt ? ' selected' : '') + '>' + esc(p.code) + '</option>'; }).join('') + '</select><button class="btn alt" type="button" data-rd="export">Export readings</button><button class="btn alt" type="button" data-rd="summary">Export summary</button><button class="btn alt" type="button" data-rd="clear">Remove my readings for this mine</button></div>';
  if (!mineRows.length) { return h + '<p class="muted">No readings yet for ' + esc(opName(rd.op)) + '. Enter one or import a file above.</p></div>'; }
  var p = param(rd.pm), lim = pfor(p, rd.op), sel = mineRows.filter(function (r) { return r.pm === rd.pm && (!rd.pt || r.point === rd.pt); }).sort(function (a, b) { return a.t - b.t; });
  h += '<p class="small muted">' + mineRows.length + ' readings stored for ' + esc(opName(rd.op)) + '.</p>';
  h += '<table><tr><th>Parameter</th><th>Readings</th><th>Period</th><th>Mean</th><th>Spread (SD)</th><th>Lowest</th><th>Highest</th><th>Latest</th><th>Licence limit</th><th>Over limit</th><th>WHO guideline</th><th>Over WHO</th><th>Trend per day</th></tr>';
  S.params.forEach(function (q) {
    var rs = mineRows.filter(function (r) { return r.pm === q.id && (!rd.pt || r.point === rd.pt); }).sort(function (a, b) { return a.t - b.t; }); if (!rs.length) { return; }
    var v = rs.map(function (r) { return r.v; }), ql = pfor(q, rd.op), over = rs.filter(function (r) { return !within(ql, r.v); }).length, w = WHO[q.id], ow = w ? rs.filter(function (r) { return r.v > w.v; }).length : null, sl = rdSlope(rs);
    h += '<tr><td>' + esc(q.label) + '</td><td>' + rs.length + '</td><td class="nw">' + fdate(rs[0].t) + ' to ' + fdate(rs[rs.length - 1].t) + '</td><td>' + fmtVal(q, rdMean(v)) + '</td><td>' + rdSd(v).toFixed(q.dec) + '</td><td>' + fmtVal(q, Math.min.apply(null, v)) + '</td><td>' + fmtVal(q, Math.max.apply(null, v)) + '</td><td>' + fmtVal(q, v[v.length - 1]) + '</td><td>' + esc(limitText(ql)) + '</td><td>' + (over ? pill(over + ' of ' + rs.length, 'bad') : pill('None', 'ok')) + '</td><td>' + esc(whoText(q.id)) + '</td><td>' + (ow === null ? '<span class="muted">not applicable</span>' : ow ? pill(ow + ' of ' + rs.length, 'warn') : pill('None', 'ok')) + '</td><td>' + (sl === null ? '<span class="muted">needs 3 readings</span>' : (sl >= 0 ? '+' : '') + sl.toFixed(q.dec + 1)) + '</td></tr>';
  });
  h += '</table><p class="small muted mt">WHO values are drinking water guideline values shown as a reference for the downstream stream point, not as a discharge compliance test. ' + esc(WHO_SRC) + '</p>';
  h += '<h3 class="mt">' + esc(p.label) + ' over time</h3>' + rdChart(sel, p, rd.op);
  if (sel.length >= 8) {
    var base = sel.slice(0, Math.min(14, Math.floor(sel.length / 2))), bx = base.map(function (r) { return r.t / DAY; }), by = base.map(function (r) { return r.v; }), mx = rdMean(bx), my = rdMean(by), sxy = 0, sxx = 0;
    for (var bi = 0; bi < base.length; bi++) { sxy += (bx[bi] - mx) * (by[bi] - my); sxx += (bx[bi] - mx) * (bx[bi] - mx); }
    var bs = sxx ? sxy / sxx : 0, expect = function (r) { return my + bs * (r.t / DAY - mx); }, resid = base.map(function (r) { return r.v - expect(r); }), sd = Math.sqrt(resid.reduce(function (a, x) { return a + x * x; }, 0) / Math.max(1, base.length - 2)) || 1e-9;
    var out = sel.slice(base.length).filter(function (r) { return Math.abs(r.v - expect(r)) > 3 * Math.max(sd, 1e-9) && Math.abs(r.v - expect(r)) > 0.5 * (p.dec <= 1 ? 1 : 0.05); });
    h += '<div class="card mt"><h3>Simple baseline check</h3><p>Baseline line fitted to the first ' + base.length + ' readings (trend ' + (bs >= 0 ? '+' : '') + bs.toFixed(p.dec + 1) + ' per day, spread about the line ' + sd.toFixed(p.dec + 1) + '). ' + out.length + ' later reading(s) sit more than three spreads from where the baseline expects them' + (out.length ? ': ' + out.slice(0, 5).map(function (r) { return fdate(r.t) + ' ' + fmtVal(p, r.v); }).join(', ') : '') + '. This is a plain statistical baseline. The learned baseline is trained later on the paired series.</p></div>';
  }
  var pr = rdPairs(rd.op, rd.pm), ps = rdPairStats(pr, rd.pm);
  h += '<h3 class="mt">Field reading against laboratory result</h3>';
  if (!ps) { h += '<p class="muted">No pairs yet. A pair is a handheld or probe reading and a laboratory result for the same parameter and point within 24 hours. These pairs are the evidence that the field reading can stand in for the laboratory result.</p>'; }
  else {
    h += '<div class="kpis kpis2">' + kpi(ps.n, 'Pairs') + kpi((ps.bias >= 0 ? '+' : '') + ps.bias.toFixed(p.dec + 1), 'Average difference') + kpi(ps.mae.toFixed(p.dec + 1), 'Average absolute error') + kpi(ps.r === null ? 'n/a' : ps.r.toFixed(2), 'Correlation') + kpi(ps.within + '%', 'Within ' + (ps.tol[1] === 'abs' ? ps.tol[0] + ' units' : Math.round(ps.tol[0] * 100) + '%')) + '</div>';
    h += '<table><tr><th>Date</th><th>Point</th><th>Field</th><th>Laboratory</th><th>Difference</th></tr>' + pr.slice(-10).reverse().map(function (x) { return '<tr><td>' + fdate(x.t) + '</td><td>' + esc(ptName(x.point)) + '</td><td>' + fmtVal(p, x.field) + '</td><td>' + fmtVal(p, x.lab) + '</td><td>' + (x.field - x.lab >= 0 ? '+' : '') + (x.field - x.lab).toFixed(p.dec + 1) + '</td></tr>'; }).join('') + '</table>';
  }
  return h + '</div>';
};
/* WHO benchmark under the limit register */
var rdLimits = R.limits;
R.limits = function () {
  var h = rdLimits();
  h += '<div class="card mt"><h3>WHO drinking water guideline values, as a second benchmark</h3><p class="small muted">Shown beside the licence limits for reference at the downstream stream point where communities may use the water. They do not replace licence limits or discharge standards.</p><table><tr><th>Parameter</th><th>Licence or demonstration limit</th><th>WHO guideline value</th></tr>' +
    S.params.map(function (p) { var w = WHO[p.id]; return '<tr><td>' + esc(p.label) + '</td><td>' + esc(limitText(p)) + '</td><td>' + (w ? esc(w.v + (p.unit ? ' ' + p.unit : '') + ', ' + w.note) : '<span class="muted">No WHO health based value</span>') + '</td></tr>'; }).join('') + '</table><p class="small muted mt">' + esc(WHO_SRC) + '</p></div>';
  return h;
};
/* events */
document.addEventListener('submit', function (e) {
  var f = e.target; if (!f || !f.id) { return; }
  if (f.id === 'rd-manual') {
    e.preventDefault(); var fd = new FormData(f), op = ui.role === 'operator' ? ui.op : (fd.get('mine') || ui.rd.op), t = rdDate(String(fd.get('when') || '')), rows = [], bad = [];
    if (t === null) { $('rd-err').textContent = 'Enter a valid date and time.'; return; }
    ['ph', 'ec', 'turb'].forEach(function (id) { var raw = String(fd.get('v_' + id) || '').trim(); if (!raw) { return; } var v = rdNum(raw); if (isNaN(v) || (id === 'ph' && (v < 0 || v > 14))) { bad.push(param(id).label); } else { rows.push({ t: t, op: op, point: fd.get('point'), pm: id, v: v, src: fd.get('src'), note: '' }); } });
    var xp = String(fd.get('xp') || ''), xv = String(fd.get('xv') || '').trim(); if (xp && xv) { var v2 = rdNum(xv); if (isNaN(v2)) { bad.push('Another parameter'); } else { rows.push({ t: t, op: op, point: fd.get('point'), pm: xp, v: v2, src: fd.get('src'), note: '' }); } }
    if (bad.length) { $('rd-err').textContent = 'Check the value for ' + bad.join(', ') + '.'; return; }
    if (!rows.length) { $('rd-err').textContent = 'Enter at least one value.'; return; }
    ui.rd.op = op; var res = rdAdd(rows); logAct(currentAccount(), op, 'Entered ' + res.added + ' reading(s) in My readings', now()); save(); render(); flash(res.added + ' reading(s) saved' + (res.dup ? ', ' + res.dup + ' already stored' : '') + '.'); return;
  }
  if (f.id === 'rd-paste') { e.preventDefault(); rdImport(new FormData(f).get('csv'), 'rd-perr'); }
});
function rdImport(text, errId) {
  var res = rdParse(text, ui.role === 'operator' ? ui.op : null), el = $(errId);
  if (!res.rows.length) { if (el) { el.textContent = (res.errors.slice(0, 6).join(' ') || 'No valid rows found.'); } return; }
  var a = rdAdd(res.rows); if (res.rows[0]) { ui.rd.op = res.rows[0].op; }
  logAct(currentAccount(), ui.rd.op, 'Imported ' + a.added + ' reading(s) in My readings', now()); save(); render();
  flash(a.added + ' reading(s) imported' + (a.dup ? ', ' + a.dup + ' already stored' : '') + (res.errors.length ? ', ' + res.errors.length + ' row(s) skipped: ' + res.errors.slice(0, 3).join('; ') : '') + '.');
}
document.addEventListener('change', function (e) {
  var t = e.target; if (!t) { return; }
  if (t.id === 'rd-file' && t.files && t.files[0]) { var fr = new FileReader(); fr.onload = function () { rdImport(fr.result, 'rd-perr'); }; fr.readAsText(t.files[0]); t.value = ''; return; }
  var k = t.getAttribute && t.getAttribute('data-rd-sel'); if (k) { ui.rd[k] = t.value; render(); }
});
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-rd]') : null; if (!b) { return; }
  var k = b.getAttribute('data-rd'), rd = ui.rd, rows = rdStore().filter(function (r) { return r.op === rd.op; });
  if (k === 'template') { download('clearstream-readings-template.csv', 'date,mine,point,parameter,value,source,note\n2027-01-04,c,str,ph,7.4,handheld,daily reading\n2027-01-04,c,str,ec,820,handheld,\n2027-01-04,c,str,ph,7.5,laboratory,fortnightly sample\n', 'text/csv'); return; }
  if (k === 'export') { download('clearstream-readings-' + rd.op + '.csv', 'date,mine,point,parameter,value,source,note\n' + rows.sort(function (a, b) { return a.t - b.t; }).map(function (r) { return [isoLocal(r.t), r.op, r.point, r.pm, r.v, r.src, r.note].map(csvCell).join(','); }).join('\n') + '\n', 'text/csv'); return; }
  if (k === 'summary') {
    var out = ['parameter,point filter,readings,mean,sd,min,max,licence limit,over limit,WHO guideline,over WHO'];
    S.params.forEach(function (q) { var rs = rows.filter(function (r) { return r.pm === q.id && (!rd.pt || r.point === rd.pt); }); if (!rs.length) { return; } var v = rs.map(function (r) { return r.v; }), ql = pfor(q, rd.op), w = WHO[q.id]; out.push([q.label, rd.pt || 'all', rs.length, rdMean(v).toFixed(4), rdSd(v).toFixed(4), Math.min.apply(null, v), Math.max.apply(null, v), limitText(ql), rs.filter(function (r) { return !within(ql, r.v); }).length, w ? w.v : '', w ? rs.filter(function (r) { return r.v > w.v; }).length : ''].map(csvCell).join(',')); });
    download('clearstream-summary-' + rd.op + '.csv', out.join('\n') + '\n', 'text/csv'); return;
  }
  if (k === 'clear') { if (rows.length && window.confirm('Remove ' + rows.length + ' stored readings for ' + opName(rd.op) + '? This cannot be undone.')) { S.readings = rdStore().filter(function (r) { return r.op !== rd.op; }); save(); render(); flash('Readings removed.'); } }
});
