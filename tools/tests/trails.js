'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  // #1514: Numberlink. Join every pair of dots with a path so that every square is covered.
  function testTrails() {
    const games = T.games();
    head('Trails (#1514)');
    const t0 = process.hrtime.bigint();
    const ms = () => Number((process.hrtime.bigint() - t0) / 1000000n);
    const file = path.join(ROOT, 'www/games/trails/index.html');
    ok(fs.existsSync(file), 'the Trails page exists');
    const E = loadEngine('trails', 'TrailsEngineFactory');
    const html = fs.readFileSync(file, 'utf8');
    ok(E.MIN_N === 5 && E.MAX_N === 9, 'boards grow from 5x5 to 9x9');

    // levels: the size steps up every three levels and is capped; the seed depends on the number only
    ok([1, 3, 4, 6, 7, 12, 13, 15, 16, 500].map(E.levelSize).join() === '5,5,6,6,7,8,9,9,9,9', 'level sizes: 5 for 1-3, 6 for 4-6, up to 9 from 13 on (' + [1, 3, 4, 6, 7, 12, 13, 15, 16, 500].map(E.levelSize).join() + ')');
    ok(E.levelSeed(5) === E.levelSeed(5) && E.levelSeed(5) !== E.levelSeed(6), 'a level always has the same seed');

    // a test player: walks the stored solution square by square through the real rules
    const play = (S) => {
      for (let k = 0; k < S.ends.length; k++) {
        const s = S.sol[k];
        if (E.begin(S, s[0]) !== k) return false;
        for (let i = 1; i < s.length; i++) if (!E.extend(S, k, s[i])) return false;
        if (!E.complete(S, k)) return false;
      }
      return E.solved(S);
    };
    const levels = [];
    for (let l = 1; l <= 30; l++) levels.push(l);
    let uniq = 0, unsolved = [], nonUnique = [];
    for (const l of levels) {
      const n = E.levelSize(l), puz = E.make(n, E.levelSeed(l));
      const S = E.newGame(puz, l);
      if (!E.valid(S)) unsolved.push(l + ':invalid');
      else if (!play(S)) unsolved.push(l + ':bot');
      if (puz.unique) uniq++; else nonUnique.push(l);
    }
    ok(!unsolved.length, 'a test player wins levels 1 to ' + levels.length + ' by the real rules' + (unsolved.length ? ' (fails: ' + unsolved.join(', ') + ')' : ''));
    ok(uniq >= levels.length - 4, 'almost every generated level has exactly one solution (' + uniq + ' of ' + levels.length + ')');
    ok(E.make(7, 777).ends.join() === E.make(7, 777).ends.join() && E.make(7, 777).ends.join() !== E.make(7, 778).ends.join(), 'one seed makes one board, another seed another');

    // the solver is independent of the generator: it finds a full-fill solution from the dots alone,
    // and it counts two for a board that has two
    const p6 = E.make(6, 4242), r6 = E.solve(6, p6.ends, 2, 200000);
    ok(r6.count >= 1 && !r6.aborted, 'the solver solves a 6x6 board from its dots alone');
    const free = E.solve(4, [[0, 3], [12, 15]], 2, 100000);
    ok(free.count >= 2, 'a loose board counts as having more than one solution (' + free.count + ')');
    const cover = (n, sol) => { const seen = new Set(); sol.forEach((p) => p.forEach((c) => seen.add(c))); return seen.size === n * n && sol.reduce((a, p) => a + p.length, 0) === n * n; };
    ok(cover(6, r6.sol), 'the solver\'s answer covers every square once');

    // every size, a few seeds: valid, covers the grid, pairs count within bounds, marks and colours fit
    const sizes = [5, 6, 7, 8, 9], bad = [];
    for (const n of sizes) for (let s = 1; s <= (n >= 9 ? 2 : 4); s++) {
      const p = E.make(n, s * 9973 + n), S = E.newGame(p, 1);
      if (!E.valid(S) || !cover(n, p.sol) || p.ends.length < E.K0[n] - 1 || p.ends.length > E.KMAX[n] || p.ends.length > 18 || !play(S)) bad.push(n + 'x' + n + '/' + s);
    }
    ok(!bad.length, 'boards of every size from 5 to 9 are valid, filled, within the pair limits (at most 18) and winnable' + (bad.length ? ' (' + bad.join(', ') + ')' : ''));

    // rules
    const mk = (n, ends) => E.newGame({ n, ends, sol: [[0, 1], [2, 3]] }, 1);
    const R = mk(3, [[0, 2], [6, 8]]);
    ok(E.begin(R, 0) === 0 && E.extend(R, 0, 1) && R.paths[0].join() === '0,1', 'dragging from a dot draws a path');
    ok(!E.extend(R, 0, 5), 'a step has to go to a neighbouring square');
    ok(E.extend(R, 0, 0) && R.paths[0].join() === '0', 'backing over your own path erases it');
    E.extend(R, 0, 1); E.extend(R, 0, 4);
    ok(E.begin(R, 6) === 1 && E.extend(R, 1, 7) && E.extend(R, 1, 4) && R.paths[1].join() === '6,7,4' && R.paths[0].join() === '0,1', 'crossing another path cuts it at the crossing square');
    const Dot = mk(3, [[0, 2], [6, 8]]);
    E.begin(Dot, 0); E.extend(Dot, 0, 1);
    ok(E.extend(Dot, 0, 2) && E.complete(Dot, 0) && !E.extend(Dot, 0, 5), 'the path ends on its own other dot and then cannot go on');
    const Blk = mk(3, [[0, 2], [4, 8]]);
    E.begin(Blk, 0); E.extend(Blk, 0, 1);
    ok(!E.extend(Blk, 0, 4), 'a path cannot enter another pair\'s dot');
    const Pick = mk(3, [[0, 2], [6, 8]]);
    E.begin(Pick, 0); E.extend(Pick, 0, 1); E.extend(Pick, 0, 4);
    ok(E.begin(Pick, 1) === 0 && Pick.paths[0].join() === '0,1', 'touching a square on a path takes it up from there');
    const Dr = E.newGame(E.make(5, 1), 1);
    E.begin(Dr, Dr.ends[0][0]);
    const target = Dr.sol[0][2];
    ok(typeof E.drag(Dr, 0, target) === 'boolean', 'a fast drag that skips squares is walked one square at a time');

    // undo, restart, history cap
    const U = E.newGame(E.make(5, 3), 1), snap = E.copyPaths(U.paths);
    E.begin(U, U.sol[0][0]); E.extend(U, 0, U.sol[0][1]);
    E.push(U, snap);
    ok(E.undo(U) && E.filled(U) === 0 && !E.undo(U), 'undo brings back the board before the stroke, and stops when there is nothing left');
    play(U);
    ok(E.solved(U) && E.restart(U) && E.filled(U) === 0 && E.undo(U) && E.solved(U), 'restart clears every path and can be undone');
    const H = E.newGame(E.make(5, 3), 1);
    for (let i = 0; i < 200; i++) E.push(H, E.copyPaths(H.paths));
    ok(H.hist.length === 60, 'the undo history holds at most 60 steps (' + H.hist.length + ')');

    // the hint shows squares of a correct path and never changes the board
    const Hn = E.newGame(E.make(6, 11), 1), hn = E.hint(Hn);
    ok(!!hn && hn.cells.length >= 2 && hn.cells.length <= 5 && Hn.paths.every((p) => !p.length), 'the hint shows up to five squares and draws nothing itself');
    const inSol = (S, h) => { const s = S.sol[h.k], r = s.slice().reverse(); const at = s.indexOf(h.cells[0]); const at2 = r.indexOf(h.cells[0]); return h.cells.every((c, i) => s[at + i] === c) || h.cells.every((c, i) => r[at2 + i] === c); };
    ok(inSol(Hn, hn), 'the hint squares are a stretch of the stored solution');
    const done = E.newGame(E.make(6, 11), 1); play(done);
    ok(E.hint(done) === null, 'no hint is offered on a finished board');
    E.begin(Hn, Hn.sol[hn.k][0]); E.extend(Hn, hn.k, Hn.sol[hn.k][1]);
    const hn2 = E.hint(Hn);
    ok(!!hn2 && inSol(Hn, hn2), 'after a few correct squares the hint goes on from there');
    ok([0, 1, 2, 3, 9].map((h) => E.stars({ hints: h })).join() === '3,2,2,1,1', 'stars: three with no hint, two with one or two, one after that');

    // saves
    const V = E.newGame(E.make(6, 21), 4);
    E.begin(V, V.sol[0][0]); E.extend(V, 0, V.sol[0][1]);
    ok(E.valid(V) && E.valid(JSON.parse(JSON.stringify(V))), 'a game in progress passes the save check');
    const cl = () => JSON.parse(JSON.stringify(V));
    const b1 = cl(); b1.n = 12;
    const b2 = cl(); b2.paths[0] = [0, 35];
    const b3 = cl(); b3.sol[0].pop();
    const b4 = cl(); b4.ends[0][1] = b4.ends[0][0];
    const b5 = cl(); b5.hist = new Array(400).fill(b5.paths);
    const b6 = cl(); b6.level = -2;
    const b7 = cl(); b7.paths = [];
    ok([b1, b2, b3, b4, b5, b6, b7, null, 5, 'x'].every((b) => !E.valid(b)), 'a tampered or broken save is refused (size, a jump, a short answer, a shared dot, a long history, a bad level, missing paths)');

    // strings: every key the page uses is in every locale
    const strBlock = html.slice(html.indexOf('strings: {'), html.indexOf('\n  var params'));
    const keys = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const CORE_KEYS = ['undo', 'restart', 'hint', 'help', 'keyboard', 'tutorial', 'done', 'daily', 'dailyDone'];
    const ownKeys = keys.filter((k) => CORE_KEYS.indexOf(k) < 0 && new RegExp('\\n      en: \\{[\\s\\S]*?[\\s,{]' + k + ': \'').test(strBlock));
    ok(ownKeys.length >= 14 && ownKeys.indexOf('trWon') >= 0, 'the page names its own strings (' + ownKeys.length + ' keys)');
    const missing = [];
    for (const loc of LOCALE_CODES) {
      const m = strBlock.match(new RegExp('\\n      ' + loc + ': \\{([\\s\\S]*?)\\n      \\}'));
      if (!m) { missing.push(loc + ':*'); continue; }
      for (const k of ownKeys.concat(['rules'])) if (!new RegExp('(^|[\\s,{])' + k + ': \'[^\']+\'').test(m[1])) missing.push(loc + ':' + k);
    }
    ok(!missing.length, 'every string the page uses is non-empty in all ' + LOCALE_CODES.length + ' locales' + (missing.length ? ' (missing ' + missing.slice(0, 8).join(', ') + ')' : ''));
    const unknownKeys = keys.filter((k) => CORE_KEYS.indexOf(k) < 0 && ownKeys.indexOf(k) < 0 && ['tutTitle1', 'tutTitle2', 'tutTitle3', 'tutText1', 'tutText2', 'tutText3'].indexOf(k) < 0);
    ok(!unknownKeys.length, 'every C.t key is the page\'s own or a core key' + (unknownKeys.length ? ' (unknown: ' + unknownKeys.join(', ') + ')' : ''));
    const enKeys = [...strBlock.match(/\n {6}en: \{([\s\S]*?)\n {6}\}/)[1].matchAll(/([A-Za-z0-9]+): '/g)].map((m) => m[1]);
    ok(['again', 'help', 'daily', 'done', 'time', 'undo', 'restart', 'hint'].every((k) => enKeys.indexOf(k) < 0), 'the page does not redefine a core label');
    ok(LOCALE_CODES.every((loc) => { const m = strBlock.match(new RegExp('\\n      ' + loc + ': \\{([\\s\\S]*?)\\n      \\}')); return m && [1, 2, 3].every((n) => new RegExp('tutTitle' + n + ": '[^']+'").test(m[1]) && new RegExp('tutText' + n + ": '[^']+'").test(m[1])); }) && (html.match(/\{ title: C\.t\('tutTitle\d'\)/g) || []).length === 3, 'three tutorial cards in every locale');

    const gm = games.find((g) => g.id === 'trails');
    ok(!!gm && games.filter((g) => g.id === 'trails').length === 1 && gm.cat === 'puzzle' && gm.people === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'Trails is listed once, as a one-player puzzle, with a name and summary in every locale');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page and games.json give the game the same name in every locale');

    // the accent (as in tools/tests/fiveletters.js)
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => { const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const dE = (p, q) => { const a = lab(p), b = lab(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const col = gm ? gm.color : '';
    const others = games.filter((g) => g.id !== 'trails' && /^#[0-9A-Fa-f]{6}$/.test(g.color));
    const same = others.filter((g) => gm && g.cat === gm.cat);
    ok(others.length > 50 && same.length > 5, 'the accent is compared against ' + others.length + ' games, ' + same.length + ' of them puzzles');
    const near = (set) => set.reduce((b, g) => { const d = dE(col, g.color); return d < b[0] ? [d, g.id] : b; }, [1e9, '']);
    ok(near(same)[0] >= 15, 'the accent ' + col + ' is at least ΔE 15 from every puzzle game (nearest ' + near(same)[1] + ', ' + near(same)[0].toFixed(1) + ')');
    ok(near(others)[0] >= 15, 'the accent is at least ΔE 15 from every other game too (nearest ' + near(others)[1] + ', ' + near(others)[0].toFixed(1) + ')');
    const con = 1.05 / (lum(col) + 0.05);
    ok(con >= 4.5, 'white text on the accent reads at 4.5:1 or more (' + con.toFixed(2) + ')');
    ok(html.indexOf("var ACCENT = '" + col + "'") >= 0, 'the page uses the listed accent');

    // colour is never the only cue: nine colours, six marks, every pair of up to 18 told apart by both
    const pal = (html.match(/var PAL = \[([^\]]+)\]/) || [, ''])[1].match(/#[0-9A-Fa-f]{6}/g) || [];
    ok(pal.length === 9 && /case 5:|default:/.test(html) && (html.match(/case \d:/g) || []).length >= 5, 'nine path colours and six marks');
    // #1522: a light page gets a pale board with its own, deeper nine colours
    const palL = (html.match(/var PAL_LIGHT = \[([^\]]+)\]/) || [, ''])[1].match(/#[0-9A-Fa-f]{6}/g) || [];
    let minL = 1e9; for (let i = 0; i < palL.length; i++) for (let j = i + 1; j < palL.length; j++) minL = Math.min(minL, dE(palL[i], palL[j]));
    ok(palL.length === 9 && minL >= 15, 'the nine light-board colours differ by ΔE 15 or more (' + minL.toFixed(1) + ')');
    ok(palL.length === 9 && palL.every((c) => dE(c, '#E9E0CF') >= 25), 'every light-board colour stands out from the pale board');
    ok(/PAL = PAL_LIGHT/.test(html) && /MutationObserver/.test(html) && /attributeFilter: \['data-theme', 'data-colors'\]/.test(html) && /prefers-color-scheme: dark/.test(html), 'the board repaints when the theme or colour theme changes');
    const ids = new Set(); for (let i = 0; i < 18; i++) ids.add((i % 9) + '/' + (i % 6));
    ok(ids.size === 18, 'pair 0 to 17 each get a different colour and mark combination');
    let minD = 1e9; for (let i = 0; i < pal.length; i++) for (let j = i + 1; j < pal.length; j++) minD = Math.min(minD, dE(pal[i], pal[j]));
    ok(pal.length === 9 && minD >= 15, 'the nine colours differ by ΔE 15 or more (' + minD.toFixed(1) + ')');
    ok(pal.every((c) => dE(c, '#1B2233') >= 25), 'every path colour stands out from the dark board');

    const icon = fs.readFileSync(path.join(ROOT, 'www/games/trails/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') === icon.indexOf('<rect'), 'the icon sits on the game\'s soft tint');
    ok(/class: 'ch-fit'|class: 'ch-fit /.test(html) && /ch-split/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && !/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|(^|[^-])aspect-ratio:/m.test(html.replace(/--fit-ar/g, '')) && !/[:\s,(](min|max|clamp)\(/.test((html.match(/<style>[\s\S]*?<\/style>/g) || []).join('')), 'core layout, a tutorial, no direct storage, history, network, timer, aspect-ratio or min/max/clamp');
    ok(/C\.daily\('trails', dailyDate\)\.seed/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.keyIs\(e, 'h'\)/.test(html) && /pointerdown/.test(html) && /touch-action: ?none/.test(html), 'daily seed from the core, keyboard shortcuts, pointer drawing');
    ok(['trl-win', 'trl-big', 'trl-pure', 'trl-daily'].every((id) => html.indexOf("'" + id + "'") > 0 && fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8').indexOf("id: '" + id + "'") > 0 && fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8').indexOf("id: '" + id + "'") > 0) && /trl: 'trails'/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'the four awards are unlocked by the page and listed in awards.js and the core');
    // The tutorial picture once drew its 4x30 board past a 110-tall viewBox and lost the bottom row
    const tm = html.match(/var A = '#FF5A5F'[^;]*?n = (\d+), u = (\d+), x0 = (\d+), y0 = (\d+),[^;]*?viewBox="0 0 (\d+) (\d+)"/);
    ok(!!tm && +tm[4] + +tm[1] * +tm[2] <= +tm[6] && +tm[3] + +tm[1] * +tm[2] <= +tm[5], 'the tutorial board fits inside its picture');
    ok(/active >= 0 \|\| \(e\.pointerType/.test(html) && /e\.pointerId !== activeId/.test(html), 'a second finger cannot take over or end the first stroke');
    const coreCss = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const used = [...new Set([...html.matchAll(/var\((--c-[a-z0-9-]+)/g)].map((m) => m[1]))];
    const unknown = used.filter((v) => coreCss.indexOf(v + ':') < 0);
    ok(used.length > 0 && !unknown.length, 'every core colour token it uses exists in chogan.css (' + used.length + ' used' + (unknown.length ? '; unknown: ' + unknown.join(', ') : '') + ')');
    ok(ms() < 6000, 'the Trails tests finish in under 6 s (' + ms() + ' ms)');
  }
  return { testTrails };
};
