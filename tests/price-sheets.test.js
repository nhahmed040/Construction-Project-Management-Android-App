/* Run: node tests/price-sheets.test.js. Two more price-sheet layouts read into the price library. */
var assert = require('assert'), L = require('../web/logic.js');
/* site sheet: materials left, labour by grade and equipment (hourly rent) right */
var site = [
  ['CEMENT', 'Unit', 'kg', 'price w/out Vat', 'Vat 15%', 'Transportetion', 'Loading and un loading', 'Total', 'Item No.', 'Labour by Grade', ' Daily Cost', 'Indexed Daily Cost', 'Indexed Hourly Cost', 'Remark', 'It No', 'Type of equipment', 'Hourly Rental'],
  [null, null, null, null, null, null, null, null, 1, 'Foreman', 380, null, 47.5, null, 1, 'Excavator ', 1380],
  ['NATIONALPPC', 'Qtl', 100, 520, 0, 10, 10, 540, 3, 'mason', 500, null, 62.5, null, 3, 'Grader', 900],
  ['MASONRY WORKS', 'Unit', null, 0, 0, 0, 0, 0, 11],
  ['Sand', 'M3', 1, 700, 0, 0, 0, 785.7],
  ['hard core', 'm3', 1, 650, 0, 0, 0, 650]
];
var lib = L.priceLibFromSheets([{ name: 'material', rows: site }]);
assert.strictEqual(lib.materials.length, 3, 'materials with a total');
assert.strictEqual(lib.materials[0].price, 540, 'the total is the price');
assert.strictEqual(lib.materials[1].group, 'MASONRY WORKS', 'a row with no total is a group');
assert.deepStrictEqual(lib.labour.map(function (x) { return x.trade + ':' + x.wage; }), ['Foreman:380', 'mason:500']);
assert.deepStrictEqual(lib.equipment.map(function (x) { return x.name + ':' + x.rental; }), ['Excavator:11040', 'Grader:7200'], 'hourly rent x 8 hours');
/* material list */
var ml = L.priceLibFromSheets([{ name: 'Qor', rows: [['Item', 'Material list', 'Unit', 'U.price ', 'load/unload', 'Transprt', 'Total Price', 'Remark'], ['CEMENT'], [null, 'National PPC', 'Qtl', 1427, 10, 70, 1507], [null, 'National OPC', 'Qtl'], ['SAND'], [null, 'River sand', 'm3', 900, 0, 50, 950]] }]);
assert.deepStrictEqual(ml.materials.map(function (x) { return x.desc + ':' + x.price + ':' + x.group; }), ['National PPC:1507:CEMENT', 'River sand:950:SAND'], 'priced rows only, with their group');
console.log('ok   price sheets');
var seen = {}, dup = 0; for (var i = 0; i < 5000; i++) { var id = L.newId(); if (seen[id]) dup++; seen[id] = 1; }
assert.strictEqual(dup, 0, 'ids stay unique when thousands are made at once');
console.log('ok   unique ids');
