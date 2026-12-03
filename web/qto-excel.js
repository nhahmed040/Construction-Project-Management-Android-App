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
  var COLS = [3.7, 6.1, 8.9, 10.5, 6.4, 50.4];     // A (margin) B T  C D  D S  E Unit  F Description
  var CH = 54;                                     // characters that fit on one line of column F

  function itemKey(it) { return String(it.id || it.no || it.desc); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function has(v) { return v !== '' && v != null && isFinite(Number(v)); }
  /* number format of results and totals: the project's decimals (0-4, default 2) */
  function nf(p) { var d = Number(p && p.decimals); d = isFinite(d) ? Math.min(4, Math.max(0, Math.round(d))) : 2; return d ? '0.' + new Array(d + 1).join('0') : '0'; }
  function r4(n) { return Math.round(n * 10000) / 10000; }
  function fmtNum(n) { return String(Math.round(n * 1000) / 1000); }
  function unitText(u) {
    var m = { 'm²': 'm2', 'm³': 'm3', 'M²': 'm2', 'M³': 'm3', 'ML': 'ML', 'Nº': '№', 'No.': '№', 'pcs': 'pcs' };
    return m[u] || String(u || '');
  }
  function lines(text) { return Math.max(1, Math.ceil(String(text || '').length / CH)); }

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
    var rows = [], heights = {}, merges = [], totalRows = {}, refFix = [], NF = nf(p);
    function blank() { return [null, null, null, null, null, null]; }
    function push(row, h) { rows.push(row); var r = rows.length; if (h) heights[r] = h; return r; }

    /* title and project block */
    var r1 = blank(); r1[1] = { v: 'TAKE OFF SHEET', s: { font: FONT, sz: 12, b: true, h: 'left' } };
    push(r1, 15.75); merges.push('B1:F1');
    [['Project :- ', p.name], ['Location :- ', p.location], ['Client :- ', p.client]].forEach(function (kv, i) {
      var r = blank(), top = i === 0 ? 'medium' : 'thin', bot = i === 2 ? 'medium' : 'thin';
      for (var c = 1; c <= 5; c++) r[c] = { v: c === 1 ? kv[0] + (kv[1] || '') : null, s: { font: 'Calibri', sz: 14, b: true, h: 'left', v: 'center', bd: { l: c === 1 ? 'medium' : null, r: c === 5 ? 'medium' : null, t: top, b: bot } } };
      var n = push(r, 21); merges.push('B' + n + ':F' + n);
    });
    push(blank());

    /* column header, double-ruled */
    var head = blank();
    ['T', 'D', 'S', 'Unit', 'Description'].forEach(function (t, i) {
      head[i + 1] = { v: t, s: { font: FONT, sz: 10, b: true, h: 'center', v: 'center', wrap: true, bd: { l: i === 0 ? 'double' : 'thin', r: i === 4 ? 'double' : 'thin', t: 'double', b: 'double' } } };
    });
    var hr = push(head, 15);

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

    function textRow(text, extra, minH) {
      var r = blank();
      for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
      r[5] = { v: text, s: st(5, extra) };
      return push(r, Math.max(minH || 12.75, lines(text) * 12.75 + (lines(text) > 1 ? 1.5 : 0)));
    }

    sequence.forEach(function (seq) {
      seq.heads.forEach(function (h) {
        var t = (h.no ? h.no + ' ' : '') + (h.desc || '');
        if (t === lastHead) return;
        lastHead = t;
        textRow(t, { b: true, h: 'center' });
      });
      var it = seq.item;
      textRow((it.no ? it.no + ' ' : '') + (it.desc || ''), { b: true, h: 'center' }, 14.25);
      var recs = seq.recs, resultRows = [], total = 0, single = recs.length === 1;

      recs.forEach(function (r) {
        var sign = r.deduction ? -1 : 1, t = r.type;
        var isRef = t === 'Ref';
        var dimList = isRef ? [] : t === 'Length' ? [['L', r.L]] : t === 'Area' ? [['L', r.L], ['W', r.W]] : t === 'Volume' ? [['L', r.L], ['W', r.W], ['H', r.H]] : [['Q', r.direct]];
        var cnt = t === 'Weight' || t === 'Pieces' || t === 'Number' ? 1 : (has(r.N) ? num(r.N) : 1);
        var who = [r.date || '', r.name || ''].filter(Boolean).join(' · ');
        var note = [(isRef ? 'From ' + (r.refNo ? r.refNo + ' ' : '') + (r.refDesc || '') + (has(r.factor) && num(r.factor) !== 1 ? ' × ' + fmtNum(num(r.factor)) : '') + (r.note ? ' — ' : '') : '') + (r.deduction ? 'Deduction — ' : '') + (r.note || ''), who ? '(' + who + ')' : ''].filter(function (x) { return x; }).join(' ');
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
        var value = isRef ? r4(num(r.qty)) : r4(sign * prod), res = blank();
        for (var c = 1; c <= 5; c++) res[c] = { v: null, s: st(c) };
        var formula = isRef ? undefined : (sign < 0 ? '-(' : '') + 'B' + firstRow + '*' + dimCells.join('*') + (sign < 0 ? ')' : '');
        var tot = single;
        var bdTot = tot ? { t: 'thin', b: 'double' } : { t: null, b: null };
        res[3] = { v: value, f: formula, s: st(3, { h: 'right', fmt: NF, b: tot, fill: tot ? GREY : null }, bdTot) };
        res[4] = { v: unitText(r.unit || it.unit), s: st(4, { h: 'left', b: tot, fill: tot ? GREY : null }, bdTot) };
        res[5] = { v: tot ? 'Total ' + String(it.desc || '').slice(0, 70) : (sign < 0 ? '(-)' : '(+)'), s: st(5, { h: 'left', b: tot, fill: tot ? GREY : null }) };
        var rn = push(res, tot ? Math.max(14.25, lines(res[5].v) * 12.75) : 14.25);
        resultRows.push(rn);
        if (isRef) refFix.push({ row: rn, r: r });
        total += value;
      });

      totalRows[itemKey(it)] = { row: single ? resultRows[0] : null, value: r4(total) };
      if (!single) {
        var tr = blank();
        for (var c = 1; c <= 5; c++) tr[c] = { v: null, s: st(c) };
        var bd = { t: 'thin', b: 'double' };
        tr[3] = { v: r4(total), f: 'SUM(D' + resultRows[0] + ':D' + resultRows[resultRows.length - 1] + ')', s: st(3, { h: 'right', fmt: NF, b: true, fill: GREY }, bd) };
        tr[4] = { v: unitText(it.unit), s: st(4, { h: 'left', b: true, fill: GREY }, bd) };
        var label = 'Total ' + String(it.desc || '').slice(0, 70);
        tr[5] = { v: label, s: st(5, { h: 'left', b: true, fill: GREY }) };
        totalRows[itemKey(it)].row = push(tr, Math.max(14.25, lines(label) * 12.75));
      }
    });

    /* "from another BoQ item" lines: a live formula on the total of that item's block (when it is in this sheet) */
    refFix.forEach(function (x) {
      var src = totalRows[String(x.r.refId)], c = rows[x.row - 1][3];
      if (!src || !src.row || src.row === x.row) return;
      var f = num(x.r.factor == null ? 1 : x.r.factor);
      c.f = (x.r.deduction ? '-' : '') + (f !== 1 ? fmtNum(f) + '*' : '') + 'D' + src.row;
    });

    /* closing rule under the table */
    var end = blank();
    for (var c = 1; c <= 5; c++) end[c] = { v: null, s: { font: FONT, sz: 10, bd: { t: 'thin' } } };
    push(end, 6);

    return {
      name: 'Take Off Sheet', cols: COLS, rows: rows, merges: merges, heights: heights, landscape: false,
      project: { decimals: p && p.decimals },
      printTitles: [1, hr], freezeRows: hr, zoom: 93, margins: { l: 0.71, r: 0.71, t: 0.75, b: 0.75 },
      totals: totalRows   // BoQ item key -> { row of its total in column D, value }
    };
  }

  /* blocks below the measurements, e.g. the steel from the bar schedule sheets:
     blocks = [{ heads: [text, ...], rows: [{ text, f, v, unit, key }] }]; every row's quantity in column D can be linked to a BoQ item (key) */
  function appendBlocks(def, blocks) {
    var rows = def.rows, end = rows.pop();
    delete def.heights[rows.length + 1];
    function blank() { return [null, null, null, null, null, null]; }
    function push(row, h) { rows.push(row); var r = rows.length; if (h) def.heights[r] = h; return r; }
    function textRow(text, extra) {
      var r = blank(); for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
      r[5] = { v: text, s: st(5, extra) };
      return push(r, Math.max(14.25, lines(text) * 12.75));
    }
    (blocks || []).forEach(function (b) {
      (b.heads || []).forEach(function (t, i) { textRow(t, i === 0 ? { b: true, h: 'center' } : { h: 'center' }); });
      (b.rows || []).forEach(function (x) {
        var r = blank(); for (var c = 1; c <= 5; c++) r[c] = { v: null, s: st(c) };
        var bd = { t: 'thin', b: 'thin' };
        r[3] = { v: r4(x.v), f: x.f, s: st(3, { h: 'right', fmt: nf(def.project || null), b: true, fill: GREY }, bd) };
        r[4] = { v: x.unit || 'kg', s: st(4, { h: 'left', b: true, fill: GREY }, bd) };
        r[5] = { v: x.text, s: st(5, { h: 'left', b: true, fill: GREY }) };
        var n = push(r, Math.max(14.25, lines(x.text) * 12.75));
        if (x.key && !def.totals[x.key]) def.totals[x.key] = { row: n, value: r4(x.v) };
      });
    });
    rows.push(end); def.heights[rows.length] = 6;
    return def;
  }

  return { sheet: sheet, appendBlocks: appendBlocks, itemKey: itemKey };
});
