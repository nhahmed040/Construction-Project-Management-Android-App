/* Regression coverage for WHT/VAT withholding on advances and IPC advance recovery. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js');
function project(extra) {
  return L.sanitizeProject(Object.assign({
    name: 'WHT regression', vat: 15, wht: 3, retention: 5,
    vatWhtPct: 50, advance: 1150, recoveryPct: 20
  }, extra || {}), 1);
}
function close(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 0.001,
    message + ': expected ' + expected + ', got ' + actual);
}
const p = project({ certs: [{ id: 1, no: '1', date: '2026-10-10', gross: 1000, advanceRecovery: 230 }] });
const adv = L.advanceCalc(p), ipc = L.certCalc(p, p.certs[0]);
close(adv.base, 1000, 'advance VAT-exclusive base');
close(adv.vat, 150, 'advance VAT');
close(adv.wht, 30, 'advance WHT');
close(adv.vatWht, 75, 'advance VAT withholding');
close(adv.cashDue, 1045, 'advance cash due');
close(ipc.retention, 57.5, 'IPC retention including VAT');
close(ipc.wht, 22.5, 'IPC WHT excludes recovered advance base');
close(ipc.vatWht, 56.25, 'IPC VAT withholding excludes recovered VAT');
close(ipc.payable, 1072.5, 'IPC payable after retention and advance recovery');
close(ipc.cashDue, 993.75, 'IPC cash due after both withholdings');
const noRecovery = L.certCalc(p, Object.assign({}, p.certs[0], { advanceRecovery: 0 }));
close(noRecovery.wht, 28.5, 'WHT with no advance recovery');
close(noRecovery.vatWht, 71.25, 'VAT withholding with no advance recovery');
const multi = project({ certs: [
  { id: 1, no: '1', date: '2026-10-10', gross: 1000, advanceRecovery: 230 },
  { id: 2, no: '2', date: '2026-11-10', gross: 500, advanceRecovery: 115 }
] });
close(L.certCalc(multi, multi.certs[0]).wht, 22.5, 'first IPC WHT');
close(L.certCalc(multi, multi.certs[1]).wht, 11.25, 'second IPC WHT');
close(L.projectSummary({ projects: [multi], books: [] }, multi.id).advanceBalance, 805, 'remaining advance');
close(L.suggestAdvanceRecovery(multi, 500, null, false), 115, 'normal recovery suggestion');
close(L.suggestAdvanceRecovery(multi, 500, null, true), 805, 'final certificate recovers remaining advance');
const payMode = project({ whtOnAdv: 'pay', certs: [
  { id: 3, no: '1', date: '2026-10-10', gross: 1000, advanceRecovery: 230 }
] });
const payAdv = L.advanceCalc(payMode), payIpc = L.certCalc(payMode, payMode.certs[0]);
close(payAdv.wht, 0, 'certificate-only mode has no advance WHT');
close(payAdv.vatWht, 75, 'VAT withholding still applies to advance');
close(payAdv.cashDue, 1075, 'advance cash due in certificate-only mode');
close(payIpc.wht, 28.5, 'certificate-only mode taxes certificate WHT base');
close(payIpc.vatWht, 56.25, 'certificate-only mode excludes recovered VAT');
const withReceipts = L.certCalc(payMode, Object.assign({}, payMode.certs[0], {
  whtReceipt: 'WHT-001', vatWhtReceipt: 'VAT-001'
}));
close(withReceipts.taxSettled, withReceipts.wht + withReceipts.vatWht, 'receipts settle both taxes');
close(payIpc.taxSettled, 0, 'no receipt means no tax marked settled');
assert.strictEqual(L.sanitizeProject({ name: 'Legacy' }, 1).whtOnAdv, 'adv', 'legacy default');
console.log('ok   WHT advance/IPC regression cases');
