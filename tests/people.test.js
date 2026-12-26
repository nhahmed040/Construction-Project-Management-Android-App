/* Run: node tests/people.test.js -- the People list (people.js), project blocks through a sync */
'use strict';
const assert = require('assert'), P = require('../web/people.js'), CS = require('../web/sync.js'), L = require('../web/logic.js');
let root = {}; const verified = { a: true, b: true, c: false }, mails = { a: 'ann@x.com', b: 'Bob@y.co.et', c: 'cy@z.com' };
function cloud(uid) {
  const db = (m, path, body) => {
    const k = path.split('/'), last = k.pop(); let n = root;
    if (m === 'GET') { for (const x of k) n = n && n[x]; const v = n && n[last]; return Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))); }
    if (/^inbox\//.test(path) && !(((root.people || {})[k[1]] || {})[uid]) && k[1] !== uid) { const e = new Error('permission'); e.code = 'permission'; return Promise.reject(e); }
    for (const x of k) n = n[x] = n[x] || {};
    if (m === 'PUT') n[last] = JSON.parse(JSON.stringify(body)); else delete n[last];
    return Promise.resolve(null);
  };
  return { db, cfg: () => ({ uid, email: mails[uid], profile: { name: uid.toUpperCase() } }), patchCfg: () => {}, token: () => Promise.resolve('t'), authCall: () => Promise.resolve({ users: [{ email: mails[uid], emailVerified: verified[uid] }] }) };
}
(async () => {
  assert.strictEqual(P.ekey(' Bob.K@Y.co.et '), 'bob,k@y,co,et'); ['x', 'a@b', 'a/b@c.d', 'a b@c.d', ''].forEach(x => assert.strictEqual(P.mail(x), ''));
  const a = P.create({ app: 'cpm', cloud: cloud('a') }), b = P.create({ app: 'cpm', cloud: cloud('b') }), c = P.create({ app: 'cpm', cloud: cloud('c') });
  await a.load(); await assert.rejects(() => a.ask('ANN@x.com'), e => e.code === 'self'); await a.ask('bob@Y.co.et');
  assert.strictEqual(await a.notify('b', 'sp1', 'House', 'edit'), false, 'not accepted yet: no note');
  await b.load(); assert.ok(b.state().reqs.a); await b.accept('a'); assert.ok(root.people.a.b.email === 'Bob@y.co.et' && root.people.b.a.name === 'A' && !root.preq['bob@y,co,et'].a);
  await a.load(); assert.deepStrictEqual(a.list().map(x => x.uid), ['b']); assert.deepStrictEqual(a.state().asked, {}); await assert.rejects(() => a.ask('bob@y.co.et'), e => e.code === 'already');
  assert.strictEqual(await a.notify('b', 'sp1', 'House', 'edit'), true); const took = [];
  const got = await b.pull(it => { took.push(it.id); return Promise.resolve(); }); assert.deepStrictEqual([took, got[0].name, got[0].by], [['sp1'], 'House', 'A']); assert.deepStrictEqual(await b.pull(() => Promise.resolve()), []);
  const t = P.create({ app: 'truck', cloud: cloud('b') }); await a.notify('b', 'sp2', 'X', 'view'); assert.deepStrictEqual(await t.pull(() => Promise.resolve()), [], 'another app leaves the note alone');
  await c.load(); await assert.rejects(() => c.ask('ann@x.com'), e => e.code === 'verify', 'only a confirmed address can ask');
  await b.remove('a'); assert.ok(!root.people.a.b && !root.people.b.a); await b.load(); assert.strictEqual(await b.adopt([{ uid: 'a', name: 'A', email: 'ann@x.com' }]), false, 'a removed person is not put back');
  assert.strictEqual(await a.adopt([{ uid: 'c', name: 'C', email: 'cy@z.com' }]), true);
  /* project lists that used to be lost */
  const p = L.sanitizeProject({ name: 'X', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'a', unit: 'm', qty: 1, rate: 1, blk: 'b1' }], blocks: [{ id: 'b1', name: 'Main' }] }, 1), recs = JSON.parse(JSON.stringify(L.projectRecords(p)));
  assert.strictEqual(L.applyProjectRecords(L.sanitizeProject({ name: 'New', boqLines: 2 }, 1), recs, 'u').blocks[0].name, 'Main', 'blocks go along');
  delete recs.info.xl; assert.strictEqual(L.applyProjectRecords(p, recs, 'u').blocks.length, 1, 'an older app does not erase them');
  p.nosync = true; assert.strictEqual(L.projectRecords(p).info.nosync, undefined); assert.strictEqual(L.sanitizeProject(p, 1).nosync, true);
  console.log('ok   people, requests, notes and project blocks');
})().catch(e => { console.error(e); process.exit(1); });
/* the news under the bell */
(async () => {
  const cfg = { uid: 'n1', email: 'n@x.com' }, db = { people: { n1: {} }, asked: { 'o@x,com': { email: 'o@x.com' } }, reqs: null };
  const cloud = { cfg: () => cfg, patchCfg: p => Object.assign(cfg, p), token: () => Promise.resolve('t'), authCall: () => Promise.resolve({ users: [{ email: cfg.email, emailVerified: true }] }),
    db: (m, p) => Promise.resolve(m !== 'GET' ? null : /^preq/.test(p) ? db.reqs : /asked$/.test(p) ? Object.assign({}, db.asked) : /^people/.test(p) ? db.people.n1 : null) };
  const x = P.create({ app: 'cpm', cloud }); await x.load(); assert.strictEqual(x.news().length, 0);
  db.people.n1 = { o1: { name: 'Omar', email: 'O@x.com' } }; db.reqs = { z: { name: 'Zed', email: 'z@x.com' } }; await x.poll();
  assert.strictEqual(x.news()[0].k + x.news()[0].who, 'accOmar'); assert.ok(x.state().reqs.z); db.asked = {}; await x.poll(); assert.strictEqual(x.news().length, 1, 'told once');
  x.seen(); assert.ok(!x.news()[0].n); assert.strictEqual(P.create({ app: 'cpm', cloud }).news().length, 1, 'kept on this device');
  cfg.uid = 'n2'; assert.strictEqual(x.news().length, 0, 'not shown to another account');
  console.log('ok   news under the bell');
})().catch(e => { console.error(e); process.exit(1); });
