/* The word list shared by the matching of a BoQ, the import of prices and the searches (2.137). */
'use strict';
const assert = require('assert'), W = require('../web/words.js'), L = require('../web/logic.js'), PM = require('../web/price-match.js'), S = require('../web/starter-lib.js'), T = L.builtinTemplates(require('../web/analysis-library.js'));
const same = (a, b) => assert.strictEqual(W.sizes(W.one(a)), W.sizes(W.one(b)), a + ' = ' + b), other = (a, b) => assert.notStrictEqual(W.sizes(W.one(a)), W.sizes(W.one(b)), a + ' is not ' + b);
same('H.C.B 15 cm', 'hollow concrete block 150mm'); same('chip wood', 'Chipwood'); same('Ply wood', 'plywood'); same('deformed bar 12 mm', 'Re-bar 12mm'); same('Ferro 12 mm', 'Deformed bar 12 mm'); same('C.I.S G-30', 'Corrugated galvanized iron sheet G-30'); same('cart away', 'Cartaway'); same('f110mm pipe', '110 mm pipe'); same('terazo copping', 'terrazzo coping');
other('class B', 'class C'); other('plain bar 8 mm', 'deformed bar 8 mm'); other('flat galvanized sheet G-28', 'corrugated iron sheet G-28'); other('HCB 15 cm', 'solid block 15 cm'); other('G-28', 'G-30');
/* no two lines of the built-in price list become one */
const seen = {}; S.materials.map(m => m[0]).concat(S.labour, S.equipment).forEach(n => { const k = W.one(n); assert.ok(!seen[k], n + ' / ' + seen[k]); seen[k] = n; });
/* searches */
const mats = q => S.materials.map(m => m[0]).filter(L.finder(q));
assert.deepStrictEqual(mats('hollow block 15'), ['HCB 15 cm, class A', 'HCB 15 cm, class B', 'HCB 15 cm, class C'].filter(n => S.materials.some(m => m[0] === n))); assert.deepStrictEqual(mats('hcb 150mm class b'), ['HCB 15 cm, class B']);
assert.deepStrictEqual(mats('torno'), ['Hinge']); assert.ok(mats('ferro 12').indexOf('Deformed bar 12 mm') >= 0); assert.ok(mats('morale').every(n => /^Zigba/.test(n)) && mats('morale').length > 1); assert.ok(mats('8 mm').indexOf('Deformed bar 8 mm') >= 0 && mats('8 mm').every(n => !/\b18 mm/.test(n))); assert.strictEqual(mats('').length, S.materials.length); assert.strictEqual(L.localOf('Deformed bar 12 mm'), 'Ferro, berga');
/* BoQ lines: [heading, line, unit, short title, sure] */
const match = (h, d, u) => { const rows = h ? [{ id: 1, no: '1', desc: h, unit: '' }, { id: 2, no: '', desc: d, unit: u }] : [{ id: 2, no: '1', desc: d, unit: u }]; return L.matchTemplates([rows[rows.length - 1]], [], {}, rows, T)[0] || null; };
const BAR = 'Steel Reinforcement bars according to structural drawing. Prices shall include cutting, bending, Tying wires and placing in position', HCBW = 'mm thick class B- HCB wall with the designed compressive strength capacity, bedded in cement mortar ratio (1:3), both sides left for plastering';
[[BAR, 'a) 8mm deformed bar', 'KG', 'Deformed bar 8 mm', 1], [BAR, 'b) Dia. 14 deformed', 'KG', 'Deformed bar 14 mm', 1], [BAR, 'c) ø 20 mm deformed bar', 'KG', 'Deformed bar 20 mm', 1],
  ['', '150' + HCBW, 'M²', 'HCB wall 15 cm, class B', 1], ['', '200' + HCBW, 'M²', 'HCB wall 20 cm, class B', 0], ['', 'Supply and fix 8 mm thick chip wood ceilings as per the engineers approval. Price shall include 40 x 50 mm Zigba wood battens with c/c spacing of 600 mm both ways, middle and corner list, and all other necessary accessories.', 'M²', 'Chipwood ceiling 8 mm', 0],
  ['Three coats of plastic paint', 'Plastic emulsion To Chip wood ceiling surface', 'M²', 'Plastic paint, 3 coats, chipwood ceiling', 0]].forEach(x => { const m = match(x[0], x[1], x[2]); assert.ok(m, 'no match: ' + x[1]); assert.strictEqual(m.tpl.title, x[3]); if (x[4]) assert.ok(m.confident, 'sure: ' + x[1]); });
{ const m = match('', 'Class B 20 cm thick HCB wall', 'M²'); assert.ok(!m || !/class C/.test(m.tpl.title), 'class B never takes class C'); const k = match('Supply and fix stainless Steel Kitchen Sink with cold and hot water mixing tap', 'Size: 1000 x 500 mm', 'No'); assert.ok(!k || !k.confident, 'a size alone is not sure'); }
/* an imported price list */
const lib = L.sanitizePriceLib({ materials: S.materials.map(r => ({ desc: r[0], pUnit: r[1], aUnit: r[2], conv: r[3] })) }), to = (d, u) => { const e = PM.findSame('materials', { desc: d, pUnit: u }, lib.materials); return e && e.desc; };
assert.strictEqual(to('Chip wood 8mm', 'm2'), 'Chipwood 8 mm'); assert.strictEqual(to('Ferro 12 mm', 'kg'), 'Deformed bar 12 mm'); assert.strictEqual(to('H.C.B 20cm class C', 'pcs'), 'HCB 20 cm, class C'); assert.strictEqual(L.libFind(lib.materials, 'desc', 'Chip wood 8 mm').desc, 'Chipwood 8 mm');
console.log('one word list ok');
