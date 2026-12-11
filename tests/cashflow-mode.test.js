/* Run: node tests/cashflow-mode.test.js   (no dependencies)
   The cost split of the cash flow can come from presets (default), from the rate analysis of each item, or from the analysis with its own overhead and profit. */
var assert = require('assert');
var L = require('../web/logic.js'), S = require('../web/schedule.js');
var n = 0;
function ok(name, fn) { try { fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } }
function near(a, b, tol, msg) { assert.ok(Math.abs(a - b) <= (tol || 0.01), (msg || '') + ' ' + a + ' vs ' + b); }

/* item 1: complete analysis (material 54, labour 45, equipment 450 per unit, overhead 10% + profit 10% of direct cost -> total 658.8)
   item 2: analysis with a missing price (falls back)   item 3: no analysis   item 4: concrete (a preset) with a complete analysis */
function project() {
  var p = L.sanitizeProject({ name: 'T', vat: 15, boqLines: 2, boq: [
    { id: 1, no: '1', desc: 'Excavation', unit: 'm3', qty: 100, rate: 658.8 },
    { id: 2, no: '2', desc: 'Backfill', unit: 'm3', qty: 50, rate: 200 },
    { id: 3, no: '3', desc: 'Pointing', unit: 'm2', qty: 10, rate: 100 },
    { id: 4, no: '4', desc: 'Concrete', unit: 'm3', qty: 10, rate: 1000 }] }, 1);
  p.analyses = [
    L.sanitizeAnalysis({ itemId: 1, output: 20, overhead: 0.1, profit: 0.1, mats: [{ desc: 'Pegs', unit: 'pc', qty: 0.5, price: 108 }],
      labs: [{ trade: 'Mason', no: 2, uf: 1, wage: 450 }], eqps: [{ name: 'Excavator', no: 1, uf: 1, rental: 9000 }] }),
    L.sanitizeAnalysis({ itemId: 2, output: 20, overhead: 0.1, profit: 0.1, mats: [{ desc: 'Soil', unit: 'm3', qty: 1, price: 0 }],
      labs: [{ trade: 'Mason', no: 2, uf: 1, wage: 450 }], eqps: [] }),
    L.sanitizeAnalysis({ itemId: 4, output: 10, overhead: 0.05, profit: 0.1, mats: [{ desc: 'Cement', unit: 'bag', qty: 7, price: 100 }],
      labs: [{ trade: 'Mason', no: 1, uf: 1, wage: 300 }], eqps: [] })];
  p.sched.tasks['4'] = { dur: 1, start: '', par: false, mp: {}, eq: {}, split: S.presetSplit(p.sched.cf, 'concrete') };   // a generated (not hand-typed) preset
  return p;
}
function sum(sp) { return sp.mat + sp.lab + sp.eq; }

ok('the default mode is presets and nothing changes', function () {
  var p = project();
  assert.strictEqual(p.sched.cf.mode, 'preset');
  var cf = S.cashflow(p), r = cf.rows[0];
  assert.deepStrictEqual([r.split.mat, r.split.lab, r.split.eq], p.sched.cf.defSplit, 'item 1 keeps the default split');
  assert.strictEqual(r.split.from, 'default');
  assert.strictEqual(cf.rows[3].split.from, 'preset');
  near(cf.totals.misc / cf.totals.amount * 100, 2, 0.001, 'misc stays 2% of the price');
  assert.strictEqual(cf.nAnalysis, 0);
});

ok('an unknown or missing mode is read as presets, the two others are kept', function () {
  assert.strictEqual(L.sanitizeSched({ cf: { mode: 'zzz' } }).cf.mode, 'preset');
  assert.strictEqual(L.sanitizeSched({}).cf.mode, 'preset');
  assert.strictEqual(L.sanitizeSched({ cf: { mode: 'an' } }).cf.mode, 'an');
  assert.strictEqual(L.sanitizeSched({ cf: { mode: 'full' } }).cf.mode, 'full');
});

ok('mode an: the analysis gives the material : labour : equipment ratio inside the project pool', function () {
  var p = project(); p.sched.cf.mode = 'an';
  var cf = S.cashflow(p), r = cf.rows[0], pool = S.poolOf(p.sched.cf);   // 83
  assert.strictEqual(r.split.from, 'analysis');
  near(sum(r.split), pool, 0.011, 'shares fill the pool');
  near(r.split.mat, 54 / 549 * pool, 0.02); near(r.split.lab, 45 / 549 * pool, 0.02); near(r.split.eq, 450 / 549 * pool, 0.02);
  near(r.misc / r.amount * 100, 2, 0.001, 'indirect share unchanged'); near(r.oh / r.amount * 100, 7.5, 0.001); near(r.profit / r.amount * 100, 7.5, 0.001);
  near(r.mat + r.lab + r.eq + r.misc + r.oh + r.profit, r.amount, 0.01, 'the parts add up to the amount');
});

ok('mode an: only the ratio is used, so a changed BoQ rate does not break the split', function () {
  var p = project(); p.sched.cf.mode = 'an'; p.boq[0].rate = 900;
  var r = S.cashflow(p).rows[0];
  near(r.split.eq, 450 / 549 * 83, 0.02);
  near(r.mat + r.lab + r.eq + r.misc + r.oh + r.profit, r.amount, 0.01);
});

ok('modes an and full fall back when the analysis is incomplete or missing', function () {
  ['an', 'full'].forEach(function (mode) {
    var p = project(); p.sched.cf.mode = mode;
    var cf = S.cashflow(p);
    assert.strictEqual(cf.rows[1].split.from, 'default', mode + ': a missing price falls back to the default');
    assert.strictEqual(cf.rows[2].split.from, 'default', mode + ': no analysis falls back to the default');
    assert.deepStrictEqual([cf.rows[1].split.mat, cf.rows[1].split.lab, cf.rows[1].split.eq], p.sched.cf.defSplit);
    assert.ok(!cf.rows[1].split.ind && !cf.rows[2].split.ind, mode + ': fallback rows keep the project indirect');
    assert.strictEqual(cf.nAnalysis, 2, mode + ': two of the four items come from analyses');
    assert.strictEqual(cf.nItems, 4);
    assert.strictEqual(cf.rows[1].split.why, 'incomplete'); assert.strictEqual(cf.rows[2].split.why, 'none');
    assert.strictEqual(cf.nIncomplete, 1, mode + ': one analysis is incomplete'); assert.strictEqual(cf.nNoAnalysis, 1, mode + ': one item has no analysis');
  });
});

ok('mode an replaces a generated preset, a split typed by hand always wins', function () {
  var p = project(); p.sched.cf.mode = 'an';
  var r4 = S.cashflow(p).rows[3];
  assert.strictEqual(r4.split.from, 'analysis', 'the generated concrete preset is replaced');
  near(r4.split.mat, 700 / 730 * 83, 0.02, 'concrete here: material 700, labour 30 per unit'); near(r4.split.lab, 30 / 730 * 83, 0.02);
  p.sched.tasks['4'].split = [10, 20, 53]; p.sched.tasks['4'].su = true;
  var h = S.cashflow(p).rows[3];
  assert.strictEqual(h.split.from, 'hand'); assert.deepStrictEqual([h.split.mat, h.split.lab, h.split.eq], [10, 20, 53]);
});

ok('mode full: the analysis also gives overhead and profit, miscellaneous is 0 on that line', function () {
  var p = project(); p.sched.cf.mode = 'full';
  var cf = S.cashflow(p), r = cf.rows[0];
  assert.strictEqual(r.split.from, 'analysis');
  near(r.ind.misc, 0, 0.0001); near(r.ind.oh, 10 / 120 * 100, 0.01, 'overhead 10% of cost = 8.33% of the price'); near(r.ind.profit, 10 / 120 * 100, 0.01);
  near(r.mat / r.amount * 100, 54 / 658.8 * 100, 0.02); near(r.eq / r.amount * 100, 450 / 658.8 * 100, 0.02);
  near(r.mat + r.lab + r.eq + r.misc + r.oh + r.profit, r.amount, 0.01, 'the parts add up to the amount');
  var r4 = cf.rows[3];   // overhead 5% and profit 10% of direct cost
  near(r4.ind.oh, 5 / 115 * 100, 0.01); near(r4.ind.profit, 10 / 115 * 100, 0.01);
  near(r4.mat + r4.lab + r4.eq + r4.misc + r4.oh + r4.profit, r4.amount, 0.01);
  var t = cf.totals;
  near(t.mat + t.lab + t.eq + t.misc + t.oh + t.profit, t.amount, 0.02, 'whole project adds up');
  var fb = cf.rows[1];   // fallback line keeps the project's own indirect percentages
  near(fb.misc / fb.amount * 100, 2, 0.001); near(fb.oh / fb.amount * 100, 7.5, 0.001);
});

ok('totals and shares add up in every mode', function () {
  ['preset', 'an', 'full'].forEach(function (mode) {
    var p = project(); p.sched.cf.mode = mode;
    var cfw = S.cashflow(p);
    near(cfw.direct + cfw.indirect, cfw.totals.amount, 0.02, mode + ' direct + indirect = amount');
    near(cfw.shares.mat + cfw.shares.lab + cfw.shares.eq + cfw.shares.misc + cfw.shares.oh + cfw.shares.profit, 1, 0.0001, mode + ' shares add up to 1');
  });
});

console.log(n + ' cash flow mode tests passed');
