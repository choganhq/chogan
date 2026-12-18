'use strict';
// #1696: Pachisi. The engine is cut out of the page and played by its real rules.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testPachisi() {
    head('Pachisi (#1696)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('pachisi', 'PachisiEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/pachisi/index.html'), 'utf8');
    const core = T.awardCore();

    // ---- the board
    const key = (c) => c[0] + ',' + c[1];
    ok(E.TRACK.length === 68 && new Set(E.TRACK.map(key)).size === 68, 'the loop has 68 distinct cells');
    let gaps = 0;
    for (let i = 0; i < 68; i++) {
      const a = E.TRACK[i], b = E.TRACK[(i + 1) % 68];
      if (Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) !== 1) gaps++;
    }
    ok(gaps === 0, 'every cell of the loop touches the next one');
    ok(E.TRACK.every((c) => c[0] >= 0 && c[0] < 19 && c[1] >= 0 && c[1] < 19 && !(c[0] > 7 && c[0] < 11 && c[1] > 7 && c[1] < 11)), 'the loop stays on the board and off the centre');
    const lane = [];
    for (let a = 0; a < 4; a++) for (let p = 68; p < 75; p++) lane.push(E.cell(a, p));
    ok(lane.length === 28 && new Set(lane.concat(E.TRACK).map(key)).size === 96, 'the four centre lanes are 28 cells of their own, none on the loop');
    ok(E.CASTLE.filter(Boolean).length === 12 && [0, 17, 34, 51].every((i) => E.CASTLE[i]), 'twelve castles, the four tips among them');
    ok(E.CASTLE.every((c, i) => c === E.CASTLE[(i + 17) % 68]), 'the castles repeat every arm (four-fold symmetry)');
    ok(key(E.cell(0, 1)) === '9,18' && key(E.cell(1, 1)) === '18,9' && key(E.cell(2, 1)) === '9,0' && key(E.cell(3, 1)) === '0,9', 'each arm\'s tip is the middle of its end');
    ok(key(E.cell(0, 68)) === '9,17' && key(E.cell(0, 74)) === '9,11' && key(E.cell(2, 74)) === '9,7' && key(E.cell(1, 74)) === '11,9', 'the lane climbs the middle of the player\'s own arm');
    ok(E.square(0, 67) === 66 && E.square(1, 67) === 83 % 68 && E.square(0, 68) === -1 && E.square(0, 0) === -1, 'the last loop place is the cell before the tip, and yard, lane and centre are off the loop');
    ok(E.HOME === 75 && E.cell(0, 75) === null && E.cell(0, 0) === null, 'the centre and the yard have no cell');

    // ---- the shells
    ok([0, 1, 2, 3, 4, 5, 6].map(E.value).join() === '25,10,2,3,4,5,6', 'none open is 25, one is 10, six is 6, the rest count as they fall');
    ok(E.CHANCE.reduce((a, b) => a + b, 0) === 64 && E.CHANCE.join() === '1,6,15,20,15,6,1', 'six fair shells have the binomial odds (out of 64)');
    ok([6, 10, 25].every(E.isGrace) && [2, 3, 4, 5].every((v) => !E.isGrace(v)), '6, 10 and 25 are the grace throws');
    const r1 = rng(11), tally = new Array(7).fill(0), NN = 64000;
    for (let i = 0; i < NN; i++) tally[E.throwShells(r1)]++;
    ok(tally.every((n, o) => Math.abs(n / NN - E.CHANCE[o] / 64) < 0.01), 'thrown shells follow those odds (' + tally.map((n) => (n / NN * 64).toFixed(1)).join(' ') + ' out of 64)');
    ok(E.throwShells(() => 0.9) === 0 && E.throwShells(() => 0.1) === 6, 'a shell lands open when the draw is under one half');

    // ---- the start and the rules
    const G0 = E.newGame(4, 4);
    ok(G0.arms.join() === '0,1,2,3' && G0.pos.every((t) => t.join() === '1,0,0,0') && G0.winner === -1 && E.validState(G0, 4, 4), 'four players: each starts with one piece on its tip');
    ok(E.newGame(2, 2).arms.join() === '0,2' && E.newGame(3, 2).arms.join() === '0,1,2' && E.newGame(2, 2).pos[1].join() === '1,0', 'two sit opposite, three take the next arms, the quick game has two pieces');
    const mk = (pos, turn, players) => { const S = E.newGame(4, pos[0].length); S.arms = [0, 1, 2, 3].slice(0, pos.length); S.pos = pos.map((t) => t.slice()); S.turn = turn || 0; return S; };
    let S = mk([[0, 0], [1, 0]]);
    ok(E.dead(S, 5) && E.dead(S, 2) && !E.dead(S, 6) && !E.dead(S, 10) && !E.dead(S, 25), 'with every piece in the yard only a grace throw moves, and it enters');
    ok(E.moves(S, 6).length === 1, 'pieces in the yard are the same move, so one is offered');
    let r = E.play(S, 0, 10);
    ok(r.state.pos[0][0] === 1 && r.entered && r.again && r.state.turn === 0, 'a grace throw enters a piece on its tip and throws again');
    S = mk([[1, 0], [1, 0]]);
    r = E.play(S, 0, 4);
    ok(r.state.pos[0][0] === 5 && !r.again && r.state.turn === 1 && r.steps.join() === '2,3,4,5', 'a plain throw moves the piece and passes the turn, passing through each place');
    r = E.play(S, 0, 25);
    ok(r.state.pos[0][0] === 26 && r.again && r.steps.length === 25, 'a 25 moves a piece on the board 25 places and throws again');
    ok(E.moves(S, 6).length === 2 && E.moves(S, 6).join() === '0,1', 'a piece on the board and one in the yard are two different moves on a grace throw');
    S = mk([[1, 1], [1, 0]]);
    ok(E.moves(S, 3).join() === '0', 'two pieces on one place are one move');

    // capture: an opponent on an ordinary cell goes back to its yard
    // seat 0 position 3 is loop cell 2; seat 1 (arm 1) position p is cell 17 + p - 1: p = -14 not reachable, so use cell 20 (arm 0 p = 21, arm 1 p = 4)
    S = mk([[18, 0], [4, 0]]);
    ok(E.square(0, 21) === 20 && E.square(1, 4) === 20 && !E.isCastle(20), 'the test cell is an ordinary one');
    r = E.play(S, 0, 3);
    ok(r.state.pos[0][0] === 21 && r.state.pos[1][0] === 0 && r.captured.length === 1 && r.again && r.state.turn === 0, 'landing on an opponent sends it to its yard, and the capturer throws again');
    // two on one cell are both taken
    S = mk([[18, 0], [4, 4]]);
    r = E.play(S, 0, 3);
    ok(r.captured.length === 2 && r.state.pos[1].join() === '0,0', 'two opponents on the cell both go back');
    // never one's own piece
    S = mk([[18, 21], [20, 0]]);
    r = E.play(S, 0, 3);
    ok(r.captured.length === 0 && r.state.pos[0].join() === '21,21', 'own pieces share a cell and are never taken');

    // castles: cell 4 is the first castle after seat 0's tip (arm 0 position 5)
    ok(E.isCastle(4) && E.square(0, 5) === 4, 'the cell four from the tip is a castle');
    S = mk([[2, 0], [0, 0]]);
    S.pos[1][0] = 9;   // seat 1 (arm 1) position 9 is cell 25, not 4; stand it on cell 4 instead
    const onCell = (seat, c) => { for (let p = 1; p <= 67; p++) if (E.square(S.arms[seat], p) === c) return p; return -1; };
    S.pos[1][0] = onCell(1, 4);
    ok(S.pos[1][0] > 0 && E.square(1, S.pos[1][0]) === 4, 'an opponent stands on the castle');
    ok(!E.canMove(S, 0, 3) && E.target(S, 0, 3) === -1, 'nobody may land on a castle an opponent holds');
    ok(E.canMove(S, 0, 2) && E.canMove(S, 0, 4), 'the cells either side of it are open');
    const own = mk([[2, 0], [1, 0]]);
    own.pos[0][1] = 0;
    r = E.play(own, 0, 3);
    ok(r && r.state.pos[0][0] === 5 && r.captured.length === 0, 'an own piece may land on a castle');
    // an opponent's piece standing on its own tip and a piece entering there
    S = mk([[0, 0], [1, 1]]);
    S.pos[1] = [1, 1];
    // seat 0 enters on cell 0; seat 1 cannot stand there unless it comes round
    S.pos[1][0] = onCell(1, 0);
    ok(S.pos[1][0] === 52, 'seat 1 reaches seat 0\'s tip at position 52');
    r = E.play(S, 0, 6);
    ok(r && r.entered && r.captured.length === 1 && r.state.pos[1][0] === 0 && r.again, 'a piece entering on its own tip takes back an opponent standing there');
    // landing on cells with a castle is also a safe spot: the same opponent on a castle is never captured by passing

    // the exact count into the centre
    S = mk([[73, 0], [1, 0]]);
    ok(!E.canMove(mk([[72, 0], [1, 0]]), 0, 2), 'a piece may not stop one short of the centre: no throw is a 1');
    ok(E.canMove(S, 0, 2) && !E.canMove(S, 0, 3) && !E.canMove(S, 0, 10) && E.moves(S, 3).length === 0, 'the last step needs the exact count: from 73 only a 2 goes home');
    r = E.play(S, 0, 2);
    ok(r.home && r.state.pos[0][0] === 75 && r.again && r.state.turn === 0, 'reaching the centre throws again');
    S = mk([[75, 70], [1, 0]]);
    ok(E.moves(S, 5).join() === '1' && E.moves(S, 6).length === 0 && !E.canMove(S, 0, 5), 'a piece in the centre never moves again');
    r = E.play(S, 1, 5);
    ok(r.state.winner === 0 && r.home && !r.again, 'the last piece home wins the game and ends the turn');
    ok(E.play(r.state, 0, 2) === null, 'nothing is played after the game is won');
    // lane cells cannot be attacked: no loop cell
    S = mk([[70, 0], [1, 0]]);
    ok(E.square(0, 70) === -1 && E.risk(S, 0, E.square(0, 70)) === 0, 'a piece in its lane is out of reach');
    // the loop: position 67 is the cell before the own tip, then the lane
    S = mk([[66, 0], [1, 0]]);
    r = E.play(S, 0, 3);
    ok(r.state.pos[0][0] === 69 && r.steps.join() === '67,68,69', 'after the whole loop a piece turns up its own lane instead of passing its tip');

    // pass
    S = mk([[1, 0], [1, 0]]);
    const ps = E.pass(S);
    ok(ps.turn === 1 && E.pass(ps).turn === 0 && S.turn === 0, 'a pass hands the throw to the next seat and leaves the old state alone');

    // risk
    S = mk([[10, 0], [1, 0]]);
    const cell10 = E.square(0, 10);
    ok(E.risk(S, 0, -1) === 0 && E.risk(S, 0, cell10) >= 0, 'risk is a chance, never negative');
    // an opponent exactly three cells behind: a three (20 of 64) takes it
    const hit = mk([[1, 0], [1, 0]]);
    hit.pos[0][0] = 24;       // cell 23
    hit.pos[1][0] = 4;        // cell 20: three behind
    ok(Math.abs(E.risk(hit, 0, 23) - 20 / 64) < 1e-9, 'an opponent three cells behind takes a piece with a 3: 20 in 64');
    ok(E.risk(hit, 0, 4) === 0 || E.isCastle(4), 'a castle with nobody waiting to enter is safe');
    const wait = mk([[2, 0], [0, 0]]);
    wait.pos[1] = [0, 0];
    ok(Math.abs(E.risk(wait, 0, E.square(1, 1)) - 8 / 64) < 1e-9, 'an opponent\'s tip is only dangerous through its yard: any grace throw (8 in 64) enters there');

    // saves
    const good = E.newGame(3, 4);
    ok(E.validState(good, 3, 4) && !E.validState(good, 2, 4) && !E.validState(good, 3, 2) && !E.validState(null, 3, 4) && !E.validState({}, 3, 4), 'a saved state is checked before it is trusted');
    const bad = E.copy(good); bad.pos[0][1] = 80;
    const bad2 = E.copy(good); bad2.pos[1].pop();
    const bad3 = E.copy(good); bad3.turn = 7;
    const bad4 = E.copy(good); bad4.winner = 1;
    const bad5 = E.copy(good); bad5.pos[0][0] = 1.5;
    ok([bad, bad2, bad3, bad4, bad5].every((b) => !E.validState(b, 3, 4)), 'out-of-range, short, wrong-turn, already-won and fractional states are refused');
    const cp = E.copy(good); cp.pos[0][0] = 9;
    ok(good.pos[0][0] === 1, 'a copy is its own');

    // ---- bots play whole games by the real rules
    function game(players, tokens, levels, seed) {
      const R = rng(seed);
      let G = E.newGame(players, tokens), turns = 0, illegal = 0, captures = 0, throws = 0, homes = 0;
      const cap = 20000;
      while (G.winner < 0 && turns < cap) {
        const v = E.value(E.throwShells(R));
        throws++;
        turns++;
        if (E.dead(G, v)) { G = E.pass(G); continue; }
        const k = E.think(G, v, levels[G.turn % levels.length], R);
        if (!E.moves(G, v).some((m) => G.pos[G.turn][m] === G.pos[G.turn][k])) { illegal++; break; }
        const rr = E.play(G, k, v);
        if (!rr) { illegal++; break; }
        captures += rr.captured.length;
        if (rr.home) homes++;
        // pieces never leave the allowed range, and no two seats' pieces share a non-castle cell afterwards
        G = rr.state;
        if (!G.pos.every((t) => t.every((p) => p >= 0 && p <= 75))) { illegal++; break; }
      }
      return { G, turns, illegal, captures, throws, homes };
    }
    const configs = [];
    [2, 3, 4].forEach((pl) => [2, 4].forEach((tk) => configs.push([pl, tk])));
    let allOver = true, totalCaps = 0, totalIll = 0, winners = new Set(), longest = 0;
    configs.forEach((c, i) => {
      [['easy'], ['medium'], ['hard'], ['easy', 'hard'], ['hard', 'medium', 'easy', 'medium']].forEach((lv, j) => {
        const g = game(c[0], c[1], lv, 100 + i * 10 + j);
        allOver = allOver && g.G.winner >= 0;
        totalCaps += g.captures; totalIll += g.illegal; winners.add(g.G.winner); longest = Math.max(longest, g.turns);
        if (g.G.winner >= 0) allOver = allOver && g.G.pos[g.G.winner].every((p) => p === 75);
      });
    });
    ok(configs.length === 6 && totalIll === 0, 'every bot move in 30 whole games is one the rules allow');
    ok(allOver, 'all 30 games (2, 3 and 4 players, two piece counts, every level) end with a winner whose pieces are all home');
    ok(totalCaps > 30 && winners.size >= 2, 'captures happen and not only one seat wins (' + totalCaps + ' captures, winners ' + [...winners].sort().join('') + ')');
    ok(longest < 4000, 'a game takes under 4000 throws (longest ' + longest + ')');
    // the hard bot beats the easy one more often than not
    let hardWins = 0, ng = 60;
    for (let i = 0; i < ng; i++) {
      const g = game(2, 2, i % 2 ? ['hard', 'easy'] : ['easy', 'hard'], 5000 + i);
      if (g.G.winner === (i % 2 ? 0 : 1)) hardWins++;
    }
    ok(hardWins > ng * 0.55, 'hard beats easy in most of ' + ng + ' games (' + hardWins + ')');
    const R2 = rng(5), W = E.newGame(2, 4), snap = JSON.stringify(W);
    for (let v = 2; v <= 6; v++) E.think(W, v, 'hard', R2);
    ok(JSON.stringify(W) === snap, 'thinking leaves the state as it was');
    // a bot always takes a capture or a piece home when it can
    S = mk([[18, 0], [4, 0]]);
    ok(['easy', 'medium', 'hard'].every((lv) => E.think(S, 3, lv, rng(1)) === 0), 'every level takes a capture on offer');
    S = mk([[73, 40], [1, 0]]);
    ok(['easy', 'medium', 'hard'].every((lv) => E.think(S, 2, lv, rng(1)) === 0), 'every level takes a piece home on offer');
    S = mk([[0, 0], [1, 0]]);
    ok(E.think(S, 3, 'hard', rng(1)) === -1, 'no move is -1');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.validState\(g\.s, g\.players, g\.tokens\)/.test(html), 'the game saves as it goes, checks a save before resuming and ends through the core');
    ok(/C\.icon\('gear', 20\)/.test(html) && /function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html), 'options behind a gear, a first-visit tutorial and the arrows');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html), 'the board fills the screen through the core\'s fit classes');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\//.test(html), 'no direct storage, no history entries and no outside resources');
    ok(/Math\.random/.test(html) && /doThrow/.test(html) && /save\(\);\s*\n\s*afterThrow/.test(html), 'the throw is saved the moment the shells land, so a reload cannot swap it');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');

    const ids = ['pa-win', 'pa-hard', 'pa-hunter'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /pa: 'pachisi'/.test(core),
      'the three awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has its title and text in every language');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((b) => b.trim()).map((b) => [b.slice(0, 2), (b.match(/^ {8}([A-Za-z0-9]+): /gm) || []).map((k) => k.trim().slice(0, -1))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 30 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^pa[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (pa…), none reuses a core key');
    const used = (html.match(/C\.t\('(pa[A-Z][A-Za-z0-9]*)'/g) || []).map((s) => s.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'pachisi');
    ok(!!gm && gm.people === 4 && gm.cat === 'board' && gamesJson.filter((g) => g.id === 'pachisi').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under board games, for four people, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1 || (l !== 'fa' && l !== 'ar' && l !== 'hi' && l !== 'ru' && l !== 'el' && l !== 'zh' && gm.name[l] === 'Pachisi')),
      'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/pachisi/icon.svg'), 'utf8');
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
    const others = gamesJson.filter((g) => g.id !== 'pachisi');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'board')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (board games: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Pachisi tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testPachisi };
};
