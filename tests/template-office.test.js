/* Run: node tests/template-office.test.js. The Administration building template (five buildings, one section each) is well formed, makes a BoQ with blocks, and the importer reads unpriced BoQs. */
var assert = require('assert'), L = require('../web/logic.js'), O = require('../web/template-office.js').office;
var secIds = {}; O.sections.forEach(function (s) { secIds[s[0]] = 1; });
assert.strictEqual(O.sections.length, 5, 'one section per building');
assert.strictEqual(O.blocks, true);
var UNITS = { 'Nº': 1, 'M²': 1, 'M': 1, 'M³': 1, 'KG': 1, 'LS': 1 };
O.rows.forEach(function (r, i) {
  assert('inlgs'.indexOf(r[0]) >= 0 && r[0].length === 1, 'kind of row ' + i);
  assert(secIds[r[5]], 'section of row ' + i);
  if (r[0] === 'i') { assert(UNITS[r[3]], 'unit of row ' + i + ': ' + r[3]); assert(r[2].length > 3, 'description of row ' + i); }
  assert(!/\bditto/i.test(r[2]), 'Ditto written out in row ' + i);
});
var items = O.rows.filter(function (r) { return r[0] === 'i'; });
assert(items.length > 250 && items.length < 400, 'items: ' + items.length);
O.sections.forEach(function (s) { assert(items.filter(function (r) { return r[5] === s[0]; }).length > 30, 'items in ' + s[0]); });
var rows = L.boqFromTemplate(O, { items: O.rows.map(function (r) { return r[0] === 'i'; }), blocks: true });
assert.strictEqual(rows.filter(function (i) { return i.unit; }).length, items.length, 'every item reaches the BoQ');
assert(rows.every(function (i) { return !i.unit || i.qty === 0; }), 'quantities start empty');
var bl = L.templateBlocks(O, rows);
assert.strictEqual(bl.length, 5, 'five blocks');

/* an unpriced BoQ (no rate column) and a header split over two rows are read */
var un = L.boqFromRows([['Item', 'Description', 'Unit', 'Quantity'], ['1.1', 'Bulk excavation in ordinary soil', 'm3', 40], ['1.2', 'Fill around footing', 'm3', 20], ['1.3', 'Hardcore', 'm2', 10]]);
assert.ok(un && un.counts.row === 3, 'rows without a rate column');
var two = L.boqFromRows([['Item', 'Description', 'Unit', '', 'Rate'], ['', '', '', 'CONTRACT QUANTITY', '', 'AMOUNT'], ['1.1', 'Clearing of the site', 'M2', 49], ['1.2', 'Bulk excavation', 'M3', 49]]);
assert.ok(two && two.counts.row + two.counts.item === 2, 'a header over two rows: ' + JSON.stringify(two && two.counts));
console.log('ok   office template');
