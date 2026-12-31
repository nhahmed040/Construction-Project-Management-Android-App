/* Dragging measurement lines, swiping a pop-up away, "Not used" items. Needs Playwright; without it the screen part is skipped. */
'use strict';
const assert = require('assert'), path = require('path');
const L = require('../web/logic.js');
const item = (id, o) => Object.assign({ id, no: '1.0' + id, desc: 'Excavation ' + id, unit: 'M3', qty: 100, rate: 50, done: 0 }, o);
const line = (id, itemId, note) => ({ id, itemId: String(itemId), itemNo: '1.0' + itemId, desc: 'Excavation ' + itemId, boqUnit: 'M3', unit: 'm³', type: 'Volume', L: 1, W: 1, H: id, N: 1, qty: id, note, date: '2026-12-01' });
const proj = o => Object.assign({ deal: { type: 'fixed', stage: 'contract', n: 2 }, id: 'p1', name: 'Site A', startDate: '2026-10-01', boqLines: 2, currency: 'ETB', boq: [item(1), item(2), item(3, { qty: 0, rate: 0 })], takeoff: [line(11, 1, 'A'), line(12, 1, 'B'), line(13, 1, 'C'), line(14, 2, 'D')] }, o);

/* logic: an unused item is not a fault; the dragged order stays after a sync and an old line without a place keeps its id order */
let ck = L.boqCheck(proj(), { rates: true }); assert.ok(!ck.ok && ck.noQty.length === 1);
ck = L.boqCheck(proj({ boq: [item(1), item(3, { qty: 0, rate: 0, nu: true })] }), { rates: true }); assert.ok(ck.ok && ck.unused.length === 1);
assert.strictEqual(L.sanitizeBoqItem(item(3, { nu: true })).nu, true);
const p0 = L.sanitizeProject(proj()); p0.takeoff[2].seq = 11.5;
const merged = L.projectRecords(p0), back = L.sanitizeProject(proj()); L.applyProjectRecords(back, merged);
assert.deepStrictEqual(back.takeoff.map(r => r.note), ['A', 'C', 'B', 'D']);
assert.deepStrictEqual(L.sanitizeProject(back).takeoff.map(r => r.note), ['A', 'C', 'B', 'D']);

let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('drag and swipe: logic OK, screens SKIPPED (no Playwright)'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, hasTouch: true, isMobile: true }), pg = await ctx.newPage(), errors = [];
    pg.setDefaultTimeout(8000); pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', d => d.accept());
    await pg.route(/^https?:/, r => r.abort());
    await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    await pg.evaluate(s => { localStorage.clear(); localStorage.setItem('cpm.data.v1', JSON.stringify(s)); }, L.sanitizeState({ projects: [proj()] }));
    await pg.reload();
    const cdp = await ctx.newCDPSession(pg);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const swipe = async (x, y, dy, hold) => { await touch('touchStart', x, y); if (hold) await pg.waitForTimeout(600); for (let i = 1; i <= 8; i++) await touch('touchMove', x, y + dy * i / 8); await touch('touchEnd'); await pg.waitForTimeout(350); };
    const notes = () => pg.evaluate(() => JSON.parse(localStorage.getItem('cpm.data.v1')).projects[0].takeoff.slice().map(r => r.note).join(''));
    const rows = () => pg.evaluate(() => [...document.querySelectorAll('.qtotable tr[data-ix] .qto-nt, .qtotable tr[data-why] .qto-nt')].map(e => e.textContent[0]).join(''));
    const at = n => pg.evaluate(k => { const b = [...document.querySelectorAll('.qtotable tr[data-ix], .qtotable tr[data-why]')].find(r => r.querySelector('.qto-nt').textContent[0] === k).getBoundingClientRect(); return { x: 80, y: b.top + b.height / 2, h: b.height }; }, n);

    await pg.locator('.pcard').last().click();
    const active = () => pg.evaluate(() => [document.querySelector('.partseg .active').textContent, document.querySelector('.subseg .active').textContent].join('/'));
    assert.strictEqual(await active(), 'Money/BoQ', 'a project in Working opens on the BoQ');
    await pg.getByRole('button', { name: 'Client', exact: true }).click(); await pg.evaluate(() => window.cbBack()); assert.strictEqual(await active(), 'Money/BoQ', 'Back: the page before'); await pg.evaluate(() => window.cbBack()); await pg.locator('.pcard:visible').last().click();
    assert.strictEqual(await active(), 'Money/BoQ', 'and again after leaving it on another page');
    await pg.getByText('Money', { exact: true }).click(); await pg.getByRole('button', { name: 'BoQ', exact: true }).last().click(); await pg.getByRole('button', { name: /Measure/ }).first().click(); await pg.getByRole('button', { name: /Takeoff/ }).first().click();
    assert.strictEqual(await rows(), 'ABCD');
    await pg.evaluate(() => { document.querySelector('.qtotable tr[data-ix]').scrollIntoView({ block: 'start' }); document.querySelector('.qtomodal').scrollTop -= 120; });
    let c = await at('C'), a = await at('A');
    await swipe(c.x, c.y, a.y - c.y - a.h / 3, true);
    assert.strictEqual(await rows(), 'CABD', 'held, then dragged to the top of its item');
    assert.strictEqual(await notes(), 'CABD', 'saved');
    await pg.getByRole('button', { name: 'Undo' }).click(); assert.strictEqual(await rows(), 'ABCD');
    c = await at('C'); const d = await at('D'); await swipe(c.x, c.y, d.y - c.y + d.h, true); assert.strictEqual(await rows(), 'ABCD', 'not into another item');
    a = await at('A'); await swipe(a.x, a.y, 120, false); assert.strictEqual(await rows(), 'ABCD', 'without holding it is a scroll');
    /* a calculator at each measurement box, in front of the Takeoff windows */
    await pg.locator('[data-edit]').first().click();
    assert.strictEqual(await pg.locator('.qto-edit-modal .calcbtn svg').count(), 4);
    await pg.locator('.qto-edit-modal .calcbtn').first().click();
    for (const k of ['C', '2', '×', '3']) await pg.locator('.calcgrid').getByRole('button', { name: k, exact: true }).click();
    await pg.getByRole('button', { name: /Use/ }).last().click();
    assert.strictEqual(await pg.locator('.qto-edit-modal [data-dim=L]').inputValue(), '6');
    assert.ok(/^66\b/.test((await pg.locator('.qto-edit-modal .qtocalc strong').textContent()).trim()), 'the quantity follows');
    await pg.locator('.qto-edit-cancel').click();
    /* add below */
    await pg.locator('[data-edit]').first().click(); await pg.getByRole('button', { name: 'Add below' }).click();
    await pg.locator('.qto-edit-modal [data-dim=L]').fill('1'); await pg.locator('.qto-edit-modal [data-dim=W]').fill('1'); await pg.locator('.qto-edit-modal [data-dim=H]').fill('1');
    await pg.locator('.qto-edit-note').fill('X'); await pg.locator('.qto-edit-save').click();
    assert.strictEqual(await rows(), 'AXBCD');
    await pg.locator('.qto-close').click();

    /* a draft certificate's lines move and say so; a submitted one's stay, with a warning */
    for (const status of ['draft', 'submitted']) {
      await pg.evaluate(s => { localStorage.clear(); localStorage.setItem('cpm.data.v1', JSON.stringify(s)); }, L.sanitizeState({ projects: [proj({ certs: [{ id: 9, no: '1', date: '2026-12-01', gross: 10, status }], takeoff: [11, 12].map((i, n) => Object.assign(line(i, 1, 'AB'[n]), { cert: 9 })) })] }));
      await pg.reload(); await pg.locator('.pcard').last().click();
      await pg.getByText('Money', { exact: true }).click(); await pg.getByRole('button', { name: 'BoQ', exact: true }).last().click(); await pg.getByRole('button', { name: /Measure/ }).first().click(); await pg.getByRole('button', { name: /Takeoff/ }).first().click();
      await pg.locator('.qto-pay').selectOption('all');
      await pg.evaluate(() => { document.querySelector('.qtomodal').scrollTop = 0; document.querySelector('.qtotable tbody tr:nth-child(2)').scrollIntoView({ block: 'center' }); });
      const two = await at('B'), one = await at('A'); await swipe(two.x, two.y, one.y - two.y - one.h / 3, true);
      const said = await pg.locator('.dragtoast').textContent();
      if (status === 'draft') { assert.strictEqual(await rows(), 'BA'); assert.ok(/still a draft/.test(said), said); }
      else { assert.strictEqual(await rows(), 'AB'); assert.ok(/submitted\. Its lines cannot be moved/.test(said), said); }
      await pg.locator('.qto-close').click();
    }
    await pg.evaluate(s => { localStorage.clear(); localStorage.setItem('cpm.data.v1', JSON.stringify(s)); }, L.sanitizeState({ projects: [proj()] }));
    await pg.reload(); await pg.locator('.pcard').last().click();
    /* swipe down: the project pop-up */
    const pop = () => pg.locator('.projpop').count();
    await pg.locator('#topTitle').click(); assert.strictEqual(await pop(), 1);
    let h = await pg.locator('.projpop h2').first().boundingBox();
    await touch('touchStart', h.x + 20, h.y + 5); await touch('touchMove', h.x + 20, h.y + 45);
    assert.ok((await pg.locator('.projpop h2').first().boundingBox()).y - h.y > 25, 'the pop-up follows the finger'); await touch('touchEnd'); await pg.waitForTimeout(350);
    assert.strictEqual(await pop(), 1, 'a short pull goes back');
    await swipe(h.x + 20, h.y + 5, 300, false); assert.strictEqual(await pop(), 0, 'closed');
    /* a form with something typed asks first; Back over the pop-up closes the form, not the pop-up behind */
    await pg.locator('#topTitle').click(); await pg.getByRole('button', { name: 'Edit project details' }).click();
    await pg.evaluate(() => window.cbBack()); assert.strictEqual(await pop(), 1); assert.strictEqual(await pg.locator('#formModal.open').count(), 0);
    await pg.getByRole('button', { name: 'Edit project details' }).click(); await pg.locator('#formBody input').first().fill('Site B');
    h = await pg.locator('#formTitle').boundingBox(); await swipe(h.x + 20, h.y + 5, 300, false);
    assert.strictEqual(await pg.locator('.backask').count(), 1, 'asks before losing what was typed'); assert.strictEqual(await pg.locator('#formModal.open').count(), 1);
    /* "Not used" on the BoQ check page */
    await pg.evaluate(s => { localStorage.clear(); localStorage.setItem('cpm.data.v1', JSON.stringify(s)); }, L.sanitizeState({ projects: [proj({ deal: { type: 'fixed', stage: 'boq', n: 0 }, takeoff: [] })] }));
    await pg.reload(); await pg.locator('.pcard').last().click();
    await pg.locator('.stline summary').first().click(); await pg.locator('.nextcard button').first().click();
    assert.ok(/1 to correct/.test(await pg.locator('.fixhd').textContent()));
    await pg.locator('.nuline input').check();
    assert.ok(!/to correct/.test(await pg.locator('.fixhd').textContent())); assert.ok(await pg.locator('.fixin input[type=number]').first().isDisabled());
    assert.strictEqual(await pg.evaluate(() => JSON.parse(localStorage.getItem('cpm.data.v1')).projects[0].boq[2].nu), true);
    await pg.locator('#formCancel').click(); await pg.locator('.stline summary').first().click(); await pg.locator('.nextcard button').first().click();
    await pg.locator('.nuline input').uncheck(); assert.ok(/1 to correct/.test(await pg.locator('.fixhd').textContent()), 'the tick can be taken off again');
    await pg.locator('#formCancel').click();
    assert.deepStrictEqual(errors, []);
    console.log('drag and swipe: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e.message || e); process.exit(1); });
