'use strict';
// #1802: one shared "Face to face" option in the core, piloted in Checkers. Chess and
// Chinese chess keep their own copy until the helper can replace it.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const dictOf = (src, code) => {
    const m = src.match(new RegExp('\\n\\s{4,8}' + code + ':\\s*\\{'));
    if (!m) return null;
    let i = src.indexOf('{', m.index), depth = 0, j = i;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) break;
    }
    const out = {}, re = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*'((?:[^'\\]|\\.)*)'/g;
    let x;
    while ((x = re.exec(src.slice(i, j)))) out[x[1]] = x[2];
    return out;
  };

  function testFaceToFaceCore() {
    head('Face to face: the core string, helper and rule (#1802)');
    const js = read('www/lib/chogan.js'), css = read('www/lib/chogan.css');
    ok(Array.isArray(LOCALE_CODES) && LOCALE_CODES.length > 0, 'the language list is not empty (' + (LOCALE_CODES || []).length + ')');
    const seen = new Set();
    for (const code of LOCALE_CODES || []) {
      const d = dictOf(js, code);
      const v = d && d.faceToFace;
      ok(!!v && v.trim().length > 0, 'core string faceToFace exists in ' + code);
      if (v && code !== 'en') seen.add(v);
    }
    ok(seen.size >= (LOCALE_CODES || []).length - 2, 'the translations differ from each other (' + seen.size + ' distinct)');
    ok(/Chogan\.faceToFace\s*=\s*\{/.test(js) && /row:\s*function/.test(js) && /apply:\s*function/.test(js) && /gear:\s*function/.test(js), 'the core exposes Chogan.faceToFace with row, gear and apply');
    ok(/@container game \(max-aspect-ratio: 5 \/ 4\)\s*\{[^}]*\.ch-face\.ch-face\s*\{\s*transform:\s*rotate\(180deg\)/.test(css), 'chogan.css turns .ch-face 180 degrees in a portrait-ish window');
  }

  function testFaceToFaceCheckers() {
    head('Face to face: Checkers adopts it (#1802)');
    const html = read('www/games/checkers/index.html');
    ok(/top\.appendChild\(C\.faceToFace\.gear\(ctx\.store/.test(html), 'checkers ends its options row with the core gear');
    ok(/C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(html), 'checkers turns the opponent bar only in two-player mode');
    ok(!/faceToFace:\s*'/.test(html), 'checkers carries no copy of the string');
  }
  // Reversi, Go and Gomoku: each turns player 2's bar only in two-player mode and keeps the gear in its options
  function testFaceToFaceBoardGames() {
    head('Face to face: Reversi, Go and Gomoku adopt it (#1802)');
    const turn = (g, p) => new RegExp('@container game \\(max-aspect-ratio: 5 / 4\\) \\{ \\.' + p + '-player--on\\.ch-face\\.ch-face \\{ transform: rotate\\(180deg\\) translateY\\(-2px\\)').test(read('www/games/' + g + '/index.html'));
    [['reversi', 'rv'], ['go', 'go'], ['gomoku', 'gk']].forEach(([g, p]) => {
      const html = read('www/games/' + g + '/index.html');
      ok(/if \(p === 2\) C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(html), g + ' turns the second bar only in two-player mode');
      ok(turn(g, p), g + ' keeps the half turn on the lifted turn marker');
      ok(!/faceToFace:\s*'/.test(html), g + ' carries no copy of the string');
    });
    ok(/top\.appendChild\(C\.faceToFace\.gear\(ctx\.store, drawPlayers\)\)/.test(read('www/games/reversi/index.html')) && /S\.mode !== 'net'\) top\.appendChild\(C\.faceToFace\.gear/.test(read('www/games/reversi/index.html')), 'reversi puts the gear in its options row, not in two-phone play');
    ok(/top\.appendChild\(C\.faceToFace\.gear\(ctx\.store, drawPlayers\)\)/.test(read('www/games/gomoku/index.html')), 'gomoku puts the gear in its options row');
    ok(/C\.faceToFace\.row\(ctx\.store, drawPlayers\)/.test(read('www/games/go/index.html')), 'go adds the switch to the settings window its gear opens');
  }
  return { testFaceToFaceCore, testFaceToFaceCheckers, testFaceToFaceBoardGames };
};
