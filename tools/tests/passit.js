'use strict';
// #1300: Pass It, a take-it-or-pay-a-chip card game against 2-6 bots (never called by its trademarked name)
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, LOCALE_CODES } = T;
  function testPassIt() {
    head('Pass It (#1300)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('passit', 'PassItEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/passit/index.html'), 'utf8');
    const core = fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8');

    // the deck: 3-35, nine set aside unseen, fixed by the seed
    const all = E.deal(1300).concat(E.setAside(1300)).sort((a, b) => a - b);
    ok(E.DECK === 24 && E.deal(1300).length === 24 && E.setAside(1300).length === 9 && all.length === 33 && all.every((c, i) => c === 3 + i),
      'the 33 cards 3-35 are split into 24 played and 9 set aside, none lost or doubled');
    ok(E.deal(1300).join() === E.deal(1300).join() && E.deal(1300).join() !== E.deal(1301).join(), 'the same seed deals the same deck, another seed another');
    const firstSeen = new Set();
    for (let s = 0; s < 400; s++) firstSeen.add(E.deal(s)[0]);
    ok(firstSeen.size >= 30, 'any card can come up first (' + firstSeen.size + ' of 33 seen in 400 deals)');
    ok(E.chipsFor(3) === 11 && E.chipsFor(5) === 11 && E.chipsFor(6) === 9 && E.chipsFor(7) === 7, 'eleven chips each for 3-5 players, nine for six, seven for seven');

    // scoring, against values worked out by hand
    ok(E.cardPoints([]) === 0 && E.cardPoints([10]) === 10 && E.cardPoints([10, 11, 12]) === 10 && E.cardPoints([3, 5, 6, 7, 20, 22]) === 3 + 5 + 20 + 22 &&
      E.cardPoints([35, 34, 33, 4]) === 33 + 4, 'a run of cards in a row counts only its lowest card');
    ok(JSON.stringify(E.runs([12, 10, 11, 20])) === '[[10,11,12],[20]]', 'runs are found in an unsorted hand');
    ok(E.addCost([10, 11], 12) === 0 && E.addCost([10, 11], 9) === -1 && E.addCost([10, 12], 11) === -12 && E.addCost([10], 20) === 20,
      'what one more card adds: nothing at the top of a run, one off below it, and closing a gap removes a whole card');

    // the moves
    const G = E.newGame({ seed: 7, bots: 3, level: 2 });
    ok(G.n === 4 && G.chips.join() === '11,11,11,11' && G.pot === 0 && G.turn === 0 && G.phase === 'play' && E.card(G) === G.order[0] && E.left(G) === 23,
      'a new game: you and three bots, eleven chips each, you face the first card');
    ok(E.newGame({ bots: 9 }).n === 7 && E.newGame({ bots: 1 }).n === 3 && E.newGame({}).n === 4 && E.newGame({ level: 7 }).level === 2 &&
      E.newGame({ bots: 6 }).chips[0] === 7 && E.newGame({ bots: 5 }).chips[0] === 9, 'two to six bots (three by default), the chips follow the table size, and a level outside 1-3 falls back to medium');
    const c0 = E.card(G);
    ok(E.pass(G) && G.chips[0] === 10 && G.pot === 1 && G.turn === 1 && E.card(G) === c0, 'paying a chip puts it on the card and passes the turn; the card stays');
    E.pass(G); E.pass(G);
    const tk = E.take(G);
    ok(tk && tk.p === 3 && tk.card === c0 && tk.chips === 3 && G.chips[3] === 14 && G.pot === 0 && G.turn === 3 && G.cards[3].join() === String(c0) && E.card(G) === G.order[1],
      'taking keeps the card and all its chips, turns up the next card, and the taker goes again');
    const Z = E.newGame({ seed: 8, bots: 2, level: 2 }); Z.chips[0] = 0;
    ok(!E.canPass(Z) && !E.pass(Z) && E.act(E.view(Z, 0), 3, Math.random).type === 'take', 'a player with no chips cannot pay and must take');
    const F = E.newGame({ seed: 9, bots: 2, level: 2 });
    for (let i = 0; i < 24; i++) E.take(F);
    ok(F.phase === 'over' && E.card(F) === 0 && !E.take(F) && !E.pass(F), 'the game ends when the 24th card is taken, and nothing moves after it');
    ok(E.scores(F)[0] === E.cardPoints(F.cards[0]) - F.chips[0] && E.winners(F).join() === '1,2' && E.place(F, 1) === 1 && E.place(F, 0) === 3,
      'chips come off the score, the lowest wins, and an untouched hand of chips beats 24 cards');

    // bots: decide from their own view only, and always legally
    const H = E.newGame({ seed: 4242, bots: 4, level: 3 });
    E.pass(H); E.pass(H);
    const v = E.view(H, H.turn);
    ok(!('seed' in v) && !('order' in v) && !('chips' in v && Array.isArray(v.chips)) && v.chips === H.chips[H.turn] && v.pool === H.n * H.start - H.pot - H.chips[H.turn],
      'a view carries the card, the pot, every hand and only the player\'s own chips (the rest as one sum), never the deck or the seed');
    const actSrc = html.slice(html.indexOf('function act('), html.indexOf('function botMove('));
    ok(actSrc.length > 500 && !/\bS\.|\.seed\b|\.order\b/.test(actSrc), 'the bots\' code reads a view, never the table, the deck or the seed');
    const H2 = JSON.parse(JSON.stringify(H));
    for (let p = 0; p < H2.n; p++) if (p !== H2.turn) H2.chips[p] = 0;
    H2.chips[(H2.turn + 1) % H2.n] = H.chips.reduce((a, c, p) => p === H.turn ? a : a + c, 0);
    ok(JSON.stringify(E.botMove(H)) === JSON.stringify(E.botMove(H2)), 'a bot plays the same move however the others\' secret chips are split');
    let moves = 0, illegal = 0;
    for (let lv = 1; lv <= 3; lv++) {
      for (let g = 0; g < 30; g++) {
        const X = E.newGame({ seed: g * 7919 + lv, bots: 2 + g % 5, level: lv });
        for (let k = 0; k < 30 && X.phase === 'play'; k++) {
          const a = E.act(E.view(X, X.turn), lv, E.rngFor(X)); moves++;
          if (!(a.type === 'take' || (a.type === 'pass' && E.canPass(X)))) illegal++;
          E.apply(X, a);
        }
      }
    }
    ok(moves > 1500 && illegal === 0, 'every level answers with a legal move (' + moves + ' moves, ' + illegal + ' illegal)');

    // whole games, bots only
    const playOut = (o, lv0) => {
      const X = E.newGame(o); let steps = 0;
      while (X.phase === 'play' && steps < 2000) {
        const lv = X.turn === 0 && lv0 ? lv0 : X.level;
        if (!E.apply(X, E.act(E.view(X, X.turn), lv, E.rngFor(X)))) return null;
        steps++;
      }
      return X.phase === 'over' ? X : null;
    };
    let done = 0, sane = 0;
    const GAMES = 60;
    for (let g = 0; g < GAMES; g++) {
      const X = playOut({ seed: 1000 + g, bots: 2 + g % 5, level: 1 + g % 3 });
      if (!X) continue;
      done++;
      const chips = X.chips.reduce((a, c) => a + c, 0), cards = X.cards.reduce((a, h) => a + h.length, 0);
      if (chips === X.n * X.start && X.pot === 0 && cards === 24 && E.winners(X).length >= 1) sane++;
    }
    ok(done === GAMES && sane === GAMES, 'every bot-only game finishes with all 24 cards taken and no chip lost or made (' + done + '/' + GAMES + ')');
    // a hard player 0 against easy bots: measured 0.55 over 300 games, easy against hard 0.10
    const winRate = (me, them, N) => {
      let w = 0;
      for (let g = 0; g < N; g++) { const X = playOut({ seed: 5000 + g, bots: 3, level: them }, me); if (X && E.winners(X).indexOf(0) >= 0) w++; }
      return w / N;
    };
    const hiLo = winRate(3, 1, 200), loHi = winRate(1, 3, 200);
    ok(hiLo >= 0.4 && loHi <= 0.2, 'the levels differ: a hard player beats three easy bots often (' + hiLo.toFixed(2) + '), an easy one rarely beats hard bots (' + loHi.toFixed(2) + ')');

    // the daily game: the same deck and bot moves for everyone
    const trace = (seed) => { const X = E.newGame({ seed, bots: 3, level: 2 }); let s = 0; while (X.phase === 'play' && s < 2000) { E.apply(X, E.botMove(X)); s++; } return X.hist.join('') + X.cards.join('|'); };
    ok(trace(-778899) === trace(-778899) && trace(-778899) !== trace(-778898), 'the same seed plays the same game, so the daily game is the same for everyone');
    ok(/C\.daily\('passit', dailyDate\)\.rng/.test(html) && /DAILY = \{ ?bots: 3, level: 2 ?\}/.test(html), 'the daily game is seeded by the day, against three medium bots');

    // saves
    const V = E.newGame({ seed: 77, bots: 3, level: 2 });
    for (let i = 0; i < 9; i++) E.apply(V, E.botMove(V));
    const Vj = JSON.parse(JSON.stringify(V));
    const Rj = JSON.parse(JSON.stringify(playOut({ seed: 31, bots: 4, level: 2 })));
    ok(E.valid(Vj) && E.valid(Rj), 'a game in the middle and a finished game both reopen');
    const edit = (f) => { const x = JSON.parse(JSON.stringify(Vj)); f(x); return x; };
    const bad = [null, edit((x) => { x.n = 9; }), edit((x) => { x.level = 4; }), edit((x) => { x.chips[0] += 5; }), edit((x) => { x.order = x.order.slice().reverse(); }),
      edit((x) => { x.cards[1] = [35]; }), edit((x) => { x.hist.push(2); }), edit((x) => { x.turn = (x.turn + 1) % x.n; }), edit((x) => { x.pot += 1; }), edit((x) => { x.phase = 'over'; })];
    ok(bad.every((x) => !E.valid(x)), 'an edited save is refused (size, level, chips, deck, hand, history, turn, pot, phase)');
    ok(/E\.valid\(saved\)/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html), 'the page checks a save before reopening it, saves as it goes and ends through the core');

    // the page
    ok(/cardSpeed: true/.test(html) && /C\.cards\.speedRow\(\)/.test(html) && /C\.cards\.pace\(/.test(html), 'the core card speed applies: the gear has its row and the bots wait by it');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.ui\.fly\(/.test(html) && /reduceMotion\(\)/.test(html),
      'options behind a gear, a first-visit tutorial, and cards and chips fly, honouring reduced motion');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    ok(/\.pi-acts \.ch-btn \{[^}]*min-height: 54px/.test(html) && !/\.pi-acts \.ch-btn \{[^}]*min-height: (?:[0-3]\d|4[0-3])px/.test(html) &&
      /C\.keyIs\(e, 't'\)/.test(html) && /C\.keyIs\(e, 'p'\)/.test(html), 'Take and Pass stay at least 44 px at every size, and T / P work from the keyboard');
    const ids = ['pi-win', 'pi-hard', 'pi-run', 'pi-daily'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /pi: 'passit'/.test(core), 'the four awards exist once each and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares a Pass It award\'s English title');
    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/\b(pi[A-Z][A-Za-z0-9]*):/g) || []).map((k) => k.slice(0, -1)) : []]; });
    const en = blocks.find((b) => b[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 11 && en.length > 30 && blocks.every((b) => b[1].length === en.length && en.every((k) => b[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'passit');
    ok(!!gm && gm.people === 1 && gm.cat === 'cards' && list.filter((g) => g.id === 'passit').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'Pass It is listed once, under card games, for one player, named in every language');
    const tm = new RegExp('\x6eo\\s*\x74hanks', 'i');
    ok(!!gm && !tm.test(JSON.stringify(gm)) && !tm.test(html), 'the game is never called by a trademarked name');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/passit/icon.svg'), 'utf8');
    ok(!!gm && /^<svg[^>]*>\s*<rect width="96" height="96" rx="22" fill="#FBE3E6"\/>/.test(icon) && gm.soft === '#FBE3E6', 'the icon sits on the game\'s soft tint');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const P = lab(a), Q = lab(b); return Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]); };
    const hue = (x) => { const [r, g, b] = rgb(x), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
    const hd = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
    const near = list.filter((g) => g.id !== 'passit').map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(near[1] >= 15 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && hd(hue(gm.color), 314) >= 15 && hd(hue(gm.color), 52) >= 15,
      'the accent differs from every other game by ΔE ≥ 15 (nearest ' + near[0] + ', ' + near[1].toFixed(1) + '), keeps white text at 4.5:1, stays clear of Chain Reaction and Ludo\'s hues and matches the page');
    ok(Date.now() - t0 < 3000, 'the Pass It tests finish in under 3 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testPassIt };
};
