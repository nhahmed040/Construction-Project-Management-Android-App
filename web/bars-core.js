/* Bar schedule calculations (no screen code): expressions such as 10.65+12+10.6, kg per metre, weights, totals in the BoQ unit.
   CPBARC.lineKg(line) · CPBARC.totals(project) -> { itemKey: kg } · CPBARC.totalFor(project, boqItem) -> quantity in the BoQ unit */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CPBARC = factory();
})(this, function () {
  'use strict';

  /* kg per metre of a round bar; the usual table values (d² / 162, rounded) */
  var KGM = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 14: 1.208, 16: 1.578, 18: 1.998, 20: 2.466, 22: 2.984, 24: 3.552, 25: 3.853, 28: 4.834, 32: 6.313 };
  var BASE_DIAS = [6, 8, 10, 12, 14, 16, 20, 24];                    // the columns of the paper bar schedule
  var DIAS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25, 28, 32];
  function kgm(d) { d = Number(d); return KGM[d] || Math.round(d * d / 162 * 1000) / 1000; }

  /* + - * / ( ) and decimals only; anything else is not a number.  Returns NaN when it cannot be read. */
  function evalExpr(text) {
    var s = String(text == null ? '' : text).replace(/[\s,]+/g, function (m) { return m.indexOf(',') >= 0 ? '.' : ''; });
    if (!s || !/^[0-9+\-*/().×x÷]+$/.test(s)) return NaN;
    s = s.replace(/[×x]/g, '*').replace(/÷/g, '/');
    var i = 0;
    function peek() { return s.charAt(i); }
    function expr() { var v = term(); while (peek() === '+' || peek() === '-') { var o = s.charAt(i++), t = term(); v = o === '+' ? v + t : v - t; } return v; }
    function term() { var v = factor(); while (peek() === '*' || peek() === '/') { var o = s.charAt(i++), f = factor(); v = o === '*' ? v * f : v / f; } return v; }
    function factor() {
      if (peek() === '-') { i++; return -factor(); }
      if (peek() === '+') { i++; return factor(); }
      if (peek() === '(') { i++; var v = expr(); if (peek() !== ')') return NaN; i++; return v; }
      var m = /^[0-9]*\.?[0-9]+|^[0-9]+\./.exec(s.slice(i));
      if (!m) return NaN;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    var v = expr();
    return i === s.length && isFinite(v) ? v : NaN;
  }
  /* is it a calculation (needs a formula in Excel) rather than a plain number? */
  function isCalc(text) { return /[+\-*/×x÷(]/.test(String(text || '').replace(/^\s*-/, '')); }
  function excelExpr(text) { return String(text || '').replace(/\s+/g, '').replace(/,/g, '.').replace(/[×x]/g, '*').replace(/÷/g, '/'); }

  function r3(n) { return Math.round(n * 1000) / 1000; }
  /* one line: { len, each, mem, dia } -> { length, bars, total, kg } */
  function calc(b) {
    var len = evalExpr(b.len), each = evalExpr(b.each), mem = evalExpr(b.mem === '' || b.mem == null ? '1' : b.mem), dia = Number(b.dia);
    if (!(len >= 0) || !(each >= 0) || !(mem >= 0) || !(dia > 0)) return null;
    var total = each * mem, length = len * total;
    return { len: len, each: each, mem: mem, bars: total, length: length, kg: length * kgm(dia) };
  }
  function lineKg(b) { var c = calc(b); return c ? c.kg : Number(b && b.kg) || 0; }

  /* BoQ unit -> multiplier from kg (null when the unit is not a weight) */
  function unitFactor(unit) {
    var u = String(unit || '').trim().toLowerCase().replace(/[\s._-]/g, '');
    if (/^(kg|kgs|kilogram|kilograms)$/.test(u)) return 1;
    if (/^(t|ton|tons|tonne|tonnes|mt)$/.test(u)) return 0.001;
    if (/^(qt|qtl|qtls|quintal|quintals|qtal)$/.test(u)) return 0.01;
    return null;
  }
  function itemKey(it) { return String(it.id || it.no || it.desc); }

  /* ---- steel items of the BoQ: the part of the building (the heading above, such as "A. Substructure") and the diameter in the text ---- */
  /* diameter from the BoQ text: "a. Ø8mm plain bars", "c.Ø10mm", "d. Ø12mm", "12mm"; only the number is used */
  function diaOf(desc) {
    var t = String(desc || ''), m = /[Øø⌀ΦφÖö]\s*\(?\s*(\d{1,2})(?!\d)/.exec(t) || /(?:^|[^\d.,])(\d{1,2})\s*mm\b/i.exec(t) || /\b(?:dia(?:meter)?|d)\s*[.=:]?\s*(\d{1,2})(?!\d)/i.exec(t);
    var d = m ? Number(m[1]) : 0;
    return d >= 5 && d <= 50 ? d : 0;
  }
  function isHead(it) { return it && it.kind !== 'sum' && !(Number(it.qty) > 0) && !(Number(it.rate) > 0); }
  /* a heading that starts a part of the building: "A. Substructure", "B. Super structure" */
  function partHead(it) {
    var t = ((it.no ? it.no + ' ' : '') + String(it.desc || '')).replace(/\s+/g, ' ').trim();
    if (/^(sub|super)\s*-?\s*structure\b/i.test(t)) return t;
    return /^[A-Z]\s*[.)]\s*\S/.test(t) ? t : '';
  }
  function partLabel(t) { return String(t || '').replace(/^[A-Z]\s*[.)]\s*/, '').replace(/\s+/g, ' ').trim(); }
  function partKey(t) { return partLabel(t).toLowerCase(); }
  function isSub(l) { return /^sub\s*-?\s*structure/i.test(l); }
  function isSup(l) { return /^super\s*-?\s*structure|^sup\s*-?\s*str/i.test(l); }
  function shortName(label) { return isSub(label) ? 'Sub-Str' : isSup(label) ? 'Sup Str' : ''; }
  function titleOf(label) { return isSub(label) ? 'SUB STRUCTURE BAR SCHEDULE' : isSup(label) ? 'SUPER STRUCTURE BAR SCHEDULE' : label ? label.toUpperCase().slice(0, 60) + ' BAR SCHEDULE' : 'BAR SCHEDULE'; }
  function isSteel(it) { return it && !isHead(it) && it.kind !== 'sum' && unitFactor(it.unit) != null && diaOf(it.desc) > 0; }
  /* index of the BoQ: steel items with their part and diameter; parts in BoQ order */
  function index(p) {
    var cur = '', parts = [], seen = {}, items = [], byKey = {}, byPD = {};
    ((p && p.boq) || []).forEach(function (it) {
      if (!it) return;
      if (isHead(it)) { var h = partHead(it); if (h) cur = h; return; }
      if (!isSteel(it)) return;
      var k = itemKey(it), pk = partKey(cur), d = diaOf(it.desc);
      var e = { item: it, key: k, part: pk, label: partLabel(cur), dia: d };
      items.push(e); byKey[k] = e;
      if (!byPD[pk + '|' + d]) byPD[pk + '|' + d] = e;
      if (!seen[pk]) { seen[pk] = 1; parts.push({ key: pk, label: partLabel(cur) }); }
    });
    return { items: items, byKey: byKey, byPD: byPD, parts: parts };
  }
  /* part of a bar line: its own, else the part of the BoQ item it was saved against (older lines) */
  function partOfLine(ix, r) { if (r && typeof r.part === 'string') return r.part; var e = r && ix.byKey[String(r.itemId)]; return e ? e.part : ''; }
  /* the BoQ item that receives a bar line: the item of its part with its diameter (the part's items of other lines when the diameter is missing: none) */
  function itemOfLine(ix, r) {
    if (r && typeof r.part === 'string') return ix.byPD[r.part + '|' + Math.round(Number(r.dia))] || null;
    return (r && ix.byKey[String(r.itemId)]) || null;
  }
  function keyOfLine(ix, r) { var e = itemOfLine(ix, r); return e ? e.key : ''; }

  function totals(p, recs) {
    var m = Object.create(null), ix = index(p);
    (recs || (p && p.bars) || []).forEach(function (b) {
      if (!b) return; var k = keyOfLine(ix, b); if (!k) return;
      m[k] = (m[k] || 0) + (Number(b.kg) || 0);
    });
    return m;
  }
  /* quantity of a BoQ item in its own unit (kg when the unit is not a weight) */
  function totalFor(p, it) {
    if (!it) return 0;
    var kg = totals(p)[itemKey(it)] || 0, f = unitFactor(it.unit);
    return kg * (f == null ? 1 : f);
  }
  function round(n, d) { var f = Math.pow(10, d == null ? 6 : d); return Math.round(n * f) / f; }

  /* payments: the periods between certificates, by date.  [{ key, label, from (exclusive), to (inclusive, '' = open) }]; 'all' is not a period. */
  /* payments: "open" = current lines (not in any certificate yet), then each certificate, newest first.  n = number of lines. */
  function payments(p) {
    var list = ((p && p.certs) || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id; }), valid = {}, cnt = {}, open = 0;
    list.forEach(function (c) { valid[c.id] = 1; });
    ((p && p.takeoff) || []).concat((p && p.bars) || []).forEach(function (r) { if (r && valid[r.cert]) cnt[r.cert] = (cnt[r.cert] || 0) + 1; else open++; });
    var out = [{ key: 'open', label: 'Current – not in a certificate yet (' + open + ' lines)', open: true, valid: valid, n: open }];
    list.forEach(function (c) { var n = cnt[c.id] || 0; out.push({ key: 'c' + c.id, certId: c.id, n: n, label: (c.final ? 'Final' : c.no ? 'Payment ' + c.no : 'Payment ' + c.date) + (c.date ? ' (' + c.date + ')' : '') + ' – ' + n + ' lines' }); });
    return out;
  }
  function inPayment(r, pay) {
    if (!pay) return true;
    return pay.open ? !(r && pay.valid[r.cert]) : !!r && r.cert === pay.certId;
  }
  /* the certificate a line is locked into, or null */
  function certOf(p, r) {
    var c = r && r.cert, list = (p && p.certs) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === c) return list[i];
    return null;
  }
  function certName(c) { return c.final ? 'Final' : c.no ? 'Payment ' + c.no : 'Payment ' + c.date; }
  function defaultPay(pays) { return pays.length && pays[0].n > 0 ? 'open' : 'all'; }

  return { certOf: certOf, certName: certName, defaultPay: defaultPay, diaOf: diaOf, index: index, partOfLine: partOfLine, itemOfLine: itemOfLine, keyOfLine: keyOfLine, partLabel: partLabel, partKey: partKey, shortName: shortName, titleOf: titleOf, isSteel: isSteel, payments: payments, inPayment: inPayment, KGM: KGM, DIAS: DIAS, BASE_DIAS: BASE_DIAS, kgm: kgm, evalExpr: evalExpr, isCalc: isCalc, excelExpr: excelExpr, calc: calc, lineKg: lineKg,
    unitFactor: unitFactor, itemKey: itemKey, totals: totals, totalFor: totalFor, round: round, r3: r3 };
});
