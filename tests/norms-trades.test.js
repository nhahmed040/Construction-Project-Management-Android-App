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
/* 1:1 assistant per skilled worker (taken out of the Daily Labour of the same crew) */
const NN = fs.readFileSync(__dirname + '/../web/norms-national.js', 'utf8');
['Mason', 'Plasterer', 'Painter', 'Plumber', 'Tiler', 'Carpenter', 'Welder'].forEach(t => assert(NN.includes('"Assistant ' + t + '"'), 'national norms lack Assistant ' + t));
assert(fs.readFileSync(__dirname + '/../web/norms.js', 'utf8').includes('"Assistant Mason"'));
console.log('norms assistants ok');
