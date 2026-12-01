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

  function totals(p, recs) {
    var m = Object.create(null);
    (recs || (p && p.bars) || []).forEach(function (b) { if (b && b.itemId != null) { var k = String(b.itemId); m[k] = (m[k] || 0) + (Number(b.kg) || 0); } });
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
  function payments(p) {
    var list = ((p && p.certs) || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id; }), out = [], prev = '';
    list.forEach(function (c) { out.push({ key: 'c' + c.id, label: (c.final ? 'Final' : c.no ? 'Payment ' + c.no : 'Payment ' + c.date) + (c.date ? ' (' + c.date + ')' : ''), from: prev, to: c.date || '' }); prev = c.date || prev; });
    out.push({ key: 'open', label: 'After the last certificate', from: prev, to: '' });
    return out;
  }
  function inPayment(r, pay) {
    if (!pay) return true;
    var d = r && r.date;
    if (!d) return pay.key === 'open';
    return (!pay.from || d > pay.from) && (!pay.to || d <= pay.to);
  }

  return { payments: payments, inPayment: inPayment, KGM: KGM, DIAS: DIAS, BASE_DIAS: BASE_DIAS, kgm: kgm, evalExpr: evalExpr, isCalc: isCalc, excelExpr: excelExpr, calc: calc, lineKg: lineKg,
    unitFactor: unitFactor, itemKey: itemKey, totals: totals, totalFor: totalFor, round: round, r3: r3 };
});
