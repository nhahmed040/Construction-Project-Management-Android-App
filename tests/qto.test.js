/* Run: node tests/qto.test.js */
var assert=require('assert');global.window={};global.localStorage={getItem:function(k){return k==='cpm.qto.v1.p'?'[{"itemId":"A","qty":12},{"itemId":"A","qty":-2},{"itemId":"B","qty":4},{"itemId":"C","qty":"bad"}]':null;}};require('../web/qto.js');var Q=window.CPQTO,n=0;function ok(name,fn){fn();n++;console.log('ok   '+name);}
ok('unit aliases identify dimensions',function(){assert.strictEqual(Q.modeForUnit('m²'),'Area');assert.strictEqual(Q.modeForUnit('sqm'),'Area');assert.strictEqual(Q.modeForUnit('m^3'),'Volume');assert.strictEqual(Q.modeForUnit('CBM'),'Volume');assert.strictEqual(Q.modeForUnit('metres'),'Length');assert.strictEqual(Q.modeForUnit('pcs'),'Pieces');assert.strictEqual(Q.modeForUnit('kg'),'Weight');});
ok('unit alias compatibility is canonical',function(){assert.ok(Q.unitsCompatible('m²','sqm'));assert.ok(Q.unitsCompatible('m³','CBM'));assert.ok(!Q.unitsCompatible('m','m²'));assert.ok(!Q.unitsCompatible('kg','pcs'));assert.ok(!Q.unitsCompatible('unknown','unknown'));});
ok('record aggregation ignores invalid quantities and sums signed quantities',function(){assert.strictEqual(Q.totals({id:'p'})['A'],10);assert.strictEqual(Q.totals({id:'p'})['B'],4);});
ok('BoQ lookup returns zero for missing item',function(){assert.strictEqual(Q.totalFor({id:'p'},{id:'Z'}),0);});
console.log(n+' QTO checks passed');
