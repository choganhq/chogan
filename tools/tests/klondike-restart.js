'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT } = T;
  const layout = (S) => JSON.stringify([S.tab, S.down, S.stock, S.waste, S.found, S.draw, S.passes]);

  // Plays up to n moves by the real rules, stock taps and recycles included
  function play(E, S, r, n) {
    for (let i = 0; i < n; i++) {
      const srcs = [{ k: 'waste' }, { k: 'found', s: r.int(4) }];
      for (let col = 0; col < 7; col++) for (let j = S.down[col]; j < S.tab[col].length; j++) srcs.push({ k: 'tab', col, i: j });
      const moves = [];
      for (const src of srcs) {
        if (E.legal(S, src, { k: 'found' })) moves.push([src, { k: 'found' }]);
        for (let col = 0; col < 7; col++) if (E.legal(S, src, { k: 'tab', col })) moves.push([src, { k: 'tab', col }]);
      }
      if (!moves.length || r() < 0.35) E.drawStock(S);
      else { const m = moves[r.int(moves.length)]; E.move(S, m[0], m[1]); }
    }
  }

  // #2028: Klondike could only deal a new game; there was no way to try the same deal again
  function testKlondikeRestart() {
    head('Klondike: restart the current deal (#2028)');
    const E = loadEngine('klondike', 'KlondikeEngineFactory');
    ok(typeof E.restart === 'function', 'the engine can give back the deal as it was first laid out');
    if (typeof E.restart !== 'function') return;

    let same = 0, deep = 0, recycled = 0;
    for (let n = 0; n < 200; n++) {
      const S = E.deal(rng(n + 1), n % 2 ? 3 : 1);
      const first = layout(S);
      play(E, S, rng(9000 + n), 150);
      if (S.passes) recycled++;
      if (S.found.some((f) => f)) deep++;
      // what the page saves and reads back: the fields every earlier save already had
      const saved = JSON.parse(JSON.stringify({ tab: S.tab, down: S.down, stock: S.stock, waste: S.waste, found: S.found, draw: S.draw, hist: S.hist, undos: S.undos, passes: S.passes }));
      const moved = layout(saved);
      const R = E.restart(saved);
      if (R && layout(R) === first && !R.hist.length && R.undos === saved.undos && layout(saved) === moved) same++;
    }
    ok(recycled > 50 && deep > 50, 'the played games went through the stock and sent cards home (' + recycled + ', ' + deep + ' of 200)');
    ok(same === 200, 'stock, waste and columns are the first layout again for saved games, drawing one or three, and the source is untouched (' + same + ' of 200)');

    const B = E.deal(rng(5), 1);
    E.drawStock(B);
    B.hist = [];
    ok(E.restart(B) === null, 'a save whose moves do not lead back to a deal is refused, not restarted halfway');

    const html = fs.readFileSync(path.join(ROOT, 'www/games/klondike/index.html'), 'utf8');
    const fn = (html.match(/\n  function restart\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(/E\.restart\(S\)/.test(fn) && /S\.prior \+= S\.hist\.length;/.test(fn) && /S\.undos\+\+;/.test(fn) && !/startedAt/.test(fn),
      'a restart keeps the clock, carries the moves and is no longer a clean game');
    ok(/if \(!S \|\| S\.done\) return;/.test(fn), 'a won deal cannot be restarted');
    ok(/'moves' \+ S\.draw, moveCount\(\)/.test(html), 'the best move count includes the moves before a restart');
    ok(/\(!S\.hist\.length && !S\.restarts\)/.test(html) && /prior: S\.prior, restarts: S\.restarts/.test(html) && /prior: v\.prior \|\| 0, restarts: v\.restarts \|\| 0/.test(html),
      'a restarted deal is saved and read back, and older saves read as never restarted');
    ok(/\{ label: C\.t\('restartDaily'\), onClick: restart \},\s*\{ label: C\.t\('newDeal'\)/.test(html), 'the new-deal dialog offers restarting this deal next to a new one');
  }
  return { testKlondikeRestart };
};
