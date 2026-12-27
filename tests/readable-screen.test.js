/* Names, amounts and quantities stay whole, every button can be reached, and "Update progress" opens the progress window.
   Needs Playwright; without it the test is skipped and says so. */
'use strict';
const assert = require('assert'), path = require('path');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
const L = require('../web/logic.js');
const KEY = 'cpm.data.v1', NAME = 'G+2 WMO Mixed Use Building';
const item = (id, no, qty, done) => ({ id, no, desc: 'Pit excavation in ordinary soil to depth of 2500mm from reduced level', unit: 'M3', qty, rate: 897.6, done });
const project = role => ({ id: 1, name: NAME, startDate: '2026-10-01', contractSum: 38500000, currency: 'ETB',
  boq: [{ id: 9, kind: 'line', desc: '1. EXCAVATION' }, item(1, '1.01', 278.8425, 278.8425), item(2, '1.02', 207.99175, 0)],
  bills: [{ id: 3, supplier: 'Derba Cement', date: '2026-10-02', due: '2026-10-10', amount: 485000, code: 'mat', payments: [] }],
  certs: [{ id: 4, no: '1', date: '2026-11-01', gross: 11300000, sentDate: '2026-12-20' }],
  sched: { start: '2026-10-01', tasks: { 1: { dur: 5, mp: {}, eq: {} }, 2: { dur: 5, mp: {}, eq: {} } } },
  sync: role ? { id: 'sp1234567890', role } : undefined });

(async () => {
  const b = await chromium.launch();
  try {
    const errors = [];
    const open = async (width, height, role, bare) => {
      const pg = await b.newPage({ viewport: { width, height } });
      pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message));
      await pg.route(/^https?:/, r => r.abort());
      await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      const p = project(role); if (bare) { p.boq = []; p.certs = []; p.bills = []; }
      await pg.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, L.sanitizeState({ projects: [p] })]);
      await pg.reload();
      await press(pg, NAME);
      return pg;
    };
    const press = (pg, text) => pg.evaluate(x => {
      const root = [...document.querySelectorAll('.overlay.open')].pop() || document;
      const e = [...root.querySelectorAll('button,.card,.pcard,[role=button]')].find(q => q.offsetParent && q.textContent.trim().includes(x));
      if (!e) throw new Error('no button: ' + x);
      e.click();
    }, text);
    const cut = (pg, q) => pg.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent || e.value), q);
    const lines = (pg, q) => pg.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).fontSize))), q);

    /* phone */
    let pg = await open(390, 780);
    assert.deepStrictEqual(await pg.evaluate(() => { const e = document.querySelector('#topTitle .tt'); return [e.textContent, e.scrollHeight <= e.clientHeight + 1]; }), [NAME + ' ▾', true], 'whole project name');
    assert.deepStrictEqual(await cut(pg, '.kfv, .kvrow b'), [], 'whole amounts');
    assert.ok((await lines(pg, '.kfv.amt1')).every(n => n <= 2), 'an amount is on one line');
    assert.ok(/Overdue \d+ days/.test(await pg.evaluate(() => document.querySelector('.remrow .bdg.bad').parentElement.textContent + document.body.textContent)), 'the state is written in words');
    await press(pg, 'Working'); await press(pg, 'Money'); await pg.evaluate(() => [...document.querySelectorAll('.subseg button')].find(b => b.textContent === 'BoQ').click());
    assert.deepStrictEqual(await pg.evaluate(() => [...document.querySelectorAll('.subseg button')].filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth - 50; }).length), 0, 'every section button is visible');
    assert.deepStrictEqual(await cut(pg, '.boqdone input'), [], 'whole quantities');
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page does not scroll sideways');
    await press(pg, 'Working'); await press(pg, 'Plan'); await press(pg, 'Update progress');
    assert.strictEqual(await pg.evaluate(() => document.querySelectorAll('.progmodal .progRow').length), 2, 'progress opens from the schedule');

    await pg.evaluate(() => document.querySelector('.overlay.open').remove());
    await pg.click('#topBell');
    assert.ok(await pg.evaluate(() => [...document.querySelectorAll('.remmodal .remrow')].every(e => e.scrollHeight <= e.clientHeight + 1)), 'reminder rows do not overlap');
    await pg.close();

    /* a shared supervisor may enter progress from the schedule; a viewer still may not */
    pg = await open(390, 780, 'supervisor');
    await press(pg, 'Working'); await press(pg, 'Plan'); await press(pg, 'Update progress');
    assert.strictEqual(await pg.evaluate(() => document.querySelectorAll('.progmodal').length), 1, 'supervisor');
    await pg.close();
    pg = await open(390, 780, 'view');
    await press(pg, 'Working'); await press(pg, 'Plan'); await press(pg, 'Update progress');
    assert.strictEqual(await pg.evaluate(() => document.querySelectorAll('.progmodal').length), 0, 'viewer');
    await pg.close();

    /* a project with no BoQ offers the import */
    pg = await open(390, 780, '', true);
    await press(pg, 'Bidding');
    assert.ok(await pg.evaluate(() => [...document.querySelectorAll('main button.primary')].filter(e => e.offsetParent).some(e => /Import BoQ/.test(e.textContent))), 'import is the main button');
    await pg.close();

    /* computer */
    pg = await open(1366, 860);
    assert.ok(await pg.evaluate(() => document.querySelector('.tabs button').getBoundingClientRect().top >= document.querySelector('.top').getBoundingClientRect().bottom), 'the first menu button is not under the top bar');
    await press(pg, 'Working'); await press(pg, 'Money'); await pg.evaluate(() => [...document.querySelectorAll('.subseg button')].find(b => b.textContent === 'BoQ').click());
    assert.ok(await pg.evaluate(() => { const w = document.querySelector('.md .tblwrap'); return w.scrollWidth <= w.clientWidth + 1; }), 'all BoQ columns fit');
    assert.deepStrictEqual(await pg.evaluate(() => [...document.querySelectorAll('.boqgrid tr')].map(r => [...r.cells].reduce((n, c) => n + c.colSpan, 0)).filter(n => n !== 11)), [], 'every row has eleven columns, so totals stand under Amount');
    assert.deepStrictEqual(await cut(pg, '.boqgrid input.cell'), [], 'whole quantities in the table');
    await pg.close();
    assert.deepStrictEqual(errors, []);
    console.log('readable screens: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
