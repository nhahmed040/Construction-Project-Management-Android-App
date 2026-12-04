/* Take-off and bar lines belong to a payment: current until a certificate is created, then locked into it. */
'use strict';
const assert = require('assert');
const L = require('../web/logic.js'), C = require('../web/bars-core.js'), X = require('../web/bars-excel.js');
const mk = (extra) => L.sanitizeProject(Object.assign({ name: 'P', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'Concrete', unit: 'M3', qty: 10, rate: 100, done: 4 }] }, extra), 1);
const line = (date, extra) => Object.assign({ itemId: 'r1', qty: 1, date }, extra);

/* old data: stamped once from the certificate dates */
let p = mk({ certs: [{ id: 11, no: '1', date: '2026-10-10', gross: 100 }, { id: 12, no: '2', date: '2026-11-10', gross: 100 }],
  takeoff: [line('2026-10-01'), line('2026-10-20'), line('2026-11-20'), line('')] });
assert.deepStrictEqual(p.takeoff.map(r => r.cert || 0), [11, 12, 0, 0], 'legacy stamping by date');
assert.strictEqual(p.stampV, 1);
assert.strictEqual(L.sanitizeProject(JSON.parse(JSON.stringify(p)), 1).takeoff[0].cert, 11, 'stamp survives a reload');

/* the register: current + one entry per certificate, newest first, with line counts */
let pays = C.payments(p);
assert.deepStrictEqual(pays.map(x => x.key), ['open', 'c12', 'c11']);
assert.deepStrictEqual(pays.map(x => x.n), [2, 1, 1]);
assert.strictEqual(C.defaultPay(pays), 'open');
assert.deepStrictEqual(p.takeoff.filter(r => C.inPayment(r, pays[0])).length, 2);
assert.strictEqual(C.certOf(p, p.takeoff[0]).id, 11);
assert.strictEqual(C.certOf(p, p.takeoff[2]), null);

/* what each certificate file holds: its own lines; the newest one also the current lines */
assert.strictEqual(L.certIncludes(p, 11).take.length, 1);
assert.strictEqual(L.certIncludes(p, 12).take.length, 3);

/* a new certificate locks every current line, and a deleted one gives its lines back */
const nc = L.sanitizeCert({ no: '3', date: '2026-12-01', gross: 100 }); p.certs.push(nc); L.stampNewCert(p, nc);
assert.ok(p.takeoff.every(r => r.cert), 'all lines locked');
assert.strictEqual(L.certIncludes(p, nc.id).take.length, 2);
p.certs = p.certs.filter(c => c.id !== nc.id);
assert.strictEqual(C.payments(p)[0].n, 2, 'lines of a deleted certificate are current again');
assert.strictEqual(C.defaultPay(C.payments(mk({ takeoff: [], bars: [] }))), 'all', 'nothing current: open on all');

/* the bar sheet no longer has the all-diameters total row */
assert.ok(!/Total Weight, all diameters/.test(require('fs').readFileSync(__dirname + '/../web/bars-excel.js', 'utf8')));
console.log('ok   payments: lines locked into certificates');
