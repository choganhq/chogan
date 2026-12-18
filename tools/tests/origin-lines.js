// #1710: the pilot 'Origin' line in the help of Shogi, Liar's Dice and Pegfall. A language
// that misses it would show the raw key in «?», so every locale must carry a real sentence.
'use strict';

const PILOT = { shogi: 'sgOrigin', liarsdice: 'ldOrigin', pegfall: 'pfOrigin' };

module.exports = function ({ ok, head, fs, path, ROOT, LOCALE_CODES }) {
  return {
    testOriginLines() {
      head('help origin lines (#1710)');
      ok(LOCALE_CODES.length > 1, 'locale list is not empty');
      for (const [game, key] of Object.entries(PILOT)) {
        const html = fs.readFileSync(path.join(ROOT, 'www', 'games', game, 'index.html'), 'utf8');
        ok(html.includes("C.t('" + key + "')"), game + ' help shows ' + key);
        const marks = [...html.matchAll(/^\s*(\w\w)\s*:\s*\{/gm)].filter((m) => LOCALE_CODES.includes(m[1]));
        const seen = {};
        for (const m of html.matchAll(new RegExp('(?<![\\w.])' + key + "\\s*:\\s*'((?:\\\\.|[^'\\\\])*)'", 'g'))) {
          const lang = marks.filter((x) => x.index < m.index).pop();
          if (lang) seen[lang[1]] = m[1];
        }
        const missing = LOCALE_CODES.filter((l) => !seen[l] || seen[l].length < 40);
        ok(!missing.length, game + '.' + key + ' in every language' + (missing.length ? '; missing: ' + missing : ''));
        // wording the independent check required: hedge the Inca story, no claim of descent from Galton
        if (game === 'liarsdice') ok(!/no record/i.test(seen.en) && /uncertain/.test(seen.en), 'liarsdice origin is hedged, not asserted');
        if (game === 'pegfall') ok(!/comes from/i.test(seen.en) && /Galtonbrett/.test(seen.de) && !/Galtons/.test(seen.de), 'pegfall origin is a resemblance; German says Galtonbrett only');
      }
    }
  };
};
