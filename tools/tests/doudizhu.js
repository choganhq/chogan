'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;

  // #1986: Dou Dizhu, one landlord against two farmers, with points only
  function testDouDizhu() {
    head('Dou Dizhu (#1986)');
    const t0 = Date.now();
    const file = path.join(ROOT, 'www/games/doudizhu/index.html');
    ok(fs.existsSync(file), 'the game page exists');
    if (!fs.existsSync(file)) return;
    const E = loadEngine('doudizhu', 'DouDizhuEngineFactory');
    const html = fs.readFileSync(file, 'utf8');
    const core = T.awardCore();

    // cards from a line such as '3 3 3 4 s B': a different suit for each copy; s and B are the jokers
    const RK = { A: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9, J: 10, Q: 11, K: 12 };
    const cs = (line) => {
      const n = {};
      return line.split(' ').map((x) => {
        if (x === 's') return E.SMALL;
        if (x === 'B') return E.BIG;
        n[x] = (n[x] || 0) + 1;
        return RK[x] * 4 + n[x] - 1;
      });
    };
    const type = (line) => { const c = E.classify(cs(line)); return c ? c.t + ':' + c.v + ':' + c.n : 'none'; };
    const all = (pairs) => { const bad = pairs.filter((p) => type(p[0]) !== p[1]); return bad.map((p) => p[0] + ' = ' + type(p[0])).join('; '); };
    const beat = (a, b) => E.beats(E.classify(cs(a)), E.classify(cs(b)));

    // ranks and combinations
    const order = cs('3 4 5 6 7 8 9 10 J Q K A 2 s B').map(E.str);
    ok(order.length === 15 && order.every((v, i) => v === i), 'the ranks go 3 to 10, J, Q, K, A, 2, small joker, big joker');
    const good = [['7', 'one:4:1'], ['B', 'one:14:1'], ['7 7', 'two:4:1'], ['7 7 7', 'three:4:1'], ['7 7 7 3', 'three1:4:1'], ['7 7 7 B', 'three1:4:1'], ['7 7 7 3 3', 'three2:4:1'],
      ['3 4 5 6 7', 'run:0:5'], ['10 J Q K A', 'run:7:5'], ['3 4 5 6 7 8 9 10 J Q K A', 'run:0:12'], ['3 3 4 4 5 5', 'pairs:0:3'], ['3 3 3 4 4 4', 'plane:0:2'],
      ['3 3 3 4 4 4 7 9', 'plane1:0:2'], ['3 3 3 4 4 4 7 7 9 9', 'plane2:0:2'], ['K K K A A A 2 s', 'plane1:10:2'], ['5 5 5 5 7 9', 'four1:2:1'],
      ['5 5 5 5 7 7 9 9', 'four2:2:1'], ['5 5 5 5', 'bomb:2:1'], ['s B', 'rocket:13:1']];
    ok(all(good) === '', 'every combination of the rules is recognised (' + good.length + '; ' + (all(good) || 'all right') + ')');
    const none = ['3 4', '3 4 5 6', 'J Q K A 2', '2 3 4 5 6', '3 3 4 4', 'K K A A 2 2', 'A A A 2 2 2', '3 3 3 5 5 5', '3 3 3 4 5', '3 3 3 s B', '5 5 5 5 s B', '5 5 5 5 7 7', '5 5 5 5 7', '3 3 3 4 4 4 7', '3 3 3 4 4 4 7 7 9', '10 J Q K s'].map((x) => [x, 'none']);
    ok(all(none) === '', 'near misses are refused: short runs, runs through a 2 or a joker, both jokers carried along, a pair as the two singles of a four (' + none.length + '; ' + (all(none) || 'all right') + ')');

    // what beats what
    ok(beat('8', '7') && beat('2', 'A') && beat('B', 's') && !beat('7', '7') && !beat('7', '8') && beat('9 9', '8 8') && !beat('9 9', '8'),
      'the same kind is beaten only by a higher rank; equal ranks do not beat, and a pair does not answer a single');
    ok(beat('4 5 6 7 8', '3 4 5 6 7') && !beat('4 5 6 7 8 9', '3 4 5 6 7') && beat('4 4 4 3', '3 3 3 A') && !beat('4 4 4 3 3', '3 3 3 A'),
      'runs must be equally long, and only the triple counts, not the card it carries');
    ok(beat('3 3 3 3', '2 2') && beat('4 4 4 4', '3 3 3 3') && !beat('3 3 3 3', '4 4 4 4') && beat('s B', '2 2 2 2') && !beat('2 2 2 2', 's B') && beat('3 3 3 3', 'A A A A 5 6') && !beat('A A A A 5 6', '3 3 3 3'),
      'a bomb beats everything but a higher bomb and the rocket; four with two cards is no bomb');

    // the move list against every subset of small hands
    let hands = 0, diff = '';
    const r0 = rng(1986);
    const low = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 24, 28, 4, 5, 52, 53];
    for (let h = 0; h < 60 && !diff; h++) {
      const pool = low.slice(), hand = [];
      while (hand.length < 9) hand.push(pool.splice(Math.floor(r0() * pool.length), 1)[0]);
      const last = h % 3 ? E.classify([cs('3'), cs('3 3'), cs('3 3 3 7')][h % 3]) : null;
      const want = new Set();
      for (let m = 1; m < 512; m++) { const c = E.classify(hand.filter((x, i) => m >> i & 1)); if (c && (!last || E.beats(c, last))) want.add(c.t + ':' + c.v + ':' + c.n); }
      const got = new Set();
      E.gen(E.count(hand), last, 1).forEach((m) => {
        const c = E.classify(E.cardsOf(hand, m));
        if (!c || c.t !== m.t || c.v !== m.v || c.n !== m.n) diff = 'unreal move ' + JSON.stringify(m); else got.add(c.t + ':' + c.v + ':' + c.n);
      });
      if ([...want].sort().join() !== [...got].sort().join()) diff = diff || 'hand ' + hand.join(' ') + ': ' + [...want].filter((x) => !got.has(x)) + ' / ' + [...got].filter((x) => !want.has(x));
      if (want.size) hands++;
    }
    ok(hands > 40 && diff === '', 'the moves offered are exactly those a search of every subset finds (' + hands + ' hands with a move; ' + (diff || 'no difference') + ')');

    // the cards carried along: never two of one rank as singles, and either joker may go when both are held
    const kick = (line, t) => {
      const hand = cs(line);
      return E.gen(E.count(hand), null).filter((m) => m.t === t).map((m) => { const c = E.cardsOf(hand, m); return { legal: !!E.classify(c), s: c.includes(E.SMALL), b: c.includes(E.BIG) }; });
    };
    const K4 = kick('5 5 5 5 7 7', 'four1'), K4b = kick('5 5 5 5 7 7 9', 'four1');
    ok(K4.length === 0 && K4b.length > 0 && K4b.every((k) => k.legal), 'four with two singles is not offered with a pair as the singles (' + K4.length + ' and ' + K4b.length + ' moves)');
    const twins = [['3 3 3 s B', 'three1'], ['5 5 5 5 7 s B', 'four1'], ['3 3 3 4 4 4 7 s B', 'plane1']].map((x) => kick(x[0], x[1]));
    ok(twins.every((ks) => ks.some((k) => k.b && !k.s) && ks.some((k) => k.s && !k.b) && ks.every((k) => k.legal && !(k.s && k.b))),
      'a hand with both jokers may carry either of them, never both (' + twins.map((ks) => ks.length).join(' ') + ' moves)');

    // the deal and the bidding
    const D = E.deal(E.newMatch(3, 1), rng(5));
    ok(D.hands.every((h) => h.length === 17) && D.kitty.length === 3 && new Set([].concat(...D.hands, D.kitty)).size === 54 && D.turn === 1 && E.valid(D),
      'each player gets 17 of the 54 cards, three are set aside, and the first bidder is the one named');
    const three = D.kitty.slice();
    ok(!E.play(D, [D.hands[1][0]]) && E.bid(D, 1) && !E.bid(D, 1) && !E.bid(D, 4) && E.bid(D, 0) && E.bid(D, 2) && D.phase === 'play' && D.lord === 0 && D.bid === 2 && D.turn === 0 &&
      D.hands[0].length === 20 && three.every((c) => D.hands[0].includes(c)) && E.valid(D),
      'bids must rise and everyone speaks once; the highest bidder takes the three cards and leads');
    const Q = E.deal(E.newMatch(3, 0), rng(6));
    ok(E.bid(Q, 3) && Q.phase === 'play' && Q.lord === 0, 'a bid of three ends the bidding at once');
    const Z = E.deal(E.newMatch(3, 0), rng(7));
    ok(E.bid(Z, 0) && E.bid(Z, 0) && E.bid(Z, 0) && Z.phase === 'redeal' && Z.deal === 0 && Z.score.join() === '0,0,0', 'three passes deal the cards again and score nothing');

    // tricks and scoring on a table with chosen hands
    const table = (hs, bid, deals) => {
      const G = E.deal(E.newMatch(deals || 3, 0), rng(1));
      G.hands = hs.map(cs); G.lord = 0; G.bid = bid; G.turn = 0; G.phase = 'play'; G.seen = [];
      return G;
    };
    const Tr = table(['7 5', '8 4', '6 9'], 1);
    ok(!E.pass(Tr) && E.play(Tr, cs('7')) && !E.play(Tr, cs('4')) && E.play(Tr, cs('8')) && E.pass(Tr) && E.pass(Tr) && Tr.turn === 1 && Tr.last === null && !E.pass(Tr),
      'the leader must play, a lower card is refused, and after two passes the last to play leads anything');
    const Lw = table(['7', '8 4', '6 9'], 3);
    ok(E.play(Lw, cs('7')) && Lw.phase === 'scored' && Lw.score.join() === '6,-3,-3' && Lw.deal === 1, 'a landlord who goes out first gets the bid from each farmer');
    const Bm = table(['3 3 3 3 7', '8', '6 9'], 2);
    ok(E.play(Bm, cs('3 3 3 3')) && E.pass(Bm) && E.pass(Bm) && E.play(Bm, cs('7')) && Bm.score.join() === '4,-2,-2', 'bombs, and farmers who never played, double nothing: points only');
    const Fw = table(['7 3', '8', '6 9'], 2, 1);
    ok(E.play(Fw, cs('7')) && E.play(Fw, cs('8')) && Fw.phase === 'over' && Fw.score.join() === '-4,2,2', 'when either farmer goes out, both farmers win; the last deal ends the match');

    // whole matches among bots, by the real rules
    const match = (seed, levels, deals) => {
      const r = rng(seed), G = E.newMatch(deals, seed % 3);
      let moves = 0, lords = 0;
      while (G.phase !== 'over') {
        E.deal(G, r);
        while (G.phase === 'bid') if (!E.valid(G) || !E.bid(G, E.botBid(G, levels[G.turn], r))) return { ok: false, moves };
        if (G.phase === 'redeal') continue;
        lords++;
        while (G.phase === 'play') {
          const m = E.botMove(G, levels[G.turn], r);
          if (!(m ? E.play(G, m) : E.pass(G)) || (G.phase !== 'over' && !E.valid(G)) || ++moves > 3000) return { ok: false, moves };
        }
      }
      return { ok: lords === deals && G.score[0] + G.score[1] + G.score[2] === 0 && G.score.some((s) => s !== 0 || deals > 1), moves, score: G.score };
    };
    const runs = [match(1, ['easy', 'easy', 'easy'], 3), match(2, ['medium', 'medium', 'medium'], 3), match(3, ['hard', 'hard', 'hard'], 1), match(4, ['hard', 'easy', 'medium'], 3)];
    ok(runs.length === 4 && runs.every((g) => g.ok && g.moves > 10), 'bot matches at every level end with only legal moves, a valid state after each and scores that sum to zero (moves ' + runs.map((g) => g.moves).join(' ') + ')');
    let sum = 0;
    for (let s = 0; s < 16; s++) { const m = match(100 + s, ['medium', 'easy', 'easy'], 3); sum += m.ok ? m.score[0] : -99; }
    ok(sum > 0, 'the medium bot ends above two easy ones over 48 deals (' + sum + ' points)');
    const H = E.deal(E.newMatch(3, 0), rng(9)); E.bid(H, 3);
    const hs = E.hints(H);
    ok(hs.length > 3 && hs.every((h) => !!E.canPlay(H, h)), 'every hint is a legal play (' + hs.length + ')');
    // a bot must not look into other hands: swapping what it cannot see changes nothing
    const S1 = E.deal(E.newMatch(3, 0), rng(12)); E.bid(S1, 3);
    const S2 = JSON.parse(JSON.stringify(S1)); S2.hands[1] = S1.hands[2].slice(); S2.hands[2] = S1.hands[1].slice();
    ok(['easy', 'medium', 'hard'].every((l) => JSON.stringify(E.botMove(S1, l, rng(3))) === JSON.stringify(E.botMove(S2, l, rng(3)))), 'the bots play from their own cards and the open ones: swapping the hidden hands changes no move');

    // the daily deal
    const one = JSON.stringify(E.deal(E.newMatch(3, 0), rng(4242)));
    ok(one === JSON.stringify(E.deal(E.newMatch(3, 0), rng(4242))) && one !== JSON.stringify(E.deal(E.newMatch(3, 0), rng(4243))) &&
      /C\.daily\('doudizhu', M\.daily \+ '\|' \+ G\.deal \+ '\|' \+ G\.redeals\)\.rng/.test(html) && /C\.daily\('doudizhu', \[M\.daily, 'bot',/.test(html),
      'the same seed deals the same cards, and the daily seeds every deal and every bot from the date');

    // saves
    const V = JSON.parse(JSON.stringify(Tr)), W = JSON.parse(JSON.stringify(H));
    const bad = (f) => { const x = JSON.parse(JSON.stringify(W)); f(x); return !E.valid(x); };
    ok(E.valid(W) && !E.valid(V) && !E.valid(null) && !E.valid({}) && bad((x) => { x.hands[0].pop(); }) && bad((x) => { x.hands[1][0] = x.hands[0][0]; }) && bad((x) => { x.hands[1][0] = 54; }) &&
      bad((x) => { x.lord = 5; }) && bad((x) => { x.bid = 0; }) && bad((x) => { x.score = [1, 1, 1]; }) && bad((x) => { x.deal = 3; }) && bad((x) => { x.said = ['x', null, null]; }),
      'a save is checked before it is restored (missing, doubled or foreign cards, landlord, bid, scores, deals)');
    ok(/ctx\.autosave\(/.test(html) && /ctx\.store\./.test(html) && !/localStorage/.test(html), 'progress is saved through the core, never localStorage directly');

    // A reload in the 0.9 s after the last card lost the match: nothing was recorded until the dialog came
    const cut = (s, a, b) => { const i = s.indexOf(a), j = i < 0 ? -1 : s.indexOf(b, i); return j < 0 ? '' : s.slice(i, j); };
    const end = cut(html, 'function dealEnd() {', 'function sideWon()');
    let log = [];
    if (end) {
      const run = (phase) => {
        log = [];
        new Function('M', 'C', 'stopBot', 'save', 'finish', 'showDeal', 'setTimeout', 'status', 'var botTimer = null;' + end + 'dealEnd();')(
          { G: { phase, gain: [2, -1, -1], lord: 0, bid: 1 } }, { cards: { pace: (x) => x }, achievements: { unlock() {} }, audio: { sfx() {} }, ui: { burst() {} } },
          () => {}, () => log.push('save'), (w) => log.push('finish ' + w), () => log.push('deal'), () => { log.push('timer'); return 1; }, null);
        return log.join();
      };
      log = [run('over'), run('scored')];
    }
    ok(log.join(' | ') === 'finish 900 | save,timer' && /wait: look,/.test(cut(html, 'function finish(look) {', '\n  }\n')),
      'the last card of a match records it at once and only its dialog waits; between deals the match is saved (' + log.join(' | ') + ')');
    const fin = cut(core, 'finish: function (o) {', 'lastResult: function').replace(/,\s*$/, ''), hide = cut(core, 'function hideResultBtn() {', '// The bar floats');
    const seen = [], timers = {};
    let ids = 0;
    if (fin && hide) {
      const node = () => ({ appendChild() {}, classList: { add() {} } });
      const api = new Function('log', 'node', 'setTimeout', 'clearTimeout', "var lastFinish, resultBtn, afterBar, reopenResult, waiting = null, standalone = true, cfg = { id: 'x' }, state = { settings: {} }, el = node;" +
        "var ctx = { clearSave: function () { log.push('clear'); } }, statsApi = { record: function () { log.push('record'); return {}; } }, audioApi = { sfx: function (n) { log.push(n); } };" +
        "var ui = { confetti: function () {}, modal: function () { log.push('dialog'); return {}; } }, Chogan = { t: String, num: String, icon: node, haptic: function () {} };" +
        hide + 'return { ' + fin + ', hide: hideResultBtn };')(seen, node, (f, ms) => { timers[++ids] = { f, ms }; return ids; }, (id) => { delete timers[id]; });
      api.finish({ won: true }); seen.push('|');
      api.finish({ won: true, wait: 900 }); seen.push('|');
      Object.keys(timers).forEach((id) => { const q = timers[id]; delete timers[id]; seen.push(q.ms); q.f(); }); seen.push('|');
      api.finish({ won: false, wait: 900 }); api.hide(); seen.push(Object.keys(timers).length);
    }
    ok(seen.join() === 'record,clear,win,dialog,|,record,clear,|,900,win,dialog,|,record,clear,0',
      'the core records a finished round and drops its save before the wait, shows the dialog after it, and a new round cancels a dialog still to come (' + seen.join() + ')');

    // the hand must be seen whole on a short phone: the last row lay under the edge at 360x640, 390x664 and 740x360
    const css = cut(html, '<style>', '</style>');
    ok(/@container game \(max-height: 660px\) \{\s*\.dz-wrap \{ --cw: clamp\(44px,/.test(css) && /@container game \(max-height: 575px\) \{\s*\.dz-wrap \{ --table-rows: 1; \}/.test(css) &&
      /@container game \(min-aspect-ratio: 4 \/ 3\) and \(max-height: 560px\)/.test(css) && /--table-rows/.test(cut(html, 'function renderField', '\n  }\n')) && /\.ch-nocq \.dz-wrap \{ --cw: clamp\(44px, 12vw/.test(css),
      'short screens get smaller tables and gaps, one row on the table, and an old WebView a card width it can read');

    // the page
    const aw = ['ddz-win', 'ddz-land', 'ddz-hard'];
    ok(aw.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2), 'the three awards exist once in the core and are unlocked by the page');
    ok(/\bddz: 'doudizhu'/.test(core), 'the award prefix maps to the game');
    const ach = core.split('\n').filter((l) => /^\s*\{ id: '[a-z0-9-]+',\s+icon:/.test(l));
    const dupes = [];
    LOCALE_CODES.forEach((lang) => {
      const re = new RegExp('[{,]\\s+' + lang + ": '([^']*)'");
      const titles = ach.map((l) => (l.match(re) || [])[1]);
      ach.forEach((l, k) => {
        if (!/id: 'ddz-/.test(l)) return;
        if (!titles[k]) dupes.push(lang + ':missing');
        else if (titles.filter((x) => x === titles[k]).length > 1) dupes.push(lang + ':' + titles[k]);
      });
    });
    ok(ach.length > 100 && ach.filter((l) => /id: 'ddz-/.test(l)).length === 3 && dupes.length === 0, 'the award titles exist in every language and no other award uses them (' + (dupes.join(', ') || 'none') + ')');
    ok(/ArrowRight/.test(html) && /'Enter'/.test(html) && /e\.key === ' '/.test(html) && /C\.keyIs\(e, 'h'\)/.test(html) && /C\.keyIs\(e, 'p'\)/.test(html) && /humanBid\(Number\(e\.key\)\)/.test(html),
      'the arrows and Space lift cards, Enter plays, H hints, P passes and 1 to 3 bid');
    ok(/cardSpeed: true/.test(html) && /C\.cards\.speedRow\(\)/.test(html) && /C\.cards\.deckRow\(\)/.test(html) && /C\.ui\.reduceMotion\(\)/.test(html) && /C\.ui\.fly\(/.test(html),
      'the speed and the deck settings are the core\'s, and cards fly unless the system asks for less motion');
    const sm = html.match(/strings: \{\n([\s\S]*?)\n {4}\}\n {2}\}\);/);
    const langs = {};
    if (sm) sm[1].split(/\n {6}(?=[a-z]{2}: \{)/).forEach((blk) => { const m = blk.match(/^\s*([a-z]{2}): \{/); if (m) langs[m[1]] = (blk.match(/\b([A-Za-z0-9]+): '/g) || []).map((k) => k.slice(0, -3)).sort().join(); });
    const codes = Object.keys(langs);
    ok(LOCALE_CODES.length >= 10 && LOCALE_CODES.every((l) => langs[l]) && codes.length === LOCALE_CODES.length && codes.every((l) => langs[l] === langs.fa),
      'the strings exist in every language (' + codes.join(' ') + ') with the same keys');
    const ownKeys = (langs.fa || '').split(',');
    const used = (html.match(/C\.t\('([A-Za-z0-9]+)'/g) || []).map((k) => k.slice(5, -1));
    const coreKeys = ['again', 'best', 'score', 'help', 'daily', 'dailyDone', 'newGame', 'resetWarn', 'keyboard', 'tutorial', 'done', 'won', 'lost', 'moves', 'time', 'play', 'next', 'undo', 'settings', 'close'];
    ok(ownKeys.length > 30 && ownKeys.every((k) => coreKeys.indexOf(k) < 0), 'no game string is named like a core string');
    const unused = ownKeys.filter((k) => used.indexOf(k) < 0);
    const missing = used.filter((k) => ownKeys.indexOf(k) < 0 && coreKeys.indexOf(k) < 0 && !new RegExp("\\b" + k + ": '").test(core));
    ok(used.length > 20 && missing.length === 0, 'every literal key the page reads exists in its strings or the core (' + (missing.join(', ') || 'none missing') + ')');
    ok(unused.length === 0, 'every string of the game is read by the page (' + (unused.join(', ') || 'none unused') + ')');
    const help = (html.match(/function showHelp\(\) \{([\s\S]*?)\n {2}\}/) || [])[1] || '';
    ok(/C\.icon\('gear', 20\)/.test(html) && help.length > 0 && !/segmented|speedRow|deckRow/.test(help) && /C\.t\('rulesDeal'\)/.test(help) && /C\.t\('rulesScore'\)/.test(help) && /setsList\(\)/.test(help),
      'the options sit behind a gear; help holds the rules, every combination and the keys');
    const show = [...((html.match(/var SHOW = (\[[\s\S]*?\]);/) || [])[1] || '').matchAll(/\['(\w+)', '([^']*)'\]/g)].map((m) => [m[1], m[2] || 's B']);
    ok(show.length === 14 && show.every((x) => type(x[1]).split(':')[0] === x[0]), 'each example in the help is the combination it is named after (' + show.length + ')');

    // the list and the colours
    const list = T.games();
    const gm = list.find((g) => g.id === 'doudizhu');
    ok(!!gm && gm.cat === 'cards' && gm.people === 1 && list.filter((g) => g.id === 'doudizhu').length === 1, 'Dou Dizhu is listed once, as a card game for one player');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'its name and summary exist in every language, and the page uses the same names');
    const others = list.filter((g) => g.id !== 'doudizhu');
    ok(!!gm && LOCALE_CODES.every((l) => others.every((g) => g.name[l].toLowerCase() !== gm.name[l].toLowerCase())), 'no other game has the same name in any language');
    const iconFile = path.join(ROOT, 'www/games/doudizhu/icon.svg');
    const icon = fs.existsSync(iconFile) ? fs.readFileSync(iconFile, 'utf8') : '';
    ok(!!gm && icon.indexOf('<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>') >= 0, 'the icon sits on the game\'s soft tint');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (q) => q <= 0.04045 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4);
    const lumC = (x) => rgb(x).map(lin).reduce((s, q, i) => s + q * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const P2 = lab(x), Q2 = lab(y); return Math.hypot(P2[0] - Q2[0], P2[1] - Q2[1], P2[2] - Q2[2]); };
    const nearest = (set) => gm && set.length ? set.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0] : ['none', 0];
    const nCards = nearest(others.filter((g) => g.cat === 'cards')), nAll = nearest(others);
    ok(!!gm && nCards[1] >= 15 && nAll[1] >= 8 && 1.05 / (lumC(gm.color) + 0.05) >= 4.5 && html.indexOf("accent: '" + gm.color + "'") > 0,
      'the accent differs by ΔE ≥ 15 from every card game (nearest ' + nCards[0] + ', ' + (nCards[1] || 0).toFixed(1) + ') and ≥ 8 from all others (nearest ' + nAll[0] + ', ' + (nAll[1] || 0).toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    ok(Date.now() - t0 < 3000, 'the Dou Dizhu tests finish in under 3 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testDouDizhu };
};
