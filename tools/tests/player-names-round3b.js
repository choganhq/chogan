'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1299, final round (part b): Air Hockey, Ping Pong, Gorillas, Tanks, Pool, Snooker,
  // Bowling, Darts, Chain Reaction, Carrom and Button Football showed "Player 2" (and
  // "Player 3/4" in Chain Reaction) on a shared phone with no way to name them, while
  // the board games already used the core's names. They now read the names the core
  // keeps (Chogan.players) and rename them with the core's dialog, only in pass-and-play.
  // Pasur is not here: it has no second human, the rival is always the bot.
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
  const NAMES = { 2: 'Ali', 3: 'Mina', 4: 'Reza' };
  const fakeC = (saved) => ({
    state: { profile: { name: 'Sara' } }, num: (n) => String(n),
    t: (k, o) => '<' + k + (o && o.n ? ' ' + o.n : '') + '>',
    players: { name: (seat) => (saved ? NAMES[seat] || '' : '') }
  });
  const run = (src, args, vals, ret) => {
    try {
      return vm.runInNewContext('(function (' + args.join(', ') + ') { ' + src + ' return ' + ret + '; })', {}).apply(null, vals);
    } catch (e) { ok(false, ret + ' did not run: ' + e.message); return () => undefined; }
  };

  // v: the page's game-state variable; two/bot: a pass-and-play and a vs-bot game;
  // p1/p2: seat numbers as the page counts them; blank: seat 2's label with no saved name;
  // render: the function that builds the player boxes; css: the name's class
  const GAMES = [
    { g: 'airhockey', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<playerN 2>', render: 'renderPlayers', css: 'ah-player__name' },
    { g: 'pingpong', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<playerN 2>', render: 'renderPlayers', css: 'pp-player__name' },
    { g: 'gorillas', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<playerN 2>', render: 'renderPlayers', css: 'gz-player__name' },
    { g: 'tanks', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<playerN 2>', render: 'renderPlayers', css: 'tk-player__name' },
    { g: 'carrom', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<cmPlayerN 2>', render: 'renderPlayers', css: 'cm-player__name' },
    { g: 'football', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<fbPlayerN 2>', render: 'renderPlayers', css: 'fb-player__name' },
    { g: 'eightball', v: 'F', two: { mode: '2p' }, bot: { mode: 'ai', level: 'medium' }, p1: 0, p2: 1, blank: '<player2>', render: 'drawPlayers', css: 'eb-player__name' },
    { g: 'snooker', v: 'F', two: { mode: '2p' }, bot: { mode: 'ai', level: 'medium' }, p1: 0, p2: 1, blank: '<player2>', render: 'drawPlayers', css: 'sn-player__name' },
    { g: 'bowling', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<playerN 2>', render: 'drawCards', css: 'bw-card__who span' },
    { g: 'darts', v: 'G', two: { mode: 'people' }, bot: { mode: 'bot', level: 'medium' }, p1: 0, p2: 1, blank: '<playerN 2>', render: 'drawPlayers', css: 'dt-player__name span' },
    { g: 'chain', v: 'G', two: { mode: 'people', players: 4 }, bot: { mode: 'bots', players: 2, level: 'medium' }, p1: 1, p2: 2, blank: '<playerN 2>', render: 'drawPlayers', css: 'cr-player__name' }
  ];

  function testPlayerNamesRound3b() {
    head('Player names, final round b: action, cue and party games use the core\'s names (#1299)');
    ok(GAMES.length === 11, 'eleven games in this round');
    for (const x of GAMES) {
      const html = read(x.g);
      const pn = fnSrc(html, 'isBot') + fnSrc(html, 'pname'), can = fnSrc(html, 'canRename');
      ok(fnSrc(html, 'pname').length > 0, x.g + ': pname is in the page');
      ok(can.length > 0, x.g + ': canRename is in the page');
      const mk = (st, saved) => run(pn, ['C', x.v], [fakeC(saved), Object.assign({ daily: null }, st)], 'pname');
      const two = mk(x.two, true);
      ok(two(x.p2) === 'Ali', x.g + ': two players, seat 2 shows the shared name (' + two(x.p2) + ')');
      ok(two(x.p1) === 'Sara', x.g + ': two players, seat 1 is the profile name (' + two(x.p1) + ')');
      const blank = mk(x.two, false);
      ok(blank(x.p2) === x.blank, x.g + ': with no saved name seat 2 still reads ' + x.blank + ' (' + blank(x.p2) + ')');
      const bot = mk(x.bot, true);
      ok(String(bot(x.p2)).indexOf('Ali') < 0 && /bot|Bot|rival/.test(String(bot(x.p2))), x.g + ': against the bot the bot keeps its label (' + bot(x.p2) + ')');
      const canFn = (st) => run(can, [x.v], [st], 'canRename');
      const c2 = canFn(Object.assign({ daily: null }, x.two));
      ok(c2(x.p2) === true && c2(x.p1) === false, x.g + ': two players, seat 2 is renamable and seat 1 (the profile) is not');
      ok(canFn(Object.assign({ daily: null }, x.bot))(x.p2) === false, x.g + ': not against the bot');
      // the daily game is a solo or vs-bot game in every one of these; it must never offer a rename
      const daily = x.v === 'F' ? { mode: 'daily', daily: '2026-11-29' } : Object.assign({}, x.two, { daily: '2026-11-29' });
      ok(canFn(daily)(x.p2) === false, x.g + ': never in the daily game');
      ok(!/p[234]name/.test(html), x.g + ': keeps no player name of its own');
      const r = fnSrc(html, x.render);
      ok(/canRename\(/.test(r) && /C\.ui\.renamable\(/.test(r), x.g + ': ' + x.render + ' makes the renamable box open the core rename');
      const esc = x.css.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rule = (html.match(new RegExp('\\n\\s*\\.' + esc + ' \\{[^}]*\\}')) || [''])[0];
      ok(/white-space: nowrap/.test(rule) && /text-overflow: ellipsis/.test(rule), x.g + ': a long name is cut, not wrapped (.' + x.css + ')');
    }

    // Chain Reaction: players 3 and 4 on a shared phone get their own names too
    const ch = read('chain');
    const chPn = (st) => run(fnSrc(ch, 'isBot') + fnSrc(ch, 'pname'), ['C', 'G'], [fakeC(true), Object.assign({ daily: null }, st)], 'pname');
    const four = chPn({ mode: 'people', players: 4 });
    ok(four(3) === 'Mina' && four(4) === 'Reza', 'chain: players 3 and 4 show their shared names (' + four(3) + ', ' + four(4) + ')');
    const bots4 = chPn({ mode: 'bots', players: 4, level: 'medium' });
    ok(bots4(3).indexOf('Mina') < 0 && bots4(1) === 'Sara', 'chain: with bots, bot seats keep their labels (' + bots4(3) + ')');
    const chCan = run(fnSrc(ch, 'canRename'), ['G'], [{ mode: 'people', players: 4, daily: null }], 'canRename');
    ok(chCan && chCan(3) === true && chCan(4) === true, 'chain: players 3 and 4 are renamable');
    ok(/C\.ui\.renamable\(box, p,/.test(fnSrc(ch, 'drawPlayers')), 'chain: each box renames its own seat, not always seat 2');

    // Tanks: a two-phone game's other seat is the remote player and is never renamed here
    const tk = read('tanks');
    const tkCan = run(fnSrc(tk, 'canRename'), ['G'], [{ mode: 'net', side: 0, daily: null }], 'canRename');
    ok(tkCan && tkCan(1) === false && tkCan(0) === false, 'tanks: no seat is renamable in a two-phone game');
    const tkPn = run(fnSrc(tk, 'isBot') + fnSrc(tk, 'pname'), ['C', 'G'], [fakeC(true), { mode: 'net', side: 0, peerName: 'Kian' }], 'pname');
    ok(tkPn(1) === 'Kian', 'tanks: the other phone keeps its own name (' + tkPn(1) + ')');

    // Air Hockey and Ping Pong capture the pointer on the whole game area; a tap on a
    // player box must reach the box, not start a paddle drag (and lose the click)
    for (const g of ['airhockey', 'pingpong']) {
      ok(read(g).indexOf("e.target.closest('button, .ch-badge, .ch-tap')") > 0, g + ': the paddle drag leaves a tappable player box alone');
    }

    // Pasur has no human second player: no mode setting, the rival is always the bot
    const pa = read('pasur');
    ok(/E\.aiMove\(/.test(pa) && !/mode === '|mode: '/.test(pa) && !/players\.name\(/.test(pa), 'pasur: the rival is always the bot, so there is no name to give');
  }
  return { testPlayerNamesRound3b };
};
