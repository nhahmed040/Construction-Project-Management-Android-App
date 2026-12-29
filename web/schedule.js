/* Construction schedule logic: task dates, manpower, equipment, cash flow, payments, Gantt rows and
   import from the contractor's schedule workbook (Task / Manpower / Equipment / Cash Flow sheets).
   Pure functions, no DOM access, so it can be tested in Node.

   Tasks are the project's BoQ rows. Per task the project keeps p.sched.tasks[id] = { dur, start, par, mp, eq, split }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'), require('./norms.js'), require('./norms-national.js'));
  else root.CBSched = factory(root.CBLogic, root.CBNorms, root.CBNationalNorms);
})(this, function (L, NORMS, NAT) {
  'use strict';

  var DAY = 86400000;
  var r2 = L.round2;

  /* ---------- dates and working days ---------- */
  function toDays(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : null;
  }
  function fromDays(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
  function dow(n) { return ((n + 4) % 7 + 7) % 7; } // 0 = Sunday (1970-01-01 was a Thursday)
  function offMap(s) {
    var o = {}, h = {}, any = false;
    ((s && s.off) || [0]).forEach(function (d) { o[d] = true; });
    ((s && s.hol) || []).forEach(function (x) {   // holidays and other days nobody works: { from, to, name }
      var a = toDays(x.from), b = toDays(x.to || x.from);
      if (a == null || b == null) return;
      for (var d = a; d <= Math.max(a, b) && d - a < 400; d++) { h[d] = true; any = true; }
    });
    if (any) Object.defineProperty(o, 'h', { value: h, enumerable: false });
    return o;
  }
  function isOff(off, n) { return !!(off[dow(n)] || (off.h && off.h[n])); }
  /* the fixed public holidays of Ethiopia in one Gregorian year (Easter, Eid and other moving days are added by hand) */
  function holidaysEthiopia(y) {
    var leapNext = ((y + 1) % 4 === 0 && ((y + 1) % 100 !== 0 || (y + 1) % 400 === 0)), leap = (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
    function d(m, day) { return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day; }
    return [
      { from: d(1, 7), name: 'Genna (Christmas)' }, { from: d(1, leap ? 20 : 19), name: 'Timkat (Epiphany)' }, { from: d(3, 2), name: 'Victory of Adwa' },
      { from: d(5, 1), name: 'International Labour Day' }, { from: d(5, 5), name: 'Patriots\' Victory Day' }, { from: d(5, 28), name: 'Downfall of the Derg' },
      { from: d(9, leapNext ? 12 : 11), name: 'Enkutatash (New Year)' }, { from: d(9, leapNext ? 28 : 27), name: 'Meskel (Finding of the True Cross)' }
    ];
  }
  function nextWork(n, off) { var g = 0; while (isOff(off, n) && g < 400) { n += 1; g += 1; } return n; }
  /* finish day of a task: dur working days from start (a part of a day still uses that day) */
  function finishOf(start, dur, off) {
    var steps = Math.max(1, Math.ceil(dur - 1e-9)), d = nextWork(start, off);
    for (var i = 1; i < steps; i++) d = nextWork(d + 1, off);
    return d;
  }
  function workList(a, b, off) {
    var out = [];
    for (var d = a; d <= b; d++) if (!isOff(off, d)) out.push(d);
    return out.length ? out : [a];
  }
  /* rows of a list with a heading row in front of each block (sub-project): its name, working days, start and finish.
     Used by the exports and the generator preview so blocks show there like on the schedule screen. */
  function withBlocks(sc, list, blocksOf) {
    var bl = blocksOf || sc.blocks;
    if (!bl || !bl.length) return list;
    var byB = {}; bl.forEach(function (b) { byB[b.id] = b; });
    var out = [], last = null;
    list.forEach(function (r) {
      var b = r.blk && byB[r.blk];
      if (b && r.blk !== last) {
        out.push({ id: 'blk:' + b.id, block: true, blk: b.id, n: '', no: '', desc: '▣ ' + b.name, unit: '', qty: 0, rate: 0, amount: b.total || 0, earned: 0, level: 0, depth: 0, head: true, kind: 'group', preds: [], succs: [],
          sd: b.sd, fd: b.fd, start: b.start || '', finish: b.finish || '', dur: b.sd != null ? workCount(b.sd, b.fd, sc.off) : 0 });
      }
      last = r.blk || '';
      out.push(r);
    });
    return out;
  }
  function workCount(a, b, off) { return workList(a, b, off).length; }

  function prevWork(n, off) { var g = 0; while (isOff(off, n) && g < 400) { n -= 1; g += 1; } return n; }
  /* move n working days from a day (n may be negative or 0) */
  function addWork(d, n, off) {
    if (!n) return nextWork(d, off);
    var step = n > 0 ? 1 : -1, k = Math.abs(n);
    d = step > 0 ? nextWork(d, off) : prevWork(d, off);
    for (var i = 0; i < k; i++) { d += step; d = step > 0 ? nextWork(d, off) : prevWork(d, off); }
    return d;
  }
  function startFromFinish(fin, dur, off) {
    var steps = Math.max(1, Math.ceil(dur - 1e-9)), d = prevWork(fin, off);
    for (var i = 1; i < steps; i++) d = prevWork(d - 1, off);
    return d;
  }
  /* working days from a to b (negative when b is before a) */
  function gapWork(a, b, off) { return b >= a ? workCount(a, b, off) - 1 : -(workCount(b, a, off) - 1); }

  /* ---------- links between tasks ----------
     A task keeps p.sched.tasks[id].pred = [{ id, type: FS|SS|FF|SF, lag }]. Lag is in working days; a negative lag is a lead (overlap).
       FS  successor starts after the predecessor finishes      SS  successor starts after the predecessor starts
       FF  successor finishes after the predecessor finishes     SF  successor finishes after the predecessor starts
     Without a pred list a task follows the BoQ order (after the previous task, or with it when `par`). */
  var LINK_TYPES = ['FS', 'SS', 'FF', 'SF'];
  /* earliest start of the successor that the link allows */
  function linkStart(type, lag, P, dur, off) {
    if (type === 'SS') return addWork(P.sd, lag, off);
    if (type === 'FF') return startFromFinish(addWork(P.fd, lag, off), dur, off);
    if (type === 'SF') return startFromFinish(addWork(P.sd, lag, off), dur, off);
    return addWork(P.fd, 1 + lag, off);
  }
  /* latest finish of the predecessor that the link allows, given the successor's late dates */
  function linkLateFinish(type, lag, S, durP, off) {
    if (type === 'SS') return finishOf(addWork(S.ls, -lag, off), durP, off);
    if (type === 'FF') return addWork(S.lf, -lag, off);
    if (type === 'SF') return finishOf(addWork(S.lf, -lag, off), durP, off);
    return addWork(S.ls, -(1 + lag), off);
  }

  /* ---------- schedule rows (BoQ order) ---------- */
  function levelOf(i) { return i.kind === 'group' ? 0 : i.kind === 'line' ? 1 : 2; }

  function compute(p) {
    var s = p.sched, off = offMap(s), rows = [];
    var projStart = toDays(s.start) != null ? toDays(s.start) : (toDays(p.startDate) != null ? toDays(p.startDate) : toDays(L.todayStr()));
    var byId = {}, prevId = null, curHead = null, lastHead = null, nest = s.nest || {};
    /* blocks (sub-projects) run side by side: each one starts its own chain on its own start date (or the project start) */
    var blockDef = {}, lastBlk = null;
    (p.blocks || []).forEach(function (b) { blockDef[b.id] = b; });
    /* tasks that are not in the BoQ stand before the first or after the last BoQ row and join the same chain */
    var ex = (s.extra || []).map(function (x) { return { id: x.id, desc: x.desc, at: x.at, qty: 0, rate: 0, done: 0, extra: true, fin: x.done, blk: '' }; });
    ex.filter(function (x) { return x.at === 'start'; }).concat(p.boq, ex.filter(function (x) { return x.at !== 'start'; })).forEach(function (i) {
      if (i.kind === 'sum') { curHead = lastHead = null; return; }
      var blkId = blockDef[i.blk] ? i.blk : '';
      if (blkId !== lastBlk && !i.extra) { if (lastBlk !== null && (p.blocks || []).length) prevId = null; lastBlk = blkId; }
      var lvl = levelOf(i), amount = lvl === 2 ? i.qty * i.rate : 0;
      if (lvl < 2 || i.extra) curHead = lastHead = null;
      var row = { blk: blkId, id: i.id, level: lvl, kind: i.kind || (amount > 0 ? 'item' : 'plain'), no: i.no || '', desc: i.desc, unit: i.unit || '', qty: i.qty, rate: i.rate, amount: amount, done: i.done || 0, dur: 0, sd: null, fd: null, start: '', finish: '', pct: 0, earned: 0 };
      if (lvl === 2) {
        var t = s.tasks[String(i.id)] || { dur: 0, mp: {}, eq: {} };
        row.task = t; row.dur = t.dur; row.earned = i.done * i.rate;
        if (i.extra) row.extra = true;
        row.pct = i.extra ? (i.fin ? 100 : 0) : i.qty > 0 ? Math.min(100, i.done / i.qty * 100) : 0;
        if (t.dur > 0) {
          row.manual = !!t.start; row.sched = true; row.preds = []; row.seq = prevId;
          byId[String(i.id)] = row; prevId = String(i.id);
        }
      }
      // the four levels: group 0, line 1, heading-type item 2, item 3 under a heading (or 2 straight under a line)
      row.depth = lvl;
      if (lvl === 2) {
        if (!i.extra && L.isHeading(i)) { row.head = true; row.children = []; row.depth = 2; curHead = lastHead = row; }
        else {
          var nv = nest[String(i.id)], par = nv === 'in' ? lastHead : nv === 'out' ? null : (curHead && (!i.no || /^[a-z]\s?[.)]?$/.test(String(i.no).trim())) ? curHead : null);
          if (par) { row.parent = par.id; row.depth = 3; par.children.push(row); }
          else if (nv !== 'in') curHead = null;
        }
      }
      rows.push(row);
    });
    rows.forEach(function (r, k) { r.n = k + 1; });   // the task ID: the row number, as in MS Project
    var ids = Object.keys(byId);
    // the links of every scheduled task (explicit list, or the BoQ order)
    ids.forEach(function (id) {
      var r = byId[id], t = r.task;
      if (Array.isArray(t.pred)) {
        t.pred.forEach(function (q) {
          var pid = String(q.id);
          if (pid !== id && byId[pid] && !r.preds.some(function (x) { return x.id === pid && x.type === q.type; })) r.preds.push({ id: pid, type: q.type, lag: q.lag || 0 });
        });
        r.explicit = true;
      } else if (r.seq != null && !r.manual) {
        r.preds.push({ id: r.seq, type: t.par ? 'SS' : 'FS', lag: 0, implicit: true });
      }
    });
    // order the tasks so every predecessor comes first; a link that would close a loop is dropped
    var state = {}, order = [];
    function visit(id) {
      state[id] = 1;
      var r = byId[id];
      r.preds = r.preds.filter(function (q) {
        if (state[q.id] === 1) { r.cycle = true; return false; }
        if (!state[q.id]) visit(q.id);
        return true;
      });
      state[id] = 2; order.push(id);
    }
    ids.forEach(function (id) { if (!state[id]) visit(id); });
    // forward pass
    order.forEach(function (id) {
      var r = byId[id], t = r.task, d = t.dur, wanted = null;
      r.preds.forEach(function (q) {
        var st = linkStart(q.type, q.lag, byId[q.id], d, off);
        wanted = wanted == null ? st : Math.max(wanted, st);
      });
      var st;
      if (r.manual) {
        st = nextWork(toDays(t.start), off);
        if (r.explicit && wanted != null && wanted > st) r.conflict = gapWork(st, wanted, off);
      } else {
        st = wanted != null ? wanted : (r.blk && blockDef[r.blk] && toDays(blockDef[r.blk].start) != null ? toDays(blockDef[r.blk].start) : projStart);
        if (t.snet && toDays(t.snet) != null) st = Math.max(st, toDays(t.snet));
        st = nextWork(st, off);
        if (t.delay > 0) st = addWork(st, Math.round(t.delay), off);
      }
      r.sd = st; r.fd = finishOf(st, d, off);
      r.start = fromDays(r.sd); r.finish = fromDays(r.fd);
    });
    // backward pass: late dates, total float and the critical path
    var projFin = null;
    ids.forEach(function (id) { projFin = projFin == null ? byId[id].fd : Math.max(projFin, byId[id].fd); });
    var succ = {};
    ids.forEach(function (id) { succ[id] = []; });
    ids.forEach(function (id) { byId[id].preds.forEach(function (q) { succ[q.id].push({ id: id, type: q.type, lag: q.lag }); }); });
    for (var k = order.length - 1; k >= 0; k--) {
      var r2 = byId[order[k]], lf = projFin;
      succ[order[k]].forEach(function (e) { lf = Math.min(lf, linkLateFinish(e.type, e.lag, byId[e.id], r2.task.dur, off)); });
      r2.lf = lf; r2.ls = startFromFinish(lf, r2.task.dur, off);
      r2.tf = gapWork(r2.sd, r2.ls, off);
      r2.critical = r2.tf <= 0;
      var ff = gapWork(r2.fd, projFin, off);
      succ[order[k]].forEach(function (e) {
        var S2 = byId[e.id], need = linkStart(e.type, e.lag, r2, S2.task.dur, off);
        ff = Math.min(ff, gapWork(need, S2.sd, off));
      });
      r2.ff = Math.max(0, ff);
      r2.lateStart = fromDays(r2.ls); r2.lateFinish = fromDays(r2.lf);
    }
    /* a block title: a heading row (no quantity, rate or unit) typed straight above a group or section, e.g. "FENCE WORK" above "1. Excavation".
       It heads everything down to the next block title, and the groups above it stop there instead of running into it. */
    rows.forEach(function (r, k) {
      if (r.head && r.level === 2 && !r.sched && !r.children.length && rows[k + 1] && rows[k + 1].level < 2) { r.blockTitle = true; r.depth = 0; }
    });
    // headings take the range, value and progress of what is under them
    rows.forEach(function (h, k) {
      if (h.level === 2) return;
      var amt = 0, earned = 0, lo = null, hi = null, crit = false, tf = null;
      for (var j = k + 1; j < rows.length && rows[j].level > h.level; j++) {
        var r = rows[j];
        if (r.blockTitle) break;
        if (r.level !== 2) continue;
        if (!r.head) { amt += r.amount; earned += r.earned; }
        if (r.sd != null) {
          lo = lo == null ? r.sd : Math.min(lo, r.sd); hi = hi == null ? r.fd : Math.max(hi, r.fd);
          if (r.critical) crit = true;
          tf = tf == null ? r.tf : Math.min(tf, r.tf);
        }
      }
      h.amount = amt; h.earned = earned; h.pct = amt > 0 ? Math.min(100, earned / amt * 100) : 0;
      if (lo != null) { h.sd = lo; h.fd = hi; h.start = fromDays(lo); h.finish = fromDays(hi); h.dur = workCount(lo, hi, off); h.critical = crit; h.tf = tf; }
    });
    rows.forEach(function (h) {   // heading-type items: the range, value and progress of their own sub-items
      if (!h.head) return;
      var amt = 0, earned = 0, lo = null, hi = null, crit = false, tf = null;
      h.children.forEach(function (r) {
        amt += r.amount; earned += r.earned;
        if (r.sd != null) { lo = lo == null ? r.sd : Math.min(lo, r.sd); hi = hi == null ? r.fd : Math.max(hi, r.fd); if (r.critical) crit = true; tf = tf == null ? r.tf : Math.min(tf, r.tf); }
      });
      h.sumAmount = amt; h.sumEarned = earned; h.pct = amt > 0 ? Math.min(100, earned / amt * 100) : 0;
      if (lo != null) { h.sd = lo; h.fd = hi; h.start = fromDays(lo); h.finish = fromDays(hi); h.dur = workCount(lo, hi, off); h.critical = crit; h.tf = tf; }
    });
    rows.forEach(function (h, k) {   // block titles: the range, value and progress of the whole block
      if (!h.blockTitle) return;
      var amt = 0, earned = 0, lo = null, hi = null, crit = false, tf = null;
      for (var j = k + 1; j < rows.length && !rows[j].blockTitle; j++) {
        var r = rows[j];
        if (r.level !== 2 || r.head) continue;
        amt += r.amount; earned += r.earned;
        if (r.sd != null) { lo = lo == null ? r.sd : Math.min(lo, r.sd); hi = hi == null ? r.fd : Math.max(hi, r.fd); if (r.critical) crit = true; tf = tf == null ? r.tf : Math.min(tf, r.tf); }
      }
      h.sumAmount = amt; h.sumEarned = earned; h.pct = amt > 0 ? Math.min(100, earned / amt * 100) : 0;
      if (lo != null) { h.sd = lo; h.fd = hi; h.start = fromDays(lo); h.finish = fromDays(hi); h.dur = workCount(lo, hi, off); h.critical = crit; h.tf = tf; }
    });
    var lo2 = null, hi2 = null, n = 0;
    rows.forEach(function (r) {
      if (r.level === 2 && !r.head && r.sd != null) { n += 1; lo2 = lo2 == null ? r.sd : Math.min(lo2, r.sd); hi2 = hi2 == null ? r.fd : Math.max(hi2, r.fd); }
    });
    var total = 0, earnedAll = 0, critical = [], conflicts = [], cycles = [];
    rows.forEach(function (r) {
      if (r.level !== 2) return;
      total += r.amount; earnedAll += r.earned;
      if (r.sched && r.critical) critical.push(r.id);
      if (r.conflict) conflicts.push(r.id);
      if (r.cycle) cycles.push(r.id);
    });
    critical.sort(function (a, b) { return byId[String(a)].sd - byId[String(b)].sd || byId[String(a)].fd - byId[String(b)].fd; });
    /* per block: planned dates from its tasks, its value and progress, and how late it is against its own end date */
    var blocks = (p.blocks || []).map(function (b) {
      var o = { id: b.id, name: b.name, targetStart: b.start || '', targetEnd: b.end || '', count: 0, sd: null, fd: null, start: '', finish: '', total: 0, earned: 0, pct: 0, late: 0 };
      rows.forEach(function (r) {
        if (r.blk !== b.id || r.level !== 2 || r.head) return;
        o.total += r.amount; o.earned += r.earned;
        if (r.sd != null) { o.count++; o.sd = o.sd == null ? r.sd : Math.min(o.sd, r.sd); o.fd = o.fd == null ? r.fd : Math.max(o.fd, r.fd); }
      });
      if (o.sd != null) { o.start = fromDays(o.sd); o.finish = fromDays(o.fd); }
      o.pct = o.total > 0 ? o.earned / o.total * 100 : 0;
      if (o.fd != null && toDays(b.end) != null && o.fd > toDays(b.end)) o.late = o.fd - toDays(b.end);
      return o;
    });
    return {
      blocks: blocks, rows: rows, off: off, count: n, sd: lo2, fd: hi2,
      start: lo2 == null ? '' : fromDays(lo2), finish: hi2 == null ? '' : fromDays(hi2),
      workDays: lo2 == null ? 0 : workCount(lo2, hi2, off), calDays: lo2 == null ? 0 : hi2 - lo2 + 1,
      total: total, earned: earnedAll, pct: total > 0 ? earnedAll / total * 100 : 0,
      critical: critical, conflicts: conflicts, cycles: cycles, byId: byId,
      byN: rows.reduce(function (m, r) { m[r.n] = r; return m; }, {})
    };
  }

  /* the tasks that follow each task: { id: [{ id, type, lag }] } (the mirror of the predecessors) */
  function successors(sc) {
    var out = {};
    sc.rows.forEach(function (r) {
      if (!r.sched) return;
      r.preds.forEach(function (q) { (out[q.id] = out[q.id] || []).push({ id: String(r.id), type: q.type, lag: q.lag || 0, implicit: !!q.implicit }); });
    });
    return out;
  }

  /* put an item under the heading-type item above it ('in'), or take it out ('out'); '' returns to the automatic rule */
  function setNest(p, id, mode) {
    var s = p.sched; s.nest = s.nest || {};
    if (mode === 'in' || mode === 'out') s.nest[String(id)] = mode; else delete s.nest[String(id)];
  }

  /* "3, 5SS+2, 7FF-1" <-> links. Numbers are task IDs (row numbers). Returns { list, error } with the task ids stored internally. */
  function parseLinks(text, sc, selfId) {
    var out = [], bad = null;
    String(text || '').split(/[,;]+/).forEach(function (part) {
      part = part.trim();
      if (!part || bad) return;
      var m = /^(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\s*\d+(?:\.\d+)?)?\s*d?$/i.exec(part);
      if (!m) { bad = { part: part, why: 'format' }; return; }
      var row = sc.byN[+m[1]];
      if (!row || !row.sched) { bad = { part: part, why: 'task' }; return; }
      if (String(row.id) === String(selfId)) { bad = { part: part, why: 'self' }; return; }
      var ty = (m[2] || 'FS').toUpperCase();
      if (out.some(function (q) { return q.id === String(row.id) && q.type === ty; })) { bad = { part: part, why: 'twice' }; return; }
      out.push({ id: String(row.id), type: (m[2] || 'FS').toUpperCase(), lag: Math.round(Number((m[3] || '0').replace(/\s+/g, '')) || 0) });
    });
    return { list: out, error: bad };
  }
  function formatLinks(list, sc) {
    return (list || []).map(function (q) {
      var r = sc.byId[String(q.id)];
      return (r ? r.n : '?') + (q.type !== 'FS' || q.lag ? q.type : '') + (q.lag ? (q.lag > 0 ? '+' : '') + q.lag : '');
    }).join(', ');
  }

  /* What generate would do, worked out on a copy: nothing is changed. Returns the rows to show and a summary. */
  function preview(p, opts) {
    var copy = JSON.parse(JSON.stringify(p)), before = compute(p), was = {};
    before.rows.forEach(function (r) { if (r.level === 2) was[String(r.id)] = (r.dur || 0) + '|' + (r.start || '') + '|' + formatLinks(r.sched ? r.preds : (r.task && r.task.pred) || [], before); });
    var res = generate(copy, opts), sc = compute(copy), rows = [], typeOf = {}, keptWhy = {};
    (res.plan || []).forEach(function (x) { typeOf[String(x.id)] = x; });
    (res.keptList || []).forEach(function (x) { keptWhy[String(x.id)] = x.why; });
    var changed = 0, manDays = 0, byKey = function (iso) { return iso.slice(0, 7); };
    var pendingHeads = [];
    sc.rows.forEach(function (r) {
      if (r.level < 2) { pendingHeads.push({ level: r.level, depth: r.depth || 0, no: r.no || '', desc: r.desc, head: !!r.head, blk: r.blk || '' }); }
      if (r.level !== 2) return;
      var key = String(r.id), x = typeOf[key], tk = copy.sched.tasks[key] || {};
      var crew = Object.keys(tk.mp || {}).map(function (rid) {
        var role = copy.sched.roles.filter(function (q) { return String(q.id) === rid; })[0];
        return role ? role.name + ' ' + tk.mp[rid] : '';
      }).filter(Boolean);
      var row = { hand: !!tk.hand, id: r.id, before: pendingHeads.splice(0), blk: r.blk || '', n: r.n, no: r.no, desc: r.desc, unit: r.unit, qty: r.qty, planned: !!x, kept: keptWhy[key] || '', type: x ? x.type : (tk.tpl || ''), label: x ? x.label : '',
        matched: x ? x.matched : true, unitWarn: !!(x && x.unitWarn), areaWarn: !!(x && x.areaWarn), normUnit: x ? x.normUnit || '' : '', per: x ? x.per : 0, gangs: tk.gangs || 0, grade: x && templateById(x.type) ? templateById(x.type).grade || '' : '', dur: r.dur, start: r.start, finish: r.finish, crew: crew,
        links: formatLinks(r.sched ? r.preds : tk.pred || [], sc), split: tk.split || null };
      if (x && was[key] !== (r.dur || 0) + '|' + (r.start || '') + '|' + formatLinks(r.sched ? r.preds : tk.pred || [], sc)) changed += 1;
      rows.push(row);
    });
    var mp = manpower(copy, sc, byKey);
    return { rows: rows, blocks: sc.blocks || [], finish: sc.finish, start: sc.start, workDays: sc.workDays, critical: sc.critical.length, count: sc.count, manDays: mp.totalDays, peak: mp.peak,
      tasks: res.tasks || 0, matched: res.matched || 0, general: res.general || 0, kept: res.kept || 0, mult: res.mult || 1, fits: res.fits, end: res.end || '', strategy: res.strategy || 'boq', changed: changed };
  }

  /* Would linking `id` after `predId` close a loop? (used by the editor) */
  function wouldLoop(p, id, predId) {
    var seen = {};
    function reaches(from, target) {   // does `from` depend (directly or not) on `target`?
      if (from === target) return true;
      if (seen[from]) return false;
      seen[from] = true;
      var t = p.sched.tasks[from];
      return !!(t && Array.isArray(t.pred) && t.pred.some(function (q) { return reaches(String(q.id), target); }));
    }
    return reaches(String(predId), String(id));
  }

  /* Delays: tasks that should have finished (or started) by `asOf` but have not are pushed on: a started task gets the
     time it still needs from that day, a task that has not started cannot start before that day. Every task linked after
     them moves by itself; tasks with a manually fixed date are left where they are and reported. */
  function reschedule(p, asOfIso, apply, opts) {
    var moveFixed = !!(opts && opts.moveFixed);
    var asOf = toDays(asOfIso), res = { extended: [], delayed: [], preserved: [] };
    if (asOf == null) return res;
    var sc = compute(p), off = sc.off;
    sc.rows.forEach(function (r) {
      if (r.level !== 2 || !r.sched || !(r.qty > 0) || r.pct >= 100 || r.sd >= asOf) return;
      var t = r.task, startedPct = r.pct > 0;
      var late = r.fd < asOf || (!startedPct && r.sd < asOf);
      if (!late) return;
      if (r.manual && !moveFixed) { res.preserved.push(r.id); return; }
      if (startedPct) {
        var elapsed = workCount(r.sd, prevWork(asOf - 1, off), off);
        var nd = Math.round((elapsed + Math.max(0.25, r.dur * (1 - r.pct / 100))) * 4) / 4;
        if (nd > r.dur) { res.extended.push({ id: r.id, from: r.dur, to: nd }); if (apply) t.dur = nd; }
      } else {
        var sn = fromDays(nextWork(asOf, off));
        if (r.manual) { res.delayed.push({ id: r.id, from: r.start, to: sn, fixed: true }); if (apply) t.start = sn; return; }
        if (t.snet !== sn) { res.delayed.push({ id: r.id, from: r.start, to: sn }); if (apply) t.snet = sn; }
      }
    });
    return res;
  }

  /* Spread the project's working days over the priced tasks by value (a quick first plan). */
  function autoDurations(p) {
    var s = p.sched, off = offMap(s), a = toDays(s.start || p.startDate), b = toDays(p.endDate);
    var days = a != null && b != null && b >= a ? workCount(a, b, off) : 60;
    var items = p.boq.filter(function (i) { return L.isItemRow(i) && !L.isHeading(i); });
    var total = items.reduce(function (x, i) { return x + i.qty * i.rate; }, 0);
    if (!items.length || total <= 0) return 0;
    items.forEach(function (i) {
      var t = s.tasks[String(i.id)] || (s.tasks[String(i.id)] = { dur: 0, start: '', par: false, mp: {}, eq: {} });
      t.dur = Math.max(0.5, Math.round(days * (i.qty * i.rate) / total * 2) / 2);
      t.start = ''; t.par = false;
    });
    return items.length;
  }

  /* ---------- manpower and equipment ---------- */
  function monthDefault(iso) { return iso.slice(0, 7); }
  function usage(p, sc, list, field, keyFn, permanent) {
    keyFn = keyFn || monthDefault;
    var off = sc.off, byId = {}, daily = {}, months = {}, order = [];
    list.forEach(function (r) { byId[r.id] = { item: r, peak: 0, days: 0, months: {}, perDay: {} }; });
    sc.rows.forEach(function (row) {
      if (row.level !== 2 || row.sd == null) return;
      var t = row.task, days = workList(row.sd, row.fd, off), w = Math.min(1, row.dur / days.length);
      Object.keys(t[field] || {}).forEach(function (k) {
        var u = byId[k], n = t[field][k];
        if (!u) return;
        days.forEach(function (d) {
          u.perDay[d] = (u.perDay[d] || 0) + n;
          daily[d] = (daily[d] || 0) + n;
          var mk = keyFn(fromDays(d));
          u.months[mk] = (u.months[mk] || 0) + n * w;
          months[mk] = true;
        });
        u.days += n * row.dur;
      });
    });
    var span = sc.sd == null ? [] : workList(sc.sd, sc.fd, off);
    var allMonths = {};
    span.forEach(function (d) { allMonths[keyFn(fromDays(d))] = true; });
    Object.keys(months).forEach(function (m) { allMonths[m] = true; });
    order = Object.keys(allMonths).sort();
    var out = list.map(function (r) {
      var u = byId[r.id], peak = 0;
      Object.keys(u.perDay).forEach(function (d) { if (u.perDay[d] > peak) peak = u.perDay[d]; });
      var res = { item: r, peak: peak, days: r2(u.days), months: {}, always: false };
      Object.keys(u.months).forEach(function (m) { res.months[m] = r2(u.months[m]); });
      if (permanent && r.type === 'permanent') {   // permanent staff are on site for the whole project
        res.always = true; res.peak = r.count; res.days = r2(r.count * span.length);
        order.forEach(function (m) {
          var c = span.filter(function (d) { return keyFn(fromDays(d)) === m; }).length;
          res.months[m] = r2(r.count * c);
        });
      }
      return res;
    });
    var hist = Object.keys(daily).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return { day: d, date: fromDays(d), n: daily[d] }; });
    return { rows: out, months: order, hist: hist, totalDays: r2(out.reduce(function (x, r) { return x + r.days; }, 0)), peak: hist.reduce(function (m, h) { return Math.max(m, h.n); }, 0) };
  }
  function manpower(p, sc, keyFn) { return usage(p, sc, p.sched.roles, 'mp', keyFn, true); }
  function equipment(p, sc, keyFn) { return usage(p, sc, p.sched.equip, 'eq', keyFn, false); }

  /* ---------- cash flow ---------- */
  /* Direct cost shares (material / labour / equipment), as parts of the 83 that is left after miscellaneous, overhead and
     profit (2 + 7.5 + 7.5). Applied to another pool they are scaled to fit it. Withholding tax is not a cost share: it is
     taken off each payment (p.wht). */
  var PRESETS = {
    general: [65, 15, 3], earth_mach: [3, 15, 65], earth_lab: [3, 65, 15],
    backfill: [40, 20, 23], mobil: [5, 18, 60], hardcore: [40, 28, 15], lean: [62, 15, 6], concrete: [60, 15, 8], rebar: [72, 9, 2], formwork: [38, 40, 5],
    hcb: [62, 18, 3], plaster: [45, 35, 3], roof: [66, 14, 3], tile: [62, 18, 3], carp: [63, 16, 4], plumb: [70, 10, 3], elec: [69, 11, 3]
  };
  /* the preset the BoQ generator gives each type of work (tasks you set by hand are never touched) */
  var TPL_PRESET = { mobil: 'mobil', hardcore: 'hardcore', lean: 'lean', concrete: 'concrete', rebar: 'rebar', formwork: 'formwork', hcb: 'hcb', masonry: 'hcb',
    plaster: 'plaster', pointing: 'plaster', paint: 'plaster', roof: 'roof', tile: 'tile', carp: 'carp', metal: 'carp', glaze: 'carp', plumb: 'plumb', elec: 'elec' };

  function indirectPct(cf) { return r2(cf.misc + cf.overhead + cf.profit); }
  function poolOf(cf) { return Math.max(0, r2(100 - indirectPct(cf))); }
  /* scale three shares so that they add up to the pool */
  function fitSplit(sp, pool) {
    var sum = sp[0] + sp[1] + sp[2];
    if (!(sum > 0)) return [pool, 0, 0];
    var m = r2(sp[0] * pool / sum), l = r2(sp[1] * pool / sum);
    return [m, l, r2(pool - m - l)];
  }
  function presetList(cf) {
    var out = Object.keys(PRESETS).map(function (k) { return { id: k, split: PRESETS[k] }; });
    (cf.presets || []).forEach(function (q, i) { out.push({ id: 'u' + i, name: q.name, split: q.split }); });
    return out;
  }
  function presetSplit(cf, id) {
    if (PRESETS[id]) return fitSplit(PRESETS[id], poolOf(cf));
    var m = /^u(\d+)$/.exec(id || ''), q = m && cf.presets && cf.presets[+m[1]];
    return q ? fitSplit(q.split, poolOf(cf)) : null;
  }
  /* what one unit of an item's rate analysis is made of, as % of its price: material, labour, equipment, overhead, profit.
     null when the item has no analysis or it is not complete (a missing price, no output). */
  function anInfo(p, it) {
    var a = it ? analysisFor(p, it) : null;
    if (!a) return { s: null, why: 'none' };
    var c = L.analysisCalc(a);
    if (!c.ok || !(c.total > 0)) return { s: null, why: 'incomplete' };
    return { s: { mat: c.a / c.total * 100, lab: c.b / c.total * 100, eq: c.c / c.total * 100, oh: c.oh / c.total * 100, pf: c.pf / c.total * 100 } };
  }
  function anShares(p, it) { return anInfo(p, it).s; }
  /* The split of one BoQ item. Order: a split typed in by hand; then the rate analysis (when the project's split mode asks for it and the
     analysis is complete); then the preset the item was given; then the default split. from = which of these it was.
     mode 'an': the analysis gives material : labour : equipment, scaled into the project's own pool (100 - misc - overhead - profit).
     mode 'full': the analysis also gives the overhead and profit of the item (ind), miscellaneous is 0 on that line. */
  function splitOf(p, id, it) {
    var cf = p.sched.cf, t = p.sched.tasks[String(id)], pool = poolOf(cf), mode = cf.mode || 'preset';
    var hand = !!(t && t.split && t.su), why;
    if (mode !== 'preset' && !hand) {
      if (!it) it = (p.boq || []).filter(function (z) { return z.id === id; })[0];
      var inf = anInfo(p, it), s = inf.s;
      why = inf.why;   // set only when the analysis could not be used: 'none' (no analysis for the item) or 'incomplete' (a missing price, no output or crew)
      if (s) {
        if (mode === 'full') {
          var oh = r2(s.oh), pf = r2(s.pf), rp = Math.max(0, r2(100 - oh - pf)), fs = fitSplit([s.mat, s.lab, s.eq], rp);
          return { mat: fs[0], lab: fs[1], eq: fs[2], pool: rp, over: false, custom: false, from: 'analysis', ind: { misc: 0, oh: oh, profit: pf } };
        }
        var an = fitSplit([s.mat, s.lab, s.eq], pool);
        return { mat: an[0], lab: an[1], eq: an[2], pool: pool, over: false, custom: false, from: 'analysis' };
      }
    }
    var sp = t && t.split ? t.split : cf.defSplit;
    var m = sp[0], l = sp[1], e = sp.length > 2 ? sp[2] : pool - m - l;
    return { mat: m, lab: l, eq: Math.max(0, r2(e)), pool: pool, over: Math.abs(m + l + e - pool) > 0.01 || e < -0.005, custom: !!(t && t.split),
      from: t && t.split ? (t.su ? 'hand' : 'preset') : 'default', why: why };
  }

  function cashflow(p) {
    var cf = p.sched.cf, vat = p.vat, wht = p.wht || 0, rows = [];
    var tot = { amount: 0, mat: 0, lab: 0, eq: 0, misc: 0, oh: 0, profit: 0, wht: 0, vat: 0 }, nItems = 0, nAn = 0, nNone = 0, nBad = 0;
    p.boq.forEach(function (i) {
      if (!L.isItemRow(i) || L.isHeading(i)) return;
      var a = i.qty * i.rate, sp = splitOf(p, i.id, i);
      var ind = sp.ind || { misc: cf.misc, oh: cf.overhead, profit: cf.profit };   // indirect % of the price: the project's, or the analysis' own
      var r = { id: i.id, no: i.no, desc: i.desc, unit: i.unit, qty: i.qty, rate: i.rate, amount: a, split: sp, ind: ind,
        mat: a * sp.mat / 100, lab: a * sp.lab / 100, eq: a * sp.eq / 100,
        misc: a * ind.misc / 100, oh: a * ind.oh / 100, profit: a * ind.profit / 100, wht: a * wht / 100, vat: a * vat / 100 };
      Object.keys(tot).forEach(function (k) { tot[k] += r[k]; });
      if (a > 0) { nItems++; if (sp.from === 'analysis') nAn++; else if (sp.why === 'none') nNone++; else if (sp.why === 'incomplete') nBad++; }
      rows.push(r);
    });
    var direct = tot.mat + tot.lab + tot.eq, indirect = tot.misc + tot.oh + tot.profit;
    var shares = {};
    ['mat', 'lab', 'eq', 'misc', 'oh', 'profit'].forEach(function (k) { shares[k] = tot.amount > 0 ? tot[k] / tot.amount : 0; });
    return { rows: rows, totals: tot, direct: direct, indirect: indirect, shares: shares, withVat: tot.amount + tot.vat, whtPct: wht,
      net: tot.amount + tot.vat - tot.wht, vatPct: vat, mode: cf.mode || 'preset', nItems: nItems, nAnalysis: nAn, nNoAnalysis: nNone, nIncomplete: nBad };
  }

  /* value of work planned up to and including day dayN (linear over each task's working days) */
  function earnedBy(sc, dayN) {
    var v = 0;
    sc.rows.forEach(function (row) {
      if (row.level !== 2 || !(row.amount > 0)) return;
      if (row.sd == null) { if (sc.fd != null && dayN >= sc.fd) v += row.amount; return; }
      if (dayN >= row.fd) v += row.amount;
      else if (dayN >= row.sd) v += row.amount * workCount(row.sd, dayN, sc.off) / workCount(row.sd, row.fd, sc.off);
    });
    return v;
  }
  function ordinal(n) { return n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th'); }

  function payments(p, sc) {
    sc = sc || compute(p);
    var cfw = cashflow(p), cf = p.sched.cf, total = cfw.totals.amount;
    var adv = total * cf.advPct / 100, list = [];
    var cuts = cf.cuts.slice();
    if (sc.sd != null) {
      if (!cuts.length) for (var k = 1; k <= cf.interim; k++) cuts.push(fromDays(sc.sd + Math.round((sc.fd - sc.sd) * k / (cf.interim + 1))));
    } else cuts = [];
    function add(name, kind, date, amount) {
      var x = { name: name, kind: kind, date: date, amount: amount, vat: amount * p.vat / 100, wht: amount * (p.wht || 0) / 100 };
      x.total = x.amount + x.vat; x.net = x.total - x.wht;
      ['mat', 'lab', 'eq', 'misc', 'oh', 'profit'].forEach(function (c) { x[c] = amount * cfw.shares[c]; });
      list.push(x);
    }
    if (adv > 0) add('Advance payment', 'adv', sc.start || p.startDate || '', adv);
    var prevE = 0, used = adv, factor = 1 - cf.advPct / 100;
    cuts.forEach(function (d, i) {
      var e = earnedBy(sc, toDays(d)), amt = Math.max(0, (e - prevE) * factor);
      add(ordinal(i + 1) + ' payment', 'interim', d, amt);
      prevE = e; used += amt;
    });
    add(sc.sd == null && !cuts.length ? 'Payment' : 'Final payment', 'final', sc.finish || '', Math.max(0, total - used));
    var cum = 0;
    list.forEach(function (x) { cum += x.amount; x.cum = cum; x.cumPct = total > 0 ? cum / total * 100 : 0; });
    return { list: list, cuts: cuts, total: total, totals: sumPayments(list), shares: cfw.shares, cf: cfw };
  }
  function sumPayments(list) {
    var t = { amount: 0, vat: 0, total: 0, net: 0, mat: 0, lab: 0, eq: 0, misc: 0, oh: 0, profit: 0, wht: 0 };
    list.forEach(function (x) { Object.keys(t).forEach(function (k) { t[k] += x[k]; }); });
    return t;
  }

  /* planned value per month (for the S-curve table) */
  function monthlyValue(p, sc, keyFn) {
    keyFn = keyFn || monthDefault;
    if (sc.sd == null) return [];
    var months = {}, order = [];
    for (var d = sc.sd; d <= sc.fd; d++) {
      var k = keyFn(fromDays(d));
      if (!months[k]) { months[k] = { key: k, last: d }; order.push(k); }
      months[k].last = d;
    }
    var prev = 0, total = sc.total || 1;
    return order.map(function (k) {
      var e = earnedBy(sc, months[k].last), r = { key: k, value: e - prev, cum: e, pct: e / total * 100 };
      prev = e;
      return r;
    });
  }

  /* ---------- generate the schedule from the BoQ ----------
     Every priced BoQ item is matched (by its description and unit) to a type of work. A type knows the output of a
     standard crew per working day, the crew, the equipment and the material / labour share of the price. The duration is
     quantity / output. The output figures follow the Badesa Corridor schedule workbook and are only a starting point:
     tap any task to change what the app proposed. */
  var STD_ROLES = [
    ['Project Manager', 'permanent'], ['Store Keeper', 'permanent'], ['Surveyor', 'permanent'], ['Foreman', 'permanent'], ['Accountant', 'permanent'], ['Cashier', 'permanent'],
    ['Daily Labour', 'temporary'], ['Mason', 'temporary'], ['Carpenter', 'temporary'], ['Plasterer', 'temporary'], ['Bar Bender', 'temporary'], ['Tiler', 'temporary'],
    ['Chiseler', 'temporary'], ['Welder', 'temporary'], ['Painter', 'temporary'], ['Glazier', 'temporary'], ['Electrician', 'temporary'], ['Plumber', 'temporary'],
    ['Mixer Operator', 'temporary'], ['Vibrator Operator', 'temporary'], ['Compactor Operator', 'temporary'], ['Truck Driver', 'temporary'], ['Backhoe Loader Operator', 'temporary'], ['Wheel Loader Operator', 'temporary'], ['Excavator Operator', 'temporary'], ['Pick Up Driver', 'temporary']
  ];
  var STD_EQUIP = [
    ['Concrete Mixer (350L)', 'Rental'], ['Vibrator', 'Rental'], ['Plate Compactor', 'Rental'], ['Pick Up Vehicle', 'Rental'], ['Dump Truck', 'Rental'], ['Backhoe Loader', 'Rental'],
    ['Generator', 'Rental'], ['Welding Machine', 'Rental'], ['Grinder', 'Rental'], ['Driller', 'Rental'], ['Excavator', 'Rental'], ['Wheel Loader', 'Rental'], ['Water Tanker', 'Own'], ['Other Tools', 'Own']
  ];
  var LAB = 'Daily Labour', FM = 'Foreman';
  /* per: output per crew-day (a number, or { def, 'M³': n, ... } by unit). units: only for these units. Order matters: first match wins. */
  var TEMPLATES = [
    { id: 'clear', label: 'Site clearing / topsoil', re: /^(?!\s*(bulk |pit |trench )?excavation)[\s\S]*?(?:clear(ing)? (off |away |of )?(the )?(site|shrub|bush|vegetation)|site clearing|removing of the top|shrubs|organic soil|top\s?soil|grub(bing)?|strip(ping)? (the )?(site|top))/, units: ['M²', 'M³', 'LS'], per: { def: 300, 'M³': 60 }, crew: { Surveyor: 1, Foreman: 1, 'Daily Labour': 6, 'Backhoe Loader Operator': 1, 'Pick Up Driver': 1 }, eq: { 'Backhoe Loader': 1, 'Pick Up Vehicle': 1 } },
    { id: 'mobil', label: 'Mobilization / site works', re: /^(?!\s*(bulk |pit |trench )?excavation)[\s\S]*?(?:mobili[sz]ation|site handover|site clearing|setting out|site office)/, per: { def: 0.34 }, crew: { 'Project Manager': 1, 'Store Keeper': 1, Surveyor: 1, Foreman: 1, 'Pick Up Driver': 1 }, eq: {} },
    { id: 'sanit', label: 'Valves, taps and sanitary accessories', re: /^(?!.{0,40}(toilet (seat|suite)|turkish|\bwc\b|water closet|wash\s?basin|hand\s?wash|\bsink\b|urinal|bath ?tub)).{0,60}(\b(angle|gate|stop|ball|globe|check|float|foot|butterfly) valves?\b|\bvalves?\b|\btaps?\b|bib\s?cock|\bmixers?\b|\bmirror|soap (dish|holder|dispenser)|towel (rail|ring|rack|holder)|toilet paper|paper holder|water heater|\bgeyser|water meter|shower (rose|head)|robe hook)/, units: ['Nº', 'PCS', 'SET', 'LS'], per: { def: 10 }, crew: { Foreman: 1, 'Daily Labour': 1, Plumber: 2 }, eq: {} },
    { id: 'hvac', label: 'HVAC / ventilation', re: /fan coil|\bfcus?\b|\bahu\b|air handling|split unit|\bvrf\b|air[- ]?condition|ductwork|\bducts?\b|diffuser|grille|(fresh|exhaust|supply|return) air louvers?|louvre|supply air|lit\.?\/sec|refrigerant|chilled water|exhaust fan|\bchiller|noise attenuator|fan capacity|slot opening|\bralg|\bsald|\bhvac\b/, per: { def: 10 }, crew: { Foreman: 1, 'HVAC Technician': 2, 'Daily Labour': 2 }, eq: {} },
    { id: 'fire', label: 'Fire-fighting and alarm', re: /sprinkler|fire hydrant|fire (alarm|extinguish|hose|fighting|pump|detector|cabinet|damper)|smoke detector|heat detector|manual call point|\bfm ?200\b|orifice disc/, per: { def: 10 }, crew: { Foreman: 1, 'Fire System Technician': 2, 'Daily Labour': 2 }, eq: {} },
    { id: 'elv', label: 'CCTV, data and ELV', re: /cctv|\bcamera|smatv|\blnb\b|satellite|\bspliter|\bsplitter|\bamplifier|data (outlet|point|cable)|telephone (outlet|point|cable)|intercom|public address|access control|video monitor|\bdish\b|patch panel|structured cabling|fib(er|re) optic|cable (tray|ladder)|\btv outlet/, per: { def: 10 }, crew: { Foreman: 1, 'ELV Technician': 2, 'Daily Labour': 1 }, eq: {} },
    { id: 'plant', label: 'Generator, transformer and lift', re: /generator|genset|transformer|\bups\b|switchgear|\blifts?\b(?! (station|slab))|elevator|escalator|control panel|main (distribution|panel)|capacitor bank|automatic transfer/, per: { def: 1 }, crew: { Foreman: 1, Electrician: 3, 'Daily Labour': 3 }, eq: {} },
    { id: 'lightning', label: 'Lightning protection and earthing', re: /lightning|earth(ing)? (rod|resistance|electrode|bar|pit|tape|plate)|copper (tape|rod|strip)|air terminal|early streamer|\bese\b/, per: { def: 10 }, crew: { Foreman: 1, Electrician: 2, 'Daily Labour': 2 }, eq: {} },
    { id: 'joiner', label: 'Joinery (doors, cabinets)', re: /^(?!.*(\bcis\b|corrugated|gauge|steel (truss|purlin)|metal (door|window|frame)|\bg-?\d\d\b|tubular|plaster|gypsum|ceiling|form\s?work|shuttering))(?=.*(cabinet|cupboard|wardrobe|joiner|(wood|wooden|flush|panel+ed)( type)? (of )?(internal |external |entrance |main )?(doors?|windows?|frames?|shutters?|handrail)|(door|window|frame)s? .{0,40}(wood|timber)|shelves|shelving))/, per: { def: 40, M: 70 }, crew: { Foreman: 1, 'Daily Labour': 2, Carpenter: 2 }, eq: {} },
    { id: 'carp', label: 'Carpentry (roof timber)', re: /^(?!.*(\bcis\b|corrugated|gauge|steel (truss|purlin)|metal (door|window|frame)|\bg-?\d\d\b|tubular|plaster|gypsum|ceiling|form\s?work|shuttering))(?=.*(eucalyptus|zigba|kerero|wanza|morale|cabinet|cupboard|wardrobe|carpent|joiner|timber|\bpurlins?\b|fascia board|barge board|(wood|wooden|flush|panel+ed)( type)? (of )?(internal |external |entrance |main )?(doors?|windows?|frames?|shutters?|handrail)|(door|window|frame)s? .{0,40}(wood|timber)|shelves|shelving))/, per: { def: 40, M: 70 }, crew: { Foreman: 1, 'Daily Labour': 2, Carpenter: 2 }, eq: {} },
    { id: 'steel', label: 'Structural steel', re: /structural steel|steel (structure|frame|truss|column|beam|purlin|work)|\b[rsc]hs\b|(circ\w*|round|square) (pole|post)|fabricat|steel erection|erection of steel|\bwelding\b/, per: { def: 150 }, crew: { 'Daily Labour': 4 }, eq: {} },
    { id: 'road', label: 'Road layers and marking', re: /sub[- ]?base|base course|subgrade|gravel road|gravel wearing|crushed stone base|road marking|thermoplastic (paint|marking|road)|centre ?line|zebra/, per: { def: 100 }, crew: { 'Daily Labour': 5 }, eq: {} },
    { id: 'landsc', label: 'Landscaping', re: /top\s?soil spread|spreading (of )?top\s?soil|\bgrass|\bturf|\bsod\b|\btrees?\b|shrub|landscap|planting/, per: { def: 50 }, crew: { 'Daily Labour': 4 }, eq: {} },
    { id: 'demol', label: 'Demolition', re: /demoli|dismantl(e|ing) (of )?(the )?(existing|block|wall|concrete)|break(ing)? (out|up)|remov(al|ing|e) of (the )?(existing|old)/, per: { def: 20 }, crew: { 'Daily Labour': 4 }, eq: {} },
    { id: 'cleanup', label: 'Site cleaning and debris', re: /site clean|final clean|clean(ing)? (up )?(of )?(the )?site|debris|rubble|construction waste/, per: { def: 300 }, crew: { 'Daily Labour': 4 }, eq: {} },
    { id: 'kerb', label: 'Kerb / edge stone', re: /kerb|curb\s?stone|edge stone|channel stone/, units: ['M'], per: { def: 60 }, crew: { Foreman: 1, 'Daily Labour': 3, Mason: 2, Helper: 2 }, eq: {} },
    { id: 'drain', label: 'Drainage pipes / culverts', re: /^(?!.*(excavat|manhole))(?=.*(clean\s?outs?|vent\s?caps?|(drain|sewer|culvert|hume)\w*[ -]?(pipe|line)?|(lay|laying|supply).{0,30}(drain|sewer)))/, units: ['M', 'Nº', 'PCS', 'LS'], per: { def: 25, 'Nº': 6 }, crew: { Foreman: 1, 'Daily Labour': 6, Mason: 1, Plumber: 1 }, eq: {} },
    { id: 'cobble', label: 'Cobblestone paving', re: /cobble|stone pavement/, per: { def: 35 }, crew: { Foreman: 1, 'Daily Labour': 4, Mason: 4, Helper: 4 }, eq: {} },
    { id: 'asphalt', label: 'Asphalt / bituminous surfacing', re: /^(?!.*(expansion joint|chip\s?wood)).*(asphalt|tack coat|prime coat|wearing course|bituminous (surface|course))/, units: ['M²', 'M³', 'M'], per: { def: 300, 'M³': 60 }, crew: { Foreman: 1, 'Daily Labour': 10, 'Roller Operator': 1 }, eq: { 'Road Roller': 1 } },
    { id: 'termite', label: 'Termite / soil treatment', re: /termite|soil poison|anti[- ]?termite/, units: ['M²', 'M', 'LS'], per: { def: 300 }, crew: { Foreman: 1, 'Daily Labour': 3 }, eq: {} },
    { id: 'fence', label: 'Fencing and gates', re: /fenc(e|ing)|\bgates?\b(?! valve)|barbed|chain\s?link|razor wire/, units: ['M', 'M²', 'Nº', 'PCS', 'LS'], per: { def: 25, 'Nº': 1 }, crew: { Foreman: 1, 'Daily Labour': 4, Mason: 2, Welder: 1 }, eq: { 'Welding Machine': 1 } },
    { id: 'waterproof', label: 'Waterproofing / damp-proofing', re: /waterproof|damp\s?proof|bitumen|bituminous|\bdpc\b|\bdpm\b|membrane/, units: ['M²', 'M', 'LS'], per: { def: 120 }, crew: { Foreman: 1, 'Daily Labour': 3, Helper: 2 }, eq: {} },
    { id: 'septic', label: 'Septic tank / manholes', re: /septic|manhole|inspection chamber|soak\s?(away|pit)|\bsump\b|catch\s?pit/, units: ['Nº', 'PCS', 'LS', 'M³'], per: { def: 0.5, 'M³': 4 }, crew: { Foreman: 1, 'Daily Labour': 4, Mason: 3, Helper: 3 }, eq: {} },
    { id: 'tank', label: 'Water tank and pump', re: /water tank|\btank\b|reservoir|booster|\bpump/, units: ['Nº', 'PCS', 'LS', 'SET'], per: { def: 0.5 }, crew: { Foreman: 1, 'Daily Labour': 2, Plumber: 2 }, eq: {} },
    { id: 'cart', label: 'Cart away', re: /cart\s?away|carta?way|haul away|dispose|surplus/, per: { def: 96 }, crew: { Foreman: 1, 'Daily Labour': 6, 'Truck Driver': 1, 'Pick Up Driver': 1 }, eq: { 'Dump Truck': 1, 'Backhoe Loader': 1 }, preset: 'earth_mach' },
    { id: 'backfill', label: 'Backfill and compaction', re: /^(?!.*(precast|pre-cast|manhole|chamber|\bcover\b)).*(back\s?fill|^\s*fill(ing)?\b|compact|ram in layers|fill(ing)? around|(fill|filling) .{0,40}(excavated|selected) (material|soil))/, per: { def: 45 }, crew: { Foreman: 1, 'Daily Labour': 12, 'Compactor Operator': 1, 'Pick Up Driver': 1 }, eq: { 'Plate Compactor': 1, 'Pick Up Vehicle': 1 }, preset: 'backfill' },
    { id: 'excav', label: 'Excavation', re: /^(?!.*(conductor|\bcables?\b|\bwiring\b|conduit)).*(excavat|trench|\bpit\b|\bdig)/, per: { def: 96 }, crew: { Surveyor: 1, Foreman: 1, 'Daily Labour': 6, 'Backhoe Loader Operator': 1, 'Pick Up Driver': 1 }, eq: { 'Backhoe Loader': 1, 'Pick Up Vehicle': 1 }, preset: 'earth_mach' },
    { id: 'hardcore', label: 'Hardcore / aggregate', re: /^(?!.*(sprinkl|aashto|95\s?%|fill(ing)? around|back\s?fill)).*(hard\s?core|stone soling|crushed|aggregate|gravel|blinding|sand fill)/, per: { def: 100, 'M³': 55 }, crew: { Foreman: 1, 'Daily Labour': 9, Mason: 3, Helper: 3 }, eq: { 'Plate Compactor': 1 } },
    { id: 'formwork', label: 'Formwork', re: /form\s?work|shuttering/, units: ['M²', 'M', 'LS'], per: { def: 80, M: 81 }, crew: { Foreman: 1, 'Daily Labour': 4, Carpenter: 4, Helper: 4 }, eq: {} },
    { id: 'rebar', label: 'Reinforcement bars', re: /bar\b|bars\b|rebar|r[ea]+inf\w*|dia(m)?\.?\s?\d+\s?mm|stirrup|stirup|[øǾ]\s?\(?\d+/, units: ['KG'], per: { def: 258 }, crew: { Foreman: 1, 'Daily Labour': 2, 'Bar Bender': 2 }, eq: {} },
    { id: 'plaster', label: 'Plastering', re: /^(?!.*(left for plaster|for plastering|ready for plaster|to receive plaster|one side left|\bpaint(s|ing)?\b|emulsion|washable)).*(plaster|render(ing)?\b|gypsum (plaster|finish)|chalk)/, per: { def: 45 }, crew: { Foreman: 1, 'Daily Labour': 2, Plasterer: 2, Helper: 2 }, eq: {} },
    { id: 'hcb', label: 'Hollow block walling', re: /hollow block|\bhcb\b|block\s?work|blockwall|block wall|\bbrick\s?(wall|work)?\b/, per: { def: 40 }, crew: { Foreman: 1, 'Daily Labour': 2, Mason: 2, Helper: 2 }, eq: {} },
    { id: 'pointing', label: 'Pointing', re: /pointing/, per: { def: 16 }, crew: { Foreman: 1, 'Daily Labour': 1, Mason: 1, Helper: 1 }, eq: {} },
    { id: 'masonry', label: 'Stone masonry', re: /^(?!.*(lean concrete|blinding|backfill|fill (around|under)|hardcore|\bhcb\b|hollow block|block ?work|plaster|under (the )?(stone )?mason(e)?ry)).*(mason(e)?ry|stone wall|foundation wall|\btrachytic\b)/, per: { def: 8 }, crew: { Foreman: 1, 'Daily Labour': 2, Mason: 1, Helper: 1 }, eq: {} },
    { id: 'paint', label: 'Painting', re: /^(?!.*(\bcis\b|corrugated|iron sheet|roof(ing)? sheet|basin|\bsink\b|\bwc\b|water closet|toilet|shower)).*(paint|emulsion|varnish|enamel|thermoplastic (paint|marking)|marking)/, per: { def: 100 }, crew: { Foreman: 1, 'Daily Labour': 2, Painter: 2 }, eq: {} },
    { id: 'skirting', label: 'Skirting / wall tile fixing', re: /skirting|dado/, units: ['M', 'M²'], per: { def: 50, M: 50 }, crew: { Foreman: 1, 'Daily Labour': 2, Tiler: 2, Helper: 2 }, eq: {} },
    { id: 'tile', label: 'Tiling / paving', re: /^(?!.*(reinforced concrete|floor slab|slab class|screed|basin|\bsink\b|toilet|\bwc\b|wash)).*(\btile|tiling|ceramic|terrazzo|terrazo|paving|marble|granite|flooring)/, per: { def: 43 }, crew: { Foreman: 1, 'Daily Labour': 4, Tiler: 4, Helper: 3 }, eq: {} },
    { id: 'lean', label: 'Lean concrete / screed', re: /lean concrete|screed|\bc-?7\b|blinding concrete/, per: { def: 25 }, crew: { Foreman: 1, 'Daily Labour': 6, Mason: 2, Helper: 2, 'Mixer Operator': 1 }, eq: { 'Concrete Mixer (350L)': 1 } },
    { id: 'concrete', label: 'Concrete', re: /^(?!.*(\bcis\b|corrugated|iron sheet|down ?pipe|\buPVC\b|\bpvc\b)).*(concre\w*|\bc-?\d{2}\b|\brcc?\b|mass concrete|cast in situ|pavement around)/, per: { def: 10, 'M²': 25 }, crew: { Foreman: 1, 'Daily Labour': 12, Mason: 2, Helper: 2, 'Mixer Operator': 1, 'Vibrator Operator': 1 }, eq: { 'Concrete Mixer (350L)': 1, Vibrator: 1 } },
    { id: 'roof', label: 'Roofing', re: /roof|corrugated|iron sheet|\bcis\b|polycarbonate|gutter|down\s?pipe|flashing|ridge cap|fascia/, per: { def: 35, M: 50 }, crew: { Foreman: 1, 'Daily Labour': 1, Carpenter: 1, Helper: 1 }, eq: {} },
    { id: 'ceiling', label: 'Ceiling boards / gypsum', re: /^(?!.*(light|lamp|\bled\b|fitting)).*(ceiling|gypsum board|cornice)/, units: ['M²', 'M'], per: { def: 40, M: 60 }, crew: { Foreman: 1, 'Daily Labour': 1, Carpenter: 2, Helper: 2 }, eq: {} },
    { id: 'metal', label: 'Metal doors and windows', re: /^(?!.*(glazing|distribution (board|box)|enclosure|breaker|\bmcc?b\b|\bacb\b)).*(\bdoors?\b|\bwindows?\b|grill|steel frame|metal (door|window|frame)|railing|handrail|\bgrid\b)/, per: { def: 10 }, crew: { Foreman: 1, 'Daily Labour': 1, Welder: 1, Helper: 1 }, eq: { 'Welding Machine': 1, Grinder: 1 } },
    { id: 'glaze', label: 'Glazing', re: /glaz|glass/, per: { def: 12 }, crew: { Foreman: 1, Glazier: 1 }, eq: {} },
    { id: 'plumb', label: 'Plumbing / sanitary', re: /^(?!.*(conductor|\bcables?\b|\bwiring\b|conduit)).*(pipe|plumb|valve|toilet|\bwash|sanitary|\bwc\b|basin|\btap\b|elbow|\bppr\b|\bsink\b|towel|soap|toilet paper|mirror|shower)/, per: { def: 50, 'Nº': 4, PCS: 4, M: 74 }, crew: { Foreman: 1, 'Daily Labour': 2, Plumber: 2 }, eq: {} },
    { id: 'elec', label: 'Electrical', re: /electric|wire(?!\s?(mesh|mush|net))|cable|conductor|conduit|socket|switch|\blight|lamp|breaker|distribution|\bdb\b|fitting|\bpoints?\b|earthing|\bpanel|outlet|\brj ?45\b|\bdata\b/, per: { def: 8, M: 300 }, crew: { Foreman: 1, Electrician: 1, 'Daily Labour': 1 }, eq: {} }
  ];
  var DEFAULTS = { 'M³': 10, 'M²': 40, M: 50, KG: 250, PCS: 4, 'Nº': 4, LS: 0.34, SET: 1 };
  // the generic Helper is replaced by the trade assistants of the norms; older types give their helpers to Daily Labour
  TEMPLATES.forEach(function (t) { if (t.crew && t.crew.Helper) { t.crew[LAB] = (t.crew[LAB] || 0) + t.crew.Helper; delete t.crew.Helper; } });
  var DEFAULT_TPL = { id: 'general', label: 'General work', crew: { Foreman: 1, 'Daily Labour': 4 }, eq: {} };

  /* ---------- the norms library: 128 activities in 20 categories (the user's own productivity-norms workbook), matched to BoQ lines in two steps ----------
     1. the type of work above (kerb, formwork, plaster...) is found from the words of the BoQ line;
     2. NORM_RULES pick the activity inside that type (footing, column or slab formwork...). Rules are tried on the line's own
        words first, then on the words of the heading above it; the first entry of each list is the default. */
  var NORM_RULES = {
    clear: [['et002']],
    excav: [['@excav'], [/drain/, 'et103'], [/water (pipe )?trench|pipe trench/, 'et107'], [/\broad\b|machine|mechani/, 'et108']],
    backfill: [['et007'], [/mechani|compactor|roller/, 'et008'], [/plate compactor|compaction of (the )?(sub)?grade|soil compaction/, 'et110', ['M²']]],
    hardcore: [['et009'], [/sand|gravel|murram/, 'et007']],
    cart: [['et010']],
    lean: [['et012'], [/screed/, 'et046']],
    concrete: [['et016'], [/slab|floor|roof/, 'et018'], [/column|stair|lintel|tie beam|ring beam|top beam|roof beam|^(?!.*grade).*\bbeam/, 'et016'], [/footing|foundation|strip|\bpad\b|grade beam|plinth/, 'et014'], [/kerb|curb/, 'et021', ['M']], [/walk\s?way|pavement|apron/, 'et100'], [/ditch|drain|channel|culvert|storm|pipe/, 'et104', ['M']], [/ready[- ]?mix|\brmc\b/, 'et017'], [/(footing|foundation)[\s\S]*ready[- ]?mix|ready[- ]?mix[\s\S]*(footing|foundation)/, 'et015'], [/slab[\s\S]*ready[- ]?mix|ready[- ]?mix[\s\S]*slab/, 'et019']],
    formwork: [['et023'], [/beam|lintel/, 'et023'], [/slab|floor|roof|soffit/, 'et129'], [/footing|foundation|strip|\bpad\b|plinth|grade/, 'et022'], [/stair/, 'et135'], [/dismantl|stripping of|striking/, 'et130']],
    rebar: [['et024']],
    hcb: [['et027'], [/parapet/, 'et026'], [/partition/, 'et025'], [/\b(10|100)\s?(cm|mm)\b/, 'et025'], [/\b(15|150)\s?(cm|mm)\b/, 'et026'], [/\b(20|200)\s?(cm|mm)\b/, 'et027'], [/brick/, 'et028']],
    masonry: [['et029'], [/foundation|substructure|under|footing|below/, 'et030'], [/above\s*(natural\s*)?(ngl|ground|g\.?l)|superstructure/, 'et029'], [/dress|faced|face stone|chisel/, 'et029'], [/retaining/, 'et032'], [/stair/, 'et031', ['M³']]],
    pointing: [['et045']],
    plaster: [['et043'], [/ceiling/, 'et044'], [/screed/, 'et046'], [/rough\s?cast|render/, 'et045'], [/skim|two coat|2 coat/, 'et044']],
    paint: [['et061'], [/ceiling/, 'et063'], [/^(?!.*(internal|interior)).*(exterior|outside|external)/, 'et062'], [/metal|steel|iron|oil paint/, 'et099'], [/putty/, 'et064'], [/primer|one coat/, 'et060']],
    roof: [['et053'], [/gutter/, 'et054'], [/down\s?pipe/, 'et055']],
    tile: [['et047'], [/marble/, 'et048'], [/granite/, 'et049'], [/terrazzo|terrazo/, 'et050'], [/interlock|pavers?\b/, 'et101']],
    skirting: [['et051']],
    ceiling: [['et040'], [/chip\s?wood/, 'et039'], [/pvc/, 'et041'], [/ribbed/, 'et038', ['M²']], [/armstrong|mineral fi[bv]re|lay[- ]?in/, 'et042']],
    carp: [['et034'], [/chord|top\s*(&|and)\s*(lower|bottom)|upper and lower/, 'et034'], [/vert|diag|web member/, 'et035'], [/purlin/, 'et036'], [/fascia|barge/, 'et037'], [/ribbed/, 'et038', ['M²']]],
    joiner: [['et033'], [/window|door|frame/, 'et033', ['Nº']]],
    hvac: [['et078'], [/air handling|\bahu\b|chiller|\bfan\b(?! ?coil)|exhaust|attenuator|fan capacity|supply air/, 'et079', ['Nº']], [/duct/, 'et080', ['M²']], [/refrigerant|chilled|condensate|pipe|piping/, 'et082', ['M']], [/diffuser|grille|louver|louvre|damper|slot|\bralg|\bsald|register/, 'et081', ['Nº']]],
    fire: [['et085'], [/sprinkler/, 'et083'], [/pipe|piping|riser|fittings/, 'et084', ['M']], [/alarm|detector|call point|sounder|bell/, 'et086']],
    elv: [['et087'], [/outlet|socket|spl[ie]+tter|\bdish\b|\blnb\b|amplifier|telephone|\bdata\b|\btv\b|smatv|intercom|speaker|public address/, 'et088', ['Nº']], [/cable|wire|conduit/, 'et089', ['M']], [/tray|ladder/, 'et090', ['M']]],
    plant: [['et091'], [/lift|elevator|escalator/, 'et092']],
    lightning: [['et093'], [/tape|conductor|strip/, 'et094', ['M']]],
    metal: [['metal'], [/door/, 'et057', ['Nº']], [/alumin.{0,30}(window|door)|window/, 'et057', ['Nº']], [/alumin.{0,30}frame/, 'et058', ['M²']]],
    glaze: [['et059']],
    sanit: [['et069'], [/heater|\bmeter|mirror|soap|towel|paper|shower|hook/, 'et068'], [/(gate|angle|ball|globe|check|stop|float|foot|butterfly) valves?|\btaps?\b|bib\s?cock/, 'et069']],
    plumb: [['et065'], [/ppr/, 'et066'], [/hot|cold|water supply|g\.?i\b/, 'et067'], [/waste|soil pipe|drain/, 'et065'], [/shower|wash\s?basin|hand\s?wash|lavatory|\bwc\b|toilet|water closet|squat|turkish|sink|floor drain|clean\s?out|vent\s?cap/, 'et068', ['Nº']], [/^(?!.{0,50}(toilet|turkish|\bwc\b|water closet|basin|\bsink|shower|urinal)).*((gate|angle|ball|globe|check|stop|float|foot|butterfly) valves?|\btaps?\b|bib\s?cock)/, 'et069', ['Nº']]],
    elec: [['et071'], [/conduit/, 'et075'], [/cable|conductor/, 'et076'], [/switch/, 'et072'], [/socket|outlet/, 'et073'], [/light(?! indicator)|lamp|fixture|luminaire/, 'et074'], [/distribution|\bdb\b|\bpanel(?!\s*light)|breaker|\bacb\b|\bmcc?b\b/, 'et070'], [/earth/, 'et077']],
    drain: [['et065'], [/sewer/, 'et106'], [/masonry (drain|channel)|stone (drain|channel)/, 'et104', ['M']], [/floor drain|clean\s?out|vent\s?cap/, 'et068', ['Nº']]],
    septic: [['et105']],
    tank: [['et068']],
    kerb: [['et102']],
    cobble: [['et101']],
    asphalt: [['et115'], [/\b(ton|tonne)\b/, 'et114']],
    fence: [['et122'], [/\bposts?\b/, 'et123', ['Nº']]],
    steel: [['et096'], [/fabricat/, 'et095'], [/weld/, 'et097', ['M']], [/primer/, 'et098'], [/paint/, 'et099']],
    road: [['et111'], [/subgrade|sub-grade/, 'et109', ['M²']], [/compact/, 'et110', ['M²']], [/sub[- ]?base/, 'et111'], [/base course/, 'et112'], [/gravel/, 'et113'], [/marking|thermoplastic|centre ?line|zebra/, 'et117']],
    landsc: [['et119'], [/top\s?soil/, 'et118', ['M³']], [/shrub|plant/, 'et121'], [/tree/, 'et120']],
    demol: [['et126'], [/concrete/, 'et127']],
    cleanup: [['et124'], [/debris|rubble|waste/, 'et125']]
  };
  var NORM_BY_ID = {}, NORM_TEMPLATES = [], TRADE_OF_NORM = {};
  /* norms that no rule returns by themselves (the machine versions and the split earthwork steps) belong to a type of work too */
  var EXTRA_TRADE = { et001: 'clear', et004: 'excav', et006: 'excav', et008: 'backfill', et011: 'cart', et013: 'lean', et015: 'concrete', et017: 'concrete', et019: 'concrete', et020: 'concrete', et021: 'concrete',
    et052: 'tile', et136: 'concrete', et056: 'roof', et116: 'kerb', et128: 'fence', et003: 'excav', et005: 'excav', et069: 'plumb', et131: 'excav', et132: 'excav', et133: 'excav', et134: 'excav' };
  var PRESET_OF = {};
  ['et002', 'et003', 'et005', 'et007', 'et009', 'et010', 'et131', 'et132'].forEach(function (k) { PRESET_OF[k] = 'earth_lab'; });
  ['et001', 'et004', 'et006', 'et008', 'et011', 'et133', 'et134'].forEach(function (k) { PRESET_OF[k] = 'earth_mach'; });
  /* every excavation, fill, hardcore, clearing and cart-away norm that has a machine version: manual id -> machine id */
  var MECH_PAIRS = { et002: 'et001', et003: 'et004', et005: 'et006', et007: 'et008', et010: 'et011', et131: 'et133', et132: 'et134' };
  var ALWAYS_MECH = {};
  Object.keys(NORM_RULES).forEach(function (tr) { NORM_RULES[tr].forEach(function (r) { var id = r.length === 1 ? r[0] : r[1]; if (/^et\d/.test(id) && !TRADE_OF_NORM[id]) TRADE_OF_NORM[id] = tr; }); });
  function legacyById(id) { for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].id === id) return TEMPLATES[i]; return null; }
  (NORMS ? NORMS.NORMS : []).forEach(function (n) {
    var tr = TRADE_OF_NORM[n.id] || EXTRA_TRADE[n.id], lg = tr && legacyById(tr), per = {}, crew = {}, maxc = 0, minc = 0;
    if (lg) Object.keys(lg.per || {}).forEach(function (k) { per[k] = lg.per[k]; });
    per[n.unit] = n.out; if (per.def == null || !lg) per.def = n.out;
    Object.keys(n.crew).forEach(function (r) { crew[r] = n.crew[r][1]; maxc += n.crew[r][2]; minc += n.crew[r][0]; });
    var t = { id: n.id, trade: tr || 'misc', cat: n.cat, code: n.code, label: n.name, unit: n.unit, per: per, crew: crew, eq: n.eq ? n.eq : (lg ? lg.eq : {}), preset: PRESET_OF[n.id] || (lg && lg.preset), lo: n.lo, hi: n.hi, grade: n.grade, minCrew: minc, maxCrew: maxc, norm: true };
    NORM_TEMPLATES.push(t); NORM_BY_ID[n.id] = t;
  });
  /* National norms (second library, picked per task): found by id, never listed with the built-in norms.
     The region of the project (p.sched.prod.region, '' = national median) picks the output in effTpl. */
  var NAT_REGIONS = NAT ? NAT.regions : [], NAT_LIST = [];
  (NAT ? NAT.items : []).forEach(function (n) {
    var per = {}; per[n[3]] = n[5]; per.def = n[5];
    var crew = {}, maxc = 0;
    Object.keys(n[7]).forEach(function (r) { crew[r] = n[7][r]; maxc += n[7][r]; });
    var t = { id: n[0], trade: n[4], cat: n[1], code: '', label: n[2], unit: n[3], per: per, crew: crew, eq: n[8], preset: '', lo: n[5], hi: n[5], grade: '', minCrew: 0, maxCrew: maxc, norm: true, nat: true, reg: n[6] };
    NAT_LIST.push(t); NORM_BY_ID[n[0]] = t;
  });
  /* suggested national norm(s) for the common works of the built-in library: own norm id -> national ids, best first (the user approves by picking one) */
  var NAT_PAIR = { et003: ['n004'], et004: ['n005'], et005: ['n010', 'n016'], et006: ['n011'], et131: ['n022'], et133: ['n023'], et132: ['n045'], et009: ['n088'], et013: ['n090'],
    et014: ['n091'], et015: ['n091', 'n101'], et022: ['n158', 'n174'], et129: ['n211', 'n202'],
    et025: ['n230'], et026: ['n229'], et027: ['n228'], et028: ['n256'], et036: ['n353', 'n350'], et037: ['n371', 'n369', 'n370'], et039: ['n360', 'n359'], et046: ['n546', 'n547'],
    et053: ['n264', 'n265', 'n266'], et056: ['n272', 'n273', 'n298'], et060: ['n601', 'n590'], et061: ['n601', 'n590'], et062: ['n592'], et063: ['n595'],
    et043: ['n478', 'n473'], et044: ['n478', 'n473'], et045: ['n504', 'n506'], et047: ['n543', 'n544'], et048: ['n532'], et050: ['n526', 'n527'], et051: ['n525', 'n530'],
    et033: ['n385', 'n390'], et057: ['n451'] };
  function natPair(ownId) { return (NAT_PAIR[ownId] || []).map(function (id) { return NORM_BY_ID[id]; }).filter(Boolean); }
  /* output per crew-day of a national norm in a region (index 0-5 or '' / null for the national median) */
  function natOutput(t, region) {
    var i = region === '' || region == null ? -1 : +region, v = i >= 0 && t.reg ? t.reg[i] : 0;
    return v > 0 ? v : t.per[t.unit];
  }
  /* excavation: the soil class, the depth and the shape (pit / trench or bulk) of the BoQ line pick the manual norm */
  function excavPick(own, both) {
    var rock = /hard\s?-?rock|\bhardrock/.test(own) ? 'et132' : /soft\s?-?rock|\brock\b|boulder/.test(own) ? 'et131' : /hard\s?-?rock|\bhardrock/.test(both) ? 'et132' : /soft\s?-?rock|\brock\b|boulder/.test(both) ? 'et131' : '';
    if (rock) return rock;
    var pit = /\bpits?\b|trench/.test(own) || (!/bulk|reduce|strip/.test(own) && /\bpits?\b|trench/.test(both));
    return pit ? 'et005' : 'et003';
  }
  /* manual or machine: Auto uses the machine from a quantity (default 100 m³) up, always for hardrock */
  function earthMethod(p, tpl, it) {
    var pair = tpl && MECH_PAIRS[tpl.id];
    if (!pair) return tpl;
    var pr = prodOf(p), mode = pr.earth || 'auto', q = parseFloat(it.qty) || 0, th = volumeType(tpl) && it.unit === 'M²' ? thickness(it) : 0;
    if (th) q = q * th;
    var mech = mode === 'mech' || (mode === 'auto' && (ALWAYS_MECH[tpl.id] || q >= (pr.mechMin > 0 ? pr.mechMin : 100)));
    return mech ? NORM_BY_ID[pair] : tpl;
  }
  /* a norm in another unit can still be used when the line gives what is needed to convert it: a thickness (m² to m³) or a size (a count to m²) */
  function convertible(np, it, head) {
    if (np.unit === 'M³' && it.unit === 'M²' && BY_VOLUME[np.trade]) return (thickness(it) || thickness({ desc: head || '' })) > 0;
    if (np.unit === 'M²' && (np.trade === 'lean' || np.id === 'et018' || np.id === 'et019') && it.unit === 'M³') return (thickness(it) || thickness({ desc: head || '' })) > 0;
    if (np.unit === 'M²' && canon(it.unit) === 'Nº') return (sizeArea(it) || sizeArea({ desc: head || '' })) > 0;
    return false;
  }
  var UNIT_DEFAULT = { 'plumb|Nº': [null, 'et069'], 'roof|M': [null, 'et056'], 'elec|M': [/conductor|cable|wire|earth/, 'et076'], 'elec|Nº': [null, 'et071'], 'tile|M': [/sill|cill|threshold|step|nosing/, 'et052'],
    'concrete|M': [/gutter|channel|curb|kerb|drain|gully|ditch|sill|coping|edge|pavement|apron|walk/, 'et021'], 'masonry|M': [/gutter|channel|curb|kerb|drain|gully/, 'et021'], 'pointing|M': [/gutter|channel|curb|kerb|drain|gully/, 'et021'],
    'fence|Nº': [/gate/, 'et128'], 'fire|M': [/cable|wire/, 'et089'], 'hvac|M²': [null, 'et080'], 'drain|Nº': [null, 'et068'], 'formwork|M': [/curb|kerb|gutter|channel|drain/, 'et021'] };
  /* the picked norm is rated in another unit than the line: look for a norm of the same type of work in the line's own unit */
  function unitPick(tpl, rules, it, own, both) {
    for (var i = rules.length - 1; i >= 1; i--) {
      var n = NORM_BY_ID[rules[i][1]];
      if (n && n.unit === canon(it.unit) && (rules[i][0].test(own) || rules[i][0].test(both))) return rules[i][1];
    }
    var d = UNIT_DEFAULT[tpl.id + '|' + canon(it.unit)];
    if (d && (!d[0] || d[0].test(own) || d[0].test(both))) return d[1];
    var def = rules[0][0], dn = NORM_BY_ID[def];
    return dn && dn.unit === canon(it.unit) ? def : null;
  }
  function refine(tpl, it, head) {
    var rules = tpl && NORM_RULES[tpl.id];
    if (!rules) return tpl;
    var own = String(it.desc || '').toLowerCase(), pick = null, wc = /^\s*([wd])\s?-?\d{0,2}\s*[=:\-]\s*(?:size\s*[=:]?\s*)?\d+(?:[.,]\d+)?\s*(?:cm|mm|m)?\s*[x×*]\s*\d/.exec(own);
    if (wc) own = (wc[1] === 'w' ? 'window ' : 'door ') + own;   // a schedule code: W is a window, D a door
    var both = head ? (String(head).toLowerCase() + ' ' + own) : own;
    function scan(text) {
      for (var i = rules.length - 1; i >= 1; i--) {   // later, more specific rules win
        var r = rules[i];
        if (r[2] && r[2].indexOf(canon(it.unit)) < 0) continue;
        if (r[0].test(text)) return r[1];
      }
      return null;
    }
    if (head && /^\s*(complete with|with|including|inclusive of)\b/.test(own)) { own = ''; both = String(head).toLowerCase(); }
    pick = scan(own) || scan(both) || rules[0][0];
    if (pick === '@excav') pick = excavPick(own, both);
    var np = NORM_BY_ID[pick];
    if (np && it.unit && np.unit !== canon(it.unit) && !convertible(np, it, head)) pick = unitPick(tpl, rules, it, own, both) || pick;
    return NORM_BY_ID[pick] || legacyById(pick) || tpl;
  }

  /* the units each type of work is rated in (its norms, its older per-unit figures, and m² lines that state a thickness) */
  var UNITS = null;
  function unitsOf(id) {
    if (!UNITS) {
      UNITS = {};
      var add = function (k, u) { (UNITS[k] = UNITS[k] || {})[u] = 1; };
      NORM_TEMPLATES.forEach(function (n) { add(n.trade, n.unit); });
      TEMPLATES.forEach(function (t) { (t.units || []).forEach(function (u) { add(t.id, u); }); Object.keys(t.per || {}).forEach(function (k) { if (k !== 'def') add(t.id, k); }); });
      Object.keys(BY_VOLUME).forEach(function (k) { add(k, 'M²'); add(k, 'M³'); });
      add('lean', 'M³');
    }
    return UNITS[id];
  }
  /* "150 x 275 cm", "500x400 mm": the area in m² of a size stated in the line (a count of doors, windows, covers) */
  function sizeArea(it) {
    var m = /(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m)\b/i.exec(String(it.desc || ''));
    if (!m) return 0;
    var u2 = m[4].toLowerCase(), u1 = (m[2] || m[4]).toLowerCase(), k = function (u) { return u === 'mm' ? 0.001 : u === 'cm' ? 0.01 : 1; };
    var w = parseFloat(m[1].replace(',', '.')) * k(u1), h = parseFloat(m[3].replace(',', '.')) * k(u2);
    return w >= 0.1 && h >= 0.1 && w <= 20 && h <= 20 ? w * h : 0;
  }
  /* the unit as the norms write it: "KG.", "Kg", "kgs" -> KG; "m2", "1M2", "sq.m" -> M²; "m3", "cu.m" -> M³; "pcs", "nos", "no." -> Nº */
  function normU(u) {
    var k = String(u == null ? '' : u).trim().toUpperCase().replace(/[\s.]+/g, '');
    if (!k) return u;
    if (/^(1?M2|SQM|M²|SQUAREMETERS?)$/.test(k)) return 'M²';
    if (/^(1?M3|CUM|M³|CUBICMETERS?)$/.test(k)) return 'M³';
    if (/^(KGS?|KILOGRAMS?)$/.test(k)) return 'KG';
    if (/^(PCS?|PCE|SETS?|NOS?|NR|N°|NUMBER|EACH|EA|UNITS?|LS)$/.test(k)) return 'Nº';
    return k === 'M' || k === 'ML' || k === 'LM' || k === 'RM' ? 'M' : String(u).trim().toUpperCase().replace(/\.+$/, '');
  }
  function canon(u) { var k = normU(u); return k === 'PCS' || k === 'SET' || k === 'NO' || k === 'LS' ? 'Nº' : k; }
  function sameFamily(a, b) { var g = { 'M': 1, 'M²': 1, 'M³': 1 }; return a === b || (g[a] && g[b]); }
  function compatible(t, it) {
    var us = unitsOf(t.id), u = it && canon(it.unit);
    if (!us || !u || us[u]) return true;
    return u === 'Nº' && !!us['M²'] && sizeArea(it) > 0;
  }
  function matchText(d, u, it) {
    var first = null;
    for (var i = 0; i < TEMPLATES.length; i++) {
      var t = TEMPLATES[i];
      if (t.units && t.units.indexOf(normU(u)) < 0) continue;
      if (t.re.test(d)) { if (!first) first = t; if (!it || compatible(t, it)) return t; }
    }
    return first;
  }
  // an item's own words first; a sub-item such as "a) To footing" also takes the words of the heading above it
  function accessoryOff(t) { return String(t || '').replace(/\b(price (shall )?includ\w*|including|inclusive of|complete with)\b[\s\S]*$/i, '').replace(/[\s,.;:]+$/, ''); }
  function templateOf(item, head) {
    var d = String(item.desc || '').toLowerCase(), u = normU(item.unit);
    if (head) { var hc = String(head).split('\u00a6').map(accessoryOff).filter(function (z) { return z; }).join(' '); if (hc.length >= 12) head = hc; }
    // a section title in capitals ("4. CARPENTRY & JOINERY") must not give its words to the lines below it
    if (head) head = String(head).replace(/^\s*(?:\d+(?:\.\d+)*\.?|[A-Z]\.)\s*[A-Z][A-Z0-9 &,\-\/\.]{3,}?\s+(?=[A-Z][a-z])/, '');
    // "complete with phase bar, fixing accessories and earthing": the accessories of the item above, not a work of their own
    if (head && /^\s*(complete with|with|including|inclusive of)\b/.test(d)) d = String(head).toLowerCase();
    // "Ditto but to chip wood ceiling": the work of the item above, changed as stated
    if (head && /^\s*(ditto|do\b|same as)/.test(d)) d = String(head).toLowerCase() + ' ' + d;
    // a size line under a gate ("Size - 400*250 cm"): the gate, not the steel it is made of
    if (head && u !== 'M²' && /\bgates?\b(?! valve)/i.test(String(head).slice(0, 80)) && !/gate/.test(d)) d = 'gate ' + d;
    // a door / window schedule line ("W1 = 150x200cm", "D2 = 90x210"): the letter says which, the heading says the material
    var wd = /^\s*([wd])\s?-?\d{0,2}\s*(?:[=:\-]|\bsize\b)\s*(?:size\s*[=:]?\s*)?\d+(?:[.,]\d+)?\s*(?:cm|mm|m)?\s*[x×*]\s*\d/.exec(d);
    if (wd) {
      var hw = String(head || '').toLowerCase(), mat = /alumin/.test(hw) ? 'aluminium ' : /metal|steel|ltz|iron/.test(hw) ? 'metal ' : /wood|timber|zigba|flush|panel/.test(hw) ? 'wooden ' : '';
      d = mat + (wd[1] === 'w' ? 'window ' : 'door ') + d;
    }
    // a) / b) lines under a formwork heading are formwork, even when their own words say "concrete bedding"
    // (not under a concrete heading that only mentions the formwork it is cast in)
    if (head && u === 'M²' && /form\s?work|shuttering|strong enough to resist|resist the (wet )?pressure/i.test(head) && !/form\s?work|shuttering|concret/.test(d) && !/concret/.test(String(head).toLowerCase().slice(0, 60))) {
      var mf = matchText('formwork ' + d, u, item);
      if (mf && (mf.trade || mf.id) === 'formwork') return mf;
    }
    // what the price includes ("price shall include ... paint", "including 2 coats of oil paint") is not the work itself
    var core = d.replace(/\b(price (shall )?includ\w*|including|inclusive of|complete with)\b.*$/, '').replace(/[\s,.;:]+$/, '');
    if (core.length >= 12 && core !== d) {
      var c1 = matchText(core, u, item);
      if (c1 && compatible(c1, item)) return c1;
    }
    var m1 = matchText(d, u, item);
    if (m1 && compatible(m1, item)) return m1;
    var m2 = head ? matchText(String(head).toLowerCase() + ' ' + d, u, item) : null;
    return m2 && compatible(m2, item) ? m2 : (m1 || m2);
  }
  // heading text above each sub-item (same nesting rule as the schedule rows)
  function headsOf(p) {
    var out = {}, cur = null, last = null, prevItem = null, run = [], open = false, text = '', nest = (p.sched && p.sched.nest) || {};
    function reset() { cur = last = prevItem = null; run = []; open = false; text = ''; }
    p.boq.forEach(function (i) {
      if (i.kind === 'sum') { reset(); return; }
      if (L.isHeading(i)) {   // a block of description lines (qty 0, no rate) belongs to the item that follows it
        if (!open) { run = []; open = true; }
        run.push(String(i.desc || '')); text = run.join(' \u00a6 ').slice(0, 400); cur = last = i; prevItem = null; return;
      }
      if (!L.isItemRow(i)) { reset(); return; }
      var immediate = open; open = false;
      var isDitto = /^\s*(ditto|do\b|same as)/i.test(String(i.desc || '')), isLetter = /^[a-z]\s?[.)]?$/.test(String(i.no || '').trim()), noNo = !String(i.no || '').trim();
      var fragment = String(i.desc || '').length <= 40 || /^[a-z(]/.test(String(i.desc || '')) || /^(dia|size|approx)/i.test(String(i.desc || ''));
      var nv = nest[String(i.id)], par = nv === 'in' ? last : nv === 'out' ? null : (cur && (noNo || isLetter) ? cur : null);
      if (par) out[String(i.id)] = text; else if (nv !== 'in') cur = null;
      if (!par) {
        // no words of its own for a work type: the block of lines just above, else the item above (fragments, ditto, a) b) c)), else the heading it sits under
        if (noNo && immediate && text) out[String(i.id)] = text;
        else if ((isDitto || isLetter || (noNo && fragment)) && prevItem) out[String(i.id)] = prevItem.desc;
        else if (text) out[String(i.id)] = text;
      }
      if (!isDitto && !isLetter && (!noNo || matchText(String(i.desc || '').toLowerCase(), i.unit))) prevItem = i;
    });
    return out;
  }
  function templateById(id) { if (NORM_BY_ID[id]) return NORM_BY_ID[id]; for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].id === id) return TEMPLATES[i]; return id === 'general' ? DEFAULT_TPL : null; }
  function outputOf(tpl, unit) {
    if (!tpl || !tpl.per) return DEFAULTS[unit] || 20;
    if (tpl.norm && tpl.unit && tpl.unit !== canon(unit) && DEFAULTS[unit]) return DEFAULTS[unit];   // another unit than the norm's: a general figure, flagged
    if (tpl.per[unit] != null) return tpl.per[unit];
    return tpl.per.def;
  }
  // an item measured in m² that states its thickness ("10 cm thick") is a volume for the work types that are rated per m³
  var BY_VOLUME = { concrete: 1, hardcore: 1, backfill: 1, masonry: 1 };
  function volumeType(tpl) { return !!BY_VOLUME[tpl.trade || tpl.id] && tpl.unit !== 'M²'; }   // a slab norm rated in m² takes the line's m² as it is
  function thickness(it) {
    var m = /(\d+(?:\.\d+)?)\s*(cm|mm)\s*(?:thick|thickness|depth|deep)|(?:thick|thickness)\s*(?:of)?\s*(\d+(?:\.\d+)?)\s*(cm|mm)/i.exec(String(it.desc || ''));
    if (!m) return 0;
    var v = parseFloat(m[1] || m[3]), u = (m[2] || m[4]).toLowerCase();
    v = u === 'mm' ? v / 1000 : v / 100;
    return v > 0.01 && v < 2 ? v : 0;
  }
  var MIN_DUR = 0.5;
  function roundDur(d) {
    if (!(d > 0)) return 0.25;
    if (d < 0.5) return Math.max(0.25, Math.ceil(d / 0.25 - 1e-9) * 0.25);
    return Math.round(d * 2) / 2;
  }
  function nkey(s) { return String(s).toLowerCase().replace(/[^a-z]/g, ''); }
  function ensure(list, name, make) {
    var k = nkey(name);
    for (var i = 0; i < list.length; i++) if (nkey(list[i].name) === k || (k === 'foreman' && nkey(list[i].name) === 'forman')) return list[i];
    var x = make(); list.push(x); return x;
  }

  /* ---------- presets: the setup of a project as a named, re-usable set of parts ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var BUILTIN_PRESETS = [
    { id: 'b_building', name: 'Building', builtin: true, note: 'Houses, offices, health posts, schools', parts: {
      prod: { hours: 8, factor: 1, types: {} },
      mp: STD_ROLES.map(function (r) { return { name: r[0], type: r[1], person: '', count: r[1] === 'permanent' ? 1 : 0 }; }),
      eq: STD_EQUIP.map(function (e) { return { name: e[0], source: e[1] }; }),
      cf: { misc: 2, overhead: 7.5, profit: 7.5, defSplit: [65, 15, 3], presets: [], advPct: 20, interim: 3 } } },
    { id: 'b_road', name: 'Road / corridor', builtin: true, note: 'Kerb, cobble, terrazzo, asphalt, hardcore, road marking. Starting figures: adjust to your crews', parts: {
      prod: { hours: 8, factor: 1, types: {
        et102: { gangs: 2 }, et101: { gangs: 2 }, et116: { gangs: 2 }, et115: { gangs: 2 }
      } },
      mp: STD_ROLES.map(function (r) { return { name: r[0], type: r[1], person: '', count: r[1] === 'permanent' ? 1 : 0 }; }).concat([{ name: 'Grader Operator', type: 'temporary', person: '', count: 0 }, { name: 'Roller Operator', type: 'temporary', person: '', count: 0 }]),
      eq: STD_EQUIP.map(function (e) { return { name: e[0], source: e[1] }; }).concat([{ name: 'Grader', source: 'Rental' }, { name: 'Road Roller', source: 'Rental' }]),
      cf: { misc: 2, overhead: 7.5, profit: 7.5, defSplit: [50, 15, 12], presets: [], advPct: 15, interim: 3 } } },
    { id: 'b_rainy', name: 'Rainy season (slower)', builtin: true, note: 'Output about 20% lower on all work', parts: { prod: { hours: 8, factor: 0.8, types: {}, keepTypes: true } } },
    { id: 'b_remote', name: 'Remote site (slower)', builtin: true, note: 'Poor access: output about 15% lower', parts: { prod: { hours: 8, factor: 0.85, types: {}, keepTypes: true } } },
    { id: 'b_fast', name: 'Fast crews', builtin: true, note: 'Experienced crews: output about 15% higher', parts: { prod: { hours: 8, factor: 1.15, types: {}, keepTypes: true } } }
  ];
  var PRESET_PARTS = ['prod', 'mp', 'eq', 'cf'];
  /* built-in presets (not hidden) first, then the user's own */
  function presetLibrary(user, hidden) {
    hidden = hidden || [];
    return BUILTIN_PRESETS.filter(function (b) { return hidden.indexOf(b.id) < 0; }).concat((user || []).map(function (u) { return { id: u.id, name: u.name, parts: u.parts }; }));
  }
  /* a preset from the project's present setup; `want` lists the parts to keep */
  function presetFromProject(p, name, want) {
    var s = p.sched, parts = {};
    want = want || PRESET_PARTS;
    if (want.indexOf('prod') >= 0) parts.prod = clone(prodOf(p));
    if (want.indexOf('mp') >= 0 && s.roles.length) parts.mp = s.roles.map(function (r) { return { name: r.name, type: r.type, person: r.person || '', count: r.count || 0 }; });
    if (want.indexOf('eq') >= 0 && s.equip.length) parts.eq = s.equip.map(function (e) { return { name: e.name, source: e.source }; });
    if (want.indexOf('cf') >= 0) { var c = s.cf; parts.cf = clone({ misc: c.misc, overhead: c.overhead, profit: c.profit, defSplit: c.defSplit, presets: c.presets || [], advPct: c.advPct, interim: c.interim }); }
    return L.sanitizePreset({ name: name, parts: parts });
  }
  var DEFAULT_MODES = { prod: 'replace', mp: 'merge', eq: 'merge', cf: 'replace' };
  /* apply the chosen parts. modes: { prod|mp|eq|cf: 'replace' | 'merge' } (a part left out is not applied). Returns counts. */
  function applyPreset(p, pre, modes) {
    var s = p.sched, pa = pre.parts || {}, out = { prod: 0, mp: 0, eq: 0, cf: 0, removed: 0 };
    if (modes.prod && pa.prod) {
      var cur = clone(prodOf(p)), src = pa.prod;
      if (modes.prod === 'replace') {
        cur.hours = src.hours; cur.factor = src.factor;
        if (!src.keepTypes) cur.types = clone(src.types || {});
        else Object.keys(src.types || {}).forEach(function (k) { cur.types[k] = clone(src.types[k]); });
      } else {
        if (cur.hours === 8) cur.hours = src.hours;
        if (cur.factor === 1) cur.factor = src.factor;
        Object.keys(src.types || {}).forEach(function (k) { if (!cur.types[k]) cur.types[k] = clone(src.types[k]); });
      }
      s.prod = L.sanitizeProd(cur); out.prod = 1;
    }
    function sync(list, items, mode, make, copy, usedIds) {
      var seen = {};
      items.forEach(function (it) {
        var ex = null, k = nkey(it.name);
        for (var i = 0; i < list.length; i++) if (nkey(list[i].name) === k || (k === 'foreman' && nkey(list[i].name) === 'forman')) { ex = list[i]; break; }
        seen[ex ? ex.id : 'new' + k] = true;
        if (ex) { if (mode === 'replace') copy(ex, it); }
        else { list.push(make(it)); out[list === s.roles ? 'mp' : 'eq'] += 1; }
        if (ex) seen[ex.id] = true;
      });
      if (mode === 'replace') {   // drop what the preset does not have, unless a task uses it
        for (var j = list.length - 1; j >= 0; j--) {
          var keep = false, x = list[j];
          items.forEach(function (it) { if (nkey(it.name) === nkey(x.name)) keep = true; });
          if (!keep && !usedIds[String(x.id)]) { list.splice(j, 1); out.removed += 1; }
        }
      }
    }
    var usedR = {}, usedE = {};
    Object.keys(s.tasks).forEach(function (k) { Object.keys(s.tasks[k].mp || {}).forEach(function (r) { usedR[r] = true; }); Object.keys(s.tasks[k].eq || {}).forEach(function (r) { usedE[r] = true; }); });
    if (modes.mp && pa.mp) sync(s.roles, pa.mp, modes.mp, function (it) { return { id: L.newId(), name: it.name, type: it.type, person: it.person || '', count: it.count || 0 }; }, function (ex, it) { ex.type = it.type; ex.person = it.person || ex.person; ex.count = it.count; }, usedR);
    if (modes.eq && pa.eq) sync(s.equip, pa.eq, modes.eq, function (it) { return { id: L.newId(), name: it.name, source: it.source }; }, function (ex, it) { ex.source = it.source; }, usedE);
    if (modes.cf && pa.cf) {
      var cf = s.cf, sc = pa.cf;
      if (modes.cf === 'replace') { cf.misc = sc.misc; cf.overhead = sc.overhead; cf.profit = sc.profit; cf.defSplit = sc.defSplit.slice(); cf.advPct = sc.advPct; cf.interim = sc.interim; cf.legacy = false; cf.presets = clone(sc.presets || []); }
      else {
        cf.presets = cf.presets || [];
        (sc.presets || []).forEach(function (q) {
          if (cf.presets.length >= 8 || cf.presets.some(function (z) { return nkey(z.name) === nkey(q.name); })) return;
          var c2 = clone(q); if (cf.presets.some(function (z) { return z.id === c2.id; })) c2.id = L.newId(); cf.presets.push(c2);
        });
      }
      out.cf = 1;
    }
    return out;
  }

  /* ---------- productivity assumptions ----------
     p.sched.prod = { hours, factor, types: { <type id>: { per:{unit:output}, crew:{role:n}, eq:{machine:n}, preset } } }
     Only what you changed is stored; everything else comes from TEMPLATES. */
  /* the user's own norms (project.sched.prod.custom) join the library while that project is in use */
  var CUSTOM_REF = null, CUSTOM_T = [];
  function registerCustom(list) {
    CUSTOM_T.forEach(function (t) { delete NORM_BY_ID[t.id]; var i = NORM_TEMPLATES.indexOf(t); if (i >= 0) NORM_TEMPLATES.splice(i, 1); });
    CUSTOM_T = []; CUSTOM_REF = list;
    (list || []).forEach(function (q) {
      var per = {}; per[q.unit] = q.out; per.def = q.out;
      var t = { id: q.id, trade: 'misc', cat: 'My norms', code: '', label: q.name, unit: q.unit, per: per, crew: q.crew || {}, eq: q.eq || {}, preset: '', lo: q.out, hi: q.out, grade: '', minCrew: 0, maxCrew: 0, norm: true, custom: true, note: q.note || '' };
      CUSTOM_T.push(t); NORM_TEMPLATES.push(t); NORM_BY_ID[q.id] = t;
    });
  }
  function prodOf(p) {
    var pr = p.sched.prod || { hours: 8, factor: 1, maxDays: 20, earth: 'auto', mechMin: 100, types: {} };
    if (pr.custom !== CUSTOM_REF) registerCustom(pr.custom);
    return pr;
  }
  function effTpl(p, tpl) {
    var pr0 = prodOf(p), o = pr0.types[tpl.id];
    if (tpl.nat && pr0.region !== '' && pr0.region != null && natOutput(tpl, pr0.region) !== tpl.per[tpl.unit]) {
      var rg = {}; Object.keys(tpl).forEach(function (k) { rg[k] = tpl[k]; });
      rg.per = {}; rg.per[tpl.unit] = natOutput(tpl, pr0.region); rg.per.def = rg.per[tpl.unit];
      tpl = rg;
    }
    if (!o) return tpl;
    var e = {};
    Object.keys(tpl).forEach(function (k) { e[k] = tpl[k]; });
    if (o.per) { e.per = {}; Object.keys(tpl.per || {}).forEach(function (k) { e.per[k] = tpl.per[k]; }); Object.keys(o.per).forEach(function (k) { e.per[k] = o.per[k]; }); }
    if (o.crew) e.crew = o.crew;
    if (o.eq) e.eq = o.eq;
    if (o.preset != null) e.preset = o.preset;
    if (o.gangs > 0) e.gangs = o.gangs;
    return e;
  }
  /* the output per crew-day the generator uses: 8 hours and a factor of 1 give the table figure */
  function speedOf(p) { var pr = prodOf(p); return (pr.hours / 8) * pr.factor; }

  /* ---------- trade logic ----------
     For each type of work: which other types it follows, with what kind of link. f = overlap as a part of the predecessor's
     duration (an SS link waits f * its duration); lag is in working days. Every link points to a type that comes earlier in
     the building order, so the links cannot loop. Items of one type are chained in BoQ order (one crew). */
  var TRADE = {
    demol: [{ t: ['mobil'], type: 'FS' }],
    clear: [{ t: ['demol', 'mobil'], type: 'FS' }],
    excav: [{ t: ['clear', 'demol', 'mobil'], type: 'FS' }],
    drain: [{ t: ['excav', 'clear', 'mobil'], type: 'FS' }],
    septic: [{ t: ['excav', 'clear', 'mobil'], type: 'FS' }],
    termite: [{ t: ['backfill', 'hardcore', 'excav'], type: 'FS' }],
    kerb: [{ t: ['hardcore', 'backfill', 'excav', 'clear'], type: 'FS' }],
    cobble: [{ t: ['kerb', 'hardcore', 'backfill', 'excav'], type: 'FS' }],
    asphalt: [{ t: ['kerb', 'hardcore', 'backfill', 'excav'], type: 'FS' }],
    fence: [{ t: ['clear', 'mobil'], type: 'FS' }],
    waterproof: [{ t: ['concrete', 'hcb'], type: 'FS' }],
    tank: [{ t: ['concrete', 'hcb'], type: 'FS' }],
    ceiling: [{ t: ['roof', 'plaster', 'hcb'], type: 'FS' }, { t: ['elec'], type: 'FS' }, { t: ['plumb'], type: 'FS' }, { t: ['hvac'], type: 'FS' }],
    skirting: [{ t: ['tile', 'plaster'], type: 'FS' }],
    cart: [{ t: ['excav'], type: 'SS', lag: 1 }, { t: ['excav'], type: 'FF', lag: 1 }],
    masonry: [{ t: ['excav', 'mobil'], type: 'FS' }],
    backfill: [{ t: ['masonry', 'excav', 'mobil'], type: 'FS' }],
    hardcore: [{ t: ['backfill', 'masonry', 'excav', 'mobil'], type: 'FS' }],
    lean: [{ t: ['hardcore', 'backfill', 'masonry', 'excav', 'mobil'], type: 'FS' }],
    formwork: [{ t: ['lean', 'hardcore', 'backfill', 'masonry', 'excav', 'mobil'], type: 'FS' }],
    rebar: [{ t: ['formwork'], type: 'SS', lag: 1 }, { t: ['lean', 'hardcore', 'backfill', 'masonry', 'excav', 'mobil'], type: 'FS' }],
    concrete: [{ t: ['formwork'], type: 'FS' }, { t: ['rebar'], type: 'FS' }],
    hcb: [{ t: ['concrete'], type: 'SS', f: 0.5 }, { t: ['concrete'], type: 'FF', lag: 1 }],
    roof: [{ t: ['hcb', 'concrete'], type: 'SS', f: 0.7 }, { t: ['hcb', 'concrete'], type: 'FF', lag: 1 }, { t: ['rooftruss'], type: 'FS', all: true }, { t: ['steel', 'carp'], type: 'FS', sec: true }],
    carp: [{ t: ['hcb', 'concrete'], type: 'FS' }],
    joiner: [{ t: ['plaster', 'hcb'], type: 'FS' }],
    rooftruss: [{ t: ['hcb', 'concrete', 'masonry'], type: 'FS' }],
    plaster: [{ t: ['hcb', 'masonry', 'concrete'], type: 'SS', f: 0.5 }, { t: ['hcb', 'masonry', 'concrete'], type: 'FF', lag: 1 }, { t: ['elec'], type: 'FS', all: true }, { t: ['plumb'], type: 'FS', all: true }, { t: ['metal'], type: 'FS' }, { t: ['roof'], type: 'FS', all: true }],
    /* rendering follows the plaster; fascia boards go on the finished trusses and purlins; the screed goes in once the slab and the roof are on */
    render: [{ t: ['plaster'], type: 'FS' }, { t: ['hcb', 'masonry'], type: 'FS' }],
    fascia: [{ t: ['rooftruss'], type: 'FS', all: true }, { t: ['hcb', 'concrete'], type: 'FS' }],
    screed: [{ t: ['concrete'], type: 'FS', all: true }, { t: ['roof'], type: 'FS', all: true }, { t: ['plaster'], type: 'FS' }, { t: ['hardcore', 'backfill'], type: 'FS' }],
    /* window sills, pavement around the building and the half-ditch are the last outside work */
    extwork: [{ t: ['paint'], type: 'FS', all: true }, { t: ['roof'], type: 'FS', all: true }, { t: ['render', 'plaster'], type: 'FS', all: true }, { t: ['hcb', 'concrete'], type: 'FS' }],
    pointing: [{ t: ['masonry', 'hcb'], type: 'FS' }],
    plumb: [{ t: ['hcb', 'masonry', 'concrete'], type: 'SS', f: 0.4 }],
    elec: [{ t: ['hcb', 'masonry', 'concrete'], type: 'SS', f: 0.4 }],
    hvac: [{ t: ['hcb', 'masonry', 'concrete'], type: 'SS', f: 0.4 }],
    fire: [{ t: ['hcb', 'masonry', 'concrete'], type: 'SS', f: 0.4 }],
    elv: [{ t: ['hcb', 'masonry', 'concrete'], type: 'SS', f: 0.4 }],
    plant: [{ t: ['hcb', 'concrete'], type: 'FS' }],
    lightning: [{ t: ['roof', 'concrete', 'hcb'], type: 'FS' }],
    /* fixtures, devices and fittings go in after the finishes */
    plumbfit: [{ t: ['tile', 'paint', 'plaster'], type: 'FS' }],
    elecfit: [{ t: ['tile', 'paint', 'plaster'], type: 'FS', all: true }],
    steel: [{ t: ['concrete', 'masonry'], type: 'FS' }],
    road: [{ t: ['hardcore', 'backfill', 'excav', 'clear'], type: 'FS' }],
    landsc: [{ t: ['fence', 'asphalt', 'cobble', 'kerb', 'paint', 'plaster'], type: 'FS' }],
    cleanup: [{ t: ['extwork'], type: 'FS' }, { t: ['paint'], type: 'FS' }, { t: ['tile'], type: 'FS' }, { t: ['elecfit'], type: 'FS' }, { t: ['plumbfit'], type: 'FS' }, { t: ['landsc'], type: 'FS' }, { t: ['asphalt', 'cobble'], type: 'FS' }],
    metal: [{ t: ['hcb', 'concrete'], type: 'FS' }],   // frames are fixed before the plaster
    glaze: [{ t: ['metal'], type: 'FS' }, { t: ['plaster', 'hcb'], type: 'FS', all: true }],
    tile: [{ t: ['plaster', 'hcb', 'concrete'], type: 'FS' }, { t: ['waterproof'], type: 'FS' }],
    paint: [{ t: ['plaster', 'carp', 'joiner', 'roof', 'hcb'], type: 'FS' }, { t: ['render'], type: 'FS' }, { t: ['ceiling'], type: 'FS' }, { t: ['glaze'], type: 'FS' }]
  };

  var SEQ_OF = { et034: 'rooftruss', et035: 'rooftruss', et036: 'rooftruss', et068: 'plumbfit', et069: 'plumbfit', et072: 'elecfit', et073: 'elecfit', et074: 'elecfit', et070: 'elecfit',
    et078: 'elecfit', et079: 'hvac', et081: 'elecfit', et083: 'elecfit', et086: 'elecfit', et087: 'elecfit', et088: 'elecfit' };
  function seqOf(bt, it) {
    var dsc = String((it && it.desc) || '');
    if (bt.id === 'et085' && /extinguish/i.test(dsc)) return 'plumbfit';   // extinguishers are hung at the end
    // work in the order a building is finished: rendering after plaster, screed after slab and roof, fascia after the trusses
    if (bt.id === 'et045' && /render|rough\s?cast/i.test(dsc)) return 'render';
    if (bt.id === 'et046') return 'screed';
    if (bt.id === 'et037') return 'fascia';
    if ((bt.id === 'et021' || bt.id === 'et100' || bt.id === 'et104') && /sill|cill|around the (building|house)|half\s?-?ditch|apron/i.test(dsc)) return 'extwork';
    // first fix: wires in the conduits and the earth system go in before the plaster, the devices after the paint
    if ((bt.id === 'et074' || bt.id === 'et073' || bt.id === 'et072') && /points?\b.{0,40}(fed|wired|wiring|cabling)|terminal points|wiring/i.test(dsc)) return 'elec';
    if (bt.id === 'et093' && /earth/i.test(dsc)) return 'elec';
    return SEQ_OF[bt.id] || bt.trade || bt.id;
  }

  /* ---------- structural ladder: lean, footings, columns, stone foundation, grade beams, slab, elevation columns, tie beams, blockwork ---------- */
  var RE_FOOT = /footing|isolated|pad foundation|\braft\b/, RE_STONE = /ma?sso?nary|stone|foundation wall/, RE_TIE = /tie beam|lintel|top beam|roof beam|ring beam/,
      RE_GRADE = /grade beam|plinth|ground beam|foundation beam|strap beam/, RE_OUT = /roof slab|suspended|stair|landing|canopy|sunshade|cantilever|water tank|septic|retaining|parapet/;
  var NOT_LAD = { et130: 1, et021: 1, et100: 1, et104: 1, et020: 1, et046: 1, et032: 1, et028: 1 };
  function leanRank(t) {
    if (RE_FOOT.test(t)) return 1;
    if (RE_STONE.test(t)) return 4;
    if (/grade|plinth|beam|axis/.test(t)) return 6.5;
    if (/slab|floor|pavement|hardcore|blinding/.test(t)) return 7.5;
    return 0.5;
  }
  /* kind and rank of one item; null when it is not part of the ladder. sub: the item sits under a sub-structure heading */
  function ladderOf(x) {
    var own = String(x.own || '').toLowerCase(), all = (own + ' ' + String(x.head || '')).toLowerCase(), nid = x.nid || '', sub = !!x.sub, k = null, r = null;
    if (NOT_LAD[nid]) return null;
    if (x.type === 'hcb') return { kind: 'hcb', rank: 11 };
    if (x.type === 'masonry') return nid === 'et029' || nid === 'et030' ? { kind: 'masonry', rank: nid === 'et030' || /below/.test(own) ? 5 : 6 } : null;
    if (x.type === 'formwork') k = 'formwork'; else if (x.type === 'rebar') k = 'rebar'; else if (x.type === 'concrete' || x.type === 'lean') k = 'concrete'; else return null;
    if (k === 'formwork' || k === 'concrete') {
      if (/lean|blinding|plain concrete|bedding|cushion|\bc-?[57]\b/.test(own)) { r = leanRank(own); if (k === 'concrete') k = 'lean'; return { kind: k, rank: r, bed: true }; }
    }
    if (x.type === 'lean') return { kind: 'lean', rank: leanRank(all) };
    var t = own;
    for (var pass = 0; pass < 2 && r == null; pass++, t = all) {
      if (RE_OUT.test(t)) r = 10.5;
      else if (RE_TIE.test(t)) r = 10;
      else if (RE_GRADE.test(t)) r = 7;
      else if (RE_FOOT.test(t) && !/column/.test(t)) r = 2;
      else if (/column/.test(t)) r = RE_FOOT.test(t) || sub ? 3 : 9;
      else if (/\bbeam/.test(t)) r = sub ? 7 : 10;
      else if (/slab|floor|pavement|apron/.test(t)) r = 8;
    }
    if (r == null && k !== 'rebar') {   // the norm says what it is
      r = { et014: 2, et015: 2, et016: sub ? 3 : 9, et017: sub ? 3 : 9, et018: 8, et019: 8, et022: 2, et023: sub ? 3 : 9, et129: 8 }[nid];
    }
    return { kind: k, rank: r == null ? null : r };
  }
  var KIND_ORDER = { lean: 0, rebar: 1, formwork: 2, concrete: 3, masonry: 3 };
  /* the ladder is one chain for the whole BoQ; with a crew of its own for each top-level group (parallel) every group gets its own */
  function applyLadder(list, out, opts) {
    if (!opts.parallel) return ladderIn(list, out, opts, null);
    var seen = [];
    list.forEach(function (x) { if (x.nid && x.own != null && ladderOf(x) && seen.indexOf(x.g0) < 0) seen.push(x.g0); });
    seen.forEach(function (g) { ladderIn(list, out, opts, { g0: g }); });
  }
  function ladderIn(list, out, opts, scope) {
    var L2 = [], byId = {};
    list.forEach(function (x) {
      var d = x.nid && x.own != null && (!scope || x.g0 === scope.g0) ? ladderOf(x) : null;
      if (d) { x.lad = d; L2.push(x); byId[x.id] = x; }
    });
    if (!L2.length) return;
    // a rebar line has no element of its own: it follows the concrete and formwork of its own heading
    L2.forEach(function (x) {
      if (x.lad.kind !== 'rebar' || x.lad.rank != null) return;
      var g = L2.filter(function (y) { return y.lad.rank != null && !y.lad.bed && (y.lad.kind === 'concrete' || y.lad.kind === 'formwork') && (y.g1 >= 0 ? y.g1 === x.g1 : y.g0 === x.g0); });
      if (g.length) x.lad.rank = Math.min.apply(null, g.map(function (y) { return y.lad.rank; }));
      else x.lad.rank = null;
    });
    var items = L2.filter(function (x) { return x.lad.rank != null; });
    if (!items.length) return;
    items.sort(function (a, b) { return a.lad.rank - b.lad.rank || KIND_ORDER[a.lad.kind] - KIND_ORDER[b.lad.kind] || a.k - b.k; });
    var ranks = [];
    items.forEach(function (x) { if (ranks.indexOf(x.lad.rank) < 0) ranks.push(x.lad.rank); });
    var inLad = {};
    items.forEach(function (x) { inLad[x.id] = 1; });
    var cure = opts.cure == null ? 7 : opts.cure;
    // earthworks and site set-up stay as the trade rules had them; hardcore and fill also come before the slab
    var EARLY = { excav: 1, clear: 1, demol: 1, mobil: 1, cart: 1 };
    var typeOf = {};
    list.forEach(function (x) { typeOf[x.id] = x.type; });
    items.forEach(function (x) {
      var keep = (out[x.id] || []).filter(function (q) { return !inLad[q.id] && (EARLY[typeOf[q.id]] || (x.lad.rank >= 7.5 && /^(hardcore|backfill|masonry)$/.test(typeOf[q.id]))); });
      if (!keep.length) {   // nothing of the site set-up left: after the last excavation (else clearing, else mobilisation) that comes before it
        var base = null;
        ['excav', 'clear', 'demol', 'mobil'].forEach(function (tp) {
          if (base) return;
          var c = list.filter(function (y) { return y.type === tp; }), before = c.filter(function (y) { return y.k < x.k; });
          base = before.length ? before[before.length - 1] : c[c.length - 1] || null;
        });
        if (base) keep.push({ id: base.id, type: 'FS', lag: 0 });
      }
      out[x.id] = keep;
    });
    function add(x, target, type, lag) {
      if (!target || target.id === x.id) return;
      if ((out[x.id] = out[x.id] || []).some(function (q) { return q.id === target.id && q.type === type; })) return;
      out[x.id].push({ id: target.id, type: type, lag: lag || 0 });
    }
    var prevFinals = [];
    ranks.forEach(function (rk) {
      if (rk >= 11) return;
      var G = items.filter(function (x) { return x.lad.rank === rk; }), R = G.filter(function (x) { return x.lad.kind === 'rebar'; }), F = G.filter(function (x) { return x.lad.kind === 'formwork'; }),
          C = G.filter(function (x) { return x.lad.kind === 'concrete' || x.lad.kind === 'lean' || x.lad.kind === 'masonry'; });
      // the bars are fixed while the last pour is made; the formwork goes up once that pour is done, a day after the bars were started
      R.forEach(function (x, i) { if (i) add(x, R[i - 1], 'FS', 0); else prevFinals.forEach(function (f) { add(x, f, 'SS', 1); }); });
      F.forEach(function (x, i) {
        if (i) add(x, F[i - 1], 'FS', 0);
        else { if (R.length) add(x, R[0], 'SS', 1); prevFinals.forEach(function (f) { add(x, f, 'FS', 0); }); }
      });
      C.forEach(function (x, i) {
        if (i) add(x, C[i - 1], 'FS', 0);
        else {
          if (F.length) F.forEach(function (f) { add(x, f, 'FS', 0); }); else if (!R.length) prevFinals.forEach(function (f) { add(x, f, 'FS', 0); });
          R.forEach(function (r) { add(x, r, 'FS', 0); });
        }
      });
      // the ground slab (and its bed) waits for the hardcore, backfill and termite treatment under it
      if (rk >= 7.5 && rk < 9 && G.length) {
        var first = G[0];
        ['hardcore', 'backfill', 'termite'].forEach(function (tp) {
          var c = list.filter(function (y) { return y.type === tp && y.id !== first.id && (!scope || y.g0 === scope.g0); });
          var near = c.filter(function (y) { return y.g1 === first.g1; });
          if (!near.length) near = c;
          var best = null, bd = 1e9;
          near.forEach(function (y) { var d = Math.abs(y.k - first.k) + (y.k > first.k ? 0.5 : 0); if (d < bd) { bd = d; best = y; } });
          add(first, best, 'FS', 0);
        });
      }
      var fin = C.length ? [C[C.length - 1]] : G.slice(-1);
      prevFinals = fin;
    });
    // blockwork waits for the highest concrete, its curing and its formwork removal
    var H = items.filter(function (x) { return x.lad.kind === 'hcb'; });
    if (H.length) {
      var top = null;
      items.forEach(function (x) { if (x.lad.kind === 'concrete' && x.lad.rank < 11 && x.lad.rank !== 10.5 && (!top || x.lad.rank > top.lad.rank || (x.lad.rank === top.lad.rank && x.k > top.k))) top = x; });
      H.forEach(function (x, i) {
        if (i) add(x, H[i - 1], 'FS', 0);
        else if (top) { add(x, top, 'FS', cure); (out[x.id] = out[x.id] || []); }
        else prevFinals.forEach(function (f) { add(x, f, 'FS', 0); });
      });
    }
  }
  /* links for the items in `list` ([{ id, type, dur, g0, g1 }] in BoQ order); returns { id: [links] } */
  function tradeLinks(list, opts) {
    opts = opts || {};
    var out = {};
    function nearest(cands, k) {   // the candidate closest to position k, the earlier one when equal
      var best = null, bd = 1e9;
      cands.forEach(function (c) { var d = Math.abs(c.k - k) + (c.k > k ? 0.5 : 0); if (d < bd) { bd = d; best = c; } });
      return best;
    }
    list.forEach(function (x, k) {
      var links = [];
      function add(target, type, lag) {
        if (!target || target.id === x.id) return;
        if (links.some(function (q) { return q.id === target.id && q.type === type; })) return;
        links.push({ id: target.id, type: type, lag: lag });
      }
      var rules = TRADE[x.type] || [];
      rules.forEach(function (rule) {
        var hit = null, hitAll = null;
        for (var i = 0; i < rule.t.length && !hit; i++) {
          var cands = list.filter(function (y) { return y.type === rule.t[i] && y.id !== x.id; });
          var scopes = rule.sec ? [cands.filter(function (y) { return y.g1 === x.g1; })] : [cands.filter(function (y) { return y.g1 === x.g1; }), cands.filter(function (y) { return y.g0 === x.g0; }), cands.filter(function (y) { return y.k < k; })];
          for (var sc = 0; sc < scopes.length && !hit; sc++) if (scopes[sc].length) { hit = nearest(scopes[sc], k); if (rule.all) hitAll = scopes[sc]; }
        }
        if (!hit) return;
        var lag = rule.lag || 0;
        if (rule.f) lag = Math.round(rule.f * hit.dur);
        add(hit, rule.type, lag);
        if (hitAll) hitAll.forEach(function (y) { add(y, rule.type, lag); });
      });
      // the same kind of work follows the one before it (one crew)
      var prevSame = null;
      for (var j = k - 1; j >= 0; j--) if (list[j].type === x.type && (!opts.parallel || list[j].g0 === x.g0)) { prevSame = list[j]; break; }
      add(prevSame, 'FS', 0);
      // nothing to follow: go after the item before it, except the very first
      if (!links.length && k > 0 && !ROOTS[x.type]) { add(list[k - 1], 'FS', 0); links.forEach(function (q) { q.fb = true; }); }
      out[x.id] = links;
    });
    applyLadder(list, out, opts);
    breakLoops(out);
    return out;
  }
  /* site set-up work has nothing before it: it is not chained to the item above it */
  var ROOTS = { mobil: 1, demol: 1, clear: 1 };
  /* a BoQ in an odd order can still make a loop (the "follow the item above" fallback, or a ladder link against the trade links):
     cut the links that close a loop, a fallback link first, so the schedule always has a finish date */
  function breakLoops(out) {
    var state = {}, stack = [];
    function visit(id) {
      state[id] = 1; stack.push(id);
      var ls = out[id] || [];
      for (var i = 0; i < ls.length; i++) {
        var q = ls[i], sv = state[q.id];
        if (sv === 1) {
          var at = stack.indexOf(String(q.id)), cut = null;
          if (at < 0) at = stack.indexOf(q.id);
          for (var j = at; j < stack.length && !cut; j++) {
            var from = stack[j], to = j + 1 < stack.length ? stack[j + 1] : id;
            var e = (out[from] || []).filter(function (z) { return String(z.id) === String(to) && z.fb; })[0];
            if (e) cut = { from: from, e: e };
          }
          if (!cut) cut = { from: id, e: q };
          out[cut.from] = out[cut.from].filter(function (z) { return z !== cut.e; });
          if (cut.from === id) { ls = out[id]; i--; continue; }
          state[id] = 0; stack.pop(); return false;   // start again from the top
        }
        if (!sv && out[q.id] && visit(q.id) === false) { state[id] = 0; stack.pop(); return false; }
      }
      state[id] = 2; stack.pop(); return true;
    }
    for (var guard = 0; guard < 5000; guard++) {
      state = {}; stack = [];
      var again = false;
      Object.keys(out).forEach(function (id) { if (!again && !state[id] && visit(id) === false) again = true; });
      if (!again) break;
    }
    Object.keys(out).forEach(function (id) { out[id].forEach(function (q) { delete q.fb; }); });
  }

  /* opts: { only: 'all' | 'empty', end: 'YYYY-MM-DD' }. Fills p.sched in place. Returns a summary. */
  /* duration and crew of one task for g gangs of the activity's norm crew. A task that needs less than half a gang-day gets a
     smaller crew (never fewer than two people), so man-days follow the quantity. Site staff (foreman, surveyor...) are not in
     a gang: they are the permanent roles of the project and are counted once for the whole site. */
  function isPermanentRole(n) { var pm = STD_ROLES.filter(function (r) { return r[0] === n; })[0]; return !!(pm && pm[1] === 'permanent'); }
  function crewPlan(x, g) {
    g = Math.max(0.5, Math.min(10, Math.round(g * 2) / 2));
    var crew = x.tpl.crew || {}, names = Object.keys(crew).filter(function (n) { return x.tpl.id === 'mobil' || !isPermanentRole(n); });
    var raw = x.qty / (x.per * g), f = Math.min(1, raw / MIN_DUR), full = 0, cnt = {}, got = 0;
    names.forEach(function (n) { full += crew[n] * g; cnt[n] = crew[n] > 0 ? Math.max(f < 1 ? 0 : 1, Math.round(crew[n] * g * f)) : 0; got += cnt[n]; });
    if (f >= 1 && names.length > 1) {
      /* whole people per role, but the total stays at the gang's size: the roles with the largest fractions round up (3 roles that all round up would otherwise add a worker and shorten the task) */
      var tgt = Math.round(full), fl = {}, left;
      names.forEach(function (n) { fl[n] = Math.floor(crew[n] * g + 1e-9); });
      got = names.reduce(function (a, n) { return a + fl[n]; }, 0); left = tgt - got;
      names.slice().sort(function (a, b) { return (crew[b] * g - fl[b]) - (crew[a] * g - fl[a]); }).forEach(function (n) { if (left > 0 && crew[n] * g - fl[n] > 1e-9) { fl[n] += 1; left -= 1; } });
      names.forEach(function (n) { cnt[n] = crew[n] > 0 ? Math.max(1, fl[n]) : 0; });
      got = names.reduce(function (a, n) { return a + cnt[n]; }, 0);
    }
    if (f < 1 && full > 0) {
      var order = names.slice().sort(function (a, b) { return crew[b] - crew[a]; }), want = Math.min(Math.max(2, Math.round(x.tpl.minCrew || 0)), Math.round(full));
      for (var k = 0; got < want && k < 12; k++) { cnt[order[k % order.length]] += 1; got += 1; }
    }
    var ratio = full > 0 ? Math.max(got / full, 0.01) : 1, out = {};
    names.forEach(function (n) { if (cnt[n] > 0) out[n] = cnt[n]; });
    return { dur: roundDur(x.qty / (x.per * g * ratio)), crew: out, gangs: g };
  }
  /* gangs when the type does not fix them: one gang, or more when a task would run longer than the longest task allowed
     (Productivity: longest task), up to 4 gangs */
  function autoGangs(p, x) {
    var md = prodOf(p).maxDays;
    if (!(md > 0) || !(x.per > 0)) return 1;
    return Math.max(1, Math.min(4, Math.ceil(x.qty / x.per / md * 2) / 2));
  }
  /* the plan data of one BoQ item (type, output, quantity), as generate uses it */
  /* the biggest floor-type area of the BoQ (slab, floor, screed, hardcore, pavement, lean concrete in m²); a thin layer in m³ that works out
     to much more than that is probably a line in m² with the wrong unit. 0 -> no way to tell (never warns) */
  function floorArea(p) {
    var m = Infinity, any = false;
    (p.boq || []).forEach(function (i) { if (canon(i.unit) === 'M²' && i.qty > 0 && /slab|floor|screed|hard\s?core|pavement|lean|blinding/i.test(String(i.desc || ''))) { m = any ? Math.max(m, i.qty) : i.qty; any = true; } });
    return any ? m : Infinity;
  }
  /* the unit the general output (per.def) of a type of work is counted in; '' = not known */
  function defUnit(t) {
    if (t.units) return canon(t.units[0]);
    var r = NORM_RULES[t.id], n = r && NORM_BY_ID[r[0][0] === '@excav' ? 'et003' : r[0][0]];
    return n ? n.unit : '';
  }
  /* the norm of a BoQ item for a rate analysis: output per day in the unit of the item, crew and equipment. When the general figure is for another unit,
     the norm in the item's own unit is used, or the figure is converted with the thickness or size in the wording, as in the schedule; else the output is left empty (0) */
  function normOf(item, head) {
    var t = templateOf(item, head) || DEFAULT_TPL, kind = t.id, u = canon(item.unit), per = t.per || {}, own = per[item.unit] || per[u] || (t.units && t.units.indexOf(u) >= 0 && normU(item.unit) !== 'LS' ? per.def : 0), du = defUnit(t), out = own || per.def || 0;
    var th = u === 'M²' && BY_VOLUME[t.id] ? thickness(item) || thickness({ desc: head || '' }) : 0;
    if (t.id !== 'general' && u && (th || (!own && du && du !== u))) {
      var n = refine(t, item, head), sz = sizeArea(item) || sizeArea({ desc: head || '' }), th3 = thickness(item) || thickness({ desc: head || '' });
      out = 0;
      if (n && n.norm) {
        if (n.unit === u) out = n.per[u];
        else if (n.unit === 'M³' && th) out = n.per['M³'] / th;
        else if (n.unit === 'M²' && u === 'Nº' && sz) out = n.per['M²'] / sz;
        else if (n.unit === 'M²' && u === 'M³' && th3 && convertible(n, item, head)) out = n.per['M²'] * th3;
        if (out) t = n;
      } else if (th) out = (per['M³'] || per.def) / th;
      out = Math.round(out * 100) / 100;
    }
    return { id: kind, label: t.label, unit: t.per && t.norm ? item.unit : t.unit || item.unit, out: out, crew: t.crew || {}, eq: t.eq || {} };
  }
  function planOf(p, it, heads, typeId) {
    var pr = prodOf(p), ra = typeId === 'ra' || (!typeId && pr.source === 'ra') ? raTemplate(p, it, heads) : null, base;
    if (typeId === 'ra') typeId = '';   // asked for the analysis but the item has none (any more): the usual norm
    if (ra) base = ra;
    else {
      base = typeId ? templateById(typeId) : refine(templateOf(it, heads[String(it.id)]), it, heads[String(it.id)]);
      if (base && !typeId) base = earthMethod(p, base, it);
      /* a norm in a count unit for a line in metres or the other way round is a wrong trade, not a unit to convert: general work */
      if (base && !typeId && base.norm && it.unit && base.unit !== canon(it.unit) && !convertible(base, it, heads[String(it.id)]) && !sameFamily(base.unit, canon(it.unit))) base = null;
      /* source = national norms: the suggested national norm of the usual norm, when there is one in the unit of the line */
      if (base && !typeId && pr.source === 'nat' && !base.nat) { var np = natPair(base.id).filter(function (q) { return q.unit === canon(it.unit); })[0]; if (np) base = np; }
    }
    var tpl;
    tpl = base || DEFAULT_TPL;
    var areaWarn = false, eff = effTpl(p, tpl), unit = it.unit, qty = it.qty, hd = heads[String(it.id)] || '', th = !tpl.ra && volumeType(tpl) && it.unit === 'M²' ? (thickness(it) || thickness({ desc: hd })) : 0;
    if (th) { unit = 'M³'; qty = it.qty * th; }
    else if (tpl.norm && tpl.unit === 'M²' && (tpl.trade === 'lean' || tpl.id === 'et018' || tpl.id === 'et019') && it.unit === 'M³' && (thickness(it) || thickness({ desc: hd }))) { unit = 'M²'; qty = it.qty / (thickness(it) || thickness({ desc: hd })); areaWarn = qty > 2 * floorArea(p); }
    else if (tpl.norm && tpl.unit === 'M²' && canon(it.unit) === 'Nº') { var ar = sizeArea(it) || sizeArea({ desc: hd }); if (ar) { unit = 'M²'; qty = it.qty * ar; } }
    return { it: it, tpl: eff, base: tpl, per: outputOf(eff, unit) * speedOf(p), qty: qty, matched: !!base, unitWarn: !!(base && tpl.norm && tpl.unit && unit && tpl.unit !== canon(unit)), normUnit: tpl.unit || '', areaWarn: areaWarn };
  }
  /* change the number of gangs of one task: its duration and crew are worked out again */
  function setGangs(p, id, g) {
    var s = p.sched, t = s.tasks[String(id)], it = p.boq.filter(function (i) { return String(i.id) === String(id); })[0];
    if (!t || !it) return false;
    var x = planOf(p, it, headsOf(p), t.tpl), cp = crewPlan(x, g);
    t.gangs = cp.gangs; t.dur = cp.dur; t.mp = {};
    Object.keys(cp.crew).forEach(function (n) {
      var perm = STD_ROLES.filter(function (r) { return r[0] === n; })[0];
      var role = ensure(s.roles, n, function () { return { id: L.newId(), name: n, type: perm ? perm[1] : 'temporary', person: '', count: 0 }; });
      t.mp[String(role.id)] = cp.crew[n];
    });
    return true;
  }
  /* change the productivity norm of one task: its duration, crew and equipment are worked out again from the chosen norm (typeId = a norm id or 'ra') */
  function handNorm(t) { return t && t.hand && t.tpl && (t.tpl === 'ra' || templateById(t.tpl)) ? t.tpl : ''; }
  /* the norm the app finds by itself for an item */
  function autoNorm(p, it) { return planOf(p, it, headsOf(p), it.norm && templateById(it.norm) ? it.norm : undefined).base; }
  function setNorm(p, id, typeId) {
    var s = p.sched, t = s.tasks[String(id)], it = p.boq.filter(function (i) { return String(i.id) === String(id); })[0];
    if (!it) return false;
    if (!t) t = s.tasks[String(id)] = { dur: 0, start: '', par: false, mp: {}, eq: {} };
    var auto = typeId === 'auto'; if (auto) typeId = autoNorm(p, it).id;
    var x = planOf(p, it, headsOf(p), typeId), cp = crewPlan(x, x.tpl.gangs || t.gangs || autoGangs(p, x));
    if (auto) delete t.hand; else t.hand = 1;
    t.tpl = x.base.id; t.gangs = cp.gangs; t.dur = cp.dur; t.mp = {}; t.eq = {};
    Object.keys(cp.crew).forEach(function (n) {
      var perm = STD_ROLES.filter(function (r) { return r[0] === n; })[0];
      var role = ensure(s.roles, n, function () { return { id: L.newId(), name: n, type: perm ? perm[1] : 'temporary', person: '', count: 0 }; });
      t.mp[String(role.id)] = cp.crew[n];
    });
    Object.keys(x.tpl.eq || {}).forEach(function (n) {
      var src = STD_EQUIP.filter(function (e) { return e[0] === n; })[0];
      var eq = ensure(s.equip, n, function () { return { id: L.newId(), name: n, source: src ? src[1] : 'Rental' }; });
      if (x.tpl.eq[n] > 0) t.eq[String(eq.id)] = x.tpl.eq[n];
    });
    return true;
  }
  /* is the crew of this task what the generator gave it (so changing the gangs may replace it)? */
  function crewIsAuto(p, id) {
    var s = p.sched, t = s.tasks[String(id)], it = p.boq.filter(function (i) { return String(i.id) === String(id); })[0];
    if (!t || !it || !t.gangs) return true;
    var x = planOf(p, it, headsOf(p), t.tpl), cp = crewPlan(x, t.gangs), have = {};
    Object.keys(t.mp || {}).forEach(function (k) { var r = s.roles.filter(function (z) { return String(z.id) === k; })[0]; if (r && t.mp[k] > 0 && !isPermanentRole(r.name)) have[r.name] = t.mp[k]; });
    return JSON.stringify(Object.keys(have).sort().map(function (k) { return [k, have[k]]; })) === JSON.stringify(Object.keys(cp.crew).sort().map(function (k) { return [k, cp.crew[k]]; }));
  }
  /* ---------- the rate analysis as a source of norms ----------
     The analysis of a BoQ item gives the output per day and the crew (labour and equipment lines). A contract started from design documents keeps
     the design analyses: they are matched to the contract items by item number and wording. */
  function analysisFor(p, it) {
    var design = p.design && Array.isArray(p.design.analyses) ? p.design : null, i;
    function norm(x) { return String(x || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
    for (i = 0; i < (p.analyses || []).length; i++) if (p.analyses[i].itemId === it.id) return p.analyses[i];
    if (!design) return null;
    for (i = 0; i < design.analyses.length; i++) if (design.analyses[i].itemId === it.id) return design.analyses[i];
    if (it.dref) for (i = 0; i < design.analyses.length; i++) if (design.analyses[i].itemId === it.dref) return design.analyses[i];
    var di = norm(it.no) ? (design.boq || []).filter(function (z) { return norm(z.no) === norm(it.no) && norm(z.desc) === norm(it.desc); })[0] : null;
    if (!di) return null;
    for (i = 0; i < design.analyses.length; i++) if (design.analyses[i].itemId === di.id) return design.analyses[i];
    return null;
  }
  function raUsable(a) { return !!(a && a.output > 0 && (a.labs || []).some(function (l) { return l.no > 0; })); }
  var RA_SYN = /^(labou?rers?|daily labou?r(er)?s?|helpers?|unskilled( labou?r(er)?s?)?|labou?r)$/i;
  function roleNames(p) {
    var seen = {}, out = [];
    STD_ROLES.map(function (r) { return r[0]; }).concat(((p.sched && p.sched.roles) || []).map(function (r) { return r.name; })).forEach(function (n) { if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; out.push(n); } });
    return out;
  }
  /* the schedule role of a trade written in an analysis: your saved choice, the same name, or Daily Labour for the plain labourer; else it stays its own role (ok = false) */
  function roleFor(p, trade) {
    var key = String(trade || '').toLowerCase().trim(), map = prodOf(p).roleMap || {};
    if (map[key] != null) return { name: map[key] || String(trade).trim(), ok: true };
    var hit = roleNames(p).filter(function (n) { return n.toLowerCase() === key; })[0];
    if (hit) return { name: hit, ok: true };
    if (RA_SYN.test(key)) return { name: 'Daily Labour', ok: true };
    return { name: String(trade).trim(), ok: false };
  }
  /* trades of the analyses (of items with a quantity) that match no role of the schedule yet */
  function raUnmatched(p, all) {   // all = also the trades that were matched by hand before
    var seen = {}, out = [], map = prodOf(p).roleMap || {};
    (p.boq || []).forEach(function (it) {
      if (!L.isItemRow(it) || L.isHeading(it)) return;
      var a = analysisFor(p, it); if (!raUsable(a)) return;
      a.labs.forEach(function (l) { if (l.no > 0 && (!roleFor(p, l.trade).ok || all && map[l.trade.toLowerCase().trim()] != null) && !seen[l.trade.toLowerCase()]) { seen[l.trade.toLowerCase()] = 1; out.push(l.trade); } });
    });
    return out;
  }
  /* the norm an analysis makes for its item: the trade and links of the usual norm of the item, the output and crew of the analysis */
  function raTemplate(p, it, heads) {
    var a = analysisFor(p, it); if (!raUsable(a)) return null;
    var hd = heads[String(it.id)], u = refine(templateOf(it, hd), it, hd) || DEFAULT_TPL;
    u = earthMethod(p, u, it) || u;
    var t = {}, unit = canon(it.unit || u.unit || ''), crew = {}, eq = {}, n = 0;
    Object.keys(u).forEach(function (k) { t[k] = u[k]; });
    a.labs.forEach(function (l) { if (!(l.no > 0)) return; var r = roleFor(p, l.trade).name; crew[r] = (crew[r] || 0) + l.no; n += l.no; });
    a.eqps.forEach(function (e) { if (e.no > 0) eq[e.name] = (eq[e.name] || 0) + e.no; });
    t.id = 'ra'; t.cat = 'Rate analysis'; t.code = ''; t.label = 'Rate analysis'; t.unit = unit; t.per = {}; t.per[unit] = a.output; t.per.def = a.output;
    t.crew = crew; t.eq = eq; t.norm = true; t.ra = true; t.nat = false; t.custom = false; t.grade = ''; t.lo = a.output; t.hi = a.output; t.minCrew = 0; t.maxCrew = n; delete t.gangs;
    return t;
  }
  /* resource budget: labour-days per role, equipment-days per machine and material quantities, per BoQ item and in total.
     Labour and equipment come from each task's crew x duration (the norm that planned it); materials from the rate analysis of the item
     (quantity per BoQ unit x the item's quantity). A contract started from design documents keeps the design analyses: they are matched by item number and wording. */
  function budget(p) {
    var sc = compute(p), roles = {}, eqs = {};
    (p.sched.roles || []).forEach(function (r) { roles[r.id] = r; });
    (p.sched.equip || []).forEach(function (r) { eqs[r.id] = r; });
    var out = { items: [], labour: {}, equip: {}, mats: {}, withMats: 0, tasks: 0 };
    function add(map, key, unit, v, extra) { var o = map[key] || (map[key] = { name: key, unit: unit || '', days: 0, qty: 0, type: extra || '' }); o.days += v; o.qty += v; }
    sc.rows.forEach(function (row) {
      if (row.level !== 2 || !row.task || !(row.dur > 0) || row.kind === 'plain') return;
      var it = { id: row.id, no: row.no, desc: row.desc, unit: row.unit, qty: row.qty, dur: row.dur, labour: {}, equip: {}, mats: [], days: 0, eqDays: 0 };
      Object.keys(row.task.mp || {}).forEach(function (k) {
        var r = roles[k], n = row.task.mp[k]; if (!r || !(n > 0)) return;
        var d = n * row.dur; it.labour[r.name] = (it.labour[r.name] || 0) + d; it.days += d; add(out.labour, r.name, '', d, r.type);
      });
      Object.keys(row.task.eq || {}).forEach(function (k) {
        var r = eqs[k], n = row.task.eq[k]; if (!r || !(n > 0)) return;
        var d = n * row.dur; it.equip[r.name] = (it.equip[r.name] || 0) + d; it.eqDays += d; add(out.equip, r.name, '', d);
      });
      var a = analysisFor(p, row);
      if (a && row.qty > 0) {
        a.mats.forEach(function (m) {
          if (!(m.qty > 0)) return;
          var q = m.qty * row.qty; it.mats.push({ desc: m.desc, unit: m.unit, qty: q });
          var key = m.desc + '|' + m.unit, o = out.mats[key] || (out.mats[key] = { name: m.desc, unit: m.unit, qty: 0 }); o.qty += q;
        });
        if (it.mats.length) out.withMats++;
      }
      out.tasks++; out.items.push(it);
    });
    out.totalDays = Object.keys(out.labour).reduce(function (t, k) { return t + out.labour[k].days; }, 0);
    out.totalEqDays = Object.keys(out.equip).reduce(function (t, k) { return t + out.equip[k].days; }, 0);
    return out;
  }
  function generate(p, opts) {
    opts = opts || {};
    var s = p.sched, only = opts.only === 'empty' ? 'empty' : 'all', off = offMap(s);
    var strategy = opts.strategy === 'trade' ? 'trade' : 'boq', skip = opts.skip || {}, types = opts.types || {};
    var items = p.boq.filter(function (i) { return L.isItemRow(i) && !L.isHeading(i); });
    if (!items.length) return { tasks: 0 };
    if (!s.roles.length) STD_ROLES.forEach(function (r) { if (r[1] === 'permanent') s.roles.push({ id: L.newId(), name: r[0], type: 'permanent', person: '', count: 1 }); });
    var plan = [], matched = 0, general = 0, general_names = [], kept = [], heads = headsOf(p);
    items.forEach(function (it) {
      var key = String(it.id), cur = s.tasks[key];
      if (skip[key]) { kept.push({ id: it.id, why: 'skip' }); return; }
      var forced = opts.force && opts.force[key];
      if (cur && cur.dur > 0 && cur.start && !forced) { kept.push({ id: it.id, why: 'manual' }); return; }   // a manual date is not overwritten
      if (only === 'empty' && cur && cur.dur > 0 && !forced) { kept.push({ id: it.id, why: 'has' }); return; }
      var hand = types[key] ? types[key] !== 'auto' : !!handNorm(cur);
      var x0 = planOf(p, it, heads, hand ? types[key] || cur.tpl : it.norm && templateById(it.norm) ? it.norm : undefined), tpl = x0.base;
      x0.hand = hand;
      if (!x0.matched) { general += 1; if (general_names.length < 5) general_names.push((it.no ? it.no + ' ' : '') + it.desc.slice(0, 40)); } else matched += 1;
      plan.push(x0);
    });
    if (!plan.length) return { tasks: 0, kept: items.length, keptList: kept };
    // the position of every item in the BoQ and the headings above it (for the trade links)
    var info = {}, g0 = -1, g1 = -1, pos = 0;
    p.boq.forEach(function (i, idx) {
      if (i.kind === 'group') { g0 = idx; g1 = -1; return; }
      if (i.kind === 'line') { g1 = idx; return; }
      if (L.isItemRow(i) && !L.isHeading(i)) info[String(i.id)] = { k: pos++, g0: g0, g1: g1 };
    });
    var planById = {};
    plan.forEach(function (x) { planById[String(x.it.id)] = x; });
    var endDay = opts.end && L.isDate(opts.end) ? toDays(opts.end) : null, mult = 1, finishDay = null, fits = null;
    function apply(m) {
      plan.forEach(function (x) {
        var key = String(x.it.id), t = s.tasks[key] || (s.tasks[key] = { dur: 0, start: '', par: false, mp: {}, eq: {} });
        var cp = crewPlan(x, (x.tpl.gangs || autoGangs(p, x)) * m);
        t.dur = cp.dur; t.start = ''; t.par = false; t.tpl = x.base.id; t.gangs = cp.gangs; if (x.hand) t.hand = 1; else delete t.hand;
        t.mp = {}; t.eq = {};
        Object.keys(cp.crew).forEach(function (n) {
          var perm = STD_ROLES.filter(function (r) { return r[0] === n; })[0];
          var role = ensure(s.roles, n, function () { return { id: L.newId(), name: n, type: perm ? perm[1] : 'temporary', person: '', count: perm && perm[1] === 'permanent' ? 1 : 0 }; });
          t.mp[String(role.id)] = cp.crew[n];
        });
        Object.keys(x.tpl.eq || {}).forEach(function (n) {
          var src = STD_EQUIP.filter(function (e) { return e[0] === n; })[0];
          var eq = ensure(s.equip, n, function () { return { id: L.newId(), name: n, source: src ? src[1] : 'Rental' }; });
          if (x.tpl.eq[n] > 0) t.eq[String(eq.id)] = x.tpl.eq[n];
        });
        var pid = x.tpl.preset || TPL_PRESET[x.tpl.trade || x.tpl.id];
        if (pid === 'earth_mach' && /trench|manual|by hand|hand dug/i.test(x.it.desc || '')) pid = 'earth_lab';
        var sp = pid ? presetSplit(s.cf, pid) : null, def = s.cf.defSplit;
        if (sp && !(Math.abs(sp[0] - def[0]) < 0.01 && Math.abs(sp[1] - def[1]) < 0.01 && Math.abs(sp[2] - def[2]) < 0.01)) t.split = sp; else delete t.split;
        delete t.su;   // a regenerated split is the preset's again, not a hand-typed one
        delete t.pred; delete t.delay; delete t.snet;
      });
      if (strategy === 'trade') {
        var list = [];
        items.forEach(function (it) {
          var key = String(it.id), tk = s.tasks[key];
          if (!tk || !(tk.dur > 0)) return;
          var pl = planById[key], inf = info[key];
          var bt = pl ? pl.base : (templateById(tk.tpl) || templateOf(it, heads[key]) || DEFAULT_TPL);
          var g0t = inf.g0 >= 0 ? String(p.boq[inf.g0].desc || '') : '';
          list.push({ id: key, type: seqOf(bt, it), dur: tk.dur, k: list.length, g0: inf.g0, g1: inf.g1, nid: bt.id, own: String(it.desc || ''), head: heads[key] || '', sub: /sub\W*structure|foundation|below ground/i.test(g0t) && !/super/i.test(g0t) });
        });
        var links = tradeLinks(list, { parallel: !!prodOf(p).parallel, cure: prodOf(p).cure });
        plan.forEach(function (x) { var key = String(x.it.id); if (links[key]) s.tasks[key].pred = links[key]; });
      }
    }
    for (mult = 1; mult <= 10; mult++) {
      apply(mult);
      var sc = compute(p);
      finishDay = sc.fd;
      if (endDay == null || sc.fd == null || sc.fd <= endDay) break;
    }
    if (mult > 10) mult = 10;
    if (endDay != null && finishDay != null) fits = finishDay <= endDay;
    return { tasks: plan.length, matched: matched, general: general, generalNames: general_names, kept: kept.length, keptList: kept, plan: plan.map(function (x) { return { id: x.it.id, type: x.base.id, label: x.base.label, per: x.per, matched: x.matched, unitWarn: !!x.unitWarn, normUnit: x.normUnit || '' }; }), strategy: strategy, mult: mult, finish: finishDay == null ? '' : fromDays(finishDay), end: opts.end || '', fits: fits };
  }

  /* ---------- progress against the plan ----------
     Planned progress of a task on a day = share of its working days that have passed (0 before the start, 1 after the finish).
     Actual progress = BoQ quantity done / quantity. A task is "late" when it should be finished and is not, or when it is
     more than TOLERANCE behind the plan. */
  var TOLERANCE = 0.10;
  /* Real output measured from the dated progress of the BoQ lines, per type of work.
     ratio = quantity really done / quantity the plan expected in the same working days. enough = at least 3 working days and 20% of the quantity done. */
  function actualOutput(p, sc) {
    sc = sc || compute(p);
    var by = {};
    sc.rows.forEach(function (r) {
      if (r.level !== 2 || r.sd == null || !(r.qty > 0) || !(r.dur > 0)) return;
      var tk = p.sched.tasks[r.id], tpl = tk && tk.tpl;
      var it = p.boq.filter(function (x) { return x.id === r.id; })[0], h = it && it.hist;
      if (!tpl || !h || !h.length) return;
      var first = h[0], last = h[h.length - 1], d0 = toDays(first[0]), d1 = toDays(last[0]);
      var days = first[2] ? workCount(d0 + 1, d1, sc.off) : workCount(d0, d1, sc.off), qty = last[1] - (first[2] ? first[1] : 0);
      if (days < 1 || !(qty > 0)) return;
      var o = by[tpl] || (by[tpl] = { actual: 0, planned: 0, days: 0, lines: 0, done: 0, qty: 0 });
      o.actual += qty; o.planned += r.qty / r.dur * days; o.days += days; o.lines += 1; o.done += last[1]; o.qty += r.qty;
    });
    Object.keys(by).forEach(function (k) { var o = by[k]; o.ratio = o.planned > 0 ? o.actual / o.planned : null; o.enough = o.days >= 3 && o.qty > 0 && o.done / o.qty >= 0.2 && o.ratio != null; });
    return by;
  }
  function progress(p, sc, asOfIso) {
    sc = sc || compute(p);
    var asOf = toDays(asOfIso || L.todayStr()), by = {}, plannedV = 0, actualV = 0, total = 0, late = [], done = 0, started = 0;
    sc.rows.forEach(function (r) {
      if (r.level !== 2 || !(r.amount > 0)) return;
      var planned = 0, actual = r.qty > 0 ? Math.min(1, r.done / r.qty) : 0, status;
      if (r.sd != null) planned = asOf >= r.fd ? 1 : asOf < r.sd ? 0 : workCount(r.sd, asOf, sc.off) / workCount(r.sd, r.fd, sc.off);
      if (actual >= 0.999) status = 'done';
      else if (r.sd == null) status = actual > 0 ? 'ontrack' : 'unplanned';
      else if (asOf > r.fd) status = 'late';
      else if (planned - actual > TOLERANCE) status = 'late';
      else if (asOf < r.sd) status = actual > 0 ? 'ahead' : 'upcoming';
      else status = actual > planned + 1e-9 ? 'ahead' : 'ontrack';
      var info = { planned: planned, actual: actual, status: status, daysLate: status === 'late' && r.fd != null && asOf > r.fd ? workCount(r.fd + 1, asOf, sc.off) : 0 };
      by[r.id] = info;
      total += r.amount; plannedV += r.amount * planned; actualV += r.amount * actual;
      if (status === 'done') done += 1;
      if (actual > 0) started += 1;
      if (status === 'late') late.push({ row: r, info: info, gap: r.amount * (planned - actual) });
    });
    sc.rows.forEach(function (h) {   // heading-type items: value-weighted planned / actual of their sub-items
      if (!h.head) return;
      var amt = 0, pv = 0, av = 0, lateN = 0;
      h.children.forEach(function (x) { var i = by[x.id]; if (!i) return; amt += x.amount; pv += x.amount * i.planned; av += x.amount * i.actual; if (i.status === 'late') lateN += 1; });
      by[h.id] = { planned: amt > 0 ? pv / amt : 0, actual: amt > 0 ? av / amt : 0, status: lateN ? 'late' : 'ontrack', late: lateN };
    });
    sc.rows.forEach(function (h, k) {   // headings: value-weighted planned / actual of what is under them
      if (h.level === 2) return;
      var amt = 0, pv = 0, av = 0, lateN = 0;
      for (var j = k + 1; j < sc.rows.length && sc.rows[j].level > h.level; j++) {
        var x = sc.rows[j], i = by[x.id];
        if (!i || x.head) continue;
        amt += x.amount; pv += x.amount * i.planned; av += x.amount * i.actual;
        if (i.status === 'late') lateN += 1;
      }
      by[h.id] = { planned: amt > 0 ? pv / amt : 0, actual: amt > 0 ? av / amt : 0, status: lateN ? 'late' : 'ontrack', late: lateN };
    });
    late.sort(function (a, b) { return b.gap - a.gap; });
    var pPct = total > 0 ? plannedV / total : 0, aPct = total > 0 ? actualV / total : 0;
    return {
      asOf: fromDays(asOf), by: by, total: total, plannedValue: plannedV, actualValue: actualV, plannedPct: pPct, actualPct: aPct,
      gapValue: actualV - plannedV, ratio: plannedV > 0 ? actualV / plannedV : null,
      late: late, lateCount: late.length, doneCount: done, startedCount: started,
      beforeStart: sc.sd != null && asOf < sc.sd, afterEnd: sc.fd != null && asOf > sc.fd
    };
  }

  /* ---------- import from the schedule workbook ---------- */
  function text(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function lc(v) { return text(v).toLowerCase(); }
  function numOf(v) { if (typeof v === 'number') return isFinite(v) ? v : null; var s = text(v).replace(/,/g, ''); if (!/^-?\d+(\.\d+)?$/.test(s)) return null; return Number(s); }
  function parseDate(v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) return fromDays(Math.round(v) - 25569); // Excel serial
    var m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(text(v));
    if (!m) { var m2 = /(\d{4})-(\d{2})-(\d{2})/.exec(text(v)); return m2 ? m2[0] : ''; }
    var y = +m[3]; if (y < 100) y += 2000;
    var iso = y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    return L.isDate(iso) ? iso : '';
  }
  function parseDur(v) {
    if (typeof v === 'number') return v;
    var m = /(\d+(\.\d+)?)\s*(day|d)/i.exec(text(v));
    return m ? Number(m[1]) : 0;
  }
  function nameKey(s) { return lc(s).replace(/[^a-z]/g, '').slice(0, 5); }

  function findHeader(rows, needles) {
    for (var i = 0; i < Math.min(rows.length, 60); i++) {
      var cells = rows[i].map(lc);
      if (needles.every(function (n) { return cells.some(function (c) { return c === n || c.indexOf(n) === 0; }); })) return i;
    }
    return -1;
  }
  function colOf(cells, label, from) {
    for (var c = from || 0; c < cells.length; c++) if (lc(cells[c]) === label || lc(cells[c]).indexOf(label) === 0) return c;
    return -1;
  }
  /* the row above the header (searching up) with most labels to the right of col `after` */
  function labelRow(rows, h, after, min) {
    var best = -1, bestN = 0;
    for (var i = Math.max(0, h - 10); i < h; i++) {
      var n = 0;
      for (var c = after + 1; c < rows[i].length; c++) if (text(rows[i][c])) n += 1;
      if (n >= min && n > bestN) { best = i; bestN = n; }
    }
    return best;
  }
  function headerInfo(rows) {
    var info = { name: '', client: '', location: '', contractor: '', cost: 0, start: '', end: '' };
    var seenFirst = false;
    for (var i = 0; i < Math.min(rows.length, 14); i++) {
      var cells = rows[i];
      for (var c = 0; c < cells.length; c++) {
        var s = text(cells[c]), m;
        if (!s) continue;
        if (!seenFirst) { info.contractor = s; seenFirst = true; }
        if ((m = /^project\s*:\s*-?\s*(.+)$/i.exec(s)) && !info.name) info.name = m[1].trim();
        else if ((m = /^client\s*:\s*-?\s*(.+)$/i.exec(s)) && !info.client) info.client = m[1].trim();
        else if ((m = /^location\s*:\s*-?\s*(.+)$/i.exec(s)) && !info.location) info.location = m[1].trim();
        else if ((m = /^project cost\s*:\s*-?\s*([\d,.]+)/i.exec(s)) && !info.cost) info.cost = Number(m[1].replace(/,/g, '')) || 0;
        else if (/project time span/i.test(s)) {
          var ds = [];
          for (var k = c + 1; k < cells.length; k++) { var d = parseDate(cells[k]); if (d) ds.push(d); }
          if (ds.length) { info.start = ds[0]; info.end = ds[1] || ''; }
        }
      }
    }
    return info;
  }

  /* Reads a schedule-style sheet. kind 'tasks' fills items; always returns the table of rows with a duration. */
  function readTable(rows, usesType) {
    var h = findHeader(rows, ['task name', 'duration']);
    if (h < 0) return null;
    var hc = rows[h], nameCol = colOf(hc, 'task name');
    var cols = { unit: colOf(hc, 'unit'), qty: colOf(hc, 'qty'), rate: colOf(hc, 'rate'), amount: colOf(hc, 'amount'), dur: colOf(hc, 'duration'), start: colOf(hc, 'start'), fin: colOf(hc, 'finish') };
    var noCol = colOf(hc, 'no'), typeCol = -1;
    var firstData = rows[h + 1] || [];
    if (usesType && nameCol > 0 && /^[GSTBM]$/.test(text(rows[h + 2] && rows[h + 2][nameCol - 1]) || text(firstData[nameCol - 1]))) typeCol = nameCol - 1;
    var lr = labelRow(rows, h, cols.fin, 3);
    var labels = [];
    if (lr >= 0) for (var c = cols.fin + 1; c < rows[lr].length; c++) if (text(rows[lr][c])) labels.push({ col: c, name: text(rows[lr][c]) });
    // markers above the labels: "Permanent" / "Temporarly" / "Rent" / "Owned"
    var marks = [];
    for (var i = Math.max(0, h - 10); i < h; i++) for (var cc = cols.fin + 1; cc < rows[i].length; cc++) {
      var s = lc(rows[i][cc]);
      if (s && i !== lr && /permanent|temporar|rent|owned/.test(s)) marks.push({ col: cc, s: s });
    }
    var out = [];
    for (var r = h + 1; r < rows.length; r++) {
      var row = rows[r];
      var desc = text(row[nameCol]);
      if (!desc) continue;
      out.push({ idx: r, row: row, type: typeCol >= 0 ? text(row[typeCol]) : '', no: noCol >= 0 ? text(row[noCol]) : '', desc: desc });
    }
    return { cols: cols, nameCol: nameCol, rows: out, labels: labels, marks: marks, typeCol: typeCol };
  }

  /* sheets: [{ name, rows }] (CBXlsxRead.read). Returns { info, items, roles, equip, cf, total, vatPct, notes[] } */
  function parseWorkbook(sheets) {
    var notes = [], tables = [];
    sheets.forEach(function (sh) {
      var t = readTable(sh.rows, true) || null;
      if (t) tables.push({ sheet: sh, t: t, equip: /equip|meesha/i.test(sh.name) || /equip|meesha/i.test(text((sh.rows[0] || []).join(' ')) + text((sh.rows[1] || []).join(' ')) + text((sh.rows[2] || []).join(' '))) });
    });
    var prim = tables.filter(function (x) { return !x.equip; })[0] || tables[0];
    if (!prim) return null;
    var T = prim.t, info = headerInfo(prim.sheet.rows);
    var tempCol = -1;
    T.marks.forEach(function (m) { if (/temporar/.test(m.s) && tempCol < 0) tempCol = m.col; });
    var roles = T.labels.map(function (lb, i) {
      var permanent = tempCol >= 0 ? lb.col < tempCol : i < 6;
      return { col: lb.col, name: lb.name, type: permanent ? 'permanent' : 'temporary', person: '', count: 1 };
    });
    var items = [], total = 0, vatAmt = 0, projRow = null, firstG = true;
    T.rows.forEach(function (r) {
      var c = T.cols, row = r.row, ty = r.type;
      var qty = numOf(row[c.qty]), rate = numOf(row[c.rate]), amount = numOf(row[c.amount]);
      var dur = parseDur(row[c.dur]), start = parseDate(row[c.start]);
      if (ty === 'M' || /^(total|vat)\b/i.test(r.desc)) {
        if (/^vat/i.test(r.desc)) vatAmt = amount || 0; else if (/^total\s*\.?$/i.test(r.desc)) total = amount || 0;
        return;
      }
      if (ty === 'G' && firstG) { firstG = false; if (!info.name || lc(r.desc) === lc(info.name) || !r.no) { projRow = { dur: dur, start: start, finish: parseDate(row[c.fin]) }; return; } }
      var it = { no: '', desc: r.desc.slice(0, 2000), unit: '', qty: 0, rate: 0, kind: '', dur: dur, start: start, finish: parseDate(row[c.fin]), mp: {} };
      if (ty === 'G') { it.kind = 'group'; it.dur = 0; it.start = ''; }
      else if (ty === 'S') { it.kind = 'line'; it.desc = (r.no ? r.no + '. ' : '') + it.desc; it.dur = 0; it.start = ''; }
      else {
        it.no = r.no; it.unit = text(row[c.unit]); it.qty = qty || 0; it.rate = rate || 0;
        if (ty === 'B') { it.dur = 0; it.start = ''; }
        else roles.forEach(function (ro) { var n = numOf(row[ro.col]); if (n > 0) it.mp[ro.name] = n; });
      }
      it.src = r.idx;
      items.push(it);
    });
    // equipment sheet: aligned to the first sheet by the rows that have a duration
    var equip = [];
    var eqT = tables.filter(function (x) { return x.equip && x !== prim; })[0] || (prim.equip ? prim : null);
    if (eqT) {
      var E = eqT.t;
      // owned equipment is marked with * in every task row (the "Owned" label can sit above another column)
      equip = E.labels.map(function (lb) {
        var star = E.rows.some(function (r) { return text(r.row[lb.col]) === '*'; });
        return { col: lb.col, name: lb.name.replace(/\s*\(\*\)\s*$/, ''), source: star ? 'Own' : 'Rental' };
      });
      var a = T.rows.filter(function (r) { return parseDur(r.row[T.cols.dur]) > 0; }), b = E.rows.filter(function (r) { return parseDur(r.row[E.cols.dur]) > 0; });
      if (a.length === b.length) {
        var map = {};
        a.forEach(function (r, i) { map[r.idx] = b[i]; });
        items.forEach(function (it) {
          var er = map[it.src];
          if (!er) return;
          it.eq = {};
          equip.forEach(function (eq) { var n = numOf(er.row[eq.col]); if (n > 0) it.eq[eq.name] = n; });
        });
      } else notes.push('equipment sheet rows do not match the task sheet, equipment per task was not imported');
    }
    // cash flow sheet: split of each priced item (material / labour / equipment ...)
    var cf = null;
    sheets.forEach(function (sh) {
      if (cf) return;
      var h = findHeader(sh.rows, ['task name', 'material']);
      if (h < 0) return;
      var hc = sh.rows[h], nc = colOf(hc, 'task name');
      var col = { amount: colOf(hc, 'amount'), mat: colOf(hc, 'material'), lab: colOf(hc, 'labor'), eq: colOf(hc, 'equipment'), misc: colOf(hc, 'miscel'), oh: colOf(hc, 'over'), profit: colOf(hc, 'profit'), wht: colOf(hc, 'with') };
      if (col.lab < 0) col.lab = colOf(hc, 'labour');
      var list = [];
      for (var r = h + 1; r < sh.rows.length; r++) {
        var row = sh.rows[r], a = numOf(row[col.amount]), m = numOf(row[col.mat]);
        if (!text(row[nc]) || /^(total|vat)/i.test(text(row[nc])) || !(a > 0) || m == null) continue;
        list.push({ a: a, m: m, l: numOf(row[col.lab]) || 0, e: numOf(row[col.eq]) || 0, misc: numOf(row[col.misc]) || 0, oh: numOf(row[col.oh]) || 0, profit: numOf(row[col.profit]) || 0, wht: numOf(row[col.wht]) || 0 });
      }
      if (list.length) cf = list;
    });
    var priced = items.filter(function (it) { return it.kind === '' && it.qty * it.rate > 0; });
    var cfSet = null;
    if (cf && cf.length === priced.length) {
      priced.forEach(function (it, i) {
        var x = cf[i];
        it.split = [Math.round(x.m / x.a * 10000) / 100, Math.round(x.l / x.a * 10000) / 100];
      });
      var f = cf[0];
      cfSet = { misc: Math.round(f.misc / f.a * 10000) / 100, overhead: Math.round(f.oh / f.a * 10000) / 100, profit: Math.round(f.profit / f.a * 10000) / 100 };
    } else if (cf) notes.push('cash flow sheet rows do not match the task sheet, material / labour / equipment shares were not imported');
    // people: names and required numbers of the permanent staff
    sheets.forEach(function (sh) {
      sh.rows.forEach(function (row) {
        for (var c = 2; c < Math.min(row.length, 8); c++) {
          var s = lc(row[c]);
          if (s !== 'permanent' && s !== 'temporary') continue;
          var nm = text(row[c - 2]), person = text(row[c - 1]), cnt = numOf(row[c + 1]);
          if (!nm) break;
          var key = nameKey(nm);
          roles.forEach(function (ro) {
            if (nameKey(ro.name) === key) { ro.type = s; if (person) ro.person = person; if (cnt != null && s === 'permanent') ro.count = cnt; }
          });
          break;
        }
      });
    });
    var vatPct = total > 0 && vatAmt > 0 ? Math.round(vatAmt / total * 1000) / 10 : 0;
    return { info: info, proj: projRow, items: items, roles: roles, equip: equip, cf: cfSet, total: total, vatPct: vatPct, notes: notes };
  }

  /* put parsed data into a project (in place). Existing BoQ, tasks, roles and equipment are replaced. */
  function applyImport(p, d, opts) {
    opts = opts || {};
    var ids = { role: {}, equip: {} }, sched = p.sched;
    if (d.cf) Object.keys(d.cf).forEach(function (k) { sched.cf[k] = d.cf[k]; });
    var roles = d.roles.map(function (r) { var id = L.newId(); ids.role[r.name] = id; return { id: id, name: r.name, type: r.type, person: r.person, count: r.type === 'permanent' ? r.count : 0 }; });
    var equip = d.equip.map(function (e) { var id = L.newId(); ids.equip[e.name] = id; return { id: id, name: e.name, source: e.source }; });
    var boq = [], tasks = {}, stretched = 0;
    d.items.forEach(function (it) {
      var id = L.newId(), row = { id: id, no: it.kind ? '' : it.no, desc: it.desc, unit: it.unit, qty: it.qty, rate: it.rate, done: 0 };
      if (it.kind) row.kind = it.kind;
      boq.push(row);
      if (!it.kind) {
        var t = { dur: it.dur || 0, start: it.start || '', par: false, mp: {}, eq: {} };
        // the workbook's own start and finish win when they cover more working days than the stated duration
        if (t.start && it.finish && toDays(it.finish) >= toDays(t.start)) {
          var span = workCount(toDays(t.start), toDays(it.finish), offMap(sched));
          if (span > Math.ceil(t.dur - 1e-9)) { t.dur = span; stretched += 1; }
        }
        Object.keys(it.mp || {}).forEach(function (n) { if (ids.role[n]) t.mp[ids.role[n]] = it.mp[n]; });
        Object.keys(it.eq || {}).forEach(function (n) { if (ids.equip[n]) t.eq[ids.equip[n]] = it.eq[n]; });
        var ds = sched.cf.defSplit, pl = poolOf(sched.cf);
        if (it.split) { var isp = [it.split[0], it.split[1], Math.max(0, r2(pl - it.split[0] - it.split[1]))]; if (!(Math.abs(isp[0] - ds[0]) < 0.01 && Math.abs(isp[1] - ds[1]) < 0.01 && Math.abs(isp[2] - ds[2]) < 0.01)) { t.split = isp; t.su = true; } }
        tasks[String(id)] = t;
      }
    });
    p.boq = boq; p.boqLines = 2;
    sched.roles = roles; sched.equip = equip; sched.tasks = tasks;
    d.stretched = stretched;
    if (d.proj && d.proj.start) sched.start = d.proj.start;
    if (!p.startDate && (d.info.start || (d.proj && d.proj.start))) p.startDate = d.info.start || d.proj.start;
    if (!p.endDate && (d.info.end || (d.proj && d.proj.finish))) p.endDate = d.info.end || d.proj.finish;
    if (d.vatPct > 0 && opts.setVat !== false) p.vat = d.vatPct;
    if (d.total > 0 && opts.setContract !== false) p.contractSum = r2(d.total);
    return p;
  }

  /* ---------- text for lists ---------- */
  function fmtNum(n) { return (Math.round(n * 100) / 100).toLocaleString('en', { maximumFractionDigits: 2 }); }

  return {
    toDays: toDays, fromDays: fromDays, dow: dow, isOff: isOff, holidaysEthiopia: holidaysEthiopia, nextWork: nextWork, finishOf: finishOf, workList: workList, workCount: workCount, offMap: offMap,
    normOf: normOf,
    budget: budget, analysisFor: analysisFor, raUsable: raUsable, raUnmatched: raUnmatched, roleNames: roleNames, roleFor: roleFor, NAT_LIST: NAT_LIST, natPair: natPair, canonUnit: canon, NAT_REGIONS: NAT_REGIONS, natOutput: natOutput,
    compute: compute, autoNorm: autoNorm, setNest: setNest, successors: successors, TPL_PRESET: TPL_PRESET, OTHER_TEMPLATES: TEMPLATES.filter(function (t) { return !NORM_RULES[t.id] || (NORM_RULES[t.id][0][0] && !NORM_BY_ID[NORM_RULES[t.id][0][0]] && !/^@/.test(NORM_RULES[t.id][0][0])); }), autoGangs: autoGangs, MECH_PAIRS: MECH_PAIRS, setGangs: setGangs, setNorm: setNorm, withBlocks: withBlocks, crewIsAuto: crewIsAuto, crewPlan: crewPlan, planOf: planOf, refine: refine, NORM_TEMPLATES: NORM_TEMPLATES, NORM_CATS: NORMS ? NORMS.CATS : [], BUILTIN_PRESETS: BUILTIN_PRESETS, PRESET_PARTS: PRESET_PARTS, DEFAULT_MODES: DEFAULT_MODES, presetLibrary: presetLibrary, presetFromProject: presetFromProject, applyPreset: applyPreset, preview: preview, actualOutput: actualOutput, effTpl: effTpl, prodOf: prodOf, registerCustom: registerCustom, speedOf: speedOf, TRADE: TRADE, tradeLinks: tradeLinks, parseLinks: parseLinks, formatLinks: formatLinks, reschedule: reschedule, wouldLoop: wouldLoop, LINK_TYPES: LINK_TYPES, addWork: addWork, generate: generate, templateOf: templateOf, headsOf: headsOf, templateById: templateById, outputOf: outputOf, TEMPLATES: TEMPLATES, STD_ROLES: STD_ROLES, STD_EQUIP: STD_EQUIP, progress: progress, TOLERANCE: TOLERANCE, autoDurations: autoDurations, manpower: manpower, equipment: equipment,
    PRESETS: PRESETS, presetList: presetList, presetSplit: presetSplit, fitSplit: fitSplit, poolOf: poolOf, splitOf: splitOf, anShares: anShares, indirectPct: indirectPct, cashflow: cashflow, earnedBy: earnedBy, payments: payments, monthlyValue: monthlyValue,
    parseWorkbook: parseWorkbook, applyImport: applyImport, parseDate: parseDate, parseDur: parseDur, fmtNum: fmtNum
  };
});
