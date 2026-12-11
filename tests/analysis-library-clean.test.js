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
