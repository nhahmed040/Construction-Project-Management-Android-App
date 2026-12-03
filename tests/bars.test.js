'use strict';
var assert = require('assert');
var C = require('../web/bars-core.js'), BX = require('../web/bars-excel.js'), L = require('../web/logic.js'), E = require('../web/excel.js');
var CS = require('../web/sync.js');

/* expressions typed like in the workbook */
assert.strictEqual(C.evalExpr('10.65+12+10.6'), 33.25);
assert.strictEqual(C.evalExpr('0.25+0.3+1.85+0.3+0.75'), 3.45);
assert.ok(Math.abs(C.evalExpr('6.8/0.2') - 34) < 1e-9);
assert.ok(isNaN(C.evalExpr('2;alert(1)')) && isNaN(C.evalExpr('')) && isNaN(C.evalExpr('1/0')));
/* FP1 of the Sub-Str sheet: ø10, 2.4 m, 20 each, 20 members = 960 m x 0.617 */
var fp = C.calc({ len: '2.4', each: '20', mem: '20', dia: 10 });
assert.ok(Math.abs(fp.length - 960) < 1e-9 && Math.abs(fp.kg - 592.32) < 1e-6, 'FP1 weight ' + JSON.stringify(fp));
assert.strictEqual(C.unitFactor('Ton'), 0.001); assert.strictEqual(C.unitFactor('Qtl'), 0.01); assert.strictEqual(C.unitFactor('kg'), 1); assert.strictEqual(C.unitFactor('m2'), null);
console.log('ok   bar schedule: expressions and weights');

/* the steel items of the BoQ: part = the heading above ("A. Substructure"), diameter = the number in the text */
var ix0 = C.index({ boq: [{ id: 1, kind: 'group', desc: 'A. Substructure' }, { id: 2, desc: 'Steel', qty: 0, rate: 0 }, { id: 3, no: 'a', desc: 'a. Ø8mm plain bars', unit: 'kg', qty: 10, rate: 5 }, { id: 4, desc: 'C-25 concrete', unit: 'M3', qty: 10, rate: 5 }] });
assert.strictEqual(ix0.items.length, 1); assert.strictEqual(ix0.items[0].dia, 8); assert.strictEqual(ix0.items[0].part, 'substructure');
console.log('ok   bar schedule: steel items by heading and diameter');

function line(id, part, group, mark, dia, len, each, mem, date, applied) {
  var c = C.calc({ len: len, each: each, mem: mem, dia: dia });
  return { id: id, itemId: '', part: part, itemNo: '', desc: '', boqUnit: '', group: group, mark: mark, bno: '', shape: '', dia: dia, len: len, each: each, mem: mem, kg: Math.round(c.kg * 10000) / 10000, date: date, by: '', name: '', applied: applied || '', created: 0 };
}
var bars = [
  line(1, 'substructure', 'Footing pad', 'FP1', 10, '2.4', '20', '20', '2026-12-10'),
  line(2, 'substructure', 'Foundation Column', 'Type C1', 12, '0.25+0.3+1.85+0.3+0.75', '4', '20', '2026-12-10'),
  line(3, 'substructure', 'Foundation Column', 'stirrups', 8, '0.7', '12', '20', '2026-12-10'),
  line(4, 'super structure', 'Gutter', 'Panel horizontal', 8, '16.2', '6.8/0.2', '1', '2026-12-18'),
  line(5, 'substructure', 'Mesh', 'Panel', 16, '5', '2', '1', '2026-12-18')            // no ø16 item in the BoQ
];
function kgOf(ids) { return bars.filter(function (b) { return ids.indexOf(b.id) >= 0; }).reduce(function (s, b) { return s + b.kg; }, 0); }
var boq = [
  { id: 1, kind: 'group', desc: 'A. Substructure' },
  { id: 2, no: '2.4', desc: 'Steel reinforcement according to structural drawing', unit: '', qty: 0, rate: 0 },
  { id: 3, no: 'b', desc: 'b. Ø8mm', unit: 'kg', qty: 1000, rate: 50 },
  { id: 4, no: 'c', desc: 'c.Ø10mm', unit: 'kg', qty: 1000, rate: 50 },
  { id: 5, no: 'd', desc: 'd. Ø12mm', unit: 'Ton', qty: 2, rate: 50000 },
  { id: 6, kind: 'sum', desc: 'Total carried to summary' },
  { id: 7, kind: 'group', desc: 'B. Super structure' },
  { id: 8, no: 'a', desc: 'a. Ø8mm plain bars', unit: 'Kg', qty: 1000, rate: 50 }
];
var done3 = Math.round((bars[2].kg) * 1e6) / 1e6;
var p = L.sanitizeProject({ name: 'PP', location: 'Kune', client: 'Woreda', contractor: 'Obsan', boqLines: 2, contractSum: 100000, vat: 15, boq: boq,
  certs: [{ id: 11, no: 'IPC-1', date: '2026-12-12', gross: 1, snap: { 3: bars[2].kg, 4: bars[0].kg, 5: Math.round(bars[1].kg * 0.001 * 1e6) / 1e6 } }, { id: 12, no: 'IPC-2', date: '2026-12-20', gross: 1, snap: { 3: bars[2].kg, 4: bars[0].kg, 5: Math.round(bars[1].kg * 0.001 * 1e6) / 1e6, 8: bars[3].kg } }],
  bars: bars }, 1);
p.boq.forEach(function (it) { if (it.id === 3) it.done = bars[2].kg; if (it.id === 4) it.done = bars[0].kg; if (it.id === 5) it.done = Math.round(bars[1].kg * 0.001 * 1e6) / 1e6; if (it.id === 8) it.done = bars[3].kg; });
assert.strictEqual(p.bars.length, 5, 'bar lines survive sanitizing'); assert.strictEqual(p.bars[0].part, 'substructure');
assert.strictEqual(L.sanitizeBar({ itemId: 1, kg: 'x', dia: 10 }), null);
var old = L.sanitizeBar({ itemId: '3', kg: 5, dia: 8 }); assert.ok(!('part' in old), 'older lines have no part');

/* each line goes to the item of its part and diameter */
var ix = C.index(p);
assert.deepStrictEqual(ix.parts.map(function (x) { return x.label; }), ['Substructure', 'Super structure']);
assert.strictEqual(C.keyOfLine(ix, bars[0]), '4'); assert.strictEqual(C.keyOfLine(ix, bars[1]), '5'); assert.strictEqual(C.keyOfLine(ix, bars[2]), '3');
assert.strictEqual(C.keyOfLine(ix, bars[3]), '8', 'ø8 of the super structure goes to its own item'); assert.strictEqual(C.keyOfLine(ix, bars[4]), '', 'no item for ø16');
assert.strictEqual(C.keyOfLine(ix, { itemId: '3', dia: 8 }), '3', 'older line keeps its item');
assert.strictEqual(C.partOfLine(ix, { itemId: '8', dia: 8 }), 'super structure');
var tt = C.totals(p); assert.ok(Math.abs(tt['3'] - bars[2].kg) < 0.01 && Math.abs(tt['8'] - bars[3].kg) < 0.01 && !tt['']);

/* sharing: key r<id>, progress rights */
var recs = L.projectRecords(p);
assert.ok(recs.r1 && recs.r4, 'bar lines are records');
assert.ok(L.roleCanWrite('site', 'r1') && L.roleCanWrite('supervisor', 'r1') && !L.roleCanWrite('accountant', 'r1') && !L.roleCanWrite('view', 'r1'), 'role rights');
var back = L.applyProjectRecords(JSON.parse(JSON.stringify(p)), recs, '');
assert.strictEqual((back.bars || p.bars).length, 5);
var rules = JSON.stringify(CS.RULES); assert.ok(rules.indexOf('[gqtr][0-9]+') > 0, 'rules accept r records');

/* sheets: one per part of the building */
var sh = BX.sheets(p, p.bars);
assert.deepStrictEqual(sh.map(function (x) { return x.name; }), ['Bar Schedule Sub-Str', 'Bar Schedule Sup Str']);
var flat = JSON.stringify(sh[0].def.rows), flat2 = JSON.stringify(sh[1].def.rows);
['SUB STRUCTURE BAR SCHEDULE', 'Footing pad', 'Foundation Column', 'Total Length (m)', 'Weight (Kg/m)', 'Total Weight in Kg', 'ømm', 'Total No Of Bars', 'contractor____', 'supervisor____'].forEach(function (t) { assert.ok(flat.indexOf(t) >= 0, 'sheet has ' + t); });
assert.ok(flat2.indexOf('SUPER STRUCTURE BAR SCHEDULE') > 0 && flat2.indexOf('Gutter') > 0 && flat2.indexOf('Footing pad') < 0, 'super structure sheet');
assert.ok(flat.indexOf('PRODUCT(G') > 0 && flat.indexOf('IF($E') > 0 && flat.indexOf('0.25+0.3+1.85+0.3+0.75') > 0, 'live formulas');
assert.ok(Math.abs(sh[0].kg - kgOf([1, 2, 3, 5])) < 0.01 && Math.abs(sh[1].kg - bars[3].kg) < 0.01, 'sheet totals');
assert.ok(sh[0].cells[8] && sh[0].cells[10] && sh[0].cells[12] && /^[A-Z]+\d+$/.test(sh[0].cells[12].cell), 'a Total Weight cell per diameter');

/* certificate workbook: the Take Off Sheet has the steel block linked to the bar sheets, the BoQ links to it */
var w2 = E.certificateWorkbook(p, 12), n2 = w2.sheets.map(function (x) { return x.name; });
assert.ok(n2.indexOf('Take Off Sheet') >= 0 && n2.indexOf('Bar Schedule Sup Str') >= 0, 'certificate sheets: ' + n2);
assert.ok(JSON.stringify(w2.sheets.filter(function (x) { return x.name === 'Bar Schedule Sub-Str'; })[0].rows).indexOf('Footing pad') < 0, 'IPC-2 holds only its own payment');
var tk = w2.sheets.filter(function (x) { return x.name === 'Take Off Sheet'; })[0], tkf = JSON.stringify(tk.rows);
assert.ok(tkf.indexOf('Steel reinforcement bar') > 0 && tkf.indexOf('refer bar bending schedule for Sup-Str.') > 0 && /'Bar Schedule Sup Str'!K\d+/.test(tkf), 'steel block in the Take Off Sheet');
var boq2 = w2.sheets.filter(function (x) { return x.name === 'BOQ'; })[0], cur8 = null;
boq2.rows.forEach(function (r) { if (r && r[1] && r[1].v === 'a. Ø8mm plain bars') cur8 = r[7]; });
assert.ok(cur8 && /^'Take Off Sheet'!D\d+$/.test(cur8.f), 'BoQ current quantity linked to the Take Off row: ' + JSON.stringify(cur8));
var w1 = E.certificateWorkbook(p, 11), n1 = w1.sheets.map(function (x) { return x.name; });
assert.ok(n1.indexOf('Bar Schedule Sub-Str') >= 0 && n1.indexOf('Bar Schedule Sup Str') < 0, 'IPC-1: ' + n1);
var tk1 = JSON.stringify(w1.sheets.filter(function (x) { return x.name === 'Take Off Sheet'; })[0].rows);
assert.ok(tk1.indexOf("'Bar Schedule Sub-Str'!K") > 0 && tk1.indexOf("'Bar Schedule Sub-Str'!L") > 0 && tk1.indexOf("'Bar Schedule Sub-Str'!M") > 0 && tk1.indexOf('*0.001') > 0 && tk1.indexOf('no BoQ item') < 0, 'IPC-1 steel rows, tonnes for the Ton item');
var wb = E.boqWorkbook(p); var nb = wb.sheets.map(function (x) { return x.name; });
assert.ok(nb.indexOf('Bar Schedule Sub-Str') >= 0 && nb.indexOf('Bar Schedule Sup Str') >= 0, 'Summary+BOQ has the whole bar schedule: ' + nb);
console.log('ok   bar schedule: sharing, Excel sheets and certificate link');
