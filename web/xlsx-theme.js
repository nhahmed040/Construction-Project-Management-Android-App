/* Excel / PDF styles: one place that re-colours every export.
   Every sheet is built with the classic look (grey headers, navy group rows); a style only changes how those cells look:
   fills, text colour, font, border, size. The numbers, columns and layout stay as they are.
   Each style also differs in black and white print: dark or light fills, hatching, font family, borders.
   CBXlsxTheme.set({ id, color })  -> chosen style (id from LIST; color only for 'custom')
   CBXlsxTheme.style(s)            -> the themed copy of one cell style
   CBXlsxTheme.scale()             -> { cols, rows } size factors (large print) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBXlsxTheme = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  /* the fills the sheets use today and the part each one plays */
  var ROLE = { '1F3864': 'dark', '2F75B5': 'mid', '8EA9DB': 'mid', 'BDD7EE': 'head', 'BFBFBF': 'head', 'D0D0D0': 'head', 'D8D8D8': 'head', 'D9D9D9': 'head', 'D9E1F2': 'head', 'E8F1FA': 'light', 'F2F2F2': 'light' };
  var WHITE = 'FFFFFF';
  var THEMES = {
    classic: { id: 'classic', label: 'Classic (grey headers, navy groups)' },
    formal: { id: 'formal', label: 'Formal blue (dark headers)', roles: {
      dark: { fill: '14284B', color: WHITE }, mid: { fill: '6F8FC0' }, head: { fill: '1F3864', color: WHITE }, light: { fill: 'DCE6F4' } } },
    earth: { id: 'earth', label: 'Earth (serif, hatched headers)', font: 'Cambria', accent: '4E342E', roles: {
      dark: { fill: '4E342E', color: WHITE }, mid: { fill: 'A1887F' }, head: { fill: 'F3E9DC', pat: 'lightUp', fg: 'C8A27C' }, light: { fill: 'F3E9DC' } } },
    green: { id: 'green', label: 'Green (stripes, bold borders)', font: 'Arial', accent: '1B5E20', roles: {
      dark: { fill: '1B5E20', color: WHITE }, mid: { fill: '7FB685' }, head: { fill: 'E8F5E9', pat: 'lightHorizontal', fg: '8FBF8F', bd: 'medium' }, light: { fill: 'E8F5E9' } } },
    mono: { id: 'mono', label: 'Black and white (no fills, ruled)', font: 'Times New Roman', accent: '000000', roles: {
      dark: { fill: '000000', color: WHITE }, mid: { fill: 'A6A6A6' }, head: { fill: null, b: true, bdl: { l: 'thin', r: 'thin', t: 'medium', b: 'double' } }, light: { fill: null, b: true } } },
    /* more styles; each one differs in print by fill darkness, hatching, font and borders */
    ocean: { id: 'ocean', label: 'Ocean (teal, Segoe UI)', font: 'Segoe UI', accent: '0B4F6C', roles: {
      dark: { fill: '0B4F6C', color: WHITE }, mid: { fill: '7FB8D0' }, head: { fill: 'CFE8F3', b: true }, light: { fill: 'EAF5FA' } } },
    sunset: { id: 'sunset', label: 'Sunset (orange, Trebuchet)', font: 'Trebuchet MS', accent: '8C3B0E', roles: {
      dark: { fill: '8C3B0E', color: WHITE }, mid: { fill: 'F0A868' }, head: { fill: 'F6C28B' }, light: { fill: 'FDEBD3' } } },
    royal: { id: 'royal', label: 'Royal purple (grid, Georgia)', font: 'Georgia', accent: '3B1F63', roles: {
      dark: { fill: '3B1F63', color: WHITE }, mid: { fill: 'A58FCB' }, head: { fill: 'EFE8F8', pat: 'lightGrid', fg: 'B9A3DC' }, light: { fill: 'F4EFFA' } } },
    crimson: { id: 'crimson', label: 'Crimson (vertical lines, Verdana)', font: 'Verdana', accent: '7A0C16', roles: {
      dark: { fill: '7A0C16', color: WHITE }, mid: { fill: 'D98A91' }, head: { fill: 'FBE7E9', pat: 'lightVertical', fg: 'E3A0A6' }, light: { fill: 'FBEFF0' } } },
    slate: { id: 'slate', label: 'Slate (grey-blue, Tahoma)', font: 'Tahoma', accent: '263238', roles: {
      dark: { fill: '263238', color: WHITE }, mid: { fill: '90A4AE' }, head: { fill: 'B0BEC5', b: true }, light: { fill: 'ECEFF1' } } },
    gold: { id: 'gold', label: 'Gold (down lines, Garamond)', font: 'Garamond', sz: 1, accent: '5D4A00', roles: {
      dark: { fill: '5D4A00', color: WHITE }, mid: { fill: 'E0C050' }, head: { fill: 'FFF6D0', pat: 'lightDown', fg: 'E0C050' }, light: { fill: 'FFF9E0' } } },
    graphite: { id: 'graphite', label: 'Graphite (typewriter, dark)', font: 'Courier New', accent: '000000', roles: {
      dark: { fill: '000000', color: WHITE }, mid: { fill: '595959', color: WHITE }, head: { fill: '262626', color: WHITE }, light: { fill: 'D9D9D9' } } },
    soft: { id: 'soft', label: 'Soft (pastel, saves ink)', font: 'Century Gothic', accent: '404040', roles: {
      dark: { fill: 'B7CDE6' }, mid: { fill: 'D5E3F1' }, head: { fill: 'EAF1F9', b: true, bdl: { l: 'thin', r: 'thin', t: 'thin', b: 'medium' } }, light: { fill: 'F7FAFD' } } },
    ledger: { id: 'ledger', label: 'Ledger (ruled, grey groups)', font: 'Palatino Linotype', accent: '000000', roles: {
      dark: { fill: 'BFBFBF' }, mid: { fill: 'D9D9D9' }, head: { fill: null, b: true, bdl: { l: 'thin', r: 'thin', t: 'thin', b: 'double' } }, light: { fill: 'F2F2F2' } } },
    blueprint: { id: 'blueprint', label: 'Blueprint (blue grid)', font: 'Consolas', accent: '1F4E9A', roles: {
      dark: { fill: '12306B', color: WHITE }, mid: { fill: '6C93D1' }, head: { fill: '1F4E9A', pat: 'lightGrid', fg: '3F6FB8', color: WHITE, b: true }, light: { fill: 'DCE7F8' } } },
    highlight: { id: 'highlight', label: 'Highlighter (yellow, bold rules)', font: 'Verdana', accent: '000000', roles: {
      dark: { fill: '000000', color: WHITE }, mid: { fill: 'FFE066' }, head: { fill: 'FFF176', b: true, bd: 'medium' }, light: { fill: 'FFFBD6' } } },
    ethiopia: { id: 'ethiopia', label: 'Ethiopia (green, yellow, red)', accent: '078930', roles: {
      dark: { fill: '078930', color: WHITE }, mid: { fill: 'FCDD09' }, head: { fill: 'FFF3A3', pat: 'lightHorizontal', fg: 'FCDD09', b: true, bd: 'medium' }, light: { fill: 'FFF9CC' } } },
    rose: { id: 'rose', label: 'Rose (trellis, Cambria)', font: 'Cambria', accent: '8E2C58', roles: {
      dark: { fill: '8E2C58', color: WHITE }, mid: { fill: 'E3A0BD' }, head: { fill: 'FBE6EF', pat: 'lightTrellis', fg: 'E3A0BD' }, light: { fill: 'FDF1F6' } } },
    forest: { id: 'forest', label: 'Forest (dark green, Candara)', font: 'Candara', accent: '12372A', roles: {
      dark: { fill: '12372A', color: WHITE }, mid: { fill: '7EA68F' }, head: { fill: '2E6B4F', color: WHITE }, light: { fill: 'E4EFE8' } } },
    sand: { id: 'sand', label: 'Sand (dotted, Arial)', font: 'Arial', accent: '6B5B3E', roles: {
      dark: { fill: '6B5B3E', color: WHITE }, mid: { fill: 'CDBE9C' }, head: { fill: 'F3EBD8', pat: 'gray125', fg: 'B9A57A' }, light: { fill: 'F9F5EA' } } },
    project: { id: 'project', label: 'Project (yellow header, blue groups, Calibri)', font: 'Calibri', accent: '000000', roles: {
      dark: { fill: 'FBD45A', color: '000000', b: true, bdl: { l: 'thin', r: 'thin', t: 'thin', b: 'thin' } }, mid: { fill: 'BDD0EA' }, head: { fill: 'FFF0B8', b: true }, light: { fill: 'F2F2F2' } } },
    large: { id: 'large', label: 'Large print (bigger text and cells)', font: 'Arial', dsz: 2, colScale: 1.15, rowScale: 1.3 },
    custom: { id: 'custom', label: 'Custom colour' }
  };
  var LIST = ['classic', 'formal', 'earth', 'green', 'ocean', 'sunset', 'royal', 'crimson', 'slate', 'gold', 'graphite', 'soft', 'ledger', 'blueprint', 'highlight', 'ethiopia', 'rose', 'forest', 'sand', 'project', 'mono', 'large', 'custom'];

  function lum(h) { var n = parseInt(h, 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function mix(h, w, k) {   // k of the way from h towards white (k = 0..1)
    var n = parseInt(h, 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v + (255 - v) * k); });
    return c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function fromColor(hex) {
    var h = String(hex || '').replace('#', '').toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(h)) h = '2F75B5';
    var dk = lum(h) < 0.55 ? h : mix(h, 'FFFFFF', 0), base = lum(h) < 0.55 ? h : '000000';
    if (lum(h) >= 0.55) base = mix(h, 'FFFFFF', 0), dk = '404040';   // a pale colour cannot carry white text: groups stay dark grey
    return { id: 'custom', label: THEMES.custom.label, accent: lum(h) < 0.55 ? h : '000000', roles: {
      dark: { fill: dk, color: WHITE }, mid: { fill: mix(h, 'FFFFFF', 0.35) }, head: { fill: lum(h) < 0.55 ? h : mix(h, 'FFFFFF', 0), color: lum(h) < 0.55 ? WHITE : '000000' }, light: { fill: mix(h, 'FFFFFF', 0.88) } } };
  }

  var cur = THEMES.classic;
  function resolve(o) {
    var id = o && o.id;
    if (id === 'custom') return fromColor(o.color);
    return THEMES[id] || THEMES.classic;
  }
  function set(o) { cur = resolve(o); return cur; }
  function current() { return cur; }

  /* the themed copy of one cell style (the same object when the style is the classic one) */
  function style(s, th) {
    th = th || cur;
    if (!s || !th || th.id === 'classic') return s;
    var o = {}, k;
    for (k in s) o[k] = s[k];
    var role = s.fill ? ROLE[String(s.fill).toUpperCase()] : null, r = role && th.roles ? th.roles[role] : null;
    if (r) {
      if (r.fill) { o.fill = r.fill; if (r.pat) { o.pat = r.pat; o.fg = r.fg; } else { delete o.pat; delete o.fg; } }
      else delete o.fill;
      if (r.color) o.color = r.color;
      else if (!r.fill || lum(r.fill) >= 0.5) { if (s.color === WHITE) o.color = '000000'; }
      if (r.b) o.b = true;
      if (r.bdl) { o.bd = r.bdl; delete o.border; }
      else if (r.bd && o.border) o.border = r.bd;
    } else if (th.accent && s.color === '1F3864') o.color = th.accent;
    if (th.font) o.font = th.font;
    if (th.dsz || th.sz) o.sz = (o.sz || 11) + (th.dsz || th.sz);
    return o;
  }
  /* the colours written straight into the PDF page (banner, header band, Gantt bars) follow the style too */
  function tint(htmlText, th) {
    th = th || cur;
    if (!th || th.id === 'classic' || !th.roles) return th && th.font ? String(htmlText).replace(/Calibri/g, th.font) : htmlText;
    var m = { '#1f3864': 'dark', '#2f75b5': 'mid', '#8ea9db': 'mid', '#d9e1f2': 'head' };
    var out = String(htmlText).replace(/#(1f3864|2f75b5|8ea9db|d9e1f2)\b/g, function (x) { var r = th.roles[m[x]]; return '#' + ((r && r.fill) || 'ffffff'); });
    var dk = th.roles.dark;
    if (dk && dk.color && dk.color.toUpperCase() !== WHITE) out = out.replace(/(!important;\s*)color:\s*#fff\s*!important/g, '$1color: #' + dk.color + ' !important').replace(/(\.ban \.bt \{[^}]*?)color:\s*#fff/, '$1color: #' + dk.color);   // header text on a light "dark" fill
    return th.font ? out.replace(/Calibri/g, th.font) : out;
  }
  function scale(th) { th = th || cur; return { cols: th.colScale || 1, rows: th.rowScale || 1 }; }
  /* colours the black-and-white Gantt takes from a style: bars and summaries in the dark colour, a light header band */
  function roleColors(th) {
    if (!th || !th.roles || th.id === 'classic') return null;
    var d = th.roles.dark && th.roles.dark.fill, h = th.roles.head && th.roles.head.fill;
    if (!h || lum(h) < 0.6) h = (th.roles.light && th.roles.light.fill) || 'FFFFFF';
    return d ? { bar: d, head: h } : null;
  }
  return { LIST: LIST, THEMES: THEMES, set: set, current: current, resolve: resolve, style: style, tint: tint, scale: scale, roleColors: roleColors };
});
