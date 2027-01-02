/* Libraries: reading price lists with gaps and other headings, limits, cleaning up, VAT, doubles, warnings and the simpler screen */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), P = require('../web/price-match.js');
const read = (rows, name) => L.priceLibFromSheets([{ name: name || 'a', rows }]);
/* empty rows do not end a list; group titles and what stands below the table are not lines */
let g = read([['Description', 'Price unit', 'List price'], ['CEMENT', '', ''], ['Cement', 'qtl', 1200], ['', '', ''], [], ['Sand', 'm3', 900], ['', '', ''], ['Gravel', 'm3', ''], ['Checked by', '', ''], ['Total', '', 2100], ['Description', 'Price unit', 'List price'], ['Water', 'm3', 50]]);
assert.deepStrictEqual(g.materials.map(m => [m.desc, m.price]), [['Cement', 1200], ['Sand', 900], ['Gravel', null], ['Water', 50]]);
g = read([['Trade', 'Daily wage'], ['Mason', 500], ['', ''], ['Carpenter', 600], ['Prepared by', 'Abebe'], ['', ''], ['Equipment', 'Daily rental'], ['Mixer', 900], [''], ['Crane', 9000], [''], ['Overhead and profit', 0.25]]);
assert.deepStrictEqual([g.labour.map(x => x.trade), g.equipment.map(x => x.name), g.profit], [['Mason', 'Carpenter'], ['Mixer', 'Crane'], 0.25]);
/* other usual headings */
[['Material', 'Unit', 'Unit price (Birr)'], ['Description', 'Unit', 'Price'], ['Item description', 'Unit', 'Market price'], ['Material', 'Price unit', 'List price'], ['Description', 'Unit', 'List price']].forEach(h => {
  const m = read([['Price list 2027'], h, ['Cement', 'Qtl', '1,200'], [], ['Sand', 'm3', 900]]).materials; assert.deepStrictEqual(m.map(x => [x.desc, x.price]), [['Cement', 1200], ['Sand', 900]], h.join()); assert.strictEqual(m[0].pUnit, L.sanitizeMat({ desc: 'x', pUnit: 'qtl' }).pUnit, h.join());
});
assert.deepStrictEqual(read([['No', 'Trade', 'Daily rate'], [1, 'Mason', 500]]).labour.map(x => [x.trade, x.wage]), [['Mason', 500]]);
assert.strictEqual(read([['Description', 'Unit', 'Qty', 'Unit price'], ['Concrete', 'm3', 10, 5000]]).materials.length, 0, 'a BoQ is not a price list');
assert.strictEqual(read([['Trade', 'No', 'UF', 'Daily wage'], ['Mason', 1, 1, 500]]).labour.length, 0, 'a rate analysis is not a price list');
assert.strictEqual(read([['Material', 'Unit', 'Price (incl. VAT)'], ['Cement', 'qtl', 1200]]).materials.length, 0, 'a price with VAT is not taken for one without');
/* first prices are told apart from changed ones */
const lb = L.sanitizePriceLib({ materials: [{ id: 1, desc: 'Cement', price: 1000 }, { id: 2, desc: 'Sand' }] }), pc = L.priceChanges(lb, { materials: [{ desc: 'Cement', price: 1100 }, { desc: 'Sand', price: 900 }], labour: [], equipment: [] });
assert.deepStrictEqual([pc.changes.map(c => c.name), pc.fresh.map(c => c.name), pc.added], [['Cement'], ['Sand'], 1]);
/* long lists */
const many = (n, k) => Array.from({ length: n }, (_, i) => ({ [k]: k + ' ' + i })), big = L.sanitizePriceLib({ materials: many(2500, 'desc'), labour: many(400, 'trade'), equipment: many(400, 'name') });
assert.deepStrictEqual([big.materials.length, big.labour.length, big.equipment.length], [2500, 400, 400]); assert.ok(!L.libFull(big, { materials: 2500 }) && L.libFull(big, { materials: 2501 }));
console.log('library fixes: logic ok');

let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
const SEED = L.sanitizeState({ settings: { lang: 'en', priceLib: { vatRate: 15, materials: [
  { id: 11, desc: 'Cement - PPC', pUnit: 'QTL', aUnit: 'KG', conv: 100, price: 1150, date: '2026-12-01', vat: 15, place: 'Adama', offers: [{ id: 91, price: 1150, vat: 15, place: 'Chiro', date: '2026-12-01' }] },
  { id: 12, desc: 'Special imported marble Carrara', pUnit: 'M2', aUnit: 'M2', price: 5000, date: '2026-12-01' }, { id: 13, desc: 'Sand', pUnit: 'M3', aUnit: 'M3' }, { id: 14, desc: 'Purple velvet rope xyz', pUnit: 'M', price: 9 }],
  labour: [{ id: 21, trade: 'Mason', wage: 500 }], equipment: [] }, analysisLib: [{ id: 51, name: 'Alpha work', unit: 'M2', code: 'A-001', mats: [{ desc: 'Sand', unit: 'M3', qty: 1 }] }] },
  projects: [{ id: 'p1', name: 'Site A', boq: [{ id: 1, no: '1', desc: 'Marble', unit: 'M2', qty: 10 }], analyses: [{ id: 31, itemId: 1, output: 10, mats: [{ id: 41, ref: 12, desc: 'Carrara', unit: 'M2', qty: 1, price: 5000 }, { id: 42, ref: 13, desc: 'Sand', unit: 'M3', qty: 1, price: 0 }], labs: [], eqps: [] }] }] });
(async () => {
  const b = await chromium.launch(), errs = [];
  async function open(lang) {
    const pg = await b.newPage({ viewport: { width: 380, height: 800 } }); pg.setDefaultTimeout(8000); pg.asked = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { pg.asked.push(d.message()); d.accept(); });
    await pg.route(/^https?:/, r => r.abort()); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    await pg.evaluate(([s, l]) => { s.settings.lang = l; localStorage.setItem('cpm.data.v1', JSON.stringify(s)); }, [SEED, lang || 'en']); await pg.reload();
    pg.press = x => pg.evaluate(q => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button,[role=button]')].find(z => z.offsetParent && z.textContent.includes(q)); if (!e) throw new Error('no button ' + q + ' in ' + root.textContent.slice(0, 300)); e.click(); }, x);
    pg.state = () => pg.evaluate(() => JSON.parse(localStorage['cpm.data.v1'])); pg.lib = async () => (await pg.state()).settings.priceLib;
    pg.field = (label, v) => pg.locator('#formModal label.field', { hasText: label }).first().locator('input').evaluate((e, v) => { e.value = v; }, v);
    pg.find = async q => { await pg.fill('.pufind', q); return pg.locator('.purow').count(); };
    if (!lang || lang === 'en') await pg.press('Libraries'); else await pg.evaluate(() => [...document.querySelectorAll('#view-space .homecard, #view-space [role=button], #view-space button')].find(e => /📚/.test(e.textContent)).click());
    return pg;
  }
  const jobs = {
    async clean() {
      const pg = await open(); await pg.press('Setup'); await pg.press('Remove unused lines'); const l = await pg.lib();
      assert.deepStrictEqual(l.materials.map(m => m.id), [11, 12, 13], 'what a project uses stays'); assert.ok(/1 lines/.test(pg.asked[0]));
    },
    async percent() {
      const pg = await open(); await pg.press('Setup'); await pg.press('Change VAT rate'); await pg.field('VAT', ''); await pg.press('Save'); assert.ok(await pg.locator('#formModal.open').count(), 'an empty box is not 0 %');
      assert.deepStrictEqual([(await pg.lib()).vatRate, (await pg.lib()).materials[0].vat], [15, 15]);
      await pg.field('VAT', '10'); await pg.press('Save'); const m = (await pg.lib()).materials[0]; assert.deepStrictEqual([m.vat, m.offers[0].vat], [10, 10]);
      await pg.press('Setup'); await pg.press('Change overhead'); await pg.field('verhead', ''); await pg.press('Save'); assert.ok(await pg.locator('#formModal.open').count()); await pg.field('verhead', '0'); await pg.press('Save'); assert.strictEqual((await pg.lib()).overhead, 0, '0 can still be typed');
    },
    async lines() {
      const pg = await open(); await pg.press('Add row'); await pg.field('Description', ' cement -  PPC'); await pg.press('Save'); assert.ok(/already in the list/.test(await pg.locator('#formErr').textContent())); await pg.press('Cancel'); assert.strictEqual((await pg.lib()).materials.length, 4);
      assert.strictEqual(await pg.find('chiro'), 1, 'a place is found'); assert.strictEqual(await pg.find('adama'), 1);
      await pg.find('marble'); await pg.press('Special imported'); assert.ok(!(await pg.locator('#formModal details.formmore').evaluate(d => d.open)), 'the rest is folded'); assert.strictEqual(await pg.locator('#formModal .field input:visible, #formModal .field select:visible').count(), 5);
      await pg.field('List price', '5100'); await pg.press('Save'); let m = (await pg.lib()).materials[1]; assert.deepStrictEqual([m.price, m.aUnit, m.id], [5100, 'M²', 12]);
      pg.asked.length = 0; await pg.find('marble'); await pg.press('Special imported'); await pg.press('Delete'); assert.ok(/1 BoQ items use this line: Site A/.test(pg.asked[0])); assert.strictEqual((await pg.lib()).materials.length, 3);
      await pg.find('cement'); await pg.press('Cement'); await pg.press('Prices by brand'); await pg.press('Add a price'); await pg.press('Cancel'); assert.ok(await pg.evaluate(() => /Chiro/.test([...document.querySelectorAll('.overlay.open')].pop().textContent)), 'Cancel goes back to the list of prices');
      await pg.press('Add a price'); await pg.field('List price', '1300'); await pg.press('Save'); await pg.waitForTimeout(80); assert.strictEqual((await pg.lib()).materials[0].offers.length, 2);
    },
    async imported() {
      const pg = await open(); await pg.evaluate(() => { window.CBXlsxRead.read = () => Promise.resolve([{ name: 'x', rows: [['Material', 'Unit', 'Unit price'], ['Cement - PPC', 'Qtl', 1200], [], ['Sand', 'm3', 900]] }]); });
      const fc = pg.waitForEvent('filechooser'); await pg.press('Import price list'); await (await fc).setFiles({ name: 'p.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }); await pg.waitForTimeout(200); await pg.press('Update and add'); await pg.waitForTimeout(300);
      const s = await pg.state(); assert.strictEqual(s.settings.priceLib.materials[2].price, 900); assert.strictEqual(s.projects[0].analyses[0].mats[1].price, 900, 'a first price reaches the project');
    },
    async screen() {
      const pg = await open(); assert.strictEqual(await pg.locator('#topTitle').textContent(), 'Libraries'); assert.strictEqual(await pg.locator('#view-space button:visible', { hasText: 'Import price list' }).count(), 1);
      assert.strictEqual((await pg.locator('#dzNav [data-dz=rates]').textContent()).trim(), 'Rates');
      await pg.press('1 prices missing'); assert.strictEqual(await pg.locator('.purow').count(), 1); assert.ok(/Sand/.test(await pg.locator('.purow').textContent()));
      await pg.press('Setup'); assert.deepStrictEqual(await pg.locator('.drophead').allTextContents(), ['Prices', 'Percentages', 'List of lines']); assert.strictEqual(await pg.locator('.dropitem:visible').count(), 8); await pg.mouse.click(5, 300);
      await pg.press('Rate analyses'); await pg.press('Alpha work'); await pg.press('Delete'); assert.strictEqual((await pg.state()).settings.analysisLib.length, 0, 'the analyses open without a design project');
    }
  };
  ['en', 'om', 'am'].forEach(l => { jobs['fit_' + l] = async () => { const pg = await open(l), out = await pg.evaluate(() => [...document.querySelectorAll('.pufit button, .libtop button')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.left < 0 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent)); assert.strictEqual(await pg.locator('.pufit button').count(), 9); assert.deepStrictEqual(out, [], l + ': every button fits'); assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/N' + l + '.png' }); }; });
  try { await Promise.all(Object.keys(jobs).map(k => jobs[k]().catch(e => { e.message = k + ': ' + e.message; throw e; }))); assert.deepStrictEqual(errs, []); console.log('library fixes: screens ok'); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
