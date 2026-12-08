/* Run: node tests/reschedule.test.js
   Reschedule must be able to move late tasks that have a fixed start date (opts.moveFixed); by default they stay put. */
var assert = require('assert'), S = require('../web/schedule.js');
function mk(fixed) {
  return { startDate: '2026-01-05', boq: [
    { id: 1, no: '1', desc: 'Excavation', unit: 'M3', qty: 100, rate: 10, done: 0 },
    { id: 2, no: '2', desc: 'Concrete', unit: 'M3', qty: 50, rate: 100, done: 0 }],
    sched: { start: '2026-01-05', tasks: {
      1: { dur: 5, mp: {}, eq: {}, start: fixed ? '2026-01-05' : '' },
      2: { dur: 5, mp: {}, eq: {}, start: fixed ? '2026-01-19' : '' } } } };
}
var p = mk(false), r = S.reschedule(p, '2026-02-02', true);
assert(r.delayed.length >= 1); console.log('ok   floating tasks move');
p = mk(true); r = S.reschedule(p, '2026-02-02', true);
assert.equal(r.preserved.length, 2); assert.equal(p.sched.tasks[1].start, '2026-01-05'); console.log('ok   fixed tasks stay by default');
p = mk(true); r = S.reschedule(p, '2026-02-02', true, { moveFixed: true });
assert.equal(r.preserved.length, 0); assert.notEqual(p.sched.tasks[1].start, '2026-01-05');
S.compute(p).rows.filter(function (x) { return x.sched; }).forEach(function (x) { assert(x.sd >= S.toDays('2026-02-02')); });
console.log('ok   moveFixed moves fixed tasks');
