/* Run: node tests/share.test.js -- invite links (share.js, the same file in CallaaBook, Construction PM and TruckBook) */
'use strict';
const assert = require('assert'), S = require('../web/share.js'), CS = require('../web/sync.js');
const code = 'sp1234567890.' + CS.newInviteCode('site'), l = S.link('cpm', code, "Block (A)'s 1/2 ሆስፒታል");
assert.ok(!/[\s'()]/.test(l), 'a chat app keeps the link in one piece');
assert.deepStrictEqual(S.parse('Hello\n' + l + '\n\nCode: x'), { app: 'cpm', code: code, name: "Block (A)'s 1/2 ሆስፒታል" });
assert.strictEqual(S.parse('constructionpm://join/' + code + '/Clinic').name, 'Clinic');
assert.strictEqual(S.parse('#join=' + code).code, code);
assert.strictEqual(S.parse('nothing here'), null);
assert.strictEqual(CS.parseShare(S.codeIn('text ' + l)).role, 'site');
assert.strictEqual(S.codeIn(code), code);
/* people asked by email get it by themselves, once; without a connection the wish is kept */
(async () => {
  let cfg = { uid: 'me', wishes: { uid: 'me', list: [{ k: 'a@x,com', id: 'sp1', name: 'P', r: { role: 'site' } }, { k: 'b@x,com', id: 'sp1', name: 'P', r: { role: 'view' } }] } }, given = [], net = true;
  const cloud = { cfg: () => cfg, patchCfg: p => Object.assign(cfg, p) }, people = { state: () => ({ loaded: true }), list: () => [{ uid: 'A', name: 'Ann', email: 'a@x.com' }], notify: () => Promise.resolve(true) };
  const o = { people, cloud, lang: () => 'en', toast: () => {}, ekey: e => e.replace(/\./g, ','), give: (id, p, r) => { if (net) { const e = new Error('n'); e.code = 'network'; return Promise.reject(e); } given.push([id, p.uid, r.role]); return Promise.resolve(); } };
  await S.settle(o); assert.strictEqual(cfg.wishes.list.length, 2);
  net = false; await S.settle(o); await S.settle(o);
  assert.deepStrictEqual(given, [['sp1', 'A', 'site']]); assert.deepStrictEqual(cfg.wishes.list.map(w => w.k), ['b@x,com']);
  cfg.uid = 'other'; await S.settle(o); assert.strictEqual(given.length, 1, 'never for another account');
  console.log('ok   invite links and sharing by itself after accepting');
})().catch(e => { console.error(e); process.exit(1); });
