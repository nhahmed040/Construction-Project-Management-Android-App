/* The price library: repeated materials joined, sizes under one line, a price box on every line */
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), S = require('../web/starter-lib.js'), I = require('../web/analysis-library.js').items;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.011, (m || '') + ' ' + a + ' / ' + b), names = S.materials.map(r => r[0]);
/* the built-in list has each joined material once, and no analysis uses an old name */
Object.keys(L.JOINED).forEach(k => { assert.ok(names.indexOf(k) < 0 && names.indexOf(L.JOINED[k][0]) >= 0, k); assert.ok(!I.some(x => x.m.some(m => m[0] === k)), k); });
const mk = () => L.sanitizePriceLib({ materials: [
  { id: 1, desc: 'Synthetic paint', pUnit: 'lit', aUnit: 'lit', price: 800, place: 'Addis Ababa' }, { id: 2, desc: 'Synthetic enamel paint (per gallon)', pUnit: 'gal', aUnit: 'gal', price: 3785, place: 'Chiro' },
  { id: 3, desc: 'Nails 5-15 cm (per piece)', pUnit: 'No', aUnit: 'No', price: 3 }, { id: 4, desc: 'Nails 5-15 cm', pUnit: 'pkt', aUnit: 'kg', conv: 5 }, { id: 5, desc: 'Hollow concrete block 20x20x40 cm', pUnit: 'No', aUnit: 'No', price: 70, alias: 'HCB 20' }] });
/* an old analysis line finds the line that stayed, in its own unit; a piece never takes the price of a kg */
let lib = mk(); lib.materials = lib.materials.filter(m => m.id === 1 || m.id === 4); lib.materials[1].price = 1550;
near(L.linePrice(L.libFind(lib.materials, 'desc', 'Synthetic enamel paint (per gallon)'), 'gal'), 800 * 3.785); near(L.linePrice(L.libFind(lib.materials, 'desc', 'Nails 6-8 cm'), 'kg'), 310); assert.strictEqual(L.libFind(lib.materials, 'desc', 'Nails 5-15 cm (per piece)'), null);
assert.strictEqual(L.unitFit('gal', lib.materials[0], 'materials'), true);
/* joining: the prices move in the unit of the line that stays, the analyses follow, and nothing used in a unit that cannot be converted is lost */
lib = mk(); const an = { mats: [{ ref: 2, unit: 'gal' }, { ref: 3, unit: 'No' }, { ref: 5, unit: 'No' }] }, g = { analyses: [an], trans: { place: 'X', over: { 2: { pct: 5 } } } };
assert.strictEqual(L.repeats(lib).length, 3); const r = L.joinRepeats(lib, S.materials, [g]), by = n => lib.materials.filter(m => m.desc === n)[0];
assert.deepStrictEqual([r.joined, r.kept], [2, ['Nails 5-15 cm (per piece)']]); near(by('Synthetic paint').price, 800); near(by('Synthetic paint').offers[0].price, 1000); assert.strictEqual(by('Synthetic paint').offers[0].place, 'Chiro'); near(by('Nails 5-15 cm').price, 1500, 'a piece is 10 g, a packet 5 kg');
const hcb = by('Hollow concrete block class C 20 cm'); assert.strictEqual(hcb.price, 70); assert.ok(L.libFind(lib.materials, 'desc', 'HCB 20') === hcb); assert.deepStrictEqual([an.mats[0].ref, an.mats[1].ref, an.mats[2].ref, g.trans.over[1].pct], [1, 3, hcb.id, 5]);
/* sizes */
assert.deepStrictEqual(L.sizeOf('EGA 300 roof sheet 0.35 mm'), { base: 'EGA 300 roof sheet', size: '0.35 mm' }); assert.deepStrictEqual(L.sizeOf('Deformed bar dia 12 mm'), { base: 'Deformed bar', size: '12 mm' }); assert.strictEqual(L.sizeOf('Sand'), null);
const fam = L.sizeFamilies(S.materials.map(x => ({ desc: x[0], pUnit: x[1] }))), one = b => fam.filter(f => f.base === b)[0].items.map(m => L.sizeOf(m.desc).size);
assert.deepStrictEqual(one('Deformed bar'), ['8 mm', '10 mm', '12 mm', '14 mm', '16 mm', '20 mm', '24 mm']); assert.deepStrictEqual(one('Gate valve'), ['1/2"', '3/4"', '1"', '1 1/4"', '2"']); assert.strictEqual(fam.reduce((n, f) => n + f.items.length, 0), S.materials.length);
console.log('price list logic ok');

let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 380, height: 800 } }), errs = []; let asked = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { asked.push(d.message()); d.accept(); });
    await pg.route(/^https?:/, x => x.abort()); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    const pl = L.sanitizePriceLib({ zone: 'Chiro', materials: S.materials.map((x, i) => ({ id: 1000 + i, desc: x[0], pUnit: x[1], aUnit: x[2], conv: x[3], group: x[5] })).concat({ id: 5, desc: 'Synthetic enamel paint (per gallon)', pUnit: 'gal', aUnit: 'gal', price: 3785 }), labour: S.labour.map(t => ({ trade: t })), equipment: S.equipment.map(n => ({ name: n })) });
    const bar = pl.materials.filter(m => m.desc === 'Deformed bar dia 8 mm')[0];
    const pr = { id: 'p1', name: 'A', boqLines: 2, boq: [{ id: 9, no: '1', desc: 'Bars', unit: 'kg', qty: 10, rate: 0 }], analyses: [{ id: 1, itemId: 9, output: 1, mats: [{ desc: bar.desc, unit: 'kg', qty: 1, price: 100, ref: bar.id }], labs: [], eqps: [] }] };
    await pg.evaluate(s => localStorage.setItem('cpm.data.v1', JSON.stringify(s)), L.sanitizeState({ settings: { lang: 'en', priceLib: pl }, projects: [pr] })); await pg.reload();
    const press = x => pg.evaluate(q => { const e = [...document.querySelectorAll('button,[role=button]')].find(z => z.textContent.includes(q)); if (!e) throw new Error('no ' + q); e.click(); }, x), read = () => pg.evaluate(() => JSON.parse(localStorage['cpm.data.v1'])), get = (s, n) => s.settings.priceLib.materials.filter(m => m.desc === n)[0];
    await press('Libraries'); await pg.waitForSelector('.purow'); await press('Join 1 repeated'); assert.ok(/per gallon\) → Synthetic paint/.test(asked[0]));
    near(get(await read(), 'Synthetic paint').price, 1000); assert.ok(!get(await read(), 'Synthetic enamel paint (per gallon)'));
    /* type a price, Enter goes to the next size, both are saved, the project waits for the button */
    await press('Steel and metal'); await press('Deformed bar'); await pg.locator('.pufam .pucell input').first().click(); await pg.keyboard.type('251'); await pg.keyboard.press('Enter'); await pg.keyboard.type('243'); await pg.keyboard.press('Enter');
    let s = await read(); assert.deepStrictEqual([get(s, 'Deformed bar dia 8 mm').price, get(s, 'Deformed bar dia 8 mm').place, get(s, 'Deformed bar dia 10 mm').price], [251, 'Chiro', 243]); assert.strictEqual(s.projects[0].analyses[0].mats[0].price, 100);
    const seen = await pg.evaluate(() => { const r = document.querySelector('.pubar').getBoundingClientRect(), e = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return !!e.closest('.pubar'); }); assert.ok(seen, 'the button is not behind the menu'); assert.ok(await pg.evaluate(() => getComputedStyle(document.getElementById('fab')).display === 'none'), 'the + button does not cover the price boxes');
    await press('Update my projects'); await pg.waitForTimeout(150); s = await read(); near(s.projects[0].analyses[0].mats[0].price, 251); assert.ok(await pg.evaluate(() => document.querySelector('.pubar').hidden));
    /* search looks everywhere; labour has the same boxes */
    await pg.fill('.pufind', 'refrigerant 9.5'); assert.strictEqual(await pg.locator('.purow').count(), 1); await pg.fill('.pufind', ''); await press('Labour ('); await pg.fill('.pufind', 'mason'); await pg.locator('.pucell input').first().fill('1500'); await pg.keyboard.press('Enter'); assert.ok((await read()).settings.priceLib.labour.some(x => x.wage === 1500));
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); assert.deepStrictEqual(errs, []); console.log('price list screen ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
