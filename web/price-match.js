/* Matching a price list (Excel) with the price library: the same material written another way finds the entry you have, so it is not added twice.
   plan() proposes, the person decides on the screen, resolve() gives the list back with the names of the library, ready for mergePriceLib.
   "sure" is strict on purpose (every word and every size agrees): a wrong price is worse than a question. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'));
  else root.CBPriceMatch = factory(root.CBLogic);
})(this, function (L) {
  'use strict';
  var KINDS = ['materials', 'labour', 'equipment'], NAME = { materials: 'desc', labour: 'trade', equipment: 'name' }, PRICE = { materials: 'price', labour: 'wage', equipment: 'rental' };
  function low(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }

  /* different ways to write the same thing, put into one form before the words are compared */
  var SAME = [
    [/\bordinary portland cement\b|\bportland cement\b(?=.*\bopc\b)|\bcement ordinary portland\b/g, 'cement opc'], [/\bportland pozz?ol?an[ai]?c? cement\b|\bpozz?ol?an[ai]?c? portland cement\b|\bportland pozz?ol?an[ai]?c?\b/g, 'cement ppc'],
    [/\bhollow (concrete |cement )?blocks?\b|\bh\.?\s?c\.?\s?b\b\.?/g, 'hcb'], [/\bsolid (concrete |cement )?blocks?\b|\bs\.?c\.?b\b\.?/g, 'scb'],
    [/\b(deformed|def\.?|ribbed) (reinforcement |reinforcing |steel |iron )?(bars?|steel|rebars?)\b|\bre-?\s?bars?\b|\breinforc(ement|ing) (steel )?bars?\b/g, 'rebar'],
    [/\bcorrugated (galvani[sz]ed )?iron (sheets?|roofing)\b|\bcorrugated iron\b|\bc\.i\.s\b\.?/g, 'cis'], [/\bcis sheets?\b/g, 'cis'], [/\bgalvani[sz]ed iron\b|\bg\.i\b\.?/g, 'gi'],
    [/\bunplastici[sz]ed pvc\b|\bu-pvc\b/g, 'upvc'], [/\bbinding wires?\b|\btying wires?\b|\btie wires?\b/g, 'bindwire'],
    [/\b(ass|asst|assist)\b\.?/g, 'assistant'], [/\blabou?rers?\b|\blabor\b/g, 'labour'], [/\bforman\b/g, 'foreman'], [/\bbar benders?\b|\bbar binders?\b/g, 'barbender'],
    [/\baluminum\b|\baluminium\b/g, 'aluminium'], [/\bcolor\b/g, 'colour'], [/\bgrey\b/g, 'gray'], [/\btiles?\b/g, 'tile'], [/\bply ?wood\b/g, 'plywood'], [/\bchip ?wood\b/g, 'chipwood'], [/\bmasonry\b|\bmasaonry\b/g, 'masonry'],
    [/\b(\d+)\s*(?:gauge|gage|ga)\b/g, 'g-$1'], [/\b(?:gauge|gage|ga)\s*-?\s*(\d+)\b/g, 'g-$1'], [/\bcategory\s*(\d)/g, 'cat $1']
  ];
  var DROP = {}; ('a an any gauge and or of for the with in to as per by all dia diam diameter size sizes thick thickness thk length long wide width high height no nr supply only good best quality standard type local approved equivalent equal material bar').split(' ').forEach(function (w) { DROP[w] = 1; });
  ['type', 'bar', 'local', 'only', 'best', 'quality'].forEach(function (w) { delete DROP[w]; });   // these can tell two prices apart
  var UNIT = { mm: 1, cm: 10, m: 1000, mtr: 1000, ml: 1000 };
  function stem(w) { return w.length > 4 && !/\d/.test(w) ? w.replace(/ies$/, 'y').replace(/(sses|shes|ches|xes)$/, function (x) { return x.slice(0, -2); }).replace(/([^su])s$/, '$1') : w; }
  var memo = {}, memoN = 0;
  /* the words and the numbers of a name. A number is { v: as written, k: kind }: len = a length in mm, other kinds (inch, sq = mm2, a, w, kw, l ...) as written, '' = no unit */
  function read(name) {
    var key = low(name); if (memo[key]) return memo[key];
    var s = ' ' + key + ' ', nums = [], words = {};
    s = s.replace(/\((per|price per)\b[^)]*\)/g, ' ').replace(/[øØφϕΦ⌀]/g, ' dia ').replace(/²/g, '2').replace(/³/g, '3').replace(/[×*]/g, 'x').replace(/(\d),(\d{3})\b/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2').replace(/[“”″]|''/g, '"');
    SAME.forEach(function (x) { s = s.replace(x[0], x[1]); });
    function num(v, k) { v = Number(v); if (isFinite(v)) nums.push({ v: k === 'len' ? Math.round(v * 1000) / 1000 : v, k: k || '' }); return ' '; }
    function frac(t) { var m = /^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/.exec(t.trim()); return m ? (Number(m[1]) || 0) + m[2] / m[3] : Number(t); }
    s = s.replace(/((?:\d+[\s-]+)?\d+\/\d+|\d+(?:\.\d+)?)\s*(?:"|inch(?:es)?\b)/g, function (m, t) { return num(frac(t), 'in'); });
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:mm2|sq\.?\s?mm|mm sq)\b/g, function (m, v) { return num(v, 'sq'); });
    /* letters and a number that belong together: EGA-300, G 28, C-25, class 2, Cat 6 */
    s = s.replace(/\b(ega|g|c|ltz|cat|class|grade|type|pn|dn|fcu|ip)\s*[-:.]?\s*(\d+[a-z]?)\b(?!\s*x\s*\d)/g, function (m, a, b) { words[(a === 'grade' ? 'class' : a) + b] = 1; return ' '; });
    s = s.replace(/\b(class|grade|type)\s*[-:"'(]*\s*([a-z]|i{2,3}|iv|vi{1,3})\b/g, function (m, a, b) { words[(a === 'grade' ? 'class' : a) + b] = 1; return ' '; });
    /* sizes: 20x20x40 cm, 2 x 3 m, 10-12 cm, 12 mm. The unit at the end counts for all of them */
    s = s.replace(/\d+(?:\.\d+)?\s*(?:mm|cm|mtr|ml|m)?(?:\s*(?:x|-|to)\s*\d+(?:\.\d+)?\s*(?:mm|cm|mtr|ml|m)?)*(?![a-z0-9.])/g, function (t) {
      var parts = t.match(/\d+(?:\.\d+)?\s*(?:mm|cm|mtr|ml|m)?/g) || [], end = '';
      for (var i = parts.length - 1; i >= 0; i--) { var u = /[a-z]+$/.exec(parts[i]); if (u) end = u[0]; else if (end) parts[i] += end; }
      parts.forEach(function (p) { var m = /^(\d+(?:\.\d+)?)\s*([a-z]*)$/.exec(p); if (m) { if (m[2]) num(m[1] * UNIT[m[2]], 'len'); else num(m[1], ''); } });
      return ' ';
    });
    s = s.replace(/(\d+(?:\.\d+)?)\s*(kva|kw|kwh|a|amp|amps|w|watt|v|l|lit|litre|liter|ltr|kg|m2|m3|ga|pairs?|way|l\/s)\b/g, function (m, v, u) { return num(v, u.replace(/^amps?$/, 'a').replace('watt', 'w').replace(/^(lit|litre|liter|ltr)$/, 'l')); });
    s.split(/[^a-z0-9\u00c0-\uffff]+/).forEach(function (w) { if (!w) return; if (/^\d+$/.test(w)) { num(w, ''); return; } w = stem(w); if (w.length < 2 && !/^[tlivh]$/.test(w) || DROP[w]) return; words[w] = 1; });
    if (memoN++ > 6000) { memo = {}; memoN = 0; }
    return (memo[key] = { words: Object.keys(words), nums: nums });
  }
  function near(a, b) {   // one letter written wrong in a long word
    if (a.length < 7 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
    var i = 0, j = 0, bad = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++bad > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } }
    return bad + (a.length - i) + (b.length - j) <= 1;
  }
  function sameNum(x, y) { return x.k === y.k ? Math.abs(x.v - y.v) < 1e-6 : (x.k === '' || y.k === '') && (x.v === y.v || (x.k === 'len' || y.k === 'len') && (x.v === y.v * 10 || y.v === x.v * 10)); }
  function restNums(a, b) { var left = b.slice(), miss = []; a.forEach(function (x) { for (var i = 0; i < left.length; i++) if (sameNum(x, left[i])) { left.splice(i, 1); return; } miss.push(x); }); return { a: miss, b: left }; }
  /* { score 0..1, full: every word and number agrees }. rare: how much a word says, from weights() */
  function compare(a, b, rare) {
    var x = read(a), y = read(b), w = function (k) { return rare && rare[k] || (rare ? rare._ : 1); }, wa = 0, wb = 0, c = 0, left = y.words.slice(), extra = 0;
    x.words.forEach(function (k) {
      wa += w(k); var i = left.indexOf(k); if (i < 0) for (var j = 0; j < left.length; j++) if (near(k, left[j])) { i = j; break; }
      if (i >= 0) { c += w(k); left.splice(i, 1); } else extra++;
    });
    y.words.forEach(function (k) { wb += w(k); });
    var r = restNums(x.nums, y.nums), some = x.nums.length + y.nums.length;
    if (!c) return { score: 0, full: false };
    var s = 0.5 * (2 * c / (wa + wb)) + 0.5 * (c / Math.min(wa, wb));
    if (r.a.length && r.b.length) s *= 0.45;                                   // another size
    else if (some && (r.a.length || r.b.length)) s *= x.nums.length && y.nums.length ? 0.9 : 0.8;   // the size is not given on one side
    if (L.classDiffers(a, b)) s *= 0.45;
    return { score: s, full: !extra && !left.length && !r.a.length && !r.b.length };
  }
  function weights(list, key) {
    var df = {}, n = Math.max(1, list.length), o = { _: 1 + Math.log(n + 1) };
    list.forEach(function (e) { read(e[key]).words.forEach(function (k) { df[k] = (df[k] || 0) + 1; }); });
    Object.keys(df).forEach(function (k) { o[k] = 1 + Math.log((n + 1) / (1 + df[k])); });
    return o;
  }
  /* true / false, or null when a unit is not given: is the price in the file for the unit the entry is bought or used in? */
  function unitOk(kind, x, e) {
    if (kind !== 'materials' || !x.pUnit || !(e.pUnit || e.aUnit)) return null;
    var u = L.unitCanon(x.pUnit);
    return u === L.unitCanon(e.pUnit) || L.unitFit(x.aUnit || x.pUnit, e, kind) === true || u === L.unitCanon(e.aUnit) || (/^\d/.test(u) && L.unitCanon(u.replace(/^\d+/, '')) === L.unitCanon(e.aUnit));
  }
  /* the entries that could be this line, best first */
  function candidates(kind, x, list, rare, n) {
    var k = NAME[kind], nm = x[k], out = [];
    list.forEach(function (e) {
      var r = compare(nm, e[k], rare), u = unitOk(kind, x, e);
      L.aliasList(e).concat(e.local || []).forEach(function (a) { var q = compare(nm, a, rare); if (q.score > r.score) r = q; });
      if (r.score > 0.3) out.push({ entry: e, score: r.score * (u === false ? 0.85 : 1), full: r.full, unitOk: u });
    });
    return out.sort(function (a, b) { return (b.full - a.full) || b.score - a.score; }).slice(0, n || 5);
  }
  /* one row for each line of the file: { kind, x, how, to, sug }.
     how: 'same' (the same name, or a name remembered from before), 'match' (the same thing written another way), 'check' (the person decides; sug = the best guess), 'new'.
     to = the library entry the price goes to, null = a new item, undefined = not decided yet */
  function plan(lib, got) {
    var rows = [];
    KINDS.forEach(function (kind) {
      var k = NAME[kind], pf = PRICE[kind], list = lib[kind] || [], rare = weights(list, k), taken = {}, byName = {}, byAlias = {}, seen = {}, mine = [];
      list.forEach(function (e) { byName[low(e[k])] = byName[low(e[k])] || e; });
      list.forEach(function (e) { L.aliasList(e).concat(e.local || []).forEach(function (a) { byAlias[low(a)] = byAlias[low(a)] || e; }); });
      (got[kind] || []).forEach(function (x) {
        var n = low(x[k]), old = seen[n];
        if (old) { if (x[pf] > 0 || !(old.x[pf] > 0)) old.x = x; return; }      // the same name twice in the file: the last price counts, as before
        mine.push(seen[n] = { kind: kind, x: x });
      });
      function take(r, e, how) { r.how = how; r.to = e; taken[e.id] = r; }
      mine.forEach(function (r) { var e = byName[low(r.x[k])]; if (e && !taken[e.id]) take(r, e, 'same'); });
      mine.forEach(function (r) { if (r.how) return; var e = byAlias[low(r.x[k])]; if (e && !taken[e.id]) take(r, e, 'same'); });
      mine.forEach(function (r) {
        if (r.how) return;
        r.c = candidates(kind, r.x, list, rare);
        var full = r.c.filter(function (c) { return c.full && c.unitOk !== false; }), fit = full.filter(function (c) { return c.unitOk === true; });
        r.best = full.length === 1 ? full[0] : fit.length === 1 ? fit[0] : null;
      });
      /* two lines of the file for one entry (two brands of cement): neither is taken by itself */
      var want = {}; mine.forEach(function (r) { if (r.best) want[r.best.entry.id] = (want[r.best.entry.id] || 0) + 1; });
      mine.forEach(function (r) {
        if (r.how) return;
        var b = r.best; if (b && want[b.entry.id] === 1 && !taken[b.entry.id]) { take(r, b.entry, 'match'); return; }
        /* an entry that already gets its price from another line is still shown: better a question than the same material twice */
        var s = r.c.filter(function (c) { return c.score >= 0.6 && !taken[c.entry.id]; })[0] || r.c.filter(function (c) { return c.score >= 0.6; })[0];
        if (s) { r.how = 'check'; r.sug = s; } else { r.how = 'new'; r.to = null; }
      });
      mine.forEach(function (r) { delete r.c; delete r.best; rows.push(r); });
    });
    return rows;
  }
  /* the person's choice for one row: an entry, null (add as new) or 'skip'. An entry serves one line: a line that had it goes back to "check" */
  function choose(rows, r, to) {
    if (to && to !== 'skip') rows.forEach(function (q) { if (q !== r && q.kind === r.kind && q.to === to) { q.to = undefined; q.how = 'check'; delete q.sug; } });
    r.to = to; r.how = to === 'skip' ? 'skip' : to ? 'match' : 'new'; r.hand = true;
  }
  /* the list for mergePriceLib: a matched line carries the name of its entry, and its own name is remembered there for the next price list */
  function resolve(lib, got, rows) {
    var out = {}; Object.keys(got).forEach(function (k) { out[k] = got[k]; });
    KINDS.forEach(function (kind) {
      var k = NAME[kind], list = lib[kind] || [], own = {}; list.forEach(function (e) { own[low(e[k])] = 1; });
      out[kind] = [];
      rows.forEach(function (r) {
        if (r.kind !== kind || r.to === undefined || r.to === 'skip') return;
        var x = {}; Object.keys(r.x).forEach(function (f) { x[f] = r.x[f]; });
        var n = x[k];
        if (r.hand) list.forEach(function (e) { if (e !== r.to && L.aliasList(e).some(function (a) { return low(a) === low(n); })) e.alias = L.aliasList(e).filter(function (a) { return low(a) !== low(n); }).join('; '); });
        if (r.to) { if (!own[low(n)]) L.rememberName(r.to, kind, n); x[k] = r.to[k]; if (r.to.alias) x.alias = r.to.alias; }
        out[kind].push(x);
      });
    });
    return out;
  }
  /* is a name of the starter list already in this list, written another way? the entry, or null */
  function findSame(kind, x, list) {
    var f = candidates(kind, x, list, null, 9).filter(function (c) { return c.full && c.unitOk !== false; });
    return f.length === 1 ? f[0].entry : null;
  }
  return { plan: plan, choose: choose, resolve: resolve, candidates: candidates, compare: compare, weights: weights, findSame: findSame, unitOk: unitOk, read: read, NAME: NAME, PRICE: PRICE };
});
