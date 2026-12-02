/* Bar schedule screen: bar marks of a reinforcement BoQ item (location, bar no., shape, diameter, length, bars each, members),
   weights by diameter, shared with the team like the take-off, added to progress as kg / tonnes / quintals of the BoQ item,
   exported as the "Sub-Str" style bar schedule and into the certificate workbook. */
(function () {
  'use strict';
  var C = window.CPBARC, hooks = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function fmt(n, d) { return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d }); }
    function weightUnit(u) { return C.unitFactor(u) != null; }

  function open(p, selectedKey) {
    if (!p || !Array.isArray(p.boq)) return;
    if (!Array.isArray(p.bars)) p.bars = [];
    var recs = p.bars, editing = -1;
    var ix = C.index(p), parts = ix.parts.length ? ix.parts : [{ key: '', label: '' }];
    function partName(k) { for (var i = 0; i < parts.length; i++) if (parts[i].key === k) return parts[i].label || 'Bar schedule'; return k ? k : 'Bar schedule'; }

    var ov = document.createElement('div'); ov.className = 'overlay open qtoov';
    var modal = document.createElement('div'); modal.className = 'modal qtomodal barmodal';
    var diaOpts = C.DIAS.map(function (d) { return '<option value="' + d + '">ø' + d + ' mm</option>'; }).join('');
    modal.innerHTML =
      '<div class="qtobar"><div><h2>Bar schedule</h2><small>' + esc(p.name) + '</small></div><button class="bar-close">Close</button></div>' +
      '<div class="qtoselect"><label>Part of the building (BoQ heading)<select class="bar-item"></select></label></div><div class="qtodesc bar-desc"></div>' +
      '<div class="bar-form">' +
      '<label>Group<input class="bar-group" list="bar-groups" placeholder="Footing pad, Grade beam, Ground floor mesh"><datalist id="bar-groups"></datalist></label>' +
      '<label>Location / member<input class="bar-mark" placeholder="FP1, Axis A-C upper, stirrups"></label>' +
      '<label>B.No<input class="bar-bno"></label><label>Shape<input class="bar-shape" placeholder="straight, L, U"></label>' +
      '<label>Diameter<select class="bar-dia">' + diaOpts + '</select></label>' +
      '<label>Length of one bar (m)<input class="bar-len" inputmode="decimal" placeholder="2.4 or 10.65+12+10.6"></label>' +
      '<label>Bars each<input class="bar-each" inputmode="decimal" placeholder="20 or 6.8/0.2"></label>' +
      '<label>Members<input class="bar-mem" inputmode="decimal" value="1"></label>' +
      '<label>Date<input type="date" class="bar-date"></label></div>' +
      '<div class="qtocalc"><small class="bar-calcline">Total bars · length · weight</small><strong class="bar-result">—</strong></div>' +
      '<div class="btnrow"><button class="primary bar-add">Add bar line</button><button class="bar-cancel" hidden>Cancel edit</button><button class="bar-export">Export Excel</button></div>' +
      '<div class="btnrow"><button class="bar-toprog">Add new bars to progress</button></div><p class="qto-foot bar-progmsg"></p>' +
      '<label class="bar-payrow">Show payment <select class="bar-pay"></select></label>' +
      '<div class="qtoregister"><div class="qtoregisterhead"><h3>Bar schedule register</h3><small>Weights by diameter use the standard kg per metre</small></div>' +
      '<div class="bar-sum"></div><div class="qtotablewrap"><table class="qtotable"><thead><tr><th>Location</th><th>B.No</th><th>Shape</th><th>ø</th><th>Length</th><th>Each</th><th>Members</th><th>Bars</th><th>kg</th><th>Entry</th><th></th></tr></thead><tbody></tbody></table></div></div>' +
      '<p class="qto-foot">Weights are calculated from these lines. The BoQ quantities are not overwritten.</p>';
    ov.appendChild(modal); document.body.appendChild(ov);
    function q(c) { return modal.querySelector(c); }
    var sel = q('.bar-item'), desc = q('.bar-desc'), res = q('.bar-result'), tbody = q('tbody'), dateIn = q('.bar-date');
    dateIn.value = today();
    parts.forEach(function (x, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = x.label || 'Bar schedule (no heading found)'; sel.appendChild(o); });
    if (selectedKey != null && ix.byKey[String(selectedKey)]) {
      var se = ix.byKey[String(selectedKey)];
      for (var i = 0; i < parts.length; i++) if (parts[i].key === se.part) sel.value = String(i);
      q('.bar-dia').value = String(se.dia);
    }
    function partNow() { return parts[Number(sel.value)] || parts[0]; }
    /* the BoQ item that receives the selected diameter of the selected part */
    function item() { var e = ix.byPD[partNow().key + '|' + Number(field('.bar-dia'))]; return e ? e.item : null; }
    function mayWrite() { if (hooks.canWrite && !hooks.canWrite(p)) { alert('You can view the bar schedule but not change it.'); return false; } return true; }
    function save() { try { if (hooks.onChange) hooks.onChange(p); return true; } catch (e) { alert('Could not save the bar schedule on this device.'); return false; } }
    function field(c) { return q(c).value; }
    function setField(c, v) { q(c).value = v == null ? '' : v; }

    function groupsOf(key) { var g = {}, out = []; recs.forEach(function (r) { if (C.partOfLine(ix, r) === key && r.group && !g[r.group]) { g[r.group] = 1; out.push(r.group); } }); return out; }
    function calcNow() {
      var c = C.calc({ len: field('.bar-len'), each: field('.bar-each'), mem: field('.bar-mem'), dia: field('.bar-dia') });
      res.dataset.kg = c ? String(c.kg) : '';
      res.textContent = c ? fmt(c.bars, 2) + ' bars · ' + fmt(c.length, 2) + ' m · ' + fmt(c.kg, 2) + ' kg' : '—';
      return c;
    }
    ['.bar-len', '.bar-each', '.bar-mem'].forEach(function (c) { q(c).addEventListener('input', calcNow); });
    q('.bar-dia').addEventListener('change', function () { calcNow(); draw(); });

    var pays = C.payments(p), paySel = q('.bar-pay');
    paySel.innerHTML = '<option value="all">All payments</option>' + pays.map(function (x) { return '<option value="' + x.key + '">' + esc(x.label) + '</option>'; }).join('');
    paySel.value = 'open'; paySel.addEventListener('change', function () { draw(); });
    function payNow() { for (var i = 0; i < pays.length; i++) if (pays[i].key === paySel.value) return pays[i]; return null; }
    function order() {
      var pos = {}; parts.forEach(function (x, i) { pos[x.key] = i; });
      return recs.map(function (r, n) { return { r: r, ix: n }; }).filter(function (x) { return C.inPayment(x.r, payNow()); }).sort(function (a, b) {
        var ka = C.partOfLine(ix, a.r), kb = C.partOfLine(ix, b.r), pa = pos[ka] == null ? 1e6 : pos[ka], pb = pos[kb] == null ? 1e6 : pos[kb];
        return pa - pb || a.ix - b.ix;
      });
    }
    function draw() {
      var key = partNow().key, it = item();
      desc.textContent = it ? 'Goes to BoQ item: ' + (it.no ? it.no + ' ' : '') + it.desc + ' · ' + it.unit : (ix.items.length ? 'No BoQ item for ø' + field('.bar-dia') + ' under ' + partName(key) + '. The line is kept in the bar schedule only.' : 'No reinforcement items with a diameter (such as "a. Ø12mm") were found in the BoQ. The lines are kept in the bar schedule only.');
      var dl = q('#bar-groups'); dl.innerHTML = groupsOf(key).map(function (g) { return '<option value="' + esc(g) + '">'; }).join('');
      /* diameter summary of the selected item */
      var byDia = {}, kgAll = 0;
      recs.forEach(function (r) { if (C.partOfLine(ix, r) === key && C.inPayment(r, payNow())) { var c = C.calc(r); var d = Number(r.dia); byDia[d] = byDia[d] || { len: 0, kg: 0 }; byDia[d].len += c ? c.length : 0; byDia[d].kg += Number(r.kg) || 0; kgAll += Number(r.kg) || 0; } });
      var ds = Object.keys(byDia).map(Number).sort(function (a, b) { return a - b; });
      function boqName(d) { var e = ix.byPD[key + '|' + d]; return e ? esc((e.item.no ? e.item.no + ' ' : '') + e.item.desc.slice(0, 18) + ' (' + e.item.unit + ')') : '<em>no BoQ item</em>'; }
      q('.bar-sum').innerHTML = ds.length ? '<table class="qtotable bar-sumtable"><thead><tr><th>ø</th>' + ds.map(function (d) { return '<th>ø' + d + '</th>'; }).join('') + '<th>Total</th></tr></thead><tbody>' +
        '<tr><td>Length (m)</td>' + ds.map(function (d) { return '<td>' + fmt(byDia[d].len) + '</td>'; }).join('') + '<td></td></tr>' +
        '<tr><td>kg/m</td>' + ds.map(function (d) { return '<td>' + C.kgm(d) + '</td>'; }).join('') + '<td></td></tr>' +
        '<tr class="qto-subtotal"><td>Weight (kg)</td>' + ds.map(function (d) { return '<td>' + fmt(byDia[d].kg) + '</td>'; }).join('') + '<td>' + fmt(kgAll) + ' kg</td></tr>' +
        '<tr><td>BoQ item</td>' + ds.map(function (d) { return '<td><small>' + boqName(d) + '</small></td>'; }).join('') + '<td></td></tr></tbody></table>' : '';
      tbody.innerHTML = '';
      var frag = document.createDocumentFragment(), seen = {};
      order().forEach(function (x) {
        var r = x.r, ik = C.partOfLine(ix, r);
        if (!seen[ik]) {
          seen[ik] = 1;
          var h = document.createElement('tr'); h.className = 'qto-grouphead'; h.innerHTML = '<td colspan="11">' + esc(partName(ik)) + '</td>'; frag.appendChild(h);
        }
        var c = C.calc(r), tr = document.createElement('tr');
        tr.innerHTML = '<td>' + (r.group ? '<small>' + esc(r.group) + '</small><br>' : '') + esc(r.mark) + '</td><td>' + esc(r.bno) + '</td><td>' + esc(r.shape) + '</td><td>ø' + esc(r.dia) + '</td><td>' + esc(r.len) + '</td><td>' + esc(r.each) + '</td><td>' + esc(r.mem) + '</td><td>' + (c ? fmt(c.bars) : '') + '</td><td>' + fmt(r.kg) + '</td><td><small>' + esc((r.date || 'no date') + (r.name ? ' · ' + r.name : '') + (r.applied ? ' · ✓ in progress ' + r.applied : '')) + '</small></td><td><button type="button" data-edit="' + x.ix + '">Edit</button> <button type="button" data-del="' + x.ix + '">×</button></td>';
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
    function reset() {
      editing = -1; q('.bar-add').textContent = 'Add bar line'; q('.bar-cancel').hidden = true;
      ['.bar-mark', '.bar-bno', '.bar-shape', '.bar-len', '.bar-each'].forEach(function (c) { setField(c, ''); });
      setField('.bar-mem', '1'); calcNow();
    }
    q('.bar-cancel').onclick = reset;
    sel.addEventListener('change', function () { draw(); });

    q('.bar-add').onclick = function () {
      if (!mayWrite()) return;
      var it = item(), pt = partNow();
      var c = calcNow(); if (!c || !(c.kg > 0)) { alert('Enter the length, bars each and members as numbers (a sum such as 10.65+12+10.6 is fine).'); return; }
      if (!it && ix.items.length && !confirm('The BoQ has no ø' + field('.bar-dia') + ' item under ' + partName(pt.key) + '. Save the line in the bar schedule anyway? Its weight will not reach the BoQ.')) return;
      var rec = {
        itemId: it ? C.itemKey(it) : '', part: pt.key, itemNo: it ? it.no || '' : '', desc: it ? it.desc : '', boqUnit: it ? it.unit : '', group: field('.bar-group').trim(), mark: field('.bar-mark').trim(), bno: field('.bar-bno').trim(), shape: field('.bar-shape').trim(),
        dia: Number(field('.bar-dia')), len: field('.bar-len').trim(), each: field('.bar-each').trim(), mem: field('.bar-mem').trim() || '1', kg: C.round(c.kg, 4),
        date: dateIn.value || today()
      };
      if (editing >= 0) {
        var old = recs[editing], prev = Object.assign({}, old);
        recs[editing] = Object.assign({}, old, rec, { id: old.id, applied: old.applied, by: old.by, name: old.name, created: old.created });
        if (!save()) { recs[editing] = prev; return; }
      } else {
        Object.assign(rec, { id: hooks.newId ? hooks.newId() : Date.now(), by: hooks.me || '', name: hooks.name || '', applied: '', created: Date.now() });
        recs.push(rec);
        if (!save()) { recs.pop(); return; }
      }
      var keepGroup = field('.bar-group'); reset(); setField('.bar-group', keepGroup); draw();
    };

    tbody.addEventListener('click', function (e) {
      var eb = e.target.closest('[data-edit]'), db = e.target.closest('[data-del]');
      if (eb) {
        var eix = Number(eb.dataset.edit), r = recs[eix]; if (!r || !mayWrite()) return;
        var pk = C.partOfLine(ix, r); for (var i = 0; i < parts.length; i++) if (parts[i].key === pk) sel.value = String(i);
        editing = eix; q('.bar-add').textContent = 'Save changes'; q('.bar-cancel').hidden = false;
        setField('.bar-group', r.group); setField('.bar-mark', r.mark); setField('.bar-bno', r.bno); setField('.bar-shape', r.shape); setField('.bar-dia', String(r.dia));
        setField('.bar-len', r.len); setField('.bar-each', r.each); setField('.bar-mem', r.mem); setField('.bar-date', r.date || today()); calcNow(); draw();
        return;
      }
      if (db) {
        var dx = Number(db.dataset.del); if (!recs[dx] || !mayWrite()) return;
        if (recs[dx].applied && !confirm('This line was already added to progress (' + recs[dx].applied + '). Deleting it does not change the progress. Delete anyway?')) return;
        var removed = recs.splice(dx, 1)[0];
        if (!save()) recs.splice(dx, 0, removed);
        if (editing === dx) reset();
        draw();
      }
    });

    q('.bar-toprog').onclick = function () {
      if (!mayWrite()) return;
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

    q('.bar-export').onclick = function () {
      try {
        if (!recs.length) { alert('There are no bar lines to export. Add bar lines first.'); return; }
        if (!window.CPBARX || !window.CBXlsx) { alert('Excel export is unavailable. Reload the app and try again.'); return; }
        var wb = { sheets: window.CPBARX.sheets(p, recs).map(function (s) { return s.def; }) };
        if (hooks.saveWorkbook) hooks.saveWorkbook('Bar-Schedule-' + (p.name || 'project').replace(/[\\/:*?"<>|]/g, '-'), wb);
      } catch (err) { console.error('Bar schedule export failed', err); alert('Excel export failed: ' + (err && err.message ? err.message : err)); }
    };
    q('.bar-close').onclick = function () { ov.remove(); };
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    calcNow(); draw();
  }

  window.CPBARS = { hooks: hooks, open: open, totals: C.totals, totalFor: C.totalFor, itemKey: C.itemKey, weightUnit: weightUnit };
})();
