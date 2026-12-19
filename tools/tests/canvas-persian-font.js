'use strict';
// #1771: Mini-Golf's aim-power label drew the Persian zero as a small square. Its canvas font
// was `system-ui, sans-serif`, and on the phone that falls to a font whose U+06F0 is a tiny
// boxy dot, which the label's outline made look like a square. Vazirmatn is the shipped font
// and draws it as a round dot; games write it first so the digit looks the same everywhere.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // Fixed text that never holds a Persian digit: Latin digits through String(), or CJK and
  // Latin captions. Anything not listed here must name Vazirmatn (or read the body's font).
  const LATIN_ONLY = {
    'eightball': 'ball numbers are drawn with String(b.id)',
    'yut': 'piece counts are drawn with String(count)',
    'janggi': 'fixed CJK caption and Noto Serif SC glyphs',
    'xiangqi': 'fixed Latin caption and Noto Serif SC glyphs',
    'sittuyin': 'fixed "8 x 8" caption',
    'shogi': 'Noto Serif JP glyphs'
  };

  function testCanvasPersianFont() {
    head('Canvas text names the Vazirmatn font (#1771)');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8'));
    const list = Array.isArray(games) ? games : games.games;
    ok(Array.isArray(list) && list.length > 50, 'the catalogue lists games (' + (list || []).length + ')');
    let scanned = 0, assignments = 0;
    const bad = [];
    for (const g of list) {
      const f = path.join(ROOT, 'www/games', g.id, 'index.html');
      if (!fs.existsSync(f)) continue;
      scanned++;
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        // only a literal family written in the file; getComputedStyle(body).fontFamily and the
        // helpers built on it already carry Vazirmatn from the core's --f
        const m = line.match(/\b(?:g|gc|ctx|c2d|cx)\.font\s*=\s*(['"][^;\n]*)/);
        if (!m || /getComputedStyle|\bfont\(|\bfontFamily\(|\bFONT\b|\bT\.font\b|\+\s*font\b/.test(m[1]) || !/(sans-serif|serif|system-ui)/.test(m[1])) return;
        assignments++;
        if (!/Vazirmatn/.test(m[1]) && !LATIN_ONLY[g.id]) bad.push(g.id + ':' + (i + 1));
      });
    }
    ok(scanned > 50 && assignments >= 20, 'the scan saw many games and literal canvas fonts (' + scanned + ' games, ' + assignments + ' fonts)');
    ok(!bad.length, 'every literal canvas font names Vazirmatn first' + (bad.length ? ' (not in: ' + bad.join(', ') + ')' : ''));
    const mg = fs.readFileSync(path.join(ROOT, 'www/games/minigolf/index.html'), 'utf8');
    ok(/g\.font = '800 26px Vazirmatn, system-ui, sans-serif'/.test(mg), 'Mini-Golf\'s aim-power label uses Vazirmatn');
  }
  return { testCanvasPersianFont };
};
