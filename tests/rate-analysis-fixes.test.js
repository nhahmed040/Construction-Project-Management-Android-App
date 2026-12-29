/* Run: node tests/rate-analysis-fixes.test.js. Bugs found in the rate analysis check: price lists, units, saved analyses, norms, Excel. */
'use strict';
global.window = global;
const assert = require('assert'), L = require('../web/logic.js');
require('../web/norms.js');
const S = require('../web/schedule.js'), X = require('../web/analysis-excel.js');
const near = (a, b, m) => assert(Math.abs(a - b) < 0.005, m + ': ' + a + ' is not ' + b);
const lib = x => L.sanitizePriceLib(x), total = a => L.analysisCalc(a).total, tpl = x => L.sanitizeTemplate(x);
const read = rows => L.priceLibFromSheets([{ name: 'M', rows }]);
const HEAD = ['Description', 'Price unit', 'List price', 'Analysis unit', 'Conversion'];

/* 2, 3, 12: a price list goes into the library */
const mine = () => lib({ materials: [{ id: 11, desc: 'Cement OPC', pUnit: 'QTL', aUnit: 'KG', conv: 100, price: 1500, date: '2026-01-05', alias: 'Portland', hist: [['2025-06-01', 1200]] }, { id: 12, desc: 'Sand', pUnit: 'M3', price: 800, transport: 20, date: '2026-02-02' }, { id: 14, desc: 'Gravel', price: 5 }] });
let l = mine();
L.mergePriceLib(l, read([HEAD, ['Cement OPC', 'QTL', 2000, 'KG', 100], ['Sand', 'M3', '', '', '']]), false, '2026-12-29');
assert.deepStrictEqual(l.materials.map(m => [m.id, m.price]), [[11, 2000], [12, 800], [14, 5]], 'a blank price keeps yours');
assert.strictEqual(l.materials[1].date, '2026-02-02'); assert.strictEqual(l.materials[1].transport, 20);
assert.deepStrictEqual(l.materials[0].hist, [['2025-06-01', 1200]], 'the older history stays'); assert.strictEqual(l.materials[0].date, '2026-12-29');
l = mine();
const snap = L.priceSnap(l);
L.mergePriceLib(l, read([HEAD, ['cement opc', 'QTL', 2000, 'KG', 100], ['New', 'M3', 7, '', '']]), true, '2026-12-29');
assert.strictEqual(l.materials.length, 2, 'replace: entries not in the file go');
assert.strictEqual(l.materials[0].id, 11, 'replace: the analyses stay tied'); assert.strictEqual(l.materials[0].alias, 'Portland');
L.recordPriceHistory(snap, l); assert.deepStrictEqual(l.materials[0].hist, [['2026-01-05', 1500], ['2025-06-01', 1200]]);
const tied = [L.sanitizeAnalysis({ itemId: 1, output: 1, mats: [{ desc: 'Cement OPC', unit: 'KG', qty: 1, price: 15, ref: 11 }] })];
assert.strictEqual(L.propagatePrice(tied, 'materials', l.materials[0]).lines, 1); near(tied[0].mats[0].price, 20, 'pushed after a replace');
l = mine(); L.mergePriceLib(l, read([['Description', 'Price unit', 'List price'], ['Cement OPC', 'Qtl', 1800]]), false, '2026-12-29');
near(L.matUnitPrice(l.materials[0]), 18, 'a list that states no conversion keeps yours');

/* 4: price per quintal, line in kg */
const cem = tpl({ name: 'c', unit: 'M3', output: 10, mats: [{ desc: 'Cement', unit: 'KG', qty: 300, price: 12 }] });
const q = lib({ materials: [{ id: 5, desc: 'Cement', pUnit: 'QTL', price: 1200 }] });
let a = L.analysisFromTemplate(cem, 1, q); near(a.mats[0].price, 12, 'quintal to kg');
a.mats[0].price = 1; L.refreshAnalyses([a], q); near(a.mats[0].price, 12, 'refresh converts');
a.mats[0].price = 1; L.propagatePrice([a], 'materials', q.materials[0]); near(a.mats[0].price, 12, 'push converts');
near(L.linePrice(L.sanitizeMat({ desc: 'x', pUnit: 'KG', price: 90 }), 'ton'), 90000, 'kg to ton');
near(L.linePrice(L.sanitizeMat({ desc: 'x', pUnit: 'QTL', aUnit: 'KG', conv: 100, price: 1200 }), 'KG'), 12, 'a stated conversion is not converted twice');
near(L.linePrice(L.sanitizeMat({ desc: 'x', pUnit: 'QTL', conv: 100, price: 1200 }), 'KG'), 12, 'nor one without its unit');
assert.strictEqual(L.unitClashes(a, q).length, 0);
const m3 = lib({ materials: [{ id: 5, desc: 'Cement', pUnit: 'M3', price: 1200 }] });
assert.strictEqual(L.unitClashes(L.analysisFromTemplate(cem, 1, m3), m3).length, 1, 'other units are warned about');

/* 5: transport above 100% */
const sand = L.priceLibFromSheets([{ name: 'Material Cost', rows: [['It no', 'Material', 'Unit', 'Material cost at supply', 'Loading unloading and transport', 'Total cost'], ['1', 'Sand', 'm3', 300, 450, 750]] }]);
near(L.matUnitPrice(sand.materials[0]), 750, 'sand with transport');

/* 6: the output of a norm is for the unit of the item */
const out = (d, u) => S.normOf(L.sanitizeBoqItem({ id: 1, desc: d, unit: u, qty: 1, rate: 0 }), '').out;
assert(out('HCB wall 20cm thick', 'M2') > 0); assert.strictEqual(out('HCB wall 20cm thick', 'M3'), 0, 'm² per day is not m³ per day');
assert(out('Bulk excavation', 'M3') > 0); assert.strictEqual(out('Bulk excavation', 'M2'), 0);
assert.strictEqual(out('Bulk excavation in ordinary soil', 'PCS'), 0); assert(out('Reinforced concrete C-25 in slab 15cm thick', 'M2') > out('Reinforced concrete C-25 in slab', 'M3'));
near(out('Backfill with selected material 20cm thick', 'M2') / S.templateById('et007').per['M³'], 5, 'thickness converts m³ to m²');

/* 7, 8, 9: analyses saved to the library */
const std = lib({});
a = L.sanitizeAnalysis({ itemId: 1, output: 10, overhead: 0.05, profit: 0.05, mats: [{ desc: 'a', qty: 1, price: 100 }] });
let t = Object.assign(L.templateFromAnalysis(a, { desc: 'q', unit: 'M' }, std), { id: 3 });
near(L.analysisUpdated(a, t, std).after, 110, 'own overhead and profit are saved');
delete t.overhead; delete t.profit; t = tpl(t); near(L.analysisUpdated(a, t, std).after, 110, 'and kept when the saved analysis has none');
const usual = L.sanitizeAnalysis({ itemId: 1, output: 1, mats: [{ desc: 'a', qty: 1, price: 100 }] });
assert.strictEqual(L.templateFromAnalysis(usual, { desc: 'q', unit: 'M' }, std).overhead, null, 'the usual ones follow the price library');
const door = tpl({ name: 'Metal door - fixing', unit: 'M2', output: 10, mats: [{ desc: 'Door', unit: 'M2', qty: 1, price: 100 }] });
a = L.analysisFromTemplate(door, 1, std, 2);
let u = L.analysisUpdated(a, Object.assign(L.templateFromAnalysis(a, { desc: 'Door', unit: 'PCS' }, std), { id: 9 }), std);
near(u.after, u.before, 'the size of the door is counted once'); assert.strictEqual(u.an.area, 2);
near(L.analysisUpdated(a, Object.assign(door, { id: 8 }), std).after, u.before, 'a library analysis per m² still uses the size');
a = L.analysisFromTemplate(cem, 1, lib({ materials: [{ desc: 'Cement', pUnit: 'KG' }] })); near(a.mats[0].price, 12, 'an entry with no price does not hide a known price');

/* 10, 11: overhead and profit in a workbook */
const mk = row => L.priceLibFromSheets([{ name: 'r', rows: [row] }]).markup;
assert.deepStrictEqual(mk(['Overhead and profit (25%)', '', '', 345.6]), { overhead: 0.125, profit: 0.125 });
assert.strictEqual(mk(['Overhead and profit', '', 345.6]), null, 'an amount is not a percentage');
assert.deepStrictEqual(mk(['Overhead + profit', 0.22]), { overhead: 0.11, profit: 0.11 }); assert.deepStrictEqual(mk(['Overhead + profit', 20]), { overhead: 0.1, profit: 0.1 });
const label = 'Overhead + profit (% of direct cost): overhead 5% + profit 15%';
assert.deepStrictEqual(mk([label, '', 0.2]), { overhead: 0.05, profit: 0.15 }); assert.deepStrictEqual(mk([label, '', 0.4]), { overhead: 0.1, profit: 0.3 }, 'the total typed in the sheet wins');

/* 12: Excel: converted price stays a live link, no output is not OK; the split comes back */
const book = (an, pl) => X.build({ design: { boq: [L.sanitizeBoqItem({ id: 1, desc: 'q', unit: 'M3', qty: 1, rate: 1 })], analyses: [an] } }, pl, [], true).sheets;
const cells = sh => [].concat.apply([], sh.rows.map(r => r || [])).filter(Boolean);
let sh = book(L.analysisFromTemplate(cem, 1, q), q);
assert(cells(sh[0]).some(c => c.f === 'Materials!$G$5/100' && Math.abs(c.v - 12) < 1e-9));
sh = book(L.sanitizeAnalysis({ itemId: 1, output: 0, mats: [{ desc: 'a', qty: 1, price: 5 }] }), std);
assert(cells(sh[0]).some(c => c.v === 'INCOMPLETE - no daily output')); assert(!cells(sh[0]).some(c => c.v === 'OK'));
const own = lib({ overhead: 0.05, profit: 0.15 });
sh = book(L.sanitizeAnalysis({ itemId: 1, output: 1, mats: [{ desc: 'a', qty: 1, price: 5 }] }), own);
const back = L.priceLibFromSheets(sh.map(s => ({ name: s.name, rows: s.rows.map(r => (r || []).map(c => c && typeof c === 'object' ? (c.v == null ? '' : c.v) : c == null ? '' : c)) })));
assert.deepStrictEqual(back.markup, { overhead: 0.05, profit: 0.15 }, 'export and import give the same split');

/* 13: an analysis of a deleted item does not count; class A is not class B */
const an = id => ({ itemId: id, output: 1, mats: [{ desc: 'x', qty: 1, price: 2 }] }), row = id => ({ id, desc: 'a', unit: 'M', qty: 1, rate: 1 });
const step = ids => L.designSteps({ design: L.sanitizeDesign({ boq: [row(1), row(2)], analyses: ids.map(an) }) }).rates;
assert.strictEqual(step([1, 99]), 'progress'); assert.strictEqual(step([99]), 'empty'); assert.strictEqual(step([1, 2, 99]), 'complete');
const B = [L.sanitizeMat({ desc: 'Hollow concrete block class B 20cm', price: 9 })];
assert.strictEqual(L.libFind(B, 'desc', 'Hollow concrete block class A 20cm'), null); assert(L.libFind(B, 'desc', 'Hollow concrete block 20cm class B')); assert(L.libFind(B, 'desc', 'Hollow concrete block 20cm'));
/* a hand-typed label may put profit first; other spellings of quintal and ton are converted */
const rev = read([['profit 15% + overhead 5%', 0.2]]);
assert.strictEqual(rev.profit, 0.2); assert.deepStrictEqual(rev.markup, { overhead: 0.05, profit: 0.15 });
near(read([['Profit 10% and overhead 8%', '']]).profit, 0.18, 'both added');
['quintals'].forEach(u => near(L.linePrice(L.sanitizeMat({ desc: 'c', pUnit: u, price: 2000 }), 'kg'), 20, u));
['tonnes', 'MT'].forEach(u => near(L.linePrice(L.sanitizeMat({ desc: 'c', pUnit: u, price: 2000 }), 'kg'), 2, u));
console.log('rate analysis fixes ok');
