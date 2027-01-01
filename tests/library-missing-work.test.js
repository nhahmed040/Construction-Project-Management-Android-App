/* Works added in 2.122: demolition, machine digging, steel, pipes, split AC, CS-167 versions; and that they do not take the place of the ordinary analyses. */
'use strict';
const assert = require('assert'), L = require('../web/logic.js'), T = L.builtinTemplates(require('../web/analysis-library.js'));
const get = (n, u) => { const r = T.filter(t => t.name === n && (!u || t.unit === u)); assert.strictEqual(r.length, 1, n + ': ' + r.length); return r[0]; };
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-3 * Math.max(1, b), (m || '') + ' ' + a + ' / ' + b);
const dem = T.filter(t => t.cat === 'Demolition' && !t.second); assert.strictEqual(dem.length, 49);   // 50 rows of the manual; wooden and gypsum wall have the same figures: one analysis
assert.ok(dem.every(t => t.labs.length > 1 && t.output > 0 && !t.mats.length));
near(get('Demolishing 10 cm thick HCB wall, floors 8 to 12').output, 72); near(get('Demolishing 25 cm thick hardcore', 'M³').output, 12);
near(get('Demolishing marble stair tread 30x120x3 cm, up to floor 3', 'M').output, 14.4);
const mac = T.filter(t => /by machine/.test(t.name)); assert.strictEqual(mac.length, 28); assert.ok(mac.every(t => (t.unit === "M³" || /clearing/.test(t.name)) && t.eqps.length)); assert.ok(!T.some(t => t.labs.some(c => / Operator/.test(c.trade) && !/^(Equipment Operator I|Mixer Operator|Vibrator Operator)$/.test(c.trade))), 'one trade for the machine operators');
near(get('Bulk excavation in ordinary soil by machine (excavator), not exceeding 1.5 m deep').output, 258.6);
[32, 40, 50, 63].forEach(d => assert.ok(T.some(t => t.name.indexOf('PPR pipe PN20 ' + d + ' mm') === 0))); [25, 32, 40, 50, 63].forEach(d => assert.ok(T.some(t => t.name.indexOf('HDPE pipe ' + d + ' mm') === 0)));
assert.strictEqual(T.filter(t => /split air conditioner/.test(t.name)).length, 4);
assert.ok(!T.some(t => t.mats.some(m => /bar dia (18|22|25|28|32) mm/.test(m.desc))), 'no bars the user left out');
let id = 1; const match = (d, u) => { const it = { id: id++, no: '', desc: d, unit: u, qty: 1, rate: 0 }; const m = L.matchTemplates([it], [], {}, [it], T)[0]; return m ? m.tpl.name : ''; };
[['Demolish existing 15cm thick HCB wall', 'M2', /^Demolishing 15 cm/], ['Dismantling of existing CIS roof', 'M2', /^Demolishing.*roof cover/], ['20cm thick HCB wall bedded in cement mortar', 'M2', /^(?!Demol)/], ['G-32 CIS roof cover', 'M2', /^(?!Demol)/], ['Abujedid ceiling', 'M2', /^Abujedid/],
  ['Bulk excavation in ordinary soil to a depth of 1500 mm', 'M3', /^Bulk(?!.*machine)/], ['Bulk excavation in ordinary soil by machine not exceeding 1.5 m deep', 'M3', /by machine.*not exceeding 1\.5/], ['Pit excavation in soft rock by excavator over 1.5m but not exceeding 3m', 'M3', /^Pit.*soft rock by machine.*over 1\.5/],
  ['PPR pipe 40 mm for cold water', 'ML', /^PPR pipe PN20 40 mm/], ['HDPE pipe 63mm', 'ML', /^HDPE pipe 63/], ['Wall split air conditioner 12000 BTU', 'No', /12000 BTU/], ['Split AC wall type 24,000 BTU', 'No', /24000 BTU/], ['RHS steel columns', 'KG', /^Steel columns of RHS/], ['RHS steel trusses', 'KG', /^Steel members of RHS/],
  ['Pointing in cement mortar (1:3) to external stone masonry wall', 'M2', /1:3/], ['Pointing in cement mortar (1:2) to stone masonry wall', 'M2', /1:2/]].forEach(x => { const n = match(x[0], x[1]); assert.ok(n && x[2].test(n), x[0] + ' => ' + n); });
console.log('library missing work ok');
