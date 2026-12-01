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
assert.ok(/engineer/.test(rec) && /supervisor/.test(rec) && /accountant/.test(rec) && /\[gqtr\]\[0-9\]/.test(rec) && /meta\/approve/.test(rec) && /contains\('g'\)/.test(rec), 'rules know roles, custom letters and the approval switch');

/* ---- custom permissions, costs switch, approvers ---- */
assert.strictEqual(L.roleLetters('site'), 'gdwa'); assert.strictEqual(L.roleLetters('accountant'), 'icl'); assert.strictEqual(L.roleLetters('edit'), 'ibgdwacl');
assert.strictEqual(L.cleanW('lgx'), 'gl'); assert.strictEqual(L.cleanW(5), undefined);
assert.ok(can('site', 'g1') && !L.roleCanWrite('site', 'c1') && L.roleCanWrite('site', 'c1', 'gc'), 'custom letters add rights');
assert.ok(!L.roleCanWrite('engineer', 'b1', 'g') && L.roleCanWrite('engineer', 'g1', 'g') && L.roleCanWrite('site', 'q5', 'g') && !L.roleCanWrite('view', 'g1', ''), 'custom letters take rights away; view with letters can write them');
assert.ok(L.roleCanWrite('view', 'd1', 'd') && L.roleCanWrite('view', 'ord', 'b') && L.roleCanWrite('view', 'info', 'i') && L.roleCanWrite('owner', 'c1', ''), 'ord follows b, info follows i, owner always');
assert.ok(L.roleSeesCosts('site', true) && !L.roleSeesCosts('engineer', false) && L.roleSeesCosts('owner', false) && L.roleSeesCosts('supervisor') && !L.roleSeesCosts('site'), 'costs switch');
assert.ok(L.roleApproves('supervisor') && L.roleApproves('engineer') && !L.roleApproves('site') && !L.roleApproves('accountant') && L.roleApproves('site', true) && !L.roleApproves('engineer', false), 'approvers');
assert.strictEqual(L.roleSections('site', 'gc'), null); assert.ok(L.roleSections('site'));
const sp = L.sanitizeProject({ name: 'P', boqLines: 2, sync: { id: 'sp1234567890', role: 'site', w: 'gxa', cost: true, ap: false, approve: true } }, 1).sync;
assert.ok(sp.w === 'ga' && sp.cost === true && sp.ap === false && sp.approve === true, 'rights are kept in the project link');

/* invite messages: the code is found inside a pasted message */
const msg = 'Join my project “Badesa Corridor” in Construction PM as Site.\n2. paste this:\nsp8k3m2q9x7a4b.F7K2M9QX\nValid until 30/11/2026.';
const sh = CS.parseShare(msg);
assert.ok(sh && sh.bookId === 'sp8k3m2q9x7a4b' && sh.code === 'F7K2M9QX' && sh.role === 'site', 'code found in a message');
assert.strictEqual(CS.parseShare('hello there'), null);
const flat = CS.parseShare('Install the app, then paste this:[sp8k3m2q9x7a4b.F7K2M9QX]Valid until 30/11/2026.');   // a text box drops the line breaks
assert.ok(flat && flat.bookId === 'sp8k3m2q9x7a4b' && flat.code === 'F7K2M9QX', 'code found when line breaks are removed');

/* approvals: a person who may not approve sends pending entries; an approver decides */
const base = L.sanitizeProject({ name: 'P', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'Concrete', unit: 'M³', qty: 10, rate: 100, done: 4 }, { id: 2, no: '2', desc: 'Block', unit: 'M²', qty: 50, rate: 20, done: 0 }] }, 1);
const rem = {}; const rr = L.projectRecords(base); Object.keys(rr).forEach(k => { rem[k] = { u: 100, d: JSON.stringify(rr[k]) }; });
const sig = {}; Object.keys(rr).forEach(k => { sig[k] = CS.rsig(rr[k]); });
const mine = JSON.parse(JSON.stringify(base)); mine.boq[0].done = 6; mine.boq[1].done = 5;       // the foreman enters progress
const n = L.pendFromLocal(mine, sig, 'uidF', 'Foreman', 200, CS.rsig);
assert.strictEqual(n, 2); assert.ok(mine.pend[1].done === 6 && mine.pend[2].by === 'uidF');
const gate = k => !/^g\d/.test(k) && L.roleCanWrite('site', k);
const m1 = CS.mergeRecs({ local: L.projectRecords(mine), S: sig, U: { info: 100, ord: 100, b1: 100, b2: 100, g1: 100 }, remote: rem, canWrite: true, canWriteKey: gate, now: 300 });
assert.ok(m1.push.q1 && m1.push.q2 && !m1.push.g1 && !m1.push.g2, 'entries go up as pending, not as progress');
assert.strictEqual(m1.merged.g1.done, 4, 'approved progress stays what it was');
const after = L.applyProjectRecords(JSON.parse(JSON.stringify(mine)), m1.merged, 'uidF');
assert.ok(after.boq[0].done === 6 && after.boq[1].done === 5, 'the foreman still sees his own entry');
const other = L.applyProjectRecords(JSON.parse(JSON.stringify(base)), m1.merged, 'uidX');
assert.ok(other.boq[0].done === 4 && other.boq[1].done === 0 && other.pend[1].done === 6, 'others see the approved value and the pending entry');
L.resolvePend(other, 1, true); L.resolvePend(other, 2, false);
assert.ok(other.boq[0].done === 6 && other.boq[1].done === 0 && !other.pend[1] && !other.pend[2], 'approve / reject');
const mApp = CS.mergeRecs({ local: L.projectRecords(other), S: (() => { const s2 = {}; const r2 = L.projectRecords(L.applyProjectRecords(JSON.parse(JSON.stringify(base)), m1.merged, 'uidX')); Object.keys(r2).forEach(k => { s2[k] = CS.rsig(r2[k]); }); return s2; })(), U: m1.U, remote: Object.assign({}, rem, m1.push), canWrite: true, canWriteKey: k => L.roleCanWrite('supervisor', k), now: 400 });
assert.ok(mApp.push.g1 && JSON.parse(mApp.push.g1.d).done === 6 && mApp.push.q1 && mApp.push.q1.x === 1 && mApp.push.q2.x === 1, 'approval writes progress and removes the pending records');

const oc = L.sanitizeProject({ name: 'O', boqLines: 2, certs: [{ no: 'IPC-2', date: '2026-02-01', gross: 2 }, { no: 'IPC-1', date: '2026-01-01', gross: 1 }, { no: 'x', date: '2026-03-01', gross: 3, final: true }] }, 1);
assert.deepStrictEqual(L.certsNewestFirst(oc).map(c => L.certLabel(c)), ['IPC - Final', 'IPC-2', 'IPC-1'], 'Client tab order: Final first, IPC-1 last');
console.log('ok   roles, progress records, invite codes, custom permissions, approvals and rules');

/* take-off lines travel as records t<id>, with the progress rights */
{
  const q = L.sanitizeProject({ name: 'T', boqLines: 2, boq: [{ id: 1, desc: 'Concrete', unit: 'M³', qty: 10, rate: 5 }],
    takeoff: [{ id: 7, itemId: '1', itemNo: '1', desc: 'Concrete', unit: 'm³', type: 'Volume', L: 2, W: 2, H: 2, N: 1, qty: 8, date: '2026-12-01', name: 'Abebe', applied: '' }, { itemId: null, qty: 3 }] }, 1);
  assert.strictEqual(q.takeoff.length, 1, 'a line without an item is dropped');
  const recs = L.projectRecords(q);
  assert.ok(recs.t7 && recs.t7.qty === 8 && recs.t7.date === '2026-12-01', 'take-off line is a record');
  assert.ok(L.roleCanWrite('site', 't7') && L.roleCanWrite('supervisor', 't7') && L.roleCanWrite('engineer', 't7') && !L.roleCanWrite('accountant', 't7') && !L.roleCanWrite('view', 't7'), 'take-off follows the progress rights');
  assert.ok(L.roleCanWrite('view', 't7', 'g') && !L.roleCanWrite('site', 't7', 'd'), 'custom letters: g gives take-off');
  const back = L.applyProjectRecords(L.sanitizeProject({ name: 'T', boqLines: 2, id: 5 }, 1), recs);
  assert.strictEqual(back.takeoff.length, 1); assert.strictEqual(back.takeoff[0].name, 'Abebe');
}
