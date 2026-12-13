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
console.log('library matching checks passed');
