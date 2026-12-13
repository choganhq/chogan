'use strict';
// #1599: a player saw the top-left ball go into the bottom-right pocket on every break.
// With the loose rack of #1363 a straight full-power break from the centre of the baulk
// line still gave the same ball and pocket in 46% of 300 racks. This plays the real
// engine on many racks and fails when one (ball position, pocket) outcome dominates.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testEightBallBreakVaries() {
    head('8 Ball Pool: the break does not repeat itself (#1599)');
    const t0 = Date.now();
    const sandbox = { self: {}, module: { exports: {} }, console };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'www/lib/cue.js'), 'utf8'), sandbox, { filename: 'cue.js' });
    const html = fs.readFileSync(path.join(ROOT, 'www/games/eightball/index.html'), 'utf8');
    const m = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//);
    ok(!!m, 'the 8 Ball page has an engine block');
    if (!m) return;
    vm.runInContext(m[1], sandbox, { filename: 'eightball-engine.js' });
    const Cue = sandbox.self.ChoganCue, E = sandbox.EightBallEngineFactory(Cue), Tb = Cue.table({});
    let x = 12345;
    const rnd = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
    const N = 300, tally = {};
    let potted = 0, valid = 0;
    const ys = new Set();
    for (let i = 0; i < N; i++) {
      const F = E.newFrame({ rnd });
      const slot = {};
      F.balls.forEach((b, k) => { slot[b.id] = k; });
      ys.add(F.balls[0].y.toFixed(3));
      if (F.balls[0].y > Tb.W * 0.25 && F.balls[0].y < Tb.W * 0.75 && F.balls[0].x < Tb.L * 0.25) valid++;
      const sim = Cue.simulate(Tb, F.balls, { angle: 0, power: 1 }, 0);
      sim.ev.potted.forEach((id, k) => { const key = slot[id] + '>' + sim.ev.pockets[k]; tally[key] = (tally[key] || 0) + 1; potted++; });
    }
    const top = Math.max(...Object.values(tally));
    ok(potted > N / 10, 'a straight full-power break still pots balls now and then (' + potted + ' pots in ' + N + ' racks)');
    ok(top / N < 0.25, 'no single ball-and-pocket outcome is more than a quarter of the breaks (most common: ' + Math.round(top / N * 100) + '%)');
    ok(ys.size > N / 2, 'the white starts on a varied spot across the baulk line (' + ys.size + ' distinct)');
    ok(valid === N, 'the white always starts on the table, behind the head line');
    ok(Date.now() - t0 < 5000, 'finishes in under 5 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testEightBallBreakVaries };
};
