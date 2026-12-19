'use strict';
// #1712: Basra, the Egyptian fishing card game
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testBasra() {
    head('Basra (#1712)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('basra', 'BasraEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/basra/index.html'), 'utf8');
    const core = T.awardCore();
    const c = (s) => E.parse(s);
    const cs = (s) => s.split(' ').filter(Boolean).map(c);
    const names = (list) => list.map(E.name).sort().join(' ');
    // a bare hand: table, both hands and what each side has taken, named by card
    const pos = (table, mine, theirs, extra) => {
      const S = E.newDeal(rng(1), 0);
      S.table = cs(table); S.hands = [cs(mine), cs(theirs)]; S.caps = [[], []]; S.basras = [0, 0];
      S.deck = (extra || '').split(' ').filter(Boolean).map(c); S.turn = 0; S.first = 0; S.lastCap = -1; S.log = []; S.done = false;
      return S;
    };
    const opt = (table, card) => E.options(cs(table), c(card)).map(names).sort();
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // the deal
    let dealOk = true, noJack = true;
    for (let s = 1; s <= 60; s++) {
      const S = E.newDeal(rng(s), s % 2);
      const all = S.deck.concat(S.table, S.hands[0], S.hands[1]);
      dealOk = dealOk && all.length === 52 && new Set(all).size === 52 && S.table.length === 4 && S.hands[0].length === 4 && S.hands[1].length === 4 && S.deck.length === 40 && S.turn === s % 2;
      noJack = noJack && !S.table.some(E.isJ);
    }
    ok(dealOk, 'a deal is 52 different cards: four on the table, four in each hand, 40 in the deck');
    ok(noJack, 'a jack never lies among the first four table cards');

    // taking
    ok(same(opt('4C 9H KS', '4D'), ['4C']), 'a card takes the card of its own rank, and a pair is forced');
    ok(same(opt('4C 4H 9H', '4D'), ['4C 4H']), 'every table card of the played rank goes with it');
    ok(same(opt('2C 3H 9H', '5D'), ['2C 3H']), 'a number card takes cards that add up to its own value');
    ok(same(opt('QC 9H 8D', 'KD'), []), 'a king cannot take a queen, and nothing to take means it is laid down');
    ok(same(opt('QC QH 9H', 'QD'), ['QC QH']), 'a queen takes only queens');
    // 6 on 1,5,2,4 (and 6): groups are 1+5 and 2+4, taken singly or together
    ok(same(opt('AC 5H 2S 4D', '6D'), [names(cs('AC 5H')), names(cs('AC 5H 2S 4D')), names(cs('2S 4D'))].sort()),
      'two groups that do not share a card may be taken together, or each alone');
    ok(same(opt('AC 2H 3S', '6D'), [names(cs('AC 2H 3S'))]), 'three cards adding up to the value make one group');
    ok(same(opt('4C 2H 2S', '4D'), [names(cs('4C')), names(cs('4C 2H 2S'))].sort()), 'a forced match may be extended by a group that adds up to the card');
    ok(same(opt('JC 9H QS', '10D'), []), 'a ten takes tens, not the jack or the queen');
    ok(same(opt('2C 9H QS KD', 'JD'), [names(cs('2C 9H QS KD'))]), 'a jack takes the whole table, queens and kings too');
    ok(same(opt('2C 9H QS', '7D'), [names(cs('2C 9H QS'))]), 'the 7 of diamonds takes the whole table');
    ok(same(opt('', 'JD'), []), 'an empty table leaves nothing to take');
    ok(same(opt('7C 7H', '7S'), [names(cs('7C 7H'))]) && same(opt('3C 4H', '7S'), [names(cs('3C 4H'))]), 'a seven takes sevens and sums to seven');

    // basra
    const P1 = pos('6D', '6C', '9H');
    const i1 = E.play(P1, c('6C'));
    ok(i1 && i1.basra && P1.basras[0] === 1 && !P1.table.length, 'clearing the table is a basra');
    const P2 = pos('2C 9H QS', 'JD', '9H');
    const i2 = E.play(P2, c('JD'));
    ok(i2 && !i2.basra && i2.noBasra === 'jack' && P2.basras[0] === 0 && P2.caps[0].length === 4, 'a jack takes the table but is never a basra');
    const P3 = pos('3C 4H', '7D', '9H');
    const i3 = E.play(P3, c('7D'));
    ok(i3 && i3.basra && P3.basras[0] === 1, 'the 7 of diamonds is a basra over numbers adding up to 10 or less');
    const P4 = pos('9C 4H', '7D', '9H');
    const i4 = E.play(P4, c('7D'));
    ok(i4 && !i4.basra && i4.noBasra === 'seven' && P4.basras[0] === 0, 'the 7 of diamonds is no basra over numbers adding up to more than 10');
    const P5 = pos('3C QH', '7D', '9H');
    const i5 = E.play(P5, c('7D'));
    ok(i5 && !i5.basra && i5.noBasra === 'seven', 'the 7 of diamonds is no basra over a queen');
    const P6 = pos('QC 4H', 'KD', '9H');
    ok(E.play(P6, c('KD')) && P6.table.length === 3 && P6.hands[0].length === 0 && P6.turn === 1 && same(names(P6.table), names(cs('QC 4H KD'))), 'a card that takes nothing joins the table and the turn passes');
    ok(E.play(pos('6D', '6C 9S', '9H'), c('9S'), cs('6D')) === null, 'a take that is not one of the allowed ways is refused');
    ok(E.play(pos('6D', '6C 9S', '9H'), c('9S')) !== null, 'a card with nothing to take is played with no set');
    ok(E.play(pos('6D 2H', '9S 6C', '9H'), c('9H')) === null, 'a card from the other hand cannot be played');

    // the end of a round and of the hand
    const R = pos('AC', 'KC', 'QC', '2D 3D 4D 5D 6D 8D 9D 10D');
    R.hands[0] = cs('KC'); R.hands[1] = cs('QC');
    E.play(R, c('KC'));
    const rr = E.play(R, c('QC'));
    ok(rr.dealt && R.hands[0].length === 4 && R.hands[1].length === 4 && R.deck.length === 0 && R.table.length === 3 && R.turn === R.first, 'when both hands are empty four more are dealt to each and nothing is added to the table');
    const L = pos('2H 5C', '9S', '9C');
    L.hands[1] = cs('9C'); L.caps[1] = cs('4S'); L.lastCap = 1;
    E.play(L, c('9S'));
    const li = E.play(L, c('9C'));
    ok(L.done && li.sweep.length === 2 && !L.table.length && L.caps[1].length === 5 && L.basras[1] === 0 && L.caps[0].length === 0, 'what is left on the table goes to the last taker and is no basra');
    ok(E.play(L, c('9C')) === null, 'a finished hand takes no more moves');

    // scoring
    const SC = pos('', '', '');
    SC.caps = [cs('AC AD JH JS 2C 10D 5C 6C'), cs('3C 4D')];
    SC.basras = [2, 0];
    const sc = E.score(SC);
    ok(sc[0].aces === 2 && sc[0].jacks === 2 && sc[0].two === 2 && sc[0].ten === 3 && sc[0].basraPts === 20 && sc[0].base === 29 && sc[1].base === 0, 'ace 1, jack 1, 2 of clubs 2, 10 of diamonds 3 and ten for a basra');
    const big = pos('', '', ''), small = pos('', '', '');
    big.caps = [cs('AC 2C 3C 4C 5C 6C 7C 8C 9C 10C JC QC KC AD 2D 3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AH'), cs('2H')]; // 27 cards
    const hr = E.handResult(big, 0);
    ok(hr.bonus[0] === 30 && hr.bonus[1] === 0 && hr.carry === 0 && hr.pts[0] === hr.score[0].base + 30, 'more than 26 cards earns 30');
    const tie = pos('', '', '');
    tie.caps = [cs('AC 2C 3C 4C 5C 6C 7C 8C 9C 10C JC QC KC AD 2D 3D 4D 5D 6D 7D 8D 9D 10D JD QD KD'), cs('AH 2H 3H 4H 5H 6H 7H 8H 9H 10H JH QH KH AS 2S 3S 4S 5S 6S 7S 8S 9S 10S JS QS KS')];
    const ht = E.handResult(tie, 0), hn = E.handResult(big, ht.carry);
    ok(ht.bonus[0] === 0 && ht.bonus[1] === 0 && ht.carry === 30 && hn.bonus[0] === 60, 'a 26-26 split carries the 30 to the next hand, which then pays 60');
    ok(E.matchWinner([101, 80], 101) === 0 && E.matchWinner([90, 100], 101) === -1 && E.matchWinner([101, 101], 101) === -1 && E.matchWinner([99, 120], 101) === 1, 'a match ends at the target with a leader, and a tie plays on');

    // taking a move back
    const U = pos('6D 2H', '9S 6C', '9H 3C');
    const before = JSON.stringify([U.table, U.hands, U.caps, U.basras, U.turn]);
    E.play(U, c('6C'));
    ok(E.undo(U) && JSON.stringify([U.table, U.hands, U.caps, U.basras, U.turn]) === before && !E.undo(U), 'taking a move back restores the position exactly');
    const UB = E.newDeal(rng(8), 0);
    const trail = JSON.stringify(UB.hands[0]);
    E.play(UB, UB.hands[0][0], (E.options(UB.table, UB.hands[0][0])[0] || null));
    const rb = E.aiMove(UB, 'medium', rng(2));
    E.play(UB, rb.card, rb.set);
    ok(E.undoTo(UB, 0) && JSON.stringify(UB.hands[0]) === trail && UB.turn === 0, 'against the computer one undo takes back its reply and your move');

    // whole games, by legal play only; cards are never lost or made
    const play = (one, two, seed) => {
      const S = E.newDeal(rng(seed), seed % 2), r = rng(seed * 7 + 1);
      let guard = 0;
      while (!S.done && guard++ < 100) {
        const level = S.turn === 0 ? one : two;
        let m;
        if (level === 'random') { const all = E.moves(S); m = all[Math.floor(r() * all.length)]; }
        else m = E.aiMove(S, level, r);
        if (!m || !E.play(S, m.card, m.set)) return null;
        const have = S.deck.length + S.table.length + S.hands[0].length + S.hands[1].length + S.caps[0].length + S.caps[1].length;
        if (have !== 52) return null;
      }
      return S;
    };
    let ended = 0, lossless = 0, wins = 0, many = 0;
    for (let g = 1; g <= 10; g++) {
      const S = play('medium', 'random', 100 + g);
      if (!S || !S.done) continue;
      ended++;
      const hr2 = E.handResult(S, 0);
      if (S.caps[0].length + S.caps[1].length === 52 && !S.table.length) lossless++;
      if (hr2.pts[0] > hr2.pts[1]) wins++;
      if (hr2.score[0].basras + hr2.score[1].basras > 0) many++;
    }
    ok(ended === 10 && lossless === 10, 'ten hands played out by the rules end with all 52 cards taken (' + ended + ' ended, ' + lossless + ' complete)');
    ok(wins >= 7, 'medium beats random moves (' + wins + ' of 10 hands)');
    ok(many >= 1, 'a basra does happen in bot play (' + many + ' hands)');
    let rand = 0;
    for (let g = 1; g <= 8; g++) { const S = play('random', 'random', 300 + g); if (S && S.done) rand++; }
    ok(rand === 8, 'random play against random play also reaches an end (' + rand + ' of 8)');
    const me = (() => { let w = 0; for (let g = 1; g <= 12; g++) { const S = play('medium', 'easy', 500 + g); if (!S) return -1; const h = E.handResult(S, 0); if (h.pts[0] >= h.pts[1]) w++; } return w; })();
    ok(me >= 6, 'medium does not fall behind easy (' + me + ' of 12 hands)');
    // hard is timed on one move only: whole games of it are too slow for CI
    const H = E.newDeal(rng(4), 0);
    const th = Date.now(), hm = E.aiMove(H, 'hard', rng(4));
    const hs = JSON.stringify(H);
    ok(!!hm && H.hands[0].indexOf(hm.card) >= 0 && Date.now() - th < 3000, 'hard answers with a legal move within its budget (' + (Date.now() - th) + ' ms)');
    E.aiMove(H, 'hard', rng(5));
    ok(JSON.stringify(H) === hs, 'thinking leaves the position as it was');
    // the computer takes a basra that is there to take
    const BA = pos('6D', '6C 9S', 'KH QS');
    ok(['medium', 'hard'].every((l) => { const m = E.aiMove(pos('6D', '6C 9S', 'KH QS'), l, rng(3)); return m && m.card === c('6C') && m.set; }), 'medium and hard clear the table for a basra when they can');

    // the daily deal
    const dd = (seed) => JSON.stringify(E.newDeal(rng(seed), 0).table);
    const days = new Set();
    for (let s = 1; s <= 30; s++) days.add(dd(s));
    ok(dd(9) === dd(9) && days.size >= 25, 'the seed fixes the deal, and seeds differ (' + days.size + ' of 30)');

    // the page
    ok(/ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html) && /ctx\.loadSave\(\)/.test(html) && /function valid\(/.test(html), 'the game saves as it goes, checks a save before using it and ends through the core');
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /reduceMotion\(\)/.test(html) && /C\.undoKey\(e\)/.test(html) && /C\.daily\('basra'/.test(html) && /C\.cards\.el\(/.test(html),
      'options behind a gear, a first-visit tutorial, reduced motion, the undo key, the daily seed and the core\'s cards');
    ok(/covered = !vsBot\(\)/.test(html) && /C\.t\('passTo'/.test(html) && /M\.mode === 'ai'/.test(html), 'two players on one phone hide the hand between turns');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['bsr-win', 'bsr-hard', 'bsr-basra'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /bsr: 'basra'/.test(fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the three awards exist and are unlocked');
    const titleOf = (id) => { const m = core.match(new RegExp("id: '" + id + "'[^\\n]*?en: '([^']+)'")); return m && m[1]; };
    const allTitles = (core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || []).map((l) => (l.match(/en: '([^']+)'/) || [])[1]);
    ok(allTitles.length > 100 && ids.every((id) => titleOf(id) && allTitles.filter((t) => t === titleOf(id)).length === 1), 'no other award shares one of their English titles');

    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/(?:^|, |\n\s*)[A-Za-z][A-Za-z0-9]*: '/g) || []).map((k) => k.replace(/[^A-Za-z0-9]/g, '')) : []]; });
    const en = blocks.find((x) => x[0] === 'en')[1];
    ok(LOCALE_CODES.length >= 13 && en.length >= 40 && blocks.every((x) => x[1].length === en.length && en.every((key) => x[1].indexOf(key) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const used = [...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]);
    const coreKeys = new Set(['you', 'easy', 'medium', 'hard', 'help', 'tutorial', 'done', 'keyboard', 'play', 'resetWarn', 'won', 'lost', 'cancel', 'settings', 'dailyDone', 'undo']);
    ok(used.length > 40 && used.every((k) => en.indexOf(k) >= 0 || coreKeys.has(k)) && en.every((k) => !coreKeys.has(k)), 'every key the page uses is defined, and none repeats a core key');

    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'basra');
    ok(!!gm && gm.people === 2 && gm.cat === 'cards' && list.filter((g) => g.id === 'basra').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'listed once, under card games, for two people, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/basra/icon.svg'), 'utf8');
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') > 0, 'the icon sits on the game\'s soft tint');
    const gamesMd = fs.readFileSync(path.join(T.ROOT, 'GAMES.md'), 'utf8');
    ok(/\n\| Basra \|/.test(gamesMd) && /\n\| بصرا \|/.test(gamesMd), 'GAMES.md has both rows');
    const fl = LOCALE_CODES.length && fs.readdirSync(path.join(T.ROOT, 'fastlane/metadata/android')).filter((d) => fs.existsSync(path.join(T.ROOT, 'fastlane/metadata/android', d, 'full_description.txt')));
    ok(fl.length === 14 && fl.every((d) => { const t = fs.readFileSync(path.join(T.ROOT, 'fastlane/metadata/android', d, 'full_description.txt'), 'utf8'); return t.length <= 4000 && /\n\* (Basra|بصرا|巴斯拉|البصرة|बसरा|Басра|Μπάσρα) /.test(t); }), 'the store text lists it in all 14 languages and fits 4000 characters');

    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (q) => q <= 0.04045 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, q, i) => a + q * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const P = lab(a), Q = lab(b); return Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]); };
    const others = list.filter((g) => g.id !== 'basra');
    const nearest = (set) => set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const sameCat = nearest(others.filter((g) => g.cat === 'cards')), any = nearest(others);
    ok(!!sameCat && sameCat[1] >= 15 && any[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent stands apart (card games: ' + sameCat[0] + ' ' + sameCat[1].toFixed(1) + ', all: ' + any[0] + ' ' + any[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 20000, 'the Basra tests finish in under 20 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testBasra };
};
