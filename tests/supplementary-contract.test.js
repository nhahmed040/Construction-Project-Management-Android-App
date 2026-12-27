/* Supplementary contract: agreement form, draft and signed, advance, extra days, own total in the certificate, and the old extra items moved into it. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js'), E = require('../web/excel.js'), CS = require('../web/sync.js');
const item = (id, o) => Object.assign({ id, no: '1.0' + id, desc: 'Item ' + id, unit: 'M3', qty: 10, rate: 100, done: 0 }, o);
const make = o => L.sanitizeProject(Object.assign({ name: 'A', vat: 15, wht: 3, retention: 5, advancePct: 20, contractSum: 2000, startDate: '2026-01-01', endDate: '2026-06-30', boqLines: 2, boq: [item(1), item(2)] }, o), 1);
const deal = { type: 'fixed', stage: 'contract', n: 1 };

/* draft: not in the contract value; signed: value, advance and days count; open for a correction: still counts */
let p = make({ deal, blocks: [{ id: 'bs', name: 'Supplementary No. 1', supp: true, sp: { no: 'SA/1', date: '2026-03-01', why: 'Fence', days: 30, ltr: 'L/7', adv: 10 } }], boq: [item(1), item(2), item(3, { blk: 'bs', qty: 5 })] });
assert.deepStrictEqual(p.blocks[0].sp, { no: 'SA/1', ltr: 'L/7', why: 'Fence', date: '2026-03-01', days: 30, adv: 10 });
assert.deepStrictEqual([L.supplementaryValue(p), L.supplementaryValue(p, true), L.suppAdvance(p), L.revisedEnd(p), p.advance], [0, 500, 0, '2026-06-30', 460]);
p.blocks[0].lk = 1; p = L.sanitizeProject(p, 1);
assert.deepStrictEqual([L.supplementaryValue(p), L.suppAdvance(p), L.revisedEnd(p), p.advance], [500, 57.5, '2026-07-30', 517.5]);
delete p.blocks[0].lk; p.blocks[0].sp.open = 1; p = L.sanitizeProject(p, 1);
assert.deepStrictEqual([L.supplementaryValue(p), p.advance, L.rowOpen(p, p.boq[2]), L.rowOpen(p, p.boq[0])], [500, 517.5, true, false]);
/* no advance unless a % is written */
p.blocks[0].sp = {}; p = L.sanitizeProject(p, 1); assert.strictEqual(L.suppAdvance(p), 0);

/* the old extra items: every certificate keeps every amount */
const old = () => make({ variation: 0, blocks: [], boq: [item(1, { done: 10 }), item(2, { done: 6.333, rate: 33.33 })], certs: [
  { id: 11, no: '1', date: '2026-02-01', gross: 1000 + 249.99 + 80, status: 'approved', snap: { 1: 10 }, advanceRecovery: 50, variations: [{ id: 1, desc: 'Fence', unit: 'M', qty: 3, rate: 83.33 }, { id: 2, desc: 'Sign board', unit: 'PCS', qty: 1, rate: 80 }] },
  { id: 12, no: '2', date: '2026-03-01', gross: L.round2(6.333 * 33.33) + 166.66, snap: { 1: 10, 2: 6.333 }, variations: [{ id: 3, desc: 'fence', unit: 'M', qty: 2, rate: 83.33 }] }] });
const facts = q => q.certs.map(c => { const k = L.certCalc(q, c); return [c.id, c.gross, k.payable, k.cashDue, k.balance, c.advanceRecovery, L.certStatus(c, k)]; });
const value = q => L.round2(L.supplementaryValue(q) + L.variationTotal(q));
for (const o of [{}, { variation: 900 }, { variation: 100 }, { supplementary: 700 }]) {
  const q = Object.assign(old(), o), a = facts(q), v = value(q), st = () => L.projectSummary({ projects: [q] }, q.id), s0 = st(), prop = L.proposeCertGross(q);
  const m = L.extrasToSupp(q, 'Supplementary No. 1');
  assert.deepStrictEqual([m.items, m.moved], [2, 496.65]);
  const z = L.sanitizeProject(JSON.parse(JSON.stringify(q)), 1);
  assert.deepStrictEqual(facts(z), a, 'certificates unchanged'); assert.strictEqual(value(z), v, 'supplementary + variation unchanged ' + JSON.stringify(o));
  const s1 = L.projectSummary({ projects: [z] }, z.id);
  ['certified', 'payableTotal', 'clientOutstanding', 'retentionHeld', 'pctComplete'].forEach(k => { if (k !== 'pctComplete') assert.strictEqual(s1[k], s0[k], k); });
  assert.deepStrictEqual([L.proposeCertGross(z), prop], [0, 0], 'nothing new to certify');
  assert.deepStrictEqual(z.certs.map(c => c.variations.length), [0, 0]); assert.strictEqual(L.extraItems(z).length, 0);
  assert.deepStrictEqual(z.boq.slice(2).map(i => [i.no, i.desc, i.qty, i.done, i.blk === m.block.id]), [['S1', 'Fence', 5, 5, true], ['S2', 'Sign board', 1, 1, true]]);
  assert.deepStrictEqual(L.certSupp(z, 11).map(x => [x.prev, x.cur]), [[0, 329.99]]); assert.deepStrictEqual(L.certSupp(z, 12).map(x => [x.prev, x.cur]), [[329.99, 166.66]]);
  /* a draft certificate that follows the live progress stays within a cent */
  const g = z.certs[1].gross; L.refreshDraft(z, z.certs[1]); assert.ok(Math.abs(z.certs[1].gross - g) <= 0.011);
}
/* a certificate without saved quantities keeps showing the ones it showed */
{ const q = old(); q.certs[1].snap = {}; const was = L.boqProgress(q, 12).map(x => x.total); L.extrasToSupp(q, 'S'); assert.deepStrictEqual(L.boqProgress(q, 12).map(x => x.total).slice(0, 2), was); }

/* certificate Excel: the supplementary contract has its own title and total in the Summary, and the sums are complete */
{
  const q = old(); q.boq.unshift({ id: 90, kind: 'group', desc: 'A. SUB STRUCTURE' }, { id: 91, kind: 'line', desc: '1. EXCAVATION' }); q.boq.push({ id: 92, kind: 'sum', desc: 'Total carried to summary' });
  L.extrasToSupp(q, 'Supplementary No. 1'); q.blocks[0].sp = { no: 'SA/1', date: '2026-03-01' };
  const wb = E.certificateWorkbook(q, 12), S = wb.sheets.find(x => x.name === 'Summary'), rows = S.rows.filter(Boolean).map(r => r.filter(c => c && c.v !== undefined).map(c => c.v));
  const at = rows.findIndex(r => /SUPPLEMENTARY NO\. 1 – SA\/1 \(2026-03-01\)/.test(String(r[1])));
  assert.ok(at > 0, JSON.stringify(rows)); assert.strictEqual(L.round2(rows[at + 1].slice(-4)[0]), 496.65); assert.ok(rows.some(r => /TOTAL \(B\)/.test(String(r[1]))));
  const tot = rows.find(r => r.includes('TOTAL')); assert.strictEqual(L.round2(tot[tot.length - 1]), L.round2(q.certs[0].gross + q.certs[1].gross));
  assert.ok(!rows.some(r => r.includes('Items not in a summary line')));
}
/* sync: an app that does not know the agreement form cannot delete it */
{
  const q = make({ deal, blocks: [{ id: 'bs', name: 'S1', supp: true, lk: 1, sp: { no: 'SA/1', days: 10 } }] }), rec = JSON.parse(JSON.stringify(L.projectRecords(q)));
  const x = JSON.parse(rec.info.xl); delete x.blocks[0].sp; rec.info.xl = JSON.stringify(x);
  L.applyProjectRecords(q, rec, 'me'); assert.deepStrictEqual(q.blocks[0].sp, { no: 'SA/1', days: 10 });
  assert.strictEqual(L.keptNewer(rec.info, L.projectRecords(q).info), true); assert.strictEqual(L.keptNewer(L.projectRecords(q).info, L.projectRecords(q).info), false);
}
console.log('supplementary contract: OK');
