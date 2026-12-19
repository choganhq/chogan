'use strict';
// Rebuilds www/whatsnew.json from the store changelogs of the current version, so the
// Profile's "What's new" reads the same text offline and needs no build step (#1757).
// Run it after bumping www/version.js and writing the changelogs; a test fails until you do.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIRS = { fa: 'fa', en: 'en-US', zh: 'zh-CN', de: 'de-DE', es: 'es-ES', pl: 'pl-PL', fr: 'fr-FR', ar: 'ar', hi: 'hi-IN', ru: 'ru-RU', pt: 'pt-BR', it: 'it-IT', el: 'el-GR', ca: 'ca' };
const v = fs.readFileSync(path.join(ROOT, 'www/version.js'), 'utf8');
const version = v.match(/APP_VERSION = '([^']+)'/)[1];
const code = v.match(/APP_VERSION_CODE = (\d+)/)[1];
const notes = {};
for (const [l, d] of Object.entries(DIRS)) {
  notes[l] = fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', d, 'changelogs', code + '.txt'), 'utf8').trim();
}
fs.writeFileSync(path.join(ROOT, 'www/whatsnew.json'), JSON.stringify({ version, notes }, null, 1) + '\n');
console.log('whatsnew.json: ' + version + ', ' + Object.keys(notes).length + ' languages');
