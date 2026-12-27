/* Method statement and the list of bid documents. Pure functions, no DOM access.
   The plan part (crew, equipment, daily output, duration) always comes from the schedule; the words are the user's own.
   The documents go to the client, so they are in English like the certificates. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'), require('./schedule.js'), require('./print.js'), require('./xlsx.js'));
  else root.CBMethod = factory(root.CBLogic, root.CBSched, root.CBPrint, root.CBXlsx);
})(this, function (L, S, P, X) {
  'use strict';
  /* kinds of work in the order of a building; t = the work types of the schedule that belong to each; the three texts are the suggestion */
  function K(id, name, t, steps, quality, safety) { return { id: id, name: name, t: t.split(' '), steps: steps, quality: quality, safety: safety }; }
  var KINDS = [
    K('prelim', 'Site preparation', 'mobil clear demol cleanup termite', 'Mark the site boundary, the access and the storage areas.\nClear the site and remove waste to the approved place.\nSet out the building from the drawings and fix the bench mark.', 'The setting out and the bench mark are checked with the supervisor before excavation.', 'The site is fenced and visitors report to the site office.\nExisting services are located before any digging.'),
    K('earth', 'Earthwork', 'excav backfill cart hardcore', 'Excavate to the lines and levels of the drawings.\nKeep good soil for backfill and cart away the rest.\nTrim the bottom by hand and have it approved.\nBackfill in layers, water and compact each layer.', 'The bottom of the excavation is inspected and approved before lean concrete.\nLevels are checked with an instrument.\nEach layer is compacted before the next one is placed.', 'Deep sides are sloped or supported.\nExcavated soil and machines stay away from the edge.\nOpen pits have barriers and a safe way in and out.'),
    K('masonry', 'Stone masonry', 'masonry pointing', 'Clean and wet the stones.\nLay them in full mortar beds with bond stones.\nFill the joints and keep the work wet.', 'Stone, sand and mortar mix follow the specification.\nLines, levels and thickness are checked during the work.', 'Stones are stacked low and handled with gloves and safety shoes.'),
    K('form', 'Formwork', 'formwork', 'Make the forms to the sizes of the drawings.\nFix and brace them on firm supports.\nClean and oil the forms before casting.\nRemove them only after the approved time.', 'Sizes, levels, verticality and tightness are checked before casting.\nThe supervisor approves the formwork before concrete is placed.', 'Props stand on firm bases and are braced.\nNobody stands under forms that are being removed.\nNails are taken out of used timber.'),
    K('rebar', 'Reinforcement', 'rebar', 'Cut and bend the bars from the bar schedule.\nPlace and tie them with the spacing of the drawings.\nFix spacers to keep the concrete cover.', 'Bar size, number, spacing, laps and cover are checked against the drawings before casting.\nBars are clean, without oil and loose rust.', 'Bar ends are covered.\nWorkers wear gloves and safety shoes.\nCutting and bending machines are used only by trained workers.'),
    K('concrete', 'Concrete work', 'concrete lean', 'Check formwork, reinforcement and embedded parts.\nBatch and mix the concrete to the approved mix.\nPlace it in layers without a long drop and vibrate each layer.\nFinish the surface and keep it wet.', 'Cement, sand, aggregate and water follow the specification.\nSlump is checked and test cubes are taken from the pours.\nThe concrete is cured for the specified time.', 'Workers wear helmets, boots and gloves.\nElectric cables of vibrators and mixers are kept dry and checked.\nMoving parts of the mixer are guarded.'),
    K('wall', 'Block and brick walls', 'hcb', 'Set out the walls and openings.\nLay the blocks in full mortar joints and break the vertical joints.\nTie the walls to the columns.\nKeep the walls wet.', 'Blocks are checked for size and strength before use.\nVerticality, line and joint thickness are checked at every lift.', 'Scaffolds have full platforms and guard rails.\nBlocks are not stacked near edges.'),
    K('steel', 'Structural and metal work', 'steel metal fence', 'Take the sizes on site.\nCut, weld and grind the parts in the workshop.\nApply the anti-rust primer.\nFix the parts plumb and level.', 'Welds are inspected before painting.\nSizes, squareness and movement of doors and windows are checked.', 'Welders use masks, gloves and dry cables.\nA fire extinguisher is near all welding.\nLifting ropes and hooks are checked before use.'),
    K('roof', 'Roofing and carpentry', 'roof carp', 'Fix the trusses and purlins to line and level.\nLay the sheets from the eave with the specified laps.\nFix ridge, flashing, gutter and down pipes.', 'Timber or steel is treated before fixing.\nLaps, fixings and slope are checked.\nThe roof is tested with water.', 'Workers on the roof use safety belts and roof ladders.\nWork stops in strong wind and rain.'),
    K('water', 'Waterproofing', 'waterproof', 'Clean and dry the surface.\nApply the primer and the membrane or coating with the specified laps.\nProtect the finished layer.', 'Corners and laps are checked.\nThe area is tested with water before it is covered.', 'Work with solvents is done with fresh air and without open fire.'),
    K('plaster', 'Plastering', 'plaster', 'Clean and wet the wall.\nFix the guides and apply the first coat.\nApply the next coats and finish the surface.\nKeep it wet.', 'Surfaces are checked with a straight edge.\nHollow areas are cut out and repaired.', 'Scaffolds are stable and complete.\nEyes are protected during ceiling work.'),
    K('floor', 'Floor and wall finishing', 'tile skirting cobble kerb', 'Check the base and the levels.\nSet out the pattern.\nLay the tiles or stones on a full bed.\nFill the joints and clean the surface.', 'Samples are approved before ordering.\nLevel, joints and slope to drains are checked.\nTiles with a hollow sound are replaced.', 'Cutters use eye, ear and dust protection.\nWet floors are closed to traffic.'),
    K('ceil', 'Ceiling, joinery and glazing', 'ceiling joiner glaze', 'Take the sizes on site.\nFix the frames to line and level.\nFix the boards, doors or glass.\nSeal the joints.', 'Samples are approved before ordering.\nLevels, joints and the movement of doors are checked.', 'Glass is carried with gloves by enough workers.\nLadders and scaffolds stand on firm ground.'),
    K('paint', 'Painting', 'paint', 'Clean, fill and sand the surface.\nApply the primer.\nApply the coats with drying time between them.', 'The surface is dry before painting.\nColours are approved on a sample area.\nThe number of coats is recorded.', 'Rooms have fresh air during painting.\nPaint and thinner are stored away from fire.'),
    K('sanit', 'Sanitary work', 'plumb sanit drain septic tank', 'Set out the pipe lines and openings before plastering.\nLay the pipes to the slope of the drawings.\nTest the lines.\nFix the fixtures after finishing.', 'Water lines are pressure tested and drains are tested with water before they are covered.\nFixtures are checked for leaks.', 'Trenches are supported and have barriers.\nPipe glue is used with fresh air.'),
    K('elec', 'Electrical and data work', 'elec elv lightning', 'Fix the conduits and boxes before casting and plastering.\nPull and mark the wires.\nFix the boards, sockets, switches and lights.\nTest and hand over.', 'Materials follow the specification and the samples.\nInsulation, earthing and polarity are tested and recorded.', 'Only qualified electricians work on circuits.\nPower is off and locked during connection.\nTemporary boards have earth leakage protection.'),
    K('mech', 'Mechanical, fire and lift work', 'hvac fire plant', 'Coordinate the routes with the other trades.\nFix the supports, pipes, ducts and equipment.\nTest and commission the system.', 'Equipment is checked against the approved data.\nTests are done with the supervisor and recorded.', 'Heavy equipment is lifted with a plan and checked lifting gear.\nFire protection is ready during hot work.'),
    K('road', 'Road and external work', 'asphalt road landsc', 'Prepare and compact the ground.\nSpread, water and compact each layer.\nLay the surface and finish the edges.', 'Layer thickness, level and compaction are tested before the next layer.', 'Traffic is guided with signs and flagmen.\nWorkers wear reflective vests.'),
    K('other', 'Other works', 'general misc', '', '', '')
  ];
  var BY = {}, OF = {};
  KINDS.forEach(function (k) { BY[k.id] = k; k.t.forEach(function (x) { OF[x] = k.id; }); });
  var FIELDS = ['steps', 'quality', 'safety'];
  function round1(n) { return Math.round(n * (n < 10 ? 100 : 10)) / (n < 10 ? 100 : 10); }

  /* one entry per kind of work that has tasks with a duration */
  function plan(p) {
    var sc = S.compute(p), heads = S.headsOf(p), items = {}, roles = {}, eqs = {}, out = {}, list = [];
    p.boq.forEach(function (i) { items[i.id] = i; });
    (p.sched.roles || []).forEach(function (r) { roles[r.id] = r.name; }); (p.sched.equip || []).forEach(function (r) { eqs[r.id] = r.name; });
    sc.rows.forEach(function (r) {
      if (!r.sched || r.sd == null) return;
      var id = 'prelim', it = items[r.id];
      if (!r.extra) { if (!it) return; var tk = r.task.tpl && r.task.tpl !== 'ra' ? r.task.tpl : undefined, x = S.planOf(p, it, heads, tk || (it.norm && it.norm !== 'ra' ? it.norm : undefined)).base; id = OF[x.trade || x.id] || 'other'; }
      var o = out[id];
      if (!o) { o = out[id] = { id: id, name: BY[id].name, items: [], crew: {}, equip: {}, unit: {}, sd: r.sd, fd: r.fd, busy: {} }; }
      o.items.push({ no: r.no, desc: r.desc, unit: r.unit, qty: r.qty, head: heads[String(r.id)] || '' });
      o.sd = Math.min(o.sd, r.sd); o.fd = Math.max(o.fd, r.fd);
      S.workList(r.sd, r.fd, sc.off).forEach(function (d) { o.busy[d] = 1; });
      Object.keys(r.task.mp || {}).forEach(function (k) { if (roles[k]) o.crew[roles[k]] = Math.max(o.crew[roles[k]] || 0, r.task.mp[k]); });
      Object.keys(r.task.eq || {}).forEach(function (k) { if (eqs[k]) o.equip[eqs[k]] = Math.max(o.equip[eqs[k]] || 0, r.task.eq[k]); });
      if (!r.extra && r.qty > 0) { var u = o.unit[r.unit] || (o.unit[r.unit] = { unit: r.unit, qty: 0, days: 0 }); u.qty += r.qty; u.days += r.dur; }
    });
    KINDS.forEach(function (k) {
      var o = out[k.id]; if (!o) return;
      function named(m) { return Object.keys(m).filter(function (n) { return m[n] > 0; }).map(function (n) { return { name: n, n: m[n] }; }).sort(function (a, b) { return b.n - a.n || (a.name < b.name ? -1 : 1); }); }
      o.crew = named(o.crew); o.equip = named(o.equip);
      o.output = Object.keys(o.unit).map(function (u) { var y = o.unit[u]; return { unit: u, qty: Math.round(y.qty * 100) / 100, perDay: round1(y.qty / y.days), days: y.days }; }).sort(function (a, b) { return b.days - a.days; });
      o.days = Object.keys(o.busy).length; o.from = o.sd - sc.sd + 1; o.to = o.fd - sc.sd + 1;
      delete o.unit; delete o.busy; list.push(o);
    });
    var pr = p.sched.prod || {};
    return { kinds: list, workDays: sc.workDays, calDays: sc.calDays, hours: pr.hours || 8, week: 7 - (p.sched.off || []).length,
      staff: (p.sched.roles || []).filter(function (r) { return r.type === 'permanent'; }).map(function (r) { return { name: r.name, n: r.count || 1 }; }),
      equip: Object.keys(eqs).map(function (k) { return eqs[k]; }), unplanned: p.boq.filter(function (i) { return L.isItemRow(i) && i.qty > 0 && !(sc.byId[String(i.id)]); }).length };
  }
  function textOf(p, id) { var m = p.bid && p.bid.ms && p.bid.ms.kinds && p.bid.ms.kinds[id]; return m || {}; }
  function filled(p, id) { var x = textOf(p, id); return FIELDS.filter(function (f) { return x[f]; }).length; }
  function shown(p, pl) { return pl.kinds.filter(function (k) { return !textOf(p, k.id).off; }); }
  function missing(p, pl) { return shown(p, pl).filter(function (k) { return filled(p, k.id) < 3; }); }
  function bidOf(p) { if (!p.bid) p.bid = {}; if (!p.bid.ms) p.bid.ms = { intro: '', kinds: {} }; if (!p.bid.ms.kinds) p.bid.ms.kinds = {}; return p.bid; }
  /* fill the empty texts of the kinds in the plan from src { id: { steps, quality, safety } }; nothing already written is changed */
  function fill(p, pl, src) {
    var b = bidOf(p), n = 0;
    pl.kinds.forEach(function (k) {
      var s = src[k.id]; if (!s) return;
      var x = b.ms.kinds[k.id] || (b.ms.kinds[k.id] = {});
      FIELDS.forEach(function (f) { if (!x[f] && s[f]) { x[f] = s[f]; n++; } });
    });
    return n;
  }

  /* the document as a list of parts, the same for print and Word */
  function doc(p) {
    var pl = plan(p), out = [], ms = (p.bid && p.bid.ms) || {}, n = 0;
    function h(v) { out.push({ h: v }); }
    function lines(v) { return String(v || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
    function crew(a) { return a.map(function (c) { return c.n + ' ' + c.name; }).join(', '); }
    h(++n + '. General');
    lines(ms.intro).forEach(function (x) { out.push({ p: x }); });
    out.push({ kv: [['Duration', pl.workDays + ' working days (' + pl.calDays + ' calendar days)'], ['Working time', pl.hours + ' hours per day, ' + pl.week + ' days per week']].concat(
      pl.staff.length ? [['Permanent staff', crew(pl.staff)]] : [], pl.equip.length ? [['Equipment on site', pl.equip.join(', ')]] : []) });
    shown(p, pl).forEach(function (k) {
      var x = textOf(p, k.id);
      h(++n + '. ' + k.name);
      out.push({ kv: [['Work', names(k.items)]].concat(k.crew.length ? [['Crew for one task', crew(k.crew)]] : [], k.equip.length ? [['Equipment', crew(k.equip)]] : [],
        k.output.length ? [['Planned daily output', k.output.map(function (o) { return o.perDay.toLocaleString('en-US') + ' ' + o.unit; }).join(', ')], ['Total quantity', k.output.map(function (o) { return o.qty.toLocaleString('en-US') + ' ' + o.unit; }).join(', ')]] : [],
        [['Duration', k.days + ' working day' + (k.days === 1 ? '' : 's') + (k.from === k.to ? ', on calendar day ' + k.from : ', from calendar day ' + k.from + ' to ' + k.to)]]) });
      [['steps', 'Method of work'], ['quality', 'Quality control'], ['safety', 'Safety']].forEach(function (f) { var l = lines(x[f[0]]); if (l.length) out.push({ h3: f[1], list: l }); });
    });
    return out;
  }
  function names(items) {
    var seen = {}, a = [];
    items.forEach(function (i) { var full = String(i.desc || '').replace(/^\s*[a-z]\s*[.)]\s*/i, ''), v = (i.no ? i.no + ' ' : '') + (full.length > 70 ? full.slice(0, 70).replace(/\s+\S*$/, '') + '\u2026' : full), k = v.toLowerCase(); if (!seen[k]) { seen[k] = 1; a.push(v); } });
    return a.slice(0, 8).join('; ') + (a.length > 8 ? '; and ' + (a.length - 8) + ' more item' + (a.length === 9 ? '' : 's') : '');
  }
  function info(p) { return [['Project', p.name], ['Client', p.client], ['Location', p.location], ['Contractor', p.contractor]].filter(function (x) { return x[1]; }); }

  function html(p) {
    var e = P.esc, top = '<h1>Method Statement</h1><table class="meta">' + info(p).map(function (x) { return '<tr><td>' + e(x[0]) + '</td><td>' + e(x[1]) + '</td></tr>'; }).join('') + '</table>', b = '';
    doc(p).forEach(function (x) {
      if (x.h) b += '<h2>' + e(x.h) + '</h2>';
      else if (x.p) b += '<p>' + e(x.p) + '</p>';
      else if (x.kv) b += '<table class="ms">' + x.kv.map(function (r) { return '<tr><td>' + e(r[0]) + '</td><td>' + e(r[1]) + '</td></tr>'; }).join('') + '</table>';
      else b += '<h3>' + e(x.h3) + '</h3><ul>' + x.list.map(function (l) { return '<li>' + e(l) + '</li>'; }).join('') + '</ul>';
    });
    return P.pageHtml('Method Statement', 'en', P.everyPage(top, b, true), 'h2{page-break-after:avoid}h3{font-size:11pt;margin:8pt 0 2pt;page-break-after:avoid}ul{margin:0 0 4pt;padding-left:16pt}li{margin:1pt 0}.ms td{border:1px solid #bbb}.ms td:first-child{width:26%;font-weight:bold;background:#f4f6f9;-webkit-print-color-adjust:exact;print-color-adjust:exact}');
  }

  /* a small Word file: headings, tables and bullets, so the text can still be edited before it is handed in */
  function docx(p) {
    function e(v) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function para(v, style, bold) { return '<w:p>' + (style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : '') + '<w:r>' + (bold ? '<w:rPr><w:b/></w:rPr>' : '') + '<w:t xml:space="preserve">' + e(v) + '</w:t></w:r></w:p>'; }
    function cell(v, w, bold) { return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (bold ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F4F8"/>' : '') + '</w:tcPr>' + para(v, 'Cell', bold) + '</w:tc>'; }
    function table(rows) {
      return '<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) { return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>'; }).join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="2500"/><w:gridCol w:w="7138"/></w:tblGrid>' +
        rows.map(function (r) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + cell(r[0], 2500, true) + cell(r[1], 7138) + '</w:tr>'; }).join('') + '</w:tbl>' + para('', 'Cell');
    }
    var b = para('Method Statement', 'Title') + table(info(p));
    doc(p).forEach(function (x) { b += x.h ? para(x.h, 'Heading1') : x.p ? para(x.p) : x.kv ? table(x.kv) : para(x.h3, 'Heading2') + x.list.map(function (l) { return para(l, 'ListBullet'); }).join(''); });
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    function sty(id, name, ppr, rpr, next) { return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/>' + (next ? '<w:next w:val="Normal"/>' : '') + '<w:qFormat/><w:pPr>' + ppr + '</w:pPr><w:rPr>' + rpr + '</w:rPr></w:style>'; }
    var CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    return X.zip([
      { name: '[Content_Types].xml', data: H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="' + CT + 'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="' + CT + 'styles+xml"/><Override PartName="/word/numbering.xml" ContentType="' + CT + 'numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="' + CT + 'footer+xml"/></Types>' },
      { name: '_rels/.rels', data: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + RT + 'officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/_rels/document.xml.rels', data: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + RT + 'styles" Target="styles.xml"/><Relationship Id="rId2" Type="' + RT + 'numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="' + RT + 'footer" Target="footer1.xml"/></Relationships>' },
      { name: 'word/document.xml', data: H + '<w:document ' + NS + '><w:body>' + b + '<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>' },
      { name: 'word/footer1.xml', data: H + '<w:ftr ' + NS + '><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="12"/></w:rPr><w:t xml:space="preserve">' + ['Prepared', 'Checked', 'Approved'].map(function (x) { return x + ' By :- _____________ Signature :- ______ Date :- ___'; }).join('   ') + '</w:t></w:r></w:p></w:ftr>' },
      { name: 'word/numbering.xml', data: H + '<w:numbering ' + NS + '><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="454" w:hanging="284"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>' },
      { name: 'word/styles.xml', data: H + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
        sty('Title', 'Title', '<w:spacing w:after="160"/>', '<w:b/><w:color w:val="1F3864"/><w:sz w:val="40"/>', 1) + sty('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="1F3864"/><w:sz w:val="28"/>', 1) +
        sty('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="120" w:after="40"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="23"/>', 1) + sty('ListBullet', 'List Bullet', '<w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="30"/>', '') + sty('Cell', 'Cell', '<w:keepNext/><w:spacing w:before="20" w:after="20"/>', '<w:sz w:val="20"/>') + '</w:styles>' }
    ]);
  }

  /* ---------- the list of bid documents ---------- */
  var DOCS = ['licence', 'register', 'tax', 'exper', 'staff', 'equip', 'security'];   // names in i18n: bdoc_<key>
  /* how a company document stands on a day: 'none' | 'ok' | 'soon' (30 days or less left) | 'expired' */
  function docState(d, today) {
    if (d.exp && d.exp < today) return 'expired';
    if (!d.ok) return 'none';
    return d.exp && S.toDays(d.exp) - S.toDays(today) <= 30 ? 'soon' : 'ok';
  }
  return { KINDS: KINDS, BY: BY, FIELDS: FIELDS, plan: plan, textOf: textOf, filled: filled, shown: shown, missing: missing, bidOf: bidOf, fill: fill, doc: doc, html: html, docx: docx, DOCS: DOCS, docState: docState };
});
