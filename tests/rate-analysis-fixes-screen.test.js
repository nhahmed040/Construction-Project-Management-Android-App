/* The rate analysis fixes on the real screens. Needs Playwright (npm i -D playwright); without it the test is skipped and says so. */
'use strict';
const assert = require('assert'), path = require('path');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
global.window = global;
const L = require('../web/logic.js'), XL = require('../web/xlsx.js');
const file = info => ({ name: 'prices.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(XL.build({ sheets: [
  { name: 'Info', cols: [15, 15], rows: info ? [['Quarter', 'Q2 2019'], ['Price date', '2026-12-11']] : [['x', 'y']] },
  { name: 'Materials', cols: [15, 15, 15, 15, 15], rows: [['Description', 'Price unit', 'List price', 'Analysis unit', 'Conversion'], ['Cement OPC', 'QTL', 2000, 'KG', 100], ['Sand', 'M3', '', 'M3', 1]] },
  { name: 'Labour', cols: [15, 15], rows: [['Trade', 'Daily wage'], ['Mason', 1000]] }] })) });
const priceLib = L.sanitizePriceLib({ materials: [{ id: 11, desc: 'Cement OPC', pUnit: 'QTL', aUnit: 'KG', conv: 100, price: 1500 }, { id: 12, desc: 'Sand', pUnit: 'M3', price: 800 }], labour: [{ id: 13, trade: 'Mason', wage: 900 }] });
const state = L.sanitizeState({ settings: { lang: 'en', priceLib }, projects: [{ id: 'p1', name: 'Site A', boqLines: 2, boq: [{ id: 101, no: '1', desc: 'Concrete', unit: 'M3', qty: 10, rate: 1 }],
  analyses: [{ itemId: 101, output: 8, mats: [{ desc: 'Cement OPC', unit: 'KG', qty: 350, price: 15, ref: 11 }, { desc: 'Sand', unit: 'KG', qty: 0.5, price: 800, ref: 12 }], labs: [{ trade: 'Mason', no: 2, uf: 1, wage: 900, ref: 13 }] }] }] });

(async () => {
  const b = await chromium.launch();
  try {
    const run = async (info, how) => {
      const ctx = await b.newContext({ viewport: { width: 400, height: 850 } }), pg = await ctx.newPage(), errors = [], asked = [];
      pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', d => { asked.push(d.message()); d.accept(); });
      await pg.route(/^https?:/, r => r.abort());
      await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      await pg.evaluate(s => localStorage.setItem('cpm.data.v1', JSON.stringify(s)), state); await pg.reload();
      const press = text => pg.evaluate(x => {
        const root = [...document.querySelectorAll('.overlay.open')].pop() || document;
        const e = [...root.querySelectorAll('button,[role=button]'), ...document.querySelectorAll('button,[role=button]')].find(q => q.textContent.includes(x));
        if (!e) throw new Error('no button: ' + x); e.click();
      }, text);
      await press('Libraries'); await press('Setup');
      const fc = pg.waitForEvent('filechooser'); await press('Import price list'); await (await fc).setFiles(file(info));
      await pg.waitForFunction(x => [...document.querySelectorAll('button')].some(e => e.textContent.includes(x)), how);
      await press(how);
      /* bug 1: what is in the phone's storage, with nothing else saved afterwards */
      await pg.waitForFunction(() => JSON.parse(localStorage['cpm.data.v1']).projects[0].analyses[0].mats[0].price === 20);
      const s = await pg.evaluate(() => JSON.parse(localStorage['cpm.data.v1'])), a = s.projects[0].analyses[0];
      assert(asked.some(x => /price change reaches/.test(x))); assert.strictEqual(a.labs[0].wage, 1000);
      assert.strictEqual(s.settings.priceLib.materials[0].id, 11);
      if (/Update/.test(how)) assert.strictEqual(s.settings.priceLib.materials[1].price, 800, 'blank kept the price');
      if (/Update/.test(how) && info) {   // bug 4: the warning on the analysis
        await pg.reload(); await press('Contract Projects'); await press('Site A'); await press('Rates');
        await pg.waitForFunction(() => [...document.querySelectorAll('.boqrow')].some(e => /Concrete/.test(e.textContent))); 
        await pg.evaluate(() => [...document.querySelectorAll('.boqrow')].find(e => /Concrete/.test(e.textContent)).click());
        await pg.waitForFunction(() => /this line is in KG, but the price in your list is per M/.test(document.body.innerText));
        if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT, fullPage: true });
      }
      assert.deepStrictEqual(errors, []); await ctx.close();
    };
    await Promise.all([run(true, 'Update and add'), run(true, 'Replace the whole library'), run(false, 'Replace the whole library')]);
    console.log('rate analysis screens ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
