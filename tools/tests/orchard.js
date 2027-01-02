// Orchard Lanes (#1955): the rules, the replayed save, the bots and the page.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES, awardCore } = T;
  const E = loadEngine('orchard', 'OrchardEngineFactory');
  const plotAt = (k) => E.PLOTS[k];

  // a fresh game with chosen gardens already owned
  function game(owned, players) {
    const s = E.newGame(players || 2, 10, 1);
    Object.keys(owned || {}).forEach((k) => { s.owner[+k] = owned[k]; });
    return s;
  }

  function play(players, levels, rounds, seed) {
    const s = E.newGame(players, rounds, seed), rnd = rng(seed + 7);
    let n = 0, bad = null;
    while (s.phase !== 'over' && n < 2000) {
      const who = E.actor(s), a = E.botAction(s, levels[who], rnd);
      if (!E.apply(s, a)) { bad = 'illegal ' + JSON.stringify(a) + ' in ' + s.phase; break; }
      if (s.cash.some((c) => c < 0 || c !== Math.round(c))) { bad = 'cash ' + s.cash; break; }
      n++;
    }
    return { s, n, bad };
  }

  return {
    testOrchardPath: () => {
      head('orchard: the path');
      ok(E.PATH.length === 28 && E.SPACES.length === 28, 'the path has 28 spaces');
      ok(new Set(E.PATH.map((p) => p.join())).size === 28, 'no cell twice');
      ok(E.PATH.every((p, i) => {
        const q = E.PATH[(i + 1) % 28];
        return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) === 1;
      }), 'each space touches the next, and the last touches the gate');
      ok(E.PATH.every((p) => !(p[0] >= 2 && p[0] <= 3 && p[1] >= 1 && p[1] <= 6)), 'the pond in the middle stays free');
      ok(E.PLOTS.length === 20 && E.PLOTS.every((i) => E.SPACES[i].kind === 'plot'), 'twenty gardens');
    },

    testOrchardRules: () => {
      head('orchard: lanes, rent, trade, running short');
      let s = game({ 0: 0 });
      const alone = E.rent(s, 0);
      s = game({ 0: 0, 1: 0, 2: 0 });
      ok(E.lane(s, 1) === 3 && E.rent(s, 0) === alone * 2, 'three in a row double the rent');
      s = game({ 2: 0, 3: 0 });
      ok(plotAt(3) - plotAt(2) === 2 && E.lane(s, 2) === 2, 'a news space does not break a lane');
      s.stage[2] = 2;
      ok(E.rent(s, 2) === Math.round(E.priceOf(2) / 5 * 3.5 * 1.5), 'two plantings raise the rent');
      ok(E.worth(s, 0) === E.START + E.priceOf(2) * 2 + E.priceOf(3) + 50, 'worth is seeds, gardens, plantings and the lane bonus');

      s = game({ 5: 1 });
      ok(E.canOffer(s, 5) && !E.canOffer(s, 6), 'only a rival garden takes an offer');
      const price = E.offerPrice(s, 5);
      ok(price >= E.value(s, 5) * 1.5 && price % 5 === 0, 'the offer is one and a half times the value');
      ok(E.apply(s, ['o', 5]) && s.phase === 'answer' && E.actor(s) === 1, 'the owner answers');
      ok(!E.apply(s, 'r'), 'no rolling while an offer is open');
      E.apply(s, 'a');
      ok(s.owner[5] === 0 && s.cash[0] === E.START - price && s.cash[1] === E.START + price && s.phase === 'roll', 'accepting moves garden and seeds');
      ok(!E.canOffer(s, 5) && !E.apply(s, ['o', 5]), 'one offer a turn');
      s = game({ 5: 1 });
      E.apply(s, ['o', 5]); E.apply(s, 'd');
      ok(s.owner[5] === 1 && s.cash[0] === E.START, 'declining changes nothing');

      s = game({ 0: 0, 19: 0 });
      s.cash[0] = 5;
      const paid = E.charge(s, 0, 25);
      ok(paid === 25 && s.owner[0] === -1 && s.owner[19] === 0, 'short of seeds, the cheapest garden goes back at half value');
      s.cash[0] = 0; s.owner[19] = -1;
      ok(E.charge(s, 0, 30) === 0 && s.cash[0] === 0, 'with nothing left the rest is forgiven');
    },

    testOrchardEnd: () => {
      head('orchard: the game ends after its rounds');
      E.ROUNDS.forEach((rounds) => {
        const s = E.newGame(3, rounds, 5);
        let rolls = 0;
        while (s.phase !== 'over' && rolls < 500) {
          if (s.phase === 'roll') { E.apply(s, 'r'); rolls++; } else E.apply(s, 'n');
        }
        ok(s.phase === 'over' && rolls === rounds * 3, rounds + ' rounds are ' + rounds * 3 + ' rolls');
        ok(!E.apply(s, 'r'), 'no roll after the end');
      });
      const t = game({});
      ok(E.winner(t) === -1, 'level players draw');
      t.cash[1] += 1;
      ok(E.winner(t) === 1, 'more worth wins');
    },

    testOrchardSave: () => {
      head('orchard: a save replays the same village');
      const r = play(4, ['medium', 'easy', 'medium', 'easy'], 10, 11);
      const half = r.s.acts.slice(0, Math.floor(r.s.acts.length / 2));
      const a = E.replay(4, 10, 11, half), b = E.replay(4, 10, 11, half);
      ok(a && b && JSON.stringify(a) === JSON.stringify(b), 'the same actions give the same state');
      const all = E.replay(4, 10, 11, r.s.acts);
      ok(all && all.phase === 'over' && all.cash.join() === r.s.cash.join() && all.owner.join() === r.s.owner.join(), 'the whole game replays');
      ok(E.replay(4, 10, 11, ['y']) === null, 'an impossible action is refused');
      ok(E.replay(4, 10, 11, half.concat(['zz'])) === null, 'an unknown action is refused');
      ok(E.replay(9, 10, 11, []) === null && E.replay(4, 7, 11, []) === null && E.replay(4, 10, 11, 'x') === null, 'bad settings are refused');
    },

    testOrchardBots: () => {
      head('orchard: bots finish games by the rules');
      let done = 0, medium = 0, offers = 0, traded = 0, mine = 0;
      const games = 200;
      for (let i = 0; i < games; i++) {
        const players = 2 + (i % 3), levels = ['medium', 'easy', 'medium', 'easy'];
        const r = play(players, levels, E.ROUNDS[i % 3], 100 + i);
        if (!r.bad && r.s.phase === 'over') done++; else ok(false, 'game ' + i + ': ' + r.bad);
        r.s.acts.forEach((x) => { if (Array.isArray(x)) offers++; });
        r.s.acts.forEach((x) => { if (x === 'a') traded++; });
        mine += E.plotsOf(r.s, 0).length;
        const two = play(2, i % 2 ? ['easy', 'medium'] : ['medium', 'easy'], 15, 500 + i);
        if (two.s.phase === 'over' && E.winner(two.s) === (i % 2 ? 1 : 0)) medium++;
      }
      ok(done === games, done + ' of ' + games + ' games finished');
      ok(mine > games, 'gardens get bought');
      ok(offers > 0 && traded > 0, 'offers are made and some are accepted');
      ok(medium > games * 0.55, 'the medium bot beats the easy one (' + medium + '/' + games + ')');
    },

    testOrchardNoLimit: () => {
      head('orchard: no round limit ends on bankruptcy (#2040)');
      let s = E.newGame(3, 0, 5);
      s.round = 999; s.turn = 2; s.phase = 'buy'; s.pos[2] = 1;
      E.apply(s, 'n');
      ok(s.rounds === 0 && s.phase === 'roll' && s.round === 1000, 'no round is the last one');
      s = E.newGame(3, 0, 5);
      s.cash[0] = 5;
      E.charge(s, 0, 30);
      ok(s.out && s.out[0] && s.cash[0] === 0, 'short with nothing to sell back is bankrupt');
      s = E.newGame(3, 10, 5);
      s.cash[0] = 5;
      E.charge(s, 0, 30);
      ok(s.out && !s.out[0], 'with a round limit nobody goes out');
      s = E.newGame(3, 0, 5);
      s.out = [false, true, false]; s.phase = 'buy'; s.pos[0] = 1;
      E.apply(s, 'n');
      ok(s.turn === 2 && s.phase === 'roll', 'a bankrupt seat is skipped');
      s.out[0] = true; s.phase = 'buy'; s.pos[2] = 1;
      E.apply(s, 'n');
      ok(s.phase === 'over' && E.winner(s) === 2, 'the last one left wins');
      s = E.newGame(3, 0, 5, { humans: 1 });
      s.out = [true, false, false]; s.phase = 'buy'; s.pos[0] = 1;
      E.apply(s, 'n');
      ok(s.phase === 'over', 'the game stops when the only person is out');
      const t = E.newGame(2, 0, 5), at = E.newGame(2, 20, 5);
      t.owner[0] = at.owner[0] = 0;
      t.round = E.RISE || 1; ok(t.rounds === 0 && E.rent(t, 0) === E.rent(at, 0), 'rent is the usual one for the first rounds');
      t.round = 2 * E.RISE + 1; ok(E.rent(t, 0) === E.rent(at, 0) * 4, 'then it doubles again and again');
    },

    testOrchardLanded: () => {
      head('orchard: an offer only where you stand (#2040)');
      const s = E.newGame(2, 15, 1, { landed: true });
      s.owner[5] = 1;
      ok(!E.canOffer(s, 5) && !E.apply(s, ['o', 5]), 'not from the gate');
      s.pos[0] = E.PLOTS[5];
      ok(E.canOffer(s, 5) && E.apply(s, ['o', 5]), 'standing on it, yes');
      const free = E.newGame(2, 15, 1);
      free.owner[5] = 1;
      ok(E.canOffer(free, 5), 'by default any rival garden takes an offer');
    },

    testOrchardOptionGames: () => {
      head('orchard: bot games end under every option');
      let done = 0, games = 0, strayed = 0, offers = 0, longestGame = 0;
      [0, 10, 20].forEach((rounds) => [false, true].forEach((landed) => [2, 3, 4].forEach((players) => {
        ['medium', 'easy'].forEach((level) => {
          for (let i = 0; i < 8; i++) {
            const seed = 40 + i, rnd = rng(seed), s = E.newGame(players, rounds, seed, { landed: landed, humans: 1 });
            let n = 0;
            games++;
            while (s.phase !== 'over' && n < 3000) {
              const a = E.botAction(s, level, rnd);
              if (Array.isArray(a)) { offers++; if (landed && E.PLOTS[a[1]] !== s.pos[s.turn]) strayed++; }
              if (!E.apply(s, a)) break;
              n++;
            }
            // a limit that was silently turned back into 15 must not count as finished
            if (s.phase === 'over' && s.rounds === rounds) done++;
            longestGame = Math.max(longestGame, s.round);
            const again = E.replay(players, rounds, seed, s.acts, { landed: landed, humans: 1 });
            if (!again || again.cash.join() !== s.cash.join() || again.owner.join() !== s.owner.join()) strayed += 1000;
          }
        });
      })));
      ok(done === games && games === 288, done + ' of ' + games + ' games finished');
      ok(longestGame < 200, 'the longest took ' + longestGame + ' rounds');
      ok(offers > 0 && !strayed, offers + ' offers, every one and every replay by the rules');
    },

    testOrchardBotOffers: () => {
      head('orchard: bots ask for the gardens they want, without nagging (#2140)');
      // one garden beside the bot's own: a lane of two is reason enough, on easy too
      ['easy', 'medium'].forEach((level) => {
        const s = game({ 0: 0, 1: 1 });
        const a = E.botAction(s, level, () => 0);
        ok(Array.isArray(a) && a[0] === 'o' && a[1] === 1, level + ' asks for the neighbour of its garden: ' + JSON.stringify(a));
      });
      let s = game({ 0: 0, 1: 1 });
      E.apply(s, ['o', 1]); E.apply(s, 'd');
      const ask = (round) => { s.round = round; s.turn = 0; s.phase = 'roll'; s.offered = false; return E.botAction(s, 'medium', () => 0); };
      ok(ask(2) === 'r' && ask(8) === 'r', 'a refused garden is not asked for again soon');
      ok(Array.isArray(ask(9)), 'and may be again later');
      s = game({ 0: 0, 1: 2, 5: 1, 6: 2 }, 3);
      E.apply(s, ['o', 1]); E.apply(s, 'd');
      s.turn = 1; s.phase = 'roll'; s.offered = false;
      ok(E.botAction(s, 'medium', () => 0) === 'r', 'an owner just asked is left alone by the next bot');
      const again = game({ 1: 1 });
      ok(again.cash[0] >= E.offerPrice(again, 1) && E.botAction(again, 'medium', () => 0) === 'r', 'a garden that joins nothing is not asked for');

      // how often a person is actually asked, and that it stays rare enough
      ['easy', 'medium'].forEach((level) => {
        let games = 0, met = 0, asks = 0, rounds = 0;
        for (let i = 0; i < 100; i++) {
          const rnd = rng(900 + i), g = E.newGame(3, 15, 900 + i, { humans: 1 });
          let n = 0, mine = 0;
          while (g.phase !== 'over' && n++ < 2000) {
            // the person buys and plants freely and keeps every garden
            const who = E.actor(g);
            if (who === 0) E.apply(g, g.phase === 'roll' ? 'r' : g.phase === 'answer' ? 'd' : 'y');
            else {
              const a = E.botAction(g, level, rnd);
              if (Array.isArray(a) && g.owner[a[1]] === 0) mine++;
              E.apply(g, a);
            }
          }
          games++; asks += mine; rounds += g.round; if (mine) met++;
        }
        ok(met > games * 0.6, level + ': the person is asked in ' + met + ' of ' + games + ' games');
        ok(asks <= rounds / 2, level + ': ' + asks + ' asks in ' + rounds + ' rounds, at most one in two');
      });
    },

    testOrchardEventPace: () => {
      head('orchard: events are told and held before the next bot moves (#2140)');
      const html = fs.readFileSync(path.join(ROOT, 'www/games/orchard/index.html'), 'utf8');
      ok(/NOTABLE = \['out', 'trade', 'rent'/.test(html) && /calmTimer \? held : 0/.test(html), 'a bot waits while an event is on show');
      const src = html.slice(html.indexOf('var NOTABLE'), html.indexOf('function calm()'));
      const told = new Function(src + 'return told;')();
      const kinds = told([{ k: 'sold' }, { k: 'sold' }, { k: 'sold' }, { k: 'out' }, { k: 'rent' }]).map((e) => e.k).join();
      ok(kinds === 'out,rent,sold', 'a bankruptcy and its toll come before the sales that paid: ' + kinds);
      ok(/\.ol-event \{\s+position: fixed;/.test(html), 'the card has the width of the screen: a small phone leaves the board 120 px');
      ok(/:root\[data-motion="off"\] \.ol-event, :root\[data-motion="off"\] \.ol-cell--flash, :root\[data-motion="off"\] \.ol-delta \{ animation: none; \}/.test(html), 'the Off choice stops the effects');
    },

    testOrchardPage: () => {
      head('orchard: page, listing and awards');
      const html = fs.readFileSync(path.join(ROOT, 'www/games/orchard/index.html'), 'utf8');
      const gm = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((g) => g.id === 'orchard');
      ok(gm && gm.cat === 'board' && gm.people === 4 && gm.path === 'games/orchard/index.html', 'listed as a board game for four');
      ok(LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'named in every language, page and list alike');
      ok(html.indexOf("var ACCENT = '" + gm.color + "'") > 0, 'the page draws the listed accent');
      const icon = fs.readFileSync(path.join(ROOT, 'www/games/orchard/icon.svg'), 'utf8');
      ok(icon.indexOf('fill="' + gm.soft + '"') > 0, 'the icon sits on the soft colour');
      const used = Array.from(new Set((html.match(/C\.t\('(ol\w+)'/g) || []).map((m) => m.slice(5, -1))));
      ok(used.length > 60, used.length + ' game strings are used');
      const missing = used.filter((k) => html.split('\n        ' + k + ': ').length - 1 !== LOCALE_CODES.length);
      ok(!missing.length, 'every used string is defined once per language ' + missing.join(' '));
      ok(/landed: G\.s\.landed, elapsed/.test(html) && /landed: v\.landed === true/.test(html), 'the options are saved; an old save has neither');
      ok(/ctx\.autosave\(/.test(html) && /ctx\.loadSave\(\)/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html), 'saves, resumes and teaches');
      ok(html.indexOf("ctx.firstLevel('medium') === 'easy' ? 'easy' : 'medium'") > 0, 'a first-time player starts on the easy bot');
      const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
      const rows = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8').split('\n');
      ['ol-win', 'ol-lane', 'ol-bloom'].forEach((id) => {
        ok(core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0, id + ' is listed and can be earned');
        const row = rows.find((x) => x.indexOf("id: '" + id + "'") > 0) || '';
        ok(LOCALE_CODES.every((l) => row.indexOf(' ' + l + ": '") > 0 && row.indexOf(' d' + l + ": '") > 0), id + ' is told in every language');
      });
      ok(core.indexOf("ol: 'orchard'") > 0, 'the award prefix maps to the game');
      // the core hides [hidden] with !important, so a hidden button gave up its row and the
      // board changed size on every bot turn (#1955)
      ok(!/\b(goBtn|noBtn)\.hidden\b/.test(html) && /\.ol-actions button\.ol-off \{ visibility: hidden; \}/.test(html), 'an idle action button keeps its room');
    }
  };
};
