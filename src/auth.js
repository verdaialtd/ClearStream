/* ---------------- accounts and sign in (demonstration) ----------------
   Passwords are hashed in the browser with PBKDF2 and kept in this browser only.
   Emails are shown on screen because a static site cannot send email.
   Version 0.3 moves accounts to a server with real email delivery. */
var SESSION_KEY = 'ecm-zambia-session';
var session = null;
var enc = new TextEncoder();
function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
function randomToken() { var a = new Uint8Array(16); crypto.getRandomValues(a); return hex(a.buffer); }
function hashPw(pw, salt) {
  return crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']).then(function (key) {
    return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  }).then(hex);
}
function pwProblems(pw) {
  var p = [];
  if (pw.length < 10) { p.push('at least 10 characters'); }
  if (!/[A-Z]/.test(pw)) { p.push('a capital letter'); }
  if (!/[a-z]/.test(pw)) { p.push('a small letter'); }
  if (!/[0-9]/.test(pw)) { p.push('a number'); }
  if (!/[^A-Za-z0-9]/.test(pw)) { p.push('a symbol such as ! or #'); }
  return p;
}
function acctByEmail(e) { e = e.trim().toLowerCase(); for (var i = 0; i < S.accounts.length; i++) { if (S.accounts[i].email === e) { return S.accounts[i]; } } return null; }
function acctById(id) { for (var i = 0; i < S.accounts.length; i++) { if (S.accounts[i].id === id) { return S.accounts[i]; } } return null; }
function currentAccount() { if (!session) { return null; } var a = acctById(session.id); return a && a.status === 'Active' ? a : null; }
function loadSession() {
  try {
    var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (s && s.api && !apiToken()) { s = null; }   /* a server session needs its token, which is dropped when the tab closes */
    if (s && now() - s.last < CONFIG.sessionMinutes * 60000) { session = s; } else { localStorage.removeItem(SESSION_KEY); }
  } catch (e) { session = null; }
}

/* ---------------- server sign in (used when CONFIG.apiBase is set) ---------------- */
function apiToken() { try { return sessionStorage.getItem('ecm-api-token') || ''; } catch (e) { return ''; } }
function apiCall(method, path, body) {
  var h = { 'Content-Type': 'application/json' }, t = apiToken();
  if (t) { h.Authorization = 'Bearer ' + t; }
  return fetch(CONFIG.apiBase.replace(/\/$/, '') + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || j.message || 'Request failed'); e.status = r.status; throw e; } return j; });
  });
}
function apiSignIn(email, pw) {
  return apiCall('POST', '/api/login', { email: email, password: pw }).then(function (r) {
    try { sessionStorage.setItem('ecm-api-token', r.token); } catch (e) { /* ignore */ }
    var id = 'API-' + r.email, a = acctById(id), t = now();
    if (!a) {
      a = { id: id, email: r.email, name: r.name, position: r.role === 'inspector' ? 'ZEMA inspector' : 'Environmental officer', staff: '', role: r.role, op: r.operator || '', org: r.organisation || 'Zambia Environmental Management Agency', admin: !!r.admin,
        salt: '', hash: '', verified: true, status: 'Active', created: t, approvedBy: 'Server', approvedAt: t, lastLogin: null, failed: 0, lockedUntil: 0, token: '', tokenKind: '', tokenExp: 0, fromServer: true };
      S.accounts.push(a);
    }
    a.name = r.name; a.role = r.role; a.op = r.operator || ''; a.admin = !!r.admin; a.status = 'Active';
    return a;
  });
}
function saveSession() { try { if (session) { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } else { localStorage.removeItem(SESSION_KEY); } } catch (e) { /* ignore */ } }
var SYS = { role: 'system', name: 'Sign in service' };
function acctUser(a) { return { role: a.role, name: a.name, position: a.position, staff: a.staff }; }

function seedAccounts(t) {
  S.accounts = [];
  return DEMO_ACCOUNTS.reduce(function (p, d) {
    return p.then(function () {
      var salt = randomToken();
      return hashPw(CONFIG.demoPassword, salt).then(function (h) {
        S.accounts.push({ id: nextRef('USR'), email: d.email, name: d.name, position: d.position, staff: d.staff || '', role: d.role, op: d.op || '', org: d.org || 'Zambia Environmental Management Agency', admin: !!d.admin,
          salt: salt, hash: h, verified: true, status: 'Active', created: t, approvedBy: 'Demonstration setup', approvedAt: t, lastLogin: null, failed: 0, lockedUntil: 0, token: '', tokenKind: '', tokenExp: 0, sample: true });
      });
    });
  }, Promise.resolve());
}

function signOut(reason) {
  var a = currentAccount();
  if (a) { logAct(acctUser(a), a.op, reason || 'Signed out'); save(); }
  try { sessionStorage.removeItem('ecm-api-token'); } catch (e) { /* ignore */ }
  session = null; saveSession(); ui.auth = 'signin'; ui.tab = '';
  closeModal(); render();
  if (reason) { flash(reason); }
}
function touchSession() { if (session) { session.last = now(); if (!touchSession.t || now() - touchSession.t > 15000) { touchSession.t = now(); saveSession(); } } }

/* ---------------- auth screens ---------------- */
function pwField(name, label, auto) {
  return row(label, '<input type="password" name="' + name + '" autocomplete="' + auto + '" required style="width:100%">');
}
function showPw() { return '<label class="small" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-showpw="1"> Show password</label>'; }
var RULES = '<p class="small muted">Password: at least 10 characters with a capital letter, a small letter, a number and a symbol.</p>';
R.auth = function () {
  var v = ui.auth || 'signin', h = '<div class="auth-hero"><div class="auth-intro"><div class="auth-brand"><svg class="auth-mark" width="56" height="56" viewBox="0 0 200 200" aria-hidden="true"><path d="M30 76 q35 -36 70 0 t70 0" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/><path d="M30 106 q35 -36 70 0 t70 0" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity="0.85"/><path d="M30 136 q35 -36 70 0 t70 0" fill="none" stroke="#c9a227" stroke-width="14" stroke-linecap="round"/></svg><span>ClearStream</span></div><h2>Water safety and compliance early warning for Zambia</h2><p>One shared view of mining effluent and tailings for operators and ZEMA inspectors, protecting river water for people and nature.</p><div class="sdg-chips"><span style="background:#26BDE2">SDG 6</span><span style="background:#4C9F38">SDG 3</span><span style="background:#BF8B2E">SDG 12</span><span style="background:#56C02B">SDG 15</span><span style="background:#FD6925">SDG 9</span></div><ul><li>Live readings with early warning and limit breach alerts</li><li>Laboratory results checked against licence limits</li><li>Reports, inspections, notices and incidents with time stamps</li></ul><p class="small">Prototype developed by Verdaia Consulting Ltd in collaboration with the University of Zambia, School of Engineering, Department of Civil and Environmental Engineering. For demonstration and discussion; demonstration limits only.</p></div><div class="auth-panel">' + ((v === 'signin' || v === 'signup') ? '<div class="auth-tabs" role="tablist"><button type="button" role="tab" class="' + (v === 'signin' ? 'on' : '') + '" data-auth="signin">Log in</button><button type="button" role="tab" class="' + (v === 'signup' ? 'on' : '') + '" data-auth="signup">Create account</button></div>' : '');
  if (v === 'signin') {
    h += '<div class="card"><h2 class="page">Log in</h2><p class="lead">Already have an account? Log in with your email and password.</p><form id="af" data-kind="signin">' + row('Email address', '<input type="text" name="email" autocomplete="username" required style="width:100%" value="' + esc(ui.fillEmail || '') + '">') + pwField('password', 'Password', 'current-password') +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' + showPw() + '<button type="button" class="linkbtn" data-auth="forgot">Forgot your password?</button></div>' +
      '<div class="err" id="aerr"></div><div class="form-actions"><button type="submit" class="btn">Log in</button></div></form>' +
      '<p class="mt">Community member? <button class="btn alt small" data-auth="concern">Report a pollution concern</button> or see the <button class="btn alt small" data-auth="public">Public compliance status</button> (no account needed)</p></div>';
  } else if (v === 'signup') {
    h += '<div class="card"><h2 class="page">Create an account</h2><p class="lead">First time here? Sign up once. After you verify your email, a ZEMA administrator approves your account and role before you can sign in.</p><form id="af" data-kind="signup">' +
      row('Full name', '<input type="text" name="name" required style="width:100%">') + row('Work email address', '<input type="email" name="email" required style="width:100%">') +
      '<div class="form-grid">' + row('I am', '<select name="role" id="su-role"><option value="operator">A mine operator</option><option value="inspector">A ZEMA inspector</option></select>') + '<div id="su-op">' + row('Mine or site', '<select name="op" id="su-opsel">' + OPERATORS.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name + ', ' + o.town) + '</option>'; }).join('') + '<option value="__new">My mine is not listed: register a new operator</option></select>') + '</div></div>' +
      '<div id="su-new" style="display:none"><p class="small muted">Register your mine. The system creates the site, standard monitoring points, a default limit register and a sampling schedule. ZEMA then uploads your approved EIS, sets the limits to its conditions and approves.</p><div class="form-grid">' + row('Mine or site name', '<input type="text" name="siteName">') + row('District or town', '<input type="text" name="town">') + row('Latitude (for example -12.55)', '<input type="number" step="any" name="lat">') + row('Longitude (for example 28.24)', '<input type="number" step="any" name="lon">') + '</div>' + row('River catchment (optional)', '<input type="text" name="river" style="width:100%">') + '</div>' +
      '<div id="su-org">' + row('Company or institution name', '<input type="text" name="org" style="width:100%" placeholder="For example Demo Cobalt and Copper C Ltd">') + '</div>' +
      pwField('password', 'Password', 'new-password') + showPw() + RULES +
      '<div class="err" id="aerr"></div><div class="form-actions"><button type="button" class="btn alt" data-auth="signin">I already have an account</button><button type="submit" class="btn">Create account</button></div></form></div>';
  } else if (v === 'forgot') {
    h += '<div class="card"><h2 class="page">Forgot password</h2><p class="lead">Enter your email address. If an account exists, a reset link is sent to it.</p><form id="af" data-kind="forgot">' + row('Email address', '<input type="text" name="email" required style="width:100%">') +
      '<div class="err" id="aerr"></div><div class="form-actions"><button type="button" class="btn alt" data-auth="signin">Back to sign in</button><button type="submit" class="btn">Send reset link</button></div></form></div>';
  } else if (v === 'reset') {
    h += '<div class="card"><h2 class="page">Set a new password</h2><form id="af" data-kind="reset">' + pwField('password', 'New password', 'new-password') + showPw() + RULES +
      '<div class="err" id="aerr"></div><div class="form-actions"><button type="submit" class="btn">Save new password</button></div></form></div>';
  } else if (v === 'mail') {
    var m = ui.mail;
    h += '<div class="note"><b>Demonstration email.</b> In the real system this message is emailed to ' + esc(m.to) + '. It is shown here because this prototype cannot send email.</div>' +
      '<div class="card"><dl class="kv small"><dt>From</dt><dd>ClearStream (no reply)</dd><dt>To</dt><dd>' + esc(m.to) + '</dd><dt>Subject</dt><dd>' + esc(m.subject) + '</dd><dt>Sent</dt><dd>' + ftime(m.t) + '</dd></dl><hr style="border:0;border-top:1px solid var(--line);margin:12px 0">' +
      m.body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '<p><button class="btn" data-token="' + esc(m.token) + '">' + esc(m.button) + '</button></p><p class="small muted">This link expires in ' + m.hours + ' hours. If you did not ask for this, ignore this email.</p></div>' +
      '<p class="mt"><button class="btn alt small" data-auth="signin">Back to sign in</button></p>';
  } else if (v === 'sent') {
    h += '<div class="card"><h2 class="page">Check your email</h2><p>If an account exists for that address, a password reset link has been sent.</p><button class="btn alt" data-auth="signin">Back to sign in</button></div>';
  } else if (v === 'public') {
    h += publicPage();
  } else if (v === 'concern') {
    h += '<div class="card"><h2 class="page">Report a pollution concern</h2><p class="lead">No account needed. Your name and contact are optional.</p>' + concernForm() + '</div><p class="mt"><button class="btn alt small" data-auth="signin">Back to sign in</button></p>';
  }
  return h + '<div class="auth-dev"><div class="small muted">Developed by</div><div class="auth-logos"><img src="' + $('logo-verdaia').src + '" alt="Verdaia Consulting Ltd logo"><img src="' + $('logo-unza').src + '" alt="University of Zambia logo"></div><div class="small muted">Verdaia Consulting Ltd, in collaboration with the University of Zambia, School of Engineering, Department of Civil and Environmental Engineering</div></div></div></div>';
};
function sendMail(a, kind) {
  a.token = randomToken(); a.tokenKind = kind; a.tokenExp = now() + (kind === 'verify' ? 24 : 1) * 3600000;
  ui.mail = kind === 'verify'
    ? { to: a.email, subject: 'Verify your email address', t: now(), token: a.token, hours: 24, button: 'Verify my email address',
        body: ['Hello ' + a.name + ',', 'Thank you for creating an account on ClearStream.', 'Please confirm that this is your email address. After that, a ZEMA administrator will review your account before you can sign in.'] }
    : { to: a.email, subject: 'Reset your password', t: now(), token: a.token, hours: 1, button: 'Reset my password',
        body: ['Hello ' + a.name + ',', 'We received a request to reset the password for your ClearStream account.', 'Use the button below to choose a new password.'] };
  ui.auth = 'mail';
}
function authSubmit(f) {
  var kind = f.getAttribute('data-kind'), v = function (n) { var e = f.elements[n]; return e ? e.value.trim() : ''; };
  var err = function (m) { $('aerr').textContent = m; };
  if (!window.crypto || !crypto.subtle) { return err('This browser does not allow secure sign in from this location. Open the prototype from its https web address.'); }
  if (kind === 'signin' && CONFIG.apiBase) {
    var spw = f.elements.password.value;
    apiSignIn(v('email'), spw).then(function (a) {
      a.lastLogin = now(); session = { id: a.id, last: now(), api: true }; saveSession();
      ui.role = a.role; if (a.role === 'operator') { ui.op = a.op; ui.sel = a.op + '|out|ec'; }
      ui.tab = TABS[a.role][0][0]; ui.fillEmail = '';
      logAct(acctUser(a), a.op, 'Signed in'); ui.prompt = true; save(); render();
    }).catch(function (e) {
      err(e.status === 401 || e.status === 423 || e.status === 403 ? e.message : 'The server cannot be reached. Check your connection and try again.');
    });
    return;
  }
  if (kind === 'signin') {
    var a = acctByEmail(v('email')), pw = f.elements.password.value;
    if (!a) { logAct(SYS, '', 'Failed sign in for ' + v('email').toLowerCase() + ': no such account'); save(); return err('Email or password is not correct.'); }
    if (a.lockedUntil > now()) { return err('Too many failed attempts. Try again after ' + ftime(a.lockedUntil).split(', ')[1] + ' or reset your password.'); }
    hashPw(pw, a.salt).then(function (h) {
      if (h !== a.hash) {
        a.failed += 1;
        if (a.failed >= CONFIG.maxFailed) { a.lockedUntil = now() + CONFIG.lockMinutes * 60000; a.failed = 0; logAct(SYS, a.op, 'Account ' + a.email + ' locked for ' + CONFIG.lockMinutes + ' minutes after ' + CONFIG.maxFailed + ' failed sign ins'); }
        else { logAct(SYS, a.op, 'Failed sign in for ' + a.email + ': wrong password'); }
        save(); return err('Email or password is not correct.');
      }
      if (a.status === 'Pending verification') { return err('Verify your email address first. Use the link in the verification email, or create the account again to resend it.'); }
      if (a.status === 'Pending approval') { return err(siteById(a.op) && siteById(a.op).status === 'Onboarding' ? 'Your email is verified. ZEMA is setting up your mine: uploading the approved EIS, setting the limits and licence. You can sign in once ZEMA approves it.' : 'Your email is verified. A ZEMA administrator must approve your account before you can sign in.'); }
      if (a.status !== 'Active') { return err('This account is ' + a.status.toLowerCase() + '. Contact a ZEMA administrator.'); }
      a.failed = 0; a.lastLogin = now();
      session = { id: a.id, last: now() }; saveSession();
      ui.role = a.role; if (a.role === 'operator') { ui.op = a.op; ui.sel = a.op + '|out|ec'; }
      ui.tab = TABS[a.role][0][0]; ui.fillEmail = '';
      logAct(acctUser(a), a.op, 'Signed in'); ui.prompt = true; save(); render();
    });
    return;
  }
  if (kind === 'signup') {
    var email = v('email').toLowerCase(), p1 = f.elements.password.value, role = v('role');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { return err('Enter a valid email address.'); }
    var ex = acctByEmail(email);
    if (ex && ex.status !== 'Pending verification') { return err('An account with this email already exists. Sign in or use Forgot password.'); }
    var probs = pwProblems(p1); if (probs.length) { return err('The password needs ' + probs.join(', ') + '.'); }
    if (role === 'operator' && !v('org')) { return err('Enter your company or institution name.'); }
    var newSite = role === 'operator' && v('op') === '__new';
    if (newSite) {
      var la = parseFloat(v('lat')), lo = parseFloat(v('lon'));
      if (!v('siteName') || !v('town')) { return err('Enter the mine or site name and the district or town.'); }
      if (isNaN(la) || isNaN(lo) || la > -8 || la < -18.5 || lo < 21.9 || lo > 33.8) { return err('Enter a latitude between -8 and -18.5 and a longitude between 21.9 and 33.8 (inside Zambia).'); }
    }
    var salt = randomToken();
    hashPw(p1, salt).then(function (h) {
      var a = ex || { id: nextRef('USR'), created: now(), failed: 0, lockedUntil: 0, lastLogin: null, admin: false, approvedBy: '', approvedAt: null };
      a.email = email; a.name = v('name'); a.position = ''; a.role = role; a.op = role === 'operator' ? (newSite ? createSite({ siteName: v('siteName'), org: v('org'), town: v('town'), lat: v('lat'), lon: v('lon'), river: v('river') }, v('name')).id : v('op')) : ''; a.org = role === 'operator' ? v('org') : 'Zambia Environmental Management Agency'; a.staff = '';
      a.salt = salt; a.hash = h; a.verified = false; a.status = 'Pending verification';
      if (!ex) { S.accounts.push(a); }
      logAct({ role: role, name: a.name }, a.op, 'Created account ' + a.id + ' for ' + email + ' as ' + (role === 'inspector' ? 'ZEMA inspector' : 'operator, ' + opName(a.op)) + '; verification email sent');
      sendMail(a, 'verify'); save(); render();
    });
    return;
  }
  if (kind === 'forgot') {
    var b = acctByEmail(v('email'));
    if (b && b.verified && b.status !== 'Rejected') { sendMail(b, 'reset'); logAct(SYS, b.op, 'Password reset email sent to ' + b.email); }
    else { ui.auth = 'sent'; logAct(SYS, '', 'Password reset requested for ' + v('email').toLowerCase() + ', no email sent'); }
    save(); render(); return;
  }
  if (kind === 'reset') {
    var c = acctById(ui.resetFor), q1 = f.elements.password.value;
    if (!c) { return err('This reset link is no longer valid.'); }
    var pr = pwProblems(q1); if (pr.length) { return err('The password needs ' + pr.join(', ') + '.'); }
    var s2 = randomToken();
    hashPw(q1, s2).then(function (h) { c.salt = s2; c.hash = h; c.failed = 0; c.lockedUntil = 0; logAct(acctUser(c), c.op, 'Password reset'); save(); ui.auth = 'signin'; ui.fillEmail = c.email; render(); flash('Password changed. Sign in with your new password.'); });
  }
}
function useToken(tok) {
  var a = null; S.accounts.forEach(function (x) { if (x.token && x.token === tok) { a = x; } });
  if (!a || a.tokenExp < now()) { ui.auth = 'signin'; render(); flash('This link has expired or was already used.'); return; }
  var kind = a.tokenKind; a.token = ''; a.tokenKind = '';
  if (kind === 'verify') {
    a.verified = true; a.status = 'Pending approval';
    logAct({ role: a.role, name: a.name }, a.op, 'Verified email ' + a.email + '; account waiting for approval');
    save(); ui.auth = 'signin'; ui.fillEmail = a.email; render(); flash(siteById(a.op) && siteById(a.op).status === 'Onboarding' ? 'Email verified. ZEMA will now set up your mine (approved EIS, limits, licence). You can sign in once it is approved.' : 'Email verified. A ZEMA administrator must approve your account before you can sign in.');
  } else { ui.resetFor = a.id; ui.auth = 'reset'; save(); render(); }
}

/* ---------------- account administration ---------------- */
R.accounts = function () {
  var list = applyF('accounts', S.accounts, function (a) { return a.status; }, function (a) { return a.name + ' ' + a.email + ' ' + a.position + ' ' + a.staff + ' ' + opName(a.op); });
  var h = '<h2 class="page">User accounts</h2><p class="lead">New accounts verify their email, then wait here for approval. Approve only people you can confirm, and check the role and mine before approving.</p>' +
    filterBar('accounts', ['Pending verification', 'Pending approval', 'Active', 'Suspended', 'Rejected'], false) + '</div><div class="card"><table><tr><th>Name and email</th><th>Role</th><th>Created</th><th>Email verified</th><th>Last sign in</th><th>Status</th><th class="no-print"></th></tr>';
  list.forEach(function (a) {
    var b = '', me = currentAccount();
    if (a.status === 'Pending approval' && siteById(a.op) && siteById(a.op).status === 'Onboarding') { b = '<button class="btn small" data-go="onboarding">Complete onboarding</button>'; }
    else if (a.status === 'Pending approval') { b = '<button class="btn small" data-approve="' + a.id + '">Approve</button> <button class="btn small alt" data-reject="' + a.id + '">Reject</button>'; }
    else if (a.status === 'Active' && (!me || me.id !== a.id)) { b = '<button class="btn small alt" data-suspend="' + a.id + '">Suspend</button>'; }
    else if (a.status === 'Suspended') { b = '<button class="btn small alt" data-reactivate="' + a.id + '">Reactivate</button>'; }
    h += '<tr><td>' + esc(a.name) + sampleTag(a) + '<div class="small muted">' + esc(a.email) + '</div></td><td>' + esc(a.admin ? 'ZEMA administrator' : a.role === 'inspector' ? 'ZEMA inspector' : 'Operator') + '<div class="small muted">' + esc([a.org, a.role === 'operator' ? opName(a.op) : a.staff].filter(Boolean).join(', ')) + '</div></td><td class="nw">' + ftime(a.created) + '</td><td>' + (a.verified ? pill('Yes', 'ok') : pill('No', 'neutral')) + '</td><td class="nw">' + (a.lastLogin ? ftime(a.lastLogin) : '<span class="muted">Never</span>') + '</td><td>' +
      pill(a.status, a.status === 'Active' ? 'ok' : a.status === 'Pending approval' ? 'warn' : a.status === 'Pending verification' ? 'neutral' : 'bad') + (a.approvedAt && a.approvedBy ? '<div class="small muted">' + esc(a.status === 'Active' ? 'Approved' : 'Updated') + ' by ' + esc(a.approvedBy) + '</div>' : '') + '</td><td class="no-print">' + b + '</td></tr>';
  });
  return h + '</table></div>';
};
function approveForm(a) {
  return ['Approve account, ' + a.name, '<form id="mf" data-kind="approve" data-id="' + a.id + '"><p class="small">' + esc(a.email) + (a.org ? ', ' + esc(a.org) : '') + '</p><div class="form-grid">' +
    row('Role', '<select name="role"><option value="operator"' + (a.role === 'operator' ? ' selected' : '') + '>Operator</option><option value="inspector"' + (a.role === 'inspector' ? ' selected' : '') + '>ZEMA inspector</option></select>') +
    row('Mine (operators only)', opSelect('op', a.op || 'c')) + '</div>' +
    '<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="admin"> Also a ZEMA administrator (can approve accounts)</label>' + actionsFooter('Approve account')];
}
