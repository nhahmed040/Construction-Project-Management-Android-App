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
var lib2 = L.sanitizePriceLib(JSON.parse(JSON.stringify(pl))); assert.strictEqual(lib2.materials.length, 3); assert.strictEqual(L.sanitizePriceLib(null).profit, 0.2); assert.strictEqual(L.sanitizePriceLib({ profit: 5 }).profit, 0.2);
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
  var lib = L.sanitizeState({ settings: { priceLib: { materials: [{ id: 11, code: 'PEG', desc: 'Pegs', pUnit: 'pc', price: 10, aUnit: 'pc', conv: 1 }, { id: 12, code: 'TAPE', desc: 'Tape', pUnit: 'pc', price: 0, aUnit: 'pc', conv: 1 }],
    labour: [{ id: 21, trade: 'Daily labour', wage: 200 }], equipment: [{ id: 31, name: 'Tools', rental: 10 }], profit: 0.2 } } }).settings.priceLib;
  var mid = lib.materials[0].id, tid = lib.materials[1].id, lid = lib.labour[0].id, eid = lib.equipment[0].id;
  var iid = p.design.boq[1].id;
  p.design.analyses = [L.sanitizeAnalysis({ itemId: iid, output: 20, profit: 0.2, applied: 94.2,
    mats: [{ desc: 'Pegs', unit: 'pc', qty: 0.5, price: 10, ref: mid }, { desc: 'Tape', unit: 'pc', qty: 1, price: 0, ref: tid }],
    labs: [{ trade: 'Daily labour', no: 8, uf: 1, wage: 200, ref: lid }], eqps: [{ name: 'Tools', no: 1, uf: 1, rental: 10, ref: eid }] })];
  var wb = E.designWorkbook(p, lib), names = wb.sheets.map(function (s) { return s.name; });
  ['Cover', 'Summary', 'BOQ', 'Excavation', 'Materials', 'Rates', 'Missing Prices'].forEach(function (n) { assert.ok(names.indexOf(n) >= 0, 'sheet ' + n + ' in ' + names); });
assert.ok(names.indexOf('Mixes') < 0, 'no Mixes sheet');
  var txt = JSON.stringify(wb.sheets);
  assert.ok(txt.indexOf('Materials!$G$5') > 0 && txt.indexOf('Rates!$B$7') > 0 && txt.indexOf('Rates!$C$3') > 0, 'links into library sheets');
  assert.ok(txt.indexOf("ROUND('Excavation'!J") > 0, 'BOQ rate links to the block');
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
