'use strict';
// #2136: Pearl Reef for four. The cross-shaped board and its currents, allies, sides that leave,
// computers that see no more than a player would, and the whole thing under a real finger.
const reefPage = require('../reef-page.js');

module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('pearlreef', 'ReefEngineFactory');
  let F = null;
  try { const make = loadEngine('pearlreef', 'ReefFourFactory'); F = make && make.CELLS ? make : null; } catch (e) { F = null; }
  const J = JSON.stringify;
  const CRAB = 1, WHALE = 9, PUFFER = 10, URCHIN = 11, PEARL = 12;
  const deal = (seed) => { const r = rng(seed); return [1, 2, 3, 4].map((s) => F.autoLayout(s, r)); };
  // pieces: [post, side, kind]; every side also keeps a pearl and one creature that can move
  const pos = (list, shared, turn) => {
    const S = F.newGame(deal(1), shared);
    S.board = S.board.map(() => 0);
    for (let s = 1; s <= 4; s++) { S.board[F.at(s, 5, 1)] = s * 100 + PEARL; S.board[F.at(s, 3, 2)] = s * 100 + 2; }
    list.forEach((q) => { S.board[q[0]] = q[1] * 100 + q[2]; });
    S.turn = turn || 1;
    return S;
  };
  const has = (S, a, b) => F.destinations(S, a).indexOf(b) >= 0;
  // without the creatures of some sides, which are out
  const gone = (S, sides) => { sides.forEach((x) => { S.out[x] = true; S.board = S.board.map((v) => E.sideOf(v) === x ? 0 : v); }); return S; };
  // a whole game between four computers; `upTo` may stop it earlier
  const play = (seed, shared, level, upTo) => {
    const r = rng(seed), start = deal(seed), S = F.newGame(start, shared);
    while (!S.result && S.plies < 3000 && !(upTo && upTo(S))) if (!F.apply(S, F.aiMove(S, level, r))) throw new Error('a computer made an illegal move');
    return { S, start, moves: S.history.slice() };
  };
  const session = (g, over) => ({ session: { s: Object.assign({ mode: 'ai', game: 'four', level: 'easy', open: false, shared: g.S.shared, elapsed: 1000, start: g.start, moves: g.moves }, over) } });

  return {
    testPearlReefFourBoard() {
      head('Pearl Reef for four: the cross-shaped board (#2136)');
      ok(!!F, 'there is a four-player engine');
      if (F) {
        const M = (r, c) => 120 + r * 3 + c, a = F.at;
        ok(F.CELLS === 129 && new Set(Array.from({ length: 129 }, (_, p) => F.place(p).join())).size === 129, '4 × 30 posts and nine in the middle, each in its own place');
        ok([1, 2, 3, 4].every((s) => F.GROTTO.slice((s - 1) * 30, s * 30).filter(Boolean).length === 2 && F.SHELTER.slice((s - 1) * 30, s * 30).filter(Boolean).length === 5) && !F.GROTTO.slice(120).some(Boolean) && !F.SHELTER.slice(120).some(Boolean), 'two grottos and five shelters a side, none in the middle');
        ok(F.ROAD.every((l, p) => l.length && l.every((n) => F.ROAD[n].indexOf(p) >= 0)), 'every road leads both ways');
        ok([0, 1, 2].every((r) => [0, 1, 2].every((c) => F.RAIL[M(r, c)].length === 4)), 'all nine middle posts have a current on all four sides');
        ok(J(F.RAIL[a(1, 0, 1)].slice().sort()) === J([a(1, 0, 0), a(1, 0, 2)].sort()) && F.ROAD[a(1, 0, 1)].indexOf(M(2, 0)) < 0, 'the second front post of a side does not touch the middle');
        // the right edge of each side bends into the left edge of the next one round
        ok(F.ARCS.length === 4 && [1, 2, 3, 4].every((s) => F.ROAD[a(s, 0, 4)].indexOf(a(s % 4 + 1, 0, 0)) >= 0), 'four bends join neighbours');

        let S = pos([[a(1, 2, 4), 1, 5]]);
        ok(has(S, a(1, 2, 4), a(2, 4, 0)), 'any creature follows a bend to the far end of the neighbour’s edge');
        ok(has(S, a(1, 2, 4), a(3, 4, 0)), 'and runs straight across to the opposite side');
        ok(!has(S, a(1, 2, 4), M(2, 1)), 'but does not turn in the middle');
        S = pos([[a(1, 2, 4), 1, CRAB]]);
        ok(has(S, a(1, 2, 4), M(1, 1)) && has(S, a(1, 2, 4), a(4, 4, 2)), 'which a crab does, to any post of the currents');
        S = pos([[a(1, 2, 4), 1, 5], [a(1, 0, 4), 2, 3]]);
        ok(has(S, a(1, 2, 4), a(1, 0, 4)) && !has(S, a(1, 2, 4), a(2, 0, 0)) && !has(S, a(1, 2, 4), M(2, 2)), 'a creature on the way ends the run');
        S = pos([[a(2, 5, 3), 1, 9]]);
        ok(!F.canMove(S, a(2, 5, 3)) && !F.destinations(S, a(2, 5, 3)).length, 'a creature in anybody’s grotto stays there');
        const L = deal(3);
        ok([1, 2, 3, 4].every((s) => F.layoutOk(L[s - 1], s) && !F.layoutOk(L[s - 1], s % 4 + 1)), 'each side arranges its own water only');
        ok(F.newGame([L[1], L[0], L[2], L[3]]) === null && F.newGame(L.slice(0, 3)) === null && F.newGame(null) === null, 'a damaged arrangement starts nothing');
      }
      const html = fs.readFileSync(path.join(ROOT, 'www/games/pearlreef/index.html'), 'utf8');
      const KEYS = ['gFour', 'fHidden', 'fShared', 'sideR', 'sideL', 'mate', 'isOut', 'whyQuiet', 'rulesFour'];
      ok(LOCALE_CODES.length >= 14, 'there are languages to check');
      LOCALE_CODES.forEach((l) => {
        const block = (html.match(new RegExp('\\n      ' + l + ': \\{\\n([\\s\\S]*?)\\n      \\}')) || [])[1] || '';
        const text = (k) => (block.match(new RegExp('\\b' + k + ": '([^']+)'")) || [])[1] || '';
        const miss = KEYS.filter((k) => !text(k));
        ok(!miss.length, l + ' has every new text (missing: ' + miss.join(', ') + ')');
        // the rules name both choices as the gear does, and the same limit as the window at the end
        const rules = text('rulesFour').toLowerCase(), thirty = /30|thirty|سی حرکت/;
        ok(['fHidden', 'fShared'].every((k) => text(k) && rules.indexOf(text(k).toLowerCase()) >= 0) && thirty.test(rules) && thirty.test(text('whyQuiet')) && rules.indexOf('72') < 0 && rules.indexOf('۷۲') < 0, l + ' explains both choices and the quiet limit');
      });
    },

    testPearlReefFourRules() {
      head('Pearl Reef for four: partners, sides that leave, and the end (#2136)');
      ok(!!F, 'there is a four-player engine');
      if (F) {
        const a = F.at;
        const mid = 124;
        let S, r;
        // partners in both games; all that differs is whether they see each other
        [true, false].forEach((shared) => {
          const name = shared ? 'partner in view: ' : 'all hidden: ';
          S = pos([[a(1, 0, 2), 1, 5], [mid, 3, 4]], shared);
          ok(!has(S, a(1, 0, 2), mid), name + 'partners cannot take each other');
          ok(F.unseen(S, mid, 1) === !shared && F.unseen(S, a(1, 3, 2), 3) === !shared, name + (shared ? 'and see each other' : 'and do not see each other'));
          ok(F.unseen(S, a(2, 3, 2), 1) && F.unseen(S, a(4, 3, 2), 1) && !F.unseen(S, a(1, 3, 2), 1), name + 'rivals are hidden, one’s own are not');

          // a pearl taken: the whole side leaves, its turn is skipped, the rest play on
          S = pos([[a(2, 4, 1), 1, 5], [a(2, 1, 1), 2, 7]], shared);
          r = F.apply(S, { from: a(2, 4, 1), to: a(2, 5, 1) });
          ok(r && S.out[2] && !S.board.some((v) => E.sideOf(v) === 2) && J(r.fell) === J([{ side: 2, why: 'pearl' }]), name + 'a side whose pearl is taken leaves with all its creatures');
          ok(!S.result && S.turn === 3, name + 'the game goes on past it');
          ok(!F.canMove(S, a(2, 5, 1)), name + 'and the one that took the pearl stays in that grotto');
          S = gone(pos([[a(4, 4, 1), 1, 5]], shared), [2]);
          F.apply(S, { from: a(4, 4, 1), to: a(4, 5, 1) });
          ok(S.result && S.result.why === 'pearl' && J(S.result.winners) === '[1,3]', name + 'both rivals out is the end, and the pair wins (' + J(S.result) + ')');
          S = gone(pos([[a(4, 4, 1), 3, 5]], shared, 3), [1, 2]);
          F.apply(S, { from: a(4, 4, 1), to: a(4, 5, 1) });
          ok(S.result && J(S.result.winners) === '[1,3]', name + 'a partner who is out wins with the one who played on');
          S = gone(pos([[a(1, 4, 1), 2, 5]], shared, 2), []);
          F.apply(S, { from: a(1, 4, 1), to: a(1, 5, 1) });
          ok(!S.result && S.out[1] && S.turn === 3, name + 'one partner out does not end it');
        });

        // no move left
        S = pos([[a(1, 0, 0), 1, 3]], false); S.board[a(2, 3, 2)] = 0;
        S.quiet = 50;
        r = F.apply(S, { from: a(1, 0, 0), to: a(1, 1, 0) });
        ok(S.out[2] && S.quiet === 0 && r.fell[0].why === 'stuck' && S.turn === 3, 'a side that cannot move is out when its turn comes');

        // the whale shows the pearl, to everybody
        S = pos([[a(1, 0, 2), 1, PUFFER], [mid, 2, WHALE]], false);
        r = F.apply(S, { from: a(1, 0, 2), to: mid });
        ok(r.out === 'both' && S.shown[2] && !F.unseen(S, a(2, 5, 1), 4) && F.unseen(S, a(3, 5, 1), 4), 'a lost whale shows its pearl to all sides');

        // who was beaten is known to those who could see it
        [true, false].forEach((shared) => {
          S = pos([[a(1, 0, 2), 1, 7], [mid, 2, 5]], shared);
          F.apply(S, { from: a(1, 0, 2), to: mid });
          ok(J(S.beat[mid]) === J([0, 0, 5, 0, shared ? 5 : 0]), (shared ? 'partner in view: the loser’s partner knows' : 'all hidden: only the loser knows') + ' what was beaten (' + J(S.beat[mid]) + ')');
        });

        // a long quiet stretch: thirty moves for each side, as in the game for two
        ok(E.QUIET === 60 && F.QUIET === 30, 'thirty moves a side, as for two');
        const still = (S, quiet) => { S.quiet = quiet; F.apply(S, { from: a(1, 3, 2), to: a(1, 2, 2) }); return S.result; };
        ok(still(pos([], false), 118) === null && J(still(pos([], false), 119)) === J({ winners: [], why: 'quiet' }), 'four sides: 120 moves, and equals draw');
        ok(still(gone(pos([], false), [4]), 88) === null && J(still(gone(pos([], false), [4]), 89)) === J({ winners: [1, 3], why: 'quiet' }), 'three sides: 90, and the stronger pair wins');
        // side 1 alone is the strongest of the four, side 2 and side 4 together outweigh the pair
        ok(J(still(pos([[a(1, 2, 0), 1, 8], [a(2, 2, 0), 2, 7], [a(4, 2, 0), 4, 7]], false), 119).winners) === '[2,4]', 'pairs are weighed, not sides');

        // guesses
        const put = { [mid]: 5, [a(3, 3, 2)]: 14, [a(1, 3, 2)]: 3, 128: 2, 500: 1 }, kept = (shared) => Object.keys(F.keepMarks(pos([[mid, 2, 5]], shared, 2), put, 1)).map(Number).sort((x, y) => x - y);
        ok(J(kept(false)) === J([a(3, 3, 2), mid].sort((x, y) => x - y)), 'all hidden: guesses lie on hidden rivals and on the partner');
        ok(J(kept(true)) === J([mid]), 'partner in view: on rivals only');
        S = pos([[mid, 2, 5]], false, 2);
        const marks = F.keepMarks(S, put, 1);
        r = F.apply(S, { from: mid, to: 125 });
        ok(J(F.carryMarks(S, marks, r, 1)) === J({ [a(3, 3, 2)]: 14, 125: 5 }), 'and walk with them');
        r = F.apply(S, { from: a(3, 3, 2), to: a(3, 2, 2) });
        for (let p = 60; p < 90; p++) S.board[p] = 0;
        ok(J(F.carryMarks(S, { 125: 5, [a(3, 3, 2)]: 14 }, r, 1)) === J({ 125: 5 }), 'and leave with a side that is out');
      }
    },

    testPearlReefFourComputers() {
      head('Pearl Reef for four: computers that finish, and do not peek (#2136)');
      ok(!!F, 'there is a four-player engine');
      if (F) {
        let done = 0, longest = 0, ends = {};
        for (let n = 0; n < 16; n++) {
          const g = play(100 + n, n % 2 === 0, n % 4 < 2 ? 'easy' : 'medium');
          if (g.S.result) { done++; ends[g.S.result.why] = 1; }
          longest = Math.max(longest, g.S.plies);
        }
        ok(done === 16 && ends.pearl, 'sixteen games all come to an end (longest ' + longest + ' moves, ' + Object.keys(ends).join(', ') + ')');

        // what a side cannot see is shuffled under it; its choice must not change. Shuffling what
        // it can see must change something, or this would prove nothing
        let same = 0, tried = 0, changed = 0, mates = 0;
        for (let n = 0; n < 12; n++) {
          const S = play(300 + n, n % 2 === 0, 'medium', (x) => x.plies >= 15 + n * 5).S;
          if (S.result) continue;
          ['easy', 'medium', 'hard'].forEach((level) => {
            const mix = () => {
              const X = JSON.parse(J(S)), r = rng(n * 7 + 1);
              for (let s = 1; s <= 4; s++) {
                const at = []; X.board.forEach((v, p) => { if (v && E.sideOf(v) === s && (S.shared ? (s + X.turn) % 2 === 1 : s !== X.turn) && !(X.shown[s] && E.kindOf(v) === PEARL)) at.push(p); });
                const kinds = at.map((p) => X.board[p]).sort(() => r() - 0.5);
                at.forEach((p, i) => { if (X.board[p] !== kinds[i]) { changed++; if (s !== X.turn && (s + X.turn) % 2 === 0) mates++; } X.board[p] = kinds[i]; });
              }
              return X;
            };
            const pick = (X) => J(F.aiMove(X, level, rng(5)));
            tried++;
            if (pick(S) === pick(mix())) same++;
          });
        }
        ok(tried >= 24 && changed > 200 && mates > 60 && same === tried, 'a computer chooses the same whatever the hidden creatures are, its hidden partner’s too (' + same + ' of ' + tried + ', ' + mates + ' of the partner’s changed)');
        const V = F.veil(play(300, false, 'easy', (x) => x.plies >= 8).S, 1);
        ok(V.board.filter((v) => v && E.sideOf(v) !== 1).length > 40 && V.board.some((v) => E.sideOf(v) === 3) && V.board.every((v) => !v || E.sideOf(v) === 1 || v % 100 === 0), 'all hidden: what it is handed names no creature but its own');
        const W = F.veil(play(300, true, 'easy', (x) => x.plies >= 8).S, 1);
        ok(W.board.some((v) => E.sideOf(v) === 3) && W.board.every((v) => !v || (v % 100 === 0) === (E.sideOf(v) % 2 === 0)), 'partner in view: its own and its partner’s');
        // a partner it cannot see is neither feared nor hunted
        let S = pos([[F.at(1, 0, 2), 1, 5], [124, 3, 9]], false);
        const before = J(F.veil(S, 1).board), alone = pos([[F.at(1, 0, 2), 1, 5]], false);
        ok(before.indexOf('309') < 0 && ['easy', 'medium', 'hard'].every((l) => { const m = F.aiMove(S, l, rng(3)); return E.sideOf(S.board[m.to]) === 0 && F.destinations(alone, m.from).indexOf(m.to) >= 0; }), 'a hidden partner is never attacked');
      }
    },

    async testPearlReefFourByTouch() {
      head('Pearl Reef for four under a real finger at 390 px (#2136)');
      ok(!!F, 'there is a four-player engine');
      if (F) {
        await reefPage(T, async (pg) => {
          const at = (p) => pg.ev(`(function (q) { var s = document.querySelector('.pr-svg'), r = s.getBoundingClientRect(), v = s.getAttribute('viewBox').split(' ').map(Number);
            return [r.left + ((q[0] + 6.5) * 50 - v[0]) / v[2] * r.width, r.top + ((q[1] + 6.5) * 50 - v[1]) / v[3] * r.height]; })(${J(F.place(p))})`);
          const tapPost = async (p) => { const q = await at(p); await pg.tap(q[0], q[1]); };
          const view = () => pg.ev("document.querySelector('.pr-svg').getAttribute('viewBox').split(' ').map(Number)");
          // the posts of a list that lie outside the window, with room for the whole creature
          const outside = async (list) => {
            const v = await view(), out = [];
            for (const p of list) { const q = F.place(p).map((n) => (n + 6.5) * 50); if (q[0] - 24 < v[0] || q[0] + 24 > v[0] + v[2] || q[1] - 24 < v[1] || q[1] + 24 > v[1] + v[3]) out.push(p); }
            return out;
          };
          const saved = () => pg.ev("(JSON.parse(localStorage.getItem('chogan.pearlreef.session')) || {}).s");
          const slips = () => pg.ev("[].map.call(document.querySelectorAll('.pr-svg .pr-slip'), function (e) { return +e.getAttribute('data-mark'); })");
          const button = (t) => `[].filter.call(document.querySelectorAll('button'), function (b) { return b.textContent === '${t}'; })[0]`;
          const WHOLE = '[0,0,850,850]';

          // ---- arranging: one's own water first, then the whole board
          await pg.open({ prefs: { mode: 'ai', game: 'four', level: 'easy', shared: true } });
          let v = await view(), s = await saved();
          ok(s.game === 'four' && s.shared === true && s.layouts.length === 4, 'the chosen game is arranged for four sides');
          ok(v[2] < 400 && v[1] > 450, 'on a phone it opens on one’s own water (' + J(v) + ')');
          const own = Object.keys(s.layouts[0]).map(Number).filter((p) => s.layouts[0][p] < PUFFER && F.depth(p) < 4), x = own[0], y = own.find((p) => s.layouts[0][p] !== s.layouts[0][x]);
          await tapPost(x); await tapPost(y);
          ok((await saved()).layouts[0][x] === s.layouts[0][y], 'two taps swap two creatures');
          await pg.tapOn(button('Ready')); await pg.sleep(350);
          s = await saved();
          ok(J(await view()) === WHOLE && s.start && s.start.length === 4 && !s.moves.length, 'and the game starts on the whole board');

          // ---- a move: nearer, choose, go; the three others answer and the window stays
          const g = play(21, false, 'easy', (q) => q.turn === 1 && q.plies >= 8);
          const spread = (p) => { const l = [p].concat(F.destinations(g.S, p)).map(F.place); return Math.max(...[0, 1].map((i) => Math.max(...l.map((q) => q[i])) - Math.min(...l.map((q) => q[i])))); };
          // one with a short reach: a long one needs a wider window, which has its own check below
          const front = F.actions(g.S, 1).filter((m) => !g.S.board[m.to] && F.ROAD[m.from].indexOf(m.to) >= 0 && !F.GROTTO[m.to]).sort((m, n) => spread(m.from) - spread(n.from))[0];
          const reachOf = (S, p) => [p].concat(F.destinations(S, p));
          await pg.open(session(g));
          ok(J(await view()) === WHOLE && (await saved()).moves.length === g.moves.length, 'a saved game comes back');
          await tapPost(front.from); await pg.sleep(350);
          v = await view();
          ok(v[2] < 500, 'a tap brings the place nearer (' + J(v) + ')');
          ok(await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length") > 0, 'and chooses one’s own creature there');
          await tapPost(front.to);
          ok(J((await saved()).moves[g.moves.length]) === J([front.from, front.to]), 'the next tap moves it');
          const turns = g.S.out.filter(Boolean).length ? 3 : 4;
          ok(await pg.until(`JSON.parse(localStorage.getItem('chogan.pearlreef.session')).s.moves.length >= ${g.moves.length + turns}`, 200), 'and every computer has its turn');

          // ---- every post a chosen creature can go to is in the window, however it was opened
          const wideOf = (S, p) => { const l = reachOf(S, p).map(F.place), d = (i) => Math.max(...l.map((q) => q[i])) - Math.min(...l.map((q) => q[i])); return Math.max(d(0), d(1)); };
          let far = null;
          for (let n = 1; n < 200 && !far; n++) {
            const e = play(n, true, 'easy', (q) => q.turn === 1 && q.plies >= 24); if (e.S.result || e.S.turn !== 1) continue;
            const p = F.actions(e.S, 1).map((m) => m.from).find((c) => wideOf(e.S, c) >= 8 && wideOf(e.S, c) < 11); if (p !== undefined) far = { e, p };
          }
          ok(!!far, 'there is a creature with a long reach');
          const reach = reachOf(far.e.S, far.p);
          await pg.open(session(far.e));
          await tapPost(far.p); await pg.sleep(450);
          let miss = await outside(reach);
          ok(!miss.length, 'all ' + (reach.length - 1) + ' posts of a long reach are in the window (outside: ' + miss.join() + ')');
          await pg.open(Object.assign(session(far.e), { tapZoom: false }));
          await tapPost(far.p); await pg.sleep(100); await tapPost(far.p); await pg.sleep(100);
          await pg.tapOn("document.querySelector('.pr-zoom')"); await pg.sleep(350);
          // one's own water is at the bottom; drag the creature to the middle
          const c0 = await at(far.p), mid = await pg.ev("(function () { var r = document.querySelector('.pr-svg').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
          await pg.drag(mid, [mid[0] + Math.max(-150, Math.min(150, mid[0] - c0[0])), mid[1] + Math.max(-150, Math.min(150, mid[1] - c0[1]))]);
          await tapPost(far.p); await pg.sleep(450);
          miss = await outside(reach);
          ok(await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length") > 0 && !miss.length, 'also in a window the magnifier had opened (outside: ' + miss.join() + ')');

          // ---- a guess
          await pg.open(session(g));
          const rival = g.S.board.findIndex((q, p) => q && F.unseen(g.S, p, 1) && F.homeOf(p) === 2);
          await tapPost(rival); await pg.sleep(350);
          ok(!(await pg.ev("!!document.querySelector('.pr-marks')")) && (await view())[2] < 500, 'the first tap on a hidden creature only brings it nearer');
          await tapPost(rival); await pg.sleep(300);
          await pg.tapOn("document.querySelector('.pr-marks [data-code=\"7\"]')"); await pg.until("!document.querySelector('.ch-scrim')");
          ok(J(await slips()) === '[7]' && (await saved()).marks[0][rival] === 7, 'the second opens the marks, and the guess is saved');
          await pg.reload();
          ok(J(await slips()) === '[7]', 'and there after a reload');

          // ---- all hidden: the partner is a partner, unseen, and can be marked
          ok(await pg.ev("document.querySelector('.pr-crew').textContent.indexOf('Partner') >= 0 && document.querySelector('.ch-badge').textContent.indexOf('All hidden') >= 0"), 'the top side is named as the partner');
          await pg.open(session(g));
          const mate = g.S.board.findIndex((q, p) => E.sideOf(q) === 3 && F.homeOf(p) === 3);
          await tapPost(mate); await pg.sleep(350); await tapPost(mate); await pg.sleep(300);
          await pg.tapOn("document.querySelector('.pr-marks [data-code=\"4\"]')"); await pg.until("!document.querySelector('.ch-scrim')");
          ok(J(await slips()) === '[4]' && (await saved()).marks[0][mate] === 4, 'a guess goes on the partner’s hidden creature too');

          // ---- one's own side out: the partner plays on
          const ends = (S) => F.actions(S, S.turn).some((m) => { const X = JSON.parse(J(S)); F.apply(X, m); return X.result; });
          let fell = null;
          for (let n = 0; n < 60 && !fell; n++) { const e = play(700 + n, false, 'easy', (x) => x.out[1]); if (!e.S.result && !ends(e.S)) fell = e; }
          ok(!!fell, 'there is a game to watch');
          await pg.open(session(fell));
          ok(await pg.until(`((JSON.parse(localStorage.getItem('chogan.pearlreef.session')) || { s: {} }).s.moves || []).length > ${fell.moves.length}`, 200) && J((await saved()).start) === J(fell.start), 'all hidden: with one’s own side out the partner’s game goes on');

          // ---- the last move of a game
          let last = null;
          for (let n = 0; n < 200 && !last; n++) { const e = play(500 + n, n % 2 === 0, 'easy'); if (e.S.result.winners.indexOf(1) >= 0 && e.S.last.side === 1) last = e; }
          ok(!!last, 'there is a game to finish');
          const end = last.moves.pop(), why = { pearl: 'The pearl was taken', stuck: 'No move was left', quiet: 'the strengths were weighed' }[last.S.result.why];
          await pg.open(session(last));
          await tapPost(end[0]); await pg.sleep(350);
          await tapPost(end[1]);
          ok(await pg.until("!!document.querySelector('.ch-scrim') && document.querySelector('.ch-scrim').textContent.indexOf('" + why + "') >= 0", 100), 'the winning move ends the game, and the window says how');
          ok(await pg.ev("JSON.parse(localStorage.getItem('chogan.pearlreef.session') || 'null')") === null, 'and the save is gone');

          // ---- damaged saves
          for (const bad of [{ start: g.start.slice(0, 3) }, { moves: [[0, 119]] }, { mode: '2p' }, { start: null, layouts: [g.start[0]] }]) {
            await pg.open(session(g, bad));
            const q = await saved();
            ok(q && q.game === 'setup' && !q.moves && q.layouts.length === 2 && (await pg.ev("document.querySelectorAll('.pr-svg *').length")) > 100, 'a damaged save opens a fresh game (' + Object.keys(bad).join() + ')');
          }
        });
      }
    }
  };
};
