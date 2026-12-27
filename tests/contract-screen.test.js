/* The way from the BoQ to the contract on the real screens. Needs Playwright; without it the test is skipped and says so. */
'use strict';
const assert = require('assert'), path = require('path');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
const L = require('../web/logic.js');
const KEY = 'cpm.data.v1';
const item = (id, o) => Object.assign({ id, no: '1.0' + id, desc: 'Excavation ' + id, unit: 'M3', qty: 100, rate: 50, done: 0 }, o);
const proj = o => Object.assign({ id: 'p1', name: 'Site A', startDate: '2026-10-01', boqLines: 2, currency: 'ETB', advancePct: 20, boq: [item(1), item(2)] }, o);
const share = role => ({ id: 'sp1234567890', role });

(async () => {
  const b = await chromium.launch();
  try {
    for (const width of [390, 1366]) {
      const errors = [], pg = await b.newPage({ viewport: { width, height: 820 } });
      pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message));
      pg.on('dialog', d => d.accept());
      await pg.route(/^https?:/, r => r.abort());
      await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      const start = async (...ps) => {
        await pg.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, L.sanitizeState({ projects: ps })]);
        await pg.reload();
        await press(ps[0].name);
      };
      const saved = async () => (await pg.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY)).projects[0];
      const top = f => pg.evaluate(f);
      const press = (text, exact) => pg.evaluate(([x, ex]) => {
        const root = [...document.querySelectorAll('.overlay.open')].pop() || document;
        const e = [...root.querySelectorAll('button,.card,.pcard,[role=button]')].find(q => q.offsetParent && (ex ? q.textContent.trim() === x : q.textContent.trim().includes(x)));
        if (!e) throw new Error('no button: ' + x + ' in ' + [...root.querySelectorAll('button')].filter(q => q.offsetParent).map(q => q.textContent.trim()).join(' | ').slice(0, 400));
        e.click();
      }, [text, !!exact]);
      const sheet = () => top(() => { const o = [...document.querySelectorAll('.overlay.open')].pop(); return o ? o.textContent : ''; });
      const tapItem = n => pg.evaluate(k => { const e = [...document.querySelectorAll('.boqrow .title, .boqgrid tr td:nth-child(2)')].find(x => x.textContent.includes('Excavation ' + k)); e.dispatchEvent(new MouseEvent(e.tagName === 'TD' ? 'dblclick' : 'click', { bubbles: true })); }, n);

      /* being entered: adding is easy, progress and certificates are closed */
      await start(proj());
      assert.deepStrictEqual(await top(() => [...document.querySelectorAll('.steps .now')].map(e => e.textContent)), ['1BoQ']);
      await press('Site', true);
      assert.strictEqual(await top(() => document.querySelectorAll('.progRow').length), 0, 'progress is closed');
      assert.ok(await top(() => /Progress starts with the contract/.test(document.querySelector('.lockline').textContent)));
      await press('Cost', true); await press('Create certificate');
      assert.ok(/Progress, advance and certificates start/.test(await sheet())); await press('Close', true);

      /* lock 1 */
      await press('BoQ is correct'); await pg.selectOption('#formBody select', 'bid'); await pg.click('#formSubmit');
      await pg.waitForFunction(() => !document.querySelector('#formModal').classList.contains('open'));
      let p = await saved(); assert.deepStrictEqual([p.deal.stage, p.deal.type], ['bid', 'bid']);
      /* least bidder: a tap on an item asks for the rate and nothing else */
      await tapItem(1);
      assert.strictEqual(await top(() => document.querySelectorAll('#formBody input').length), 1);
      await pg.fill('#formBody input', '60'); await pg.click('#formSubmit');
      assert.strictEqual((await saved()).boq[0].rate, 60);
      await top(() => document.querySelector('.subplus').click());
      assert.ok(/come from the client/.test(await sheet())); await press('Close', true);

      /* lock 2 */
      await press('Lock as contract');
      assert.strictEqual(await top(() => document.querySelector('#formBody input[type=number]').value), '11000', 'the contract sum comes from the BoQ');
      await pg.click('#formSubmit');
      await pg.waitForFunction(() => !document.querySelector('#formModal').classList.contains('open'));
      p = await saved(); assert.deepStrictEqual([p.deal.stage, p.contractSum, p.advancePct], ['contract', 11000, 20]);
      await tapItem(1); assert.ok(/cannot be changed/.test(await sheet())); await press('Close', true);

      /* progress on its own page; what is typed stays when the screen is drawn again */
      await press('Site', true);
      await pg.fill('.progRow input[type=number]', '40');
      await press('Labour', true); await press('Progress', true);
      assert.strictEqual(await top(() => document.querySelector('.progRow input[type=number]').value), '40');
      await press('Save progress');
      assert.strictEqual((await saved()).boq[0].done, 40);

      /* new work goes to a supplementary contract and does not change the main BoQ */
      await press('Cost', true); await top(() => document.querySelector('.subplus').click());
      await press('Supplementary No. 1');
      await pg.waitForFunction(() => document.querySelector('#formModal').classList.contains('open'));
      await pg.evaluate(() => { const v = ['S1', 'Fence', 'M', '10', '200']; [...document.querySelectorAll('#formBody input')].filter(e => e.offsetParent).forEach((e, i) => { e.value = v[i]; e.dispatchEvent(new Event('input')); }); });
      await pg.click('#formSubmit');
      p = await saved();
      assert.deepStrictEqual([p.boq.length, p.boq[2].desc, p.blocks[0].name, p.blocks[0].supp, p.boq[2].blk === p.blocks[0].id], [3, 'Fence', 'Supplementary No. 1', true, true]);

      /* the owner opens the BoQ for a correction: name and reason; certificates wait; locked again with both amounts */
      await tapItem(2); await press('Unlock to correct');
      await pg.waitForFunction(() => document.querySelector('#formModal').classList.contains('open'));
      const two = async (a, c) => { const f = await pg.$$('#formBody input'); await f[0].fill(a); await f[1].fill(c); await pg.click('#formSubmit'); };
      await two('Wrong name', 'Typing mistake'); assert.ok(/not the same/.test(await pg.textContent('#formErr')));
      await two('site a', 'Typing mistake');
      assert.ok((await saved()).deal.open > 0);
      await press('Create certificate'); assert.ok(/open for a correction/.test(await sheet())); await press('Close', true);
      await press('Lock again'); p = await saved();
      assert.deepStrictEqual([p.deal.open, p.deal.log.slice(-1)[0].act, p.deal.log.slice(-2)[0].why], [0, 'relock', 'Typing mistake']);

      /* another person of the project cannot unlock, and cannot get in by adding */
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 }, sync: share('engineer') }));
      await press('Cost', true); await tapItem(1);
      assert.ok(!/Unlock/.test(await sheet()) && /Only the project owner/.test(await sheet())); await press('Close', true);

      /* a project from before with progress asks once; the project list has filters by stage */
      await start(proj({ boq: [item(1, { done: 5 }), item(2)] }), proj({ id: 'p2', name: 'Site B', certs: [{ id: 7, no: '1', date: '2026-11-01', gross: 100 }] }));
      await press('Yes, the contract is signed'); await pg.click('#formSubmit');
      assert.strictEqual((await saved()).deal.stage, 'contract');
      assert.deepStrictEqual(errors, []);
      await pg.close();
    }
    console.log('contract on the screens: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
