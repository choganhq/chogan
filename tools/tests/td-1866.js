'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, loadEngine, rng } = T;
  const src = () => fs.readFileSync(path.join(ROOT, 'www/games/tower-defence/index.html'), 'utf8');

  // #1866 (from #1854): a tester asked for a speed above 2x and for more upgrade levels.
  function testTdSpeed4x() {
    head('Tower Defence: a 4x speed that runs more fixed steps, not a bigger dt (#1866)');
    const s = src();
    const click = (s.match(/speedBtn\.addEventListener\('click', function \(\) \{([\s\S]*?)\n  \}\);/) || [])[1] || '';
    ok(click.length > 0, 'the speed button handler found');
    // run the real handler body with a fake prefs to read the cycle back
    const prefs = { speed: 1 };
    const seen = [];
    const body = (click + '\n').replace(/ctx\.store\.set[^\n]*\n/, '').replace(/speedBtn\.textContent[^\n]*\n/, '').replace(/C\.feedback[^\n]*\n/, '');
    const step = new Function('prefs', body);
    for (let i = 0; i < 4; i++) { step(prefs); seen.push(prefs.speed); }
    ok(seen.join(',') === '2,4,1,2', 'the button cycles 1, 2, 4, 1 (' + seen.join(',') + ')');
    ok(/for \(var i = 0; i < mult; i\+\+\) \{\s*E\.step\(S, dt, Math\.random\)/.test(s), 'speed multiplies the number of steps; each step keeps the same dt');
    ok(!/E\.step\(S, dt \* /.test(s), 'dt is never scaled by the speed');
    ok(/prefs\.speed !== 1 && prefs\.speed !== 2 && prefs\.speed !== 4\) prefs\.speed = 1/.test(s), 'an unknown saved speed reads as 1');
    const rs = (s.match(/function restoreSaved\(saved\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
    ok(/prefs\.speed !== 1 && prefs\.speed !== 2 && prefs\.speed !== 4\) prefs\.speed = 1/.test(rs), 'a restored session with an unknown speed reads as 1');
    ok(/ctx\.store\.set\('prefs', prefs\)/.test(click), 'the chosen speed is saved with the other prefs');
    // determinism: 4 steps of 0.05 give the same state as 4 steps of 0.05 in any grouping
    const E = loadEngine('tower-defence', 'TdEngineFactory');
    const run = () => {
      const S = E.createGame({ path: E.genPath(rng(11), { minTurns: 5 }), money: 400, lives: 20 });
      const r = rng(2);
      E.build(S, ...(() => { for (let a = 0; a < E.GH; a++) for (let b = 0; b < E.GW; b++) if (E.canBuild(S, a, b)) return [a, b]; })(), 'archer');
      E.startWave(S, r);
      for (let k = 0; k < 400; k++) { for (let i = 0; i < 4; i++) E.step(S, 0.05, r); }
      return JSON.stringify([S.money, S.lives, S.wave, S.enemies.map((e) => Math.round(e.t * 1e6))]);
    };
    ok(run() === run(), 'the same seed gives the same state after 4x-style stepping');
  }

  function testTdLevelFive() {
    head('Tower Defence: a fifth upgrade level on every tower, old saves stay valid (#1866)');
    const E = loadEngine('tower-defence', 'TdEngineFactory');
    ok(E.MAX_LEVEL === 5, 'MAX_LEVEL is 5 (' + E.MAX_LEVEL + ')');
    const kinds = Object.keys(E.TOWERS);
    ok(kinds.length === 4, 'four tower kinds');
    for (const k of kinds) {
      const a = E.towerStats(k, 4), b = E.towerStats(k, 5);
      ok(b.dps > a.dps * 1.2 && b.range > a.range && b.range < a.range * 1.1, k + ': level 5 hits harder, range grows only a little');
      ok(E.upgradeCost(k, 4) > E.upgradeCost(k, 3) && E.upgradeCost(k, 4) === Math.round(E.TOWERS[k].cost * 6), k + ': the last upgrade costs the most');
      ok(b.slow <= 0.68 + 1e-9, k + ': slow stays capped');
    }
    // a tower saved at level 4 loads, is still upgradeable once, and sells for its paid price
    const S = E.createGame({ path: E.genPath(rng(3), { minTurns: 5 }), money: 100000 });
    let spot = null;
    for (let r = 0; r < E.GH && !spot; r++) for (let c = 0; c < E.GW && !spot; c++) if (E.canBuild(S, r, c)) spot = [r, c];
    const t = E.build(S, spot[0], spot[1], 'cannon');
    t.level = 4;
    ok(E.upgrade(S, t) && t.level === 5 && !E.upgrade(S, t), 'a level-4 tower takes exactly one more upgrade');
    let paid = E.TOWERS.cannon.cost;
    for (let l = 0; l < 5; l++) paid += E.upgradeCost('cannon', l);
    ok(E.sellValue(S, t) === Math.round(paid * 0.6), 'sell value includes the fifth level');
  }
  return { testTdSpeed4x, testTdLevelFive };
};
