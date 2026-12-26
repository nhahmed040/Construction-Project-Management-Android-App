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
