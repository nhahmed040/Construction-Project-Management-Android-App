/* PDF (print) version of the schedule workbook: every sheet of the Excel export (Schedule, Man Power, Man Power Schedule,
   Equipment, Equipment Schedule, Cash Flow, Cash Flow Summary, Gantt) as a printable HTML page, A3 landscape.
   Same cells, same fills, same equal row heights as the Excel file. Pure function, no DOM access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBSchedPdf = factory();
})(this, function () {
  'use strict';

  function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colIndex(a) { var n = 0; for (var i = 0; i < a.length; i++) n = n * 26 + a.charCodeAt(i) - 64; return n - 1; }

  function fmtNum(v, fmt) {
    if (typeof v !== 'number' || !isFinite(v)) return v == null ? '' : String(v);
    fmt = fmt || '';
    if (/%/.test(fmt)) { var pd = (/\.(0+)%/.exec(fmt) || [0, ''])[1].length; return (v * 100).toFixed(pd) + '%'; }
    var m = /\.([0#]+)/.exec(fmt), max = m ? m[1].length : (fmt ? 0 : 2), min = m ? (m[1].match(/0/g) || []).length : 0;
    var s = (Math.round(v * Math.pow(10, max)) / Math.pow(10, max)).toFixed(max);
    if (max > min && s.indexOf('.') >= 0) { var cut = s.length; while (cut > 0 && s.charAt(cut - 1) === '0' && s.length - cut < max - min) cut--; s = s.slice(0, cut); if (s.charAt(s.length - 1) === '.') s = s.slice(0, -1); }
    if (/,/.test(fmt) || !fmt) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = p.join('.'); }
    return s;
  }

  var curTh = null;   // the style of the workbook being drawn (set by html())
  function themeMod() { return typeof CBXlsxTheme !== 'undefined' ? CBXlsxTheme : (typeof module === 'object' && module.exports ? (function () { try { return require('./xlsx-theme.js'); } catch (e) { return null; } })() : null); }
  function cellStyle(s, fs) {
    s = s || {};
    var TH = themeMod();
    if (TH && curTh) s = TH.style(s, curTh) || s;   // the chosen look
    var css = [];
    if (s.fill && s.pat) css.push('background:repeating-linear-gradient(' + (s.pat === 'lightHorizontal' ? '0deg' : '135deg') + ',#' + (s.fg || '808080') + ' 0,#' + (s.fg || '808080') + ' 0.6pt,#' + s.fill + ' 0.6pt,#' + s.fill + ' 2.4pt)');
    else if (s.fill) css.push('background:#' + s.fill);
    css.push('color:#' + (s.color || '000'));
    if (s.font) css.push('font-family:' + s.font + ',Calibri,Arial,sans-serif');
    if (s.b) css.push('font-weight:700');
    if (s.i) css.push('font-style:italic');
    if (s.sz) css.push('font-size:' + (s.sz / 11 * fs).toFixed(2) + 'pt');
    css.push('text-align:' + (s.h === 'center' ? 'center' : s.h === 'right' ? 'right' : 'left'));
    css.push('vertical-align:' + (s.v === 'top' ? 'top' : s.v === 'bottom' ? 'bottom' : 'middle'));
    if (s.bd) { var W = { thin: '0.5pt solid #000', medium: '1.4pt solid #000', thick: '2pt solid #000', double: '2.2pt double #000' }; css.push('border-left:' + (W[s.bd.l] || 'none'), 'border-right:' + (W[s.bd.r] || 'none'), 'border-top:' + (W[s.bd.t] || 'none'), 'border-bottom:' + (W[s.bd.b] || 'none')); }
    else if (s.border === 'medium' || s.border === 'thick') css.push('border:1.2pt solid #555');
    else if (s.border) css.push('border:0.5pt solid #777');
    if (s.ind) css.push('padding-left:' + (2 + s.ind * 6) + 'pt');
    return css.join(';');
  }

  /* the blue title band of the Gantt pages: title, contractor, then the project information */
  function bannerHtml(b) {
    return '<div class="ban"><div class="bt">' + esc(b.title) + '</div>' + (b.dates ? '<div class="bd">' + esc(b.dates) + '</div>' : '') + '<div class="bi">' +
      (b.info || []).filter(function (x) { return x && x[1]; }).map(function (x) { return '<div>' + esc(x[0]) + ' ' + esc(x[1]) + '</div>'; }).join('') + '</div></div>';
  }

  /* one sheet as one or two tables: the title block above the header, then the table with its header row(s) repeated */
  function sheetHtml(sh, first) {
    var cols = sh.cols || [], ncol = cols.length;
    sh.rows.forEach(function (r) { if (r && r.length > ncol) ncol = r.length; });
    var total = 0, widths = [], vfin = -1, vrow = null;
    if (/^(Man Power|Equipment)$/.test(sh.name)) sh.rows.forEach(function (row) { if (!row || vrow) return; for (var q = 0; q < row.length; q++) if (row[q] && row[q].v === 'Finish') { vfin = q; vrow = row; } });
    for (var c = 0; c < ncol; c++) {
      widths[c] = cols[c] || 8.43;
      if (vrow && c > vfin && vrow[c] && typeof vrow[c].v === 'string') widths[c] = Math.min(widths[c], 4.6);   // vertical type headers need little width
      total += widths[c];
    }
    var fs = Math.max(4.2, Math.min(9, 1000 / (total * 0.62)));   // all columns across an A3 page
    var rowH = function (r) { var h = sh.heights && sh.heights[r]; return h ? (h / 11 * fs * 0.95) : 0; };
    // merged cells
    var span = {}, hidden = {};
    (sh.merges || []).forEach(function (m) {
      var q = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m); if (!q) return;
      var c0 = colIndex(q[1]), c1 = colIndex(q[3]), r0 = +q[2], r1 = +q[4];
      span[r0 + ':' + c0] = { cs: c1 - c0 + 1, rs: r1 - r0 + 1 };
      for (var r = r0; r <= r1; r++) for (var cc = c0; cc <= c1; cc++) if (r !== r0 || cc !== c0) hidden[r + ':' + cc] = true;
    });
    var pt = sh.printTitles, head0 = pt ? pt[0] : 0, head1 = pt ? pt[1] : 0;
    var colgroup = '<colgroup>' + widths.map(function (w) { return '<col style="width:' + (w / total * 100).toFixed(3) + '%">'; }).join('') + '</colgroup>';
    function rowHtml(row, r, inHead) {
      var tag = inHead ? 'th' : 'td', h = rowH(r), out = '<tr>';
      var finIdx = -1; if (inHead && row) for (var fc = 0; fc < row.length; fc++) if (row[fc] && row[fc].v === 'Finish') finIdx = fc;
      for (var c = 0; c < ncol; c++) {
        if (hidden[r + ':' + c]) continue;
        var cell = row && row[c], sp = span[r + ':' + c], v = cell ? cell.v : '';
        if (cell && typeof cell.f === 'string') { var sm = /^SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/.exec(cell.f); if (sm && sm[1] === sm[3]) { v = 0; var ci = colIndex(sm[1]); for (var rr = +sm[2]; rr <= +sm[4]; rr++) { var cc2 = sh.rows[rr - 1] && sh.rows[rr - 1][ci]; if (cc2 && typeof cc2.v === 'number') v += cc2.v; } } }
        var txt = typeof v === 'number' ? fmtNum(v, cell.s && cell.s.fmt) : v;
        var s = cell && cell.s ? cell.s : (row ? {} : {});
        var attrs = (sp && sp.cs > 1 ? ' colspan="' + sp.cs + '"' : '') + (sp && sp.rs > 1 ? ' rowspan="' + sp.rs + '"' : '');
        if (inHead && /^(Man Power|Equipment)$/.test(sh.name) && typeof txt === 'string' && txt && c > finIdx && finIdx >= 0  && !(sp && sp.cs > 1)) { out += '<th class="vh" style="' + cellStyle(s, fs) + '"><div class="vt">' + esc(txt) + '</div></th>'; continue; }
        var inner = h ? '<div class="c" style="height:' + h.toFixed(1) + 'pt">' + esc(txt) + '</div>' : esc(txt);
        out += '<' + tag + attrs + ' style="' + cellStyle(s, fs) + '">' + inner + '</' + tag + '>';
      }
      return out + '</tr>';
    }
    var top = '', head = '', body = '';
    sh.rows.forEach(function (row, i) {
      var r = i + 1;
      if (!row) { if (pt && r >= head0) body += '<tr class="gap"><td colspan="' + ncol + '"></td></tr>'; else if (!pt) top += '<tr class="gap"><td colspan="' + ncol + '"></td></tr>'; return; }
      if (sh.banner && r <= 6) return;   // the title block is drawn as the blue banner
      if (pt && r < head0) top += rowHtml(row, r, false);
      else if (pt && r <= head1) head += rowHtml(row, r, true);
      else body += rowHtml(row, r, false);
    });
    var cls = 'sheet' + (first ? '' : ' pb') + (sh.name === 'Gantt' ? ' gantt' : '');
    var h = '<section class="' + cls + '" style="font-size:' + fs.toFixed(2) + 'pt">';
    /* the title, the project information and the headings are the table head, so they come back on every page */
    if (top) top = '<table class="top">' + colgroup + '<tbody>' + top + '</tbody></table>';
    var each = (sh.banner ? bannerHtml(sh.banner) : '') + (sh.banner ? top : '');
    if (!sh.banner && top) h += top;
    h += '<table class="grid">' + colgroup + (head || each ? '<thead>' + (each ? '<tr><td class="each" colspan="' + ncol + '">' + each + '</td></tr>' : '') + head + '</thead>' : '') + '<tbody>' + body + '</tbody></table></section>';
    return h;
  }

  /* authority and signature line in the bottom margin of every printed page (page margin boxes) */
  function sbox(pos, text) { return '@bottom-' + pos + ' { content: "' + text + '"; width: 100%; white-space: pre; text-align: left; font: 8pt Calibri, Arial, sans-serif; vertical-align: top; margin-top: 2mm; } '; }
  /* schedule sheets: only Prepared By, spread over the whole width; the name takes most of it so a full name fits */
  function signCss() { return sbox('left', 'Prepared By :- ' + '_'.repeat(120) + '          Signature :- ' + '_'.repeat(42) + '          Date :- ' + '_'.repeat(30)); }

  function pageCss() { return '@page { size: A3 landscape; margin: 8mm 8mm 11mm 8mm; ' + signCss() + '}' +
    '* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
    'body { font-family: Calibri, Arial, sans-serif; margin: 0; color: #000; }' +
    'table { width: 100%; border-collapse: collapse; table-layout: fixed; }' +
    'thead { display: table-header-group; } tr { page-break-inside: avoid; }' +
    'td, th { padding: 1pt 2pt; overflow: hidden; line-height: 1.15; font-weight: normal; }' +
    'th { font-weight: 700; } .c { overflow: hidden; word-break: break-word; }' +
    'td.each { border: 0; padding: 0; overflow: visible; } tr.gap td { height: 6pt; } .top td { white-space: nowrap; overflow: visible; } .pb { page-break-before: always; }' +
    '.grid tbody td { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 0; } .grid tbody td > .c { height: 1.25em !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .grid thead th > .c { height: auto !important; } .grid .top td { overflow: visible; max-width: none; text-overflow: clip; } .grid .top td > .c { height: auto !important; overflow: visible; text-overflow: clip; }' +
    '.vt { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; margin: 0 auto; max-height: 120pt; text-align: left; } th.vh { padding: 2pt 0; vertical-align: bottom; }' +
    '.ban { margin: 0 0 4pt; } .ban .bt { background: #1f3864; color: #fff; font: 700 12pt Calibri, Arial, sans-serif; padding: 3pt 5pt; text-align: center; } .ban .bd { font: 700 9.5pt Calibri, Arial, sans-serif; text-align: center; padding: 3pt 0 2pt; }' +
    '.ban .bc { font-weight: 400; font-size: 9pt; } .ban .bi { font: 700 9pt Calibri, Arial, sans-serif; padding: 2pt 5pt; background: #d9e1f2; } .ban .bi span { margin-right: 16px; }' +
    '.sheet:not(.gantt) .grid th { background: #1f3864 !important; color: #fff !important; }' +
    '.gantt td, .gantt th { padding: 0 1pt; } .gpage { page-break-inside: avoid; break-inside: avoid; }'; }

  /* ---------- Classic Gantt print: plain black-and-white table and chart, like a Microsoft Project print-out ----------
     header block (project, client, location, contractor) + underlined title, ruled table, week scale, black bars,
     bracket summary bars, diamonds for milestones, legend and Prepared By / Sign / Date at the foot of every page */
  function ganttClassic(g) {
    var S = g.S, sc = g.sc, lb = g.labels || {}, PW = 1146, PH = 790, RH = 19, HEAD = 26, FS = 6.4, MAXL = 2;
    var RCm = themeMod(), RC = RCm && curTh && RCm.roleColors && !(g.layout === 'project' && curTh.id === 'project') ? RCm.roleColors(curTh) : null;   // the chosen style's colours (null = plain black and white)
    var PROJ = g.layout === 'project';   // the Project look: yellow header, weekday letters, blue bars, red critical, black summary bars with triangle ends
    var CBAR = RC ? '#' + RC.bar : PROJ ? '#4f81bd' : '#404040', CSUM = RC ? '#' + RC.bar : '#000', CHEAD = RC ? '#' + RC.head : PROJ ? '#fbd45a' : '#fff';
    if (g.compact || g.layout === 'compact') { RH = 12.5; FS = 5.4; MAXL = 1; }   // compact: one line per task, more rows on a page
    if (sc.sd == null) return '';
    var rows = [];
    if (g.summary) rows.push(g.summary);
    var ri0 = 0;
    (g.S.withBlocks ? g.S.withBlocks(sc, sc.rows) : sc.rows).forEach(function (r) { if (r.block) { rows.push(r); return; } if (!(g.hidden && g.hidden[ri0])) rows.push(r); ri0 += 1; });
    var CW = { unit: 24, qty: 40, rate: 44, amount: 58, days: 40, start: 54, finish: 54, pred: 56, succ: 56 };
    var sel = {}; (g.cols || []).forEach(function (x) { sel[x.k] = x.h; });
    var cols = [{ k: 'n', w: 20, h: 'ID' }, { k: 'no', w: 26, h: lb.no || 'No' }, { k: 'desc', w: 196, h: lb.task || 'Task Name' }];
    if (sel.qty) { cols.push({ k: 'unit', w: CW.unit, h: lb.unit || 'Unit' }); cols.push({ k: 'qty', w: CW.qty, h: sel.qty, num: true }); }
    ['rate', 'amount', 'days', 'start', 'finish', 'pred', 'succ'].forEach(function (k) { if (sel[k]) cols.push({ k: k, w: CW[k], h: sel[k], num: k === 'rate' || k === 'amount', mid: k === 'days' }); });
    var LABEL = cols.reduce(function (t, c) { return t + c.w; }, 0), a = sc.sd - ((S.dow(sc.sd) + 6) % 7), b = sc.fd, n = b - a + 1;
    var dw = Math.min(12, Math.max(2.2, (PW - LABEL - 2) / n)), TW = n * dw, W = LABEL + TW;
    var H0 = g.header || { title: '', info: g.info || [] };
    var info = (H0.info || []).filter(function (x) { return x && x[1]; });
    if (info.length === 4 && /ontract/i.test(String(info[0][0]))) info = [info[1], info[2], info[3], info[0]];   // Project, Client, Location, Contractor
    var IH = 46, FOOT = 56;
    var perPage = Math.max(8, Math.floor((PH - IH - HEAD - FOOT) / RH)), pages = Math.max(1, Math.ceil(rows.length / perPage));
    var by = (g.prog && g.prog.by) || {};
    var rowIdx = {}; rows.forEach(function (r, i) { rowIdx[String(r.id)] = i; });
    function X(d) { return LABEL + (d - a) * dw; }
    function wrap(txt, w, bold) {
      var m = Math.max(4, Math.floor(w / (FS * (bold ? 0.56 : 0.5)))), words = String(txt == null ? '' : txt).split(/\s+/), lines = [], cur = '';
      words.forEach(function (wd) { if ((cur + ' ' + wd).trim().length <= m) cur = (cur + ' ' + wd).trim(); else { if (cur) lines.push(cur); cur = wd; } });
      if (cur) lines.push(cur);
      if (lines.length > MAXL) { lines = lines.slice(0, MAXL); lines[MAXL - 1] = lines[MAXL - 1].slice(0, Math.max(1, m - 1)) + '…'; }
      return lines;
    }
    var infoSvg = info.map(function (x, k) { return '<text x="1" y="' + (9 + k * 9.6).toFixed(1) + '" font-size="7.4" font-weight="700">' + esc(x[0] + ' ' + x[1]) + '</text>'; }).join('') +
      (H0.title ? '<text x="' + (W / 2).toFixed(1) + '" y="10" font-size="8.6" font-weight="700" text-anchor="middle" text-decoration="underline">' + esc(H0.title) + '</text>' : '') +
      (lb.title2 ? '<text x="' + (W / 2).toFixed(1) + '" y="20.5" font-size="7.6" font-weight="700" text-anchor="middle" text-decoration="underline">' + esc(lb.title2) + '</text>' : '');
    var out = '';
    for (var pg = 0; pg < pages; pg++) {
      var r0 = pg * perPage, part = rows.slice(r0, r0 + perPage), BH = part.length * RH, y0 = HEAD, s = '', body = '';
      // table header + week scale
      s += '<rect x="0" y="0" width="' + W.toFixed(1) + '" height="' + HEAD + '" fill="' + CHEAD + '" stroke="' + (PROJ ? '#999' : '#000') + '" stroke-width=".5"/>';
      var cx = 0;
      cols.forEach(function (c) { s += '<text x="' + (cx + 2) + '" y="' + (HEAD / 2 + 2.4) + '" font-size="' + FS + '">' + esc(c.h) + '</text><line x1="' + (cx + c.w) + '" y1="0" x2="' + (cx + c.w) + '" y2="' + (PROJ ? HEAD : HEAD + BH) + '" stroke="' + (PROJ ? '#999' : '#000') + '" stroke-width=".4"/>'; cx += c.w; });
      if (PROJ) s += '<line x1="' + LABEL + '" y1="0" x2="' + LABEL + '" y2="' + (HEAD + BH) + '" stroke="#999" stroke-width=".5"/>';
      var curK = null, segA = a;
      if (PROJ) {   // week start date on the top row, weekday letters below, rest days shaded behind the rows
        var LET = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        for (var dp = a; dp <= b; dp++) {
          var xp = X(dp), mon = S.dow(dp) === 1, offp = S.isOff(sc.off, dp);
          if (mon) { s += '<line x1="' + xp.toFixed(2) + '" y1="1" x2="' + xp.toFixed(2) + '" y2="' + HEAD + '" stroke="#999" stroke-width=".4"/>'; var wk = Math.round((dp - a) / 7), every = dw * 7 >= 20 ? 1 : dw * 7 >= 10 ? 2 : 4; if (wk % every === 0) { var iso = S.fromDays(dp); s += '<text x="' + (xp + 2).toFixed(2) + '" y="9.5" font-size="5.4">' + esc(iso.slice(8) + '/' + iso.slice(5, 7)) + '</text>'; } }
          if (dw >= 4) s += '<line x1="' + xp.toFixed(2) + '" y1="13" x2="' + xp.toFixed(2) + '" y2="' + HEAD + '" stroke="#bbb" stroke-width=".3"/><text x="' + (xp + dw / 2).toFixed(2) + '" y="' + (HEAD - 3.4) + '" font-size="5" text-anchor="middle">' + LET[S.dow(dp)] + '</text>';
          if (offp) body += '<rect x="' + xp.toFixed(2) + '" y="' + HEAD + '" width="' + dw.toFixed(2) + '" height="' + BH + '" fill="#e6ecf4"/>';
        }
        s += '<line x1="' + LABEL + '" y1="13" x2="' + W.toFixed(1) + '" y2="13" stroke="#999" stroke-width=".4"/>';
      }
      function month(from, to, key) { if (PROJ) return; var x = X(from); s += '<line x1="' + x.toFixed(2) + '" y1="1" x2="' + x.toFixed(2) + '" y2="11" stroke="#000" stroke-width=".5"/>'; if ((to - from + 1) * dw >= 26) s += '<text x="' + (x + 2).toFixed(2) + '" y="9" font-size="6">' + esc(g.monthLabel ? g.monthLabel(key) : key) + '</text>'; }
      for (var d = a; d <= b; d++) { var k = g.keyFn ? g.keyFn(S.fromDays(d)) : S.fromDays(d).slice(0, 7); if (k !== curK) { if (curK != null) month(segA, d - 1, curK); curK = k; segA = d; } }
      month(segA, b, curK);
      var wkLines = '';
      for (var d2 = a; d2 <= b && !PROJ; d2++) if (S.dow(d2) === 1) {
        var x2 = X(d2);
        s += '<line x1="' + x2.toFixed(2) + '" y1="13" x2="' + x2.toFixed(2) + '" y2="' + HEAD + '" stroke="#000" stroke-width=".4"/>';
        if (dw * 7 >= 11) s += '<text x="' + (x2 + 1).toFixed(2) + '" y="' + (HEAD - 3) + '" font-size="5.2">' + esc(g.day ? g.day(S.fromDays(d2)) : S.fromDays(d2).slice(8)) + '</text>';
        wkLines += '<line x1="' + x2.toFixed(2) + '" y1="' + HEAD + '" x2="' + x2.toFixed(2) + '" y2="' + (HEAD + BH) + '" stroke="#bfbfbf" stroke-width=".35"/>';
      }
      body += wkLines;
      part.forEach(function (r, i) {
        var y = y0 + i * RH, bold = r.level < 2 || r.head || r.summary, isT = r.level === 2 && !r.head && !r.summary, gi = by[r.id];
        if (!PROJ) body += '<line x1="0" y1="' + (y + RH).toFixed(1) + '" x2="' + LABEL + '" y2="' + (y + RH).toFixed(1) + '" stroke="#000" stroke-width=".4"/>';
        var cx2 = 0;
        cols.forEach(function (c) {
          var v = '';
          if (c.k === 'n') v = r.summary ? '0' : r.n; else if (c.k === 'no') v = r.no || '';
          else if (c.k === 'desc') v = r.desc;
          else if (c.k === 'unit') v = isT || (!r.head && r.level === 2) ? (r.unit || '') : '';
          else if (c.k === 'qty') v = isT && r.qty > 0 ? (S.fmtNum ? S.fmtNum(r.qty) : r.qty) : '';
          else if (c.k === 'days') v = r.sd != null && r.dur != null ? (S.fmtNum ? S.fmtNum(r.dur) : r.dur) + ' ' + (lb.daysW || 'days') : '';
          else if (c.k === 'start') v = r.sd != null ? (g.fmtDate ? g.fmtDate(r.start) : r.start) : '';
          else if (c.k === 'finish') v = r.sd != null ? (g.fmtDate ? g.fmtDate(r.finish) : r.finish) : '';
          else if (c.k === 'pred') v = isT && r.sched ? S.formatLinks(r.preds, sc) : '';
          else v = g.cell ? g.cell(r, c.k) : '';
          var lines = c.k === 'desc' ? wrap(v, c.w - 5 - (r.depth || 0) * 4, bold) : [String(v == null ? '' : v)];
          var ind = c.k === 'desc' ? (r.depth || 0) * 4 : 0, ty = y + (lines.length === 1 ? RH / 2 + 2.2 : RH / 2 - 1.2);
          lines.forEach(function (ln, li) {
            var tx = c.num ? cx2 + c.w - 2 : c.mid ? cx2 + c.w / 2 : cx2 + 2 + ind;
            var lateTx = gi && gi.status === 'late' && c.k === 'desc';   // late: orange, bold, with a warning mark
            body += '<text x="' + tx.toFixed(1) + '" y="' + (ty + li * 7.4).toFixed(1) + '" font-size="' + FS + '"' + (bold || lateTx ? ' font-weight="700"' : '') + (lateTx ? ' fill="#c25e00"' : '') + (c.num ? ' text-anchor="end"' : c.mid ? ' text-anchor="middle"' : '') + '>' + (lateTx && li === 0 ? '\u26A0 ' : '') + esc(ln) + '</text>';
          });
          cx2 += c.w;
        });
        if (r.sd != null) {
          var x1 = X(r.sd), w = Math.max(dw * 0.8, (r.fd - r.sd + 1) * dw - 0.4), cy = y + RH / 2;
          if (isT && !(r.dur === 0)) {
            body += '<rect x="' + x1.toFixed(2) + '" y="' + (cy - 3.4).toFixed(1) + '" width="' + w.toFixed(2) + '" height="6.8" fill="' + (g.crit && r.critical ? '#c0392b' : CBAR) + '"' + (PROJ ? ' rx="0.8"' : ' stroke="#000" stroke-width=".3"') + '/>';
            if (PROJ) body += '<text x="' + (x1 + w + 3).toFixed(2) + '" y="' + (cy + 2).toFixed(1) + '" font-size="' + (FS - 0.4) + '">' + esc(String(r.desc || '').length > 34 ? String(r.desc).slice(0, 33) + '\u2026' : r.desc) + '</text>';
            if (gi && gi.status === 'late') body += '<rect x="' + (x1 - 0.6).toFixed(2) + '" y="' + (cy - 4).toFixed(1) + '" width="' + (w + 1.2).toFixed(2) + '" height="8" fill="none" stroke="#e67e22" stroke-width="1.1"/>';
            if (gi && gi.actual > 0) body += '<line x1="' + x1.toFixed(2) + '" y1="' + cy.toFixed(1) + '" x2="' + (x1 + w * Math.min(1, gi.actual)).toFixed(2) + '" y2="' + cy.toFixed(1) + '" stroke="' + (PROJ ? '#000' : '#fff') + '" stroke-width="' + (PROJ ? 1 : 1.5) + '"/>';
          } else if (isT) {
            body += '<path d="M' + x1.toFixed(2) + ' ' + (cy - 4) + 'l4 4l-4 4l-4 -4z" fill="#000"/>';
          } else {   // group and section rows: a black summary bar with a short tick down at both ends
            var bh = r.level === 0 || r.summary ? 3.4 : 2.6;
            if (PROJ) body += '<rect x="' + x1.toFixed(2) + '" y="' + (cy - 3.4).toFixed(1) + '" width="' + w.toFixed(2) + '" height="' + bh + '" fill="' + CSUM + '"/><path d="M' + x1.toFixed(2) + ' ' + (cy - 3.4).toFixed(1) + 'h4l-4 5.6z M' + (x1 + w).toFixed(2) + ' ' + (cy - 3.4).toFixed(1) + 'h-4l4 5.6z" fill="' + CSUM + '"/>';
            else body += '<rect x="' + x1.toFixed(2) + '" y="' + (cy - 3.4).toFixed(1) + '" width="' + w.toFixed(2) + '" height="' + bh + '" fill="' + CSUM + '"/>' +
              '<path d="M' + x1.toFixed(2) + ' ' + (cy - 3.4).toFixed(1) + 'v7.4h2.6v-3.6z M' + (x1 + w).toFixed(2) + ' ' + (cy - 3.4).toFixed(1) + 'v7.4h-2.6v-3.6z" fill="' + CSUM + '"/>';
          }
        }
      });
      var links = '';
      part.forEach(function (Q, qi) {
        if (g.links === false || !(Q.level === 2 && !Q.head) || !Q.sched || !Q.explicit) return;
        Q.preds.forEach(function (q) {
          var Pr = sc.byId[q.id], pi = rowIdx[String(q.id)];
          if (q.implicit || !Pr || pi == null || Pr.sd == null || Q.sd == null) return;
          pi -= r0; if (pi < 0 || pi >= part.length) return;
          var y1 = y0 + pi * RH + RH / 2, y2 = y0 + qi * RH + RH / 2, type = q.type, fromEnd = type === 'FS' || type === 'FF', toEnd = type === 'FF' || type === 'SF';
          var x1 = fromEnd ? X(Pr.fd + 1) - 0.4 : X(Pr.sd), x2 = toEnd ? X(Q.fd + 1) - 0.4 : X(Q.sd), sf = fromEnd ? 1 : -1, st = toEnd ? 1 : -1, ex = x1 + sf * 3, tx = x2 + st * 3, ym = y1 + (y2 >= y1 ? RH / 2 : -RH / 2), dd;
          if (sf === st) { var vx = sf > 0 ? Math.max(ex, tx) : Math.min(ex, tx); dd = 'M' + x1.toFixed(2) + ' ' + y1 + 'H' + vx.toFixed(2) + 'V' + y2 + 'H' + x2.toFixed(2); }
          else if ((sf > 0 && ex <= tx) || (sf < 0 && ex >= tx)) dd = 'M' + x1.toFixed(2) + ' ' + y1 + 'H' + tx.toFixed(2) + 'V' + y2 + 'H' + x2.toFixed(2);
          else dd = 'M' + x1.toFixed(2) + ' ' + y1 + 'H' + ex.toFixed(2) + 'V' + ym + 'H' + tx.toFixed(2) + 'V' + y2 + 'H' + x2.toFixed(2);
          var dir = st > 0 ? -1 : 1, lc = g.crit && Pr.critical && Q.critical ? '#c0392b' : '#000';
          links += '<path d="' + dd + '" fill="none" stroke="' + lc + '" stroke-width=".4"/><path d="M' + x2.toFixed(2) + ' ' + y2 + 'l' + (-dir * 2.6) + ' -1.6v3.2z" fill="' + lc + '"/>';
        });
      });
      // closing frame of the chart area, then the foot: contractor, legend, Prepared By / Sign / Date
      var fy = HEAD + BH + 8;
      if (!PROJ) s += '<rect x="0" y="0" width="' + W.toFixed(1) + '" height="' + (HEAD + BH) + '" fill="none" stroke="#000" stroke-width=".6"/>';
      var foot = '<rect x="0" y="' + fy + '" width="' + W.toFixed(1) + '" height="30" fill="none" stroke="#000" stroke-width=".5"/>' +
        '<text x="' + (LABEL * 0.2).toFixed(1) + '" y="' + (fy + 19) + '" font-size="9" font-weight="700">' + esc(g.contractor || '') + '</text>' +
        '<line x1="' + (LABEL * 0.55).toFixed(1) + '" y1="' + fy + '" x2="' + (LABEL * 0.55).toFixed(1) + '" y2="' + (fy + 30) + '" stroke="#000" stroke-width=".4"/>';
      var lg = [[lb.legTask || 'Task', 'bar'], [lb.legSummary || 'Summary', 'sum'], [lb.legMilestone || 'Milestone', 'dia'], [lb.legProgress || 'Progress', 'prog'], [lb.legLink || 'Link', 'link']].concat(g.crit ? [[lb.critical || 'Critical', 'crit']] : [], [['\u26A0 ' + (lb.late || 'Late'), 'late']]), lx = LABEL * 0.55 + 12;
      lg.forEach(function (q) {
        var yy = fy + 10;
        if (q[1] === 'bar') foot += '<rect x="' + lx + '" y="' + (yy - 3.4) + '" width="30" height="6.8" fill="' + CBAR + '"' + (PROJ ? '' : ' stroke="#000" stroke-width=".3"') + '/>';
        else if (q[1] === 'sum') foot += '<rect x="' + lx + '" y="' + (yy - 3.4) + '" width="30" height="3" fill="' + CSUM + '"/><path d="M' + lx + ' ' + (yy - 3.4) + 'v7h2.4v-3.4z M' + (lx + 30) + ' ' + (yy - 3.4) + 'v7h-2.4v-3.4z" fill="' + CSUM + '"/>';
        else if (q[1] === 'dia') foot += '<path d="M' + (lx + 15) + ' ' + (yy - 4) + 'l4 4l-4 4l-4 -4z" fill="#000"/>';
        else if (q[1] === 'prog') foot += '<rect x="' + lx + '" y="' + (yy - 3.4) + '" width="30" height="6.8" fill="' + CBAR + '" stroke="#000" stroke-width=".3"/><line x1="' + lx + '" y1="' + yy + '" x2="' + (lx + 18) + '" y2="' + yy + '" stroke="#fff" stroke-width="1.5"/>';
        else if (q[1] === 'crit') foot += '<rect x="' + lx + '" y="' + (yy - 3.4) + '" width="30" height="6.8" fill="#c0392b" stroke="#000" stroke-width=".3"/>';
        else if (q[1] === 'late') foot += '<rect x="' + lx + '" y="' + (yy - 4) + '" width="30" height="8" fill="none" stroke="#e67e22" stroke-width="1.1"/>';
        else foot += '<path d="M' + lx + ' ' + yy + 'h24v4" fill="none" stroke="#000" stroke-width=".4"/><path d="M' + (lx + 24) + ' ' + (yy + 6) + 'l-1.6 -2.8h3.2z" fill="#000"/>';
        foot += '<text x="' + (lx + 36) + '" y="' + (yy + 2.4) + '" font-size="5.8">' + esc(q[0]) + '</text>'; lx += 48 + String(q[0]).length * 3;
      });
      foot += // the Prepared By / Signature / Date line is the general one printed in the page margin
        '<text x="' + (W - 2).toFixed(1) + '" y="' + (fy + 40) + '" font-size="5.4" text-anchor="end">' + esc((lb.page || 'Page') + ' ' + (pg + 1) + '/' + pages) + '</text>';
      out += '<section class="gpage pb gclassic"><svg xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:auto" viewBox="0 0 ' + W.toFixed(1) + ' ' + (IH + HEAD + BH + FOOT).toFixed(1) + '" preserveAspectRatio="xMinYMin meet" font-family="Calibri, Arial, sans-serif">' + infoSvg +
        '<g transform="translate(0,' + IH + ')">' + s + body + links + foot + '</g></svg></section>';
    }
    return out;
  }

  /* ---------- Gantt pages: the same chart as on screen, drawn as vector graphics ----------
     g = { S, sc, prog, hidden[], asOf, title, fmtDate(iso), monthLabel(key), keyFn(iso), day(iso), labels{} } */
  function ganttHtml(g) {
    if (g.classic) return ganttClassic(g);
    var S = g.S, sc = g.sc, lb = g.labels || {}, PW = 1146, PH = 770, RH = 13.5, HEAD = 40, FOOT = 18;
    if (g.compact) RH = 10;   // compact: smaller rows, more of them on a page
    if (sc.sd == null) return '';
    var rows = [];
    if (g.summary) rows.push(g.summary);           // the whole project, first line of the first page
    var ri0 = 0;
    (g.S.withBlocks ? g.S.withBlocks(sc, sc.rows) : sc.rows).forEach(function (r) { if (r.block) { rows.push(r); return; } if (!(g.hidden && g.hidden[ri0])) rows.push(r); ri0 += 1; });
    var CW = { qty: 44, rate: 44, amount: 56, days: 28, start: 44, finish: 44, pred: 58, succ: 58 };
    var cols = [{ k: 'n', w: 24, h: '#' }, { k: 'desc', w: 214, h: lb.task || 'Task' }];
    (g.cols || [{ k: 'days', h: lb.days || 'Days' }, { k: 'start', h: lb.start || 'Start' }, { k: 'finish', h: lb.finish || 'Finish' }, { k: 'pred', h: lb.pred || 'Pred.' }]).forEach(function (x) { cols.push({ k: x.k, w: CW[x.k] || 44, h: x.h }); });
    var LABEL = cols.reduce(function (t, c) { return t + c.w; }, 0), a = sc.sd - ((S.dow(sc.sd) + 6) % 7), b = sc.fd, n = b - a + 1;
    var dw = Math.min(16, (PW - LABEL - 2) / n), TW = n * dw, W = LABEL + TW;
    var H0 = g.header || { title: '', dates: '', info: g.info || [] };
    var infoLines = (H0.info || []).filter(function (x) { return x && x[1]; }).map(function (x) { return x[0] + ' ' + x[1]; }), IH = (H0.title || infoLines.length) ? (H0.title ? 14 : 0) + (H0.dates ? 10 : 0) + infoLines.length * 9.4 + 4 : 0;
    var perPage = Math.max(8, Math.floor((PH - IH - HEAD - FOOT) / RH)), pages = Math.max(1, Math.ceil(rows.length / perPage));
    var today = S.toDays(g.asOf || ''), by = (g.prog && g.prog.by) || {}, FS = g.compact ? 5.4 : 6.2;
    var rowIdx = {}; rows.forEach(function (r, i) { rowIdx[String(r.id)] = i; });
    function cut(txt, w, bold) { var m = Math.max(2, Math.floor(w / (FS * (bold ? 0.56 : 0.5)))); txt = String(txt == null ? '' : txt); return txt.length > m ? txt.slice(0, m - 1) + '…' : txt; }
    function X(d) { return LABEL + (d - a) * dw; }
    var out = '';
    /* project information above every page: contractor, project, client, location, dates */
    var infoSvg = (H0.title ? '<text x="' + (W / 2).toFixed(1) + '" y="10.5" font-size="10" font-weight="700" text-anchor="middle">' + esc(H0.title) + '</text>' : '') +
      (H0.dates ? '<text x="' + (W / 2).toFixed(1) + '" y="' + (H0.title ? 22 : 9) + '" font-size="7.6" font-weight="700" text-anchor="middle">' + esc(H0.dates) + '</text>' : '') +
      infoLines.map(function (t, k) { return '<text x="1" y="' + ((H0.title ? 14 : 0) + (H0.dates ? 10 : 0) + 8 + k * 9.4).toFixed(1) + '" font-size="7.4" font-weight="700">' + esc(t) + '</text>'; }).join('');
    for (var pg = 0; pg < pages; pg++) {
      var r0 = pg * perPage, part = rows.slice(r0, r0 + perPage), H = HEAD + part.length * RH + 2, s = '';
      // header: months band, then days (or weeks when they are too narrow)
      s += '<rect x="0" y="0" width="' + W + '" height="' + HEAD + '" fill="#1f3864"/>';
      s += '<text x="4" y="11" font-size="9" font-weight="700" fill="#fff">' + esc(g.title || '') + '</text>';
      s += '<text x="' + (LABEL - 4) + '" y="11" font-size="7" fill="#d9e1f2" text-anchor="end">' + esc((lb.page || 'Page') + ' ' + (pg + 1) + '/' + pages) + '</text>';
      var curK = null, segA = a;
      function month(from, to, key) { var x = X(from), w = (to - from + 1) * dw; s += '<rect x="' + x.toFixed(2) + '" y="14" width="' + w.toFixed(2) + '" height="12" fill="#d9e1f2" stroke="#fff" stroke-width=".6"/>'; if (w >= 30) s += '<text x="' + (x + 2).toFixed(2) + '" y="22.6" font-size="6.2" font-weight="700" fill="#1f3864">' + esc(g.monthLabel ? g.monthLabel(key) : key) + '</text>'; }
      for (var d = a; d <= b; d++) { var k = g.keyFn ? g.keyFn(S.fromDays(d)) : S.fromDays(d).slice(0, 7); if (k !== curK) { if (curK != null) month(segA, d - 1, curK); curK = k; segA = d; } }
      month(segA, b, curK);
      cols.forEach(function (c, i) { var x0 = cols.slice(0, i).reduce(function (t, q) { return t + q.w; }, 0); s += '<text x="' + (x0 + 2) + '" y="35" font-size="6.2" font-weight="700" fill="#fff">' + esc(c.h) + '</text>'; });
      var showDay = dw >= 7, showWk = !showDay && dw * 7 >= 15;
      for (var d2 = a; d2 <= b; d2++) {
        var off = S.isOff(sc.off, d2), x = X(d2);
        s += '<rect x="' + x.toFixed(2) + '" y="27" width="' + dw.toFixed(2) + '" height="12" fill="' + (off ? '#e7e6e6' : '#f2f2f2') + '" stroke="#fff" stroke-width=".3"/>';
      }
      for (var d2b = a; d2b <= b; d2b++) {   // the numbers after every box, so a later box never covers an earlier number
        if (showDay || (showWk && S.dow(d2b) === 1)) s += '<text x="' + (X(d2b) + (showDay ? dw / 2 : 0.6)).toFixed(2) + '" y="35.6" font-size="' + (showDay ? 5.4 : 5.6) + '" text-anchor="' + (showDay ? 'middle' : 'start') + '" fill="#333">' + esc(g.day ? g.day(S.fromDays(d2b)) : S.fromDays(d2b).slice(8)) + '</text>';
      }
      // rest-day stripes behind the rows, month lines, row lines
      var body = '';
      for (var d3 = a; d3 <= b; d3++) if (S.isOff(sc.off, d3)) body += '<rect x="' + X(d3).toFixed(2) + '" y="' + HEAD + '" width="' + dw.toFixed(2) + '" height="' + (part.length * RH) + '" fill="#f3f3f3"/>';
      var lastK = null;
      for (var d4 = a; d4 <= b; d4++) { var k4 = g.keyFn ? g.keyFn(S.fromDays(d4)) : S.fromDays(d4).slice(0, 7); if (k4 !== lastK) { if (lastK != null) body += '<line x1="' + X(d4).toFixed(2) + '" y1="' + HEAD + '" x2="' + X(d4).toFixed(2) + '" y2="' + (HEAD + part.length * RH) + '" stroke="#c9c9c9" stroke-width=".4"/>'; lastK = k4; } }
      part.forEach(function (r, i) {
        var y = HEAD + i * RH, bold = r.level < 2 || r.head, isT = r.level === 2 && !r.head, gi = by[r.id];
        body += '<line x1="0" y1="' + (y + RH).toFixed(1) + '" x2="' + W + '" y2="' + (y + RH).toFixed(1) + '" stroke="#e1e1e1" stroke-width=".4"/>';
        if (r.summary) body += '<rect x="0" y="' + y.toFixed(1) + '" width="' + LABEL + '" height="' + RH + '" fill="#d9e1f2"/>';
        else if (r.level === 0) body += '<rect x="0" y="' + y.toFixed(1) + '" width="' + LABEL + '" height="' + RH + '" fill="#e9edf5"/>';
        else if (bold) body += '<rect x="0" y="' + y.toFixed(1) + '" width="' + LABEL + '" height="' + RH + '" fill="#f4f6fa"/>';
        var cx = 0;
        cols.forEach(function (c) {
          var v = '';
          if (c.k === 'n') v = r.n; else if (c.k === 'desc') v = (r.no ? r.no + ' ' : '') + r.desc;
          else if (c.k === 'days') v = r.sd != null && r.dur != null ? S.fmtNum ? S.fmtNum(r.dur) : r.dur : '';
          else if (c.k === 'start') v = r.sd != null ? (g.fmtDate ? g.fmtDate(r.start) : r.start) : ''; else if (c.k === 'finish') v = r.sd != null ? (g.fmtDate ? g.fmtDate(r.finish) : r.finish) : '';
          else if (c.k === 'pred') v = isT && r.sched ? S.formatLinks(r.preds, sc) : '';
          else v = g.cell ? g.cell(r, c.k) : '';
          var ind = c.k === 'desc' ? (r.depth || 0) * 4 : 0;
          body += '<text x="' + (cx + 2 + ind) + '" y="' + (y + RH - 3.8).toFixed(1) + '" font-size="' + FS + '"' + (bold ? ' font-weight="700"' : '') + (gi && gi.status === 'late' && c.k === 'desc' ? ' fill="#c25e00" font-weight="700"' : '') + '>' + (gi && gi.status === 'late' && c.k === 'desc' ? '\u26A0 ' : '') + esc(cut(v, c.w - 3 - ind - (gi && gi.status === 'late' && c.k === 'desc' ? 5 : 0), bold)) + '</text>';
          cx += c.w;
        });
        if (r.sd != null) {
          var x1 = X(r.sd), w = Math.max(dw - 0.6, (r.fd - r.sd + 1) * dw - 0.6), by0 = y + 3.2, bh = isT ? 7.2 : 4.2;
          var crit = isT && r.critical && !!g.crit, col = r.level === 0 ? '#1f3864' : bold ? '#8ea9db' : crit ? '#c0392b' : '#2f75b5';
          if (isT) {
            body += '<rect x="' + x1.toFixed(2) + '" y="' + by0.toFixed(1) + '" width="' + w.toFixed(2) + '" height="' + bh + '" rx="1" fill="' + col + '"/>';
            if (gi && gi.actual > 0) body += '<rect x="' + x1.toFixed(2) + '" y="' + by0.toFixed(1) + '" width="' + (w * Math.min(1, gi.actual)).toFixed(2) + '" height="' + bh + '" rx="1" fill="#000" fill-opacity=".38"/>';
            if (gi && gi.planned > 0) body += '<rect x="' + x1.toFixed(2) + '" y="' + (by0 + bh + 0.6).toFixed(1) + '" width="' + (w * Math.min(1, gi.planned)).toFixed(2) + '" height="1.4" fill="#e0a526"/>';
            if (gi && gi.status === 'late') body += '<rect x="' + x1.toFixed(2) + '" y="' + by0.toFixed(1) + '" width="' + w.toFixed(2) + '" height="' + bh + '" rx="1" fill="none" stroke="#e67e22" stroke-width="1.1"/>';
            if (w >= 24) body += '<text x="' + (x1 + 2).toFixed(2) + '" y="' + (by0 + 5.6).toFixed(1) + '" font-size="5.2" fill="#fff">' + esc(gi && gi.actual > 0 ? Math.round(gi.actual * 100) + '%' : (S.fmtNum ? S.fmtNum(r.dur) : r.dur) + (lb.d || 'd')) + '</text>';
          } else {   // section and group rows: a bracket, like a summary bar
            // thin summary bar with short end ticks
            body += '<rect x="' + x1.toFixed(2) + '" y="' + (by0 + 1).toFixed(1) + '" width="' + w.toFixed(2) + '" height="1.8" fill="' + col + '"/>';
            body += '<rect x="' + x1.toFixed(2) + '" y="' + (by0 + 1).toFixed(1) + '" width="1.2" height="4.6" fill="' + col + '"/><rect x="' + (x1 + w - 1.2).toFixed(2) + '" y="' + (by0 + 1).toFixed(1) + '" width="1.2" height="4.6" fill="' + col + '"/>';
            if (gi && gi.actual > 0 && w >= 24) body += '<text x="' + (x1 + w + 2).toFixed(2) + '" y="' + (by0 + 4.6).toFixed(1) + '" font-size="5.2" fill="#444">' + Math.round(gi.actual * 100) + '%</text>';
          }
        }
      });
      // links between tasks on this page
      var links = '';
      part.forEach(function (Q, qi) {
        if (g.links === false || !(Q.level === 2 && !Q.head) || !Q.sched || !Q.explicit) return;   // the Links check box on the Gantt screen
        Q.preds.forEach(function (q) {
          var Pr = sc.byId[q.id], pi = rowIdx[String(q.id)];
          if (q.implicit || !Pr || pi == null || Pr.sd == null || Q.sd == null) return;
          pi -= r0; if (pi < 0 || pi >= part.length) return;
          var y1 = HEAD + pi * RH + RH / 2, y2 = HEAD + qi * RH + RH / 2, type = q.type, fromEnd = type === 'FS' || type === 'FF', toEnd = type === 'FF' || type === 'SF';
          var x1 = fromEnd ? X(Pr.fd + 1) - 0.6 : X(Pr.sd), x2 = toEnd ? X(Q.fd + 1) - 0.6 : X(Q.sd), sf = fromEnd ? 1 : -1, st = toEnd ? 1 : -1, ex = x1 + sf * 3, tx = x2 + st * 3, ym = y1 + (y2 >= y1 ? RH / 2 : -RH / 2), dd;
          if (sf === st) { var vx = sf > 0 ? Math.max(ex, tx) : Math.min(ex, tx); dd = 'M' + x1.toFixed(2) + ' ' + y1 + 'H' + vx.toFixed(2) + 'V' + y2 + 'H' + x2.toFixed(2); }
          else if ((sf > 0 && ex <= tx) || (sf < 0 && ex >= tx)) dd = 'M' + x1.toFixed(2) + ' ' + y1 + 'H' + tx.toFixed(2) + 'V' + y2 + 'H' + x2.toFixed(2);
          else dd = 'M' + x1.toFixed(2) + ' ' + y1 + 'H' + ex.toFixed(2) + 'V' + ym + 'H' + tx.toFixed(2) + 'V' + y2 + 'H' + x2.toFixed(2);
          var cc = Q.conflict ? '#e67e22' : g.crit && Pr.critical && Q.critical ? '#c0392b' : '#555', dir = st > 0 ? -1 : 1;
          links += '<path d="' + dd + '" fill="none" stroke="' + cc + '" stroke-width=".55"/><path d="M' + x2.toFixed(2) + ' ' + y2 + 'l' + (-dir * 2.6) + ' -1.6v3.2z" fill="' + cc + '"/>';
        });
      });
      var tl = '';
      if (today >= a && today <= b) tl = '<line x1="' + (X(today) + dw / 2).toFixed(2) + '" y1="' + (HEAD - 2) + '" x2="' + (X(today) + dw / 2).toFixed(2) + '" y2="' + (HEAD + part.length * RH) + '" stroke="#e03a2f" stroke-width="1"/><text x="' + (X(today) + dw / 2 + 2).toFixed(2) + '" y="' + (HEAD - 3) + '" font-size="5.4" fill="#e03a2f">' + esc(lb.today || 'Today') + '</text>';
      // legend
      var lx = 4, ly = H + 9, leg = '';
      [['#1f3864', lb.group || 'Group'], ['#8ea9db', lb.section || 'Section'], ['#2f75b5', lb.taskL || 'Task'], ].concat(g.crit ? [['#c0392b', lb.critical || 'Critical']] : [], [['#e67e22', '\u26A0 ' + (lb.late || 'Late')], ['#e0a526', lb.plan || 'Planned'], ['#555', lb.done || 'Actual (dark part of the bar)'], ['#e03a2f', lb.today || 'Today']]).forEach(function (q) {
        leg += '<rect x="' + lx + '" y="' + (ly - 5) + '" width="9" height="5" fill="' + q[0] + '"/><text x="' + (lx + 12) + '" y="' + ly + '" font-size="5.8">' + esc(q[1]) + '</text>'; lx += 24 + String(q[1]).length * 3.1;
      });
      out += '<section class="gpage pb"><svg xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:auto" viewBox="0 0 ' + W.toFixed(1) + ' ' + (H + FOOT + IH).toFixed(1) + '" preserveAspectRatio="xMinYMin meet" font-family="Calibri, Arial, sans-serif">' + infoSvg + '<g transform="translate(0,' + IH.toFixed(1) + ')">' + s + body + links + tl + leg + '</g></svg></section>';
    }
    return out;
  }

  /* wb: the workbook from CBSchedExcel.workbook(); g (optional): what ganttHtml needs, to replace the grid Gantt sheet by vector pages;
     returns a full HTML document */
  function html(wb, title, lang, g) {
    curTh = wb.theme || (g && g.theme) || null;
    try { return html2(wb, title, lang, g); } finally { curTh = null; }
  }
  /* compact rows on the table sheets: tighter cells, more rows per page */
  var COMPACT_CSS = '.sheet:not(.gantt) td, .sheet:not(.gantt) th { padding: 0 2pt; line-height: 1.0; } .sheet:not(.gantt) .grid tbody td > .c { height: 1.05em !important; } .sheet:not(.gantt) .grid { font-size: 92%; }';
  /* layout for the table sheets (the Gantt draws its own): classic = as built; colour = banded rows and a lighter header band; project = soft rules */
  var LAYOUT_CSS = {
    colour: '.sheet:not(.gantt) .grid th { background: #2f75b5 !important; } .sheet:not(.gantt) .grid tbody tr:nth-child(even) td { background-color: #eef3fa; }',
    project: '.sheet:not(.gantt) td, .sheet:not(.gantt) th { border-color: #a6a6a6 !important; } .sheet:not(.gantt) .grid tbody tr:nth-child(even) td { background-color: #f7f7f7; }'
  };
  function html2(wb, title, lang, g) {
    var sheets = wb.sheets.filter(function (sh) { return !(g && sh.name === 'Gantt'); });
    var body = sheets.map(function (sh, i) { return sheetHtml(sh, i === 0); }).join('') + (g ? ganttHtml(g) : '');
    var out = '<!doctype html><html lang="' + esc(lang || 'en') + '"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + pageCss() + (wb.compact ? COMPACT_CSS : '') + (LAYOUT_CSS[wb.layout] || '') + '</style></head><body>' + body + '</body></html>';
    var TH = themeMod();
    return TH && TH.tint && curTh ? TH.tint(out, curTh) : out;   // banner, header band and Gantt bars follow the chosen style
  }

  return { html: html, fmtNum: fmtNum, ganttHtml: ganttHtml };
});
