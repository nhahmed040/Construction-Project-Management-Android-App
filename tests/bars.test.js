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

function line(id, group, mark, dia, len, each, mem, date, applied) {
  var c = C.calc({ len: len, each: each, mem: mem, dia: dia });
  return { id: id, itemId: '7', itemNo: '7', desc: 'Reinforcement bar', boqUnit: 'Ton', group: group, mark: mark, bno: '', shape: '', dia: dia, len: len, each: each, mem: mem, kg: Math.round(c.kg * 10000) / 10000, date: date, by: '', name: '', applied: applied || '', created: 0 };
}
var bars = [
  line(1, 'Footing pad', 'FP1', 10, '2.4', '20', '20', '2026-12-10'),
  line(2, 'Foundation Column', 'Type C1', 12, '0.25+0.3+1.85+0.3+0.75', '4', '20', '2026-12-10'),
  line(3, 'Foundation Column', 'stirrups', 8, '0.7', '12', '20', '2026-12-10'),
  line(4, 'Ground Floor Mesh', 'Panel horizontal', 8, '16.2', '6.8/0.2', '1', '2026-12-18')
];
var kg = bars.reduce(function (s, b) { return s + b.kg; }, 0);
var p = L.sanitizeProject({ name: 'PP', location: 'Kune', client: 'Woreda', contractor: 'Obsan', boqLines: 2, contractSum: 100000, vat: 15,
  boq: [{ id: 7, no: '7', desc: 'Reinforcement bar', unit: 'Ton', qty: 10, rate: 1000, done: Math.round(kg * 0.001 * 1e6) / 1e6 }],
  certs: [{ id: 11, no: 'IPC-1', date: '2026-12-12', gross: 1, snap: { 7: Math.round((bars[0].kg + bars[1].kg + bars[2].kg) * 0.001 * 1e6) / 1e6 } }, { id: 12, no: 'IPC-2', date: '2026-12-20', gross: 1, snap: { 7: Math.round(kg * 0.001 * 1e6) / 1e6 } }],
  bars: bars }, 1);
assert.strictEqual(p.bars.length, 4, 'bar lines survive sanitizing');
assert.strictEqual(L.sanitizeBar({ itemId: 1, kg: 'x', dia: 10 }), null);

/* sharing: key r<id>, progress rights */
var recs = L.projectRecords(p);
assert.ok(recs.r1 && recs.r4, 'bar lines are records');
assert.ok(L.roleCanWrite('site', 'r1') && L.roleCanWrite('supervisor', 'r1') && !L.roleCanWrite('accountant', 'r1') && !L.roleCanWrite('view', 'r1'), 'role rights');
var back = L.applyProjectRecords(JSON.parse(JSON.stringify(p)), recs, '');
assert.strictEqual((back.bars || p.bars).length, 4);
var rules = JSON.stringify(CS.RULES); assert.ok(rules.indexOf('[gqtr][0-9]+') > 0, 'rules accept r records');

/* sheets */
var sh = BX.sheets(p, p.bars);
assert.strictEqual(sh.length, 1); assert.strictEqual(sh[0].name, 'Bar Schedule');
var flat = JSON.stringify(sh[0].def.rows);
['Footing pad', 'Foundation Column', 'Ground Floor Mesh', 'Total Length (m)', 'Weight (Kg/m)', 'Total Weight in Kg', 'ømm', 'Total No Of Bars', 'contractor____', 'supervisor____'].forEach(function (t) { assert.ok(flat.indexOf(t) >= 0, 'sheet has ' + t); });
assert.ok(flat.indexOf('PRODUCT(G') > 0 && flat.indexOf('IF($E') > 0 && flat.indexOf('0.25+0.3+1.85+0.3+0.75') > 0 && flat.indexOf('6.8/0.2') > 0, 'live formulas');
assert.ok(Math.abs(sh[0].kg - kg) < 0.01, 'sheet total kg');

/* certificate workbook: only lines up to the certificate date, current quantity linked to the sheet */
var w2 = E.certificateWorkbook(p, 12), n2 = w2.sheets.map(function (s) { return s.name; });
assert.ok(n2.indexOf('Bar Schedule') >= 0, 'certificate has the bar schedule: ' + n2);
var boq = w2.sheets.filter(function (s) { return s.name === 'BOQ'; })[0], cur = null;
boq.rows.forEach(function (r) { if (r && r[0] && r[0].v === '7') cur = r[7]; });
assert.ok(cur && /^'Bar Schedule'!J\d+\*0\.001$/.test(cur.f), 'current quantity linked: ' + JSON.stringify(cur));
var w1 = E.certificateWorkbook(p, 11), s1 = w1.sheets.filter(function (s) { return s.name === 'Bar Schedule'; })[0];
assert.ok(s1 && JSON.stringify(s1.rows).indexOf('Ground Floor Mesh') < 0, 'IPC-1 does not show lines of later dates');
assert.ok(JSON.stringify(w2.sheets.filter(function (s) { return s.name === 'Bar Schedule'; })[0].rows).indexOf('Footing pad') < 0, 'IPC-2 shows only its own payment');
var wb = E.boqWorkbook(p); assert.ok(wb.sheets.some(function (s) { return s.name === 'Bar Schedule'; }), 'Summary+BOQ has the whole bar schedule');
console.log('ok   bar schedule: sharing, Excel sheet and certificate link');
