/* Checks the Windows wrapper files without running Electron. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'electron', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(root, 'app', 'build.gradle'), 'utf8');
assert.strictEqual(pkg.main, 'main.js');
assert.ok(fs.existsSync(path.join(root, 'electron', pkg.main)));
assert.strictEqual(pkg.build.appId, 'com.nhahmed.constructionpm');
assert.ok(pkg.build.files.indexOf('web/**/*') >= 0, 'the web app is packaged');
assert.ok(fs.existsSync(path.join(root, 'electron', pkg.build.win.icon)), 'icon exists');
assert.strictEqual(pkg.version, /versionName\s+'([\d.]+)'/.exec(gradle)[1], 'same version as the Android app');
const main = fs.readFileSync(path.join(root, 'electron', 'main.js'), 'utf8');
assert.ok(/app:\/\/local\/index\.html/.test(main) && /startsWith\(WEB \+ path\.sep\)/.test(main), 'pages are served only from the web folder');
assert.ok(fs.existsSync(path.join(root, 'web', 'index.html')));
assert.ok(fs.existsSync(path.join(root, '.github', 'workflows', 'build-windows.yml')));
console.log('ok   windows wrapper files');
