/* ClearStream, Zambia. Prototype v0.2 application. */
(function () {
'use strict';

/* ---------------- helpers ---------------- */
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function pad(n) { return (n < 10 ? '0' : '') + n; }
function fdate(t) { if (!t) { return ''; } var d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
function ftime(t) { if (!t) { return ''; } var d = new Date(t); return fdate(t) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function fclock(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
function isoDate(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function isoLocal(t) { var d = new Date(t); return isoDate(t) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function parseDate(v) { if (!v) { return null; } var t = Date.parse(v.length === 10 ? v + 'T12:00' : v); return isNaN(t) ? null : t; }
function opById(id) { for (var i = 0; i < OPERATORS.length; i++) { if (OPERATORS[i].id === id) { return OPERATORS[i]; } } var st = typeof S !== 'undefined' && S && S.sites ? S.sites.filter(function (x) { return x.id === id; })[0] : null; return st ? siteToOperator(st) : null; }
function opName(id) { var o = opById(id); return o ? o.name : 'Not linked to an operator'; }
function ptById(id) { for (var i = 0; i < POINTS.length; i++) { if (POINTS[i].id === id) { return POINTS[i]; } } return null; }
function ptName(id) { var p = ptById(id); return p ? p.name : ''; }
function pill(t, c) { return '<span class="pill ' + c + '">' + esc(t) + '</span>'; }
function sampleTag(r) { return r && r.sample ? ' ' + pill('Sample record', 'sample') : ''; }
function now() { return Date.now(); }

/* ---------------- store ---------------- */
var S, storageOk = true, storageMsg = '';
function save() {
  try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(S)); storageOk = true; }
  catch (e) { storageOk = false; storageMsg = 'Browser storage is full or blocked. New entries are kept only until the page is closed. Remove large files or use Reset demo.'; }
}
function load() {
  try { var raw = localStorage.getItem(CONFIG.storageKey); if (raw) { S = JSON.parse(raw); if (S && S.v === 3) { return false; } } } catch (e) { /* ignore */ }
  S = buildSeed(now());
  return true;
}
function nextRef(prefix) { S.seq += 1; return prefix + '-' + String(S.seq).padStart(4, '0'); }
function params(kind) { return S.params.filter(function (p) { return !kind || p.kind === kind; }); }
function param(id) { for (var i = 0; i < S.params.length; i++) { if (S.params[i].id === id) { return S.params[i]; } } return null; }
function unitOf(p) { return p.unit ? ' ' + p.unit : ''; }
function fmtVal(p, v) { return v == null || v === '' ? '' : Number(v).toFixed(p.dec) + unitOf(p); }
function within(p, v) { if (p.min !== null && v < p.min) { return false; } if (p.max !== null && v > p.max) { return false; } return true; }
function limitText(p) {
  var u = unitOf(p);
  if (p.min !== null && p.max !== null) { return p.min + ' to ' + p.max + u; }
  if (p.max !== null) { return 'max ' + p.max + u; }
  if (p.min !== null) { return 'min ' + p.min + u; }
  return 'no limit set';
}
function who(u) { return u.name + (u.position ? ', ' + u.position : '') + (u.staff ? ' (' + u.staff + ')' : ''); }

function logAct(u, op, text, t) {
  S.log.unshift({ t: t || now(), role: u.role, name: who(u), op: op || '', text: text });
  if (S.log.length > 800) { S.log.length = 800; }
}

/* ---------------- action items ---------------- */
function addItem(o, u, t) {
  var it = {
    id: nextRef('ACT'), op: o.op, origin: o.origin, level: o.level, point: o.point || '', param: o.param || '', value: o.value == null ? null : o.value,
    text: o.text, link: o.link || '', t: t, due: o.due, status: 'Open', ackAt: null, ackBy: '', action: '', actionAt: null, actionBy: '',
    closedAt: null, closedBy: '', active: !!o.active, inCount: 0, by: u ? who(u) : 'System', sample: !!o.sample, noticeType: o.noticeType || '', response: ''
  };
  S.items.unshift(it);
  alertItem(it);
  return it;
}
function itemById(id) { for (var i = 0; i < S.items.length; i++) { if (S.items[i].id === id) { return S.items[i]; } } return null; }
function overdue(it) { return it.status !== 'Closed' && it.due && now() > it.due; }
function itemStatusPill(it) {
  if (it.status === 'Closed') { return pill('Closed', 'ok'); }
  var p = pill(it.status, it.status === 'Open' ? 'bad' : 'warn');
  return overdue(it) ? p + ' ' + pill('Overdue', 'bad') : p;
}

var api = {
  addResult: function (r, u, t, sample) {
    var mode = r.mode || 'Laboratory', byRole = r.byRole || 'operator';
    var rec = { id: nextRef(mode === 'Field' ? 'FLD' : 'LAB'), mode: mode, byRole: byRole, op: r.op, point: r.point, lab: r.lab || '', accr: r.accr || '', instrument: r.instrument || '', calib: r.calib || null, sampleId: r.sampleId, sampled: r.sampled, analysed: r.analysed || null,
      method: r.method || 'Not stated', notes: r.notes || '', file: r.file || null, values: r.values, t: t, by: who(u), status: byRole === 'inspector' ? 'Recorded by ZEMA' : 'Submitted', comment: '', reviewBy: '', reviewAt: null, breaches: [], sample: !!sample };
    var origin = byRole === 'inspector' ? 'ZEMA sampling' : mode === 'Field' ? 'Field result' : 'Laboratory result';
    Object.keys(r.values).forEach(function (pid) {
      var p = param(pid); if (!p) { return; } p = pfor(p, r.op);
      if (!within(p, r.values[pid])) {
        rec.breaches.push(pid);
        addItem({ op: r.op, origin: origin, level: 'Limit breach', point: r.point, param: pid, value: r.values[pid], link: rec.id,
          text: p.label + ' ' + fmtVal(p, r.values[pid]) + ' against ' + limitText(p) + ' in sample ' + r.sampleId, due: t + CONFIG.dueDays['Limit breach'] * DAY, sample: sample }, null, t);
      }
    });
    S.results.unshift(rec);
    if (mode === 'Laboratory' && byRole === 'operator') { S.schedule.forEach(function (s) { if (s.op === r.op && s.point === r.point && (!s.last || r.sampled > s.last)) { s.last = r.sampled; } }); }
    logAct(u, r.op, (byRole === 'inspector' ? 'ZEMA recorded ' : 'Submitted ') + mode.toLowerCase() + ' monitoring result ' + rec.id + ' for ' + ptName(r.point) + (rec.breaches.length ? ' with ' + rec.breaches.length + ' limit breach(es)' : ', all within limits'), t);
    return rec;
  },
  addDoc: function (d, u, t, sample) {
    var rec = { id: nextRef('DOC'), op: d.op, role: d.role, title: d.title, type: d.type, period: d.period, notes: d.notes || '', file: d.file || null,
      t: t, by: who(u), status: d.role === 'operator' ? 'Submitted' : 'Issued', comment: '', reviewBy: '', reviewAt: null, sample: !!sample };
    S.docs.unshift(rec);
    (d.suggestions || []).forEach(function (txt) {
      addItem({ op: d.op, origin: 'Regulator report', level: 'Required action', text: txt, link: rec.id, due: t + (d.dueDays || 14) * DAY, sample: sample }, u, t);
    });
    logAct(u, d.op, (d.role === 'operator' ? 'Submitted ' : 'Issued ') + d.type.toLowerCase() + ' ' + rec.id + ': ' + d.title + (d.suggestions && d.suggestions.length ? ', with ' + d.suggestions.length + ' required action(s)' : ''), t);
    return rec;
  },
  addInspection: function (o, u, t, sample) {
    var rec = { id: nextRef('INS'), op: o.op, date: o.date, findings: o.findings, photos: o.photos || [], file: o.file || null, t: t, by: who(u), sample: !!sample, actions: [] };
    (o.suggestions || []).forEach(function (txt) {
      var it = addItem({ op: o.op, origin: 'Inspection', level: 'Required action', text: txt, link: rec.id, due: t + (o.dueDays || 14) * DAY, sample: sample }, u, t);
      rec.actions.push(it.id);
    });
    S.inspections.unshift(rec);
    logAct(u, o.op, 'Recorded inspection ' + rec.id + ' with ' + rec.actions.length + ' required action(s)', t);
    return rec;
  },
  addNotice: function (o, u, t, sample) {
    var it = addItem({ op: o.op, origin: 'Compliance notice', level: 'Required action', noticeType: o.type, text: o.text, due: o.deadline, sample: sample }, u, t);
    logAct(u, o.op, 'Issued ' + o.type.toLowerCase() + ' ' + it.id + ', deadline ' + fdate(o.deadline), t);
    return it;
  },
  addIncident: function (o, u, t, sample) {
    var rec = { id: nextRef('INC'), op: o.op, point: o.point, kind: o.kind, occurred: o.occurred, desc: o.desc, immediate: o.immediate, photos: o.photos || [],
      t: t, by: who(u), status: 'Reported', ackBy: '', ackAt: null, note: '', sample: !!sample };
    S.incidents.unshift(rec);
    if (!sample) { notify('Incident', o.op, 'Incident at ' + opName(o.op) + ': ' + o.kind, rec.id + ' at ' + ptName(o.point) + '. ' + o.desc + ' Immediate action: ' + o.immediate, ['SMS', 'Email'], ['zema']); }
    addItem({ op: o.op, origin: 'Incident', level: 'Required action', point: o.point, link: rec.id, text: 'Submit an investigation report for incident ' + rec.id + ' (' + o.kind.toLowerCase() + ')', due: t + CONFIG.dueDays.Incident * DAY, sample: sample }, null, t);
    logAct(u, o.op, 'Reported incident ' + rec.id + ': ' + o.kind, t);
    return rec;
  },
  addComplaint: function (o, t, sample) {
    var rec = { id: nextRef('CMP'), name: o.name || 'Anonymous', contact: o.contact || '', op: o.op || '', location: o.location, desc: o.desc, photos: o.photos || [], t: t,
      status: 'Received', note: '', noteBy: '', noteAt: null, sample: !!sample };
    S.complaints.unshift(rec);
    if (!sample) { notify('Community concern', o.op || '', 'Community concern at ' + o.location, rec.id + ': ' + o.desc, ['SMS', 'Email'], ['zema']); }
    logAct({ role: 'community', name: rec.name }, o.op, 'Submitted community concern ' + rec.id + ' at ' + o.location, t);
    return rec;
  }
};

/* ---------------- live simulation ---------------- */
var series = {};
var HIST = 90, WIN = 300;
var windows = {};
function skey(op, pt, pm) { return op + '|' + pt + '|' + pm; }
var seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function gauss() { var u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function simBase(op, pt, pm) {
  var p = param(pm), sm = SIM[pm];
  var base = pm === 'ec' ? ptById(pt).baseline * 1.05 : sm.base;
  var edge = p.max !== null ? (pm === 'ec' ? ptById(pt).baseline * CONFIG.warnFactor : p.max) : p.min;
  return base + op.stress * 0.5 * (edge - base);
}
function initSeries() {
  OPERATORS.forEach(function (op) {
    windows[op.id] = [];
    POINTS.forEach(function (pt) {
      pt.live.forEach(function (pm) {
        var b = simBase(op, pt.id, pm);
        series[skey(op.id, pt.id, pm)] = { op: op.id, point: pt.id, param: pm, base: b, sd: SIM[pm].sd * (1 + op.stress), spike: null, values: [b], times: [now()], state: 'ok', n: 0, sum: 0, min: Infinity, max: -Infinity, exceed: 0, warn: 0 };
      });
    });
  });
}
function startSpike(s) {
  var p = param(s.param);
  var target;
  if (s.param === 'ph') { target = rnd() < 0.5 ? p.max + 0.9 : p.min - 0.9; }
  else if (s.param === 'free') { target = p.min - 0.5; }
  else { target = p.max + SIM[s.param].span; }
  s.spike = { left: 6 + Math.floor(rnd() * 6), target: target };
}
function nextVal(s, op) {
  var v = s.values[s.values.length - 1];
  if (s.stuck > 0) { s.stuck -= 1; return v; }
  if (!s.spike && rnd() < 0.0035 * (0.4 + op.stress * 2)) { startSpike(s); }
  if (s.spike) { v += (s.spike.target - v) * 0.4 + gauss() * s.sd * 0.5; s.spike.left -= 1; if (s.spike.left <= 0) { s.spike = null; } }
  else { v += (s.base - v) * 0.3 + gauss() * s.sd; }
  if (s.param === 'ph') { v = Math.min(14, Math.max(0, v)); } else if (s.param === 'free') { v = Math.max(0.2, v); } else { v = Math.max(0, v); }
  return Math.round(v * 1000) / 1000;
}
function liveState(s, v) {
  var p = pfor(param(s.param), s.op);
  if (!within(p, v)) { return 'breach'; }
  if (s.param === 'ec' && v > ptById(s.point).baseline * CONFIG.warnFactor) { return 'warn'; }
  return 'ok';
}
var openLive = {};
function rebuildOpenLive() {
  openLive = {};
  S.items.forEach(function (it) { if (it.origin === 'Live reading' && it.status !== 'Closed') { openLive[skey(it.op, it.point, it.param) + '|' + it.level] = it; } });
}
function ingest(s, v, t) {
  s.values.push(v); s.times.push(t);
  if (s.values.length > HIST) { s.values.shift(); s.times.shift(); }
  var st = liveState(s, v); s.state = st;
  s.n += 1; s.sum += v; if (v < s.min) { s.min = v; } if (v > s.max) { s.max = v; }
  if (st === 'breach') { s.exceed += 1; } if (st === 'warn') { s.warn += 1; }
  var w = windows[s.op]; w.push(st !== 'breach'); if (w.length > WIN) { w.shift(); }
  var p = param(s.param);
  ['Early warning', 'Limit breach'].forEach(function (level) {
    var k = skey(s.op, s.point, s.param) + '|' + level, it = openLive[k];
    var hit = !warmup && (level === 'Limit breach' ? st === 'breach' : st === 'warn');
    if (hit) {
      if (!it) {
        var txt = level === 'Limit breach' ? p.label + ' outside licence limit (' + limitText(p) + '). Investigate and take corrective action.'
          : 'Conductivity above ' + CONFIG.warnFactor + ' times the station baseline (' + ptById(s.point).baseline + ' µS/cm). Take a laboratory sample and check pH, sulphate and turbidity.';
        it = addItem({ op: s.op, origin: 'Live reading', level: level, point: s.point, param: s.param, value: v, active: true, text: txt, due: t + CONFIG.dueDays[level] * DAY }, null, t);
        openLive[k] = it; dirty = true;
        logAct({ role: 'system', name: 'Monitoring system' }, s.op, level + ' ' + it.id + ': ' + p.label + ' ' + fmtVal(p, v) + ' at ' + ptName(s.point), t);
      } else {
        it.active = true; it.inCount = 0;
        var worse = s.param === 'free' || (s.param === 'ph' && v < p.min) ? v < it.value : v > it.value;
        if (worse) { it.value = v; }
      }
    } else if (it && it.active) {
      it.inCount += 1;
      if (it.inCount >= 3) { it.active = false; dirty = true; }
    }
    if (it && it.status === 'Action logged' && !it.active) { closeItem(it, { role: 'system', name: 'Monitoring system' }, 'Readings back within range after the logged action'); delete openLive[k]; }
  });
}
var dirty = false, warmup = false;
function tick(t) {
  OPERATORS.forEach(function (op) {
    POINTS.forEach(function (pt) {
      pt.live.forEach(function (pm) { if (!liveFeed(op.id, pt.id, pm)) { return; } var s = series[skey(op.id, pt.id, pm)]; if (s) { ingest(s, nextVal(s, op), t); } });
    });
  });
}
function score(opId) { var w = windows[opId]; if (!w.length) { return 100; } var ok = 0; w.forEach(function (x) { if (x) { ok += 1; } }); return 100 * ok / w.length; }

/* ---------------- item workflow ---------------- */
function closeItem(it, u, note) {
  it.status = 'Closed'; it.closedAt = now(); it.closedBy = who(u);
  if (note) { it.response = it.response ? it.response : ''; it.closeNote = note; }
  logAct(u, it.op, 'Closed ' + it.id + (note ? ': ' + note : ''));
  dirty = true;
}

/* ---------------- UI state ---------------- */
var ui = { auth: 'signin', role: 'operator', op: 'c', tab: '', sel: 'c|out|ec', paused: false, f: {}, repOp: 'c', focus: '' };
function user() {
  var a = currentAccount();
  if (!a) { return { role: 'community', name: 'Community member' }; }
  return { role: a.role, name: a.name, position: a.position, staff: a.staff, op: a.op };
}
var TABS = {
  operator: [['dashboard', 'Live dashboard'], ['impact', 'Impact dashboard'], ['readings', 'My readings'], ['climate', 'Climate risk'], ['freeboard', 'Freeboard forecast'], ['timers', 'Acknowledgement timers'], ['replay', 'Spill replay'], ['gaps', 'Gaps and action queue'], ['zemareturn', 'Monthly return export'], ['opendata', 'Open data and API'], ['alerts', 'Community alerts'], ['modelcard', 'Model card and evidence'], ['sdg', 'Sustainability and SDGs'], ['lab', 'Monitoring results'], ['field', 'Field mode'], ['ai', 'AI insights'], ['twin', 'Site twin'], ['sensors', 'Sensors'], ['actions', 'Actions'], ['monthly', 'Monthly report'], ['docs', 'Reports'], ['incidents', 'Incidents'], ['notices', 'Notices'], ['schedule', 'Sampling schedule'], ['licence', 'Licence'], ['limits', 'Limit register'], ['report', 'Compliance report'], ['outbox', 'Alerts outbox'], ['log', 'Activity log']],
  inspector: [['map', 'Map'], ['overview', 'Overview'], ['actions', 'Actions'], ['lab', 'Monitoring results'], ['field', 'Field mode'], ['ai', 'AI insights'], ['twin', 'Site twin'], ['sensors', 'Sensors'], ['monthly', 'Monthly report'], ['priority', 'Inspection priority'], ['impact', 'Impact dashboard'], ['readings', 'My readings'], ['climate', 'Climate risk'], ['freeboard', 'Freeboard forecast'], ['timers', 'Acknowledgement timers'], ['replay', 'Spill replay'], ['gaps', 'Gaps and action queue'], ['zemareturn', 'Monthly return export'], ['opendata', 'Open data and API'], ['publicpage', 'Public river page'], ['alerts', 'Community alerts'], ['modelcard', 'Model card and evidence'], ['sdg', 'Sustainability and SDGs'], ['docs', 'Reports'], ['inspections', 'Inspections'], ['notices', 'Notices'], ['incidents', 'Incidents'], ['complaints', 'Complaints'], ['schedule', 'Sampling schedule'], ['licence', 'Licences'], ['limits', 'Limit register'], ['report', 'Compliance report'], ['outbox', 'Alerts outbox'], ['log', 'Activity log']],
  community: [['concern', 'Report a concern']]
};

/* ---------------- filters ---------------- */
function fstate(tab) { if (!ui.f[tab]) { ui.f[tab] = { op: '', status: '', q: '' }; } return ui.f[tab]; }
function filterBar(tab, statuses, showOp) {
  var f = fstate(tab), h = '<div class="bar no-print">';
  if (showOp) { h += '<select data-f="op" data-tab="' + tab + '"><option value="">All operators</option>' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (f.op === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select>'; }
  if (statuses) { h += '<select data-f="status" data-tab="' + tab + '"><option value="">All statuses</option>' + statuses.map(function (s) { return '<option' + (f.status === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>'; }
  h += '<input type="text" data-f="q" data-tab="' + tab + '" placeholder="Search text" value="' + esc(f.q) + '" size="22">';
  return h;
}
function applyF(tab, list, statusFn, textFn) {
  var f = fstate(tab), q = f.q.toLowerCase();
  return list.filter(function (r) {
    if (ui.role === 'operator' && r.op !== undefined && r.op !== ui.op) { return false; }
    if (f.op && r.op !== f.op) { return false; }
    if (!f.op && ui.role === 'inspector' && ui.focus && r.op !== undefined && r.op !== ui.focus) { return false; }
    if (f.status && statusFn(r) !== f.status) { return false; }
    if (q && textFn(r).toLowerCase().indexOf(q) < 0) { return false; }
    return true;
  });
}

/* ---------------- render ---------------- */
function render() {
  $('clock').textContent = fclock(now());
  $('storage-note').innerHTML = storageOk ? '' : '<div class="note">' + esc(storageMsg) + '</div>';
  var acct = currentAccount();
  document.body.classList.toggle('signed-out', !acct);
  if (!acct) { session = null; renderNav(); $('main').innerHTML = R.auth(); return; }
  ui.role = acct.role; if (acct.role === 'operator') { ui.op = acct.op; }
  if (!ui.tab || !tabsFor(acct).some(function (x) { return x[0] === ui.tab; })) { ui.tab = tabsFor(acct)[0][0]; }
  renderNav();
  var fn = R[ui.tab]; $('main').innerHTML = fn ? fn() : '';
  if (ui.tab === 'dashboard') { drawChart(); }
  if (ui.prompt) { ui.prompt = false; attentionPrompt(); }
}
function counts() {
  var c = { actions: 0, notices: 0, incidents: 0, complaints: 0, lab: 0, docs: 0 };
  S.items.forEach(function (it) {
    if (ui.role === 'operator' && it.op !== ui.op) { return; }
    if (it.status === 'Open' || overdue(it)) { c.actions += 1; }
    if (it.origin === 'Compliance notice' && it.status !== 'Closed') { c.notices += 1; }
  });
  S.incidents.forEach(function (r) { if (r.status === 'Reported' && (ui.role !== 'operator' || r.op === ui.op)) { c.incidents += 1; } });
  S.complaints.forEach(function (r) { if (r.status === 'Received') { c.complaints += 1; } });
  if (ui.role === 'inspector') {
    S.results.forEach(function (r) { if (r.status === 'Submitted') { c.lab += 1; } });
    S.docs.forEach(function (r) { if (r.status === 'Submitted') { c.docs += 1; } });
  }
  return c;
}
function tabsFor(a) { var t = TABS[a.role].slice(); if (a.admin) { t.push(['onboarding', 'Operator onboarding']); t.push(['accounts', 'User accounts']); t.push(['bin', 'Deleted records']); } return t; }
function renderNav() {
  var acct = currentAccount();
  $('signed-in').style.display = acct ? '' : 'none';
  $('signed-out').style.display = acct ? 'none' : '';
  if (!acct) { $('tabs').innerHTML = ''; $('tabs').style.display = 'none'; return; }
  $('tabs').style.display = '';
  var c = counts();
  c.accounts = S.accounts.filter(function (x) { return x.status === 'Pending approval' && !(siteById(x.op) && siteById(x.op).status === 'Onboarding'); }).length;
  c.onboarding = S.sites.filter(function (x) { return x.status === 'Onboarding'; }).length;
  c.sensors = S.devices.filter(function (d) { return ui.role === 'inspector' ? d.status === 'Pending ZEMA approval' : d.op === ui.op && (d.status === 'Approved, awaiting first data' || d.status === 'Offline'); }).length;
  $('tabs').innerHTML = tabsFor(acct).map(function (t) {
    var n = c[t[0]] || 0;
    return '<button data-tab="' + t[0] + '" class="' + (ui.tab === t[0] ? 'active' : '') + '">' + esc(t[1]) + (n ? '<span class="cnt">' + n + '</span>' : '') + '</button>';
  }).join('') + quickMenu();
  $('focus-wrap').style.display = ui.role === 'inspector' ? '' : 'none';
  $('who').textContent = acct.name + (acct.role === 'inspector' ? ' (' + (acct.admin ? 'ZEMA administrator' : 'ZEMA inspector') + ')' : ' (' + opName(acct.op) + ')');
}
var QUICK = {
  operator: [['lab', 'Monitoring results'], ['doc-op', 'Report upload'], ['incident', 'Incident report']],
  inspector: [['lab', 'Monitoring results'], ['inspection', 'Inspection'], ['doc-ins', 'Report upload'], ['notice', 'Notice or order'], ['param', 'Parameter and limit']],
  community: []
};
function quickMenu() {
  var q = QUICK[ui.role]; if (!q.length) { return ''; }
  return '<span style="margin-left:auto;padding:6px 0"><select id="quick" aria-label="Create new"><option value="">+ New ...</option>' + q.map(function (x) { return '<option value="' + x[0] + '">' + esc(x[1]) + '</option>'; }).join('') + '</select></span>';
}
function kpi(v, l, bad) { return '<div class="kpi"><div class="v' + (bad ? ' bad' : '') + '">' + v + '</div><div class="l">' + esc(l) + '</div></div>'; }
function opStats(id) {
  var r = { open: 0, overdue: 0, warn: 0, breach: 0, incidents: 0, schedOver: 0 };
  S.items.forEach(function (it) { if (it.op !== id || it.status === 'Closed') { return; } r.open += 1; if (overdue(it)) { r.overdue += 1; } if (it.level === 'Early warning') { r.warn += 1; } if (it.level === 'Limit breach') { r.breach += 1; } });
  S.incidents.forEach(function (x) { if (x.op === id && x.status !== 'Closed') { r.incidents += 1; } });
  S.schedule.forEach(function (s) { if (s.op === id && now() > s.last + s.freq * DAY) { r.schedOver += 1; } });
  return r;
}
function licStatus(op) {
  var exp = S.created + op.licence.expiry * DAY, days = Math.round((exp - now()) / DAY);
  if (days < 0) { return { p: pill('Expired', 'bad'), days: days, exp: exp }; }
  if (days <= 90) { return { p: pill('Expires in ' + days + ' days', 'warn'), days: days, exp: exp }; }
  return { p: pill('Valid', 'ok'), days: days, exp: exp };
}

var R = {};
R.dashboard = function () {
  var op = opById(ui.op), st = opStats(op.id);
  var h = '<h2 class="page">' + esc(op.name) + ', ' + esc(op.town) + '</h2><p class="lead">' + esc(op.company) + '. Licence ' + esc(op.licence.no) + '. Live probe readings every 3 seconds (simulated).</p>';
  h += '<div class="bar no-print"><button class="btn alt" id="pause-btn">' + (ui.paused ? 'Resume feed' : 'Pause feed') + '</button><button class="btn alt" id="breach-btn">Simulate a breach</button><button class="btn" data-open="lab">Submit monitoring results</button><button class="btn alt" data-go="twin">Site twin</button><button class="btn alt" data-go="ai">AI insights: ' + aiCount(op.id) + ' signal' + (aiCount(op.id) === 1 ? '' : 's') + '</button><button class="btn alt" data-open="incident">Report an incident</button></div>';
  h += '<div class="kpis">' + kpi(score(op.id).toFixed(1) + '%', 'Live readings within limits, recent window') + kpi(st.warn, 'Open early warnings', st.warn > 0) + kpi(st.breach, 'Open limit breaches', st.breach > 0) + kpi(st.overdue, 'Overdue actions', st.overdue > 0) + kpi(st.schedOver, 'Overdue laboratory samples', st.schedOver > 0) + '</div>';
  h += '<div class="grid">';
  POINTS.forEach(function (pt) {
    h += '<div class="card"><h3>' + esc(pt.name) + ' <span class="muted small">' + esc(pt.code) + '</span></h3><table><tr><th>Parameter</th><th>Reading</th><th>Limit</th><th>Status</th></tr>';
    pt.live.forEach(function (pm) {
      var s = series[skey(op.id, pt.id, pm)], p = pfor(param(pm), op.id), v = s.values[s.values.length - 1], k = skey(op.id, pt.id, pm), on = liveFeed(op.id, pt.id, pm), hh = health(op.id, pt.id, pm);
      var stp = !on ? pill(hh.t, hh.c) : s.state === 'breach' ? pill('Limit breach', 'bad') : s.state === 'warn' ? pill('Early warning', 'warn') : pill('Within limit', 'ok');
      h += '<tr class="pick' + (ui.sel === k ? ' sel' : '') + '" data-series="' + k + '"><td>' + esc(p.label) + '</td><td class="nw">' + (on ? fmtVal(p, v) : '<span class="muted">No data</span>') + '</td><td class="nw">' + esc(limitText(p)) + '</td><td>' + stp + '</td></tr>';
    });
    h += '</table></div>';
  });
  h += '</div>';
  var s = series[ui.sel];
  if (s && s.op === op.id) {
    var p = param(s.param);
    h += '<div class="card mt"><h3>' + esc(ptName(s.point)) + ', ' + esc(p.label) + (p.unit ? ' (' + esc(p.unit) + ')' : '') + '</h3><canvas id="chart" role="img" aria-label="Trend of the last 90 readings with limit lines"></canvas><p class="small muted">Blue line: readings. Red dashed line: licence limit. Amber dashed line: early warning level (conductivity only).</p></div>';
  }
  h += '<div class="card mt"><h3>Open items for this operator</h3>' + itemsTable(S.items.filter(function (it) { return it.op === op.id && it.status !== 'Closed'; }).slice(0, 12), false) + '</div>';
  return h;
};
function drawChart() {
  var c = $('chart'); if (!c) { return; }
  var s = series[ui.sel], p = param(s.param), vals = s.values;
  var dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (!w || vals.length < 2) { return; }
  c.width = w * dpr; c.height = h * dpr;
  var g = c.getContext('2d'); g.scale(dpr, dpr);
  var font = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var warnLine = s.param === 'ec' ? ptById(s.point).baseline * CONFIG.warnFactor : null;
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  [p.min, p.max, warnLine].forEach(function (x) { if (x !== null) { lo = Math.min(lo, x); hi = Math.max(hi, x); } });
  var span = (hi - lo) || 1; lo -= span * 0.12; hi += span * 0.12;
  var L = 60, Rr = 14, T = 12, B = 26;
  var X = function (i) { return L + (w - L - Rr) * i / (vals.length - 1); };
  var Y = function (v) { return T + (h - T - B) * (1 - (v - lo) / (hi - lo)); };
  var cs = getComputedStyle(document.documentElement); g.font = font; g.fillStyle = cs.getPropertyValue('--muted').trim() || '#4a5560'; g.strokeStyle = cs.getPropertyValue('--line').trim() || '#e3e6ea'; g.lineWidth = 1; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (var i = 0; i <= 4; i++) { var gv = lo + (hi - lo) * i / 4, gy = Y(gv); g.beginPath(); g.moveTo(L, gy); g.lineTo(w - Rr, gy); g.stroke(); g.fillText(gv.toFixed(p.dec), L - 8, gy); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(fclock(s.times[0]), L, h - 6);
  g.textAlign = 'right'; g.fillText(fclock(s.times[s.times.length - 1]), w - Rr, h - 6);
  function hline(v, col, label, above) {
    g.strokeStyle = col; g.setLineDash([6, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rr, Y(v)); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = above ? 'bottom' : 'top'; g.fillText(label, L + 6, Y(v) + (above ? -3 : 3));
  }
  if (p.max !== null) { hline(p.max, '#b3261e', 'Limit ' + p.max, true); }
  if (p.min !== null) { hline(p.min, '#b3261e', 'Limit ' + p.min, false); }
  if (warnLine !== null) { hline(warnLine, '#a15c00', 'Early warning ' + warnLine, true); }
  g.strokeStyle = '#1f5f8b'; g.lineWidth = 2; g.beginPath();
  vals.forEach(function (v, k) { if (k === 0) { g.moveTo(X(k), Y(v)); } else { g.lineTo(X(k), Y(v)); } });
  g.stroke();
}

R.overview = function () {
  var tot = { open: 0, overdue: 0, inc: 0, cmp: 0 };
  OPERATORS.forEach(function (o) { var st = opStats(o.id); tot.open += st.open; tot.overdue += st.overdue; tot.inc += st.incidents; });
  S.complaints.forEach(function (c) { if (c.status !== 'Resolved') { tot.cmp += 1; } });
  var h = '<h2 class="page">Regulator overview</h2><p class="lead">All operators on one screen. Live readings are simulated. Counts include sample records.</p>';
  h += '<div class="bar no-print"><button class="btn" data-open="inspection">Record an inspection</button><button class="btn alt" data-open="notice">Issue a notice</button><button class="btn alt" data-open="doc-ins">Upload a report</button></div>';
  h += '<div class="kpis">' + kpi(OPERATORS.length, 'Operators monitored') + kpi(tot.open, 'Open items across operators') + kpi(tot.overdue, 'Overdue items', tot.overdue > 0) + kpi(tot.inc, 'Open incidents', tot.inc > 0) + kpi(tot.cmp, 'Open community concerns', tot.cmp > 0) + '</div>';
  h += '<div class="two"><div class="card"><h3>Operators</h3><table><tr><th>Operator</th><th>Within limits</th><th>Open</th><th>Overdue</th><th>Samples overdue</th><th>Incidents</th><th>Licence</th><th>Status</th></tr>';
  OPERATORS.forEach(function (o) {
    var st = opStats(o.id), lic = licStatus(o);
    var status = st.overdue || st.breach ? pill('Attention needed', 'bad') : st.open ? pill('Action in progress', 'warn') : pill('Compliant', 'ok');
    h += '<tr><td>' + esc(o.name) + '<div class="small muted">' + esc(o.town) + '</div></td><td>' + score(o.id).toFixed(1) + '%</td><td>' + st.open + '</td><td>' + st.overdue + '</td><td>' + st.schedOver + '</td><td>' + st.incidents + '</td><td>' + lic.p + '</td><td>' + status + '</td></tr>';
  });
  h += '</table></div><div class="card"><h3>Site map, Copperbelt and North-Western Province</h3>' + mapSvg() + '</div></div>';
  h += '<div class="card mt"><h3>Overdue items, most overdue first</h3>' + itemsTable(S.items.filter(overdue).sort(function (a, b) { return a.due - b.due; }).slice(0, 15), true) + '</div>';
  return h;
};
function mapSvg() {
  var s = '<svg viewBox="0 0 400 270" width="100%" role="img" aria-label="Schematic site map"><rect x="1" y="1" width="398" height="268" rx="8" fill="#f1f5f2" stroke="#d9e0dc"/>';
  OPERATORS.forEach(function (o) {
    var st = opStats(o.id), col = st.overdue || st.breach ? '#b3261e' : st.open ? '#a15c00' : '#1e7a46', x = 30 + o.x * 340, y = 30 + o.y * 200;
    s += '<circle cx="' + x + '" cy="' + y + '" r="9" fill="' + col + '"/><text x="' + x + '" y="' + (y + 24) + '" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#1c2630">' + esc(o.town) + '</text>';
  });
  return s + '<text x="12" y="260" font-family="system-ui, sans-serif" font-size="11" fill="#5a6672">Schematic, not to scale. Red attention, amber in progress, green clear.</text></svg>';
}

function itemsTable(list, showOp) {
  if (!list.length) { return '<p class="muted">No items.</p>'; }
  var ins = ui.role === 'inspector';
  var h = '<table><tr><th>Reference</th>' + (showOp ? '<th>Operator</th>' : '') + '<th>Raised</th><th>Source and level</th><th>Description</th><th>Due</th><th>Status</th><th class="no-print">Actions</th></tr>';
  list.forEach(function (it) {
    var p = it.param ? param(it.param) : null;
    var desc = esc(it.text) + (it.point ? '<div class="small muted">' + esc(ptName(it.point)) + (p && it.value != null ? ', peak ' + esc(fmtVal(p, it.value)) : '') + (it.origin === 'Live reading' && it.active ? ', still active' : '') + '</div>' : '');
    if (it.action) { desc += '<div class="small"><b>Action:</b> ' + esc(it.action) + ' <span class="muted">(' + esc(it.actionBy) + ', ' + ftime(it.actionAt) + ')</span></div>'; }
    if (it.closedAt) { desc += '<div class="small muted">Closed ' + ftime(it.closedAt) + ' by ' + esc(it.closedBy) + '</div>'; }
    var b = '';
    if (!ins && it.status === 'Open') { b += '<button class="btn small alt" data-ack="' + it.id + '">Acknowledge</button> '; }
    if (!ins && (it.status === 'Open' || it.status === 'Acknowledged')) { b += '<button class="btn small" data-act="' + it.id + '">Log action</button>'; }
    if (ins && it.status === 'Action logged' && it.origin !== 'Live reading') { b += '<button class="btn small" data-close="' + it.id + '">Accept and close</button> <button class="btn small alt" data-reopen="' + it.id + '">Query</button>'; }
    if (ins && it.status !== 'Closed') { b += ' <button class="btn small alt" data-due="' + it.id + '">Change due date</button>'; }
    b += delBtn('items', it);
    h += '<tr><td class="nw">' + esc(it.id) + sampleTag(it) + '</td>' + (showOp ? '<td>' + esc(opName(it.op)) + '</td>' : '') + '<td class="nw">' + ftime(it.t) + '</td><td>' + esc(it.origin) + '<div class="small">' +
      pill(it.noticeType || it.level, it.level === 'Limit breach' ? 'bad' : it.level === 'Early warning' ? 'warn' : 'neutral') + '</div></td><td>' + desc + '</td><td class="nw">' + fdate(it.due) + '</td><td>' + itemStatusPill(it) + '</td><td class="no-print">' + b + '</td></tr>';
  });
  return h + '</table>';
}
R.actions = function () {
  var list = applyF('actions', S.items, function (it) { return overdue(it) ? 'Overdue' : it.status; }, function (it) { return it.id + ' ' + it.text + ' ' + it.origin + ' ' + it.level + ' ' + opName(it.op); });
  return '<h2 class="page">Action register</h2><p class="lead">Every item that needs a response: live early warnings and breaches, laboratory breaches, inspection and report actions, notices and incident follow-up. Each has a due date; overdue items are flagged for the regulator.</p>' +
    filterBar('actions', ['Open', 'Acknowledged', 'Action logged', 'Overdue', 'Closed'], ui.role === 'inspector') + '</div><div class="card">' + itemsTable(list.slice(0, 200), ui.role === 'inspector') + '</div>';
};
R.notices = function () {
  var list = applyF('notices', S.items.filter(function (it) { return it.origin === 'Compliance notice'; }), function (it) { return overdue(it) ? 'Overdue' : it.status; }, function (it) { return it.id + ' ' + it.text + ' ' + opName(it.op); });
  var h = '<h2 class="page">Notices and compliance orders</h2><p class="lead">Issued by the regulator with a required action and a deadline. The operator responds by logging the action taken; the inspector accepts or queries it.</p>';
  h += filterBar('notices', ['Open', 'Acknowledged', 'Action logged', 'Overdue', 'Closed'], ui.role === 'inspector') + (ui.role === 'inspector' ? '<button class="btn" data-open="notice">Issue a notice</button>' : '') + '</div>';
  return h + '<div class="card">' + itemsTable(list, ui.role === 'inspector') + '</div>';
};

R.lab = function () {
  var list = applyF('lab', S.results.filter(function (r) { return !ui.labMode || (r.mode || 'Laboratory') === ui.labMode; }), function (r) { return r.status; }, function (r) { return r.id + ' ' + r.sampleId + ' ' + r.lab + ' ' + (r.instrument || '') + ' ' + opName(r.op) + ' ' + ptName(r.point); });
  var h = '<h2 class="page">Monitoring results</h2><p class="lead">Field measurements and laboratory analyses, submitted by the operator or recorded by a ZEMA inspector. Each result is checked against the limit register when submitted, and any breach creates an action with a due date. The regulator verifies or queries operator results.</p>';
  h += filterBar('lab', ['Submitted', 'Verified', 'Queried', 'Recorded by ZEMA'], ui.role === 'inspector') + '<select id="lab-mode" aria-label="Reporting type"><option value="">Field and laboratory</option><option value="Field"' + (ui.labMode === 'Field' ? ' selected' : '') + '>Field only</option><option value="Laboratory"' + (ui.labMode === 'Laboratory' ? ' selected' : '') + '>Laboratory only</option></select><button class="btn" data-open="lab">Submit monitoring results</button></div>';
  if (!list.length) { return h + '<div class="card"><p class="muted">No monitoring results yet.</p></div>'; }
  list.forEach(function (r) {
    var mode = r.mode || 'Laboratory', ins = r.byRole === 'inspector';
    h += '<div class="card mt"><h3>' + esc(r.id) + ', ' + esc(opName(r.op)) + ', ' + esc(ptName(r.point)) + sampleTag(r) + ' ' + pill(mode === 'Field' ? 'Field' : 'Laboratory', 'neutral') + ' ' + pill(r.status, r.status === 'Verified' || r.status === 'Recorded by ZEMA' ? 'ok' : r.status === 'Queried' ? 'bad' : 'neutral') + (r.breaches.length ? ' ' + pill(r.breaches.length + ' breach(es)', 'bad') : ' ' + pill('All within limits', 'ok')) + '</h3>';
    h += '<dl class="kv small"><dt>Reported by</dt><dd>' + (ins ? 'ZEMA inspector (independent check)' : 'Operator') + '</dd>' +
      (mode === 'Field' ? '<dt>Instrument</dt><dd>' + esc(r.instrument) + (r.calib ? ', calibrated ' + fdate(r.calib) : '') + '</dd><dt>Field sheet or sample ID</dt><dd>' + esc(r.sampleId) + '</dd><dt>Measured</dt><dd>' + fdate(r.sampled) + '</dd>'
        : '<dt>Laboratory</dt><dd>' + esc(r.lab) + ', ' + esc(r.accr) + '</dd><dt>Sample ID</dt><dd>' + esc(r.sampleId) + '</dd><dt>Sampled and analysed</dt><dd>' + fdate(r.sampled) + ', ' + fdate(r.analysed) + '</dd>') +
      '<dt>Method</dt><dd>' + esc(r.method) + '</dd>' + (r.notes ? '<dt>Notes</dt><dd>' + esc(r.notes) + '</dd>' : '') + (r.gps ? '<dt>Position</dt><dd>' + (r.gps.lat ? r.gps.lat.toFixed(5) + ', ' + r.gps.lon.toFixed(5) + ', ' : '') + esc(r.gps.text) + ' ' + (r.gps.flag ? pill('Check position', 'warn') : pill('At the point', 'ok')) + (r.queued ? ' ' + pill('Sent from queue', 'neutral') : '') + '</dd>' : '') + (r.photos && r.photos.length ? '<dt>Photos</dt><dd>' + photos(r.photos) + '</dd>' : '') + '<dt>Report file</dt><dd>' + fileLink(r.file) + '</dd><dt>Submitted</dt><dd>' + ftime(r.t) + ' by ' + esc(r.by) + '</dd>' +
      (r.reviewAt ? '<dt>Review</dt><dd>' + esc(r.status) + ' ' + ftime(r.reviewAt) + ' by ' + esc(r.reviewBy) + (r.comment ? ': ' + esc(r.comment) : '') + '</dd>' : '') + '</dl>';
    h += '<table class="mt"><tr><th>Parameter</th><th>Result</th><th>Limit</th><th>Check</th></tr>';
    Object.keys(r.values).forEach(function (pid) {
      var p = param(pid); if (!p) { return; } p = pfor(p, r.op);
      var br = r.breaches.indexOf(pid) >= 0;
      h += '<tr><td>' + esc(p.label) + '</td><td class="nw' + (br ? ' breach' : '') + '">' + fmtVal(p, r.values[pid]) + '</td><td class="nw">' + esc(limitText(p)) + '</td><td>' + (br ? pill('Breach', 'bad') : pill('Within limit', 'ok')) + '</td></tr>';
    });
    h += '</table>';
    h += '<div class="bar mt no-print">' + (ui.role === 'inspector' && !ins ? '<button class="btn small" data-verify="' + r.id + '">Verify</button><button class="btn small alt" data-query="' + r.id + '">Query</button>' : '') + delBtn('results', r) + '</div>';
    h += '</div>';
  });
  return h;
};

function fileLink(f) { return f ? '<a href="' + f.data + '" download="' + esc(f.name) + '">' + esc(f.name) + '</a> <span class="muted small">(' + Math.round(f.size / 1024) + ' KB)</span>' : '<span class="muted">No file</span>'; }
function photos(list) { return list && list.length ? '<div class="thumbs">' + list.map(function (p) { return '<a href="' + p + '" download="photo.jpg"><img src="' + p + '" alt="Photo"></a>'; }).join('') + '</div>' : ''; }
R.docs = function () {
  var list = applyF('docs', S.docs, function (r) { return r.status; }, function (r) { return r.id + ' ' + r.title + ' ' + r.type + ' ' + r.period + ' ' + opName(r.op) + ' ' + r.by; });
  var h = '<h2 class="page">Reports register</h2><p class="lead">Reports uploaded by operators and by the regulator, each with a reference number and time stamp. The regulator reviews operator reports. Regulator reports can carry required actions for the operator.</p>';
  h += filterBar('docs', ['Submitted', 'Under review', 'Accepted', 'Queried', 'Issued'], ui.role === 'inspector') + '<button class="btn" data-open="' + (ui.role === 'inspector' ? 'doc-ins' : 'doc-op') + '">Upload a report</button></div>';
  h += '<div class="card"><table><tr><th>Reference</th>' + (ui.role === 'inspector' ? '<th>Operator</th>' : '') + '<th>Title and type</th><th>Period</th><th>From</th><th>Uploaded</th><th>File</th><th>Status</th><th class="no-print"></th></tr>';
  if (!list.length) { h += '<tr><td colspan="9" class="muted">No reports yet.</td></tr>'; }
  list.forEach(function (r) {
    var b = '';
    if (ui.role === 'inspector' && r.role === 'operator') { b = '<button class="btn small alt" data-review="' + r.id + '">Review</button>'; }
    b += '<button class="btn small alt" data-summary="' + r.id + '">Summary helper</button>' + delBtn('docs', r);
    h += '<tr><td class="nw">' + esc(r.id) + sampleTag(r) + '</td>' + (ui.role === 'inspector' ? '<td>' + esc(opName(r.op)) + '</td>' : '') + '<td>' + esc(r.title) + '<div class="small muted">' + esc(r.type) + '</div>' + (r.notes ? '<div class="small">' + esc(r.notes) + '</div>' : '') +
      (r.comment ? '<div class="small"><b>Review:</b> ' + esc(r.comment) + ' <span class="muted">(' + esc(r.reviewBy) + ', ' + ftime(r.reviewAt) + ')</span></div>' : '') + '</td><td>' + esc(r.period) + '</td><td>' + (r.role === 'operator' ? 'Operator' : 'Regulator') + '<div class="small muted">' + esc(r.by) + '</div></td><td class="nw">' + ftime(r.t) + '</td><td>' + fileLink(r.file) + '</td><td>' +
      pill(r.status, r.status === 'Accepted' || r.status === 'Issued' ? 'ok' : r.status === 'Queried' ? 'bad' : 'neutral') + '</td><td class="no-print">' + b + '</td></tr>';
  });
  return h + '</table></div>';
};
R.inspections = function () {
  var list = applyF('inspections', S.inspections, function () { return ''; }, function (r) { return r.id + ' ' + r.findings + ' ' + opName(r.op) + ' ' + r.by; });
  var h = '<h2 class="page">Inspections</h2><p class="lead">Site visits with findings, photos, an optional report file and required actions for the operator.</p>' + filterBar('inspections', null, true) + '<button class="btn" data-open="inspection">Record an inspection</button></div>';
  if (!list.length) { h += '<div class="card"><p class="muted">No inspections yet.</p></div>'; }
  list.forEach(function (r) {
    h += '<div class="card mt"><h3>' + esc(r.id) + ', ' + esc(opName(r.op)) + ', visit on ' + fdate(r.date) + sampleTag(r) + '</h3><dl class="kv small"><dt>Inspector</dt><dd>' + esc(r.by) + '</dd><dt>Recorded</dt><dd>' + ftime(r.t) + '</dd><dt>Report file</dt><dd>' + fileLink(r.file) + '</dd><dt>Required actions</dt><dd>' + (r.actions.length ? r.actions.map(esc).join(', ') : 'None') + '</dd></dl><p>' + esc(r.findings) + '</p>' + photos(r.photos) + '<div class="bar no-print">' + delBtn('inspections', r) + '</div></div>';
  });
  return h;
};
R.incidents = function () {
  var list = applyF('incidents', S.incidents, function (r) { return r.status; }, function (r) { return r.id + ' ' + r.kind + ' ' + r.desc + ' ' + opName(r.op); });
  var h = '<h2 class="page">Incidents</h2><p class="lead">Spills, seepage and other events reported by operators. The regulator sees new incidents at once and acknowledges them.</p>';
  h += filterBar('incidents', ['Reported', 'Acknowledged', 'Closed'], ui.role === 'inspector') + (ui.role === 'operator' ? '<button class="btn warn" data-open="incident">Report an incident</button>' : '') + '</div>';
  if (!list.length) { h += '<div class="card"><p class="muted">No incidents.</p></div>'; }
  list.forEach(function (r) {
    h += '<div class="card mt"><h3>' + esc(r.id) + ', ' + esc(r.kind) + ', ' + esc(opName(r.op)) + sampleTag(r) + ' ' + pill(r.status, r.status === 'Reported' ? 'bad' : r.status === 'Closed' ? 'ok' : 'warn') + '</h3><dl class="kv small"><dt>Location</dt><dd>' + esc(ptName(r.point)) + '</dd><dt>Occurred</dt><dd>' + ftime(r.occurred) + '</dd><dt>Reported</dt><dd>' + ftime(r.t) + ' by ' + esc(r.by) + '</dd><dt>Immediate action</dt><dd>' + esc(r.immediate) + '</dd>' +
      (r.ackAt ? '<dt>Regulator</dt><dd>' + esc(r.status) + ' ' + ftime(r.ackAt) + ' by ' + esc(r.ackBy) + (r.note ? ': ' + esc(r.note) : '') + '</dd>' : '') + '</dl><p>' + esc(r.desc) + '</p>' + photos(r.photos) +
      '<div class="bar no-print">' + (ui.role === 'inspector' && r.status !== 'Closed' ? '<button class="btn small" data-incack="' + r.id + '">' + (r.status === 'Reported' ? 'Acknowledge' : 'Close incident') + '</button>' : '') + delBtn('incidents', r) + '</div></div>';
  });
  return h;
};
R.complaints = function () {
  var list = applyF('complaints', S.complaints, function (r) { return r.status; }, function (r) { return r.id + ' ' + r.location + ' ' + r.desc + ' ' + r.name; });
  var h = '<h2 class="page">Community concerns</h2><p class="lead">Pollution concerns reported by community members through the Report a concern screen.</p>' + filterBar('complaints', ['Received', 'Under investigation', 'Resolved'], true) + '</div>';
  if (!list.length) { h += '<div class="card"><p class="muted">No concerns reported.</p></div>'; }
  list.forEach(function (r) {
    h += '<div class="card mt"><h3>' + esc(r.id) + ', ' + esc(r.location) + sampleTag(r) + ' ' + pill(r.status, r.status === 'Received' ? 'bad' : r.status === 'Resolved' ? 'ok' : 'warn') + '</h3><dl class="kv small"><dt>Reported by</dt><dd>' + esc(r.name) + (r.contact ? ', ' + esc(r.contact) : '') + '</dd><dt>Received</dt><dd>' + ftime(r.t) + '</dd><dt>Nearest operator</dt><dd>' + esc(r.op ? opName(r.op) : 'Not stated') + '</dd>' +
      (r.noteAt ? '<dt>Regulator</dt><dd>' + esc(r.status) + ' ' + ftime(r.noteAt) + ' by ' + esc(r.noteBy) + (r.note ? ': ' + esc(r.note) : '') + '</dd>' : '') + '</dl><p>' + esc(r.desc) + '</p>' + photos(r.photos) +
      '<div class="bar no-print">' + (r.status !== 'Resolved' ? '<button class="btn small" data-cmp="' + r.id + '">Update status</button>' : '') + delBtn('complaints', r) + '</div></div>';
  });
  return h;
};
R.schedule = function () {
  var h = '<h2 class="page">Sampling schedule</h2><p class="lead">Laboratory sampling required at each monitoring point. Submitting an operator laboratory result updates the last sample date. Overdue sampling is flagged.</p><div class="card"><table><tr><th>Operator</th><th>Monitoring point</th><th>Point type and coordinates</th><th>Every</th><th>Last sampled</th><th>Next due</th><th>Status</th></tr>';
  S.schedule.filter(function (s) { return ui.role !== 'operator' || s.op === ui.op; }).forEach(function (s) {
    var o = opById(s.op), pt = ptById(s.point), due = s.last + s.freq * DAY, late = now() > due, soon = !late && due - now() < 7 * DAY;
    h += '<tr><td>' + esc(o.name) + '</td><td>' + esc(pt.name) + ' <span class="muted small">' + esc(pt.code) + '</span></td><td class="small">' + esc(pt.type) + '<div class="muted">' + (o.lat + pt.dLat).toFixed(4) + ', ' + (o.lon + pt.dLon).toFixed(4) + ' (demonstration)</div></td><td>' + s.freq + ' days</td><td class="nw">' + fdate(s.last) + '</td><td class="nw">' + fdate(due) + '</td><td>' +
      (late ? pill('Overdue by ' + Math.ceil((now() - due) / DAY) + ' days', 'bad') : soon ? pill('Due within 7 days', 'warn') : pill('On schedule', 'ok')) + '</td></tr>';
  });
  return h + '</table></div>';
};
R.licence = function () {
  var list = ui.role === 'operator' ? [opById(ui.op)] : OPERATORS;
  var h = '<h2 class="page">' + (ui.role === 'operator' ? 'Licence' : 'Licence register') + '</h2><p class="lead">Licence numbers, dates and conditions are demonstration values. Real records come from the licences issued to each operator.</p>';
  list.forEach(function (o) {
    var lic = licStatus(o);
    h += '<div class="card mt"><h3>' + esc(o.company) + ' (' + esc(o.name) + ') ' + lic.p + '</h3><dl class="kv small"><dt>Licence number</dt><dd>' + esc(o.licence.no) + '</dd><dt>Type</dt><dd>' + esc(o.licence.type) + '</dd><dt>Issued</dt><dd>' + fdate(S.created + o.licence.issued * DAY) + '</dd><dt>Expires</dt><dd>' + fdate(lic.exp) + '</dd><dt>Site</dt><dd>' + esc(o.town) + ', ' + o.lat.toFixed(2) + ', ' + o.lon.toFixed(2) + ' (demonstration)</dd><dt>Receiving water</dt><dd>' + esc(o.river) + '</dd><dt>Monitoring points</dt><dd>' +
      POINTS.map(function (p) { return esc(p.code + ' ' + p.name); }).join('; ') + '</dd></dl><h3 class="mt">Conditions</h3><ol>' + o.licence.conditions.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ol></div>';
  });
  return h;
};
R.limits = function () {
  var edit = ui.role === 'inspector';
  var h = '<h2 class="page">Limit register</h2><div class="note"><b>Demonstration limits only.</b> The limits are demonstration values. Real use needs the licence conditions and current ZEMA standards.</div>';
  h += '<p class="lead">' + (edit ? 'Edit any limit, or add a parameter such as a heavy metal. New parameters are laboratory parameters and appear at once in the monitoring results form. Results outside a limit are flagged and raise an action.' : 'Limits are set by the regulator. Switch the role to ZEMA inspector to add a parameter or change a limit.') + '</p>';
  if (edit) { h += '<div class="bar no-print"><button class="btn" data-open="param">Add a parameter</button></div>'; }
  h += '<div class="card"><table><tr><th>Parameter</th><th>Group</th><th>Measured by</th><th>Unit</th><th>Minimum</th><th>Maximum</th>' + (edit ? '<th class="no-print"></th>' : '') + '</tr>';
  S.params.forEach(function (p) {
    var inp = function (side) { var v = p[side]; return edit ? '<input type="number" step="any" style="width:100px" data-limit="' + p.id + ':' + side + '" value="' + (v === null ? '' : v) + '" placeholder="none" aria-label="' + esc(p.label + ' ' + side) + '">' : (v === null ? '<span class="muted">none</span>' : v); };
    h += '<tr><td>' + esc(p.label) + (p.custom ? ' ' + pill('Added', 'neutral') : '') + '</td><td>' + esc(p.group) + '</td><td>' + (p.kind === 'live' ? 'Live probe' : 'Laboratory') + '</td><td>' + esc(p.unit || 'none') + '</td><td>' + inp('min') + '</td><td>' + inp('max') + '</td>' + (edit ? '<td class="no-print">' + (p.custom ? '<button class="btn small alt" data-delparam="' + p.id + '">Remove</button>' : '') + '</td>' : '') + '</tr>';
  });
  h += '</table></div>';
  var sop = ui.role === 'operator' ? ui.op : ui.focus, sl = sop && S.siteLimits && S.siteLimits[sop];
  if (sl) {
    var diff = S.params.filter(function (p) { var o = sl[p.id]; return o && (o.min !== p.min || o.max !== p.max); });
    h += '<div class="card mt"><h3>Site limits, ' + esc(opName(sop)) + '</h3><p class="small muted">Set by ZEMA from the approved EIS during onboarding. These replace the register values above for this mine.</p>' + (diff.length ? '<table><tr><th>Parameter</th><th>Register</th><th>Site limit</th></tr>' + diff.map(function (p) { return '<tr><td>' + esc(p.label) + '</td><td>' + esc(limitText(p)) + '</td><td>' + esc(limitText(pfor(p, sop))) + '</td></tr>'; }).join('') + '</table>' : '<p class="small">No site limit differs from the register.</p>') + '</div>';
  }
  return h;
};
R.log = function () {
  var list = applyF('log', S.log, function (r) { return r.role; }, function (r) { return r.name + ' ' + r.text + ' ' + opName(r.op); });
  var h = '<h2 class="page">Activity log</h2><p class="lead">Every submission, upload, action and decision with its time stamp, for audit.</p>' + filterBar('log', ['operator', 'inspector', 'community', 'system'], ui.role === 'inspector') + '</div><div class="card"><table><tr><th>Time</th><th>Who</th><th>Operator</th><th>Activity</th></tr>';
  list.slice(0, 300).forEach(function (r) { h += '<tr><td class="nw">' + ftime(r.t) + '</td><td>' + esc(r.name) + '<div class="small muted">' + esc(r.role) + '</div></td><td>' + esc(r.op ? opName(r.op) : '') + '</td><td>' + esc(r.text) + '</td></tr>'; });
  return h + '</table></div>';
};
R.concern = function () {
  return '<h2 class="page">Report a pollution concern</h2><p class="lead">Tell the regulator about water that looks or smells unusual, dead fish, spills or dust. Your name and contact are optional.</p><div class="card" style="max-width:720px">' + concernForm() + '</div>';
};
function concernForm() {
  return '<form id="f-concern"><div class="form-grid"><div class="form-row"><label>Your name (optional)</label><input type="text" name="name"></div><div class="form-row"><label>Phone or email (optional)</label><input type="text" name="contact"></div></div>' +
    '<div class="form-row"><label>Where did you see it</label><input type="text" name="location" required style="width:100%"></div><div class="form-row"><label>Nearest mine, if known</label><select name="op"><option value="">Not sure</option>' + OPERATORS.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name + ', ' + o.town) + '</option>'; }).join('') + '</select></div>' +
    '<div class="form-row"><label>What did you see</label><textarea name="desc" rows="4" required></textarea></div><div class="form-row"><label>Photos (optional, up to 3)</label><input type="file" name="photos" accept="image/*" multiple></div><div class="err" id="err-concern"></div><div class="form-actions"><button class="btn" type="submit">Send to the regulator</button></div></form>';
}
R.report = function () {
  var op = opById(ui.role === 'operator' ? ui.op : ui.repOp), st = opStats(op.id), lic = licStatus(op);
  var h = '<div class="bar no-print">' + (ui.role === 'inspector' ? '<select id="rep-op">' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (o.id === op.id ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select>' : '') + '<button class="btn" id="print-btn">Print or save as PDF</button></div>';
  h += '<div class="report"><h2>Environmental compliance report</h2><div class="muted">' + esc(op.company) + ' (' + esc(op.name) + '), ' + esc(op.town) + '. Licence ' + esc(op.licence.no) + ', ' + lic.p.replace(/<[^>]+>/g, '') + '.</div><div class="muted">Prepared ' + ftime(now()) + ' by ' + esc(who(user())) + '. Demonstration data only.</div>';
  h += '<h3>Summary</h3><p>Live readings within limits in the recent window: ' + score(op.id).toFixed(1) + '%. Open items: ' + st.open + ', of which ' + st.overdue + ' overdue. Overdue laboratory samples: ' + st.schedOver + '. Open incidents: ' + st.incidents + '.</p>';
  h += '<h3>Live monitoring this session</h3><table><tr><th>Point</th><th>Parameter</th><th>Limit</th><th>Readings</th><th>Minimum</th><th>Mean</th><th>Maximum</th><th>Breaches</th></tr>';
  POINTS.forEach(function (pt) { pt.live.forEach(function (pm) { var s = series[skey(op.id, pt.id, pm)], p = pfor(param(pm), op.id); h += '<tr><td>' + esc(pt.name) + '</td><td>' + esc(p.label) + '</td><td>' + esc(limitText(p)) + '</td><td>' + s.n + '</td><td>' + (s.n ? s.min.toFixed(p.dec) : '') + '</td><td>' + (s.n ? (s.sum / s.n).toFixed(p.dec) : '') + '</td><td>' + (s.n ? s.max.toFixed(p.dec) : '') + '</td><td>' + s.exceed + '</td></tr>'; }); });
  h += '</table><h3>Field and laboratory results</h3><table><tr><th>Reference</th><th>Type</th><th>Point</th><th>Sampled</th><th>Breaches</th><th>Status</th></tr>';
  S.results.filter(function (r) { return r.op === op.id; }).forEach(function (r) { h += '<tr><td>' + esc(r.id) + '</td><td>' + esc((r.mode || 'Laboratory') + (r.byRole === 'inspector' ? ', ZEMA' : '')) + '</td><td>' + esc(ptName(r.point)) + '</td><td>' + fdate(r.sampled) + '</td><td>' + (r.breaches.length ? r.breaches.map(function (b) { return esc(param(b) ? param(b).label : b); }).join(', ') : 'None') + '</td><td>' + esc(r.status) + '</td></tr>'; });
  h += '</table><h3>Actions</h3>' + itemsTable(S.items.filter(function (it) { return it.op === op.id; }).slice(0, 60), false).replace(/<button[^>]*>[^<]*<\/button>/g, '');
  h += '<h3>Reports register</h3><table><tr><th>Reference</th><th>Title</th><th>Uploaded</th><th>Status</th></tr>';
  S.docs.filter(function (r) { return r.op === op.id; }).forEach(function (r) { h += '<tr><td>' + esc(r.id) + '</td><td>' + esc(r.title) + '</td><td>' + ftime(r.t) + '</td><td>' + esc(r.status) + '</td></tr>'; });
  return h + '</table></div>';
};

/*AI*/
/* ---------------- modals and forms ---------------- */
function openModal(title, body) { $('modal-title').textContent = title; $('modal-body').innerHTML = body; $('modal-bg').classList.add('open'); var f = $('modal-body').querySelector('input,select,textarea'); if (f) { f.focus(); } }
function closeModal() { $('modal-bg').classList.remove('open'); $('modal-body').innerHTML = ''; }
function opSelect(name, val) { return '<select name="' + name + '" required>' + OPERATORS.map(function (o) { return '<option value="' + o.id + '"' + (o.id === val ? ' selected' : '') + '>' + esc(o.name + ', ' + o.town) + '</option>'; }).join('') + '</select>'; }
function ptSelect(name, val) { return '<select name="' + name + '" required>' + POINTS.map(function (p) { return '<option value="' + p.id + '"' + (p.id === val ? ' selected' : '') + '>' + esc(p.code + ' ' + p.name) + '</option>'; }).join('') + '</select>'; }
function row(label, input) { return '<div class="form-row"><label>' + esc(label) + '</label>' + input + '</div>'; }
function actionsFooter(label) { return '<div class="err" id="ferr"></div><div class="form-actions"><button type="button" class="btn alt" data-cancel="1">Cancel</button><button type="submit" class="btn">' + esc(label) + '</button></div>'; }

var FORMS = {
  profile: function () {
    var p = S.profiles[ui.role] || {};
    var b = '<form id="mf" data-kind="profile"><p class="muted">These details are stamped on every record you create. Saved in this browser only.</p>' + row('Full name', '<input type="text" name="name" required style="width:100%" value="' + esc(p.name || '') + '">');
    b += ui.role === 'inspector' ? '<div class="form-grid">' + row('Position', '<input type="text" name="position" value="' + esc(p.position || 'Inspector') + '">') + row('Staff number', '<input type="text" name="staff" required value="' + esc(p.staff || '') + '">') + '</div>' : row('Position', '<input type="text" name="position" required value="' + esc(p.position || '') + '">');
    return ['Your details', b + actionsFooter('Save')];
  },
  lab: function () {
    var ins = ui.role === 'inspector', m0 = 'Laboratory';
    var b = '<form id="mf" data-kind="lab"><div class="form-grid">' + row('Reporting type', '<select name="mode" id="res-mode"><option value="Laboratory">Laboratory analysis</option><option value="Field">Field measurement</option></select>') + (ins ? row('Operator', opSelect('op', ui.focus || ui.repOp || OPERATORS[0].id)) : '') + row('Monitoring point', ptSelect('point', 'out')) + row('Sample ID or field sheet number', '<input type="text" name="sampleId" required>') +
      row('Date sampled or measured', '<input type="date" name="sampled" required value="' + isoDate(now() - 3 * DAY) + '">') + '</div>';
    b += '<div class="form-grid res-lab">' + row('Laboratory name', '<input type="text" name="lab">') + row('Laboratory accreditation', '<select name="accr"><option>Accredited</option><option>Accreditation pending</option><option>Not accredited</option></select>') + row('Date analysed', '<input type="date" name="analysed" value="' + isoDate(now()) + '">') + '</div>';
    b += '<div class="form-grid res-field" style="display:none">' + row('Instrument or meter ID', '<input type="text" name="instrument" placeholder="For example multiparameter meter MP-02">') + row('Date last calibrated', '<input type="date" name="calib">') + '</div>';
    b += row('Method', '<input type="text" name="method" style="width:100%" placeholder="For example ICP-OES, or handheld probe">') + row('Notes (optional)', '<textarea name="notes" rows="2"></textarea>') + row('Attach the report, certificate or field sheet (optional, PDF, Word, Excel or photo, up to 2 MB)', '<input type="file" name="file">');
    b += '<p class="small muted">Enter the results you have. Leave a box empty if the parameter was not tested. Values are checked against the limit register when you submit.</p><table><tr><th>Parameter</th><th>Limit</th><th>Result</th></tr>';
    S.params.forEach(function (p) { var show = resParamFor(p, m0); b += '<tr data-rk="' + p.kind + '"' + (show ? '' : ' style="display:none"') + '><td>' + esc(p.label) + '</td><td class="small nw">' + esc(limitText(ins ? p : pfor(p, ui.op))) + '</td><td><input type="number" step="any" name="v_' + p.id + '" style="width:120px"> ' + esc(p.unit) + '</td></tr>'; });
    return ['Submit monitoring results' + (ins ? ', ZEMA inspector' : ', ' + opName(ui.op)), b + '</table>' + actionsFooter('Submit and check against limits')];
  },
  'doc-op': function () {
    return ['Upload a report, ' + opName(ui.op), '<form id="mf" data-kind="doc"><div class="form-grid">' + row('Report type', '<select name="type">' + DOC_TYPES.operator.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>') + row('Period covered', '<input type="text" name="period" required placeholder="For example November 2026">') + '</div>' +
      row('Title', '<input type="text" name="title" required style="width:100%">') + row('Notes (optional)', '<textarea name="notes" rows="2"></textarea>') + row('File (PDF, Word or Excel, up to 2 MB)', '<input type="file" name="file">') + actionsFooter('Upload')];
  },
  'doc-ins': function () {
    return ['Upload a regulator report', '<form id="mf" data-kind="doc"><div class="form-grid">' + row('Operator', opSelect('op', ui.focus || 'c')) + row('Report type', '<select name="type">' + DOC_TYPES.inspector.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>') + '</div>' +
      row('Title', '<input type="text" name="title" required style="width:100%">') + '<div class="form-grid">' + row('Period covered', '<input type="text" name="period" required>') + row('Days allowed for required actions', '<input type="number" name="dueDays" value="14" min="1">') + '</div>' +
      row('Required actions for the operator, one per line (optional)', '<textarea name="suggestions" rows="3"></textarea>') + row('Notes (optional)', '<textarea name="notes" rows="2"></textarea>') + row('File (up to 2 MB)', '<input type="file" name="file">') + actionsFooter('Upload and issue')];
  },
  inspection: function () {
    return ['Record an inspection', '<form id="mf" data-kind="inspection"><div class="form-grid">' + row('Operator', opSelect('op', ui.focus || 'c')) + row('Date of visit', '<input type="date" name="date" required value="' + isoDate(now()) + '">') + '</div>' +
      row('Findings', '<textarea name="findings" rows="4" required></textarea>') + row('Required actions for the operator, one per line', '<textarea name="suggestions" rows="3"></textarea>') + '<div class="form-grid">' + row('Days allowed for actions', '<input type="number" name="dueDays" value="14" min="1">') + row('Photos (up to 3)', '<input type="file" name="photos" accept="image/*" multiple>') + '</div>' +
      row('Inspection report file (optional, up to 2 MB)', '<input type="file" name="file">') + actionsFooter('Save inspection')];
  },
  notice: function () {
    return ['Issue a notice or compliance order', '<form id="mf" data-kind="notice"><div class="form-grid">' + row('Operator', opSelect('op', ui.focus || 'c')) + row('Type', '<select name="type"><option>Compliance notice</option><option>Compliance order</option><option>Warning letter</option></select>') + '</div>' +
      row('Required action', '<textarea name="text" rows="3" required></textarea>') + row('Deadline', '<input type="date" name="deadline" required value="' + isoDate(now() + 14 * DAY) + '">') + actionsFooter('Issue')];
  },
  incident: function () {
    return ['Report an incident, ' + opName(ui.op), '<form id="mf" data-kind="incident"><div class="form-grid">' + row('Type', '<select name="kind">' + INCIDENT_TYPES.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>') + row('Location', ptSelect('point', 'dam')) + '</div>' +
      row('When it happened', '<input type="datetime-local" name="occurred" required value="' + isoLocal(now()) + '">') + row('What happened', '<textarea name="desc" rows="3" required></textarea>') + row('Immediate action taken', '<textarea name="immediate" rows="2" required></textarea>') + row('Photos (up to 3)', '<input type="file" name="photos" accept="image/*" multiple>') + actionsFooter('Report now')];
  },
  param: function () {
    return ['Add a parameter', '<form id="mf" data-kind="param"><div class="form-grid">' + row('Parameter name', '<input type="text" name="label" required placeholder="For example Nickel">') + row('Group', '<select name="group">' + PARAM_GROUPS.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>') +
      row('Unit', '<input type="text" name="unit" value="mg/L">') + row('Decimal places shown', '<input type="number" name="dec" value="3" min="0" max="4">') + row('Minimum (optional)', '<input type="number" step="any" name="min">') + row('Maximum (optional)', '<input type="number" step="any" name="max">') + '</div><p class="small muted">The parameter is added as a laboratory parameter. Enter at least one limit so results can be checked.</p>' + actionsFooter('Add parameter')];
  }
};
function itemForm(kind, it) {
  if (kind === 'act') { return ['Log corrective action, ' + it.id, '<form id="mf" data-kind="act" data-id="' + it.id + '"><p class="small">' + esc(it.text) + '</p>' + row('Action taken', '<textarea name="text" rows="3" required></textarea>') + row('Supporting file (optional, up to 2 MB)', '<input type="file" name="file">') + actionsFooter('Save action')]; }
  if (kind === 'due') { return ['Change due date, ' + it.id, '<form id="mf" data-kind="due" data-id="' + it.id + '">' + row('New due date', '<input type="date" name="due" required value="' + isoDate(it.due) + '">') + row('Reason', '<input type="text" name="reason" required style="width:100%">') + actionsFooter('Save')]; }
  if (kind === 'reopen') { return ['Query action, ' + it.id, '<form id="mf" data-kind="reopen" data-id="' + it.id + '">' + row('What is missing or unclear', '<textarea name="text" rows="3" required></textarea>') + actionsFooter('Send query')]; }
}
function reviewForm(kind, id, opts) {
  return ['Review ' + id, '<form id="mf" data-kind="' + kind + '" data-id="' + id + '">' + (opts ? row('Decision', '<select name="status">' + opts.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>') : '') + row('Comment', '<textarea name="comment" rows="3"' + (kind === 'query' ? ' required' : '') + '></textarea>') + actionsFooter('Save')];
}

function readFile(file) {
  return new Promise(function (res, rej) {
    if (!file) { return res(null); }
    if (file.size > CONFIG.maxFileBytes) { return rej(new Error(file.name + ' is larger than 2 MB. Reduce the file size or attach a smaller summary.')); }
    var r = new FileReader(); r.onload = function () { res({ name: file.name, size: file.size, type: file.type, data: r.result }); }; r.onerror = function () { rej(new Error('Could not read ' + file.name)); }; r.readAsDataURL(file);
  });
}
function readPhotos(list) {
  var files = Array.prototype.slice.call(list || [], 0, 3);
  return Promise.all(files.map(function (f) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { var img = new Image(); img.onload = function () { var m = 800, sc = Math.min(1, m / Math.max(img.width, img.height)); var c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.7)); }; img.onerror = function () { rej(new Error(f.name + ' is not a readable image')); }; img.src = r.result; };
      r.readAsDataURL(f);
    });
  }));
}
/* Field measurements cover probe parameters; laboratory analyses cover laboratory parameters plus pH, conductivity and turbidity. Dam freeboard is a field measurement only. */
function resParamFor(p, mode) { return mode === 'Field' ? p.kind === 'live' : (p.kind === 'lab' || (p.kind === 'live' && p.id !== 'free')); }
function lines(v) { return String(v || '').split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean); }

function submitForm(f) {
  var kind = f.getAttribute('data-kind'), id = f.getAttribute('data-id'), u = user(), t = now(), v = function (n) { var e = f.elements[n]; return e ? e.value.trim() : ''; };
  var err = function (m) { $('ferr').textContent = m; };
  var done = function () { save(); closeModal(); render(); };
  if (!currentAccount()) { closeModal(); render(); return; }
  if (kind === 'delete') { var dk = id.split(':'); doDelete(dk[0], dk[1], v('reason'), u); done(); flash('Deleted. The record is kept in Deleted records.'); return; }
  if (kind === 'field') { return submitField(f, v, u, err); }
  if (kind.indexOf('onb-') === 0) { return submitOnboard(kind, f, v, u, done, err); }
  if (kind === 'onbreject') { var sr = siteById(id); sr.status = 'Rejected'; sr.rejectReason = v('reason'); S.accounts.forEach(function (x) { if (x.op === id && x.status === 'Pending approval') { x.status = 'Rejected'; } }); logAct(u, id, 'Rejected new operator ' + sr.name + ': ' + v('reason')); return done(); }
  if (kind === 'device') { return submitDevice(f, v, u, done, err); }
  if (kind === 'devreject') { var dr = devById(id); dr.status = 'Rejected'; dr.comment = v('reason'); dr.reviewBy = who(u); dr.reviewAt = now(); logAct(u, dr.op, 'Rejected sensor ' + dr.id + ': ' + v('reason')); return done(); }
  if (kind === 'approve' || kind === 'reject') {
    var ac = acctById(id);
    if (kind === 'approve') { ac.role = v('role'); ac.op = ac.role === 'operator' ? v('op') : ''; ac.admin = ac.role === 'inspector' && f.elements.admin.checked; ac.status = 'Active'; }
    else { ac.status = 'Rejected'; }
    ac.approvedBy = who(u); ac.approvedAt = t;
    logAct(u, ac.op, (kind === 'approve' ? 'Approved account ' : 'Rejected account ') + ac.id + ' for ' + ac.email + (kind === 'approve' ? ' as ' + (ac.admin ? 'ZEMA administrator' : ac.role === 'inspector' ? 'ZEMA inspector' : 'operator, ' + opName(ac.op)) : ': ' + v('comment')));
    return done();
  }
  if (kind === 'lab') {
    var mode = v('mode') === 'Field' ? 'Field' : 'Laboratory', vals = {}, n = 0;
    S.params.forEach(function (p) { if (!resParamFor(p, mode)) { return; } var x = v('v_' + p.id); if (x !== '') { vals[p.id] = parseFloat(x); n += 1; } });
    if (!n) { return err('Enter at least one result.'); }
    var sd = parseDate(v('sampled')), ad = mode === 'Laboratory' ? parseDate(v('analysed')) : null;
    if (sd > t) { return err('The sampling or measurement date cannot be in the future.'); }
    if (mode === 'Laboratory') {
      if (!v('lab')) { return err('Enter the laboratory name.'); }
      if (!ad) { return err('Enter the date analysed.'); }
      if (ad < sd) { return err('The analysis date cannot be before the sampling date.'); }
    } else if (!v('instrument')) { return err('Enter the instrument or meter ID.'); }
    var rf = f.elements.file;
    readFile(rf && rf.files[0]).then(function (file) {
      var rec = api.addResult({ mode: mode, byRole: ui.role, op: ui.role === 'inspector' ? v('op') : ui.op, point: v('point'), lab: mode === 'Laboratory' ? v('lab') : '', accr: mode === 'Laboratory' ? v('accr') : '', instrument: mode === 'Field' ? v('instrument') : '', calib: mode === 'Field' ? parseDate(v('calib')) : null,
        sampleId: v('sampleId'), sampled: sd, analysed: ad, method: v('method') || 'Not stated', notes: v('notes'), file: file, values: vals }, u, t);
      ui.tab = 'lab'; done();
      if (rec.breaches.length) { flash(rec.breaches.length + ' result(s) above or below the limit. An action with a due date was created in the Actions tab' + (ui.role === 'inspector' ? ' for the operator.' : '.')); } else { flash('All results within limits.'); }
    }).catch(function (e) { err(e.message); });
    return;
  }
  if (kind === 'doc' || kind === 'inspection' || kind === 'act') {
    var fileEl = f.elements.file, photoEl = f.elements.photos;
    Promise.all([readFile(fileEl && fileEl.files[0]), readPhotos(photoEl && photoEl.files)]).then(function (res) {
      if (kind === 'doc') {
        api.addDoc({ op: ui.role === 'operator' ? ui.op : v('op'), role: ui.role, title: v('title'), type: v('type'), period: v('period'), notes: v('notes'), file: res[0], suggestions: lines(v('suggestions')), dueDays: parseInt(v('dueDays'), 10) || 14 }, u, t);
      } else if (kind === 'inspection') {
        api.addInspection({ op: v('op'), date: parseDate(v('date')), findings: v('findings'), suggestions: lines(v('suggestions')), dueDays: parseInt(v('dueDays'), 10) || 14, photos: res[1], file: res[0] }, u, t);
      } else {
        var it = itemById(id); it.status = 'Action logged'; it.action = v('text') + (res[0] ? ' [file: ' + res[0].name + ']' : ''); it.actionAt = t; it.actionBy = who(u); if (!it.ackAt) { it.ackAt = t; it.ackBy = who(u); }
        if (res[0]) { it.file = res[0]; }
        logAct(u, it.op, 'Logged corrective action on ' + it.id + ': ' + v('text'));
        if (it.origin === 'Live reading' && !it.active) { closeItem(it, { role: 'system', name: 'Monitoring system' }, 'Readings back within range after the logged action'); rebuildOpenLive(); }
      }
      done();
    }).catch(function (e) { err(e.message); });
    return;
  }
  if (kind === 'notice') { api.addNotice({ op: v('op'), type: v('type'), text: v('text'), deadline: parseDate(v('deadline')) }, u, t); ui.tab = 'notices'; return done(); }
  if (kind === 'incident') {
    readPhotos(f.elements.photos.files).then(function (ph) { api.addIncident({ op: ui.op, point: v('point'), kind: v('kind'), occurred: parseDate(v('occurred')), desc: v('desc'), immediate: v('immediate'), photos: ph }, u, t); ui.tab = 'incidents'; done(); flash('Incident reported. The regulator sees it at once.'); }).catch(function (e) { err(e.message); });
    return;
  }
  if (kind === 'param') {
    var mn = v('min') === '' ? null : parseFloat(v('min')), mx = v('max') === '' ? null : parseFloat(v('max'));
    if (mn === null && mx === null) { return err('Enter a minimum, a maximum or both.'); }
    if (mn !== null && mx !== null && mn > mx) { return err('The minimum is larger than the maximum.'); }
    var label = v('label'), pid = 'x' + label.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) + S.seq;
    if (S.params.some(function (p) { return p.label.toLowerCase() === label.toLowerCase(); })) { return err('A parameter with this name already exists.'); }
    S.params.push({ id: pid, label: label, unit: v('unit'), min: mn, max: mx, dec: Math.max(0, Math.min(4, parseInt(v('dec'), 10) || 0)), kind: 'lab', group: v('group'), custom: true });
    S.seq += 1;
    logAct(u, '', 'Added parameter ' + label + ' (' + v('group') + '), limit ' + limitText(param(pid)));
    return done();
  }
  if (kind === 'due') { var it2 = itemById(id), old = it2.due; it2.due = parseDate(v('due')); logAct(u, it2.op, 'Changed due date of ' + id + ' from ' + fdate(old) + ' to ' + fdate(it2.due) + ': ' + v('reason')); return done(); }
  if (kind === 'reopen') { var it3 = itemById(id); it3.status = 'Acknowledged'; it3.action += ' [Queried by regulator: ' + v('text') + ']'; logAct(u, it3.op, 'Queried action on ' + id + ': ' + v('text')); return done(); }
  if (kind === 'verify' || kind === 'query') {
    var r = S.results.filter(function (x) { return x.id === id; })[0]; r.status = kind === 'verify' ? 'Verified' : 'Queried'; r.comment = v('comment'); r.reviewBy = who(u); r.reviewAt = t;
    logAct(u, r.op, r.status + ' monitoring result ' + id + (r.comment ? ': ' + r.comment : '')); return done();
  }
  if (kind === 'review') {
    var d = S.docs.filter(function (x) { return x.id === id; })[0]; d.status = v('status'); d.comment = v('comment'); d.reviewBy = who(u); d.reviewAt = t;
    logAct(u, d.op, 'Marked report ' + id + ' as ' + d.status.toLowerCase() + (d.comment ? ': ' + d.comment : '')); return done();
  }
  if (kind === 'incack') {
    var inc = S.incidents.filter(function (x) { return x.id === id; })[0]; inc.status = inc.status === 'Reported' ? 'Acknowledged' : 'Closed'; inc.note = v('comment'); inc.ackBy = who(u); inc.ackAt = t;
    logAct(u, inc.op, inc.status + ' incident ' + id + (inc.note ? ': ' + inc.note : '')); return done();
  }
  if (kind === 'cmp') {
    var c = S.complaints.filter(function (x) { return x.id === id; })[0]; c.status = v('status'); c.note = v('comment'); c.noteBy = who(u); c.noteAt = t;
    logAct(u, c.op, 'Updated community concern ' + id + ' to ' + c.status.toLowerCase() + (c.note ? ': ' + c.note : '')); return done();
  }
}
function flash(m) { var el = $('flash'); el.textContent = m; el.style.display = 'block'; clearTimeout(flash.t); flash.t = setTimeout(function () { el.style.display = 'none'; }, 6000); }

/* ---------------- export ---------------- */
function csvCell(x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }
function download(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
function exportCsv(which) {
  var rows = [], d = isoDate(now());
  if (which === 'actions') { rows.push(['Reference', 'Operator', 'Raised', 'Source', 'Level', 'Description', 'Due', 'Status', 'Overdue', 'Action taken', 'Action by', 'Closed']); S.items.forEach(function (i) { rows.push([i.id, opName(i.op), ftime(i.t), i.origin, i.noticeType || i.level, i.text, fdate(i.due), i.status, overdue(i) ? 'Yes' : 'No', i.action, i.actionBy, ftime(i.closedAt)]); }); }
  if (which === 'lab') { var ps = S.params.filter(function (p) { return p.id !== 'free'; }); rows.push(['Reference', 'Type', 'Reported by', 'Operator', 'Point', 'Laboratory', 'Accreditation', 'Instrument', 'Sample ID', 'Sampled', 'Analysed', 'Status'].concat(ps.map(function (p) { return p.label + (p.unit ? ' (' + p.unit + ')' : ''); })).concat(['Breaches'])); S.results.forEach(function (r) { rows.push([r.id, r.mode || 'Laboratory', r.byRole === 'inspector' ? 'ZEMA inspector' : 'Operator', opName(r.op), ptName(r.point), r.lab, r.accr, r.instrument || '', r.sampleId, fdate(r.sampled), r.analysed ? fdate(r.analysed) : '', r.status].concat(ps.map(function (p) { return r.values[p.id] == null ? '' : r.values[p.id]; })).concat([r.breaches.map(function (b) { return param(b) ? param(b).label : b; }).join('; ')])); }); }
  if (which === 'docs') { rows.push(['Reference', 'Operator', 'From', 'Type', 'Title', 'Period', 'Uploaded', 'Uploaded by', 'File', 'Status', 'Review comment']); S.docs.forEach(function (r) { rows.push([r.id, opName(r.op), r.role, r.type, r.title, r.period, ftime(r.t), r.by, r.file ? r.file.name : '', r.status, r.comment]); }); }
  if (which === 'log') { rows.push(['Time', 'Role', 'Who', 'Operator', 'Activity']); S.log.forEach(function (r) { rows.push([ftime(r.t), r.role, r.name, r.op ? opName(r.op) : '', r.text]); }); }
  download('ecm-' + which + '-' + d + '.csv', rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n'), 'text/csv');
}

/*AUTH*/
/*BIN*/
/* ---------------- events ---------------- */
document.addEventListener('click', function (e) {
  var t = e.target, a;
  if (t.closest && t.closest('tr[data-series]')) { ui.sel = t.closest('tr[data-series]').getAttribute('data-series'); render(); return; }
  if (t.getAttribute('data-cancel')) { closeModal(); return; }
  if (t.id === 'modal-bg') { closeModal(); return; }
  var tab = t.closest && t.closest('#tabs button'); if (tab) { ui.tab = tab.getAttribute('data-tab'); render(); window.scrollTo(0, 0); return; }
  if ((a = t.getAttribute('data-open'))) { var fm = FORMS[a](); openModal(fm[0], fm[1]); return; }
  if ((a = t.getAttribute('data-ack'))) { var it = itemById(a); it.status = 'Acknowledged'; it.ackAt = now(); it.ackBy = who(user()); logAct(user(), it.op, 'Acknowledged ' + a); save(); render(); return; }
  if ((a = t.getAttribute('data-act'))) { var f1 = itemForm('act', itemById(a)); openModal(f1[0], f1[1]); return; }
  if ((a = t.getAttribute('data-due'))) { var f2 = itemForm('due', itemById(a)); openModal(f2[0], f2[1]); return; }
  if ((a = t.getAttribute('data-reopen'))) { var f3 = itemForm('reopen', itemById(a)); openModal(f3[0], f3[1]); return; }
  if ((a = t.getAttribute('data-close'))) { closeItem(itemById(a), user(), 'Accepted by the regulator'); save(); render(); return; }
  if ((a = t.getAttribute('data-verify'))) { var f4 = reviewForm('verify', a); openModal(f4[0], f4[1]); return; }
  if ((a = t.getAttribute('data-query'))) { var f5 = reviewForm('query', a); openModal(f5[0], f5[1]); return; }
  if ((a = t.getAttribute('data-review'))) { var f6 = reviewForm('review', a, ['Under review', 'Accepted', 'Queried']); openModal(f6[0], f6[1]); return; }
  if ((a = t.getAttribute('data-incack'))) { var f7 = reviewForm('incack', a); openModal(f7[0], f7[1]); return; }
  if ((a = t.getAttribute('data-cmp'))) { var f8 = reviewForm('cmp', a, ['Under investigation', 'Resolved']); openModal(f8[0], f8[1]); return; }
  if ((a = t.getAttribute('data-delparam'))) { var p = param(a); if (p) { S.params = S.params.filter(function (x) { return x.id !== a; }); logAct(user(), '', 'Removed parameter ' + p.label); save(); render(); } return; }
  if ((a = t.getAttribute('data-export'))) { exportCsv(a); return; }
  if (t.id === 'pause-btn') { ui.paused = !ui.paused; render(); return; }
  var tw = t.closest && t.closest('[data-twin]'); if (tw) { ui.twinPt = tw.getAttribute('data-twin'); render(); return; }
  if ((a = t.getAttribute('data-onb'))) { var ob = a.split(':'), of = onboardForm(ob[0], siteById(ob[1])); openModal(of[0], of[1]); return; }
  if ((a = t.getAttribute('data-onbapprove'))) { var sa = siteById(a); if (!onboardReady(sa)) { flash('Complete every onboarding step first.'); return; } approveSite(sa, user()); save(); render(); flash(sa.name + ' approved and added to the dashboards. The operator can now sign in and register sensors.'); return; }
  if ((a = t.getAttribute('data-onbreject'))) { openModal('Reject new operator', '<form id="mf" data-kind="onbreject" data-id="' + a + '">' + row('Reason, shown to the operator', '<textarea name="reason" rows="3" required></textarea>') + actionsFooter('Reject')); return; }
  if ((a = t.getAttribute('data-devapprove'))) { var da = devById(a); da.status = 'Approved, awaiting first data'; da.key = randomKey(); da.reviewBy = who(user()); da.reviewAt = now(); logAct(user(), da.op, 'Approved sensor ' + da.id + ' against the ZEMA sensor specifications'); notify('Sensor approved', da.op, 'Sensor ' + da.id + ' approved by ZEMA', 'Open Sensors and use Connection details to configure the logger. Readings count from the first message.', ['Email'], ['operator']); save(); render(); flash('Sensor approved. The operator now sees the connection details.'); return; }
  if ((a = t.getAttribute('data-devreject'))) { openModal('Reject sensor ' + a, '<form id="mf" data-kind="devreject" data-id="' + a + '">' + row('Reason, shown to the operator', '<textarea name="reason" rows="3" required></textarea>') + actionsFooter('Reject sensor')); return; }
  if ((a = t.getAttribute('data-devconnect'))) { var dc = devById(a); openModal('Connection details, ' + dc.id, connectionDetails(dc) + '<div class="form-actions"><button type="button" class="btn" data-cancel="1">Close</button></div>'); return; }
  if ((a = t.getAttribute('data-devtest'))) { var dt = devById(a); dt.status = 'Live'; dt.firstData = now(); addSeriesFor(opById(dt.op)); logAct(user(), dt.op, 'First reading received from sensor ' + dt.id + '; sensor is live'); save(); render(); flash('First reading received. ' + dt.id + ' is live and its readings now count.'); return; }
  if ((a = t.getAttribute('data-devoff'))) { var dfo = devById(a); dfo.status = 'Offline'; logAct(SYS, dfo.op, 'Sensor ' + dfo.id + ' stopped reporting'); save(); render(); return; }
  if ((a = t.getAttribute('data-devon'))) { var dn = devById(a); dn.status = 'Live'; logAct(SYS, dn.op, 'Sensor ' + dn.id + ' reporting again'); save(); render(); return; }
  if (t.id === 'digest-btn') { var nd = overdueDigest(true); save(); render(); flash(nd ? 'Overdue digest sent for ' + nd + ' mine(s).' : 'Nothing is overdue.'); return; }
  if (t.id === 'mr-submit') { submitMonthly(); return; }
  if (t.id === 'gps-btn') { captureGps(); return; }
  if (t.id === 'field-flush') { var nf = flushFieldQueue(); render(); flash(nf ? nf + ' queued entr' + (nf === 1 ? 'y' : 'ies') + ' sent.' : 'Still offline: untick Work offline first.'); return; }
  if (t.id === 'fault-btn') { var fs = series[skey(ui.op, 'out', 'turb')]; fs.stuck = 40; flash('The turbidity probe at the final effluent outlet is now stuck for about 2 minutes. Watch the sensor fault checks.'); render(); return; }
  if ((a = t.getAttribute('data-go'))) { closeModal(); ui.tab = a; render(); return; }
  if ((a = t.getAttribute('data-summary'))) { var sd = S.docs.filter(function (x) { return x.id === a; })[0]; openModal('Summary helper, ' + sd.id, '<p class="small muted">Draft built from the report details and the registers for this mine. Indicative only: read the report itself before deciding.</p>' + aiDocSummary(sd).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '<div class="form-actions"><button type="button" class="btn" data-cancel="1">Close</button></div>'); return; }
  if (t.id === 'breach-btn') { var list = Object.keys(series).filter(function (k) { return series[k].op === ui.op && series[k].point === 'out'; }); var s = series[list[Math.floor(rnd() * list.length)]]; startSpike(s); ui.sel = skey(s.op, s.point, s.param); flash('A breach is being simulated on ' + param(s.param).label + ' at the final effluent outlet. Watch the chart.'); render(); return; }
  if (t.id === 'print-btn') { window.print(); return; }
  if ((a = t.getAttribute('data-auth'))) { ui.auth = a; render(); window.scrollTo(0, 0); return; }
  if ((a = t.getAttribute('data-fill'))) { ui.fillEmail = a; ui.auth = 'signin'; render(); var pwf = document.querySelector('#af input[name=password]'); if (pwf) { pwf.focus(); } return; }
  if ((a = t.getAttribute('data-token'))) { useToken(a); return; }
  if ((a = t.getAttribute('data-approve'))) { var fa = approveForm(acctById(a)); openModal(fa[0], fa[1]); return; }
  if ((a = t.getAttribute('data-reject'))) { var fr = reviewForm('reject', a); fr[0] = 'Reject account'; openModal(fr[0], fr[1]); return; }
  if ((a = t.getAttribute('data-suspend')) || (a = t.getAttribute('data-reactivate'))) { var sa = acctById(a), sus = !!t.getAttribute('data-suspend'); sa.status = sus ? 'Suspended' : 'Active'; sa.approvedBy = who(user()); sa.approvedAt = now(); logAct(user(), sa.op, (sus ? 'Suspended account ' : 'Reactivated account ') + sa.id + ' for ' + sa.email); save(); render(); return; }
  if (t.id === 'signout-btn') { signOut('Signed out'); return; }
  if ((a = t.getAttribute('data-del'))) { var dp = a.split(':'), df = deleteForm(dp[0], dp[1]); openModal(df[0], df[1]); return; }
  if ((a = t.getAttribute('data-restore'))) { restore(parseInt(a, 10), user()); save(); render(); flash('Record restored.'); return; }
  if (t.id === 'data-btn') { openModal('Data and export', dataPanel()); return; }
  if (t.id === 'backup-btn') { download('ecm-backup-' + isoDate(now()) + '.json', JSON.stringify(S), 'application/json'); return; }
  if (t.id === 'reset-btn') { if ($('reset-confirm').value.trim().toUpperCase() === 'RESET') { try { localStorage.removeItem(CONFIG.storageKey); } catch (x) { /* ignore */ } session = null; saveSession(); ui.auth = 'signin'; start(true); closeModal(); flash('Demonstration data reset.'); } else { $('ferr').textContent = 'Type RESET in the box to confirm.'; } return; }
});
document.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target;
  if (f.id === 'f-concern') {
    var v = function (n) { return f.elements[n].value.trim(); };
    readPhotos(f.elements.photos.files).then(function (ph) { var r = api.addComplaint({ name: v('name'), contact: v('contact'), op: v('op'), location: v('location'), desc: v('desc'), photos: ph }, now()); save(); if (!currentAccount()) { ui.auth = 'signin'; } render(); flash('Thank you. Your concern was sent with reference ' + r.id + '.'); }).catch(function (x) { $('err-concern').textContent = x.message; });
    return;
  }
  if (f.id === 'mf') { submitForm(f); }
  if (f.id === 'af') { authSubmit(f); }
});
document.addEventListener('change', function (e) {
  var t = e.target, a;
  if (t.id === 'su-role') { $('su-op').style.display = $('su-org').style.display = t.value === 'operator' ? '' : 'none'; $('su-new').style.display = t.value === 'operator' && $('su-opsel').value === '__new' ? '' : 'none'; return; }
  if (t.getAttribute && t.getAttribute('data-showpw')) { var fm = t.closest('form'); Array.prototype.forEach.call(fm.querySelectorAll('input[name=password]'), function (el) { el.type = t.checked ? 'text' : 'password'; }); return; }
  if (t.id === 'rep-op') { ui.repOp = t.value; render(); return; }
  if (t.id === 'lab-mode') { ui.labMode = t.value; render(); return; }
  if (t.id === 'out-ch') { ui.outCh = t.value; render(); return; }
  if (t.id === 'mr-op') { ui.repOp = t.value; render(); return; }
  if (t.id === 'mr-period') { ui.period = t.value; render(); return; }
  if (t.id === 'field-point') { ui.fieldPt = t.value; return; }
  if (t.id === 'field-offline') { ui.fieldOffline = t.checked; if (!t.checked) { var nq = flushFieldQueue(); render(); if (nq) { flash(nq + ' queued field entr' + (nq === 1 ? 'y' : 'ies') + ' sent.'); } } else { render(); } return; }
  if (t.id === 'su-opsel') { $('su-new').style.display = t.value === '__new' ? '' : 'none'; return; }
  if (t.id === 'twin-op') { ui.twinOp = t.value; render(); return; }
  if (t.id === 'dev-method') { $('dev-platform').style.display = t.value === 'Bridge' ? '' : 'none'; return; }
  if (t.id === 'res-mode') {
    var fm2 = t.closest('form'), md = t.value;
    fm2.querySelector('.res-lab').style.display = md === 'Laboratory' ? '' : 'none'; fm2.querySelector('.res-field').style.display = md === 'Field' ? '' : 'none';
    Array.prototype.forEach.call(fm2.querySelectorAll('tr[data-rk]'), function (tr) { var pid = tr.querySelector('input').name.slice(2), p = param(pid); tr.style.display = p && resParamFor(p, md) ? '' : 'none'; });
    return;
  }
  if (t.id === 'quick') { var qv = t.value; t.value = ''; if (qv) { var qf = FORMS[qv](); openModal(qf[0], qf[1]); } return; }
  if (t.id === 'focus') { ui.focus = t.value; if (t.value) { ui.repOp = t.value; } render(); return; }
  if ((a = t.getAttribute('data-limit'))) {
    var parts = a.split(':'), p = param(parts[0]), val = t.value === '' ? null : parseFloat(t.value), old = p[parts[1]];
    if (val !== null && isNaN(val)) { return; }
    p[parts[1]] = val; logAct(user(), '', 'Changed ' + parts[1] + 'imum of ' + p.label + ' from ' + (old === null ? 'none' : old) + ' to ' + (val === null ? 'none' : val)); save(); render(); return;
  }
  if ((a = t.getAttribute('data-f'))) { fstate(t.getAttribute('data-tab'))[a] = t.value; render(); return; }
  if (t.id === 'restore-file') {
    var file = t.files[0]; if (!file) { return; }
    var r = new FileReader(); r.onload = function () { try { var d = JSON.parse(r.result); if (d.v !== 3 || !d.items) { throw new Error(); } S = d; syncSites(); OPERATORS.forEach(addSeriesFor); rebuildOpenLive(); save(); closeModal(); render(); flash('Backup restored.'); } catch (x) { $('ferr').textContent = 'This file is not a backup from this prototype.'; } }; r.readAsText(file);
  }
});
document.addEventListener('input', function (e) {
  var t = e.target, a = t.getAttribute && t.getAttribute('data-f');
  if (a === 'q') { var pos = t.selectionStart, tabName = t.getAttribute('data-tab'); fstate(tabName).q = t.value; render(); var el = document.querySelector('input[data-f="q"][data-tab="' + tabName + '"]'); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
});
document.addEventListener('keydown', function (e) { touchSession(); if (e.key === 'Escape') { closeModal(); } });
document.addEventListener('mousedown', touchSession);
function dataPanel() {
  return '<p>Export registers as CSV files for Excel, save a full backup, or restore a backup. A backup lets another computer load the same records.</p><div class="bar"><button class="btn alt" data-export="actions">Actions CSV</button><button class="btn alt" data-export="lab">Monitoring results CSV</button><button class="btn alt" data-export="docs">Reports register CSV</button><button class="btn alt" data-export="log">Activity log CSV</button></div>' +
    '<div class="bar"><button class="btn" id="backup-btn">Save full backup</button><label class="btn alt" style="display:inline-block">Restore a backup <input type="file" id="restore-file" accept=".json,application/json" style="display:none"></label></div>' +
    '<h3 class="mt">Reset demonstration</h3><p class="small muted">Deletes everything entered in this browser and reloads the sample records. Type RESET to confirm.</p><div class="bar"><input type="text" id="reset-confirm" size="10"><button class="btn warn" id="reset-btn">Reset demo</button></div><div class="err" id="ferr"></div><div class="form-actions"><button class="btn alt" data-cancel="1">Close</button></div>';
}

/*ONBOARD*/
/*EXTRAS*/
/*LIVELY*/
/*CLIMATE*/
/*READINGS*/
/*IMPACT*/
/*MORE*/
/*CASE*/
/* ---------------- start ---------------- */
function start(fresh) {
  var isNew = fresh ? (S = buildSeed(now()), true) : load();
  if (!window.crypto || !crypto.subtle) { $('main').innerHTML = '<div class="card"><h2 class="page">Secure sign in is not available here</h2><p>Open the prototype from its https web address, or with Chrome, Edge or Firefox.</p></div>'; return; }
  (isNew ? seedAccounts(now()).then(function () { seedRecords(api, now()); }) : Promise.resolve()).then(function () { finishStart(); });
}
function finishStart() {
  loadSession();
  rebuildOpenLive();
  syncSites();
  initSeries();
  var t0 = now();
  warmup = true;
  for (var i = 60; i > 0; i--) { tick(t0 - i * CONFIG.tickMs); }
  warmup = false;
  OPERATORS.forEach(function (o) { windows[o.id] = []; });
  Object.keys(series).forEach(function (k) { var s = series[k]; s.n = 0; s.sum = 0; s.min = Infinity; s.max = -Infinity; s.exceed = 0; s.warn = 0; });
  overdueDigest(false);
  save();
  started = true;
  render();
}
window.addEventListener('online', function () { if (started && currentAccount() && flushFieldQueue()) { render(); flash('Back online: queued field entries sent.'); } });
var started = false;
$('focus').innerHTML = '<option value="">All mines</option>' + OPERATORS.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name + ', ' + o.town) + '</option>'; }).join('');
start(false);
setInterval(function () {
  if (!started) { return; }
  if (session && now() - session.last > CONFIG.sessionMinutes * 60000) { signOut('Signed out after ' + CONFIG.sessionMinutes + ' minutes without activity'); return; }
  if (!currentAccount()) { tick(now()); $('clock').textContent = fclock(now()); return; }
  if (ui.paused) { $('clock').textContent = fclock(now()); return; }
  dirty = false; tick(now());
  if (dirty) { save(); }
  if (document.querySelector('.modal-bg.open')) { $('clock').textContent = fclock(now()); return; }
  var live = { dashboard: 1, overview: 1, ai: 1, twin: 1, sensors: 1 };
  if (ui.tab === 'twin' && $('twin-live')) { $('twin-live').innerHTML = twinLive(); $('clock').textContent = fclock(now()); renderNav(); }
  else if (live[ui.tab] || (dirty && (ui.tab === 'actions'))) { render(); } else { $('clock').textContent = fclock(now()); renderNav(); }
}, CONFIG.tickMs);
window.addEventListener('resize', function () { if (ui.tab === 'dashboard') { drawChart(); } });
})();
