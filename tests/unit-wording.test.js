/* Run: node tests/unit-wording.test.js. A unit written "KG.", "Kg", "1M2" finds the same norm as "KG" / "M²". */
global.window = global;
var assert = require('assert'), S = require('../web/schedule.js');
var bars = ['Supply and Fix in position according to ST Drawing price. Include cutting, bending placing and Tying. a) 8mm def bars',
  'Reinforcement steel bar according to St.drawing. Price shall includes cutting, bending, placing in position and tying wires. - a) Dia 8 mm deformed bar',
  'Diameter Ø6mm Plain reinforcement Bars', 'dia. 6.8 & dia. 10 mm. Bars Sub structure', 'dia. 6.8 & dia. 10 mm. plain bars super structer', 'dia. 6.8 & 10 mm. bar', 'dia. 12 - dia. 32 mm. deformed bars'];
bars.forEach(function (d) { ['KG', 'KG.', 'Kg', 'kgs'].forEach(function (u) { assert.strictEqual(S.normOf({ desc: d, unit: u }, '4. REINFORCEMENT').id, 'rebar', u + ' | ' + d); }); });
assert.strictEqual(S.normOf({ desc: '400mm thick Finely dressed elevation wall', unit: '1M2' }, '5. MASONRY').id, 'masonry');
console.log('unit-wording ok');
