/* Bar (reinforcement) schedule: calculation and the Excel sheet in the layout of the "Sub-Str" bar schedule of the
   Gamachis PP workbook: Location | B.No | Shape | ømm | Length (m) | Total No Of Bars (Each, Member, Total) | one column per diameter,
   group rows, Total Length / Weight (Kg/m) / Total Weight in Kg, contractor and supervisor lines.

   CPBARX.sheets(project, lines) -> [{ def, part, label, name, cells, kg }]  (one sheet per part of the building: the BoQ heading above the steel items, e.g. Sub-Str / Sup Str; cells = { dia: { cell: Total Weight cell, kg } }) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./bars-core.js'));
  else root.CPBARX = factory(root.CPBARC);
})(this, function (C) {
  'use strict';

  var FONT = 'Calibri', SER = 'Cambria', SZ = 12;
  var BASE_DIA = C.BASE_DIAS, DIAS = C.DIAS, kgm = C.kgm, isPlain = function (t) { return !C.isCalc(t); }, cleanExpr = C.excelExpr;
  function round(n, k) { var m = Math.pow(10, k || 6); return Math.round(n * m) / m; }
  function calc(l) { var c = C.calc(l); return c ? { len: c.len, each: c.each, mem: c.mem, bars: c.bars, meters: c.length, kg: c.kg } : null; }
  function validLines(lines) { return (lines || []).filter(function (r) { return r && isFinite(Number(r.kg)) && Number(r.dia) > 0; }); }

  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function safeSheet(s) { return String(s).replace(/[\[\]:*?\/\\']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31); }

  function sheets(p, lines) {
    var ix = C.index(p), by = {}, order = [];
    validLines(lines).forEach(function (r) { var k = C.partOfLine(ix, r); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(r); });
    var rank = {}; ix.parts.forEach(function (x, i) { rank[x.key] = i; });
    order.sort(function (a, b) { return (rank[a] == null ? 1e9 : rank[a]) - (rank[b] == null ? 1e9 : rank[b]); });
    var used = {}, out = [];
    order.forEach(function (k, n) {
      var label = ''; ix.parts.forEach(function (x) { if (x.key === k) label = x.label; });
      if (!label) label = k ? k.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : '';
      var short = C.shortName(label) || label || '', name = short ? safeSheet('Bar Schedule ' + short) : 'Bar Schedule';
      while (used[name]) name = safeSheet(name + ' ' + (n + 1)).slice(0, 31);
      used[name] = 1;
      var d = build(p, { key: k, label: label }, by[k], name);
      out.push({ def: d, part: k, label: label, short: short, name: name, cells: d.link.cells, kg: d.link.kg });
    });
    return out;
  }

  function nf(p, thousands) { var d = Number(p && p.decimals); d = isFinite(d) ? Math.min(4, Math.max(0, Math.round(d))) : 2; return (thousands ? '#,##0' : '0') + (d ? '.' + new Array(d + 1).join('0') : ''); }
  function build(p, part, lines, name) {
    var diaSet = {}; BASE_DIA.forEach(function (d) { diaSet[d] = 1; });
    lines.forEach(function (r) { if (DIAS.indexOf(Number(r.dia)) >= 0) diaSet[Number(r.dia)] = 1; else diaSet[Math.round(Number(r.dia))] = 1; });
    var dias = Object.keys(diaSet).map(Number).sort(function (a, b) { return a - b; });
    var FIRST_D = 9;                                   // column index of the first diameter column (J)
    var LAST = FIRST_D + dias.length - 1;              // last used column index
    var lastName = colName(LAST);
    var rows = [], heights = {}, merges = [];
    function blank() { var r = []; for (var i = 0; i <= LAST; i++) r.push(null); return r; }
    function push(r, h) { rows.push(r); var n = rows.length; heights[n] = h || 24; return n; }
    function s(extra, bd) { var o = { font: FONT, sz: SZ, v: 'center' }; Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; }); o.bd = bd || {}; return o; }
    var T = 'thin', M = 'medium';

    /* project block */
    var info = [['Project :- ', p.name], ['Location :- ', p.location], ['Client :- ', p.client], ['Contractor:- ', p.contractor]];
    push(blank(), 12);
    info.forEach(function (kv, i) {
      var r = blank();
      for (var c = 1; c <= LAST; c++) r[c] = { v: c === 1 ? kv[0] + (kv[1] || '') : null, s: s({ font: FONT, sz: SZ + 2, b: true, h: 'left' }, { l: c === 1 ? M : null, r: c === LAST ? M : null, t: i === 0 ? M : T, b: i === 3 ? M : T }) };
      var n = push(r, 26); merges.push('B' + n + ':' + lastName + n);
    });
    push(blank(), 12);
    var tr = blank(), title = C.titleOf(part.label);
    for (var c = 1; c <= LAST; c++) tr[c] = { v: c === 1 ? title : null, s: s({ font: SER, sz: SZ + 2, b: true, h: 'center', fill: 'D9D9D9' }, { l: c === 1 ? T : null, r: c === LAST ? T : null, t: T, b: T }) };
    var tn = push(tr, 28); merges.push('B' + tn + ':' + lastName + tn);
    push(blank(), 12);

    /* header: two rows */
    var h1 = blank(), h2 = blank(), hr1 = rows.length + 1, hr2 = hr1 + 1;
    var heads = ['Location', 'B.No', 'Shape', 'ømm', 'Length (m)'];
    function hs(l, r, t, b) { return s({ font: FONT, sz: SZ, b: true, h: 'center', wrap: true, fill: 'D9D9D9' }, { l: l, r: r, t: t, b: b }); }
    for (var i = 0; i < heads.length; i++) { h1[1 + i] = { v: heads[i], s: hs(i === 0 ? M : T, T, M, T) }; h2[1 + i] = { v: null, s: hs(i === 0 ? M : T, T, T, M) }; merges.push(colName(1 + i) + hr1 + ':' + colName(1 + i) + hr2); }
    h1[6] = { v: 'Total No Of Bars', s: hs(T, T, M, T) }; h1[7] = { v: null, s: hs(T, T, M, T) }; h1[8] = { v: null, s: hs(T, T, M, T) }; merges.push('G' + hr1 + ':I' + hr1);
    h2[6] = { v: 'Each', s: hs(T, T, T, M) }; h2[7] = { v: 'Member', s: hs(T, T, T, M) }; h2[8] = { v: 'Total', s: hs(T, T, T, M) };
    dias.forEach(function (d, i) { var c = FIRST_D + i; h1[c] = { v: 'ø' + d + 'mm', s: hs(T, i === dias.length - 1 ? M : T, M, T) }; h2[c] = { v: null, s: hs(T, i === dias.length - 1 ? M : T, T, M) }; merges.push(colName(c) + hr1 + ':' + colName(c) + hr2); });
    push(h1, 28); push(h2, 28);

    /* groups and lines */
    var groups = [], gix = {};
    lines.forEach(function (r) { var g = r.group || ''; if (gix[g] == null) { gix[g] = groups.length; groups.push({ name: g, lines: [] }); } groups[gix[g]].lines.push(r); });
    var first = 0, last = 0, byDia = {};
    dias.forEach(function (d) { byDia[d] = 0; });
    groups.forEach(function (g) {
      if (g.name) {
        var gr = blank();
        for (var c = 1; c <= LAST; c++) gr[c] = { v: c === 1 ? g.name : null, s: s({ font: SER, sz: SZ, b: true, h: 'left', fill: 'D8D8D8' }, { l: c === 1 ? M : null, r: c === LAST ? M : null, t: M, b: T }) };
        var gn = push(gr, 26); merges.push('B' + gn + ':' + lastName + gn);
      }
      g.lines.forEach(function (r) {
        var cv = calc(r) || { len: 0, each: 0, mem: 1, bars: 0, meters: 0 };
        var row = blank(), n = rows.length + 1, d = Math.round(Number(r.dia));
        function box(c, extra, v, f) {
          var cell = { v: v, s: s(extra, { l: c === 1 ? M : T, r: c === LAST ? M : T, t: T, b: T }) };
          if (f) cell.f = f; row[c] = cell;
        }
        box(1, { h: 'left', wrap: true }, [r.mark, r.note].filter(Boolean).join(' — ') || null);
        box(2, { h: 'center' }, r.bno || null);
        box(3, { h: 'center', wrap: true }, r.shape || null);
        box(4, { h: 'center' }, d);
        var lf = !isPlain(r.len) && cleanExpr(r.len), ef = !isPlain(r.each) && cleanExpr(r.each), mf = r.mem !== '' && r.mem != null && !isPlain(r.mem) && cleanExpr(r.mem);
        box(5, { h: 'center', fmt: '0.00' }, round(cv.len), lf || null);
        box(6, { h: 'center' }, round(cv.each), ef || null);
        box(7, { h: 'center' }, round(cv.mem), mf || null);
        box(8, { h: 'center' }, round(cv.bars), 'PRODUCT(G' + n + ':H' + n + ')');
        dias.forEach(function (dd, i) {
          var c = FIRST_D + i, hit = dd === d, val = hit ? round(cv.meters, 4) : '';
          if (hit) byDia[dd] += cv.meters;
          row[c] = { v: val, f: 'IF($E' + n + '=' + dd + ',PRODUCT($F' + n + ':$H' + n + '),"")', s: s({ h: 'right', fmt: nf(p) }, { l: T, r: i === dias.length - 1 ? M : T, t: T, b: T }) };
        });
        if (!first) first = n; last = n;
        push(row, Math.max(24, 16 * Math.ceil(String(row[1].v || '').length / 38) + 2));   // a long location is shown in full
      });
    });
    if (!first) { first = last = rows.length; }

    /* totals */
    function label(text, fillc, b) {
      var r = blank();
      for (var c = 1; c < FIRST_D; c++) r[c] = { v: c === 1 ? text : null, s: s({ font: SER, sz: SZ, b: true, h: 'center', fill: fillc }, { l: c === 1 ? M : (c === 8 ? null : null), r: c === FIRST_D - 1 ? T : null, t: M, b: b }) };
      return r;
    }
    var tl = label('Total Length (m)', 'D8D8D8', null), tlN = rows.length + 1, lenVals = {};
    dias.forEach(function (d, i) { var c = FIRST_D + i; lenVals[d] = round(byDia[d], 4); tl[c] = { v: lenVals[d], f: 'SUM(' + colName(c) + first + ':' + colName(c) + last + ')', s: s({ font: SER, sz: SZ, h: 'right', fmt: nf(p), fill: 'D0D0D0' }, { l: M, r: M, t: M }) }; });
    push(tl, 26); merges.push('B' + tlN + ':I' + tlN);
    var wl = label('Weight (Kg/m)', 'D8D8D8', M), wlN = rows.length + 1;
    dias.forEach(function (d, i) { var c = FIRST_D + i; wl[c] = { v: kgm(d), s: s({ font: SER, sz: SZ, b: true, h: 'right', fmt: '0.000', fill: 'D0D0D0' }, { l: M, r: M, t: M, b: M }) }; });
    push(wl, 26); merges.push('B' + wlN + ':I' + wlN);
    var tw = label('Total Weight in Kg', 'D8D8D8', M), twN = rows.length + 1, totKg = 0;
    tw.forEach(function (c0, c) { if (c0) c0.s.bd.t = null; });
    dias.forEach(function (d, i) { var c = FIRST_D + i, v = round(lenVals[d] * kgm(d), 4); totKg += v; tw[c] = { v: v, f: 'PRODUCT(' + colName(c) + tlN + ':' + colName(c) + wlN + ')', s: s({ font: SER, sz: SZ, b: true, h: 'right', fmt: nf(p, true), fill: 'BFBFBF' }, { l: M, r: M, b: M }) }; });
    push(tw, 26); merges.push('B' + twN + ':I' + twN);
    var cells = {};
    var inUse = {}; lines.forEach(function (r) { inUse[Math.round(Number(r.dia))] = 1; });
    dias.forEach(function (d, i) { if (inUse[d]) cells[d] = { cell: colName(FIRST_D + i) + twN, kg: round(lenVals[d] * kgm(d), 4) }; });
    function oneCell(text, formula, v, fmt) {
      var r = blank();
      for (var c = 1; c < FIRST_D; c++) r[c] = { v: c === 1 ? text : null, s: s({ font: SER, sz: SZ, b: true, h: 'center', fill: 'D8D8D8' }, { l: c === 1 ? M : null, r: c === FIRST_D - 1 ? T : null, t: T, b: M }) };
      for (var c2 = FIRST_D; c2 <= LAST; c2++) r[c2] = { v: c2 === FIRST_D ? round(v, 4) : null, f: c2 === FIRST_D ? formula : undefined, s: s({ font: SER, sz: SZ, b: true, h: 'center', fmt: fmt, fill: 'BFBFBF' }, { l: c2 === FIRST_D ? M : null, r: c2 === LAST ? M : null, t: T, b: M }) };
      var n = push(r, 26); merges.push('B' + n + ':I' + n); merges.push('J' + n + ':' + lastName + n); return n;
    }
    push(blank(), 24);
    var sg = blank(); sg[1] = { v: 'contractor____________________________________________', s: s({ font: SER, sz: SZ, b: true, h: 'left' }) };
    sg[FIRST_D] = { v: 'supervisor________________________________________________', s: s({ font: SER, sz: SZ, b: true, h: 'left' }) };
    var sn = push(sg, 28); merges.push('B' + sn + ':H' + sn); merges.push('J' + sn + ':' + lastName + sn);

    var cols = [4.8, 44, 10, 16, 9, 12, 8, 9, 10]; dias.forEach(function () { cols.push(11); });
    return {
      key: part.key, link: { cells: cells, kg: round(totKg, 4) },
      name: name, cols: cols, rows: rows, merges: merges, heights: heights, landscape: true,
      printTitles: [1, hr2], freezeRows: hr2, zoom: 70, margins: { l: 0.7, r: 0.7, t: 0.75, b: 0.75 }
    };
  }

  return { sheets: sheets, calc: calc };
});
