/* One way of writing in the whole app (2.135): one word for one thing, one spelling of each unit. A word that is not used any more may stay only as an old name ("a" of an analysis, RENAMED). */
'use strict';
const assert = require('assert'), L = require('../web/logic.js'), S = require('../web/starter-lib.js'), LB = require('../web/analysis-library.js'), A = require('../web/area-list.js'), SC = require('../web/schedule.js');
const BAD = [[/\bH\.?\s?C\.\s?B\b|\bhollow (concrete )?block/i, 'HCB'], [/\bcopping/i, 'coping'], [/\bcills?\b/i, 'sill'], [/\bCIS\b|\bC\.\s?I\.\s?(S\b|sheet)|corrugated galvani[sz]ed iron/i, 'corrugated iron sheet'], [/\bdef\.? bars?\b|\bre-?bars?\b/i, 'deformed bar'],
  [/\bter{1,2}azo\b|\bterazzo\b/i, 'terrazzo'], [/\baluminum\b/i, 'aluminium'], [/\bporcyline\b/i, 'porcelain'], [/\bhelpers?\b/i, 'assistant'], [/[Øø]\s?\d|\bdiam\b\.?\s?\d/i, 'dia.'], [/\bdawn pipe|\bgung\b|\blabor\b|\bstair thread/i, 'the right spelling'], [/\bNº/, 'No']];
const clean = (where, s) => BAD.forEach(b => assert.ok(!b[0].test(s), where + ': write "' + b[1] + '" in "' + String(s).slice(0, 160) + '"'));
const strings = f => { const s = require('fs').readFileSync(__dirname + '/../web/' + f, 'utf8'), out = []; s.replace(/"((?:[^"\\]|\\.)*)"/g, (m) => { out.push(JSON.parse(m)); return m; }); return out; };
/* names */
S.materials.forEach(m => { clean('material', m[0]); assert.ok(!/\bdia\b|best quality|\(Type-|with lamps?\)?$|various/i.test(m[0]), 'material: only the size, no "dia": ' + m[0]); });
S.labour.concat(S.equipment).forEach(n => clean('trade or equipment', n));
LB.items.forEach(x => { clean('analysis', x.n); x.m.forEach(m => clean('line of an analysis', m[0])); });
['template-building.js', 'template-office.js', 'template-hospital.js', 'norms.js', 'norms-national.js'].forEach(f => strings(f).forEach(s => { if (/[ A-Z]/.test(s)) clean(f, s); }));
SC.TEMPLATES && SC.TEMPLATES.forEach(t => Object.keys(t.crew || {}).forEach(n => clean('crew of the schedule', n)));
assert.ok(!/\bHelper\b/.test(require('fs').readFileSync(__dirname + '/../web/schedule.js', 'utf8')), 'the schedule has assistants, no helper');
/* units: analyses and BoQs count in No, a price list sells in PCS */
const U = ['M', 'M²', 'M³', 'KG', 'QTL', 'TON', 'LIT', 'No', 'SET', 'PKT', 'KWH', 'LS'];
LB.items.forEach(x => { assert.ok(U.indexOf(x.u) >= 0, x.u + ' ' + x.n); if (x.v) assert.ok(U.indexOf(x.v[0]) >= 0, x.v[0]); x.m.forEach(m => assert.ok(U.indexOf(m[1]) >= 0, m[0] + ' ' + m[1])); });
S.materials.forEach(m => { assert.ok(/^(M|M²|M³|KG|QTL|TON|LIT|PCS|SET|PKT|KWH|SHEET|15 M³|4 M|ROLL \(100 M\))$/.test(m[1]), 'price unit of ' + m[0] + ': ' + m[1]); assert.ok(U.indexOf(m[2]) >= 0, 'analysis unit of ' + m[0] + ': ' + m[2]); });
assert.deepStrictEqual(['Nº', 'no.', 'Nr', 'pcs', 'sqm', 'm3', 'ml', 'kg'].map(L.normalizeUnit), ['No', 'No', 'No', 'PCS', 'M²', 'M³', 'M', 'KG']);
const m0 = L.sanitizeMat({ desc: 'X', pUnit: '15 m3', aUnit: 'm3' }), m1 = L.sanitizeMat({ desc: 'Y', pUnit: 'no', aUnit: 'pc' }); assert.deepStrictEqual([m0.pUnit, m0.aUnit, m1.pUnit, m1.aUnit], ['15 M³', 'M³', 'PCS', 'No']);
/* an older price list keeps its prices under the new names, and its old names are still found */
const lib = L.sanitizePriceLib({ materials: [{ id: 1, desc: 'Deformed bar dia 12 mm', pUnit: 'kg', price: 95 }, { id: 2, desc: 'G-28 CIS Roof Cover, Horse', pUnit: 'sheet', price: 900 }], labour: [{ id: 3, trade: 'Proofer', wage: 400 }], equipment: [{ id: 4, name: 'Driller', rental: 700 }] });
assert.deepStrictEqual([lib.materials[0].desc, lib.materials[1].desc, lib.materials[1].brand, lib.labour[0].trade, lib.equipment[0].name], ['Deformed bar 12 mm', 'Corrugated iron sheet G-28', 'Horse', 'Waterproofing Worker', 'Drilling Machine']);
assert.strictEqual(L.libFind(lib.materials, 'desc', 'Deformed bar dia 12 mm').price, 95); assert.strictEqual(L.libFind(lib.labour, 'trade', 'Proofer').wage, 400); assert.strictEqual(L.libFind(lib.equipment, 'name', 'Driller').rental, 700);
/* a price file made for the app before the change is still read line by line */
const pl = A.plan(lib, { lines: [{ name: 'RHS 30x30x2 mm', unit: 'm', price: 300, brand: '' }, { name: 'Hollow concrete block class C 20 cm', unit: 'pcs', price: 30, brand: '' }], labour: [{ name: 'Dozer Operator', wage: 900 }], equipment: [{ name: 'Concrete Mixer (350L)', rental: 2000 }] });
assert.deepStrictEqual(pl.rows.map(r => r.name + '|' + r.price), ['Square tube (RHS) 30x30x2 mm|300', 'HCB 20 cm, class C|30']); assert.deepStrictEqual([pl.labour[0].name, pl.equipment[0].name], ['Bulldozer Operator', 'Concrete Mixer 350 L']);
/* short titles: every analysis has one, short enough for a phone, and two analyses of one unit never share it */
const TP = L.builtinTemplates(LB), seen = {};
TP.forEach(t => { assert.ok(t.title, 'no short title: ' + t.name); clean('title', t.title); assert.ok(t.title.length <= 52, 'too long: ' + t.title); const k = t.title.toLowerCase() + '|' + t.unit; assert.ok(!seen[k], 'same title twice: ' + t.title + ' ' + t.unit); seen[k] = 1; });
const by = x => TP.filter(t => t.title === x)[0];
assert.ok(/8mm deformed bar$/.test(by('Deformed bar 8 mm').name)); assert.ok(/8 mm thick chipwood ceiling/.test(by('Chipwood ceiling 8 mm').name));
assert.ok(L.tplSearch(by('Chipwood ceiling 8 mm')).indexOf('chipwood ceiling 8 mm') >= 0 && L.tplSearch(by('Cart away by machine, excavated soil')).indexOf('engineers direction') >= 0, 'a search finds the title and the wording');
/* your own: the title is kept when the analysis is saved again, and without one the wording is shown */
{ const own = L.sanitizeTemplate({ name: 'A long wording', unit: 'M', title: 'Short', output: 1 }), again = L.stampTemplate(L.sanitizeTemplate({ name: 'A long wording', unit: 'M', output: 2 }), own, '2027-01-01', ''); assert.strictEqual(again.title, 'Short'); assert.strictEqual(L.tplTitle(L.sanitizeTemplate({ name: 'W', unit: 'M' })), 'W'); }
console.log('one name ok');
