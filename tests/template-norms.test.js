/* Run: node tests/template-norms.test.js. Items of the Building template that carry a work norm keep it in the new BoQ,
   and generating the schedule uses it instead of guessing from the wording. */
var assert = require('assert'), L = require('../web/logic.js'), S = require('../web/schedule.js'), N = require('../web/norms.js');
var T = require('../web/template-building.js').building;
var ids = {}; N.NORMS.forEach(function (n) { ids[n.id] = 1; });
var linked = T.rows.filter(function (r) { return r[0] === 'i' && r[7]; });
assert.strictEqual(linked.length, 75, '75 items are linked');
linked.forEach(function (r) { assert(ids[r[7]], 'norm exists: ' + r[7]); });
var qty = {}; T.rows.forEach(function (r, i) { if (r[0] === 'i') qty[i] = 10; });
var rows = L.boqFromTemplate(T, { items: T.rows.map(function (r) { return r[0] === 'i'; }), qty: qty });
assert.strictEqual(rows.filter(function (i) { return i.norm; }).length, 75, 'norm kept on the BoQ items');
var lean = rows.filter(function (i) { return /stone masonry foundation/i.test(i.desc) && i.norm; })[0];
assert(lean, 'the lean concrete sub-item (b) Stone Masonry Foundation) is linked');
assert.strictEqual(lean.norm, 'et012', 'linked to the lean concrete norm (the wording matcher would pick masonry)');
var p = L.sanitizeProject({ name: 't', sched: {} }, 1); p.boq = rows;
S.generate(p, { only: 'all', strategy: 'boq' });
assert.strictEqual(p.sched.tasks[String(lean.id)].tpl, 'et012', 'schedule uses the linked norm');
assert.strictEqual(L.sanitizeBoqItem({ id: 1, desc: 'x', unit: 'M2', qty: 1, norm: 'bad' }).norm, undefined, 'a wrong id is dropped');
console.log('ok   template norm links');
/* a project saved as your own template keeps the norm links */
var mine = L.userTemplateFromBoq(rows, 'My house', 'Items', 'House 1');
assert.strictEqual(mine.rows.filter(function (r) { return r[7]; }).length, 75, 'saved template keeps the 75 norm links');
var again = L.boqFromTemplate(mine, { items: mine.rows.map(function (r) { return r[0] === 'i'; }) });
assert.strictEqual(again.filter(function (i) { return i.norm; }).length, 75, 'a project made from it has them');
assert.strictEqual(L.sanitizeUserTemplate({ name: 'x', sections: [['s1', 'S', '']], rows: [['i', '1', 'a', 'M', 0, 's1', '', 'zzz'], ['n', '', 'n', '', 0, 's1', '', 'et001']] }).rows.filter(function (r) { return r[7]; }).length, 0, 'bad ids and non-items are dropped');
console.log('ok   user template keeps norm links');
