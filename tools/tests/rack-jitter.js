'use strict';
// #1363: Pool racked an exact triangle on physics with no noise, so the full-power break
// straight ahead potted the same ball into the same pocket in every game. These checks
// play that break over many seeded frames and require the outcome to vary, while a rack
// stays tight, overlap-free, repeatable from its seed and saved exactly.
module.exports = function (T) {
  const { ok, head, rng, fs, path, vm, ROOT } = T;

  function load() {
    const sb = { self: {} };
    vm.createContext(sb);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'www/lib/cue.js'), 'utf8'), sb, { filename: 'cue.js' });
    const html = fs.readFileSync(path.join(ROOT, 'www/games/eightball/index.html'), 'utf8');
    vm.runInContext(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1], sb, { filename: 'eightball-engine.js' });
    return sb.EightBallEngineFactory(sb.self.ChoganCue);
  }

  function testRackJitter() {
    head('8-ball: the opening rack differs from game to game (#1363)');
    const E = load(), R = E.R, SEEDS = 60;
    const outcomes = {}, ball = {}, racks = new Set();
    let minGap = Infinity, maxOff = 0, played = 0;
    const dx = (2 * R + 0.02) * Math.sqrt(3) / 2, dy = 2 * R + 0.02;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const F = E.newFrame({ mode: '2p', rnd: rng(seed) });
      let n = 1;
      for (let k = 0; k < 5; k++) {
        for (let j = 0; j <= k; j++) {
          const b = F.balls[n++];
          maxOff = Math.max(maxOff, Math.hypot(b.x - E.FOOT.x - k * dx, b.y - E.FOOT.y - (j - k / 2) * dy));
        }
      }
      for (let i = 1; i < 16; i++) for (let j = i + 1; j < 16; j++) minGap = Math.min(minGap, Math.hypot(F.balls[i].x - F.balls[j].x, F.balls[i].y - F.balls[j].y) - 2 * R);
      racks.add(JSON.stringify(F.balls.map((b) => [b.x, b.y])));
      // pots by place in the rack, not by number: the numbers were already shuffled
      const ev = E.Cue.simulate(E.T, F.balls, { angle: 0, power: 1 }, 0).ev;
      const pots = ev.potted.map((id, i) => F.balls.findIndex((b) => b.id === id) + '>' + ev.pockets[i]);
      outcomes[pots.join(' ')] = true;
      pots.forEach((p) => { ball[p] = (ball[p] || 0) + 1; });
      played++;
    }
    const most = Math.max(0, ...Object.values(ball));
    ok(played === SEEDS, SEEDS + ' seeded breaks were played');
    ok(Object.keys(outcomes).length >= 5, 'the straight full-power break ends in several ways (' + Object.keys(outcomes).length + ')');
    ok(most <= SEEDS * 0.6, 'no one racked ball drops in the same pocket in more than 60% of breaks (' + most + ' of ' + SEEDS + ')');
    ok(racks.size === SEEDS, 'every seed gives its own rack positions (' + racks.size + ')');
    ok(minGap >= 0, 'no two racked balls overlap (smallest gap ' + minGap.toFixed(4) + ')');
    ok(maxOff > 0 && maxOff < 0.3, 'every ball stays within about 3 mm of its place in the triangle (' + maxOff.toFixed(3) + ' units)');

    const a = E.newFrame({ mode: '2p', rnd: rng(7) });
    ok(JSON.stringify(a) === JSON.stringify(E.newFrame({ mode: '2p', rnd: rng(7) })), 'the same seed racks the same frame');
    const back = JSON.parse(JSON.stringify({ f: a })).f;
    ok(JSON.stringify(back) === JSON.stringify(a) && JSON.stringify(E.Cue.simulate(E.T, back.balls, { angle: 0, power: 1 }, 0).balls) ===
      JSON.stringify(E.Cue.simulate(E.T, a.balls, { angle: 0, power: 1 }, 0).balls), 'a saved rack comes back with the same positions and breaks the same way');

    // the daily table lays its own balls from the seed before any rack is drawn
    const d = E.newDaily(rng(20261130), '2026-11-30');
    ok(JSON.stringify(d) === JSON.stringify(E.newDaily(rng(20261130), '2026-11-30')) && d.balls.length === E.DAILY_BALLS + 1, 'the daily table is the same for the same day');
  }

  return { testRackJitter };
};
