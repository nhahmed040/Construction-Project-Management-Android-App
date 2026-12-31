/* Bar schedule screen: bar marks of a reinforcement BoQ item (location, bar no., shape, diameter, length, bars each, members),
   weights by diameter, shared with the team like the take-off, added to progress as kg / tonnes / quintals of the BoQ item,
   exported as the "Sub-Str" style bar schedule and into the certificate workbook. */
(function () {
  'use strict';
  var C = window.CPBARC, hooks = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  var DEC = 2;
  function fmt(n, d) { return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d }); }
  /* lengths and weights: the project's number of decimals */
  function fq(n) { return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: DEC, maximumFractionDigits: DEC }); }
    function weightUnit(u) { return C.unitFactor(u) != null; }

  function open(p, selectedKey) {
    if (!p || !Array.isArray(p.boq)) return;
    if (!Array.isArray(p.bars)) p.bars = [];
    var recs = p.bars, editing = -1;
    DEC = Number.isFinite(Number(p.decimals)) ? Math.min(4, Math.max(0, Math.round(Number(p.decimals)))) : 2;
    var ix = C.index(p), parts = ix.parts.length ? ix.parts : [{ key: '', label: '' }];
    function partName(k) { for (var i = 0; i < parts.length; i++) if (parts[i].key === k) return parts[i].label || 'Bar schedule'; return k ? k : 'Bar schedule'; }

    var ov = document.createElement('div'); ov.className = 'overlay open qtoov'; ov.setAttribute('data-noguard', '1');
    var modal = document.createElement('div'); modal.className = 'modal qtomodal barmodal';
    var diaOpts = C.DIAS.map(function (d) { return '<option value="' + d + '">ø' + d + ' mm</option>'; }).join('');
    modal.innerHTML =
      '<div class="qtobar"><button type="button" class="setback winback" aria-label="Back">←</button><div><h2>Bar schedule</h2><small>' + esc(p.name) + '</small></div><button class="bar-close">Close</button></div>' +
      '<div class="btnrow qto-top"><button class="primary bar-add">+ Add bar line</button><button class="bar-export">Export Excel</button><button class="bar-import">📥 Import Excel</button></div>' +
      '<div class="btnrow bar-progrow"><button class="bar-toprog">Add new bars to progress</button></div><p class="qto-foot bar-progmsg"></p>' +
      '<label class="bar-payrow">Show payment <select class="bar-pay"></select></label>' +
      '<div class="qtoregister"><div class="qtoregisterhead"><h3>Bar schedule register</h3><small>Weights by diameter use the standard kg per metre</small></div>' +
      '<div class="bar-sum"></div><div class="qtotablewrap"><table class="qtotable qtocompact bartable"><thead><tr><th>Location</th><th>B.No</th><th>Shape</th><th>ø</th><th>Length</th><th>Each</th><th><span class="bar-full">Members</span><span class="bar-short">Mem.</span></th><th>Bars</th><th><span class="bar-full">Total Length</span><span class="bar-short">T.Len</span></th><th>kg</th><th></th></tr></thead><tbody></tbody></table></div></div>' +
      '<p class="qto-foot">Weights are calculated from these lines. The BoQ quantities are not overwritten.</p>';
    ov.appendChild(modal); document.body.appendChild(ov);
    function q(c) { return modal.querySelector(c); }
    if (window.CPDrop) window.CPDrop.merge(modal, '.qto-top', ['.bar-progrow']);
    if (p.isDesign) { var pr = q('.bar-toprog'); if (pr && pr.parentNode) pr.parentNode.hidden = true; ['.bar-progmsg', '.bar-payrow'].forEach(function (c) { var e = q(c); if (e) e.hidden = true; }); var sm = q('.qtobar small'); if (sm) sm.textContent = p.name + ' \u00b7 Design documents'; }
    var tbody = q('tbody');
    var only = selectedKey != null && ix.byKey[String(selectedKey)] ? String(selectedKey) : '';
    function vis(r) { return !only || C.keyOfLine(ix, r) === only; }
    var onlyBar = document.createElement('div'); onlyBar.className = 'btnrow qto-only'; modal.insertBefore(onlyBar, q('.bar-payrow'));
    function drawOnly() { onlyBar.innerHTML = ''; onlyBar.hidden = !only; if (!only) return; var e = ix.byKey[only], sp = document.createElement('span'); sp.className = 'qto-foot'; sp.textContent = 'Showing only: ' + (e ? ((e.item.no ? e.item.no + ' ' : '') + e.item.desc) : 'BoQ item'); var bt = document.createElement('button'); bt.type = 'button'; bt.textContent = 'Show all items'; bt.addEventListener('click', function () { only = ''; drawOnly(); draw(); }); onlyBar.appendChild(sp); onlyBar.appendChild(bt); }
    var lastPart = parts[0].key, lastDia = '12';
    if (selectedKey != null && ix.byKey[String(selectedKey)]) { lastPart = ix.byKey[String(selectedKey)].part; lastDia = String(ix.byKey[String(selectedKey)].dia); }
    function lockOk(r) { var c = C.certOf(p, r); return !c || confirm('This line is locked into ' + C.certName(c) + '. Change it anyway?'); }
    function mayWrite() { if (hooks.canWrite && !hooks.canWrite(p)) { alert('You can view the bar schedule but not change it.'); return false; } return true; }
    function save() { try { if (hooks.onChange) hooks.onChange(p); return true; } catch (e) { alert('Could not save the bar schedule on this device.'); return false; } }
    function groupsOf(key) { var g = {}, out = []; recs.forEach(function (r) { if (C.partOfLine(ix, r) === key && r.group && !g[r.group]) { g[r.group] = 1; out.push(r.group); } }); return out; }

    var pays = C.payments(p), paySel = q('.bar-pay');
    paySel.innerHTML = '<option value="all">All payments</option>' + pays.map(function (x) { return '<option value="' + x.key + '">' + esc(x.label) + '</option>'; }).join('');
    paySel.value = C.defaultPay(pays); paySel.addEventListener('change', function () { draw(); });
    function payNow() { for (var i = 0; i < pays.length; i++) if (pays[i].key === paySel.value) return pays[i]; return null; }
    function order() {
      var pos = {}; parts.forEach(function (x, i) { pos[x.key] = i; });
      return recs.map(function (r, n) { return { r: r, ix: n }; }).filter(function (x) { return C.inPayment(x.r, payNow()) && vis(x.r); }).sort(function (a, b) {
        var ka = C.partOfLine(ix, a.r), kb = C.partOfLine(ix, b.r), pa = pos[ka] == null ? 1e6 : pos[ka], pb = pos[kb] == null ? 1e6 : pos[kb];
        return pa - pb || a.ix - b.ix;
      });
    }
    function draw() {
      /* diameter summary of every part (the lines of the shown payment) */
      var sums = {}, keys = [];
      recs.forEach(function (r) {
        if (!C.inPayment(r, payNow()) || !vis(r)) return;
        var k = C.partOfLine(ix, r), c = C.calc(r), d = Number(r.dia);
        if (!sums[k]) { sums[k] = { byDia: {}, kg: 0 }; keys.push(k); }
        var o = sums[k].byDia[d] = sums[k].byDia[d] || { len: 0, kg: 0 };
        o.len += c ? c.length : 0; o.kg += Number(r.kg) || 0; sums[k].kg += Number(r.kg) || 0;
      });
      var pos0 = {}; parts.forEach(function (x, i) { pos0[x.key] = i; });
      keys.sort(function (a, b) { return (pos0[a] == null ? 1e6 : pos0[a]) - (pos0[b] == null ? 1e6 : pos0[b]); });
      q('.bar-sum').innerHTML = keys.map(function (k) {
        var ds = Object.keys(sums[k].byDia).map(Number).sort(function (a, b) { return a - b; }), byDia = sums[k].byDia;
        function boqName(d) { var e = ix.byPD[k + '|' + d]; return e ? esc((e.item.no ? e.item.no + ' ' : '') + e.item.desc.slice(0, 18) + ' (' + e.item.unit + ')') : '<em>no BoQ item</em>'; }
        return '<table class="qtotable bar-sumtable"><thead><tr><th>' + esc(partName(k)) + '</th>' + ds.map(function (d) { return '<th>ø' + d + '</th>'; }).join('') + '<th>Total</th></tr></thead><tbody>' +
          '<tr><td>Length (m)</td>' + ds.map(function (d) { return '<td>' + fq(byDia[d].len) + '</td>'; }).join('') + '<td></td></tr>' +
          '<tr class="qto-subtotal"><td>Weight (kg)</td>' + ds.map(function (d) { return '<td>' + fq(byDia[d].kg) + '</td>'; }).join('') + '<td>' + fq(sums[k].kg) + '</td></tr>' +
          '<tr><td>BoQ item</td>' + ds.map(function (d) { return '<td><small>' + boqName(d) + '</small></td>'; }).join('') + '<td></td></tr></tbody></table>';
      }).join('');
      tbody.innerHTML = '';
      var frag = document.createDocumentFragment(), seen = {};
      order().forEach(function (x) {
        var r = x.r, ik = C.partOfLine(ix, r);
        if (!seen[ik]) {
          seen[ik] = 1;
          var h = document.createElement('tr'); h.className = 'qto-grouphead'; h.innerHTML = '<td colspan="11">' + esc(partName(ik)) + '</td>'; frag.appendChild(h);
        }
        var c = C.calc(r), tr = document.createElement('tr');
        if (window.CBDrag) window.CBDrag.mark(tr, p, r, x.ix, ik);
        tr.innerHTML = '<td>' + (r.group ? '<small><b>' + esc(r.group) + '</b></small><br>' : '') + esc(r.mark) + '<br><small>' + esc((r.date || 'no date') + (r.name ? ' · ' + r.name : '') + (r.applied ? ' · ✓ in progress ' + r.applied : '')) + '</small></td><td>' + esc(r.bno) + '</td><td>' + esc(r.shape) + '</td><td>ø' + esc(r.dia) + '</td><td>' + esc(r.len) + '</td><td>' + esc(r.each) + '</td><td>' + esc(r.mem) + '</td><td>' + (c ? fmt(c.bars) : '') + '</td><td class="qto-q">' + (c ? fq(c.length) : '') + '</td><td class="qto-q">' + fq(r.kg) + '</td><td class="qto-act"><button type="button" data-edit="' + x.ix + '" aria-label="Edit bar line">✎</button><button type="button" data-del="' + x.ix + '" aria-label="Delete bar line">×</button></td>';
        frag.appendChild(tr);
      });
      tbody.appendChild(frag);
      showPending();
    }
    function pending() { var m = Object.create(null); recs.forEach(function (r) { if (!r.applied) { var k = C.keyOfLine(ix, r); if (k) m[k] = (m[k] || 0) + (Number(r.kg) || 0); } }); return m; }
    function showPending() {
      var m = pending(), n = Object.keys(m).filter(function (k) { return m[k] > 1e-9; }).length;
      q('.bar-toprog').disabled = !n || !hooks.addProgress;
      q('.bar-progmsg').textContent = n ? n + ' item(s) have bar lines not yet in progress.' : 'Every bar line is already in progress.';
    }

    /* one popup for a new bar line and for editing (index = null: new), like the take-off */
    function editor(index, below) {
      var er = index == null ? null : recs[index]; if (index != null && !er) return;
      var eo = document.createElement('div'); eo.className = 'overlay open qto-edit-overlay';
      var em = document.createElement('div'); em.className = 'modal qto-edit-modal barmodal';
      em.innerHTML =
        '<div class="qtobar"><div><h2>' + (er ? 'Edit Bar Line' : 'New Bar Line') + '</h2><small>' + (er ? 'Update the part, diameter and lengths' : 'Part of the building, diameter and lengths') + '</small></div><button type="button" class="bar-e-close">Cancel</button></div>' +
        '<div class="qtoselect"><label>Part of the building (BoQ heading)<select class="bar-e-part"></select></label></div><div class="qtodesc bar-e-desc"></div>' +
        '<div class="bar-form">' +
        '<label>Group<input class="bar-e-group" list="bar-e-groups" placeholder="Footing pad, Grade beam, Ground floor mesh"><datalist id="bar-e-groups"></datalist></label>' +
        '<label>Location / member<input class="bar-e-mark" placeholder="FP1, Axis A-C upper, stirrups"></label>' +
        '<label>B.No<input class="bar-e-bno"></label><label>Shape<input class="bar-e-shape" placeholder="straight, L, U"></label>' +
        '<label>Diameter<select class="bar-e-dia">' + diaOpts + '</select></label>' +
        '<label>Length of one bar (m)<input class="bar-e-len" inputmode="decimal" placeholder="2.4 or 10.65+12+10.6"></label>' +
        '<label>Bars each<input class="bar-e-each" inputmode="decimal" placeholder="20 or 6.8/0.2"></label>' +
        '<label>Members<input class="bar-e-mem" inputmode="decimal" value="1"></label>' +
        '<label>Date<input type="date" class="bar-e-date"></label></div>' +
        '<div class="qtocalc"><small>Total bars · length · weight</small><strong class="bar-e-result">—</strong></div>' +
        '<div class="btnrow"><button type="button" class="primary bar-e-save">' + (er ? 'Save changes' : 'Add bar line') + '</button>' + (er ? '' : '<button type="button" class="bar-e-again">Save and add another</button>') + (er ? '<button type="button" class="bar-e-below">Add below</button>' : '') + '<button type="button" class="bar-e-cancel">Cancel</button></div>';
      eo.appendChild(em); document.body.appendChild(eo);
      function e(c) { return em.querySelector(c); }
      var sel = e('.bar-e-part'), res = e('.bar-e-result');
      function f(c) { return e(c).value; }
      function set(c, v) { e(c).value = v == null ? '' : v; }
      parts.forEach(function (x, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = x.label || 'Bar schedule (no heading found)'; sel.appendChild(o); });
      var pk0 = er ? C.partOfLine(ix, er) : below ? C.partOfLine(ix, below) : lastPart; for (var i = 0; i < parts.length; i++) if (parts[i].key === pk0) sel.value = String(i);
      function partNow() { return parts[Number(sel.value)] || parts[0]; }
      function item() { var x = ix.byPD[partNow().key + '|' + Number(f('.bar-e-dia'))]; return x ? x.item : null; }
      set('.bar-e-dia', er ? String(er.dia) : below ? String(below.dia) : lastDia);
      if (below) set('.bar-e-group', below.group);
      if (er) { set('.bar-e-group', er.group); set('.bar-e-mark', er.mark); set('.bar-e-bno', er.bno); set('.bar-e-shape', er.shape); set('.bar-e-len', er.len); set('.bar-e-each', er.each); set('.bar-e-mem', er.mem); }
      set('.bar-e-date', er ? er.date || today() : today());
      function calcNow() {
        var c = C.calc({ len: f('.bar-e-len'), each: f('.bar-e-each'), mem: f('.bar-e-mem'), dia: f('.bar-e-dia') });
        res.textContent = c ? fmt(c.bars, 2) + ' bars · ' + fq(c.length) + ' m · ' + fq(c.kg) + ' kg' : '—';
        return c;
      }
      function info() {
        var it = item(), key = partNow().key;
        e('.bar-e-desc').textContent = it ? 'Goes to BoQ item: ' + (it.no ? it.no + ' ' : '') + it.desc + ' · ' + it.unit : (ix.items.length ? 'No BoQ item for ø' + f('.bar-e-dia') + ' under ' + partName(key) + '. The line is kept in the bar schedule only.' : 'No reinforcement items with a diameter (such as "a. Ø12mm") were found in the BoQ. The lines are kept in the bar schedule only.');
        e('#bar-e-groups').innerHTML = groupsOf(key).map(function (g) { return '<option value="' + esc(g) + '">'; }).join('');
      }
      ['.bar-e-len', '.bar-e-each', '.bar-e-mem'].forEach(function (c) { e(c).addEventListener('input', calcNow); });
      e('.bar-e-dia').addEventListener('change', function () { calcNow(); info(); }); sel.addEventListener('change', info);
      function close() { eo.remove(); }
      e('.bar-e-close').onclick = close; e('.bar-e-cancel').onclick = close; eo.addEventListener('click', function (ev) { if (ev.target === eo) close(); });
      function doSave() {
        var it = item(), pt = partNow(), c = calcNow();
        if (!c || !(c.kg > 0)) { alert('Enter the length, bars each and members as numbers (a sum such as 10.65+12+10.6 is fine).'); return false; }
        if (!it && ix.items.length && !confirm('The BoQ has no ø' + f('.bar-e-dia') + ' item under ' + partName(pt.key) + '. Save the line in the bar schedule anyway? Its weight will not reach the BoQ.')) return false;
        var rec = {
          itemId: it ? C.itemKey(it) : '', part: pt.key, itemNo: it ? it.no || '' : '', desc: it ? it.desc : '', boqUnit: it ? it.unit : '', group: f('.bar-e-group').trim(), mark: f('.bar-e-mark').trim(), bno: f('.bar-e-bno').trim(), shape: f('.bar-e-shape').trim(),
          dia: Number(f('.bar-e-dia')), len: f('.bar-e-len').trim(), each: f('.bar-e-each').trim(), mem: f('.bar-e-mem').trim() || '1', kg: C.round(c.kg, 4),
          date: f('.bar-e-date') || today()
        };
        if (er) {
          var prev = Object.assign({}, er);
          recs[index] = Object.assign({}, er, rec, { id: er.id, applied: er.applied, by: er.by, name: er.name, created: er.created });
          if (!save()) { recs[index] = prev; return false; }
        } else {
          Object.assign(rec, { id: hooks.newId ? hooks.newId() : Date.now(), by: hooks.me || '', name: hooks.name || '', applied: '', created: Date.now() });
          var at = below && C.partOfLine(ix, below) === pt.key ? recs.indexOf(below) : -1;
          if (at >= 0) { window.CBDrag.below(recs, at, rec); below = rec; } else recs.push(rec);
          if (!save()) { recs.splice(recs.indexOf(rec), 1); return false; }
        }
        lastPart = pt.key; lastDia = f('.bar-e-dia'); draw(); return true;
      }
      e('.bar-e-save').onclick = function () { if (doSave()) close(); };
      var bl = e('.bar-e-below'); if (bl) bl.onclick = function () { if (doSave()) { var here = recs[index]; close(); editor(null, here); } };
      var again = e('.bar-e-again');
      if (again) again.onclick = function () { if (doSave()) { eo._dirty = false; ['.bar-e-mark', '.bar-e-bno', '.bar-e-shape', '.bar-e-len', '.bar-e-each'].forEach(function (c) { set(c, ''); }); set('.bar-e-mem', '1'); calcNow(); info(); e('.bar-e-mark').focus(); } };
      calcNow(); info();
    }

    if (window.CBDrag) window.CBDrag(tbody, { can: function () { return !hooks.canWrite || hooks.canWrite(p); }, moved: function (ixs) { var undo = window.CBDrag.reorder(recs, ixs); if (!save()) { undo(); draw(); return; } var dr = window.CBDrag.draftOf(tbody, ixs); draw(); window.CBDrag.toast(function () { undo(); save(); draw(); }, dr); } });
    q('.bar-add').onclick = function () { if (mayWrite()) editor(null); };
    tbody.addEventListener('click', function (e) {
      var eb = e.target.closest('[data-edit]'), db = e.target.closest('[data-del]');
      if (eb) { var eix = Number(eb.dataset.edit); if (recs[eix] && mayWrite() && lockOk(recs[eix])) editor(eix); return; }
      if (db) {
        var dx = Number(db.dataset.del), r = recs[dx]; if (!r || !mayWrite() || !lockOk(r)) return;
        if (!confirm('Delete this bar line?\n\n' + (r.group ? r.group + ' · ' : '') + (r.mark || '') + ' ø' + r.dia + ' · ' + fq(r.kg) + ' kg' + (r.applied ? '\n\nIt was already added to progress (' + r.applied + '). Deleting it does not change the progress.' : ''))) return;
        var removed = recs.splice(dx, 1)[0];
        if (!save()) recs.splice(dx, 0, removed);
        draw();
      }
    });

    q('.bar-toprog').onclick = function () {
      if (!mayWrite()) return;
      if (hooks.workGate && !hooks.workGate(p)) return;
      if (hooks.canProgress && !hooks.canProgress(p)) { alert('You cannot change progress.'); return; }
      var m = pending(), lines = [], txt = [];
      p.boq.forEach(function (it) {
        if (!it) return; var k = C.itemKey(it);
        if (m[k] > 1e-9) { var f = C.unitFactor(it.unit); if (f == null) f = 1; lines.push({ it: it, q: C.round(m[k] * f, 6) }); txt.push((it.no ? it.no + ' ' : '') + it.desc.slice(0, 40) + ': +' + fmt(m[k] * f, 3) + ' ' + it.unit); }
      });
      if (!lines.length) { showPending(); return; }
      if (!confirm('Add these bar weights to progress?\n\n' + txt.slice(0, 12).join('\n') + (txt.length > 12 ? '\n… and ' + (txt.length - 12) + ' more' : ''))) return;
      var day = today(), keys = {};
      lines.forEach(function (l) { l.it.done = C.round(Math.max(0, Number(l.it.done || 0) + l.q), 6); keys[C.itemKey(l.it)] = 1; });
      recs.forEach(function (r) { if (!r.applied && keys[C.keyOfLine(ix, r)]) r.applied = day; });
      if (hooks.addProgress) hooks.addProgress(p, lines.length);
      save(); draw();
    };

    q('.bar-import').onclick = function () { if (!mayWrite()) return; window.CPMIUI.open(p, function () { ix = C.index(p); draw(); var rd = window.CPQTO && window.CPQTO.hooks.redraw; if (rd) rd(); }); };
    q('.bar-export').onclick = function () {
      try {
        if (!recs.length) { alert('There are no bar lines to export. Add bar lines first.'); return; }
        if (!window.CPBARX || !window.CBXlsx) { alert('Excel export is unavailable. Reload the app and try again.'); return; }
        var wb = { sheets: window.CPBARX.sheets(p, recs).map(function (s) { s.def.sign = true; return s.def; }) };
        if (hooks.saveWorkbook) hooks.saveWorkbook('Bar-Schedule-' + (p.name || 'project').replace(/[\\/:*?"<>|]/g, '-'), wb);
      } catch (err) { console.error('Bar schedule export failed', err); alert('Excel export failed: ' + (err && err.message ? err.message : err)); }
    };
    q('.bar-close').onclick = function () { ov.remove(); };
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    drawOnly(); draw();
  }

  window.CPBARS = { hooks: hooks, open: open, totals: C.totals, totalFor: C.totalFor, itemKey: C.itemKey, weightUnit: weightUnit };
})();
