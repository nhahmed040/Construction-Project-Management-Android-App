/* Invites with limits, joining and per-person rights, against an in-memory stand-in for the Firebase REST API. */
'use strict';
const assert = require('assert'), CS = require('../web/sync.js');

function fakeDb() {
  let root = {};
  const walk = (parts, make) => { let n = root; for (const p of parts) { if (n[p] == null || typeof n[p] !== 'object') { if (!make) return undefined; n[p] = {}; } n = n[p]; } return n; };
  const clean = (o) => { if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (o[k] === null) delete o[k]; else clean(o[k]); }); return o; };
  return function (url, opts) {
    const path = decodeURIComponent(url.split('.json')[0].replace(/^https:\/\/[^/]+\//, '')).split('/').filter(Boolean);
    const body = opts.body ? JSON.parse(opts.body) : undefined, last = path[path.length - 1], parent = path.slice(0, -1);
    let out = null;
    if (opts.method === 'GET') { let n = root; for (const p of path) { n = n != null && typeof n === 'object' ? n[p] : undefined; } out = n === undefined ? null : n; if (out && typeof out === 'object' && !Object.keys(out).length) out = null; }
    else if (opts.method === 'PUT') { const par = walk(parent, true); par[last] = JSON.parse(JSON.stringify(body)); out = body; }
    else if (opts.method === 'PATCH') { const n = walk(path, true); Object.assign(n, JSON.parse(JSON.stringify(body))); clean(root); out = body; }
    else if (opts.method === 'DELETE') { const par = walk(parent, false); if (par) delete par[last]; }
    return Promise.resolve({ status: 200, ok: true, text: () => Promise.resolve(JSON.stringify(out)) });
  };
}
function user(fetch, uid, clock) {
  let st = { dbUrl: 'https://x.firebaseio.com', apiKey: 'k', uid, email: uid + '@x.com', refresh: 'r', idToken: 't', exp: 1e15, profile: { name: uid } };
  return CS.createCloud({ fetch, store: { get: () => JSON.parse(JSON.stringify(st)), set: o => { st = o; } }, now: () => clock.t, defaults: {} });
}

(async () => {
  const f = fakeDb(), clock = { t: 1000000 };
  const owner = user(f, 'own', clock), a = user(f, 'amy', clock), b = user(f, 'bob', clock), c = user(f, 'cy', clock);
  await owner.createProject('sp1', 'Corridor');

  /* a custom invite: site role, may also enter certificates, costs shown, one day, single use */
  const inv = await owner.createPInvite('sp1', { role: 'site', w: 'gdwac', cost: true, days: 1, one: true });
  assert.ok(/^F/.test(inv.code) && inv.exp === clock.t + 86400000);
  const m = await a.joinProject('sp1', inv.code, 'site');
  assert.ok(m.role === 'site' && m.w === 'gdwac' && m.cost === true && m.ap === undefined, 'joiner gets exactly what the invite carries');
  const mem = (await owner.getProject('sp1')).members.amy;
  assert.ok(mem.w === 'gdwac' && mem.cost === true && mem.code === inv.code);
  await assert.rejects(() => b.joinProject('sp1', inv.code, 'site'), e => e.code === 'invite_used', 'single use');

  /* expiry and cancelling */
  const inv2 = await owner.createPInvite('sp1', { role: 'engineer', days: 1 }), inv3 = await owner.createPInvite('sp1', { role: 'view' });
  clock.t += 2 * 86400000;
  await assert.rejects(() => b.joinProject('sp1', inv2.code, 'engineer'), e => e.code === 'invite_expired', 'expired');
  await owner.revokePInvite('sp1', inv3.code);
  await assert.rejects(() => b.joinProject('sp1', inv3.code, 'view'), e => e.code === 'invite_gone', 'cancelled');
  const list = await owner.listPInvites('sp1');
  assert.ok(list[inv.code] && list[inv.code].used.amy && list[inv2.code] && !list[inv3.code], 'the owner sees every invite and its use');

  /* an older invite (just the role) still works */
  await owner.createProject('sp2', 'Old'); await f('https://x.firebaseio.com/pinvites/sp2/ZQWERTYU.json', { method: 'PUT', body: JSON.stringify('supervisor') });
  const m3 = await c.joinProject('sp2', 'ZQWERTYU', 'supervisor');
  assert.ok(m3.role === 'supervisor' && m3.w === undefined);

  /* changing a person: letters, costs, approver; a role change clears them */
  await owner.setPMember('sp1', 'amy', { w: 'g', cost: false, ap: true });
  let mm = (await owner.getProject('sp1')).members.amy;
  assert.ok(mm.w === 'g' && mm.cost === false && mm.ap === true && mm.role === 'site');
  await owner.setPMember('sp1', 'amy', { w: null, cost: null });
  mm = (await owner.getProject('sp1')).members.amy;
  assert.ok(mm.w === undefined && mm.cost === undefined && mm.ap === true, 'null removes a field');
  await owner.setPRole('sp1', 'amy', 'engineer');
  mm = (await owner.getProject('sp1')).members.amy;
  assert.ok(mm.role === 'engineer' && mm.w === undefined && mm.ap === undefined);

  /* approval switch is on the project */
  await owner.setPApprove('sp1', true);
  assert.strictEqual((await owner.getProject('sp1')).meta.approve, true);
  await owner.setPApprove('sp1', false);
  assert.strictEqual((await owner.getProject('sp1')).meta.approve, undefined);
  /* activity log */
  await owner.addLog('sp1', 'progress 2: 3.2 Concrete → 6', 'sync'); clock.t += 5; await a.addLog('sp1', 'diary 1', 'sync');
  const lg = await owner.getLog('sp1', 100);
  assert.ok(lg.list.length === 2 && lg.list[0].n === 'amy' && lg.list[1].s.indexOf('Concrete') > 0 && lg.extra.length === 0, 'log newest first');
  console.log('ok   invites (expiry, single use, cancel, older invites), joining, per-person rights, approval switch');
})().catch(e => { console.error(e); process.exit(1); });
