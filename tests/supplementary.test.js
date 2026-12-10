/* A supplementary contract is its own BoQ block: measured and certified like the rest, shown apart, counted in the contract value. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js'), E = require('../web/excel.js');
const p = L.sanitizeProject({ name: 'Bole', vat: 15, contractSum: 1000, boqLines: 2, rebate: 0,
  blocks: [{ id: 'm', name: 'Main' }, { id: 's', name: 'Supplementary works', supp: true }],
  boq: [
    { id: 1, no: '1', desc: 'Excavation', unit: 'M3', qty: 10, rate: 100, done: 10, blk: 'm' },
    { id: 2, no: '1', desc: 'Extra wall', unit: 'M2', qty: 5, rate: 60, done: 5, blk: 's' },
    { id: 3, no: '2', desc: 'Extra floor', unit: 'M2', qty: 10, rate: 20, done: 0, blk: 's' }
  ],
  certs: [{ id: 1, no: '1', date: '2026-10-10', gross: 1300 }] }, 1);
assert.strictEqual(p.blocks[1].supp, true, 'the flag is kept');
assert.strictEqual(p.blocks[0].supp, undefined);
assert.strictEqual(L.supplementaryValue(p), 500, '5*60 + 10*20 from the supplementary block');
const s = L.projectSummary({ projects: [p], books: [], contacts: [] }, p.id);
assert.strictEqual(s.supplementary, 500);
assert.strictEqual(s.pctComplete, 86.67, 'certified 1300 of main 1000 + supplementary 500');
/* no supplementary block: the amount typed in the project is used, and nothing changes otherwise */
const q = L.sanitizeProject({ name: 'x', contractSum: 1000, supplementary: 250 }, 1);
assert.strictEqual(L.supplementaryValue(q), 250);
assert.strictEqual(L.supplementaryValue(L.sanitizeProject({ name: 'y' }, 1)), 0);
/* certificate Excel: the Contract Value box shows main, supplementary and counts both */
const wb = E.certificateWorkbook(p, 1), sh = wb.sheets[0];
const cells = []; sh.rows.forEach((r, i) => { if (r) r.forEach((c, j) => { if (c && c.v !== undefined) cells.push([i + 1, j, c.v]); }); });
const lab = cells.filter(c => /Supplementary Cont/.test(String(c[2])))[0];
assert.ok(lab, 'the supplementary line is there');
const val = cells.filter(c => c[0] === lab[0] && c[1] > lab[1])[0];
assert.strictEqual(val[2], 500, 'the supplementary value is in the box');
console.log('ok   supplementary contract');
