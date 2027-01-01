/* Run: node tests/price-match.test.js. A price list matched with the price library: names, sizes, units, the person's choices, transport and VAT; then the screens (needs Playwright). */
'use strict';
global.window = global;
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), P = require('../web/price-match.js'), S = require('../web/starter-lib.js'), AL = require('../web/analysis-library.js');
const starter = price => L.sanitizePriceLib({
  materials: S.materials.map((m, i) => ({ id: i + 1, desc: m[0], pUnit: m[1], aUnit: m[2], conv: m[3], transport: m[4], group: m[5], price })),
  labour: S.labour.map((l, i) => ({ id: 5001 + i, trade: l, wage: price })), equipment: S.equipment.map((l, i) => ({ id: 7001 + i, name: l, rental: price })) });
const got = (m, l, e) => L.priceLibFromSheets([{ name: 'a', rows: [['Description', 'Price unit', 'List price']].concat(m || []) }, { name: 'b', rows: [['Trade', 'Daily wage']].concat(l || []) }, { name: 'c', rows: [['Equipment', 'Daily rental']].concat(e || []) }]);
const one = (lib, name, unit) => { const r = P.plan(lib, got([[name, unit, 10]]))[0], e = r.to || (r.sug && r.sug.entry); return r.how + (e ? ': ' + e.desc : ''); };

/* the starter list has every price that the built-in analyses need */
const full = starter(100), T = L.builtinTemplates(AL); assert.ok(T.length > 750);
T.forEach(t => { const a = L.analysisFromTemplate(t, 1, full); assert.ok(L.analysisCalc(a).ok, 'cannot be worked out: ' + t.name); assert.strictEqual(L.unitClashes(a, full).length, 0, t.name); });

/* the same thing written another way */
const lib = starter(null);
[['OPC Cement', 'qtl', 'Cement - OPC'], ['Ordinary Portland Cement (OPC)', 'qtl', 'Cement - OPC'], ['Portland Pozzolana Cement', 'Qtl', 'Cement - PPC'], ['Deformed bar Ø12mm', 'kg', 'Deformed bar dia 12 mm'], ['Re-bar Ø 10', 'kg', 'Deformed bar dia 10 mm'],
  ['HCB 20cm class B', 'pcs', 'Hollow concrete block class B 20 cm'], ['HCB class-A 15 cm', 'No', 'Hollow concrete block class A 15 cm'], ['Marble 2cm', 'm2', 'Marble 20 mm'], ['Angle iron 30*30*3', 'pc', 'Angle iron 30x30x3 mm'], ['Angle iron 30*30*3', 'kg', 'Angle iron 30x30x3 mm (per kg)'], ['Nail 6-8cm', 'kg', 'Nails 6-8 cm']]
  .forEach(x => assert.strictEqual(one(lib, x[0], x[1]), 'match: ' + x[2], x[0]));
/* not sure: the person is asked */
[['River sand', 'm3', 'Sand'], ['Cement OPC Dangote', 'qtl', 'Cement - OPC'], ['Black wire', 'kg', 'Black wire 2.5 mm'], ['Corrugated iron sheet', 'pcs', 'Corrugated iron sheet (CIS)'], ['Angle iron 40x40x4', 'pc', 'Angle iron (various sizes)']].forEach(x => assert.strictEqual(one(lib, x[0], x[1]), 'check: ' + x[2], x[0]));
/* another size, class or thing is another price */
[['Deformed bar 18mm', 'kg'], ['Solar panel 400W', 'No'], ['MCB 63 A', 'No']].forEach(x => assert.strictEqual(one(lib, x[0], x[1]), 'new', x[0]));
/* no two names of the starter list are taken for one, except the same thing sold in two units */
['materials', 'labour', 'equipment'].forEach(k => lib[k].forEach((a, i) => lib[k].slice(i + 1).forEach(b => { if (P.compare(a[P.NAME[k]], b[P.NAME[k]]).full) assert.ok(k === 'materials' && L.unitCanon(a.pUnit) !== L.unitCanon(b.pUnit), a[P.NAME[k]] + ' = ' + b[P.NAME[k]]); })));
assert.ok(P.plan(lib, got([], [['Daily Laborer', 5], ['Ass. Mason', 6], ['Forman', 7]])).every(r => r.how === 'match'));

/* two brands for one entry: neither goes in by itself; choosing one leaves the other to be decided */
let g = got([['Cement OPC (Dangote)', 'qtl', 1500], ['Cement OPC (Derba)', 'qtl', 1450], ['River sand', 'm3', 900], ['Gravel 02', 'm3', 1000]]), rows = P.plan(lib, g);
assert.deepStrictEqual(rows.map(r => r.how), ['check', 'check', 'check', 'new']);
P.choose(rows, rows[0], rows[0].sug.entry); P.choose(rows, rows[1], rows[0].to); assert.strictEqual(rows[0].to, undefined); assert.strictEqual(rows[0].how, 'check');
P.choose(rows, rows[0], 'skip'); P.choose(rows, rows[2], rows[2].sug.entry);
const n0 = lib.materials.length; let out = P.resolve(lib, g, rows);
assert.deepStrictEqual(out.materials.map(m => m.desc), ['Cement - OPC', 'Sand', 'Gravel 02']);
L.mergePriceLib(lib, out, false, '2026-12-31');
assert.strictEqual(lib.materials.length, n0 + 1, 'only the new one is added');
const cem = lib.materials.find(m => m.desc === 'Cement - OPC'), sand = lib.materials.find(m => m.desc === 'Sand');
assert.strictEqual(cem.price, 1450); assert.strictEqual(cem.conv, 100); assert.ok(Math.abs(L.linePrice(cem, 'kg') - 14.5) < 1e-9); assert.strictEqual(L.linePrice(sand, 'm3'), 900, 'per m3 now, not per 15 m3');
/* the choice is remembered, and a choice made otherwise later replaces it */
rows = P.plan(lib, got([['cement opc (derba)', 'qtl', 1600], ['RIVER SAND', 'm3', 950]])); assert.deepStrictEqual(rows.map(r => r.how + r.to.desc), ['sameCement - OPC', 'sameSand']);
P.choose(rows, rows[1], null); out = P.resolve(lib, got([]), rows); assert.strictEqual(L.libFind(lib.materials, 'desc', 'River sand') === sand, false, 'forgotten on the old entry'); assert.strictEqual(out.materials[1].desc, 'RIVER SAND');

/* transport % and VAT: kept when the file does not say, taken when it does */
const mk = () => L.sanitizePriceLib({ materials: [{ id: 1, desc: 'Cement OPC', pUnit: 'qtl', price: 1150, aUnit: 'kg', conv: 100, vat: 15, transport: 8 }] });
let a = mk(); L.mergePriceLib(a, got([['Cement OPC', 'qtl', 1300]]), false, '2026-12-31'); assert.deepStrictEqual([a.materials[0].price, a.materials[0].vat, a.materials[0].transport, 'unsaid' in a.materials[0]], [1300, 15, 8, false]);
a = mk(); L.mergePriceLib(a, L.priceLibFromSheets([{ name: 'x', rows: [['Description', 'Price unit', 'List price', 'Transport %', 'VAT incl. %'], ['Cement OPC', 'qtl', 1300, 0, '']] }]), false, '2026-12-31'); assert.deepStrictEqual([a.materials[0].vat, a.materials[0].transport], [15, 0]);
/* a price for another unit is compared per unit of use */
a = L.sanitizePriceLib({ materials: [{ id: 1, desc: 'Sand', pUnit: '15 m3', price: 13500, aUnit: 'm3', conv: 15 }] }); let pc = L.priceChanges(a, got([['Sand', 'm3', 990]])); assert.ok(Math.abs(pc.avg - 10) < 0.01, String(pc.avg));
console.log('price match: OK');

let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    for (const width of [390, 1366]) {
      const errors = [], pg = await b.newPage({ viewport: { width, height: 820 } }); pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message)); let asked = ''; pg.on('dialog', d => { asked = d.message(); d.accept(); });
      await pg.route(/^https?:/, r => r.abort()); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      const small = L.sanitizePriceLib({ materials: [{ id: 1, desc: 'Cement - OPC', pUnit: 'qtl', price: 1150, aUnit: 'kg', conv: 100, vat: 15, transport: 8 }, { id: 2, desc: 'Sand', pUnit: '15 m3', aUnit: 'm3', conv: 15 }, { id: 3, desc: 'Black wire 2.5 mm', pUnit: 'kg', aUnit: 'kg' }], labour: [{ id: 4, trade: 'Daily Labour', wage: 300 }] });
      await pg.evaluate(([l]) => { localStorage.clear(); localStorage.setItem('cpm.data.v1', JSON.stringify({ projects: [], settings: { priceLib: l } })); }, [small]); await pg.reload();
      const press = x => pg.evaluate(q => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button')].find(z => z.offsetParent && z.textContent.includes(q)); if (!e) throw new Error('no button ' + q + ' in ' + (root.textContent || document.body.innerText).slice(0, 500)); e.click(); }, x);
      const read = () => pg.evaluate(() => JSON.parse(localStorage.getItem('cpm.data.v1')).settings.priceLib), text = () => pg.evaluate(() => { const o = [...document.querySelectorAll('.overlay.open')].pop(); return o ? o.textContent : ''; });
      const load = async sheets => { await pg.evaluate(s => { window.CBXlsxRead.read = () => Promise.resolve(s); }, sheets); await press('Setup'); const fc = pg.waitForEvent('filechooser'); await pg.locator('.dropitem:visible', { hasText: 'Import price list' }).click(); await (await fc).setFiles({ name: 'p.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }); await pg.waitForTimeout(250); };
      const sheets = [{ name: 'M', rows: [['Description', 'Price unit', 'List price'], ['OPC Cement', 'qtl', 1300], ['River sand', 'm3', 900], ['Black wire', 'kg', 180], ['Solar panel 400W', 'No', 9000]] }, { name: 'L', rows: [['Trade', 'Daily wage'], ['Daily laborer', 400]] }];
      await press('Libraries'); await load(sheets); await press('Update and add');
      assert.ok(/Please check \(2\)/.test(await text()) && /written another way \(2\)/.test(await text()) && /New items to add \(1\)/.test(await text()), await text());
      assert.strictEqual((await read()).materials[0].price, 1150, 'nothing saved yet');
      assert.ok(await pg.evaluate(() => { const m = document.querySelector('.pmatch'); return m.scrollWidth <= m.clientWidth + 1; }), 'fits the width');
      if (process.env.SHOT) await pg.waitForTimeout(700); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + width + '.png' });
      await press('Yes, the same');                                               // river sand = Sand
      await press('Choose…'); await pg.locator('.pmatch input[type=search]').last().fill('black'); await press('Black wire 2.5 mm');
      await pg.evaluate(() => window.cbBack()); assert.ok(await pg.evaluate(() => !!document.querySelector('.backask')), 'Back asks before the choices are lost'); await pg.click('.backask .primary');
      assert.ok(!/Please check/.test(await text())); await press('Import 5 lines');
      const s = await read(); assert.deepStrictEqual(s.materials.map(m => m.desc + ':' + m.price), ['Cement - OPC:1300', 'Sand:900', 'Black wire 2.5 mm:180', 'Solar panel 400W:9000']);
      assert.deepStrictEqual([s.materials[0].vat, s.materials[0].transport, s.materials[0].alias, s.labour.length, s.labour[0].wage], [15, 8, 'OPC Cement', 1, 400]);
      /* next time nothing is asked */
      sheets[0].rows[1][2] = 1350; await pg.waitForTimeout(150); await load(sheets); await press('Update and add'); assert.ok(!(await pg.evaluate(() => !!document.querySelector('.pmatch'))), 'all names known: no review'); assert.strictEqual((await read()).materials[0].price, 1350);
      /* not decided = left out, after a question */
      await pg.waitForTimeout(150); await load([{ name: 'M', rows: [['Description', 'Price unit', 'List price'], ['Crushed sand', 'm3', 1], ['Zinc', 'kg', 5]] }]); await press('Update and add'); await press('Import 1 lines'); assert.ok(/not checked yet/.test(asked)); const z = await read(); assert.strictEqual(z.materials.length, 5); assert.strictEqual(z.materials[1].price, 900);
      /* the starter list does not add what is there under another wording */
      await pg.evaluate(l => { const s = JSON.parse(localStorage.getItem('cpm.data.v1')); s.settings.priceLib = l; localStorage.setItem('cpm.data.v1', JSON.stringify(s)); }, L.sanitizePriceLib({ materials: [{ id: 1, desc: 'OPC Cement', pUnit: 'qtl', price: 1300 }, { id: 2, desc: 'Re-bar 12mm', pUnit: 'kg', price: 95 }] })); await pg.reload();
      await press('Libraries'); await press('Setup'); await pg.locator('.dropitem:visible', { hasText: 'starter' }).click(); const w = await read();
      assert.strictEqual(w.materials.length, 736); assert.ok(!w.materials.some(m => m.desc === 'Cement - OPC')); assert.strictEqual(L.libFind(w.materials, 'desc', 'Deformed bar dia 12 mm').price, 95);
      assert.deepStrictEqual(errors, []); await pg.close();
    }
    console.log('price match on the screens: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
