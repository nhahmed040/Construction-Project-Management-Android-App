/* Run: node tests/measure-import.test.js  -- take-off and bar schedule import */
var assert = require('assert'); global.window = global;
var L = require('../web/logic.js'), C = global.CPBARC = require('../web/bars-core.js'), M = require('../web/measure-import.js'), QX = require('../web/qto-excel.js'), BX = require('../web/bars-excel.js'), X = require('../web/xlsx.js'), R = require('../web/xlsxread.js');
var n = 0; function ok(name, f) { f(); n++; }
function sheet(name, cells) {   // { B7: value | [value, formula] }
  var rows = [], f = [];
  Object.keys(cells).forEach(function (k) {
    var m = /^([A-Z]+)(\d+)$/.exec(k), c = m[1].charCodeAt(0) - 65, r = m[2] - 1, v = cells[k];
    while (rows.length <= r) rows.push([]); while (rows[r].length <= c) rows[r].push('');
    rows[r][c] = Array.isArray(v) ? v[0] : v; if (Array.isArray(v)) (f[r] = f[r] || [])[c] = v[1];
  });
  return { name: name, rows: rows, formulas: f };
}
var head = { B6: 'T', C6: 'D', D6: 'S', E6: 'Unit', F6: 'Description', H6: 'T', I6: 'D', J6: 'S', K6: 'Unit', L6: 'Description' };
var take = sheet('Take Off', Object.assign({}, head, {
  F7: 'A. SUBSTRUCTURE (pads 2.2 m)', F9: '1.01 Site clearing  [BOQ', F10: 'row 3]', B11: 1, C11: 21, F11: 'Level area', C12: 10, D13: [210, '(B11*C11*C12)'], E13: 'M²', F13: '(+)', D14: [210, 'D13'], E14: 'M²', F14: 'Total',
  /* 1.02 goes on in the right panel */
  F16: '1.02 Fill  [BOQ row 4]', B17: 2, C17: 3, C18: 4, C19: 0.5, D20: [12, 'B17*C17*C18*C19'], E20: 'M³', F20: '(+)',
  H7: 1, I7: 2, L7: 'Less pads', J8: [-2, '-(H7*I7)'], K8: 'M³', L8: '(-)', J9: [10, 'D20+J8'], K9: 'M³', L9: 'Total',
  /* follows the total of another item */
  L11: '1.03 Cart away  [BOQ row 5]', H12: 1, I12: [210, 'D14'], L12: 'Top soil', I13: 0.2, J14: [42, 'H12*I12*I13'], K14: 'M³', L14: '(+)', J15: [42, 'J14'], K15: 'M³', L15: 'Total',
  L17: 'Bars  [BOQ row 7]', H18: 1, I18: [18.96, "'Bar Bending Schedule'!I13"], L18: 'From Bar Bending Schedule', J19: [18.96, 'H18*I18'], K19: 'KG', L19: '(+)', J20: [18.96, 'J19'], K20: 'KG', L20: 'Total',
  /* no Total row: the BOQ points to the line itself */
  L22: '5.01 Rails', H23: 1, I23: 12, L23: 'Stair', I24: 0.9, J25: [10.8, 'H23*I23*I24'], K25: 'M²', L25: '(b)'
}));
var boqSh = sheet('BOQ', { A1: 'Item', B1: 'Description', C1: 'Unit', D1: 'Qty', E1: 'Rate', B2: 'A. SUBSTRUCTURE',
  A3: '1.01', B3: 'Site clearing', C3: 'M²', D3: [210, "'Take Off'!D14"], E3: 5, A4: '1.02', B4: 'Fill', C4: 'M³', D4: [10, "'Take Off'!J9"], E4: 5, A5: '1.03', B5: 'Cart away', C5: 'M³', D5: [42, "'Take Off'!J15"], E5: 5,
  A6: '2.01', B6: 'Steel', B7: 'a) 8mm def bars', C7: 'KG', D7: [18.96, "'Take Off'!J20"], E7: 5, B8: 'a) To staircase', C8: 'M²', D8: [10.8, "'Take Off'!J25"], E8: 5 });
var bbs = sheet('Bar Bending Schedule', { A7: 'Mark', B7: 'Member / bar and shape', C7: 'Dia (mm)', D7: 'No. of members', E7: 'Bars per member', F7: 'Total No.', G7: 'Cut length (m)', H7: 'Total length (m)', I7: 'Ø8 (kg)',
  B8: 'PADS', A9: 'F1', B9: 'Pad bars', C9: 8, D9: 2, E9: [6, '2+4'], F9: [12, 'D9*E9'], G9: 4, H9: 48, I9: [18.96, 'H9'], B10: 'Sub total - PADS', I10: [18.96, 'SUM(I9:I9)'], B12: 'SUMMARY BY DIAMETER (kg)', B13: 'Substructure', I13: [18.96, 'I10'], B14: 'GRAND TOTAL', I14: [18.96, 'I13'] });
function project() { var p = { name: 'P', decimals: 2, boq: [], takeoff: [], bars: [], certs: [] }; L.boqFromRows(boqSh.rows).items.forEach(function (x, i) { p.boq.push(Object.assign({}, x.item, { id: 100 + i, blk: 'b1' })); }); return p; }
function load(p, sheets) { return M.link(M.parse(sheets || [take, boqSh, bbs], L, C), p, C); }
function byNo(p, no) { return p.boq.filter(function (i) { return i.no === no; })[0]; }
var id = 5000, opt = { lines: true, qty: true, mode: 'replace', newId: function () { return ++id; } };

ok('two-panel take-off: every item is linked, split item joined, lines keep their value', function () {
  var p = project(), P = load(p), b = M.build(P, p, C, { take: true, bars: true });
  assert.strictEqual(P.take[0].loose.length, 0);
  P.take[0].blocks.forEach(function (x) { assert.ok(x.item, x.title.join(' ')); assert.strictEqual(x.sum, x.total); });
  assert.strictEqual(b.total(byNo(p, '1.02')), 10); assert.strictEqual(b.total(byNo(p, '1.01')), 210);
  var f = b.take.filter(function (r) { return r.itemNo === '1.02'; }); assert.strictEqual(f.length, 2); assert.ok(f[1].deduction && f[1].qty === -2 && f[1].L * f[1].W * f[1].H * f[1].N === 2);
  assert.strictEqual(b.total(p.boq[p.boq.length - 1]), 10.8);
});
ok('a line on another item\'s total stays linked to it', function () {
  var p = project(), b = M.build(load(p), p, C, { take: true, bars: true }), r = b.take.filter(function (x) { return x.type === 'Ref'; });
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].refId, String(byNo(p, '1.01').id)); assert.strictEqual(r[0].factor, 0.2); assert.strictEqual(r[0].qty, 42);
});
ok('bars go to the part of the summary; steel is not counted twice', function () {
  var p = project(), P = load(p), b = M.build(P, p, C, { take: true, bars: true }), st = p.boq.filter(C.isSteel)[0];
  assert.strictEqual(b.skipped, 1); assert.strictEqual(b.bars.length, 1); assert.strictEqual(b.bars[0].each, '2+4'); assert.strictEqual(b.bars[0].itemId, String(st.id));
  assert.ok(Math.abs(b.total(st) - 18.96) < 0.001);
  var only = M.build(P, p, C, { take: true, bars: false }); assert.strictEqual(only.skipped, 0); assert.strictEqual(only.total(st), 18.96);
});
ok('apply: replace, add, locked lines, quantities', function () {
  var p = project(), b = M.build(load(p), p, C, { take: true, bars: true }); byNo(p, '1.01').qty = 999;
  var q = M.apply(p, C, b, Object.assign({}, opt)); assert.strictEqual(byNo(p, '1.01').qty, 210); assert.strictEqual(q.qty, 1);
  var len = p.takeoff.length; p.takeoff.forEach(function (r) { var s = L.sanitizeProject({ name: 'x', takeoff: [r] }, 1).takeoff[0]; assert.strictEqual(s.qty, r.qty); assert.strictEqual(s.note, r.note); });
  M.apply(p, C, b, opt); assert.strictEqual(p.takeoff.length, len); assert.strictEqual(p.bars.length, 1);
  p.takeoff[0].cert = 7; p.takeoff[1].applied = '2026-01-01';
  assert.deepStrictEqual([M.existing(p, C, b).kept, M.existing(p, C, b).free], [2, len - 1]);
  M.apply(p, C, b, opt); assert.strictEqual(p.takeoff.length, len + 2);
  M.apply(p, C, b, Object.assign({}, opt, { mode: 'add' })); assert.strictEqual(p.takeoff.length, 2 * len + 2);
  var p2 = project(); byNo(p2, '1.02').qty = 1; M.apply(p2, C, M.build(load(p2), p2, C, { take: true, bars: true }), Object.assign({}, opt, { lines: false })); assert.strictEqual(p2.takeoff.length, 0); assert.strictEqual(byNo(p2, '1.02').qty, 10);
});
ok('a BOQ that is not in the project is not matched by chance', function () {
  var p = { boq: [{ id: 1, no: '9.9', desc: 'Something else', unit: 'M²', qty: 1, rate: 1 }], blocks: [] };
  assert.strictEqual(load(p).take[0].missing, true);
});
ok('toolkit workbook: groups named after members, steel typed as one weight', function () {
  function T(o) { return sheet('Take Off', Object.assign({}, head, o)); }
  var p = project(); p.boq.push({ id: 900, kind: 'group', desc: 'B. SUPER STRUCTURE', blk: 'b1' }, { id: 901, no: '', desc: 'a) 10mm def bars', unit: 'KG', qty: 49.36, rate: 1, blk: 'b1' });
  var b2 = sheet('Bar Bending Schedule', { A7: 'Mark', B7: 'Member / bar', C7: 'Dia (mm)', D7: 'No. of members', E7: 'Bars per member', G7: 'Cut length (m)', B8: 'SUBSTRUCTURE', A9: 'F1', B9: 'Pads', C9: 8, D9: 2, E9: 6, G9: 4, B10: 'Sub total - SUBSTRUCTURE', B12: 'COLUMNS', A13: 'C1', B13: 'Column', C13: 10, D13: 4, E13: 5, G13: 4, B14: 'Sub total - COLUMNS' });
  var P = load(p, [T({ F7: '1 a) 8mm def bars [BOQ row 7]', B8: 1, C8: 18.96, F8: 'Quantity from the first take off', D9: 18.96, E9: 'KG', F9: '(+)', D10: [18.96, 'D9'], E10: 'KG', F10: 'Total' }), boqSh, b2]);
  assert.deepStrictEqual(P.bars[0].groups.map(function (g) { return g.part; }), ['substructure', 'super structure']); assert.ok(!P.bars[0].groups[1].ask);
  var b = M.build(P, p, C, { take: true, bars: true }); assert.strictEqual(b.take.length, 0); assert.strictEqual(b.skipped, 1);
  p.boq[p.boq.length - 1].qty = 500; P = load(p, [boqSh, b2]); assert.ok(P.bars[0].groups[1].ask && P.bars[0].groups[1].part === 'super structure');
});
ok('register: one row for each item, several rows for one BoQ item', function () {
  var t = sheet('Detailed Takeoff', { A4: 'Item', C4: 'Work description', D4: 'Times', E4: 'Length (m)', F4: 'Width (m)', G4: 'Height / Thk (m)', H4: 'Calculated check', I4: 'Source quantity', J4: 'Adopted quantity', K4: 'Unit',
    A5: '1.1', C5: 'Pits', I5: 10, J5: 10, K5: 'm³', A6: '1.2', C6: 'Trench', D6: 1, E6: 5, F6: 2, G6: 1, J6: 10, K6: 'm³', A7: '1.3', C7: 'Stone wall', D7: 1, E7: 4, F7: 1, G7: 1, J7: 5, K7: 'm³', A8: '2.8', C8: 'Slab', D8: 1, E8: 3, F8: 1, G8: 1, J8: 3, K8: 'm³' });
  var q = sheet('Bill of Quantities', { A4: 'Item', C4: 'Description', D4: 'Unit', E4: 'Quantity', F4: 'Rate (ETB)', H4: 'Notes', A5: 'A.1', C5: 'All excavation', D5: 'm³', E5: 20, F5: 1, A6: 'A.2', C6: 'Masonry foundation', D6: 'm³', E6: 5, F6: 1, H6: 'Detailed takeoff item 1.3.', A7: 'A.3', C7: 'Ground floor slab', D7: 'm²', E7: 30, F7: 1 });
  var bb = sheet('BBS', { A4: 'Bar ID', B4: 'Element / location', D4: 'Dia (mm)', E4: 'Shape / hook', F4: 'Cut length (m)', G4: 'Total no.', A5: 'B-01', B5: 'Footings', D5: 14, E5: 'U-bar', F5: 2.3, G5: 84, G6: 'TOTAL' });
  var p = { boq: L.boqFromRows(q.rows).items.map(function (x, i) { return Object.assign({}, x.item, { id: i + 1 }); }) }, P = M.link(M.parse([t, q, bb], L, C), p, C), b = M.build(P, p, C, { take: true, bars: true });
  assert.deepStrictEqual(P.take[0].blocks.map(function (x) { return (x.item ? x.item.no : '') + x.how; }), ['A.1guess', 'A.1guess', 'A.2row', '']);
  assert.strictEqual(b.total(p.boq[0]), 20); assert.strictEqual(P.take[0].blocks[2].sizes, 4); assert.ok(/1 × 4 × 1 × 1 = 4/.test(b.take[2].note)); assert.strictEqual(b.take[2].qty, 5);
  assert.deepStrictEqual([b.bars.length, b.bars[0].each, b.bars[0].mem, b.bars[0].bno, b.bars[0].shape], [1, '84', '1', 'B-01', 'U-bar']);
});
/* the app's own export comes back unchanged */
(async function () {
  var p = { name: 'P', decimals: 2, certs: [], takeoff: [], bars: [], boq: [{ id: 1, kind: 'group', desc: 'A. Substructure' }] }, i;
  for (i = 2; i < 42; i++) {
    p.boq.push({ id: i, no: i % 2 ? '' : '1.' + i, desc: i % 5 ? 'Work number ' + i + ' with a long wording that is wrapped over more rows than the sheet will show in its column' : 'a) To beams', unit: 'M³', qty: 1, rate: 1 });
    for (var j = 0; j < 1 + i % 4; j++) p.takeoff.push({ itemId: String(i), type: 'Volume', N: 2, L: 1 + j, W: 0.5, H: 3, qty: (j === 3 ? -1 : 1) * 3 * (1 + j), deduction: j === 3, unit: 'm³', boqUnit: 'M³', note: j % 2 ? 'axis ' + j : '' });
  }
  p.takeoff.push({ itemId: '50', type: 'Ref', refId: '2', refNo: '1.2', refDesc: 'Work', factor: 0.2, qty: 0.2 * 18, unit: 'M³', boqUnit: 'M³', note: '' }); p.boq.push({ id: 50, no: '1.50', desc: 'Cart away', unit: 'M³', qty: 1, rate: 1 });
  p.boq.push({ id: 60, no: '', desc: 'a. Ø12mm bars', unit: 'kg', qty: 1, rate: 1 });
  p.bars.push({ itemId: '60', part: 'substructure', group: 'Pads', mark: 'F1', bno: '1', shape: 'L', dia: 12, len: '1.5+0.3', each: '8', mem: '4', kg: 1.8 * 32 * 0.888 });
  var raw = Buffer.from(X.build({ sheets: [QX.sheet(p, p.takeoff)].concat(BX.sheets(p, p.bars).map(function (x) { return x.def; })) }));
  var sheets = await R.read(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  var P = M.link(M.parse(sheets, L, C), p, C), b = M.build(P, p, C, { take: true, bars: true });
  var a = {}, c = {}; p.takeoff.forEach(function (r) { a[r.itemId] = (a[r.itemId] || 0) + r.qty; }); b.take.forEach(function (r) { c[r.itemId] = (c[r.itemId] || 0) + r.qty; });
  assert.deepStrictEqual(Object.keys(c).sort(), Object.keys(a).sort()); Object.keys(a).forEach(function (k) { assert.ok(Math.abs(a[k] - c[k]) < 1e-6, 'item ' + k + ' ' + a[k] + ' ' + c[k]); });
  assert.strictEqual(b.take.length, p.takeoff.length); assert.strictEqual(b.take.filter(function (r) { return r.type === 'Ref' && r.refId === '2'; }).length, 1);
  assert.strictEqual(b.bars.length, 1); assert.deepStrictEqual([b.bars[0].len, b.bars[0].group, b.bars[0].shape, b.bars[0].part], ['1.5+0.3', 'Pads', 'L', 'substructure']);
  n++; console.log(n + ' import checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
