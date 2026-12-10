/* New project from a template: a full-screen wizard in three steps (template, sections and items, review) and a closing "ready" screen.
   Sections fold open into groups and single items that can be ticked or cleared. Used by app.js. */
(function () {
  'use strict';
  var L = window.CBLogic, ov = null;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function txt(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /* the groups of one section: a group starts at each numbered line, and an extra (fire fighting, lift...) is a group of its own */
  function groupsOf(T, secId, extraName) {
    var groups = [], cur = null;
    T.rows.forEach(function (r, n) {
      if (r[5] !== secId) return;
      var ex = r[6] || '';
      if (!cur || r[0] === 'l' && !ex && cur.ex === '' && cur.items.length || ex !== cur.ex) { cur = { title: '', ex: ex, items: [] }; groups.push(cur); }
      if (r[0] === 'l' && !cur.title) cur.title = r[2].replace(/^\d+\.\s*/, '');
      if (r[0] === 'i') cur.items.push(n);
    });
    return groups.filter(function (g) { return g.items.length; }).map(function (g) {
      if (g.ex) g.title = extraName(g.ex);
      else if (!g.title) g.title = '';
      return g;
    });
  }

  function open(o) {
    var t = o.t, TL = (o.templates || [o.template]).slice(), T = TL[0], ST = { step: 1, start: 'standard', name: '', zone: o.zone || '', picks: null, openSec: {}, openGrp: {}, qty: {}, openQ: {} };
    var secs = [];
    /* a heading above the first section of each division (A. Substructure, B. Superstructure), when the template has divisions */
    function divHead(s, i) {
      if (!s.div || (i > 0 && secs[i - 1].div === s.div)) return null;
      var d = (T.divisions || []).filter(function (x) { return x[0] === s.div; })[0];
      return el('div', 'tpw-lab tpw-div', s.div + '. ' + (d ? d[1] : ''));
    }
    function extraName(id) { var x = T.extras.filter(function (e) { return e[0] === id; })[0]; return x ? x[1] + ' (' + t('tp_extra') + ')' : id; }
    /* choose the template: its sections, groups and the default ticks (every section but the ones marked off, and none of the extras) */
    function use(tpl) {
      T = tpl; ST.openSec = {}; ST.openGrp = {}; ST.qty = {}; ST.openQ = {};
      secs = T.sections.map(function (s) { return { id: s[0], name: s[1], hint: s[2], div: s[3] || '', groups: null }; });
      secs.forEach(function (s) { s.groups = groupsOf(T, s.id, extraName); s.idx = []; s.groups.forEach(function (g) { s.idx = s.idx.concat(g.items); }); });
      ST.picks = T.rows.map(function (r) { return r[0] === 'i' && T.off.indexOf(r[5]) < 0 && !r[6]; });
    }
    use(T);

    function count(list) { var n = 0; list.forEach(function (i) { if (ST.picks[i]) n++; }); return n; }
    function state(list) { var n = count(list); return n === 0 ? 'none' : n === list.length ? 'all' : 'some'; }
    function setAll(list, on) { list.forEach(function (i) { ST.picks[i] = on; }); }
    function total() { return count(secs.reduce(function (a, s) { return a.concat(s.idx); }, [])); }

    ov = el('div', 'tpw'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    var head = el('div', 'tpw-head'), back = el('button', 'tpw-iconbtn', '‹'), ttl = el('div', 'tpw-ttl'), h1 = el('div', 'tpw-h1', t('tp_new')), h2 = el('div', 'tpw-h2');
    back.type = 'button'; back.setAttribute('aria-label', t('tp_back'));
    ttl.appendChild(h1); ttl.appendChild(h2); head.appendChild(back); head.appendChild(ttl);
    var body = el('div', 'tpw-body'), foot = el('div', 'tpw-foot'), bBack = el('button', 'tpw-btn', t('tp_back')), bNext = el('button', 'tpw-btn primary');
    bBack.type = 'button'; bNext.type = 'button'; foot.appendChild(bBack); foot.appendChild(bNext);
    ov.appendChild(head); ov.appendChild(body); ov.appendChild(foot);
    document.body.appendChild(ov);

    function close() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); ov = null; document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape' && ST.step < 5) go(ST.step - 1); }
    document.addEventListener('keydown', onKey);

    function box(st) { var b = el('span', 'tpw-box ' + st); b.setAttribute('aria-hidden', 'true'); b.textContent = st === 'all' ? '✓' : st === 'some' ? '–' : ''; return b; }
    function card(selected, kids) { var c = el('div', 'tpw-card' + (selected ? ' on' : '')); kids.forEach(function (k) { c.appendChild(k); }); return c; }
    function two(title, sub) { var d = el('div', 'tpw-two'); d.appendChild(el('div', 'tpw-t', title)); if (sub) d.appendChild(el('div', 'tpw-s', sub)); return d; }
    function field(label, value, onInput, ph) {
      var w = el('label', 'tpw-field'), i = el('input'); w.appendChild(el('span', null, label)); i.type = 'text'; i.value = value; i.maxLength = 80; if (ph) i.placeholder = ph;
      i.addEventListener('input', function () { onInput(i.value); }); w.appendChild(i); return w;
    }

    function step1() {
      body.appendChild(el('div', 'tpw-lab', t('tp_start')));
      TL.forEach(function (tp) {
        var on = ST.start === 'standard' && T === tp, b = el('button', 'tpw-card tpw-pick' + (on ? ' on' : '')), n = tp.rows.filter(function (r) { return r[0] === 'i'; }).length;
        b.type = 'button'; b.setAttribute('aria-pressed', on);
        b.appendChild(two(tp.name, tp.user ? t('tp_user_sub', { n: n, d: tp.created || '' }) : t('tp_building_sub', { n: n })));
        b.addEventListener('click', function () { ST.start = 'standard'; if (T !== tp) use(tp); draw(); });
        body.appendChild(b);
        if (tp.user && o.onDeleteTemplate) {
          var del = el('button', 'tpw-btn small', t('tp_tpl_del')); del.type = 'button'; del.style.cssText = 'flex:none;width:auto;min-height:36px;margin:-4px 0 10px auto;padding:0 14px;display:block';
          del.addEventListener('click', function () {
            if (!window.confirm(t('tp_tpl_del_ask', { name: tp.name }))) return;
            o.onDeleteTemplate(tp.id); TL.splice(TL.indexOf(tp), 1);
            if (T === tp) use(TL[0]);
            draw();
          });
          body.appendChild(del);
        }
      });
      var b2 = el('button', 'tpw-card tpw-pick' + (ST.start === 'empty' ? ' on' : '')); b2.type = 'button'; b2.setAttribute('aria-pressed', ST.start === 'empty');
      b2.appendChild(two(t('tp_empty'), t('tp_empty_sub')));
      b2.addEventListener('click', function () { ST.start = 'empty'; draw(); });
      body.appendChild(b2);
      body.appendChild(el('p', 'tpw-note', t('tp_save_hint')));
      body.appendChild(field(t('tp_name'), ST.name, function (v) { ST.name = v; }));
      body.appendChild(field(t('tp_zone'), ST.zone, function (v) { ST.zone = v; }));
      body.appendChild(el('p', 'tpw-note', t('tp_zone_note')));
    }

    function itemRow(i) {
      var r = T.rows[i], row = el('label', 'tpw-item'), cb = el('input'), main = el('span', 'tpw-itxt');
      cb.type = 'checkbox'; cb.checked = !!ST.picks[i];
      cb.addEventListener('change', function () { ST.picks[i] = cb.checked; draw(true); });
      main.appendChild(el('span', 'tpw-ino', r[1] || '')); main.appendChild(el('span', 'tpw-idesc', r[2])); main.appendChild(el('span', 'tpw-iunit', r[3]));
      row.appendChild(cb); row.appendChild(main); return row;
    }
    function step2() {
      body.appendChild(el('p', 'tpw-lab', t('tp_choose')));
      secs.forEach(function (s, si) {
        var dh = divHead(s, si); if (dh) body.appendChild(dh);
        var st = state(s.idx), c = el('div', 'tpw-card sec' + (st !== 'none' ? ' on' : '')), top = el('div', 'tpw-sectop');
        var tick = el('button', 'tpw-tick'); tick.type = 'button'; tick.setAttribute('aria-label', s.name); tick.setAttribute('aria-pressed', st === 'all' ? 'true' : st === 'some' ? 'mixed' : 'false');
        tick.appendChild(box(st)); tick.addEventListener('click', function () { setAll(s.idx, st !== 'all'); draw(true); });
        var nm = el('button', 'tpw-secname'); nm.type = 'button'; nm.setAttribute('aria-expanded', !!ST.openSec[s.id]);
        nm.appendChild(two(s.name, s.hint));
        var n = el('span', 'tpw-count', count(s.idx) + ' / ' + s.idx.length), chev = el('span', 'tpw-chev', ST.openSec[s.id] ? '▴' : '▾');
        nm.appendChild(n); nm.appendChild(chev);
        nm.addEventListener('click', function () { ST.openSec[s.id] = !ST.openSec[s.id]; draw(true); });
        top.appendChild(tick); top.appendChild(nm); c.appendChild(top);
        if (ST.openSec[s.id]) {
          var lst = el('div', 'tpw-groups');
          s.groups.forEach(function (g, gi) {
            var key = s.id + ':' + gi, gs = state(g.items), gh = el('div', 'tpw-grp'), gt = el('button', 'tpw-tick small'), gn = el('button', 'tpw-grpname');
            gt.type = 'button'; gt.setAttribute('aria-label', g.title || s.name); gt.setAttribute('aria-pressed', gs === 'all' ? 'true' : gs === 'some' ? 'mixed' : 'false');
            gt.appendChild(box(gs)); gt.addEventListener('click', function () { setAll(g.items, gs !== 'all'); draw(true); });
            gn.type = 'button'; gn.setAttribute('aria-expanded', !!ST.openGrp[key]);
            gn.appendChild(el('span', 'tpw-gtitle', g.title || s.name)); gn.appendChild(el('span', 'tpw-count', count(g.items) + ' / ' + g.items.length)); gn.appendChild(el('span', 'tpw-chev', ST.openGrp[key] ? '▴' : '▾'));
            gn.addEventListener('click', function () { ST.openGrp[key] = !ST.openGrp[key]; draw(true); });
            gh.appendChild(gt); gh.appendChild(gn); lst.appendChild(gh);
            if (ST.openGrp[key]) { var items = el('div', 'tpw-items'); g.items.forEach(function (i) { items.appendChild(itemRow(i)); }); lst.appendChild(items); }
          });
          c.appendChild(lst);
        }
        body.appendChild(c);
      });
    }

    /* quantities (optional): the ticked items by section; a blank box means 0 and the quantity is entered later in the BoQ */
    function step3() {
      body.appendChild(el('p', 'tpw-lab', t('tp_qty_note')));
      secs.forEach(function (s, si) {
        var list = s.idx.filter(function (i) { return ST.picks[i]; });
        if (!list.length) return;
        var dh = divHead(s, si); if (dh) body.appendChild(dh);
        var filled = list.filter(function (i) { return Number(ST.qty[i]) > 0; }).length;
        var c = el('div', 'tpw-card sec on'), nm = el('button', 'tpw-secname');
        nm.type = 'button'; nm.setAttribute('aria-expanded', !!ST.openQ[s.id]);
        nm.appendChild(two(s.name, s.hint)); nm.appendChild(el('span', 'tpw-count', filled + ' / ' + list.length)); nm.appendChild(el('span', 'tpw-chev', ST.openQ[s.id] ? '▴' : '▾'));
        nm.addEventListener('click', function () { ST.openQ[s.id] = !ST.openQ[s.id]; draw(true); });
        c.appendChild(nm);
        if (ST.openQ[s.id]) {
          var lst = el('div', 'tpw-items');
          list.forEach(function (i) {
            var r = T.rows[i], row = el('label', 'tpw-item'), inp = el('input'), main = el('span', 'tpw-itxt');
            inp.type = 'text'; inp.inputMode = 'decimal'; inp.className = 'tpw-qty'; inp.value = ST.qty[i] != null ? ST.qty[i] : ''; inp.setAttribute('aria-label', (r[1] || '') + ' ' + r[2]);
            inp.addEventListener('input', function () { ST.qty[i] = inp.value.replace(',', '.'); });
            main.appendChild(el('span', 'tpw-ino', r[1] || '')); main.appendChild(el('span', 'tpw-idesc', r[2])); main.appendChild(el('span', 'tpw-iunit', r[3]));
            row.appendChild(main); row.appendChild(inp); lst.appendChild(row);
          });
          c.appendChild(lst);
        }
        body.appendChild(c);
      });
    }

    function asBlocks() { return ST.blocks === undefined ? !!T.blocks : !!ST.blocks; }
    function step4() {
      var nsec = secs.filter(function (s) { return count(s.idx) > 0; }).length, n = ST.start === 'standard' ? total() : 0;
      var c = el('div', 'tpw-card sum');
      c.appendChild(el('div', 'tpw-t big', ST.name.trim()));
      [[t('tp_tpl'), ST.start === 'standard' ? T.name : t('tp_empty')], [t('tp_zone'), ST.zone.trim() || '–']]
        .concat(ST.start === 'standard' ? [[t('tp_sections_n'), nsec + ' / ' + secs.length], [t('tp_items_n'), String(n)]] : [])
        .forEach(function (kv) { var r = el('div', 'tpw-kv'); r.appendChild(el('span', null, kv[0])); r.appendChild(el('b', null, kv[1])); c.appendChild(r); });
      body.appendChild(c);
      if (ST.start === 'standard' && secs.length > 1 && o.docs) {
        var bl = el('label', 'tpw-check'), cb = el('input'); cb.type = 'checkbox'; cb.checked = asBlocks();
        cb.addEventListener('change', function () { ST.blocks = cb.checked; });
        bl.appendChild(cb); bl.appendChild(el('span', null, ' ' + t('tp_blocks'))); body.appendChild(bl);
        body.appendChild(el('p', 'tpw-note', t('tp_blocks_note')));
      }
      var nx = el('div', 'tpw-card next'); nx.appendChild(el('div', 'tpw-t', t('tp_next_title')));
      (ST.start === 'standard' ? (o.docs ? ['tp_nd1', 'tp_nd2', 'tp_nd3'] : ['tp_n1', 'tp_n2', 'tp_n3']) : [o.docs ? 'tp_nd0' : 'tp_n0']).forEach(function (k) { nx.appendChild(el('div', 'tpw-s dark', t(k))); });
      body.appendChild(nx);
      body.appendChild(el('p', 'tpw-note', t('tp_n_note')));
    }
    function step5() {
      var c = el('div', 'tpw-card sum'); c.appendChild(el('div', 'tpw-t big', t('tp_ready', { name: ST.name.trim() })));
      c.appendChild(el('div', 'tpw-s dark', ST.start === 'standard' ? t(o.docs ? 'tp_ready_note_d' : 'tp_ready_note', { n: ST.made }) : t(o.docs ? 'tp_ready_empty_d' : 'tp_ready_empty')));
      body.appendChild(c);
    }

    function validate() {
      if (ST.step === 1 && !ST.name.trim()) { toast(t('tp_name_req')); return false; }
      if (ST.step === 2 && ST.start === 'standard' && !total()) { toast(t('tp_none')); return false; }
      return true;
    }
    function toast(m) { if (o.toast) o.toast(m); }
    function go(n) {
      if (n < 1) { close(); return; }
      if ((n === 2 || n === 3) && ST.start === 'empty') n = ST.step === 4 ? 1 : 4;   // an empty project has no sections or quantities to choose
      ST.step = n; draw();
    }
    function draw(keep) {
      var y = keep ? body.scrollTop : 0;
      body.textContent = '';
      var names = ['', t('tp_s1'), t('tp_s2'), t('tp_sq'), t('tp_s3'), ''];
      h2.textContent = ST.step < 5 ? t('tp_step', { n: ST.step, what: names[ST.step] }) : t('tp_done');
      back.hidden = ST.step === 5; bBack.hidden = ST.step < 2 || ST.step === 5;
      bNext.textContent = ST.step === 4 ? t('tp_create') : ST.step === 5 ? t('tp_open') : t('tp_next');
      [null, step1, step2, step3, step4, step5][ST.step]();
      body.scrollTop = y;
    }
    back.addEventListener('click', function () { go(ST.step - 1); });
    bBack.addEventListener('click', function () { go(ST.step - 1); });
    bNext.addEventListener('click', function () {
      if (ST.step === 5) { close(); if (o.onOpen) o.onOpen(); return; }
      if (!validate()) return;
      if (ST.step === 1) { go(ST.start === 'empty' ? 4 : 2); return; }
      if (ST.step < 4) { go(ST.step + 1); return; }
      var bk = ST.start === 'standard' && o.docs && secs.length > 1 && asBlocks();
      var rows = ST.start === 'standard' ? L.boqFromTemplate(T, { items: ST.picks, qty: ST.qty, blocks: bk }) : null;
      ST.made = rows ? rows.filter(function (i) { return i.unit; }).length : 0;
      o.onCreate({ name: ST.name.trim(), zone: ST.zone.trim(), rows: rows, blocks: rows && bk ? L.templateBlocks(T, rows) : [] });
      ST.step = 5; draw();
    });
    draw();
    var first = body.querySelector('input'); if (first) window.setTimeout(function () { first.focus(); }, 50);
  }
  window.CBTemplateWizard = { open: open, groupsOf: groupsOf };
})();
