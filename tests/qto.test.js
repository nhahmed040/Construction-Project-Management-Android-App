/* Run: node tests/qto.test.js */
var assert=require('assert');global.window={};global.localStorage={getItem:function(k){return k==='cpm.qto.v1.p'?'[{"itemId":"A","qty":12},{"itemId":"A","qty":-2},{"itemId":"B","qty":4},{"itemId":"C","qty":"bad"},{"itemId":null,"qty":7},{"qty":2}]':null;}};require('../web/qto.js');var Q=window.CPQTO,n=0;function ok(name,fn){fn();n++;console.log('ok   '+name);}
ok('unit aliases identify dimensions',function(){assert.strictEqual(Q.modeForUnit('m²'),'Area');assert.strictEqual(Q.modeForUnit('sqm'),'Area');assert.strictEqual(Q.modeForUnit('m^3'),'Volume');assert.strictEqual(Q.modeForUnit('CBM'),'Volume');assert.strictEqual(Q.modeForUnit('metres'),'Length');assert.strictEqual(Q.modeForUnit('pcs'),'Pieces');assert.strictEqual(Q.modeForUnit('kg'),'Weight');});
ok('unit alias compatibility is canonical',function(){assert.ok(Q.unitsCompatible('m²','sqm'));assert.ok(Q.unitsCompatible('m³','CBM'));assert.ok(!Q.unitsCompatible('m','m²'));assert.ok(!Q.unitsCompatible('kg','pcs'));assert.ok(!Q.unitsCompatible('unknown','unknown'));});
ok('record aggregation ignores invalid quantities and sums signed quantities',function(){var P={id:'p',takeoff:[{itemId:'A',qty:12},{itemId:'A',qty:-2},{itemId:'B',qty:4},{itemId:'C',qty:'bad'},{itemId:null,qty:7},{qty:2}]};assert.strictEqual(Q.totals(P)['A'],10);assert.strictEqual(Q.totals(P)['B'],4);});
ok('BoQ lookup returns zero for missing item',function(){assert.strictEqual(Q.totalFor({id:'p'},{id:'Z'}),0);});
ok('project isolation uses distinct project keys',function(){assert.strictEqual(Q.recordsFor({id:'other'}).length,0);assert.strictEqual(Q.totalFor({id:'other'},{id:'A'}),0);});
ok('large-register aggregation remains correct',function(){var data=[];for(var i=0;i<10000;i++)data.push({itemId:'X'+(i%100),qty:1});var m=Q.totals({id:'stress',takeoff:data});assert.strictEqual(m.X0,100);assert.strictEqual(m.X99,100);assert.strictEqual(Object.keys(m).length,100);});
console.log(n+' QTO checks passed');

/* Excel take-off sheet in the layout of the Waajjira Maallaqaa "Take Off Sheet" */
(function () {
  var X = require('../web/xlsx.js'), QX = require('../web/qto-excel.js');
  var p = { name: 'P', location: 'L', client: 'C', boq: [{ id: 3, no: '1.1', desc: 'Clearing', unit: 'M²' }, { id: 5, no: '1.7', desc: 'Cart away', unit: 'M³' }] };
  var recs = [
    { itemId: '3', type: 'Area', L: 18, W: 10, N: 1, qty: 180, unit: 'm²', boqUnit: 'M²', note: 'whole site', date: '2026-12-01', name: 'A' },
    { itemId: '5', type: 'Volume', L: 1, W: 2, H: 3, N: 2, qty: 12, unit: 'm³', boqUnit: 'M³' },
    { itemId: '5', type: 'Volume', L: 1, W: 1, H: 1, N: 1, qty: -1, deduction: true, unit: 'm³', boqUnit: 'M³' }];
  var sh = QX.sheet(p, recs), flat = [];
  sh.rows.forEach(function (r, i) { r.forEach(function (c, j) { if (c && typeof c === 'object' && c.f) flat.push({ ref: String.fromCharCode(65 + j) + (i + 1), f: c.f, v: c.v }); }); });
  assert.deepStrictEqual(flat.map(function (x) { return x.v; }), [180, 12, -1, 11], 'results and totals');
  assert.ok(/^B\d+\*C\d+\*C\d+$/.test(flat[0].f) && /^-\(B\d+\*C\d+\*C\d+\*C\d+\)$/.test(flat[2].f) && /^SUM\(D\d+:D\d+\)$/.test(flat[3].f), 'live formulas');
  assert.strictEqual(sh.printTitles[1], 6); assert.strictEqual(sh.freezeRows, 6);
  var bytes = X.build({ sheets: [sh] }); assert.ok(bytes[0] === 0x50 && bytes[1] === 0x4b);
  console.log('ok   take-off Excel sheet: formulas, totals, header');
})();

/* certificate workbook: Take Off Sheet tab, current executed quantity points at its total */
(function () {
  var L = require('../web/logic.js'), E = require('../web/excel.js');
  var p = L.sanitizeProject({ name: 'C', boqLines: 2, contractSum: 1000, vat: 15, boq: [
    { id: 1, no: '1', desc: 'Concrete', unit: 'M³', qty: 10, rate: 100, done: 6 }, { id: 2, no: '2', desc: 'Block', unit: 'M²', qty: 50, rate: 10, done: 5 }],
    certs: [{ id: 11, no: 'IPC-1', date: '2026-12-01', gross: 1, snap: { 1: 0, 2: 5 } }, { id: 12, no: 'IPC-2', date: '2026-12-20', gross: 1, snap: { 1: 6, 2: 5 } }],
    takeoff: [{ id: 5, itemId: '1', itemNo: '1', desc: 'Concrete', unit: 'm³', boqUnit: 'M³', type: 'Volume', L: 2, W: 1, H: 1, N: 3, qty: 6, date: '2026-12-10' },
      { id: 6, itemId: '2', itemNo: '2', desc: 'Block', unit: 'm²', boqUnit: 'M²', type: 'Area', L: 1, W: 1, N: 5, qty: 5, date: '2026-11-30' }] }, 1);
  var wb = E.certificateWorkbook(p, 12), names = wb.sheets.map(function (s) { return s.name; });
  assert.ok(names.indexOf('Take Off Sheet') >= 0, 'sheet is in the certificate workbook');
  var boq = wb.sheets.filter(function (s) { return s.name === 'BOQ'; })[0], cur = {};
  boq.rows.forEach(function (r) { if (r && r[0] && r[0].v === '1') cur.a = r[7]; if (r && r[0] && r[0].v === '2') cur.b = r[7]; });
  assert.ok(cur.a && /^'Take Off Sheet'!D\d+$/.test(cur.a.f) && cur.a.v === 6, 'current work of item 1 points at the take-off total: ' + JSON.stringify(cur.a));
  assert.ok(!cur.b || !cur.b.f, 'item 2 had no work in this certificate: no link');
  var wb1 = E.certificateWorkbook(p, 11), tk1 = wb1.sheets.filter(function (s) { return s.name === 'Take Off Sheet'; })[0];
  var seen = JSON.stringify(tk1.rows); assert.ok(seen.indexOf('Concrete') < 0 && seen.indexOf('Block') >= 0, 'only measurements up to the certificate date');
  var bw = E.boqWorkbook(p), bn = bw.sheets.map(function (s) { return s.name; });
  assert.deepStrictEqual(bn, ['Summary', 'BOQ', 'Take Off Sheet'], 'Summary+BOQ export carries the whole take-off sheet: ' + bn);
  var bq = bw.sheets[1], widest = 0, hdr = JSON.stringify(bq.rows);
  bq.rows.forEach(function (r) { if (r) widest = Math.max(widest, r.length); });
  assert.strictEqual(widest, 6, 'BOQ stops at the Amount column'); assert.ok(hdr.indexOf('Previous') < 0 && hdr.indexOf('Current') < 0 && hdr.indexOf('To Date') < 0, 'no payment columns');
  assert.ok(JSON.stringify(bw.sheets[0].rows).indexOf('Previous') < 0, 'Summary has no payment columns');
  assert.ok(JSON.stringify(bw.sheets[2].rows).indexOf('Concrete') >= 0 && JSON.stringify(bw.sheets[2].rows).indexOf('Block') >= 0, 'all measurements, not one payment');
  console.log('ok   certificate workbook: take-off sheet and linked current quantities');
})();

/* "From another BoQ item" lines: cartaway = 0.2 × clearing + bulk + pit + trench, live in Excel */
(function () {
  var L = require('../web/logic.js'), QX = require('../web/qto-excel.js'), X = require('../web/xlsx.js');
  var p = L.sanitizeProject({ name: 'R', boqLines: 2, boq: [
    { id: 1, no: '1.1', desc: 'Site clearance', unit: 'M²', qty: 600, rate: 1 }, { id: 2, no: '1.2', desc: 'Bulk excavation', unit: 'M³', qty: 400, rate: 1 },
    { id: 3, no: '1.4', desc: 'Trench excavation', unit: 'M³', qty: 200, rate: 1 }, { id: 4, no: '1.7', desc: 'Disposal of surplus', unit: 'M³', qty: 700, rate: 1 }],
    takeoff: [
      { id: 1, itemId: '1', type: 'Area', L: 24, W: 26, N: 1, qty: 624, unit: 'm²', boqUnit: 'M²', date: '2026-12-01' },
      { id: 2, itemId: '2', type: 'Volume', L: 10, W: 10, H: 4.47, N: 1, qty: 447, unit: 'm³', boqUnit: 'M³', date: '2026-12-01' },
      { id: 3, itemId: '3', type: 'Volume', L: 20, W: 1, H: 13, N: 1, qty: 260, unit: 'm³', boqUnit: 'M³', date: '2026-12-01' },
      { id: 4, itemId: '4', type: 'Ref', refId: '1', refNo: '1.1', refDesc: 'Site clearance', factor: 0.2, qty: 0, unit: 'M³', boqUnit: 'M³', date: '2026-12-01' },
      { id: 5, itemId: '4', type: 'Ref', refId: '2', refNo: '1.2', refDesc: 'Bulk excavation', factor: 1, qty: 0, unit: 'M³', boqUnit: 'M³', date: '2026-12-01' },
      { id: 6, itemId: '4', type: 'Ref', refId: '3', refNo: '1.4', refDesc: 'Trench excavation', factor: 1, qty: 0, unit: 'M³', boqUnit: 'M³', date: '2026-12-01' },
      { id: 7, itemId: '4', type: 'Ref', refId: '2', refNo: '1.2', refDesc: 'Bulk excavation', factor: 0.5, deduction: true, qty: 0, unit: 'M³', boqUnit: 'M³', date: '2026-12-01', note: 'backfill from the site' }] }, 1);
  assert.strictEqual(p.takeoff[3].type, 'Ref'); assert.strictEqual(p.takeoff[3].factor, 0.2);
  global.window = global.window || {}; require('../web/qto.js');
  var Q = global.window.CPQTO; assert.ok(Q.refresh(p), 'refresh recomputes the lines');
  var q = p.takeoff.map(function (r) { return r.qty; });
  assert.ok(Math.abs(q[3] - 124.8) < 1e-9 && q[4] === 447 && q[5] === 260 && Math.abs(q[6] + 223.5) < 1e-9, 'quantities: ' + q);
  assert.ok(Math.abs(Q.totals(p)['4'] - (124.8 + 447 + 260 - 223.5)) < 1e-6, 'item total');
  p.takeoff[1].qty = 500; Q.refresh(p); assert.strictEqual(p.takeoff[4].qty, 500, 'follows the source when it changes');
  p.takeoff[1].qty = 447; Q.refresh(p);
  var sh = QX.sheet(p, p.takeoff), fs = [];
  sh.rows.forEach(function (r, i) { r.forEach(function (c, j) { if (c && typeof c === 'object' && c.f) fs.push(String.fromCharCode(65 + j) + (i + 1) + ' ' + c.f); }); });
  var txt = fs.join('\n'); assert.ok(/0\.2\*D\d+/.test(txt) && /-0\.5\*D\d+/.test(txt), 'live formulas on the source totals: ' + txt);
  assert.ok(/From 1\.1 Site clearance × 0\.2/.test(JSON.stringify(sh.rows)), 'the line says where it comes from');
  var bytes = X.build({ sheets: [sh] }); assert.ok(bytes[0] === 0x50);
  console.log('ok   take-off: lines from another BoQ item (cartaway)');
})();

/* the project's number of decimals sets how results and totals are shown (calculation stays at full precision) */
(function () {
  var QX = require('../web/qto-excel.js'), L = require('../web/logic.js');
  assert.strictEqual(L.sanitizeProject({ name: 'D', boqLines: 1, boq: [] }, 1).decimals, 2, 'default 2');
  assert.strictEqual(L.sanitizeProject({ name: 'D', boqLines: 1, decimals: 9, boq: [] }, 1).decimals, 4, 'at most 4');
  assert.strictEqual(L.sanitizeProject({ name: 'D', boqLines: 1, decimals: 0, boq: [] }, 1).decimals, 0, 'zero is allowed');
  function fmts(dec) {
    var p = { name: 'D', decimals: dec, boq: [{ id: 1, no: '1', desc: 'X', unit: 'M³' }] }, sh = QX.sheet(p, [{ itemId: '1', type: 'Volume', L: 1.234, W: 1, H: 1, N: 1, qty: 1.234, unit: 'm³', boqUnit: 'M³' }]), out = {};
    sh.rows.forEach(function (r) { if (r && r[3] && r[3].f) out[r[3].f.slice(0, 3)] = r[3].s && r[3].s.fmt || JSON.stringify(r[3].s); });
    return JSON.stringify(sh.rows).match(/"fmt":"[^"]*"/g) || [];
  }
  assert.ok(fmts(3).join('').indexOf('0.000') >= 0 && fmts(0).join('').indexOf('"0"') >= 0 && fmts(2).join('').indexOf('0.00') >= 0, 'number format follows the setting: ' + fmts(3));
  console.log('ok   decimals setting: project field and Excel number format');
})();

/* the Take Off Sheet flows into two columns per A4 page; totals that continue in the next column sum several ranges */
(function () {
  var assert = require('assert'), QX = require('../web/qto-excel.js');
  var boq = [{ id: 1, no: '1', desc: 'Concrete', unit: 'M3', qty: 1, rate: 1 }, { id: 2, no: '2', desc: 'Block', unit: 'M2', qty: 1, rate: 1 }];
  var recs = [];
  for (var i = 0; i < 90; i++) recs.push({ itemId: '1', itemNo: '1', desc: 'Concrete', boqUnit: 'M3', unit: 'm3', type: 'Volume', N: 1, L: 2, W: 2, H: 1 + (i % 3), qty: 4 * (1 + (i % 3)), date: '2026-12-01' });
  for (var j = 0; j < 20; j++) recs.push({ itemId: '2', itemNo: '2', desc: 'Block', boqUnit: 'M2', unit: 'm2', type: 'Area', N: 2, L: 3, W: 3, qty: 18, date: '2026-12-01' });
  var d = QX.sheet({ name: 'P', boq: boq }, recs);
  assert.ok(d.rowBreaks.length >= 1 && d.printTitles[1] === 6 && d.footer, 'page breaks, repeated title block, page numbers');
  assert.ok(d.rows.every(function (r) { return r.length === 12; }), 'two groups of columns');
  var flat = {};
  d.rows.forEach(function (r, ri) { r.forEach(function (c, ci) { if (c && typeof c === 'object' && c.v != null) flat[String.fromCharCode(65 + ci) + (ri + 1)] = c; }); });
  function cellsOf(ref) {
    var m = /^([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(ref), out = [];
    for (var r = Number(m[2]); r <= Number(m[4] || m[2]); r++) out.push(m[1] + r);
    return out;
  }
  function evalSum(f) { var t = 0; f.slice(4, -1).split(',').forEach(function (rg) { cellsOf(rg).forEach(function (a) { t += Number(flat[a] && flat[a].v) || 0; }); }); return t; }
  var sums = Object.keys(flat).filter(function (a) { return flat[a].f && /^SUM\(/.test(flat[a].f); });
  assert.strictEqual(sums.length, 2);
  sums.forEach(function (a) { assert.ok(Math.abs(evalSum(flat[a].f) - flat[a].v) < 1e-6, 'total ' + a + ' ' + flat[a].f); });
  assert.ok(sums.some(function (a) { return flat[a].f.indexOf(',') > 0; }), 'a total that continues in the next column sums two ranges');
  assert.ok(JSON.stringify(d.rows).indexOf('(cont.)') > 0, 'continued items say so');
  var mult = Object.keys(flat).filter(function (a) { return flat[a].f && /^B\d+\*/.test(flat[a].f) === false && /^[HIJ]/.test(a) && /^H\d+\*I/.test(flat[a].f); });
  assert.ok(mult.length > 0, 'results in the right group use the right group columns');
  assert.ok(d.totals['1'].cell && d.totals['2'].cell, 'totals know their cell for the BoQ links');
  console.log('ok   take-off sheet: two columns per A4 page');
})();

/* no measurement may be lost when the columns are flowed: every item's total is on the sheet, whatever the item sizes */
(function () {
  var assert = require('assert'), QX = require('../web/qto-excel.js');
  for (var seed = 1; seed <= 40; seed++) {
    var boq = [], recs = [], x = seed * 7919;
    function rnd(n) { x = (x * 1103515245 + 12345) % 2147483648; return x % n; }
    var items = 5 + rnd(25), expect = {};
    for (var k = 1; k <= items; k++) {
      boq.push({ id: k, no: String(k), desc: 'Item number ' + k + ' with a fairly long description text to wrap', unit: 'M³', qty: 1, rate: 1 });
      var m = 1 + rnd(k % 5 === 0 ? 40 : 6); expect[k] = 0;
      for (var j = 0; j < m; j++) { var h = 1 + rnd(3); expect[k] += 2 * 2 * h; recs.push({ itemId: String(k), itemNo: String(k), desc: 'Item ' + k, boqUnit: 'M³', unit: 'm3', type: 'Volume', N: 1, L: 2, W: 2, H: h, qty: 4 * h, date: '2026-12-01' }); }
    }
    var d = QX.sheet({ name: 'P', boq: boq }, recs), flat = {};
    d.rows.forEach(function (r, ri) { r.forEach(function (c, ci) { if (c && typeof c === 'object' && c.v != null) flat[String.fromCharCode(65 + ci) + (ri + 1)] = c; }); });
    Object.keys(expect).forEach(function (k) {
      var t = d.totals[k]; assert.ok(t && t.cell && flat[t.cell], 'seed ' + seed + ': total of item ' + k + ' is on the sheet');
      assert.ok(Math.abs(flat[t.cell].v - expect[k]) < 1e-6, 'seed ' + seed + ': item ' + k + ' total');
    });
    var results = Object.keys(flat).filter(function (a) { return /^[DJ]/.test(a) && flat[a].f && /^-?\(?[BH]\d+\*/.test(flat[a].f); }).length;
    assert.strictEqual(results, recs.length, 'seed ' + seed + ': every measurement is on the sheet');
  }
  console.log('ok   take-off sheet: nothing lost when flowed into columns');
})();

/* the line above a measurement is the user's note; without a note there is no such row, and no name or date */
(function () {
  var assert = require('assert'), QX = require('../web/qto-excel.js');
  var boq = [{ id: 1, no: '1', desc: 'Concrete', unit: 'M³', qty: 1, rate: 1 }];
  var base = { itemId: '1', itemNo: '1', desc: 'Concrete', boqUnit: 'M³', unit: 'm3', type: 'Volume', N: 1, L: 2, W: 2, H: 1, qty: 4, date: '2026-12-03', name: 'Noah Ahmed' };
  var d = QX.sheet({ name: 'P', boq: boq }, [Object.assign({}, base, { note: 'Footing F1, grid A-C' }), Object.assign({}, base, { deduction: true, qty: -4 })]);
  var txt = JSON.stringify(d.rows);
  assert.ok(txt.indexOf('Footing F1, grid A-C') > 0, 'the note is shown');
  assert.ok(txt.indexOf('Noah') < 0 && txt.indexOf('2026-12-03') < 0 && txt.indexOf('Deduction') < 0, 'no name, date or "Deduction" text');
  var texts = [];
  d.rows.forEach(function (r) { [5, 11].forEach(function (c) { if (r[c] && r[c].v) texts.push(r[c].v); }); });
  assert.strictEqual(texts.filter(function (t) { return /^L=|^W=|^H=/.test(t); }).length, 6);
  assert.ok(texts.indexOf('(-)') >= 0, 'a deduction is still marked (-)');
  console.log('ok   take-off sheet: note line only when a note is written');
})();
