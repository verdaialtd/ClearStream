/* ---------------- delete and restore ---------------- */
var BIN_KINDS = {
  docs: { list: function () { return S.docs; }, label: 'Report', title: function (r) { return r.title; } },
  results: { list: function () { return S.results; }, label: 'Monitoring result', title: function (r) { return (r.mode || 'Laboratory') + ' sample ' + r.sampleId + ', ' + ptName(r.point); } },
  inspections: { list: function () { return S.inspections; }, label: 'Inspection', title: function (r) { return 'Visit on ' + fdate(r.date); } },
  incidents: { list: function () { return S.incidents; }, label: 'Incident', title: function (r) { return r.kind; } },
  complaints: { list: function () { return S.complaints; }, label: 'Community concern', title: function (r) { return r.location; } },
  items: { list: function () { return S.items; }, label: 'Action', title: function (r) { return r.text; } }
};
function isAdmin() { var a = currentAccount(); return !!(a && a.admin); }
function canDelete(kind, r) {
  if (isAdmin()) { return true; }
  var me = who(user());
  if (kind === 'complaints') { return false; }
  if (kind === 'items') { return r.by === me && (r.origin === 'Compliance notice' || r.origin === 'Regulator report' || r.origin === 'Inspection'); }
  return r.by === me;
}
function delBtn(kind, r) { return canDelete(kind, r) ? ' <button class="btn small alt" data-del="' + kind + ':' + r.id + '">Delete</button>' : ''; }
function findRec(kind, id) { var l = BIN_KINDS[kind].list(); for (var i = 0; i < l.length; i++) { if (l[i].id === id) { return l[i]; } } return null; }
function deleteForm(kind, id) {
  var r = findRec(kind, id), k = BIN_KINDS[kind];
  return ['Delete ' + k.label.toLowerCase() + ' ' + id, '<form id="mf" data-kind="delete" data-id="' + kind + ':' + id + '"><p>' + esc(k.title(r)) + '</p><p class="small muted">The record leaves all lists and reports. It is kept in Deleted records with your reason, and a ZEMA administrator can restore it. Linked actions are not deleted.</p>' +
    row('Reason for deleting', '<textarea name="reason" rows="2" required></textarea>') + actionsFooter('Delete')];
}
function doDelete(kind, id, reason, u) {
  var l = BIN_KINDS[kind].list(), r = null;
  for (var i = 0; i < l.length; i++) { if (l[i].id === id) { r = l.splice(i, 1)[0]; break; } }
  if (!r) { return; }
  S.bin = S.bin || [];
  S.bin.unshift({ kind: kind, rec: r, t: now(), by: who(u), reason: reason });
  if (kind === 'items') { rebuildOpenLive(); }
  logAct(u, r.op || '', 'Deleted ' + BIN_KINDS[kind].label.toLowerCase() + ' ' + id + ': ' + reason);
}
function restore(idx, u) {
  var b = S.bin[idx]; if (!b) { return; }
  S.bin.splice(idx, 1);
  var l = BIN_KINDS[b.kind].list(); l.push(b.rec); l.sort(function (x, y) { return y.t - x.t; });
  if (b.kind === 'items') { rebuildOpenLive(); }
  logAct(u, b.rec.op || '', 'Restored ' + BIN_KINDS[b.kind].label.toLowerCase() + ' ' + b.rec.id);
}
R.bin = function () {
  var bin = S.bin || [];
  var h = '<h2 class="page">Deleted records</h2><p class="lead">Records deleted by users, with who deleted them, when and why. Restore puts a record back in its list.</p><div class="card"><table><tr><th>Record</th><th>Type</th><th>Operator</th><th>Deleted</th><th>By</th><th>Reason</th><th class="no-print"></th></tr>';
  if (!bin.length) { h += '<tr><td colspan="7" class="muted">Nothing has been deleted.</td></tr>'; }
  bin.forEach(function (b, i) {
    h += '<tr><td>' + esc(b.rec.id) + '<div class="small muted">' + esc(BIN_KINDS[b.kind].title(b.rec)) + '</div></td><td>' + esc(BIN_KINDS[b.kind].label) + '</td><td>' + esc(b.rec.op ? opName(b.rec.op) : '') + '</td><td class="nw">' + ftime(b.t) + '</td><td>' + esc(b.by) + '</td><td>' + esc(b.reason) + '</td><td class="no-print"><button class="btn small" data-restore="' + i + '">Restore</button></td></tr>';
  });
  return h + '</table></div>';
};
