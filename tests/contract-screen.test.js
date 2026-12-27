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

      /* submitted: the offer is kept and the rates close; won: they open once more */
      await press('Bid submitted'); await pg.click('#formSubmit');
      p = await saved(); assert.deepStrictEqual([p.deal.sub.sum, p.deal.sub.rates[1]], [11000, 60]);
      await tapItem(1); assert.ok(/come from the client/.test(await sheet())); await press('Close', true);
      await press('Won or lost?'); await press('Won');
      await tapItem(2); await pg.fill('#formBody input', '40'); await pg.click('#formSubmit');

      /* lock 2 */
      await press('Lock as contract');
      assert.strictEqual(await top(() => document.querySelector('#formBody input[type=number]').value), '10000', 'the contract sum comes from the BoQ');
      assert.ok(/Submitted[\s\S]*11,000[\s\S]*Agreed[\s\S]*10,000[\s\S]*50(\.00)? → 40/.test(await pg.evaluate(() => document.querySelector('#formBody').textContent)), 'offer and agreed side by side');
      await pg.click('#formSubmit');
      await pg.waitForFunction(() => !document.querySelector('#formModal').classList.contains('open'));
      p = await saved(); assert.deepStrictEqual([p.deal.stage, p.contractSum, p.advancePct], ['contract', 10000, 20]);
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
      assert.ok(/Unlocked .*Typing mistake\. Press Lock again/.test(await pg.textContent('main')), 'who, why and how to close');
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

      /* addendum from a file: nothing changes before it is accepted; then lost, copied, and hidden prices for the team */
      await start(proj({ deal: { type: 'bid', stage: 'bid', n: 1 } }));
      await press('Cost', true); await tapItem(1); await press('Cancel', true);
      await press('More ▾'); 
      const [fc] = await Promise.all([pg.waitForEvent('filechooser'), press('Addendum')]);
      await fc.setFiles({ name: 'new.csv', mimeType: 'text/csv', buffer: Buffer.from('No,Description,Unit,Qty,Rate\n1.01,Excavation 1,M3,150,\n1.02,Excavation 2,M3,100,\n1.03,Stone masonry,M3,30,\n') });
      await pg.waitForSelector('.cmpmodal');
      assert.ok(/1 new · 0 removed · 1 changed · 1 the same/.test(await sheet()), await sheet());
      assert.strictEqual((await saved()).boq[0].qty, 100);
      await press('Accept the new BoQ');
      p = await saved(); assert.deepStrictEqual(p.boq.filter(i => i.qty).map(i => [i.qty, i.rate]), [[150, 50], [100, 50], [30, 0]]);
      await press('Projects', true); await top(() => { if (!document.querySelector('.steps')) document.querySelector('.pcard h3').click(); });
      await start(proj({ deal: { type: 'fixed', stage: 'bid', n: 2, sub: { date: '2026-12-01', sum: 10000, rates: {} } }, bills: [{ id: 4, date: '2026-12-01', supplier: 'Bank', code: 'bid', amount: 700 }] }));
      await press('Lost', true); await pg.click('#formSubmit');
      assert.strictEqual((await saved()).deal.stage, 'lost');
      await press('Site', true); await press('Diary', true); await press('Add'); assert.strictEqual(await top(() => document.querySelector('#formModal').classList.contains('open')), false, 'a lost bid is read only');
      await press('Projects', true); await press('Copy to new bid'); await pg.fill('#formBody input', 'Site C'); await pg.click('#formSubmit');
      const all = (await pg.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY)).projects; assert.deepStrictEqual(all.map(x => x.name), ['Site A', 'Site C']);

      await start(proj({ contractSum: 987654, deal: { type: 'bid', stage: 'bid', n: 1 }, sync: share('engineer') }));
      for (const x of ['Projects', 'Cost', 'Planning']) { await press(x, true); assert.ok(!/987,654|10,000\.00|50\.00/.test(await top(() => document.querySelector('#projDetail').textContent)), 'no price in ' + x); }
      await press('Cost', true); assert.ok(!(await top(() => [...document.querySelectorAll('.subseg button')].map(e => e.textContent))).some(x => /Rates|Client|Budget/.test(x)));

      /* a task that is not in the BoQ */
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 }, sched: { tasks: { 1: { dur: 3 } } } }));
      await press('Planning', true); await top(() => document.querySelector('.subplus').click());
      await pg.fill('#formBody input[type=number]', '6'); await pg.click('#formSubmit');
      p = await saved(); assert.deepStrictEqual([p.sched.extra[0].desc, p.sched.extra[0].at, p.boq.length], ['Mobilization', 'start', 2]);
      assert.ok(/Mobilization/.test(await top(() => document.querySelector('.schedlist').textContent)));
      assert.deepStrictEqual(errors, []);
      await pg.close();
    }
    console.log('contract on the screens: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
