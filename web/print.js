/* Builds printable HTML for payment certificates and project statements.
   Pure functions: no DOM access. Every dynamic value is escaped. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBPrint = factory();
})(this, function () {
  'use strict';

  function certLabelP(c) { return c && c.final ? 'IPC - Final' : (c && c.no) || ''; }

  /* quantities as the project's decimals (0-4, default 2) say; trailing zeros are kept so columns line up */
  var QD = 2;
  function setDec(project) { var d = Number(project && project.decimals); QD = isFinite(d) ? Math.min(4, Math.max(0, Math.round(d))) : 2; }
  function qf(n) { var x = Number(n); return isFinite(x) ? x.toLocaleString('en-US', { minimumFractionDigits: QD, maximumFractionDigits: QD }) : String(n == null ? '' : n); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var CSS = [
    '@page { size: A4; margin: 14mm; }',
    '* { box-sizing: border-box; }',
    'body { font-family: "Noto Sans Ethiopic", "Segoe UI", Roboto, Arial, sans-serif; color: #111; font-size: 11pt; line-height: 1.35; margin: 0; }',
    'h1 { font-size: 17pt; margin: 0 0 2pt; }',
    'h2 { font-size: 12pt; margin: 14pt 0 4pt; border-bottom: 1px solid #999; padding-bottom: 2pt; }',
    '.sub { color: #444; margin: 0 0 8pt; }',
    'table { width: 100%; border-collapse: collapse; margin: 4pt 0; }',
    'tr { page-break-inside: avoid; }',
    'thead { display: table-header-group; }',
    'th, td { padding: 3pt 5pt; border-bottom: 1px solid #ddd; text-align: left; vertical-align: top; }',
    'th { background: #f0f0f0; font-size: 10pt; }',
    'td.n, th.n { text-align: right; white-space: nowrap; }',
    'tr.total td { font-weight: bold; border-top: 2px solid #111; border-bottom: 2px solid #111; }',
    'tr.head td { font-weight: bold; background: #f7f7f7; }',
    'tr.grp td, tr.lin td, tr.sumr td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
    'tr.grp td { font-weight: bold; text-align: center; text-transform: uppercase; background: #bdd7ee; color: #1f3864; }',
    'tr.lin td { font-weight: bold; background: #e8f1fa; }',
    'tr.sumr td { font-weight: bold; background: #f2f2f2; border-top: 1px solid #111; }',
    'tr.sumr td.r { text-align: right; }',
    'tr.note td { font-weight: bold; }',
    '.meta td { border: 0; padding: 1pt 5pt 1pt 0; }',
    '.meta td:first-child { color: #444; width: 32%; }',
    '.sign { display: flex; gap: 24pt; margin-top: 36pt; }',
    '.sign div { flex: 1; border-top: 1px solid #111; padding-top: 3pt; font-size: 10pt; }',
    '.note { color: #555; font-size: 9pt; margin-top: 8pt; }',
    'table.wrap, table.wrap > tbody > tr > td, table.wrap > tfoot > tr > td { border: 0; padding: 0; } table.wrap { width: 100%; } .wf { height: 9mm; }',
    '.sigfix { position: fixed; left: 0; right: 0; bottom: 0; display: flex; justify-content: space-between; font-size: 6pt; white-space: nowrap; }',
    '.pb { page-break-before: always; }'
  ].join('\n');

  function page(title, lang, body) {
    return '<!doctype html><html lang="' + esc(lang || 'en') + '"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title) + '</title>' +
      '<style>' + CSS + '</style></head><body>' + body + '</body></html>';
  }

  function metaRows(pairs) {
    var h = '<table class="meta">';
    pairs.forEach(function (p) {
      if (p[1] == null || p[1] === '') return;
      h += '<tr><td>' + esc(p[0]) + '</td><td>' + esc(p[1]) + '</td></tr>';
    });
    return h + '</table>';
  }

  function row(label, value, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + esc(label) + '</td><td class="n">' + esc(value) + '</td></tr>';
  }

  function signatures(d) {
    var cn = d.project && d.project.contractor ? ' – ' + d.project.contractor : '';
    return '<div class="sign"><div>' + esc(d.t('contractor') + cn) + '<br>' + esc(d.t('signature')) +
      '</div><div>' + esc(d.t('consultant')) + '<br>' + esc(d.t('signature')) + '</div></div>';
  }

  /* d: { t, money, lang, project, cert, calc, seq:{previous,cumulative}, boq:[items]|null, date, itemAmount, itemEarned, isHeading } */
  function certificateHtml(d) {
    var p = d.project, c = d.cert, k = d.calc, t = d.t, m = d.money; setDec(d.project);
    var fd = d.fmt || function (x) { return x; };
    var title = t('cert_title') + ' ' + (certLabelP(c) || '');
    var h = '<h1>' + esc(title) + '</h1><p class="sub">' + esc(p.name) + '</p>';
    h += metaRows([
      [t('client_name'), p.client], [t('contractor_name'), p.contractor], [t('location'), p.location], [t('date'), fd(c.date)],
      [t('contract_sum'), m(p.contractSum)], [t('prepared'), fd(d.date)]
    ]);

    h += '<h2>' + esc(t('valuation')) + '</h2><table>';
    h += row(t('prev_certified'), m(d.seq.previous));
    if (k.variation > 0) {
      h += row(t('work_excl_var'), m(k.work));
      h += row('+ ' + t('variation_orders'), m(k.variation));
    }
    h += row(t('gross'), m(k.gross));
    if (k.variationOrder > 0) h += row('   ' + t('of_which') + ' ' + t('variation_order_n', { n: d.varNo }), m(k.variationOrder));
    h += row(t('cum_certified'), m(d.seq.cumulative), 'head');
    h += row('+ ' + t('vat_amt') + ' (' + p.vat + '%)', m(k.vat));
    h += row(t('work_incl_vat'), m(k.gross + k.vat), 'head');
    h += row('− ' + t('retention_amt') + ' (' + p.retention + '%)', m(k.retention));
    h += row('− ' + t('advance_recovery'), m(k.advanceRecovery));
    if (k.penalty > 0) h += row('− ' + t('penalty'), m(k.penalty));
    h += row(t('payable'), m(k.payable), 'total');
    h += '</table>';
    h += '<p class="note">' + esc(t('cert_formula')) + '</p>';
    if (k.variationOrder > 0) {
      var vh = t('variation_order_n', { n: d.varNo });
      h += '<h2>' + esc(vh) + '</h2><table><thead><tr><th>' + esc(t('item_desc')) + '</th><th>' + esc(t('unit')) + '</th><th class="n">' + esc(t('contract_qty')) +
        '</th><th class="n">' + esc(t('executed_qty')) + '</th><th class="n">' + esc(t('exceed_qty')) + '</th><th class="n">' + esc(t('rate')) + '</th><th class="n">' + esc(t('amount')) + '</th></tr></thead><tbody>';
      (d.varRows || []).forEach(function (r) {
        h += '<tr><td>' + esc(r.item.desc) + '</td><td>' + esc(r.item.unit) + '</td><td class="n">' + esc(r.contractQty) + '</td><td class="n">' + esc(r.executed) +
          '</td><td class="n">' + esc(r.exceed) + '</td><td class="n">' + esc(d.rateStr ? d.rateStr(r.rate) : m(r.rate)) + '</td><td class="n">' + esc(m(r.amount)) + '</td></tr>';
      });
      (c.variations || []).forEach(function (v) {
        h += '<tr><td>' + esc(v.desc) + '</td><td>' + esc(v.unit) + '</td><td class="n">0</td><td class="n">' + esc(qf(v.qty)) + '</td><td class="n">' + esc(qf(v.qty)) +
          '</td><td class="n">' + esc(d.rateStr ? d.rateStr(v.rate) : m(v.rate)) + '</td><td class="n">' + esc(m(d.itemAmount(v))) + '</td></tr>';
      });
      h += '<tr class="total"><td colspan="6">' + esc(vh) + '</td><td class="n">' + esc(m(k.variationOrder)) + '</td></tr></tbody></table>';
    }

    if (d.boq && d.boq.length) {
      h += '<h2 class="pb">' + esc(t('work_done')) + '</h2><table><thead><tr><th>' + esc(t('item_no')) + '</th><th>' + esc(t('item_desc')) +
        '</th><th>' + esc(t('unit')) + '</th><th class="n">' + esc(t('qty')) + '</th><th class="n">' + esc(t('rate')) +
        '</th><th class="n">' + esc(t('done_to_date')) + '</th><th class="n">' + esc(t('amount')) + '</th></tr></thead><tbody>';
      var total = 0, earned = 0, runA = 0, runE = 0;
      var kind = function (i) { return i.kind || ''; };
      // value of each Summary line = the next total below it
      var linkA = {}, linkE = {}, openIdx = -1, ra = 0, re = 0;
      d.boq.forEach(function (i, k) {
        if (kind(i) === 'line') { openIdx = k; linkA[k] = 0; linkE[k] = 0; }
        else if (kind(i) === 'group') openIdx = -1;
        else if (kind(i) === 'sum') { if (openIdx >= 0) { linkA[openIdx] = ra; linkE[openIdx] = re; } ra = 0; re = 0; openIdx = -1; }
        else if (!d.isHeading(i)) { ra += i.qty * i.rate; re += i.done * i.rate; }
      });
      d.boq.forEach(function (i, k) {
        if (kind(i) === 'group') {
          h += '<tr class="grp"><td colspan="7">' + esc(i.desc) + '</td></tr>';
          return;
        }
        if (kind(i) === 'line') {
          h += '<tr class="lin"><td></td><td colspan="5">' + esc(i.desc) + ' — ' + esc(m(linkA[k] || 0)) + '</td><td class="n">' + esc(m(linkE[k] || 0)) + '</td></tr>';
          return;
        }
        if (kind(i) === 'sum') {
          h += '<tr class="sumr"><td></td><td colspan="5" class="r">' + esc(i.desc) + ': ' + esc(m(runA)) + '</td><td class="n">' + esc(m(runE)) + '</td></tr>';
          runA = 0; runE = 0;
          return;
        }
        if (d.isHeading(i)) {
          h += '<tr class="note"><td>' + esc(i.no) + '</td><td colspan="6">' + esc(i.desc) + '</td></tr>';
          return;
        }
        total += i.qty * i.rate;
        earned += i.done * i.rate;
        runA += i.qty * i.rate; runE += i.done * i.rate;
        h += '<tr><td>' + esc(i.no) + '</td><td>' + esc(i.desc) + '</td><td>' + esc(i.unit) + '</td><td class="n">' + esc(qf(i.qty)) +
          '</td><td class="n">' + esc(d.rateStr ? d.rateStr(i.rate) : m(i.rate)) + '</td><td class="n">' + esc(qf(i.done)) + '</td><td class="n">' + esc(m(d.itemEarned(i))) + '</td></tr>';
      });
      h += '<tr class="total"><td colspan="6">' + esc(t('work_value')) + ' / ' + esc(t('boq_total')) + ': ' + esc(m(total)) + '</td><td class="n">' + esc(m(earned)) + '</td></tr></tbody></table>';
    }
    h += signatures(d);
    return page(title, d.lang, h);
  }

  /* Advance payment certificate: d = { t, money, lang, project, calc (L.advanceCalc), date, fmt } */
  function advanceHtml(d) {
    var p = d.project, k = d.calc, t = d.t, m = d.money, fd = d.fmt || function (x) { return x; setDec(d.project); };
    var h = '<h1>' + esc(t('adv_cert_title')) + '</h1><p class="sub">' + esc(p.name) + '</p>';
    h += metaRows([[t('client_name'), p.client], [t('contractor_name'), p.contractor], [t('location'), p.location], [t('contract_sum'), m(p.contractSum)], [t('prepared'), fd(d.date)]]);
    h += '<table>';
    h += row(t('adv_before_vat') + ' (' + p.advancePct + '%)', m(k.base));
    h += row('+ ' + t('vat_amt') + ' (' + p.vat + '%)', m(k.vat));
    h += row(t('payable'), m(k.payable), 'total');
    h += '</table><h2>' + esc(t('pay_to_contractor')) + '</h2><table>';
    h += row('− ' + t('wht_amt') + ' (' + p.wht + '%)', m(k.wht));
    h += row('− ' + t('vat_wht_amt') + ' (' + p.vatWhtPct + '% ' + t('of_vat') + ')', m(k.vatWht));
    h += row(t('cash_due'), m(k.cashDue), 'total');
    h += '</table>';
    h += signatures(d);
    return page(t('adv_cert_title'), d.lang, h);
  }

  /* Retention release certificate: d = { t, money, lang, project, calc (L.retentionCalc), date, fmt } */
  function retentionHtml(d) {
    var p = d.project, k = d.calc, t = d.t, m = d.money, fd = d.fmt || function (x) { return x; setDec(d.project); };
    var h = '<h1>' + esc(t('ret_cert_title')) + '</h1><p class="sub">' + esc(p.name) + '</p>';
    h += metaRows([[t('client_name'), p.client], [t('contractor_name'), p.contractor], [t('location'), p.location], [t('practical_completion'), p.completionDate ? fd(p.completionDate) : '-'], [t('defects_end'), p.defectsEnd ? fd(p.defectsEnd) : '-'], [t('prepared'), fd(d.date)]]);
    h += '<table>';
    h += row(t('ret_work_part'), m(k.base));
    h += row('+ ' + t('vat_amt') + ' (' + p.vat + '%)', m(k.vat));
    h += row(t('payable'), m(k.payable), 'total');
    h += '</table><h2>' + esc(t('pay_to_contractor')) + '</h2><table>';
    h += row('− ' + t('wht_amt') + ' (' + p.wht + '%)', m(k.wht));
    h += row('− ' + t('vat_wht_amt') + ' (' + p.vatWhtPct + '% ' + t('of_vat') + ')', m(k.vatWht));
    h += row(t('cash_due'), m(k.cashDue), 'total');
    h += '</table>';
    h += signatures(d);
    return page(t('ret_cert_title'), d.lang, h);
  }

  /* d: { t, money, lang, project, summary, codes:[...], codeLabel(c), suppliers:[{supplier,balance}], date, certCalcs:[{cert,calc}], wages } */
  function statementHtml(d) {
    var p = d.project, s = d.summary, t = d.t, m = d.money; setDec(d.project);
    var fd = d.fmt || function (x) { return x; };
    var title = t('statement_title') + ' – ' + p.name;
    var h = '<h1>' + esc(t('statement_title')) + '</h1><p class="sub">' + esc(p.name) + '</p>';
    h += metaRows([
      [t('client_name'), p.client], [t('contractor_name'), p.contractor], [t('location'), p.location],
      [t('start_date'), fd(p.startDate)], [t('end_date'), fd(p.endDate)], [t('prepared'), fd(d.date)]
    ]);

    h += '<h2>' + esc(t('client_section')) + '</h2><table>';
    h += row(t('contract_sum'), m(s.contractSum));
    h += row(t('certified'), m(s.certified) + ' (' + s.pctComplete + '%)');
    if (s.boqTotal > 0) h += row(t('physical_pct'), s.physicalPct + '% (' + m(s.boqEarned) + ' / ' + m(s.boqTotal) + ')');
    h += row(t('retention_held'), m(s.retentionHeld));
    h += row(t('advance_balance'), m(s.advanceBalance));
    h += row(t('received'), m(s.received));
    h += row(t('due_from_client'), m(s.clientOutstanding), 'total');
    h += '</table>';

    if (d.certCalcs.length) {
      h += '<h2>' + esc(t('client')) + ' – ' + esc(t('cert_title')) + '</h2><table><tr><th>' + esc(t('cert_no')) + '</th><th>' + esc(t('date')) +
        '</th><th class="n">' + esc(t('gross')) + '</th><th class="n">' + esc(t('payable')) + '</th><th class="n">' + esc(t('received')) +
        '</th><th class="n">' + esc(t('balance_due')) + '</th></tr>';
      d.certCalcs.forEach(function (x) {
        h += '<tr><td>' + esc(certLabelP(x.cert)) + '</td><td>' + esc(fd(x.cert.date)) + '</td><td class="n">' + esc(m(x.calc.gross)) + '</td><td class="n">' +
          esc(m(x.calc.payable)) + '</td><td class="n">' + esc(m(x.calc.received)) + '</td><td class="n">' + esc(m(x.calc.balance)) + '</td></tr>';
      });
      h += '</table>';
    }

    h += '<h2>' + esc(t('cost_section')) + '</h2><table><tr><th>' + esc(t('cost_code')) + '</th><th class="n">' + esc(t('budget')) +
      '</th><th class="n">' + esc(t('actual_cost')) + '</th><th class="n">' + esc(t('remaining')) + '</th></tr>';
    d.codes.forEach(function (c) {
      var b = p.budgets[c] || 0, a = s.costByCode[c];
      if (!b && !a) return;
      h += '<tr><td>' + esc(d.codeLabel(c)) + '</td><td class="n">' + esc(b ? m(b) : '') + '</td><td class="n">' + esc(m(a)) + '</td><td class="n">' +
        esc(b ? m(Math.round((b - a) * 100) / 100) : '') + '</td></tr>';
    });
    var hasBudget = s.budgetTotal > 0;
    h += '<tr class="total"><td>' + esc(hasBudget ? t('budget_total') : t('actual_cost')) + '</td><td class="n">' + esc(hasBudget ? m(s.budgetTotal) : '') +
      '</td><td class="n">' + esc(m(s.costTotal)) + '</td><td class="n">' + esc(hasBudget ? m(s.budgetRemaining) : '') + '</td></tr></table>';

    h += '<h2>' + esc(t('owed')) + '</h2><table>';
    if (!d.suppliers.length && !(s.wagesUnpaid > 0)) h += '<tr><td>' + esc(t('no_data')) + '</td><td></td></tr>';
    d.suppliers.forEach(function (x) { h += row(x.supplier || t('uncategorized'), m(x.balance)); });
    if (s.wagesUnpaid > 0) h += row(t('unpaid_wages'), m(s.wagesUnpaid));
    h += row(t('owed'), m(s.owed), 'total');
    h += '</table>';
    h += '<p class="note">' + esc(t('margin')) + ': ' + esc(m(s.margin)) + '</p>';
    h += signatures(d);
    return page(title, d.lang, h);
  }

  /* Cash report for a date range: totals, groups and the entry list. */
  function reportHtml(d) {
    var h = '<h1>' + esc(d.title) + '</h1><p class="sub">' + esc(d.periodLabel) + '</p>';
    h += metaRows([[d.t('prepared'), d.date], [d.t('books'), d.scopeLabel]]);
    h += '<table><tr class="total"><td>' + esc(d.t('cash_in')) + '</td><td class="n">' + esc(d.money(d.totals.cashIn)) + '</td></tr>' +
      '<tr class="total"><td>' + esc(d.t('cash_out')) + '</td><td class="n">' + esc(d.money(d.totals.cashOut)) + '</td></tr>' +
      '<tr class="total"><td>' + esc(d.t('balance')) + '</td><td class="n">' + esc(d.money(d.totals.balance)) + '</td></tr></table>';
    d.groups.forEach(function (g) {
      if (!g.rows.length) return;
      h += '<h2>' + esc(g.title) + '</h2><table><thead><tr><th></th><th class="n">' + esc(d.t('cash_in')) + '</th><th class="n">' + esc(d.t('cash_out')) + '</th><th class="n">' + esc(d.t('net')) + '</th></tr></thead><tbody>';
      g.rows.forEach(function (r) {
        h += '<tr><td>' + esc(r[0]) + '</td><td class="n">' + esc(d.money(r[1])) + '</td><td class="n">' + esc(d.money(r[2])) + '</td><td class="n">' + esc(d.money(r[3])) + '</td></tr>';
      });
      h += '</tbody></table>';
    });
    h += '<h2>' + esc(d.t('entries')) + '</h2><table><thead><tr><th>' + esc(d.t('date')) + '</th><th>' + esc(d.t('category')) + ' / ' + esc(d.t('contact')) + '</th><th class="n">' + esc(d.t('cash_in')) + '</th><th class="n">' + esc(d.t('cash_out')) + '</th></tr></thead><tbody>';
    d.entries.forEach(function (e) {
      var sub = [e.party, e.mode ? d.t('mode_' + e.mode) : '', e.by, e.note].filter(Boolean).join(' · ');
      h += '<tr><td>' + esc(d.fmt(e.date)) + '</td><td>' + esc(e.category || '') + (sub ? '<br><span class="note">' + esc(sub) + '</span>' : '') + '</td>' +
        '<td class="n">' + (e.type === 'in' ? esc(d.money(e.amount)) : '') + '</td><td class="n">' + (e.type === 'out' ? esc(d.money(e.amount)) : '') + '</td></tr>';
    });
    h += '</tbody></table>';
    return page(d.title, d.lang, h);
  }

  /* generic printable table: statements and diary reports */
  function tableHtml(d) {
    var h = '<h1>' + esc(d.title) + '</h1>';
    if (d.sub) h += '<p class="sub">' + esc(d.sub) + '</p>';
    if (d.meta) h += metaRows(d.meta);
    (d.blocks || []).forEach(function (b) {
      if (b.title) h += '<h2>' + esc(b.title) + '</h2>';
      h += '<table><thead><tr>' + b.head.map(function (c) { return '<th' + (c.n ? ' class="n"' : '') + '>' + esc(c.h) + '</th>'; }).join('') + '</tr></thead><tbody>';
      b.rows.forEach(function (r) {
        h += '<tr>' + r.map(function (v, i) { return '<td' + (b.head[i] && b.head[i].n ? ' class="n"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>';
      });
      h += '</tbody></table>';
      if (b.totals) { h += '<table>'; b.totals.forEach(function (r) { h += row(r[0], r[1], r[2] || ''); }); h += '</table>'; }
    });
    if (d.note) h += '<p class="note">' + esc(d.note) + '</p>';
    if (d.sign && !(typeof window !== 'undefined' && window.CBSignOn === false)) {
      // the signature line at the foot of every printed page: a fixed line, and an empty table footer that keeps the text clear of it
      var g = ['Prepared', 'Checked', 'Approved'].map(function (x) { return '<span>' + x + ' By :- _____________ Signature :- ______ Date :- ___</span>'; }).join('');
      h = '<table class="wrap"><tbody><tr><td>' + h + '</td></tr></tbody><tfoot><tr><td class="wf"></td></tr></tfoot></table><div class="sigfix">' + g + '</div>';
    }
    return page(d.title, d.lang, h);
  }


  /* unit rate analysis sheets: one block per BoQ item (materials, labour, equipment, direct cost, overhead, profit, total) */
  function analysisHtml(d) {
    var L = d.labels, m = d.money, h = '<h1>' + esc(d.title) + '</h1>';
    if (d.sub) h += '<p class="sub">' + esc(d.sub) + '</p>';
    if (d.meta) h += metaRows(d.meta);
    function tbl(head, rows, foot) {
      var s = '<table class="anl"><thead><tr>' + head.map(function (c) { return '<th' + (c.n ? ' class="n"' : '') + '>' + esc(c.h) + '</th>'; }).join('') + '</tr></thead><tbody>';
      rows.forEach(function (r) { s += '<tr>' + r.map(function (v, i) { return '<td' + (head[i] && head[i].n ? ' class="n"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>'; });
      if (foot) s += '<tr class="ft"><td colspan="' + (head.length - 1) + '">' + esc(foot[0]) + '</td><td class="n">' + esc(foot[1]) + '</td></tr>';
      return s + '</tbody></table>';
    }
    function q(x) { return String(Math.round(x * 1e4) / 1e4); }
    d.items.forEach(function (x) {
      var an = x.an, c = x.calc;
      h += '<div class="an"><h2>' + esc((x.no ? x.no + '  ' : '') + x.desc) + '</h2>';
      h += '<p class="sub">' + esc(L.unit + ': ' + x.unit + ' · ' + L.output + ': ' + q(an.output) + ' ' + x.unit + ' · ' + L.rate + ': ' + m(x.rate)) + '</p>';
      if (an.mats.length) h += tbl([{ h: 'a) ' + L.mat }, { h: L.unit }, { h: L.qty, n: 1 }, { h: L.price, n: 1 }, { h: L.amount, n: 1 }], an.mats.map(function (r) { return [r.desc, r.unit, q(r.qty), m(r.price), m(r.qty * r.price)]; }), [L.sub_a, m(c.a)]);
      if (an.labs.length) h += tbl([{ h: 'b) ' + L.lab }, { h: L.no, n: 1 }, { h: 'UF', n: 1 }, { h: L.wage, n: 1 }, { h: L.daily, n: 1 }], an.labs.map(function (r) { return [r.trade, q(r.no), q(r.uf), m(r.wage), m(r.no * r.uf * r.wage)]; }), [L.sub_b + ' (' + m(c.labDaily) + ' / ' + q(an.output) + ')', m(c.b)]);
      if (an.eqps.length) h += tbl([{ h: 'c) ' + L.eqp }, { h: L.no, n: 1 }, { h: 'UF', n: 1 }, { h: L.rental, n: 1 }, { h: L.daily, n: 1 }], an.eqps.map(function (r) { return [r.name, q(r.no), q(r.uf), m(r.rental), m(r.no * r.uf * r.rental)]; }), [L.sub_c + ' (' + m(c.eqpDaily) + ' / ' + q(an.output) + ')', m(c.c)]);
      h += '<table class="anl sum"><tbody>' + row(L.direct, m(c.direct), '') + row(L.oh + ' ' + (an.overhead * 100) + '%', m(c.oh), '') + row(L.pf + ' ' + (an.profit * 100) + '%', m(c.pf), '') + row(L.total, m(c.total), 'b') + '</tbody></table></div>';
    });
    if (d.sign && !(typeof window !== 'undefined' && window.CBSignOn === false)) {
      var g = ['Prepared', 'Checked', 'Approved'].map(function (z) { return '<span>' + z + ' By :- _____________ Signature :- ______ Date :- ___</span>'; }).join('');
      h = '<table class="wrap"><tbody><tr><td>' + h + '</td></tr></tbody><tfoot><tr><td class="wf"></td></tr></tfoot></table><div class="sigfix">' + g + '</div>';
    }
    return pageHtml(d.title, d.lang, h, '.an{page-break-inside:avoid;margin:0 0 14px}.anl{width:100%;border-collapse:collapse;margin:4px 0}.anl th,.anl td{font-size:10px;padding:2px 4px;border-bottom:1px solid #ddd}.anl .ft td{font-weight:700;border-top:1px solid #999}.anl.sum{width:60%;margin-left:40%}');
  }

  function pageHtml(title, lang, body, css) { return page(title, lang, body).replace('</style>', (css || '') + '</style>'); }

  return { esc: esc, analysisHtml: analysisHtml, pageHtml: pageHtml, certificateHtml: certificateHtml, advanceHtml: advanceHtml, retentionHtml: retentionHtml, statementHtml: statementHtml, reportHtml: reportHtml, tableHtml: tableHtml };
});
