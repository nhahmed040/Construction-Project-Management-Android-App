/* Run: node tests/quarterly-prices.test.js. Quarterly price list: quarter tag, comparison with the last list, quarter due. */
global.window = global;
var assert = require('assert'), L = require('../web/logic.js');
var sheets = [
  { name: 'Info', rows: [['Quarter', '1st Quarter 2019'], ['Price date', '2026-09-11'], ['Source', 'Authority']] },
  { name: 'Materials', rows: [['Description', 'Price unit', 'List price', 'VAT incl. %'], ['Cement OPC', 'Qtl', 1500, 15], ['Sand', 'm3', 1200, 15], ['New item', 'm3', 10, 15]] },
  { name: 'Labour', rows: [['Trade', 'Daily wage', 'Hourly cost'], ['Mason', 1496, 187]] },
  { name: 'Equipment', rows: [['Equipment', 'Daily rental'], ['Dozer', 80000]] }
];
var got = L.priceLibFromSheets(sheets);
assert.strictEqual(got.info.label, '1st Quarter 2019'); assert.strictEqual(got.info.date, '2026-09-11');
assert.strictEqual(got.materials.length, 3); assert(got.materials.every(function (m) { return m.qtr === '1st Quarter 2019' && m.date === '2026-09-11'; }));
assert.strictEqual(got.labour[0].wage, 1496); assert.strictEqual(got.equipment[0].qtr, '1st Quarter 2019');
var lib = L.sanitizePriceLib(null);
lib.materials = [L.sanitizeMat({ desc: 'Cement OPC', pUnit: 'Qtl', price: 1400, vat: 15 }), L.sanitizeMat({ desc: 'Sand', price: 1200, vat: 15 })];
lib.labour = [L.sanitizeLab({ trade: 'Mason', wage: 1000 })];
var pc = L.priceChanges(lib, got);
assert.strictEqual(pc.up, 2); assert.strictEqual(pc.down, 0); assert.strictEqual(pc.same, 1); assert.strictEqual(pc.added, 2);
assert(Math.abs(pc.top[0].pct - 49.6) < 0.1 && pc.top[0].name === 'Mason');
lib.lastImport = L.sanitizeLastImport({ label: got.info.label, date: got.info.date, count: pc.count, added: pc.added, up: pc.up, down: pc.down, same: pc.same, avg: pc.avg, top: pc.top });
var re = L.sanitizePriceLib(JSON.parse(JSON.stringify(lib)));
assert.strictEqual(re.lastImport.label, '1st Quarter 2019'); assert.strictEqual(re.lastImport.top.length, 2);
assert.strictEqual(L.quarterDue(re, '2026-11-30'), null);
assert.strictEqual(L.quarterDue(re, '2026-12-11').months, 3);
assert.strictEqual(L.quarterDue(L.sanitizePriceLib(null), '2030-01-01'), null);
var m = L.sanitizeMat({ desc: 'x', qtr: '2nd Quarter 2019' }); assert.strictEqual(m.qtr, '2nd Quarter 2019');
console.log('quarterly-prices ok');
