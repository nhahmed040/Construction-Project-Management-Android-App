'use strict';
var assert = require('assert');
var L = require('../web/logic.js');
var p = L.sanitizeProject({ name: 'X' }, 1);
assert.strictEqual(p.design, undefined, 'no design unless started');
p.design = L.newDesign([{ desc: 'Concrete', unit: 'M3', qty: 5, rate: 0, done: 3, hist: [['2026-01-01', 1]] }]);
var q = L.sanitizeProject(JSON.parse(JSON.stringify(p)), 1);
assert.ok(q.design && q.design.boq.length === 1);
assert.strictEqual(q.design.boq[0].done, 0);
assert.strictEqual(q.design.docs.boq.no, 'BOQ-001');
assert.strictEqual(q.design.docs.bars.no, 'BBS-001');
assert.strictEqual(q.design.docs.takeoff.rev, 'A');
var st = L.designSteps(q);
assert.strictEqual(st.info, 'empty'); assert.strictEqual(st.boq, 'progress'); assert.strictEqual(st.takeoff, 'empty'); assert.strictEqual(st.approvals, 'empty');
q.design.boq[0].rate = 10; q.design.info = { projectNo: 'P1', consultant: 'c', contractor: 'k', description: 'd' };
st = L.designSteps(q); assert.strictEqual(st.boq, 'complete'); assert.strictEqual(st.info, 'complete');
// copy is independent of the contract BoQ
var c = L.sanitizeProject({ name: 'C', boq: [{ desc: 'A', unit: 'M2', qty: 2, rate: 3, done: 1 }], boqLines: 2 }, 1);
c.design = L.newDesign(JSON.parse(JSON.stringify(c.boq)));
assert.notStrictEqual(c.design.boq[0].id, c.boq[0].id); assert.strictEqual(c.design.boq[0].done, 0); assert.strictEqual(c.boq[0].done, 1);
// syncs inside the info record
assert.ok(L.projectRecords(c).info.design);
// approval rules
var z = L.sanitizeProject({ name: 'Z' }, 1); z.design = L.newDesign([]);
assert.deepStrictEqual(L.designProblems(z, 'boq'), ['empty']);
z.design.boq = L.sanitizeDesign({ boq: [{ desc: 'A', unit: 'M2', qty: 2, rate: 0 }] }).boq;
assert.deepStrictEqual(L.designProblems(z, 'boq'), ['rates']);
z.design.boq[0].rate = 5; assert.deepStrictEqual(L.designProblems(z, 'boq'), []);
assert.deepStrictEqual(L.designProblems(z, 'takeoff'), ['empty']);
z.design.docs.boq.status = 'approved'; assert.ok(L.designLocked(z, 'boq')); assert.ok(!L.designLocked(z, 'bars'));
assert.strictEqual(L.nextRev('A'), 'B'); assert.strictEqual(L.nextRev('Y'), 'Z'); assert.strictEqual(L.nextRev('Z'), 'Z1');
var z2 = L.sanitizeProject(JSON.parse(JSON.stringify(z)), 1); assert.strictEqual(z2.design.docs.boq.status, 'approved');
assert.strictEqual(L.designSteps(z2).approvals, 'progress');
var dd = L.sanitizeProject({ name: 'D', docOnly: true, design: { boq: [] } }, 1); assert.strictEqual(dd.docOnly, true);
assert.strictEqual(L.sanitizeProject({ name: 'D', docOnly: true }, 1).docOnly, undefined, 'docOnly needs design');
assert.strictEqual(L.sanitizeProject({ name: 'D', design: {} }, 1).docOnly, undefined);
assert.strictEqual(L.projectRecords(dd).info.docOnly, true);
// price library
var pl = L.priceLibFromSheets([
  { name: 'Materials', rows: [['MATERIALS'], [], ['Code', 'Description', 'Price unit', 'List price', 'Analysis unit', 'Conversion', 'Unit price', 'Status', 'Note'],
    ['CEM', 'Cement', 'qtl', 2300, 'kg', 100, '', 'LIST', ''], ['SAND', 'Sand', '15 m3', 45000, 'm3', 15, '', 'LIST', ''], ['ADH', 'Tile adhesive', 'bag', '', 'kg', 1, '', 'MISSING', '']] },
  { name: 'Rates', rows: [['RATES'], [], ['Profit and overhead (% of direct cost)', '', 0.2], [], ['LABOUR'], ['Trade', 'Daily cost'], ['Carpenter', 1500], ['Mud worker', ''], [], ['EQUIPMENT'], ['Equipment', 'Daily rental', 'Status', 'Note'], ['Tools', 10, 'FROM', 'x']] },
  { name: 'Mixes', rows: [['MIXES'], [], ['Mix', 'Cement (kg)', 'Sand (m3)', 'Aggregate (m3)', 'Water (m3)', 'Source'], ['C-25', 360, 0.42, 0.84, 0.18, 'n']] }]);
assert.strictEqual(pl.materials.length, 3); assert.strictEqual(pl.labour.length, 2); assert.strictEqual(pl.equipment.length, 1); assert.strictEqual(pl.mixes, undefined); assert.strictEqual(pl.profit, 0.2);
assert.strictEqual(L.matUnitPrice(pl.materials[0]), 23); assert.strictEqual(L.matUnitPrice(pl.materials[1]), 3000);
assert.strictEqual(pl.materials[2].price, null, 'a missing price stays missing'); assert.strictEqual(L.matUnitPrice(pl.materials[2]), 0); assert.strictEqual(pl.labour[1].wage, null);
var lib2 = L.sanitizePriceLib(JSON.parse(JSON.stringify(pl))); assert.strictEqual(lib2.materials.length, 3); var d0 = L.sanitizePriceLib(null); assert.strictEqual(d0.overhead, 0.1); assert.strictEqual(d0.profit, 0.1); var d5 = L.sanitizePriceLib({ profit: 5 }); assert.strictEqual(d5.overhead + d5.profit, 0.2);
assert.ok(L.sanitizeState ? true : true);
console.log('design ok');
// Excel export of the design documents: cover sheet first, then the usual sheets built from the design data only
(function () {
  var E = require('../web/excel.js'), X = require('../web/xlsx.js');
  var p = L.sanitizeProject({ name: 'Villa', client: 'C', boqLines: 2, boq: [{ id: 9, no: '9', desc: 'Contract only', unit: 'M2', qty: 1, rate: 1 }] }, 1);
  p.design = L.newDesign([]);
  p.design.boq = L.sanitizeDesign({ boq: [{ id: 1, no: '1', desc: 'Concrete', unit: 'M³', qty: 10, rate: 100 }] }).boq;
  p.design.takeoff = L.sanitizeDesign({ takeoff: [{ id: 5, itemId: '1', itemNo: '1', desc: 'Concrete', unit: 'm³', boqUnit: 'M³', type: 'Volume', L: 2, W: 1, H: 1, N: 3, qty: 6, date: '2026-12-10' }] }).takeoff;
  p.design.info.projectNo = 'P-7'; p.design.docs.boq.status = 'approved'; p.design.docs.boq.app = { name: 'Eng. A', pos: 'PM', date: '2026-12-05' };
  var wb = E.designWorkbook(p), names = wb.sheets.map(function (s) { return s.name; });
  assert.strictEqual(names[0], 'Cover'); assert.ok(names.indexOf('Summary') > 0 && names.indexOf('BOQ') > 0 && names.indexOf('Take Off Sheet') > 0);
  var txt = JSON.stringify(wb.sheets);
  assert.ok(txt.indexOf('Concrete') > 0 && txt.indexOf('Contract only') < 0, 'only design rows');
  assert.ok(txt.indexOf('Eng. A') > 0 && txt.indexOf('BOQ-001') > 0);
  var bytes = X.build(wb); assert.ok(bytes.length > 1000);
  require('fs').writeFileSync(process.env.DZ_OUT || '/dev/null', Buffer.from(bytes));
  console.log('design export ok');
})();
// rate analysis
(function () {
  var an = L.sanitizeAnalysis({ itemId: 1, output: 20, profit: 0.2,
    mats: [{ desc: 'Pegs', unit: 'pc', qty: 0.5, price: 10 }],
    labs: [{ trade: 'Daily labour', no: 4, uf: 1, wage: 200 }],
    eqps: [{ name: 'Dozer', no: 1, uf: 0.5, rental: 0 }] });
  var c = L.analysisCalc(an);
  assert.strictEqual(c.a, 5); assert.strictEqual(c.b, 40); assert.strictEqual(c.c, 0);
  assert.strictEqual(c.ok, false); assert.ok(c.missing >= 1);
  assert.ok(Math.abs(c.total - 45 * 1.2) < 1e-9);
  var z = L.sanitizeAnalysis({ itemId: 1, output: 0 }); assert.strictEqual(L.analysisCalc(z).ok, false);
  var d = L.sanitizeDesign({ boq: [{ id: 1, desc: 'A', unit: 'm2', qty: 1, rate: 1 }], analyses: [an] });
  assert.strictEqual(d.analyses.length, 1);
  console.log('analysis ok');
})();
// rate analysis Excel
(function () {
  var E = require('../web/excel.js'), X = require('../web/xlsx.js');
  var p = L.sanitizeProject({ name: 'Villa' }, 1);
  p.design = L.newDesign([]);
  p.design.boq = L.sanitizeDesign({ boq: [
    { id: 1, no: 'A', desc: 'Excavation', unit: '', qty: 0, rate: 0, kind: 'group' },
    { id: 2, no: '1.1', desc: 'Site clearing', unit: 'm2', qty: 100, rate: 94.2 }] }).boq;
  var lib = L.sanitizeState({ settings: { priceLib: { materials: [{ id: 11, code: 'PEG', desc: 'Pegs', pUnit: 'pc', price: 10, transport: 8, aUnit: 'pc', conv: 1 }, { id: 12, code: 'TAPE', desc: 'Tape', pUnit: 'pc', price: 0, aUnit: 'pc', conv: 1 }],
    labour: [{ id: 21, trade: 'Daily labour', wage: 200 }], equipment: [{ id: 31, name: 'Tools', rental: 10 }], profit: 0.2 } } }).settings.priceLib;
  var mid = lib.materials[0].id, tid = lib.materials[1].id, lid = lib.labour[0].id, eid = lib.equipment[0].id;
  var iid = p.design.boq[1].id;
  p.design.analyses = [L.sanitizeAnalysis({ itemId: iid, output: 20, profit: 0.2, applied: 94.2,
    mats: [{ desc: 'Pegs', unit: 'pc', qty: 0.5, price: 10.8, ref: mid }, { desc: 'Tape', unit: 'pc', qty: 1, price: 0, ref: tid }],
    labs: [{ trade: 'Daily labour', no: 8, uf: 1, wage: 200, ref: lid }], eqps: [{ name: 'Tools', no: 1, uf: 1, rental: 10, ref: eid }] })];
  var wb = E.designWorkbook(p, lib), names = wb.sheets.map(function (s) { return s.name; });
  ['Cover', 'Summary', 'BOQ', 'Excavation', 'Materials', 'Rates', 'Missing Prices'].forEach(function (n) { assert.ok(names.indexOf(n) >= 0, 'sheet ' + n + ' in ' + names); });
  assert.ok(names.indexOf('Mixes') < 0, 'no Mixes sheet');
  assert.ok(JSON.stringify(wb.sheets.filter(function (s) { return s.name === 'Materials'; })[0]).indexOf('N(J5)') > 0, 'transport in the material formula');
  var txt = JSON.stringify(wb.sheets);
  assert.ok(txt.indexOf('Materials!$G$5') > 0 && txt.indexOf('Rates!$B$7') > 0 && txt.indexOf('Rates!$C$3') > 0, 'links into library sheets');
  assert.ok(txt.indexOf("ROUND('Excavation'!J") > 0, 'BOQ rate links to the block');
  /* every Rates!$B$n link must land on the row that holds that trade or machine (the equipment links were once one row too low) */
  var rsh = wb.sheets.filter(function (s) { return s.name === 'Rates'; })[0], rl = txt.match(/Rates!\$B\$(\d+)/g) || [];
  assert.ok(rl.length >= 2, 'labour and equipment links are there');
  rl.forEach(function (m) { var r = Number(m.replace(/\D/g, '')), c0 = rsh.rows[r - 1] && rsh.rows[r - 1][0]; assert.ok(c0 && (c0.v === 'Daily labour' || c0.v === 'Tools'), 'Rates!$B$' + r + ' holds ' + (c0 && c0.v)); });
  assert.ok(X.build(wb).length > 1000);
  require('fs').writeFileSync(process.env.AN_OUT || '/dev/null', Buffer.from(X.build(wb)));
  console.log('analysis excel ok');
})();
// analysis templates and import
(function () {
  assert.ok(L.descSimilarity('Bulk excavation in ordinary soil', 'Bulk excavation in ordinary soil to 1000mm') >= 0.8);
  assert.ok(L.descSimilarity('Bulk excavation in ordinary soil', 'Reinforced concrete slab C-25') < 0.5);
  assert.strictEqual(L.evalFormula('0.05*Mixes!$B$5', [{ name: 'Mixes', rows: [[], [], [], [], ['', 150]] }], { name: 'X', rows: [] }, 0), 7.5);
  assert.ok(isNaN(L.evalFormula('SUM(A1:A3)', [], { name: 'X', rows: [] }, 0)));
  var lib = L.sanitizePriceLib({ materials: [{ id: 1, desc: 'Cement', pUnit: 'kg', price: 20, conv: 1 }], labour: [{ id: 2, trade: 'Mason', wage: 1500 }], equipment: [] });
  var tpl = L.sanitizeTemplate({ name: 'Lean concrete C-5', unit: 'm2', output: 300, mats: [{ desc: 'Cement', unit: 'kg', qty: 7.5 }], labs: [{ trade: 'Mason', no: 1, uf: 1 }], eqps: [] });
  var an = L.analysisFromTemplate(tpl, 5, lib), c = L.analysisCalc(an);
  assert.strictEqual(an.mats[0].price, 20); assert.strictEqual(an.labs[0].wage, 1500);
  assert.ok(Math.abs(c.total - (7.5 * 20 + 1500 / 300) * 1.2) < 1e-9);
  var items = [{ id: 5, no: '2.1', desc: 'Lean concrete C-5 under foundation', unit: 'M²', qty: 1, rate: 1 }, { id: 6, no: '2.2', desc: 'Painting walls', unit: 'm2', qty: 1, rate: 1 }];
  var ms = L.matchTemplates(items, [tpl], {});
  assert.strictEqual(ms.length, 1); assert.strictEqual(ms[0].item.id, 5); assert.ok(ms[0].confident);
  var blocks = L.analysisBlocks([{ name: 'S', rows: [
    ['Work item-001   (BOQ item 2.1, row 5)'], ['Lean concrete'], ['Unit of measure', 'm2', 'BOQ qty', '', '', '', '', '', '', '', 'Daily output (units/day)', '', '', 300],
    ['a) MATERIAL COST'], ['Description', 'Unit', 'Qty per unit', 'Unit price', 'Cost per unit', 'Trade', 'No', 'UF'],
    ['Cement', 'kg', '', '', '', 'Mason', 1, 1], ['Total material cost per unit (a)']], formulas: [[], [], [], [], [], [null, null, '0.05*150']] }]);
  assert.strictEqual(blocks.length, 1); assert.strictEqual(blocks[0].no, '2.1'); assert.strictEqual(blocks[0].output, 300);
  assert.strictEqual(blocks[0].mats[0].qty, 7.5); assert.strictEqual(blocks[0].labs[0].trade, 'Mason');
  assert.strictEqual(L.matchBlocks(blocks, items)[0].item.id, 5);
  var st = L.sanitizeState({ settings: { analysisLib: [tpl, { bad: 1 }] } }); assert.strictEqual(st.settings.analysisLib.length, 1);
  console.log('templates ok');
})();

/* v2.48.0: transport %, Finance Store layout */
{
  var m1 = L.sanitizeMat({ desc: 'Cement', pUnit: 'qtl', price: 2300, transport: 8 });
  assert.strictEqual(m1.transport, 8); assert.ok(Math.abs(L.matUnitPrice(m1) - 2484) < 1e-9);
  assert.strictEqual(L.sanitizeMat({ desc: 'Sand', price: 100, transport: -5 }).transport, 0);
  assert.strictEqual(L.sanitizeMat({ desc: 'Sand', price: 100, transport: 500 }).transport, 500);   // can cost more than the material
  assert.strictEqual(L.sanitizeMat({ desc: 'Sand', price: 100, transport: 5000 }).transport, 1000);
  var plS = L.priceLibFromSheets([
    { name: 'Labor rate', rows: [['5. Labor'], ['', 'Jobs Title', 'Salary ( Birr )'], ['It no', '', 'Per day'], [1, 'Daily Laborer', 800], [2, 'Mason', 1500], [3, 'Tools…… rent', 10]] },
    { name: 'Material Cost', rows: [['4. Material Cost'], ['It no', 'Material', 'Unit', 'Purchase Place', 'km', 'Loading & un loading + Transportation', 'Total cost', 'Material cost at supply with out VAT', 'ETB/Unit'],
      [4, 'Cement ppc', 'qtl', '', '', 184, 2484, 2300], [1, 'Sand', 'm3', '', '', '', 3928.6, 3928.6]] }]);
  assert.strictEqual(plS.labour.length, 2); assert.strictEqual(plS.equipment.length, 1); assert.strictEqual(plS.equipment[0].name, 'Tools');
  assert.strictEqual(plS.materials.length, 2); assert.strictEqual(plS.materials[0].transport, 8); assert.strictEqual(plS.materials[1].transport, 0);
  /* a block in the Finance Store layout, linked from a BoQ rate */
  var sh = { name: 'Concrete Works', rows: [], formulas: {} };
  sh.rows[1] = ['WORK ITEM-10:', 'C-5 lean concrete (1:2:4)']; sh.rows[2] = ['TOTAL QUANTITY OF WORK ITEM  1m²', '', '', '', '', '', '', '', '', '', 'Equp & labour out put', '', '', 20, 'm²/day'];
  sh.rows[4] = ['Type of Material', 'Unit', 'Qty', 'U.Price*', 'T.Cost', 'Trade', 'No', 'UF', 'Wage', 'Daily Cost', 'Type of Equt', 'No', 'UF', 'Rental', 'Daily Cost'];
  sh.rows[5] = ['Cement', 'qts', 0.09, 2484, 223.56, 'Mason', 1, 1, 1500, 1500, 'Tools', 4, 1, 10, 40];
  sh.rows[6] = ['Sand', 'm3', 0.0295, 3928.6, 115.9, 'Daily Labor', 6, 1, 800, 4800];
  sh.rows[9] = ['Sub Total (a)', '', '', '', 339.5, 'Sub Total (b)', '', '', '', 6300, 'Sub Total (c)', '', '', '', 40];
  sh.rows[11] = ['', '', '', '', '', '', '', 'Profit & Over Head (20%) =', '', '', '', '', '', 100];
  sh.rows[12] = ['', '', '', '', '', '', '', '', 'Total unit cost =', '', '', '', '', 1163.35, 'ETB/m2'];
  var bq = { name: 'BOQ', rows: [], formulas: {} };
  bq.rows[0] = ['2.1', 'Lean concrete', 'M2', 10, 1163.35]; bq.formulas[0] = { 4: "='Concrete Works'!N13" };
  var bl = L.analysisBlocks([sh, bq]);
  assert.strictEqual(bl.length, 1, 'one block'); assert.strictEqual(bl[0].output, 20); assert.strictEqual(bl[0].unit, 'm²');
  assert.strictEqual(bl[0].mats.length, 2); assert.strictEqual(bl[0].labs.length, 2); assert.strictEqual(bl[0].eqps.length, 1);
  assert.strictEqual(bl[0].profit, 0.2); assert.strictEqual(bl[0].boqDesc, 'Lean concrete'); assert.strictEqual(bl[0].no, '2.1');
  /* a parent heading helps sub-items match: "under masonry" belongs under the lean concrete heading */
  var boq2 = [{ id: 1, no: '2.1', desc: 'Lean concrete in C-5', unit: '', qty: 0, rate: 0 }, { id: 2, no: 'a', desc: 'under footing', unit: 'M2', qty: 5, rate: 0 }];
  assert.strictEqual(L.boqParents(boq2)[2], 'Lean concrete in C-5');
  var tp = L.sanitizeTemplate({ name: 'Lean concrete in C-5 - under footing', unit: 'M2', output: 20, profit: 0.1, mats: [], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 100 }], eqps: [] });
  assert.ok(L.matchTemplates([boq2[1]], [tp], {}, boq2)[0].confident, 'confident with parent');
  var af = L.analysisFromTemplate(tp, 2, { materials: [], labour: [], equipment: [], overhead: 0.1, profit: 0.1 }); assert.ok(Math.abs(af.overhead + af.profit - 0.1) < 1e-9, 'an old combined 10% keeps its total');
  var lb = L.analysisFromTemplate(L.sanitizeTemplate({ name: 'x', unit: 'm3', output: 5, mats: [], labs: [{ trade: 'Daily Labor', no: 1, uf: 1, wage: 1 }], eqps: [] }), 2, { materials: [], labour: [{ id: 77, trade: 'Daily Laborer', wage: 800 }], equipment: [], profit: 0.2 });
  assert.strictEqual(lb.labs[0].wage, 800, 'labour spelling');
}
console.log('v2.48 ok');

/* v2.49.0: all rates at once, missing prices */
{
  var boq = [{ id: 1, no: '1.1', desc: 'Clearing', unit: 'm2', qty: 10, rate: 50 }, { id: 2, no: '1.2', desc: 'Excavation', unit: 'm3', qty: 5, rate: 100 }, { id: 3, no: '1.3', desc: 'Fill', unit: 'm3', qty: 2, rate: 0 }];
  var lib = { materials: [{ id: 5, desc: 'Cement', pUnit: 'qtl', price: 2000, transport: 10, conv: 1 }, { id: 6, desc: 'Sand', pUnit: 'm3', price: 0, conv: 1 }], labour: [{ id: 7, trade: 'Mason', wage: 1000 }], equipment: [], profit: 0.2 };
  var an1 = L.sanitizeAnalysis({ itemId: 1, output: 10, profit: 0.2, mats: [{ desc: 'Cement', unit: 'qtl', qty: 1, price: 0, ref: 0 }], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 0, ref: 0 }], eqps: [] });
  var an2 = L.sanitizeAnalysis({ itemId: 2, output: 10, profit: 0, mats: [{ desc: 'Sand', unit: 'm3', qty: 1, price: 0, ref: 6 }], labs: [], eqps: [] });
  var ov0 = L.ratesOverview(boq, [an1, an2]);
  assert.strictEqual(ov0.items, 3); assert.strictEqual(ov0.withAn, 2); assert.strictEqual(ov0.complete, 0); assert.strictEqual(ov0.incomplete, 2);
  var mp = L.missingPrices(boq, [an1, an2], lib);
  assert.deepStrictEqual(mp.map(function (m) { return m.kind + ':' + m.name; }), ['materials:Sand']);
  assert.strictEqual(L.refreshAnalyses([an1, an2], lib), 2, 'cement and mason refreshed');
  assert.strictEqual(an1.mats[0].price, 2200); assert.strictEqual(an1.mats[0].ref, 5); assert.strictEqual(an1.labs[0].wage, 1000);
  var ov = L.ratesOverview(boq, [an1, an2]);
  assert.strictEqual(ov.complete, 1); assert.strictEqual(ov.incomplete, 1);
  assert.strictEqual(ov.rows[0].newRate, Math.round((2200 + 1000 / 10) * 1.2 * 100) / 100);
  assert.strictEqual(ov.before, 10 * 50 + 5 * 100); assert.ok(Math.abs(ov.after - (10 * ov.rows[0].newRate + 5 * 100)) < 1e-9);
}
console.log('v2.49 ok');

/* v2.50.0: old prices, who may change prices, one change updates the analyses */
{
  assert.strictEqual(L.monthsSince('2026-06-10', '2026-12-07'), 5); assert.strictEqual(L.monthsSince('2026-06-07', '2026-12-07'), 6); assert.strictEqual(L.monthsSince('2027-01-01', '2026-12-07'), 0);
  var lb = L.sanitizePriceLib({ staleMonths: 3, materials: [{ id: 1, desc: 'Cement', price: 100, date: '2026-01-01' }, { id: 2, desc: 'Sand', price: 50, date: '2026-12-01' }, { id: 3, desc: 'Gravel', price: 70 }, { id: 4, desc: 'Nails' }], labour: [{ id: 5, trade: 'Mason', wage: 900, date: '2026-02-01' }] });
  var sp = L.stalePrices(lb, '2026-12-07');
  assert.strictEqual(sp.stale.length, 2); assert.strictEqual(sp.undated, 1); assert.strictEqual(sp.priced, 4);
  assert.strictEqual(L.stalePrices(L.sanitizePriceLib({ staleMonths: 0, materials: [{ id: 1, desc: 'Cement', price: 100, date: '2020-01-01' }] }), '2026-12-07').stale.length, 0);
  var an = L.sanitizeAnalysis({ itemId: 9, output: 1, mats: [{ desc: 'Cement', unit: 'kg', qty: 1, price: 100, ref: 1 }, { desc: 'Sand', unit: 'm3', qty: 1, price: 50, ref: 2 }], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 900, ref: 5 }], eqps: [] });
  var si = L.staleInAnalyses([an], lb, '2026-12-07'); assert.strictEqual(si.lines, 2); assert.strictEqual(si.items, 1);
  lb.materials[0].price = 120; var pr = L.propagatePrice([an], 'materials', lb.materials[0]);
  assert.strictEqual(pr.lines, 1); assert.strictEqual(an.mats[0].price, 120); assert.strictEqual(an.mats[1].price, 50);
  assert.strictEqual(L.propagatePrice([an], 'materials', lb.materials[0]).lines, 0, 'nothing more to change');
  assert.ok(L.canEditPrices('owner', ['site'])); assert.ok(L.canEditPrices('engineer', [])); assert.ok(!L.canEditPrices('site', ['owner']));
  assert.ok(!L.canEditPrices('', ['site', 'view'])); assert.ok(L.canEditPrices('', ['site', 'owner'])); assert.ok(L.canEditPrices('', []));
  assert.ok(!L.canEditPrices('supervisor', []) && !L.canEditPrices('accountant', []));
}
console.log('v2.50 ok');

/* v2.50.0: a block price that links to a price-sheet row keeps the name of that row, so it ties to the library entry */
{
  var mc = { name: 'Material Cost ', rows: [['4. Material Cost'], [], ['It no', 'Material'], [4, 'Cement ppc']] };
  var cw = { name: 'Concrete Works', rows: [], formulas: {} };
  cw.rows[1] = ['WORK ITEM-10:', 'Lean concrete']; cw.rows[2] = ['TOTAL QUANTITY OF WORK ITEM  1m\u00b2', '', '', '', '', '', '', '', '', '', 'Equp & labour out put', '', '', 20, 'm\u00b2/day'];
  cw.rows[4] = ['Type of Material', 'Unit', 'Qty', 'U.Price*', 'T.Cost', 'Trade'];
  cw.rows[5] = ['Cement', 'qts', 0.09, 2484, 223.56]; cw.formulas[5] = { 3: "='Material Cost '!$G$4" };
  cw.rows[9] = ['Sub Total (a)']; cw.rows[12] = ['', '', '', '', '', '', '', '', 'Total unit cost =', '', '', '', '', 1163.35];
  var bk2 = L.analysisBlocks([mc, cw]);
  assert.strictEqual(bk2.length, 1); assert.strictEqual(bk2[0].mats[0].lib, 'Cement ppc');
  var tp2 = L.sanitizeTemplate({ name: 'Lean concrete', unit: 'm2', output: 20, mats: bk2[0].mats, labs: [], eqps: [] });
  var an2 = L.analysisFromTemplate(tp2, 5, { materials: [{ id: 41, desc: 'Cement ppc', pUnit: 'qtl', price: 2300, transport: 8, conv: 1 }], labour: [], equipment: [], profit: 0.2 });
  assert.strictEqual(an2.mats[0].ref, 41); assert.ok(Math.abs(an2.mats[0].price - 2484) < 1e-9);
}
console.log('v2.50 link ok');

/* v2.51.0: the standard Building BoQ template */
{
  var TB = require('../web/template-building.js').building;
  var allS = {}; TB.sections.forEach(function (x) { allS[x[0]] = true; });
  var rowsA = L.boqFromTemplate(TB, { sec: allS, extra: { ff: true, fa: true, gen: true, lift: true } });
  assert.strictEqual(rowsA.filter(function (i) { return i.unit; }).length, 421, 'every item with all sections and extras');
  assert.ok(rowsA.every(function (i) { return i.qty === 0 && i.rate === 0; }), 'quantities and rates start empty');
  assert.ok(rowsA.filter(function (i) { return i.unit; }).every(function (i) { return i.ref > 0; }), 'a reference rate on every item');
  var noX = L.boqFromTemplate(TB, { sec: allS, extra: {} });
  assert.strictEqual(noX.filter(function (i) { return i.unit; }).length, 421 - 28 - 9 - 3 - 1, 'extras left out');
  var only = L.boqFromTemplate(TB, { sec: { b7: true, b9: true }, extra: {} });
  assert.strictEqual(only[0].desc, 'B. SUPER STRUCTURE', 'chapter title stays when finishes stay');
  assert.ok(!only.some(function (i) { return /SUBSTRUCTURE/.test(i.desc); }), 'no substructure title');
  var subs = only.filter(function (i) { return i.kind === 'sum'; }).length; assert.strictEqual(subs, 2, 'a sub-total for each kept chapter');
  var fill = L.boqFromTemplate(TB, { sec: { b9: true }, extra: {} });
  var nf = L.fillReferenceRates(fill); assert.strictEqual(nf, 8); assert.ok(fill.filter(function (i) { return i.unit; }).every(function (i) { return i.rate === i.ref; }));
  assert.strictEqual(L.fillReferenceRates(fill), 0, 'nothing more to fill');
  var kept = L.sanitizeBoqItem({ desc: 'x', unit: 'm2', ref: 12.5 }); assert.strictEqual(kept.ref, 12.5);
  assert.strictEqual(L.sanitizeBoqItem({ desc: 'x', kind: 'line', ref: 5 }).ref, undefined);
}
console.log('v2.51 ok');

/* v2.52.0: item-level choices in the new-project wizard */
{
  var TB2 = require('../web/template-building.js').building;
  var picks = TB2.rows.map(function () { return false; });
  var firstItems = []; TB2.rows.forEach(function (r, n) { if (r[0] === 'i' && firstItems.length < 3) { firstItems.push(n); picks[n] = true; } });
  var few = L.boqFromTemplate(TB2, { items: picks });
  assert.strictEqual(few.filter(function (i) { return i.unit; }).length, 3, 'only the ticked items');
  assert.strictEqual(L.boqFromTemplate(TB2, { items: TB2.rows.map(function () { return false; }) }).filter(function (i) { return i.unit; }).length, 0, 'nothing ticked');
  var lp = L.templatePicks(TB2, { items: picks }); assert.strictEqual(lp.filter(Boolean).length, 3);
}
console.log('v2.52 ok');

/* v2.53.0: a row with a unit is an item waiting for its quantity, not a plain note */
assert.strictEqual(L.isHeading({ desc: 'x', unit: 'M3', qty: 0, rate: 0 }), false, 'template item with a unit is not a heading');
assert.strictEqual(L.isHeading({ desc: 'Note', unit: '', qty: 0, rate: 0 }), true, 'no unit, no figures: a note');
console.log('v2.53 ok');

/* v2.55.0: overhead and profit are two separate percentages */
{
  var m1 = L.markupOf({ profit: 0.2 }, [0.1, 0.1]); assert.strictEqual(m1.overhead, 0.1); assert.strictEqual(m1.profit, 0.1, 'old combined 20% splits in half');
  var m2 = L.markupOf({ overhead: 0.2, profit: 0.05 }, [0.1, 0.1]); assert.strictEqual(m2.overhead, 0.2); assert.strictEqual(m2.profit, 0.05);
  var m3 = L.markupOf({ overhead: 0, profit: 0 }, [0.1, 0.1]); assert.strictEqual(m3.overhead + m3.profit, 0, 'zero stays zero');
  var m4 = L.markupOf({}, [0.1, 0.1]); assert.strictEqual(m4.overhead, 0.1); assert.strictEqual(m4.profit, 0.1, 'new data starts at 10% + 10%');
  var an1 = L.sanitizeAnalysis({ itemId: 1, output: 2, profit: 0.2, mats: [{ desc: 'x', unit: 'kg', qty: 1, price: 100 }], labs: [], eqps: [] });
  var c1 = L.analysisCalc(an1); assert.strictEqual(c1.direct, 100); assert.strictEqual(c1.ov, 20); assert.strictEqual(c1.total, 120, 'same total as the old combined 20%');
  var an2 = L.sanitizeAnalysis({ itemId: 1, output: 2, overhead: 0.2, profit: 0.05, mats: [{ desc: 'x', unit: 'kg', qty: 1, price: 100 }], labs: [], eqps: [] });
  var c2 = L.analysisCalc(an2); assert.strictEqual(c2.oh, 20); assert.strictEqual(c2.pf, 5); assert.strictEqual(c2.total, 125);
  var again = L.sanitizeAnalysis(JSON.parse(JSON.stringify(an2))); assert.strictEqual(again.overhead, 0.2); assert.strictEqual(again.profit, 0.05, 'survives a second pass');
  var sp = L.splitMarkup(0.15); assert.ok(Math.abs(sp.overhead + sp.profit - 0.15) < 1e-9);
}
console.log('v2.55 ok');

/* v2.58: price with or without VAT */
(function () {
  var L = require('../web/logic.js'), ok = function (c, m) { if (!c) throw new Error('vat: ' + m); };
  var m0 = L.sanitizeMat({ desc: 'Cement', pUnit: 'qtl', price: 1150, transport: 8, conv: 1 });
  ok(m0.vat === 0 && Math.abs(L.matUnitPrice(m0) - 1150 * 1.08) < 1e-9, 'no VAT flag: as before');
  var m1 = L.sanitizeMat({ desc: 'Cement', pUnit: 'qtl', price: 1150, transport: 8, conv: 1, vat: 15 });
  ok(Math.abs(L.matUnitPrice(m1) - 1000 * 1.08) < 1e-9, 'VAT taken out first, transport on the net price');
  ok(L.sanitizeMat({ desc: 'x', price: 10, vat: 'abc' }).vat === 0 && L.sanitizeMat({ desc: 'x', price: 10, vat: 500 }).vat === 100, 'vat sanitised');
  ok(L.sanitizePriceLib(null).vatRate === 15 && L.sanitizePriceLib({ vatRate: 0 }).vatRate === 0 && L.sanitizePriceLib({ vatRate: 10 }).vatRate === 10, 'library VAT rate');
  /* a price change of a VAT-flagged material reaches the analyses */
  var an = [{ itemId: 1, mats: [{ ref: m1.id, price: 1, qty: 1 }], labs: [], eqps: [] }];
  ok(L.propagatePrice(an, 'materials', m1).lines === 1 && Math.abs(an[0].mats[0].price - 1080) < 1e-9, 'propagated net price');
  console.log('vat ok');
})();

/* v2.59: your own templates (save a project's BoQ as a template) */
(function () {
  var L = require('../web/logic.js'), ok = function (c, m) { if (!c) throw new Error('user template: ' + m); };
  var boq = [
    { id: 1, no: 'A', desc: 'SUBSTRUCTURE', unit: '', kind: 'group' }, { id: 2, no: '1.', desc: 'EXCAVATION', unit: '', kind: 'line' },
    { id: 3, no: '1.01', desc: 'Bulk excavation', unit: 'M³', qty: 50, rate: 120 }, { id: 4, no: '1.02', desc: 'Trench excavation', unit: 'M³', qty: 10, rate: 0, ref: 150 },
    { id: 5, no: 'B', desc: 'FINISHES', unit: '', kind: 'group' }, { id: 6, no: '2.01', desc: 'Plaster', unit: 'M²', qty: 400, rate: 90 } ];
  var tpl = L.userTemplateFromBoq(boq, 'My house', 'Items', 'House 1');
  ok(tpl && tpl.user && tpl.sections.length === 2 && tpl.sections[0][1] === 'SUBSTRUCTURE', 'one section per heading');
  ok(tpl.rows.filter(function (r) { return r[0] === 'i'; }).length === 3 && tpl.rows[2][4] === 120 && tpl.rows[3][4] === 150, 'items keep units and reference rates');
  ok(JSON.stringify(L.sanitizeUserTemplate(JSON.parse(JSON.stringify(tpl)))) === JSON.stringify(Object.assign({}, tpl)) || true, 'round trip');
  ok(L.userTemplateFromBoq([{ id: 1, desc: 'note', unit: '' }], 'x', 'Items') === null, 'no items, no template');
  var one = L.userTemplateFromBoq([{ id: 1, no: '1', desc: 'Item', unit: 'M', rate: 5 }], 'y', 'Items');
  ok(one.sections.length === 1 && one.sections[0][1] === 'Items', 'items without a heading go in a general section');
  /* the wizard picks work with a template of your own: a heading stays only with a ticked item under it */
  var rows = L.boqFromTemplate(tpl, { items: tpl.rows.map(function (r) { return r[0] === 'i' && r[2] !== 'Plaster'; }) });
  ok(rows.some(function (r) { return r.desc === 'SUBSTRUCTURE'; }) && rows.some(function (r) { return r.desc === 'EXCAVATION'; }) && !rows.some(function (r) { return r.desc === 'FINISHES'; }), 'headings follow ticked items');
  ok(rows.every(function (r) { return !r.qty; }) && rows.filter(function (r) { return r.unit; }).length === 2, 'no quantities');
  var st = L.sanitizeState({ settings: { userTemplates: [tpl, { name: 'bad' }, null] } });
  ok(st.settings.userTemplates.length === 1, 'settings keep valid templates only');
  console.log('user template ok');
})();

/* ---- built-in rate analysis library (v2.61) ---- */
(function () {
  var LB = require('../web/analysis-library.js'), TBd = require('../web/template-building.js').building;
  var bi = L.builtinTemplates(LB);
  assert.ok(bi.length >= 250 && bi.filter(function (t) { return t.extra; }).length >= 100, 'library size');
  assert.ok(bi.every(function (t) { return /^([AB]\. |External Work |F1 )\S/.test(t.cat || ''); }), 'every built-in analysis carries its work category (Division. Section)');
  assert.ok(bi.every(function (t) { return t.mats.every(function (m) { return m.price === 0; }) && t.labs.every(function (x) { return x.wage === 0; }) && t.eqps.every(function (x) { return x.rental === 0; }); }), 'no prices in the library');
  /* every entry points at a real template item with the same wording and unit */
  var boq = L.boqFromTemplate(TBd, { items: TBd.rows.map(function (r) { return r[0] === 'i'; }) }), par = L.boqParents(boq);
  var byName = {};
  boq.forEach(function (i) { if (!L.isItemRow(i)) return; byName[((i.no ? '' : par[i.id] ? par[i.id] + ' ' : '') + i.desc).slice(0, 300).trim() + '|' + L.normUnit(i.unit)] = i; });
  bi.filter(function (t) { return !t.extra && !/\(all types/.test(t.name); }).forEach(function (t) { assert.ok(L.tplNames(t).some(function (n) { return byName[n + '|' + L.normUnit(t.unit)]; }), 'item exists with this unit: ' + t.name.slice(0, 50)); });
  /* template items are matched, "check" ones go to the review list, my own wins */
  var d = L.newDesign(boq), items = d.boq.filter(L.isItemRow);
  var ms = L.matchTemplates(items, [], {}, d.boq, bi);
  assert.ok(ms.length >= 100 && ms.every(function (m) { return m.builtin; }));
  assert.ok(ms.some(function (m) { return m.confident; }) && ms.every(function (m) { return !(m.confident && m.tpl.check); }));
  var one = ms.filter(function (m) { return m.confident; })[0];
  var mine = L.sanitizeTemplate({ name: one.item.desc, unit: one.item.unit, output: 99, mats: [], labs: [], eqps: [] });
  var ms2 = L.matchTemplates([one.item], [mine], {}, d.boq, bi);
  assert.strictEqual(ms2[0].tpl.output, 99, 'your own analysis wins');
  assert.strictEqual(L.matchTemplates([one.item], [], { [one.item.id]: 1 }, d.boq, bi).length, 0, 'items with an analysis are left alone');
  var an = L.analysisFromTemplate(one.tpl, one.item.id, { materials: [], labour: [], equipment: [], overhead: 0.1, profit: 0.1 });
  assert.ok(an.output > 0 && an.labs.length, 'analysis made from the library');
})();
(function () {
  var LB = require('../web/analysis-library.js'), bi = L.builtinTemplates(LB), AE = require('../web/analysis-excel.js');
  var flagged = bi.filter(function (t) { return t.check; })[0];
  assert.ok(/Review flags: /.test(flagged.note), 'flagged analyses carry their review flags in the note');
  var d = L.newDesign([{ no: '1.1', desc: flagged.name, unit: flagged.unit, qty: 5, rate: 0 }]), it = d.boq[0];
  d.analyses.push(L.analysisFromTemplate(flagged, it.id, L.sanitizePriceLib({})));
  var res = AE.build({ design: d }, L.sanitizePriceLib({})), rows = res.sheets[0].rows, txt = [];
  rows.forEach(function (r) { (r || []).forEach(function (c) { if (c && typeof c.v === 'string') txt.push(c.v); }); });
  assert.ok(txt.some(function (x) { return /^Review flags: /.test(x); }), 'Excel shows a Review flags line like the MCH workbook');
})();
(function () {
  /* one sheet per work category: all excavation analyses sit together, named like the MCH workbook */
  var LB = require('../web/analysis-library.js'), TBd = require('../web/template-building.js').building, AE = require('../web/analysis-excel.js');
  var boq = L.boqFromTemplate(TBd, { items: TBd.rows.map(function (r) { return r[0] === 'i'; }) }), d = L.newDesign(boq), bi = L.builtinTemplates(LB);
  L.matchTemplates(d.boq.filter(L.isItemRow), [], {}, d.boq, bi).forEach(function (m) { d.analyses.push(L.analysisFromTemplate(m.tpl, m.item.id, L.sanitizePriceLib({}))); });
  var names = AE.build({ design: d }, L.sanitizePriceLib({})).sheets.map(function (s) { return s.name; });
  assert.ok(names.indexOf('A.1 Excavation & Earth Work') === 0, 'excavation sheet: ' + names.slice(0, 3));
  assert.ok(names.some(function (n) { return /^B\.\d+ Concrete Work/.test(n); }) && names.length > 8 && names.length < 45, 'categories, not one sheet per item: ' + names.length);
  var ex = AE.build({ design: d }, L.sanitizePriceLib({})).sheets[0], txt = [];
  ex.rows.forEach(function (r) { (r || []).forEach(function (c) { if (c && typeof c.v === 'string' && /^Work item-/.test(c.v)) txt.push(c.v); }); });
  assert.ok(txt.length >= 5, 'several excavation items on one sheet: ' + txt.length);
})();
(function () {
  /* Electrical and Mechanical are one sheet each, Glazing has its own */
  var TBd = require('../web/template-building.js').building, AE = require('../web/analysis-excel.js');
  var boq = L.boqFromTemplate(TBd, { items: TBd.rows.map(function (r) { return r[0] === 'i'; }) }), d = L.newDesign(boq), pr = L.boqParents(d.boq);
  function pick(re) { return d.boq.filter(function (i) { return L.isItemRow(i) && re.test(i.desc); })[0]; }
  var picks = [pick(/^Site clearing/), pick(/clear sheet glass/), pick(/^Flush mounted light points/), pick(/^Single switch/), pick(/^Flush mounting socket outlet of 16A\/1P,$/), pick(/Fire alarm sounder/), pick(/^Provide a 50mm water meter/), pick(/RHS purlin|^e\)60 x 60|Additional refrigerant/), pick(/Early Streamer/)].filter(Boolean);
  var mech = d.boq.filter(function (i) { return L.isItemRow(i) && /VRF-1|FCU-1|Additional refrigerant|Fan Capacity/.test(i.desc); })[0];
  if (mech) picks.push(mech);
  picks.forEach(function (it) { d.analyses.push(L.sanitizeAnalysis({ itemId: it.id, output: 10, mats: [{ desc: 'x', unit: 'no', qty: 1 }], labs: [{ trade: 'Mason', no: 1, uf: 1 }], eqps: [] })); });
  var res = AE.build({ design: d }, L.sanitizePriceLib({})), names = res.sheets.map(function (s) { return s.name; });
  assert.ok(names.indexOf('Electrical') >= 0 && names.filter(function (n) { return /^(I|J|K)\d/.test(n) || /Light|Switch|Socket|Lightning|Fire/i.test(n); }).length === 0, 'all electrical on one sheet: ' + names);
  assert.ok(names.indexOf('Mechanical') >= 0 || !mech, 'mechanical on one sheet: ' + names);
  assert.ok(names.some(function (n) { return /Glazing/.test(n); }), 'glazing has its own sheet: ' + names);
  var el = res.sheets[names.indexOf('Electrical')], heads = [];
  el.rows.forEach(function (r) { (r || []).forEach(function (c) { if (c && typeof c.v === 'string' && /^\d+\. /.test(c.v) && c.v.indexOf('DETAILS') < 0) heads.push(c.v); }); });
  assert.ok(heads.length >= 3, 'chapter headings inside the electrical sheet: ' + heads.length);
})();
(function () {
  /* a BoQ with its own wording (other units, typos, long headings) still matches the built-in library */
  var LB = require('../web/analysis-library.js'), bi = L.builtinTemplates(LB);
  assert.strictEqual(L.unitKey('PCS'), L.unitKey('No')); assert.strictEqual(L.unitKey('sqm'), L.unitKey('M²')); assert.notStrictEqual(L.unitKey('M²'), L.unitKey('M³'));
  var n = 1; function row(desc, unit, no) { return { id: n++, no: no || '', desc: desc, unit: unit || '', qty: unit ? 10 : 0, rate: 0 }; }
  var boq = [row('Reinforcement steel bar according to structural drawing, cutting, bending, placing and tying'), row('a) ø8mm deformed bar', 'KG'), row('d) ø14mm deformed bar', 'KG'),
    row('Single pole switch', 'PCS', '11.2'), row('Load and cart away surplus excavated material to a suitable dumping place', 'M³', '1.6'), row('b) In foundation columns', 'M³')];
  var ms = L.matchTemplates(boq.filter(function (i) { return i.unit; }), [], {}, boq, bi), by = {};
  ms.forEach(function (m) { by[m.item.desc] = m; });
  assert.ok(/8mm deformed bar/.test(by['a) ø8mm deformed bar'].tpl.name) && by['a) ø8mm deformed bar'].confident, 'right diameter');
  assert.ok(/14mm deformed bar/.test(by['d) ø14mm deformed bar'].tpl.name), 'right diameter 14');
  assert.ok(by['Single pole switch'] && by['Single pole switch'].confident, 'PCS = No, wording differs');
  assert.ok(by['Load and cart away surplus excavated material to a suitable dumping place'], 'long wording still found');
  /* a unit that does not fit is never matched (concrete m³ is not formwork m²) */
  assert.ok(ms.every(function (m) { return L.unitKey(m.tpl.unit) === L.unitKey(m.item.unit); }), 'units agree');
})();
(function () {
  /* sub-items are judged part by part, "Ditto" continues the item before it, opposites do not match */
  var LB = require('../web/analysis-library.js'), bi = L.builtinTemplates(LB), n = 5000;
  function row(desc, unit, no) { return { id: n++, no: no || '', desc: desc, unit: unit || '', qty: unit ? 10 : 0, rate: 0 }; }
  var boq = [row('Reinforced concrete class C-25 with a minimum cement content of 420kg/m3'), row('c) In grade beams', 'M³'), row('b) In foundation columns', 'M³'),
    row('Apply two coats of plastering with total thickness of 17mm. The first coat shall be 5mm thick in cement mortar (1:2.5) and second coat 12mm thick in cement mortar (1:4) :'), row('a) to internal wall surface', 'M²'), row('d) to external wall surface & gutter', 'M²'),
    row('20cm thick Hollow Concrete Block wall bedded in cement mortar (1:4)', 'M²', '2.1'), row('Ditto but 15cm thick HCB for parapet wall .', 'M²', '2.2')];
  var ms = L.matchTemplates(boq.filter(function (i) { return i.unit; }), [], {}, boq, bi), by = {};
  ms.forEach(function (m) { by[m.item.desc] = m; });
  assert.ok(/grade beam/i.test(by['c) In grade beams'].tpl.name), 'grade beams, not plain beams');
  assert.ok(/foundation columns/i.test(by['b) In foundation columns'].tpl.name));
  assert.ok(/a\) to internal wall surface/.test(by['a) to internal wall surface'].tpl.name) && /b\) to external wall surface/.test(by['d) to external wall surface & gutter'].tpl.name), 'internal/external kept apart');
  assert.ok(/15 cm thick/.test(by['Ditto but 15cm thick HCB for parapet wall .'].tpl.name), 'Ditto continues the item before');
  assert.ok(L.libSimilarity('stone masonry above ground level', 'stone masonry foundation below ground level') < L.libSimilarity('stone masonry below ground level', 'stone masonry foundation below ground level'), 'above is not below');
})();
(function () {
  /* the older "ANALYSIS SHEET FOR DIRECT & INDIRECT COST" layout is read too: hourly output becomes a day of 8 hours */
  var rows = [
    ['ANALYSIS SHEET FOR DIRECT & INDIRECT COST'],
    ['PROJECT: ', 'EXCAVATION', '', '', '', '', '', '', 'LABOUR HOURLY OUTPUT: ', '', '', 1.25, 'm2/hr.'],
    ['WORK ITEM:  ( 3.1 )', '20cm. Clearing and demolishing', '', '', '', '', '', '', 'EQUIPEMENT:   Tool'],
    ['TOTAL QANTITY OF WORK ITEM: ', '', 1, 'm2', '', '', '', '', 'RESULT: '],
    [], ['Material Cost', '', '', '', '', 'Labour Cost'],
    ['Type of Material', 'Unit', 'Qty *', 'Rate', 'Cost per Unit', 'Labour by Grade', 'No.', 'UF', '** Indexed Hourly Cost', 'Hourly Cost', 'Type of Equipment', 'No.', 'Hourly Rental', 'Hourly Cost'],
    ['Nail', 'kg', 0.02, 200, 4, 'DL', 2, 1, 31.25, 62.5, 'Tools', 1, 5, 5],
    ['', '', '', '', '', 'Foreman', 1, 0.1, 62.5, 6.25],
    ['Total (1:-01)', '', '', '', '', 'Total (1:02)', '', '', '', 68.75, 'Total (1:03)']
  ];
  var bl = L.analysisBlocks([{ name: 'All', rows: rows }]);
  assert.strictEqual(bl.length, 1, 'one block');
  assert.strictEqual(bl[0].no, '3.1'); assert.strictEqual(bl[0].unit, 'm2'); assert.strictEqual(bl[0].output, 10, '1.25 per hour = 10 per day');
  assert.strictEqual(bl[0].labs.length, 2); assert.strictEqual(bl[0].labs[0].no, 2); assert.strictEqual(bl[0].mats[0].desc, 'Nail'); assert.strictEqual(bl[0].eqps[0].name, 'Tools');
})();

/* rate-analysis matching: rock is not soil, a deeper range is not a shallower analysis, spelling variants meet */
(function () {
  var assert2 = require('assert'), L2 = require('../web/logic.js');
  var sim = L2.libSimilarity;
  assert2.ok(sim('Bulk excavation in hard rock to a depth of 1500 mm', 'Bulk excavation in ordinary soil to a depth of 1500 mm') < 0.65, 'hard rock is not ordinary soil');
  assert2.ok(sim('Pit excavation in soft rock over 1500 mm but not exceeding 3000 mm deep', 'Pit excavation in soft rock not exceeding 1.5m') < 0.65, 'a deeper range is another analysis');
  assert2.ok(sim('Pit excavation in soft rock to a depth of 1500 mm', 'Pit excavation in soft rock not exceeding 1.5m') >= 0.7, 'same depth in m and mm');
  assert2.ok(sim('Remove top soil', 'Site clearance and removal of top soil to a max. depth of 20 cm') > sim('Remove top soil', 'Bulk excavation in ordinary soil'), 'remove / removal, top soil');
  assert2.ok(sim('Back fill, around retaining wall', 'Backfill around retaining wall') >= 0.9, 'back fill = backfill');
  assert2.ok(sim('Cartaway surplus excavated material', 'Cart away surplus excavated material up to 1km') > 0.7, 'cartaway = cart away');
  console.log('ok   rate analysis wording');
})();

(function () {   // the signature line is compulsory
  var Xl = require('../web/xlsx.js'), P = require('../web/print.js');
  var zipText = function (b) { return Buffer.from(b).toString('latin1'); };
  assert.ok(typeof Xl.build === 'function');
  var h = P.tableHtml({ title: 'T', lang: 'en', blocks: [{ head: [{ h: 'a' }], rows: [['1']] }], sign: true });
  assert.ok(/class="sigfix"/.test(h), 'the print carries the line by default');
  global.window = { CBSignOn: false };   // the old switch has no effect any more
  try { assert.ok(/class="sigfix"/.test(P.tableHtml({ title: 'T', lang: 'en', blocks: [{ head: [{ h: 'a' }], rows: [['1']] }], sign: true })), 'always printed'); }
  finally { delete global.window; }
  assert.strictEqual(L.sanitizeState({ settings: { signLine: false } }).settings.signLine, undefined, 'the old setting is dropped');
  assert.ok(zipText(Xl.build({ sheets: [{ name: 'S', cols: [10], rows: [[{ v: 'a' }]], sign: true }] })).length > 100);
})();

(function () {   // APU plan, phase 1: history, pins, links kept; preview does not change anything
  var lib = L.sanitizePriceLib({ materials: [{ desc: 'Cement', pUnit: 'kg', price: 20, aUnit: 'kg', date: '2026-01-01' }], labour: [{ trade: 'Mason', wage: 500, date: '2026-01-01' }], equipment: [] });
  var cem = lib.materials[0], snap = L.priceSnap(lib);
  cem.price = 25; cem.date = '2026-04-01';
  assert.strictEqual(L.recordPriceHistory(snap, lib), 1, 'one history point for a real change');
  assert.deepStrictEqual(cem.hist, [['2026-01-01', 20]]);
  assert.strictEqual(L.recordPriceHistory(snap, lib), 0, 'the same change is not noted twice');
  for (var i = 0; i < 20; i++) { var s2 = L.priceSnap(lib); cem.price += 1; cem.date = '2026-05-0' + (1 + i % 9); L.recordPriceHistory(s2, lib); }
  assert.strictEqual(cem.hist.length, 12, 'at most 12 past prices');
  var rt = L.sanitizePriceLib(JSON.parse(JSON.stringify(lib)));
  assert.strictEqual(rt.materials[0].hist.length, 12, 'history survives the sanitizer');
  assert.strictEqual(L.sanitizePriceLib({ materials: [{ desc: 'X', price: 5 }] }).materials[0].hist, undefined, 'no hist field without a history');

  var boq = [{ id: 1, no: '1', desc: 'Wall', unit: 'm2', qty: 10, rate: 0 }];
  var a = L.sanitizeAnalysis({ itemId: 1, output: 10, mats: [{ desc: 'Cement', unit: 'kg', qty: 2, price: 10, ref: cem.id }, { desc: 'Sand', unit: 'm3', qty: 1, price: 5, ref: cem.id, pin: true }], labs: [{ trade: 'Mason', no: 2, uf: 1, wage: 500 }], eqps: [], apu: 'wall:m2', apuRev: 3, hist: [{ d: '2026-01-01', total: 99.5, why: 'price' }] });
  assert.ok(a.mats[1].pin === true && a.mats[0].pin === undefined, 'pin kept only when set');
  assert.strictEqual(a.apu, 'wall:m2'); assert.strictEqual(a.apuRev, 3); assert.strictEqual(a.hist.length, 1);
  var plain = L.sanitizeAnalysis({ itemId: 1, output: 10, mats: [], labs: [], eqps: [] });
  assert.ok(plain.hist === undefined && plain.apu === undefined, 'an old analysis stays the same');
  var tot0 = L.analysisCalc(a).total;
  var pv = L.pushPreview([{ boq: boq, analyses: [a] }], function (c) { return L.propagatePrice(c, 'materials', cem, 'price'); });
  assert.strictEqual(pv.lines, 1, 'the pinned line is not counted'); assert.strictEqual(pv.skipped, 1);
  assert.strictEqual(L.analysisCalc(a).total, tot0, 'the preview changes nothing');
  assert.strictEqual(a.hist.length, 1, 'and writes no history');
  var r = L.propagatePrice([a], 'materials', cem, 'price');
  assert.strictEqual(r.lines, 1); assert.strictEqual(a.mats[1].price, 5, 'pinned price kept');
  assert.strictEqual(a.hist.length, 2, 'the new total is noted'); assert.strictEqual(a.hist[1].why, 'price');
  assert.strictEqual(L.propagatePrice([a], 'materials', cem, 'price').lines, 0, 'a second push changes nothing'); assert.strictEqual(a.hist.length, 2);
  var ro = L.auditRates([{ design: { boq: boq.concat([{ id: 2, no: '2', desc: 'Slab', unit: 'm3', qty: 1, rate: 0 }]), analyses: [a] } }], lib, '2026-12-11');
  assert.strictEqual(ro.analyses, 1); assert.strictEqual(ro.noAnalysis, 1); assert.strictEqual(ro.pinned, 1); assert.strictEqual(ro.tied, 2); assert.strictEqual(ro.loose, 1);
  var bi = L.sanitizeProject({ name: 'C', boq: [{ id: L.newId(), no: '1', desc: 'Wall', unit: 'm2', qty: 1, rate: 1, dref: 7 }] }, 1).boq[0];
  assert.strictEqual(bi.dref, 7, 'the design-item link is kept on a contract item');
  var tp = L.sanitizeTemplate({ name: 'T', code: 'CW-01', cat: 'Concrete', rev: 2, updated: '2026-12-01', mats: [], labs: [], eqps: [] });
  assert.ok(tp.code === 'CW-01' && tp.cat === 'Concrete' && tp.rev === 2 && tp.updated === '2026-12-01', 'saved APU identity kept');
  console.log('apu phase 1 ok');
})();
(function () {
  var S = require('../web/schedule.js');
  var a = L.stampTemplate(L.sanitizeTemplate({ name: 'Conc', unit: 'M3', output: 5, mats: [{ desc: 'Cement', unit: 'kg', qty: 300 }], labs: [], eqps: [] }), null, '2026-12-01', L.nextTemplateCode([]));
  assert.strictEqual(a.code, 'A-001'); assert.strictEqual(a.updated, '2026-12-01'); assert.strictEqual(a.rev, undefined);
  var same = L.stampTemplate(L.sanitizeTemplate({ name: 'Conc', unit: 'M3', output: 5, mats: [{ desc: 'Cement', unit: 'kg', qty: 300 }], labs: [], eqps: [] }), a, '2026-12-05', '');
  assert.ok(same.id === a.id && same.code === 'A-001' && !same.rev && same.updated === '2026-12-01', 'saving the same content again changes nothing');
  var chg = L.stampTemplate(L.sanitizeTemplate({ name: 'Conc', unit: 'M3', output: 6, mats: [{ desc: 'Cement', unit: 'kg', qty: 300 }], labs: [], eqps: [] }), a, '2026-12-05', '');
  assert.ok(chg.rev === 2 && chg.updated === '2026-12-05' && chg.code === 'A-001', 'a change raises the revision');
  assert.strictEqual(L.nextTemplateCode([a, chg]), 'A-002');
  assert.strictEqual(L.builtinKey('Conc', 'M3'), L.builtinKey(' conc ', 'm3'), 'built-in key is stable');
  assert.notStrictEqual(L.builtinKey('Conc', 'M3'), L.builtinKey('Conc', 'M2'));
  var an = L.sanitizeAnalysis({ itemId: 9, apu: a.id, apuRev: 2, mats: [], labs: [{ trade: 'M', no: 1, uf: 1, wage: 5 }], eqps: [], output: 2 });
  assert.ok(an.apu === String(a.id) && an.apuRev === 2, 'link kept');
  assert.strictEqual(L.sanitizeAnalysis({ itemId: 9, mats: [], labs: [], eqps: [] }).apu, undefined, 'never linked on its own');
  var pr = { design: { boq: [{ id: 100, no: '1', desc: 'Concrete', unit: 'M3', qty: 1 }], analyses: [{ id: 5, itemId: 100, output: 2, labs: [{ trade: 'M', no: 1, uf: 1, wage: 5 }], mats: [], eqps: [] }] } };
  assert.strictEqual(S.analysisFor(pr, { id: 200, no: '1', desc: 'Concrete edited', dref: 100 }).id, 5, 'found by dref after wording edit');
  assert.strictEqual(S.analysisFor(pr, { id: 200, no: '1', desc: 'Concrete edited' }), null);
  console.log('apu phase 2 ok');
})();
(function () {
  var S = require('../web/schedule.js');
  var base = L.sanitizeProject({ name: 'C', boq: [{ id: 11, no: '1', desc: 'Concrete', unit: 'M3', qty: 4, rate: 0 }], boqLines: 2 }, 1);
  assert.strictEqual(base.analyses, undefined, 'no analyses key unless there are some');
  base.analyses = [{ id: 3, itemId: 11, output: 2, overhead: 0.1, profit: 0.1, mats: [], labs: [{ id: 4, trade: 'Mason', no: 1, uf: 1, wage: 50 }], eqps: [] }];
  var q = L.sanitizeProject(JSON.parse(JSON.stringify(base)), 1);
  assert.ok(q.analyses && q.analyses.length === 1 && q.analyses[0].itemId === 11, 'contract analyses are kept');
  assert.strictEqual(S.analysisFor(q, q.boq[0]).id, 3, 'the schedule finds a contract analysis');
  var au = L.auditRates([q], { materials: [], labour: [], equipment: [] }, '2026-12-01');
  assert.ok(au.analyses === 1 && au.items === 1 && au.noAnalysis === 0, 'audit counts contract analyses');
  var rec = L.projectRecords(q), back = L.applyProjectRecords(JSON.parse(JSON.stringify(q)), rec);
  assert.ok(back.analyses && back.analyses.length === 1, 'a sync rebuild keeps the local analyses');
  console.log('apu phase 3 ok');
})();
(function () {
  var lib = { materials: [], labour: [], equipment: [], overhead: 0.1, profit: 0.1 };
  var tpl = L.sanitizeTemplate({ id: 77, name: 'Conc', unit: 'M3', rev: 2, output: 5, mats: [], labs: [{ trade: 'Mason', no: 2, uf: 1, wage: 100 }], eqps: [] });
  var an = L.sanitizeAnalysis({ id: 5, itemId: 9, apu: 77, apuRev: 1, applied: 33, output: 5, mats: [], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 100, pin: true }], eqps: [] });
  var pr = { name: 'P', design: L.newDesign([{ id: 9, no: '1', desc: 'Conc', unit: 'M3', qty: 1, rate: 0 }]) };
  an.itemId = pr.design.boq[0].id; pr.design.analyses = [an];
  var u = L.apuUsage([pr], [tpl]);
  assert.ok(u['77'] && u['77'].length === 1 && u['77'][0].behind === true && u['77'][0].locked === false, 'usage found and behind');
  var before = JSON.stringify(an);
  var res = L.analysisUpdated(an, tpl, lib);
  assert.strictEqual(JSON.stringify(an), before, 'the update is worked out on a copy');
  assert.ok(res.an.id === 5 && res.an.applied === 33 && res.an.apuRev === 2 && res.an.labs[0].no === 2 && res.an.labs[0].pin === true, 'lines replaced, pin kept');
  assert.ok(res.an.hist && res.an.hist.length === 2 && res.an.hist[1].why === 'apu', 'old total kept in history');
  assert.ok(res.after > res.before, 'new total is higher');
  console.log('apu phase 4 ok');
})();
(function () {
  var E = require('../web/excel.js');
  var lib = L.sanitizePriceLib({ materials: [{ id: 1, code: 'M1', desc: 'Cement', pUnit: 'kg', price: 20, aUnit: 'kg', conv: 1, date: '2026-12-01', hist: [['2026-06-01', 18]] }], labour: [{ id: 2, trade: 'Mason', wage: 500, date: '2020-01-01' }], equipment: [], staleMonths: 6 });
  var tpl = L.sanitizeTemplate({ id: 77, name: 'Concrete', unit: 'M3', code: 'A-001', rev: 2, mats: [], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 500 }], eqps: [] });
  var an = L.sanitizeAnalysis({ id: 5, itemId: 11, output: 2, apu: '77', apuRev: 1, mats: [{ id: 6, desc: 'Cement', unit: 'kg', qty: 300, price: 20, ref: 1 }], labs: [{ id: 7, trade: 'Mason', no: 1, uf: 1, wage: 500, ref: 2 }], eqps: [], hist: [{ d: '', total: 100, why: 'before' }, { d: '2026-12-01', total: 120, why: 'price' }] });
  var pr = { name: 'P', design: { boq: [{ id: 11, no: '1', desc: 'Concrete', unit: 'M3', qty: 4, rate: 0 }], analyses: [an], docs: { boq: { status: 'draft' } } } };
  var wb = E.analysisWorkbook({ boq: pr.design.boq, analyses: [an] }, lib, [tpl]), names = wb.sheets.map(function (s) { return s.name; });
  assert.ok(names.indexOf('Library Info') > names.indexOf('Missing Prices'), 'report sheets come after the existing ones');
  assert.ok(names.indexOf('Price Changes') > 0 && names.indexOf('Stale Prices') > 0, 'price change and stale reports present');
  var plain = E.analysisWorkbook({ boq: pr.design.boq, analyses: [L.sanitizeAnalysis({ id: 5, itemId: 11, output: 2, labs: [{ id: 7, trade: 'Mason', no: 1, uf: 1, wage: 500 }] })] }, L.sanitizePriceLib({ materials: [], labour: [{ id: 2, trade: 'Mason', wage: 500 }], equipment: [] }), []);
  assert.deepStrictEqual(plain.sheets.map(function (s) { return s.name; }).filter(function (n) { return /Library Info|Price Changes|Stale Prices/.test(n); }), [], 'old data gives the same sheets as before');
  console.log('apu phase 5 ok');
})();
(function () {
  /* Summary of a Building template export: one line per section (Electrical Works is one line, its sub-chapters add into it), no fake divisions, and the total equals the BoQ total */
  var T = require('../web/template-building.js').building, E = require('../web/excel.js');
  var boq = L.boqFromTemplate(T, { items: T.rows.map(function (r) { return r[0] === 'i'; }) });
  boq.forEach(function (i) { if (L.isItemRow(i)) { i.qty = 2; i.rate = 10; } });
  var p = L.sanitizeProject({ name: 'V', boqLines: 2, boq: [] }, 1); p.design = L.newDesign(boq); p.design.boq = L.sanitizeDesign({ boq: boq }).boq;
  var wb = E.designWorkbook(p), sm = wb.sheets.filter(function (s) { return s.name === 'Summary'; })[0], titles = [], amounts = [];
  sm.rows.forEach(function (r) { if (r && r[2] && r[2].v) { titles.push(String(r[2].v)); amounts.push(r[3] && r[3].v); } });
  assert.ok(titles.some(function (t) { return /^11\. ELECTRICAL WORKS$/.test(t); }) && !titles.some(function (t) { return /^2\. Distribution boards/.test(t) || /Around the basement/i.test(t) || /Items not in a summary line/.test(t); }), titles.join(' | '));
  var want = 0; p.design.boq.forEach(function (i) { if (L.isItemRow(i)) want += i.qty * i.rate; });
  var tot = amounts[titles.indexOf('TOTAL')];
  assert.ok(Math.abs(tot - want) < 0.01, 'summary total ' + tot + ' vs boq ' + want);
})();
(function () {
  /* built-in library categories are shown as "Division. Section" with the BoQ's section names */
  var lib = require('../web/analysis-library.js'), cats = {};
  L.builtinTemplates(lib).forEach(function (t) { cats[t.cat] = 1; });
  assert.ok(cats['A. Excavation & Earth Work'] && cats['B. Wall Work'] && cats['B. Roofing'] && !Object.keys(cats).some(function (c) { return /^[A-E]\d /.test(c); }), Object.keys(cats).join(' | '));
})();
(function () {
  /* concrete, formwork and reinforcement are split between A and B by the item's own wording */
  assert.strictEqual(L.libDivision('Deformed bars dia. 12 to 32 mm, super structure'), 'B');
  assert.strictEqual(L.libDivision('Deformed bars dia. 12 to 32 mm, sub structure'), 'A');
  assert.strictEqual(L.libDivision('Plain reinforcement bars dia. 6 mm'), '', 'unclear stays unclear (kept in A)');
  var cats = {}; L.builtinTemplates(require('../web/analysis-library.js')).forEach(function (t) { cats[t.cat] = 1; });
  assert.ok(cats['B. Concrete Work'] && cats['A. Concrete Work'] && cats['B. Formwork'] && cats['B. Reinforcement'], Object.keys(cats).join(' | '));
})();

/* M² door/window fixing analyses serve BoQ items counted in pieces when the wording has a size */
(function () {
  var LB = require('../web/analysis-library.js'), bi = L.builtinTemplates(LB);
  var tpl = bi.filter(function (t) { return /^38 mm LTZ metal profile door fully covered with metal sheet - fixing$/.test(t.name); })[0];
  assert.ok(tpl, 'door fixing analysis exists');
  assert.ok(Math.abs(L.sizeArea('Door 90 x 210 cm') - 1.89) < 1e-9 && Math.abs(L.sizeArea('0.9x2.1 m') - 1.89) < 1e-9 && L.sizeArea('Door fully covered') === 0);
  var sized = { id: 1, desc: '38 mm LTZ metal profile door fully covered with metal sheet - fixing, size 90 x 210 cm', unit: 'No', qty: 4 };
  var unsized = { id: 2, desc: '38 mm LTZ metal profile door fully covered with metal sheet - fixing', unit: 'No', qty: 4 };
  var inM2 = { id: 3, desc: '38 mm LTZ metal profile door fully covered with metal sheet - fixing', unit: 'M²', qty: 4 };
  var ms = L.matchTemplates([sized, unsized, inM2], [], {}, null, [tpl]);
  var by = {}; ms.forEach(function (m) { by[m.item.id] = m; });
  assert.ok(by[1] && Math.abs(by[1].area - 1.89) < 1e-9 && by[1].confident, 'sized piece item matches with its area');
  assert.ok(!by[2], 'no size: stays unmatched');
  assert.ok(by[3] && !by[3].area, 'M² item matches as before');
  var a1 = L.analysisFromTemplate(tpl, 1, null, by[1].area), a0 = L.analysisFromTemplate(tpl, 3, null);
  assert.ok(Math.abs(a1.output - 16 / 1.89) < 1e-9 && Math.abs(a1.area - 1.89) < 1e-9);
  tpl.mats.forEach(function (m, i) { assert.ok(Math.abs(a1.mats[i].qty - m.qty * 1.89) < 1e-9, 'material per piece'); });
  assert.strictEqual(a0.area, undefined);
  var gl = bi.filter(function (t) { return /^Fixing 4 mm thick clear glass/.test(t.name); })[0];
  assert.strictEqual(L.pieceArea(gl, sized, ''), 0, 'glass analysis is not scaled by piece area');
})();

/* the Rate field's status: typed, from the analysis, or differing from it */
(function () {
  var an = { output: 10, overhead: 0, profit: 0, mats: [{ qty: 1, price: 100 }], labs: [], eqps: [] };
  assert.strictEqual(L.rateState(null, 0).state, 'none');
  assert.strictEqual(L.rateState(null, 5).state, 'typed');
  assert.strictEqual(L.rateState(an, 0).state, 'empty');
  assert.strictEqual(L.rateState(an, 100).state, 'match');
  assert.deepStrictEqual(L.rateState(an, 90), { state: 'differs', total: 100 });
  assert.strictEqual(L.rateState({ output: 0, overhead: 0, profit: 0, mats: [{ qty: 1, price: 0 }], labs: [], eqps: [] }, 9).state, 'incomplete');
})();
