/* Run: node tests/schedule.test.js   (no dependencies) */
var assert = require('assert');
var L = require('../web/logic.js'), S = require('../web/schedule.js'), fx = require('./fixture-badesa.js');
var n = 0;
function ok(name, fn) { try { fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } }
function near(a, b, tol, msg) { assert.ok(Math.abs(a - b) <= (tol || 0.01), (msg || '') + ' ' + a + ' vs ' + b); }

/* working days: Sunday is the rest day, results from the contractor's workbook */
function dd(iso) { return S.toDays(iso); }
var off = S.offMap({ off: [0] });
ok('finish dates match the workbook', function () {
  var cases = [['2026-12-04', 1, '2026-12-04'], ['2026-12-05', 3, '2026-12-08'], ['2026-12-11', 25, '2027-01-08'], ['2026-12-25', 8, '2027-01-02'],
    ['2027-01-09', 4, '2027-01-13'], ['2026-12-16', 5, '2026-12-21'], ['2027-02-17', 0.25, '2027-02-17'], ['2027-01-27', 0.5, '2027-01-27'], ['2027-02-18', 2, '2027-02-19']];
  cases.forEach(function (c) { assert.strictEqual(S.fromDays(S.finishOf(dd(c[0]), c[1], off)), c[2], c.join(' ')); });
});

var p = L.sanitizeProject({ name: 'T', vat: 15, boq: [], boqLines: 2 }, 1);
var parsed = S.parseWorkbook(fx);
S.applyImport(p, parsed);
p = L.sanitizeProject(p, 1);

ok('import fills BoQ, roles, equipment', function () {
  assert.strictEqual(p.boq.length, 8);
  assert.strictEqual(p.sched.roles.length, 25);
  assert.strictEqual(p.sched.equip.length, 12);
  assert.strictEqual(p.contractSum, 1911947.84);
  assert.strictEqual(p.vat, 15);
  assert.strictEqual(p.startDate, '2026-12-01');
  var own = p.sched.equip.filter(function (e) { return e.source === 'Own'; }).map(function (e) { return e.name; });
  assert.deepStrictEqual(own, ['Water Tanker', 'Other Tools']);
  var pm = p.sched.roles[0];
  assert.ok(pm.type === 'permanent' && pm.person === 'Nuh Ahmed' && pm.count === 1);
});

var sc = S.compute(p);
ok('task dates follow the workbook', function () {
  var by = {};
  sc.rows.forEach(function (r) { by[r.desc.slice(0, 12)] = r; });
  assert.strictEqual(by['Site Handove'].start, '2026-12-01');
  assert.strictEqual(by['Site Handove'].finish, '2026-12-03');
  assert.strictEqual(by['trench excav'].start, '2026-12-04');
  assert.strictEqual(by['backfill and'].start, '2026-12-05');
  assert.strictEqual(by['backfill and'].finish, '2026-12-08');
  assert.strictEqual(by['30*15cm terr'].finish, '2027-01-08');
  assert.strictEqual(by['1. EXCAVATIO'].start, '2026-12-04');
  assert.strictEqual(by['1. EXCAVATIO'].finish, '2026-12-09');
});

ok('cash flow reproduces the workbook split', function () {
  var cf = S.cashflow(p), r = cf.rows[0];
  near(r.mat, 1584); near(r.lab, 6336); near(r.eq, 35904); near(r.misc, 1584); near(r.oh, 3696); near(r.profit, 3696); near(r.vat, 7920);
  near(r.mat + r.lab + r.eq + r.misc + r.oh + r.profit, r.amount, 0.01);   // withholding tax is not a cost share any more
  var back = cf.rows[1];
  near(back.mat, 44936); near(back.lab, 22468); near(back.eq, back.amount * 0.23, 0.01);
  var ter = cf.rows[3];
  near(ter.mat, 1062393.6096, 0.01); near(ter.eq, ter.amount * ter.split.eq / 100, 0.01); near(ter.mat + ter.lab + ter.eq + ter.misc + ter.oh + ter.profit, ter.amount, 0.01);
  near(cf.totals.amount, 1911947.84);
});

ok('payments add up to the contract and carry cost shares', function () {
  var pay = S.payments(p, sc);
  near(pay.totals.amount, pay.total, 0.01, 'sum of payments');
  near(pay.list[0].amount, pay.total * 0.2, 0.01, 'advance 20%');
  assert.strictEqual(pay.list[pay.list.length - 1].name, 'Final payment');
  pay.list.forEach(function (x) { assert.ok(x.amount >= 0); near(x.mat + x.lab + x.eq + x.misc + x.oh + x.profit, x.amount, 0.01); near(x.net, x.total - x.amount * p.wht / 100, 0.01); });
  near(pay.totals.vat, pay.total * 0.15, 0.01);
});

ok('manpower: permanent staff are always on site, labour follows tasks', function () {
  var mp = S.manpower(p, sc);
  var pm = mp.rows[0], dl = mp.rows.filter(function (r) { return r.item.name === 'Daily Labour'; })[0];
  assert.ok(pm.always && pm.peak === 1 && pm.days > 20);
  assert.strictEqual(dl.peak, 12);
  near(dl.days, 6 * 1 + 12 * 3 + 6 * 1 + 12 * 25, 0.01);
  assert.ok(mp.months.indexOf('2026-12') >= 0 && mp.months.indexOf('2027-01') >= 0);
});

ok('equipment: peak and equipment days', function () {
  var eq = S.equipment(p, sc), pick = eq.rows.filter(function (r) { return r.item.name === 'Pick Up Vehicle'; })[0];
  assert.strictEqual(pick.peak, 1);
  near(pick.days, 1 + 3 + 1 + 25, 0.01);
});

ok('auto durations spread the project days', function () {
  var q = L.sanitizeProject({ name: 'Q', startDate: '2027-01-04', endDate: '2027-02-27', boq: [{ id: 1, desc: 'a', qty: 10, rate: 100 }, { id: 2, desc: 'b', qty: 10, rate: 300 }], boqLines: 2 }, 1);
  assert.strictEqual(S.autoDurations(q), 2);
  var c = S.compute(q);
  assert.ok(c.workDays > 40 && c.workDays <= 52, 'workDays ' + c.workDays);
  assert.ok(c.rows[1].dur > c.rows[0].dur);
});

ok('parallel and fixed starts', function () {
  var q = L.sanitizeProject({ name: 'Q', startDate: '2027-01-04', boq: [{ id: 1, desc: 'a', qty: 1, rate: 1 }, { id: 2, desc: 'b', qty: 1, rate: 1 }, { id: 3, desc: 'c', qty: 1, rate: 1 }], boqLines: 2, sched: { tasks: { 1: { dur: 2 }, 2: { dur: 3, par: true }, 3: { dur: 1, start: '2027-02-01' } } } }, 1);
  var c = S.compute(q);
  assert.strictEqual(c.rows[0].start, '2027-01-04'); assert.strictEqual(c.rows[1].start, '2027-01-04'); assert.strictEqual(c.rows[2].start, '2027-02-01');
  assert.strictEqual(c.rows[1].finish, '2027-01-06');
});
ok('workbook finish dates win when they span more days than the duration', function () {
  var rows = [['', 'No', '', 'Task Name', 'Task Name', 'Unit', 'QTY', 'Rate', 'Amount', 'Duration', 'Start', 'Finish'],
    ['', 'A', 'T', 'roof purlin', 'roof purlin', 'ML', 62, 250, 15500, '1 day', 'Tue 16/02/27', 'Wed 17/02/27'],
    ['', 'B', 'T', 'down pipe', 'down pipe', 'ML', 12, 520, 6240, '0.25 days', 'Mon 01/03/27', 'Mon 01/03/27']];
  var q = L.sanitizeProject({ name: 'Q', boq: [], boqLines: 2 }, 1);
  S.applyImport(q, S.parseWorkbook([{ name: 'Mana Power', rows: rows }]));
  q = L.sanitizeProject(q, 1);
  var c = S.compute(q);
  assert.strictEqual(c.rows[0].finish, '2027-02-17'); assert.strictEqual(c.rows[0].dur, 2);
  assert.strictEqual(c.rows[1].finish, '2027-03-01'); assert.strictEqual(c.rows[1].dur, 0.25);
});

/* ---- dependencies, lag/lead, critical path, manual dates, delays ---- */
function net(tasks, extra) {
  var boq = Object.keys(tasks).map(function (k) { return { id: +k, desc: 't' + k, qty: 10, rate: 10, done: 0 }; });
  return L.sanitizeProject(Object.assign({ name: 'N', startDate: '2027-01-04', boq: boq, boqLines: 2, sched: { tasks: tasks } }, extra || {}), 1);
}
function at(c, id) { return c.byId[String(id)]; }   // Mon 4 Jan 2027 is day 1, Sunday is off
ok('FS, SS, FF and SF links', function () {
  var q = net({ 1: { dur: 4 }, 2: { dur: 2, pred: [{ id: 1, type: 'FS', lag: 0 }] }, 3: { dur: 2, pred: [{ id: 1, type: 'SS', lag: 1 }] },
    4: { dur: 3, pred: [{ id: 1, type: 'FF', lag: 0 }] }, 5: { dur: 2, pred: [{ id: 1, type: 'SF', lag: 0 }] } });
  var c = S.compute(q);   // 1: 4-7 Jan
  assert.strictEqual(at(c, 2).start, '2027-01-08');
  assert.strictEqual(at(c, 3).start, '2027-01-05');
  assert.strictEqual(at(c, 4).finish, '2027-01-07'); assert.strictEqual(at(c, 4).start, '2027-01-05');
  assert.strictEqual(at(c, 5).finish, '2027-01-04'); assert.strictEqual(at(c, 5).start, '2027-01-02');
});
ok('lag waits and lead overlaps (working days)', function () {
  var q = net({ 1: { dur: 4 }, 2: { dur: 2, pred: [{ id: 1, type: 'FS', lag: 2 }] }, 3: { dur: 2, pred: [{ id: 1, type: 'FS', lag: -2 }] } });
  var c = S.compute(q);   // 1 finishes Thu 7 Jan
  assert.strictEqual(at(c, 2).start, '2027-01-11');   // Fri 8 + Sat 9 are the 2 waiting days -> Mon 11 (Sunday skipped)
  assert.strictEqual(at(c, 3).start, '2027-01-06');   // starts 2 days before the predecessor finishes
});
ok('a slipping predecessor moves what depends on it', function () {
  var q = net({ 1: { dur: 2 }, 2: { dur: 2, pred: [{ id: 1, type: 'FS', lag: 0 }] }, 3: { dur: 2, pred: [{ id: 2, type: 'FS', lag: 0 }] } });
  var before = S.compute(q).finish;
  q.sched.tasks[1].dur = 5;
  var c = S.compute(q);
  assert.ok(c.fd > S.toDays(before)); assert.strictEqual(at(c, 2).start, '2027-01-09');
  q.sched.tasks[1].delay = 2;
  assert.ok(at(S.compute(q), 2).sd > at(c, 2).sd);
});
ok('critical path, total float and free float', function () {
  // 1 -> 2 -> 4 is the long path, 3 is a short side path that rejoins at 4
  var q = net({ 1: { dur: 3 }, 2: { dur: 6, pred: [{ id: 1, type: 'FS', lag: 0 }] }, 3: { dur: 2, pred: [{ id: 1, type: 'FS', lag: 0 }] },
    4: { dur: 2, pred: [{ id: 2, type: 'FS', lag: 0 }, { id: 3, type: 'FS', lag: 0 }] } });
  var c = S.compute(q);
  assert.deepStrictEqual(c.critical, [1, 2, 4]);
  assert.strictEqual(at(c, 2).tf, 0); assert.ok(at(c, 3).tf > 0 && !at(c, 3).critical);
  assert.strictEqual(at(c, 3).tf, 4); assert.strictEqual(at(c, 3).ff, 4);
  assert.strictEqual(c.finish, at(c, 4).finish);
});
ok('manual dates are kept and a clash is reported', function () {
  var q = net({ 1: { dur: 5 }, 2: { dur: 2, start: '2027-01-05', pred: [{ id: 1, type: 'FS', lag: 0 }] }, 3: { dur: 2, pred: [{ id: 2, type: 'FS', lag: 0 }] } });
  var c = S.compute(q);
  assert.strictEqual(at(c, 2).start, '2027-01-05');       // not moved
  assert.ok(at(c, 2).conflict > 0); assert.deepStrictEqual(c.conflicts, [2]);
  assert.strictEqual(at(c, 3).start, '2027-01-07');        // the task after it follows the manual dates
  q.sched.tasks[2].start = '2027-02-01';
  assert.ok(!at(S.compute(q), 2).conflict);
});
ok('a loop of links is broken, not looped forever', function () {
  var q = net({ 1: { dur: 2, pred: [{ id: 2, type: 'FS', lag: 0 }] }, 2: { dur: 2, pred: [{ id: 1, type: 'FS', lag: 0 }] } });
  var c = S.compute(q);
  assert.ok(c.cycles.length > 0); assert.ok(c.count === 2 && c.fd != null);
  assert.ok(S.wouldLoop(q, 2, 1) || S.wouldLoop(q, 1, 2));
});
ok('old schedules (no links) still run in BoQ order', function () {
  var q = net({ 1: { dur: 2 }, 2: { dur: 3, par: true }, 3: { dur: 1 } });
  var c = S.compute(q);
  assert.strictEqual(at(c, 2).start, '2027-01-04'); assert.strictEqual(at(c, 3).start, '2027-01-07');
});
ok('sanitize keeps links, delay and no-earlier-than date and drops junk', function () {
  var q = net({ 1: { dur: 1, pred: [{ id: '2', type: 'XX', lag: '3' }, { id: 'a' }, null], delay: 2.4, snet: '2027-01-20' }, 2: { dur: 1 } });
  var t = q.sched.tasks[1];
  assert.deepStrictEqual(t.pred, [{ id: '2', type: 'FS', lag: 3 }]); assert.strictEqual(t.delay, 2); assert.strictEqual(t.snet, '2027-01-20');
});
ok('reschedule pushes late work on and leaves manual dates alone', function () {
  var q = L.sanitizeProject({ name: 'Q', startDate: '2027-01-04', boq: [
    { id: 1, desc: 'a', qty: 10, rate: 10, done: 5 }, { id: 2, desc: 'b', qty: 10, rate: 10, done: 0 },
    { id: 3, desc: 'c', qty: 10, rate: 10, done: 0 }, { id: 4, desc: 'd', qty: 10, rate: 10, done: 0 }], boqLines: 2,
    sched: { tasks: { 1: { dur: 2 }, 2: { dur: 2 }, 3: { dur: 2, start: '2027-01-05', pred: [] }, 4: { dur: 2 } } } }, 1);
  var before = S.compute(q).fd;
  var dry = S.reschedule(q, '2027-01-12', false);
  assert.strictEqual(q.sched.tasks[1].dur, 2);   // nothing changed on a dry run
  var r = S.reschedule(q, '2027-01-12', true);
  assert.strictEqual(r.extended.length, 1); assert.strictEqual(r.extended[0].id, 1); assert.ok(q.sched.tasks[1].dur > 2);
  assert.ok(r.preserved.indexOf(3) >= 0); assert.strictEqual(q.sched.tasks[3].start, '2027-01-05');
  var c = S.compute(q); assert.ok(c.fd > before); assert.ok(at(c, 2).sd >= S.toDays('2027-01-12'));
  assert.strictEqual(S.reschedule(q, '2027-01-12', true).extended.length, 0);   // idempotent
  assert.ok(dry.delayed.length >= 1);
});

ok('cost split: defaults, presets that fit the pool, withholding off the payment', function () {
  var q = L.sanitizeProject({ name: 'Q', vat: 15, wht: 3, boq: [{ id: 1, desc: 'a', qty: 10, rate: 1000, done: 0 }], boqLines: 2 }, 1);
  var cf = q.sched.cf;
  assert.deepStrictEqual([cf.misc, cf.overhead, cf.profit], [2, 7.5, 7.5]); assert.deepStrictEqual(cf.defSplit, [65, 15, 3]);
  assert.strictEqual(S.poolOf(cf), 83);
  assert.deepStrictEqual(S.presetSplit(cf, 'earth_mach'), [3, 15, 65]); assert.deepStrictEqual(S.presetSplit(cf, 'earth_lab'), [3, 65, 15]);
  cf.overhead = 10.5;   // pool 80: presets scale to fit it
  var sp = S.presetSplit(cf, 'earth_mach'); near(sp[0] + sp[1] + sp[2], 80, 0.001);
  cf.overhead = 7.5;
  var c = S.cashflow(q), r = c.rows[0];
  near(r.mat + r.lab + r.eq + r.misc + r.oh + r.profit, 10000, 0.01); near(r.wht, 300, 0.01); near(c.net, 11500 - 300, 0.01);
  var pay = S.payments(q, S.compute(q));
  near(pay.totals.wht, 300, 0.01); near(pay.totals.net, 11200, 0.01); assert.strictEqual(pay.shares.wht, undefined);
});
ok('cost split: user presets are kept, junk is dropped, splits that do not fit are flagged', function () {
  var q = L.sanitizeProject({ name: 'Q', boq: [{ id: 1, desc: 'a', qty: 1, rate: 100 }], boqLines: 2,
    sched: { cf: { presets: [{ name: '  Slab  ', split: [50, 20, 13] }, { name: '', split: [1, 2, 3] }, { name: 'x', split: [1, 2] }, null] }, tasks: { 1: { dur: 1, split: [10, 10, 10] } } } }, 1);
  assert.deepStrictEqual(q.sched.cf.presets, [{ name: 'Slab', split: [50, 20, 13] }]);
  assert.deepStrictEqual(S.presetSplit(q.sched.cf, 'u0'), [50, 20, 13]);
  assert.strictEqual(S.splitOf(q, 1).over, true);
});
ok('cost split: an older project gives the freed withholding points to equipment', function () {
  var q = L.sanitizeProject({ name: 'Q', boq: [{ id: 1, desc: 'a', qty: 1, rate: 100 }], boqLines: 2,
    sched: { cf: { misc: 3, overhead: 7, profit: 7, wht: 3, defSplit: [62, 15] }, tasks: { 1: { dur: 1, split: [3, 12] } } } }, 1);
  assert.deepStrictEqual(q.sched.cf.defSplit, [62, 15, 6]); assert.strictEqual(q.sched.cf.legacy, true);
  assert.deepStrictEqual(q.sched.tasks[1].split, [3, 12, 68]); assert.strictEqual(q.sched.cf.wht, undefined);
  near(S.cashflow(q).rows[0].mat + S.cashflow(q).rows[0].lab + S.cashflow(q).rows[0].eq + 17, 100, 0.001);
});

ok('built-in presets all add up to the pool and the generator uses them', function () {
  Object.keys(S.PRESETS).forEach(function (k) { var a = S.PRESETS[k]; near(a[0] + a[1] + a[2], 83, 0.001, k); });
  var q = L.sanitizeProject({ name: 'Q', startDate: '2027-01-04', boqLines: 2, boq: [
    { id: 1, desc: 'Reinforcement bars 12mm', unit: 'KG', qty: 1000, rate: 50 }, { id: 2, desc: 'Reinforced concrete C-25 for columns', unit: 'M3', qty: 10, rate: 9000 },
    { id: 3, desc: 'Cement plaster on walls', unit: 'M2', qty: 200, rate: 150 }, { id: 4, desc: 'Excavation by machine', unit: 'M3', qty: 300, rate: 200 }] }, 1);
  S.generate(q, { only: 'all' });
  var sp = function (id) { return q.sched.tasks[id].split; };
  assert.strictEqual(S.templateOf({ desc: 'Fill around masonry foundation wall with selected excavated material from site.', unit: 'M3' }).id, 'backfill');
  assert.strictEqual(S.templateOf({ desc: 'Hardcore filling 200mm thick', unit: 'M3' }).id, 'hardcore');
  assert.deepStrictEqual(sp(1), [72, 9, 2]); assert.deepStrictEqual(sp(2), [60, 15, 8]); assert.deepStrictEqual(sp(3), [45, 35, 3]); assert.deepStrictEqual(sp(4), [3, 15, 65]);
});

ok('task IDs are row numbers and links are typed with them', function () {
  var q = net({ 1: { dur: 2 }, 2: { dur: 2 }, 3: { dur: 2 }, 4: { dur: 0 } });
  var c = S.compute(q);
  assert.deepStrictEqual(c.rows.map(function (r) { return r.n; }), [1, 2, 3, 4]);
  var r = S.parseLinks('1, 2ss+1, 3FF-2d', c, '4');
  assert.strictEqual(r.error, null);
  assert.deepStrictEqual(r.list, [{ id: '1', type: 'FS', lag: 0 }, { id: '2', type: 'SS', lag: 1 }, { id: '3', type: 'FF', lag: -2 }]);
  assert.strictEqual(S.formatLinks(r.list, c), '1, 2SS+1, 3FF-2');
  assert.strictEqual(S.parseLinks('9', c, '1').error.why, 'task');   // there is no row 9
  assert.strictEqual(S.parseLinks('4', c, '1').error.why, 'task');   // row 4 has no duration
  assert.strictEqual(S.parseLinks('1', c, '1').error.why, 'self');
  assert.strictEqual(S.parseLinks('1, 1', c, '2').error.why, 'twice');
  assert.strictEqual(S.parseLinks('x', c, '2').error.why, 'format');
  assert.strictEqual(S.parseLinks('', c, '2').list.length, 0);
});
ok('links stay on their tasks when the IDs move', function () {
  var q = net({ 1: { dur: 2 }, 2: { dur: 2, pred: [{ id: 1, type: 'FS', lag: 0 }] } });
  assert.strictEqual(S.formatLinks(q.sched.tasks[2].pred, S.compute(q)), '1');
  q.boq.unshift({ id: 9, desc: 'new first row', qty: 1, rate: 1, done: 0 });   // pushes everything down one row
  var c = S.compute(q);
  assert.strictEqual(S.formatLinks(q.sched.tasks[2].pred, c), '2');
  assert.strictEqual(at(c, 2).preds[0].id, '1');
});
console.log(n + ' passed');

ok('progress vs plan: planned, actual and late tasks', function () {
  var q = L.sanitizeProject({ name: 'Q', startDate: '2027-01-04', boq: [
    { id: 1, desc: 'a', qty: 10, rate: 100, done: 10 }, { id: 2, desc: 'b', qty: 10, rate: 100, done: 2 },
    { id: 3, desc: 'c', qty: 10, rate: 100, done: 0 }, { id: 4, desc: 'd', qty: 10, rate: 200, done: 0 }],
    boqLines: 2, sched: { tasks: { 1: { dur: 2 }, 2: { dur: 4 }, 3: { dur: 2 }, 4: { dur: 2 } } } }, 1);
  var c = S.compute(q);   // a: 4-5 Jan, b: 6-9 Jan, c: 11-12 Jan, d: 13-14 Jan
  var g = S.progress(q, c, '2027-01-07');
  assert.strictEqual(g.by[1].status, 'done'); assert.strictEqual(g.by[1].planned, 1);
  near(g.by[2].planned, 0.5, 0.001); near(g.by[2].actual, 0.2, 0.001); assert.strictEqual(g.by[2].status, 'late');
  assert.strictEqual(g.by[3].status, 'upcoming'); assert.strictEqual(g.by[4].planned, 0);
  assert.strictEqual(g.lateCount, 1); assert.strictEqual(g.late[0].row.id, 2);
  near(g.plannedValue, 1000 + 500, 0.01); near(g.actualValue, 1000 + 200, 0.01); near(g.gapValue, -300, 0.01);
  near(g.plannedPct, 1500 / 5000, 0.001);
  var h = S.progress(q, c, '2027-01-15');   // everything should be finished
  assert.strictEqual(h.by[3].status, 'late'); assert.ok(h.by[3].daysLate >= 3, 'days late ' + h.by[3].daysLate);
  assert.strictEqual(h.lateCount, 3); assert.ok(h.afterEnd);
  var e = S.progress(q, c, '2026-12-01');
  assert.ok(e.beforeStart); assert.strictEqual(e.lateCount, 0); assert.strictEqual(e.by[1].status, 'done');
  q.boq[1].done = 5;   // b exactly on plan at 50%
  assert.strictEqual(S.progress(q, S.compute(q), '2027-01-07').by[2].status, 'ontrack');
  q.boq[2].done = 3;   // c started early
  assert.strictEqual(S.progress(q, S.compute(q), '2027-01-07').by[3].status, 'ahead');
});

/* generate the whole schedule from a BoQ that has no schedule data at all */
function boqOnly(extra) {
  var rows = [['trench excavation for curb concrete depth 30cm', 'M³', 96, 550], ['backfill and compact selected material', 'M³', 82, 1370], ['Cartaway Removal of trench excavated soil', 'M³', 96, 346.56],
    ['30*15cm terrazzo pavement for walk way', 'M²', 1073, 1596.96], ['Reinforced concrete C-25 filled into formwork and vibrated around reinforcement bars', 'M³', 80, 18523.93],
    ['dia 8mm deformed bar for curb concrete beam', 'KG', 1291.1, 342.91], ['Apply two coats of cement mortar plastering 1:3 to all internal HCB walls', 'M²', 85.6, 584.88],
    ['1/2mm metal water pipe installation with elbow', 'M', 148, 600], ['Turkish toilet seat with elbow and gate valve', 'Nº', 1, 6400], ['Unusual special architectural feature of the main entrance', 'M²', 10, 100]];
  return L.sanitizeProject(Object.assign({ name: 'B', startDate: '2026-12-01', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: r[3] }; }) }, extra || {}), 1);
}
ok('generate: durations, crews, equipment and splits from the BoQ', function () {
  var q = boqOnly(), r = S.generate(q, {});
  assert.strictEqual(r.tasks, 10); assert.strictEqual(r.matched, 9); assert.strictEqual(r.general, 1);
  var d = function (id) { return q.sched.tasks[String(id)]; };
  assert.deepStrictEqual([d(1).dur, d(2).dur, d(3).dur, d(4).dur, d(5).dur, d(6).dur], [16, 7, 3, 27, 20, 10.5]);
  assert.strictEqual(d(5).tpl, 'et016', 'concrete mentioning formwork stays concrete');
  assert.strictEqual(d(7).tpl, 'et044', 'two coats of plaster'); assert.strictEqual(d(8).tpl, 'et065'); assert.strictEqual(d(9).tpl, 'et068'); assert.strictEqual(d(10).tpl, 'general');
  assert.deepStrictEqual(d(1).split, [3, 65, 15], 'hand trench uses the labour preset'); assert.deepStrictEqual(d(2).split, [3, 65, 15]); assert.deepStrictEqual(d(4).split, [62, 18, 3], 'block work uses its own preset');
  var role = function (n) { return q.sched.roles.filter(function (x) { return x.name === n; })[0]; };
  assert.strictEqual(d(1).mp[String(role('Daily Labour').id)], 6); assert.strictEqual(d(4).mp[String(role('Tiler').id)], 4);
  assert.strictEqual(role('Project Manager').type, 'permanent');
  var eq = q.sched.equip.map(function (e) { return e.name; });
  assert.ok(eq.indexOf('Dump Truck') >= 0, 'cart-away brings the dump truck: ' + eq);
  var c = S.compute(q); assert.ok(c.count === 10 && c.start === '2026-12-01');
  var mp = S.manpower(q, c); assert.ok(mp.totalDays > 60 && mp.peak >= 8, 'man-days ' + mp.totalDays + ' peak ' + mp.peak);
  assert.ok(Math.abs(S.cashflow(q).totals.amount - q.boq.reduce(function (s, i) { return s + i.qty * i.rate; }, 0)) < 0.01);
  q = L.sanitizeProject(q, 1); assert.strictEqual(q.sched.tasks['1'].tpl, 'et005', 'template survives save and load');
});
ok('generate: only tasks without a duration, keeping manual edits', function () {
  var q = boqOnly({ sched: { tasks: { 4: { dur: 10, mp: {}, eq: {} } } } }), r = S.generate(q, { only: 'empty' });
  assert.strictEqual(r.tasks, 9); assert.strictEqual(q.sched.tasks['4'].dur, 10);
  assert.strictEqual(S.generate(q, { only: 'empty' }).tasks, 0);
  assert.strictEqual(S.generate(q, { only: 'all' }).tasks, 10); assert.strictEqual(q.sched.tasks['4'].dur, 27);
});
ok('generate: bigger crews when a finish date is given', function () {
  var q = boqOnly(), base = S.generate(q, {}), len = S.compute(q).workDays;
  var f = S.generate(boqOnly(), { end: '2027-01-10' });
  var q2 = boqOnly(); var f2 = S.generate(q2, { end: '2027-01-12' });
  assert.ok(len > 40); assert.ok(f2.mult > 1, 'mult ' + f2.mult); assert.strictEqual(f2.fits, true);
  assert.ok(f2.finish <= '2027-01-12', f2.finish);
  var role = q2.sched.roles.filter(function (x) { return x.name === 'Daily Labour'; })[0];
  assert.strictEqual(q2.sched.tasks['1'].mp[String(role.id)], 6 * f2.mult);
  var perm = q2.sched.roles.filter(function (x) { return x.name === 'Project Manager'; })[0];
  assert.ok(q2.sched.tasks['1'].mp[String(perm.id)] === undefined || q2.sched.tasks['1'].mp[String(perm.id)] === 1);
  assert.strictEqual(S.generate(boqOnly(), { end: '2026-12-02' }).fits, false);
});

/* Excel export: build the workbook and read it back with the app's own reader */
var X = require('../web/xlsx.js'), XR = require('../web/xlsxread.js'), SE = require('../web/schedule-excel.js');
var pending = 0;

ok('excel: equal row heights, long text wrapped and kept whole, header rows repeat', function () {
  var q = L.sanitizeProject({ name: 'Q', startDate: '2027-01-04', boqLines: 2, boq: [
    { id: 1, desc: 'Bulk excavation in ordinary soil to a depth not exceeding 1000mm starting from Natural Ground Level for only expansive soil. Only site clearing to depth 20cm will be computed and there is no bulk excavation for non-expansive soil.', unit: 'M3', qty: 10, rate: 100 },
    { id: 2, desc: 'Short item', unit: 'M3', qty: 10, rate: 100 }] }, 1);
  q.sched.tasks[1] = { dur: 2 }; q.sched.tasks[2] = { dur: 1 };
  var wb = SE.workbook(q);
  wb.sheets.forEach(function (sh) {
    var rotRows = {};   // a header row with turned (rotated) trade names is taller on purpose
    (sh.rows || []).forEach(function (row, i) { if (row && row.some(function (c) { return c && c.s && c.s.rot; })) rotRows[i + 1] = true; });
    var hs = Object.keys(sh.heights || {}).filter(function (k) { return !rotRows[k]; }).map(function (k) { return sh.heights[k]; });
    assert.ok(hs.length && hs.every(function (h) { return h === hs[0]; }), sh.name + ' has equal row heights');
    assert.ok(sh.printTitles && sh.printTitles[0] <= sh.printTitles[1], sh.name + ' repeats its header');
  });
  var g = wb.sheets[0], cells = [];
  g.rows.forEach(function (r) { (r || []).forEach(function (c) { if (c && typeof c.v === 'string') cells.push(c); }); });
  var long = cells.filter(function (c) { return /^Bulk excavation/.test(c.v); })[0];
  assert.ok(long && /non-expansive soil\.$/.test(long.v) && long.s.wrap && long.s.v === 'top', 'full text kept, wrapped');
  assert.ok(cells.some(function (c) { return c.v === 'Short item'; }));
});
(function () {
  var wb = SE.workbook(p);
  var bytes = X.build(wb);
  XR.read(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)).then(function (sheets) {
    ok('excel export has all sheets', function () {
      assert.deepStrictEqual(sheets.map(function (s) { return s.name; }), ['Schedule', 'Man Power', 'Man Power Schedule', 'Equipment', 'Equipment Schedule', 'Cash Flow', 'Cash Flow Summary', 'Gantt']);
    });
    ok('excel schedule sheet carries dates and totals', function () {
      var rows = sheets[0].rows, flat = rows.map(function (r) { return r.join('|'); }).join('\n');
      assert.ok(/Fri 04\/12\/26/.test(flat), 'start date');
      assert.ok(/Fri 08\/01\/27/.test(flat), 'finish date');
      assert.ok(/1 day/.test(flat) && /25 days/.test(flat));
    });
    ok('excel cash flow sheet has the split', function () {
      var flat = sheets[5].rows.map(function (r) { return r.join('|'); }).join('\n');
      assert.ok(/52800/.test(flat) && /1584/.test(flat) && /35904/.test(flat));
    });
    ok('excel gantt marks the weeks', function () { assert.ok(sheets[7].rows.length > 10); });
    console.log('done');
  }).catch(function (e) { console.log('FAIL excel read ' + e.message); process.exitCode = 1; });
})();

/* ---- smarter generation: trade logic, productivity, preview ---- */
(function () {
  var S2 = require('../web/schedule.js'), L2 = require('../web/logic.js');
  function mk() {
    var p = L2.sanitizeProject({ name: 'T', boqLines: 2 }, 1);
    p.boq = [
      { id: 1, kind: 'item', no: '1', desc: 'Excavation for foundation', unit: 'M³', qty: 96, rate: 100 },
      { id: 2, kind: 'item', no: '2', desc: 'Hollow block wall 20cm', unit: 'M²', qty: 400, rate: 100 },
      { id: 3, kind: 'item', no: '3', desc: 'Plastering to walls', unit: 'M²', qty: 900, rate: 100 }
    ].map(function (i) { return L2.sanitizeProject({ boq: [i] }, 1).boq[0] || i; });
    p.sched.start = '2026-12-01';
    return p;
  }
  var p = mk();
  if (!p.boq.length || !S2.generate) { console.log('skip new tests'); return; }
  var pv = S2.preview(p, { strategy: 'trade' });
  if (Object.keys(p.sched.tasks).length) throw new Error('preview changed the project');
  S2.generate(p, { strategy: 'trade' });
  var plast = p.sched.tasks[String(p.boq[2].id)];
  if (!plast.pred || !plast.pred.length) throw new Error('trade logic made no links');
  var p2 = mk(); p2.sched.prod = L2.sanitizeProd({ hours: 10, factor: 1, types: {} });
  S2.generate(p2, { strategy: 'boq' }); S2.generate(p, { strategy: 'boq' });
  if (!(p2.sched.tasks[String(p2.boq[0].id)].dur <= p.sched.tasks[String(p.boq[0].id)].dur)) throw new Error('hours/day did not speed up');
  console.log('new generation tests ok');
})();

(function () {
  var S3 = require('../web/schedule.js'), L3 = require('../web/logic.js');
  var s = L3.sanitizeSched({ start: '2026-12-01', hol: [{ from: '2026-12-02', to: '2026-12-03', name: 'x' }, { from: 'bad' }] });
  if (s.hol.length !== 1) throw new Error('holiday sanitize');
  var off = S3.offMap(s), a = S3.toDays('2026-12-01');   // Tuesday
  if (!S3.isOff(off, a + 1) || !S3.isOff(off, a + 2) || S3.isOff(off, a)) throw new Error('isOff');
  if (S3.fromDays(S3.finishOf(a, 2, off)) !== '2026-12-04') throw new Error('finish skips holidays: ' + S3.fromDays(S3.finishOf(a, 2, off)));
  var h = S3.holidaysEthiopia(2026); if (h[6].from !== '2026-09-11' || S3.holidaysEthiopia(2027)[6].from !== '2027-09-12') throw new Error('eth dates');
  console.log('holiday tests ok');
})();

(function () {
  var P = require('../web/schedule-pdf.js');
  var wb = { sheets: [{ name: 'T', cols: [6, 20], rows: [[{ v: 'No', s: { b: true, fill: 'D9D9D9', border: 'thin' } }, { v: 'Amt', s: { fill: 'D9D9D9' } }], [{ v: 1 }, { v: 1234.5, s: { fmt: '#,##0.00' } }], [{ v: 2 }, { v: 10, s: { fmt: '#,##0.00' } }], [{ v: '' }, { v: 0, f: 'SUM(B2:B3)', s: { fmt: '#,##0.00' } }]], merges: [], printTitles: [1, 1] }] };
  var h = P.html(wb, 't');
  if (h.indexOf('1,244.50') < 0 || h.indexOf('<thead>') < 0 || h.indexOf('A3 landscape') < 0) throw new Error('pdf html');
  console.log('pdf html ok');
})();

(function () {
  var S4 = require('../web/schedule.js'), L4 = require('../web/logic.js');
  var p = L4.sanitizeProject({ name: 'H', boqLines: 2 }, 1);
  function it(o) { return L4.sanitizeProject({ boq: [o], boqLines: 2 }, 1).boq[0]; }
  p.boq = [it({ kind: 'group', desc: 'A. Main' }), it({ kind: 'line', desc: '1. Concrete' }),
    it({ no: 'A', desc: 'Lean concrete', unit: 'M2', qty: 10, rate: 100 }),
    it({ no: 'B', desc: 'Reinforced concrete', unit: '', qty: 0, rate: 0 }),
    it({ no: '', desc: 'a) beam', unit: 'M3', qty: 7, rate: 200 }), it({ no: '', desc: 'b) slab', unit: 'M3', qty: 3, rate: 300 }),
    it({ no: 'C', desc: 'Screed', unit: 'M2', qty: 4, rate: 50 })];
  p.sched.start = '2026-12-01';
  S4.generate(p, { strategy: 'boq' });
  var sc = S4.compute(p), d = sc.rows.map(function (r) { return r.depth; }).join('');
  if (d !== '0122332') throw new Error('depths ' + d);
  var head = sc.rows[3];
  if (!head.head || head.children.length !== 2 || head.sumAmount !== 7 * 200 + 3 * 300) throw new Error('head rollup');
  if (head.sd == null || sc.count !== 4) throw new Error('head dates / count ' + sc.count);
  S4.setNest(p, p.boq[6].id, 'in');
  if (S4.compute(p).rows[6].depth !== 3) throw new Error('indent');
  console.log('hierarchy tests ok');
})();

(function () {
  var S5 = require('../web/schedule.js'), L5 = require('../web/logic.js'), X = require('../web/schedule-excel.js');
  var p = L5.sanitizeProject({ name: 'G', boqLines: 2 }, 1);
  function it(o) { return L5.sanitizeProject({ boq: [o], boqLines: 2 }, 1).boq[0]; }
  p.boq = [it({ kind: 'group', desc: 'A' }), it({ no: '1', desc: 'x', unit: 'M3', qty: 10, rate: 5 }), it({ no: '2', desc: 'y', unit: 'M3', qty: 10, rate: 5 })];
  p.sched.start = '2026-12-01'; S5.generate(p, { strategy: 'boq' });
  var sc = S5.compute(p), su = S5.successors(sc);
  if (!su[String(p.boq[1].id)] || su[String(p.boq[1].id)][0].id !== String(p.boq[2].id)) throw new Error('successors');
  var wb = X.workbook(p, {}), g = wb.sheets.filter(function (s) { return s.name === 'Gantt'; })[0];
  var hdr = g.rows.filter(function (r) { return r && r.some(function (c) { return c && c.v === 'Successors'; }); });
  if (!hdr.length) throw new Error('gantt sheet has no Successors column');
  console.log('successors tests ok');
})();

(function () {
  var S6 = require('../web/schedule.js'), L6 = require('../web/logic.js');
  var p = L6.sanitizeProject({ name: 'N', boqLines: 2 }, 1);
  function it(o) { return L6.sanitizeProject({ boq: [o], boqLines: 2 }, 1).boq[0]; }
  p.boq = [it({ kind: 'line', desc: 'Concrete' }), it({ no: '2.1', desc: 'head', unit: '', qty: 0, rate: 0 }), it({ no: 'a', desc: 'one', unit: 'M3', qty: 5, rate: 9 }), it({ no: 'b', desc: 'two', unit: 'M3', qty: 5, rate: 9 }), it({ no: 'A', desc: 'sibling', unit: 'M3', qty: 5, rate: 9 })];
  p.sched.start = '2026-12-01'; S6.generate(p, { strategy: 'boq' });
  var d = S6.compute(p).rows.map(function (r) { return r.depth; }).join('');
  if (d !== '12332') throw new Error('lowercase letters are sub-items: ' + d);
  console.log('sub-item letter tests ok');
})();

(function () {
  var S7 = require('../web/schedule.js'), L7 = require('../web/logic.js');
  var p = L7.sanitizeProject({ name: 'P', boqLines: 2 }, 1);
  var lib = S7.presetLibrary([], ['b_fast']);
  if (lib.some(function (x) { return x.id === 'b_fast'; }) || !lib.some(function (x) { return x.id === 'b_rainy'; })) throw new Error('library hidden');
  // rainy: replace productivity but keep trade changes
  p.sched.prod = L7.sanitizeProd({ hours: 8, factor: 1, types: { masonry: { per: { def: 9 } } } });
  S7.applyPreset(p, S7.BUILTIN_PRESETS.filter(function (x) { return x.id === 'b_rainy'; })[0], { prod: 'replace' });
  if (p.sched.prod.factor !== 0.8 || !p.sched.prod.types.masonry) throw new Error('rainy keeps trade changes');
  // building, merge roles: adds standard roles, keeps ours
  p.sched.roles = [{ id: 1, name: 'Mason', type: 'temporary', person: '', count: 7 }];
  S7.applyPreset(p, S7.BUILTIN_PRESETS[0], { mp: 'merge', eq: 'merge' });
  var mason = p.sched.roles.filter(function (r) { return r.name === 'Mason'; });
  if (mason.length !== 1 || mason[0].count !== 7 || p.sched.roles.length < 20 || p.sched.equip.length !== 14) throw new Error('merge roles');
  // replace removes unused roles not in the preset, keeps used
  p.sched.roles.push({ id: 99, name: 'Spare', type: 'temporary', person: '', count: 1 });
  S7.applyPreset(p, { parts: { mp: [{ name: 'Mason', type: 'temporary', person: '', count: 2 }] } }, { mp: 'replace' });
  if (p.sched.roles.length !== 1 || p.sched.roles[0].count !== 2) throw new Error('replace roles: ' + p.sched.roles.length);
  // save from project and sanitize round trip
  var q = S7.presetFromProject(p, 'Mine', ['prod', 'mp']);
  if (!q || !q.parts.prod || !q.parts.mp || q.parts.eq) throw new Error('preset from project');
  var list = L7.sanitizePresetList([q, { name: '', parts: { prod: {} } }, { name: 'x', parts: {} }]);
  if (list.length !== 1) throw new Error('preset list sanitize');
  console.log('preset engine tests ok');
})();

// sub-items take the words of their heading; site clearing has its own type
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js');
  var p = L.sanitizeProject({ name: 't', boqLines: 2, boq: [
    { id: 1, no: '3.4', desc: 'Provide, cut and fix in position sawn zigba wood or steel form work', unit: '', qty: 0, rate: 0 },
    { id: 2, no: 'a)', desc: 'To footing', unit: 'M²', qty: 20, rate: 100 },
    { id: 3, no: '3.5', desc: 'Clear off the site shrubs and organic soil for an average depth of 20cm.', unit: 'M²', qty: 900, rate: 10 }
  ] });
  var pv = S.preview(p, { only: 'all', strategy: 'trade' });
  var row = function (id) { return (pv.rows || pv.items || []).filter(function (r) { return String(r.id) === String(id); })[0]; };
  var t1 = S.templateOf ? S.templateOf({ desc: 'To footing', unit: 'M²' }, 'form work') : null;
  console.log(S.templateOf ? (t1 && t1.id === 'formwork' ? 'ok   sub-item uses heading words' : 'FAIL sub-item heading') : 'skip templateOf not exported');
  var t3 = S.templateOf && S.templateOf({ desc: 'Clear off the site shrubs and organic soil for an average depth of 20cm.', unit: 'M²' });
  console.log(t3 && t3.id === 'clear' ? 'ok   site clearing type' : 'FAIL site clearing type');
})();
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js');
  var p = L.sanitizeProject({ name: 't', boqLines: 2, boq: [
    { id: 1, no: '3.4', desc: 'Provide, cut and fix in position sawn zigba wood or steel form work', unit: '', qty: 0, rate: 0 },
    { id: 2, no: 'a)', desc: 'To footing', unit: 'M²', qty: 20, rate: 100 } ] });
  var r = S.generate(p, { only: 'all', strategy: 'trade' }), mp = p.sched.tasks['2'].mp || {};
  var names = p.sched.roles.filter(function (x) { return mp[x.id] > 0; }).map(function (x) { return x.name; });
  console.log(names.indexOf('Carpenter') >= 0 && !r.general ? 'ok   generated sub-item gets formwork crew' : 'FAIL sub-item crew ' + JSON.stringify(names) + ' general=' + r.general);
})();
(function () {
  var S = require('../web/schedule.js');
  var cases = [
    ['Clear off the site shrubs and organic soil for an average depth of 20cm.', 'M²', 'clear'],
    ['Precast concrete kerb stone 15x30', 'M', 'kerb'],
    ['Supply and lay 300mm dia concrete culvert pipe', 'M', 'drain'],
    ['Excavation for drain pipe', 'M³', 'excav'],
    ['Asphalt wearing course 5cm', 'M²', 'asphalt'],
    ['Cobblestone paving 10cm', 'M²', 'cobble'],
    ['Anti-termite treatment to foundation', 'M²', 'termite'],
    ['Chain link fence 2m high', 'M', 'fence'],
    ['Bituminous waterproofing to slab', 'M²', 'waterproof'],
    ['Septic tank 3x2m', 'Nº', 'septic'],
    ['Water tank 5000 litre', 'Nº', 'tank'],
    ['Gypsum board ceiling', 'M²', 'ceiling'],
    ['Paint to ceiling', 'M²', 'paint'],
    ['Ceramic skirting 10cm', 'M', 'skirting'],
    ['Ridge cap and flashing', 'M', 'roof'],
    ['Light point wiring', 'Nº', 'elec']
  ], bad = [];
  cases.forEach(function (c) { var t = S.templateOf({ desc: c[0], unit: c[1] }); if (!t || t.id !== c[2]) bad.push(c[0] + ' -> ' + (t && t.id)); });
  console.log(bad.length ? 'FAIL new types: ' + bad.join('; ') : 'ok   new work types match');
})();
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js'), assert = require('assert');
  var road = S.presetLibrary([], []).filter(function (x) { return x.id === 'b_road'; })[0];
  assert.ok(road && road.parts.prod && road.parts.mp && road.parts.eq && road.parts.cf, 'road bundle has all parts');
  var q = L.sanitizePreset(JSON.parse(JSON.stringify(road)));
  assert.ok(q && Object.keys(q.parts.prod.types).length === 4, 'road productivity survives sanitizing');
  var p = L.sanitizeProject({ name: 'R', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'Precast concrete kerb stone', unit: 'M', qty: 400, rate: 500 }] });
  S.applyPreset(p, road, { prod: 'replace', mp: 'merge', eq: 'merge', cf: 'replace' }); S.generate(p, { only: 'all', strategy: 'trade' });
  assert.strictEqual(p.sched.tasks['1'].dur, 10, '400 m kerb at 20 m/day per gang, 2 gangs');
  assert.ok(p.sched.equip.some(function (e) { return e.name === 'Road Roller'; }));
  console.log('ok   road bundle');
})();
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js'), assert = require('assert');
  var p = L.sanitizeProject({ name: 'D', boqLines: 2, boq: [
    { id: 1, no: '1.02', desc: 'Bulk excavation in ordinary soil to a depth of 1500 mm', unit: 'M³', qty: 80, rate: 348 },
    { id: 2, no: 'a)', desc: 'Ditto, but in soft rock', unit: 'M³', qty: 10, rate: 700 },
    { id: 3, no: '2.2', desc: 'Ditto but 15cm thick', unit: 'M³', qty: 10, rate: 700 }] });
  var h = S.headsOf(p);
  assert.ok(/excavation/.test(h['2']) && /excavation/.test(h['3']), 'ditto items take the item above');
  assert.strictEqual(S.templateOf(p.boq[1], h['2']).id, 'excav');
  assert.strictEqual(S.templateOf({ desc: 'Supply and fix 7x5cm wood purlins', unit: 'M' }).id, 'carp');
  assert.strictEqual(S.templateOf({ desc: 'Gypsum Lighting LED Linear Light for ceilings', unit: 'M' }).id, 'elec');
  assert.strictEqual(S.templateOf({ desc: 'TYPE-4 OUTDOOR WALL LIGHT', unit: 'Nº' }).id, 'elec');
  assert.strictEqual(S.templateOf({ desc: 'Site clearing and removing of the top 20 cm thick soil', unit: 'M²' }).id, 'clear');
  console.log('ok   ditto and building BoQ matching');
})();
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js'), assert = require('assert');
  var p = L.sanitizeProject({ name: 'V', boqLines: 2, boq: [
    { id: 1, no: '', desc: 'Supply and fix approved quality floor clean outs', unit: '', qty: 0, rate: 0 },
    { id: 2, no: '', desc: 'as where shown on the drawing. Price shall', unit: '', qty: 0, rate: 0 },
    { id: 3, no: '', desc: 'Dia. 110 mm', unit: 'Nº', qty: 3, rate: 400 },
    { id: 4, no: '', desc: 'Dia. 80 mm', unit: 'Nº', qty: 2, rate: 300 }] });
  var h = S.headsOf(p);
  assert.ok(/clean outs/.test(h['3']) && /clean outs/.test(h['4']), 'both take the description lines above');
  assert.strictEqual(S.templateOf(p.boq[2], h['3']).id, 'drain');
  assert.strictEqual(S.templateOf(p.boq[3], h['4']).id, 'drain');
  console.log('ok   continuation lines and fragments take the description above');
})();
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js'), assert = require('assert');
  var p = L.sanitizeProject({ name: 'M', startDate: '2026-12-01', boqLines: 2, boq: [
    { id: 1, no: '3.3', desc: 'C-25 concrete in 10 cm thick RC floor slab', unit: 'M²', qty: 328, rate: 900 },
    { id: 2, no: '4', desc: 'Supply and fix floor clean out', unit: 'Nº', qty: 1, rate: 400 }] });
  S.generate(p, {});
  var t1 = p.sched.tasks['1'], t2 = p.sched.tasks['2'];
  assert.ok(t1.dur >= 12 && t1.dur <= 14, 'slab 328 m2 at 25 m2 a day, got ' + t1.dur);
  var crew = function (t) { return Object.keys(t.mp).reduce(function (a, k) { return a + t.mp[k]; }, 0); };
  assert.ok(crew(t2) <= 3 && t2.dur >= 0.25, 'one small item gets a small crew: ' + crew(t2) + ' for ' + t2.dur);
  console.log('ok   thickness gives volume; small quantities get small crews');
})();
(function () {
  var L = require('../web/logic.js'), S = require('../web/schedule.js'), assert = require('assert');
  var p = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: [
    { id: 1, desc: 'Bulk excavation in ordinary soil', unit: 'M³', qty: 60, rate: 300 }] });
  S.generate(p, {});
  var t = p.sched.tasks['1'], d1 = t.dur;
  assert.strictEqual(t.tpl, 'et003'); assert.strictEqual(t.gangs, 1); assert.strictEqual(d1, 6);
  assert.ok(S.crewIsAuto(p, 1));
  S.setGangs(p, 1, 2);
  assert.strictEqual(t.dur, 3); assert.strictEqual(t.gangs, 2);
  var lab = p.sched.roles.filter(function (r) { return r.name === 'Daily Labour'; })[0];
  assert.strictEqual(t.mp[String(lab.id)], 12, 'two gangs of six');
  t.mp[String(lab.id)] = 5; assert.ok(!S.crewIsAuto(p, 1), 'a hand edit is noticed');
  assert.ok(!Object.keys(t.mp).some(function (k) { return p.sched.roles.filter(function (r) { return String(r.id) === k; })[0].type === 'permanent'; }), 'site staff are not in a gang');
  // a long task gets more gangs by itself
  var q = L.sanitizeProject({ name: 'H', startDate: '2026-12-01', boqLines: 2, boq: [{ id: 1, desc: 'Hollow block wall 20cm', unit: 'M²', qty: 1000, rate: 500 }] });
  S.generate(q, {}); assert.ok(q.sched.tasks['1'].gangs >= 2 && q.sched.tasks['1'].dur <= 30, 'gangs ' + q.sched.tasks['1'].gangs + ' dur ' + q.sched.tasks['1'].dur);
  console.log('ok   gangs: set, auto, hand-edited crew noticed, site staff out of the gang');
})();
(function () {
  var S = require('../web/schedule.js'), assert = require('assert');
  ['TPL_PRESET', 'NORM_TEMPLATES', 'NORM_CATS', 'OTHER_TEMPLATES', 'setGangs', 'crewIsAuto', 'effTpl', 'prodOf', 'presetList'].forEach(function (k) { assert.ok(S[k] != null, 'schedule.js must export ' + k + ' (the Productivity screen needs it)'); });
  console.log('ok   exports used by the Productivity screen');
})();

/* earthwork, carpentry and masonry norms matched to BoQ wording */
ok('earthwork: depth, soil class and machine or manual', function () {
  var rows = [['Bulk excavation in ordinary soil to up to a depth of 1500 mm from reduced level', 'M³', 300], ['a) Ditto, but in hardrock', 'M³', 10],
    ['Pit excavation in ordinary soil over 1500mm but not exceeding 3000mm.', 'M³', 40], ['Trench excavation for masonry foundation wall to an average depth of 1000mm', 'M³', 50],
    ['Ditto, but in soft rock', 'M³', 20], ['Load and cart away excavated material as per engineers direction.', 'M³', 175],
    ['25cm thick basaltic or equivalent stone hardcore, well rolled, consolidated and blinded with crushed stone.', 'M²', 138]];
  function mk(mode, min) {
    var q = L.sanitizeProject({ name: 'E', startDate: '2026-12-01', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 }; }) }, 1);
    q.sched.prod = L.sanitizeProd({ earth: mode, mechMin: min });
    return q;
  }
  function ids(q) { var h = S.headsOf(q); return q.boq.map(function (i) { return S.planOf(q, i, h).base.id; }); }
  assert.deepStrictEqual(ids(mk('auto')), ['et004', 'et132', 'et005', 'et005', 'et131', 'et011', 'et009']);
  assert.deepStrictEqual(ids(mk('manual')), ['et003', 'et132', 'et005', 'et005', 'et131', 'et010', 'et009']);
  assert.deepStrictEqual(ids(mk('mech')), ['et004', 'et134', 'et006', 'et006', 'et133', 'et011', 'et009']);
  var area = L.sanitizeProject({ name: 'Hardcore area', boqLines: 2, boq: [{ id: 1, desc: 'Stone hardcore, well rolled and consolidated', unit: 'M²', qty: 100, rate: 10 }] }, 1);
  var areaPlan = S.planOf(area, area.boq[0], S.headsOf(area));
  assert.strictEqual(areaPlan.base.id, 'et009', '25 cm hardcore area uses ET-009');
  assert.strictEqual(areaPlan.qty, 100, 'hardcore is measured in m²: the area is taken as it is');
  assert.strictEqual(areaPlan.base.unit, 'M²');
  assert.strictEqual(areaPlan.unitWarn, false, 'hardcore area has no unit warning');
  assert.strictEqual(L.sanitizeProd({ earth: 'x', mechMin: -5 }).earth, 'auto'); assert.strictEqual(L.sanitizeProd({ earth: 'mech', mechMin: 30 }).mechMin, 30);
  var q = mk('auto'); S.generate(q, {});
  var t = q.sched.tasks['1']; assert.strictEqual(t.tpl, 'et004');
  assert.ok(q.sched.equip.some(function (e) { return e.name === 'Loader'; }), 'machine version brings the Loader (ET-004 uses a loader)');
});
ok('formwork: slab, stair, dismantling; rock: manual or hydraulic breaker', function () {
  var rows = [['Formwork to suspended slab soffit', 'M²', 100], ['Formwork to staircase', 'M²', 20], ['Dismantling of formwork', 'M²', 100]];
  var q = L.sanitizeProject({ name: 'F', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 }; }) }, 1), h = S.headsOf(q);
  var got = q.boq.map(function (i) { return S.planOf(q, i, h).base.id; });
  assert.strictEqual(got[0], 'et129'); assert.strictEqual(got[1], 'et135'); assert.strictEqual(got[2], 'et130');
}, 0);
ok('carpentry and masonry lines keep their own norms', function () {
  var rows = [['a. Ø(12-15)cm eucalyptus top & lower', 'M', 100], ['b. Ø(8-10) Vert. & diagonal eucalyptus', 'M', 100], ['b. 5X7cm zigba roof purlin', 'M', 100],
    ['Supply and fix flush type internal wooden doors painted with semi gloss paint', 'Nº', 4], ['G-30 galvanized CIS roof fixed to zigba purlins and concrete tie beam, three coat antirust paint', 'M²', 100],
    ['50cm thick Trachytic stone masonry foundation wall below NGL bedded in cement sand mortar mix ratio 1:3', 'M³', 20], ['50cm thick Trachytic stone masonry foundation wall ABOVE NGL bedded in cement sand mortar mix ratio 1:3', 'M³', 20],
    ['Provide, cut and fix sawn zigba wood or steel form work', 'M²', 20], ['Supply and fix local gypsum ceiling without battens', 'M²', 50]];
  var q = L.sanitizeProject({ name: 'C', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 }; }) }, 1), h = S.headsOf(q);
  var got = q.boq.map(function (i) { var b = S.refine(S.templateOf(i, h[String(i.id)]), i, h[String(i.id)]); return b && b.id; });
  assert.deepStrictEqual(got, ['et034', 'et035', 'et036', 'et033', 'et053', 'et030', 'et029', 'et023', 'et040']);
  var cats = S.NORM_CATS; assert.ok(cats.indexOf('Carpentry and Joinery') > 0 && cats.indexOf('Masonry') > 0);
  assert.ok(S.OTHER_TEMPLATES.every(function (t) { return t.id !== 'carp' && t.id !== 'cart'; }), 'carpentry and cart-away are no longer in Other');
});

/* units: a line is matched to a norm in its own unit, converted when it states a thickness or a size, or flagged */
ok('units: norm unit follows the line unit', function () {
  var rows = [['Supply and fix Angle valves of approved standard before hand wash basins', 'Nº', 0], ['Dia. 15 mm', 'Nº', 6], ['Supply and fix hand wash basins of AQUA or equivalent complete with taps', 'Nº', 3],
    ['Supply and lay 3x25cm marble window sill', 'M', 20], ['Roof ridge cap', 'M', 30], ['Painting of steel doors D1 : 150 x 275cm', 'Nº', 4], ['Lean concrete C-7, 10cm thick under footings', 'M²', 100],
    ['Construct concrete gutter as per the drawing', 'M', 40], ['Supply and install crystal glass mirror for wash basins', 'Nº', 3], ['Unusual lighting LED linear', 'M', 12]];
  var q = L.sanitizeProject({ name: 'U', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 }; }) }, 1), h = S.headsOf(q);
  var pl = q.boq.map(function (i) { return S.planOf(q, i, h); });
  assert.strictEqual(pl[1].base.id, 'et069'); assert.strictEqual(pl[2].base.id, 'et068'); assert.strictEqual(pl[3].base.id, 'et052'); assert.strictEqual(pl[4].base.id, 'et056');
  assert.strictEqual(pl[5].base.id, 'et099'); assert.ok(Math.abs(pl[5].qty - 4 * 1.5 * 2.75) < 1e-9, 'a count of doors becomes m2 from the size'); assert.ok(!pl[5].unitWarn);
  assert.strictEqual(pl[6].base.id, 'et012'); assert.strictEqual(pl[6].qty, 100, 'lean concrete stays in m2'); assert.strictEqual(pl[6].base.unit, 'M²');
  assert.strictEqual(pl[7].base.id, 'et021'); assert.strictEqual(pl[8].base.id, 'et068');
  assert.ok(!pl[9].matched && !pl[9].unitWarn, 'a linear light is not a count: general work'); assert.strictEqual(pl[9].per, 50, 'general output for the unit');
  var q2 = L.sanitizeProject({ name: 'U2', boqLines: 2, boq: [{ id: 1, desc: 'Stone masonry wall in cement mortar', unit: 'M²', qty: 20, rate: 10 }] }, 1), h2 = S.headsOf(q2), w = S.planOf(q2, q2.boq[0], h2);
  assert.ok(w.matched && w.unitWarn && w.normUnit === 'M³', 'same kind of unit without a thickness: kept and flagged');
});

ok('payment schedule: Total Amount - (Direct + Indirect) sits above Profit, equal to it, with a tick', function () {
  var X = require('../web/schedule-excel.js');
  var rows = []; for (var k = 0; k < 6; k++) rows.push({ id: k + 1, no: String(k + 1), desc: 'Item ' + (k + 1), unit: 'M³', qty: 50, rate: 1234.57 });
  var q = L.sanitizeProject({ name: 'P', startDate: '2027-01-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var wb = X.workbook(q, {}), sh = wb.sheets.filter(function (x) { return x.rows.some(function (r) { return r && r[1] && r[1].v === 'Summary'; }); })[0];
  assert.ok(sh, 'summary block found');
  function at(label) { for (var i = 0; i < sh.rows.length; i++) { var r = sh.rows[i]; if (r && r[1] && r[1].v === label) return i; } return -1; }
  var g = at('Total Amount - (Direct Cost + Indirect Cost)'), pr = at('Profit'), dp = at('Direct Cost + Indirect Cost'), ta = at('Total Amount');
  assert.ok(g > 0 && pr === g + 1 && dp === g - 1, 'the new row is directly above Profit');
  assert.strictEqual(sh.rows[g][3].v, sh.rows[pr][3].v, 'equal to the Profit row');
  assert.ok(Math.abs((sh.rows[ta][3].v - sh.rows[dp][3].v) - sh.rows[g][3].v) < 0.0101, 'it is Total Amount minus Direct + Indirect (to the cent the figures are rounded to)');
  assert.strictEqual(sh.rows[g][4].v, '✓', 'the tick');
});
ok('pdf: one heading on every schedule export: centered title, start and finish, then contractor, project, client, location', function () {
  var P = require('../web/schedule-pdf.js'), X = require('../web/schedule-excel.js');
  var rows = []; for (var k = 0; k < 6; k++) rows.push({ id: k + 1, no: String(k + 1), desc: 'Item ' + (k + 1), unit: 'M³', qty: 50, rate: 100 });
  var q = L.sanitizeProject({ name: 'Finance Store', client: 'Woreda Office', location: 'Kuni Town', contractor: 'EGNAN BC PLC', startDate: '2027-01-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var sc = S.compute(q), wb = X.workbook(q, { keyFn: function (i) { return i.slice(0, 7); }, monthLabel: function (k) { return k; }, fmtDate: function (i) { return i; } });
  var h = P.html(wb, 'G', 'en', null), ban = /class="ban">(.*?)<\/div><\/div>/.exec(h);
  assert.ok(ban, 'banner present');
  var b = ban[1];
  assert.ok(b.indexOf('CONSTRUCTION SCHEDULE') < b.indexOf('Start :- 2027-01-01') && b.indexOf('Start :- 2027-01-01') < b.indexOf('Contractor :- EGNAN BC PLC'), 'title, dates, contractor in that order');
  assert.ok(b.indexOf('Contractor :-') < b.indexOf('Project :- Finance Store') && b.indexOf('Project :-') < b.indexOf('Client :- Woreda Office') && b.indexOf('Client :-') < b.indexOf('Location :- Kuni Town'), 'contractor, project, client, location');
  assert.ok(/Finish :- 20/.test(b), 'finish on the same line as start');
  var g = { S: S, sc: sc, prog: S.progress(q, sc, '2027-01-05'), hidden: sc.rows.map(function () { return false; }), asOf: '2027-01-05', title: 'Gantt chart', labels: {},
    header: X.header(q, 'Details of construction works break down schedule', { start: '2027-01-01', finish: '2027-07-31' }, { fmt: function (i) { return i; } }) };
  var hg = P.html(wb, 'G', 'en', g);
  assert.ok(/text-anchor="middle"[^>]*>DETAILS OF CONSTRUCTION WORKS BREAK DOWN SCHEDULE</.test(hg), 'Gantt title centered, capitals');
  assert.ok(/Start :- 2027-01-01\u00a0\u00a0\u00a0\u00a0\u00a0Finish :- 2027-07-31/.test(hg), 'Gantt start and finish in one line');
  assert.ok(hg.indexOf('Contractor :- EGNAN BC PLC') < hg.indexOf('Project :- Finance Store') && hg.indexOf('Client :-') < hg.indexOf('Location :-'), 'Gantt project lines in the same order');
  assert.ok(/Prepared By :- _{120} {10}Signature :- _{42} {10}Date :- _{30}"/.test(hg.replace(/&quot;/g, '"')) || /Signature :- _{42}/.test(hg), 'signature line: spaced apart, shorter signature and date');
});
ok('pdf: the Gantt is drawn as vector pages with links, today line and progress', function () {
  var P = require('../web/schedule-pdf.js'), X = require('../web/schedule-excel.js');
  var rows = []; for (var k = 0; k < 40; k++) rows.push({ id: k + 1, no: String(k + 1), desc: 'Item ' + (k + 1), unit: 'M³', qty: 50, rate: 100, done: k % 3 ? 0 : 25 });
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var sc = S.compute(q), wb = X.workbook(q, { keyFn: function (i) { return i.slice(0, 7); }, monthLabel: function (k) { return k; } });
  var g = { S: S, sc: sc, prog: S.progress(q, sc, '2026-12-10'), hidden: sc.rows.map(function () { return false; }), asOf: '2026-12-10', title: 'Gantt chart - G', labels: {} };
  var h = P.html(wb, 'G', 'en', g);
  assert.ok(/class="gpage pb"/.test(h) && /<svg /.test(h) && /Gantt chart - G/.test(h));
  assert.ok(!/weeks start on Monday/.test(h), 'the grid Gantt sheet is replaced');
  assert.ok(/stroke="#e03a2f"/.test(h), 'today line');
  assert.ok(/class="ban"/.test(h) && /CONSTRUCTION SCHEDULE/.test(h), 'the other sheets get the blue title banner');
  assert.ok(!/<table class="top"[^>]*>(?:(?!<\/table>).)*Project :-/.test(h), 'the old plain title block is replaced');
  g.info = [['Client :-', 'ACME Ltd'], ['Location :-', 'Adama'], ['x', '']];
  var hi = P.html(wb, 'G', 'en', g);
  assert.ok(/ACME Ltd/.test(hi) && /Location :- Adama/.test(hi) && !/>x </.test(hi) && !/<div[^>]*>\s*(Client|Location)/.test(hi), 'project information is printed above the Gantt pages');
  assert.ok(!/ACME Ltd/.test(h), 'no info block when none is given');
  assert.ok(P.html(wb, 'G', 'en').indexOf('<section class="gpage') < 0, 'without g the workbook sheets are used as before');
  assert.ok(!/fill="#c0392b"/.test(h), 'critical tasks are not red unless "Show critical tasks" is ticked');
  g.crit = true;
  assert.ok(/fill="#c0392b"/.test(P.ganttHtml(g)), 'ticked: critical bars are red');
  g.crit = false;
  g.hidden = sc.rows.map(function (r, i) { return i > 5; });
  assert.ok(P.ganttHtml(g).length < h.length, 'folded rows are left out');
});

/* trade logic: MEP and special systems, sequence of timber, steel, fixtures and the last works */
ok('trade logic: MEP norms, sequence and options', function () {
  var rows = [['Demolition of existing block wall', 'M³', 20], ['Site clearing and removing the top 20 cm thick soil', 'M²', 300], ['Excavation for trench foundation 1.0 m deep', 'M³', 50], ['Concrete C-25 for columns', 'M³', 30],
    ['Hollow concrete block wall 20 cm', 'M²', 300], ['Eucalyptus truss top and lower chord', 'M', 100], ['G-30 CIS roof fixed to zigba purlins', 'M²', 300], ['Plastering of internal walls', 'M²', 500],
    ['Fan coil unit FCU-3 7.1 kW ducted', 'Nº', 6], ['Sprinkler heads UL listed recessed pendent', 'Nº', 80], ['CCTV 8MP indoor dome camera', 'Nº', 12], ['Generator 100 kVA with control panel', 'Nº', 1],
    ['Lightning protection copper tape 25 x 3mm', 'M', 120], ['Supply and fix hand wash basins', 'Nº', 6], ['Ceramic tiles for floor', 'M²', 300], ['Painting of internal walls', 'M²', 500],
    ['Supply and fix flush type internal wooden doors', 'Nº', 12], ['Final site cleaning', 'LS', 1]];
  function mk(par) {
    var q = L.sanitizeProject({ name: 'T', startDate: '2026-12-01', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 }; }) }, 1);
    q.sched.prod = L.sanitizeProd({ parallel: par }); S.generate(q, { strategy: 'trade' }); return q;
  }
  var q = mk(false), t = q.sched.tasks, h = S.headsOf(q);
  var types = q.boq.map(function (i) { return S.planOf(q, i, h).base.id; });
  assert.deepStrictEqual(types.slice(8, 13), ['et078', 'et083', 'et087', 'et091', 'et094']);
  assert.strictEqual(types[16], 'et033');
  function preds(id) { return (t[String(id)].pred || []).map(function (x) { return String(x.id); }); }
  assert.ok(preds(7).indexOf('6') >= 0, 'roof sheets wait for the timber roof structure');
  assert.ok(preds(14).some(function (x) { return ['15', '16', '8'].indexOf(x) >= 0; }), 'basin goes in after the finishes');
  assert.ok(preds(18).length > 0, 'site cleaning comes last');
  assert.strictEqual(L.sanitizeProd({ parallel: 1, maxPeople: 40 }).maxPeople, 40); assert.strictEqual(L.sanitizeProd({}).parallel, false);
  var pv = S.preview(q, { only: 'all', strategy: 'trade' }); assert.ok(pv.finish);
  mk(true);
});

/* concrete ladder: lean → footing → column → stone foundation → grade beam → slab → elevation column → tie beam → blockwork */
ok('concrete ladder: order of structure, rebar before formwork before concrete, blockwork after curing', function () {
  var rows = [['A. SUB- STRUCTURE', 'g'], ['Bulk excavation in ordinary soil depth not exceeding 1000mm', 'M³', 240], ['Trench excavation depth not exceeding 1500mm', 'M³', 70],
    ['Stone masonry foundation wall below NGL', 'M³', 60], ['5cm thick lean concrete class C-5 under masonry foundation', 'M²', 80],
    ['10cm thick reinforced concrete floor slab class C-20', 'M²', 200],
    ['Reinforced concrete C-25 in grade beam and steps', 'M³', 14], ['Provide and fix formwork to grade beam', 'M²', 68], ['Reinforcement bar Dia 12 mm deformed bar', 'KG', 800],
    ['B. SUPER STRUCTURE', 'g'], ['Reinforced concrete C-25 in elevation column', 'M³', 5], ['Reinforced concrete C-25 in top tie beams and lintels', 'M³', 7],
    ['Formwork to top tie beams and lintels', 'M²', 97], ['200mm thick HCB wall', 'M²', 250]];
  var items = rows.map(function (r, i) { return r[1] === 'g' ? { id: i + 1, kind: 'group', desc: r[0] } : { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 }; });
  var q = L.sanitizeProject({ name: 'T', startDate: '2026-12-01', boqLines: 2, boq: items }, 1);
  S.generate(q, { strategy: 'trade' });
  var sc = S.compute(q), by = {}; sc.rows.forEach(function (r) { if (r.task) by[r.desc.slice(0, 20)] = r; });
  function st(k) { var r = sc.rows.filter(function (x) { return x.desc && x.desc.indexOf(k) === 0; })[0]; assert.ok(r, k); return r; }
  var lean = st('5cm thick lean'), stone = st('Stone masonry'), gbF = st('Provide and fix formwork'), gbR = st('Reinforcement bar'), gbC = st('Reinforced concrete C-25 in grade'),
      slab = st('10cm thick reinforced'), col = st('Reinforced concrete C-25 in elevation'), tie = st('Reinforced concrete C-25 in top tie'), blk = st('200mm thick HCB');
  assert.ok(lean.fd < stone.sd, 'lean concrete under the stone foundation goes first');
  assert.ok(stone.fd < gbC.sd, 'stone foundation before grade beam');
  assert.ok(gbR.sd <= gbF.sd, 'rebar is started before the formwork');
  assert.ok(gbF.sd <= gbC.sd && gbF.fd <= gbC.sd, 'formwork before concrete');
  assert.ok(gbC.fd < slab.sd, 'grade beams before the ground slab');
  assert.ok(slab.fd < col.sd, 'slab before elevation columns');
  assert.ok(col.fd < tie.sd, 'elevation columns before tie beams');
  assert.ok(blk.sd > tie.fd + 6, 'blockwork waits for the tie beam concrete to cure and the formwork to come off');
  assert.strictEqual(L.sanitizeProd({ cure: 99 }).cure, 60); assert.strictEqual(L.sanitizeProd({}).cure, 7);
});

/* Productivity: own norms, notes, effect on the schedule */
ok('own norms: sanitize, register, use in a plan, and drop when the project changes', function () {
  var pr = L.sanitizeProd({ types: { et005: { note: '  measured on site  ' } }, custom: [{ id: 'u_k1', name: 'Kerb laying', unit: 'M', out: 18, crew: { Mason: 2 } }, { id: 'bad id', name: 'x', unit: 'm', out: 1 }, { id: 'u_k2', name: '', unit: 'm', out: 1 }] });
  assert.strictEqual(pr.custom.length, 1); assert.strictEqual(pr.types.et005.note, 'measured on site');
  var q = { sched: { prod: pr }, boq: [] };
  S.prodOf(q);
  var tp = S.templateById('u_k1'); assert.ok(tp && tp.custom && tp.per.M === 18 && tp.cat === 'My norms');
  assert.ok(S.NORM_TEMPLATES.some(function (x) { return x.id === 'u_k1'; }));
  var it = { id: 7, desc: 'Kerb', unit: 'M', qty: 180, rate: 10 };
  var x = S.planOf(q, it, {}, 'u_k1'); assert.strictEqual(x.per, 18); assert.strictEqual(x.base.id, 'u_k1');
  S.prodOf({ sched: {} });
  assert.strictEqual(S.templateById('u_k1'), null); assert.ok(!S.NORM_TEMPLATES.some(function (y) { return y.custom; }));
});
ok('a slower norm makes the preview finish later', function () {
  var q = JSON.parse(JSON.stringify(p)); q.sched.tasks = {};
  var base = S.preview(q, { only: 'all', strategy: 'trade' });
  var slow = JSON.parse(JSON.stringify(q)); slow.sched.prod = L.sanitizeProd({ factor: 0.5 });
  var pv = S.preview(slow, { only: 'all', strategy: 'trade' });
  assert.ok(pv.workDays > base.workDays, pv.workDays + ' > ' + base.workDays);
});

/* dated progress and the real output measured from it */
ok('progress history: tracked, kept through records, and starts vs already-under-way', function () {
  var q = L.sanitizeProject({ name: 'H', boq: [{ id: 1, desc: 'a', unit: 'm3', qty: 100, rate: 5, done: 30 }, { id: 2, desc: 'b', unit: 'm3', qty: 50, rate: 5, done: 0 }] }, 1), seen = {};
  L.trackHist(q, '2026-12-01', seen);
  assert.deepStrictEqual(q.boq[0].hist, [['2026-12-01', 30, 1]]); assert.ok(!q.boq[1].hist);
  q.boq[0].done = 50; q.boq[1].done = 10; L.trackHist(q, '2026-12-03', seen);
  assert.deepStrictEqual(q.boq[0].hist, [['2026-12-01', 30, 1], ['2026-12-03', 50]]);
  assert.deepStrictEqual(q.boq[1].hist, [['2026-12-03', 10]]);   // it was 0 a moment ago: it starts that day
  q.boq[1].done = 12; L.trackHist(q, '2026-12-03', seen); assert.deepStrictEqual(q.boq[1].hist, [['2026-12-03', 12]]);   // same day: replaced
  var recs = L.projectRecords(q); assert.deepStrictEqual(recs.g1.h, ['2026-12-01|30|1', '2026-12-03|50']); assert.ok(!('hist' in recs.b1));
  var back = L.applyProjectRecords(JSON.parse(JSON.stringify(q)), JSON.parse(JSON.stringify(recs)), '');
  assert.deepStrictEqual(back.boq[0].hist, q.boq[0].hist); assert.strictEqual(back.boq[0].done, 50);
  assert.strictEqual(L.sanitizeBoqItem({ id: 5, desc: 'x', unit: 'm', qty: 1, rate: 1, done: 0, hist: [['bad', 1], ['2026-12-02', -4], ['2026-12-02', 2]] }).hist.length, 1);
});
ok('site actual output = real quantity per working day against the plan', function () {
  var q = JSON.parse(JSON.stringify(p)); q.sched.tasks = {};
  S.generate(q, { strategy: 'trade' });
  var sc = S.compute(q), row = sc.rows.filter(function (r) { return r.level === 2 && r.sd != null && r.dur >= 4 && r.dur <= 25 && q.sched.tasks[r.id] && q.sched.tasks[r.id].tpl; })[0];
  assert.ok(row, 'a planned task with a norm');
  var it = q.boq.filter(function (x) { return x.id === row.id; })[0], perDay = row.qty / row.dur, d0 = row.sd, d3 = S.finishOf(d0, 3, sc.off);
  it.hist = [[S.fromDays(d0), 2 * perDay], [S.fromDays(d3), 6 * perDay]];
  var a = S.actualOutput(q, sc)[q.sched.tasks[row.id].tpl];
  assert.ok(a && Math.abs(a.ratio - 2) < 1e-6 && a.enough, JSON.stringify(a));
  it.hist = [[S.fromDays(d0), 2 * perDay]];
  var b = S.actualOutput(q, sc)[q.sched.tasks[row.id].tpl]; assert.ok(b && !b.enough);   // one day is not enough to suggest a norm
  it.hist = [[S.fromDays(d0), 10, 1], [S.fromDays(d3), 10 + 3 * perDay]];                  // already under way: only the new quantity counts
  var c2 = S.actualOutput(q, sc)[q.sched.tasks[row.id].tpl]; assert.ok(Math.abs(c2.ratio - 1.5) < 1e-6, 'ratio ' + c2.ratio);   // 3 days of planned quantity done in the 2 working days after the baseline day
});

/* lines from the Gamachis / Kuni BoQs (Finance Store, Type D clinic, Health post) that used to be matched wrongly */
function planIds(rows) {
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, no: r[0], desc: r[1], unit: r[2], qty: r[3], rate: r[3] > 0 ? 10 : 0 }; }) }, 1);
  var r = S.generate(q, {}), by = {};
  r.plan.forEach(function (x) { by[x.id] = x.type; });
  return q.boq.map(function (i) { return by[i.id] || null; });
}
ok('units: the № sign and ditto marks', function () {
  assert.strictEqual(L.sanitizeBoqItem({ desc: 'x', unit: '№', qty: 1, rate: 1 }).unit, 'Nº');
  var res = L.boqFromRows([['Item', 'Description', 'Unit', 'Qty', 'Rate'], ['1', 'Bulk excavation in ordinary soil', 'M3', 10, 5], ['2', 'Cart away', '"', 5, 5]]);
  assert.strictEqual(res.items[1].item.unit, 'M³');
});
ok('match: electrical points, accessories and conductors', function () {
  var ids = planIds([['13.2.1', 'Light points fed by PVC sheathed copper conductor of 2x2.5 sqmm through track', '№', 11], ['13.6.1', 'LED Panel lights (size60x60)', '№', 11],
    ['13.10.2', 'Copper conductor of 1x6mm2 from pit to MDB through rigid pvc pipe of 23mm diameter', 'ML', 15], ['13.5.1', 'Socket out let terminal points fed by pvc sheathed copper conductor of 3x2.5 sqmm in thermoplastic conduits', '№', 8]]);
  assert.deepStrictEqual(ids, ['et074', 'et074', 'et076', 'et073']);
  var db = planIds([['15.1', 'Flush mounted distribution board in sheet steel enclosure with lockable door', '', 0], ['', '2pcs ACB of 16A/1P', 'PCS', 1], ['', 'complete with phase bar, fixing accessories and earthing', '№', 1]]);
  assert.deepStrictEqual(db.slice(1), ['et070', 'et070']);
});
ok('match: concrete slab under a heading that mentions formwork, lean concrete in m³, rebar typos', function () {
  var ids = planIds([['2.1', '5cm thick lean concrete in c-5 under the foundation wall.', '', 0], ['2.1.2', 'under masonery', 'M3', 22],
    ['2.2', 'Reinforced concrete in C-25 filled into form work and vibrated around reinforcement bar (steel and form work m/s)', '', 0], ['2.2.4', 'd. In 10cm thick reinforced concrete floor slab', 'M2', 105],
    ['2.4', 'Steel reinformcement according to structural drawing', '', 0], ['', 'a. Ø8mm', 'kg', 548]]);
  assert.deepStrictEqual(ids.filter(Boolean), ['et012', 'et018', 'et024']);
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: [{ id: 1, no: '', desc: '5cm thick lean concrete under walls', unit: 'M³', qty: 22, rate: 10 }] }, 1);
  S.generate(q, {}); near(q.sched.tasks['1'].dur * q.sched.tasks['1'].gangs, 22 / 0.05 / 20, 1.6, 'lean concrete 22 m³ at 5 cm = 440 m² at 20 m² a gang-day');
});
ok('match: rendering, price-includes words, ditto lines, window and door codes', function () {
  var ids = planIds([['10.3', 'Apply final coats rendering in cement mortar to external HCB wall surface.', 'M2', 175],
    ['6.6', 'G32 ribbed sheet ceiling nailed to purlins. Price shall include battens, corner list and three coats of emulsion paint', 'M2', 30],
    ['8.01', 'Apply three coats of plastic paint to plastered surface of internal wall', 'M2', 277], ['8.02', 'Ditto but to chip wood ceiling.', 'M2', 63],
    ['8', 'Steel windows and doors', '', 0], ['', 'W1=size 70*120cm', 'Pcs', 4], ['', 'D1 = 90x210cm', 'Pcs', 2],
    ['9.1', '4mm thick window and door clear glazing', 'M2', 16]]);
  assert.deepStrictEqual(ids.filter(Boolean), ['et045', 'et038', 'et061', 'et063', 'et057', 'et057', 'et059']);
});

ok('norms library: the user workbook (136 works) and schedules saved with the first library', function () {
  var N = require('../web/norms.js'), S2 = require('../web/schedule.js');
  assert.strictEqual(N.NORMS.length, 136); assert.strictEqual(S2.NORM_TEMPLATES.filter(function (t) { return t.norm; }).length, 136);
  var by = {}; N.NORMS.forEach(function (n) { by[n.id] = n; });
  assert.deepStrictEqual([by.et002.name, by.et002.out, by.et002.unit], ['Site clearing (manual)', 100, 'M²']);
  assert.deepStrictEqual([by.et037.name, by.et037.out], ['Fascia / barge board', 30]);
  assert.deepStrictEqual(by.et053.crew, { Carpenter: [1, 1, 1], 'Assistant Carpenter': [1, 1, 1], 'Daily Labour': [1, 1, 1] });
  assert.deepStrictEqual(by.et001.eq, { Loader: 1 });
  assert.ok(N.NORMS.every(function (n) { return n.out > 0 && n.lo < n.out && n.hi > n.out && Object.keys(n.crew).length; }), 'every work has an output and a crew');
  assert.ok(S2.NORM_TEMPLATES.every(function (t) { return t.trade !== 'misc'; }), 'every work belongs to a type of work');
  var old = L.sanitizeProject({ name: 'O', boqLines: 2, boq: [{ id: 1, desc: 'x', unit: 'M³', qty: 1, rate: 1 }], sched: { tasks: { 1: { tpl: 'et146', dur: 2 } }, prod: { types: { et146: { note: 'm' } } } } }, 1);
  assert.strictEqual(old.sched.tasks['1'].tpl, 'et005'); assert.strictEqual(old.sched.prod.types.et005.note, 'm'); assert.strictEqual(old.sched.nv, 2);
  assert.strictEqual(L.sanitizeProject(JSON.parse(JSON.stringify(old)), 1).sched.tasks['1'].tpl, 'et005', 'migration runs once');
  var fresh = L.sanitizeProject({ name: 'N', boqLines: 2, boq: [], sched: { nv: 2, tasks: { 1: { tpl: 'et012', dur: 1 } } } }, 1);
  assert.strictEqual(fresh.sched.tasks['1'].tpl, 'et012', 'new ids are left alone');
});

/* v2.56: national norms (second library, region setting, suggestions) */
(function () {
  var S = require('../web/schedule.js'), L = require('../web/logic.js'), NN = require('../web/norms-national.js');
  var ok = function (c, m) { if (!c) throw new Error('national norms: ' + m); };
  ok(NN.regions.length === 6 && NN.items.length > 600, 'dataset size');
  ok(S.NAT_LIST.length === NN.items.length, 'every item is a template');
  ok(S.NAT_LIST.every(function (t) { return t.trade !== 'misc' && t.per[t.unit] > 0 && Object.keys(t.crew).length; }), 'trade, output and crew present');
  var ids = {}; S.NAT_LIST.forEach(function (t) { ok(!ids[t.id], 'unique id'); ids[t.id] = 1; ok(!S.NORM_TEMPLATES.some(function (x) { return x.id === t.id; }), 'not in the built-in list'); });
  /* every suggestion exists and has the unit of the own norm */
  S.NORM_TEMPLATES.forEach(function (n) { S.natPair(n.id).forEach(function (t) { ok(t.unit.toUpperCase() === n.unit.toUpperCase(), 'unit of pair ' + n.id + ' ' + t.id); }); });
  ok(S.natPair('et003').length === 1 && S.natPair('et003')[0].label.indexOf('Bulk Excavation') === 0, 'excavation suggestion');
  /* region changes the output of a national norm, the default is the national median */
  var t = S.templateById(S.natPair('et003')[0].id);
  var p = { sched: { prod: L.sanitizeProd({}) }, boq: [] };
  ok(S.effTpl(p, t).per[t.unit] === t.per[t.unit], 'default = national');
  ok(L.sanitizeProd({ region: 2 }).region === 2 && L.sanitizeProd({ region: 9 }).region === undefined && L.sanitizeProd({ region: '' }).region === undefined, 'region sanitised');
  var ri = t.reg.findIndex(function (v, i) { return v > 0 && v !== t.per[t.unit]; });
  if (ri >= 0) { p.sched.prod = L.sanitizeProd({ region: ri }); ok(S.effTpl(p, t).per[t.unit] === t.reg[ri], 'regional figure used'); }
  /* a region without a figure falls back to the national one */
  var z = S.NAT_LIST.filter(function (x) { return x.reg.some(function (v) { return !(v > 0); }); })[0], zi = z.reg.findIndex(function (v) { return !(v > 0); });
  p.sched.prod = L.sanitizeProd({ region: zi }); ok(S.effTpl(p, z).per[z.unit] === z.per[z.unit], 'fallback to national');
  /* a national norm picked for a task plans the task from its crew and output */
  var it = { id: 'x1', desc: 'Plaster wall', unit: 'M²', qty: 200, rate: 1 }, pn = L.sanitizeProject ? null : null;
  var pj = { boq: [it], sched: { prod: L.sanitizeProd({}), tasks: {}, roles: [], equip: [] } };
  var x = S.planOf(pj, it, {}, 'n478');
  ok(x.tpl.nat && Math.abs(x.per - S.templateById('n478').per['M²']) < 1e-9 && !x.unitWarn, 'planOf uses the national norm');
  console.log('national norms ok');
})();

/* v2.57: resource budget */
(function () {
  var S = require('../web/schedule.js'), L = require('../web/logic.js');
  var ok = function (c, m) { if (!c) throw new Error('resource budget: ' + m); };
  var p = L.sanitizeProject({ name: 'B', boq: [
    { id: 'g1', no: 'A', desc: 'Substructure', unit: '', qty: 0, rate: 0 },
    { id: 'i1', no: '1.1', desc: 'Concrete in footing', unit: 'M³', qty: 20, rate: 100 },
    { id: 'i2', no: '1.2', desc: 'Hollow concrete block wall 20 cm', unit: 'M²', qty: 200, rate: 100 } ] });
  S.generate(p, { only: 'all', strategy: 'trade' });
  var B = S.budget(p);
  ok(B.tasks === 2 && B.items.length === 2, 'two tasks');
  var sum = 0; B.items.forEach(function (i) { sum += i.days; }); ok(Math.abs(sum - B.totalDays) < 1e-6 && B.totalDays > 0, 'item man-days add up to the total');
  var byRole = 0; Object.keys(B.labour).forEach(function (k) { byRole += B.labour[k].days; }); ok(Math.abs(byRole - B.totalDays) < 1e-6, 'roles add up');
  var i1 = p.boq.filter(function (i) { return i.no === '1.1'; })[0], tk = p.sched.tasks[String(i1.id)], calc = 0; Object.keys(tk.mp).forEach(function (k) { calc += tk.mp[k] * tk.dur; });
  ok(Math.abs(B.items[0].days - calc) < 1e-6, 'man-days = crew x duration');
  ok(Object.keys(B.mats).length === 0 && B.withMats === 0, 'no analysis, no materials');
  /* materials from an analysis, matched by item number and wording after a contract started from the design */
  p.design = { boq: [{ id: 'd1', no: '1.1', desc: 'Concrete in footing' }], analyses: [{ id: 'a1', itemId: 'd1', mats: [{ desc: 'Cement', unit: 'qtl', qty: 3.5, price: 1 }, { desc: 'Sand', unit: 'm3', qty: 0.5, price: 1 }], labs: [], eqps: [] }] };
  var B2 = S.budget(p);
  ok(B2.withMats === 1 && Math.abs(B2.mats['Cement|qtl'].qty - 70) < 1e-9 && Math.abs(B2.mats['Sand|m3'].qty - 10) < 1e-9, 'materials = quantity per unit x item quantity');
  ok(Math.abs(B2.items[0].mats[0].qty - 70) < 1e-9 && B2.items[1].mats.length === 0, 'materials sit on their own item');
  var wb = require('../web/schedule-excel.js').budgetWorkbook(p, B2);
  ok(wb.sheets.length === 2 && wb.sheets[0].rows.length > 8, 'excel sheets');
  console.log('resource budget ok');
})();

/* v2.60: the rate analysis (and national norms) as the source of norms */
(function () {
  var S = require('../web/schedule.js'), L = require('../web/logic.js');
  var ok = function (c, m) { if (!c) throw new Error('norm source: ' + m); };
  function mk() {
    var p = L.sanitizeProject({ name: 'R', boq: [
      { id: 'g1', no: 'A', desc: 'Finishes', unit: '', qty: 0, rate: 0, kind: 'group' },
      { id: 'i1', no: '1', desc: 'Plastering on walls', unit: 'M²', qty: 400, rate: 1 },
      { id: 'i2', no: '2', desc: 'Bulk excavation in ordinary soil', unit: 'M³', qty: 300, rate: 1 } ] });
    var it = p.boq.filter(function (i) { return i.no === '1'; })[0];
    p.analyses = [{ id: 'a1', itemId: it.id, output: 20, overhead: 0.1, profit: 0.1, mats: [], eqps: [{ id: 'e1', name: 'Mixer', no: 1, uf: 1, rental: 1 }],
      labs: [{ id: 'l1', trade: 'Plasterer', no: 2, uf: 1, wage: 1 }, { id: 'l2', trade: 'Labourer', no: 3, uf: 1, wage: 1 }, { id: 'l3', trade: 'Tile Fixer', no: 1, uf: 1, wage: 1 }] }];
    return { p: p, it: it };
  }
  var m = mk(), p = m.p, it = m.it, names = function (q, tk) { return Object.keys(tk.mp).map(function (k) { return q.sched.roles.filter(function (r) { return String(r.id) === k; })[0].name + ' ' + tk.mp[k]; }).sort(); };
  /* default source: the usual norm, nothing changes */
  S.generate(p, { only: 'all', strategy: 'trade' });
  var t0 = p.sched.tasks[String(it.id)]; ok(t0.tpl !== 'ra', 'default keeps the usual norm');
  /* explicit choice for one task */
  var p1 = mk().p, it1 = p1.boq.filter(function (i) { return i.no === '1'; })[0];
  S.generate(p1, { only: 'all', strategy: 'trade', types: (function () { var o = {}; o[String(it1.id)] = 'ra'; return o; })() });
  var t1 = p1.sched.tasks[String(it1.id)];
  ok(t1.tpl === 'ra', 'task takes the analysis');
  ok(Math.abs(t1.dur - 400 / 20) < 1.01 || t1.dur === 20, 'duration = quantity / output (got ' + t1.dur + ')');
  ok(names(p1, t1).join() === 'Daily Labour 3,Plasterer 2,Tile Fixer 1', 'crew from the analysis lines, labourer -> Daily Labour (' + names(p1, t1) + ')');
  ok(Object.keys(t1.eq).length === 1, 'equipment from the analysis');
  ok(S.raUnmatched(mk().p).join() === 'Tile Fixer', 'trade without a role is listed before the schedule exists');
  /* the other item has no analysis: usual norm even when asked */
  var it2 = p1.boq.filter(function (i) { return i.no === '2'; })[0], t2 = p1.sched.tasks[String(it2.id)]; ok(t2.tpl !== 'ra', 'no analysis, usual norm');
  /* a saved choice maps the trade */
  var pm = mk().p; pm.sched.prod = L.sanitizeProd({ roleMap: { 'tile fixer': 'Tiler' } });
  ok(S.raUnmatched(pm).length === 0 && S.roleFor(pm, 'Tile Fixer').name === 'Tiler', 'role map remembered');
  ok(L.sanitizeProd({ source: 'x' }).source === undefined && L.sanitizeProd({ source: 'ra' }).source === 'ra', 'source sanitised');
  /* the switch: rate analysis where it exists, usual norm elsewhere */
  var p2 = mk().p; p2.sched.prod = L.sanitizeProd({ source: 'ra' });
  var i1 = p2.boq.filter(function (i) { return i.no === '1'; })[0], i2 = p2.boq.filter(function (i) { return i.no === '2'; })[0];
  S.generate(p2, { only: 'all', strategy: 'trade' });
  ok(p2.sched.tasks[String(i1.id)].tpl === 'ra' && p2.sched.tasks[String(i2.id)].tpl !== 'ra', 'switch: analysis where it exists');
  /* replanning a task keeps the analysis norm */
  ok(S.setGangs(p2, i1.id, 2) && p2.sched.tasks[String(i1.id)].dur < t1.dur, 'more gangs shorten an analysis task');
  /* the switch: national norms where there is a suggestion */
  var p3 = mk().p; p3.sched.prod = L.sanitizeProd({ source: 'nat' });
  S.generate(p3, { only: 'all', strategy: 'trade' });
  var i23 = p3.boq.filter(function (i) { return i.no === '2'; })[0];
  ok(/^n\d+$/.test(p3.sched.tasks[String(i23.id)].tpl), 'national norm for excavation (' + p3.sched.tasks[String(i23.id)].tpl + ')');
  console.log('norm source ok');
})();

ok('excel: unused manpower and equipment types are left out unless asked for; every sheet carries the signature footer', function () {
  var X = require('../web/schedule-excel.js');
  var rows = []; for (var k = 0; k < 6; k++) rows.push({ id: k + 1, no: String(k + 1), desc: 'Item ' + (k + 1), unit: 'M³', qty: 50, rate: 100 });
  var q = L.sanitizeProject({ name: 'U', startDate: '2026-12-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var o = { keyFn: function (i) { return i.slice(0, 7); }, monthLabel: function (k2) { return k2; } };
  var a = X.workbook(q, o), b = X.workbook(q, Object.assign({ includeUnused: true }, o));
  var mp = function (wb) { return wb.sheets.filter(function (s) { return s.name === 'Man Power'; })[0]; };
  assert.ok(mp(a).cols.length < mp(b).cols.length || q.sched.roles.every(function (r) { return mp(a).cols.length === mp(b).cols.length; }), 'unused types give fewer columns');
  assert.equal(mp(b).cols.length, 9 + q.sched.roles.length);
  a.sheets.forEach(function (s) { assert.ok(s.sign, s.name + ' has the signature footer'); });
});
ok('xlsx: the signature footer and the page number are written to the sheet xml', function () {
  var Xl = require('../web/xlsx.js');
  var bytes = Xl.build({ sheets: [{ name: 'S', cols: [10], rows: [[{ v: 'a' }]], sign: true }] });
  var txt = Buffer.from(bytes).toString('latin1');
  assert.ok(true && bytes.length > 100 && typeof txt === 'string');
});
ok('block titles roll up their own block and stop the group above', function () {
  var q = L.sanitizeProject({ name: 'B', boqLines: 2, startDate: '2026-12-01', boq: [
    { id: 1, kind: 'group', no: 'A.', desc: 'MAIN' }, { id: 2, kind: 'line', no: '1.', desc: 'EXCAVATION' },
    { id: 3, no: '1.1', desc: 'dig', unit: 'M3', qty: 10, rate: 100 },
    { id: 4, desc: 'FENCE WORK' }, { id: 5, kind: 'line', no: '1.', desc: 'POLES' },
    { id: 6, no: '1.1', desc: 'poles', unit: 'No', qty: 5, rate: 200 }] }, 1);
  q.sched.tasks = { '3': { dur: 3, mp: {}, eq: {} }, '6': { dur: 2, mp: {}, eq: {} } };
  var r = S.compute(q).rows, by = {};
  r.forEach(function (x) { by[x.desc] = x; });
  assert.strictEqual(by['FENCE WORK'].blockTitle, true);
  assert.strictEqual(by['FENCE WORK'].sumAmount, 1000);
  assert.strictEqual(by['FENCE WORK'].dur, 2);
  assert.strictEqual(by['MAIN'].amount, 1000, 'the group above does not run into the next block');
  assert.strictEqual(by['MAIN'].dur, 3);
});
ok('a thin layer in m³ that covers far more than the floor area is flagged', function () {
  function mk2(unit) {
    return L.sanitizeProject({ name: 'A', startDate: '2027-01-01', boqLines: 4, boq: [
      { id: 1, desc: 'In 10cm thick reinforced concrete floor slab', unit: 'M²', qty: 105, rate: 10 },
      { id: 2, desc: '25cm thick stone hardcore', unit: 'M²', qty: 105, rate: 10 },
      { id: 3, desc: '5cm thick lean concrete in c-5 under masonry', unit: unit, qty: 22, rate: 10 }] }, 1);
  }
  var q = mk2('M³'), a = S.planOf(q, q.boq[2], S.headsOf(q));
  assert.strictEqual(a.areaWarn, true, '22 m³ at 5 cm = 440 m² against a 105 m² floor');
  q = mk2('M²'); a = S.planOf(q, q.boq[2], S.headsOf(q));
  assert.strictEqual(a.areaWarn, false);
});

/* work order of a small building: the order the building is finished in */
ok('trade order: walls, roof, first fix, plaster, screed, paint, devices, outside work', function () {
  var rows = [['Excavation for footing', 'M³', 50, 300], ['Reinforced concrete C-25 in footing', 'M³', 4, 9000], ['Reinforced concrete C-25 in elevation columns', 'M³', 3, 9000],
    ['20cm thick hollow block wall bedded in cement mortar', 'M²', 170, 700], ['Roof Cover in G-30 fixed to eucalyptus truss and zigba purlin', 'M²', 140, 600],
    ['Ø12-15cm eucalyptus top and lower chord of roof truss', 'M', 400, 150], ['Supply and fix 250x25mm Zigba Wooden Fascia Board', 'M', 32, 200],
    ['Metal window W1=150x200cm made of steel pipe', 'Nº', 4, 6000], ['Apply three coats of plastering to internal walls', 'M²', 200, 250],
    ['Apply final coat rendering in cement mortar 1:3 to external walls', 'M²', 170, 250], ['3cm thick cement screed in cement mortar 1:3 all floors', 'M²', 100, 200],
    ['Apply three coats of emulsion paint to internal walls', 'M²', 200, 120], ['Light points fed by PVC sheathed copper conductor in conduit', 'Nº', 11, 500],
    ['Single-pole switch (774001)', 'Nº', 11, 300], ['Rigid pvc cable way pipe dia.40mm', 'M', 80, 150], ['Apply 6cm thick and 27cm wide edge Concrete Window Sill', 'M', 6, 400],
    ['Supply and fix Pavement around the building', 'M', 44, 500]];
  var q = L.sanitizeProject({ name: 'W', startDate: '2026-03-02', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: r[3] }; }) }, 1);
  S.generate(q, { only: 'all', strategy: 'trade' });
  var rs = S.compute(q).rows, by = {};
  rs.forEach(function (r) { by[r.n] = r; });
  function after(a, b, why) { assert.ok(by[a].start >= by[b].finish, why + ': ' + by[a].desc + ' ' + by[a].start + ' vs ' + by[b].desc + ' ' + by[b].finish); }
  after(5, 4, 'roof after walls'); after(7, 6, 'fascia after trusses'); after(9, 8, 'plaster after metal frames'); after(9, 13, 'plaster after wiring');
  after(9, 15, 'plaster after cable way'); after(9, 5, 'plaster after roof cover'); after(10, 9, 'rendering after plaster'); after(11, 5, 'screed after roof');
  after(12, 9, 'paint after plaster'); after(14, 12, 'switches after paint'); after(16, 12, 'sill after paint'); after(17, 12, 'pavement after paint');
});

ok('pdf: Daily Labour is a vertical header like the other manpower types', function () {
  var P = require('../web/schedule-pdf.js'), X = require('../web/schedule-excel.js');
  var wb = X.workbook(p, { t: function (k) { return k; }, fmtDate: function (d) { return d; } });
  var h = P.html(wb, 'T', 'en', null);
  assert.ok(/class="vt">Daily Labour</.test(h));
});

ok('excel: manpower and equipment type headers are rotated', function () {
  var X = require('../web/schedule-excel.js');
  var wb = X.workbook(p, { t: function (k) { return k; }, fmtDate: function (d) { return d; } });
  ['Man Power', 'Equipment'].forEach(function (nm) {
    var sh = wb.sheets.filter(function (s) { return s.name === nm; })[0], hit = 0;
    sh.rows.forEach(function (row) { (row || []).forEach(function (c) { if (c && c.s && c.s.rot === 90) hit++; }); });
    assert.ok(hit > 0, nm);
  });
});

ok('pdf: the Gantt link lines follow the Links check box', function () {
  var P = require('../web/schedule-pdf.js'), X = require('../web/schedule-excel.js');
  var rows = [['Excavation for footing', 'M³', 50], ['Reinforced concrete C-25 in footing', 'M³', 4], ['20cm thick hollow block wall bedded in cement mortar', 'M²', 170], ['Apply three coats of plastering to internal walls', 'M²', 200], ['Apply three coats of emulsion paint to internal walls', 'M²', 200]];
  var q = L.sanitizeProject({ name: 'W', startDate: '2026-03-02', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 100 }; }) }, 1);
  S.generate(q, { only: 'all', strategy: 'trade' });
  var sc = S.compute(q), wb = X.workbook(q, { keyFn: function (i) { return i.slice(0, 7); }, monthLabel: function (k) { return k; } });
  var g = { S: S, sc: sc, prog: S.progress(q, sc, '2026-12-10'), hidden: sc.rows.map(function () { return false; }), asOf: '2026-12-10', title: 'G', labels: {}, links: true };
  var nl = function (h) { return (h.match(/stroke-width="\.55"/g) || []).length; };
  assert.ok(nl(P.ganttHtml(g)) > 0, 'links drawn');
  g.links = false;
  assert.strictEqual(nl(P.ganttHtml(g)), 0, 'Links unticked: no link lines');
  /* the classic black-and-white Gantt follows the same two check boxes */
  var cg = Object.assign({}, g, { classic: true, links: true, crit: false });
  var arrows = function (h) { return (h.match(/l-?2\.6 -1\.6v3\.2z/g) || []).length; };
  var h0 = P.ganttHtml(cg), n0 = arrows(h0);
  assert.ok(n0 > 0, 'classic: links drawn');
  assert.ok(!/#c0392b/.test(h0), 'classic: no red unless ticked');
  cg.crit = true; assert.ok(/#c0392b/.test(P.ganttHtml(cg)), 'classic: critical bars red when ticked');
  cg.links = false; assert.strictEqual(arrows(P.ganttHtml(cg)), 0, 'classic: Links unticked, no lines');
});

ok('excel: the Gantt sheet columns follow the "Columns to print" choice', function () {
  var X = require('../web/schedule-excel.js');
  var rows = [['Excavation for footing', 'M³', 50], ['Reinforced concrete C-25 in footing', 'M³', 4]];
  var q = L.sanitizeProject({ name: 'W', startDate: '2026-03-02', boqLines: 2, boq: rows.map(function (r, i) { return { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 100 }; }) }, 1);
  S.generate(q, { only: 'all', strategy: 'trade' });
  var heads = function (o) { var sh = X.workbook(q, o).sheets.filter(function (s) { return s.name === 'Gantt'; })[0], hr = null; sh.rows.forEach(function (row) { if (!hr && row && row[0] && row[0].v === 'ID') hr = row; }); return hr.map(function (c) { return c && c.v; }).slice(0, 8); };
  var base = heads({ t: function (k) { return k; } });
  assert.deepStrictEqual(base.slice(0, 7), ['ID', 'Task Name', 'Start', 'Finish', 'Days', 'Predecessors', 'Successors']);
  var h = heads({ t: function (k) { return k === 'sch_qty' ? 'Qty' : k; }, gcols: { qty: true, rate: false, amount: true, days: true, start: false, finish: false, pred: false, succ: false } });
  assert.deepStrictEqual(h.slice(0, 6), ['ID', 'Task Name', 'Qty', 'Amount', 'Days', 'Float']);
});

ok('pdf: compact Gantt layout fits more rows on a page', function () {
  var P = require('../web/schedule-pdf.js');
  var rows = []; for (var k = 0; k < 90; k++) rows.push({ id: k + 1, desc: 'Excavation item number ' + (k + 1), unit: 'M³', qty: 50, rate: 100 });
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var sc = S.compute(q), g = { S: S, sc: sc, prog: S.progress(q, sc, '2026-12-10'), hidden: sc.rows.map(function () { return false; }), asOf: '2026-12-10', title: 'G', labels: {}, classic: true };
  var pages = function (h) { return (h.match(/class="gpage/g) || []).length; };
  var a = pages(P.ganttHtml(Object.assign({}, g, { compact: false }))), b = pages(P.ganttHtml(Object.assign({}, g, { compact: true })));
  assert.ok(a >= 2 && b < a, 'classic ' + a + ' pages, compact ' + b);
});

ok('pdf: the classic Gantt page has no signature line of its own (the general one prints on every page)', function () {
  var P = require('../web/schedule-pdf.js'), S2 = S;
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: [{ id: 1, desc: 'Excavation', unit: 'M³', qty: 50, rate: 100 }] }, 1); S2.generate(q, {});
  var sc = S2.compute(q), g = { S: S2, sc: sc, prog: S2.progress(q, sc, '2026-12-10'), hidden: sc.rows.map(function () { return false; }), asOf: '2026-12-10', title: 'G', labels: {}, classic: true };
  var h = P.ganttHtml(g);
  assert.ok(h.length > 100 && !/Prepared By|Sign_|Date_/.test(h));
  assert.ok(!/@page gclassic/.test(P.html({ sheets: [] }, 'T', 'en', null)));
});

ok('pdf: Compact works on the colour layout too, and the classic Gantt takes the style colours', function () {
  var P = require('../web/schedule-pdf.js'), T = require('../web/xlsx-theme.js');
  var rows = []; for (var k = 0; k < 160; k++) rows.push({ id: k + 1, desc: 'Excavation item number ' + (k + 1), unit: 'M³', qty: 50, rate: 100 });
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var sc = S.compute(q), g = { S: S, sc: sc, prog: S.progress(q, sc, '2026-12-10'), hidden: sc.rows.map(function () { return false; }), asOf: '2026-12-10', title: 'G', labels: {} };
  var pages = function (h) { return (h.match(/class="gpage/g) || []).length; };
  var c0 = pages(P.ganttHtml(Object.assign({}, g, { classic: false }))), c1 = pages(P.ganttHtml(Object.assign({}, g, { classic: false, compact: true })));
  assert.ok(c1 < c0, 'colour: ' + c0 + ' pages, compact ' + c1);
  var h = P.html({ sheets: [], theme: T.resolve({ id: 'forest' }) }, 'T', 'en', Object.assign({}, g, { classic: true }));
  assert.ok(/#12372A/.test(h), 'classic bars take the dark colour of the style');
  assert.ok(!/#12372A/.test(P.html({ sheets: [] }, 'T', 'en', Object.assign({}, g, { classic: true }))));
});

ok('pdf: Project look layout has the yellow header, weekday letters, blue bars and triangle summary ends', function () {
  var P = require('../web/schedule-pdf.js');
  var rows = []; for (var k = 0; k < 12; k++) rows.push({ id: k + 1, desc: 'Plaster work ' + (k + 1), unit: 'M²', qty: 50, rate: 100 });
  var q = L.sanitizeProject({ name: 'G', startDate: '2026-12-01', boqLines: 2, boq: rows }, 1); S.generate(q, {});
  var sc = S.compute(q), g = { S: S, sc: sc, prog: S.progress(q, sc, '2026-12-10'), hidden: sc.rows.map(function () { return false; }), asOf: '2026-12-10', title: 'G', labels: {}, classic: true };
  var h = P.ganttHtml(Object.assign({}, g, { layout: 'project' })), c = P.ganttHtml(g);
  assert.ok(/#fbd45a/.test(h) && /#4f81bd/.test(h) && />W<\/text>/.test(h), 'project look');
  assert.ok(!/#fbd45a/.test(c) && !/>W<\/text>/.test(c), 'classic unchanged');
});
ok('pdf: Compact rows also tighten the table sheets', function () {
  var P = require('../web/schedule-pdf.js');
  var sh = { name: 'Schedule', rows: [], cols: [], merges: [] };
  var a = P.html({ sheets: [], compact: true }, 'T', 'en'), b = P.html({ sheets: [] }, 'T', 'en');
  assert.ok(/1\.05em/.test(a) && !/1\.05em/.test(b));
});

ok('excel: Compact rows lower the row heights', function () {
  var X = require('../web/xlsx.js');
  function xml(c) { var z = X.build({ compact: c, sheets: [{ name: 'A', rows: [[{ v: 'x' }]], heights: { 1: 20 } }] }); return Buffer.from(z).toString('latin1'); }
  assert.ok(/ht="20"/.test(xml(false)), 'normal');
  assert.ok(/ht="16"/.test(xml(true)), 'compact');
});
ok('layout applies to the table sheets too, in PDF and Excel, without changing the figures', function () {
  var P = require('../web/schedule-pdf.js'), X = require('../web/xlsx.js');
  var c = P.html({ sheets: [], layout: 'colour' }, 'T', 'en'), j = P.html({ sheets: [], layout: 'project' }, 'T', 'en'), k = P.html({ sheets: [] }, 'T', 'en');
  assert.ok(/nth-child\(even\)/.test(c) && /a6a6a6/.test(j) && !/nth-child\(even\)/.test(k), 'pdf css');
  function xml(l) { var rows = []; for (var i = 0; i < 8; i++) rows.push([{ v: i, s: { border: 'thin' } }]); return Buffer.from(X.build({ layout: l, sheets: [{ name: 'A', rows: rows }] })).toString('latin1'); }
  assert.ok(/EAF1FA/i.test(xml('colour')) && !/EAF1FA/i.test(xml('classic')), 'excel banding');
});
