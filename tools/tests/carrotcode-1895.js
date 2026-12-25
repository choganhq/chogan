'use strict';
// #1895: Carrot Code, a puzzle where a rabbit follows a short script of hop, turn, double hop and repeat lines.
// The engine is cut out of the page. A referee written here from the rules, not from the engine's code, replays
// the solver's script on every garden; the solver proves that no script one line shorter exists, so a garden that
// cannot be cleared, or a par that is not the fewest lines, fails. Each check also runs against a deliberately
// broken copy of the engine, so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/carrotcode/index.html'), 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('carrotcode', 'BunnyScriptEngineFactory');
  const LV = vm.runInNewContext('(' + html.match(/var LV = (\[[\s\S]*?\n  \]);/)[1] + ')');
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = { module: { exports: {} } }; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=BunnyScriptEngineFactory();', sb);
    return sb.E;
  }

  // The rules once more, written differently: positions are plain objects walked with a direction name.
  const STEP = { u: [0, -1], r: [1, 0], d: [0, 1], l: [-1, 0] }, LEFT = { u: 'l', l: 'd', d: 'r', r: 'u' }, RIGHT = { u: 'r', r: 'd', d: 'l', l: 'u' };
  function referee(lv, prog) {
    const rows = lv.g, H = rows.length, W = rows[0].length;
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? null : rows[y][x];
    const carrots = new Set(); let x = 0, y = 0, d = 'u';
    rows.forEach((r, j) => r.split('').forEach((ch, i) => { if (ch === 'C') carrots.add(i + ',' + j); if ('urdl'.indexOf(ch) >= 0) { x = i; y = j; d = ch; } }));
    let stopped = null, hops = 0;
    const eat = () => { carrots.delete(x + ',' + y); };
    function go(list) {
      for (const n of list) {
        if (stopped || !carrots.size) return;
        if (n.c === 'X') { for (let k = 0; k < n.n && !stopped && carrots.size; k++) { if (!n.b.length) { stopped = 'empty'; return; } go(n.b); } continue; }
        if (n.c === 'L') { d = LEFT[d]; continue; }
        if (n.c === 'R') { d = RIGHT[d]; continue; }
        const [dx, dy] = STEP[d], mid = at(x + dx, y + dy), end = at(x + 2 * dx, y + 2 * dy);
        if (n.c === 'F') { if (mid === null) { stopped = 'edge'; return; } if (mid === '#') { stopped = 'hedge'; return; } x += dx; y += dy; }
        else { if (mid === null || end === null) { stopped = 'edge'; return; } if (end === '#') { stopped = 'hedge'; return; } x += 2 * dx; y += 2 * dy; }
        hops++; eat();
      }
    }
    go(prog);
    return { left: carrots.size, stopped, x, y, d };
  }
  // #1921: par counts top-level rows, a Repeat is one line
  const lines = (p) => p.length;
  const F = { c: 'F' }, Lf = { c: 'L' }, Rt = { c: 'R' }, J = { c: 'J' }, X = (n, b) => ({ c: 'X', n, b });
  const level = (g, cmds, par) => ({ g, cmds: cmds || 'FLRJX', par: par || 3 });

  function agrees(En) {
    let n = 0;
    const probes = [
      [F], [Lf, F], [Rt, F, F], [J], [Lf, J, F], [X(3, [F])], [X(2, [F, Rt]), F], [X(2, [X(2, [F]), Lf])], [X(4, [])], [F, F, F, F, F, F], [J, J, J, J], [Rt, Rt, F, F]
    ];
    LV.forEach((lv) => probes.forEach((p) => {
      const a = En.run(lv, p), b = referee(lv, p);
      n++;
      if (a.left !== b.left || a.ok !== (b.left === 0) || (a.halt ? a.halt.why : null) !== b.stopped) n = -1e9;
      const last = a.trace[a.trace.length - 1];
      if (last.x !== b.x || last.y !== b.y) n = -1e9;
    }));
    return n > 400;
  }

  const t0 = Date.now();
  const solved = LV.map((lv) => ({ lv, best: E.solve(lv, lv.par), shorter: E.solve(lv, lv.par - 1) }));
  const solveMs = Date.now() - t0;

  function testGardens() {
    head('Carrot Code: every garden can be cleared and par is the fewest lines');
    ok(LV.length === 40, 'forty gardens (' + LV.length + ')');
    ok(LV.every((lv) => E.validLevel(lv)), 'every garden has one rabbit, one to twelve carrots, equal rows');
    ok(new Set(LV.map((l) => l.g.join('/'))).size === LV.length, 'no two gardens are the same');
    ok(solved.every((s) => s.best && s.best.cost === s.lv.par), 'the solver clears every garden in exactly par lines');
    ok(solved.every((s) => s.shorter === null), 'no script one line shorter than par clears any garden');
    let replayed = 0, good = true;
    solved.forEach((s) => { const r = referee(s.lv, s.best.prog); if (r.left !== 0 || r.stopped || lines(s.best.prog) !== s.lv.par) good = false; replayed++; });
    ok(good && replayed === LV.length, 'the referee replays every answer by the rules and eats every carrot (' + replayed + ' scripts)');
    ok(solved.every((s) => s.lv.cmds.indexOf('X') >= 0 || JSON.stringify(s.best.prog).indexOf('"X"') < 0), 'a garden without Repeat is cleared without one');
    ok(solved.every((s) => [...JSON.stringify(s.best.prog).matchAll(/"c":"(\w)"/g)].every((m) => s.lv.cmds.indexOf(m[1]) >= 0)), 'the answers only use the commands the garden offers');
    // #1921: a Repeat is one line, so the Repeat gardens have small pars and pars no longer grow to the end
    ok(LV.every((l, i) => i === 0 || l.par >= 1) && LV[0].par <= 3 && Math.max.apply(null, LV.map((l) => l.par)) >= 5, 'pars start at ' + LV[0].par + ' and reach ' + Math.max.apply(null, LV.map((l) => l.par)));
    ok(LV.filter((l) => l.cmds === 'FLR').length >= 6 && LV.some((l) => l.cmds === 'FLRJ') && LV.filter((l) => l.cmds === 'FLRJX').length >= 8, 'Double hop and Repeat are introduced gradually');
    ok(LV.some((l, i) => l.cmds.indexOf('X') >= 0 && solved[i].best.prog.some((n) => n.c === 'X')), 'some garden needs a Repeat in its shortest script, so its award can be won');
    ok(LV.some((l, i) => l.cmds.indexOf('J') >= 0 && JSON.stringify(solved[i].best.prog).indexOf('"J"') >= 0), 'some garden needs a Double hop in its shortest script');
    ok(solveMs < 4000, 'and the proof is quick enough (' + solveMs + ' ms)');
  }

  function testRules() {
    head('Carrot Code: hop, turn, double hop, repeat');
    const g1 = level(['r.C', '...', '...'], 'FLRJX', 2);
    let r = E.run(g1, [F, F]);
    ok(r.ok && r.left === 0 && r.trace.length === 3 && r.halt === null, 'a hop moves one cell and eats the carrot it lands on');
    r = E.run(g1, [J]);
    ok(r.ok && r.trace[1].ev === 'jump' && r.trace[1].x === 2, 'a double hop moves two cells');
    r = E.run(g1, [Rt]);
    ok(!r.ok && r.left === 1 && r.trace[1].ev === 'turn' && r.trace[1].d === 2 && r.trace[1].x === 0, 'a turn changes the way it faces and nothing else');
    r = E.run(g1, [Lf]);
    ok(r.trace[1].d === 0, 'turn left from facing right faces up');
    r = E.run(level(['u.', 'C.'], 'FLRJX', 2), [Rt, Rt, F]);
    ok(r.ok, 'two turns right turn the rabbit around');
    const g2 = level(['rC.C', '....'], 'FLRJX', 2);
    r = E.run(g2, [F, F, F]);
    ok(r.ok && r.trace.length === 4, 'a carrot is eaten on landing; the run ends at the last carrot');
    r = E.run(level(['r#C.', '....'], 'FLRJX', 2), [F]);
    ok(!r.ok && r.halt.why === 'hedge' && r.halt.path.join() === '0' && r.trace[r.trace.length - 1].ev === 'bump' && r.trace[r.trace.length - 1].x === 0, 'a hop into a hedge stops the run on that line and the rabbit stays');
    r = E.run(level(['r#C.', '....'], 'FLRJX', 2), [J]);
    ok(r.ok, 'a double hop flies over a hedge and lands on the carrot');
    r = E.run(level(['rC#.', '....'], 'FLRJX', 2), [J]);
    ok(!r.ok && r.halt.why === 'hedge', 'a double hop may not land on a hedge');
    r = E.run(level(['r.C', '...'], 'FLRJX', 2), [Lf, F]);
    ok(!r.ok && r.halt.why === 'edge' && r.halt.path.join() === '1', 'a hop off the edge stops the run');
    r = E.run(level(['r.C', '...'], 'FLRJX', 2), [F, J]);
    ok(!r.ok && r.halt.why === 'edge', 'a double hop that would leave the garden stops the run');
    r = E.run(level(['rC', '..'], 'FLRJX', 2), [J]);
    ok(!r.ok && r.halt.why === 'edge', 'a double hop past the edge stops even with a free first cell');
    r = E.run(level(['r...C', '.....'], 'FLRJX', 3), [X(4, [F])]);
    ok(r.ok && r.trace.length === 5, 'a repeat runs its lines the given number of times');
    r = E.run(level(['r...C', '.....'], 'FLRJX', 3), [X(3, [F])]);
    ok(!r.ok && r.left === 1 && r.halt === null, 'a run that ends with carrots left has no halt reason');
    r = E.run(level(['r.....C', '.......'], 'FLRJX', 4), [X(3, [X(2, [F])])]);
    ok(r.ok && r.trace.length === 7 && r.trace[6].x === 6, 'a repeat inside a repeat multiplies (3 x 2 hops)') ;
    r = E.run(level(['r..C', '....'], 'FLRJX', 2), [X(3, [])]);
    ok(!r.ok && r.halt.why === 'empty' && r.halt.path.join() === '0', 'a repeat with nothing in it stops the run');
    r = E.run(level(['r..C', '....', 'C...'], 'FLRJX', 2), [X(9, [Rt, Rt])]);
    ok(!r.ok && r.halt === null, 'a script that goes nowhere ends without a halt');
    r = E.run(level(['rC.', '..C'], 'FLRJX', 3), [F, Rt, F, Lf, X(2, [F])]);
    ok(r.ok && r.trace[r.trace.length - 1].x === 2 && r.trace[r.trace.length - 1].y === 1, 'turns and hops combine and the run stops at the last carrot');
    ok(r.halt === null && E.size([F, X(2, [F, X(2, [F])])]) === 2 && E.total([F, X(2, [F, X(2, [F])])]) === 5 && E.depth([F, X(2, [F, X(2, [F])])]) === 2 && E.depth([F]) === 0, 'size counts top-level rows (a Repeat is one), total counts every line, depth counts nesting');
    ok(E.limit({ par: 5 }) === 7 && E.stars(5, 5) === 3 && E.stars(6, 5) === 2 && E.stars(7, 5) === 1 && E.stars(2, 5) === 3, 'limit is par plus two; stars at par, one over, beyond');
    const lv = level(['r..C', '....'], 'FLR', 3);
    ok(E.validProg(lv, [F, F, F]) && E.validProg(lv, []) && !E.validProg(lv, [J]) && !E.validProg(lv, [X(2, [F])]) && !E.validProg(lv, [F, F, F, F, F, F]) && !E.validProg(lv, 'F') && !E.validProg(lv, [{ c: 'Z' }]) && !E.validProg(lv, [null]), 'a saved script is accepted only with the garden\'s commands and within its limit');
    const lx = level(['r..C', '....'], 'FLRJX', 3);
    ok(E.validProg(lx, [X(2, [F])]) && E.validProg(lx, [X(1, [F])]) && E.validProg(lx, [X(0, [F])]) && !E.validProg(lx, [X(-1, [F])]) && !E.validProg(lx, [X(10, [F])]) && !E.validProg(lx, [X(2.5, [F])]) && !E.validProg(lx, [X(2)]) && !E.validProg(lx, [X(2, [X(2, [X(2, [X(2, [F])])])])]), 'a repeat count is a whole number from zero to nine and a body is a list; nesting is bounded');
    ok(!E.validLevel(null) && !E.validLevel({ g: ['...'], cmds: 'FLR', par: 1 }) && !E.validLevel({ g: ['rr', 'C.'], cmds: 'FLR', par: 1 }) && !E.validLevel({ g: ['r.', 'C'], cmds: 'FLR', par: 1 }) && !E.validLevel({ g: ['r?', 'C.'], cmds: 'FLR', par: 1 }) && !E.validLevel({ g: ['r.', '..'], cmds: 'FLR', par: 1 }), 'a garden without a rabbit or carrot, with two rabbits, ragged rows or a bad letter is refused');
    const sv = new Array(36).fill(3);
    const cs = E.cleanStars(sv, 37);
    ok(cs.length === 37 && cs.slice(0, 36).every((v) => v === 3) && cs[36] === 0 && cs.findIndex((v) => v === 0) === 36, 'a save made with fewer gardens keeps its stars, and the first unsolved garden is the new one');
    ok(E.cleanStars(new Array(40).fill(2), 37).length === 37 && E.cleanStars(null, 3).join() === '0,0,0' && E.cleanStars([1, 9, 'x', 2.5], 4).join() === '1,0,0,0', 'a longer, missing or damaged list is cut, zeroed or cleaned');
    ok(/prog\.stars = E\.cleanStars\(prog\.stars, N\)/.test(html) && !/prog\.stars\.length !== N/.test(html), 'the page reads its saved stars through cleanStars and no longer drops a save of another length');
    ok(agrees(E), 'the engine and the referee agree on twelve probe scripts in every garden');
  }

  function testMutations() {
    head('Carrot Code: the checks above fail on a broken engine');
    ok(agrees(E), 'the sound engine agrees with the referee');
    ok(!agrees(broken("return { x: s.x, y: s.y, d: (s.d + 3) % 4, m: s.m, ev: 'turn' }", "return { x: s.x, y: s.y, d: (s.d + 1) % 4, m: s.m, ev: 'turn' }")), 'a turn left that turns right is caught');
    ok(!agrees(broken("(k === 1 && P.wall[my * P.w + mx])", "(k === 2 && P.wall[my * P.w + mx])")), 'a hop through a hedge, or a double hop stopped by a hedge it passes, is caught');
    ok(!agrees(broken("var k = c === 'J' ? 2 : 1", "var k = 1")), 'a double hop that moves one cell is caught');
    ok(!agrees(broken("for (var k = 0; k < nd.n; k++) if (!exec(nd.b, p)) return false;", "for (var k = 0; k < nd.n - 1; k++) if (!exec(nd.b, p)) return false;")), 'a repeat that runs once too few is caught');
    const keepAll = broken("out.push(v === 1 || v === 2 || v === 3 ? v : 0)", "out.push(v)");
    ok(keepAll.cleanStars([1, 9], 2).join() === '1,9' && E.cleanStars([1, 9], 2).join() === '1,0', 'stars that are not cleaned are caught');
    const lazy = broken("if (s.m === 0) return false;\n      }", "}");
    const lv = level(['rC.', '...'], 'FLRJX', 2);
    ok(E.run(lv, [F, F]).trace.length === 2 && lazy.run(lv, [F, F]).trace.length === 3, 'a run that goes on after the last carrot is caught by the trace');
    const noEmpty = broken("if (nd.n > 0 && !nd.b.length) { halt = { why: 'empty', path: p }; return false; }", "");
    ok(E.run(level(['r..C'], 'FLRJX', 2), [X(3, [])]).halt.why === 'empty' && noEmpty.run(level(['r..C'], 'FLRJX', 2), [X(3, [])]).halt === null, 'an empty repeat that is not stopped is caught');
    const loose = broken("return good(prog) && size(prog) <= limit(lv);", "return good(prog);");
    const long = level(['r..C', '....'], 'FLR', 3);
    ok(!E.validProg(long, [F, F, F, F, F, F]) && loose.validProg(long, [F, F, F, F, F, F]), 'a saved script over the limit is refused by the engine and accepted by a build without the check');
    const lie = broken("function stars(sz, par) { return sz <= par ? 3 : sz <= par + 1 ? 2 : 1; }", "function stars(sz, par) { return 3; }");
    ok(E.stars(7, 5) === 1 && lie.stars(7, 5) === 3, 'stars that never drop are caught');
    const badPar = broken("return sz <= par ? 3", "return sz <= par + 5 ? 3");
    ok(badPar.stars(9, 5) === 3 && E.stars(9, 5) === 1, 'a wrong star threshold is caught');
    // the proof itself: a garden whose par is one too high or one too low must be rejected by it
    const g = LV[10];
    ok(!!E.solve(g, g.par) && E.solve(g, g.par - 1) === null && !!E.solve(g, g.par + 1) && E.solve(g, g.par).cost === g.par, 'the proof accepts the real par and rejects par-1 and par+1 as the fewest');
    ok(E.solve(level(['r#.', '###', 'C..'], 'FLR', 2), 6) === null, 'an unreachable carrot has no answer');
  }

  function testPage() {
    head('Carrot Code: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'carrotcode');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/carrotcode/index.html' && gm.icon === 'games/carrotcode/icon.svg' && gm.added === '2026-12-24', 'Carrot Code is listed as a one-player puzzle game added on 2026-12-24');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'carrotcode').length === 1 && new Set(games.map((g) => g.name.en)).size === games.length, 'it is listed once and its English name is new');
    ok(LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names the game exactly as games.json does, in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X1 = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X1) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'carrotcode');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE >= 15 from puzzle games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and >= 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0, 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    ok(dE(gm.color, gm.color) === 0 && dE('#000000', '#ffffff') > 90 && 1.05 / (lum('#ffffff') + 0.05) < 4.5, 'the colour maths can tell colours apart');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/carrotcode/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect[^>]*fill="' + gm.soft + '"').test(icon.trim()) && !/href=|url\(|<script|<image/.test(icon), 'the icon starts on the soft tint of games.json and loads nothing');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now|navigator\.sendBeacon|WebSocket/.test(html), 'no direct storage, history, network, interval or clock');
    const keys = [...html.matchAll(/\n\s+(?:bs\w+): /g)];
    const names = [...new Set([...html.matchAll(/\b(bs[A-Z]\w*)\b/g)].map((m) => m[1]))];
    const used = names.filter((k) => new RegExp("C\\.t\\('" + k + "'|\\b" + k + "\\b").test(html));
    ok(used.length >= 30, 'the page has its own bs strings (' + used.length + ')');
    const missing = [];
    LOCALE_CODES.forEach((l) => {
      const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}'));
      if (!m) { missing.push(l + ':block'); return; }
      used.forEach((k) => { if (!new RegExp('\\b' + k + ": '").test(m[1]) && !new RegExp('\\b' + k + ': "').test(m[1])) missing.push(l + ':' + k); });
    });
    ok(keys.length > 0 && missing.length === 0, 'every language has every string the page uses' + (missing.length ? ' (missing ' + missing.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8'), aw = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['bn-win', 'bn-loop', 'bn-par', 'bn-all'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && aw.indexOf("id: '" + id + "'") > 0) && /bn: 'carrotcode'/.test(core), 'the four awards exist, are unlocked by the page and are mapped to the game');
    ok(ids.every((id) => { const line = aw.split('\n').find((s) => s.indexOf("id: '" + id + "'") > 0) || ''; return LOCALE_CODES.every((l) => new RegExp('\\b' + l + ": '[^']+', d" + l + ": '[^']+'").test(line)); }), 'each award has a title and a description in every language');
    const meta = path.join(ROOT, 'fastlane/metadata/android');
    const dirs = fs.readdirSync(meta).filter((d) => fs.existsSync(path.join(meta, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(meta, d, 'full_description.txt'), 'utf8'); const l = d === 'zh-CN' ? 'zh' : d.split('-')[0]; return t.length <= 4000 && t.indexOf('\n* ' + gm.name[l] + ' \n') > 0; }), 'every store text lists the game by name and stays within 4000 characters');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| ' + gm.name.en + ' |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md lists it in English and in Persian');
  }

  return { testGardens, testRules, testMutations, testPage };
};
