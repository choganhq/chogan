'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1465: sliding over cells crosses them out. A drag must never remove or replace
  // anything, and the whole stroke has to be one undo step.
  function testTerritoriesDrag() {
    head('Territories: dragging crosses cells out (#1465)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    const E = new Function(html.split('/* ==== ENGINE START ==== */')[1].split('/* ==== ENGINE END ==== */')[0] + ';return TerritoriesEngineFactory();')();
    const g = [E.EMPTY, E.CROSS, E.ANIMAL];
    ok(typeof E.paint === 'function' && E.paint(g, 0) === true && g[0] === E.CROSS, 'a drag crosses an empty cell');
    ok(typeof E.paint === 'function' && !E.paint(g, 1) && !E.paint(g, 2) && g[1] === E.CROSS && g[2] === E.ANIMAL, 'and leaves a cross or an animal as it is');
    ok(/if \(!stroke\.stored\) \{ S\.stack\.push\(\[-1, before\]\); stroke\.stored = true; \}/.test(html), 'the grid is stored once per stroke, so one undo takes it all back');
    ok((html.match(/dragRule: '[^']+'/g) || []).length === 14, 'the help says so in every language');
  }

  function trEngine(html) {
    return new Function(html.split('/* ==== ENGINE START ==== */')[1].split('/* ==== ENGINE END ==== */')[0] + ';return TerritoriesEngineFactory();')();
  }
  function trRng(seed) {
    let a = seed >>> 0;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // #1465: Easy boards need no lookahead and start with one locked animal; Hard and the
  // daily stay exactly the boards they were, so a date never changes its puzzle.
  function testTerritoriesLevels() {
    head('Territories: Easy and Hard levels (#1465)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    const E = trEngine(html);
    let easyOk = 0, givenOk = 0, runs = 0;
    for (const n of [6, 7]) for (let s = 1; s <= 4; s++) {
      runs++;
      const P = E.generate(n, trRng(100 + s), 'easy');
      const res = E.solve(n, P.reg, null, true);
      if (res.solved && res.levels && res.levels[2] === 0) easyOk++;
      if (typeof P.given === 'number' && P.given >= 0 && P.sol[Math.floor(P.given / n)] === P.given % n) givenOk++;
    }
    ok(runs === 8 && easyOk === runs, 'every Easy board solves with no lookahead (' + easyOk + '/' + runs + ')');
    ok(givenOk === runs, 'every Easy board names one given animal, on its solution (' + givenOk + '/' + runs + ')');
    const H = E.generate(6, trRng(7), 'hard');
    ok(H.given === -1 && E.generate(6, trRng(7)).reg.join('') === H.reg.join(''), 'Hard has no given animal and is the board the no-level call makes');
    const out = [];
    for (const [n, s] of [[6, 1], [6, 2], [7, 3], [8, 4]]) out.push(n + ':' + E.generate(n, trRng(s)).reg.join(''));
    // the hash of these four boards from the generator before #1465 (commit 0cd4f88)
    ok(require('crypto').createHash('sha1').update(out.join('|')).digest('hex').slice(0, 16) === '8eab3222fcb3f235', 'Hard and daily boards are unchanged from before #1465');
    ok(/var level = dailyDate \? 'hard' : prefs\.level;/.test(html), 'the daily is always Hard');
    const base = { n: 6, reg: H.reg, g: new Array(36).fill(0), mistakes: 0 };
    ok(E.valid(base), 'a save from before #1465 (no given) still loads');
    ok(!E.valid(Object.assign({}, base, { given: 99 })) && !E.valid(Object.assign({}, base, { given: 3 })), 'a save whose given is off the board or not an animal is refused');
    ok(/prefs = \{ n: 6, auto: false, level: ctx\.firstLevel\('hard', 'easy'\) \};\s*ctx\.store\.set\('prefs', prefs\);/.test(html) &&
      /if \(LEVELS\.indexOf\(prefs\.level\) < 0\) prefs\.level = 'hard';/.test(html), 'new players start on Easy, players with prefs stay on Hard');
    ok(/if \(i === S\.given\) \{ C\.feedback\('bad'\); render\(\); return; \}/.test(html), 'a tap on the given animal changes nothing and costs nothing');
    ok((html.match(/if \(S\.given >= 0\) S\.g\[S\.given\] = E\.ANIMAL;/g) || []).length === 2, 'clear and undo both put the given animal back');
    ok(/return !!S && S\.g\.some\(function \(v, i\) \{ return v !== E\.EMPTY && i !== S\.given; \}\);/.test(html), 'the given animal alone does not count as progress');
  }

  // #1465: a hint explains the next step, and never comes free.
  function testTerritoriesHint() {
    head('Territories: hints (#1465)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    const E = trEngine(html);
    ok(E.stars(0, true) === 2 && E.stars(1, true) === 2 && E.stars(2, true) === 1 && E.stars(0, false) === 3, 'a hint caps the result at two stars');
    ok(/clean = S\.mistakes === 0 && !S\.hinted/.test(html), 'and takes the no-mistake award');
    let walks = 0, wins = 0, wrongFirst = 0, answers = 0, explained = 0, steps = 0;
    for (const [n, s, lvl] of [[6, 11, 'easy'], [6, 12, 'hard'], [7, 13, 'hard'], [8, 14, 'easy']]) {
      walks++;
      const P = E.generate(n, trRng(s), lvl);
      const sol = E.answer(n, P.reg);
      if (sol && sol.join() === P.sol.map((c, r) => r * n + c).join()) answers++;
      const g = new Array(n * n).fill(E.EMPTY);
      if (P.given >= 0) g[P.given] = E.ANIMAL;
      // a wrong animal: the hint must say so before anything else
      const wrong = g.findIndex((v, i) => v === E.EMPTY && sol.indexOf(i) < 0);
      g[wrong] = E.ANIMAL;
      const h0 = E.hint(n, P.reg, g, sol, false);
      if (h0 && h0.kind === 'wrongA' && h0.cells.indexOf(wrong) >= 0) wrongFirst++;
      g[wrong] = E.EMPTY;
      for (let k = 0; k < 4 * n * n && !E.won(n, P.reg, g); k++) {
        const h = E.hint(n, P.reg, g, sol, false);
        if (!h || !h.cells.length) break;
        steps++;
        if (h.area && h.area.length) explained++;
        for (const c of h.cells) g[c] = h.kind === 'wrongA' || h.kind === 'wrongX' ? E.EMPTY : sol.indexOf(c) >= 0 ? E.ANIMAL : E.CROSS;
      }
      if (E.won(n, P.reg, g)) wins++;
    }
    ok(answers === walks, 'answer() finds the generated solution (' + answers + '/' + walks + ')');
    ok(wrongFirst === walks, 'a wrong animal is named first (' + wrongFirst + '/' + walks + ')');
    ok(walks === 4 && wins === walks, 'following the hints alone wins every board (' + wins + '/' + walks + ')');
    ok(steps > 0 && explained >= steps * 0.5, 'most hints mark a reason, not just a cell (' + explained + '/' + steps + ')');
    for (const k of ['hint', 'hintUsed']) ok(new RegExp("C\\.t\\('" + k + "'\\)").test(html), "the page uses the core's " + k);
  }

  // #1465: the tile look. Regions that touch must never look alike, in either theme.
  function testTerritoriesTiles() {
    head('Territories: tile colours and patterns (#1465)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    const E = trEngine(html);
    ok(Array.isArray(E.LIGHT) && E.LIGHT.length === 8 && Array.isArray(E.DARK) && E.DARK.length === 8, 'eight colours a theme');
    const css = html.split('<style>')[1].split('</style>')[0];
    const varsOk = [0, 1, 2, 3, 4, 5, 6, 7].every(i => css.indexOf('--tr-c' + i + ': ' + E.LIGHT[i] + ';') >= 0 && (css.split('--tr-c' + i + ': ' + E.DARK[i] + ';').length - 1) === 2);
    ok(varsOk, 'the CSS colours are the engine\'s lists, in light and both dark rules');
    let worst = 1e9, boards = 0;
    // 8x8 boards cost the most to make, and CI runs about three times slower: one is enough
    for (const [n, s] of [[6, 1], [6, 2], [6, 3], [7, 1], [7, 2], [7, 3], [8, 1]]) {
      boards++;
      const P = E.generate(n, trRng(200 + s));
      const t = E.tint(n, P.reg);
      for (const [a, b] of E.touchingRegions(n, P.reg)) {
        worst = Math.min(worst, E.deltaE(E.LIGHT[t[a]], E.LIGHT[t[b]]), E.deltaE(E.DARK[t[a]], E.DARK[t[b]]));
      }
    }
    ok(boards === 7 && worst >= 25, 'touching regions differ by ΔE ≥ 25 in both themes (worst ' + worst.toFixed(1) + ')');
    ok(!/--tr-r\d/.test(html), 'the old per-region border colours are gone (#1563 walls replace them)');
    ok(/\.tr-board--pat \.tr-cell\[data-c="0"\]/.test(css) && /classList\.toggle\('tr-board--pat', prefs\.pat\)/.test(html), 'a pattern mode exists');
    ok(/C\.ui\.switch\(prefs\.auto[\s\S]{0,400}C\.ui\.switch\(prefs\.pat/.test(html), 'its switch is behind the gear, after auto-cross');
    ok(/prefers-reduced-motion[^{]*\{[^}]*\.tr-pop[^}]*\.tr-draw path[^}]*animation: none/.test(css), 'the pop and the draw honour reduced motion');
    const keys = ['stGiven', 'hintRule', 'givenRule', 'patterns', 'patNote', 'hWrongA', 'hWrongX', 'hSees', 'hRow', 'hCol', 'hReg',
      'fRegRow', 'fRegCol', 'fRowReg', 'fColReg', 'fRegsRows', 'fRegsCols', 'fRowsRegs', 'fColsRegs', 'fRowsCols', 'fColsRows',
      'roomRow', 'roomCol', 'roomReg', 'hGive'];
    const missing = keys.filter(k => (html.match(new RegExp('\\b' + k + ": '[^']+'", 'g')) || []).length !== 14);
    ok(missing.length === 0, 'every new string is in all 14 languages' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''));
  }

  // #1563: a player with low vision could not see where one region ends and the next
  // begins, and auto-crosses at 30% vanished into the patterns. Regions get thick walls in
  // the theme's strongest ink, and crosses keep their contrast and a halo.
  function testTerritoriesWalls() {
    head('Territories: region walls and readable crosses (#1563)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    const E = trEngine(html);
    const css = html.split('<style>')[1].split('</style>')[0];
    ok(typeof E.walls === 'function', 'the engine lists the walls');
    // every unit side the walls cover must be exactly the sides between two regions, plus the frame
    let boards = 0, exact = 0, units = 0;
    for (const [n, s] of [[6, 1], [6, 2], [7, 3]]) {
      boards++;
      const P = E.generate(n, trRng(300 + s), 'easy');
      const want = new Set();
      for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) if (r === 0 || r === n || P.reg[(r - 1) * n + c] !== P.reg[r * n + c]) want.add('h' + r + ',' + c);
      for (let c = 0; c <= n; c++) for (let r = 0; r < n; r++) if (c === 0 || c === n || P.reg[r * n + c - 1] !== P.reg[r * n + c]) want.add('v' + c + ',' + r);
      const got = new Set();
      let dup = false;
      for (const w of typeof E.walls === 'function' ? E.walls(n, P.reg) : []) {
        const [x1, y1, x2, y2] = w;
        if (y1 === y2) for (let c = x1; c < x2; c++) { const k = 'h' + y1 + ',' + c; if (got.has(k)) dup = true; got.add(k); }
        else if (x1 === x2) for (let r = y1; r < y2; r++) { const k = 'v' + x1 + ',' + r; if (got.has(k)) dup = true; got.add(k); }
        else dup = true;
      }
      units += got.size;
      if (want.size > 4 * n && !dup && got.size === want.size && [...want].every(k => got.has(k))) exact++;
    }
    ok(boards === 3 && units > 0 && exact === boards, 'walls cover every side between regions and the frame, nothing else (' + exact + '/' + boards + ')');
    ok(/walls\.innerHTML = '<path d="' \+ E\.walls\(S\.n, S\.reg\)/.test(html) && /board\.appendChild\(walls\);/.test(html), 'the board draws them over the tiles');
    ok(/E\.walls\(4, T_REG\)/.test(html), 'and so does the tutorial picture');
    const rule = (css.match(/\.tr-walls path \{([^}]*)\}/) || [, ''])[1];
    const minW = Math.min(...(rule.match(/stroke-width: (?:var\(--tr-ww, )?(\d+)px/g) || ['0px']).map(x => +x.match(/(\d+)px/)[1]));
    ok(/stroke: var\(--tr-wall\)/.test(rule) && minW >= 4 && /vector-effect: non-scaling-stroke/.test(rule), 'a wall is at least 4px wide on screen (' + minW + 'px)');
    ok(/Math\.max\(4, Math\.min\(9, Math\.round\(cell \* 0\.09\)\)\)/.test(html) && /new ResizeObserver\(wallWidth\)\.observe\(board\)/.test(html), 'and grows with the cell');
    // contrast, read from the three theme rules
    const lum = h => { const v = [1, 3, 5].map(k => { const c = parseInt(h.substr(k, 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const full = h => h.length === 4 ? '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h;
    const cr = (a, b) => { const x = lum(full(a)), y = lum(full(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const rules = [css.match(/:root \{([^}]*)\}/), css.match(/:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/), css.match(/:root\[data-theme="dark"\] \{([^}]*)\}/)].map(m => m ? m[1] : '');
    const sets = [E.LIGHT, E.DARK, E.DARK];
    let checked = 0;
    const worst = { wall: 99, cross: 99, auto: 99 };
    rules.forEach((r, i) => {
      for (const k of Object.keys(worst)) {
        const m = r.match(new RegExp('--tr-' + k + ': (#[0-9A-Fa-f]{3,6});'));
        if (!m) { worst[k] = 0; continue; }
        for (const t of sets[i]) { worst[k] = Math.min(worst[k], cr(m[1], t)); checked++; }
      }
    });
    ok(checked === 3 * 3 * 8, 'every ink is checked against all eight colours in light and both dark rules (' + checked + '/72)');
    ok(worst.wall >= 4.5, 'walls keep 4.5:1 against every region colour (worst ' + worst.wall.toFixed(2) + ')');
    ok(worst.cross >= 4.5, 'crosses keep 4.5:1 (worst ' + worst.cross.toFixed(2) + ')');
    ok(worst.auto >= 3, 'auto-crosses keep 3:1 instead of fading to 30% (worst ' + worst.auto.toFixed(2) + ')');
    ok(!/\.tr-cell--auto \.tr-x \{[^}]*opacity/.test(css) && /\.tr-cell--auto \.tr-x \{ color: var\(--tr-auto\); \}/.test(css), 'an auto-cross is told apart by its ink, not by fading out');
    ok(/v === E\.CROSS \? CROSS : auto \? DOT : ''/.test(html) && /var DOT = '<svg class="tr-x tr-dot"/.test(html) && /\.tr-dot \.tr-xh \{ fill: var\(--tr-halo\);/.test(css), 'auto-cross shows a dot on a halo, a shape unlike the player\'s cross (#2072)');
    const halo = (html.match(/<path class="tr-xh[^"]*" ' \+ X[12] \+ ' stroke-width="([\d.]+)"/g) || []).map(x => +x.match(/stroke-width="([\d.]+)"/)[1]);
    const core = (html.match(/<path (?:class="tr-x2" )?' \+ X[12] \+ ' stroke="currentColor" stroke-width="([\d.]+)"/g) || []).map(x => +x.match(/stroke-width="([\d.]+)"/)[1]);
    ok(halo.length === 2 && core.length === 2 && Math.min(...halo) >= Math.max(...core) + 3 && /\.tr-x \.tr-xh \{ stroke: var\(--tr-halo\); \}/.test(css), 'every cross sits on a wider halo, so a pattern cannot swallow it');
  }

  // #1601: a player who was fast without the walls turns them off; they stay on by default
  // because the walls were added for a low-vision player (#1563).
  function testTerritoriesWallsSetting() {
    head('Territories: the walls can be turned off in the gear (#1601)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/territories/index.html'), 'utf8');
    ok(/prefs\.walls = prefs\.walls !== false;/.test(html), 'a saved game without the setting keeps the walls on');
    ok(/\.tr-board--nowalls \.tr-walls \{ display: none; \}/.test(html), 'the off state hides the wall layer');
    ok(/board\.classList\.toggle\('tr-board--nowalls', !prefs\.walls\)/.test(html), 'every render applies the saved state');
    ok(/C\.ui\.switch\(prefs\.walls, function \(v\) \{ prefs\.walls = v; ctx\.store\.set\('prefs', prefs\)/.test(html), 'the gear switch saves it');
    ok((html.match(/ walls: '[^']+'/g) || []).length === 14, 'the label exists in every language');
  }

  return { testTerritoriesWallsSetting, testTerritoriesDrag, testTerritoriesLevels, testTerritoriesHint, testTerritoriesTiles, testTerritoriesWalls };
};
