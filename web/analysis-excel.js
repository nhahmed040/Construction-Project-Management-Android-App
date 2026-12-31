/* Rate analysis in Excel: one sheet per work category (chapter) holding the unit rate break down and analysis block of every
   item, plus Materials, Rates and Missing Prices sheets. Prices are live formulas into those sheets, so a price typed
   on Materials (column D) or Rates recalculates every unit cost. Pure functions: no DOM access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'));
  else root.CBANX = factory(root.CBLogic);
})(this, function (L) {
  'use strict';

  var T = 'Times New Roman';
  var MONEY = '#,##0.00', QTY = '#,##0.00#';
  var HEAD = 'D9D9D9', SEC = 'F2F2F2', ORANGE = 'FCE4D6', BLUE = '0000FF';
  function st(o, base) { var r = {}; Object.keys(base || {}).forEach(function (k) { r[k] = base[k]; }); Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; }); return r; }
  function r6(x) { return Math.round(x * 1e6) / 1e6; }
  function qs(name) { return "'" + name.replace(/'/g, "''") + "'!"; }
  function safeName(s) { return String(s || '').replace(/[\[\]\*\?\/\\:]/g, ' ').replace(/\s+/g, ' ').trim(); }

  /* the sheet name of a BoQ section: its number and title, at most 31 characters, never twice */
  function sheetNames(groups) {
    var used = { 'BOQ': 1, 'Summary': 1, 'Cover': 1, 'Materials': 1, 'Rates': 1, 'Missing Prices': 1, 'Library Info': 1, 'Price Changes': 1, 'Stale Prices': 1 }, out = [];
    groups.forEach(function (g, i) {
      var base = safeName((g.no ? g.no + ' ' : '') + (g.desc || '')).slice(0, 31).trim() || 'Analysis ' + (i + 1), nm = base, k = 2;
      while (used[nm.toLowerCase()]) { var suf = ' ' + k++; nm = base.slice(0, 31 - suf.length) + suf; }
      used[nm.toLowerCase()] = 1; out.push(nm);
    });
    return out;
  }

  /* project: has design { boq, analyses }; lib: the price library. Returns { sheets, rates: { itemId: formula text }, count } */
  function build(project, lib, tpls, alone) {   // alone: a workbook without the BOQ sheet, so nothing may point to it
    var d = project.design, boq = d.boq, ans = (d.analyses || []).filter(function (a) { return boq.some(function (i) { return i.id === a.itemId; }); });
    lib = lib || { materials: [], labour: [], equipment: [], overhead: 0.1, profit: 0.1 };
    if (!ans.length) return { sheets: [], rates: {}, count: 0 };
    var byItem = {}; ans.forEach(function (a) { byItem[a.itemId] = a; });

    /* ---- library sheets: rows are fixed here so the blocks can point at them ---- */
    var matRow = {}, labRow = {}, eqRow = {};
    lib.materials.forEach(function (m, i) { matRow[m.id] = 5 + i; });
    lib.labour.forEach(function (m, i) { labRow[m.id] = 7 + i; });
    var eqHead = 7 + lib.labour.length + 3;
    lib.equipment.forEach(function (m, i) { eqRow[m.id] = eqHead + i; });
    var matById = {}, labById = {}, eqById = {};
    lib.materials.forEach(function (m) { matById[m.id] = m; }); lib.labour.forEach(function (m) { labById[m.id] = m; }); lib.equipment.forEach(function (m) { eqById[m.id] = m; });

    /* ---- sections: one sheet per work category. A numbered chapter ("1. EXCAVATION & EARTH WORK") under a group ("A. SUBSTRUCTURE")
       is one sheet, named like the MCH workbook ("A.1 Excavation & Earth Work"), so site clearing, bulk, pit and trench excavation
       sit together. A BoQ without chapters gets one sheet per group; items before the first group go to "Analysis" ---- */
    var secs = [], cur = null, grp = null, fam = null, famSec = {}, pend = '';
    function titleCase(t) { return t.toLowerCase().replace(/(^|[\s(\/&-])([a-z]+)/g, function (m, a, w) { return a + (a && /^(and|of|for|to|in|on|with)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)); }); }
    /* Electrical and Mechanical are each one sheet: every chapter after their heading belongs to them, shown with its own heading line */
    function family(desc) { var m = /^\s*\d+\s*[.\/)-]?\s*(electrical|mechanical)\b/i.exec(desc); return m ? titleCase(m[1]) : ''; }
    function famSection(name) { if (!famSec[name]) { famSec[name] = { g: { no: '', desc: name }, items: [] }; secs.push(famSec[name]); } return famSec[name]; }
    boq.forEach(function (it, idx) {
      var ds = String(it.desc || '');
      if (L.isGroupRow(it)) {
        if (fam && /^\s*[A-Z]\.\s+[A-Z][A-Z &,\/-]*$/.test(ds)) fam = null;
        if (fam) { pend = ds; cur = famSection(fam); return; }
        if (cur && !/^\s*[A-Z]\.\s+[A-Z][A-Z &,\/-]*$/.test(ds)) { pend = ds; return; }
        grp = it; cur = { g: it, items: [] }; secs.push(cur); return;
      }
      if (L.isLineRow(it)) {
        var f = family(ds);
        if (f) { fam = f; pend = ''; cur = famSection(f); return; }
        if (fam) { pend = ds; cur = famSection(fam); return; }
        var lm = /^\s*(\d+)\s*[.\/)-]?\s*(.*)$/.exec(ds), gl = grp && /^\s*([A-Za-z])\b/.exec(String(grp.no || grp.desc || ''));
        var label = (gl ? gl[1].toUpperCase() + '.' : '') + (lm ? lm[1] : (it.no || ''));   // "A.1": division letter, a dot, the section number (as the Summary)
        var title = (lm ? lm[2] : ds).trim();
        if (title && title === title.toUpperCase()) title = titleCase(title);
        cur = { g: { no: label, desc: title || ds }, items: [] }; secs.push(cur); return;
      }
      if (!L.isItemRow(it) || !byItem[it.id]) return;
      if (!cur) { cur = { g: { no: '', desc: 'Analysis' }, items: [] }; secs.push(cur); }
      cur.items.push({ it: it, row: 9 + idx, head: pend }); pend = '';
    });
    secs = secs.filter(function (s) { return s.items.length; });
    var names = sheetNames(secs.map(function (s) { return s.g; }));

    var rates = {}, sheets = [], usedIn = {}, seq = 0;
    var base = { font: T, sz: 11 };
    var bold = st({ b: true }, base), box = st({ border: 'thin' }, base), boxW = st({ wrap: true, v: 'top' }, box);
    var head = st({ b: true, fill: HEAD, h: 'center', wrap: true }, box);
    var inp = st({ color: BLUE, h: 'right' }, box), num = st({ fmt: MONEY, h: 'right' }, box), qty = st({ fmt: QTY, h: 'right' }, box);
    var inpQty = st({ fmt: QTY, color: BLUE, h: 'right' }, box), inpMoney = st({ fmt: MONEY, color: BLUE, h: 'right' }, box);
    var secFill = st({ b: true, fill: SEC }, box), total = st({ b: true, fmt: MONEY, h: 'right', fill: SEC }, box);

    secs.forEach(function (sec, si) {
      var rows = [], merges = [], heights = {};
      function put(r, c, v) { while (rows.length < r) rows.push(null); if (!rows[r - 1]) rows[r - 1] = []; rows[r - 1][c] = v; }
      var name = names[si];
      put(1, 0, { v: ((sec.g.no ? sec.g.no + ' - ' : '') + sec.g.desc).toUpperCase(), s: st({ b: true, sz: 14 }, base) });
      if (!alone) put(2, 0, { f: 'HYPERLINK("#\'BOQ\'!A1","<< Back to BOQ")', v: '<< Back to BOQ', s: st({ color: '0563C1' }, base) });
      var b = 4;
      sec.items.forEach(function (x) {
        if (x.head) { put(b, 0, { v: x.head, s: secFill }); for (var hc = 1; hc <= 15; hc++) put(b, hc, { s: secFill }); b += 2; }
        var it = x.it, an = byItem[it.id], c = L.analysisCalc(an), n = Math.max(6, an.mats.length, an.labs.length, an.eqps.length);
        seq += 1;
        var no = ('00' + seq).slice(-3);
        put(b + 1, 0, { v: 'Work item-' + no + '   (BOQ item ' + (it.no || '-') + ', BOQ row ' + x.row + ')', s: bold });
        put(b + 2, 0, { v: it.desc, s: boxW }); for (var k = 1; k <= 15; k++) put(b + 2, k, { s: boxW });
        merges.push('A' + (b + 2) + ':P' + (b + 2)); heights[b + 2] = Math.min(90, 16 * Math.max(1, Math.ceil(it.desc.length / 110)));
        var out = b + 3;
        for (var fc = 0; fc <= 15; fc++) { put(out, fc, { s: box }); put(b + 4, fc, { s: secFill }); }
        put(out, 0, { v: 'Unit of measure', s: secFill }); put(out, 1, { v: it.unit, s: box }); put(out, 2, { v: 'BOQ qty', s: secFill });
        put(out, 3, alone ? { v: it.qty, s: qty } : { f: 'BOQ!$D$' + x.row, v: it.qty, s: qty });
        put(out, 10, { v: 'Daily output (units/day)', s: secFill }); put(out, 13, { v: an.output || null, s: inpQty });
        put(b + 4, 0, { v: 'a) MATERIAL COST', s: secFill }); put(b + 4, 5, { v: 'b) LABOUR COST', s: secFill }); put(b + 4, 10, { v: 'c) EQUIPMENT COST', s: secFill });
        ['Description', 'Unit', 'Qty per unit', 'Unit price', 'Cost per unit', 'Trade', 'No', 'UF', 'Wage/day', 'Daily cost', 'Description', 'No', 'UF', 'Rental/day', 'Daily cost', 'Basis of quantity / note']
          .forEach(function (h, i) { put(b + 5, i, { v: h, s: head }); });
        var r0 = b + 6, r1 = b + 5 + n;
        for (var i = 0; i < n; i++) {
          var r = r0 + i, m = an.mats[i], lb = an.labs[i], eq = an.eqps[i];
          if (m) {
            var lm = m.ref && matById[m.ref], uf = lm ? L.unitFactor(m.unit, lm) : 1, link = lm && Math.abs(L.linePrice(lm, m.unit) - m.price) < 1e-9;
            put(r, 0, { v: m.desc, s: boxW }); put(r, 1, { v: m.unit, s: st({ h: 'center' }, box) }); put(r, 2, { v: m.qty, s: inpQty });
            put(r, 3, link ? { f: 'Materials!$G$' + matRow[lm.id] + (uf === 1 ? '' : uf > 1 ? '*' + uf : '/' + Math.round(1 / uf)), v: m.price, s: num } : { v: m.price || 0, s: inpMoney });
            put(r, 4, { f: 'C' + r + '*D' + r, v: r6(m.qty * m.price), s: num });
            if (m.note) put(r, 15, { v: m.note, s: boxW });
            if (lm && !(L.matUnitPrice(lm) > 0)) (usedIn[lm.id] = usedIn[lm.id] || []).push(it.no || no);
          } else for (var q1 = 0; q1 <= 4; q1++) put(r, q1, { s: box });
          if (lb) {
            var ll = lb.ref && labById[lb.ref], lk = ll && (ll.wage || 0) === lb.wage;
            put(r, 5, { v: lb.trade, s: boxW }); put(r, 6, { v: lb.no, s: inp }); put(r, 7, { v: lb.uf, s: inp });
            put(r, 8, lk ? { f: 'Rates!$B$' + labRow[ll.id], v: lb.wage, s: num } : { v: lb.wage || 0, s: inpMoney });
            put(r, 9, { f: 'G' + r + '*H' + r + '*I' + r, v: r6(lb.no * lb.uf * lb.wage), s: num });
          } else for (var q2 = 5; q2 <= 9; q2++) put(r, q2, { s: box });
          if (eq) {
            var le = eq.ref && eqById[eq.ref], ek = le && (le.rental || 0) === eq.rental;
            put(r, 10, { v: eq.name, s: boxW }); put(r, 11, { v: eq.no, s: inp }); put(r, 12, { v: eq.uf, s: inp });
            put(r, 13, ek ? { f: 'Rates!$B$' + eqRow[le.id], v: eq.rental, s: num } : { v: eq.rental || 0, s: inpMoney });
            put(r, 14, { f: 'L' + r + '*M' + r + '*N' + r, v: r6(eq.no * eq.uf * eq.rental), s: num });
          } else for (var q3 = 10; q3 <= 14; q3++) put(r, q3, { s: box });
          if (!m || !m.note) put(r, 15, { s: box });
        }
        var t = r1 + 1;
        put(t, 0, { v: 'Total material cost per unit (a)', s: secFill }); for (var z = 1; z <= 3; z++) put(t, z, { s: secFill });
        put(t, 4, { f: 'SUM(E' + r0 + ':E' + r1 + ')', v: r6(c.a), s: total });
        put(t, 5, { v: 'Labour daily cost', s: secFill }); for (var z2 = 6; z2 <= 8; z2++) put(t, z2, { s: secFill });
        put(t, 9, { f: 'SUM(J' + r0 + ':J' + r1 + ')', v: r6(c.labDaily), s: total });
        put(t, 10, { v: 'Equipment daily cost', s: secFill }); for (var z3 = 11; z3 <= 13; z3++) put(t, z3, { s: secFill });
        put(t, 14, { f: 'SUM(O' + r0 + ':O' + r1 + ')', v: r6(c.eqpDaily), s: total });
        put(t, 15, { s: secFill });
        var pc = t + 2;
        put(pc, 0, { v: 'Price check', s: bold });
        put(pc, 1, { f: 'IF(N($N$' + out + ')<=0,"INCOMPLETE - no daily output",IF(SUMPRODUCT((C' + r0 + ':C' + r1 + '>0)*(D' + r0 + ':D' + r1 + '=0))+SUMPRODUCT((G' + r0 + ':G' + r1 + '>0)*(I' + r0 + ':I' + r1 + '=0))+SUMPRODUCT((L' + r0 + ':L' + r1 + '>0)*(N' + r0 + ':N' + r1 + '=0))>0,"INCOMPLETE - missing price","OK"))', v: !(an.output > 0) ? 'INCOMPLETE - no daily output' : c.missing ? 'INCOMPLETE - missing price' : 'OK', s: bold });
        var o = '$N$' + out;
        for (var pr = 0; pr < 6; pr++) { for (var pq = 5; pq <= 9; pq++) put(pc + pr, pq, { s: box }); merges.push('F' + (pc + pr) + ':' + (pr === 4 ? 'H' : 'I') + (pc + pr)); }
        put(pc, 5, { v: 'Material cost per unit (a)', s: box }); put(pc, 9, { f: 'E' + t, v: r6(c.a), s: num });
        put(pc + 1, 5, { v: 'Labour cost per unit (b) = daily cost / output', s: box }); put(pc + 1, 9, { f: 'IF(' + o + '>0,J' + t + '/' + o + ',0)', v: r6(c.b), s: num });
        put(pc + 2, 5, { v: 'Equipment cost per unit (c) = daily cost / output', s: box }); put(pc + 2, 9, { f: 'IF(' + o + '>0,O' + t + '/' + o + ',0)', v: r6(c.c), s: num });
        put(pc + 3, 5, { v: 'Direct cost per unit (a+b+c)', s: st({ b: true }, box) }); put(pc + 3, 9, { f: 'SUM(J' + pc + ':J' + (pc + 2) + ')', v: r6(c.direct), s: st({ b: true }, num) });
        var anMk = (an.overhead || 0) + (an.profit || 0), libMk = (lib.overhead || 0) + (lib.profit || 0), useLib = Math.abs(anMk - libMk) < 1e-9;
        put(pc + 4, 5, { v: 'Overhead ' + Math.round((an.overhead || 0) * 10000) / 100 + '% + profit ' + Math.round((an.profit || 0) * 10000) / 100 + '%', s: box });
        put(pc + 4, 8, useLib ? { f: 'Rates!$C$3', v: anMk, s: st({ fmt: '0.0%', h: 'right' }, box) } : { v: anMk, s: st({ fmt: '0.0%', color: BLUE, h: 'right' }, box) });
        put(pc + 4, 9, { f: 'I' + (pc + 4) + '*J' + (pc + 3), v: r6(c.ov), s: num });
        put(pc + 5, 5, { v: 'TOTAL UNIT COST (ETB per ' + it.unit + ')', s: secFill });
        for (var z4 = 6; z4 <= 8; z4++) put(pc + 5, z4, { s: secFill });
        put(pc + 5, 9, { f: 'J' + (pc + 3) + '+J' + (pc + 4), v: r6(c.total), s: total });
        put(pc + 7, 0, { v: 'Notes:', s: bold });
        if (an.note) { var nl = String(an.note).split('\n'); put(pc + 8, 0, { v: nl[0], s: base }); if (nl.length > 1) put(pc + 9, 0, { v: nl.slice(1).join(' '), s: base }); }
        if (an.applied != null && Math.abs(an.applied - it.rate) < 0.005) rates[it.id] = 'ROUND(' + qs(name) + 'J' + (pc + 5) + ',2)';
        b = pc + 11;
      });
      sheets.push({ name: name, cols: [38, 8, 11, 12, 13, 24, 6, 6, 12, 14, 26, 6, 6, 12, 14, 40], rows: rows.map(function (x) { return x || []; }), merges: merges, heights: heights, landscape: true });
    });

    /* ---- Materials ---- */
    var mr = [[{ v: 'MATERIALS - prices from your price list, converted to the unit used in the analysis' + (lib.zone ? ' (' + lib.zone + ')' : ''), s: st({ b: true, sz: 13 }, base) }],
      [{ v: 'Unit price = list price / (1 + VAT incl. %) x (1 + transport %) / conversion (the analysis uses prices without VAT; VAT incl. % = the VAT inside the list price, 0 when it has none). Blue = input. Orange = price missing (blank) or substitute item. Enter any missing price in column D and every rate recalculates.', s: base }], [],
      ['Code', 'Description', 'Price unit', 'List price', 'Analysis unit', 'Conversion', 'Unit price', 'Status', 'Note', 'Transport %', 'Group', 'Price date', 'VAT incl. %', 'Local name / brand', 'Brand', 'Price place', 'Transport group'].map(function (h) { return { v: h, s: head }; })];
    lib.materials.forEach(function (m, i) {
      var r = 5 + i, miss = !(m.price > 0), flag = miss || m.sub, rowS = flag ? { fill: ORANGE } : {};
      mr.push([{ v: m.code, s: st(rowS, box) }, { v: m.desc, s: st(rowS, boxW) }, { v: m.pUnit, s: st(rowS, box) },
        { v: m.price > 0 ? m.price : null, s: st(st(rowS, inpMoney)) }, { v: m.aUnit || m.pUnit, s: st(rowS, box) }, { v: m.conv || 1, s: st(st(rowS, inpQty)) },
        { f: 'IF(D' + r + '="",0,D' + r + '/(1+N(M' + r + ')/100)*(1+N(J' + r + ')/100)/F' + r + (m.haul > 0 ? '+' + r6(m.haul) : '') + ')', v: r6(L.matUnitPrice(m)), s: st(rowS, num) },
        { v: miss ? 'MISSING' : m.sub ? 'SUBSTITUTE' : 'LIST', s: st(rowS, box) }, { v: m.note, s: st(rowS, boxW) },
        { v: m.transport > 0 ? m.transport : null, s: st(st(rowS, inpQty)) }, { v: m.group, s: st(rowS, box) }, { v: m.date, s: st(rowS, box) }, { v: m.vat > 0 ? m.vat : null, s: st(st(rowS, inpQty)) }, { v: m.local || '', s: st(rowS, box) }, { v: m.brand || '', s: st(rowS, box) }, { v: m.place || '', s: st(rowS, box) }, { v: m.tg || '', s: st(rowS, box) }]);
    });
    sheets.push({ name: 'Materials', printTitles: [3, 3], cols: [11, 62, 12, 12, 12, 11, 12, 13, 60, 12, 24, 12, 12, 28, 18, 16, 14], rows: mr });

    /* ---- Rates ---- */
    var rr = [[{ v: 'RATES - labour (from your price list) and equipment', s: st({ b: true, sz: 13 }, base) }], [],
      [{ v: 'Overhead + profit (% of direct cost): overhead ' + Math.round((lib.overhead || 0) * 10000) / 100 + '% + profit ' + Math.round((lib.profit || 0) * 10000) / 100 + '%', s: bold }, { s: base }, { v: (lib.overhead || 0) + (lib.profit || 0), s: st({ fmt: '0.0%', color: BLUE, h: 'right' }, box) }], [],
      [{ v: 'LABOUR - daily cost (ETB/day)', s: bold }], [{ v: 'Trade', s: head }, { v: 'Daily cost', s: head }]];
    lib.labour.forEach(function (m) { rr.push([{ v: m.trade, s: box }, { v: m.wage > 0 ? m.wage : null, s: inpMoney }]); });
    rr.push([], [{ v: 'EQUIPMENT - daily rental (ETB/day, excluding operator)', s: bold }]);
    rr.push(['Equipment', 'Daily rental', 'Status', 'Note'].map(function (h) { return { v: h, s: head }; }));
    lib.equipment.forEach(function (m) { rr.push([{ v: m.name, s: box }, { v: m.rental > 0 ? m.rental : null, s: inpMoney }, { v: m.rental > 0 ? (/placeholder/i.test(m.note || '') ? 'PLACEHOLDER' : 'LIST') : 'MISSING', s: box }, { v: m.note, s: boxW }]); });
    sheets.push({ name: 'Rates', cols: [46, 14, 16, 70], rows: rr });


    /* ---- Missing Prices ---- */
    var mp = [[{ v: 'MISSING AND SUBSTITUTED PRICES - enter prices on Materials (column D)', s: st({ b: true, sz: 13 }, base) }], [],
      ['Code', 'Material', 'Status', 'Note', 'Used in work items', 'Price entered?'].map(function (h) { return { v: h, s: head }; })];
    lib.materials.forEach(function (m) {
      var miss = !(m.price > 0); if (!miss && !m.sub) return;
      var r = matRow[m.id];
      mp.push([{ v: m.code, s: box }, { v: m.desc, s: boxW }, { v: miss ? 'MISSING' : 'SUBSTITUTE', s: box }, { f: 'IF(Materials!I' + r + '="","",Materials!I' + r + ')', v: m.note || '', s: boxW },
        { v: (usedIn[m.id] || []).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', '), s: box },
        miss ? { f: 'IF(Materials!D' + r + '<>"","YES","NO - still blank")', v: 'NO - still blank', s: box } : { v: 'Substitute price in use', s: box }]);
    });
    sheets.push({ name: 'Missing Prices', printTitles: [3, 3], cols: [11, 62, 13, 90, 40, 22], rows: mp });

    /* ---- reports, added after the existing sheets and only when there is something to report ---- */
    var rtoday = L.todayStr(), t2 = function (x) { return { v: x, s: box }; }, t2w = function (x) { return { v: x, s: boxW }; };
    var rtitle = function (x) { return [{ v: x, s: st({ b: true, sz: 13 }, base) }]; };
    var rhd = function (list) { return list.map(function (h) { return { v: h, s: head }; }); };
    function rmoney(x) { return { v: r6(x), s: num }; }
    /* the library item each analysis is linked to, with its revision and its changes of total */
    var tById = {}; (tpls || []).forEach(function (x) { tById[String(x.id)] = x; });
    var rli = [];
    boq.forEach(function (it) {
      var an = byItem[it.id]; if (!an || !(an.apu || (an.hist && an.hist.length))) return;
      var tp = an.apu ? tById[String(an.apu)] : null, c = L.analysisCalc(an), hs = (an.hist || []);
      rli.push([t2(it.no), t2w(it.desc), t2(it.unit), t2(tp && tp.code || ''), t2w(tp ? tp.name : an.apu ? (/^b/.test(an.apu) ? 'Built-in analysis' : 'Not in the library now') : ''),
        t2(an.apu ? an.apuRev || 1 : ''), t2(tp ? tp.rev || 1 : ''), rmoney(c.total), t2(hs.length ? hs[hs.length - 1].d : ''),
        t2w(hs.map(function (h) { return (h.d || 'before') + ': ' + h.total.toFixed(2) + (h.why && h.why !== 'before' ? ' (' + h.why + ')' : ''); }).join('\n'))]);
    });
    if (rli.length) sheets.push({ name: 'Library Info', printTitles: [3, 3], cols: [9, 56, 8, 11, 44, 10, 10, 14, 13, 50],
      rows: [rtitle('LIBRARY LINKS AND RATE HISTORY'), [], rhd(['Item', 'Description', 'Unit', 'Code', 'Library analysis', 'Linked rev', 'Latest rev', 'Unit cost now', 'Last change', 'Change history (date: unit cost)'])].concat(rli) });
    /* every price that has changed: old value to new value, with the date it was set */
    var rpc = [];
    [['Material', 'materials', 'desc', 'price'], ['Labour', 'labour', 'trade', 'wage'], ['Equipment', 'equipment', 'name', 'rental']].forEach(function (k) {
      lib[k[1]].forEach(function (m) {
        if (!m.hist || !m.hist.length) return;
        var newer = { d: m.date || '', v: k[1] === 'materials' ? m.price : m[k[3]] };
        m.hist.forEach(function (h) {
          var pct = h[1] > 0 ? Math.round((newer.v - h[1]) / h[1] * 10000) / 100 : null;
          rpc.push([t2(k[0]), t2w(m[k[2]]), t2(h[0] || ''), { v: r6(h[1]), s: num }, t2(newer.d), { v: r6(newer.v), s: num }, pct == null ? t2('') : { v: pct, s: num }]);
          newer = { d: h[0], v: h[1] };
        });
      });
    });
    if (rpc.length) sheets.push({ name: 'Price Changes', printTitles: [3, 3], cols: [12, 56, 13, 14, 13, 14, 12],
      rows: [rtitle('PRICE CHANGES (most recent first for each price)'), [], rhd(['Kind', 'Price', 'Old date', 'Old price', 'New date', 'New price', 'Change %'])].concat(rpc) });
    /* analysis lines whose price in the library is older than the limit */
    var rsp = L.stalePrices(lib, rtoday), rstale = {};
    rsp.stale.forEach(function (x) { rstale[x.kind + ':' + x.entry.id] = x; });
    var rsl = [];
    boq.forEach(function (it) {
      var an = byItem[it.id]; if (!an) return;
      [['materials', an.mats, 'desc'], ['labour', an.labs, 'trade'], ['equipment', an.eqps, 'name']].forEach(function (g) {
        g[1].forEach(function (m) {
          var x = m.ref ? rstale['' + g[0] + ':' + m.ref] : null; if (!x) return;
          rsl.push([t2(it.no), t2w(it.desc), t2(g[0]), t2w(m[g[2]]), t2(x.entry.date || ''), { v: x.months, s: num }]);
        });
      });
    });
    if (rsl.length) sheets.push({ name: 'Stale Prices', printTitles: [3, 3], cols: [9, 56, 12, 48, 13, 12],
      rows: [rtitle('PRICES OLDER THAN ' + lib.staleMonths + ' MONTHS (as of ' + rtoday + ')'), [], rhd(['Item', 'Description', 'Kind', 'Line', 'Price date', 'Months old'])].concat(rsl) });
    return { sheets: sheets, rates: rates, count: ans.length };
  }

  return { build: build, sheetNames: sheetNames };
});
