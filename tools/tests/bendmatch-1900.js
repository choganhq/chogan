'use strict';
// Bend Match (#1900): tile-connect. Two things must never fail: the rule that decides whether two tiles
// join (at most two bends, the free border counts), and the dealing, because a board that cannot be
// cleared is a lost evening. The generator hands back its own winning order; here it is replayed
// with the real rule, then a bot plays whole boards with the shuffles the game gives.
module.exports = function (T) {
  const { ok, head, LOCALE_CODES, fs, path, ROOT } = T;
  const html = fs.readFileSync(path.join(ROOT, 'www/games/bendmatch/index.html'), 'utf8');
  const E = new Function(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1] + '\nreturn BendMatchEngineFactory;')()();

  // a board from rows: '.' empty, a letter is a tile; same letter, same kind
  function board(rows) {
    const R = rows.length, C = rows[0].length;
    const cells = [];
    for (const row of rows) for (const ch of row) cells.push(ch === '.' ? -1 : ch.charCodeAt(0) - 97);
    return { R, C, cells };
  }
  const at = (B, r, c) => r * B.C + c;
  const turns = (p) => { let n = 0; for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c = p[i + 1]; if ((b.r - a.r) * (c.c - b.c) - (b.c - a.c) * (c.r - b.r) !== 0) n++; } return n; };

  function testBendMatchPathRule() {
    head('Bend Match: which tiles join');
    // no bend: same row, clear between; next-door tiles are the shortest case
    let B = board(['a.a', '...', '...']);
    ok(E.route(B.cells, B.R, B.C, at(B, 0, 0), at(B, 0, 2)).length === 2, 'two tiles in a clear line join with no bend');
    B = board(['aa', '..']);
    ok(E.route(B.cells, B.R, B.C, 0, 1) !== null, 'neighbours join');
    // a tile in between blocks the straight line, but the free border lets it go round: two bends
    B = board(['aba', 'bbb', '...']);
    let p = E.route(B.cells, B.R, B.C, at(B, 0, 0), at(B, 0, 2));
    ok(p && turns(p) === 2 && p.some((q) => q.r === -1), 'a blocked line goes round the outside with two bends');
    // one bend
    B = board(['a..', '...', '..a']);
    p = E.route(B.cells, B.R, B.C, 0, 8);
    ok(p && turns(p) === 1, 'an L joins with one bend');
    // two bends through the inside: a U round a wall of other tiles
    B = board(['a..', 'bb.', 'a..']);
    p = E.route(B.cells, B.R, B.C, at(B, 0, 0), at(B, 2, 0));
    ok(p && turns(p) === 2, 'a wall between two tiles of a column is passed with two bends');
    // the free border is what lets a corner tile reach its twin on a full board
    const full = board(['aba', 'cde', 'fgh']);
    ok(E.route(full.cells, full.R, full.C, at(full, 0, 0), at(full, 0, 2)) !== null, 'two tiles on the edge of a full board join round the outside');
    // while opposite corners of a full board would need three bends round the outside
    const corners = board(['ab', 'ba']);
    ok(E.route(corners.cells, corners.R, corners.C, 0, 3) === null && E.route(corners.cells, corners.R, corners.C, 1, 2) === null, 'diagonal tiles of a full 2x2 board do not join: that takes three bends');
    // an independent search to compare with: unit steps, at most two direction changes, the border free
    function indep(Bd, a, b) {
      const R = Bd.R, C = Bd.C, occ = (r, c) => r >= 0 && r < R && c >= 0 && c < C && Bd.cells[r * C + c] >= 0;
      const ar = Math.floor(a / C), ac = a % C, br = Math.floor(b / C), bc = b % C;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      // state: position, direction, bends used; depth-first over unit steps
      const seen = new Set();
      const go = (r, c, d, bends) => {
        if (r === br && c === bc) return true;
        const key = r + ',' + c + ',' + d + ',' + bends;
        if (seen.has(key)) return false; seen.add(key);
        for (let k = 0; k < 4; k++) {
          const nb = d === -1 ? 0 : (k === d ? 0 : (dirs[k][0] * dirs[d][0] + dirs[k][1] * dirs[d][1] === 0 ? 1 : 9));
          if (nb > 1 && d !== -1) continue;
          const nbends = bends + nb;
          if (nbends > 2) continue;
          const nr = r + dirs[k][0], nc = c + dirs[k][1];
          if (nr < -1 || nr > R || nc < -1 || nc > C) continue;
          if (occ(nr, nc) && !(nr === br && nc === bc)) continue;
          if (go(nr, nc, k, nbends)) return true;
        }
        return false;
      };
      return go(ar, ac, -1, 0);
    }
    // agree with the independent search on many random boards
    let agree = 0, total = 0, yes = 0, no = 0;
    let s = 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let t = 0; t < 400; t++) {
      const R = 4 + Math.floor(rnd() * 4), C = 4 + Math.floor(rnd() * 3), cells = [];
      for (let i = 0; i < R * C; i++) cells.push(rnd() < 0.6 ? 0 : -1);
      const a = Math.floor(rnd() * R * C), b = Math.floor(rnd() * R * C);
      if (a === b) continue;
      cells[a] = cells[b] = 0;
      const B2 = { R, C, cells };
      const mine = E.route(cells, R, C, a, b) !== null, theirs = indep(B2, a, b);
      total++; if (mine === theirs) agree++;
      if (theirs) yes++; else no++;
    }
    ok(total > 300 && yes > 30 && no > 30 && agree === total, 'the rule agrees with an independent search on ' + total + ' random boards (' + yes + ' joined, ' + no + ' not)');
    // never more than two bends, never through a tile
    let worst = 0, through = 0;
    for (let t = 0; t < 300; t++) {
      const R = 5, C = 5, cells = [];
      for (let i = 0; i < R * C; i++) cells.push(rnd() < 0.5 ? 0 : -1);
      const a = Math.floor(rnd() * 25), b = Math.floor(rnd() * 25);
      if (a === b) continue;
      cells[a] = cells[b] = 0;
      const q = E.route(cells, R, C, a, b);
      if (!q) continue;
      worst = Math.max(worst, turns(q));
      for (let i = 1; i < q.length - 1; i++) {
        // every unit step between the corners must be on empty squares
        const u = q[i - 1], v = q[i], dr = Math.sign(v.r - u.r), dc = Math.sign(v.c - u.c);
        for (let r = u.r + dr, c = u.c + dc; r !== v.r || c !== v.c; r += dr, c += dc) if (r >= 0 && r < R && c >= 0 && c < C && cells[r * C + c] >= 0) through++;
      }
    }
    ok(worst <= 2 && through === 0, 'a path has at most two bends and never crosses a tile (worst ' + worst + ')');
    // a tile walled in by others has no way out, even with the free border
    const pocket = board(['.....', '.ccc.', '.cac.', '.ccc.', '....a']);
    ok(E.route(pocket.cells, pocket.R, pocket.C, at(pocket, 2, 2), at(pocket, 4, 4)) === null, 'a tile walled in by others joins nothing');
  }

  // a board that needs exactly three bends: the two tiles sit in pockets whose only openings face away
  function testBendMatchThreeBends() {
    head('Bend Match: three bends are refused');
    // A ring of other tiles seals the board, so only the inside is open and the free border is of no use.
    const open = board([
      'cccccccc',
      'ca.....c',
      'c.cccc.c',
      'c.c..c.c',
      'ccc.cc.c',
      'c.....ac',
      'cccccccc'
    ]);
    ok(E.route(open.cells, open.R, open.C, at(open, 1, 1), at(open, 5, 6)).length === 3, 'sealed inside, along the top and down the side is two bends: it joins');
    const shut = board(open.cells.length ? [
      'cccccccc',
      'ca.....c',
      'c.cccc.c',
      'c.c..cdc',
      'ccc.cc.c',
      'c.....ac',
      'cccccccc'
    ] : []);
    // the column down to the twin is cut by a tile; the remaining way (down the middle and along the bottom) takes four turns
    ok(E.route(shut.cells, shut.R, shut.C, at(shut, 1, 1), at(shut, 5, 6)) === null, 'a way that needs more than two bends is refused');
    const three = board([
      'cccccc',
      'cabcdc',
      'c.c.cc',
      'c.c..c',
      'cc.c.c',
      'c..c.c',
      'ccccac'
    ]);
    // a(1,1) down to row 3 col 1? (2,1),(3,1) then (4,1) is c. The only open run is a zig-zag of three bends.
    ok(E.route(three.cells, three.R, three.C, at(three, 1, 1), at(three, 6, 4)) === null, 'a zig-zag of three bends is refused');
  }

  function levelSeeds(lv) { return lv < 5 ? 20 : (lv < 8 ? 10 : 6); }

  function testBendMatchDealing() {
    head('Bend Match: every board can be cleared');
    ok(E.LEVELS.length === 10 && E.LEVELS.every((L, i) => L.r * L.c % 2 === 0 && L.k >= 2 && L.k <= L.r * L.c / 2 && (i === 0 || L.r * L.c > E.LEVELS[i - 1].r * E.LEVELS[i - 1].c)), 'ten levels, each board bigger than the last, an even number of squares');
    let boards = 0, fell = 0, bad = 0, wrongCount = 0;
    for (let lv = 0; lv < E.LEVELS.length; lv++) {
      for (let s = 1; s <= levelSeeds(lv); s++) {
        const S = E.newBoard(lv, s * 7919 + lv);
        boards++;
        const L = E.LEVELS[lv];
        const count = {};
        for (const k of S.cells) if (k >= 0) count[k] = (count[k] || 0) + 1;
        if (S.left !== L.r * L.c || Object.keys(count).length !== L.k || Object.values(count).some((n) => n % 2)) wrongCount++;
        if (!S.plan) { fell++; continue; }
        // the witness replayed backwards, with the real rule, clears the board
        const c = S.cells.slice();
        for (let i = S.plan.length - 1; i >= 0; i--) {
          const [a, b] = S.plan[i];
          if (c[a] !== c[b] || c[a] < 0 || !E.route(c, S.R, S.C, a, b)) { bad++; break; }
          c[a] = c[b] = -1;
        }
        if (c.some((x) => x >= 0)) bad++;
      }
    }
    ok(boards >= 100 && bad === 0, boards + ' boards: each one clears when its own order is played with the real rule (' + bad + ' failed)');
    ok(wrongCount === 0, 'every board is full, has the level\'s number of kinds, and each kind comes in pairs');
    ok(fell <= boards * 0.02, 'the plain fallback layout is rare (' + fell + ' of ' + boards + ')');
    const A = E.newBoard(4, 99), B = E.newBoard(4, 99), C2 = E.newBoard(4, 100);
    ok(A.cells.join() === B.cells.join() && A.cells.join() !== C2.cells.join(), 'the same seed deals the same board, another seed another');
    const early = E.newBoard(0, 5);
    ok(E.moves(early).length >= 3, 'a board starts with several pairs to join');
  }

  function testBendMatchPlay() {
    head('Bend Match: a bot plays whole boards');
    let s = 4242; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let played = 0, stuck = 0, shuffled = 0, illegal = 0;
    for (let lv = 0; lv < E.LEVELS.length; lv++) {
      for (let g = 0; g < (lv < 6 ? 8 : 3); g++) {
        const S = E.newBoard(lv, 1000 + g * 31 + lv);
        let n = 0;
        while (S.left > 0 && n++ < 400) {
          const list = E.moves(S);
          if (!list.length) { E.shuffle(S); shuffled++; if (!E.moves(S).length) { stuck++; break; } continue; }
          const m = list[Math.floor(rnd() * list.length)];
          const before = S.left;
          if (!E.remove(S, m[0], m[1]) || S.left !== before - 2) { illegal++; break; }
          const res = E.settle(S);
          if (res === 'shuffled') shuffled++;
        }
        played++;
        if (S.left !== 0) stuck++;
      }
    }
    ok(played >= 60 && stuck === 0 && illegal === 0, played + ' boards played to the end by random legal moves, none stuck (' + stuck + '), none broken (' + illegal + ')');
    // a board with no pair to join is dealt again by settle, and what is dealt can be played
    const lock = { lv: 0, R: 2, C: 2, k: 2, rng: 5, cells: [0, 1, 1, 0], left: 4, hintsLeft: 3, hints: 0, shuffles: 0, played: 0, plan: null };
    ok(E.moves(lock).length === 0 && E.settle(lock) === 'shuffled' && E.moves(lock).length > 0 && lock.shuffles === 1, 'a board with no pair to join is dealt again, counted, and then has a move');
    ok(E.settle({ left: 0, cells: [] }) === 'done', 'an empty board is done');
    // a removal that is not a pair is refused and changes nothing
    const S = E.newBoard(1, 3), snap = S.cells.join();
    const kinds = {};
    S.cells.forEach((k, i) => (kinds[k] = kinds[k] || []).push(i));
    const diff = [kinds[0][0], kinds[1][0]];
    ok(E.remove(S, diff[0], diff[1]) === null && E.remove(S, 0, 0) === null && E.remove(S, -1, 3) === null && S.cells.join() === snap && S.left === 20, 'two different tiles, the same square twice, and a square off the board are all refused');
  }

  function testBendMatchHelp() {
    head('Bend Match: shuffle, hint, stars, saves');
    const S = E.newBoard(3, 11);
    for (let i = 0; i < 6; i++) { const m = E.moves(S)[0]; E.remove(S, m[0], m[1]); }
    const occupied = S.cells.map((k) => k >= 0);
    const kinds = S.cells.filter((k) => k >= 0).sort().join();
    for (let t = 0; t < 20; t++) {
      E.shuffle(S);
      const after = S.cells.map((k) => k >= 0);
      if (after.join() !== occupied.join() || S.cells.filter((k) => k >= 0).sort().join() !== kinds || !E.moves(S).length) { ok(false, 'a shuffle keeps the squares and the tiles and leaves a move'); break; }
    }
    ok(S.shuffles === 20, 'every shuffle is counted');
    // after any shuffle the rest can be cleared by the real rule
    const R = E.newBoard(5, 77);
    for (let i = 0; i < 8; i++) { const m = E.moves(R)[0]; E.remove(R, m[0], m[1]); }
    E.shuffle(R);
    ok(R.plan && (() => { const c = R.cells.slice(); for (let i = R.plan.length - 1; i >= 0; i--) { const [a, b] = R.plan[i]; if (!E.route(c, R.R, R.C, a, b)) return false; c[a] = c[b] = -1; } return c.every((x) => x < 0); })(), 'a shuffled board is a winnable one: its order clears it');
    // hints: three a level, then none; the hint is a real pair and never leaves a dead end
    const H = E.newBoard(2, 5);
    const h1 = E.hint(H), h2 = E.hint(H), h3 = E.hint(H), h4 = E.hint(H);
    ok(h1 && h2 && h3 && h4 === null && H.hints === 3 && H.hintsLeft === 0, 'three hints a level and then none');
    ok([h1, h2, h3].every((m) => H.cells[m[0]] === H.cells[m[1]] && E.route(H.cells, H.R, H.C, m[0], m[1])), 'each hint is a pair that really joins');
    let dead = 0;
    for (let g = 0; g < 20; g++) {
      const Q = E.newBoard(g % 6, 300 + g);
      while (Q.left > 2) {
        Q.hintsLeft = 3;
        const m = E.hint(Q);
        E.remove(Q, m[0], m[1]);
        if (Q.left > 0 && !E.moves(Q).length) { dead++; break; }
      }
    }
    ok(dead === 0, 'following the hints never ends on a board with no move');
    // stars
    const st = (h, s) => E.stars({ hints: h, shuffles: s });
    ok(st(0, 0) === 3 && st(1, 0) === 3 && st(1, 1) === 2 && st(3, 0) === 2 && st(2, 2) === 1 && st(3, 3) === 1, 'three stars for little help, one for a lot');
    // saves
    const P = E.newBoard(4, 8);
    for (let i = 0; i < 4; i++) { const m = E.moves(P)[0]; E.remove(P, m[0], m[1]); }
    E.hint(P);
    const snap = JSON.parse(JSON.stringify(E.snapshot(P)));
    const back = E.restore(snap);
    ok(back && back.cells.join() === P.cells.join() && back.left === P.left && back.hints === 1 && back.hintsLeft === 2 && back.rng === P.rng && back.played === 4, 'a half-played board comes back as it was');
    const forged = [
      null, {}, 'x', 5, Object.assign({}, snap, { lv: 99 }), Object.assign({}, snap, { lv: -1 }), Object.assign({}, snap, { c: snap.c.slice(1) }),
      Object.assign({}, snap, { c: 'z' + snap.c.slice(1) }), Object.assign({}, snap, { c: '!' + snap.c.slice(1) }), Object.assign({}, snap, { c: '.'.repeat(snap.c.length) }),
      Object.assign({}, snap, { hl: 9 }), Object.assign({}, snap, { hl: 0 }), Object.assign({}, snap, { hu: -1 }), Object.assign({}, snap, { sh: 'a' }),
      Object.assign({}, snap, { pl: 0 }), Object.assign({}, snap, { pl: 1.5 }), Object.assign({}, snap, { rg: -1 }), Object.assign({}, snap, { c: snap.c.replace(/[a-z]/, 'a').replace(/[a-z]/, 'b') })
    ];
    const bad = forged.filter((f) => E.restore(f) !== null).length;
    ok(forged.length >= 15 && bad === 0, 'a forged or broken save is refused (' + bad + ' of ' + forged.length + ' got through)');
  }

  function testBendMatchPage() {
    head('Bend Match: page, texts, colour, awards');
    const keys = [...new Set([...html.matchAll(/C\.t\('([a-zA-Z0-9]+)'/g)].map((m) => m[1]))];
    const own = [...html.matchAll(/^ {6}([a-zA-Z0-9]+): '/gm)].map((m) => m[1]);
    const names = [...new Set(own)];
    const thin = names.filter((k) => own.filter((x) => x === k).length !== LOCALE_CODES.length);
    ok(names.length >= 20 && !thin.length, 'each of the ' + names.length + ' texts is there in every language' + (thin.length ? ' (not: ' + thin.join(',') + ')' : ''));
    const core = ['hint', 'best', 'help', 'resetWarn', 'keyboard', 'tutorial', 'done'];
    const missing = keys.filter((k) => names.indexOf(k) < 0 && core.indexOf(k) < 0);
    ok(keys.length >= 15 && !missing.length, 'every text the page asks for exists' + (missing.length ? ' (missing: ' + missing.join(',') + ')' : ''));
    const coreSrc = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const clash = names.filter((k) => ['again', 'hint', 'hints', 'best', 'score', 'help', 'keyboard', 'tutorial', 'done', 'resetWarn', 'stars', 'restart', 'next', 'start'].indexOf(k) >= 0);
    ok(!clash.length, 'no text re-uses a core key');
    const code = html.replace(/^\s*\/\/.*$/gm, '');
    ok(!/\bsetInterval\b|performance\.now|localStorage|history\.pushState/.test(code), 'no ticking clock, no direct storage, no history tricks: a board only moves when the player does');
    ok(!/https?:\/\/(?!playchogan)/.test(code.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')), 'no network address in the page');
    // kinds are told apart without colour: nine shapes, six colours, a marker from the tenth kind on
    const shapes = [...html.matchAll(/^ {4}'(M[^']+)'/gm)].map((m) => m[1]);
    ok(shapes.length === 9 && new Set(shapes).size === 9 && E.LEVELS.every((L) => L.k <= 18), 'nine different shapes; the eighteen kinds of the last level differ by shape or by marker, not only by colour');

    const g = T.games().find((x) => x.id === 'bendmatch');
    ok(!!g && g.cat === 'puzzle' && g.people === 1 && g.added === g.updated && g.added === '2026-12-24', 'listed as a one-player puzzle');
    ok(!!g && LOCALE_CODES.every((l) => g.name[l] && g.summary[l]) && g.path === 'games/bendmatch/index.html' && fs.existsSync(path.join(ROOT, 'www', g.icon)), 'name, summary in every language, page and icon exist');
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (h) => {
      const [r, gg, b] = rgb(h).map(lin);
      const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const x = f((0.4124 * r + 0.3576 * gg + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * gg + 0.0722 * b), z = f((0.0193 * r + 0.1192 * gg + 0.9505 * b) / 1.08883);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const lum = (h) => { const [r, gg, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; };
    const others = T.games().filter((x) => x.id !== 'bendmatch');
    const near = others.filter((x) => { const a = lab(g.color), b = lab(x.color); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < (x.cat === g.cat ? 15 : 8); }).map((x) => x.id);
    ok(others.length > 50 && !near.length, 'the accent stands apart from the other games' + (near.length ? ' (too near: ' + near.join(',') + ')' : ''));
    ok(1.05 / (lum(g.color) + 0.05) >= 4.5, 'white text on the accent reads (4.5:1)');
    ok(new RegExp("accent: '" + g.color + "'").test(html), 'the page uses the menu colour');

    // awards: each id the page unlocks has a core row and a text in every language
    const ids = [...new Set([...html.matchAll(/unlock\('(bm-[a-z]+)'\)/g)].map((m) => m[1]))];
    const core2 = coreSrc, aw = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.length === 3 && ids.every((id) => core2.includes("{ id: '" + id + "'") && LOCALE_CODES.every((l) => new RegExp("\\{ id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(aw))), 'each of the three awards has a core row and a title and a line in every language');
    ok(/\bbm: 'bendmatch'/.test(core2), 'the award prefix points at the game');
    // the store text lists the game in all fourteen languages and fits
    const dirs = fs.readdirSync(path.join(ROOT, 'fastlane/metadata/android')).filter((d) => fs.existsSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt'), 'utf8'); const l = d === 'zh-CN' ? 'zh' : d.split('-')[0]; return t.length <= 4000 && t.indexOf('\n* ' + g.name[l] + ' ') > 0; }), 'the store text lists it in all 14 languages and fits 4000 characters');
    const gm = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(/\n\| Bend Match \|/.test(gm) && /\n\| جور سه‌خط \|/.test(gm), 'GAMES.md has a row in both tables');
  }

  return { testBendMatchPathRule, testBendMatchThreeBends, testBendMatchDealing, testBendMatchPlay, testBendMatchHelp, testBendMatchPage };
};
