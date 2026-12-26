/* Run: node tests/set-norm.test.js - changing the productivity norm of one task after the schedule is generated */
var assert = require('assert');
var L = require('../web/logic.js'), S = require('../web/schedule.js');
var q = L.sanitizeProject({ name: 'T', startDate: '2026-12-01', boqLines: 2, boq: [
  { id: 1, desc: 'Hollow concrete block wall 20 cm', unit: 'M²', qty: 300, rate: 10 },
  { id: 2, desc: 'Plastering to walls', unit: 'M²', qty: 400, rate: 10 }] }, 1);
S.generate(q, {});
var t1 = q.sched.tasks['1'], t2 = q.sched.tasks['2'], d2 = t2.dur, tpl1 = t1.tpl, d1 = t1.dur;
var other = S.NORM_TEMPLATES.filter(function (x) { return x.id !== tpl1 && x.unit === 'M²'; })[0];
assert.ok(other, 'another M² norm exists');
assert.ok(S.setNorm(q, 1, other.id));
assert.strictEqual(q.sched.tasks['1'].tpl, S.templateById(other.id).id, 'norm stored on the task');
assert.ok(q.sched.tasks['1'].dur > 0 && Object.keys(q.sched.tasks['1'].mp).length > 0, 'duration and crew recalculated');
assert.strictEqual(q.sched.tasks['2'].dur, d2, 'other tasks untouched');
S.setNorm(q, 1, tpl1);
assert.strictEqual(q.sched.tasks['1'].dur, d1, 'going back gives the first duration');
assert.ok(S.compute(q).fd, 'schedule still computes');
console.log('set norm ok');

/* a norm chosen by hand is remembered when the schedule is generated again, and through save and sync */
var auto = S.autoNorm(q, q.boq[0]).id;
S.generate(q, { types: { 1: other.id } });
assert.strictEqual(q.sched.tasks['1'].hand, 1); assert.ok(!q.sched.tasks['2'].hand);
q = L.sanitizeProject(JSON.parse(JSON.stringify(q)), 1);
S.generate(q, {});
assert.strictEqual(q.sched.tasks['1'].tpl, other.id, 'the choice survives');
assert.ok(S.preview(q, { force: { 1: true } }).rows[0].hand);
S.generate(q, { types: { 1: 'auto' } });
assert.strictEqual(q.sched.tasks['1'].tpl, auto); assert.ok(!q.sched.tasks['1'].hand, 'back to automatic');
S.setNorm(q, 1, other.id); S.generate(q, {}); assert.strictEqual(q.sched.tasks['1'].tpl, other.id, 'a change on the task itself is remembered too');
S.setNorm(q, 1, 'auto'); assert.strictEqual(q.sched.tasks['1'].tpl, auto); assert.ok(!q.sched.tasks['1'].hand);
var r2 = L.sanitizeProject({ name: 'X', boqLines: 2, boq: [] }, 1); S.setNorm(q, 1, other.id); L.applyProjectRecords(r2, L.projectRecords(q));
assert.strictEqual(r2.sched.tasks['1'].hand, 1, 'synced');
console.log('hand norms ok');

/* the heading rows repeat on every printed page of the BoQ workbook */
var E = require('../web/excel.js'), bw = E.boqWorkbook(q);
bw.sheets.forEach(function (s) { assert.ok(s.printTitles && s.sign, s.name + ': headings repeat, signature line'); });
var bq = bw.sheets.filter(function (s) { return s.name === 'BOQ'; })[0];
assert.strictEqual(bq.rows[bq.printTitles[1] - 1][1].v, 'Description');
console.log('print titles ok');
/* Excel refuses a header or footer of more than 255 characters */
var bytes = Buffer.from(E.toBytes({ sheets: [true, 'line', true].map(function (g, i) { return { name: 'S' + i, cols: [9], rows: [[{ v: 1 }]], sign: g, landscape: i < 2, info: { project: 'P & Q <'.repeat(30), client: 'C'.repeat(90), location: 'L'.repeat(90), contractor: 'K'.repeat(90) } }; }) })).toString('utf8');
var hf = bytes.match(/<odd(Header|Footer)>[^<]*/g);
assert.strictEqual(hf.length, 6);
hf.forEach(function (x) { var y = x.replace(/<[^>]*>/, '').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); assert.ok(y.length <= 255, y.length + ' characters'); });
console.log('header and footer length ok');

/* a workbook with blocks: the grand total adds the amounts; a rate analysis file on its own points to no other sheet */
var pb = L.sanitizeProject({ name: 'B', boqLines: 2, blocks: [{ id: 'a', name: 'Main' }, { id: 'b', name: 'Guard' }], boq: [{ id: 2, desc: 'Wall', unit: 'M²', qty: 10, rate: 100, blk: 'a' }, { id: 4, desc: 'Wall', unit: 'M²', qty: 5, rate: 100, blk: 'b' }] }, 1);
var gs = E.boqWorkbook(pb).sheets[0], tr = gs.rows.filter(function (r) { return r && r[2] && r[2].v === 'TOTAL'; })[0];
assert.strictEqual(tr[3].f, 'SUM(D9:D10)');
pb.analyses = [{ id: 'x', itemId: 2, output: 5, overhead: 0.1, profit: 0.1, mats: [{ desc: 'Cement', unit: 'qtl', qty: 1, price: 10 }], labs: [], eqps: [] }];
var aw = E.analysisWorkbook(pb, L.sanitizePriceLib({}), []);
assert.ok(aw && !/BOQ!|'BOQ'!/.test(JSON.stringify(aw.sheets)), 'no link to a missing BOQ sheet');
console.log('workbook totals and links ok');
/* one kind of border on every signed sheet; a certificate keeps its own */
var mix = [[{ v: 'a', s: { border: 'medium' } }, { v: 'b', s: { bd: { l: 'double', r: null, t: 'medium', b: 'thin' } } }]];
var xmlOf = function (sign) { return Buffer.from(E.toBytes({ sheets: [{ name: 'S', cols: [9, 9], rows: mix, sign: sign }] })).toString('utf8'); };
assert.ok(!/style="(medium|double)"/.test(xmlOf(true)) && /style="thin"/.test(xmlOf(true)), 'thin lines only');
assert.ok(/style="medium"/.test(xmlOf(false)), 'unsigned sheets are left alone');
console.log('borders ok');
/* the project box is as wide as its text, not as the table */
var pb = Buffer.from(E.toBytes({ sheets: [{ name: 'S', sign: true, printTitles: [1, 3], cols: [9, 30, 10, 10, 10], rows: [[{ v: 'Project :- Short name' }], null, ['a', 'b', 'c', 'd', 'e'].map(function (v) { return { v: v, s: { border: 'thin' } }; })] }] })).toString('utf8');
assert.ok(/mergeCell ref="A1:B1"/.test(pb), 'the box ends where the text ends');
console.log('project box ok');
var hd2 = [[null, { v: 'Project :- A long project name here', s: { bd: { l: 'thin' } } }], [null, { v: 'Place', s: { border: 'thin' } }, { v: 'Bars', s: { border: 'thin' } }, { v: null }], [null, { v: null }, { v: 'Each', s: { border: 'thin' } }, { v: 'Total', s: { border: 'thin' } }]];
var hx = Buffer.from(E.toBytes({ sheets: [{ name: 'S', sign: true, printTitles: [1, 3], cols: [4, 60, 9, 9], rows: hd2 }] })).toString('utf8');
assert.ok(/mergeCell ref="B1:B1"/.test(hx) || !/mergeCell ref="C1/.test(hx), 'a heading of two rows does not move the box');
console.log('bar project box ok');
/* the BoQ, Summary and the other sheets inside a payment certificate look like the same sheets elsewhere */
var cq = L.sanitizeProject({ name: 'Cert', boqLines: 2, contractSum: 1000, certs: [{ id: 7, no: '1', date: '2027-03-01', gross: 500 }], boq: [{ id: 1, desc: 'Plastering', unit: 'M²', qty: 10, rate: 100, done: 5 }] }, 1);
E.certificateWorkbook(cq, 7).sheets.forEach(function (s) { assert.strictEqual(!!s.sign, s.name !== 'Certificate', s.name); if (s.sign) assert.strictEqual(s.printTitles[0], 1, s.name); });
console.log('certificate workbook ok');
