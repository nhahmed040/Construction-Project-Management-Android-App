/* Run: node tests/library-matching.test.js */
var assert = require('assert'); global.window = global;
var L = require('../web/logic.js');
var lib = L.sanitizePriceLib(null);
lib.materials = [L.sanitizeMat({ desc: 'Cement PPC', pUnit: 'Qtl', aUnit: 'kg', conv: 100, price: 1400 }), L.sanitizeMat({ desc: 'Sand', pUnit: 'm3', aUnit: 'm3', conv: 1, price: 900 }), L.sanitizeMat({ desc: 'Cement OPC', pUnit: 'Qtl', aUnit: 'kg', conv: 100, price: 0 })];
lib.labour = [L.sanitizeLab({ trade: 'Assistant Mason', wage: 500 })];
var sg = L.suggestLib('materials', 'Cement (PPC) Portland Pozzolana', lib, 3);
assert.strictEqual(sg[0].entry.desc, 'Cement PPC');                       // closest priced entry first
assert.ok(!sg.some(function (x) { return x.entry.desc === 'Cement OPC'; })); // unpriced entries are not offered
assert.strictEqual(L.suggestLib('materials', 'Zebra paint', lib, 3).length, 0);
var an = [{ id: 1, itemId: 1, overhead: 0, profit: 0, output: 10, mats: [{ id: 'a', desc: 'Cement (PPC) Portland Pozzolana', unit: 'kg', qty: 5, price: 0 }, { id: 'b', desc: 'Sand', unit: 'm3', qty: 1, price: 0 }], labs: [], eqps: [] },
  { id: 2, itemId: 2, overhead: 0, profit: 0, output: 10, mats: [{ id: 'c', desc: 'cement (ppc) portland pozzolana ', unit: 'kg', qty: 3, price: 0 }], labs: [], eqps: [] }];
var n = L.linkLines(an, 'materials', 'Cement (PPC) Portland Pozzolana', sg[0].entry, lib);
assert.strictEqual(n, 2);                                                  // both lines, whatever the case
assert.strictEqual(an[0].mats[0].ref, sg[0].entry.id);
assert.ok(an[0].mats[0].price > 0);                                        // price taken from the library (per kg)
assert.ok(Math.abs(an[0].mats[0].price - 14) < 0.01);
assert.strictEqual(an[0].mats[1].price, 0);                                // other lines are not touched by the link

/* 1. a tied name is remembered: the next analysis finds the entry by itself, and a new price list keeps it */
assert.strictEqual(sg[0].entry.alias, 'Cement (PPC) Portland Pozzolana');
assert.strictEqual(L.libFind(lib.materials, 'desc', 'cement (ppc) portland pozzolana').desc, 'Cement PPC');
var again = L.sanitizeMat(Object.assign({}, sg[0].entry));
assert.strictEqual(again.alias, 'Cement (PPC) Portland Pozzolana');   // survives sanitising (saving and loading)
L.linkLines(an, 'materials', 'Cement (PPC) Portland Pozzolana', sg[0].entry, lib);
assert.strictEqual(sg[0].entry.alias.split(';').length, 1);          // not added twice
/* 2. units: a price per quintal is offered for a per-kg line (aUnit kg), a per-bag one is flagged */
lib.materials.push(L.sanitizeMat({ desc: 'Cement bag PPC', pUnit: 'Bag', aUnit: 'bag', conv: 1, price: 800 }));
var s2 = L.suggestLib('materials', 'Cement PPC bag', lib, 3, 'kg');
assert.ok(s2.some(function (x) { return x.entry.desc === 'Cement bag PPC' && x.unitOk === false; }));
assert.strictEqual(L.unitFit('M³', { aUnit: 'm3' }, 'materials'), true);
assert.strictEqual(L.unitFit('kg', { pUnit: 'Qtl' }, 'materials'), true);   // converted: 1 quintal = 100 kg
assert.strictEqual(L.unitFit('kg', { pUnit: 'M3' }, 'materials'), false);
assert.strictEqual(L.unitFit('kg', { pUnit: '' }, 'materials'), null);
assert.strictEqual(L.unitFit('day', { rental: 5 }, 'equipment'), null);
/* 3. bulk: only close matches in the same unit */
var miss = [{ kind: 'materials', name: 'Cement PPC bag', unit: 'kg', count: 3, entry: null }, { kind: 'materials', name: 'Cement PPC', unit: 'kg', count: 2, entry: null }, { kind: 'materials', name: 'Zebra paint', unit: 'lit', count: 1, entry: null }];
var bl = L.bulkLinks(miss, lib, 0.8);
assert.ok(bl.every(function (b) { return b.name !== 'Zebra paint'; }));
assert.ok(bl.every(function (b) { return b.entry.desc !== 'Cement bag PPC'; }));   // wrong unit: not in the bulk list
/* labour and equipment remember names too */
var mason = lib.labour[0], an2 = [{ id: 3, itemId: 3, overhead: 0, profit: 0, output: 10, mats: [], labs: [{ id: 'l', trade: 'Mason Assistant', no: 1, uf: 1, wage: 0 }], eqps: [] }];
assert.strictEqual(L.linkLines(an2, 'labour', 'Mason Assistant', mason, lib), 1);
assert.strictEqual(an2[0].labs[0].wage, 500);
assert.strictEqual(L.libFind(lib.labour, 'trade', 'mason assistant').trade, 'Assistant Mason');
console.log('library matching checks passed');
