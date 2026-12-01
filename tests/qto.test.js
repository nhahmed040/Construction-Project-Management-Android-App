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
