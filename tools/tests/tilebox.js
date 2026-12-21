'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('tilebox', 'TileBoxEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/tilebox/index.html'), 'utf8');
  // Colour numbers as the issue lists them
  const [GREY, BLACK, GREEN, PINK, YELLOW, VIOLET, WHITE, RED, ORANGE, BLUE] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // a press on tile i of a hand-written board, compared with a hand-written result
  const chk = (board, i, want, msg) => {
    const got = E.press(board, i);
    ok(eq(got, want), msg + ' (got ' + got.join('') + ', want ' + want.join('') + ')');
  };

  function testPressRules() {
    head('Tile Box: what each colour does when pressed (values worked out by hand from the rules)');
    ok(E.NCOL === 10 && E.CORNERS.join() === '0,2,6,8', 'ten colours and the four corners as goal');
    chk([0, 1, 2, 3, 0, 5, 6, 7, 8], 4, [0, 1, 2, 3, 0, 5, 6, 7, 8], 'grey does nothing');
    chk([6, 6, 6, 2, BLACK, 5, 6, 6, 6], 4, [6, 6, 6, 5, 2, BLACK, 6, 6, 6], 'black turns its row one tile right, wrapping');
    chk([BLACK, 2, 3, 0, 0, 0, 0, 0, 0], 0, [3, BLACK, 2, 0, 0, 0, 0, 0, 0], 'black in the top-left corner moves its own row only');
    chk([GREEN, 1, 1, 1, 1, 1, 1, 1, 8], 0, [8, 1, 1, 1, 1, 1, 1, 1, GREEN], 'green swaps with the opposite tile');
    chk([0, 1, 2, 3, GREEN, 5, 6, 7, 8], 4, [0, 1, 2, 3, GREEN, 5, 6, 7, 8], 'a green centre has no opposite and does nothing');
    chk([1, 2, 4, 9, PINK, 5, 8, 7, 6], 4, [9, 1, 2, 8, PINK, 4, 7, 6, 5], 'pink turns the eight tiles around it one place clockwise');
    chk([PINK, 1, 0, 2, 4, 0, 0, 0, 0], 0, [PINK, 2, 0, 4, 1, 0, 0, 0, 0], 'pink in a corner turns only the three tiles it has');
    chk([0, 0, 0, 0, 0, 0, 0, 0, 0].map((v, i) => (i === 4 ? YELLOW : i === 1 ? 2 : v)), 4, [0, YELLOW, 0, 0, 2, 0, 0, 0, 0], 'yellow swaps with the tile above');
    chk([YELLOW, 1, 2, 3, 4, 5, 6, 7, 8], 0, [YELLOW, 1, 2, 3, 4, 5, 6, 7, 8], 'yellow in the top row does nothing');
    chk([0, 0, 0, 0, VIOLET, 0, 0, 3, 0], 4, [0, 0, 0, 0, 3, 0, 0, VIOLET, 0], 'violet swaps with the tile below');
    chk([0, 1, 2, 3, 4, 5, VIOLET, 7, 8], 6, [0, 1, 2, 3, 4, 5, VIOLET, 7, 8], 'violet in the bottom row does nothing');
    chk([0, WHITE, 0, 0, WHITE, 0, 0, 0, 0], 4, [0, GREY, 0, WHITE, GREY, WHITE, 0, WHITE, 0], 'white flips grey and white neighbours to each other and turns grey itself');
    chk([2, 1, 2, 1, WHITE, 1, 2, 1, 2], 4, [2, 1, 2, 1, GREY, 1, 2, 1, 2], 'white leaves other colours and diagonals alone');
    chk([WHITE, 1, RED, WHITE, RED, 1, 0, WHITE, BLACK], 4, [BLACK, RED, RED, BLACK, RED, RED, 0, BLACK, RED], 'red turns every white black and every black red, all at once');
    chk([0, 2, 0, 2, ORANGE, 2, 0, 0, 0], 4, [0, 2, 0, 2, 2, 2, 0, 0, 0], 'orange takes the colour most of its orthogonal neighbours share');
    chk([0, 2, 0, 2, ORANGE, 0, 0, 0, 0], 4, [0, 2, 0, 2, ORANGE, 0, 0, 0, 0], 'two against two is no majority: orange stays');
    chk([5, ORANGE, 5, 0, 1, 0, 0, 0, 0], 1, [5, 5, 5, 0, 1, 0, 0, 0, 0], 'orange on an edge needs two of its three neighbours');
    chk([BLUE, 1, 2, 3, BLACK, 5, 6, 7, 8], 0, [2, BLUE, 1, 3, BLACK, 5, 6, 7, 8], 'blue does what the centre tile would, from its own place');
    chk([BLUE, 1, 2, 3, BLUE, 5, 6, 7, 8], 0, [BLUE, 1, 2, 3, BLUE, 5, 6, 7, 8], 'blue with a blue centre does nothing');
    // a press that changes nothing is not a move
    const S = E.newGame({ board: [0, 0, 0, 0, 0, 0, 0, 0, 0], goal: [1, 1, 1, 1], opt: 1 }, 'easy');
    ok(E.play(S, 4) === false && S.moves === 0 && S.hist.length === 0, 'a press that changes nothing is not counted');
    const S2 = E.newGame({ board: [BLACK, 2, 3, 0, 0, 0, 0, 0, 0], goal: [1, 1, 1, 1], opt: 1 }, 'easy');
    ok(E.play(S2, 0) && S2.moves === 1 && E.undo(S2) && S2.moves === 0 && eq(S2.board, [BLACK, 2, 3, 0, 0, 0, 0, 0, 0]), 'a move counts once and undo takes it back');
    const S3 = E.newGame({ board: [BLACK, 2, 3, 0, 0, 0, 0, 0, 0], goal: [1, 1, 1, 1], opt: 1 }, 'easy');
    E.play(S3, 0); E.play(S3, 1);
    ok(S3.moves === 2 && E.restart(S3) && S3.moves === 0 && S3.hist.length === 0 && eq(S3.board, S3.start), 'restart sets the move counter back to 0 (#1816)');
    ok(E.restart(S3) === false && S3.moves === 0, 'restarting a fresh board changes nothing');
  }

  function testGenerator() {
    head('Tile Box: every puzzle is solvable, unsolved at the start and in its level\'s band');
    const pools = [E.allColours()];
    let q = 0;
    for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) for (let c = b + 1; c < 10; c++) if (q++ % 4 === 0) pools.push([a, b, c]);
    ok(pools.length > 20, 'many colour subsets are tried (' + pools.length + ')');
    let n = 0, bad = [], fell = 0;
    for (const lvl of E.LEVELS) {
      pools.forEach((pool, pi) => {
        const p = E.make(E.rng(1000 + pi * 7 + lvl.length), lvl, pool);
        n++;
        const goal = p.goal, S = E.newGame(p, lvl);
        const r = E.solve(p.board, goal, 12, 200000);
        const [lo, hi] = E.BAND[lvl];
        let good = !E.isGoal(p.board, goal) && !!r.path && r.path.length === p.opt && p.opt >= lo && p.opt <= hi && E.valid(S);
        if (good) { r.path.forEach((t) => E.play(S, t)); good = E.solved(S) && S.moves === p.opt; }
        if (p.fellBack) fell++;
        // without a fallback the board must start only from the chosen colours
        if (good && !p.fellBack && !p.board.every((c) => pool.indexOf(c) >= 0)) good = false;
        if (!good) bad.push(lvl + '/' + pool.join(''));
      });
    }
    ok(n >= 90 && bad.length === 0, n + ' puzzles are solvable, unsolved, in band and follow the pool' + (bad.length ? ' (bad: ' + bad.slice(0, 5).join(' ') + ')' : '') + '; ' + fell + ' fell back');
    const t = E.LEVELS.map((l) => E.make(E.rng(5), l, null).opt);
    ok(t[0] < t[1] && t[1] < t[2], 'easy, medium and hard take more and more presses (' + t.join(', ') + ')');
    ok(E.poolOf([1, 2]) === null && E.poolOf([1, 2, 2]) === null && E.poolOf([3, 1, 2]).join() === '1,2,3', 'a pool needs at least three different colours');
  }

  function testSolverAndHints() {
    head('Tile Box: solver, hints, stuck boards and stars');
    // by hand: pressing black on the top row [1,2,3] gives [3,1,2]; so the corners 3,2 are one press away
    const board = [BLACK, 2, 3, 0, 0, 0, 0, 0, 0];
    const r = E.solve(board, [3, 2, 0, 0], 5);
    ok(r.path && r.path.length === 1 && r.path[0] === 0, 'a goal one press away is found as that press');
    ok(E.solve(board, [1, 3, 0, 0], 5).path.length === 0, 'a board already on the goal needs no press');
    // all grey: nothing can ever change, so a different goal is out of reach and the search says so
    const dead = E.newGame({ board: [0, 0, 0, 0, 0, 0, 0, 0, 0], goal: [1, 1, 1, 1], opt: 1 }, 'easy');
    ok(E.stuck(dead) === true && E.hint(dead).stuck === true, 'a board no press can change is reported stuck, with a hint saying so');
    const live = E.newGame({ board, goal: [3, 2, 0, 0], start: board, opt: 1 }, 'easy');
    ok(E.stuck(live) === false && E.hint(live).tile === 0 && E.hint(live).left === 1, 'a solvable board is not stuck and the hint names the press');
    const mk = (opt, moves) => ({ opt, moves });
    ok(E.stars(mk(5, 5)) === 3 && E.stars(mk(5, 7)) === 2 && E.stars(mk(5, 8)) === 1, 'three stars for the fewest presses, two for up to two more, else one');
  }

  function testSaveAndDaily() {
    head('Tile Box: saves, a broken save, and the daily puzzle');
    const p = E.make(E.rng(42), 'medium', null), S = E.newGame(p, 'medium', '2026-12-10');
    E.play(S, 4); E.play(S, 0);
    const back = JSON.parse(JSON.stringify(S));
    ok(E.valid(back) && eq(back.board, S.board) && back.moves === S.moves && back.daily === '2026-12-10', 'a save survives JSON and reads back the same');
    const hurt = (f) => { const c = JSON.parse(JSON.stringify(S)); f(c); return E.valid(c); };
    ok(!hurt((c) => { c.board[3] = 10; }) && !hurt((c) => { c.board.pop(); }) && !hurt((c) => { c.level = 'x'; }) && !hurt((c) => { c.goal = [1, 2]; }) && !E.valid(null) && !E.valid('s'), 'a damaged save is refused');
    const a = E.make(E.rng(777), 'medium', null), b = E.make(E.rng(777), 'medium', null), c = E.make(E.rng(778), 'medium', null);
    ok(eq(a.board, b.board) && eq(a.goal, b.goal) && (!eq(a.board, c.board) || !eq(a.goal, c.goal)), 'the same seed gives the same puzzle and another seed another one');
  }

  function testPage() {
    head('Tile Box: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'tilebox');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/tilebox/index.html', 'Tile Box is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    // the issue forbids the original names
    ok(!/mora ?jai|blue ?prince/i.test(html + JSON.stringify(gm) + fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8')), 'no trademarked name appears in the page, listing or awards');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const near = games.filter((g) => g.id !== 'tilebox').map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && near[1] >= 15 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'the accent differs from every other game by ΔE ≥ 15 (nearest ' + near[0] + ', ' + near[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/tilebox/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /C\.daily\('tilebox'/.test(html), 'a tutorial, autosave and the daily seed');
    // options behind the gear, not in the help
    ok(/class: 'ch-iconbtn tb-gear'/.test(html) && /topRow\.appendChild\(gear\);/.test(html) && !/\['gear',/.test(html) && !/ctx\.button\(\{ icon: '(gear|undo|bulb)'/.test(html) && /ctx\.button\(\{ icon: 'refresh'/.test(html) && /data-tb-colour/.test(html) && /tbMarks/.test(html) && /tbArrows/.test(html), 'the colour pool, colourblind marks and behaviour arrows are settings behind the gear at the end of the top row, and the game bar holds help and restart only (#1558)');
    // every string in every language
    const keys = [...new Set((html.match(/\n {8}(tb[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 40, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    // awards
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8'), core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const ids = ['tb-win', 'tb-hard', 'tb-pure', 'tb-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /tb: 'tilebox'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((p) => LOCALE_CODES.every((l) => new RegExp('[ {]' + p + (p ? l : l) + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
  }

  return { testPressRules, testGenerator, testSolverAndHints, testSaveAndDaily, testPage };
};
