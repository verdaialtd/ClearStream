/* ---------------- alerts, monthly reports, public status page and field mode ----------------
   Alerts: every alert is written to the outbox with its channel, recipients and text. In this
   prototype the outbox is shown on screen; version 0.3 sends email (SMTP) and SMS (gateway).
   Reports: the operator generates a monthly or quarterly report and submits it to ZEMA; the
   submitted copy is frozen with a SHA-256 fingerprint. Public page: status per mine without
   raw readings. Field mode: phone friendly entry with GPS and a queue for entries made offline. */

/* ---------- alerts ---------- */
function recipientsFor(op, who) {
  var out = [];
  if (who.indexOf('operator') >= 0) { S.accounts.filter(function (a) { return a.role === 'operator' && a.op === op && a.status === 'Active'; }).forEach(function (a) { out.push(a.email); }); }
  if (who.indexOf('zema') >= 0) { S.accounts.filter(function (a) { return a.role === 'inspector' && a.status === 'Active' && !a.admin; }).forEach(function (a) { out.push(a.email); }); }
  if (who.indexOf('admin') >= 0) { S.accounts.filter(function (a) { return a.admin && a.status === 'Active'; }).forEach(function (a) { out.push(a.email); }); }
  return out;
}
function sms(op, who) { var r = []; if (who.indexOf('operator') >= 0 && op) { r.push('Operator duty phone, ' + opName(op)); } if (who.indexOf('zema') >= 0) { r.push('ZEMA duty inspector phone'); } return r; }
function notify(event, op, subject, body, channels, who) {
  S.outbox = S.outbox || [];
  channels.forEach(function (ch) {
    var to = ch === 'SMS' ? sms(op, who) : recipientsFor(op, who);
    if (!to.length) { return; }
    S.outbox.unshift({ id: nextRef('MSG'), t: now(), channel: ch, event: event, op: op || '', to: to, subject: subject, body: ch === 'SMS' ? (subject + '. ' + body).slice(0, 160) : body });
  });
  if (S.outbox.length > 400) { S.outbox.length = 400; }
}
function alertItem(it) {
  if (it.sample || warmup || it.level !== 'Limit breach') { return; }
  notify('Limit breach', it.op, 'Limit breach at ' + opName(it.op) + (it.point ? ', ' + ptName(it.point) : ''), it.text + '. Reference ' + it.id + '. Corrective action due ' + fdate(it.due) + '.', ['SMS', 'Email'], ['operator', 'zema']);
}
function overdueDigest(force) {
  var today = isoDate(now());
  if (!force && S.lastDigest === today) { return 0; }
  S.lastDigest = today;
  var n = 0;
  OPERATORS.forEach(function (op) {
    var items = S.items.filter(function (it) { return it.op === op.id && overdue(it); });
    var samples = S.schedule.filter(function (s) { return s.op === op.id && now() > s.last + s.freq * DAY; });
    if (!items.length && !samples.length) { return; }
    var lines = items.map(function (it) { return it.id + ': ' + it.text + ' (due ' + fdate(it.due) + ')'; }).concat(samples.map(function (s) { return 'Laboratory sample overdue at ' + ptName(s.point) + ' (every ' + s.freq + ' days)'; }));
    notify('Daily overdue digest', op.id, 'Overdue items, ' + op.name + ', ' + fdate(now()), lines.join('\n'), ['Email'], ['operator', 'zema']);
    n += 1;
  });
  return n;
}
R.outbox = function () {
  var list = (S.outbox || []).filter(function (m) { return ui.role !== 'operator' || m.op === ui.op; }).filter(function (m) { return !ui.outCh || m.channel === ui.outCh; });
  var h = '<h2 class="page">Alerts outbox</h2><p class="lead">Email and SMS alerts the system sends: limit breaches, a daily overdue digest, onboarding and sensor approvals, incidents and community concerns. In this prototype they are shown here and not sent; version 0.3 sends them by email and through an SMS gateway.</p>';
  h += '<div class="bar no-print"><select id="out-ch" aria-label="Channel"><option value="">Email and SMS</option><option' + (ui.outCh === 'Email' ? ' selected' : '') + '>Email</option><option' + (ui.outCh === 'SMS' ? ' selected' : '') + '>SMS</option></select>' + (ui.role === 'inspector' ? '<button class="btn alt" id="digest-btn">Send daily overdue digest now</button>' : '') + '</div>';
  if (!list.length) { return h + '<div class="card"><p class="muted">No alerts yet.</p></div>'; }
  h += '<div class="card"><table><tr><th>Sent</th><th>Channel</th><th>Event</th><th>To</th><th>Message</th></tr>';
  list.slice(0, 100).forEach(function (m) { h += '<tr><td class="nw small">' + ftime(m.t) + '</td><td>' + pill(m.channel, m.channel === 'SMS' ? 'warn' : 'neutral') + '</td><td class="small">' + esc(m.event) + '</td><td class="small">' + esc(m.to.join(', ')) + '</td><td class="small"><b>' + esc(m.subject) + '</b><div style="white-space:pre-line">' + esc(m.body) + '</div></td></tr>'; });
  return h + '</table></div>';
};

/* ---------- monthly and quarterly report ---------- */
function periodList() {
  var out = [], d = new Date(now());
  for (var i = 0; i < 12; i++) { var m = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push({ key: 'M' + m.getFullYear() + '-' + pad(m.getMonth() + 1), label: MON[m.getMonth()] + ' ' + m.getFullYear(), from: m.getTime(), to: new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime(), type: 'Monthly monitoring report' }); }
  for (var q = 0; q < 4; q++) { var qs = new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3 - q * 3, 1); out.push({ key: 'Q' + qs.getFullYear() + '-' + (Math.floor(qs.getMonth() / 3) + 1), label: 'Quarter ' + (Math.floor(qs.getMonth() / 3) + 1) + ', ' + qs.getFullYear(), from: qs.getTime(), to: new Date(qs.getFullYear(), qs.getMonth() + 3, 1).getTime(), type: 'Quarterly monitoring report' }); }
  return out;
}
function periodByKey(k) { return periodList().filter(function (p) { return p.key === k; })[0] || periodList()[0]; }
function monthlyBody(op, per) {
  var inP = function (t) { return t >= per.from && t < per.to; };
  var res = S.results.filter(function (r) { return r.op === op.id && inP(r.sampled); });
  var items = S.items.filter(function (it) { return it.op === op.id && inP(it.t); });
  var inc = S.incidents.filter(function (r) { return r.op === op.id && inP(r.t); });
  var devs = S.devices.filter(function (d) { return d.op === op.id; });
  var lic = licStatus(op);
  var h = '<div class="report"><h2>' + esc(per.type) + ', ' + esc(per.label) + '</h2><div class="muted">' + esc(op.company) + ' (' + esc(op.name) + '), ' + esc(op.town) + '. Licence ' + esc(op.licence.no) + ', ' + lic.p.replace(/<[^>]+>/g, '') + '. Period ' + fdate(per.from) + ' to ' + fdate(per.to - 1) + '. Generated ' + ftime(now()) + '.</div>';
  h += '<h3>1. Summary</h3><p>' + res.length + ' field and laboratory result(s), of which ' + res.filter(function (r) { return r.breaches.length; }).length + ' with breaches. ' + items.filter(function (i) { return i.level === 'Limit breach'; }).length + ' limit breach item(s) and ' + items.filter(function (i) { return i.level === 'Early warning'; }).length + ' early warning(s) raised; ' + items.filter(function (i) { return i.status === 'Closed'; }).length + ' of ' + items.length + ' item(s) raised in the period are closed. ' + inc.length + ' incident(s). Live readings within limits in the recent window: ' + score(op.id).toFixed(1) + '%.</p>';
  h += '<h3>2. Field and laboratory results</h3>' + (res.length ? '<table><tr><th>Reference</th><th>Type</th><th>Point</th><th>Sampled</th><th>Results</th><th>Breaches</th></tr>' + res.map(function (r) { return '<tr><td>' + esc(r.id) + '</td><td>' + esc((r.mode || 'Laboratory') + (r.byRole === 'inspector' ? ', ZEMA' : '')) + '</td><td>' + esc(ptName(r.point)) + '</td><td>' + fdate(r.sampled) + '</td><td class="small">' + esc(Object.keys(r.values).map(function (pid) { var p = param(pid); return p ? p.label + ' ' + fmtVal(pfor(p, op.id), r.values[pid]) : ''; }).join('; ')) + '</td><td>' + (r.breaches.length ? esc(r.breaches.map(function (b) { return param(b) ? param(b).label : b; }).join(', ')) : 'None') + '</td></tr>'; }).join('') + '</table>' : '<p>No results in this period.</p>');
  h += '<h3>3. Breaches, warnings and actions</h3>' + (items.length ? '<table><tr><th>Reference</th><th>Raised</th><th>Level</th><th>Description</th><th>Status</th></tr>' + items.map(function (it) { return '<tr><td>' + esc(it.id) + '</td><td>' + fdate(it.t) + '</td><td>' + esc(it.level) + '</td><td class="small">' + esc(it.text) + (it.action ? '<div class="muted">Action: ' + esc(it.action) + '</div>' : '') + '</td><td>' + esc(overdue(it) ? 'Overdue' : it.status) + '</td></tr>'; }).join('') + '</table>' : '<p>No items raised in this period.</p>');
  h += '<h3>4. Incidents</h3>' + (inc.length ? '<ul>' + inc.map(function (r) { return '<li>' + esc(r.id + ', ' + r.kind + ', ' + fdate(r.t) + ': ' + r.desc + ' Status: ' + r.status) + '</li>'; }).join('') + '</ul>' : '<p>No incidents reported.</p>');
  h += '<h3>5. Sensors</h3><table><tr><th>Device</th><th>Point</th><th>Parameters</th><th>Status</th><th>Calibrated</th></tr>' + devs.map(function (d) { return '<tr><td>' + esc(d.id) + '</td><td>' + esc(ptName(d.point)) + '</td><td>' + esc(d.params.map(function (pm) { return param(pm).label; }).join(', ')) + '</td><td>' + esc(d.status) + '</td><td>' + fdate(d.calibDate) + '</td></tr>'; }).join('') + '</table>';
  var su = aiSurrogates(op.id).filter(function (x) { return x.over || x.near; });
  h += '<h3>6. Indicative AI notes</h3><p class="small">' + (su.length ? 'Surrogate estimates near or above limits: ' + esc(su.map(function (x) { return x.param.label + ' at ' + ptName(x.point); }).join('; ')) + '. ' : 'No surrogate estimates near limits. ') + 'Indicative only; field and laboratory results above are the compliance record.</p>';
  return h + '<p class="small muted">Demonstration data. Limits are the site limits set from the approved EIS where onboarding applies, otherwise demonstration values.</p></div>';
}
R.monthly = function () {
  var opId = ui.role === 'operator' ? ui.op : (ui.focus || ui.repOp || OPERATORS[0].id), op = opById(opId), per = periodByKey(ui.period);
  var sub = S.docs.filter(function (d) { return d.op === opId && d.periodKey === per.key && d.generated; });
  var h = '<h2 class="page">Monthly report</h2><p class="lead">Generate the monitoring report for a month or quarter from the records. ' + (ui.role === 'operator' ? 'Check the preview, then submit it to ZEMA. The submitted copy is frozen with a fingerprint and appears in the Reports register for review.' : 'Generate the report for any mine.') + '</p>';
  h += '<div class="bar no-print">' + (ui.role === 'inspector' && !ui.focus ? '<select id="mr-op">' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (o.id === opId ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select>' : '') +
    '<select id="mr-period" aria-label="Period">' + periodList().map(function (p) { return '<option value="' + p.key + '"' + (p.key === per.key ? ' selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') + '</select><button class="btn alt" id="print-btn">Print or save as PDF</button>' +
    (ui.role === 'operator' ? '<button class="btn" id="mr-submit">' + (sub.length ? 'Submit a revision to ZEMA' : 'Submit to ZEMA') + '</button>' : '') + '</div>';
  if (sub.length) { h += '<div class="note">Already submitted for this period: ' + sub.map(function (d) { return esc(d.id) + ' on ' + ftime(d.t) + ' (' + esc(d.status) + ')'; }).join('; ') + '.</div>'; }
  return h + '<div class="card mt">' + monthlyBody(op, per) + '</div>';
};
function sha256(text) {
  if (!window.crypto || !crypto.subtle) { return Promise.resolve(''); }
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
}
function submitMonthly() {
  var op = opById(ui.op), per = periodByKey(ui.period), u = user();
  var prev = S.docs.filter(function (d) { return d.op === op.id && d.periodKey === per.key && d.generated; }).length;
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(per.type + ', ' + per.label + ', ' + op.name) + '</title><style>body{font:13px Arial,sans-serif;margin:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4px;text-align:left}</style></head><body>' + monthlyBody(op, per) + '</body></html>';
  sha256(html).then(function (hash) {
    var file = { name: (op.name + ' ' + per.label + (prev ? ' revision ' + prev : '')).replace(/[^A-Za-z0-9 -]/g, '').replace(/\s+/g, '-').toLowerCase() + '.html', size: html.length, type: 'text/html', data: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) };
    var rec = api.addDoc({ op: op.id, role: 'operator', title: per.type + ', ' + per.label + (prev ? ' (revision ' + prev + ')' : ''), type: per.type, period: per.label, notes: 'Generated from the system records and frozen at submission. SHA-256 ' + hash, file: file }, u, now());
    rec.generated = true; rec.periodKey = per.key; rec.hash = hash;
    notify('Report submitted', op.id, per.type + ' submitted by ' + op.name, rec.id + ' for ' + per.label + ' is ready for review in the Reports register.', ['Email'], ['zema']);
    save(); ui.tab = 'docs'; render(); flash('Report ' + rec.id + ' submitted to ZEMA and frozen. Fingerprint ' + hash.slice(0, 12) + '...');
  });
}

/* ---------- public status page ---------- */
function publicStatus(op) {
  var st = opStats(op.id), lic = licStatus(op);
  if (st.breach || lic.days < 0) { return { c: 'bad', t: 'Action needed' }; }
  if (st.warn || st.overdue) { return { c: 'warn', t: 'Under watch' }; }
  return { c: 'ok', t: 'Compliant' };
}
function publicPage() {
  var h = '<div class="card"><h2 class="page">Public compliance status</h2><p class="lead">Status of each licensed mine in the system, updated with every reading. Raw readings are not published. Demonstration data.</p><table><tr><th>Mine</th><th>Status</th><th>Licence</th><th>Open limit breaches</th><th>Concerns received and answered</th><th>Last update</th></tr>';
  OPERATORS.forEach(function (op) {
    var ps = publicStatus(op), lic = licStatus(op), cs = S.complaints.filter(function (c) { return c.op === op.id; });
    h += '<tr><td>' + esc(op.name) + '<div class="small muted">' + esc(op.town) + ', ' + esc(op.river) + '</div></td><td>' + pill(ps.t, ps.c) + '</td><td>' + (lic.days < 0 ? pill('Expired', 'bad') : pill('Valid', 'ok')) + '</td><td>' + opStats(op.id).breach + '</td><td>' + cs.length + ' received, ' + cs.filter(function (c) { return c.status !== 'Received'; }).length + ' answered</td><td class="small">' + fclock(now()) + '</td></tr>';
  });
  var unlinked = S.complaints.filter(function (c) { return !c.op; });
  h += '</table><p class="small muted mt">Green, compliant: no open breaches. Amber, under watch: early warnings or overdue actions. Red, action needed: an open limit breach or an expired licence. ' + (unlinked.length ? unlinked.length + ' concern(s) not linked to a mine are being handled by ZEMA. ' : '') + '</p>';
  return h + '<div class="bar"><button class="btn" data-auth="concern">Report a pollution concern</button><button class="btn alt" data-auth="signin">Back to sign in</button></div></div>';
}

/* ---------- field mode ---------- */
function haversine(a, b, c, d) { var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 2 * 6371000 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
function fieldOnline() { return navigator.onLine !== false && !ui.fieldOffline; }
R.field = function () {
  var opId = ui.role === 'operator' ? ui.op : (ui.focus || ui.fieldOp || OPERATORS[0].id), q = (S.fieldQueue || []);
  var h = '<div class="field-mode"><h2 class="page">Field mode</h2><p class="lead">For phones at the monitoring point. The position is recorded with each entry and checked against the point. Entries made without signal wait in a queue and send when you are back online.</p>';
  h += '<div class="bar no-print"><label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="field-offline"' + (ui.fieldOffline ? ' checked' : '') + '> Work offline (demonstration)</label>' + (q.length ? '<button class="btn" id="field-flush">Send ' + q.length + ' queued entr' + (q.length === 1 ? 'y' : 'ies') + '</button>' : '') + '<span class="small">' + (fieldOnline() ? pill('Online', 'ok') : pill('Offline: entries are queued', 'warn')) + '</span></div>';
  h += '<form id="mf" data-kind="field" class="card">' + (ui.role === 'inspector' ? row('Mine', opSelect('op', opId)) : '') + row('Monitoring point', '<select name="point" id="field-point">' + POINTS.map(function (pt) { return '<option value="' + pt.id + '"' + (pt.id === (ui.fieldPt || 'out') ? ' selected' : '') + '>' + esc(pt.code + ' ' + pt.name) + '</option>'; }).join('') + '</select>');
  h += '<div class="field-gps">' + row('Position', '<div id="gps-out" class="small">' + (ui.gps ? esc(ui.gps.lat.toFixed(5) + ', ' + ui.gps.lon.toFixed(5) + ' (within ' + Math.round(ui.gps.acc) + ' m)') : 'Not captured yet') + '</div><button type="button" class="btn alt" id="gps-btn">Capture my position</button>') + '</div>';
  h += row('Instrument or meter ID', '<input type="text" name="instrument" required>') + row('Field sheet number', '<input type="text" name="sampleId" required>');
  S.params.filter(function (p) { return p.kind === 'live'; }).forEach(function (p) { h += row(p.label + (p.unit ? ' (' + p.unit + ')' : ''), '<input type="number" step="any" inputmode="decimal" name="v_' + p.id + '">'); });
  h += row('Photo (optional)', '<input type="file" name="photos" accept="image/*" capture="environment">') + row('Notes', '<textarea name="notes" rows="2"></textarea>') + '<div class="err" id="ferr"></div><button type="submit" class="btn field-submit">' + (fieldOnline() ? 'Submit field result' : 'Save to queue') + '</button></form>';
  if (q.length) { h += '<div class="card mt"><h3>Queued entries</h3><ul class="small">' + q.map(function (e) { return '<li>' + esc(e.sampleId + ', ' + ptName(e.point) + ', saved ' + ftime(e.savedAt)) + '</li>'; }).join('') + '</ul></div>'; }
  return h + '</div>';
};
function captureGps() {
  var out = $('gps-out'); if (out) { out.textContent = 'Finding your position...'; }
  if (!navigator.geolocation) { if (out) { out.textContent = 'This device cannot share its position.'; } return; }
  navigator.geolocation.getCurrentPosition(function (p) { ui.gps = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: now() }; if (out) { out.textContent = ui.gps.lat.toFixed(5) + ', ' + ui.gps.lon.toFixed(5) + ' (within ' + Math.round(ui.gps.acc) + ' m)'; } },
    function (e) { if (out) { out.textContent = 'Position not available (' + (e.code === 1 ? 'permission refused' : 'no fix') + '). The entry is saved without it and flagged.'; } }, { enableHighAccuracy: true, timeout: 10000 });
}
function gpsCheck(opId, ptId, g) {
  if (!g) { return { text: 'No position captured', flag: true }; }
  var op = opById(opId), pt = ptById(ptId), d = haversine(g.lat, g.lon, op.lat + (pt.dLat || 0), op.lon + (pt.dLon || 0));
  return { lat: g.lat, lon: g.lon, acc: g.acc, dist: Math.round(d), flag: d > 200, text: Math.round(d) + ' m from the point' + (d > 200 ? ', more than 200 m away' : '') };
}
function submitField(f, v, u, err) {
  var opId = ui.role === 'inspector' ? v('op') : ui.op, vals = {}, n = 0;
  S.params.filter(function (p) { return p.kind === 'live'; }).forEach(function (p) { var x = v('v_' + p.id); if (x !== '') { vals[p.id] = parseFloat(x); n += 1; } });
  if (!n) { return err('Enter at least one reading.'); }
  readPhotos(f.elements.photos && f.elements.photos.files).then(function (ph) {
    var e = { op: opId, point: v('point'), instrument: v('instrument'), sampleId: v('sampleId'), notes: v('notes'), values: vals, photos: ph, gps: gpsCheck(opId, v('point'), ui.gps), byRole: ui.role, savedAt: now() };
    if (!fieldOnline()) { S.fieldQueue = (S.fieldQueue || []).concat([e]); save(); closeModal(); render(); flash('No signal: entry saved to the queue. It sends when you are back online.'); return; }
    var rec = sendFieldEntry(e, u); save(); ui.gps = null; render();
    flash('Field result ' + rec.id + ' saved, ' + e.gps.text + (rec.breaches.length ? '. ' + rec.breaches.length + ' breach(es): an action was created.' : '.'));
  }).catch(function (x) { err(x.message); });
}
function sendFieldEntry(e, u, fromQueue) {
  var rec = api.addResult({ mode: 'Field', byRole: e.byRole, op: e.op, point: e.point, instrument: e.instrument, sampleId: e.sampleId, sampled: e.savedAt, method: 'Field mode, handheld meter', notes: e.notes, values: e.values }, u, now());
  rec.gps = e.gps; rec.photos = e.photos; rec.queued = !!fromQueue; rec.sampled = e.savedAt;
  return rec;
}
function flushFieldQueue() {
  var q = S.fieldQueue || [], u = user(); if (!q.length || !fieldOnline()) { return 0; }
  q.forEach(function (e) { sendFieldEntry(e, u, true); }); S.fieldQueue = []; save(); return q.length;
}
