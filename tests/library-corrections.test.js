/* The corrected built-in analyses (2.121): figures, units, merged analyses, old links, and the size of one door in the picker. */
'use strict';
const assert = require('assert'), path = require('path'), L = require('../web/logic.js'), LB = require('../web/analysis-library.js'), T = L.builtinTemplates(LB);
const find = (re, u) => { const r = T.filter(t => re.test(t.name) && (!u || t.unit === u)); assert.strictEqual(r.length, 1, re + ' ' + (u || '') + ': ' + r.length); return r[0]; };
const qty = (t, re) => { const m = t.mats.filter(x => re.test(x.desc))[0]; assert.ok(m, t.name + ' has ' + re); return m.qty; };
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-4 * Math.max(1, b), (m || '') + ' ' + a + ' / ' + b);
/* hardcore: per m², and the same work per m³ for a BoQ that asks it so */
const h2 = find(/stone hardcore/, 'M²'), h3 = find(/stone hardcore/, 'M³');
near(h2.output, 18); near(qty(h2, /Basaltic/), 0.28); near(h3.output, 4.5); near(qty(h3, /Basaltic/), 1.12);
assert.ok(/Before: unit m3; output 6.5; Basaltic stone 1.32/.test(h2.note), 'the old figures stay readable: ' + h2.note);
/* figures */
[[/^Abujedid ceiling/, 13.2], [/6 cm thick eucalyptus purlin/, 74.64], [/^5 cm thick lean concrete C-5/, 120], [/^C-25 concrete above/, 8], [/^Formwork.*floor and roof slabs/, 8], [/f\) 20mm def/, 120], [/^Basaltic.*stone masonry below ground/, 2.6]].forEach(x => near(find(x[0]).output, x[1], String(x[0])));
near(qty(find(/^Formwork.*footing pads/), /^Timber/), 0.42); near(qty(find(/^Basaltic.*stone masonry below ground/), /^Cement/), 150);
const c25 = T.filter(t => /^C-25 concrete (below|above)|^C-25 Concrete \(Mechanical/i.test(t.name)); assert.strictEqual(c25.length, 6);
c25.forEach(t => assert.deepStrictEqual(['Cement', 'Sand', 'Aggregate', 'Water'].map(n => t.mats.filter(m => m.desc.indexOf(n) === 0)[0].qty), [360, 0.52, 0.79, 0.2], 'one C-25 mix: ' + t.name));
near(qty(find(/60 x 60 cm non slippery porcelain/), /^Cement/), 1.1);
assert.ok(!T.some(t => /asbestos/i.test(t.name) || t.mats.some(m => /asbestos/i.test(m.desc))));
/* materials follow the wording */
[[/22.5mm$|f22.5mm/, /3\/4"/], [/f40mm/, /1 1\/4"/], [/caps.*f110mm/, /110 mm/], [/6kg Dry Powder/, /powder 6 kg/], [/3x6mm/, /conductor 6 mm2/], [/16A\/1P, Waterproof/, /waterproof/], [/70 sq\.mm bare/, /70 mm2/]].forEach(x => { const r = T.filter(t => x[0].test(t.name)); assert.ok(r.length === 1 && r[0].mats.some(m => x[1].test(m.desc)), x[0] + ' ' + r.length); });
/* a second unit is the same work: cost per unit scales with it */
T.filter(t => t.second).forEach(t => { const o = T.filter(x => !x.second && x.name === t.name)[0], q = o.output / t.output; assert.notStrictEqual(L.unitKey(o.unit), L.unitKey(t.unit)); t.mats.forEach((m, i) => near(m.qty, o.mats[i].qty * q, t.name)); });
[/guard rail consisting/, /Staircase rails/, /fence/i].forEach(re => T.filter(t => re.test(t.name)).forEach(t => assert.ok(T.some(x => x.name === t.name && x.unit === 'M'), 'also per m: ' + t.name.slice(0, 50))));
/* units are written one way */
assert.deepStrictEqual([...new Set(T.map(t => t.unit))].sort(), ['KG', 'LS', 'M', 'M²', 'M³', 'Nº', 'Pt', 'SET'].sort());
/* every key of the library before this change still leads to an analysis, except the two of asbestos */
const lost = require('./library-keys-2.120.json').filter(k => !L.builtinByKey(T, k)); assert.strictEqual(lost.length, 2, 'old links: ' + lost);
/* old wordings find the joined analysis, inside, outside and ceiling plaster stay apart, a unit that does not fit is not taken */
let id = 1; const row = (desc, unit) => ({ id: id++, no: '', desc, unit, qty: 1, rate: 0 });
const match = (d, u) => { const it = row(d, u), m = L.matchTemplates([it], [], {}, [it], T)[0]; return m || null; };
assert.ok(/shear walls/.test(match('Provide and Fix 2.5cm thick wood/Metal Formwork d) To shear wall and In lift shaft', 'M²').tpl.name));
assert.ok(match('Apply three coats of Juton or equivalent emulsion paint to plastered ceilings.', 'M²').tpl.name === 'Three coats of plastic emulsion paint to plastered ceilings');
assert.ok(/internal wall/.test(match('Apply two coats of plaster in cement sand mortar 1:3 to internal walls', 'm2').tpl.name));
assert.ok(/external wall/.test(match('Apply two coats of plaster in cement sand mortar 1:3 to external walls', 'm2').tpl.name));
assert.strictEqual(match('25cm thick basaltic or equivalent stone hardcore', 'M²').tpl.unit, 'M²'); assert.strictEqual(match('25cm thick basaltic or equivalent stone hardcore', 'M3').tpl.unit, 'M³');
/* a door per piece: the size in the wording, one lock */
const d = match('Solid wooden door (best quality) 90 x 210 cm', 'No'); near(d.area, 1.89);
const an = L.analysisFromTemplate(d.tpl, 1, null, d.area); near(an.mats.filter(m => /door/.test(m.desc))[0].qty, 1.89); assert.ok(Math.abs(an.mats.filter(m => /lock/.test(m.desc))[0].qty - 1) < 0.01); near(an.output, 7 / 1.89);
assert.strictEqual(L.pieceArea(find(/^Solid wooden door/), row('Solid wooden door', 'No')), 0, 'no size, no guess');
/* an analysis already in a project is a copy: reading the project again changes nothing in it */
const old = { id: 'p1', name: 'A', boq: [row('Lean concrete', 'M²')], analyses: [{ itemId: 1, output: 300, apu: 'b1', mats: [{ desc: 'Cement', unit: 'KG', qty: 7.5, price: 15 }], labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 900 }] }] }; old.analyses[0].itemId = old.boq[0].id;
const p = L.sanitizeState({ projects: [old] }).projects[0].analyses[0]; assert.deepStrictEqual([p.output, p.mats[0].qty], [300, 7.5]);
console.log('library corrections ok');

let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED screens: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 380, height: 800 } }), errors = []; pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', x => x.accept()); await pg.route(/^https?:/, r => r.abort());
    await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    const press = x => pg.evaluate(q => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button,[role=button],.boqrow')].find(z => z.offsetParent && z.textContent.includes(q)); if (!e) throw new Error('no button ' + q + ' in ' + root.innerText?.slice(0, 600)); e.click(); }, x);
    const dz = L.newDesign([{ no: '1', desc: 'Solid wooden door (best quality)', unit: 'No', qty: 5, rate: 0 }]);
    await pg.evaluate(s => localStorage.setItem('cpm.data.v1', JSON.stringify(s)), L.sanitizeState({ settings: { lang: 'en' }, projects: [{ id: 'p1', name: 'Site A', docOnly: true, design: dz }] })); await pg.reload();
    await press('Design'); await press('Site A'); await pg.evaluate(() => document.querySelectorAll('.dzstep')[1].click()); await pg.waitForTimeout(200);
    await press('Solid wooden door'); await press('Rate from rate analysis library');
    assert.ok(await pg.locator('.piecesize').isVisible(), 'asks the size of one door');
    const first = () => pg.evaluate(() => [...document.querySelectorAll('.overlay.open')].pop().querySelector('.improw .detail').textContent);
    await pg.locator('.piecesize input').first().fill('0.9'); await pg.locator('.piecesize input').last().fill('2.1');
    const rowT = await pg.evaluate(() => [...document.querySelectorAll('.improw.col')].find(r => /Solid wooden door/.test(r.textContent)).textContent); assert.ok(/Nº · /.test(rowT) && !/another unit|different unit/i.test(rowT), rowT + ' / ' + await first());
    assert.ok(await pg.evaluate(() => { const m = [...document.querySelectorAll('.importmodal')].pop(); return m.scrollWidth <= m.clientWidth + 1; }), 'fits the width');
    if (process.env.SHOT) { await pg.waitForTimeout(700); await pg.screenshot({ path: process.env.SHOT }); }
    assert.deepStrictEqual(errors, []); console.log('library corrections on the screen ok');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
