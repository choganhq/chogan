'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // JSON.parse keeps the last of two equal keys without a word, so a doubled
  // "updated" line in the Sudoku entry reached main (#1972).
  function testGamesJsonNoDoubleKeys() {
    head('games.json: no key twice in one entry');
    const text = fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8');
    const entries = text.split(/\n    \{\n/).slice(1);
    const twice = entries.map((e) => {
      const keys = e.match(/^      "[^"]+":/gm) || [];
      return keys.filter((k, i) => keys.indexOf(k) !== i).map((k) => (e.match(/"id": "([^"]+)"/) || [])[1] + ' ' + k.trim());
    }).flat();
    ok(entries.length > 30 && !twice.length, 'no doubled key in ' + entries.length + ' entries' + (twice.length ? '; ' + twice.join(', ') : ''));
  }
  return { testGamesJsonNoDoubleKeys };
};
