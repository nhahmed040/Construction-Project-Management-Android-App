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
      assert.ok(await top(() => /BoQ/.test(document.querySelector('.subseg .active').textContent)), 'a project opens in its part');
      /* its information is a pop-up, from its name or from the i on the card; forms open in front of it, and Back closes it */
      const pop = () => top(() => { const e = document.querySelector('.projpop'); return e ? e.textContent : ''; });
      await pg.click('#topTitle'); assert.ok(/Offer total/.test(await pop()) && /Edit project/.test(await pop()) && /Site photos/.test(await pop()));
      await press('Edit project'); assert.ok(await top(() => { const b = document.querySelector('#formBody input').getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!e && !!e.closest('#formModal'); }), 'the form is in front');
      await pg.fill('#formBody input', 'Site A2'); await pg.click('#formSubmit'); assert.ok(/Site A2/.test(await pop()), 'drawn again');
      await top(() => window.cbBack()); assert.strictEqual(await pop(), ''); await top(() => window.cbBack()); assert.ok(await top(() => !!document.querySelector('.pcard').offsetParent), 'Back goes to the list');
      await pg.click('.cardinfo'); assert.ok(/Site A2/.test(await pop())); await press('BoQ', false); assert.strictEqual(await pop(), '', 'opening a page closes it');
      await start(proj()); await pg.click('#topTitle');
      assert.deepStrictEqual(await top(() => [...document.querySelectorAll('.ptrow.now b')].map(e => e.textContent)), ['Bidding']); await press('✕', true);
      await press('Working', true);
      assert.ok(await top(() => /Working opens with the contract/.test(document.querySelector('#projDetail').textContent) && !document.querySelector('.progRow')), 'closed until the contract');
      await press('Go to Bidding', true); assert.deepStrictEqual(await top(() => [...document.querySelectorAll('.partseg button')].map(e => e.textContent)), ['Price', '🔒 Plan', '🔒 Offer']);
      assert.deepStrictEqual(await top(() => [...document.querySelectorAll('.subseg button')].map(e => e.textContent)), ['BoQ', 'Rates', 'Bid costs']);

      /* a missing unit, rate or number is corrected on the lock page itself */
      await start(proj({ boq: [item(1, { unit: '' }), item(2, { no: '1.01', rate: 0 })] })); await press('Bidding', true); await press('BoQ is correct');
      const fx = (f, v) => pg.fill('.fixbox input[data-fix=' + f + ']', v);
      assert.ok(/2 to correct/.test(await pg.textContent('.fixhd'))); await fx('unit', 'm3'); await fx('no', '1.02'); await fx('rate', '40');
      assert.ok(/✓/.test(await pg.textContent('.fixhd'))); assert.ok(/9,000\.00/.test(await pg.textContent('#formBody .note')), 'the total follows');
      await pg.click('#formSubmit'); await pg.waitForFunction(() => !document.querySelector('#formModal').classList.contains('open'));
      const fp = await saved(); assert.deepStrictEqual([fp.deal.stage, fp.boq[0].unit, fp.boq[1].no, fp.boq[1].rate], ['bid', 'M³', '1.02', 40]);
      await start(proj()); await press('Bidding', true);

      /* lock 1 */
      await press('BoQ is correct'); await pg.selectOption('#formBody select', 'bid'); await pg.click('#formSubmit');
      await pg.waitForFunction(() => !document.querySelector('#formModal').classList.contains('open'));
      let p = await saved(); assert.deepStrictEqual([p.deal.stage, p.deal.type], ['bid', 'bid']);
      /* least bidder: a tap on an item asks for the rate and nothing else */
      await tapItem(1);
      assert.strictEqual(await top(() => document.querySelectorAll('#formBody input').length), 1);
      await pg.fill('#formBody input', '60'); await pg.click('#formSubmit');
      assert.strictEqual((await saved()).boq[0].rate, 60);
      assert.strictEqual(await top(() => document.querySelectorAll('.subplus').length), 0, 'the BoQ is locked, so nothing is added');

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
      await press('Working', true); await press('Money', true); await press('Progress', true);
      await pg.fill('.progRow input[type=number]', '40');
      await press('BoQ', true); await press('Progress', true);
      assert.strictEqual(await top(() => document.querySelector('.progRow input[type=number]').value), '40');
      await press('Save progress');
      assert.strictEqual((await saved()).boq[0].done, 40);

      /* new work goes to a supplementary contract and does not change the main BoQ */
      await press('Working', true); await press('Money', true); await press('BoQ', true); await top(() => document.querySelector('.subplus').click());
      await press('Supplementary No. 1'); await pg.click('#formSubmit');            // the agreement can wait
      await pg.waitForFunction(() => /Import items from Excel/.test((document.querySelector('.overlay.open.sheetov') || {}).textContent || '')); await press('Add one item');
      await pg.waitForFunction(() => document.querySelector('#formModal').classList.contains('open'));
      await pg.evaluate(() => { const v = ['S1', 'Fence', 'M', '10', '200']; [...document.querySelectorAll('#formBody input')].filter(e => e.offsetParent).forEach((e, i) => { e.value = v[i]; e.dispatchEvent(new Event('input')); }); });
      await pg.click('#formSubmit');
      p = await saved();
      assert.deepStrictEqual([p.boq.length, p.boq[2].desc, p.blocks[0].name, p.blocks[0].supp, p.boq[2].blk === p.blocks[0].id], [3, 'Fence', 'Supplementary No. 1', true, true]);

      /* items from a file go into it as well */
      const [sf] = await Promise.all([pg.waitForEvent('filechooser'), (async () => { await top(() => document.querySelector('.subplus').click()); await press('Add to Supplementary No. 1'); await press('Import items from Excel'); })()]);
      await sf.setFiles({ name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from('No,Description,Unit,Qty,Rate\nS2,Gate,PCS,1,5000\n') });
      await pg.waitForFunction(k => JSON.parse(localStorage.getItem(k)).projects[0].boq.length === 4, KEY); p = await saved();
      assert.deepStrictEqual([p.boq[3].desc, p.boq[3].blk === p.blocks[0].id, p.boq[3].done, p.contractSum], ['Gate', true, 0, 10000]);
      /* its rates can be made from the library while those of the main contract stay locked */
      await top(() => document.querySelector('.subplus').click()); await press('Add to Supplementary No. 1'); await press('Rates from the rate analysis');
      assert.ok(await top(() => { const x = document.querySelector('main').textContent; return /Fence/.test(x) && /Gate/.test(x) && !/Excavation 1/.test(x); }), 'only its own items');
      await press('Main contract', true); assert.ok(await top(() => /Excavation 1/.test(document.querySelector('main').textContent)));
      /* draft: not in the total; signed with number, date, days and advance: value, end date and advance follow */
      await press('Client', true); assert.ok(/A draft is not in the contract total yet/.test(await pg.textContent('main')));
      await pg.click('.supprow'); await press('Lock as signed'); await pg.click('#formSubmit'); assert.ok(/number and date/.test(await pg.textContent('#formErr')));
      const spf = async v => { for (const [lab, x] of v) await pg.evaluate(([l, y]) => { const g = [...document.querySelectorAll('#formBody label')].find(e => e.textContent.trim().startsWith(l)), i = g.querySelector('input') || document.getElementById(g.htmlFor) || g.parentNode.querySelector('input'); i.value = y; i.dispatchEvent(new Event('input', { bubbles: true })); }, [lab, x]); };
      await spf([['Agreement number', 'SA/01'], ['Agreement date', '2026-12-10'], ['Extra days', '30'], ['Advance payment (%)', '10']]); await pg.click('#formSubmit');
      await pg.waitForFunction(k => JSON.parse(localStorage.getItem(k)).projects[0].blocks[0].lk === 1, KEY); p = await saved();
      assert.deepStrictEqual([p.blocks[0].sp, L.supplementaryValue(p), L.round2(p.advance - L.contractWithVat(p) * p.advancePct / 100), p.contractSum], [{ no: 'SA/01', date: '2026-12-10', days: 30, adv: 10 }, 7000, L.round2(7000 * (1 + p.vat / 100) * 0.1), 10000]);
      await press('BoQ', true);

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

      /* the old extra items of a certificate move into a signed supplementary contract, and no certificate changes */
      await start(proj({ contractSum: 10000, boq: [item(1, { done: 50 }), item(2)], certs: [{ id: 9, no: '1', date: '2026-11-01', gross: 2500 + 900, status: 'approved', snap: { 1: 50 }, variations: [{ id: 1, desc: 'Fence', unit: 'M', qty: 9, rate: 100 }] }] }));
      const c0 = JSON.stringify((await saved()).certs.map(c => [c.gross, c.advanceRecovery]));
      await press('Move extra items'); assert.ok(/Fence/.test(await sheet())); await press('Move them');
      await pg.waitForFunction(() => document.querySelector('#formModal').classList.contains('open')); await pg.click('#formSubmit'); p = await saved();
      assert.deepStrictEqual([JSON.stringify(p.certs.map(c => [c.gross, c.advanceRecovery])), p.certs[0].variations.length, p.blocks[0].lk, p.boq[2].desc, p.boq[2].done, L.supplementaryValue(p)], [c0, 0, 1, 'Fence', 9, 900]);

      /* another person of the project cannot unlock, and cannot get in by adding */
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 }, sync: share('engineer') }));
      await press('Working', true); await press('Money', true); await press('BoQ', true); await tapItem(1);
      assert.ok(!/Unlock/.test(await sheet()) && /Only the project owner/.test(await sheet())); await press('Close', true);

      /* a project from before with progress asks once; the project list has filters by stage */
      await start(proj({ boq: [item(1, { done: 5 }), item(2)] }), proj({ id: 'p2', name: 'Site B', certs: [{ id: 7, no: '1', date: '2026-11-01', gross: 100 }] }));
      await press('Yes, the contract is signed'); await pg.click('#formSubmit');
      assert.strictEqual((await saved()).deal.stage, 'contract');

      /* addendum from a file: nothing changes before it is accepted; then lost, copied, and hidden prices for the team */
      await start(proj({ deal: { type: 'bid', stage: 'bid', n: 1 } }));
      await press('Bidding', true); await tapItem(1); await press('Cancel', true);
      await press('More ▾'); 
      const [fc] = await Promise.all([pg.waitForEvent('filechooser'), press('Addendum')]);
      await fc.setFiles({ name: 'new.csv', mimeType: 'text/csv', buffer: Buffer.from('No,Description,Unit,Qty,Rate\n1.01,Excavation 1,M3,150,\n1.02,Excavation 2,M3,100,\n1.03,Stone masonry,M3,30,\n') });
      await pg.waitForSelector('.cmpmodal');
      assert.ok(/1 new · 0 removed · 1 changed · 1 the same/.test(await sheet()), await sheet());
      assert.strictEqual((await saved()).boq[0].qty, 100);
      await press('Accept the new BoQ');
      p = await saved(); assert.deepStrictEqual(p.boq.filter(i => i.qty).map(i => [i.qty, i.rate]), [[150, 50], [100, 50], [30, 0]]);
      await press('Projects', true); assert.ok(await top(() => document.querySelector('.pcard').offsetParent), 'Projects is the list');
      await start(proj({ deal: { type: 'fixed', stage: 'bid', n: 2, sub: { date: '2026-12-01', sum: 10000, rates: {} } }, bills: [{ id: 4, date: '2026-12-01', supplier: 'Bank', code: 'bid', amount: 700 }] }));
      await press('Lost', true); await pg.click('#formSubmit');
      assert.strictEqual((await saved()).deal.stage, 'lost');
      await press('Bidding', true); await press('Bid costs', true); await press('Edit'); assert.strictEqual(await top(() => document.querySelector('#formModal').classList.contains('open')), false, 'a lost bid is read only');
      await pg.click('#topTitle'); await press('Copy to new bid'); await pg.fill('#formBody input', 'Site C'); await pg.click('#formSubmit');
      const all = (await pg.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY)).projects; assert.deepStrictEqual(all.map(x => x.name), ['Site A', 'Site C']);

      await start(proj({ contractSum: 987654, deal: { type: 'bid', stage: 'bid', n: 1 }, sync: share('engineer') }));
      for (const x of ['Projects', 'Bidding', 'Plan', 'Offer', 'Price']) { await press(x, true); assert.ok(!/987,654|10,000\.00|50\.00/.test(await top(() => document.querySelector('#projDetail').textContent)), 'no price in ' + x); }
      await pg.click('#topTitle'); assert.ok(!/987,654|10,000\.00|50\.00/.test(await pop()), 'no price in the pop-up'); await top(() => window.cbBack());
      /* a viewer reads the pop-up but changes nothing in it */
      await start(proj({ sync: share('viewer') })); await pg.click('#topTitle'); assert.ok(/Site A/.test(await pop()));
      await top(() => { const b = [...document.querySelectorAll('.projpop button')].find(e => /Edit project/.test(e.textContent)); if (b) b.click(); });
      assert.strictEqual(await top(() => document.querySelector('#formModal').classList.contains('open')), false, 'a viewer cannot edit from the pop-up');
      await press('✕', true); assert.strictEqual(await pop(), '');
      await start(proj({ contractSum: 987654, deal: { type: 'bid', stage: 'bid', n: 1 }, sync: share('engineer') }));
      await press('Bidding', true); assert.ok(!(await top(() => [...document.querySelectorAll('.subseg button')].map(e => e.textContent))).some(x => /Rates|Client|Budget|Submit|Result/.test(x)));

      /* two parts: after the contract Bidding is there to read, Working is where things change; both show the same schedule */
      const segs = q => pg.evaluate(k => [...document.querySelectorAll(k)].map(e => e.textContent), q);
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 }, sched: { tasks: { 1: { dur: 3 } } }, bills: [{ id: 4, date: '2026-12-01', supplier: 'Bank', code: 'bid', amount: 700 }, { id: 5, date: '2026-12-02', supplier: 'Derba', code: 'materials', amount: 900 }] }));
      await press('Working', true); assert.deepStrictEqual(await segs('.partseg button'), ['Money', 'Site', 'Plan']);
      await press('Money', true); assert.deepStrictEqual(await segs('.subseg button'), ['BoQ', 'Progress', 'Client', 'Bills', 'Budget']);
      await press('Bills', true); assert.ok(await top(() => /Derba/.test(document.querySelector('main').textContent) && /Bank/.test(document.querySelector('main').textContent)));
      await press('Bidding', true); await press('Bid costs', true); assert.ok(await top(() => { const x = document.querySelector('#projDetail').textContent; return /Bank/.test(x) && !/Derba/.test(x) && /to read here/.test(x) && !document.querySelector('.subplus'); }));
      await press('Edit'); assert.strictEqual(await top(() => document.querySelector('#formModal').classList.contains('open')), false, 'read only');
      await press('Open in Working', true); await press('Edit'); assert.strictEqual(await top(() => document.querySelector('#formModal').classList.contains('open')), true); await press('Cancel', true);
      await press('Bidding', true); await press('Offer', true); for (const x of ['Documents', 'Submit', 'Result', 'Method']) await press(x, true);
      await press('Plan', true); for (const x of ['Gantt', 'Manpower', 'Equipment', 'Cash flow', 'Schedule']) await press(x, true);
      await press('Price', true); await press('Rates', true);
      /* a project from before the stages, with work in it, is not closed */
      await start(proj({ bills: [{ id: 5, date: '2026-12-02', supplier: 'Derba', code: 'materials', amount: 900 }] })); await press('Working', true); assert.strictEqual((await segs('.partseg button')).length, 3);
      /* a contract with a design document shows the rates of the design */
      const dg = L.newDesign([item(7, { desc: 'Design item seven' })], []); await start(proj({ design: dg })); await press('Bidding', true); await press('Rates', true);
      assert.ok(await top(() => /in the design document/.test(document.querySelector('main').textContent) && /Design item seven/.test(document.querySelector('main').textContent)));

      /* two BoQ pages: the document in Bidding, the payment table in Working */
      const txt = () => top(() => document.querySelector('#projDetail').textContent);
      /* measuring (takeoff, bars) belongs to Working: the bid uses the client's quantities */
      const measures = () => top(() => /Measure|Takeoff|QTO|Bars/.test(document.querySelector('#projDetail').textContent));
      await start(proj()); await press('Bidding', true); assert.strictEqual(await measures(), false, 'no measuring in Bidding');
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 } })); await press('Working', true); await press('Money', true); await press('BoQ', true); assert.strictEqual(await measures(), true, 'measuring in Working');
      await start(proj()); await press('Bidding', true); assert.ok(!/Create certificate|To date|Physical progress/.test(await txt()), 'nothing about payment'); assert.strictEqual(await top(() => document.querySelectorAll('.boqdone input, .boqgrid input').length), 0);
      assert.ok(/Add/.test(await txt()));
      await press('🔒 Plan', true); assert.ok(/Opens when the BoQ is locked/.test(await txt())); await press('Go to the BoQ', true);
      await press('🔒 Offer', true); assert.ok(/Opens when the BoQ is locked/.test(await txt()));
      await start(proj({ sched: { tasks: { 1: { dur: 3 } } } })); await press('Bidding', true); await press('🔒 Plan', true); assert.ok(/only to read/.test(await txt()) && !/Opens when/.test(await txt()), 'a plan made before stays to read');
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 }, boq: [item(1, { done: 30 }), item(2)], certs: [{ id: 9, no: '1', date: '2026-11-01', gross: 1000, status: 'approved', snap: { 1: 20 } }] }));
      await press('Working', true); await press('Money', true); await press('BoQ', true);
      assert.ok(width < 900 ? /Previous 20.*This period 10.*To date 30/.test(await txt()) : /M³100201030/.test(await txt()), 'previous, this period, to date');
      assert.strictEqual(await top(() => document.querySelectorAll('.boqdone input, .boqgrid input').length), 0, 'the quantity is entered in Progress'); assert.ok(/Create certificate/.test(await txt()));
      /* locked: no Add; with the client: no unlock; a changed quantity asks for the duration */
      const dl = { type: 'fixed', stage: 'bid', n: 2, sub: { date: '2026-12-01', sum: 10000, rates: {} } };
      await start(proj({ deal: dl })); await press('Bidding', true); assert.ok(!(await top(() => [...document.querySelectorAll('#projDetail button')].some(b => /Add/.test(b.textContent)))), 'no Add after the lock'); assert.strictEqual(await top(() => document.querySelectorAll('.subplus').length), 0);
      await tapItem(1); assert.ok(/offer is with the client/.test(await sheet()) && !/Unlock to correct/.test(await sheet())); await press('Close', true);
      const q9 = L.sanitizeProject(proj({ deal: { type: 'fixed', stage: 'bid', n: 2 }, sched: { tasks: { 1: { dur: 4 } } } }), 1);
      L.dealStep(q9, 'unlock', { by: 'a', why: 'b' }, 5); q9.boq[0].qty = 150; L.dealStep(q9, 'relock', { by: 'a' }, 6);
      await start(q9); await press('Bidding', true); await press('Plan', true); assert.ok(/1 quantities changed/.test(await txt()) && /100 → 150/.test(await txt()));
      await press('Use 6', true); p = await saved(); assert.deepStrictEqual([p.sched.tasks[1].dur, p.deal.chk], [6, undefined]); assert.ok(!/quantities changed/.test(await txt()));

      /* a task that is not in the BoQ */
      await start(proj({ deal: { type: 'fixed', stage: 'contract', n: 2 }, sched: { tasks: { 1: { dur: 3 } } } }));
      await press('Working', true); await press('Plan', true); await top(() => document.querySelector('.subplus').click());
      await pg.fill('#formBody input[type=number]', '6'); await pg.click('#formSubmit');
      p = await saved(); assert.deepStrictEqual([p.sched.extra[0].desc, p.sched.extra[0].at, p.boq.length], ['Mobilization', 'start', 2]);
      assert.ok(/Mobilization/.test(await top(() => document.querySelector('.schedlist').textContent)));
      assert.deepStrictEqual(errors, []);
      await pg.close();
    }
    console.log('contract on the screens: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
