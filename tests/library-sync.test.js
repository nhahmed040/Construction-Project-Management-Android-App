/* The libraries on two devices of one account, against a stand-in for the online database: nothing typed is lost, whatever the clocks say */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
const LIB = { materials: [{ id: 11, desc: 'Cement - PPC', pUnit: 'QTL', aUnit: 'KG', conv: 100, price: 1000, place: 'Adama' }, { id: 13, desc: 'Sand', pUnit: 'M3', aUnit: 'M3', price: 500 }], labour: [], equipment: [] };
const TPL = ['Alpha', 'Beta', 'Gamma'].map((n, i) => ({ id: 51 + i, name: n + ' work', unit: 'M2', mats: [{ desc: 'Sand', unit: 'M3', qty: 1 }] }));
function online() {
  const root = {}, o = { root, wait: 0 };
  o.answer = async r => {
    const q = r.request(), u = new URL(q.url()), m = q.method(); if (!/firebaseio/.test(u.hostname)) return r.abort();
    const p = decodeURIComponent(u.pathname.replace('.json', '')).split('/').filter(Boolean), last = p.pop(), body = q.postData() ? JSON.parse(q.postData()) : null; let n = root, out = null;
    for (const k of p) { if (!n[k]) { if (m === 'GET') { n = {}; break; } n[k] = {}; } n = n[k]; }
    if (m === 'GET') out = n[last] === undefined ? null : n[last]; else if (m === 'DELETE') delete n[last]; else out = n[last] = m === 'PUT' ? body : Object.assign(n[last] || {}, body);
    const text = JSON.stringify(out); if (m === 'GET' && last === 'libs' && o.wait) await new Promise(f => setTimeout(f, o.wait));
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: text });
  };
  o.price = i => JSON.parse(root.users.u1.libs.price).materials[i].price; return o;
}
(async () => {
  const b = await chromium.launch(), errs = [];
  async function device(D, fast, full) {
    const cx = await b.newContext({ viewport: { width: 380, height: 800 } }), pg = await cx.newPage(); pg.setDefaultTimeout(8000); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept()); await cx.route(/^https?:/, r => D.answer(r));
    await pg.addInitScript(k => { const n = Date.now.bind(Date); Date.now = () => n() + k; }, fast || 0); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    await pg.evaluate(s => { localStorage.setItem('cpm.data.v1', JSON.stringify(s)); localStorage.setItem('cpm.cloud.v1', JSON.stringify({ dbUrl: 'https://x.firebaseio.com', apiKey: 'k', uid: 'u1', email: 'u@x.com', refresh: 'r', idToken: 't', exp: 1e15, profile: { name: 'U' } })); }, L.sanitizeState({ settings: { lang: 'en', priceLib: full ? LIB : null, analysisLib: full ? TPL : [] }, projects: [] }));
    await pg.reload(); await pg.waitForTimeout(700);
    pg.sync = async () => { await pg.evaluate(() => window.__syncNow()); await pg.waitForTimeout(100); };
    pg.syncTo = async v => { for (let i = 0; i < 40; i++) { await pg.sync(); if ((await pg.has()).p[0] === v) return; } throw new Error('never synced'); };   // a sync asked for during another one is left out
    pg.press = x => pg.evaluate(q => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button,[role=button]')].find(z => z.offsetParent && z.textContent.includes(q)); if (!e) throw new Error('no button ' + q); e.click(); }, x);
    pg.type = (i, v) => pg.evaluate(([i, v]) => { const e = document.querySelectorAll('.pucell input')[i]; e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [i, v]);
    pg.has = () => pg.evaluate(() => { const s = JSON.parse(localStorage['cpm.data.v1']).settings; return { p: s.priceLib.materials.map(m => m.price), m: s.priceLib.materials[0], t: s.analysisLib.map(x => x.name.split(' ')[0]) }; });
    return pg;
  }
  async function pair(fast) { const D = online(), A = await device(D, fast, true); await A.sync(); const B = await device(D, 0, false); await B.sync(); assert.deepStrictEqual((await B.has()).p, [1000, 500]); await A.press('Libraries'); await B.press('Libraries'); return [D, A, B]; }
  const jobs = {
    async clock() { const [D, A, B] = await pair(600000); await B.type(0, 2222); await B.sync(); await A.sync(); assert.deepStrictEqual((await A.has()).p, [2222, 500], 'a device whose clock is ahead takes the change'); await A.type(1, 555); await A.sync(); await B.sync(); assert.deepStrictEqual((await B.has()).p, [2222, 555]); },
    async typing() {
      const [D, A, B] = await pair(); await A.type(0, 1111); await A.sync(); D.wait = 900; const s = B.evaluate(() => window.__syncNow()); await B.waitForTimeout(350); await B.type(1, 999);
      await B.waitForFunction(() => /changed on another device/.test(document.body.textContent)); assert.deepStrictEqual((await B.has()).p, [1000, 999], 'it asks, and what was typed is still there'); await B.press("Keep this device's"); await s; assert.strictEqual(D.price(1), 999);
    },
    async form() {
      const [D, A, B] = await pair(); await A.type(0, 1111); await A.sync(); await B.evaluate(() => document.querySelectorAll('.puname')[0].click());
      await B.evaluate(() => { [...document.querySelectorAll('#formModal label.field')].find(l => /Place of the price/.test(l.textContent)).querySelector('input').value = 'Chiro'; });
      await B.syncTo(1111); await B.press('Save'); const h = await B.has(); assert.strictEqual(h.m.place, 'Chiro', 'the form is saved'); assert.strictEqual(h.p[0], 1111, 'the new price of the other device stays');
    },
    async waits() {
      const [D, A, B] = await pair(); await A.type(0, 1111); await A.sync(); await B.evaluate(() => document.querySelectorAll('.puname')[1].click()); await B.evaluate(() => window.__scheduleSync()); await B.waitForTimeout(3300); assert.deepStrictEqual((await B.has()).p, [1000, 500], 'not under an open form');
      await B.press('Cancel'); await B.evaluate(() => window.__scheduleSync()); await B.waitForTimeout(3300); assert.deepStrictEqual((await B.has()).p, [1111, 500]);
    },
    async analysis() { const [D, A, B] = await pair(); await A.type(0, 1111); await A.sync(); await B.press('Rate analyses'); await B.press('Alpha work'); await B.syncTo(1111); await B.press('Delete'); assert.deepStrictEqual((await B.has()).t, ['Beta', 'Gamma'], 'the one that was asked for is deleted'); }
  };
  try { await Promise.all(Object.keys(jobs).map(k => jobs[k]().catch(e => { e.message = k + ': ' + e.message; throw e; }))); assert.deepStrictEqual(errs, []); console.log('library sync ok'); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
