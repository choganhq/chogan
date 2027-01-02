'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng } = T;

  // #2119: a player who had not leaked an enemy for nineteen waves could not kill the two
  // bosses of wave 20. Total health hid it (wave 20 had only 1.25 times that of wave 19),
  // because a boss takes single shots while a crowd takes splash. So this measures what a
  // player feels: how much firepower one fixed defence needs to let nobody through.
  function testTdLevel20Ramp() {
    head('Tower Defence: waves 16-19 lead up to the bosses of wave 20 (#2119)');
    const E = loadEngine('tower-defence', 'TdEngineFactory');
    const kinds = ['cannon', 'tesla', 'archer', 'frost'];
    const base = {};
    for (const k of kinds) base[k] = E.TOWERS[k].dps;
    const paths = [101, 202, 303].map((s) => E.genPath(rng(s), { minTurns: 5 }));
    const half = () => 0.5; // always the swarm, so every wave is its full self

    // twelve level-3 towers on the cells that cover most of the path
    const layout = paths.map((p) => {
      const S = E.createGame({ path: p, money: 1e6 });
      for (let i = 0; i < 12; i++) {
        const range = E.TOWERS[kinds[i % 4]].range;
        let best = null, bc = -1;
        for (let r = 0; r < E.GH; r++) for (let c = 0; c < E.GW; c++) {
          if (!E.canBuild(S, r, c)) continue;
          const v = p.filter((q) => Math.hypot(q.r - r, q.c - c) <= range).length;
          if (v > bc) { bc = v; best = [r, c]; }
        }
        E.build(S, best[0], best[1], kinds[i % 4]).level = 3;
      }
      return S.towers;
    });
    const game = (m, wave, easy) => {
      const S = E.createGame({ path: paths[m], lives: 1e6, lastWave: 99, easy });
      S.towers = layout[m].map((t) => Object.assign({}, t));
      S.wave = wave - 1;
      E.startWave(S, half);
      return S;
    };
    const holds = (m, wave, easy, power) => {
      for (const k of kinds) E.TOWERS[k].dps = base[k] * power;
      const S = game(m, wave, easy);
      for (let n = 0; n < 6000 && S.waveActive && !S.leaked; n++) E.step(S, 0.05, half);
      for (const k of kinds) E.TOWERS[k].dps = base[k];
      return !S.waveActive && !S.leaked;
    };
    const need = (wave, easy) => {
      let sum = 0;
      for (let m = 0; m < paths.length; m++) {
        let lo = 0.02, hi = 20;
        for (let i = 0; i < 10; i++) { const mid = Math.sqrt(lo * hi); if (holds(m, wave, easy, mid)) hi = mid; else lo = mid; }
        sum += Math.log(hi);
      }
      return Math.exp(sum / paths.length);
    };

    for (const easy of [false, true]) {
      const name = easy ? 'Easy' : 'Normal';
      const p = {};
      for (const w of [15, 16, 17, 18, 19, 20, 29, 30]) p[w] = need(w, easy);
      const show = (a, b) => a + ' to ' + b + ' asks for ' + (p[b] / p[a]).toFixed(2) + ' times the firepower';
      for (const w of [16, 17, 18, 19, 20]) ok(p[w] > p[w - 1] && p[w] / p[w - 1] < 1.5, name + ': wave ' + show(w - 1, w) + ' (more, but under 1.5)');
      ok(p[20] / p[19] > 1.15, name + ': wave 20 is still a boss wave (' + (p[20] / p[19]).toFixed(2) + ')');
      ok(p[30] / p[29] < 1.5, name + ': the cliff did not move to endless, ' + show(29, 30));
    }

    const spawned = (wave, easy) => {
      const S = game(0, wave, easy), seen = {};
      S.towers = [];
      for (let n = 0; n < 4000 && S.waveActive; n++) { E.step(S, 0.05, half); for (const e of S.enemies) seen[e.id] = e; }
      return Object.keys(seen).map((k) => seen[k]);
    };
    const bosses = (wave) => spawned(wave, false).filter((e) => e.type === 'boss').length;
    ok(bosses(18) === 1 && bosses(20) === 2, 'one boss in wave 18 announces the two of wave 20');
    const plain = (wave, easy) => {
      const all = spawned(wave, easy);
      return all.length > 0 && all.every((e) => Math.abs(e.max / (E.TYPES[e.type].hp * Math.pow(1.185, wave - 1) * (easy && e.type === 'boss' ? 0.6 : 1)) - 1) < 1e-9);
    };
    let same = 0;
    for (let w = 1; w <= 15; w++) if (plain(w, false) && plain(w, true)) same++;
    ok(same === 15, 'waves 1-15 have the health they always had (' + same + '/15)');
    ok([16, 17, 19].every((w) => plain(w, true)), 'Easy gets the softer bosses without the harder crowd');

    // a run saved in the middle of a wave keeps its shape
    const q = game(0, 19, false).queue[0];
    ok(Object.keys(q).sort().join() === 'gap,left,next,scale,type' && Object.keys(q.scale).sort().join() === 'armor,bounty,hp,speed', 'a saved wave has the same fields as before');
  }
  return { testTdLevel20Ramp };
};
