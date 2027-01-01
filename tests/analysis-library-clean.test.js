/* The built-in analysis library: one spelling per labour trade, equipment and material, every analysis in a work category, no look-alike analyses, no repeated line inside an analysis */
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
  assert.ok(Object.keys(names[ak('Cement - PPC')] || {}).join('|') === 'Cement - PPC', 'one cement PPC name');
  var lab = {}, eq = {};
  LB.items.forEach(function (x) { (x.c || []).forEach(function (a) { lab[a[0]] = 1; }); (x.e || []).forEach(function (a) { eq[a[0]] = 1; }); });
  Object.keys(lab).forEach(function (n) { assert.ok(ST.labour.indexOf(n) >= 0, 'starter list has trade ' + n); });
  Object.keys(eq).forEach(function (n) { assert.ok(ST.equipment.indexOf(n) >= 0, 'starter list has equipment ' + n); });
  ['DL', 'Forman', 'Tiller', 'Bar bender Ass.', 'Mixer'].forEach(function (n) { assert.ok(ST.labour.indexOf(n) < 0 && ST.equipment.indexOf(n) < 0, 'old name gone from the starter list: ' + n); });
  ST.materials.forEach(function (r) { if (names[ak(r[0])]) assert.ok(units[r[0]] && Object.keys(units[r[0]])[0] === r[2], 'starter unit matches the analysis unit: ' + r[0]); });
  var seen = {}; ST.materials.forEach(function (r) { assert.ok(!seen[ak(r[0])], 'starter material twice: ' + r[0]); seen[ak(r[0])] = 1; });
})();
console.log('analysis library materials ok');

/* gutters, copping, ridge and flashing: the sheet is 1 m wide, so a 33 cm item takes 1/3 m of sheet per m (plus the item's own laps) - one price per gauge serves every size */
(function () {
  var FR = { 25: 0.25, 33: 1 / 3, 40: 0.4, 50: 0.5, 67: 2 / 3, 100: 1 }, n = 0;
  LB.items.forEach(function (x) {
    var m = /(gutter|coping|roof ridge|flashing).*?(?:Development length|Deve\. Size)\s*(\d+)\s*cm/i.exec(x.n), g = /G-(28|30)/i.exec(x.n);
    if (!m || !g || x.s !== 'Specification BoQ') return;
    var a = x.m[0], laps = /flashing/i.test(m[1]) ? 1.05 : 1.02;
    assert.strictEqual(a[0], 'Flat galvanized sheet G-' + g[1] + ', 1 m wide', 'one sheet name per gauge: ' + x.n.slice(0, 50));
    assert.ok(Math.abs(a[2] - FR[m[2]] * laps) < 0.0006, 'sheet per m scales with the width: ' + x.n.slice(0, 50) + ' ' + a[2]);
    n++;
  });
  assert.strictEqual(n, 25, 'gutter, copping, ridge and flashing items');
})();
console.log('analysis library sheet quantities ok');

/* work categories: every analysis has one, the names are short and the dropdown order follows the chapters */
(function () {
  var cats = {};
  LB.items.forEach(function (x, i) {
    assert.ok(/^[A-F]\d (\S.*)$/.test(x.k || ''), 'category in #' + i + ': ' + x.n.slice(0, 50));
    assert.ok(x.k.length <= 40, 'category fits the template category field: ' + x.k);
    cats[x.k] = (cats[x.k] || 0) + 1;
  });
  var names = Object.keys(cats);
  assert.ok(names.length >= 15 && names.length <= 30, 'number of categories: ' + names.length);
  names.forEach(function (k) { if (!/^F/.test(k)) assert.ok(cats[k] >= 5, 'category with very few analyses: ' + k + ' ' + cats[k]); });
  /* spot checks: items that used to sit in the wrong category [wording, not this wording, category] */
  var want = [[/fire extinguisher/i, null, /^D1 /], [/switch|socket outlet/i, /recirculating pumps|water flow detectors|flow selector switch|kitchen hood/i, /^E1 /], [/down ?pipe/i, /light weight concrete/i, /^B3 /], [/gutter/i, null, /^B3 /], [/skirting/i, null, /^C4 /],
    [/\bgate valve/i, null, /^D1 /], [/\bwc\b|water closet/i, null, /^D1 /], [/hand wash basin/i, null, /^D1 /], [/\btreads?\b/i, /emergency exit steel staircase|balustrade/i, /^C4 /], [/\bmanhole/i, null, /^D2 /],
    [/formwork/i, /casts into|concrete curb|concrete gutter/i, /^A3 /], [/plastic (emulsion )?paint/i, /pipe/i, /^C5 /], [/ceiling/i, /paint|led linear|cable (tray|ladder)/i, /^B4 /], [/excavat/i, /pavement/i, /^A1 /], [/^(fixing \d|supply and fix \d+ ?mm thick clear)/i, null, /^B6 /]];
  want.forEach(function (w) {
    var hit = LB.items.filter(function (x) { return !/^(Demolishing|Dismantling) /.test(x.n) && w[0].test(x.n) && !(w[1] && w[1].test(x.n)); });
    assert.ok(hit.length, 'spot check has items: ' + w[0]);
    hit.forEach(function (x) { assert.ok(w[2].test(x.k), 'category of "' + x.n.slice(0, 60) + '" is ' + x.k + ', expected ' + w[2]); });
  });
})();
console.log('analysis library categories ok');

/* the same work item is not in the library twice under different words: two analyses with the same unit, output, crew, equipment and materials need names that differ in more than numbers/sizes */
(function () {
  function words(n) { return n.toLowerCase().replace(/[0-9]+([.,][0-9]+)?/g, ' ').replace(/\b(mm|cm|m|x|kg|no|deg|dia|type|class)\b/g, ' ').replace(/[^a-z]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  var allowed = [/^(Demolishing|Dismantling) /];   /* the source gives the same recipe for glazing 6 or 8 mm, riser or tread: kept as separate items, listed in the review sheet */
  var by = {};
  LB.items.forEach(function (x) { var k = J([x.u.toLowerCase(), x.o, x.c, x.e, (x.m || []).map(function (m) { return m.slice(0, 3); })]); (by[k] = by[k] || []).push(x); });
  Object.keys(by).forEach(function (k) {
    var a = by[k];
    for (var i = 0; i < a.length; i++) for (var j = i + 1; j < a.length; j++) {
      if (!a[i].x && !a[j].x) continue;   /* two template items are two lines of the BoQ */
      if (words(a[i].n) === words(a[j].n)) continue;
      if (allowed.some(function (re) { return re.test(a[i].n) && re.test(a[j].n); })) continue;
      assert.ok(false, 'same recipe, different words: "' + a[i].n.slice(0, 50) + '" and "' + a[j].n.slice(0, 50) + '"');
    }
  });
  LB.items.forEach(function (x, i) {
    var seen = {};
    (x.m || []).forEach(function (m) { var kk = m[0] + '|' + m[1]; assert.ok(!seen[kk], 'material line repeated in #' + i + ': ' + m[0]); seen[kk] = 1; });
  });
})();
console.log('analysis library look-alikes ok');

/* the starter price list is exactly the names the analyses use, in clean groups */
(function () {
  var ST = require('../web/starter-lib.js'), used = {}, lab = {}, eq = {};
  var GROUPS = ['Cement, sand and aggregate', 'Masonry and blocks', 'Steel and metal', 'Timber and boards', 'Roofing and rainwater', 'Doors, windows and ironmongery', 'Glass and aluminium', 'Paint and coatings', 'Finishing materials', 'Plumbing and sanitary', 'Electrical', 'Mechanical and HVAC', 'Other'];
  LB.items.forEach(function (x) { (x.m || []).forEach(function (m) { used[m[0]] = m[1]; }); (x.c || []).forEach(function (a) { lab[a[0]] = 1; }); (x.e || []).forEach(function (a) { eq[a[0]] = 1; }); });
  var inList = {}; ST.materials.forEach(function (r) { inList[r[0]] = r; });
  Object.keys(used).forEach(function (n) { assert.ok(inList[n], 'every material used by an analysis is in the starter list: ' + n); });
  ST.materials.forEach(function (r) { assert.ok(used[r[0]], 'starter material no analysis uses: ' + r[0]); assert.ok(GROUPS.indexOf(r[5]) >= 0, 'starter group of ' + r[0] + ': ' + r[5]); assert.ok(r[3] > 0, 'conversion of ' + r[0]); });
  /* a starter trade or equipment is used by an analysis or by the productivity norms (plant operators, road and specialist trades) */
  var NORMS = require('fs').readFileSync(__dirname + '/../web/norms.js', 'utf8') + require('fs').readFileSync(__dirname + '/../web/norms-national.js', 'utf8');
  ST.labour.forEach(function (n) { assert.ok(lab[n] || n === 'Equipment Operator II' /* a row of the price lists, for own analyses */ || NORMS.indexOf('"' + n + '"') >= 0, 'starter trade nobody uses: ' + n); });
  ST.equipment.forEach(function (n) { assert.ok(eq[n] || NORMS.indexOf('"' + n + '"') >= 0, 'starter equipment nobody uses: ' + n); });
  Object.keys(lab).forEach(function (n) { assert.ok(ST.labour.indexOf(n) >= 0, 'trade of an analysis missing in the starter list: ' + n); });
  Object.keys(eq).forEach(function (n) { assert.ok(ST.equipment.indexOf(n) >= 0, 'equipment of an analysis missing in the starter list: ' + n); });
  ['Plumber Helper', 'Electrician Helper', 'Painter I', 'Chiseler I', 'Cutter'].forEach(function (n) { assert.ok(!lab[n] && !eq[n], 'old name gone: ' + n); });
  /* one name per kind of material: no name with a different spelling of the same size, class or species */
  var low = {}; Object.keys(used).forEach(function (n) { var k = n.toLowerCase().replace(/[^a-z0-9]+/g, ''); assert.ok(!low[k], 'two spellings: ' + n + ' / ' + low[k]); low[k] = n; });
})();
console.log('analysis library starter list ok');
/* the price list's "Local name / brand" column survives an import */
(function () {
  var Lg = require('../web/logic.js');
  var got = Lg.priceLibFromSheets([{ rows: [['Code', 'Description', 'Price unit', 'List price', 'Analysis unit', 'Conversion', 'Local name / brand'], ['', 'Sand', 'm3', 900, 'm3', 1, 'Mieso']] }]);
  assert.strictEqual(got.materials.length, 1);
  assert.strictEqual(got.materials[0].local, 'Mieso');
})();
