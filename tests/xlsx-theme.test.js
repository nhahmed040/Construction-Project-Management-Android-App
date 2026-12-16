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
ok('the workbook builds in every style; only a workbook that asks for a style gets it', function () {
  var q = L.sanitizeProject({ name: 'T', startDate: '2026-03-02', boqLines: 2, boq: [{ id: 1, desc: 'Excavation', unit: 'M³', qty: 10, rate: 100 }] }, 1), sizes = {};
  T.LIST.forEach(function (id) {
    var wb = E.workbook(q, { t: function (k) { return k; }, fmtDate: function (d) { return d; } });
    wb.theme = T.resolve({ id: id, color: '#8B0000' });
    sizes[id] = X.build(wb).length;
  });
  assert.ok(sizes.large !== sizes.classic && sizes.mono !== sizes.classic);
  T.set({ id: 'mono' });   // a global choice no longer reaches workbooks that did not ask (BoQ and the others)
  var plain = E.workbook(q, { t: function (k) { return k; }, fmtDate: function (d) { return d; } });
  assert.strictEqual(X.build(plain).length, sizes.classic);
  T.set({ id: 'classic' });
});
ok('every listed style has a name and the classic Gantt takes its colours from a style', function () {
  T.LIST.forEach(function (id) { assert.ok(T.THEMES[id] && T.THEMES[id].label, id); });
  assert.strictEqual(T.roleColors(T.resolve({ id: 'classic' })), null);
  var rc = T.roleColors(T.resolve({ id: 'forest' }));
  assert.ok(rc && rc.bar === '12372A' && lum(rc.head) > 0.6);
});
ok('PDF banner, header band and Gantt colours follow the style', function () {
  var h = '<div style="background:#1f3864">x</div><rect fill="#2f75b5"/><i style="font:700 9pt Calibri">y</i>';
  assert.strictEqual(T.tint(h, T.resolve({ id: 'classic' })), h);
  var m = T.tint(h, T.resolve({ id: 'mono' }));
  assert.ok(m.indexOf('#000000') >= 0 && m.indexOf('#1f3864') < 0 && m.indexOf('Times New Roman') >= 0);
});

ok('Project style: yellow headers with black text on PDF sheets', function () {
  var T = require('../web/xlsx-theme.js'), th = T.resolve({ id: 'project' });
  var out = T.tint('.ban .bt { background: #1f3864; color: #fff; } .grid th { background: #1f3864 !important; color: #fff !important; }', th);
  assert.ok(/#FBD45A/i.test(out) && !/color: #fff/.test(out), out);
});
