/* Trade names in the productivity norms use one spelling each and match the analysis library labour names. */
const fs = require('fs'), assert = require('assert');
const bad = ['Electrical Assistant', 'Tile Assistant', 'Welding Assistant', 'Ceiling Assistant', 'Aluminum Technician', 'Damp Truck Driver', 'Hand Compactor Operator'];
['web/norms.js', 'web/norms-national.js'].forEach(f => {
  const s = fs.readFileSync(__dirname + '/../' + f, 'utf8');
  bad.forEach(b => assert(!s.includes('"' + b + '"'), f + ' still uses ' + b));
});
const lib = fs.readFileSync(__dirname + '/../web/starter-lib.js', 'utf8');
['Assistant Electrician', 'Assistant Welder', 'Aluminium Worker', 'Truck Driver'].forEach(n => assert(lib.includes('"' + n + '"'), n));
console.log('norms trades ok');
['web/norms.js', 'web/norms-national.js'].forEach(f => {
  const s = fs.readFileSync(__dirname + '/../' + f, 'utf8');
  ['Cutter', 'Compressor', 'Block Chains'].forEach(b => assert(!s.includes('"' + b + '":'), f + ' still uses equipment ' + b));
});
