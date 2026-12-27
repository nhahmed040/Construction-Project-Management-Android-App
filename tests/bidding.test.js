/* Bidding: submitted, won or lost, addendum, copy to a new bid, and tasks that are not in the BoQ. */
'use strict';
const assert = require('assert'), L = require('../web/logic.js'), S = require('../web/schedule.js');
const item = (id, no, desc, qty, rate, o) => Object.assign({ id, no, desc, unit: 'M3', qty, rate, done: 0 }, o);
const make = o => L.sanitizeProject(Object.assign({ id: 'p1', name: 'P', boqLines: 2, boq: [item(1, '1.01', 'Bulk excavation in ordinary soil', 100, 50), item(2, '1.02', 'Pit excavation to 2500 mm depth', 20, 90), item(3, '2.01', 'Lean concrete C-5', 10, 800)] }, o), 1);

/* least bidder: the offer is copied, rates close, open again after winning, and the changes are listed */
let p = make(); L.dealStep(p, 'boq', { type: 'bid' }, 1);
L.dealStep(p, 'submit', { date: '2026-12-01' }, 2);
assert.deepStrictEqual([p.deal.sub.sum, p.deal.sub.date, L.ratesOpen(p)], [14800, '2026-12-01', false]);
L.dealStep(p, 'won', {}, 3); assert.strictEqual(L.ratesOpen(p), true); assert.strictEqual(L.itemsOpen(p), false);
p.boq[2].rate = 750;
assert.deepStrictEqual(L.rateChanges(p).map(x => [x.item.id, x.was, x.item.rate]), [[3, 800, 750]]);
L.dealStep(p, 'contract', {}, 4); assert.strictEqual(L.sanitizeProject(p, 1).deal.sub.rates[3], 800, 'the offer is kept in the contract');
/* fixed rate: the rates never open */
let f = make(); L.dealStep(f, 'boq', { type: 'fixed' }, 1); L.dealStep(f, 'submit', { date: '2026-12-01' }, 2); L.dealStep(f, 'won', {}, 3);
assert.strictEqual(L.ratesOpen(f), false);
/* the discount is part of the offer */
let r = make({ rebate: 10 }); L.dealStep(r, 'boq', {}, 1); L.dealStep(r, 'submit', { date: '2026-12-01' }, 2); assert.strictEqual(r.deal.sub.sum, 13320);

/* lost: everything closed, reason kept, can be opened again */
L.dealStep(f, 'lost', { date: '2026-12-20', why: 'Price', sum: 14000 }, 5);
f = L.sanitizeProject(f, 1);
assert.deepStrictEqual([L.dealStage(f), L.itemsOpen(f), L.ratesOpen(f), L.workOpen(f), f.deal.lost.why, f.deal.lost.sum], ['lost', false, false, false, 'Price', 14000]);
L.dealStep(f, 'reopen', {}, 6); assert.strictEqual(L.dealStage(f), 'bid');
/* what the bid cost */
f = make({ bills: [{ id: 5, date: '2026-12-01', supplier: 'Bank', code: 'bid', amount: 1500 }, { id: 6, date: '2026-12-01', supplier: 'X', code: 'fuel', amount: 10 }] });
assert.strictEqual(L.bidCosts(f), 1500); assert.strictEqual(L.projectSummary({ projects: [f] }, 'p1').costTotal, 1510);

/* addendum: quantity changed, number moved, one removed, one new; ids and our rates stay */
const now = [item(91, '1.01', 'Bulk excavation in ordinary soil', 120, 0), item(92, '1.03', 'Pit excavation to 2500 mm depth', 20, 0), item(93, '3.01', 'Stone masonry foundation', 30, 0)];
let d = L.compareBoq(p.boq, now, true);
assert.deepStrictEqual([d.rows.map(i => i.id), d.rows.map(i => i.rate), d.rows.map(i => i.qty)], [[1, 2, 93], [50, 90, 0], [120, 20, 30]]);
assert.deepStrictEqual([d.changed.map(x => [x.now.id, x.what.join()]), d.added.map(i => i.id), d.removed.map(i => i.id), d.same], [[[1, 'qty']], [93], [3], 1]);
/* fixed rate: the client's new rate is taken */
d = L.compareBoq(p.boq, [item(91, '1.01', 'Bulk excavation in ordinary soil', 100, 55)], false);
assert.deepStrictEqual([d.rows[0].rate, d.changed[0].what], [55, ['rate']]);
/* the same text twice is matched one to one, by its number and quantity */
const twin = [item(1, 'a', 'To footing', 5, 1), item(2, 'a', 'To footing', 7, 2)];
d = L.compareBoq(twin, [item(8, 'a', 'To footing', 7, 0), item(9, 'a', 'To footing', 5, 0)], true);
assert.deepStrictEqual(d.rows.map(i => [i.id, i.rate]), [[2, 2], [1, 1]]);

/* copy to a new bid */
const src = make({ bills: [{ id: 5, date: '2026-12-01', supplier: 'B', code: 'bid', amount: 9 }], sched: { tasks: { 1: { dur: 4, start: '2026-01-01' } }, extra: [{ id: 50, desc: 'Mobilization', at: 'start', done: true }] } });
L.dealStep(src, 'boq', {}, 1);
const c = L.copyAsBid(src, 'New bid');
assert.deepStrictEqual([c.name, c.boq.length, c.bills.length, L.dealStage(c), c.sched.tasks[1].dur, c.sched.tasks[1].start, c.sched.extra[0].done, c.id !== src.id], ['New bid', 3, 0, 'boq', 4, '', false, true]);
assert.strictEqual(src.bills.length, 1, 'the old one is not touched');

/* tasks that are not in the BoQ: in the chain, without money, never late, and kept when an older app sends the project */
p = make({ startDate: '2026-10-01', sched: { extra: [{ id: 50, desc: 'Mobilization', at: 'start' }, { id: 51, desc: 'Handover', at: 'end' }], tasks: { 1: { dur: 3 }, 2: { dur: 2 }, 3: { dur: 1 }, 50: { dur: 5 }, 51: { dur: 1 } } } });
let sc = S.compute(p);
assert.deepStrictEqual(sc.rows.map(x => x.desc.split(' ')[0]), ['Mobilization', 'Bulk', 'Pit', 'Lean', 'Handover']);
assert.ok(sc.byId[1].start > sc.byId[50].finish && sc.byId[51].start > sc.byId[3].finish);
assert.strictEqual(S.progress(p, sc, '2027-05-01').late.some(x => x.row.extra), false);
const recs = JSON.parse(JSON.stringify(L.projectRecords(p))); delete recs.info.sched.extra;
L.applyProjectRecords(p, recs, 'me'); assert.strictEqual(p.sched.extra.length, 2);
const none = JSON.parse(JSON.stringify(L.projectRecords(p))); none.info.sched.extra = [];
L.applyProjectRecords(p, none, 'me'); assert.strictEqual(p.sched.extra.length, 0, 'a teammate deleted them');
console.log('bidding: OK');
/* the Excel export carries the tasks that are not in the BoQ, with their dates */
{
  const SE = require('../web/schedule-excel.js');
  const q = make({ startDate: '2026-10-01', sched: { extra: [{ id: 50, desc: 'Mobilization', at: 'start', done: true }, { id: 51, desc: 'Handover', at: 'end' }], tasks: { 1: { dur: 3 }, 2: { dur: 2 }, 3: { dur: 1 }, 50: { dur: 5 }, 51: { dur: 1 } } } });
  const wb = SE.workbook(q), has = w => wb.sheets.filter(s => JSON.stringify(s.rows).includes(w)).map(s => s.name);
  assert.ok(has('Mobilization').length && has('Handover').length, 'exported');
  assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(wb.sheets.map(s => s.rows))));
  console.log('exports: ' + has('Mobilization').join(', '));
}

/* item numbers: a) b) start again under every item, 1.10 comes from Excel as 1.1, a real repeat is still found */
{
  const rows = [['No', 'Description', 'Unit', 'Qty', 'Rate'], ['', 'A. SUB STRUCTURE', '', '', ''], ['', '1. EXCAVATION', '', '', '']];
  for (let k = 1; k <= 11; k++) rows.push([k === 10 ? 1.1 : +('1.' + k), 'Work ' + k, 'M3', 5, 10]);
  rows.push(['', 'B. SUPER STRUCTURE', '', '', ''], [1.1, 'Concrete C-25', '', '', ''], ['a)', 'To footing', 'M3', 1, 1], ['b)', 'To column', 'M3', 1, 1], [1.2, 'Formwork', '', '', ''], ['a)', 'To footing', 'M2', 1, 1], ['b)', 'To column', 'M2', 1, 1]);
  const load = r => L.sanitizeProject({ name: 'n', boqLines: 2, boq: L.boqFromRows(r).items.map((x, i) => Object.assign({}, x.item, { id: i + 1 })) }, 1);
  const q = load(rows);
  assert.deepStrictEqual(q.boq.filter(i => /^Work/.test(i.desc)).map(i => i.no).slice(8), ['1.9', '1.10', '1.11']);
  assert.strictEqual(q.boq.find(i => /^Concrete/.test(i.desc)).no, '1.1');
  assert.deepStrictEqual(L.boqCheck(q, { rates: true }).twice, []);
  q.boq.find(i => i.no === '1.10').no = '1.1';                       // a project imported before this version
  assert.deepStrictEqual(L.boqCheck(q, {}).twice, []);
  assert.deepStrictEqual(L.boqCheck(load(rows.concat([['b)', 'Again', 'M2', 1, 1], [1.3, 'Item', 'M2', 1, 1], [1.3, 'Again', 'M2', 1, 1]])), {}).twice, ['b) Again', '1.3 Again']);
}
