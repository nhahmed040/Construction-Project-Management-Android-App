/* Run: node tests/norm-rate.test.js. "Rates from norms": the norm of a BoQ item gives the output, crew and equipment of an analysis. */
global.window = global;
var assert = require('assert'), L = require('../web/logic.js'); require('../web/norms.js'); var S = require('../web/schedule.js');
var H = require('../web/template-hospital.js').hospital;
var rows = L.boqFromTemplate(H, { items: H.rows.map(function (r) { return r[0] === 'i'; }), blocks: true });
rows.forEach(function (r, i) { r.id = i + 1; });
var par = L.boqParents(rows), items = rows.filter(L.isItemRow), fit = 0;
items.forEach(function (it) {
  var n = S.normOf(it, par[it.id] || '');
  if (n && n.id && n.id !== 'general' && n.out > 0 && Object.keys(n.crew).length && L.normUnit(n.unit) === L.normUnit(it.unit)) fit++;
});
assert(fit > 600 && fit <= items.length, 'most hospital items have a usable norm: ' + fit + ' of ' + items.length);
/* an analysis built from a norm costs (crew wages + equipment rent) / output, and is incomplete until prices exist */
var it = items.filter(function (i) { return /^Bulk excavation in ordinary soil/.test(i.desc); })[0], n = S.normOf(it, par[it.id] || '');
var an = { id: 1, itemId: it.id, output: n.out, overhead: 0, profit: 0, mats: [], labs: [], eqps: [] };
Object.keys(n.crew).forEach(function (k) { an.labs.push({ id: an.labs.length + 1, trade: k, no: n.crew[k], uf: 1, wage: 200 }); });
Object.keys(n.eq).forEach(function (k) { an.eqps.push({ id: an.eqps.length + 1, name: k, no: n.eq[k], uf: 1, rental: 5000 }); });
var c = L.analysisCalc(L.sanitizeAnalysis(an));
var daily = an.labs.reduce(function (a, m) { return a + m.no * 200; }, 0) + an.eqps.reduce(function (a, m) { return a + m.no * 5000; }, 0);
assert(Math.abs(c.direct - daily / n.out) < 0.01, 'unit cost = daily crew and equipment cost / output');
an.labs[0].wage = 0; assert.strictEqual(L.analysisCalc(L.sanitizeAnalysis(an)).ok, false, 'a missing price shows as incomplete');
console.log('ok   rates from norms');
