/* Screens for the construction schedule: Schedule, Manpower, Equipment, Cash flow and Gantt chart.
   Every function receives the app's helper bag `A` (see app.js), so this file has no private access to the app. */
(function () {
  'use strict';

  var S = window.CBSched, L = window.CBLogic;
  var GCOLS = [{ k: 'qty', w: 62, h: 'sch_qty' }, { k: 'rate', w: 62, h: 'sch_rate_col', money: true }, { k: 'amount', w: 76, h: 'sch_amount_col', money: true }, { k: 'days', w: 44, h: 'sch_days_col' }, { k: 'start', w: 66, h: 'sch_start_col' }, { k: 'finish', w: 66, h: 'sch_finish_col' }, { k: 'pred', w: 78, h: 'sch_pred_col' }, { k: 'succ', w: 78, h: 'sch_succ_col' }];
  var gantt = { gw: 16, nw: 150, asOf: '', links: true, colset: { qty: false, days: true, start: false, finish: false, pred: true, succ: false } };
  try { var sv = JSON.parse(localStorage.getItem('cbs.gantt.cols') || 'null'); if (sv && typeof sv === 'object') GCOLS.forEach(function (x) { if (typeof sv[x.k] === 'boolean') gantt.colset[x.k] = sv[x.k]; }); } catch (e) {}
  try { gantt.critOnly = localStorage.getItem('cbs.gantt.crit') === '1'; } catch (e) { gantt.critOnly = false; }
  function shownCols() { return GCOLS.filter(function (x) { return gantt.colset[x.k] && !(NOCOST && x.money); }); }
  /* one line for the whole project: its start, finish, working days and value (not part of sc.rows, so nothing else sees it) */
  function projectRow(c) {
    var sc = c.sc, p = c.p;
    if (sc.sd == null || !sc.count) return null;
    return { id: '__proj', summary: true, level: 0, depth: 0, head: false, n: '', no: '', desc: p.name || c.t('sch_project_row'), unit: '', qty: 0, rate: 0, amount: sc.total, sd: sc.sd, fd: sc.fd, start: S.fromDays(sc.sd), finish: S.fromDays(sc.fd), dur: sc.workDays, cal: sc.calDays, pct: sc.pct };
  }
  function money2(v) { return typeof v === 'number' && v > 0 ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var STD_ROLES = S.STD_ROLES, STD_EQUIP = S.STD_EQUIP;

  function ctx(p, A) {
    var C = A.cal();
    var c = { p: p, A: A, t: A.t, el: A.el, btn: A.btn, kv: A.kv, panel: A.panel };
    hfPid = String(p.id);
    c.keyFn = function (iso) { return C.monthKey(iso); };
    c.monthLabel = function (k) {
      if (C.id === 'ethiopian') return C.monthLabel(k, A.lang());
      var m = /^(\d{4})-(\d{2})$/.exec(k);
      return m ? MONTHS[+m[2] - 1] + ' ' + m[1].slice(2) : k;
    };
    c.bid = A.planMode === 'bid';
    c.work = A.planMode === 'work';
    c.sc = S.compute(p);
    return c;
  }
  function range(c) { return c.sc.sd == null ? '' : c.A.fmtDate(c.sc.start) + ' → ' + c.A.fmtDate(c.sc.finish); }
  function days(n) { return (Math.round(n * 100) / 100) + ' ' + 'd'; }
  function num(n) { return S.fmtNum(n); }

  function noteIfEmpty(c, body) {
    if (c.p.boq.length) return false;
    body.appendChild(c.el('p', 'empty', c.t('sch_no_tasks')));
    var row = c.el('div', 'btnrow');
    row.appendChild(c.btn(c.t('sch_go_boq'), 'primary', function () { c.A.goSection('boq'); }));
    row.appendChild(c.btn(c.t('sch_import'), '', function () { pickImport(c, false); }));
    body.appendChild(row);
    return true;
  }

  /* ---------- import / export ---------- */
  var fileInput = null;
  function pickImport(c, asNew) {
    if (!fileInput) {
      fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      fileInput.hidden = true;
      document.body.appendChild(fileInput);
    }
    fileInput.onchange = function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onerror = function () { c.A.toast(c.t('restore_fail')); };
      reader.onload = function () {
        window.CBXlsxRead.read(reader.result).then(function (sheets) {
          var d = S.parseWorkbook(sheets);
          if (!d || !d.items.length) { c.A.toast(c.t('sch_import_none')); return; }
          confirmImport(c, d, asNew);
        }).catch(function () { c.A.toast(c.t('restore_fail')); });
      };
      reader.readAsArrayBuffer(file);
    };
    fileInput.click();
  }
  function confirmImport(c, d, asNew) {
    var A = c.A, t = c.t, tasks = d.items.filter(function (i) { return !i.kind; }).length;
    var msg = t('sch_import_ask', { tasks: tasks, roles: d.roles.length, equip: d.equip.length, name: d.info.name || '' });
    if (d.notes.length) msg += '\n\n' + d.notes.join('\n');
    if (!asNew) {
      if (c.p.boq.length && A.itemsGate && !A.itemsGate(c.p)) return;
      if (c.p.certs.length) { A.toast(t('sch_import_certs')); return; }
      if (c.p.boq.length) msg += '\n\n' + t('sch_import_replace');
    }
    if (!window.confirm(msg)) return;
    if (asNew) {
      var np = L.sanitizeProject({ name: d.info.name || 'Project', client: d.info.client, location: d.info.location, contractor: d.info.contractor, vat: 15, wht: 3, retention: 5, advancePct: 20, recoveryPct: 20, vatWhtPct: 50 }, 1);
      S.applyImport(np, d);
      np = L.sanitizeProject(np, 1);
      A.addProject(np);
      A.toast(t('sch_imported'));
      return;
    }
    var p = c.p;
    S.applyImport(p, d);
    var clean = L.sanitizeProject(p, 1);
    Object.keys(p).forEach(function (k) { delete p[k]; });
    Object.assign(p, clean);
    A.save(); A.rerender();
    A.toast(t('sch_imported') + (d.stretched ? ' · ' + t('sch_stretched', { n: d.stretched }) : ''));
  }
  var NOCOST = false;   // site staff do not see money (set by render)
  function exportExcel(c, sel) {
    var p = c.p;
    if (NOCOST) { c.A.toast(c.A.t('role_no_access')); return; }
    var wb = window.CBSchedExcel.workbook(p, { keyFn: c.keyFn, monthLabel: c.monthLabel, includeUnused: pdfUnused(), gcols: pdfCols(), t: c.t, fmtDate: function (iso) { return c.A.fmtDate(iso); } });
    if (sel) {
      var want = {}; PARTS.forEach(function (x) { if (sel[x[0]]) x[1].split('|').forEach(function (n) { want[n] = true; }); });
      if (sel.budget) { var B = S.budget(p); if (B.tasks) wb.sheets = wb.sheets.concat(window.CBSchedExcel.budgetWorkbook(p, B).sheets); }
      wb.sheets = wb.sheets.filter(function (sh) { return !!want[sh.name]; });
      if (!wb.sheets.length) { c.A.toast(c.t('sch_no_schedule')); return; }
    }
    wb.theme = styleTheme();   // the style chosen in the export dialog
    wb.layout = ganttLayout();   // the layout choice, for every part
    wb.compact = ganttCompact();   // Compact rows, the same choice as the PDF
    c.A.saveWorkbook('Schedule-' + c.A.safeName(p.name), wb);
  }

  /* PDF (print): every sheet of the Excel export, A3 landscape */
  /* columns printed on the Gantt PDF: remembered choice (the on-screen choice is separate) */
  var PDF_DEFAULT = { qty: false, rate: false, amount: false, days: true, start: true, finish: true, pred: true, succ: false };
  /* Gantt print layout: classic (black and white, Microsoft Project look) or colour (blue bars); compact (smaller rows, one line per task) goes with either */
  function ganttLayout() { try { var v = localStorage.getItem('cbs.gantt.layout'); if (v === 'classic' || v === 'colour' || v === 'project') return v; if (v === 'compact') return 'classic'; return localStorage.getItem('cbs.gantt.classic') === '0' ? 'colour' : 'classic'; } catch (e) { return 'classic'; } }
  function ganttClassic() { return ganttLayout() !== 'colour'; }
  function ganttCompact() { try { return localStorage.getItem('cbs.gantt.compact') === '1' || localStorage.getItem('cbs.gantt.layout') === 'compact'; } catch (e) { return false; } }
  /* style of the schedule's Excel and PDF (colours, fonts, borders); chosen in the export dialog, remembered on this device */
  function xlStyle() { try { var v = JSON.parse(localStorage.getItem('cbs.xl.style') || 'null'); if (v && typeof v.id === 'string') return { id: v.id, color: /^#[0-9a-fA-F]{6}$/.test(v.color || '') ? v.color : '#2f75b5' }; } catch (e) { /* default */ } return { id: 'classic', color: '#2f75b5' }; }
  function styleTheme() { var T = window.CBXlsxTheme; if (!T) return null; var th = T.resolve(xlStyle()); return th && th.id !== 'classic' ? th : null; }
  function styleName(c) { var T = window.CBXlsxTheme, id = xlStyle().id; if (!T) return ''; var k = 'xs_' + id, tx = c.t(k); return tx === k ? ((T.THEMES[id] && T.THEMES[id].label) || id) : tx; }
  function openStyleGallery(c, done) {
    var T = window.CBXlsxTheme; if (!T) return;
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal menusheet'), grid = c.el('div', 'xs-grid');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); if (done) done(); }
    function css(s0, th) {
      var s = T.style(s0, th) || s0, o = [];
      if (s.fill && s.pat) o.push('background:repeating-linear-gradient(135deg,#' + (s.fg || '808080') + ' 0,#' + (s.fg || '808080') + ' 1px,#' + s.fill + ' 1px,#' + s.fill + ' 4px)'); else if (s.fill) o.push('background:#' + s.fill);
      o.push('color:#' + (s.color || '000')); if (s.b) o.push('font-weight:700'); if (s.font) o.push('font-family:' + s.font + ',sans-serif');
      if (s.bd) o.push('border-top:' + (s.bd.t === 'medium' ? '2px solid' : '1px solid') + ' #000', 'border-bottom:' + (s.bd.b === 'double' ? '3px double' : s.bd.b === 'medium' ? '2px solid' : '1px solid') + ' #000'); else o.push('border:1px solid #bbb');
      return o.join(';');
    }
    var colRow = c.el('label', 'field'), colIn = c.el('input'); colIn.type = 'color'; colIn.value = xlStyle().color;
    colRow.appendChild(c.el('span', null, c.t('xs_color'))); colRow.appendChild(colIn);
    var bwRow = c.el('label', 'colopt'), bw = c.el('input'); bw.type = 'checkbox'; bwRow.appendChild(bw); bwRow.appendChild(c.el('span', null, c.t('xs_bw_prev')));
    function save(id, color) { try { localStorage.setItem('cbs.xl.style', JSON.stringify({ id: id, color: color })); } catch (e) { /* not kept */ } }
    function draw() {
      var cur = xlStyle(); grid.textContent = ''; grid.className = 'xs-grid' + (bw.checked ? ' xs-bw' : ''); colRow.hidden = cur.id !== 'custom';
      T.LIST.forEach(function (id) {
        var th = T.resolve(id === 'custom' ? { id: id, color: cur.color } : { id: id }), card = c.el('button', 'xs-card' + (cur.id === id ? ' on' : ''));
        card.type = 'button'; card.setAttribute('role', 'radio'); card.setAttribute('aria-checked', cur.id === id ? 'true' : 'false');
        [['Description', { b: true, fill: 'D9D9D9' }], ['A. Substructure', { b: true, fill: '1F3864', color: 'FFFFFF' }], ['1. Excavation', { b: true, fill: 'D9E1F2' }], ['Excavation 12 m3', {}], ['TOTAL', { b: true, fill: 'F2F2F2' }]].forEach(function (r) {
          var d = c.el('div', 'xs-row', r[0]); d.setAttribute('style', css(r[1], th)); card.appendChild(d);
        });
        var k = 'xs_' + id, tx = c.t(k); card.appendChild(c.el('div', 'xs-name', tx === k ? ((T.THEMES[id] && T.THEMES[id].label) || id) : tx));
        card.addEventListener('click', function () { save(id, colIn.value); draw(); });
        grid.appendChild(card);
      });
    }
    colIn.addEventListener('input', function () { save('custom', colIn.value); draw(); });
    bw.addEventListener('change', draw);
    m.appendChild(c.el('h2', null, c.t('xs_label'))); m.appendChild(grid); m.appendChild(colRow); m.appendChild(bwRow);
    m.appendChild(c.el('p', 'muted small', c.t('xs_hint')));
    m.appendChild(c.btn(c.t('close'), 'primary block', close));
    ov.appendChild(m); ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov); draw();
  }
  var PDF_DEFAULT_CLASSIC = { qty: true, rate: true, amount: true, days: true, start: true, finish: true, pred: false, succ: false };
  function pdfCols() {
    var o = Object.assign({}, ganttClassic() ? PDF_DEFAULT_CLASSIC : PDF_DEFAULT);
    try { var sv = JSON.parse(localStorage.getItem('cbs.gantt.pdfcols') || 'null'); if (sv && typeof sv === 'object') GCOLS.forEach(function (x) { if (typeof sv[x.k] === 'boolean') o[x.k] = sv[x.k]; }); } catch (e) { /* defaults */ }
    return o;
  }
  function pdfColumnsMenu(c, go, saveOnly) {
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal menusheet'), cur = pdfCols();
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(c.el('h2', null, c.t('sch_pdf_cols')));
    GCOLS.forEach(function (x) {
      if (NOCOST && x.money) return;
      var row = c.el('label', 'colopt'), cb = c.el('input'); cb.type = 'checkbox'; cb.checked = !!cur[x.k];
      cb.addEventListener('change', function () { cur[x.k] = cb.checked; });
      row.appendChild(cb); row.appendChild(c.el('span', null, c.t(x.h)));
      m.appendChild(row);
    });
    m.appendChild(c.el('p', 'muted small', c.t('sch_pdf_cols_note')));
    m.appendChild(c.btn(saveOnly ? c.t('save') : c.t('sch_export_pdf_gantt'), 'primary block', function () {
      try { localStorage.setItem('cbs.gantt.pdfcols', JSON.stringify(cur)); } catch (e) { /* not kept */ }
      close(); go();
    }));
    m.appendChild(c.btn(c.t('close'), 'block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  /* which parts go into the PDF: remembered choice */
  var PARTS = [['schedule', 'Schedule', 'sch_part_schedule', true], ['gantt', 'Gantt', 'sch_part_gantt', false], ['manpower', 'Man Power|Man Power Schedule', 'sch_part_manpower', true], ['equipment', 'Equipment|Equipment Schedule', 'sch_part_equipment', true], ['cash', 'Cash Flow|Cash Flow Summary', 'sch_part_cash', true], ['budget', 'Resource Budget|Per BoQ Item', 'sch_part_budget', false]];
  function pdfParts() {
    var o = {}; PARTS.forEach(function (x) { o[x[0]] = x[0] !== 'budget'; });
    try { var sv = JSON.parse(localStorage.getItem('cbs.pdf.parts') || 'null'); if (sv && typeof sv === 'object') PARTS.forEach(function (x) { if (typeof sv[x[0]] === 'boolean') o[x[0]] = sv[x[0]]; }); } catch (e) { /* all */ }
    return o;
  }
  function pdfUnused() { try { return localStorage.getItem('cbs.pdf.unused') === '1'; } catch (e) { return false; } }
  /* one Export sheet for everything in the schedule section: Excel or PDF, and which parts go in */
  function exportFormat() { try { return localStorage.getItem('cbs.exp.fmt') === 'pdf' ? 'pdf' : 'xlsx'; } catch (e) { return 'xlsx'; } }
  function hasBudget(c) { return !NOCOST && c.p.boq.length > 0; }
  function openExport(c) {
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal menusheet'), cur = pdfParts(), fmt = NOCOST ? 'pdf' : exportFormat();
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function visible(x) { return x[0] === 'budget' ? hasBudget(c) : !(NOCOST && x[0] !== 'gantt'); }
    m.appendChild(c.el('h2', null, c.t('sch_export_title')));
    if (!NOCOST) {
      var fr = c.el('div', 'btnrow');
      [['xlsx', '📗 Excel'], ['pdf', '📄 PDF']].forEach(function (f) {
        var b = c.btn(f[1], fmt === f[0] ? 'primary' : '', function () { fmt = f[0]; try { localStorage.setItem('cbs.exp.fmt', fmt); } catch (e) { /* not kept */ } draw(); });
        fr.appendChild(b);
      });
      m.appendChild(fr);
    }
    var box = c.el('div'); m.appendChild(box);
    function draw() {
      box.textContent = '';
      if (!NOCOST) { var bs = m.querySelectorAll('.btnrow button'); [].forEach.call(bs, function (b, i) { b.className = i === (fmt === 'xlsx' ? 0 : 1) ? 'primary' : ''; }); }
      box.appendChild(c.el('div', 'muted small qhead', c.t('sch_pdf_parts')));
      PARTS.forEach(function (x) {
        if (!visible(x)) return;
        var row = c.el('label', 'colopt'), cb = c.el('input'); cb.type = 'checkbox'; cb.checked = !!cur[x[0]];
        cb.addEventListener('change', function () { cur[x[0]] = cb.checked; });
        row.appendChild(cb); row.appendChild(c.el('span', null, c.t(x[2])));
        box.appendChild(row);
      });
      if (!NOCOST) {
        var ur = c.el('label', 'colopt'), ucb = c.el('input'); ucb.type = 'checkbox'; ucb.checked = pdfUnused();
        ucb.addEventListener('change', function () { try { localStorage.setItem('cbs.pdf.unused', ucb.checked ? '1' : '0'); } catch (e) { /* not kept */ } });
        ur.appendChild(ucb); ur.appendChild(c.el('span', null, c.t('sch_pdf_unused'))); box.appendChild(ur);
      }
      box.appendChild(c.el('p', 'muted small', c.t('sch_pdf_parts_note')));
      {   // the layout, as a drop-down, for every part
        box.appendChild(c.el('div', 'muted small qhead', c.t('sch_layout')));
        var sel = c.el('select', 'block');
        [['classic', 'sch_layout_classic'], ['colour', 'sch_layout_colour'], ['project', 'sch_layout_project']].forEach(function (l) {
          var o = c.el('option', null, c.t(l[1])); o.value = l[0]; if (ganttLayout() === l[0]) o.selected = true; sel.appendChild(o);
        });
        sel.addEventListener('change', function () { try { localStorage.setItem('cbs.gantt.layout', sel.value); if (sel.value === 'project') localStorage.setItem('cbs.xl.style', JSON.stringify({ id: 'project' })); } catch (e) { /* not kept */ } draw(); });   // the Project look also picks the Project style
        box.appendChild(sel);
      }
      {   // common to every PDF and Excel part
        var kr = c.el('label', 'colopt'), kcb = c.el('input'); kcb.type = 'checkbox'; kcb.checked = ganttCompact();
        kcb.addEventListener('change', function () { try { localStorage.setItem('cbs.gantt.compact', kcb.checked ? '1' : '0'); if (localStorage.getItem('cbs.gantt.layout') === 'compact') localStorage.setItem('cbs.gantt.layout', 'classic'); } catch (e) { /* not kept */ } });
        kr.appendChild(kcb); kr.appendChild(c.el('span', null, c.t('sch_compact'))); box.appendChild(kr);
      }
      box.appendChild(c.btn(c.t('xs_label') + ': ' + styleName(c) + ' ▸', 'block', function () { openStyleGallery(c, draw); }));
      if (cur.gantt) box.appendChild(c.btn(c.t('sch_pdf_cols') + ' ▸', 'block', function () { pdfColumnsMenu(c, function () { /* saved */ }, true); }));
    }
    draw();
    m.appendChild(c.btn(c.t('sch_export_go'), 'primary block', function () {
      var any = PARTS.some(function (x) { return cur[x[0]] && visible(x); });
      if (!any) { c.A.toast(c.t('sch_pdf_none')); return; }
      var sel = {}; PARTS.forEach(function (x) { sel[x[0]] = !!cur[x[0]] && visible(x); });
      try { localStorage.setItem('cbs.pdf.parts', JSON.stringify(cur)); } catch (e) { /* not kept */ }
      close();
      if (fmt === 'pdf') exportPdf(c, sel); else exportExcel(c, sel);
    }));
    m.appendChild(c.btn(c.t('close'), 'block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  function exportPdf(c, mode) {
    var p = c.p, A = c.A;
    var sel = mode === 'gantt' ? { gantt: true } : (mode && typeof mode === 'object' ? mode : pdfParts());
    if (NOCOST) sel = { gantt: !!sel.gantt };
    var wantNames = {}; PARTS.forEach(function (x) { if (sel[x[0]] && x[0] !== 'gantt') x[1].split('|').forEach(function (n) { wantNames[n] = true; }); });
    var wb = window.CBSchedExcel.workbook(p, { keyFn: c.keyFn, monthLabel: c.monthLabel, includeUnused: pdfUnused(), t: c.t, fmtDate: function (iso) { return c.A.fmtDate(iso); } }), t = c.t, sc = c.sc, asOf = asOfDate();
    if (sel.budget) { var B0 = S.budget(p); if (B0.tasks) wb.sheets = wb.sheets.concat(window.CBSchedExcel.budgetWorkbook(p, B0).sheets); }
    /* the Gantt pages are drawn as vector graphics, the same chart as on screen (folded sections stay folded) */
    var sucMap = sc.sd == null ? {} : S.successors(sc), pr2 = projectRow(c);
    var gg = sc.sd == null ? null : { summary: pr2, S: S, sc: sc, prog: S.progress(p, sc, asOf), hidden: hiddenRows(sc.rows), asOf: asOf, title: t('sch_gantt_title'), crit: !!gantt.critOnly, links: !!gantt.links,   // red critical bars only when ticked on the Gantt screen
      header: window.CBSchedExcel.header(p, t('hdr_gantt_doc'), { start: S.fromDays(sc.sd), finish: S.fromDays(sc.fd) }, { t: t, fmt: function (iso) { return A.fmtDate(iso); } }),
      fmtDate: function (iso) { return A.fmtDate(iso); }, monthLabel: c.monthLabel, keyFn: c.keyFn, day: function (iso) { return String(A.cal().parts(iso).d); },
      cols: GCOLS.filter(function (x) { return pdfCols()[x.k] && !(NOCOST && x.money); }).map(function (x) { return { k: x.k, h: t(x.h) }; }),
      cell: function (r, k) { var task = r.level === 2 && !r.head; if (r.summary) return k === 'amount' ? money2(r.amount) : ''; if (k === 'qty') return qtyText(r); if (k === 'rate') return task ? money2(r.rate) : ''; if (k === 'amount') return task ? money2(r.amount) : r.level < 2 ? money2(r.amount) : r.head ? money2(r.sumAmount || 0) : ''; return k === 'succ' && task ? S.formatLinks(sucMap[String(r.id)] || [], sc) : ''; },
      classic: ganttClassic(), layout: ganttLayout(), compact: ganttCompact(), contractor: p.contractor || '',
      labels: { no: t('sch_no_col'), unit: t('sch_unit_col'), title2: t('sch_gantt_title2'), daysW: t('sch_days_col').toLowerCase(), legTask: t('sch_legend_task'), legSummary: t('sch_legend_summary'), legMilestone: t('sch_legend_milestone'), legProgress: t('sch_legend_progress'), legLink: t('sch_legend_link'), prepared: t('sch_prepared_by'), sign: t('sch_sign'), date: t('sch_date_word'), task: t('sch_task'), days: t('sch_days_col'), start: t('sch_start_col'), finish: t('sch_finish_col'), pred: t('sch_pred_col'), page: t('sch_page'), d: t('sch_d_short'), today: t('sch_today'),
        group: t('sch_legend_group'), section: t('sch_legend_section'), taskL: t('sch_legend_task'), critical: t('sch_critical'), plan: t('sch_legend_plan'), done: t('sch_legend_done'), late: t('sch_legend_late') } };
    var title = 'Schedule - ' + (p.name || ''), P = window.CBSchedPdf;
    function build(keep) { return P.html({ sheets: wb.sheets.filter(keep), theme: styleTheme(), compact: ganttCompact(), layout: ganttLayout() }, title, A.lang(), sel.gantt ? gg : null); }
    if (sel.gantt && !gg && !Object.keys(wantNames).length) { A.toast(t('sch_no_schedule')); return; }
    var html = build(function (sh) { return !!wantNames[sh.name]; });
    /* a very big document can stall the phone's print preview: offer the first part only */
    if (html.length > 5000000 && window.confirm(t('sch_pdf_big', { n: Math.round(html.length / 1048576) }))) html = build(function (sh, i) { return i === 0 && !!wantNames[sh.name]; });
    A.printDoc(title, html);
  }

  /* ---------- progress against the plan ---------- */
  function asOfDate() { return gantt.asOf && L.isDate(gantt.asOf) ? gantt.asOf : L.todayStr(); }
  function pct(n) { return (Math.round(n * 1000) / 10) + '%'; }
  var STATUS_ICON = { late: '🔴', ontrack: '🟢', ahead: '🔵', done: '✅', upcoming: '⚪', unplanned: '⚪' };

  function progressPanel(c, body, g) {
    var A = c.A, t = c.t, money = A.money;
    var pn = c.panel(t('sch_progress'), { key: 'sch_progress', sum: pct(g.actualPct) + ' / ' + pct(g.plannedPct) + (g.lateCount ? ' · ' + g.lateCount + ' ' + t('sch_late_tasks').toLowerCase() : '') });
    pn.appendChild(c.kv(t('sch_as_of'), A.fmtDate(g.asOf) + (gantt.asOf ? '' : ' (' + t('sch_today') + ')')));
    if (g.beforeStart) pn.appendChild(c.el('p', 'muted small', t('sch_before_start')));
    pn.appendChild(c.kv(t('sch_planned_pct'), pct(g.plannedPct)));
    pn.appendChild(c.kv(t('sch_actual_pct'), pct(g.actualPct), g.actualPct + 1e-9 >= g.plannedPct ? 'pos' : 'neg'));
    var bars = c.el('div', 'pvp');
    [['pvp-plan', g.plannedPct], ['pvp-act', g.actualPct]].forEach(function (x) {
      var b = c.el('div', 'pbar'), f = c.el('i', x[0]); f.style.width = Math.min(100, Math.round(x[1] * 100)) + '%'; b.appendChild(f); bars.appendChild(b);
    });
    pn.appendChild(bars);
    var gap = L.round2(g.gapValue);
    if (!NOCOST) {
      pn.appendChild(c.kv(t('sch_planned_value'), money(L.round2(g.plannedValue))));
      pn.appendChild(c.kv(t('sch_actual_value'), money(L.round2(g.actualValue))));
      pn.appendChild(c.kv(gap >= 0 ? t('sch_ahead_by') : t('sch_behind_by'), money(Math.abs(gap)), gap >= 0 ? 'pos' : 'neg', true));
    }
    if (g.ratio != null) pn.appendChild(c.kv(t('sch_ratio'), (Math.round(g.ratio * 100) / 100).toFixed(2)));
    pn.appendChild(c.kv(t('sch_late_tasks'), String(g.lateCount), g.lateCount ? 'neg' : 'pos'));
    pn.appendChild(c.kv(t('sch_done_tasks'), String(g.doneCount)));
    if (g.late.length) {
      pn.appendChild(c.el('div', 'srchgrp', t('sch_late_list')));
      g.late.slice(0, 8).forEach(function (x) {
        var r = x.row, line = c.el('div', 'srow lv2 bad');
        line.tabIndex = 0; line.setAttribute('role', 'button');
        line.appendChild(c.el('div', 'stitle', (r.no ? r.no + '  ' : '') + r.desc));
        line.appendChild(c.el('div', 'smeta', t('sch_planned') + ' ' + pct(x.info.planned) + ' · ' + t('sch_actual') + ' ' + pct(x.info.actual) + (x.info.daysLate ? ' · ' + x.info.daysLate + ' ' + t('sch_days_late') : '')));
        line.addEventListener('click', function () { editTask(c, r); });
        pn.appendChild(line);
      });
      if (g.late.length > 8) pn.appendChild(c.el('p', 'muted small', t('sch_more_late', { n: g.late.length - 8 })));
    }
    var row = c.el('div', 'btnrow');
    var ub = c.btn(t('sch_update_progress'), 'primary', function () { if (!A.openProgress || !A.openProgress(c.p)) A.goSection('boq'); });
    if (A.canProgress && A.canProgress(c.p)) ub.setAttribute('data-ro', '1');   // a supervisor may enter progress although the schedule itself is read-only
    row.appendChild(ub);
    row.appendChild(c.btn(t('sch_change_date'), '', function () { editAsOf(c); }));
    pn.appendChild(c.el('p', 'muted small', t('sch_progress_note', { n: Math.round(S.TOLERANCE * 100) })));
    body.appendChild(pn);
    body.appendChild(row);
  }
  function editAsOf(c) {
    var t = c.t;
    c.A.openForm({
      title: t('sch_change_date'),
      fields: [
        { key: 'd', label: t('sch_as_of'), type: 'date', value: asOfDate() },
        { key: 'today', label: t('sch_use_today'), type: 'select', value: gantt.asOf ? 'no' : 'yes', options: [{ value: 'yes', label: t('sch_today') }, { value: 'no', label: t('sch_this_date') }] }
      ],
      onSubmit: function (v) {
        gantt.asOf = v.today === 'yes' || !L.isDate(v.d) ? '' : v.d;
        c.A.rerender();
        return null;
      }
    });
  }

  /* ---------- Schedule ---------- */
  /* a small list of actions in a sheet over the page */
  function menuSheet(c, title, items) {
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal menusheet');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(c.el('h2', null, title));
    items.forEach(function (it) { m.appendChild(c.btn(it[0], 'block menuitem', function () { close(); window.setTimeout(it[1], 30); })); });
    m.appendChild(c.btn(c.t('cancel'), 'block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  function goTypes(c, key, section) {
    folds[key + '-types'] = true;
    c.A.goSection(section);
    setTimeout(function () { var d = document.querySelector('.fold[data-key="' + key + '-types"]'); if (d) d.scrollIntoView({ block: 'start' }); }, 60);
  }

  /* what is on site in the next seven days */
  function weekPanel(c, body) {
    var t = c.t, sc = c.sc, A = c.A, today = S.toDays(L.todayStr()), end = today + 6;
    if (sc.sd == null || sc.fd < today) return;
    var rows = sc.rows.filter(function (r) { return isTask(r) && r.sd != null && r.sd <= end && r.fd >= today; });
    var pn = c.panel(t('sch_week'), { key: 'sch_week', sum: t('sch_tasks_n', { n: rows.length }) });
    pn.classList.add('weekcard');
    var crit = rows.filter(function (r) { return r.critical; }).length;
    pn.appendChild(c.el('p', 'muted small', t('sch_week_sum', { n: rows.length, c: crit, d: A.fmtDate(sc.finish) })));
    rows.slice(0, 6).forEach(function (r) {
      var line = c.el('div', 'improw weekrow');
      line.appendChild(c.el('span', 'sid', String(r.n)));
      var tx = c.el('span', 'stext'); tx.appendChild(c.el('b', null, r.desc));
      tx.appendChild(c.el('small', 'muted', A.fmtDate(r.start) + ' → ' + A.fmtDate(r.finish) + (r.critical ? ' · ● ' + t('sch_critical') : '')));
      line.appendChild(tx);
      line.addEventListener('click', function () { quickEdit(c, r); });
      pn.appendChild(line);
    });
    if (rows.length > 6) pn.appendChild(c.el('p', 'muted small', t('sch_week_more', { n: rows.length - 6 })));
    if (!rows.length) pn.appendChild(c.el('p', 'muted small', t('sch_week_none')));
    body.appendChild(pn);
  }

  /* blocks (sub-projects): one card each with its own dates, progress and lateness */
  function blocksPanel(c, body) {
    var p = c.p, t = c.t, A = c.A, sc = c.sc;
    if (!(p.blocks || []).length || !sc.blocks || !sc.blocks.length) return;
    var info = {}; L.boqBlocks(p).forEach(function (b) { info[b.id] = b; });
    var pn = c.panel(t('sch_blocks'), { key: 'sch_blocks', sum: String(sc.blocks.length) });
    sc.blocks.forEach(function (b) {
      var bi = info[b.id] || {}, prog = bi.progress || 0;
      var card = c.el('div', 'blockcard');
      card.appendChild(c.kv(b.name, (Math.round(prog * 10) / 10) + '%', b.late > 0 ? 'neg' : ''));
      if (b.sd != null) card.appendChild(c.kv(t('sch_period'), A.fmtDate(b.start) + ' → ' + A.fmtDate(b.finish)));
      else card.appendChild(c.el('p', 'muted small', t('sch_not_planned')));
      if (b.targetStart || b.targetEnd) card.appendChild(c.kv(t('sch_target'), (b.targetStart ? A.fmtDate(b.targetStart) : '…') + ' → ' + (b.targetEnd ? A.fmtDate(b.targetEnd) : '…')));
      if (b.late > 0) card.appendChild(c.el('div', 'warn', t('sch_block_late', { n: b.late })));
      var bar = c.el('div', 'pbar'), f = c.el('i'); f.style.width = Math.min(100, Math.round(prog)) + '%'; bar.appendChild(f); card.appendChild(bar);
      pn.appendChild(card);
    });
    body.appendChild(pn);
  }
  function tiles(c, list) {
    var box = c.el('div', 'plantiles');
    list.forEach(function (x) {
      var d = c.el('div', 'plantile');
      d.appendChild(c.el('small', null, x[0])); d.appendChild(c.el('b', x[2] || null, x[1]));
      box.appendChild(d);
    });
    return box;
  }
  /* Bidding: what is offered */
  function offerHead(c, body) {
    var t = c.t, p = c.p;
    if (!c.sc.count) return;
    var mp = S.manpower(p, c.sc, c.keyFn), eq = S.equipment(p, c.sc, c.keyFn);
    var machines = eq.rows.reduce(function (n, u) { return n + (u.peak || 0); }, 0);
    body.appendChild(tiles(c, [[t('sch_workdays'), String(c.sc.workDays)], [t('pl_peak_crew'), String(mp.peak || 0)], [t('sch_equipment'), String(machines)]]));
    var b = c.btn('📤 ' + t('pl_export_bid'), 'primary block', function () { openExport(c); });
    b.setAttribute('data-ro', '1');
    body.appendChild(b);
  }
  /* Working: how the job is going, late tasks first */
  function workHead(c, body, g) {
    var t = c.t, A = c.A, p = c.p, sc = c.sc;
    if (!sc.count) return;
    var left = Math.max(0, sc.fd - S.toDays(g.asOf));
    var pn = c.panel(null);
    pn.classList.add('workhead');
    pn.appendChild(tiles(c, [[t('sch_planned_pct'), pct(g.plannedPct)], [t('sch_actual_pct'), pct(g.actualPct), g.actualPct + 1e-9 >= g.plannedPct ? 'pos' : 'neg'], [t('pl_days_left'), String(left)], [t('sch_late_tasks'), String(g.lateCount), g.lateCount ? 'neg' : 'pos']]));
    var bar = c.el('div', 'planbar'), f = c.el('i'), m = c.el('s');
    f.style.width = Math.min(100, Math.round(g.actualPct * 100)) + '%'; m.style.left = Math.min(100, Math.round(g.plannedPct * 100)) + '%';
    bar.appendChild(f); bar.appendChild(m); pn.appendChild(bar);
    body.appendChild(pn);
    if (g.late.length) {
      var lp = c.panel(null);
      lp.classList.add('latecard');
      lp.appendChild(c.el('h2', 'neg', t('sch_late_list')));
      g.late.slice(0, 5).forEach(function (x) {
        var r = x.row, line = c.el('div', 'srow lv2 bad');
        line.tabIndex = 0; line.setAttribute('role', 'button');
        line.appendChild(c.el('div', 'stitle', (r.no ? r.no + '  ' : '') + r.desc));
        line.appendChild(c.el('div', 'smeta', t('sch_planned') + ' ' + pct(x.info.planned) + ' · ' + t('sch_actual') + ' ' + pct(x.info.actual) + (x.info.daysLate ? ' · ' + x.info.daysLate + ' ' + t('sch_days_late') : '')));
        var pb = c.el('div', 'pbar'), pf = c.el('i'); pf.style.width = Math.min(100, Math.round(x.info.actual * 100)) + '%'; pb.appendChild(pf); line.appendChild(pb);
        line.addEventListener('click', function () { editTask(c, r); });
        lp.appendChild(line);
      });
      if (g.late.length > 5) lp.appendChild(c.el('p', 'muted small', t('sch_more_late', { n: g.late.length - 5 })));
      body.appendChild(lp);
    }
    var ub = c.btn(t('sch_update_progress'), 'primary block', function () { if (!A.openProgress || !A.openProgress(p)) A.goSection('boq'); });
    if (A.canProgress && A.canProgress(p)) ub.setAttribute('data-ro', '1');
    body.appendChild(ub);
    if (p.bidSched) { var cb = c.btn(t('pl_compare'), 'block', function () { openCompare(c); }); cb.setAttribute('data-ro', '1'); body.appendChild(cb); }
  }
  /* the submitted plan beside the plan in hand */
  function openCompare(c) {
    var t = c.t, A = c.A, now = c.sc, v = L.bidView(c.p), was = S.compute(v);
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(c.el('h2', null, t('pl_compare')));
    var wrap = c.el('div', 'tablewrap'), tb = document.createElement('table');
    tb.className = 'gridtable cmptable';
    function line(cells, head) {
      var tr = document.createElement('tr');
      cells.forEach(function (x, i) { tr.appendChild(c.el(head ? 'th' : 'td', i ? 'num' : 'sticky', x)); });
      tb.appendChild(tr);
      return tr;
    }
    line([t('sch_task') || 'Task', t('stg_bid'), t('pt_work')], true);
    line([t('sch_workdays'), String(was.workDays), String(now.workDays)]);
    line([t('sch_finish_date'), was.sd == null ? '—' : A.fmtDate(was.finish), now.sd == null ? '—' : A.fmtDate(now.finish)]);
    line([t('pl_peak_crew'), String(S.manpower(v, was, c.keyFn).peak || 0), String(S.manpower(c.p, now, c.keyFn).peak || 0)]);
    now.rows.forEach(function (r) {
      if (!isTask(r) || !r.dur) return;
      var old = was.byId[String(r.id)], od = old && old.dur ? old.dur : 0;
      var tr = line([(r.no ? r.no + '  ' : '') + r.desc, od ? days(od) : '—', days(r.dur)]);
      if (od !== r.dur) tr.className = 'changed';
    });
    wrap.appendChild(tb); m.appendChild(wrap);
    m.appendChild(c.btn(t('cancel'), 'block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  /* Working: who and what is needed in the next two weeks */
  function soonPanel(c, body, field, list) {
    var t = c.t, today = S.toDays(L.todayStr()), end = today + 13;
    if (c.sc.sd == null) return;
    var rows = c.sc.rows.filter(function (r) { return isTask(r) && r.sd != null && r.sd <= end && r.fd >= today; });
    var pn = c.panel(t('pl_soon'));
    pn.classList.add('sooncard');
    rows.slice(0, 8).forEach(function (r) {
      var parts = [];
      list.forEach(function (x) { var n = r.task && r.task[field] ? r.task[field][String(x.id)] : 0; if (n > 0) parts.push(x.name + ' ' + n); });
      var line = c.el('div', 'srow lv2');
      line.appendChild(c.el('div', 'stitle', r.desc));
      line.appendChild(c.el('div', 'smeta', c.A.fmtDate(r.start) + ' → ' + c.A.fmtDate(r.finish) + ' · ' + (parts.length ? parts.join(' · ') : t('sch_none_assigned'))));
      pn.appendChild(line);
    });
    if (!rows.length) pn.appendChild(c.el('p', 'muted small', t('sch_week_none')));
    body.appendChild(pn);
  }
  /* Working: what should have been paid by today against what came in */
  function receivedPanel(c, body, pay) {
    var t = c.t, A = c.A, today = L.todayStr(), adv = L.advanceCalc(c.p);
    var due = pay.list.reduce(function (n, x) { return x.date && x.date <= today ? n + x.net : n; }, 0);
    var got = L.round2((adv.received || 0) + c.p.certs.reduce(function (n, x) { return n + L.certCalc(c.p, x).received; }, 0));
    var pn = c.panel(t('pl_payments_now'));
    pn.appendChild(c.kv(t('pl_expected'), A.money(L.round2(due))));
    pn.appendChild(c.kv(t('pl_received'), A.money(got), got + 0.01 >= due ? 'pos' : 'neg', true));
    body.appendChild(pn);
  }

  function secSchedule(body, p, A) {
    var c = ctx(p, A), t = c.t, sc = c.sc;
    var g = S.progress(p, sc, asOfDate());
    if (c.bid) g = { by: {}, late: [], lateCount: 0, asOf: g.asOf };   // nothing has been done yet in an offer
    if (c.bid) offerHead(c, body);
    if (c.work) workHead(c, body, S.progress(p, sc, asOfDate()));
    if (c.work && sc.count) weekPanel(c, body);
    var pn = c.panel(t('sch_summary'), sc.count ? { key: 'sch_summary', sum: A.fmtDate(sc.start) + ' → ' + A.fmtDate(sc.finish) + ' · ' + sc.workDays + ' d' } : null);
    if (sc.count) {
      pn.appendChild(c.kv(t('sch_period'), range(c)));
      pn.appendChild(c.kv(t('sch_workdays'), String(sc.workDays)));
      pn.appendChild(c.kv(t('sch_caldays'), String(sc.calDays)));
      pn.appendChild(c.kv(t('sch_tasks'), String(sc.count)));
      if (!NOCOST) pn.appendChild(c.kv(t('sch_value'), A.money(L.round2(sc.total))));
      if (!c.bid) pn.appendChild(c.kv(t('physical_pct'), (Math.round(sc.pct * 10) / 10) + '%'));
      if (p.endDate) {
        var due = L.revisedEnd(p);   // with the extra days of the signed supplementary contracts
        pn.appendChild(c.kv(t('sch_target'), A.fmtDate(due)));
        if (sc.fd > S.toDays(due)) pn.appendChild(c.el('div', 'warn', t('sch_over_target', { n: sc.fd - S.toDays(due) })));
      }
    } else {
      pn.appendChild(c.el('p', 'muted small', t('sch_not_planned')));
      if (!p.boq.length) pn.appendChild(c.el('p', 'muted small', t('sch_from_boq_hint')));
    }
    var off = p.sched.off.length === 0 ? t('sch_rest_none') : p.sched.off.length === 1 ? t('sch_rest_sun') : t('sch_rest_sat_sun');
    pn.appendChild(c.kv(t('sch_rest'), off));
    var row = c.el('div', 'btnrow');
    if (p.boq.length) row.appendChild(c.btn(t('sch_generate'), 'primary wide', function () { openGenerate(c); }));
    body.appendChild(pn);
    if (row.children.length) body.appendChild(row);
    foldBar(c, body);
    if (noteIfEmpty(c, body)) return;
    if (!c.bid) blocksPanel(c, body);
    if (sc.count && !c.bid && !c.work) weekPanel(c, body);
    if (sc.count && !c.bid) progressPanel(c, body, g);
    if (sc.count) criticalPanel(c, body, g);

    var list = c.panel(null);
    list.classList.add('schedlist');
    var hid = hiddenRows(sc.rows), pr0 = projectRow(c);
    if (window.matchMedia && window.matchMedia('(min-width: 900px)').matches) { schedTable(c, list, sc, g, hid, pr0); body.appendChild(list); return; }
    if (pr0) {
      var sl = c.el('div', 'srow lv0 d0 head sumrow'), st = c.el('div', 'stitle');
      st.appendChild(c.el('span', 'sid', '▣'));
      st.appendChild(document.createTextNode(pr0.desc));
      sl.appendChild(st);
      var sm = c.el('div', 'smeta');
      sm.appendChild(c.el('span', null, A.fmtDate(pr0.start) + ' → ' + A.fmtDate(pr0.finish) + ' · ' + days(pr0.dur) + ' (' + pr0.cal + ' ' + t('sch_caldays').toLowerCase() + ')'));
      sm.appendChild(c.el('span', null, t('sch_tasks_n', { n: sc.count }) + (c.bid ? '' : ' · ' + (Math.round(pr0.pct * 10) / 10) + '%') + (NOCOST ? '' : ' · ' + A.money(L.round2(pr0.amount)))));
      sl.appendChild(sm);
      list.appendChild(sl);
    }
    var lastB = null;
    sc.rows.forEach(function (r, ri) {
      if (sc.blocks && sc.blocks.length && r.blk && r.blk !== lastB) {
        var bb = sc.blocks.filter(function (x) { return x.id === r.blk; })[0];
        if (bb) {
          var bl = c.el('div', 'srow lv0 d0 head blockhead'), bt = c.el('div', 'stitle');
          bt.appendChild(foldBtn(c, { id: 'blk:' + bb.id })); bt.appendChild(c.el('span', 'sid', '▣')); bt.appendChild(document.createTextNode(bb.name)); bl.appendChild(bt);
          if (bb.sd != null || (!NOCOST && bb.total > 0)) bl.appendChild(c.el('div', 'smeta', (bb.sd != null ? A.fmtDate(bb.start) + ' → ' + A.fmtDate(bb.finish) : '') + (!NOCOST && bb.total > 0 ? (bb.sd != null ? ' · ' : '') + A.money(L.round2(bb.total)) : '')));
          list.appendChild(bl);
        }
      }
      lastB = r.blk || '';
      if (hid[ri]) return;
      var line = c.el('div', 'srow lv' + r.level + ' d' + r.depth + (r.head ? ' head' : '') + (r.level === 2 && r.kind === 'plain' ? ' plain' : ''));
      line.style.setProperty('--d', r.depth);
      var title = c.el('div', 'stitle');
      if (isContainer(r)) title.appendChild(foldBtn(c, r));
      title.appendChild(c.el('span', 'sid', String(r.n)));
      if (r.no) title.appendChild(c.el('span', 'bno', r.no));
      title.appendChild(document.createTextNode(r.desc));
      line.appendChild(title);
      var cols = c.el('div', 'scols');
      var q1 = c.el('div', 'scell'); q1.appendChild(c.el('small', null, t('sch_qty'))); q1.appendChild(c.el('div', 'gc', qtyText(r) || '—'));
      var q2 = c.el('div', 'scell'); q2.appendChild(c.el('small', null, t('sch_days_col'))); q2.appendChild(durCell(c, r, 'gc'));
      var q3 = c.el('div', 'scell wide'); q3.appendChild(c.el('small', null, t('sch_pred_col'))); q3.appendChild(predCell(c, r, 'gc'));
      cols.appendChild(q1); cols.appendChild(q2); cols.appendChild(q3);
      line.appendChild(cols);
      if (isTask(r)) {
        var meta = c.el('div', 'smeta');
        if (r.sd != null) meta.appendChild(c.el('span', null, A.fmtDate(r.start) + (r.finish !== r.start ? ' → ' + A.fmtDate(r.finish) : '') + ' · ' + days(r.dur)));
        else meta.appendChild(c.el('span', 'muted', t('sch_set_duration')));
        if (r.amount > 0 && !NOCOST) meta.appendChild(c.el('span', null, A.money(L.round2(r.amount))));
        line.appendChild(meta);
        if (r.sd != null) {
          var lt = linkText(c, r), extra = [];
          if (r.critical) { line.classList.add('crit'); extra.push('● ' + t('sch_critical')); } else extra.push(t('sch_float') + ' ' + r.tf + 'd');
          if (r.explicit && lt) extra.push('← ' + lt);
          if (r.manual) extra.push('📌 ' + t('sch_manual'));
          if (r.conflict) extra.push('⚠ ' + t('sch_conflict', { n: r.conflict }));
          line.appendChild(c.el('div', 'slinks' + (r.conflict ? ' bad' : ''), extra.join(' · ')));
        }
        var gi = g.by[r.id];
        if (r.extra) { if (r.pct >= 100) line.classList.add('st-done'); title.insertBefore(document.createTextNode((r.pct >= 100 ? '✅' : '◇') + ' '), title.firstChild); }
        if (gi) { line.classList.add('st-' + gi.status); title.insertBefore(document.createTextNode((STATUS_ICON[gi.status] || '') + ' '), title.firstChild); }
        if (gi && gi.status === 'late') { var lk = line.querySelector('.slinks'); if (lk) lk.insertBefore(c.el('span', 'bdg late', gi.daysLate ? t('bd_late_n', { n: gi.daysLate }) : t('sch_legend_late')), lk.firstChild); }
        if (r.amount > 0 && !c.bid) {
          var bar = c.el('div', 'pbar'), f = c.el('i'), lks = line.querySelector('.slinks');
          f.style.width = Math.min(100, Math.round(r.pct)) + '%'; bar.appendChild(f);
          if (lks) { var one = c.el('div', 'sone'); line.replaceChild(one, lks); one.appendChild(lks); one.appendChild(bar); } else line.appendChild(bar);
        }
        line.addEventListener('click', function () { quickEdit(c, r); });
        if (window.__swipeRow) window.__swipeRow(line, function () { quickEdit(c, r); }, function () { quickEdit(c, r); });
        line.tabIndex = 0;
        line.setAttribute('role', 'button');
      } else if (r.sd != null) {
        line.appendChild(c.el('div', 'smeta', A.fmtDate(r.start) + ' → ' + A.fmtDate(r.finish) + ' · ' + days(r.dur) + (r.head && !NOCOST ? ' · ' + A.money(L.round2(r.sumAmount || 0)) : '')));
        cols.classList.add('rolled');
      }
      list.appendChild(line);
    });
    body.appendChild(list);
  }

  /* schedule list as a table (computer screens) */
  function schedTable(c, list, sc, g, hid, pr0) {
    var t = c.t, A = c.A;
    var wrap = c.el('div', 'tblwrap'), tb = document.createElement('table'); tb.className = 'grid schedgrid';
    var hd = document.createElement('thead'), hr = document.createElement('tr');
    [['#', ''], [t('sch_task') || 'Task', ''], [t('sch_qty'), 'num'], [t('sch_days_col'), 'num'], ['Start', ''], ['Finish', ''], [t('sch_pred_col'), ''], [t('sch_float'), 'num']].concat(NOCOST ? [] : [['Amount', 'num']]).concat([['%', 'num']]).forEach(function (h) {
      var th = document.createElement('th'); th.textContent = h[0]; if (h[1]) th.className = h[1]; hr.appendChild(th);
    });
    hd.appendChild(hr); tb.appendChild(hd);
    var tbd = document.createElement('tbody');
    function cell(tr, v, cls) { var td = document.createElement('td'); if (cls) td.className = cls; if (v && v.nodeType) td.appendChild(v); else td.textContent = v == null ? '' : v; tr.appendChild(td); return td; }
    var ncols = NOCOST ? 9 : 10;
    if (pr0) {
      var pt = document.createElement('tr'); pt.className = 'p';
      cell(pt, '▣'); cell(pt, pr0.desc); cell(pt, t('sch_tasks_n', { n: sc.count }), 'num'); cell(pt, days(pr0.dur), 'num');
      cell(pt, A.fmtDate(pr0.start)); cell(pt, A.fmtDate(pr0.finish)); cell(pt, ''); cell(pt, '', 'num');
      if (!NOCOST) cell(pt, A.money(L.round2(pr0.amount)), 'num');
      cell(pt, (Math.round(pr0.pct * 10) / 10) + '%', 'num');
      tbd.appendChild(pt);
    }
    var lastB2 = null;
    sc.rows.forEach(function (r, ri) {
      if (sc.blocks && sc.blocks.length && r.blk && r.blk !== lastB2) {
        var bb = sc.blocks.filter(function (x) { return x.id === r.blk; })[0];
        if (bb) {
          var btr = document.createElement('tr'); btr.className = 'blockhead';
          cell(btr, '▣'); var bnm = c.el('span'); bnm.appendChild(foldBtn(c, { id: 'blk:' + bb.id })); bnm.appendChild(document.createTextNode(bb.name)); cell(btr, bnm); cell(btr, ''); cell(btr, ''); cell(btr, bb.sd != null ? A.fmtDate(bb.start) : ''); cell(btr, bb.sd != null ? A.fmtDate(bb.finish) : ''); cell(btr, ''); cell(btr, '', 'num');
          if (!NOCOST) cell(btr, A.money(L.round2(bb.total)), 'num');
          cell(btr, (Math.round(bb.pct * 10) / 10) + '%', 'num');
          tbd.appendChild(btr);
        }
      }
      lastB2 = r.blk || '';
      if (hid[ri]) return;
      var tr = document.createElement('tr');
      tr.className = r.level === 0 ? 'g' : (r.head ? 'l' : '');
      if (r.critical) tr.className += ' crit';
      var ttl = c.el('span'); ttl.style.paddingLeft = (r.depth * 14) + 'px';
      if (isContainer(r)) ttl.appendChild(foldBtn(c, r));
      var gi = g.by[r.id];
      ttl.appendChild(document.createTextNode(((gi && STATUS_ICON[gi.status]) ? STATUS_ICON[gi.status] + ' ' : '') + (r.no ? r.no + '  ' : '') + r.desc));
      cell(tr, String(r.n)); cell(tr, ttl); cell(tr, isTask(r) ? (qtyText(r) || '') : '', 'num'); cell(tr, isTask(r) ? durCell(c, r, 'gc') : (r.sd != null ? days(r.dur) : ''), 'num');
      if (r.sd != null) { cell(tr, A.fmtDate(r.start)); cell(tr, A.fmtDate(r.finish)); } else { cell(tr, ''); cell(tr, ''); }
      cell(tr, isTask(r) ? predCell(c, r, 'gc') : '');
      cell(tr, isTask(r) && r.sd != null ? (r.critical ? '●' : r.tf + 'd') : '', 'num');
      if (!NOCOST) cell(tr, isTask(r) ? (r.amount > 0 ? A.money(L.round2(r.amount)) : '') : (r.head ? A.money(L.round2(r.sumAmount || 0)) : ''), 'num');
      cell(tr, !c.bid && isTask(r) && r.amount > 0 ? Math.round(r.pct) + '%' : '', 'num');
      if (isTask(r)) tr.addEventListener('contextmenu', function (e) { e.preventDefault(); quickEdit(c, r); });
      if (isTask(r)) tr.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('input, button, select, a')) return; quickEdit(c, r); });
      tbd.appendChild(tr);
    });
    tb.appendChild(tbd); wrap.appendChild(tb); list.appendChild(wrap);
  }

  function openGenerate(c) {
    var p = c.p, t = c.t, A = c.A;
    var planned = p.boq.filter(function (i) { return L.isItemRow(i) && !L.isHeading(i) && p.sched.tasks[String(i.id)] && p.sched.tasks[String(i.id)].dur > 0; }).length;
    var fields = [
      { type: 'note', text: t('sch_gen_intro') },
      { key: 'only', label: t('sch_gen_scope'), type: 'select', value: planned ? 'empty' : 'all',
        options: [{ value: 'all', label: t('sch_gen_all') }, { value: 'empty', label: t('sch_gen_empty') }] },
      { key: 'strategy', label: t('sch_gen_strategy'), type: 'select', value: 'trade',
        options: [{ value: 'trade', label: t('sch_gen_trade') }, { value: 'boq', label: t('sch_gen_boq') }] },
      { key: 'end', label: t('sch_gen_end'), type: 'date', value: p.endDate },
      { type: 'note', text: t('sch_gen_note') }
    ];
    if (!p.startDate && !p.sched.start) fields.splice(3, 0, { key: 'start', label: t('sch_start'), type: 'date', value: L.todayStr() });
    A.openForm({
      title: t('sch_generate'),
      submitLabel: t('sch_gen_preview'),
      fields: fields,
      onSubmit: function (v) {
        if (v.start && L.isDate(v.start)) p.sched.start = v.start;
        window.setTimeout(function () { openPreview(c, { only: v.only, strategy: v.strategy, end: L.isDate(v.end) ? v.end : '' }); }, 30);
        return null;
      }
    });
  }

  /* the plan before it is applied: nothing is saved until Apply */
  /* resource budget: labour-days, equipment-days and material quantities of the whole job and of each BoQ item */
  function openBudget(c) {
    var p = c.p, t = c.t, B = S.budget(p), ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal prevmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(c.el('h2', null, t('rb_title')));
    if (!B.tasks) { m.appendChild(c.el('p', 'muted', t('rb_none'))); m.appendChild(c.btn(t('close'), 'block', close)); ov.appendChild(m); document.body.appendChild(ov); return; }
    var kp = c.el('div', 'prevsum');
    [[t('rb_mandays'), S.fmtNum(B.totalDays)], [t('rb_machdays'), S.fmtNum(B.totalEqDays)], [t('rb_tasks'), String(B.tasks)]].forEach(function (k) { var ch = c.el('span', 'chip'); ch.appendChild(c.el('small', null, k[0])); ch.appendChild(c.el('b', null, k[1])); kp.appendChild(ch); });
    m.appendChild(kp);
    function table(title, rows, cols) {
      var pn = c.el('div', 'panel'); pn.appendChild(c.el('b', null, title));
      if (!rows.length) pn.appendChild(c.el('p', 'muted small', t('rb_empty')));
      rows.forEach(function (r) { var d = c.el('div', 'kv'); d.style.cssText = 'display:flex;justify-content:space-between;gap:12px;padding:3px 0'; d.appendChild(c.el('span', null, r[0])); d.appendChild(c.el('b', null, r[1])); pn.appendChild(d); });
      m.appendChild(pn);
    }
    table(t('rb_labour'), Object.keys(B.labour).map(function (k) { return B.labour[k]; }).sort(function (a, b) { return b.days - a.days; }).map(function (x) { return [x.name, S.fmtNum(x.days)]; }));
    table(t('rb_equip'), Object.keys(B.equip).map(function (k) { return B.equip[k]; }).sort(function (a, b) { return b.days - a.days; }).map(function (x) { return [x.name, S.fmtNum(x.days)]; }));
    table(t('rb_mats'), Object.keys(B.mats).map(function (k) { return B.mats[k]; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(function (x) { return [x.name, S.fmtNum(x.qty) + ' ' + x.unit]; }));
    if (!B.withMats) m.appendChild(c.el('p', 'muted small', t('rb_mat_note')));
    m.appendChild(c.el('p', 'muted small', t('rb_note', { n: B.withMats })));
    var br = c.el('div', 'btnrow stickybar');
    br.appendChild(c.btn('📗 ' + t('rb_excel'), 'primary', function () { c.A.saveWorkbook('Resource-Budget-' + c.A.safeName(p.name), window.CBSchedExcel.budgetWorkbook(p, B)); }));
    br.appendChild(c.btn(t('close'), '', close));
    m.appendChild(br); ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  /* trades of the rate analyses that match no role of the schedule: choose the role of each once, it is remembered */
  function matchTrades(c, after) {
    var p = c.p, t = c.t, list = S.raUnmatched(p, true), pr = S.prodOf(p), was = pr.roleMap || {};
    if (!list.length) { c.A.toast(t('ra_match_none')); if (after) after(); return; }
    var roles = S.roleNames(p);
    c.A.openForm({
      title: t('ra_match_title'),
      fields: [{ type: 'note', text: t('ra_match_note') }].concat(list.slice(0, 60).map(function (n, i) {
        return { key: 'r' + i, label: n, type: 'select', value: was[n.toLowerCase().trim()] || '', options: [{ value: '', label: t('ra_keep') }].concat(roles.map(function (r) { return { value: r, label: r }; })) };
      })),
      onSubmit: function (v) {
        if (!p.sched.prod) p.sched.prod = pr;
        pr.roleMap = pr.roleMap || {};
        list.slice(0, 60).forEach(function (n, i) { pr.roleMap[n.toLowerCase().trim()] = v['r' + i] || ''; });
        c.A.save(); if (after) after(); return null;
      }
    });
    [].slice.call(document.querySelectorAll('.overlay.open')).forEach(function (o) { if (!o.classList.contains('sheetov')) document.body.appendChild(o); });   // above the preview it was opened from
  }

  function itemOf(p, id) { return p.boq.filter(function (z) { return String(z.id) === String(id); })[0]; }
  function toCheck(r) { return !!(r.planned && (!r.matched || r.areaWarn || r.unitWarn)); }
  function normName(c, id) {
    if (id === 'ra') return '📊 ' + c.t('ra_opt');
    var tp = id && id !== 'general' ? S.templateById(id) : null;
    return tp ? (tp.nat ? '🇪🇹 ' : '') + (tp.code ? tp.code + ' ' : '') + tp.label : c.t('sch_gen_general_type');
  }
  /* one searchable list of all norms (the library, my norms, the national norms, the rate analysis) for one item, or for several like it.
     o: item, cur, hand, same / group (ids of the items like it), onPick(typeId, moreIds); typeId 'auto' = let the app choose */
  function pickNorm(c, o) {
    var t = c.t, p = c.p, it = o.item, unit = S.canonUnit(it.unit), region = (S.prodOf(p).region == null ? '' : S.prodOf(p).region), src = '', more = {};
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal prevmodal normpick');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function take(id) {
      var ids = {}; ['same', 'group'].forEach(function (k) { if (more[k]) o[k].forEach(function (x) { ids[x] = 1; }); });
      close(); o.onPick(id, Object.keys(ids));
    }
    m.appendChild(c.el('h2', null, t('sch_norm_pick')));
    m.appendChild(c.el('p', 'small', (it.no ? it.no + ' ' : '') + it.desc.slice(0, 140) + ' (' + it.unit + ')'));
    [['same', t('pv_same', { n: (o.same || []).length })], ['group', t('pv_group', { n: (o.group || []).length, x: String(o.groupName || '').slice(0, 50) })]].forEach(function (x) {
      if (!(o[x[0]] || []).length) return;
      var l = c.el('label', 'check normmore'), b = c.el('input'); b.type = 'checkbox'; b.addEventListener('change', function () { more[x[0]] = b.checked; });
      l.appendChild(b); l.appendChild(c.el('span', null, x[1])); m.appendChild(l);
    });
    var q = c.el('input'); q.type = 'search'; q.placeholder = t('nn_search'); m.appendChild(q);
    var tabs = c.el('div', 'btnrow normtabs'); m.appendChild(tabs);
    [['', t('pv_src_all')], ['own', t('pv_src_own')], ['nat', '🇪🇹 ' + t('pv_src_nat')]].forEach(function (x) {
      var b = c.btn(x[1], 'small' + (src === x[0] ? ' primary' : ''), function () { src = x[0]; [].forEach.call(tabs.children, function (z) { z.classList.toggle('primary', z === b); }); draw(); }); tabs.appendChild(b);
    });
    var box = c.el('div', 'panel pickbox'); m.appendChild(box);
    function row(id, name, small, warn) {
      var r = c.el('div', 'improw weekrow'), tx = c.el('span', 'stext');
      tx.appendChild(c.el('b', null, (id === o.cur ? '✓ ' : '') + name));
      if (small) tx.appendChild(c.el('small', 'muted', small));
      if (warn) tx.appendChild(c.el('small', 'warn', warn));
      r.appendChild(tx); r.addEventListener('click', function () { take(id); }); box.appendChild(r);
    }
    function normRow(tp) {
      var out = tp.nat ? S.natOutput(tp, region) : (S.effTpl(p, tp).per || {})[tp.unit], crew = S.effTpl(p, tp).crew || {};
      var who = Object.keys(crew).filter(function (k) { return k !== 'Foreman'; }).map(function (k) { return crew[k] + ' ' + k; }).join(', ');
      row(tp.id, normName(c, tp.id), [tp.cat, out > 0 ? S.fmtNum(out) + ' ' + tp.unit + ' ' + t('sch_per_day') : '', who].filter(Boolean).join(' · '), tp.unit && tp.unit !== unit ? t('sch_unit_row', { a: tp.unit, b: it.unit }) : '');
    }
    function head(x) { box.appendChild(c.el('div', 'muted small', x)); }
    function words(x) { return String(x).toLowerCase().split(/[^\p{L}\p{N}²³º.]+/u).filter(function (w) { return w.length > 1; }); }
    var auto = S.autoNorm(p, it), curT = S.templateById(o.cur), pool = S.NORM_TEMPLATES.concat(S.OTHER_TEMPLATES);
    function draw() {
      box.textContent = ''; box.scrollTop = 0;
      var ws = words(q.value), shown = {};
      if (!ws.length) {
        if (!src) {
          row('auto', '↺ ' + t('pv_auto'), normName(c, auto.id), '');
          if (S.raUsable(S.analysisFor(p, it))) row('ra', normName(c, 'ra'), '', '');
          row('general', normName(c, 'general'), '', '');
        }
        var trade = [auto, curT].map(function (x) { return x && x.id !== 'general' ? x.trade || x.id : ''; }).filter(Boolean);
        var sug = [curT, auto].filter(function (x) { return x && !x.ra && x.id !== 'general'; });
        if (src !== 'own') [auto, curT].forEach(function (x) { if (x && !x.nat && !x.ra) sug = sug.concat(S.natPair(x.id)); });
        if (src !== 'nat') sug = sug.concat(pool.filter(function (x) { return trade.indexOf(x.trade || x.id) >= 0 && x.unit === unit; }));
        sug = sug.filter(function (x) { if (shown[x.id] || (src === 'own' && x.nat) || (src === 'nat' && !x.nat)) return false; shown[x.id] = 1; return true; }).slice(0, 8);
        if (sug.length) { head('★ ' + t('nn_suggest')); sug.forEach(normRow); }
        head(t('nn_all'));
      }
      var all = (src === 'nat' ? [] : pool).concat(src === 'own' ? [] : S.NAT_LIST).filter(function (x) {
        if (shown[x.id]) return false;
        var h = ((x.code || '') + ' ' + (x.cat || '') + ' ' + x.label + ' ' + (x.unit || '')).toLowerCase(); return ws.every(function (w) { return h.indexOf(w) >= 0; });
      }).map(function (x, i) { return [x.unit === unit ? 0 : 1, i, x]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      all.slice(0, 60).forEach(function (x) { normRow(x[2]); });
      if (!all.length) box.appendChild(c.el('p', 'muted', t('nn_none')));
      else if (all.length > 60) box.appendChild(c.el('p', 'muted small', t('nn_more', { n: all.length - 60 })));
    }
    q.addEventListener('input', draw);
    var br = c.el('div', 'btnrow stickybar'); br.appendChild(c.btn(t('cancel'), '', close)); m.appendChild(br);
    ov.appendChild(m); ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov); draw();
  }

  function openPreview(c, base) {
    var p = c.p, t = c.t, A = c.A, sel = base.sel || (base.sel = {}), types = base.types || (base.types = {}), flt = { q: '', chk: false };
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal prevmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function opts() {
      var skip = {}, force = {};
      Object.keys(sel).forEach(function (k) { if (sel[k] === false) skip[k] = true; else if (sel[k] === true) force[k] = true; });
      return { only: base.only, strategy: base.strategy, end: base.end, skip: skip, force: force, types: types };
    }
    function draw() {
      var pv = S.preview(p, opts()), at = m.scrollTop;
      m.textContent = '';
      m.appendChild(c.el('h2', null, t('sch_gen_preview')));
      if (!pv.tasks) {
        m.appendChild(c.el('p', 'muted small', pv.kept ? t('sch_gen_nothing') : t('sch_auto_none')));
      }
      var pn = c.el('div', 'prevsum');
      function chip(label, val, warn) { var s = c.el('span', 'chip' + (warn ? ' warnchip' : '')); s.appendChild(c.el('small', null, label)); s.appendChild(c.el('b', null, val)); pn.appendChild(s); }
      var late = base.end && (pv.fits === false || (pv.finish && pv.finish > base.end));
      chip(t('sch_finish'), pv.finish ? A.fmtDate(pv.finish) : '–', late);
      if (base.end) chip(t('sch_target'), A.fmtDate(base.end));
      chip(t('sch_workdays'), String(pv.workDays));
      chip(t('sch_gen_mandays'), S.fmtNum(pv.manDays));
      var lim = (p.sched.prod && p.sched.prod.maxPeople) || 0, over = lim && pv.peak > lim;
      chip(t('sch_gen_peak'), String(pv.peak), over);
      chip(t('sch_gen_critical'), String(pv.critical));
      if (late) pn.appendChild(c.el('div', 'warn wide', t('sch_gen_nofit')));
      if (pv.mult > 1) pn.appendChild(c.el('div', 'muted small wide', t('sch_gen_crews', { n: pv.mult })));
      if (pv.general) pn.appendChild(c.el('div', 'warn wide', t('sch_gen_general', { n: pv.general })));
      if (over) pn.appendChild(c.el('div', 'warn wide', t('sch_peak_warn', { n: pv.peak, m: lim })));
      var uw = pv.rows.filter(function (r) { return r.planned && r.unitWarn; }).length;
      if (uw) pn.appendChild(c.el('div', 'warn wide', t('sch_unit_check', { n: uw })));
      var raUsed = pv.rows.some(function (r) { return r.planned && r.type === 'ra'; }), um = raUsed ? S.raUnmatched(p) : [];
      if (um.length) { var nb = c.el('div', 'warn wide', t('ra_unmatched', { n: um.length })); nb.appendChild(c.btn(t('ra_match_btn'), 'small', function () { matchTrades(c, function () { draw(true); }); })); pn.appendChild(nb); }
      else if (raUsed && S.raUnmatched(p, true).length) pn.appendChild(c.btn(t('ra_match_change'), 'small', function () { matchTrades(c, function () { draw(true); }); }));
      m.appendChild(pn);
      var list = c.el('div', 'panel prevlist'), nChk = pv.rows.filter(toCheck).length;
      var fb = c.el('div', 'prevfilter'), fq = c.el('input'); fq.type = 'search'; fq.placeholder = t('pv_search'); fq.value = flt.q;
      fq.addEventListener('input', function () { flt.q = fq.value; filter(); });
      fb.appendChild(fq);
      if (!nChk) flt.chk = false;
      if (nChk) { var fc = c.btn('⚠ ' + t('pv_check', { n: nChk }), 'small' + (flt.chk ? ' primary' : ''), function () { flt.chk = !flt.chk; fc.classList.toggle('primary', flt.chk); filter(); }); fb.appendChild(fc); }
      m.appendChild(fb);
      function filter() {
        var ws = flt.q.toLowerCase().split(/\s+/).filter(Boolean), on = !!(ws.length || flt.chk);
        [].forEach.call(list.children, function (e) { e.hidden = on && (!e.pvText || (flt.chk && !e.pvCheck) || !ws.every(function (w) { return e.pvText.indexOf(w) >= 0; })); });
      }
      var lastPb = '';
      pv.rows.forEach(function (r) {
        if (pv.blocks && pv.blocks.length && r.blk && r.blk !== lastPb) {
          var pb = pv.blocks.filter(function (x) { return x.id === r.blk; })[0];
          if (pb) { var bh = c.el('div', 'improw prow blockhead'); bh.appendChild(foldBtn(c, { id: 'blk:' + pb.id }, function () { draw(true); })); bh.appendChild(c.el('b', null, '▣ ' + pb.name + (pb.sd != null ? '  ·  ' + A.fmtDate(pb.start) + ' → ' + A.fmtDate(pb.finish) : ''))); list.appendChild(bh); }
        }
        lastPb = r.blk || '';
        if (r.blk && hfGet('blk:' + r.blk)) return;
        (r.before || []).forEach(function (h) {
          var hd = c.el('div', 'improw prow ' + (h.level === 0 ? 'grouphead' : 'linehead'));
          hd.style.paddingLeft = (8 + (h.depth || 0) * 10) + 'px';
          hd.appendChild(c.el('b', null, (h.no ? h.no + ' ' : '') + h.desc));
          list.appendChild(hd);
        });
        var key = String(r.id), row = c.el('div', 'improw prow');
        row.pvText = ((r.no || '') + ' ' + r.desc + ' ' + (r.planned ? r.label : '')).toLowerCase(); row.pvCheck = toCheck(r);
        var cb = c.el('input'); cb.type = 'checkbox'; cb.checked = r.planned;
        cb.addEventListener('change', function () { sel[key] = cb.checked; draw(); });
        row.appendChild(cb);
        var tx = c.el('span', 'stext');
        tx.appendChild(c.el('b', null, (r.n ? r.n + '. ' : '') + (r.no ? r.no + ' ' : '') + r.desc));
        var info = r.planned
          ? S.fmtNum(r.dur) + ' ' + t('sch_days_short') + (r.gangs ? ' · ' + t('sch_gangs_n', { n: r.gangs }) : '') + (r.grade ? ' · ' + t('sch_grade_short', { g: r.grade }) : '') + ' · ' + (r.start ? A.fmtDate(r.start) : '') + (r.links ? ' · ← ' + r.links : '') + (r.crew.length ? ' · ' + r.crew.join(', ') : '')
          : (r.kept === 'manual' ? t('sch_gen_kept_manual') : r.kept === 'has' ? t('sch_gen_kept_has') : r.kept === 'skip' ? t('sch_gen_kept_skip') : '');
        tx.appendChild(c.el('small', 'muted', info));
        if (r.planned && !r.matched) tx.appendChild(c.el('small', 'warn', t('sch_gen_general_row')));
        else if (r.planned && r.areaWarn) tx.appendChild(c.el('small', 'warn', t('sch_area_row')));
        else if (r.planned && r.unitWarn) tx.appendChild(c.el('small', 'warn', t('sch_unit_row', { a: r.normUnit, b: r.unit || '?' })));
        if (r.planned) {
          var curType = r.matched ? r.type : 'general';
          var nb2 = c.btn('', 'normbtn', function () {
            var itm = itemOf(p, r.id), like = String(r.desc || '').toLowerCase().replace(/\s+/g, ' ').trim();
            pickNorm(c, { item: itm, cur: curType, hand: r.hand,
              same: pv.rows.filter(function (x) { return x !== r && x.planned && x.unit === r.unit && String(x.desc || '').toLowerCase().replace(/\s+/g, ' ').trim() === like; }).map(function (x) { return x.id; }),
              group: pv.rows.filter(function (x) { return x !== r && x.planned && x.unit === r.unit && (x.matched ? x.type : 'general') === curType; }).map(function (x) { return x.id; }),
              groupName: normName(c, curType),
              onPick: function (id, more) { [r.id].concat(more).forEach(function (k) { types[String(k)] = id; }); draw(); } });
          });
          nb2.appendChild(c.el('span', null, normName(c, curType)));
          nb2.appendChild(c.el('small', 'muted', t('sch_norm_change') + ' ▾'));
          if (r.hand) nb2.firstChild.appendChild(c.el('span', 'bdg info', '✎ ' + t('pv_hand')));
          tx.appendChild(nb2);
        }
        row.appendChild(tx);
        list.appendChild(row);
      });
      m.appendChild(list); filter();
      var br = c.el('div', 'btnrow stickybar');
      var ap = c.btn(t('sch_gen_apply'), 'primary', function () {
        var snap = snapOf(c), r = S.generate(p, opts());
        if (!p.endDate && base.end) p.endDate = base.end;
        A.save(); close(); A.rerender();
        var msg = t('sch_gen_done', { n: r.tasks, m: r.matched });
        if (r.mult > 1) msg += ' ' + t('sch_gen_crews', { n: r.mult });
        undoToast(c, snap, msg);
      });
      if (!pv.tasks) ap.disabled = true;
      br.appendChild(ap);
      br.appendChild(c.btn(t('sch_prod'), '', function () { close(); openProductivity(c, function () { openPreview(c, base); }); }));
      m.appendChild(br);
      br.appendChild(c.btn(t('cancel'), '', close));
      m.scrollTop = at;
    }
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    draw();
  }

  /* ---------- presets: a library of set-ups to apply to this project ---------- */
  var PART_LABEL = { prod: 'sch_part_prod', mp: 'sch_part_mp', eq: 'sch_part_eq', cf: 'sch_part_cf' };
  function partsText(c, pre) { return S.PRESET_PARTS.filter(function (k) { return pre.parts[k]; }).map(function (k) { return c.t(PART_LABEL[k]); }).join(' · '); }

  function openPresets(c, only, done) {
    var A = c.A, t = c.t, ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal prevmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); if (done) done(); }
    function lib() { return S.presetLibrary(A.getPresets(), A.getHiddenPresets()).filter(function (x) { return !only || x.parts[only]; }); }
    function draw() {
      m.textContent = '';
      m.appendChild(c.el('h2', null, t('sch_presets') + (only ? ' · ' + t(PART_LABEL[only]) : '')));
      m.appendChild(c.el('p', 'muted small', t('sch_presets_note')));
      var pn = c.el('div', 'panel'), items = lib();
      if (!items.length) pn.appendChild(c.el('p', 'muted small', t('sch_presets_none')));
      items.forEach(function (pre) {
        var user = !pre.builtin || false, row = c.el('div', 'improw prow');
        var tx = c.el('span', 'stext');
        tx.appendChild(c.el('b', null, pre.name + (pre.builtin ? '  ·  ' + t('sch_preset_builtin') : '')));
        tx.appendChild(c.el('small', 'muted', (pre.note ? pre.note + ' — ' : '') + partsText(c, pre)));
        row.appendChild(tx);
        row.appendChild(c.btn(t('sch_apply'), 'primary', function () { close0(); applySheet(c, pre, only, function () { openPresets(c, only, done); }); }));
        row.appendChild(c.btn('⋯', '', function () {
          var acts = [];
          acts.push(['⧉ ' + t('sch_preset_dup'), function () { var cp = JSON.parse(JSON.stringify(pre)); cp.id = ''; cp.name = pre.name + ' (2)'; var q = L.sanitizePreset(cp); if (q) { A.setPresets(A.getPresets().concat([q])); A.save(); } draw(); }]);
          if (!pre.builtin) {
            acts.push(['✎ ' + t('sch_preset_rename'), function () {
              A.openForm({ title: t('sch_preset_rename'), fields: [{ key: 'name', label: t('sch_preset_name'), type: 'text', value: pre.name, required: true }],
                onSubmit: function (v) { var nm = String(v.name || '').trim().slice(0, 40); if (!nm) return t('required'); A.setPresets(A.getPresets().map(function (z) { if (z.id === pre.id) z.name = nm; return z; })); A.save(); window.setTimeout(draw, 30); return null; } });
            }]);
            acts.push(['🗑 ' + t('sch_preset_delete'), function () { if (!window.confirm(t('sch_preset_delete_ask', { x: pre.name }))) return; A.setPresets(A.getPresets().filter(function (z) { return z.id !== pre.id; })); A.save(); draw(); }]);
          } else acts.push(['🙈 ' + t('sch_preset_hide'), function () { A.setHiddenPresets(A.getHiddenPresets().concat([pre.id])); A.save(); draw(); }]);
          acts.push(['📤 ' + t('sch_preset_share'), function () { exportPresets(c, [pre], pre.name); }]);
          menuSheet(c, pre.name, acts);
        }));
        pn.appendChild(row);
      });
      m.appendChild(pn);
      var br = c.el('div', 'btnrow');
      br.appendChild(c.btn('💾 ' + t('sch_preset_save'), 'primary', function () { close0(); saveSheet(c, only, function () { openPresets(c, only, done); }); }));
      br.appendChild(c.btn('📥 ' + t('sch_preset_import'), '', function () { close0(); importPresets(c, function () { openPresets(c, only, done); }); }));
      if (A.getPresets().length) br.appendChild(c.btn('📤 ' + t('sch_preset_export_all'), '', function () { exportPresets(c, A.getPresets(), 'my-presets'); }));
      if (A.getHiddenPresets().length) br.appendChild(c.btn(t('sch_preset_unhide'), '', function () { A.setHiddenPresets([]); A.save(); draw(); }));
      m.appendChild(br);
      m.appendChild(c.btn(t('close'), 'block', close));
    }
    function close0() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.appendChild(m);
    document.body.appendChild(ov);
    draw();
  }

  /* ---------- sharing presets as .json files ---------- */
  var PRESET_FILE = 'cb-presets', PRESET_VERSION = 1, PRESET_MAX = 200 * 1024;
  function exportPresets(c, list, label) {
    var out = list.map(function (x) { var q = L.sanitizePreset(JSON.parse(JSON.stringify(x))); if (q) delete q.id; return q; }).filter(Boolean);
    if (!out.length) { c.A.toast(c.t('sch_preset_empty')); return; }
    var data = JSON.stringify({ file: PRESET_FILE, version: PRESET_VERSION, presets: out }, null, 1);
    c.A.saveFile('preset-' + String(label || 'presets').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) + '.json', 'application/json', data);
  }
  function importPresets(c, back) {
    var A = c.A, t = c.t;
    A.pickText(function (text, size) {
      if (size > PRESET_MAX || text.length > PRESET_MAX) { A.toast(t('sch_preset_toobig')); return; }
      var d; try { d = JSON.parse(text); } catch (e) { A.toast(t('sch_preset_badfile')); return; }
      if (!d || d.file !== PRESET_FILE || !Array.isArray(d.presets)) { A.toast(t('sch_preset_badfile')); return; }
      if (!(d.version >= 1) || d.version > PRESET_VERSION) { A.toast(t('sch_preset_newer')); return; }
      var found = L.sanitizePresetList(d.presets.slice(0, 20).map(function (x) { if (x && typeof x === 'object') x.id = ''; return x; }));
      if (!found.length) { A.toast(t('sch_preset_badfile')); return; }
      var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal');
      function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); if (back) back(); }
      m.appendChild(c.el('h2', null, t('sch_preset_import')));
      var cur = A.getPresets(), names = {};
      cur.forEach(function (z) { names[z.name.toLowerCase()] = 1; });
      found.forEach(function (q) { m.appendChild(c.el('p', 'small', '• ' + q.name + (names[q.name.toLowerCase()] ? '  (' + t('sch_preset_exists') + ')' : '') + ' — ' + partsText(c, q))); });
      var sel = c.el('select', 'tsel');
      [['both', t('sch_preset_keepboth')], ['replace', t('sch_mode_replace')]].forEach(function (x) { var o = c.el('option', null, x[1]); o.value = x[0]; sel.appendChild(o); });
      m.appendChild(c.el('p', 'muted small', t('sch_preset_same_name'))); m.appendChild(sel);
      var br = c.el('div', 'btnrow');
      br.appendChild(c.btn(t('sch_preset_import'), 'primary', function () {
        var list = A.getPresets().slice();
        found.forEach(function (q) {
          var i = -1; list.forEach(function (z, k) { if (z.name.toLowerCase() === q.name.toLowerCase()) i = k; });
          if (i >= 0 && sel.value === 'replace') { q.id = list[i].id; list[i] = q; return; }
          if (i >= 0) { var base = q.name.slice(0, 34), n = 2; while (list.some(function (z) { return z.name.toLowerCase() === (base + ' (' + n + ')').toLowerCase(); })) n++; q.name = base + ' (' + n + ')'; }
          if (list.length < 60) list.push(q);
        });
        A.setPresets(L.sanitizePresetList(list)); A.save(); A.toast(t('sch_preset_imported', { n: found.length })); close();
      }));
      br.appendChild(c.btn(t('cancel'), '', close)); m.appendChild(br);
      ov.appendChild(m); document.body.appendChild(ov);
    });
  }

  /* save the project's present set-up as a preset: choose the parts */
  function saveSheet(c, only, back) {
    var A = c.A, t = c.t, p = c.p, ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); if (back) back(); }
    m.appendChild(c.el('h2', null, t('sch_preset_save')));
    var name = c.el('input'); name.type = 'text'; name.placeholder = t('sch_preset_name'); name.maxLength = 40; m.appendChild(name);
    var boxes = {};
    S.PRESET_PARTS.forEach(function (k) {
      var lab = c.el('label', 'colopt'), cb = c.el('input'); cb.type = 'checkbox'; cb.checked = only ? k === only : true; boxes[k] = cb;
      lab.appendChild(cb); lab.appendChild(c.el('span', null, t(PART_LABEL[k]))); m.appendChild(lab);
    });
    var br = c.el('div', 'btnrow');
    br.appendChild(c.btn(t('save'), 'primary', function () {
      var nm = name.value.trim();
      if (!nm) { A.toast(t('required')); return; }
      var want = S.PRESET_PARTS.filter(function (k) { return boxes[k].checked; });
      var q = S.presetFromProject(p, nm, want);
      if (!q) { A.toast(t('sch_preset_empty')); return; }
      A.setPresets(A.getPresets().filter(function (z) { return z.name.toLowerCase() !== nm.toLowerCase(); }).concat([q]));
      A.save(); A.toast(t('sch_preset_saved')); close();
    }));
    br.appendChild(c.btn(t('cancel'), '', close));
    m.appendChild(br);
    ov.appendChild(m); document.body.appendChild(ov);
  }

  /* apply a preset: per part, Replace or Merge */
  function applySheet(c, pre, only, back) {
    var A = c.A, t = c.t, p = c.p, ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); if (back) back(); }
    m.appendChild(c.el('h2', null, t('sch_apply') + ': ' + pre.name));
    var ctl = {};
    S.PRESET_PARTS.forEach(function (k) {
      if (!pre.parts[k]) return;
      var row = c.el('div', 'stepper'), cb = c.el('input'); cb.type = 'checkbox'; cb.checked = only ? k === only : true;
      var lab = c.el('label', 'colopt'); lab.style.border = '0'; lab.appendChild(cb); lab.appendChild(c.el('span', null, t(PART_LABEL[k])));
      var sel = c.el('select', 'tsel');
      [['replace', t('sch_mode_replace')], ['merge', t('sch_mode_merge')]].forEach(function (x) { var o = c.el('option', null, x[1]); o.value = x[0]; if (x[0] === S.DEFAULT_MODES[k]) o.selected = true; sel.appendChild(o); });
      row.appendChild(lab); row.appendChild(sel); m.appendChild(row); ctl[k] = { cb: cb, sel: sel };
    });
    m.appendChild(c.el('p', 'muted small', t('sch_mode_note')));
    var rg = c.el('label', 'colopt'), rcb = c.el('input'); rcb.type = 'checkbox';
    rg.appendChild(rcb); rg.appendChild(c.el('span', null, t('sch_preset_regen'))); if (p.boq.length) m.appendChild(rg);
    var br = c.el('div', 'btnrow');
    br.appendChild(c.btn(t('sch_apply'), 'primary', function () {
      var modes = {}, any = false;
      Object.keys(ctl).forEach(function (k) { if (ctl[k].cb.checked) { modes[k] = ctl[k].sel.value; any = true; } });
      if (!any) { A.toast(t('sch_preset_pick')); return; }
      var snap = snapOf(c), r = S.applyPreset(p, pre, modes);
      if (rcb.checked) S.generate(p, { only: 'all', strategy: 'trade', end: p.endDate && L.isDate(p.endDate) ? p.endDate : '' });
      A.save(); if (ov.parentNode) ov.parentNode.removeChild(ov); A.rerender();
      undoToast(c, snap, t('sch_preset_applied', { x: pre.name }));
    }));
    br.appendChild(c.btn(t('cancel'), '', close));
    m.appendChild(br);
    ov.appendChild(m); document.body.appendChild(ov);
  }

  /* editable productivity assumptions for this project */
  function parseMap(txt) {
    var out = {};
    String(txt || '').split(/[,;\n]+/).forEach(function (part) {
      var m = /^\s*(.+?)\s*[:=x×]?\s*(\d+(?:\.\d+)?)\s*$/.exec(part);
      if (m) out[m[1].trim()] = parseFloat(m[2]);
    });
    return out;
  }
  function mapText(o) { return Object.keys(o || {}).map(function (k) { return k + ' ' + o[k]; }).join(', '); }

  function openProductivity(c, done) {
    var p = c.p, t = c.t, A = c.A, s = p.sched;
    var pr = JSON.parse(JSON.stringify(S.prodOf(p)));
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal prevmodal prodmodal');
    function close() { if (impTimer) clearTimeout(impTimer); S.registerCustom(p.sched.prod && p.sched.prod.custom); if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function num(v, d) { var x = parseFloat(v); return isFinite(x) && x > 0 ? x : d; }
    var inputs = { types: {} }, flt = { q: '', mode: '', closed: {} }, cells = {}, impEl = null, impTimer = 0, base0 = null, pr0 = JSON.parse(JSON.stringify(pr));
    function previewWith(prd) {
      if (!p.boq.length) return null;
      var q = Object.assign({}, p, { sched: Object.assign({}, p.sched, { prod: prd }) });
      try { return S.preview(q, { only: 'all', strategy: 'trade', end: p.endDate && L.isDate(p.endDate) ? p.endDate : '' }); } catch (e) { return null; }
    }
    function aggOf(pv) {
      var a = {};
      pv.rows.forEach(function (r) { if (!r.planned) return; var k = r.matched ? r.type : 'general', o = a[k] || (a[k] = { n: 0, days: 0 }); o.n += 1; o.days += r.dur || 0; });
      return a;
    }
    function r1(x) { return Math.round(x * 10) / 10; }
    function scheduleImpact(ms) { if (impTimer) clearTimeout(impTimer); impTimer = setTimeout(refreshImpact, ms == null ? 450 : ms); }
    /* what these norms do to the schedule: finish date, man-days and the days each type of work takes (compared with the saved norms) */
    function refreshImpact() {
      impTimer = 0; collect();
      var draft = previewWith(L.sanitizeProd(pr));
      if (!base0) base0 = previewWith(L.sanitizeProd(pr0));
      S.registerCustom(pr.custom);
      if (!draft) { if (impEl) impEl.textContent = ''; return; }
      var ag = aggOf(draft), ab = aggOf(base0 || draft);
      Object.keys(cells).forEach(function (id) {
        var a = ag[id], b = ab[id], ce = cells[id], df = a ? r1(a.days - (b ? b.days : 0)) : 0;
        ce.n.textContent = a ? a.n : '';
        ce.d.textContent = a ? r1(a.days) + (df ? ' (' + (df > 0 ? '+' : '') + df + ')' : '') : '';
        ce.d.className = 'num' + (df > 0 ? ' worse' : df < 0 ? ' better' : '');
      });
      if (!impEl) return;
      impEl.textContent = '';
      var was = base0 ? base0.finish : '', diff = base0 && draft.workDays != null && base0.workDays != null ? draft.workDays - base0.workDays : 0;
      impEl.appendChild(c.el('b', null, t('sch_prod_impact', { fin: A.fmtDate(draft.finish), days: draft.workDays })));
      impEl.appendChild(c.el('span', diff > 0 ? 'worse' : diff < 0 ? 'better' : 'muted', '  ' + (diff ? (diff > 0 ? '+' : '') + diff + ' ' + t('sch_prod_days_vs') + ' ' + A.fmtDate(was) : t('sch_prod_same'))));
      impEl.appendChild(c.el('span', 'muted', '  ·  ' + t('sch_prod_mandays', { n: Math.round(draft.manDays || 0), p: draft.peak || 0 })));
    }
    /* a norm of your own: new, or copied from the library, or edited */
    function customForm(tp) {
      var ov2 = c.el('div', 'overlay open sheetov'), m2 = c.el('div', 'modal importmodal');
      function cl() { if (ov2.parentNode) ov2.parentNode.removeChild(ov2); }
      m2.appendChild(c.el('h2', null, tp ? t('sch_prod_edit_norm') : t('sch_prod_add')));
      var fN = field(t('sch_prod_name'), tp ? tp.label : '', 'text'), fU = field(t('sch_prod_col_unit'), tp ? tp.unit : '', 'text'), fO = field(t('sch_prod_col_out'), tp ? tp.per[tp.unit] : ''),
        fC = field(t('sch_prod_crew'), tp ? mapText(tp.crew) : '', 'text'), fE = field(t('sch_prod_equip'), tp ? mapText(tp.eq) : '', 'text'), fT = field(t('sch_prod_note'), tp ? tp.note || '' : '', 'text');
      if (!tp) {
        var cw = c.el('label', 'pfield'); cw.appendChild(c.el('span', 'muted small', t('sch_prod_copy')));
        var cs = c.el('select'), z = c.el('option', null, '—'); z.value = ''; cs.appendChild(z);
        S.NORM_CATS.forEach(function (cat) { var og = c.el('optgroup'); og.label = cat; S.NORM_TEMPLATES.filter(function (x) { return x.cat === cat; }).forEach(function (x) { var o = c.el('option', null, (x.code ? x.code + ' ' : '') + x.label); o.value = x.id; og.appendChild(o); }); cs.appendChild(og); });
        cs.addEventListener('change', function () {
          var x = S.templateById(cs.value); if (!x) return;
          var e = S.effTpl({ sched: { prod: pr } }, x);
          fN.input.value = x.label; fU.input.value = x.unit; fO.input.value = e.per[x.unit]; fC.input.value = mapText(e.crew); fE.input.value = mapText(e.eq);
        });
        cw.appendChild(cs); m2.appendChild(cw);
      }
      [fN, fU, fO, fC, fE, fT].forEach(function (f) { m2.appendChild(f.wrap); });
      var br = c.el('div', 'btnrow');
      br.appendChild(c.btn(t('save'), 'primary', function () {
        var nm = fN.input.value.trim(), un = fU.input.value.trim(), ou = parseFloat(fO.input.value);
        if (!nm || !un || !(ou > 0)) { A.toast(t('sch_prod_need')); return; }
        var id = tp ? tp.id : 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5).replace(/[^a-z0-9]/g, 'x');
        var obj = { id: id, name: nm, unit: un, out: ou, crew: parseMap(fC.input.value), eq: parseMap(fE.input.value), note: fT.input.value.trim() };
        pr.custom = (pr.custom || []).filter(function (q) { return q.id !== id; }).concat([obj]);
        pr.custom = L.sanitizeProd({ custom: pr.custom }).custom || [];
        S.registerCustom(pr.custom); cl(); build();
      }));
      br.appendChild(c.btn(t('cancel'), '', cl));
      m2.appendChild(br); ov2.appendChild(m2); document.body.appendChild(ov2);
    }
    function exportNorms() {
      var H = { b: true, fill: 'D9D9D9', border: 'thin', wrap: true, font: 'Calibri' }, C0 = { border: 'thin', v: 'top', font: 'Calibri' }, Y = { border: 'thin', v: 'top', font: 'Calibri', fill: 'FFF2CC', fmt: '#,##0.00#', h: 'right' }, Lb = { border: 'thin', v: 'top', font: 'Calibri', fmt: '#,##0.00#', h: 'right' };
      var heads = ['ID', 'Code', 'Category', 'Work', 'Unit', 'Library output / gang-day', 'Your output / gang-day', 'Crew', 'Equipment', 'Grade', 'Note'];
      var rows = [heads.map(function (h) { return { v: h, s: H }; })];
      S.NORM_TEMPLATES.forEach(function (tp) {
        var e = S.effTpl({ sched: { prod: pr } }, tp), o = pr.types[tp.id] || {};
        rows.push([{ v: tp.id, s: C0 }, { v: tp.code || '', s: C0 }, { v: tp.cat, s: C0 }, { v: tp.label, s: C0 }, { v: tp.unit, s: C0 }, { v: tp.per[tp.unit], s: Lb }, { v: e.per[tp.unit], s: Y },
          { v: mapText(e.crew), s: C0 }, { v: mapText(e.eq), s: C0 }, { v: tp.grade || '', s: C0 }, { v: o.note || tp.note || '', s: C0 }]);
      });
      A.saveWorkbook('Productivity-norms-' + A.safeName(p.name), { sheets: [{ name: 'Norms', info: { project: p.name, client: p.client, location: p.location, contractor: p.contractor }, printTitles: [1, 1], sign: true, landscape: true, cols: [9, 9, 22, 60, 8, 14, 14, 40, 30, 7, 30], rows: rows }] });
    }
    function importNorms() {
      var fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.xlsx'; fi.hidden = true; document.body.appendChild(fi);
      fi.onchange = function () {
        var file = fi.files && fi.files[0]; if (fi.parentNode) fi.parentNode.removeChild(fi); if (!file) return;
        var rd = new FileReader();
        rd.onerror = function () { A.toast(t('restore_fail')); };
        rd.onload = function () {
          window.CBXlsxRead.read(rd.result).then(function (sheets) {
            var rows = sheets[0] && sheets[0].rows || [], hdr = (rows[0] || []).map(function (x) { return String(x == null ? '' : x).toLowerCase().trim(); });
            function ix(re) { for (var q = 0; q < hdr.length; q++) if (re.test(hdr[q])) return q; return -1; }
            var iID = ix(/^id$/), iOut = ix(/^your output/), iCrew = ix(/^crew/), iEq = ix(/^equip/), iNote = ix(/^note/), iWork = ix(/^work/), iUnit = ix(/^unit/);
            if (iOut < 0) { A.toast(t('sch_prod_import_bad')); return; }
            var upd = 0, add = 0;
            function nkey(x) { return String(x == null ? '' : x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
            var byName = {}; S.NORM_TEMPLATES.forEach(function (n) { byName[nkey(n.label)] = n; });
            (pr.custom || []).forEach(function (n) { byName[nkey(n.name)] = S.templateById(n.id) || byName[nkey(n.name)]; });
            rows.slice(1).forEach(function (r) {
              var id = iID >= 0 ? String(r[iID] == null ? '' : r[iID]).trim() : '', wk = iWork >= 0 ? nkey(r[iWork]) : '', tp = null, out = parseFloat(r[iOut]);
              /* the work's name decides (ids changed when the library was replaced by the user's norms workbook); the id is used when the file has no name column */
              if (wk && byName[wk]) tp = byName[wk]; else if (!wk && id) tp = S.templateById(id);
              if (tp) id = tp.id;
              var crew = iCrew >= 0 ? parseMap(r[iCrew]) : null, eq = iEq >= 0 ? parseMap(r[iEq]) : null, note = iNote >= 0 ? String(r[iNote] == null ? '' : r[iNote]).trim() : '';
              if (tp && tp.norm) {
                var ch = false;
                if (tp.custom) {
                  var q = (pr.custom || []).filter(function (x) { return x.id === id; })[0];
                  if (q) { if (out > 0) q.out = out; if (crew) q.crew = crew; if (eq) q.eq = eq; q.note = note; ch = true; }
                } else {
                  var e = pr.types[id] || (pr.types[id] = {});
                  if (out > 0 && Math.abs(out - tp.per[tp.unit]) > 1e-9) { e.per = Object.assign({}, e.per || {}); e.per[tp.unit] = out; ch = true; }
                  if (crew && Object.keys(crew).length && mapText(crew) !== mapText(tp.crew)) { e.crew = crew; ch = true; }
                  if (eq && mapText(eq) !== mapText(tp.eq)) { e.eq = eq; ch = true; }
                  if (note && note !== (e.note || '')) { e.note = note; ch = true; }
                  if (!Object.keys(e).length) delete pr.types[id];
                }
                if (ch) upd += 1;
              } else if (!id && iWork >= 0 && iUnit >= 0 && out > 0 && String(r[iWork] || '').trim() && String(r[iUnit] || '').trim()) {
                pr.custom = (pr.custom || []).concat([{ id: 'u_' + Date.now().toString(36) + add, name: String(r[iWork]).trim(), unit: String(r[iUnit]).trim(), out: out, crew: crew || {}, eq: eq || {}, note: note }]); add += 1;
              }
            });
            pr.custom = L.sanitizeProd({ custom: pr.custom }).custom;
            S.registerCustom(pr.custom); build(); A.toast(t('sch_prod_imported', { n: upd, m: add }));
          }).catch(function () { A.toast(t('restore_fail')); });
        };
        rd.readAsArrayBuffer(file);
      };
      fi.click();
    }

    function field(label, value, cls) {
      var w = c.el('label', 'pfield'); w.appendChild(c.el('span', 'muted small', label));
      var i = c.el('input'); i.value = value == null ? '' : value; i.type = cls === 'text' ? 'text' : 'number'; if (cls !== 'text') { i.step = 'any'; i.inputMode = 'decimal'; }
      w.appendChild(i); return { wrap: w, input: i };
    }
    function build() {
      S.registerCustom(pr.custom); inputs.types = {};
      m.textContent = '';
      m.appendChild(c.el('h2', null, t('sch_prod')));
      m.appendChild(c.el('p', 'muted small', t('sch_prod_intro')));
      var g = c.panel(t('sch_prod_global')); g.classList.add('pgridpanel');
      inputs.hours = field(t('sch_prod_hours'), pr.hours); inputs.factor = field(t('sch_prod_factor'), pr.factor);
      inputs.maxDays = field(t('sch_prod_maxdays'), pr.maxDays == null ? 20 : pr.maxDays);
      g.appendChild(inputs.hours.wrap); g.appendChild(inputs.factor.wrap); g.appendChild(inputs.maxDays.wrap);
      var ew = c.el('label', 'pfield'); ew.appendChild(c.el('span', 'muted small', t('sch_prod_earth')));
      inputs.earth = c.el('select'); [['auto', t('sch_earth_auto')], ['manual', t('sch_earth_manual')], ['mech', t('sch_earth_mech')]].forEach(function (o) { var op = c.el('option', null, o[1]); op.value = o[0]; if ((pr.earth || 'auto') === o[0]) op.selected = true; inputs.earth.appendChild(op); });
      ew.appendChild(inputs.earth); g.appendChild(ew);
      inputs.mechMin = field(t('sch_prod_mechmin'), pr.mechMin == null ? 100 : pr.mechMin); g.appendChild(inputs.mechMin.wrap);
      g.appendChild(c.el('p', 'muted small', t('sch_prod_earth_note')));
      var rw = c.el('label', 'pfield'); rw.appendChild(c.el('span', 'muted small', t('nn_region')));
      inputs.region = c.el('select');
      [['', t('nn_region_nat')]].concat(S.NAT_REGIONS.map(function (r, i) { return [String(i), r]; })).forEach(function (o) { var op = c.el('option', null, o[1]); op.value = o[0]; if (String(pr.region == null ? '' : pr.region) === o[0]) op.selected = true; inputs.region.appendChild(op); });
      rw.appendChild(inputs.region); g.appendChild(rw);
      g.appendChild(c.el('p', 'muted small', t('nn_region_note')));
      var sw = c.el('label', 'pfield'); sw.appendChild(c.el('span', 'muted small', t('ra_src')));
      inputs.source = c.el('select');
      [['', t('ra_src_own')], ['nat', t('ra_src_nat')], ['ra', t('ra_src_ra')]].forEach(function (o) { var op = c.el('option', null, o[1]); op.value = o[0]; if ((pr.source || '') === o[0]) op.selected = true; inputs.source.appendChild(op); });
      sw.appendChild(inputs.source); g.appendChild(sw);
      g.appendChild(c.el('p', 'muted small', t('ra_src_note')));
      g.appendChild(c.btn(t('ra_match_btn'), 'small', function () { matchTrades(c); }));
      var pw = c.el('label', 'colopt'), pcb = c.el('input'); pcb.type = 'checkbox'; pcb.checked = !!pr.parallel; inputs.parallel = pcb; pw.appendChild(pcb); pw.appendChild(c.el('span', null, t('sch_prod_parallel'))); g.appendChild(pw);
      g.appendChild(c.el('p', 'muted small', t('sch_prod_parallel_note')));
      inputs.maxPeople = field(t('sch_prod_maxpeople'), pr.maxPeople || 0); g.appendChild(inputs.maxPeople.wrap);
      inputs.cure = field(t('sch_prod_cure'), pr.cure == null ? 7 : pr.cure); g.appendChild(inputs.cure.wrap); g.appendChild(c.el('p', 'muted small', t('sch_prod_cure_note')));
      g.appendChild(c.el('p', 'muted small', t('sch_prod_global_note')));
      impEl = c.el('div', 'pimpact'); m.appendChild(impEl);
      var gd = c.el('details', 'fold pset'), gs = c.el('summary', null, t('sch_prod_global') + '  ·  ' + pr.hours + ' h  ·  ×' + pr.factor + '  ·  ' + (pr.maxDays == null ? 20 : pr.maxDays) + ' d'); gd.appendChild(gs); gd.appendChild(g); m.appendChild(gd);
      if (flt.setOpen) gd.open = true; gd.addEventListener('toggle', function () { flt.setOpen = gd.open; });
      var presets = S.presetList(s.cf);
      var usedIds = {}; Object.keys(s.tasks || {}).forEach(function (k) { if (s.tasks[k].tpl) usedIds[s.tasks[k].tpl] = 1; });
      Object.keys(pr.types).forEach(function (k) { usedIds[k] = 1; });
      var hiddenIds = c.A.getHiddenTypes(), isHid = {}; hiddenIds.forEach(function (x) { isHid[x] = 1; });
      var anyUsed = Object.keys(usedIds).length > 0;
      if (!flt.mode) flt.mode = anyUsed ? 'used' : 'all';
      function o0(o, k) { return o && o[k] != null ? o[k] : ''; }
      function seen(tp) {
        if (flt.mode === 'changed') return !!pr.types[tp.id];
        if (flt.mode === 'used') return !!usedIds[tp.id] || !!tp.custom;
        return usedIds[tp.id] || !isHid[tp.id];
      }
      /* the inputs of one norm; the output figure goes in the table row, the rest in the detail line under it */
      function makeCtl(tp) {
        var eff = S.effTpl({ sched: { prod: pr } }, tp), ctl = { per: {} }, det = c.el('div', 'pdet');
        var keys = tp.norm ? [tp.unit] : Object.keys(tp.per || {});
        keys.forEach(function (k, i) {
          var f = field(t('sch_prod_output') + ' (' + (k === 'def' ? t('sch_prod_default_unit') : k) + ' / ' + t('sch_prod_gangday') + ')', eff.per[k]);
          ctl.per[k] = f.input; if (i > 0) det.appendChild(f.wrap);
        });
        ctl.k0 = keys[0];
        var fg = field(t('sch_prod_gangs'), o0(pr.types[tp.id], 'gangs') || ''); fg.input.placeholder = t('sch_prod_auto'); fg.input.step = '0.5'; fg.input.min = '0.5'; fg.input.max = '10';
        det.appendChild(fg.wrap); ctl.gangs = fg.input;
        var fc = field(t('sch_prod_crew'), mapText(eff.crew), 'text'), fe = field(t('sch_prod_equip'), mapText(eff.eq), 'text');
        det.appendChild(fc.wrap); det.appendChild(fe.wrap);
        ctl.crew = fc.input; ctl.eq = fe.input;
        var pw = c.el('label', 'pfield'); pw.appendChild(c.el('span', 'muted small', t('sch_prod_preset')));
        var sl = c.el('select'), none = c.el('option', null, '—'); none.value = ''; sl.appendChild(none);
        presets.forEach(function (q) { var op = c.el('option', null, q.name || t('sch_preset_' + q.id)); op.value = q.id; sl.appendChild(op); });
        sl.value = eff.preset || S.TPL_PRESET && S.TPL_PRESET[tp.trade || tp.id] || '';
        pw.appendChild(sl); det.appendChild(pw); ctl.preset = sl;
        var fn = field(t('sch_prod_note'), o0(pr.types[tp.id], 'note'), 'text'); fn.input.maxLength = 160; det.appendChild(fn.wrap); ctl.note = fn.input;
        var bb = c.el('div', 'btnrow');
        if (tp.custom) {
          bb.appendChild(c.btn('✎ ' + t('edit'), '', function () { collect(); customForm(tp); }));
          bb.appendChild(c.btn(t('sch_prod_del_custom'), '', function () {
            if (usedIds[tp.id] && s.tasks && Object.keys(s.tasks).some(function (k) { return s.tasks[k].tpl === tp.id; }) && !window.confirm(t('sch_prod_del_used'))) return;
            collect(); pr.custom = (pr.custom || []).filter(function (q) { return q.id !== tp.id; }); delete pr.types[tp.id]; S.registerCustom(pr.custom); build();
          }));
        } else if (!usedIds[tp.id]) bb.appendChild(c.btn(t('sch_prod_hide_type'), '', function () { collect(); c.A.setHiddenTypes(c.A.getHiddenTypes().concat([tp.id])); c.A.save(); build(); }));
        det.appendChild(bb);
        ctl.tp = tp; inputs.types[tp.id] = ctl;
        return det;
      }
      /* toolbar: search, which norms to list, add / export / import */
      var tools = c.el('div', 'ptools');
      var qi = c.el('input'); qi.type = 'search'; qi.placeholder = t('sch_prod_search'); qi.value = flt.q || '';
      var ms = c.el('select'); [['used', t('sch_prod_mode_used')], ['changed', t('sch_prod_mode_changed')], ['all', t('sch_prod_mode_all')]].forEach(function (o) { var op = c.el('option', null, o[1]); op.value = o[0]; if (flt.mode === o[0]) op.selected = true; ms.appendChild(op); });
      ms.addEventListener('change', function () { collect(); flt.mode = ms.value; build(); });
      tools.appendChild(qi); tools.appendChild(ms);
      tools.appendChild(c.btn('＋ ' + t('sch_prod_add'), '', function () { collect(); customForm(null); }));
      tools.appendChild(c.btn('📗 ' + t('sch_prod_export'), '', function () { collect(); exportNorms(); }));
      tools.appendChild(c.btn('⬆️ ' + t('sch_prod_import'), '', function () { collect(); importNorms(); }));
      m.appendChild(tools);
      try { if (Object.keys(S.actualOutput(p) || {}).length) m.appendChild(c.el('p', 'muted small', t('sch_prod_site_note'))); } catch (e) {}
      /* the table */
      var wrap = c.el('div', 'tblwrap ptable'), tb = document.createElement('table'); tb.className = 'grid ptb';
      var hd = document.createElement('thead'), hr = document.createElement('tr');
      [[t('sch_prod_col_code'), ''], [t('sch_prod_col_work'), ''], [t('sch_prod_col_unit'), ''], [t('sch_prod_col_out'), 'num'], [t('sch_prod_col_lib'), 'num'], [t('sch_prod_col_crew'), ''], [t('sch_prod_col_grade'), ''], [t('sch_prod_col_lines'), 'num'], [t('sch_prod_col_days'), 'num'], [t('sch_prod_col_site'), 'num'], ['', '']].forEach(function (h) {
        var th = document.createElement('th'); th.textContent = h[0]; if (h[1]) th.className = h[1]; hr.appendChild(th);
      });
      hd.appendChild(hr); tb.appendChild(hd);
      var tbd = document.createElement('tbody'), infos = [], listed = 0, closed = flt.closed;
      cells = {};
      var actual = {}; try { actual = S.actualOutput(p) || {}; } catch (e) { actual = {}; }
      function addCat(name, list) {
        list = list.filter(seen); if (!list.length) return; listed += list.length;
        var ct = document.createElement('tr'); ct.className = 'g'; var cd = document.createElement('td'); cd.colSpan = 11;
        var changed = list.filter(function (tp) { return pr.types[tp.id]; }).length;
        cd.textContent = (closed[name] ? '▸ ' : '▾ ') + name + '  ·  ' + list.length + (changed ? '  ·  ✎ ' + changed : '');
        ct.addEventListener('click', function () { closed[name] = !closed[name]; cd.textContent = (closed[name] ? '▸ ' : '▾ ') + name + '  ·  ' + list.length + (changed ? '  ·  ✎ ' + changed : ''); applyFilter(); });
        ct.appendChild(cd); tbd.appendChild(ct);
        list.forEach(function (tp) {
          var det = makeCtl(tp), ctl = inputs.types[tp.id], k0 = ctl.k0, lib = tp.per ? tp.per[k0] : '';
          var tr = document.createElement('tr'); if (pr.types[tp.id] && pr.types[tp.id].per && pr.types[tp.id].per[k0] != null) tr.className = 'chg';
          function td(v, cls) { var d = document.createElement('td'); if (cls) d.className = cls; if (v && v.nodeType) d.appendChild(v); else d.textContent = v == null ? '' : v; tr.appendChild(d); return d; }
          td(tp.code || '');
          var wk = c.el('span'); wk.appendChild(document.createTextNode(tp.label)); var nt = o0(pr.types[tp.id], 'note') || tp.note; if (nt) wk.appendChild(c.el('small', 'muted', '  ' + nt)); td(wk);
          td(tp.norm ? tp.unit : (k0 === 'def' ? t('sch_prod_default_unit') : k0));
          var oi = ctl.per[k0]; oi.className = 'cell'; oi.addEventListener('input', function () { var v = parseFloat(oi.value); tr.classList.toggle('chg', isFinite(v) && Math.abs(v - lib) > 1e-9); scheduleImpact(); });
          td(oi, 'num'); td(lib, 'num');
          td(mapText(S.effTpl({ sched: { prod: pr } }, tp).crew), 'crewtx');
          td(tp.grade || '');
          var dl = td('', 'num'), dd = td('', 'num'); cells[tp.id] = { n: dl, d: dd };
          var sa = td('', 'num'), ao = actual[tp.id];
          if (ao && ao.ratio != null) {
            var sug = lib * ao.ratio, shown = sug >= 100 ? Math.round(sug) : Math.round(sug * 100) / 100, pc = Math.round((ao.ratio - 1) * 100);
            if (ao.enough) {
              var sp = c.el('span', pc < 0 ? 'worse' : pc > 0 ? 'better' : 'muted', shown + ' (' + (pc > 0 ? '+' : '') + pc + '%)');
              sa.appendChild(sp);
              var ub = c.btn(t('sch_prod_use'), 'boqmenu', function () { oi.value = shown; oi.dispatchEvent(new Event('input')); }); ub.title = t('sch_prod_use_tip', { n: ao.lines, d: Math.round(ao.days * 10) / 10 });
              sa.appendChild(ub);
            } else { sa.appendChild(c.el('span', 'muted', '…')); sa.title = t('sch_prod_site_few'); }
          }
          var act = td(''), more = c.btn('▾', 'boqmenu', function () { dr.hidden = !dr.hidden; more.textContent = dr.hidden ? '▾' : '▴'; });
          more.setAttribute('aria-label', t('sch_prod_details')); act.appendChild(more);
          var rs = c.btn('↺', 'boqmenu', function () { collect(); delete pr.types[tp.id]; build(); }); rs.title = t('sch_prod_reset_row'); act.appendChild(rs);
          var dr = document.createElement('tr'); dr.className = 'pdetrow'; dr.hidden = true; var dtd = document.createElement('td'); dtd.colSpan = 11; dtd.appendChild(det); dr.appendChild(dtd);
          tbd.appendChild(tr); tbd.appendChild(dr);
          infos.push({ tr: tr, dr: dr, cat: name, text: ((tp.code || '') + ' ' + tp.label + ' ' + tp.unit + ' ' + (tp.cat || '')).toLowerCase() });
        });
      }
      S.NORM_CATS.concat(['My norms']).forEach(function (cat) { addCat(cat === 'My norms' ? t('sch_prod_my') : cat, S.NORM_TEMPLATES.filter(function (tp) { return tp.cat === cat; })); });
      addCat(t('sch_cat_other'), S.OTHER_TEMPLATES);
      tb.appendChild(tbd); wrap.appendChild(tb); m.appendChild(wrap);
      if (!listed) m.insertBefore(c.el('p', 'muted small', t('sch_prod_none')), wrap);
      function applyFilter() {
        var q = (qi.value || '').toLowerCase().trim(); flt.q = qi.value;
        infos.forEach(function (x) { var show = !closed[x.cat] && (!q || x.text.indexOf(q) >= 0); x.tr.hidden = !show; if (!show) x.dr.hidden = true; });
      }
      qi.addEventListener('input', applyFilter); applyFilter();
      if (hiddenIds.length) m.appendChild(c.btn(t('sch_prod_unhide', { n: hiddenIds.length }), '', function () { collect(); c.A.setHiddenTypes([]); c.A.save(); build(); }));
      scheduleImpact(0);
      var stale = Object.keys(pr.types).filter(function (id) { return !S.templateById(id); });
      if (stale.length) {
        var sp = c.panel(t('sch_prod_stale'));
        sp.appendChild(c.el('p', 'muted small', t('sch_prod_stale_note', { x: stale.join(', ') })));
        sp.appendChild(c.btn(t('sch_prod_stale_remove'), '', function () { collect(); stale.forEach(function (id) { delete pr.types[id]; }); build(); }));
        m.insertBefore(sp, m.children[3] || null);
      }
      var br = c.el('div', 'btnrow');
      br.appendChild(c.btn(t('save'), 'primary', function () { collect(); s.prod = L.sanitizeProd(pr);
        if (p.boq.length && Object.keys(s.tasks || {}).length && window.confirm(t('sch_prod_regen_ask'))) S.generate(p, { only: 'all', strategy: 'trade', end: p.endDate && L.isDate(p.endDate) ? p.endDate : '' });
        A.save(); close(); if (done) done(); else A.rerender(); }));
      br.appendChild(c.btn(t('sch_prod_save_default'), '', function () { collect(); s.prod = L.sanitizeProd(pr); A.setProdDefault(s.prod); A.save(); A.toast(t('sch_prod_default_saved')); }));
      m.appendChild(br);
      var br2 = c.el('div', 'btnrow');
      br2.appendChild(c.btn(t('sch_prod_reset'), '', function () { pr = { hours: 8, factor: 1, maxDays: 20, earth: 'auto', mechMin: 100, types: {} }; build(); }));
      br2.appendChild(c.btn('📦 ' + t('sch_presets'), '', function () { collect(); close(); openPresets(c, 'prod', function () { openProductivity(c, done); }); }));
      br2.appendChild(c.btn(t('sch_prod_use_default'), '', function () { var d0 = A.getProdDefault(); if (!d0) { A.toast(t('sch_prod_no_default')); return; } pr = JSON.parse(JSON.stringify(d0)); build(); }));
      m.appendChild(br2);
      m.appendChild(c.btn(t('cancel'), 'block', function () { close(); if (done) done(); }));
    }
    /* keep only what differs from the built-in table */
    function collect() {
      if (!inputs.hours) return;
      pr.hours = num(inputs.hours.input.value, 8); pr.factor = num(inputs.factor.input.value, 1);
      var md = parseFloat(inputs.maxDays.input.value); pr.maxDays = isFinite(md) && md >= 0 ? md : 20;
      pr.earth = inputs.earth ? inputs.earth.value : 'auto'; if (inputs.region) { if (inputs.region.value === '') delete pr.region; else pr.region = +inputs.region.value; } if (inputs.source) { if (inputs.source.value) pr.source = inputs.source.value; else delete pr.source; } pr.parallel = !!(inputs.parallel && inputs.parallel.checked); var mpx = inputs.maxPeople ? parseInt(inputs.maxPeople.input.value, 10) : 0; pr.maxPeople = isFinite(mpx) && mpx > 0 ? mpx : 0; var cu = inputs.cure ? parseFloat(inputs.cure.input.value) : 7; pr.cure = isFinite(cu) && cu >= 0 ? Math.min(60, cu) : 7; var mm = inputs.mechMin ? parseFloat(inputs.mechMin.input.value) : 100; pr.mechMin = isFinite(mm) && mm >= 0 ? mm : 100;
      Object.keys(inputs.types).forEach(function (id) {
        var ctl = inputs.types[id], tp = ctl.tp, e = {}, per = {};
        Object.keys(ctl.per).forEach(function (k) { var v = num(ctl.per[k].value, tp.per[k]); if (Math.abs(v - tp.per[k]) > 1e-9) per[k] = v; });
        if (Object.keys(per).length) e.per = per;
        if (ctl.note && ctl.note.value.trim()) e.note = ctl.note.value.trim();
        var gv = parseFloat(ctl.gangs.value); if (isFinite(gv) && gv > 0) e.gangs = Math.round(Math.max(0.5, Math.min(10, gv)) * 2) / 2;
        var crew = parseMap(ctl.crew.value), eq = parseMap(ctl.eq.value);
        if (mapText(crew) !== mapText(tp.crew)) e.crew = crew;
        if (mapText(eq) !== mapText(tp.eq)) e.eq = eq;
        var base = S.TPL_PRESET[tp.trade || tp.id] || tp.preset || '';
        if (ctl.preset.value !== base) e.preset = ctl.preset.value || base;
        if (Object.keys(e).length) pr.types[id] = e; else delete pr.types[id];
      });
    }
    ov.appendChild(m);
    document.body.appendChild(ov);
    build();
  }

  /* holidays and other days off: the schedule skips them like a Sunday */
  function openHolidays(c) {
    var p = c.p, t = c.t, A = c.A, s = p.sched;
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal importmodal');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function changed() { A.save(); A.rerender(); draw(); }
    function draw() {
      m.textContent = '';
      m.appendChild(c.el('h2', null, t('sch_hol')));
      m.appendChild(c.el('p', 'muted small', t('sch_hol_note')));
      var pn = c.panel(null);
      if (!s.hol.length) pn.appendChild(c.el('p', 'muted small', t('sch_hol_none')));
      s.hol.forEach(function (h, i) {
        var row = c.el('div', 'improw'), tx = c.el('span', 'stext');
        tx.appendChild(c.el('b', null, h.name || t('sch_hol_day')));
        tx.appendChild(c.el('small', 'muted', A.fmtDate(h.from) + (h.to ? ' – ' + A.fmtDate(h.to) : '')));
        row.appendChild(tx);
        var del = c.btn('✕', '', function () { s.hol.splice(i, 1); changed(); }); row.appendChild(del);
        pn.appendChild(row);
      });
      m.appendChild(pn);
      var br = c.el('div', 'btnrow');
      br.appendChild(c.btn(t('sch_hol_add'), 'primary', function () {
        A.openForm({
          title: t('sch_hol_add'),
          fields: [
            { key: 'name', label: t('sch_hol_name'), type: 'text', value: '' },
            { key: 'from', label: t('sch_hol_from'), type: 'date', value: s.start || L.todayStr() },
            { key: 'to', label: t('sch_hol_to'), type: 'date', value: '' }
          ],
          onSubmit: function (v) {
            if (!L.isDate(v.from)) return t('sch_hol_bad');
            s.hol.push({ from: v.from, to: L.isDate(v.to) && v.to > v.from ? v.to : '', name: String(v.name || '').trim().slice(0, 40) });
            s.hol = L.sanitizeSched({ hol: s.hol }).hol;
            A.save(); A.rerender(); window.setTimeout(function () { if (ov.parentNode) draw(); }, 30);
            return null;
          }
        });
      }));
      br.appendChild(c.btn(t('sch_hol_eth'), '', function () {
        var y0 = parseInt((s.start || p.startDate || L.todayStr()).slice(0, 4), 10), y1 = parseInt((p.endDate || s.start || L.todayStr()).slice(0, 4), 10);
        if (!(y1 >= y0) || y1 - y0 > 6) y1 = y0 + 1;
        var n = 0;
        for (var y = y0; y <= y1; y++) S.holidaysEthiopia(y).forEach(function (h) {
          if (!s.hol.some(function (x) { return x.from === h.from; })) { s.hol.push({ from: h.from, to: '', name: h.name }); n += 1; }
        });
        s.hol = L.sanitizeSched({ hol: s.hol }).hol;
        A.toast(t('sch_hol_added', { n: n })); changed();
      }));
      m.appendChild(br);
      if (s.hol.length) m.appendChild(c.btn(t('sch_hol_clear'), 'block', function () { s.hol = []; changed(); }));
      m.appendChild(c.btn(t('close'), 'block', close));
    }
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    draw();
  }

  function editSettings(c) {
    var p = c.p, t = c.t, s = p.sched;
    c.A.openForm({
      title: t('sch_settings'),
      fields: [
        { key: 'start', label: t('sch_start'), type: 'date', value: s.start },
        { key: 'rest', label: t('sch_rest'), type: 'select', value: s.off.length === 0 ? 'none' : s.off.length === 1 ? 'sun' : 'satsun',
          options: [{ value: 'sun', label: t('sch_rest_sun') }, { value: 'satsun', label: t('sch_rest_sat_sun') }, { value: 'none', label: t('sch_rest_none') }] },
        { type: 'note', text: t('sch_start_note') }
      ],
      onSubmit: function (v) {
        var snap = snapOf(c), startWas = p.startDate;
        s.start = L.isDate(v.start) ? v.start : '';
        if (s.start) p.startDate = s.start;   // one start date for the project and its schedule
        s.off = v.rest === 'none' ? [] : v.rest === 'satsun' ? [0, 6] : [0];
        c.A.save(); c.A.rerender(); undoToast(c, snap, t('sch_saved'), function () { p.startDate = startWas; });
        return null;
      }
    });
  }

  function basisText(c, r, task) {
    S.prodOf(c.p);
    if (task && task.tpl === 'ra') return ' · ' + c.t('sch_basis') + ': ' + c.t('ra_opt');
    var tpl = task && task.tpl ? S.templateById(task.tpl) : null;
    if (!tpl) return '';
    var per = S.outputOf(tpl, r.unit);
    return ' · ' + c.t('sch_basis') + ': ' + tpl.label + (tpl.per ? ' (' + S.fmtNum(per) + ' ' + (r.unit || '') + ' ' + c.t('sch_per_day') + ')' : '');
  }

  function linkText(c, r) {
    if (!r.preds || !r.preds.length) return '';
    return r.preds.map(function (q) {
      var pr = c.sc.byId[q.id];
      var lag = q.lag ? (q.lag > 0 ? '+' : '') + q.lag + 'd' : '';
      return (pr ? pr.n : '?') + ' ' + q.type + lag;
    }).join(', ');
  }

  /* ---------- inline cells: quantity, duration and predecessors straight in the list and the Gantt ---------- */
  function qtyText(r) { return isTask(r) && r.qty > 0 ? S.fmtNum(r.qty) + (r.unit ? ' ' + r.unit : '') : ''; }
  function linkList(r) { return r.sched && r.preds ? r.preds : (r.task && r.task.pred) || []; }
  function newTask(p, id) { return p.sched.tasks[id] || (p.sched.tasks[id] = { dur: 0, start: '', par: false, mp: {}, eq: {} }); }

  /* put a small input in the cell; Enter or leaving the cell saves, Escape cancels, a refused value shows its reason */
  function inlineEdit(c, cell, value, type, commit) {
    var input = document.createElement('input');
    input.type = type; input.value = value; input.className = 'gcell-in';
    if (type === 'number') { input.step = '0.25'; input.min = '0'; input.inputMode = 'decimal'; } else { input.maxLength = 80; input.setAttribute('enterkeyhint', 'done'); }
    cell.textContent = ''; cell.classList.add('editing');
    cell.appendChild(input);
    input.focus(); input.select();
    var done = false;
    function end(save) {
      if (done) return;
      done = true;
      var err = save ? commit(input.value) : null;
      if (err) c.A.toast(err);
      if (err || !save) c.A.rerender();
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); end(true); }
      else if (e.key === 'Escape') { e.preventDefault(); end(false); }
    });
    input.addEventListener('blur', function () { end(true); });
    ['click', 'pointerdown'].forEach(function (ev) { input.addEventListener(ev, function (e) { e.stopPropagation(); }); });
  }

  function durCell(c, r, cls) {
    var cell = c.el('div', cls + ' dur' + (isTask(r) ? ' edit' : ''), r.dur ? S.fmtNum(r.dur) : (isTask(r) ? '—' : ''));
    if (!isTask(r)) return cell;
    cell.title = c.t('sch_duration');
    cell.addEventListener('click', function (e) {
      e.stopPropagation();
      if (cell.classList.contains('editing')) return;
      inlineEdit(c, cell, r.dur || '', 'number', function (v) {
        var d = Number(v);
        if (v === '' || !(d >= 0)) return v === '' ? null : c.t('required');
        d = Math.min(9999, Math.round(d * 100) / 100);
        if (Math.abs(d - (r.dur || 0)) < 1e-9) { c.A.rerender(); return null; }
        newTask(c.p, String(r.id)).dur = d;
        c.A.save(); c.A.rerender();
        return null;
      });
    });
    return cell;
  }

  function predCell(c, r, cls) {
    var list = linkList(r), txt = S.formatLinks(list, c.sc);
    var implicit = list.length > 0 && list.every(function (q) { return q.implicit; });
    var cell = c.el('div', cls + ' pred' + (isTask(r) ? ' edit' : '') + (implicit ? ' implicit' : '') + (r.conflict ? ' bad' : ''), txt);
    if (!isTask(r)) return cell;
    cell.title = c.t('sch_pred_ids') + ' · 3, 5SS+2, 7FF-1';
    cell.addEventListener('click', function (e) {
      e.stopPropagation();
      if (cell.classList.contains('editing')) return;
      inlineEdit(c, cell, txt, 'text', function (v) {
        v = String(v).trim();
        if (v === txt) { c.A.rerender(); return null; }
        var id = String(r.id), res = S.parseLinks(v, c.sc, id);
        if (res.error) return c.t('sch_pred_err_' + res.error.why, { x: res.error.part });
        for (var k = 0; k < res.list.length; k++) if (S.wouldLoop(c.p, id, res.list[k].id)) return c.t('sch_pred_loop');
        newTask(c.p, id).pred = res.list;
        c.A.save(); c.A.rerender();
        return null;
      });
    });
    return cell;
  }

  /* a section that folds; open or closed is remembered while the app is open */
  var folds = {};
  function fold(c, key, title, count, build, openByDefault) {
    var d = document.createElement('details');
    d.className = 'panel fold'; d.dataset.key = key;
    d.open = key in folds ? folds[key] : !!openByDefault;
    var sm = document.createElement('summary');
    sm.appendChild(c.el('span', null, title));
    if (count != null) sm.appendChild(c.el('b', 'foldcount', String(count)));
    d.appendChild(sm);
    d.addEventListener('toggle', function () { folds[key] = d.open; });
    build(d);
    return d;
  }

  /* ---------- hierarchy: group > line > heading-type item > item ---------- */
  /* folded heading rows: kept per project on this device (not mixed up between projects, and still folded after a restart) */
  var hfold = {}, hfPid = '', HF_KEY = 'cpm.schedfold', hfLoaded = false;
  function hfAll() { if (!hfLoaded) { hfLoaded = true; try { hfold = JSON.parse(window.localStorage.getItem(HF_KEY) || '{}') || {}; } catch (e) { hfold = {}; } } return hfold; }
  function hfGet(id) { return !!hfAll()[hfPid + ':' + id]; }
  function hfSet(id, on) { var f = hfAll(); if (on) f[hfPid + ':' + id] = 1; else delete f[hfPid + ':' + id]; try { window.localStorage.setItem(HF_KEY, JSON.stringify(f)); } catch (e) { /* not kept */ } }
  function isTask(r) { return r.level === 2 && !r.head; }
  function isContainer(r) { return r.level < 2 || !!r.head; }
  /* which rows are hidden because a heading above them is folded */
  function hiddenRows(rows) {
    var stack = [], out = [];
    rows.forEach(function (r) {
      while (stack.length && stack[stack.length - 1].depth >= r.depth) stack.pop();
      out.push((!!r.blk && hfGet('blk:' + r.blk)) || stack.some(function (h) { return hfGet(h.id); }));
      if (isContainer(r)) stack.push(r);
    });
    return out;
  }
  function foldBtn(c, r, after) {
    var b = c.el('span', 'foldbtn', hfGet(r.id) ? '▸' : '▾');
    b.setAttribute('role', 'button'); b.setAttribute('aria-label', hfGet(r.id) ? c.t('unfold_all') : c.t('fold_all'));
    b.addEventListener('click', function (e) { e.stopPropagation(); hfSet(r.id, !hfGet(r.id)); if (after) after(); else c.A.rerender(); });
    return b;
  }
  function foldAll(c, on) { c.sc.rows.forEach(function (r) { if (isContainer(r)) hfSet(r.id, on); }); (c.sc.blocks || []).forEach(function (b) { hfSet('blk:' + b.id, on); }); c.A.rerender(); }
  /* one toolbar row: expand, collapse, and (for people who may change the plan) a three-dots menu holding setup, import and export */
  function foldBar(c, body) {
    var p = c.p, row = c.el('div', 'btnrow foldrow');
    row.appendChild(c.btn('▾ ' + c.t('sch_expand_all'), '', function () { foldAll(c, false); }));
    row.appendChild(c.btn('▸ ' + c.t('sch_collapse_all'), '', function () { foldAll(c, true); }));
    if (!c.A.noCost(p)) {
      var more = c.btn('⋮', 'iconbtn', function () {
        var items = [
          ['⚙️ ' + c.t('sch_settings'), function () { editSettings(c); }],
          ['📈 ' + c.t('sch_prod'), function () { openProductivity(c); }],
          ['📦 ' + c.t('sch_presets'), function () { openPresets(c); }],
          ['📅 ' + c.t('sch_hol') + (p.sched.hol.length ? ' (' + p.sched.hol.length + ')' : ''), function () { openHolidays(c); }],
          ['👷 ' + c.t('sch_roles'), function () { goTypes(c, 'mp', 'manpower'); }],
          ['🚜 ' + c.t('sch_machines'), function () { goTypes(c, 'eq', 'equipment'); }],
          ['⬆️ ' + c.t('sch_import'), function () { pickImport(c, false); }]
        ];
        if (p.boq.length && !NOCOST) items.push(['📊 ' + c.t('rb_title'), function () { openBudget(c); }]);
        if (p.boq.length) { items.push(['📤 ' + c.t('sch_export_title'), function () { openExport(c); }]); }
        menuSheet(c, c.t('sch_menu_setup') + ' / ' + c.t('sch_menu_io'), items);
      });
      more.setAttribute('aria-label', c.t('sch_menu_setup') + ' / ' + c.t('sch_menu_io'));
      row.appendChild(more);
    }
    body.appendChild(row);
  }
  function shortDate(c, iso) { if (!iso) return ''; var q = c.A.cal().parts(iso); return (q.d < 10 ? '0' : '') + q.d + '/' + (q.m < 10 ? '0' : '') + q.m + '/' + String(q.y).slice(-2); }

  /* ---------- undo ---------- */
  function snapOf(c) { return JSON.stringify(c.p.sched); }
  function undoToast(c, snap, msg, also) {
    window.setTimeout(function () {
      c.A.toast(msg, { label: c.t('undo'), run: function () {
        var o = JSON.parse(snap), s = c.p.sched;
        Object.keys(s).forEach(function (k) { delete s[k]; });
        Object.keys(o).forEach(function (k) { s[k] = o[k]; });
        if (also) also();
        c.A.save(); c.A.rerender();
      } });
    }, 60);
  }

  /* ---------- quick edit sheet: days, delay, links as chips ---------- */
  /* choose the productivity norm of one item: the same list as in the generator preview, plus the national norms */
  function quickEdit(c0, r0) {
    var p = c0.p, t = c0.t, A = c0.A, id = String(r0.id), snap = snapOf(c0), touched = false;
    var task = p.sched.tasks[id] || (p.sched.tasks[id] = { dur: 0, start: '', par: false, mp: {}, eq: {} });
    var ov = c0.el('div', 'overlay open sheetov'), m = c0.el('div', 'modal importmodal quick');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); if (touched) { A.save(); A.rerender(); undoToast(c0, snap, t('sch_saved')); } }
    function cur() { var sc = S.compute(p); return { sc: sc, r: sc.byId[id] || r0, c: { p: p, t: t, A: A, el: c0.el, btn: c0.btn, panel: c0.panel, sc: sc, keyFn: c0.keyFn, monthLabel: c0.monthLabel } }; }
    function stepper(label, val, onMinus, onPlus, unit) {
      var row = c0.el('div', 'stepper'); row.appendChild(c0.el('span', 'muted', label));
      var box = c0.el('span', 'stepbox');
      box.appendChild(c0.btn('−', '', function () { onMinus(); touched = true; draw(); }));
      box.appendChild(c0.el('b', null, val + (unit ? ' ' + unit : '')));
      box.appendChild(c0.btn('+', '', function () { onPlus(); touched = true; draw(); }));
      row.appendChild(box); return row;
    }
    function draw() {
      var s = cur(), r = s.r;
      m.textContent = '';
      m.appendChild(c0.el('h2', null, r.n + ' · ' + (r.no ? r.no + ' ' : '') + r.desc.slice(0, 70)));
      if (r.sd != null) m.appendChild(c0.el('p', 'muted small', A.fmtDate(r.start) + ' → ' + A.fmtDate(r.finish) + ' · ' + (r.critical ? '● ' + t('sch_critical') : t('sch_float') + ' ' + r.tf + 'd')));
      m.appendChild(stepper(t('sch_duration'), S.fmtNum(task.dur || 0), function () { var st = (task.dur || 0) > 3 ? 1 : 0.5; task.dur = Math.max(0, Math.round(((task.dur || 0) - st) * 100) / 100); },
        function () { var st = (task.dur || 0) >= 3 ? 1 : 0.5; task.dur = Math.min(9999, Math.round(((task.dur || 0) + st) * 100) / 100); }, t('sch_days_short')));
      if (task.tpl && task.gangs) {
        function regang(g) {
          g = Math.max(0.5, Math.min(10, g));
          if (!S.crewIsAuto(p, id) && !window.confirm(t('sch_gangs_overwrite'))) return;
          S.setGangs(p, id, g);
        }
        m.appendChild(stepper(t('sch_gangs'), S.fmtNum(task.gangs), function () { regang(task.gangs - 0.5); }, function () { regang(task.gangs + 0.5); }));
      }
      (function () {
        var itm = p.boq.filter(function (z) { return String(z.id) === id; })[0];
        if (!itm || !L.isItemRow(itm) || L.isHeading(itm)) return;
        var tp = task.tpl ? S.templateById(task.tpl) : null, nr = c0.el('div', 'stepper');
        nr.appendChild(c0.el('span', 'muted', t('sch_norm')));
        var nb = c0.el('span', 'stepbox');
        nb.appendChild(c0.el('b', null, task.tpl === 'ra' ? '📊 ' + t('ra_opt') : tp ? (tp.code ? tp.code + ' ' : '') + tp.label : t('sch_norm_none')));
        nb.appendChild(c0.btn(t('sch_norm_change'), '', function () { pickNorm(c0, { item: itm, cur: task.tpl || 'general', hand: task.hand, onPick: function (typeId) {
          if (task.tpl && !S.crewIsAuto(p, id) && !window.confirm(t('sch_gangs_overwrite'))) return;
          if (task.start && !window.confirm(t('sch_norm_keepdate'))) return;
          S.setNorm(p, id, typeId); touched = true; draw();
        } }); }));
        nr.appendChild(nb); m.appendChild(nr);
      })();
      var xt = extraOf(p, id);
      if (xt) { var xr = c0.el('div', 'btnrow'); xr.appendChild(c0.btn((xt.done ? '☑ ' : '☐ ') + t('xt_done'), '', function () { xt.done = !xt.done; touched = true; draw(); })); xr.appendChild(c0.btn('✎ ' + t('xt_edit'), '', function () { close(); window.setTimeout(function () { extraForm(cur().c, extraOf(p, id)); }, 30); })); m.appendChild(xr); }
      if (!task.start) m.appendChild(stepper(t('sch_delay'), String(task.delay || 0), function () { var d = Math.max(0, (task.delay || 0) - 1); if (d) task.delay = d; else delete task.delay; },
        function () { task.delay = Math.min(999, (task.delay || 0) + 1); }, t('sch_days_short')));
      else {
        var pr = c0.el('div', 'stepper'); pr.appendChild(c0.el('span', 'muted', '📌 ' + t('sch_manual') + ' ' + A.fmtDate(task.start)));
        pr.appendChild(c0.btn(t('sch_unpin'), '', function () { task.start = ''; touched = true; draw(); })); m.appendChild(pr);
      }
      // links as chips
      m.appendChild(c0.el('div', 'muted small qhead', t('sch_pred_col')));
      var chips = c0.el('div', 'chips');
      var list = Array.isArray(task.pred) ? task.pred : [];
      if (!list.length) chips.appendChild(c0.el('span', 'chip auto', task.par ? t('sch_with_prev') : t('sch_after_prev')));
      list.forEach(function (q, i) {
        var ch = c0.el('span', 'chip linkchip');
        ch.appendChild(document.createTextNode(S.formatLinks([q], s.sc)));
        var x = c0.el('button', 'chipx', '✕'); x.type = 'button';
        x.addEventListener('click', function () { task.pred.splice(i, 1); if (!task.pred.length) delete task.pred; touched = true; draw(); });
        ch.appendChild(x); chips.appendChild(ch);
      });
      var add = c0.el('button', 'chip addchip', '＋ ' + t('sch_add_link')); add.type = 'button';
      add.addEventListener('click', function () { pickLink(); });
      chips.appendChild(add);
      m.appendChild(chips);
      // the heading-type item this item belongs to
      var all = s.sc.rows, idx = all.indexOf(r), hd = null;
      for (var z = idx - 1; z >= 0 && !hd; z--) { if (all[z].level < 2) break; if (all[z].head) hd = all[z]; }
      var nestBox = c0.el('div', 'btnrow');
      if (r.parent != null) nestBox.appendChild(c0.btn('⇤ ' + t('sch_outdent'), '', function () { S.setNest(p, id, 'out'); touched = true; draw(); }));
      else if (hd) nestBox.appendChild(c0.btn('⇥ ' + t('sch_indent', { x: hd.desc.slice(0, 28) }), '', function () { S.setNest(p, id, 'in'); touched = true; draw(); }));
      if (p.sched.nest && p.sched.nest[id]) nestBox.appendChild(c0.btn('↺ ' + t('sch_nest_auto'), '', function () { S.setNest(p, id, ''); touched = true; draw(); }));
      if (nestBox.childNodes.length) m.appendChild(nestBox);
      var br = c0.el('div', 'btnrow');
      br.appendChild(c0.btn(t('sch_full_edit'), '', function () { var rr = cur(); touched = false; close(); window.setTimeout(function () { editTask(rr.c, rr.r); }, 30); }));
      br.appendChild(c0.btn(t('close'), 'primary', close));
      m.appendChild(br);
    }
    function pickLink() {
      var s = cur(), tasks = s.sc.rows.filter(function (q) { return isTask(q) && String(q.id) !== id && q.dur > 0; });
      m.textContent = '';
      m.appendChild(c0.el('h2', null, t('sch_add_link')));
      var types = c0.el('select', 'tsel');
      ['FS', 'SS', 'FF', 'SF'].forEach(function (k) { var o = c0.el('option', null, k + ' · ' + t('sch_link_' + k.toLowerCase())); o.value = k; types.appendChild(o); });
      var lag = c0.el('input'); lag.type = 'number'; lag.step = '1'; lag.value = '0'; lag.placeholder = t('sch_lag');
      var row = c0.el('div', 'stepper'); row.appendChild(types); row.appendChild(lag); m.appendChild(row);
      var box = c0.el('div', 'panel pickbox');
      tasks.forEach(function (q) {
        var it = c0.el('div', 'improw weekrow'); it.appendChild(c0.el('span', 'sid', String(q.n)));
        var tx = c0.el('span', 'stext'); tx.appendChild(c0.el('b', null, q.desc)); it.appendChild(tx);
        it.addEventListener('click', function () {
          if (S.wouldLoop(p, id, q.id)) { A.toast(t('sch_pred_loop')); return; }
          if (!Array.isArray(task.pred)) task.pred = [];
          var ty = types.value, lg = Math.round(Number(lag.value) || 0);
          if (task.pred.some(function (z) { return String(z.id) === String(q.id) && z.type === ty; })) { A.toast(t('sch_pred_err_twice', { x: q.n })); return; }
          task.pred.push({ id: String(q.id), type: ty, lag: lg });
          touched = true; draw();
        });
        box.appendChild(it);
      });
      m.appendChild(box);
      m.appendChild(c0.btn(t('cancel'), 'block', draw));
    }
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    draw();
  }

  function editTask(c, r) {
    var p = c.p, t = c.t, id = String(r.id), snap = snapOf(c);
    var task = p.sched.tasks[id] || (p.sched.tasks[id] = { dur: 0, start: '', par: false, mp: {}, eq: {} });
    var mode = task.start ? 'fixed' : Array.isArray(task.pred) ? 'links' : task.par ? 'with' : 'after';
    var cur = Array.isArray(task.pred) ? task.pred : [];
    var show = { key: 'mode', values: ['links', 'fixed'] };
    var fields = [
      { key: 'dur', label: t('sch_duration'), type: 'number', min: 0, step: '0.25', value: task.dur || '', ph: '0' },
      { key: 'mode', label: t('sch_starts'), type: 'select', value: mode,
        options: [{ value: 'after', label: t('sch_after_prev') }, { value: 'with', label: t('sch_with_prev') }, { value: 'links', label: t('sch_links') }, { value: 'fixed', label: t('sch_fixed') }] },
      { key: 'start', label: t('sch_start'), type: 'date', value: task.start, showFor: { key: 'mode', values: ['fixed'] } },
      { key: 'preds', label: t('sch_pred_ids'), type: 'text', value: S.formatLinks(cur, c.sc), ph: '3, 5SS+2, 7FF-1', max: 80, showFor: show },
      { type: 'note', text: t('sch_links_note'), showFor: show }
    ];
    fields.push({ key: 'delay', label: t('sch_delay'), type: 'number', min: 0, step: '1', noCalc: true, value: task.delay || '', ph: '0', showFor: { key: 'mode', values: ['after', 'with', 'links'] } });
    var info = [];
    if (r.sd != null) {
      info.push(t('sch_now') + ' ' + c.A.fmtDate(r.start) + ' → ' + c.A.fmtDate(r.finish));
      info.push((r.critical ? t('sch_critical') + ' · ' : '') + t('sch_float') + ' ' + r.tf + 'd · ' + t('sch_free_float') + ' ' + r.ff + 'd');
      if (r.conflict) info.push('⚠ ' + t('sch_conflict', { n: r.conflict }));
      if (r.cycle) info.push('⚠ ' + t('sch_loop'));
    } else info.push(t('sch_set_duration'));
    fields.push({ type: 'note', text: info.join('\n') + basisText(c, r, task) });
    c.A.openForm({
      title: r.n + ' · ' + (r.no ? r.no + ' ' : '') + r.desc.slice(0, 60),
      fields: fields,
      onSubmit: function (v) {
        if (v.mode === 'fixed' && !L.isDate(v.start)) return t('required');
        var preds = [];
        if (v.mode === 'links' || v.mode === 'fixed') {
          var res = S.parseLinks(v.preds, c.sc, id);
          if (res.error) return t('sch_pred_err_' + res.error.why, { x: res.error.part });
          for (var k = 0; k < res.list.length; k++) if (S.wouldLoop(p, id, res.list[k].id)) return t('sch_pred_loop');
          preds = res.list;
        }
        task.dur = Math.min(9999, Math.max(0, Math.round(v.dur * 100) / 100));
        task.par = v.mode === 'with';
        task.start = v.mode === 'fixed' ? v.start : '';
        if (v.mode === 'links' || v.mode === 'fixed') task.pred = preds; else delete task.pred;
        if (v.mode !== 'fixed' && Number(v.delay) > 0) task.delay = Math.min(999, Math.round(Number(v.delay))); else delete task.delay;
        c.A.save(); c.A.rerender();
        return null;
      }
    });
  }

  /* ---------- critical path and delays ---------- */
  function criticalPanel(c, body, g) {
    var t = c.t, A = c.A, sc = c.sc;
    var slipPlan = S.reschedule(c.p, g.asOf, false), slipN = c.bid ? 0 : slipPlan.extended.length + slipPlan.delayed.length;   // an offer cannot be behind
    var pn = c.panel(t('sch_critical_path'), { key: 'sch_critical', open: slipN > 0, sum: sc.critical.length + ' / ' + sc.count + (slipN ? ' · ⚠ ' + slipN : '') });
    pn.appendChild(c.kv(t('sch_finish_date'), A.fmtDate(sc.finish)));
    pn.appendChild(c.kv(t('sch_critical_tasks'), sc.critical.length + ' / ' + sc.count));
    if (sc.conflicts.length) pn.appendChild(c.el('div', 'warn', t('sch_conflicts', { n: sc.conflicts.length })));
    if (sc.cycles.length) pn.appendChild(c.el('div', 'warn', t('sch_loops', { n: sc.cycles.length })));
    var list = sc.critical.slice(0, 12).map(function (id) { var r = sc.byId[String(id)]; return r.n + ' · ' + r.desc.slice(0, 34); });
    if (list.length) {
      var ul = c.el('ol', 'critlist');
      list.forEach(function (x) { ul.appendChild(c.el('li', null, x)); });
      if (sc.critical.length > 12) ul.appendChild(c.el('li', 'muted', '… +' + (sc.critical.length - 12)));
      pn.appendChild(ul);
    }
    pn.appendChild(c.el('p', 'muted small', t('sch_critical_note')));
    var plan = slipPlan, n = slipN;
    if (!c.bid && (n || plan.preserved.length)) {
      pn.appendChild(c.el('div', 'warn', t('sch_slip', { n: n, m: plan.preserved.length, d: A.fmtDate(g.asOf) })));
      if (n) pn.appendChild(c.btn(t('sch_reschedule'), 'primary', function () {
        var res = S.reschedule(c.p, g.asOf, true);
        c.A.save(); c.A.rerender();
        A.toast(t('sch_rescheduled', { n: res.extended.length + res.delayed.length }));
      }));
      if (plan.preserved.length) pn.appendChild(c.btn(n ? 'Also move fixed-date tasks' : 'Reschedule (incl. fixed-date tasks)', n ? '' : 'primary', function () {
        var res = S.reschedule(c.p, g.asOf, true, { moveFixed: true });
        c.A.save(); c.A.rerender();
        A.toast(t('sch_rescheduled', { n: res.extended.length + res.delayed.length }));
      }));
    }
    body.appendChild(pn);
  }

  /* ---------- Manpower and Equipment ---------- */
  function usageSection(body, p, A, kind) {
    var c = ctx(p, A), t = c.t, isMp = kind === 'mp';
    var list = isMp ? p.sched.roles : p.sched.equip, field = isMp ? 'mp' : 'eq';
    var usage = isMp ? S.manpower(p, c.sc, c.keyFn) : S.equipment(p, c.sc, c.keyFn);
    var sum = c.panel(isMp ? t('sch_manpower') : t('sch_equipment'));
    if (c.sc.count) {
      if (isMp) sum.appendChild(c.kv(t('sch_peak'), String(usage.peak)));
      sum.appendChild(c.kv(isMp ? t('sch_manday_total') : t('sch_machday_total'), num(usage.totalDays)));
    }
    if (!list.length) sum.appendChild(c.el('p', 'muted small', isMp ? t('sch_no_roles') : t('sch_no_machines')));
    sum.appendChild(c.btn('📦 ' + t('sch_presets'), 'block', function () { openPresets(c, isMp ? 'mp' : 'eq'); }));
    var pn = fold(c, kind + '-types', isMp ? t('sch_roles') : t('sch_machines'), list.length, function (d) {
      usage.rows.forEach(function (u) {
        var r = c.el('div', 'urow');
        r.tabIndex = 0; r.setAttribute('role', 'button');
        var left = c.el('div', 'meta');
        left.appendChild(c.el('div', 'title', u.item.name));
        var sub = isMp ? (u.item.type === 'permanent' ? t('sch_permanent') : t('sch_temporary')) + (u.item.person ? ' · ' + u.item.person : '') : (u.item.source === 'Own' ? t('sch_own') : t('sch_rental'));
        left.appendChild(c.el('div', 'detail', sub));
        r.appendChild(left);
        var right = c.el('div', 'uright');
        right.appendChild(c.el('b', null, String(u.peak || 0)));
        right.appendChild(c.el('span', 'muted small', ' · ' + num(u.days) + ' ' + (isMp ? t('sch_mandays') : t('sch_machdays'))));
        r.appendChild(right);
        r.addEventListener('click', function () { isMp ? editRole(c, u.item) : editMachine(c, u.item); });
        d.appendChild(r);
      });
      var row = c.el('div', 'btnrow');
      row.appendChild(c.btn(isMp ? t('sch_add_role') : t('sch_add_machine'), 'primary', function () { isMp ? editRole(c, null) : editMachine(c, null); }));
      if (!list.length) row.appendChild(c.btn(t('sch_add_standard'), '', function () {
        (isMp ? STD_ROLES : STD_EQUIP).forEach(function (x) {
          list.push(isMp ? { id: L.newId(), name: x[0], type: x[1], person: '', count: x[1] === 'permanent' ? 1 : 0 } : { id: L.newId(), name: x[0], source: x[1] });
        });
        A.save(); A.rerender();
      }));
      d.appendChild(row);
    }, !list.length);
    body.appendChild(sum);
    if (c.work && list.length) soonPanel(c, body, field, list);
    if (!p.boq.length) { noteIfEmpty(c, body); return; }
    // per task assignment: the tasks come first
    var tp = c.panel(isMp ? t('sch_crew') : t('sch_machines_per_task'));
    if (!list.length) tp.appendChild(c.el('p', 'muted small', isMp ? t('sch_no_roles') : t('sch_no_machines')));
    else {
      tp.appendChild(c.el('p', 'muted small', t('sch_tap_assign')));
      c.sc.rows.forEach(function (r) {
        if (!isTask(r) || r.kind === 'plain' && !r.dur) return;
        var line = c.el('div', 'srow lv2');
        line.tabIndex = 0; line.setAttribute('role', 'button');
        var ti = c.el('div', 'stitle'); ti.appendChild(c.el('span', 'sid', String(r.n))); if (r.no) ti.appendChild(c.el('span', 'bno', r.no)); ti.appendChild(document.createTextNode(r.desc)); line.appendChild(ti);
        var parts = [];
        list.forEach(function (x) { var n = r.task && r.task[field] ? r.task[field][String(x.id)] : 0; if (n > 0) parts.push(x.name + ' ' + n); });
        line.appendChild(c.el('div', 'smeta', parts.length ? parts.join(' · ') : t('sch_none_assigned')));
        line.addEventListener('click', function () { editAssign(c, r, list, field); });
        tp.appendChild(line);
      });
    }
    body.appendChild(tp);
    body.appendChild(pn);

    if (list.length && c.sc.count) {
      body.appendChild(fold(c, kind + '-month', isMp ? t('sch_by_month_mp') : t('sch_by_month_eq'), null, function (g) {
        var wrap = c.el('div', 'tablewrap'), tb = document.createElement('table');
        tb.className = 'gridtable';
        var hr = document.createElement('tr');
        hr.appendChild(c.el('th', 'sticky', isMp ? t('sch_role') : t('sch_machine')));
        usage.months.forEach(function (m) { hr.appendChild(c.el('th', null, c.monthLabel(m))); });
        tb.appendChild(hr);
        usage.rows.forEach(function (u) {
          if (!u.days && !u.peak) return;
          var tr = document.createElement('tr');
          tr.appendChild(c.el('td', 'sticky', u.item.name));
          usage.months.forEach(function (m) { tr.appendChild(c.el('td', u.months[m] ? 'on' : '', u.months[m] ? num(u.months[m]) : '')); });
          tb.appendChild(tr);
        });
        wrap.appendChild(tb);
        g.appendChild(wrap);
        g.appendChild(c.el('p', 'muted small', isMp ? t('sch_grid_note_mp') : t('sch_grid_note_eq')));
      }, false));
      if (isMp && usage.hist.length) {
        body.appendChild(fold(c, 'mp-daily', t('sch_daily_head'), null, function (hp) {
          var chart = c.el('div', 'histo');
          var max = usage.peak || 1;
          usage.hist.forEach(function (h) {
            var b = c.el('i'); b.style.height = Math.max(2, Math.round(h.n / max * 100)) + '%'; b.title = c.A.fmtDate(h.date) + ': ' + h.n;
            chart.appendChild(b);
          });
          hp.appendChild(chart);
          hp.appendChild(c.el('p', 'muted small', t('sch_peak') + ': ' + usage.peak));
        }, false));
      }
    }
  }

  function editAssign(c, r, list, field) {
    var t = c.t, p = c.p, id = String(r.id);
    var task = p.sched.tasks[id] || (p.sched.tasks[id] = { dur: 0, start: '', par: false, mp: {}, eq: {} });
    var fields = list.map(function (x) {
      return { key: 'k' + x.id, label: x.name, type: 'number', min: 0, step: '1', noCalc: true, value: task[field][String(x.id)] || '', ph: '0' };
    });
    c.A.openForm({
      title: (r.no ? r.no + ' ' : '') + r.desc.slice(0, 60),
      fields: fields,
      focus: false,
      onSubmit: function (v) {
        var out = {};
        list.forEach(function (x) { var n = Math.round(v['k' + x.id]); if (n > 0) out[String(x.id)] = Math.min(n, 9999); });
        task[field] = out;
        c.A.save(); c.A.rerender();
        return null;
      }
    });
  }

  function dropFromTasks(p, id, field) {
    Object.keys(p.sched.tasks).forEach(function (k) { delete p.sched.tasks[k][field][String(id)]; });
  }
  function editRole(c, role) {
    var t = c.t, p = c.p, isNew = !role, x = role || { name: '', type: 'temporary', person: '', count: 1 };
    c.A.openForm({
      title: isNew ? t('sch_add_role') : t('sch_edit_role'),
      fields: [
        { key: 'name', label: t('sch_role'), type: 'text', value: x.name, required: true },
        { key: 'type', label: t('sch_emp_type'), type: 'select', value: x.type, options: [{ value: 'permanent', label: t('sch_permanent') }, { value: 'temporary', label: t('sch_temporary') }] },
        { key: 'person', label: t('sch_person'), type: 'text', value: x.person, showFor: { key: 'type', values: ['permanent'] } },
        { key: 'count', label: t('sch_required_no'), type: 'number', min: 0, step: '1', noCalc: true, value: x.count, showFor: { key: 'type', values: ['permanent'] } }
      ],
      onSubmit: function (v) {
        var clean = { name: v.name.slice(0, 60), type: v.type, person: v.type === 'permanent' ? v.person.slice(0, 60) : '', count: v.type === 'permanent' ? Math.max(0, Math.round(v.count)) : 0 };
        if (isNew) { clean.id = L.newId(); p.sched.roles.push(clean); } else Object.assign(role, clean);
        c.A.save(); c.A.rerender();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('sch_confirm_delete', { name: role.name }))) return false;
        p.sched.roles = p.sched.roles.filter(function (r) { return r.id !== role.id; });
        dropFromTasks(p, role.id, 'mp');
        c.A.save(); c.A.rerender();
        return true;
      }
    });
  }
  function editMachine(c, m) {
    var t = c.t, p = c.p, isNew = !m, x = m || { name: '', source: 'Rental' };
    c.A.openForm({
      title: isNew ? t('sch_add_machine') : t('sch_edit_machine'),
      fields: [
        { key: 'name', label: t('sch_machine'), type: 'text', value: x.name, required: true },
        { key: 'source', label: t('sch_source'), type: 'select', value: x.source, options: [{ value: 'Rental', label: t('sch_rental') }, { value: 'Own', label: t('sch_own') }] }
      ],
      onSubmit: function (v) {
        var clean = { name: v.name.slice(0, 60), source: v.source === 'Own' ? 'Own' : 'Rental' };
        if (isNew) { clean.id = L.newId(); p.sched.equip.push(clean); } else Object.assign(m, clean);
        c.A.save(); c.A.rerender();
        return null;
      },
      onDelete: isNew ? null : function () {
        if (!window.confirm(t('sch_confirm_delete', { name: m.name }))) return false;
        p.sched.equip = p.sched.equip.filter(function (r) { return r.id !== m.id; });
        dropFromTasks(p, m.id, 'eq');
        c.A.save(); c.A.rerender();
        return true;
      }
    });
  }

  /* ---------- Cash flow ---------- */
  function secCash(body, p, A) {
    var c = ctx(p, A), t = c.t, cf = p.sched.cf, cfw = S.cashflow(p), money = A.money;
    if (noteIfEmpty(c, body)) return;
    var pay = S.payments(p, c.sc);
    if (c.work) receivedPanel(c, body, pay);

    var st = c.panel(t('sch_cf_settings'), { key: 'sch_cfset', sum: cf.misc + '% · ' + cf.overhead + '% · ' + cf.profit + '%' });
    st.appendChild(c.kv(t('sch_misc'), cf.misc + '%'));
    st.appendChild(c.kv(t('sch_overhead'), cf.overhead + '%'));
    st.appendChild(c.kv(t('sch_profit'), cf.profit + '%'));
    st.appendChild(c.kv(t('sch_split_mode'), t('sch_mode_' + (cf.mode || 'preset')) + (cf.mode && cf.mode !== 'preset' ? ' (' + t('sch_mode_count', { n: cfw.nAnalysis, m: cfw.nItems }) + (cfw.nIncomplete || cfw.nNoAnalysis ? ': ' + t('sch_mode_why', { b: cfw.nIncomplete, z: cfw.nNoAnalysis }) : '') + ')' : '')));
    st.appendChild(c.kv(t('sch_default_split'), t('sch_material') + ' ' + cf.defSplit[0] + '% · ' + t('sch_labour') + ' ' + cf.defSplit[1] + '% · ' + t('sch_equip') + ' ' + cf.defSplit[2] + '%'));
    st.appendChild(c.kv(t('sch_wht_pay'), (p.wht || 0) + '%'));
    if (cf.legacy) st.appendChild(c.el('p', 'muted small', t('sch_legacy_note')));
    st.appendChild(c.kv(t('sch_adv'), cf.advPct + '%'));
    st.appendChild(c.kv(t('sch_interim'), String(cf.cuts.length || cf.interim)));
    body.appendChild(st);
    body.appendChild(c.btn(t('sch_edit'), 'block', function () { editCf(c); }));
    body.appendChild(c.btn('📦 ' + t('sch_presets'), 'block', function () { openPresets(c, 'cf'); }));

    var tp = c.panel(t('sch_cost_summary'), { key: 'sch_costsum', sum: money(L.round2(cfw.withVat)) });
    var T = cfw.totals;
    tp.appendChild(c.kv(t('sch_material'), money(L.round2(T.mat))));
    tp.appendChild(c.kv(t('sch_labour'), money(L.round2(T.lab))));
    tp.appendChild(c.kv(t('sch_equip'), money(L.round2(T.eq))));
    tp.appendChild(c.kv(t('sch_direct'), money(L.round2(cfw.direct)), 'total'));
    tp.appendChild(c.kv(t('sch_misc'), money(L.round2(T.misc))));
    tp.appendChild(c.kv(t('sch_overhead'), money(L.round2(T.oh))));
    tp.appendChild(c.kv(t('sch_profit'), money(L.round2(T.profit)), 'pos'));
    tp.appendChild(c.kv(t('sch_indirect'), money(L.round2(cfw.indirect)), 'total'));
    tp.appendChild(c.kv(t('sch_total_excl'), money(L.round2(T.amount)), 'total'));
    tp.appendChild(c.kv('+ VAT (' + p.vat + '%)', money(L.round2(T.vat))));
    tp.appendChild(c.kv(t('contract_incl_vat'), money(L.round2(cfw.withVat)), 'total'));
    tp.appendChild(c.kv('− ' + t('sch_wht') + ' (' + (p.wht || 0) + '%)', money(L.round2(T.wht))));
    tp.appendChild(c.kv(t('sch_net_pay'), money(L.round2(cfw.net)), 'total'));
    body.appendChild(tp);

    var pp = c.panel(t('sch_payments'), { key: 'sch_pay', sum: String(pay.list.length) });
    pay.list.forEach(function (x) {
      var d = document.createElement('details');
      d.className = 'paydet';
      var sm = document.createElement('summary');
      var name = x.kind === 'adv' ? t('sch_pay_adv') : x.kind === 'final' ? t('sch_pay_final') : x.name;
      sm.appendChild(c.el('span', null, name + (x.date ? ' · ' + A.fmtDate(x.date) : '')));
      sm.appendChild(c.el('b', null, money(L.round2(x.amount))));
      d.appendChild(sm);
      d.appendChild(c.kv(t('sch_material'), money(L.round2(x.mat))));
      d.appendChild(c.kv(t('sch_labour'), money(L.round2(x.lab))));
      d.appendChild(c.kv(t('sch_equip'), money(L.round2(x.eq))));
      d.appendChild(c.kv(t('sch_misc'), money(L.round2(x.misc))));
      d.appendChild(c.kv(t('sch_overhead'), money(L.round2(x.oh))));
      d.appendChild(c.kv(t('sch_profit'), money(L.round2(x.profit))));
      d.appendChild(c.kv('VAT', money(L.round2(x.vat))));
      d.appendChild(c.kv(t('sch_total_incl'), money(L.round2(x.total)), 'total'));
      d.appendChild(c.kv('− ' + t('sch_wht'), money(L.round2(x.wht))));
      d.appendChild(c.kv(t('sch_net_pay'), money(L.round2(x.net)), 'total'));
      d.appendChild(c.kv(t('sch_cum'), (Math.round(x.cumPct * 10) / 10) + '%'));
      pp.appendChild(d);
    });
    pp.appendChild(c.kv(t('sch_total_excl'), money(L.round2(pay.totals.amount)), 'total'));
    var prow = c.el('div', 'btnrow');
    prow.appendChild(c.btn(t('sch_cutoffs'), '', function () { editCuts(c, pay); }));
    if (cf.cuts.length) prow.appendChild(c.btn(t('sch_cutoffs_auto'), '', function () { cf.cuts = []; A.save(); A.rerender(); }));
    pp.appendChild(prow);
    body.appendChild(pp);

    var mv = S.monthlyValue(p, c.sc, c.keyFn);
    if (mv.length) {
      var mp = c.panel(t('sch_monthly'), { key: 'sch_monthly', sum: String(mv.length) });
      var max = mv.reduce(function (m, x) { return Math.max(m, x.value); }, 1);
      mv.forEach(function (x) {
        var r = c.el('div', 'mrow');
        r.appendChild(c.el('span', 'mk', c.monthLabel(x.key)));
        var b = c.el('div', 'mbar'), f = c.el('i'); f.style.width = Math.round(x.value / max * 100) + '%'; b.appendChild(f); r.appendChild(b);
        r.appendChild(c.el('span', 'mv', money(L.round2(x.value)) + ' · ' + Math.round(x.pct) + '%'));
        mp.appendChild(r);
      });
      mp.appendChild(c.el('p', 'muted small', t('sch_monthly_note')));
      body.appendChild(mp);
    }

    var lp = c.panel(t('sch_split_list'));
    lp.appendChild(c.el('p', 'muted small', t('sch_split_note')));
    cfw.rows.forEach(function (x) {
      var line = c.el('div', 'srow lv2' + (x.split.over ? ' bad' : ''));
      line.tabIndex = 0; line.setAttribute('role', 'button');
      line.appendChild(c.el('div', 'stitle', (x.no ? x.no + '  ' : '') + x.desc));
      line.appendChild(c.el('div', 'smeta', money(L.round2(x.amount)) + ' · ' + x.split.mat + '/' + x.split.lab + '/' + x.split.eq + '%' + (x.split.from === 'analysis' ? ' ⚙' : x.split.custom ? ' ✎' : '') + (x.split.ind ? ' · ' + t('sch_ind_short') + ' ' + L.round2(x.split.ind.oh + x.split.ind.profit) + '%' : '') + (x.split.over ? ' ⚠' : '')));
      line.addEventListener('click', function () { editSplit(c, x); });
      lp.appendChild(line);
    });
    body.appendChild(lp);
    if (p.boq.length) body.appendChild(c.btn('📤 ' + t('sch_export_title'), 'block', function () { openExport(c); }));
  }

  function presetOptions(c, extra) {
    var t = c.t, cf = c.p.sched.cf, out = extra ? extra.slice() : [];
    S.presetList(cf).forEach(function (q) {
      var base = q.name || t('sch_preset_' + q.id);
      out.push({ value: q.id, label: base + ' (' + q.split.join('/') + ')' });
    });
    return out;
  }
  function editCf(c) {
    var t = c.t, p = c.p, cf = p.sched.cf, oldPool = S.poolOf(cf);
    c.A.openForm({
      title: t('sch_cf_settings'),
      fields: [
        { key: 'mode', label: t('sch_split_mode'), type: 'select', value: cf.mode || 'preset', options: [
          { value: 'preset', label: t('sch_mode_preset') }, { value: 'an', label: t('sch_mode_an') }, { value: 'full', label: t('sch_mode_full') }] },
        { key: 'misc', label: t('sch_misc') + ' %', type: 'number', min: 0, max: 100, value: cf.misc },
        { key: 'overhead', label: t('sch_overhead') + ' %', type: 'number', min: 0, max: 100, value: cf.overhead },
        { key: 'profit', label: t('sch_profit') + ' %', type: 'number', min: 0, max: 100, value: cf.profit },
        { key: 'preset', label: t('sch_preset_fill'), type: 'select', value: 'keep', options: presetOptions(c, [{ value: 'keep', label: t('sch_preset_keep') }]),
          onChange: function (val, set, get) {
            var sp = S.presetSplit({ misc: Number(get('misc')) || 0, overhead: Number(get('overhead')) || 0, profit: Number(get('profit')) || 0, presets: cf.presets }, val);
            if (sp) { set('mat', sp[0]); set('lab', sp[1]); set('eq', sp[2]); }
          } },
        { key: 'mat', label: t('sch_material') + ' % (' + t('sch_default_split') + ')', type: 'number', min: 0, max: 100, value: cf.defSplit[0] },
        { key: 'lab', label: t('sch_labour') + ' % (' + t('sch_default_split') + ')', type: 'number', min: 0, max: 100, value: cf.defSplit[1] },
        { key: 'eq', label: t('sch_equip') + ' % (' + t('sch_default_split') + ')', type: 'number', min: 0, max: 100, value: cf.defSplit[2] },
        { key: 'saveas', label: t('sch_preset_save'), type: 'text', value: '', ph: t('sch_preset_name'), max: 30 },
        { key: 'wht', label: t('sch_wht_pay') + ' %', type: 'number', min: 0, max: 100, value: p.wht || 0 },
        { key: 'adv', label: t('sch_adv') + ' %', type: 'number', min: 0, max: 100, value: cf.advPct },
        { key: 'interim', label: t('sch_interim'), type: 'number', min: 0, max: 20, step: '1', noCalc: true, value: cf.interim },
        { type: 'note', text: t('sch_cf_note') }
      ],
      onSubmit: function (v) {
        var ind = L.round2(v.misc + v.overhead + v.profit);
        if (ind > 100) return t('sch_split_over');
        var pool = L.round2(100 - ind), sp = [v.mat, v.lab, v.eq];
        var sum = L.round2(sp[0] + sp[1] + sp[2]);
        if (Math.abs(sum - pool) > 0.01) return t('sch_split_sum', { sum: sum, pool: pool, left: L.round2(pool - sum) });
        var name = String(v.saveas || '').replace(/\s+/g, ' ').trim().slice(0, 30);
        if (name) {
          if (cf.presets.length >= 8 && !cf.presets.some(function (q) { return q.name === name; })) return t('sch_preset_full');
          var ex = cf.presets.filter(function (q) { return q.name === name; })[0];
          if (ex) ex.split = sp.slice(); else cf.presets.push({ name: name, split: sp.slice() });
        }
        // the shares of every task that has its own split stay in proportion when the pool changes
        if (Math.abs(pool - oldPool) > 0.001) Object.keys(p.sched.tasks).forEach(function (k) {
          var tk = p.sched.tasks[k];
          if (tk.split && tk.split.length >= 3) tk.split = S.fitSplit(tk.split, pool);
        });
        cf.misc = v.misc; cf.overhead = v.overhead; cf.profit = v.profit;
        cf.mode = v.mode === 'an' || v.mode === 'full' ? v.mode : 'preset';
        cf.defSplit = sp.map(L.round2); cf.advPct = Math.min(100, v.adv); cf.legacy = false;
        p.wht = Math.min(100, Math.max(0, v.wht));
        var n = Math.max(0, Math.min(20, Math.round(v.interim)));
        if (n !== cf.interim) cf.cuts = [];
        cf.interim = n;
        c.A.save(); c.A.rerender();
        return null;
      }
    });
  }
  function editSplit(c, x) {
    var t = c.t, p = c.p, cf = p.sched.cf, pool = S.poolOf(cf);
    var task = p.sched.tasks[String(x.id)] || (p.sched.tasks[String(x.id)] = { dur: 0, start: '', par: false, mp: {}, eq: {} });
    // a split that came from the rate analysis may have another pool (full mode): start the form from the same shares inside the project's pool
    var start = x.split.from === 'analysis' ? S.fitSplit([x.split.mat, x.split.lab, x.split.eq], pool).map(L.round2) : [x.split.mat, x.split.lab, x.split.eq];
    c.A.openForm({
      title: x.desc.slice(0, 60),
      fields: [
        { key: 'preset', label: t('sch_preset'), type: 'select', value: 'keep',
          options: presetOptions(c, [{ value: 'keep', label: t('sch_preset_keep') }]).concat([{ value: 'default', label: t('sch_preset_default') }]),
          onChange: function (val, set) {
            var sp = val === 'default' ? cf.defSplit : S.presetSplit(cf, val);
            if (sp) { set('mat', sp[0]); set('lab', sp[1]); set('eq', sp[2]); }
          } },
        { key: 'mat', label: t('sch_material') + ' %', type: 'number', min: 0, max: 100, value: start[0] },
        { key: 'lab', label: t('sch_labour') + ' %', type: 'number', min: 0, max: 100, value: start[1] },
        { key: 'eq', label: t('sch_equip') + ' %', type: 'number', min: 0, max: 100, value: start[2] },
        { type: 'note', text: t('sch_split_pool', { pool: pool }) }
      ],
      onSubmit: function (v) {
        if (v.preset === 'default') { delete task.split; delete task.su; }
        else {
          var sp = [v.mat, v.lab, v.eq];
          var sum = L.round2(sp[0] + sp[1] + sp[2]);
          if (Math.abs(sum - pool) > 0.01) return t('sch_split_sum', { sum: sum, pool: pool, left: L.round2(pool - sum) });
          task.split = sp.map(L.round2); task.su = true;   // typed in by hand: the rate analysis does not replace it
        }
        c.A.save(); c.A.rerender();
        return null;
      }
    });
  }
  function editCuts(c, pay) {
    var t = c.t, cf = c.p.sched.cf, cuts = pay.cuts, fields = [];
    if (!cuts.length) { c.A.toast(t('sch_cutoffs_none')); return; }
    cuts.forEach(function (d, i) { fields.push({ key: 'd' + i, label: t('sch_cutoff') + ' ' + (i + 1), type: 'date', value: d, required: true }); });
    fields.push({ type: 'note', text: t('sch_cutoff_note') });
    c.A.openForm({
      title: t('sch_cutoffs'),
      fields: fields,
      onSubmit: function (v) {
        var out = [];
        cuts.forEach(function (d, i) { if (L.isDate(v['d' + i]) && out.indexOf(v['d' + i]) < 0) out.push(v['d' + i]); });
        out.sort();
        cf.cuts = out; cf.interim = out.length;
        c.A.save(); c.A.rerender();
        return null;
      }
    });
  }

  /* ---------- Gantt chart ---------- */
  /* Link lines between tasks: an elbow connector from the edge of the predecessor to the edge of the successor. */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function drawLinks(c, rowsBox, rowEls, a, gw, LABEL, width) {
    var sc = c.sc, items = [];
    sc.rows.forEach(function (r) {
      if (!isTask(r) || !r.sched || !r.explicit || !rowEls[String(r.id)]) return;
      r.preds.forEach(function (q) { if (!q.implicit && sc.byId[q.id] && rowEls[String(q.id)]) items.push({ P: sc.byId[q.id], Q: r, q: q }); });
    });
    if (!items.length) return;
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'gt-links');
    svg.setAttribute('width', width);
    svg.setAttribute('height', rowsBox.offsetHeight);
    svg.setAttribute('aria-hidden', 'true');
    rowsBox.appendChild(svg);
    function xs(r) { return LABEL + (r.sd - a) * gw; }
    function xe(r) { return LABEL + (r.fd - a + 1) * gw - 2; }
    items.forEach(function (it) {
      var pe = rowEls[String(it.P.id)], se = rowEls[String(it.Q.id)];
      if (!pe || !se) return;
      var y1 = pe.offsetTop + 13, y2 = se.offsetTop + 13, type = it.q.type;
      var fromEnd = type === 'FS' || type === 'FF', toEnd = type === 'FF' || type === 'SF';
      var x1 = fromEnd ? xe(it.P) : xs(it.P), x2 = toEnd ? xe(it.Q) : xs(it.Q);
      var sf = fromEnd ? 1 : -1, st = toEnd ? 1 : -1;   // side the line leaves / arrives on
      var ex = x1 + sf * 6, tx = x2 + st * 6, ym = y1 + (y2 >= y1 ? 13 : -13), d;
      if (sf === st) { var vx = sf > 0 ? Math.max(ex, tx) : Math.min(ex, tx); d = 'M' + x1 + ' ' + y1 + 'H' + vx + 'V' + y2 + 'H' + x2; }
      else if ((sf > 0 && ex <= tx) || (sf < 0 && ex >= tx)) d = 'M' + x1 + ' ' + y1 + 'H' + tx + 'V' + y2 + 'H' + x2;
      else d = 'M' + x1 + ' ' + y1 + 'H' + ex + 'V' + ym + 'H' + tx + 'V' + y2 + 'H' + x2;
      var cls = 'gl' + (it.Q.conflict ? ' bad' : gantt.critOnly && it.P.critical && it.Q.critical ? ' crit' : '');
      var path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', d); path.setAttribute('class', cls);
      var dir = st > 0 ? -1 : 1;   // arrow points back along the approach
      var head = document.createElementNS(SVGNS, 'path');
      head.setAttribute('d', 'M' + x2 + ' ' + y2 + 'l' + (-dir * 5) + ' -3.5v7z'.replace('l' + (-dir * 5), 'l' + (-dir * 5)));
      head.setAttribute('class', cls + ' head');
      var tip = document.createElementNS(SVGNS, 'title');
      tip.textContent = type + (it.q.lag ? (it.q.lag > 0 ? '+' : '') + it.q.lag + 'd' : '') + ': ' + it.P.desc + ' → ' + it.Q.desc;
      path.appendChild(tip);
      svg.appendChild(path); svg.appendChild(head);
    });
  }

  /* drag the right end of a bar to change the duration (whole days) */
  function dragEnd(c, bx, r, gw) {
    var h = c.el('i', 'gt-handle'), x0 = 0, w0 = 0, k = 0, on = false;
    h.addEventListener('click', function (e) { e.stopPropagation(); });
    h.addEventListener('pointerdown', function (e) { e.stopPropagation(); on = true; x0 = e.clientX; w0 = bx.offsetWidth; k = 0; try { h.setPointerCapture(e.pointerId); } catch (x) {} });
    h.addEventListener('pointermove', function (e) { if (!on) return; k = Math.round((e.clientX - x0) / gw); bx.style.width = Math.max(gw - 2, w0 + k * gw) + 'px'; });
    function up() {
      if (!on) return; on = false;
      if (!k) return;
      var snap = snapOf(c), task = c.p.sched.tasks[String(r.id)];
      if (!task) return;
      task.dur = Math.max(0.25, Math.round(((task.dur || 0) + k) * 100) / 100);
      c.A.save(); c.A.rerender(); undoToast(c, snap, c.t('sch_dur_now', { n: S.fmtNum(task.dur) }));
    }
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', function () { on = false; bx.style.width = ''; });
    bx.appendChild(h);
  }
  /* two-finger pinch on the chart: out = zoom in, in = zoom out */
  function pinch(el, cb) {
    var d0 = 0;
    function dist(e) { var a = e.touches[0], b = e.touches[1]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
    el.addEventListener('touchstart', function (e) { d0 = e.touches.length === 2 ? dist(e) : 0; }, { passive: true });
    el.addEventListener('touchend', function (e) { if (d0 && e.touches.length < 2 && e.changedTouches.length) { d0 = d0; } }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!d0 || e.touches.length !== 2) return;
      var r = dist(e) / d0;
      if (r > 1.35) { d0 = 0; cb(1); } else if (r < 0.7) { d0 = 0; cb(-1); }
    }, { passive: true });
  }

  function secGantt(body, p, A) {
    var c = ctx(p, A), t = c.t, sc = c.sc;
    if (noteIfEmpty(c, body)) return;
    if (sc.sd == null) { body.appendChild(c.el('p', 'empty', t('sch_not_planned'))); return; }
    var g = S.progress(p, sc, asOfDate());
    if (c.bid) g = { by: {}, late: [], lateCount: 0, asOf: g.asOf };
    else progressPanel(c, body, g);
    var bar = c.panel(null);
    bar.appendChild(c.kv(t('sch_period'), range(c)));
    /* the same buttons in four short rows: scale, zoom, what to show, folding */
    var bar4 = c.el('div', 'gtctl'), zr = c.el('div', 'btnrow'), zr2 = c.el('div', 'btnrow'), zr3 = c.el('div', 'btnrow'), zr4 = c.el('div', 'btnrow');
    var sizes = [5, 9, 16, 26, 40], nDays = sc.fd - (sc.sd - ((S.dow(sc.sd) + 6) % 7)) + 1;
    function sizeIdx() { var k = 0; sizes.forEach(function (s, i) { if (Math.abs(s - gantt.gw) < Math.abs(sizes[k] - gantt.gw)) k = i; }); return k; }
    [[t('sch_scale_day'), 26], [t('sch_scale_week'), 9], [t('sch_scale_month'), 5]].forEach(function (x) { zr.appendChild(c.btn((gantt.gw === x[1] ? '● ' : '') + x[0], '', function () { gantt.gw = x[1]; A.rerender(); })); });
    zr.appendChild(c.btn('⌖ ' + t('sch_today'), '', function () { var w = document.querySelector('.gantt'); if (!w) return; var tn = S.toDays(L.todayStr()), aa = sc.sd - ((S.dow(sc.sd) + 6) % 7); w.scrollLeft = Math.max(0, (tn - aa) * gantt.gw - w.clientWidth / 2 + 150); }));
    zr2.appendChild(c.el('span', 'zoomlbl', t('sch_zoom')));
    zr2.appendChild(c.btn('－', '', function () { gantt.gw = sizes[Math.max(0, sizeIdx() - 1)]; A.rerender(); }));
    zr2.appendChild(c.btn(t('sch_fit'), '', function () {
      var wEl = document.querySelector('.gantt'), vw = (wEl ? wEl.clientWidth : window.innerWidth - 24) - gantt.nw - shownCols().reduce(function (s, x) { return s + x.w; }, 0) - 8;
      gantt.gw = Math.max(1.2, Math.min(40, vw / nDays)); A.rerender();
    }));
    zr2.appendChild(c.btn('＋', '', function () { gantt.gw = sizes[Math.min(sizes.length - 1, sizeIdx() + 1)]; A.rerender(); }));
    zr2.appendChild(c.btn(t('sch_name_width') + ' ' + gantt.nw, '', function () { var nws = [110, 150, 220, 300]; gantt.nw = nws[(nws.indexOf(gantt.nw) + 1) % nws.length]; A.rerender(); }));
    zr3.appendChild(c.btn((gantt.links ? '☑ ' : '☐ ') + t('sch_show_links'), '', function () { gantt.links = !gantt.links; A.rerender(); }));
    zr3.appendChild(c.btn(t('sch_columns') + ' (' + shownCols().length + ') ▾', '', function () { columnsMenu(c); }));
    zr3.appendChild(c.btn('📤 ' + t('sch_export_title'), '', function () { openExport(c); }));
    zr4.appendChild(c.btn((gantt.critOnly ? '☑ ' : '☐ ') + t('sch_crit_only'), '', function () { gantt.critOnly = !gantt.critOnly; try { localStorage.setItem('cbs.gantt.crit', gantt.critOnly ? '1' : '0'); } catch (e) {} A.rerender(); }));
    zr4.appendChild(c.btn('▾ ' + t('sch_expand_all'), '', function () { foldAll(c, false); }));
    zr4.appendChild(c.btn('▸ ' + t('sch_collapse_all'), '', function () { foldAll(c, true); }));
    [zr, zr2, zr3, zr4].forEach(function (x) { bar4.appendChild(x); }); bar.appendChild(bar4);
    var lg = c.el('div', 'glegend');
    [['gb-group', t('sch_legend_group')], ['gb-line', t('sch_legend_section')], ['gb-task', t('sch_legend_task')], ['gb-crit', t('sch_critical')]].concat(c.bid ? [] : [['gb-plan', t('sch_legend_plan')], ['gb-done', t('sch_legend_done')], ['gb-late', t('sch_legend_late')]]).forEach(function (x) {
      var s = c.el('span'); s.appendChild(c.el('i', x[0])); s.appendChild(document.createTextNode(' ' + x[1])); lg.appendChild(s);
    });
    bar.appendChild(lg);
    body.appendChild(bar);

    var gw = gantt.gw, NAMEW = gantt.nw || 150, SC = shownCols(), EXTRA = SC.reduce(function (s, x) { return s + x.w; }, 0), LABEL = NAMEW + EXTRA, a = sc.sd - ((S.dow(sc.sd) + 6) % 7), b = sc.fd;   // start on a Monday
    var n = b - a + 1, width = LABEL + n * gw;
    var wrap = c.el('div', 'gantt'), inner = c.el('div', 'gt-inner');
    wrap.style.setProperty('--nw', NAMEW + 'px');
    inner.style.width = width + 'px';

    var hm = c.el('div', 'gt-head');
    hm.style.width = width + 'px';
    var lab = c.el('div', 'gt-label gt-corner', t('sch_task'));
    hm.appendChild(lab);
    if (EXTRA) { var hc0 = c.el('div', 'gt-colhead gt-corner'); hc0.style.width = EXTRA + 'px'; hc0.style.flexBasis = EXTRA + 'px'; hm.appendChild(hc0); }
    var area = c.el('div', 'gt-months');
    area.style.width = (n * gw) + 'px';
    var curKey = null, seg = null, segDays = 0;
    function flush() { if (seg) { seg.style.width = segDays * gw + 'px'; seg.textContent = segDays * gw >= 34 ? c.monthLabel(curKey) : ''; area.appendChild(seg); } }
    for (var d = a; d <= b; d++) {
      var k = c.keyFn(S.fromDays(d));
      if (k !== curKey) { flush(); curKey = k; seg = c.el('div', 'gt-month'); segDays = 0; }
      segDays += 1;
    }
    flush();
    hm.appendChild(area);
    inner.appendChild(hm);
    var hd = c.el('div', 'gt-head gt-days');
    hd.style.width = width + 'px';
    hd.appendChild(c.el('div', 'gt-label gt-corner'));
    if (EXTRA) {
      var ch = c.el('div', 'gt-colhead gt-corner');
      ch.style.width = EXTRA + 'px'; ch.style.flexBasis = EXTRA + 'px';
      SC.forEach(function (x) { var sp = c.el('span', null, t(x.h)); sp.style.flex = '0 0 ' + x.w + 'px'; sp.style.width = x.w + 'px'; ch.appendChild(sp); });
      hd.appendChild(ch);
    }
    var dayrow = c.el('div', 'gt-dayrow');
    dayrow.style.width = (n * gw) + 'px';
    for (var d2 = a; d2 <= b; d2++) {
      var cell = c.el('div', 'gt-day' + (S.isOff(sc.off, d2) ? ' off' : ''));
      cell.style.width = gw + 'px';
      if (gw >= 16) cell.textContent = String(A.cal().parts(S.fromDays(d2)).d);
      else if (S.dow(d2) === 1 && gw >= 9) cell.textContent = String(A.cal().parts(S.fromDays(d2)).d);
      dayrow.appendChild(cell);
    }
    hd.appendChild(dayrow);
    inner.appendChild(hd);

    var rowsBox = c.el('div', 'gt-rows');
    rowsBox.style.width = width + 'px';
    // rest-day stripes and today line, drawn once behind the bars
    var stripes = c.el('div', 'gt-stripes');
    stripes.style.left = LABEL + 'px'; stripes.style.width = (n * gw) + 'px';
    for (var d3 = a; d3 <= b; d3++) if (S.isOff(sc.off, d3)) { var sx = c.el('i'); sx.style.left = (d3 - a) * gw + 'px'; sx.style.width = gw + 'px'; stripes.appendChild(sx); }
    var today = S.toDays(g.asOf);
    if (!c.bid && today >= a && today <= b) { var tl = c.el('b', 'gt-today'); tl.style.left = ((today - a) * gw + gw / 2) + 'px'; stripes.appendChild(tl); }
    rowsBox.appendChild(stripes);
    var rowEls = {};
    var succ = S.successors(sc), hid = hiddenRows(sc.rows);
    var addRow = function (r, ri) {
      if (ri >= 0 && hid[ri]) return;
      var row = c.el('div', 'gt-row lv' + r.level + ' d' + r.depth + (r.head ? ' head' : '') + (r.summary ? ' sumrow' : ''));
      rowEls[String(r.id)] = row;
      var lb = c.el('div', 'gt-label');
      lb.style.paddingLeft = (6 + r.depth * 8) + 'px';
      if (isContainer(r) && !r.summary) lb.appendChild(foldBtn(c, r));
      lb.appendChild(c.el('span', 'sid', r.summary ? '▣' : String(r.n)));
      if (r.no) lb.appendChild(c.el('span', 'bno', r.no));
      lb.appendChild(document.createTextNode(r.desc));
      lb.title = r.desc;
      row.appendChild(lb);
      if (EXTRA) {
        var gcs = c.el('div', 'gt-cols');
        gcs.style.width = EXTRA + 'px';
        SC.forEach(function (x) {
          var cell;
          if (r.summary) cell = c.el('div', 'gc cq', x.k === 'days' ? String(r.dur) : x.k === 'start' ? shortDate(c, r.start) : x.k === 'finish' ? shortDate(c, r.finish) : x.k === 'amount' ? money2(r.amount) : '');
          else if (x.k === 'qty') cell = c.el('div', 'gc cq', qtyText(r));
          else if (x.k === 'rate') cell = c.el('div', 'gc cq', isTask(r) ? money2(r.rate) : '');
          else if (x.k === 'amount') cell = c.el('div', 'gc cq', r.block ? (NOCOST ? '' : money2(r.amount)) : isTask(r) ? money2(r.amount) : '');
          else if (x.k === 'days') cell = durCell(c, r, 'gc cd');
          else if (x.k === 'start') cell = c.el('div', 'gc cs', r.sd != null ? shortDate(c, r.start) + (r.manual ? ' 📌' : '') : '');
          else if (x.k === 'finish') cell = c.el('div', 'gc cf', r.sd != null ? shortDate(c, r.finish) : '');
          else if (x.k === 'pred') cell = predCell(c, r, 'gc cp');
          else cell = c.el('div', 'gc csu', isTask(r) ? S.formatLinks(succ[String(r.id)] || [], sc) : '');
          cell.style.flex = '0 0 ' + x.w + 'px'; cell.style.width = x.w + 'px';
          gcs.appendChild(cell);
        });
        row.appendChild(gcs);
      }
      if (r.sd != null) {
        var bx = c.el('div', 'gt-bar ' + (r.level === 0 ? 'gb-group' : (r.level === 1 || r.head) ? 'gb-line' : 'gb-task'));
        bx.style.left = (LABEL + (r.sd - a) * gw) + 'px';
        bx.style.width = Math.max(gw - 2, (r.fd - r.sd + 1) * gw - 2) + 'px';
        bx.title = r.desc + '\n' + A.fmtDate(r.start) + ' → ' + A.fmtDate(r.finish) + ' · ' + days(r.dur);
        if (r.critical && isTask(r)) { if (gantt.critOnly) bx.classList.add('crit'); bx.title += '\n' + t('sch_critical'); }   // red only when "Show critical tasks" is ticked
        var gi = g.by[r.id];
        if (gi) {
          if (gi.planned > 0) { var pl = c.el('i', 'gb-plan'); pl.style.width = Math.min(100, Math.round(gi.planned * 100)) + '%'; bx.appendChild(pl); }
          if (gi.actual > 0) { var dn = c.el('i', 'gb-done'); dn.style.width = Math.min(100, Math.round(gi.actual * 100)) + '%'; bx.appendChild(dn); }
          if (gi.status === 'late') { bx.classList.add('late'); lb.classList.add('late'); }
          bx.title += '\n' + t('sch_planned') + ' ' + pct(gi.planned) + ' · ' + t('sch_actual') + ' ' + pct(gi.actual);
        }
        if (!c.bid && r.extra && r.pct >= 100) { var xd = c.el('i', 'gb-done'); xd.style.width = '100%'; bx.appendChild(xd); }
        if (isTask(r) && gw >= 9) {
          var btx = (gi && gi.actual > 0 ? pct(gi.actual) + ' · ' : '') + days(r.dur);
          if ((r.fd - r.sd + 1) * gw < btx.length * 6.6 + 14) bx.classList.add('outt');   // too short for its text: the text goes beside the bar
          bx.appendChild(c.el('span', null, btx));
        }
        else if (!isTask(r) && gi && gi.actual > 0 && (r.fd - r.sd + 1) * gw >= 60) bx.title += '';
        if (isTask(r)) dragEnd(c, bx, r, gw);
        row.appendChild(bx);
      }
      if (isTask(r)) { row.classList.add('click'); row.addEventListener('click', function () { quickEdit(c, r); }); }
      rowsBox.appendChild(row);
    };
    var pr1 = projectRow(c);
    if (pr1) addRow(pr1, -1);
    var gi0 = 0;
    S.withBlocks(sc, sc.rows).forEach(function (r) { if (r.block) { addRow(r, -1); return; } addRow(r, gi0); gi0 += 1; });
    inner.appendChild(rowsBox);
    pinch(wrap, function (dir) { var i = sizeIdx(); var j = Math.max(0, Math.min(sizes.length - 1, i + dir)); if (j !== i) { gantt.gw = sizes[j]; A.rerender(); } });
    if (gantt.links && gw >= 9) setTimeout(function () { if (rowsBox.isConnected) drawLinks(c, rowsBox, rowEls, a, gw, LABEL, width); }, 0);
    wrap.appendChild(inner);
    body.appendChild(wrap);
    body.appendChild(c.el('p', 'muted small', t('sch_gantt_note')));
  }

  /* which Gantt columns are visible: a drop-down list of check boxes */
  function columnsMenu(c) {
    var ov = c.el('div', 'overlay open sheetov'), m = c.el('div', 'modal menusheet');
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    m.appendChild(c.el('h2', null, c.t('sch_columns')));
    GCOLS.forEach(function (x) {
      if (NOCOST && x.money) return;
      var row = c.el('label', 'colopt'), cb = c.el('input'); cb.type = 'checkbox'; cb.checked = !!gantt.colset[x.k];
      cb.addEventListener('change', function () {
        gantt.colset[x.k] = cb.checked;
        try { localStorage.setItem('cbs.gantt.cols', JSON.stringify(gantt.colset)); } catch (e) {}
        c.A.rerender();
      });
      row.appendChild(cb); row.appendChild(c.el('span', null, c.t(x.h)));
      m.appendChild(row);
    });
    m.appendChild(c.el('p', 'muted small', c.t('sch_columns_note')));
    m.appendChild(c.btn(c.t('close'), 'primary block', close));
    ov.appendChild(m);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  /* ---------- entry points ---------- */
  /* a task that is not in the BoQ: mobilization, curing, handover ... It has dates and no money. */
  var XT = ['xt_mob', 'xt_store', 'xt_cure', 'xt_test', 'xt_clean', 'xt_hand', 'xt_other'];
  function extraOf(p, id) { return (p.sched.extra || []).filter(function (x) { return String(x.id) === String(id); })[0] || null; }
  function extraForm(c, x) {
    var t = c.t, A = c.A, p = c.p, task = x ? p.sched.tasks[String(x.id)] || {} : {};
    A.openForm({
      title: x ? t('xt_edit') : t('xt_add'),
      fields: [{ type: 'note', text: t('xt_note') }].concat(x ? [] : [{ key: 'kind', label: t('xt_kind'), type: 'select', value: XT[0], options: XT.map(function (k) { return { value: k, label: t(k) }; }) }], [
        { key: 'desc', label: t('xt_name'), type: 'text', value: x ? x.desc : '', max: 80, showFor: x ? undefined : { key: 'kind', values: ['xt_other'] } },
        { key: 'dur', label: t('sch_duration'), type: 'number', min: 0, step: '0.25', value: task.dur || '' },
        { key: 'at', label: t('xt_at'), type: 'select', value: x ? x.at : 'auto', options: (x ? [] : [{ value: 'auto', label: t('xt_auto') }]).concat([{ value: 'start', label: t('xt_start') }, { value: 'end', label: t('xt_end') }]) }], x ? [{ key: 'done', label: t('xt_done'), type: 'select', value: x.done ? '1' : '0', options: [{ value: '0', label: t('xt_no') }, { value: '1', label: t('xt_yes') }] }] : []),
      onSubmit: function (v) {
        var name = x || v.kind === 'xt_other' ? String(v.desc || '').trim() : t(v.kind);
        if (!name) return t('required');
        var at = v.at === 'auto' ? (v.kind === 'xt_mob' || v.kind === 'xt_store' ? 'start' : 'end') : v.at;
        if (!p.sched.extra) p.sched.extra = [];
        if (!x) { x = { id: L.newId(), desc: '', at: at, done: false }; p.sched.extra.push(x); }
        x.desc = name.slice(0, 80); x.at = at; if (v.done !== undefined) x.done = v.done === '1';
        var tk = newTask(p, String(x.id)); tk.dur = Math.min(9999, Math.max(0, Math.round((v.dur || 0) * 100) / 100));
        A.save(); A.rerender(); return null;
      },
      onDelete: x ? function () {
        if (!window.confirm(t('xt_del', { name: x.desc }))) return false;
        p.sched.extra = p.sched.extra.filter(function (y) { return y !== x; }); delete p.sched.tasks[String(x.id)];
        Object.keys(p.sched.tasks).forEach(function (k) { var tk = p.sched.tasks[k]; if (Array.isArray(tk.pred)) { tk.pred = tk.pred.filter(function (q) { return String(q.id) !== String(x.id); }); if (!tk.pred.length) delete tk.pred; } });
        A.save(); A.rerender(); return true;
      } : null
    });
  }
  window.CBSchedUI = {
    addTask: function (p, A) { if (!p.boq.length) { A.toast(A.t('sch_no_tasks')); return; } extraForm(ctx(p, A), null); },
    sections: ['schedule', 'manpower', 'equipment', 'cashflow', 'gantt'],
    render: function (sec, body, p, A) {
      NOCOST = !!(A.noCost && A.noCost(p));
      if (sec === 'schedule') secSchedule(body, p, A);
      else if (sec === 'manpower') usageSection(body, p, A, 'mp');
      else if (sec === 'equipment') usageSection(body, p, A, 'eq');
      else if (sec === 'cashflow') secCash(body, p, A);
      else if (sec === 'gantt') secGantt(body, p, A);
    },
    importNew: function (A) { pickImport({ A: A, t: A.t, p: { certs: [], boq: [] } }, true); }
  };
})();
