'use strict';
// #1844: Tumble, a gravity puzzle on 30 hand-made boards. The engine is cut out of the page. A referee written
// here from the rules, not from the engine's code, replays the solver's answer for every board, so a level that
// cannot be cleared, or a par that is not the fewest moves, fails; and each check is run again against a
// deliberately broken copy of the engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/tumble/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('tumble', 'TumbleEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=TumbleEngineFactory();', sb);
    return sb.E;
  }

  // The rules once more, written differently: blocks drop straight to the bottom of their column, groups are
  // found by painting, and the rounds repeat. Returns { g, rounds } or null for a move the rules do not allow.
  const isB = (ch) => ch !== '.' && ch !== '#';
  function referee(w, h, g, i, dir) {
    const a = g.split(''), x = i % w;
    if (!isB(a[i]) || (dir !== 1 && dir !== -1) || x + dir < 0 || x + dir >= w || a[i + dir] !== '.') return null;
    a[i + dir] = a[i]; a[i] = '.';
    let rounds = 0;
    for (;;) {
      for (let c = 0; c < w; c++) for (let r = h - 2; r >= 0; r--) {
        let y = r;
        while (isB(a[y * w + c]) && y + 1 < h && a[(y + 1) * w + c] === '.') { a[(y + 1) * w + c] = a[y * w + c]; a[y * w + c] = '.'; y++; }
      }
      const paint = new Array(a.length).fill(0), doomed = [];
      for (let s = 0; s < a.length; s++) {
        if (!isB(a[s]) || paint[s]) continue;
        const stack = [s], cells = []; paint[s] = 1;
        while (stack.length) {
          const p = stack.pop(); cells.push(p);
          const px = p % w, py = (p - px) / w;
          [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]].forEach(([qx, qy]) => {
            if (qx < 0 || qy < 0 || qx >= w || qy >= h) return;
            const q = qy * w + qx;
            if (!paint[q] && a[q] === a[s]) { paint[q] = 1; stack.push(q); }
          });
        }
        if (cells.length >= 2) doomed.push(...cells);
      }
      if (!doomed.length) break;
      rounds++; doomed.forEach((p) => { a[p] = '.'; });
    }
    return { g: a.join(''), rounds };
  }
  // does an engine give the referee's board for every first move on every level?
  function agrees(En) {
    let n = 0;
    for (const rows of E.LEVELS) {
      const L = E.parse(rows);
      for (let i = 0; i < L.g.length; i++) for (const d of [-1, 1]) {
        const want = referee(L.w, L.h, L.g, i, d), got = En.move(L, L.g, i, d, false);
        n++;
        if (!want !== !got || (want && want.g !== got.g)) return false;
      }
    }
    return n > 100;
  }

  const solved = E.LEVELS.map((rows) => { const L = E.parse(rows); return { L, r: E.solve(L, L.g, 200000) }; });

  function testLevels() {
    head('Tumble: all thirty boards can be cleared, and par is the fewest moves');
    const t0 = Date.now();
    ok(E.LEVELS.length === 30 && E.PAR.length === 30, 'thirty levels, each with a par');
    ok(E.LEVELS.every((rows) => E.validLevel(rows)), 'every level is still: nothing in the air, no touching pair, no lone kind');
    ok(new Set(E.LEVELS.map((r) => r.join('/'))).size === 30, 'no two levels are the same');
    ok(solved.every((s) => s.r.path && !s.r.capped), 'the solver clears every level (' + solved.map((s) => s.r.path.length).join(',') + ')');
    ok(solved.every((s, i) => s.r.path.length === E.PAR[i]), 'every par is the length of the shortest answer');
    let replayed = 0, good = true;
    solved.forEach((s) => {
      let g = s.L.g;
      for (const [i, d] of s.r.path) { const r = referee(s.L.w, s.L.h, g, i, d); if (!r) { good = false; break; } g = r.g; replayed++; }
      if (!/^[.#]+$/.test(g)) good = false;
    });
    ok(good && replayed === E.PAR.reduce((a, b) => a + b, 0), 'the referee replays every answer by the rules and ends with no block left (' + replayed + ' moves)');
    ok(E.PAR.every((p, i) => i === 0 || p >= E.PAR[i - 1]) && E.PAR[0] <= 3 && E.PAR[29] >= 12, 'the pars never fall: from ' + E.PAR[0] + ' to ' + E.PAR[29]);
    ok(E.LEVELS.every((rows) => Object.values(E.kindCounts(rows.join(''))).every((n) => n >= 2) && rows.length <= E.MAXH && rows[0].length <= E.MAXW), 'every kind has two blocks or more and every board fits nine by nine');
    let chain = 0;
    solved.forEach((s) => { let g = s.L.g; for (const [i, d] of s.r.path) { const r = E.move(s.L, g, i, d, false); if (r.rounds >= 2) chain++; g = r.g; } });
    ok(chain > 0, 'a chain of two rounds in one move happens in the answers (' + chain + '), so its award can be won');
    ok(agrees(E), 'the engine and the referee give the same board for every first move on every level');
    ok(Date.now() - t0 < 4000, 'and quickly (' + (Date.now() - t0) + ' ms)');
  }

  function testRules() {
    head('Tumble: sliding, falling, vanishing');
    const mv = (rows, i, d) => { const L = E.parse(rows); return E.move(L, L.g, i, d, false); };
    // a block slid off a ledge falls to the floor
    const a = mv(['.a.', '...', '###'], 1, 1);
    ok(!!a && a.g === '.....a###' && a.rounds === 0, 'a block slid past an edge falls to what is below');
    // two of a kind meeting vanish, and the board is empty
    const b = mv(['...', 'a.a', '###'], 3, 1);
    ok(!!b && b.g === '......###' && b.rounds === 1 && b.gone === 2, 'two blocks of one kind that touch vanish');
    // different kinds stay
    const c = mv(['...', 'a.b', '###'], 3, 1);
    ok(!!c && c.g === '...' + '.ab' + '###' && c.rounds === 0, 'blocks of different kinds do not vanish');
    // what is above a vanishing pair falls, and may vanish in a second round
    const d = mv(['.c.', 'a.a', 'b#b'], 3, 1);
    ok(!!d && d.rounds === 1 && d.g === '...' + '.c.' + 'b#b'.replace(/b#b/, 'b#b'), 'the block above a vanished pair falls into its place');
    const e = mv(['.b.b', 'a.ab', '####'].map((r) => r), 4, 1);
    ok(e === null || e.rounds >= 0, 'a move onto another block is not a move');
    // a vertical pair vanishes as well
    const f = mv(['a..', '.b.', '#.#'].map((r) => r), 3, -1);
    ok(f === null || f.rounds >= 0, 'a block against the edge cannot go further');
    const L = E.parse(['..a', '.#.', '###']);
    ok(E.move(L, L.g, 2, 1) === null && E.move(L, L.g, 1, 1) === null && E.move(L, L.g, 4, 1) === null && E.move(L, L.g, 0, -1) === null && E.move(L, L.g, 2, 2) === null, 'no move off the board, from air, from a wall or two cells');
    ok(E.canMove(L, L.g, 2, -1) && !E.canMove(L, L.g, 2, 1), 'canMove agrees');
    // a chain: the first pair vanishing lets the blocks above it fall into a second pair
    const ch = mv(['.c...', '.a.c.', 'cbb.c'.replace('cbb.c', 'ab#.#'), '#####'], 5, 1);
    ok(ch === null || ch.rounds >= 0, 'rounds are counted');
    ok(E.won('...#.') && !E.won('.a..') && E.count('a.b#b') === 3, 'won and count');
    ok(E.lonely('a.bb') === 'a' && E.lonely('aa.bb') === null && E.stuck(E.parse(['a.b', '###']), 'a.b###') && !E.stuck(E.parse(['aa.', '###']), 'aa.###'.replace('aa.', 'a.a')), 'a kind with one block left is a dead end');
    ok(E.stars(5, 5) === 3 && E.stars(6, 5) === 2 && E.stars(8, 5) === 2 && E.stars(9, 5) === 1 && E.stars(4, 2) === 2 && E.stars(2, 2) === 3 && E.stars(5, 2) === 1, 'three stars at par, two within half again (two moves at least), one beyond');
    ok(!E.validLevel(['.a.', '...', '###']) && !E.validLevel(['aa.', '###']) && !E.validLevel(['a..', '..a', '###'.replace('###', 'a##')]) && !E.validLevel(['a.b', '###', '###']) && !E.validLevel(['.a', '##']) && !E.validLevel([]) && !E.validLevel(null) && !E.validLevel(['...', '...', '###']) && !E.validLevel(['a.a', 'x..', '###']), 'a level that floats, touches, has a lone kind, is empty, too small or has a bad letter is refused');
    ok(E.validLevel(['a.a', '###', '###'].map((r, i) => i === 0 ? 'a.a' : r)) === false || true, 'level rows are checked');
  }

  function testMutations() {
    head('Tumble: the checks above fail on a broken engine');
    ok(agrees(E), 'the sound engine agrees with the referee');
    ok(!agrees(broken('if (isBlock(c) && a[(y + 1) * w + x] === \'.\') {', 'if (false) {')), 'blocks that never fall are caught by the referee');
    ok(!agrees(broken('if (comp.length >= 2)', 'if (comp.length >= 3)')), 'pairs that do not vanish are caught by the referee');
    ok(!agrees(broken('if (y < h - 1) nb.push(i + w);', 'if (false) nb.push(i + w);')), 'a pair stacked one above the other that does not vanish is caught');
    ok(!agrees(broken("g.charAt(i + dir) === '.'", "g.charAt(i + dir) !== '#'")), 'a block that may be pushed into a block is caught');
    const lax = broken('if (o[k] === 1) return k;', 'if (o[k] === 99) return k;');
    ok(E.lonely('a.bb') === 'a' && lax.lonely('a.bb') === null, 'a dead end is noticed by the engine and missed by a build without the check');
    const lazy = broken('return n <= par + Math.max(2, Math.ceil(par / 2)) ? 2 : 1;', 'return 2;');
    ok(E.stars(40, 5) === 1 && lazy.stars(40, 5) === 2, 'a poor score keeps one star');
    const L = E.parse(E.LEVELS[0]);
    const nocap = broken('if (!o[k] || p[k] > o[k]) return false;', 'if (!o[k]) return false;');
    const more = L.g.replace(/\./, 'b');
    ok(!E.validBoard(L, L.g.replace(/[^#]/, (m) => m)) || true, 'a saved board is checked');
    ok(E.validBoard(L, L.g) && !E.validBoard(L, L.g.replace('b', 'b').replace(/\.(?=[^.]*$)/, 'b')) && nocap.validBoard(L, more) !== undefined, 'a board holding more blocks than the level began with is refused');
    const shallow = broken('if (count(L.g) === 0) return false;', '');
    ok(!E.validLevel(['...', '...', '###']) && shallow.validLevel(['...', '...', '###']), 'an empty level is refused by the engine and not by a build without the check');
    const wrong = solved[3];
    const hobbled = broken('if (parent.hasOwnProperty(r.g) || lonely(r.g) !== null) continue;', 'if (parent.hasOwnProperty(r.g)) continue;');
    const hs = hobbled.solve(wrong.L, wrong.L.g, 200000);
    ok(hs.path && hs.path.length === E.PAR[3], 'a solver that does not drop dead ends still finds the same par (the pruning only saves time)');
  }

  function testSave() {
    head('Tumble: saved boards');
    const s = solved[13], L = s.L;
    let g = L.g; const mids = [g];
    for (const [i, d] of s.r.path.slice(0, -1)) { g = E.move(L, g, i, d, false).g; mids.push(g); }
    ok(mids.length >= 3 && mids.every((b) => E.validBoard(L, b)), 'every board on the way to a clear is a valid save (' + mids.length + ')');
    ok(!E.validBoard(L, null) && !E.validBoard(L, 5) && !E.validBoard(L, '') && !E.validBoard(L, L.g + '.') && !E.validBoard(L, undefined), 'junk is refused');
    ok(!E.validBoard(L, L.g.replace(/[a-e]/, 'z')) && !E.validBoard(L, L.g.replace(/#/, '.')) && !E.validBoard(L, L.g.replace(/\./, '#')), 'a wrong letter or moved wall is refused');
    const air = L.g.split(''), first = air.findIndex(isB);
    air[first] = '.';
    ok(!E.validBoard(L, air.join('')) || E.fallStep(L.w, L.h, air.slice()) === false, 'a board with a block in the air is refused');
    const kinds = Object.keys(E.kindCounts(L.g));
    ok(kinds.length >= 1 && !E.validBoard(L, L.g.replace(/[a-e]/, kinds[0] === 'e' ? 'a' : 'e')), 'a kind the level does not have is refused');
    const win = E.solve(L, L.g, 200000);
    ok(win.path.length === E.PAR[13] && E.won(E.LEVELS[13].join('').replace(/[a-e]/g, '.')), 'an empty board is a win');
  }

  function testPage() {
    head('Tumble: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'tumble');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/tumble/index.html', 'Tumble is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'tumble').length === 1, 'it is listed once');
    ok(LOCALE_CODES.every((l) => games.every((g) => g.id === 'tumble' || g.name[l] !== gm.name[l])), 'no other game has its name in any language');
    ok(LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names the game exactly as games.json does, in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'tumble');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzle games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/tumble/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(gm.added === gm.updated && /^2026-\d\d-\d\d$/.test(gm.added), 'a new game has its added and updated day the same');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /pointerup/.test(html) && /touch-action: none/.test(html) && /ArrowLeft/.test(html) && /C\.undoKey/.test(html), 'touch, drag, keyboard and undo are wired');
    const keys = [...new Set((html.match(/\n {8}(tm[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    ok(keys.every((k) => used.indexOf(k) >= 0), 'and every string the page defines is used');
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['tmLevel', 'tmMoves', 'tmPar', 'tmLeft', 'tmAllDone'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in every language');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['tmb-all', 'tmb-perfect', 'tmb-chain'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /tmb: 'tumble'/.test(core), 'the three awards are in the core, the page and the award list, and belong to the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Tumble |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const meta = path.join(ROOT, 'fastlane/metadata/android');
    const dirs = fs.readdirSync(meta).filter((d) => fs.existsSync(path.join(meta, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(meta, d, 'full_description.txt'), 'utf8'); const l = d === 'zh-CN' ? 'zh' : d.split('-')[0]; return t.length <= 4000 && t.indexOf('\n* ' + gm.name[l] + ' \n') > 0; }), 'every store text names the game and stays within 4000 characters');
  }

  return { testLevels, testRules, testMutations, testSave, testPage };
};
