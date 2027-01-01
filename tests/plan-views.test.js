/* The offered plan is kept apart from the plan in hand. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js');
const raw = { id: 'p1', name: 'A', boqLines: 2, boq: [{ id: 1, no: '1.01', desc: 'Excavation', unit: 'M3', qty: 10, rate: 5, done: 4 }], sched: { tasks: { 1: { dur: 30 } } }, bidSched: { tasks: { 1: { dur: 12 } } } };
const p = L.sanitizeProject(raw, 1);
assert.strictEqual(p.bidSched.tasks[1].dur, 12, 'the saved bid plan stays through a reload');
const v = L.bidView(p);
assert.deepStrictEqual([v.sched.tasks[1].dur, v.boq[0].done], [12, 0], 'the offer has its own durations and no progress');
v.sched.tasks[1].dur = 99;
assert.deepStrictEqual([p.sched.tasks[1].dur, p.bidSched.tasks[1].dur, p.boq[0].done], [30, 12, 4], 'looking at it changes nothing');
assert.strictEqual(L.projectRecords(p).info.bidSched.tasks[1].dur, 12, 'a shared project carries it');
assert.strictEqual(L.sanitizeProject({ id: 'p2', name: 'B' }, 1).bidSched, undefined);
console.log('plan views: OK');
