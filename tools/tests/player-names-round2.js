'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1299, round two: Chess, Four in a Row, Hex, Corner to Corner and Fourfold showed
  // "Player 2" / "Black" for the second player on a shared phone and offered no way to
  // name them, while Reversi, Go and the other round-one games did. They now read the one
  // name the core keeps for seat 2 (Chogan.players) and rename it with the core's dialog.
  // Xiangqi and Shogi were left out: they have no player boxes, so a name needs a new row
  // that would push the board down.
  const read = (g) => fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
  const fnSrc = (html, name) => {
    const at = html.indexOf('function ' + name + '(');
    if (at < 0) return '';
    let d = 0;
    for (let i = html.indexOf('{', at); i < html.length; i++) {
      if (html[i] === '{') d++;
      else if (html[i] === '}' && --d === 0) return html.slice(at, i + 1);
    }
    return '';
  };
  const fakeC = (saved) => ({
    state: { profile: { name: 'Sara' } }, num: (n) => String(n),
    t: (k, o) => '<' + k + (o && o.n ? ' ' + o.n : '') + '>',
    players: { name: (seat) => (seat === 2 ? saved : '') }
  });
  // runs the page's own functions against a fake core and game state
  const run = (src, args, vals, ret) => {
    try {
      return vm.runInNewContext('(function (' + args.join(', ') + ') { ' + src + ' return ' + ret + '; })', {}).apply(null, vals);
    } catch (e) { ok(false, ret + ' did not run: ' + e.message); return () => undefined; }
  };

  // games whose seats are 0 and 1, with G.mode 'two' for a shared phone
  const SEAT_GAMES = [
    { g: 'fourrow', render: 'renderSide' },
    { g: 'hex', render: 'renderSide' },
    { g: 'corners', render: 'renderSide' },
    { g: 'fourfold', render: null }
  ];

  function testPlayerNamesRound2() {
    head('Player names, round two: more hot-seat games use the core\'s names (#1299)');
    ok(SEAT_GAMES.length === 4, 'the round-two list has four seat games plus chess');
    for (const { g, render } of SEAT_GAMES) {
      const html = read(g);
      const pn = fnSrc(html, 'pname'), can = fnSrc(html, 'canRename');
      ok(pn.length > 0, g + ': pname is in the page');
      ok(can.length > 0, g + ': canRename is in the page');
      const mk = (G, saved) => run(pn, ['C', 'G'], [fakeC(saved), G], 'pname');
      const two = mk({ mode: 'two', level: 'medium' }, 'Ali');
      ok(two(1) === 'Ali', g + ': two players, seat 2 shows the shared name (' + two(1) + ')');
      ok(two(0) === 'Sara', g + ': two players, seat 1 is the profile name (' + two(0) + ')');
      const blank = mk({ mode: 'two', level: 'medium' }, '');
      ok(blank(1) === '<playerN 2>', g + ': with no saved name seat 2 still reads "Player 2" (' + blank(1) + ')');
      const bot = mk({ mode: 'bot', level: 'medium' }, 'Ali');
      ok(/bot/.test(String(bot(1))) && bot(1).indexOf('Ali') < 0, g + ': against the bot the bot keeps its label (' + bot(1) + ')');
      const canFn = (G) => run(can, ['G'], [G], 'canRename');
      const c2 = canFn({ mode: 'two', daily: null });
      ok(c2(1) === true && c2(0) === false, g + ': two players, only seat 2 is renamable (seat 1 is the profile)');
      ok(canFn({ mode: 'bot', daily: null })(1) === false, g + ': not against the bot');
      ok(canFn({ mode: 'two', daily: '2026-11-29' })(1) === false, g + ': never in the daily game');
      ok(!/p[234]name/.test(html), g + ': keeps no player name of its own');
      ok(/C\.ui\.renamable\(|C\.ui\.renamePlayer\(2,/.test(html), g + ': renames through the core');
      if (render) {
        const r = fnSrc(html, render);
        ok(/canRename\(k\)/.test(r) && /C\.ui\.renamable\([^)]*, 2,/.test(r), g + ': ' + render + ' makes seat 2\'s box open the core rename');
      } else {
        ok(/canRename\(1\)\) C\.ui\.renamePlayer\(2,/.test(html), g + ': a tap on seat 2\'s chip opens the core rename');
        ok(/canRename\(k\) \? ' ch-tap'/.test(fnSrc(html, 'renderSide')), g + ': seat 2\'s chip shows it can be tapped');
      }
    }

    // Chess: White is player 1, Black player 2; a puzzle or the bot keeps its labels
    const html = read('chess');
    const pn = fnSrc(html, 'playerName'), can = fnSrc(html, 'canRename');
    const helpers = fnSrc(html, 'isAi') + fnSrc(html, 'isPz') + fnSrc(html, 'sideName');
    ok(pn.length > 0 && can.length > 0 && helpers.length > 0, 'chess: playerName, canRename and their helpers are in the page');
    const mk = (G, saved) => run(helpers + pn, ['C', 'G'], [fakeC(saved), G], 'playerName');
    const two = mk({ mode: 'two' }, 'Ali');
    ok(two('b') === 'Ali', 'chess: two players, Black shows the shared player-2 name (' + two('b') + ')');
    ok(two('w') === 'Sara', 'chess: two players, White is the profile name (' + two('w') + ')');
    const blank = mk({ mode: 'two' }, '');
    ok(blank('b') === '<black>' && blank('w') === 'Sara', 'chess: no saved name keeps "Black" (' + blank('b') + ')');
    const ai = mk({ mode: 'ai', human: 'w', level: 'easy' }, 'Ali');
    ok(ai('b').indexOf('Ali') < 0 && ai('w') === 'Sara', 'chess: against the bot nothing changes (' + ai('b') + ')');
    const canFn = (G) => run(helpers + can, ['G'], [G], 'canRename');
    ok(canFn({ mode: 'two' })('b') === true && canFn({ mode: 'two' })('w') === false, 'chess: two players, only Black is renamable');
    ok(canFn({ mode: 'ai' })('b') === false && canFn({ mode: 'puzzle' })('b') === false, 'chess: not against the bot or in puzzles');
    ok(/C\.ui\.renamePlayer\(2,/.test(html), 'chess: renames through the core');
    ok(/canRename\(side\)/.test(fnSrc(html, 'playerRow')), 'chess: the row of the renamable side is marked tappable');
    // the row is a fixed height above or beside the board: a long name must not wrap it
    ok(/\.cs-player__name \{[^}]*white-space: nowrap[^}]*text-overflow: ellipsis/.test(html), 'chess: a long name is cut, not wrapped onto a second line');
    // face to face turns the top row; pressing it must not turn it upright for a moment
    ok(/\.cs-player--face\.ch-tap:active \{ transform: rotate\(180deg\) scale/.test(html), 'chess: the turned row stays turned while it is pressed');
  }
  return { testPlayerNamesRound2 };
};
