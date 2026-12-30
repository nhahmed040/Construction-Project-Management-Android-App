/* Change the order of measurement lines by dragging: press and hold on a phone, or drag with the mouse.
   A row moves only among rows with the same data-g; rows without data-ix (locked, headings) stay.
   CBDrag(tbody, { can: function () -> bool, moved: function (newOrderOfDataIx) }) */
(function () {
  'use strict';
  window.CBDrag = function (tbody, o) {
    var row = null, timer = null, on = false, x0 = 0, y0 = 0, y = 0, start = '', scroller = null, spin = null, mouse = false;
    function mates() { return Array.prototype.filter.call(tbody.children, function (r) { return r.getAttribute('data-ix') !== null && r.getAttribute('data-g') === row.getAttribute('data-g'); }); }
    function order() { return mates().map(function (r) { return Number(r.getAttribute('data-ix')); }); }
    function lift() {
      on = true; start = order().join(); row.classList.add('dragging'); document.body.classList.add('dragon');
      if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
      for (scroller = tbody.parentNode; scroller && scroller !== document.body; scroller = scroller.parentNode)
        if (scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY)) break;
      spin = setInterval(function () {   // near the top or bottom edge the list scrolls by itself
        if (!scroller) return; var b = scroller.getBoundingClientRect(), top = Math.max(b.top, 0), bot = Math.min(b.bottom, window.innerHeight);
        var d = y < top + 70 ? -12 : y > bot - 70 ? 12 : 0; if (d) { scroller.scrollTop += d; place(); }
      }, 30);
    }
    function place() {
      var m = mates(), others = m.filter(function (r) { return r !== row; }); if (!others.length) return;
      var before = null;
      for (var i = 0; i < others.length; i++) { var b = others[i].getBoundingClientRect(); if (y < b.top + b.height / 2) { before = others[i]; break; } }
      var ref = before || others[others.length - 1].nextSibling;
      if (ref !== row && ref !== row.nextSibling) tbody.insertBefore(row, ref);
    }
    function refuse(r) { window.CBDrag.message(r.getAttribute('data-why')); if (navigator.vibrate) { try { navigator.vibrate([20, 60, 20]); } catch (e) {} } }
    function down(target, x, yy, isMouse) {
      var r = target.closest && target.closest('tr[data-ix], tr[data-why]');
      if (!r || r.parentNode !== tbody || target.closest('button') || (o.can && !o.can())) return;
      row = r; x0 = x; y0 = y = yy; on = false; mouse = isMouse;
      if (!isMouse) timer = setTimeout(r.hasAttribute('data-why') ? function () { row = null; refuse(r); } : lift, 450);
    }
    function move(x, yy, e) {
      if (!row) return; y = yy;
      if (!on) {
        var far = Math.abs(x - x0) > 8 || Math.abs(yy - y0) > 8;
        if (far && mouse && row.hasAttribute('data-why')) { var r = row; row = null; refuse(r); return; }
        if (far && mouse) lift(); else { if (far) end(true); return; }   // a finger that moves before the hold is scrolling
      }
      if (e.cancelable) e.preventDefault(); place();
    }
    function end(cancel) {
      clearTimeout(timer); clearInterval(spin);
      var was = on, r = row; on = false;
      if (r) { r.classList.remove('dragging'); document.body.classList.remove('dragon'); }
      if (was && !cancel) { var now = order(); row = null; if (now.join() !== start) o.moved(now); }
      row = null;
    }
    tbody.addEventListener('touchstart', function (e) { if (e.touches.length === 1) down(e.target, e.touches[0].clientX, e.touches[0].clientY, false); }, { passive: true });
    tbody.addEventListener('touchmove', function (e) { move(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
    tbody.addEventListener('touchend', function (e) { if (on && e.cancelable) e.preventDefault(); end(false); });
    tbody.addEventListener('touchcancel', function () { end(true); });
    tbody.addEventListener('contextmenu', function (e) { if (row) e.preventDefault(); });
    tbody.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || row) return; down(e.target, e.clientX, e.clientY, true); if (!row) return;
      function mm(ev) { move(ev.clientX, ev.clientY, ev); }
      function mu() { document.removeEventListener('mousemove', mm); document.removeEventListener('mouseup', mu); end(false); }
      document.addEventListener('mousemove', mm); document.addEventListener('mouseup', mu);
    });
  };
  /* the order key of a line: its own place number, else its id (so new lines come last) */
  function key(r) { return isFinite(r.seq) && r.seq !== undefined ? Number(r.seq) : Number(r.id) || 0; }
  /* put the dragged lines into their new order, in the list itself and in the key that survives a sync.  Returns a function that undoes it. */
  window.CBDrag.reorder = function (list, ixs) {
    var slots = ixs.slice().sort(function (a, b) { return a - b; }), was = slots.map(function (i) { return list[i]; }), seqs = was.map(function (r) { return r.seq; });
    var keys = was.map(key).sort(function (a, b) { return a - b; });
    for (var i = 1; i < keys.length; i++) if (keys[i] <= keys[i - 1]) keys[i] = keys[i - 1] + 0.001;
    var next = ixs.map(function (i) { return list[i]; });
    slots.forEach(function (s, n) { list[s] = next[n]; next[n].seq = keys[n]; });
    return function () { was.forEach(function (r, n) { if (seqs[n] === undefined) delete r.seq; else r.seq = seqs[n]; list[slots[n]] = r; }); };
  };
  /* a new line directly under line `at` */
  window.CBDrag.below = function (list, at, rec) {
    var a = key(list[at]), later = list.map(key).filter(function (k) { return k > a; });
    rec.seq = later.length ? (a + Math.min.apply(null, later)) / 2 : a + 0.5;
    list.splice(at + 1, 0, rec);
  };
  /* may this line be moved?  Lines of a draft certificate may (nothing is signed yet); once it is submitted they keep their place. */
  window.CBDrag.mark = function (tr, p, r, ix, group) {
    var C = window.CPBARC, L = window.CBLogic, c = C && C.certOf(p, r), st = c && L ? L.certStatus(c, L.certCalc(p, c)) : '';
    if (c && st !== 'draft') { tr.setAttribute('data-why', C.certName(c) + ' is ' + st + '. Its lines cannot be moved.'); return; }
    tr.setAttribute('data-ix', ix); tr.setAttribute('data-g', group); if (c) tr.setAttribute('data-draft', C.certName(c));
  };
  window.CBDrag.message = function (text, label, action) {
    var old = document.querySelector('.dragtoast'); if (old) old.parentNode.removeChild(old);
    var d = document.createElement('div'); d.className = 'dragtoast'; d.setAttribute('role', 'alert'); d.textContent = text;
    if (action) { var b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = function () { d.parentNode.removeChild(d); action(); }; d.appendChild(b); }
    document.body.appendChild(d); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 5000);
  };
  window.CBDrag.toast = function (undo, draft) {
    window.CBDrag.message(draft ? 'Moved. ' + draft + ' is still a draft.' : 'Moved', 'Undo', undo);
  };
  /* the draft certificate a moved line belongs to, if any */
  window.CBDrag.draftOf = function (tbody, ixs) {
    for (var i = 0; i < ixs.length; i++) { var r = tbody.querySelector('tr[data-ix="' + ixs[i] + '"]'); if (r && r.getAttribute('data-draft')) return r.getAttribute('data-draft'); }
    return '';
  };
})();
