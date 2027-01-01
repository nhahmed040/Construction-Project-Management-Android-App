/* The price list of a zone construction authority. The sample below has its layout (headings, blank and repeated units, typing mistakes) with made-up prices. */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), A = require('../web/area-list.js'), S = require('../web/starter-lib.js'), XL = require('../web/xlsx.js');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.03, (m || '') + ' ' + a + ' / ' + b);
const mats = [['ZONE AUTHORITY - MATERIAL PRICE LIST'], [], ['No.', 'Material List / Description', 'Unit', 'Average Price At Chiro (Excl. VAT)'], [1, 'CEMENT', '', ''], [2, 'NATIONAL OPC', 'qtl', ''], [3, 'NATIONAL PPC', 'qtl', 2000], [4, 'MASONRY WORKS', 'Unit', ''], [5, "SAND from mi'eesso", '15m3', 30000], [6, 'WHITE CEMENT', 'Kg', 400],
  [7, 'REINFORCEMENT BARS(TURKY) (FERRO)', '', ''], [8, 'DIA 8 MM DEFORMED BARS', 'berga', 947], [9, 'DIA 12 MM DEFORMED BARS', '', 2130.8], [10, 'DIA 18 MM DEFORMED BARS', '', 5000], [11, 'DIA 20 MM DEFORMED BARS', '', ''], [12, 'BLACK ANNEALED (SOFT) WIRE', '', ''], [13, 'SIZE 1.5 MM', 'kg', 300],
  [14, 'G-32 C.I.SHEET ROOF COVER HORSE', 'pcs', 1800], [15, '0.35 MM THICK GALVANIZED EGA 300 ROOF COVER.', 'm2', 1400], [16, 'SQUARE HOLLOW SECTION (1PCS=6M)', '', ''], [17, 'SIZE 30 X 30 X 2 MM.', 'pcs', 1800], [18, 'HAND WASH BASIN 45X55 CM AQUA', 'pcs', 7000], [19, 'HAND WASH BASIN 45X55 CM RAK', 'pcs', 7400],
  [20, 'SUPPER PAINTS', 'Gal.', ''], [21, 'SUPPER PLASTIC PAINT(WATER BASE)', '', 1892.5], [22, 'WATER TANKER 3000LITER', 'pcs', 70000], [23, 'WATER TANKER 5000LITER', 'pcs', 12000], [24, 'UPVC Y 50MM', 'pcs', 460], [25, 'HDP PIPE SIZE 1/2"', 'ml', 100], [26, 'SIZE 3/4"', 'ml', 140], [27, 'GUTTER', '', ''], [30, 'DOOR AND WINDOW WORK WITH HANDS COST', 'pcs', ''], [31, 'LTZ SIZE 38 X 38 X 0.9', 'm2', 5000], [32, 'LTZ SIZE 38 X 38 X 1.2', 'm2', 6000], [28, '28 GALVANIZED METAL SHEET GUTTER OF DEVT. LENGTH 33', 'ml', 650], [29, 'METAL BRACKETS', 'No.', 60]];
const labs = [['LABOR DAILY/HOURLY INDEXED RATES'], [], ['No.', 'Laborer by Trade', 'Indexed Daily Cost (ETB)', 'Indexed Hourly Cost (ETB)'], [1, 'DL', 800, 100], [2, 'Forman', 1500, 187.5], [3, 'Tiller Ass.', 700, 87.5], [4, 'Surveyor', 1500, 187], [5, 'Time Keeper', '', '']];
const sheets = [{ name: 'Material Price List', rows: mats }, { name: 'Labor Cost', rows: labs }], list = A.read(sheets);
assert.deepStrictEqual([list.place, list.exVat, list.labour.length], ['Chiro', true, 4]); assert.strictEqual(A.read([{ name: 'M', rows: [['Description', 'Price unit', 'List price'], ['Sand', 'm3', 900]] }]), null, 'other price lists are read as before');
const fresh = () => L.sanitizePriceLib({ materials: S.materials.map(r => ({ desc: r[0], pUnit: r[1], aUnit: r[2], conv: r[3], transport: r[4], group: r[5] })), labour: S.labour.map(t => ({ trade: t })) });
let lib = fresh(), p = A.plan(lib, list); const row = (n, b) => p.rows.filter(r => r.name === n && (b == null || r.brand === b))[0] || assert.fail('no price for ' + n);
near(row('Cement - PPC', 'National').price, 2000); near(row('Sand').price, 30000); near(row('Deformed bar dia 8 mm').price, 200, 'berga to kg'); near(row('Deformed bar dia 12 mm').price, 200, 'the unit goes on under it');
near(row('Binding wire, black annealed 1.5 mm').price, 300); near(row('G-32 CIS Roof Cover', 'Horse').price, 1000); near(row('EGA 300 roof sheet 0.35 mm').price, 1400); near(row('RHS 30x30x2 mm').price, 300); near(row('Plastic paint').price, 500); near(row('Plastic emulsion paint (per gallon)').price, 1892.5); near(row('HDPE pipe 25 mm').price, 140); near(row('Metal bracket (gutter)').price, 60);
/* made LTZ work: one price, higher with a grill or a sheet, and the percentages can be changed */
const ltz = b => ['window without grill', 'window with grill', 'door half covered with metal sheet, without grill', 'door half covered with metal sheet, with grill', 'door fully covered with metal sheet'].map(x => row('LTZ 38 ' + x + ' (made)', b).price);
assert.deepStrictEqual(ltz('1.2 mm thick'), [6000, 7200, 6600, 7200, 7200]); assert.deepStrictEqual(ltz('0.9 mm thick')[1], 6000); A.ratios(p, 30, 10); assert.deepStrictEqual(ltz('1.2 mm thick'), [6000, 7800, 6300, 7200, 6600]); A.ratios(p, A.GRILL, A.SHEET); assert.strictEqual(row('LTZ 38 window with grill (made)').brand, '1.2 mm thick', 'the thicker profile first');
assert.ok(row('Hand wash basin 45x55 cm', 'Aqua') && row('Hand wash basin 45x55 cm', 'RAK') && row('White cement').ask); assert.deepStrictEqual(p.odd.map(x => x.name), ['WATER TANKER 5000LITER']);
assert.ok(p.rest.some(x => /18 MM/.test(x.name)) && !p.rows.some(r => /18 mm/.test(r.name)), 'bars the user left out get no entry'); assert.deepStrictEqual(p.labour.map(x => x.name), ['Daily Labour', 'Foreman', 'Assistant Tiler']);
/* beside: my ticked prices and wages stay, the list waits with its place; a project at that place takes the sand from it */
const sand = l => l.materials.filter(m => m.desc === 'Sand')[0], bar = l => l.materials.filter(m => m.desc === 'Deformed bar dia 12 mm')[0], basin = l => l.materials.filter(m => m.desc === 'Hand wash basin 45x55 cm')[0], o = { place: 'Chiro', date: '2027-01-01' };
Object.assign(sand(lib), { price: 45000, place: 'Addis Ababa' }); Object.assign(bar(lib), { price: 150, place: 'Addis Ababa' }); lib.labour.filter(x => x.trade === 'Foreman')[0].wage = 1200;
p = A.plan(lib, list); let r = A.apply(lib, p, o); assert.deepStrictEqual([bar(lib).price, bar(lib).offers[0].price, bar(lib).offers[0].place, r.wages, r.kept], [150, 200, 'Chiro', 2, 1]); near(L.matUnitPrice(L.projectLib(lib, { trans: { place: 'Chiro', rows: [], over: {} } }).materials.filter(m => m.desc === 'Sand')[0]), 2000);
assert.deepStrictEqual([basin(lib).price, basin(lib).brand, basin(lib).offers.length, basin(lib).offers[0].brand], [7000, 'Aqua', 1, 'RAK']); assert.ok(!(lib.materials.filter(m => m.desc === 'White cement')[0].price > 0), 'the doubtful price waits for a yes');
/* the same list again changes nothing and adds nothing twice; ticking uses it */
const before = JSON.stringify(lib.materials); r = A.apply(lib, A.plan(lib, list), o); assert.strictEqual(JSON.stringify(lib.materials), before);
r = A.apply(lib, A.plan(lib, list), Object.assign({ tick: true }, o)); assert.deepStrictEqual([bar(lib).price, bar(lib).place, bar(lib).offers[0].price, bar(lib).offers[0].place, basin(lib).brand], [200, 'Chiro', 150, 'Addis Ababa', 'Aqua']); assert.strictEqual(lib.labour.filter(x => x.trade === 'Foreman')[0].wage, 1500);
/* an empty library is filled from the starter names; the other lines only on request, never the odd one */
lib = L.sanitizePriceLib({}); r = A.apply(lib, A.plan(lib, list), Object.assign({ extra: true }, o)); assert.ok(sand(lib).conv === 15 && lib.materials.some(m => /UPVC Y 50MM/i.test(m.desc) && m.place === 'Chiro') && !lib.materials.some(m => m.price === 12000));
assert.strictEqual(lib.materials.filter(m => m.desc === 'Sand').length, 1); console.log('area list ok');

let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    for (const tick of [false, true]) {
      const pg = await b.newPage({ viewport: { width: 380, height: 800 } }), errors = []; pg.setDefaultTimeout(8000); pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', d => d.accept()); await pg.route(/^https?:/, x => x.abort()); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      const press = x => pg.evaluate(q => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button,[role=button]')].find(z => z.textContent.includes(q)); if (!e) throw new Error('no button ' + q); e.click(); }, x);
      const pl = fresh(); Object.assign(bar(pl), { price: 150, place: 'Addis Ababa', id: 5 });
      await pg.evaluate(s => localStorage.setItem('cpm.data.v1', JSON.stringify(s)), L.sanitizeState({ settings: { lang: 'en', priceLib: pl }, projects: [{ id: 'p1', name: 'A', boqLines: 2, boq: [{ id: 9, no: '1', desc: 'Bars', unit: 'KG', qty: 1, rate: 0 }], analyses: [{ itemId: 9, output: 1, mats: [{ desc: 'Deformed bar dia 12 mm', unit: 'kg', qty: 1, price: 150, ref: 5 }], labs: [] }] }] })); await pg.reload();
      await press('Libraries'); await press('Setup'); const fc = pg.waitForEvent('filechooser'); await press('Import price list');
      await (await fc).setFiles({ name: 'chiro.xlsx', mimeType: 'application/octet-stream', buffer: process.env.LIST ? require('fs').readFileSync(process.env.LIST) : Buffer.from(XL.build({ sheets: sheets.map(s => ({ name: s.name, cols: [8, 40, 10, 20], rows: s.rows.map(q => q.map(c => c === '' ? null : c)) })) })) });
      await pg.waitForSelector('.arealine'); if (tick) await pg.locator('.arealine input[name=areamode]').nth(1).check(); await pg.locator('.field input[type=number]').first().fill('25'); await press('Material prices');
      assert.ok(await pg.evaluate(() => { const m = document.querySelector('.importmodal'); return m.scrollWidth <= m.clientWidth + 1; }), 'fits the width'); if (process.env.SHOT && !tick) { await pg.waitForTimeout(600); await pg.screenshot({ path: process.env.SHOT }); }
      await press('Import the prices'); await pg.waitForTimeout(400);
      const s = await pg.evaluate(() => JSON.parse(localStorage['cpm.data.v1'])), e = bar(s.settings.priceLib); assert.strictEqual(e.offers.length, 1); assert.strictEqual(tick ? e.place : e.offers[0].place, 'Chiro'); const lw = s.settings.priceLib.materials.filter(m => m.desc === 'LTZ 38 window with grill (made)')[0]; near(lw.price, process.env.LIST ? 8125 : 7500, 'the typed percentage is used'); if (!process.env.LIST) near(s.projects[0].analyses[0].mats[0].price, tick ? 200 : 150);
      assert.deepStrictEqual(errors, []); await pg.close();
    }
    console.log('area list on the screens ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
