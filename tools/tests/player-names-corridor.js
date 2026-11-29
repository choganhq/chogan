'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1299: Corridor read the shared name of player 2 but had no way to set it, and on a
  // shared phone called seat 1 "Player 1" even with a profile name. The closing check
  // of the issue found it; every round before had counted Corridor as done.
  function testPlayerNamesCorridor() {
    head('Player names: Corridor names seat 2 in the game and shows the profile on seat 1 (#1299)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/corridor/index.html'), 'utf8');
    const at = html.indexOf('function pname('), end = html.indexOf('function finish(', at);
    ok(at > 0 && end > at, 'corridor: pname is in the page');
    const src = html.slice(at, end);
    const C = (profile) => ({
      state: { profile: { name: profile } }, num: (n) => String(n),
      t: (k, o) => '<' + k + (o && o.n ? ' ' + o.n : '') + '>',
      players: { name: (seat) => (seat === 2 ? 'Ali' : '') }
    });
    const pname = (G, profile) => vm.runInNewContext('(function (C, G) { function isBot(s) { return G.mode === "bot" && s === 1; } ' + src + ' return pname; })', {})(C(profile), G);
    ok(pname({ mode: 'people' }, 'Sara')(0) === 'Sara', 'two players: seat 1 is the profile name');
    ok(pname({ mode: 'people' }, '')(0) === '<playerN 1>', 'two players, no profile name: seat 1 reads Player 1');
    ok(pname({ mode: 'people' }, 'Sara')(1) === 'Ali', 'two players: seat 2 is the shared name');
    ok(pname({ mode: 'bot', level: 'medium' }, '')(0) === '<you>', 'against the bot seat 1 still reads You');
    const at2 = html.indexOf('function renderSide('), side = html.slice(at2, html.indexOf('modeRow.innerHTML', at2));
    const guard = (side.match(/if \((.*)\) C\.ui\.renamable\(b, 2,/) || [])[1];
    ok(!!guard, 'seat 2\'s box opens the core rename');
    const offers = (G, seat) => !!guard && vm.runInNewContext(guard, { G, seat });
    ok(offers({ mode: 'people', daily: null }, 1) === true, 'two players: seat 2 is renamable');
    ok(offers({ mode: 'people', daily: null }, 0) === false, 'seat 1 (the profile) is not');
    ok(offers({ mode: 'bot', daily: null }, 1) === false, 'not against the bot');
    ok(offers({ mode: 'bot', daily: '2026-11-29' }, 1) === false, 'not in the daily game');
  }
  return { testPlayerNamesCorridor };
};
