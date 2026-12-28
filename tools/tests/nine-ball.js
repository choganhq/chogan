'use strict';
// #1942: 9-ball on the 8-ball table. The rules are played on the real engine and
// cue.js; the last check has the bot finish whole frames by those rules.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testNineBall() {
    head('Pool: 9-ball (#1942)');
    const sandbox = { self: {}, module: { exports: {} }, console };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'www/lib/cue.js'), 'utf8'), sandbox, { filename: 'cue.js' });
    const html = fs.readFileSync(path.join(ROOT, 'www/games/eightball/index.html'), 'utf8');
    vm.runInContext(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1], sandbox, { filename: 'eightball-engine.js' });
    const E = sandbox.EightBallEngineFactory(sandbox.self.ChoganCue);
    let x = 4242;
    const rnd = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
    const ids = (F) => F.balls.map((b) => b.id).sort((a, b) => a - b).join();

    // the page's own start: it once dropped the saved choice and opened 8-ball
    ok(/newGame\(\{ mode: prefs\.mode, level: prefs\.level, game: prefs\.game \}\)/.test(html), 'a fresh visit opens the game last chosen');

    // the ball's number sat in the one-line, ellipsised group span and was cut off on narrow phones
    ok(/class: i \|\| nine\(\) \? 'eb-player__cnt' : 'eb-player__grp'/.test(html), 'the next-ball line is never ellipsised');

    const F = E.newFrame({ game: '9', mode: '2p', rnd });
    ok(F.game === '9' && ids(F) === '0,1,2,3,4,5,6,7,8,9', 'a 9-ball frame has the white and balls 1 to 9');
    if (F.game !== '9') return;
    const obj = F.balls.slice(1), apex = obj.reduce((a, b) => (b.x < a.x ? b : a));
    ok(apex.id === 1, 'the 1 is at the apex of the diamond');
    const mid = obj.reduce((s, b) => ({ x: s.x + b.x / 9, y: s.y + b.y / 9 }), { x: 0, y: 0 }), nine = E.ball(F, 9);
    ok(Math.hypot(nine.x - mid.x, nine.y - mid.y) < E.R * 1.2, 'the 9 is in the middle of the diamond');
    const eight = E.newFrame({ rnd });
    ok(!('game' in eight) && eight.balls.length === 16, 'an 8-ball frame keeps the shape its saves have');
    ok(E.targets(F, 0).join() === '1', 'only the lowest ball may be hit');
    F.balls.find((b) => b.id === 1).inPlay = false;
    ok(E.targets(F, 1).join() === '2', 'with the 1 down the 2 is next, for either player');
    F.balls.find((b) => b.id === 1).inPlay = true;
    F.isBreak = false; F.kitchen = false; F.inHand = false;

    // what a shot with this first contact and these pots does
    const after = (first, potted) => {
      const res = E.judge(F, { first, potted });
      const sim = { balls: F.balls.map((b) => Object.assign({}, b, { inPlay: b.inPlay && potted.indexOf(b.id) < 0 })) };
      return { res, G: E.apply(F, sim, res) };
    };
    let r = after(1, [5]);
    ok(!r.res.foul && r.res.continues && r.G.turn === 0 && r.G.potted[0] === 1, 'any ball potted after hitting the lowest first keeps the turn');
    r = after(1, []);
    ok(!r.res.foul && r.G.turn === 1 && !r.G.inHand, 'a legal miss passes the turn');
    r = after(3, [3]);
    ok(r.res.foul === 'wrongFirst' && r.G.turn === 1 && r.G.inHand && !r.G.kitchen && r.G.fouls[0] === 1, 'hitting another ball first gives ball in hand anywhere');
    r = after(null, []);
    ok(r.res.foul === 'noHit' && r.G.inHand, 'hitting nothing is a foul');
    r = after(1, [0]);
    ok(r.res.foul === 'scratch' && r.G.inHand && E.ball(r.G, 0).inPlay, 'potting the white is a foul and the white comes back');
    r = after(1, [9]);
    ok(r.res.win && r.G.over && r.G.winner === 0, 'the 9 off a legal hit wins, with other balls still up');
    r = after(4, [9]);
    ok(r.res.foul && !r.G.over && r.res.respot && E.ball(r.G, 9).inPlay && r.G.turn === 1, 'the 9 potted with a foul goes back on the table');
    r = after(1, [9, 0]);
    ok(!r.G.over && E.ball(r.G, 9).inPlay, 'the 9 with a scratch goes back too');
    F.isBreak = true;
    r = after(1, [9]);
    ok(r.G.over && r.G.winner === 0, 'the 9 on a legal break wins');

    // the bot against itself, on copies of the real engine
    let done = 0, legal = 0, shots = 0;
    for (let n = 0; n < 4; n++) {
      let G = E.newFrame({ game: '9', mode: 'ai', rnd, first: n % 2 }), bad = false;
      for (let i = 0; i < 80 && !G.over; i++) {
        const s = E.think(G, n < 2 ? 'easy' : 'medium', rnd);
        if (s.place && G.inHand) E.placeCue(G, s.place.x, s.place.y);
        const low = E.lowest(G), o = E.shoot(G, s);
        if (o.res.continues && o.res.first !== low) bad = true;
        if (o.res.win && (o.res.first !== low || o.res.potted.indexOf(9) < 0)) bad = true;
        G = o.F; shots++;
      }
      if (G.over && (G.winner === 0 || G.winner === 1) && !E.ball(G, 9).inPlay) done++;
      if (!bad) legal++;
    }
    ok(done === 4, 'the bot finishes 9-ball frames by potting the 9 (' + done + ' of 4, ' + shots + ' shots)');
    ok(legal === 4, 'no frame was carried on or won off a wrong first ball');
  }
  return { testNineBall };
};
