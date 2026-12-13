/* Run: node tests/measure-rules.test.js */
var assert = require('assert'), M = require('../web/measure-rules.js'), n = 0;
function ok(name, f) { f(); n++; }
ok('excavation: 250 mm working space', function () { var r = M.ruleFor('Excavation for foundation trench in ordinary soil'); assert.strictEqual(r.mode, 'Volume'); assert.ok(/250 mm/.test(r.rule)); });
ok('formwork wins over concrete', function () { assert.strictEqual(M.ruleFor('Formwork to columns for C-25 concrete').mode, 'Area'); });
ok('reinforcement by weight', function () { assert.strictEqual(M.ruleFor('Deformed bar dia 12 mm reinforcement bar').mode, 'Weight'); });
ok('concrete under hardcore is concrete', function () { assert.strictEqual(M.ruleFor('C-15 10cm thick mass concrete pavement under hard core').mode, 'Volume'); });
ok('hardcore by area', function () { assert.strictEqual(M.ruleFor('25cm thick basaltic hard core').mode, 'Area'); });
ok('block wall opening rule', function () { assert.ok(/0\.25 m²/.test(M.ruleFor('20 cm thick HCB wall').rule)); });
ok('plaster flat, final coat apart', function () { assert.ok(/final coat/.test(M.ruleFor('Three coats of cement plastering').rule)); });
ok('purlins by weight', function () { assert.strictEqual(M.ruleFor('Steel purlin RHS 60x40').mode, 'Weight'); });
ok('unknown item gives nothing', function () { assert.strictEqual(M.ruleFor('Provisional sum for contingencies'), null); assert.strictEqual(M.ruleFor(''), null); });
console.log(n + ' measure-rule checks passed');
