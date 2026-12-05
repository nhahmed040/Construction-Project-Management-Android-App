'use strict';
var assert = require('assert');
var L = require('../web/logic.js');
var p = L.sanitizeProject({ name: 'X' }, 1);
assert.strictEqual(p.design, undefined, 'no design unless started');
p.design = L.newDesign([{ desc: 'Concrete', unit: 'M3', qty: 5, rate: 0, done: 3, hist: [['2026-01-01', 1]] }]);
var q = L.sanitizeProject(JSON.parse(JSON.stringify(p)), 1);
assert.ok(q.design && q.design.boq.length === 1);
assert.strictEqual(q.design.boq[0].done, 0);
assert.strictEqual(q.design.docs.boq.no, 'BOQ-001');
assert.strictEqual(q.design.docs.bars.no, 'BBS-001');
assert.strictEqual(q.design.docs.takeoff.rev, 'A');
var st = L.designSteps(q);
assert.strictEqual(st.info, 'empty'); assert.strictEqual(st.boq, 'progress'); assert.strictEqual(st.takeoff, 'empty'); assert.strictEqual(st.approvals, 'empty');
q.design.boq[0].rate = 10; q.design.info = { projectNo: 'P1', consultant: 'c', contractor: 'k', description: 'd' };
st = L.designSteps(q); assert.strictEqual(st.boq, 'complete'); assert.strictEqual(st.info, 'complete');
// copy is independent of the contract BoQ
var c = L.sanitizeProject({ name: 'C', boq: [{ desc: 'A', unit: 'M2', qty: 2, rate: 3, done: 1 }], boqLines: 2 }, 1);
c.design = L.newDesign(JSON.parse(JSON.stringify(c.boq)));
assert.notStrictEqual(c.design.boq[0].id, c.boq[0].id); assert.strictEqual(c.design.boq[0].done, 0); assert.strictEqual(c.boq[0].done, 1);
// syncs inside the info record
assert.ok(L.projectRecords(c).info.design);
// approval rules
var z = L.sanitizeProject({ name: 'Z' }, 1); z.design = L.newDesign([]);
assert.deepStrictEqual(L.designProblems(z, 'boq'), ['empty']);
z.design.boq = L.sanitizeDesign({ boq: [{ desc: 'A', unit: 'M2', qty: 2, rate: 0 }] }).boq;
assert.deepStrictEqual(L.designProblems(z, 'boq'), ['rates']);
z.design.boq[0].rate = 5; assert.deepStrictEqual(L.designProblems(z, 'boq'), []);
assert.deepStrictEqual(L.designProblems(z, 'takeoff'), ['empty']);
z.design.docs.boq.status = 'approved'; assert.ok(L.designLocked(z, 'boq')); assert.ok(!L.designLocked(z, 'bars'));
assert.strictEqual(L.nextRev('A'), 'B'); assert.strictEqual(L.nextRev('Y'), 'Z'); assert.strictEqual(L.nextRev('Z'), 'Z1');
var z2 = L.sanitizeProject(JSON.parse(JSON.stringify(z)), 1); assert.strictEqual(z2.design.docs.boq.status, 'approved');
assert.strictEqual(L.designSteps(z2).approvals, 'progress');
console.log('design ok');
