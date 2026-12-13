/* The built-in analysis library: one spelling per labour trade and equipment, no exact duplicate analyses, no repeated line inside an analysis */
var assert = require('assert');
var LB = require('../web/analysis-library.js');
var J = JSON.stringify;
function key(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ''); }

(function () {
  var bad = ['dl', 'd/l', 'dailylabor', 'forman', 'gchief', 'ganglead', 'tiller', 'plaster', 'el', 'hostingequipment', 'scafolding', 'tools', 'tool'];
  var trades = {}, eq = {};
  LB.items.forEach(function (x) {
    (x.c || []).forEach(function (a) { trades[a[0]] = 1; });
    (x.e || []).forEach(function (a) { eq[a[0]] = 1; });
  });
  ['Daily Labour', 'Foreman', 'Gang Chief', 'Electrician', 'Tiler', 'Plasterer'].forEach(function (n) { assert.ok(trades[n], 'trade ' + n); });
  ['DL', 'D/L', 'Daily Labor', 'Forman', 'G.Chief', 'Gang Lead', 'Tiller', 'Plaster', 'EL', 'Ass.Carpenter', 'Carpenter Ass.'].forEach(function (n) { assert.ok(!trades[n], 'old trade spelling gone: ' + n); });
  ['Tools', 'Scaffolding', 'Welding Machine', 'Grinder'].forEach(function (n) { assert.ok(eq[n], 'equipment ' + n); });
  ['tools', 'Tool', 'Hand tools', 'scaffolding', 'scafolding', 'grinder', 'Weld. Mach.', 'Hosting Equipment'].forEach(function (n) { assert.ok(!eq[n], 'old equipment spelling gone: ' + n); });
  [trades, eq].forEach(function (set) { var seen = {}; Object.keys(set).forEach(function (n) { assert.ok(!seen[key(n)], 'same name twice: ' + n); seen[key(n)] = 1; }); });
})();

(function () {
  var seen = {};
  LB.items.forEach(function (x, i) {
    var k = J([x.n.toLowerCase(), x.u, x.o, x.c, x.e, x.m]);
    assert.ok(!seen[k], 'duplicate analysis #' + i + ': ' + x.n.slice(0, 50)); seen[k] = 1;
    ['c', 'e'].forEach(function (f) {
      var s = {};
      (x[f] || []).forEach(function (a) { var kk = a[0] + '|' + a[2]; assert.ok(!s[kk], 'repeated line in #' + i + ': ' + a[0]); s[kk] = 1; });
    });
    assert.ok(!/\s(m2|m²)$/i.test(x.n), 'unit left in the name: ' + x.n.slice(0, 50));
  });
})();
console.log('analysis library clean ok');

/* materials: one spelling and one unit per name, and the starter price list uses the same names */
(function () {
  var ST = require('../web/starter-lib.js'), names = {}, units = {};
  function ak(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  LB.items.forEach(function (x, i) {
    (x.m || []).forEach(function (m) {
      var k = m[3] || m[0];
      assert.ok(m[0] && m[1], 'material with no name or unit in #' + i + ': ' + J(m));
      (names[ak(k)] = names[ak(k)] || {})[k] = 1;
      (units[k] = units[k] || {})[m[1]] = 1;
    });
  });
  Object.keys(names).forEach(function (a) { assert.strictEqual(Object.keys(names[a]).length, 1, 'material spelled two ways: ' + Object.keys(names[a]).join(' | ')); });
  Object.keys(units).forEach(function (k) { assert.strictEqual(Object.keys(units[k]).length, 1, 'material in two units: ' + k + ' ' + Object.keys(units[k])); });
  assert.ok(names[ak('Cement - National PPC')] && !names[ak('Cement ppc')] && !names[ak('Cement(PPC)')], 'one cement PPC name');
  var lab = {}, eq = {};
  LB.items.forEach(function (x) { (x.c || []).forEach(function (a) { lab[a[0]] = 1; }); (x.e || []).forEach(function (a) { eq[a[0]] = 1; }); });
  Object.keys(lab).forEach(function (n) { assert.ok(ST.labour.indexOf(n) >= 0, 'starter list has trade ' + n); });
  Object.keys(eq).forEach(function (n) { assert.ok(ST.equipment.indexOf(n) >= 0, 'starter list has equipment ' + n); });
  ['DL', 'Forman', 'Tiller', 'Bar bender Ass.', 'Mixer', 'Driller'].forEach(function (n) { assert.ok(ST.labour.indexOf(n) < 0 && ST.equipment.indexOf(n) < 0, 'old name gone from the starter list: ' + n); });
  ST.materials.forEach(function (r) { if (names[ak(r[0])]) assert.ok(units[r[0]] && Object.keys(units[r[0]])[0] === r[2], 'starter unit matches the analysis unit: ' + r[0]); });
  var seen = {}; ST.materials.forEach(function (r) { assert.ok(!seen[ak(r[0])], 'starter material twice: ' + r[0]); seen[ak(r[0])] = 1; });
})();
console.log('analysis library materials ok');

/* gutters, copping, ridge and flashing: the sheet is 1 m wide, so a 33 cm item takes 1/3 m of sheet per m (plus the item's own laps) - one price per gauge serves every size */
(function () {
  var FR = { 25: 0.25, 33: 1 / 3, 40: 0.4, 50: 0.5, 67: 2 / 3, 100: 1 }, n = 0;
  LB.items.forEach(function (x) {
    var m = /(gutter|copping|roof ridge|flashing).*?(?:Development length|Deve\. Size)\s*(\d+)\s*cm/i.exec(x.n), g = /G-(28|30)/i.exec(x.n);
    if (!m || !g || x.s !== 'Specification BoQ') return;
    var a = x.m[0], laps = /flashing/i.test(m[1]) ? 1.05 : 1.02;
    assert.strictEqual(a[0], 'G-' + g[1] + ' G.I. sheet', 'one sheet name per gauge: ' + x.n.slice(0, 50));
    assert.ok(Math.abs(a[2] - FR[m[2]] * laps) < 0.0006, 'sheet per m scales with the width: ' + x.n.slice(0, 50) + ' ' + a[2]);
    n++;
  });
  assert.strictEqual(n, 25, 'gutter, copping, ridge and flashing items');
})();
console.log('analysis library sheet quantities ok');
