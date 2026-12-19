'use strict';
// #1757: a player on an old build could not see what changed. The Profile has a "What's new"
// row that reads www/whatsnew.json (the current version's store changelog, all languages).
// The file is written by tools/whatsnew.js; this fails when a release bumps the version and
// forgets to rebuild it, so the window never shows the previous release's notes.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  function testWhatsNew() {
    head("Profile: What's new window (#1757)");
    const ver = fs.readFileSync(path.join(ROOT, 'www/version.js'), 'utf8');
    const version = (ver.match(/APP_VERSION = '([^']+)'/) || [])[1];
    const code = (ver.match(/APP_VERSION_CODE = (\d+)/) || [])[1];
    let d = null;
    try { d = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/whatsnew.json'), 'utf8')); } catch (e) { /* reported below */ }
    ok(d && d.version === version, 'whatsnew.json is for the current APP_VERSION (run node tools/whatsnew.js)');
    ok(d && LOCALE_CODES.every((l) => typeof d.notes[l] === 'string' && d.notes[l].length > 20), 'whatsnew.json has notes in every language');
    const dirs = { en: 'en-US', fa: 'fa' };
    for (const l of Object.keys(dirs)) {
      const f = fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', dirs[l], 'changelogs', code + '.txt'), 'utf8').trim();
      ok(d && d.notes[l] === f, l + ' notes equal the store changelog of version code ' + code);
    }
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok((menu.match(/\bwhatsNew: '[^']+'/g) || []).length === LOCALE_CODES.length, 'the row label exists in every language');
    ok(/el\('div', \{ class: 'ch-item__label', text: C\.t\('whatsNew'\) \}\)/.test(menu) && /updateRow\(\),\s*whatsNewRow\(\),/.test(menu), 'the Profile shows the row under the update row');
    const sw = fs.readFileSync(path.join(ROOT, 'www/sw.js'), 'utf8');
    ok(/const SHELL = \[[\s\S]*?'\.\/whatsnew\.json'/.test(sw), 'the service worker precaches whatsnew.json, so it reads offline');
  }
  return { testWhatsNew };
};
