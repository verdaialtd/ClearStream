/* ---------------- AI insights (demonstration models) ----------------
   Four simple models that run in the browser on the simulated data.
   They are placeholders with fixed demonstration coefficients. Real models must be
   trained and validated on paired probe and laboratory data from Zambian sites.
   Outputs are indicative only and never create compliance actions on their own. */
var AI = {
  /* Surrogate estimates: heavy metals and sulphate from conductivity, pH and turbidity */
  surrogate: {
    cu: function (ec, ph, tu) { return Math.max(0, 0.00085 * ec - 0.06 * (ph - 7) + 0.004 * tu - 0.25); },
    mn: function (ec, ph, tu) { return Math.max(0, 0.0007 * ec - 0.08 * (ph - 7) + 0.002 * tu - 0.2); },
    so4: function (ec) { return Math.max(0, 0.55 * ec); }
  },
  forecastWindow: 20,      /* readings used for the trend */
  forecastAhead: 100,      /* readings looked ahead (about 5 minutes at 3 second readings) */
  flatlineCount: 15,       /* identical readings in a row that suggest a stuck probe */
  driftTolerance: { ph: 0.5, ec: 0.2, turb: 0.3 }   /* pH in units, others as a fraction */
};
function aiMean(a) { var s = 0; a.forEach(function (x) { s += x; }); return a.length ? s / a.length : 0; }
function aiRecent(s, n) { return s.values.slice(Math.max(0, s.values.length - n)); }
function aiNowVal(op, pt, pm) { var s = series[skey(op, pt, pm)]; return s ? aiMean(aiRecent(s, 5)) : null; }

/* 1. Surrogate estimates for points with conductivity probes */
function aiSurrogates(opId) {
  var out = [];
  POINTS.forEach(function (pt) {
    if (pt.live.indexOf('ec') < 0 || !liveFeed(opId, pt.id, 'ec') || !liveFeed(opId, pt.id, 'ph') || !liveFeed(opId, pt.id, 'turb')) { return; }
    var ec = aiNowVal(opId, pt.id, 'ec'), ph = aiNowVal(opId, pt.id, 'ph'), tu = aiNowVal(opId, pt.id, 'turb');
    [['cu', AI.surrogate.cu(ec, ph, tu)], ['mn', AI.surrogate.mn(ec, ph, tu)], ['so4', AI.surrogate.so4(ec)]].forEach(function (x) {
      var p = param(x[0]); if (!p) { return; } p = pfor(p, opId);
      var last = S.results.filter(function (r) { return r.op === opId && r.point === pt.id && r.values[x[0]] != null; })[0];
      out.push({ point: pt.id, param: p, est: x[1], over: !within(p, x[1]), near: p.max !== null && x[1] > 0.8 * p.max, last: last });
    });
  });
  return out;
}

/* 2. Sensor fault checks: stuck probe, isolated spike, probe against field or laboratory value */
function aiFaults(opId) {
  var out = [];
  POINTS.forEach(function (pt) {
    pt.live.forEach(function (pm) {
      var s = series[skey(opId, pt.id, pm)], p = param(pm); if (!s || !liveFeed(opId, pt.id, pm)) { return; }
      var v = aiRecent(s, AI.flatlineCount);
      if (v.length >= AI.flatlineCount && v.every(function (x) { return x === v[0]; })) { out.push({ point: pt.id, param: p, kind: 'Possible stuck probe', text: 'The last ' + AI.flatlineCount + ' readings are identical (' + fmtVal(p, v[0]) + '). Check the probe and logger.' }); }
      var w = aiRecent(s, 30);
      for (var i = 1; i < w.length - 1; i++) {
        var jump = Math.abs(w[i] - w[i - 1]), back = Math.abs(w[i] - w[i + 1]);
        if (jump > 8 * s.sd && back > 8 * s.sd) { out.push({ point: pt.id, param: p, kind: 'Isolated spike', text: 'One reading of ' + fmtVal(p, w[i]) + ' jumped and returned at once. Likely electrical noise; it is still recorded.' }); break; }
      }
      var tol = AI.driftTolerance[pm]; if (tol === undefined) { return; }
      var ref = S.results.filter(function (r) { return r.op === opId && r.point === pt.id && r.values[pm] != null && now() - r.sampled < 30 * DAY; })[0];
      if (!ref) { return; }
      var probe = aiMean(aiRecent(s, 20)), manual = ref.values[pm];
      var diff = pm === 'ph' ? Math.abs(probe - manual) : Math.abs(probe - manual) / Math.max(manual, 1e-6);
      if (diff > tol) { out.push({ point: pt.id, param: p, kind: 'Probe and manual result differ', text: 'Probe average ' + fmtVal(p, probe) + ' against ' + (ref.mode || 'Laboratory').toLowerCase() + ' result ' + fmtVal(p, manual) + ' (' + ref.id + ', ' + fdate(ref.sampled) + '). Possible drift or fouling: calibrate the probe.' }); }
    });
  });
  return out;
}

/* 3. Breach forecasting: straight line trend over recent readings */
function aiForecasts(opId) {
  var out = [];
  POINTS.forEach(function (pt) {
    pt.live.forEach(function (pm) {
      var s = series[skey(opId, pt.id, pm)], p = pfor(param(pm), opId); if (!s || !liveFeed(opId, pt.id, pm)) { return; }
      var y = aiRecent(s, AI.forecastWindow), n = y.length; if (n < 8) { return; }
      var mx = (n - 1) / 2, my = aiMean(y), num = 0, den = 0;
      y.forEach(function (v, i) { num += (i - mx) * (v - my); den += (i - mx) * (i - mx); });
      var slope = num / den, cur = my + slope * (n - 1 - mx);
      if (!within(p, cur)) { out.push({ point: pt.id, param: p, cur: cur, ahead: 0, slope: slope }); return; }
      var limit = null;
      if (slope > 0 && p.max !== null) { limit = p.max; } else if (slope < 0 && p.min !== null) { limit = p.min; }
      if (limit === null || slope === 0) { return; }
      var steps = (limit - cur) / slope;
      if (steps > 0 && steps <= AI.forecastAhead) { out.push({ point: pt.id, param: p, cur: cur, ahead: Math.ceil(steps), slope: slope }); }
    });
  });
  return out;
}
function aiAheadText(steps) { var sec = steps * CONFIG.tickMs / 1000; return steps === 0 ? 'already outside the limit' : 'in about ' + steps + ' reading' + (steps === 1 ? '' : 's') + ' (about ' + (sec < 90 ? Math.round(sec) + ' seconds' : Math.round(sec / 60) + ' minutes') + ' at the current reading rate)'; }

/* 4. Report summary helper: rule based draft from the report record and linked registers */
var AI_TERMS = ['copper', 'cobalt', 'manganese', 'lead', 'arsenic', 'cadmium', 'zinc', 'sulphate', 'seepage', 'spill', 'overflow', 'exceed', 'breach', 'freeboard', 'tailings', 'pH', 'conductivity', 'turbidity', 'corrective', 'calibration', 'complaint'];
function aiDocSummary(d) {
  var txt = (d.title + ' ' + (d.notes || '')).toLowerCase(), hits = AI_TERMS.filter(function (w) { return txt.indexOf(w.toLowerCase()) >= 0; });
  var st = opStats(d.op), res = S.results.filter(function (r) { return r.op === d.op && r.breaches.length; });
  var linked = S.items.filter(function (it) { return it.link === d.id; });
  var lines = [];
  lines.push(d.type + ' for ' + (d.period || 'an unstated period') + ' from ' + (d.role === 'operator' ? opName(d.op) : 'the regulator to ' + opName(d.op)) + ', uploaded ' + ftime(d.t) + '.');
  lines.push(d.notes ? 'Notes: ' + (d.notes.match(/^[^.!?]*[.!?]?/) || [d.notes])[0] : 'No notes were entered with the upload.');
  lines.push(hits.length ? 'Topics mentioned: ' + hits.join(', ') + '.' : 'No compliance topics were found in the title or notes.');
  lines.push('Context for this mine now: ' + st.open + ' open items (' + st.overdue + ' overdue), ' + st.breach + ' open limit breaches, ' + st.incidents + ' open incidents, ' + res.length + ' monitoring result(s) with breaches on record.');
  if (linked.length) { lines.push('Required actions linked to this report: ' + linked.length + ', of which ' + linked.filter(function (x) { return x.status !== 'Closed'; }).length + ' still open.'); }
  var focus = [];
  if (st.overdue) { focus.push('ask about the overdue items'); }
  if (st.breach || res.length) { focus.push('check the report explains the breaches and corrective actions'); }
  if (hits.indexOf('seepage') >= 0 || hits.indexOf('spill') >= 0) { focus.push('confirm the incident follow up'); }
  lines.push(focus.length ? 'Suggested review focus: ' + focus.join('; ') + '.' : 'Suggested review focus: routine check of completeness.');
  return lines;
}

function aiBanner() { return '<div class="card" style="border-left:4px solid var(--gold)"><p class="small" style="margin:0"><b>Indicative only.</b> These are demonstration models running on simulated data. They support judgement but are not compliance evidence: field and laboratory results remain the record. Models must be trained and validated on site data before use.</p></div>'; }
R.ai = function () {
  var ops = ui.role === 'operator' ? [opById(ui.op)] : OPERATORS.filter(function (o) { return !ui.focus || o.id === ui.focus; });
  var h = '<h2 class="page">AI insights</h2><p class="lead">Surrogate estimates, sensor fault checks, breach forecasts and a report summary helper. Updated with each live reading.</p>' + aiBanner();
  h += ui.role === 'operator' ? '<div class="bar no-print mt"><button class="btn alt" id="fault-btn">Simulate a stuck probe</button></div>' : '';
  ops.forEach(function (op) {
    var su = aiSurrogates(op.id), fa = aiFaults(op.id), fc = aiForecasts(op.id);
    h += '<div class="card mt"><h3>' + esc(op.name) + ', ' + esc(op.town) + '</h3>';
    h += '<h4>Surrogate estimates from live probes</h4>' + (su.length ? '' : '<p class="muted small">Needs live conductivity, pH and turbidity from approved sensors.</p>') + '<table><tr><th>Point</th><th>Parameter</th><th>Estimate</th><th>Limit</th><th>Signal</th><th>Last measured</th></tr>';
    su.forEach(function (x) {
      h += '<tr><td>' + esc(ptName(x.point)) + '</td><td>' + esc(x.param.label) + '</td><td class="nw">' + fmtVal(x.param, x.est) + '</td><td class="nw">' + esc(limitText(x.param)) + '</td><td>' + (x.over ? pill('Indicative exceedance: take a confirming sample', 'bad') : x.near ? pill('Approaching limit', 'warn') : pill('Within limit', 'ok')) + '</td><td class="small">' + (x.last ? fmtVal(x.param, x.last.values[x.param.id]) + ', ' + esc(x.last.id) + ', ' + fdate(x.last.sampled) : '<span class="muted">No result yet</span>') + '</td></tr>';
    });
    h += '</table>';
    h += '<h4 class="mt">Sensor fault checks</h4>' + (fa.length ? '<table><tr><th>Point</th><th>Parameter</th><th>Check</th><th>Detail</th></tr>' + fa.map(function (x) { return '<tr><td>' + esc(ptName(x.point)) + '</td><td>' + esc(x.param.label) + '</td><td>' + pill(x.kind, 'warn') + '</td><td class="small">' + esc(x.text) + '</td></tr>'; }).join('') + '</table>' : '<p class="muted small">No probe faults suspected.</p>');
    h += '<h4 class="mt">Breach forecast</h4>' + (fc.length ? '<table><tr><th>Point</th><th>Parameter</th><th>Trend value</th><th>Limit</th><th>Forecast</th></tr>' + fc.map(function (x) { return '<tr><td>' + esc(ptName(x.point)) + '</td><td>' + esc(x.param.label) + '</td><td class="nw">' + fmtVal(x.param, x.cur) + '</td><td class="nw">' + esc(limitText(x.param)) + '</td><td>' + pill(x.ahead === 0 ? 'Outside limit now' : 'Limit likely crossed', 'bad') + ' <span class="small">' + esc(aiAheadText(x.ahead)) + '</span></td></tr>'; }).join('') + '</table>' : '<p class="muted small">No limit crossing expected in the next ' + AI.forecastAhead + ' readings on the current trend.</p>');
    var docs = S.docs.filter(function (d) { return d.op === op.id; }).slice(0, 3);
    h += '<h4 class="mt">Report summary helper</h4>' + (docs.length ? docs.map(function (d) { return '<p class="small"><b>' + esc(d.id) + ', ' + esc(d.title) + '.</b> ' + esc(aiDocSummary(d).join(' ')) + '</p>'; }).join('') : '<p class="muted small">No reports uploaded yet.</p>');
    h += '</div>';
  });
  return h;
};
function aiCount(opId) { return aiSurrogates(opId).filter(function (x) { return x.over; }).length + aiFaults(opId).length + aiForecasts(opId).length; }
