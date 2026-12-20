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
    // #1798: the window lists every release, newest first, from one file per language
    const hist = {};
    for (const l of LOCALE_CODES) { try { hist[l] = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/whatsnew', l + '.json'), 'utf8')); } catch (e) { hist[l] = null; } }
    ok(LOCALE_CODES.every((l) => Array.isArray(hist[l]) && hist[l].length > 10), 'every language has a history file with the releases (run node tools/whatsnew.js)');
    ok(LOCALE_CODES.every((l) => hist[l] && hist[l].length === hist.en.length), 'every language lists the same releases');
    ok(hist.en && hist.en[0].v === version && /^\d{4}-\d{2}-\d{2}$/.test(hist.en[0].d), 'the newest entry is the current version, with its day');
    const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let k = 0; k < 3; k++) { if (x[k] !== y[k]) return x[k] > y[k]; } return false; };
    ok(hist.en && hist.en.every((r, i) => i === 0 || newer(hist.en[i - 1].v, r.v)), 'releases run newest first');
    ok(hist.en && hist.en.every((r) => r.t.length > 10 && r.t.length < 600), 'every release has a changelog text under the store limit');
    ok(hist.fa && hist.fa[0].t === d.notes.fa && hist.en[0].t === d.notes.en, 'the newest history text equals the current notes');
    ok(/fetch\('whatsnew\/' \+ C\.state\.settings\.lang \+ '\.json'\)[\s\S]*?\.catch\(current\)/.test(menu), 'the window loads the language file and falls back to the precached current notes offline');
    // #1801: the games the newest release shipped with; every id must still exist and the window must read the file
    let ids = [], games = [];
    try { ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/whatsnew/ids.json'), 'utf8')); games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.map((g) => g.id); } catch (e) { /* reported below */ }
    ok(ids.length > 100 && ids.every((i) => games.indexOf(i) >= 0), 'whatsnew/ids.json lists release games that still exist');
    ok(/fetch\('whatsnew\/ids\.json'\)/.test(menu) && /whatsNewNew/.test(menu), 'the window lists games added since the release');
    const sw = fs.readFileSync(path.join(ROOT, 'www/sw.js'), 'utf8');
    ok(/const SHELL = \[[\s\S]*?'\.\/whatsnew\.json'/.test(sw), 'the service worker precaches whatsnew.json, so it reads offline');
    ok(/const SHELL = \[[\s\S]*?'\.\/whatsnew\/ids\.json'/.test(sw), 'the service worker precaches whatsnew/ids.json, so the games line shows on a first offline run');
  }
  return { testWhatsNew };
};
