/* a new diary entry takes the number of workers from the attendance of its date */
const assert = require('assert'), path = require('path');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('diary workers: skipped (no playwright)'); process.exit(0); }
const L = require('../web/logic.js');

(async () => {
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 390, height: 800 } }); await pg.route(/^https?:/, r => r.abort());
    await pg.goto('file://' + path.join(__dirname, '..', 'web', 'index.html'));
    const today = L.todayStr(), before = '2026-01-05';
    const row = (id, date, days) => ({ id: 100 + id, workerId: id % 10 + 1, date, days, rate: 300 });
    const p = { id: 'p1', name: 'Site A', deal: { type: 'fixed', stage: 'contract', n: 2 }, boq: [{ id: 1, desc: 'Excavation', unit: 'M3', qty: 10, rate: 5 }],
      workers: [1, 2, 3, 4].map(i => ({ id: i, name: 'W' + i, rate: 300 })),
      attendance: [{ id: 101, workerId: 1, date: today, days: 1 }, { id: 102, workerId: 2, date: today, days: 0.5 }, { id: 103, workerId: 3, date: today, days: 0 }, { id: 104, workerId: 1, date: before, days: 1 }] };
    await pg.evaluate(s => { localStorage.clear(); localStorage.setItem('cpm.data.v1', s); }, JSON.stringify(L.sanitizeState({ projects: [p] })));
    await pg.reload();
    await pg.evaluate(() => [...document.querySelectorAll('.pcard')].find(x => x.offsetParent).click());
    const tap = async (sel, text) => { await pg.evaluate(([q, t]) => [...document.querySelectorAll(q)].find(x => x.offsetParent && x.textContent.trim() === t).click(), [sel, text]); };
    await tap('button', 'Working'); await tap('.partseg button', 'Site'); await tap('.subseg button', 'Diary'); await tap('button', 'Add diary entry');
    const workers = () => pg.inputValue('#formBody input[type=number]');
    const setDate = d => pg.evaluate(v => { const i = document.querySelector('#formBody input[type=date]'); i.value = v; i.dispatchEvent(new Event('change')); }, d);
    assert.strictEqual(await workers(), '2', 'today: the two who came');
    await setDate(before); assert.strictEqual(await workers(), '1');
    await setDate('2026-01-06'); assert.strictEqual(await workers(), '');
    await setDate(today); assert.strictEqual(await workers(), '2');
    await pg.fill('#formBody input[type=number]', '7'); await setDate(before); assert.strictEqual(await workers(), '7', 'a typed number stays');
    console.log('diary workers from attendance: OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
