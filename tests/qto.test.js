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
