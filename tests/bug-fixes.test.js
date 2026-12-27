/* Bugs found in the December 2026 check: ids, certificates with extra items, CSV total row, photos, full storage, slow clocks. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js'), CS = require('../web/sync.js');

/* ids are unique, growing whole numbers, also for a big import inside one millisecond or when the clock jumps back */
const realNow = Date.now;
try {
  Date.now = () => 1800000000000;
  const ids = []; for (let i = 0; i < 20000; i++) ids.push(L.newId());
  Date.now = () => 1700000000000;
  ids.push(L.newId());
  assert.strictEqual(new Set(ids).size, ids.length, 'no id twice');
  assert.ok(ids.every((x, i) => Number.isSafeInteger(x) && (!i || x > ids[i - 1])), 'each id is larger than the one before');
} finally { Date.now = realNow; }

/* extra items (not in the BoQ) of a certificate are not taken off the BoQ work of the next one */
const p = L.sanitizeProject({ name: 'P', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'Concrete', unit: 'M3', qty: 10, rate: 100, done: 2 }],
  certs: [{ id: 11, no: '1', date: '2026-01-01', gross: 110, status: 'approved', snap: { 1: 1 }, variations: [{ desc: 'Extra', unit: 'LS', qty: 1, rate: 10 }] }] }, 1);
assert.strictEqual(L.certifiedWork(p), 100);
assert.strictEqual(L.proposeCertGross(p), 100, 'next certificate: 200 done - 100 certified');
p.certs.push(L.sanitizeCert({ id: 12, no: '2', date: '2026-02-01', gross: 25, variations: [{ desc: 'More', unit: 'LS', qty: 1, rate: 20 }] }));
assert.strictEqual(L.refreshDraft(p, p.certs[1]), 120, 'refresh: 100 BoQ work + its own 20 extra');
assert.strictEqual(L.proposeCertGross(p), 0, 'everything is certified now');

/* the BoQ CSV comes back without its closing TOTAL row; a real row with that name stays */
let back = L.boqFromCsv(L.boqCsv(p));
assert.deepStrictEqual(back.items.map(i => i.desc), ['Concrete']);
assert.strictEqual(back.skipped, 0);
back = L.boqFromCsv('No,Description,Unit,Qty,Rate\n1,Concrete,M3,2,5\n2,TOTAL,LS,1,9\n');
assert.deepStrictEqual(back.items.map(i => i.desc), ['Concrete', 'TOTAL']);

/* the photos of a project include the site diary, also for a project already in the trash */
const ph = { photos: [1], bills: [{ photos: [2] }], diary: [{ photos: [3, 1] }, {}] };
assert.deepStrictEqual(L.projectPhotoIds(ph), [1, 2, 3]);
assert.ok(L.trashPhotoIds([{ kind: 'project', photos: [1, 2], payload: ph }]).includes(3));

/* full storage: automatic restore points give way, oldest first; those made by hand stay; false when it still does not fit */
function store(max) {
  const m = {};
  return { m, getItem: k => (k in m ? m[k] : null), setItem(k, v) {
    const size = Object.keys(m).reduce((a, x) => a + (x === k ? 0 : m[x].length), 0) + v.length;
    if (size > max) throw new Error('QuotaExceededError');
    m[k] = v;
  } };
}
const pad = 'x'.repeat(300), kinds = s => JSON.parse(s.m.rp).a.map(r => r.ts);
const s1 = store(1300);
s1.setItem('rp', JSON.stringify({ a: [{ ts: 3, kind: 'auto', json: pad }, { ts: 2, kind: 'auto', json: pad }, { ts: 1, kind: 'manual', json: pad }] }));
assert.strictEqual(L.storeWithRoom(s1, 'data', 'y'.repeat(500), 'rp'), true);
assert.deepStrictEqual(kinds(s1), [3, 1], 'only the oldest automatic copy went');
assert.strictEqual(L.storeWithRoom(s1, 'data', 'z'.repeat(1200), 'rp'), false);
assert.deepStrictEqual(kinds(s1), [1], 'the copy made by hand is kept');
assert.strictEqual(s1.m.data, 'y'.repeat(500), 'the last good save is still there');

/* shared project: phone B's clock is behind phone A's */
const go = o => CS.mergeRecs(Object.assign({ canWrite: true }, o));
const a1 = go({ local: { b1: { q: 1 } }, now: 1000 });
const b1 = go({ local: {}, remote: a1.push, now: 900 });
const b2 = go({ local: { b1: { q: 2 } }, S: b1.S, U: b1.U, remote: a1.push, now: 910 });
assert.ok(b2.push.b1.u > 1000, 'an edit is never dated before the one it replaces');
assert.strictEqual(b2.conflicts, 0);
const a2 = go({ local: a1.merged, S: a1.S, U: a1.U, remote: b2.push, now: 2000 });
assert.deepStrictEqual(a2.merged.b1, { q: 2 }, 'A gets the edit of B');
const a3 = go({ local: a1.merged, S: a1.S, U: a1.U, remote: { b1: { u: 910, d: '{"q":3}' } }, now: 2000 });
assert.deepStrictEqual(a3.merged.b1, { q: 3 }, 'also from a phone that still has the older version of the app');
const a4 = go({ local: a3.merged, S: a3.S, U: a3.U, remote: { b1: { u: 910, d: '{"q":3}' } }, now: 2100 });
assert.deepStrictEqual([a4.changed, Object.keys(a4.push).length], [false, 0], 'then it is quiet');
const del = go({ local: {}, S: b1.S, U: b1.U, remote: a1.push, now: 920 });
assert.strictEqual(go({ local: a1.merged, S: a1.S, U: a1.U, remote: del.push, now: 2000 }).merged.b1, undefined, 'a deletion arrives too');

console.log('ok   bug fixes: ids, extra items, csv total, photos, full storage, slow clocks');
