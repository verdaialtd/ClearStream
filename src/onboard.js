/* ---------------- operator onboarding, smart sensors and site twin ----------------
   New operators register their mine at sign up. The system generates the site record,
   standard monitoring points, a default limit register, a sampling schedule and a licence
   record. A ZEMA administrator then uploads the approved EIS, sets the limits to its
   conditions, completes the licence and approves; only then does the mine join the
   dashboards. Sensors are registered by the operator, approved by ZEMA, then connected. */
var CONNECT = {
  MQTT: { label: 'Cellular or Wi-Fi to cloud (MQTT)', note: 'The logger publishes readings over 4G or Wi-Fi to the cloud broker using TLS.' },
  HTTPS: { label: 'HTTPS API from logger or SCADA', note: 'An existing logger or SCADA system posts readings to the web address with the device key.' },
  Bridge: { label: 'Cloud IoT platform bridge', note: 'A rule in the mine\'s IoT platform forwards readings to the compliance platform.' }
};
var PLATFORMS = ['ThingsBoard', 'AWS IoT Core', 'Azure IoT Hub', 'Other'];
var DEMO_HOST = { mqtt: 'mqtts://iot.ecm-demo.zm:8883', https: 'https://api.ecm-demo.zm/v1/readings' };

function ensureStore() {
  S.sites = S.sites || []; S.devices = S.devices || []; S.siteLimits = S.siteLimits || {};
  if (!S.devicesSeeded) {
    OPERATORS.forEach(function (op) { POINTS.forEach(function (pt) { S.devices.push(seedDevice(op.id, pt)); }); });
    S.devicesSeeded = true;
  }
}
function seedDevice(op, pt) {
  return { id: nextRef('DEV'), op: op, point: pt.id, params: pt.live.slice(), make: 'Demo Instruments', model: pt.id === 'dam' ? 'Level and pH sonde' : 'Multiparameter sonde', serial: 'DEMO-' + op.toUpperCase() + '-' + pt.code,
    method: 'MQTT', platform: '', calibDate: now() - 40 * DAY, calibFile: null, status: 'Live', key: randomKey(), by: 'Demo operator officer', t: now() - 200 * DAY, reviewBy: 'Demo inspector', reviewAt: now() - 199 * DAY, comment: '', firstData: now() - 198 * DAY, sample: true };
}
function randomKey() { var a = new Uint8Array(12); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (x, i) { a[i] = Math.floor(Math.random() * 256); }); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function siteById(id) { for (var i = 0; i < (S.sites || []).length; i++) { if (S.sites[i].id === id) { return S.sites[i]; } } return null; }
function mapXY(lat, lon) { var c = function (v) { return Math.max(0.05, Math.min(0.95, v)); }; return { x: c((lon - 25.9) / 2.8), y: c((-lat - 11.9) / 1.4) }; }

/* site record to operator record used by every screen */
function siteToOperator(s) {
  var xy = mapXY(s.lat, s.lon), lic = s.licence || {};
  return { id: s.id, name: s.name, company: s.company, town: s.town, x: xy.x, y: xy.y, stress: 0.2, lat: s.lat, lon: s.lon, river: s.river || 'Not stated', isNew: true,
    licence: { no: lic.no || 'Pending', type: lic.type || 'Effluent discharge licence', issued: lic.issued ? (lic.issued - S.created) / DAY : 0, expiry: lic.expiry ? (lic.expiry - S.created) / DAY : 0, conditions: lic.conditions || [] } };
}
function syncSites() {
  ensureStore();
  for (var i = OPERATORS.length - 1; i >= 0; i--) { var st = OPERATORS[i].isNew && siteById(OPERATORS[i].id); if (OPERATORS[i].isNew && (!st || st.status !== 'Active')) { OPERATORS.splice(i, 1); } }
  S.sites.forEach(function (s) {
    if (s.status !== 'Active') { return; }
    var o = siteToOperator(s), i = OPERATORS.map(function (x) { return x.id; }).indexOf(s.id);
    if (i < 0) { OPERATORS.push(o); } else { OPERATORS[i] = o; }
  });
}

/* site specific limits: an override from the EIS, otherwise the register default */
function pfor(p, op) { var o = op && S.siteLimits && S.siteLimits[op] && S.siteLimits[op][p.id]; return o ? Object.assign({}, p, o) : p; }

/* a live series only feeds the system when an approved sensor at that point reports it */
function deviceFor(op, pt, pm) { return (S.devices || []).filter(function (d) { return d.op === op && d.point === pt && d.params.indexOf(pm) >= 0 && (d.status === 'Live' || d.status === 'Offline'); })[0] || null; }
function liveFeed(op, pt, pm) { var d = deviceFor(op, pt, pm); return !!d && d.status === 'Live'; }
function health(op, pt, pm) {
  var d = deviceFor(op, pt, pm), s = series[skey(op, pt, pm)];
  if (!d) { return { t: 'No approved sensor', c: 'neutral' }; }
  if (d.status === 'Offline') { return { t: 'Offline, no data', c: 'bad' }; }
  if (s && s.stuck > 0) { return { t: 'Possible stuck probe', c: 'warn' }; }
  return { t: 'Online', c: 'ok' };
}
function addSeriesFor(op) {
  windows[op.id] = windows[op.id] || [];
  POINTS.forEach(function (pt) { pt.live.forEach(function (pm) {
    var k = skey(op.id, pt.id, pm); if (series[k]) { return; }
    var b = simBase(op, pt.id, pm);
    series[k] = { op: op.id, point: pt.id, param: pm, base: b, sd: SIM[pm].sd * (1 + op.stress), spike: null, values: [b], times: [now()], state: 'ok', n: 0, sum: 0, min: Infinity, max: -Infinity, exceed: 0, warn: 0 };
  }); });
}

/* ---------- onboarding ---------- */
function onboardSteps(s) {
  return [
    ['details', 'Site details from the operator', !!(s.name && s.town && s.lat && s.lon)],
    ['eis', 'Approved EIS uploaded', !!(s.eis && s.eis.file)],
    ['limits', 'Limit register checked against the EIS', !!s.limitsConfirmed],
    ['licence', 'Licence details entered', !!(s.licence && s.licence.no && s.licence.expiry)],
    ['schedule', 'Monitoring points and sampling schedule confirmed', !!s.scheduleConfirmed]
  ];
}
function onboardReady(s) { return onboardSteps(s).every(function (x) { return x[2]; }); }
function createSite(f, acctName) {
  var id = 'n' + (S.sites.length + 1), num = function (n) { return parseFloat(f[n]); };
  var site = { id: id, name: f.siteName, company: f.org, town: f.town, lat: num('lat'), lon: num('lon'), river: f.river || '', status: 'Onboarding', created: now(), requestedBy: acctName,
    eis: null, limitsConfirmed: null, licence: { no: '', type: 'Effluent discharge licence', issued: null, expiry: null, conditions: [] }, scheduleConfirmed: null,
    generated: ['Site record and map position', '3 standard monitoring points (tailings dam decant, final effluent outlet, downstream stream)', 'Limit register with ' + S.params.length + ' parameters at default values', 'Sampling schedule (30 days at the outlet and stream, 90 days at the dam)', 'Licence record to complete', 'Sensor slots for each continuous parameter'] };
  S.sites.push(site);
  S.siteLimits[id] = {};
  S.params.forEach(function (p) { S.siteLimits[id][p.id] = { min: p.min, max: p.max }; });
  logAct(SYS, id, 'New operator ' + site.name + ' registered by ' + acctName + '; site content generated and sent to ZEMA for onboarding');
  notify('Onboarding request', id, 'New operator awaiting onboarding: ' + site.name, site.company + ' registered ' + site.name + ', ' + site.town + '. Upload the approved EIS, check the limits and licence, then approve in Operator onboarding.', ['Email'], ['admin']);
  return site;
}
function approveSite(s, u) {
  s.status = 'Active'; s.approvedBy = who(u); s.approvedAt = now();
  syncSites();
  var op = opById(s.id);
  POINTS.forEach(function (pt) { S.schedule.push({ op: s.id, point: pt.id, freq: pt.id === 'dam' ? 90 : 30, last: now() }); });
  addSeriesFor(op);
  S.accounts.forEach(function (a) { if (a.op === s.id && a.status === 'Pending approval') { a.status = 'Active'; a.approvedBy = who(u); a.approvedAt = now(); logAct(u, s.id, 'Approved account ' + a.id + ' for ' + a.email + ' as operator, ' + s.name); } });
  logAct(u, s.id, 'Approved operator ' + s.name + ' after onboarding; added to the dashboards');
  notify('Onboarding approved', s.id, s.name + ' approved by ZEMA', 'Your mine is now in the compliance system and your account is active. Next, register each sensor with its calibration certificate.', ['Email'], ['operator']);
}
R.onboarding = function () {
  var h = '<h2 class="page">Operator onboarding</h2><p class="lead">New operators register their mine when they create an account. The system generates the site content. Complete each step, then approve: the mine joins the dashboards and its account is activated.</p>';
  var list = S.sites.slice().reverse();
  if (!list.length) { return h + '<div class="card"><p class="muted">No operators have registered a new mine yet.</p></div>'; }
  list.forEach(function (s) {
    var steps = onboardSteps(s), ready = onboardReady(s), acc = S.accounts.filter(function (a) { return a.op === s.id; })[0];
    h += '<div class="card mt"><h3>' + esc(s.name) + ', ' + esc(s.town) + ' ' + pill(s.status, s.status === 'Active' ? 'ok' : s.status === 'Rejected' ? 'bad' : 'warn') + '</h3>';
    h += '<p class="small muted">' + esc(s.company) + '. Registered ' + ftime(s.created) + ' by ' + esc(s.requestedBy) + (acc ? ' (' + esc(acc.email) + ', account ' + esc(acc.status.toLowerCase()) + ')' : '') + '. Position ' + s.lat + ', ' + s.lon + '.</p>';
    h += '<p class="small"><b>Generated automatically:</b> ' + esc(s.generated.join('; ')) + '.</p><table><tr><th>Step</th><th>Status</th><th class="no-print"></th></tr>';
    steps.forEach(function (x, i) {
      h += '<tr><td>' + (i + 1) + '. ' + esc(x[1]) + stepDetail(s, x[0]) + '</td><td>' + (x[2] ? pill('Done', 'ok') : pill('To do', 'warn')) + '</td><td class="no-print">' + (s.status === 'Onboarding' ? '<button class="btn small alt" data-onb="' + x[0] + ':' + s.id + '">' + (x[2] ? 'Edit' : 'Complete') + '</button>' : '') + '</td></tr>';
    });
    h += '</table>';
    if (s.status === 'Onboarding') {
      h += '<div class="bar mt no-print"><button class="btn" data-onbapprove="' + s.id + '"' + (ready ? '' : ' disabled title="Complete every step first"') + '>Approve operator and account</button><button class="btn alt" data-onbreject="' + s.id + '">Reject</button>' + (ready ? '' : '<span class="small muted">Approve unlocks when all five steps are done.</span>') + '</div>';
    } else if (s.status === 'Active') { h += '<p class="small muted mt">Approved ' + ftime(s.approvedAt) + ' by ' + esc(s.approvedBy) + '.</p>'; }
    else { h += '<p class="small muted mt">Rejected: ' + esc(s.rejectReason || '') + '</p>'; }
    h += '</div>';
  });
  return h;
};
function stepDetail(s, k) {
  var d = '';
  if (k === 'eis' && s.eis) { d = 'EIS ' + esc(s.eis.ref) + ', approved ' + fdate(s.eis.approved) + ', ' + fileLink(s.eis.file); }
  if (k === 'limits' && s.limitsConfirmed) { d = 'Confirmed ' + ftime(s.limitsConfirmed.at) + ' by ' + esc(s.limitsConfirmed.by) + '; ' + Object.keys(S.siteLimits[s.id] || {}).filter(function (pid) { var p = param(pid), o = S.siteLimits[s.id][pid]; return p && (o.min !== p.min || o.max !== p.max); }).length + ' limit(s) differ from the defaults'; }
  if (k === 'licence' && s.licence && s.licence.no) { d = 'Licence ' + esc(s.licence.no) + (s.licence.expiry ? ', expires ' + fdate(s.licence.expiry) : ''); }
  if (k === 'schedule' && s.scheduleConfirmed) { d = 'Confirmed ' + ftime(s.scheduleConfirmed.at); }
  return d ? '<div class="small muted">' + d + '</div>' : '';
}
function onboardForm(k, s) {
  var head = '<form id="mf" data-kind="onb-' + k + '" data-id="' + s.id + '">';
  if (k === 'details') {
    return ['Site details, ' + s.name, head + '<div class="form-grid">' + row('Mine or site name', '<input type="text" name="name" required value="' + esc(s.name) + '">') + row('Company', '<input type="text" name="company" required value="' + esc(s.company) + '">') + row('District or town', '<input type="text" name="town" required value="' + esc(s.town) + '">') + row('River catchment', '<input type="text" name="river" value="' + esc(s.river) + '">') + row('Latitude', '<input type="number" step="any" name="lat" required value="' + s.lat + '">') + row('Longitude', '<input type="number" step="any" name="lon" required value="' + s.lon + '">') + '</div>' + actionsFooter('Save details')];
  }
  if (k === 'eis') {
    var e = s.eis || {};
    return ['Approved EIS, ' + s.name, head + '<p class="small muted">Upload the Environmental Impact Statement as approved by ZEMA. Its conditions set the site limits and monitoring plan.</p><div class="form-grid">' + row('EIS reference number', '<input type="text" name="ref" required value="' + esc(e.ref || '') + '">') + row('Date approved', '<input type="date" name="approved" required value="' + (e.approved ? isoDate(e.approved) : '') + '">') + '</div>' + row('Approved EIS document (PDF, up to 2 MB)' + (e.file ? ', current: ' + e.file.name : ''), '<input type="file" name="file"' + (e.file ? '' : ' required') + '>') + actionsFooter('Save EIS')];
  }
  if (k === 'limits') {
    var lim = S.siteLimits[s.id] || {}, b = head + '<p class="small muted">Defaults from the limit register are filled in. Change any value to match the EIS conditions and licence, leave a box empty for no limit, then confirm.</p><table><tr><th>Parameter</th><th>Unit</th><th>Minimum</th><th>Maximum</th></tr>';
    S.params.forEach(function (p) { var o = lim[p.id] || { min: p.min, max: p.max }; b += '<tr><td>' + esc(p.label) + '</td><td>' + esc(p.unit) + '</td><td><input type="number" step="any" name="mn_' + p.id + '" value="' + (o.min === null ? '' : o.min) + '" style="width:90px"></td><td><input type="number" step="any" name="mx_' + p.id + '" value="' + (o.max === null ? '' : o.max) + '" style="width:90px"></td></tr>'; });
    return ['Limit register, ' + s.name, b + '</table><label class="small mt" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="confirm" required> I have checked these limits against the approved EIS and licence conditions</label>' + actionsFooter('Confirm limits')];
  }
  if (k === 'licence') {
    var l = s.licence || {};
    return ['Licence, ' + s.name, head + '<div class="form-grid">' + row('Licence number', '<input type="text" name="no" required value="' + esc(l.no || '') + '">') + row('Licence type', '<input type="text" name="type" required value="' + esc(l.type || 'Effluent discharge licence') + '">') + row('Issued', '<input type="date" name="issued" required value="' + (l.issued ? isoDate(l.issued) : isoDate(now())) + '">') + row('Expires', '<input type="date" name="expiry" required value="' + (l.expiry ? isoDate(l.expiry) : '') + '">') + '</div>' + row('Conditions, one per line', '<textarea name="conditions" rows="4">' + esc((l.conditions || []).join('\n') || 'Monitor pH, conductivity and turbidity continuously at the final effluent outlet\nSubmit a monthly monitoring report by the 10th of the following month\nSample heavy metals at the outlet and downstream point every 30 days') + '</textarea>') + actionsFooter('Save licence')];
  }
  return ['Monitoring points and schedule, ' + s.name, head + '<table><tr><th>Point</th><th>Continuous parameters</th><th>Laboratory sampling</th></tr>' + POINTS.map(function (pt) { return '<tr><td>' + esc(pt.code + ' ' + pt.name) + '</td><td>' + esc(pt.live.map(function (pm) { return param(pm).label; }).join(', ')) + '</td><td>Every ' + (pt.id === 'dam' ? 90 : 30) + ' days</td></tr>'; }).join('') + '</table><p class="small muted">Sensors for the continuous parameters are registered by the operator after approval and approved by ZEMA.</p>' + actionsFooter('Confirm points and schedule')];
}
function submitOnboard(kind, f, v, u, done, err) {
  var s = siteById(f.getAttribute('data-id')), k = kind.slice(4);
  if (k === 'details') { s.name = v('name'); s.company = v('company'); s.town = v('town'); s.river = v('river'); s.lat = parseFloat(v('lat')); s.lon = parseFloat(v('lon')); logAct(u, s.id, 'Updated site details for ' + s.name); return done(); }
  if (k === 'limits') {
    var lim = {}, bad = '';
    S.params.forEach(function (p) { var mn = v('mn_' + p.id), mx = v('mx_' + p.id); lim[p.id] = { min: mn === '' ? null : parseFloat(mn), max: mx === '' ? null : parseFloat(mx) }; if (lim[p.id].min !== null && lim[p.id].max !== null && lim[p.id].min > lim[p.id].max) { bad = p.label; } });
    if (bad) { return err(bad + ': the minimum is above the maximum.'); }
    S.siteLimits[s.id] = lim; s.limitsConfirmed = { by: who(u), at: now() }; logAct(u, s.id, 'Confirmed site limit register for ' + s.name + ' against the EIS'); return done();
  }
  if (k === 'licence') {
    var iss = parseDate(v('issued')), exp = parseDate(v('expiry'));
    if (exp <= iss) { return err('The expiry date must be after the issue date.'); }
    s.licence = { no: v('no'), type: v('type'), issued: iss, expiry: exp, conditions: lines(v('conditions')) }; logAct(u, s.id, 'Entered licence ' + v('no') + ' for ' + s.name); return done();
  }
  if (k === 'schedule') { s.scheduleConfirmed = { by: who(u), at: now() }; logAct(u, s.id, 'Confirmed monitoring points and sampling schedule for ' + s.name); return done(); }
  if (k === 'eis') {
    readFile(f.elements.file.files[0]).then(function (file) {
      if (!file && !(s.eis && s.eis.file)) { return err('Attach the approved EIS document.'); }
      s.eis = { ref: v('ref'), approved: parseDate(v('approved')), file: file || s.eis.file, by: who(u), at: now() };
      logAct(u, s.id, 'Uploaded approved EIS ' + v('ref') + ' for ' + s.name); done();
    }).catch(function (e) { err(e.message); });
  }
}

/* ---------- sensors ---------- */
function deviceHealthText(d) {
  if (d.status !== 'Live' && d.status !== 'Offline') { return '<span class="muted small">Not connected</span>'; }
  return d.params.map(function (pm) { var hh = health(d.op, d.point, pm); return pill(param(pm).label + ': ' + hh.t, hh.c); }).join(' ');
}
R.sensors = function () {
  var ops = ui.role === 'operator' ? [ui.op] : OPERATORS.filter(function (o) { return !ui.focus || o.id === ui.focus; }).map(function (o) { return o.id; });
  var list = S.devices.filter(function (d) { return ops.indexOf(d.op) >= 0; });
  var h = '<h2 class="page">Sensors and connections</h2><p class="lead">Continuous readings count only from sensors approved by ZEMA. 1. The operator registers each sensor with its calibration certificate. 2. ZEMA checks it against the sensor specifications and approves. 3. The operator connects it using the details shown. 4. The first reading makes it Live.</p>';
  h += ui.role === 'operator' ? '<div class="bar no-print"><button class="btn" data-open="device">Register a sensor</button></div>' : '';
  h += '<div class="card"><table><tr><th>Device</th><th>Point and parameters</th><th>Instrument</th><th>Connection</th><th>Status</th><th>Health</th><th class="no-print"></th></tr>';
  if (!list.length) { h += '<tr><td colspan="7" class="muted">No sensors registered yet.</td></tr>'; }
  list.forEach(function (d) {
    var b = '';
    if (ui.role === 'inspector' && d.status === 'Pending ZEMA approval') { b = '<button class="btn small" data-devapprove="' + d.id + '">Approve</button><button class="btn small alt" data-devreject="' + d.id + '">Reject</button>'; }
    if (ui.role === 'operator' && d.status !== 'Pending ZEMA approval' && d.status !== 'Rejected') { b = '<button class="btn small alt" data-devconnect="' + d.id + '">Connection details</button>'; }
    if (ui.role === 'operator' && d.status === 'Approved, awaiting first data') { b += '<button class="btn small" data-devtest="' + d.id + '">Send test reading</button>'; }
    if (ui.role === 'operator' && d.status === 'Live') { b += '<button class="btn small alt" data-devoff="' + d.id + '">Simulate offline</button>'; }
    if (ui.role === 'operator' && d.status === 'Offline') { b += '<button class="btn small" data-devon="' + d.id + '">Reconnect</button>'; }
    h += '<tr><td>' + esc(d.id) + sampleTag(d) + (ui.role === 'inspector' ? '<div class="small muted">' + esc(opName(d.op)) + '</div>' : '') + '</td><td>' + esc(ptName(d.point)) + '<div class="small muted">' + esc(d.params.map(function (pm) { return param(pm).label; }).join(', ')) + '</div></td><td class="small">' + esc(d.make + ' ' + d.model) + '<div class="muted">Serial ' + esc(d.serial) + ', calibrated ' + fdate(d.calibDate) + (d.calibFile ? ', ' + fileLink(d.calibFile) : '') + '</div></td><td class="small">' + esc(CONNECT[d.method].label) + (d.platform ? '<div class="muted">' + esc(d.platform) + '</div>' : '') + '</td><td>' +
      pill(d.status, d.status === 'Live' ? 'ok' : d.status === 'Rejected' || d.status === 'Offline' ? 'bad' : 'warn') + (d.comment ? '<div class="small muted">' + esc(d.comment) + '</div>' : '') + '</td><td>' + deviceHealthText(d) + '</td><td class="no-print">' + b + '</td></tr>';
  });
  return h + '</table></div>';
};
FORMS.device = function () {
  var pts = POINTS.map(function (pt) { return '<option value="' + pt.id + '">' + esc(pt.code + ' ' + pt.name) + '</option>'; }).join('');
  var pms = S.params.filter(function (p) { return p.kind === 'live'; }).map(function (p) { return '<label class="small" style="display:inline-flex;gap:4px;margin-right:12px"><input type="checkbox" name="pm_' + p.id + '"> ' + esc(p.label) + '</label>'; }).join('');
  return ['Register a sensor, ' + opName(ui.op), '<form id="mf" data-kind="device"><div class="form-grid">' + row('Monitoring point', '<select name="point">' + pts + '</select>') + row('Connection method', '<select name="method" id="dev-method">' + Object.keys(CONNECT).map(function (k) { return '<option value="' + k + '">' + esc(CONNECT[k].label) + '</option>'; }).join('') + '</select>') +
    row('Make', '<input type="text" name="make" required>') + row('Model', '<input type="text" name="model" required>') + row('Serial number', '<input type="text" name="serial" required>') + row('Date last calibrated', '<input type="date" name="calib" required value="' + isoDate(now()) + '">') + '</div>' +
    '<div id="dev-platform" style="display:none">' + row('IoT platform', '<select name="platform">' + PLATFORMS.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>') + '</div>' +
    row('Parameters measured (only those the point monitors continuously are accepted)', '<div>' + pms + '</div>') + row('Calibration certificate (PDF, up to 2 MB)', '<input type="file" name="file" required>') + '<p class="small muted">ZEMA checks the instrument against its sensor specifications before readings count.</p>' + actionsFooter('Send to ZEMA for approval')];
};
function submitDevice(f, v, u, done, err) {
  var pt = ptById(v('point')), pms = pt.live.filter(function (pm) { return f.elements['pm_' + pm] && f.elements['pm_' + pm].checked; });
  if (!pms.length) { return err('Tick at least one parameter that ' + pt.name + ' monitors continuously (' + pt.live.map(function (pm) { return param(pm).label; }).join(', ') + ').'); }
  readFile(f.elements.file.files[0]).then(function (file) {
    var d = { id: nextRef('DEV'), op: ui.op, point: pt.id, params: pms, make: v('make'), model: v('model'), serial: v('serial'), method: v('method'), platform: v('method') === 'Bridge' ? v('platform') : '', calibDate: parseDate(v('calib')), calibFile: file,
      status: 'Pending ZEMA approval', key: '', by: who(u), t: now(), reviewBy: '', reviewAt: null, comment: '', firstData: null };
    S.devices.push(d); notify('Sensor approval request', d.op, 'Sensor awaiting approval: ' + d.id + ', ' + opName(d.op), d.make + ' ' + d.model + ', serial ' + d.serial + ', at ' + pt.name + '. Check it against the ZEMA sensor specifications in Sensors.', ['Email'], ['zema']); logAct(u, d.op, 'Registered sensor ' + d.id + ' at ' + pt.name + ' (' + d.make + ' ' + d.model + '), sent to ZEMA for approval'); ui.tab = 'sensors'; done();
    flash('Sensor sent to ZEMA for approval. Connection details appear once it is approved.');
  }).catch(function (e) { err(e.message); });
}
function devById(id) { return S.devices.filter(function (d) { return d.id === id; })[0]; }
function connectionDetails(d) {
  var topic = 'ecm/' + d.op + '/' + d.point + '/' + d.id + '/readings', sample = '{"device": "' + d.id + '", "t": "2026-11-26T08:00:00Z", "readings": {' + d.params.map(function (pm) { return '"' + pm + '": ' + (pm === 'ph' ? '7.4' : pm === 'ec' ? '612' : pm === 'turb' ? '18' : '2.1'); }).join(', ') + '}}';
  var h = '<p class="small muted">' + esc(CONNECT[d.method].note) + ' Demonstration addresses: the real service comes with version 0.5. Keep the device key secret.</p><dl class="kv small">';
  if (d.method === 'MQTT') { h += '<dt>Broker</dt><dd>' + DEMO_HOST.mqtt + '</dd><dt>Client ID and user name</dt><dd>' + esc(d.id) + '</dd><dt>Password (device key)</dt><dd><code>' + esc(d.key) + '</code></dd><dt>Topic</dt><dd><code>' + esc(topic) + '</code></dd><dt>Interval</dt><dd>Every 5 minutes, or on change</dd>'; }
  if (d.method === 'HTTPS') { h += '<dt>Address</dt><dd>POST ' + DEMO_HOST.https + '</dd><dt>Header</dt><dd><code>X-Device-Key: ' + esc(d.key) + '</code></dd><dt>Interval</dt><dd>Every 5 minutes; send any missed readings with their times</dd>'; }
  if (d.method === 'Bridge') { h += '<dt>Platform</dt><dd>' + esc(d.platform) + '</dd><dt>Forward to</dt><dd>' + DEMO_HOST.https + ' with header <code>X-Device-Key: ' + esc(d.key) + '</code></dd><dt>How</dt><dd>' + esc(d.platform === 'ThingsBoard' ? 'Add a REST API call node to the device rule chain' : d.platform === 'AWS IoT Core' ? 'Add an IoT rule with an HTTPS action' : d.platform === 'Azure IoT Hub' ? 'Route device messages to an Azure Function that posts them' : 'Use the platform\'s webhook or HTTPS forwarding') + '</dd>'; }
  return h + '<dt>Message format</dt><dd><code>' + esc(sample) + '</code></dd></dl>';
}

/* ---------- site twin ---------- */
function pointState(op, pt) {
  var worst = 'none';
  pt.live.forEach(function (pm) {
    if (!deviceFor(op, pt.id, pm)) { return; }
    if (!liveFeed(op, pt.id, pm)) { worst = worst === 'breach' ? worst : 'offline'; return; }
    var s = series[skey(op, pt.id, pm)], st = s ? s.state : 'ok';
    if (st === 'breach') { worst = 'breach'; } else if (st === 'warn' && worst !== 'breach') { worst = 'warn'; } else if (worst === 'none') { worst = 'ok'; }
  });
  return worst;
}
var TWIN_POS = { dam: { x: 150, y: 120 }, out: { x: 400, y: 200 }, str: { x: 560, y: 286 } };
var TWIN_COL = { ok: '#1e7a46', warn: '#c98a00', breach: '#b3261e', offline: '#7a7f86', none: '#b8bdc3' };
function twinOpId() { return ui.role === 'operator' ? ui.op : (ui.focus || ui.twinOp || OPERATORS[0].id); }
function ptLatLon(op, pt) { return { lat: (op.lat + (pt.dLat || 0)).toFixed(5), lon: (op.lon + (pt.dLon || 0)).toFixed(5) }; }
R.twin = function () {
  var opId = twinOpId(), op = opById(opId), pt = ptById(ui.twinPt || 'out'), ll = ptLatLon(op, pt);
  var h = '<h2 class="page">Site twin</h2><p class="lead">The site on satellite imagery, linked to a live schematic. Each monitoring point is coloured by its latest reading and sensor health. Click a point to centre the satellite view on it and see its details.</p>';
  if (ui.role === 'inspector' && !ui.focus) { h += '<div class="bar no-print"><select id="twin-op">' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (o.id === opId ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select></div>'; }
  h += '<div class="card"><h3>Satellite view, ' + esc(pt.code + ' ' + pt.name) + '</h3><iframe title="Satellite imagery of ' + esc(op.name) + ' at ' + esc(pt.name) + '" src="https://maps.google.com/maps?q=' + ll.lat + ',' + ll.lon + '&t=k&z=16&output=embed" style="width:100%;height:340px;border:0;border-radius:6px" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>' +
    '<p class="small muted">Imagery: Google Maps, centred on ' + ll.lat + ', ' + ll.lon + '. Needs an internet connection. ' + (op.isNew ? 'Coordinates from the operator\'s registration; ZEMA confirms them on the first inspection.' : 'Demonstration coordinates; real points use surveyed GPS positions.') + ' <a href="https://www.google.com/maps/search/?api=1&query=' + ll.lat + ',' + ll.lon + '" target="_blank" rel="noopener">Open in Google Maps</a></p></div>';
  return h + '<div id="twin-live" class="mt">' + twinLive() + '</div>';
};
function twinLive() {
  var opId = twinOpId(), op = opById(opId), h = '';
  var svg = '<svg viewBox="0 0 760 360" width="100%" role="img" aria-label="Site schematic for ' + esc(op.name) + '"><rect x="1" y="1" width="758" height="358" rx="10" fill="#f4f7f5" stroke="#d9e0dc"/>';
  svg += '<path d="M40 330 C 200 300, 420 330, 560 285 S 720 250, 750 240" fill="none" stroke="#7fb3d5" stroke-width="16" stroke-linecap="round"/><text x="70" y="300" font-size="12" fill="#2d5f7f">River, flowing east</text>';
  svg += '<polygon points="60,60 260,50 280,180 70,200" fill="#d8cfbf" stroke="#9c8f78"/><text x="90" y="80" font-size="13" fill="#5b5040">Tailings storage facility</text>';
  svg += '<rect x="330" y="80" width="120" height="60" rx="4" fill="#e3e7ea" stroke="#9aa3ab"/><text x="352" y="115" font-size="12" fill="#444">Process plant</text>';
  svg += '<path d="M265 150 L 400 200" fill="none" stroke="#9aa3ab" stroke-width="5" stroke-dasharray="8 5"/><text x="300" y="200" font-size="11" fill="#555">Decant return</text><path d="M400 200 C 430 240, 470 280, 500 302" fill="none" stroke="#9aa3ab" stroke-width="5"/><text x="300" y="262" font-size="11" fill="#555">Effluent channel</text>';
  svg += '<text x="700" y="40" font-size="13" fill="#444">N</text><path d="M705 46 L 705 70" stroke="#444" stroke-width="2"/><path d="M699 54 L 705 44 L 711 54" fill="none" stroke="#444" stroke-width="2"/>';
  POINTS.forEach(function (pt) {
    var p = TWIN_POS[pt.id], st = pointState(opId, pt), sel = ui.twinPt === pt.id;
    var vals = pt.live.map(function (pm) { var s = series[skey(opId, pt.id, pm)], pp = param(pm); return liveFeed(opId, pt.id, pm) && s ? pp.label.replace('Electrical conductivity', 'EC') + ' ' + fmtVal(pp, s.values[s.values.length - 1]) : pp.label.replace('Electrical conductivity', 'EC') + ' no data'; });
    svg += '<g data-twin="' + pt.id + '" style="cursor:pointer"><circle cx="' + p.x + '" cy="' + p.y + '" r="' + (sel ? 17 : 14) + '" fill="' + TWIN_COL[st] + '" stroke="#fff" stroke-width="3"/>';
    svg += '<rect x="' + (p.x + 22) + '" y="' + (p.y - 30) + '" width="150" height="' + (18 + vals.length * 15) + '" rx="5" fill="#fff" stroke="#d9e0dc"/><text x="' + (p.x + 30) + '" y="' + (p.y - 15) + '" font-size="12" font-weight="bold" fill="#1d3b2a">' + esc(pt.code) + '</text>';
    vals.forEach(function (t, i) { svg += '<text x="' + (p.x + 30) + '" y="' + (p.y + i * 15) + '" font-size="11" fill="#333">' + esc(t) + '</text>'; });
    svg += '</g>';
  });
  svg += '</svg>';
  h += '<div class="card"><h3>Live schematic, ' + esc(op.name) + ', ' + esc(op.town) + '</h3>' + svg + '<p class="small muted">Green: within limits. Amber: early warning. Red: limit breach. Dark grey: sensor offline. Light grey: no approved sensor yet. Positions are schematic.</p></div>';
  var pt = ptById(ui.twinPt || 'out');
  h += '<div class="card mt"><h3>' + esc(pt.code + ' ' + pt.name) + '</h3><table><tr><th>Parameter</th><th>Latest</th><th>Site limit</th><th>Sensor</th><th>Health</th></tr>';
  pt.live.forEach(function (pm) {
    var d = deviceFor(opId, pt.id, pm), s = series[skey(opId, pt.id, pm)], p = pfor(param(pm), opId), hh = health(opId, pt.id, pm);
    h += '<tr><td>' + esc(p.label) + '</td><td class="nw">' + (liveFeed(opId, pt.id, pm) && s ? fmtVal(p, s.values[s.values.length - 1]) : '<span class="muted">No data</span>') + '</td><td class="nw">' + esc(limitText(p)) + '</td><td class="small">' + (d ? esc(d.id + ', ' + d.make + ' ' + d.model) : '<span class="muted">None approved</span>') + '</td><td>' + pill(hh.t, hh.c) + '</td></tr>';
  });
  var open = S.items.filter(function (it) { return it.op === opId && it.point === pt.id && it.status !== 'Closed'; }).length;
  var last = S.results.filter(function (r) { return r.op === opId && r.point === pt.id; })[0];
  return h + '</table><p class="small mt">Open items at this point: ' + open + '. Last field or laboratory result: ' + (last ? esc(last.id) + ', ' + fdate(last.sampled) + (last.breaches.length ? ', ' + last.breaches.length + ' breach(es)' : ', within limits') : 'none yet') + '.</p></div>';
};

/* ---------- pop up prompts after sign in ---------- */
function attentionPrompt() {
  var a = currentAccount(); if (!a) { return; }
  var lines = [], btns = [];
  if (a.role === 'inspector') {
    var onb = S.sites.filter(function (s) { return s.status === 'Onboarding'; }), devs = S.devices.filter(function (d) { return d.status === 'Pending ZEMA approval'; }), accs = S.accounts.filter(function (x) { return x.status === 'Pending approval' && !(siteById(x.op) && siteById(x.op).status === 'Onboarding'); });
    if (a.admin && onb.length) { lines.push(onb.length + ' new operator(s) awaiting onboarding: ' + onb.map(function (s) { return s.name; }).join(', ') + '. Upload the approved EIS, check the limits and licence, then approve.'); btns.push(['onboarding', 'Open onboarding']); }
    if (a.admin && accs.length) { lines.push(accs.length + ' account(s) awaiting approval.'); btns.push(['accounts', 'Open user accounts']); }
    if (devs.length) { lines.push(devs.length + ' sensor(s) awaiting ZEMA approval.'); btns.push(['sensors', 'Open sensors']); }
  } else {
    var mine = S.devices.filter(function (d) { return d.op === a.op; });
    if (!mine.some(function (d) { return d.status === 'Live'; })) { lines.push('Welcome. Your site is approved. Next, register each sensor with its calibration certificate. ZEMA approves it, then you connect it using the details shown, and live readings start.'); btns.push(['sensors', 'Register sensors']); }
    var ready = mine.filter(function (d) { return d.status === 'Approved, awaiting first data'; });
    if (ready.length) { lines.push(ready.length + ' sensor(s) approved by ZEMA and ready to connect.'); btns.push(['sensors', 'Open sensors']); }
    if (mine.some(function (d) { return d.status === 'Offline'; })) { lines.push('A sensor is offline. Its readings are missing from the record.'); btns.push(['sensors', 'Open sensors']); }
  }
  if (!lines.length) { return; }
  var seen = {}; btns = btns.filter(function (b) { if (seen[b[0]]) { return false; } seen[b[0]] = 1; return true; });
  openModal('Needs your attention', lines.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '<div class="form-actions">' + btns.map(function (b) { return '<button type="button" class="btn" data-go="' + b[0] + '">' + esc(b[1]) + '</button>'; }).join('') + '<button type="button" class="btn alt" data-cancel="1">Later</button></div>');
}
