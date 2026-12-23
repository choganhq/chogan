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
    ok(/@supports not \(container-type: size\)\s*\{\s*@media \(max-aspect-ratio: 5 \/ 4\)\s*\{[^}]*\.ch-face\.ch-face\s*\{\s*transform:\s*rotate\(180deg\)/.test(css), 'engines without container queries (Android 8 WebView, older WebKit) turn .ch-face through a window media query (#1827)');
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
    // since #1859 the gear holds the renju switch too, so it is Gomoku's own button
    ok(/top\.appendChild\(gearBtn\)/.test(read('www/games/gomoku/index.html')) && /C\.faceToFace\.row\(ctx\.store, drawPlayers\)/.test(read('www/games/gomoku/index.html')), 'gomoku puts the gear in its options row, and its sheet holds the switch');
    ok(/C\.faceToFace\.row\(ctx\.store, drawPlayers\)/.test(read('www/games/go/index.html')), 'go adds the switch to the settings window its gear opens');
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
  function testFaceToFaceThree() {
    head('Face to face: Backgammon, Morris and Four in a Row adopt it (#1802)');
    const bg = read('www/games/backgammon/index.html'), mr = read('www/games/morris/index.html'), fr = read('www/games/fourrow/index.html');
    ok(/top\.appendChild\(C\.faceToFace\.gear\(ctx\.store, drawPlayers\)\)/.test(bg) && /C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(bg), 'backgammon: gear in the options row, second bar turned only in two-player mode');
    ok(/\.bg-player--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(bg), 'backgammon: the lifted turn marker keeps the half turn');
    ok(/topRow\.appendChild\(C\.faceToFace\.gear\(ctx\.store, drawPlayers\)\)/.test(mr) && /C\.faceToFace\.apply\(rivalCard, ctx\.store, S\.mode === '2p'\)/.test(mr), 'morris: gear in the options row, rival card turned only in two-player mode');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(fr) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(fr), 'fourrow: the row sits in the existing gear sheet, second bar turned only in two-player mode');
    ok(/\.fr-player--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(fr), 'fourrow: the lifted turn marker keeps the half turn');
    ok(!/faceToFace:\s*'/.test(bg + mr + fr), 'the three games carry no copy of the string');
  }
  function testFaceToFaceG() {
    head('Face to face: Ur and Hnefatafl adopt it, Janggi keeps its own (#1802)');
    const ur = read('www/games/ur/index.html'), hn = read('www/games/hnefatafl/index.html'), jn = read('www/games/janggi/index.html');
    ok(/if \(k === 1\) C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(ur), 'ur turns the second side box only in two-player mode');
    ok(/if \(o\.mode === 'two'\) body\.appendChild\([^\n]*C\.faceToFace\.row\(ctx\.store/.test(ur), 'ur offers the switch in its options dialog for two players only');
    ok(/\.ur-side--on\.ch-face\.ch-face\s*\{\s*transform:\s*rotate\(180deg\)\s*translateY/.test(ur), 'ur keeps the half turn when the side is raised');
    ok(/C\.faceToFace\.apply\(rivalCard, ctx\.store, S\.mode === '2p'\)/.test(hn), 'hnefatafl turns the rival card only in two-player mode');
    ok(/if \(o\.mode === '2p'\) body\.appendChild\([^\n]*C\.faceToFace\.row\(ctx\.store/.test(hn), 'hnefatafl offers the switch in its options dialog for two players only');
    ok(!/faceToFace:\s*'/.test(ur + hn), 'the two games carry no copy of the string');
    ok(!/C\.faceToFace/.test(jn) && /jnFace/.test(jn), 'janggi has no bar to turn and keeps its own piece-facing option');
  }
  function testFaceToFaceF() {
    head('Face to face: Apiary, Hillside and Latrunculi adopt it (#1802)');
    const ap = read('www/games/apiary/index.html'), hs = read('www/games/hillside/index.html'), lt = read('www/games/latrunculi/index.html');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(ap) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(ap), 'apiary: the row sits in its settings dialog, the second side turned only in two-player mode');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(hs) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(hs), 'hillside: the row sits in its settings dialog, the second side turned only in two-player mode');
    ok(/C\.faceToFace\.row\(ctx\.store, drawPlayers\)/.test(lt) && /C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(lt), 'latrunculi: the row sits in its settings dialog, the rival card turned only in two-player mode');
    ok(!/faceToFace:\s*'/.test(ap + hs + lt), 'the three games carry no copy of the string');
  }
  function testFaceToFaceH() {
    head('Face to face: Aadu Puli and Yut adopt it (#1802)');
    const ad = read('www/games/aadupuli/index.html'), yu = read('www/games/yut/index.html');
    ok(/C\.faceToFace\.apply\(rivalCard, ctx\.store, S\.mode === '2p'\)/.test(ad), 'aadupuli turns the rival card only in two-player mode');
    ok(/o\.mode === '2p'\) body\.appendChild\(C\.faceToFace\.row\(ctx\.store/.test(ad), 'aadupuli shows the switch in its options only for two players');
    ok(/C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'people'\)/.test(yu), 'yut turns the second box only in two-player mode');
    ok(/o\.mode === 'people'\) body\.appendChild\(C\.faceToFace\.row\(ctx\.store/.test(yu), 'yut shows the switch in its options only for two players');
    ok(/\.yu-player--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(yu), 'yut keeps the half turn when the box is raised');
    ok(![ad, yu].some((h) => /faceToFace:\s*'/.test(h)), 'no game carries a copy of the string');
  }
  function testFaceToFaceE() {
    head('Face to face: Fourfold, Senet and Push Out adopt it (#1802)');
    const ff = read('www/games/fourfold/index.html'), sn = read('www/games/senet/index.html'), po = read('www/games/pushout/index.html');
    ok(/C\.faceToFace\.apply\(chips\[k\], ctx\.store, G\.mode === 'two'\)/.test(ff) && /k === 1\) C\.faceToFace\.apply/.test(ff), 'fourfold: only the second chip turns, only in two-player mode');
    ok(/C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(sn) && /k === 1\) C\.faceToFace\.apply/.test(sn), 'senet: only the second side box turns, only in two-player mode');
    ok(/C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two'\)/.test(po) && /k === 1\) C\.faceToFace\.apply/.test(po), 'pushout: only the second side box turns, only in two-player mode');
    for (const [n, h] of [['fourfold', ff], ['senet', sn], ['pushout', po]]) {
      ok(/if \(o\.mode === 'two'\) body\.appendChild\(el\('div', \{ class: 'ch-list' \}, \[C\.faceToFace\.row\(ctx\.store/.test(h), n + ': the switch sits in the existing settings sheet, two-player only');
    }
    ok(/\.fo-chip--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(ff), 'fourfold: the lifted turn marker keeps the half turn');
    ok(/\.sn-side--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(sn), 'senet: the lifted turn marker keeps the half turn');
    ok(/\.po-side--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(po), 'pushout: the lifted turn marker keeps the half turn');
    ok(!/faceToFace:\s*'/.test(ff + sn + po), 'the three games carry no copy of the string');
  }
  function testFaceToFaceD() {
    head('Face to face: Corridor, Dicelands and Corners adopt it (#1802)');
    const cr = read('www/games/corridor/index.html'), dl = read('www/games/dicelands/index.html'), cn = read('www/games/corners/index.html');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(cr) && /C\.faceToFace\.apply\(b, ctx\.store, G\.mode === 'people' && !G\.daily\)/.test(cr), 'corridor: the row sits in the existing gear sheet, second bar turned only in two-player mode');
    ok(/\.cr-player--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(cr), 'corridor: the lifted turn marker keeps the half turn');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(dl) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two' && !G\.daily\)/.test(dl), 'dicelands: the row sits in the existing gear sheet, second bar turned only in two-player mode');
    ok(/C\.faceToFace\.row\(ctx\.store/.test(cn) && /C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'two' && !G\.daily\)/.test(cn), 'corners: the row sits in the existing gear sheet, second bar turned only in two-player mode');
    ok(/\.cn-side--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(cn), 'corners: the lifted turn marker keeps the half turn');
    ok(!/faceToFace:\s*'/.test(cr + dl + cn), 'the three games carry no copy of the string');
  }
  function testFaceToFaceI() {
    head('Face to face: Yote, Tic-tac-toe and Jungle Chess adopt it (#1802)');
    const yo = read('www/games/yote/index.html'), tt = read('www/games/tictactoe/index.html'), jc = read('www/games/junglechess/index.html');
    [['yote', yo], ['junglechess', jc]].forEach(([g, h]) => {
      ok(/if \(p === 2\) C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(h), g + ': the second card is turned only in two-player mode');
      ok(/if \(o\.mode === '2p'\) body\.appendChild\(el\('div', \{ class: 'ch-list' \}, \[C\.faceToFace\.row\(ctx\.store/.test(h), g + ': the switch sits in the existing gear sheet, only for two players');
    });
    ok(/if \(p === 2\) C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(tt), 'tictactoe: the second box is turned only in two-player mode');
    ok(/if \(o\.mode === '2p'\) body\.appendChild\(el\('div', \{ class: 'ch-list' \}, \[C\.faceToFace\.row\(ctx\.store/.test(tt), 'tictactoe: the switch sits in the existing gear sheet, only for two players');
    ok(!/faceToFace:\s*'/.test(yo + tt + jc), 'the three games carry no copy of the string');
  }
  function testFaceToFaceJ() {
    head('Face to face: Dots and Boxes and Chain Reaction adopt it (#1802)');
    const dt = read('www/games/dots/index.html'), cr = read('www/games/chain/index.html');
    ok(/if \(p === 2\) C\.faceToFace\.apply\(box, ctx\.store, S\.mode === '2p'\)/.test(dt), 'dots: only the second chip turns, only in two-player mode (not three or four seats)');
    ok(/if \(S\.mode === '2p'\) top\.appendChild\(C\.faceToFace\.gear\(ctx\.store, drawPlayers\)\)/.test(dt), 'dots: the gear ends the options row, for two players only');
    ok(/\.dt-player--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(dt), 'dots: the lifted turn marker keeps the half turn');
    ok(/if \(p === 2\) C\.faceToFace\.apply\(box, ctx\.store, G\.mode === 'people' && G\.players === 2\)/.test(cr), 'chain: only the second chip turns, only with two people');
    ok(/if \(o\.mode === 'people' && o\.players === 2\) body\.appendChild\(el\('div', \{ class: 'ch-list' \}, \[C\.faceToFace\.row\(ctx\.store/.test(cr), 'chain: the switch sits in the new-match dialog for two people only');
    ok(/\.cr-player--on\.ch-face\.ch-face \{ transform: rotate\(180deg\) translateY\(-2px\)/.test(cr), 'chain: the lifted turn marker keeps the half turn');
    ok(!/faceToFace:\s*'/.test(dt + cr), 'the two games carry no copy of the string');
  }
  // #1823: the pieces of the second player turn too, not only the box above the board
  function testFaceToFaceK() {
    head('Face to face: second player\'s pieces turn (#1823)');
    const ad = read('www/games/aadupuli/index.html'), ck = read('www/games/checkers/index.html'), sg = read('www/games/shogi/index.html');
    ok(/function piece\(g, x, y, r, col, v, flip\)\s*\{\s*if \(flip\) \{ g\.save\(\); g\.translate\(x, y\); g\.rotate\(Math\.PI\)/.test(ad) && /if \(flip\) g\.restore\(\)/.test(ad), 'aadupuli can draw a piece turned a half turn about its own centre');
    ok(/function faceTigers\(\) \{ return !!S && S\.mode === '2p' && C\.faceToFace\.get\(ctx\.store\); \}/.test(ad), 'aadupuli turns the tigers only in two-player play with the option on');
    ok(/piece\(g, x, y, r, col, v\.board\[i\], v\.faceTigers && v\.board\[i\] === 2\)/.test(ad), 'aadupuli turns tigers only, never goats');
    ok(/C\.faceToFace\.row\(ctx\.store, function \(\) \{ if \(S\) \{ drawPlayers\(\); draw\(\); \} \}\)/.test(ad), 'aadupuli redraws the canvas when the switch changes');
    ok(/if \(facePieces && !p1\) \{ g\.translate\(cx, cy\); g\.rotate\(Math\.PI\)/.test(ck), 'checkers turns the crown of player 2 about the piece centre');
    ok(/facePieces = S\.mode === '2p' && C\.faceToFace\.get\(ctx\.store\);[\s\S]{0,400}facePieces = false;/.test(ck), 'checkers sets the turn only around the live board, not the result card');
    ok(/C\.faceToFace\.gear\(ctx\.store, function \(\) \{ drawPlayers\(\); draw\(\); \}\)/.test(ck), 'checkers redraws the board when the gear switch changes');
    // shogi: gote's tile and glyph are already drawn a half turn, so there is nothing more to turn
    ok(/\(gote \? ' transform="rotate\(180 50 50\)"' : ''\)/.test(sg), 'shogi already draws every gote piece (tile and glyph) a half turn');
  }
  // #1825: Senet cones, Hillside glyphs and Football stars of the second player turn too; Ur's diamonds look the same either way up
  function testFaceToFaceL() {
    head('Face to face: second player\'s pieces turn in Senet, Hillside and Disc Kicker (#1825)');
    const sn = read('www/games/senet/index.html'), hs = read('www/games/hillside/index.html'), fb = read('www/games/football/index.html'), ur = read('www/games/ur/index.html');
    ok(/function faceCones\(\) \{ return !!G && G\.mode === 'two' && C\.faceToFace\.get\(ctx\.store\); \}/.test(sn), 'senet turns the cones only in two-player play with the option on');
    ok(/faceCones\(\) \? '<g transform="rotate\(180 20 20\)">' \+ CONE \+ '<\/g>' : CONE/.test(sn) && /side === 0 \? SPOOL :/.test(sn), 'senet turns the dark cone about its own centre and never the spool');
    ok(/C\.faceToFace\.row\(ctx\.store, function \(\) \{ if \(G\) \{ shown = shown\.map[\s\S]{0,160}render\(\);/.test(sn), 'senet rebuilds the pieces when the switch changes');
    ok(/if \(flip\) g\.rotate\(Math\.PI\);/.test(hs) && /glyph\(g, E\.typeOf\(code\), x, y, r \* 0\.78, col\.pe\[side\], flip && side === 1\)/.test(hs), 'hillside turns the glyph of side 2 only, about the piece centre');
    ok(/face: G\.mode === 'two' && C\.faceToFace\.get\(ctx\.store\), last: G\.S\.last/.test(hs), 'hillside turns pieces on the live board only, in two-player play');
    ok(!/face:[^}]*last: null/.test(hs), 'hillside leaves the result card and tutorial pieces upright');
    ok(/C\.faceToFace\.row\(ctx\.store, function \(\) \{ if \(G\) \{ renderSide\(\); draw\(\); \} \}\)/.test(hs), 'hillside redraws the board when the switch changes');
    ok(/function faceStars\(\) \{ return !!G && G\.mode === 'people' && C\.faceToFace\.get\(ctx\.store\); \}/.test(fb), 'football turns stars only in two-player play with the option on');
    ok(/star\(g, b\.x, b\.y, E\.RD \* 0\.5, turn && t === 1 \? up \+ Math\.PI : up\)/.test(fb) && /turn = !flat && faceStars\(\)/.test(fb), 'football turns the second team\'s stars only, not on the flat result card');
    ok(/G && G\.mode === 'people' \? \[C\.faceToFace\.row\(ctx\.store, function \(\) \{ renderPlayers\(\); draw\(\); \}\)\]/.test(fb), 'football puts the switch in its gear sheet for two players only');
    ok(/if \(t === 1\) C\.faceToFace\.apply\(row, ctx\.store, G\.mode === 'people'\)/.test(fb), 'football turns the second score box in two-player play');
    ok(!/faceToFace:\s*'/.test(sn + hs + fb), 'the three games carry no copy of the string');
    // ur: the piece is a diamond with a smaller diamond inside, equal after a half turn
    ok(/var DIAMOND = '<path class="f" d="M20 4l16 16-16 16L4 20z"[^']*<path class="i" d="M20 13l7 7-7 7-7-7z"/.test(ur), 'ur pieces are half-turn symmetric, so nothing there needs turning');
  }
  function testFaceToFaceM() {
    head('Face to face: second player\'s animals turn in Junglechess; Hnefatafl and Latrunculi pieces are symmetric (#1832)');
    const jc = read('www/games/junglechess/index.html'), hn = read('www/games/hnefatafl/index.html'), lt = read('www/games/latrunculi/index.html');
    ok(/if \(flip && who === 2\) \{ g\.save\(\); g\.translate\(x, y\); g\.rotate\(Math\.PI\); g\.translate\(-x, -y\); \} else flip = false;/.test(jc) && /if \(flip\) g\.restore\(\);/.test(jc), 'junglechess turns player 2\'s whole animal about its own centre and restores the canvas');
    ok(/face: S\.mode === '2p' && C\.faceToFace\.get\(ctx\.store\)/.test(jc), 'junglechess turns animals on the live board in two-player play only');
    ok(!/face:[^}]*cursor: -1, fx: null/.test(jc), 'junglechess leaves the result card upright');
    ok(/function \(\) \{ if \(S\) \{ drawPlayers\(\); draw\(\); \} \}/.test(jc), 'junglechess redraws the board when the switch changes');
    // hnefatafl: king = concentric rings; latrunculi: plain discs with a centred ring; equal after a half turn
    ok(/g\.arc\(x, y, r \* 0\.55, 0, Math\.PI \* 2\)[\s\S]{0,160}g\.arc\(x, y, r \* 0\.78, 0, Math\.PI \* 2\)/.test(hn) && !/rotate/.test(hn), 'hnefatafl pieces are concentric circles, so nothing there needs turning');
    ok(/if \(who === 2\) \{[^}]*g\.arc\(x, y, r \* 0\.5, 0, Math\.PI \* 2\)/.test(lt) && !/rotate/.test(lt), 'latrunculi stones are concentric circles, so nothing there needs turning');
  }
  // #1855: Apiary's insects and Sittuyin's pieces of the second player turn too
  function testFaceToFaceN() {
    head('Face to face: second player\'s pieces turn in Apiary and Sittuyin (#1855)');
    const ap = read('www/games/apiary/index.html'), st = read('www/games/sittuyin/index.html');
    ok(/function glyph\(g, type, x, y, s, ink, flip\) \{[\s\S]{0,160}if \(flip\) g\.rotate\(Math\.PI\);/.test(ap), 'apiary turns an insect a half turn about its own centre');
    ok(/function faceOn\(\) \{ return !!G && G\.mode === 'two' && C\.faceToFace\.get\(ctx\.store\); \}/.test(ap), 'apiary turns insects only in two-player play with the option on');
    ok(/glyph\(g, E\.typeOf\(code\), x, y, R \* 0\.56, side \? col\.inkK : col\.inkW, facePieces && !!side\)/.test(ap), 'apiary turns the second side\'s insects only');
    ok(/facePieces = faceOn\(\);\s*paintBoard\([\s\S]{0,260}facePieces = false;/.test(ap), 'apiary sets the turn only around the live board, not the result card');
    ok(/C\.faceToFace\.row\(ctx\.store, function \(\) \{ if \(G\) \{ renderSide\(\); draw\(\); \} \}\)/.test(ap), 'apiary redraws the board when the switch changes');
    ok(/\.st-face svg \{ transform: rotate\(180deg\); \}/.test(st), 'sittuyin turns the picture of a marked piece');
    ok(/function faceOn\(\) \{ return !!S && S\.mode === 'two' && C\.faceToFace\.get\(ctx\.store\); \}/.test(st), 'sittuyin turns pieces only in two-player play with the option on');
    ok(/n\.classList\.toggle\('st-face', faceOn\(\) && p >= 'a'\)/.test(st), 'sittuyin marks the black pieces only');
    ok(/S\.placer && faceOn\(\) \? ' st-face' : ''/.test(st), 'sittuyin turns black\'s placing tray too');
    ok(/if \(S && S\.mode === 'two'\) body\.appendChild\([^\n]*C\.faceToFace\.row\(ctx\.store, function \(\) \{ render\(\); \}\)/.test(st), 'sittuyin offers the switch in its settings for two players only');
    ok(!/faceToFace:\s*'/.test(ap + st), 'the two games carry no copy of the string');
  }
  return { testFaceToFaceN, testFaceToFaceM, testFaceToFaceL, testFaceToFaceK, testFaceToFaceJ, testFaceToFaceCore, testFaceToFaceCheckers, testFaceToFaceThree, testFaceToFaceBatchB, testFaceToFaceBoardGames, testFaceToFaceD, testFaceToFaceE, testFaceToFaceH, testFaceToFaceF, testFaceToFaceI, testFaceToFaceG };
};
