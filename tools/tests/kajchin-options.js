// Tilted Rows options (#2090): a player asked for a slower fall and a field ten squares wide.
// Both are off until chosen, and a round saved before them has to come back unchanged.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = () => loadEngine('kajchin', 'KajchinEngineFactory');

  // drop every piece where `aim` says, through the player's own controls
  function play(G, S, aim, seconds) {
    let last = null, n = 0;
    for (let t = 0; t < seconds * 60 && !S.over && !S.won; t++) {
      if (S.phase === 'fall' && S.fall.body !== last) {
        last = S.fall.body;
        G.move(S, aim[n++ % aim.length]);
        G.drop(S);
      }
      G.tick(S, 1 / 60);
    }
  }
  function rightEdge(G, S) {
    let x = 0;
    S.bodies.forEach((b) => b.cells.forEach((c, i) => G.square(b, i).forEach((p) => { x = Math.max(x, p[0]); })));
    return x;
  }

  function testKajchinOptions() {
    head('Tilted Rows: a field ten wide and a slower fall (#2090)');
    const G = E();
    const plain = G.create('level', 1, 7);
    const wide = G.create('level', 1, 7, { w: 10 });
    G.move(plain, 20); G.move(wide, 20);
    for (let i = 0; i < 60 * 30; i++) { if (plain.phase === 'fall') G.tick(plain, 1 / 60); if (wide.phase === 'fall') G.tick(wide, 1 / 60); }
    ok(rightEdge(G, plain) < 8.1 && rightEdge(G, wide) > 9.5 && rightEdge(G, wide) < 10.1,
      'the piece reaches the far wall of its own field (' + rightEdge(G, plain).toFixed(2) + ' and ' + rightEdge(G, wide).toFixed(2) + ')');

    // two flat bars are a full row at eight and four fifths of one at ten
    const FLAT = [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0]];
    const S = G.create('endless', 1, 1, { w: 10 });
    S.fall = null; S.phase = 'settle';
    S.bodies = [2, 6].map((x) => G.makeBody(S, FLAT, 0, x, G.H - 0.49, 0));
    const cov = G.coverage(S)[0];
    ok(Math.abs(cov - 0.8) < 0.01, 'a row of a wide field is measured against ten squares (' + cov.toFixed(3) + ')');

    const fall = (opts) => {
      const R = G.create('level', 1, 7, opts), y = R.fall.body.y;
      for (let i = 0; i < 120; i++) G.tick(R, 1 / 60);
      return R.fall.body.y - y;
    };
    const fast = fall(), slow = fall({ slow: true });
    ok(slow > 0 && slow / fast > 0.5 && slow / fast < 0.7, 'the slower fall covers about six tenths of the way (' + (slow / fast).toFixed(2) + ')');

    for (const [opts, seed] of [[{ w: 10 }, 1], [{ w: 10, slow: true }, 2], [{ slow: true }, 1]]) {
      const R = G.create('level', 1, seed, opts);
      play(G, R, [-5, 5, -3, 3, -1, 1], 400);
      ok(R.won, 'level 1 can still be won with ' + JSON.stringify(opts) + ' (' + R.cleared + ' rows, ' + R.pieces + ' pieces)');
    }

    const R = G.create('endless', 1, 5, { w: 10, slow: true });
    play(G, R, [-5, 5, 0], 6);
    const back = G.restore(JSON.parse(JSON.stringify(G.serialize(R))));
    ok(back.w === 10 && back.slow === true && back.bodies.length === R.bodies.length, 'a saved round keeps its width and speed');
    const old = G.serialize(G.create('level', 2, 9));
    ok(!('fw' in old) && !('slow' in old), 'a default round is saved with the same fields as before');
    const was = G.restore(JSON.parse(JSON.stringify(old)));
    ok(was.w === 8 && was.slow === false && G.config(was).speed === G.LEVELS[1].speed, 'a save from before the options comes back eight wide at the usual speed');
  }

  function testKajchinOptionsPage() {
    head('Tilted Rows: the gear, its words and the bests (#2090)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/kajchin/index.html'), 'utf8');
    ok(/var gear = el\('button', \{ class: 'ch-iconbtn'.*C\.icon\('gear', 20\)/.test(html) && /\[goalLine, gear\]/.test(html), 'there is a gear in the row under the game bar');
    ok(LOCALE_CODES.length > 1, 'there are languages to check');
    const missing = LOCALE_CODES.filter((l) => {
      const block = (html.match(new RegExp('\\n      ' + l + ': \\{\\n([\\s\\S]*?)\\n      \\}')) || [])[1] || '';
      return !['fallLbl', 'fallNormal', 'fallSlow', 'widthLbl', 'fillLbl', 'pct'].every((k) => new RegExp('\\b' + k + ": '[^']+'").test(block));
    });
    ok(!missing.length, 'every language names the options (missing: ' + (missing.join(', ') || 'none') + ')');

    // the page's own two functions: which saved best a round reads and writes
    const src = (html.match(/function variant\(\) \{.*\}\n\s*function bestNow\(\) \{.*\}/) || [''])[0];
    ok(!!src, 'the page keeps a best for each variant');
    if (!src) return;
    const key = (slow, w, fill) => {
      let k = null;
      new Function('S', 'E', 'ctx', src + '\nbestNow();')({ slow, w, fill: fill || 0 }, { W: 8, WIDE: 10 }, { store: { get: (name) => { k = name; return 0; } } });
      return k;
    };
    ok(key(false, 8) === 'best', 'a default round keeps the old best');
    ok(new Set([key(false, 8), key(true, 8), key(false, 10), key(true, 10)]).size === 4, 'a slower or wider round has a best of its own');
    ok(new Set([key(false, 8), key(false, 8, -1), key(false, 8, 1), key(true, 10, 1), key(true, 10)]).size === 5, 'and so has one with another row fill');
  }

  // #2099: how much of a row has to be covered is the player's choice
  function testKajchinFill() {
    head('Tilted Rows: choose how full a row must be (#2099)');
    const G = E();
    const need = (mode, fill) => G.config(G.create(mode, 1, 1, { fill })).need;
    ok(need('level', 0) === G.LEVELS[0].need && need('level') === G.LEVELS[0].need, 'untouched, a level asks what it always asked');
    for (const mode of ['level', 'endless']) {
      ok(need(mode, -1) < need(mode, 0) - 0.05 && need(mode, 1) > need(mode, 0) + 0.05,
        mode + ': looser and stricter (' + [-1, 0, 1].map((f) => need(mode, f).toFixed(2)).join(', ') + ')');
    }
    // five of eight squares: short of level 1's 68%, enough for the looser setting
    const FLAT = [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0]];
    const cut = (fill) => {
      const S = G.create('level', 1, 1, { fill });
      S.fall = null; S.phase = 'settle';
      S.bodies = [G.makeBody(S, FLAT, 0, 2, G.H - 0.49, 0), G.makeBody(S, [[0, 0]], 0, 4.5, G.H - 0.49, 0)];
      return G.fullBands(S).length;
    };
    ok(cut(0) === 0 && cut(-1) === 1, 'five squares of eight are cut at the looser setting only');

    for (const [fill, w, aim] of [[-1, 8, [-4, 4, -2, 2, 0]], [1, 8, [-4, 4, -2, 2, 0]], [1, 10, [-5, 5, -3, 3, -1, 1]]]) {
      let won = null;
      for (let seed = 1; seed <= 6 && !won; seed++) {
        const R = G.create('level', 1, seed, { fill, w });
        play(G, R, aim, 300);
        if (R.won) won = seed;
      }
      ok(!!won, 'level 1 can be won with fill ' + fill + ', width ' + w + ' (seed ' + won + ')');
    }

    const R = G.create('endless', 1, 5, { fill: 1 });
    play(G, R, [-4, 4, 0], 6);
    const saved = JSON.parse(JSON.stringify(G.serialize(R)));
    ok(saved.fill === 1 && G.restore(saved).fill === 1, 'a saved round keeps its row fill');
    const old = G.serialize(G.create('level', 2, 9));
    ok(!('fill' in old) && G.restore(JSON.parse(JSON.stringify(old))).fill === 0, 'a default round is saved and read back as before');
    ok(G.restore(Object.assign({}, saved, { fill: 7 })).fill === 0, 'a value that is not a choice falls back to the usual one');
  }

  return { testKajchinOptions, testKajchinOptionsPage, testKajchinFill };
};
