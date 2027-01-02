/* Pure data logic for Construction PM: no DOM access, so it can be unit-tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./words.js'));
  else root.CBLogic = factory(root.CBWords);
})(this, function (W) {
  'use strict';

  var LANGS = ['en', 'om', 'am'];
  var CURRENCIES = ['ETB', 'USD', 'EUR', 'GBP', 'KES', 'SAR', 'AED', 'none'];
  var THEMES = ['system', 'light', 'dark'];
  var CALENDARS = ['gregorian', 'ethiopian'];

  /* Always larger than the id before it, so a big import never gives two rows the same id, however many are made in one millisecond.
     The random part keeps two phones that add something in the same millisecond apart. */
  var lastId = 0;
  function newId() {
    lastId = Math.max(lastId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000));
    return lastId;
  }

  function round2(n) { return Math.round(n * 100) / 100; }
  function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
  function num(v, min, max) {
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    if (n < min) n = min;
    if (max != null && n > max) n = max;
    return round2(n);
  }
  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function validId(v) { return typeof v === 'number' && isFinite(v) && v > 0; }
  function round3(n) { return Math.round(n * 1000) / 1000; }
  function round6(n) { return Math.round(n * 1e6) / 1e6; }
  /* Units are written one way everywhere: M², M³, PCS, No, and other units in capitals (M, KG, SET ...). */
  var UNIT_MAP = {
    'M2': 'M²', 'M²': 'M²', 'M^2': 'M²', 'SQM': 'M²', 'SQ.M': 'M²', 'SQ M': 'M²', 'SQM.': 'M²', 'M.SQ': 'M²', 'M.SQ.': 'M²',
    'M3': 'M³', 'M³': 'M³', 'M^3': 'M³', 'CUM': 'M³', 'CU.M': 'M³', 'CU M': 'M³', 'M.CU': 'M³', 'M.CU.': 'M³',
    'PCS': 'PCS', 'PCS.': 'PCS', 'PC': 'PCS', 'PC.': 'PCS', 'PIECE': 'PCS', 'PIECES': 'PCS',
    'NO': 'No', 'PT': 'No', 'POINT': 'No', '\u2116': 'No', 'EA': 'No', 'EACH': 'No', 'NO.': 'No', 'NR': 'No', 'NR.': 'No', 'NUMBER': 'No', 'NOS': 'No', 'NOS.': 'No', 'N\u00BA': 'No', 'N°': 'No', 'NO\u00BA': 'No',
    'LM': 'M', 'L.M': 'M', 'M.': 'M', 'MTR': 'M', 'ML': 'M', 'M1': 'M',
    'L.S': 'LS', 'L.S.': 'LS', 'LUMPSUM': 'LS', 'LUMP SUM': 'LS'
  };
  /* Display number of a certificate: the final one is always "IPC - Final". */
  function certLabel(c) { return c && c.final ? 'IPC - Final' : (c && c.no) || ''; }
  function normalizeUnit(u) {
    var t = String(u == null ? '' : u).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    var k = t.toUpperCase();
    return (UNIT_MAP[k] || k).slice(0, 12);
  }

  /* BoQ quantities and unit rates keep up to 6 decimals (rates from a rate analysis are often like 515.58522);
     rounding them to 2 decimals shifts the totals. */
  function num6(v, min) { var n = Number(v); if (!isFinite(n) || n < min) n = min; return round6(n); }
  /* A rate as text: at least 2 and at most 6 decimals, no trailing zeros beyond 2. */
  function rateStr(n) {
    var x = round6(Number(n) || 0), t = x.toFixed(6).replace(/0+$/, '');
    var d = t.split('.'); if (d[1].length < 2) d[1] = (d[1] + '00').slice(0, 2);
    return d[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + d[1];
  }
  function num3(v, min) {
    var n = Number(v);
    if (!isFinite(n) || n < min) n = min;
    return round3(n);
  }
  /* List of photo ids: valid, unique, at most 12. */
  function photoIds(list) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function (v) {
      if (validId(v) && !seen[v] && out.length < 12) { seen[v] = true; out.push(v); }
    });
    return out;
  }

  /* Keep the first item for each id; give duplicates a fresh id. */
  function mapList(list, fn, max) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).slice(0, max || 5000).forEach(function (raw) {
      var x = fn(raw);
      if (!x) return;
      while (seen[x.id]) x.id = newId();
      seen[x.id] = true;
      out.push(x);
    });
    return out;
  }



  /* ---------- project parts ---------- */
  function sanitizePayment(p) {
    if (!p || typeof p !== 'object') return null;
    var a = Number(p.amount);
    if (!isFinite(a) || a <= 0) return null;
    return {
      id: validId(p.id) ? p.id : newId(),
      date: isDate(p.date) ? p.date : todayStr(),
      amount: round2(a)
    };
  }


  /* BoQ quantities done at the time a certificate was made: { itemId: qty }. */
  function sanitizeSnap(m) {
    var out = {}, n = 0;
    if (m && typeof m === 'object') Object.keys(m).forEach(function (k) {
      var v = Number(m[k]);
      if (n < 3000 && /^\d{1,20}$/.test(k) && isFinite(v) && v > 0) { out[k] = round6(v); n++; }
    });
    return out;
  }

  /* Advance payment received: a % of the contract sum (the amount follows the %). Older data that only has an
     amount keeps that amount, and gets the % worked out from it. */
  /* Contract sum including VAT: the base for the advance payment received. */
  function contractWithVat(p) { return round2(num(p.contractSum, 0) * (1 + num(p.vat, 0, 100) / 100)); }

  function advanceOf(p) {
    var cs = contractWithVat(p), amount = num(p.advance, 0), pct;
    var given = p.advancePct != null && p.advancePct !== '' && isFinite(Number(p.advancePct));
    if (given) pct = Math.min(100, Math.max(0, Math.round(Number(p.advancePct) * 1e6) / 1e6));
    else pct = cs > 0 ? Math.min(100, Math.round(amount / cs * 1e8) / 1e6) : 0;
    if (cs > 0) amount = round2(cs * pct / 100 + suppAdvance(p));
    return { pct: pct, amount: amount };
  }

  /* Advance payment as a payment of its own: the client pays it once, with VAT, and withholds tax like on a certificate
     (no retention). Receipts, the two tax receipt numbers and the "counted as received earlier" flag live in one
     object so they sync with the project. Projects that already had an advance before this existed start as
     "assumed received", so none of their balances change; recording a receipt switches that off. */
  function sanitizeAdvRecv(a, assumed) {
    a = a && typeof a === 'object' ? a : {};
    return { receipts: mapList(a.receipts, sanitizePayment, 100), wht: str(a.wht, 30), vatWht: str(a.vatWht, 30), assumed: a.assumed === undefined ? !!assumed : !!a.assumed };
  }
  function advanceCalc(p) {
    var r = p.advRecv || { receipts: [], wht: '', vatWht: '', assumed: false };
    var payable = round2(num(p.advance, 0)), vp = num(p.vat, 0, 100);
    var vat = round2(payable * vp / (100 + vp)), base = round2(payable - vat);
    // withholding tax on the advance is a project choice (whtOnAdv: 'adv' = taken when the advance is paid, 'pay' = only on certificates); VAT withheld is always taken on the advance
    var wht = p.whtOnAdv === 'pay' ? 0 : round2(base * num(p.wht, 0, 100) / 100);
    var vatWht = round2(vat * (p.vatWhtPct == null ? 50 : p.vatWhtPct) / 100);
    var received = sum(r.receipts, function (x) { return x.amount; });
    var settled = round2((r.wht ? wht : 0) + (r.vatWht ? vatWht : 0));
    var assumed = !!r.assumed && received <= 0;
    return {
      base: base, vat: vat, payable: payable, wht: wht, vatWht: vatWht, cashDue: round2(payable - wht - vatWht),
      received: received, taxSettled: settled, assumed: assumed,
      balance: payable <= 0 || assumed ? 0 : round2(payable - settled - received)
    };
  }

  /* The retention that is still held and released after the defects period, as a payment of its own:
     the held amount includes VAT, so it is split back into work + VAT, and withholding tax and VAT withheld are charged on it. */
  function retentionCalc(p) {
    var r = p.retRecv || { receipts: [], wht: '', vatWht: '' };
    var held = Math.max(0, round2(sum(p.certs, function (c) { return certCalc(p, c).retention; })));
    var vp = num(p.vat, 0, 100);
    var base = round2(held / (1 + vp / 100)), vat = round2(held - base);
    var wht = round2(base * num(p.wht, 0, 100) / 100);
    var vatWht = round2(vat * (p.vatWhtPct == null ? 50 : p.vatWhtPct) / 100);
    var received = sum(r.receipts, function (x) { return x.amount; });
    var settled = round2((r.wht ? wht : 0) + (r.vatWht ? vatWht : 0));
    var open = held > 0 && (p.status === 'completed' || p.certs.some(function (c) { return c.final; }));
    return {
      held: held, base: base, vat: vat, payable: held, wht: wht, vatWht: vatWht, cashDue: round2(held - wht - vatWht),
      received: received, taxSettled: settled, open: open,
      balance: open ? round2(held - settled - received) : 0
    };
  }

  function sanitizeVariation(v) {
    if (!v || typeof v !== 'object') return null;
    var desc = str(v.desc, 120);
    if (!desc) return null;
    return { id: validId(v.id) ? v.id : newId(), desc: desc, unit: normalizeUnit(v.unit), qty: num6(v.qty, 0), rate: num6(v.rate, 0) };
  }
  /* Variation orders added to one certificate (they are part of its gross work, before VAT). */
  function certVariation(cert) {
    return rawSum(cert.variations || [], function (v) { return v.qty * v.rate; });
  }
  /* Project variation total: the larger of the figure typed in project details and what the certificates carry. */
  function variationTotal(p) {
    var certified = round2((p.certs || []).reduce(function (a, c) { return a + certCalcVariation(p, c); }, 0));
    return Math.max(round2(num(p.variation, 0)), certified);
  }

  function sanitizeCert(c) {
    if (!c || typeof c !== 'object') return null;
    var g = Number(c.gross);
    if (!isFinite(g) || g <= 0) return null;
    return {
      id: validId(c.id) ? c.id : newId(),
      no: str(c.no, 20),
      date: isDate(c.date) ? c.date : todayStr(),
      gross: round2(g),
      advanceRecovery: num(c.advanceRecovery, 0),
      final: !!c.final,
      penalty: num(c.penalty, 0),
      whtReceipt: str(c.whtReceipt, 30),
      vatWhtReceipt: str(c.vatWhtReceipt, 30),
      receipts: mapList(c.receipts, sanitizePayment, 500),
      variations: mapList(c.variations, sanitizeVariation, 200),
      status: CERT_STATUSES.indexOf(c.status) >= 0 ? c.status : '',
      sentDate: isDate(c.sentDate) ? c.sentDate : '',
      approvedDate: isDate(c.approvedDate) ? c.approvedDate : '',
      paidDate: isDate(c.paidDate) ? c.paidDate : '',
      snap: sanitizeSnap(c.snap)
    };
  }
  /* Certificate follow-up: Draft -> Submitted -> Approved -> Paid. An empty status is worked out from the receipts. */
  var CERT_STATUSES = ['draft', 'submitted', 'approved', 'paid'];
  var CERT_APPROVE_DAYS = 14, CERT_PAY_DAYS = 21;
  function certStatus(cert, calc) {
    if (cert.status) return cert.status;
    return calc && calc.received > 0 && calc.balance <= 0 ? 'paid' : 'draft';
  }
  function daysSince(date, today) {
    return Math.floor((new Date(today + 'T00:00:00Z').getTime() - new Date(date + 'T00:00:00Z').getTime()) / 86400000);
  }



  /* Take-off line: one measurement of a BoQ item, dated and signed, shared with the team (key t<id>).  'applied' = the day it was added to progress. */
  var TAKE_TYPES = ['Length', 'Area', 'Volume', 'Weight', 'Pieces', 'Number', 'Ref'];   // Ref = a share of another BoQ item's take-off total (cartaway = clearing + excavations)
  function sanitizeTake(t) {
    if (!t || typeof t !== 'object' || t.itemId == null || !isFinite(Number(t.qty))) return null;
    function dim(v) { return v === '' || v == null ? '' : (isFinite(Number(v)) ? Number(v) : ''); }
    var out = {
      id: validId(t.id) ? t.id : newId(), itemId: str(String(t.itemId), 80), itemNo: str(t.itemNo, 30), desc: str(t.desc, 300),
      boqUnit: str(t.boqUnit, 12), unit: str(t.unit, 12), type: TAKE_TYPES.indexOf(t.type) >= 0 ? t.type : '',
      L: dim(t.L), W: dim(t.W), H: dim(t.H), N: dim(t.N), direct: dim(t.direct),
      qty: num(t.qty, -1e9, 1e9), deduction: !!t.deduction, note: str(t.note, 200),
      date: isDate(t.date) ? t.date : '', by: str(t.by, 60), name: str(t.name, 60), applied: isDate(t.applied) ? t.applied : '',
      created: isFinite(Number(t.created)) ? Number(t.created) : 0
    };
    if (t.seq != null && isFinite(Number(t.seq))) out.seq = Number(t.seq);   /* its place, when it was dragged */
    if (validId(t.cert)) out.cert = t.cert;   /* the certificate this line is locked into (none = current payment) */
    if (out.type === 'Ref' && t.refId != null) { out.refId = str(String(t.refId), 80); out.refNo = str(t.refNo, 30); out.refDesc = str(t.refDesc, 120); out.factor = num(t.factor == null ? 1 : t.factor, 0, 1e6); }
    return out;
  }

  /* Bar-schedule line: one bar mark of a rebar BoQ item (key r<id>).  len / each / mem keep what was typed (a sum such as 10.65+12+10.6 is
     allowed), kg = length x bars each x members x kg/m of the diameter, worked out by the app. */
  function sanitizeBar(b) {
    if (!b || typeof b !== 'object' || b.itemId == null || !isFinite(Number(b.kg))) return null;
    var out = {
      id: validId(b.id) ? b.id : newId(), itemId: str(String(b.itemId), 80), itemNo: str(b.itemNo, 30), desc: str(b.desc, 300), boqUnit: str(b.boqUnit, 12),
      group: str(b.group, 120), mark: str(b.mark, 120), bno: str(b.bno, 20), shape: str(b.shape, 40), dia: num(b.dia, 1, 100),
      len: str(b.len, 80), each: str(b.each, 80), mem: str(b.mem, 80), kg: num(b.kg, 0, 1e9),
      date: isDate(b.date) ? b.date : '', by: str(b.by, 60), name: str(b.name, 60), applied: isDate(b.applied) ? b.applied : '',
      created: isFinite(Number(b.created)) ? Number(b.created) : 0
    };
    if (typeof b.part === 'string') out.part = str(b.part, 120);
    if (validId(b.cert)) out.cert = b.cert;
    if (b.seq != null && isFinite(Number(b.seq))) out.seq = Number(b.seq);
    return out;
  }


  function sanitizeBoqItem(i) {
    if (!i || typeof i !== 'object') return null;
    var desc = str(i.desc, 2000);
    if (!desc) return null;
    var out = {
      id: validId(i.id) ? i.id : newId(),
      no: str(i.no, 20),
      desc: desc,
      unit: normalizeUnit(i.unit),
      qty: num6(i.qty, 0),
      rate: num6(i.rate, 0),
      done: num6(i.done, 0)
    };
    if (i.nu) out.nu = true;   // the client listed it, this work does not use it
    var rf = num6(i.ref, 0);
    if (rf > 0 && out.unit) out.ref = rf;   // a reference rate from a template: shown beside an empty rate, never used by itself
    var nm = typeof i.norm === 'string' ? i.norm.trim() : '';
    if (/^et\d{3}$/.test(nm) && out.unit) out.norm = nm;   // the work norm a template linked to this item (used when the schedule is generated)
    var hh = cleanHist(i.hist);
    if (hh) out.hist = hh;
    if (validId(i.dref)) out.dref = i.dref;   // the design-document item this contract item was copied from (finds its analysis)
    var bk = typeof i.blk === 'string' ? i.blk.trim().slice(0, 12) : '';
    if (bk) out.blk = bk;   // the block (sub-project) this row belongs to: an id from project.blocks
    if (i.kind === 'line' && i.sub === true) out.sub = true;   // a sub-chapter inside a section (e.g. 3. Light Points under 11. Electrical Works): not a line of its own in the Summary
    if (i.kind === 'sum' || i.kind === 'group' || i.kind === 'line') { out.kind = i.kind; out.no = ''; out.unit = ''; out.qty = 0; out.rate = 0; out.done = 0; delete out.hist; delete out.ref; delete out.norm; }
    return out;
  }
  /* which template items are ticked: from a list of ticks per row, or from the sections and extras chosen (pick = { sec: {id: true}, extra: {id: true} }) */
  function templatePicks(tpl, pick) {
    if (pick.items) return pick.items.map(function (x, n) { return !!x && tpl.rows[n][0] === 'i'; });
    var sec = pick.sec || {}, ex = pick.extra || {};
    return tpl.rows.map(function (r) { return r[0] === 'i' && !!sec[r[5]] && (!r[6] || !!ex[r[6]]); });
  }
  /* the rows of a template BoQ for the items ticked (pick.qty[row] = optional starting quantity of a ticked item). A title, note or sub-total stays only where a ticked item sits under it:
     chapter titles (A., B.) up to the next chapter, numbered chapters (7. FINISHING) and sub-totals up to the next sub-total, other lines and notes up to the next line. */
  function boqFromTemplate(tpl, pick) {
    var rows = tpl.rows, on = templatePicks(tpl, pick), keep = on.slice(), n = rows.length, i, j;
    function top(r) { return r[0] === 'g' && (tpl.user || /^[AB]\.\s+[A-Z ]+$/.test(r[2])); }
    function chapter(r) { return r[0] === 'l' && /^\d+\.\s*[A-Z][A-Z &,\/-]*$/.test(r[2]); }
    for (i = 0; i < n; i++) {
      var r = rows[i];
      if (r[0] === 'i') continue;
      var stop = top(r) ? function (x) { return top(x); }
        : (r[0] === 's' || chapter(r)) ? function (x) { return x[0] === 's' || top(x); }
        : function (x) { return x[0] === 's' || x[0] === 'l' || top(x); };
      if (r[0] === 's') { for (j = i - 1; j >= 0 && rows[j][0] !== 's'; j--) if (on[j]) { keep[i] = true; break; } continue; }
      for (j = i + 1; j < n && !stop(rows[j]); j++) if (on[j]) { keep[i] = true; break; }
    }
    var out = [], chapterOf = {};
    rows.forEach(function (r, k) {
      if (!keep[k]) return;
      var q = pick.qty && on[k] ? Number(pick.qty[k]) : 0;
      var o = { id: newId(), no: r[1], desc: r[2], unit: r[3], qty: q > 0 && isFinite(q) ? q : 0, rate: 0, done: 0, ref: r[4], norm: r[7] || '' };
      if (pick.blocks) o.blk = String(r[5]);   // each section becomes a block
      if (r[0] === 'g') o.kind = 'group'; else if (r[0] === 'l') { o.kind = 'line'; if (!r[6] && chapterOf[r[5]] === undefined) chapterOf[r[5]] = k; else o.sub = true; } else if (r[0] === 's') o.kind = 'sum';
      var s = sanitizeBoqItem(o); if (s) out.push(s);
    });
    return out;
  }
  /* the blocks of a BoQ made with pick.blocks: one per section that has rows, named like the section */
  function templateBlocks(tpl, rows) {
    var seen = {}; (rows || []).forEach(function (i) { if (i.blk) seen[i.blk] = 1; });
    return (tpl.sections || []).filter(function (s) { return seen[String(s[0])]; }).map(function (s) { return sanitizeBlock({ id: String(s[0]).slice(0, 12), name: s[1] }); }).filter(Boolean);
  }
  /* blocks coming into a project that has some: a block with an id already there gets a new id (its rows follow) */
  function mergeBlocks(into, blocks, rows) {
    var have = {}; (into || []).forEach(function (b) { have[b.id] = 1; });
    var map = {}, out = (into || []).slice();
    (blocks || []).forEach(function (b) {
      var id = b.id; if (have[id]) { id = newBlockId(); while (have[id]) id = newBlockId(); }
      have[id] = 1; map[b.id] = id; out.push({ id: id, name: b.name, start: b.start, end: b.end });
    });
    (rows || []).forEach(function (i) { if (i.blk) { if (map[i.blk]) i.blk = map[i.blk]; else delete i.blk; } });
    return out.slice(0, 60);
  }
  /* ---------- your own templates: the structure of a finished BoQ kept for the next project ---------- */
  var UT_KINDS = ['g', 'l', 'i', 'n', 's'];
  function sanitizeUserTemplate(x) {
    if (!x || typeof x !== 'object' || !str(x.name, 80) || !Array.isArray(x.rows)) return null;
    var secIds = {}, sections = (Array.isArray(x.sections) ? x.sections : []).map(function (a) { return Array.isArray(a) && /^[a-z0-9]{1,8}$/.test(String(a[0])) && str(a[1], 100) ? [String(a[0]), str(a[1], 100), str(a[2], 120)] : null; }).filter(Boolean).slice(0, 60);
    sections.forEach(function (a) { secIds[a[0]] = 1; });
    var rows = x.rows.slice(0, 6000).map(function (r) {
      if (!Array.isArray(r) || UT_KINDS.indexOf(r[0]) < 0 || !secIds[String(r[5])]) return null;
      var ref = Number(r[4]);
      var nm = r[0] === 'i' && typeof r[7] === 'string' && /^et\d{3}$/.test(r[7].trim()) ? r[7].trim() : '';
      return nm ? [r[0], str(r[1], 20), str(r[2], 300), str(r[3], 20), isFinite(ref) && ref > 0 ? Math.min(ref, 1e12) : 0, String(r[5]), '', nm]
        : [r[0], str(r[1], 20), str(r[2], 300), str(r[3], 20), isFinite(ref) && ref > 0 ? Math.min(ref, 1e12) : 0, String(r[5]), ''];
    }).filter(Boolean);
    if (!rows.some(function (r) { return r[0] === 'i'; })) return null;
    return { id: validId(x.id) ? x.id : newId(), name: str(x.name, 80), source: str(x.source, 120), created: isDate(x.created) ? x.created : '', user: true, sections: sections, extras: [], off: [], rows: rows };
  }
  /* a BoQ (the design BoQ of a project) as a template: each heading starts a section, quantities are dropped, the rate stays as the reference rate */
  function userTemplateFromBoq(boq, name, general, source) {
    var sections = [], rows = [], cur = null;
    function open(title) { cur = 's' + (sections.length + 1); sections.push([cur, title, '']); }
    (boq || []).forEach(function (i) {
      if (i.kind === 'group') open(String(i.desc || '').trim() || general);
      else if (!cur) open(general);
      var k = i.kind === 'group' ? 'g' : i.kind === 'line' ? 'l' : i.kind === 'sum' ? 'n' : i.unit ? 'i' : 'n';
      if (i.kind === 'sum') k = 's';
      rows.push([k, i.no || '', i.desc || '', k === 'i' ? i.unit || '' : '', k === 'i' ? (i.rate > 0 ? i.rate : i.ref > 0 ? i.ref : 0) : 0, cur, '', k === 'i' ? i.norm || '' : '']);
    });
    return sanitizeUserTemplate({ name: name, source: source || '', created: todayStr(), sections: sections, rows: rows });
  }

  /* put each item's reference rate in its empty rate; returns how many were filled */
  function fillReferenceRates(boq) {
    var n = 0;
    (boq || []).forEach(function (i) { if (i.ref > 0 && !(i.rate > 0) && !i.kind) { i.rate = i.ref; n++; } });
    return n;
  }
  /* Progress history of one BoQ item: [date, quantity done that day, 1 if it was already under way when first seen]. Used to measure real output per day. */
  var HIST_MAX = 80;
  function cleanHist(h) {
    if (!Array.isArray(h)) return undefined;
    var out = [], last = '';
    h.forEach(function (e) {
      if (!Array.isArray(e)) return;
      var d = String(e[0] || ''), v = Number(e[1]);
      if (!isDate(d) || !isFinite(v) || v < 0 || d < last) return;
      var r = [d, round6(v)]; if (e[2]) r.push(1);
      if (d === last) out[out.length - 1] = r; else out.push(r);
      last = d;
    });
    return out.length ? out.slice(-HIST_MAX) : undefined;
  }
  /* note today's quantity for every item whose done quantity changed since the last note; returns how many items changed */
  function trackHist(p, today, seen) {
    today = today || todayStr();
    var n = 0;
    (p.boq || []).forEach(function (it) {
      if (!isItemRow(it)) return;
      var key = p.id + ':' + it.id, was = seen ? seen[key] : undefined;
      var h = it.hist || [], last = h.length ? h[h.length - 1] : null, cur = round6(it.done || 0);
      if (seen) seen[key] = cur;
      if (!last) {
        /* first progress we see: if the item stood at 0 a moment ago it starts today, otherwise it was already under way (start unknown) */
        if (cur > 0) { it.hist = was === 0 ? [[today, cur]] : [[today, cur, 1]]; n++; }
        return;
      }
      if (last[1] === cur) return;
      var e = [today, cur];
      if (last[0] === today) { if (last[2]) e.push(1); it.hist = h.slice(0, -1).concat([e]).slice(-HIST_MAX); }
      else it.hist = h.concat([e]).slice(-HIST_MAX);
      n++;
    });
    return n;
  }
  function histToWire(h) { return (h || []).map(function (e) { return e[0] + '|' + e[1] + (e[2] ? '|1' : ''); }); }
  function histFromWire(w) {
    if (!w || typeof w !== 'object') return undefined;
    var list = Array.isArray(w) ? w : Object.keys(w).sort(function (a, b) { return a - b; }).map(function (k) { return w[k]; });
    return cleanHist(list.map(function (x) { var q = String(x).split('|'); return [q[0], Number(q[1]), q[2] === '1' ? 1 : 0]; }));
  }


  /* ---------- construction schedule (tasks, manpower, equipment, cash flow) ----------
     Tasks are the BoQ rows: sched.tasks[boqItemId] = { dur, start, par, mp, eq, split }.
     dur = working days, start = fixed start date ('' = follows the previous task), par = starts with the
     previous task, mp / eq = number of people / machines per role / equipment id, split = [material%, labour%]
     of the amount (equipment% is what is left of the direct part). */
  var SCHED_OFF = [0]; // Sunday is the rest day
  function schedInt(v, min, max) { var n = Math.round(Number(v)); if (!isFinite(n) || n < min) n = min; if (n > max) n = max; return n; }
  function sanitizeRole(r) {
    if (!r || typeof r !== 'object') return null;
    var name = str(r.name, 60);
    if (!name) return null;
    return { id: validId(r.id) ? r.id : newId(), name: name, type: r.type === 'permanent' ? 'permanent' : 'temporary', person: str(r.person, 60), count: schedInt(r.count == null ? 1 : r.count, 0, 9999) };
  }
  function sanitizeEquip(e) {
    if (!e || typeof e !== 'object') return null;
    var name = str(e.name, 60);
    if (!name) return null;
    return { id: validId(e.id) ? e.id : newId(), name: name, source: e.source === 'Own' ? 'Own' : 'Rental' };
  }
  function sanitizeCounts(o, max) {
    var out = {};
    if (o && typeof o === 'object') Object.keys(o).slice(0, 200).forEach(function (k) {
      var n = num3(o[k], 0);
      if (n > 0 && /^\d+$/.test(k)) out[k] = Math.min(n, max || 9999);
    });
    return out;
  }
  function sanitizeSchedTask(t) {
    t = t && typeof t === 'object' ? t : {};
    var out = { dur: Math.min(num3(t.dur, 0), 9999), start: isDate(t.start) ? t.start : '', par: !!t.par, mp: sanitizeCounts(t.mp), eq: sanitizeCounts(t.eq) };
    if (/^[a-z][a-z0-9]{1,23}$/.test(String(t.tpl || ''))) out.tpl = t.tpl;
    if (t.hand && out.tpl) out.hand = 1;   // the norm was chosen by hand: it stays when the schedule is generated again
    if (t.gangs != null) { var tg = num(t.gangs, 0.5, 10); out.gangs = Math.round(tg * 2) / 2; }
    if (Array.isArray(t.pred)) {
      out.pred = [];
      t.pred.slice(0, 12).forEach(function (q) {
        if (!q || typeof q !== 'object' || !/^\d+$/.test(String(q.id))) return;
        out.pred.push({ id: String(q.id), type: ['FS', 'SS', 'FF', 'SF'].indexOf(q.type) >= 0 ? q.type : 'FS', lag: Math.round(Math.min(999, Math.max(-999, Number(q.lag) || 0))) });
      });
    }
    if (Number(t.delay) > 0) out.delay = Math.min(999, Math.round(Number(t.delay)));
    if (isDate(t.snet)) out.snet = t.snet;
    if (Array.isArray(t.split) && t.split.length >= 2) {
      var m = Math.min(num(t.split[0], 0, 100), 100), l = Math.min(num(t.split[1], 0, 100), 100);
      out.split = t.split.length >= 3 ? [m, l, Math.min(num(t.split[2], 0, 100), 100)] : [m, l];   // two numbers = an older save: equipment is the rest
      if (t.su) out.su = true;   // the split was typed in by hand: the rate analysis never replaces it
    }
    return out;
  }
  /* productivity assumptions: { hours, factor, types: { id: { per:{unit:n}, crew:{name:n}, eq:{name:n}, preset } } } */
  function sanitizeProd(pr) {
    pr = pr && typeof pr === 'object' ? pr : {};
    var out = { hours: num(pr.hours == null ? 8 : pr.hours, 1, 16), factor: num(pr.factor == null ? 1 : pr.factor, 0.2, 3), maxDays: num(pr.maxDays == null ? 20 : pr.maxDays, 0, 365), earth: /^(auto|manual|mech)$/.test(pr.earth) ? pr.earth : 'auto', parallel: !!pr.parallel, maxPeople: num(pr.maxPeople == null ? 0 : pr.maxPeople, 0, 2000), cure: num(pr.cure == null ? 7 : pr.cure, 0, 60), mechMin: num(pr.mechMin == null ? 100 : pr.mechMin, 0, 100000), types: {} };
    if (pr.region !== '' && pr.region != null && /^[0-5]$/.test(String(pr.region))) out.region = +pr.region;   // national norms: index of the region, none = national median
    if (pr.source === 'nat' || pr.source === 'ra') out.source = pr.source;   // where norms come from: own norms (default), national norms, or the item's rate analysis
    if (pr.roleMap && typeof pr.roleMap === 'object') {   // trade of a rate analysis -> role of the schedule ('' = keep as its own role)
      out.roleMap = {}; Object.keys(pr.roleMap).slice(0, 120).forEach(function (k) { var v = pr.roleMap[k]; if (typeof v === 'string' && k.length < 61 && v.length < 61) out.roleMap[k.toLowerCase().trim()] = v.trim(); });
    }
    function nmap(m) {
      var r = {};
      if (m && typeof m === 'object') Object.keys(m).slice(0, 12).forEach(function (k) {
        var nk = String(k).replace(/\s+/g, ' ').trim().slice(0, 40), v = num(m[k], 0, 100000);
        if (nk) r[nk] = v;
      });
      return r;
    }
    if (pr.types && typeof pr.types === 'object') Object.keys(pr.types).slice(0, 200).forEach(function (id) {
      var o = pr.types[id];
      if (!/^[a-z0-9_]{1,24}$/.test(id) || !o || typeof o !== 'object') return;
      var e = {};
      if (o.per && typeof o.per === 'object') { e.per = nmap(o.per); Object.keys(e.per).forEach(function (k) { if (!(e.per[k] > 0)) delete e.per[k]; }); }
      if (o.crew && typeof o.crew === 'object') e.crew = nmap(o.crew);
      if (o.eq && typeof o.eq === 'object') e.eq = nmap(o.eq);
      if (o.gangs != null) { var gg = num(o.gangs, 0.5, 10); e.gangs = Math.round(gg * 2) / 2; }
      if (typeof o.preset === 'string' && /^[A-Za-z0-9_ -]{1,40}$/.test(o.preset)) e.preset = o.preset;
      if (typeof o.note === 'string' && o.note.trim()) e.note = o.note.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (Object.keys(e).length) out.types[id] = e;
    });
    /* the user's own norms: one project's list, picked like library norms */
    if (Array.isArray(pr.custom)) {
      var seenC = {}, cl = [];
      pr.custom.slice(0, 80).forEach(function (q) {
        if (!q || typeof q !== 'object' || !/^u_[a-z0-9]{1,20}$/.test(String(q.id)) || seenC[q.id]) return;
        var nm = String(q.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), un = String(q.unit || '').replace(/\s+/g, ' ').trim().slice(0, 10), ou = num(q.out, 0, 1e7);
        if (!nm || !un || !(ou > 0)) return;
        seenC[q.id] = 1;
        cl.push({ id: q.id, name: nm, unit: un, out: ou, crew: nmap(q.crew), eq: nmap(q.eq), note: String(q.note || '').replace(/\s+/g, ' ').trim().slice(0, 160) });
      });
      if (cl.length) out.custom = cl;
    }
    return out;
  }
  /* a preset: a named set of setup parts that can be applied to a project.
     parts: { prod: {hours,factor,types,keepTypes}, mp: [{name,type,person,count}], eq: [{name,source}], cf: {misc,overhead,profit,defSplit,presets,advPct,interim} } */
  function sanitizePreset(q) {
    if (!q || typeof q !== 'object') return null;
    var name = String(q.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) return null;
    var id = typeof q.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(q.id) ? q.id : 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var parts = {}, pp = q.parts && typeof q.parts === 'object' ? q.parts : {};
    if (pp.prod && typeof pp.prod === 'object') { parts.prod = sanitizeProd(pp.prod); if (pp.prod.keepTypes) parts.prod.keepTypes = true; }
    if (Array.isArray(pp.mp) && pp.mp.length) parts.mp = sanitizeSched({ roles: pp.mp }).roles.map(function (r) { return { name: r.name, type: r.type, person: r.person, count: r.count }; });
    if (Array.isArray(pp.eq) && pp.eq.length) parts.eq = sanitizeSched({ equip: pp.eq }).equip.map(function (e) { return { name: e.name, source: e.source }; });
    if (pp.cf && typeof pp.cf === 'object') {
      var c = sanitizeSched({ cf: pp.cf }).cf;
      parts.cf = { misc: c.misc, overhead: c.overhead, profit: c.profit, defSplit: c.defSplit, presets: c.presets, advPct: c.advPct, interim: c.interim };
    }
    if (!Object.keys(parts).length) return null;
    return { id: id, name: name, parts: parts };
  }
  function sanitizePresetList(list) {
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).slice(0, 60).forEach(function (q) { var x = sanitizePreset(q); if (x && !seen[x.id]) { seen[x.id] = true; out.push(x); } });
    return out;
  }
  /* norms library v2 (the user's productivity-norms workbook): ids of the first library mapped to the new ones, for schedules saved before */
  var NORM_V1 = {"et001":"et002","et002":"et002","et003":"et003","et004":"et003","et005":"et131","et006":"et007","et007":"et008","et008":"et007","et009":"et007","et010":"et110","et011":"et012","et012":"et014","et013":"et015","et014":"et016","et015":"et016","et016":"et018","et017":"et019","et020":"et022","et021":"et023","et022":"et023","et023":"et129","et024":"et023","et025":"et130","et028":"et024","et029":"et024","et030":"et024","et031":"et024","et032":"et024","et033":"et025","et034":"et026","et035":"et027","et036":"et028","et037":"et029","et038":"et030","et039":"et025","et040":"et027","et041":"et043","et042":"et043","et043":"et044","et044":"et046","et045":"et045","et046":"et044","et047":"et045","et048":"et046","et049":"et047","et050":"et047","et051":"et048","et052":"et049","et053":"et050","et054":"et051","et056":"et053","et058":"et034","et059":"et053","et060":"et053","et061":"et053","et062":"et054","et063":"et055","et064":"et033","et065":"et057","et066":"et033","et067":"et057","et068":"et058","et069":"et059","et070":"et061","et071":"et060","et072":"et060","et073":"et061","et074":"et062","et075":"et063","et076":"et061","et077":"et099","et078":"et064","et079":"et065","et080":"et065","et082":"et065","et083":"et067","et084":"et068","et085":"et068","et086":"et068","et087":"et068","et088":"et068","et090":"et075","et092":"et076","et093":"et071","et094":"et072","et095":"et073","et096":"et074","et097":"et070","et098":"et077","et100":"et040","et101":"et040","et103":"et040","et104":"et041","et106":"et095","et107":"et096","et108":"et097","et110":"et098","et111":"et099","et112":"et100","et113":"et101","et114":"et102","et115":"et103","et116":"et104","et117":"et104","et118":"et105","et120":"et106","et121":"et107","et122":"et108","et123":"et109","et124":"et110","et125":"et111","et126":"et112","et127":"et113","et128":"et114","et129":"et115","et130":"et116","et131":"et117","et132":"et118","et133":"et119","et134":"et120","et135":"et121","et136":"et122","et137":"et123","et138":"et124","et139":"et125","et140":"et126","et141":"et127","et142":"et001","et143":"et001","et145":"et003","et146":"et005","et147":"et005","et148":"et131","et149":"et132","et150":"et132","et151":"et004","et152":"et004","et153":"et006","et154":"et006","et155":"et133","et156":"et133","et157":"et134","et158":"et134","et159":"et007","et160":"et008","et161":"et008","et162":"et009","et163":"et009","et164":"et010","et165":"et011","et166":"et034","et167":"et035","et168":"et036","et169":"et037","et170":"et033","et171":"et033","et172":"et033","et173":"et033","et174":"et034","et175":"et029","et176":"et032","et177":"et026","et178":"et069","et179":"et068","et180":"et056","et181":"et052","et182":"et021","et183":"et128","et185":"et033","et186":"et078","et187":"et079","et188":"et080","et189":"et081","et190":"et082","et191":"et083","et192":"et084","et193":"et085","et194":"et086","et195":"et087","et196":"et088","et197":"et089","et198":"et090","et199":"et091","et200":"et092","et201":"et093","et202":"et094"};
  function migrateNormId(id) { return NORM_V1[id] || id; }

  function sanitizeSched(s) {
    s = s && typeof s === 'object' ? s : {};
    var oldNorms = !(Number(s.nv) >= 2);
    var cf = s.cf && typeof s.cf === 'object' ? s.cf : {};
    var misc = num(cf.misc == null ? 2 : cf.misc, 0, 100), overhead = num(cf.overhead == null ? 7.5 : cf.overhead, 0, 100), profit = num(cf.profit == null ? 7.5 : cf.profit, 0, 100);
    var pool = Math.max(0, Math.round((100 - misc - overhead - profit) * 100) / 100);
    var legacy = !!cf.legacy, ds;
    if (Array.isArray(cf.defSplit) && cf.defSplit.length >= 3) ds = [num(cf.defSplit[0], 0, 100), num(cf.defSplit[1], 0, 100), num(cf.defSplit[2], 0, 100)];
    else if (Array.isArray(cf.defSplit) && cf.defSplit.length === 2) {   // older save: withholding tax was one of the indirect costs, equipment was what was left
      var dm = num(cf.defSplit[0], 0, 100), dl = num(cf.defSplit[1], 0, 100);
      ds = [dm, dl, Math.max(0, Math.round((pool - dm - dl) * 100) / 100)];
      legacy = true;
    } else ds = [65, 15, 3];
    var presets = [];
    (Array.isArray(cf.presets) ? cf.presets : []).slice(0, 8).forEach(function (q) {
      if (!q || typeof q !== 'object' || !Array.isArray(q.split) || q.split.length < 3) return;
      var nm = String(q.name || '').replace(/\s+/g, ' ').trim().slice(0, 30);
      if (nm) presets.push({ name: nm, split: [num(q.split[0], 0, 100), num(q.split[1], 0, 100), num(q.split[2], 0, 100)] });
    });
    var hol = [];
    (Array.isArray(s.hol) ? s.hol : []).slice(0, 150).forEach(function (h) {
      if (!h || !isDate(h.from)) return;
      var to = isDate(h.to) && h.to > h.from ? h.to : '';
      hol.push({ from: h.from, to: to, name: String(h.name || '').replace(/\s+/g, ' ').trim().slice(0, 40) });
    });
    hol.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
    var cuts = [];
    (Array.isArray(cf.cuts) ? cf.cuts : []).slice(0, 24).forEach(function (d) { if (isDate(d) && cuts.indexOf(d) < 0) cuts.push(d); });
    cuts.sort();
    var tasks = {};
    if (s.tasks && typeof s.tasks === 'object') Object.keys(s.tasks).slice(0, 4000).forEach(function (k) {
      if (/^\d+$/.test(k)) {
        var tk = sanitizeSchedTask(s.tasks[k]);
        if (tk.split && tk.split.length === 2) tk.split.push(Math.max(0, Math.round((pool - tk.split[0] - tk.split[1]) * 100) / 100));
        tasks[k] = tk;
      }
    });
    var prodOut = sanitizeProd(s.prod);
    if (oldNorms) {
      Object.keys(tasks).forEach(function (k) { if (tasks[k] && tasks[k].tpl) tasks[k].tpl = migrateNormId(tasks[k].tpl); });
      var nt = {};
      Object.keys(prodOut.types || {}).forEach(function (k) { var nk = migrateNormId(k); if (!nt[nk]) nt[nk] = prodOut.types[k]; });
      prodOut.types = nt;
    }
    /* tasks that are not in the BoQ (mobilization, curing, handover): shown before or after the BoQ rows, with dates and no money.
       Always written, also when empty: a missing list means an older app sent the project. */
    var extra = [];
    (Array.isArray(s.extra) ? s.extra : []).slice(0, 200).forEach(function (x) { if (x && validId(x.id) && str(x.desc, 80)) extra.push({ id: x.id, desc: str(x.desc, 80), at: x.at === 'start' ? 'start' : 'end', done: x.done === true }); });
    return {
      nv: 2, extra: extra,
      start: isDate(s.start) ? s.start : '',
      off: Array.isArray(s.off) ? s.off.map(function (d) { return schedInt(d, 0, 6); }).filter(function (d, i, a) { return a.indexOf(d) === i; }).slice(0, 3) : SCHED_OFF.slice(),
      roles: mapList(s.roles, sanitizeRole, 80),
      equip: mapList(s.equip, sanitizeEquip, 60),
      tasks: tasks,
      prod: prodOut,
      nest: (function () { var o = {}, n = 0; if (s.nest && typeof s.nest === 'object') Object.keys(s.nest).forEach(function (k) { if (n < 500 && (s.nest[k] === 'in' || s.nest[k] === 'out')) { o[String(k).slice(0, 40)] = s.nest[k]; n += 1; } }); return o; })(),
      hol: hol,
      cf: {
        misc: misc, overhead: overhead, profit: profit,
        mode: cf.mode === 'an' || cf.mode === 'full' ? cf.mode : 'preset',   // where the material / labour / equipment split comes from: presets, the rate analysis, or the analysis with its own overhead and profit
        defSplit: ds, presets: presets, legacy: legacy, advPct: num(cf.advPct == null ? 20 : cf.advPct, 0, 100),
        interim: schedInt(cf.interim == null ? 3 : cf.interim, 0, 20), cuts: cuts
      }
    };
  }


  /* ---------- price library: material, labour and equipment prices, kept once for every project ---------- */
  function priceOrNull(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.min(v, 1e12) : null; }
  /* a percentage 0..100 (loading, unloading and transport on top of the supply price) */
  function pct(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.min(Math.round(v * 100) / 100, 100) : 0; }
  /* loading and transport can cost more than the material itself (sand from far away), so this one may pass 100% */
  function transportPct(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.min(Math.round(v * 100) / 100, 1000) : 0; }
  /* the past values of one price, newest first: [date, value] pairs (about two years of quarterly updates, at most 12) */
  function sanitizeHist(h) {
    var out = [];
    (Array.isArray(h) ? h : []).forEach(function (p) { if (Array.isArray(p) && out.length < 12) { var v = priceOrNull(p[1]); if (v != null) out.push([isDate(p[0]) ? p[0] : '', v]); } });
    return out;
  }
  function withHist(o, x) { var h = sanitizeHist(x.hist); if (h.length) o.hist = h; return o; }
  /* ---------- where a price is from, and what it costs to bring the material to a project ----------
     A material keeps one ticked price (price, vat, date, brand, place) and any number of others (offers).
     A project says where it is (trans.place) and what transport costs from each price place, in % of the price, for heavy and for light materials.
     Local materials (sand, stone, blocks) are bought near the site: only a price from the project's own place is used for them. */
  var TGROUPS = ['local', 'heavy', 'light', 'none'];
  function sanitizeOffer(o) {
    if (!o || typeof o !== 'object') return null;
    var x = { id: validId(o.id) ? o.id : newId(), price: priceOrNull(o.price), vat: pct(o.vat), date: isDate(o.date) ? o.date : '', brand: str(o.brand, 60), place: str(o.place, 40) };
    return x.price || x.brand || x.place ? x : null;
  }
  function transportGroup(m) {
    if (m && TGROUPS.indexOf(m.tg) >= 0) return m.tg;
    var n = String(m && m.desc || ''), g = String(m && m.group || '');
    if (/^(electric power|fabrication cost|punching cost|stone chiselling|transportation cost|polishing)/i.test(n)) return 'none';
    if (/^(river |crushed |natural |washed )?sand$|^(river|crushed|natural|washed) sand|^(aggregate|gravel|basaltic|trachytic|white stone|stone chips|selected (material|fill)|red ash|pumice|scoria|murram|water$|cobble|clay soil|straw|mortar|(hollow|solid) (concrete )?block|hcb|ribbed slab block|hydra ?form|ordinary brick|brick|eucalyptus)/i.test(n)) return 'local';
    if (/^(paint|electrical)/i.test(g)) return 'light';
    if (/^plumbing/i.test(g)) return /pipe|tank|basin|\bwc\b|tub|jacuzzi|shower (plate|unit|booth)|urinal|sink|trough|pump|heater|tray 7/i.test(n) ? 'heavy' : 'light';
    if (/^doors/i.test(g)) return /door|window|frame|gate|cabinet|cupboard/i.test(n) && !/lock|hinge|handle|closer/i.test(n) ? 'heavy' : 'light';
    return 'heavy';
  }
  function placeKey(s) { return String(s || '').toLowerCase().replace(/\b(town|city|administration|woreda|zone|kebele|magaalaa|aanaa)\b/g, ' ').replace(/[^a-z0-9\u00c0-\uffff]+/g, ' ').trim(); }
  function samePlace(a, b) { var x = placeKey(a), y = placeKey(b); return !!x && x === y; }
  function pctOrNull(v) { return v === '' || v == null || !isFinite(Number(v)) || Number(v) < 0 ? null : Math.min(Math.round(Number(v) * 100) / 100, 1000); }
  function sanitizeTrans(x) {
    if (!x || typeof x !== 'object') return null;
    var o = { place: str(x.place, 40), rows: [], over: {} }, seen = {}, n = 0;
    (Array.isArray(x.rows) ? x.rows : []).slice(0, 40).forEach(function (r) { var f = str(r && r.from, 40), k = placeKey(f); if (!k || seen[k]) return; seen[k] = 1; o.rows.push({ from: f, heavy: pctOrNull(r.heavy), light: pctOrNull(r.light) }); });
    if (x.over && typeof x.over === 'object') Object.keys(x.over).forEach(function (id) {
      var v = x.over[id]; if (!v || !/^\d{1,20}$/.test(id) || ++n > 2000) return;
      var q = {}; if (TGROUPS.indexOf(v.g) >= 0) q.g = v.g; if (pctOrNull(v.pct) != null) q.pct = pctOrNull(v.pct); if (priceOrNull(v.haul)) q.haul = priceOrNull(v.haul);
      if (Object.keys(q).length) o.over[id] = q;
    });
    return o.place || o.rows.length || Object.keys(o.over).length ? o : null;
  }
  /* the material as one project sees it: which price, which transport %. why: '' = clear, 'local' = no price from the project's place, 'noplace' = the price does not say where it is from,
     'norow' = no % typed for that place (the last two keep the % of the price list) */
  function matFor(m, trans) {
    if (!trans || !trans.place || !m) return m;
    var ov = trans.over && trans.over[m.id] || {}, g = ov.g || transportGroup(m), o = Object.assign({}, m, { tgE: g, haul: ov.haul || 0, why: '' });
    if (g === 'local' && !samePlace(m.place, trans.place)) {
      var near = (m.offers || []).filter(function (x) { return x.price > 0 && samePlace(x.place, trans.place); }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; })[0];
      if (near) { o.price = near.price; o.vat = near.vat; o.date = near.date; o.brand = near.brand; o.place = near.place; o.offerId = near.id; }
      else if (m.price > 0 && m.place && ov.pct == null) { o.price = null; o.why = 'local'; return o; }
    }
    if (ov.pct != null) o.transport = ov.pct;
    else if (g === 'none' || samePlace(o.place, trans.place)) o.transport = 0;
    else if (!(o.price > 0)) o.transport = 0;
    else if (!o.place) o.why = 'noplace';
    else {
      var row = (trans.rows || []).filter(function (r) { return samePlace(r.from, o.place); })[0], v = row ? row[g === 'light' ? 'light' : 'heavy'] : null;
      if (v != null) o.transport = v; else o.why = 'norow';
    }
    return o;
  }
  /* the price library as one project sees it (a copy: never edit its materials); a project without a place uses the list as it is */
  function projectLib(lib, p) {
    var tr = p && p.trans; if (!tr || !tr.place) return lib;
    return Object.assign({}, lib, { materials: lib.materials.map(function (m) { return matFor(m, tr); }) });
  }
  /* tick another price of a material: it becomes the price in use, the old one stays in the list */
  function useOffer(m, id) {
    var at = -1; (m.offers || []).forEach(function (o, i) { if (o.id === id) at = i; }); if (at < 0) return false;
    var n = m.offers[at], was = sanitizeOffer({ price: m.price, vat: m.vat, date: m.date, brand: m.brand, place: m.place });
    if (was) m.offers[at] = was; else m.offers.splice(at, 1);
    m.price = n.price; m.vat = n.vat; m.date = n.date; m.brand = n.brand; m.place = n.place; m.qtr = '';
    return true;
  }
  /* every place the prices of the list are from, as first written */
  function pricePlaces(lib) {
    var seen = {}, out = [];
    function add(s) { var k = placeKey(s); if (k && !seen[k]) { seen[k] = 1; out.push(s); } }
    (lib.materials || []).forEach(function (m) { add(m.place); (m.offers || []).forEach(function (o) { add(o.place); }); });
    return out;
  }
  /* names of the starter list that held a brand: [the general name, the brand] */
  var RENAMED = {
    "Chrome towel hanger (RAK)": ["Chrome towel hanger", "RAK"],
    "Soap tray / holder (RAK)": ["Soap tray / holder", "RAK"],
    "Toilet paper holder (RAK)": ["Toilet paper holder", "RAK"],
    "PPR pipe 20 mm (RAK), 4 m length": ["PPR pipe 20 mm, 4 m length", "RAK"],
    "PPR pipe 25 mm (RAK), 4 m length": ["PPR pipe 25 mm, 4 m length", "RAK"],
    "Gate valve 1\" (GS, Italy made)": ["Gate valve 1\"", "GS, Italy"],
    "Gate valve 3/4\" (GS, Italy made)": ["Gate valve 3/4\"", "GS, Italy"],
    "Gate valve 2\" (GS, Italy made)": ["Gate valve 2\"", "GS, Italy"],
    "Hand wash basin 45x55 cm AQUA": ["Hand wash basin 45x55 cm", "AQUA"],
    "Low-level WC suite (pan, cistern, seat), AQUA": ["Low-level WC suite (pan, cistern, seat)", "AQUA"],
    "Automatic hand dryer (VORTICE or equivalent)": ["Automatic hand dryer", "Vortice"],
    "Plastic (Roto) water tank 5 m3": ["Plastic water tank 5 m3", "Roto"],
    "Ribbed sheet soffit G-28 (Lumux)": ["Ribbed sheet soffit G-28", "Lumux"],
    "Red ash (pumice, Matahara)": ["Red ash (pumice)", ""],
    "Waterproof single-pole switch (Legrand Nepteo 686760)": ["Waterproof single-pole switch", "Legrand Nepteo 686760"],
    "TV coaxial socket outlet (Legrand Vela or equivalent)": ["TV coaxial socket outlet", "Legrand Vela"],
    "FRATER FITTING CLS-40-LSY410YB 40W": ["LED light fitting 40 W", "Frater CLS-40-LSY410YB"],
    "FRATER FITTING FRSP-LED 218-25W": ["LED light fitting 25 W", "Frater FRSP-LED 218"],
    "FRATER FITTING FRSP-LED 236-47W": ["LED light fitting 47 W", "Frater FRSP-LED 236"],
    "2-LED panel light NPNLED 4514/43 W with lamp": ["LED panel light 43 W", "NPNLED 4514"],
    "3-LED panel light NPNLED 4513/37 W with lamp": ["LED panel light 37 W, 60x60 cm", "NPNLED 4513"],
    "4-Down light NLED 9188M 24 W with lamp": ["LED down light 24 W", "NLED 9188M"],
    "5-Down light NLED 9185M 18 W with lamp": ["LED down light 18 W", "NLED 9185M"],
    "Emergency light DISANO 612 with 1x18 W lamp and 3 h battery (Type E1)": ["Emergency light 18 W, 3 h battery", "Disano 612"],
    "Acrylic emulsion paint (Perfex or equal)": ["Acrylic emulsion paint", "Perfex"],
    "Texture paint (Contextra or equal)": ["Texture paint", "Contextra"],
    "Bolt with plug (fischer)": ["Bolt with plug", "Fischer"],
    "Gypsum Extra (Chack)": ["Gypsum powder (chack)", "Gypsum Extra"],
    "G-28 CIS Roof Cover, Horse": ["Corrugated iron sheet G-28", "Horse"],
    "G-30 CIS Roof Cover, Horse": ["Corrugated iron sheet G-30", "Horse"],
    "G-32 CIS Roof Cover, Horse": ["Corrugated iron sheet G-32", "Horse"],
    "G-35 CIS Roof Cover, Horse": ["Corrugated iron sheet G-35", "Horse"],
    "Double gang switch (Legrand Suno or equivalent)": ["Double gang switch", "Legrand Suno"],
    "Intermediate switch (Legrand Suno or equivalent)": ["Intermediate switch", "Legrand Suno"],
    "Single switch (Legrand Suno or equivalent)": ["Single switch", "Legrand Suno"],
    "Two-way switch (Legrand Suno or equivalent)": ["Two-way switch", "Legrand Suno"],
    "Socket outlet 16A/1P (Legrand Suno or equivalent)": ["Socket outlet 16 A, single", "Legrand Suno"],
    /* one way of writing names (2.135): what it is, the size, the type */
    "Duct noise attenuator 60x400x300 mm": ["Duct noise attenuator 600x400x300 mm", ""],
    "Corrugated iron sheet (CIS)": ["Corrugated iron sheet, any gauge", ""],
    "G-28 G.I. sheet": ["Flat galvanized sheet G-28, 1 m wide", ""],
    "G-30 G.I. sheet": ["Flat galvanized sheet G-30, 1 m wide", ""],
    "G-28 galvanized flashing, dev. length 670 mm": ["Flashing G-28, 67 cm wide", ""],
    "Galvanized flashing, dev. length 50 cm (30 ga, used for G-32 copping)": ["Flashing G-30, 50 cm wide", ""],
    "Galvanized flashing, dev. length 67 cm (30 ga, used for G-32 gutter)": ["Flashing G-30, 67 cm wide", ""],
    "Galvanized sheet flashing, dev. length 19 cm": ["Flashing, 19 cm wide", ""],
    "Galvanized sheet flashing, dev. length 33 cm": ["Flashing, 33 cm wide", ""],
    "Galvanized sheet gutter, dev. length 70 cm": ["Gutter sheet, 70 cm wide", ""],
    "2-LED panel light 43 W with lamp": ["LED panel light 43 W", ""],
    "3-LED panel light 37 W with lamp": ["LED panel light 37 W, 60x60 cm", ""],
    "4-Down light 24 W with lamp": ["LED down light 24 W", ""],
    "5-Down light 18 W with lamp": ["LED down light 18 W", ""],
    "7-Wall/surface light NWM355R 18 W with lamp": ["LED wall light 18 W, outdoor", ""],
    "Bathroom mirror light fitting (Type-5) with lamp": ["Bathroom mirror light", ""],
    "Bedroom indoor light fitting (Type-6) with lamp": ["Bedroom light", ""],
    "Living room indoor light fitting (Type-7) with lamp": ["Living room light", ""],
    "LED chandelier 5x18 W, 7200 lm (Type-8) with lamps": ["LED chandelier 5x18 W", ""],
    "Pendant light 250 W for building entrance (Type-9) with lamp": ["Pendant light 250 W", ""],
    "Sauna light 70 W (Type-10) with lamp": ["Sauna light 70 W", ""],
    "Emergency light with 1x18 W lamp and 3 h battery (Type E1)": ["Emergency light 18 W, 3 h battery", ""],
    "RHS (various sizes)": ["Steel tube (RHS), any size", ""],
    "Steel pipe CHS (various sizes)": ["Round steel pipe (CHS), any size", ""],
    "Steel plate (various thicknesses)": ["Steel plate, any thickness", ""],
    "Angle iron (various sizes)": ["Angle iron, any size", ""],
    "Reinforcement steel (general)": ["Reinforcement steel, any size", ""],
    "Antique built-in cupboard (best quality)": ["Built-in cupboard, antique finish", ""],
    "Antique MDF board wooden door (best quality)": ["MDF door, antique finish", ""],
    "MDF wooden door": ["MDF door", ""],
    "Solid wooden door (best quality)": ["Solid wooden door", ""],
    "Woyra plywood built-in cupboard (standard version)": ["Built-in cupboard, woyra plywood", ""],
    "Tsid timber (door)": ["Tsid timber for door", ""],
    "Abujedid": ["Abujedid (ceiling cloth)", ""],
    "Fyzit": ["Fyzit (hardboard)", ""],
    "1 mm metal sheet imitation profile door, SDI type (made)": ["Imitation profile door 1 mm, covered (made)", ""],
    "DPC Asphalt paint": ["Bitumen paint for DPC", ""],
    "Asphalt / bitumen paint (joint coating)": ["Bitumen paint", ""],
    "Gallon (paint container)": ["Paint container", ""],
    "Chrome flexible shut-up hose (shattaf) set": ["Shattaf hose set, chrome", ""],
    "Insulating screw-cap connector": ["Wire connector, screw cap", ""],
    "PVC insulated copper conductor 2.5 mm2": ["Electric wire 2.5 mm2", ""],
    "PVC insulated copper conductor 6 mm2": ["Electric wire 6 mm2", ""],
    "Copper conductor 1x10 mm2": ["Electric wire 10 mm2", ""],
    "Copper conductor 1x120 mm2": ["Electric wire 120 mm2", ""],
    "Power outlet 16A/1P+N+E with light indicator switch": ["Socket outlet 16 A, with switch and light", ""],
    "Power outlet 20A/1P+N+E with light indicator switch": ["Socket outlet 20 A, with switch and light", ""],
    "Power outlet 25A/1P+N+E with light indicator switch": ["Socket outlet 25 A, with switch and light", ""],
    "Socket outlet 16A/1P": ["Socket outlet 16 A, single", ""],
    "Socket outlet 16A/1P, waterproof (IP44)": ["Socket outlet 16 A, waterproof", ""],
    "Twin socket outlet 16A/1P": ["Socket outlet 16 A, twin", ""],
    "Deformed bar dia 12 mm, 100 mm long (J-bolt)": ["J-bolt 12 mm, 100 mm long", ""],
    "Deformed bar dia 16 mm, 400 mm long (J-bolt)": ["J-bolt 16 mm, 400 mm long", ""],
    "Deformed bar dia 20 mm, 400 mm long (anchor bolt)": ["Anchor bolt 20 mm, 400 mm long", ""],
    "Steel plate 2x(250x250x5 mm)": ["Steel plate 250x250x5 mm, pair", ""],
    "Surface metal enclosure for DB with lockable door, earthing lead, bus bar 63 A": ["Distribution board box 63 A, surface", ""],
    "Floor standing main distribution board enclosure, lockable door, earthing lead, 630 A busbar": ["Main distribution board box 630 A, floor standing", ""],
    "Surgeon's scrub-up trough 1200x400 stainless, knee mixer, soap dispenser, trap, brackets": ["Surgeon's scrub trough 1200x400 mm, with mixer", ""],
    "Half-round concrete pipe dia 30 cm": ["Half-round concrete pipe 30 cm", ""],
    "Half-round concrete pipe dia 40 cm": ["Half-round concrete pipe 40 cm", ""],
    "Hollow concrete block class A 10 cm": ["HCB 10 cm, class A", ""],
    "Hollow concrete block class A 15 cm": ["HCB 15 cm, class A", ""],
    "Hollow concrete block class B 10 cm": ["HCB 10 cm, class B", ""],
    "Hollow concrete block class B 15 cm": ["HCB 15 cm, class B", ""],
    "Hollow concrete block class B 20 cm": ["HCB 20 cm, class B", ""],
    "Hollow concrete block class C 10 cm": ["HCB 10 cm, class C", ""],
    "Hollow concrete block class C 15 cm": ["HCB 15 cm, class C", ""],
    "Hollow concrete block class C 20 cm": ["HCB 20 cm, class C", ""],
    "Solid concrete block class A 10 cm": ["Solid block 10 cm, class A", ""],
    "Solid concrete block class A 15 cm": ["Solid block 15 cm, class A", ""],
    "Solid concrete block class B 15 cm": ["Solid block 15 cm, class B", ""],
    "Solid concrete block class B 20 cm": ["Solid block 20 cm, class B", ""],
    "Solid concrete block class C 10 cm": ["Solid block 10 cm, class C", ""],
    "Solid concrete block class C 15 cm": ["Solid block 15 cm, class C", ""],
    "Deformed bar dia 10 mm": ["Deformed bar 10 mm", ""],
    "Deformed bar dia 12 mm": ["Deformed bar 12 mm", ""],
    "Deformed bar dia 14 mm": ["Deformed bar 14 mm", ""],
    "Deformed bar dia 16 mm": ["Deformed bar 16 mm", ""],
    "Deformed bar dia 20 mm": ["Deformed bar 20 mm", ""],
    "Deformed bar dia 24 mm": ["Deformed bar 24 mm", ""],
    "Deformed bar dia 8 mm": ["Deformed bar 8 mm", ""],
    "Plain bar dia 6 mm": ["Plain bar 6 mm", ""],
    "Reinforcement bar dia 12-32 mm": ["Reinforcement bar 12-32 mm", ""],
    "Reinforcement bar dia 6-10 mm": ["Reinforcement bar 6-10 mm", ""],
    "RHS 20x20x1.5 mm": ["Square tube (RHS) 20x20x1.5 mm", ""],
    "RHS 30x30x2 mm": ["Square tube (RHS) 30x30x2 mm", ""],
    "RHS 30x30x2.5 mm": ["Square tube (RHS) 30x30x2.5 mm", ""],
    "RHS 40x40x2 mm": ["Square tube (RHS) 40x40x2 mm", ""],
    "RHS 80x80x3 mm": ["Square tube (RHS) 80x80x3 mm", ""],
    "Strut dia 60 mm": ["Strut 60 mm", ""],
    "Manhole cover, cast iron dia 600 mm with frame": ["Manhole cover, cast iron 600 mm with frame", ""],
    "Eucalyptus 10-12 cm": ["Eucalyptus pole 10-12 cm", ""],
    "Eucalyptus 6-8 cm": ["Eucalyptus pole 6-8 cm", ""],
    "Eucalyptus 8-10 cm": ["Eucalyptus pole 8-10 cm", ""],
    "G-28 CIS Roof Cover": ["Corrugated iron sheet G-28", ""],
    "G-28 ridge cover Dev. Length 0f 33cm": ["Ridge cover G-28, 33 cm wide", ""],
    "G-30 CIS Roof Cover": ["Corrugated iron sheet G-30", ""],
    "G-30 ridge cover Dev. Length 0f 33cm": ["Ridge cover G-30, 33 cm wide", ""],
    "G-32 CIS Roof Cover": ["Corrugated iron sheet G-32", ""],
    "G-35 CIS Roof Cover": ["Corrugated iron sheet G-35", ""],
    "G-32 ridge cover Dev. Length 0f 33cm": ["Ridge cover G-32, 33 cm wide", ""],
    "Laminated kitchen cabinet, lower (best quality)": ["Kitchen cabinet, laminated, lower", ""],
    "Laminated kitchen cabinet, upper (best quality)": ["Kitchen cabinet, laminated, upper", ""],
    "PVC kitchen cabinet, lower (best quality)": ["Kitchen cabinet, PVC, lower", ""],
    "PVC kitchen cabinet, upper (best quality)": ["Kitchen cabinet, PVC, upper", ""],
    "Solid wood kitchen cabinet, lower (best quality)": ["Kitchen cabinet, solid wood, lower", ""],
    "Solid wood kitchen cabinet, upper (best quality)": ["Kitchen cabinet, solid wood, upper", ""],
    "Aluminium handrail grill dia 13 mm": ["Aluminium handrail grill 13 mm", ""],
    "Aluminium handrail top pipe dia 50 mm": ["Aluminium handrail top pipe 50 mm", ""],
    "PVC down pipe dia 110 mm": ["PVC down pipe 110 mm", ""],
    "PVC down pipe dia 150 mm": ["PVC down pipe 150 mm", ""],
    "PVC down pipe dia 75 mm": ["PVC down pipe 75 mm", ""],
    "Copper earth rod dia 16 mm x 1500 mm with clamp": ["Copper earth rod 16 mm x 1500 mm with clamp", ""],
    "NYY 0.6/1 kV cable 3x10 mm2": ["Copper cable NYY 3x10 mm2", ""],
    "NYY 0.6/1 kV cable 5x10 mm2": ["Copper cable NYY 5x10 mm2", ""],
    "NYY 0.6/1 kV cable 5x6 mm2": ["Copper cable NYY 5x6 mm2", ""],
    "Copper earth rod dia 16 mm x 3000 mm with clamp": ["Copper earth rod 16 mm x 3000 mm with clamp", ""],
    "Refrigerant copper pipe dia 6.4 mm with closed cell insulation": ["Refrigerant copper pipe 6.4 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 9.5 mm with closed cell insulation": ["Refrigerant copper pipe 9.5 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 12.7 mm with closed cell insulation": ["Refrigerant copper pipe 12.7 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 15.9 mm with closed cell insulation": ["Refrigerant copper pipe 15.9 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 19.1 mm with closed cell insulation": ["Refrigerant copper pipe 19.1 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 22.2 mm with closed cell insulation": ["Refrigerant copper pipe 22.2 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 28.6 mm with closed cell insulation": ["Refrigerant copper pipe 28.6 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 34.9 mm with closed cell insulation": ["Refrigerant copper pipe 34.9 mm with closed cell insulation", ""],
    "Refrigerant copper pipe dia 41.3 mm with closed cell insulation": ["Refrigerant copper pipe 41.3 mm with closed cell insulation", ""],
    "Insulated flexible duct dia 100 mm": ["Insulated flexible duct 100 mm", ""],
    "Insulated flexible duct dia 150 mm": ["Insulated flexible duct 150 mm", ""],
    "Insulated flexible duct dia 200 mm": ["Insulated flexible duct 200 mm", ""],
    "Insulated flexible duct dia 250 mm": ["Insulated flexible duct 250 mm", ""],
    "Volume damper dia 150 mm for exhaust grille": ["Volume damper 150 mm for exhaust grille", ""]
  };
  /* trades and equipment that got a clearer name */
  var RENAMED_TRADE = {"Proofer": "Waterproofing Worker", "Dozer Operator": "Bulldozer Operator"}, RENAMED_EQP = {"Driller": "Drilling Machine", "Pick Up Vehicle": "Pickup Truck", "Hoisting Equipment": "Winch / Hoist", "Concrete Mixer (350L)": "Concrete Mixer 350 L", "Air compressor with spray gun": "Air Compressor with Spray Gun"};
  /* the same material that the built-in list once had twice: [the name that stayed, how many of its analysis units are in one unit of the old line] */
  var JOINED = {
    "Plastic emulsion paint (per gallon)": ["Plastic paint", 3.785],
    "Synthetic enamel paint (per gallon)": ["Synthetic paint", 3.785],
    "Anti-rust primer, red (per gallon)": ["Anti-rust primer", 3.785],
    "Nails 5-15 cm (per piece)": ["Nails 5-15 cm", 0.01],
    "Nails 10-12 cm": ["Nails 5-15 cm", 1],
    "Nails 6-8 cm": ["Nails 5-15 cm", 1],
    "Hollow concrete block 15x20x40 cm": ["HCB 15 cm, class C", 1],
    "Hollow concrete block 20x20x40 cm": ["HCB 20 cm, class C", 1],
    "Angle iron 30x30x3 mm (per kg)": ["Angle iron 30x30x3 mm", 0.735],
    "Wire mesh (per m)": ["Wire mesh", 1],
    "Metal bracket (gutter)": ["Metal bracket", 1],
    "Hinge (Torno)": ["Hinge", 1],
    "Polish (per lit)": ["Polish (per kg)", 1],
    "Terrazzo window cill for HCB": ["Terrazzo window sill", 4],
    "Marble window cill for HCB": ["Marble window sill", 4]
  };
  var JOINED_LC = {}; Object.keys(JOINED).forEach(function (k) { JOINED_LC[k.toLowerCase()] = JOINED[k]; });
  /* the lines of a price library that are the same material as another line: [{ old, now (null when only the old name is there), to, k }] */
  function repeats(lib) {
    function at(n) { n = n.toLowerCase(); return lib.materials.filter(function (m) { return m.desc.toLowerCase() === n; })[0] || null; }
    return Object.keys(JOINED).map(function (k) { return { old: at(k), now: at(JOINED[k][0]), to: JOINED[k][0], k: JOINED[k][1] }; }).filter(function (r) { return r.old; });
  }
  /* joins them: the prices go to the line that stays, in its own unit, and the analyses follow. starter: the rows of the built-in list; groups: [{ analyses, trans }].
     A line whose unit cannot be converted by itself (a piece against a kg) stays as long as an analysis uses it. Returns { joined, kept: [names] } */
  function joinRepeats(lib, starter, groups) {
    var res = { joined: 0, kept: [] };
    repeats(lib).forEach(function (r) {
      var old = r.old, unit = entryUnit(old), now = lib.materials.filter(function (m) { return m.desc.toLowerCase() === r.to.toLowerCase(); })[0];
      if (!now) { var s = (starter || []).filter(function (x) { return x[0] === r.to; })[0]; if (!s) return; now = sanitizeMat({ desc: s[0], pUnit: s[1], aUnit: s[2], conv: s[3], transport: s[4], group: s[5] }); lib.materials.splice(lib.materials.indexOf(old), 0, now); }
      var uses = []; (groups || []).forEach(function (g) { (g.analyses || []).forEach(function (an) { an.mats.forEach(function (m) { if (m.ref === old.id) uses.push(m); }); }); });
      function conv(p) { return Math.round(p / (old.conv || 1) / r.k * (now.conv || 1) * 100) / 100; }
      function same(a, b) { return a.price === b.price && samePlace(a.place, b.place) && String(a.brand || '').toLowerCase() === String(b.brand || '').toLowerCase(); }
      [old].concat(old.offers || []).forEach(function (o) {
        if (!(o.price > 0)) return;
        var n = sanitizeOffer({ price: conv(o.price), vat: o.vat, date: o.date, brand: o.brand, place: o.place });
        if (!(now.price > 0)) { now.price = n.price; now.vat = n.vat; now.date = n.date; if (n.brand) now.brand = n.brand; if (n.place) now.place = n.place; }
        else if (!same(now, n) && !(now.offers || []).some(function (x) { return same(x, n); })) (now.offers = now.offers || []).push(n);
      });
      if (uses.length && Math.abs(unitFactor(unit, now) - r.k) > 1e-9) { res.kept.push(old.desc); return; }
      uses.forEach(function (m) { m.ref = now.id; });
      (groups || []).forEach(function (g) { var ov = g.trans && g.trans.over; if (ov && ov[old.id]) { if (!ov[now.id]) ov[now.id] = ov[old.id]; delete ov[old.id]; } });
      aliasList(old).forEach(function (a) { rememberName(now, 'materials', a); });
      lib.materials.splice(lib.materials.indexOf(old), 1); res.joined++;
    });
    return res;
  }
  /* "EGA 300 roof sheet 0.35 mm" -> { base: "EGA 300 roof sheet", size: "0.35 mm" }; null when the name has no size */
  var SIZE_RE = /(?:\b\d+(?:[.\/-]\d+)?(?:\s?x\s?\d+(?:\.\d+)?)*\s?(?:mm2|mm|cm|A|W)\b|\b\d(?: ?\d\/\d)?(?:\/\d)?")/;
  function sizeOf(name) {
    var m = SIZE_RE.exec(String(name || '')); if (!m) return null;
    var b = (name.slice(0, m.index) + ' ' + name.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/\bdia\b\s*(?=,|$)/, '').replace(/ \/(?=\d)/, ' ').trim();
    return b.length > 2 ? { base: b, size: m[0] } : null;
  }
  /* materials that differ only in the size stand together, three or more of one unit: [{ items: [m] } or { base, items: [m, ...] }], in the order of the list, sizes from small to large */
  function sizeFamilies(list) {
    var by = {}, out = [], done = {};
    function key(m) { var s = sizeOf(m.desc); return s ? s.base.toLowerCase() + '|' + unitCanon(m.pUnit) : ''; }
    function val(m) { return sizeOf(m.desc).size.replace(/(\d+) (\d)\/(\d)/, function (z, a, b, c) { return String(+a + b / c); }).replace(/^(\d)\/(\d)/, function (z, b, c) { return String(b / c); }).match(/\d+(?:\.\d+)?/g).map(Number); }
    list.forEach(function (m) { var k = key(m); if (k) (by[k] = by[k] || []).push(m); });
    list.forEach(function (m) {
      var k = key(m), f = k && by[k].length > 2 ? by[k] : null;
      if (!f) { out.push({ items: [m] }); return; }
      if (done[k]) return; done[k] = 1;
      out.push({ base: sizeOf(m.desc).base, items: f.slice().sort(function (a, b) { var x = val(a), y = val(b); for (var i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; }) });
    });
    return out;
  }
  var RENAMED_LC = {}; Object.keys(RENAMED).forEach(function (k) { RENAMED_LC[k.toLowerCase()] = RENAMED[k][0].toLowerCase(); });
  /* an older list: the brand goes from the name to its own box; the old name stays as another name of the entry */
  function generalNames(list) {
    var have = {}; list.forEach(function (m) { have[m.desc.toLowerCase()] = 1; });
    list.forEach(function (m) {
      var r = Object.prototype.hasOwnProperty.call(RENAMED, m.desc) ? RENAMED[m.desc] : null; if (!r || have[r[0].toLowerCase()]) return;
      var al = aliasList(m); if (al.indexOf(m.desc) < 0 && (m.alias + '; ' + m.desc).length <= 160) m.alias = al.concat(m.desc).join('; ');
      if (!m.brand && m.price > 0) m.brand = r[1];
      have[r[0].toLowerCase()] = 1; m.desc = r[0];
    });
    return list;
  }
  function clearNames(list, key, map) {
    var have = {}; list.forEach(function (m) { have[m[key].toLowerCase()] = 1; });
    list.forEach(function (m) {
      var to = Object.prototype.hasOwnProperty.call(map, m[key]) ? map[m[key]] : ''; if (!to || have[to.toLowerCase()]) return;
      var al = aliasList(m); if (al.indexOf(m[key]) < 0 && (m.alias + '; ' + m[key]).length <= 160) m.alias = al.concat(m[key]).join('; ');
      have[to.toLowerCase()] = 1; m[key] = to;
    });
    return list;
  }
  /* today's name of something the built-in list once called another way; any other name comes back unchanged */
  function nameNow(kind, name) {
    var map = kind === 'labour' ? RENAMED_TRADE : kind === 'equipment' ? RENAMED_EQP : RENAMED, r = Object.prototype.hasOwnProperty.call(map, name) ? map[name] : null;
    return !r ? name : Array.isArray(r) ? r[0] : r;
  }
  /* units of a price list: PCS for what is bought by the piece, No for what an analysis counts; "15 m3" and "4 ml" keep their number */
  function priceUnit(u, count) {
    var t = str(u, 20), m = /^(\d+(?:\.\d+)?)\s*(.+)$/.exec(t), n = normalizeUnit(m ? m[2] : t);
    if (n === 'No' || n === 'PCS') n = count;
    return ((m ? m[1] + ' ' : '') + n).slice(0, 20);
  }
  function sanitizeMat(x) {
    if (!x || typeof x !== 'object' || !str(x.desc, 120)) return null;
    var conv = Number(x.conv);
    return withPlace(withHist({ id: validId(x.id) ? x.id : newId(), code: str(x.code, 20), desc: str(x.desc, 120), pUnit: priceUnit(x.pUnit, 'PCS'), price: priceOrNull(x.price),
      aUnit: priceUnit(x.aUnit, 'No').slice(0, 12), conv: isFinite(conv) && conv > 0 ? conv : 1, transport: transportPct(x.transport), vat: pct(x.vat), group: str(x.group, 30), date: isDate(x.date) ? x.date : '', qtr: str(x.qtr, 30),
      note: str(x.note, 200), sub: x.sub === true, alias: str(x.alias, 160), local: str(x.local, 80) }, x), x);
  }
  function withPlace(o, x) {
    var b = str(x.brand, 60), pl = str(x.place, 40), of = mapList(x.offers, sanitizeOffer, 20);
    if (b) o.brand = b; if (pl) o.place = pl; if (of.length) o.offers = of; if (TGROUPS.indexOf(x.tg) >= 0) o.tg = x.tg;
    return o;
  }
  function sanitizeLab(x) {
    if (!x || typeof x !== 'object' || !str(x.trade, 60)) return null;
    return withHist({ id: validId(x.id) ? x.id : newId(), trade: str(x.trade, 60), wage: priceOrNull(x.wage), date: isDate(x.date) ? x.date : '', qtr: str(x.qtr, 30), alias: str(x.alias, 160) }, x);
  }
  function sanitizeEqp(x) {
    if (!x || typeof x !== 'object' || !str(x.name, 80)) return null;
    return withHist({ id: validId(x.id) ? x.id : newId(), name: str(x.name, 80), rental: priceOrNull(x.rental), date: isDate(x.date) ? x.date : '', qtr: str(x.qtr, 30), note: str(x.note, 200), alias: str(x.alias, 160) }, x);
  }
  function nonNeg(v) { v = Number(v); return isFinite(v) && v >= 0 ? Math.min(v, 1e9) : 0; }
  /* overhead and profit are two separate percentages of the direct cost (default 10% + 10%). Older data held one combined figure in `profit`:
     it is split in half so the total stays the same. A fraction between 0 and 1, or null when nothing is stated. */
  function frac(v) { if (v == null || v === '') return null; v = Number(v); return isFinite(v) && v >= 0 && v <= 1 ? v : null; }
  function markupOf(x, dflt) {
    var oh = frac(x && x.overhead), pf = frac(x && x.profit);
    if (oh == null && pf != null) { oh = Math.round(pf / 2 * 1e6) / 1e6; pf = Math.round((pf - oh) * 1e6) / 1e6; }   // an old combined figure
    else if (oh == null) { oh = dflt == null ? null : dflt[0]; pf = dflt == null ? null : dflt[1]; }
    else if (pf == null) pf = dflt == null ? 0 : dflt[1];
    return { overhead: oh, profit: pf };
  }
  function splitMarkup(total) { total = Number(total) || 0; var oh = Math.round(total / 2 * 1e6) / 1e6; return { overhead: oh, profit: Math.round((total - oh) * 1e6) / 1e6 }; }
  /* the summary of the newest price-list import: its quarter label, price date, and how the prices moved against the list before it */
  function sanitizeLastImport(x) {
    if (!x || typeof x !== 'object') return null;
    var o = { label: str(x.label, 40), date: isDate(x.date) ? x.date : '', count: Math.max(0, Math.round(Number(x.count)) || 0), added: Math.max(0, Math.round(Number(x.added)) || 0),
      up: Math.max(0, Math.round(Number(x.up)) || 0), down: Math.max(0, Math.round(Number(x.down)) || 0), same: Math.max(0, Math.round(Number(x.same)) || 0),
      avg: isFinite(Number(x.avg)) ? Math.round(Number(x.avg) * 10) / 10 : 0, top: [] };
    (Array.isArray(x.top) ? x.top : []).slice(0, 8).forEach(function (r) { if (r && str(r.name, 80)) o.top.push({ name: str(r.name, 80), old: priceOrNull(r.old) || 0, now: priceOrNull(r.now) || 0, pct: isFinite(Number(r.pct)) ? Math.round(Number(r.pct) * 10) / 10 : 0 }); });
    return o.label || o.date ? o : null;
  }
  /* how a newly read list differs from the library: matched by name, the price against the price. `got` is what priceLibFromSheets returned */
  var NAME_KEY = { materials: 'desc', labour: 'trade', equipment: 'name' };
  function priceChanges(lib, got) {
    var out = { changes: [], fresh: [], added: 0, same: 0, up: 0, down: 0, avg: 0, top: [], count: 0 }, sum = 0;
    ['materials', 'labour', 'equipment'].forEach(function (k) {
      var nk = NAME_KEY[k], pf = PRICE_FIELD[k], idx = {};
      (lib[k] || []).forEach(function (y) { idx[String(y[nk]).toLowerCase().trim()] = y; });
      (got[k] || []).forEach(function (x) {
        if (!(x[pf] > 0)) return;
        out.count++;
        var y = idx[String(x[nk]).toLowerCase().trim()];
        if (!y || !(y[pf] > 0)) { out.added++; out.fresh.push({ kind: k, name: x[nk] }); return; }   // its first price: projects may already be waiting for it
        /* the file gives the price for another unit (sand per m3, before per truck of 15 m3): both are compared per unit of use */
        var nw = x[pf], od = y[pf];
        if (k === 'materials' && x.pUnit && y.pUnit && unitCanon(x.pUnit) !== unitCanon(y.pUnit) && unitCanon(entryUnit(x)) === unitCanon(entryUnit(y))) { nw = x.price / (x.conv || 1); od = y.price / (y.conv || 1); }
        var pc = (nw - od) / od * 100;
        if (Math.abs(pc) < 0.05) { out.same++; return; }
        if (pc > 0) out.up++; else out.down++;
        sum += pc;
        out.changes.push({ kind: k, name: x[nk], old: od, now: nw, pct: pc });
      });
    });
    var n = out.up + out.down; out.avg = n ? sum / n : 0;
    out.top = out.changes.slice().sort(function (a, b) { return Math.abs(b.pct) - Math.abs(a.pct); }).slice(0, 8).map(function (r) { return { name: r.name, old: r.old, now: r.now, pct: r.pct }; });
    return out;
  }
  /* put a newly read price list into the library. The entry with the same name keeps its id (the analyses are tied to it), its other names and its price history.
     Update: a blank price in the file keeps the price you have. Replace: entries that are not in the file go, and a blank price stays blank. */
  function mergePriceLib(lib, got, replace, today) {
    ['materials', 'labour', 'equipment'].forEach(function (k) {
      var nk = NAME_KEY[k], pf = PRICE_FIELD[k], was = lib[k], list = replace ? [] : was;
      function find(l, x) { var n = lcase(x[nk]); for (var i = 0; i < l.length; i++) if (lcase(l[i][nk]) === n) return i; return -1; }
      got[k].forEach(function (x) {
        var at = find(list, x), o = at >= 0 ? list[at] : was[find(was, x)];
        if (o) {
          x.id = o.id;
          ['alias', 'local', 'brand', 'place', 'offers', 'tg'].forEach(function (f) { if (o[f] && !x[f]) x[f] = o[f]; });
          if (o.hist && !x.hist) x.hist = o.hist.slice();
          (x.unsaid || []).forEach(function (f) { if (o[f] !== undefined) x[f] = o[f]; });
          if (!replace) ['code', 'group', 'note'].forEach(function (f) { if (o[f] && !x[f]) x[f] = o[f]; });
          if (!(x[pf] > 0) && o[pf] > 0 && !replace) {
            [pf, 'date', 'qtr', 'pUnit', 'aUnit', 'conv', 'vat', 'transport', 'sub'].forEach(function (f) { if (o[f] !== undefined) x[f] = o[f]; });
          } else {
            if (k === 'materials' && !x.aUnit && x.conv === 1 && (!x.pUnit || unitCanon(x.pUnit) === unitCanon(o.pUnit))) { x.aUnit = o.aUnit; x.conv = o.conv; if (!x.pUnit) x.pUnit = o.pUnit; }   // the file does not say: your conversion stays
            if (!x.date && x[pf] > 0) { x.date = x[pf] === o[pf] ? o.date : today || todayStr(); if (x[pf] === o[pf] && !x.qtr) x.qtr = o.qtr; }
          }
        }
        delete x.unsaid;
        if (at >= 0) list[at] = x; else list.push(x);
      });
      lib[k] = list;
    });
    if (got.markup) { lib.overhead = got.markup.overhead; lib.profit = got.markup.profit; }
  }
  /* the list is due for a new quarter when the newest import is `months` (default 3) or more old; a library with no import is not "due" */
  function quarterDue(lib, today, months) {
    var li = lib && lib.lastImport; if (!li || !li.date) return null;
    var m = monthsSince(li.date, today), lim = months || 3;
    return m != null && m >= lim ? { months: m, label: li.label, date: li.date } : null;
  }
  /* the most lines a library keeps. Whoever adds lines asks libFull() first, so nothing is cut off without a word */
  var LIB_MAX = { materials: 5000, labour: 1000, equipment: 1000 };
  function libFull(lib, more) { return NAME_KINDS.some(function (k) { return lib[k].length + (more[k] || 0) > LIB_MAX[k]; }); }
  var NAME_KINDS = ['materials', 'labour', 'equipment'];
  function sanitizePriceLib(x) {
    x = x && typeof x === 'object' ? x : {};
    var mk = markupOf(x, [0.1, 0.1]);
    return {
      overhead: mk.overhead, profit: mk.profit, vatRate: x.vatRate == null || x.vatRate === '' ? 15 : pct(x.vatRate), zone: str(x.zone, 60), lastImport: sanitizeLastImport(x.lastImport), staleMonths: x.staleMonths == null ? 6 : Math.min(Math.max(Math.round(Number(x.staleMonths)) || 0, 0), 60),
      materials: generalNames(mapList(x.materials, sanitizeMat, LIB_MAX.materials)), labour: clearNames(mapList(x.labour, sanitizeLab, LIB_MAX.labour), 'trade', RENAMED_TRADE),
      equipment: clearNames(mapList(x.equipment, sanitizeEqp, LIB_MAX.equipment), 'name', RENAMED_EQP)
    };
  }
  /* unit price of a material in the analysis unit (list price / conversion); 0 when the price is missing. haul = birr per analysis unit a project adds */
  /* the analysis uses the price WITHOUT VAT: when the list price includes VAT (m.vat = the VAT % inside it) the VAT is taken out first; loading and transport come on top of the net price */
  function matUnitPrice(m) { return m && m.price ? m.price / (1 + (m.vat || 0) / 100) * (1 + (m.transport || 0) / 100) / (m.conv || 1) + (m.haul || 0) : 0; }
  /* a price per quintal or ton used by a line in kg (or the other way round) is converted; other units are never guessed */
  var MASS_KG = { kg: 1, qtl: 100, ton: 1000 }, VOL_L = { l: 1, gal: 3.785 };
  /* the unit the entry's unit price is in; '' when a conversion is typed without naming the unit it leads to */
  function entryUnit(e) { return e.aUnit || (!(e.conv > 0) || e.conv === 1 ? e.pUnit : '') || ''; }
  function unitFactor(lineUnit, e) {
    var a = MASS_KG[unitCanon(lineUnit)], b = MASS_KG[unitCanon(entryUnit(e))];
    if (a && b) return a / b;
    a = VOL_L[unitCanon(lineUnit)]; b = VOL_L[unitCanon(entryUnit(e))];
    return a && b ? a / b : 1;
  }
  /* the price of a list entry in the unit of an analysis line */
  function linePrice(e, lineUnit) { var k = e ? unitFactor(lineUnit, e) : 1; return k === 1 ? matUnitPrice(e) : matUnitPrice(e) * k; }
  /* material lines whose price is for another unit than the line, and cannot be converted: [{ line, entry }] */
  function unitClashes(an, lib) {
    var out = [];
    an.mats.forEach(function (m) {
      var e = m.ref && !m.pin ? lib.materials.filter(function (y) { return y.id === m.ref; })[0] : null;
      if (e && matUnitPrice(e) > 0 && Math.abs(m.price - matUnitPrice(e)) < 1e-9 && unitFit(m.unit, e, 'materials') === false) out.push({ line: m, entry: e });
    });
    return out;
  }
  /* overhead and profit read from one row: the label can state them ("overhead 5% + profit 15%", "(25%)"), a cell can hold the total (0.2 or 20).
     An amount of money in the row is never taken for a percentage. */
  function markupFromRow(r) {
    var lb = String(r[0]), i, n, oh = /overhead\D{0,12}?(\d+(?:\.\d+)?)\s*%/i.exec(lb), pf = /profit\D{0,12}?(\d+(?:\.\d+)?)\s*%/i.exec(lb);
    var both = oh && pf && oh.index !== pf.index && !/profit/i.test(oh[0]) && !/overhead/i.test(pf[0]);   // either may be written first
    var one = /(\d+(?:\.\d+)?)\s*%/.exec(lb), cell = null, tot = null;
    for (i = 1; i < r.length && cell == null; i++) { n = cellNum(r[i]); if (n != null && n >= 0 && n <= 1) cell = n; }
    if (cell == null && !one) for (i = 1; i < r.length && cell == null; i++) { n = cellNum(r[i]); if (n != null && n > 1 && n <= 100) cell = n / 100; }
    if (both) {
      var a = oh[1] / 100, b = pf[1] / 100; tot = a + b;
      if (cell == null || Math.abs(cell - tot) < 1e-6) return tot <= 2 ? { total: Math.round(tot * 1e6) / 1e6, markup: { overhead: a, profit: b } } : null;
      if (tot > 0) { a = Math.round(cell * a / tot * 1e6) / 1e6; return { total: cell, markup: { overhead: a, profit: Math.round((cell - a) * 1e6) / 1e6 } }; }   // the total was changed in the sheet: the same shares
    }
    tot = one && !both && +one[1] <= 100 ? one[1] / 100 : cell;
    return tot == null ? null : { total: tot, markup: splitMarkup(tot) };
  }
  function cellNum(v) { if (typeof v === 'number') return v; var n = Number(String(v == null ? '' : v).replace(/,/g, '')); return String(v).trim() === '' || !isFinite(n) ? null : n; }
  function lcase(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  /* what the file does not say (no such column, or an empty cell) is noted, so that an update leaves your own transport % and VAT alone */
  function keepUnsaid(m, transport, vat) { var u = []; if (transport == null) u.push('transport'); if (vat == null) u.push('vat'); if (u.length) m.unsaid = u; }
  /* rows below an empty row that are not part of the table: markup, totals, the quarter of the list */
  var NOT_LINE = /profit|^overhead$|^quarter$|^price date$|^source$|^(grand |sub-?)?total\b|^vat\b|^notes?\b/i;
  /* the rows of a two-column table (name, price) under its heading. Empty rows do not end it; below one, a row counts only when it has a price */
  function tableRows(rows, head, isHead, fn) {
    for (var i = head + 1, gap = false; i < rows.length; i++) {
      var r = rows[i] || [], n = String(r[0] == null ? '' : r[0]).trim();
      if (!n) { gap = true; continue; }
      if (gap && (NOT_LINE.test(n) || isHead(r.map(lcase)))) return;
      if (gap && !(cellNum(r[1]) > 0)) continue;
      fn(r);
    }
  }
  /* other usual headings ("Material / Unit / Unit price (Birr)") are turned into the ones the reader knows. A BoQ or a rate analysis (they have quantities, utilization, markup) is not a price list, and a price "with VAT" is left alone: nobody says how much */
  function knownHeads(sheets) {
    var out = [];
    function norm(c) { return lcase(c).replace(/\([^)]*\)/g, ' ').replace(/\b(birr|etb)\b/g, ' ').replace(/[.:*]/g, ' ').replace(/\s+/g, ' ').trim(); }
    function at(h, list) { for (var i = 0; i < list.length; i++) for (var j = 0; j < h.length; j++) if (list[i].test(h[j])) return j; return -1; }
    sheets.forEach(function (sh) {
      var rows = sh.rows || [];
      for (var i = 0; i < Math.min(rows.length, 40); i++) {
        var raw = (rows[i] || []).map(lcase), h = raw.map(norm);
        if (h.some(function (c) { return /^(qty|quantity|amount|total|total (price|cost|amount)|uf|utili[sz]ation( factor)?|output|consumption)$/.test(c); })) continue;
        var n = at(h, [/^(item |material )?description( of (item|material)s?)?$/, /^materials?( name| type)?$/, /^(item|name|particulars?)$/]), p = at(h, [/^(list|unit|market|current) price$/, /^price( per unit)?$/, /^(unit|market) (cost|rate)$/]);
        if (n >= 0 && p >= 0 && !/vat/.test(raw[p])) {
          var u = at(h, [/^price unit$/, /^unit( of measure(ment)?)?$/, /^uom$/]), top = raw.slice(); top[n] = 'description'; top[p] = 'list price'; if (u >= 0) top[u] = 'price unit';
          out.push({ name: sh.name, rows: [top].concat(rows.slice(i + 1)) }); return;
        }
        var w = h.findIndex(function (c, k) { return /day|daily|wage|rental/.test(raw[k]) && !/hour|month|vat/.test(raw[k]); }), tr = at(h, [/^(trade|labou?r|labou?r type|type of labou?r|job title|profession)$/]), eq = at(h, [/^(equipment|machine|machinery)( name| type)?$/]);
        if (w >= 0 && (tr >= 0 || eq >= 0)) {
          var c = tr >= 0 ? tr : eq;
          out.push({ name: sh.name, rows: [tr >= 0 ? ['trade', 'daily wage'] : ['equipment', 'daily rental']].concat(rows.slice(i + 1).map(function (r) { return [(r || [])[c], (r || [])[w]]; })) }); return;
        }
      }
    });
    return out;
  }
  /* read a price library from workbook sheets laid out like the Materials and Rates sheets of the rate-analysis workbook */
  function priceLibFromSheets(sheets, again) {
    var out = { materials: [], labour: [], equipment: [], profit: null, markup: null, info: null };
    function findHead(rows, test) { for (var i = 0; i < rows.length; i++) { var r = (rows[i] || []).map(lcase); if (test(r)) return i; } return -1; }
    sheets.forEach(function (sh) {
      var rows = sh.rows || [];
      var hm = findHead(rows, function (r) { return r.indexOf('description') >= 0 && r.indexOf('list price') >= 0; });
      if (hm >= 0) {
        var h = rows[hm].map(lcase), col = function (n) { return h.indexOf(n); }, unitAt = col('price unit') >= 0 ? col('price unit') : col('unit');
        for (var i = hm + 1, gap = false; i < rows.length; i++) {
          var r = rows[i] || [], d = String(r[col('description')] || '').trim();
          if (!d) { if (i > hm + 1 && !r.some(function (c) { return String(c == null ? '' : c).trim(); })) gap = true; continue; }   // an empty row does not end the list
          if (lcase(d) === 'description' || r.filter(function (c) { return String(c == null ? '' : c).trim(); }).length < 2) continue;   // the headings again, or a title above a group
          if (gap && (NOT_LINE.test(d) || !(cellNum(r[col('list price')]) > 0) && !String(r[unitAt] || '').trim())) continue;
          var m = sanitizeMat({ code: r[col('code')], desc: d, pUnit: r[unitAt], price: cellNum(r[col('list price')]), aUnit: r[col('analysis unit')],
            conv: cellNum(r[col('conversion')]) || 1, transport: col('transport %') >= 0 ? cellNum(r[col('transport %')]) : 0, vat: col('vat incl. %') >= 0 ? cellNum(r[col('vat incl. %')]) : 0, group: col('group') >= 0 ? r[col('group')] : '', note: r[col('note')], local: col('local name / brand') >= 0 ? r[col('local name / brand')] : (col('local name') >= 0 ? r[col('local name')] : ''), brand: col('brand') >= 0 ? r[col('brand')] : '', place: col('price place') >= 0 ? r[col('price place')] : '', tg: col('transport group') >= 0 ? lcase(r[col('transport group')]) : '', sub: /substitute|placeholder/i.test(String(r[col('status')] || '')) });
          if (m) { keepUnsaid(m, col('transport %') >= 0 ? cellNum(r[col('transport %')]) : null, col('vat incl. %') >= 0 ? cellNum(r[col('vat incl. %')]) : null); out.materials.push(m); }
        }
      }
      function isTrade(r) { return r[0] === 'trade' && /daily/.test(r[1] || ''); }
      function isEqp(r) { return r[0] === 'equipment' && /daily|rental/.test(r[1] || ''); }
      function isHead(r) { return isTrade(r) || isEqp(r); }
      var hl = findHead(rows, isTrade);
      if (hl >= 0) tableRows(rows, hl, isHead, function (ra) {
        var lb = sanitizeLab({ trade: ra[0], wage: cellNum(ra[1]) }); if (lb) out.labour.push(lb);
      });
      var he = findHead(rows, isEqp);
      if (he >= 0) tableRows(rows, he, isHead, function (rb) {
        var eq = sanitizeEqp({ name: rb[0], rental: cellNum(rb[1]), note: /placeholder/i.test(String(rb[2] || '')) ? String(rb[3] || 'Placeholder: replace with your rental rate') : '' }); if (eq) out.equipment.push(eq);
      });
      /* the Finance Store price sheets: "Material Cost" (supply price + loading and transport) and "Labor rate" (daily wages and equipment rent) */
      var hf = findHead(rows, function (r) { return r.some(function (c) { return /^material cost at supply/.test(c); }) && r.indexOf('material') >= 0; });
      if (hf >= 0) {
        var hh = rows[hf].map(lcase), cS = hh.indexOf('material'), cU = hh.indexOf('unit') >= 0 ? hh.indexOf('unit') : hh.indexOf('unit '),
          cP = -1, cT = -1, cG = -1, cN = hh.indexOf('it no');
        hh.forEach(function (c, k) { if (/^material cost at supply/.test(c)) cP = k; else if (/^loading/.test(c)) cT = k; else if (/^total cost/.test(c)) cG = k; });
        for (var q = hf + 1; q < rows.length; q++) {
          var rq = rows[q] || [], nm = String(rq[cS] == null ? '' : rq[cS]).replace(/\s+/g, ' ').trim();
          if (!nm) continue;
          var sup = cellNum(rq[cP]), ld = cT >= 0 ? cellNum(rq[cT]) : null, tot = cG >= 0 ? cellNum(rq[cG]) : null, tr = 0;
          if (!(sup > 0) && tot > 0) sup = tot;
          else if (sup > 0 && ld > 0) tr = ld / sup * 100;
          var mm = sanitizeMat({ code: cN >= 0 ? rq[cN] : '', desc: nm, pUnit: rq[cU], price: sup, transport: tr, aUnit: '', conv: 1 }); if (mm) { keepUnsaid(mm, sup === tot ? 0 : ld, null); out.materials.push(mm); }
        }
      }
      var hw = findHead(rows, function (r) { return r.some(function (c) { return /^jobs? title/.test(c); }); });
      if (hw >= 0) {
        var hw0 = rows[hw].map(lcase), cJ = hw0.findIndex(function (c) { return /^jobs? title/.test(c); }), cW = hw0.findIndex(function (c) { return /^salary/.test(c); });
        if (cW < 0) cW = cJ + 1;
        for (var w = hw + 1; w < rows.length; w++) {
          var rw = rows[w] || [], tt = String(rw[cJ] == null ? '' : rw[cJ]).replace(/\s+/g, ' ').trim(), wg = cellNum(rw[cW]);
          if (!tt || !(wg > 0)) continue;
          if (/rent\s*$/i.test(tt)) { var en = sanitizeEqp({ name: tt.replace(/[.\u2026\u2024\s]*rent\s*$/i, '').replace(/[.\u2026\s]+$/, ''), rental: wg }); if (en) out.equipment.push(en); }
          else { var lw = sanitizeLab({ trade: tt, wage: wg }); if (lw) out.labour.push(lw); }
        }
      }
      var ho = findHead(rows, function (r) { return r[0] === 'quarter' || r[0] === 'price date'; });
      if (ho >= 0) {
        var inf = out.info || (out.info = { label: '', date: '', source: '' });
        for (var z = 0; z < rows.length; z++) {
          var kz = lcase((rows[z] || [])[0]), vz = String((rows[z] || [])[1] == null ? '' : rows[z][1]).trim();
          if (kz === 'quarter') inf.label = vz.slice(0, 40); else if (kz === 'price date' && isDate(vz.slice(0, 10))) inf.date = vz.slice(0, 10); else if (kz === 'source') inf.source = vz.slice(0, 120);
        }
      }
      rows.forEach(function (r) {
        if (out.profit == null && /profit/i.test(String(r[0] || ''))) {
          var mk = markupFromRow(r); if (mk) { out.profit = mk.total; out.markup = mk.markup; }
        }
      });
    });
    if (!again && out.profit == null && !out.materials.length && !out.labour.length && !out.equipment.length) { var kh = knownHeads(sheets); if (kh.length) return priceLibFromSheets(kh, true); }
    if (out.info && (out.info.date || out.info.label)) ['materials', 'labour', 'equipment'].forEach(function (k) { out[k].forEach(function (x) { if (out.info.date) x.date = out.info.date; if (out.info.label) x.qtr = out.info.label; }); });
    return out;
  }

  /* ---------- rate analysis: one block per BoQ item (output per day, material, labour, equipment) ---------- */
  /* a pinned line keeps its price when the prices are refreshed */
  function withPin(o, m) { if (m.pin === true) o.pin = true; return o; }
  /* the totals an analysis has had, newest last: { d: date, total, why } (at most 24) */
  function sanitizeAnHist(h) {
    var out = [];
    (Array.isArray(h) ? h : []).slice(-24).forEach(function (p) { if (p && typeof p === 'object') { var t = Number(p.total); if (isFinite(t) && t >= 0) out.push({ d: isDate(p.d) ? p.d : '', total: Math.round(t * 100) / 100, why: str(p.why, 20) }); } });
    return out;
  }
  function sanitizeAnalysis(x) {
    if (!x || typeof x !== 'object' || !validId(x.itemId)) return null;
    function lines(list, fn) { return (Array.isArray(list) ? list : []).slice(0, 60).map(fn).filter(Boolean); }
    var ap = Number(x.applied), mk = markupOf(x, [0.1, 0.1]);
    var out = {
      id: validId(x.id) ? x.id : newId(), itemId: x.itemId, output: nonNeg(x.output), overhead: mk.overhead, profit: mk.profit,
      mats: lines(x.mats, function (m) { return m && typeof m === 'object' && str(m.desc, 120) ? withPin({ id: validId(m.id) ? m.id : newId(), desc: str(m.desc, 120), unit: str(m.unit, 12), qty: nonNeg(m.qty), price: nonNeg(m.price), ref: validId(m.ref) ? m.ref : 0, note: str(m.note, 120) }, m) : null; }),
      labs: lines(x.labs, function (m) { return m && typeof m === 'object' && str(m.trade, 60) ? withPin({ id: validId(m.id) ? m.id : newId(), trade: str(m.trade, 60), no: nonNeg(m.no), uf: nonNeg(m.uf), wage: nonNeg(m.wage), ref: validId(m.ref) ? m.ref : 0 }, m) : null; }),
      eqps: lines(x.eqps, function (m) { return m && typeof m === 'object' && str(m.name, 80) ? withPin({ id: validId(m.id) ? m.id : newId(), name: str(m.name, 80), no: nonNeg(m.no), uf: nonNeg(m.uf), rental: nonNeg(m.rental), ref: validId(m.ref) ? m.ref : 0 }, m) : null; }),
      note: str(x.note, 300), applied: isFinite(ap) && x.applied != null && x.applied !== '' ? ap : null
    };
    var area = Number(x.area); if (area >= 0.01 && area <= 400) out.area = area;
    var ah = sanitizeAnHist(x.hist); if (ah.length) out.hist = ah;
    var apu = str(x.apu, 300); if (apu) { out.apu = apu; var ar = Math.floor(Number(x.apuRev)); out.apuRev = ar > 0 ? Math.min(ar, 9999) : 1; }
    return out;
  }
  /* unit cost of one analysis: material + (labour daily cost + equipment daily cost) / output, plus profit and overhead */
  function analysisCalc(an) {
    var a = 0, ld = 0, ed = 0, miss = 0;
    an.mats.forEach(function (m) { a += m.qty * m.price; if (m.qty > 0 && !(m.price > 0)) miss++; });
    an.labs.forEach(function (m) { ld += m.no * m.uf * m.wage; if (m.no > 0 && !(m.wage > 0)) miss++; });
    an.eqps.forEach(function (m) { ed += m.no * m.uf * m.rental; if (m.no > 0 && !(m.rental > 0)) miss++; });
    var b = an.output > 0 ? ld / an.output : 0, c = an.output > 0 ? ed / an.output : 0, direct = a + b + c, oh = direct * (an.overhead || 0), pf = direct * (an.profit || 0), ov = oh + pf;
    return { a: a, b: b, c: c, labDaily: ld, eqpDaily: ed, direct: direct, oh: oh, pf: pf, ov: ov, total: direct + ov, missing: miss, ok: an.output > 0 && miss === 0 && direct > 0 };
  }

  /* whole months from a date to today (a date in the future counts as 0) */
  function monthsSince(date, today) {
    if (!isDate(date) || !isDate(today)) return null;
    var a = date.split('-'), b = today.split('-'), m = (b[0] - a[0]) * 12 + (b[1] - a[1]) - (+b[2] < +a[2] ? 1 : 0);
    return Math.max(m, 0);
  }
  function priceDated(kind, x) { return kind === 'materials' ? x.price > 0 : kind === 'labour' ? x.wage > 0 : x.rental > 0; }
  /* prices with a date older than the limit, and prices that have no date at all (months 0 = the check is off) */
  function stalePrices(lib, today) {
    var out = { stale: [], undated: 0, priced: 0 }, lim = lib.staleMonths;
    ['materials', 'labour', 'equipment'].forEach(function (k) {
      lib[k].forEach(function (x) {
        if (!priceDated(k, x)) return;
        out.priced++;
        if (!x.date) { out.undated++; return; }
        var m = monthsSince(x.date, today);
        if (lim > 0 && m != null && m >= lim) out.stale.push({ kind: k, entry: x, months: m });
      });
    });
    return out;
  }
  /* analysis lines tied to a library price that is older than the limit: how many lines and in how many BoQ items */
  function staleInAnalyses(analyses, lib, today) {
    var lim = lib.staleMonths, lines = 0, items = {};
    if (!(lim > 0)) return { lines: 0, items: 0 };
    function old(x) { var m = x && x.date ? monthsSince(x.date, today) : null; return m != null && m >= lim; }
    (analyses || []).forEach(function (an) {
      function chk(list, ref) { var x = list.filter(function (y) { return y.id === ref; })[0]; if (ref && old(x)) { lines++; items[an.itemId] = 1; } }
      an.mats.forEach(function (m) { chk(lib.materials, m.ref); }); an.labs.forEach(function (m) { chk(lib.labour, m.ref); }); an.eqps.forEach(function (m) { chk(lib.equipment, m.ref); });
    });
    return { lines: lines, items: Object.keys(items).length };
  }
  /* who may change prices: owner, editor and engineer. On a device with no project of its own, only those roles in any shared project */
  var PRICE_ROLES = ['owner', 'edit', 'engineer'];
  function canEditPrices(thisRole, allRoles) {
    if (thisRole) return PRICE_ROLES.indexOf(thisRole) >= 0;
    if (!allRoles || !allRoles.length) return true;
    return allRoles.some(function (r) { return PRICE_ROLES.indexOf(r) >= 0; });
  }
  /* a price in the library changed: bring the lines tied to it (by id) in these analyses up to date. Returns { lines, items } changed */
  function propagatePrice(analyses, kind, entry, why) {
    var lines = 0, skipped = 0, items = {};
    (analyses || []).forEach(function (an) {
      var hit = false, before = analysisCalc(an).total;
      function go(list, price, set) { list.forEach(function (m) { var cur = typeof price === 'function' ? price(m) : price; if (m.ref === entry.id && cur != null && cur > 0 && set.get(m) !== cur) { if (m.pin) { skipped++; return; } set.put(m, cur); lines++; hit = true; } }); }
      if (kind === 'materials') go(an.mats, function (m) { return linePrice(entry, m.unit); }, { get: function (m) { return m.price; }, put: function (m, v) { m.price = v; } });
      if (kind === 'labour') go(an.labs, entry.wage, { get: function (m) { return m.wage; }, put: function (m, v) { m.wage = v; } });
      if (kind === 'equipment') go(an.eqps, entry.rental, { get: function (m) { return m.rental; }, put: function (m, v) { m.rental = v; } });
      if (hit) { items[an.itemId] = 1; noteTotal(an, before, why || 'price'); }
    });
    return { lines: lines, items: Object.keys(items).length, skipped: skipped };
  }
  /* write the total an analysis had before a price push, and the new total, into its history (the first time, the old total starts the list) */
  function noteTotal(an, before, why) {
    var after = analysisCalc(an).total;
    if (Math.abs(after - before) < 0.005) return;
    var h = an.hist || (an.hist = []);
    if (!h.length) h.push({ d: '', total: Math.round(before * 100) / 100, why: 'before' });
    h.push({ d: todayStr(), total: Math.round(after * 100) / 100, why: str(why, 20) });
    if (h.length > 24) h.splice(0, h.length - 24);
  }

  /* ---------- price history: the old value and date go into `hist` whenever a price really changes ---------- */
  var PRICE_FIELD = { materials: 'price', labour: 'wage', equipment: 'rental' };
  function priceSnap(lib) {
    var o = {};
    Object.keys(PRICE_FIELD).forEach(function (k) { (lib[k] || []).forEach(function (x) { o[x.id] = { v: x[PRICE_FIELD[k]] || 0, d: x.date || '', p: (x.brand || '') + '|' + (x.place || '') }; }); });
    return o;
  }
  /* compare the library with the snapshot taken before the edit: a changed price keeps its old value and date at the head of its hist. Returns how many entries got a history point */
  function recordPriceHistory(snap, lib) {
    var n = 0;
    Object.keys(PRICE_FIELD).forEach(function (k) {
      (lib[k] || []).forEach(function (x) {
        var was = snap && snap[x.id], v = x[PRICE_FIELD[k]] || 0;
        if (!was || !(was.v > 0) || was.v === v) return;
        if (was.p != null && was.p !== (x.brand || '') + '|' + (x.place || '')) return;   // another brand or place was ticked: not a price change
        var h = x.hist || (x.hist = []);
        if (h.length && h[0][1] === was.v && h[0][0] === was.d) return;   // already noted
        h.unshift([was.d, was.v]);
        if (h.length > 12) h.length = 12;
        n++;
      });
    });
    return n;
  }
  /* what a push would do, without doing it: runs `run` on copies of the analyses and lists the items whose total would change */
  function pushPreview(groups, run) {
    var out = { lines: 0, items: 0, skipped: 0, rows: [] };
    (groups || []).forEach(function (g) {
      var copy = JSON.parse(JSON.stringify(g.analyses || [])), was = {};
      copy.forEach(function (an) { was[an.id] = analysisCalc(an).total; });
      var r = run(copy, g) || {};
      out.lines += r.lines || 0; out.skipped += r.skipped || 0;
      copy.forEach(function (an) {
        var b = was[an.id], a2 = analysisCalc(an).total;
        if (Math.abs(a2 - b) < 0.005) return;
        var it = (g.boq || []).filter(function (z) { return z.id === an.itemId; })[0];
        out.rows.push({ no: it ? it.no : '', desc: it ? it.desc : '', before: b, after: a2 });
      });
    });
    out.items = out.rows.length;
    return out;
  }
  /* a read-only count of what the rate analysis holds on this device */
  function auditRates(projects, lib, today, findFor) {
    var o = { projects: 0, analyses: 0, complete: 0, incomplete: 0, lines: 0, tied: 0, loose: 0, pinned: 0, withHist: 0, noAnalysis: 0, contractNoMatch: 0, stalePrices: 0, undated: 0, items: 0 };
    function ids(list, k) { var m = {}; (list || []).forEach(function (x) { m[x.id] = 1; }); return m; }
    var mi = ids(lib.materials), li = ids(lib.labour), ei = ids(lib.equipment);
    (projects || []).forEach(function (p) {
      if (!p.design && !(p.analyses && p.analyses.length)) return;
      o.projects++;
      var d = p.design || { boq: p.boq, analyses: p.analyses }, an = d.analyses || [];
      (d.boq || []).forEach(function (it) { if (isItemRow(it)) { o.items++; if (!an.some(function (z) { return z.itemId === it.id; })) o.noAnalysis++; } });
      an.forEach(function (a) {
        o.analyses++;
        if (analysisCalc(a).ok) o.complete++; else o.incomplete++;
        if (a.hist && a.hist.length) o.withHist++;
        a.mats.forEach(function (m) { o.lines++; if (m.ref && mi[m.ref]) o.tied++; else o.loose++; if (m.pin) o.pinned++; });
        a.labs.forEach(function (m) { o.lines++; if (m.ref && li[m.ref]) o.tied++; else o.loose++; if (m.pin) o.pinned++; });
        a.eqps.forEach(function (m) { o.lines++; if (m.ref && ei[m.ref]) o.tied++; else o.loose++; if (m.pin) o.pinned++; });
      });
      if (p.design && findFor && p.boq) (p.boq || []).forEach(function (it) { if (isItemRow(it) && !findFor(p, it)) o.contractNoMatch++; });
    });
    var sp = stalePrices(lib, today); o.stalePrices = sp.stale.length; o.undated = sp.undated;
    return o;
  }

  /* every BoQ item with its analysed rate beside the rate now in the BoQ; only complete analyses are used */
  function ratesOverview(boq, analyses) {
    var rows = [], o = { rows: rows, items: 0, withAn: 0, complete: 0, incomplete: 0, before: 0, after: 0 };
    (boq || []).forEach(function (it) {
      if (!isItemRow(it)) return;
      o.items++;
      var an = (analyses || []).filter(function (z) { return z.itemId === it.id; })[0], oldR = it.rate || 0, q = it.qty || 0;
      o.before += q * oldR;
      if (!an) { o.after += q * oldR; return; }
      var c = analysisCalc(an), nr = Math.round(c.total * 100) / 100;
      o.withAn++;
      var row = { item: it, an: an, calc: c, oldRate: oldR, newRate: nr, ok: c.ok, changed: Math.abs(nr - oldR) >= 0.005 };
      rows.push(row);
      if (c.ok) { o.complete++; o.after += q * nr; } else { o.incomplete++; o.after += q * oldR; }
    });
    return o;
  }
  /* prices that are empty in the analyses and not in the price library, with how many BoQ items each stops from being worked out */
  function missingPrices(boq, analyses, lib) {
    var map = {}, ids = {};
    (boq || []).forEach(function (i) { ids[i.id] = 1; });
    function add(kind, name, ref, list, key, itemId, unit) {
      var entry = (ref && list.filter(function (x) { return x.id === ref; })[0]) || libFind(list, key, name);
      if (entry && (kind === 'materials' ? matUnitPrice(entry) > 0 : kind === 'labour' ? entry.wage > 0 : entry.rental > 0)) return;
      var k = kind + ':' + (entry ? entry.id : String(name).toLowerCase().trim());
      var o = map[k] || (map[k] = { unit: unit, kind: kind, name: entry ? (kind === 'materials' ? entry.desc : kind === 'labour' ? entry.trade : entry.name) : name, entry: entry, items: {} });
      o.items[itemId] = 1;
    }
    (analyses || []).forEach(function (an) {
      if (!ids[an.itemId]) return;
      an.mats.forEach(function (m) { if (m.qty > 0 && !(m.price > 0)) add('materials', m.desc, m.ref, lib.materials, 'desc', an.itemId, m.unit); });
      an.labs.forEach(function (m) { if (m.no > 0 && !(m.wage > 0)) add('labour', m.trade, m.ref, lib.labour, 'trade', an.itemId); });
      an.eqps.forEach(function (m) { if (m.no > 0 && !(m.rental > 0)) add('equipment', m.name, m.ref, lib.equipment, 'name', an.itemId); });
    });
    return Object.keys(map).map(function (k) { var o = map[k]; o.count = Object.keys(o.items).length; return o; }).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name); });
  }
  /* library entries that could stand for a name the price list does not know: best first, priced ones only. unitOk is false when the entry is priced in another unit than `unit` */
  function suggestLib(kind, name, lib, n, unit) {
    var list = lib[kind] || [], key = kind === 'materials' ? 'desc' : kind === 'labour' ? 'trade' : 'name';
    return list.map(function (e) {
      var best = libSimilarity(name, e[key], null, 1, true);
      aliasList(e).forEach(function (a) { best = Math.max(best, libSimilarity(name, a, null, 1, true)); });
      var ok = unit ? unitFit(unit, e, kind) : null;
      return { entry: e, score: libPriced(e) ? best * (ok === false ? 0.85 : 1) : 0, unitOk: ok };
    }).filter(function (x) {
      var qw = String(name).split(/[^A-Za-z0-9]+/).filter(Boolean).length, cw = String(x.entry[key]).split(/[^A-Za-z0-9]+/).filter(Boolean).length;
      return x.score >= 0.55 && (qw > 2 || cw <= qw + 1);   // a short name is not offered a long, different entry ("Water" -> "Single water proof ...")
    }).sort(function (a, b) { return b.score - a.score; }).slice(0, n || 3);
  }
  /* tie every line called `name` in the analyses to a library entry and take its price; the name is kept on the entry (alias), so the next analysis or project finds it without asking. Returns how many lines were tied */
  function linkLines(analyses, kind, name, entry, lib) {
    var f = kind === 'materials' ? 'mats' : kind === 'labour' ? 'labs' : 'eqps', k = kind === 'materials' ? 'desc' : kind === 'labour' ? 'trade' : 'name', nm = String(name).toLowerCase().trim(), n = 0;
    (analyses || []).forEach(function (an) {
      (an[f] || []).forEach(function (m) { if (String(m[k]).toLowerCase().trim() === nm && m.ref !== entry.id) { m.ref = entry.id; n++; } });
    });
    if (n) propagatePrice(analyses, kind, entry, 'price');   // only the lines tied to this entry take its price
    rememberName(entry, kind, name);
    return n;
  }
  function rememberName(entry, kind, name) {
    var key = kind === 'materials' ? 'desc' : kind === 'labour' ? 'trade' : 'name', nm = String(name).trim();
    if (!nm || nm.toLowerCase() === String(entry[key]).toLowerCase().trim() || aliasList(entry).some(function (a) { return a.toLowerCase() === nm.toLowerCase(); })) return;
    var next = aliasList(entry).concat(nm).join('; ');
    while (next.length > 160 && aliasList({ alias: next }).length > 1) next = aliasList({ alias: next }).slice(1).join('; ');   // keep the newest names
    entry.alias = next.slice(0, 160);
  }
  /* the suggestions that are safe to take together: close in name (score at least `min`) and priced in the same unit */
  function bulkLinks(missing, lib, min) {
    var out = [];
    (missing || []).forEach(function (m) {
      if (m.entry) return;
      var s = suggestLib(m.kind, m.name, lib, 1, m.unit)[0];
      if (s && s.score >= (min || 0.8) && s.unitOk !== false) out.push({ kind: m.kind, name: m.name, entry: s.entry, score: s.score, count: m.count });
    });
    return out;
  }
  /* bring every analysis line up to the price list: lines tied to a list entry follow it, loose lines are tied to the entry with the same name. Returns how many prices changed */
  function refreshAnalyses(analyses, lib) {
    var n = 0;
    (analyses || []).forEach(function (an) {
      var before = analysisCalc(an).total, n0 = n;
      an.mats.forEach(function (m) { var x = (m.ref && lib.materials.filter(function (y) { return y.id === m.ref; })[0]) || libFind(lib.materials, 'desc', m.desc); if (x && matUnitPrice(x) > 0) { m.ref = x.id; var pr = linePrice(x, m.unit); if (pr !== m.price && !m.pin) { m.price = pr; n++; } } });
      an.labs.forEach(function (m) { var x = (m.ref && lib.labour.filter(function (y) { return y.id === m.ref; })[0]) || libFind(lib.labour, 'trade', m.trade); if (x && x.wage > 0) { m.ref = x.id; if (x.wage !== m.wage && !m.pin) { m.wage = x.wage; n++; } } });
      an.eqps.forEach(function (m) { var x = (m.ref && lib.equipment.filter(function (y) { return y.id === m.ref; })[0]) || libFind(lib.equipment, 'name', m.name); if (x && x.rental > 0) { m.ref = x.id; if (x.rental !== m.rental && !m.pin) { m.rental = x.rental; n++; } } });
      if (n > n0) noteTotal(an, before, 'refresh');
    });
    return n;
  }

  /* ---------- analysis templates: a library of analyses kept on the device, copied into projects by matching descriptions ---------- */
  var STOP = { the: 1, and: 1, for: 1, with: 1, per: 1, all: 1, any: 1, not: 1, than: 1, from: 1, that: 1, this: 1, are: 1, its: 1, including: 1, include: 1, shall: 1, price: 1, work: 1, only: 1 };
  function normUnit(u) { return String(u || '').toLowerCase().replace(/[²]/g, '2').replace(/[³]/g, '3').replace(/[^a-z0-9]/g, ''); }
  var descTokens = kept(function (s) {
    var seen = {}, out = [];
    String(s || '').toLowerCase().replace(/[²]/g, '2').replace(/[³]/g, '3').split(/[^a-z0-9]+/).forEach(function (w) {
      if (w.length < 3 && !/^\d+$/.test(w)) return;
      if (STOP[w] || /^\d{4,}$/.test(w)) return;
      if (!seen[w]) { seen[w] = 1; out.push(w); }
    });
    return out;
  });
  /* 0..1: how alike two descriptions are (shared words / all words, with a bonus when one holds the other) */
  function descSimilarity(a, b) {
    var ta = descTokens(a), tb = descTokens(b);
    if (!ta.length || !tb.length) return 0;
    var set = {}; tb.forEach(function (w) { set[w] = 1; });
    var common = ta.filter(function (w) { return set[w]; }).length, all = ta.length + tb.length - common, j = common / all;
    var small = Math.min(ta.length, tb.length), contain = common / small;
    return Math.max(j, contain >= 1 && small >= 3 ? 0.85 : 0);
  }
  /* units written in different ways that mean the same (PCS = No = no, sqm = m2, lm = m ...) */
  function unitKey(u) {
    var k = normUnit(u).replace(/^(sqm|squaremeters?|m2)$/, 'm2').replace(/^(cum|cubicmeters?|m3)$/, 'm3').replace(/^(lm|ml|mtr|rm|metre|meter|mt)$/, 'm');
    if (/^(n|no|nr|nos|pcs|pc|pce|piece|pieces|each|ea|unit|units|pt|pts|point|points|set|sets|nr)$/.test(k) || k === 'n' ) return 'no';
    return k;
  }
  var LSTOP = ('supply fix fixed fixing install installed installation apply applied provide provided construct constructed make made using use used thick thickness class ' +
    'including incl necessary accessories accessory according specified specification complete completed finished finish well mixed mix minimum min maximum max size type isolated pad position suitable approved existing ' +
    'each every total number the and for with per all any not than from that this are its shall only work works item items as per ' +
    'dia diam diameter cast casts fully ready required requirement additional extra wall walls').split(' ');
  var LSTOPS = {}; LSTOP.forEach(function (w) { LSTOPS[w] = 1; });
  var LSYN = { demolition: 'demolish', demolishing: 'demolish', demolished: 'demolish', dismantle: 'demolish', dismantling: 'demolish', dismantled: 'demolish', remove: 'remov', removal: 'remov', clearance: 'clear', cartaway: 'haul', topsoil: 'topsoil', hardcore: 'hardcore', masaonry: 'masonry', masonery: 'masonry', masonary: 'masonry', peripherial: 'peripheral', peripheral: 'peripheral', gung: 'gang', gungs: 'gang', trachytic: 'stone', basaltic: 'stone', trachyte: 'stone', basalt: 'stone',
    porcyline: 'porcelain', porcelane: 'porcelain', terazzo: 'terrazzo', galvanised: 'galvanized', plastering: 'plaster', plastered: 'plaster', painting: 'paint', excavating: 'excavation', excavate: 'excavation', backfill: 'fill', filling: 'fill', cart: 'haul', carting: 'haul', haulage: 'haul', deformed: 'def', ecualyptus: 'eucalyptus', bars: 'bar', terazzo: 'terrazzo', terrazo: 'terrazzo', terrazzo: 'terrazzo', porcelain: 'ceramic', porcyline: 'ceramic', porcelane: 'ceramic', tick: 'thick', wooden: 'wood', timber: 'wood', damping: 'dump', dumping: 'dump', jb: 'box' };
  /* the words of a text are asked for again and again while a BoQ is matched: kept, up to 4000 texts */
  function kept(fn) { var m = {}, n = 0; return function (s) { var k = ' ' + (s == null ? '' : s); if (m[k]) return m[k]; if (++n > 4000) { m = {}; n = 1; } return (m[k] = fn(s)); }; }
  var libTokens = kept(function (s) {
    var txt = W.sizes(W.one(s))
      .replace(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(cm|mm)\b/g, '$1$3 $2$3')           // 10-12 cm = 10cm 12cm
      .replace(/(\d+(?:\.\d+)?)\s*(cm|mm|mtr|ml|m)\b/g, function (m, v, u) { return 'n' + Math.round(parseFloat(v) * (u === 'cm' ? 10 : u === 'mtr' || u === 'm' ? 1000 : 1) * 100) / 100 + 'mm'; })   // every size in mm (75ml = a typo for 75mm)
      .replace(/\b(one|two|three|four|1|2|3|4)\s+coats?\b/g, function (m, n) { return ' n' + ({ one: 1, two: 2, three: 3, four: 4 }[n] || n) + 'coat '; })   // two coats = 2 coats
      .replace(/\bclass\s*[-:"'(]*\s*([a-d])\b(?!\s*-?\s*\d)/g, 'class$1 ')   // class "B" is a word of its own
      .replace(/\bc[\s-]*(\d+)\b/g, 'cc$1')
      .replace(/\b(\d{1,2})[,. ]?000\s*btu\b/g, 'btu$1k')   // 12,000 BTU: the size of an air conditioner
      .replace(/\bback\s+fill/g, 'backfill').replace(/\bhard\s+core/g, 'hardcore').replace(/\btop\s+soil/g, 'topsoil').replace(/\bcart\s*-?\s*away/g, 'cart');
    var seen = {}, out = [];
    txt.split(/[^a-z0-9.]+/).forEach(function (w) {
      w = w.replace(/^\.+|\.+$/g, '');
      if (!w || (w.length < 3 && !/\d/.test(w))) return;
      if (/^\d{4,}$/.test(w) || /^\d+$/.test(w) && w.length < 2) return;
      w = LSYN[w] || w;
      if (!/\d/.test(w) && w.length > 4) w = w.replace(/ings$/, 'ing').replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '');
      if (LSTOPS[w] || LSTOPS[w + 's']) return;
      if (!seen[w]) { seen[w] = 1; out.push(w); }
    });
    return out;
  });
  /* every wording of a built-in analysis: its name and the wordings of the analyses merged into it */
  /* what a list shows: the short title, or the wording when there is none; and the text a search looks in */
  function tplTitle(t) { return t.title || t.name; }
  function tplSearch(t) { return t._find || (t.builtin ? (t._find = txt(t)) : txt(t)); function txt(t) { return [t.code || '', t.title || ''].concat(tplNames(t), t.cat || '').join(' ').toLowerCase(); } }
  function tplNames(t) { return t.alts && t.alts.length ? [t.name].concat(t.alts) : [t.name]; }
  /* the built-in analysis of a stored key: its own key or the key of an analysis that was merged into it, renamed or given another unit */
  function builtinByKey(list, key) {
    var k = String(key || ''), own = (list || []).filter(function (x) { return x.key === k; })[0];
    return own || (list || []).filter(function (x) { return (x.oldKeys || []).indexOf(k) >= 0; })[0] || null;
  }
  /* how rare each key word is among the library names: rare words (8mm, gypsum, skirting) count more than common ones (concrete, fix) */
  function libWeights(list) {
    var df = {}, n = 0;
    (list || []).forEach(function (t) { if (t.second) return; tplNames(t).forEach(function (x) { n++; libTokens(x).forEach(function (w) { df[w] = (df[w] || 0) + 1; }); }); });
    return { n: Math.max(n, 1), df: df };
  }
  /* 0..1 for the built-in library: the key words of the shorter text found in the longer one (rare words count more),
     numbers (thickness, class, diameter) must agree. weights: from libWeights, optional */
  function libSimilarity(a, b, wt, minCommon, cover) {
    var ta = libTokens(a), tb = libTokens(b);
    if (!ta.length || !tb.length) return 0;
    function w(x) { var v = wt ? 1 + Math.log(wt.n / (1 + (wt.df[x] || 0))) : 1; return /\d/.test(x) ? v * 1.6 : v; }
    var sb = {}, sa = {}; tb.forEach(function (x) { sb[x] = 1; }); ta.forEach(function (x) { sa[x] = 1; });
    var wc = 0, wa = 0, wb = 0, common = 0;
    ta.forEach(function (x) { wa += w(x); if (sb[x]) { wc += w(x); common++; } });
    tb.forEach(function (x) { wb += w(x); });
    var score = cover ? 0.6 * (wc / wa) + 0.2 * (wc / wb) + 0.2 * (wc / (wa + wb - wc)) : 0.65 * (wc / Math.min(wa, wb)) + 0.35 * (wc / (wa + wb - wc));
    var na = ta.filter(function (x) { return /\d/.test(x); }), nb = tb.filter(function (x) { return /\d/.test(x); });
    if (na.length && nb.length) {
      var nc = na.filter(function (x) { return sb[x]; }).length;
      if (!nc) score *= 0.5; else if (nc < Math.min(na.length, nb.length)) score *= 0.85;
      /* the largest size differs ("1500 to 3000 mm" against "not exceeding 1.5 m"): another depth, another analysis */
      var mx = function (l) { var m = 0; l.forEach(function (x) { var q = /^n(\d+(?:\.\d+)?)mm$/.exec(x); if (q && +q[1] > m) m = +q[1]; }); return m; }, ma = mx(na), mb = mx(nb);
      if (ma && mb && ma > mb && nc && sa.excavation && sb.excavation) score *= 0.75;
    }
    [['above', 'below'], ['internal', 'external'], ['inner', 'outer'], ['upper', 'lower'], ['interior', 'exterior'], ['ordinary', 'rock'], ['soft', 'hard'], ['pit', 'bulk'], ['trench', 'bulk'], ['pit', 'trench'], ['hot', 'cold']].forEach(function (pr) {
      if ((sa[pr[0]] && !sa[pr[1]] && sb[pr[1]] && !sb[pr[0]]) || (sa[pr[1]] && !sa[pr[0]] && sb[pr[0]] && !sb[pr[1]])) score *= 0.6;
    });
    if (common < (minCommon || 2)) score *= 0.5;
    return score;
  }
  /* a clear winner is only sure when the words of the line itself are in its wording, or half of its short title is in the line:
     a kitchen sink of 1000 x 500 mm is not a tank with panels of that size */
  function titleHalf(head, desc, tpl) {
    function words(s) { return libTokens(s).filter(function (x) { return !/\d/.test(x); }); }
    function part(list, text) { var a = {}; libTokens(text).forEach(function (x) { a[x] = 1; }); return list.length ? list.filter(function (x) { return a[x]; }).length / list.length : 0; }
    return !tpl.title || part(words(tpl.title), head + ' ' + desc) >= 0.5 || tplNames(tpl).some(function (n) { return part(words(desc), n) >= 0.75; });
  }
  /* the line says 8 mm and the analysis says 20 mm: not the same, however alike the words around are */
  function sizeFactor(desc, name) {
    function num(s) { return libTokens(s).filter(function (x) { return /^n[\d.]+mm$/.test(x); }); }
    var a = num(desc), b = num(name); return a.length && b.length && !a.some(function (x) { return b.indexOf(x) >= 0; }) ? 0.6 : 1;
  }
  function titleSimilarity(full, title, wt) {
    var a = {}, nums = libTokens(title).filter(function (x) { return /\d/.test(x); }); libTokens(full).forEach(function (x) { a[x] = 1; });
    if (nums.some(function (x) { return !a[x]; })) return 0;
    return 0.95 * workFactor(full, title) * libSimilarity(full, title, wt, 2, true);
  }
  /* a library name that ends with a lettered part ("... a) to internal wall surface") is a heading and a part: judged apart from a BoQ sub-item and its heading */
  function libParts(name) {
    var m = /\s\(?[a-zA-Z]\)\s+(?=\S)/g, last = -1, r;
    while ((r = m.exec(name))) last = r.index;
    return last > 15 && name.length - last > 6 ? { head: name.slice(0, last), tail: name.slice(last) } : null;
  }
  function sanitizeTemplate(x) {
    if (!x || typeof x !== 'object' || !str(x.name, 300)) return null;
    function lines(list, fn) { return (Array.isArray(list) ? list : []).slice(0, 60).map(fn).filter(Boolean); }
    var out = {
      id: validId(x.id) ? x.id : newId(), name: str(x.name, 300), unit: str(x.unit, 12), output: nonNeg(x.output), note: str(x.note, 300), overhead: markupOf(x, null).overhead, profit: markupOf(x, null).profit,
      mats: lines(x.mats, function (m) { return m && typeof m === 'object' && str(m.desc, 120) ? { desc: str(m.desc, 120), unit: str(m.unit, 12), qty: nonNeg(m.qty), price: nonNeg(m.price), lib: str(m.lib, 120), note: str(m.note, 120) } : null; }),
      labs: lines(x.labs, function (m) { return m && typeof m === 'object' && str(m.trade, 60) ? { trade: str(m.trade, 60), no: nonNeg(m.no), uf: nonNeg(m.uf), wage: nonNeg(m.wage), lib: str(m.lib, 120) } : null; }),
      eqps: lines(x.eqps, function (m) { return m && typeof m === 'object' && str(m.name, 80) ? { name: str(m.name, 80), no: nonNeg(m.no), uf: nonNeg(m.uf), rental: nonNeg(m.rental), lib: str(m.lib, 120) } : null; })
    };
    var tc = str(x.code, 20), tg = str(x.cat, 40), tr = Math.floor(Number(x.rev)), tu = isDate(x.updated) ? x.updated : '';
    if (str(x.title, 60)) out.title = str(x.title, 60);   // a short name for the lists
    if (tc) out.code = tc; if (tg) out.cat = tg; if (tr > 1) out.rev = Math.min(tr, 9999); if (tu) out.updated = tu;
    return out;
  }
  /* its own overhead and profit go with it when they are not the usual ones of the price library */
  function templateFromAnalysis(an, item, lib) {
    var own = !lib || Math.abs((an.overhead || 0) - lib.overhead) > 1e-9 || Math.abs((an.profit || 0) - lib.profit) > 1e-9;
    return sanitizeTemplate({ overhead: own ? an.overhead : null, profit: own ? an.profit : null, name: item.desc, unit: item.unit, output: an.output, note: an.note,
      mats: an.mats.map(function (m) { return { desc: m.desc, unit: m.unit, qty: m.qty, price: m.price, note: m.note }; }),
      labs: an.labs.map(function (m) { return { trade: m.trade, no: m.no, uf: m.uf, wage: m.wage }; }),
      eqps: an.eqps.map(function (m) { return { name: m.name, no: m.no, uf: m.uf, rental: m.rental }; }) });
  }
  function aliasList(x) { return String(x && x.alias || '').split(/\s*;\s*/).filter(Boolean); }
  function libPriced(x) { return x.desc !== undefined ? matUnitPrice(x) > 0 : x.trade !== undefined ? x.wage > 0 : x.rental > 0; }
  /* one spelling for the units people write differently, so "m3", "M³" and "cu.m" compare equal */
  var UNIT_CANON = { m3: 'm3', cum: 'm3', cbm: 'm3', m2: 'm2', sqm: 'm2', kg: 'kg', kgs: 'kg', ton: 'ton', tons: 'ton', tonne: 'ton', qtl: 'qtl', quintal: 'qtl', quintals: 'qtl', qt: 'qtl', tonnes: 'ton', mt: 'ton', lit: 'l', ltr: 'l', l: 'l', litre: 'l', liter: 'l', m: 'm', ml: 'm', lm: 'm', rm: 'm', mtr: 'm', no: 'no', nos: 'no', pc: 'no', pcs: 'no', each: 'no', set: 'no', bag: 'bag', sheet: 'sheet', roll: 'roll' };
  function unitCanon(u) { var k = String(u || '').toLowerCase().replace(/[²]/g, '2').replace(/[³]/g, '3').replace(/[^a-z0-9]/g, ''); k = k.replace(/^cu?m$/, 'cum').replace(/^sqm$/, 'sqm'); return UNIT_CANON[k] || k; }
  /* does a price list entry give its price in the unit an analysis line uses? true / false, or null when either unit is not stated (labour and equipment are per day: not checked) */
  function unitFit(lineUnit, entry, kind) {
    if (kind !== 'materials' || !entry) return null;
    var a = unitCanon(lineUnit), b = unitCanon(entryUnit(entry));
    return a && b ? a === b || !!(MASS_KG[a] && MASS_KG[b]) || !!(VOL_L[a] && VOL_L[b]) : null;   // kg, quintal and ton, litre and gallon are converted
  }
  /* "class A" and "class B" (grade, type) are different things, however alike the rest of the name is */
  function classDiffers(a, b) {
    function marks(s) { var o = {}, r, re = /\b(class|grade|type)\s*[-:"'(]?\s*([a-z]|\d+|i{2,3}|iv)\b/gi; while ((r = re.exec(String(s || '')))) o[r[1].toLowerCase()] = r[2].toLowerCase(); return o; }
    var x = marks(a), y = marks(b);
    return Object.keys(x).some(function (k) { return y[k] !== undefined && y[k] !== x[k]; });
  }
  function libFind(list, key, name) {
    if (key === 'trade' || key === 'name') name = nameNow(key === 'trade' ? 'labour' : 'equipment', String(name || '').trim());
    /* an old line of the built-in list that was joined with another one */
    var jn = key === 'desc' && JOINED_LC[String(name || '').toLowerCase().trim()];
    if (jn && !list.some(function (x) { return x.desc.toLowerCase() === String(name).toLowerCase().trim() || aliasList(x).some(function (a) { return a.toLowerCase() === String(name).toLowerCase().trim(); }); })) {
      var je = list.filter(function (x) { return x.desc.toLowerCase() === jn[0].toLowerCase(); })[0];
      if (je) return Math.abs(jn[1] - 1) < 1e-9 || jn[1] === VOL_L.gal ? je : null;   // another unit that the app cannot convert: no price is better than a wrong one
    }
    function raw(s) { var z = String(s || '').toLowerCase().trim(); return RENAMED_LC[z] || z; }
    function nk(s) { return W.sizes(W.one(raw(s))); }
    var n = nk(name), best = null, bs = 0;
    if (!n) return null;
    var viaAlias = list.filter(function (x) { return aliasList(x).some(function (a) { return nk(a) === n; }); });   // a name the user tied to this entry once
    if (viaAlias.length) return viaAlias.filter(function (x) { return libPriced(x); })[0] || viaAlias[0];
    list.forEach(function (x) {
      var k = nk(x[key]), s = k === n ? 2 : classDiffers(k, n) ? 0 : Math.max(descSimilarity(k, n), descSimilarity(raw(x[key]), raw(name)));
      if (s > bs) { bs = s; best = x; }
    });
    return bs >= 0.8 ? best : null;
  }
  /* area (m²) of one piece from a size in the wording: "90 x 210 cm", "0.9x2.1 m", "900 x 2100 mm"; 0 when there is none */
  function sizeArea(text) {
    var m = /(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m)\b/i.exec(String(text || ''));
    if (!m) return 0;
    var u2 = m[4].toLowerCase(), u1 = (m[2] || m[4]).toLowerCase(), k = function (u) { return u === 'mm' ? 0.001 : u === 'cm' ? 0.01 : 1; };
    var w = parseFloat(m[1].replace(',', '.')) * k(u1), h = parseFloat(m[3].replace(',', '.')) * k(u2);
    return w >= 0.1 && h >= 0.1 && w <= 20 && h <= 20 ? w * h : 0;
  }
  /* a built-in door/window analysis priced per M² can serve a BoQ item counted in pieces when the wording gives the size: returns that piece's area, else 0 */
  function pieceArea(tpl, it, heading) {
    if (!tpl || !tpl.builtin || !it || unitKey(tpl.unit) !== 'm2' || unitKey(it.unit) !== 'no') return 0;
    if (tpl.piece) return sizeArea(it.desc) || sizeArea(heading);
    if (!/\b(door|window)s?\b/i.test(tpl.name || '') || !/- fixing\s*$/i.test(tpl.name || '') || /glass|glaz/i.test(tpl.name || '')) return 0;
    return sizeArea(it.desc) || sizeArea(heading);
  }
  /* how a BoQ rate stands against the item's analysis: none / typed (no analysis), incomplete, empty (no rate yet), match, differs */
  function rateState(an, rate) {
    var r = Number(rate) > 0 ? Number(rate) : 0;
    if (!an) return { state: r ? 'typed' : 'none', total: 0 };
    var c = analysisCalc(an), total = Math.round(c.total * 100) / 100;
    if (!c.ok) return { state: 'incomplete', total: total };
    return { state: !r ? 'empty' : Math.abs(r - total) < 0.005 ? 'match' : 'differs', total: total };
  }
  /* an analysis for a BoQ item from a template; prices come from the price library by name, else the template's own price */
  function analysisFromTemplate(tpl, itemId, lib, area) {
    lib = lib || { materials: [], labour: [], equipment: [], overhead: 0.1, profit: 0.1 };
    /* area: one piece of an M² analysis. Material quantities per M² become per piece, and the daily output in M² becomes pieces */
    var ar = area > 0 ? area : 0, qk = ar ? ar : 1;
    return sanitizeAnalysis({
      area: ar || undefined,
      itemId: itemId, output: ar ? tpl.output / ar : tpl.output, overhead: tpl.overhead != null ? tpl.overhead : lib.overhead, profit: tpl.profit != null ? tpl.profit : lib.profit, note: tpl.note,
      mats: tpl.mats.map(function (m) { var l = libFind(lib.materials, 'desc', m.lib || m.desc) || (m.lib ? libFind(lib.materials, 'desc', m.desc) : null); return { desc: m.desc, unit: m.unit, qty: m.qty * qk, price: l && matUnitPrice(l) > 0 ? linePrice(l, m.unit) : m.price, ref: l ? l.id : 0, note: m.note }; }),
      labs: tpl.labs.map(function (m) { var l = libFind(lib.labour, 'trade', m.lib || m.trade) || (m.lib ? libFind(lib.labour, 'trade', m.trade) : null); return { trade: m.trade, no: m.no, uf: m.uf, wage: l && l.wage > 0 ? l.wage : m.wage, ref: l ? l.id : 0 }; }),
      eqps: tpl.eqps.map(function (m) { var l = libFind(lib.equipment, 'name', m.lib || m.name) || (m.lib ? libFind(lib.equipment, 'name', m.name) : null); return { name: m.name, no: m.no, uf: m.uf, rental: l && l.rental > 0 ? l.rental : m.rental, ref: l ? l.id : 0 }; })
    });
  }
  /* the built-in library (no prices) as templates: user templates are kept apart and always win */
  /* every analysis (design documents and contracts without one) linked to a library APU: key = saved template id or built-in key.
     behind = the saved template has a newer revision than the one the analysis was linked at; locked = its BoQ is approved or the contract has a certificate */
  function apuUsage(projects, tpls) {
    var rev = {}, out = {};
    (tpls || []).forEach(function (x) { rev[String(x.id)] = x.rev || 1; });
    (projects || []).forEach(function (p) {
      var d = p.design ? p.design : (p.analyses && p.analyses.length ? { boq: p.boq, analyses: p.analyses } : null);
      if (!d) return;
      var locked = p.design ? designLocked(p, 'boq') : !ratesOpen(p);
      (d.analyses || []).forEach(function (an) {
        if (!an.apu) return;
        var it = (d.boq || []).filter(function (i) { return i.id === an.itemId; })[0];
        if (!it) return;
        var k = String(an.apu);
        (out[k] = out[k] || []).push({ p: p, an: an, item: it, locked: locked, behind: rev[k] != null && rev[k] > (an.apuRev || 1) });
      });
    });
    return out;
  }
  /* the analysis as it would be after taking the library APU's current lines: id, item, applied, history, link and pinned prices stay */
  function analysisUpdated(an, tpl, lib) {
    /* the size of one piece is worked in only when the library analysis is per M²; one saved per piece has it already */
    var nu = analysisFromTemplate(tpl, an.itemId, lib, unitKey(tpl.unit) === 'm2' ? an.area : 0), before = analysisCalc(an).total;
    function same(a, b) { return String(a || '').toLowerCase().trim() === String(b || '').toLowerCase().trim(); }
    [['mats', 'desc', 'price'], ['labs', 'trade', 'wage'], ['eqps', 'name', 'rental']].forEach(function (k) {
      an[k[0]].forEach(function (old) {
        if (!old.pin) return;
        nu[k[0]].forEach(function (n) { if (same(n[k[1]], old[k[1]])) { n[k[2]] = old[k[2]]; n.pin = true; } });
      });
    });
    if (tpl.overhead == null && tpl.profit == null) { nu.overhead = an.overhead; nu.profit = an.profit; }   // the library analysis states none: the item keeps its own
    if (an.area) nu.area = an.area;
    nu.id = an.id; nu.applied = an.applied; nu.apu = String(tpl.id); nu.apuRev = tpl.rev || 1;
    if (an.hist) nu.hist = JSON.parse(JSON.stringify(an.hist));
    nu = sanitizeAnalysis(nu);
    noteTotal(nu, before, 'apu');
    return { an: nu, before: before, after: analysisCalc(nu).total };
  }
  /* taking down is not building, machine digging is not hand digging, pointing 1:2 is not 1:3: a factor for a BoQ wording against an analysis name */
  function workFactor(a, b) {
    var k = classDiffers(a, b) ? 0.5 : 1, dem = /demoli|dismantl|\bremov(e|ing|al)\b.{0,12}\b(existing|old)\b/i, mac = /\bby (machine|equipment|excavator|dozer|bulldozer)\b|\b(machine|mechanical) (excavation|digging)|\bexcavator\b/i;
    if (dem.test(a) !== dem.test(b)) k *= 0.4;
    if (/excavat|backfill|site clearing/i.test(b) && mac.test(a) !== mac.test(b)) k *= 0.75;
    if (/\bceilings?\b/i.test(a) && !/ceiling/i.test(b) && /\b(wall|partition|cladding)\b/i.test(b)) k *= 0.5;   // a ceiling is not a wall of the same board
    if (/paint|plaster/i.test(b) && /(chip ?wood|fyzit|abujedid) ceiling/i.test(b) && !/chip ?wood|fyzit|hard ?board|abujedid/i.test(a)) k *= 0.7;   // paint on a concrete ceiling
    if (/\b(hcb|brick)\b/.test(W.one(b)) && /\bwall/i.test(b)) { var t1 = /\b(\d+)mm\b/.exec(W.sizes(W.one(a))), t2 = /\b(\d+)mm\b/.exec(W.sizes(W.one(b))); if (t1 && t2 && t1[1] !== t2[1]) k *= 0.7; }   // the first size is the wall itself: "200mm thick, but 150mm parapet"
    if (/^(apply |cement |recessed )*pointing/i.test(b) && !/^(apply |cement |recessed )*pointing|[^r] pointing (to|in|on|of|brick|stone|hcb)|pointing work/i.test(a)) k *= 0.6;   // "left for pointing" is a wall, not pointing
    if (/paint/i.test(b)) {
      if (/chip ?wood|fyzit|hard ?board|abujedid/i.test(a) && !/chip ?wood|fyzit|abujedid/i.test(b)) k *= 0.7;
      if (/\bwalls?\b/i.test(a) && !/ceiling|soffit/i.test(a) && /ceiling/i.test(b) && !/\bwalls?\b/i.test(b)) k *= 0.7;   // walls are not ceilings
    }
    if (/\bdeformed\b/i.test(a) && /\bplain\b/i.test(b) && !/deformed/i.test(b) || /\bplain (bar|reinf)/i.test(a) && /\bdeformed\b/i.test(b) && !/plain/i.test(b)) k *= 0.6;
    if (/partition/i.test(b) && /\bglass\b/i.test(a) && !/glass|glaz/i.test(b)) k *= 0.5;
    if (/wheel ?barrow/i.test(b) && !/wheel ?barrow|inside the site|within the site/i.test(a)) k *= 0.5;   // cart away is with a truck unless the line says otherwise
    if (/\bdoors?\b/i.test(a) && !/door/i.test(b) && /\bwall with\b/i.test(b)) k *= 0.6;
    if (/btu/i.test(b)) { var bt = /\b(\d{1,2})[,. ]?000\s*btu\b/i, p = bt.exec(a), q = bt.exec(b); if (p && q && p[1] !== q[1]) k *= 0.5; }   // another size of air conditioner
    if (/pointing/i.test(a) && /^(apply )?(cement )?pointing/i.test(b)) { var x = /\b1\s*:\s*(\d(?:\.\d)?)/.exec(a), y = /\b1\s*:\s*(\d(?:\.\d)?)/.exec(b); if (x ? y && x[1] !== y[1] : y && y[1] !== '3') k *= 0.8; }
    return k;
  }
  /* a stable key for a built-in analysis, worked out from its name and unit when read (nothing is stored on the template) */
  function builtinKey(name, unit, raw) {
    var h = 5381, z = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim() + '|' + (raw ? normUnit(unit) : normUnit(unit).replace(/^no$/, 'n'));   // "Nº" before 2.135: the keys saved in projects stay good
    for (var i = 0; i < z.length; i++) h = ((h * 33) ^ z.charCodeAt(i)) >>> 0;
    return 'b' + h.toString(36);
  }
  /* what a saved template becomes when it is saved again: the old one's id, code and category stay, the revision goes up only if the content changed */
  function stampTemplate(x, old, today, nextCode) {
    function body(t) { return JSON.stringify([t.output, t.overhead, t.profit, t.note, t.mats, t.labs, t.eqps]); }
    if (old) {
      x.id = old.id; if (old.code && !x.code) x.code = old.code; if (old.cat && !x.cat) x.cat = old.cat; if (old.title && !x.title) x.title = old.title;
      var r = old.rev || 1; x.rev = body(old) === body(x) ? r : r + 1;
      if (x.rev <= 1) delete x.rev;
      if (body(old) !== body(x) || !old.updated) x.updated = today; else if (old.updated) x.updated = old.updated;
    } else { x.updated = today; }
    if (!x.code && nextCode) x.code = nextCode;
    return x;
  }
  /* the next free code "A-001", "A-002" ... among saved templates */
  function nextTemplateCode(list) {
    var used = {}, n = 0; list.forEach(function (x) { if (x.code) used[x.code] = 1; });
    do { n++; } while (used['A-' + (n < 10 ? '00' : n < 100 ? '0' : '') + n]);
    return 'A-' + (n < 10 ? '00' : n < 100 ? '0' : '') + n;
  }
  /* the categories of the built-in library, one kind of work each, in the order of a BoQ; your own category names come after them */
  var CAT_ORDER = ['Earth work by labour', 'Earth work by machine', 'Concrete', 'Formwork', 'Reinforcement', 'Stone masonry', 'Block and brick wall', 'Other walls and partitions', 'Roof structure', 'Roof cover and flashing', 'Gutter and down pipe', 'Wooden doors and cabinets', 'Metal and aluminium doors, windows', 'Steel, rails and bolts', 'Ceiling', 'Plaster and pointing', 'Floor', 'Wall tile and cladding', 'Skirting, sill and stair', 'Glazing', 'Painting', 'Pipes and valves', 'Sanitary fixtures', 'Tanks, pumps, fire fighting', 'Power and light', 'Fire alarm, data, TV, CCTV', 'Air conditioning', 'Ventilation', 'External work', 'Demolition'];
  function catOrder(a, b) { var x = CAT_ORDER.indexOf(a), y = CAT_ORDER.indexOf(b); return x >= 0 && y >= 0 ? x - y : x >= 0 ? -1 : y >= 0 ? 1 : String(a).localeCompare(String(b)); }
  /* built-in analyses for the screen: [{ cat, n, heads: [{ name, rows: [{ t, sizes: [t] }], special: [t] }] }]. Other sizes of the same work stand behind the first one, special works behind the others;
     a basic work is never folded. The list keeps the order of the library */
  function builtinGroups(list) {
    var out = [], c = null, h = null, r = null;
    list.forEach(function (t) {
      if (!c || c.cat !== t.cat) { out.push(c = { cat: t.cat, n: 0, heads: [] }); h = null; }
      if (!h || h.name !== t.head) { c.heads.push(h = { name: t.head, rows: [], special: [] }); r = null; }
      c.n++;
      if (t.size && r) r.sizes.push(t);
      else if (t.level === 3) { h.special.push(t); r = null; }
      else if (t.size && h.special.length) h.special.push(t);
      else h.rows.push(r = { t: t, sizes: [] });
    });
    return out;
  }
  function builtinTemplates(data) {
    var out = [];
    ((data && data.items) || []).forEach(function (e) {
      /* q: how many units of the stored analysis go into one unit of this version (a rail stored per M², asked per M: its height) */
      function make(unit, q, basis) {
        var t = sanitizeTemplate({ name: e.n, title: e.h, unit: unit, output: e.o / q, cat: e.g[0], note: (basis ? 'Per ' + unit + ': ' + basis + '. ' : '') + (e.t || '') + (e.f ? (e.t ? '\n' : '') + 'Review flags: ' + e.f : ''),
          mats: (e.m || []).map(function (m) { return { desc: m[0], unit: m[1], qty: q === 1 ? m[2] : Math.round(m[2] * q * 1e6) / 1e6, lib: m[3], note: m[4] || '' }; }),
          labs: (e.c || []).map(function (m) { return { trade: m[0], no: m[1], uf: m[2] }; }),
          eqps: (e.e || []).map(function (m) { return { name: m[0], no: m[1], uf: m[2] }; }) });
        if (!t) return null;
        t.key = builtinKey(t.name, t.unit);
        t.builtin = true; t.extra = !!e.x; t.check = !!e.r; t.source = e.s || ''; t.level = e.l || 2; t.head = e.g[1]; t.size = !!e.z;
        var seen = {}; seen[t.name] = 1; t.alts = []; t.oldKeys = [];
        (normUnit(t.unit) === 'no' ? [[t.name, 'No']] : []).concat(e.a || []).forEach(function (a) {
          var n = str(a[0], 300); if (!n) return;
          if (!seen[n]) { seen[n] = 1; t.alts.push(n); }
          var k = builtinKey(n, a[1]); if (k !== t.key && t.oldKeys.indexOf(k) < 0) t.oldKeys.push(k);
          if (normUnit(a[1]) === 'no') { k = builtinKey(n, a[1], true); if (t.oldKeys.indexOf(k) < 0) t.oldKeys.push(k); }
        });
        t.parts = {}; tplNames(t).forEach(function (n) { var lp = libParts(n); if (lp) t.parts[n] = lp; });
        /* doors, windows and gates are kept per M² and can serve a BoQ that counts them, once the size of one is known */
        t.piece = /^B5\b/.test(e.k || '') && unitKey(unit) === 'm2' && /\b(door|window|gate)s?\b/i.test(t.name);
        return t;
      }
      var t0 = make(e.u, 1, ''), t1 = e.v ? make(e.v[0], e.v[1], e.v[3]) : null;
      if (t1) {
        t1.extra = true; t1.second = true;
        t1.oldKeys = t1.oldKeys.filter(function (k) { return !t0 || t0.oldKeys.indexOf(k) < 0; });
      }
      (t1 && e.v[2] ? [t1, t0] : [t0, t1]).forEach(function (t) { if (t) out.push(t); });
    });
    return out;
  }
  /* for BoQ items with no analysis: the best template for each. confident = same unit and similar wording.
     your own templates (tpls) win over the built-in ones (builtin); a built-in marked "check" is never confident */
  function matchTemplates(items, tpls, doneIds, boq, builtin) {
    var out = [], par = boq ? boqParents(boq) : {};
    var wt = builtin && builtin.length ? (builtin._wt || (builtin._wt = libWeights(builtin))) : null;
    /* "Ditto but ..." continues the wording of the item before it */
    var eff = {}, last = '';
    items.forEach(function (it) {
      var d = String(it.desc || '');
      if (/^\s*ditto\b/i.test(d) && last) eff[it.id] = d.replace(/^\s*ditto\b[\s,]*(but)?\s*/i, '') + ' ' + last;   // what is new comes first: "ditto but 15cm" is the 15 cm one
      else { eff[it.id] = d; if (it.unit) last = d; }
    });
    function best(it, list) {
      var b = null, bs = 0, second = 0, desc = eff[it.id] || it.desc;
      list.forEach(function (t) {
        if (t.unit && it.unit && unitKey(t.unit) !== unitKey(it.unit) && !pieceArea(t, it, par[it.id])) return;
        var pp = t.builtin && it.no ? '' : par[it.id], full = pp ? pp + ' ' + desc : desc, s;
        /* a sub-item ("a) to internal wall surface") is judged with its heading, never alone: alone it fits too many analyses */
        if (t.builtin) {
          s = 0;
          tplNames(t).forEach(function (n) {
            var f = workFactor(full, n) * sizeFactor(desc, t.parts && t.parts[n] ? t.parts[n].tail : n); s = Math.max(s, f * Math.max(descSimilarity(full, n), libSimilarity(full, n, wt)));
            var pt = t.parts && t.parts[n]; if (pp && pt) s = Math.max(s, f * (0.45 * libSimilarity(pp, pt.head, wt) + 0.55 * libSimilarity(desc, pt.tail, wt, 1, true)));
          });
          /* the short title helps a BoQ line that is short itself; its sizes must be in the line */
          if (t.title) s = Math.max(s, titleSimilarity(full, t.title, wt));
        } else s = Math.max(descSimilarity(desc, t.name), pp ? descSimilarity(full, t.name) : 0);
        /* the analysis written for this very wording wins over look-alikes that differ only in a size or tag */
        if (t.builtin && !t.extra && tplNames(t).indexOf(full.slice(0, 300).trim()) >= 0) s = 1.001;
        if (t.extra) s = Math.max(0, s - 0.04);   /* the template-tied analysis wins a close call */
        if (s > bs) { second = bs; bs = s; b = t; } else if (s > second) second = s;
      });
      return { tpl: b, score: bs, margin: bs - second };
    }
    function same(b, it) { return !b.unit || !it.unit || unitKey(b.unit) === unitKey(it.unit) || pieceArea(b, it, par[it.id]) > 0; }
    items.forEach(function (it) {
      if (doneIds && doneIds[it.id]) return;
      var u = best(it, tpls), g = builtin && builtin.length ? best(it, builtin) : { tpl: null, score: 0 };
      var useU = u.tpl && u.score >= 0.5 && (!g.tpl || (u.score >= 0.8 && same(u.tpl, it)) || u.score >= g.score);
      var pick = useU ? u : (g.tpl && g.score >= 0.5 ? g : null);
      if (!pick) return;
      var sure = pick.score >= (pick.tpl.builtin ? 0.75 : 0.8) || (pick.tpl.builtin && pick.score >= 0.55 && pick.margin >= 0.2 && titleHalf(par[it.id] || '', eff[it.id] || it.desc, pick.tpl));
      out.push({ item: it, tpl: pick.tpl, score: pick.score, area: pieceArea(pick.tpl, it, par[it.id]) || 0, confident: sure && same(pick.tpl, it) && !pick.tpl.check, builtin: !!pick.tpl.builtin });
    });
    return out;
  }

  /* ---------- read analysis blocks from a workbook laid out like the rate-analysis workbook ---------- */
  function cellRef(ref, sheets, here, depth) {
    var m = /^(?:'?([^'!]+)'?!)?\$?([A-Z]{1,3})\$?(\d+)$/.exec(ref);
    if (!m) return NaN;
    var sh = m[1] ? sheets.filter(function (s) { return s.name === m[1]; })[0] : here;
    if (!sh) return NaN;
    var c = 0; m[2].split('').forEach(function (ch) { c = c * 26 + ch.charCodeAt(0) - 64; });
    var r = parseInt(m[3], 10) - 1, v = (sh.rows[r] || [])[c - 1];
    if (typeof v === 'number') return v;
    var f = sh.formulas && sh.formulas[r] && sh.formulas[r][c - 1];
    return f && depth < 5 ? evalFormula(f, sheets, sh, depth + 1) : NaN;
  }
  /* numbers, + - * / ( ) and cell references only; anything else is not read (NaN) */
  function evalFormula(f, sheets, here, depth) {
    var src = String(f).replace(/^=/, '').replace(/\s+/g, ''), pos = 0;
    function peek() { return src.charAt(pos); }
    function num() {
      var m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(pos));
      if (m) { pos += m[0].length; return parseFloat(m[0]); }
      var rf = /^(?:(?:'[^']+'|[A-Za-z0-9_]+)!)?\$?[A-Z]{1,3}\$?\d+/.exec(src.slice(pos));
      if (rf) { pos += rf[0].length; return cellRef(rf[0], sheets, here, depth); }
      return NaN;
    }
    function atom() {
      if (peek() === '(') { pos++; var v = expr(); if (peek() === ')') pos++; else return NaN; return v; }
      if (peek() === '-') { pos++; return -atom(); }
      return num();
    }
    function term() { var v = atom(); while (peek() === '*' || peek() === '/') { var o = src.charAt(pos++), w = atom(); v = o === '*' ? v * w : (w ? v / w : NaN); } return v; }
    function expr() { var v = term(); while (peek() === '+' || peek() === '-') { var o = src.charAt(pos++), w = term(); v = o === '+' ? v + w : v - w; } return v; }
    var r = expr();
    return pos === src.length && isFinite(r) ? r : NaN;
  }
  function analysisBlocks(sheets) {
    var blocks = [], unread = 0;
    sheets.forEach(function (sh) {
      var rows = sh.rows || [];
      function val(r, c) {
        var v = (rows[r] || [])[c];
        if (typeof v === 'number') return v;
        if (v !== '' && v != null) { var n = cellNum(v); return n; }
        var f = sh.formulas && sh.formulas[r] && sh.formulas[r][c];
        if (f) { var e = evalFormula(f, sheets, sh, 0); if (isFinite(e)) return e; unread++; }
        return null;
      }
      function txt(r, c) { return String((rows[r] || [])[c] == null ? '' : (rows[r] || [])[c]).trim(); }
      for (var r = 0; r < rows.length; r++) {
        var head = /^Work item-\d+\s*\(\s*BOQ item\s+([^,)]+)/i.exec(txt(r, 0));
        if (!head) {
          var fb = readStoreBlock(sh, r, val, txt, sheets) || readHourlyBlock(sh, r, val, txt);
          if (fb) { blocks.push(fb.block); r = fb.end; }
          continue;
        }
        var b = { sheet: sh.name, no: head[1].trim(), desc: txt(r + 1, 0), unit: '', output: 0, mats: [], labs: [], eqps: [], note: '' }, i;
        for (i = r + 1; i < r + 6 && i < rows.length; i++) {
          if (/^unit of measure/i.test(txt(i, 0))) {
            b.unit = txt(i, 1);
            for (var c = 2; c < 20; c++) if (/daily output/i.test(txt(i, c))) { for (var d = c + 1; d < c + 6; d++) { var o = val(i, d); if (o != null) { b.output = o; break; } } }
            break;
          }
        }
        var h = -1;
        for (i = r; i < r + 12 && i < rows.length; i++) if (/^description$/i.test(txt(i, 0)) && /^trade$/i.test(txt(i, 5))) { h = i; break; }
        if (h < 0) continue;
        for (i = h + 1; i < rows.length && !/^total material cost/i.test(txt(i, 0)) && !/^work item-/i.test(txt(i, 0)); i++) {
          if (txt(i, 0)) b.mats.push({ desc: txt(i, 0), unit: txt(i, 1), qty: val(i, 2) || 0, note: txt(i, 15) });
          if (txt(i, 5)) b.labs.push({ trade: txt(i, 5), no: val(i, 6) || 0, uf: val(i, 7) == null ? 1 : val(i, 7) });
          if (txt(i, 10)) b.eqps.push({ name: txt(i, 10), no: val(i, 11) || 0, uf: val(i, 12) == null ? 1 : val(i, 12) });
        }
        for (; i < rows.length && i < h + 60; i++) {
          if (/^notes:?$/i.test(txt(i, 0))) { b.note = txt(i + 1, 0); break; }
          if (/^work item-/i.test(txt(i, 0))) break;
        }
        blocks.push(b);
      }
    });
    linkBlocksToBoq(blocks, sheets);
    blocks.unread = unread;
    return blocks;
  }
  /* the layout used in the Finance Store workbook: "Work item-01 :" with the description beside it, a "Type of Material" header row,
     prices and wages already worked out by links to the price sheets, and the daily output in the cell after "out put" */
  function readStoreBlock(sh, r, val, txt, sheets) {
    var rows = sh.rows || [], hd = /^work\s*item\s*[-\u2013]?\s*([\d.]+[a-z]?)\s*:?\s*(.*)$/i.exec(txt(r, 0));
    if (!hd) return null;
    var h = -1, i, c;
    for (i = r; i < r + 9 && i < rows.length; i++) if (/^type of material/i.test(txt(i, 0))) { h = i; break; }
    if (h < 0) return null;
    /* the name in the price sheet that a price, wage or rental cell links to ("='Material Cost '!$G$7" -> "Cement ppc") */
    function linkName(row, col) {
      var f = sh.formulas && sh.formulas[row] && sh.formulas[row][col], m = f && /^=?\s*'?([^'!]+?)'?!\$?[A-Z]{1,3}\$?(\d+)\s*$/.exec(String(f));
      if (!m) return '';
      var tg = sheets.filter(function (s) { return s.name === m[1]; })[0], v = tg && (tg.rows[parseInt(m[2], 10) - 1] || [])[1];
      return v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
    }
    var b = { sheet: sh.name, no: '', desc: txt(r, 1) || hd[2].trim(), unit: '', output: 0, mats: [], labs: [], eqps: [], note: '', profit: null, total: null, ref: null, layout: 'store' };
    for (i = r; i < h; i++) {
      var q = /total quantity of work item\s*(.*)$/i.exec(txt(i, 0));
      if (q) { b.unit = q[1].replace(/^1\s*/, '').trim(); if (!b.unit || /^\d*$/.test(b.unit)) { for (c = 1; c < 6; c++) { var uc = txt(i, c); if (uc && !/^[\d.]+$/.test(uc) && uc.length <= 8 && !/out\s*put/i.test(uc)) { b.unit = uc; break; } } } }
      for (c = 1; c < 20; c++) if (/out\s*put/i.test(txt(i, c))) { for (var d = c + 1; d < c + 6; d++) { var o = val(i, d); if (o != null && o > 0) { b.output = o; b.ounit = txt(i, d + 1); break; } } }
    }
    for (i = h + 1; i < rows.length && !/^sub\s*total\s*\(a\)/i.test(txt(i, 0)) && !/^work\s*item/i.test(txt(i, 0)); i++) {
      if (txt(i, 0)) b.mats.push({ desc: txt(i, 0), unit: txt(i, 1), qty: val(i, 2) || 0, price: val(i, 3) || 0, lib: linkName(i, 3) });
      if (txt(i, 5)) b.labs.push({ trade: txt(i, 5), no: val(i, 6) || 0, uf: val(i, 7) == null ? 1 : val(i, 7), wage: val(i, 8) || 0, lib: linkName(i, 8) });
      if (txt(i, 10)) b.eqps.push({ name: txt(i, 10), no: val(i, 11) || 0, uf: val(i, 12) == null ? 1 : val(i, 12), rental: val(i, 13) || 0, lib: linkName(i, 13) });
    }
    for (var e = i; e < i + 8 && e < rows.length && !/^work\s*item/i.test(txt(e, 0)); e++) {
      for (c = 0; c < 20; c++) {
        var pm = /profit[^()]*\(\s*(\d+(?:\.\d+)?)\s*%/i.exec(txt(e, c)); if (pm) b.profit = parseFloat(pm[1]) / 100;
        if (/total unit cost/i.test(txt(e, c))) for (var k = c + 1; k < 20; k++) { var tv = val(e, k); if (tv != null && tv > 0) { b.total = tv; b.ref = { r: e, c: k }; break; } }
      }
      if (b.ref) break;
    }
    if (!b.mats.length && !b.labs.length && !b.eqps.length) return null;
    if (!b.unit && b.ounit) b.unit = b.ounit.split('/')[0];
    return { block: b, end: i };
  }
  /* the older "ANALYSIS SHEET FOR DIRECT & INDIRECT COST" layout: "WORK ITEM: ( 3.1 )" with the description beside it, the quantity (1 and the unit),
     "LABOUR HOURLY OUTPUT: 1.25 m2/hr", then Material | Labour | Equipment tables. An hourly output is changed to a day of 8 hours, a daily one is kept. */
  function readHourlyBlock(sh, r, val, txt) {
    var rows = sh.rows || [], hd = /^work\s*item\s*:?\s*\(\s*([^)]*?)\s*\)/i.exec(txt(r, 0));
    if (!hd) return null;
    var h = -1, i, c, d, o;
    for (i = r; i < r + 10 && i < rows.length; i++) if (/^type of material/i.test(txt(i, 0))) { h = i; break; }
    if (h < 0) return null;
    var extra = [];
    for (c = 2; c < 9; c++) { var xt = txt(r, c); if (xt && !/equip/i.test(xt) && !/^[\d.]+$/.test(xt)) extra.push(xt); else if (/equip/i.test(xt)) break; }
    var b = { sheet: sh.name, no: hd[1].trim(), desc: (txt(r, 1) + ' ' + extra.join(' ')).replace(/\s+/g, ' ').trim(), unit: '', output: 0, mats: [], labs: [], eqps: [], note: '', layout: 'hourly' }, per = 8, daily = false;
    for (i = Math.max(0, r - 3); i < h; i++) {
      var q = /total\s+q[a-z]*nti?ty of work item/i.test(txt(i, 0));
      if (q) for (c = 1; c < 8; c++) { var uc = txt(i, c); if (uc && !/^[\d.]+$/.test(uc) && uc.length <= 8 && !/result|birr/i.test(uc)) { b.unit = uc; break; } }
      for (c = 1; c < 20; c++) {
        var lab = /labou?r\s+(hourly|daily)\s+out\s*put/i.exec(txt(i, c));
        if (lab) { daily = /daily/i.test(lab[1]); for (d = c + 1; d < c + 6; d++) { o = val(i, d); if (o != null && o > 0) { b.output = o; b.ounit = txt(i, d + 1); break; } } }
      }
    }
    var wageDaily = /daily/i.test(txt(h, 9)) || /daily/i.test(txt(h, 8));
    if (!b.output) return null;
    if (!daily && !wageDaily) b.output = Math.round(b.output * per * 1000) / 1000;
    if (!b.unit && b.ounit) b.unit = b.ounit.split('/')[0].replace(/\.$/, '');
    for (i = h + 1; i < rows.length && !/^total\s*\(1/i.test(txt(i, 0)) && !/^work\s*item/i.test(txt(i, 0)) && !/^analysis sheet/i.test(txt(i, 0)); i++) {
      var m0 = txt(i, 0);
      if (m0 && (val(i, 2) || 0) > 0) b.mats.push({ desc: m0, unit: txt(i, 1), qty: val(i, 2) || 0, price: val(i, 3) || 0 });
      if (txt(i, 5) && /[a-z]/i.test(txt(i, 5)) && !/^(making|fixing)$/i.test(txt(i, 5)) && !/^total|daily output|hourly output/i.test(txt(i, 5))) b.labs.push({ trade: txt(i, 5), no: val(i, 6) || 0, uf: val(i, 7) == null ? 1 : val(i, 7), wage: (val(i, 8) || 0) * (daily || wageDaily ? 1 : per) });
      if (txt(i, 10) && !/^total|output/i.test(txt(i, 10))) b.eqps.push({ name: txt(i, 10), no: val(i, 11) || 0, uf: 1, rental: (val(i, 12) || 0) * (daily || wageDaily ? 1 : per) });
    }
    if (!b.mats.length && !b.labs.length) return null;
    return { block: b, end: i };
  }
  /* a BoQ rate that is a link to a block's total tells exactly which BoQ item the block prices; blocks no BoQ row points to and that repeat a linked block are dropped */
  function linkBlocksToBoq(blocks, sheets) {
    var by = {};
    blocks.forEach(function (b) { if (b.ref) by[b.sheet + '!' + b.ref.r + ':' + b.ref.c] = b; });
    if (!Object.keys(by).length) return;
    sheets.forEach(function (sh) {
      var fm = sh.formulas || {}, rows = sh.rows || [];
      Object.keys(fm).forEach(function (rk) {
        var row = fm[rk] || {};
        Object.keys(row).forEach(function (ck) {
          var m = /^=?\s*'?([^'!]+?)'?!\$?([A-Z]{1,3})\$?(\d+)\s*$/.exec(String(row[ck] || '')); if (!m) return;
          var cc = 0; m[2].split('').forEach(function (ch) { cc = cc * 26 + ch.charCodeAt(0) - 64; });
          var b = by[m[1] + '!' + (parseInt(m[3], 10) - 1) + ':' + (cc - 1)]; if (!b) return;
          var rr = parseInt(rk, 10), R = rows[rr] || [], t = function (x, y) { return String((rows[x] || [])[y] == null ? '' : (rows[x] || [])[y]).replace(/\s+/g, ' ').trim(); };
          var lk = { boqDesc: t(rr, 1), no: t(rr, 0), parent: '' };
          for (var p = rr - 1; p >= 0 && p > rr - 12; p--) if (t(p, 1) && !t(p, 2) && !/^total/i.test(t(p, 1))) { lk.parent = t(p, 1); break; }
          (b.links = b.links || []).push(lk);
          if (b.boqDesc === undefined) { b.boqDesc = lk.boqDesc; b.no = lk.no; b.parent = lk.parent; }
        });
      });
    });
    for (var i = blocks.length - 1; i >= 0; i--) {
      var b = blocks[i]; if (b.boqDesc !== undefined || b.layout !== 'store') continue;
      var dup = blocks.some(function (o) { return o !== b && o.boqDesc !== undefined && b.total != null && o.total != null && Math.abs(o.total - b.total) < 0.01 && descSimilarity(o.desc, b.desc) >= 0.5; })
        || blocks.some(function (o, k) { return k < i && o.layout === 'store' && o.boqDesc === undefined && o.total != null && b.total != null && Math.abs(o.total - b.total) < 0.01 && descSimilarity(o.desc, b.desc) >= 0.9; });
      if (dup) blocks.splice(i, 1);
    }
  }
  /* the nearest heading above each BoQ item (a row with no unit, quantity or rate): what "a. under footing" belongs to */
  function boqParents(boq) {
    var out = {}, cur = '';
    (boq || []).forEach(function (i) {
      if (isSumRow(i)) { cur = ''; return; }
      if (isGroupRow(i) || isLineRow(i)) { cur = ''; return; }
      if (!(i.unit || i.qty > 0 || i.rate > 0)) { cur = String(i.desc || ''); return; }
      out[i.id] = cur;
    });
    return out;
  }
  /* which BoQ item each block belongs to: by item number, else by wording */
  function matchBlocks(blocks, boq) {
    var items = boq.filter(function (i) { return !isGroupRow(i) && !isLineRow(i) && !isSumRow(i) && (i.unit || i.qty > 0 || i.rate > 0); }), par = boqParents(boq);
    var expanded = [];
    blocks.forEach(function (b0) { if (b0.links && b0.links.length > 1) b0.links.forEach(function (k) { expanded.push(Object.assign({}, b0, k, { src: b0 })); }); else expanded.push(b0); });
    return expanded.map(function (b) {
      var byNo = b.layout === 'store' ? [] : items.filter(function (i) { return String(i.no).trim() === b.no; });
      var item = byNo.length === 1 ? byNo[0] : null, how = item ? 'no' : '';
      if (!item) {
        var best = null, bs = 0, bw = (b.parent ? b.parent + ' ' : '') + (b.boqDesc || b.desc);
        items.forEach(function (i) {
          var s = Math.max(descSimilarity(i.desc, b.boqDesc || b.desc), descSimilarity((par[i.id] ? par[i.id] + ' ' : '') + i.desc, bw));
          if (s > bs) { bs = s; best = i; }
        });
        if (best && bs >= 0.8) { item = best; how = 'desc'; }
      }
      return { block: b, item: item, how: how };
    });
  }

  /* ---------- design documents: a project's own BoQ, takeoff and bar schedule, kept apart from the contract ones ---------- */
  var DOC_KEYS = ['boq', 'takeoff', 'bars'], DOC_STATUS = ['draft', 'checked', 'approved'], DOC_PREFIX = { boq: 'BOQ', takeoff: 'TO', bars: 'BBS' };
  function sanitizeSignoff(x) {
    x = x && typeof x === 'object' ? x : {};
    return { name: str(x.name, 60), pos: str(x.pos, 60), date: isDate(x.date) ? x.date : '' };
  }
  function sanitizeDesignDoc(k, x) {
    x = x && typeof x === 'object' ? x : {};
    return {
      title: str(x.title, 120), no: str(x.no, 30) || (DOC_PREFIX[k] + '-001'), rev: str(x.rev, 6) || 'A', date: isDate(x.date) ? x.date : '',
      prep: sanitizeSignoff(x.prep), chk: sanitizeSignoff(x.chk), app: sanitizeSignoff(x.app),
      status: DOC_STATUS.indexOf(x.status) >= 0 ? x.status : 'draft', remarks: str(x.remarks, 500), purpose: str(x.purpose, 200)
    };
  }
  function sanitizeDesign(d) {
    if (!d || typeof d !== 'object') return undefined;
    var inf = d.info && typeof d.info === 'object' ? d.info : {}, docs = {};
    DOC_KEYS.forEach(function (k) { docs[k] = sanitizeDesignDoc(k, d.docs && d.docs[k]); });
    var boq = mapList(d.boq, sanitizeBoqItem, 3000);
    boq.forEach(function (i) { i.done = 0; delete i.hist; });
    var ans = mapList(d.analyses, sanitizeAnalysis, 3000);
    var take = mapList(d.takeoff, sanitizeTake, 20000), bars = mapList(d.bars, sanitizeBar, 20000);
    take.forEach(function (x) { delete x.cert; }); bars.forEach(function (x) { delete x.cert; });
    var out = {
      info: { projectNo: str(inf.projectNo, 40), consultant: str(inf.consultant, 80), contractor: str(inf.contractor, 80), description: str(inf.description, 300) },
      boq: boq, blocks: mapList(d.blocks, sanitizeBlock, 60), takeoff: take, bars: bars, docs: docs, analyses: ans,
      created: isDate(d.created) ? d.created : ''
    };
    var lk = sanitizeDesignLock(d.lock); if (lk) out.lock = lk;
    return out;
  }
  /* shared Documents project: the one person who is editing it now (u = account id, n = name, at = last activity) */
  function sanitizeDesignLock(x) {
    if (!x || typeof x !== 'object' || !x.u) return undefined;
    return { u: str(x.u, 80), n: str(x.n, 60), at: typeof x.at === 'number' && isFinite(x.at) ? x.at : 0 };
  }
  function newDesign(copyBoq, copyBlocks) {
    var d = sanitizeDesign({ created: todayStr(), boq: copyBoq || [], blocks: copyBlocks || [] });
    d.boq.forEach(function (i) { i.id = newId(); });
    return d;
  }

  /* what still stops a design document from being approved: [] = ready */
  function designProblems(p, k) {
    var d = p && p.design, out = [];
    if (!d) return ['empty'];
    if (k === 'boq') {
      var items = d.boq.filter(isItemRow);
      if (!items.length) out.push('empty');
      else if (items.some(function (i) { return !(i.qty > 0) || !(i.rate > 0); })) out.push('rates');
    } else if (!(k === 'takeoff' ? d.takeoff : d.bars).length) out.push('empty');
    return out;
  }
  function designLocked(p, k) { return !!(p && p.design && p.design.docs[k].status === 'approved'); }
  function nextRev(r) {
    r = String(r || 'A');
    return /^[A-Y]$/.test(r) ? String.fromCharCode(r.charCodeAt(0) + 1) : r + '1';
  }
  /* status of each of the five steps: 'empty' | 'progress' | 'complete' */
  function designSteps(p) {
    var d = p && p.design; if (!d) return null;
    var inf = d.info, filled = [inf.projectNo, inf.consultant, inf.description].filter(function (v) { return !!v; }).length;
    var items = d.boq.filter(isItemRow);
    var priced = items.length > 0 && items.every(function (i) { return i.qty > 0 && i.rate > 0; });
    function doc(k, n) {
      if (!n) return 'empty';
      return d.docs[k].status === 'draft' ? 'progress' : 'complete';
    }
    var st = DOC_KEYS.map(function (k) { return d.docs[k].status; });
    var anBy = {}; d.analyses.forEach(function (z) { anBy[z.itemId] = z; });   // an analysis of a deleted item does not count
    var withAn = items.filter(function (i) { return anBy[i.id]; });
    return {
      info: filled === 0 ? 'empty' : filled === 3 ? 'complete' : 'progress',
      boq: !d.boq.length ? 'empty' : priced ? 'complete' : 'progress',
      takeoff: doc('takeoff', d.takeoff.length), bars: doc('bars', d.bars.length),
      rates: !withAn.length ? 'empty' : (withAn.length === items.length && withAn.every(function (i) { return analysisCalc(anBy[i.id]).ok; })) ? 'complete' : 'progress',
      approvals: st.every(function (x) { return x === 'approved'; }) ? 'complete' : st.some(function (x) { return x !== 'draft'; }) ? 'progress' : 'empty'
    };
  }

  /* A block is a sub-project inside one project (OPD, MCH, Kitchen ...): its BoQ rows carry its id in `blk`; it has its own dates. */
  function sanitizeBlock(b) {
    if (!b || typeof b !== 'object' || !validId(b.id) && !(typeof b.id === 'string' && /^[A-Za-z0-9_-]{1,12}$/.test(b.id))) return null;
    var nm = str(b.name, 60); if (!nm) return null;
    var ob = { id: String(b.id).slice(0, 12), name: nm, start: isDate(b.start) ? b.start : '', end: isDate(b.end) ? b.end : '' };
    if (b.supp && b.lk) ob.lk = 1;   // the supplementary contract is signed: its items are locked
    if (b.supp && b.sp && typeof b.sp === 'object') ob.sp = sanitizeSupp(b.sp);
    if (b.supp) ob.supp = true;   // a supplementary contract: its items are measured and certified like the rest, but shown apart from the main contract
    return ob;
  }
  /* the agreement of a supplementary contract: number, date, reason, extra days, the client's letter, advance %.
     sum = an amount typed in the project before it had items; open = it was signed and is open for a correction, so it still counts */
  /* did this device keep something newer than what is online (a lock step, an agreement)? Then it has to go online again. */
  function keptNewer(online, here) {
    if (!online || !here) return false;
    function n(x) { return (String(x.xl || '').match(/"sp":/g) || []).length; }
    return !!here.deal && (Number((online.deal || {}).n) || 0) < here.deal.n || n(online) < n(here) || !!here.bid && !online.bid;
  }
  /* the words of the method statement (the numbers come from the schedule) and the company documents of the bid */
  function sanitizeMsText(m) {
    var o = {};
    if (m && typeof m === 'object') Object.keys(m).slice(0, 40).forEach(function (k) {
      var x = m[k], y = {}; if (!/^[a-z]{2,12}$/.test(k) || !x || typeof x !== 'object') return;
      ['steps', 'quality', 'safety'].forEach(function (f) { var v = str(x[f], 1500); if (v) y[f] = v; }); if (x.off) y.off = 1;
      if (Object.keys(y).length) o[k] = y;
    });
    return o;
  }
  function sanitizeBidDoc(d) {
    if (!d || typeof d !== 'object') return null;
    var nm = str(d.name, 80); if (!nm) return null;
    var o = { id: validId(d.id) ? d.id : newId(), name: nm }; if (d.ok) o.ok = 1; if (str(d.no, 60)) o.no = str(d.no, 60); if (isDate(d.exp)) o.exp = d.exp; return o;
  }
  function sanitizeMethodTpl(x) { if (!x || typeof x !== 'object' || !str(x.name, 60)) return null; return { id: validId(x.id) ? x.id : newId(), name: str(x.name, 60), intro: str(x.intro, 1500), kinds: sanitizeMsText(x.kinds) }; }
  function sanitizeBid(b) {
    if (!b || typeof b !== 'object') return undefined;
    var o = {};
    if (b.ms && typeof b.ms === 'object') o.ms = { intro: str(b.ms.intro, 1500), kinds: sanitizeMsText(b.ms.kinds) };
    if (Array.isArray(b.docs)) o.docs = mapList(b.docs, sanitizeBidDoc, 60);
    return o;
  }
  function sanitizeSupp(x) {
    var o = {}, k;
    ['no', 'ltr'].forEach(function (f) { if ((k = str(x[f], 40))) o[f] = k; });
    if ((k = str(x.why, 200))) o.why = k;
    if (isDate(x.date)) o.date = x.date;
    if ((k = Math.round(num(x.days, 0, 3650))) > 0) o.days = k;
    if ((k = num(x.adv, 0, 100)) > 0) o.adv = k;
    if ((k = round2(num(x.sum, 0))) > 0) o.sum = k;
    if (x.open) o.open = 1;
    return o;
  }
  function suppBlocks(p) { return (p.blocks || []).filter(function (b) { return b.supp; }); }
  /* not signed yet. A block marked before the locks existed (no agreement form, no deal) counts as signed. */
  function suppDraft(p, b) { return !!b.supp && !b.lk && !!(p.deal || b.sp); }
  function suppCounts(p, b) { return !!b.supp && (!suppDraft(p, b) || !!(b.sp && b.sp.open)); }
  function suppBlockValue(p, b) {
    var v = b.sp && b.sp.sum || 0;
    (p.boq || []).forEach(function (i) { if (i.blk === b.id && isItemRow(i)) v += (Number(i.qty) || 0) * (Number(i.rate) || 0); });
    return round2(v);
  }
  /* the value (before VAT) of the signed supplementary contracts, or the amount typed in the project when there are no such blocks. all = with the drafts */
  function supplementaryValue(p, all) {
    var bs = suppBlocks(p), any = bs.some(function (b) { return suppBlockValue(p, b) > 0; });
    if (any) return round2(bs.reduce(function (a, b) { return a + (all || suppCounts(p, b) ? suppBlockValue(p, b) : 0); }, 0));
    return round2(num(p.supplementary, 0));
  }
  /* the advance (with VAT) of one supplementary contract, and of all the signed ones */
  function suppBlockAdvance(p, b) { return b.sp && b.sp.adv ? round2(suppBlockValue(p, b) * (1 + num(p.vat, 0, 100) / 100) * b.sp.adv / 100) : 0; }
  function suppAdvance(p) { return round2(suppBlocks(p).reduce(function (a, b) { return a + (suppCounts(p, b) ? suppBlockAdvance(p, b) : 0); }, 0)); }
  function suppDays(p) { return suppBlocks(p).reduce(function (a, b) { return a + (suppCounts(p, b) && b.sp && b.sp.days || 0); }, 0); }
  /* the end date with the extra days of the signed supplementary contracts */
  function revisedEnd(p) { var d = suppDays(p); return p.endDate && d ? new Date(Date.parse(p.endDate + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10) : p.endDate || ''; }
  /* the BoQ of a certificate: the main contract first, then every supplementary contract under its own title with its own total */
  function suppLayout(p) {
    var bs = suppBlocks(p).filter(function (b) { return (p.boq || []).some(function (i) { return i.blk === b.id; }); }), ids = {};
    if (!bs.length) return p.boq;
    bs.forEach(function (b) { ids[b.id] = 1; });
    var out = p.boq.filter(function (i) { return !ids[i.blk]; }), n = 0;
    function row(kind, desc) { return { id: 9e14 + n++, kind: kind, no: '', desc: desc, unit: '', qty: 0, rate: 0, done: 0 }; }
    function close() { for (var k = out.length - 1; k >= 0 && !isSumRow(out[k]); k--) if (isItemRow(out[k])) { out.push(row('sum', SUM_DEFAULT)); return; } }
    close();
    bs.forEach(function (b) {
      var rows = p.boq.filter(function (i) { return i.blk === b.id; }), x = b.sp || {};
      out.push(row('group', b.name + (x.no ? ' \u2013 ' + x.no : '') + (x.date ? ' (' + x.date + ')' : '')));
      if (!rows.some(isLineRow)) out.push(row('line', b.name));
      out = out.concat(rows); close();
    });
    return out;
  }
  /* what a certificate holds of every supplementary contract: { b, prev, cur, total } in money before VAT */
  function certSupp(p, certId) {
    var pr = null;
    return suppBlocks(p).map(function (b) {
      pr = pr || boqProgress(p, certId);
      var o = { b: b, prev: 0, cur: 0, total: 0 };
      pr.forEach(function (x) { if (x.item.blk === b.id && isItemRow(x.item)) { o.prev += x.prev * x.item.rate; o.cur += x.cur * x.item.rate; } });
      o.prev = round2(o.prev); o.cur = round2(o.cur); o.total = round2(o.prev + o.cur); return o;
    });
  }
  /* the extra items written into certificates before supplementary contracts existed, the same work of several certificates together */
  function extraItems(p) {
    var by = {}, out = [];
    sortedCerts(p).forEach(function (c) {
      (c.variations || []).forEach(function (v) {
        var k = v.desc.toLowerCase() + '|' + v.unit + '|' + v.rate, g = by[k];
        if (!g) { g = by[k] = { desc: v.desc, unit: v.unit, rate: v.rate, qty: 0, by: {} }; out.push(g); }
        g.qty = round6(g.qty + v.qty); g.by[c.id] = round6((g.by[c.id] || 0) + v.qty);
      });
    });
    return out;
  }
  /* move them into a signed supplementary contract. No certificate amount changes: the work leaves "extra items" and comes back as measured
     quantities of the new items, frozen in the same certificates. */
  function extrasToSupp(p, name) {
    var gs = extraItems(p), list = sortedCerts(p); if (!gs.length) return null;
    var moved = round2(gs.reduce(function (a, g) { return a + g.qty * g.rate; }, 0)), had = suppBlocks(p).some(function (b) { return suppBlockValue(p, b) > 0; });
    var b = { id: newBlockId(), name: name, start: '', end: '', supp: true, lk: 1, sp: {} };
    if (!had && p.supplementary > 0) b.sp.sum = p.supplementary;   // a typed amount would be hidden by the first block that has items
    var live = boqSnapshot(p), eff = list.map(function (c, k) { return Object.keys(c.snap || {}).length ? c.snap : k === list.length - 1 ? live : k ? list[k - 1].snap || {} : {}; });
    list.forEach(function (c, k) { c.snap = Object.assign({}, eff[k]); });
    p.blocks = (p.blocks || []).concat([b]);
    gs.forEach(function (g, k) {
      var it = { id: newId(), no: 'S' + (k + 1), desc: g.desc, unit: g.unit || 'LS', qty: g.qty, rate: g.rate, done: g.qty, blk: b.id }, cum = 0, h = [];
      list.forEach(function (c) { if (g.by[c.id]) { cum = round6(cum + g.by[c.id]); h.push([c.date, cum]); } if (cum > 0) c.snap[it.id] = cum; });
      it.hist = h; p.boq.push(sanitizeBoqItem(it));
    });
    list.forEach(function (c) { c.variations = []; });
    if (p.variation > 0) p.variation = Math.max(0, round2(p.variation - moved));
    return { block: b, items: gs.length, moved: moved };
  }
  function newBlockId() { return 'b' + newId().toString(36).slice(-6); }
  /* the blocks with their rows, totals and progress, in the order they appear in the BoQ; rows with no block are left out */
  function boqBlocks(project) {
    var list = (project.blocks || []).map(function (b) { return { id: b.id, name: b.name, start: b.start, end: b.end, rows: 0, items: 0, done: 0, total: 0, earned: 0, pct: 0, pctItems: 0 }; }), by = {};
    list.forEach(function (b) { by[b.id] = b; });
    project.boq.forEach(function (i) {
      var b = by[i.blk]; if (!b) return;
      b.rows++;
      if (isItemRow(i)) {
        b.items++; b.total += i.qty * i.rate; b.earned += i.done * i.rate;
        b.done += i.qty > 0 ? Math.min(1, i.done / i.qty) : 0;
      }
    });
    list.forEach(function (b) {
      b.total = round2(b.total); b.earned = round2(b.earned);
      b.pct = b.total > 0 ? round2(b.earned / b.total * 100) : 0;
      b.pctItems = b.items > 0 ? round2(b.done / b.items * 100) : 0;   // share of items done: for a block with no prices yet
      b.progress = b.total > 0 ? b.pct : b.pctItems;
    });
    return list;
  }
  /* ---------- from the BoQ to the contract ----------
     deal = { type, stage, open, n, log }.  type: 'fixed' = the client gives the rates, 'bid' = the contractor fills them in (least bidder).
     stage: 'boq' (being entered) -> 'bid' (items and quantities are the client's: locked) -> 'contract' (signed: everything locked, work and payments open).
     open: when the owner opened a locked BoQ to correct a mistake.  n goes up with every step, so the newest one wins when two phones meet.
     A project without a deal was made before this existed: with a certificate or a received advance it is a contract, otherwise its BoQ is still being entered. */
  var DEAL_STAGES = ['boq', 'bid', 'contract', 'lost'];
  function sanitizeDeal(d) {
    if (!d || typeof d !== 'object' || DEAL_STAGES.indexOf(d.stage) < 0) return undefined;
    var log = [];
    (Array.isArray(d.log) ? d.log : []).slice(-40).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      log.push({ at: isFinite(Number(x.at)) ? Number(x.at) : 0, by: str(x.by, 60), act: str(x.act, 12), why: str(x.why, 200), was: num(x.was, 0), now: num(x.now, 0) });
    });
    var out = { type: d.type === 'bid' ? 'bid' : 'fixed', stage: d.stage, open: Number(d.open) > 0 ? Number(d.open) : 0, n: Math.max(0, Math.round(Number(d.n) || 0)) };
    if (log.length) out.log = log;
    /* the submitted offer: date, total and (least bidder) the rate of every item, to compare with what is agreed later */
    if (d.sub && typeof d.sub === 'object') {
      out.sub = { date: isDate(d.sub.date) ? d.sub.date : '', sum: num(d.sub.sum, 0), rates: {} };
      if (d.sub.rates && typeof d.sub.rates === 'object') Object.keys(d.sub.rates).slice(0, 3000).forEach(function (k) { if (/^\d{1,20}$/.test(k)) out.sub.rates[k] = num(d.sub.rates[k], 0); });
    }
    /* quantities before an unlock (qs), and those that changed since the durations were made (chk): item id -> old quantity */
    ['qs', 'chk'].forEach(function (f) {
      var m = d[f], o = {}; if (!m || typeof m !== 'object') return;
      Object.keys(m).slice(0, 3000).forEach(function (k) { if (/^\d{1,20}$/.test(k)) o[k] = num6(m[k], 0); }); if (Object.keys(o).length) out[f] = o;
    });
    if (d.stage === 'bid' && Number(d.won) > 0) out.won = Number(d.won);
    if (d.stage === 'lost') { var lo = d.lost && typeof d.lost === 'object' ? d.lost : {}; out.lost = { date: isDate(lo.date) ? lo.date : '', why: str(lo.why, 200), sum: num(lo.sum, 0) }; }
    return out;
  }
  /* the quantities of the items that have a duration in the schedule */
  function qtySnap(p) {
    var o = {}, tk = (p.sched && p.sched.tasks) || {};
    (p.boq || []).forEach(function (i) { var t = tk[String(i.id)]; if (t && t.dur > 0) o[i.id] = i.qty; });
    return o;
  }
  function noteChanged(p, d, old) {
    if (!old) return;
    var c = Object.assign({}, d.chk);
    (p.boq || []).forEach(function (i) { if (old[i.id] !== undefined && old[i.id] !== i.qty && c[i.id] === undefined) c[i.id] = old[i.id]; });   // the first quantity stays: the duration was made from it
    if (Object.keys(c).length) d.chk = c; else delete d.chk;
  }
  /* items whose quantity changed after their duration was made: { it, was, dur, to } with the duration for the new quantity and the same crew */
  function qtyChecks(p) {
    var c = (p.deal && p.deal.chk) || {}, tk = (p.sched && p.sched.tasks) || {};
    return (p.boq || []).filter(function (i) { var t = tk[String(i.id)]; return c[i.id] !== undefined && c[i.id] !== i.qty && t && t.dur > 0; }).map(function (i) {
      var dur = tk[String(i.id)].dur;
      return { it: i, was: c[i.id], dur: dur, to: c[i.id] > 0 && i.qty > 0 ? Math.max(0.5, Math.round(dur * i.qty / c[i.id] * 2) / 2) : dur };
    });
  }
  /* take the new duration (use) or keep the old one; without ids, all of them */
  function settleQty(p, use, id) {
    qtyChecks(p).forEach(function (x) { if (id && x.it.id !== id) return; if (use) p.sched.tasks[String(x.it.id)].dur = x.to; delete p.deal.chk[x.it.id]; });
    if (!id || !qtyChecks(p).length) delete p.deal.chk;
    p.deal.n = (p.deal.n || 0) + 1;
  }
  /* an offer that is with the client is not unlocked: it changes by an addendum, or after the bid is won */
  function mayUnlock(p) { return !(dealStage(p) === 'bid' && p.deal && p.deal.sub && !p.deal.won); }
  function dealStage(p) {
    if (!p || p.isDesign || (p.design && p.docOnly)) return 'design';
    if (p.deal && p.deal.stage) return p.deal.stage;
    return (p.certs && p.certs.length) || (p.advRecv && p.advRecv.receipts && p.advRecv.receipts.length) ? 'contract' : 'boq';
  }
  function dealType(p) { return p && p.deal && p.deal.type === 'bid' ? 'bid' : 'fixed'; }
  function dealOpen(p) { return !!(p && p.deal && p.deal.open); }
  /* may BoQ items be added, changed or removed? */
  function itemsOpen(p) { var s = dealStage(p); return s === 'design' || s === 'boq' || (s !== 'lost' && dealOpen(p)); }
  /* may BoQ rates be changed? A least bidder fills them in while bidding. */
  function ratesOpen(p) { return itemsOpen(p) || (dealStage(p) === 'bid' && dealType(p) === 'bid' && (!p.deal.sub || !!p.deal.won)); }   // closed once the bid is submitted; open again for corrections after it is won
  /* progress, advance and certificates start with the contract */
  function workOpen(p) { var s = dealStage(p); return s === 'design' || s === 'contract'; }
  function certOpen(p) { return workOpen(p) && !dealOpen(p); }
  /* a supplementary contract has its own lock, so its items can be entered while the main contract is locked */
  function suppOf(p, it) { return it && it.blk ? (p.blocks || []).filter(function (b) { return b.id === it.blk && b.supp; })[0] || null : null; }
  function rowOpen(p, it) { var b = suppOf(p, it); return b && dealStage(p) === 'contract' ? !b.lk : itemsOpen(p); }
  /* recorded before the locks existed: work is measured but nobody said yet whether the contract is signed */
  /* the project as it was offered: the saved bid plan, without later supplementary items and without progress */
  function bidView(p) {
    var v = Object.assign({}, p);
    v.sched = JSON.parse(JSON.stringify(p.bidSched || p.sched));
    v.boq = p.boq.filter(function (i) { return !suppOf(p, i); }).map(function (i) { return Object.assign({}, i, { done: 0 }); });
    return v;
  }
  function dealAsk(p) { return !!p && !p.deal && dealStage(p) === 'boq' && (p.boq || []).some(function (i) { return isItemRow(i) && i.done > 0; }); }
  function dealStep(p, act, x, now) {
    if (!p.deal) suppBlocks(p).forEach(function (b) { if (!b.lk && !b.sp) b.sp = { open: 1 }; });   // marked before the locks existed: they counted, and go on counting
    var d = p.deal || { type: 'fixed', stage: dealStage(p), open: 0, n: 0 }, e = { at: now, by: x.by || '', act: act, why: x.why || '', was: x.was || 0, now: x.now || 0 };
    if (x.type) d.type = x.type;
    if (act === 'boq') { d.stage = 'bid'; d.open = 0; }
    else if (act === 'contract') { d.stage = 'contract'; d.open = 0; }
    else if (act === 'unlock') { d.open = now; e.was = round2(boqTotalOf(p)); d.qs = qtySnap(p); }
    else if (act === 'relock') { d.open = 0; noteChanged(p, d, d.qs); delete d.qs; var u = (d.log || []).filter(function (l) { return l.act === 'unlock'; }).slice(-1)[0]; e.was = u ? u.was : 0; e.now = round2(boqTotalOf(p)); }
    else if (act === 'submit') { d.sub = { date: x.date, sum: round2(boqTotalOf(p) * (1 - (p.rebate || 0) / 100)), rates: {} }; if (d.type === 'bid') (p.boq || []).forEach(function (i) { if (isItemRow(i)) d.sub.rates[i.id] = i.rate; }); e.now = d.sub.sum; }
    else if (act === 'unsubmit') { e.was = d.sub ? d.sub.sum : 0; delete d.sub; delete d.won; }
    else if (act === 'won') d.won = now;
    else if (act === 'lost') { d.stage = 'lost'; d.open = 0; delete d.won; d.lost = { date: x.date, why: x.why, sum: x.sum }; }
    else if (act === 'reopen') { d.stage = 'bid'; delete d.lost; }
    else if (act === 'addendum') { delete d.sub; delete d.won; noteChanged(p, d, x.qs); }
    d.n = (d.n || 0) + 1;
    d.log = (d.log || []).concat([e]);
    p.deal = sanitizeDeal(d);
    return p.deal;
  }
  /* items whose rate is not the one that was offered */
  function rateChanges(p) {
    var r = p.deal && p.deal.sub && p.deal.sub.rates || {};
    return (p.boq || []).filter(function (i) { return isItemRow(i) && r[i.id] !== undefined && Math.abs(r[i.id] - i.rate) > 1e-9; }).map(function (i) { return { item: i, was: r[i.id] }; });
  }
  /* the client sent a new BoQ while bidding: match it with the one we have. A matched item keeps its id, so its rate analysis, take-off, schedule and
     (keepRates: least bidder) its rate stay. Returns { rows, added, removed, changed, same }; rows is the new BoQ, ready to be put in. */
  function compareBoq(oldRows, newRows, keepRates) {
    function n(s) { return String(s || '').toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/[^a-z0-9\u1200-\u137f]+/g, ' ').trim(); }
    function words(s) { return n(s).split(' ').filter(function (w) { return w.length > 2; }); }
    function alike(a, b) { var x = words(a), y = words(b), k = x.filter(function (w) { return y.indexOf(w) >= 0; }).length; return x.length && y.length ? k / Math.max(x.length, y.length) : 0; }
    function kind(i) { return isItemRow(i) ? 'item' : i.kind || 'note'; }
    var used = {}, hit = {}, out = { rows: [], added: [], removed: [], changed: [], same: 0 };
    function pass(test) {
      newRows.forEach(function (w, k) {
        if (hit[k]) return;
        for (var j = 0; j < oldRows.length; j++) { var o = oldRows[j]; if (!used[o.id] && kind(o) === kind(w) && test(o, w)) { used[o.id] = 1; hit[k] = o; return; } }
      });
    }
    pass(function (o, w) { return n(o.no) === n(w.no) && n(o.desc) === n(w.desc) && Math.abs(o.qty - w.qty) < 1e-9; });
    pass(function (o, w) { return n(o.no) === n(w.no) && n(o.desc) === n(w.desc); });
    pass(function (o, w) { return n(o.desc) === n(w.desc) && n(o.unit) === n(w.unit); });
    pass(function (o, w) { return n(o.no) && n(o.no) === n(w.no) && alike(o.desc, w.desc) >= 0.6; });
    newRows.forEach(function (w, k) {
      var o = hit[k], r = JSON.parse(JSON.stringify(w)), item = kind(w) === 'item';
      r.done = 0;
      if (!o) { if (item) { if (keepRates) r.rate = r.rate || 0; out.added.push(r); } out.rows.push(r); return; }
      r.id = o.id;
      ['ref', 'norm', 'dref'].forEach(function (f) { if (o[f] !== undefined && r[f] === undefined) r[f] = o[f]; });
      if (item) {
        if (keepRates) r.rate = o.rate;
        var ch = [];
        if (Math.abs(o.qty - r.qty) > 1e-9) ch.push('qty');
        if (n(o.unit) !== n(r.unit)) ch.push('unit');
        if (n(o.desc) !== n(r.desc)) ch.push('desc');
        if (Math.abs(o.rate - r.rate) > 1e-9) ch.push('rate');
        if (ch.length) out.changed.push({ was: o, now: r, what: ch }); else out.same++;
      }
      out.rows.push(r);
    });
    oldRows.forEach(function (o) { if (!used[o.id] && kind(o) === 'item') out.removed.push(o); });
    return out;
  }
  /* a lost (or any) bid as the start of a new one: BoQ, rate analyses, take-off and plan; no certificates or progress */
  function copyAsBid(p, name) {
    var c = JSON.parse(JSON.stringify(p));
    ['sync', 'pend', 'deal', 'certs', 'photos', 'advRecv', 'retRecv', 'nosync', 'edited', 'completionDate', 'defectsEnd', 'design', 'docOnly', 'contractSum', 'startDate', 'endDate', 'variation', 'supplementary'].forEach(function (k) { delete c[k]; });
    c.id = 'p' + newId(); c.name = name; c.status = 'active'; c.advance = 0;
    if (c.bid && c.bid.docs) c.bid.docs.forEach(function (d) { delete d.ok; });   // each bid collects its papers again
    (c.boq || []).forEach(function (i) { i.done = 0; delete i.hist; });
    (c.takeoff || []).concat(c.bars || []).forEach(function (l) { delete l.cert; delete l.applied; });
    delete c.bidSched;
    if (c.sched) { c.sched.start = ''; Object.keys(c.sched.tasks || {}).forEach(function (k) { c.sched.tasks[k].start = ''; delete c.sched.tasks[k].snet; }); (c.sched.extra || []).forEach(function (x) { x.done = false; }); if (c.sched.cf) c.sched.cf.cuts = []; }
    return sanitizeProject(c, 1);
  }
  function boqTotalOf(p) { return rawSum((p.boq || []).filter(isItemRow), function (i) { return i.qty * i.rate; }); }
  /* what to look at before a BoQ is locked */
  /* Excel keeps 1.10 as the number 1.1: after 1.9 (or 1.09) a second "1.1" is item 1.10, after 1.19 "1.2" is 1.20 */
  function fullNo(prev, no) {
    var a = /^(\d+(?:\.\d+)*)\.(\d+)$/.exec(String(prev || '').trim()), n = a ? +a[2] + 1 : 0;
    return n && n % 10 === 0 && String(no).trim() === a[1] + '.' + String(n).replace(/0+$/, '') ? a[1] + '.' + n : String(no);
  }
  function notUsed(i) { return !!i.nu && !(i.qty > 0); }
  function boqCheck(p, o) {
    o = o || {};
    var r = { noQty: [], noUnit: [], noRate: [], twice: [], diff: 0, fix: [], unused: [] }, seen = {}, part = 0, sub = 0, prev = '';
    (p.boq || []).forEach(function (i) {
      /* numbers start again under every heading without a number, and a), b), c) under every numbered row */
      var no = String(i.no || '').trim(), letter = no && !/\d/.test(no);
      if (!no && !isItemRow(i)) { part++; prev = ''; }
      if (!letter) sub++;
      if (no && !letter) { no = fullNo(prev, no); prev = no; }
      if (!isItemRow(i)) return;
      var nm = (i.no ? i.no + ' ' : '') + i.desc;
      var f = [];   // the boxes of this item that need a value
      if (notUsed(i)) { r.unused.push({ id: i.id, name: nm, f: ['qty', 'rate'] }); return; }
      if (!String(i.unit || '').trim()) { r.noUnit.push(nm); f.push('unit'); }
      if (!(i.qty > 0)) { r.noQty.push(nm); f.push('qty'); }
      if (o.rates && !(i.rate > 0)) { r.noRate.push(nm); f.push('rate'); }
      if (no) { var k = (i.blk || '') + '|' + part + '|' + (letter ? sub + '|' : '') + no.toLowerCase(); if (seen[k]) { r.twice.push(nm); f.unshift('no'); } seen[k] = 1; }
      if (f.length) r.fix.push({ id: i.id, name: nm, f: f });
    });
    if (o.sum > 0) r.diff = round2(boqTotalOf({ boq: (p.boq || []).filter(function (i) { return !suppOf(p, i); }) }) * (1 - (p.rebate || 0) / 100) - o.sum);
    r.ok = !r.noQty.length && !r.noUnit.length && !r.noRate.length && !r.twice.length && Math.abs(r.diff) < 0.01;
    return r;
  }
  function sanitizeProject(p, n) {
    p = p && typeof p === 'object' ? p : {};
    var adv = advanceOf(p);
    var out = {
      id: str(p.id, 40) || ('p' + newId()),
      name: str(p.name, 60) || ('Project ' + n),
      client: str(p.client, 60),
      location: str(p.location, 60),
      contractSum: num(p.contractSum, 0),
      startDate: isDate(p.startDate) ? p.startDate : '',
      endDate: isDate(p.endDate) ? p.endDate : '',
      vat: num(p.vat, 0, 100),
      wht: num(p.wht, 0, 100),
      whtOnAdv: p.whtOnAdv === 'pay' ? 'pay' : 'adv',
      retention: num(p.retention, 0, 100),
      approveDays: p.approveDays == null || p.approveDays === '' ? CERT_APPROVE_DAYS : Math.round(num(p.approveDays, 1, 365)),
      stampV: p.stampV === 1 ? 1 : 0,
      decimals: p.decimals == null || p.decimals === '' ? 2 : Math.round(num(p.decimals, 0, 4)),
      payDays: p.payDays == null || p.payDays === '' ? CERT_PAY_DAYS : Math.round(num(p.payDays, 1, 365)),
      advance: adv.amount,
      advancePct: adv.pct,
      advRecv: sanitizeAdvRecv(p.advRecv, adv.amount > 0),
      retRecv: sanitizeAdvRecv(p.retRecv, false),
      status: p.status === 'completed' ? 'completed' : 'active',
      completionDate: isDate(p.completionDate) ? p.completionDate : '',
      defectsEnd: isDate(p.defectsEnd) ? p.defectsEnd : '',
      recoveryPct: num(p.recoveryPct == null ? 20 : p.recoveryPct, 0, 100),
      vatWhtPct: num(p.vatWhtPct == null ? 50 : p.vatWhtPct, 0, 100),
      variation: num(p.variation, 0),
      supplementary: num(p.supplementary, 0),   // supplementary contract amount before VAT: shown beside the variation orders, not added to any total
      rebate: num(p.rebate, 0, 100),
      contractor: str(p.contractor, 60),
      certs: mapList(p.certs, sanitizeCert, 1000),
      takeoff: mapList(p.takeoff, sanitizeTake, 20000),
      bars: mapList(p.bars, sanitizeBar, 20000),
      boq: p.boqLines >= 2 ? mapList(p.boq, sanitizeBoqItem, 3000) : migrateBoq(mapList(p.boq, sanitizeBoqItem, 3000), p.boqLines ? 1 : 0),
      boqLines: 2,
      blocks: mapList(p.blocks, sanitizeBlock, 60),
      photos: photoIds(p.photos),
      sched: sanitizeSched(p.sched),
      pend: sanitizePend(p.pend),
      edited: isFinite(Number(p.edited)) && Number(p.edited) > 0 ? Math.round(Number(p.edited)) : 0
    };
    if (p.bidSched) out.bidSched = sanitizeSched(p.bidSched);   // the plan as it stood when the contract was locked
    var cAn = mapList(p.analyses, sanitizeAnalysis, 3000); if (cAn.length) out.analyses = cAn;   // rate analyses of a contract made without a design document (item ids are the contract's)
    var dz = sanitizeDesign(p.design); if (dz) { out.design = dz; if (p.docOnly === true) out.docOnly = true; }
    stampLegacy(out);
    var trn = sanitizeTrans(p.trans); if (trn) out.trans = trn;
    var psy = sanitizeProjSync(p.sync);
    if (psy) out.sync = psy;
    var dl = sanitizeDeal(p.deal); if (dl) out.deal = dl;
    var bdd = sanitizeBid(p.bid); if (bdd) out.bid = bdd;
    if (p.nosync === true) out.nosync = true;   // stays on this device (left, or removed from, a shared project; restored with everything)
    return out;
  }

  /* progress entered by someone who may not approve it yet: item id -> { id, done, by (user id), name, at } */
  function sanitizePend(m) {
    var out = {}, n = 0;
    if (m && typeof m === 'object') Object.keys(m).forEach(function (k) {
      var x = m[k];
      if (n >= 3000 || !x || typeof x !== 'object' || !/^\d{1,20}$/.test(k)) return;
      var d = Number(x.done);
      if (!isFinite(d) || d < 0) return;
      out[k] = { id: Number(k), done: round6(d), by: str(x.by, 60), name: str(x.name, 60), at: isFinite(Number(x.at)) ? Number(x.at) : 0 };
      n++;
    });
    return out;
  }

  /* ---------- shared projects: the project as separate records ---------- */
  function sanitizeProjSync(x) {
    if (!x || typeof x !== 'object' || !/^[a-z0-9]{6,20}$/.test(String(x.id || ''))) return undefined;
    function map(m, isNum) {
      var out = {}, n = 0;
      if (m && typeof m === 'object') Object.keys(m).forEach(function (k) {
        if (n < 60000 && /^(info|ord|[bclwadgqtr]\d{1,20})$/.test(k) && (isNum ? typeof m[k] === 'number' && isFinite(m[k]) : typeof m[k] === 'string' && m[k].length < 20)) { out[k] = m[k]; n++; }
      });
      return out;
    }
    return {
      id: x.id, role: normRole(x.role), uid: str(x.uid, 60),   // uid: the account this link belongs to
      w: cleanW(x.w), cost: typeof x.cost === 'boolean' ? x.cost : undefined, ap: typeof x.ap === 'boolean' ? x.ap : undefined, approve: x.approve === true,
      S: map(x.S, false), U: map(x.U, true),
      last: typeof x.last === 'number' && isFinite(x.last) ? x.last : 0,
      ix: x.ix === true, fresh: x.fresh === true,
      st: typeof x.st === 'number' && isFinite(x.st) ? x.st : 0
    };
  }
  var REC_LISTS = { b: 'boq', c: 'certs', t: 'takeoff', r: 'bars' };

  /* ---------- roles of the people a project is shared with ----------
     Records: info (project details and schedule), ord (BoQ order), b = BoQ row, g = progress of a BoQ row, c = certificate.  'edit' is the older "can edit" role and keeps full write access. */
  var ROLES = ['owner', 'edit', 'engineer', 'supervisor', 'site', 'accountant', 'view'];
  var ROLE_WRITE = { owner: '*', edit: '*', engineer: ['info', 'ord', 'b', 'g', 'q', 't', 'r'], supervisor: ['g', 'q', 't', 'r'], site: ['g', 'q', 't', 'r'], accountant: ['info', 'c'], view: [] };
  var ROLE_SECTIONS = { site: ['boq', 'progress', 'schedule', 'gantt', 'manpower', 'equipment', 'method'] };   // other roles see every section
  var APPROVER_ROLES = ['owner', 'edit', 'engineer', 'supervisor'];                                         // may approve progress entered by others
  /* custom permissions: a string of letters, one per area. i = project details & schedule, b = BoQ (and its order), g = progress,
     c = certificates.  A person without letters (undefined) simply gets the role's own rights. */
  var W_LETTERS = 'ibgc';
  var KIND_LETTER = { info: 'i', ord: 'b', b: 'b', g: 'g', q: 'g', t: 'g', r: 'g', c: 'c' };
  function normRole(r) { return ROLES.indexOf(r) >= 0 ? r : 'view'; }
  function recKind(key) { key = String(key); return key === 'info' || key === 'ord' ? key : key.charAt(0); }
  function cleanW(w) {
    if (typeof w !== 'string') return undefined;
    return W_LETTERS.split('').filter(function (c) { return w.indexOf(c) >= 0; }).join('');
  }
  function roleLetters(role) {
    role = normRole(role);
    var w = ROLE_WRITE[role];
    if (w === '*') return W_LETTERS;
    return cleanW(w.map(function (k) { return KIND_LETTER[k]; }).join(''));
  }
  function roleCanWrite(role, key, w) {
    role = normRole(role);
    if (role === 'owner') return true;
    w = cleanW(w);
    if (w !== undefined) return w.indexOf(KIND_LETTER[recKind(key)] || '?') >= 0;
    var rw = ROLE_WRITE[role];
    return rw === '*' || (Array.isArray(rw) && rw.indexOf(recKind(key)) >= 0);
  }
  /* may this role change this area?  boq, progress, schedule, payments, info */
  var AREA_KEYS = { boq: 'b', progress: 'g', schedule: 'info', info: 'info', payments: 'c' };
  function roleCan(role, area, w) { return roleCanWrite(role, AREA_KEYS[area] || area, w); }
  /* costs: the role decides unless the owner set the switch for this person (true / false) */
  function roleSeesCosts(role, cost) {
    if (cost === true || cost === 1) return true;
    if (cost === false || cost === 0) return role === 'owner';
    return normRole(role) !== 'site';
  }
  function roleApproves(role, ap) {
    if (ap === true) return true;
    if (ap === false) return role === 'owner';
    return APPROVER_ROLES.indexOf(normRole(role)) >= 0;
  }
  function roleSections(role, w) { return cleanW(w) !== undefined ? null : (ROLE_SECTIONS[normRole(role)] || null); }

  /* key -> record. Photos stay on the phone (they are not shared). */
  function projectRecords(p) {
    var recs = {}, info = {};
    Object.keys(p).forEach(function (k) {
      if (k === 'id' || k === 'sync' || k === 'photos' || k === 'boqLines' || k === 'pend' || k === 'edited' || k === 'nosync' || Array.isArray(p[k])) return;
      info[k] = p[k];
    });
    /* the lists that belong to the project itself; as text, because the database drops empty lists and an older app would drop them unseen */
    info.xl = JSON.stringify({ blocks: p.blocks || [], analyses: p.analyses || [] });
    recs.info = JSON.parse(JSON.stringify(info));
    Object.keys(p.pend || {}).forEach(function (id) { recs['q' + id] = JSON.parse(JSON.stringify(p.pend[id])); });
    recs.ord = { ids: p.boq.map(function (i) { return i.id; }) };
    Object.keys(REC_LISTS).forEach(function (pre) {
      (p[REC_LISTS[pre]] || []).forEach(function (x) {
        var c = JSON.parse(JSON.stringify(x));
        delete c.photos;
        if (pre === 'b') { delete c.done; delete c.hist; if (x.done || (x.hist && x.hist.length)) { recs['g' + x.id] = { id: x.id, done: x.done || 0 }; if (x.hist && x.hist.length) recs['g' + x.id].h = histToWire(x.hist); } }   // progress is its own record, so site staff can enter it without touching rates
        recs[pre + x.id] = c;
      });
    });
    return recs;
  }
  /* A person who may enter progress but not approve it: every changed progress record becomes a pending entry (q) instead.
     S = signatures of what was last synced, sigOf = the sync layer's signature function.  Returns how many entries were turned into pending ones. */
  function pendFromLocal(p, S, me, name, now, sigOf) {
    var n = 0, recs = projectRecords(p);
    p.pend = p.pend || {};
    p.boq.forEach(function (it) {
      if (!isItemRow(it)) return;
      var k = 'g' + it.id, sig = recs[k] ? sigOf(recs[k]) : '-';
      if ((S[k] || '-') === sig) return;
      p.pend[it.id] = { id: it.id, done: round6(it.done), by: me, name: str(name, 60), at: now };
      n++;
    });
    return n;
  }
  /* approve (or reject) one pending entry; returns the item or null */
  function resolvePend(p, id, approve) {
    var q = p.pend && p.pend[id];
    if (!q) return null;
    var it = p.boq.filter(function (x) { return x.id === Number(id); })[0];
    delete p.pend[id];
    if (approve && it) it.done = round6(q.done);
    return it || null;
  }
  /* put merged records back into p (in place). Returns p. */
  function applyProjectRecords(p, merged, me) {
    var lists = { boq: [], certs: [], takeoff: [], bars: [] }, ord = (merged.ord && merged.ord.ids) || [], pos = {};
    ord.forEach(function (id, i) { pos[id] = i; });
    var prog = {}, hist = {};
    Object.keys(merged).forEach(function (k) { if (/^g\d+$/.test(k) && merged[k] && typeof merged[k] === 'object') { prog[merged[k].id] = Number(merged[k].done) || 0; var hw = histFromWire(merged[k].h); if (hw) hist[merged[k].id] = hw; } });
    var pend = {};
    Object.keys(merged).forEach(function (k) {
      if (!/^q\d+$/.test(k) || !merged[k] || typeof merged[k] !== 'object') return;
      pend[k.slice(1)] = merged[k];
      if (me && merged[k].by === me) prog[merged[k].id] = Number(merged[k].done) || 0;   // my own entry shows on my phone until it is approved
    });
    Object.keys(merged).forEach(function (k) {
      var pre = k.charAt(0), list = REC_LISTS[pre];
      if (!list || k === 'info' || k === 'ord' || !/^[bctr]\d+$/.test(k)) return;
      var rec = JSON.parse(JSON.stringify(merged[k]));
      if (pre === 'b' && hist[rec.id]) rec.hist = hist[rec.id];
      if (pre === 'b') rec.done = prog[rec.id] !== undefined ? prog[rec.id] : (Object.prototype.hasOwnProperty.call(merged, 'g' + rec.id) ? 0 : Number(rec.done) || 0);
      lists[list].push(rec);
    });
    lists.boq.sort(function (x, y) {
      var px = pos[x.id] == null ? 1e9 : pos[x.id], py = pos[y.id] == null ? 1e9 : pos[y.id];
      return px - py || x.id - y.id;
    });
    function at(x) { return x.seq != null ? x.seq : x.id; }
    ['certs', 'takeoff', 'bars'].forEach(function (l) { lists[l].sort(function (x, y) { return at(x) - at(y) || x.id - y.id; }); });
    var inf = Object.assign({}, merged.info || {}), xl = null;
    if (p.deal && (!inf.deal || (Number(inf.deal.n) || 0) < (p.deal.n || 0))) inf.deal = p.deal;   // an older app dropped it, or an older step came back: the newest step stays
    try { xl = typeof inf.xl === 'string' ? JSON.parse(inf.xl) : null; } catch (e) { xl = null; }
    delete inf.xl;
    if (p.bidSched && !inf.bidSched) inf.bidSched = p.bidSched;   // nor the saved bid plan
    if (p.bid && !inf.bid) inf.bid = p.bid;   // an older app does not know the bid documents
    if (inf.sched && inf.sched.extra === undefined && p.sched && p.sched.extra && p.sched.extra.length) { inf.sched = JSON.parse(JSON.stringify(inf.sched)); inf.sched.extra = p.sched.extra; }
    if (!xl || typeof xl !== 'object') xl = { blocks: p.blocks, analyses: p.analyses };   // written by an older app: this device keeps its own
    (xl.blocks || []).forEach(function (b) {   // an older app does not know the agreement form: this device keeps it
      var o = b && b.supp && !b.sp && (p.blocks || []).filter(function (z) { return z.id === b.id && z.sp; })[0]; if (o) b.sp = o.sp;
    });
    var raw = Object.assign({}, inf, lists, { id: p.id, boqLines: 2, photos: p.photos, sync: p.sync, pend: pend, edited: p.edited, nosync: p.nosync, blocks: xl.blocks, analyses: xl.analyses });
    var clean = sanitizeProject(raw, 1);
    Object.keys(p).forEach(function (k) { delete p[k]; });
    Object.assign(p, clean);
    return p;
  }

  /* ---------- whole state ---------- */
  function defaultState() {
    return {
      v: 3,
      settings: { lang: 'en', currency: 'ETB', theme: 'system', calendar: 'gregorian', pinHash: '', pinSalt: '', prodDefault: null, presets: [], hiddenPresets: [], hiddenTypes: [], newType: '' },
      projects: [],
      trash: []
    };
  }

  /* ---------- Recently deleted: removed items stay recoverable for 30 days ---------- */
  var TRASH_DAYS = 30, TRASH_MAX = 200;
  var TRASH_KINDS = ['boqrow', 'cert', 'project'];
  function sanitizeTrash(list, now) {
    var out = [], seen = {};
    now = now || Date.now();
    (Array.isArray(list) ? list : []).forEach(function (r) {
      if (!r || typeof r !== 'object' || TRASH_KINDS.indexOf(r.kind) < 0) return;
      if (!r.payload || typeof r.payload !== 'object') return;
      var at = Number(r.deletedAt);
      if (!isFinite(at) || at <= 0 || now - at > TRASH_DAYS * 86400000) return;
      var id = validId(r.id) ? r.id : newId();
      if (seen[id]) return;
      seen[id] = true;
      out.push({
        id: id, kind: r.kind, label: str(r.label, 120), deletedAt: at, payload: r.payload,
        ctx: r.ctx && typeof r.ctx === 'object' ? r.ctx : {},
        photos: (Array.isArray(r.photos) ? r.photos : []).filter(validId).slice(0, 2000)
      });
    });
    out.sort(function (a, b) { return b.deletedAt - a.deletedAt; });
    return out.slice(0, TRASH_MAX);
  }
  /* Every photo of a project. */
  function projectPhotoIds(p) {
    var ids = p.photos || [];
    return ids.filter(function (id, i) { return validId(id) && ids.indexOf(id) === i; });
  }
  /* Photos still needed by items in the trash (so they are not removed early).
     For a project they are also read from the project itself. */
  function trashPhotoIds(trash) {
    var ids = [];
    (trash || []).forEach(function (r) {
      ids = ids.concat(r.photos || []);
      if (r.kind === 'project' && r.payload) ids = ids.concat(projectPhotoIds(r.payload));
    });
    return ids;
  }

  /* ---------- saving when the storage is full ---------- */
  /* Writes text under key. When there is no room, the oldest restore points that were not made by hand are given up one by one
     (rpKey: { projectId: [ { ts, kind } ] }), because the live data matters more. Returns false when it still does not fit. */
  function storeWithRoom(storage, key, text, rpKey) {
    for (;;) {
      try { storage.setItem(key, text); return true; } catch (e) { /* no room: try to make some */ }
      try {
        var all = JSON.parse(storage.getItem(rpKey) || '{}') || {}, worst = null;
        Object.keys(all).forEach(function (k) { all[k].forEach(function (r, i) { if (r.kind !== 'manual' && (!worst || r.ts < worst.ts)) worst = { k: k, i: i, ts: r.ts }; }); });
        if (!worst) return false;
        all[worst.k].splice(worst.i, 1);
        storage.setItem(rpKey, JSON.stringify(all));
      } catch (e2) { return false; }
    }
  }
  /* Clean copy of a trashed payload, ready to be put back (null if unusable). */
  function trashRestoreItem(rec) {
    var x = rec.payload;
    switch (rec.kind) {
      case 'boqrow': return sanitizeBoqItem(x);
      case 'cert': return sanitizeCert(x);
      case 'project': return sanitizeProject(x, 1);
    }
    return null;
  }

  /* opts.keepPin: carry pinHash/pinSalt from raw (true for local storage, false for imports) */
  /* Link between a local book and its shared online copy. */

  function sanitizeState(raw, opts) {
    var keepPin = !!(opts && opts.keepPin);
    var s = defaultState();
    if (!raw || typeof raw !== 'object') return s;

    var rs = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    if (LANGS.indexOf(rs.lang) >= 0) s.settings.lang = rs.lang;
    if (CURRENCIES.indexOf(rs.currency) >= 0) s.settings.currency = rs.currency;
    if (THEMES.indexOf(rs.theme) >= 0) s.settings.theme = rs.theme;
    if (CALENDARS.indexOf(rs.calendar) >= 0) s.settings.calendar = rs.calendar;
    if (rs.prodDefault && typeof rs.prodDefault === 'object') s.settings.prodDefault = sanitizeProd(rs.prodDefault);
    s.settings.newType = typeof rs.newType === 'string' ? rs.newType.slice(0, 40) : '';
    s.settings.presets = sanitizePresetList(rs.presets);
    s.settings.priceLib = sanitizePriceLib(rs.priceLib);
    s.settings.analysisLib = mapList(rs.analysisLib, sanitizeTemplate, 3000);
    if (rs.libSync && typeof rs.libSync === 'object' && isFinite(Number(rs.libSync.at)) && Number(rs.libSync.at) > 0) s.settings.libSync = { at: Math.floor(Number(rs.libSync.at)), h: str(rs.libSync.h, 40) };   // the online copy of the price and analysis libraries this device last matched
    s.settings.userTemplates = mapList(rs.userTemplates, sanitizeUserTemplate, 20);
    s.settings.methodTpls = mapList(rs.methodTpls, sanitizeMethodTpl, 20);   // texts of method statements, for the next bid
    s.settings.bidDocs = mapList(rs.bidDocs, sanitizeBidDoc, 60);            // the company documents: the next bid starts with their numbers and dates
    s.settings.hiddenTypes = (Array.isArray(rs.hiddenTypes) ? rs.hiddenTypes : []).filter(function (x) { return typeof x === 'string' && /^[a-z0-9_]{1,24}$/.test(x); }).slice(0, 200);
    s.settings.hiddenPresets = (Array.isArray(rs.hiddenPresets) ? rs.hiddenPresets : []).filter(function (x) { return typeof x === 'string' && x.length < 41; }).slice(0, 30);
    if (keepPin && typeof rs.pinHash === 'string' && typeof rs.pinSalt === 'string' && rs.pinHash && rs.pinSalt) {
      s.settings.pinHash = rs.pinHash.slice(0, 64);
      s.settings.pinSalt = rs.pinSalt.slice(0, 64);
    }

    var projects = [], pIds = {};
    (Array.isArray(raw.projects) ? raw.projects : []).slice(0, 100).forEach(function (rp) {
      var p = sanitizeProject(rp, projects.length + 1);
      while (pIds[p.id]) p.id = p.id + '_';
      pIds[p.id] = true;
      projects.push(p);
    });
    s.projects = projects;
    s.trash = sanitizeTrash(raw.trash);
    return s;
  }

  /* ---------- PIN hashing (casual lock, not strong crypto) ---------- */
  function cyrb53(text, seed) {
    var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (var i = 0, ch; i < text.length; i++) {
      ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  function hashPin(pin, salt) {
    var h = salt + ':' + pin;
    for (var i = 0; i < 3000; i++) h = cyrb53(h + ':' + pin, i);
    return h;
  }
  function newSalt() {
    var s = '';
    for (var i = 0; i < 4; i++) s += Math.floor(Math.random() * 0xffffffff).toString(16);
    return s.slice(0, 32);
  }
  function validPin(pin) { return /^\d{4,8}$/.test(pin); }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
    return '"' + s.replace(/"/g, '""') + '"';
  }


  function rowsToCsv(rows) {
    return '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  }


  function parseCsv(text) {
    text = String(text || '').replace(/^﻿/, '');
    var rows = [], row = [], cell = '', inQ = false, i = 0, c;
    while (i < text.length) {
      c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
          inQ = false; i++; continue;
        }
        cell += c; i++; continue;
      }
      if (c === '"') { inQ = true; i++; continue; }
      if (c === ',') { row.push(cell); cell = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += c; i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ''; }); });
  }

  function unquoteFormula(s) {
    return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
  }






  /* Unpaid certificates, retention and advance, most urgent first.
     level: overdue | soon (within `days`) | later | none. */
  function reminders(state, today, days) {
    var out = [];
    var soon = new Date(today + 'T00:00:00Z').getTime() + (days == null ? 7 : days) * 86400000;
    state.projects.forEach(function (p) {
      var rc = retentionCalc(p);
      if (rc.balance > 0 && p.defectsEnd) {
        var rt = new Date(p.defectsEnd + 'T00:00:00Z').getTime();
        out.push({ kind: 'retention', projectId: p.id, project: p.name, id: 0, who: '', desc: '', note: 'retention', due: p.defectsEnd, amount: rc.balance,
          level: p.defectsEnd < today ? 'overdue' : rt <= new Date(today + 'T00:00:00Z').getTime() + 14 * 86400000 ? 'soon' : 'later' });
      }
      if (p.status === 'completed') return;   // a completed project only keeps the retention reminder
      p.certs.forEach(function (c) {
        var cc = certCalc(p, c), bal = cc.balance, st = certStatus(c, cc);
        if (bal > 0 && st !== 'paid') {
          var level = 'none', note = '', d;
          if (st === 'submitted' && c.sentDate && (d = daysSince(c.sentDate, today)) >= (p.approveDays || CERT_APPROVE_DAYS)) { level = 'overdue'; note = 'submitted:' + d; }
          else if (st === 'approved' && c.approvedDate && (d = daysSince(c.approvedDate, today)) >= (p.payDays || CERT_PAY_DAYS)) { level = 'overdue'; note = 'approved:' + d; }
          else if (st === 'draft' && (d = daysSince(c.date, today)) >= 7) { level = 'later'; note = 'draft:' + d; }
          out.push({ kind: 'cert', projectId: p.id, project: p.name, id: c.id, who: c.no, desc: '', note: note, status: st, due: '', amount: bal, level: level });
        }
      });
      var adc = advanceCalc(p);
      if (adc.balance > 0 && !(p.deal && !workOpen(p))) out.push({ kind: 'advance', projectId: p.id, project: p.name, id: 0, who: '', desc: '', note: 'advance', due: '', amount: adc.balance, level: p.startDate && p.startDate < today && daysSince(p.startDate, today) >= 14 ? 'overdue' : 'later' });
    });
    var rank = { overdue: 0, soon: 1, later: 2, none: 3 };
    return out.sort(function (a, b) {
      return rank[a.level] - rank[b.level] || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || b.amount - a.amount;
    });
  }

  /* ---------- construction projects ---------- */
  function sum(list, fn) {
    var t = 0;
    list.forEach(function (x) { t += fn(x); });
    return round2(t);
  }

  function certReceived(cert) { return sum(cert.receipts, function (p) { return p.amount; }); }

  /* Certificate arithmetic, shown to the user so they can check it against the contract:
       net payable = (gross + VAT) - retention (% of gross + VAT) - advance recovery - penalty
     Withholding tax (on the gross work) and the withheld share of VAT (50% of VAT, e.g. 7.5%) are NOT part of
     the certificate. They come off the net payable afterwards, and the client gives a receipt for each, so the
     cash to receive = net payable - withholding - VAT withheld. */
  /* Retention is held on the work including VAT. A FINAL certificate recalculates it: the total held to date becomes
     half of the project's retention (e.g. 5% -> 2.5%) of all the work including VAT, so the difference with what the
     earlier certificates held is released (a negative number). The other half is released after the defects period. */
  function certRetention(project, cert, vatAmt) {
    if (!cert.final) return round2((cert.gross + vatAmt) * project.retention / 100);
    var list = sortedCerts(project), cumInc = 0, held = 0, found = false;
    for (var i = 0; i < list.length && !found; i++) {
      var c = list[i], v = round2(c.gross * project.vat / 100);
      if (c.id === cert.id) { found = true; cumInc += c.gross + v; break; }
      cumInc += c.gross + v;
      held += certRetention(project, c, v);
    }
    if (!found) cumInc += cert.gross + vatAmt;
    return round2(cumInc * (project.retention / 2) / 100 - held);
  }
  function certCalc(project, cert) {
    var vat = round2(cert.gross * project.vat / 100);
    var retention = certRetention(project, cert, vat);
    // withholding tax and VAT withheld are charged on the part that is paid; the held (retained) part carries them when it is released
    var vp = project.vat || 0;
    var retBase = round2(retention / (1 + vp / 100)), retVat = round2(retention - retBase);
    // the advance was taxed when it was paid (advanceCalc), so the part of the work that repays it is not taxed a second time
    var rec = cert.advanceRecovery || 0;
    var recBase = round2(rec / (1 + vp / 100)), recVat = round2(rec - recBase);
    var wht = Math.max(0, round2((cert.gross - retBase - (project.whtOnAdv === 'pay' ? 0 : recBase)) * project.wht / 100));
    var vatWht = Math.max(0, round2((vat - retVat - recVat) * (project.vatWhtPct == null ? 50 : project.vatWhtPct) / 100));
    var penalty = cert.penalty || 0;
    var payable = round2(cert.gross - retention - cert.advanceRecovery + vat - penalty);
    var cashDue = round2(payable - wht - vatWht);
    var received = certReceived(cert);
    var variation = certVariation(cert);
    var taxSettled = round2((cert.whtReceipt ? wht : 0) + (cert.vatWhtReceipt ? vatWht : 0));
    return {
      variationOrder: certCalcVariation(project, cert), taxSettled: taxSettled,
      gross: cert.gross, variation: variation, work: round2(cert.gross - variation), retention: retention, advanceRecovery: cert.advanceRecovery, penalty: penalty,
      vat: vat, payable: payable, wht: wht, vatWht: vatWht, cashDue: cashDue,
      received: received, balance: round2(payable - taxSettled - received)
    };
  }

  /* Advance repayment to suggest for a certificate: the project's % of the work including VAT,
     never more than the advance that is still unrecovered. */
  function suggestAdvanceRecovery(project, gross, exceptCertId, isFinal) {
    var recovered = sum(project.certs, function (c) { return c.id === exceptCertId ? 0 : c.advanceRecovery; });
    var left = Math.max(0, round2(project.advance - recovered));
    var own = project.certs.filter(function (c) { return c.id === exceptCertId; })[0];
    if (isFinal || (own && own.final)) return left;   // the final certificate recovers the whole unrecovered advance
    var want = round2(gross * (1 + project.vat / 100) * (project.recoveryPct == null ? 20 : project.recoveryPct) / 100);
    return Math.min(left, want);
  }


  function projectSummary(state, projectId) {
    var p = null;
    state.projects.forEach(function (x) { if (x.id === projectId) p = x; });
    if (!p) return null;

    var calcs = p.certs.map(function (c) { return certCalc(p, c); });
    var certified = sum(calcs, function (c) { return c.gross; });
    var payableTotal = sum(calcs, function (c) { return c.payable; });
    var receivedCerts = sum(calcs, function (c) { return c.received; });
    var advanceRecovered = sum(calcs, function (c) { return c.advanceRecovery; });
    var ac = advanceCalc(p);
    var rt = retentionCalc(p), rtOn = rt.received > 0 ? 1 : 0;   // the release counts in the totals once it has been received
    var bq = boqSummary(p);

    return {
      contractSum: p.contractSum,
      certified: certified,
      supplementary: supplementaryValue(p),
      pctComplete: p.contractSum > 0 ? round2(certified / (p.contractSum + supplementaryValue(p)) * 100) : 0,
      retentionHeld: sum(calcs, function (c) { return c.retention; }),
      advance: p.advance, advanceRecovered: advanceRecovered, advanceBalance: round2(p.advance - advanceRecovered),
      payableTotal: payableTotal,
      received: round2(p.advance + payableTotal),
      advCalc: ac, retCalc: rt,
      vatTotal: round2(sum(calcs, function (c) { return c.vat; }) + ac.vat), whtTotal: round2(sum(calcs, function (c) { return c.wht; }) + ac.wht + rtOn * rt.wht), vatWhtTotal: round2(sum(calcs, function (c) { return c.vatWht; }) + ac.vatWht + rtOn * rt.vatWht),
      variationTotal: variationTotal(p),
      taxWithheld: round2(sum(calcs, function (c) { return c.wht + c.vatWht; }) + ac.wht + ac.vatWht + rtOn * (rt.wht + rt.vatWht)),
      clientOutstanding: round2(sum(calcs, function (c) { return c.balance; }) + ac.balance),
      boqTotal: bq.total, boqEarned: bq.earned, physicalPct: bq.pct
    };
  }






  function projectReportCsv(state, projectId) {
    var p = null;
    state.projects.forEach(function (x) { if (x.id === projectId) p = x; });
    var s = projectSummary(state, projectId);
    if (!p || !s) return '';
    return rowsToCsv([
      ['Contract sum', p.contractSum.toFixed(2)],
      ['Certified (gross)', s.certified.toFixed(2)],
      ['Received (Net Payments + Advance)', s.received.toFixed(2)],
      ['Due from client', s.clientOutstanding.toFixed(2)],
      ['Retention held', s.retentionHeld.toFixed(2)]
    ]);
  }

  /* ---------- bill of quantities ---------- */
  function itemAmount(i) { return round2(i.qty * i.rate); }
  function itemEarned(i) { return round2(i.done * i.rate); }
  // totals add the unrounded line amounts and round once at the end, like a spreadsheet SUM
  function rawSum(list, f) { return round2(list.reduce(function (a, i) { return a + f(i); }, 0)); }
  function isSumRow(i) { return i.kind === 'sum'; }
  function isGroupRow(i) { return i.kind === 'group'; }
  function isLineRow(i) { return i.kind === 'line'; }
  function isItemRow(i) { return !isHeading(i) && !isSumRow(i) && !isGroupRow(i) && !isLineRow(i); }
  /* a row with a unit is an item still waiting for its quantity and rate (template items start that way); only rows without a unit are plain notes */
  function isHeading(i) { return i.kind !== 'sum' && !(i.qty > 0) && !(i.rate > 0) && !String(i.unit || '').trim(); }
  /* Summary rows add up the items above them back to the previous summary row (or the top of the list).
     Returns { id: { amt, earned } }. Summary rows are never part of the grand total. */
  function boqSubtotals(project) {
    var out = {}, amt = 0, earned = 0;
    project.boq.forEach(function (i) {
      if (isSumRow(i)) { out[i.id] = { amt: round2(amt), earned: round2(earned) }; amt = 0; earned = 0; }
      else { amt += i.qty * i.rate; earned += i.done * i.rate; }
    });
    return out;
  }

  function boqSummary(project) {
    var total = rawSum(project.boq, function (i) { return i.qty * i.rate; }), earned = rawSum(project.boq, function (i) { return i.done * i.rate; });
    return {
      total: total, earned: earned,
      pct: total > 0 ? round2(earned / total * 100) : 0,
      count: project.boq.filter(function (i) { return !isHeading(i) && !isSumRow(i); }).length
    };
  }

  /* BoQ work in the certificates (all but `except`). The extra items of a certificate are not in the BoQ, so they are
     left out: they must not be taken off the BoQ work that is still to be certified. */
  function certifiedWork(project, except) {
    return sum(project.certs, function (c) { return c === except ? 0 : c.gross - certVariation(c); });
  }
  /* Gross value of work done that has not been certified yet. */
  function proposeCertGross(project) {
    var g = round2(boqSummary(project).earned - certifiedWork(project));
    return g < 0.01 * project.certs.length + 0.005 ? 0 : g;   // a cent of rounding is not work
  }

  /* ---------- certificate lock ----------
     Only the latest certificate can be a draft. It follows the live progress. Every earlier
     certificate, and any certificate that is submitted, approved or paid, is locked: its saved
     quantities are frozen and new progress counts for the next payment. */
  function certLocked(project, cert) {
    var list = sortedCerts(project), last = list[list.length - 1];
    return cert !== last || certStatus(cert, certCalc(project, cert)) !== 'draft';
  }
  function draftCert(project) {
    var list = sortedCerts(project), last = list[list.length - 1];
    return last && !certLocked(project, last) ? last : null;
  }
  /* Quantities of the last locked certificate: the quantities that can no longer go down. */
  function lockedSnap(project) {
    var out = {};
    sortedCerts(project).forEach(function (c) { if (certLocked(project, c)) out = c.snap || {}; });
    return out;
  }
  function snapDiffers(project, cert) {
    var now = boqSnapshot(project), then = cert.snap || {}, diff = false;
    Object.keys(now).concat(Object.keys(then)).forEach(function (k) { if (Math.abs((now[k] || 0) - (then[k] || 0)) > 1e-9) diff = true; });
    return diff;
  }
  /* Bring a draft certificate up to date with the live progress. Returns the new gross, or 0 if nothing to certify. */
  function refreshDraft(project, cert) {
    var work = Math.max(0, round2(boqSummary(project).earned - certifiedWork(project, cert)));
    cert.snap = boqSnapshot(project);
    if (work <= 0) return 0;
    cert.gross = round2(work + certVariation(cert));
    return cert.gross;
  }

  /* Total certified before this certificate and up to and including it (date, then id order). */
  function certCumulative(project, certId) {
    var list = project.certs.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id; });
    var prev = 0, cum = null;
    list.forEach(function (c) {
      if (cum !== null) return;
      if (c.id === certId) cum = round2(prev + c.gross); else prev = round2(prev + c.gross);
    });
    return { previous: prev, cumulative: cum === null ? prev : cum };
  }

  /* ---------- progress per certificate (for Excel export) ---------- */
  function boqSnapshot(project) {
    var m = {};
    project.boq.forEach(function (i) { if (i.done > 0) m[i.id] = i.done; });
    return m;
  }
  function sortedCerts(project) {
    return project.certs.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id; });
  }

  /* ---------- take-off / bar lines belong to a payment ----------
     A line without a (valid) cert is "current": not in any certificate yet.  Creating a certificate locks every current line into it.
     Projects made before this existed are stamped once from the old rule (the line date against the certificate dates). */
  function stampLegacy(p) {
    if (p.stampV === 1) return;
    p.stampV = 1;
    if (!p.certs || !p.certs.length) return;
    var order = sortedCerts(p);
    [p.takeoff || [], p.bars || []].forEach(function (list) {
      list.forEach(function (r) {
        if (r.cert || !r.date) return;
        for (var k = 0; k < order.length; k++) {
          var prev = k ? order[k - 1].date : '';
          if ((!prev || r.date > prev) && (!order[k].date || r.date <= order[k].date)) { r.cert = order[k].id; return; }
        }
      });
    });
  }
  function certValid(p, r) { var c = r && r.cert; return !!c && (p.certs || []).some(function (x) { return x.id === c; }); }
  function stampNewCert(p, cert) {
    [p.takeoff || [], p.bars || []].forEach(function (list) {
      list.forEach(function (r) { if (!certValid(p, r) || r.cert === cert.id) r.cert = cert.id; });
    });
  }
  /* the lines in a certificate's Excel: those locked into it, and for the newest certificate also the current ones */
  function certIncludes(p, certId) {
    var order = sortedCerts(p), latest = order.length && order[order.length - 1].id === certId;
    function pick(list) { return (list || []).filter(function (r) { return certValid(p, r) ? r.cert === certId : latest; }); }
    return { take: pick(p.takeoff), bars: pick(p.bars) };
  }
  /* Client tab: IPC-Final first, then the highest IPC number down to IPC-1 (the advance is shown last, below them) */
  function certsNewestFirst(project) {
    return sortedCerts(project).reverse();
  }
  /* Rows { item, prev, cur, total } for the BoQ. certId null = "now" (live quantities done, against the last certificate). */
  function boqProgress(project, certId) {
    var list = sortedCerts(project), idx = -1;
    list.forEach(function (c, k) { if (c.id === certId) idx = k; });
    var totalMap, prevMap;
    if (idx < 0) {
      totalMap = boqSnapshot(project);
      prevMap = list.length ? list[list.length - 1].snap : {};
    } else {
      var c = list[idx];
      totalMap = Object.keys(c.snap || {}).length ? c.snap : (idx === list.length - 1 ? boqSnapshot(project) : (idx > 0 ? list[idx - 1].snap : {}));
      prevMap = idx > 0 ? list[idx - 1].snap : {};
    }
    return project.boq.map(function (item) {
      var total = totalMap[item.id] || 0, prev = prevMap[item.id] || 0;
      if (prev > total) prev = total;
      return { item: item, prev: prev, cur: round6(total - prev), total: total };
    });
  }

  /* Sections for the summary: a heading with no number (or "2." / "A.") starts a section.
     "A. SUBSTRUCTURE" style headings (letter + dot) are groups of sections. */
  function boqSections(project) {
    var sections = [], cur = null;
    project.boq.forEach(function (i, idx) {
      if (isHeading(i) && (!i.no || /^(\d+|[A-Za-z])\.?$/.test(i.no))) {
        var group = /^[A-Za-z]\.\s/.test(i.desc) || /^[A-Za-z]\.?$/.test(i.no || '');
        cur = { title: (i.no && !/^[A-Za-z]\.?$/.test(i.no) ? i.no.replace(/\.?$/, '.') + ' ' : '') + i.desc, group: group, from: idx, to: idx, items: [] };
        sections.push(cur);
      } else {
        if (!cur) { cur = { title: 'Items', group: false, from: idx, to: idx, items: [] }; sections.push(cur); }
        cur.items.push(idx); cur.to = idx;
      }
    });
    return sections;
  }

  /* Row types: item, plain row, 'line' (Summary line: a title whose value is the next total below it),
     'sum' (Total carried to summary: adds up the items above it back to the previous total) and 'group'.
     Older projects are converted once (p.boqLines): 0 = guessed headings, 1 = v2.6 where totals carried section titles. */
  var SUM_DEFAULT = 'Total carried to summary';
  function migrateBoq(boq, from) {
    if (!boq.length) return boq;
    if (from === 1) return migrateBoqV1(boq);
    var secs = boqSections({ boq: boq }), insertAfter = {}, group = {}, line = {};
    secs.forEach(function (sec) {
      if (sec.group) { group[sec.from] = true; return; }
      var total = 0;
      sec.items.forEach(function (idx) { var it = boq[idx]; if (!isHeading(it) && !isSumRow(it)) total += it.qty * it.rate; });
      if (total > 0) { line[sec.from] = sec.title; if (!isSumRow(boq[sec.to])) insertAfter[sec.to] = true; }
    });
    var out = [];
    boq.forEach(function (it, idx) {
      if (group[idx]) {
        var g = JSON.parse(JSON.stringify(it)); g.kind = 'group'; g.desc = it.desc.replace(/^[A-Za-z]\.\s*/, '') || it.desc;
        out.push(sanitizeBoqItem(g));
      } else if (line[idx] !== undefined && isHeading(it) && !isSumRow(it)) {
        out.push(sanitizeBoqItem({ id: it.id, kind: 'line', desc: line[idx] }));
      } else out.push(it);
      if (insertAfter[idx]) out.push(sanitizeBoqItem({ kind: 'sum', desc: SUM_DEFAULT }));
    });
    return out;
  }
  /* v2.6 data: a total row held the section title. Turn that title into a Summary line at the start of its segment. */
  function migrateBoqV1(boq) {
    var res = [], start = 0;
    for (var i = 0; i < boq.length; i++) {
      var it = boq[i];
      if (isGroupRow(it)) { res.push(it); start = res.length; continue; }
      if (isSumRow(it)) {
        var title = it.desc;
        if (title && title !== SUM_DEFAULT) {
          var seg = res.slice(start), hit = -1;
          seg.forEach(function (x, k) { if (hit < 0 && isHeading(x) && !isSumRow(x) && !isGroupRow(x) && (x.no ? x.no.replace(/\.?$/, '.') + ' ' : '') + x.desc === title) hit = start + k; });
          if (hit >= 0) res[hit] = sanitizeBoqItem({ id: res[hit].id, kind: 'line', desc: title });
          else res.splice(start, 0, sanitizeBoqItem({ kind: 'line', desc: title }));
          res.push(sanitizeBoqItem({ id: it.id, kind: 'sum', desc: SUM_DEFAULT }));
        } else res.push(it);
        start = res.length;
        continue;
      }
      res.push(it);
    }
    return res;
  }
  /* Value of every Summary line: the next total below it, before the next Summary line or group title. */
  function boqLineTotals(project) {
    var subs = boqSubtotals(project), out = {}, open = null;
    project.boq.forEach(function (it) {
      if (isLineRow(it)) { open = it.id; out[it.id] = null; }
      else if (isGroupRow(it)) open = null;
      else if (isSumRow(it) && open != null && out[open] === null) { out[open] = { sumId: it.id, amt: subs[it.id].amt, earned: subs[it.id].earned }; open = null; }
    });
    return out;
  }

  /* Variation order from exceed quantities: BoQ items whose executed quantity, up to and including this certificate,
     goes over the contract quantity. Only the excess added since the previous certificate counts for this one. */
  function boqVariation(project, certId) {
    var rows = [];
    boqProgress(project, certId).forEach(function (p) {
      var it = p.item;
      if (isHeading(it) || isSumRow(it) || !(it.qty > 0)) return;
      var exTotal = Math.max(0, p.total - it.qty), exPrev = Math.max(0, p.prev - it.qty);
      var exceed = round6(exTotal - exPrev);
      if (exceed > 0) rows.push({ item: it, contractQty: it.qty, rate: it.rate, executed: p.total, prevVaried: round6(exPrev), exceed: exceed, amount: exceed * it.rate });
    });
    return { rows: rows, total: rawSum(rows, function (r) { return r.amount; }) };
  }
  /* Variation order number: 1, 2, 3 ... counting only the certificates that have one. 0 = none. */
  function variationOrderNo(project, certId) {
    var n = 0, found = 0;
    sortedCerts(project).forEach(function (c) {
      if (certCalcVariation(project, c) > 0) { n++; if (c.id === certId) found = n; }
    });
    return found;
  }
  function certCalcVariation(project, cert) { return round2(boqVariation(project, cert.id).total + certVariation(cert)); }

  /* Amount in words, e.g. "Four Million five hundred seventy six thousand ... and 48/100 Birr only". */
  function amountWords(n, unit) {
    n = Math.abs(round2(n));
    var whole = Math.floor(n), cents = Math.round((n - whole) * 100);
    var ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    var tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    function below1000(x) {
      var out = [];
      if (x >= 100) { out.push(ones[Math.floor(x / 100)] + ' hundred'); x %= 100; }
      if (x >= 20) { out.push(tens[Math.floor(x / 10)] + (x % 10 ? '-' + ones[x % 10] : '')); }
      else if (x > 0) out.push(ones[x]);
      return out.join(' ');
    }
    var words;
    if (whole === 0) words = 'zero';
    else {
      var scales = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']], parts = [], rest = whole;
      scales.forEach(function (sc) {
        if (rest >= sc[0]) { parts.push(below1000(Math.floor(rest / sc[0])) + ' ' + sc[1]); rest = rest % sc[0]; }
      });
      if (rest > 0) parts.push(below1000(rest));
      words = parts.join(' ');
    }
    words = words.charAt(0).toUpperCase() + words.slice(1);
    return words + (cents ? ' and ' + String(cents).padStart(2, '0') + '/100' : '') + ' ' + (unit || 'Birr') + ' only';
  }

  function boqCsv(project) {
    var rows = [['No', 'Description', 'Unit', 'Qty', 'Rate', 'Amount', 'Done', 'Value done', 'Done %']];
    var subs = boqSubtotals(project);
    project.boq.forEach(function (i) {
      if (isSumRow(i)) { var sb = subs[i.id]; rows.push(['SUM', i.desc, '', '', '', sb.amt.toFixed(2), '', sb.earned.toFixed(2), '']); return; }
      if (isLineRow(i)) { rows.push(['LINE', i.desc, '', '', '', '', '', '', '']); return; }
      if (isGroupRow(i)) { rows.push(['GROUP', i.desc, '', '', '', '', '', '', '']); return; }
      if (isHeading(i)) { rows.push([i.no, i.desc, '', '', '', '', '', '', '']); return; }
      rows.push([i.no, i.desc, i.unit, String(i.qty), String(round6(i.rate)), itemAmount(i).toFixed(2), String(i.done),
        itemEarned(i).toFixed(2), i.qty > 0 ? String(round2(i.done / i.qty * 100)) : '']);
    });
    var s = boqSummary(project);
    rows.push(['', 'TOTAL', '', '', '', s.total.toFixed(2), '', s.earned.toFixed(2), String(s.pct)]);
    return rowsToCsv(rows);
  }

  /* Reads a bill of quantities from CSV. Returns { items: [...], skipped: n }.
     With a header row, columns are found by name (No, Description, Unit, Qty, Rate, Done);
     without one the order is No, Description, Unit, Qty, Rate. */
  function boqFromCsv(text) {
    var rows = parseCsv(text);
    var idx = { no: 0, desc: 1, unit: 2, qty: 3, rate: 4, done: -1 };
    if (rows.length && rows[0].some(function (c) { return /desc/i.test(c); })) {
      var head = rows.shift();
      idx = { no: -1, desc: -1, unit: -1, qty: -1, rate: -1, done: -1 };
      head.forEach(function (h, pos) {
        h = h.trim();
        if (/done|executed/i.test(h)) { if (idx.done < 0) idx.done = pos; }
        else if (/desc/i.test(h)) { if (idx.desc < 0) idx.desc = pos; }
        else if (/^(qty|quantity)/i.test(h)) { if (idx.qty < 0) idx.qty = pos; }
        else if (/rate|price/i.test(h)) { if (idx.rate < 0) idx.rate = pos; }
        else if (/^(unit|uom)$/i.test(h)) { if (idx.unit < 0) idx.unit = pos; }
        else if (/^(no\.?|item( no\.?)?|ref|code|s\/n)$/i.test(h)) { if (idx.no < 0) idx.no = pos; }
      });
    }
    function cell(r, k) { return idx[k] >= 0 && r[idx[k]] != null ? r[idx[k]] : ''; }
    function number(v) { return parseFloat(String(v).replace(/,/g, '')) || 0; }
    var items = [], skipped = 0, last = rows[rows.length - 1];
    /* the closing TOTAL row that boqCsv writes is not a row of the BoQ */
    if (last && !String(cell(last, 'no')).trim() && String(cell(last, 'desc')).trim() === 'TOTAL' && !String(cell(last, 'unit')).trim() && !number(cell(last, 'qty')) && !number(cell(last, 'rate'))) rows.pop();
    rows.forEach(function (r) {
      var mark = String(cell(r, 'no')).trim().toUpperCase(), isSum = mark === 'SUM';
      var it = sanitizeBoqItem({
        kind: isSum ? 'sum' : (mark === 'GROUP' ? 'group' : (mark === 'LINE' ? 'line' : undefined)),
        no: unquoteFormula(cell(r, 'no')), desc: unquoteFormula(cell(r, 'desc')), unit: unquoteFormula(cell(r, 'unit')),
        qty: number(cell(r, 'qty')), rate: number(cell(r, 'rate')), done: number(cell(r, 'done'))
      });
      if (it) items.push(it); else skipped++;
    });
    return { items: mapList(items, function (x) { return x; }, 3000), skipped: skipped };
  }

  /* ---------- BoQ from an Excel sheet (rows of cell values) ----------
     Finds the header row (Description + Qty + Rate), then types every row:
       qty and rate filled          -> item
       "Total carried to summary"   -> sum
       "A. Substructure"            -> group title
       "2. Concrete work"           -> summary line
       other text-only rows         -> plain row
       GRAND TOTAL / VAT rows       -> left out (the app works them out)
     Returns null when the sheet has no BoQ header. */
  function boqFromRows(rows) {
    var head = -1, idx = null, r, c;
    function cellText(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
    for (r = 0; r < Math.min(rows.length, 60) && head < 0; r++) {
      var cur = { no: -1, desc: -1, unit: -1, qty: -1, rate: -1, cur: -1, todate: -1 };
      var nextRow = rows[r + 1] || [], usedNext = false;
      (rows[r] || []).concat(new Array(Math.max(0, nextRow.length - (rows[r] || []).length))).forEach(function (h, pos) {
        h = cellText(h);
        if (!h && cellText((rows[r] || [])[1]) && !/^\d/.test(cellText(nextRow[pos]))) { h = cellText(nextRow[pos]); if (h) usedNext = true; }   // a header split over two rows ("Rate" above, "Contract quantity" below)
        if (!h) return;
        var QTY = '(qty|qnty|qu[a-z]{0,3}nti?ty)';   // also the typos seen in real sheets: Quntity, Quantty
        if (/^(d[ei]s[a-z]{0,3}ript[a-z]*|descr|particulars|work description|item description)/i.test(h)) { if (cur.desc < 0) cur.desc = pos; }
        else if (/^(unit|uom|u\/m)\.?$/i.test(h)) { if (cur.unit < 0) cur.unit = pos; }
        else if (new RegExp('^(to\\s*date|cumulative|up\\s*to\\s*date)\\s+' + QTY + '\\.?$', 'i').test(h)) { if (cur.todate < 0) cur.todate = pos; }
        else if (new RegExp('^(current|this\\s+(month|period|bill)|executed|done)\\s+' + QTY + '\\.?$', 'i').test(h)) { if (cur.cur < 0) cur.cur = pos; }
        else if (new RegExp('^(total\\s+|contract\\s+|bill\\s+|original\\s+)?' + QTY + '\\.?$', 'i').test(h)) { if (cur.qty < 0) cur.qty = pos; }
        else if (/^(unit |contract )?(rate|price)/i.test(h)) { if (cur.rate < 0) cur.rate = pos; }
        else if (/^(bill\s+|item\s+)?(item( no\.?)?|no\.?|ref\.?|code|s\/n|sn|#)$/i.test(h)) { if (cur.no < 0) cur.no = pos; }
      });
      if (cur.desc >= 0 && cur.qty >= 0 && (cur.rate >= 0 || cur.unit >= 0)) { head = r + (usedNext ? 1 : 0); idx = cur; }   // an unpriced BoQ has no rate column
    }
    if (head < 0) return null;
    if (idx.no < 0 && idx.desc > 0) idx.no = idx.desc - 1;
    var doneCol = idx.todate >= 0 ? idx.todate : idx.cur;
    function num(v) {
      if (typeof v === 'number') return isFinite(v) ? v : 0;
      var n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
      return isFinite(n) ? n : 0;
    }
    var items = [], counts = { item: 0, row: 0, line: 0, group: 0, sum: 0 }, skipped = 0, withDone = 0, lastUnit = '', lastNo = '';
    for (r = head + 1; r < rows.length; r++) {
      var row = rows[r] || [];
      var rawDesc = String(row[idx.desc] == null ? '' : row[idx.desc]);
      var two = /^\s*[A-Z]\s*[.)]\s+\S[^\n]*?(?:\n|\s{4,})\s*\d{1,2}\s*[.)]\s*\S/.exec(rawDesc);
      if (two && !(num(row[idx.qty]) > 0)) {   // "A. Substructure" and "1. Excavation" in one cell
        var parts = rawDesc.trim().split(/\n+|\s{4,}/);
        var g = sanitizeBoqItem({ kind: 'group', desc: cellText(parts[0]) }), ln = sanitizeBoqItem({ kind: 'line', desc: cellText(parts.slice(1).join(' ')) });
        if (g && ln) { counts.group++; counts.line++; items.push({ item: g, type: 'group' }, { item: ln, type: 'line' }); continue; }
      }
      var desc = cellText(row[idx.desc]), no = idx.no >= 0 ? cellText(row[idx.no]) : '';
      var unit = idx.unit >= 0 ? cellText(row[idx.unit]) : '';
      if (/^(["\u201c\u201d\u2033\u3003']{1,2}|do\.?|ditto)$/i.test(unit)) unit = lastUnit;   // a ditto mark: the unit of the line above
      if (unit) lastUnit = unit;
      var qty = num(row[idx.qty]), rate = num(row[idx.rate]);
      if (!desc && !no) continue;
      if (!desc) { desc = no; no = ''; }
      var low = desc.toLowerCase();
      if (/_{3,}|^(name|signature|date)\s*:|^(contractor|site\s+supervisor|supervisor|approved\s+by|prepared\s+by|checked\s+by|client|consultant)\s*(\/.*)?$/.test(low) && !(qty > 0 && rate > 0)) continue;   // signature block under the table
      var it = null, kind;
      if (/carried\s+to\s+summary|^(sub\s*-?\s*)?total\s+(to\s+)?summary/.test(low)) {
        kind = 'sum'; it = { kind: 'sum', desc: desc.replace(/\.{2,}.*$/, '').replace(/[:.\s]+$/, '') };
      } else if (/^(grand\s+total|total\b|sub\s*-?\s*total|vat\b|\d+\s*%\s*vat|contingenc)/.test(low) && !(qty > 0 && rate > 0)) {
        skipped++; continue;
      } else if (qty > 0 && rate > 0) {
        kind = 'item'; it = { no: no, desc: desc, unit: unit, qty: qty, rate: rate, done: doneCol >= 0 ? Math.max(0, num(row[doneCol])) : 0 };
        if (it.done > 0) withDone++;
      } else if (!no && !unit && /^[A-Z]\s*[.)]\s+\S/.test(desc)) {
        kind = 'group'; it = { kind: 'group', desc: desc };
      } else if (/^\d{1,2}\s*\.?$/.test(no) && !unit && !(qty > 0) && !(rate > 0)) {
        kind = 'line'; it = { kind: 'line', desc: no.replace(/\.$/, '') + '. ' + desc };
      } else if (!no && !unit && /^\d{1,2}\s*[.)]\s*\S/.test(desc) && !/^\d{1,2}\s*[.)]\s*\d/.test(desc)) {
        kind = 'line'; it = { kind: 'line', desc: desc };
      } else {
        kind = 'row'; it = { no: no, desc: desc, unit: unit, qty: qty, rate: rate };
      }
      var clean = sanitizeBoqItem(it);
      if (!clean) { skipped++; continue; }
      if (!clean.no && !isItemRow(clean)) lastNo = '';
      else if (/\d/.test(clean.no || '')) { clean.no = fullNo(lastNo, clean.no); lastNo = clean.no; }
      counts[kind]++;
      items.push({ item: clean, type: kind, row: r + 1 });   // row = the sheet row, so a take-off can point back to it
    }
    return { items: items.slice(0, 3000), counts: counts, skipped: skipped, headerRow: head + 1, withDone: withDone, hasDoneCol: doneCol >= 0 };
  }

  /* Calculator: + - * / (also x, ×, ÷, −), brackets, decimals, unary minus, and "%" after a number. NaN when it does not make sense. */
  function calcEval(text) {
    var src = String(text == null ? '' : text).replace(/×|x|X/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/,/g, '').replace(/\s+/g, '');
    var i = 0;
    if (!src || src.length > 200 || /[^0-9+\-*\/().%]/.test(src)) return NaN;
    function num() {
      var m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
      if (!m) return NaN;
      i += m[1].length;
      var v = parseFloat(m[1]);
      while (src.charAt(i) === '%') { v = v / 100; i++; }
      return v;
    }
    function factor() {
      var c = src.charAt(i);
      if (c === '-') { i++; return -factor(); }
      if (c === '+') { i++; return factor(); }
      if (c === '(') {
        i++;
        var v = expr();
        if (src.charAt(i) !== ')') return NaN;
        i++;
        while (src.charAt(i) === '%') { v = v / 100; i++; }
        return v;
      }
      return num();
    }
    function term() {
      var v = factor();
      while (i < src.length && (src.charAt(i) === '*' || src.charAt(i) === '/')) {
        var op = src.charAt(i++), r = factor();
        v = op === '*' ? v * r : v / r;
      }
      return v;
    }
    function expr() {
      var v = term();
      while (i < src.length && (src.charAt(i) === '+' || src.charAt(i) === '-')) {
        var op = src.charAt(i++), r = term();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    var out = expr();
    if (i !== src.length || !isFinite(out)) return NaN;
    return Math.round(out * 1e8) / 1e8;
  }


  /* ---------- cost control per BoQ section ---------- */


  /* ---------- reminders: snooze / hide, and the phone notification plan ---------- */
  function reminderKey(r) { return r.kind + ':' + r.projectId + ':' + r.id; }
  /* map: key -> 'hide' (until restored) or a date (hidden until that day). */
  function reminderHidden(map, key, today) {
    var v = map && map[key];
    return v === 'hide' || (isDate(v) && v > today);
  }
  /* What to notify about over the next days: a summary at 08:00 each day that has urgent items,
     and up to 3 single notifications at 09:00 for items that fall due that day. */
  function notifyPlan(state, today, days, map) {
    var out = [];
    for (var i = 0; i < days; i++) {
      var d = addDaysStr(today, i);
      var list = reminders(state, d, 3).filter(function (r) { return !reminderHidden(map, reminderKey(r), d); });
      var urgent = list.filter(function (r) { return r.level === 'overdue' || r.level === 'soon'; });
      if (urgent.length) {
        out.push({ date: d, time: '08:00', kind: 'summary', n: urgent.length,
          overdue: urgent.filter(function (r) { return r.level === 'overdue'; }).length, items: urgent.slice(0, 3) });
      }
      list.filter(function (r) { return r.due === d; }).slice(0, 3).forEach(function (r) { out.push({ date: d, time: '09:00', kind: 'due', item: r }); });
    }
    return out;
  }

  /* ---------- search ---------- */
  function searchAll(state, query, limit) {
    var q = String(query || '').trim().toLowerCase(), max = limit || 8, out = { certs: [], boq: [] };
    if (q.length < 2) return out;
    function has() { for (var i = 0; i < arguments.length; i++) if (String(arguments[i] == null ? '' : arguments[i]).toLowerCase().indexOf(q) >= 0) return true; return false; }
    state.projects.forEach(function (p) {
      p.certs.forEach(function (c) { if (out.certs.length < max && has(c.no, c.title, c.date, c.gross)) out.certs.push({ projectId: p.id, project: p.name, cert: c }); });
      p.boq.forEach(function (i) { if (out.boq.length < max && has(i.no, i.desc)) out.boq.push({ projectId: p.id, project: p.name, item: i }); });
    });
    return out;
  }

  function addMonthsStr(date, n) {
    var d = new Date(date + 'T00:00:00Z'), day = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    var last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  }
  function addDaysStr(date, n) {
    var d = new Date(date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  /* Money expected from clients. Certificates: expected = approval date + payment days (submitted: + approval days too).
     `horizon` = days ahead that count as "coming". */
  function cashForecast(state, today, horizon) {
    horizon = horizon || 30;
    var end = addDaysStr(today, horizon), inc = [];
    state.projects.forEach(function (p) {
      p.certs.forEach(function (c) {
        var cc = certCalc(p, c), st = certStatus(c, cc);
        if (cc.balance <= 0 || st === 'paid') return;
        var exp = '';
        if (st === 'approved' && c.approvedDate) exp = addDaysStr(c.approvedDate, p.payDays || CERT_PAY_DAYS);
        else if (st === 'submitted' && c.sentDate) exp = addDaysStr(c.sentDate, (p.approveDays || CERT_APPROVE_DAYS) + (p.payDays || CERT_PAY_DAYS));
        inc.push({ projectId: p.id, project: p.name, id: c.id, who: c.no, status: st, amount: cc.balance, date: exp, overdue: !!exp && exp < today, soon: !!exp && exp >= today && exp <= end });
      });
    });
    function by(a, b) { return (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : b.amount - a.amount; }
    inc.sort(by);
    function tot(list, f) { return round2(sum(list.filter(f), function (x) { return x.amount; })); }
    var t = {
      inOverdue: tot(inc, function (x) { return x.overdue; }), inSoon: tot(inc, function (x) { return x.soon; }),
      inLater: tot(inc, function (x) { return !x.overdue && !x.soon && x.date; }), inUnknown: tot(inc, function (x) { return !x.date; })
    };
    t.inAll = round2(t.inOverdue + t.inSoon + t.inLater + t.inUnknown);
    return { incoming: inc, totals: t, horizon: horizon };
  }

  return {
    addDaysStr: addDaysStr, addMonthsStr: addMonthsStr, reminderKey: reminderKey, reminderHidden: reminderHidden, notifyPlan: notifyPlan, rowsToCsv: rowsToCsv, searchAll: searchAll, sanitizeTake: sanitizeTake, sanitizeBar: sanitizeBar, 
    cashForecast: cashForecast, splitMarkup: splitMarkup, markupOf: markupOf,
    calcEval: calcEval,
    reminders: reminders,
    LANGS: LANGS, CURRENCIES: CURRENCIES, THEMES: THEMES, CALENDARS: CALENDARS, 
    cleanHist: cleanHist, trackHist: trackHist, histToWire: histToWire, histFromWire: histFromWire,
    newId: newId, todayStr: todayStr, isDate: isDate, round2: round2,
    sanitizeState: sanitizeState, defaultState: defaultState,
    sanitizeSched: sanitizeSched, sanitizeProd: sanitizeProd, sanitizePreset: sanitizePreset, sanitizePresetList: sanitizePresetList, SCHED_OFF: SCHED_OFF, sanitizeProject: sanitizeProject, sanitizeCert: sanitizeCert,
    sanitizePayment: sanitizePayment,
    hashPin: hashPin, newSalt: newSalt, validPin: validPin,
    parseCsv: parseCsv,
    certReceived: certReceived, certCalc: certCalc, advanceCalc: advanceCalc, normalizeUnit: normalizeUnit, certLabel: certLabel, retentionCalc: retentionCalc,
    projectSummary: projectSummary, projectReportCsv: projectReportCsv, 
    
    suppBlocks: suppBlocks, suppDraft: suppDraft, suppCounts: suppCounts, suppBlockValue: suppBlockValue, suppBlockAdvance: suppBlockAdvance, suppAdvance: suppAdvance, suppDays: suppDays, revisedEnd: revisedEnd, suppLayout: suppLayout, certSupp: certSupp, extraItems: extraItems, extrasToSupp: extrasToSupp, keptNewer: keptNewer, qtySnap: qtySnap, qtyChecks: qtyChecks, settleQty: settleQty, mayUnlock: mayUnlock, sanitizeSupp: sanitizeSupp, sanitizeBid: sanitizeBid, sanitizeMethodTpl: sanitizeMethodTpl,
    daysSince: daysSince, sanitizeDeal: sanitizeDeal, dealStage: dealStage, dealType: dealType, dealOpen: dealOpen, itemsOpen: itemsOpen, ratesOpen: ratesOpen, workOpen: workOpen, certOpen: certOpen, suppOf: suppOf, rowOpen: rowOpen, bidView: bidView, dealAsk: dealAsk, dealStep: dealStep, boqCheck: boqCheck, notUsed: notUsed, rateChanges: rateChanges, compareBoq: compareBoq, copyAsBid: copyAsBid,
    sanitizeBoqItem: sanitizeBoqItem, contractWithVat: contractWithVat, itemAmount: itemAmount, rateStr: rateStr, rawSum: rawSum, itemEarned: itemEarned, boqVariation: boqVariation, variationOrderNo: variationOrderNo, migrateBoq: migrateBoq, boqLineTotals: boqLineTotals, SUM_DEFAULT: SUM_DEFAULT, isLineRow: isLineRow, isItemRow: isItemRow, isGroupRow: isGroupRow, sanitizeVariation: sanitizeVariation, certVariation: certVariation, variationTotal: variationTotal, isHeading: isHeading, isSumRow: isSumRow, boqSubtotals: boqSubtotals, sanitizeBlock: sanitizeBlock, supplementaryValue: supplementaryValue, templateBlocks: templateBlocks, mergeBlocks: mergeBlocks, newBlockId: newBlockId, boqBlocks: boqBlocks,
    suggestAdvanceRecovery: suggestAdvanceRecovery, boqSummary: boqSummary, proposeCertGross: proposeCertGross, certifiedWork: certifiedWork, certCumulative: certCumulative,
    certsNewestFirst: certsNewestFirst, stampNewCert: stampNewCert, certIncludes: certIncludes, certValid: certValid, certLocked: certLocked, draftCert: draftCert, lockedSnap: lockedSnap, snapDiffers: snapDiffers, refreshDraft: refreshDraft,
    round6: round6, boqSnapshot: boqSnapshot, sortedCerts: sortedCerts, boqProgress: boqProgress, boqSections: boqSections, amountWords: amountWords,
    priceSnap: priceSnap, recordPriceHistory: recordPriceHistory, pushPreview: pushPreview, auditRates: auditRates, noteTotal: noteTotal,
    linePrice: linePrice, unitFactor: unitFactor, unitClashes: unitClashes, entryUnit: entryUnit, aliasList: aliasList, rememberName: rememberName, mergePriceLib: mergePriceLib, classDiffers: classDiffers,
    boqCsv: boqCsv, sanitizeUserTemplate: sanitizeUserTemplate, nameNow: nameNow, tplTitle: tplTitle, tplSearch: tplSearch, finder: W.finder, localOf: W.localOf, userTemplateFromBoq: userTemplateFromBoq, boqFromCsv: boqFromCsv, boqFromRows: boqFromRows, projectRecords: projectRecords, ROLES: ROLES, roleCanWrite: roleCanWrite, roleCan: roleCan, roleSeesCosts: roleSeesCosts, roleApproves: roleApproves, roleLetters: roleLetters, cleanW: cleanW, W_LETTERS: W_LETTERS, pendFromLocal: pendFromLocal, resolvePend: resolvePend, sanitizePend: sanitizePend, roleSections: roleSections, sanitizeDesign: sanitizeDesign, sanitizeAnalysis: sanitizeAnalysis, sanitizeTemplate: sanitizeTemplate, templateFromAnalysis: templateFromAnalysis, analysisFromTemplate: analysisFromTemplate, rateState: rateState, pieceArea: pieceArea, sizeArea: sizeArea, matchTemplates: matchTemplates, builtinTemplates: builtinTemplates, builtinByKey: builtinByKey, tplNames: tplNames, workFactor: workFactor, TGROUPS: TGROUPS, transportGroup: transportGroup, matFor: matFor, projectLib: projectLib, sanitizeTrans: sanitizeTrans, sanitizeOffer: sanitizeOffer, useOffer: useOffer, pricePlaces: pricePlaces, samePlace: samePlace, RENAMED: RENAMED, JOINED: JOINED, repeats: repeats, joinRepeats: joinRepeats, sizeOf: sizeOf, sizeFamilies: sizeFamilies, catOrder: catOrder, builtinGroups: builtinGroups, builtinKey: builtinKey, apuUsage: apuUsage, analysisUpdated: analysisUpdated, stampTemplate: stampTemplate, nextTemplateCode: nextTemplateCode, normUnit: normUnit, unitKey: unitKey, libSimilarity: libSimilarity, libTokens: libTokens, libWeights: libWeights, descSimilarity: descSimilarity, analysisBlocks: analysisBlocks, boqParents: boqParents, ratesOverview: ratesOverview, boqFromTemplate: boqFromTemplate, templatePicks: templatePicks, fillReferenceRates: fillReferenceRates, monthsSince: monthsSince, stalePrices: stalePrices, staleInAnalyses: staleInAnalyses, canEditPrices: canEditPrices, propagatePrice: propagatePrice, missingPrices: missingPrices, libFind: libFind, suggestLib: suggestLib, linkLines: linkLines, bulkLinks: bulkLinks, unitFit: unitFit, unitCanon: unitCanon, refreshAnalyses: refreshAnalyses, matchBlocks: matchBlocks, evalFormula: evalFormula, analysisCalc: analysisCalc, sanitizePriceLib: sanitizePriceLib, LIB_MAX: LIB_MAX, libFull: libFull, priceLibFromSheets: priceLibFromSheets, priceChanges: priceChanges, quarterDue: quarterDue, sanitizeLastImport: sanitizeLastImport, matUnitPrice: matUnitPrice, sanitizeMat: sanitizeMat, sanitizeLab: sanitizeLab, sanitizeEqp: sanitizeEqp, newDesign: newDesign, designSteps: designSteps, designProblems: designProblems, designLocked: designLocked, nextRev: nextRev, DOC_KEYS: DOC_KEYS, normRole: normRole, applyProjectRecords: applyProjectRecords, sanitizeProjSync: sanitizeProjSync, CERT_STATUSES: CERT_STATUSES, certStatus: certStatus, photoIds: photoIds,
    TRASH_DAYS: TRASH_DAYS, sanitizeTrash: sanitizeTrash, trashPhotoIds: trashPhotoIds, projectPhotoIds: projectPhotoIds, storeWithRoom: storeWithRoom, trashRestoreItem: trashRestoreItem
  };
});
