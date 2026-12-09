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
