/* Minimal .xlsx writer (no dependencies). Builds a workbook with styled cells, formulas
   (with cached values), merged cells and column widths, stored in an uncompressed zip.

   CBXlsx.build({ sheets: [{ name, cols: [width...], rows: [[cell...]...], merges: ['A1:B2'],
                              heights: { rowNumber: points }, landscape: true }] }) -> Uint8Array
   cell: null | number | string | { v: value, f: 'formula without =', s: style }
   style: { b, i, sz, font, h: left|center|right, v: top|center|bottom, wrap, border: 'thin'|'medium'|'thick',
            fill: 'RRGGBB', fmt: number format, color: 'RRGGBB' } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBXlsx = factory();
})(this, function () {
  'use strict';

  /* sheets without project rows of their own (the rate analyses, price lists): the project information in the printed page header.
     info: { project, client, location, contractor } */
  function infoHeader(o) {
    if (!o) return '';
    function p(label, v) { v = String(v || '').replace(/\s+/g, ' ').trim(); if (v.length > 34) v = v.slice(0, 33) + '…'; return v ? label + ' :- ' + v.replace(/&/g, '&&') : ''; }
    var a = [p('Project', o.project), p('Client', o.client)].filter(Boolean).join('     '), b = [p('Location', o.location), p('Contractor', o.contractor)].filter(Boolean).join('     ');
    return a || b ? '&amp;L&amp;7' + esc([a, b].filter(Boolean).join('\n')) : '';
  }
  /* The signature line in the printed footer. scaleWithDoc="0": a wide sheet is shrunk to the page width, but its signature line is not,
     so it is as easy to read and to write on as on the other sheets. The lengths are made for A4 with 0.5 inch margins. */
  /* Excel takes at most 255 characters in a header or a footer. */
  function footerXml(sh) {
    if (!sh.sign) return sh.footer ? '<headerFooter><oddFooter>&amp;CPage &amp;P of &amp;N</oddFooter></headerFooter>' : '';
    function u(n) { return new Array(n + 1).join('_'); }
    function part(who, a, b, c) { return who + ' By :- ' + u(a) + ' Signature :- ' + u(b) + ' Date :- ' + u(c); }
    var land = sh.landscape, len = land ? [25, 11, 6] : [20, 11, 7], sz = '&amp;' + (land ? 6 : 5), foot;
    if (sh.sign === 'line') foot = '&amp;L&amp;7' + part('Prepared', 84, 40, 32).replace(' Signature', '   Signature').replace(' Date', '   Date');   // schedule sheets: Prepared By is enough
    else foot = [['&amp;L', 'Prepared'], ['&amp;C', 'Checked'], ['&amp;R', 'Approved']].map(function (x) { return x[0] + sz + part.apply(null, [x[1]].concat(len)); }).join('');
    return '<headerFooter scaleWithDoc="0"><oddHeader>' + infoHeader(sh.info) + '&amp;R&amp;7Page &amp;P of &amp;N</oddHeader><oddFooter>' + foot + '</oddFooter></headerFooter>';
  }
  function esc(v) {
    return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function colName(i) { // 0 -> A
    var s = '';
    i += 1;
    while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }

  /* ---------- zip (store only) ---------- */
  var crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    var u = unescape(encodeURIComponent(s)), out = new Uint8Array(u.length);
    for (var i = 0; i < u.length; i++) out[i] = u.charCodeAt(i);
    return out;
  }

  function zip(files) { // files: [{ name, data: string }]
    var parts = [], central = [], offset = 0;
    function u16(n) { return [n & 255, (n >>> 8) & 255]; }
    function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = utf8(f.name), data = utf8(f.data), crc = crc32(data);
      var local = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(local), name, data);
      central.push({ name: name, crc: crc, size: data.length, offset: offset });
      offset += local.length + name.length + data.length;
    });
    var cdStart = offset, cdSize = 0;
    central.forEach(function (c) {
      var h = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(c.crc), u32(c.size), u32(c.size), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
      parts.push(new Uint8Array(h), c.name);
      cdSize += h.length + c.name.length;
    });
    parts.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdSize), u32(cdStart), u16(0))));
    var total = 0;
    parts.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total), pos = 0;
    parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  /* ---------- styles ---------- */
  function Styles() {
    this.fonts = []; this.fills = []; this.borders = []; this.fmts = []; this.xfs = []; this.keys = {};
    this.fonts.push('<font><sz val="11"/><name val="Calibri"/></font>');
    this.fills.push('<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>');
    this.borders.push('<border><left/><right/><top/><bottom/><diagonal/></border>');
    this.xfs.push('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');
  }
  Styles.prototype.idx = function (list, xml) {
    var i = list.indexOf(xml);
    if (i < 0) { list.push(xml); i = list.length - 1; }
    return i;
  };
  Styles.prototype.get = function (s) {
    if (!s) return 0;
    if (this.theme) s = this.theme.style(s);   // CBXlsxTheme: the chosen look
    var key = JSON.stringify(s);
    if (this.keys[key] != null) return this.keys[key];
    var font = '<font>' + (s.b ? '<b/>' : '') + (s.i ? '<i/>' : '') + '<sz val="' + (s.sz || 11) + '"/>' +
      (s.color ? '<color rgb="FF' + s.color + '"/>' : '') + '<name val="' + esc(s.font || 'Calibri') + '"/></font>';
    var fontId = this.idx(this.fonts, font);
    var fillId = s.fill ? this.idx(this.fills, s.pat ? '<fill><patternFill patternType="' + s.pat + '"><fgColor rgb="FF' + (s.fg || '808080') + '"/><bgColor rgb="FF' + s.fill + '"/></patternFill></fill>' : '<fill><patternFill patternType="solid"><fgColor rgb="FF' + s.fill + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
    /* border: one style for all four sides, or bd: { l, r, t, b } with a style (thin, medium, double ...) per side */
    var bdm = s.bd || (s.border ? { l: s.border, r: s.border, t: s.border, b: s.border } : null);
    var side = function (n) { var st = bdm && bdm[{ left: 'l', right: 'r', top: 't', bottom: 'b' }[n]]; return st ? '<' + n + ' style="' + st + '">' + (s.bc ? '<color rgb="FF' + s.bc + '"/>' : '<color auto="1"/>') + '</' + n + '>' : '<' + n + '/>'; };
    var borderId = bdm ? this.idx(this.borders, '<border>' + side('left') + side('right') + side('top') + side('bottom') + '<diagonal/></border>') : 0;
    var fmtId = 0;
    if (s.fmt) {
      var f = this.fmts.indexOf(s.fmt);
      if (f < 0) { this.fmts.push(s.fmt); f = this.fmts.length - 1; }
      fmtId = 164 + f;
    }
    var align = (s.h || s.v || s.wrap || s.ind || s.shrink || s.rot) ? '<alignment' + (s.h || s.ind ? ' horizontal="' + (s.h || 'left') + '"' : '') + (s.ind ? ' indent="' + s.ind + '"' : '') + ' vertical="' + (s.v || 'center') + '"' + (s.wrap ? ' wrapText="1"' : '') + (s.shrink ? ' shrinkToFit="1"' : '') + (s.rot ? ' textRotation="' + s.rot + '"' : '') + '/>' : '';
    this.xfs.push('<xf numFmtId="' + fmtId + '" fontId="' + fontId + '" fillId="' + fillId + '" borderId="' + borderId + '" xfId="0"' +
      (fmtId ? ' applyNumberFormat="1"' : '') + ' applyFont="1"' + (fillId ? ' applyFill="1"' : '') + (borderId ? ' applyBorder="1"' : '') +
      (align ? ' applyAlignment="1">' + align + '</xf>' : '/>'));
    this.keys[key] = this.xfs.length - 1;
    return this.keys[key];
  };
  Styles.prototype.xml = function () {
    var fm = this.fmts.map(function (f, i) { return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + esc(f) + '"/>'; }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (fm ? '<numFmts count="' + this.fmts.length + '">' + fm + '</numFmts>' : '') +
      '<fonts count="' + this.fonts.length + '">' + this.fonts.join('') + '</fonts>' +
      '<fills count="' + this.fills.length + '">' + this.fills.join('') + '</fills>' +
      '<borders count="' + this.borders.length + '">' + this.borders.join('') + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + this.xfs.length + '">' + this.xfs.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  };

  /* ---------- sheets ---------- */
  function sheetXml(sh, styles) {
    var rows = '';
    (sh.rows || []).forEach(function (row, r) {
      if (!row) return;
      var cells = '';
      row.forEach(function (cell, c) {
        if (cell == null) return;
        var o = (typeof cell === 'object') ? cell : { v: cell };
        var ref = colName(c) + (r + 1);
        var os = o.s;
        if (sh.sign && os) os = dress(os);
        if (styles.layout && os && os.border && !os.fill && r % 2 === 0 && r > 3) os = Object.assign({}, os, { fill: styles.layout === 'colour' ? 'EAF1FA' : 'F5F5F5' });   // banded rows on the bordered, unfilled cells
        var s = styles.get(os);
        var sa = s ? ' s="' + s + '"' : '';
        if (o.f != null) {
          var cached = typeof o.v === 'number' && isFinite(o.v) ? '<v>' + o.v + '</v>' : '';
          cells += '<c r="' + ref + '"' + sa + '><f>' + esc(o.f) + '</f>' + cached + '</c>';
        } else if (typeof o.v === 'number' && isFinite(o.v)) {
          cells += '<c r="' + ref + '"' + sa + '><v>' + o.v + '</v></c>';
        } else if (o.v == null || o.v === '') {
          cells += '<c r="' + ref + '"' + sa + '/>';
        } else {
          cells += '<c r="' + ref + '"' + sa + ' t="inlineStr"><is><t xml:space="preserve">' + esc(o.v) + '</t></is></c>';
        }
      });
      var h = sh.heights && sh.heights[r + 1], sc = styles.theme && styles.theme.scale ? styles.theme.scale() : null;
      var rk = (sc ? sc.rows : 1) * (styles.compact ? 0.8 : 1);   // compact rows: 20% lower rows
      if (h && rk !== 1) h = Math.round(h * rk * 10) / 10;
      else if (!h && rk !== 1) h = Math.round(15 * rk * 10) / 10;
      rows += '<row r="' + (r + 1) + '"' + (h ? ' ht="' + h + '" customHeight="1"' : '') + '>' + cells + '</row>';
    });
    var cols = (sh.cols || []).map(function (w, i) {
      var sc2 = styles.theme && styles.theme.scale ? styles.theme.scale() : null; if (w && sc2 && sc2.cols !== 1) w = Math.round(w * sc2.cols * 100) / 100;
      return w ? '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>' : '';
    }).join('');
    var merges = (sh.merges || []).length
      ? '<mergeCells count="' + sh.merges.length + '">' + sh.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView workbookViewId="0"' + (sh.hideGrid || sh.sign ? ' showGridLines="0"' : '') + (sh.zoom ? ' zoomScale="' + sh.zoom + '" zoomScaleNormal="' + sh.zoom + '"' : '') + '>' +
        (sh.freezeRows ? '<pane ySplit="' + sh.freezeRows + '" topLeftCell="A' + (sh.freezeRows + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + (sh.freezeRows + 1) + '" sqref="A' + (sh.freezeRows + 1) + '"/>' : '') +
        '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>' +
      (cols ? '<cols>' + cols + '</cols>' : '') +
      '<sheetData>' + rows + '</sheetData>' + merges +
      '<pageMargins left="' + ((sh.margins || {}).l || 0.5) + '" right="' + ((sh.margins || {}).r || 0.5) + '" top="' + ((sh.margins || {}).t || 0.6) + '" bottom="' + (sh.sign ? Math.max(0.7, (sh.margins || {}).b || 0) : ((sh.margins || {}).b || 0.6)) + '" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="' + (sh.landscape ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/>' +
      footerXml(sh) +
      ((sh.rowBreaks || []).length ? '<rowBreaks count="' + sh.rowBreaks.length + '" manualBreakCount="' + sh.rowBreaks.length + '">' + sh.rowBreaks.map(function (b) { return '<brk id="' + b + '" max="16383" man="1"/>'; }).join('') + '</rowBreaks>' : '') +
      '</worksheet>';
  }

  /* repeat the header rows on every printed page: sheet.printTitles = [firstRow, lastRow]; a schedule sheet (banner) also repeats its title and project rows */
  function definedNames(sheets) {
    var out = sheets.map(function (s, i) {
      if (!s.printTitles) return '';
      return '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">\'' + esc(s.name.slice(0, 31).replace(/'/g, "''")) + '\'!$' + (s.banner ? 1 : s.printTitles[0]) + ':$' + s.printTitles[1] + '</definedName>';
    }).join('');
    return out ? '<definedNames>' + out + '</definedNames>' : '';
  }

  /* the chosen look (xlsx-theme.js); the classic one when that file is not loaded */
  function themeNow() {
    try { if (typeof module === 'object' && module.exports) return require('./xlsx-theme.js'); } catch (e) { /* none */ }
    return typeof self !== 'undefined' && self.CBXlsxTheme ? self.CBXlsxTheme : null;
  }
  /* One design for every sheet that carries the signature line (certificates and the cover keep their own): one font, thin soft grey lines,
     navy main groups, light blue sections, grey headings, numbers in the middle of their row. The chosen style (xlsx-theme.js) comes on top. */
  var LINE = '8C8C8C', FILLS = { BDD7EE: '1F3864', E8F1FA: 'D9E1F2', D8D8D8: 'D9D9D9', BFBFBF: 'D9D9D9', D0D0D0: 'D9D9D9' };
  function dress(s) {
    var o = Object.assign({}, s), f = o.fill && String(o.fill).toUpperCase();
    o.font = 'Calibri';
    if (o.bd) { var bd = {}; ['l', 'r', 't', 'b'].forEach(function (k) { bd[k] = o.bd[k] ? 'thin' : null; }); o.bd = bd; } else if (o.border) o.border = 'thin';
    if (o.bd || o.border) { o.bc = LINE; if (!o.wrap && !o.rot && o.v !== 'center') o.v = 'center'; }
    if (f && FILLS[f]) { o.fill = FILLS[f]; if (f === 'BDD7EE') o.color = 'FFFFFF'; }
    return o;
  }
  /* One look for the project rows ("Project :- ...") on top of every sheet: a box with thin lines, only as wide as the columns their text
     needs (the longest row decides, so the rows end at the same column), never wider than the table below.
     sheet.spanRow: a single line below it (Project Time Span) that gets the same box. */
  function projectBox(sh) {
    if (!sh.sign) return sh;
    var top = [], r, c, row, hr = sh.printTitles && sh.rows[sh.printTitles[1] - 1], first = -1, last = -1;
    function filled(x) { return x && x.v != null && x.v !== '' || x && x.f; }
    for (r = 0; r < Math.min(8, sh.rows.length); r++) {
      row = sh.rows[r]; if (!row) { if (top.length) break; continue; }
      var at = -1; for (c = 0; c < row.length; c++) if (filled(row[c])) { at = c; break; }
      var ce = at >= 0 && row[at];
      if (ce && typeof ce.v === 'string' && /^[^:]{2,40}:-/.test(ce.v)) top.push([r, at]); else if (top.length) break;
    }
    if (!top.length) return sh;
    if (hr) for (c = 0; c < hr.length; c++) if (hr[c] && (filled(hr[c]) || hr[c].s && hr[c].s.border)) { if (first < 0) first = c; last = c; }
    if (last <= first) { first = 0; last = (sh.cols || []).length - 1; }
    first = Math.min(first, top[0][1]);   // a heading of two rows can start further right in its second row
    if (last <= first) return sh;
    var full = last;
    function lastFor(len, from) { var w = 0, k = from; for (; k < full; k++) { w += (sh.cols || [])[k] || 8.43; if (w >= len) break; } return k; }
    function long(x) { return String(x.v).length * ((x.s && x.s.sz || 11) / 11) * 1.12 + 1; }   // bold letters are a little wider
    last = first; top.forEach(function (x) { last = Math.max(last, lastFor(long(sh.rows[x[0]][x[1]]), first)); });
    var out = Object.assign({}, sh, { rows: sh.rows.slice(), merges: (sh.merges || []).slice(), heights: Object.assign({}, sh.heights) });
    function side(i, n) { return { t: i === 0 ? 'medium' : 'thin', b: i === n - 1 ? 'medium' : 'thin' }; }
    function boxed(old, base, i, n, keep) {
      var nw = [], k; for (k = 0; k < Math.max(old.length, last + 1); k++) nw[k] = k < first || k > last ? (keep ? old[k] : null) : { v: keep && old[k] ? old[k].v : null, s: Object.assign({}, keep && old[k] && old[k].s || base, { border: null, v: 'center', bd: Object.assign(side(i, n), { l: k === first ? 'medium' : null, r: k === last ? 'medium' : null }) }) };
      return nw;
    }
    for (r = 0; r < top[0][0]; r++) if (out.rows[r]) out.rows[r] = out.rows[r].map(function (x) { return x && typeof x.v === 'string' && x.v ? { v: x.v, f: x.f, s: Object.assign({}, x.s, { b: true, color: '1F3864' }) } : x; });   // the title of the sheet
    top.forEach(function (x, i) {
      var old = sh.rows[x[0]], cell = old[x[1]], nw = boxed(old, cell.s || {}, i, top.length, false);
      nw[first].v = cell.v; for (var q = first; q <= last; q++) nw[q].s = Object.assign({}, nw[q].s, { fill: 'F2F2F2', color: '1F3864', h: 'left', ind: 1, sz: 12 }); out.rows[x[0]] = nw;
      out.merges = out.merges.filter(function (m) { return !new RegExp('^[A-Z]+' + (x[0] + 1) + ':').test(m); });
      out.merges.push(colName(first) + (x[0] + 1) + ':' + colName(last) + (x[0] + 1));
      if (!out.heights[x[0] + 1]) out.heights[x[0] + 1] = 19.5;
    });
    if (sh.spanRow && sh.rows[sh.spanRow - 1]) { row = sh.rows[sh.spanRow - 1]; row.forEach(function (x, k) { if (filled(x)) last = Math.max(last, lastFor(long(x), k)); }); out.rows[sh.spanRow - 1] = boxed(row, row[0] && row[0].s || {}, 0, 1, true).map(function (x, k) { return x && k >= first && k <= last ? { v: x.v, f: x.f, s: Object.assign({}, x.s, { fill: 'F2F2F2', color: '1F3864' }) } : x; }); }
    return out;
  }

  /* a SUM over one column that was given no value: work it out, for viewers that do not calculate (a phone preview shows the stored value) */
  function sumValues(sh) {
    (sh.rows || []).forEach(function (row) {
      (row || []).forEach(function (x) {
        var m = x && typeof x.f === 'string' && !x.v && /^SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/.exec(x.f); if (!m || m[1] !== m[3]) return;
        var c = 0, t = 0, i; for (i = 0; i < m[1].length; i++) c = c * 26 + m[1].charCodeAt(i) - 64;
        for (i = +m[2]; i <= +m[4]; i++) { var y = sh.rows[i - 1] && sh.rows[i - 1][c - 1]; if (y && typeof y.v === 'number') t += y.v; }
        if (t) x.v = t;
      });
    });
    return sh;
  }

  function build(wb) {
    var styles = new Styles();
    var TM = wb.theme ? themeNow() : null;   // a style applies only to the workbooks that ask for it (the schedule), never to the others
    if (wb.compact) styles.compact = true;
    if (wb.layout === 'colour' || wb.layout === 'project') styles.layout = wb.layout;
    if (TM) styles.theme = { style: function (x) { return TM.style(x, wb.theme); }, scale: function () { return TM.scale(wb.theme); } };
    var sheets = wb.sheets.map(function (s) { return projectBox(sumValues(s)); });
    var sheetFiles = sheets.map(function (sh) { return sheetXml(sh, styles); });
    var files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        sheets.map(function (s, i) { return '<sheet name="' + esc(s.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') +
        '</sheets>' + definedNames(sheets) + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', data: styles.xml() }
    ];
    sheetFiles.forEach(function (x, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: x }); });
    return zip(files);
  }

  return { zip: zip, build: build, colName: colName, crc32: crc32 };
});
