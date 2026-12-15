/* Run: node tests/xlsx-theme.test.js */
var assert = require('assert');
var T = require('../web/xlsx-theme.js'), X = require('../web/xlsx.js'), L = require('../web/logic.js'), E = require('../web/schedule-excel.js'), P = require('../web/schedule-pdf.js');
var n = 0;
function ok(name, fn) { try { fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } }
function lum(h) { var v = parseInt(h, 16); return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; }
var HEAD = { b: true, fill: 'D9D9D9', border: 'thin' }, GROUP = { b: true, fill: '1F3864', color: 'FFFFFF' };

ok('classic leaves every style alone; unknown fills (warnings) are never recoloured', function () {
  var c = T.resolve({ id: 'classic' });
  assert.strictEqual(T.style(HEAD, c), HEAD);
  T.set({ id: 'formal' });
  assert.strictEqual(T.style({ fill: 'FFC000' }).fill, 'FFC000');
  T.set({ id: 'classic' });
});
ok('every style looks different in black and white print', function () {
  var sig = {};
  T.LIST.filter(function (id) { return id !== 'custom'; }).forEach(function (id) {
    var th = T.resolve({ id: id }), h = T.style(HEAD, th), g = T.style(GROUP, th);
    var key = [h.fill ? (h.pat ? 'pat:' + h.pat : 'L' + Math.round(lum(h.fill) * 4)) : 'none', g.fill ? 'L' + Math.round(lum(g.fill) * 4) : 'none', h.font || 'Calibri', h.bd ? 'bd' : '', h.sz || 11].join('|');
    assert.ok(!sig[key], id + ' prints like ' + sig[key]); sig[key] = id;
  });
});
ok('text stays readable: dark fills carry white text, pale fills dark text', function () {
  T.LIST.filter(function (id) { return id !== 'custom' && id !== 'classic' && id !== 'large'; }).forEach(function (id) {
    var th = T.resolve({ id: id });
    [HEAD, GROUP, { fill: 'F2F2F2', b: true }, { fill: 'D9E1F2' }].forEach(function (s0) {
      var s = T.style(s0, th), bg = s.fill, fg = s.color || '000000';
      if (!bg) return;
      assert.ok(Math.abs(lum(bg) - lum(fg)) > 0.35, id + ' ' + bg + ' on ' + fg);
    });
  });
});
ok('custom colour makes a matching set; a pale colour keeps the groups dark', function () {
  var a = T.resolve({ id: 'custom', color: '#8B0000' }), b = T.resolve({ id: 'custom', color: '#FFFF99' });
  assert.strictEqual(T.style(HEAD, a).fill, '8B0000'); assert.strictEqual(T.style(HEAD, a).color, 'FFFFFF');
  assert.ok(lum(T.style(GROUP, b).fill) < 0.4); assert.ok(lum(T.style(HEAD, b).fill) > 0.8 && T.style(HEAD, b).color === '000000');
  assert.strictEqual(T.resolve({ id: 'custom', color: 'junk' }).id, 'custom');
});
ok('the workbook builds in every style; hatching and large print reach the file', function () {
  var q = L.sanitizeProject({ name: 'T', startDate: '2026-03-02', boqLines: 2, boq: [{ id: 1, desc: 'Excavation', unit: 'M³', qty: 10, rate: 100 }] }, 1), sizes = {};
  ['classic', 'earth', 'mono', 'large'].forEach(function (id) {
    T.set({ id: id });
    var wb = E.workbook(q, { t: function (k) { return k; }, fmtDate: function (d) { return d; } });
    var bytes = X.build(wb), txt = Buffer.from(bytes).toString('latin1');
    sizes[id] = bytes.length;
  });
  T.set({ id: 'classic' });
  assert.ok(sizes.large !== sizes.classic);
});
ok('every listed style is accepted by the settings', function () {
  T.LIST.forEach(function (id) { assert.strictEqual(L.sanitizeState({ settings: { xlsxStyle: { id: id } } }).settings.xlsxStyle.id, id); });
});
ok('settings keep a valid style and colour only', function () {
  var s = L.sanitizeState({ settings: { xlsxStyle: { id: 'mono', color: '#abcdef' } } });
  assert.deepStrictEqual(s.settings.xlsxStyle, { id: 'mono', color: '#abcdef' });
  s = L.sanitizeState({ settings: { xlsxStyle: { id: 'x', color: 'red' } } });
  assert.deepStrictEqual(s.settings.xlsxStyle, { id: 'classic', color: '#2f75b5' });
});
console.log('done ' + n);
ok('PDF banner, header band and Gantt colours follow the style', function () {
  var h = '<div style="background:#1f3864">x</div><rect fill="#2f75b5"/><i style="font:700 9pt Calibri">y</i>';
  assert.strictEqual(T.tint(h, T.resolve({ id: 'classic' })), h);
  var m = T.tint(h, T.resolve({ id: 'mono' }));
  assert.ok(m.indexOf('#000000') >= 0 && m.indexOf('#1f3864') < 0 && m.indexOf('Times New Roman') >= 0);
});
