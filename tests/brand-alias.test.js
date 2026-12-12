const assert=require('assert');global.window=global;
const L=require('../web/logic.js');
const mk=(d,price,x)=>L.sanitizeMat(Object.assign({desc:d,pUnit:'Bag',aUnit:'kg',conv:50,price:price},x||{}));
const lib={materials:[mk('MUGER OPC',2000),mk('MUGER PPC',1500),mk('DANGOTE PPC',1400),mk('Black Sand (River)',7000,{aUnit:'M³',conv:1}),mk('Sand paper',10)],labour:[],equipment:[],overhead:.1,profit:.1};
assert.deepStrictEqual(L.genericNames('MUGER PPC').slice(0,1),['Cement - National PPC']);
assert.strictEqual(L.libFind(lib.materials,'desc','Cement - National PPC').desc,'DANGOTE PPC');   // cheapest brand when none preferred
lib.materials[1].pref=true;
assert.strictEqual(L.libFind(lib.materials,'desc','Cement - National PPC').desc,'MUGER PPC');       // preferred brand wins
assert.strictEqual(L.libFind(lib.materials,'desc',"Sand (Mi'eesso)").desc,'Black Sand (River)');
assert.notStrictEqual((L.libFind(lib.materials,'desc','Sand')||{}).desc,'Sand paper');
const typed=mk('Tubo 50 Dia',100,{alias:'PVC pipe 50mm; Waste pipe 50'});
assert.strictEqual(L.libFind([typed],'desc','Waste pipe 50').desc,'Tubo 50 Dia');
console.log('brand-alias ok');
