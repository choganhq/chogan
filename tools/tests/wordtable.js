// Word Table (#2088): crossword tiles for 2-4 players on one phone. The engine is taken out of
// the shipped page and a bot finishes whole games by the same rules the buttons use.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, vm } = T;

  function packs() {
    const sandbox = { self: {} };
    const dir = path.join(T.ROOT, 'www/games/wordfold/words');
    fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox));
    return sandbox.self.WORDFOLD_WORDS;
  }

  // the first legal placement, scanning lines from the middle: words spelled from rack letters
  // and the letters already lying on that line
  function botMove(E, s, lex, words) {
    const N = E.N, rack = s.racks[s.turn];
    const empty = s.board.every((c) => !c);
    for (const word of words) {
      const need = word.length;
      for (let line = 0; line < N; line++) {
        const r = (5 + (line % 2 ? (line + 1) / 2 : -line / 2) + N) % N;
        for (const down of [0, 1]) {
          for (let at = 0; at + need <= N; at++) {
            const left = rack.slice(), placed = [];
            let fits = true;
            for (let n = 0; n < need && fits; n++) {
              const i = down ? (at + n) * N + r : r * N + at + n;
              if (s.board[i]) { fits = s.board[i].l === word[n]; continue; }
              let k = left.indexOf(word[n]);
              if (k < 0) k = left.indexOf(E.JOKER);
              if (k < 0) { fits = false; continue; }
              placed.push({ i, l: word[n], j: left[k] === E.JOKER ? 1 : 0, r: k });
              left[k] = null;
            }
            if (!fits || !placed.length || (empty && (r !== 5 || at > 5 || at + need <= 5))) continue;
            const res = E.evaluate(s.board, placed, lex);
            if (!res.error && !res.unknown.length) return placed;
          }
        }
      }
    }
    return null;
  }

  async function testWordtable() {
    head('Word Table: rules, and a bot finishes games by them');
    const E = loadEngine('wordtable', 'WordTableEngineFactory');
    const PACKS = packs();
    const langs = Object.keys(PACKS).sort();
    ok(langs.length === 12, 'twelve word lists are there (' + langs.join(' ') + ')');

    // the board: 11×11, the same from all four sides, centre left free for the first word
    const turned = (i) => (i % E.N) * E.N + (E.N - 1 - Math.floor(i / E.N));
    const marks = Object.keys(E.PREMIUM).map(Number);
    ok(marks.length > 12 && marks.every((i) => E.PREMIUM[turned(i)] === E.PREMIUM[i]) && !E.PREMIUM[E.MID],
      'the ' + marks.length + ' premium squares are symmetric and the centre is plain');

    for (const lang of langs) {
      const lex = E.lexicon(PACKS[lang], lang);
      const two = E.TWOS[lang].split(' ');
      ok(two.length > 5 && two.every((w) => E.cells(w, PACKS[lang]).length === 2),
        lang + ': every listed two-letter word is two tiles (' + two.filter((w) => E.cells(w, PACKS[lang]).length !== 2).join(' ') + ')');
      const s = E.newGame(lex, 3, 'normal', rng(7));
      const all = s.bag.concat(...s.racks);
      ok(all.length === E.TILES && all.filter((l) => l === E.JOKER).length === E.JOKERS && lex.letters.every((x) => all.includes(x.l) && x.v >= 1 && x.v <= 8),
        lang + ': ' + E.TILES + ' tiles, ' + E.JOKERS + ' jokers, every letter of the list in the bag');
    }

    const lex = E.lexicon(PACKS.en, 'en');
    const blank = () => new Array(E.N * E.N).fill(null);
    const lay = (i, word, step) => word.split('').map((l, n) => ({ i: i + n * (step || 1), l, j: 0 }));
    const err = (board, placed) => E.evaluate(board, placed, lex).error;
    ok(err(blank(), lay(E.MID, 'a')) === 'short', 'one tile alone is not a word');
    ok(err(blank(), lay(0, 'cat')) === 'center', 'the first word must cover the star');
    ok(err(blank(), [{ i: E.MID, l: 'a' }, { i: E.MID + E.N + 1, l: 't' }]) === 'line', 'tiles in two rows and columns are refused');
    ok(err(blank(), [{ i: E.MID, l: 'a' }, { i: E.MID + 2, l: 't' }]) === 'gap', 'a gap is refused');
    const first = E.evaluate(blank(), lay(E.MID - 1, 'cat'), lex);
    const val = (w) => w.split('').reduce((a, l) => a + lex.values[l], 0);
    ok(!first.error && first.points === val('cat') && first.words[0].text === 'cat' && !first.unknown.length, 'CAT on the star scores its letters (' + first.points + ')');
    const board = blank();
    lay(E.MID - 1, 'cat').forEach((t) => { board[t.i] = { l: t.l, j: 0 }; });
    ok(err(board, lay(0, 'at')) === 'connect', 'a word that touches nothing is refused');
    const more = E.evaluate(board, lay(E.MID + 2, 's'), lex);
    ok(!more.error && more.words.length === 1 && more.words[0].text === 'cats', 'one tile lengthens the word on the board');
    // premium squares count only for tiles laid this turn: (0,0) doubles the letter
    const edge = blank();
    edge[1] = { l: 'a', j: 0 }; edge[2] = { l: 't', j: 0 };
    const dl = E.evaluate(edge, lay(0, 'c'), lex);
    ok(E.PREMIUM[0] === 'l2' && dl.points === 2 * lex.values.c + lex.values.a + lex.values.t, 'a letter premium multiplies the new tile only');
    ok(E.evaluate(board, [{ i: E.MID + 2, l: 's', j: 1 }], lex).points === val('cat'), 'a joker scores nothing');

    // a turn: words outside the list need the table's consent, and nothing moves before it
    const s = E.newGame(lex, 2, 'short', rng(3));
    s.racks[0] = ['z', 'q', 'x', 'a', 'e', 'i', 'o'];
    const odd = [{ i: E.MID, l: 'z', j: 0, r: 0 }, { i: E.MID + 1, l: 'q', j: 0, r: 1 }];
    const before = JSON.stringify(s);
    ok(E.play(s, lex, odd).error === 'unknown' && JSON.stringify(s) === before, 'an unknown word changes nothing by itself');
    ok(E.play(s, lex, [{ i: E.MID, l: 'm', j: 0, r: 0 }, odd[1]]).error === 'rack', 'a tile that is not on the rack is refused');
    const done = E.play(s, lex, odd, true);
    ok(!done.error && s.scores[0] === done.points && s.turn === 1 && s.racks[0].length === E.RACK && s.board[E.MID].l === 'z', 'accepted by the players, it is played and the rack refills');

    const sw = E.newGame(lex, 2, 'short', rng(5));
    const count = sw.bag.length;
    ok(E.swap(sw, lex, [0, 1], rng(9)) && sw.racks[0].length === E.RACK && sw.bag.length === count && sw.turn === 1, 'a swap keeps both counts and ends the turn');
    const idle = E.newGame(lex, 3, 'long', rng(11));
    for (let n = 0; n < 6; n++) E.pass(idle, lex);
    ok(idle.done && idle.turnNo === 6 && idle.scores.every((x) => x === 0), 'two passes each end the game, and no score goes below zero');
    ok(!E.pass(idle, lex), 'nothing moves after the end');

    // going out: the others lose what they hold and the finisher gains it
    const out = E.newGame(lex, 2, 'long', rng(13));
    out.bag = []; out.board = board.slice(); out.racks = [['s'], ['q', 'z']]; out.scores = [10, 100];
    const end = E.play(out, lex, [{ i: E.MID + 2, l: 's', j: 0, r: 0 }]);
    const held = lex.values.q + lex.values.z;
    ok(!end.error && out.done && out.scores[0] === 10 + end.points + held && out.scores[1] === 100 - held, 'an empty rack ends the game and the leftovers change hands');

    ok(E.valid(JSON.parse(JSON.stringify(s)), lex), 'a saved game is read back');
    ok([null, {}, Object.assign({}, s, { board: [] }), Object.assign({}, s, { turn: 5 }), Object.assign({}, s, { racks: [['?'], ['1']] }), Object.assign({}, s, { v: 2 })]
      .every((bad) => !E.valid(bad, lex)), 'broken saves are refused');

    // review findings on the screen itself, each seen in a real browser first
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/wordtable/index.html'), 'utf8');
    const pause = (html.match(/C\.onPause\(function \(\) \{[\s\S]*?\n  \}\);/) || [''])[0];
    ok(/turnDialog\.close\(/.test(pause) && (html.match(/turnDialog = C\.ui\.(modal|confirm)\(/g) || []).length === 3,
      'a pause closes the joker picker and the turn questions');
    ok(/setAttribute\('data-seats', S\.seats\)/.test(html) && /\.wt-scores\[data-seats="4"\] \.wt-p span \{ font-size: \.75rem; \}/.test(html),
      'four players get smaller names, so the default ones are not cut');
    const side = (html.match(/@media \(max-height: 500px\) and \(orientation: landscape\) \{[\s\S]*?\n  \}/) || [''])[0];
    ok(/\.wt-hand \{[^}]*min-height: 0;/.test(side) && /\.wt-scores\[data-seats="4"\] \{ display: grid;/.test(side),
      'on a phone on its side the controls are compact and four names take two rows');

    let games = 0;
    for (const [lang, seats, length, seed] of [['en', 2, 'normal', 1], ['fa', 4, 'short', 2], ['de', 3, 'long', 3], ['ru', 2, 'short', 4], ['ar', 2, 'normal', 5], ['el', 4, 'normal', 6]]) {
      const L = E.lexicon(PACKS[lang], lang);
      const words = Object.keys(L.words).map((w) => w.split('')).filter((w) => w.length <= 6).sort((a, b) => b.length - a.length);
      let g = E.newGame(L, seats, length, rng(seed));
      let plays = 0, turns = 0, fine = true;
      while (!g.done && turns < 60) {
        const move = botMove(E, g, L, words);
        if (move) {
          const res = E.play(g, L, move);
          if (res.error) { fine = false; ok(false, lang + ': the move was refused: ' + res.error); break; }
          plays++;
        }
        else if (g.bag.length >= g.racks[g.turn].length) E.swap(g, L, g.racks[g.turn].map((x, i) => i), rng(seed * 100 + turns));
        else E.pass(g, L);
        turns++;
        const tiles = g.bag.length + g.racks.reduce((a, r) => a + r.length, 0) + g.board.filter(Boolean).length;
        fine = fine && tiles === E.TILES && (g.done || E.valid(JSON.parse(JSON.stringify(g)), L));
      }
      if (g.done) games++;
      ok(g.done && fine && plays >= seats * 2 && turns <= g.rounds * seats,
        lang + ', ' + seats + ' players, ' + length + ': finished in ' + turns + ' turns with ' + plays + ' words, scores ' + g.scores.join('/') + (g.done ? '' : ' (NOT finished)'));
    }
    ok(games === 6, 'all six bot games ran to the end');
  }

  return { testWordtable };
};
