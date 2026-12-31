/* Import Excel, in the Takeoff and the Bar schedule window: choose a workbook, check what goes to which BoQ item, then add the lines.
   CPMIUI.open(project, done) ; the reading and linking is in measure-import.js */
(function () {
  'use strict';
  var M = window.CPMI, C = window.CPBARC;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, run) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }
  function check(label, on, run, dis) { var l = el('label', 'check'), c = el('input'); c.type = 'checkbox'; c.checked = !!on; c.disabled = !!dis; c.addEventListener('change', function () { run(c.checked); }); l.appendChild(c); l.appendChild(el('span', null, ' ' + label)); return l; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function n2(n) { return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }); }
  function nameOf(it) { return (it.no ? it.no + ' ' : '') + it.desc; }

  function words(s) { return String(s || '').toLowerCase().split(/[^\p{L}\p{N}.]+/u).filter(function (w) { return w.length > 1 || /\d/.test(w); }); }
  function head(title) { var h = el('div', 'winhead'), b = btn('←', 'setback winback'); b.setAttribute('aria-label', 'Back'); h.appendChild(b); h.appendChild(el('h2', null, title)); return h; }
  /* choose the BoQ item by hand: a list to search by number or words; the items in the same unit whose words fit best come first */
  function pickItem(o) {
    var ov = el('div', 'overlay open cpmi-ov'), m = el('div', 'modal importmodal cpmi cpmi-pick'), tw = words(o.title), box = el('div', 'panel pickbox'), q = el('input');
    function close() { ov.remove(); }
    function take(it) { close(); var w = document.querySelectorAll('.cpmi-ov'); if (w.length) w[w.length - 1]._dirty = true; o.run(it); }
    ov.setAttribute('data-noguard', '1'); m.appendChild(head('Choose the BoQ item'));
    m.appendChild(el('p', 'small', o.title)); m.appendChild(el('p', 'muted small', o.detail));
    q.type = 'search'; q.placeholder = 'Search by number or words'; q.addEventListener('input', draw); m.appendChild(q); m.appendChild(box);
    var rows = o.items.map(function (it, i) {
      var h = (nameOf(it) + ' ' + it.unit).toLowerCase(), hw = {}; words(it.desc).forEach(function (w) { hw[w] = 1; });
      var hit = tw.filter(function (w) { return hw[w]; }).length, same = M.normUnit(it.unit) === M.normUnit(o.unit) || M.unitKind(it.unit) === M.unitKind(o.unit);
      return { it: it, i: i, h: h, same: same, s: (same ? 1 : 0) * (1 + hit / Math.max(1, tw.length)) + ((it.blk || '') === (o.blk || '') ? 0.3 : 0) + (it === o.cur ? 9 : 0) };
    });
    function draw() {
      box.textContent = ''; box.scrollTop = 0;
      var ws = q.value.toLowerCase().split(/\s+/).filter(Boolean), list = rows.filter(function (r) { return ws.every(function (w) { return r.h.indexOf(w) >= 0; }); }).sort(function (a, b) { return b.s - a.s || a.i - b.i; });
      if (!ws.length) { var no = el('div', 'improw weekrow'); no.appendChild(el('b', null, 'Do not import')); no.addEventListener('click', function () { take(null); }); box.appendChild(no); }
      list.slice(0, 60).forEach(function (r) {
        var d = el('div', 'improw weekrow'), x = el('span', 'stext'), by = o.usedBy(r.it);
        x.appendChild(el('b', null, (r.it === o.cur ? '✓ ' : '') + nameOf(r.it)));
        x.appendChild(el('small', 'muted', n2(r.it.qty) + ' ' + r.it.unit + (o.blkName[r.it.blk] ? ' · ' + o.blkName[r.it.blk] : '')));
        if (!r.same) x.appendChild(el('small', 'warn', 'Another unit: the sheet has ' + (o.unit || 'no unit') + ', the BoQ has ' + r.it.unit));
        if (by && r.it !== o.cur) x.appendChild(el('small', 'muted', '⚠ Already gets: ' + by));
        d.appendChild(x); d.addEventListener('click', function () { take(r.it); }); box.appendChild(d);
      });
      if (!list.length) box.appendChild(el('p', 'muted', 'No BoQ item fits.'));
      else if (list.length > 60) box.appendChild(el('p', 'muted small', (list.length - 60) + ' more. Type to search.'));
    }
    m.appendChild(btn('Cancel', 'block', close)); ov.appendChild(m); ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); document.body.appendChild(ov); draw();
  }

  function pick(p, done) {
    if (!(p.boq || []).some(M.measurable)) { alert('The BoQ is empty. Import the BoQ first, then the takeoff.'); return; }
    var inp = el('input'); inp.type = 'file'; inp.className = 'cpmi-file'; inp.hidden = true;
    inp.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    inp.addEventListener('change', function () {
      var file = inp.files && inp.files[0]; inp.remove(); if (!file) return;
      var rd = new FileReader();
      rd.onerror = function () { alert('The file could not be read.'); };
      rd.onload = function () {
        window.CBXlsxRead.read(rd.result).then(function (sheets) {
          var parsed = M.parse(sheets, window.CBLogic, C);
          if (!parsed.take.length && !parsed.bars.length) { alert('No take-off or bar schedule sheet was found in this file. A take-off sheet needs the columns T, D, S, Unit, Description, or a table with Description, Unit, Length, Width and Quantity.'); return; }
          M.link(parsed, p, C); preview(p, parsed, file.name, done);
        }).catch(function (e) { if (window.console) console.error('Import failed:', e); alert('The file could not be read as an Excel workbook.'); });
      };
      rd.readAsArrayBuffer(file);
    });
    document.body.appendChild(inp); inp.click();
  }

  function preview(p, parsed, fileName, done) {
    var QH = window.CPQTO.hooks, BH = window.CPBARS.hooks, design = !!p.isDesign;
    var mayTake = !QH.canWrite || QH.canWrite(p), mayBars = !BH.canWrite || BH.canWrite(p), mayQty = !QH.canQty || QH.canQty(p);
    var o = { lines: true, qty: design && mayQty, mode: 'replace' }, open = {}, find = '';
    parsed.take.forEach(function (s) { s.off = !mayTake || !!s.missing; });
    parsed.bars.forEach(function (s) { s.off = !mayBars || s.groups.every(function (g) { return g.part == null; }); });
    var parts = C.index(p).parts, items = p.boq.filter(M.measurable), blkName = {};
    (p.blocks || (p.real && p.real.design && design && p.real.design.blocks) || []).forEach(function (b) { blkName[b.id] = b.name; });
    var ov = el('div', 'overlay open cpmi-ov'), m = el('div', 'modal importmodal cpmi'); ov.appendChild(m); document.body.appendChild(ov);
    function close() { ov.remove(); }

    function sel(options, value, run) {
      var s = el('select'); options.forEach(function (x) { var op = el('option', null, x[1]); op.value = x[0]; s.appendChild(op); }); s.value = value; s.addEventListener('change', function () { run(s.value); }); return s;
    }
    function fold(key, title, fill) {
      var b = btn((open[key] ? '▾ ' : '▸ ') + title, 'cpmi-fold', function () { open[key] = !open[key]; draw(); }); m.appendChild(b);
      if (open[key]) { var box = el('div', 'importlist'); box.dataset.k = key; fill(box); m.appendChild(box); }
    }
    function draw() {
      var at = m.scrollTop, inner = {}; [].forEach.call(m.querySelectorAll('.importlist'), function (x) { if (x.dataset.k) inner[x.dataset.k] = x.scrollTop; }); m.textContent = '';
      m.appendChild(head('Import takeoff and bar schedule'));
      m.appendChild(el('p', 'muted small', fileName));
      m.appendChild(el('div', 'cpmi-h', 'Sheets'));
      parsed.take.forEach(function (s) {
        var n = 0; s.blocks.forEach(function (b) { n += b.lines.length; });
        m.appendChild(check(s.sheet + ': ' + s.blocks.length + ' items, ' + n + ' lines' + (s.blk && blkName[s.blk] ? ' → block ' + blkName[s.blk] : ''), !s.off, function (v) { s.off = !v; draw(); }, !mayTake));
        if (s.missing) m.appendChild(el('p', 'warn small', 'The items of "' + s.boq + '" are not in this BoQ. Import that BoQ sheet first, or check every link below.'));
      });
      parsed.bars.forEach(function (s) {
        var n = 0, kg = 0; s.groups.forEach(function (g) { g.lines.forEach(function (l) { n++; kg += l.kg; }); });
        m.appendChild(check(s.sheet + ': ' + n + ' bar lines, ' + n2(kg) + ' kg', !s.off, function (v) { s.off = !v; draw(); }, !mayBars));
      });
      if (!mayTake || !mayBars) m.appendChild(el('p', 'warn small', 'You cannot change the ' + (!mayTake && !mayBars ? 'takeoff and the bar schedule' : !mayTake ? 'takeoff' : 'bar schedule') + ' here (no permission, or the document is approved).'));

      var look = [], ok = [];
      parsed.take.forEach(function (s) { if (!s.off) s.blocks.forEach(function (b) { b.ts = s; (!b.fine && (b.pick || !b.item || b.how === 'guess' || b.sizes != null || Math.abs(b.sum - b.total) > 0.005) ? look : ok).push(b); }); });
      ok.forEach(function (b) { b.fine = true; });
      var groups = []; parsed.bars.forEach(function (s) { if (!s.off) s.groups.forEach(function (g) { groups.push(g); }); });
      var noPart = groups.filter(function (g) { return !g.fine && (g.ask || g.part == null); }), okBars = groups.filter(function (g) { return noPart.indexOf(g) < 0; });
      okBars.forEach(function (g) { g.fine = true; });
      function titleOf(b) { return b.title.join(' ') || '(no title, row ' + b.row + ')'; }
      function change(b) {
        var bt = btn('', 'normbtn', function () {
          pickItem({ title: titleOf(b), detail: b.ts.sheet + ' ' + b.cell + ' · ' + n2(b.total) + ' ' + b.unit, unit: b.unit, blk: b.ts.blk || '', items: items, cur: b.item, blkName: blkName,
            usedBy: function (it) { var f = look.concat(ok).filter(function (x) { return x !== b && x.item === it; }); return f.length ? titleOf(f[0]).slice(0, 60) + (f.length > 1 ? ' and ' + (f.length - 1) + ' more' : '') : ''; },
            run: function (it) { b.item = it; b.hand = true; draw(); } });
        });
        bt.appendChild(el('span', null, b.item ? nameOf(b.item).slice(0, 110) + ' (' + b.item.unit + ')' : 'Do not import'));
        bt.appendChild(el('small', 'muted', (b.hand ? '✎ chosen by you · ' : '') + 'Change ▾')); return bt;
      }
      function unitWarn(b) { return b.item && M.normUnit(b.item.unit) !== M.normUnit(b.unit) && M.unitKind(b.item.unit) !== M.unitKind(b.unit) ? 'Another unit: the sheet has ' + (b.unit || 'no unit') + ', the BoQ has ' + b.item.unit : ''; }
      function partSel(g) { return sel([['-', 'Do not import']].concat(parts.map(function (x) { return ['p' + x.key, x.label || 'Bar schedule']; })), g.part == null ? '-' : 'p' + g.part, function (v) { g.part = v === '-' ? null : v.slice(1); draw(); }); }
      if (look.length || noPart.length) {
        m.appendChild(el('div', 'cpmi-h', 'Check these (' + (look.length + noPart.length) + ')'));
        var box = el('div', 'importlist'); box.dataset.k = 'look'; m.appendChild(box);
        look.forEach(function (b) {
          b.pick = true;
          var r = el('div', 'improw col'); r.appendChild(el('div', 'title', b.title.join(' ') || '(no title, row ' + b.row + ')'));
          r.appendChild(el('div', 'detail muted small', b.ts.sheet + ' ' + b.cell + ' · ' + n2(b.total) + ' ' + b.unit + (Math.abs(b.sum - b.total) > 0.005 ? ' · the lines add up to ' + n2(b.sum) + ', the sheet says ' + n2(b.total) : '') + (b.sizes != null ? ' · the sizes in the sheet give ' + n2(b.sizes) : '') + (b.shared ? ' · a sum that other items take their quantity from; it needs no BoQ item' : !b.item && b.maybe ? ' · looks like: ' + nameOf(b.maybe).slice(0, 60) : '')));
          if (unitWarn(b)) r.appendChild(el('small', 'warn', unitWarn(b)));
          r.appendChild(change(b));
          box.appendChild(r);
        });
        noPart.forEach(function (g) {
          g.ask = true;
          var r = el('div', 'improw col'); r.appendChild(el('div', 'title', 'Bars: ' + (g.title || g.sheet))); r.appendChild(el('div', 'detail muted small', g.lines.length + ' bar lines. Which part of the BoQ gets them?'));
          r.appendChild(partSel(g));
          box.appendChild(r);
        });
      }
      var b = M.build(parsed, p, C, { take: true, bars: true, date: today() }), ex = M.existing(p, C, b);
      var diff = b.items.filter(function (it) { return Math.abs(b.total(it) - (Number(it.qty) || 0)) > 0.005; });
      var noItem = b.bars.filter(function (r) { return !r.itemId; }).length;
      m.appendChild(el('div', 'cpmi-h', 'Result'));
      m.appendChild(el('p', 'small', b.items.length + ' BoQ items get ' + b.take.length + ' takeoff lines and ' + b.bars.length + ' bar lines.'));
      if (b.skipped) m.appendChild(el('p', 'muted small', b.skipped + ' steel lines of the take-off are left out, because the same weight comes from the bar schedule.'));
      if (noItem) m.appendChild(el('p', 'warn small', noItem + ' bar lines have no BoQ item of their diameter. They are kept in the bar schedule, but their weight does not reach the BoQ.'));
      if (diff.length) fold('diff', diff.length + ' items differ from the BoQ quantity', function (box) {
        diff.forEach(function (it) { var r = el('div', 'improw'), s = el('span', 'stext'); s.appendChild(el('b', null, nameOf(it))); s.appendChild(el('small', 'muted', 'BoQ ' + n2(it.qty) + ' → file ' + n2(b.total(it)) + ' ' + it.unit)); r.appendChild(s); box.appendChild(r); });
      });
      else if (b.items.length) m.appendChild(el('p', 'small', 'All totals agree with the BoQ quantities.'));
      var many = {}; look.concat(ok).forEach(function (x) { if (x.item) { var k = M.itemKey(x.item); (many[k] = many[k] || []).push(x); } });
      many = Object.keys(many).map(function (k) { return many[k]; }).filter(function (l) { return l.length > 1 && (l.some(function (x) { return x.hand; }) || diff.indexOf(l[0].item) >= 0); });
      if (many.length) fold('many', '⚠ ' + many.length + ' BoQ item(s) get more than one takeoff item, added together', function (box) {
        many.forEach(function (l) { var r = el('div', 'improw col'); r.appendChild(el('b', null, nameOf(l[0].item))); l.forEach(function (x) { r.appendChild(el('small', 'muted', n2(x.total) + ' ' + x.unit + ' · ' + titleOf(x).slice(0, 80))); }); box.appendChild(r); });
      });
      if (ok.length) fold('ok', ok.length + ' takeoff items linked (tap to change)', function (box) {
        var q = el('input'), rows = []; q.type = 'search'; q.placeholder = 'Search by number or words'; q.value = find; box.appendChild(q);
        function run() { find = q.value; var ws = find.toLowerCase().split(/\s+/).filter(Boolean); rows.forEach(function (r) { r[0].hidden = !ws.every(function (w) { return r[1].indexOf(w) >= 0; }); }); }
        ok.forEach(function (x) { var r = el('div', 'improw col'); r.appendChild(el('div', 'title', titleOf(x))); r.appendChild(el('div', 'detail muted small', x.ts.sheet + ' ' + x.cell + ' · ' + x.lines.length + ' lines · ' + n2(x.total) + ' ' + x.unit)); if (unitWarn(x)) r.appendChild(el('small', 'warn', unitWarn(x))); r.appendChild(change(x)); box.appendChild(r); rows.push([r, (titleOf(x) + ' ' + (x.item ? nameOf(x.item) : '')).toLowerCase()]); });
        q.addEventListener('input', run); run();
      });
      if (okBars.length) fold('okb', okBars.length + ' bar groups linked (tap to change)', function (box) {
        okBars.forEach(function (g) { var kg = 0; g.lines.forEach(function (l) { kg += l.kg; }); var r = el('div', 'improw col'); r.appendChild(el('div', 'title', 'Bars: ' + (g.title || g.sheet))); r.appendChild(el('div', 'detail muted small', g.lines.length + ' bar lines · ' + n2(kg) + ' kg')); r.appendChild(partSel(g)); box.appendChild(r); });
      });

      m.appendChild(el('div', 'cpmi-h', 'What to do'));
      if (design) m.appendChild(el('p', 'small', mayQty ? 'The lines are added and the BoQ quantities are set to the takeoff totals.' : 'The lines are added. The BoQ is approved, so its quantities stay as they are.'));
      else {
        m.appendChild(check('Add the lines to the takeoff and bar schedule', o.lines, function (v) { o.lines = v; draw(); }));
        m.appendChild(check('Update the BoQ quantities from the takeoff totals', o.qty, function (v) { o.qty = v; draw(); }, !mayQty));
        if (o.qty && (p.certs || []).length) m.appendChild(el('p', 'warn small', 'This project already has payment certificates. Changing the BoQ quantities changes the contract amount.'));
      }
      if (o.lines && ex.free) {
        [['replace', 'Replace the ' + ex.free + ' lines that these items have now'], ['add', 'Keep them and add the new lines']].forEach(function (x) {
          var l = el('label', 'check'), r = el('input'); r.type = 'radio'; r.name = 'cpmimode'; r.checked = o.mode === x[0]; r.addEventListener('change', function () { o.mode = x[0]; }); l.appendChild(r); l.appendChild(el('span', null, ' ' + x[1])); m.appendChild(l);
        });
      }
      if (o.lines && ex.kept) m.appendChild(el('p', 'warn small', ex.kept + ' lines of these items are in a certificate or in the progress. They are always kept, and the new lines come on top of them.'));
      var go = btn('Import', 'block primary', function () {
        var saved = !QH.restorePoint || QH.restorePoint(p);
        if (!saved && !confirm('A restore point could not be saved on this device, so this import cannot be undone. Import anyway?')) return;
        var res = M.apply(p, C, b, { lines: o.lines, qty: o.qty, mode: o.mode, newId: QH.newId, me: QH.me, name: QH.name, refresh: window.CPQTO.refresh, total: window.CPQTO.totalFor });
        if (QH.onChange) QH.onChange(p);
        close(); if (done) done(res);
        alert((o.lines ? [res.lines ? res.lines + ' takeoff lines' : '', res.bars ? res.bars + ' bar lines' : ''].filter(Boolean).join(' and ') + ' imported.' + (res.removed ? ' ' + res.removed + ' old lines replaced.' : '') : '') + (o.qty ? (o.lines ? '\n' : '') + res.qty + ' BoQ quantities changed.' : '') + (saved ? '\nTo undo: More, then Undo last action.' : ''));
      });
      go.disabled = !b.items.length && !b.bars.length || !o.lines && !o.qty; m.appendChild(go);
      m.appendChild(btn('Cancel', 'block', close));
      [].forEach.call(m.querySelectorAll('.importlist'), function (x) { if (inner[x.dataset.k]) x.scrollTop = inner[x.dataset.k]; });
      m.scrollTop = at;
    }
    draw();
  }
  window.CPMIUI = { open: pick, preview: preview };
})();
