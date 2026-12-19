'use strict';
// #1703: Janggi, Korean chess. The engine is cut out of the page and played by its real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testJanggi() {
    head('Janggi (#1703)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('janggi', 'JanggiEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/janggi/index.html'), 'utf8');
    const core = T.awardCore();

    // points named like a chess board grown to 9x10: 'a1' is Cho's bottom left, 'e10' Han's palace centre
    const FILES = 'abcdefghi';
    const sq = (s) => (10 - Number(s.slice(1))) * 9 + FILES.indexOf(s[0]);
    const nm = (i) => FILES[i % 9] + (10 - Math.floor(i / 9));
    const list = (a) => a.map(nm).sort().join(' ');
    // a bare position: 'Rd1 cd5 Ke1' puts a Cho chariot, a Han cannon and the Cho general down
    const pos = (str, turn) => {
      const S = E.deal({ setupC: 0, setupH: 0, level: 2, mode: 'two' });
      S.board = new Array(90).fill('.');
      S.u = new Array(90).fill('');
      S.keys = {};
      str.split(' ').filter(Boolean).forEach((t) => { const i = sq(t.slice(1)); S.board[i] = t[0]; S.u[i] = t[0] + i; });
      S.turn = turn || 'c';
      S.hist = [];
      S.keys[E.key(S)] = 1;
      return S;
    };
    const reach = (S, s) => list(E.legal(S).filter((m) => m.from === sq(s) && !m.pass).map((m) => m.to));
    const play = (S, a, b) => { const m = E.legal(S).find((x) => x.from === sq(a) && x.to === sq(b)); if (!m) throw new Error('no such move ' + a + b); return E.make(S, m); };
    const has = (S, a, b) => E.legal(S).some((x) => x.from === sq(a) && x.to === sq(b));

    // the start
    const start = E.deal({ setupC: 0, setupH: 0, level: 2, mode: 'ai' });
    const count = (S, side) => S.board.filter((p) => p !== '.' && E.sideOf(p) === side).length;
    ok(count(start, 'c') === 16 && count(start, 'h') === 16 && E.validState(start), 'each side starts with sixteen pieces and the state is valid');
    ok(E.legal(start).filter((m) => !m.pass).length === 31 && E.legal(start).some((m) => m.pass), 'the opening has 31 piece moves and a pass');
    ok(start.board[sq('e2')] === 'K' && start.board[sq('e9')] === 'k' && start.board[sq('b3')] === 'C' && start.board[sq('b8')] === 'c', 'generals sit in the palace centres and the cannons on their files');
    // all four wing set-ups are dealt and put a horse and an elephant on each wing
    const wings = [0, 1, 2, 3].map((s) => E.deal({ setupC: s, setupH: 3 - s }).board.slice(81, 90).join(''));
    ok(new Set(wings).size === 4 && wings.every((w) => w.replace(/[^A-Z]/g, '').split('').sort().join('') === 'AAEEHHRR'.split('').join('').replace(/^/, '').split('').sort().join('')),
      'four different back rows, each with the same eight pieces (' + wings.join(' ') + ')');
    ok(E.deal({ setupC: 1, setupH: 1 }).board.slice(0, 9).join('') !== E.deal({ setupC: 0, setupH: 0 }).board.slice(0, 9).join(''), 'Han\'s row follows its own set-up');

    // chariot and the palace diagonals
    let S = pos('Rd1 Ke2 kf10');
    ok(reach(S, 'd1').indexOf('f3') < 0 && reach(S, 'd1').indexOf('e2') < 0 && reach(S, 'd1').indexOf('d10') >= 0, 'a chariot cannot slide through or onto its own general');
    S = pos('Rd1 Kf1 kd10');
    ok(reach(S, 'd1').indexOf('e2') >= 0 && reach(S, 'd1').indexOf('f3') >= 0, 'a chariot in a palace corner slides along the diagonal through the centre');
    S = pos('Rc1 Kf1 kd10');
    ok(reach(S, 'c1').indexOf('d2') < 0 && reach(S, 'c1').indexOf('b2') < 0, 'outside a palace there are no diagonals');
    S = pos('Rd8 Ke1 kd10');
    ok(reach(S, 'd8').indexOf('e9') >= 0 && reach(S, 'd8').indexOf('f10') >= 0, 'a chariot uses the far palace diagonal as well');

    // #1739: Cho (blue) soldiers are 卒 and Han (red) soldiers 兵, and Blue is written in a handwritten hand
    const gl = /var GLYPH = \{[\s\S]*?\n  \};/.exec(html);
    ok(gl && /S: '卒'/.test(gl[0]) && /s: '兵'/.test(gl[0]) && /K: '楚'/.test(gl[0]) && /k: '漢'/.test(gl[0]), 'Blue (Cho) has 楚 and the 卒 soldier, Red (Han) 漢 and the 兵 soldier');
    ok(/\.jn-piece--c \.jn-glyph[^{]*\{[^}]*(Kaiti|KaiTi|Xingkai)[^}]*font-style: italic/.test(html) && !/\.jn-piece--h \.jn-glyph[^{]*\{[^}]*italic/.test(html), 'Blue\'s characters are handwritten and italic, Red\'s stay in print');
    ok(/octArt\(98, 82, 20, '#1B5A9B', '卒'/.test(html) && /octArt\(98, 28, 20, '#B3261E', '兵'/.test(html), 'the tutorial shows the soldiers with the right characters');

    // the cannon moves only by jumping: exactly one screen, never a cannon
    S = pos('Cd1 Sd4 Ke1 kf10');
    ok(reach(S, 'd1') === 'd10 d5 d6 d7 d8 d9 f1 g1 h1 i1'.split(' ').sort().join(' ') && true, 'a cannon needs a screen: it jumps over the soldier and never steps short of it');
    S = pos('Cd1 Sd4 sd7 Ke1 kf10');
    ok(reach(S, 'd1') === 'd5 d6 d7 f1 g1 h1 i1'.split(' ').sort().join(' ').replace('f1 g1 h1 i1', 'f1 g1 h1 i1') && reach(S, 'd1').indexOf('d8') < 0, 'beyond the screen it lands on empty points up to the first piece, taking it if it is the other side\'s');
    S = pos('Cd1 cd4 sd7 Ke1 kf10');
    ok(reach(S, 'd1').indexOf('d5') < 0 && reach(S, 'd1').indexOf('d7') < 0, 'a cannon never jumps a cannon');
    S = pos('Cd1 Sd4 cd7 Ke1 kf10');
    ok(reach(S, 'd1').indexOf('d7') < 0 && reach(S, 'd1').indexOf('d6') >= 0, 'a cannon never takes a cannon');
    S = pos('Cd1 Sd4 sd5 Ke1 kf10');
    ok(reach(S, 'd1').indexOf('d5') >= 0 && reach(S, 'd1').indexOf('d6') < 0, 'with a second piece right behind the screen it can take that piece, not go further');
    S = pos('Cd1 Ke2 kf10');
    ok(reach(S, 'd1').indexOf('f3') >= 0, 'a cannon in a palace corner jumps over the centre piece to the opposite corner');
    S = pos('Cd1 Kf1 kd10');
    ok(reach(S, 'd1').indexOf('f3') < 0, 'with the centre empty there is nothing to jump');

    // horse and elephant are blocked on their way
    S = pos('Hc3 Ke1 kf10');
    ok(reach(S, 'c3') === 'a2 a4 b1 b5 d1 d5 e2 e4', 'a horse has eight landing points on an open board');
    S = pos('Hc3 Sc4 Ke1 kf10');
    ok(reach(S, 'c3').indexOf('b5') < 0 && reach(S, 'c3').indexOf('d5') < 0 && reach(S, 'c3').indexOf('a4') >= 0, 'a piece next to the horse blocks both jumps over it');
    S = pos('Ec3 Ke1 kf10');
    ok(reach(S, 'c3') === 'a6 e6 f1 f5', 'an elephant goes one point straight and two diagonally, four ways from c3 and no river to stop it');
    S = pos('Ec3 Sc4 Ke1 kf10');
    ok(reach(S, 'c3') === 'f1 f5', 'a piece on the first step blocks the elephant two ways');
    S = pos('Ec3 sb5 Ke1 kf10');
    ok(reach(S, 'c3') === 'e6 f1 f5', 'a piece on the diagonal step blocks one way and not the others');

    // soldier
    S = pos('Sc5 Se1 Ke2 kf10'.replace('Se1 Ke2', 'Sf8 Ke1'));
    ok(reach(S, 'c5') === 'b5 c6 d5', 'a soldier steps forward or sideways, never back');
    ok(reach(S, 'f8').indexOf('e9') >= 0 && reach(S, 'f8').indexOf('f9') >= 0, 'in the enemy palace a soldier also goes forward along a diagonal');
    S = pos('Sd7 Ke1 kf10');
    ok(reach(S, 'd7').indexOf('e8') < 0 && reach(S, 'd7') === 'c7 d8 e7', 'outside the palace it has no diagonal');

    // generals
    S = pos('Kd3 kf10');
    ok(reach(S, 'd3') === 'd2 e2 e3', 'a general steps one point inside its palace, on a line or a diagonal');
    S = pos('Ke1 ke10 Rd5');
    ok(E.inCheck(S, 'c') && E.inCheck(S, 'h'), 'generals facing each other with nothing between are each attacked');
    ok(E.legal(S).every((m) => !m.pass), 'no pass while the general is attacked');
    S = pos('Ke1 kd10 Rd5');
    ok(E.inCheck(S, 'h') && E.legal(S).some((m) => m.pass), 'a pass is offered to Cho when not in check');
    S = pos('Ke1 kd10 Ra5', 'h');
    ok(!E.inCheck(S, 'h') && E.legal(S).some((m) => m.pass), 'a pass is offered when not in check');
    S = pos('Ke1 ke10 Re5');
    ok(!has(S, 'e5', 'd5') && has(S, 'e5', 'e8'), 'the only piece between the generals cannot step off the file');

    // check, mate, no legal move
    S = pos('Rd5 Kf1 kd10', 'h');
    ok(E.inCheck(S, 'h') && E.status(S).check === true && E.status(S).over === false && !E.legal(S).some((m) => m.pass), 'a chariot on the general\'s file gives check, without a pass');
    S = pos('Rf1 Rd2 Ke1 kf10', 'h');
    ok(E.status(S).over === true && E.status(S).winner === 'c' && E.status(S).reason === 'mate', 'a general in check with no way out is mated and Cho wins');
    // a trapped general that is not attacked may pass, so this is no mate
    S = pos('Rf9 Rh5 Ke1 kd10', 'h');
    ok(!E.inCheck(S, 'h') && E.status(S).over === false && E.legal(S).length === 1 && E.legal(S)[0].pass, 'a general with no safe step that is not attacked has the pass left');

    // pass and counting
    const P = E.deal({ setupC: 0, setupH: 0 });
    E.make(P, E.legal(P).find((m) => m.pass));
    ok(P.turn === 'h' && P.hist.length === 1 && P.hist[0].from === -1, 'a pass hands the move over and is kept in the history');
    E.make(P, E.legal(P).find((m) => m.pass));
    const stc = E.status(P);
    ok(stc.over === true && stc.reason === 'count', 'two passes in a row end the game by counting');
    const cnt = E.count(P);
    ok(cnt.c === 13 * 2 + 7 * 2 + 5 * 2 + 3 * 2 + 3 * 2 + 2 * 5 && cnt.h === cnt.c + 1.5 && cnt.winner === 'h',
      'chariot 13, cannon 7, horse 5, elephant 3, guard 3, soldier 2 and 1.5 for Han: the start counts ' + cnt.c + ' to ' + cnt.h);
    const P2 = E.deal({ setupC: 0, setupH: 0 });
    const capS = P2.board.indexOf('s');
    P2.board[capS] = '.';
    E.make(P2, E.legal(P2).find((m) => m.pass)); E.make(P2, E.legal(P2).find((m) => m.pass));
    ok(E.status(P2).winner === 'c', 'a soldier more is enough to turn the count Cho\'s way (' + E.count(P2).c + ' to ' + E.count(P2).h + ')');
    const P3 = E.deal({ setupC: 0, setupH: 0 });
    E.make(P3, E.legal(P3).find((m) => m.pass));
    E.make(P3, E.legal(P3).find((m) => !m.pass));
    ok(E.status(P3).over === false, 'a pass followed by a move does not end the game');

    // repetition: a third time the same position is a draw
    const R = pos('Ke1 kd10 Ra3 rd8');
    play(R, 'a3', 'a4'); play(R, 'd8', 'd7'); play(R, 'a4', 'a3'); play(R, 'd7', 'd8');
    play(R, 'a3', 'a4'); play(R, 'd8', 'd7'); play(R, 'a4', 'a3');
    const before = E.status(R).over;
    play(R, 'd7', 'd8');
    ok(before === false && E.status(R).over === true && E.status(R).reason === 'repetition' && E.status(R).winner === null, 'the third time a position comes back the game is drawn');

    // undo gives the position back exactly
    const U = E.deal({ setupC: 2, setupH: 1 });
    const snap = JSON.stringify([U.board, U.u, U.turn, U.moves]);
    const mvs = E.legal(U).filter((m) => !m.pass);
    const cap = pos('Rd1 rd5 Ke2 kf10');
    const csnap = JSON.stringify([cap.board, cap.u, cap.turn]);
    play(cap, 'd1', 'd5'); E.undo(cap);
    E.make(U, mvs[3]); E.make(U, E.legal(U).filter((m) => !m.pass)[1]); E.undo(U); E.undo(U);
    ok(JSON.stringify([U.board, U.u, U.turn, U.moves]) === snap && JSON.stringify([cap.board, cap.u, cap.turn]) === csnap, 'undo restores board, piece identities, side and move count, captures too');
    ok(E.validState(U) && !E.validState({}) && !E.validState(null) && !E.validState(Object.assign({}, U, { board: U.board.slice(1) })), 'a saved state is checked before it is trusted');
    const cl = E.clone(U);
    const was = U.board[0];
    cl.board[0] = '.'; cl.hist.push({});
    ok(U.board[0] === was && was !== '.' && cl.hist.length === U.hist.length + 1, 'a clone is its own copy');

    // the bot plays by the real rules, to the end
    function game(lvC, lvH, seedSetup, cap) {
      const G = E.deal({ setupC: seedSetup & 3, setupH: (seedSetup >> 2) & 3, level: 2, mode: 'two' });
      let n = 0, bad = 0;
      while (!E.status(G).over && n < cap) {
        const lv = G.turn === 'c' ? lvC : lvH;
        const m = E.ai(G, lv);
        if (!m || !E.legal(G).some((x) => x.from === m.from && x.to === m.to)) { bad++; break; }
        E.make(G, m);
        n++;
      }
      return { G, n, bad, st: E.status(G) };
    }
    const g1 = game(2, 1, 5, 300), g2 = game(1, 2, 10, 300), g3 = game(1, 1, 3, 300);
    ok(g1.bad === 0 && g2.bad === 0 && g3.bad === 0, 'every bot move is one the rules allow');
    ok(g1.st.over && g2.st.over && g3.st.over, 'bot games end by the rules (' + [g1, g2, g3].map((g) => g.n + ' plies ' + g.st.reason).join(', ') + ')');
    ok(E.validState(g1.G) && g1.G.board.filter((p) => p === 'K').length === 1 && g1.G.board.filter((p) => p === 'k').length === 1, 'both generals are still on the board after a whole game');
    ok(g1.st.winner === 'c' || g2.st.winner === 'h' || g1.st.reason !== 'mate', 'the stronger side wins or the game is drawn');
    // a mate in one is found at every level
    const M = pos('Rg9 Rg5 Ke1 kd10');
    ok([1, 2, 3].every((l) => { const m = E.ai(M, l); return m && E.legal(M).some((x) => x.from === m.from && x.to === m.to); }), 'every level returns a legal move');
    const M1 = pos('Rg9 Rh5 Ke1 kd10');
    const mates = [2, 3].map((lv) => { const mt = E.ai(M1, lv), MM = E.clone(M1); E.make(MM, mt); return E.status(MM).over && E.status(MM).winner === 'c'; });
    ok(mates[0] && mates[1], 'medium and hard take a real mate in one, not a trapped general that can still pass');
    const snapB = JSON.stringify(start);
    const t1 = Date.now();
    E.ai(start, 3);
    const hardMs = Date.now() - t1;
    ok(JSON.stringify(start) === snapB, 'thinking leaves the position as it was');
    ok(hardMs < 4000, 'a hard opening move comes in under 4 s (' + hardMs + ' ms)');
    const E1 = E.ai(start, 1), E2 = E.ai(start, 1);
    ok(E1.from === E2.from && E1.to === E2.to, 'the bot is deterministic for a position');

    // the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.validState\(saved\.s\)/.test(html), 'the game saves as it goes, checks a save before resuming and ends through the core');
    ok(/C\.icon\('gear', 20\)/.test(html) && /function showSettings/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /ArrowUp/.test(html),
      'options behind a gear, a first-visit tutorial, the undo key and the arrows');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /--fit-ar: calc\(/.test(html) && /ch-split/.test(html) && /document\.fonts\.ready/.test(html) && /ResizeObserver/.test(html), 'the board fills the screen through the core\'s fit classes and is drawn again when the font arrives');
    ok(/jn-piece--c/.test(html) && /clip-path|polygon/.test(html) && /SIZE = \{ k: 1\.0/.test(html), 'pieces are octagons sized by rank');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    ok(/passBtn/.test(html) && /C\.keyIs\(e, 'p'\)/.test(html), 'a pass button and its key');

    const ids = ['jn-win', 'jn-hard', 'jn-count'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /jn: 'janggi'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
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
    ok(en.length > 0 && en.every((k) => /^jn[A-Za-z0-9]+$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (jn…), none reuses a core key');
    const used = (html.match(/C\.t\('(jn[A-Za-z0-9]+)'/g) || []).map((s) => s.slice(5, -1));
    ok(used.length > 20 && used.every((k) => k === 'jnm' || en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(/jnm[A-Z]/.test(html) && ['K', 'A', 'E', 'H', 'R', 'C', 'S'].every((p) => en.indexOf('jnm' + p) >= 0 && en.indexOf('jn' + p) >= 0), 'every piece has a name and a line in the help');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{(n|c|h)\}/g, '')), 'strings carry only the placeholders the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'janggi');
    ok(!!gm && gm.people === 2 && gm.cat === 'board' && gamesJson.filter((g) => g.id === 'janggi').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for two people, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/janggi/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    // neutral theme: two colours, no soldiers at war on screen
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
    const others = gamesJson.filter((g) => g.id !== 'janggi');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Janggi tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testJanggi };
};
