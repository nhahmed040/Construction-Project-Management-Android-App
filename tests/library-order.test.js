/* The order of the built-in library (basic, common, special) and the digging crews of the national norms. */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), S = require('../web/schedule.js'), LB = require('../web/analysis-library.js'), T = L.builtinTemplates(LB);
const n = [1, 2, 3].map(l => T.filter(t => t.level === l).length); assert.ok(n[0] > 90 && n[0] < 150 && n[1] > n[0] && n[2] > n[0], 'sizes ' + n);
const o = L.builtinOrder(T); assert.strictEqual(o.length, T.length); assert.ok(o.every((t, i) => !i || o[i - 1].level <= t.level), 'basic first'); assert.strictEqual(o[0].name, 'Site clearing and removing of the top 20 cm thick soil');
['stone hardcore', 'C-25 concrete below', 'C-25 concrete above', '8mm deformed bar', '20 cm thick Class', 'internal wall surface', 'emulsion paint to plastered walls'].forEach(x => assert.ok(T.some(t => t.level === 1 && t.name.indexOf(x) >= 0), 'basic: ' + x));
['VRF-1', 'Jacuzzi', 'floors 13 to 20', 'Grass roof'].forEach(x => assert.ok(T.filter(t => t.name.indexOf(x) >= 0).every(t => t.level === 3), 'special: ' + x));
const cats = [...new Set(T.map(t => t.cat))].concat('My own').sort(L.catOrder); assert.deepStrictEqual(cats.slice(0, 3), ['A. Demolition', 'A. Excavation & Earth Work', 'A. Concrete Work']); assert.strictEqual(cats[cats.length - 1], 'My own'); assert.strictEqual(cats[cats.length - 2], 'External Work & Drainage', 'every category has its place');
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
    let h = await heads(); assert.ok(h.length > 10 && h.slice(0, 10).every(x => /^Basic works/.test(x)) && /Excavation/.test(h[0]), 'opens with the basic works: ' + h.slice(0, 3));
    if (process.env.SHOT) await pg.evaluate(() => document.querySelector('.levhead').scrollIntoView({ block: 'center' })); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });
    assert.ok(await pg.evaluate(() => /\d+ more\. Search or choose/.test(document.body.innerText)), 'says that there are more');
    const sel = pg.locator('select:visible'); await sel.filter({ hasText: 'A. Demolition' }).selectOption('A. Excavation & Earth Work'); assert.deepStrictEqual(await heads(), ['Basic works', 'Common works', 'Special works']);
    await sel.filter({ hasText: 'Special works' }).selectOption('3'); assert.deepStrictEqual(await heads(), ['Special works']);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits the width'); assert.deepStrictEqual(errors, []); console.log('library order on the screen ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
