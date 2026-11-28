/* Copies ../web into ./web for packaging and gives the installer the Android app's version number. */
'use strict';
const fs = require('fs'), path = require('path');
const root = __dirname, src = path.join(root, '..', 'web'), dst = path.join(root, 'web');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
const gradle = fs.readFileSync(path.join(root, '..', 'app', 'build.gradle'), 'utf8');
const m = /versionName\s+'([\d.]+)'/.exec(gradle);
const pj = path.join(root, 'package.json'), pkg = JSON.parse(fs.readFileSync(pj, 'utf8'));
if (m && pkg.version !== m[1]) { pkg.version = m[1]; fs.writeFileSync(pj, JSON.stringify(pkg, null, 2) + '\n'); }
console.log('web copied, version ' + pkg.version);
