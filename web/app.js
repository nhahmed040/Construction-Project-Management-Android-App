(function () {
  'use strict';

  var L = window.CBLogic;
  var STORAGE_KEY = 'cpm.data.v1';
  var SCHED_SECTIONS = ['schedule', 'manpower', 'equipment', 'cashflow', 'gantt'];
  var SECTIONS = ['overview', 'schedule', 'gantt', 'manpower', 'equipment', 'cashflow', 'method', 'boq', 'budget', 'bills', 'client', 'labour', 'diary'];

  var $ = function (id) { return document.getElementById(id); };
  var CAL = window.CBCal;

  /* ---------- state ---------- */
  var state = loadState();
  var histSeen = {};
  state.projects.forEach(function (p) { L.trackHist(p, null, histSeen); });   // progress already there is 'under way, start unknown'; items at 0 will start today
  var ui = {
    view: 'projects', bookOpen: false, bookQ: '', bookSort: 'updated',
    q: '', type: 'all', from: '', to: '', mode: '', by: '', category: '', contactId: 0, cq: '', ckind: 'all', rFrom: '', rTo: '', rScope: 'book',
    month: CAL.get(state.settings.calendar).monthKey(L.todayStr()),
    editingId: null,
    projectId: '', section: 'overview', space: 'home', spacePage: 'home', dzTab: 'projects',
    labourDate: L.todayStr()
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return L.sanitizeState(JSON.parse(raw), { keepPin: true });
    } catch (e) { /* fall through to a fresh state */ }
    return L.sanitizeState(null, { keepPin: true });
  }

  /* small "pop" animation when a number changes */
  function setVal(node, text) {
    if (node.textContent === text) return;
    var had = node.textContent !== '';
    node.textContent = text;
    if (had) { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); }
  }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* ignore */ } }
  var rev = 0;                       // bumps on every local change (sync checks it)
  function saveRaw() {
    var ok = L.storeWithRoom(localStorage, STORAGE_KEY, JSON.stringify(state), RP_KEY);
    showUnsaved(!ok);
    return ok;
  }
  /* stays on the screen until a save works again: without it the change would be lost without a word when the app closes */
  function showUnsaved(on) {
    var b = $('unsavedBar');
    if (!on) { if (b) b.parentNode.removeChild(b); return; }
    if (b) return;
    b = el('div', 'unsavedbar'); b.id = 'unsavedBar'; b.setAttribute('role', 'alert');
    b.appendChild(el('span', 'bktext', t('save_failed')));
    b.appendChild(btn(t('backup'), '', function () { doBackup(); }));
    document.body.insertBefore(b, document.body.firstChild);   // above the page, so the top bar (Settings) can still be reached
  }
  /* each project remembers when it last changed (the fingerprint leaves out sync bookkeeping and this stamp), so the list can show the latest first */
  var projFp = {}, projInit = false;
  function projFingerprint(p) {
    var s = JSON.stringify(p, function (k, v) { return k === 'sync' || k === 'edited' || k === 'pend' ? undefined : v; }), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h + ':' + s.length;
  }
  function touchProjects() {
    state.projects.forEach(function (p) {
      var f = projFingerprint(p);
      if (projFp[p.id] === undefined ? projInit : projFp[p.id] !== f) p.edited = Date.now();
      projFp[p.id] = f;
    });
    projInit = true;
  }
  var plSnap = null;   // the price library as it was before the current edit: the old value of a changed price goes into its history
  function save() {
    rev++;
    if (state.settings.priceLib) { if (plSnap) L.recordPriceHistory(plSnap, state.settings.priceLib); plSnap = L.priceSnap(state.settings.priceLib); }
    state.projects.forEach(function (p) { L.trackHist(p, null, histSeen); });   // dated progress, used to measure the real output per day
    touchProjects();
    saveRaw();
    if (window.__scheduleSync) window.__scheduleSync();
  }

  /* ---------- restore points: a saved copy of a project before each big action ---------- */
  var RP_KEY = 'cashbook.restore.v1', RP_AUTO = 10;   // { projectId: [ { id, ts, label, kind: 'auto'|'manual'|'safety', json } ] }, newest first
  function rpAll() { try { return JSON.parse(localStorage.getItem(RP_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function rpWrite(all) {
    for (var tries = 0; tries < 30; tries++) {
      try { localStorage.setItem(RP_KEY, JSON.stringify(all)); return true; } catch (e) {
        var worst = null;   // storage full: drop the oldest copy that is not a manual one
        Object.keys(all).forEach(function (k) { all[k].forEach(function (r, i) { if (r.kind !== 'manual' && (!worst || r.ts < worst.r.ts)) worst = { k: k, i: i, r: r }; }); });
        if (!worst) return false;
        all[worst.k].splice(worst.i, 1);
      }
    }
    return false;
  }
  function rpList(p) { return (rpAll()[p.id] || []).slice(); }
  function rpTake(p, label, kind) {
    p = p && p.real || p;
    if (!p || state.projects.indexOf(p) < 0) return false;
    var all = rpAll(), list = all[p.id] || [];
    list.unshift({ id: L.newId(), ts: Date.now(), label: String(label || '').slice(0, 80), kind: kind || 'auto', json: JSON.stringify(p) });
    var seen = { auto: 0, safety: 0 };
    list = list.filter(function (r) { if (r.kind === 'manual') return true; return ++seen[r.kind] <= RP_AUTO; });
    all[p.id] = list;
    return rpWrite(all);
  }
  /* put a saved copy back into the project (in place); the sharing details and the current open state stay */
  function rpRestore(p, rec) {
    if (!canEdit(p) || (curRole(p) !== 'owner' && curRole(p) !== 'edit')) { toast(t('rp_no_role')); return false; }
    if (!L.itemsOpen(p) && !isOwner(p)) { toast(t('lk_owner_only')); return false; }
    var np; try { np = JSON.parse(rec.json); } catch (e) { toast(t('restore_fail')); return false; }
    if ((p.certs || []).length > (np.certs || []).length) { toast(t('rp_blocked')); return false; }
    rpTake(p, t('rp_before_restore', { n: rec.label }), 'safety');
    var keep = { sync: p.sync, pend: p.pend };
    Object.keys(p).forEach(function (k) { delete p[k]; });
    Object.keys(np).forEach(function (k) { p[k] = np[k]; });
    if (keep.sync !== undefined) p.sync = keep.sync; else delete p.sync;
    if (keep.pend !== undefined) p.pend = keep.pend; else delete p.pend;
    save(); renderAll();
    return true;
  }
  function rpUndoLast(p) {
    var all = rpAll(), list = all[p.id] || [], i = -1;
    list.some(function (r, k) { if (r.kind === 'auto') { i = k; return true; } return false; });
    if (i < 0) { toast(t('rp_none')); return; }
    var rec = list[i];
    if (!window.confirm(t('rp_undo_ask', { n: rec.label, d: fmtDateTime(rec.ts) }))) return;
    if (rpRestore(p, rec)) {
      var a2 = rpAll(), l2 = (a2[p.id] || []).filter(function (r) { return r.id !== rec.id; });
      a2[p.id] = l2; rpWrite(a2);
      toast(t('rp_done', { n: rec.label }));
    }
  }
  function fmtDateTime(ts) { var d = new Date(ts), z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function rpSaveNow(p) {
    openForm({ title: t('rp_save_now'), fields: [{ key: 'name', label: t('rp_name'), type: 'text', value: '' }], onSubmit: function (v) {
      var nm = String(v.name || '').trim() || t('rp_manual');
      if (!rpTake(p, nm, 'manual')) return t('rp_full');
      toast(t('rp_saved', { n: nm })); return null;
    } });
  }
  function rpListPage(p) {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function draw() {
      m.textContent = '';
      m.appendChild(el('h2', null, t('rp_title')));
      m.appendChild(el('p', 'muted small', t('rp_note')));
      m.appendChild(btn('💾 ' + t('rp_save_now'), 'primary block', function () { close(); rpSaveNow(p); }));
      var list = rpList(p);
      if (!list.length) m.appendChild(el('p', 'muted', t('rp_none')));
      list.forEach(function (rec) {
        var r = el('div', 'improw col');
        r.appendChild(el('div', 'title', rec.label));
        r.appendChild(el('div', 'detail', fmtDateTime(rec.ts) + (rec.kind === 'manual' ? ' · ' + t('rp_kind_manual') : rec.kind === 'safety' ? ' · ' + t('rp_kind_safety') : '')));
        var row = el('div', 'btnrow');
        row.appendChild(btn(t('rp_restore'), 'primary', function () {
          if (!window.confirm(t('rp_restore_ask', { n: rec.label, d: fmtDateTime(rec.ts) }))) return;
          if (rpRestore(p, rec)) { close(); toast(t('rp_done', { n: rec.label })); }
        }));
        row.appendChild(btn(t('delete'), 'danger', function () {
          var a = rpAll(); a[p.id] = (a[p.id] || []).filter(function (x) { return x.id !== rec.id; }); rpWrite(a); draw();
        }));
        r.appendChild(row); m.appendChild(r);
      });
      m.appendChild(btn(t('close'), 'block', close));
    }
    draw(); ov.appendChild(m); ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); document.body.appendChild(ov);
  }
  /* the one ⋯ More menu for restore points */
  function rpMenu(p) {
    p = p.real || p;
    actionSheet(t('rp_title'), [
      { label: '↩ ' + t('rp_undo_last'), run: function () { rpUndoLast(p); } },
      { label: '🕘 ' + t('rp_title'), run: function () { rpListPage(p); } },
      { label: '💾 ' + t('rp_save_now'), run: function () { rpSaveNow(p); } }
    ]);
  }
  /* one ⋯ More menu for a row of buttons: buttons marked 'primary' or 'keep' stay, the rest go into the menu (a row of two or fewer is left alone) */
  function foldRow(row) {
    var bs = [].slice.call(row.children).filter(function (b) { return b.tagName === 'BUTTON'; });
    if (bs.length <= 2) return row;
    var stay = bs.filter(function (b) { return /(^|\s)(primary|keep)(\s|$)/.test(b.className); });
    if (!stay.length) stay = [bs[0]];
    var rest = bs.filter(function (b) { return stay.indexOf(b) < 0; });
    if (rest.length < 2) return row;
    rest.forEach(function (b) { row.removeChild(b); });
    var mb = dropBtn('⋯ ' + t('more_btn'), '', dropItems(rest), true);
    row.appendChild(mb);
    return row;
  }
  /* a button that opens a small list under it (closes on a tap elsewhere): items = [{ label, run }] */
  function dropBtn(label, cls, items, right) {
    var wrap = el('div', 'dropwrap'), menu = el('div', 'dropmenu' + (right ? ' right' : '')), b;
    menu.hidden = true;
    function close() { menu.hidden = true; b.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', away, true); }
    function away(e) { if (!wrap.contains(e.target)) close(); }
    function fill() {
      menu.textContent = '';
      (typeof items === 'function' ? items() : items).forEach(function (it) { var ib = btn(it.label, 'dropitem' + (it.danger ? ' danger' : ''), function () { close(); it.run(); }); if (it.ro) ib.setAttribute('data-ro', '1'); if (it.disabled) ib.disabled = true; menu.appendChild(ib); });
    }
    b = btn(label + ' ▾', cls, function () {
      if (!menu.hidden) { close(); return; }
      fill(); menu.hidden = false; b.setAttribute('aria-expanded', 'true'); document.addEventListener('click', away, true);
    });
    b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    if (typeof items !== 'function' && items.some(function (it) { return it.ro; })) b.setAttribute('data-ro', '1');
    wrap.appendChild(b); wrap.appendChild(menu);
    return wrap;
  }
  /* the buttons of a finished row, turned into the items of a drop-down (their handlers and read-only marks come along) */
  function dropItems(buttons) { return buttons.map(function (b) { return { label: b.textContent, ro: !!b.getAttribute('data-ro'), danger: /danger/.test(b.className), disabled: b.disabled, run: function () { b.click(); } }; }); }
  /* Takeoff and Bar Schedule windows: the primary button stays, every other button of the listed rows goes into one ⋯ More list (the buttons stay in place, hidden, so their code keeps working) */
  function mergeButtons(modal, topSel, otherSels) {
    var top = modal.querySelector(topSel); if (!top) return;
    var rows = [top].concat((otherSels || []).map(function (q) { return modal.querySelector(q); }).filter(Boolean)), all = [];
    rows.forEach(function (r) { [].slice.call(r.querySelectorAll('button')).forEach(function (b) { if (!/(^|\s)primary(\s|$)/.test(b.className)) { all.push(b); b.classList.add('fold-src'); } }); });
    if (all.length < 2) { all.forEach(function (b) { b.classList.remove('fold-src'); }); return; }
    function shown(b) { for (var n = b; n && n !== modal; n = n.parentNode) if (n.hidden) return false; return true; }
    top.appendChild(dropBtn('⋯ ' + t('more_btn'), '', function () { return dropItems(all.filter(shown)); }, true));
    rows.slice(1).forEach(function (r) { if (!r.querySelector('button:not(.fold-src)') && !r.querySelector('select,input,label')) r.classList.add('fold-src'); });
  }
  window.CPDrop = { merge: mergeButtons };
  function moreBar(p) { var d = el('div', 'morebar'); var b = btn('⋯ ' + t('more_btn'), '', function () { rpMenu(p); }); b.setAttribute('data-ro', '1'); d.appendChild(b); return d; }
  /* generating the schedule saves a restore point first */
  (function () {
    var gen = window.CBSched && window.CBSched.generate;
    if (gen) window.CBSched.generate = function (p, o) { if (p && state.projects.indexOf(p) >= 0) rpTake(p, t('rp_generate'), 'auto'); return gen.apply(this, arguments); };
  })();
  function canEdit(b) { return !b.sync || b.sync.role !== 'view'; }
  /* role of the person in a shared project (the owner when it is not shared) */
  function curRole(p) { return p && p.sync ? p.sync.role : 'owner'; }
  /* the price of a bid is secret: until the contract only the owner sees money, and a person for whom the owner switched "sees costs" on */
  function secretBid(p) { return !!(p && p.sync && !p.isDesign && curRole(p) !== 'owner' && p.sync.cost !== true && (L.dealStage(p) === 'bid' || L.dealStage(p) === 'lost')); }
  function seesCosts(p) { return !secretBid(p) && L.roleSeesCosts(curRole(p), p && p.sync ? p.sync.cost : undefined); }
  function canWrite(p, key) { return L.roleCanWrite(curRole(p), key, p && p.sync ? p.sync.w : undefined); }
  /* take-off: shared with the team, dated and signed; adding it to progress changes the done quantities */
  if (window.CPQTO) {
    var qh = window.CPQTO.hooks;
    qh.onChange = function () { save(); };
    qh.newId = L.newId;
    qh.canWrite = function (p) { return p.isDesign ? canDesign(p.real) && !L.designLocked(p.real, 'takeoff') : canWrite(p, 't'); };
    qh.canQty = function (p) { return p.isDesign ? canDesign(p.real) && !L.designLocked(p.real, 'boq') : canWrite(p, 'b') && L.itemsOpen(p); };
    qh.restorePoint = function (p) { return rpTake(p, t('rp_import_take'), 'auto'); };
    qh.redraw = function () { renderAll(); };
    qh.canProgress = function (p) { return canWrite(p, 'g'); };
    qh.workGate = function (p) { return workGate(p); };
    qh.addProgress = function () { toast(t('qto_added')); };
    Object.defineProperty(qh, 'me', { get: function () { try { return window.__cloudCfg().uid || ''; } catch (e) { return ''; } } });
    Object.defineProperty(qh, 'name', { get: function () { try { var c = window.__cloudCfg(); return (c.profile && c.profile.name) || c.email || ''; } catch (e) { return ''; } } });
  }
  /* bar schedule (reinforcement): shared like the take-off, key r<id>; exported with the certificate */
  if (window.CPBARS) {
    var bh = window.CPBARS.hooks;
    bh.onChange = function () { save(); };
    bh.newId = L.newId;
    bh.canWrite = function (p) { return p.isDesign ? canDesign(p.real) && !L.designLocked(p.real, 'bars') : canWrite(p, 'r'); };
    bh.canProgress = function (p) { return canWrite(p, 'g'); };
    bh.workGate = function (p) { return workGate(p); };
    bh.addProgress = function () { toast(t('qto_added')); };
    bh.saveWorkbook = function (base, wb) { saveWorkbook(base, wb); };
    Object.defineProperty(bh, 'me', { get: function () { try { return window.__cloudCfg().uid || ''; } catch (e) { return ''; } } });
    Object.defineProperty(bh, 'name', { get: function () { try { var c = window.__cloudCfg(); return (c.profile && c.profile.name) || c.email || ''; } catch (e) { return ''; } } });
  }
  /* progress needs approval: the owner switched it on and this person is not an approver */
  function needsApproval(p) { return !!(p && p.sync && p.sync.approve && curRole(p) !== 'owner' && !L.roleApproves(curRole(p), p.sync.ap)); }

  function projectById(id) {
    for (var i = 0; i < state.projects.length; i++) if (state.projects[i].id === id) return state.projects[i];
    return null;
  }
  function currentProject() { return projectById(ui.projectId); }
  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- i18n / formatting ---------- */
  function t(key, vars) {
    var dict = window.CB_I18N[state.settings.lang] || {};
    var s = dict[key] != null ? dict[key] : (window.CB_I18N.en[key] != null ? window.CB_I18N.en[key] : key);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function codeLabel(c) { return t('code_' + c); }

  function money(n) {
    var cur = state.settings.currency;
    if (cur !== 'none') {
      try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(n); } catch (e) { /* fall back */ }
    }
    return n.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function pct(n) { return (Math.round(n * 10) / 10) + '%'; }

  function applyStaticText() {
    document.documentElement.lang = state.settings.lang === 'om' ? 'om' : state.settings.lang === 'am' ? 'am' : 'en';
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-ph]'), function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    $('fab').setAttribute('aria-label', t('add_entry'));
  }

  /* ---------- theme ---------- */
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme() {
    var th = state.settings.theme;
    var dark = th === 'dark' || (th === 'system' && darkQuery && darkQuery.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);

  /* display density and text size: kept per device */
  function uiPrefs() { try { return JSON.parse(localStorage.getItem('cbs.ui.v1')) || {}; } catch (e) { return {}; } }
  function applyUi() {
    var u = uiPrefs(), r = document.documentElement;
    r.setAttribute('data-density', u.density === 'compact' ? 'compact' : 'comfortable');
    r.setAttribute('data-text', ['s', 'm', 'l', 'xl'].indexOf(u.text) >= 0 ? u.text : 'm');
  }
  function setUi(k, v) { var u = uiPrefs(); u[k] = v; try { localStorage.setItem('cbs.ui.v1', JSON.stringify(u)); } catch (e) {} applyUi(); }
  applyUi();

  /* ---------- calendar ---------- */
  function cal() { return CAL.get(state.settings.calendar); }
  /* Dates are stored as Gregorian ISO strings; this only changes how they are shown.
     suffix = true adds "E.C." (printed documents). */
  function fmtDate(iso, suffix) {
    if (!iso) return '';
    return cal().formatDate(iso, state.settings.lang, suffix ? { suffix: true } : undefined);
  }

  var nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function dropDate(input) {
    if (input._ethW) {
      if (input._ethW.parentNode) input._ethW.parentNode.removeChild(input._ethW);
      input._ethW = null;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'value')) delete input.value; // back to the native property
    input.classList.remove('vh');
  }

  /* In Ethiopian mode a date input is kept (hidden) as the data holder and three selects
     (day, month, year) are shown instead. Setting input.value from code keeps them in step. */
  function makeDate(input, optional) {
    dropDate(input);
    var C = cal();
    if (C.id !== 'ethiopian') return;
    var lang = state.settings.lang;
    var wrap = el('div', 'ethdate');
    var dSel = document.createElement('select'), mSel = document.createElement('select'), ySel = document.createElement('select');
    dSel.setAttribute('aria-label', t('day'));
    mSel.setAttribute('aria-label', t('month'));
    ySel.setAttribute('aria-label', t('year'));
    wrap.appendChild(dSel); wrap.appendChild(mSel); wrap.appendChild(ySel);
    input.parentNode.insertBefore(wrap, input.nextSibling);
    input._ethW = wrap;
    input.classList.add('vh');
    var thisYear = C.parts(L.todayStr()).y;

    function fillDays(y, m) {
      var keep = dSel.value;
      dSel.textContent = '';
      if (optional) dSel.appendChild(option('', '—'));
      var n = y && m ? C.daysInMonth(y, m) : (m === 13 ? 5 : 30);
      for (var d = 1; d <= n; d++) dSel.appendChild(option(String(d), String(d)));
      if (keep && +keep > n) keep = String(n); // e.g. Pagume 6 -> 5 in a non-leap year
      dSel.value = keep || (optional ? '' : '1');
    }

    function sync() {
      var p = C.parts(nativeValue.get.call(input));
      var yearFrom = Math.min(thisYear - 12, p ? p.y : thisYear), yearTo = Math.max(thisYear + 8, p ? p.y : thisYear);
      mSel.textContent = ''; ySel.textContent = '';
      if (optional) { mSel.appendChild(option('', '—')); ySel.appendChild(option('', '—')); }
      for (var m = 1; m <= 13; m++) mSel.appendChild(option(String(m), C.monthName(m, lang)));
      for (var y = yearFrom; y <= yearTo; y++) ySel.appendChild(option(String(y), String(y)));
      if (p) {
        mSel.value = String(p.m); ySel.value = String(p.y);
        dSel.textContent = '';
        fillDays(p.y, p.m);
        dSel.value = String(p.d);
      } else if (optional) {
        mSel.value = ''; ySel.value = '';
        dSel.textContent = '';
        fillDays(0, 0);
      } else {
        // a required date is never left empty: start from today
        nativeValue.set.call(input, L.todayStr());
        sync();
      }
    }

    function write() {
      var y = +ySel.value, m = +mSel.value, d = +dSel.value;
      nativeValue.set.call(input, y && m && d ? C.fromParts(y, m, d) : '');
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    mSel.addEventListener('change', function () { fillDays(+ySel.value, +mSel.value); write(); });
    ySel.addEventListener('change', function () { fillDays(+ySel.value, +mSel.value); write(); });
    dSel.addEventListener('change', write);

    Object.defineProperty(input, 'value', {
      configurable: true,
      get: function () { return nativeValue.get.call(input); },
      set: function (v) { nativeValue.set.call(input, v); sync(); }
    });
    sync();
  }


  /* ---------- small helpers ---------- */
  var toastTimer = null;
  function toast(msg, action) {
    var e = $('toast');
    e.textContent = msg;
    e.classList.toggle('hasact', !!action);
    if (action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'toastact';
      b.textContent = action.label;
      b.addEventListener('click', function () { e.classList.remove('show'); clearTimeout(toastTimer); action.run(); });
      e.appendChild(b);
    }
    e.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { e.classList.remove('show'); }, action ? 7000 : 2600);
  }

  function openModal(id) { $(id)._dirty = false; $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(label, cls, onClick) {
    var b = el('button', cls || '', label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function option(value, label) {
    var o = document.createElement('option');
    o.value = value;
    o.textContent = label;
    return o;
  }
  /* one amount alone, such as "ETB 11,300,000.00": it stays on one line */
  function isAmount(v) { return /^[−-]?\s?[A-Z]{3}[\s\u00a0][−-]?[\d.,]+$/.test(String(v)); }
  /* a big amount in a narrow tile: a little smaller, never broken in two */
  function kfValue(value) { var v = el('div', 'kfv', value); if (isAmount(value)) { v.classList.add('amt1'); if (String(value).length > 15) v.classList.add('long'); } return v; }
  function kv(label, value, cls, total) {
    var r = el('div', 'kvrow' + (total || cls === 'total' ? ' total' : ''));
    r.appendChild(el('span', null, label));
    var b = el('b', cls === 'pos' || cls === 'neg' ? cls : '', value);
    if (isAmount(value)) b.classList.add('amt1');
    r.appendChild(b);
    return r;
  }
  function addDays(s, n) {
    var d = new Date(s + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function safeName(s) { return String(s).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'book'; }

  /* ---------- photos ---------- */
  var photoCache = {};
  function photoData(id) {
    if (photoCache[id]) return Promise.resolve(photoCache[id]);
    return window.CBPhotos.get(id).then(function (d) { if (d) photoCache[id] = d; return d; });
  }
  function newPhotoState(ids) { return { ids: (ids || []).slice(), added: [], removed: [] }; }
  function deletePhotoIds(ids) {
    (ids || []).forEach(function (id) { window.CBPhotos.del(id); delete photoCache[id]; });
  }
  function commitPhotos(st) { deletePhotoIds(st.removed); st.removed = []; st.added = []; }
  function rollbackPhotos(st) { deletePhotoIds(st.added); st.added = []; st.removed = []; }
  function allPhotoIds() {
    var ids = allPhotoIdsNoTrash().concat(L.trashPhotoIds(state.trash));
    return ids.filter(function (id, i) { return ids.indexOf(id) === i; });
  }

  /* ---------- Recently deleted (30 days) ---------- */
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  /* Put a removed item in the trash. Its photos stay on the phone until it is deleted for good. */
  function trashPut(kind, label, payload, ctx, photos, noUndo) {
    var rec = { id: L.newId(), kind: kind, label: String(label || '').slice(0, 120), deletedAt: Date.now(), payload: clone(payload), ctx: ctx || {}, photos: (photos || []).slice() };
    state.trash = [rec].concat(state.trash || []).slice(0, 200);
    if (!noUndo) pendingUndo = rec;
    return rec;
  }
  var pendingUndo = null;
  /* shows the "Deleted · Undo" message after save(); call once the screen is redrawn */
  function undoToast() {
    var rec = pendingUndo;
    pendingUndo = null;
    if (!rec) return;
    toast(t('deleted_toast', { n: rec.label }), { label: t('undo'), run: function () { if (trashRestore(rec)) { save(); renderAll(); toast(t('restored_item')); } } });
  }
  function trashDrop(rec) {
    state.trash = state.trash.filter(function (r) { return r.id !== rec.id; });
    var keep = {};
    L.trashPhotoIds(state.trash).concat(allPhotoIdsNoTrash()).forEach(function (id) { keep[id] = 1; });
    deletePhotoIds(L.trashPhotoIds([rec]).filter(function (id) { return !keep[id]; }));
  }
  function allPhotoIdsNoTrash() {
    var ids = [];
    state.projects.forEach(function (p) { ids = ids.concat(L.projectPhotoIds(p)); });
    return ids;
  }
  /* returns true when the item is back; the caller saves and redraws */
  function trashRestore(rec) {
    var x = L.trashRestoreItem(rec), c = rec.ctx || {}, pr, i;
    if (!x) { toast(t('restore_fail')); return false; }
    function proj() { return state.projects.filter(function (q) { return q.id === c.projectId; })[0]; }
    function freshId(list) { while (list.some(function (q) { return q.id === x.id; })) x.id = L.newId(); }
    switch (rec.kind) {
      case 'boqrow':
        pr = proj(); if (!pr) { toast(t('trash_no_parent')); return false; }
        if (!L.rowOpen(pr, x)) { toast('🔒 ' + t('lk_items_title')); return false; }
        freshId(pr.boq); i = Math.min(Math.max(Number(c.index) || 0, 0), pr.boq.length); pr.boq.splice(i, 0, x); break;
      case 'bill':
        pr = proj(); if (!pr) { toast(t('trash_no_parent')); return false; }
        freshId(pr.bills); pr.bills.push(x); break;
      case 'cert':
        pr = proj(); if (!pr) { toast(t('trash_no_parent')); return false; }
        freshId(pr.certs); pr.certs.push(x); break;
      case 'project':
        while (state.projects.some(function (q) { return q.id === x.id; })) x.id = x.id + '_';
        delete x.sync;
        state.projects.push(x); break;
    }
    state.trash = state.trash.filter(function (r) { return r.id !== rec.id; });
    return true;
  }
  /* photos of trash items that expired while the app was closed */
  function purgeExpiredTrashPhotos() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw || !Array.isArray(raw.trash)) return;
      var gone = {};
      raw.trash.forEach(function (r) { if (r && Array.isArray(r.photos) && Date.now() - Number(r.deletedAt) > L.TRASH_DAYS * 86400000) L.trashPhotoIds([r]).forEach(function (id) { gone[id] = 1; }); });
      var keep = {};
      allPhotoIds().forEach(function (id) { keep[id] = 1; });
      deletePhotoIds(Object.keys(gone).map(Number).filter(function (id) { return !keep[id]; }));
    } catch (e) { /* ignore */ }
  }

  function viewPhoto(id, onRemove) {
    var img = $('photoImg');
    img.removeAttribute('src');
    $('photoMeta').textContent = '';
    $('photoRemove').hidden = !onRemove;
    $('photoRemove').onclick = function () { closeModal('photoView'); if (onRemove) onRemove(); };
    photoData(id).then(function (d) {
      if (d) img.src = d; else $('photoMeta').textContent = t('photo_missing');
    });
    openModal('photoView');
  }
  $('photoClose').addEventListener('click', function () { closeModal('photoView'); });
  $('photoView').addEventListener('click', function (ev) { if (ev.target === this) closeModal('photoView'); });

  function thumbButton(id, onClick) {
    var b = el('button', 'thumb', '🖼️');
    b.type = 'button';
    b.setAttribute('aria-label', t('photos'));
    photoData(id).then(function (d) {
      if (!d) return;
      var img = document.createElement('img');
      img.alt = '';
      img.src = d;
      b.textContent = '';
      b.appendChild(img);
    });
    b.addEventListener('click', onClick);
    return b;
  }

  /* Read-only strip of thumbnails; tapping one opens the viewer. */
  function thumbsOnly(container, ids) {
    if (!ids || !ids.length) return;
    var strip = el('div', 'photostrip');
    ids.forEach(function (id) { strip.appendChild(thumbButton(id, function () { viewPhoto(id, null); })); });
    container.appendChild(strip);
  }

  /* Editable strip. st = { ids, added, removed }. With a `live` callback, changes apply at once
     (and the callback receives the new id list); otherwise the owner commits or rolls back. */
  function photoWidget(container, st, live, withLabel) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.hidden = true;
    var camInput = document.createElement('input');
    camInput.type = 'file';
    camInput.accept = 'image/*';
    camInput.setAttribute('capture', 'environment');
    camInput.hidden = true;

    function removePhoto(id) {
      if (!window.confirm(t('confirm_remove_photo'))) return;
      st.ids = st.ids.filter(function (x) { return x !== id; });
      var wasAdded = st.added.indexOf(id) >= 0;
      if (wasAdded) {
        st.added = st.added.filter(function (x) { return x !== id; });
        deletePhotoIds([id]);
      } else if (live) {
        deletePhotoIds([id]);
      } else {
        st.removed.push(id);
      }
      if (live) live(st.ids);
      render();
    }

    function render() {
      container.textContent = '';
      if (withLabel) container.appendChild(el('span', 'photolabel', t('photos')));
      var strip = el('div', 'photostrip');
      st.ids.forEach(function (id) {
        strip.appendChild(thumbButton(id, function () { viewPhoto(id, function () { removePhoto(id); }); }));
      });
      if (st.ids.length < 12) strip.appendChild(btn('📷 ' + t('add_photo'), 'addphoto', function () {
        actionSheet(t('add_photo'), [
          { label: '📷 ' + t('take_photo'), run: function () { camInput.click(); } },
          { label: '🖼 ' + t('choose_photo'), run: function () { input.click(); } }
        ]);
      }));
      container.appendChild(strip);
      container.appendChild(input);
      container.appendChild(camInput);
    }

    function addFrom(inp) {
      var files = Array.prototype.slice.call(inp.files || [], 0, 12 - st.ids.length);
      inp.value = '';
      var failed = false;
      files.reduce(function (chain, file) {
        return chain.then(function () {
          return window.CBPhotos.fileToDataUrl(file).then(function (url) {
            var id = L.newId();
            return window.CBPhotos.put(id, url).then(function () {
              photoCache[id] = url;
              st.ids.push(id);
              st.added.push(id);
            });
          }).catch(function () { failed = true; });
        });
      }, Promise.resolve()).then(function () {
        if (failed) toast(t('photo_fail'));
        if (live) live(st.ids);
        render();
      });
    }
    input.addEventListener('change', function () { addFrom(input); });
    camInput.addEventListener('change', function () { addFrom(camInput); });

    render();
  }

  /* ---------- printing ---------- */
  function printDoc(title, html) {
    if (window.AndroidBridge && typeof window.AndroidBridge.printHtml === 'function') {
      window.AndroidBridge.printHtml(title, html);
      return;
    }
    var f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    f.onload = function () {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast(t('print_failed')); }
      setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 60000);
    };
    f.srcdoc = html;
    document.body.appendChild(f);
  }

  function printCertificate(p, cert) {
    var title = (t('cert_title') + ' ' + (L.certLabel(cert) || '')).trim();
    printDoc(title, window.CBPrint.certificateHtml({
      t: t, money: money, lang: state.settings.lang, project: p, cert: cert,
      calc: L.certCalc(p, cert), varRows: L.boqVariation(p, cert.id).rows, varNo: L.variationOrderNo(p, cert.id), seq: L.certCumulative(p, cert.id), boq: p.boq.length ? L.suppLayout(p) : null, supp: L.certSupp(p, cert.id).filter(function (x) { return L.suppCounts(p, x.b); }).map(function (x) { x.value = L.suppBlockValue(p, x.b); return x; }), revised: L.supplementaryValue(p) > 0 ? revisedSum(p) : 0, date: L.todayStr(),
      fmt: function (d) { return fmtDate(d, true); },
      itemAmount: L.itemAmount, rateStr: L.rateStr, itemEarned: L.itemEarned, isHeading: L.isHeading, isSumRow: L.isSumRow
    }));
  }

  function printStatement(p) {
    var certs = p.certs.slice().sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : a.id - c.id; });
    printDoc(t('statement_title') + ' – ' + p.name, window.CBPrint.statementHtml({
      t: t, money: money, lang: state.settings.lang, project: p, summary: L.projectSummary(state, p.id),
      codes: L.CODES, codeLabel: codeLabel, suppliers: L.supplierBalances(p), date: L.todayStr(),
      fmt: function (d) { return fmtDate(d, true); },
      certCalcs: certs.map(function (c) { return { cert: c, calc: L.certCalc(p, c) }; })
    }));
  }

  /* ---------- generic form dialog ---------- */
  var formStates = [];
  function rollbackForm() { formStates.forEach(rollbackPhotos); formStates = []; }

  /* opts: { title, fields:[{key,label,type,value,options,required,min,max,step,ph,text}], submitLabel,
             onSubmit(values) -> error string | null, onDelete() } */
  function openForm(opts) {
    rollbackForm();
    $('formTitle').textContent = opts.title;
    $('formErr').textContent = '';
    $('formSubmit').textContent = opts.submitLabel || t('save');
    var body = $('formBody');
    body.textContent = '';
    var inputs = {}, toggles = [], lives = [];
    function getVal(k) { return inputs[k] ? inputs[k].input.value : ''; }
    function setVal(k, v) { if (inputs[k]) { inputs[k].input.value = v; inputs[k].input.dispatchEvent(new Event('input')); } }
    function refresh() { lives.forEach(function (x) { x.node.textContent = ''; x.f.render(x.node, getVal, setVal); }); }
    (opts.fields || []).forEach(function (f) {
      if (f.type === 'note') { var np = el('p', 'note', f.text); if (f.total) np.setAttribute('data-total', '1'); body.appendChild(np); if (f.showFor) toggles.push({ node: np, f: f }); return; }
      if (f.type === 'action') {
        var awrap = el('div', 'field');
        awrap.appendChild(btn(f.label, f.cls || '', function () {
          f.run(getVal, setVal, refresh);
        }));
        body.appendChild(awrap); if (f.showFor) toggles.push({ node: awrap, f: f }); return;
      }
      if (f.type === 'live') { var lv = el('div', 'field'); body.appendChild(lv); lives.push({ node: lv, f: f }); if (f.showFor) toggles.push({ node: lv, f: f }); return; }   // redrawn on every change
      if (f.type === 'photos') {
        var holder = el('div');
        photoWidget(holder, f.state, null, true);
        body.appendChild(holder);
        formStates.push(f.state);
        return;
      }
      var label = el('label', 'field');
      label.appendChild(el('span', null, f.label));
      var input;
      if (f.type === 'select') {
        input = document.createElement('select');
        f.options.forEach(function (o) { input.appendChild(option(o.value, o.label)); });
        input.value = f.value != null ? String(f.value) : (f.options.length ? f.options[0].value : '');
      } else {
        input = document.createElement(f.type === 'area' ? 'textarea' : 'input');
        if (f.type === 'area') { input.rows = f.rows || 4; input.className = 'farea'; }
        else input.type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text';
        if (f.type === 'number') {
          input.step = f.step || 'any';
          input.inputMode = 'decimal';
          if (f.min != null) input.min = f.min;
          if (f.max != null) input.max = f.max;
        } else if (f.type !== 'date') {
          input.maxLength = f.max || 60;
        }
        if (f.ph) input.placeholder = f.ph;
        input.value = f.value != null ? f.value : '';
      }
      inputs[f.key] = { input: input, field: f, label: label };
      if (f.showFor) toggles.push({ node: label, f: f });
      if (f.type === 'number' && !f.noCalc) {
        var arow = el('div', 'amtrow');
        arow.appendChild(input);
        arow.appendChild(calcButton(input));
        label.appendChild(arow);
      } else {
        label.appendChild(input);
      }
      if (f.type === 'date') makeDate(input, !f.required);
      body.appendChild(label);
    });
    function applyShow() {
      toggles.forEach(function (x) {
        var src = inputs[x.f.showFor.key];
        x.node.hidden = !src || x.f.showFor.values.indexOf(src.input.value) < 0;
      });
    }
    Object.keys(inputs).forEach(function (k) { if (inputs[k].field.type === 'select') inputs[k].input.addEventListener('change', applyShow); });
    Object.keys(inputs).forEach(function (k) {
      var fd = inputs[k].field;
      if (fd.onChange) inputs[k].input.addEventListener('change', function () {
        fd.onChange(inputs[k].input.value, function (key, val) { if (inputs[key]) inputs[key].input.value = val; }, function (key) { return inputs[key] ? inputs[key].input.value : ''; });
      });
    });
    applyShow();
    if (lives.length) Object.keys(inputs).forEach(function (k) { inputs[k].input.addEventListener('input', refresh); });   // not 'change': redrawing on blur would swallow the tap on a button here
    refresh();
    $('formDelete').hidden = !opts.onDelete;
    $('formForm').onsubmit = function (ev) {
      ev.preventDefault();
      var values = {};
      var missing = false;
      Object.keys(inputs).forEach(function (k) {
        var f = inputs[k].field, v = inputs[k].input.value;
        if (f.type === 'number') {
          var n = parseFloat(v);
          if (!isFinite(n)) n = NaN;
          if (f.required && !(n > 0) && !inputs[k].label.hidden) missing = true;
          values[k] = isFinite(n) ? n : 0;
        } else {
          v = v.trim();
          if (f.required && !v && !inputs[k].label.hidden) missing = true;
          values[k] = v;
        }
      });
      if (missing) { $('formErr').textContent = t('required'); return; }
      var err = opts.onSubmit(values);
      if (err) { $('formErr').textContent = err; return; }
      formStates.forEach(commitPhotos);
      formStates = [];
      closeModal('formModal');
    };
    $('formDelete').onclick = function () {
      if (opts.onDelete && opts.onDelete() !== false) { rollbackForm(); closeModal('formModal'); }
    };
    openModal('formModal');
    var first = body.querySelector('input,select');
    if (first && opts.focus !== false) setTimeout(function () { first.focus(); }, 60);
  }
  $('formCancel').addEventListener('click', function () { rollbackForm(); closeModal('formModal'); });
  $('formModal').addEventListener('click', function (ev) { if (ev.target === this) { rollbackForm(); closeModal('formModal'); } });

  function renderSettings() {
    lastScreenKey = screenKey();
    $('langSel').value = state.settings.lang;
    $('themeSel').value = state.settings.theme;
    $('calSel').value = state.settings.calendar;
    var cs = $('curSel');
    cs.textContent = '';
    L.CURRENCIES.forEach(function (c) { cs.appendChild(option(c, c === 'none' ? '—' : c)); });
    cs.value = state.settings.currency;

    var hasPin = !!state.settings.pinHash;
    $('pinStatus').textContent = hasPin ? t('pin_on') : t('pin_off');
    $('setPinBtn').textContent = hasPin ? t('change_pin') : t('set_pin');
    $('removePinBtn').hidden = !hasPin;
    $('densitySel').value = uiPrefs().density === 'compact' ? 'compact' : 'comfortable'; $('textSel').value = uiPrefs().text || 'm';
    $('aboutVer').textContent = APP_VERSION + ' (build ' + APP_BUILD + ')';
    ['themeSel', 'textSel', 'densitySel', 'langSel', 'calSel'].forEach(pickButtons);
    settingsNav();
  }
  /* a short list as tap buttons; the hidden select stays the one that holds the value and tells the rest of the app */
  function pickButtons(id) {
    var s = $(id), box = s.nextElementSibling;
    if (!box || !box.classList.contains('pick')) { box = el('span', 'pick'); box.setAttribute('role', 'group'); s.hidden = true; s.parentNode.insertBefore(box, s.nextSibling); }
    var had = box.contains(document.activeElement); box.textContent = '';
    [].forEach.call(s.options, function (o) {
      var on = o.value === s.value, b = btn(o.textContent, on ? 'on' : '', function () { if (s.value === o.value) return; s.value = o.value; s.dispatchEvent(new Event('change')); if (ui.view === 'settings') renderSettings(); });
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); box.appendChild(b); if (on && had) b.focus();
    });
  }
  /* computer: the groups of the page as a menu on the left */
  function settingsNav() {
    var nav = $('setNav'), list = [].filter.call(document.querySelectorAll('#view-settings .setgrp'), function (g) { return !g.hidden; });
    nav.textContent = '';
    list.forEach(function (g) {
      var b = btn(g.querySelector('h3').textContent, '', function () { navLock = Date.now(); mark(g); g.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      b.dataset.g = g.id; nav.appendChild(b);
    });
    function mark(g) { [].forEach.call(nav.children, function (b) { b.classList.toggle('on', b.dataset.g === g.id); }); }
    settingsSpy = function () {
      if (ui.view !== 'settings' || Date.now() - navLock < 900) return;
      var cur = list[0]; list.forEach(function (g) { if (g.getBoundingClientRect().top < 140) cur = g; });
      if (cur) mark(cur);
    };
    settingsSpy();
  }
  var navLock = 0, settingsSpy = null;
  window.addEventListener('scroll', function () { if (settingsSpy) settingsSpy(); }, { passive: true });

  /* ---------- rendering: projects ---------- */
  /* the list of projects shows when none is chosen, or when the user asked for it (header name / Project tab) */
  function listMode() { return !ui.projectId || ui.listOpen === ui.projectId || !ui.projectId; }
  /* the height of the top bar, for everything that sticks below it (it changes with the name, the text size and the window) */
  function syncTopH() { try { var tp = document.querySelector('.top'); if (tp && tp.offsetHeight) document.documentElement.style.setProperty('--topH', tp.offsetHeight + 'px'); } catch (e) {} }
  if (window.ResizeObserver) { try { new ResizeObserver(syncTopH).observe(document.querySelector('.top')); } catch (e) {} }
  function updateTitle() {
    var h = $('topTitle'), p = ui.view === 'projects' && ui.projectId && currentProject();
    var tl = p ? p.name + ' ▾' : ui.space === 'design' && ui.view !== 'settings' ? t('sp_design') : 'Construction PM';
    h.textContent = ''; h.appendChild(el('span', 'tt', tl)); h.title = p ? p.name : '';
    h.classList.toggle('pick', !!p);
    $('topShare').hidden = !p || listMode(); $('topBack').hidden = !p || listMode();
    var sub = $('topSub');
    if (sub) {
      sub.textContent = '';
      sub.hidden = !p;
      if (p) {
        var synced = !!(p.sync && p.sync.last);
        sub.appendChild(el('i', 'sdot' + (synced ? ' ok' : '')));
        sub.appendChild(document.createTextNode(synced ? t('last_sync', { t: new Date(p.sync.last).toLocaleString() }) : t(p.nosync ? 'sync_only_here' : window.__cloudReady && window.__cloudReady() ? 'sync_soon' : 'sync_unsafe')));
        sub.onclick = synced || (window.__cloudReady && window.__cloudReady()) ? null : function () { showView('settings'); };
      }
    }
  }
  function updateTabs() {
    var cur = ui.view === 'settings' || ui.view === 'space' ? '' : ui.projectId && !listMode() ? partOf(ui.section) : (ui.tab || 'overview');
    var dp = ui.projectId && currentProject();
    var docOnly = ui.view !== 'settings' && isDocOnly(dp) && !(ui.listOpen === ui.projectId);
    Array.prototype.forEach.call(document.querySelectorAll('.tabs:not(.dznav) button[data-tab]'), function (b) {
      var tb = b.getAttribute('data-tab');
      b.hidden = docOnly && tb !== 'overview';
      b.classList.toggle('active', tb === cur);
      b.classList.toggle('tlock', tb === 'work' && !!dp && !(ui.listOpen === ui.projectId) && ui.view === 'projects' && !workShown(dp));
    });
  }
  var TAB_FIRST = { bid: 'boq', work: 'boq' };
  /* Working opens on the BoQ under Money; who does not see costs starts with the day's work on site */
  function tabFirst(tab, p) { return tab === 'work' && p && !seesCosts(p) ? 'progress' : TAB_FIRST[tab]; }
  function selectTab(tab) {
    if (isDocOnly(currentProject())) tab = 'overview';
    ui.tab = tab;
    ui.lastSec = ui.lastSec || {};
    if (ui.projectId && currentProject()) {
      if (tab === 'overview') { ui.listOpen = isDocOnly(currentProject()) ? '' : ui.projectId; ui.section = 'overview'; }
      else { ui.listOpen = ''; ui.section = ui.lastSec[tab] || tabFirst(tab, currentProject()) || 'overview'; }
    }
    showView('projects'); renderProjects(); window.scrollTo(0, 0);
  }

  function renderProjects() {
    lastScreenKey = screenKey();
    var list = $('projList'), detail = $('projDetail');
    if (ui.projectId && !currentProject()) ui.projectId = '';
    syncSpace();
    var asList = listMode();
    if (asList && ui.lastSec) ['work', 'work/money', 'work/site', 'work/plan'].forEach(function (k) { delete ui.lastSec[k]; });   // back in the list: Working starts at the BoQ again
    if (!asList && ui.section === 'overview' && !isDocOnly(currentProject())) { ui.tab = L.dealStage(currentProject()) === 'contract' ? 'work' : 'bid'; ui.section = tabFirst(ui.tab, currentProject()); }   // a project opens in the part it is in; its information is in the pop-up
    if (!asList) ui.tab = partOf(ui.section);
    list.hidden = !asList;
    detail.hidden = asList;
    document.body.classList.toggle('proj-detail', !asList);
    updateTitle(); updateTabs();
    if (!asList) { renderProjectDetail(detail); refreshPop(); return; }
    refreshPop();

    list.textContent = '';
    if (ui.tab && ui.tab !== 'overview') list.appendChild(el('div', 'warn', t('choose_project')));
    var topRow = el('div', 'btnrow');
    var inDz = ui.space === 'design';
    var joinIt = { label: '🔑 ' + t('join_invite'), run: function () { if (window.__joinByCode) window.__joinByCode(); } };
    if (inDz) topRow.appendChild(dropBtn('＋ ' + t('new_project'), 'primary', [
      { label: '📄 ' + t('np_empty'), run: function () { newProjectWithDocs(true); } },
      { label: '📋 ' + t('np_template'), run: function () { newProjectWithDocs(false); } }, joinIt]));
    else topRow.appendChild(dropBtn('＋ ' + t('new_project'), 'primary', [
      { label: '📄 ' + t('np_empty'), run: newProject },
      { label: '📥 ' + t('np_from_boq'), run: newProjectFromBoq }, joinIt]));
    list.appendChild(topRow);
    var plist = state.projects.filter(function (p) { return inDz ? !!p.design : !isDocOnly(p); });
    if (!plist.length) { list.appendChild(el('p', 'empty', t(inDz ? 'sp_no_design' : 'no_projects'))); return; }
    if (!inDz && plist.length > 1) {
      var cnt = {}; plist.forEach(function (p) { var k = projStage(p); if (k === 'boq') k = 'bid'; cnt[k] = (cnt[k] || 0) + 1; });
      var fr = el('div', 'pfil');
      if (ui.plF && !cnt[ui.plF]) ui.plF = '';
      [['', t('all_label'), plist.length], ['bid', t('stg_bid'), cnt.bid], ['contract', t('pt_work'), cnt.contract], ['completed', t('stg_completed'), cnt.completed], ['lost', t('stg_lost'), cnt.lost]].forEach(function (x) {
        if (x[0] === 'lost' && !x[2]) return;
        var fb = btn(x[1] + (x[2] ? ' ' + x[2] : ''), (ui.plF || '') === x[0] ? 'on' : '', function () { ui.plF = x[0]; renderProjects(); });
        if (!x[2]) fb.disabled = true;
        fr.appendChild(fb);
      });
      list.appendChild(fr);
      if (ui.plF === 'lost') {
        var yr = L.todayStr().slice(0, 4), lost = plist.filter(function (p) { return projStage(p) === 'lost' && seesCosts(p) && ((p.deal.lost && p.deal.lost.date) || '').slice(0, 4) === yr; });
        list.appendChild(el('div', 'lockline', t('bd_lost_year', { y: yr, n: lost.length, v: money(lost.reduce(function (a, p) { return a + L.bidCosts(p); }, 0)) })));
      }
      if (ui.plF) plist = plist.filter(function (p) { var k = projStage(p); return (k === 'boq' ? 'bid' : k) === ui.plF; });
    }
    var hasDocs = false, lastKind = null;
    plist.slice().sort(function (a, b) { return (isDocOnly(b) ? 1 : 0) - (isDocOnly(a) ? 1 : 0) || (b.edited || 0) - (a.edited || 0); }).forEach(function (p) {
      var s = L.projectSummary(state, p.id);
      if (hasDocs && lastKind !== isDocOnly(p)) { lastKind = isDocOnly(p); list.appendChild(el('h2', 'listhead', t(lastKind ? 'dz_sec_design' : 'dz_sec_contract'))); }
      var card = el('div', 'pcard');
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.appendChild(el('h3', null, (window.__projIcon ? window.__projIcon(p) : '') + p.name + (p.status === 'completed' ? ' ✔' : '')));
      if (!inDz) card.appendChild(stageBadges(p));
      if (p.status === 'completed') card.appendChild(el('div', 'muted small', t('proj_completed') + (p.defectsEnd ? ' · ' + t('defects_end') + ' ' + fmtDate(p.defectsEnd) : '')));
      if (p.client || p.location) card.appendChild(el('div', 'muted small', [p.client, p.location].filter(Boolean).join(' · ')));
      if (isDocOnly(p)) {
        card.appendChild(kv(t('dz_title'), t('dz_doc_status', { n: L.DOC_KEYS.filter(function (k) { return p.design.docs[k].status === 'approved'; }).length })));
      } else if (!seesCosts(p)) {
        var bs0 = L.boqSummary(p);
        card.appendChild(kv(t('physical_pct'), pct(bs0.pct)));
        card.appendChild(budgetBar(bs0.pct, 100));
      } else card.appendChild(kv(t('contract_sum'), money(s.contractSum)));
      if (isDocOnly(p) || !seesCosts(p)) { /* no money for this role, or no contract yet */ } else {
      card.appendChild(kv(t('due_from_client'), money(s.clientOutstanding)));
      if (s.budgetTotal > 0) {
        card.appendChild(kv(t('actual_cost') + ' / ' + t('budget'), money(s.costTotal) + ' / ' + money(s.budgetTotal), s.costTotal > s.budgetTotal ? 'neg' : ''));
        card.appendChild(budgetBar(s.costTotal, s.budgetTotal));
      } else {
        card.appendChild(kv(t('actual_cost'), money(s.costTotal)));
      }
      if (s.owed > 0) card.appendChild(kv(t('owed'), money(s.owed), 'neg'));
      if (s.costTotal > 0) { var pfc = L.profitOutlook(state, p.id); card.appendChild(kv(t('pf_profit_now'), money(pfc.profitNow), pfc.profitNow < 0 ? 'neg' : 'pos')); }
      else card.appendChild(kv(t('pf_profit_now'), t('pf_add_costs'), 'muted'));
      }
      /* next step: work is recorded but there is no plan yet */
      if (!isDocOnly(p) && seesCosts(p) && canWrite(p, 'info') && window.CBSched) {
        var bsn = L.boqSummary(p), planned = 0;
        try { planned = window.CBSched.compute(p).count; } catch (e) { planned = 1; }
        if (bsn.pct > 0 && !planned) {
          var ns = el('div', 'nextstep');
          ns.appendChild(el('span', null, t('ns_text', { pct: pct(bsn.pct) })));
          var nb = btn(t('ns_btn'), '', function (ev) {
            ev.stopPropagation(); ui.projectId = p.id; ui.listOpen = ''; ui.tab = ''; ui.section = 'schedule'; ui.space = 'contract';
            showView('projects'); renderProjects(); window.scrollTo(0, 0);
          });
          ns.appendChild(nb); card.appendChild(ns);
        }
      }
      var open = function () {
        ui.projectId = p.id; ui.listOpen = '';
        ui.lastSec = ui.lastSec || {};
        ui.section = (isDocOnly(p) || ui.space === 'design') ? 'design' : TAB_FIRST[ui.tab] ? (ui.lastSec[ui.tab] || tabFirst(ui.tab, p)) : 'overview';
        renderProjects(); window.scrollTo(0, 0);
      };
      if (!isDocOnly(p) && !inDz) {
        var ib = el('button', 'iconbtn cardmenu cardinfo', '\u24d8'); ib.type = 'button'; ib.setAttribute('aria-label', t('pp_info') + ' – ' + p.name); ib.title = t('pp_info');
        ib.addEventListener('click', function (ev) { ev.stopPropagation(); buzz(); infoPop(p); }); card.appendChild(ib);
      }
      if (inDz && isDocOnly(p) && curRole(p) === 'owner') {
        var dm = el('button', 'iconbtn cardmenu', '⋮'); dm.type = 'button'; dm.setAttribute('aria-label', t('more_btn'));
        dm.addEventListener('click', function (ev) {
          ev.stopPropagation(); buzz();
          var dk = L.DOC_KEYS, ap = dk.filter(function (k) { return p.design.docs[k].status === 'approved'; }).length;
          actionSheet(p.name, [
            { label: t('edit_project'), run: function () { editProject(p); } },
            { label: t('tpl_save'), run: function () { saveAsTemplate(p); } },
            { label: t('delete'), danger: true, run: function () { deleteProject(p, t('dz_del_ask', { n: ap, m: dk.length })); } }
          ]);
        });
        card.appendChild(dm);
      }
      card.addEventListener('click', open);
      card.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
      list.appendChild(card);
    });
  }

  /* Monthly progress: enter this period's quantities for every BoQ item on one screen */
  var progDraft = { pid: '', vals: null, filter: '' };   // what is typed on the Progress page and not saved yet: it stays when the screen is drawn again
  function closeInput(inp, p) { if (L.workOpen(p)) return; inp.readOnly = true; inp.classList.add('lkd'); inp.addEventListener('click', function (e) { e.stopPropagation(); lockSheet(p, 'work'); }); }
  function secProgress(body, p) {
    if (!p.boq.some(L.isItemRow)) { body.appendChild(el('p', 'empty', t('no_items'))); return; }
    if (!L.workOpen(p)) { body.appendChild(lockLine(p, true)); return; }
    openProgress(p, body);
  }
  function openProgress(p, host) {
    if (!host && !workGate(p)) return;
    var ov = el('div', 'overlay open sheetov'), m = el('div', host ? 'panel progmodal progpage' : 'modal importmodal progmodal'), ro = !canWrite(p, 'g');
    var items = p.boq.filter(L.isItemRow);
    var title = '', rows = [], vals = {}, onlyWork = false, filter = '';
    var head = null;
    /* Previous = quantities at the last certificate; Current = this payment; Up to date = previous + current */
    var prevMap = L.lockedSnap(p);
    function prevOf(it) { return Math.min(prevMap[it.id] || 0, it.done); }
    p.boq.forEach(function (it) {
      if (L.isGroupRow(it) || L.isLineRow(it)) head = it.desc;
      else if (L.isItemRow(it)) rows.push({ it: it, head: head });
    });
    /* differences under 0.01 are rounding leftovers, not work: leave the box empty */
    rows.forEach(function (r) { var c = L.round6(r.it.done - prevOf(r.it)); if (c >= 0.0099) vals[r.it.id] = c; });
    if (host) { if (progDraft.pid === p.id && progDraft.vals) { vals = progDraft.vals; filter = progDraft.filter; } else progDraft = { pid: p.id, vals: null, filter: '' }; }
    function typed() { if (host) { progDraft.pid = p.id; progDraft.vals = vals; } }
    function close() { progDraft = { pid: '', vals: null, filter: '' }; if (ov.parentNode) ov.parentNode.removeChild(ov); }
    var summaryBox = el('div', 'panel'), listBox = el('div', 'importlist progList');
    function todayVal(it) { var v = vals[it.id]; return v == null || v === '' || isNaN(v) ? 0 : Number(v); }
    function totals() {
      var period = 0, toDate = 0, total = 0;
      rows.forEach(function (r) { period += todayVal(r.it) * r.it.rate; toDate += (prevOf(r.it) + todayVal(r.it)) * r.it.rate; total += r.it.qty * r.it.rate; });
      var certified = L.certifiedWork(p);   // without the extra items: this sheet compares it with the BoQ work
      return { period: L.round2(period), toDate: L.round2(toDate), total: L.round2(total), certified: certified };
    }
    var noCost = !seesCosts(p), canCert = canWrite(p, 'c');
    function drawSummary() {
      summaryBox.textContent = '';
      if (noCost) { var bs = L.boqSummary(p); summaryBox.appendChild(kv(t('physical_pct'), pct(bs.pct))); return; }
      var T = totals();
      summaryBox.appendChild(kv(t('pg_total'), money(T.total)));
      summaryBox.appendChild(kv(t('pg_certified'), money(T.certified)));
      summaryBox.appendChild(kv(t('pg_period'), money(T.period), T.period > 0 ? 'pos' : ''));
      summaryBox.appendChild(kv(t('pg_todate'), money(T.toDate) + (T.total > 0 ? ' (' + L.round2(T.toDate / T.total * 100) + '%)' : '')));
      summaryBox.appendChild(kv(t('pg_uncertified'), money(L.round2(T.toDate - T.certified)), T.toDate - T.certified < -0.005 ? 'neg' : ''));
      summaryBox.appendChild(kv(t('pg_left'), money(L.round2(T.total - T.toDate))));
    }
    function drawRows() {
      listBox.textContent = '';
      var last = null, shown = 0, q = filter.trim().toLowerCase();
      rows.forEach(function (r) {
        var it = r.it;
        if (q && (it.no + ' ' + it.desc).toLowerCase().indexOf(q) < 0) return;
        if (onlyWork && !todayVal(it)) return;
        if (r.head !== last) { last = r.head; if (r.head) listBox.appendChild(el('div', 'progHead', r.head)); }
        var row = el('div', 'improw progRow');
        var tx = el('span', 'stext');
        tx.appendChild(el('b', null, (it.no ? it.no + ' ' : '') + it.desc));
        var info = el('small', 'muted', '');
        tx.appendChild(info);
        row.appendChild(tx);
        var box = el('span', 'progIn');
        var inp = document.createElement('input');
        inp.type = 'number'; inp.step = 'any'; inp.min = '0'; inp.inputMode = 'decimal'; inp.placeholder = '0';
        inp.value = vals[it.id] != null && vals[it.id] !== '' ? vals[it.id] : '';
        var warn = el('small', 'neg', '');
        function upd() {
          var v = todayVal(it), pv = prevOf(it), cum = L.round2(pv + v), pct = it.qty > 0 ? Math.round(cum / it.qty * 100) : 0;
          info.textContent = it.unit + ' · BoQ ' + it.qty + ' · ' + t('pg_previous') + ' ' + pv + ' · ' + t('pg_upto') + ' ' + cum + ' (' + pct + '%)';
          warn.textContent = cum > it.qty + 1e-9 ? t('pg_exceeds', { n: L.round2(cum - it.qty) }) : '';
        }
        inp.readOnly = ro;
        inp.addEventListener('input', function () { vals[it.id] = inp.value === '' ? '' : parseFloat(inp.value); typed(); upd(); drawSummary(); });
        inp.title = t('pg_current');
        var rest = L.round2(Math.max(0, it.qty - prevOf(it)));
        var fin = btn('100%', 'progfin', function () { if (ro) { toast(t('role_no_access')); return; } vals[it.id] = rest; typed(); inp.value = rest || ''; upd(); drawSummary(); });
        box.appendChild(inp); box.appendChild(fin);
        /* the measured total of the take-off sheet: fill from it, and warn when the figure is far from it */
        var qtoTot = window.CPQTO ? window.CPQTO.totalFor(p, it) : 0, qinfo = null;
        if (qtoTot > 0) {
          var qneed = L.round6(Math.max(0, qtoTot - prevOf(it)));
          var qb = btn('📐 ' + L.round2(qtoTot), 'progfin', function () { if (ro) { toast(t('role_no_access')); return; } vals[it.id] = qneed; typed(); inp.value = qneed || ''; upd(); drawSummary(); });
          qb.title = t('pg_qto_fill', { n: L.round2(qtoTot) });
          box.appendChild(qb);
          qinfo = el('small', 'neg', '');
        }
        function qcheck() {
          if (!qinfo) return;
          var cum = prevOf(it) + todayVal(it), diff = Math.abs(cum - qtoTot);
          qinfo.textContent = todayVal(it) > 0 && diff > Math.max(qtoTot * 0.1, 0.01) ? t('pg_qto_diff', { q: L.round2(qtoTot), c: L.round2(cum) }) : '';
        }
        inp.addEventListener('input', qcheck);
        row.appendChild(box);
        tx.appendChild(warn);
        if (qinfo) tx.appendChild(qinfo);
        upd(); qcheck();
        listBox.appendChild(row);
        shown++;
      });
      if (!shown) listBox.appendChild(el('p', 'muted small', t('no_data')));
    }
    function apply() {
      var n = 0;
      rows.forEach(function (r) {
        var tv = todayVal(r.it), nd = L.round6(prevOf(r.it) + tv);
        if (tv === 0 && Math.abs(r.it.done - prevOf(r.it)) < 0.0099) return;
        if (Math.abs(nd - r.it.done) > 1e-9) { r.it.done = nd; n++; }
      });
      return n;
    }
    m.appendChild(el('h2', null, t('progress_btn')));
    m.appendChild(el('p', 'muted small', t('pg_note')));
    if (needsApproval(p)) m.appendChild(el('p', 'muted small', t('pend_note')));
    m.appendChild(el('p', 'progcols', t('pg_cols')));
    var search = document.createElement('input');
    search.type = 'search'; search.placeholder = t('search_boq');
    search.value = filter;
    search.addEventListener('input', function () { filter = search.value; if (host) progDraft.filter = filter; drawRows(); });
    m.appendChild(search);
    var lab = el('label', 'check'), cb = document.createElement('input');
    cb.type = 'checkbox'; cb.addEventListener('change', function () { onlyWork = cb.checked; drawRows(); });
    lab.appendChild(cb); lab.appendChild(el('span', null, ' ' + t('pg_only_work')));
    m.appendChild(lab);
    m.appendChild(summaryBox); m.appendChild(listBox);
    var foot = el('div', 'progfoot');
    foot.appendChild(btn(t('pg_save'), '', function () {
      var n = apply();
      if (!n) { toast(t('pg_none')); return; }
      close(); save(); renderAll();
      var dr = canCert ? L.draftCert(p) : null;
      if (dr) toast(t('pg_saved', { n: n }), { label: t('cert_refresh'), run: function () { refreshDraftCert(p, dr, true); } });
      else toast(t('pg_saved', { n: n }));
    }));
    if (canCert) foot.appendChild(btn(t('pg_save_cert'), 'primary', function () {
      var n = apply();
      if (n) { save(); }
      var dr2 = L.draftCert(p);
      if (dr2) { close(); refreshDraftCert(p, dr2, true); return; }
      var proposed = L.proposeCertGross(p);
      close();
      if (proposed <= 0) { renderAll(); toast(t('nothing_to_certify')); return; }
      ui.section = 'client'; renderProjects();
      editCert(p, null, { gross: proposed });
    }));
    foot.appendChild(btn(t('cancel'), '', function () { close(); if (host) renderProjects(); }));
    if (!ro) m.appendChild(foot);
    if (host) host.appendChild(m); else { ov.appendChild(m); document.body.appendChild(ov); }
    drawSummary(); drawRows();
  }

  /* Cash forecast: what should come in and what must go out */
  function openForecast() {
    var f = L.cashForecast(state, L.todayStr(), 30), T = f.totals;
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('forecast')));
    var net = panel(null);
    net.appendChild(kv(t('fc_in_30'), money(L.round2(T.inOverdue + T.inSoon)), 'pos'));
    net.appendChild(kv(t('fc_out_30'), money(L.round2(T.outOverdue + T.outSoon)), 'neg'));
    net.appendChild(kv(t('fc_net'), money(T.net), T.net < 0 ? 'neg' : 'pos'));
    m.appendChild(net);
    function section(title, list, isIn) {
      var P = panel(title);
      if (!list.length) P.appendChild(el('p', 'muted small', t('no_data')));
      list.forEach(function (x) {
        var row = el('div', 'improw');
        var tx = el('span', 'stext');
        var name = isIn ? (x.project + ' · ' + x.who) : (x.wages ? x.project + ' · ' + t('fc_wages') : x.project + ' · ' + (x.who || t('uncategorized')) + (x.desc ? ' – ' + x.desc : ''));
        tx.appendChild(el('b', null, name));
        var sub = x.date ? (x.overdue ? t('fc_overdue') + ' ' : '') + fmtDate(x.date) : (isIn ? t('fc_no_date_in') : t('fc_no_date_out'));
        if (isIn) sub += ' · ' + t('cs_' + x.status);
        tx.appendChild(el('small', x.overdue ? 'neg' : 'muted', sub));
        row.appendChild(tx);
        row.appendChild(el('span', isIn ? 'pos' : 'neg', money(x.amount)));
        P.appendChild(row);
      });
      P.appendChild(kv(t('fc_total'), money(isIn ? T.inAll : T.outAll)));
      m.appendChild(P);
    }
    section(t('fc_money_in'), f.incoming, true);
    section(t('fc_money_out'), f.outgoing, false);
    m.appendChild(el('p', 'muted small', t('fc_note')));
    m.appendChild(btn(t('close'), 'block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  function budgetBar(actual, budget) {
    var bar = el('div', 'bar ' + (actual > budget ? 'out' : 'in'));
    var fill = document.createElement('i');
    fill.style.width = Math.min(100, Math.max(2, Math.round(actual / (budget || 1) * 100))) + '%';
    bar.appendChild(fill);
    return bar;
  }

  /* ---------- statements ---------- */
  /* the project information on top of every printed page (a design document names no contractor) */
  function projInfo(p, design) {
    return [[t('project'), p.name], [t('client'), p.client], [t('location'), p.location], [t('contractor_name'), design ? '' : p.contractor]].filter(function (x) { return x[1]; });
  }
  function statementModal(o) {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, o.title));
    m.appendChild(el('p', 'muted small', o.sub));
    var pn = panel(null);
    o.rows.forEach(function (r) {
      var row = el('div', 'improw'), tx = el('span', 'stext');
      tx.appendChild(el('b', null, r.a)); tx.appendChild(el('small', 'muted', r.b));
      row.appendChild(tx); row.appendChild(el('span', r.cls || '', r.c));
      pn.appendChild(row);
    });
    if (!o.rows.length) pn.appendChild(el('p', 'muted small', t('no_data')));
    o.totals.forEach(function (x) { pn.appendChild(kv(x[0], x[1], x[2])); });
    m.appendChild(pn);
    var br = el('div', 'btnrow');
    br.appendChild(btn(t('stmt_print'), 'primary', function () {
      printDoc(o.title, window.CBPrint.tableHtml({ title: o.title, lang: state.settings.lang, sub: o.sub, meta: o.info.concat(o.meta.slice(1)), blocks: o.blocks, note: '', sign: true }));
    }));
    br.appendChild(btn(t('stmt_csv'), '', function () { saveFile(o.file + '-' + L.todayStr() + '.csv', 'text/csv', L.rowsToCsv(o.csv)); }));
    m.appendChild(br);
    m.appendChild(btn(t('close'), 'block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  function pickSupplierStatement(p) {
    var names = L.supplierNames(p);
    if (!names.length) { toast(t('no_bills')); return; }
    function show(name) {
      var s = L.supplierStatement(p, name), label = name || t('uncategorized');
      var head = [{ h: t('date') }, { h: t('description') }, { h: t('stmt_billed'), n: 1 }, { h: t('paid'), n: 1 }, { h: t('balance_due'), n: 1 }];
      var rows = s.rows.map(function (r) { return [fmtDate(r.date), r.text, r.kind === 'bill' ? money(r.amount) : '', r.kind === 'pay' ? money(r.amount) : '', money(r.balance)]; });
      statementModal({
        title: t('supplier_stmt') + ': ' + label, sub: p.name + ' · ' + fmtDate(L.todayStr()),
        rows: s.rows.map(function (r) { return { a: (r.kind === 'pay' ? t('paid') + ' · ' : '') + (r.text || label), b: fmtDate(r.date) + ' · ' + t('balance_due') + ' ' + money(r.balance), c: money(r.amount), cls: r.kind === 'pay' ? 'pos' : 'neg' }; }),
        totals: [[t('stmt_billed'), money(s.billed)], [t('paid'), money(s.paid)], [t('balance_due'), money(s.balance), s.balance > 0 ? 'neg' : 'pos']],
        info: projInfo(p), meta: [[t('project'), p.name], [t('supplier'), label]],
        blocks: [{ head: head, rows: rows, totals: [[t('stmt_billed'), money(s.billed)], [t('paid'), money(s.paid)], [t('balance_due'), money(s.balance), 'total']] }],
        csv: [head.map(function (h) { return h.h; })].concat(rows), file: 'statement-' + safeName(label)
      });
    }
    if (names.length === 1) return show(names[0]);
    actionSheet(t('supplier_stmt'), names.map(function (n) { return { label: n || t('uncategorized'), run: function () { show(n); } }; }));
  }

  function pickWorkerStatement(p, wk) {
    function show(w, from, to) {
      var s = L.workerStatement(p, w.id, from, to);
      var head = [{ h: t('date') }, { h: t('days'), n: 1 }, { h: t('rate'), n: 1 }, { h: t('amount'), n: 1 }, { h: t('paid') }];
      var rows = s.rows.map(function (r) { return [fmtDate(r.date), String(r.days), money(r.rate), money(r.amount), r.paid ? '✓' : '']; });
      statementModal({
        title: t('worker_stmt') + ': ' + w.name, sub: p.name + (from ? ' · ' + fmtDate(from) + ' – ' + fmtDate(to) : ''),
        rows: s.rows.map(function (r) { return { a: fmtDate(r.date) + ' · ' + r.days + ' ' + t('days'), b: money(r.rate) + (r.paid ? ' · ✓ ' + t('paid') : ''), c: money(r.amount), cls: r.paid ? 'pos' : 'neg' }; }),
        totals: [[t('days'), String(s.days)], [t('stmt_earned'), money(s.earned)], [t('paid'), money(s.paid)], [t('stmt_unpaid'), money(s.unpaid), s.unpaid > 0 ? 'neg' : 'pos']],
        info: projInfo(p), meta: [[t('project'), p.name], [t('worker'), w.name + (w.role ? ' (' + w.role + ')' : '')]],
        blocks: [{ head: head, rows: rows, totals: [[t('days'), String(s.days)], [t('stmt_earned'), money(s.earned)], [t('paid'), money(s.paid)], [t('stmt_unpaid'), money(s.unpaid), 'total']] }],
        csv: [head.map(function (h) { return h.h; })].concat(rows), file: 'worker-' + safeName(w.name)
      });
    }
    function pickRange(w) {
      actionSheet(w.name, [
        { label: t('stmt_this_week'), run: function () { show(w, wk.from, wk.to); } },
        { label: t('stmt_this_month'), run: function () { var d = L.todayStr(); show(w, d.slice(0, 8) + '01', d.slice(0, 8) + '31'); } },
        { label: t('stmt_all'), run: function () { show(w, '', ''); } }
      ]);
    }
    if (p.workers.length === 1) return pickRange(p.workers[0]);
    actionSheet(t('worker_stmt'), p.workers.map(function (w) { return { label: w.name, run: function () { pickRange(w); } }; }));
  }

  /* ---------- site diary ---------- */
  var WEATHER_ICON = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', windy: '💨', hot: '🥵' };
  function secDiary(body, p) {
    var pn = panel(t('diary'));
    pn.appendChild(btn(t('diary_add'), 'primary block', function () { editDiary(p, null); }));
    if ((p.diary || []).length) pn.appendChild(btn(t('diary_report'), 'block', function () { diaryReportPicker(p); }));
    body.appendChild(pn);
    var list = (p.diary || []).slice().sort(function (a, c) { return a.date < c.date ? 1 : a.date > c.date ? -1 : c.id - a.id; });
    if (!list.length) body.appendChild(el('p', 'empty', t('diary_empty')));
    list.forEach(function (d) {
      var card = panel(null);
      card.appendChild(el('h3', null, (WEATHER_ICON[d.weather] || '') + ' ' + fmtDate(d.date) + (d.workers ? ' · ' + d.workers + ' ' + t('diary_workers_short') : '')));
      if (d.work) card.appendChild(el('p', null, d.work));
      if (d.problems) card.appendChild(el('p', 'neg small', '⚠ ' + d.problems));
      if (d.visitors) card.appendChild(el('p', 'muted small', t('diary_visitors') + ': ' + d.visitors));
      thumbsOnly(card, d.photos);
      card.appendChild(btn(t('edit'), '', function () { editDiary(p, d); }));
      body.appendChild(card);
    });
  }

  function editDiary(p, d) {
    /* a new entry takes the number of workers from that day's attendance, and follows the date until a number is typed */
    function present(date) { return p.attendance.filter(function (a) { return a.date === date && a.days > 0; }).length || ''; }
    var isNew = !d, v0 = d || { date: L.todayStr(), weather: '', workers: present(L.todayStr()), work: '', problems: '', visitors: '' };
    var filled = String(v0.workers);
    var pst = newPhotoState(d ? d.photos : []);
    openForm({
      title: isNew ? t('diary_add') : t('edit'),
      fields: [
        { key: 'date', label: t('date'), type: 'date', value: v0.date, required: true, onChange: isNew ? function (date, set, get) { if (String(get('workers')) !== filled) return; filled = String(present(date)); set('workers', filled); } : null },
        { key: 'weather', label: t('diary_weather'), type: 'select', value: v0.weather, options: [{ value: '', label: '—' }].concat(L.WEATHER.map(function (w) { return { value: w, label: WEATHER_ICON[w] + ' ' + t('wx_' + w) }; })) },
        { key: 'workers', label: t('diary_workers'), type: 'number', min: 0, noCalc: true, value: v0.workers },
        { key: 'work', label: t('diary_work'), type: 'text', value: v0.work, max: 1000 },
        { key: 'problems', label: t('diary_problems'), type: 'text', value: v0.problems, max: 600 },
        { key: 'visitors', label: t('diary_visitors'), type: 'text', value: v0.visitors, max: 200 },
        { key: 'photos', type: 'photos', state: pst }
      ],
      onSubmit: function (v) {
        var nd = L.sanitizeDiary({ id: d ? d.id : undefined, date: L.isDate(v.date) ? v.date : L.todayStr(), weather: v.weather, workers: v.workers, work: v.work, problems: v.problems, visitors: v.visitors, photos: pst.ids });
        if (!nd) return t('required');
        if (!p.diary) p.diary = [];
        if (isNew) p.diary.push(nd); else p.diary[p.diary.indexOf(d)] = nd;
        save(); renderAll();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('diary_confirm_delete'))) return false;
        p.diary = p.diary.filter(function (x) { return x.id !== d.id; });
        save(); renderAll();
        /* its photos go too, except those still used elsewhere (a restored copy of the project, a restore point) */
        var used = allPhotoIds(), points = rpAll();
        Object.keys(points).forEach(function (k) { points[k].forEach(function (r) { try { used = used.concat(L.projectPhotoIds(JSON.parse(r.json))); } catch (e) { /* unreadable copy */ } }); });
        deletePhotoIds((d.photos || []).filter(function (id) { return used.indexOf(id) < 0; }));
        return true;
      }
    });
  }

  function diaryReportPicker(p) {
    var d = L.todayStr();
    function go(from, to, label) {
      var list = L.diaryRange(p, from, to);
      if (!list.length) { toast(t('no_data')); return; }
      var head = [{ h: t('date') }, { h: t('diary_weather') }, { h: t('diary_workers_short'), n: 1 }, { h: t('diary_work') }, { h: t('diary_problems') }];
      var rows = list.map(function (x) { return [fmtDate(x.date), x.weather ? t('wx_' + x.weather) : '', String(x.workers || ''), x.work, x.problems]; });
      var title = t('diary_report') + ': ' + p.name;
      printDoc(title, window.CBPrint.tableHtml({ title: title, lang: state.settings.lang, sub: label + ' · ' + fmtDate(from) + ' – ' + fmtDate(to), meta: projInfo(p), blocks: [{ head: head, rows: rows }], note: '', sign: true }));
    }
    var wk = L.weekRange(d);
    actionSheet(t('diary_report'), [
      { label: t('stmt_this_week'), run: function () { go(wk.from, wk.to, t('stmt_this_week')); } },
      { label: t('stmt_this_month'), run: function () { go(d.slice(0, 8) + '01', d.slice(0, 8) + '31', t('stmt_this_month')); } },
      { label: t('stmt_all'), run: function () { var all = L.diaryRange(p, '', ''); go(all[0].date, all[all.length - 1].date, t('stmt_all')); } }
    ]);
  }

  /* ---------- search ---------- */
  function openSearch() {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('search')));
    var inp = document.createElement('input');
    inp.type = 'search'; inp.className = 'srchinp'; inp.placeholder = t('search_ph'); inp.maxLength = 60;
    m.appendChild(inp);
    var out = el('div'); m.appendChild(out);
    m.appendChild(btn(t('close'), 'block', close));
    function goProject(id, sec) { close(); ui.projectId = id; ui.section = sec; showView('projects'); renderProjects(); window.scrollTo(0, 0); }
    function line(a, b, c, run) {
      var row = el('div', 'improw'), tx = el('span', 'stext');
      tx.appendChild(el('b', null, a)); tx.appendChild(el('small', 'muted', b));
      row.appendChild(tx); if (c) row.appendChild(el('span', null, c));
      row.addEventListener('click', run); out.appendChild(row);
    }
    function group(title, n) { if (n) out.appendChild(el('div', 'srchgrp', title + ' (' + n + ')')); }
    function render() {
      out.textContent = '';
      var r = L.searchAll(state, inp.value, 8);
      var total = r.bills.length + r.certs.length + r.boq.length + r.diary.length;
      if (inp.value.trim().length >= 2 && !total) out.appendChild(el('p', 'muted small', t('search_none')));
      group(t('bills'), r.bills.length);
      r.bills.forEach(function (x) { line((x.bill.supplier || '') + (x.bill.desc ? ' – ' + x.bill.desc : ''), x.project + ' · ' + fmtDate(x.bill.date), money(x.bill.amount), function () { goProject(x.projectId, 'bills'); }); });
      group(t('client'), r.certs.length);
      r.certs.forEach(function (x) { line((L.certLabel(x.cert) || '') + ' ' + (x.cert.title || ''), x.project + ' · ' + fmtDate(x.cert.date), '', function () { goProject(x.projectId, 'client'); }); });
      group(t('boq'), r.boq.length);
      r.boq.forEach(function (x) { line((x.item.no || '') + ' ' + x.item.desc, x.project, '', function () { goProject(x.projectId, 'boq'); }); });
      group(t('diary'), r.diary.length);
      r.diary.forEach(function (x) { line(fmtDate(x.entry.date) + ' · ' + (x.entry.work || x.entry.problems || ''), x.project, '', function () { goProject(x.projectId, 'diary'); }); });
    }
    inp.addEventListener('input', render);
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    inp.focus();
  }
  $('searchBtn').addEventListener('click', openSearch);
  $('topShare').addEventListener('click', function () { var p = currentProject(); if (p && window.__shareProject) window.__shareProject(p); });

  /* helpers handed to the schedule screens (schedule-ui.js) */
  function schedHelpers() {
    return {
      t: t, el: el, btn: btn, kv: kv, panel: panel, money: money, fmtDate: fmtDate, toast: toast, openForm: openForm, save: save,
      noCost: function (p) { return !seesCosts(p); },
      cal: cal, lang: function () { return state.settings.lang; }, saveWorkbook: saveWorkbook, safeName: safeName,
      rerender: function () {   // redraw, then put the page and the Gantt back where they were
        var y = window.pageYOffset, g = document.querySelector('.gantt'), gl = g ? g.scrollLeft : 0, gt = g ? g.scrollTop : 0;
        renderAll();
        function back() { window.scrollTo(0, y); var g2 = document.querySelector('.gantt'); if (g2) { g2.scrollLeft = gl; g2.scrollTop = gt; } }
        back(); requestAnimationFrame(back);
      },
      printDoc: printDoc,
      saveFile: function (n, m, c) { return saveFile(n, m, c); },
      pickText: function (cb) {
        var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
        inp.addEventListener('change', function () {
          var f = inp.files && inp.files[0]; if (!f) return;
          if (f.size > 300 * 1024) { cb('', f.size); return; }
          var r = new FileReader(); r.onload = function () { cb(String(r.result || ''), f.size); }; r.readAsText(f);
        });
        inp.click();
      },
      getPresets: function () { return state.settings.presets || []; },
      setPresets: function (v) { state.settings.presets = v; },
      getHiddenTypes: function () { return state.settings.hiddenTypes || []; },
      setHiddenTypes: function (v) { state.settings.hiddenTypes = v; },
      getHiddenPresets: function () { return state.settings.hiddenPresets || []; },
      setHiddenPresets: function (v) { state.settings.hiddenPresets = v; },
      getProdDefault: function () { return state.settings.prodDefault; },
      setProdDefault: function (v) { state.settings.prodDefault = v; },
      /* the progress window, straight from the schedule; false = this person may not enter progress */
      itemsGate: function (p) { return itemsGate(p); },
      openProgress: function (p) { if (!canWrite(p, 'g') || !p.boq.some(L.isItemRow)) return false; openProgress(p); return true; },
      canProgress: function (p) { return canWrite(p, 'g'); },
      goSection: function (sec) { ui.section = sec; renderProjects(); window.scrollTo(0, 0); },
      addProject: function (np) { state.projects.push(np); ui.projectId = np.id; ui.section = 'schedule'; showView('projects'); save(); renderAll(); window.scrollTo(0, 0); }
    };
  }

  /* the two parts of a project, each with its groups of pages. A page can stand in both: it is the same page with the same data. */
  var PARTS = {
    bid: [{ id: 'price', secs: ['boq', 'rates', 'bills'] }, { id: 'plan', secs: ['schedule', 'gantt', 'manpower', 'equipment', 'cashflow'] }, { id: 'offer', secs: ['method', 'docs', 'submit', 'result'] }],
    work: [{ id: 'money', secs: ['boq', 'progress', 'client', 'bills', 'budget', 'rates'] }, { id: 'site', secs: ['labour', 'diary'] }, { id: 'plan', secs: ['schedule', 'gantt', 'manpower', 'equipment', 'cashflow'] }]
  };
  function groupIn(part, sec) { return (PARTS[part] || []).filter(function (g) { return g.secs.indexOf(sec) >= 0; })[0]; }
  /* the part a page is shown in: the one the person is in, otherwise the one that fits the stage of the project */
  function partOf(sec) {
    if (sec === 'overview' || sec === 'design' || !sec) return 'overview';
    if (groupIn(ui.tab, sec)) return ui.tab;
    var p = currentProject(), first = p && L.dealStage(p) === 'contract' ? 'work' : 'bid';
    return groupIn(first, sec) ? first : first === 'bid' ? 'work' : 'bid';
  }
  /* Working opens with the contract. A project that has work in it already (made before the stages existed) keeps it open, so nothing is hidden. */
  function workShown(p) {
    return L.dealStage(p) === 'contract' || p.certs.length > 0 || p.workers.length > 0 || p.diary.length > 0 || p.attendance.length > 0 || p.bills.some(function (b) { return b.code !== 'bid'; }) ||
      p.boq.some(function (i) { return i.done > 0; }) || Object.keys(p.budgets || {}).some(function (k) { return p.budgets[k] > 0; }) || L.advanceCalc(p).received > 0;
  }
  /* the plan and the offer are made from the BoQ, so they open when it is locked. A project that already has work in it is not stopped. */
  function planShut(p, sec) { return ui.tab === 'bid' && L.dealStage(p) === 'boq' && !workShown(p) && (SCHED_SECTIONS.indexOf(sec) >= 0 || /^(method|docs|submit|result)$/.test(sec)); }
  function hasPlan(p) { return Object.keys((p.sched && p.sched.tasks) || {}).some(function (k) { return p.sched.tasks[k].dur > 0; }); }
  /* after the contract the bid is there to read: these pages are changed in Working */
  function bidClosed(p) { return ui.tab === 'bid' && L.dealStage(p) === 'contract' && (ui.section === 'boq' || ui.section === 'bills' || SCHED_SECTIONS.indexOf(ui.section) >= 0); }
  function goTo(part, sec) { ui.tab = part; ui.section = sec; ui.listOpen = ''; showView('projects'); renderProjects(); window.scrollTo(0, 0); }

  var swipeSecs = [];
  (function () {
    var x0 = 0, y0 = 0, t0 = 0, ok = false;
    document.addEventListener('touchstart', function (e) {
      var d = $('projDetail'); ok = false;
      if (!d || !d.contains(e.target) || e.touches.length !== 1 || document.querySelector('.overlay.open')) return;
      for (var n = e.target; n && n !== d; n = n.parentNode) { if (n.nodeType === 1 && (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX) || /INPUT|TEXTAREA|SELECT/.test(n.tagName))) return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); ok = true;
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!ok || !e.changedTouches.length) return; ok = false;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy) || Date.now() - t0 > 700) return;
      var i = swipeSecs.indexOf(ui.section), j = i + (dx < 0 ? 1 : -1);
      if (i < 0 || j < 0 || j >= swipeSecs.length) return;
      buzz(); ui.section = swipeSecs[j]; renderProjects(); window.scrollTo(0, 0);
    }, { passive: true });
  })();
  function renderProjectDetail(root) {
    var p = currentProject();
    root.textContent = '';
    syncTopH();
    var allow = L.roleSections(curRole(p), p.sync && p.sync.w);
    if (isDocOnly(p)) {
      ui.section = 'design';
      if (allow && allow.indexOf('design') < 0) { root.appendChild(el('p', 'empty', t('dz_no_access'))); swipeSecs = []; return; }
      allow = null;
    }
    if (allow && allow.indexOf(ui.section) < 0) ui.section = allow[0];
    ui.tab = partOf(ui.section);
    ui.lastSec = ui.lastSec || {}; ui.lastSec[ui.tab] = ui.section;
    if (ui.tab === 'work' && !workShown(p)) { swipeSecs = []; var cb = el('div', 'stack'); root.appendChild(cb); workClosed(cb, p); return; }
    function usable(secs) {
      return secs.filter(function (x) {
        if (allow && allow.indexOf(x) < 0) return false;
        /* in Working the rates are for supplementary items that are not signed yet; those of the contract are read in Bidding */
        return x !== 'rates' || ui.tab !== 'work' || L.ratesOpen(p) || L.suppBlocks(p).some(function (b) { return !b.lk; });
      });
    }
    var parts = PARTS[ui.tab] || null, grp = parts && groupIn(ui.tab, ui.section), gsecs = grp ? usable(grp.secs) : ['design'].filter(function (x) { return (!allow || allow.indexOf(x) >= 0) && (x !== 'design' || p.design); });
    if (ui.section === 'rates' && gsecs.indexOf('rates') < 0) ui.section = gsecs[0];
    /* who does not see costs does not open the sections that are only about money */
    if (!isDocOnly(p) && !seesCosts(p)) {
      var MONEY = { rates: 1, client: 1, budget: 1, cashflow: 1, submit: 1, result: 1 }, inner = usable; usable = function (secs) { return inner(secs).filter(function (s) { return !MONEY[s]; }); };
      gsecs = gsecs.filter(function (s) { return !MONEY[s]; });
      if (MONEY[ui.section]) ui.section = gsecs[0];
    }
    if (isDocOnly(p)) gsecs = ['design'];
    if (ui.section === 'design' && !p.design) ui.section = 'overview';
    if (parts && ui.tab === 'work' && !seesCosts(p)) parts = parts.slice(1).concat(parts[0]);   // site staff: Site first
    if (parts && !isDocOnly(p)) {
      var ts = topStrip(p); if (ts) root.appendChild(ts);
      var ps = el('div', 'seg partseg');
      parts.forEach(function (g) {
        var us = usable(g.secs); if (!us.length) return;
        ps.appendChild(btn((g.id !== 'price' && planShut(p, g.secs[0]) ? '🔒 ' : '') + t('pt_' + g.id), g === grp ? 'active' : '', function () { var k = ui.tab + '/' + g.id; ui.section = us.indexOf(ui.lastSec[k]) >= 0 ? ui.lastSec[k] : us[0]; renderProjects(); window.scrollTo(0, 0); }));
      });
      ui.lastSec[ui.tab + '/' + grp.id] = ui.section;
      root.appendChild(ps);
    }
    if (gsecs.length > 1 || parts) {
      var seg = el('div', 'seg subseg'), PG = { docs: 'pt_docs', submit: 'pt_submit', result: 'pt_result' };
      gsecs.forEach(function (sec) {
        var label = SCHED_SECTIONS.indexOf(sec) >= 0 ? t('sec_' + sec) : sec === 'progress' ? t('progress_short') : sec === 'method' ? t('ms_short') : sec === 'bills' && ui.tab === 'bid' ? t('pt_bidcost') : PG[sec] ? t(PG[sec]) : t(sec);
        seg.appendChild(btn(label, ui.section === sec ? 'active' : '', function () { ui.section = sec; renderProjects(); }));
      });
      var bar = el('div', 'subbar'), wrapS = el('div', 'subwrap'), fade = el('span', 'subfade'), addFn = addAction(p);
      fade.setAttribute('aria-hidden', 'true');
      wrapS.appendChild(seg); wrapS.appendChild(fade); bar.appendChild(wrapS);
      if (addFn && ui.section !== 'overview' && sectionWritable(p, ui.section) && !bidClosed(p) && !planShut(p, ui.section) && !(ui.section === 'boq' && ui.tab === 'bid' && !L.itemsOpen(p))) {
        var plus = el('button', 'subplus', '+'); plus.type = 'button'; plus.setAttribute('aria-label', t('add_entry'));
        plus.addEventListener('click', function () { buzz(); addFn(); });
        bar.appendChild(plus);
      }
      root.appendChild(bar);
      var act = seg.querySelector('.active'); if (act && act.scrollIntoView) { try { seg.scrollLeft = act.offsetLeft - 14; } catch (e) {} }
    }
    swipeSecs = gsecs;
    var body = el('div', 'stack');
    root.appendChild(body);
    if (planShut(p, ui.section)) {
      if (!(SCHED_SECTIONS.indexOf(ui.section) >= 0 && hasPlan(p))) {
        var pc = panel(null); pc.appendChild(el('h2', null, '🔒 ' + t('pl_closed'))); pc.appendChild(el('p', 'muted', t('pl_closed_x')));
        var pb = btn(t('nx_boq_go'), '', function () { goTo('bid', 'boq'); }); pb.setAttribute('data-ro', '1'); pc.appendChild(pb); body.appendChild(pc);
        var pnx = nextStepCard(p); if (pnx) body.appendChild(pnx); return;
      }
      body.appendChild(el('div', 'lockline', '🔒 ' + t('pl_read')));   // a plan made before stays to read
    }
    if (ui.section === 'schedule' && !bidClosed(p) && L.dealStage(p) !== 'lost') { var qc = qtyPanel(p); if (qc) body.appendChild(qc); }
    if (bidClosed(p)) {
      var cl = el('div', 'lockline'); cl.appendChild(el('span', null, t('pt_ro')));
      var cw = btn(t('pt_open_work'), '', function () { goTo('work', ui.section); }); cw.setAttribute('data-ro', '1'); cl.appendChild(cw); body.appendChild(cl);
    }
    if (SCHED_SECTIONS.indexOf(ui.section) >= 0) { window.CBSchedUI.render(ui.section, body, p, schedHelpers()); foldAllBar(body); return; }
    ({ overview: secOverview, boq: secBoq, budget: secBudget, bills: secBills, client: secClient, progress: secProgress, labour: secLabour, diary: secDiary, design: secDesign, rates: secRates, method: secMethod, docs: secDocs, submit: secSubmit, result: secResult })[ui.section](body, p);
    foldAllBar(body);
  }

  /* shared projects: block the edit actions of the section a role may not change; reading, printing and exporting stay */
  var SEC_AREAS = { overview: ['info'], design: ['info'], boq: ['b'], budget: ['info'], bills: ['l'], client: ['c', 'info'], progress: ['g'], labour: ['w', 'a'], diary: ['d'], books: ['info'], schedule: ['info'], gantt: ['info'], manpower: ['info'], equipment: ['info'], cashflow: ['info'] };
  function sectionWritable(p, sec) {
    var role = curRole(p);
    if (L.dealStage(p) === 'lost') return false;   // a lost bid is kept to read
    if (role === 'owner') return true;
    return (SEC_AREAS[sec] || ['info']).some(function (k) { return canWrite(p, k); });
  }
  document.addEventListener('click', function (ev) {
    var p = currentProject();
    var gone = p && L.dealStage(p) === 'lost', shut = p && !gone && (bidClosed(p) ? 'pt_ro' : planShut(p, ui.section) ? 'pl_read' : '');
    var pop = ev.target.closest && ev.target.closest('.projpop'); if (pop) shut = '';   // the pop-up has its own rule: the project details
    if (!p || (!p.sync && !gone && !shut) || !(pop || $('projDetail').contains(ev.target)) || (!shut && sectionWritable(p, pop ? 'overview' : ui.section))) return;
    var tg = ev.target.closest && ev.target.closest('button, .boqrow, .pay, input, select, textarea, label, [role=button]');
    if (!tg) return;
    var safe = ['print_statement', 'export_report', 'export_boq', 'export_boq_xlsx', 'print', 'export_cert_xlsx', 'stmt_print', 'stmt_csv', 'diary_report', 'supplier_stmt', 'worker_stmt'].map(function (k) { return t(k); });
    if (shut && (tg.hasAttribute('aria-expanded') || tg.closest('.blockrow, summary, .foldall'))) return;   // folding is reading
    if (tg.closest('.seg') || tg.classList.contains('backlink') || tg.closest('[data-ro]') || safe.indexOf((tg.textContent || '').trim()) >= 0) return;
    ev.stopPropagation(); ev.preventDefault();
    toast(shut ? t(shut) : gone ? t('bd_readonly') : t(p.sync.role === 'view' ? 'proj_view_only' : 'role_no_access'));
  }, true);

  /* panels that only summarise (not the lists you work in) can fold: fold = { key, sum (one line shown when folded), open (default open) }.
     Folded is the default; the choice is remembered per panel. */
  var foldState = {};
  try { foldState = JSON.parse(localStorage.getItem('cbs.fold.v1') || '{}') || {}; } catch (e) { foldState = {}; }
  function foldSave() { try { localStorage.setItem('cbs.fold.v1', JSON.stringify(foldState)); } catch (e) { /* not kept */ } }
  function panel(title, fold) {
    var p = el('div', 'panel');
    if (title && fold && fold.key) {
      var folded = foldState[fold.key] === undefined ? !fold.open : !!foldState[fold.key];
      p.classList.add('foldable'); p.setAttribute('data-fold', fold.key);
      if (folded) p.classList.add('folded');
      var h = el('h2', 'fh');
      h.setAttribute('data-ro', '1'); h.tabIndex = 0;
      h.appendChild(el('span', 'ftitle', title));
      if (fold.sum) h.appendChild(el('span', 'fsum', fold.sum));
      function toggle() { var f = p.classList.toggle('folded'); foldState[fold.key] = f; foldSave(); foldAllLabel(p.parentNode); }
      h.addEventListener('click', toggle);
      h.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      p.appendChild(h);
    } else if (title) p.appendChild(el('h2', null, title));
    return p;
  }
  /* one button per screen: fold or unfold every summary panel on it */
  function foldAllLabel(body) {
    var b = body && body.querySelector && body.querySelector(':scope > .foldall');
    if (!b) return;
    var anyOpen = body.querySelectorAll(':scope > .panel.foldable:not(.folded)').length > 0;
    b.textContent = (anyOpen ? '▴ ' + t('fold_all') : '▾ ' + t('unfold_all'));
  }
  function foldAllBar(body) {
    var ps = body.querySelectorAll(':scope > .panel.foldable');
    if (ps.length < 2) return;
    var b = el('button', 'foldall');
    b.type = 'button'; b.setAttribute('data-ro', '1');
    b.addEventListener('click', function () {
      var anyOpen = body.querySelectorAll(':scope > .panel.foldable:not(.folded)').length > 0;
      body.querySelectorAll(':scope > .panel.foldable').forEach(function (x) { x.classList.toggle('folded', anyOpen); foldState[x.getAttribute('data-fold')] = anyOpen; });
      foldSave(); foldAllLabel(body);
    });
    body.insertBefore(b, body.firstChild);
    foldAllLabel(body);
  }

  /* --- overview --- */
  /* what needs the manager's attention in one project: unpaid and due items, late tasks, budget overrun */
  function attentionPanel(p, s) {
    var rmap = remMap(), today0 = L.todayStr(), costs = seesCosts(p), rows = [];
    if (costs) rows = L.reminders(state, today0, 7).filter(function (r) { return r.projectId === p.id && !L.reminderHidden(rmap, L.reminderKey(r), today0); });
    var nOver = rows.filter(function (r) { return r.level === 'overdue'; }).length, nSoon = rows.filter(function (r) { return r.level === 'soon'; }).length;
    var late = 0;
    try { if (window.CBSched && p.sched && p.boq.length && (L.workOpen(p) || !p.deal)) late = window.CBSched.progress(p).lateCount || 0; } catch (e) { late = 0; }
    var over = costs && s.budgetTotal > 0 && s.costTotal > s.budgetTotal;
    var n = rows.length + (late ? 1 : 0) + (over ? 1 : 0);
    var parts = [];
    if (nOver) parts.push(t('na_overdue', { n: nOver }));
    if (nSoon) parts.push(t('na_soon', { n: nSoon }));
    if (late) parts.push(t('na_late', { n: late }));
    var pn = panel(t('na_title'), { key: 'ov_attn', open: n > 0, sum: n ? parts.join(' · ') || String(n) : '✔' });
    pn._n = n; pn._sum = parts.join(' · ') || String(n);
    if (!n) { pn.appendChild(el('p', 'muted small', t('na_clear'))); return pn; }
    if (over) pn.appendChild(el('div', 'warn', t('over_budget', { n: money(L.round2(s.costTotal - s.budgetTotal)) })));
    if (late) {
      var lr = el('button', 'remrow overdue'); lr.type = 'button';
      var tx = el('span', 'stext'); tx.appendChild(el('b', null, t('na_late', { n: late })));
      lr.appendChild(tx);
      lr.addEventListener('click', function () { ui.tab = ''; ui.lastSec = ui.lastSec || {}; ui.section = 'schedule'; ui.listOpen = ''; showView('projects'); renderProjects(); window.scrollTo(0, 0); });
      pn.appendChild(lr);
    }
    rows.slice(0, 6).forEach(function (r) {
      var row = el('button', 'remrow ' + r.level); row.type = 'button';
      var tx2 = el('span', 'stext');
      tx2.appendChild(el('b', null, r.kind === 'wages' ? t('fc_wages') : r.kind === 'advance' ? t('adv_title') : r.kind === 'retention' ? t('ret_title') : (r.kind === 'cert' ? t('unpaid_cert') + ': ' : '') + (r.who || '')));
      tx2.appendChild(el('small', 'muted', [r.desc, r.due ? t('due_label') + ' ' + fmtDate(r.due) : ''].filter(Boolean).join(' · ')));
      dueBadge(tx2, r);
      row.appendChild(tx2);
      row.appendChild(el('span', 'amt ' + (r.level === 'overdue' ? 'out' : ''), money(r.amount)));
      row.addEventListener('click', function () { reminderActions(r); });
      pn.appendChild(row);
    });
    return pn;
  }
  function keyFigures(p, s) {
    var g = el('div', 'kfs');
    function k(label, value, cls) { var c = el('div', 'kf' + (cls ? ' ' + cls : '')); c.appendChild(kfValue(value)); c.appendChild(el('div', 'kfl', label)); g.appendChild(c); }
    if ((L.dealStage(p) === 'boq' || L.dealStage(p) === 'bid' || L.dealStage(p) === 'lost') && !workShown(p)) {   // nothing is built or paid yet: the figures of the offer
      var bq = L.boqSummary(p), days = 0; try { days = hasPlan(p) ? window.CBSched.compute(p).workDays : 0; } catch (e) { days = 0; }
      if (seesCosts(p)) k(t('pp_offer'), money(p.deal && p.deal.sub ? p.deal.sub.sum : bq.total));
      k(t('boq_items_t'), String(bq.count)); k(t('pp_days'), days ? String(days) : '\u2013');
      if (seesCosts(p)) k(t('code_bid'), money(L.bidCosts(p)));
      return g;
    }
    var phys = seesCosts(p) ? s.physicalPct : L.boqSummary(p).pct;
    k(t('physical_pct'), pct(phys));
    if (seesCosts(p)) {
      k(t('certified'), money(s.certified));
      k(t('due_from_client'), money(s.clientOutstanding), s.clientOutstanding > 0 ? 'pos' : '');
      k(t('actual_cost'), money(s.costTotal) + (s.budgetTotal > 0 ? ' / ' + money(s.budgetTotal) : ''), s.budgetTotal > 0 && s.costTotal > s.budgetTotal ? 'neg' : '');
    }
    return g;
  }
  /* the one next thing to do in this project, as a card at the top of the overview */
  function nextStepCard(p) {
    if (!isDocOnly(p) && L.dealStage(p) === 'lost') return lostCard(p);
    if (isDocOnly(p) || !seesCosts(p) || !canWrite(p, 'info')) return null;
    function go(tab, sec, f) {
      return function () {
        if (f) { boqView.pid = p.id; boqView.q = ''; boqView.f = f; }
        ui.tab = tab; ui.section = sec; ui.lastSec = ui.lastSec || {}; ui.lastSec[tab] = sec; renderProjects(); window.scrollTo(0, 0);
      };
    }
    var items = p.boq.filter(function (i) { return L.isItemRow(i); }), step = null, bs = L.boqSummary(p);
    if (!items.length) step = { text: t('nx_boq'), btn: t('nx_boq_b'), run: function () { pickBoqFile(p); } };
    else {
      var noRate = items.filter(function (i) { return !(i.rate > 0) && !L.notUsed(i); }).length, planned = 0;
      try { planned = window.CBSched ? window.CBSched.compute(p).count : 1; } catch (e) { planned = 1; }
      var la = lockAction(p), st = L.dealStage(p), sd;
      if (L.dealAsk(p) && isOwner(p)) step = { text: t('nx_signed'), btn: t('lk_signed_yes'), run: function () { lockContract(p); }, btn2: t('lk_signed_no'), run2: function () { confirmBoq(p); } };
      else if (la && L.dealOpen(p)) step = { text: t('lkl_open') + '. ' + openText(p), btn: la.label, run: la.run };
      else if (isOwner(p) && suppExtras(p).length) step = { text: t('nx_move', { n: suppExtras(p).length }), btn: '⇄ ' + t('sp_move'), run: function () { moveExtras(p); } };
      else if (isOwner(p) && st === 'contract' && (sd = L.suppBlocks(p).filter(function (b) { return L.suppDraft(p, b) && suppItems(p, b).some(function (i) { return i.done > 0; }); })[0])) step = { text: t('lk_supp_first', { name: sd.name }), btn: '🔒 ' + t('sp_lock_btn'), run: function () { lockSupp(p, sd); } };
      else if (st === 'boq') step = la ? { text: t('nx_lock1'), btn: la.label, run: la.run } : null;
      else if (noRate && !(st === 'bid' && p.deal.sub)) step = { text: t('nx_rate', { n: noRate }), btn: t('nx_rate_b'), run: go('', 'boq', 'norate') };
      else if (!planned && !(st === 'bid' && p.deal.sub)) step = { text: t('nx_sched'), btn: t('nx_sched_b'), run: go('', 'schedule') };
      else if (st === 'bid') step = !la ? null : !p.deal.sub ? { text: t('nx_submit'), btn: la.label, run: la.run, btn2: t('bd_signed'), run2: function () { lockContract(p); } }
        : !p.deal.won ? { text: t('nx_result', { d: fmtDate(p.deal.sub.date) }) + ' ' + money(p.deal.sub.sum), btn: '🏆 ' + t('bd_won'), run: function () { bidWon(p); }, btn2: t('bd_lost'), run2: function () { bidLost(p); } }
        : { text: t(L.dealType(p) === 'bid' ? 'nx_won_rates' : 'nx_won'), btn: la.label, run: la.run };
      else if (!(bs.pct > 0)) step = { text: t('nx_prog'), btn: t('nx_prog_b'), run: go('', 'progress') };
      else if (L.proposeCertGross(p) > 0) step = { text: t('nx_cert', { v: money(L.proposeCertGross(p)) }), btn: t('nx_cert_b'), run: function () { ui.tab = ''; ui.section = 'client'; renderProjects(); editCert(p, null, { gross: L.proposeCertGross(p) }); } };
    }
    if (!step) return null;
    var c = el('div', 'nextcard');
    c.appendChild(el('div', 'nxh', '➜ ' + t('nx_title')));
    c.appendChild(el('div', 'nxt', step.text));
    var b = btn(step.btn, 'primary block', step.run); b.setAttribute('data-ro', '1'); c.appendChild(b);
    if (step.btn2) { var b2 = btn(step.btn2, 'block', step.run2); b2.setAttribute('data-ro', '1'); b2.style.marginTop = '8px'; c.appendChild(b2); }
    return c;
  }
  /* ---------- method statement: the numbers come from the schedule, the words are written here ---------- */
  var MS = window.CBMethod, DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  function msWrite(p) { return canWrite(p, 'info') && L.dealStage(p) !== 'lost'; }
  function msExport(p, word) {
    var pl = MS.plan(p), miss = MS.missing(p, pl);
    if (!pl.kinds.length) { toast(t('ms_no_plan')); return; }
    if (miss.length && !window.confirm(t('ms_ask_empty', { n: miss.length, x: miss.slice(0, 3).map(function (k) { return k.name; }).join(', ') + (miss.length > 3 ? ' \u2026' : '') }))) return;
    if (word) saveBinary('Method-Statement-' + safeName(p.name) + '-' + L.todayStr() + '.docx', DOCX_MIME, MS.docx(p)); else printDoc('Method Statement', MS.html(p));
  }
  function secMethod(body, p) {
    var pl = MS.plan(p), ed = msWrite(p), pn = panel(t('ms_title'));
    if (!pl.kinds.length) {
      pn.appendChild(el('p', 'muted', t('ms_no_plan'))); pn.appendChild(btn(t('nx_sched_b'), 'primary', function () { ui.section = 'schedule'; renderProjects(); })); body.appendChild(pn); return;
    }
    var use = MS.shown(p, pl), miss = MS.missing(p, pl);
    pn.appendChild(kv(t('ms_ready'), (use.length - miss.length) + ' / ' + use.length));
    pn.appendChild(budgetBar(use.length - miss.length, use.length || 1));
    pn.appendChild(el('p', 'muted small', t('ms_note')));
    if (pl.unplanned) pn.appendChild(el('div', 'warn', t('ms_unplanned', { n: pl.unplanned })));
    var r1 = el('div', 'btnrow'), w = btn('📄 Word', 'primary', function () { msExport(p, true); }), pr = btn('🖨 ' + t('print'), '', function () { msExport(p, false); });
    w.setAttribute('data-ro', '1'); pr.setAttribute('data-ro', '1'); r1.appendChild(w); r1.appendChild(pr);
    r1.appendChild(btn('📁 ' + t('bdoc_title'), '', function () { bidDocs(p); })); r1.lastChild.setAttribute('data-ro', '1'); pn.appendChild(r1);
    if (ed) {
      var r2 = el('div', 'btnrow');
      r2.appendChild(btn('✎ ' + t('ms_intro'), '', function () {
        openForm({ title: t('ms_intro'), fields: [{ type: 'note', text: t('ms_intro_note') }, { key: 'intro', label: t('ms_text'), type: 'area', rows: 8, max: 1500, value: (p.bid && p.bid.ms && p.bid.ms.intro) || '' }],
          onSubmit: function (v) { MS.bidOf(p).ms.intro = v.intro; save(); renderAll(); return null; } });
      }));
      r2.appendChild(btn('✨ ' + t('ms_suggest_all'), '', function () {
        if (!window.confirm(t('ms_suggest_ask'))) return;
        var n = MS.fill(p, pl, MS.BY); save(); renderAll(); toast(t('ms_filled', { n: n }));
      }));
      r2.appendChild(btn('📋 ' + t('ms_tpl'), '', function () { msTemplates(p, pl); })); pn.appendChild(r2);
    }
    body.appendChild(pn);
    var list = panel(null);
    pl.kinds.forEach(function (k, i) {
      var x = MS.textOf(p, k.id), n = MS.filled(p, k.id), r = el('div', 'msrow' + (x.off ? ' off' : '')), hd = el('div', 'mshead');
      hd.appendChild(el('div', 'title', (i + 1) + '. ' + k.name));
      hd.appendChild(el('span', 'statuschip ' + (x.off ? 'st-draft' : n === 3 ? 'st-paid' : 'st-submitted'), x.off ? t('ms_off') : n === 3 ? '✓ ' + t('ms_done') : t('ms_empty', { n: 3 - n }))); r.appendChild(hd);
      function ln(ic, v) { if (v) r.appendChild(el('div', 'detail', ic + ' ' + v)); }
      ln('👷', k.crew.map(function (c) { return c.n + ' ' + c.name; }).join(', ')); ln('🚜', k.equip.map(function (c) { return c.n + ' ' + c.name; }).join(', '));
      ln('📈', k.output.map(function (o) { return o.perDay.toLocaleString() + ' ' + o.unit; }).join(', ') + (k.output.length ? ' ' + t('ms_perday') : ''));
      ln('📅', t('ms_span', { n: k.days, a: k.from, b: k.to }) + ' · ' + t('boq_items_n', { n: k.items.length }));
      if (ed) { r.tabIndex = 0; r.setAttribute('role', 'button'); r.onclick = function () { msEdit(p, k); }; r.onkeydown = function (e) { if (e.key === 'Enter') msEdit(p, k); }; }
      list.appendChild(r);
    });
    body.appendChild(list);
  }
  function msEdit(p, k) {
    var x = MS.textOf(p, k.id), sg = MS.BY[k.id];
    openForm({
      title: k.name, focus: false,
      fields: [{ type: 'note', text: t('ms_lines') }].concat(MS.FIELDS.map(function (f) { return { key: f, label: t('ms_' + f), type: 'area', rows: 5, max: 1500, value: x[f] || '' }; }),
        sg.steps ? [{ type: 'action', label: '✨ ' + t('ms_suggest'), run: function (get, set) { var n = 0; MS.FIELDS.forEach(function (f) { if (!get(f).trim()) { set(f, sg[f]); n++; } }); toast(n ? t('ms_check') : t('ms_full')); } }] : [],
        [{ key: 'off', label: t('ms_in_doc'), type: 'select', value: x.off ? '1' : '0', options: [{ value: '0', label: t('ms_yes') }, { value: '1', label: t('ms_no') }] }]),
      onSubmit: function (v) {
        var o = {}; MS.FIELDS.forEach(function (f) { if (v[f]) o[f] = v[f]; }); if (v.off === '1') o.off = 1;
        MS.bidOf(p).ms.kinds[k.id] = o; save(); renderAll(); return null;
      }
    });
  }
  function msTemplates(p, pl) {
    var list = state.settings.methodTpls || (state.settings.methodTpls = []), ms = (p.bid && p.bid.ms) || {}, any = ms.intro || Object.keys(ms.kinds || {}).length;
    actionSheet(t('ms_tpl'), list.map(function (x) {
      return { label: '📋 ' + x.name, run: function () {
        function put(all) {
          var b = MS.bidOf(p); if (all) { rpTake(p, t('ms_tpl'), 'auto'); b.ms.kinds = {}; b.ms.intro = ''; }
          var n = MS.fill(p, pl, x.kinds); if (!b.ms.intro && x.intro) { b.ms.intro = x.intro; n++; } save(); renderAll(); toast(t('ms_filled', { n: n }));
        }
        actionSheet(x.name, [{ label: t('ms_tpl_fill'), run: function () { put(false); } }, any ? { label: t('ms_tpl_all'), run: function () { if (window.confirm(t('ms_tpl_all_ask'))) put(true); } } : null,
          { label: t('delete'), danger: true, run: function () { if (!window.confirm(t('cf_delete_row', { name: x.name }))) return; state.settings.methodTpls = list.filter(function (y) { return y !== x; }); save(); } }].filter(Boolean));
      } };
    }).concat(any ? [{ label: '💾 ' + t('ms_tpl_save'), run: function () {
      openForm({ title: t('ms_tpl_save'), fields: [{ key: 'name', label: t('sp_name'), type: 'text', value: '', max: 60, required: true }, { type: 'note', text: t('ms_tpl_note') }],
        onSubmit: function (v) {
          var same = list.filter(function (y) { return y.name.toLowerCase() === v.name.toLowerCase(); })[0]; if (same && !window.confirm(t('ms_tpl_same'))) return '\u00a0';
          var nt = L.sanitizeMethodTpl({ name: v.name, intro: ms.intro, kinds: clone(ms.kinds || {}) }); if (!same && list.length >= 20) return t('ms_tpl_max');
          state.settings.methodTpls = [nt].concat(list.filter(function (y) { return y !== same; })); save(); toast(t('ms_tpl_saved')); return null;
        } });
    } }] : []));
    if (!list.length && !any) toast(t('ms_tpl_none'));
  }

  /* ---------- the bid documents in one place: what the app makes, and the company papers ---------- */
  function docsOf(p) {
    if (p.bid && p.bid.docs) return p.bid.docs;
    var from = state.settings.bidDocs || [];
    return from.length ? from.map(function (d) { var o = clone(d); o.id = L.newId(); delete o.ok; return o; }) : MS.DOCS.map(function (k) { return { id: L.newId(), name: t('bdoc_' + k) }; });
  }
  function bidParts(p) {
    var items = p.boq.filter(L.isItemRow), pl = MS.plan(p), miss = MS.missing(p, pl), ck = L.boqCheck(p, { rates: true }), costs = seesCosts(p), an = (p.analyses || []).filter(function (a) { return items.some(function (i) { return i.id === a.itemId; }); }).length, out = [];
    function go(tab, sec) { return function () { ui.tab = tab; ui.section = sec; renderAll(); window.scrollTo(0, 0); }; }
    var bad = ck.noQty.length + ck.noUnit.length + ck.noRate.length;
    if (costs) out.push({ k: 'boq', ok: items.length > 0 && !bad, line: !items.length ? t('bdoc_none') : bad ? t('bdoc_boq_bad', { n: bad }) : money(L.boqSummary(p).total), open: go('', 'boq'), file: items.length ? function () { saveWorkbook('BoQ-' + safeName(p.name), window.CBExcel.boqWorkbook(p)); } : null });
    out.push({ k: 'sched', ok: pl.kinds.length > 0 && !pl.unplanned, line: !pl.kinds.length ? t('bdoc_none') : pl.unplanned ? t('ms_unplanned', { n: pl.unplanned }) : t('bdoc_days', { n: pl.workDays }), open: go('', 'schedule') });
    out.push({ k: 'method', ok: pl.kinds.length > 0 && !miss.length, line: !pl.kinds.length ? t('bdoc_none') : miss.length ? t('bdoc_ms_bad', { n: miss.length }) : t('ms_done'), open: go('', 'method'), file: pl.kinds.length ? function () { msExport(p, true); } : null });
    if (costs && (L.dealType(p) === 'bid' || an)) out.push({ k: 'rates', ok: an > 0 && an >= items.length, line: an + ' / ' + items.length, open: go('', p.design ? 'boq' : 'rates') });
    return out;
  }
  function bidCount(p) { var a = bidParts(p), d = docsOf(p), td = L.todayStr(); return { n: a.length + d.length, ok: a.filter(function (x) { return x.ok; }).length + d.filter(function (x) { return /ok|soon/.test(MS.docState(x, td)); }).length, bad: d.filter(function (x) { return MS.docState(x, td) === 'expired'; }).length }; }
  function bidDocs() { goTo('bid', 'docs'); }
  function secDocs(body, p) {
    var m = el('div', 'panel biddocs'), ed = msWrite(p), docs = docsOf(p), td = L.todayStr();
    function keep() { MS.bidOf(p).docs = docs; state.settings.bidDocs = docs.map(function (d) { var o = clone(d); delete o.ok; return o; }); save(); draw(); }
    function editDoc(d) {
      openForm({ title: d ? d.name : t('bdoc_add'), focus: !d,
        fields: [{ key: 'name', label: t('sp_name'), type: 'text', value: d ? d.name : '', max: 80, required: true }, { key: 'no', label: t('bdoc_no'), type: 'text', value: d && d.no || '', max: 60 }, { key: 'exp', label: t('bdoc_exp'), type: 'date', value: d && d.exp || '' }],
        onSubmit: function (v) { if (!d) { d = { id: L.newId() }; docs.push(d); } d.name = v.name; d.no = v.no; d.exp = L.isDate(v.exp) ? v.exp : ''; keep(); return null; },
        onDelete: d ? function () { if (!window.confirm(t('cf_delete_row', { name: d.name }))) return false; docs.splice(docs.indexOf(d), 1); keep(); return true; } : null });
    }
    function draw() {
      var c, parts = bidParts(p); m.textContent = ''; if (p.bid && p.bid.docs) docs = p.bid.docs;
      c = parts.filter(function (x) { return x.ok; }).length + docs.filter(function (x) { return /ok|soon/.test(MS.docState(x, td)); }).length;
      m.appendChild(el('h2', null, '📁 ' + t('bdoc_title'))); m.appendChild(kv(t('bdoc_ready'), c + ' / ' + (parts.length + docs.length))); m.appendChild(budgetBar(c, parts.length + docs.length || 1));
      var box = el('div', 'importlist');
      box.appendChild(el('div', 'progHead', t('bdoc_app')));
      parts.forEach(function (x) {
        var r = el('div', 'bdrow'), tx = el('div', 'meta'); r.appendChild(el('span', 'bdok' + (x.ok ? ' yes' : ''), x.ok ? '✓' : '○'));
        tx.appendChild(el('b', null, t('bdoc_p_' + x.k))); tx.appendChild(el('small', x.ok ? 'muted' : 'neg', x.line)); r.appendChild(tx);
        var br = el('div', 'bdbtn'); br.appendChild(btn(t('bdoc_open'), '', function () { x.open(); })); if (x.file) br.appendChild(btn('⬇', '', x.file)); if (x.file) br.lastChild.setAttribute('aria-label', t('bdoc_save') + ' ' + t('bdoc_p_' + x.k)); r.appendChild(br); box.appendChild(r);
      });
      box.appendChild(el('div', 'progHead', t('bdoc_company')));
      docs.forEach(function (d) {
        var st = MS.docState(d, td), r = el('label', 'bdrow'), cb = el('input'), tx = el('div', 'meta'); cb.type = 'checkbox'; cb.checked = !!d.ok; cb.disabled = !ed; cb.setAttribute('aria-label', d.name);
        cb.addEventListener('change', function () { if (cb.checked) d.ok = 1; else delete d.ok; keep(); }); r.appendChild(cb);
        tx.appendChild(el('b', null, d.name)); var ln = [d.no, d.exp ? t(st === 'expired' ? 'bdoc_expired' : 'bdoc_until', { d: fmtDate(d.exp) }) : ''].filter(Boolean).join(' · ');
        if (ln) tx.appendChild(el('small', st === 'expired' || st === 'soon' ? 'neg' : 'muted', ln)); r.appendChild(tx);
        if (ed) { var bb = el('div', 'bdbtn'), eb = btn('✎', '', function (e) { if (e) e.preventDefault(); editDoc(d); }); eb.setAttribute('aria-label', t('edit') + ' ' + d.name); bb.appendChild(eb); r.appendChild(bb); }
        box.appendChild(r);
      });
      m.appendChild(box); m.appendChild(el('p', 'muted small', t('bdoc_note')));
      if (ed) m.appendChild(btn('＋ ' + t('bdoc_add'), 'block', function () { editDoc(null); }));
      m.appendChild(btn('🖨 ' + t('bdoc_print'), 'block', function () { printBidList(p, parts, docs, td); }));
      [].forEach.call(m.querySelectorAll('.bdrow button, .bdrow input'), function (x) { x.setAttribute('data-ro', '1'); }); m.lastChild.setAttribute('data-ro', '1');
    }
    draw(); body.appendChild(m);
  }
  /* the offer: what goes in, when it went in */
  function secSubmit(body, p) {
    var st = L.dealStage(p), sub = p.deal && p.deal.sub, pn = panel(t('pt_submit')), c = bidCount(p);
    if (sub) { pn.appendChild(kv(t('bd_date'), fmtDate(sub.date))); pn.appendChild(kv(t('bd_ours'), money(sub.sum), 'total')); if (st === 'bid') pn.appendChild(el('p', 'note', t('bd_submitted'))); }
    else if (st === 'contract') pn.appendChild(el('p', 'muted', t('pt_no_bid')));
    else { pn.appendChild(kv(t('boq_total'), money(L.boqSummary(p).total))); pn.appendChild(kv(t('bdoc_title'), t('bdoc_n', { a: c.ok, b: c.n }))); }
    body.appendChild(pn);
    if (st === 'contract') return;
    if (st === 'bid' && !sub && isOwner(p)) { var b = btn(t('bd_submit'), 'primary block', function () { submitBid(p); }); body.appendChild(b); }
    else { var n = nextStepCard(p); if (n) body.appendChild(n); }
  }
  function secResult(body, p) {
    var st = L.dealStage(p), sub = p.deal && p.deal.sub, pn = panel(t('pt_result'));
    if (st === 'contract') { if (sub) pn.appendChild(kv(t('bd_ours'), money(sub.sum))); pn.appendChild(kv(t('contract_sum'), money(p.contractSum), 'total')); pn.appendChild(el('p', 'note', '🏆 ' + t('pt_signed'))); body.appendChild(pn); return; }
    if (st === 'lost') { body.appendChild(lostCard(p)); return; }
    if (!sub) { pn.appendChild(el('p', 'muted', t('pt_first'))); pn.appendChild(btn(t('pt_submit'), 'primary', function () { goTo('bid', 'submit'); })); body.appendChild(pn); return; }
    var n = nextStepCard(p); if (n) body.appendChild(n); else { pn.appendChild(kv(t('bd_ours'), money(sub.sum))); body.appendChild(pn); }
  }
  function workClosed(body, p) {
    var pn = panel(null); pn.appendChild(el('h2', null, '🔒 ' + t('pt_closed'))); pn.appendChild(el('p', 'muted', t('pt_closed_x')));
    var b = btn(t('pt_go_bid'), '', function () { goTo('bid', ui.lastSec && ui.lastSec.bid || 'boq'); }); b.setAttribute('data-ro', '1'); pn.appendChild(b); body.appendChild(pn);
    var n = nextStepCard(p); if (n) body.appendChild(n);
  }
  /* quantities that changed after the durations were made */
  function qtyPanel(p) {
    var l = L.qtyChecks(p); if (!l.length) return null;
    var pn = panel(null), ed = canWrite(p, 'info'); pn.classList.add('qtychk');
    pn.appendChild(el('h3', null, '⚠ ' + t('qc_title', { n: l.length }))); pn.appendChild(el('p', 'muted small', t('qc_note')));
    function done(use, id) { L.settleQty(p, use, id); save(); renderAll(); }
    l.forEach(function (x) {
      var r = el('div', 'qcrow'), tx = el('div', 'meta'); tx.appendChild(el('b', null, (x.it.no ? x.it.no + ' ' : '') + x.it.desc));
      tx.appendChild(el('small', 'muted', x.was + ' → ' + x.it.qty + ' ' + x.it.unit + ' · ' + t('qc_days', { a: x.dur, b: x.to }))); r.appendChild(tx);
      if (ed) { var g = el('div', 'bdbtn'); g.appendChild(btn(t('qc_use', { n: x.to }), 'primary', function () { done(true, x.it.id); })); g.appendChild(btn(t('qc_keep', { n: x.dur }), '', function () { done(false, x.it.id); })); r.appendChild(g); }
      pn.appendChild(r);
    });
    if (ed && l.length > 1) pn.appendChild(btn(t('qc_all'), 'primary block', function () { rpTake(p, t('qc_all'), 'auto'); done(true); }));
    return pn;
  }
  /* the steps of the bid, done or not */
  function bidSteps(p) {
    var st = L.dealStage(p), costs = seesCosts(p); if (st !== 'boq' && st !== 'bid') return null;
      var pl = 0, miss = 1, bc = bidCount(p), items = p.boq.filter(L.isItemRow), k = el('div', 'ptsteps'); try { var mp = MS.plan(p); pl = mp.kinds.length && !mp.unplanned; miss = !mp.kinds.length || MS.missing(p, mp).length; } catch (e) { pl = 0; }
      [['boq', t('boq'), st === 'bid'], costs ? ['rates', t('rates'), items.length && items.every(function (i) { return i.rate > 0; })] : null, ['schedule', t('sec_schedule'), pl], ['method', t('ms_short'), !miss], ['docs', t('pt_docs'), bc.ok === bc.n],
        costs ? ['submit', t('pt_submit'), p.deal && p.deal.sub] : null, costs ? ['result', t('pt_result'), p.deal && p.deal.won] : null].filter(Boolean).forEach(function (x) {
        var b = btn((x[2] ? '✓ ' : st === 'boq' && !/boq|rates/.test(x[0]) && !workShown(p) ? '🔒 ' : '○ ') + x[1], (x[2] ? 'ok' : '') + (!listMode() && ui.section === x[0] ? ' here' : ''), function () { goTo('bid', x[0]); }); b.setAttribute('data-ro', '1'); k.appendChild(b);
      });
      return k;
  }
  /* one line each at the top of Bidding and Working: the steps, what to do next, what needs attention. Tap to open. */
  function topStrip(p) {
    if (ui.tab === 'bid' && L.dealStage(p) === 'contract') return null;   // a finished bid is there to read; the work is in Working
    var d = el('div', 'topstrip'), sec = ui.section;
    if (ui.tab === 'bid') { var k = bidSteps(p); if (k) { k.classList.add('one'); d.appendChild(k); } }
    function line(ic, text, node, cls) {
      var x = document.createElement('details'), m = document.createElement('summary'); x.className = 'stline ' + (cls || ''); m.setAttribute('data-ro', '1');
      m.appendChild(el('b', null, ic)); m.appendChild(el('span', null, text)); x.appendChild(m); x.appendChild(node); d.appendChild(x);
    }
    if (L.dealStage(p) !== 'lost' && !/^(submit|result)$/.test(sec) && !(planShut(p, sec) && !hasPlan(p))) { var n = nextStepCard(p); if (n) line('➜', n.querySelector('.nxt').textContent, n); }
    var a = attentionPanel(p, L.projectSummary(state, p.id)); if (a._n) { a.classList.remove('folded'); line('⚠', t('na_title') + ' · ' + a._sum, a, 'warnline'); }
    return d.childNodes.length ? d : null;
  }
  /* the information of a project in a pop-up, from the list or from its name at the top */
  var popFor = null;
  function closePop() { if (popFor && popFor.ov.parentNode) popFor.ov.parentNode.removeChild(popFor.ov); popFor = null; }
  function infoPop(p) {
    if (!p || isDocOnly(p)) return; closePop();
    var inside = ui.projectId === p.id && !listMode();
    if (!inside) { ui.projectId = p.id; ui.listOpen = p.id; }   // the list stays behind it
    var ov = el('div', 'overlay open projpop'), m = el('div', 'modal'); ov.setAttribute('data-noguard', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', p.name);
    ov.appendChild(m); ov.addEventListener('click', function (e) { if (e.target === ov) closePop(); });
    document.body.insertBefore(ov, $('formModal'));   // forms and menus open in front of it
    popFor = { ov: ov, m: m, id: p.id, inside: inside, key: screenKey() }; drawPop();
  }
  function drawPop() {
    var p = state.projects.filter(function (x) { return x.id === popFor.id; })[0], m = popFor.m; if (!p) { closePop(); return; }
    var y = m.scrollTop; m.textContent = '';
    var hd = el('div', 'pophd'), tx = el('div', 'meta'); tx.appendChild(el('h2', null, p.name)); tx.appendChild(stageBadges(p)); hd.appendChild(tx);
    var x = btn('✕', 'popx', closePop); x.setAttribute('data-ro', '1'); x.setAttribute('aria-label', t('close')); hd.appendChild(x); m.appendChild(hd);
    var row = el('div', 'btnrow'); if (popFor.inside) row.appendChild(btn('⇄ ' + t('pp_other'), '', function () { closePop(); selectTab('overview'); }));
    if (p.design) row.appendChild(btn('📐 ' + t('dz_title'), '', function () { ui.projectId = p.id; ui.listOpen = ''; ui.section = 'design'; renderProjects(); window.scrollTo(0, 0); }));
    [].forEach.call(row.children, function (b) { b.setAttribute('data-ro', '1'); }); if (row.children.length) m.appendChild(row);
    var body = el('div', 'stack'); m.appendChild(body); secOverview(body, p); foldAllBar(body); m.scrollTop = y;
  }
  /* drawn again after a change; gone when something in it opened another page */
  function refreshPop() { if (!popFor) return; if (popFor.key !== screenKey()) closePop(); else drawPop(); }
  /* the two parts on the first page of the project */
  function partsCard(p) {
    var st = L.dealStage(p), w = st === 'contract', done = p.status === 'completed', c = el('div', 'parts'), costs = seesCosts(p);
    function row(part, ic, name, note, cls) {
      var r = btn('', 'ptrow ' + cls, function () { goTo(part, (ui.lastSec && ui.lastSec[part]) || tabFirst(part, p)); }); r.setAttribute('data-ro', '1');
      r.appendChild(el('i', null, ic)); var x = el('span'); x.appendChild(el('b', null, name)); x.appendChild(el('small', null, note)); r.appendChild(x); c.appendChild(r);
    }
    row('bid', w ? '✓' : st === 'lost' ? '✕' : '1', t('stg_bid'), t(w ? 'pt_done' : st === 'lost' ? 'stg_lost' : 'pt_now'), w ? 'ok' : st === 'lost' ? 'bad' : 'now');
    var k = bidSteps(p); if (k) c.appendChild(k);
    if (st !== 'lost') row('work', done ? '✓' : w ? '2' : workShown(p) ? '2' : '🔒', t('pt_work'), t(done ? 'stg_completed' : w ? 'pt_now' : 'pt_after'), done ? 'ok' : w ? 'now' : '');
    return c;
  }
  /* the list that goes in front of the bid: only what is ready, in English like the other documents */
  function printBidList(p, parts, docs, td) {
    var N = { boq: 'Priced Bill of Quantities', sched: 'Work Schedule, Manpower and Equipment Schedule', method: 'Method Statement', rates: 'Rate Analysis' }, rows = [];
    parts.forEach(function (x) { if (x.ok) rows.push([N[x.k], '', '']); }); docs.forEach(function (d) { if (/ok|soon/.test(MS.docState(d, td))) rows.push([d.name, d.no || '', d.exp || '']); });
    if (!rows.length) { toast(t('bdoc_empty')); return; }
    printDoc('List of Bid Documents', window.CBPrint.tableHtml({ title: 'List of Bid Documents', lang: 'en', meta: [['Project', p.name], ['Client', p.client], ['Location', p.location], ['Contractor', p.contractor]].filter(function (x) { return x[1]; }),
      blocks: [{ head: [{ h: 'No' }, { h: 'Document' }, { h: 'Number' }, { h: 'Valid until' }], rows: rows.map(function (r, i) { return [String(i + 1)].concat(r); }) }], note: '', sign: true }));
  }
  function bidDocsCard(p) {
    var st = L.dealStage(p); if (isDocOnly(p) || (st !== 'boq' && st !== 'bid') || !p.boq.length || L.dealAsk(p)) return null;
    var c = bidCount(p), b = btn('', 'block bdcard', function () { bidDocs(p); }); b.setAttribute('data-ro', '1');
    b.appendChild(el('span', null, '📁 ' + t('bdoc_title'))); b.appendChild(el('small', c.bad ? 'neg' : 'muted', c.bad ? t('bdoc_bad', { n: c.bad }) : t('bdoc_n', { a: c.ok, b: c.n }))); return b;
  }
  function secOverview(body, p) {
    var s = L.projectSummary(state, p.id);
    if (canEdit(p) && (curRole(p) === 'owner' || curRole(p) === 'edit')) body.appendChild(moreBar(p));
    if (!isDocOnly(p)) body.appendChild(partsCard(p));
    var nxc = nextStepCard(p); if (nxc) body.appendChild(nxc);
    var bdc = bidDocsCard(p); if (bdc) body.appendChild(bdc);
    body.appendChild(keyFigures(p, s));
    body.appendChild(attentionPanel(p, s));
    if (!seesCosts(p)) {   // no money on the overview of a person who does not see costs
      var c0 = panel(t('client_section'), { key: 'ov_client', sum: '' });
      if (p.client) c0.appendChild(kv(t('client_name'), p.client));
      if (p.location) c0.appendChild(kv(t('location'), p.location));
      if (secretBid(p)) c0.appendChild(el('p', 'note', '🔒 ' + t('bd_secret')));
      body.appendChild(c0); return;
    }
    var c = panel(t('client_section'), { key: 'ov_client', sum: money(s.contractSum) });
    if (p.client) c.appendChild(kv(t('client_name'), p.client));
    if (p.location) c.appendChild(kv(t('location'), p.location));
    if (p.startDate || p.endDate) c.appendChild(kv(t('start_date') + ' – ' + t('end_date'), (p.startDate ? fmtDate(p.startDate) : '…') + ' → ' + (p.endDate ? fmtDate(p.endDate) : '…')));
    c.appendChild(kv(t('contract_sum'), money(s.contractSum)));
    if (p.vat > 0 && s.contractSum > 0) {
      c.appendChild(kv('+ ' + t('vat_amt') + ' (' + pct(p.vat) + ')', money(L.round2(L.contractWithVat(p) - s.contractSum))));
      c.appendChild(kv(t('contract_incl_vat'), money(L.contractWithVat(p)), 'total'));
      c.appendChild(kv(t('advance_paid') + ' (' + pct(p.advancePct) + ')', money(p.advance)));
    }
    if (s.supplementary > 0) { c.appendChild(kv(t('supplementary_total'), money(s.supplementary))); c.appendChild(kv(t('sp_revised'), money(revisedSum(p)))); }
    if (L.suppDays(p) && p.endDate) c.appendChild(kv(t('sp_new_end'), fmtDate(L.revisedEnd(p))));
    c.appendChild(kv(t('certified'), money(s.certified) + ' (' + pct(s.pctComplete) + ' ' + t('pct_complete') + ')'));
    if (s.boqTotal > 0) c.appendChild(kv(t('physical_pct'), pct(s.physicalPct)));
    c.appendChild(kv(t('received'), money(s.received)));
    c.appendChild(kv(t('due_from_client'), money(s.clientOutstanding), s.clientOutstanding > 0 ? 'pos' : ''));
    c.appendChild(kv(t('retention_held'), money(s.retentionHeld)));
    c.appendChild(kv(t('advance_balance'), money(s.advanceBalance)));
    body.appendChild(c);

    var k = panel(t('cost_section'), { key: 'ov_cost', sum: money(s.costTotal) + (s.budgetTotal > 0 ? ' / ' + money(s.budgetTotal) : '') });
    if (s.budgetTotal > 0) {
      k.appendChild(kv(t('budget_total'), money(s.budgetTotal)));
      k.appendChild(kv(t('actual_cost'), money(s.costTotal)));
      k.appendChild(kv(t('remaining'), money(s.budgetRemaining), s.budgetRemaining < 0 ? 'neg' : 'pos'));
      k.appendChild(budgetBar(s.costTotal, s.budgetTotal));
    } else {
      k.appendChild(kv(t('actual_cost'), money(s.costTotal)));
    }
    k.appendChild(kv(t('owed'), money(s.owed), s.owed > 0 ? 'neg' : ''));
    k.appendChild(kv(t('margin'), money(s.margin), s.margin < 0 ? 'neg' : 'pos'));
    k.appendChild(el('p', 'note', t('cost_note')));
    body.appendChild(k);

    var pf = L.profitOutlook(state, p.id), pp = panel(t('profit_title'), { key: 'ov_profit', sum: pf.cost > 0 ? money(pf.profitNow) : t('pf_add_costs') });
    pp.appendChild(kv(t('pf_certified'), money(pf.certified)));
    pp.appendChild(kv(t('pf_cost'), money(pf.cost)));
    pp.appendChild(kv(t('pf_profit_now'), pf.cost > 0 ? money(pf.profitNow) + (pf.certified > 0 ? ' (' + pf.marginNow + '%)' : '') : t('pf_add_costs'), pf.cost > 0 ? (pf.profitNow < 0 ? 'neg' : 'pos') : 'muted'));
    pp.appendChild(kv(t('pf_progress'), pf.physicalPct + '% ' + t('pf_work') + ' · ' + pf.spentPct + '% ' + t('pf_spent')));
    if (pf.forecastProfit !== null) {
      pp.appendChild(kv(t('pf_forecast_cost'), money(pf.forecastCost)));
      pp.appendChild(kv(t('pf_forecast_profit'), money(pf.forecastProfit) + ' (' + pf.forecastMargin + '%)', pf.forecastProfit < 0 ? 'neg' : 'pos'));
    }
    if (pf.budgetProfit !== null) pp.appendChild(kv(t('pf_budget_profit'), money(pf.budgetProfit), pf.budgetProfit < 0 ? 'neg' : 'pos'));
    if (pf.warn) pp.appendChild(el('div', 'warn', t('pf_warn_' + pf.warn)));
    if (pf.shares.length) {
      pp.appendChild(el('h3', null, t('pf_where')));
      pf.shares.forEach(function (x) {
        pp.appendChild(kv(codeLabel(x.code) + ' (' + x.pct + '%)', money(x.amount) + (x.over ? ' ⚠' : ''), x.over ? 'neg' : ''));
      });
    }
    var cs = L.costBySection(state, p.id);
    if (cs && cs.sections.length) {
      pp.appendChild(el('h3', null, t('pf_sections')));
      cs.sections.forEach(function (s) {
        pp.appendChild(kv(s.label.slice(0, 40) + (s.budget > 0 ? ' (' + s.pct + '%)' : ''), money(s.cost) + (s.budget > 0 ? ' / ' + money(s.budget) : '') + (s.over ? ' ⚠' : ''), s.over ? 'neg' : ''));
      });
      if (cs.untagged > 0) pp.appendChild(kv(t('pf_untagged'), money(cs.untagged)));
    }
    pp.appendChild(el('p', 'note', t('pf_note')));
    body.appendChild(pp);

    var ph = panel(t('site_photos'));
    var holder = el('div');
    photoWidget(holder, newPhotoState(p.photos), function (ids) { p.photos = L.photoIds(ids); save(); }, false);
    ph.appendChild(holder);
    body.appendChild(ph);

    var row = el('div', 'btnrow');
    row.appendChild(btn(t('print_statement'), '', function () { printStatement(p); }));
    row.appendChild(btn(t('edit_project'), 'keep', function () { editProject(p); }));
    if (p.boq.some(function (i) { return i.unit; })) row.appendChild(btn('📋 ' + t('tpl_save'), '', function () { saveAsTemplate(p); }));
    row.appendChild(btn(t('export_report'), '', function () {
      saveFile('cashbook-project-' + safeName(p.name) + '-' + L.todayStr() + '.csv', 'text/csv', L.projectReportCsv(state, p.id));
    }));
    foldRow(row); body.appendChild(row);
    if (window.__projectPendPanel) { var pendP = window.__projectPendPanel(p); if (pendP) body.appendChild(pendP); }
    if (window.__projectSharePanel) body.appendChild(window.__projectSharePanel(p));
    body.appendChild(btn(t('delete'), 'danger block', function () { deleteProject(p); }));
    if (!p.design && canDesign(p)) body.appendChild(designStartCard(p));
  }

  /* delete a project (to the trash, with undo). note = extra text for the confirmation */
  function deleteProject(p, note) {
    function proceed() {
      var rec = trashPut('project', p.name, p, {}, L.projectPhotoIds(p));
      delete rec.payload.sync;
      state.projects = state.projects.filter(function (x) { return x.id !== p.id; });
      ui.projectId = '';
      save(); renderAll(); undoToast();
    }
    if (p.sync && window.__projectRelease) { window.__projectRelease(p).then(function (ok) { if (ok) proceed(); }); return; }
    if (!window.confirm(note || t('confirm_delete_project'))) return;
    proceed();
  }

  /* --- bill of quantities --- */
  var boqTarget = null;
  var boqNew = null;   // a project that is only added once its BoQ import is confirmed

  /* site staff: quantities and progress only, no rates or amounts */
  function secBoqSimple(body, p) {
    var s = L.boqSummary(p);
    var pay = ui.tab === 'work', pn = panel(t('boq_title'), { key: 'boq_sum', sum: pay ? pct(s.pct) : t('boq_items_n', { n: s.count }) });
    if (pay) { pn.appendChild(kv(t('physical_pct'), pct(s.pct))); pn.appendChild(budgetBar(s.pct, 100)); } else pn.appendChild(kv(t('boq_items_t'), String(s.count)));
    body.appendChild(pn);
    if (pay && canWrite(p, 'g') && p.boq.some(function (i) { return L.isItemRow(i); })) {   // measuring belongs to Working
      var trio0 = el('div', 'btnrow boqtrio');
      var pb = btn('📏 ' + (t('progress_short') || 'Progress'), '', function () { openProgress(p); });
      pb.setAttribute('data-ro', '1');
      trio0.appendChild(pb);
      var qb0 = btn('📐 Takeoff', '', function () { try { if (window.CPQTO) window.CPQTO.open(p); } catch (err) { toast('QTO failed to open'); } });
      qb0.setAttribute('data-ro', '1');   // site staff measure too: quantities only, no rates
      trio0.appendChild(qb0);
      var bb0 = btn('🔩 Bars', '', function () { try { if (window.CPBARS) window.CPBARS.open(p); } catch (err) { toast('Bar schedule failed to open'); } });
      bb0.setAttribute('data-ro', '1');
      trio0.appendChild(bb0);
      var rowS = el('div', 'btnrow'); rowS.appendChild(dropBtn('📏 ' + t('measure_btn'), '', dropItems([].slice.call(trio0.children)))); body.appendChild(rowS);
    }
    if (!p.boq.length) { body.appendChild(el('p', 'empty', t('no_items'))); return; }
    var list = panel(null);
    p.boq.forEach(function (it) {
      if (L.isGroupRow(it) || L.isLineRow(it) || L.isSumRow(it)) { list.appendChild(el('div', 'progHead', (it.no ? it.no + ' ' : '') + it.desc)); return; }
      var pc = it.qty > 0 ? Math.round(it.done / it.qty * 100) : 0;
      var row = el('div', 'boqrow');
      row.appendChild(el('div', 'title', (it.no ? it.no + '  ' : '') + it.desc));
      row.appendChild(el('div', 'detail', it.unit + ' · BoQ ' + it.qty + (pay ? ' · ' + t('pg_upto') + ' ' + it.done + ' (' + pc + '%)' : '')));
      if (pay) { var qtoQty=window.CPQTO?window.CPQTO.totalFor(p,it):0; row.appendChild(el('div','detail qto-inline','QTO measured: '+qtoQty.toLocaleString(undefined,{maximumFractionDigits:4})+' '+it.unit)); row.appendChild(btn('📐 Takeoff','',function(){if(window.CPQTO)window.CPQTO.open(p,window.CPQTO.itemKey(it));})); if(window.CPBARS&&window.CPBARS.weightUnit(it.unit))row.appendChild(btn('🔩 Bars','',function(){window.CPBARS.open(p,window.CPBARS.itemKey(it));})); }
      list.appendChild(row);
    });
    body.appendChild(list);
  }
  /* BoQ search and filter: only changes what is listed, never the totals */
  var boqView = { pid: '', q: '', f: 'all' };
  function boqActive(p) { if (boqView.pid !== p.id) { boqView.pid = p.id; boqView.q = ''; boqView.f = 'all'; } return !!boqView.q || boqView.f !== 'all'; }
  function boqMatch(p, it) {
    if (boqView.q) {
      var hay = ((it.no || '') + ' ' + (it.desc || '') + ' ' + (it.unit || '')).toLowerCase();
      if (boqView.q.toLowerCase().split(/\s+/).filter(Boolean).some(function (w) { return hay.indexOf(w) < 0; })) return false;
    }
    switch (boqView.f) {
      case 'norate': return !(it.rate > 0) && !L.notUsed(it);
      case 'noqty': return !(it.qty > 0);
      case 'noan': return !(window.CBSched && window.CBSched.analysisFor(p, it));
      case 'prog': return it.done > 0;
      case 'nostart': return !(it.done > 0);
      case 'over': return it.done > it.qty;
    }
    return true;
  }
  function boqSearchBar(p, body, shown, total) {
    var hasAn = (p.analyses && p.analyses.length) || (p.design && p.design.analyses && p.design.analyses.length);
    var fl = [['all', 'bf_all'], ['norate', 'bf_norate'], ['noqty', 'bf_noqty']].concat(hasAn ? [['noan', 'bf_noan']] : []).concat([['prog', 'bf_prog'], ['nostart', 'bf_nostart'], ['over', 'bf_over']]);
    var bar = el('div', 'boqsearch'), q = el('input', 'search'); q.type = 'search'; q.id = 'boqSearch'; q.placeholder = t('bf_search'); q.value = boqView.q; q.setAttribute('data-ro', '1');
    var timer = 0;
    q.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        boqView.q = q.value.trim(); renderAll();
        var n = document.getElementById('boqSearch'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) { /* ignore */ } }
      }, 250);
    });
    bar.appendChild(q);
    var cur = fl.filter(function (x) { return x[0] === boqView.f; })[0] || fl[0];
    bar.appendChild(dropBtn(t('bf_filter') + (boqView.f !== 'all' ? ': ' + t(cur[1]) : '') + '', '', fl.map(function (x) { return { label: (x[0] === boqView.f ? '✓ ' : '') + t(x[1]), ro: true, run: function () { boqView.f = x[0]; renderAll(); } }; }), true));
    body.appendChild(bar);
    if (boqActive(p)) {
      var info = el('div', 'boqsearchinfo');
      info.appendChild(el('span', 'muted small', t('bf_count', { n: shown, m: total })));
      var clr = btn(t('bf_clear'), '', function () { boqView.q = ''; boqView.f = 'all'; renderAll(); }); clr.setAttribute('data-ro', '1'); info.appendChild(clr);
      body.appendChild(info);
    }
  }
  /* two pages of one BoQ. Bidding: the document (enter, correct, price, lock). Working: for payment (previous, this period, to date, certificate). */
  function secBoq(body, p) {
    var pay = ui.tab === 'work';
    if (!seesCosts(p)) { secBoqSimple(body, p); return; }
    var s = L.boqSummary(p);
    var sm = L.projectSummary(state, p.id);
    var suppV = (p.blocks || []).some(function (b) { return b.supp; }) ? L.suppBlocks(p).reduce(function (a, b) { return a + L.suppBlockValue(p, b) - (b.sp && b.sp.sum || 0); }, 0) : 0;   // a supplementary block is not part of the main contract
    var differs = s.total > 0 && Math.abs(s.total - suppV - p.contractSum) >= 0.01;

    var pn = panel(t('boq_title'), { key: 'boq_sum', sum: money(s.total) + (pay ? ' · ' + pct(s.pct) : '') });
    pn.appendChild(kv(t('boq_total'), money(s.total)));
    if (pay) {
      var due = Math.max(0, L.round2(s.earned - L.certifiedWork(p)));
      pn.appendChild(kv(t('work_value'), money(s.earned)));
      pn.appendChild(kv(t('physical_pct'), pct(s.pct)));
      pn.appendChild(budgetBar(s.earned, s.total || 1));
      pn.appendChild(kv(t('certified'), money(sm.certified)));
      pn.appendChild(kv(t('py_not_yet'), money(due), due > 0 ? 'pos' : ''));
    } else pn.appendChild(kv(t('boq_items_t'), String(s.count)));
    if (differs && p.contractSum > 0) pn.appendChild(kv(t('boq_vs_contract'), money(L.round2(s.total - suppV - p.contractSum)), 'neg'));
    body.appendChild(pn);

    var trio = el('div', 'btnrow boqtrio');
    if (pay && p.boq.some(function (i) { return L.isItemRow(i); })) {
      var pgb = btn('📏 ' + (t('progress_short') || 'Progress'), '', function () { goTo('work', 'progress'); });
      if (canWrite(p, 'g')) pgb.setAttribute('data-ro', '1');   // supervisors enter progress even where the rest of the BoQ is read-only
      trio.appendChild(pgb);
    }
    if (pay) trio.appendChild(btn('📐 Takeoff', '', function () { try { if (!window.CPQTO || typeof window.CPQTO.open !== 'function') { toast('QTO module did not load. Reload the app and try again.'); return; } window.CPQTO.open(p); } catch (err) { console.error('QTO open failed:', err); toast('QTO failed to open: ' + (err && err.message ? err.message : err)); } }));
    if (pay) trio.appendChild(btn('🔩 Bars', '', function () { try { if (!window.CPBARS || typeof window.CPBARS.open !== 'function') { toast('Bar schedule module did not load. Reload the app and try again.'); return; } window.CPBARS.open(p); } catch (err) { console.error('Bar schedule open failed:', err); toast('Bar schedule failed to open: ' + (err && err.message ? err.message : err)); } }));
    var measure = dropBtn('📏 ' + t('measure_btn'), '', dropItems([].slice.call(trio.children)));
    var lkl = lockLine(p); if (lkl) body.insertBefore(lkl, body.firstChild);
    if (pay) body.appendChild(btn((L.workOpen(p) ? '' : '🔒 ') + t('cert_from_progress'), (p.boq.length && L.workOpen(p) ? 'primary ' : '') + 'block', function () {
      if (!certGate(p)) return;
      var proposed = L.proposeCertGross(p);
      if (s.total <= 0 || proposed <= 0) { toast(t('nothing_to_certify')); return; }
      ui.section = 'client';
      renderProjects();
      editCert(p, null, { gross: proposed });
    }));
    var row = el('div', 'btnrow');
    if (trio.children.length) row.appendChild(measure);
    if (pay) { if (canWrite(p, 'b') && L.dealStage(p) === 'contract') row.appendChild(btn('＋ ' + t('lk_new_work'), '', function () { addNewWork(p); })); }
    else if (L.itemsOpen(p)) row.appendChild(dropBtn('＋ ' + t('add_boq'), '', ['item', 'note', 'line', 'sum', 'group'].map(function (k) { return { label: t('rt_' + k), run: function () { if (L.itemsOpen(p)) editRow(p, null, null, k); else addBlocked(p); } }; })));
    {
      var acts = !pay && L.itemsOpen(p) ? [{ label: t('import_boq'), run: function () { pickBoqFile(p); } }, { label: t('block_add'), run: function () { if (itemsGate(p)) addBlock(p); } }] : [];
      if (!L.itemsOpen(p) && isOwner(p) && L.mayUnlock(p)) acts.push({ label: '🔓 ' + t('lk_unlock'), run: function () { unlockBoq(p); } });
      if (!pay && L.dealStage(p) === 'bid') acts.unshift({ label: '📄 ' + t('ad_btn'), run: function () { addendum(p); } });
      if (p.deal && p.deal.log) acts.push({ label: t('lk_log'), run: function () { lockLog(p); } });
      if (p.boq.some(function (i) { return L.isGroupRow(i) || L.isLineRow(i); })) { acts.push({ label: t('boq_fold_all'), run: function () { boqFoldAll(p, true); } }); acts.push({ label: t('boq_unfold_all'), run: function () { boqFoldAll(p, false); } }); }
      if (L.itemsOpen(p) && p.boq.length && !p.boq.some(L.isSumRow)) acts.push({ label: t('make_lines'), run: function () {
        if (!itemsGate(p)) return;
        if (!window.confirm(t('make_lines_ask'))) return;
        p.boq = L.migrateBoq(p.boq); save(); renderAll();
      } });
      if (pay && differs) acts.push({ label: t('set_contract_from_boq'), run: function () { if (L.dealStage(p) === 'contract' && !itemsGate(p)) return; p.contractSum = L.round2(s.total - suppV); save(); renderAll(); } });
      row.appendChild(dropBtn('⋯ ' + t('more_btn'), '', acts, true));
    }
    body.appendChild(row);

    if (!p.boq.length) {
      body.appendChild(el('p', 'empty', t('no_items')));
      if (L.itemsOpen(p)) body.appendChild(btn(t('import_boq'), 'primary block', function () { pickBoqFile(p); }));
      return;
    }
    var itemsAll = p.boq.filter(function (i) { return L.isItemRow(i); }), fa = boqActive(p), shown = fa ? itemsAll.filter(function (i) { return boqMatch(p, i); }).length : itemsAll.length;
    if (itemsAll.length > 8 || fa) boqSearchBar(p, body, shown, itemsAll.length);
    var list = panel(null);
    var subs = L.boqSubtotals(p), lineTotals = L.boqLineTotals(p), per = {};
    if (pay) L.boqProgress(p).forEach(function (x) { per[x.item.id] = x; });
    if (window.matchMedia && window.matchMedia('(min-width: 900px)').matches) { boqTable(p, list, s, subs, lineTotals, pay ? per : null); body.appendChild(list); return; }
    /* first row: the whole project in one line (tap to edit the project details) */
    var prj = el('div', 'boqrow typed sumrow projrow'), prjTop = el('div', 'boqtop'), prjMeta = el('div', 'meta');
    prjMeta.appendChild(el('span', 'boqtag', t('rt_project')));
    prjMeta.appendChild(el('div', 'title', p.name));
    prjMeta.appendChild(el('div', 'detail', [p.client, p.location, t('boq_items_n', { n: s.count }), pay ? pct(s.pct) : ''].filter(Boolean).join(' · ')));
    prjTop.appendChild(prjMeta);
    prjTop.appendChild(el('div', 'boqamt', money(pay ? s.earned : s.total)));
    prjTop.addEventListener('click', function () { editProject(p); });
    prj.appendChild(prjTop);
    list.appendChild(prj);
    var curHead = '', hid = fa ? {} : boqHidden(p);
    p.boq.forEach(function (it, pos) {
      var label = (it.no ? it.no + '  ' : '') + it.desc;
      if (fa) { if (L.isGroupRow(it) || L.isLineRow(it)) curHead = it.desc; if (!(L.isItemRow(it) && boqMatch(p, it))) return; }
      var bh = fa ? null : blockStarts(p, pos);
      if (bh) {
        var bt = blockText(p, bh), fo = isFolded(p, bh.id);
        var bw = el('div', 'boqrow typed blockrow' + (bh.supp ? ' supp' : '')), btp = el('div', 'boqtop'), bmt = el('div', 'meta');
        bmt.appendChild(el('span', 'boqtag', (fo ? '▸ ' : '▾ ') + (bh.supp ? t('supplementary_total') : t('block'))));
        bmt.appendChild(el('div', 'title', bh.name));
        bmt.appendChild(el('div', 'detail', bt.line));
        btp.appendChild(bmt); btp.appendChild(el('div', 'boqamt', bt.total));
        btp.addEventListener('click', function () { setFold(p, bh.id, !fo); renderAll(); });
        bw.appendChild(btp); bw.setAttribute('data-blk', bh.id);
        var bmb = btn('⋯', 'boqmenu', function (e) { if (e) e.stopPropagation(); blockMenu(p, bh); }); bmb.setAttribute('aria-label', t('row_menu')); bw.appendChild(bmb);
        list.appendChild(bw);
      }
      if (!fa && it.blk && isFolded(p, it.blk)) return;
      if (!fa && hid[it.id]) return;
      function menuBtn() {
        var mb = btn('⋯', 'boqmenu', function (e) { if (e) e.stopPropagation(); boqRowMenu(p, it, pos); });
        mb.setAttribute('aria-label', t('row_menu'));
        return mb;
      }
      function typed(cls, tag, title, detail, amount, folds) {
        var rw = el('div', 'boqrow typed ' + cls);
        if (folds) tag = (rowFolded(p, it.id) ? '▸ ' : '▾ ') + tag;
        var tp = el('div', 'boqtop');
        var mt = el('div', 'meta');
        mt.appendChild(el('span', 'boqtag', tag));
        mt.appendChild(el('div', 'title', title));
        if (detail) mt.appendChild(el('div', 'detail', detail));
        tp.appendChild(mt);
        if (amount != null) tp.appendChild(el('div', 'boqamt', amount));
        tp.addEventListener('click', function () { if (folds) { setRowFold(p, it.id, !rowFolded(p, it.id)); renderAll(); } else editRow(p, it); });
        rw.appendChild(tp);
        rw.appendChild(menuBtn());
        swipeRow(rw, function () { boqRowMenu(p, it, pos); }, function () { editRow(p, it); });
        list.appendChild(rw);
      }
      if (L.isGroupRow(it)) { typed('grouprow', t('rt_group'), it.desc, null, null, true); return; }
      if (L.isLineRow(it)) {
        var lt = lineTotals[it.id];
        typed('linerow', t('rt_line'), it.desc, lt ? (pay ? t('py_contract') + ' ' + money(lt.amt) : '') : t('line_no_total'), lt ? money(pay ? lt.earned : lt.amt) : money(0), true);
        return;
      }
      if (L.isSumRow(it)) { typed('sumrow', t('rt_sum_tag'), it.desc, pay ? t('py_contract') + ' ' + money(subs[it.id].amt) : '', money(pay ? subs[it.id].earned : subs[it.id].amt)); return; }
      if (L.isHeading(it)) { typed('noterow', t('rt_note'), label); return; }
      var r = el('div', 'boqrow');
      var top = el('div', 'boqtop');
      var meta = el('div', 'meta');
      if (fa && curHead) meta.appendChild(el('div', 'detail', '▸ ' + curHead));
      meta.appendChild(el('div', 'title', label));
      meta.appendChild(el('div', 'detail', it.qty + ' ' + it.unit + ' × ' + L.rateStr(it.rate) + ' = ' + money(L.itemAmount(it))));
      var qtoQty=window.CPQTO?window.CPQTO.totalFor(p,it):0; var qd = Number.isFinite(Number(p.decimals)) ? Math.min(4, Math.max(0, Math.round(Number(p.decimals)))) : 2, qf = function (n) { return Number(n).toLocaleString(undefined, { minimumFractionDigits: qd, maximumFractionDigits: qd }); }, qdiff = Math.round((Number(it.done) - qtoQty) * 1e6) / 1e6, qoff = Math.abs(qdiff) >= Math.max(Math.pow(10, -qd) / 2, 0.0101), minis = [];   // up to 0.01 is rounding, not a difference
      if (pay && qtoQty > 1e-9) meta.appendChild(el('div', 'detail qto-inline' + (qoff ? ' qto-differs' : ''), t('qto_check', { q: qf(qtoQty), d: qf(it.done), u: it.unit }) + (qoff ? ' — ' + t('qto_differs', { n: qf(Math.abs(qdiff)) }) : ''))); (function(b){b.setAttribute('aria-label','Takeoff');minis.push(b);})(btn('📐','mini',function(){if(window.CPQTO)window.CPQTO.open(p,window.CPQTO.itemKey(it));})); if(window.CPBARS&&window.CPBARS.weightUnit(it.unit))(function(b){b.setAttribute('aria-label','Bars');minis.push(b);})(btn('🔩','mini',function(){window.CPBARS.open(p,window.CPBARS.itemKey(it));}));
      top.appendChild(meta);
      top.addEventListener('click', function () { editRow(p, it); });
      top.appendChild(menuBtn());
      r.appendChild(top);

      var dn = el('div', 'boqdone' + (pay ? ' paydone' : ''));
      if (pay) {   // the quantity is entered in Site, Progress; here it is only shown
        var x = per[it.id] || { prev: 0, cur: 0, total: 0 }, ratio = it.qty > 0 ? it.done / it.qty : 0;
        r.appendChild(el('div', 'payline', t('py_prev') + ' ' + qf(x.prev) + ' · ' + t('py_cur') + ' ' + qf(x.cur) + ' · ' + t('py_total') + ' ' + qf(x.total) + ' ' + it.unit));
        minis.forEach(function (b) { dn.appendChild(b); });
        dn.appendChild(budgetBar(Math.min(it.done, it.qty), it.qty || 1));
        dn.appendChild(el('small', null, pct(ratio * 100))); r.appendChild(dn);
      } else if (minis.length) { minis.forEach(function (b) { dn.appendChild(b); }); r.appendChild(dn); }
      if (pay && it.done > it.qty) r.appendChild(el('div', 'overqty', t('over_qty')));
      if (pay && it.done > 0) r.appendChild(el('div', 'detail', t('work_value') + ': ' + money(L.itemEarned(it))));
      swipeRow(r, function () { boqRowMenu(p, it, pos); }, function () { editRow(p, it); });
      list.appendChild(r);
    });
    body.appendChild(list);
  }


  /* ---------- from the BoQ to the contract: the two locks (rules in logic.js) ---------- */
  function meName() { try { var c = window.__cloudCfg(); return (c.profile && c.profile.name) || c.email || ''; } catch (e) { return ''; } }
  function isOwner(p) { return curRole(p) === 'owner'; }
  function mayLock1(p) { return canWrite(p, 'info') && canWrite(p, 'b'); }
  /* the one button that moves a locked or draft project on, or null */
  function lockAction(p) {
    var st = L.dealStage(p);
    if (L.dealOpen(p) && st !== 'lost') return isOwner(p) ? { label: '🔒 ' + t('lk_again'), run: function () { relockBoq(p); } } : null;
    if (st === 'boq') {
      if (!p.boq.some(L.isItemRow) || !mayLock1(p)) return null;
      return { label: '🔒 ' + t('lk1_btn'), run: function () { confirmBoq(p); } };
    }
    if (st === 'bid' && isOwner(p)) {
      if (!p.deal.sub) return { label: t('bd_submit'), run: function () { submitBid(p); } };
      if (!p.deal.won) return { label: t('bd_result'), run: function () { bidResult(p); } };
      return { label: '🔒 ' + t('lk2_btn'), run: function () { lockContract(p); } };
    }
    return null;
  }
  /* why something is closed, with the button that opens the way. what: 'items' | 'work' | 'cert' */
  function lockSheet(p, what, it) {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal locksheet'), st = L.dealStage(p), acts = [], open = L.dealOpen(p);
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    var title = it ? (it.no ? it.no + ' ' : '') + it.desc : what === 'items' ? t('lk_items_title') : t('lk_work_title');
    m.appendChild(el('h2', null, '🔒 ' + title));
    if (it && L.isItemRow(it)) {
      m.appendChild(kv(t('qty'), it.qty + ' ' + it.unit));
      if (seesCosts(p)) { m.appendChild(kv(t('rate'), L.rateStr(it.rate))); m.appendChild(kv(t('amount'), money(L.itemAmount(it)))); }
      m.appendChild(kv(t('done_to_date'), String(it.done || 0)));
    }
    var sup = it && L.suppOf(p, it), msg;
    if (what === 'cert') msg = t('lk_cert_open');
    else if (what === 'work') msg = t(st === 'boq' ? 'lk_work_boq' : st === 'lost' ? 'bd_readonly' : 'lk_work_bid');
    else msg = t(sup && st === 'contract' ? 'lk_items_supp' : st === 'contract' ? 'lk_items_contract' : st === 'lost' ? 'bd_readonly' : 'lk_items_bid');
    m.appendChild(el('p', 'muted', msg));
    if (what === 'items') {
      if (st === 'bid' && mayLock1(p) && seesCosts(p)) acts.push([t('ad_btn'), 'primary', function () { addendum(p); }]);
      if (st === 'contract' && !sup && canWrite(p, 'b')) acts.push([t('lk_add_supp'), 'primary', function () { addNewWork(p); }]);
      if (st === 'lost') { m.appendChild(el('p', 'muted small', t('bd_readonly'))); }
      else if (isOwner(p) && !(sup && st === 'contract') && !L.mayUnlock(p)) m.appendChild(el('p', 'note', t('lk_with_client')));
      else if (isOwner(p)) acts.push(['🔓 ' + t('lk_unlock'), '', function () { if (sup && st === 'contract') unlockSupp(p, sup); else unlockBoq(p); }]);
      else m.appendChild(el('p', 'muted small', t('lk_owner_only')));
    } else {
      if (what === 'work' && L.dealAsk(p) && isOwner(p)) acts.push([t('lk_signed_yes'), 'primary', function () { lockContract(p); }]);
      if (what === 'work' && st === 'bid' && isOwner(p) && !p.deal.won) acts.push(['🔒 ' + t('bd_signed'), '', function () { lockContract(p); }]);
      var a = lockAction(p);
      if (a) acts.push([a.label, acts.length ? '' : 'primary', a.run]); else if (!isOwner(p)) m.appendChild(el('p', 'muted small', t('lk_owner_only')));
    }
    acts.forEach(function (x) { m.appendChild(btn(x[0], x[1] + ' block', function () { close(); x[2](); })); });
    m.appendChild(btn(t('close'), 'block', close));
    ov.appendChild(m); ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  function workGate(p) { if (L.workOpen(p)) return true; lockSheet(p, 'work'); return false; }
  /* a new certificate: the contract is locked, and so is every supplementary contract that has work in it */
  function certGate(p) {
    if (!workGate(p)) return false;
    if (!L.certOpen(p)) { lockSheet(p, 'cert'); return false; }
    var sb = (p.blocks || []).filter(function (b) { return L.suppDraft(p, b) && p.boq.some(function (i) { return i.blk === b.id && L.isItemRow(i) && i.done > 0; }); })[0];
    if (sb) { actionSheet(t('lk_supp_first', { name: sb.name }), isOwner(p) ? [{ label: '🔒 ' + t('lk_supp_lock'), run: function () { lockSupp(p, sb); } }] : []); return false; }
    return true;
  }
  function itemsGate(p, it) { if (it ? L.rowOpen(p, it) : L.itemsOpen(p)) return true; lockSheet(p, 'items', it); return false; }
  function pickBoqFile(p) { if (!p.isDesign && p.boq.length && !itemsGate(p)) return; boqNew = null; boqTarget = p; $('boqFile').click(); }

  function fixItem(p, id) { return p.boq.filter(function (i) { return i.id === id; })[0]; }   // by id: a sync can replace the rows while the form is open
  function fixable(p, id, f) { var it = fixItem(p, id); return !!it && canWrite(p, 'b') && (L.rowOpen(p, it) || (f === 'rate' && L.ratesOpen(p))); }
  /* the missing unit, quantity, rate or number is typed right here. The box is not redrawn while typing, so a tap on the button below is not lost. */
  function fixBox(node, p, list, o) {
    var box = el('div', 'fixbox'), hd = el('div', 'fixhd'), LB = { no: 'item_no', unit: 'unit', qty: 'qty', rate: 'rate' }, all = list.length <= 5, heads = {};
    try { heads = window.CBSched.headsOf(p); } catch (e) { heads = {}; }   // "a) Foundation" says little without the item above it
    function head() {
      var left = list.filter(function (x) { return !x.ok; }).length; box.classList.toggle('done', !left);
      hd.textContent = left ? t('fx_left', { n: left }) : '✓ ' + t('lk_ok');
    }
    function row(x) {
      var r = el('div', 'fixrow'), g = el('div', 'fixin'), it = fixItem(p, x.id); r.appendChild(el('b', null, x.name.slice(0, 90))); if (heads[String(x.id)]) r.appendChild(el('small', null, heads[String(x.id)].slice(0, 110)));
      if (x.f.indexOf('no') >= 0) r.appendChild(el('small', null, t('fx_twice')));
      x.f.forEach(function (f) {
        var lb = el('label'), inp = document.createElement('input'), num = f === 'qty' || f === 'rate'; lb.appendChild(el('span', null, t(LB[f])));
        inp.type = num ? 'number' : 'text'; if (num) { inp.inputMode = 'decimal'; inp.step = 'any'; inp.min = 0; } else inp.maxLength = f === 'unit' ? 12 : 20;
        if (f === 'unit') inp.setAttribute('list', 'fxUnits'); if (f === 'no') inp.value = it.no;
        inp.setAttribute('data-fix', f);
        function put(last) {
          var i = fixItem(p, x.id); if (!i || !fixable(p, x.id, f)) return;
          var v = inp.value.trim(), n = {}; n[f] = num ? Math.max(0, parseFloat(v) || 0) : v;
          var s = L.sanitizeBoqItem(Object.assign({}, i, n)); if (s) i[f] = s[f];
          if (last && !num && s) inp.value = s[f];
          x.ok = !L.boqCheck(p, { rates: o.rates }).fix.some(function (y) { return y.id === x.id; }); r.classList.toggle('ok', x.ok); head();
          var tot = document.querySelector('#formBody .note'); if (tot && tot.getAttribute('data-total')) tot.textContent = boqTotalLine(p);
          if (last) { save(); renderAll(); }
        }
        inp.addEventListener('input', function (e) { e.stopPropagation(); put(false); }); inp.addEventListener('change', function () { put(true); });
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });   // Enter saves the box, it does not lock the BoQ
        lb.appendChild(inp); g.appendChild(lb);
      });
      r.appendChild(g);
      var cur = fixItem(p, x.id);
      if (x.f.indexOf('qty') >= 0 || x.f.indexOf('rate') >= 0 || (cur && cur.nu)) {
        if (cur && !(cur.qty > 0) && fixable(p, x.id, 'qty')) {
          var nl = el('label', 'nuline'), ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = !!cur.nu;
          var shut = function () { [].forEach.call(g.querySelectorAll('input[type=number]'), function (n) { n.disabled = ck.checked; }); x.ok = ck.checked || !L.boqCheck(p, { rates: o.rates }).fix.some(function (y) { return y.id === x.id; }); r.classList.toggle('ok', x.ok); };
          ck.addEventListener('change', function () { var i = fixItem(p, x.id); if (!i) return; if (ck.checked) i.nu = true; else delete i.nu; shut(); head(); save(); renderAll(); });
          nl.appendChild(ck); nl.appendChild(el('span', null, t('nu_label'))); r.appendChild(nl); shut();
        }
      }
      return r;
    }
    var dl = document.createElement('datalist'); dl.id = 'fxUnits'; ['M²', 'M³', 'M', 'KG', 'Nº', 'PCS', 'SET', 'LS'].forEach(function (u) { var op = document.createElement('option'); op.value = u; dl.appendChild(op); });
    box.appendChild(hd); box.appendChild(dl); head();
    (all ? list : list.slice(0, 5)).forEach(function (x) { box.appendChild(row(x)); });
    if (!all) { var mb = btn(t('fx_more', { n: list.length - 5 }) + ' ▾', 'block', function () { box.removeChild(mb); list.slice(5).forEach(function (x) { box.appendChild(row(x)); }); }); box.appendChild(mb); }
    node.appendChild(box);
  }
  /* the points to look at, as short lines */
  function checkLines(node, p, o) {
    var c = L.boqCheck(p, o);
    function line(k, list) {
      if (!list.length) return;
      var more = list.length > 3, w = el(more ? 'button' : 'div', 'warn' + (more ? ' warnmore' : '')), open = false;
      function show() { w.textContent = t(k, { n: list.length }) + (open ? '\n' + list.map(function (x) { return x.slice(0, 70); }).join('\n') : ' ' + list.slice(0, 3).map(function (x) { return x.slice(0, 40); }).join(' \u00b7 ')) + (more ? (open ? '\n\u25b4' : ' \u2026 \u25be') : ''); }
      if (more) { w.type = 'button'; w.onclick = function () { open = !open; w.setAttribute('aria-expanded', open); show(); }; w.setAttribute('aria-expanded', 'false'); }
      show(); node.appendChild(w);
    }
    var real = o.real || p, open = c.fix.filter(function (x) { return x.f.every(function (f) { return fixable(real, x.id, f); }); });
    var unused = c.unused.filter(function (x) { return fixable(real, x.id, 'qty'); });
    if (open.length === c.fix.length && (open.length || unused.length)) fixBox(node, real, open.concat(unused), o);
    else { line('lk_no_qty', c.noQty); line('lk_no_unit', c.noUnit); line('lk_no_rate', c.noRate); line('lk_twice', c.twice); }
    if (Math.abs(c.diff) >= 0.01) node.appendChild(el('div', 'warn', t('lk_diff', { n: money(Math.abs(c.diff)) })));
    if (c.ok) node.appendChild(el('div', 'okline', '✓ ' + t('lk_ok')));
    return c;
  }
  function typeField(p) { return { key: 'type', label: t('lk_type'), type: 'select', value: L.dealType(p), options: [{ value: 'fixed', label: t('lk_fixed_long') }, { value: 'bid', label: t('lk_bid_long') }] }; }
  function boqTotalLine(p) { var s = L.boqSummary(p); return t('boq_items_n', { n: s.count }) + (seesCosts(p) ? ' · ' + money(s.total) : ''); }
  /* lock 1: the BoQ is the same as the client's document */
  function confirmBoq(p) {
    openForm({
      title: t('lk1_title'), submitLabel: '🔒 ' + t('lk1_btn'),
      fields: [{ type: 'note', total: 1, text: boqTotalLine(p) }, { type: 'note', text: t('lk1_note') }, typeField(p),
        { type: 'live', render: function (node, get) { checkLines(node, p, { rates: get('type') !== 'bid' }); node.appendChild(el('p', 'note', t(get('type') === 'bid' ? 'lk1_bid' : 'lk1_fixed'))); } }],
      onSubmit: function (v) {
        if (!L.boqCheck(p, { rates: v.type !== 'bid' }).ok && !window.confirm(t('lk_anyway'))) return '\u00a0';
        rpTake(p, t('lk1_title'), 'auto');
        L.dealStep(p, 'boq', { type: v.type, by: meName() }, Date.now());
        save(); renderAll(); toast('🔒 ' + t('lk1_done')); return null;
      }, focus: false
    });
  }
  /* lock 2: the contract is signed */
  function lockContract(p) {
    if (!isOwner(p)) { toast(t('lk_owner_only')); return; }
    var main = 0; p.boq.forEach(function (i) { if (L.isItemRow(i) && !L.suppOf(p, i)) main += i.qty * i.rate; });
    var sum = p.contractSum > 0 ? p.contractSum : L.round2(main * (1 - (p.rebate || 0) / 100));
    openForm({
      title: t('lk2_title'), submitLabel: '🔒 ' + t('lk2_btn'),
      fields: [{ type: 'note', total: 1, text: boqTotalLine(p) }].concat(p.deal && p.deal.sub ? [{ type: 'live', render: function (node, get) {
        var s0 = p.deal.sub.sum, s1 = Number(get('sum')) || 0, ch = L.rateChanges(p);   // the offer and what is agreed, side by side
        node.appendChild(kv(t('bd_offer') + (p.deal.sub.date ? ' ' + fmtDate(p.deal.sub.date) : ''), money(s0))); node.appendChild(kv(t('bd_agreed'), money(s1), Math.abs(s1 - s0) < 0.01 ? '' : s1 < s0 ? 'neg' : 'pos'));
        ch.slice(0, 5).forEach(function (x) { node.appendChild(el('div', 'muted small', (x.item.no ? x.item.no + ' ' : '') + x.item.desc.slice(0, 40) + ': ' + L.rateStr(x.was) + ' → ' + L.rateStr(x.item.rate))); });
        if (ch.length > 5) node.appendChild(el('div', 'muted small', '+ ' + (ch.length - 5)));
      } }] : [], L.dealStage(p) === 'boq' ? [typeField(p)] : [], [
        { key: 'sum', label: t('contract_sum'), type: 'number', min: 0, value: sum || '', required: true },
        { key: 'start', label: t('start_date'), type: 'date', value: p.startDate },
        { key: 'adv', label: t('advance_pct'), type: 'number', min: 0, max: 100, value: p.advancePct },
        { type: 'live', render: function (node, get) { checkLines(node, p, { rates: true, sum: Number(get('sum')) || 0 }); } },
        { type: 'note', text: t('lk2_note') }]),
      onSubmit: function (v) {
        if (!(v.sum > 0)) return t('required');
        if (!L.boqCheck(p, { rates: true, sum: v.sum }).ok && !window.confirm(t('lk_anyway'))) return '\u00a0';
        rpTake(p, t('lk2_title'), 'auto');
        p.contractSum = L.round2(v.sum); if (L.isDate(v.start)) p.startDate = v.start;
        p.advancePct = Math.min(100, Math.max(0, L.round2(v.adv))); p.advance = L.round2(L.contractWithVat(p) * p.advancePct / 100 + L.suppAdvance(p));
        L.dealStep(p, 'contract', { type: v.type, by: meName() }, Date.now());
        if (ui.tab === 'bid') { ui.tab = 'work'; if (!groupIn('work', ui.section)) ui.section = tabFirst('work', p); }   // the contract opens Working
        save(); renderAll(); toast('🔒 ' + t('lk2_done')); return null;
      }, focus: false
    });
  }
  function askReason(p, title, note, done) {
    openForm({
      title: title, submitLabel: '🔓 ' + t('lk_unlock'),
      fields: [{ type: 'note', text: note }, { key: 'name', label: t('lk_type_name', { name: p.name }), type: 'text', value: '', max: 60, required: true }, { key: 'why', label: t('lk_why'), type: 'text', value: '', max: 200, required: true }],
      onSubmit: function (v) {
        if (v.name.trim().toLowerCase() !== p.name.trim().toLowerCase()) return t('lk_name_wrong');
        if (v.why.trim().length < 3) return t('lk_why');
        rpTake(p, t('lk_unlock'), 'auto'); done(v.why.trim()); return null;
      }
    });
  }
  function unlockBoq(p) {
    if (!isOwner(p)) { toast(t('lk_owner_only')); return; }
    if (!L.mayUnlock(p)) { toast(t('lk_with_client')); return; }
    askReason(p, t('lk_unlock'), t('lk_unlock_note'), function (why) { L.dealStep(p, 'unlock', { by: meName(), why: why }, Date.now()); save(); renderAll(); toast('🔓 ' + t('lk_is_open')); });
  }
  function relockBoq(p) {
    var u = ((p.deal && p.deal.log) || []).filter(function (x) { return x.act === 'unlock'; }).slice(-1)[0], was = u ? u.was : 0, now = L.boqSummary(p).total;
    if (!window.confirm(t('lk_again_ask', { a: money(was), b: money(now) }))) return;
    L.dealStep(p, 'relock', { by: meName() }, Date.now()); save(); renderAll(); toast('🔒 ' + t('lk_again_done'));
  }
  /* new work after the contract is locked: a supplementary contract, never the main BoQ */
  function addNewWork(p) {
    var open = L.suppBlocks(p).filter(function (b) { return !b.lk; }), items = [];
    open.forEach(function (b) { items.push({ label: '＋ ' + t('lk_supp_add_to', { name: b.name }), run: function () { suppAdd(p, b); } }); });
    items.push({ label: '＋ ' + t('lk_supp_new', { n: L.suppBlocks(p).length + 1 }), run: function () { suppForm(p, null); } });
    actionSheet(t('lk_new_work'), items); var m = document.querySelector('.overlay.open.sheetov:last-of-type .modal h2') || null;
    if (m) m.parentNode.insertBefore(el('p', 'muted small', t('lk_new_work_note')), m.nextSibling);
  }
  /* main contract + variation + signed supplementary contracts, before VAT */
  function revisedSum(p) { return L.round2(p.contractSum + L.supplementaryValue(p) + L.variationTotal(p)); }
  function suppItems(p, b) { return p.boq.filter(function (i) { return i.blk === b.id && L.isItemRow(i); }); }
  /* the ways to put work into a supplementary contract that is not signed yet */
  function suppAdd(p, b) {
    actionSheet(b.name, [
      { label: '＋ ' + t('sp_add_item'), run: function () { addToBlock(p, b); } },
      { label: '📥 ' + t('sp_import'), run: function () { suppImport(p, b); } },
      seesCosts(p) && suppItems(p, b).length ? { label: '📚 ' + t('sp_rates'), run: function () { suppRates(p, b); } } : null
    ].filter(Boolean));
  }
  function suppRates(p, b) { window.CBDesignUI.ratesOf(p.id, b.id); ui.tab = ''; ui.section = 'rates'; renderAll(); window.scrollTo(0, 0); }
  function suppImport(p, b) {
    var tmp = L.sanitizeProject({ name: b.name }, 1);
    tmp.onImported = function () {
      if (b.lk || p.blocks.indexOf(b) < 0) return;
      var rows = tmp.boq.map(function (i) { var o = L.sanitizeBoqItem(i); o.blk = b.id; o.done = 0; delete o.hist; return o; });
      if (p.boq.length + rows.length > 3000) { toast(t('required')); return; }
      var at = p.boq.length; p.boq.forEach(function (i, k) { if (i.blk === b.id) at = k + 1; });
      var before = p.boq.slice(); rpTake(p, t('sp_import'), 'auto');
      p.boq = p.boq.slice(0, at).concat(rows, p.boq.slice(at)); save(); renderAll();
      toast(t('import_done', { n: rows.length }), { label: t('undo'), run: function () { p.boq = before; save(); renderAll(); } });
    };
    boqNew = null; boqTarget = tmp; $('boqFile').click();
  }
  /* the agreement: b = null makes a new one, lock = it is signed now */
  function suppForm(p, b, lock) {
    if (!canWrite(p, 'b') || ((lock || (b && b.lk)) && !isOwner(p))) { toast(t(canWrite(p, 'b') ? 'lk_owner_only' : 'role_no_access')); return; }
    var isNew = !b, x = (b && b.sp) || {}, n = L.suppBlocks(p).length + 1, money1 = seesCosts(p);
    var typed = isNew && p.supplementary > 0 && !(L.suppBlocks(p).some(function (z) { return L.suppBlockValue(p, z) > 0; })) ? p.supplementary : x.sum || 0;
    openForm({
      title: lock ? t('sp_lock_title', { name: b.name }) : isNew ? t('lk_supp_new', { n: n }) : b.name, submitLabel: lock ? '🔒 ' + t('sp_lock_btn') : t('save'),
      fields: [
        lock ? { type: 'note', text: t('sp_lock_note') } : { key: 'name', label: t('sp_name'), type: 'text', value: isNew ? t('lk_supp_name', { n: n }) : b.name, max: 60, required: true },
        { key: 'no', label: t('sp_no'), type: 'text', value: x.no || '', max: 40 },
        { key: 'date', label: t('sp_date'), type: 'date', value: x.date || '' },
        { key: 'why', label: t('sp_why'), type: 'text', value: x.why || '', max: 200 },
        { key: 'days', label: t('sp_days'), type: 'number', min: 0, value: x.days || 0 },
        { key: 'ltr', label: t('sp_ltr'), type: 'text', value: x.ltr || '', max: 40 },
        money1 ? { key: 'adv', label: t('sp_adv'), type: 'number', min: 0, max: 100, value: x.adv || 0 } : null,
        money1 && typed > 0 ? { key: 'sum', label: t('sp_typed'), type: 'number', min: 0, value: typed } : null,
        isNew ? { type: 'note', text: t('sp_new_note') } : { type: 'live', render: function (node, get) {
          if (money1) {
            var v = L.suppBlockValue(p, { id: b.id, sp: { sum: Number(get('sum')) || 0 } }), others = L.round2(revisedSum(p) - (L.suppCounts(p, b) ? L.suppBlockValue(p, b) : 0));
            node.appendChild(kv(t('sp_value'), money(v)));
            if (Number(get('adv')) > 0) node.appendChild(kv(t('sp_adv_amt'), money(L.round2(v * (1 + p.vat / 100) * Math.min(100, Number(get('adv'))) / 100))));
            if (p.contractSum > 0) node.appendChild(kv(t('sp_revised'), money(L.round2(others + v)), 'total'));
          }
          if (lock) { checkLines(node, { boq: p.boq.filter(function (i) { return i.blk === b.id; }) }, { rates: true, real: p }); node.appendChild(el('p', 'note', t('sp_lock_after'))); }
        } }
      ].filter(Boolean),
      onSubmit: function (v) {
        if (!lock && !v.name.trim()) return t('required');
        if (lock && !(v.no.trim() && L.isDate(v.date))) return t('sp_need');
        if (lock && !L.boqCheck({ boq: p.boq.filter(function (i) { return i.blk === b.id; }) }, { rates: true }).ok && !window.confirm(t('lk_anyway'))) return '\u00a0';
        var sp = L.sanitizeSupp({ no: v.no, date: v.date, why: v.why, days: v.days, ltr: v.ltr, adv: money1 ? v.adv : x.adv, sum: money1 ? v.sum : x.sum });
        if (isNew) {
          if ((p.blocks || []).length >= 60) return t('required');
          b = { id: L.newBlockId(), name: v.name.trim().slice(0, 60), start: '', end: '', supp: true, sp: sp }; p.blocks = (p.blocks || []).concat([b]);
        } else {
          if (lock) { rpTake(p, t('lk_supp_lock'), 'auto'); b.lk = 1; if (p.deal) L.dealStep(p, 'locksupp', { by: meName(), why: b.name }, Date.now()); }
          else { if (!b.lk && L.suppCounts(p, b)) sp.open = 1; b.name = v.name.trim().slice(0, 60); }   // it counts already, so it goes on counting
          b.sp = sp;
        }
        if (p.contractSum > 0) p.advance = L.round2(L.contractWithVat(p) * p.advancePct / 100 + L.suppAdvance(p));
        b = p.blocks.filter(function (z) { return z.id === b.id; })[0];
        save(); renderAll(); if (lock) toast('🔒 ' + b.name);
        if (isNew) setTimeout(function () { suppAdd(p, b); }, 0);
        return null;
      }, focus: false
    });
  }
  /* everything about one supplementary contract */
  function suppMenu(p, b) {
    var ed = canWrite(p, 'b') && L.dealStage(p) !== 'lost', items = [];
    if (ed && !b.lk) items.push({ label: '＋ ' + t('sp_add_items'), run: function () { suppAdd(p, b); } });
    if (ed) items.push({ label: '✎ ' + t('sp_details'), run: function () { suppForm(p, b); } });
    items.push({ label: '≡ ' + t('sp_show'), run: function () { setFold(p, b.id, false); boqView.q = ''; boqView.f = 'all'; ui.tab = ''; ui.section = 'boq'; renderAll(); scrollToBlock(b); } });
    if (isOwner(p)) items.push(b.lk ? { label: '🔓 ' + t('lk_unlock'), run: function () { unlockSupp(p, b); } } : { label: '🔒 ' + t('sp_lock_btn'), run: function () { lockSupp(p, b); } });
    actionSheet(b.name, items);
  }
  function scrollToBlock(b) { var e = document.querySelector('[data-blk="' + b.id + '"]'); if (e) e.scrollIntoView({ block: 'center' }); }
  /* the contract value today: main, every supplementary contract, variation, and the new end date */
  function suppPanel(body, p) {
    var bs = L.suppBlocks(p), ex = suppExtras(p); if (L.dealStage(p) !== 'contract' || !p.boq.length) return;
    var pn = panel(t('sp_title'), { key: 'supp_tab', sum: money(revisedSum(p)), open: !!(bs.length || ex.length) });
    pn.appendChild(kv(t('sp_main'), money(p.contractSum)));
    bs.forEach(function (b) {
      var x = b.sp || {}, dr = L.suppDraft(p, b), r = el('div', 'supprow'), tx = el('div', 'meta');
      tx.appendChild(el('div', 'title', b.name));
      tx.appendChild(el('div', 'detail', [x.no, x.date ? fmtDate(x.date) : '', x.days ? '+' + x.days + ' ' + t('days').toLowerCase() : '', x.why, x.ltr ? t('sp_ltr') + ' ' + x.ltr : ''].filter(Boolean).join(' · ')));
      tx.appendChild(el('span', 'statuschip ' + (dr ? 'st-draft' : 'st-approved'), dr ? (x.open ? '🔓 ' + t('sp_open') : '✎ ' + t('sp_draft')) : '🔒 ' + t('sp_signed')));
      r.appendChild(tx); r.appendChild(el('b', dr && !x.open ? 'muted' : null, money(L.suppBlockValue(p, b)))); r.setAttribute('data-ro', '1');
      r.tabIndex = 0; r.setAttribute('role', 'button'); r.onclick = function () { suppMenu(p, b); };
      r.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); suppMenu(p, b); } };
      pn.appendChild(r);
    });
    if (!bs.length && p.supplementary > 0) pn.appendChild(kv(t('supplementary_total'), money(p.supplementary)));
    var vt = L.variationTotal(p); if (vt > 0) pn.appendChild(kv(t('variation_total_all'), money(vt)));
    pn.appendChild(kv(t('sp_revised'), money(revisedSum(p)), 'total'));
    if (p.vat > 0) pn.appendChild(kv(t('sp_revised_vat'), money(L.round2(revisedSum(p) * (1 + p.vat / 100)))));
    if (L.suppDays(p) && p.endDate) pn.appendChild(kv(t('sp_new_end'), fmtDate(p.endDate) + ' → ' + fmtDate(L.revisedEnd(p))));
    if (bs.some(function (b) { return L.suppDraft(p, b) && !(b.sp && b.sp.open); })) pn.appendChild(el('p', 'note', t('sp_draft_note')));
    if (ex.length && isOwner(p)) pn.appendChild(btn('⇄ ' + t('sp_move'), 'primary block', function () { moveExtras(p); }));
    if (canWrite(p, 'b')) pn.appendChild(btn('＋ ' + t('lk_supp_new', { n: bs.length + 1 }), 'block', function () { suppForm(p, null); }));
    body.appendChild(pn);
  }
  /* extra items of old certificates; a project with no BoQ keeps them where they are */
  function suppExtras(p) { return L.dealStage(p) === 'contract' && p.boq.some(L.isItemRow) ? L.extraItems(p) : []; }
  function moveExtras(p) {
    var ex = suppExtras(p), sum = 0; if (!ex.length) return;
    if (!isOwner(p)) { toast(t('lk_owner_only')); return; }
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal'), nm = t('lk_supp_name', { n: L.suppBlocks(p).length + 1 });
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('sp_move_title', { name: nm }))); m.appendChild(el('p', 'muted', t('sp_move_note')));
    var box = el('div', 'importlist');
    ex.forEach(function (g) {
      var r = el('div', 'improw'), tx = el('span', 'stext'); sum += g.qty * g.rate;
      tx.appendChild(el('b', null, g.desc)); tx.appendChild(el('small', 'muted', g.qty + ' ' + g.unit + ' × ' + L.rateStr(g.rate) + ' = ' + money(L.round2(g.qty * g.rate)) + ' · ' + t('sp_in_cert', { n: L.sortedCerts(p).filter(function (c) { return g.by[c.id]; }).map(function (c) { return L.certLabel(c) || fmtDate(c.date); }).join(', ') })));
      r.appendChild(tx); box.appendChild(r);
    });
    m.appendChild(box); m.appendChild(kv(nm, money(L.round2(sum)), 'total'));
    m.appendChild(btn('⇄ ' + t('sp_move_do'), 'primary block', function () {
      rpTake(p, t('sp_move'), 'auto');
      function sums() { return p.certs.map(function (c) { var k = L.certCalc(p, c); return [c.gross, k.payable, k.cashDue].join(); }).join('|'); }
      var was = sums(), copy = clone(p), o = L.extrasToSupp(p, nm);
      if (!o || sums() !== was) { Object.keys(p).forEach(function (k) { delete p[k]; }); Object.assign(p, copy); renderAll(); toast(t('sp_move_bad')); return; }   // never save a changed certificate
      if (p.deal) L.dealStep(p, 'movesupp', { by: meName(), why: nm + ': ' + o.items }, Date.now());
      close(); save(); renderAll(); toast(t('sp_moved', { n: o.items, name: nm })); suppForm(p, p.blocks.filter(function (b) { return b.id === o.block.id; })[0]);
    }));
    m.appendChild(btn(t('cancel'), 'block', close)); ov.appendChild(m); document.body.appendChild(ov);
  }
  function addToBlock(p, b) {
    var at = p.boq.length; p.boq.forEach(function (i, k) { if (i.blk === b.id) at = k + 1; });
    editRow(p, null, at, 'item', b.id);
  }
  function lockSupp(p, b) {
    if (!isOwner(p)) { toast(t('lk_owner_only')); return; }
    if (!p.boq.some(function (i) { return i.blk === b.id && L.isItemRow(i); })) { toast(t('no_items')); return; }
    suppForm(p, b, true);
  }
  function unlockSupp(p, b) { askReason(p, t('lk_unlock') + ' – ' + b.name, t('lk_unlock_note'), function (why) { delete b.lk; b.sp = b.sp || {}; b.sp.open = 1; L.dealStep(p, 'unlocksupp', { by: meName(), why: b.name + ': ' + why }, Date.now()); save(); renderAll(); }); }
  /* who opened the locked BoQ, when and why, and the button that closes it */
  function openText(p) {
    var u = ((p.deal && p.deal.log) || []).filter(function (x) { return x.act === 'unlock'; }).slice(-1)[0], at = new Date((u && u.at) || p.deal.open);
    return t('lkl_open_who', { d: at.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + (u && u.by ? ', ' + u.by : '') + (u && u.why ? ': ' + u.why : '') }) + ' ' +
      (isOwner(p) ? t('lkl_open_do') : t('lk_owner_only')) + (L.dealStage(p) === 'contract' ? ' ' + t('lkl_open_x') : '');
  }
  /* the line at the top of the BoQ that says what is open and what is locked */
  function lockLine(p, forWork) {
    var st = L.dealStage(p), open = L.dealOpen(p), d = el('div', 'lockline' + (open ? ' open' : '')), tx = el('div', 'lktx');
    if (st === 'design' || (st === 'boq' && !p.boq.some(L.isItemRow) && !forWork)) return null;
    var k = open ? 'open' : forWork ? (st === 'boq' ? 'wboq' : 'wbid') : st === 'boq' ? 'boq' : st === 'lost' ? 'lost' : st === 'bid' ? (p.deal.won ? (L.dealType(p) === 'bid' ? 'wonr' : 'won') : p.deal.sub ? 'sub' : L.dealType(p) === 'bid' ? 'bidr' : 'bid') : 'contract';
    d.appendChild(el('span', 'lkic', open ? '🔓' : st === 'boq' && !forWork ? '✎' : '🔒'));
    tx.appendChild(el('b', null, t('lkl_' + k))); tx.appendChild(el('span', null, open ? openText(p) : t('lkl_' + k + '_x'))); d.appendChild(tx);
    var a = st === 'contract' && !open ? null : lockAction(p);
    if (a) { var b = btn(a.label, '', a.run); b.setAttribute('data-ro', '1'); d.appendChild(b); }
    return d;
  }
  var STAGE_CLS = { boq: 'soon', bid: 'soon', contract: 'good', lost: 'off', completed: 'info' };
  function projStage(p) { return p.status === 'completed' ? 'completed' : L.dealStage(p); }
  function stageBadges(p) {
    var st = projStage(p), d = el('div', 'stgs');
    d.appendChild(el('span', 'bdg ' + STAGE_CLS[st], t('stg_' + st)));
    if (p.deal || st !== 'boq') d.appendChild(el('span', 'bdg plain', t(L.dealType(p) === 'bid' ? 'lk_bid' : 'lk_fixed')));
    return d;
  }
  /* BoQ > Bidding > Contract > Work */

  /* ---------- bidding: submitted, won or lost, addendum ---------- */
  function submitBid(p) {
    if (!isOwner(p)) { toast(t('lk_owner_only')); return; }
    var bidder = L.dealType(p) === 'bid';
    openForm({
      title: t('bd_submit_title'), submitLabel: t('bd_submit'),
      fields: [{ type: 'note', text: boqTotalLine(p) + (p.rebate > 0 ? ' · − ' + pct(p.rebate) : '') }, { key: 'date', label: t('bd_date'), type: 'date', value: L.todayStr(), required: true },
        { type: 'live', render: function (node) { checkLines(node, p, { rates: true }); } }, { type: 'note', text: t(bidder ? 'bd_submit_bid' : 'bd_submit_fixed') }],
      onSubmit: function (v) {
        if (!L.boqCheck(p, { rates: true }).ok && !window.confirm(t('bd_anyway'))) return '\u00a0';
        rpTake(p, t('bd_submit'), 'auto');
        L.dealStep(p, 'submit', { date: L.isDate(v.date) ? v.date : L.todayStr(), by: meName() }, Date.now());
        save(); renderAll(); toast(t('bd_submitted')); return null;
      }, focus: false
    });
  }
  function bidResult(p) {
    if (!isOwner(p)) { toast(t('lk_owner_only')); return; }
    actionSheet(t('bd_result'), [
      { label: '🏆 ' + t('bd_won'), run: function () { bidWon(p); } },
      { label: t('bd_lost'), run: function () { bidLost(p); } },
      { label: t('bd_not_sent'), run: function () { L.dealStep(p, 'unsubmit', { by: meName() }, Date.now()); save(); renderAll(); } }
    ]);
  }
  function bidWon(p) {
    L.dealStep(p, 'won', { by: meName() }, Date.now()); save(); renderAll();
    if (L.dealType(p) === 'bid') toast('🏆 ' + t('bd_won_rates')); else window.setTimeout(function () { lockContract(p); }, 30);
  }
  function bidLost(p) {
    openForm({
      title: t('bd_lost'), submitLabel: t('bd_lost_save'),
      fields: [{ key: 'date', label: t('date'), type: 'date', value: L.todayStr() }, { key: 'why', label: t('lk_why'), type: 'text', value: '', max: 200 }, { key: 'sum', label: t('bd_winner'), type: 'number', min: 0, value: '' }, { type: 'note', text: t('bd_lost_note') }],
      onSubmit: function (v) {
        rpTake(p, t('bd_lost'), 'auto');
        L.dealStep(p, 'lost', { by: meName(), date: v.date, why: v.why, sum: v.sum }, Date.now()); save(); renderAll(); return null;
      }, focus: false
    });
  }
  function lostCard(p) {
    var c = el('div', 'nextcard'), lo = (p.deal && p.deal.lost) || {}, sub = p.deal && p.deal.sub;
    c.appendChild(el('div', 'nxh', t('bd_lost')));
    if (lo.date) c.appendChild(kv(t('date'), fmtDate(lo.date)));
    if (lo.why) c.appendChild(kv(t('lk_why'), lo.why));
    if (seesCosts(p)) {
      if (sub) c.appendChild(kv(t('bd_ours'), money(sub.sum)));
      if (lo.sum > 0) { c.appendChild(kv(t('bd_winner'), money(lo.sum))); if (sub && sub.sum > 0) c.appendChild(kv(t('bd_gap'), pct(L.round2((sub.sum - lo.sum) / lo.sum * 100)))); }
      c.appendChild(kv(t('code_bid'), money(L.bidCosts(p))));
    }
    c.appendChild(el('p', 'muted small', t('bd_readonly')));
    if (isOwner(p)) [[t('bd_copy'), 'primary', function () { copyBid(p); }], [t('bd_reopen'), '', function () { if (window.confirm(t('bd_reopen_ask'))) { L.dealStep(p, 'reopen', { by: meName() }, Date.now()); save(); renderAll(); } }]].forEach(function (x) {
      var b = btn(x[0], x[1] + ' block', x[2]); b.setAttribute('data-ro', '1'); b.style.marginTop = '8px'; c.appendChild(b);
    });
    return c;
  }
  function copyBid(p) {
    openForm({
      title: t('bd_copy'), fields: [{ type: 'note', text: t('bd_copy_note') }, { key: 'name', label: t('proj_name'), type: 'text', value: '', max: 60, required: true }],
      onSubmit: function (v) {
        var np = L.copyAsBid(p, v.name.trim().slice(0, 60)); state.projects.push(np);
        ui.projectId = np.id; ui.section = 'overview'; ui.listOpen = ''; ui.plF = ''; save(); renderAll(); window.scrollTo(0, 0); return null;
      }
    });
  }
  /* the client sent a new BoQ: read it beside the project, show what is different, and change nothing before it is accepted */
  function addendum(p) {
    if (!mayLock1(p) || !seesCosts(p)) { toast(t('role_no_access')); return; }
    var tmp = L.sanitizeProject({ name: p.name }, 1);
    tmp.onImported = function () { compareSheet(p, tmp); };
    boqNew = null; boqTarget = tmp; $('boqFile').click();
  }
  function compareSheet(p, tmp) {
    var bidder = L.dealType(p) === 'bid', d = L.compareBoq(p.boq, tmp.boq, bidder), was = L.boqSummary(p).total, now = L.boqSummary({ boq: d.rows }).total;
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal cmpmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('ad_title')));
    m.appendChild(el('p', 'muted small', t('ad_counts', { a: d.added.length, r: d.removed.length, c: d.changed.length, s: d.same })));
    m.appendChild(kv(t('boq_total'), money(was) + ' → ' + money(now)));
    function nm(i) { return (i.no ? i.no + ' ' : '') + i.desc; }
    var box = el('div', 'importlist');
    function group(k, cls, list, line) {
      if (!list.length) return;
      box.appendChild(el('div', 'progHead', t(k) + ' · ' + list.length));
      list.slice(0, 200).forEach(function (x) { var r = el('div', 'improw'), tx = el('span', 'stext'); tx.appendChild(el('b', null, nm(x.now || x))); tx.appendChild(el('small', cls, line(x))); r.appendChild(tx); box.appendChild(r); });
    }
    function q(i) { return i.qty + ' ' + i.unit; }
    group('ad_changed', 'muted', d.changed, function (x) { return x.what.map(function (w) { return w === 'qty' || w === 'unit' ? q(x.was) + ' → ' + q(x.now) : w === 'rate' ? t('rate') + ' ' + L.rateStr(x.was.rate) + ' → ' + L.rateStr(x.now.rate) : t('ad_text'); }).filter(function (s, i, a) { return a.indexOf(s) === i; }).join(' · '); });
    group('ad_added', 'pos', d.added, function (i) { return q(i) + (i.rate > 0 ? ' × ' + L.rateStr(i.rate) : ' · ' + t('ad_norate')); });
    group('ad_removed', 'neg', d.removed, q);
    if (!d.changed.length && !d.added.length && !d.removed.length) box.appendChild(el('p', 'muted', t('ad_same')));
    m.appendChild(box);
    m.appendChild(el('p', 'muted small', t(bidder ? 'ad_keep' : 'ad_keep_fixed') + (p.deal && p.deal.sub ? ' ' + t('ad_again') : '')));
    m.appendChild(btn(t('ad_accept'), 'primary block', function () {
      if (d.removed.length > 3 && d.removed.length > p.boq.filter(L.isItemRow).length * 0.2 && !window.confirm(t('ad_many', { n: d.removed.length }))) return;
      rpTake(p, t('ad_title'), 'auto');
      var names = {}; (p.blocks || []).forEach(function (b) { names[b.name.toLowerCase()] = b; });
      var map = {}; p.blocks = (tmp.blocks || []).map(function (b) { var o = names[b.name.toLowerCase()]; map[b.id] = o ? o.id : b.id; return o || b; });
      d.rows.forEach(function (i) { if (i.blk) i.blk = map[i.blk] || i.blk; });
      var qs0 = L.qtySnap(p); p.boq = d.rows; L.dealStep(p, 'addendum', { by: meName(), was: was, now: now, qs: qs0 }, Date.now());
      close(); save(); renderAll(); toast(t('ad_done'));
    }));
    m.appendChild(btn(t('cancel'), 'block', close));
    ov.appendChild(m); document.body.appendChild(ov);
  }

  /* swipe a row on a phone: left = menu, right = edit */
  function swipeRow(node, onLeft, onRight) {
    var x0 = 0, y0 = 0, dx = 0, on = false, locked = false;
    node.style.touchAction = 'pan-y';
    node.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || (e.target.closest && e.target.closest('input, select, textarea'))) { on = false; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; on = true; locked = false;
    }, { passive: true });
    node.addEventListener('touchmove', function (e) {
      if (!on) return;
      var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!locked && Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { on = false; return; }
      if (Math.abs(mx) > 12) locked = true;
      if (locked) { dx = mx; node.style.transform = 'translateX(' + Math.max(-70, Math.min(70, dx / 2.5)) + 'px)'; }
    }, { passive: true });
    node.addEventListener('touchend', function () {
      node.style.transform = '';
      if (!on || !locked) return;
      on = false;
      if (dx < -80 && onLeft) onLeft(); else if (dx > 80 && onRight) onRight();
    });
    node.addEventListener('touchcancel', function () { node.style.transform = ''; on = false; });
  }
  window.__swipeRow = swipeRow;

  /* detail pane beside the table (computer screens) */
  function boqDetail(p, it, pos, pane) {
    pane.textContent = '';
    if (!it) { pane.appendChild(el('p', 'muted', t('item_desc') + ' …')); return; }
    pane.appendChild(el('h3', null, (it.no ? it.no + '  ' : '') + it.desc));
    if (L.isItemRow(it) && !L.isHeading(it) && !L.isGroupRow(it) && !L.isLineRow(it) && !L.isSumRow(it)) {
      pane.appendChild(kv(t('unit'), it.unit || ''));
      pane.appendChild(kv(t('qty'), String(it.qty)));
      if (ui.tab === 'work') { var qtoVal=window.CPQTO?window.CPQTO.totalFor(p,it):0; pane.appendChild(kv('QTO measured',qtoVal.toLocaleString(undefined,{maximumFractionDigits:4})+' '+(it.unit||''))); pane.appendChild(btn('📐 Open takeoff sheet','block',function(){if(window.CPQTO)window.CPQTO.open(p,window.CPQTO.itemKey(it));})); if(window.CPBARS&&window.CPBARS.weightUnit(it.unit))pane.appendChild(btn('🔩 Open bar schedule','block',function(){window.CPBARS.open(p,window.CPBARS.itemKey(it));})); }
      pane.appendChild(kv(t('rate'), L.rateStr(it.rate)));
      pane.appendChild(kv(t('amount'), money(L.itemAmount(it))));
      if (ui.tab === 'work') {
      pane.appendChild(kv(t('done_to_date'), String(it.done || 0)));
      var ratio = it.qty > 0 ? it.done / it.qty * 100 : 0;
      pane.appendChild(budgetBar(Math.min(it.done || 0, it.qty || 1), it.qty || 1));
      pane.appendChild(kv('%', pct(ratio)));
      pane.appendChild(kv(t('work_value'), money(L.itemEarned(it))));
      }
    }
    var row = el('div', 'btnrow');
    row.appendChild(btn(t('edit') || 'Edit', 'primary', function () { editRow(p, it); }));
    row.appendChild(btn('⋯', '', function () { boqRowMenu(p, it, pos); }));
    pane.appendChild(row);
  }

  /* --- blocks: sub-projects inside one project. A block header sits above its rows, folds them, and shows its total and progress. --- */
  var foldKey = 'cpm.boqfold';
  function foldedOf(p) {
    if (!ui.fold) { try { ui.fold = JSON.parse(window.localStorage.getItem(foldKey) || '{}') || {}; } catch (e) { ui.fold = {}; } }
    return ui.fold;
  }
  function setFold(p, id, on) {
    var f = foldedOf(p);
    if (on) f[p.id + ':' + id] = 1; else delete f[p.id + ':' + id];
    try { window.localStorage.setItem(foldKey, JSON.stringify(f)); } catch (e) {}
  }
  function isFolded(p, blk) { return !!blk && !!foldedOf(p)[p.id + ':' + blk]; }
  /* Group title and Summary line rows fold the rows under them (a group holds everything up to the next group; a line up to the next line or group) */
  function rowFolded(p, id) { return !!foldedOf(p)[p.id + ':r' + id]; }
  function setRowFold(p, id, on) { setFold(p, 'r' + id, on); }
  function boqHidden(p) {
    var out = {}, gF = false, lF = false;
    p.boq.forEach(function (it) {
      if (L.isGroupRow(it)) { gF = rowFolded(p, it.id); lF = false; return; }
      if (L.isLineRow(it)) { if (gF) { out[it.id] = true; return; } lF = rowFolded(p, it.id); return; }
      if (gF || lF) out[it.id] = true;
    });
    return out;
  }
  function boqFoldAll(p, on) { p.boq.forEach(function (it) { if (L.isGroupRow(it) || L.isLineRow(it)) setRowFold(p, it.id, on); }); renderAll(); }
  /* rows of a block are hidden while it is folded; the header shows before the first row of a block */
  function blockStarts(p, pos) {
    var it = p.boq[pos], prev = pos > 0 ? p.boq[pos - 1].blk || '' : null;
    if (!(p.blocks || []).length || !it.blk) return null;
    if (prev === it.blk) return null;
    return (p.blocks || []).filter(function (b) { return b.id === it.blk; })[0] || null;
  }
  function blockInfo(p, id) { return L.boqBlocks(p).filter(function (b) { return b.id === id; })[0]; }
  function blockText(p, b) {
    var i = blockInfo(p, b.id) || {};
    var dates = b.start || b.end ? fmtDate(b.start) + ' – ' + fmtDate(b.end) : '';
    return { total: money(i.total || 0), line: [b.supp ? (L.suppDraft(p, b) ? (b.sp && b.sp.open ? '🔓 ' + t('sp_open') : '✎ ' + t('sp_draft')) : '🔒 ' + t('sp_signed')) : '', t('boq_items_n', { n: i.items || 0 }), pct(i.progress || 0), dates].filter(Boolean).join(' · ') };
  }
  function blockMenu(p, b) {
    actionSheet(b.name, [
      b.supp ? { label: '≡ ' + t('sp_menu'), run: function () { suppMenu(p, b); } } : null,
      { label: t('block_rename'), run: function () {
        openForm({ title: t('block_rename'), fields: [{ key: 'name', label: t('block_name'), type: 'text', value: b.name, max: 60, required: true }],
          onSubmit: function (v) { if (!v.name.trim()) return t('required'); b.name = v.name.trim().slice(0, 60); save(); renderAll(); return null; } });
      } },
      { label: t('block_dates'), run: function () {
        openForm({ title: t('block_dates'), fields: [{ key: 'start', label: t('start_date'), type: 'date', value: b.start }, { key: 'end', label: t('end_date'), type: 'date', value: b.end }],
          onSubmit: function (v) {
            var s = L.isDate(v.start) ? v.start : '', e = L.isDate(v.end) ? v.end : '';
            if (s && e && e < s) return t('block_dates_bad');
            b.start = s; b.end = e; save(); renderAll(); return null;
          } });
      } },
      b.supp ? { label: b.lk ? '🔓 ' + t('lk_unlock') : '🔒 ' + t('lk_supp_lock'), run: function () { if (b.lk) { if (isOwner(p)) unlockSupp(p, b); else toast(t('lk_owner_only')); } else lockSupp(p, b); } } : null,
      { label: b.supp ? t('block_supp_off') : t('block_supp_on'), run: function () { if (!itemsGate(p)) return; if (b.supp) delete b.supp; else b.supp = true; save(); renderAll(); } },
      { label: t('block_fold_all'), run: function () { p.blocks.forEach(function (x) { setFold(p, x.id, true); }); renderAll(); } },
      { label: t('block_unfold_all'), run: function () { p.blocks.forEach(function (x) { setFold(p, x.id, false); }); renderAll(); } },
      { label: t('block_delete'), danger: true, run: function () {
        if (p.boq.some(function (r) { return r.blk === b.id; }) && !itemsGate(p)) return;   // its rows would fall into the main contract
        if (!window.confirm(t('block_delete_ask', { name: b.name }))) return;
        p.boq.forEach(function (r) { if (r.blk === b.id) delete r.blk; });
        p.blocks = p.blocks.filter(function (x) { return x.id !== b.id; }); save(); renderAll();
      } }
    ].filter(Boolean));
  }
  function addBlock(p) {
    openForm({ title: t('block_add'), fields: [{ key: 'name', label: t('block_name'), type: 'text', value: '', max: 60, required: true }],
      onSubmit: function (v) {
        var nm = v.name.trim(); if (!nm) return t('required');
        if (p.blocks.length >= 60) return t('required');
        p.blocks.push({ id: L.newBlockId(), name: nm, start: '', end: '' }); save(); renderAll(); return null;
      } });
  }

  /* BoQ as a table (computer screens): same data, same edit and menu actions as the phone rows */
  /* per = what boqProgress gives for every item: then it is the payment table of Working, otherwise the BoQ document */
  function boqTable(p, list, s, subs, lineTotals, per) {
    var pay = !!per, W = pay ? 10 : 6;   // columns before the menu
    var md = el('div', 'md'), wrap = el('div', 'tblwrap'), pane = el('aside', 'mdpane'), tb = document.createElement('table'); tb.className = 'grid boqgrid ' + (per ? 'paytbl' : 'doctbl');
    var hd = document.createElement('thead'), hr = document.createElement('tr');
    (pay ? [[t('item_no'), ''], [t('item_desc'), ''], [t('unit') || 'Unit', ''], [t('py_contract_q'), 'num'], [t('py_prev'), 'num'], [t('py_cur'), 'num'], [t('py_total'), 'num'], ['%', 'num'], [t('rate') || 'Rate', 'num'], [t('py_amount'), 'num'], ['', '']]
      : [[t('item_no'), ''], [t('item_desc'), ''], [t('unit') || 'Unit', ''], [t('qty') || 'Qty', 'num'], [t('rate') || 'Rate', 'num'], [t('amount') || 'Amount', 'num'], ['', '']]).forEach(function (c) {
      var th = document.createElement('th'); th.textContent = c[0]; if (c[1]) th.className = c[1]; hr.appendChild(th);
    });
    hd.appendChild(hr); tb.appendChild(hd);
    var tbd = document.createElement('tbody');
    function row(cls, cells, onclick, pos, it, onfold) {
      var tr = document.createElement('tr'); if (cls) tr.className = cls;
      cells.forEach(function (c) { var td = document.createElement('td'); if (c.cls) td.className = c.cls; if (c.span) td.colSpan = c.span; td.textContent = c.v == null ? '' : c.v; tr.appendChild(td); });
      var ta = document.createElement('td'); ta.className = 'act';
      if (it) { var mb = btn('⋯', 'boqmenu', function (e) { if (e) e.stopPropagation(); boqRowMenu(p, it, pos); }); mb.setAttribute('aria-label', t('row_menu')); ta.appendChild(mb); }
      tr.appendChild(ta);
      tr.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('input, button')) return;
        if (!it) { onclick(); return; }
        if (onfold) { onfold(); return; }
        Array.prototype.forEach.call(tbd.querySelectorAll('tr.sel'), function (x) { x.classList.remove('sel'); });
        tr.classList.add('sel'); ui.boqSel = it.id; boqDetail(p, it, pos, pane);
      });
      if (it) tr.addEventListener('dblclick', function (e) { if (e.target.closest && e.target.closest('input, button')) return; onclick(); });
      if (it && ui.boqSel === it.id) { tr.classList.add('sel'); boqDetail(p, it, pos, pane); }
      if (it) tr.addEventListener('contextmenu', function (e) { e.preventDefault(); boqRowMenu(p, it, pos); });
      tbd.appendChild(tr); return tr;
    }
    row('p', [{ v: '' }, { v: p.name + (p.client ? ' · ' + p.client : '') }, { span: pay ? 5 : 3, v: t('boq_items_n', { n: s.count }) }].concat(pay ? [{ cls: 'num', v: pct(s.pct) }, { v: '' }, { cls: 'num', v: money(s.earned) }] : [{ cls: 'num', v: money(s.total) }]), function () { editProject(p); });
    var fa = boqActive(p);
    var hid = fa ? {} : boqHidden(p);
    p.boq.forEach(function (it, pos) {
      var edit = function () { editRow(p, it); };
      if (fa && !(L.isItemRow(it) && boqMatch(p, it))) return;
      var bh = fa ? null : blockStarts(p, pos);
      if (bh) {
        var bt = blockText(p, bh), fo = isFolded(p, bh.id);
        var btr = row('blockrow', [{ v: (fo ? '▸ ' : '▾ ') + bh.name, span: 4 }, { v: bt.line, span: W - 5 }, { cls: 'num', v: bt.total }], function () { setFold(p, bh.id, !fo); renderAll(); });
        btr.setAttribute('data-blk', bh.id); var bm = btn('⋯', 'boqmenu', function (e) { if (e) e.stopPropagation(); blockMenu(p, bh); }); btr.lastChild.appendChild(bm);
      }
      if (!fa && it.blk && isFolded(p, it.blk)) return;
      if (!fa && hid[it.id]) return;
      var tog = function () { setRowFold(p, it.id, !rowFolded(p, it.id)); renderAll(); }, fmark = (rowFolded(p, it.id) ? '▸ ' : '▾ ');
      if (L.isGroupRow(it)) { row('g', [{ v: it.no || '' }, { span: W - 1, v: fmark + it.desc }], edit, pos, it, tog); return; }
      if (L.isLineRow(it)) { var lt = lineTotals[it.id]; row('l', [{ v: it.no || '' }, { span: W - 2, v: fmark + it.desc }, { cls: 'num', v: money(lt ? (pay ? lt.earned : lt.amt) : 0) }], edit, pos, it, tog); return; }
      if (L.isSumRow(it)) { row('s', [{ v: it.no || '' }, { span: W - 2, v: it.desc }, { cls: 'num', v: money(pay ? subs[it.id].earned : subs[it.id].amt) }], edit, pos, it); return; }
      if (L.isHeading(it)) { row('n', [{ v: it.no || '' }, { span: W - 1, v: it.desc }], edit, pos, it); return; }
      if (pay) {
        var x = per[it.id] || { prev: 0, cur: 0, total: 0 }, q = function (n) { return n ? Number(n).toLocaleString(undefined, { maximumFractionDigits: 3 }) : '\u2013'; };
        row(it.done > it.qty ? 'over' : '', [{ v: it.no || '' }, { v: it.desc }, { v: it.unit }, { cls: 'num', v: q(it.qty) }, { cls: 'num', v: q(x.prev) }, { cls: 'num cur', v: q(x.cur) }, { cls: 'num', v: q(x.total) }, { cls: 'num', v: pct(it.qty > 0 ? it.done / it.qty * 100 : 0) }, { cls: 'num', v: L.rateStr(it.rate) }, { cls: 'num', v: money(L.itemEarned(it)) }], edit, pos, it);
        return;
      }
      row('', [{ v: it.no || '' }, { v: it.desc }, { v: it.unit }, { cls: 'num', v: it.qty }, { cls: 'num', v: L.rateStr(it.rate) }, { cls: 'num', v: money(L.itemAmount(it)) }], edit, pos, it);
    });
    tb.appendChild(tbd); wrap.appendChild(tb); md.appendChild(wrap);
    if (!pane.firstChild) boqDetail(p, null, 0, pane);
    md.appendChild(pane); list.appendChild(md);
  }

  /* Row menu: insert anywhere, move, edit, delete (like a spreadsheet). */
  function boqRowMenu(p, it, pos) {
    if (!L.rowOpen(p, it)) { if (L.ratesOpen(p) && L.isItemRow(it)) rateForm(p, it); else lockSheet(p, 'items', it); return; }
    var fb = L.itemsOpen(p) ? undefined : it.blk;   // a row of an open supplementary contract stays inside it
    var title = (L.isSumRow(it) || L.isGroupRow(it) || L.isLineRow(it)) ? it.desc : ((it.no ? it.no + ' ' : '') + it.desc);
    var items = [
      { label: t('edit_item'), run: function () { editRow(p, it); } },
      { label: t('insert_above'), run: function () { editRow(p, null, pos, 'item', fb); } },
      { label: t('insert_below'), run: function () { editRow(p, null, pos + 1, 'item', fb); } }
    ];
    if (pos > 0 && (fb === undefined || p.boq[pos - 1].blk === fb)) items.push({ label: t('move_up'), run: function () { p.boq.splice(pos, 1); p.boq.splice(pos - 1, 0, it); save(); renderAll(); } });
    if (pos < p.boq.length - 1 && (fb === undefined || p.boq[pos + 1].blk === fb)) items.push({ label: t('move_down'), run: function () { p.boq.splice(pos, 1); p.boq.splice(pos + 1, 0, it); save(); renderAll(); } });
    items.push({ label: t('delete'), danger: true, run: function () {
      if (!window.confirm(t('cf_delete_row', { name: title }))) return;
      trashPut('boqrow', title, it, { projectId: p.id, index: pos });
      p.boq = p.boq.filter(function (a) { return a.id !== it.id; });
      save(); renderAll(); undoToast();
    } });
    actionSheet(title, items);
  }

  /* One form for every BoQ row type, chosen from a drop-down. */
  function rowKind(it) {
    if (!it) return 'item';
    if (L.isGroupRow(it)) return 'group';
    if (L.isLineRow(it)) return 'line';
    if (L.isSumRow(it)) return 'sum';
    /* a row with a unit is an item still waiting for its quantity (template items start that way), not a plain note */
    return L.isHeading(it) && !String(it.unit || '').trim() ? 'note' : 'item';
  }
  /* least bidder, while bidding: only the rate of an item can be filled in */
  function rateForm(p, it) {
    openForm({
      title: (it.no ? it.no + ' ' : '') + it.desc.slice(0, 60),
      fields: [{ type: 'note', text: t('qty') + ': ' + it.qty + ' ' + it.unit }, { key: 'rate', label: t('rate'), type: 'number', min: 0, value: it.rate || '' }, { type: 'note', text: '🔒 ' + t('lkl_bidr_x') }],
      onSubmit: function (v) { it.rate = Math.max(0, Math.round((v.rate || 0) * 1e4) / 1e4); save(); renderAll(); return null; }
    });
  }
  /* ＋ while the BoQ is locked */
  function addBlocked(p) { if (L.dealStage(p) === 'contract' && canWrite(p, 'b')) addNewWork(p); else lockSheet(p, 'items'); }
  function lockLog(p) {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal'); m.appendChild(el('h2', null, t('lk_log')));
    ((p.deal && p.deal.log) || []).slice().reverse().forEach(function (x) {
      var r = el('div', 'nwrow'); r.appendChild(el('b', null, t('lka_' + x.act))); r.appendChild(el('small', 'muted', fmtDateTime(x.at) + (x.by ? ' · ' + x.by : '')));
      if (x.why) r.appendChild(el('span', null, x.why));
      if ((x.act === 'relock' || x.act === 'addendum') && seesCosts(p)) r.appendChild(el('span', null, money(x.was) + ' → ' + money(x.now)));
      m.appendChild(r);
    });
    m.appendChild(btn(t('close'), 'block', function () { document.body.removeChild(ov); })); ov.appendChild(m); document.body.appendChild(ov);
  }
  function editRow(p, it, pos, kind0, blkOnly) {
    if (it && !L.rowOpen(p, it)) { if (L.ratesOpen(p) && L.isItemRow(it)) rateForm(p, it); else lockSheet(p, 'items', it); return; }
    if (!it && !L.itemsOpen(p) && !blkOnly) { addBlocked(p); return; }
    if (it && !L.itemsOpen(p)) blkOnly = it.blk;
    var isNew = !it;
    var x = it || { no: '', desc: '', unit: '', qty: '', rate: '' };
    var startKind = isNew ? (kind0 || 'item') : rowKind(it);
    var SHOW_NO = { key: 'kind', values: ['item', 'note'] }, SHOW_ITEM = { key: 'kind', values: ['item'] };
    /* a new row joins the block of the row it is inserted next to; an old row keeps its own */
    var blk0 = it ? (it.blk || '') : (pos != null && p.boq[Math.min(pos, p.boq.length) - 1] ? p.boq[Math.min(pos, p.boq.length) - 1].blk || '' : (p.boq.length && pos == null ? p.boq[p.boq.length - 1].blk || '' : ''));
    openForm({
      title: isNew ? t('add_row') : t('edit_item'),
      fields: [
        { key: 'kind', label: t('row_type'), type: 'select', value: startKind, options: [
          { value: 'item', label: t('rt_item') }, { value: 'note', label: t('rt_note') }, { value: 'line', label: t('rt_line') },
          { value: 'sum', label: t('rt_sum') }, { value: 'group', label: t('rt_group') }] },
        { key: 'no', label: t('item_no'), type: 'text', value: x.no, max: 20, showFor: SHOW_NO },
        { key: 'desc', label: t('item_desc'), type: 'text', value: x.desc, max: 120 },
        { key: 'unit', label: t('unit'), type: 'text', value: x.unit, max: 12, showFor: SHOW_ITEM },
        { key: 'qty', label: t('qty'), type: 'number', min: 0, value: x.qty || '', showFor: SHOW_ITEM },
        { key: 'rate', label: t('rate'), type: 'number', min: 0, value: x.rate || '', showFor: SHOW_ITEM },
        { type: 'note', text: x.ref > 0 ? t('tp_ref_note', { r: money(x.ref) }) : '', showFor: x.ref > 0 ? SHOW_ITEM : { key: 'kind', values: ['-'] } },
        { type: 'note', text: t('rt_item_note'), showFor: SHOW_ITEM },
        { type: 'note', text: t('rt_note_note'), showFor: { key: 'kind', values: ['note'] } },
        { type: 'note', text: t('rt_line_note'), showFor: { key: 'kind', values: ['line'] } },
        { type: 'note', text: t('rt_sum_note'), showFor: { key: 'kind', values: ['sum'] } },
        { type: 'note', text: t('rt_group_note'), showFor: { key: 'kind', values: ['group'] } }
      ].concat(p.blocks && p.blocks.length && !blkOnly ? [{ key: 'blk', label: t('block'), type: 'select', value: blk0, options: [{ value: '', label: '—' }].concat(p.blocks.map(function (b) { return { value: b.id, label: b.name }; })) }] : []),
      onSubmit: function (v) {
        var desc = v.desc;
        if (v.kind === 'sum' && !desc) desc = L.SUM_DEFAULT;
        if (!desc) return t('required');
        var f = { id: it ? it.id : 0, desc: desc, no: '', unit: '', qty: 0, rate: 0, done: it ? it.done : 0 };
        if (v.kind === 'item' || v.kind === 'note') f.no = v.no;
        if (v.kind === 'item') { f.unit = v.unit; f.qty = v.qty; f.rate = v.rate; }
        if (v.kind === 'note') f.done = 0;
        if (v.kind === 'line' || v.kind === 'sum' || v.kind === 'group') f.kind = v.kind;
        if (blkOnly) f.blk = blkOnly;
        else if (v.blk && (p.blocks || []).some(function (b) { return b.id === v.blk; })) f.blk = v.blk;
        var ni = L.sanitizeBoqItem(f);
        if (!ni) return t('required');
        if (isNew) {
          if (p.boq.length >= 3000) return t('required');
          if (pos == null) p.boq.push(ni); else p.boq.splice(Math.max(0, Math.min(pos, p.boq.length)), 0, ni);
        } else {
          var at = p.boq.indexOf(it);
          if (at >= 0) p.boq[at] = ni;
        }
        save(); renderAll();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('cf_delete_row', { name: (it.no ? it.no + ' ' : '') + it.desc }))) return false;
        trashPut('boqrow', (it.no ? it.no + ' ' : '') + it.desc, it, { projectId: p.id, index: p.boq.indexOf(it) });
        p.boq = p.boq.filter(function (a) { return a.id !== it.id; });
        save(); renderAll(); undoToast();
        return true;
      }
    });
  }

  /* Excel BoQ import: pick the sheet, check the detected row types, then replace or add */
  function boqImportPreview(p, sheets, onCancel) {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal importmodal');
    var cur = 0, mode = p.boq.length ? 'replace' : 'add', withDone = true, dz = !!p.isDesign, withQty = true, withRate = true;
    /* a file with several BoQ sheets (one per building) can become blocks: summary sheets and empty ones are left unticked */
    var asBlocks = false, chosen = sheets.map(function (sh) { return sh.res.counts.item + sh.res.counts.row >= 3 && !/\bsumm?(ary)?\b|\bsum\d?\b|\bsu\d\b|\s[sS]$|take-?off|rebar|\bbar\b|\bcover\b/i.test(sh.name); });
    var canBlocks = sheets.length > 1 && chosen.filter(Boolean).length > 1;
    if (canBlocks) asBlocks = true;
    /* design documents: quantities and rates can each be left out (at least one stays: an item with neither is just a note row) */
    function adj(i) { return dz ? { qty: withQty ? i.qty : 0, rate: withRate ? i.rate : 0 } : { qty: i.qty, rate: i.rate }; }
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    var TAG = { item: 'rt_item', row: 'rt_note', line: 'rt_line', sum: 'rt_sum', group: 'rt_group' };
    function draw() {
      var res = sheets[cur].res;
      m.textContent = '';
      m.appendChild(el('h2', null, t('import_preview')));
      if (canBlocks) {
        [[true, 'import_blocks_all'], [false, 'import_blocks_one']].forEach(function (o) {
          var lab = el('label', 'check'), rb = el('input');
          rb.type = 'radio'; rb.name = 'impblocks'; rb.checked = asBlocks === o[0];
          rb.addEventListener('change', function () { asBlocks = o[0]; draw(); });
          lab.appendChild(rb); lab.appendChild(el('span', null, ' ' + t(o[1]))); m.appendChild(lab);
        });
      }
      if (asBlocks) {
        m.appendChild(el('p', 'muted small', t('import_blocks_pick')));
        sheets.forEach(function (sh, i) {
          var lb = el('label', 'check'), cb = el('input');
          cb.type = 'checkbox'; cb.checked = chosen[i];
          cb.addEventListener('change', function () { chosen[i] = cb.checked; draw(); });
          lb.appendChild(cb); lb.appendChild(el('span', null, ' ' + sh.name + ' (' + (sh.res.counts.item + sh.res.counts.row) + ')')); m.appendChild(lb);
        });
        var nItems = 0, nTotal = 0;
        sheets.forEach(function (sh, i) { if (chosen[i]) sh.res.items.forEach(function (x) { if (x.type === 'item') { nItems++; nTotal += adj(x.item).qty * adj(x.item).rate; } }); });
        m.appendChild(el('p', 'small', t('import_blocks_sum', { b: chosen.filter(Boolean).length, i: nItems, tot: money(nTotal) })));
      }
      if (sheets.length > 1 && !asBlocks) {
        var sel = el('select');
        sheets.forEach(function (sh, i) { sel.appendChild(option(String(i), sh.name)); });
        sel.value = String(cur);
        sel.addEventListener('change', function () { cur = Number(sel.value); draw(); });
        m.appendChild(sel);
      }
      var total = 0;
      res.items.forEach(function (x) { if (x.type === 'item') { var ad = adj(x.item); total += ad.qty * ad.rate; } });
      var c = res.counts;
      if (!asBlocks) m.appendChild(el('p', 'small', t('import_counts', { i: c.item, r: c.row, l: c.line, g: c.group, s: c.sum, tot: money(total) })));
      if (res.skipped && !asBlocks) m.appendChild(el('p', 'muted small', t('import_skipped', { n: res.skipped })));
      var list = el('div', 'importlist');
      (asBlocks ? [] : res.items).forEach(function (x) {
        var r = el('div', 'improw imp-' + x.type);
        r.appendChild(el('span', 'boqtag', t(TAG[x.type])));
        var tx = el('span', 'stext');
        tx.appendChild(el('b', null, (x.item.no ? x.item.no + ' ' : '') + x.item.desc));
        if (x.type === 'item') tx.appendChild(el('small', 'muted', adj(x.item).qty + ' ' + x.item.unit + ' × ' + adj(x.item).rate + (!dz && withDone && x.item.done > 0 ? ' · ' + t('import_qty_done') + ' ' + x.item.done : '')));
        r.appendChild(tx);
        list.appendChild(r);
      });
      if (!asBlocks) m.appendChild(list);
      if (dz) {
        [['qty', 'dz_imp_qty'], ['rate', 'dz_imp_rate']].forEach(function (o) {
          var lb = el('label', 'check'), cb = el('input');
          cb.type = 'checkbox'; cb.checked = o[0] === 'qty' ? withQty : withRate;
          cb.addEventListener('change', function () {
            if (o[0] === 'qty') withQty = cb.checked; else withRate = cb.checked;
            if (!withQty && !withRate) { if (o[0] === 'qty') withRate = true; else withQty = true; toast(t('dz_imp_one')); }
            draw();
          });
          lb.appendChild(cb); lb.appendChild(el('span', null, ' ' + t(o[1]))); m.appendChild(lb);
        });
      }
      if ((asBlocks ? sheets.some(function (sh, i) { return chosen[i] && sh.res.withDone; }) : res.withDone) && !dz) {
        var dl = el('label', 'check'), dc = el('input');
        dc.type = 'checkbox'; dc.checked = withDone;
        dc.addEventListener('change', function () { withDone = dc.checked; draw(); });
        dl.appendChild(dc); dl.appendChild(el('span', null, ' ' + t('import_with_done', { n: asBlocks ? sheets.reduce(function (a, sh, i) { return a + (chosen[i] ? sh.res.withDone || 0 : 0); }, 0) : res.withDone })));
        m.appendChild(dl);
      }
      if (p.boq.length) {
        var opts = el('div', 'impmode');
        [['replace', 'import_replace'], ['add', 'import_add']].forEach(function (o) {
          var lab = el('label', 'check'), rb = el('input');
          rb.type = 'radio'; rb.name = 'impmode'; rb.checked = mode === o[0];
          rb.addEventListener('change', function () { mode = o[0]; });
          lab.appendChild(rb); lab.appendChild(el('span', null, ' ' + t(o[1], { n: p.boq.length })));
          opts.appendChild(lab);
        });
        m.appendChild(opts);
      }
      m.appendChild(btn(t('import_do'), 'block primary', function () {
        if (mode === 'replace' && p.boq.length && !window.confirm(t('import_replace_confirm', { name: p.name, n: p.boq.length }))) return;
        rpTake(p, t('rp_import'), 'auto');
        var before = p.boq.slice(), blocksBefore = (p.blocks || []).slice(), made = [];
        function conv(x) { var i = x.item; i.id = L.newId(); if (!withDone || dz) i.done = 0; if (dz) { var ad = adj(i); i.qty = ad.qty; i.rate = ad.rate; } return i; }
        var next;
        if (asBlocks) {
          /* one block per ticked sheet; the sheet's rows carry its id */
          next = [];
          sheets.forEach(function (sh, si) {
            if (!chosen[si]) return;
            var bid = L.newBlockId() + si.toString(36);
            made.push({ id: bid.slice(0, 12), name: String(sh.key || sh.name).trim().slice(0, 60) || ('Block ' + (si + 1)), start: '', end: '' });
            sh.res.items.forEach(function (x) { var i = conv(x); i.blk = made[made.length - 1].id; next.push(i); });
          });
          if (!next.length) { toast(t('import_no_boq')); return; }
        } else next = res.items.map(conv);
        p.boq = (mode === 'replace' ? next : p.boq.concat(next)).slice(0, 3000);
        if (asBlocks) p.blocks = (mode === 'replace' ? [] : (p.blocks || [])).concat(made).slice(0, 60);
        else if (mode === 'replace') p.blocks = [];
        p.boqLines = 2;
        if (p.onImported) { close(); p.onImported(); return; }
        save(); renderAll(); close();
        toast(t('import_done', { n: next.length }), { label: t('undo'), run: function () { p.boq = before; p.blocks = blocksBefore; save(); renderAll(); } });
      }));
      m.appendChild(btn(t('cancel'), 'block', function () { close(); if (onCancel) onCancel(); }));
    }
    draw();
    ov.appendChild(m);
    document.body.appendChild(ov);
  }

  /* New project from a BoQ file: the project is created from the file name and only kept when the import goes through */
  /* project type for a new project: Building, Road, Blank or any saved preset; the last choice is remembered */
  function chooseType(next) {
    var lib = window.CBSched.presetLibrary(state.settings.presets, state.settings.hiddenPresets);
    var opts = [{ value: 'b_building', label: t('type_building') }, { value: 'b_road', label: t('type_road') }, { value: '', label: t('type_blank') }];
    lib.forEach(function (x) { if (x.id !== 'b_building' && x.id !== 'b_road') opts.push({ value: x.id, label: '📦 ' + x.name }); });
    var cur = state.settings.newType === '-' ? '' : (state.settings.newType || 'b_building');   // '-' = blank was chosen last time; nothing chosen yet = Building
    if (!opts.some(function (o) { return o.value === cur; })) cur = 'b_building';
    openForm({
      title: t('type_title'), submitLabel: t('type_next'),
      fields: [{ key: 'type', label: t('type_label'), type: 'select', value: cur, options: opts }],
      onSubmit: function (v) {
        state.settings.newType = v.type || '-'; save();
        var pre = lib.filter(function (x) { return x.id === v.type; })[0] || null;
        next(pre);
        return null;
      }
    });
  }
  function startFrom(np, pre) {
    if (!pre) return;
    var modes = { prod: 'replace', mp: 'replace', eq: 'replace', cf: 'replace' };
    if (pre.id === 'b_building' && state.settings.prodDefault) delete modes.prod;
    window.CBSched.applyPreset(np, pre, modes);
  }
  var boqPre = null;
  function newProjectFromBoq() {
    chooseType(function (pre) {
      var np = L.sanitizeProject({ name: '', vat: 15, wht: 3, retention: 5, advancePct: 20, recoveryPct: 20, vatWhtPct: 50, sched: { prod: state.settings.prodDefault || undefined } }, state.projects.length + 1);
      boqNew = np; boqTarget = np; boqPre = pre;
      $('boqFile').click();
    });
  }
  function adoptNew(p, file) {
    if (boqNew !== p) return null;
    boqNew = null; startFrom(p, boqPre); boqPre = null;
    p.name = (file.name || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 80) || t('project');
    state.projects.push(p);
    ui.projectId = p.id; ui.section = 'schedule';
    showView('projects'); save(); renderAll(); window.scrollTo(0, 0);
    return function () {   // cancelled: do not keep an empty project
      if (p.boq.length) return;
      state.projects = state.projects.filter(function (x) { return x !== p; });
      ui.projectId = null; save(); renderAll();
    };
  }

  $('boqFile').addEventListener('change', function () {
    var file = this.files && this.files[0];
    var input = this;
    var p = boqTarget;
    if (!file || !p || (!p.isDesign && p.boq && p.boq.length && !L.itemsOpen(p))) { input.value = ''; return; }
    var reader = new FileReader();
    reader.onerror = function () { toast(t('restore_fail')); input.value = ''; };
    if (/\.xlsx$/i.test(file.name) || (file.type || '').indexOf('spreadsheetml') >= 0) {
      reader.onload = function () {
        input.value = '';
        window.CBXlsxRead.read(reader.result).then(function (all) {
          var found = [];
          all.forEach(function (sh) { var res = L.boqFromRows(sh.rows); if (res && res.items.length) found.push({ name: sh.name + ' (' + res.items.length + ')', res: res, key: sh.name }); });
          found.sort(function (a, b) { return (/boq|bill|quantit/i.test(b.key) ? 1 : 0) - (/boq|bill|quantit/i.test(a.key) ? 1 : 0); });
          if (!found.length) { boqNew = null; toast(t('import_no_boq')); return; }
          boqImportPreview(p, found, adoptNew(p, file));
        }).catch(function () { toast(t('restore_fail')); });
      };
      reader.readAsArrayBuffer(file);
      return;
    }
    reader.onload = function () {
      input.value = '';
      var res = L.boqFromCsv(String(reader.result || ''));
      if (!res.items.length) { boqNew = null; toast(t('restore_fail')); return; }
      if (p.isDesign) {   // design documents: choose whether quantities and rates come along
        var yn = [{ value: '1', label: t('dz_imp_yes') }, { value: '0', label: t('dz_imp_no') }];
        openForm({
          title: t('import_preview'),
          fields: [{ type: 'note', text: t('boq_import_confirm', { n: res.items.length }) },
            { key: 'qty', label: t('dz_imp_qty'), type: 'select', value: '1', options: yn }, { key: 'rate', label: t('dz_imp_rate'), type: 'select', value: '1', options: yn }],
          onSubmit: function (v) {
            if (v.qty !== '1' && v.rate !== '1') return t('dz_imp_one');
            rpTake(p, t('rp_import'), 'auto');
            var before = p.boq.slice();
            res.items.forEach(function (i) { i.id = L.newId(); i.done = 0; if (v.qty !== '1') i.qty = 0; if (v.rate !== '1') i.rate = 0; p.boq.push(i); });
            p.boq = p.boq.slice(0, 3000);
            save(); renderAll();
            toast(t('import_done', { n: res.items.length }), { label: t('undo'), run: function () { p.boq = before; save(); renderAll(); } });
            return null;
          }
        });
        return;
      }
      if (!window.confirm(t('boq_import_confirm', { n: res.items.length }))) { boqNew = null; return; }
      adoptNew(p, file);
      res.items.forEach(function (i) { i.id = L.newId(); p.boq.push(i); });
      p.boq = p.boq.slice(0, 3000);
      if (p.onImported) { p.onImported(); return; }
      save(); renderAll();
      toast(t('restored') + (res.skipped ? ' (' + res.skipped + ' ' + t('skipped') + ')' : ''));
    };
    reader.readAsText(file);
  });

  /* --- budget --- */
  function secBudget(body, p) {
    var s = L.projectSummary(state, p.id);
    var pn = panel(t('budget_by_code'), { key: 'budget_code', sum: '' });
    L.CODES.forEach(function (c) {
      var budget = p.budgets[c] || 0, actual = s.costByCode[c];
      if (!budget && !actual) return;
      var row = el('div', 'bar-row');
      var top = el('div', 'bar-top');
      top.appendChild(el('span', null, codeLabel(c)));
      var right = money(actual) + (budget ? ' / ' + money(budget) : ' (' + t('no_budget') + ')');
      var span = el('span', null, right);
      if (budget && actual > budget) span.style.color = 'var(--out)';
      top.appendChild(span);
      row.appendChild(top);
      if (budget) row.appendChild(budgetBar(actual, budget));
      pn.appendChild(row);
    });
    pn.appendChild(kv(t('budget_total'), money(s.budgetTotal), 'total'));
    pn.appendChild(kv(t('actual_cost'), money(s.costTotal)));
    pn.appendChild(kv(t('remaining'), money(s.budgetRemaining), s.budgetTotal > 0 ? (s.budgetRemaining < 0 ? 'neg' : 'pos') : ''));
    body.appendChild(pn);
    body.appendChild(btn(t('edit_budget'), 'primary block', function () { editBudget(p); }));
  }

  function editBudget(p) {
    openForm({
      title: t('edit_budget'),
      fields: L.CODES.map(function (c) {
        return { key: c, label: codeLabel(c), type: 'number', min: 0, value: p.budgets[c] || '' };
      }),
      onSubmit: function (v) {
        var b = {};
        L.CODES.forEach(function (c) { if (v[c] > 0) b[c] = L.round2(v[c]); });
        p.budgets = b;
        save(); renderAll();
        return null;
      },
      focus: false
    });
  }

  /* --- project details --- */
  function projectFields(p) {
    return [
      { key: 'name', label: t('proj_name'), type: 'text', value: p.name, required: true },
      { key: 'client', label: t('client_name'), type: 'text', value: p.client },
      { key: 'location', label: t('location'), type: 'text', value: p.location },
      { key: 'contractor', label: t('contractor_name'), type: 'text', value: p.contractor },
      { key: 'contractSum', label: t('contract_sum'), type: 'number', min: 0, value: p.contractSum || '' },
      { key: 'advancePct', label: t('advance_pct'), type: 'number', min: 0, max: 100, value: p.advancePct },
      { key: 'recoveryPct', label: t('recovery_pct'), type: 'number', min: 0, max: 100, value: p.recoveryPct },
      { key: 'vat', label: t('vat_pct'), type: 'number', min: 0, max: 100, value: p.vat },
      { key: 'retention', label: t('retention_pct'), type: 'number', min: 0, max: 100, value: p.retention },
      { key: 'wht', label: t('wht_pct'), type: 'number', min: 0, max: 100, value: p.wht },
      { key: 'whtOnAdv', label: t('wht_on_adv'), type: 'select', value: p.whtOnAdv === 'pay' ? 'pay' : 'adv', options: [{ value: 'adv', label: t('wht_on_adv_adv') }, { value: 'pay', label: t('wht_on_adv_pay') }] },
      { key: 'vatWhtPct', label: t('vat_wht_pct'), type: 'number', min: 0, max: 100, value: p.vatWhtPct },
      { key: 'variation', label: t('variation_total'), type: 'number', min: 0, value: p.variation || '' },
      { key: 'supplementary', label: t('supplementary_total'), type: 'number', min: 0, value: p.supplementary || '' },
      { key: 'rebate', label: t('rebate_pct'), type: 'number', min: 0, max: 100, value: p.rebate || '' },
      { key: 'startDate', label: t('start_date'), type: 'date', value: p.startDate },
      { key: 'endDate', label: t('end_date'), type: 'date', value: p.endDate },
      { key: 'approveDays', label: t('approve_days'), type: 'number', min: 1, max: 365, value: p.approveDays, noCalc: true },
      { key: 'payDays', label: t('pay_days'), type: 'number', min: 1, max: 365, value: p.payDays, noCalc: true },
      { key: 'decimals', label: t('qty_decimals'), type: 'number', min: 0, max: 4, value: p.decimals == null ? 2 : p.decimals, noCalc: true }
    ];
  }
  /* a project that is still only design documents has no contract terms: no sum, advance, retention, taxes, contractor */
  function isDocOnly(p) { return !!(p && p.design && p.docOnly); }
  function designFields(p) {
    return [
      { key: 'name', label: t('proj_name'), type: 'text', value: p.name, required: true },
      { key: 'client', label: t('client_name'), type: 'text', value: p.client },
      { key: 'location', label: t('location'), type: 'text', value: p.location },
      { key: 'startDate', label: t('dz_plan_start'), type: 'date', value: p.startDate },
      { key: 'endDate', label: t('dz_plan_end'), type: 'date', value: p.endDate },
      { key: 'decimals', label: t('qty_decimals'), type: 'number', min: 0, max: 4, value: p.decimals == null ? 2 : p.decimals, noCalc: true }
    ];
  }
  function applyDesignValues(p, v) {
    p.name = v.name.slice(0, 60); p.client = v.client.slice(0, 60); p.location = v.location.slice(0, 60);
    p.startDate = L.isDate(v.startDate) ? v.startDate : ''; p.endDate = L.isDate(v.endDate) ? v.endDate : '';
    if (p.startDate && p.sched) p.sched.start = p.startDate;
    p.decimals = Math.min(4, Math.max(0, Math.round(v.decimals))); if (!isFinite(p.decimals)) p.decimals = 2;
  }
  function applyProjectValues(p, v) {
    p.name = v.name.slice(0, 60); p.client = v.client.slice(0, 60); p.location = v.location.slice(0, 60);
    p.contractSum = Math.max(0, L.round2(v.contractSum));
    p.advancePct = Math.min(100, Math.max(0, Math.round(v.advancePct * 1e6) / 1e6));
    p.recoveryPct = Math.min(100, Math.max(0, L.round2(v.recoveryPct)));
    p.vatWhtPct = Math.min(100, Math.max(0, L.round2(v.vatWhtPct)));
    p.vat = Math.min(100, Math.max(0, L.round2(v.vat)));
    // the advance received is a % of the contract sum including VAT
    p.advance = p.contractSum > 0 ? L.round2(L.contractWithVat(p) * p.advancePct / 100 + L.suppAdvance(p)) : p.advance;
    p.wht = Math.min(100, Math.max(0, L.round2(v.wht)));
    // changing where withholding is taken changes the balances once an advance was received: ask first
    var mode = v.whtOnAdv === 'pay' ? 'pay' : 'adv';
    if (mode !== (p.whtOnAdv === 'pay' ? 'pay' : 'adv') && L.advanceCalc(p).received > 0 && !window.confirm(t('wht_on_adv_confirm'))) mode = p.whtOnAdv === 'pay' ? 'pay' : 'adv';
    p.whtOnAdv = mode;
    p.retention = Math.min(100, Math.max(0, L.round2(v.retention)));
    p.contractor = v.contractor.slice(0, 60); p.variation = Math.max(0, L.round2(v.variation)); p.supplementary = Math.max(0, L.round2(v.supplementary)); p.rebate = Math.min(100, Math.max(0, L.round2(v.rebate)));
    p.startDate = L.isDate(v.startDate) ? v.startDate : '';
    if (p.startDate && p.sched) p.sched.start = p.startDate;   // the schedule follows the project start date
    p.endDate = L.isDate(v.endDate) ? v.endDate : '';
    p.decimals = Math.min(4, Math.max(0, Math.round(v.decimals))); if (!isFinite(p.decimals)) p.decimals = 2;
    p.approveDays = Math.min(365, Math.max(1, Math.round(v.approveDays) || 14));
    p.payDays = Math.min(365, Math.max(1, Math.round(v.payDays) || 21));
  }
  function editProject(p) {
    openForm({
      title: t('edit_project'),
      fields: isDocOnly(p) ? designFields(p) : projectFields(p),
      onSubmit: function (v) { if (isDocOnly(p)) applyDesignValues(p, v); else applyProjectValues(p, v); save(); renderAll(); return null; },
      focus: false
    });
  }
  function newProject() {
    // VAT 15%, retention 5%, withholding 3% and advance 20% are starting values only: set them to what your contract says.
    var p = L.sanitizeProject({ name: '', vat: 15, wht: 3, retention: 5, advancePct: 20, recoveryPct: 20, vatWhtPct: 50, sched: { prod: state.settings.prodDefault || undefined } }, state.projects.length + 1);
    p.name = '';
    chooseType(function (pre) {
      window.setTimeout(function () {
        newProjectForm(p, pre);
      }, 30);
    });
  }
  /* keep the structure of a Documents project's BoQ as your own template for new Documents projects */
  function saveAsTemplate(p) {
    var src = isDocOnly(p) ? (p.design && p.design.boq) : p.boq;
    var items = src ? src.filter(function (i) { return i.unit; }).length : 0;
    if (!items) { toast(t('tpl_save_empty')); return; }
    openForm({
      title: t('tpl_save'),
      fields: [{ type: 'note', text: t('tpl_save_note', { n: items }) }, { key: 'name', label: t('tp_name'), type: 'text', value: p.name, max: 80, required: true }],
      onSubmit: function (v) {
        var tpl = L.userTemplateFromBoq(src, v.name.trim(), t('tpl_general'), p.name);
        if (!tpl) return t('tpl_save_empty');
        var list = state.settings.userTemplates || (state.settings.userTemplates = []);
        var same = list.filter(function (x) { return x.name.toLowerCase() === tpl.name.toLowerCase(); })[0];
        if (same) list.splice(list.indexOf(same), 1);
        if (list.length >= 20) return t('tpl_save_full');
        list.push(tpl); save(); toast(t('tpl_saved', { name: tpl.name }));
        return null;
      }
    });
  }
  /* New project with documents: the Building template (or an empty project) fills the project's own design BoQ */
  function docsWizard() {
    var p = L.sanitizeProject({ name: '', vat: 15, wht: 3, retention: 5, advancePct: 20, recoveryPct: 20, vatWhtPct: 50, sched: { prod: state.settings.prodDefault || undefined } }, state.projects.length + 1), made = null;
    p.name = '';
    window.CBTemplateWizard.open({
      t: t, template: window.CBTemplates.building, templates: [window.CBTemplates.building, window.CBTemplates.hospital, window.CBTemplates.office].concat(state.settings.userTemplates || []), toast: toast, docs: true,
      onDeleteTemplate: function (id) { state.settings.userTemplates = (state.settings.userTemplates || []).filter(function (x) { return x.id !== id; }); save(); },
      zone: (state.settings.priceLib && state.settings.priceLib.zone) || '',
      onCreate: function (r) {
        p.name = r.name; p.design = L.newDesign(r.rows || [], r.blocks || []); p.docOnly = true;
        if (r.zone) { if (!state.settings.priceLib) state.settings.priceLib = L.sanitizePriceLib(null); state.settings.priceLib.zone = r.zone; }
        state.projects.push(p); made = r; save();
      },
      onOpen: function () {
        ui.projectId = p.id; ui.listOpen = ''; ui.space = 'design'; ui.tab = 'overview'; ui.section = 'design';
        window.CBDesignUI.reset(p.id); if (made && made.rows) window.CBDesignUI.openStep(p.id, 'boq');
        showView('projects'); save(); renderAll(); window.scrollTo(0, 0);
      }
    });
  }
  function newProjectForm(p, pre, rows) {
    openForm({
      title: t('new_project'),
      fields: (rows ? [{ type: 'note', text: t('tp_review', { n: rows.filter(function (i) { return i.unit; }).length }) }] : []).concat(projectFields(p)),
      onSubmit: function (v) {
        applyProjectValues(p, v); startFrom(p, pre);
        if (rows) p.boq = rows;
        state.projects.push(p);
        ui.projectId = p.id; ui.listOpen = ''; ui.section = rows ? 'boq' : 'overview';
        save(); renderAll();
        return null;
      }
    });
  }


  /* --- design documents (own BoQ, takeoff and bars, apart from the contract ones) --- */
  /* shared Documents projects: one editor at a time. The lock stays until its holder taps Finish editing or the owner takes over. It is kept in the design data and goes to the others with the sync. */
  function myUid() { try { return (window.__cloudCfg && window.__cloudCfg().uid) || ''; } catch (e) { return ''; } }
  function myLabel() { try { var c = window.__cloudCfg(); return (c.profile && c.profile.name) || c.email || ''; } catch (e) { return ''; } }
  function liveLock(p) { var k = p.design && p.design.lock; return k && k.u ? k : null; }
  function holdsLock(p) { var k = liveLock(p); return !!k && k.u === myUid(); }
  function canDesign(p) {
    if (curRole(p) === 'site' || !canWrite(p, 'info')) return false;
    var r = p && p.real || p;
    return !r.sync || !r.design || holdsLock(r);
  }
  function designLockPanel(p) {
    p = p.real || p;
    if (!p.sync || !p.design || !(curRole(p) !== 'site' && canWrite(p, 'info'))) return null;
    var pn = panel(t('lk_title')), k = liveLock(p), me = myUid();
    function go(fn) { return function () { fn(); save(); renderAll(); if (window.__syncNow) window.__syncNow(); }; }
    function mk(label, cls, fn) { var b = btn(label, cls, fn); b.setAttribute('data-ro', '1'); return b; }
    if (k && k.u === me) {
      pn.appendChild(el('p', 'muted small', t('lk_mine')));
      pn.appendChild(mk(t('lk_finish'), 'block', go(function () { delete p.design.lock; })));
    } else if (k) {
      pn.appendChild(el('p', 'warn', t('lk_other', { n: k.n || '?', d: fmtDateTime(k.at) })));
      if (curRole(p) === 'owner') pn.appendChild(mk(t('lk_take'), 'block', function () { if (window.confirm(t('lk_take_ask', { n: k.n || '?' }))) go(function () { p.design.lock = { u: me, n: myLabel(), at: Date.now() }; })(); }));
    } else {
      pn.appendChild(el('p', 'muted small', t('lk_free')));
      pn.appendChild(mk(t('lk_start'), 'primary block', go(function () { p.design.lock = { u: me, n: myLabel(), at: Date.now() }; })));
    }
    return pn;
  }

  function designHelpers() {
    return {
      print: printDoc, lang: function () { return state.settings.lang; }, closeForm: function () { rollbackForm(); closeModal('formModal'); }, t: t, el: el, btn: btn, kv: kv, panel: panel, money: money, fmtDate: fmtDate, toast: toast, openForm: openForm, save: save, renderAll: renderAll,
      actionSheet: actionSheet, rowKind: rowKind, canEdit: canDesign, lockPanel: designLockPanel, sharePanel: function (p) { return window.__projectSharePanel ? window.__projectSharePanel(p.real || p) : null; }, checkpoint: function (p, label) { return rpTake(p, label, 'auto'); }, restoreMenu: rpMenu, fold: foldRow, dropBtn: dropBtn, dropItems: dropItems, moreBar: moreBar,
      canPrice: function (p) { return L.canEditPrices(p ? curRole(p) : '', state.projects.map(curRole)); },
      projects: function () { return state.projects; },
      /* the takeoff and bar editors work on anything shaped like a project: this stand-in hands them the design data */
      view: designView,
      printDesign: function (p) {
        var d = p.design, DN = { boq: t('dz_step_boq'), takeoff: t('dz_step_takeoff'), bars: t('dz_step_bars') };
        var blocks = [{ title: t('dz_title'), head: [{ h: t('dz_doc') }, { h: t('dz_doc_no') }, { h: t('dz_rev') }, { h: t('date') }, { h: t('dz_status') }, { h: t('dz_doc_title') }],
          rows: L.DOC_KEYS.map(function (k) { var x = d.docs[k]; return [DN[k], x.no, x.rev, x.date, t('dz_s_' + x.status), x.title]; }) }];
        L.DOC_KEYS.forEach(function (k) {
          var x = d.docs[k];
          var rows = [[t('dz_prepared'), x.prep.name, x.prep.pos, x.prep.date, ''], [t('dz_checked'), x.chk.name, x.chk.pos, x.chk.date, ''], [t('dz_approved'), x.app.name, x.app.pos, x.app.date, '']];
          blocks.push({ title: DN[k] + ' · ' + x.no + ' · ' + t('dz_rev') + ' ' + x.rev + (x.purpose ? ' · ' + x.purpose : ''),
            head: [{ h: '' }, { h: t('dz_name') }, { h: t('dz_position') }, { h: t('date') }, { h: t('dz_signature') }], rows: rows });
        });
        var v = designView(p), items = d.boq.filter(L.isItemRow);
        blocks.push({ title: t('dz_step_boq'), head: [{ h: t('item_no') }, { h: t('item_desc') }, { h: t('unit') }, { h: t('qty'), n: 1 }, { h: t('rate'), n: 1 }, { h: t('dz_amount'), n: 1 }],
          rows: d.boq.map(function (i) { return L.isItemRow(i) ? [i.no, i.desc, i.unit, String(i.qty), L.rateStr(i.rate), money(L.itemAmount(i))] : [i.no, i.desc, '', '', '', '']; }),
          totals: [[t('dz_total'), money(window.CBDesignUI.total(d)), 'b']] });
        var meas = [];
        items.forEach(function (it) {
          var q = 0, kg = 0;
          try { q = Number(window.CPQTO.totals(v)[window.CPQTO.itemKey(it)]) || 0; } catch (e) {}
          try { kg = Number(window.CPBARC.totalFor(v, it)) || 0; } catch (e) {}
          if (q) meas.push([it.no, it.desc, it.unit, String(Math.round(q * 1e4) / 1e4), String(it.qty)]);
          if (kg) meas.push([it.no, it.desc + ' (' + t('dz_step_bars') + ')', it.unit, String(Math.round(kg * 1e3) / 1e3), String(it.qty)]);
        });
        if (meas.length) blocks.push({ title: t('dz_measured'), head: [{ h: t('item_no') }, { h: t('item_desc') }, { h: t('unit') }, { h: t('dz_measured_col'), n: 1 }, { h: t('dz_boq_col'), n: 1 }], rows: meas });
        var ttl = t('dz_title') + ' – ' + p.name;
        printDoc(ttl, window.CBPrint.tableHtml({ title: ttl, lang: state.settings.lang, sub: [d.info.projectNo, p.client, p.location].filter(Boolean).join(' · '),
          meta: projInfo(p, true).concat([[t('dz_consultant'), d.info.consultant || '–'], [t('dz_description'), d.info.description || '–']]), blocks: blocks, note: '', sign: true }));
      },
      docOnly: isDocOnly,
      tpls: function () { if (!state.settings.analysisLib) state.settings.analysisLib = []; return state.settings.analysisLib; },
      lib: function () { if (!state.settings.priceLib) state.settings.priceLib = L.sanitizePriceLib(null); return state.settings.priceLib; },
      startContract: function (p) {
        openForm({
          title: t('dz_start_contract'),
          fields: [{ type: 'note', text: t('dz_start_contract_ask') }].concat(projectFields(p).filter(function (f) { return ['name', 'client', 'location', 'startDate', 'endDate', 'decimals'].indexOf(f.key) < 0; })),
          onSubmit: function (v) {
            rpTake(p, t('dz_start_contract'), 'auto');
            applyProjectValues(p, Object.assign({ name: p.name, client: p.client, location: p.location, startDate: p.startDate, endDate: p.endDate, decimals: p.decimals }, v));
            p.boq = p.design.boq.map(function (i) { var c = JSON.parse(JSON.stringify(i)); c.id = L.newId(); c.dref = i.id; c.done = 0; delete c.hist; return c; }); p.boqLines = 2;
            p.docOnly = false; ui.section = 'overview'; ui.tab = 'overview'; ui.listOpen = '';
            save(); renderAll(); toast(t('dz_contract_started')); return null;
          }
        });
      },
      exportAnalyses: function (p) { var r = p.real || p, wb = window.CBExcel.analysisWorkbook(r, L.projectLib(state.settings.priceLib, r), state.settings.analysisLib); if (!wb) { toast(t('dz_no_analyses')); return; } saveWorkbook('Rate-Analysis-' + safeName(r.name), wb); },
      exportXlsx: function (p) { saveWorkbook('Design-Documents-' + safeName(p.name), window.CBExcel.designWorkbook(p, L.projectLib(state.settings.priceLib, p), state.settings.analysisLib)); },
      useContract: function (p) {
        if (p.boq.length && !itemsGate(p)) return;
        var src = p.design.boq.map(function (i) { var c = JSON.parse(JSON.stringify(i)); c.id = L.newId(); c.dref = i.id; c.done = 0; delete c.hist; return c; });
        function apply(replace) {
          rpTake(p, t('rp_use_contract'), 'auto');
          var before = p.boq.slice(), blocksBefore = (p.blocks || []).slice();
          var rowsIn = src.map(function (i) { return Object.assign({}, i); });
          p.blocks = L.mergeBlocks(replace ? [] : p.blocks, JSON.parse(JSON.stringify(p.design.blocks || [])), rowsIn);
          p.boq = (replace ? rowsIn : p.boq.concat(rowsIn)).slice(0, 3000); p.boqLines = 2;
          save(); renderAll();
          toast(t('dz_used', { n: src.length }), { label: t('undo'), run: function () { p.boq = before; p.blocks = blocksBefore; save(); renderAll(); } });
        }
        if (!p.boq.length) { apply(true); return; }
        actionSheet(t('dz_use_contract'), [
          { label: t('dz_use_replace'), run: function () {
            if (p.certs.length) { toast(t('dz_no_replace')); return; }
            if (window.confirm(t('dz_use_replace_ask', { n: p.boq.length }))) apply(true);
          } },
          { label: t('dz_use_add'), run: function () { apply(false); } }
        ]);
      },
      openTakeoff: function (p) { try { window.CPQTO.open(designView(p)); } catch (err) { toast('Takeoff failed to open'); } },
      openBars: function (p) { try { window.CPBARS.open(designView(p)); } catch (err) { toast('Bar schedule failed to open'); } },
      importBoq: function (facade) { boqNew = null; boqTarget = facade; $('boqFile').click(); }
    };
  }
  function designView(p) {
    var d = p.design, v = { id: p.id, name: p.name, decimals: p.decimals, certs: [], isDesign: true, real: p };
    ['boq', 'takeoff', 'bars'].forEach(function (k) { Object.defineProperty(v, k, { get: function () { return d[k]; }, set: function (x) { d[k] = x; } }); });
    return v;
  }
  function secRates(body, p) { window.CBDesignUI.contractRates(body, p, designHelpers()); }
  function secDesign(body, p) { window.CBDesignUI.render(body, p, designHelpers()); }
  function startDesign(p, copy) {
    p.design = L.newDesign(copy ? JSON.parse(JSON.stringify(p.boq)) : [], copy ? JSON.parse(JSON.stringify(p.blocks || [])) : []);
    window.CBDesignUI.reset(p.id);
    ui.section = 'design'; ui.listOpen = ''; save(); renderAll(); window.scrollTo(0, 0);
  }
  function designStartCard(p) {
    var pn = panel(t('dz_title'));
    pn.appendChild(el('p', 'muted small', t('dz_start_ask')));
    var row = el('div', 'btnrow');
    if (p.boq.length) row.appendChild(btn(t('dz_start_copy'), 'primary', function () { startDesign(p, true); }));
    row.appendChild(btn(t('dz_start_empty'), p.boq.length ? '' : 'primary', function () { startDesign(p, false); }));
    pn.appendChild(row);
    return pn;
  }
  function newProjectWithDocs(empty) {
    if (!empty && window.CBTemplates && window.CBTemplateWizard) { docsWizard(); return; }
    var p = L.sanitizeProject({ name: '', vat: 15, wht: 3, retention: 5, advancePct: 20, recoveryPct: 20, vatWhtPct: 50, sched: { prod: state.settings.prodDefault || undefined } }, state.projects.length + 1);
    p.name = '';
    openForm({
      title: t('new_project_docs'),
      fields: designFields(p),
      onSubmit: function (v) {
        applyDesignValues(p, v);
        p.design = L.newDesign([]); p.docOnly = true;
        state.projects.push(p);
        ui.projectId = p.id; ui.section = 'design';
        save(); renderAll();
        return null;
      }
    });
  }

  /* --- supplier bills --- */
  function secBills(body, p) {
    var bidOnly = ui.tab === 'bid', shownBills = bidOnly ? p.bills.filter(function (b) { return b.code === 'bid'; }) : p.bills;   // in Bidding only the costs of the bid
    if (bidOnly) body.appendChild(kv(t('code_bid'), money(L.bidCosts(p)), 'total'));
    var sb = L.supplierBalances(bidOnly ? Object.assign({}, p, { bills: shownBills }) : p);
    var pn = panel(t('unpaid_suppliers'));
    if (!sb.length) pn.appendChild(el('p', 'muted small', t('no_data')));
    sb.forEach(function (x) { pn.appendChild(kv(x.supplier || t('uncategorized'), money(x.balance), 'neg')); });
    if (sb.length || shownBills.length) pn.appendChild(btn(t('supplier_stmt'), 'block', function () { pickSupplierStatement(p); }));
    body.appendChild(pn);

    if (!shownBills.length) body.appendChild(el('p', 'empty', t('no_bills')));
    var billGrid = el('div', 'cardgrid'); body.appendChild(billGrid);
    shownBills.slice().sort(function (a, c) { return a.date < c.date ? 1 : a.date > c.date ? -1 : c.id - a.id; }).forEach(function (bill) {
      var card = panel(null);
      card.appendChild(el('h3', null, (bill.supplier || t('uncategorized')) + (bill.desc ? ' – ' + bill.desc : '')));
      card.appendChild(el('div', 'muted small', fmtDate(bill.date) + ' · ' + codeLabel(bill.code)));
      card.appendChild(kv(t('bill_amount'), money(bill.amount)));
      thumbsOnly(card, bill.photos);
      card.appendChild(kv(t('paid'), money(L.billPaid(bill))));
      var bal = L.billBalance(bill);
      card.appendChild(kv(t('balance_due'), money(bal), bal > 0 ? 'neg' : 'pos'));
      bill.payments.forEach(function (pay) {
        var r = el('div', 'pay');
        r.appendChild(el('span', null, fmtDate(pay.date) + ' · ' + money(pay.amount)));
        r.appendChild(btn('✕', '', function () {
          if (!window.confirm(t('confirm_remove_payment'))) return;
          bill.payments = bill.payments.filter(function (x) { return x.id !== pay.id; });
          save(); renderAll();
        }));
        card.appendChild(r);
      });
      var row = el('div', 'btnrow');
      if (bal > 0) row.appendChild(btn(t('pay'), 'primary', function () { payBill(p, bill); }));
      row.appendChild(btn(t('edit_bill'), '', function () { editBill(p, bill); }));
      card.appendChild(row);
      billGrid.appendChild(card);
    });
  }

  function codeOptions() {
    return L.CODES.map(function (c) { return { value: c, label: codeLabel(c) }; });
  }

  function editBill(p, bill) {
    var isNew = !bill;
    var b = bill || { date: L.todayStr(), supplier: '', code: L.dealStage(p) === 'boq' || L.dealStage(p) === 'bid' ? 'bid' : 'materials', desc: '', amount: '', due: '' };
    var pst = newPhotoState(bill ? bill.photos : []);
    openForm({
      title: isNew ? t('add_bill') : t('edit_bill'),
      fields: [
        { key: 'date', label: t('date'), type: 'date', value: b.date, required: true },
        { key: 'supplier', label: t('supplier'), type: 'text', value: b.supplier, required: true },
        { key: 'code', label: t('cost_code'), type: 'select', options: codeOptions(), value: b.code }
      ].concat(L.costSections(p).length ? [{ key: 'sec', label: t('boq_section'), type: 'select', options: [{ value: '', label: t('none_opt') }].concat(L.costSections(p).map(function (s) { return { value: String(s.id), label: s.label.slice(0, 60) }; })), value: b.sec ? String(b.sec) : '' }] : []).concat([
        { key: 'desc', label: t('description'), type: 'text', value: b.desc, max: 80 },
        { key: 'amount', label: t('bill_amount'), type: 'number', min: 0.01, value: b.amount, required: true },
        { key: 'due', label: t('due_date'), type: 'date', value: b.due || '' },
        { key: 'photos', type: 'photos', state: pst }
      ]),
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr();
        if (isNew) {
          var nb = L.sanitizeBill({ date: date, supplier: v.supplier, sec: Number(v.sec) || 0, code: v.code, desc: v.desc, amount: v.amount, due: v.due, photos: pst.ids });
          if (!nb) return t('required');
          p.bills.push(nb);
        } else {
          bill.date = date; bill.supplier = v.supplier.slice(0, 60); bill.code = v.code; bill.sec = Number(v.sec) || 0; bill.desc = v.desc.slice(0, 80);
          bill.amount = L.round2(v.amount);
          bill.due = L.isDate(v.due) ? v.due : '';
          bill.photos = L.photoIds(pst.ids);
        }
        save(); renderAll();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('confirm_delete_bill'))) return false;
        trashPut('bill', (bill.supplier || '') + ' ' + (bill.desc || ''), bill, { projectId: p.id }, bill.photos);
        p.bills = p.bills.filter(function (x) { return x.id !== bill.id; });
        save(); renderAll(); undoToast();
        return true;
      }
    });
  }

  function payBill(p, bill) {
    var bal = L.billBalance(bill);
    openForm({
      title: t('pay') + ': ' + (bill.supplier || ''),
      fields: [
        { key: 'date', label: t('payment_date'), type: 'date', value: L.todayStr(), required: true },
        { key: 'amount', label: t('pay_amount'), type: 'number', min: 0.01, value: bal, required: true }
      ],
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr();
        var amount = L.round2(v.amount);
        if (!window.confirm(t('cf_pay_bill', { amount: money(amount), name: bill.supplier || bill.desc || '' }))) return '\u00a0';
        var pay = { id: L.newId(), date: date, amount: amount };
        bill.payments.push(L.sanitizePayment(pay));
        save(); renderAll();
        return null;
      }
    });
  }

  /* --- client certificates --- */
  function secClient(body, p) {
    var s = L.projectSummary(state, p.id);
    var info = panel(t('client_section'), { key: 'client_tab', sum: money(p.contractSum) });
    info.appendChild(kv(t('contract_sum'), money(p.contractSum)));
    if (p.vat > 0 && p.contractSum > 0) info.appendChild(kv(t('contract_incl_vat'), money(L.contractWithVat(p))));
    info.appendChild(kv(t('advance_paid') + ' (' + pct(p.advancePct) + ')', money(p.advance)));
    info.appendChild(kv(t('cl_adv_repay', { p: pct(p.recoveryPct) }), money(s.advanceRecovered)));
    info.appendChild(kv(t('cl_adv_balance'), money(s.advanceBalance)));
    info.appendChild(kv(t('cl_vat', { p: pct(p.vat) }), money(s.vatTotal)));
    info.appendChild(kv(t('cl_retention', { p: pct(p.retention) }), money(s.retentionHeld)));
    info.appendChild(kv(t('cl_wht', { p: pct(p.wht) }), money(s.whtTotal)));
    info.appendChild(kv(t('cl_vat_wht', { p: pct(p.vatWhtPct) }), money(s.vatWhtTotal)));
    if (s.variationTotal > 0) info.appendChild(kv(t('variation_total_all'), money(s.variationTotal)));
    if (L.supplementaryValue(p) > 0) { info.appendChild(kv(t('supplementary_total'), money(L.supplementaryValue(p)))); info.appendChild(kv(t('sp_revised'), money(revisedSum(p)))); }
    info.appendChild(el('p', 'note', t('cl_amounts_note')));
    info.appendChild(kv(t('due_from_client'), money(s.clientOutstanding), s.clientOutstanding > 0 ? 'pos' : '', 'total'));
    info.appendChild(el('p', 'note', t('cert_formula')));
    body.appendChild(info);
    suppPanel(body, p);
    body.appendChild(btn(t('edit_project'), 'block', function () { editProject(p); }));

    var cardOf = {};
    if (p.certs.length && window.matchMedia && window.matchMedia('(min-width: 900px)').matches) certRegister(body, p, cardOf);
    completionCard(body, p);
    if (!p.certs.length) body.appendChild(el('p', 'empty', t('no_certs')));
    L.certsNewestFirst(p).forEach(function (cert) {
      var c = L.certCalc(p, cert);
      var card = panel(null);
      cardOf[cert.id] = card;
      card.appendChild(el('h3', null, (L.certLabel(cert) || t('client'))));
      card.appendChild(el('div', 'muted small', fmtDate(cert.date)));
      var stKey = L.certStatus(cert, c);
      var stRow = el('div', 'statusrow');
      stRow.appendChild(el('span', 'statuschip st-' + stKey, t('cs_' + stKey)));
      var stDate = stKey === 'submitted' ? cert.sentDate : stKey === 'approved' ? cert.approvedDate : stKey === 'paid' ? cert.paidDate : '';
      if (stDate) stRow.appendChild(el('small', 'muted', fmtDate(stDate)));
      stRow.appendChild(btn(t('cs_change'), '', function () { changeCertStatus(p, cert); }));
      card.appendChild(stRow);
      if (L.certLocked(p, cert)) card.appendChild(el('div', 'muted small', t('cert_locked')));
      else card.appendChild(btn(t('cert_refresh'), 'block', function () { refreshDraftCert(p, cert, false); }));
      if (c.variation > 0) {
        card.appendChild(kv(t('work_excl_var'), money(c.work)));
        card.appendChild(kv('+ ' + t('variation_orders'), money(c.variation)));
      }
      card.appendChild(kv(t('gross'), money(c.gross)));
      if (c.variationOrder > 0) card.appendChild(kv('   ' + t('of_which') + ' ' + t('variation_order_n', { n: L.variationOrderNo(p, cert.id) }), money(c.variationOrder)));
      L.certSupp(p, cert.id).forEach(function (x) { if (x.cur > 0) card.appendChild(kv('   ' + t('of_which') + ' ' + x.b.name, money(x.cur))); });
      card.appendChild(kv('+ ' + t('vat_amt') + ' (' + pct(p.vat) + ')', money(c.vat)));
      card.appendChild(kv(t('work_incl_vat'), money(L.round2(c.gross + c.vat))));
      card.appendChild(kv((c.retention < 0 ? '+ ' + t('ret_released') : '− ' + t('retention_amt')) + ' (' + pct(cert.final ? p.retention / 2 : p.retention) + (cert.final ? ' ' + t('ret_held_total') : '') + ')', money(Math.abs(c.retention))));
      card.appendChild(kv('− ' + t('advance_recovery'), money(c.advanceRecovery)));
      if (c.penalty > 0) card.appendChild(kv('− ' + t('penalty'), money(c.penalty)));
      card.appendChild(kv(t('payable'), money(c.payable), 'total'));
      card.appendChild(el('h4', 'subhead', t('pay_to_contractor')));
      card.appendChild(kv('− ' + t('wht_amt') + ' (' + pct(p.wht) + ')', money(c.wht)));
      card.appendChild(kv('− ' + t('vat_wht_amt') + ' (' + pct(p.vatWhtPct) + ' ' + t('of_vat') + ')', money(c.vatWht)));
      card.appendChild(kv(t('cash_due'), money(c.cashDue), 'total'));
      card.appendChild(kv(t('wht_receipt'), cert.whtReceipt || t('receipt_missing'), cert.whtReceipt || !(c.wht > 0) ? '' : 'neg'));
      card.appendChild(kv(t('vat_wht_receipt'), cert.vatWhtReceipt || t('receipt_missing'), cert.vatWhtReceipt || !(c.vatWht > 0) ? '' : 'neg'));
      card.appendChild(kv(t('cash_received'), money(c.received)));
      card.appendChild(kv(t('tax_settled'), money(c.taxSettled)));
      card.appendChild(kv(t('balance_due'), money(c.balance), c.balance > 0 ? 'pos' : ''));
      cert.receipts.forEach(function (rc) {
        var r = el('div', 'pay');
        r.appendChild(el('span', null, fmtDate(rc.date) + ' · ' + money(rc.amount)));
        r.appendChild(btn('✕', '', function () {
          if (!window.confirm(t('confirm_remove_payment'))) return;
          cert.receipts = cert.receipts.filter(function (x) { return x.id !== rc.id; });
          save(); renderAll();
        }));
        card.appendChild(r);
      });
      var row = el('div', 'btnrow');
      if (c.balance > 0) row.appendChild(btn(t('receive'), 'primary', function () { receiveCert(p, cert); }));
      row.appendChild(btn(t('print'), '', function () { printCertificate(p, cert); }));
      row.appendChild(btn(t('export_cert_xlsx'), '', function () {
        saveWorkbook('Certificate-' + safeName(p.name) + '-' + safeName(L.certLabel(cert) || cert.date), window.CBExcel.certificateWorkbook(p, cert.id));
        try { var inc = L.certIncludes(p, cert.id); if (inc.take.length || inc.bars.length) toast(t('cert_includes', { a: inc.take.length, b: inc.bars.length })); } catch (e2) {}
      }));
      row.appendChild(btn(t('variation_orders') + (cert.variations.length ? ' (' + cert.variations.length + ')' : ''), '', function () { variationList(p, cert); }));
      row.appendChild(btn(t('tax_receipts'), '', function () { editTaxReceipts(cert); }));
      row.appendChild(btn(t('edit_cert'), '', function () { editCert(p, cert); }));
      foldRow(row); card.appendChild(row);
      body.appendChild(card);
    });
    if (p.advance > 0) advanceCard(body, p);       // the advance is the first payment, so it closes the list
  }

  /* computer screens: all certificates in one table (newest first); a row jumps to its card below */
  function certRegister(body, p, cardOf) {
    var pn = panel(t('cert_register') + '  (' + (p.currency || 'ETB') + ')'), wrap = el('div', 'tblwrap'), tb = document.createElement('table');
    tb.className = 'grid certgrid';
    var cols = [['cert_col_no', 0], ['date', 0], ['cert_col_status', 0], ['cr_gross', 1], ['cr_vat', 1], ['cr_ret', 1], ['cr_adv', 1], ['cr_net', 1], ['cr_cash', 1], ['cr_recv', 1], ['cr_bal', 1]];
    function nf(v) { return (Math.round(v * 100) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    var th = document.createElement('thead'), hr = document.createElement('tr');
    cols.forEach(function (c) { var h = document.createElement('th'); h.textContent = t(c[0]); if (c[1]) h.className = 'num'; hr.appendChild(h); });
    th.appendChild(hr); tb.appendChild(th);
    var tbody = document.createElement('tbody'), T = [0, 0, 0, 0, 0, 0, 0, 0];
    L.certsNewestFirst(p).forEach(function (cert) {
      var c = L.certCalc(p, cert), tr = document.createElement('tr'), stKey = L.certStatus(cert, c);
      var vals = [L.certLabel(cert) || t('client'), fmtDate(cert.date), t('cs_' + stKey), c.gross, c.vat, c.retention, c.advanceRecovery, c.payable, c.cashDue, c.received, c.balance];
      vals.forEach(function (v, i) {
        var td = document.createElement('td');
        if (cols[i][1]) { td.className = 'num' + (i === 10 && v > 0 ? ' pos' : ''); td.textContent = nf(v); } else td.textContent = v;
        tr.appendChild(td);
      });
      tr.children[2].textContent = ''; tr.children[2].appendChild(el('span', 'statuschip st-' + stKey, t('cs_' + stKey)));
      [3, 4, 5, 6, 7, 8, 9, 10].forEach(function (i) { if (i >= 3) T[i - 3] += vals[i]; });
      tr.addEventListener('click', function () { var cd = cardOf[cert.id]; if (cd && cd.scrollIntoView) cd.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
      tbody.appendChild(tr);
    });
    var tr2 = document.createElement('tr'); tr2.className = 's';
    var tt = document.createElement('td'); tt.colSpan = 3; tt.textContent = t('total_label'); tr2.appendChild(tt);
    [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (i) { var td = document.createElement('td'); td.className = 'num'; td.textContent = nf(T[i]); tr2.appendChild(td); });
    tbody.appendChild(tr2);
    tb.appendChild(tbody); wrap.appendChild(tb); pn.appendChild(wrap); body.appendChild(pn);
  }

  /* --- completion and retention release --- */
  function completionCard(body, p) {
    var card = panel(t('completion_title'));
    if (p.status === 'completed') {
      card.appendChild(kv(t('ps_status'), t('proj_completed')));
      card.appendChild(kv(t('practical_completion'), p.completionDate ? fmtDate(p.completionDate) : '—'));
      card.appendChild(kv(t('defects_end'), p.defectsEnd ? fmtDate(p.defectsEnd) : '—'));
    } else card.appendChild(el('p', 'note', t('completion_note')));
    var row = el('div', 'btnrow');
    row.appendChild(btn(p.status === 'completed' ? t('edit_dates') : t('mark_completed'), 'primary', function () { markCompleted(p); }));
    if (p.status === 'completed') row.appendChild(btn(t('reopen_project'), '', function () { p.status = 'active'; save(); renderAll(); }));
    card.appendChild(row);
    body.appendChild(card);
    var r = L.retentionCalc(p);
    if (r.held > 0) retentionCard(body, p, r);
  }
  function markCompleted(p) {
    var today = L.todayStr();
    openForm({
      title: t('mark_completed'),
      fields: [
        { key: 'done', label: t('practical_completion'), type: 'date', value: p.completionDate || today, required: true },
        { key: 'end', label: t('defects_end') + ' (+12 ' + t('ret_months') + ')', type: 'date', value: p.defectsEnd || L.addMonthsStr(p.completionDate || today, 12), required: true }
      ],
      onSubmit: function (v) {
        var done = L.isDate(v.done) ? v.done : today;
        p.status = 'completed'; p.completionDate = done;
        p.defectsEnd = L.isDate(v.end) ? v.end : L.addMonthsStr(done, 12);
        save(); renderAll();
        return null;
      }
    });
  }
  function retentionCard(body, p, r) {
    var card = panel(null);
    card.appendChild(el('h3', null, t('ret_title')));
    card.appendChild(kv(t('ret_held'), money(r.held)));
    if (!r.open) { card.appendChild(el('p', 'note', t('ret_not_open'))); body.appendChild(card); return; }
    card.appendChild(kv(t('ret_work_part'), money(r.base)));
    card.appendChild(kv('+ ' + t('vat_amt') + ' (' + pct(p.vat) + ')', money(r.vat)));
    card.appendChild(kv(t('payable'), money(r.payable), 'total'));
    card.appendChild(el('h4', 'subhead', t('pay_to_contractor')));
    card.appendChild(kv('− ' + t('wht_amt') + ' (' + pct(p.wht) + ')', money(r.wht)));
    card.appendChild(kv('− ' + t('vat_wht_amt') + ' (' + pct(p.vatWhtPct) + ' ' + t('of_vat') + ')', money(r.vatWht)));
    card.appendChild(kv(t('cash_due'), money(r.cashDue), 'total'));
    card.appendChild(kv(t('wht_receipt'), p.retRecv.wht || t('receipt_missing'), p.retRecv.wht || !(r.wht > 0) ? '' : 'neg'));
    card.appendChild(kv(t('vat_wht_receipt'), p.retRecv.vatWht || t('receipt_missing'), p.retRecv.vatWht || !(r.vatWht > 0) ? '' : 'neg'));
    if (p.defectsEnd) card.appendChild(kv(t('defects_end'), fmtDate(p.defectsEnd)));
    card.appendChild(kv(t('cash_received'), money(r.received)));
    card.appendChild(kv(t('tax_settled'), money(r.taxSettled)));
    card.appendChild(kv(t('balance_due'), money(r.balance), r.balance > 0 ? 'pos' : ''));
    p.retRecv.receipts.forEach(function (rc) {
      var rw = el('div', 'pay');
      rw.appendChild(el('span', null, fmtDate(rc.date) + ' · ' + money(rc.amount)));
      rw.appendChild(btn('✕', '', function () {
        if (!window.confirm(t('confirm_remove_payment'))) return;
        p.retRecv.receipts = p.retRecv.receipts.filter(function (x) { return x.id !== rc.id; });
        save(); renderAll();
      }));
      card.appendChild(rw);
    });
    var row = el('div', 'btnrow');
    if (r.balance > 0) row.appendChild(btn(t('ret_receive'), 'primary', function () { receiveRetention(p); }));
    row.appendChild(btn(t('print'), '', function () { printRetention(p); }));
    row.appendChild(btn(t('export_cert_xlsx'), '', function () { saveWorkbook('Retention-' + safeName(p.name), window.CBExcel.retentionWorkbook(p)); }));
    row.appendChild(btn(t('tax_receipts'), '', function () {
      openForm({
        title: t('tax_receipts'),
        fields: [
          { key: 'wht', label: t('wht_receipt'), type: 'text', value: p.retRecv.wht, max: 30 },
          { key: 'vatWht', label: t('vat_wht_receipt'), type: 'text', value: p.retRecv.vatWht, max: 30 }
        ],
        onSubmit: function (v) { p.retRecv.wht = v.wht.slice(0, 30); p.retRecv.vatWht = v.vatWht.slice(0, 30); save(); renderAll(); return null; }
      });
    }));
    foldRow(row); card.appendChild(row);
    body.appendChild(card);
  }
  function receiveRetention(p) {
    var r = L.retentionCalc(p);
    openForm({
      title: t('ret_receive'),
      fields: [
        { key: 'date', label: t('payment_date'), type: 'date', value: L.todayStr(), required: true },
        { key: 'amount', label: t('pay_amount'), type: 'number', min: 0.01, value: r.balance, required: true }
      ],
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr(), amount = L.round2(v.amount);
        if (!window.confirm(t('cf_receive', { amount: money(amount), name: t('ret_title') }))) return ' ';
        var rc = { id: L.newId(), date: date, amount: amount };
        p.retRecv.receipts.push(L.sanitizePayment(rc));
        save(); renderAll();
        return null;
      }
    });
  }
  function printRetention(p) {
    printDoc(t('ret_cert_title'), window.CBPrint.retentionHtml({
      t: t, money: money, lang: state.settings.lang, project: p, calc: L.retentionCalc(p), date: L.todayStr(),
      fmt: function (d) { return fmtDate(d, true); }
    }));
  }

  /* --- advance payment (paid once, with VAT and the two tax deductions, no retention) --- */
  function advanceCard(body, p) {
    var a = L.advanceCalc(p), card = panel(null);
    card.appendChild(el('h3', null, t('adv_title') + ' (' + pct(p.advancePct) + ')'));
    card.appendChild(kv(t('adv_before_vat'), money(a.base)));
    card.appendChild(kv('+ ' + t('vat_amt') + ' (' + pct(p.vat) + ')', money(a.vat)));
    card.appendChild(kv(t('payable'), money(a.payable), 'total'));
    card.appendChild(el('h4', 'subhead', t('pay_to_contractor')));
    if (p.whtOnAdv !== 'pay') card.appendChild(kv('− ' + t('wht_amt') + ' (' + pct(p.wht) + ')', money(a.wht)));
    card.appendChild(kv('− ' + t('vat_wht_amt') + ' (' + pct(p.vatWhtPct) + ' ' + t('of_vat') + ')', money(a.vatWht)));
    card.appendChild(kv(t('cash_due'), money(a.cashDue), 'total'));
    if (p.whtOnAdv !== 'pay') card.appendChild(kv(t('wht_receipt'), p.advRecv.wht || t('receipt_missing'), p.advRecv.wht || !(a.wht > 0) ? '' : 'neg'));
    card.appendChild(kv(t('vat_wht_receipt'), p.advRecv.vatWht || t('receipt_missing'), p.advRecv.vatWht || !(a.vatWht > 0) ? '' : 'neg'));
    if (a.assumed) card.appendChild(el('p', 'note', t('adv_assumed')));
    else {
      card.appendChild(kv(t('cash_received'), money(a.received)));
      card.appendChild(kv(t('tax_settled'), money(a.taxSettled)));
      card.appendChild(kv(t('balance_due'), money(a.balance), a.balance > 0 ? 'pos' : ''));
    }
    p.advRecv.receipts.forEach(function (rc) {
      var r = el('div', 'pay');
      r.appendChild(el('span', null, fmtDate(rc.date) + ' · ' + money(rc.amount)));
      r.appendChild(btn('✕', '', function () {
        if (!window.confirm(t('confirm_remove_payment'))) return;
        p.advRecv.receipts = p.advRecv.receipts.filter(function (x) { return x.id !== rc.id; });
        save(); renderAll();
      }));
      card.appendChild(r);
    });
    var row = el('div', 'btnrow');
    if (a.assumed || a.balance > 0) row.appendChild(btn(t('adv_receive'), 'primary', function () { receiveAdvance(p); }));
    row.appendChild(btn(t('print'), '', function () { printAdvance(p); }));
    row.appendChild(btn(t('export_cert_xlsx'), '', function () {
      if (!workGate(p)) return;
      saveWorkbook('Advance-' + safeName(p.name), window.CBExcel.advanceWorkbook(p));
    }));
    row.appendChild(btn(t('tax_receipts'), '', function () {
      openForm({
        title: t('tax_receipts'),
        fields: [
          p.whtOnAdv === 'pay' ? null : { key: 'wht', label: t('wht_receipt'), type: 'text', value: p.advRecv.wht, max: 30 },
          { key: 'vatWht', label: t('vat_wht_receipt'), type: 'text', value: p.advRecv.vatWht, max: 30 }
        ].filter(Boolean),
        onSubmit: function (v) { if (v.wht != null) p.advRecv.wht = v.wht.slice(0, 30); p.advRecv.vatWht = v.vatWht.slice(0, 30); save(); renderAll(); return null; }
      });
    }));
    foldRow(row); card.appendChild(row);
    body.appendChild(card);
  }
  function receiveAdvance(p) {
    if (!workGate(p)) return;
    var a = L.advanceCalc(p);
    var def = a.assumed ? L.round2(a.payable - a.taxSettled) : a.balance;
    openForm({
      title: t('adv_receive'),
      fields: [
        { key: 'date', label: t('payment_date'), type: 'date', value: L.todayStr(), required: true },
        { key: 'amount', label: t('pay_amount'), type: 'number', min: 0.01, value: def, required: true }
      ],
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr();
        var amount = L.round2(v.amount);
        if (!window.confirm(t('cf_receive', { amount: money(amount), name: t('adv_title') }))) return '\u00a0';
        var rc = { id: L.newId(), date: date, amount: amount };
        p.advRecv.receipts.push(L.sanitizePayment(rc));
        p.advRecv.assumed = false;
        save(); renderAll();
        return null;
      }
    });
  }
  function printAdvance(p) {
    if (!workGate(p)) return;
    printDoc(t('adv_cert_title'), window.CBPrint.advanceHtml({
      t: t, money: money, lang: state.settings.lang, project: p, calc: L.advanceCalc(p), date: L.todayStr(),
      fmt: function (d) { return fmtDate(d, true); }
    }));
  }

  function refreshDraftCert(p, cert, quiet) {
    if (!certGate(p)) return;
    function go() {
      var g = L.refreshDraft(p, cert);
      save(); renderAll();
      toast(g > 0 ? t('cert_refreshed', { no: L.certLabel(cert) || '', gross: money(g) }) : t('nothing_to_certify'));
    }
    if (quiet) go(); else if (window.confirm(t('cert_refresh_confirm'))) go();
  }
  function changeCertStatus(p, cert) {
    var cur = L.certStatus(cert, L.certCalc(p, cert));
    actionSheet(t('cs_change') + ' – ' + (L.certLabel(cert) || ''), L.CERT_STATUSES.map(function (k) {
      return { label: (k === cur ? '✓ ' : '') + t('cs_' + k), run: function () {
        if (k === cur) return;
        if (k === 'draft') {
          if (L.sortedCerts(p).slice(-1)[0] !== cert) { toast(t('cert_unlock_old')); return; }
          if (!window.confirm(t('cert_unlock_confirm'))) return;
        } else if (L.draftCert(p) === cert && L.snapDiffers(p, cert)) {
          actionSheet(t('cert_stale'), [
            { label: t('cert_refresh_then'), run: function () { L.refreshDraft(p, cert); save(); setCertStatus(p, cert, k); } },
            { label: t('cert_keep_asis'), run: function () { setCertStatus(p, cert, k); } }
          ]);
          return;
        }
        setCertStatus(p, cert, k);
      } };
    }));
  }
  function setCertStatus(p, cert, k) {
    var field = { submitted: 'sentDate', approved: 'approvedDate', paid: 'paidDate' }[k];
    if (!field) {
      cert.status = 'draft'; cert.sentDate = ''; cert.approvedDate = ''; cert.paidDate = '';
      save(); renderAll(); return;
    }
    openForm({
      title: t('cs_' + k) + ' – ' + (L.certLabel(cert) || ''),
      fields: [{ key: 'date', label: t('cs_date_' + k), type: 'date', value: cert[field] || L.todayStr(), required: true }],
      onSubmit: function (v) {
        cert.status = k;
        cert[field] = v.date;
        if (k === 'draft' || k === 'submitted') { cert.approvedDate = ''; cert.paidDate = ''; }
        if (k === 'approved') cert.paidDate = '';
        if (k !== 'draft' && !cert.sentDate) cert.sentDate = v.date;
        if (k === 'paid' && !cert.approvedDate) cert.approvedDate = v.date;
        save(); renderAll();
        return null;
      }
    });
  }

  function editCert(p, cert, preset) {
    if (!cert && !certGate(p)) return;
    var isNew = !cert;
    var c = cert || { no: 'IPC-' + (p.certs.length + 1), date: L.todayStr(), gross: preset ? preset.gross : '', advanceRecovery: 0, penalty: 0 };
    var advModes = [{ value: 'auto', label: t('adv_auto') + ' (' + pct(p.recoveryPct) + ')' }, { value: 'manual', label: t('adv_manual') }];
    openForm({
      title: isNew ? t('add_cert') : t('edit_cert'),
      fields: [
        { key: 'no', label: t('cert_no'), type: 'text', value: c.no, max: 20 },
        { key: 'date', label: t('date'), type: 'date', value: c.date, required: true },
        { key: 'gross', label: cert && L.certVariation(cert) > 0 ? t('work_excl_var') : t('gross'), type: 'number', min: 0.01, value: cert ? L.round2(c.gross - L.certVariation(cert)) : c.gross, required: true },
        { key: 'final', label: t('final_cert'), type: 'select', options: [{ value: '0', label: t('final_no') }, { value: '1', label: t('final_yes') }], value: c.final ? '1' : '0' },
        { key: 'advMode', label: t('advance_recovery'), type: 'select', options: advModes, value: isNew ? 'auto' : 'manual' },
        { key: 'advanceRecovery', label: t('adv_manual_amount'), type: 'number', min: 0, value: c.advanceRecovery || '' },
        { key: 'penalty', label: t('penalty'), type: 'number', min: 0, value: c.penalty || '' }
      ],
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr();
        var varTotal = cert ? L.certVariation(cert) : 0;
        var gross = L.round2(v.gross + varTotal);
        // automatic = the project's repayment % of the work including VAT, never more than the advance still unrecovered
        var isFinal = v.final === '1';
        var adv = v.advMode === 'auto' || isFinal ? L.suggestAdvanceRecovery(p, gross, cert ? cert.id : 0, isFinal) : Math.max(0, L.round2(v.advanceRecovery));
        var pen = Math.max(0, L.round2(v.penalty));
        if (isNew) {
          var nc = L.sanitizeCert({ no: v.no, date: date, gross: v.gross, advanceRecovery: adv, penalty: pen, final: isFinal, snap: L.boqSnapshot(p) });
          if (!nc) return t('required');
          p.certs.push(nc);
          L.stampNewCert(p, nc);   // the take-off and bar lines made so far are locked into this certificate
        } else {
          cert.no = v.no.slice(0, 20); cert.date = date; cert.gross = gross;
          cert.advanceRecovery = adv; cert.penalty = pen; cert.final = isFinal;
        }
        if (isFinal) p.certs.forEach(function (x) { if (x.id !== (cert ? cert.id : nc && nc.id)) x.final = false; });
        save(); renderAll();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('confirm_delete_cert'))) return false;
        trashPut('cert', p.name + ' · ' + (cert.title || ('IPC ' + cert.no)), cert, { projectId: p.id });
        p.certs = p.certs.filter(function (x) { return x.id !== cert.id; });
        save(); renderAll(); undoToast();
        return true;
      }
    });
  }

  /* Variation items of one certificate. They are added to the certificate's work before VAT. */
  function changeVariations(p, cert, fn) {
    var oldGross = cert.gross, base = L.round2(oldGross - L.certVariation(cert));
    var wasAuto = Math.abs(cert.advanceRecovery - L.suggestAdvanceRecovery(p, oldGross, cert.id)) < 0.01;
    fn();
    cert.gross = L.round2(base + L.certVariation(cert));
    if (wasAuto) cert.advanceRecovery = L.suggestAdvanceRecovery(p, cert.gross, cert.id);
    save(); renderAll();
  }
  function variationList(p, cert) {
    var items = cert.variations.map(function (v) {
      return { label: v.desc + ' · ' + money(L.itemAmount(v)), run: function () { editVariation(p, cert, v); } };
    });
    if (p.boq.some(L.isItemRow)) {   // new work is a supplementary contract now; the old entries can be moved there
      if (cert.variations.length && isOwner(p)) items.push({ label: '⇄ ' + t('sp_move'), run: function () { moveExtras(p); } });
      items.push({ label: '＋ ' + t('lk_new_work'), run: function () { addNewWork(p); } });
    } else items.push({ label: '➕ ' + t('add_variation'), run: function () { editVariation(p, cert, null); } });
    actionSheet(t('variation_orders') + ' – ' + (L.certLabel(cert) || '') + (cert.variations.length ? ' (' + money(L.certVariation(cert)) + ')' : ''), items);
  }
  function editVariation(p, cert, v) {
    var isNew = !v;
    var x = v || { desc: '', unit: '', qty: '', rate: '' };
    openForm({
      title: isNew ? t('add_variation') : t('edit_variation'),
      fields: [
        { key: 'desc', label: t('item_desc'), type: 'text', value: x.desc, max: 120, required: true },
        { key: 'unit', label: t('unit'), type: 'text', value: x.unit, max: 12 },
        { key: 'qty', label: t('qty'), type: 'number', min: 0, value: x.qty || '' },
        { key: 'rate', label: t('rate'), type: 'number', min: 0, value: x.rate || '' },
        { type: 'note', text: t('variation_note') }
      ],
      onSubmit: function (f) {
        var nv = L.sanitizeVariation({ id: v ? v.id : 0, desc: f.desc, unit: f.unit, qty: f.qty, rate: f.rate });
        if (!nv) return t('required');
        changeVariations(p, cert, function () {
          if (isNew) cert.variations.push(nv);
          else { v.desc = nv.desc; v.unit = nv.unit; v.qty = nv.qty; v.rate = nv.rate; }
        });
        setTimeout(function () { variationList(p, cert); }, 0);
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('cf_delete_row', { name: v.desc }))) return false;
        changeVariations(p, cert, function () { cert.variations = cert.variations.filter(function (a) { return a.id !== v.id; }); });
        return true;
      }
    });
  }

  function editTaxReceipts(cert) {
    openForm({
      title: t('tax_receipts'),
      fields: [
        { key: 'whtReceipt', label: t('wht_receipt'), type: 'text', value: cert.whtReceipt, max: 30 },
        { key: 'vatWhtReceipt', label: t('vat_wht_receipt'), type: 'text', value: cert.vatWhtReceipt, max: 30 }
      ],
      onSubmit: function (v) { cert.whtReceipt = v.whtReceipt.slice(0, 30); cert.vatWhtReceipt = v.vatWhtReceipt.slice(0, 30); save(); renderAll(); return null; }
    });
  }

  function receiveCert(p, cert) {
    var c = L.certCalc(p, cert);
    openForm({
      title: t('receive') + ': ' + (L.certLabel(cert) || ''),
      fields: [
        { key: 'date', label: t('payment_date'), type: 'date', value: L.todayStr(), required: true },
        { key: 'amount', label: t('pay_amount'), type: 'number', min: 0.01, value: c.balance, required: true }
      ],
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr();
        var amount = L.round2(v.amount);
        if (!window.confirm(t('cf_receive', { amount: money(amount), name: L.certLabel(cert) || t('client') }))) return '\u00a0';
        var rc = { id: L.newId(), date: date, amount: amount };
        cert.receipts.push(L.sanitizePayment(rc));
        save(); renderAll();
        return null;
      }
    });
  }

  /* --- labour --- */
  function secLabour(body, p) {
    var wk = L.weekRange(ui.labourDate);
    var nav = el('div', 'monthnav');
    nav.appendChild(btn('‹', 'icon', function () { ui.labourDate = addDays(ui.labourDate, -7); renderProjects(); }));
    nav.appendChild(el('strong', null, t('week') + ' ' + fmtDate(wk.from) + ' – ' + fmtDate(wk.to)));
    nav.appendChild(btn('›', 'icon', function () { ui.labourDate = addDays(ui.labourDate, 7); renderProjects(); }));
    body.appendChild(nav);

    var pn = panel(t('attendance'));
    var dateRow = el('label', 'field');
    dateRow.appendChild(el('span', null, t('date')));
    var di = document.createElement('input');
    di.type = 'date';
    di.value = ui.labourDate;
    di.addEventListener('change', function () { if (L.isDate(di.value)) { ui.labourDate = di.value; renderProjects(); } });
    dateRow.appendChild(di);
    makeDate(di, false);
    pn.appendChild(dateRow);

    if (!p.workers.length) pn.appendChild(el('p', 'muted small', t('no_workers')));
    else pn.appendChild(btn(t('worker_stmt'), 'block', function () { pickWorkerStatement(p, wk); }));
    p.workers.forEach(function (w) {
      var row = p.attendance.filter(function (a) { return a.workerId === w.id && a.date === ui.labourDate; })[0] || null;
      var line = el('div', 'attrow');
      var meta = el('div', 'meta');
      meta.appendChild(el('div', 'title', w.name));
      meta.appendChild(el('div', 'detail', (w.role ? w.role + ' · ' : '') + (seesCosts(p) ? money(row ? row.rate : w.rate) : '')));
      meta.style.cursor = 'pointer';
      meta.addEventListener('click', function () { editWorker(p, w); });
      line.appendChild(meta);
      var inp = document.createElement('input');
      inp.type = 'number'; inp.min = '0'; inp.max = '3'; inp.step = '0.5'; inp.inputMode = 'decimal';
      inp.placeholder = '0';
      inp.value = row ? row.days : '';
      inp.setAttribute('aria-label', w.name + ' – ' + t('days'));
      if (row && row.paid) { inp.disabled = true; line.appendChild(el('span', 'paidmark', '✓')); }
      inp.addEventListener('change', function () {
        var days = Math.min(3, Math.max(0, parseFloat(inp.value) || 0));
        days = Math.round(days * 2) / 2;
        p.attendance = p.attendance.filter(function (a) { return !(a.workerId === w.id && a.date === ui.labourDate); });
        if (days > 0) {
          var a = L.sanitizeAttendance({ id: L.newId(), date: ui.labourDate, workerId: w.id, days: days, rate: w.rate, paid: false });
          if (a) p.attendance.push(a);
        }
        save(); renderProjects();
      });
      line.appendChild(inp);
      pn.appendChild(line);
    });
    body.appendChild(pn);

    if (!seesCosts(p)) return;
    var pr = L.payroll(p, wk.from, wk.to);
    var sum = panel(t('unpaid_wages'));
    if (!pr.rows.length) sum.appendChild(el('p', 'muted small', t('no_unpaid')));
    pr.rows.forEach(function (r) { sum.appendChild(kv(r.name + ' · ' + r.days + ' ' + t('days'), money(r.amount))); });
    if (pr.rows.length) {
      sum.appendChild(kv(t('unpaid_wages'), money(pr.total), 'total'));
      sum.appendChild(btn(t('mark_week_paid'), 'primary block', function () { payWeek(p, wk, pr); }));
    }
    body.appendChild(sum);
  }

  function editWorker(p, w) {
    var isNew = !w;
    var x = w || { name: '', role: '', rate: '' };
    openForm({
      title: isNew ? t('add_worker') : t('edit_worker'),
      fields: [
        { key: 'name', label: t('worker_name'), type: 'text', value: x.name, required: true },
        { key: 'role', label: t('role'), type: 'text', value: x.role, max: 40 },
        { key: 'rate', label: t('daily_rate'), type: 'number', min: 0, value: x.rate, hidden: !seesCosts(p) }
      ].filter(function (f) { return !f.hidden; }),
      onSubmit: function (v) {
        if (isNew) {
          var nw = L.sanitizeWorker({ name: v.name, role: v.role, rate: seesCosts(p) ? v.rate : 0 });
          if (!nw) return t('required');
          p.workers.push(nw);
        } else {
          w.name = v.name.slice(0, 60); w.role = v.role.slice(0, 40); if (seesCosts(p)) w.rate = Math.max(0, L.round2(v.rate));
        }
        save(); renderAll();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('confirm_delete_worker'))) return false;
        p.workers = p.workers.filter(function (a) { return a.id !== w.id; });
        p.attendance = p.attendance.filter(function (a) { return a.workerId !== w.id; });
        save(); renderAll();
        return true;
      }
    });
  }

  function payWeek(p, wk, pr) {
    openForm({
      title: t('mark_week_paid'),
      fields: [
        { type: 'note', text: t('pay_wages_note', { from: fmtDate(wk.from), to: fmtDate(wk.to), total: money(pr.total) }) },
        { key: 'date', label: t('payment_date'), type: 'date', value: L.todayStr(), required: true }
      ],
      onSubmit: function (v) {
        var date = L.isDate(v.date) ? v.date : L.todayStr();
        if (!window.confirm(t('cf_wages', { total: money(pr.total), from: fmtDate(wk.from), to: fmtDate(wk.to) }))) return '\u00a0';
        L.markPaid(p, wk.from, wk.to);
        save(); renderAll();
        return null;
      }
    });
  }

  /* --- linked books --- */
  /* ---------- spaces: Home, Design Documents, Contract Projects ---------- */
  function applySpace() {
    var b = document.body;
    b.classList.toggle('space-home', ui.space === 'home');
    b.classList.toggle('space-design', ui.space === 'design');
    b.classList.toggle('space-contract', ui.space === 'contract');
    var h = $('topHome'); if (h) h.hidden = ui.space === 'home';
    var cur = ui.view === 'settings' ? 'more' : ui.view === 'space' ? ui.spacePage : ui.dzTab === 'rates' && ui.projectId ? 'rates' : 'projects';
    Array.prototype.forEach.call(document.querySelectorAll('#dzNav button'), function (x) { x.classList.toggle('active', x.getAttribute('data-dz') === cur); });
    var cc = ui.view === 'settings' ? 'more' : ui.view === 'space' ? ui.spacePage : '';
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button[data-ct]'), function (x) { x.classList.toggle('active', x.getAttribute('data-ct') === cc); });
  }
  /* a project belongs to the space its kind says; a converted project opens in whichever space asked */
  function syncSpace() {
    var cp = currentProject();
    if (!cp) return;
    if (isDocOnly(cp)) ui.space = 'design';
    else if (ui.space === 'design' && !cp.design) ui.space = 'contract';
    else if (ui.space === 'home') ui.space = 'contract';
    applySpace();
  }
  function designProjects() { return state.projects.filter(function (p) { return p.design; }); }
  function showSpacePage(page) {
    ui.spacePage = page;
    if (page === 'home') ui.space = 'home'; else if (ui.space === 'home') ui.space = 'design';
    if (page !== 'home' && ui.space === 'contract') ui.projectId = '';
    ui.dzTab = page;
    showView('space'); renderSpace(); window.scrollTo(0, 0);
  }
  function goHome() { buzz(); ui.projectId = ''; ui.listOpen = ''; showSpacePage('home'); }
  function enterSpace(kind) {
    buzz(); ui.space = kind; ui.projectId = ''; ui.listOpen = ''; ui.tab = 'overview'; ui.section = 'overview'; ui.dzTab = 'projects';
    showView('projects'); renderProjects(); window.scrollTo(0, 0);
  }
  function dzGo(tab) {
    buzz(); ui.space = 'design'; ui.dzTab = tab;
    if (tab === 'projects') { ui.projectId = ''; ui.listOpen = ''; showView('projects'); renderProjects(); window.scrollTo(0, 0); }
    else if (tab === 'docs' || tab === 'libs') showSpacePage(tab);
    else if (tab === 'more') { showView('settings'); renderSettings(); window.scrollTo(0, 0); }
    else if (tab === 'rates') {
      var list = designProjects().filter(function (p) { return p.docOnly; });
      var cp = projectById(ui.lastDz);
      if (!cp || !cp.design) cp = list.slice().sort(function (a, b) { return (b.edited || 0) - (a.edited || 0); })[0];
      if (!cp) { toast(t('sp_no_rates_project')); dzGo('projects'); return; }
      openDesignStep(cp, 'rates');
    }
  }
  function openDesignStep(p, step) {
    ui.lastDz = p.id; ui.projectId = p.id; ui.section = 'design'; ui.tab = 'overview'; ui.listOpen = ''; ui.space = 'design';
    ui.dzTab = step === 'rates' ? 'rates' : 'projects';
    if (window.CBDesignUI) window.CBDesignUI.openStep(p.id, step);
    showView('projects'); renderProjects(); window.scrollTo(0, 0);
  }
  function renderSpace() {
    lastScreenKey = screenKey();
    if (ui.view !== 'space') return;
    var box = $('view-space'); box.textContent = '';
    if (ui.spacePage === 'docs') {
      if (window.CBDesignUI) window.CBDesignUI.documents(box, designHelpers(), designProjects(), function (p, k) { openDesignStep(p, k === 'approvals' ? 'approvals' : k); });
      return;
    }
    if (ui.spacePage === 'libs') { if (window.CBDesignUI) window.CBDesignUI.library(box, designHelpers()); return; }
    /* Home */
    var dps = designProjects().filter(function (p) { return p.docOnly; }), cps = state.projects.filter(function (p) { return !isDocOnly(p); });
    var approved = 0, total = 0;
    dps.forEach(function (p) { window.CBLogic.DOC_KEYS.forEach(function (k) { total++; if (p.design.docs[k].status === 'approved') approved++; }); });
    var lib = state.settings.priceLib;
    box.appendChild(el('h2', 'listhead', t('sp_home')));
    var mine = cps.filter(function (p) { return curRole(p) === 'owner'; });
    if (mine.length) {
      var cert = 0, due = 0, urgent = 0, today0 = L.todayStr(), rmap0 = remMap();
      mine.forEach(function (p) { var s0 = L.projectSummary(state, p.id); cert += s0.certified; due += s0.clientOutstanding; });
      urgent = L.reminders(state, today0, 7).filter(function (r) { return (r.level === 'overdue' || r.level === 'soon') && !L.reminderHidden(rmap0, L.reminderKey(r), today0); }).length;
      var sp = el('div', 'kfs');
      [[t('certified'), money(L.round2(cert)), ''], [t('due_from_client'), money(L.round2(due)), due > 0 ? 'pos' : ''], [t('na_title'), String(urgent), urgent ? 'neg' : '']].forEach(function (x) {
        var c0 = el('div', 'kf' + (x[2] ? ' ' + x[2] : '')); c0.appendChild(kfValue(x[1])); c0.appendChild(el('div', 'kfl', x[0])); sp.appendChild(c0);
      });
      box.appendChild(sp);
    }
    var cards = el('div', 'homecards');
    function card(ico, title, lines, fn) {
      var c = el('button', 'homecard'); c.type = 'button';
      c.appendChild(el('div', 'hc-ico', ico)); c.appendChild(el('h3', null, title));
      lines.forEach(function (x) { c.appendChild(el('div', 'muted small', x)); });
      c.addEventListener('click', fn); cards.appendChild(c);
    }
    card('📑', t('sp_design'), [t('sp_n_projects', { n: dps.length }), t('sp_docs_approved') + ': ' + approved + ' / ' + total], function () { enterSpace('design'); });
    card('🏗️', t('sp_contract'), [t('sp_n_projects', { n: cps.length })], function () { enterSpace('contract'); });
    card('📚', t('sp_libs'), lib ? [t('dz_lib_counts', { m: lib.materials.length, l: lib.labour.length, e: lib.equipment.length })] : [], function () { showSpacePage('libs'); });
    var rpProjects = state.projects.filter(function (p) { return canEdit(p) && (curRole(p) === 'owner' || curRole(p) === 'edit'); });
    if (rpProjects.length) {
      var hb = el('div', 'morebar');
      hb.appendChild(btn('⋯ ' + t('more_btn'), '', function () {
        actionSheet(t('more_btn'), [{ label: '🕘 ' + t('rp_title'), run: function () {
          if (rpProjects.length === 1) { rpMenu(rpProjects[0]); return; }
          actionSheet(t('rp_pick'), rpProjects.map(function (p) { return { label: (isDocOnly(p) ? '📑 ' : '🏗️ ') + p.name, run: function () { rpMenu(p); } }; }));
        } }]);
      }));
      box.insertBefore(hb, box.firstChild);
    }
    box.appendChild(cards);
    var recent = state.projects.slice().sort(function (a, b) { return (b.edited || 0) - (a.edited || 0); }).slice(0, 4);
    if (recent.length) {
      box.appendChild(el('h2', 'listhead', t('sp_recent')));
      recent.forEach(function (p) {
        var r = el('div', 'pcard'); r.tabIndex = 0; r.setAttribute('role', 'button');
        r.appendChild(el('h3', null, (isDocOnly(p) ? '📑 ' : '🏗️ ') + p.name));
        if (p.client || p.location) r.appendChild(el('div', 'muted small', [p.client, p.location].filter(Boolean).join(' · ')));
        r.addEventListener('click', function () {
          buzz(); ui.projectId = p.id; ui.listOpen = ''; ui.space = isDocOnly(p) ? 'design' : 'contract'; ui.tab = 'overview';
          ui.section = isDocOnly(p) ? 'design' : 'overview'; showView('projects'); renderProjects(); window.scrollTo(0, 0);
        });
        box.appendChild(r);
      });
    }
  }
  function leaveSettings() {
    if (ui.space === 'home') showSpacePage('home');
    else { showView('projects'); renderProjects(); }
  }

  /* ---------- render all / views ---------- */
  /* a redraw keeps the page where it was while the screen stays the same (editing a BoQ item, ticking, deleting...);
     changing view, space, tab, section or project still starts at the top */
  var lastScreenKey = '';
  function screenKey() { return [ui.view, ui.space, ui.spacePage, ui.dzTab, ui.projectId, ui.tab, ui.section, ui.listOpen].join('|'); }
  function renderAll() {
    if (!plSnap && state.settings.priceLib) plSnap = L.priceSnap(state.settings.priceLib);
    var keepY = window.pageYOffset, key0 = screenKey(), same = key0 === lastScreenKey;
    renderAllNow();
    lastScreenKey = screenKey();
    if (same && keepY > 0 && lastScreenKey === key0 && window.pageYOffset < keepY) {
      window.scrollTo(0, keepY);
      requestAnimationFrame(function () { if (screenKey() === key0 && window.pageYOffset < keepY) window.scrollTo(0, keepY); });
    }
  }
  function renderAllNow() {
    applyTheme();
    applyStaticText();
    renderProjects();
    renderSpace();
    renderSettings();
    renderReminders();
    renderBackupState();
    if (window.__renderCloud) window.__renderCloud();
  }

  var VIEWS = ['projects', 'settings', 'space'];
  function showView(name) {
    if (name === 'projects' && ui.space === 'home') ui.space = 'contract';
    ui.view = name;
    VIEWS.forEach(function (v) { $('view-' + v).hidden = v !== name; });
    applySpace();
    updateTitle(); updateTabs();
    document.body.classList.remove('view-projects', 'view-settings', 'view-space');
    document.body.classList.add('view-' + name);
    window.scrollTo(0, 0);
  }

  function addAction(p) {
    /* planning adds a task that is not in the BoQ; BoQ items are added in the BoQ */
    var planAdd = function () { window.CBSchedUI.addTask(p, schedHelpers()); };
    return ({ overview: function () { editProject(p); }, boq: function () { editRow(p, null, null, 'item'); }, budget: function () { editBudget(p); }, bills: function () { editBill(p, null); },
         client: function () { editCert(p, null); }, labour: function () { editWorker(p, null); },
         schedule: planAdd, gantt: planAdd, manpower: planAdd, equipment: planAdd })[ui.section] || null;
  }
  $('fab').addEventListener('click', function () {
    var p = currentProject();
    if (!p || listMode()) { newProject(); return; }
    var act = addAction(p); if (act) act();
  });

  /* ---------- reminders: unpaid bills and certificates ---------- */
  var REM_KEY = 'cashbook.rem.v1', NOTIF_KEY = 'cashbook.notif.v1';
  function remMap() { try { return JSON.parse(localStorage.getItem(REM_KEY)) || {}; } catch (e) { return {}; } }
  function remSave(m) { try { localStorage.setItem(REM_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ } renderReminders(); }
  function notifOn() { try { return localStorage.getItem(NOTIF_KEY) === '1'; } catch (e) { return false; } }

  function openReminderTarget(r) {
    ui.projectId = r.projectId;
    ui.section = r.kind === 'cert' || r.kind === 'advance' || r.kind === 'retention' ? 'client' : r.kind === 'wages' ? 'labour' : 'bills';
    showView('projects'); renderProjects(); renderReminders(); window.scrollTo(0, 0);
  }
  function reminderActions(r) {
    var p = projectById(r.projectId), key = L.reminderKey(r), items = [];
    items.push({ label: t('rem_open'), run: function () { openReminderTarget(r); } });
    if (p && r.kind === 'bill') {
      var bill = p.bills.filter(function (b) { return b.id === r.id; })[0];
      if (bill) items.push({ label: t('rem_paid'), run: function () { payBill(p, bill); } });
    }
    if (p && r.kind === 'cert') {
      var cert = p.certs.filter(function (c) { return c.id === r.id; })[0];
      if (cert) items.push({ label: t('rem_received'), run: function () { receiveCert(p, cert); } });
    }
    if (p && r.kind === 'advance') items.push({ label: t('rem_received'), run: function () { receiveAdvance(p); } });
    if (p && r.kind === 'retention') items.push({ label: t('rem_received'), run: function () { receiveRetention(p); } });
    [1, 3, 7].forEach(function (n) {
      items.push({ label: t('rem_snooze', { n: n }), run: function () { var m = remMap(); m[key] = L.addDaysStr(L.todayStr(), n); remSave(m); toast(t('rem_snoozed', { n: n })); } });
    });
    items.push({ label: t('rem_hide'), run: function () { var m = remMap(); m[key] = 'hide'; remSave(m); toast(t('rem_hidden')); } });
    actionSheet((r.who || r.project || '') + ' · ' + money(r.amount), items);
  }

  /* ---------- phone notifications (Android app only) ---------- */
  var notifTimer = null;
  function hasNative() { return !!(window.AndroidBridge && window.AndroidBridge.setNotifications); }
  function syncNotifications() {
    if (!hasNative()) return;
    clearTimeout(notifTimer);
    notifTimer = setTimeout(function () {
      var events = [];
      if (notifOn()) {
        var seq = 0;
        L.notifyPlan(state, L.todayStr(), 14, remMap()).forEach(function (e) {
          var hm = e.time.split(':'), dp = e.date.split('-');
          var at = new Date(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]), Number(hm[0]), Number(hm[1]), 0).getTime();
          var title, text;
          if (e.kind === 'summary') {
            title = t('nt_summary_title', { n: e.n });
            text = (e.overdue ? t('nt_overdue', { n: e.overdue }) + '. ' : '') + e.items.map(function (r) { return (r.kind === 'wages' ? t('fc_wages') : r.kind === 'advance' ? t('adv_title') : r.kind === 'retention' ? t('ret_title') : r.who || r.desc || '') + ' ' + money(r.amount); }).join(', ');
          } else {
            var r = e.item;
            title = (r.kind === 'cert' ? t('nt_due_cert') : r.kind === 'wages' ? t('nt_due_wages') : r.kind === 'retention' ? t('nt_due_ret') : t('nt_due_bill')) + (r.kind === 'wages' || r.kind === 'retention' ? '' : ': ' + (r.who || r.desc || ''));
            text = [r.project, r.desc, money(r.amount)].filter(Boolean).join(' · ');
          }
          seq++;
          events.push({ id: seq, at: at, title: title, text: text });
        });
      }
      try { window.AndroidBridge.setNotifications(JSON.stringify(events)); } catch (e) { /* ignore */ }
    }, 1500);
  }
  function initNotifPanel() {
    var pn = $('notifPanel');
    if (!hasNative()) { pn.hidden = true; return; }
    pn.hidden = false;
    var cb = $('notifOn');
    function note() {
      var ok = true;
      try { ok = window.AndroidBridge.notificationsAllowed(); } catch (e) { /* ignore */ }
      $('notifNote').textContent = notifOn() && !ok ? t('nt_blocked') : t('nt_note');
    }
    cb.checked = notifOn();
    note();
    cb.addEventListener('change', function () {
      try { localStorage.setItem(NOTIF_KEY, cb.checked ? '1' : '0'); } catch (e) { /* ignore */ }
      if (cb.checked) { try { window.AndroidBridge.requestNotificationPermission(); } catch (e) { /* ignore */ } }
      syncNotifications(); setTimeout(note, 1500);
    });
    $('notifTest').addEventListener('click', function () {
      try { window.AndroidBridge.requestNotificationPermission(); window.AndroidBridge.testNotification(t('nt_test_title'), t('nt_test_text')); } catch (e) { /* ignore */ }
      toast(t('nt_test_sent'));
    });
    $('remReset').addEventListener('click', function () { remSave({}); toast(t('rem_restored')); });
  }

  /* the state in words, not only in colour: Overdue 10 days / Due in 3 days / Due today */
  function dueBadge(box, r) {
    if (r.level !== 'overdue' && r.level !== 'soon') return;
    var n = r.due ? L.daysSince(r.due, L.todayStr()) : 0, txt = '';
    if (r.level === 'overdue') txt = n > 0 ? t('bd_overdue_n', { n: n }) : t('overdue');
    else txt = !r.due ? '' : n === 0 ? t('bd_due_today') : t('bd_due_in', { n: -n });
    if (txt) box.appendChild(el('span', 'bdg ' + (r.level === 'overdue' ? 'bad' : 'soon'), txt));
  }

  function reminderRows(list, onPick) {
    return list.map(function (r) {
      var row = el('button', 'remrow ' + r.level);
      row.type = 'button';
      var tx = el('span', 'stext');
      tx.appendChild(el('b', null, r.kind === 'wages' ? t('fc_wages') : r.kind === 'advance' ? t('adv_title') : r.kind === 'retention' ? t('ret_title') : (r.kind === 'cert' ? t('unpaid_cert') + ': ' : '') + (r.who || '—')));
      var cnote = r.note ? t('cn_' + r.note.split(':')[0], { n: r.note.split(':')[1] }) : '';
      tx.appendChild(el('small', 'muted', [r.project, r.desc, cnote, r.due ? t('due_label') + ' ' + fmtDate(r.due) : ''].filter(Boolean).join(' · ')));
      dueBadge(tx, r);
      row.appendChild(tx);
      row.appendChild(el('span', 'amt ' + (r.level === 'overdue' ? 'out' : ''), money(r.amount)));
      row.addEventListener('click', function () { if (onPick) onPick(); reminderActions(r); });
      return row;
    });
  }
  function currentReminders() {
    var rmap = remMap(), today0 = L.todayStr();
    return L.reminders(state, today0, 7).filter(function (r) { return !L.reminderHidden(rmap, L.reminderKey(r), today0); });
  }
  /* the bell: every unpaid bill and certificate, on every screen */
  function openReminders() {
    var list = currentReminders(), ov = el('div', 'overlay open sheetov'), m = el('div', 'modal remmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('reminders')));
    var nw = el('div', 'nwbox'); m.appendChild(nw);
    (function draw() { nw.textContent = ''; nw.hidden = !(window.__news && window.__news.rows(nw, draw)); })();
    if (state.projects.length && state.projects.every(seesCosts)) {
      var fc = el('button', 'remrow'); fc.type = 'button'; fc.appendChild(el('span', 'stext', '💰 ' + t('forecast')));
      fc.addEventListener('click', function () { close(); openForecast(); }); m.appendChild(fc);
    }
    if (!list.length) m.appendChild(el('p', 'muted', t('rem_none')));
    reminderRows(list.slice(0, 30), close).forEach(function (r) { m.appendChild(r); });
    var cl = btn(t('close'), '', close); m.appendChild(cl);
    ov.appendChild(m); ov.addEventListener('click', function (ev) { if (ev.target === ov) close(); });
    document.body.appendChild(ov);
  }
  function renderReminders() {
    var list = currentReminders();
    syncNotifications();
    var urgent = list.filter(function (r) { return r.level === 'overdue' || r.level === 'soon'; });
    var over = list.filter(function (r) { return r.level === 'overdue'; }).length;
    var bell = $('topBell');
    if (bell) {
      var bd = bell.querySelector('.badge');
      var all = urgent.length + (window.__news ? window.__news.count() : 0);
      bd.textContent = all > 99 ? '99+' : String(all);
      bd.hidden = !all;
      bell.setAttribute('aria-label', t('rem_bell', { n: urgent.length, d: over }));
      bell.setAttribute('title', t('reminders'));
    }
    $('remindBox').textContent = '';
  }
  window.__newsBell = renderReminders; window.__openNews = function () { if (!document.querySelector('.remmodal')) openReminders(); };
  if ($('topBell')) $('topBell').addEventListener('click', function () { buzz(); openReminders(); });
  initNotifPanel();

  /* ---------- tabs ---------- */
  /* keyboard shortcuts (computer): Ctrl+1/2/3 sections, Ctrl+F search, Esc closes the top window */
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    var typing = /INPUT|TEXTAREA|SELECT/.test(tag);
    if (e.key === 'Escape') {
      var ov = document.querySelectorAll('.overlay.open'), top = ov[ov.length - 1];
      if (top && top.id !== 'lock') { var c = top.querySelector('[data-close], .cancel, button[type=button].ghost'); if (c) c.click(); else top.classList.remove('open'); e.preventDefault(); }
      return;
    }
    if (!(e.ctrlKey || e.metaKey) || document.querySelector('.overlay.open')) return;
    var tabs = document.querySelectorAll('.tabs button');
    if (/^[1-3]$/.test(e.key) && tabs[+e.key - 1]) { e.preventDefault(); tabs[+e.key - 1].click(); }
    else if (e.key.toLowerCase() === 'f' && !typing) {
      var q = document.querySelector('input[type=search]:not([hidden])'), sb = $('searchBtn');
      if (!q && sb) { sb.click(); q = document.querySelector('input[type=search]:not([hidden])'); }
      if (q) { e.preventDefault(); q.focus(); q.select(); }
    }
  });
  if (window.matchMedia) { var wideMq = window.matchMedia('(min-width: 900px)'); var onWide = function () { try { renderAll(); } catch (e) {} }; if (wideMq.addEventListener) wideMq.addEventListener('change', onWide); else if (wideMq.addListener) wideMq.addListener(onWide); }
  Array.prototype.forEach.call(document.querySelectorAll('.tabs:not(.dznav) button[data-tab]'), function (b) {
    b.addEventListener('click', function () { buzz(); selectTab(b.getAttribute('data-tab')); });
  });
  $('topTitle').addEventListener('click', function () {
    if (!ui.projectId || ui.view !== 'projects') return;
    if (listMode()) return; buzz();
    if (isDocOnly(currentProject())) { ui.tab = 'overview'; ui.section = 'overview'; ui.listOpen = ui.projectId; renderProjects(); window.scrollTo(0, 0); } else infoPop(currentProject());
  });

  /* About */
  /* ---------- Android Back button ----------
     The Android wrapper calls window.cbBack() and acts on the answer:
       'handled' = the page used the press, 'exit' = close the app, 'bg' = send the app to the background (PIN screen). */
  document.addEventListener('input', function (ev) { var o = ev.target && ev.target.closest && ev.target.closest('.overlay'); if (o && !o.hasAttribute('data-noguard')) o._dirty = true; }, true);
  document.addEventListener('change', function (ev) { var o = ev.target && ev.target.closest && ev.target.closest('.overlay'); if (o && !o.hasAttribute('data-noguard')) o._dirty = true; }, true);
  var lastBack = 0;
  function backConfirmDiscard(onDiscard) {
    var ov = el('div', 'overlay open sheetov backask'), m = el('div', 'modal');
    ov.setAttribute('data-noguard', '1');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('back_discard_title')));
    m.appendChild(el('p', null, t('back_discard_text')));
    m.appendChild(btn(t('back_keep'), 'block primary', close));
    m.appendChild(btn(t('back_discard'), 'block danger', function () { close(); onDiscard(); }));
    ov.appendChild(m);
    document.body.appendChild(ov);
  }
  function photosPending() {
    return formStates.some(function (s) { return s.added.length || s.removed.length; });
  }
  /* close a pop-up the way Back does: it asks first when something was typed */
  function dismiss(ov) {
    var form = ov.id === 'formModal';
    var go = function () { if (form) $('formCancel').click(); else if (ov.id === 'pinModal') $('cancelPin').click(); else if (ov.id === 'photoView') $('photoClose').click(); else if (ov.id) closeModal(ov.id); else if (ov.classList.contains('projpop')) closePop(); else if (ov.parentNode) ov.parentNode.removeChild(ov); };
    if (!ov.classList.contains('backask') && (ov._dirty || (form && photosPending()))) backConfirmDiscard(go); else go();
  }
  /* swipe down on a pop-up closes it (touch only). Not the full-screen windows: Takeoff, Bar Schedule, import, photo, PIN. */
  (function () {
    var m = null, ov = null, x0 = 0, y0 = 0, dy = 0, live = false;
    function back() {
      if (!m) return; var n = m, o = ov; m = null; n.style.transition = 'transform .15s'; n.style.transform = '';
      setTimeout(function () { n.style.transition = ''; if (!o.classList.contains('open')) n.style.animation = ''; }, 200);
    }
    document.addEventListener('touchstart', function (e) {
      m = null; if (e.touches.length !== 1 || !e.target.closest) return;
      var box = e.target.closest('.modal'); ov = box && box.parentNode;
      if (!ov || !(ov.classList.contains('sheetov') || ov.classList.contains('projpop') || ov.id === 'formModal' || ov.id === 'aboutModal')) return;
      if (e.target.closest('input, select, textarea, .dragging')) return;
      for (var n = e.target; n && n !== ov; n = n.parentNode) if (n.scrollTop > 0) return;   // further down, a swipe scrolls
      m = box; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dy = 0; live = false;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!m) return; var dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0;
      if (!live) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; if (dy <= 0 || Math.abs(dx) > dy) { m = null; return; } live = true; m.style.animation = 'none'; }   // the opening animation would hold the pop-up still
      if (e.cancelable) e.preventDefault();
      m.style.transform = 'translateY(' + Math.max(0, dy) + 'px)';
    }, { passive: false });
    document.addEventListener('touchend', function () {
      if (!m) return; var far = live && dy > Math.min(150, m.offsetHeight / 3), o = ov; if (far) dismiss(o); back();
    });
    document.addEventListener('touchcancel', back);
  })();
  /* ---------- where Back goes ----------
     The screens that were open are kept in `trail` with their scroll position, each one once. A change of screen is noticed after it
     happened (noteScreen), so the many places that open a screen need no code of their own.
     Home and the project lists are the start: the trail is empty there. Settings is never kept. */
  var trail = [], here = null;
  function atList() { return ui.view === 'projects' && listMode(); }
  function screenNow() {
    var s = { view: ui.view, space: ui.space, page: ui.spacePage, dz: ui.dzTab, pid: '', tab: ui.tab, sec: ui.section, spot: null, deep: 0 }, base;
    if (ui.view === 'settings') base = 'settings';
    else if (ui.view === 'space') base = ui.spacePage === 'home' ? 'home' : 'space|' + ui.space + '|' + ui.spacePage;
    else if (atList()) base = 'list|' + ui.space;
    else {
      s.pid = ui.projectId; base = 'project|' + s.pid + '|' + s.tab + '|' + s.sec;
      if (window.CBDesignUI && (s.sec === 'design' || s.sec === 'rates')) { s.spot = window.CBDesignUI.spot(s.pid, s.sec === 'design'); s.deep = s.spot.deep; }
    }
    s.base = base; s.key = base + (s.spot ? '|' + s.spot.key : '');
    return s;
  }
  function noteScreen() {
    var s = screenNow();
    if (here && here.s.key === s.key) return;
    var old = here; here = { s: s, y: window.pageYOffset };
    if (s.key === 'home' || /^list/.test(s.key)) { trail = []; return; }
    var at = -1; trail.forEach(function (e, i) { if (e.s.key === s.key) at = i; });
    /* a step up inside the same page (the link "Steps", "Analysis") is a way back, not a new screen */
    if (old && old.s.base === s.base && old.s.deep > s.deep) { if (at >= 0) trail.length = at; return; }
    if (at >= 0) trail.splice(at, 1);
    if (!old || old.s.key === 'settings' || (old.s.key === 'home' && s.pid)) return;   // a project opened from Home goes back to its list first
    trail = trail.filter(function (e) { return e.s.key !== old.s.key; });
    trail.push(old); if (trail.length > 30) trail.shift();
  }
  function noteSoon() { setTimeout(noteScreen, 0); }
  document.addEventListener('click', function () { noteScreen(); here.y = window.pageYOffset; noteSoon(); }, true);
  document.addEventListener('touchend', noteSoon, true);
  document.addEventListener('submit', noteSoon, true);
  window.addEventListener('scroll', function () { noteScreen(); here.y = window.pageYOffset; }, { passive: true });
  function toList() {
    ui.listOpen = ui.projectId; ui.section = isDocOnly(currentProject()) ? ui.section : 'overview'; ui.tab = 'overview';
    showView('projects'); renderProjects();
  }
  /* opens a kept screen again; false when it is no longer there (project deleted, page closed to this person) */
  function openKept(e) {
    var s = e.s;
    if (s.pid && !projectById(s.pid)) return false;
    ui.space = s.space;
    if (/^list/.test(s.key)) { ui.dzTab = 'projects'; toList(); }
    else if (s.view === 'space') showSpacePage(s.page);
    else {
      ui.projectId = s.pid; ui.listOpen = ''; ui.tab = s.tab; ui.section = s.sec; ui.dzTab = s.dz;
      if (s.spot) window.CBDesignUI.setSpot(s.pid, s.spot);
      showView('projects'); renderProjects();
    }
    var now = screenNow();
    if (now.key !== s.key) return false;
    window.scrollTo(0, e.y);
    return true;
  }
  function goBackScreen() {
    noteScreen();
    var from = here.s.key;
    while (trail.length) {
      var e = trail.pop();
      if (e.s.key === from) continue;
      if (openKept(e)) { here = { s: screenNow(), y: e.y }; return true; }
    }
    return false;
  }
  /* the window in front: the highest layer, and in one layer the last one */
  function topWindow() {
    var top = null, z = -1;
    Array.prototype.forEach.call(document.querySelectorAll('.overlay.open'), function (o) { var k = parseInt(getComputedStyle(o).zIndex, 10) || 0; if (k >= z) { z = k; top = o; } });
    return top;
  }
  /* an open drop-down list closes first */
  function closeMenus() {
    var some = false;
    Array.prototype.forEach.call(document.querySelectorAll('.dropmenu:not([hidden])'), function (m) { if (m.offsetParent) { some = true; m.parentNode.firstChild.click(); } });
    return some;
  }
  window.cbBack = function () {
    if ($('lock').classList.contains('open')) return 'bg';
    if (closeMenus()) return 'handled';
    var win = topWindow();
    if (win) { dismiss(win); return 'handled'; }
    if (goBackScreen()) return 'handled';
    if (ui.view === 'projects' && ui.projectId && !listMode()) { toList(); window.scrollTo(0, 0); noteScreen(); return 'handled'; }
    if (ui.view === 'settings') { leaveSettings(); noteScreen(); return 'handled'; }
    if (ui.view === 'space' && ui.spacePage !== 'home') { if (ui.space === 'contract') enterSpace('contract'); else dzGo('projects'); noteScreen(); return 'handled'; }
    if (ui.view === 'projects' && ui.space !== 'home') { goHome(); noteScreen(); return 'handled'; }
    if (ui.view !== 'projects' && ui.view !== 'space') { showView('projects'); return 'handled'; }
    var now = Date.now();
    if (now - lastBack < 2000) { lastBack = 0; return 'exit'; }
    lastBack = now;
    toast(t('back_exit'));
    return 'handled';
  };
  /* the arrow in a project and in the full-screen windows is the same as the Back button of the phone */
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#topBack, .winback')) { buzz(); window.cbBack(); } });

  var APP_VERSION = '2.128.0', APP_BUILD = 194;
  $('topAbout').addEventListener('click', function () { $('aboutBtn').click(); });
  $('topSettings').addEventListener('click', function () { buzz(); if (ui.view === 'settings') leaveSettings(); else showView('settings'); });
  $('settingsBack').addEventListener('click', leaveSettings);
  $('topHome').addEventListener('click', goHome);
  Array.prototype.forEach.call(document.querySelectorAll('.tabs button[data-ct]'), function (b) {
    b.addEventListener('click', function () {
      buzz(); ui.space = 'contract';
      if (b.getAttribute('data-ct') === 'libs') showSpacePage('libs'); else { showView('settings'); renderSettings(); window.scrollTo(0, 0); }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#dzNav button'), function (b) { b.addEventListener('click', function () { dzGo(b.getAttribute('data-dz')); }); });
  $('aboutBtn').addEventListener('click', function () { $('aboutVersion').textContent = APP_VERSION + ' (build ' + APP_BUILD + ')'; openModal('aboutModal'); });
  $('aboutBackup').addEventListener('click', function () { closeModal('aboutModal'); var b = $('backupBtn'); b.scrollIntoView({ block: 'center' }); b.click(); });
  $('closeAbout').addEventListener('click', function () { closeModal('aboutModal'); });
  $('aboutModal').addEventListener('click', function (e) { if (e.target === this) closeModal('aboutModal'); });
  /* ---------- settings ---------- */
  $('langSel').addEventListener('change', function () { state.settings.lang = this.value; save(); renderAll(); });
  $('curSel').addEventListener('change', function () { state.settings.currency = this.value; save(); renderAll(); });
  $('themeSel').addEventListener('change', function () { state.settings.theme = this.value; save(); applyTheme(); });
  (function () {
    $('densitySel').addEventListener('change', function () { setUi('density', this.value); });
    $('textSel').addEventListener('change', function () { setUi('text', this.value); }); })();
  $('calSel').addEventListener('change', function () {
    state.settings.calendar = L.CALENDARS.indexOf(this.value) >= 0 ? this.value : 'gregorian';
    save();
    renderAll();
  });

  /* ---------- PIN ---------- */
  function showLock() {
    if (!state.settings.pinHash) return;
    $('pinInput').value = '';
    $('lockMsg').textContent = '';
    $('lock').classList.add('open');
    setTimeout(function () { $('pinInput').focus(); }, 50);
  }

  $('lockForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var pin = $('pinInput').value;
    if (L.hashPin(pin, state.settings.pinSalt) === state.settings.pinHash) {
      $('lock').classList.remove('open');
      $('pinInput').value = '';
    } else {
      $('lockMsg').textContent = t('wrong_pin');
      $('pinInput').value = '';
    }
  });

  document.addEventListener('visibilitychange', function () { if (document.hidden) showLock(); });

  $('setPinBtn').addEventListener('click', function () {
    $('pin1').value = ''; $('pin2').value = ''; $('pinErr').textContent = '';
    openModal('pinModal');
    setTimeout(function () { $('pin1').focus(); }, 50);
  });
  $('cancelPin').addEventListener('click', function () { closeModal('pinModal'); });
  $('pinForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var a = $('pin1').value, b = $('pin2').value;
    if (!L.validPin(a)) { $('pinErr').textContent = t('pin_invalid'); return; }
    if (a !== b) { $('pinErr').textContent = t('pin_mismatch'); return; }
    var salt = L.newSalt();
    state.settings.pinSalt = salt;
    state.settings.pinHash = L.hashPin(a, salt);
    save();
    closeModal('pinModal');
    renderSettings();
  });
  $('removePinBtn').addEventListener('click', function () {
    if (!window.confirm(t('cf_remove_pin'))) return;
    state.settings.pinHash = '';
    state.settings.pinSalt = '';
    save();
    renderSettings();
  });

  /* ---------- files: export, backup, restore ---------- */
  function saveFile(name, mime, content) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
      var where = window.AndroidBridge.saveFile(name, mime, content);
      toast(where ? t('saved') + ' ' + where : t('save_failed'));
      return !!where;
    }
    var blob = new Blob([content], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return true;
  }

  /* binary files (.xlsx): Android gets base64, the browser a normal download */
  function saveBinary(name, mime, bytes) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFileB64 === 'function') {
      var bin = '';
      for (var i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      var where = window.AndroidBridge.saveFileB64(name, mime, btoa(bin));
      toast(where ? t('saved') + ' ' + where : t('save_failed'));
      return;
    }
    var blob = new Blob([bytes], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast(t('xlsx_saved'));
  }
  var XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function saveWorkbook(base, wb) {
    if (!wb) return;
    saveBinary(base + '-' + L.todayStr() + '.xlsx', XLSX_MIME, window.CBExcel.toBytes(wb));
  }


  /* ---------- backup: one file with all data and photos ---------- */
  var BACKUP_KEY = 'cashbook.backup.v1';   // when the last backup file was saved; never part of a backup
  var PREREST_KEY = 'cashbook.prerestore.v1'; // the data that was on the phone before the last restore
  function backupInfo() { try { return JSON.parse(localStorage.getItem(BACKUP_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setBackupInfo(o) { try { localStorage.setItem(BACKUP_KEY, JSON.stringify(o)); } catch (e) { /* ignore */ } }
  function dataCount() {
    return { projects: state.projects.length };
  }
  function hasData() { var c = dataCount(); return c.projects > 0; }

  /* QTO records are stored separately from project state; include them in portable backups. */
  function qtoBackupData(projects) {
    var out = {};
    (projects || []).forEach(function (p) {
      if (!p || !p.id) return;
      try { var raw = localStorage.getItem('cpm.qto.v1.' + p.id); if (raw) out[p.id] = JSON.parse(raw); } catch (e) {}
    });
    return out;
  }
  function restoreQtoData(data, projects) {
    var ids = {}, keys = {}, before = {};
    (projects || []).forEach(function (p) { if (p && p.id) ids[p.id] = 1; });
    Object.keys(data || {}).forEach(function (id) { if (ids[id] && Array.isArray(data[id])) keys[id] = 1; });
    Object.keys(ids).forEach(function (id) { keys[id] = 1; });
    Object.keys(keys).forEach(function (id) { var k = 'cpm.qto.v1.' + id; before[k] = localStorage.getItem(k); });
    try {
      Object.keys(ids).forEach(function (id) {
        var k = 'cpm.qto.v1.' + id;
        if (Object.prototype.hasOwnProperty.call(data || {}, id) && Array.isArray(data[id])) localStorage.setItem(k, JSON.stringify(data[id]));
        else localStorage.removeItem(k);
      });
    } catch (e) {
      Object.keys(before).forEach(function (k) { try { if (before[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, before[k]); } catch (rollbackError) {} });
      throw e;
    }
    return true;
  }
  function buildBackup() {
    var copy = JSON.parse(JSON.stringify(state));
    copy.settings.pinHash = '';
    copy.settings.pinSalt = '';
    copy.qto = qtoBackupData(state.projects);
    copy.backupVersion = 3;
    copy.savedAt = new Date().toISOString();
    copy.photos = {};
    var ids = allPhotoIds();
    return Promise.all(ids.map(function (id) {
      return photoData(id).then(function (d) { return [id, d]; }, function () { return [id, null]; });
    })).then(function (pairs) {
      var n = 0;
      pairs.forEach(function (x) { if (x[1]) { copy.photos[x[0]] = x[1]; n++; } });
      return { text: JSON.stringify(copy), photos: n };
    });
  }
  function doBackup() {
    return buildBackup().then(function (r) {
      var ok = saveFile('cashbook-backup-' + L.todayStr() + '.json', 'application/json', r.text);
      if (ok) {
        var c = dataCount();
        setBackupInfo({ last: Date.now(), projects: c.projects, photos: r.photos, snooze: 0 });
        renderBackupState();
      }
      return ok;
    });
  }
  $('backupBtn').addEventListener('click', function () { doBackup(); });

  function renderBackupState() {
    var info = backupInfo(), box = $('backupState');
    if (box) {
      if (info.last) {
        box.textContent = t('last_backup', { d: fmtDate(new Date(info.last).toISOString().slice(0, 10)), p: info.projects || 0 });
        box.className = 'muted small';
      } else {
        box.textContent = t('no_backup_yet');
        box.className = 'small bkwarn';
      }
    }
    var ban = $('backupBanner');
    if (ban) {
      var age = info.last ? (Date.now() - info.last) / 86400000 : 99;
      var cl = 0; try { if (window.__cloudReady && window.__cloudReady()) cl = window.__cloudCfg().lastBackup || 0; } catch (e) { /* signed out */ }
      var show = hasData() && age >= 7 && Date.now() - cl > 7 * 86400000 &&      // the daily online backup counts
        !(info.snooze && Date.now() < info.snooze);
      ban.hidden = !show;
      if (show) {
        ban.textContent = '';
        ban.appendChild(el('span', 'bktext', info.last ? t('backup_overdue', { n: Math.floor(age) }) : t('backup_never')));
        var row = el('span', 'bkbtns');
        row.appendChild(btn(t('backup_now'), 'primary', function () { doBackup(); }));
        row.appendChild(btn(t('bk_later'), '', function () { var i = backupInfo(); i.snooze = Date.now() + 86400000; setBackupInfo(i); renderBackupState(); }));
        ban.appendChild(row);
      }
    }
    var pr = $('prerestoreBtn');
    if (pr) { var has = false; try { has = !!localStorage.getItem(PREREST_KEY); } catch (e) { /* ignore */ } pr.hidden = !has; }
    var tb = $('trashBtn');
    if (tb) { var nT = (state.trash || []).length; $('trashCount').textContent = nT || ''; }
  }

  /* put photos from a backup on the phone */
  function putPhotos(parsed) {
    var ids = Object.keys(parsed.photos || {}).filter(function (id) {
      var d = parsed.photos[id];
      return /^\d{1,16}$/.test(id) && typeof d === 'string' && d.indexOf('data:image/') === 0 && d.length < 4000000;
    });
    var n = 0;
    return ids.reduce(function (chain, id) {
      return chain.then(function () {
        return window.CBPhotos.put(id, parsed.photos[id]).then(function () { photoCache[Number(id)] = parsed.photos[id]; n++; }).catch(function () { /* skip */ });
      });
    }, Promise.resolve()).then(function () { return n; });
  }
  function restorePhotos(parsed) {
    putPhotos(parsed).then(function (n) {
      renderAll();
      toast(n ? t('photos_restored', { n: n }) : t('restore_fail'));
    });
  }

  /* Recently deleted */
  function openTrash() {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function draw() {
      m.textContent = '';
      m.appendChild(el('h2', null, t('recently_deleted')));
      m.appendChild(el('p', 'muted small', t('trash_note')));
      if (!state.trash.length) m.appendChild(el('p', 'muted', t('trash_empty')));
      state.trash.forEach(function (rec) {
        var left = Math.max(0, L.TRASH_DAYS - Math.floor((Date.now() - rec.deletedAt) / 86400000));
        var row = el('div', 'trashrow');
        var tx = el('span', 'stext');
        tx.appendChild(el('b', null, rec.label || '—'));
        tx.appendChild(el('small', 'muted', t('trash_kind_' + rec.kind) + ' · ' + t('trash_days_left', { n: left })));
        row.appendChild(tx);
        row.appendChild(btn(t('restore_item'), 'primary', function () {
          if (trashRestore(rec)) { save(); renderAll(); toast(t('restored_item')); draw(); }
        }));
        row.appendChild(btn('✕', 'danger', function () {
          if (!window.confirm(t('trash_forever', { name: rec.label || '—' }))) return;
          trashDrop(rec); save(); renderBackupState(); draw();
        }));
        m.appendChild(row);
      });
      m.appendChild(btn(t('close'), 'block', close));
    }
    draw();
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  $('trashBtn').addEventListener('click', openTrash);

  /* undo a restore: the previous data was kept on the phone */
  $('prerestoreBtn').addEventListener('click', function () {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(PREREST_KEY) || 'null'); } catch (e) { /* ignore */ }
    if (!raw || !Array.isArray(raw.projects)) { toast(t('restore_fail')); return; }
    if (!window.confirm(t('prerestore_confirm'))) return;
    var next = L.sanitizeState(raw, { keepPin: false });
    next.settings.pinHash = state.settings.pinHash;
    next.settings.pinSalt = state.settings.pinSalt;
    state = next;
    restoreQtoData(raw.qto || {}, state.projects);
    ui.projectId = '';
    try { localStorage.removeItem(PREREST_KEY); } catch (e) { /* ignore */ }
    save(); renderAll();
    toast(t('restored'));
  });

  /* a backup (file or online): choose projects, they come back as copies; replacing everything is under Advanced */
  function openRestore(parsed, when) {
    var next;
    try { next = L.sanitizeState(JSON.parse(JSON.stringify(parsed)), { keepPin: false }); } catch (e) { toast(t('restore_fail')); return; }
    var ph = parsed.photos && typeof parsed.photos === 'object' ? parsed : null, dd = when ? new Date(when) : null;
    function photos() { if (ph) putPhotos(ph).then(function () { renderAll(); }); }
    window.CBRestore.open({
      lang: state.settings.lang, el: el, btn: btn, date: dd && !isNaN(dd) ? dd.toLocaleString() : '', empty: !state.projects.length,
      items: next.projects.map(function (p) {
        return { name: p.name, info: t('rst_info', { n: (p.design && p.docOnly ? p.design.boq : p.boq).filter(L.isItemRow).length, c: p.certs.length }), pick: function () {
          var c = JSON.parse(JSON.stringify(p)), old = p.id;
          delete c.sync; delete c.nosync; c.id = 'p' + L.newId(); c.edited = Date.now();
          var base = c.name.slice(0, 60), nm = base, i = 2;
          function used(n) { return state.projects.some(function (q) { return q.name === n; }); }
          if (used(nm)) { nm = base + ' (' + t('rst_copy') + ')'; while (used(nm)) nm = base + ' (' + t('rst_copy') + ' ' + i++ + ')'; }
          c.name = nm; state.projects.push(c);
          try { if (parsed.qto && Array.isArray(parsed.qto[old])) localStorage.setItem('cpm.qto.v1.' + c.id, JSON.stringify(parsed.qto[old])); } catch (e) { /* old device lines are optional */ }
        } };
      }),
      pinOk: state.settings.pinHash ? function (pin) { return L.hashPin(pin, state.settings.pinSalt) === state.settings.pinHash; } : null,
      done: function (n) { save(); renderAll(); photos(); toast(t('rst_done', { n: n })); },
      all: function () {
        var fresh = !state.projects.length;
        if (!fresh) try { var pre = JSON.parse(JSON.stringify(state)); pre.qto = qtoBackupData(state.projects); localStorage.setItem(PREREST_KEY, JSON.stringify(pre)); }
        catch (e2) { if (!window.confirm(t('rst_no_safety'))) return; }
        next.settings.pinHash = state.settings.pinHash; next.settings.pinSalt = state.settings.pinSalt;
        /* what is online stays online and comes back by itself; the restored ones do not go up as second copies */
        if (!fresh) next.projects.forEach(function (p) { delete p.sync; p.nosync = true; });
        state = next;
        try { restoreQtoData(parsed.qto || {}, state.projects); } catch (e3) { /* old device lines are optional */ }
        ui.projectId = ''; save(); renderAll(); photos(); toast(t('restored'));
      }
    });
  }

  $('restoreBtn').addEventListener('click', function () { $('restoreFile').click(); });

  $('restoreFile').addEventListener('change', function () {
    var file = this.files && this.files[0];
    var input = this;
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { toast(t('restore_fail')); input.value = ''; };
    reader.onload = function () {
      input.value = '';
      var text = String(reader.result || '');
      try {
        if (/^\s*\{/.test(text.replace(/^﻿/, ''))) {
          var parsed = JSON.parse(text);
          if (parsed && parsed.cashbookPhotos) { restorePhotos(parsed); return; }
          if (!parsed || !Array.isArray(parsed.projects)) throw new Error('not a backup');
          openRestore(parsed, parsed.savedAt || '');
        } else {
          throw new Error('not a backup');
        }
      } catch (e) {
        toast(t('restore_fail'));
      }
    };
    reader.readAsText(file);
  });

  /* ---------- online sync (all books) and backup ---------- */
  (function () {
    var CS = window.CBSync;
    var CLOUD_KEY = 'cashbook.cloud.v1';   // sign-in and connection settings; never part of backups
    var cloud = CS.createCloud({
      fetch: function () { return window.fetch.apply(window, arguments); },
      store: {
        get: function () { try { return JSON.parse(localStorage.getItem(CLOUD_KEY) || '{}') || {}; } catch (e) { return {}; } },
        set: function (o) { try { localStorage.setItem(CLOUD_KEY, JSON.stringify(o)); } catch (e) { /* ignore */ } }
      },
      now: function () { return Date.now(); },
      defaults: window.CB_CLOUD_DEFAULTS || {}
    });
    var invite = '';          // last invite text shown
    var busy = false, again = false, timer = 0, advanced = false;
    var inviteRole = 'view', status = '', authMode = 'signin';
    var draft = { name: '', phone: '', company: '', role: '' };

    function errText(e) {
      var c = (e && e.code) || 'x';
      var m = { network: 'err_network', permission: 'err_permission', EMAIL_EXISTS: 'err_exists', INVALID_LOGIN_CREDENTIALS: 'err_login',
        INVALID_PASSWORD: 'err_login', EMAIL_NOT_FOUND: 'err_login', WEAK_PASSWORD: 'err_weak', INVALID_EMAIL: 'err_email',
        OPERATION_NOT_ALLOWED: 'err_provider', TOO_MANY_ATTEMPTS_TRY_LATER: 'err_many', API_KEY_INVALID: 'err_key',
        'not-configured': 'need_config', 'not-signed-in': 'need_signin', invite_gone: 'invite_gone', invite_expired: 'invite_expired', invite_used: 'invite_used' }[c];
      return m ? t(m) : t('err_generic', { c: c });
    }
    function fail(e) { toast(errText(e)); status = errText(e); syncBad = true; renderCloud(); }
    function ready() { return cloud.signedIn(); }
    function stamp(ms) { return ms ? new Date(ms).toLocaleString() : t('never'); }
    function roleName(r) { return t(r === 'owner' ? 'role_owner' : r === 'edit' ? 'role_edit' : r === 'engineer' || r === 'supervisor' || r === 'site' || r === 'accountant' ? 'prole_' + r : 'role_view'); }
    var PROJECT_ROLES = ['view', 'engineer', 'supervisor', 'site', 'accountant', 'edit'];
    function projectRoleSelect(sel) { PROJECT_ROLES.forEach(function (r) { sel.appendChild(option(r, roleName(r))); }); return sel; }
    /* everyone who shares a project with you (members and owners, not you), remembered on this phone for offline use */
    window.__appUsers = function () {
      var me = '', out = {}, cache = [];
      try { me = cloud.cfg().uid || ''; } catch (e) {}
      try { cache = JSON.parse(localStorage.getItem('cashbook.users.v1') || '[]'); } catch (e) {}
      cache.forEach(function (u) { if (u && u.uid && u.uid !== me) out[u.uid] = u; });
      function add(uid, name, email) { if (uid && uid !== me && (name || email)) out[uid] = { uid: uid, name: String(name || '').slice(0, 60), email: String(email || '').slice(0, 80) }; }
      [pinfo].forEach(function (src) {
        Object.keys(src || {}).forEach(function (id) {
          var d = src[id] || {};
          if (d.meta) add(d.meta.owner, d.meta.ownerName, d.meta.ownerEmail);
          Object.keys(d.members || {}).forEach(function (uid) { var m = d.members[uid] || {}; add(uid, m.name, m.email); });
        });
      });
      var list = Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return (a.name || a.email).localeCompare(b.name || b.email); });
      try { localStorage.setItem('cashbook.users.v1', JSON.stringify(list.slice(0, 200))); } catch (e) {}
      return list;
    };

    window.__cloudCfg = function () { return cloud.cfg(); };   // for the take-off sheet: who measured
    /* ----- shared projects ----- */
    var pinfo = {};           // online project id -> { meta, members }
    var pInvite = '';
    /* projects linked under another account on this device are left alone until that account signs in again */
    function linkedProjects() { var me = cloud.cfg().uid; return state.projects.filter(function (p) { return !!p.sync && (!p.sync.uid || p.sync.uid === me); }); }
    /* every project goes online by itself, once it has something in it.  Those that were left, or restored with everything, stay here. */
    function hasContent(p) { return !!(p.boq.length || p.design || p.bills.length || p.certs.length || p.workers.length || p.diary.length || p.takeoff.length || p.bars.length); }
    function ensureLinked() {
      var ch = Promise.resolve(false);
      state.projects.slice().forEach(function (p) {
        if (p.sync || p.nosync || !hasContent(p) || clash[p.id]) return;
        ch = ch.then(function (any) {
          if (state.projects.indexOf(p) < 0 || p.sync) return any;       // deleted meanwhile
          return linkProject(p).then(function () { return true; });
        });
      });
      return ch;
    }
    /* the same project was on two devices before it was online: ask once instead of making two of it */
    var clash = {}, asking = false;     // local project id -> { id: online id, name }
    function sameName(a, b) { function n(x) { return String(x || '').replace(/\s+/g, ' ').trim().toLowerCase(); } return !!n(a) && n(a) === n(b); }
    function findClashes(idx, have) {
      clash = {};
      var used = {};
      state.projects.forEach(function (p) {
        if (p.sync || p.nosync || !hasContent(p)) return;
        var id = Object.keys(idx).filter(function (k) { return !have[k] && !used[k] && !(clashOk[k] || {})[p.id] && sameName((idx[k] || {}).name, p.name); })[0];
        if (id) { used[id] = 1; clash[p.id] = { id: id, name: p.name, role: idx[id].role }; }
      });
      return used;
    }
    var clashOk = {}, clashLater = false;
    function askClash() {
      var pid = Object.keys(clash)[0];
      if (!pid || asking || clashLater) return;
      var p = state.projects.filter(function (x) { return x.id === pid; })[0], c = clash[pid]; if (!p) return;
      asking = true;
      function next() { asking = false; syncAll(false); }
      function keepBoth() { (clashOk[c.id] = clashOk[c.id] || {})[pid] = 1; delete clash[pid]; next(); }
      function toTrash() { trashPut('project', p.name, p, {}, L.projectPhotoIds(p), true); state.projects = state.projects.filter(function (x) { return x !== p; }); if (ui.projectId === p.id) ui.projectId = ''; delete clash[pid]; save(); renderAll(); }
      var opts = [{ label: t('clash_online'), run: function () { toTrash(); toast(t('clash_in_trash')); next(); } }];
      if (c.role === 'owner') opts.push({ label: t('clash_mine'), run: function () {
        if (!window.confirm(t('clash_mine_ask', { n: p.name }))) { asking = false; clashLater = true; return; }
        cloud.getProject(c.id).then(function (d) {
          if (d && Object.keys(d.members || {}).length) { toast(t('clash_shared')); asking = false; clashLater = true; return; }
          return linkProject(p).then(function () { return cloud.deleteProject(c.id); }).then(function () { return cloud.pIndexDelete(c.id); }).then(function () { delete clash[pid]; next(); });
        }).catch(function (e) { asking = false; clashLater = true; fail(e); });
      } });
      opts.push({ label: t('clash_both'), run: keepBoth }, { label: t('lib_later'), run: function () { asking = false; clashLater = true; } });
      actionSheet(t('clash_title', { n: p.name }), opts, function () { asking = false; clashLater = true; });
    }
    function projectRoleOf(data) {
      var me = cloud.cfg().uid;
      if (!data || !data.meta) return null;
      return data.meta.owner === me ? 'owner' : (data.members && data.members[me] && data.members[me].role) || null;
    }
    /* my rights in a project: the role, plus whatever the owner set for me (custom permissions, costs switch, approver mark) */
    function myRights(data) {
      var role = projectRoleOf(data), me = cloud.cfg().uid, m = role && role !== 'owner' && data.members && data.members[me] || {};
      return { role: role, w: L.cleanW(m.w), cost: typeof m.cost === 'boolean' ? m.cost : undefined, ap: typeof m.ap === 'boolean' ? m.ap : undefined, approve: !!(data && data.meta && data.meta.approve) };
    }
    function setRights(sy, g) { sy.role = g.role; sy.w = g.w; sy.cost = g.cost; sy.ap = g.ap; sy.approve = g.approve; }
    function sameRights(sy, g) { return sy.role === g.role && sy.w === g.w && sy.cost === g.cost && sy.ap === g.ap && !!sy.approve === g.approve; }
    var linking = {};
    function onceLink(key, f) { if (!linking[key]) linking[key] = f().then(function () { delete linking[key]; }, function (e) { delete linking[key]; throw e; }); return linking[key]; }
    function linkProject(p) { return onceLink(p.id, function () { return linkProject1(p); }); }
    function linkProject1(p) {
      var id = CS.newProjectId();
      return cloud.createProject(id, p.name).then(function () {
        delete p.nosync;
        p.sync = { id: id, uid: cloud.cfg().uid, role: 'owner', S: {}, U: {}, last: 0, ix: false, fresh: false, st: 0 };
        saveRaw();
      });
    }
    function pullProjectIndex() {
      return cloud.pIndexGet().then(function (idx) {
        idx = idx || {};
        var have = {}, added = false;
        state.projects.forEach(function (p) { if (p.sync) have[p.sync.id] = 1; });
        var chain = Promise.resolve(), wait = findClashes(idx, have);
        Object.keys(idx).filter(function (id) { return !have[id] && !wait[id]; }).forEach(function (id) {
          chain = chain.then(function () {
            return cloud.getProject(id).catch(function (e) { if (e && e.code === 'permission') return null; throw e; }).then(function (data) {
              var role = projectRoleOf(data);
              if (!role) return cloud.pIndexDelete(id);
              pinfo[id] = { meta: data.meta, members: data.members || {} };
              var np = L.sanitizeProject({ id: 'p' + L.newId(), name: String(data.meta.name || 'Project').slice(0, 60), boqLines: 2 }, 1);
              np.sync = { id: id, uid: cloud.cfg().uid, S: {}, U: {}, last: 0, ix: true, fresh: true, st: 0 };
              setRights(np.sync, myRights(data));
              state.projects.push(np); added = true;
            });
          });
        });
        return chain.then(function () { if (added) saveRaw(); return added; });
      });
    }
    function syncProject(p) {
      var sy = p.sync, startRev = rev;
      var recs = sy.fresh ? {} : L.projectRecords(p);
      var dirty = Object.keys(recs).some(function (k) { return sy.S[k] !== CS.rsig(recs[k]); }) ||
        Object.keys(sy.S).some(function (k) { return sy.S[k] !== '-' && !(k in recs); });
      if (sy.fresh) dirty = true;
      return cloud.getProjectStamp(sy.id).catch(function (e) {
        if (e && e.code === 'permission') return null;
        throw e;
      }).then(function (stamp) {
        if (stamp === null) {
          // either no stamp yet (nothing pushed) or no access: ask for the whole project to find out
          if (!sy.ix && !dirty) return { changed: false };
        }
        if (stamp != null && !dirty && sy.ix && stamp === sy.st) return { changed: false };
        return cloud.getProject(sy.id).catch(function (e) { if (e && e.code === 'permission') return null; throw e; }).then(function (data) {
          var g = myRights(data), role = g.role;
          if (!role) return { gone: true };
          pinfo[sy.id] = { meta: data.meta, members: data.members || {} };
          var me = cloud.cfg().uid, gate = g.approve && role !== 'owner' && !L.roleApproves(role, g.ap);
          if (gate && !sy.fresh) {      // progress needs approval: what this person changed goes up as pending entries
            var cfg0 = cloud.cfg();
            if (L.pendFromLocal(p, sy.S, me, (cfg0.profile && cfg0.profile.name) || cfg0.email || '', Date.now(), CS.rsig)) recs = L.projectRecords(p);
          }
          var r = CS.mergeRecs({ local: recs, S: sy.S, U: sy.U, remote: data.rec || null, canWrite: role !== 'view',
            canWriteKey: function (k) { return !(gate && /^g\d/.test(k)) && L.roleCanWrite(role, k, g.w); }, now: Date.now() });
          var chain = cloud.pushRecs(sy.id, r.push), pushed = Object.keys(r.push).length > 0;
          if (!sy.ix) chain = chain.then(function () { return cloud.pIndexPut(sy.id, p.name, role); });
          var logNote = pushed ? logText(p, r.push) : '';
          return chain.then(function () {
            if (logNote) cloud.addLog(sy.id, logNote, 'sync').catch(function () { /* the log is only informative */ });
            if (rev !== startRev) { again = true; return { changed: false }; }
            if (r.changed || sy.fresh) L.applyProjectRecords(p, r.merged, me);
            var after = L.projectRecords(p), S = {};
            Object.keys(after).forEach(function (k) { S[k] = CS.rsig(after[k]); });
            /* another device sent an older lock: this one kept the newer, so it must go online again */
            if (role === 'owner' && L.keptNewer(r.merged.info, after.info)) { S.info = CS.rsig(r.merged.info); again = true; }
            Object.keys(r.U).forEach(function (k) { if (!(k in after)) S[k] = '-'; });
            var sy2 = p.sync;
            sy2.S = S; sy2.U = r.U; var rightsChanged = !sameRights(sy2, g); setRights(sy2, g); sy2.uid = me; sy2.last = Date.now(); sy2.ix = true; sy2.fresh = false;
            sy2.st = pushed ? 0 : (Number(data.stamp) || 0);
            if (r.conflicts) toast(t('proj_conflicts', { n: r.conflicts }));
            return { changed: r.changed || rightsChanged };
          });
        });
      });
    }
    /* ----- price library and analysis library: the same on every device of this account ----- */
    var libAsked = false;
    function libPack() { return { price: JSON.stringify(state.settings.priceLib || null), tpls: JSON.stringify(state.settings.analysisLib || []) }; }
    function libHasData() { var pl = state.settings.priceLib; return !!((pl && (pl.materials.length || pl.labour.length || pl.equipment.length)) || (state.settings.analysisLib || []).length); }
    function libUp(pk) {
      var at = Date.now();
      return cloud.libPut({ price: pk.price, tpls: pk.tpls, at: at, by: String(navigator.userAgent || '').slice(0, 60) }).then(function () {
        state.settings.libSync = { at: at, h: CS.rsig(pk) }; saveRaw(); return false;
      });
    }
    function libDown(c) {
      try {
        var pl = L.sanitizePriceLib(JSON.parse(c.price)), tp = JSON.parse(c.tpls || '[]');
        state.settings.priceLib = pl;
        state.settings.analysisLib = (Array.isArray(tp) ? tp : []).map(L.sanitizeTemplate).filter(Boolean);
        plSnap = L.priceSnap(pl);   // the new prices are not a change made on this device
        state.settings.libSync = { at: c.at, h: CS.rsig(libPack()) }; saveRaw();
        toast(t('lib_down'));
        return true;
      } catch (e) { return false; }
    }
    /* the library an owner published for a shared project */
    var plibInfo = {};   // online project id -> time it was published
    function plibSeen() { try { return JSON.parse(localStorage.getItem('cashbook.plibseen.v1') || '{}') || {}; } catch (e) { return {}; } }
    function plibMark(id, at) { try { var o = plibSeen(); o[id] = at; localStorage.setItem('cashbook.plibseen.v1', JSON.stringify(o)); } catch (e) { /* ignore */ } }
    function plibCheck() {
      var chain = Promise.resolve(), seen = plibSeen();
      linkedProjects().forEach(function (p) {
        chain = chain.then(function () { return cloud.plibAt(p.sync.id); }).then(function (at) {
          if (at > 0) { plibInfo[p.sync.id] = at; if (p.sync.role !== 'owner' && at > (seen[p.sync.id] || 0)) toast(t('plib_new', { n: p.name })); }
        }, function () { /* no library published, or no access */ });
      });
      return chain;
    }
    function plibUse(p) {
      if (!window.confirm(t('plib_use_ask'))) return;
      cloud.plibGet(p.sync.id).then(function (c) {
        if (!c || !c.price) { toast(t('plib_none')); return; }
        try {
          var pl = L.sanitizePriceLib(JSON.parse(c.price)), tp = JSON.parse(c.tpls || '[]');
          state.settings.priceLib = pl;
          state.settings.analysisLib = (Array.isArray(tp) ? tp : []).map(L.sanitizeTemplate).filter(Boolean);
          plSnap = L.priceSnap(pl);
          var ls = state.settings.libSync; if (ls) state.settings.libSync = { at: ls.at, h: '' };   // this device's copy now differs from your own online copy: it is uploaded at the next sync
          plibMark(p.sync.id, c.at); save(); renderAll(); toast(t('plib_used'));
        } catch (e) { toast(t('plib_none')); }
      }, fail);
    }
    function plibPublish(p) {
      if (!window.confirm(t('plib_pub_ask'))) return;
      var pk = libPack(), at = Date.now();
      cloud.plibPut(p.sync.id, { price: pk.price, tpls: pk.tpls, at: at, by: (cloud.cfg().profile && cloud.cfg().profile.name) || cloud.cfg().email || '' }).then(function () {
        plibInfo[p.sync.id] = at; toast(t('plib_published')); renderAll();
      }, fail);
    }
    function libSyncRun(manual) {
      var ls = state.settings.libSync || { at: 0, h: '' }, pk = libPack(), changedHere = ls.at ? CS.rsig(pk) !== ls.h : libHasData();
      return cloud.libGet().then(function (c) {
        if (!c || !c.price) return libHasData() ? libUp(pk) : false;
        if (!(c.at > ls.at)) return changedHere ? libUp(pk) : false;
        if (!changedHere) return libDown(c);
        if (libAsked && !manual) return false;
        libAsked = true;
        return new Promise(function (res) {
          actionSheet(t('lib_conflict'), [
            { label: t('lib_use_online'), run: function () { res(libDown(c)); } },
            { label: t('lib_keep_mine'), run: function () { libUp(libPack()).then(function () { toast(t('lib_up')); res(false); }, function () { res(false); }); } },
            { label: t('lib_later'), run: function () { res(false); } }
          ]);
        });
      });
    }
    function syncAll(manual) {
      if (!ready()) { if (manual) toast(t('need_signin')); return Promise.resolve(); }
      if (busy) { again = true; return Promise.resolve(); }
      busy = true; again = false; dot('busy');
      var changed = false, projFail = '';
      return Promise.resolve().then(function () {
        return null;
      }).then(function () {
        return pullInbox().then(pullProjectIndex).then(function (added) { if (added) changed = true; return ensureLinked(); }).then(function (l) { if (l) changed = true; },
          function (e) { if (e && e.code === 'network') throw e; projFail = errText(e); });
      }).then(function () {
        var chain = Promise.resolve();
        linkedProjects().forEach(function (p) {
          chain = chain.then(function () { return syncProject(p); }).then(function (r) {
            if (r.gone) {
              var gid = p.sync.id; changed = true;
              if (p.sync.role === 'owner' && p.sync.uid === cloud.cfg().uid) {      // deleted on another device of mine: to Recently deleted here too
                delete p.sync; trashPut('project', p.name, p, {}, L.projectPhotoIds(p), true);
                state.projects = state.projects.filter(function (x) { return x !== p; });
                if (ui.projectId === p.id) ui.projectId = '';
                toast(t('gone_trash', { n: p.name }));
              } else { toast(t('sync_gone', { n: p.name })); delete p.sync; p.nosync = true; }
              cloud.pIndexDelete(gid).catch(function () { /* ignore */ });
            } else if (r.changed) changed = true;
          }, function (e) { if (e && e.code === 'network') throw e; projFail = errText(e); });
        });
        return chain;
      }).then(function () {
        return libSyncRun(manual).then(function (ch) { if (ch) changed = true; }, function (e) { if (e && e.code === 'network') throw e; /* the libraries are tried again next time */ }).then(function () { if (Date.now() - plibLast < 600000 && !manual) return; plibLast = Date.now(); return plibCheck(); }).then(peopleTick);
      }).then(function () {
        busy = false; status = projFail || t('synced'); syncBad = !!projFail; if (!projFail) syncedAt = Date.now(); dot(projFail ? 'err' : 'ok');
        saveRaw();
        if (changed) renderAll(); else renderCloud();
        if (manual) toast(t('synced'));
        if (again) { again = false; schedule(300); }
        askClash();
      }, function (e) { busy = false; if (manual) fail(e); else { status = errText(e); syncBad = true; renderCloud(); } dot('err'); });
    }
    function schedule(ms) {
      if (!ready()) return;
      clearTimeout(timer);
      timer = setTimeout(function () { syncAll(false); }, ms == null ? 2500 : ms);
    }
    /* ----- people: a shared list for the three apps ----- */
    var people = window.CBPeople.create({ app: 'cpm', cloud: cloud }), plibLast = 0, news = window.CBPeople.createNews({ people: people, cloud: cloud, app: 'cpm', title: 'Construction PM', lang: function () { return state.settings.lang; }, el: el, btn: btn, toast: toast,
      fail: function (e) { fail(e); }, users: function () { return window.__appUsers ? window.__appUsers() : []; }, ready: function () { return ready(); }, changed: function () { if (window.__newsBell) window.__newsBell(); }, open: function () { if (window.__openNews) window.__openNews(); } });
    window.__news = news; window.__peopleOpened = news.opened;
    function ptr(k, v) { return window.CBPeople.tr(state.settings.lang, k, v); }
    function peopleHost(redraw) { return { people: people, lang: function () { return state.settings.lang; }, el: el, btn: btn, toast: toast, fail: fail, redraw: redraw, news: news }; }
    function pullInbox() {
      return people.pull(function (it) { return cloud.pIndexPut(it.id, it.name, it.role); }).then(function (got) {
        if (got.length) news.fresh();
      }, function (e) { if (e && e.code === 'network') throw e; });
    }

    /* ----- the share window (share.js) and invite links ----- */
    function toSignIn() { authOpen = true; showView('settings'); renderCloud(); var g = $('sgAccount'); if (g) g.scrollIntoView(); }
    function whenIdle() { return new Promise(function (ok) { (function look() { if (busy) setTimeout(look, 150); else ok(); })(); }); }      // a sync may be putting the same thing online
    function shareBase(o) {
      o.app = 'cpm'; o.people = people; o.cloud = cloud; o.lang = function () { return state.settings.lang; }; o.el = el; o.btn = btn; o.toast = toast; o.fail = fail;
      o.ptr = ptr; o.ekey = window.CBPeople.ekey; o.signedIn = ready; o.signIn = toSignIn; return o;
    }
    var joiner = window.CBShare.createJoin({ app: 'cpm', cloud: cloud, lang: function () { return state.settings.lang; }, toast: toast, ready: function () { return ready(); }, signIn: toSignIn,
      join: function (c) { joinBook(c, true); }, locked: function () { return $('lock').classList.contains('open'); } });
    window.__joinLook = joiner.look;
    function giveWish(id, who, r) { return cloud.getProject(id).then(function (d) { return !d || !d.meta || d.meta.owner !== cloud.cfg().uid ? false : cloud.addPMember(id, who, r); }); }
    function peopleTick() { return news.tick().then(function () { return window.CBShare.settle({ people: people, cloud: cloud, lang: function () { return state.settings.lang; }, toast: toast, ekey: window.CBPeople.ekey, give: giveWish }); }).catch(function () { /* next time */ }); }
    window.__cloudReady = ready;
    window.__scheduleSync = function () { schedule(); };
    window.__syncNow = function () { return syncAll(true); };

    /* ----- backup of everything (also projects) ----- */
    function backupText() {
      var copy = JSON.parse(JSON.stringify(state));
      delete copy.settings.pinHash; delete copy.settings.pinSalt;
      copy.projects.forEach(function (p) { delete p.sync; });
      copy.qto = qtoBackupData(state.projects);
      copy.backupVersion = 3;
      return JSON.stringify(copy);
    }
    function backupNow(quiet) {
      var payload = backupText();
      return cloud.backupPut(payload).then(function () { return cloud.backupGet(); }).then(function (check) {
        if (!check || check.data !== payload) throw new Error('backup-verification-failed');
        cloud.patchCfg({ lastBackup: check.u || Date.now() });
        if (!quiet) toast(t('cloud_backup_done'));
        renderCloud();
      }, function (e) { if (!quiet) fail(e); });
    }
    function restoreNow() {
      cloud.backupGet().then(function (b) {
        if (!b || typeof b.data !== 'string') { toast(t('cloud_no_backup')); return; }
        openRestore(JSON.parse(b.data), b.u || 0);
      }).catch(fail);
    }

    /* ----- sharing ----- */
    function joinBook(text) {
      var p = CS.parseShare(window.CBShare.codeIn(text));
      if (!p) { toast(t('bad_code')); return; }
      if (!ready()) { toast(t('need_signin')); return; }
      if (p.bookId.indexOf('sp') === 0) joinProjectCode(p); else toast(t('bad_code'));
    }
    /* from New project: paste the code (or the whole invite message) */
    window.__joinByCode = function () {
      if (!ready()) { toast(t('need_signin')); return; }
      openForm({
        title: t('join_by_code'), submitLabel: t('join'),
        fields: [{ type: 'note', text: t('join_by_code_note') }, { key: 'code', label: t('join_ph'), type: 'text', value: '', required: true, max: 1500 }],
        onSubmit: function (v) {
          if (!CS.parseShare(window.CBShare.codeIn(v.code))) return t('bad_code');
          joinBook(v.code);
          return null;
        }
      });
    };
    function joinProjectCode(p) {
      if (state.projects.some(function (x) { return x.sync && x.sync.id === p.bookId; })) { toast(t('already_joined')); return; }
      cloud.joinProject(p.bookId, p.code, p.role).then(function () { return cloud.getProject(p.bookId); }).then(function (data) {
        if (!data || !data.meta) throw { code: 'permission' };
        var np = L.sanitizeProject({ id: 'p' + L.newId(), name: String(data.meta.name || 'Project').slice(0, 60), boqLines: 2 }, 1);
        np.sync = { id: p.bookId, uid: cloud.cfg().uid, S: {}, U: {}, last: 0, ix: false, fresh: true, st: 0 };
        setRights(np.sync, myRights(data));
        state.projects.push(np);
        ui.projectId = np.id; ui.listOpen = ''; ui.section = 'overview'; showView('projects');
        save(); toast(t('joined', { n: np.name }));
        return syncAll(false);
      }).then(function () { renderAll(); }).catch(function (e) { fail(e && e.code ? e : { code: 'permission' }); });
    }
    /* deleting a shared project: the owner removes the online copy, a member just leaves */
    window.__projectRelease = function (p) {
      var owner = p.sync.role === 'owner';
      if (!window.confirm(t(owner ? 'confirm_delete_proj_online' : 'confirm_leave_proj_delete'))) return Promise.resolve(false);
      if (!ready()) { toast(t('need_signin')); return Promise.resolve(false); }
      var id = p.sync.id, me = cloud.cfg().uid;
      return (owner ? cloud.deleteProject(id) : cloud.removePMember(id, me, false)).then(function () { return cloud.pIndexDelete(id); }).then(function () { return true; }, function (e) { fail(e); return false; });
    };
    function leaveProject(p) {
      if (!window.confirm(t('confirm_leave_proj'))) return;
      var id = p.sync.id, me = cloud.cfg().uid;
      cloud.removePMember(id, me, false).then(function () { return cloud.pIndexDelete(id); }).then(function () {
        delete p.sync; p.nosync = true; save(); renderAll();
      }, fail);
    }
    window.__projIcon = function (p) {
      if (!p.sync) return p.nosync ? '📱 ' : '';
      if (p.sync.role === 'view') return '👁 ';
      if (p.sync.role !== 'owner') return '👥 ';
      var i = pinfo[p.sync.id];
      return i && Object.keys(i.members || {}).length ? '👥 ' : '☁️ ';
    };
    /* ----- sharing: invites with limits, custom permissions, costs switch, approvals ----- */
    var PERM_LETTERS = L.W_LETTERS.split('');
    function permNames(w) { return String(w || '').split('').map(function (c) { return t('perm_' + c); }).join(', ') || '—'; }
    var inv = { role: 'view', custom: false, w: '', cost: null, ap: null, days: 7, one: false };   // the invite being made
    var pInvList = {};            // project id -> invites already made (loaded when the panel opens)
    var pMemOpen = {};            // member id -> permission editor open
    function cbox(label, checked, onChange) {
      var l = el('label', 'field check'), c = document.createElement('input');
      c.type = 'checkbox'; c.checked = !!checked; c.addEventListener('change', function () { onChange(c.checked); });
      l.appendChild(c); l.appendChild(el('span', null, ' ' + label));
      return l;
    }
    /* the permission checkboxes: letters in, letters out (onChange gets the new letters) */
    function permBoxes(box, letters, onChange) {
      var cur = letters;
      PERM_LETTERS.forEach(function (c) {
        box.appendChild(cbox(t('perm_' + c), cur.indexOf(c) >= 0, function (on) {
          cur = PERM_LETTERS.filter(function (x) { return x === c ? on : cur.indexOf(x) >= 0; }).join('');
          onChange(cur);
        }));
      });
    }
    function expText(ms) { return ms ? t('inv_msg_exp', { d: new Date(ms).toLocaleDateString() }) : t('inv_msg_noexp'); }
    function loadInvites(p, redraw) {
      var id = p.sync.id;
      if (pInvList[id] === undefined) { pInvList[id] = null; cloud.listPInvites(id).then(function (m) { pInvList[id] = m || {}; redraw(); }, function () { pInvList[id] = {}; }); }
    }
    /* what the next person or invite gets */
    function inviteRights() {
      var o = { role: inv.role };
      if (inv.custom) o.w = inv.w || L.roleLetters(inv.role);
      if (inv.cost !== null && inv.cost !== L.roleSeesCosts(inv.role)) o.cost = inv.cost;
      if (inv.ap !== null && inv.ap !== L.roleApproves(inv.role)) o.ap = inv.ap;
      return o;
    }
    /* "More" in the share window: special permissions, limits of the invite, invites made, approval switch */
    function moreRights(P, p, inf, redraw) {
      var id = p.sync.id;
      P.appendChild(cbox(t('perm_custom'), inv.custom, function (on) { inv.custom = on; inv.w = L.roleLetters(inv.role); redraw(); }));
      if (inv.custom) { var pb = el('div', 'permbox'); permBoxes(pb, inv.w || L.roleLetters(inv.role), function (w) { inv.w = w; redraw(); }); P.appendChild(pb); }
      P.appendChild(cbox(t('perm_costs'), inv.cost === null ? L.roleSeesCosts(inv.role) : inv.cost, function (on) { inv.cost = on; redraw(); }));
      P.appendChild(cbox(t('perm_approver'), inv.ap === null ? L.roleApproves(inv.role) : inv.ap, function (on) { inv.ap = on; redraw(); }));
      var er = el('label', 'field'); er.appendChild(el('span', null, t('inv_expires')));
      var es = document.createElement('select');
      [[1, 'inv_days_1'], [7, 'inv_days_7'], [30, 'inv_days_30'], [0, 'inv_never']].forEach(function (o) { es.appendChild(option(String(o[0]), t(o[1]))); });
      es.value = String(inv.days); es.addEventListener('change', function () { inv.days = Number(this.value); redraw(); });
      er.appendChild(es); P.appendChild(er);
      P.appendChild(cbox(t('inv_one'), inv.one, function (on) { inv.one = on; redraw(); }));
      loadInvites(p, redraw);
      P.appendChild(el('h3', null, t('inv_active')));
      var list = pInvList[id], codes = list ? Object.keys(list) : [];
      if (!codes.length) P.appendChild(el('p', 'muted small', list ? t('inv_none') : '…'));
      codes.forEach(function (code) {
        var v = list[code], isObj = v && typeof v === 'object', role = isObj ? v.role : v, row = el('div', 'shrow');
        var bits = [roleName(role)];
        if (isObj && v.w !== undefined) bits.push(permNames(v.w));
        bits.push(isObj && v.exp ? (v.exp < Date.now() ? t('inv_expired') : t('inv_exp_on', { d: new Date(v.exp).toLocaleDateString() })) : t('inv_no_exp'));
        if (isObj && v.one) bits.push(t('inv_one_tag'));
        if (isObj && v.used) bits.push(t('inv_used_n', { n: Object.keys(v.used).length }));
        row.appendChild(el('span', 'shname', code + ' · ' + bits.join(' · ')));
        row.appendChild(btn(t('inv_cancel'), 'danger', function () { cloud.revokePInvite(id, code).then(function () { delete pInvList[id]; redraw(); }, fail); }));
        P.appendChild(row);
      });
      P.appendChild(el('h3', null, t('appr_title')));
      P.appendChild(cbox(t('appr_on'), !!(inf.meta && inf.meta.approve), function (on) {
        cloud.setPApprove(id, on).then(function () { if (inf.meta) inf.meta.approve = on ? true : undefined; p.sync.approve = on; save(); redraw(); }, function (e) { fail(e); redraw(); });
      }));
      P.appendChild(el('p', 'muted small', t('appr_note')));
    }
    /* the rights of one person, below his row */
    function memberRights(id, uid, m, redraw) {
      var W = el('div', 'shrights'), own = m.w !== undefined || m.cost !== undefined || m.ap !== undefined;
      W.appendChild(btn('⚙ ' + t('perm_edit_btn') + (own ? ' •' : ''), 'linkbtn', function () { pMemOpen[uid] = !pMemOpen[uid]; redraw(); }));
      if (!pMemOpen[uid]) return W;
      var ed = el('div', 'permbox'), draft = { w: L.cleanW(m.w) !== undefined ? L.cleanW(m.w) : L.roleLetters(m.role), cost: L.roleSeesCosts(m.role, m.cost), ap: L.roleApproves(m.role, m.ap) };
      permBoxes(ed, draft.w, function (w) { draft.w = w; });
      ed.appendChild(cbox(t('perm_costs'), draft.cost, function (on) { draft.cost = on; }));
      ed.appendChild(cbox(t('perm_approver'), draft.ap, function (on) { draft.ap = on; }));
      ed.appendChild(btn(t('perm_save'), 'block primary', function () {
        var f = {};
        f.w = draft.w === L.roleLetters(m.role) ? null : draft.w;
        f.cost = draft.cost === L.roleSeesCosts(m.role) ? null : draft.cost;
        f.ap = draft.ap === L.roleApproves(m.role) ? null : draft.ap;
        cloud.setPMember(id, uid, f).then(function () {
          ['w', 'cost', 'ap'].forEach(function (k) { if (f[k] === null) delete m[k]; else m[k] = f[k]; });
          pMemOpen[uid] = false; toast(t('perm_saved')); redraw();
        }, fail);
      }));
      W.appendChild(ed);
      return W;
    }
    function PROLES() { var s = document.createElement('select'); projectRoleSelect(s); return Array.prototype.map.call(s.options, function (o) { return [o.value, o.textContent]; }); }
    window.__shareProject = function (p) {
      function inf() { return (p.sync && pinfo[p.sync.id]) || {}; }
      window.CBShare.open(shareBase({
        name: function () { return p.name; }, id: function () { return p.sync ? p.sync.id : ''; }, auto: !p.nosync,
        link: function () { return whenIdle().then(function () { return p.sync ? null : linkProject(p); }).then(function () { schedule(0); renderAll(); }); },
        owner: function () { return p.sync.role === 'owner'; }, ownerName: function () { var m = inf().meta || {}; return m.ownerName || m.ownerEmail || ''; }, myRole: function () { return roleName(p.sync.role); }, leave: function () { leaveProject(p); },
        load: function () { return cloud.getProject(p.sync.id).then(function (d) { if (d && d.meta) pinfo[p.sync.id] = Object.assign(pinfo[p.sync.id] || {}, { meta: d.meta, members: d.members || {} }); }); }, members: function () { return inf().members; },
        confirmRemove: function (n) { return window.confirm(t('cf_remove_member', { name: n, book: p.name })); }, remove: function (u) { return cloud.removePMember(p.sync.id, u, true).then(function () { delete inf().members[u]; }); },
        revoke: function () { return cloud.revokePInvites(p.sync.id).then(function () { delete pInvList[p.sync.id]; }); }, changed: function () { renderProjects(); },
        roles: PROLES(), role: function () { return inv.role; }, setRole: function (v) { inv.role = v; inv.custom = false; inv.w = ''; inv.cost = null; inv.ap = null; }, rights: inviteRights,
        give: function (who, r) { return cloud.addPMember(p.sync.id, who, r).then(function (m) { if (inf().members) inf().members[who.uid] = m; }); },
        change: function (u, r) { return cloud.setPRole(p.sync.id, u, r).then(function () { var m = inf().members[u]; m.role = r; delete m.w; delete m.cost; delete m.ap; }); },
        invite: function (r) { return cloud.createPInvite(p.sync.id, Object.assign(r, { days: inv.days, one: inv.one })).then(function (x) { delete pInvList[p.sync.id]; return p.sync.id + '.' + x.code; }); },
        inviteNote: function () { return expText(inv.days ? Date.now() + inv.days * 86400000 : 0) + (inv.one ? ' ' + t('inv_one') + '.' : ''); },
        memberExtra: function (u, m, redraw) { return memberRights(p.sync.id, u, m, redraw); }, more: function (P, redraw) { moreRights(P, p, inf(), redraw); }
      }));
    };
    /* ----- activity log ----- */
    var LOG_NAMES = { g: 'progress', t: 'take-off', r: 'bar schedule', q: 'progress for approval', b: 'BoQ rows', c: 'certificates', l: 'bills', w: 'workers', a: 'attendance', d: 'diary', info: 'project details', ord: 'BoQ order' };
    function logText(p, push) {
      var n = {}, lines = [], byId = {};
      p.boq.forEach(function (i) { byId[i.id] = i; });
      Object.keys(push).forEach(function (k) {
        var kind = /^(info|ord)$/.test(k) ? k : k.charAt(0), rec = push[k];
        if (!LOG_NAMES[kind]) return;
        var key = kind + (rec && rec.x ? ' (removed)' : '');
        n[key] = (n[key] || 0) + 1;
        var it = (kind === 'g' || kind === 'q') && byId[k.slice(1)];
        if (it && !(rec && rec.x) && lines.length < 3) lines.push((it.no ? it.no + ' ' : '') + String(it.desc || '').slice(0, 30) + ' → ' + (kind === 'q' ? (p.pend[k.slice(1)] || {}).done : it.done));
      });
      var parts = Object.keys(n).map(function (k) { var b = k.split(' ')[0]; return LOG_NAMES[b] + k.slice(b.length) + ' ' + n[k]; });
      return parts.join(', ') + (lines.length ? ': ' + lines.join('; ') : '');
    }
    function logApproval(p, q, ok) {
      var it = p.boq.filter(function (x) { return x.id === q.id; })[0];
      cloud.addLog(p.sync.id, (ok ? 'Approved' : 'Rejected') + ' ' + (q.name || '?') + "'s entry: " + (it ? (it.no ? it.no + ' ' : '') + String(it.desc || '').slice(0, 30) : q.id) + ' → ' + q.done, ok ? 'approve' : 'reject').catch(function () { /* informative only */ });
    }
    var pLog = {};            // project id -> { list } once loaded
    function logPanel(P, p) {
      var id = p.sync.id;
      P.appendChild(el('h3', null, t('log_title')));
      if (!pLog[id]) {
        P.appendChild(btn(t('log_show'), 'block', function () {
          pLog[id] = { list: [] };
          cloud.getLog(id, 100).then(function (r) {
            pLog[id] = r;
            if (p.sync.role === 'owner' && r.extra.length) cloud.pruneLog(id, r.extra).catch(function () { /* later */ });
            renderProjects();
          }, function (e) { delete pLog[id]; fail(e); });
        }));
        return;
      }
      if (!pLog[id].list.length) P.appendChild(el('p', 'muted small', t('log_none')));
      pLog[id].list.forEach(function (e) {
        P.appendChild(el('p', 'small', new Date(e.t).toLocaleString() + ' · ' + (e.n || '?') + ' · ' + e.s));
      });
      P.appendChild(btn(t('log_refresh'), 'block', function () { delete pLog[id]; renderProjects(); }));
    }
    /* progress waiting for approval (approvers) / a note for the person who entered it */
    window.__projectPendPanel = function (p) {
      if (!p.sync) return null;
      var keys = Object.keys(p.pend || {}), me = ready() ? cloud.cfg().uid : '';
      var byId = {}; p.boq.forEach(function (i) { byId[i.id] = i; });
      var list = keys.map(function (k) { return p.pend[k]; }).filter(function (q) { return byId[q.id] && Math.abs(byId[q.id].done - q.done) > 1e-9; });
      if (!list.length) return null;
      if (!L.roleApproves(p.sync.role, p.sync.ap)) {
        var mine = list.filter(function (q) { return q.by === me; }).length;
        return mine ? el('p', 'muted small', t('pend_mine', { n: mine })) : null;
      }
      var P = panel(t('pend_title', { n: list.length }));
      P.setAttribute('data-ro', '1');
      function done() { save(); renderAll(); syncAll(false); }
      list.forEach(function (q) {
        var it = byId[q.id], row = el('div', 'member');
        row.appendChild(el('span', 'mname', (it.no ? it.no + ' ' : '') + it.desc + ' — ' + t('pend_line', { who: q.name || '?', done: q.done, unit: it.unit, cur: it.done })));
        row.firstChild.appendChild(document.createTextNode(' ')); row.firstChild.appendChild(el('span', 'bdg wait', t('bd_pending')));
        var acts = el('div', 'acts');
        acts.appendChild(btn(t('pend_approve'), 'primary', function () { logApproval(p, q, true); L.resolvePend(p, q.id, true); done(); }));
        acts.appendChild(btn(t('pend_reject'), 'danger', function () { logApproval(p, q, false); L.resolvePend(p, q.id, false); done(); }));
        row.appendChild(acts); P.appendChild(row);
      });
      if (list.length > 1) P.appendChild(btn(t('pend_all'), 'block primary', function () { list.forEach(function (q) { logApproval(p, q, true); L.resolvePend(p, q.id, true); }); done(); }));
      return P;
    };
    /* the "share this project" panel shown on the project overview */
    window.__projectSharePanel = function (p) {
      var P = panel(t('proj_share_title'));
      P.setAttribute('data-ro', '1');
      P.appendChild(btn('👥 ' + ptr('share_with'), 'block primary', function () { window.__shareProject(p); }));
      if (!ready()) { P.appendChild(el('p', 'muted small', t('proj_share_signin'))); return P; }
      if (!p.sync) {
        if (!p.nosync) { P.appendChild(el('p', 'muted small', t(hasContent(p) ? 'sync_soon_note' : 'sync_empty_note'))); return P; }
        P.appendChild(el('p', 'muted small', t('sync_here_note')));
        P.appendChild(btn(t('proj_share_btn'), 'block', function () {
          linkProject(p).then(function () { return syncAll(true); }).then(function () { renderAll(); }, fail);
        }));
        return P;
      }
      var sy = p.sync, inf = pinfo[sy.id];
      P.appendChild(el('p', 'muted small', t('sharing_on', { r: roleName(sy.role) }) + ' · ' + t('last_sync', { t: stamp(sy.last) })));
      P.appendChild(btn(t('sync_now'), 'block', function () { syncAll(true); }));
      var pat = plibInfo[sy.id];
      if (sy.role === 'owner') {
        P.appendChild(el('p', 'muted small', pat ? t('plib_pub_at', { d: fmtDateTime(pat) }) : t('plib_pub_none')));
        P.appendChild(btn('📚 ' + t('plib_pub_btn'), 'block', function () { plibPublish(p); }));
      } else if (pat) {
        P.appendChild(el('p', 'muted small', t('plib_pub_at', { d: fmtDateTime(pat) })));
        P.appendChild(btn('📚 ' + t('plib_use_btn'), 'block', function () { plibUse(p); }));
      }
      if (sy.role === 'view') {
        P.appendChild(el('p', 'muted small', t('proj_view_only')));
        P.appendChild(btn(t('leave_proj'), 'block danger', function () { leaveProject(p); }));
      } else if (sy.role !== 'owner') {
        P.appendChild(el('p', 'muted small', t(sy.role === 'edit' ? 'proj_edit_note' : 'proj_role_note')));
        P.appendChild(btn(t('leave_proj'), 'block danger', function () { leaveProject(p); }));
      }
      if (sy.role !== 'owner' && sy.w !== undefined) P.appendChild(el('p', 'muted small', t('perm_custom') + ': ' + permNames(sy.w)));
      logPanel(P, p);
      return P;
    };

    /* ----- panel ----- */
    function field(label, type, value, id, ph) {
      var l = el('label', 'field'); l.appendChild(el('span', null, label));
      var i = document.createElement('input'); i.type = type; i.id = id; i.value = value || ''; i.autocomplete = 'off';
      i.setAttribute('autocapitalize', type === 'text' && /Name|Co|Job/.test(id) ? 'words' : 'off'); i.spellcheck = false;
      if (ph) i.placeholder = ph;
      l.appendChild(i); return l;
    }
    function val(id) { var e = $(id); return e ? e.value.trim() : ''; }
    function profileFields(P, p) {
      P.appendChild(field(t('full_name'), 'text', p.name, 'pName'));
      P.appendChild(field(t('phone'), 'tel', p.phone, 'pPhone'));
      P.appendChild(field(t('company'), 'text', p.company, 'pCompany'));
      P.appendChild(field(t('job_role'), 'text', p.role, 'pRole'));
    }
    function readProfile() { return { name: val('pName'), phone: val('pPhone'), company: val('pCompany'), role: val('pRole') }; }

    function submitAuth() {
      var c = cloud.cfg();
      var db = CS.cleanDbUrl($('cDb') ? val('cDb') : c.dbUrl);
      if (!db) { toast(t('bad_db_url')); return; }
      var key = ($('cKey') ? val('cKey') : c.apiKey || '').replace(/["'\s,]/g, '');
      var mail = val('cMail'), pw = $('cPass').value;
      if (!key || !mail || !pw) { toast(t('need_config')); return; }
      var prof = null;
      if (authMode === 'signup') {
        prof = readProfile(); draft = prof;
        if (!prof.name) { toast(t('need_name')); $('pName').focus(); return; }
        if (pw !== $('cPass2').value) { toast(t('pw_mismatch')); return; }
      }
      cloud.patchCfg({ dbUrl: db, apiKey: key, email: mail });
      var p = authMode === 'signup'
        ? cloud.signUp(mail, pw).then(function () { return cloud.profilePut(prof); })
        : cloud.signIn(mail, pw).then(function () { return cloud.profileGet().catch(function () { return null; }); });
      p.then(function () { status = ''; renderAll(); syncAll(false); backupNow(true); joiner.go(false); }, fail);
    }

    /* one line of the Settings page: icon, name, a short explanation; with `run` it is a button */
    var SIC = {
      cloud: '<path d="M7 18a4 4 0 01-.5-8 6 6 0 0111.5-1A4.5 4.5 0 0117 18z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>', people: '<circle cx="9" cy="9" r="3"/><path d="M3 19c.6-3 3-5 6-5s5.4 2 6 5M16 6.5a3 3 0 010 5.5M18 14.5c1.7.8 2.7 2.4 3 4.5"/>',
      key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M16 6l3 3"/>', out: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>', back: '<path d="M4 12a8 8 0 108-8 8 8 0 00-6 3M6 3v4h4"/>' };
    var acc = {}, authOpen = false, syncedAt = 0, syncBad = false;
    function two2(n) { return ('0' + n).slice(-2); }
    function hhmm(ms) { var d = new Date(ms); return two2(d.getHours()) + ':' + two2(d.getMinutes()); }
    function when(ms) { if (!ms) return stamp(ms); var d = new Date(ms); return fmtDate(d.getFullYear() + '-' + two2(d.getMonth() + 1) + '-' + two2(d.getDate())) + ', ' + hhmm(ms); }   // in the chosen calendar
    function setRow(icon, title, sub, run) {
      var r = el(run ? 'button' : 'div', 'setrow' + (run ? ' go' : '')), i = el('span', 'sic'), x = el('span', 'stx');
      if (run) { r.type = 'button'; r.addEventListener('click', run); }
      i.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + SIC[icon] + '</svg>'; r.appendChild(i);
      x.appendChild(el('b', null, title)); if (sub) x.appendChild(el('small', null, sub)); r.appendChild(x);
      if (run) r.appendChild(el('span', 'chev', '›'));
      return r;
    }
    function fold(key, icon, title, sub, badge, fill) {
      var P = $('cloudPanel'), r = setRow(icon, title, sub, function () { acc[key] = !acc[key]; renderCloud(); });
      r.setAttribute('aria-expanded', acc[key] ? 'true' : 'false');
      if (badge) r.insertBefore(el('span', 'cnt new', badge), r.lastChild);
      P.appendChild(r);
      if (acc[key]) { var B = el('div', 'setbody'); fill(B); P.appendChild(B); }
    }
    /* the online backup sits with the backup file, in the group "Backup and safety" */
    function cloudBackupRows() {
      var B = $('cloudBackup'); B.textContent = '';
      if (!ready()) { B.appendChild(setRow('cloud', t('st_online'), t('st_online_out'), function () { authOpen = true; renderCloud(); $('sgAccount').scrollIntoView({ behavior: 'smooth' }); })); return; }
      var r = setRow('cloud', t('st_online'), t('cloud_last_backup', { t: when(cloud.cfg().lastBackup) })), s = el('span', 'sct');
      s.appendChild(btn(t('cloud_backup_now'), '', function () { backupNow(false); })); r.appendChild(s); B.appendChild(r);
      B.appendChild(setRow('back', t('cloud_restore'), t('st_online_restore_sub'), restoreNow));
    }
    function renderCloud() {
      var P = $('cloudPanel');
      if (!P) return;
      if (P.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;   // do not disturb typing
      var c = cloud.cfg();
      P.textContent = '';
      cloudBackupRows();

      if (!ready()) {
        var D = window.CB_CLOUD_DEFAULTS || {};
        P.appendChild(setRow('cloud', t('st_safe'), t('st_safe_sub')));
        var F0 = P; P = el('div', 'setbody'); F0.appendChild(P);
        if (window.AndroidBridge && window.AndroidBridge.googleSignIn && D.googleClientId) {
          var gb = btn('', 'block google', function () { window.AndroidBridge.googleSignIn(D.googleClientId); });
          gb.appendChild(el('b', 'gmark', 'G')); gb.appendChild(document.createTextNode(' ' + t('continue_google')));
          P.appendChild(gb);
          if (authOpen) P.appendChild(el('p', 'muted small center', t('or_email')));
        }
        if (!authOpen) {
          var two = el('div', 'btnrow');
          [['signin', t('st_email')], ['signup', t('sign_up')]].forEach(function (x, k) { two.appendChild(btn(x[1], k || P.children.length ? '' : 'primary', function () { authMode = x[0]; authOpen = true; renderCloud(); if ($('cMail')) $('cMail').focus(); })); });
          P.appendChild(two); return;
        }
        var tabs = el('div', 'seg');
        [['signin', t('sign_in')], ['signup', t('sign_up')]].forEach(function (x) {
          var bt = btn(x[1], authMode === x[0] ? 'on' : '', function () {
            if ($('cMail')) cloud.patchCfg({ email: val('cMail') });
            if ($('pName')) draft = readProfile();
            authMode = x[0]; renderCloud();
          });
          tabs.appendChild(bt);
        });
        P.appendChild(tabs);
        P.appendChild(field(t('email'), 'email', c.email, 'cMail'));
        P.appendChild(field(t('password'), 'password', '', 'cPass'));
        if (authMode === 'signup') {
          P.appendChild(field(t('confirm_password'), 'password', '', 'cPass2'));
          P.appendChild(el('p', 'muted small', t('about_you')));
          profileFields(P, draft);
        }
        P.appendChild(btn(authMode === 'signup' ? t('sign_up') : t('sign_in'), 'primary block', submitAuth));
        var builtIn = !!(D.dbUrl && D.apiKey);   // the connection is part of the app: nothing to type or change
        if (!builtIn) P.appendChild(btn(t('advanced'), 'block', function () { advanced = !advanced; renderCloud(); }));
        if (!builtIn && advanced) {
          P.appendChild(field(t('db_url'), 'url', c.dbUrl, 'cDb'));
          P.appendChild(field(t('api_key'), 'text', c.apiKey, 'cKey'));
        }
      } else {
        var pr = c.profile || {};
        var who = el('div', 'who setwho'), S0 = people.state(), nReq = Object.keys(S0.reqs || {}).length, nPeople = S0.loaded ? people.list().length : 0;
        who.appendChild(el('div', 'avatar', (pr.name || c.email || '?').trim().charAt(0).toUpperCase()));
        var wt = el('div', 'whotext');
        wt.appendChild(el('strong', null, pr.name || c.email || ''));
        if (pr.name) wt.appendChild(el('span', 'muted small', c.email || ''));
        var bad = syncBad && status;
        var st = el('span', 'small syncline' + (bad ? ' bad' : syncedAt ? ' good' : '')); st.appendChild(el('i')); st.appendChild(document.createTextNode(bad ? status : syncedAt ? t('st_synced', { t: hhmm(syncedAt) }) : t('st_syncing')));
        wt.appendChild(st);
        who.appendChild(wt);
        who.appendChild(btn(t('sync_now'), 'primary', function () { syncAll(true); }));
        P.appendChild(who);
        if (!pr.name) acc.profile = true;
        if (nReq && acc.people == null) acc.people = true;
        fold('profile', 'user', t('my_profile'), pr.name ? [pr.role, pr.company, pr.phone].filter(Boolean).join(' · ') : t('complete_profile'), '', function (B) {
          profileFields(B, pr.name ? pr : draft);
          B.appendChild(btn(t('save'), 'primary block', function () {
            var p2 = readProfile();
            if (!p2.name) { toast(t('need_name')); return; }
            cloud.profilePut(p2).then(function () { toast(t('profile_saved')); acc.profile = false; renderCloud(); }, fail);
          }));
        });
        fold('people', 'people', ptr('title'), nPeople ? t('st_people_n', { n: nPeople }) : t('st_people_sub'), nReq ? t('st_req', { n: nReq }) : '', function (B) { B.classList.add('ppbody'); window.CBPeople.panel(B, peopleHost(renderCloud)); });
        fold('join', 'key', t('st_join'), t('st_join_sub'), '', function (B) {
          B.appendChild(field(t('join_ph'), 'text', '', 'cJoin'));
          B.appendChild(btn(t('join'), 'block primary', function () { joinBook(val('cJoin')); }));
        });
        var out = setRow('out', t('sign_out'), t('st_signout_sub'), function () { if (!window.confirm(t('cf_signout'))) return; cloud.signOut(); people.reset(); news.reset(); pinfo = {}; clash = {}; clashLater = false; invite = ''; status = ''; syncedAt = 0; acc = {}; authOpen = false; renderAll(); });
        out.classList.add('risk'); P.appendChild(out);
      }

    }
    /* result of the Android Google account chooser */
    window.__onGoogle = function (token, err) {
      if (err || !token) {
        if (/Cancellation/.test(err || '')) return;
        toast(/NoCredential/.test(err || '') ? t('google_no_account') : t('google_failed', { c: err || '?' }));
        return;
      }
      cloud.signInGoogle(token).then(function (b) {
        return cloud.profileGet().catch(function () { return null; }).then(function (p) {
          if (!p) { draft = { name: b.displayName || '', phone: '', company: '', role: '' }; acc.profile = true; }
          status = ''; renderAll(); syncAll(false); backupNow(true); joiner.go(false);
        });
      }, fail);
    };
    window.__renderCloud = function () { renderCloud(); dot(); };

    /* small status light in the header: green = synced, spinning = working, red = last attempt failed */
    function dot(cls) {
      var d = $('syncDot');
      if (!d) return;
      d.hidden = !ready();
      if (cls) { d.className = 'sync ' + cls; d.setAttribute('title', cls === 'err' ? status : t('synced')); }
      else if (!d.className || d.className === 'sync') d.className = 'sync ok';
    }
    $('syncDot').addEventListener('click', function () { syncAll(true); });

    /* ----- start: sync when the app opens / returns, then every 30 s ----- */
    function auto() { if (!document.hidden || news.desk) syncAll(false); }   // on Windows also while the window is minimized
    document.addEventListener('visibilitychange', function () { auto(); if (!document.hidden) news.opened(); else news.watch(); });
    setTimeout(function () { news.watch(); news.opened(); if (window.__newsBell) window.__newsBell(); }, 1200);
    setTimeout(joiner.look, 400);      // an invite link opened the app
    setInterval(auto, 30000);
    setTimeout(function () {
      auto();
      var c = cloud.cfg();
      if (ready() && (!c.lastBackup || Date.now() - c.lastBackup > 86400000)) backupNow(true);
    }, 1500);
  })();

  /* the calculator sign, and the button that puts a result into a number box (also used by Takeoff) */
  var CALC_SIGN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="2.5"/><rect x="7.5" y="5.8" width="9" height="3.6" rx=".6"/><path stroke-width="2.6" stroke-linecap="round" d="M8 13h.01M12 13h.01M16 13h.01M8 17.2h.01M12 17.2h.01M16 17.2h.01"/></svg>';
  function calcButton(input) {
    var b = btn('', 'calcbtn', function () { openCalculator(input.value, function (v) { input.value = String(Math.round(Number(v) * 1e6) / 1e6); input.dispatchEvent(new Event('input')); }); });
    b.innerHTML = CALC_SIGN; b.title = t('calculator'); b.setAttribute('aria-label', t('calculator')); return b;
  }
  window.CBCalc = { button: calcButton };
  function openCalculator(initial, onUse) {
    var ov = el('div', 'overlay open sheetov calcov'), m = el('div', 'modal calcmodal');
    var expr = initial && isFinite(parseFloat(initial)) ? String(parseFloat(initial)) : '';
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, t('calculator')));
    var disp = document.createElement('input');
    disp.type = 'text'; disp.className = 'calcdisp'; disp.inputMode = 'none'; disp.value = expr; disp.setAttribute('autocomplete', 'off');
    var res = el('div', 'calcres');
    function show() {
      var v = L.calcEval(expr);
      res.textContent = expr ? (isNaN(v) ? '…' : '= ' + money(v).replace(/^[^\d-]*/, '')) : '';
      res.className = 'calcres' + (isNaN(v) && expr ? ' muted' : '');
    }
    disp.addEventListener('input', function () { expr = disp.value; show(); });
    m.appendChild(disp); m.appendChild(res);
    var keys = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '%', '⌫'];
    var grid = el('div', 'calcgrid');
    keys.forEach(function (k) {
      grid.appendChild(btn(k, 'calckey' + ('÷×−+'.indexOf(k) >= 0 ? ' op' : ''), function () {
        if (k === 'C') expr = '';
        else if (k === '⌫') expr = expr.slice(0, -1);
        else expr += k;
        disp.value = expr; show();
      }));
    });
    m.appendChild(grid);
    var eq = btn('=', 'block', function () {
      var v = L.calcEval(expr);
      if (!isNaN(v)) { expr = String(v); disp.value = expr; show(); }
    });
    m.appendChild(eq);
    m.appendChild(btn(t('use_result'), 'block primary', function () {
      var v = L.calcEval(expr);
      if (isNaN(v)) { toast(t('calc_bad')); return; }
      close(); onUse(String(v));
    }));
    m.appendChild(btn(t('cancel'), 'block', close));
    ov.appendChild(m);
    document.body.appendChild(ov);
    show();
  }
  function actionSheet(title, items, onCancel) {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(el('h2', null, title));
    items.forEach(function (it) {
      m.appendChild(btn(it.label, 'block' + (it.danger ? ' danger' : ''), function () { close(); it.run(); }));
    });
    function cancel() { close(); if (onCancel) onCancel(); }
    m.appendChild(btn(t('cancel'), 'block', cancel));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) cancel(); });
    document.body.appendChild(ov);
  }

  /* ---------- first-time guide ---------- */
  function showGuide() {
    var ov = el('div', 'overlay open sheetov'), m = el('div', 'modal');
    function close() {
      try { localStorage.setItem('cashbook.guide.v1', '1'); } catch (e) { /* ignore */ }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    m.appendChild(el('h2', null, t('guide_title')));
    [1, 2, 3, 4].forEach(function (i) { m.appendChild(el('p', null, t('guide_' + i))); });
    m.appendChild(btn(t('guide_ok'), 'primary block', close));
    ov.appendChild(m);
    document.body.appendChild(ov);
  }
  (function () {
    var seen = false;
    try { seen = !!localStorage.getItem('cashbook.guide.v1'); } catch (e) { seen = true; }
    var empty = !state.projects.length;
    if (!seen && empty && !navigator.webdriver) setTimeout(showGuide, 400);
  })();
  var gb = document.createElement('button');
  gb.type = 'button'; gb.className = 'block'; gb.textContent = t('guide_show');
  gb.addEventListener('click', function () { $('closeAbout').click(); showGuide(); });
  $('aboutBackup').parentNode.insertBefore(gb, $('aboutBackup'));

  /* ---------- start ---------- */
  touchProjects();                   // the same for projects (the list shows the latest change first)
  saveRaw();                         // old cash book data is dropped from storage at the first start of this version
  showSpacePage('home');
  purgeExpiredTrashPhotos();
  renderAll();
  showLock();
})();
