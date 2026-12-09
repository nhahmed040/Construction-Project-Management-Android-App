/* Withholding is not charged again on the part of a certificate that repays the advance. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js');
const p = L.sanitizeProject({ name: 'P', vat: 15, wht: 3, retention: 5, vatWhtPct: 50, advance: 1150,
  certs: [{ id: 1, no: '1', date: '2026-10-10', gross: 1000, advanceRecovery: 230 }] }, 1);
const c = L.certCalc(p, p.certs[0]);
/* retention 57.5 (50 + 7.5 VAT); recovery 230 (200 + 30 VAT) */
assert.strictEqual(c.wht, 22.5, 'wht on work less retention base and recovery base: (1000-50-200)*3% = 22.5');
assert.strictEqual(c.vatWht, 0.5 * (150 - 7.5 - 30), 'vat withheld on VAT less retention and recovery VAT');
const none = L.certCalc(p, Object.assign({}, p.certs[0], { advanceRecovery: 0 }));
assert.strictEqual(none.wht, 28.5, 'no recovery: as before (1000-50)*3%');
console.log('ok   wht-advance');
