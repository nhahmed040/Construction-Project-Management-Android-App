/* One word list for the whole app: the different ways to write the same thing (HCB, H.C.B, hollow block; chip wood, chipwood; ferro, rebar, deformed bar).
   Used by the matching of a BoQ with the rate analyses, by the import of a price list and by every search. What the person wrote is never changed: the words are only compared.
   Two things that are different (class B and C, corrugated and flat sheet, plain and deformed bar) must never be put together here: a wrong price is worse than a question. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBWords = factory();
})(this, function () {
  'use strict';
  /* the same thing, another way to write it. The form on the right is only for comparing */
  var SAME = [
    /* spelling */
    [/\bmas(?:sonar|onar|oner|aonr)y\b/g, 'masonry'], [/\bter{1,2}az{1,2}o\b/g, 'terrazzo'], [/\bporc(?:yline|ieline|elane|eline|elin|ieline)\b/g, 'porcelain'], [/\bsk[ei]rt(?:ing|ting)s?\b/g, 'skirting'], [/\bfac[ie]a\b/g, 'fascia'],
    [/\bmort[ea]rs?\b/g, 'mortar'], [/\btr[yi]?a?ch[aiy]t[iy]c\b/g, 'trachytic'], [/\bperipherial\b/g, 'peripheral'], [/\becualyptus\b|\beucaliptus\b/g, 'eucalyptus'], [/\bgalvani[sz]ed\b|\bgalavanized\b/g, 'galvanized'],
    [/\bcop{2}ings?\b/g, 'coping'], [/\bcills?\b/g, 'sill'], [/\bgungs?\b/g, 'gang'], [/\bdawn pipe|\bdown\s?-?\s?pipe/g, 'down pipe'], [/\bstair threads?\b/g, 'stair tread'], [/\bmarble threads?\b/g, 'marble tread'], [/\bparraf?fit\b|\bparapit\b/g, 'parapet'],
    [/\bxcavation\b|\bexcavat?ion\b|\bexc?avat?ion\b/g, 'excavation'], [/\binsilt\b/g, 'in silt'], [/\binroof\b/g, 'in roof'], [/\bcostruct\b|\bcosttruct\b/g, 'construct'], [/\btemperd\b/g, 'tempered'], [/\bstikers?\b/g, 'sticker'], [/\bgypsum bord\b/g, 'gypsum board'],
    [/\baluminum\b|\baluminium\b|\balumin[iu]+m\b/g, 'aluminium'], [/\bcolor(ed|s)?\b/g, 'colour$1'], [/\bgrey\b/g, 'gray'], [/\blabou?rers?\b|\blabor\b/g, 'labour'], [/\bforman\b/g, 'foreman'], [/\b(ass|asst|assist)\b\.?/g, 'assistant'], [/\bhelpers?\b/g, 'assistant'],
    [/\bbar benders?\b|\bbar binders?\b/g, 'barbender'], [/\btiles?\b/g, 'tile'],
    /* one word or two */
    [/\bchip\s?-?\s?woods?\b/g, 'chipwood'], [/\bply\s?-?\s?woods?\b|\bcompersato\b/g, 'plywood'], [/\bhard\s?-?\s?cores?\b/g, 'hardcore'], [/\btop\s?-?\s?soil\b/g, 'topsoil'], [/\bback\s?-?\s?fill/g, 'backfill'], [/\bform\s?-?\s?works?\b/g, 'formwork'], [/\bshuttering\b/g, 'formwork'],
    [/\bcart(?:ing)?\s*-?\s*away\b|\bcarta?way\b/g, 'cartaway'], [/\bout\s?-?\s?side\b/g, 'outside'], [/\bwater\s?-?\s?proof(ing)?\b/g, 'waterproof$1'], [/\bstair\s?-?\s?cases?\b/g, 'staircase'], [/\bhand\s?-?\s?rails?\b/g, 'handrail'], [/\bcobble\s?-?\s?stones?\b/g, 'cobblestone'], [/\bcurb\s?-?\s?stones?\b|\bkerb\s?-?\s?stones?\b|\bkerbs?\b/g, 'curb'],
    [/\bout let\b/g, 'outlet'], [/\bu-pvc\b|\bunplastici[sz]ed pvc\b/g, 'upvc'], [/\bp\.v\.c\b\.?/g, 'pvc'],
    /* blocks */
    [/\bhollow (?:concrete |cement )?blocks?\b|\bh\.?\s?c\.?\s?b\b\.?/g, 'hcb'], [/\bhcb\s*\(?hcb\)?/g, 'hcb'], [/\bsolid\s?(?:(?:concrete |cement )?blocks?|cb)\b/g, 'scb'], [/\bs\.?c\.?b\b\.?/g, 'scb'],
    /* cement */
    [/\bordinary portland cement\b|\bportland cement\b(?=.*\bopc\b)|\bcement ordinary portland\b/g, 'cement opc'], [/\bportland pozz?ol?an[ai]?c? cement\b|\bpozz?ol?an[ai]?c? portland cement\b|\bportland pozz?ol?an[ai]?c?\b/g, 'cement ppc'],
    /* bars. Ferro and berga are the names of the market */
    [/\b(?:deformed|def\.?|ribbed) (?:reinforcement |reinforcing |steel |iron )?(?:bars?|steel|rebars?)\b|\bre-?\s?bars?\b|\breinforc(?:ement|ing) (?:steel )?bars?\b|\bferr?os?\b|\bbergas?\b/g, 'rebar'],
    [/\bdeformed\b/g, 'rebar'], [/\brebar(?:\s+rebar)+\b/g, 'rebar'], [/\bbinding wires?\b|\btying wires?\b|\btie wires?\b/g, 'bindwire'],
    /* sheets */
    [/\bcorrugated (?:galvanized )?iron (?:sheets?|roofing)\b|\bcorrugated iron\b|\bc\.\s?i\.\s?s\b\.?|\bc\.\s?i\.\s?sheets?\b/g, 'cis'], [/\bcis sheets?\b/g, 'cis'], [/\bcis(?:\s*\(?cis\)?)+/g, 'cis'], [/\bgalvanized iron\b|\bg\.i\b\.?/g, 'gi'],
    [/\bblack iron sheets?\b(?:\s*\(?lamera\)?)?|\blamera\b/g, 'black iron sheet'], [/\b(\d+)\s*(?:gauge|gage|ga)\b/g, 'g-$1'], [/\b(?:gauge|gage|ga)\s*-?\s*(\d+)\b/g, 'g-$1'],
    /* other names of the market */
    [/\bzigba timber\s*\(?morale\)?|\bmorale\b/g, 'zigba timber'], [/\bplastic washers?\s*\(?gomini\)?|\bgomini\b/g, 'plastic washer'], [/\bhinges?\s*\(?torno\)?|\btorno\b/g, 'hinge'], [/\blumux\b(?!\s*soffit)/g, 'ribbed sheet soffit'],
    [/\bkolmos?\b/g, 'ridge'], [/\bangular[ei]s?\b/g, 'corner list'], [/\bch[ei]r[ei]ras?\b|\bcenter list\b/g, 'centre list'], [/\bfermos?\b|\b(?:metal|glazing|glass) beads?\b/g, 'bead'],   // as the owner of the app uses them on site
    [/\bcategory\s*(\d)/g, 'cat $1']
  ];
  /* the small line under a material: what people call it on the market (a search finds these by the list above) */
  var LOCAL = [[/^deformed bar/i, 'Ferro, berga'], [/^zigba timber/i, 'Morale'], [/^hinge/i, 'Torno'], [/^black iron sheet/i, 'Lamera'], [/^ribbed sheet soffit/i, 'Lumux'], [/^plywood/i, 'Compersato'], [/ridge cover/i, 'Kolmo'], [/^corner list/i, 'Angulare'], [/^centre list/i, 'Cherera']];
  function localOf(name) { var r = LOCAL.filter(function (x) { return x[0].test(String(name || '')); })[0]; return r ? r[1] : ''; }
  var memo = {}, n = 0;
  /* the text in small letters with one form for each thing. Sizes stay as written */
  function one(s) {
    var k = ' ' + (s == null ? '' : s); if (memo[k] !== undefined) return memo[k];
    var t = k.toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/[øØφϕΦ⌀¯]/g, ' dia ').replace(/[×*•]/g, 'x').replace(/[“”″]|''/g, '"');
    SAME.forEach(function (x) { t = t.replace(x[0], x[1]); });
    if (++n > 6000) { memo = {}; n = 1; }
    return (memo[k] = t.trim());
  }
  /* every length in mm: "15 cm" and "150mm" are one, "60x60 cm" is 600mm 600mm, f110mm is 110mm, "Dia. 8 deformed" is 8mm */
  function sizes(t) {
    function mm(v, u) { return Math.round(parseFloat(v) * (u === 'cm' ? 10 : u === 'mm' || u === 'ml' ? 1 : 1000) * 100) / 100 + 'mm'; }
    return t.replace(/\bsqmm\b|\bsq\.?\s?mm\b/g, 'mm2').replace(/\bf(?=\d+(?:\.\d+)?\s*mm\b)/g, '')
      .replace(/\b(?:dia|diam|diameter|dim)\b\.?\s*(\d+)(?!\s*(?:mm|cm|m\b|\d|\.\d|-|,|\/|"|inch|x))/g, 'dia $1mm')
      .replace(/(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(cm|mm)\b/g, '$1$3 $2$3')
      .replace(/((?:\d+(?:\.\d+)?\s*(?:mm|cm)?\s*x\s*)+\d+(?:\.\d+)?)\s*(cm|mm)(?!\d)/g, function (m, l, u) { return ' ' + l.split(/\s*x\s*/).map(function (p) { return /m$/.test(p) ? p : p + u; }).join(' ') + ' '; })
      .replace(/(\d+(?:\.\d+)?)\s*(cm|mm|mtr|ml|m)\b(?!2|3)/g, function (m, v, u) { return mm(v, u); });
  }
  function has(text, w) { var i = -1; if (/^[a-z]$/.test(w)) return new RegExp('\\b' + w + '\\b').test(text); if (!/^\d/.test(w)) return text.indexOf(w) >= 0; while ((i = text.indexOf(w, i + 1)) >= 0) if (!i || !/[\d.]/.test(text.charAt(i - 1))) return true; return false; }   // "8" is not in "18"
  /* a search: every word is in the text, as written or written the other way. finder(q)(text) */
  function finder(q) {
    var raw = String(q || '').toLowerCase().trim(), a = raw.split(/\s+/).filter(Boolean), b = raw ? sizes(one(raw)).split(/[\s,;()]+/).filter(Boolean) : [], dia = /^(dia|diam|diameter)\.?$/;
    b = b.filter(function (w) { return !dia.test(w); });
    return function (text) {
      if (!a.length) return true;
      var t = String(text || '').toLowerCase(); if (a.every(function (w) { return has(t, w); })) return true;
      if (!b.length) return false;
      var u = sizes(one(t)); return b.every(function (w) { return has(u, w); });
    };
  }
  return { one: one, sizes: sizes, finder: finder, localOf: localOf, SAME: SAME };
});
