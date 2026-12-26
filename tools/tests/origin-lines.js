// #1949 (after the #1710 pilot): every game's help ends with where the game comes from. A
// game missing from a language file would silently show no section, so each one is read.
'use strict';

module.exports = function ({ ok, head, fs, path, ROOT, LOCALE_CODES }) {
  return {
    testOriginLines() {
      head('help origin section in every game (#1949)');
      const ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'www', 'games.json'), 'utf8')).games.map((g) => g.id);
      ok(ids.length > 0 && LOCALE_CODES.length > 1, 'games and locales are listed');
      const sw = fs.readFileSync(path.join(ROOT, 'www', 'sw.js'), 'utf8');
      for (const lang of LOCALE_CODES) {
        const file = path.join(ROOT, 'www', 'lib', 'origins', lang + '.js');
        let table = null;
        if (fs.existsSync(file)) new Function('Chogan', fs.readFileSync(file, 'utf8'))({ originsLoaded: (l, t) => { if (l === lang) table = t; } });
        ok(!!table, lang + ': the origins file loads under its own code');
        if (!table) continue;
        const missing = ids.filter((id) => !table[id] || !(table[id][0] || '').trim());
        ok(!missing.length, lang + ': every game has an origin' + (missing.length ? '; missing: ' + missing.join(', ') : ''));
        const bad = Object.keys(table).filter((id) => table[id][1] && !/^https:\/\/[a-z]+\.wikipedia\.org\/wiki\/\S+$/.test(table[id][1]));
        ok(!bad.length, lang + ': every link is a Wikipedia article' + (bad.length ? ': ' + bad.join(', ') : ''));
        ok(sw.includes("'./lib/origins/" + lang + ".js'"), lang + ': the file works offline');
      }
      const core = fs.readFileSync(path.join(ROOT, 'www', 'lib', 'chogan.js'), 'utf8');
      ok(/ui\.originSection\(box, o\.title\)/.test(core) && /heading !== Chogan\.t\('helpT'\)/.test(core), 'the core adds the section to a help window');
      // the core finds a help window by its title, so a game titling it otherwise would get none
      const untitled = ids.filter((id) => !/title:\s*(C|Chogan)\.t\('helpT?'\)/.test(fs.readFileSync(path.join(ROOT, 'www', 'games', id, 'index.html'), 'utf8')));
      ok(!untitled.length, 'every game has a help window the core knows' + (untitled.length ? ': ' + untitled.join(', ') : ''));
    }
  };
};
