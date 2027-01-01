/* The price list of a zone construction authority (West Hararghe: "MATERIAL PRICE LIST", "Average Price At Chiro (Excl. VAT)", and a sheet of daily labour costs).
   A file made for the app (the Oromia market survey, for one) may also have a "Brand" column, the names of the library itself, and a sheet "Equipment" with "Daily rent".
   read()  finds such a list in a workbook: the place, the priced lines with their full name (the heading goes before "SIZE 20 MM"), and the wages; null when the file is another kind of list.
   plan()  says which line gives the price of which material of the price library, converted to the unit the library uses.
   apply() puts them in as prices of that place, beside the prices that are there. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'), require('./price-match.js'), require('./starter-lib.js'));
  else root.CBAreaList = factory(root.CBLogic, root.CBPriceMatch, root.CBStarter);
})(this, function (L, PM, ST) {
  'use strict';
  function txt(v) { return String(v == null ? '' : v).replace(/[‘’´`]/g, "'").replace(/[“”″]/g, '"').replace(/\s+/g, ' ').trim(); }
  function num(v) { if (typeof v === 'number') return v; var s = txt(v).replace(/,/g, ''); return s && isFinite(Number(s)) ? Number(s) : null; }
  /* a line that needs its heading: "SIZE 1.5 MM", '3/4"', "0.30 MM THICK ..." */
  function bare(n) { return /^(size\b|\d|dia\b)/i.test(n); }
  /* does the name say nothing without its heading? */
  function needs(n, sec) { return /^size\b/i.test(n) || !/[a-z]/i.test(n.replace(/\d+/g, ' ').replace(/\b(mm|cm|ml|m|x|dia|thick|thk|lit(er|re)s?)\b/gi, '')) || (/glass/i.test(sec) && !/glass/i.test(n) && bare(n)); }
  function unitOf(s) { return txt(s).toLowerCase().replace(/\.$/, '').replace(/²/g, '2').replace(/³/g, '3').replace(/^(pcs?|pes|dcs|no|pcs\(6m\))\.?$/, 'pcs').replace(/^mi$/, 'ml').replace(/^met$/, 'ml').replace(/^gal$/, 'gal'); }
  function read(sheets) {
    var out = { place: '', date: '', exVat: false, lines: [], labour: [], equipment: [], blank: 0 }, found = false;
    (sheets || []).forEach(function (sh) {
      (sh.rows || []).slice(0, 8).forEach(function (r) { var d = /price date:?\s*(\d{4}-\d\d-\d\d)/i.exec((r || []).map(txt).join(' ')); if (d && !out.date) out.date = d[1]; });
      var rows = sh.rows || [], h = -1, cD = -1, cU = -1, cP = -1, cB = -1;
      for (var i = 0; i < Math.min(rows.length, 15) && h < 0; i++) {
        var r = (rows[i] || []).map(function (c) { return txt(c).toLowerCase(); });
        cD = r.findIndex(function (c) { return /^material( list)?\b.*description|^material list/.test(c); }); cU = r.indexOf('unit'); cB = r.findIndex(function (c) { return /^brand\b/.test(c); }); cP = r.findIndex(function (c) { return /price at\b/.test(c); });
        if (cD >= 0 && cU >= 0 && cP >= 0) h = i;
      }
      if (h >= 0) {
        found = true;
        var hd = txt(rows[h][cP]), m = /price at\s+([^()]+?)\s*(?:\(|$)/i.exec(hd); out.place = m ? m[1].trim() : ''; out.exVat = /excl/i.test(hd);
        var sec = '', unit = '', last = '';
        for (var k = h + 1; k < rows.length; k++) {
          var row = rows[k] || [], n = txt(row[cD]), u = txt(row[cU]), p = num(row[cP]);
          if (!n && !(p > 0)) continue;
          var next = txt((rows[k + 1] || [])[cD]);
          /* a heading: no unit and no price, or the lines under it are only sizes */
          if (n && !bare(n) && !u && (!(p > 0) || /^size/i.test(next))) { sec = n; unit = ''; last = ''; continue; }
          if (n && !u && !(p > 0) && !bare(n)) continue;
          if (u && u !== '"' && !/^\d\d$/.test(u) && !/^unit$/i.test(u)) unit = unitOf(u);
          if (/^(hdp|(vertical )?water tanker)/i.test(n)) sec = n.replace(/\bsize\b.*|\(?\s*\d+\s*liter.*/i, '').trim();
          if (!(p > 0)) { out.blank++; if (n) last = n; continue; }
          var full = !n ? 'METAL BRACKETS for ' + last : /^metal brackets?$/i.test(n) && last ? 'METAL BRACKETS for ' + last : sec && needs(n, sec) ? sec + ' ' + n : n;
          var ln = { name: full.slice(0, 120), unit: unit, price: p }; if (cB >= 0) ln.brand = txt(row[cB]).slice(0, 60); out.lines.push(ln);
          if (n && !/^metal brackets?$/i.test(n)) last = n;
        }
      }
      for (var j = 0; j < Math.min(rows.length, 15); j++) {
        var q = (rows[j] || []).map(function (c) { return txt(c).toLowerCase(); }), cT = q.findIndex(function (c) { return /^labou?rer by trade|^trade/.test(c); }), cW = q.findIndex(function (c) { return /daily cost/.test(c); });
        if (cT < 0 || cW < 0 || cT === cW || !/by trade/.test(q[cT])) continue;
        found = true;
        for (var z = j + 1; z < rows.length; z++) { var tn = txt((rows[z] || [])[cT]), w = num((rows[z] || [])[cW]); if (tn && w > 0) out.labour.push({ name: tn, wage: w }); }
        break;
      }
      for (var y = 0; y < Math.min(rows.length, 15); y++) {
        var qe = (rows[y] || []).map(function (c) { return txt(c).toLowerCase(); }), cE = qe.indexOf('equipment'), cR = qe.findIndex(function (c) { return /^daily rent/.test(c); });
        if (cE < 0 || cR < 0) continue;
        for (var v = y + 1; v < rows.length; v++) { var en = txt((rows[v] || [])[cE]), rn = num((rows[v] || [])[cR]); if (en && rn > 0) out.equipment.push({ name: en, rental: rn }); }
        break;
      }
    });
    return found && (out.lines.length || out.labour.length) ? out : null;
  }
  function bar(d) { return Math.round(12 * d * d / 162.2 * 1000) / 1000; }   // kg of one 12 m bar
  var IN = { '1/2': '1/2', '3/4': '3/4', '1': '1', '1 1/4': '1 1/4', '2': '2' };
  /* [wording, material(s) of the library, brand or kind, how many library units one unit of the file holds, what that number rests on, true = ask first]
     material and number may be worked out from the wording (m = the match) */
  var RULES = [
    [/^NATIONAL PPC/, 'Cement - PPC', 'National'], [/^NATIONAL OPC/, 'Cement - OPC', 'National'], [/^TUREE OPC/, 'Cement - OPC', 'Turee'], [/^GIFT NAILS .*5 ?CM/, 'Nails 5-15 cm', 'Gift'],
    [/^WATER$/, 'Water'], [/^SAND from (.+)/i, 'Sand', function (m) { return m[1]; }], [/^SAND$/, 'Sand'], [/^RED ASH/, 'Red ash (pumice)', 'Matahara'], [/^TRACHYTIC STONE ?\(BLACK\) ?(.*)/i, 'Trachytic stone', function (m) { return 'black ' + m[1]; }], [/^TRACHYTIC STONE ?\(WHITE\)/, 'Trachytic stone', 'white'],
    [/^HARDCORE BLACK/, 'Basaltic stone'], [/^STONE WHITE FROM (.+)/, 'White stone', function (m) { return m[1]; }], [/^WHITE CEMENT/, 'White cement', '', null, '', true], [/^GYPSUM EXTRA/, 'Gypsum powder (chack)', 'Gypsum Extra'], [/^SELECTED MATERIAL/, 'Selected material'],
    [/^AGGREGATE\b/, 'Aggregate size (00, 01, 02 & 03)'], [/TIMBER FORMWORK/, 'Timber formwork 25 mm'], [/DIA 6 MM PLAIN/, 'Plain bar 6 mm'],
    [/DIA (8|10|12|14|16|20|24) MM DEFORMED/, function (m) { return 'Deformed bar ' + m[1] + ' mm'; }, '', function (m, u) { return u === 'berga' ? bar(+m[1]) : null; }, 'one bar (berga) = 12 m'],
    [/^BLACK ANNEALED.*SIZE 1\.5 MM/, 'Binding wire, black annealed 1.5 mm'], [/^BLACK ANNEALED.*SIZE 2\.5 MM/, 'Black wire 2.5 mm'], [/ORDINARY BRICK/, 'Ordinary brick'],
    [/HCB-SIZE 10X20X40 ?CM/, 'HCB 10 cm, class C'], [/HCB-SIZE 15X20X40 ?CM/, 'HCB 15 cm, class C'], [/HCB-SIZE 20X20X40 ?CM/, 'HCB 20 cm, class C'],
    [/^G-? ?(28|30|32|35) -?C\.I\.SHEET ROOF COVE?R? ?(.*)/i, function (m) { return 'Corrugated iron sheet G-' + m[1]; }, function (m) { return m[2]; }, 1.8, 'one sheet = 2.0 x 0.9 m'],
    [/^DOME HEADED/, 'Dome-headed roofing nails'], [/^METAL BONDA/, 'Metal bonda'], [/^PLASTIC WASHER/, 'Plastic washer (gomini)'],
    [/(0\.\d\d) MM THICK GALVANIZED EGA (300|400|500|600|700)/, function (m) { return 'EGA ' + m[2] + ' roof sheet ' + m[1] + ' mm'; }],
    [/^METAL BRACKETS for PVC DOWN PIPE.*110/, 'Metal bracket for 110 mm pipe'], [/^METAL BRACKETS for .*GUTTER/, 'Metal bracket'], [/^FIXERS?$/, 'Fixer'],
    [/^PVC DOWN PIPE, DIAMETER 75/, 'PVC down pipe 75 mm', '', 6, 'one pipe = 6 m'], [/^PVC DOWN PIPE, DIAMETER 110/, 'PVC down pipe 110 mm', '', 6, 'one pipe = 6 m'], [/^PVC DOWN PIPE, DIAMETER 150/, 'PVC down pipe 150 mm', '', 6, 'one pipe = 6 m'],
    [/^2?8 GALVANIZED STEEL ROOF RIDGE.*33/, 'Ridge cover G-28, 33 cm wide'], [/^3?0 GALVANIZED STEEL ROOF RIDGE.*33/, 'Ridge cover G-30, 33 cm wide'],
    [/LUMUX\) G-(28|32)/, function (m) { return 'Ribbed sheet soffit G-' + m[1]; }, 'Lumux', 1, 'one sheet = 1 x 1 m'],
    [/^28 GALVANIZED STEEL FLASHING, DEVELOPMENT LENGTH 67/, 'Flashing G-28, 67 cm wide'], [/^30 GALVANIZED STEEL FLASHING, DEVELOPMENT LENGTH 50/, 'Flashing G-30, 50 cm wide'], [/^30 GALVANIZED STEEL FLASHING, DEVELOPMENT LENGTH 67/, 'Flashing G-30, 67 cm wide'],
    [/^(?:SQUARE|RECTANGULAR) HOLLOW SECTION.* SIZE (20 X 20 X 1\.5|30 X 30 X 2|30 X 30 X 2\.5|40 X 40 X 2|80 X 80 X 3) ?MM/, function (m) { return 'Square tube (RHS) ' + m[1].replace(/ /g, '').toLowerCase() + ' mm'; }, '', 6, 'one piece = 6 m'],
    [/^ANGEL IRON SIZE 30 X 30 X 3 ?MM/, 'Angle iron 30x30x3 mm', '', 6, 'one piece = 6 m'], [/L-PROFILE SIZE 38 X 38 X 1\.2/, 'LTZ L-section 38 mm', '1.2 mm thick', 6, 'one piece = 6 m'], [/T-PROFILE 38 X 38 X 1\.2/, 'LTZ T-section 38 mm', '1.2 mm thick', 6, 'one piece = 6 m'],
    [/BLACK IRON\).* SIZE 2000 X 1000 X 1\.0 MM/, 'Black iron sheet 1 mm', '', 2, 'one sheet = 2 x 1 m'], [/^BARBED WIRE.*ROLL-(\d+)M/, 'Barbed wire', function (m) { return m[1] + ' m roll'; }, function (m) { return +m[1]; }, 'length of the roll as written'],
    [/^HINGE \(TORNO\)/, 'Hinge', 'Torno'], [/^ELECTRODE ?\(2\.5\)/, 'Welding electrode 2.5 mm'], [/^CYLINDERICAL LOCK ?\(WITHOUT BOARD/, 'Cylindrical lock (without board)'], [/CYLINDERICAL WITH BOARD/, 'Cylindrical lock'], [/CYLINDERICAL LOCK \((\w+) BRAND/, 'Cylindrical lock', function (m) { return m[1]; }],
    [/^J-BOLT AND NUT/, 'J-bolt'], [/^WASHER$/, 'Washer'], [/^BOLT & NUTS SIZE DIA (12|16) ?MM/, function (m) { return 'Bolt M' + m[1] + ' with nut and washer (per piece)'; }],
    [/^CHIP WOOD SIZE 8 MM/, 'Chipwood 8 mm', '', 0.36, 'one piece = 60 x 60 cm'], [/^PVC CEILING/, 'PVC ceiling'], [/^HARDBORD FISIT/, 'Fyzit (hardboard)', '', 2.98, 'one board = 1.22 x 2.44 m'], [/^MDF 18MM/, 'MDF board', '18 mm', 2.98, 'one board = 1.22 x 2.44 m'],
    [/^ZIGBA PURLIN SIZE 4 X 5/, 'Zigba timber 4x5 cm'], [/SIZE 5 X 7CM ?\(MORALE/, 'Zigba timber 5x7 cm'], [/^CORNER LIST/, 'Corner list'], [/^CENTER LIST/, 'Centre list'],
    [/^EUCALYPTUS WOOD SIZE DIA\. (6-8|8-10|10-12) ?CM/, function (m) { return 'Eucalyptus pole ' + m[1] + ' cm'; }, '', 6, 'one pole = 6 m'],
    [/30X30CM TERRAZO TILES$/, ['Terrazzo tile', 'Terrazzo tile 3 cm'], '30x30 cm'], [/^CERAMIC TILES SIZE 60X60CM$/, ['Ceramic tile 9 mm', 'Ceramic tile 10 mm'], '60x60 cm'], [/^CERAMIC TILES SIZE 30 X 30CM$/, ['Ceramic tile 7 mm', 'Ceramic tile 8 mm'], '30x30 cm'],
    [/SIZE (3|4|5|6) MM\. THICK CLEAR$/, function (m) { return 'Clear glass ' + m[1] + ' mm'; }], [/4 MM MIRROR/, 'Mirror 4 mm'], [/^PUTTY$/, ['Putty', 'Putty (glazing)']],
    [/^SUPPER PLASTIC PAINT ?\(WATER/, 'Plastic paint', 'Super', null, 'one gallon = 3.785 lit'], [/^SUPPER PAINTS ENAMEL/, 'Synthetic paint', 'Super', null, 'one gallon = 3.785 lit'],
    [/^ANTI-RUST PRIMER RED/, 'Anti-rust primer', 'Red', null, 'one gallon = 3.785 lit'], [/^ANTI-RUST PRIMER$/, 'Anti-rust primer', '', null, 'one gallon = 3.785 lit'], [/^ALKYD VARNISH/, 'Varnish'], [/^THINNER/, 'Thinner'], [/^MOULD OIL/, 'Mould oil'], [/^GLUE$/, 'Adhesive glue'], [/^GLUE \(SOLID/, 'Animal glue'],
    [/^GS GATE VALVES.* SIZE (1\/2|3\/4|1|1 1\/4|2)"$/, function (m) { return 'Gate valve ' + IN[m[1]] + '"'; }, 'GS, Italy'], [/FLEXIBLE PIPE \(SHORT\)/, 'Flexible pipe 1/2" (short)'],
    [/UPVC ELBOW 50MM 90/, 'UPVC elbow 50 mm'], [/UPVC ELBOW 110MM 90/, 'UPVC elbow 110 mm 90 deg'], [/UPVC TEE (50|110)MM/, function (m) { return 'UPVC tee ' + m[1] + ' mm'; }], [/GS CLAMP (50|75|110)MM/, function (m) { return 'Pipe clamp ' + m[1] + ' mm'; }],
    [/^SOAP HOLDER ?(.*)/, 'Soap tray / holder', function (m) { return m[1]; }], [/^SOFT HOLDER ?(.*)/, 'Toilet paper holder', function (m) { return m[1]; }], [/^TOWLE HANGER ?(.*)/, 'Chrome towel hanger', function (m) { return m[1]; }],
    [/^HAND WASH BASIN 45X55 CM (.+)/, 'Hand wash basin 45x55 cm', function (m) { return m[1]; }], [/^WATER CLOSET: ?LOW FLASH ?\(([A-Z ]+?)(?: [\dX]+)?\)/, 'Low-level WC suite (pan, cistern, seat)', function (m) { return m[1]; }], [/SHOWER PLATE 70X70/, 'Shower plate 70x70'], [/WATER HEATER 50 L/, 'Electric water heater 50 L'], [/^SYPHONY HANDWASH DRAIN SINGLE/, 'Syphon hand-wash drain, single'],
    [/20MM (RAK CHINA)/, 'PPR pipe 20 mm, 4 m length', function (m) { return m[1]; }, 4, 'one pipe = 4 m'], [/^PPR PIPE (20|25|32|40|50|63)MM ?(RAK(?: TURKEY)?)?/, function (m) { return 'PPR pipe ' + m[1] + ' mm, 4 m length'; }, function (m) { return m[2] || ''; }, 4, 'one pipe = 4 m'],
    [/^PPR TEE (20|25|32|40|50|63)MM ?(RAK)?/, function (m) { return 'PPR tee ' + m[1] + ' mm'; }, function (m) { return m[2] || ''; }], [/^PPR ELBOW (20|25|32|40|50|63) ?MM 90/, function (m) { return 'PPR elbow ' + m[1] + ' mm 90 deg'; }], [/^PPR SOCKET (20|25|32|40|50|63)MM/, function (m) { return 'PPR socket ' + m[1] + ' mm'; }],
    [/^PP?VC VENT CUP (50|110)MM/, function (m) { return 'PVC vent cap ' + m[1] + ' mm'; }], [/\b(40|50|75|110) MM\.? DIA\.?( PVC PIPE)?$/, function (m) { return 'PVC pipe ' + m[1] + ' mm, 6 m length'; }, '', 6, 'one pipe = 6 m'],
    [/^VERTICAL WATER TANKER.* 5000 LITER/, 'Plastic water tank 5 m3'], [/^HDP.*?(3\/4|1 1\/2|\b1)"$/, function (m) { return 'HDPE pipe ' + { '3/4': 25, '1': 32, '1 1/2': 50 }[m[1]] + ' mm'; }]
  ];
 /* made LTZ windows and doors: the list has one price per m2 for a profile. It is taken as the plain window; a grill and a metal sheet cost more.
     g, s = the part of the window or door that has a grill, a sheet. The two percentages come from the prices of the same list: about 5 m of 20x20x1 mm square tube per m2 (200 birr/m), and a 0.8 mm sheet of 2 m2 (2,500 birr) */
  var MADE = [['window without grill', 0, 0], ['window with grill', 1, 0], ['door half covered with metal sheet, without grill', 0, 0.5], ['door half covered with metal sheet, with grill', 0.5, 0.5], ['door fully covered with metal sheet', 0, 1]], GRILL = 20, SHEET = 20;
  /* 50 mm imitation profile: the sizes of the list (10x15 to 20x15) are not this one and are much cheaper; the owner of the app gives 10,000 birr per m2 as the starting price */
  var IMIT = 10000;
  function made(r, grill, sheet) { r.price = round(r.mk.base * (1 + (r.mk.g * grill + r.mk.s * sheet) / 100)); r.more = Math.round((r.mk.g * grill + r.mk.s * sheet) * 100) / 100; }
  /* other percentages for the grill and the sheet */
  function ratios(pl, grill, sheet, imit) { pl.rows.forEach(function (r) { if (r.mk && r.mk.own && imit != null) { r.mk.base = imit > 0 ? imit : 0; r.line.price = r.mk.base; } if (r.mk) made(r, grill > 0 ? grill : 0, sheet > 0 ? sheet : 0); }); return pl; }
  var TRADES = [[/^bar bender$/i, 'Bar Bender'], [/^carpenter ass/i, 'Assistant Carpenter'], [/^carpenter$/i, 'Carpenter'], [/^chisl?er$/i, 'Chiseler'], [/^(dl|daily labou?r(er)?)$/i, 'Daily Labour'], [/^electrician helper/i, 'Assistant Electrician'], [/^electrician$/i, 'Electrician'], [/^fore?man$/i, 'Foreman'], [/^gang chief/i, 'Gang Chief'], [/^glaz/i, 'Glazier'],
    [/^mason ass/i, 'Assistant Mason'], [/^mason$/i, 'Mason'], [/^mixer oper/i, 'Mixer Operator'], [/^painter ass/i, 'Assistant Painter'], [/^painter$/i, 'Painter'], [/^plasterer ass/i, 'Assistant Plasterer'], [/^plasterer$/i, 'Plasterer'], [/^plumber helper/i, 'Assistant Plumber'], [/^plumber$/i, 'Plumber'], [/^till?er ass/i, 'Assistant Tiler'], [/^till?er$/i, 'Tiler'],
    [/^truck driver/i, 'Truck Driver'], [/^equipment operator i$/i, 'Equipment Operator I'], [/^equipment operator ii$/i, 'Equipment Operator II'], [/^vibrator oper/i, 'Vibrator Operator'], [/^welder$/i, 'Welder'], [/^welder ass/i, 'Assistant Welder'], [/^aluminium worker$/i, 'Aluminium Worker'], [/^aluminium worker ass/i, 'Assistant Aluminium Worker'], [/^mud worker/i, 'Mud Worker']];
  var MASS = { kg: 1, qtl: 100, ton: 1000 }, BASE = { pcs: 'no', gal: 'gal', berga: 'berga' };
  /* "15m3" = 15 of m3, "25kg" = 25 of kg, "4ml" = 4 of m */
  function amount(u) { var m = /^(\d+(?:\.\d+)?)\s*(.+)$/.exec(u || ''), w = m ? m[2] : u; return { n: m ? +m[1] : 1, u: BASE[w] || L.unitCanon(w) }; }
  /* the price for one price unit of the library entry, or null when the units cannot be brought together. hold = analysis units in one unit of the file, when a rule knows it */
  function toEntry(price, unit, e, hold) {
    var conv = e.conv > 0 ? e.conv : 1, an = e.aUnit || e.pUnit, a = amount(unit), b = amount(unitOf(an));
    if (hold > 0) return price / hold * conv;
    if (a.u === b.u) return price / a.n * conv / b.n;
    if (MASS[a.u] && MASS[b.u]) return price / (a.n * MASS[a.u]) * MASS[b.u] * conv;
    if (a.u === 'gal' && b.u === 'l') return price / 3.785 * conv;
    var p = amount(unitOf(e.pUnit)); if (a.u === p.u && a.n === p.n) return price;
    return null;
  }
  function round(v) { return v >= 100 ? Math.round(v * 100) / 100 : Math.round(v * 10000) / 10000; }
  function nice(s) { s = txt(s); return s === s.toUpperCase() ? s.split(' ').map(function (w, i) { return w.length <= 3 || /\d/.test(w) ? w : i ? w.toLowerCase() : w.charAt(0) + w.slice(1).toLowerCase(); }).join(' ') : s; }
  function brandName(s) { return txt(s).split(' ').map(function (w) { return w.length > 3 && w === w.toUpperCase() && !/\d/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w; }).join(' '); }
  /* a 5000 litre tank cheaper than the 3000 litre one of the same kind: a typing mistake */
  function odd(ln, all) { var m = /^(.*?)(\d+) ?LITER/i.exec(ln.name); return !!m && all.some(function (o) { var q = /^(.*?)(\d+) ?LITER/i.exec(o.name); return q && q[1].replace(/\W/g, '').slice(0, 11) === m[1].replace(/\W/g, '').slice(0, 11) && +q[2] < +m[2] && o.price > ln.price; }); }
  function starter(name) { return ST ? ST.materials.filter(function (r) { return r[0] === name; })[0] : null; }
  /* rows: { line, name (of the library), entry (or null: made from the starter list), brand, price (for the entry's price unit), pUnit, basis, ask }; rest: the lines nothing in the library answers to */
  function plan(lib, list) {
    var rows = [], rest = [], seen = {};
    list.lines.forEach(function (ln) {
      var hit = null, m = null, got = 0;
      /* a file with a brand column is made for the app: its lines have the names of the library itself */
      if (ln.brand !== undefined && L.nameNow('materials', ln.name) !== ln.name) ln = Object.assign({}, ln, { name: L.nameNow('materials', ln.name) });   // a file made before the names were cleared up
      var jn = ln.brand !== undefined && L.JOINED[ln.name]; if (jn && (jn[1] === 1 || jn[1] === 3.785)) ln = Object.assign({}, ln, { name: jn[0] });   // a name from before the repeated materials were joined
      var own = ln.brand === undefined ? null : lib.materials.filter(function (y) { return y.desc.toLowerCase() === ln.name.toLowerCase(); })[0];
      if (own || ln.brand !== undefined && starter(ln.name)) { put(ln.name, own || null, ln.brand || '', null, '', false); if (got) return; }
      for (var i = 0; i < RULES.length && !hit; i++) { m = RULES[i][0].exec(ln.name); if (m) hit = RULES[i]; }
      var lz = /^LTZ SIZE (28|38) X \1 X (\d(?:\.\d+)?)/.exec(ln.name);
      if (lz && ln.unit === 'm2') MADE.forEach(function (d) { var n0 = rows.length; put('LTZ ' + lz[1] + ' ' + d[0] + ' (made)', find(lib, 'LTZ ' + lz[1] + ' ' + d[0] + ' (made)'), lz[2] + ' mm thick', null, '', false); if (rows.length > n0) { var r = rows[n0]; r.mk = { base: r.price, g: d[1], s: d[2] }; made(r, GRILL, SHEET); } });
      function put(name, entry, brand, hold, basis, ask) {
        var s = entry ? null : starter(name), e = entry || (s ? { desc: s[0], pUnit: s[1], aUnit: s[2], conv: s[3] } : null); if (!e) return;
        var pr = toEntry(ln.price, ln.unit, e, hold); if (!(pr > 0)) return;
        got++;
        var k = e.desc.toLowerCase() + '|' + String(brand || '').toLowerCase(); if (seen[k]) return; seen[k] = 1;   // the same thing again (metal brackets under every gutter)
        rows.push({ line: ln, name: e.desc, entry: entry, brand: brand || '', price: round(pr), pUnit: e.pUnit, basis: Math.abs(pr - ln.price) > 1e-9 && basis ? basis : '', ask: !!ask });
      }
      if (got) return;
      if (hit) {
        var nm = typeof hit[1] === 'function' ? hit[1](m) : hit[1], br = typeof hit[2] === 'function' ? hit[2](m) : hit[2], hold = typeof hit[3] === 'function' ? hit[3](m, ln.unit) : hit[3];
        br = brandName(br);
        [].concat(nm).forEach(function (n) { put(n, find(lib, n), br, hold, hit[4], hit[5]); });
      } else {
        /* another wording: only a sure match, as for any other price list */
        var e = PM.findSame('materials', { desc: ln.name, pUnit: ln.unit }, lib.materials); if (e) put(e.desc, e, '', null, '', false);
      }
      if (!got) rest.push(ln);
    });
    if (rows.some(function (r) { return r.mk; })) MADE.forEach(function (d) {
      var n = 'LTZ 50 imitation ' + d[0] + ' (made)', e = find(lib, n), s = e || starter(n); if (!s) return;
      var r = { line: { name: '50 mm imitation profile', unit: 'm2', price: IMIT }, name: e ? e.desc : n, entry: e, brand: '', pUnit: e ? e.pUnit : s[1], basis: '', ask: false, mk: { base: IMIT, g: d[1], s: d[2], own: true } }; made(r, GRILL, SHEET); rows.push(r);
    });
    /* several thicknesses: the 1.2 mm one first, as for the LTZ sections, so it is the one in use when there was no price */
    rows = rows.filter(function (r) { return !r.mk; }).concat(rows.filter(function (r) { return r.mk && /^1\.2 /.test(r.brand); }), rows.filter(function (r) { return r.mk && !/^1\.2 /.test(r.brand); }));
    var labour = list.labour.map(function (x) {
      var r = TRADES.filter(function (z) { return z[0].test(x.name); })[0], n = r ? r[1] : L.nameNow('labour', x.name) !== x.name ? L.nameNow('labour', x.name) : null, e = n && lib.labour.filter(function (y) { return y.trade.toLowerCase() === n.toLowerCase(); })[0] || (n ? null : PM.findSame('labour', { trade: x.name }, lib.labour));
      return n || e ? { name: e ? e.trade : n, entry: e || null, wage: x.wage, from: x.name } : null;
    }).filter(Boolean);
    var equipment = (list.equipment || []).map(function (x) {
      x = Object.assign({}, x, { name: L.nameNow('equipment', x.name) });
      var e = (lib.equipment || []).filter(function (y) { return y.name.toLowerCase() === x.name.toLowerCase(); })[0] || PM.findSame('equipment', { name: x.name }, lib.equipment || []);
      return { name: e ? e.name : x.name, entry: e || null, rental: x.rental, from: x.name };
    });
    return { equipment: equipment, rows: rows, rest: rest.filter(function (x) { return !odd(x, list.lines); }), odd: rest.filter(function (x) { return odd(x, list.lines); }), labour: labour, labourRest: list.labour.length - labour.length };
  }
  function find(lib, name) { var n = name.toLowerCase(); return lib.materials.filter(function (y) { return y.desc.toLowerCase() === n; })[0] || lib.materials.filter(function (y) { return L.aliasList(y).some(function (a) { return a.toLowerCase() === n; }); })[0] || PM.findSame('materials', { desc: name }, lib.materials); }
  /* o: { place, date, tick: the prices of this list become the ones in use, extra: also add the lines nothing answers to, asked: { row index: true } for the doubtful ones the person accepted }.
     Returns { changed (library entries with another price in use), prices, added, wages } */
  function apply(lib, pl, o) {
    var res = { changed: [], prices: 0, added: 0, wages: 0, rents: 0, kept: 0 }, first = {};
    pl.rows.forEach(function (r, i) {
      if (r.ask && !(o.asked && o.asked[i]) || !(r.price > 0)) return;
      var e = r.entry; if (!e) { e = find(lib, r.name); if (!e) { var s = starter(r.name); e = L.sanitizeMat({ desc: s[0], pUnit: s[1], aUnit: s[2], conv: s[3], transport: s[4], group: s[5] }); lib.materials.push(e); res.added++; } }
      var was = e.price, lead = !first[e.id], of = L.sanitizeOffer({ price: r.price, brand: r.brand, place: o.place, date: o.date, vat: 0 });
      function same(x) { return L.samePlace(x.place, o.place) && String(x.brand || '').toLowerCase() === r.brand.toLowerCase(); }
      first[e.id] = 1; res.prices++;
      if (!(e.price > 0) || same(e)) { e.price = of.price; e.vat = 0; e.date = of.date; e.brand = of.brand; e.place = of.place; e.qtr = ''; }
      else {
        var old = (e.offers || []).filter(same)[0]; if (!e.offers) e.offers = [];
        if (old) { old.price = of.price; old.date = of.date; old.vat = 0; of = old; } else e.offers.push(of);
        if (o.tick && lead) L.useOffer(e, of.id);
      }
      if (e.price !== was || (e.offers && e.offers.length)) if (res.changed.indexOf(e) < 0) res.changed.push(e);
    });
    if (o.extra) pl.rest.forEach(function (ln) {
      var d = nice(ln.name); if (lib.materials.some(function (y) { return y.desc.toLowerCase() === d.toLowerCase(); })) return;
      var e = L.sanitizeMat({ desc: d, pUnit: ln.unit || 'No', price: ln.price, place: o.place, date: o.date }); if (e) { lib.materials.push(e); res.added++; res.prices++; }
    });
    pl.labour.forEach(function (r) {
      var e = r.entry; if (!e) { e = L.sanitizeLab({ trade: r.name }); lib.labour.push(e); }
      if (e.wage > 0 && !o.tick) { if (e.wage !== r.wage) res.kept++; return; }   // a trade has one wage: yours stays unless the list is to be used
      if (e.wage !== r.wage) { e.wage = r.wage; e.date = o.date; e.qtr = ''; res.wages++; res.changed.push(e); }
    });
    (pl.equipment || []).forEach(function (r) {
      var e = r.entry; if (!e) { e = L.sanitizeEqp({ name: r.name }); if (!e) return; lib.equipment.push(e); }
      if (e.rental > 0 && !o.tick) { if (e.rental !== r.rental) res.kept++; return; }
      if (e.rental !== r.rental) { e.rental = r.rental; e.date = o.date; e.qtr = ''; res.rents++; res.changed.push(e); }
    });
    return res;
  }
  return { read: read, plan: plan, apply: apply, ratios: ratios, GRILL: GRILL, SHEET: SHEET, IMIT: IMIT, toEntry: toEntry };
});
