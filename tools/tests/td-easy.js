'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, loadEngine, rng } = T;

  // #1947: a player lost at every tenth-wave boss and asked for an easy mode.
  function testTdEasy() {
    head('Tower Defence: Easy has weaker bosses and more gold, Normal is unchanged (#1947)');
    const E = loadEngine('tower-defence', 'TdEngineFactory');
    const at10 = (easy) => {
      const S = E.createGame({ path: E.genPath(rng(11), { minTurns: 5 }), money: 200, lives: 20, easy });
      S.wave = 9;
      E.startWave(S, rng(2));
      E.step(S, 0.01, rng(3));
      return S.enemies.filter((e) => e.type === 'boss')[0];
    };
    const n = at10(false), e = at10(true);
    ok(n && e, 'wave 10 brings a boss');
    ok(Math.abs(e.max / n.max - 0.6) < 1e-9, 'the Easy boss has 60% of the health (' + e.max / n.max + ')');
    const gold = (easy) => {
      const S = E.createGame({ path: E.genPath(rng(11), { minTurns: 5 }), money: 2000, lives: 20, easy });
      let built = 0;
      for (let r = 0; r < E.GH && built < 6; r++) for (let c = 0; c < E.GW && built < 6; c++) if (E.canBuild(S, r, c)) { E.build(S, r, c, 'archer'); built++; }
      const before = S.money;
      const rand = rng(4);
      E.startWave(S, rand);
      for (let k = 0; k < 4000 && S.waveActive; k++) E.step(S, 0.05, rand);
      return { kills: S.kills, gained: S.money - before - 28 };
    };
    const gn = gold(false), ge = gold(true);
    ok(gn.kills > 0 && ge.kills === gn.kills, 'the same kills on both levels (' + gn.kills + ')');
    ok(ge.gained > gn.gained * 1.2, 'kills pay more on Easy (' + ge.gained + ' against ' + gn.gained + ')');
    const s = fs.readFileSync(path.join(ROOT, 'www/games/tower-defence/index.html'), 'utf8');
    ok(/easy: !date && !!prefs\.easy/.test(s), 'the daily run is never Easy');
    ok(/lastWave: S\.lastWave, easy: S\.easy/.test(s) && /easy: v\.easy/.test(s), 'the level is saved with the run and restored');
    ok((s.match(/easyNote: '/g) || []).length === 14, 'the note is in all 14 languages');
  }

  return { testTdEasy };
};
