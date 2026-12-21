'use strict';
// Rebuilds www/whatsnew.json from the store changelogs of the current version, so the
// Profile's "What's new" reads the same text offline and needs no build step (#1757).
// Release step (#1804): www/whatsnew-next.json holds the fixes merged since the last release, one
// object per item with every LOCALES language. Once the release is cut, set its "items" to [] so the
// next cycle starts empty; the window shows nothing for an empty list. This tool only reports a
// non-empty list, because the changelog wording stays hand-written.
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

// #1798: every release, newest first, one small file per language (www/whatsnew/<lang>.json) that the
// window loads on demand, so a language's history is not downloaded by players who never open it. A
// release a language has no changelog for shows the English text. The version name and date come from
// the release tag, because the changelogs are named by version code only.
const { execFileSync } = require('child_process');
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' });
const byCode = {};
git('tag', '--list', 'v*').split('\n').filter(Boolean).forEach((tag) => {
  let m;
  try { m = git('show', tag + ':www/version.js').match(/APP_VERSION_CODE = (\d+)/); } catch (e) { return; }
  if (m) byCode[m[1]] = { v: tag.slice(1), d: git('log', '-1', '--format=%cs', tag).trim() };
});
// The version being released has no tag yet: take it from version.js and today's date from APP_RELEASED.
const rel = v.match(/APP_RELEASED = '([^']+)'/);
if (!byCode[code]) byCode[code] = { v: version, d: rel ? rel[1] : '' };
const read = (dir, c) => { try { return fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', dir, 'changelogs', c + '.txt'), 'utf8').trim(); } catch (e) { return ''; } };
const codes = Object.keys(byCode).filter((c) => read('en-US', c)).sort((a, b) => b - a);
fs.mkdirSync(path.join(ROOT, 'www/whatsnew'), { recursive: true });
for (const [l, d] of Object.entries(DIRS)) {
  const list = codes.map((c) => ({ v: byCode[c].v, d: byCode[c].d, t: read(d, c) || read('en-US', c) }));
  fs.writeFileSync(path.join(ROOT, 'www/whatsnew', l + '.json'), JSON.stringify(list) + '\n');
}
// #1801: the games the newest release shipped with, so the page can list games added since without
// any text to write or translate (games.json minus this list; read from the release tag once it exists).
let gamesJson;
try { gamesJson = require('child_process').execFileSync('git', ['-C', ROOT, 'show', 'v' + version + ':www/games.json'], { encoding: 'utf8' }); } catch (e) { gamesJson = fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8'); } // no tag yet: the release being cut
fs.writeFileSync(path.join(ROOT, 'www/whatsnew/ids.json'), JSON.stringify(JSON.parse(gamesJson).games.map((g) => g.id)) + '\n');
console.log('whatsnew/<lang>.json: ' + codes.length + ' releases, ' + Object.keys(DIRS).length + ' languages');

try {
  const next = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/whatsnew-next.json'), 'utf8'));
  if (next.items && next.items.length) console.log('www/whatsnew-next.json still has ' + next.items.length + ' item(s): empty "items" once this release is tagged');
} catch (e) { console.log('www/whatsnew-next.json is missing or unreadable: ' + e.message); }
