'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng } = T;
  // #1854: every build lost by waves 31-33 in endless mode, so the choice of towers felt
  // immaterial. A greedy bot plays the real engine by the real rules (build, upgrade, start
  // waves) with different tower mixes; good mixes must now get past wave 33 and a bad one
  // must still do worse, so strategy matters without the late game being free.
  function testTdLateWaves() {
    head('Tower Defence: late endless waves are reachable and strategy matters (#1854)');
    const E = loadEngine('tower-defence', 'TdEngineFactory');
    const MAPS = [[101, {}], [202, {}], [303, {}]];
    const play = (seed, opts, kinds, maxTowers) => {
      const p = E.genPath(rng(seed), Object.assign({ minTurns: 5 }, opts));
      const S = E.createGame({ path: p, money: 200, lives: 20, lastWave: 20 });
      S.endless = true;
      const r = rng(5);
      const cover = (rr, cc, range) => p.filter((q) => Math.hypot(q.r - rr, q.c - cc) <= range).length;
      let n = 0;
      const spend = () => {
        for (let g = 0; g < 80; g++) {
          const kind = kinds[n % kinds.length];
          if (S.towers.length < maxTowers && S.money >= E.TOWERS[kind].cost) {
            let best = null, bc = -1;
            for (let rr = 0; rr < E.GH; rr++) for (let cc = 0; cc < E.GW; cc++) {
              if (!E.canBuild(S, rr, cc)) continue;
              const v = cover(rr, cc, E.TOWERS[kind].range);
              if (v > bc) { bc = v; best = [rr, cc]; }
            }
            if (best && E.build(S, best[0], best[1], kind)) { n++; continue; }
          }
          const up = S.towers.filter((x) => x.level < E.MAX_LEVEL).sort((a, b) => a.level - b.level)[0];
          if (up && E.upgrade(S, up)) continue;
          break;
        }
      };
      while (!S.over && S.wave < 45) {
        spend();
        E.startWave(S, r);
        let t = 0;
        while (S.waveActive && !S.over && t++ < 60000) { E.step(S, 0.05, r); if (t % 100 === 0) spend(); }
      }
      return S.wave;
    };
    const mixed = MAPS.map(([s, o]) => play(s, o, ['cannon', 'tesla', 'archer', 'frost'], 16));
    const cannonFrost = MAPS.map(([s, o]) => play(s, o, ['cannon', 'cannon', 'frost'], 16));
    const archers = MAPS.map(([s, o]) => play(s, o, ['archer'], 20));
    ok(mixed.length === 3 && cannonFrost.length === 3, 'the bot played every map');
    ok(mixed.every((w) => w >= 34), 'a mixed build gets past wave 33 on every map (' + mixed.join(', ') + ')');
    ok(cannonFrost.every((w) => w >= 34), 'cannons with frost get past wave 33 on every map (' + cannonFrost.join(', ') + ')');
    ok(archers.every((w, i) => w + 10 <= mixed[i]), 'archers alone fall at least ten waves earlier, so the mix matters (' + archers.join(', ') + ')');
    ok(mixed.every((w) => w <= 44), 'the game is still lost eventually (' + mixed.join(', ') + ')');
    // waves 1-20, the story mode, are untouched
    ok(Math.abs(E.waveScale(20).hp - Math.pow(1.185, 19)) < 1e-9, 'wave 20 health is as before');
  }
  return { testTdLateWaves };
};
