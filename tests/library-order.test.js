/* The order of the built-in library (basic, common, special) and the digging crews of the national norms. */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), S = require('../web/schedule.js'), LB = require('../web/analysis-library.js'), T = L.builtinTemplates(LB);
const n = [1, 2, 3].map(l => T.filter(t => t.level === l).length); assert.ok(n[0] > 90 && n[0] < 150 && n[1] > n[0] && n[2] > n[0], 'sizes ' + n);
const g = L.builtinGroups(T.filter(t => !t.second)); assert.strictEqual(g.reduce((a, c) => a + c.n, 0), 860); assert.strictEqual(new Set(g.map(c => c.cat)).size, g.length, 'a category stands in one place'); assert.deepStrictEqual(g.map(c => c.cat), g.map(c => c.cat).sort(L.catOrder), 'the order of a BoQ');
g.forEach(c => c.heads.forEach(h => h.special.concat(...h.rows.map(r => r.sizes)).forEach(t => assert.notStrictEqual(t.level, 1, 'a basic work is never folded: ' + t.title)))); assert.strictEqual(g.reduce((a, c) => a + c.heads.reduce((b, h) => b + h.special.length + h.rows.reduce((d, r) => d + 1 + r.sizes.length, 0), 0), 0), 860, 'nothing is lost');
assert.ok(g.find(c => c.cat === 'Roof cover and flashing').heads.find(h => h.name === 'Roof cover, EGA').rows.some(r => r.sizes.length > 30), 'the EGA sheets are one line with their sizes');
['stone hardcore', 'C-25 concrete below', 'C-25 concrete above', '8mm deformed bar', '20 cm thick Class', 'internal wall surface', 'emulsion paint to plastered walls'].forEach(x => assert.ok(T.some(t => t.level === 1 && t.name.indexOf(x) >= 0), 'basic: ' + x));
['VRF-1', 'Jacuzzi', 'floors 13 to 20', 'Grass roof'].forEach(x => assert.ok(T.filter(t => t.name.indexOf(x) >= 0).every(t => t.level === 3), 'special: ' + x));
const cats = ['My own'].concat([...new Set(T.map(t => t.cat))].reverse()).sort(L.catOrder); assert.deepStrictEqual(cats.slice(0, 5), ['Earth work by labour', 'Earth work by machine', 'Concrete', 'Formwork', 'Reinforcement']); assert.deepStrictEqual(cats.slice(-2), ['Demolition', 'My own']);
/* digging: hand work has no machine operator, machine work has one (jack hammers in hard rock) */
S.NAT_LIST.filter(t => /Excavation/.test(t.label) && /by (labour|equipment)/i.test(t.label)).forEach(t => { const op = Object.keys(t.crew).some(k => /Operator/.test(k)); assert.strictEqual(op, /by equipment/i.test(t.label), t.id + ' ' + t.label + ' ' + JSON.stringify(t.crew)); assert.strictEqual(Object.keys(t.eq || {}).length > 0, op, t.id + ' equipment'); });
console.log('library order ok');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 380, height: 800 } }), errors = []; pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => errors.push(e.message)); await pg.route(/^https?:/, r => r.abort()); await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    const press = x => pg.evaluate(q => { const e = [...document.querySelectorAll('button,[role=button],.boqrow')].find(z => z.offsetParent && z.textContent.includes(q)); if (!e) throw new Error('no button ' + q); e.click(); }, x);
    await pg.evaluate(s => localStorage.setItem('cpm.data.v1', JSON.stringify(s)), L.sanitizeState({ settings: { lang: 'en' }, projects: [{ id: 'p1', name: 'Site A', docOnly: true, design: L.newDesign([{ no: '1', desc: 'Concrete', unit: 'M3', qty: 5, rate: 0 }]) }] })); await pg.reload();
    await press('Design'); await press('Site A'); await pg.evaluate(() => document.querySelectorAll('.dzstep')[4].click()); await pg.waitForTimeout(200); await press(process.env.TAB || 'Library');
    const heads = () => pg.evaluate(() => [...document.querySelectorAll('.levhead')].map(e => e.textContent));
    assert.strictEqual((await heads()).length, 0); assert.ok(await pg.evaluate(() => document.querySelectorAll('.tplcat').length) === 30, 'closed at first'); await press('Roof cover and flashing'); await pg.waitForTimeout(100);
    let h = await heads(); assert.ok(h[0] === 'Roof cover, corrugated iron sheet' && h.includes('Gutter') === false && h.includes('Flashing'), h.join()); const count = () => pg.evaluate(() => document.querySelectorAll('.tplcat .boqrow').length); const n0 = await count(); await press('More sizes ('); assert.ok(await count() > n0, 'the other sizes come out');
    if (process.env.SHOT) await pg.evaluate(() => document.querySelector('.levhead').scrollIntoView({ block: 'center' })); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });

    const sel = pg.locator('select:visible'); await sel.filter({ hasText: 'Demolition' }).selectOption('Earth work by machine'); assert.deepStrictEqual(await heads(), ['Site clearing', 'Bulk excavation', 'Pit excavation', 'Trench excavation', 'Backfill', 'Cart away']);
    const all = await count(); await sel.filter({ hasText: 'Special works' }).selectOption('1'); assert.ok(await count() === 1 && all > 1, 'only the basic work');
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits the width'); assert.deepStrictEqual(errors, []); console.log('library order on the screen ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
