/* Take-off and bar schedule import (no screen code): reads the sheets of an Excel workbook and links them to the BoQ items of a project.

   CPMI.parse(sheets, L, C) -> { take: [{ sheet, blocks: [...], loose }], bars: [{ sheet, groups: [...] }], boqs: [{ name, items }] }
   CPMI.link(parsed, project, C) -> sets b.item (a BoQ item of the project) on every take-off block and g.part on every bar group
   CPMI.records(...) / CPMI.barRecords(...) -> lines ready for project.takeoff / project.bars

   Take-off layouts: two panels side by side, each T | D | S | Unit | Description (the app's own export and the G+2 / toolkit workbooks).
   A block is one BoQ item: its Total row says which result cells belong to it, so an item that goes on in the other panel is put together again.
   Bar layouts: (a) Mark | Member | Dia | No. of members | Bars per member | ... | Cut length;  (b) the app's Location | B.No | Shape | ø | Length | Each | Member. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CPMI = factory();
})(this, function () {
  'use strict';

  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function r6(n) { return Math.round(n * 1e6) / 1e6; }
  function normUnit(u) { return txt(u).toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/[\s._^-]/g, ''); }
  function unitKind(u) {
    u = normUnit(u);
    if (/^(m|ml|lm|meters?|metres?)$/.test(u)) return 'Length';
    if (/^(m2|sqm|sm)$/.test(u)) return 'Area';
    if (/^(m3|cum|cbm)$/.test(u)) return 'Volume';
    if (/^(kgs?|t|tons?|tonnes?|qtl?s?|quintals?|qtal)$/.test(u)) return 'Weight';
    if (/^(pcs?|pieces?)$/.test(u)) return 'Pieces';
    return 'Number';
  }
  var UNIT = { Length: 'm', Area: 'm²', Volume: 'm³', Weight: 'kg', Pieces: 'pcs', Number: 'No.' };
  /* words only, for comparing descriptions */
  function norm(s) { return txt(s).toLowerCase().replace(/[…]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function colIx(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n - 1; }

  /* cells of this sheet that a formula points to, ranges opened: { 'D64': 1, ... } (other sheets are left out) */
  function refs(f) {
    var out = {}, s = String(f || '').replace(/('[^']*'|[A-Za-z0-9_.]+)!\$?[A-Z]{1,3}\$?\d+(:\$?[A-Z]{1,3}\$?\d+)?/g, ' ').replace(/\$/g, '');
    s = s.replace(/([A-Z]{1,3})(\d+):([A-Z]{1,3})(\d+)/g, function (m, c1, r1, c2, r2) {
      for (var c = colIx(c1); c <= colIx(c2); c++) for (var r = +r1; r <= +r2 && r - r1 < 5000; r++) out[colName(c) + r] = 1;
      return ' ';
    });
    (s.match(/\b[A-Z]{1,3}\d+\b/g) || []).forEach(function (x) { out[x] = 1; });
    return out;
  }
  function otherSheet(f) { var m = /(?:'((?:[^']|'')+)'|([A-Za-z0-9_.]+))!\$?([A-Z]{1,3})\$?(\d+)/.exec(String(f || '')); return m ? { sheet: (m[1] || m[2]).replace(/''/g, "'"), col: m[3], row: +m[4] } : null; }

  /* ---------- take-off ---------- */
  /* where the panels start: every "T D S Unit Description" in the header row */
  function takeHead(rows) {
    for (var r = 0; r < Math.min(rows.length, 40); r++) {
      var row = rows[r] || [], at = [];
      for (var c = 0; c + 4 < row.length; c++) {
        if (/^(t|times|timesing)$/i.test(txt(row[c])) && /^(d|dim\w*)$/i.test(txt(row[c + 1])) && /^(s|squar\w*|qty)$/i.test(txt(row[c + 2])) && /^unit$/i.test(txt(row[c + 3])) && /^descr/i.test(txt(row[c + 4]))) at.push(c);
      }
      if (at.length) return { row: r, at: at };
    }
    return null;
  }
  var TAG = /\[\s*BOQ\s+row\s+(\d+)\s*\]/i;

  function parseTake(sh) {
    var rows = sh.rows, F = sh.formulas || rows.f || [], h = takeHead(rows);
    if (!h) return null;
    function f(r, c) { return (F[r] && F[r][c]) || ''; }
    var lines = {}, order = [], totals = [];          // lines by their result cell
    h.at.forEach(function (c0, pi) {
      var title = [], text = [], cur = null, seg = { title: title, pi: pi };
      function newSeg() { title = []; seg = { title: title, pi: pi }; }
      for (var r = h.row + 1; r < rows.length; r++) {
        var row = rows[r] || [], T = row[c0], D = row[c0 + 1], S = row[c0 + 2], U = txt(row[c0 + 3]), X = txt(row[c0 + 4]);
        var hasS = isNum(S) || (f(r, c0 + 2) && S !== ''), isTot = /^total\b/i.test(X) || (/^(waliigala|ድምር)/i.test(X) && hasS), cell = colName(c0 + 2) + (r + 1);
        if (isNum(T) || isNum(D)) {
          if (!cur) { cur = { T: 1, dims: [], fs: [], note: [], r0: r + 1 }; }
          if (isNum(T)) cur.T = T;
          if (isNum(D)) { cur.dims.push(D); cur.fs.push(f(r, c0 + 1)); }
        }
        /* the app's item with one "from another BoQ item" line: only a Total that points to the other item's total */
        var lone = hasS && isTot && !cur && !seg.used && title.length && !/\(cont\.\)/i.test(title.map(function (x) { return x.t; }).join(' ')) && /^-?(\d*\.?\d+\*)?[A-Z]+\d+$/.test(f(r, c0 + 2));
        if (hasS && !isTot || hasS && cur || lone) {
          /* the result of a measurement (the app writes "Total" on it straight away when the item has only one) */
          var ln = cur || { T: 1, dims: [], fs: [], note: [], r0: r + 1 };
          ln.q = Number(S) || 0; ln.f = f(r, c0 + 2); ln.unit = U; ln.cell = cell; ln.row = r + 1; ln.seg = seg; ln.pre = text;
          if (X && !isTot && !/^\(\s*(?:[+\-–−]|[a-z])\s*\)$/.test(X)) ln.note.push(X);
          lines[cell] = ln; order.push(cell); cur = null; text = []; seg.used = true;
          if (isTot) { totals.push({ cell: cell, row: r + 1, q: ln.q, unit: U, cells: [cell], seg: seg }); newSeg(); }
          continue;
        }
        if (hasS && isTot) {
          totals.push({ cell: cell, row: r + 1, q: Number(S) || 0, unit: U, f: f(r, c0 + 2), seg: seg });
          cur = null; text = []; newSeg(); continue;
        }
        if (!X) continue;
        if (cur) { cur.note.push(X); continue; }
        /* text on its own: a title before the first measurement, otherwise a note, or the title of the next item (an item that goes on in the other panel has no total here) */
        if (!seg.used) { title.push({ t: X, r: r + 1 }); continue; }
        text.push(X);
        if (TAG.test(text.join(' ')) || /\(cont\.\)$/i.test(text.join(' '))) { newSeg(); text.forEach(function (x) { title.push({ t: x, r: r + 1 }); }); text = []; }
      }
    });
    var owner = {}, blocks = [];
    totals.forEach(function (t, ti) {
      if (t.cells) { t.own = t.cells; } else {
        var rf = refs(t.f);
        t.own = order.filter(function (k) { return rf[k] && !owner[k]; });
        if (!t.own.length) t.own = order.filter(function (k) { return lines[k].seg === t.seg && !owner[k]; });   // values only, no formulas
      }
      t.own.forEach(function (k) { owner[k] = ti + 1; });
    });
    /* titles: the rows above the first line of an item.  An item that stops at the bottom of a panel has no Total there, so the rows
       between its last line and a line of another item are the title of that other item, not a note. */
    var prev = null, heads = {};
    order.forEach(function (k) {
      var l = lines[k], o = owner[k] || 0, first = !prev || prev.seg !== l.seg, rows0 = null;
      if (first) rows0 = l.seg.title.map(function (x) { return x.t; });
      else if (o && owner[prev.cell] !== o) { rows0 = l.pre; l.pre = []; }
      if (rows0 && rows0.length) {
        var ci = -1; rows0.forEach(function (x, i) { if (/\(cont\.\)$/i.test(x)) ci = i; });
        if (ci >= 0) l.pre = rows0.slice(ci + 1).concat(l.pre);
        if (o && (!heads[o] || (heads[o].cont && ci < 0))) heads[o] = { t: ci >= 0 ? rows0.slice(0, ci + 1) : rows0, cont: ci >= 0, line: l };
      }
      prev = l;
    });
    totals.forEach(function (t, ti) {
      var ls = t.own.map(function (k) { return lines[k]; }), h0 = heads[ti + 1];
      var b = { cell: t.cell, total: t.q, unit: t.unit || (ls[0] && ls[0].unit) || '', title: h0 ? h0.t : t.seg.title.map(function (x) { return x.t; }), head: h0 && !h0.cont ? h0.line : null, lines: ls, sheet: sh.name, row: t.row };
      if (h0) ls.sort(function (x, y) { return (y === h0.line) - (x === h0.line); });
      var m = TAG.exec(b.title.join(' ')); b.boqRow = m ? +m[1] : 0;
      b.sum = r6(ls.reduce(function (a, l) { return a + l.q; }, 0));
      blocks.push(b);
    });
    return { sheet: sh.name, blocks: blocks, loose: order.filter(function (k) { return !owner[k]; }).map(function (k) { return lines[k]; }) };
  }

  /* a register: one row for each item, Item | Description | Times | Length | Width | Height | ... quantity | Unit */
  function parseRegister(sh) {
    var rows = sh.rows, r, c;
    for (r = 0; r < Math.min(rows.length, 40); r++) {
      var ix = {}, rank = 0;
      (rows[r] || []).forEach(function (v, c) {
        v = txt(v).toLowerCase(); if (!v) return;
        if (/descr/.test(v)) { if (ix.desc == null) ix.desc = c; }
        else if (/^(boq )?item( no\.?)?$/.test(v)) { if (ix.no == null || /^boq/.test(v)) ix.no = c; }
        else if (/^unit$/.test(v)) ix.unit = c;
        else if (/^(times|nos?\b|number|repetitions)/.test(v)) { if (ix.N == null) ix.N = c; }
        else if (/^length/.test(v)) ix.L = c; else if (/^width/.test(v)) ix.W = c; else if (/^(height|depth|thick)/.test(v)) ix.H = c;
        else if (/qty|quantit|^total$/.test(v) && !/baseline|contract/.test(v)) { var k = /adopted|final/.test(v) ? 3 : /source|calc/.test(v) ? 1 : 2; if (k >= rank) { rank = k; ix.q = c; } }
      });
      if (ix.desc != null && ix.unit != null && ix.q != null && ix.L != null && ix.W != null) return readRegister(sh, r + 1, ix);
    }
    return null;
  }
  function readRegister(sh, from, ix) {
    var rows = sh.rows, blocks = [];
    for (var r = from; r < rows.length; r++) {
      var row = rows[r] || [], desc = txt(row[ix.desc]), q = row[ix.q], no = ix.no != null ? txt(row[ix.no]) : '';
      if (!desc || !isNum(q) || !q || /^(sub\s*-?\s*|grand )?total\b/i.test(desc)) continue;
      var T = isNum(row[ix.N]) ? row[ix.N] : 1, d = [ix.L, ix.W, ix.H].map(function (c) { return c == null ? '' : row[c]; }).filter(function (v) { return isNum(v) && v; });
      var prod = d.reduce(function (a, x) { return a * x; }, T), full = d.length >= ({ Length: 1, Area: 2, Volume: 3 }[unitKind(row[ix.unit])] || 9), note = [desc], cell = colName(ix.q) + (r + 1);
      var agree = full && Math.abs(prod - q) <= Math.max(0.005, 0.001 * Math.abs(q));
      /* sizes that do not give the quantity are kept as words only; the quantity of the sheet counts */
      if (!agree && d.length) note.push('(sheet: ' + [T].concat(d).map(r6).join(' × ') + (full ? ' = ' + Math.round(prod * 100) / 100 : '') + ')');
      var l = { T: agree ? T : 1, dims: agree ? d : [q], fs: [], f: '', q: q, unit: txt(row[ix.unit]), cell: cell, row: r + 1, note: note, pre: [], sizes: full && !agree ? r6(prod) : null };
      blocks.push({ cell: cell, total: q, sum: r6(q), sizes: l.sizes, unit: l.unit, title: [(no ? no + ' ' : '') + desc], no: no, head: null, lines: [l], sheet: sh.name, row: r + 1, boqRow: 0 });
    }
    return blocks.length ? { sheet: sh.name, blocks: blocks, loose: [], register: true } : null;
  }

  /* ---------- bars ---------- */
  function plainFormula(fm) { return fm && /^[0-9+\-*\/().\s]+$/.test(fm) ? fm.replace(/\s+/g, '') : ''; }
  function parseBars(sh, C) {
    var rows = sh.rows, F = sh.formulas || rows.f || [], r, c;
    for (r = 0; r < Math.min(rows.length, 40); r++) {
      var ix = {}, row = rows[r] || [], nx = rows[r + 1] || [];
      for (c = 0; c < Math.max(row.length, nx.length); c++) {
        var a = txt(row[c]).toLowerCase(), b = txt(nx[c]).toLowerCase();
        if (/^mark$|^bar (mark|id)$/.test(a) && ix.mark == null) ix.mark = c;
        else if (/^(member|element)\b/.test(a) && ix.text == null && ix.loc == null) ix.text = c;
        else if (/^location/.test(a)) ix.loc = c;
        else if (/^b\.?\s*no/.test(a)) ix.bno = c;
        else if (/^shape/.test(a)) ix.shape = c;
        else if (/^dia\b|^[øØ]\s*mm$|^ø/.test(a) && ix.dia == null) ix.dia = c;
        else if (/^no\.? of members?/.test(a)) ix.mem = c;
        else if (/^bars per member/.test(a)) ix.each = c;
        else if (/^total no/.test(a) && ix.tot == null) ix.tot = c;
        else if (/^cut length|^length/.test(a) && ix.len == null) ix.len = c;
        if (/^each$/.test(b) && ix.each == null) { ix.each = c; ix.two = 1; }
        else if (/^member$/.test(b) && ix.mem == null) ix.mem = c;
      }
      if (ix.each == null && ix.mem == null && ix.tot != null && ix.text != null) ix.each = ix.tot;   // only a total number of bars
      if (ix.dia != null && ix.len != null && ix.each != null && (ix.mem != null || ix.each === ix.tot)) return readBars(sh, F, r + (ix.two ? 2 : 1), ix, C);
    }
    return null;
  }
  function readBars(sh, F, from, ix, C) {
    var rows = sh.rows, name = ix.text != null ? ix.text : ix.loc, groups = [], g = null, part = '', r, sub = {};
    for (r = 0; r < from; r++) (rows[r] || []).forEach(function (v) { var m = /^(.*?)\s*bar schedule$/i.exec(txt(v)); if (ix.loc != null && m && m[1]) part = m[1]; });
    var summary = false;
    for (r = from; r < rows.length; r++) {
      var row = rows[r] || [], label = txt(row[name]), dia = Number(row[ix.dia]), len = Number(row[ix.len]);
      if (dia > 0 && dia <= 60 && isNum(row[ix.len])) {
        if (!g) groups.push(g = { title: '', lines: [], partText: part, sheet: sh.name });
        var pick = function (c) { return plainFormula(F[r] && F[r][c]) || String(r6(Number(row[c]) || 0)); };
        var l = { dia: Math.round(dia), len: pick(ix.len), each: pick(ix.each), mem: ix.mem != null && isNum(row[ix.mem]) ? pick(ix.mem) : '1', bno: '', shape: '', mark: '' };
        if (ix.mark != null) { l.bno = txt(row[ix.mark]).slice(0, 20); l.mark = label.slice(0, 120); if (ix.shape != null) l.shape = txt(row[ix.shape]).slice(0, 40); }
        else { l.mark = label.slice(0, 120); l.bno = ix.bno != null ? txt(row[ix.bno]).slice(0, 20) : ''; l.shape = ix.shape != null ? txt(row[ix.shape]).slice(0, 40) : ''; }
        var k = C.calc(l);
        if (k) { l.kg = k.kg; l.bars = k.bars; l.exact = k.length * l.dia * l.dia / 162; g.lines.push(l); }
        continue;
      }
      if (!label) continue;
      if (/^summary\b/i.test(label)) { summary = true; g = null; continue; }
      if (/^(grand )?total\b|^weight\b/i.test(label)) { if (ix.loc != null) break; continue; }
      if (/^sub\s*-?\s*total/i.test(label)) { if (g) { sub[r + 1] = g; g.end = true; } continue; }
      if (summary) {   // "Superstructure = I41 + I60 + ...": which groups belong to which part of the building
        (F[r] || []).forEach(function (fm) { Object.keys(refs(fm)).forEach(function (cell) { var x = sub[+/\d+$/.exec(cell)[0]]; if (x && !x.partText) x.partText = label; }); });
        continue;
      }
      if (!g || g.lines.length || g.end) groups.push(g = { title: label.slice(0, 120), lines: [], partText: part, sheet: sh.name });
      else g.title = (g.title + ' ' + label).slice(0, 120);
    }
    groups = groups.filter(function (x) { return x.lines.length; });
    return groups.length ? { sheet: sh.name, groups: groups } : null;
  }

  function parse(sheets, L, C) {
    var out = { take: [], bars: [], boqs: [] };
    (sheets || []).forEach(function (sh) {
      var t = parseTake(sh) || parseRegister(sh);
      if (t) { if (t.blocks.length) out.take.push(t); return; }
      var b = parseBars(sh, C);
      if (b) { out.bars.push(b); return; }
      if (!/\bboq\b|bill|quantit/i.test(sh.name)) return;
      var q = L.boqFromRows(sh.rows);
      if (q && q.items.length) out.boqs.push({ name: sh.name, items: q.items, formulas: sh.formulas || [], rows: sh.rows });
    });
    return out;
  }

  /* ---------- linking to the project's BoQ ---------- */
  function itemKey(it) { return String(it.id || it.no || it.desc); }
  function measurable(it) { return it && it.desc && it.unit && it.kind !== 'group' && it.kind !== 'line' && it.kind !== 'sum'; }
  function sig(it) { return [norm(it.no), norm(it.desc), normUnit(it.unit)].join('|'); }

  /* the file's BOQ sheet against the project's BoQ: sheet row -> project item.  The block that fits best is used, equal rows go in order. */
  function linkBoq(sheet, p) {
    var by = {}, best = null, map = {};
    (p.boq || []).forEach(function (it) { if (measurable(it)) { var k = it.blk || ''; (by[k] = by[k] || []).push(it); } });
    var rows = sheet.items.filter(function (x) { return measurable(x.item); });
    Object.keys(by).forEach(function (k) {
      var pool = {}, hit = {}, n = 0;
      by[k].forEach(function (it) { var s = sig(it); (pool[s] = pool[s] || []).push(it); });
      rows.forEach(function (x) { var s = pool[sig(x.item)]; if (s && s.length) { hit[x.row] = s.shift(); n++; } });
      if (n && (!best || n > best.n)) best = { n: n, hit: hit, blk: k };
    });
    if (best) map = best.hit;
    return { map: map, n: best ? best.n : 0, of: rows.length, blk: best ? best.blk : null };
  }
  function words(s) { var o = {}; norm(s).split(' ').forEach(function (w) { if (w.length > 1) o[w] = 1; }); return o; }
  /* how well a (possibly cut, wrapped) title fits a BoQ item, 0..1; returns the number of title rows used too */
  function titleFit(rows, it) {
    var full = norm((it.no ? it.no + ' ' : '') + it.desc), best = { s: 0, end: rows.length };
    for (var i = 0; i < rows.length; i++) {
      var t = '';
      for (var j = i; j < rows.length; j++) {
        t += ' ' + rows[j]; var n = norm(t.replace(TAG, '').replace(/\(cont\.\)/i, ''));
        if (n.length >= 3 && full.indexOf(n) === 0) { var s = Math.min(1, 0.8 + 0.2 * n.length / Math.min(full.length, 80)); if (s >= best.s) best = { s: s, end: j + 1 }; }
      }
    }
    if (best.s) return best;
    var a = words(rows.join(' ').replace(TAG, '')), b = words(it.desc), na = 0, both = 0; Object.keys(a).forEach(function (w) { na++; if (b[w]) both++; });
    return { s: na ? 0.75 * both / Math.max(1, Math.min(na, Object.keys(b).length)) : 0, end: rows.length };
  }

  /* a register may have several rows for one BoQ item */
  function linkRegister(ts, b, pool, taken) {
    var free = function (x) { return !x.item; };
    /* the BOQ sheet says it itself: "Detailed takeoff item 1.3" */
    if (b && b.link.n) b.items.forEach(function (x) {
      var it = b.link.map[x.row], m = it && /take\s*-?\s*off\s+items?\s+(\d[\d.]*\d)/i.exec((b.rows[x.row - 1] || []).map(txt).join(' '));
      if (m) ts.blocks.filter(free).forEach(function (t) { if (t.no === m[1] && normUnit(t.unit) === normUnit(it.unit)) { t.item = it; t.how = 'row'; taken[itemKey(it)] = 1; } });
    });
    /* rows one after the other, in the same unit, that add up to the quantity of one BoQ item: proposed, to be checked */
    pool.forEach(function (it) {
      var q = Number(it.qty), hits = []; if (!(q > 0) || taken[itemKey(it)]) return;
      var rows = ts.blocks.filter(function (t) { return !t.item && normUnit(t.unit) === normUnit(it.unit); });
      for (var i = 0; i < rows.length; i++) for (var j = i, s = 0; j < rows.length && s < q * 1.001; j++) { s += rows[j].total; if (j > i && Math.abs(s - q) <= 0.0005 * q) hits.push(rows.slice(i, j + 1)); }
      if (hits.length === 1) { hits[0].forEach(function (t) { t.item = it; t.how = 'guess'; }); taken[itemKey(it)] = 1; }
    });
  }

  function link(parsed, p, C) {
    var boq = (p.boq || []).filter(measurable);
    /* every BOQ sheet gets a block of its own; the best fits choose first, and a weak fit means that this BOQ is not in the project */
    var cand = parsed.boqs.map(function (b) { b.link = linkBoq(b, p); return b; }).sort(function (a, b) { return b.link.n - a.link.n; }), usedBlk = {};
    cand.forEach(function (b) {
      if (b.link.blk != null && usedBlk[b.link.blk]) b.link = linkBoq(b, { boq: (p.boq || []).filter(function (it) { return !usedBlk[it.blk || '']; }) });
      if (b.link.n < 0.3 * b.link.of || !b.link.n) b.link = { map: {}, n: 0, of: b.link.of, blk: null }; else if (b.link.blk) usedBlk[b.link.blk] = 1;
    });
    /* which BOQ sheet belongs to a take-off sheet: the one whose quantities point into it, else the same name in front */
    function boqOf(ts) {
      var hit = null, most = 0;
      parsed.boqs.forEach(function (b) {
        var n = 0; b.cells = b.cells || {};
        b.formulas.forEach(function (row, r) { (row || []).forEach(function (fm) { var o = fm && /^[+=]?\s*('[^']+'|[A-Za-z0-9_.]+)!\$?[A-Z]+\$?\d+$/.test(fm) && otherSheet(fm); if (o && o.sheet === ts.sheet) { n++; b.cells[ts.sheet + '!' + o.col + o.row] = r + 1; } }); });
        if (n > most) { most = n; hit = b; }
      });
      if (hit) return hit;
      function pre(s) { return norm(s.replace(/take\s*-?\s*off(\s*sheet)?|boq|bill of quantit\w*/gi, '')); }
      return parsed.boqs.filter(function (b) { return pre(b.name) === pre(ts.sheet); })[0] || (parsed.boqs.length === 1 && parsed.take.length === 1 ? parsed.boqs[0] : null);
    }
    parsed.take.forEach(function (ts) {
      var b = boqOf(ts), pre = b && b.link;
      ts.missing = !!(b && !pre.n); ts.boq = b ? b.name : ''; ts.blk = pre && pre.n ? pre.blk : null;
      /* a measurement without a Total row that the BOQ sheet points to directly is an item of its own */
      ts.loose = ts.loose.filter(function (l) {
        if (!(b && b.cells && b.cells[ts.sheet + '!' + l.cell])) return true;
        ts.blocks.push({ cell: l.cell, total: l.q, sum: r6(l.q), unit: l.unit, title: l.seg.title.map(function (x) { return x.t; }), lines: [l], head: l, sheet: ts.sheet, row: l.row, boqRow: 0 });
        return false;
      });
      var pool = ts.blk != null ? boq.filter(function (it) { return (it.blk || '') === ts.blk; }) : boq, taken = {};
      ts.blocks.forEach(function (x) {
        x.item = null; x.how = '';
        var row = (b && b.cells && b.cells[ts.sheet + '!' + x.cell]) || x.boqRow;
        if (row && pre && pre.map[row]) { x.item = pre.map[row]; x.how = 'row'; taken[itemKey(x.item)] = 1; }
      });
      if (ts.register) linkRegister(ts, b, pool, taken);
      [0.8, 0.6].forEach(function (min) {   // sure ones first, so that a guess never takes the item of a sure one
        var last = -1;
        ts.blocks.forEach(function (x) {
          if (x.item) { last = pool.indexOf(x.item); return; }
          if (!x.title.length) return;
          var best = null, u = unitKind(x.unit);
          pool.forEach(function (it, i) {
            if (taken[itemKey(it)] || (normUnit(it.unit) !== normUnit(x.unit) && unitKind(it.unit) !== u)) return;
            var s = titleFit(x.title, it).s;
            if (!best || s > best.s + 1e-9 || (Math.abs(s - best.s) <= 1e-9 && best.i < last && i > last)) best = { s: s, it: it, i: i };   // equal wording: the next one in BoQ order
          });
          if (best && best.s >= min) { x.item = best.it; x.how = min === 0.8 ? 'text' : 'guess'; taken[itemKey(best.it)] = 1; last = best.i; }
          else if (best && best.s >= 0.4) x.maybe = best.it;
        });
      });
      var usedBy = {}; ts.blocks.forEach(function (x) { x.lines.forEach(function (l) { l.fs.concat([l.f]).forEach(function (fm) { if (fm) Object.keys(refs(fm)).forEach(function (k) { usedBy[k] = 1; }); }); }); });
      ts.blocks.forEach(function (x) { x.shared = !x.item && !!usedBy[x.cell]; });
      ts.blocks.forEach(function (x) {   // rows between the title and the first measurement are the note of that measurement
        if (x.boqRow || !x.item || !x.head) return;
        var e = titleFit(x.title, x.item).end; x.head.extra = x.title.slice(e);
      });
    });
    var ix = C.index(p), parts = ix.parts;
    parsed.bars.forEach(function (bs) {
      bs.groups.forEach(function (g) {
        g.part = null;
        var want = [g.partText, g.title].filter(Boolean).map(function (s) { return C.partKey(s).replace(/\s*-\s*/g, ' ').replace(/^(sub|super|sup)\s*-?\s*(structure|str)\b/, function (m, a) { return a === 'sub' ? 'sub' : 'super'; }); });
        parts.forEach(function (x) {
          var k = x.key.replace(/^(sub|super)\s*-?\s*structure\b/, '$1');
          if (g.part == null && want.some(function (w) { return w && (w === k || (w.split(' ')[0] === k.split(' ')[0] && /^(sub|super)$/.test(w.split(' ')[0])) || (w.length > 7 && k.length > 7 && (w.indexOf(k) === 0 || k.indexOf(w) === 0))); })) g.part = x.key;
        });
        if (!parts.length) g.part = '';   // no steel items by diameter in this BoQ
        if (g.part == null && parts.length === 1) g.part = parts[0].key;
      });
      /* groups named after members only ("COLUMNS", "STAIRS"): the free part of the BoQ whose steel they add up to, diameter by diameter */
      var rest = bs.groups.filter(function (g) { return g.part == null; }), used = {}, kg = {};
      if (!rest.length) return;
      parsed.bars.forEach(function (o) { o.groups.forEach(function (g) { if (g.part != null) used[g.part] = 1; }); });
      rest.forEach(function (g) { g.lines.forEach(function (l) { kg[l.dia] = (kg[l.dia] || 0) + l.kg; }); });
      var fit = parts.filter(function (x) {
        if (used[x.key]) return false;
        var its = ix.items.filter(function (e) { return e.part === x.key; }), n = 0;
        return its.every(function (e) { var q = Number(e.item.qty) / (C.unitFactor(e.item.unit) || 1), k = kg[e.dia] || 0; if (k) n++; return Math.abs(q - k) <= Math.max(1, 0.02 * k); }) && n === Object.keys(kg).length;
      })[0];
      if (fit) { rest.forEach(function (g) { g.part = fit.key; }); return; }
      /* quantities differ: a sheet that has the substructure goes on with the superstructure, shown to the user to check */
      var sup = parts.filter(function (x) { return /^super/.test(x.key); })[0];
      if (sup && bs.groups.some(function (g) { return /^sub/.test(g.part || ''); })) rest.forEach(function (g) { g.part = sup.key; g.ask = true; });
    });
    return parsed;
  }

  /* ---------- records ---------- */
  /* a measurement as the app keeps it: always worth exactly the value in the file */
  function shape(kind, T, dims, q) {
    var need = kind === 'Length' ? 1 : kind === 'Area' ? 2 : kind === 'Volume' ? 3 : 0, a = Math.abs(q);
    if (!need) return { type: kind, direct: r6(a) };
    var d = dims.map(function (x) { return Math.round(Math.abs(x) * 1e4) / 1e4; }), N = Math.abs(T) || 1, extra = [], i;
    while (d.length > need && (i = d.indexOf(1)) >= 0) d.splice(i, 1);
    while (d.length > need) { extra.push(d[d.length - 1]); N *= d.pop(); }
    if (!d.length || !d.every(function (x) { return x > 0; }) || !(N > 0)) { d = [a]; N = 1; extra = []; }
    while (d.length < need) d.push(1);
    var prod = d.reduce(function (x, y) { return x * y; }, 1);
    if (Math.abs(prod * N - a) > Math.max(0.0005, 2e-4 * a)) { extra.push(a / (prod * N)); N = a / prod; }   // the formula has a factor of its own
    return { type: kind, L: d[0], W: need > 1 ? d[1] : '', H: need > 2 ? d[2] : '', N: Math.round(N * 1e4) / 1e4, extra: extra };
  }
  /* steel weight that is only carried over from the bar schedule */
  function fromBars(l, C, item) {
    var fm = l.fs.concat([l.f]).join(' '), o = otherSheet(fm);
    if (o && /\bbar\b|bbs|\bstr\b/i.test(o.sheet)) return true;
    return !!(C.isSteel(item) && /bar\s+(bending\s+)?schedule/i.test(l.note.join(' ') + ' ' + l.pre.join(' ')));
  }
  function records(ts, C, o) {
    var out = [], tot = {}, skipped = 0;
    ts.blocks.forEach(function (b) { tot[b.cell] = b; });
    ts.blocks.forEach(function (b) {
      var it = b.item; if (!it || b.off) return;
      b.lines.forEach(function (l) {
        if (o.skipBars && fromBars(l, C, it)) { skipped++; return; }
        if (!l.q && !l.dims.length) return;
        var ded = l.q < 0, note = (l.extra || []).concat(l.pre, l.note).join(' ').replace(/^(?:L|W|H)\s*=\s*[\d.]+\s*m\b\s*/g, '');
        note = note.replace(/(?:^|\s)[LWH]=[\d.]+m(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
        if (/^(kg|pcs|No\.)$/.test(note)) note = '';
        var rec = { itemId: itemKey(it), itemNo: it.no || '', desc: it.desc, boqUnit: it.unit, L: '', W: '', H: '', N: '', direct: '', qty: r6(l.q), deduction: ded, note: '', date: o.date || '' };
        /* "= total of another item (x depth)": stays linked to that item */
        var ref = null, rest = Math.abs(l.T);
        if (l.dims.length) l.fs.forEach(function (fm, i) { var m = /^\+?\(?\$?([A-Z]+)\$?(\d+)\)?$/.exec(fm || ''), t = m && tot[m[1] + m[2]]; if (t && !ref && t !== b) ref = t; else rest *= Math.abs(l.dims[i]); });
        else { var m = /^-?\(?(?:(\d*\.?\d+)\*)?([A-Z]+\d+)\)?$/.exec(l.f || ''); if (m && tot[m[2]] && tot[m[2]] !== b) { ref = tot[m[2]]; rest = m[1] ? Number(m[1]) : 1; } }
        if (ref && ref.item && !ref.off && itemKey(ref.item) !== itemKey(it) && Math.abs(Math.abs(l.q) - rest * Math.abs(ref.total)) <= 1e-4 * Math.max(1, Math.abs(l.q)) && Math.abs(ref.sum - ref.total) < 0.01) {
          rec.type = 'Ref'; rec.unit = it.unit; rec.refId = itemKey(ref.item); rec.refNo = ref.item.no || ''; rec.refDesc = txt(ref.item.desc).slice(0, 100); rec.factor = r6(rest);
          note = note.replace(/^From .*?×\s*[\d.]+\s*(—\s*)?/, '').replace(/^From .*$/, '');
        } else {
          var s = shape(unitKind(it.unit), l.T, l.dims, l.q);
          rec.type = s.type; rec.unit = UNIT[s.type]; if (s.type === 'Weight') rec.unit = it.unit;
          ['L', 'W', 'H', 'N', 'direct'].forEach(function (k) { if (s[k] != null) rec[k] = s[k]; });
          if (s.extra && s.extra.length) note = (note + ' (N includes ' + s.extra.map(function (x) { return '×' + r6(x); }).join(' ') + ')').trim();
        }
        rec.note = note.slice(0, 200);
        out.push(rec);
      });
    });
    return { recs: out, skipped: skipped };
  }
  function barRecords(bs, ix, o) {
    var out = [];
    bs.groups.forEach(function (g) {
      if (g.part == null || g.off) return;
      g.lines.forEach(function (l) {
        var e = ix.byPD[g.part + '|' + l.dia], it = e && e.item;
        out.push({ itemId: it ? itemKey(it) : '', part: g.part, itemNo: it ? it.no || '' : '', desc: it ? it.desc : '', boqUnit: it ? it.unit : '', group: g.title, mark: l.mark, bno: l.bno, shape: l.shape, dia: l.dia, len: l.len, each: l.each, mem: l.mem, kg: l.kg, date: o.date || '' });
      });
    });
    return out;
  }

  /* ---------- apply ---------- */
  function sumBy(list) { var m = {}; list.forEach(function (r) { m[r.itemId] = (m[r.itemId] || 0) + (Number(r.qty) || 0); }); return m; }
  /* the ticked sheets as lines: { take, bars, skipped }.  o = { bars: also the bar sheets, date } */
  function build(parsed, p, C, o) {
    var out = { take: [], bars: [], skipped: 0 }, ix = C.index(p);
    parsed.bars.forEach(function (bs) { if (!bs.off && o.bars) out.bars = out.bars.concat(barRecords(bs, ix, o)); });
    var skip = out.bars.length > 0;
    parsed.take.forEach(function (ts) { if (ts.off || !o.take) return; var r = records(ts, C, { skipBars: skip, date: o.date }); out.take = out.take.concat(r.recs); out.skipped += r.skipped; });
    /* the same steel in the take-off as one typed weight: it is already in the bar lines */
    if (skip) {
      var w = C.totals({ boq: p.boq, bars: out.bars }), tk = sumBy(out.take), dup = {};
      (p.boq || []).forEach(function (it) { var k = itemKey(it), f = C.unitFactor(it.unit); if (f && w[k] && tk[k] && Math.abs(tk[k] - w[k] * f) <= 0.02 * w[k] * f) dup[k] = 1; });
      out.take = out.take.filter(function (r) { if (!dup[r.itemId]) return true; out.skipped++; return false; });
    }
    var t = sumBy(out.take), tmp = { boq: p.boq, bars: out.bars }, kg = C.totals(tmp);
    out.total = function (it) { var k = itemKey(it), f = C.unitFactor(it.unit); return r6((t[k] || 0) + (kg[k] || 0) * (f == null ? 1 : f)); };
    out.items = (p.boq || []).filter(function (it) { return measurable(it) && (t[itemKey(it)] != null || kg[itemKey(it)] != null); });
    return out;
  }
  function kept(r) { return !!(r.cert || r.applied); }   // locked into a certificate or already in the progress
  /* lines now on the items that the import fills: { free, kept } */
  function existing(p, C, b) {
    var on = {}, ix = C.index(p), n = { free: 0, kept: 0 };
    b.items.forEach(function (it) { on[itemKey(it)] = 1; });
    function hit(r, k) { return on[k] ? (kept(r) ? n.kept++ : n.free++, true) : false; }
    (p.takeoff || []).forEach(function (r) { hit(r, String(r.itemId)); });
    (p.bars || []).forEach(function (r) { hit(r, C.keyOfLine(ix, r)); });
    n.on = on; return n;
  }
  /* o = { lines, qty, mode: 'replace' | 'add', newId, me, name, refresh(p), total(p, item) }; changes the project, returns what was done */
  function apply(p, C, b, o) {
    var res = { lines: 0, bars: 0, removed: 0, qty: 0 };
    if (o.lines) {
      var ex = existing(p, C, b), ix = C.index(p), now = Date.now();
      if (!Array.isArray(p.takeoff)) p.takeoff = []; if (!Array.isArray(p.bars)) p.bars = [];
      var clear = function (list, key) { for (var i = list.length - 1; i >= 0; i--) if (!kept(list[i]) && ex.on[key(list[i])]) { list.splice(i, 1); res.removed++; } };
      if (o.mode !== 'add') { clear(p.takeoff, function (r) { return String(r.itemId); }); clear(p.bars, function (r) { return C.keyOfLine(ix, r); }); }
      var put = function (list, recs) { recs.forEach(function (r) { list.push(Object.assign({ id: o.newId(), by: o.me || '', name: o.name || '', applied: '', created: now }, r)); }); };
      put(p.takeoff, b.take); put(p.bars, b.bars); res.lines = b.take.length; res.bars = b.bars.length;
      if (o.refresh) o.refresh(p);
    }
    if (o.qty) b.items.forEach(function (it) {
      var q = r6(o.lines && o.total ? o.total(p, it) : b.total(it));
      if (q > 0 && Math.abs(q - (Number(it.qty) || 0)) > 1e-6) { it.qty = q; res.qty++; }
    });
    return res;
  }

  return { build: build, existing: existing, apply: apply, parse: parse, link: link, records: records, barRecords: barRecords, itemKey: itemKey, measurable: measurable, unitKind: unitKind, normUnit: normUnit, r6: r6 };
});
