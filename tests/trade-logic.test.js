/* Run: node tests/trade-logic.test.js   (no dependencies, same style as tests/schedule.test.js)
   Checks the construction sequence the trade logic produces. Each test builds a small BoQ, generates the schedule with
   strategy 'trade' and looks at which tasks each task is linked to (its predecessors).
   Written against main (7d1912a) and NOT run: tests 1 to 6 are expected to FAIL on main and pass once the edits in
   trade-logic-changes.md are applied. Test 7 should pass before and after. */
var assert = require('assert');
var L = require('../web/logic.js'), S = require('../web/schedule.js');
var n = 0;
function ok(name, fn) { try { fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } }

/* rows: ['A. GROUP NAME', 'g'] or [description, unit, quantity]. Task id = position in the list, starting at 1. */
function build(rows, prod) {
  var items = rows.map(function (r, i) {
    return r[1] === 'g' ? { id: i + 1, kind: 'group', desc: r[0] } : { id: i + 1, desc: r[0], unit: r[1], qty: r[2], rate: 10 };
  });
  var q = L.sanitizeProject({ name: 'T', startDate: '2026-12-01', boqLines: 2, boq: items }, 1);
  if (prod) q.sched.prod = L.sanitizeProd(prod);
  S.generate(q, { strategy: 'trade' });
  return q;
}
function idOf(rows, prefix) {
  for (var i = 0; i < rows.length; i++) if (rows[i][0].indexOf(prefix) === 0) return String(i + 1);
  throw new Error('no row starting with: ' + prefix);
}
function preds(q, id) { return ((q.sched.tasks[String(id)] || {}).pred || []).map(function (x) { return String(x.id); }); }

var WALL = ['Hollow concrete block wall 20 cm', 'M²', 300];

ok('1. plaster waits for conduits and pipes buried in the walls', function () {
  var rows = [WALL, ['Electrical conduit 20mm embedded in walls', 'M', 400], ['Plastering of internal walls', 'M²', 500]];
  var q = build(rows);
  assert.ok(preds(q, idOf(rows, 'Plastering')).indexOf(idOf(rows, 'Electrical conduit')) >= 0, 'plaster is not linked to the conduit task');
});

ok('2. ceiling waits for first-fix above it, and ceiling paint waits for the ceiling', function () {
  var rows = [WALL, ['Electrical conduit 20mm embedded in walls', 'M', 400], ['Plastering of internal walls', 'M²', 500],
    ['Gypsum board ceiling', 'M²', 200], ['Paint to ceiling', 'M²', 200]];
  var q = build(rows);
  assert.ok(preds(q, idOf(rows, 'Gypsum board')).indexOf(idOf(rows, 'Electrical conduit')) >= 0, 'ceiling is not linked to the conduit task');
  assert.ok(preds(q, idOf(rows, 'Paint to ceiling')).indexOf(idOf(rows, 'Gypsum board')) >= 0, 'ceiling paint is not linked to the ceiling');
});

ok('3. floor tiling waits for waterproofing', function () {
  var rows = [WALL, ['Bituminous waterproofing to slab', 'M²', 100], ['Ceramic tiles for floor', 'M²', 300]];
  var q = build(rows);
  assert.ok(preds(q, idOf(rows, 'Ceramic tiles')).indexOf(idOf(rows, 'Bituminous')) >= 0, 'tiling is not linked to waterproofing');
});

ok('4. ground slab waits for hardcore and termite treatment', function () {
  var rows = [['A. SUB- STRUCTURE', 'g'], ['Bulk excavation in ordinary soil depth not exceeding 1000mm', 'M³', 100], ['Hardcore filling 200mm thick', 'M³', 40],
    ['Anti-termite treatment to foundation', 'M²', 200], ['10cm thick reinforced concrete floor slab class C-20', 'M²', 200]];
  var q = build(rows), p = preds(q, idOf(rows, '10cm thick'));
  assert.ok(p.indexOf(idOf(rows, 'Hardcore')) >= 0, 'slab is not linked to the hardcore');
  assert.ok(p.indexOf(idOf(rows, 'Anti-termite')) >= 0, 'slab is not linked to the termite treatment');
});

ok('5. the parallel setting gives each top-level group its own concrete ladder', function () {
  var rows = [['A. BLOCK A', 'g'], ['Reinforced concrete C-25 for footing', 'M³', 20], ['B. BLOCK B', 'g'], ['Reinforced concrete C-25 for footing', 'M³', 20]];
  var a = '2', b = '4';
  assert.ok(preds(build(rows, { parallel: false }), b).indexOf(a) >= 0, 'one crew: block B follows block A');
  assert.strictEqual(preds(build(rows, { parallel: true }), b).indexOf(a), -1, 'own crew: block B must not wait for block A');
});

ok('6. the word "craftsmanship" does not turn an elevation column into a footing column', function () {
  var rows = [['A. BUILDING', 'g'], ['Reinforced concrete C-25 in grade beam', 'M³', 14], ['Reinforced concrete C-25 in elevation column, good craftsmanship', 'M³', 5]];
  var q = build(rows);
  assert.ok(preds(q, '3').indexOf('2') >= 0, 'the column must come after the grade beam');
});

ok('7. a mixed BoQ makes no loops and gets a finish date', function () {
  var rows = [['A. BUILDING', 'g'], ['Site clearing and removing the top 20 cm thick soil', 'M²', 300], ['Bulk excavation in ordinary soil depth not exceeding 1000mm', 'M³', 100],
    ['Hardcore filling 200mm thick', 'M³', 40], ['Anti-termite treatment to foundation', 'M²', 200], ['10cm thick reinforced concrete floor slab class C-20', 'M²', 200],
    WALL, ['Electrical conduit 20mm embedded in walls', 'M', 400], ['Plastering of internal walls', 'M²', 500], ['Bituminous waterproofing to slab', 'M²', 100],
    ['Ceramic tiles for floor', 'M²', 300], ['Gypsum board ceiling', 'M²', 200], ['Paint to ceiling', 'M²', 200], ['Final site cleaning', 'LS', 1]];
  var sc = S.compute(build(rows));
  assert.strictEqual(sc.cycles.length, 0, 'loops: ' + sc.cycles.join(','));
  assert.ok(sc.fd != null && sc.count >= 12);
});

ok('8. any order of a mixed BoQ, with one crew or one per group, never makes a loop', function () {
  var base = [['Site clearing and removing the top 20 cm thick soil', 'M²', 300], ['Bulk excavation in ordinary soil depth not exceeding 1000mm', 'M³', 100],
    ['Hardcore filling 200mm thick', 'M³', 40], ['Anti-termite treatment to foundation', 'M²', 200], ['10cm thick reinforced concrete floor slab class C-20', 'M²', 200],
    ['Reinforced concrete C-25 for footing', 'M³', 20], ['Reinforced concrete C-25 in grade beam', 'M³', 14], ['Reinforced concrete C-25 in elevation column', 'M³', 5],
    WALL, ['Electrical conduit 20mm embedded in walls', 'M', 400], ['Plumbing pipe 50mm embedded in walls', 'M', 100], ['Plastering of internal walls', 'M²', 500],
    ['Bituminous waterproofing to slab', 'M²', 100], ['Ceramic tiles for floor', 'M²', 300], ['Gypsum board ceiling', 'M²', 200], ['Paint to ceiling', 'M²', 200],
    ['Paint to internal walls', 'M²', 500], ['Final site cleaning', 'LS', 1]];
  var seed = 7;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  for (var run = 0; run < 60; run++) {
    var rows = base.slice().sort(function () { return rnd() - 0.5; });
    if (run % 2) rows = [['A. BLOCK A', 'g']].concat(rows.slice(0, 9), [['B. BLOCK B', 'g']], rows.slice(9));
    var sc = S.compute(build(rows, { parallel: run % 3 === 0 }));
    assert.strictEqual(sc.cycles.length, 0, 'loop in run ' + run + ': ' + sc.cycles.join(','));
  }
});

console.log(n + ' passed');
