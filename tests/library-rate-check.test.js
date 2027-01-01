/* Mistakes found by pricing every built-in analysis with real price lists: outputs per hour, wrong tiles, missing materials. They must not come back. */
'use strict';
const assert = require('assert'), I = require('../web/analysis-library.js').items, S = require('../web/starter-lib.js'), L = require('../web/logic.js');
const one = re => { const f = I.filter(x => re.test(x.n)); assert.strictEqual(f.length, 1, re + ' ' + f.length); return f[0]; }, q = (x, n) => (x.m.filter(m => m[0] === n)[0] || [])[2];
/* every material and trade is in the price library, in a unit that fits */
const M = {}; S.materials.forEach(r => { M[r[0]] = { desc: r[0], pUnit: r[1], aUnit: r[2], conv: r[3] }; });
I.forEach(x => { x.m.forEach(m => { assert.ok(M[m[0]], x.n + ': ' + m[0]); assert.notStrictEqual(L.unitFit(m[1], M[m[0]], 'materials'), false, x.n + ': unit of ' + m[0]); }); x.c.forEach(c => assert.ok(S.labour.includes(c[0]), x.n + ': ' + c[0])); assert.strictEqual(new Set(x.c.map(c => c[0])).size, x.c.length, 'a trade twice: ' + x.n); });
/* names that no price list has */
assert.ok(!I.some(x => x.m.some(m => m[0] === 'Mortar') || x.c.some(c => /^(Carpenter|Mason) I+$/.test(c[0]))));
/* sheet metal by the metre: a day's work, not an hour's */
const sheet = I.filter(x => x.u === 'M' && /^(G-\s?(28|30) galvanized|PVC down pipe)/i.test(x.n) && /gutter|down pipe|coping|ridge/i.test(x.n)); assert.ok(sheet.length > 25); sheet.forEach(x => assert.ok(x.o > 20, x.n + ' ' + x.o));
I.filter(x => /^(16A|Socket point)/.test(x.n) && /socket/i.test(x.n)).forEach(x => assert.strictEqual(x.o, 6, x.n));
/* the material is the one the wording names */
I.filter(x => x.k === 'C2 Floor Finishes' && /tile/i.test(x.n)).forEach(x => assert.ok(!x.m.some(m => m[0] === 'Adhesive glue') || /PVC/.test(x.n), x.n));
I.forEach(x => { if (/porc[ey]l/i.test(x.n) && !/ceramic/i.test(x.n)) assert.ok(!x.m.some(m => /^Ceramic/.test(m[0])), x.n); if (/terrazz?o/i.test(x.n)) assert.ok(!x.m.some(m => /^Marble/.test(m[0])), x.n); });
assert.ok(q(one(/^300x300x10mm non slippery ceramic/), 'Ceramic tile 10 mm')); assert.ok(q(one(/80L/), 'Electric water heater 80 L'));
assert.strictEqual(q(one(/^Flush mounted light points fed/), 'Electric wire 2.5 mm2'), 13.2); assert.strictEqual(q(one(/^Light point including two way/), 'Electric wire 2.5 mm2'), 13.2);
assert.strictEqual(q(one(/^Fill around foundation from granular/), 'Selected material'), 1.25); assert.strictEqual(q(one(/terrazzo window sill\.$/), 'Terrazzo window sill'), 1.02);
/* mortar: the same mix as the other works */
const w = one(/^250mm\.thick Double Brick/); assert.strictEqual(q(w, 'Cement - PPC'), 39.1); assert.strictEqual(q(one(/^40cm\. thick masonry foundation/), 'Cement - PPC'), 150);
/* outputs against the national norms report and the Federal Housing Corporation manual */
const near = (re, lo, hi) => { const f = I.filter(x => re.test(x.n)); assert.ok(f.length, String(re)); f.forEach(x => assert.ok(x.o >= lo && x.o <= hi, x.n + ' ' + x.o)); };
near(/^Steel (members|columns) of RHS|^RHS purlin/, 150, 250); near(/^G-\s?(28|30) galvanized metal sheet gutter/, 20, 40); near(/Galvanized Steel Flashing Deve/, 16, 45); near(/galvanized steel coping/, 23, 43); near(/galvanized steel roof ridge/, 29, 44);
near(/^Corrugated iron sheet Roof cover|^G-\d\d Corrugated iron sheet Roof/i, 17, 41); near(/^Supply and Fix in position according to ST Drawing.*(8|10|12|14|16|20|24)mm deformed bar/s, 90, 180);
/* a deeper pit is never faster; one labourer digs at most 2 m3 of ordinary soil a day */
const pit = [/^Pit excavation in ordinary soil to depth of 1500/, /^Pit excavation in ordinary soil over 1500mm.*3000mm\.$/, /^Pit excavation in ordinary soil over 3000mm/].map(r => one(r).o); assert.ok(pit[0] > pit[1] && pit[1] > pit[2], pit.join());
I.filter(x => /^(Bulk|Pit|Trench) excavation in ordinary soil/.test(x.n) && !/machine/.test(x.n)).forEach(x => assert.ok(x.o / x.c.filter(c => c[0] === 'Daily Labour')[0][1] <= 2, x.n));
/* a loader or a tipper is not on a septic tank for all its days */
I.filter(x => /^Construct a septic tank/.test(x.n)).forEach(x => x.e.forEach(e => { if (/Loader|Dump/.test(e[0])) assert.ok(e[1] * e[2] / x.o <= 3, x.n.slice(0, 60)); }));
/* electrical and plumbing: wire, boxes, main breaker, nothing counted twice */
const has = (x, re) => x.m.some(m => re.test(m[0]));
I.filter(x => /^E1/.test(x.k) && /socket point|light point/i.test(x.n)).forEach(x => assert.ok(has(x, /wire|cable/), 'no wire: ' + x.n));
I.filter(x => /^E1/.test(x.k)).forEach(x => { const c = x.m.filter(m => /conduit/.test(m[0]))[0], w = x.m.filter(m => /^PVC power cable/.test(m[0]))[0]; if (c && w) assert.ok(w[2] <= c[2] * 1.15, 'cable longer than the conduit: ' + x.n); assert.ok(!/^Data/.test(x.n) || !has(x, /socket$/), x.n); });
I.filter(x => /^E1/.test(x.k) && /^(Flush mounting socket|Single switch|Double gang|Two way|Intermediate)/.test(x.n)).forEach(x => assert.ok(has(x, /^Flush mounting box$/), 'no box: ' + x.n));
assert.ok(has(one(/^MDB 50A\/3ph/), /^MCB 50 A \/ 3 phase$/));
I.filter(x => /^D1/.test(x.k) && /water closet|close-coupled WC/i.test(x.n) && !/shattaf/i.test(x.n)).forEach(x => assert.ok(!has(x, /shattaf/), x.n));
I.filter(x => has(x, /^PPR pipe \d+ mm/)).forEach(x => assert.ok(has(x, /^PPR pipe clip$/), 'no clips: ' + x.n));
/* two analyses of one unit never share a name */
{ const seen = {}; I.forEach(x => { const k = x.n.toLowerCase() + '|' + x.u; assert.ok(!seen[k], 'same name twice: ' + x.n); seen[k] = 1; }); }
console.log('library rate check ok');
/* one cutting disc does 100 kg of steel, in every steel work */
require('../web/analysis-library.js').items.forEach(function (x) {
  var d = x.m.filter(function (m) { return m[0] === 'Cutting disc'; })[0]; if (!d) return;
  var kg = x.m.reduce(function (t, m) { return t + (m[1] === 'KG' ? m[2] : 0); }, 0);
  require('assert').ok(Math.abs(d[2] - kg / 100) < 0.006, x.n + ': ' + d[2] + ' discs for ' + kg + ' kg');
});
console.log('cutting discs ok');
