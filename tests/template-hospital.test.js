/* Run: node tests/template-hospital.test.js. The Primary hospital template is well formed and makes a BoQ. */
var assert = require('assert'), L = require('../web/logic.js'), H = require('../web/template-hospital.js').hospital;
var secIds = {}; H.sections.forEach(function (s) { secIds[s[0]] = 1; });
assert.strictEqual(H.sections.length, 9, 'one section per block');
var UNITS = { 'Nº': 1, 'M²': 1, 'M': 1, 'M³': 1, 'KG': 1 };
H.rows.forEach(function (r, i) {
  assert('inlgs'.indexOf(r[0]) >= 0 && r[0].length === 1 || r[0] === 'g', 'kind of row ' + i);
  assert(secIds[r[5]], 'section of row ' + i);
  if (r[0] === 'i') { assert(UNITS[r[3]], 'unit of row ' + i + ': ' + r[3]); assert(r[2].length > 3, 'description of row ' + i); }
  assert(!/\bditto\b/i.test(r[2]), 'Ditto written out in row ' + i + ': ' + r[2]);
});
var items = H.rows.filter(function (r) { return r[0] === 'i'; });
assert.strictEqual(items.length, 724, '724 items');
var rows = L.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i'; }) });
assert.strictEqual(rows.filter(function (i) { return i.unit; }).length, 724, 'every item reaches the BoQ');
assert(rows.every(function (i) { return !i.unit || i.qty === 0; }), 'quantities start empty');
var one = L.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i' && r[5] === 'gh'; }) });
assert(one.filter(function (i) { return i.unit; }).length > 50 && one.filter(function (i) { return i.unit; }).length < 120, 'a single block');
console.log('ok   hospital template');

/* work norm links: the clear matches carry their norm; the schedule uses it */
(function () {
  var N = require('../web/norms.js'), S = require('../web/schedule.js'), Lg = require('../web/logic.js'), H = require('../web/template-hospital.js').hospital;
  var ids = {}; N.NORMS.forEach(function (n) { ids[n.id] = 1; });
  var linked = H.rows.filter(function (r) { return r[0] === 'i' && r[7]; });
  assert.ok(linked.length > 400, 'most items are linked: ' + linked.length);
  linked.forEach(function (r) { assert(ids[r[7]], 'norm exists: ' + r[7]); });
  var qty = {}; H.rows.forEach(function (r, i) { if (r[0] === 'i') qty[i] = 10; });
  var rows = Lg.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i'; }), qty: qty });
  assert.strictEqual(rows.filter(function (i) { return i.norm; }).length, linked.length, 'norm kept on the BoQ items');
  var p = Lg.sanitizeProject({ name: 't', sched: {} }, 1); p.boq = rows;
  S.generate(p, { only: 'all', strategy: 'boq' });
  var bulk = rows.filter(function (i) { return /^bulk excavation in ordinary soil to a depth not exceeding 1000/i.test(i.desc); })[0];
  assert.strictEqual(bulk.norm, 'et003', 'bulk excavation is not site clearing');
  assert.strictEqual(p.sched.tasks[String(bulk.id)].tpl, 'et003', 'the schedule uses the linked norm');
  var joint = rows.filter(function (i) { return /chip wood expansion joint/i.test(i.desc); })[0];
  assert.ok(!joint.norm, 'an expansion joint is not a cable');
  console.log('ok   hospital norm links');
})();

/* the wording matcher alone (no explicit link) agrees with every curated link, and does not send these lines astray */
(function () {
  require('../web/norms.js'); var S = require('../web/schedule.js'), qty = {};
  H.rows.forEach(function (r, i) { if (r[0] === 'i') qty[i] = 10; });
  var rows = L.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i'; }), qty: qty });
  rows.forEach(function (i, x) { i.id = 900000 + x; });   // distinct ids whatever the clock does
  var gold = rows.map(function (i) { return i.norm || ''; }), ids = rows.map(function (i) { return i.id; });
  rows.forEach(function (i) { delete i.norm; });
  var p = L.sanitizeProject({ name: 't', sched: {} }, 1); p.boq = rows; S.generate(p, { only: 'all', strategy: 'boq' });
  var wrong = [];
  rows.forEach(function (i, x) { if (gold[x] && p.sched.tasks[String(ids[x])].tpl !== gold[x]) wrong.push(i.desc.slice(0, 50) + ' ' + gold[x] + ' got ' + p.sched.tasks[String(ids[x])].tpl); });
  assert.deepStrictEqual(wrong, [], 'wording matcher disagrees with the curated links');
  function tplOfDesc(re) { var k = rows.filter(function (i) { return re.test(i.desc); })[0]; return p.sched.tasks[String(k.id)].tpl; }
  assert.strictEqual(tplOfDesc(/chip wood expansion joint/i) === 'et115', false, 'an expansion joint is not asphalt compaction');
  console.log('ok   hospital wording matcher');
})();
