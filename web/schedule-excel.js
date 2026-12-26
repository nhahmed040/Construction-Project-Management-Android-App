/* Excel (.xlsx) export of the construction schedule, laid out like the contractor's schedule workbook:
   Schedule, Man Power (per task), Man Power Schedule (per month), Equipment, Equipment Schedule,
   Cash Flow, Cash Flow Summary and a weekly Gantt sheet. Pure functions, no DOM access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'), require('./schedule.js'));
  else root.CBSchedExcel = factory(root.CBLogic, root.CBSched);
})(this, function (L, S) {
  'use strict';

  var F = 'Calibri';
  var MONEY = '#,##0.00', QTY = '#,##0.00#';
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function st(o, base) { var r = {}; Object.keys(base || {}).forEach(function (k) { r[k] = base[k]; }); Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; }); return r; }
  function d2(iso) { // Tue 01/12/26
    if (!iso) return '';
    var n = S.toDays(iso), dt = new Date(n * 86400000);
    return DOW[S.dow(n)] + ' ' + iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4);
  }
  function dur(n) { return n ? (n === 1 ? '1 day' : n + ' days') : ''; }

  var HEAD = { b: true, sz: 11, font: F, h: 'center', border: 'thin', fill: 'D9D9D9', wrap: true };
  var CELL = { sz: 11, font: F, border: 'thin', v: 'top' };
  var NUM = st({ fmt: MONEY, h: 'right' }, CELL), QT = st({ fmt: QTY, h: 'right' }, CELL), TXT = st({ wrap: true }, CELL), CEN = st({ h: 'center' }, CELL);
  var GROUP = st({ b: true, fill: '1F3864', color: 'FFFFFF' }, CELL), LINE = st({ b: true, fill: 'D9E1F2' }, CELL), PLAIN = st({ b: true }, CELL), HEADROW = st({ b: true, fill: 'F2F2F2' }, CELL);
  var TOTAL = st({ b: true, fill: 'F2F2F2' }, CELL);

  function sheet(name, wb, cols) {
    var sh = { name: name, cols: cols || [], rows: [], merges: [], landscape: true };
    wb.sheets.push(sh);
    sh.put = function (r, c, v) { while (sh.rows.length < r) sh.rows.push(null); if (!sh.rows[r - 1]) sh.rows[r - 1] = []; sh.rows[r - 1][c] = v; };
    return sh;
  }
  /* the heading every schedule export carries (PDF and Excel alike): the sheet title, the start and finish on one line, then the project details */
  var HDR = { dates: null, t: null, fmt: null };
  function hl(k, en) { var v = HDR.t && HDR.t(k); return v && v !== k ? v : en; }
  function header(p, title, dates, o) {
    o = o || {}; var T = o.t || HDR.t, fmt = o.fmt || HDR.fmt || d2, dd = dates || HDR.dates || {};
    function lab(k, en) { var v = T && T(k); return (v && v !== k ? v : en) + ' :-'; }
    var line = dd.start ? lab('hdr_start', 'Start') + ' ' + fmt(dd.start) + '\u00a0\u00a0\u00a0\u00a0\u00a0' + lab('hdr_finish', 'Finish') + ' ' + fmt(dd.finish) : '';
    return { title: String(title || '').toLocaleUpperCase(), dates: line,
      info: [[lab('hdr_contractor', 'Contractor'), p.contractor], [lab('hdr_project', 'Project'), p.name], [lab('hdr_client', 'Client'), p.client], [lab('hdr_location', 'Location'), p.location]].filter(function (x) { return x[1]; }) };
  }
  var HDR_ROWS = 6;   // title, start and finish, then up to four project lines: the table starts below these
  function titleBlock(sh, p, title, ncols) {
    var b = { b: true, sz: 12, font: F }, h = header(p, title), last = Math.max(1, ncols || (sh.cols || []).length) - 1, cc = st({ h: 'center' }, b);
    sh.banner = Object.assign({}, h, { dates: '' });   // the start and finish line is left out here: the Project Time Span line and the project row give the dates
    sh.put(1, 0, { v: h.title, s: st({ sz: 14 }, cc) });
    for (var k = 0; k < 4; k++) if (h.info[k]) sh.put(3 + k, 0, { v: h.info[k][0] + ' ' + h.info[k][1], s: b });
    if (last > 0) { sh.merges = sh.merges || []; sh.merges.push('A1:' + require_col(last) + '1', 'A2:' + require_col(last) + '2'); }
    return HDR_ROWS + 2;
  }
  function labelCell(row, lvl) {
    var b = lvl === 0 ? GROUP : lvl === 1 ? LINE : row.head ? HEADROW : (row.kind === 'plain' ? PLAIN : TXT);
    return row.depth > 0 ? st({ ind: Math.min(row.depth, 4) }, b) : b;
  }

  /* the common left part of the schedule, manpower, equipment and cash flow sheets */
  function taskColumns(sh, r, sc, withDates) {
    var hs = HEAD;
    ['No', 'Task Name', 'Unit', 'QTY', 'Rate', 'Amount'].concat(withDates ? ['Duration', 'Start', 'Finish'] : []).forEach(function (h, i) { sh.put(r, i, { v: h, s: hs }); });
  }
  function taskRow(sh, r, row, withDates) {
    var base = labelCell(row, row.level), isItem = row.level === 2 && row.kind !== 'plain';
    sh.put(r, 0, { v: row.no, s: (row.level === 2 && !row.head) ? CEN : base });
    sh.put(r, 1, { v: row.desc, s: base });
    sh.put(r, 2, { v: row.unit, s: (row.level === 2 && !row.head) ? CEN : base });
    sh.put(r, 3, isItem ? { v: row.qty, s: QT } : { v: '', s: base });
    sh.put(r, 4, isItem ? { v: row.rate, s: st({ fmt: '#,##0.00' }, NUM) } : { v: '', s: base });
    sh.put(r, 5, isItem ? { v: row.amount, f: 'D' + r + '*E' + r, s: NUM } : row.block && row.amount > 0 ? { v: L.round2(row.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), s: st({ h: 'right' }, base) } : { v: '', s: base });
    if (withDates) {
      sh.put(r, 6, { v: dur(row.dur), s: (row.level === 2 && !row.head) ? CEN : base });
      sh.put(r, 7, { v: d2(row.start), s: (row.level === 2 && !row.head) ? CEN : base });
      sh.put(r, 8, { v: d2(row.finish), s: (row.level === 2 && !row.head) ? CEN : base });
    }
  }
  function sumRows(sh, r, first, last, cols, label) {
    sh.put(r, 1, { v: label, s: TOTAL });
    for (var c = 0; c < 9; c++) if (c !== 1 && c < 6) sh.put(r, c, { v: '', s: TOTAL });
    cols.forEach(function (c) {
      var col = require_col(c);
      var tot = 0; for (var q = first; q <= last; q++) { var cell = sh.rows[q - 1] && sh.rows[q - 1][c]; if (cell && typeof cell.v === 'number') tot += cell.v; }   // the shown value, for viewers that do not recalculate
      sh.put(r, c, { v: L.round2(tot), f: 'SUM(' + col + first + ':' + col + last + ')', s: st({ fmt: MONEY, h: 'right' }, TOTAL) });
    });
  }
  function require_col(i) { var s = '', n = i + 1; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  /* the whole project as the first line of the schedule: total amount, working days, start and finish */
  function projectRowOf(p, sc) {
    return { id: '__proj', n: 0, no: '', desc: p.name || 'Project', unit: '', qty: 0, rate: 0, amount: sc.total, level: 0, depth: 0, head: false, kind: 'group',
      dur: sc.workDays, start: S.fromDays(sc.sd), finish: S.fromDays(sc.fd), sd: sc.sd, fd: sc.fd, cal: sc.calDays };
  }
  function spanText(sc) { return d2(sc.start) + ' - ' + d2(sc.finish) + (sc.workDays ? '   (' + dur(sc.workDays) + (sc.calDays ? ', ' + sc.calDays + ' calendar days' : '') + ')' : ''); }

  function scheduleSheet(wb, p, sc) {
    var sh = sheet('Schedule', wb, [7.5, 60, 8, 11, 14, 16, 11, 15, 15, 9, 8]);
    var r = titleBlock(sh, p, 'Construction Schedule');
    sh.spanRow = r; sh.put(r, 0, { v: 'Project Time Span', s: { b: true, font: F } }); sh.put(r, 2, { v: spanText(sc), s: { b: true, font: F } });
    r += 2;
    taskColumns(sh, r, sc, true); sh.put(r, 9, { v: '% done', s: HEAD }); sh.put(r, 10, { v: 'Gangs', s: HEAD });
    if (sc.sd != null && sc.count) {   // whole project: first line, not part of the Total below
      r += 1; var pr0 = projectRowOf(p, sc); taskRow(sh, r, pr0, true);
      sh.put(r, 5, { v: pr0.amount, s: st({ fmt: MONEY, h: 'right', b: true }, GROUP) });
      sh.put(r, 9, { v: '', s: GROUP }); sh.put(r, 10, { v: '', s: GROUP });
    }
    var first = r + 1;
    S.withBlocks(sc, sc.rows).forEach(function (row) {
      r += 1; taskRow(sh, r, row, true);
      sh.put(r, 9, { v: row.level === 2 && row.amount > 0 ? Math.round(row.pct * 10) / 10 : '', s: row.level === 2 ? CEN : labelCell(row, row.level) });
      var tk = row.level === 2 && p.sched.tasks[String(row.id)];
      sh.put(r, 10, { v: tk && tk.gangs ? tk.gangs : '', s: row.level === 2 ? CEN : labelCell(row, row.level) });
    });
    var last = r;
    r += 1; sumRows(sh, r, first, last, [5], 'Total');
    var vat = L.round2(sc.total * p.vat / 100);
    sh.put(r + 1, 1, { v: 'VAT (' + p.vat + '%)', s: TOTAL }); sh.put(r + 1, 5, { v: vat, f: 'F' + r + '*' + (p.vat / 100), s: st({ fmt: MONEY, h: 'right' }, TOTAL) });
    sh.put(r + 2, 1, { v: 'Total with VAT', s: TOTAL }); sh.put(r + 2, 5, { v: L.round2(sc.total + vat), f: 'F' + r + '+F' + (r + 1), s: st({ fmt: MONEY, h: 'right' }, TOTAL) });
    return sh;
  }

  function matrixSheet(wb, p, sc, name, title, list, field) {
    var cols = [7.5, 60, 8, 11, 14, 16, 11, 17, 17].concat(list.map(function () { return 7; }));
    var sh = sheet(name, wb, cols);
    var r = titleBlock(sh, p, title);
    sh.spanRow = r - 1; sh.put(r - 1, 0, { v: 'Project Time Span', s: { b: true, font: F } }); sh.put(r - 1, 2, { v: d2(sc.start) + ' - ' + d2(sc.finish), s: { b: true, font: F } });
    r += 1;
    taskColumns(sh, r, sc, true);
    list.forEach(function (x, i) { sh.put(r, 9 + i, { v: x.name, s: st({ sz: 12, rot: 90, v: 'bottom', wrap: false }, HEAD) }); });   // types read bottom to top, like the PDF
    sh.heights = {}; if (list.length) sh.heights[r] = Math.max(50, Math.min(170, 14 + 5.4 * list.reduce(function (m, x) { return Math.max(m, String(x.name || '').length); }, 0)));
    var first = r + 1;
    S.withBlocks(sc, sc.rows).forEach(function (row) {
      r += 1; taskRow(sh, r, row, true);
      list.forEach(function (x, i) {
        var n = row.level === 2 && row.task && row.task[field] ? row.task[field][String(x.id)] : 0;
        sh.put(r, 9 + i, { v: n > 0 ? n : '', s: row.level === 2 ? CEN : labelCell(row, row.level) });
      });
    });
    return sh;
  }

  function monthGrid(wb, p, name, title, usage, keyLabel, headers, first) {
    var cols = [6, 34, 20, 14, 10].concat(usage.months.map(function () { return 8; })).concat([10]);
    var sh = sheet(name, wb, cols);
    var r = titleBlock(sh, p, title);
    var h = ['S/N', headers[0], headers[1], headers[2], 'Required No.'];
    h.forEach(function (x, i) { sh.put(r, i, { v: x, s: HEAD }); });
    var mergeBC = !headers[1], hdrRow = r;   // no middle column (equipment): the name uses its width
    usage.months.forEach(function (m, i) { sh.put(r, 5 + i, { v: keyLabel(m), s: HEAD }); });
    sh.put(r, 5 + usage.months.length, { v: 'Total days', s: HEAD });
    if (mergeBC) sh.merges.push('B' + hdrRow + ':C' + hdrRow);
    usage.rows.forEach(function (u, k) {
      r += 1;
      sh.put(r, 0, { v: k + 1, s: CEN }); sh.put(r, 1, { v: u.item.name, s: TXT });
      sh.put(r, 2, { v: first(u), s: TXT }); sh.put(r, 3, { v: u.item.type ? (u.item.type === 'permanent' ? 'Permanent' : 'Temporary') : u.item.source, s: CEN });
      sh.put(r, 4, { v: u.peak || '', s: CEN });
      if (mergeBC) sh.merges.push('B' + r + ':C' + r);
      usage.months.forEach(function (m, i) { sh.put(r, 5 + i, { v: u.months[m] ? Math.round(u.months[m] * 10) / 10 : '', s: CEN }); });
      sh.put(r, 5 + usage.months.length, { v: u.days || '', s: CEN });
    });
    return sh;
  }

  function cashSheet(wb, p, sc, cfw) {
    var sh = sheet('Cash Flow', wb, [7.5, 56, 8, 11, 14, 15, 15, 15, 15, 15, 15, 15, 15, 15]);
    var r = titleBlock(sh, p, 'Cash Flow');
    r += 1;
    ['No', 'Task Name', 'Unit', 'QTY', 'Rate', 'Amount', 'Material Cost', 'Labor Cost', 'Equipment and tools Cost', 'Miscellaneous Expenses', 'Over head cost', 'Profit', 'Withholding Tax (deducted)', 'VAT']
      .forEach(function (x, i) { sh.put(r, i, { v: x, s: HEAD }); });
    for (var bc = 0; bc < 14; bc++) sh.put(r - 1, bc, { v: '', s: HEAD });
    sh.put(r - 1, 6, { v: 'Direct Cost', s: HEAD }); sh.put(r - 1, 9, { v: 'Indirect Cost', s: HEAD });
    sh.merges.push('G' + (r - 1) + ':I' + (r - 1), 'J' + (r - 1) + ':L' + (r - 1));
    var first = r + 1, byId = {};
    cfw.rows.forEach(function (x) { byId[x.id] = x; });
    S.withBlocks(sc, sc.rows).forEach(function (row) {
      var x = byId[row.id];
      r += 1;
      if (!x) { sh.put(r, 1, { v: row.desc, s: labelCell(row, row.level) }); for (var c = 0; c < 14; c++) if (c !== 1) sh.put(r, c, { v: '', s: labelCell(row, row.level) }); return; }
      sh.put(r, 0, { v: x.no, s: CEN }); sh.put(r, 1, { v: x.desc, s: TXT }); sh.put(r, 2, { v: x.unit, s: CEN });
      sh.put(r, 3, { v: x.qty, s: QT }); sh.put(r, 4, { v: x.rate, s: st({ fmt: '#,##0.00' }, NUM) });
      sh.put(r, 5, { v: x.amount, f: 'D' + r + '*E' + r, s: NUM });
      var pc = [x.split.mat, x.split.lab, x.split.eq, x.ind.misc, x.ind.oh, x.ind.profit, p.wht || 0, p.vat];
      var vals = [x.mat, x.lab, x.eq, x.misc, x.oh, x.profit, x.wht, x.vat];
      for (var k = 0; k < 8; k++) sh.put(r, 6 + k, { v: vals[k], f: 'F' + r + '*' + pc[k] / 100, s: NUM });
    });
    var last = r;
    r += 1;
    sh.put(r, 1, { v: 'Total', s: TOTAL });
    for (var c2 = 5; c2 < 14; c2++) { var col = require_col(c2); sh.put(r, c2, { v: 0, f: 'SUM(' + col + first + ':' + col + last + ')', s: st({ fmt: MONEY, h: 'right' }, TOTAL) }); }
    sh.put(r + 1, 1, { v: 'VAT', s: TOTAL }); sh.put(r + 1, 5, { v: cfw.totals.vat, f: 'N' + r, s: st({ fmt: MONEY, h: 'right' }, TOTAL) });
    sh.put(r + 2, 1, { v: 'Total With VAT', s: TOTAL }); sh.put(r + 2, 5, { v: cfw.withVat, f: 'F' + r + '+F' + (r + 1), s: st({ fmt: MONEY, h: 'right' }, TOTAL) });
    return sh;
  }

  function paymentSheet(wb, p, pay) {
    var sh = sheet('Cash Flow Summary', wb, [6, 42, 15, 15, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16]);
    var r = titleBlock(sh, p, 'Payment schedule');
    ['No', 'Payments', 'Date', 'Amount', 'Material Cost', 'Labor Cost', 'Equipment and tools Cost', 'Miscellaneous Expenses', 'Over head cost', 'Profit', 'Withholding Tax (deducted)', 'VAT', 'Total with VAT', 'Net after withholding']
      .forEach(function (x, i) { sh.put(r, i, { v: x, s: st({ sz: 10 }, HEAD) }); });
    var first = r + 1;
    pay.list.forEach(function (x, i) {
      r += 1;
      var v = [x.amount, x.mat, x.lab, x.eq, x.misc, x.oh, x.profit, x.wht, x.vat];
      sh.put(r, 0, { v: i + 1, s: CEN }); sh.put(r, 1, { v: x.name, s: TXT }); sh.put(r, 2, { v: d2(x.date), s: CEN });
      v.forEach(function (n, k) { sh.put(r, 3 + k, { v: n, s: NUM }); });
      sh.put(r, 12, { v: x.total, f: 'D' + r + '+L' + r, s: NUM });
      sh.put(r, 13, { v: x.net, f: 'M' + r + '-K' + r, s: NUM });
    });
    var last = r;
    r += 1;
    sh.put(r, 1, { v: 'Total', s: TOTAL }); sh.put(r, 2, { v: '', s: TOTAL });
    for (var c = 3; c < 14; c++) { var col = require_col(c); sh.put(r, c, { v: 0, f: 'SUM(' + col + first + ':' + col + last + ')', s: st({ fmt: MONEY, h: 'right' }, TOTAL) }); }
    // the share of each payment that goes to every cost (as in the contractor's summary sheet)
    r += 1;
    var PCT = st({ fmt: '0.00%', h: 'right' }, CELL), amt = pay.totals.amount || 1;
    sh.put(r, 1, { v: 'Share of payment (%)', s: TOTAL }); sh.put(r, 2, { v: '', s: TOTAL }); sh.put(r, 3, { v: 1, s: st({ fmt: '0.00%', h: 'right' }, TOTAL) });
    [pay.shares.mat, pay.shares.lab, pay.shares.eq, pay.shares.misc, pay.shares.oh, pay.shares.profit, pay.totals.wht / amt, p.vat / 100].forEach(function (n, k) { sh.put(r, 4 + k, { v: n, s: st({ fmt: '0.00%', h: 'right' }, TOTAL) }); });
    r += 2;
    sh.put(r, 1, { v: 'Summary', s: { b: true, font: F } });
    var tt = pay.totals, direct = tt.mat + tt.lab + tt.eq, indirect = tt.misc + tt.oh;
    /* Total Amount - (Direct + Indirect) is shown above Profit: the two are the same figure, and the tick says so */
    var raw = tt.amount - (direct + indirect), same = Math.abs(raw - tt.profit) < 0.005, gap = same ? tt.profit : raw;   // the same number, so it rounds the same way as the Profit row
    [['Direct Cost', direct], ['Indirect Cost', indirect], ['Direct Cost + Indirect Cost', direct + indirect], ['Total Amount - (Direct Cost + Indirect Cost)', gap],
      ['Profit', tt.profit], ['Total Amount', tt.amount], ['VAT', tt.vat], ['Total with VAT', tt.total], ['Withholding Tax (deducted)', tt.wht], ['Net after withholding', tt.net]]
      .forEach(function (x, i) {
        var tot = i === 5 || i === 7, rr = r + 1 + i, cell = { v: L.round2(x[1]), s: tot ? st({ fmt: MONEY, h: 'right' }, TOTAL) : NUM };
        sh.put(rr, 1, { v: x[0], s: tot ? TOTAL : CELL }); sh.put(rr, 2, { v: '', s: tot ? TOTAL : CELL }); sh.put(rr, 3, cell);
        if (i === 3) sh.put(rr, 4, { v: same ? '✓' : '≠', s: st({ h: 'center', b: true, color: same ? '2E7D32' : 'C00000' }, CELL) });
      });
    r += 12;
    sh.put(r, 1, { v: 'Cost shares', s: { b: true, font: F } });
    [['Material', pay.shares.mat], ['Labor', pay.shares.lab], ['Equipment and tools', pay.shares.eq], ['Miscellaneous', pay.shares.misc], ['Over head', pay.shares.oh], ['Profit', pay.shares.profit]]
      .forEach(function (x, i) { sh.put(r + 1 + i, 1, { v: x[0], s: CELL }); sh.put(r + 1 + i, 2, { v: x[1], s: st({ fmt: '0.00%', h: 'right' }, CELL) }); });
    return sh;
  }

  /* The Gantt sheet's columns follow the "Columns to print" choice (opts.gcols, the same one the Gantt PDF uses);
     without it the sheet keeps its usual columns. ID and Task Name are always there. */
  var GDEF = [['qty', 'Quantity', 14], ['rate', 'Rate', 14], ['amount', 'Amount', 16], ['days', 'Days', 8], ['start', 'Start', 16], ['finish', 'Finish', 16], ['pred', 'Predecessors', 22], ['succ', 'Successors', 22]];
  function ganttSheet(wb, p, sc, opts) {
    var weeks = [], sel = opts && opts.gcols, T = opts && opts.t;
    if (sc.sd != null) {
      var d = sc.sd - ((S.dow(sc.sd) + 6) % 7); // back to Monday
      for (; d <= sc.fd; d += 7) weeks.push(d);
    }
    var defs = GDEF.filter(function (x) { return sel ? !!sel[x[0]] : ['days', 'start', 'finish', 'pred', 'succ'].indexOf(x[0]) >= 0; });
    // the usual order of the sheet: Start, Finish, Days
    if (!sel) defs = ['start', 'finish', 'days', 'pred', 'succ'].map(function (k) { return GDEF.filter(function (x) { return x[0] === k; })[0]; });
    var N = 2 + defs.length + 1;   // ID, Task Name, chosen columns, Float
    var sh = sheet('Gantt', wb, [6, 56].concat(defs.map(function (x) { return x[2]; }), [12], weeks.map(function () { return 4.5; })));
    var r = titleBlock(sh, p, 'Gantt chart (weeks start on Monday)');
    ['ID', 'Task Name'].concat(defs.map(function (x) { return T && x[0] === 'qty' ? T('sch_qty') : x[1]; }), ['Float']).forEach(function (x, i) { sh.put(r, i, { v: x, s: HEAD }); });
    weeks.forEach(function (w, i) { var iso = S.fromDays(w); sh.put(r, N + i, { v: iso.slice(8, 10) + '/' + iso.slice(5, 7), s: st({ sz: 8 }, HEAD) }); });
    sh.heights = {}; sh.heights[r] = 30;
    var bar = { fill: '2F75B5', border: 'thin' }, grp = { fill: '1F3864', border: 'thin' }, lin = { fill: '8EA9DB', border: 'thin' }, blank = { border: 'thin' };
    var succ = S.successors(sc);
    var grows = sc.sd != null && sc.count ? [projectRowOf(p, sc)].concat(S.withBlocks(sc, sc.rows)) : S.withBlocks(sc, sc.rows);
    grows.forEach(function (row) {
      r += 1;
      var base = labelCell(row, row.level), task = row.level === 2 && !row.head, cs = task ? CEN : base;
      sh.put(r, 0, { v: row.n, s: CEN }); sh.put(r, 1, { v: (row.no ? row.no + '  ' : '') + row.desc, s: base });
      defs.forEach(function (x, i) {
        var k = x[0], v = '', s2 = cs;
        if (k === 'start') v = d2(row.start);
        else if (k === 'finish') v = d2(row.finish);
        else if (k === 'days') v = row.dur || '';
        else if (k === 'pred') v = S.formatLinks((row.preds || []).filter(function (q) { return !q.implicit; }), sc);
        else if (k === 'succ') v = task ? S.formatLinks(succ[String(row.id)] || [], sc) : '';
        else if (k === 'qty') v = task && row.qty > 0 ? S.fmtNum(row.qty) + (row.unit ? ' ' + row.unit : '') : '';
        else if (k === 'rate') { v = task && row.rate > 0 ? row.rate : ''; s2 = st({ fmt: '#,##0.00', h: 'right' }, base); }
        else if (k === 'amount') { v = task || row.level < 2 || row.summary ? (row.amount > 0 ? row.amount : '') : row.head ? (row.sumAmount || '') : ''; s2 = st({ fmt: '#,##0.00', h: 'right' }, base); }
        sh.put(r, 2 + i, { v: v, s: s2 });
      });
      sh.put(r, 2 + defs.length, { v: row.tf == null ? '' : (row.critical ? 'Critical' : row.tf + 'd'), s: cs });
      weeks.forEach(function (w, i) {
        var on = row.sd != null && row.sd <= w + 6 && row.fd >= w;
        sh.put(r, N + i, { v: '', s: on ? (row.level === 0 ? grp : (row.level === 1 || row.head) ? lin : bar) : blank });
      });
    });
    return sh;
  }

  /* Every table row has the same height (two lines) and text wraps inside its cell, so what does not fit is hidden by the row
     height, not spilled into the next column. The cell keeps its full text (it shows in the formula bar, and importing the
     file back keeps the whole description). Header rows repeat on every printed page. */
  var ROW_H = 32, FIRST_ROW = 6;
  function colIndex(a) { var n = 0; for (var i = 0; i < a.length; i++) n = n * 26 + a.charCodeAt(i) - 64; return n - 1; }
  function uniformRows(wb) {
    wb.sheets.forEach(function (sh) {
      var span = {};   // merged cells: the width of the whole range
      sh.merges.forEach(function (m) {
        var q = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m);
        if (!q) return;
        var c0 = colIndex(q[1]), c1 = colIndex(q[3]), w = 0;
        for (var c = c0; c <= c1; c++) w += sh.cols[c] || 8.43;
        span[(+q[2]) + ':' + c0] = w;
      });
      sh.heights = sh.heights || {};
      var head = [], from = 0;
      sh.rows.forEach(function (row, i) {   // the table starts at its first header row; what is above it (project info) is left alone
        if (!from && row && row.some(function (cell) { return cell && cell.s && cell.s.fill === 'D9D9D9'; })) from = i + 1;
      });
      sh.rows.forEach(function (row, i) {
        var r = i + 1;
        if (!row || r < (from || FIRST_ROW)) return;
        var any = false;
        row.forEach(function (cell, c) {
          if (!cell) return;
          any = true;
          var s = cell.s && cell.s.rot ? cell.s : st({ v: 'center' }, cell.s || {});
          if (s.fill === 'D9D9D9') head.push(r);
          if (!s.rot && typeof cell.v === 'string' && cell.v && cell.f == null) {
            if (s.h !== 'right') s.wrap = true;
            var w = span[r + ':' + c] || sh.cols[c] || 8.43;
            if (cell.v.length > w * 1.8) s.v = 'top';   // a long text that will be cut by the row height starts at the top, so its beginning shows
          }
          cell.s = s;
        });
        if (any) sh.heights[r] = Math.max(sh.heights[r] || 0, ROW_H);
      });
      if (head.length) {
        head = head.filter(function (r, i) { return head.indexOf(r) === i; }).sort(function (a, b) { return a - b; });
        var last = head[0];
        while (head.indexOf(last + 1) >= 0) last += 1;   // the first block of header rows
        sh.printTitles = [head[0], last];
      }
    });
  }

  /* resource budget: one sheet with totals (labour-days, equipment-days, materials) and one with the same per BoQ item */
  function budgetWorkbook(p, B) {
    var wb = { sheets: [] }, sh = sheet('Resource Budget', wb, [34, 12, 16, 14]), r = titleBlock(sh, p, 'Resource Budget');
    function block(title, head, rows, fmtLast) {
      sh.put(r, 0, { v: title, s: GROUP }); for (var c = 1; c < 4; c++) sh.put(r, c, { v: '', s: GROUP });
      r += 1; head.forEach(function (h, i) { sh.put(r, i, { v: h, s: HEAD }); });
      rows.forEach(function (x) { r += 1; x.forEach(function (v, i) { sh.put(r, i, typeof v === 'number' ? { v: Math.round(v * 100) / 100, s: QT } : { v: v, s: i === 0 ? TXT : CEN }); }); });
      r += 2;
    }
    var L1 = Object.keys(B.labour).map(function (k) { return B.labour[k]; }).sort(function (a, b) { return b.days - a.days; });
    block('Labour (man-days)', ['Role', 'Type', 'Man-days', ''], L1.map(function (x) { return [x.name, x.type, x.days, '']; }).concat([['Total', '', B.totalDays, '']]));
    var E1 = Object.keys(B.equip).map(function (k) { return B.equip[k]; }).sort(function (a, b) { return b.days - a.days; });
    block('Equipment (machine-days)', ['Equipment', '', 'Machine-days', ''], E1.map(function (x) { return [x.name, '', x.days, '']; }).concat([['Total', '', B.totalEqDays, '']]));
    var M1 = Object.keys(B.mats).map(function (k) { return B.mats[k]; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    block('Materials (from the rate analyses)', ['Material', 'Unit', 'Quantity', ''], M1.map(function (x) { return [x.name, x.unit, x.qty, '']; }));
    sh.printTitles = [1, 6];
    var s2 = sheet('Per BoQ Item', wb, [8, 52, 8, 11, 10, 12, 12, 40, 40]);
    var q = titleBlock(s2, p, 'Resource Budget per BoQ Item');
    s2.printTitles = [q, q];   // the headings on every printed page
    ['No', 'Description', 'Unit', 'QTY', 'Days', 'Man-days', 'Machine-days', 'Labour', 'Materials'].forEach(function (h, i) { s2.put(q, i, { v: h, s: HEAD }); });
    B.items.forEach(function (x) {
      q += 1;
      var lab = Object.keys(x.labour).map(function (k) { return k + ' ' + Math.round(x.labour[k] * 100) / 100; }).join(', '), eq = Object.keys(x.equip).map(function (k) { return k + ' ' + Math.round(x.equip[k] * 100) / 100; }).join(', ');
      var mt = x.mats.map(function (m) { return m.desc + ' ' + Math.round(m.qty * 100) / 100 + ' ' + m.unit; }).join('; ');
      [[x.no, CEN], [x.desc, TXT], [x.unit, CEN], [x.qty, QT], [x.dur, QT], [x.days, QT], [x.eqDays, QT], [lab + (eq ? ' | ' + eq : ''), TXT], [mt, TXT]].forEach(function (z, i) { s2.put(q, i, { v: z[0], s: z[1] }); });
    });
    wb.sheets.forEach(function (x) { x.sign = true; });
    return wb;
  }

  function workbook(p, opts) {
    opts = opts || {};
    var keyFn = opts.keyFn, label = opts.monthLabel || function (k) { return k; };
    var sc = S.compute(p), cfw = S.cashflow(p), pay = S.payments(p, sc);
    var mp = S.manpower(p, sc, keyFn), eq = S.equipment(p, sc, keyFn);
    HDR.t = opts.t || null; HDR.fmt = opts.fmtDate || null; HDR.dates = sc.sd == null ? null : { start: S.fromDays(sc.sd), finish: S.fromDays(sc.fd) };
    var wb = { sheets: [] };
    /* manpower and equipment types that no task uses are left out (unless opts.includeUnused) */
    function usedOnly(list, field) {
      if (opts.includeUnused) return list;
      return list.filter(function (x) { return sc.rows.some(function (row) { return row.level === 2 && row.task && row.task[field] && row.task[field][String(x.id)] > 0; }); });
    }
    function usedRows(u) { if (opts.includeUnused) return u; var o = Object.assign({}, u); o.rows = u.rows.filter(function (r) { return r.always || r.days > 0 || r.peak > 0; }); return o; }
    scheduleSheet(wb, p, sc);
    matrixSheet(wb, p, sc, 'Man Power', 'Man Power Schedule', usedOnly(p.sched.roles, 'mp'), 'mp');
    monthGrid(wb, p, 'Man Power Schedule', 'Man power schedule and acquisition', usedRows(mp), label, ['Man Power Type', 'Assigned Person', 'Type of Employment'], function (u) { return u.item.person; });
    matrixSheet(wb, p, sc, 'Equipment', 'Equipment Schedule', usedOnly(p.sched.equip, 'eq'), 'eq');
    monthGrid(wb, p, 'Equipment Schedule', 'Equipment schedule and acquisition', usedRows(eq), label, ['Type of Machinery / Equipment', '', 'Source of Equipment'], function () { return ''; });
    cashSheet(wb, p, sc, cfw);
    paymentSheet(wb, p, pay);
    ganttSheet(wb, p, sc, opts);
    uniformRows(wb);
    wb.sheets.forEach(function (s) { s.sign = 'line'; });
    return wb;
  }

  return { workbook: workbook, budgetWorkbook: budgetWorkbook, header: header };
});
