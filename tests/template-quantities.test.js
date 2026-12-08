/* Run: node tests/template-quantities.test.js. Starting quantities from the new-project wizard reach the BoQ. */
var assert = require('assert'), L = require('../web/logic.js'), T = require('../web/template-building.js').building;
var picks = T.rows.map(function () { return false; }), qty = {}, ix = [];
T.rows.forEach(function (r, n) { if (r[0] === 'i' && ix.length < 3) { ix.push(n); picks[n] = true; } });
qty[ix[0]] = '12.5'; qty[ix[1]] = 'abc'; qty[ix[2]] = '-4'; qty[ix[0] + 1000000] = '9';
var rows = L.boqFromTemplate(T, { items: picks, qty: qty }), items = rows.filter(function (i) { return i.unit; });
assert.strictEqual(items.length, 3);
assert.strictEqual(items[0].qty, 12.5, 'typed quantity kept');
assert.strictEqual(items[1].qty, 0, 'not a number becomes 0');
assert.strictEqual(items[2].qty, 0, 'negative becomes 0');
var un = T.rows.findIndex(function (r, n) { return r[0] === 'i' && !picks[n]; }); qty[un] = '5';
assert.strictEqual(L.boqFromTemplate(T, { items: picks, qty: qty }).filter(function (i) { return i.unit; }).length, 3, 'unticked item stays out');
assert.strictEqual(L.boqFromTemplate(T, { items: picks }).filter(function (i) { return i.unit; })[0].qty, 0, 'no qty given: 0 as before');
console.log('ok   template quantities');
