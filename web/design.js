/* Design documents: a project's own BoQ, takeoff and bar schedule prepared before (or apart from) the contract.
   The app's helper bag `A` is passed in, so this file has no private access to the app. */
(function () {
  'use strict';
  var L = window.CBLogic;
  var view = {};   // project id -> open step ('' = the steps page)

  var STEPS = [
    { k: 'info', icon: '📋' }, { k: 'boq', icon: '📑' }, { k: 'takeoff', icon: '📐' }, { k: 'bars', icon: '🔩' }, { k: 'rates', icon: '🧮' }, { k: 'approvals', icon: '✅' }
  ];
  var DOT = { empty: '○', progress: '◐', complete: '●' };

  function render(body, p, A) {
    var step = view[p.id] || '';
    if (step === 'info') return infoStep(body, p, A);
    if (step === 'rates') return ratesStep(body, p, A);
    if (step === 'approvals') return approvalsStep(body, p, A);
    if (step === 'boq') return boqStep(body, p, A);
    if (step === 'takeoff' || step === 'bars') return measureStep(body, p, A, step);
    stepsPage(body, p, A);
  }
  function go(p, k, A) { view[p.id] = k; A.renderAll(); window.scrollTo(0, 0); }
  function back(body, p, A) {
    var b = A.btn('← ' + A.t('dz_steps'), 'backlink', function () { go(p, '', A); });
    b.setAttribute('data-ro', '1');
    body.appendChild(b);
  }

  function stepsPage(body, p, A) {
    var t = A.t, st = L.designSteps(p);
    var pn = A.panel(t('dz_title'));
    pn.appendChild(A.el('p', 'muted small', t('dz_intro')));
    STEPS.forEach(function (s) {
      var row = A.el('div', 'boqrow dzstep');
      row.setAttribute('data-ro', '1');
      row.tabIndex = 0; row.setAttribute('role', 'button');
      row.appendChild(A.el('div', 'title', DOT[st[s.k]] + '  ' + s.icon + ' ' + t('dz_step_' + s.k)));
      row.appendChild(A.el('div', 'detail', t('dz_st_' + st[s.k]) + ' · ' + detail(p, s.k, A)));
      function open() {
        go(p, s.k, A);
      }
      row.addEventListener('click', open);
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      pn.appendChild(row);
    });
    body.appendChild(pn);
    if (A.canEdit(p)) body.insertBefore(A.moreBar(p), body.firstChild);
    var lkp = A.lockPanel(p); if (lkp) body.insertBefore(lkp, body.firstChild.nextSibling || null);
    startBanner(body, p, A);
    var shp = A.sharePanel(p); if (shp) body.appendChild(shp);
  }
  function startBanner(body, p, A) {
    if (!A.docOnly(p)) return;
    var t = A.t, ready = p.design.docs.boq.status === 'approved' && A.canEdit(p);
    var pn = A.panel(t('dz_start_contract'));
    pn.appendChild(A.el('p', 'muted small', t(ready ? 'dz_start_contract_ready' : 'dz_start_contract_wait')));
    if (ready) pn.appendChild(A.btn(t('dz_start_contract'), 'primary', function () { A.startContract(p); }));
    body.appendChild(pn);
  }
  function detail(p, k, A) {
    var d = p.design, t = A.t;
    if (k === 'info') return d.info.projectNo || d.info.description || t('dz_not_filled');
    if (k === 'boq') { var n = d.boq.filter(L.isItemRow).length; return t('dz_n_items', { n: n }); }
    if (k === 'rates') { var lb = A.lib(); return t('dz_lib_counts', { m: lb.materials.length, l: lb.labour.length, e: lb.equipment.length }); }
    if (k === 'takeoff') return t('dz_n_lines', { n: d.takeoff.length });
    if (k === 'bars') return t('dz_n_lines', { n: d.bars.length });
    return t('dz_doc_status', { n: L.DOC_KEYS.filter(function (x) { return d.docs[x].status === 'approved'; }).length });
  }

  /* --- step 1: project information --- */
  function infoStep(body, p, A) {
    var t = A.t, d = p.design;
    back(body, p, A);
    var pn = A.panel(t('dz_step_info'));
    pn.appendChild(A.kv(t('proj_name'), p.name));
    if (p.client) pn.appendChild(A.kv(t('client_name'), p.client));
    if (p.location) pn.appendChild(A.kv(t('location'), p.location));
    pn.appendChild(A.el('p', 'muted small', t('dz_info_note')));
    pn.appendChild(A.kv(t('dz_project_no'), d.info.projectNo || '–'));
    pn.appendChild(A.kv(t('dz_consultant'), d.info.consultant || '–'));
    pn.appendChild(A.kv(t('dz_description'), d.info.description || '–'));
    if (A.canEdit(p)) pn.appendChild(A.btn(t('edit'), 'primary', function () {
      A.openForm({
        title: t('dz_step_info'),
        fields: [
          { key: 'projectNo', label: t('dz_project_no'), type: 'text', value: d.info.projectNo, max: 40 },
          { key: 'consultant', label: t('dz_consultant'), type: 'text', value: d.info.consultant, max: 80 },
          { key: 'description', label: t('dz_description'), type: 'text', value: d.info.description, max: 300 }
        ],
        onSubmit: function (v) {
          d.info = { projectNo: v.projectNo, consultant: v.consultant, contractor: d.info.contractor, description: v.description };
          A.save(); A.renderAll(); return null;
        }
      });
    }));
    body.appendChild(pn);
  }

  /* --- step 2: the design BoQ (its own rows, rates optional until the document is approved) --- */
  function total(d) { return d.boq.reduce(function (s, i) { return s + (L.isItemRow(i) ? L.itemAmount(i) : 0); }, 0); }
  /* rename, dates and delete for a block of the design BoQ (the rows stay when a block is deleted) */
  function blockMenu(p, A, b) {
    var t = A.t, d = p.design;
    A.actionSheet(b.name, [
      { label: t('block_rename'), run: function () {
        A.openForm({ title: t('block_rename'), fields: [{ key: 'name', label: t('block_name'), type: 'text', value: b.name, max: 60, required: true }],
          onSubmit: function (v) { if (!v.name.trim()) return t('required'); b.name = v.name.trim().slice(0, 60); A.save(); A.renderAll(); return null; } });
      } },
      { label: t('block_dates'), run: function () {
        A.openForm({ title: t('block_dates'), fields: [{ key: 'start', label: t('start_date'), type: 'date', value: b.start }, { key: 'end', label: t('end_date'), type: 'date', value: b.end }],
          onSubmit: function (v) {
            var s = L.isDate(v.start) ? v.start : '', e = L.isDate(v.end) ? v.end : '';
            if (s && e && e < s) return t('block_dates_bad');
            b.start = s; b.end = e; A.save(); A.renderAll(); return null;
          } });
      } },
      { label: b.supp ? t('block_supp_off') : t('block_supp_on'), run: function () { if (b.supp) delete b.supp; else b.supp = true; A.save(); A.renderAll(); } },
      { label: t('block_delete'), danger: true, run: function () {
        if (!window.confirm(t('block_delete_ask', { name: b.name }))) return;
        d.boq.forEach(function (r) { if (r.blk === b.id) delete r.blk; });
        d.blocks = d.blocks.filter(function (x) { return x.id !== b.id; }); A.save(); A.renderAll();
      } }
    ]);
  }
  function boqStep(body, p, A) {
    var t = A.t, d = p.design, locked = L.designLocked(p, 'boq'), edit = A.canEdit(p) && !locked;
    back(body, p, A);
    if (locked) body.appendChild(A.el('div', 'warn', t('dz_locked')));
    var items = d.boq.filter(L.isItemRow), unpriced = items.filter(function (i) { return !(i.rate > 0) || !(i.qty > 0); }).length;
    var pn = A.panel(t('dz_step_boq'));
    pn.appendChild(A.kv(t('dz_n_items_lbl'), String(items.length)));
    pn.appendChild(A.kv(t('dz_total'), A.money(total(d)), 'pos', true));
    if (unpriced) pn.appendChild(A.el('div', 'warn', t('dz_unpriced', { n: unpriced })));
    body.appendChild(pn);
    if (edit) {
      var row = A.el('div', 'btnrow');
      row.appendChild(A.btn('＋ ' + t('add_row'), 'primary', function () { editRow(p, A, null, null); }));
      row.appendChild(A.btn('📥 ' + t('import_boq'), '', function () { importInto(p, A); }));
      if (p.boq.length) row.appendChild(A.btn(t('dz_copy_boq'), '', function () { copyFromBoq(p, A); }));
      var nref = d.boq.filter(function (i) { return i.ref > 0 && !(i.rate > 0) && !i.kind; }).length;
      if (nref) row.appendChild(A.btn(t('tp_fill_ref', { n: nref }), '', function () {
        if (!window.confirm(t('tp_fill_ref_ask', { n: nref }))) return;
        L.fillReferenceRates(d.boq); A.save(); A.renderAll();
      }));
      body.appendChild(row);
    }
    if (!d.boq.length) { body.appendChild(A.el('p', 'empty', t('no_items'))); return; }
    var list = A.panel(null);
    /* blocks: a foldable header above the rows of each one (same fold memory as the contract BoQ) */
    var FK = 'cpm.boqfold', fold = {};
    try { fold = JSON.parse(window.localStorage.getItem(FK) || '{}') || {}; } catch (e) { fold = {}; }
    var byBlk = {}; (d.blocks || []).forEach(function (b) { byBlk[b.id] = { b: b, n: 0, total: 0 }; });
    d.boq.forEach(function (i) { var x = byBlk[i.blk]; if (x && L.isItemRow(i)) { x.n++; x.total += L.itemAmount(i); } });
    d.boq.forEach(function (it, pos) {
      var bx = byBlk[it.blk];
      if (bx && (pos === 0 || d.boq[pos - 1].blk !== it.blk)) {
        var key = 'd' + p.id + ':' + it.blk, fo = !!fold[key];
        var bh = A.el('div', 'boqrow typed blockrow'), btp = A.el('div', 'boqtop'), bmt = A.el('div', 'meta');
        bmt.appendChild(A.el('span', 'boqtag', (fo ? '▸ ' : '▾ ') + t('block')));
        bmt.appendChild(A.el('div', 'title', bx.b.name));
        bmt.appendChild(A.el('div', 'detail', t('boq_items_n', { n: bx.n })));
        btp.appendChild(bmt); btp.appendChild(A.el('div', 'boqamt', A.money(bx.total)));
        btp.addEventListener('click', function () { if (fo) delete fold[key]; else fold[key] = 1; try { window.localStorage.setItem(FK, JSON.stringify(fold)); } catch (e) {} A.renderAll(); });
        bh.appendChild(btp);
        if (edit) {
          var bmb = A.btn('⋯', 'boqmenu', function (e) { if (e) e.stopPropagation(); blockMenu(p, A, bx.b); });
          bmb.setAttribute('aria-label', t('row_menu')); bh.appendChild(bmb);
        }
        list.appendChild(bh);
      }
      if (bx && fold['d' + p.id + ':' + it.blk]) return;
      var r = A.el('div', 'boqrow');
      if (L.isItemRow(it)) {
        r.appendChild(A.el('div', 'title', (it.no ? it.no + '  ' : '') + it.desc));
        var ok = it.rate > 0 && it.qty > 0;
        r.appendChild(A.el('div', 'detail', it.unit + ' · ' + it.qty + ' × ' + L.rateStr(it.rate) + ' = ' + A.money(L.itemAmount(it)) + (ok ? '' : '  ⚠ ' + t('dz_rate_needed')) + (it.ref > 0 && !(it.rate > 0) ? ' · ' + t('tp_ref_short', { r: L.rateStr(it.ref) }) : '')));
      } else {
        r.classList.add('boqhead');
        r.appendChild(A.el('div', 'title', (it.no ? it.no + '  ' : '') + it.desc));
      }
      if (edit) {
        r.tabIndex = 0; r.setAttribute('role', 'button');
        r.addEventListener('click', function () { editRow(p, A, it, pos); });
      }
      list.appendChild(r);
    });
    body.appendChild(list);
  }



  /* --- step 5: rate analysis; this part holds the price library (kept once for every project) --- */
  var libTab = 'materials';
  var fnum = function (v) { return v == null ? '–' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 4 }); };
  function libPage(body, p, A) {
    var t = A.t, lib = A.lib(), edit = (p ? A.canEdit(p) : true) && A.canPrice(p);
    var pn = A.panel(t('dz_lib_title'));
    var facts = document.createElement('details'); facts.className = 'libfacts'; facts.appendChild(A.el('summary', null, t('dz_pu_settings')));
    facts.appendChild(A.el('p', 'muted small', t('dz_lib_note')));
    facts.appendChild(A.kv(t('dz_lib_overhead'), (Math.round(lib.overhead * 10000) / 100) + ' %'));
    facts.appendChild(A.kv(t('dz_lib_profit'), (Math.round(lib.profit * 10000) / 100) + ' %'));
    facts.appendChild(A.kv(t('dz_lib_vat'), lib.vatRate + ' %' + ' · ' + t('dz_vat_count', { n: lib.materials.filter(function (m) { return m.vat > 0; }).length, m: lib.materials.length })));
    facts.appendChild(A.kv(t('dz_lib_zone'), lib.zone || '–'));
    var miss = {}, nMiss = 0; ['materials', 'labour', 'equipment'].forEach(function (k) { miss[k] = lib[k].filter(function (x) { return isBasicLine(k, x) && !x[PU_F[k][1]]; }).length; nMiss += miss[k]; });
    var today = L.todayStr(), sp = L.stalePrices(lib, today);
    facts.appendChild(A.kv(t('dz_stale_after'), lib.staleMonths > 0 ? lib.staleMonths + ' ' + t('dz_months') : t('dz_off')));
    if (sp.stale.length) pn.appendChild(A.el('div', 'warn', t('dz_stale_warn', { n: sp.stale.length, m: lib.staleMonths })));
    if (sp.undated) pn.appendChild(A.el('div', 'muted small', t('dz_undated', { n: sp.undated })));
    var li = lib.lastImport;
    if (li) {
      facts.appendChild(A.kv(t('dz_q_last'), (li.label || '') + (li.date ? ' · ' + li.date : '')));
      facts.appendChild(A.el('div', 'muted small', t('dz_q_moved', { n: li.count, u: li.up, d: li.down, a: li.added, p: (li.avg > 0 ? '+' : '') + li.avg })));
      li.top.slice(0, 5).forEach(function (r) { facts.appendChild(A.el('div', 'detail muted', (r.pct > 0 ? '▲ ' : '▼ ') + r.name + ': ' + fnum(r.old) + ' → ' + fnum(r.now) + ' (' + (r.pct > 0 ? '+' : '') + r.pct + ' %)')); });
      var qd = L.quarterDue(lib, today);
      if (qd) pn.appendChild(A.el('div', 'warn', t('dz_q_due', { m: qd.months, l: qd.label || qd.date })));
    }
    if (!A.canPrice(p)) pn.appendChild(A.el('div', 'muted small', t('dz_price_roles')));
    if (edit) {
      var row = A.el('div', 'btnrow');
      row.appendChild(A.btn(t('dz_lib_profit_edit'), '', function () {
        A.openForm({ title: t('dz_lib_profit_edit'), fields: [
          { key: 'oh', label: t('dz_lib_overhead') + ' (%)', type: 'number', min: 0, max: 100, filled: true, value: Math.round(lib.overhead * 10000) / 100 },
          { key: 'pct', label: t('dz_lib_profit') + ' (%)', type: 'number', min: 0, max: 100, filled: true, value: Math.round(lib.profit * 10000) / 100 }],
          onSubmit: function (v) { var lib = A.lib(); lib.overhead = Math.min(1, Math.max(0, v.oh / 100)); lib.profit = Math.min(1, Math.max(0, v.pct / 100)); A.save(); A.renderAll(); return null; } });
      }));
      row.appendChild(A.btn(t('dz_vat_edit'), '', function () {
        A.openForm({ title: t('dz_vat_edit'), fields: [
          { key: 'rate', label: t('dz_lib_vat') + ' (%)', type: 'number', min: 0, max: 100, filled: true, value: lib.vatRate },
          { key: 'all', label: t('dz_vat_all'), type: 'select', value: 'keep', options: [{ value: 'keep', label: t('dz_vat_keep') }, { value: 'yes', label: t('dz_vat_all_yes') }, { value: 'no', label: t('dz_vat_all_no') }] }],
          onSubmit: function (v) {
            var lib = A.lib(); lib.vatRate = Math.min(100, Math.max(0, Math.round((Number(v.rate) || 0) * 100) / 100));
            var changed = [];
            lib.materials.forEach(function (m) {
              var was = L.matUnitPrice(m), moved = false;
              function rate(vat) { return v.all === 'yes' ? lib.vatRate : v.all === 'no' ? 0 : vat > 0 ? lib.vatRate : 0; }
              m.vat = rate(m.vat);
              (m.offers || []).forEach(function (o) { var r = rate(o.vat); if (r !== (o.vat || 0)) { o.vat = r; moved = true; } });   // the prices by brand and place follow: a project may use one of them
              if (moved || L.matUnitPrice(m) !== was) changed.push({ kind: 'materials', entry: m });
            });
            A.save();
            if (changed.length) pushPrices(A, changed, 'vat');
            A.save(); A.renderAll();
            return null;
          } });
      }));
      row.appendChild(A.btn(t('dz_of_place_all'), '', function () { placeAll(A); }));
      row.appendChild(A.btn(t('dz_lib_zone_edit'), '', function () {
        A.openForm({ title: t('dz_lib_zone'), fields: [{ key: 'zone', label: t('dz_lib_zone'), type: 'text', value: lib.zone || '', max: 60 }],
          onSubmit: function (v) { var lib = A.lib(); lib.zone = v.zone.trim(); A.save(); A.renderAll(); return null; } });
      }));
      row.appendChild(A.btn(t('dz_starter'), '', function () { addStarter(A); }));
      row.appendChild(A.btn(t('dz_clean'), '', function () { cleanLibrary(A); }));
      row.appendChild(A.btn(t('dz_stale_edit'), '', function () {
        A.openForm({ title: t('dz_stale_after'), fields: [{ key: 'm', label: t('dz_stale_after') + ' (' + t('dz_months') + ', 0 = ' + t('dz_off') + ')', type: 'number', min: 0, max: 60, filled: true, value: lib.staleMonths }],
          onSubmit: function (v) { var lib = A.lib(); lib.staleMonths = Math.min(60, Math.max(0, Math.round(v.m) || 0)); A.save(); A.renderAll(); return null; } });
      }));
      row.appendChild(A.btn(t('dz_checked_today'), '', function () {
        if (!window.confirm(t('dz_checked_confirm'))) return;
        var n = 0; ['materials', 'labour', 'equipment'].forEach(function (k) { lib[k].forEach(function (x) { if (x.price > 0 || x.wage > 0 || x.rental > 0) { x.date = today; n++; } }); });
        A.save(); A.renderAll(); A.toast(t('dz_checked_done', { n: n }));
      }));
      /* all the setup actions sit behind one button at the right corner of the panel */
      var all = A.dropItems([].slice.call(row.children));
      function part(head, keys) { return [{ head: t(head) }].concat(keys.map(function (k) { return all.filter(function (i) { return i.label === t(k); })[0]; })); }
      var bar = A.el('div', 'setupbar'), sb = A.dropBtn('⚙ ' + t('dz_setup'), '', part('dz_set_prices', ['dz_of_place_all', 'dz_lib_zone_edit', 'dz_stale_edit', 'dz_checked_today']).concat(part('dz_set_pct', ['dz_lib_profit_edit', 'dz_vat_edit']), part('dz_set_lines', ['dz_starter', 'dz_clean'])), true);
      bar.appendChild(sb); pn.style.position = 'relative'; pn.appendChild(bar);
    }
    body.appendChild(pn);
    var top = A.el('div', 'libtop');
    if (edit) top.appendChild(A.btn('📥 ' + t('dz_lib_import'), '', function () { importLib(A); }));
    if (nMiss) {
      var mb = A.btn('⚠ ' + t('dz_pu_missn', { n: nMiss }), 'libmiss', function () {   // the lines without a price, and nothing else
        if (!miss[libTab]) libTab = ['materials', 'labour', 'equipment'].filter(function (k) { return miss[k]; })[0];
        pu.view = 'basic'; pu.miss = true; pu.q = ''; A.renderAll(); var s = document.querySelector('.putools'); if (s) s.scrollIntoView();
      });
      mb.setAttribute('data-ro', '1'); top.appendChild(mb);
    }
    if (top.firstChild) pn.appendChild(top);
    pn.appendChild(facts);
    if (edit) {
      var rp = L.repeats(lib);
      if (rp.length) pn.appendChild(A.btn('🔗 ' + t('dz_pu_join', { n: rp.length }), 'primary block', function () { joinAll(A); }));
    }
    priceList(body, p, A, edit);
  }
  /* the repeated lines become one line each: the list is shown first */
  function joinAll(A) {
    var t = A.t, lib = A.lib(), rp = L.repeats(lib);
    if (!window.confirm(t('dz_pu_join_ask') + '\n\n' + rp.map(function (r) { return r.old.desc + ' → ' + r.to; }).join('\n'))) return;
    var groups = []; A.projects().forEach(function (q) { if (q.design) groups.push({ analyses: q.design.analyses, trans: q.trans }); if (Array.isArray(q.analyses)) groups.push({ analyses: q.analyses, trans: q.design ? null : q.trans }); });
    var r = L.joinRepeats(lib, window.CBStarter ? window.CBStarter.materials : [], groups);
    A.save(); A.renderAll(); A.toast(t('dz_pu_joined', { n: r.joined }) + (r.kept.length ? ' ' + t('dz_pu_kept', { l: r.kept.join(', ') }) : ''));
  }
  /* --- the price list: a box for the price on every line. Typing a price saves it; the projects are updated once, with the button at the bottom --- */
  var pu = { q: '', view: 'basic', miss: false, open: {}, fam: {}, changed: {} };
  var PU_F = { materials: ['desc', 'price'], labour: ['trade', 'wage'], equipment: ['name', 'rental'] };
  var puBasic = null;
  function basicNames() {
    if (puBasic) return puBasic;
    puBasic = { materials: {}, labour: {}, equipment: {} };
    (window.CBAnalysisLib && window.CBAnalysisLib.items || []).forEach(function (x) {
      if (x.l !== 1) return;
      [['materials', x.m], ['labour', x.c], ['equipment', x.e]].forEach(function (k) { (k[1] || []).forEach(function (r) { puBasic[k[0]][String(r[0]).toLowerCase()] = 1; }); });
    });
    return puBasic;
  }
  function isBasicLine(kind, x) { var n = basicNames()[kind]; return !!n[x[PU_F[kind][0]].toLowerCase()] || L.aliasList(x).some(function (a) { return n[a.toLowerCase()]; }); }
  function usedIds(A) {
    var o = { materials: {}, labour: {}, equipment: {} };
    A.projects().forEach(function (q) {
      [q.design && q.design.analyses, q.analyses].forEach(function (list) { (Array.isArray(list) ? list : []).forEach(function (an) {
        [['materials', an.mats], ['labour', an.labs], ['equipment', an.eqps]].forEach(function (k) { (k[1] || []).forEach(function (m) { if (m.ref) o[k[0]][m.ref] = 1; }); });
      }); });
    });
    return o;
  }
  function priceList(body, p, A, edit) {
    var t = A.t, kind = libTab, nm = PU_F[kind][0], pf = PU_F[kind][1], today = L.todayStr(), box = A.panel(null), used = usedIds(A)[kind];
    function all() { return A.lib()[kind]; }
    function isBasic(x) { return isBasicLine(kind, x); }
    function inView(x, v) { return v === 'all' || (v === 'mine' ? used[x.id] : isBasic(x)); }
    var tabs = A.el('div', 'seg subseg pufit');
    [['materials', 'dz_lib_materials'], ['labour', 'dz_lib_labour'], ['equipment', 'dz_lib_equipment']].forEach(function (x) {
      var b = A.btn(t(x[1]) + ' (' + A.lib()[x[0]].length + ')', kind === x[0] ? 'active' : '', function () { libTab = x[0]; A.renderAll(); });
      b.setAttribute('data-ro', '1'); tabs.appendChild(b);
    });
    body.appendChild(tabs);
    var find = document.createElement('input'); find.type = 'search'; find.className = 'pufind'; find.placeholder = t('dz_pu_find'); find.setAttribute('aria-label', t('dz_pu_find')); find.value = pu.q; find.setAttribute('data-ro', '1');
    find.addEventListener('input', function () { pu.q = find.value; draw(); });
    var tools = A.el('div', 'putools'); tools.appendChild(find); var seg = A.el('div', 'seg puviews pufit'); tools.appendChild(seg); body.appendChild(tools);
    body.appendChild(box);
    if (edit) body.appendChild(A.btn('＋ ' + t('add_row'), 'block', function () { editLib(A, kind, null); }));
    var bar = A.el('div', 'pubar'); body.appendChild(bar);

    function drawBar() {
      var n = Object.keys(pu.changed).length; bar.textContent = ''; bar.hidden = !n || !edit; if (bar.hidden) return;
      bar.appendChild(A.el('div', null, '✔ ' + t('dz_pu_saved', { n: n })));
      bar.appendChild(A.btn(t('dz_pu_push'), 'primary', function () {
        var ch = Object.keys(pu.changed).map(function (k) { var a = k.split('|'); return { kind: a[0], entry: byId(A.lib()[a[0]], Number(a[1])) }; }).filter(function (c) { return c.entry; });
        var r = pushPrices(A, ch, 'price'); if (r === false) return;
        pu.changed = {}; A.save(); if (r === null) A.toast(t('dz_pu_none')); A.renderAll();
      }));
    }
    function set(x, raw, inp) {
      var e = byId(all(), x.id); if (!e) return;
      var v = raw.trim() === '' ? null : Number(raw); if (v != null && !(v > 0)) { inp.value = e[pf] || ''; return; }
      if ((e[pf] || null) === v) return;
      e[pf] = v; e.date = v ? today : ''; e.qtr = ''; if (kind === 'materials' && v && !e.place && A.lib().zone) e.place = A.lib().zone.slice(0, 40);
      A.save(); if (v) pu.changed[kind + '|' + e.id] = 1; else delete pu.changed[kind + '|' + e.id];
      var r = inp.closest('.purow'); if (r) { r.classList.toggle('pumiss', !v); r.classList.toggle('pudone', !!v); var d = r.querySelector('.detail'); if (d) d.textContent = detail(e); }
      heads(); drawBar();
    }
    function unitOf(x) { return kind === 'materials' ? (x.pUnit || '–') + (x.conv !== 1 && x.aUnit && x.pUnit !== fnum(x.conv) + ' ' + x.aUnit ? ' (' + fnum(x.conv) + ' ' + x.aUnit + ')' : '') : t('dz_pu_day'); }
    function detail(x) {
      var o = [], mo = x.date ? L.monthsSince(x.date, today) : null, lib = A.lib();
      if (!x[pf]) o.push('⚠ ' + t('dz_price_missing'));
      if (x.local) o.push(x.local); else if (kind === 'materials' && L.localOf(x.desc)) o.push(L.localOf(x.desc));   // the name of the market
      if (x.brand || x.place) o.push([x.brand, x.place].filter(Boolean).join(', '));
      if (x.offers && x.offers.length) o.push(t('dz_of_more', { n: x.offers.length }));
      if (x.vat > 0) o.push(t('dz_vat_incl', { v: fnum(x.vat) }));
      if (x[pf] && x.date) o.push((lib.staleMonths > 0 && mo != null && mo >= lib.staleMonths ? '⏳ ' : '') + x.date);
      if (x.hist && x.hist.length) o.push('↶ ' + fnum(x.hist[0][1]));
      return o.join(' · ');
    }
    function row(x, label) {
      var r = A.el('div', 'purow' + (x[pf] ? '' : ' pumiss') + (pu.changed[kind + '|' + x.id] ? ' pudone' : '')), l = A.el('div', 'puname');
      l.appendChild(A.el('div', 'title', (label || x[nm]) + (x.sub ? '  · ' + t('dz_substitute') : ''))); l.appendChild(A.el('div', 'detail', detail(x)));
      if (edit) { l.tabIndex = 0; l.setAttribute('role', 'button'); l.addEventListener('click', function () { editLib(A, kind, byId(all(), x.id)); }); }
      r.appendChild(l);
      var c = A.el('label', 'pucell');
      if (edit) {
        var i = document.createElement('input'); i.type = 'number'; i.min = '0'; i.step = 'any'; i.setAttribute('inputmode', 'decimal'); i.setAttribute('enterkeyhint', 'next'); i.value = x[pf] || ''; i.placeholder = '–'; i.setAttribute('aria-label', x[nm] + ', ' + t('dz_f_list_price') + ' / ' + unitOf(x));
        i.addEventListener('focus', function () { i.select(); });
        i.addEventListener('change', function () { set(x, i.value, i); });
        i.addEventListener('keydown', function (ev) { if (ev.key !== 'Enter') return; ev.preventDefault(); var q = [].slice.call(box.querySelectorAll('.pucell input')), nx = q[q.indexOf(i) + 1]; if (nx) nx.focus(); else i.blur(); });
        c.appendChild(i);
      } else c.appendChild(A.el('b', null, x[pf] ? fnum(x[pf]) : '–'));
      c.appendChild(A.el('span', 'muted small', '/ ' + unitOf(x)));
      r.appendChild(c); return r;
    }
    function count(list) { return list.length + (list.some(function (x) { return !x[pf]; }) ? ' · ⚠ ' + list.filter(function (x) { return !x[pf]; }).length : ''); }
    var heading = [];
    function heads() { heading.forEach(function (h) { h.el.textContent = count(h.ids.map(function (i) { return byId(all(), i); }).filter(Boolean)); }); }
    function fold(title, list, store, key, force, cls, fill) {
      var w = A.el('div', cls), h = A.btn('', 'puhead', function () { store[key] = !(key in store ? store[key] : false) ; draw(key); }), n = A.el('span', 'muted small', count(list)), on = force || !!store[key];
      h.textContent = ''; h.setAttribute('data-ro', '1'); h.setAttribute('aria-expanded', on ? 'true' : 'false'); h.appendChild(A.el('span', 'puarrow', on ? '▾' : '▸')); h.appendChild(A.el('b', null, title)); h.appendChild(n); heading.push({ el: n, ids: list.map(function (x) { return x.id; }) });
      w.appendChild(h); if (on) fill(w); return w;
    }
    function draw() {
      var q = pu.q.toLowerCase().trim().split(/\s+/).filter(Boolean); box.textContent = ''; heading = [];
      var views = [['basic', 'dz_pu_basic'], ['mine', 'dz_pu_mine'], ['all', 'dz_pu_all']];
      seg.textContent = '';
      views.forEach(function (v) { var b = A.btn(t(v[1]) + ' (' + all().filter(function (x) { return inView(x, v[0]); }).length + ')', pu.view === v[0] ? 'active' : '', function () { pu.view = v[0]; draw(); }); b.setAttribute('data-ro', '1'); seg.appendChild(b); });
      var mb = A.btn('⚠ ' + t('dz_pu_miss'), pu.miss ? 'active' : '', function () { pu.miss = !pu.miss; draw(); }); mb.setAttribute('data-ro', '1'); mb.setAttribute('aria-pressed', pu.miss ? 'true' : 'false'); seg.appendChild(mb);
      /* a search looks in the whole list, whatever view is open */
      var look = L.finder(q.join(' ')), list = all().filter(function (x) {
        if (q.length) return look([x[nm], x.alias, x.local, x.brand, x.code, x.place].concat((x.offers || []).map(function (o) { return [o.brand, o.place].join(' '); })).join(' '));
        return inView(x, pu.view) && (!pu.miss || !x[pf]);
      });
      if (!all().length) { box.appendChild(A.el('p', 'empty', t('dz_lib_empty'))); if (edit) box.appendChild(A.btn(t('dz_starter'), 'primary block', function () { addStarter(A); })); return drawBar(); }
      if (!list.length) { box.appendChild(A.el('p', 'empty', t(pu.miss && !q.length ? 'dz_pu_allset' : 'dz_pu_nothing'))); return drawBar(); }
      function lines(w, items) {
        L.sizeFamilies(kind === 'materials' ? items : []).forEach(function (f) {
          if (!f.base) { w.appendChild(row(f.items[0])); return; }
          w.appendChild(fold(f.base, f.items, pu.fam, f.base, !!q.length || pu.miss, 'pufam', function (b) { f.items.forEach(function (x) { b.appendChild(row(x, L.sizeOf(x.desc).size)); }); }));
        });
        if (kind !== 'materials') items.forEach(function (x) { w.appendChild(row(x)); });
      }
      if (kind !== 'materials' || q.length) lines(box, list);
      else {
        var by = {}, order = []; list.forEach(function (x) { var g = x.group || t('dz_pu_other'); if (!by[g]) { by[g] = []; order.push(g); } by[g].push(x); });
        if (order.length && !Object.keys(pu.open).length) pu.open[order[0]] = true;
        order.forEach(function (g) { box.appendChild(fold(g, by[g], pu.open, g, pu.miss || order.length === 1, 'pugroup', function (w) { lines(w, by[g]); })); });
      }
      drawBar();
    }
    draw();
  }

  /* the price list as this project sees it: its place decides transport and the prices of local materials */
  function libOf(p, A) { return L.projectLib(A.lib(), p); }
  /* --- rate analysis: the list of BoQ items, and one analysis block per item --- */
  var rview = {};   // project id -> { tab: 'an' | 'lib', item: BoQ item id or 0 }
  function rv(p) { return rview[p.id] || (rview[p.id] = { tab: 'an', item: 0 }); }
  function anOf(p, itemId) { return p.design.analyses.filter(function (z) { return z.itemId === itemId; })[0] || null; }
  /* a contract made without a design document keeps its own analyses on the project (p.analyses, item ids of the contract BoQ).
     The Rates screens are given a stand-in whose "design" is that BoQ and list; once a certificate exists the rates are locked, as for an approved design BoQ. */
  /* blk = only the items of one supplementary contract that is not signed yet: its rates are open while those of the main contract are locked */
  function contractRates(p, blk) {
    if (!Array.isArray(p.analyses)) p.analyses = [];
    var d = { docs: { boq: { status: blk || L.ratesOpen(p) ? 'draft' : 'approved' } } };
    Object.defineProperty(d, 'boq', { get: function () { return blk ? p.boq.filter(function (i) { return i.blk === blk; }) : p.boq; }, set: function (x) { if (!blk) p.boq = x; }, enumerable: true });
    Object.defineProperty(d, 'analyses', { get: function () { return p.analyses; }, set: function (x) { p.analyses = x; }, enumerable: true });
    var q = Object.create(p); q.design = d; q.contractRates = true; q.real = p;
    return q;
  }
  function ratesOf(pid, blk) { var v = rv({ id: pid }); v.blk = blk; v.item = 0; v.tab = 'an'; }
  function contractRatesPage(body, p, A) {
    var v = rv(p), open = L.ratesOpen(p) ? [] : L.suppBlocks(p).filter(function (b) { return !b.lk && L.rowOpen(p, { blk: b.id }); });
    var b = open.filter(function (x) { return x.id === v.blk; })[0]; 
    if (open.length) {
      var seg = A.el('div', 'seg subseg suppseg');
      [null].concat(open).forEach(function (x) {
        var c = A.btn(x ? x.name : A.t('sp_main'), (x || null) === (b || null) ? 'active' : '', function () { v.blk = x ? x.id : ''; v.item = 0; A.renderAll(); }); c.setAttribute('data-ro', '1'); seg.appendChild(c);
      });
      body.appendChild(seg);
    }
    if (!b && p.design) { body.appendChild(A.el('div', 'lockline', A.t('pt_dz_rates'))); ratesStep(body, p, A, true); return; }   // a contract made from a design keeps its rates there
    ratesStep(body, contractRates(p, b && b.id), A);
  }
  function ratesStep(body, p, A, noBack) {
    var t = A.t, v = rv(p);
    if (v.item && p.design.boq.some(function (i) { return i.id === v.item; })) return analysisPage(body, p, A, v);
    v.item = 0;
    if (!p.contractRates && !noBack) back(body, p, A);
    var tabs = A.el('div', 'seg subseg');
    [['an', 'dz_an_tab'], ['tpl', 'dz_tpl_tab'], ['lib', 'dz_lib_title']].forEach(function (x) {
      var b = A.btn(t(x[1]), v.tab === x[0] ? 'active' : '', function () { v.tab = x[0]; A.renderAll(); }); b.setAttribute('data-ro', '1'); tabs.appendChild(b);
    });
    body.appendChild(tabs);
    if (v.tab === 'lib') return libPage(body, p, A);
    if (v.tab === 'all') return allRatesPage(body, p, A, v);
    if (v.tab === 'miss') return missingPage(body, p, A, v);
    if (v.tab === 'audit') return auditPage(body, p, A, v);
    if (v.tab === 'trans') return transPage(body, p, A, v);
    if (v.tab === 'tpl') return tplPage(body, p, A);
    var d = p.design, items = d.boq.filter(L.isItemRow);
    var pn = A.panel(t('dz_an_tab'));
    pn.appendChild(A.kv(t('dz_an_done'), d.analyses.filter(function (z) { return d.boq.some(function (i) { return i.id === z.itemId; }); }).length + ' / ' + items.length));
    pn.appendChild(A.el('p', 'muted small', t('dz_an_note')));
    if (p.contractRates) pn.appendChild(A.el('p', L.designLocked(p, 'boq') ? 'warn' : 'muted small', t(L.designLocked(p, 'boq') ? 'dz_contract_locked' : 'dz_contract_rates_note')));
    var br = null;
    if (A.canEdit(p)) {
      br = A.el('div', 'btnrow');
      br.appendChild(A.btn('📚 ' + t('dz_apply_lib'), 'keep', function () { applyFromLibrary(p, A); }));
      br.appendChild(A.btn('⚙ ' + t('dz_norm_btn'), '', function () { fromNorms(p, A); }));
      br.appendChild(A.btn('📥 ' + t('dz_import_an'), '', function () { importAnalyses(p, A); }));
    }
    var trw = transWarn(p, A); if (trw) pn.appendChild(A.el('div', 'warn', trw));
    var nm = L.missingPrices(d.boq, d.analyses, libOf(p, A)).length, br2 = A.el('div', 'btnrow');
    br2.appendChild(A.btn('💰 ' + t('dz_all_title'), 'keep', function () { v.tab = 'all'; A.renderAll(); window.scrollTo(0, 0); }));
    if (nm) br2.appendChild(A.btn('⚠ ' + t('dz_miss_title', { n: nm }), 'keep', function () { v.tab = 'miss'; A.renderAll(); window.scrollTo(0, 0); }));
    var btr = A.btn('🚚 ' + t('dz_tr_title'), 'keep', function () { v.tab = 'trans'; A.renderAll(); window.scrollTo(0, 0); }); btr.setAttribute('data-ro', '1'); br2.appendChild(btr);
    br2.appendChild(A.btn('📋 ' + t('dz_audit_title'), '', function () { v.tab = 'audit'; A.renderAll(); window.scrollTo(0, 0); }));
    if (d.analyses.length) { var bpr = A.btn('🖨 ' + t('pa_print'), '', function () { printAnalyses(p, A); }); bpr.setAttribute('data-ro', '1'); br2.appendChild(bpr); }
    if (p.contractRates && d.analyses.length) { var bx = A.btn('📊 ' + t('dz_export_an'), '', function () { A.exportAnalyses(p); }); bx.setAttribute('data-ro', '1'); br2.appendChild(bx); }
    br2.firstChild.setAttribute('data-ro', '1'); if (br2.children[1]) br2.children[1].setAttribute('data-ro', '1'); br2.lastChild.setAttribute('data-ro', '1');
    if (br) { [].slice.call(br2.children).forEach(function (x) { br.appendChild(x); }); br2 = br; }   // one row: the buttons that go together share one ⋯ More menu
    A.fold(br2); pn.appendChild(br2);
    body.appendChild(pn);
    if (!d.boq.length) { body.appendChild(A.el('p', 'empty', t('dz_need_boq'))); return; }
    var list = A.panel(null);
    d.boq.forEach(function (it) {
      var r = A.el('div', 'boqrow');
      r.appendChild(A.el('div', 'title', (it.no ? it.no + '  ' : '') + it.desc));
      if (L.isItemRow(it)) {
        var an = anOf(p, it.id), line;
        if (!an) line = t('dz_an_none');
        else { var c = L.analysisCalc(an); line = A.money(c.total) + ' / ' + it.unit + (c.ok ? '' : '  ⚠ ' + t('dz_an_incomplete')) + (an.applied != null && Math.abs(an.applied - it.rate) < 0.005 ? '  ✔ ' + t('dz_an_applied') : ''); }
        r.appendChild(A.el('div', 'detail', line));
        r.tabIndex = 0; r.setAttribute('role', 'button'); r.setAttribute('data-ro', '1');
        r.addEventListener('click', function () {
          if (!anOf(p, it.id)) {
            if (!A.canEdit(p)) { A.toast(t('dz_an_none')); return; }
            newAnalysis(p, A, it);
          }
          v.item = it.id; A.renderAll(); window.scrollTo(0, 0);
        });
      } else r.classList.add('boqhead');
      list.appendChild(r);
    });
    body.appendChild(list);
  }
  /* every BoQ item beside its analysed rate: check them all, then use them all as the BoQ rates */
  /* read-only: what the rate analysis holds on this device (changes nothing) */
  function auditPage(body, p, A, v) {
    var t = A.t, bk = A.btn('← ' + t('dz_an_tab'), 'backlink', function () { v.tab = 'an'; A.renderAll(); }); bk.setAttribute('data-ro', '1'); body.appendChild(bk);
    var o = L.auditRates(A.projects(), A.lib(), L.todayStr(), window.CBSched && window.CBSched.analysisFor);
    var pn = A.panel(t('dz_audit_title'));
    pn.appendChild(A.el('p', 'muted small', t('dz_audit_note')));
    [['dz_au_projects', o.projects], ['dz_au_items', o.items], ['dz_au_noan', o.noAnalysis], ['dz_au_an', o.analyses], ['dz_au_complete', o.complete], ['dz_au_incomplete', o.incomplete],
     ['dz_au_lines', o.lines], ['dz_au_tied', o.tied], ['dz_au_loose', o.loose], ['dz_au_pinned', o.pinned], ['dz_au_hist', o.withHist], ['dz_au_stale', o.stalePrices], ['dz_au_undated', o.undated], ['dz_au_contract', o.contractNoMatch]
    ].forEach(function (r) { pn.appendChild(A.kv(t(r[0]), String(r[1]))); });
    body.appendChild(pn);
  }
  /* print or save as PDF: the unit rate analysis sheets (all, or one item) */
  function printAnalyses(p, A, onlyId) {
    var t = A.t, d = p.design, items = [];
    d.boq.forEach(function (it) {
      if (!L.isItemRow(it) || (onlyId != null && it.id !== onlyId)) return;
      var an = d.analyses.filter(function (z) { return z.itemId === it.id; })[0];
      if (an) items.push({ no: it.no, desc: it.desc, unit: it.unit, rate: it.rate, an: an, calc: L.analysisCalc(an) });
    });
    if (!items.length) { A.toast(t('pa_none')); return; }
    var ttl = t('pa_title') + ' – ' + (p.real || p).name;
    A.print(ttl, window.CBPrint.analysisHtml({ title: ttl, lang: A.lang(), sub: d.info && d.info.projectNo || '', meta: [[t('project'), (p.real || p).name], [t('client'), (p.real || p).client], [t('location'), (p.real || p).location]].filter(function (x) { return x[1]; }), money: A.money, sign: true, items: items,
      labels: { unit: t('unit'), output: t('pa_output'), rate: t('rate'), mat: t('pa_mat'), lab: t('pa_lab'), eqp: t('pa_eqp'), qty: t('qty'), price: t('pa_price'), amount: t('dz_amount'), no: t('pa_no'), wage: t('pa_wage'), rental: t('pa_rental'), daily: t('pa_daily'),
        sub_a: t('pa_sub_a'), sub_b: t('pa_sub_b'), sub_c: t('pa_sub_c'), direct: t('pa_direct'), oh: t('pa_oh'), pf: t('pa_pf'), total: t('pa_total') } }));
  }

  function allRatesPage(body, p, A, v) {
    var t = A.t, d = p.design, edit = A.canEdit(p), locked = L.designLocked(p, 'boq'), o = L.ratesOverview(d.boq, d.analyses);
    var bk = A.btn('← ' + t('dz_an_tab'), 'backlink', function () { v.tab = 'an'; A.renderAll(); }); bk.setAttribute('data-ro', '1'); body.appendChild(bk);
    var pn = A.panel(t('dz_all_title'));
    pn.appendChild(A.el('p', 'muted small', t('dz_all_note')));
    pn.appendChild(A.kv(t('dz_an_done'), o.withAn + ' / ' + o.items));
    pn.appendChild(A.kv(t('dz_all_complete'), String(o.complete)));
    if (o.incomplete) pn.appendChild(A.el('div', 'warn', t('dz_all_incomplete', { n: o.incomplete })));
    var si = L.staleInAnalyses(d.analyses, libOf(p, A), L.todayStr());
    if (si.lines) pn.appendChild(A.el('div', 'warn', t('dz_stale_in_an', { n: si.lines, m: si.items, k: A.lib().staleMonths })));
    pn.appendChild(A.kv(t('dz_all_before'), A.money(o.before)));
    pn.appendChild(A.kv(t('dz_all_after'), A.money(o.after), 'pos', true));
    var ch = o.rows.filter(function (r) { return r.ok && r.changed; });
    if (locked) pn.appendChild(A.el('div', 'warn', t('dz_locked')));
    if (edit) {
      var br = A.el('div', 'btnrow');
      br.appendChild(A.btn(t('dz_all_refresh'), '', function () {
        var pv = L.pushPreview([{ boq: d.boq, analyses: d.analyses }], function (copy) { return { lines: L.refreshAnalyses(copy, libOf(p, A)) }; });
        if (!pv.lines) { A.toast(t('dz_an_refreshed', { n: 0 })); return; }
        var sample = pv.rows.slice(0, 5).map(function (r) { return (r.no ? r.no + ' ' : '') + A.money(r.before) + ' → ' + A.money(r.after); }).join('\n');
        if (!window.confirm(t('dz_push_preview', { n: pv.lines, m: pv.items }) + '\n\n' + sample + (pv.rows.length > 5 ? '\n…' : ''))) return;
        var n = L.refreshAnalyses(d.analyses, libOf(p, A)); A.save(); A.renderAll(); A.toast(t('dz_an_refreshed', { n: n }));
      }));
      if (!locked && ch.length) br.appendChild(A.btn(t('dz_all_use', { n: ch.length }), 'primary', function () {
        if (!window.confirm(t('dz_all_confirm', { n: ch.length, a: A.money(o.before), b: A.money(o.after) }))) return;
        A.checkpoint(p, t('rp_use_all'));
        ch.forEach(function (r) { r.item.rate = r.newRate; r.an.applied = r.newRate; });
        A.save(); A.renderAll(); A.toast(t('dz_all_done', { n: ch.length }));
      }));
      pn.appendChild(br);
    }
    body.appendChild(pn);
    var list = A.panel(null);
    if (!o.rows.length) list.appendChild(A.el('p', 'empty', t('dz_an_none')));
    o.rows.forEach(function (r) {
      var row = A.el('div', 'boqrow');
      row.appendChild(A.el('div', 'title', (r.item.no ? r.item.no + '  ' : '') + r.item.desc));
      var pc = r.oldRate > 0 ? ' (' + (r.newRate >= r.oldRate ? '+' : '') + (Math.round((r.newRate / r.oldRate - 1) * 1000) / 10) + '%)' : '';
      row.appendChild(A.el('div', 'detail', (r.oldRate ? A.money(r.oldRate) : '–') + '  →  ' + A.money(r.newRate) + ' / ' + r.item.unit + (r.changed && r.oldRate ? pc : '') + (r.ok ? '' : '  ⚠ ' + t('dz_an_incomplete')) + (L.unitClashes(r.an, A.lib()).length ? '  ⚠ ' + t('dz_unit_clash_short') : '')));
      row.tabIndex = 0; row.setAttribute('role', 'button'); row.setAttribute('data-ro', '1');
      row.addEventListener('click', function () { v.item = r.item.id; v.tab = 'an'; A.renderAll(); window.scrollTo(0, 0); });
      list.appendChild(row);
    });
    body.appendChild(list);
  }
  /* the prices still empty in the analyses, biggest gaps first; tap one to enter the price */
  function missingPage(body, p, A, v) {
    var t = A.t, d = p.design, lib = libOf(p, A), edit = A.canEdit(p), ms = L.missingPrices(d.boq, d.analyses, lib);
    var bk = A.btn('← ' + t('dz_an_tab'), 'backlink', function () { v.tab = 'an'; A.renderAll(); }); bk.setAttribute('data-ro', '1'); body.appendChild(bk);
    var pn = A.panel(t('dz_miss_title', { n: ms.length }));
    pn.appendChild(A.el('p', 'muted small', t('dz_miss_note')));
    var bulk = edit ? L.bulkLinks(ms, lib, 0.8) : [];
    if (bulk.length) pn.appendChild(A.btn(t('dz_miss_bulk', { n: bulk.length }), 'keep', function () {
      var sample = bulk.slice(0, 6).map(function (b) { return b.name + '  →  ' + (b.kind === 'materials' ? b.entry.desc : b.kind === 'labour' ? b.entry.trade : b.entry.name); }).join('\n');
      if (!window.confirm(t('dz_miss_bulk_ask', { n: bulk.length }) + '\n\n' + sample + (bulk.length > 6 ? '\n…' : ''))) return;
      A.checkpoint(p, t('dz_miss_bulk', { n: bulk.length }));
      var n = 0; bulk.forEach(function (b) { n += L.linkLines(d.analyses, b.kind, b.name, b.entry, lib); });
      A.save(); A.renderAll(); A.toast(t('dz_miss_linked', { n: n }));
    }));
    body.appendChild(pn);
    var list = A.panel(null);
    if (!ms.length) list.appendChild(A.el('p', 'empty', t('dz_miss_none')));
    ms.forEach(function (m) {
      var row = A.el('div', 'boqrow');
      row.appendChild(A.el('div', 'title', '⚠ ' + m.name));
      row.appendChild(A.el('div', 'detail', t('dz_lib_' + m.kind) + ' · ' + t('dz_miss_used', { n: m.count }) + (m.entry ? (m.entry.why === 'local' ? ' · ' + t('dz_tr_why_local', { p: p.trans.place }) : '') : ' · ' + t('dz_miss_notlib'))));
      if (edit) {
        row.tabIndex = 0; row.setAttribute('role', 'button');
        row.addEventListener('click', function () {
          var e = m.entry;
          if (!e) {
            e = m.kind === 'materials' ? L.sanitizeMat({ desc: m.name }) : m.kind === 'labour' ? L.sanitizeLab({ trade: m.name }) : L.sanitizeEqp({ name: m.name });
            if (!e) return; A.lib()[m.kind].push(e);
          } else e = byId(A.lib()[m.kind], e.id) || e;   // the list's own entry, not the project's view of it
          if (m.entry && m.entry.why === 'local') { pricesSheet(A, e, p.trans.place); return; }
          editLib(A, m.kind, e);
        });
      }
      if (edit && !m.entry) {
        L.suggestLib(m.kind, m.name, lib, 3, m.unit).forEach(function (sg) {
          var nm = m.kind === 'materials' ? sg.entry.desc : m.kind === 'labour' ? sg.entry.trade : sg.entry.name, bad = sg.unitOk === false;
          var b = A.btn((bad ? '⚠ ' : '') + t('dz_miss_use') + ': ' + nm + (bad ? ' (' + (sg.entry.aUnit || sg.entry.pUnit) + ' ≠ ' + m.unit + ')' : ''), 'sm', function (ev) {
            ev.stopPropagation();
            if (bad && !window.confirm(t('dz_miss_unit_ask', { a: m.unit, b: sg.entry.aUnit || sg.entry.pUnit }))) return;
            var n = L.linkLines(d.analyses, m.kind, m.name, sg.entry, lib); A.save(); A.renderAll(); A.toast(t('dz_miss_linked', { n: n }));
          });
          row.appendChild(b);
        });
      }
      list.appendChild(row);
    });
    body.appendChild(list);
  }
  function libMatch(list, key, name) {
    name = String(name || '').toLowerCase().trim(); if (!name) return null;
    var hit = list.filter(function (x) { return String(x[key]).toLowerCase() === name; })[0];
    return hit || list.filter(function (x) { var k = String(x[key]).toLowerCase(); return k.indexOf(name) >= 0 || name.indexOf(k) >= 0; })[0] || null;
  }
  function newAnalysis(p, A, it, head) {
    var lib = A.lib(), norm = null;
    try { norm = window.CBSched.normOf(it, head || ''); } catch (e) { norm = null; }
    var an = { id: L.newId(), itemId: it.id, output: norm && norm.out ? norm.out : 0, overhead: lib.overhead, profit: lib.profit, mats: [], labs: [], eqps: [], note: norm && norm.label ? 'Norm: ' + norm.label : '', applied: null };
    if (norm) {
      Object.keys(norm.crew).forEach(function (k) { var m = libMatch(lib.labour, 'trade', k); an.labs.push({ id: L.newId(), trade: k, no: norm.crew[k], uf: 1, wage: m && m.wage ? m.wage : 0, ref: m ? m.id : 0 }); });
      Object.keys(norm.eq).forEach(function (k) { var m = libMatch(lib.equipment, 'name', k); an.eqps.push({ id: L.newId(), name: k, no: norm.eq[k], uf: 1, rental: m && m.rental ? m.rental : 0, ref: m ? m.id : 0 }); });
    }
    p.design.analyses.push(L.sanitizeAnalysis(an)); A.save();
  }

  /* --- analysis templates: kept on the device, copied into any project --- */
  function addTemplates(A, list) {
    var lib = A.tpls(), today = L.todayStr(), saved = [];
    list.forEach(function (x) {
      if (!x) return;
      var at = -1;
      lib.forEach(function (y, i) { if (at < 0 && y.name.toLowerCase() === x.name.toLowerCase() && L.normUnit(y.unit) === L.normUnit(x.unit)) at = i; });
      L.stampTemplate(x, at >= 0 ? lib[at] : null, today, at >= 0 ? '' : L.nextTemplateCode(lib));
      if (at >= 0) lib[at] = x; else lib.push(x);
      saved.push(x);
    });
    A.save();
    return saved;
  }
  /* the library item (saved or built-in) an analysis is linked to */
  function apuOf(A, an) {
    if (!an.apu) return null;
    var hit = A.tpls().filter(function (x) { return String(x.id) === String(an.apu); })[0];
    if (hit) return hit;
    return L.builtinByKey(builtinLib(), an.apu);
  }
  function linkApu(p, A, an, it) {
    var t = A.t, all = A.tpls().concat(builtinLib()), sc = [];
    all.forEach(function (x) {
      if (L.normUnit(x.unit) !== L.normUnit(it.unit)) return;
      var s2 = Math.max.apply(null, L.tplNames(x).map(function (n) { return L.descSimilarity(it.desc, n); })); if (s2 > 0.3) sc.push({ x: x, s: s2 });
    });
    sc.sort(function (a, b) { return b.s - a.s; });
    if (!sc.length) { A.toast(t('dz_link_none')); return; }
    A.actionSheet(t('dz_link_pick'), sc.slice(0, 6).map(function (m) {
      return { label: (m.x.code ? m.x.code + ' · ' : '') + L.tplTitle(m.x).slice(0, 90) + ' · ' + Math.round(m.s * 100) + '%' + (m.x.builtin ? ' · ' + t('dz_builtin') : ''),
        run: function () { an.apu = m.x.builtin ? m.x.key : m.x.id; an.apuRev = m.x.rev || 1; A.save(); A.renderAll(); } };
    }));
  }
  var tq = { q: '', cat: '', lev: '', open: {} };
  function tplPage(body, p, A) {
    var t = A.t, tp = A.tpls(), lib = libOf(p, A), edit = p ? A.canEdit(p) : true;
    var use = L.apuUsage(A.projects(), tp);
    var pn = A.panel(t(p ? 'dz_tpl_tab' : 'dz_libs_an'));
    pn.appendChild(A.el('p', 'muted small', t('dz_tpl_note')));
    pn.appendChild(A.kv(t('dz_tpl_count'), String(tp.length)));
    pn.appendChild(A.kv(t('dz_builtin_count'), String(builtinLib().filter(function (x) { return !x.second; }).length)));
    pn.appendChild(A.el('p', 'muted small', t('dz_builtin_note')));
    var nBehind = 0; Object.keys(use).forEach(function (k) { use[k].forEach(function (u) { if (u.behind) nBehind++; }); });
    if (nBehind) pn.appendChild(A.el('div', 'warn', t('dz_behind_total', { n: nBehind })));
    if (edit) { var r = A.el('div', 'btnrow'); r.appendChild(A.btn('📥 ' + t('dz_import_an'), 'primary', function () { importAnalyses(p, A); })); pn.appendChild(r); }
    body.appendChild(pn);
    /* search and category */
    var fp = A.panel(null), q = A.el('input', 'search'); q.type = 'search'; q.placeholder = t('dz_tpl_search'); q.value = tq.q; q.setAttribute('data-ro', '1');
    fp.appendChild(q);
    /* the categories of your own analyses and of the built-in library (A. Excavation & Earth Work, B. Roofing ...) */
    var bl = builtinLib(), cats = []; tp.concat(bl).forEach(function (x) { if (x.cat && cats.indexOf(x.cat) < 0) cats.push(x.cat); }); cats.sort(L.catOrder);
    var cs = null;
    if (cats.length) {
      cs = A.el('select'); cs.setAttribute('data-ro', '1');
      [''].concat(cats).forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c || t('dz_all_cats'); if (c === tq.cat) o.selected = true; cs.appendChild(o); });
      fp.appendChild(cs);
    }
    var ls = A.el('select'); ls.setAttribute('data-ro', '1'); ls.setAttribute('aria-label', t('dz_lev_all'));
    ['', '1', '2', '3'].forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = t(v ? 'dz_lev_' + v : 'dz_lev_all'); if (v === tq.lev) o.selected = true; ls.appendChild(o); });
    fp.appendChild(ls); ls.addEventListener('change', function () { tq.lev = ls.value; redraw(); });
    body.appendChild(fp);
    var box = A.el('div'); body.appendChild(box);
    function redraw() {
      box.textContent = '';
      var qs = tq.q.trim().toLowerCase();
      var find = L.finder(qs); function hit(x) { return find(L.tplSearch(x)); }
      var mine = tp.filter(function (x) { return (!tq.cat || x.cat === tq.cat) && hit(x); }).sort(function (a, b) { return L.tplTitle(a).localeCompare(L.tplTitle(b)); });
      /* built-in analyses in the order of a BoQ: a category opens when it is tapped; other sizes and special works are folded, and a search or a choice shows them */
      var lev = tq.lev, found = bl.filter(function (x) { return (!lev || String(x.level) === lev) && (!tq.cat || x.cat === tq.cat) && hit(x); }), built = qs ? found.slice(0, 80) : found;
      if (!mine.length && !built.length) { box.appendChild(A.el('p', 'empty', t('dz_tpl_nohit'))); return; }
      var list = A.panel(null);
      mine.forEach(function (x) { list.appendChild(tplRow(p, A, x, lib, use[String(x.id)] || [], edit)); });
      function add(to, x) { to.appendChild(tplRow(p, A, x, lib, [x.key].concat(x.oldKeys || []).reduce(function (a, k) { return a.concat(use[k] || []); }, []), false)); }
      function more(to, xs, label) {
        if (!xs.length) return;
        if (qs || lev) { xs.forEach(function (x) { add(to, x); }); return; }
        var w = A.el('div'), bt = A.btn('+ ' + t(label, { n: xs.length }), 'tplmore', function () { w.textContent = ''; xs.forEach(function (x) { add(w, x); }); }); bt.setAttribute('data-ro', '1');
        w.appendChild(bt); to.appendChild(w);
      }
      function fill(to, g) {
        g.heads.forEach(function (h) {
          to.appendChild(A.el('div', 'levhead', h.name));
          h.rows.forEach(function (r) { add(to, r.t); more(to, r.sizes, 'dz_more_sizes'); });
          more(to, h.special, 'dz_more_special');
        });
      }
      if (built.length) {
        list.appendChild(A.el('h3', null, t('dz_builtin')));
        L.builtinGroups(built).forEach(function (g) {
          var w = A.el('div', 'tplcat'), in_ = A.el('div'), on = !!qs || !!tq.cat || !!tq.open[g.cat], h = A.btn('', 'puhead', function () { on = !on; tq.open[g.cat] = on; show(); }), ar = A.el('span', 'puarrow');
          function show() { ar.textContent = on ? '▾' : '▸'; h.setAttribute('aria-expanded', on ? 'true' : 'false'); in_.textContent = ''; if (on) fill(in_, g); }
          h.textContent = ''; h.setAttribute('data-ro', '1'); h.appendChild(ar); h.appendChild(A.el('b', null, g.cat)); h.appendChild(A.el('span', 'muted small', String(g.n)));
          w.appendChild(h); w.appendChild(in_); show(); list.appendChild(w);
        });
        if (found.length > built.length) list.appendChild(A.el('p', 'muted small', t('dz_lev_more', { n: found.length - built.length })));
      }
      box.appendChild(list);
    }
    var tmr = 0;
    q.addEventListener('input', function () { tq.q = q.value; clearTimeout(tmr); tmr = setTimeout(redraw, 150); });
    if (cs) cs.addEventListener('change', function () { tq.cat = cs.value; redraw(); });
    redraw();
  }
  function tplRow(p, A, x, lib, uses, edit) {
    var t = A.t, c = L.analysisCalc(L.analysisFromTemplate(x, 1, lib)), r2 = A.el('div', 'boqrow'), behind = uses.filter(function (u) { return u.behind; }).length;
    r2.appendChild(A.el('div', 'title', (x.code ? x.code + '  ' : '') + (L.tplTitle(x).length > 140 ? L.tplTitle(x).slice(0, 140) + '…' : L.tplTitle(x))));
    r2.appendChild(A.el('div', 'detail', x.unit + (x.output > 0 ? ' · ' + fnum(x.output) + ' ' + x.unit + ' / ' + t('dz_an_day') : '') + ' · ' + t('dz_an_unit_cost') + ' ' + A.money(c.total) + (c.ok ? '' : '  ⚠ ' + t('dz_an_incomplete')) + (x.builtin ? '' : ' · ' + t('dz_rev') + ' ' + (x.rev || 1) + (x.updated ? ' · ' + A.fmtDate(x.updated) : '')) + (x.cat && !x.builtin ? ' · ' + x.cat : '') +
      (uses.length ? ' · ' + t('dz_used_in', { n: uses.length }) : '') + (behind ? ' · ⚠ ' + t('dz_behind', { n: behind }) : '')));
    r2.tabIndex = 0; r2.setAttribute('role', 'button');
    r2.addEventListener('click', function () {
      if (!uses.length && !edit) { tplOpen(A, x, lib); return; }
      var acts = [{ label: t('dz_tpl_open'), run: function () { tplOpen(A, x, lib); } }];
      if (uses.length) acts.push({ label: t('dz_where_used', { n: uses.length }), run: function () { usedPage(p, A, x, uses, lib); } });
      if (edit) {
        acts.push({ label: t('dz_tpl_edit'), run: function () {
          A.openForm({ title: t('dz_tpl_edit'), fields: [{ key: 'title', label: t('dz_f_short'), type: 'text', value: x.title || '', max: 60 }, { key: 'code', label: t('dz_f_code'), type: 'text', value: x.code || '', max: 20 }, { key: 'cat', label: t('dz_f_cat'), type: 'text', value: x.cat || '', max: 40 }],
            onSubmit: function (v) {
              x = byId(A.tpls(), x.id) || x;   // a sync may have brought a new copy of the list
              var dup = A.tpls().some(function (z) { return z !== x && v.code && z.code === v.code; });
              if (dup) return t('dz_code_used');
              if (String(v.title || '').trim()) x.title = v.title.trim(); else delete x.title;
              if (v.code) x.code = v.code.trim(); else delete x.code;
              if (v.cat) x.cat = v.cat.trim(); else delete x.cat;
              A.save(); A.renderAll(); return null;
            } });
        } });
        acts.push({ label: t('delete'), run: function () {
          if (!window.confirm(t('dz_tpl_delete'))) return;
          var all = A.tpls(), at = all.indexOf(byId(all, x.id)); if (at >= 0) all.splice(at, 1); A.save(); A.renderAll();   // by its id: a sync may have brought a new copy of the list
        } });
      }
      A.actionSheet(L.tplTitle(x).slice(0, 80), acts);
    });
    return r2;
  }
  /* one analysis of the library in full: the whole wording, then what is in it, with today's price of each line */
  function tplOpen(A, x, lib) {
    var t = A.t, an = L.analysisFromTemplate(x, 1, lib), c = L.analysisCalc(an), ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal tplpage');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    md.appendChild(A.el('h2', null, (x.code ? x.code + '  ' : '') + L.tplTitle(x)));
    if (x.title && x.title !== x.name) md.appendChild(A.el('p', null, x.name));
    md.appendChild(A.el('p', 'muted small', x.unit + (x.output > 0 ? ' · ' + t('dz_an_output') + ' ' + fnum(x.output) + ' ' + x.unit : '') + ' · ' + t('dz_an_unit_cost') + ' ' + A.money(c.total) + (c.ok ? '' : '  ⚠ ' + t('dz_an_incomplete'))));
    var box = A.el('div', 'importlist');
    function part(head, list, line) { if (!list.length) return; box.appendChild(A.el('h3', null, head)); list.forEach(function (m) { var l = line(m), r = A.el('div', 'improw col'); r.appendChild(A.el('div', 'title', l[0])); r.appendChild(A.el('div', 'detail', l[1])); box.appendChild(r); }); }
    function price(v) { return v > 0 ? fnum(Math.round(v * 100) / 100) : '⚠ ' + t('dz_price_missing'); }
    part(t('dz_lib_materials'), an.mats, function (m) { return [m.desc, fnum(m.qty) + ' ' + m.unit + ' × ' + price(m.price)]; });
    part(t('dz_lib_labour'), an.labs, function (m) { return [m.trade, fnum(m.no) + ' × ' + fnum(m.uf) + ' × ' + price(m.wage) + ' / ' + t('dz_an_day')]; });
    part(t('dz_lib_equipment'), an.eqps, function (m) { return [m.name, fnum(m.no) + ' × ' + fnum(m.uf) + ' × ' + price(m.rental) + ' / ' + t('dz_an_day')]; });
    if (x.note) box.appendChild(A.el('p', 'muted small', x.note));
    md.appendChild(box); md.appendChild(A.btn(t('close'), 'block', close)); ov.appendChild(md); document.body.appendChild(ov);
  }
  /* the BoQ items that use a library analysis: which are behind its latest revision, and an update of the ones you tick, with the new rate shown first */
  function usedPage(p, A, x, uses, lib) {
    var t = A.t, ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal'), picks = [];
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); A.renderAll(); }
    md.appendChild(A.el('h2', null, (x.code ? x.code + '  ' : '') + L.tplTitle(x).slice(0, 100)));
    md.appendChild(A.el('p', 'muted small', t('dz_update_note', { r: x.rev || 1 })));
    var box = A.el('div', 'importlist'), canEdit = (p ? A.canEdit(p) : true) && !x.builtin;
    uses.forEach(function (u) {
      var row = A.el('div', 'improw col'), cb = document.createElement('input'), pv = u.behind && !u.locked ? L.analysisUpdated(JSON.parse(JSON.stringify(u.an)), x, lib) : null;
      if (!p && !A.canEdit(u.p)) pv = null;
      cb.type = 'checkbox'; cb.disabled = !pv || !canEdit; cb.checked = false;
      if (pv) picks.push({ cb: cb, u: u });
      var ttl = A.el('div', 'title'); ttl.appendChild(cb); ttl.appendChild(document.createTextNode(' ' + u.p.name + ' · ' + (u.item.no ? u.item.no + ' ' : '') + u.item.desc.slice(0, 100)));
      row.appendChild(ttl);
      row.appendChild(A.el('div', 'detail', t('dz_rev') + ' ' + (u.an.apuRev || 1) + ' → ' + (x.rev || 1) + (u.locked ? ' · 🔒 ' + t('dz_locked_short') : u.behind ? ' · ' + A.money(pv.before) + ' → ' + A.money(pv.after) : ' · ' + t('dz_up_to_date'))));
      box.appendChild(row);
    });
    md.appendChild(box);
    if (canEdit && picks.length) {
      md.appendChild(A.btn(t('dz_update_sel'), 'primary block', function () {
        var chosen = picks.filter(function (z) { return z.cb.checked; });
        if (!chosen.length) { A.toast(t('dz_pick_some')); return; }
        if (!window.confirm(t('dz_update_ask', { n: chosen.length }))) return;
        chosen.forEach(function (z) {
          var res = L.analysisUpdated(z.u.an, x, lib), list = z.u.p.design ? z.u.p.design.analyses : z.u.p.analyses;
          list[list.indexOf(z.u.an)] = res.an;
        });
        A.save(); A.toast(t('dz_updated', { n: chosen.length })); close();
      }));
      md.appendChild(A.btn(t('dz_tick_all'), 'block', function () { picks.forEach(function (z) { z.cb.checked = true; }); }));
    }
    md.appendChild(A.btn(t('close'), 'block', close));
    ov.appendChild(md); document.body.appendChild(ov);
  }
  /* the built-in analyses (no prices), made once */
  var builtinCache = null;
  function builtinLib() {
    if (!builtinCache) builtinCache = window.CBAnalysisLib ? L.builtinTemplates(window.CBAnalysisLib) : [];
    return builtinCache;
  }
  function itemsWithout(p) {
    var done = {}; p.design.analyses.forEach(function (z) { done[z.itemId] = 1; });
    return { items: p.design.boq.filter(L.isItemRow), done: done };
  }
  /* option: an analysis for every BoQ item that has none, from its productivity norm: the daily output, the crew and the equipment,
     priced from the price library. Materials are left empty for the engineer to add, so the rate is labour and equipment only until then. */
  function fromNorms(p, A) {
    var t = A.t, s = itemsWithout(p), par = L.boqParents(p.design.boq), lib = A.lib(), fit = [], noWage = 0;
    s.items.forEach(function (it) {
      if (s.done[it.id]) return;
      var n = null; try { n = window.CBSched.normOf(it, par[it.id] || ''); } catch (e) { n = null; }
      if (!n || !n.id || n.id === 'general' || !(n.out > 0) || !Object.keys(n.crew).length) return;
      if (L.normUnit(n.unit) !== L.normUnit(it.unit)) return;
      fit.push(it);
    });
    if (!fit.length) { A.toast(t('dz_norm_none')); return; }
    A.actionSheet(t('dz_norm_found', { n: fit.length }), [{ label: t('dz_norm_make', { n: fit.length }), run: function () {
      var before = p.design.analyses.length;
      fit.forEach(function (it) { newAnalysis(p, A, it, par[it.id] || ''); });
      p.design.analyses.slice(before).forEach(function (an) { an.labs.forEach(function (m) { if (!(m.wage > 0)) noWage++; }); an.eqps.forEach(function (m) { if (!(m.rental > 0)) noWage++; }); });
      A.save(); A.renderAll();
      A.toast(t('dz_norm_done', { n: fit.length, w: noWage }));
    } }]);
  }
  function applyFromLibrary(p, A) {
    var t = A.t, tp = A.tpls(), lib = libOf(p, A), s = itemsWithout(p), bi = builtinLib();
    if (!tp.length && !bi.length) { A.toast(t('dz_tpl_none')); return; }
    var ms = L.matchTemplates(s.items, tp, s.done, p.design.boq, bi);
    if (!ms.length) { A.toast(t('dz_apply_none')); return; }
    var left = s.items.filter(function (i) { return !s.done[i.id] && !ms.some(function (m) { return m.item === i; }); }).length;
    var cpDone = false;
    function put(m) { if (!cpDone) { cpDone = true; A.checkpoint(p, t('rp_apply_lib')); } p.design.analyses.push(L.analysisFromTemplate(m.tpl, m.item.id, lib, m.area)); }
    var conf = ms.filter(function (m) { return m.confident; }), rev = ms.filter(function (m) { return !m.confident; });
    var ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); A.save(); A.renderAll(); }
    md.appendChild(A.el('h2', null, t('dz_apply_lib')));
    if (left) md.appendChild(A.el('p', 'muted small', t('dz_apply_left', { n: left })));
    if (conf.length) {
      md.appendChild(A.el('p', 'muted small', t('dz_apply_conf_note', { n: conf.length })));
      var cb = A.btn(t('dz_apply_conf', { n: conf.length }), 'primary block', function () { conf.forEach(put); conf = []; cb.hidden = true; A.toast(t('dz_apply_done', { n: ms.length - rev.length })); redraw(); });
      md.appendChild(cb);
    }
    var box = A.el('div', 'importlist');
    function redraw() {
      box.textContent = '';
      if (rev.length) box.appendChild(A.el('h3', null, t('dz_apply_review', { n: rev.length })));
      rev.slice().forEach(function (m) {
        var r = A.el('div', 'improw col');
        r.appendChild(A.el('div', 'title', (m.item.no ? m.item.no + '  ' : '') + m.item.desc.slice(0, 160)));
        if (m.tpl.title) r.appendChild(A.el('div', 'title', '→ ' + m.tpl.title));
        r.appendChild(A.el('div', 'detail', (m.tpl.title ? '' : '→ ') + m.tpl.name.slice(0, 160) + ' · ' + t('dz_match_pct', { p: Math.round(m.score * 100) }) + (m.builtin ? ' · ' + t('dz_builtin') : '') + (m.tpl.check ? ' · ⚠ ' + t('dz_builtin_check') : '') + (m.tpl.note ? ' — ' + m.tpl.note : '')));
        var row = A.el('div', 'btnrow');
        row.appendChild(A.btn(t('dz_use_it'), 'primary', function () { put(m); rev.splice(rev.indexOf(m), 1); redraw(); }));
        row.appendChild(A.btn(t('dz_skip'), '', function () { rev.splice(rev.indexOf(m), 1); redraw(); }));
        r.appendChild(row); box.appendChild(r);
      });
    }
    redraw();
    md.appendChild(box);
    md.appendChild(A.btn(t('close'), 'block', close));
    ov.appendChild(md); document.body.appendChild(ov);
  }
  /* read analysis blocks from a workbook in the rate-analysis layout */
  function importAnalyses(p, A) {
    var t = A.t, inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.xlsx';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onerror = function () { A.toast(t('restore_fail')); };
      rd.onload = function () {
        window.CBXlsxRead.read(rd.result).then(function (all) {
          var blocks = L.analysisBlocks(all);
          if (!blocks.length) { A.toast(t('dz_no_blocks')); return; }
          var ms = L.matchBlocks(blocks, p ? p.design.boq : []), s = p ? itemsWithout(p) : { done: {} }, lib = libOf(p, A);
          var fit = ms.filter(function (m) { return m.item && !s.done[m.item.id]; }), n = blocks.length, a = fit.length;
          function tplOf(m) {
            var b = m.block, nm = m.item ? m.item.desc : b.desc.replace(/^\d+\.\s*[A-Z][A-Z &,\/\-]*?\s-\s/, '');
            if (b.layout === 'store' && b.boqDesc) nm = (b.parent && (/^[a-z]\s*[.)]/i.test(b.boqDesc) || b.boqDesc.length < 40) ? b.parent + ' - ' : '') + b.boqDesc;
            return L.sanitizeTemplate({ name: nm, unit: b.unit || (m.item && m.item.unit) || '', output: b.output, note: b.note, profit: b.profit, mats: b.mats, labs: b.labs, eqps: b.eqps });
          }
          function toProject() { A.checkpoint(p, t('rp_import_an')); fit.forEach(function (m) { var tp = tplOf(m); if (tp) p.design.analyses.push(L.analysisFromTemplate(tp, m.item.id, lib, m.area)); }); }
          function toLibrary() { addTemplates(A, ms.map(tplOf)); }
          function done(inProj, inLib) {
            A.save(); A.renderAll();
            A.toast(t('dz_imp_result', { a: inProj ? a : 0, s: ms.filter(function (m) { return m.item && s.done[m.item.id]; }).length, n: inLib ? n : 0 }) + (blocks.unread ? ' ' + t('dz_unread', { n: blocks.unread }) : ''));
          }
          var acts = [];
          if (a) acts.push({ label: t('dz_imp_both', { a: a, n: n }), run: function () { toProject(); toLibrary(); done(true, true); } });
          acts.push({ label: t('dz_imp_lib', { n: n }), run: function () { toLibrary(); done(false, true); } });
          if (a) acts.push({ label: t('dz_imp_proj', { a: a }), run: function () { toProject(); done(true, false); } });
          A.actionSheet(t('dz_an_import_found', { n: n }) + ' · ' + t('dz_an_matched', { m: ms.filter(function (m) { return m.item; }).length }), acts);
        }).catch(function () { A.toast(t('restore_fail')); });
      };
      rd.readAsArrayBuffer(f);
    });
    inp.click();
  }


  function analysisPage(body, p, A, v) {
    var t = A.t, d = p.design, it = d.boq.filter(function (i) { return i.id === v.item; })[0], an = anOf(p, it.id), lib = libOf(p, A);
    var edit = A.canEdit(p), c = L.analysisCalc(an), lockedBoq = L.designLocked(p, 'boq');
    var bk = A.btn('← ' + t('dz_an_tab'), 'backlink', function () { v.item = 0; A.renderAll(); }); bk.setAttribute('data-ro', '1'); body.appendChild(bk);
    var hd = A.panel((it.no ? it.no + '  ' : '') + it.desc);
    hd.appendChild(A.kv(t('unit'), it.unit)); hd.appendChild(A.kv(t('dz_an_boq_qty'), String(it.qty)));
    hd.appendChild(A.kv(t('dz_an_output'), an.output ? Math.round(an.output * 100) / 100 + ' ' + it.unit + ' / ' + t('dz_an_day') : '⚠ –'));
    if (an.note) hd.appendChild(A.el('p', 'muted small', an.note));
    var bp1 = A.btn('🖨 ' + t('pa_print_one'), '', function () { printAnalyses(p, A, it.id); }); bp1.setAttribute('data-ro', '1'); hd.appendChild(bp1);
    if (edit) {
      var r0 = A.el('div', 'btnrow');
      r0.appendChild(A.btn(t('edit'), '', function () {
        A.openForm({ title: t('dz_an_output'), fields: [{ key: 'output', label: t('dz_an_output') + ' (' + it.unit + ' / ' + t('dz_an_day') + ')', type: 'number', min: 0, value: an.output || '' },
          { key: 'overhead', label: t('dz_lib_overhead') + ' (%)', type: 'number', min: 0, max: 100, value: Math.round(an.overhead * 10000) / 100 },
          { key: 'profit', label: t('dz_lib_profit') + ' (%)', type: 'number', min: 0, max: 100, value: Math.round(an.profit * 10000) / 100 }, { key: 'note', label: t('dz_remarks'), type: 'text', value: an.note, max: 300 }],
          onSubmit: function (x) { an.output = x.output; an.overhead = Math.min(1, Math.max(0, x.overhead / 100)); an.profit = Math.min(1, Math.max(0, x.profit / 100)); an.note = x.note; A.save(); A.renderAll(); return null; } });
      }));
      hd.appendChild(r0);
    }
    body.appendChild(hd);
    var clash = {}; L.unitClashes(an, lib).forEach(function (x) { clash[x.line.id] = x.entry; });
    function section(title, kind, rows, add) {
      var pn = A.panel(title);
      if (!rows.length) pn.appendChild(A.el('p', 'muted small', t('dz_lib_empty')));
      rows.forEach(function (x) {
        var r = A.el('div', 'boqrow'), ttl, det;
        if (kind === 'mats') { ttl = x.desc; det = fnum(x.qty) + ' ' + x.unit + ' × ' + (x.price ? fnum(x.price) : '⚠ ' + t('dz_price_missing')) + ' = ' + A.money(x.qty * x.price) + (x.note ? ' · ' + x.note : ''); }
        else if (kind === 'labs') { ttl = x.trade; det = x.no + ' × ' + x.uf + ' × ' + (x.wage ? fnum(x.wage) : '⚠ ' + t('dz_price_missing')) + ' = ' + A.money(x.no * x.uf * x.wage) + ' / ' + t('dz_an_day'); }
        else { ttl = x.name; det = x.no + ' × ' + x.uf + ' × ' + (x.rental ? fnum(x.rental) : '⚠ ' + t('dz_price_missing')) + ' = ' + A.money(x.no * x.uf * x.rental) + ' / ' + t('dz_an_day'); }
        r.appendChild(A.el('div', 'title', (x.pin ? '📌 ' : '') + ttl)); r.appendChild(A.el('div', 'detail', det));
        if (kind === 'mats' && clash[x.id]) r.appendChild(A.el('div', 'warn', t('dz_unit_clash', { a: x.unit, b: L.entryUnit(clash[x.id]) })));
        if (edit) { r.tabIndex = 0; r.setAttribute('role', 'button'); r.addEventListener('click', function () { editLine(p, A, an, kind, x); }); }
        pn.appendChild(r);
      });
      if (edit) { var row = A.el('div', 'btnrow'); add.forEach(function (a) { row.appendChild(A.btn(a[0], '', a[1])); }); pn.appendChild(row); }
      body.appendChild(pn);
    }
    section('a) ' + t('dz_lib_materials') + ' — ' + A.money(c.a), 'mats', an.mats, [['＋ ' + t('dz_add_mat'), function () { addMat(p, A, an); }]]);
    section('b) ' + t('dz_lib_labour') + ' — ' + A.money(c.b), 'labs', an.labs, [['＋ ' + t('dz_add_lab'), function () { addLab(p, A, an); }]]);
    section('c) ' + t('dz_lib_equipment') + ' — ' + A.money(c.c), 'eqps', an.eqps, [['＋ ' + t('dz_add_eqp'), function () { addEqp(p, A, an); }]]);
    var tp = A.panel(t('dz_an_total_title'));
    tp.appendChild(A.kv(t('dz_an_direct'), A.money(c.direct)));
    tp.appendChild(A.kv(t('dz_lib_overhead') + ' (' + Math.round(an.overhead * 10000) / 100 + '%)', A.money(c.oh)));
    tp.appendChild(A.kv(t('dz_lib_profit') + ' (' + Math.round(an.profit * 10000) / 100 + '%)', A.money(c.pf)));
    tp.appendChild(A.kv(t('dz_an_unit_cost') + ' (' + it.unit + ')', A.money(c.total), 'pos', true));
    tp.appendChild(A.el('div', c.ok ? 'muted small' : 'warn', c.ok ? t('dz_an_ok') : t('dz_an_check', { n: c.missing })));
    var ap = apuOf(A, an);
    if (an.apu) {
      var lk = A.panel(t('dz_apu_link'));
      if (ap) {
        lk.appendChild(A.kv(L.tplTitle(ap).slice(0, 80), (ap.code ? ap.code + ' · ' : '') + t('dz_rev') + ' ' + (an.apuRev || 1)));
        if (!ap.builtin && (ap.rev || 1) > (an.apuRev || 1)) lk.appendChild(A.el('div', 'warn', t('dz_apu_newer', { r: ap.rev })));
      } else lk.appendChild(A.el('p', 'muted small', t('dz_apu_gone')));
      if (edit) lk.appendChild(A.btn(t('dz_unlink'), '', function () { delete an.apu; delete an.apuRev; A.save(); A.renderAll(); }));
      body.appendChild(lk);
    }
    if (an.hist && an.hist.length) {
      var hp = A.panel(t('dz_an_hist'));
      an.hist.slice().reverse().forEach(function (h2) { hp.appendChild(A.kv((h2.d ? A.fmtDate(h2.d) : t('dz_hist_before')) + (h2.why && h2.why !== 'before' ? ' · ' + t('dz_why_' + h2.why) : ''), A.money(h2.total))); });
      body.appendChild(hp);
    }
    if (edit) {
      var rb = A.el('div', 'btnrow');
      if (!lockedBoq) rb.appendChild(A.btn(t('dz_an_use'), 'primary', function () {
        if (!c.ok && !window.confirm(t('dz_an_use_incomplete'))) return;
        it.rate = Math.round(c.total * 100) / 100; an.applied = it.rate; A.save(); A.renderAll(); A.toast(t('dz_an_used', { r: A.money(it.rate) }));
      })); else tp.appendChild(A.el('div', 'warn', t('dz_locked')));
      rb.appendChild(A.btn(t('dz_an_refresh'), '', function () {
        var n = 0, before = L.analysisCalc(an).total;
        an.mats.forEach(function (m) { var x = lib.materials.filter(function (y) { return y.id === m.ref; })[0]; var pr = x ? L.linePrice(x, m.unit) : 0; if (pr > 0 && pr !== m.price && !m.pin) { m.price = pr; n++; } });
        an.labs.forEach(function (m) { var x = lib.labour.filter(function (y) { return y.id === m.ref; })[0]; if (x && x.wage && x.wage !== m.wage && !m.pin) { m.wage = x.wage; n++; } });
        an.eqps.forEach(function (m) { var x = lib.equipment.filter(function (y) { return y.id === m.ref; })[0]; if (x && x.rental && x.rental !== m.rental && !m.pin) { m.rental = x.rental; n++; } });
        if (n) L.noteTotal(an, before, 'refresh');
        A.save(); A.renderAll(); A.toast(t('dz_an_refreshed', { n: n }));
      }));
      rb.appendChild(A.btn('📚 ' + t('dz_save_tpl'), '', function () { var sv = addTemplates(A, [L.templateFromAnalysis(an, it, lib)])[0]; if (sv) { an.apu = sv.id; an.apuRev = sv.rev || 1; A.save(); A.renderAll(); } A.toast(t('dz_tpl_saved')); }));
      rb.appendChild(A.btn('🔗 ' + t('dz_link_lib'), '', function () { linkApu(p, A, an, it); }));
      rb.appendChild(A.btn(t('delete'), '', function () {
        if (!window.confirm(t('dz_an_delete'))) return;
        d.analyses = d.analyses.filter(function (z) { return z !== an; }); v.item = 0; A.save(); A.renderAll();
      }));
      A.fold(rb); tp.appendChild(rb);
    }
    body.appendChild(tp);
  }
  function pickOpts(t, list, key, extra) { return [{ value: '0', label: '— ' + t('dz_custom') + ' —' }].concat(list.map(function (x) { return { value: String(x.id), label: x[key] + (extra ? extra(x) : '') }; })); }
  function byId(list, id) { return list.filter(function (x) { return String(x.id) === String(id); })[0] || null; }
  function addMat(p, A, an) {
    var t = A.t, lib = libOf(p, A);
    A.openForm({ title: t('dz_add_mat'), fields: [
      { key: 'pick', label: t('dz_pick_lib'), type: 'select', value: '0', options: pickOpts(t, lib.materials, 'desc', function (x) { return x.price ? '' : ' ⚠'; }) },
      { key: 'desc', label: t('item_desc') + ' (' + t('dz_custom') + ')', type: 'text', value: '', max: 120 },
      { key: 'unit', label: t('unit') + ' (' + t('dz_custom') + ')', type: 'text', value: '', max: 12 },
      { key: 'price', label: t('dz_f_unit_price') + ' (' + t('dz_custom') + ')', type: 'number', min: 0, value: '' },
      { key: 'qty', label: t('dz_an_qty_unit'), type: 'number', min: 0, value: '' }],
      onSubmit: function (v) {
        var m = byId(lib.materials, v.pick), ln = m ? { desc: m.desc, unit: m.aUnit || m.pUnit, price: L.matUnitPrice(m), ref: m.id } : { desc: v.desc, unit: v.unit, price: v.price, ref: 0 };
        if (!ln.desc) return t('required');
        ln.qty = v.qty; ln.id = L.newId(); an.mats.push(L.sanitizeAnalysis({ itemId: an.itemId, mats: [ln] }).mats[0]); A.save(); A.renderAll(); return null;
      } });
  }
  function addLab(p, A, an) {
    var t = A.t, lib = A.lib();
    A.openForm({ title: t('dz_add_lab'), fields: [
      { key: 'pick', label: t('dz_pick_lib'), type: 'select', value: '0', options: pickOpts(t, lib.labour, 'trade', function (x) { return x.wage ? '' : ' ⚠'; }) },
      { key: 'trade', label: t('dz_f_trade') + ' (' + t('dz_custom') + ')', type: 'text', value: '', max: 60 },
      { key: 'wage', label: t('dz_f_wage') + ' (' + t('dz_custom') + ')', type: 'number', min: 0, value: '' },
      { key: 'no', label: t('dz_an_no'), type: 'number', min: 0, value: 1 }, { key: 'uf', label: t('dz_an_uf'), type: 'number', min: 0, value: 1 }],
      onSubmit: function (v) {
        var m = byId(lib.labour, v.pick), ln = m ? { trade: m.trade, wage: m.wage || 0, ref: m.id } : { trade: v.trade, wage: v.wage, ref: 0 };
        if (!ln.trade) return t('required');
        ln.no = v.no; ln.uf = v.uf; an.labs.push(L.sanitizeAnalysis({ itemId: an.itemId, labs: [ln] }).labs[0]); A.save(); A.renderAll(); return null;
      } });
  }
  function addEqp(p, A, an) {
    var t = A.t, lib = A.lib();
    A.openForm({ title: t('dz_add_eqp'), fields: [
      { key: 'pick', label: t('dz_pick_lib'), type: 'select', value: '0', options: pickOpts(t, lib.equipment, 'name', function (x) { return x.rental ? '' : ' ⚠'; }) },
      { key: 'name', label: t('dz_f_equipment') + ' (' + t('dz_custom') + ')', type: 'text', value: '', max: 80 },
      { key: 'rental', label: t('dz_f_rental') + ' (' + t('dz_custom') + ')', type: 'number', min: 0, value: '' },
      { key: 'no', label: t('dz_an_no'), type: 'number', min: 0, value: 1 }, { key: 'uf', label: t('dz_an_uf'), type: 'number', min: 0, value: 1 }],
      onSubmit: function (v) {
        var m = byId(lib.equipment, v.pick), ln = m ? { name: m.name, rental: m.rental || 0, ref: m.id } : { name: v.name, rental: v.rental, ref: 0 };
        if (!ln.name) return t('required');
        ln.no = v.no; ln.uf = v.uf; an.eqps.push(L.sanitizeAnalysis({ itemId: an.itemId, eqps: [ln] }).eqps[0]); A.save(); A.renderAll(); return null;
      } });
  }
  function PIN(t, x) { return { key: 'pin', label: t('dz_pin'), type: 'select', value: x.pin ? 'yes' : 'no', options: [{ value: 'no', label: t('dz_pin_no') }, { value: 'yes', label: t('dz_pin_yes') }] }; }
  function editLine(p, A, an, kind, x) {
    var t = A.t, f;
    if (kind === 'mats') f = [{ key: 'desc', label: t('item_desc'), type: 'text', value: x.desc, max: 120, required: true }, { key: 'unit', label: t('unit'), type: 'text', value: x.unit, max: 12 },
      { key: 'qty', label: t('dz_an_qty_unit'), type: 'number', min: 0, value: x.qty || '' }, { key: 'price', label: t('dz_f_unit_price'), type: 'number', min: 0, value: x.price || '' }, PIN(t, x), { key: 'note', label: t('dz_remarks'), type: 'text', value: x.note, max: 120 }];
    else if (kind === 'labs') f = [{ key: 'trade', label: t('dz_f_trade'), type: 'text', value: x.trade, max: 60, required: true }, { key: 'no', label: t('dz_an_no'), type: 'number', min: 0, value: x.no },
      { key: 'uf', label: t('dz_an_uf'), type: 'number', min: 0, value: x.uf }, { key: 'wage', label: t('dz_f_wage'), type: 'number', min: 0, value: x.wage || '' }, PIN(t, x)];
    else f = [{ key: 'name', label: t('dz_f_equipment'), type: 'text', value: x.name, max: 80, required: true }, { key: 'no', label: t('dz_an_no'), type: 'number', min: 0, value: x.no },
      { key: 'uf', label: t('dz_an_uf'), type: 'number', min: 0, value: x.uf }, { key: 'rental', label: t('dz_f_rental'), type: 'number', min: 0, value: x.rental || '' }, PIN(t, x)];
    A.openForm({ title: t('edit_item'), fields: f,
      onSubmit: function (v) {
        v = Object.assign({}, v, { pin: v.pin === 'yes' });
        var probe = L.sanitizeAnalysis({ itemId: an.itemId, mats: kind === 'mats' ? [Object.assign({}, x, v)] : [], labs: kind === 'labs' ? [Object.assign({}, x, v)] : [], eqps: kind === 'eqps' ? [Object.assign({}, x, v)] : [] });
        var ni = probe[kind][0]; if (!ni) return t('required');
        an[kind][an[kind].indexOf(x)] = ni; A.save(); A.renderAll(); return null;
      },
      onDelete: function () { an[kind] = an[kind].filter(function (z) { return z !== x; }); A.save(); A.renderAll(); return true; } });
  }

  /* the "Local name / brand" box: a hint of the kind of names people use for that material */
  function localHint(t, desc) {
    var d = String(desc || '');
    if (/cement/i.test(d)) return t('dz_local_hint_cement');
    if (/^(sand|trachytic|basaltic|aggregate|selected material|stone chips|cobble)/i.test(d)) return t('dz_local_hint_stone');
    return t('dz_local_hint');
  }
  function tgOpts(t) { return L.TGROUPS.map(function (g) { return { value: g, label: t('dz_tg_' + g) }; }); }
  var LIB_FIELDS = {
    materials: function (t, x) { return [
      { key: 'desc', label: t('item_desc'), type: 'text', value: x.desc, max: 120, required: true },
      { key: 'pUnit', label: t('dz_f_price_unit'), type: 'text', value: x.pUnit, max: 20 },
      { key: 'price', label: t('dz_f_list_price'), type: 'number', min: 0, value: x.price || '' },
      { key: 'place', label: t('dz_f_place'), type: 'text', value: x.place || '', max: 40 },
      { key: 'vatIn', label: t('dz_f_vat'), type: 'select', value: x.vat > 0 ? 'yes' : 'no', options: [{ value: 'no', label: t('dz_vat_no') }, { value: 'yes', label: t('dz_vat_yes') }] },
      { type: 'more', label: t('dz_form_more') },
      { key: 'local', label: t('dz_f_local'), type: 'text', value: x.local || '', max: 80, ph: localHint(t, x.desc) },
      { key: 'brand', label: t('dz_f_brand'), type: 'text', value: x.brand || '', max: 60 },
      { key: 'code', label: t('dz_f_code'), type: 'text', value: x.code, max: 20 },
      { key: 'aUnit', label: t('dz_f_analysis_unit'), type: 'text', value: x.aUnit, max: 12 },
      { key: 'conv', label: t('dz_f_conversion'), type: 'number', min: 0, value: x.conv || 1 },
      { key: 'transport', label: t('dz_f_transport'), type: 'number', min: 0, max: 1000, value: x.transport || '' },
      { key: 'tg', label: t('dz_f_tg'), type: 'select', value: x.tg || '', options: [{ value: '', label: t('dz_tg_auto', { g: t('dz_tg_' + L.transportGroup({ desc: x.desc, group: x.group })) }) }].concat(tgOpts(t)) },
      { key: 'alias', label: t('dz_f_alias'), type: 'text', value: x.alias || '', max: 160 },
      { key: 'group', label: t('dz_f_group'), type: 'text', value: x.group, max: 30 },
      { key: 'date', label: t('dz_f_date'), type: 'date', value: x.date || '' },
      { key: 'note', label: t('dz_remarks'), type: 'text', value: x.note, max: 200 }]; },
    labour: function (t, x) { return [
      { key: 'trade', label: t('dz_f_trade'), type: 'text', value: x.trade, max: 60, required: true },
      { key: 'wage', label: t('dz_f_wage'), type: 'number', min: 0, value: x.wage || '' },
      { type: 'more', label: t('dz_form_more') },
      { key: 'alias', label: t('dz_f_alias'), type: 'text', value: x.alias || '', max: 160 },
      { key: 'date', label: t('dz_f_date'), type: 'date', value: x.date || '' }]; },
    equipment: function (t, x) { return [
      { key: 'name', label: t('dz_f_equipment'), type: 'text', value: x.name, max: 80, required: true },
      { key: 'rental', label: t('dz_f_rental'), type: 'number', min: 0, value: x.rental || '' },
      { type: 'more', label: t('dz_form_more') },
      { key: 'alias', label: t('dz_f_alias'), type: 'text', value: x.alias || '', max: 160 },
      { key: 'date', label: t('dz_f_date'), type: 'date', value: x.date || '' },
      { key: 'note', label: t('dz_remarks'), type: 'text', value: x.note, max: 200 }]; }
  };
  /* a price changed: say what the push into the analyses would do, then push only when the user agrees (a pinned line is skipped) */
  function pushPrices(A, changes, why) {
    var t = A.t, groups = [], live = [];
    A.projects().forEach(function (q) { if (q.design && !L.designLocked(q, 'boq')) { groups.push({ boq: q.design.boq, analyses: q.design.analyses, trans: q.trans }); live.push(groups[groups.length - 1]); } });
    A.projects().forEach(function (q) { if (!q.design && q.analyses && q.analyses.length && L.ratesOpen(q)) { groups.push({ boq: q.boq, analyses: q.analyses, trans: q.trans }); live.push(groups[groups.length - 1]); } });
    function seen(c, g) { return c.kind === 'materials' ? L.matFor(c.entry, g.trans) : c.entry; }   // each project takes its own transport and local price
    function run(list, g) { var r = { lines: 0, skipped: 0 }; changes.forEach(function (c) { var x = L.propagatePrice(list, c.kind, seen(c, g), why); r.lines += x.lines; r.skipped += x.skipped; }); return r; }
    var pv = L.pushPreview(groups, run);
    if (!pv.lines) { if (pv.skipped) A.toast(t('dz_push_skipped', { n: pv.skipped })); return pv.skipped ? undefined : null; }
    var sample = pv.rows.slice(0, 5).map(function (r) { return (r.no ? r.no + ' ' : '') + A.money(r.before) + ' → ' + A.money(r.after); }).join('\n');
    var msg = t('dz_push_preview', { n: pv.lines, m: pv.items }) + (pv.skipped ? '\n' + t('dz_push_skipped', { n: pv.skipped }) : '') + '\n\n' + sample + (pv.rows.length > 5 ? '\n…' : '');
    if (!window.confirm(msg)) { A.toast(t('dz_push_later')); return false; }
    var tot = { lines: 0, items: 0 };
    A.projects().forEach(function (q) { if ((q.design && !L.designLocked(q, 'boq')) || (!q.design && q.analyses && q.analyses.length && L.ratesOpen(q))) A.checkpoint(q, t('rp_push')); });
    live.forEach(function (g) { var r = { lines: 0, items: 0 }; changes.forEach(function (c) { var x = L.propagatePrice(g.analyses, c.kind, seen(c, g), why); r.lines += x.lines; }); tot.lines += r.lines; });
    A.save();   // what the user agreed to is kept at once, whoever asked for it
    A.toast(t('dz_price_pushed', { n: tot.lines, m: pv.items }));
  }
  /* the prices of one material: the ticked one is used, the others wait. suggest: a place to start a new price with */
  function pricesSheet(A, m, suggest) {
    var t = A.t, lib = A.lib(), ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); A.renderAll(); }
    function changed() { A.save(); pushPrices(A, [{ kind: 'materials', entry: m }], 'price'); A.save(); draw(); }
    /* a sync may have brought a new copy of the list: always the material that is in it now */
    function fresh() { var n = byId(A.lib().materials, m.id); if (n) m = n; }
    function edit(o, first) {
      var x = o || { place: suggest || '', date: L.todayStr(), vat: 0 };
      if (ov.parentNode) ov.parentNode.removeChild(ov);   // one window at a time: the sheet comes back after Save
      A.openForm({ title: m.desc, onCancel: function () { document.body.appendChild(ov); }, fields: [
        { key: 'price', label: t('dz_f_list_price') + (m.pUnit ? ' / ' + m.pUnit : ''), type: 'number', min: 0, value: x.price || '', required: true },
        { key: 'place', label: t('dz_f_place'), type: 'text', value: x.place || '', max: 40 },
        { key: 'brand', label: t('dz_f_brand'), type: 'text', value: x.brand || '', max: 60 },
        { key: 'vatIn', label: t('dz_f_vat'), type: 'select', value: x.vat > 0 ? 'yes' : 'no', options: [{ value: 'no', label: t('dz_vat_no') }, { value: 'yes', label: t('dz_vat_yes') }] },
        { key: 'date', label: t('dz_f_date'), type: 'date', value: x.date || '' }],
        onSubmit: function (v) {
          var n = L.sanitizeOffer({ id: o && o.id, price: v.price, place: v.place, brand: v.brand, date: v.date, vat: v.vatIn === 'yes' ? lib.vatRate : 0 });
          if (!n || !(n.price > 0)) return t('required');
          fresh();
          if (first || (!o && !(m.price > 0))) { m.price = n.price; m.vat = n.vat; m.date = n.date; m.brand = n.brand; m.place = n.place; }
          else { if (!m.offers) m.offers = []; var at = o ? m.offers.indexOf(byId(m.offers, o.id)) : -1; if (at >= 0) m.offers[at] = n; else m.offers.push(n); }
          setTimeout(function () { document.body.appendChild(ov); changed(); }, 0); return null;
        } });
    }
    function line(o, on) {
      var r = A.el('div', 'improw col'), top = A.el('div', 'offline'), rb = document.createElement('input'); rb.type = 'radio'; rb.name = 'offer'; rb.checked = on; rb.setAttribute('aria-label', t('dz_of_use'));
      rb.addEventListener('change', function () { fresh(); if (!on && L.useOffer(m, o.id)) changed(); });
      top.appendChild(rb); top.appendChild(A.el('div', 'title', fnum(o.price) + (m.pUnit ? ' / ' + m.pUnit : '')));
      r.appendChild(top);
      r.appendChild(A.el('div', 'detail', [o.place || t('dz_of_noplace'), o.brand, o.date, o.vat > 0 ? t('dz_vat_incl', { v: fnum(o.vat) }) : ''].filter(Boolean).join(' · ') + (on ? ' · ✔ ' + t('dz_of_inuse') : '')));
      var br = A.el('div', 'btnrow'); br.appendChild(A.btn(t('dz_tpl_edit_short'), '', function () { edit(o, on); }));
      if (!on) br.appendChild(A.btn(t('delete'), '', function () { if (!window.confirm(t('dz_of_delete'))) return; fresh(); m.offers = (m.offers || []).filter(function (y) { return y.id !== o.id; }); changed(); }));
      r.appendChild(br); return r;
    }
    function draw() {
      md.textContent = '';
      md.appendChild(A.el('h2', null, m.desc)); md.appendChild(A.el('p', 'muted small', t('dz_of_note')));
      var box = A.el('div', 'importlist');
      if (m.price > 0) box.appendChild(line(m, true));
      (m.offers || []).forEach(function (o) { box.appendChild(line(o, false)); });
      if (!box.firstChild) box.appendChild(A.el('p', 'empty', t('dz_price_missing')));
      md.appendChild(box);
      md.appendChild(A.btn('＋ ' + t('dz_of_add'), 'primary block', function () { edit(null); }));
      md.appendChild(A.btn(t('close'), 'block', close));
    }
    draw(); ov.appendChild(md); document.body.appendChild(ov);
  }
  /* prices that do not say where they are from: one place for all of them */
  function placeAll(A) {
    var t = A.t, lib = A.lib(), list = lib.materials.filter(function (m) { return m.price > 0 && !m.place; });
    if (!list.length) { A.toast(t('dz_of_place_none')); return; }
    A.openForm({ title: t('dz_of_place_all'), fields: [{ type: 'note', text: t('dz_of_place_note', { n: list.length }) }, { key: 'place', label: t('dz_f_place'), type: 'text', value: lib.zone || '', max: 40, required: true }],
      onSubmit: function (v) { if (!v.place.trim()) return t('required'); list.forEach(function (m) { m.place = v.place.trim(); }); A.save(); A.renderAll(); A.toast(t('dz_of_place_done', { n: list.length })); return null; } });
  }
  /* ---- transport of one project ---- */
  function usedMats(p, lib) {
    var ids = {}, out = [];
    p.design.analyses.forEach(function (an) { an.mats.forEach(function (m) { if (m.ref) (ids[m.ref] = ids[m.ref] || {})[an.itemId] = 1; }); });
    lib.materials.forEach(function (m) { if (ids[m.id]) out.push({ m: m, n: Object.keys(ids[m.id]).length }); });
    return out;
  }
  function transWarn(p, A) {
    if (!p.trans || !p.trans.place) return '';
    var n = usedMats(p, libOf(p, A)).filter(function (x) { return x.m.why; }).length;
    return n ? A.t('dz_tr_warn', { n: n }) : '';
  }
  function transPage(body, p, A, v) {
    var t = A.t, real = p.real || p, edit = A.canEdit(p) && A.canPrice(p), lib = A.lib(), bk = A.btn('← ' + t('dz_an_tab'), 'backlink', function () { v.tab = 'an'; A.renderAll(); }); bk.setAttribute('data-ro', '1'); body.appendChild(bk);
    function tr() { return real.trans || (real.trans = { place: '', rows: [], over: {} }); }
    function store() { var x = L.sanitizeTrans(real.trans); if (x) real.trans = x; else delete real.trans; A.save(); A.renderAll(); }
    var cur = real.trans || { place: '', rows: [], over: {} }, pn = A.panel(t('dz_tr_title'));
    pn.appendChild(A.el('p', 'muted small', t('dz_tr_note')));
    pn.appendChild(A.kv(t('dz_tr_place'), cur.place || '–'));
    if (edit) pn.appendChild(A.btn(cur.place ? t('dz_tr_place_edit') : t('dz_tr_start'), cur.place ? '' : 'primary block', function () {
      A.openForm({ title: t('dz_tr_place'), fields: [{ type: 'note', text: t('dz_tr_place_note') }, { key: 'place', label: t('dz_tr_place'), type: 'text', value: cur.place || real.location || '', max: 40 }],
        onSubmit: function (f) { tr().place = f.place.trim(); store(); return null; } });
    }));
    body.appendChild(pn);
    if (!cur.place) return;
    /* the % from each place */
    var tp = A.panel(t('dz_tr_table')), places = L.pricePlaces(lib).filter(function (x) { return !L.samePlace(x, cur.place); });
    cur.rows.forEach(function (r) { if (!places.some(function (x) { return L.samePlace(x, r.from); }) && !L.samePlace(r.from, cur.place)) places.push(r.from); });
    tp.appendChild(A.el('p', 'muted small', t('dz_tr_table_note', { p: cur.place })));
    places.forEach(function (from) {
      var r = cur.rows.filter(function (x) { return L.samePlace(x.from, from); })[0] || {}, d = A.el('div', 'trrow');
      d.appendChild(A.el('div', 'title', from + '  →  ' + cur.place));
      ['heavy', 'light'].forEach(function (g) {
        var lb = A.el('label', 'trcell', t('dz_tg_' + g) + ' %'), i = document.createElement('input'); i.type = 'number'; i.min = '0'; i.step = 'any'; i.setAttribute('inputmode', 'decimal'); i.value = r[g] == null ? '' : r[g]; i.disabled = !edit;
        i.addEventListener('change', function () { var x = tr(), row = x.rows.filter(function (z) { return L.samePlace(z.from, from); })[0]; if (!row) { row = { from: from, heavy: null, light: null }; x.rows.push(row); } row[g] = i.value === '' ? null : Number(i.value); store(); });
        lb.appendChild(i); d.appendChild(lb);
      });
      tp.appendChild(d);
    });
    if (!places.length) tp.appendChild(A.el('p', 'empty', t('dz_tr_noplaces')));
    if (edit) tp.appendChild(A.btn('＋ ' + t('dz_tr_add_place'), '', function () {
      A.openForm({ title: t('dz_tr_add_place'), fields: [{ key: 'from', label: t('dz_f_place'), type: 'text', value: '', max: 40, required: true }, { key: 'heavy', label: t('dz_tg_heavy') + ' %', type: 'number', min: 0, max: 1000, value: '' }, { key: 'light', label: t('dz_tg_light') + ' %', type: 'number', min: 0, max: 1000, value: '' }],
        onSubmit: function (f) { if (!f.from.trim()) return t('required'); var x = tr(); x.rows = x.rows.filter(function (z) { return !L.samePlace(z.from, f.from); }); x.rows.push({ from: f.from, heavy: f.heavy || null, light: f.light || null }); store(); return null; } });
    }));
    body.appendChild(tp);
    /* what each material of this project gets */
    var used = usedMats(p, libOf(p, A)), mp = A.panel(t('dz_tr_mats', { n: used.length })), ord = { local: 0, noplace: 1, norow: 2, '': 3 };
    used.sort(function (a, b) { return ord[a.m.why || ''] - ord[b.m.why || ''] || L.TGROUPS.indexOf(a.m.tgE) - L.TGROUPS.indexOf(b.m.tgE) || a.m.desc.localeCompare(b.m.desc); });
    if (!used.length) mp.appendChild(A.el('p', 'empty', t('dz_tr_nomats')));
    if (edit && used.length) mp.appendChild(A.btn('⟳ ' + t('dz_tr_update'), 'primary block', function () {
      var d = p.design, pv = L.pushPreview([{ boq: d.boq, analyses: d.analyses }], function (copy) { return { lines: L.refreshAnalyses(copy, libOf(p, A)) }; });
      if (!pv.lines) { A.toast(t('dz_an_refreshed', { n: 0 })); return; }
      var sample = pv.rows.slice(0, 5).map(function (r) { return (r.no ? r.no + ' ' : '') + A.money(r.before) + ' → ' + A.money(r.after); }).join('\n');
      if (!window.confirm(t('dz_push_preview', { n: pv.lines, m: pv.items }) + '\n\n' + sample + (pv.rows.length > 5 ? '\n…' : ''))) return;
      A.checkpoint(real, t('dz_tr_title')); var n = L.refreshAnalyses(d.analyses, libOf(p, A)); A.save(); A.renderAll(); A.toast(t('dz_an_refreshed', { n: n }));
    }));
    used.forEach(function (x) {
      var m = x.m, r = A.el('div', 'boqrow'), o = cur.over[m.id] || {};
      r.appendChild(A.el('div', 'title', (m.why ? '⚠ ' : '') + m.desc));
      r.appendChild(A.el('div', 'detail', t('dz_tg_' + m.tgE) + (o.g ? ' *' : '') + (m.price > 0 ? ' · ' + (m.place || t('dz_of_noplace')) + (m.brand ? ', ' + m.brand : '') + ' · ' + fnum(m.price) + (m.transport ? ' +' + fnum(m.transport) + '%' : '') + (m.haul ? ' + ' + fnum(m.haul) + ' ' + t('dz_tr_haul_short') : '') + ' → ' + fnum(L.matUnitPrice(m)) + ' / ' + (m.aUnit || m.pUnit || '–') : m.why ? '' : ' · ' + t('dz_price_missing')) + ' · ' + t('dz_tr_used', { n: x.n })));
      if (m.why) r.appendChild(A.el('div', 'warn', t('dz_tr_why_' + m.why, { p: m.why === 'norow' ? m.place : cur.place })));
      if (edit) {
        r.tabIndex = 0; r.setAttribute('role', 'button');
        r.addEventListener('click', function () {
          A.actionSheet(m.desc, [
            { label: '🏷 ' + t('dz_of_btn', { n: (byId(lib.materials, m.id).offers || []).length }), run: function () { pricesSheet(A, byId(lib.materials, m.id), m.why === 'local' || m.tgE === 'local' ? cur.place : ''); } },
            { label: '🚚 ' + t('dz_tr_one'), run: function () {
              A.openForm({ title: m.desc, fields: [{ type: 'note', text: t('dz_tr_one_note') },
                { key: 'g', label: t('dz_f_tg'), type: 'select', value: o.g || '', options: [{ value: '', label: t('dz_tg_list', { g: t('dz_tg_' + L.transportGroup(byId(lib.materials, m.id))) }) }].concat(tgOpts(t)) },
                { key: 'pct', label: t('dz_tr_pct'), type: 'text', value: o.pct == null ? '' : String(o.pct), max: 8 },
                { key: 'haul', label: t('dz_tr_haul', { u: m.aUnit || m.pUnit || '–' }), type: 'number', min: 0, value: o.haul || '' }],
                onSubmit: function (f) { if (f.pct.trim() !== '' && !(Number(f.pct) >= 0)) return t('dz_tr_pct'); tr().over[m.id] = { g: f.g, pct: f.pct.trim(), haul: f.haul }; store(); return null; } });
            } }]);
        });
      }
      mp.appendChild(r);
    });
    body.appendChild(mp);
  }
  var LIB_SAN = { materials: 'sanitizeMat', labour: 'sanitizeLab', equipment: 'sanitizeEqp' };
  /* the BoQ items whose analysis uses a line of the price library, and the names of their projects */
  function libUses(A, kind, id) {
    var o = { n: 0, names: [] }, f = { materials: 'mats', labour: 'labs', equipment: 'eqps' }[kind];
    A.projects().forEach(function (q) {
      var n = 0; [q.design && q.design.analyses, q.analyses].forEach(function (list) { (Array.isArray(list) ? list : []).forEach(function (an) { if ((an[f] || []).some(function (m) { return m.ref === id; })) n++; }); });
      if (n) { o.n += n; o.names.push(q.name); }
    });
    return o;
  }
  function editLib(A, kind, it) {
    var t = A.t, lib = A.lib(), nk = PU_F[kind][0], fields = LIB_FIELDS[kind](t, it || {});
    function low(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
    A.openForm({
      title: t('dz_lib_' + kind),
      fields: (kind === 'materials' && it ? [{ type: 'action', label: '🏷 ' + t('dz_of_btn', { n: (it.offers || []).length }), cls: 'block', run: function () { A.closeForm(); pricesSheet(A, it); } }] : []).concat(fields),
      onSubmit: function (v) {
        lib = A.lib();
        var now = it && byId(lib[kind], it.id);
        if ((!it || low(v[nk]) !== low(it[nk])) && lib[kind].some(function (y) { return y !== now && low(y[nk]) === low(v[nk]); })) return t('dz_lib_dup');
        /* the list came anew from another device while the form was open: only what was changed in the form is put into it */
        if (now && now !== it) { var was = it; fields.forEach(function (f) { if (f.key && f.key !== 'vatIn' && String(v[f.key] || '') === String(f.value || '')) v[f.key] = now[f.key]; }); if (kind === 'materials' && v.vatIn === (was.vat > 0 ? 'yes' : 'no')) v.vatIn = now.vat > 0 ? 'yes' : 'no'; }
        if (now) it = now;
        if (kind === 'materials') v = Object.assign({}, v, { vat: v.vatIn === 'yes' ? lib.vatRate : 0 });
        var ni = L[LIB_SAN[kind]](Object.assign({}, it || {}, v, { id: it ? it.id : 0 }));
        if (!ni) return t('required');
        if (now) lib[kind][lib[kind].indexOf(now)] = ni;
        else { var one = {}; one[kind] = 1; if (L.libFull(lib, one)) return t('dz_lib_full', { n: L.LIB_MAX[kind] }); lib[kind].push(ni); }
        var pf = kind === 'materials' ? 'price' : kind === 'labour' ? 'wage' : 'rental';
        if ((!it || ni[pf] !== it[pf]) && ni[pf] > 0 && (!ni.date || (it && ni.date === it.date))) ni.date = L.todayStr();   // a new or changed price gets today's date unless you set another
        A.save();   // records the old price in the entry's history
        if (it) pushPrices(A, [{ kind: kind, entry: ni }], 'price');
        A.save(); A.renderAll();
        return null;
      },
      onDelete: it ? function () {
        var u = libUses(A, kind, it.id);
        if (!window.confirm((u.n ? t('dz_lib_used', { n: u.n, p: u.names.slice(0, 3).join(', ') + (u.names.length > 3 ? ' …' : '') }) + '\n\n' : '') + t('dz_lib_delete'))) return false;
        lib = A.lib(); lib[kind] = lib[kind].filter(function (x) { return x.id !== it.id; }); A.save(); A.renderAll(); return true;
      } : null
    });
  }
  /* names, units and groups of common materials, trades and equipment (from the cost workbooks), added without prices where the list has no such entry yet */
  function addStarter(A) {
    var t = A.t, lib = A.lib(), S = window.CBStarter;
    if (!S) return;
    /* only the lines you already had count as "same" (exact name, or 90% alike); lines of the starter list itself are never dropped against each other (class B and class A blocks, T- and L-sections are different materials) */
    function snap(list, key) { return list.map(function (x) { return String(x[key]).toLowerCase().trim(); }); }
    function has(own, added, name) { var n = String(name).toLowerCase().trim(); return added.indexOf(n) >= 0 || own.some(function (k) { return k === n || (!L.classDiffers(k, n) && L.descSimilarity(k, n) >= 0.9); }); }
    if (L.libFull(lib, { materials: S.materials.length, labour: S.labour.length, equipment: S.equipment.length })) { A.toast(t('dz_lib_full', { n: L.LIB_MAX.materials })); return; }
    var n = 0, ownM = snap(lib.materials, 'desc'), ownL = snap(lib.labour, 'trade'), ownE = snap(lib.equipment, 'name'), addM = [], addL = [], addE = [];
    /* the same thing written another way: your line stays, and it answers to the starter name too, so the built-in analyses find it */
    var mine = { materials: lib.materials.slice(), labour: lib.labour.slice(), equipment: lib.equipment.slice() };
    function known(kind, x) { var e = window.CBPriceMatch.findSame(kind, x, mine[kind]); if (e) L.rememberName(e, kind, x[window.CBPriceMatch.NAME[kind]]); return !!e; }
    S.materials.forEach(function (m) { if (known('materials', { desc: m[0], pUnit: m[1], aUnit: m[2] }) || has(ownM, addM, m[0])) return; addM.push(String(m[0]).toLowerCase().trim()); var x = L.sanitizeMat({ desc: m[0], pUnit: m[1], aUnit: m[2], conv: m[3], transport: m[4], group: m[5] }); if (x) { lib.materials.push(x); n++; } });
    S.labour.forEach(function (m) { if (known('labour', { trade: m }) || has(ownL, addL, m)) return; addL.push(String(m).toLowerCase().trim()); var x = L.sanitizeLab({ trade: m }); if (x) { lib.labour.push(x); n++; } });
    S.equipment.forEach(function (m) { if (known('equipment', { name: m }) || has(ownE, addE, m)) return; addE.push(String(m).toLowerCase().trim()); var x = L.sanitizeEqp({ name: m }); if (x) { lib.equipment.push(x); n++; } });
    A.save(); A.renderAll(); A.toast(t('dz_starter_done', { n: n }));
  }
  /* one tap: remove price-library lines that no built-in analysis and none of your own templates uses (same name, or at least 80% alike, as the analyses look them up) */
  function cleanLibrary(A) {
    var t = A.t, lib = A.lib(), S = window.CBStarter; if (!S) return;
    var tp = A.tpls(), keep = { materials: S.materials.map(function (m) { return m[0]; }), labour: S.labour.slice(), equipment: S.equipment.slice() };
    tp.forEach(function (x) {
      x.mats.forEach(function (m) { keep.materials.push(m.lib || m.desc); }); x.labs.forEach(function (m) { keep.labour.push(m.lib || m.trade); }); x.eqps.forEach(function (m) { keep.equipment.push(m.lib || m.name); });
    });
    function used(list, name) { var n = String(name).toLowerCase().trim(); return list.some(function (k) { var q = String(k).toLowerCase().trim(); return q === n || L.descSimilarity(q, n) >= 0.8; }); }
    /* what the projects use stays too: tied to a line, or only the same name */
    A.projects().forEach(function (q) { [q.design && q.design.analyses, q.analyses].forEach(function (list) { (Array.isArray(list) ? list : []).forEach(function (an) {
      (an.mats || []).forEach(function (m) { keep.materials.push(m.desc); }); (an.labs || []).forEach(function (m) { keep.labour.push(m.trade); }); (an.eqps || []).forEach(function (m) { keep.equipment.push(m.name); });
    }); }); });
    ['materials', 'labour', 'equipment'].forEach(function (k) { var s = {}; keep[k] = keep[k].filter(function (n) { n = String(n); if (s[n]) return false; return (s[n] = true); }); });
    var tied = usedIds(A);
    function any(list, x, nm) { return [nm].concat(L.aliasList(x)).some(function (n) { return used(list, n); }); }
    var gone = { materials: lib.materials.filter(function (x) { return !tied.materials[x.id] && !any(keep.materials, x, x.desc); }), labour: lib.labour.filter(function (x) { return !tied.labour[x.id] && !any(keep.labour, x, x.trade); }), equipment: lib.equipment.filter(function (x) { return !tied.equipment[x.id] && !any(keep.equipment, x, x.name); }) };
    var n = gone.materials.length + gone.labour.length + gone.equipment.length;
    if (!n) { A.toast(t('dz_clean_none')); return; }
    var withPrice = gone.materials.filter(function (x) { return x.price; }).length + gone.labour.filter(function (x) { return x.wage; }).length + gone.equipment.filter(function (x) { return x.rental; }).length;
    if (!window.confirm(t('dz_clean_ask', { n: n, p: withPrice }))) return;
    ['materials', 'labour', 'equipment'].forEach(function (k) { lib[k] = lib[k].filter(function (x) { return gone[k].indexOf(x) < 0; }); });
    A.save(); A.renderAll(); A.toast(t('dz_clean_done', { n: n }));
  }
  /* the lines of a price list beside the library entries they go to, before anything is saved. Every match can be changed by hand */
  function matchPage(A, lib, got, done) {
    var t = A.t, PM = window.CBPriceMatch, rows = PM.plan(lib, got), open = { check: true, match: true, new: false, same: false, skip: false };
    if (rows.every(function (r) { return r.how === 'same'; })) { done(PM.resolve(lib, got, rows)); return; }   // every name is already known: nothing to ask
    var ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal pmatch');
    function close(o) { if (o.parentNode) o.parentNode.removeChild(o); }
    function name(kind, e) { return e[PM.NAME[kind]]; }
    function price(kind, e) { return e[PM.PRICE[kind]]; }
    function unit(r) { return r.kind === 'materials' ? r.x.pUnit || (r.to && r.to !== 'skip' && r.to.pUnit) || '' : ''; }
    function set(r, to) { PM.choose(rows, r, to); ov._dirty = true; draw(); }
    function userOf(r, e) { return rows.filter(function (q) { return q !== r && q.kind === r.kind && q.to === e; })[0]; }
    /* choose the entry by hand: the closest names first, all others by searching */
    function pick(r) {
      var po = A.el('div', 'overlay open sheetov'), pm = A.el('div', 'modal importmodal pmatch'), q = A.el('input', 'search'), box = A.el('div', 'importlist');
      po.setAttribute('data-noguard', '1');
      pm.appendChild(A.el('h2', null, t('pm_choose'))); pm.appendChild(A.el('p', 'muted small', name(r.kind, r.x) + (unit(r) ? ' · ' + unit(r) : '')));
      q.type = 'search'; q.placeholder = t('pm_search'); pm.appendChild(q); pm.appendChild(box);
      var all = lib[r.kind], first = PM.candidates(r.kind, r.x, all, PM.weights(all, PM.NAME[r.kind]), 12).map(function (c) { return c.entry; });
      first = first.concat(all.filter(function (e) { return first.indexOf(e) < 0; }));
      function row(label, sub, fn) { var b = A.btn('', 'pmpick', function () { close(po); fn(); }); b.appendChild(A.el('b', null, label)); if (sub) b.appendChild(A.el('small', 'muted', sub)); box.appendChild(b); }
      function list() {
        box.textContent = ''; var ws = q.value.toLowerCase().split(/\s+/).filter(Boolean), look = L.finder(q.value);
        if (!ws.length) { if (!isOwn(r)) row('＋ ' + t('pm_add_new'), '', function () { set(r, null); }); row('✕ ' + t('pm_leave_out'), '', function () { set(r, 'skip'); }); }
        first.filter(function (e) { return look([name(r.kind, e), e.alias, e.local, e.code].join(' ')); }).slice(0, 60).forEach(function (e) {
          var u = userOf(r, e); row((e === r.to ? '✓ ' : '') + name(r.kind, e), [e.pUnit, price(r.kind, e) ? fnum(price(r.kind, e)) : '', u ? t('pm_taken', { x: name(r.kind, u.x) }) : ''].filter(Boolean).join(' · '), function () { set(r, e); });
        });
        if (!box.children.length) box.appendChild(A.el('p', 'empty', t('pm_no_hit')));
      }
      q.addEventListener('input', list); list();
      pm.appendChild(A.btn(t('cancel'), 'block', function () { close(po); })); po.appendChild(pm); document.body.appendChild(po);
    }
    /* its own name is in the library: it cannot be added a second time */
    function isOwn(r) { var n = String(name(r.kind, r.x)).toLowerCase().trim(); return lib[r.kind].some(function (e) { return String(name(r.kind, e)).toLowerCase().trim() === n; }); }
    function rowOf(r) {
      var d = A.el('div', 'improw col'), e = r.to && r.to !== 'skip' ? r.to : r.how === 'check' && r.sug ? r.sug.entry : null, pr = price(r.kind, r.x);
      d.appendChild(A.el('div', 'title', name(r.kind, r.x)));
      d.appendChild(A.el('div', 'detail', (pr > 0 ? fnum(pr) : t('pm_no_price')) + (unit(r) ? ' / ' + unit(r) : '')));
      if (e) {
        var old = price(r.kind, e);
        d.appendChild(A.el('div', 'pmto', '→ ' + name(r.kind, e) + (r.to ? '' : ' ?') + (old > 0 ? ' · ' + t('pm_was', { v: fnum(old) + (e.pUnit ? ' / ' + e.pUnit : '') }) : e.pUnit ? ' · ' + e.pUnit : '')));
        if (r.kind === 'materials' && r.x.pUnit && (e.pUnit || e.aUnit) && PM.unitOk(r.kind, r.x, e) === false) d.appendChild(A.el('div', 'warn small', t('pm_unit', { a: r.x.pUnit, b: e.pUnit || e.aUnit })));
        var u = !r.to && userOf(r, e); if (u) d.appendChild(A.el('div', 'warn small', t('pm_taken', { x: name(r.kind, u.x) })));
      }
      var br = A.el('div', 'btnrow');
      if (r.how === 'check') {
        if (e) br.appendChild(A.btn(t('pm_use'), 'primary', function () { set(r, e); }));
        if (!isOwn(r)) br.appendChild(A.btn(t('pm_add_new'), '', function () { set(r, null); }));
        br.appendChild(A.btn(t('pm_other'), '', function () { pick(r); }));
      } else br.appendChild(A.btn(t('pm_change'), '', function () { pick(r); }));
      d.appendChild(br);
      return d;
    }
    function draw() {
      var at = md.scrollTop; md.textContent = '';
      var by = { check: [], match: [], new: [], same: [], skip: [] };
      rows.forEach(function (r) { by[r.how].push(r); });
      md.appendChild(A.el('h2', null, t('pm_title')));
      md.appendChild(A.el('p', 'muted small', t('pm_note')));
      ['check', 'match', 'new', 'same', 'skip'].forEach(function (k) {
        if (!by[k].length) return;
        var h = A.btn((open[k] ? '▾ ' : '▸ ') + t('pm_' + k, { n: by[k].length }), 'pmhead ' + k, function () { open[k] = !open[k]; draw(); }); h.setAttribute('aria-expanded', open[k] ? 'true' : 'false'); md.appendChild(h);
        if (!open[k]) return;
        if (k === 'check') {
          var free = by.check.filter(function (r, i) { return r.sug && PM.unitOk(r.kind, r.x, r.sug.entry) !== false && !userOf(r, r.sug.entry) && !by.check.some(function (q, j) { return j !== i && q.sug && q.sug.entry === r.sug.entry; }); });
          if (free.length > 1) md.appendChild(A.btn(t('pm_use_all', { n: free.length }), 'block', function () { free.forEach(function (r) { PM.choose(rows, r, r.sug.entry); }); ov._dirty = true; draw(); }));
        }
        var box = A.el('div', 'pmlist'); by[k].forEach(function (r) { box.appendChild(rowOf(r)); }); md.appendChild(box);
      });
      var n = by.match.length + by.same.length + by.new.length, go = A.btn(t('pm_import', { n: n }), 'block primary', function () {
        if (by.check.length && !window.confirm(t('pm_left', { n: by.check.length }))) return;
        close(ov); done(PM.resolve(lib, got, rows));
      });
      go.disabled = !n;
      var foot = A.el('div', 'pmfoot'); foot.appendChild(go); foot.appendChild(A.btn(t('cancel'), 'block', function () { close(ov); })); md.appendChild(foot);
      md.scrollTop = at;
    }
    draw(); ov.appendChild(md); document.body.appendChild(ov);
  }
  /* a zone price list (Chiro ...): what it gives to the library, and how it is to go in */
  function areaPage(A, list) {
    var t = A.t, AL = window.CBAreaList, lib = A.lib(), pl = AL.plan(lib, list), ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal pmatch'), asked = {}, open = {};
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function fld(label, type, val) { var w = A.el('label', 'field', label), i = document.createElement('input'); i.type = type; i.value = val; w.appendChild(i); md.appendChild(w); return i; }
    function opt(name, label, on, type) { var w = A.el('label', 'arealine'), i = document.createElement('input'); i.type = type || 'radio'; i.name = name; i.checked = on; w.appendChild(i); w.appendChild(A.el('span', null, label)); md.appendChild(w); return i; }
    var fills = [];
    function group(label, rows, cell) {
      if (!rows.length) return;
      var box = A.el('div', 'pmlist'), h = A.btn('▸ ' + label, 'pmhead', function () { open[label] = !open[label]; h.textContent = (open[label] ? '▾ ' : '▸ ') + label; if (open[label]) fill(); box.style.display = open[label] ? '' : 'none'; }); h.type = 'button';
      function fill() { box.textContent = ''; rows.forEach(function (x) { var r = cell(x), d = A.el('div', 'improw col'); d.appendChild(A.el('div', 'title', r[0])); d.appendChild(A.el('div', 'detail', r[1])); if (r[2]) d.appendChild(A.el('div', 'pmto', r[2])); box.appendChild(d); }); }
      box.style.display = 'none'; fills.push(function () { if (open[label]) fill(); }); md.appendChild(h); md.appendChild(box);
    }
    function un(x) { return x ? ' / ' + x : ''; }
    var ids = {}; pl.rows.forEach(function (r) { ids[r.name] = 1; });
    md.appendChild(A.el('h2', null, t('dz_al_title')));
    md.appendChild(A.el('p', 'muted small', t('dz_al_note', { n: list.lines.length, m: Object.keys(ids).length, l: pl.labour.length }) + (list.exVat ? ' ' + t('dz_al_exvat') : '')));
    var pi = fld(t('dz_f_place'), 'text', list.place || lib.zone || ''), di = fld(t('dz_f_date'), 'date', list.date || L.todayStr());
    var beside = opt('areamode', t('dz_al_beside'), true); opt('areamode', t('dz_al_tick'), false);
    var extra = opt('areaextra', t('dz_al_extra', { n: pl.rest.length }), false, 'checkbox');
    pl.rows.forEach(function (r, i) { if (!r.ask) return; var c = opt('ask' + i, t('dz_al_ask', { x: r.line.name, p: fnum(r.line.price) + un(r.line.unit) }), false, 'checkbox'); c.addEventListener('change', function () { asked[i] = c.checked; }); });
    if (pl.rows.some(function (r) { return r.mk; })) {
      md.appendChild(A.el('p', 'muted small', t('dz_al_ltz')));
      var gi = fld(t('dz_al_grill'), 'number', AL.GRILL), si = fld(t('dz_al_sheet'), 'number', AL.SHEET), mi = fld(t('dz_al_imit'), 'number', AL.IMIT);
      [gi, si, mi].forEach(function (i) { i.min = '0'; i.step = 'any'; i.setAttribute('inputmode', 'decimal'); i.addEventListener('input', function () { AL.ratios(pl, Number(gi.value), Number(si.value), Number(mi.value)); fills.forEach(function (f) { f(); }); }); });
    }
    pl.odd.forEach(function (r) { md.appendChild(A.el('div', 'warn small', t('dz_al_odd', { x: r.name, p: fnum(r.price) }))); });
    group(t('dz_al_mats', { n: pl.rows.length }), pl.rows, function (r) { return [r.line.name, fnum(r.line.price) + un(r.line.unit) + (r.basis ? ' · ' + r.basis : '') + (r.more ? ' + ' + fnum(r.more) + '%' : ''), '→ ' + r.name + (r.brand ? ' (' + r.brand + ')' : '') + ' · ' + fnum(r.price) + un(r.pUnit)]; });
    group(t('dz_al_labs', { n: pl.labour.length }), pl.labour, function (r) { return [r.from, fnum(r.wage), '→ ' + r.name + (r.entry && r.entry.wage > 0 ? ' · ' + t('pm_was', { v: fnum(r.entry.wage) }) : '')]; });
    group(t('dz_al_eqps', { n: pl.equipment.length }), pl.equipment, function (r) { return [r.from, fnum(r.rental), '→ ' + r.name + (r.entry && r.entry.rental > 0 ? ' · ' + t('pm_was', { v: fnum(r.entry.rental) }) : '')]; });
    group(t('dz_al_rest', { n: pl.rest.length }), pl.rest, function (r) { return [r.name, fnum(r.price) + un(r.unit)]; });
    var foot = A.el('div', 'pmfoot');
    foot.appendChild(A.btn(t('dz_al_go'), 'block primary', function () {
      var place = pi.value.trim(); if (!place) { A.toast(t('dz_al_place_need')); pi.focus(); return; }
      if (L.libFull(lib, { materials: pl.rows.filter(function (r) { return !r.entry; }).length + (extra.checked ? pl.rest.length : 0), labour: pl.labour.length, equipment: pl.equipment.length })) { A.toast(t('dz_lib_full', { n: L.LIB_MAX.materials })); return; }
      var res = AL.apply(lib, pl, { place: place, date: di.value || L.todayStr(), tick: !beside.checked, extra: extra.checked, asked: asked });
      close(); A.save(); A.renderAll(); A.toast(t('dz_al_done', { n: res.prices, p: place, w: res.wages }) + (res.rents ? ' ' + t('dz_al_rents', { n: res.rents }) : '') + (res.kept ? ' ' + t('dz_al_kept', { n: res.kept }) : ''));
      if (res.changed.length) setTimeout(function () { pushPrices(A, res.changed.map(function (e) { return { kind: e.trade !== undefined ? 'labour' : e.rental !== undefined ? 'equipment' : 'materials', entry: e }; }), 'price'); A.renderAll(); }, 50);
    }));
    foot.appendChild(A.btn(t('cancel'), 'block', close)); md.appendChild(foot);
    ov.appendChild(md); document.body.appendChild(ov);
  }
  function importLib(A) {
    var t = A.t, inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.xlsx';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onerror = function () { A.toast(t('restore_fail')); };
      rd.onload = function () {
        window.CBXlsxRead.read(rd.result).then(function (all) {
          var area = window.CBAreaList && window.CBAreaList.read(all); if (area) { areaPage(A, area); return; }
          var got = L.priceLibFromSheets(all), n = got.materials.length + got.labour.length + got.equipment.length;
          if (!n) { A.toast(t('dz_lib_none')); return; }
          var lib = A.lib();
          function apply(replace, got) {
            var add = {}; ['materials', 'labour', 'equipment'].forEach(function (k) { var nm = PU_F[k][0], have = {}; if (!replace) lib[k].forEach(function (y) { have[y[nm].toLowerCase()] = 1; }); add[k] = got[k].filter(function (x) { return !have[x[nm].toLowerCase()]; }).length; });
            if (L.libFull(replace ? { materials: [], labour: [], equipment: [] } : lib, add)) { window.alert(t('dz_lib_full', { n: L.LIB_MAX.materials })); return; }
            var pc = L.priceChanges(lib, got);   // against the list as it was, before anything is replaced
            L.mergePriceLib(lib, got, replace, L.todayStr());
            if (got.info) lib.lastImport = L.sanitizeLastImport({ label: got.info.label, date: got.info.date || L.todayStr(), count: pc.count, added: pc.added, up: pc.up, down: pc.down, same: pc.same, avg: pc.avg, top: pc.top });
            A.save(); A.renderAll(); A.toast(t('dz_lib_imported', { n: got.materials.length + got.labour.length + got.equipment.length }));
            var un = 0, uc = 0; A.projects().forEach(function (q) { if (q.design) { var mm = L.missingPrices(q.design.boq, q.design.analyses, lib); un += mm.length; uc += L.bulkLinks(mm, lib, 0.8).length; } });
            if (un) setTimeout(function () { A.toast(t('dz_import_unmatched', { n: un, m: uc })); }, 2500);
            if (pc.changes.length || pc.fresh.length) {
              var changed = [];
              pc.changes.concat(pc.fresh).forEach(function (c) { var e = lib[c.kind].filter(function (y) { return String(y[{ materials: 'desc', labour: 'trade', equipment: 'name' }[c.kind]]).toLowerCase().trim() === String(c.name).toLowerCase().trim(); })[0]; if (e) changed.push({ kind: c.kind, entry: e }); });
              if (changed.length) setTimeout(function () { pushPrices(A, changed, got.info ? 'quarter' : 'price'); A.renderAll(); }, 50);
            }
          }
          if (!lib.materials.length && !lib.labour.length && !lib.equipment.length) { apply(true, got); return; }
          function review(replace) { matchPage(A, lib, got, function (g) { apply(replace, g); }); }
          A.actionSheet(t('dz_lib_import'), [
            { label: t('dz_lib_update'), run: function () { review(false); } },
            { label: t('dz_lib_replace'), run: function () { if (window.confirm(t('dz_lib_replace_ask'))) review(true); } }
          ]);
        }).catch(function () { A.toast(t('restore_fail')); });
      };
      rd.readAsArrayBuffer(f);
    });
    inp.click();
  }

  /* --- step 6: document details, sign-off and approval --- */
  var DOCNAME = { boq: 'dz_step_boq', takeoff: 'dz_step_takeoff', bars: 'dz_step_bars' };
  function approvalsStep(body, p, A) {
    var t = A.t, d = p.design, edit = A.canEdit(p);
    back(body, p, A);
    var ex = A.panel(t('dz_export_title'));
    ex.appendChild(A.el('p', 'muted small', t('dz_export_note')));
    var exb = A.btn('📊 ' + t('dz_export'), 'primary', function () { A.exportXlsx(p); }); exb.setAttribute('data-ro', '1');
    ex.appendChild(exb);
    var pdfb = A.btn('🖨 ' + t('dz_print'), '', function () { A.printDesign(p); }); pdfb.setAttribute('data-ro', '1'); ex.appendChild(pdfb);
    if (edit && !A.docOnly(p) && d.docs.boq.status === 'approved' && d.boq.length) ex.appendChild(A.btn(t('dz_use_contract'), '', function () { A.useContract(p); }));
    body.appendChild(ex);
    L.DOC_KEYS.forEach(function (k) {
      var doc = d.docs[k], locked = doc.status === 'approved';
      var pn = A.panel(t(DOCNAME[k]) + ' · ' + doc.no + ' · ' + t('dz_rev') + ' ' + doc.rev);
      pn.appendChild(A.kv(t('dz_status'), (locked ? '🔒 ' : '') + t('dz_s_' + doc.status), locked ? 'pos' : ''));
      if (doc.title) pn.appendChild(A.kv(t('dz_doc_title'), doc.title));
      if (doc.date) pn.appendChild(A.kv(t('date'), doc.date));
      if (doc.purpose) pn.appendChild(A.kv(t('dz_purpose'), doc.purpose));
      [['prep', 'dz_prepared'], ['chk', 'dz_checked'], ['app', 'dz_approved']].forEach(function (x) {
        var s = doc[x[0]];
        pn.appendChild(A.kv(t(x[1]), s.name ? s.name + (s.pos ? ' (' + s.pos + ')' : '') + (s.date ? ' · ' + s.date : '') : '–'));
      });
      if (doc.remarks) pn.appendChild(A.kv(t('dz_remarks'), doc.remarks));
      var pr = L.designProblems(p, k);
      if (!locked && pr.length) pn.appendChild(A.el('div', 'warn', t('dz_err_' + pr[0])));
      if (edit) {
        var row = A.el('div', 'btnrow');
        if (!locked) row.appendChild(A.btn(t('dz_edit_details'), '', function () { editDetails(p, A, k); }));
        if (doc.status === 'draft') row.appendChild(A.btn(t('dz_mark_checked'), '', function () { signOff(p, A, k, 'chk'); }));
        if (!locked) row.appendChild(A.btn(t('dz_approve'), 'primary', function () {
          var pr2 = L.designProblems(p, k);
          if (pr2.length) { A.toast(t('dz_err_' + pr2[0])); return; }
          signOff(p, A, k, 'app');
        }));
        if (locked) row.appendChild(A.btn(t('dz_revise'), 'keep', function () { revise(p, A, k); }));
        if (doc.status === 'checked') row.appendChild(A.btn(t('dz_back_draft'), '', function () { doc.status = 'draft'; A.save(); A.renderAll(); }));
        A.fold(row); pn.appendChild(row);
      }
      body.appendChild(pn);
    });
  }
  function editDetails(p, A, k) {
    var t = A.t, doc = p.design.docs[k];
    A.openForm({
      title: t(DOCNAME[k]),
      fields: [
        { key: 'title', label: t('dz_doc_title'), type: 'text', value: doc.title, max: 120 },
        { key: 'no', label: t('dz_doc_no'), type: 'text', value: doc.no, max: 30, required: true },
        { key: 'rev', label: t('dz_rev'), type: 'text', value: doc.rev, max: 6, required: true },
        { key: 'date', label: t('date'), type: 'date', value: doc.date },
        { key: 'purpose', label: t('dz_purpose'), type: 'text', value: doc.purpose, max: 200 },
        { key: 'remarks', label: t('dz_remarks'), type: 'text', value: doc.remarks, max: 500 },
        { key: 'pname', label: t('dz_prepared') + ' – ' + t('dz_name'), type: 'text', value: doc.prep.name, max: 60 },
        { key: 'ppos', label: t('dz_prepared') + ' – ' + t('dz_position'), type: 'text', value: doc.prep.pos, max: 60 },
        { key: 'pdate', label: t('dz_prepared') + ' – ' + t('date'), type: 'date', value: doc.prep.date }
      ],
      onSubmit: function (v) {
        doc.title = v.title; doc.no = v.no; doc.rev = v.rev; doc.date = v.date; doc.purpose = v.purpose; doc.remarks = v.remarks;
        doc.prep = { name: v.pname, pos: v.ppos, date: v.pdate };
        p.design = L.sanitizeDesign(p.design);
        A.save(); A.renderAll(); return null;
      }
    });
  }
  function signOff(p, A, k, who) {
    var t = A.t, doc = p.design.docs[k], cur = doc[who];
    A.openForm({
      title: t(DOCNAME[k]) + ' – ' + t(who === 'app' ? 'dz_approve' : 'dz_mark_checked'),
      fields: [
        { key: 'name', label: t('dz_name'), type: 'text', value: cur.name, max: 60, required: true },
        { key: 'pos', label: t('dz_position'), type: 'text', value: cur.pos, max: 60 },
        { key: 'date', label: t('date'), type: 'date', value: cur.date || L.todayStr(), required: true },
        { type: 'note', text: t(who === 'app' ? 'dz_approve_note' : 'dz_check_note') }
      ],
      onSubmit: function (v) {
        if (who === 'app' && L.designProblems(p, k).length) return t('dz_err_' + L.designProblems(p, k)[0]);
        doc[who] = { name: v.name, pos: v.pos, date: v.date };
        doc.status = who === 'app' ? 'approved' : 'checked';
        if (who === 'app' && !doc.date) doc.date = v.date;
        A.save(); A.renderAll(); return null;
      }
    });
  }
  function revise(p, A, k) {
    var t = A.t, doc = p.design.docs[k], nr = L.nextRev(doc.rev);
    if (!window.confirm(t('dz_revise_ask', { r: nr }))) return;
    doc.rev = nr; doc.status = 'draft'; doc.date = L.todayStr();
    doc.chk = { name: '', pos: '', date: '' }; doc.app = { name: '', pos: '', date: '' };
    A.save(); A.renderAll();
  }

  /* --- steps 3 and 4: the existing takeoff and bar-schedule editors, handed the design lines --- */
  function measureStep(body, p, A, k) {
    var t = A.t, d = p.design, bars = k === 'bars', lines = bars ? d.bars : d.takeoff, C = bars ? window.CPBARC : window.CPQTO;
    back(body, p, A);
    if (L.designLocked(p, k)) body.appendChild(A.el('div', 'warn', t('dz_locked')));
    var pn = A.panel(t('dz_step_' + k));
    pn.appendChild(A.kv(t('dz_n_lines_lbl'), String(lines.length)));
    var items = d.boq.filter(L.isItemRow);
    if (!items.length) pn.appendChild(A.el('div', 'warn', t('dz_need_boq')));
    var go2 = A.btn((bars ? '🔩 ' : '📐 ') + t(bars ? 'dz_open_bars' : 'dz_open_take'), 'primary', function () { if (bars) A.openBars(p); else A.openTakeoff(p); });
    go2.setAttribute('data-ro', '1');
    if (items.length) pn.appendChild(go2);
    body.appendChild(pn);
    var v = A.view(p), done = [];
    items.forEach(function (it) {
      var q = 0; try { q = bars ? Number(C.totalFor(v, it)) || 0 : Number(C.totals(v)[C.itemKey(it)]) || 0; } catch (e) { q = 0; }
      if (!q) return;
      done.push([it, q]);
    });
    if (!done.length) return;
    var list = A.panel(t('dz_measured'));
    done.forEach(function (x) {
      var r = A.el('div', 'boqrow');
      r.appendChild(A.el('div', 'title', (x[0].no ? x[0].no + '  ' : '') + x[0].desc));
      r.appendChild(A.el('div', 'detail', (bars ? t('dz_bars_kg', { n: x[1].toLocaleString(undefined, { maximumFractionDigits: 3 }), u: x[0].unit }) : t('dz_take_qty', { n: x[1].toLocaleString(undefined, { maximumFractionDigits: 4 }), u: x[0].unit, b: x[0].qty }))));
      list.appendChild(r);
    });
    body.appendChild(list);
  }

  /* the rate field's "From rate analysis library": choose a built-in (or your own) analysis for this BoQ item. It becomes the item's analysis
     (an old one is replaced after asking) and, when every price in it is filled, its rate goes into the field. */
  function pickRateAnalysis(p, A, it, desc, done) {
    var t = A.t, lib = libOf(p, A), all = A.tpls().map(function (x) { return { tpl: x, own: true }; }).concat(builtinLib().map(function (x) { return { tpl: x, own: false }; }));
    var par = {}; try { par = L.boqParents ? L.boqParents(p.design.boq) : {}; } catch (e) { par = {}; }
    var full = (par[it.id] ? par[it.id] + ' ' : '') + desc;
    all.forEach(function (x) {
      var s = Math.max.apply(null, L.tplNames(x.tpl).map(function (n) { return L.workFactor(full, n) * Math.max(L.descSimilarity(desc, n), L.descSimilarity(full, n)); }));
      x.area = L.pieceArea ? L.pieceArea(x.tpl, it, par[it.id]) : 0; x.sized = x.area > 0; x.base = s + (x.own ? 0.02 : x.tpl.level === 1 ? 0.01 : 0);
    });
    /* a door or window counted in pieces with no size in the wording: the size typed here turns the M² analysis into one per piece */
    var typed = 0;
    function rank() {
      all.forEach(function (x) {
        if (!x.sized) x.area = x.tpl.piece && L.unitKey(it.unit) === 'no' ? typed : 0;
        x.same = !x.tpl.unit || !it.unit || L.unitKey(x.tpl.unit) === L.unitKey(it.unit) || x.area > 0; x.score = x.base + (x.same ? 0.05 : 0);
      });
      all.sort(function (a, b) { return b.score - a.score; });
    }
    rank();
    var ov = A.el('div', 'overlay open sheetov'), md = A.el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    md.appendChild(A.el('h2', null, t('dz_rate_from_lib')));
    md.appendChild(A.el('p', 'muted small', t('dz_rate_from_lib_hint', { u: it.unit || '—' })));
    var q = document.createElement('input'); q.type = 'search'; q.placeholder = t('dz_rate_from_lib_search'); q.className = 'searchbox'; md.appendChild(q);
    if (L.unitKey(it.unit) === 'no' && all.some(function (x) { return x.tpl.piece && !x.sized && x.base > 0.1; })) {
      var sz = A.el('div', 'piecesize'), wi = document.createElement('input'), hi = document.createElement('input');
      [[wi, 'dz_piece_w'], [hi, 'dz_piece_h']].forEach(function (z) { z[0].type = 'number'; z[0].min = '0'; z[0].step = 'any'; z[0].setAttribute('inputmode', 'decimal'); z[0].placeholder = t(z[1]); z[0].setAttribute('aria-label', t(z[1])); z[0].addEventListener('input', function () { typed = L.sizeArea((parseFloat(wi.value) || 0) + ' x ' + (parseFloat(hi.value) || 0) + ' m'); rank(); draw(); }); });
      sz.appendChild(A.el('span', 'muted small', t('dz_piece_size'))); sz.appendChild(wi); sz.appendChild(hi); md.appendChild(sz);
    }
    var box = A.el('div', 'importlist'); md.appendChild(box);
    function use(x) {
      if (it.id && anOf(p, it.id) && !window.confirm(t('dz_rate_from_lib_replace'))) return;
      var an = L.analysisFromTemplate(x.tpl, it.id || 1, lib, x.area);
      close(); done({ an: an, tpl: x.tpl, area: x.area || 0 });
    }
    function draw() {
      box.textContent = '';
      var w = q.value.trim().toLowerCase(), look = L.finder(w), list = all.filter(function (x) { return w ? look(L.tplSearch(x.tpl)) : x.same; }).slice(0, w ? 80 : 30);
      if (!list.length) box.appendChild(A.el('p', 'muted small', t('dz_tpl_none')));
      list.forEach(function (x) {
        var c = L.analysisCalc(L.analysisFromTemplate(x.tpl, 1, lib, x.area)), u = x.area ? it.unit : x.tpl.unit, r = A.el('div', 'improw col');
        r.appendChild(A.el('div', 'title', L.tplTitle(x.tpl).slice(0, 160)));
        /* the wording of the BoQ it was made for, to be sure it is the same work */
        if (x.tpl.title && x.tpl.title !== x.tpl.name) r.appendChild(A.el('div', 'small muted', x.tpl.name.length > 110 ? x.tpl.name.slice(0, 110) + '…' : x.tpl.name));
        r.appendChild(A.el('div', 'detail', (u || '—') + ' · ' + (x.own ? t('dz_rate_from_lib_mine') : (x.tpl.cat || t('dz_builtin'))) + ' · ' + (c.ok ? A.money(c.total) + ' / ' + (u || '') : '⚠ ' + t('dz_an_incomplete')) + (x.same ? '' : ' · ⚠ ' + t('dz_rate_from_lib_unit'))));
        r.addEventListener('click', function () { use(x); }); box.appendChild(r);
      });
    }
    q.addEventListener('input', draw); draw();
    md.appendChild(A.btn(t('close'), 'block', close));
    ov.appendChild(md); document.body.appendChild(ov);
  }
  function editRow(p, A, it, pos) {
    var t = A.t, d = p.design, isNew = !it;
    var x = it || { no: '', desc: '', unit: '', qty: '', rate: '' };
    var SHOW_NO = { key: 'kind', values: ['item', 'note'] }, SHOW_ITEM = { key: 'kind', values: ['item'] };
    /* an analysis chosen from the library waits here until Save; nothing changes before that */
    var pending = null;
    function draft(get) { return { id: it ? it.id : 0, unit: get('unit').trim(), desc: get('desc').trim(), qty: parseFloat(get('qty')) || 0 }; }
    function rateStatus(box, get, set) {
      var an = pending ? pending.an : it ? anOf(p, it.id) : null, rate = parseFloat(get('rate')) || 0, st = L.rateState(an, rate), qty = parseFloat(get('qty')) || 0;
      var bad = st.state === 'differs' || st.state === 'incomplete';
      box.appendChild(A.el('div', bad ? 'warn' : 'muted small', t('dz_rs_' + st.state, { r: A.money(st.total) })));
      if (pending) box.appendChild(A.el('div', 'muted small', t('dz_rs_pending', { n: L.tplTitle(pending.tpl).slice(0, 120) })));
      if (qty > 0 && rate > 0) box.appendChild(A.el('div', 'muted small', t('dz_rs_amount', { a: A.money(L.itemAmount({ qty: qty, rate: rate })) })));
      var row = A.el('div', 'btnrow');
      function add(label, fn) { var b = A.btn(label, '', fn); b.type = 'button'; row.appendChild(b); }
      if (st.state === 'differs' || st.state === 'empty') add(t('dz_rs_use'), function () { set('rate', st.total); });
      if (!pending && an) add(t('dz_rs_open'), function () {
        var now = draft(get), changed = now.unit !== String(it.unit || '') || now.desc !== String(it.desc || '') || now.qty !== (Number(it.qty) || 0) || rate !== (Number(it.rate) || 0);
        if (changed && !window.confirm(t('dz_rs_discard'))) return;
        A.closeForm(); var w = rv(p); w.tab = 'an'; w.item = it.id; go(p, 'rates', A);
      });
      if (row.firstChild) box.appendChild(row);
    }
    A.openForm({
      title: isNew ? t('add_row') : t('edit_item'),
      fields: [
        { key: 'kind', label: t('row_type'), type: 'select', value: isNew ? 'item' : A.rowKind(it), options: [
          { value: 'item', label: t('rt_item') }, { value: 'note', label: t('rt_note') }, { value: 'line', label: t('rt_line') },
          { value: 'sum', label: t('rt_sum') }, { value: 'group', label: t('rt_group') }] },
        { key: 'no', label: t('item_no'), type: 'text', value: x.no, max: 20, showFor: SHOW_NO },
        { key: 'desc', label: t('item_desc'), type: 'text', value: x.desc, max: 120 },
        { key: 'unit', label: t('unit'), type: 'text', value: x.unit, max: 12, showFor: SHOW_ITEM },
        { key: 'qty', label: t('qty'), type: 'number', min: 0, value: x.qty || '', showFor: SHOW_ITEM },
        { key: 'rate', label: t('rate'), type: 'number', min: 0, value: x.rate || '', showFor: SHOW_ITEM },
        { type: 'live', render: rateStatus, showFor: SHOW_ITEM },
        { type: 'action', label: '📚 ' + t('dz_rate_from_lib'), cls: 'block', showFor: SHOW_ITEM, run: function (get, set, refresh) {
          var dr = draft(get);
          pickRateAnalysis(p, A, dr, dr.desc, function (pick) {
            pending = pick; pending.unit = dr.unit;
            var c = L.analysisCalc(pick.an);
            if (c.ok) set('rate', Math.round(c.total * 100) / 100); else A.toast(t('dz_rate_from_lib_nop'));
            refresh();
          });
        } },
        { type: 'note', text: t('dz_rate_optional'), showFor: SHOW_ITEM }
      ].concat((d.blocks || []).length ? [{ key: 'blk', label: t('block'), type: 'select', value: it ? it.blk || '' : '', options: [{ value: '', label: '—' }].concat(d.blocks.map(function (b) { return { value: b.id, label: b.name }; })) }] : []),
      onSubmit: function (v) {
        var desc = v.desc;
        if (v.kind === 'sum' && !desc) desc = L.SUM_DEFAULT;
        if (!desc) return t('required');
        var f = { id: it ? it.id : 0, desc: desc, no: '', unit: '', qty: 0, rate: 0, done: 0 };
        if (v.kind === 'item' || v.kind === 'note') f.no = v.no;
        if (v.kind === 'item') { f.unit = v.unit; f.qty = v.qty; f.rate = v.rate; }
        if (v.kind === 'line' || v.kind === 'sum' || v.kind === 'group') f.kind = v.kind;
        if (v.blk && (d.blocks || []).some(function (b) { return b.id === v.blk; })) f.blk = v.blk;
        var ni = L.sanitizeBoqItem(f);
        if (!ni) return t('required');
        var use = pending && v.kind === 'item' ? pending : null;
        if (use && (use.unit !== v.unit || (use.area && Math.abs(L.pieceArea(use.tpl, ni, '') - use.area) > 1e-9 && L.sizeArea(ni.desc)))) return t('dz_rs_changed');
        if (isNew && d.boq.length >= 3000) return t('required');
        if (use) A.checkpoint(p, t('rp_apply_lib'));
        if (isNew) {
          d.boq.push(ni);
        } else {
          var at = d.boq.indexOf(it); if (at >= 0) d.boq[at] = ni;
        }
        if (use) {
          d.analyses = d.analyses.filter(function (an) { return an.itemId !== ni.id; });
          use.an.itemId = ni.id; d.analyses.push(use.an);
        }
        var mine = v.kind === 'item' ? anOf(p, ni.id) : null;
        if (mine && L.rateState(mine, ni.rate).state === 'match') mine.applied = ni.rate;
        A.save(); A.renderAll(); return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('cf_delete_row', { name: (it.no ? it.no + ' ' : '') + it.desc }))) return false;
        d.boq = d.boq.filter(function (a) { return a.id !== it.id; });
        d.analyses = d.analyses.filter(function (z) { return z.itemId !== it.id; });   // its analysis goes with it
        A.save(); A.renderAll(); return true;
      }
    });
  }

  /* the existing Excel/CSV BoQ import works on anything with .boq, so the design BoQ is handed over as such a stand-in */
  function importInto(p, A) {
    var d = p.design;
    var facade = { name: p.name, boqLines: 2, isDesign: true };
    Object.defineProperty(facade, 'boq', {
      get: function () { return d.boq; },
      set: function (v) { d.boq = (v || []).map(function (i) { var c = L.sanitizeBoqItem(i); if (c) { c.done = 0; delete c.hist; } return c; }).filter(Boolean); }
    });
    Object.defineProperty(facade, 'blocks', { get: function () { return d.blocks || []; }, set: function (v) { d.blocks = v || []; } });
    A.importBoq(facade);
  }
  function copyFromBoq(p, A) {
    var t = A.t, d = p.design;
    function add(replace, withQty, withRate) {
      var src = JSON.parse(JSON.stringify(p.boq)).map(function (i) {
        i.id = L.newId(); i.done = 0; delete i.hist;
        if (L.isItemRow(i)) { if (!withQty) i.qty = 0; if (!withRate) i.rate = 0; }
        return i;
      });
      d.blocks = L.mergeBlocks(replace ? [] : d.blocks, JSON.parse(JSON.stringify(p.blocks || [])), src);
      d.boq = (replace ? src : d.boq.concat(src)).slice(0, 3000);
      d.boq = L.sanitizeDesign({ boq: d.boq, blocks: d.blocks }).boq;
      A.save(); A.renderAll(); A.toast(t('dz_copied', { n: src.length }));
    }
    function ask(replace) {
      A.openForm({
        title: t('dz_copy_boq'),
        fields: [
          { key: 'qty', label: t('dz_imp_qty'), type: 'select', value: '1', options: [{ value: '1', label: t('dz_imp_yes') }, { value: '0', label: t('dz_imp_no') }] },
          { key: 'rate', label: t('dz_imp_rate'), type: 'select', value: '1', options: [{ value: '1', label: t('dz_imp_yes') }, { value: '0', label: t('dz_imp_no') }] }
        ],
        onSubmit: function (v) {
          var wq = v.qty === '1', wr = v.rate === '1';
          if (!wq && !wr) return t('dz_imp_one');
          if (replace && d.boq.length && !window.confirm(t('dz_copy_replace_ask', { n: d.boq.length }))) return t('cancel');
          add(replace, wq, wr); return null;
        }
      });
    }
    if (!d.boq.length) { ask(true); return; }
    A.actionSheet(t('dz_copy_boq'), [
      { label: t('dz_copy_replace'), run: function () { ask(true); } },
      { label: t('dz_copy_add'), run: function () { ask(false); } }
    ]);
  }

  /* the spaces: price library page, the list of all documents, and opening a step directly */
  /* Libraries: the prices and the analyses, also when there is no project yet */
  var libSec = 'prices';
  function library(body, A) {
    var seg = A.el('div', 'seg pufit libsec');
    [['prices', 'dz_lib_title'], ['an', 'dz_libs_an']].forEach(function (x) { var b = A.btn(A.t(x[1]), libSec === x[0] ? 'active' : '', function () { libSec = x[0]; A.renderAll(); window.scrollTo(0, 0); }); b.setAttribute('data-ro', '1'); seg.appendChild(b); });
    body.appendChild(seg);
    if (libSec === 'an') tplPage(body, null, A); else libPage(body, null, A);
  }
  function documents(body, A, projects, openDoc) {
    var t = A.t, any = false, NAME = { boq: t('dz_step_boq'), takeoff: t('dz_step_takeoff'), bars: t('dz_step_bars') };
    var rows = [];
    projects.forEach(function (p) { L.DOC_KEYS.forEach(function (k) { rows.push({ p: p, k: k, d: p.design.docs[k] }); }); });
    var pn = A.panel(t('sp_docs'));
    pn.appendChild(A.kv(t('sp_docs_approved'), rows.filter(function (r) { return r.d.status === 'approved'; }).length + ' / ' + rows.length));
    body.appendChild(pn);
    if (!rows.length) { body.appendChild(A.el('p', 'empty', t('sp_docs_empty'))); return; }
    projects.forEach(function (p) {
      var box = A.panel(p.name);
      L.DOC_KEYS.forEach(function (k) {
        var x = p.design.docs[k], r = A.el('div', 'boqrow');
        r.appendChild(A.el('div', 'title', NAME[k] + '  ' + x.no + ' · ' + t('dz_rev') + ' ' + x.rev));
        r.appendChild(A.el('div', 'detail', t('dz_s_' + x.status) + (x.date ? ' · ' + x.date : '')));
        r.tabIndex = 0; r.setAttribute('role', 'button'); r.addEventListener('click', function () { openDoc(p, k); });
        box.appendChild(r);
      });
      body.appendChild(box);
    });
  }
  /* the page inside Design documents or Rates, for the Back button: which step, tab and analysis is open, and how deep it is */
  function spot(id, steps) {
    var k = steps ? view[id] || '' : 'rates', v = k === 'rates' ? rv({ id: id }) : { tab: '', item: 0, blk: '' };
    var sub = v.item || (v.tab && ['an', 'tpl', 'lib'].indexOf(v.tab) < 0);
    return { steps: steps, step: k, tab: v.tab, item: v.item, blk: v.blk || '', deep: (k ? 1 : 0) + (sub ? 1 : 0), key: [k, v.tab, v.item || '', v.blk || ''].join('/') };
  }
  function setSpot(id, s) {
    if (s.steps) view[id] = s.step;
    if (s.step === 'rates') { var v = rv({ id: id }); v.tab = s.tab; v.item = s.item; v.blk = s.blk; }
  }
  function openStep(id, k) { view[id] = k; if (k === 'rates') rv({ id: id }).item = 0; }
  window.CBDesignUI = { render: render, contractRates: contractRatesPage, ratesOf: ratesOf, total: total, reset: function (id) { delete view[id]; }, library: library, documents: documents, openStep: openStep, spot: spot, setSpot: setSpot };
})();
