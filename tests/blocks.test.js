/* Blocks: sub-projects inside one project. Rows carry the block id; totals and progress per block. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js');
const id = L.newBlockId();
assert.ok(/^b[a-z0-9]{1,6}$/.test(id), 'block id');
const p = L.sanitizeProject({ name: 'Hospital', boqLines: 2,
  blocks: [{ id: 'opd', name: 'OPD', start: '2026-01-10', end: '2026-04-01' }, { id: 'mch', name: 'MCH' }, { id: '', name: 'bad' }, { id: 'x', name: '' }],
  boq: [
    { id: 1, kind: 'group', desc: 'A. SUBSTRUCTURE', blk: 'opd' },
    { id: 2, no: '1', desc: 'Excavation', unit: 'M3', qty: 10, rate: 100, done: 5, blk: 'opd' },
    { id: 3, no: '2', desc: 'Concrete', unit: 'M3', qty: 10, rate: 300, done: 10, blk: 'opd' },
    { id: 4, no: '1', desc: 'Excavation', unit: 'M3', qty: 20, rate: 0, done: 5, blk: 'mch' },
    { id: 5, no: '2', desc: 'Loose item', unit: 'M3', qty: 1, rate: 10, done: 0 }
  ] }, 1);
assert.strictEqual(p.blocks.length, 2, 'bad blocks dropped');
assert.strictEqual(p.blocks[0].start, '2026-01-10');
assert.strictEqual(p.boq[0].blk, 'opd', 'a heading keeps its block');
assert.strictEqual(p.boq[4].blk, undefined, 'rows with no block stay free');
const b = L.boqBlocks(p);
assert.strictEqual(b[0].total, 4000);
assert.strictEqual(b[0].earned, 3500);
assert.strictEqual(b[0].pct, 87.5);
assert.strictEqual(b[0].items, 2);
assert.strictEqual(b[1].total, 0);
assert.strictEqual(b[1].progress, 25, 'no prices: share of items done (5 of 20)');
assert.strictEqual(b[1].rows, 1);
/* a project with no blocks is unchanged */
assert.deepStrictEqual(L.sanitizeProject({ name: 'x' }, 1).blocks, []);
console.log('ok   blocks');

/* schedule: blocks run side by side, each from its own start date, and report their own dates */
const S = require('../web/schedule.js');
const q = L.sanitizeProject({ name: 'H', startDate: '2026-01-05', boqLines: 2,
  blocks: [{ id: 'a', name: 'OPD', start: '2026-01-05', end: '2026-01-09' }, { id: 'b', name: 'MCH', start: '2026-02-02' }],
  boq: [
    { id: 1, no: '1', desc: 'Excavation', unit: 'M3', qty: 10, rate: 10, done: 5, blk: 'a' },
    { id: 2, no: '2', desc: 'Concrete', unit: 'M3', qty: 10, rate: 10, done: 0, blk: 'a' },
    { id: 3, no: '1', desc: 'Excavation', unit: 'M3', qty: 10, rate: 10, done: 0, blk: 'b' }
  ] }, 1);
q.sched.start = '2026-01-05';
[1, 2, 3].forEach(i => { q.sched.tasks[i] = { dur: 5, mp: {}, eq: {} }; });
const sc = S.compute(q), A = sc.blocks[0], B = sc.blocks[1];
assert.strictEqual(sc.blocks.length, 2);
assert.strictEqual(A.start, '2026-01-05'); assert.strictEqual(A.finish, '2026-01-15'); assert.strictEqual(A.count, 2);
assert.strictEqual(B.start, '2026-02-02', 'second block starts on its own date, not after the first');
assert.strictEqual(B.finish, '2026-02-06');
assert.ok(A.late > 0, 'OPD ends after its own end date');
assert.strictEqual(B.late, 0);
assert.strictEqual(Math.round(A.pct), 25);
/* no blocks: the chain is unchanged */
const r = L.sanitizeProject({ name: 'x', boqLines: 2, startDate: '2026-01-05', boq: q.boq.map(i => Object.assign({}, i, { blk: undefined })) }, 1);
r.sched.start = '2026-01-05'; [1, 2, 3].forEach(i => { r.sched.tasks[i] = { dur: 5, mp: {}, eq: {} }; });
assert.strictEqual(S.compute(r).finish, '2026-01-21', 'three tasks in a row');
console.log('ok   blocks schedule');
