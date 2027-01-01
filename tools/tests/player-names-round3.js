'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1299, round three: eleven more games with two or more people on one phone still showed
  // "Player 2" (or only a colour) and offered no way to name them. They now read the names the
  // core keeps for seats 2 to 4 (Chogan.players) and rename them with the core's dialog.
  // Xiangqi and Shogi have no player boxes, so their status line carries the name instead
  // of a new row that would push the board down.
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
    players: { name: (seat) => (saved && saved[seat]) || '' }
  });
  // runs the page's own functions against a fake core and game state
  const run = (src, args, vals, ret) => {
    try {
      return vm.runInNewContext('(function (' + args.join(', ') + ') { ' + src + ' return ' + ret + '; })', {}).apply(null, vals);
    } catch (e) { ok(false, ret + ' did not run: ' + e.message); return () => undefined; }
  };
  const NAMES = { 2: 'Ali', 3: 'Reza', 4: 'Mina' };

  // seats 0 and 1, G.mode 'two' on a shared phone, 'bot' against the bot
  const TWO = ['senet', 'pushout', 'apiary', 'hillside', 'dicelands'];
  // up to four seats, any of which may be a person
  const MANY = [
    { g: 'ludo', people: { mode: 'people', players: 4, kinds: ['h', 'h', 'h', 'h'] }, bots: { mode: 'bots', players: 4, level: 'medium', kinds: ['h', 'b', 'b', 'b'] } },
    { g: 'snakes', people: { mode: 'people', players: 4 }, bots: { mode: 'bots', players: 4 } },
    { g: 'goose', people: { players: 4, seats: ['person', 'person', 'person', 'person'] }, bots: { players: 4, seats: ['person', 'bot', 'bot', 'bot'] } }
  ];

  function testPlayerNamesRound3() {
    head('Player names, round three: the rest of the hot-seat games use the core\'s names (#1299)');
    ok(TWO.length === 5 && MANY.length === 3, 'the round-three list has five two-seat games, three party games, Link Up, Xiangqi and Shogi');

    for (const g of TWO) {
      const html = read(g);
      const pn = fnSrc(html, 'pname'), can = fnSrc(html, 'canRename');
      ok(pn.length > 0, g + ': pname is in the page');
      ok(can.length > 0, g + ': canRename is in the page');
      const mk = (G, saved) => run(pn, ['C', 'G'], [fakeC(saved), G], 'pname');
      const two = mk({ mode: 'two', level: 'medium', human: 0 }, NAMES);
      ok(two(1) === 'Ali', g + ': two players, seat 2 shows the shared name (' + two(1) + ')');
      ok(two(0) === 'Sara', g + ': two players, seat 1 is the profile name (' + two(0) + ')');
      const blank = mk({ mode: 'two', level: 'medium', human: 0 }, {});
      ok(blank(1) === '<playerN 2>', g + ': with no saved name seat 2 still reads "Player 2" (' + blank(1) + ')');
      const bot = mk({ mode: 'bot', level: 'medium', human: 0 }, NAMES);
      ok(/bot/i.test(String(bot(1))) && String(bot(1)).indexOf('Ali') < 0, g + ': against the bot the bot keeps its label (' + bot(1) + ')');
      const canFn = (G) => run(can, ['G'], [G], 'canRename');
      const c2 = canFn({ mode: 'two', daily: null });
      ok(c2(1) === true && c2(0) === false, g + ': two players, only seat 2 is renamable (seat 1 is the profile)');
      ok(canFn({ mode: 'bot', daily: null })(1) === false, g + ': not against the bot');
      ok(canFn({ mode: 'two', daily: '2026-11-29' })(1) === false, g + ': never in the daily game');
      ok(!/p[234]name/.test(html), g + ': keeps no player name of its own');
      const side = fnSrc(html, 'renderSide');
      ok(/canRename\(k\)/.test(side) && /C\.ui\.renamable\(/.test(side) && /, 2, \{ placeholder: C\.t\('playerN', \{ n: C\.num\(2\) \}\), onDone: render \}/.test(side),
        g + ': renderSide makes seat 2 open the core rename and redraws after it');
    }

    for (const { g, people, bots } of MANY) {
      const html = read(g);
      // Ludo numbers its people among themselves (#2110), through helpers the other games lack
      const pn = fnSrc(html, 'rankOf') + fnSrc(html, 'countOf') + fnSrc(html, 'pname'), isBot = fnSrc(html, 'isBot');
      const can = fnSrc(html, 'rankOf') + fnSrc(html, 'canRename');
      ok(pn.length > 0 && can.length > 0 && isBot.length > 0, g + ': pname, canRename and isBot are in the page');
      const mk = (G, saved) => run(isBot + pn, ['C', 'G'], [fakeC(saved), G], 'pname');
      const ppl = mk(Object.assign({ daily: null }, people), NAMES);
      ok(ppl(1) === 'Ali' && ppl(2) === 'Reza' && ppl(3) === 'Mina', g + ': people on one phone, seats 2 to 4 show their shared names (' + [ppl(1), ppl(2), ppl(3)].join(', ') + ')');
      ok(ppl(0) === 'Sara', g + ': seat 1 is the profile name (' + ppl(0) + ')');
      const blank = mk(Object.assign({ daily: null }, people), {});
      ok(blank(2) === '<playerN 3>', g + ': with no saved name seat 3 still reads "Player 3" (' + blank(2) + ')');
      const vb = mk(Object.assign({ daily: null }, bots), NAMES);
      ok([1, 2, 3].every((s) => /bot/i.test(String(vb(s))) && !/Ali|Reza|Mina/.test(String(vb(s)))), g + ': bots keep their labels (' + [vb(1), vb(2), vb(3)].join(', ') + ')');
      const canFn = (G) => run(isBot + can, ['G'], [G], 'canRename');
      const cp = canFn(Object.assign({ daily: null }, people));
      ok(cp(0) === false && cp(1) === true && cp(2) === true && cp(3) === true, g + ': people on one phone, seats 2 to 4 are renamable and seat 1 is not');
      const cb = canFn(Object.assign({ daily: null }, bots));
      ok([0, 1, 2, 3].every((s) => cb(s) === false), g + ': no seat is renamable against bots');
      if (g === 'ludo') ok(canFn({ mode: 'people', players: 2, daily: '2026-11-29', kinds: ['h', 'h'] })(1) === false, g + ': never in the daily game');
      if (g === 'goose') {
        const mix = canFn({ players: 3, seats: ['person', 'bot', 'person'] });
        ok(mix(1) === false && mix(2) === true, g + ': with mixed seats only the people are renamable');
      }
      // Ludo's name slot is the person's place among the people, not the colour's seat (#2110)
      const slot = g === 'ludo' ? 'rankOf\\(seat\\) \\+ 1' : 'seat \\+ 1';
      ok(new RegExp("canRename\\(seat\\)\\) C\\.ui\\.renamable\\(box, " + slot + ", \\{ placeholder: C\\.t\\('playerN', \\{ n: C\\.num\\(" + slot + "\\) \\}\\), onDone: render \\}").test(fnSrc(html, 'drawPlayers')), g + ': each person\'s box opens the core rename for its own seat');
    }

    // Link Up: two players, or two teams of two in the four-player game
    {
      const html = read('linkup');
      const pn = fnSrc(html, 'pname'), can = fnSrc(html, 'canRename');
      ok(pn.length > 0 && can.length > 0, 'linkup: pname and canRename are in the page');
      const mk = (G, saved) => run(pn, ['C', 'G'], [fakeC(saved), G], 'pname');
      const four = mk({ mode: 'four', level: 'medium' }, NAMES);
      ok(four(0) === 'Sara' && four(1) === 'Ali' && four(2) === 'Reza' && four(3) === 'Mina', 'linkup: four players show the profile and the three shared names');
      const two = mk({ mode: 'two', level: 'medium' }, {});
      ok(two(1) === '<playerN 2>', 'linkup: with no saved name seat 2 still reads "Player 2" (' + two(1) + ')');
      const bot = mk({ mode: 'bot', level: 'medium' }, NAMES);
      ok(/bot/.test(bot(1)) && bot(1).indexOf('Ali') < 0, 'linkup: against the bot the bot keeps its label (' + bot(1) + ')');
      const canFn = (G) => run(can, ['G'], [G], 'canRename');
      const c4 = canFn({ mode: 'four', daily: null });
      ok(!c4(0) && c4(1) && c4(2) && c4(3), 'linkup: four players, seats 2 to 4 are renamable');
      ok(canFn({ mode: 'two', daily: null })(1) === true && canFn({ mode: 'bot', daily: null })(1) === false, 'linkup: two players yes, the bot no');
      ok(canFn({ mode: 'two', daily: '2026-11-29' })(1) === false, 'linkup: never in the daily game');
      const side = fnSrc(html, 'renderSide');
      ok(/renameOn\(el\('span', \{ text: pname\(k\) \}\), k\)/.test(side) && /renameOn\(el\('span', \{ text: pname\(k \+ 2\) \}\), k \+ 2\)/.test(side),
        'linkup: in the four-player game each name in a team box renames its own seat');
      ok(/four \? box : renameOn\(box, k\)/.test(side), 'linkup: in the two-player game the whole box is the control');
      ok(/C\.ui\.renamable\(node, seat \+ 1,/.test(fnSrc(html, 'renameOn')), 'linkup: renames through the core');
    }

    // Xiangqi and Shogi: no player boxes, so the status line names the side to move
    for (const { g, p1, p2, pre } of [{ g: 'xiangqi', p1: 'r', p2: 'b', pre: 'xq' }, { g: 'shogi', p1: 0, p2: 1, pre: 'sg' }]) {
      const html = read(g);
      const pn = fnSrc(html, 'pname'), can = fnSrc(html, 'canRename');
      ok(pn.length > 0 && can.length > 0, g + ': pname and canRename are in the page');
      const mk = (S, saved) => run(pn, ['C', 'S'], [fakeC(saved), S], 'pname');
      const two = mk({ mode: 'two' }, NAMES);
      ok(two(p2) === 'Ali' && two(p1) === 'Sara', g + ': two players, the side to move is named (' + two(p1) + ', ' + two(p2) + ')');
      ok(mk({ mode: 'two' }, {})(p2) === '', g + ': with no saved name the line reads as before');
      ok(mk({ mode: 'ai' }, NAMES)(p2) === '' && mk({ mode: 'ai' }, NAMES)(p1) === '', g + ': against the bot the line reads as before');
      const canFn = (S) => run(can, ['S'], [S], 'canRename');
      ok(canFn({ mode: 'two' })(p2) === true && canFn({ mode: 'two' })(p1) === false, g + ': only player 2\'s turn offers the rename');
      ok(canFn({ mode: 'ai' })(p2) === false && canFn({ mode: 'two', daily: '2026-11-29' })(p2) === false, g + ': not against the bot or in the daily game');
      const status = g === 'xiangqi' ? fnSrc(html, 'renderStatus') : fnSrc(html, 'renderSide');
      ok(/pname\(S\.turn\)/.test(status) && new RegExp("class: '" + pre + "-pname'").test(status), g + ': the status line shows the name of the side to move');
      ok(/canRename\(S\.turn\)/.test(status) && /classList\.toggle\('ch-tap', tap\)/.test(status), g + ': the line is marked tappable only when it can rename');
      ok(/statusEl\.addEventListener\('click', function \(\) \{\s*if \(!S \|\| S\.finished \|\| !canRename\(S\.turn\)\) return;\s*C\.ui\.renamePlayer\(2,/.test(html), g + ': a tap on the line opens the core rename');
      // the status line sits under or beside the board: a long name must not add a line
      ok(new RegExp('\\.' + pre + '-pname \\{[^}]*max-width: 9em[^}]*text-overflow: ellipsis; white-space: nowrap').test(html), g + ': a long name is cut, not wrapped');
      ok(!/class: '[a-z]+-player/.test(html), g + ': no new player row was added');
    }
  }
  return { testPlayerNamesRound3 };
};
