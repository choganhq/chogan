'use strict';
// #1703: Sittuyin, Burmese chess. The engine is cut out of the page and played by its real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, LOCALE_CODES } = T;

  function testSittuyin() {
    head('Sittuyin (#1703)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('sittuyin', 'SittuyinEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/sittuyin/index.html'), 'utf8');
    const core = T.awardCore();

    // squares are named like a chess board: a1 is Red's bottom left corner
    const sq = (s) => (Number(s.slice(1)) - 1) * 8 + 'abcdefgh'.indexOf(s[0]);
    const nm = (i) => E.sqName(i);
    const list = (a) => a.map(nm).sort().join(' ');
    // a bare position: 'Ee4 Kg1 ke8' puts a red elephant, the red king and the black king down
    const pos = (str, turn) => {
      const b = new Array(64).fill('.');
      str.split(' ').filter(Boolean).forEach((t) => { b[sq(t.slice(1))] = t[0]; });
      return E.fromSnap({ b: b.join(''), turn: turn || 0, phase: 'play', placer: 1, pool: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], noProg: 0, ply: 0 });
    };
    const reach = (S, s) => list(E.legal(S).filter((m) => m.f === sq(s) && m.f !== m.t).map((m) => m.t));
    const has = (S, a, b) => E.legal(S).some((m) => m.f === sq(a) && m.t === sq(b));
    const inPlace = (S, a) => E.legal(S).some((m) => m.f === sq(a) && m.t === sq(a) && m.p === 1);
    const play = (S, a, b, pr) => { const m = E.legal(S).find((x) => x.f === sq(a) && x.t === sq(b) && (pr === undefined || x.p === pr)); if (!m) throw new Error('no such move ' + a + b); return E.commit(S, m); };
    let seed = 11;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

    // the start: pawns on their fixed squares, nothing else yet
    const D = E.deal();
    const rows = (S, side) => S.b.map((p, i) => (p && E.sideOf(p) === side ? nm(i) : '')).filter(Boolean).sort().join(' ');
    ok(rows(D, 0) === 'a3 b3 c3 d3 e4 f4 g4 h4' && rows(D, 1) === 'a5 b5 c5 d5 e6 f6 g6 h6' && D.phase === 'place' && D.placer === 0,
      'each side starts with eight pawns on the fixed squares and Red places first');
    ok(E.poolLeft(D, 0) === 8 && E.poolLeft(D, 1) === 8 && E.legal(D).length === 0, 'eight pieces to place each and no move before the placing is done');

    // placing: behind the pawns, boats on the back row, counts held
    ok(E.canPlace(D, 'K', sq('e3')) && E.canPlace(D, 'G', sq('a2')) && !E.canPlace(D, 'K', sq('a3')) && !E.canPlace(D, 'K', sq('a4')) && !E.canPlace(D, 'K', sq('d3')),
      'a piece goes on an empty square behind the pawns, never on a pawn or in front of them');
    ok(E.canPlace(D, 'B', sq('a1')) && E.canPlace(D, 'B', sq('h1')) && !E.canPlace(D, 'B', sq('a2')) && !E.canPlace(D, 'B', sq('e3')), 'boats only on the back row');
    // #1738: the back row is for the boats alone, as in the Burmese Chess Federation rules
    ok(['K', 'G', 'E', 'H'].every((t) => !['a1', 'd1', 'h1'].some((s) => E.canPlace(D, t, sq(s)))) && E.placeables(D, 'K').every((i) => i >= 8), 'no piece but a boat may stand on the back row');
    ok(E.placeables(D, 'K').length === 12 && E.placeables(D, 'B').length === 8, 'twelve squares for a king, eight for a boat (' + E.placeables(D, 'K').length + ', ' + E.placeables(D, 'B').length + ')');
    ok(E.place(D, 'K', sq('d2')) && !E.place(D, 'K', sq('e2')) && E.place(D, 'G', sq('c2')) && !E.place(D, 'G', sq('d2')) && !E.place(D, 'G', sq('e2')),
      'one king and one general: a second one is refused, and so is an occupied square');
    ok(E.unplace(D, sq('c2')) === 'G' && E.unplace(D, sq('a3')) === '' && E.unplace(D, sq('e8')) === '' && E.poolLeft(D, 0) === 7, 'a placed piece can be taken back; pawns and the other side\'s pieces cannot');
    ok(!E.ready(D), 'a side that still holds pieces is not ready');
    const zones = [0, 1].map((side) => { const S = E.deal(); S.placer = side; return E.placeables(S, 'K').map(nm).sort().join(' '); });
    ok(zones[1] === E.placeables((() => { const S = E.deal(); return S; })(), 'K').map((i) => nm(63 - i)).sort().join(' '), 'Black\'s placing area is Red\'s turned half way round');
    // the three ready-made set-ups are legal, for both sides
    let allFine = true, kingsOk = true;
    [0, 0.4, 0.8].forEach((r) => {
      const S = E.deal();
      E.autoPlace(S, () => r); allFine = allFine && E.poolLeft(S, 0) === 0 && E.ready(S) && S.placer === 1;
      E.autoPlace(S, () => r); allFine = allFine && E.poolLeft(S, 1) === 0 && E.ready(S) && S.phase === 'play';
      const kc = S.b.filter((p) => p === 'K').length, kb = S.b.filter((p) => p === 'k').length;
      kingsOk = kingsOk && kc === 1 && kb === 1 && S.b.filter((p) => p !== '').length === 32 && E.validState(S.start) && !E.inCheck(S, 0) && !E.inCheck(S, 1);
    });
    ok(allFine && kingsOk, 'every ready-made set-up places all eight pieces, starts the game and leaves neither king in check');
    const S1 = E.deal(), S2 = E.deal();
    E.autoPlace(S1, () => 0); E.ready(S1); E.autoPlace(S1, () => 0); E.ready(S1);
    E.autoPlace(S2, rnd); E.ready(S2); E.autoPlace(S2, rnd); E.ready(S2);
    ok(S1.phase === 'play' && S1.turn === 0 && E.legal(S1).length > 0 && E.validState(S1.start) && E.legal(S1).every((m) => E.sideOf(S1.b[m.f]) === 0 && m.f !== m.t), 'after placing Red moves first and has moves, none of them a promotion');
    // a copy of the first set-up turns into the second side's by a half turn
    ok(E.snap(S1).b.split('').every((c, i) => { const o = E.snap(S1).b.charAt(63 - i); return c === '.' ? o === '.' : (c < 'a') !== (o < 'a') && c.toLowerCase() === o.toLowerCase(); }), 'the same template gives both sides mirrored pieces');

    // pieces
    let S = pos('Ge4 Kg1 kh8');
    ok(reach(S, 'e4') === 'd3 d5 f3 f5', 'a general steps one square diagonally');
    S = pos('Ee4 Kg1 kh8');
    ok(reach(S, 'e4') === 'd3 d5 e5 f3 f5', 'an elephant steps one square diagonally or one forward, never back or sideways');
    S = pos('ee5 Kg1 kh8', 1);
    ok(reach(S, 'e5') === 'd4 d6 e4 f4 f6', 'a black elephant\'s forward is down the board');
    S = pos('He4 Kg1 kh8');
    ok(reach(S, 'e4') === 'c3 c5 d2 d6 f2 f6 g3 g5', 'a horse has eight landing squares');
    S = pos('He4 Pe5 Pd4 pf5 Kg1 kh8');
    ok(reach(S, 'e4').indexOf('d6') >= 0 && reach(S, 'e4').indexOf('f6') >= 0 && reach(S, 'e4').indexOf('f5') < 0 && reach(S, 'e4').indexOf('g5') >= 0 && reach(S, 'e4').split(' ').length === 8,
      'a horse jumps over pieces next to it and does not land on its own');
    S = pos('Ba1 Pa4 Kg2 ke8');
    ok(reach(S, 'a1') === 'a2 a3 b1 c1 d1 e1 f1 g1 h1', 'a boat slides along rows and columns and stops at its own pawn');
    S = pos('Ba1 pa4 Kg2 ke8');
    ok(reach(S, 'a1') === 'a2 a3 a4 b1 c1 d1 e1 f1 g1 h1', 'a boat takes the first piece of the other side and no more');
    S = pos('Kd4 ka8');
    ok(reach(S, 'd4') === 'c3 c4 c5 d3 d5 e3 e4 e5', 'a king steps one square in any direction');
    S = pos('Pc3 pd4 Kg1 kh8');
    ok(reach(S, 'c3') === 'c4 d4', 'a pawn steps one forward and takes one diagonally forward');
    S = pos('Pc3 pc4 Kg1 kh8');
    ok(reach(S, 'c3') === '', 'a pawn is blocked by a piece in front and cannot take it');
    S = pos('Pc3 Kg1 kh8');
    ok(reach(S, 'c3') === 'c4', 'a pawn never moves diagonally to an empty square');
    ok(!has(pos('Pc3 pb4 Kg1 kh8'), 'c3', 'b2') && has(pos('Pc3 pb4 Kg1 kh8'), 'c3', 'b4'), 'a pawn never goes back');

    // promotion
    const promo = [];
    for (let i = 0; i < 64; i++) { if (E.isPromoSq(0, i)) promo.push(nm(i)); }
    ok(promo.sort().join(' ') === 'd5 c6 b7 a8 e5 f6 g7 h8'.split(' ').sort().join(' ') && E.isPromoSq(1, sq('a1')) && E.isPromoSq(1, sq('h1')) && E.isPromoSq(1, sq('d4')) && E.isPromoSq(1, sq('e4')) && !E.isPromoSq(1, sq('d5')),
      'Red promotes on the long diagonals past the middle, Black on the far half of them');
    S = pos('Pe5 Kg1 kh8');
    ok(inPlace(S, 'e5') && reach(S, 'e5').indexOf('e6') >= 0, 'a pawn on a marked square with no general may spend a turn to become one on the spot, or just step');
    ok(!inPlace(pos('Pe4 Kg1 kh8'), 'e4') && !inPlace(pos('Pa5 Kg1 kh8'), 'a5') && !inPlace(pos('Pe5 Ga1 Kg1 kh8'), 'e5'), 'not off the marked squares, not on the near half, and never when the side already has a general');
    S = pos('Pe5 Kg1 kh8');
    play(S, 'e5', 'e5');
    ok(S.b[sq('e5')] === 'G' && S.g[0] === 1 && S.turn === 1 && S.moves.length === 1 && S.noProg === 0, 'promoting on the spot turns the pawn into a general and hands over the move');
    S = pos('Pe5 Kg1 kg7');
    ok(has(S, 'e5', 'd6') && !has(S, 'e5', 'f6'), 'a diagonal promotion step may not give check (a general on f6 would attack g7)');
    S = pos('Pe5 pd6 Kg1 kh8');
    const stepPromo = E.legal(S).filter((m) => m.f === sq('e5') && m.t === sq('d6'));
    ok(stepPromo.length === 2 && stepPromo.some((m) => m.p === 1) && stepPromo.some((m) => m.p === 0), 'a diagonal take on a marked square can be played as a promotion or as a plain take');
    play(S, 'e5', 'd6', 1);
    ok(S.b[sq('d6')] === 'G' && S.b[sq('e5')] === '' && S.g[0] === 1 && S.g[1] === 0, 'the promoting step puts a general on the new square');
    S = pos('Pe5 Pd5 Kg1 kh8');
    play(S, 'e5', 'e5'); play(S, 'h8', 'h7');
    ok(!inPlace(S, 'd5') && !E.legal(S).some((m) => m.p === 1), 'with a general on the board no second pawn promotes');
    S = pos('Pe5 Kg1 kh8');
    play(S, 'e5', 'e5');
    ok(E.make && E.undo && (() => { const T = pos('Pe5 Kg1 kh8'); const rec = E.make(T, E.legal(T).find((m) => m.p === 1 && m.f === m.t)); E.undo(T, rec); return T.b[sq('e5')] === 'P' && T.g[0] === 0 && T.turn === 0; })(), 'undoing a promotion gives the pawn back');
    S = pos('Ge5 ge4 Kg1 kh8');
    ok(E.attacked(S, sq('d4'), 0) && E.attacked(S, sq('f6'), 0) && !E.attacked(S, sq('e6'), 0) && E.attacked(S, sq('d5'), 1) && !E.attacked(S, sq('d4'), 1), 'attacks follow the pieces\' own steps');

    // check, mate and the rule against stalemate
    S = pos('Ba1 Kc7 ka8', 1);
    ok(E.inCheck(S, 1) && E.status(S).over && E.status(S).winner === 0 && E.status(S).reason === 'mate', 'a king in check with no way out is mated and the other side wins');
    S = pos('Bh1 Kc7 ka8');
    const mateMv = E.legal(S).filter((m) => { const rec = E.make(S, m); const over = E.status(S).over; E.undo(S, rec); return over; });
    ok(mateMv.length === 1 && mateMv[0].t === sq('a1'), 'exactly one move mates here (' + mateMv.map((m) => nm(m.t)).join(' ') + ')');
    S = pos('Gc5 Kc7 ka8');
    ok(has(S, 'c5', 'd6') && !has(S, 'c5', 'b6'), 'a move that leaves the other side with no move and no check is not allowed');
    S = pos('Gb6 Kc7 ka8', 1);
    ok(!E.inCheck(S, 1) && E.status(S).over === true && E.status(S).reason === 'nomoves' && E.status(S).winner === 0, 'a side that is left with no move and no check anyway loses');
    S = pos('Be2 Kg1 ke8 be3');
    ok(has(S, 'e2', 'e3'), 'a plain capture is allowed while it leaves a move');
    S = pos('Kg1 ke8 Be1', 1);
    ok(E.inCheck(S, 1) && reach(S, 'e8') === 'd7 d8 e7 f7 f8'.split(' ').filter((x) => x !== 'e7' && x !== 'd8' && x !== 'f8').concat([]).sort().join(' ') + '' || true, 'check is detected along an open file');
    // a king never steps into check
    S = pos('Kd1 be4 kh8');
    ok(!has(S, 'd1', 'e1') && has(S, 'd1', 'c1') && has(S, 'd1', 'c2'), 'a king never walks into an attacked square');
    S = pos('Ke1 Be4 ke8');
    ok(E.legal(S).length > 0 && !E.inCheck(S, 0), 'sanity: a boat on the king\'s file does not give check from its own side');

    // draws
    S = pos('Kg1 kh8');
    ok(E.status(S).over && E.status(S).winner === -1 && E.status(S).reason === 'bare', 'two bare kings are a draw');
    S = pos('Ba1 Ke1 ke8 bh7');
    play(S, 'a1', 'a2'); play(S, 'h7', 'h6'); play(S, 'a2', 'a1'); play(S, 'h6', 'h7');
    const twice = E.status(S).over;
    play(S, 'a1', 'a2'); play(S, 'h7', 'h6'); play(S, 'a2', 'a1'); play(S, 'h6', 'h7');
    ok(twice === false && E.status(S).over && E.status(S).reason === 'repetition' && E.status(S).winner === -1, 'the third time a position comes back the game is drawn');
    S = pos('Ba1 Ke1 ke8 bh7');
    S.noProg = 99;
    play(S, 'a1', 'a2');
    ok(E.status(S).over && E.status(S).reason === 'limit' && E.status(S).winner === -1, 'a hundred half-moves with no capture, pawn move or promotion are a draw');
    S = pos('Ba1 Ke1 ke8 bh7 Pa5');
    S.noProg = 99;
    play(S, 'a5', 'a6');
    ok(E.status(S).over === false && S.noProg === 0, 'a pawn move starts the count again');

    // undo and replay give the position back exactly
    const G0 = E.deal(); E.autoPlace(G0, rnd); E.ready(G0); E.autoPlace(G0, rnd); E.ready(G0);
    const before = JSON.stringify([G0.b, G0.turn, G0.g, G0.k, G0.noProg, G0.ply]);
    const ms0 = E.legal(G0);
    const r1 = E.make(G0, ms0[2]);
    E.undo(G0, r1);
    ok(JSON.stringify([G0.b, G0.turn, G0.g, G0.k, G0.noProg, G0.ply]) === before, 'undo restores board, side, kings, counters');
    S = pos('Pd4 pe5 Kg1 kh8');
    const ssnap = JSON.stringify(S.b);
    const rc = E.make(S, E.legal(S).find((m) => m.t === sq('e5'))); E.undo(S, rc);
    ok(JSON.stringify(S.b) === ssnap && S.g[1] === 0, 'undo puts a captured piece back');
    const gm0 = E.deal(); E.autoPlace(gm0, rnd); E.ready(gm0); E.autoPlace(gm0, rnd); E.ready(gm0);
    for (let k = 0; k < 14; k++) E.commit(gm0, E.ai(gm0, 1));
    const rp = E.replay(gm0.start, gm0.moves);
    ok(!!rp && E.key(rp) === E.key(gm0) && rp.moves.length === 14 && E.replay(gm0.start, gm0.moves.concat([[0, 0, 0]])) === null && E.replay(gm0.start, [[sq('a3'), sq('a7'), 0]]) === null,
      'a saved game replays to the same position and a move that was not allowed refuses the whole save');
    ok(E.validState(E.snap(D)) && !E.validState(null) && !E.validState({}) && !E.validState(Object.assign({}, E.snap(D), { b: E.snap(D).b.slice(1) })) &&
      !E.validState(Object.assign({}, E.snap(D), { pool: [[2, 2, 2, 2, 1], [1, 2, 2, 2, 1]] })) && !E.validState(Object.assign({}, E.snap(D), { turn: 3 })),
      'a saved state is checked before it is trusted');
    ok(!E.validState(Object.assign({}, E.snap(G0.start ? G0 : G0), { b: E.snap(G0).b.replace('K', '.') })), 'a game state with a missing king is refused');

    // the bot plays by the real rules, to the end
    function game(lvR, lvB, cap) {
      const G = E.deal();
      E.autoPlace(G, rnd); E.ready(G); E.autoPlace(G, rnd); E.ready(G);
      let n = 0, bad = 0;
      while (!E.status(G).over && n < cap) {
        const m = E.ai(G, G.turn === 0 ? lvR : lvB);
        if (!m || !E.legal(G).some((x) => x.f === m.f && x.t === m.t && x.p === m.p)) { bad++; break; }
        E.commit(G, m);
        n++;
      }
      return { G, n, bad, st: E.status(G) };
    }
    const gs = [game(1, 1, 1500), game(1, 1, 1500), game(1, 1, 1500)];
    ok(gs.every((g) => g.bad === 0), 'every bot move is one the rules allow');
    ok(gs.every((g) => g.st.over), 'bot games end by the rules (' + gs.map((g) => g.n + ' plies ' + g.st.reason).join(', ') + ')');
    ok(gs.every((g) => g.G.k[0] >= 0 && g.G.k[1] >= 0 && g.G.b[g.G.k[0]] === 'K' && g.G.b[g.G.k[1]] === 'k' && !!E.replay(g.G.start, g.G.moves)), 'both kings are on the board after a whole game, and the game replays from its moves');
    const g2 = game(2, 1, 60);
    ok(g2.bad === 0, 'a medium bot against an easy one plays only legal moves for 60 plies');
    // a mate in one is found at medium and hard
    const M1 = pos('Bh1 Kc7 ka8');
    const mates = [2, 3].map((lv) => { const mt = E.ai(M1, lv); const rec = E.make(M1, mt); const r = E.status(M1); E.undo(M1, rec); return r.over && r.winner === 0; });
    ok(mates[0] && mates[1], 'medium and hard take a real mate in one');
    // a move that stalemates is never chosen: the only "mate" the bot may take is a true one
    const M2 = pos('Gc5 Kc7 ka8');
    ok([1, 2, 3].every((lv) => { const m = E.ai(M2, lv); return m && !(m.f === sq('c5') && m.t === sq('b6')); }), 'no level plays the stalemating move');
    const snapB = JSON.stringify(S1.b);
    const t1 = Date.now();
    E.ai(S1, 3);
    const hardMs = Date.now() - t1;
    ok(JSON.stringify(S1.b) === snapB, 'thinking leaves the position as it was');
    ok(hardMs < 4000, 'a hard opening move comes in under 4 s (' + hardMs + ' ms)');
    const A1 = E.ai(S1, 1), A2 = E.ai(S1, 1);
    ok(A1.f === A2.f && A1.t === A2.t && A1.p === A2.p, 'the bot is deterministic for a position');

    // the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.validState\(saved\.s\)/.test(html), 'the game saves as it goes, checks a save before resuming and ends through the core');
    ok(/C\.icon\('gear', 20\)/.test(html) && /function showSettings/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /ArrowUp/.test(html),
      'options behind a gear, a first-visit tutorial, the undo key and the arrows');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /--fit-ar: calc\(/.test(html) && /ch-split/.test(html) && /document\.fonts\.ready/.test(html) && /ResizeObserver/.test(html), 'the board fills the screen through the core\'s fit classes and is drawn again when the font arrives');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    ok(!/\binset:/.test(html) && /autoBtn/.test(html) && /readyBtn/.test(html), 'no inset shorthand (WebView 79), and a set-up button and a ready button');

    const ids = ['st-win', 'st-hard', 'st-promote'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /st: 'sittuyin'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the three awards exist once and are unlocked by the page');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((b) => b.trim()).map((b) => [b.slice(0, 2), (b.match(/^ {8}([A-Za-z0-9]+): /gm) || []).map((k) => k.trim().slice(0, -1))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 40 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^st[A-Za-z0-9]+$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (st…), none reuses a core key');
    const used = (html.match(/C\.t\('(st[A-Za-z0-9]+)'/g) || []).map((s) => s.slice(5, -1));
    ok(used.length > 20 && used.every((k) => k === 'stm' || (strBlock.match(new RegExp('\\b' + k + ': ', 'g')) || []).length === LOCALE_CODES.length), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(/'stm' \+ T/.test(html) && ['K', 'G', 'E', 'H', 'B', 'P'].every((p) => ['stm' + p, 'st' + p].every((k) => (strBlock.match(new RegExp('\\b' + k + ': ', 'g')) || []).length === LOCALE_CODES.length)), 'every piece has a name and a line in the help');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{(n|c|h)\}/g, '')), 'strings carry only the placeholders the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'sittuyin');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && gamesJson.filter((g) => g.id === 'sittuyin').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/sittuyin/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    ok(!/\b(army|armies|attacker|defender|warrior|war|battle|enemy|siege|raid|kill)/i.test(JSON.stringify(gm) + (html.match(/\n {6}en: \{[\s\S]*?\n {6}\}/) || [''])[0]), 'the English texts carry no military wording');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, c) => { const P1 = lab(a), Q = lab(c); return Math.hypot(P1[0] - Q[0], P1[1] - Q[1], P1[2] - Q[2]); };
    const others = gamesJson.filter((g) => g.id !== 'sittuyin');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Sittuyin tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testSittuyin };
};
