'use strict';
// Tangram (#1629): seven pieces on a lattice of quarter cells, forty-five silhouettes of our own.
// The solvability group does not trust the answer stored with each level: it solves every
// shape again from its outline alone and plays that answer through the engine's own moves.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('tangram', 'TangramEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/tangram/index.html'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const shoelace = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  // a solver answer (kinds, not piece numbers) laid onto pieces 0 to 6 with setPiece
  function play(S, answer) {
    const used = {};
    for (const pl of answer) {
      const i = E.KINDS.findIndex((k, j) => k === pl.k && !used[j]);
      if (i < 0) return false;
      used[i] = 1;
      E.setPiece(S, i, pl.o, pl.x, pl.y);
    }
    return Object.keys(used).length === 7;
  }

  function testRules() {
    head('Tangram: the pieces, turns, mirrors and what counts as filled');
    ok(eq(E.KINDS, ['L', 'L', 'M', 'S', 'S', 'Q', 'P']), 'seven pieces: two large triangles, a medium one, two small ones, a square and a parallelogram');
    // each piece covers four quarters per unit of area, in all eight turns
    const areas = { L: 4, M: 2, S: 1, Q: 2, P: 2 };
    ok(Object.keys(areas).every((k) => E.SH[k].length === 8 && E.SH[k].every((s) => shoelace(s.pts) === areas[k] && s.q.length === 4 * areas[k])),
      'every piece in every turn covers exactly four quarters per unit of its area (4, 2, 1, 2, 2)');
    ok(E.KINDS.reduce((s, k) => s + E.SH[k][0].q.length, 0) === E.AREA && E.AREA === 64, 'the seven pieces cover 64 quarters, a 4 by 4 square');
    const uniq = (k) => E.SH[k].filter((s) => s.uniq).length;
    ok(uniq('L') === 4 && uniq('M') === 4 && uniq('S') === 4 && uniq('Q') === 1 && uniq('P') === 4, 'distinct lies: four for each triangle, one for the square, four for the parallelogram');
    // the parallelogram is the one piece a mirror changes
    const qs = (k, o) => E.SH[k][o].key;
    ok(qs('P', 0) !== qs('P', 4) && [0, 1, 2, 3].every((r) => E.SH.P.slice(0, 4).every((s) => s.key !== qs('P', 4 + r) || false)), 'a mirrored parallelogram is no turn of the plain one');
    ok(E.SH.S.slice(4).every((s) => E.SH.S.slice(0, 4).some((t) => t.key === s.key)), 'a mirrored triangle is one of its turns');
    let o = 0;
    for (let k = 0; k < 4; k++) o = E.turned(o, 'rot');
    ok(o === 0 && E.turned(E.turned(5, 'flip'), 'flip') === 5 && E.turned(0, 'rot') === 1, 'four quarter turns come back, two mirrors come back');
    // a turn is clockwise on screen: a flat large triangle pointing down turns to point left
    ok(eq(E.SH.L[1].pts.map((p) => p.join()).sort(), ['0,2', '2,0', '2,4'].sort()) || eq(E.SH.L[1].pts.map((p) => p.join()).sort(), ['0,0', '0,4', '2,2'].sort()), 'a quarter turn of the large triangle stands it on its side');
    // the tray: all seven start inside the board, under the shape, apart
    const S = E.newGame(0), L = E.level(0);
    const cnt = E.cover(S);
    ok(Object.keys(cnt).length === 64 && Object.values(cnt).every((c) => c === 1), 'the pieces start apart from each other');
    ok(S.p.every((p, i) => p[2] >= E.SIL_H && p[1] + E.shape(i, p[0]).w <= E.BW && p[2] + E.shape(i, p[0]).h <= E.BH), 'they start in the tray below the ten rows of the shape');
    ok(!E.solved(S, L) && E.filled(S, L) === 0, 'a new level is not solved and nothing is filled');
    // the stored answer fills the shape; one piece moved off it, or two on each other, does not
    const A = E.newGame(0);
    L.sol.forEach((p, i) => E.setPiece(A, i, p[0], p[1], p[2]));
    ok(E.solved(A, L) && E.filled(A, L) === 64, 'the answer of level 1 fills its shape');
    E.setPiece(A, 3, L.sol[3][0], L.sol[3][1] + 1, L.sol[3][2]);
    ok(!E.solved(A, L), 'one small triangle moved one cell: not solved');
    E.setPiece(A, 3, L.sol[4][0], L.sol[4][1], L.sol[4][2]);
    ok(!E.solved(A, L), 'both small triangles in one spot: not solved, though every piece is on the shape');
    ok(E.undo(A) === 3 && E.undo(A) === 3 && E.solved(A, L), 'undo puts the piece back and the shape is filled again');
    // a move clamps to the board and a move to the same spot is no move
    const B = E.newGame(0);
    ok(E.setPiece(B, 0, 0, -5, 99) && eq(B.p[0], [0, 0, E.BH - 2]) && !E.setPiece(B, 0, 0, 0, E.BH - 2) && B.moves === 1, 'a piece cannot leave the board; the same spot again is not a move');
    // a turn keeps the piece about where it was
    const C = E.newGame(0), before = C.p[6].slice();
    ok(E.turn(C, 6, 'rot') && C.p[6][0] === 1 && Math.abs(C.p[6][1] - before[1]) <= 2 && Math.abs(C.p[6][2] - before[2]) <= 2, 'a turn stays in place, about the middle of the piece');
    ok(E.turn(C, 6, 'flip') && C.p[6][0] === E.turned(1, 'flip'), 'a mirror changes the piece\'s lie');
    // a piece let go near its spot snaps onto the shape
    const D = E.newGame(0), s0 = L.sol[0];
    const at = E.snap(D, L, 0, s0[0], s0[1] + 0.4, s0[2] - 0.35);
    ok(eq(at, [s0[1], s0[2]]), 'a piece let go less than half a cell from its spot lands on it');
    ok(E.decode('') === null && E.decode('0'.repeat(20)) === null && E.decode('0'.repeat(21)) === null && E.decode('9' + E.LEVELS[0].slice(1)) === null, 'a broken level string is refused (wrong length, overlap, bad turn)');
    ok(E.stars({ hints: 0 }) === 3 && E.stars({ hints: 1 }) === 2 && E.stars({ hints: 2 }) === 2 && E.stars({ hints: 3 }) === 1, 'three stars without hints, two with one or two, one with more');
  }

  function testSolvable() {
    head('Tangram: every silhouette is solved again from its outline, by the real rules');
    const n = E.LEVELS.length;
    ok(n >= 40, 'at least forty silhouettes (' + n + ')');
    const sizes = [0, 1, 2].map((g) => E.GROUP.filter((x) => x === g).length);
    ok(sizes.every((c) => c >= 10) && E.GROUP.every((g, i) => i === 0 || g >= E.GROUP[i - 1]), 'three groups, easy to hard, in order, each of ten or more (' + sizes.join(', ') + ')');
    // no shape twice, not even turned or mirrored
    const canon = (L) => {
      const forms = [];
      for (let o = 0; o < 8; o++) {
        const pts = L.list.map((q) => {
          const c = q >> 2, x = c % E.BW, y = (c - x) / E.BW, cen = [[3, 1], [5, 3], [3, 5], [1, 3]][q & 3];
          let px = x * 6 + cen[0], py = y * 6 + cen[1];
          if (o & 4) px = -px;
          for (let r = 0; r < (o & 3); r++) { const t = px; px = -py; py = t; }
          return [px, py];
        });
        const mx = Math.min(...pts.map((p) => p[0])), my = Math.min(...pts.map((p) => p[1]));
        forms.push(pts.map((p) => (p[0] - mx) + ':' + (p[1] - my)).sort().join(' '));
      }
      return forms.sort()[0];
    };
    const seen = new Set(), bad = [], dull = [], counts = [];
    for (let lv = 0; lv < n; lv++) {
      const L = E.level(lv);
      if (!L || L.list.length !== 64) { bad.push(lv + ' (outline)'); continue; }
      seen.add(canon(L));
      // the outline alone: the solver gets the 64 quarters and nothing of the stored answer
      const r = E.solve(L.list.slice(), 10);
      counts.push(r.count);
      const S = E.newGame(lv);
      if (!r.first || !play(S, r.first) || !E.solved(S, L)) { bad.push(lv + 1); continue; }
      // and the stored answer is a real one too
      const A = E.newGame(lv);
      L.sol.forEach((p, i) => E.setPiece(A, i, p[0], p[1], p[2]));
      if (!E.solved(A, L)) bad.push(lv + 1 + ' (stored)');
      // the outline sits in the top ten rows, clear of the tray
      if (L.list.some((q) => (q >> 2) >= E.SIL_H * E.BW)) dull.push(lv + 1);
    }
    ok(bad.length === 0, 'every one of the ' + n + ' outlines is solved by search and the answer, played piece by piece, counts as solved' + (bad.length ? ' (failed: ' + bad.join(', ') + ')' : ''));
    ok(dull.length === 0, 'every outline stays in the ten rows above the tray' + (dull.length ? ' (' + dull.join(', ') + ')' : ''));
    ok(seen.size === n, 'no outline repeats, not even turned or mirrored (' + seen.size + ' distinct)');
    // hard ones have one or two answers, easy ones many: the grouping is measured, not guessed
    const by = (g) => counts.filter((c, i) => E.GROUP[i] === g);
    ok(by(0).every((c) => c >= 8) && by(1).every((c) => c >= 3 && c <= 9) && by(2).every((c) => c >= 1 && c <= 2),
      'easy shapes have eight or more answers, medium three to nine, hard one or two (' + [0, 1, 2].map((g) => Math.min(...by(g)) + '-' + Math.max(...by(g))).join(', ') + ')');
    // hints alone finish every level from the tray
    const stuck = [];
    for (let lv = 0; lv < n; lv++) {
      const S = E.newGame(lv), L = E.level(lv);
      let k = 0;
      while (!E.solved(S, L) && k++ < 14) E.applyHint(S, E.hint(S, L));
      if (!E.solved(S, L) || S.hints > 7) stuck.push(lv + 1);
    }
    ok(stuck.length === 0, 'seven hints at most fill every shape from the start' + (stuck.length ? ' (stuck: ' + stuck.join(', ') + ')' : ''));
    // and from a mess: pieces thrown anywhere, then hints until done
    const R = rng(1629), mess = [];
    for (let t = 0; t < 60; t++) {
      const lv = t % n, S = E.newGame(lv), L = E.level(lv);
      for (let i = 0; i < 7; i++) E.setPiece(S, i, Math.floor(R() * 8), Math.floor(R() * E.BW), Math.floor(R() * E.BH));
      let k = 0;
      while (!E.solved(S, L) && k++ < 30) if (!E.applyHint(S, E.hint(S, L))) break;
      if (!E.solved(S, L)) mess.push(lv + 1);
    }
    ok(mess.length === 0, 'hints also finish a shape from sixty random messes' + (mess.length ? ' (stuck: ' + mess.join(', ') + ')' : ''));
  }

  function testSave() {
    head('Tangram: a save is checked before it is trusted');
    const S = E.newGame(3);
    E.setPiece(S, 2, 3, 4, 5); E.turn(S, 6, 'flip');
    const back = JSON.parse(JSON.stringify(S));
    ok(E.valid(back) && eq(back, S), 'a game in progress survives a round trip through JSON');
    const L = E.level(3);
    E.level(3).sol.forEach((p, i) => E.setPiece(back, i, p[0], p[1], p[2]));
    ok(E.solved(back, L), 'a restored game plays on to the end');
    const broken = [
      null, 5, {}, Object.assign({}, S, { lv: E.LEVELS.length }), Object.assign({}, S, { lv: -1 }), Object.assign({}, S, { lv: 1.5 }),
      Object.assign({}, S, { p: S.p.slice(0, 6) }), Object.assign({}, S, { p: S.p.map((p, i) => i === 0 ? [0, 11, 0] : p) }),
      Object.assign({}, S, { p: S.p.map((p, i) => i === 1 ? [8, 0, 0] : p) }), Object.assign({}, S, { p: S.p.map((p, i) => i === 1 ? [0, 0.5, 0] : p) }),
      Object.assign({}, S, { hints: -1 }), Object.assign({}, S, { hist: 'x' }), Object.assign({}, S, { hist: [[9, 0, 0, 0]] }), Object.assign({}, S, { hist: [[0, 0, 13, 0]] })
    ];
    ok(broken.every((b) => !E.valid(b)), 'a damaged save is refused: level, pieces off the board, bad turns, counts and history (' + broken.length + ' cases)');
    ok(/E\.valid\(saved\.game\)/.test(html) && /ctx\.store\.set\('stars'/.test(html) && /cleanStars\(ctx\.store\.get\('stars'/.test(html), 'the page checks a save and keeps the stars per shape, cleaned on load');
  }

  function testPage() {
    head('Tangram: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'tangram');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/tangram/index.html', 'Tangram is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'tangram').length === 1, 'it is listed once');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'tangram');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    // an orange to amber accent, as the issue asked
    const [r, g, b] = rgb(gm.color), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    const hue = mx === r ? (((g - b) / d) % 6) * 60 : 0;
    ok(hue >= 20 && hue <= 50, 'the accent is in the orange to amber band (hue ' + hue.toFixed(0) + '°)');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/tangram/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('level'/.test(html), 'a tutorial, autosave, load and the last shape kept');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    // touch first: drag with pointer capture, a tap turns; keyboard second
    ok(/addEventListener\('pointerdown'/.test(html) && /setPointerCapture/.test(html) && /touch-action: none/.test(html) && /E\.snap\(/.test(html), 'pieces are dragged by pointer, captured, and snap when let go');
    ok(/E\.turn\(S, d\.i, 'rot'\)/.test(html) && /turnSel\('flip'\)/.test(html), 'a tap turns a piece and a button mirrors it');
    ok(/\^\[1-7\]\$/.test(html) && /ArrowLeft/.test(html) && /C\.keyIs\(e, 'r'\)/.test(html) && /C\.keyIs\(e, 'f'\)/.test(html) && /C\.undoKey\(e\)/.test(html), 'keyboard: 1 to 7 pick, arrows move, R turns, F flips, undo');
    ok(/ctx\.button\(\{ icon: 'refresh', label: C\.t\('restart'\)/.test(html), 'restart is a game bar button (#1558)');
    const keys = [...new Set((html.match(/\n {8}(tg[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['tgLevel', 'tgFilled'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'tgLevel and tgFilled keep their {n} in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['tg-win', 'tg-pure', 'tg-all'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /tg: 'tangram'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((p) => LOCALE_CODES.every((l) => new RegExp('[ {]' + p + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const list = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(list.indexOf('\n| ' + gm.name.en + ' | ') > 0 && list.indexOf('\n| ' + gm.name.fa + ' | ') > 0, 'GAMES.md has a row in both tables');
  }

  return { testRules, testSolvable, testSave, testPage };
};
