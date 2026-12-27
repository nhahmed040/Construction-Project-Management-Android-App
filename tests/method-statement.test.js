/* Method statement from the schedule, its texts and templates, the Word file, and the list of bid documents. */
'use strict';
const assert = require('assert'), path = require('path');
const L = require('../web/logic.js'), S = require('../web/schedule.js'), M = require('../web/method.js');
const boq = [
  { id: 1, no: '1.01', desc: 'Excavation for footing trench', unit: 'M3', qty: 300, rate: 100, done: 0 },
  { id: 2, no: '2.01', desc: 'Reinforced concrete C-25 in footing pad', unit: 'M3', qty: 40, rate: 5000, done: 0 },
  { id: 3, no: '2.02', desc: 'Reinforced concrete C-25 in columns', unit: 'M3', qty: 20, rate: 5000, done: 0 },
  { id: 4, no: '3.01', desc: '20cm HCB wall in cement mortar', unit: 'M2', qty: 400, rate: 800, done: 0 }];
const make = o => { const p = L.sanitizeProject(Object.assign({ name: 'School & Co', client: 'Zone <1>', contractor: 'OBSAN PLC', startDate: '2027-01-04', boqLines: 2, boq: JSON.parse(JSON.stringify(boq)) }, o), 1); S.generate(p, { only: 'all', strategy: 'trade' }); return p; };
let p = make(), pl = M.plan(p);
assert.deepStrictEqual(pl.kinds.map(k => k.id), ['earth', 'concrete', 'wall']);
/* the numbers are those of the schedule */
const sc = S.compute(p), con = pl.kinds[1], rows = sc.rows.filter(r => r.id === 2 || r.id === 3);
assert.strictEqual(con.output[0].qty, 60); assert.ok(Math.abs(con.output[0].perDay - 60 / (rows[0].dur + rows[1].dur)) < 0.06);
assert.ok(con.from <= con.to && con.days >= 1 && con.crew.length); assert.strictEqual(pl.workDays, sc.workDays); assert.strictEqual(pl.unplanned, 0);
/* texts: a suggestion never replaces what is written; a kind can be left out */
M.bidOf(p).ms.kinds.concrete = { quality: 'My own rule' };
assert.strictEqual(M.missing(p, pl).length, 3); assert.strictEqual(M.fill(p, pl, M.BY), 8);
assert.strictEqual(M.textOf(p, 'concrete').quality, 'My own rule'); assert.strictEqual(M.missing(p, pl).length, 0);
p.bid.ms.kinds.wall.off = 1; p = L.sanitizeProject(JSON.parse(JSON.stringify(p)), 1);
const d = M.doc(p); assert.deepStrictEqual(d.filter(x => x.h).map(x => x.h), ['1. General', '2. Earthwork', '3. Concrete work']);
/* print and Word: names are escaped, no internal words, the signature line is there */
for (const f of [M.html(p), Buffer.from(M.docx(p)).toString('utf8')]) {
  assert.ok(f.includes('School &amp; Co') && f.includes('Zone &lt;1&gt;') && f.includes('My own rule') && /Approved By :-/.test(f)); assert.ok(!/assumed|undefined|NaN|\[object/.test(f));
}
assert.ok(M.KINDS.every(k => k.id === 'other' || (k.steps && k.quality && k.safety)));
assert.ok(!/\d/.test(M.KINDS.map(k => k.steps + k.quality + k.safety).join('')), 'the suggestions promise no numbers');
/* every type of work of the schedule has a kind */
S.OTHER_TEMPLATES.forEach(t => assert.ok(M.KINDS.some(k => k.t.includes(t.trade || t.id)), t.id));
/* extra tasks belong to site preparation */
{ const q = make({ sched: { extra: [{ id: 90, desc: 'Mobilization', at: 'start' }], tasks: { 90: { dur: 5 } } } }); assert.strictEqual(M.plan(q).kinds[0].id, 'prelim'); }
assert.strictEqual(M.plan(L.sanitizeProject({ name: 'x', boq, boqLines: 2 }, 1)).kinds.length, 0);
/* company papers */
assert.deepStrictEqual([{}, { ok: 1 }, { ok: 1, exp: '2027-01-20' }, { ok: 1, exp: '2027-06-01' }, { ok: 1, exp: '2026-12-31' }].map(x => M.docState(x, '2027-01-04')), ['none', 'ok', 'soon', 'ok', 'expired']);
/* the bid of a copy starts with the texts and the papers, but nothing is ticked; an older app cannot delete them */
p.bid.docs = [{ id: 5, name: 'Business licence', no: 'BL/1', exp: '2027-06-01', ok: 1 }];
const c = L.copyAsBid(p, 'Next'); assert.deepStrictEqual([c.bid.docs[0].no, c.bid.docs[0].ok, c.bid.ms.kinds.concrete.quality], ['BL/1', undefined, 'My own rule']);
const rec = JSON.parse(JSON.stringify(L.projectRecords(p))); delete rec.info.bid; L.applyProjectRecords(p, rec, 'me');
assert.strictEqual(p.bid.docs[0].no, 'BL/1'); assert.strictEqual(L.keptNewer(rec.info, L.projectRecords(p).info), true);
console.log('method statement: OK');

let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
(async () => {
  const b = await chromium.launch(), KEY = 'cpm.data.v1';
  try {
    for (const width of [390, 1366]) {
      const errors = [], pg = await b.newPage({ viewport: { width, height: 820 } }); pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', x => x.accept()); await pg.route(/^https?:/, r => r.abort());
      await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
      await pg.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, L.sanitizeState({ projects: [Object.assign(make(), { id: 'p1', deal: { type: 'bid', stage: 'bid', n: 1 } })] })]); await pg.reload();
      const press = (x, ex) => pg.evaluate(([x, ex]) => { const root = [...document.querySelectorAll('.overlay.open')].pop() || document, e = [...root.querySelectorAll('button,[role=button],.pcard')].find(q => q.offsetParent && (ex ? q.textContent.trim() === x : q.textContent.includes(x))); if (!e) throw new Error('no button ' + x); e.click(); }, [x, !!ex]);
      const state = () => pg.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
      await press('School'); await press('Bid documents');
      assert.ok(/3 kinds of work have empty texts/.test(await pg.textContent('.biddocs')));
      await pg.evaluate(() => document.querySelector('.biddocs input[type=checkbox]').click());
      let st = await state(); assert.strictEqual(st.projects[0].bid.docs[0].ok, 1); assert.deepStrictEqual([st.settings.bidDocs.length, st.settings.bidDocs[0].ok], [7, undefined]);
      await pg.evaluate(() => document.querySelector('.biddocs label.bdrow button').click()); await pg.fill('#formBody input', 'Licence'); await pg.click('#formSubmit');
      assert.strictEqual((await state()).projects[0].bid.docs[0].name, 'Licence');
      await press('Close', true); await press('Planning', true); await press('Method', true); await press('Concrete work');
      await pg.fill('#formBody textarea >> nth=1', 'Line one\nLine two'); await press('Suggested text for'); await pg.click('#formSubmit');
      let k = (await state()).projects[0].bid.ms.kinds.concrete; assert.ok(k.quality === 'Line one\nLine two' && k.steps && k.safety);
      await press('Suggested text'); assert.strictEqual(Object.keys((await state()).projects[0].bid.ms.kinds).length, 3);
      const [dl] = await Promise.all([pg.waitForEvent('download'), press('Word')]); assert.ok(/^Method-Statement-.*\.docx$/.test(dl.suggestedFilename()));
      await press('Templates'); await press('Save my texts'); await pg.fill('#formBody input', 'Building'); await pg.click('#formSubmit');
      st = await state(); assert.deepStrictEqual([st.settings.methodTpls[0].name, st.settings.methodTpls[0].kinds.concrete.quality], ['Building', 'Line one\nLine two']);
      assert.deepStrictEqual(errors, []); assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await pg.close();
    }
    console.log('method statement on the screens: OK');
  } catch (e) { console.log(e.message, e.stack.split('\n').slice(0, 4).join('\n')); process.exitCode = 1; } finally { await b.close(); }
})();
