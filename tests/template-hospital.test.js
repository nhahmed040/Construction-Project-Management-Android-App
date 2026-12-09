/* Run: node tests/template-hospital.test.js. The Primary hospital template is well formed and makes a BoQ. */
var assert = require('assert'), L = require('../web/logic.js'), H = require('../web/template-hospital.js').hospital;
var secIds = {}; H.sections.forEach(function (s) { secIds[s[0]] = 1; });
assert.strictEqual(H.sections.length, 9, 'one section per block');
var UNITS = { 'Nº': 1, 'M²': 1, 'M': 1, 'M³': 1, 'KG': 1 };
H.rows.forEach(function (r, i) {
  assert('inlgs'.indexOf(r[0]) >= 0 && r[0].length === 1 || r[0] === 'g', 'kind of row ' + i);
  assert(secIds[r[5]], 'section of row ' + i);
  if (r[0] === 'i') { assert(UNITS[r[3]], 'unit of row ' + i + ': ' + r[3]); assert(r[2].length > 3, 'description of row ' + i); }
  assert(!/\bditto\b/i.test(r[2]), 'Ditto written out in row ' + i + ': ' + r[2]);
});
var items = H.rows.filter(function (r) { return r[0] === 'i'; });
assert.strictEqual(items.length, 724, '724 items');
var rows = L.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i'; }) });
assert.strictEqual(rows.filter(function (i) { return i.unit; }).length, 724, 'every item reaches the BoQ');
assert(rows.every(function (i) { return !i.unit || i.qty === 0; }), 'quantities start empty');
var one = L.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i' && r[5] === 'gh'; }) });
assert(one.filter(function (i) { return i.unit; }).length > 50 && one.filter(function (i) { return i.unit; }).length < 120, 'a single block');
console.log('ok   hospital template');
