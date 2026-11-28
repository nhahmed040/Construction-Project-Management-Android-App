/* Roles of shared projects, progress records and invite codes. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const L = require('../web/logic.js'), CS = require('../web/sync.js');

/* who may write which record */
const can = (r, k) => L.roleCanWrite(r, k);
assert.ok(can('owner', 'info') && can('edit', 'c5') && can('edit', 'info'), 'owner and the older editor role write everything');
assert.ok(can('engineer', 'b1') && can('engineer', 'g1') && can('engineer', 'info') && can('engineer', 'ord') && !can('engineer', 'c1') && !can('engineer', 'l1'), 'engineer: BoQ, schedule, progress; not payments');
['supervisor', 'site'].forEach(r => {
  assert.ok(can(r, 'g9') && can(r, 'd9') && can(r, 'w9') && can(r, 'a9'), r + ' enters progress, diary and labour');
  assert.ok(!can(r, 'b9') && !can(r, 'info') && !can(r, 'ord') && !can(r, 'c9') && !can(r, 'l9'), r + ' cannot change the BoQ, schedule or payments');
});
assert.ok(can('accountant', 'c1') && can('accountant', 'l1') && can('accountant', 'info') && !can('accountant', 'b1') && !can('accountant', 'd1'), 'accountant: certificates and bills');
assert.ok(!['info', 'ord', 'b1', 'g1', 'c1', 'l1', 'w1', 'a1', 'd1'].some(k => can('view', k)) && !can('nonsense', 'g1'), 'view and unknown roles write nothing');
assert.ok(L.roleSeesCosts('supervisor') && L.roleSeesCosts('accountant') && !L.roleSeesCosts('site'), 'only site staff have costs hidden');
assert.ok(L.roleSections('site').indexOf('cashflow') < 0 && L.roleSections('site').indexOf('boq') >= 0 && L.roleSections('engineer') === null);
assert.strictEqual(L.sanitizeProject({ name: 'P', boqLines: 2, sync: { id: 'sp1234567890', role: 'site' } }, 1).sync.role, 'site');
assert.strictEqual(L.sanitizeProject({ name: 'P', boqLines: 2, sync: { id: 'sp1234567890', role: 'x' } }, 1).sync.role, 'view');

/* invite codes carry the role */
['edit', 'view', 'engineer', 'supervisor', 'site', 'accountant'].forEach(r => {
  const code = CS.newInviteCode(r), p = CS.parseShare('sp1234567890.' + code);
  assert.ok(p && p.role === r && p.bookId === 'sp1234567890', r);
});
assert.strictEqual(CS.parseShare('sp1234567890.XXXXXXXX'), null);

/* progress is a record of its own */
const p = L.sanitizeProject({ name: 'P', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'Concrete', unit: 'M³', qty: 10, rate: 100, done: 4 }, { id: 2, no: '2', desc: 'Block', unit: 'M²', qty: 50, rate: 20, done: 0 }] }, 1);
const recs = L.projectRecords(p);
assert.ok(recs.b1 && recs.b1.done === undefined && recs.g1 && recs.g1.done === 4 && !recs.g2, 'progress leaves the BoQ record');
const back = L.applyProjectRecords(L.sanitizeProject({ name: 'P', boqLines: 2 }, 1), JSON.parse(JSON.stringify(recs)));
assert.strictEqual(back.boq.find(i => i.id === 1).done, 4);
const m2 = JSON.parse(JSON.stringify(recs)); m2.g1.done = 7;
assert.strictEqual(L.applyProjectRecords(back, m2).boq.find(i => i.id === 1).done, 7, 'site staff change progress');
const legacy = JSON.parse(JSON.stringify(recs)); delete legacy.g1; legacy.b1.done = 3;
assert.strictEqual(L.applyProjectRecords(L.sanitizeProject({ name: 'P', boqLines: 2 }, 1), legacy).boq.find(i => i.id === 1).done, 3, 'records from the older app still load');

/* merge: a site user's edit of a rate is dropped, the progress is kept */
const remote = {}; Object.keys(recs).forEach(k => { remote[k] = { u: 100, d: JSON.stringify(recs[k]) }; });
const local = JSON.parse(JSON.stringify(recs)); local.b1.rate = 999; local.g1.done = 6;
const r = CS.mergeRecs({ local, S: (() => { const s = {}; Object.keys(recs).forEach(k => { s[k] = CS.rsig(recs[k]); }); return s; })(), U: { b1: 100, g1: 100, b2: 100, info: 100, ord: 100 }, remote, canWrite: true, canWriteKey: k => L.roleCanWrite('site', k), now: 200 });
assert.strictEqual(r.merged.b1.rate, 100, 'rate change dropped');
assert.ok(r.push.g1 && JSON.parse(r.push.g1.d).done === 6 && !r.push.b1, 'progress is pushed, the rate is not');

/* the rules file is the one in the code */
assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase-rules.json'), 'utf8')), JSON.parse(JSON.stringify(CS.RULES)), 'firebase-rules.json is up to date');
const rec = JSON.stringify(CS.RULES.rules.projects.$p.rec.$k);
assert.ok(/engineer/.test(rec) && /supervisor/.test(rec) && /accountant/.test(rec) && /\[gdwa\]/.test(rec));
console.log('ok   roles, progress records, invite codes and rules');
