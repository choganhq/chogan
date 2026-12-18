'use strict';
// #1696: Gem Cave. The engine is cut out of the page; every stored solution is replayed by
// the real rules, and a solver written here (not the one that made the levels) re-proves
// that the smaller caves cannot be finished in fewer moves than the par shown to the player.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testGemCave() {
    head('Gem Cave (#1696)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('gemcave', 'GemCaveEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/gemcave/index.html'), 'utf8');
    const core = T.awardCore();

    // a hand-made cave: rows as the level format writes them
    const cave = (rows) => {
      const n = rows.length, g = [];
      let pos = -1, left = 0;
      rows.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '@') { pos = r * n + c; ch = '.'; }
        if (ch === '*') left++;
        g.push(ch);
      }));
      return { n, g, pos, left, steps: 0 };
    };
    const text = (s) => { const out = []; for (let r = 0; r < s.n; r++) out.push(s.g.slice(r * s.n, r * s.n + s.n).map((ch, c) => (r * s.n + c === s.pos ? '@' : ch)).join('')); return out; };
    const cellOf = (s, r, c) => r * s.n + c;

    // ---- the levels
    ok(E.LEVELS === 15 && E.LV.length === 15, 'fifteen levels');
    let growOk = true, sizes = [];
    for (let l = 0; l < E.LEVELS; l++) { sizes.push(E.sizeOf(l)); growOk = growOk && E.sizeOf(l) >= (l ? E.sizeOf(l - 1) : 6) && E.sizeOf(l) - (l ? E.sizeOf(l - 1) : 6) <= 1; }
    ok(growOk && sizes[0] === 6 && sizes[14] === 9, 'caves grow slowly, never by more than one, from 6×6 to 9×9 (' + sizes.join(' ') + ')');
    let shape = true, atRest = true, parOk = true, distinct = true;
    const seen = new Set();
    for (let l = 0; l < E.LEVELS; l++) {
      const L = E.LV[l], n = L.rows.length, flat = L.rows.join('');
      shape = shape && L.rows.every((r) => r.length === n) && /^[#.:o*X@]+$/.test(flat) && (flat.match(/@/g) || []).length === 1 && (flat.match(/X/g) || []).length === 1 && (flat.match(/\*/g) || []).length >= 1 && (flat.match(/o/g) || []).length >= 1;
      const s = E.parse(l), before = E.key(s);
      E.settle(s);
      atRest = atRest && before === E.key(s);
      parOk = parOk && /^[URDL]+$/.test(L.sol) && L.sol.length >= 15;
      distinct = distinct && !seen.has(flat); seen.add(flat);
    }
    ok(shape, 'every level is square, uses only known cells, and has one miner, one exit, a gem and a boulder');
    ok(atRest, 'every level starts at rest: nothing is left hanging over air');
    ok(parOk && distinct, 'every level has a real solution and no two levels are the same');

    // every stored solution wins by the real rules in exactly its length
    let solved = 0, bad = '';
    for (let l = 0; l < E.LEVELS; l++) {
      const s = E.replay(l, E.LV[l].sol);
      if (s && E.won(s) && s.steps === E.parOf(l)) solved++; else bad += ' ' + l;
    }
    ok(solved === E.LEVELS, 'the stored solution of every level wins in exactly par moves (' + solved + '/15' + bad + ')');
    // ... and is not a walk that a prefix already finished
    let prefixFree = true;
    for (let l = 0; l < E.LEVELS; l++) { const sol = E.LV[l].sol; for (let k = 1; k < sol.length; k++) if (E.replay(l, sol.slice(0, k)) && E.won(E.replay(l, sol.slice(0, k)))) prefixFree = false; }
    ok(prefixFree, 'no shorter start of a solution already finishes the level');

    // an independent breadth-first solver: par is the true minimum on the smaller caves
    function minimum(l, cap) {
      const start = E.parse(l); E.settle(start);
      let frontier = [start], depth = 0, states = 0;
      const seenK = new Set([E.key(start)]);
      while (frontier.length && states < cap) {
        const next = [];
        depth++;
        for (const s of frontier) for (const d of E.DIRS) {
          const c = E.clone(s), ev = E.move(c, d);
          if (!ev.ok) continue;
          if (ev.win) return depth;
          const k = E.key(c);
          if (seenK.has(k)) continue;
          seenK.add(k); next.push(c); states++;
        }
        frontier = next;
      }
      return -1;
    }
    let proved = 0, minimal = true, tried = '';
    for (let l = 0; l < E.LEVELS; l++) {
      if (Date.now() - t0 > 12000) break;
      const m = minimum(l, 150000);
      if (m < 0) continue;
      proved++; tried += ' ' + l + ':' + m;
      if (m !== E.parOf(l)) minimal = false;
    }
    ok(proved >= 4 && minimal, 'a solver of its own finds exactly par on ' + proved + ' levels, so par is the true fewest moves (' + tried.trim() + ')');

    // ---- the rules, on small caves made by hand
    let s = cave(['....', '@o..', '..#.', '....']);
    let ev = E.move(s, 'R');
    ok(ev.ok && ev.push && s.g[cellOf(s, 1, 2)] === 'o' && s.g[cellOf(s, 1, 1)] === '.' && s.pos === cellOf(s, 1, 1) && Object.keys(ev.fell).length === 0, 'walking into a boulder pushes it one cell, into air');
    s = cave(['....', '@o..', '....', '....']);
    ev = E.move(s, 'R');
    ok(ev.ok && ev.push && s.g[cellOf(s, 3, 2)] === 'o' && s.g[cellOf(s, 1, 2)] === '.' && ev.fell[cellOf(s, 3, 2)] === 2, 'a pushed boulder with nothing under it falls to the floor and the two rows are reported');
    s = cave(['....', '@o:.', '....', '....']);
    let snap = JSON.stringify(s); ev = E.move(s, 'R');
    ok(!ev.ok && ev.why === 'boulder' && JSON.stringify(s) === snap, 'a boulder cannot be pushed into earth, and the refusal changes nothing');
    s = cave(['....', '.@..', '.o..', '....']);
    snap = JSON.stringify(s); ev = E.move(s, 'D');
    ok(!ev.ok && ev.why === 'boulder' && JSON.stringify(s) === snap, 'a boulder cannot be pushed down');
    s = cave(['.o..', '.@..', '....', '....']);
    snap = JSON.stringify(s); ev = E.move(s, 'U');
    ok(!ev.ok && ev.why === 'boulder' && JSON.stringify(s) === snap, 'a boulder cannot be pushed up');
    s = cave(['....', 'o@..', '....', '....']);
    ev = E.move(s, 'L');
    ok(!ev.ok && ev.why === 'boulder', 'a boulder against the edge cannot be pushed out of the cave');
    s = cave(['@#..', '....', '....', '....']);
    snap = JSON.stringify(s); ev = E.move(s, 'R');
    ok(!ev.ok && ev.why === 'rock' && JSON.stringify(s) === snap, 'rock is a wall');
    snap = JSON.stringify(s); ev = E.move(s, 'U');
    ok(!ev.ok && ev.why === 'edge' && JSON.stringify(s) === snap && !E.move(s, 'Z').ok, 'the edge of the cave and an unknown direction are refused');
    s = cave(['@:..', '....', '....', '....']);
    ev = E.move(s, 'R');
    ok(ev.ok && ev.dig && s.g[cellOf(s, 0, 1)] === '.' && s.pos === cellOf(s, 0, 1), 'walking into earth digs it and stands in the hole');
    s = cave(['@*..', '....', '....', '....']);
    ev = E.move(s, 'R');
    ok(ev.ok && ev.gem && s.left === 0 && s.g[cellOf(s, 0, 1)] === '.', 'walking onto a gem collects it');
    // gravity
    s = cave(['.*..', '....', '.:..', '@...']);
    let fell = E.settle(s);
    ok(s.g[cellOf(s, 1, 1)] === '*' && s.g[cellOf(s, 0, 1)] === '.' && fell[cellOf(s, 1, 1)] === 1, 'a gem falls until something holds it');
    s = cave(['.o..', '.o..', '....', '.#..']);
    fell = E.settle(s);
    ok(text(s)[2] === '.o..' && text(s)[1] === '.o..' && text(s)[0] === '....' && Object.keys(fell).length === 2, 'two boulders in a column fall together and stack');
    s = cave(['.o..', '....', '....', '.#..']);
    s.pos = cellOf(s, 2, 1);
    E.settle(s);
    ok(s.g[cellOf(s, 1, 1)] === 'o' && s.pos === cellOf(s, 2, 1), 'a boulder never falls onto the miner: it rests on his head');
    // digging out from under a boulder
    s = cave(['.o..', '.:..', '.@..', '....']);
    ev = E.move(s, 'U');
    ok(ev.ok && ev.dig && s.g[cellOf(s, 0, 1)] === 'o' && s.pos === cellOf(s, 1, 1), 'digging under a boulder leaves it hanging on the miner and moving on lets it fall');
    ev = E.move(s, 'D');
    ok(ev.ok && s.g[cellOf(s, 1, 1)] === 'o' && Object.keys(ev.fell).length === 1, 'stepping out from under a boulder drops it');
    // the exit
    s = cave(['@X..', '.*..', '....', '....']);
    snap = JSON.stringify(s); ev = E.move(s, 'R');
    ok(!ev.ok && ev.why === 'locked' && JSON.stringify(s) === snap, 'the exit stays shut while a gem is left');
    s = cave(['@X..', '....', '....', '....']);
    ev = E.move(s, 'R');
    ok(ev.ok && ev.win && E.won(s), 'the exit opens when every gem is in the bag');
    s = cave(['.*..', '.X..', '....', '@...']);
    s.pos = cellOf(s, 2, 1);
    E.settle(s);
    ok(s.g[cellOf(s, 0, 1)] === '*', 'the exit counts as solid: nothing falls through it');

    // random walks keep every promise: counts conserved, no cell holds two things, the cave is always at rest,
    // and the miner never ends inside rock or a boulder
    let walks = 0, conserved = true, rest = true, safe = true;
    const rand = rng(77);
    for (let l = 0; l < E.LEVELS; l++) for (let w = 0; w < 4; w++) {
      const st = E.parse(l); E.settle(st);
      const boulders0 = st.g.filter((c) => c === 'o').length, gems0 = st.g.filter((c) => c === '*').length;
      let moves = 0, taken = 0;
      for (let i = 0; i < 160 && moves < 160; i++) {
        const d = E.DIRS[Math.floor(rand() * 4)], ev2 = E.move(st, d);
        moves++;
        if (!ev2.ok) continue;
        taken++;
        if (ev2.win) break;
        const again = E.clone(st); E.settle(again);
        rest = rest && E.key(again) === E.key(st);
        conserved = conserved && st.g.filter((c) => c === 'o').length === boulders0 && st.g.filter((c) => c === '*').length === st.left && st.left <= gems0;
        const under = st.g[st.pos];
        safe = safe && (under === '.' || under === 'X');
      }
      walks++;
    }
    ok(walks === 60 && conserved && rest && safe, 'sixty random walks: boulders never vanish, the gem count matches the bag, everything rests, the miner is never buried');

    // ---- replaying a saved game
    const sol0 = E.LV[0].sol;
    ok(E.replay(0, '') && E.replay(0, '').steps === 0 && E.replay(0, sol0.slice(0, 3)).steps === 3, 'a saved game is the moves replayed from the picture');
    ok(E.replay(0, 'x') === null && E.replay(0, null) === null && E.replay(0, 5) === null && E.replay(0, 'UUUUUUUUUUUUUUUUUUUU') === null, 'a save with an illegal or foreign move is refused');
    ok(E.replay(0, sol0 + 'U') === null, 'a save that carries on after the exit is refused');
    ok(E.won(E.replay(0, sol0)) && !E.won(E.replay(0, sol0.slice(0, -1))), 'the replayed solution ends on the exit and not before');

    // ---- stars
    const par = 20;
    ok(E.stars(par, par) === 3 && E.stars(Math.ceil(par * E.STAR3_K), par) === 3 && E.stars(Math.ceil(par * E.STAR3_K) + 1, par) === 2 &&
      E.stars(Math.ceil(par * E.STAR2_K), par) === 2 && E.stars(Math.ceil(par * E.STAR2_K) + 1, par) === 1 && E.stars(9999, par) === 1, 'one star for getting out, two for a tidy way, three for a short one');

    // ---- progress
    let P = E.freshProg();
    ok(E.validProg(P) && !E.validProg({ best: [1] }) && !E.validProg(null) && !E.validProg({ best: new Array(15).fill(4) }) && !E.validProg({ best: new Array(15).fill(0.5) }) && E.unlocked(P) === 0 && !E.allCleared(P), 'a new journey opens the first level');
    P = E.progress(P, 0, 2);
    ok(P.best[0] === 2 && E.unlocked(P) === 1, 'finishing a level stores its stars and opens the next');
    P = E.progress(P, 0, 1);
    ok(P.best[0] === 2, 'stars never go down');
    let Q = P;
    for (let l = 0; l < E.LEVELS; l++) Q = E.progress(Q, l, 1);
    ok(E.allCleared(Q) && E.unlocked(Q) === E.LEVELS - 1 && P.best[1] === 0 && E.validProg(JSON.parse(JSON.stringify(Q))), 'all fifteen cleared completes the journey; the earlier value is untouched and survives storage');

    // ---- the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /E\.replay\(first, saved\.moves\)/.test(html) && /ctx\.store\.set\('prog', prog\)/.test(html) && /ctx\.clearSave\(\)/.test(html), 'the game saves as it goes, replays a save before resuming it, stores stars when the exit is reached and ends through the core');
    ok(/function showHelp/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /ArrowRight/.test(html) && /C\.ui\.arrowPad/.test(html) && /C\.undoKey/.test(html), 'a help, a first-visit tutorial, the arrows, the on-screen pad and undo');
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(help.length > 200 && !/segmented|\.switch\(/.test(help), 'the help holds no options');
    ok(/ch-fit/.test(html) && /ch-split/.test(html) && /ResizeObserver/.test(html) && /devicePixelRatio/.test(html), 'the board fills the screen through the core\'s fit classes');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/|Date\.now|new Date|setInterval|performance\.now/.test(html), 'no direct storage, history entries, outside resources or own clock');
    ok(/C\.onPause/.test(html) && /C\.onResume/.test(html), 'the game pauses and resumes with the app');
    ok(!/\binset:/.test(html), 'no inset shorthand for the old WebView');
    ok(/ctx\.button\(\{ icon: 'undo'/.test(html) && /pointerdown/.test(html) && /pointerup/.test(html), 'undo is on the bar and a swipe or tap walks the miner');

    const ids = ['gcv-win', 'gcv-stars3', 'gcv-clean', 'gcv-journey'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /gcv: 'gemcave'/.test(core),
      'the four awards exist once and are unlocked by the page');
    const awards = fs.readFileSync(path.join(T.ROOT, 'www/lib/awards.js'), 'utf8');
    ok(ids.every((id) => awards.split("id: '" + id + "'").length === 2 && LOCALE_CODES.every((l) => new RegExp("id: '" + id + "'[^\\n]*[ ,]" + l + ": '[^']+'[^\\n]*[ ,]d" + l + ": '[^']+'").test(awards))), 'each award has its title and text in every language');
    const titleOf = (id) => { const m = awards.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (awards.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/ en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    // strings: all languages, the same keys, none borrowed from the core
    const strBlock = (html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/) || ['', ''])[1];
    const blocks = strBlock.split(/\n {6}(?=[a-z]{2}: \{)/).map((x) => x.trim()).map((x) => [x.slice(0, 2), (x.match(/^ {8}([A-Za-z0-9]+): /gm) || []).map((k) => k.trim().slice(0, -1))]);
    const en = (blocks.find((x) => x[0] === 'en') || ['', []])[1];
    ok(blocks.length === LOCALE_CODES.length && en.length >= 25 && blocks.every((x) => LOCALE_CODES.indexOf(x[0]) >= 0 && x[1].length === en.length && en.every((k) => x[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(en.length > 0 && en.every((k) => /^gc[A-Z][A-Za-z0-9]*$/.test(k)) && !en.some((k) => coreKeys.indexOf(k) >= 0), 'every string key is the game\'s own (gc…), none reuses a core key');
    const used = (html.match(/C\.t\('(gc[A-Z][A-Za-z0-9]*)'/g) || []).map((x) => x.slice(5, -1));
    ok(used.length > 20 && used.every((k) => en.indexOf(k) >= 0), 'every literal C.t key the page uses exists (' + used.length + ' uses)');
    ok(en.every((k) => used.indexOf(k) >= 0), 'every string the page defines is used (' + en.filter((k) => used.indexOf(k) < 0).join(' ') + ')');
    ok(!/\{[a-z]+\}/.test(strBlock.replace(/\{n\}/g, '')), 'strings carry only the placeholder the page fills');

    const gamesJson = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = gamesJson.find((g) => g.id === 'gemcave');
    ok(!!gm && gm.people === 1 && gm.cat === 'puzzle' && gamesJson.filter((g) => g.id === 'gemcave').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under puzzles, for one person, named in every language');
    ok(!!gm && LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names itself as the catalogue does');
    ok(!!gm && LOCALE_CODES.every((l) => gamesJson.filter((g) => g.name[l] === gm.name[l]).length === 1), 'no other game has its name in any language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/gemcave/icon.svg'), 'utf8');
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
    const dE = (p, q) => { const P1 = lab(p), Q1 = lab(q); return Math.hypot(P1[0] - Q1[0], P1[1] - Q1[1], P1[2] - Q1[2]); };
    const others = gamesJson.filter((g) => g.id !== 'gemcave');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const same = nearest(others.filter((g) => g.cat === 'puzzle')), any = nearest(others);
    ok(!!same && same[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent stands apart (puzzles: ' + same[0] + ' ' + same[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 30000, 'the Gem Cave tests finish in under 30 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testGemCave };
};
