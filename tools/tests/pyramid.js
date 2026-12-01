'use strict';
// #1365: Pyramid solitaire, pairs of free cards that add up to 13
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, LOCALE_CODES } = T;
  function testPyramid() {
    head('Pyramid (#1365)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('pyramid', 'PyramidEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/pyramid/index.html'), 'utf8');
    const core = fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8');
    const rng = T.rng;
    // a card is rank * 4 + suit, rank 0 the ace
    const card = (rank, suit) => (rank - 1) * 4 + (suit || 0);

    // the deal
    const S = E.deal(rng(1365), 3);
    const all = S.py.concat(S.stock).slice().sort((a, b) => a - b);
    ok(S.py.length === 28 && S.stock.length === 24 && S.waste.length === 0 && all.every((c, i) => c === i),
      'a deal is all 52 cards: 28 in the pyramid, 24 in the stock, none lost or doubled');
    ok(E.deal(rng(5), 3).py.join() === E.deal(rng(5), 3).py.join() && E.deal(rng(5), 3).py.join() !== E.deal(rng(6), 3).py.join(),
      'the same seed deals the same cards, another seed others');
    ok(E.deal(rng(1), 0).passes === 0 && E.deal(rng(1), 3).passes === 3 && E.deal(rng(1), 1).passes === 3 && E.deal(rng(1), 'x').passes === 3,
      'three passes or no limit; anything else falls back to three');
    ok(E.rowOf(0) === 0 && E.rowOf(1) === 1 && E.rowOf(2) === 1 && E.rowOf(27) === 6 && E.colOf(27) === 6 && E.colOf(21) === 0 &&
      E.KIDS[0].join() === '1,2' && E.KIDS[4].join() === '7,8' && E.KIDS[21] === null,
      'seven rows; card (r, i) is covered by (r + 1, i) and (r + 1, i + 1)');
    ok(E.free(S).length === 7 && E.free(S).every((i) => i >= 21) && !E.exposed(S, 0) && E.cardAt(S, 0) === -1,
      'at the start only the seven cards of the bottom row are free');
    ok(E.value(card(1)) === 1 && E.value(card(11, 2)) === 11 && E.value(card(12, 3)) === 12 && E.value(card(13, 1)) === 13,
      'an ace is 1, a jack 11, a queen 12, a king 13');

    // the rules, on a hand-made position; the other cards keep the deal's order
    const build = (fixed) => {
      const X = E.deal(rng(2), 3), used = new Set(Object.values(fixed));
      const pool = X.py.concat(X.stock).filter((c) => !used.has(c));
      X.py = []; for (let i = 0; i < 28; i++) X.py.push(i in fixed ? fixed[i] : pool.shift());
      X.stock = pool;
      return X;
    };
    const P = build({ 21: card(10), 22: card(3), 23: card(13), 24: card(12), 25: card(1), 26: card(6), 27: card(6, 1), 15: card(7), 16: card(2) });
    ok(P.py.length === 28 && P.stock.length === 24 && E.validState(P), 'the hand-made position still holds 52 cards and is a valid save');
    ok(E.canPair(P, 21, 22) && E.canPair(P, 24, 25) && !E.canPair(P, 26, 27) && !E.canPair(P, 21, 21) && !E.canPair(P, 22, 15),
      'two free cards pair when they add up to 13, never a card with itself or with a covered card');
    ok(E.canKing(P, 23) && !E.canKing(P, 24), 'a king goes on its own');
    ok(!E.play(P, { t: 'pair', a: 21, b: 26 }) && E.play(P, { t: 'pair', a: 21, b: 22 }) && P.gone[21] && P.gone[22] && E.exposed(P, 15) && !E.exposed(P, 16),
      'a wrong pair is refused; a right one goes and frees the card it covered');
    ok(E.play(P, { t: 'king', a: 23 }) && E.exposed(P, 16) && E.canPair(P, 15, 16) === false && E.cleared(P) === 3,
      'taking a king frees what it covered');
    const top = P.stock[P.stock.length - 1];
    ok(E.play(P, { t: 'draw' }) && E.cardAt(P, 'w') === top && P.stock.length === 23, 'a draw turns the top of the stock onto the waste');
    for (let i = 0; i < 23; i++) E.play(P, { t: 'draw' });
    ok(!E.canDraw(P) && E.canRecycle(P) && E.play(P, { t: 'recycle' }) && P.pass === 2 && P.stock[P.stock.length - 1] === top && !P.waste.length,
      'an empty stock turns the waste back over, in the same order, as the next pass');
    for (let i = 0; i < 24; i++) E.play(P, { t: 'draw' });
    E.play(P, { t: 'recycle' });
    for (let i = 0; i < 24; i++) E.play(P, { t: 'draw' });
    ok(P.pass === 3 && !E.canRecycle(P) && !E.play(P, { t: 'recycle' }), 'with three passes the waste is not turned a third time');
    const U = E.deal(rng(2), 0);
    U.stock = U.stock.slice(0, 1);
    U.py = U.py.slice(); const left = new Set(U.py.concat(U.stock));
    ok(U.passes === 0 && E.play(U, { t: 'draw' }) && E.play(U, { t: 'recycle' }) && E.play(U, { t: 'draw' }) && E.play(U, { t: 'recycle' }) && U.pass === 3 && left.size === 29,
      'with no limit the waste turns over as often as wanted');

    // undo puts back exactly what was taken
    const R = E.deal(rng(77), 3), fresh = JSON.stringify(R);
    let played = 0;
    for (let k = 0; k < 120; k++) {
      const m = E.moves(R);
      if (!m.length) break;
      E.play(R, m[(k * 7) % m.length]); played++;
    }
    const mid = JSON.parse(JSON.stringify(R));
    ok(played > 20 && E.validState(mid), 'a game in the middle is a valid save (' + played + ' moves)');
    while (E.undo(R));
    const back = JSON.parse(fresh);
    ok(R.py.join() === back.py.join() && R.stock.join() === back.stock.join() && !R.waste.length && R.pass === 1 && E.cleared(R) === 0 && R.undos === played,
      'undoing every move gives back the fresh deal, and each undo is counted');
    const pairW = (() => {
      const X = E.deal(rng(3), 3);
      for (let k = 0; k < 60; k++) {
        const m = E.moves(X).find((x) => x.t === 'pair' && (x.a === 'w' || x.b === 'w'));
        if (m) { const w = E.cardAt(X, 'w'); E.play(X, m); const gone = E.cardAt(X, 'w') !== w; E.undo(X); return gone && E.cardAt(X, 'w') === w; }
        E.play(X, E.moves(X).find((x) => x.t === 'draw' || x.t === 'recycle') || E.moves(X)[0]);
      }
      return null;
    })();
    ok(pairW === true, 'a pair with the waste card takes it off the waste, and undo puts it back on top');

    // saves
    const early = E.deal(rng(78), 3);
    for (let k = 0; k < 6; k++) E.play(early, E.moves(early)[0]);
    E.play(early, { t: 'draw' }); E.play(early, { t: 'draw' });
    ok(early.stock.length > 0 && early.waste.length > 0 && E.validState(early), 'an early game with cards in the stock and the waste is a valid save');
    const edit = (from, f) => { const x = JSON.parse(JSON.stringify(from)); f(x); return x; };
    const bad = [null, {}, edit(mid, (x) => { x.py[0] = x.py[1]; }), edit(early, (x) => { x.stock.pop(); }), edit(mid, (x) => { x.waste.pop(); }), edit(mid, (x) => { x.passes = 2; }),
      edit(mid, (x) => { x.gone[0] = 1; }), edit(mid, (x) => { x.pass = 9; }), edit(mid, (x) => { x.hist.push({ t: 'fly' }); }),
      edit(early, (x) => { x.waste.push(x.stock.pop()); }), edit(early, (x) => { x.hist.pop(); })];
    ok(bad.every((x) => !E.validState(x)), 'an edited save is refused (cards, passes, a covered card gone, the pass count, the history)');
    ok(E.validState(JSON.parse(fresh)) && E.validState(E.deal(rng(8), 0)), 'a fresh deal is a valid save, with either pass rule');

    // the end: a dead position is seen as lost, a live one is not
    const D = E.deal(rng(4), 3);
    ok(!E.hopeless(D) && !E.stuck(D), 'a fresh deal is not over');
    // the free bottom row is 5s and 2s, which pair only with an 8 or a jack; every king, 8 and jack
    // lies buried higher up, so the stock holds nothing that can ever be taken away
    const keep = [card(5, 0), card(2, 0), card(2, 1), card(2, 2), card(2, 3), card(5, 1), card(5, 2)];
    const live = (c) => [8, 11, 13].indexOf(E.value(c)) >= 0;
    const rest2 = []; for (let c = 0; c < 52; c++) if (keep.indexOf(c) < 0) rest2.push(c);
    const buried = rest2.filter(live), plain = rest2.filter((c) => !live(c));
    const mk = (passes) => { const X = E.deal(rng(4), passes); X.py = buried.concat(plain.slice(0, 21 - buried.length), keep); X.stock = plain.slice(21 - buried.length); return X; };
    const H = mk(3);
    ok(buried.length === 12 && H.py.length === 28 && H.stock.length === 24 && E.validState(H), 'a hand-made dead deal: kings, 8s and jacks all buried, 52 cards');
    ok(E.hopeless(H) && !E.stuck(H), 'a deal is seen as lost as soon as nothing left to come can pair, before the stock runs out');
    const J = mk(3); const jack = J.py.findIndex((c) => E.value(c) === 11); const swap = J.stock[0]; J.stock[0] = J.py[jack]; J.py[jack] = swap;
    ok(!E.hopeless(J) && E.validState(J), 'while a partner is still to come from the stock, the deal is not lost');
    while (E.canDraw(H) || E.canRecycle(H)) E.play(H, E.canDraw(H) ? { t: 'draw' } : { t: 'recycle' });
    ok(H.pass === 3 && E.stuck(H) && E.hopeless(H), 'after the last pass the deal is stuck as well');
    const K = mk(0);
    ok(K.passes === 0 && E.hopeless(K) && !E.stuck(K), 'with no pass limit, hopeless ends a dead deal that stuck never would');
    const L = mk(0); const jk = L.py.findIndex((c) => E.value(c) === 11); const sw = L.stock[3]; L.stock[3] = L.py[jk]; L.py[jk] = sw;
    for (let k = 0; k < 24; k++) E.play(L, { t: 'draw' });
    ok(!E.hopeless(L) && E.hopeless(Object.assign(E.clone(L), { passes: 3, pass: 3 })),
      'a partner under the top of the waste still counts while a pass is left, and not after the last one');
    ok(/E\.hopeless\(S\)/.test(html), 'the page ends a deal by hopeless, not only by stuck');

    // the solver: what it says it won, the moves really win
    let solved = 0, replayed = 0;
    for (let s = 0; s < 12; s++) {
      const X = E.deal(rng(9000 + s), 3), r = E.solve(X, E.SOLVE_LIMIT);
      if (!r.solved) continue;
      solved++;
      const Y = E.deal(rng(9000 + s), 3);
      if (r.path.every((m) => E.play(Y, m)) && E.won(Y)) replayed++;
    }
    ok(solved >= 3 && replayed === solved, 'every deal the solver wins is won by replaying its moves (' + replayed + '/' + solved + ')');

    // the daily deal: the same for everyone, and proven winnable
    const dayRng = (seed) => rng(seed);
    let days = 0, wins = 0, same = 0;
    for (let d = 0; d < 6; d++) {
      const a = E.winnableDeal(dayRng(20261201 + d), 3), b = E.winnableDeal(dayRng(20261201 + d), 3);
      days++;
      if (a.py.join() === b.py.join() && a.stock.join() === b.stock.join()) same++;
      const r = E.solve(E.clone(a), E.SOLVE_LIMIT);
      const Y = E.clone(a);
      if (a.tries > 0 && r.solved && r.path.every((m) => E.play(Y, m)) && E.won(Y)) wins++;
    }
    ok(days === 6 && same === 6 && wins === 6, 'six daily deals in a row are the same for everyone and each is won by replaying the solver (' + wins + '/6)');
    ok(/E\.winnableDeal\(C\.daily\('pyramid', daily\)\.rng, DAILY_PASSES\)/.test(html) && /DAILY_PASSES = 3\b/.test(html) &&
      /E\.winnableDeal\(Math\.random, prefs\.passes\)/.test(html), 'the daily deal is seeded by the day with three passes; other deals are solved first too');

    // the page
    ok(/E\.validState\(saved\.s\)/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html), 'the page checks a save before reopening it, saves as it goes and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /C\.cards\.speedRow\(\)/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /reduceMotion\(\)/.test(html),
      'options behind a gear with the card speed, a first-visit tutorial, and motion honouring reduced motion');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    ok(/C\.keyIs\(e, 'n'\)/.test(html) && /C\.undoKey\(/.test(html), 'N and the undo keys work on every keyboard layout');
    // The first draft timed play with Date.now() and its own pause hook, so the time spent kept
    // running under help and the tutorial (the core pauses those since #1366). The page's own clock
    // lines run here on the core's paused clock: time spent must stand still across a pause.
    const clockSrc = (/\n  var pausedSince = 0[^]*?\n  function clockGo\(\) [^\n]*\n/.exec(core) || [''])[0];
    const startLine = (/\n\s*(S\.startedAt = C\.now\(\);)/.exec(html) || [])[1];
    const spentExpr = (/elapsed: (C\.now\(\) - S\.startedAt)/.exec(html) || [])[1];
    ok(!/Date\.now\(\)/.test(html) && !/C\.onPause\(/.test(html) && !!startLine && !!spentExpr && /var ms = C\.now\(\) - S\.startedAt/.test(html),
      'the page times play only with the core\'s paused clock');
    let clockT = 1000;
    const csb = { Chogan: {}, Date: { now: () => clockT }, S: {} };
    vm.createContext(csb);
    let spent = null;
    try {
      vm.runInContext(clockSrc + '\nvar C = Chogan; this.stop = clockStop; this.go = clockGo; this.start = function () { ' + startLine +
        ' }; this.spent = function () { return ' + spentExpr + '; };', csb);
      csb.start(); clockT += 4000; csb.stop(); const a = csb.spent();
      clockT += 60000; const b = csb.spent(); csb.go(); clockT += 1000; const c = csb.spent();
      spent = [a, b, c];
    } catch (e) { spent = String(e); }
    ok(Array.isArray(spent) && spent[0] === 4000 && spent[1] === 4000 && spent[2] === 5000,
      'time spent stands still while help or the background pauses the game, then counts on (' + spent + ')');
    const ids = ['py-win', 'py-clean', 'py-one', 'py-daily'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /py: 'pyramid'/.test(core), 'the four awards exist once each and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares a Pyramid award\'s English title');
    const blocks = LOCALE_CODES.map((l) => {
      const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}'));
      return [l, m ? (m[1].match(/(?:^|[\s,{])([A-Za-z][A-Za-z0-9]*): '/g) || []).map((k) => k.replace(/^[\s,{]/, '').slice(0, -3)) : []];
    });
    const en = blocks.find((b) => b[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 11 && en.length > 25 && blocks.every((b) => b[1].length === en.length && en.every((k) => b[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'pyramid');
    ok(!!gm && gm.people === 1 && gm.cat === 'cards' && list.filter((g) => g.id === 'pyramid').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'Pyramid is listed once, under card games, for one player, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/pyramid/icon.svg'), 'utf8');
    ok(!!gm && /^<svg[^>]*>\s*<rect width="96" height="96" rx="22" fill="#F3EBE4"\/>/.test(icon) && gm.soft === '#F3EBE4', 'the icon sits on the game\'s soft tint');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const P2 = lab(a), Q = lab(b); return Math.hypot(P2[0] - Q[0], P2[1] - Q[1], P2[2] - Q[2]); };
    const near = list.filter((g) => g.id !== 'pyramid').map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(near[1] >= 15 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent differs from every other game by ΔE ≥ 15 (nearest ' + near[0] + ', ' + near[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    // Found by the independent check of PR #1391. The dark theme drew the pick, the keyboard
    // focus and the tutorial's marks in the deep accent, about 1.2:1 on a dark card.
    const selRule = (/\.py-card--sel > \.ch-pcard \{[^}]*\}/.exec(html) || [''])[0];
    const focusRule = (/\.py-focus \{[^}]*\}/.exec(html) || [''])[0];
    const tutArt = (/\n  function svgCard\([^]*?\n  \];\n/.exec(html) || [''])[0];
    ok(/var\(--py-ring\)/.test(selRule) && /var\(--py-ring\)/.test(focusRule) && !/var\(--game\)/.test(selRule + focusRule) &&
      /var\(--py-ring\)/.test(tutArt) && !/var\(--game\)/.test(tutArt) &&
      /prefers-color-scheme: dark\) \{ :root:not\(\[data-theme="light"\]\) \{ --py-ring: var\(--game-text-dark/.test(html) &&
      /:root\[data-theme="dark"\] \{ --py-ring: var\(--game-text-dark/.test(html),
      'in the dark theme the pick, the focus ring and the tutorial marks use the lightened accent');
    // a page function runs alone in a sandbox, with spies for what it calls
    const pageFn = (re) => (re.exec(html) || [''])[0];
    const spies = () => { const sb = { E, calls: [], timers: 0 }; sb.setTimeout = () => { sb.timers++; }; return sb; };
    const wonState = () => { const X = E.deal(rng(9), 3); X.gone = X.gone.map(() => 1); X.hist = [{ t: 'king', a: 0 }]; return X; };
    // a reload during the win's sparks: the save keeps the cleared board and reopening it counts the win
    let r5;
    try {
      const sb = spies();
      sb.C = { now: () => 5000, ui: { reduceMotion: () => true, burst() {} }, cards: { pace: (n) => n } };
      sb.hint = { style: {} };
      vm.createContext(sb);
      vm.runInContext('var S, sel, warnedAt, ctx = { autosave: function (f) { saver = f; } }, saver;' +
        'function build() {} function render() {} function checkEnd() { calls.push("checkEnd"); } function finish(w) { calls.push("finish:" + w); S.winning = false; }' +
        pageFn(/\n  function resume\(v\) \{[^]*?\n  \}\n/) + pageFn(/\n  function win\(\) \{[^]*?\n  \}\n/) +
        pageFn(/\n  ctx\.autosave\(function \(\) \{[^]*?\n  \}\);\n/), sb);
      sb.S = wonState(); sb.S.startedAt = 0;
      vm.runInContext('win()', sb);
      const kept = vm.runInContext('saver()', sb);
      sb.calls.length = 0;
      vm.runInContext('resume(' + JSON.stringify(Object.assign(wonState(), { elapsed: 1200 })) + ')', sb);
      r5 = [!!(kept && kept.s && kept.s.gone.every((g) => g === 1)), sb.calls.join()];
    } catch (e) { r5 = String(e); }
    ok(Array.isArray(r5) && r5[0] === true && r5[1] === 'finish:true',
      'a reload during the win animation keeps the cleared board and reopens straight into the win (' + r5 + ')');
    // a reload of a lost position asks again, and the empty stock stays as a way to end the deal
    let r3;
    try {
      const sb = spies();
      sb.C = { now: () => 0 };
      vm.createContext(sb);
      vm.runInContext('var S, sel, warnedAt; function build() {} function render() {} function checkEnd() { calls.push("checkEnd"); } function finish(w) { calls.push("finish:" + w); }' +
        pageFn(/\n  function resume\(v\) \{[^]*?\n  \}\n/), sb);
      const X = E.deal(rng(9), 3); X.hist = [{ t: 'draw' }]; X.stock.pop(); X.waste.push(X.py[0]);
      vm.runInContext('resume(' + JSON.stringify(X) + ')', sb);
      r3 = sb.calls.join();
    } catch (e) { r3 = String(e); }
    ok(r3 === 'checkEnd', 'reopening a saved deal checks at once whether it can still be finished (' + r3 + ')');
    let rAsk;
    try {
      const sb = spies();
      sb.E = { hopeless: () => true };
      sb.document = { querySelector: () => null };
      sb.C = { cards: { pace: (n) => n } };
      vm.createContext(sb);
      vm.runInContext('var S = { done: false, hist: [1, 2] }, warnedAt = 2;' + pageFn(/\n  \/\/ again:[^\n]*\n  function checkEnd\([^]*?\n  \}\n/), sb);
      vm.runInContext('checkEnd()', sb); const a = sb.timers;
      vm.runInContext('checkEnd(true)', sb);
      rAsk = [a, sb.timers];
    } catch (e) { rAsk = String(e); }
    ok(Array.isArray(rAsk) && rAsk[0] === 0 && rAsk[1] === 1 && /if \(!m\) \{ C\.feedback\('bad'\); checkEnd\(true\); return; \}/.test(html),
      'a tap on the spent stock asks "No pairs left" again after it was closed (' + rAsk + ')');
    let rFlag;
    try {
      const run = (lost) => {
        const slot = { style: {}, kids: null, label: null, classList: { toggle() {} }, replaceChildren(k) { this.kids = k; }, setAttribute(n, v) { this.label = v; } };
        // the stock spent and no pass left; `lost` says whether a pair can still come
        const sb = { E: { canRecycle: () => false, hopeless: () => lost }, stockSlot: slot, S: { stock: [], done: false }, C: { icon: (n) => n, t: (k) => k } };
        vm.createContext(sb);
        vm.runInContext(pageFn(/\n    var endFlag[^]*?\n    \}\n/), sb);
        return [slot.style.visibility, slot.kids, slot.label].join('/');
      };
      rFlag = [run(true), run(false)];
    } catch (e) { rFlag = String(e); }
    ok(Array.isArray(rFlag) && rFlag[0] === '/flag/giveUp' && rFlag[1].indexOf('hidden') === 0,
      'a spent stock on a deal that can no longer be finished shows a flag that ends it (' + rFlag + ')');
    ok(Date.now() - t0 < 3000, 'the Pyramid tests finish in under 3 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testPyramid };
};
