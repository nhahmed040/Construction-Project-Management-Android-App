/* Online backup and shared projects (Firebase Realtime Database + Firebase Auth, REST only).
   Part 1 is pure merge logic (unit-tested in Node). Part 2 talks to the network through an
   injected fetch, so it can be tested against a mock server. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBSync = factory();
})(this, function () {
  'use strict';

  /* ---------- part 1: hashing ---------- */
  function hash(text) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0, ch; i < text.length; i++) {
      ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  /* ---------- part 2: network ---------- */
  var DB_RE = /^https:\/\/[a-z0-9-]+(?:-default-rtdb)?(?:\.[a-z0-9-]+)*\.(?:firebaseio\.com|firebasedatabase\.app)$/i;
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function cleanDbUrl(u) {
    u = String(u || '').trim().replace(/^["'<\s]+|["'>\s]+$/g, '');
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    u = u.replace(/^http:\/\//i, 'https://');
    var m = /^(https:\/\/[^\/?#\s]+)/i.exec(u);       // keep only the host: drop any path, .json or query
    u = m ? m[1].toLowerCase() : '';
    return DB_RE.test(u) ? u : '';
  }
  function randomString(n, alphabet) {
    var out = '', buf = new Uint8Array(n), i;
    var c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : null;
    if (c) c.getRandomValues(buf); else for (i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
    for (i = 0; i < n; i++) out += alphabet.charAt(buf[i] % alphabet.length);
    return out;
  }
  /* ---------- shared projects: records merged one by one ----------
     A project is split into records (info, boq order, one per BoQ row / certificate / bill / worker / attendance).
     Every online record is { u: time of the edit, d: the record as JSON text } or { u, x: 1 } when it was deleted. */
  function stable(o) {
    if (o === null || typeof o !== 'object') return JSON.stringify(o);
    if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
    return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(o[k]); }).join(',') + '}';
  }
  function rsig(o) { return hash(stable(o)); }
  /* a: { local: {key: record}, S: {key: signature at the last sync, '-' = absent}, U: {key: online time last seen},
          remote: {key: {u, d|x}} | null, canWrite, now }
     -> { merged: {key: record}, S, U, push: {key: {u, d|x}}, changed, conflicts } */
  function mergeRecs(a) {
    var local = a.local || {}, remote = a.remote || {}, S0 = a.S || {}, U0 = a.U || {};
    var merged = {}, S = {}, U = {}, push = {}, changed = false, conflicts = 0, seen = {};
    Object.keys(local).concat(Object.keys(remote), Object.keys(S0)).forEach(function (key) {
      if (seen[key]) return;
      seen[key] = true;
      var L = local[key], ls = L === undefined ? '-' : rsig(L);
      var has = Object.prototype.hasOwnProperty.call(S0, key), base = has ? S0[key] : (L === undefined ? '-' : null);
      var localChanged = ls !== base;
      var R = remote[key], ru = R ? Number(R.u) || 0 : 0, lu = U0[key] || 0;
      // lu is the exact online time seen last, so any other time means a new edit, also an earlier one: it came from a phone whose clock is behind
      var remoteNew = !!R && ru !== lu;
      var stampAt = Math.max(a.now, ru + 1, lu + 1);   // never earlier than the edit it replaces, even when this phone's clock is behind
      function takeRemote() {
        var rec;
        if (R && !R.x) { try { rec = JSON.parse(R.d); } catch (e) { rec = undefined; } }
        if (rec && typeof rec === 'object') {
          if (ls === '-' || rsig(rec) !== ls) changed = true;
          merged[key] = rec; U[key] = ru;
        } else {
          if (L !== undefined) changed = true;
          U[key] = ru;
        }
      }
      var may = a.canWriteKey ? !!a.canWriteKey(key) : !!a.canWrite;
      if (localChanged && !may) { takeRemote(); return; }                 // view only: this phone's edits are dropped
      if (localChanged) {
        if (remoteNew) conflicts++;
        push[key] = L === undefined ? { u: stampAt, x: 1 } : { u: stampAt, d: JSON.stringify(L) };
        if (L !== undefined) merged[key] = L;
        U[key] = stampAt;
        return;
      }
      if (remoteNew) { takeRemote(); return; }
      if (L !== undefined) merged[key] = L;
      if (U0[key]) U[key] = U0[key];
    });
    Object.keys(merged).forEach(function (k) { S[k] = rsig(merged[k]); });
    Object.keys(U).forEach(function (k) { if (merged[k] === undefined) S[k] = '-'; });
    return { merged: merged, S: S, U: U, push: push, changed: changed, conflicts: conflicts };
  }
  function newProjectId() { return 'sp' + randomString(12, 'abcdefghjkmnpqrstuvwxyz23456789'); }
  var CODE_LETTER = { edit: 'E', view: 'V', engineer: 'G', supervisor: 'R', site: 'F', accountant: 'A' };
  var LETTER_ROLE = { E: 'edit', V: 'view', G: 'engineer', R: 'supervisor', F: 'site', A: 'accountant' };
  function newInviteCode(role) { return (CODE_LETTER[role] || 'V') + randomString(7, CODE_ALPHABET.replace(/[EVGRFA]/g, '')); }
  function parseShare(text) {
    text = String(text || '');
    var m = /^\s*([a-z0-9]{6,20})[.\-\s]+([A-Za-z0-9]{6,12})\s*$/.exec(text);
    if (!m) m = /(?:^|[^A-Za-z0-9])(s[bp][a-z0-9]{6,18})[.\-]([A-Za-z0-9]{6,12})(?![A-Za-z0-9])/.exec(text);   // a whole message with the code inside it
    var code = m ? m[2].toUpperCase() : '';
    return m && LETTER_ROLE[code.charAt(0)] ? { bookId: m[1], code: code, role: LETTER_ROLE[code.charAt(0)] } : null;
  }

  function CloudError(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  /* env: { fetch, store:{get(),set(obj)}, now() }  - store keeps {dbUrl, apiKey, email, uid, idToken, refresh, exp} */
  function createCloud(env) {
    var now = env.now || function () { return Date.now(); };
    function cfg() {
      var c = env.store.get() || {}, d = env.defaults || {};
      if (d.dbUrl) c.dbUrl = d.dbUrl;          // the built-in connection always wins over one typed in an older version
      if (d.apiKey) c.apiKey = d.apiKey;
      return c;
    }
    function patchCfg(p) { var c = cfg(); Object.keys(p).forEach(function (k) { c[k] = p[k]; }); env.store.set(c); return c; }

    function json(res) {
      return res.text().then(function (txt) {
        var body = null;
        try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = null; }
        return { status: res.status, ok: res.ok, body: body };
      });
    }
    function netFail() { return CloudError('network', 'network'); }

    function authCall(endpoint, payload) {
      var c = cfg();
      if (!c.apiKey) return Promise.reject(CloudError('not-configured'));
      return env.fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + endpoint + '?key=' + encodeURIComponent(c.apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      }).then(json, function () { throw netFail(); }).then(function (r) {
        if (!r.ok) {
          var msg = r.body && r.body.error && r.body.error.message ? String(r.body.error.message) : 'auth-failed';
          throw CloudError(/api key not valid|API_KEY_INVALID/i.test(msg) ? 'API_KEY_INVALID' : msg.split(/[\s:]/)[0]);
        }
        return r.body;
      });
    }
    function saveSession(b, email) {
      patchCfg({ email: email || b.email || cfg().email, uid: b.localId, idToken: b.idToken, refresh: b.refreshToken,
                 exp: now() + (Number(b.expiresIn) || 3600) * 1000 - 60000 });
      return cfg();
    }
    function signUp(email, password) {
      return authCall('signUp', { email: email, password: password, returnSecureToken: true }).then(function (b) { return saveSession(b, email); });
    }
    /* Google: the Android app obtains a Google ID token, Firebase turns it into our own session */
    function signInGoogle(idToken) {
      return authCall('signInWithIdp', { postBody: 'id_token=' + encodeURIComponent(idToken) + '&providerId=google.com', requestUri: 'http://localhost',
        returnIdpCredential: true, returnSecureToken: true }).then(function (b) { saveSession(b, b.email); return b; });
    }
    function signIn(email, password) {
      return authCall('signInWithPassword', { email: email, password: password, returnSecureToken: true }).then(function (b) { return saveSession(b, email); });
    }
    function signOut() { patchCfg({ email: '', uid: '', idToken: '', refresh: '', exp: 0 }); }
    function signedIn() { var c = cfg(); return !!(c.uid && c.refresh); }

    function token() {
      var c = cfg();
      if (!c.uid || !c.refresh) return Promise.reject(CloudError('not-signed-in'));
      if (c.idToken && c.exp > now()) return Promise.resolve(c.idToken);
      return env.fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(c.apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(c.refresh)
      }).then(json, function () { throw netFail(); }).then(function (r) {
        if (!r.ok) { signOut(); throw CloudError('not-signed-in'); }
        patchCfg({ idToken: r.body.id_token, refresh: r.body.refresh_token || c.refresh, exp: now() + (Number(r.body.expires_in) || 3600) * 1000 - 60000 });
        return cfg().idToken;
      });
    }

    function db(method, path, body) {
      var base = cleanDbUrl(cfg().dbUrl);
      if (!base) return Promise.reject(CloudError('not-configured'));
      return token().then(function (tk) {
        var opts = { method: method, headers: {} };
        if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
        return env.fetch(base + '/' + path + '.json?auth=' + encodeURIComponent(tk), opts);
      }).then(json, function (e) { throw e && e.code ? e : netFail(); }).then(function (r) {
        if (r.status === 401 || r.status === 403) throw CloudError('permission');
        if (!r.ok) throw CloudError('server-' + r.status);
        return r.body;
      });
    }

    /* online backup of one user's whole state */
    /* Keep a verified latest backup and a dated recovery snapshot. */
    function backupPut(text) {
      var ts = now(), record = { u: ts, data: text };
      var patch = { latest: record };
      patch['history/' + ts] = record;
      /* two weeks of daily copies are enough: older ones made by this device are removed, or the database fills up */
      var h = (cfg().hist || []).concat([ts]), cut = h.length > 14 ? h.slice(0, h.length - 14) : [];
      cut.forEach(function (x) { patch['history/' + x] = null; });
      return db('PATCH', 'backups/' + cfg().uid, patch).then(function (r) { patchCfg({ hist: h.slice(-14) }); return r; });
    }
    function backupGet() { return db('GET', 'backups/' + cfg().uid + '/latest').then(function (b) { return b || db('GET', 'backups/' + cfg().uid); }); }
    function backupHistory() { return db('GET', 'backups/' + cfg().uid + '/history'); }

    /* my profile */
    function profilePut(p) {
      var clean = { name: String(p.name || '').slice(0, 60), phone: String(p.phone || '').slice(0, 30), company: String(p.company || '').slice(0, 60), role: String(p.role || '').slice(0, 40) };
      return db('PUT', 'users/' + cfg().uid + '/profile', clean).then(function () { patchCfg({ profile: clean }); return clean; });
    }
    function profileGet() {
      return db('GET', 'users/' + cfg().uid + '/profile').then(function (p) { if (p) patchCfg({ profile: p }); return p; });
    }
    /* the price library and the analysis library, kept in the signed-in user's own space (no change to the database rules) */
    function libPut(o) { return db('PUT', 'users/' + cfg().uid + '/libs', o); }
    function libGet() { return db('GET', 'users/' + cfg().uid + '/libs'); }
    /* shared projects */
    function createProject(id, name) {
      var me = cfg(), pr = me.profile || {};
      return db('PUT', 'projects/' + id + '/meta', { owner: me.uid, ownerEmail: me.email || '', ownerName: pr.name || '', name: name, created: now() });
    }
    function getProjectStamp(id) { return db('GET', 'projects/' + id + '/stamp'); }
    /* the project's own parts only: the shared library sits beside them and is read on request (it can be large) */
    function getProject(id) {
      return Promise.all(['meta', 'members', 'rec', 'stamp'].map(function (k) { return db('GET', 'projects/' + id + '/' + k); })).then(function (r) {
        if (r[0] == null && r[1] == null && r[2] == null) return null;
        var o = {}; ['meta', 'members', 'rec', 'stamp'].forEach(function (k, i) { if (r[i] != null) o[k] = r[i]; });
        return o;
      });
    }
    /* a library the owner publishes for the team of one project (the owner writes it, members read it) */
    function plibPut(id, o) { return db('PUT', 'projects/' + id + '/lib', o); }
    function plibAt(id) { return db('GET', 'projects/' + id + '/lib/at'); }
    function plibGet(id) { return db('GET', 'projects/' + id + '/lib'); }
    function pushRecs(id, map) {
      var keys = Object.keys(map), chain = Promise.resolve(false), i;
      if (!keys.length) return Promise.resolve(false);
      for (i = 0; i < keys.length; i += 400) {
        (function (part, last) {
          chain = chain.then(function () {
            var upd = {};
            part.forEach(function (k) { upd['rec/' + k] = map[k]; });
            if (last) upd.stamp = now();
            return db('PATCH', 'projects/' + id, upd);
          });
        })(keys.slice(i, i + 400), i + 400 >= keys.length);
      }
      return chain.then(function () { return true; });
    }
    function bumpProject(id) { return db('PUT', 'projects/' + id + '/stamp', now()); }
    function pIndexPut(id, name, role) { return db('PUT', 'users/' + cfg().uid + '/projects/' + id, { name: String(name).slice(0, 60), role: role }); }
    function pIndexGet() { return db('GET', 'users/' + cfg().uid + '/projects'); }
    function pIndexDelete(id) { return db('DELETE', 'users/' + cfg().uid + '/projects/' + id); }
    /* opts: { role, w (letters), cost (bool), ap (bool), days (expires after), one (single use) } -> { code, exp } */
    function createPInvite(id, opts) {
      if (typeof opts === 'string') opts = { role: opts };
      opts = opts || {};
      var role = CODE_LETTER[opts.role] ? opts.role : 'view', code = newInviteCode(role), inv = { role: role, made: now() };
      if (typeof opts.w === 'string') inv.w = opts.w.replace(/[^a-z]/g, '').slice(0, 12);
      if (typeof opts.cost === 'boolean') inv.cost = opts.cost;
      if (typeof opts.ap === 'boolean') inv.ap = opts.ap;
      if (opts.days > 0) inv.exp = now() + Math.round(opts.days * 86400000);
      if (opts.one) inv.one = true;
      return db('PUT', 'pinvites/' + id + '/' + code, inv).then(function () { return { code: code, exp: inv.exp || 0 }; });
    }
    /* activity log: one small entry per push, in its own place so syncing never downloads it */
    function addLog(id, text, kind) {
      var me = cfg(), t0 = now(), key = String(t0) + Math.random().toString(36).slice(2, 6);
      return db('PUT', 'plog/' + id + '/' + key, { t: t0, u: me.uid, n: String((me.profile && me.profile.name) || me.email || '').slice(0, 60), k: String(kind || 'sync').slice(0, 12), s: String(text || '').slice(0, 300) });
    }
    function getLog(id, keep) {
      return db('GET', 'plog/' + id).then(function (m) {
        var keys = Object.keys(m || {}).sort(), list = keys.map(function (k) { return Object.assign({ id: k }, m[k]); }).reverse();
        return { list: list.slice(0, keep || 100), extra: keys.slice(0, Math.max(0, keys.length - 300)) };
      });
    }
    function pruneLog(id, keys) {
      var upd = {}; keys.forEach(function (k) { upd[k] = null; });
      return keys.length ? db('PATCH', 'plog/' + id, upd) : Promise.resolve();
    }
    function listPInvites(id) { return db('GET', 'pinvites/' + id); }
    function getPInvite(id, code) { return db('GET', 'pinvites/' + id + '/' + code); }
    function revokePInvite(id, code) { return db('DELETE', 'pinvites/' + id + '/' + code); }
    function revokePInvites(id) { return db('DELETE', 'pinvites/' + id); }
    /* what a joiner gets from an invite (older invites are just the role) */
    function inviteGrant(inv, role) {
      var g = { role: role };
      if (inv && typeof inv === 'object') {
        if (typeof inv.w === 'string') g.w = inv.w;
        if (typeof inv.cost === 'boolean') g.cost = inv.cost;
        if (typeof inv.ap === 'boolean') g.ap = inv.ap;
      }
      return g;
    }
    function joinProject(id, code, role) {
      var me = cfg();
      return getPInvite(id, code).then(function (inv) {
        if (inv == null) throw CloudError('invite_gone');
        if (typeof inv === 'object') {
          if (inv.exp && inv.exp < now()) throw CloudError('invite_expired');
          if (inv.one && inv.used && Object.keys(inv.used).length) throw CloudError('invite_used');
          role = inv.role || role;
        } else role = inv;
        var m = inviteGrant(inv, role);
        m.code = code; m.email = me.email || ''; m.name = (me.profile && me.profile.name) || '';
        return db('PUT', 'projects/' + id + '/members/' + me.uid, m).then(function () {
          return db('PUT', 'pinvites/' + id + '/' + code + '/used/' + me.uid, true).catch(function () { /* the count is only informative */ });
        }).then(function () { return m; });
      });
    }
    /* change one person: any of role, w, cost, ap (null removes the field) */
    function setPMember(id, uid, fields) {
      var upd = {};
      Object.keys(fields).forEach(function (k) {
        if (['role', 'w', 'cost', 'ap'].indexOf(k) < 0) return;
        upd[k] = k === 'role' ? (CODE_LETTER[fields[k]] ? fields[k] : 'view') : fields[k];
      });
      return db('PATCH', 'projects/' + id + '/members/' + uid, upd).then(function () { return bumpProject(id); });
    }
    function setPRole(id, uid, role) { return setPMember(id, uid, { role: role, w: null, cost: null, ap: null }); }
    function setPApprove(id, on) {
      return db(on ? 'PUT' : 'DELETE', 'projects/' + id + '/meta/approve', on ? true : undefined).then(function () { return bumpProject(id); });
    }
    /* the owner puts a person from his People list straight into the project */
    function addPMember(id, person, f) {
      var m = { role: CODE_LETTER[f.role] ? f.role : 'view', name: String(person.name || '').slice(0, 60), email: String(person.email || '').slice(0, 120) };
      if (typeof f.w === 'string') m.w = f.w.replace(/[^a-z]/g, '').slice(0, 12);
      if (typeof f.cost === 'boolean') m.cost = f.cost;
      if (typeof f.ap === 'boolean') m.ap = f.ap;
      return db('PUT', 'projects/' + id + '/members/' + person.uid, m).then(function () { return bumpProject(id); }).then(function () { return m; });
    }
    function removePMember(id, uid, isOwner) {
      return db('DELETE', 'projects/' + id + '/members/' + uid).then(function () { return isOwner ? bumpProject(id) : null; });
    }
    function deleteProject(id) { return db('DELETE', 'pinvites/' + id).then(function () { return db('DELETE', 'projects/' + id); }); }

    return {
      db: db, authCall: authCall, token: token, addPMember: addPMember,
      createProject: createProject, getProjectStamp: getProjectStamp, getProject: getProject, pushRecs: pushRecs, bumpProject: bumpProject,
      pIndexPut: pIndexPut, pIndexGet: pIndexGet, pIndexDelete: pIndexDelete, addLog: addLog, getLog: getLog, pruneLog: pruneLog, createPInvite: createPInvite, revokePInvites: revokePInvites, revokePInvite: revokePInvite, listPInvites: listPInvites, getPInvite: getPInvite, setPMember: setPMember, setPApprove: setPApprove,
      joinProject: joinProject, setPRole: setPRole, removePMember: removePMember, deleteProject: deleteProject,
      cfg: cfg, patchCfg: patchCfg, signUp: signUp, signIn: signIn, signInGoogle: signInGoogle, signOut: signOut, signedIn: signedIn,
      libPut: libPut, libGet: libGet, plibPut: plibPut, plibAt: plibAt, plibGet: plibGet, backupPut: backupPut, backupGet: backupGet, backupHistory: backupHistory,
      profilePut: profilePut, profileGet: profileGet
    };
  }

  var P_OWNER = "root.child('projects/'+$p+'/meta/owner').val() === auth.uid";
  var P_MEM = "root.child('projects/'+$p+'/members/'+auth.uid+'/";
  var P_ROLE = P_MEM + "role').val()";
  var P_W = P_MEM + "w')";                       // custom permission letters (the snapshot; .val() for the text)
  var P_AP = P_MEM + "ap')";
  var ROLES_OK = ['edit', 'view', 'engineer', 'supervisor', 'site', 'accountant'];
  function eqAny(expr, list) { return '(' + list.map(function (r) { return expr + " === '" + r + "'"; }).join(' || ') + ')'; }
  var PROLE_OK = eqAny("newData.child('role').val()", ROLES_OK);
  /* record keys by kind: i = info, b = BoQ rows + order, g = progress (+ pending entries q), d, w, a, c, l */
  var KEY_RX = { i: '$k === \'info\'', b: '$k.matches(/^(ord|b[0-9]+)$/)', g: '$k.matches(/^[gqtr][0-9]+$/)', d: '$k.matches(/^d[0-9]+$/)', w: '$k.matches(/^w[0-9]+$/)', a: '$k.matches(/^a[0-9]+$/)', c: '$k.matches(/^c[0-9]+$/)', l: '$k.matches(/^l[0-9]+$/)' };
  var ROLE_KEYS = { edit: 'ibgdwacl', engineer: 'ibgdwa', supervisor: 'gdwa', site: 'gdwa', accountant: 'icl' };
  function kindsRule(letters, wExpr) {
    return '(' + letters.split('').map(function (c) {
      return KEY_RX[c] + (wExpr ? ' && ' + wExpr + ".contains('" + c + "')" : '');
    }).join(' || ') + ')';
  }
  /* by role (nobody set custom letters): */
  var ROLE_REC = '(' + Object.keys(ROLE_KEYS).map(function (r) {
    return '(' + P_ROLE + " === '" + r + "' && " + kindsRule(ROLE_KEYS[r]) + ')';
  }).join(' || ') + ')';
  /* by custom letters: */
  var W_REC = kindsRule('ibgdwacl', P_W + '.val()');
  /* approvers: the owner, a person the owner marked, or - with no mark - the roles that normally approve */
  var IS_APPR = '(' + P_OWNER + ' || ' + P_AP + ".val() === true || (!" + P_AP + '.exists() && ' + eqAny(P_ROLE, ['edit', 'engineer', 'supervisor']) + '))';
  var G_GATE = "(!$k.matches(/^g[0-9]+$/) || !root.child('projects/'+$p+'/meta/approve').exists() || " + IS_APPR + ')';
  var ANY_W = '(' + eqAny(P_ROLE, ['edit', 'engineer', 'supervisor', 'site', 'accountant']) + ' || (' + P_W + '.exists() && ' + P_W + '.val().length > 0))';
  /* joining: the invite (readable by exact path only) must exist, be unexpired, unused if single-use and give exactly these rights */
  var INV = "root.child('pinvites/'+$p+'/'+newData.child('code').val())";
  var JOIN_OK = '(' + INV + '.child(\'role\').val() === newData.child(\'role\').val()' +
    ' && (!' + INV + ".child('exp').exists() || " + INV + ".child('exp').val() > now)" +
    ' && (!' + INV + ".child('one').exists() || !" + INV + ".child('used').exists())" +
    ' && ' + INV + ".child('w').val() === newData.child('w').val()" +
    ' && ' + INV + ".child('cost').val() === newData.child('cost').val()" +
    ' && ' + INV + ".child('ap').val() === newData.child('ap').val())";
  var JOIN_OLD = '(' + INV + '.val() === newData.child(\'role\').val() && !newData.child(\'w\').exists() && !newData.child(\'cost\').exists() && !newData.child(\'ap\').exists())';
  /* The database rules to paste into the Firebase console (also in README). */
  var RULES = {
    rules: {
      users: { '$uid': { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null && auth.uid === $uid' } },
      backups: { '$uid': { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null && auth.uid === $uid' } },
      invites: { '$b': {
        '.read': "auth != null && root.child('books/'+$b+'/meta/owner').val() === auth.uid",
        '.write': "auth != null && root.child('books/'+$b+'/meta/owner').val() === auth.uid"
      } },
      pinvites: { '$p': {
        '.read': "auth != null && root.child('projects/'+$p+'/meta/owner').val() === auth.uid",
        '.write': "auth != null && root.child('projects/'+$p+'/meta/owner').val() === auth.uid",
        '$c': {
          '.read': 'auth != null',      // a joiner reads one invite by its exact code; the list above stays owner-only
          used: { '$u': { '.write': "auth != null && $u === auth.uid && root.child('projects/'+$p+'/members/'+auth.uid+'/code').val() === $c" } }
        }
      } },
      projects: { '$p': {
        '.read': "auth != null && (data.child('meta/owner').val() === auth.uid || data.child('members/'+auth.uid+'/role').exists())",
        '.write': "auth != null && data.child('meta/owner').val() === auth.uid",
        meta: {
          '.write': "auth != null && ((!data.exists() && newData.child('owner').val() === auth.uid) || data.child('owner').val() === auth.uid)",
          '.validate': "!data.exists() || newData.child('owner').val() === data.child('owner').val()"
        },
        members: { '$u': {
          '.write': "auth != null && (" + P_OWNER + " || ($u === auth.uid && !newData.exists()) || ($u === auth.uid && !data.exists() && (" + JOIN_OK + " || " + JOIN_OLD + ")))",
          '.validate': "newData.hasChildren(['role']) && " + PROLE_OK + " && (!newData.child('w').exists() || (newData.child('w').isString() && newData.child('w').val().matches(/^[a-z]{0,12}$/)))"
        } },
        stamp: {
          '.write': "auth != null && (" + P_OWNER + " || " + ANY_W + ")"
        },
        rec: { '$k': {
          '.write': "auth != null && (" + P_OWNER + " || (" + G_GATE + " && ((!" + P_W + ".exists() && " + ROLE_REC + ") || (" + P_W + ".exists() && " + W_REC + "))))"
        } }
      } },
      plog: { '$p': {
        '.read': "auth != null && (" + P_OWNER + " || root.child('projects/'+$p+'/members/'+auth.uid).exists())",
        '$e': {
          '.write': "auth != null && ((" + P_OWNER + ") || (!data.exists() && " + ANY_W + "))",
          '.validate': "newData.child('u').val() === auth.uid && newData.child('t').isNumber()"
        }
      } },
      books: { '$b': {
        '.read': "auth != null && (data.child('meta/owner').val() === auth.uid || data.child('members/'+auth.uid+'/role').exists())",
        '.write': "auth != null && data.child('meta/owner').val() === auth.uid",
        meta: {
          '.write': "auth != null && ((!data.exists() && newData.child('owner').val() === auth.uid) || data.child('owner').val() === auth.uid)",
          '.validate': "!data.exists() || newData.child('owner').val() === data.child('owner').val()"
        },
        members: { '$u': {
          '.write': "auth != null && (root.child('books/'+$b+'/meta/owner').val() === auth.uid || ($u === auth.uid && !newData.exists()) || ($u === auth.uid && !data.exists() && root.child('invites/'+$b+'/'+newData.child('code').val()).val() === newData.child('role').val()))",
          '.validate': "newData.hasChildren(['role']) && (newData.child('role').val() === 'edit' || newData.child('role').val() === 'view' || newData.child('role').val() === 'add')"
        } },
        entries: { '$e': {
          '.write': "auth != null && (root.child('books/'+$b+'/meta/owner').val() === auth.uid || root.child('books/'+$b+'/members/'+auth.uid+'/role').val() === 'edit' || (root.child('books/'+$b+'/members/'+auth.uid+'/role').val() === 'add' && !data.exists()))"
        } }
      } }
    }
  };
  /* TruckBook shares this Firebase project and keeps all its data under truckbook/. This app never uses that part; its rules
     are here only so that publishing firebase-rules.json does not switch TruckBook's sync off. */
  /* CallaaBook: work sites shared with foremen. This app never touches them; they are here because the three apps have one rules file. */
  RULES.rules.sinvites = {
    "$s": {
      ".read": "auth != null && root.child('sites/'+$s+'/meta/owner').val() === auth.uid",
      ".write": "auth != null && root.child('sites/'+$s+'/meta/owner').val() === auth.uid"
    }
  };
  RULES.rules.sites = {
    "$s": {
      ".write": "auth != null && data.child('meta/owner').val() === auth.uid",
      "meta": {
        ".read": "auth != null && (root.child('sites/'+$s+'/meta/owner').val() === auth.uid || root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark')",
        ".write": "auth != null && ((!data.exists() && newData.child('owner').val() === auth.uid) || data.child('owner').val() === auth.uid)",
        ".validate": "!data.exists() || newData.child('owner').val() === data.child('owner').val()"
      },
      "ver": {
        ".read": "auth != null && (root.child('sites/'+$s+'/meta/owner').val() === auth.uid || root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark')",
        ".write": "auth != null && root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark'",
        ".validate": "newData.isString() && newData.val().length <= 40"
      },
      "members": {
        ".read": "auth != null && root.child('sites/'+$s+'/meta/owner').val() === auth.uid",
        "$u": {
          ".read": "auth != null && $u === auth.uid",
          ".write": "auth != null && $u === auth.uid && (!newData.exists() || (!data.exists() && !newData.child('w').exists() && newData.child('role').val() === 'mark' && root.child('sinvites/'+$s+'/'+newData.child('code').val()).val() === 'mark'))",
          ".validate": "newData.child('role').val() === 'mark'"
        }
      },
      "crew": {
        ".read": "auth != null && (root.child('sites/'+$s+'/meta/owner').val() === auth.uid || root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark')"
      },
      "wages": {
        ".read": "auth != null && (root.child('sites/'+$s+'/meta/owner').val() === auth.uid || root.child('sites/'+$s+'/members/'+auth.uid+'/w').val() === true)"
      },
      "new": {
        ".read": "auth != null && (root.child('sites/'+$s+'/meta/owner').val() === auth.uid || root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark')",
        "$w": {
          ".write": "auth != null && root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark' && !data.exists() && newData.exists() && newData.child('b').val() === auth.uid && root.child('sites/'+$s+'/meta/closed').val() !== true",
          ".validate": "newData.child('n').isString() && newData.child('n').val().length > 0 && newData.child('n').val().length <= 60 && newData.child('ph').isString() && newData.child('ph').val().length <= 30 && newData.child('j').isString() && newData.child('j').val().length <= 40 && newData.child('at').isNumber()"
        }
      },
      "days": {
        ".read": "auth != null && (root.child('sites/'+$s+'/meta/owner').val() === auth.uid || root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark')",
        "$n": {
          "$w": {
            ".write": "auth != null && root.child('sites/'+$s+'/members/'+auth.uid+'/role').val() === 'mark' && newData.exists() && data.child('l').val() !== 1 && !newData.child('l').exists() && newData.child('b').val() === auth.uid && root.child('sites/'+$s+'/meta/closed').val() !== true && (root.child('sites/'+$s+'/crew/'+$w).exists() || root.child('sites/'+$s+'/new/'+$w).exists()) && newData.child('n').val() * 86400000 > now - 1339200000 && newData.child('n').val() * 86400000 < now + 54000000",
            ".validate": "newData.child('n').isNumber() && newData.child('at').isNumber() && newData.child('b').isString() && newData.child('t').isNumber() && newData.child('t').val() >= 0 && newData.child('t').val() <= 24 && (newData.child('d').val() === 1 || newData.child('d').val() === 0.5 || newData.child('d').val() === 0 || newData.child('d').val() === -1)"
          }
        }
      }
    }
  };
  RULES.rules.truckbook = {
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "backups": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "invites": {
      "$b": {
        ".read": "auth != null && root.child('truckbook/books/'+$b+'/meta/owner').val() === auth.uid",
        ".write": "auth != null && root.child('truckbook/books/'+$b+'/meta/owner').val() === auth.uid"
      }
    },
    "pinvites": {
      "$p": {
        ".read": "auth != null && root.child('truckbook/projects/'+$p+'/meta/owner').val() === auth.uid",
        ".write": "auth != null && root.child('truckbook/projects/'+$p+'/meta/owner').val() === auth.uid"
      }
    },
    "projects": {
      "$p": {
        ".read": "auth != null && (data.child('meta/owner').val() === auth.uid || data.child('members/'+auth.uid+'/role').exists())",
        ".write": "auth != null && data.child('meta/owner').val() === auth.uid",
        "meta": {
          ".write": "auth != null && ((!data.exists() && newData.child('owner').val() === auth.uid) || data.child('owner').val() === auth.uid)",
          ".validate": "!data.exists() || newData.child('owner').val() === data.child('owner').val()"
        },
        "members": {
          "$u": {
            ".write": "auth != null && (root.child('truckbook/projects/'+$p+'/meta/owner').val() === auth.uid || ($u === auth.uid && !newData.exists()) || ($u === auth.uid && !data.exists() && root.child('truckbook/pinvites/'+$p+'/'+newData.child('code').val()).val() === newData.child('role').val()))",
            ".validate": "newData.hasChildren(['role']) && (newData.child('role').val() === 'edit' || newData.child('role').val() === 'view')"
          }
        },
        "stamp": {
          ".write": "auth != null && (root.child('truckbook/projects/'+$p+'/meta/owner').val() === auth.uid || root.child('truckbook/projects/'+$p+'/members/'+auth.uid+'/role').val() === 'edit')"
        },
        "rec": {
          "$k": {
            ".write": "auth != null && (root.child('truckbook/projects/'+$p+'/meta/owner').val() === auth.uid || root.child('truckbook/projects/'+$p+'/members/'+auth.uid+'/role').val() === 'edit')"
          }
        }
      }
    },
    "books": {
      "$b": {
        ".read": "auth != null && (data.child('meta/owner').val() === auth.uid || data.child('members/'+auth.uid+'/role').exists())",
        ".write": "auth != null && data.child('meta/owner').val() === auth.uid",
        "meta": {
          ".write": "auth != null && ((!data.exists() && newData.child('owner').val() === auth.uid) || data.child('owner').val() === auth.uid)",
          ".validate": "!data.exists() || newData.child('owner').val() === data.child('owner').val()"
        },
        "members": {
          "$u": {
            ".write": "auth != null && (root.child('truckbook/books/'+$b+'/meta/owner').val() === auth.uid || ($u === auth.uid && !newData.exists()) || ($u === auth.uid && !data.exists() && root.child('truckbook/invites/'+$b+'/'+newData.child('code').val()).val() === newData.child('role').val()))",
            ".validate": "newData.hasChildren(['role']) && (newData.child('role').val() === 'edit' || newData.child('role').val() === 'view')"
          }
        },
        "entries": {
          "$e": {
            ".write": "auth != null && (root.child('truckbook/books/'+$b+'/meta/owner').val() === auth.uid || root.child('truckbook/books/'+$b+'/members/'+auth.uid+'/role').val() === 'edit')"
          }
        }
      }
    }
  };

  /* people.js: the list of people, requests by email address, and the note that something was shared (the same for the three apps) */
  RULES.rules.people = {
    "$u": {
      ".read": "auth != null && auth.uid === $u",
      "$o": {
        ".write": "auth != null && $o !== $u && (auth.uid === $u || (auth.uid === $o && (!newData.exists() || (auth.token.email_verified === true && root.child('preq/'+auth.token.email.toLowerCase().replace('.', ',')+'/'+$u).exists()))))",
        ".validate": "newData.child('at').isNumber() && newData.child('name').isString() && newData.child('name').val().length <= 60 && newData.child('email').isString() && newData.child('email').val().length <= 120 && (auth.uid === $u || newData.child('email').val() === auth.token.email)"
      }
    }
  };
  RULES.rules.preq = {
    "$e": {
      ".read": "auth != null && auth.token.email_verified === true && auth.token.email.toLowerCase().replace('.', ',') === $e",
      "$f": {
        ".write": "auth != null && ((auth.uid === $f && auth.token.email_verified === true) || (!newData.exists() && (auth.uid === $f || (auth.token.email_verified === true && auth.token.email.toLowerCase().replace('.', ',') === $e))))",
        ".validate": "newData.child('at').isNumber() && newData.child('name').isString() && newData.child('name').val().length <= 60 && newData.child('email').val() === auth.token.email"
      }
    }
  };
  RULES.rules.inbox = {
    "$u": {
      ".read": "auth != null && auth.uid === $u",
      ".write": "auth != null && auth.uid === $u",
      "$f": {
        ".write": "auth != null && auth.uid === $f && root.child('people/'+$u+'/'+$f).exists()",
        "$app": {
          "$id": {
            ".validate": "newData.child('at').isNumber() && newData.child('n').isString() && newData.child('n').val().length <= 80 && newData.child('r').isString() && newData.child('r').val().length <= 20"
          }
        }
      }
    }
  };

  return {
    mergeRecs: mergeRecs, rsig: rsig, newProjectId: newProjectId, RULES: RULES,
    createCloud: createCloud, cleanDbUrl: cleanDbUrl, newInviteCode: newInviteCode, parseShare: parseShare
  };
});
