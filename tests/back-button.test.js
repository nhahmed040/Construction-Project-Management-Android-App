/* The Back button on the real screens. Needs Playwright; without it the test is skipped and says so. */
'use strict';
const assert = require('assert'), path = require('path');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
const L = require('../web/logic.js');
const KEY = 'cpm.data.v1';
const boq = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, no: '1.' + (i + 1), desc: 'Excavation ' + (i + 1), unit: 'M3', qty: 100, rate: 50, done: 0 }));
const proj = o => Object.assign({ id: 'p1', name: 'Site A', startDate: '2026-10-01', boqLines: 2, currency: 'ETB', advancePct: 20, contractSum: 200000, deal: { type: 'fixed', stage: 'contract', n: 1 }, boq }, o);

(async () => {
  const b = await chromium.launch();
  try {
    for (const width of [390, 1366]) {
      const errors = [], pg = await b.newPage({ viewport: { width, height: 820 } });
      pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', d => d.accept());
      await pg.route(/^https?:/, r => r.abort());
      await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      const wait = () => pg.waitForTimeout(60);
      const start = async (...ps) => { await pg.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, L.sanitizeState({ projects: ps })]); await pg.reload(); await wait(); };
      const press = async (text, exact) => { await pg.evaluate(([x, ex]) => {
        const root = [...document.querySelectorAll('.overlay.open')].pop() || document;
        const e = [...root.querySelectorAll('button,.pcard,[role=button]')].find(q => q.offsetParent && (ex ? q.textContent.trim() === x : q.textContent.includes(x)));
        if (!e) throw new Error('no button: ' + x + ' in ' + [...root.querySelectorAll('button')].filter(q => q.offsetParent).map(q => q.textContent.trim()).join(' | ').slice(0, 500));
        e.click();
      }, [text, !!exact]); await wait(); };
      const back = async () => { const r = await pg.evaluate(() => window.cbBack()); await wait(); return r; };
      const active = () => pg.evaluate(() => [...document.querySelectorAll('#projDetail .partseg .active, #projDetail .subseg .active')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join('/'));
      const list = () => pg.evaluate(() => !document.querySelector('#projList').hidden && !!document.querySelector('.pcard') && !!document.querySelector('.pcard').offsetParent && !document.querySelector('#view-projects').hidden);
      const home = () => pg.evaluate(() => { const e = document.querySelector('.homecards'); return !!e && !!e.offsetParent; });
      const windows = () => pg.evaluate(() => document.querySelectorAll('.overlay.open').length);
      const y = () => pg.evaluate(() => Math.round(window.pageYOffset));
      const section = async text => { await pg.evaluate(x => [...document.querySelectorAll('#projDetail .seg button')].find(e => e.offsetParent && e.textContent.trim() === x).click(), text); await wait(); };

      /* pages one by one, at the same place, then the list, Home and "press again" */
      await start(proj());
      if (await home()) await press('Site A'); else await press('Site A');
      const first = await active(); assert.ok(/BoQ/.test(first), first);
      assert.ok(await pg.evaluate(() => !!document.querySelector('#topBack').offsetParent), 'the arrow is there in a project');
      await pg.evaluate(() => window.scrollTo(0, 700)); await wait(); const y0 = await y(); assert.ok(y0 > 300, 'scrolled ' + y0);
      await section('Site'); const site = await active(); assert.notStrictEqual(site, first);
      await section('Plan'); const plan = await active();
      await back(); assert.strictEqual(await active(), site);
      await back(); assert.strictEqual(await active(), first); assert.ok(Math.abs(await y() - y0) < 3, 'the same place: ' + await y() + ' / ' + y0);
      await back(); assert.ok(await list(), 'then the list'); assert.ok(!await pg.evaluate(() => !!document.querySelector('#topBack').offsetParent), 'no arrow in the list');
      await back(); assert.ok(await home(), 'then Home');
      assert.strictEqual(await back(), 'handled'); assert.strictEqual(await back(), 'exit', 'press again to exit');

      /* going to and fro does not make a long chain */
      await press('Site A'); for (let i = 0; i < 6; i++) { await section('Plan'); await section('Site'); }
      let n = 0; while (!await list()) { await back(); n++; assert.ok(n < 9, 'too many presses'); } assert.ok(n <= 3, n + ' presses');

      /* Settings gives the page back */
      await press('Site A'); await section('Plan'); await pg.click('#topSettings'); await wait(); await back(); assert.strictEqual(await active(), plan);
      await pg.click('#topSettings'); await wait(); await pg.click('#settingsBack'); await wait(); assert.strictEqual(await active(), plan); await back(); assert.strictEqual(await active(), first, 'Settings is not in the way');

      /* the arrow does the same */
      await section('Site'); await pg.click('#topBack'); await wait(); assert.strictEqual(await active(), first);

      /* an open menu closes first, the page stays */
      await pg.evaluate(() => [...document.querySelectorAll('#projDetail .dropwrap > button')].find(e => e.offsetParent).click()); await wait();
      const menus = () => pg.evaluate(() => [...document.querySelectorAll('.dropmenu')].filter(e => e.offsetParent).length);
      assert.strictEqual(await menus(), 1); await back(); assert.strictEqual(await menus(), 0); assert.strictEqual(await active(), first);

      /* Takeoff and Bar Schedule: the line editor first (it asks when something was typed), then the window, and the page behind stays */
      for (const w of ['CPQTO', 'CPBARS']) {
        await pg.evaluate(x => { const p = JSON.parse(localStorage.getItem('cpm.data.v1')).projects[0]; window[x].open(p); }, w); await wait();
        assert.strictEqual(await windows(), 1, w);
        await pg.click(w === 'CPQTO' ? '.qto-add' : '.bar-add'); await wait(); assert.strictEqual(await windows(), 2);
        await back(); assert.strictEqual(await windows(), 1, 'nothing typed: closes at once');
        await pg.click(w === 'CPQTO' ? '.qto-add' : '.bar-add'); await pg.fill(w === 'CPQTO' ? '.qto-edit-dims input' : '.bar-e-len', '5');
        await back(); assert.strictEqual(await windows(), 3, 'asks');
        assert.ok(await pg.evaluate(() => { const r = document.querySelector('.backask .primary').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.backask'); }), 'the question is in front');
        await pg.click('.backask .primary'); assert.strictEqual(await windows(), 2, 'kept');
        await back(); await pg.click('.backask .danger'); await wait(); assert.strictEqual(await windows(), 1, 'discarded');
        await pg.click('.winback'); await wait(); assert.strictEqual(await windows(), 0); assert.strictEqual(await active(), first, 'the page behind did not move');
      }

      /* the Excel import window in front of Takeoff */
      const imp = async () => { await pg.evaluate(() => { const p = JSON.parse(localStorage.getItem('cpm.data.v1')).projects[0]; if (!document.querySelector('.qtoov')) window.CPQTO.open(p); window.CPMIUI.preview(p, { take: [], bars: [] }, 'x.xlsx'); }); await wait(); };
      await imp(); assert.strictEqual(await windows(), 2); await back(); assert.strictEqual(await windows(), 1); assert.ok(await pg.evaluate(() => !!document.querySelector('.qtoov')), 'Takeoff stays');
      await imp(); await pg.click('.cpmi .winback'); await wait(); assert.strictEqual(await windows(), 1); await back(); assert.strictEqual(await windows(), 0); assert.strictEqual(await active(), first);

      /* the project pop-up and a form on it */
      await pg.click('#topTitle'); await press('Edit project'); assert.strictEqual(await windows(), 2);
      await back(); assert.strictEqual(await windows(), 1); await back(); assert.strictEqual(await windows(), 0);
      /* PIN form closes, the PIN screen only hides the app */
      await pg.evaluate(() => document.querySelector('#pinModal').classList.add('open')); await back(); assert.strictEqual(await windows(), 0);
      assert.ok(await pg.evaluate(() => !!document.querySelector('#pinModal')), 'the fixed windows stay in the page');
      await pg.evaluate(() => document.querySelector('#lock').classList.add('open')); assert.strictEqual(await back(), 'bg'); await pg.evaluate(() => document.querySelector('#lock').classList.remove('open'));

      /* Design documents: step, then the steps page, then the list; the link to the steps is no new page */
      await start(proj({ docOnly: true, deal: undefined, design: { boq, takeoff: [], bars: [], docs: {} } }));
      await press('Site A'); const steps = () => pg.evaluate(() => [...document.querySelectorAll('.dzstep')].filter(e => e.offsetParent).length > 0);
      assert.ok(await steps(), 'steps'); const tap = async i => { await pg.evaluate(k => document.querySelectorAll('.dzstep')[k].click(), i); await wait(); };
      await tap(4); assert.ok(!await steps()); await back(); assert.ok(await steps(), 'back to the steps');
      await tap(1); await pg.click('.backlink'); await wait(); assert.ok(await steps()); await back(); assert.ok(await list(), 'the link was already a way back');
      assert.deepStrictEqual(errors, []);
      await pg.close();
    }
    console.log('back button: all ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
