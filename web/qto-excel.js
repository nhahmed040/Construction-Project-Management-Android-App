/* Take-off sheet for Excel, laid out like "Take Off Sheet" of the Waajjira Maallaqaa workbook:
   columns T (times) | D (dimension) | S (quantity) | Unit | Description, one dimension per row, a result row per
   measurement (live formula), a grey bold total row per BoQ item, double-ruled header, project block on top.

   CPQTOX.sheet(project, records) -> a sheet definition for CBXlsx.build({ sheets: [def] }) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CPQTOX = factory();
})(this, function () {
  'use strict';

  var FONT = 'Arial', GREY = 'F2F2F2';
  /* A4 portrait, two columns like a newspaper: the measurements fill the left group of columns (B..F) down the page, then the right
     group (H..L) of the same page.  Each group: T | D | S | Unit | Description. */
  var GW = [4.4, 6.4, 8.6, 4.6, 42];
  var COLS = [2].concat(GW, [2], GW);
  var CH = 44;                                     // characters that fit on one line of a Description column
  var MARGIN = { l: 0.4, r: 0.4, t: 0.7, b: 0.7 };
  var SHIFT = 6;                                   // column index of the right group = left + 6 (B..D -> H..J)

  function itemKey(it) { return String(it.id || it.no || it.desc); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function has(v) { return v !== '' && v != null && isFinite(Number(v)); }
  /* number format of results and totals: the project's decimals (0-4, default 2) */
  function nf(p) { var d = Number(p && p.decimals); d = isFinite(d) ? Math.min(4, Math.max(0, Math.round(d))) : 2; return d ? '0.' + new Array(d + 1).join('0') : '0'; }
  function r4(n) { return Math.round(n * 10000) / 10000; }
  function fmtNum(n) { return String(Math.round(n * 1000) / 1000); }
  /* units are shown exactly as in the BoQ (M³, M², ML ...) */
  function unitText(u) { return String(u || ''); }
  /* long text goes on at most two rows (the BoQ sheet has the full description); the cut is marked with an ellipsis */
  function capLines(ls, max) {
    if (ls.length <= max) return ls;
    ls = ls.slice(0, max);
    ls[max - 1] = ls[max - 1].slice(0, CH - 1).replace(/\s+$/, '') + '…';
    return ls;
  }
  function totalLabel() { return 'Total'; }
  function lines(text) { return Math.max(1, Math.ceil(String(text || '').length / CH)); }
  /* long text is split over several normal-height rows, so a tall title in one column never stretches the rows of the other */
  function wrapLines(text) {
    var words = String(text || '').split(/\s+/).filter(Boolean), out = [], cur = '';
    words.forEach(function (w) {
      while (w.length > CH) { if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, CH)); w = w.slice(CH); }
      if (!cur) cur = w; else if ((cur + ' ' + w).length <= CH) cur += ' ' + w; else { out.push(cur); cur = w; }
    });
    if (cur || !out.length) out.push(cur);
    return out;
  }
  var TH = 13.5;                                   // height of a text row

  /* vertical rules of the table, per column (B..F); heavier left edge and right edge like the original */
  var RULES = { 1: { l: 'double' }, 2: { l: 'thin', r: 'thin' }, 3: { l: 'thin', r: 'thin' }, 4: { l: 'thin', r: 'thin' }, 5: { l: 'thin', r: 'double' } };

  function st(col, extra, bd) {
    var o = { font: FONT, sz: 10, wrap: true, v: 'center' };
    var b = {};
    var rule = RULES[col] || {};
    Object.keys(rule).forEach(function (k) { b[k] = rule[k]; });
    Object.keys(bd || {}).forEach(function (k) { b[k] = bd[k]; });
    o.bd = b;
    Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }

  function sheet(p, records) {
    var rows = [], heights = {}, chunks = [], lmerges = [], totalRows = {}, refFix = [], NF = nf(p);
    function blank() { return [null, null, null, null, null, null]; }
    function push(row, h) { rows.push(row); var r = rows.length; if (h) heights[r] = h; return r; }

    function openChunk(title, first) { chunks.push({ start: rows.length + 1, title: title, first: first }); }

    /* records by BoQ item, BoQ order, headings above the items */
    var byItem = {}, known = {};
    (records || []).forEach(function (r) { var k = String(r.itemId); (byItem[k] = byItem[k] || []).push(r); });
    var sequence = [], heads = [], lastHead = '';
    (p.boq || []).forEach(function (it) {
      if (!it) return;
      if (it.kind === 'group' || it.kind === 'line') { heads.push(it); return; }
      if (it.kind === 'sum') return;
      var k = itemKey(it);
      if (!byItem[k]) { return; }
      known[k] = true;
      sequence.push({ heads: heads.slice(), item: it, recs: byItem[k] });
      heads = [];
    });
    Object.keys(byItem).forEach(function (k) {       // measurements of items that are no longer in the BoQ
      if (known[k]) return;
      var r0 = byItem[k][0];
      sequence.push({ heads: [], item: { no: r0.itemNo, desc: r0.desc, unit: r0.boqUnit || r0.unit }, recs: byItem[k] });
    });

    /* a title, heading or note: in the Description column, at most two rows */
    function textRow(text, extra) {
      var first = 0;
      capLines(wrapLines(text), 2).forEach(function (l, i) {
        var r = blank();
        for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
        r[5] = { v: l, s: st(5, extra) };
        var n = push(r, TH); if (!i) first = n;
      });
      return first;
    }
    /* a result or total: value and unit on the first row, the label may carry on in the rows below it */
    function pushResult(value, formula, unit, label, tot, bottom) {
      var ls = wrapLines(label), first = 0, fill = tot ? GREY : null;
      ls.forEach(function (l, i) {
        var r = blank(); for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
        var bd = tot ? { t: i === 0 ? 'thin' : null, b: i === ls.length - 1 ? (bottom || 'double') : null } : { t: null, b: null };
        if (i === 0) { r[3] = { v: value, f: formula, s: st(3, { h: 'right', fmt: NF, b: tot, fill: fill }, bd) }; r[4] = { v: unit, s: st(4, { h: 'left', b: tot, fill: fill }, bd) }; }
        else { r[3] = { v: null, s: st(3, { fill: fill }, bd) }; r[4] = { v: null, s: st(4, { fill: fill }, bd) }; }
        r[5] = { v: l, s: st(5, { h: 'left', b: tot, fill: fill }) };
        var n = push(r, 14.25); if (!i) first = n;
      });
      return first;
    }

    sequence.forEach(function (seq) {
      var title = (seq.item.no ? seq.item.no + ' ' : '') + (seq.item.desc || '');
      openChunk(title, true);
      seq.heads.forEach(function (h) {
        var t = (h.no ? h.no + ' ' : '') + (h.desc || '');
        if (t === lastHead) return;
        lastHead = t;
        textRow(t, { b: true, h: 'center' });
      });
      var it = seq.item;
      textRow((it.no ? it.no + ' ' : '') + (it.desc || ''), { b: true, h: 'center' });
      var recs = seq.recs, resultRows = [], total = 0, single = recs.length === 1;

      recs.forEach(function (r, ri) {
        if (ri > 0) openChunk(title, false);
        var sign = r.deduction ? -1 : 1, t = r.type;
        var isRef = t === 'Ref';
        var dimList = isRef ? [] : t === 'Length' ? [['L', r.L]] : t === 'Area' ? [['L', r.L], ['W', r.W]] : t === 'Volume' ? [['L', r.L], ['W', r.W], ['H', r.H]] : [['Q', r.direct]];
        var cnt = t === 'Weight' || t === 'Pieces' || t === 'Number' ? 1 : (has(r.N) ? num(r.N) : 1);
        /* the line above a measurement: where it comes from (a "from another item" line) and the note typed with it; no note, no row */
        var note = (isRef ? 'From ' + (r.refNo ? r.refNo + ' ' : '') + (r.refDesc || '') + (has(r.factor) && num(r.factor) !== 1 ? ' × ' + fmtNum(num(r.factor)) : '') + (r.note ? ' — ' : '') : '') + (r.note || '');
        if (note) textRow(note, { h: 'left' });
        var firstRow = 0, dimCells = [], prod = cnt;
        dimList.forEach(function (d, i) {
          var row = blank();
          for (var c = 1; c <= 5; c++) row[c] = { v: null, s: st(c) };
          if (i === 0) row[1] = { v: cnt, s: st(1, { h: 'center', fmt: '0' }) };
          var val = num(d[1]); prod *= val;
          row[2] = { v: val, s: st(2, { h: 'center', fmt: '0.00' }) };
          var label = d[0] === 'Q' ? (r.desc ? '' : '') + (t === 'Weight' ? 'kg' : t === 'Pieces' ? 'pcs' : 'No.') : d[0] + '=' + fmtNum(val) + (d[0] === 'L' || d[0] === 'W' || d[0] === 'H' ? 'm' : '');
          row[5] = { v: label, s: st(5, { h: 'left' }) };
          var n = push(row, 12.75);
          if (i === 0) firstRow = n;
          dimCells.push('C' + n);
        });
        /* result row: B * C [* C * C] with a live formula */
        var value = isRef ? r4(num(r.qty)) : r4(sign * prod);
        var formula = isRef ? undefined : (sign < 0 ? '-(' : '') + 'B' + firstRow + '*' + dimCells.join('*') + (sign < 0 ? ')' : '');
        var tot = single;
        var rn = pushResult(value, formula, unitText(it.unit || r.boqUnit || r.unit), tot ? totalLabel() : (sign < 0 ? '(-)' : '(+)'), tot);
        resultRows.push(rn);
        if (isRef) refFix.push({ row: rn, r: r });
        total += value;
      });

      totalRows[itemKey(it)] = { row: single ? resultRows[0] : null, value: r4(total) };
      if (!single) {
        totalRows[itemKey(it)].row = pushResult(r4(total), 'SUM(D' + resultRows[0] + ':D' + resultRows[resultRows.length - 1] + ')', unitText(it.unit), totalLabel(), true);
      }
    });

    /* "from another BoQ item" lines: a live formula on the total of that item's block (when it is in this sheet) */
    refFix.forEach(function (x) {
      var src = totalRows[String(x.r.refId)], c = rows[x.row - 1][3];
      if (!src || !src.row || src.row === x.row) return;
      var f = num(x.r.factor == null ? 1 : x.r.factor);
      c.f = (x.r.deduction ? '-' : '') + (f !== 1 ? fmtNum(f) + '*' : '') + 'D' + src.row;
    });

    var def = {
      name: 'Take Off Sheet', cols: COLS, landscape: false, project: { decimals: p && p.decimals },
      zoom: 93, margins: MARGIN, footer: true,
      _lin: { rows: rows, heights: heights, chunks: chunks, merges: lmerges, totals: totalRows, head: [p.name, p.location, p.client] }
    };
    return layout(def);
  }

  /* ---------- two-column A4 page layout ----------
     The measurements are first built as one long column (rows, formulas with those row numbers, chunks that must not be split).
     layout() then flows the chunks into the left group and the right group of each page, with the title block repeated on every page,
     and rewrites every formula to the new cell addresses (a total that continues in the next column sums several ranges). */
  var HEAD_ROWS = 6, PAGE_W_IN = 8.27, PAGE_H_IN = 11.69;
  function colLetter(i) { return String.fromCharCode(65 + i); }
  function emptyRow() { return [null, null, null, null, null, null, null, null, null, null, null, null]; }

  function layout(def) {
    var lin = def._lin, src = lin.rows, SH = lin.heights, chunks = lin.chunks;
    var rows = [], heights = {}, merges = [], breaks = [], map = {};
    function push(row, h) { rows.push(row); var r = rows.length; if (h) heights[r] = h; return r; }

    /* title block and the column header, once, repeated on every printed page (print titles) */
    var r1 = emptyRow(); r1[1] = { v: 'TAKE OFF SHEET', s: { font: FONT, sz: 12, b: true, h: 'left' } };
    push(r1, 15.75); merges.push('B1:L1');
    [['Project :- ', lin.head[0]], ['Location :- ', lin.head[1]], ['Client :- ', lin.head[2]]].forEach(function (kv, i) {
      var r = emptyRow(), top = i === 0 ? 'medium' : 'thin', bot = i === 2 ? 'medium' : 'thin';
      for (var c = 1; c <= 11; c++) r[c] = { v: c === 1 ? kv[0] + (kv[1] || '') : null, s: { font: 'Calibri', sz: 12, b: true, h: 'left', v: 'center', bd: { l: c === 1 ? 'medium' : null, r: c === 11 ? 'medium' : null, t: top, b: bot } } };
      var n = push(r, 19.5); merges.push('B' + n + ':L' + n);
    });
    push(emptyRow());
    var head = emptyRow();
    [0, SHIFT].forEach(function (off) {
      ['T', 'D', 'S', 'Unit', 'Description'].forEach(function (t, i) {
        head[off + i + 1] = { v: t, s: { font: FONT, sz: 10, b: true, h: 'center', v: 'center', wrap: true, bd: { l: i === 0 ? 'double' : 'thin', r: i === 4 ? 'double' : 'thin', t: 'double', b: 'double' } } };
      });
    });
    push(head, 15);

    /* usable height of one printed page, in sheet points (the page is scaled to one page wide) */
    var wPts = 0; COLS.forEach(function (w) { wPts += (w * 7 + 5) * 0.75; });
    var scale = Math.min(1, ((PAGE_W_IN - MARGIN.l - MARGIN.r) * 72) / wPts);
    var headH = 0; for (var hh = 1; hh <= HEAD_ROWS; hh++) headH += heights[hh] || 12.75;
    var SIGN_H = 4 * 15 + 6;                     // the authority / signature box at the foot of every page
    var CAP = ((PAGE_H_IN - MARGIN.t - MARGIN.b) * 72) / scale * 0.95 - headH - 10 - SIGN_H;

    function hOf(a, b) { var t = 0; for (var r = a; r <= b; r++) t += SH[r] || 12.75; return t; }
    chunks.forEach(function (c, i) { c.end = i + 1 < chunks.length ? chunks[i + 1].start - 1 : src.length; c.h = hOf(c.start, c.end); });
    var CONT_H = 14.25;

    /* a column = list of row specs { cells (6), h, lin } ; a chunk that carries on an item starts with "(cont.)" */
    function colRows(list) {
      var out = [];
      list.forEach(function (c, i) {
        if (i === 0 && !c.first && c.title) {
          capLines(wrapLines(c.title + ' (cont.)'), 2).forEach(function (l) {
            var cr = [null, null, null, null, null, null];
            for (var k = 1; k <= 5; k++) cr[k] = { v: null, s: st(k) };
            cr[5] = { v: l, s: st(5, { b: true, h: 'center' }) };
            out.push({ cells: cr, h: TH, lin: 0 });
          });
        }
        for (var r = c.start; r <= c.end; r++) out.push({ cells: src[r - 1], h: SH[r] || 12.75, lin: r });
      });
      return out;
    }
    function sumH(rs) { var t = 0; rs.forEach(function (x) { t += x.h; }); return t; }
    function take(from, cap) {
      var list = [], i = from;
      while (i < chunks.length) {
        var trial = list.concat([chunks[i]]);
        if (list.length && sumH(colRows(trial)) > cap) break;
        list = trial; i++;
      }
      return list;
    }

    var i = 0, pageFirstRow = HEAD_ROWS + 1;
    while (i < chunks.length) {
      var left = take(i, CAP), right = take(i + left.length, CAP);
      var L, R, n;
      for (;;) {
        L = colRows(left); R = colRows(right); n = Math.max(L.length, R.length);
        var tot = 0; for (var k = 0; k < n; k++) tot += Math.max(L[k] ? L[k].h : 0, R[k] ? R[k].h : 0);
        if (tot <= CAP || (!right.length && left.length <= 1)) break;
        if (right.length && right.length >= left.length) right = right.slice(0, -1);
        else { left = left.slice(0, -1); if (!left.length) break; right = take(i + left.length, CAP); }
      }
      i += left.length + right.length;
      for (var k2 = 0; k2 < n; k2++) {
        var row = emptyRow(), h = Math.max(L[k2] ? L[k2].h : 0, R[k2] ? R[k2].h : 0) || 12.75;
        [[L[k2], 0], [R[k2], SHIFT]].forEach(function (pair) {
          var spec = pair[0], off = pair[1];
          if (!spec) return;
          for (var c = 1; c <= 5; c++) row[off + c] = spec.cells[c];
        });
        var rn = push(row, h);
        if (L[k2] && L[k2].merge) merges.push('B' + rn + ':F' + rn);
        if (R[k2] && R[k2].merge) merges.push('H' + rn + ':L' + rn);
        if (L[k2] && L[k2].lin) map[L[k2].lin] = { off: 0, row: rn };
        if (R[k2] && R[k2].lin) map[R[k2].lin] = { off: SHIFT, row: rn };
      }
      var end = emptyRow();
      [1, 2, 3, 4, 5, 7, 8, 9, 10, 11].forEach(function (c) { end[c] = { v: null, s: { font: FONT, sz: 10, bd: { t: 'thin' } } }; });
      push(end, 6);
      // free space down to the foot of the page, then the signature box (always at the bottom of the page)
      var gap = Math.floor(CAP - tot);
      if (gap > 4) { var sp = emptyRow(); push(sp, Math.min(gap, 400)); }
      var SEG = [[1, 4, 'Prepared by (Contractor)'], [5, 8, 'Checked by (Consultant / Supervisor)'], [9, 11, 'Approved by (Client)']];
      ['', 'Name:', 'Signature:', 'Date:'].forEach(function (lab, k) {
        var sr = emptyRow();
        SEG.forEach(function (sg, si) {
          for (var c = sg[0]; c <= sg[1]; c++) sr[c] = { v: c === sg[0] ? (k ? lab : sg[2]) : null, s: { font: FONT, sz: 9, b: k === 0, fill: k === 0 ? GREY : undefined, h: k === 0 ? 'center' : 'left', v: 'center', bd: { l: c === sg[0] ? 'thin' : null, r: c === sg[1] ? 'thin' : null, t: k === 0 ? 'thin' : null, b: 'thin' } } };
        });
        var sn = push(sr, 15);
        SEG.forEach(function (sg) { merges.push(colLetter(sg[0]) + sn + ':' + colLetter(sg[1]) + sn); });
      });
      if (i < chunks.length) breaks.push(rows.length);
    }

    /* formulas: B, C, D references (and D ranges) move to the cell their row was flowed into */
    function addr(col, lr) { var m = map[lr]; return m ? colLetter(col.charCodeAt(0) - 65 + m.off) + m.row : null; }
    function remap(f) {
      if (!f || f.indexOf('!') >= 0) return f;
      return f.replace(/(?<![A-Za-z0-9_!'])([BCD])(\d+)(?::([BCD])(\d+))?(?![0-9(])/g, function (all, c1, r1_, c2, r2_) {
        if (!c2) return addr(c1, Number(r1_)) || all;
        var segs = [], cur = null;
        for (var x = Number(r1_); x <= Number(r2_); x++) {
          var m = map[x]; if (!m) continue;
          if (cur && cur.off === m.off && cur.to + 1 === m.row) cur.to = m.row;
          else { cur = { off: m.off, from: m.row, to: m.row }; segs.push(cur); }
        }
        return segs.map(function (g) { var L1 = colLetter(c1.charCodeAt(0) - 65 + g.off); return g.from === g.to ? L1 + g.from : L1 + g.from + ':' + L1 + g.to; }).join(',');
      });
    }
    (lin.merges || []).forEach(function (lr) { var m = map[lr]; if (m) merges.push(colLetter(1 + m.off) + m.row + ':' + colLetter(5 + m.off) + m.row); });
    rows.forEach(function (r, ri) {
      if (ri < HEAD_ROWS) return;
      r.forEach(function (c, ci) { if (c && typeof c === 'object' && c.f) { if (c.f0 == null) c.f0 = c.f; } });
    });
    for (var ri = HEAD_ROWS; ri < rows.length; ri++) {
      rows[ri] = rows[ri].map(function (c) {
        if (!c || typeof c !== 'object' || !c.f) return c;
        var nc = Object.assign({}, c); nc.f = remap(c.f0 != null ? c.f0 : c.f); return nc;
      });
    }

    var totals = {};
    Object.keys(lin.totals).forEach(function (k) {
      var t = lin.totals[k], m = t.row && map[t.row];
      totals[k] = m ? { row: m.row, cell: colLetter(3 + m.off) + m.row, value: t.value } : { row: null, value: t.value };
    });
    def.rows = rows; def.heights = heights; def.merges = merges; def.rowBreaks = breaks; def.totals = totals;
    def.printTitles = [1, HEAD_ROWS]; def.freezeRows = HEAD_ROWS;
    return def;
  }

  /* blocks below the measurements, e.g. the steel from the bar schedule sheets:
     blocks = [{ heads: [text, ...], rows: [{ text, f, v, unit, key }] }]; every row's quantity in column D can be linked to a BoQ item (key) */
  function appendBlocks(def, blocks) {
    var lin = def._lin, rows = lin.rows;
    function blank() { return [null, null, null, null, null, null]; }
    function push(row, h) { rows.push(row); var r = rows.length; if (h) lin.heights[r] = h; return r; }
    function textRow(text, extra) {
      var first = 0;
      capLines(wrapLines(text), 2).forEach(function (l, i) {
        var r = blank(); for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
        r[5] = { v: l, s: st(5, extra) };
        var n = push(r, TH); if (!i) first = n;
      });
      return first;
    }
    (blocks || []).forEach(function (b) {
      lin.chunks.push({ start: rows.length + 1, title: '', first: true });
      (b.heads || []).forEach(function (t, i) { textRow(t, i === 0 ? { b: true, h: 'center' } : { h: 'center' }); });
      (b.rows || []).forEach(function (x, xi) {
        if (xi > 0) lin.chunks.push({ start: rows.length + 1, title: '', first: true });
        var ls = wrapLines(x.text), n = 0;
        ls.forEach(function (l, i) {
          var r = blank(); for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
          var bd = { t: i === 0 ? 'thin' : null, b: i === ls.length - 1 ? 'thin' : null };
          if (i === 0) { r[3] = { v: r4(x.v), f: x.f, s: st(3, { h: 'right', fmt: nf(def.project || null), b: true, fill: GREY }, bd) }; r[4] = { v: x.unit || 'kg', s: st(4, { h: 'left', b: true, fill: GREY }, bd) }; }
          else { r[3] = { v: null, s: st(3, { fill: GREY }, bd) }; r[4] = { v: null, s: st(4, { fill: GREY }, bd) }; }
          r[5] = { v: l, s: st(5, { h: 'left', b: true, fill: GREY }) };
          var rn2 = push(r, 14.25); if (!i) n = rn2;
        });
        if (x.key && !lin.totals[x.key]) lin.totals[x.key] = { row: n, value: r4(x.v) };
      });
    });
    return layout(def);
  }

  return { sheet: sheet, appendBlocks: appendBlocks, itemKey: itemKey };
});
