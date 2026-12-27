/* The same bug check on the real screens. Needs Playwright (npm i -D playwright); without it the test is skipped and says so. */
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { console.log('SKIPPED: Playwright is not installed'); process.exit(0); }
const L = require('../web/logic.js');
const KEY = 'cpm.data.v1', IMG = 'data:image/png;base64,iVBORw0KGgo=';
const project = { id: 'p1', name: 'Site A', startDate: '2026-10-01', boqLines: 2, boq: [{ id: 1, no: '1', desc: 'Bulk excavation', unit: 'M3', qty: 100, rate: 50, done: 0 }],
  diary: [{ id: 5, date: '2026-12-20', work: 'Digging', photos: [777, 778] }, { id: 6, date: '2026-12-19', work: 'Survey', photos: [778] }] };

(async () => {
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 400, height: 850 } }), errors = [];
    pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => errors.push(e.message));
    pg.on('dialog', d => d.accept());
    await pg.route(/^https?:/, r => r.abort());
    await pg.goto('file://' + path.join(__dirname, '../web/index.html'));
    const start = async () => {
      await pg.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, L.sanitizeState({ projects: [project] })]);
      await pg.reload();
    };
    const saved = () => pg.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    const press = text => pg.evaluate(x => {
      const root = [...document.querySelectorAll('.overlay.open')].pop() || document;
      const e = [...root.querySelectorAll('button,.card,[role=button]')].find(q => q.offsetParent && q.textContent.trim().includes(x));
      if (!e) throw new Error('no button: ' + x);
      e.click();
    }, text);

    /* schedule settings: Save closes the form, and Undo brings back both the settings and the project start date */
    await start();
    await press('Site A'); await press('Working', true); await press('Plan', true); await press('⋮'); await press('Schedule settings');
    await pg.fill('#formBody input[type=date]', '2026-11-02');
    await pg.click('#formSubmit');
    await pg.waitForFunction(() => !document.querySelector('#formModal').classList.contains('open'));
    assert.strictEqual((await saved()).projects[0].sched.start, '2026-11-02');
    await pg.click('#toast .toastact');
    const undone = (await saved()).projects[0];
    assert.deepStrictEqual([undone.sched.start, undone.startDate], ['', '2026-10-01'], 'undo');

    /* diary photos: in the backup file; removed with the entry unless another entry uses them */
    await start();
    await pg.evaluate(img => Promise.all([777, 778].map(i => window.CBPhotos.put(i, img))), IMG);
    const [file] = await Promise.all([pg.waitForEvent('download'), pg.evaluate(() => document.querySelector('#backupBtn').click())]);
    assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(await file.path(), 'utf8')).photos).sort(), ['777', '778'], 'backup holds the diary photos');
    await press('Site A'); await press('Working', true); await press('Site', true); await press('Diary'); await press('Edit');
    await pg.click('#formDelete');
    await pg.waitForFunction(() => window.CBPhotos.get(777).then(d => !d));
    assert.strictEqual(await pg.evaluate(() => window.CBPhotos.get(778)), IMG, 'a photo still in use stays');
    assert.strictEqual((await saved()).projects[0].diary.length, 1);

    /* full storage: a warning stays on the screen, and goes away once saving works again */
    await start();
    await pg.evaluate(() => { for (let n = 1 << 20, text = ''; n >= 1;) { try { localStorage.setItem('fill', text + 'x'.repeat(n)); text += 'x'.repeat(n); } catch (e) { n >>= 1; } } });
    const currency = v => pg.evaluate(x => {
      const s = [...document.querySelectorAll('#sgLang select')].find(q => [...q.options].some(o => o.value === 'none'));
      s.value = x; s.dispatchEvent(new Event('change', { bubbles: true }));
    }, v);
    await currency('none');
    assert.match(await pg.textContent('#unsavedBar'), /NOT SAVED/);
    await pg.evaluate(() => window.scrollTo(0, 0));
    await pg.click('#topSettings');   // the warning must not cover the way to Settings, where space is freed
    assert.ok(await pg.isVisible('#trashBtn'));
    await pg.evaluate(() => window.scrollTo(0, 0));
    if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });
    await pg.evaluate(() => Object.keys(localStorage).filter(k => /^fill/.test(k)).forEach(k => localStorage.removeItem(k)));
    await currency('USD');
    assert.strictEqual(await pg.$('#unsavedBar'), null);
    assert.strictEqual((await saved()).settings.currency, 'USD');

    assert.deepStrictEqual(errors, [], 'no script errors');
    console.log('ok   bug fixes on the screens: schedule settings, diary photos, full storage');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
