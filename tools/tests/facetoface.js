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
  function testFaceToFaceBatchB() {
    head('Face to face: Shogi, Mancala and Hex adopt it (#1802)');
    const sg = read('www/games/shogi/index.html'), mc = read('www/games/mancala/index.html'), hx = read('www/games/hex/index.html');
    ok(/C\.faceToFace\.apply\(standG, ctx\.store, S\.mode === 'two'\)/.test(sg), 'shogi turns the top hand label only in two-player mode');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(sg), 'shogi keeps the switch in its options dialog');
    ok(/top\.appendChild\(C\.faceToFace\.gear\(ctx\.store, drawPlayers\)\)/.test(mc), 'mancala ends its options row with the core gear');
    ok(/C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(mc), 'mancala turns the rival bar only in two-player mode');
    ok(/C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(hx), 'hex turns the second side box only in two-player mode');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(hx), 'hex keeps the switch in its options dialog');
    ok(/\.hx-side--on\.ch-face\.ch-face\s*\{\s*transform:\s*rotate\(180deg\)\s*translateY/.test(hx), 'hex keeps the half turn when the side is raised');
    ok(![sg, mc, hx].some((h) => /faceToFace:\s*'/.test(h)), 'no game carries a copy of the string');
  }
  return { testFaceToFaceCore, testFaceToFaceCheckers, testFaceToFaceBatchB };
};
