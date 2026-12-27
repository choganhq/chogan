'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;

  // #1965: a player asked to play Five Dice with two or more people. 2-4 share one device,
  // each with their own sheet; the solo game, its save and its records stay as they were.
  function testFiveDiceMulti() {
    head('Five Dice: two to four players on one device (#1965)');
    const E = loadEngine('fivedice', 'FiveDiceEngineFactory');
    for (const k of ['newMulti', 'seat', 'advance', 'multiOver', 'snapshot', 'restore', 'standings']) ok(typeof E[k] === 'function', 'the engine has ' + k);
    const all = typeof E.newMulti === 'function' && typeof E.restore === 'function' && typeof E.standings === 'function';

    // whole games by the real rules: random keeps and a random open row, saved and
    // restored after every step
    for (const n of [2, 3, 4]) {
      if (!all) { ok(false, n + ' players: a game cannot be played without the engine'); continue; }
      const rnd = rng(1965 + n);
      let M = E.newMulti(77 * n, n);
      const order = [], firstRolls = [];
      let restored = true, guard = 0;
      while (!E.multiOver(M) && guard++ < 200) {
        order.push(E.seat(M));
        E.roll(M);
        if (order.length <= n) firstRolls.push(M.dice.join(''));
        for (let i = 0; i < 5; i++) if (rnd() < 0.4) E.toggle(M, i);
        E.roll(M);
        const back = E.restore(JSON.parse(JSON.stringify(E.snapshot(M))));
        if (!back || JSON.stringify(E.snapshot(back)) !== JSON.stringify(E.snapshot(M)) || back.sheet !== back.sheets[E.seat(back)]) restored = false;
        else M = back;
        const open = E.CATS.filter((c) => M.sheet[c] === null);
        E.place(M, open[Math.floor(rnd() * open.length)]);
        E.advance(M);
      }
      ok(order.length === 13 * n && order.every((p, i) => p === i % n), n + ' players: 13 turns each, always in order (' + order.length + ' turns)');
      ok(M.sheets.length === n && M.sheets.every((sh) => E.CATS.every((c) => sh[c] !== null)), n + ' players: every sheet is full at the end');
      ok(restored, n + ' players: a game saved in any turn opens as it was left');
      ok(new Set(firstRolls).size === n, n + ' players: the players of one round do not get the same dice (' + firstRolls.join(' ') + ')');
      ok(E.restore(E.snapshot(M)) === null, n + ' players: a finished game is not reopened');
    }

    if (all) {
      const M = E.newMulti(5, 3);
      E.roll(M); E.place(M, 'chance'); E.advance(M);
      const good = () => JSON.parse(JSON.stringify(E.snapshot(M)));
      ok(!!E.restore(good()), 'a save one turn in is accepted');
      const bad = [
        ['a row written out of turn', (s) => { s.sheets[2].chance = 20; }],
        ['a missing sheet', (s) => { s.sheets.pop(); }],
        ['one player', (s) => { s.players = 1; s.sheets = [s.sheets[0]]; s.turn = 0; }],
        ['five players', (s) => { s.players = 5; }],
        ['a die of seven', (s) => { s.dice[0] = 7; }],
        ['a value no row can hold', (s) => { s.sheets[0].chance = 31; }]
      ];
      bad.forEach(([what, f]) => { const s = good(); f(s); ok(E.restore(s) === null, 'refused: ' + what); });
      const sh = (v) => { const o = E.newGame(1).sheet; o.chance = v; return o; };
      const st = E.standings([sh(10), sh(25), sh(10), sh(25)]);
      ok(st.map((x) => x.seat).join('') === '1302' && st.map((x) => x.place).join('') === '1133', 'standings: highest first, equal totals share a place (' + st.map((x) => x.seat + ':' + x.place).join(' ') + ')');
      // the solo game is what it was: same dice for the same seed, same save shape accepted
      const solo = E.newGame(123);
      E.roll(solo);
      ok(solo.dice.every((v, i) => v === E.die(123, 0, 0, i)) && solo.turn === undefined && solo.players === undefined && E.valid(solo) === true, 'the solo game rolls and saves as before');
    } else ok(false, 'saves and standings cannot be checked without the engine');

    const html = fs.readFileSync(path.join(ROOT, 'www/games/fivedice/index.html'), 'utf8');
    const fn = (name) => (new RegExp('\\n  function ' + name + '\\([^\\n]*\\{[^]*?\\n  \\}\\n').exec(html) || [''])[0];
    const shared = ['newShared', 'restoreShared', 'choosePlayers', 'openSettings', 'resultTitle', 'showStandings', 'passOn'];
    ok(shared.every((n) => fn(n)), 'the shared game\'s functions are in the page (' + shared.filter((n) => !fn(n)).join(', ') + ')');
    const farm = shared.filter((n) => /achievements|C\.stats|ctx\.finish|C\.coins|C\.daily/.test(fn(n)));
    ok(fn('passOn') !== '' && !farm.length, 'a shared game earns no record, award, coin or weekly point (' + (farm.join(', ') || 'none') + ')');
    ok(/function pick\(cat\)[^]*?if \(S\.players\) \{ passOn\(cat, t\); return; \}[^]*?unlock\('fd-yacht'\)/.test(html), 'a shared turn leaves pick before any award');
    ok(/return \{ keep: true, inProgress: !ended \};/.test(html) && /ctx\.store\.set\('multi', m\)/.test(html), 'the shared game has its own key and leaves the solo save alone');
    ok(/var want = dailyDate \? 1 : ctx\.store\.get\('prefs', \{\}\)\.players;/.test(html) && /if \(!dailyDate\) \{\n\s*var gear = el\('button'/.test(html), 'one player is the default, and the daily game has no player choice');
    ok(/c\.b\.classList\.toggle\('fd-turn', !ended && p === who\)/.test(html) && /C\.t\('fdTurn', \{ n: playerName\(who\) \}\)/.test(html), 'whose turn it is shows on the player boxes and in words');
    const help = fn('showHelp');
    ok(/C\.t\('fdMultiRules'\)/.test(help) && !/segmented/.test(help), 'the help explains it, without holding the choice');
    ok(LOCALE_CODES.every((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return !!m && /fdMultiRules: '/.test(m[1]) && /fdTurn: '[^']*\{n\}/.test(m[1]) && /fdWon: '[^']*\{n\}/.test(m[1]) && /fdTie: '[^']*\{n\}/.test(m[1]); }),
      'the new strings are in all ' + LOCALE_CODES.length + ' languages');
  }
  return { testFiveDiceMulti };
};
