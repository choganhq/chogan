// Tilted Rows bounciness (#2141): a player asked for springier blocks, but not balls flying
// about. Off until chosen, so the promises are that an untouched round moves as it did before
// and that the springiest setting hops less than half a square and still comes to rest.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const FLAT = [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0]];

  // a bar let go `from` squares above the floor: how high it comes back up, and does it rest
  function hop(G, bounce, from) {
    const S = G.create('endless', 1, 1, { bounce });
    const rest = G.H - 0.49;
    const b = G.makeBody(S, FLAT, 0, 4, rest - from, 0);
    S.fall = null; S.phase = 'settle'; S.bodies = [b];
    let hit = false, high = 0;
    for (let i = 0; i < 1200 && !b.sleep; i++) {
      G.step(S);
      if (rest - b.y < 0.005) hit = true; else if (hit) high = Math.max(high, rest - b.y);
    }
    return { high, asleep: b.sleep };
  }
  function play(G, S, seconds) {
    let last = null, n = 0;
    const aim = [-4, 4, -2, 2, 0];
    for (let t = 0; t < seconds * 60 && !S.over && !S.won; t++) {
      if (S.phase === 'fall' && S.fall.body !== last) { last = S.fall.body; G.move(S, aim[n++ % aim.length]); G.drop(S); }
      G.tick(S, 1 / 60);
    }
  }
  const picture = (S) => JSON.stringify(S.bodies.map((b) => [b.x.toFixed(9), b.y.toFixed(9), b.a.toFixed(9)]));

  // the pile origin/main (e13dbb2d, before the option) built from seed 5 with the same moves
  const BEFORE = { n: 6, sum: 565.01002952 };

  function testKajchinBounce() {
    head('Tilted Rows: a little bounce, off until chosen (#2141)');
    const G = loadEngine('kajchin', 'KajchinEngineFactory');
    for (const from of [2, 6, 12]) {
      const off = hop(G, 0, from), low = hop(G, 1, from), high = hop(G, 2, from);
      const says = 'from ' + from + ' squares: ' + [off, low, high].map((h) => h.high.toFixed(3)).join(', ');
      ok(off.high < 0.01, 'off does not hop, ' + says);
      ok(low.high > 0.05 && high.high > low.high + 0.05, 'each setting hops more than the one before, ' + says);
      ok(high.high < 0.5, 'the springiest hop stays under half a square, ' + says);
      ok(off.asleep && low.asleep && high.asleep, 'and every one comes to rest, ' + says);
    }

    // the pile recorded from the engine before the option: the default must not move a hair
    const plain = G.create('endless', 1, 5);
    play(G, plain, 9);
    const sum = plain.bodies.reduce((a, b) => a + b.x * 3 + b.y * 5 + b.a * 7, 0);
    ok(plain.bounce === 0 && plain.bodies.length === BEFORE.n && Math.abs(sum - BEFORE.sum) < 1e-6,
      'an untouched round builds the pile it built before (' + plain.bodies.length + ' bodies, ' + sum.toFixed(6) + ')');
    const zero = G.create('endless', 1, 5, { bounce: 0 }), odd = G.create('endless', 1, 5, { bounce: 9 });
    play(G, zero, 9); play(G, odd, 9);
    ok(picture(zero) === picture(plain) && odd.bounce === 0 && picture(odd) === picture(plain), 'off, and a value that is not a choice, are the same round');

    for (let seed = 1; seed <= 6; seed++) {
      const S = G.create('level', 1, seed, { bounce: 2 });
      play(G, S, 300);
      for (let i = 0; i < 1200; i++) G.step(S);
      const pile = S.bodies.filter((b) => !S.fall || b !== S.fall.body);
      ok((S.won || S.over) && pile.every((b) => b.sleep), 'springiest, seed ' + seed + ': the round ends and the pile rests (' + S.pieces + ' pieces)');
    }

    const R = G.create('endless', 1, 5, { bounce: 2 });
    play(G, R, 6);
    const saved = JSON.parse(JSON.stringify(G.serialize(R)));
    ok(saved.bounce === 2 && G.restore(saved).bounce === 2, 'a saved round keeps its bounce');
    const old = G.serialize(G.create('level', 2, 9));
    ok(!('bounce' in old) && G.restore(JSON.parse(JSON.stringify(old))).bounce === 0, 'a default round is saved and read back as before');
  }

  function testKajchinBouncePage() {
    head('Tilted Rows: bounciness sits in the gear, in every language (#2141)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/kajchin/index.html'), 'utf8');
    const gear = (html.match(/function options\(\) \{[\s\S]*?\n  \}/) || [''])[0];
    const help = (html.match(/function showHelp\(\) \{[\s\S]*?\n  \}/) || [''])[0];
    ok(!!gear && !!help && /bounceLbl/.test(gear) && !/bounce/i.test(help), 'the choice is behind the gear, not in the help');
    ok(LOCALE_CODES.length > 1, 'there are languages to check');
    const missing = LOCALE_CODES.filter((l) => {
      const block = (html.match(new RegExp('\\n      ' + l + ': \\{\\n([\\s\\S]*?)\\n      \\}')) || [])[1] || '';
      return !['bounceLbl', 'bounceOff', 'bounceLow', 'bounceHigh'].every((k) => new RegExp('\\b' + k + ": '[^']+'").test(block));
    });
    ok(!missing.length, 'every language names the choice (missing: ' + (missing.join(', ') || 'none') + ')');
    const src = (html.match(/function variant\(\) \{.*\}\n\s*function bestNow\(\) \{.*\}/) || [''])[0];
    const key = (bounce) => {
      let k = null;
      new Function('S', 'E', 'ctx', src + '\nbestNow();')({ w: 8, fill: 0, bounce }, { W: 8, WIDE: 10 }, { store: { get: (name) => { k = name; return 0; } } });
      return k;
    };
    ok(!!src && key(0) === 'best' && new Set([key(0), key(1), key(2)]).size === 3, 'the default keeps the old best, a springy round has its own');
  }

  return { testKajchinBounce, testKajchinBouncePage };
};
