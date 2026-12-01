'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  // #1364: Pairs had only free tables and the daily; a player asked for an optional ladder of
  // levels with stars by moves and a flip-back time that shortens as the levels climb.
  function testPairsLevels() {
    head('Pairs: Levels mode (#1364)');
    const E = loadEngine('pairs', 'PairsEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/pairs/index.html'), 'utf8');
    const L = E.LEVELS || [];
    ok(L.length >= 8 && L.length <= 20, 'the ladder is bounded, so the mode can be finished (' + L.length + ' levels)');
    ok(L.length > 0 && L.every((lv) => E.SIZES && E.SIZES[lv.n] && lv.miss >= 300 && lv.miss <= 900), 'every level deals a known table size and turns a miss back within 0.3–0.9 s');
    ok(L.length > 0 && L[0].n === 16 && L[0].miss === 900, 'level 1 plays like free play on 4×4 (900 ms)');
    let rising = L.length > 0;
    for (let i = 1; i < L.length; i++) if (L[i].n < L[i - 1].n || L[i].miss > L[i - 1].miss) rising = false;
    ok(rising && L.length > 0 && L[L.length - 1].n === 36 && L[L.length - 1].miss < L[0].miss, 'tables only grow and the flip-back only shortens up the ladder');

    // stars by moves: 3, 2, else 1; a finished level always earns one
    ok(typeof E.starsFor === 'function' && E.starsFor(16, 14) === 3 && E.starsFor(16, 15) === 2 && E.starsFor(16, 18) === 2 && E.starsFor(16, 19) === 1 && E.starsFor(16, 400) === 1,
      '4×4 stars: 14 moves or fewer is 3, up to 18 is 2, more is 1');
    ok(typeof E.starCuts === 'function' && E.starCuts(24).join() === '21,27' && E.starCuts(36).join() === '32,41', 'star cuts scale with the table (4×6: 21/27, 6×6: 32/41)');

    // a perfect memory always earns three stars, so the top star is never denied by bad luck;
    // a player with no memory at all almost never does, so the stars measure memory
    const rng = (seed) => { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };
    function perfect(n, seed) {
      const P = E.make(n, rng(seed)); const known = {}; let next = 0, guard = 0;
      while (!P.done && guard++ < 300) {
        let pair = null;
        for (const k in known) if (known[k].length === 2) { pair = known[k]; delete known[k]; break; }
        if (pair) { E.flip(P, pair[0]); E.flip(P, pair[1]); continue; }
        while (P.seen[next]) next++;
        const f = next++; E.flip(P, f);
        const k1 = P.cards[f];
        if (known[k1] && known[k1].length === 1) { E.flip(P, known[k1][0]); delete known[k1]; continue; }
        while (P.seen[next]) next++;
        const s2 = next++;
        if (E.flip(P, s2) === 'miss') { (known[k1] = known[k1] || []).push(f); (known[P.cards[s2]] = known[P.cards[s2]] || []).push(s2); }
      }
      return P;
    }
    function forgetful(n, seed) {
      const P = E.make(n, rng(seed)), r = rng(seed * 7 + 1); let guard = 0;
      while (!P.done && guard++ < 5000) {
        const down = []; for (let i = 0; i < n; i++) if (!P.found[i] && P.open.indexOf(i) < 0) down.push(i);
        E.flip(P, down[Math.floor(r() * down.length)]);
      }
      return P;
    }
    for (const n of E.ORDER) {
      let three = 0, two = 0, games = 0, lucky = 0, done = 0;
      for (let g = 0; g < 120; g++) {
        const P = perfect(n, 5000 + g), Q = forgetful(n, 9000 + g);
        if (P.done && Q.done) done++;
        games++;
        const s = typeof E.starsFor === 'function' ? E.starsFor(n, P.moves) : 0;
        if (s === 3) three++; if (s >= 2) two++;
        if (typeof E.starsFor === 'function' && E.starsFor(n, Q.moves) === 3) lucky++;
      }
      ok(games === 120 && done === 120, n + ' cards: every simulated game finished');
      ok(three === games, n + ' cards: a perfect memory gets three stars in every game (' + three + '/' + games + ')');
      ok(two === games, n + ' cards: a perfect memory always gets at least two stars (' + two + '/' + games + ')');
      ok(lucky / games <= 0.05, n + ' cards: a player with no memory gets three stars in ' + lucky + '/' + games + ' games');
    }

    // the saved ladder
    ok(typeof E.ladder === 'function', 'the engine reads the saved ladder');
    const fresh = typeof E.ladder === 'function' ? E.ladder(null) : {};
    ok(fresh.v === E.LADDER_V && fresh.open === 1 && Object.keys(fresh.stars || {}).length === 0, 'a new player has level 1 open and no stars');
    const junk = ['x', 5, [], { v: 'a' }, { v: 1, open: 99, stars: { 1: 3, 2: 9, 30: 3, '-1': 2, 2.5: 2, x: 1 } }].map((r) => E.ladder(r));
    ok(junk.slice(0, 4).every((P) => P.open === 1 && !Object.keys(P.stars).length), 'an unreadable saved ladder starts fresh instead of throwing');
    ok(junk[4].open === L.length && JSON.stringify(junk[4].stars) === '{"1":3}', 'out-of-range levels and star counts are dropped, open is capped at the last level');
    const healed = E.ladder({ v: 1, open: 1, stars: { 4: 2 } });
    ok(healed.open === 5, 'a level with stars always has the next one open (' + healed.open + ')');

    const P = E.ladder(null);
    let r = E.levelDone(P, 1, 2);
    ok(P.open === 2 && P.stars['1'] === 2 && r.opened === 2 && r.better, 'finishing level 1 keeps its stars and opens level 2');
    r = E.levelDone(P, 1, 1);
    ok(P.stars['1'] === 2 && P.open === 2 && !r.opened && !r.better, 'a worse replay keeps the best stars and opens nothing');
    r = E.levelDone(P, 1, 3);
    ok(P.stars['1'] === 3 && r.better && r.had === 2, 'a better replay raises the stars');
    ok(E.nextLevel(P, 1) === 2 && E.nextLevel(P, 2) === 2, 'Next goes to the level after, never past the open one');
    for (let i = 2; i <= L.length; i++) E.levelDone(P, i, 1);
    ok(P.open === L.length && E.nextLevel(P, L.length) === L.length, 'the last level opens nothing past the ladder');
    ok(E.totalStars(P) === 3 + (L.length - 1), 'total stars adds the best of each level (' + E.totalStars(P) + ')');
    ok(JSON.stringify(E.ladder(JSON.parse(JSON.stringify(P)))) === JSON.stringify(P), 'the ladder survives a save and load unchanged');

    // the page
    ok(/items\.push\(\{ value: LV, label: C\.t\('lvMode'\) \}\)/.test(html), 'Levels sits beside the sizes in the size choice');
    ok(/ctx\.store\.get\('levels', null\)/.test(html) && /ctx\.store\.set\('levels', ladder\)/.test(html), 'the ladder is saved under its own key');
    ok(/S\.level \? E\.LEVELS\[S\.level - 1\]\.miss : MISS_MS/.test(html), 'a missed pair turns back after the level\'s own time');
    ok(/!S\.level && C\.stats\.getBest/.test(html) && /if \(level\) \{[^]*?\} else if \(S\.daily\) \{/.test(html), 'a level neither shows nor changes free play\'s best');
    ok(/stars: level \? stars : undefined/.test(html), 'the result shows the level\'s stars');
    ok(/level: S\.level \|\| null/.test(html) && /S\.level = sl && E\.LEVELS\[sl - 1\]\.n === S\.n \? sl : null/.test(html), 'a level in progress is saved and resumed as that level');
    ok(/newGame\(E\.DAILY_SIZE, dailyDate\)/.test(html) && /function showLevels\(\) \{\n    if \(!S \|\| S\.daily \|\| busy\) return;/.test(html), 'the daily stays a 4×6 table with no level list');
    ok(/C\.keyIs\(e, 'l'\) && S\.level/.test(html), 'L opens the level list from the keyboard');
    ok(/text: C\.t\('lvRules'\)/.test(html), 'help explains the levels');

    const block = (c) => (new RegExp('\\n      ' + c + ': \\{\\n([^]*?)\\n      \\}').exec(html) || ['', ''])[1];
    const keys = ['lvMode', 'lvN', 'lvChoose', 'lvNext', 'lvGoal', 'lvLocked', 'lvStarsN', 'lvOpened', 'lvRules'];
    const found = LOCALE_CODES.filter((c) => keys.every((k) => new RegExp('\\b' + k + ": '[^']+'").test(block(c))));
    ok(LOCALE_CODES.length > 0 && found.length === LOCALE_CODES.length, 'every Levels string in every language (' + found.length + '/' + LOCALE_CODES.length + ')');
    const holes = LOCALE_CODES.filter((c) => {
      const b = block(c);
      const v = (k) => (new RegExp('\\b' + k + ": '([^']+)'").exec(b) || ['', ''])[1];
      return !/\{n\}/.test(v('lvN')) || !/\{n\}/.test(v('lvGoal')) || !/\{s\}/.test(v('lvGoal')) || !/\{n\}/.test(v('lvStarsN')) || !/\{m\}/.test(v('lvStarsN')) || !/\{n\}/.test(v('lvOpened'));
    });
    ok(!holes.length, 'every translation keeps its {n}, {s} and {m} slots' + (holes.length ? ' (' + holes.join(', ') + ')' : ''));
  }
  return { testPairsLevels };
};
