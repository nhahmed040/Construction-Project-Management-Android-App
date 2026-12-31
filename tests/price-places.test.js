/* Prices by brand and place, and the transport of one project. */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), ST = require('../web/starter-lib.js');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), (m || '') + ' ' + a + ' / ' + b);
const lib = L.sanitizePriceLib({ materials: [
  { id: 1, desc: 'Cement - OPC', pUnit: 'qtl', aUnit: 'kg', conv: 100, price: 1000, place: 'Addis Ababa', transport: 8, offers: [{ id: 91, price: 1200, place: 'Chiro', brand: 'Dangote', date: '2026-12-01' }] },
  { id: 2, desc: 'Sand', pUnit: 'm3', price: 900, place: 'Addis Ababa', transport: 5, offers: [{ id: 92, price: 700, place: 'Chiro town', date: '2026-11-01' }, { id: 93, price: 650, place: 'Chiro', date: '2026-01-01' }] },
  { id: 3, desc: 'Single switch', pUnit: 'No', price: 100, place: 'addis ababa', group: 'Electrical', transport: 8 }, { id: 4, desc: 'Hollow concrete block class C 20 cm', pUnit: 'No', price: 30, place: 'Addis Ababa' },
  { id: 5, desc: 'Deformed bar dia 12 mm', pUnit: 'kg', price: 100, transport: 8, group: 'Steel and metal' }, { id: 6, desc: 'Clear glass 4 mm', pUnit: 'm2', price: 500, place: 'Harar', transport: 3 }] });
const trans = { place: 'Chiro', rows: [{ from: 'Addis Ababa', heavy: 12, light: 5 }] }, see = (id, t) => L.projectLib(lib, { trans: L.sanitizeTrans(t || trans) }).materials.filter(m => m.id === id)[0];
/* a project without a place: the list as it is */
assert.strictEqual(L.projectLib(lib, {}), lib); near(L.matUnitPrice(lib.materials[0]), 10.8);
near(L.matUnitPrice(see(1)), 11.2, 'heavy from Addis'); near(L.matUnitPrice(see(3)), 105, 'light from Addis'); near(L.matUnitPrice(see(2)), 700, 'sand: the newest price of the place, no %');
assert.deepStrictEqual([see(4).price, see(4).why, see(5).why, see(6).why], [null, 'local', 'noplace', 'norow']); near(L.matUnitPrice(see(5)), 108, 'no place: the % of the list'); near(L.matUnitPrice(see(6)), 515);
/* one project can say otherwise: block is heavy here, own %, 0 % and haulage */
near(L.matUnitPrice(see(4, Object.assign({ over: { 4: { g: 'heavy' } } }, trans))), 33.6); near(L.matUnitPrice(see(1, Object.assign({ over: { 1: { pct: 0 } } }, trans))), 10); near(L.matUnitPrice(see(2, Object.assign({ over: { 2: { haul: 50 } } }, trans))), 750);
/* another project, another place: the same list */
near(L.matUnitPrice(see(1, { place: 'Addis Ababa' })), 10); near(L.matUnitPrice(see(2, { place: 'Addis Ababa' })), 900);
assert.strictEqual(lib.materials[0].transport, 8, 'the list itself is not touched');
/* the group: chosen by hand wins, and a price list update keeps it with the brand, the place and the other prices */
assert.deepStrictEqual(['Sand', 'Ordinary brick', 'Eucalyptus 6-8 cm', 'Cement - PPC'].map(d => L.transportGroup({ desc: d })), ['local', 'local', 'local', 'heavy']); assert.strictEqual(L.transportGroup({ desc: 'Sand', tg: 'heavy' }), 'heavy');
const l2 = L.sanitizePriceLib(JSON.parse(JSON.stringify(lib))); l2.materials[0].tg = 'light'; L.mergePriceLib(l2, L.sanitizePriceLib({ materials: [{ desc: 'Cement - OPC', pUnit: 'qtl', price: 1100 }] }), false, '2027-01-01');
assert.deepStrictEqual([l2.materials[0].price, l2.materials[0].tg, l2.materials[0].place, l2.materials[0].offers.length], [1100, 'light', 'Addis Ababa', 1]);
/* ticking another price: both stay, and it is no price change in the history */
const m = l2.materials[0], snap = L.priceSnap(l2); assert.ok(L.useOffer(m, 91)); assert.deepStrictEqual([m.price, m.brand, m.place, m.offers.length, m.offers[0].price, m.offers[0].place], [1200, 'Dangote', 'Chiro', 1, 1100, 'Addis Ababa']); L.recordPriceHistory(snap, l2); assert.ok(!m.hist);
/* general names: an older list gets the brand in its own box, the old name still finds it, also from an old analysis */
const old = L.sanitizePriceLib({ materials: [{ id: 7, desc: 'Hand wash basin 45x55 cm AQUA', pUnit: 'No', price: 5000 }] }).materials[0]; assert.deepStrictEqual([old.desc, old.brand], ['Hand wash basin 45x55 cm', 'AQUA']);
['Hand wash basin 45x55 cm AQUA', 'Hand wash basin 45x55 cm'].forEach(n => assert.strictEqual(L.libFind([old], 'desc', n), old)); const names = ST.materials.map(x => x[0]); Object.keys(L.RENAMED).forEach(n => assert.ok(names.indexOf(n) < 0 && names.indexOf(L.RENAMED[n][0]) >= 0, n));
/* saved with the project, and in the Excel file with the same price as on the screen */
const p = L.sanitizeState({ projects: [{ id: 'p1', name: 'A', trans }] }).projects[0]; assert.strictEqual(p.trans.place, 'Chiro'); assert.strictEqual(p.trans.rows[0].heavy, 12); assert.ok(!('trans' in L.sanitizeState({ projects: [{ id: 'p2', name: 'B' }] }).projects[0]));
const AE = require('../web/analysis-excel.js'), dz = L.newDesign([{ no: '1', desc: 'X', unit: 'M3', qty: 1, rate: 0 }]); dz.analyses.push(L.sanitizeAnalysis({ itemId: dz.boq[0].id, output: 1, mats: [{ desc: 'Sand', unit: 'm3', qty: 1, price: 750, ref: 2 }], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 1 }] }));
const sheet = AE.build({ design: dz }, L.projectLib(lib, { trans: L.sanitizeTrans(Object.assign({ over: { 2: { haul: 50 } } }, trans)) })).sheets.filter(x => x.name === 'Materials')[0].rows, sand = sheet.filter(r => r[1] && r[1].v === 'Sand')[0]; near(sand[6].v, 750); assert.ok(/\+50\)$/.test(sand[6].f) && sand[3].v === 700 && sand[15].v === 'Chiro town', JSON.stringify(sand[6]));
console.log('price places ok');

let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    for (const contract of [false, true]) {
      const pg = await b.newPage({ viewport: { width: 380, height: 800 } }), errors = [], asked = []; pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', d => { asked.push(d.message()); d.accept(); }); await pg.route(/^https?:/, r => r.abort()); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      const press = async x => { await pg.evaluate(q => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button,[role=button],.boqrow')].filter(z => z.offsetParent).find(z => z.textContent.includes(q)); if (!e) throw new Error('no button ' + q + ' in ' + root.textContent.slice(0, 500)); e.click(); }, x); await pg.waitForTimeout(120); };
      const boq = [{ id: 101, no: '1', desc: 'Concrete', unit: 'M3', qty: 10, rate: 0 }], analyses = [{ itemId: 101, output: 8, overhead: 0, profit: 0, mats: [{ desc: 'Cement - OPC', unit: 'kg', qty: 300, price: 10.8, ref: 1 }, { desc: 'Sand', unit: 'm3', qty: 0.5, price: 945, ref: 2 }, { desc: 'Hollow concrete block class C 20 cm', unit: 'No', qty: 1, price: 30, ref: 4 }], labs: [] }];
      const pr = contract ? { id: 'p1', name: 'Site A', location: 'Chiro', boqLines: 2, boq, analyses } : { id: 'p1', name: 'Site A', location: 'Chiro', docOnly: true, design: { boq, analyses, takeoff: [], bars: [], docs: {} } };
      await pg.evaluate(s => localStorage.setItem('cpm.data.v1', JSON.stringify(s)), L.sanitizeState({ settings: { lang: 'en', priceLib: lib }, projects: [pr] })); await pg.reload();
      const read = () => pg.evaluate(() => JSON.parse(localStorage['cpm.data.v1'])), an = async () => { const q = (await read()).projects[0]; return (q.design && q.design.analyses || q.analyses)[0]; };
      if (contract) { await press('Contract Projects'); await press('Site A'); await press('Rates'); } else { await press('Design'); await press('Site A'); await pg.evaluate(() => document.querySelectorAll('.dzstep')[4].click()); await pg.waitForTimeout(150); }
      await pg.evaluate(() => { const e = [...document.querySelectorAll('button')].find(z => z.textContent.includes('🚚')); if (!e) throw new Error('no transport button'); e.click(); }); await pg.waitForTimeout(150);
      await press('Set the place'); await press('Save');
      await pg.locator('.trrow', { hasText: /addis/i }).locator('input').first().fill('12'); await pg.keyboard.press('Tab'); await pg.waitForTimeout(150);
      const page = await pg.evaluate(() => document.querySelector('main').innerText); assert.ok(/no price from Chiro/.test(page) && /Harar\s+→\s+Chiro/.test(page), page.slice(0, 1500));
      assert.strictEqual((await read()).projects[0].trans.rows[0].heavy, 12); near((await an()).mats[0].price, 10.8, 'nothing moves by itself');
      if (process.env.SHOT && !contract) await pg.screenshot({ path: process.env.SHOT, fullPage: true });
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits the width');
      await press('Update the rate analyses'); assert.ok(asked.some(x => /→/.test(x)), 'old and new rates are shown first');
      let a = await an(); near(a.mats[0].price, 11.2); near(a.mats[1].price, 700); near(a.mats[2].price, 30, 'no local price: the old one stays');
      /* a block price from Chiro, added from the warning */
      await press('Hollow concrete block'); await press('Prices by brand'); await press('Add a price'); await pg.locator('#formModal input').first().fill('24'); await press('Save'); await pg.waitForTimeout(200);
      a = await an(); near(a.mats[2].price, 24, 'the new local price reached the analysis'); const s = await read(); assert.deepStrictEqual([s.settings.priceLib.materials[3].price, s.settings.priceLib.materials[3].offers[0].place], [30, 'Chiro']);
      if (process.env.SHOT && !contract) { await pg.waitForTimeout(600); await pg.screenshot({ path: process.env.SHOT.replace('.png', '2.png') }); }
      await press('Close');
      /* cement: tick the Chiro price: 0 % */
      await press('Cement - OPC'); await press('Prices by brand'); await pg.locator('.importmodal input[type=radio]').nth(1).click(); await pg.waitForTimeout(200); near((await an()).mats[0].price, 12); await press('Close');
      assert.deepStrictEqual(errors, []); await pg.close();
    }
    console.log('price places on the screens ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
