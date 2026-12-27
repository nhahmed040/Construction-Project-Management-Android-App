/* The way from the BoQ to the contract: what is open and what is locked at each stage. */
'use strict';
const assert = require('assert'), L = require('../web/logic.js');
const item = (id, o) => Object.assign({ id, no: '1.0' + id, desc: 'Item ' + id, unit: 'M3', qty: 10, rate: 100, done: 0 }, o);
const make = o => L.sanitizeProject(Object.assign({ id: 'p1', name: 'P', boqLines: 2, boq: [item(1), item(2)] }, o), 1);
const state = p => [L.dealStage(p), L.itemsOpen(p), L.ratesOpen(p), L.workOpen(p), L.certOpen(p)];

/* a new project: the BoQ is entered freely, no progress or certificate yet */
let p = make();
assert.deepStrictEqual(state(p), ['boq', true, true, false, false]);
/* lock 1, rates from the client: items and rates closed */
L.dealStep(p, 'boq', { type: 'fixed' }, 1000);
assert.deepStrictEqual(state(p), ['bid', false, false, false, false]);
/* the same for a least bidder: the rates stay open */
let q = make(); L.dealStep(q, 'boq', { type: 'bid' }, 1000);
assert.deepStrictEqual(state(q), ['bid', false, true, false, false]);
/* lock 2: work and payments start, all of the BoQ is closed */
L.dealStep(p, 'contract', {}, 2000); L.dealStep(q, 'contract', {}, 2000);
assert.deepStrictEqual(state(p), ['contract', false, false, true, true]);
assert.deepStrictEqual(state(q), ['contract', false, false, true, true]);
/* opened by the owner to correct a mistake: work goes on, only new certificates wait; the log keeps both amounts */
L.dealStep(p, 'unlock', { by: 'Nuh', why: 'Typing mistake in 1.01' }, 3000);
assert.deepStrictEqual(state(p), ['contract', true, true, true, false]);
p.boq[0].qty = 12;
L.dealStep(p, 'relock', { by: 'Nuh' }, 4000);
assert.deepStrictEqual(state(p), ['contract', false, false, true, true]);
assert.deepStrictEqual(p.deal.log.map(x => [x.act, x.was, x.now]).slice(-1), [['relock', 2000, 2200]]);
assert.strictEqual(p.deal.log[2].why, 'Typing mistake in 1.01');
/* it is saved, shared, and not lost when an older app sends the project back without it, or an older step returns */
assert.deepStrictEqual(L.sanitizeProject(JSON.parse(JSON.stringify(p)), 1).deal, p.deal);
const recs = L.projectRecords(p), deal = JSON.stringify(p.deal);
assert.ok(recs.info.deal);
const old = JSON.parse(JSON.stringify(recs)); delete old.info.deal; old.info.client = 'New client';
L.applyProjectRecords(p, old, 'me'); assert.strictEqual(JSON.stringify(p.deal), deal); assert.strictEqual(p.client, 'New client');
const stale = JSON.parse(JSON.stringify(recs)); stale.info.deal = { type: 'fixed', stage: 'bid', n: 1 };
L.applyProjectRecords(p, stale, 'me'); assert.strictEqual(L.dealStage(p), 'contract');

/* projects from before: a certificate or a received advance means contract; work without one is asked about */
assert.strictEqual(L.dealStage(make({ certs: [{ id: 5, no: '1', date: '2026-01-01', gross: 100 }] })), 'contract');
assert.strictEqual(L.dealAsk(make({ boq: [item(1, { done: 3 })] })), true);
assert.strictEqual(L.dealAsk(make()), false);
/* design documents are not touched by these locks */
assert.deepStrictEqual(state({ isDesign: true, boq: [] }), ['design', true, true, true, true]);

/* a supplementary contract: open until it has its own lock, while the main contract stays closed */
p = make({ blocks: [{ id: 'bsup', name: 'Supplementary No. 1', supp: true }], boq: [item(1), item(2, { blk: 'bsup' })] });
L.dealStep(p, 'contract', {}, 1);
assert.deepStrictEqual(p.boq.map(i => L.rowOpen(p, i)), [false, true]);
p.blocks[0].lk = 1; p = L.sanitizeProject(p, 1);
assert.deepStrictEqual(p.boq.map(i => L.rowOpen(p, i)), [false, false]);

/* the check before a lock */
p = make({ boq: [item(1, { qty: 0 }), item(2, { rate: 0 }), item(3, { no: '1.02' }), { id: 9, desc: 'Only a note' }, { id: 8, kind: 'group', desc: 'B' }, item(4, { no: '1.02' })] });
let c = L.boqCheck(p, { rates: true, sum: 5000 });
assert.deepStrictEqual([c.noQty.length, c.noRate.length, c.noUnit.length, c.twice.length, c.diff, c.ok], [1, 1, 0, 1, -3000, false]);
c = L.boqCheck(make(), { rates: true, sum: 2000 }); assert.strictEqual(c.ok, true);
/* no reminder to collect an advance while still bidding */
const adv = make({ contractSum: 1000, advancePct: 20, startDate: '2026-01-01', advRecv: { assumed: false, receipts: [] } });
const rem = x => L.reminders({ projects: [x] }, '2026-06-01', 7).filter(r => r.kind === 'advance').length;
assert.strictEqual(rem(adv), 1); L.dealStep(adv, 'boq', {}, 1); assert.strictEqual(rem(adv), 0);
console.log('contract locks: OK');
