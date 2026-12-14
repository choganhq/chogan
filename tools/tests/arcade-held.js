'use strict';
// A key held while the window loses focus sends no keyup, so the paddle, the lander or the Morse
// tone went on by itself; and Tower Defence's wave marched on behind «Restart?» and the map list.
module.exports = ({ ok, head, fs, path, vm, ROOT }) => {
  const read = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');

  function testHeldKeysDropOnBlur() {
    head('arcade: a held key is released when the window loses focus');
    const cases = {
      airhockey: ['l', 'r', 'u', 'd', 'w'], pingpong: ['l', 'r', 'a', 'd'],
      lander: ['l', 'r', 't'], hillrider: ['g', 'b'],
    };
    const blur = (id) => (read(id).match(/window\.addEventListener\('blur', (function \(\) \{.*\})\);/) || [])[1];
    for (const id of Object.keys(cases)) {
      const keys = {};
      cases[id].forEach((k) => { keys[k] = true; });
      const fn = blur(id);
      if (fn) vm.runInNewContext('(' + fn + ')()', { keys });
      ok(!!fn && cases[id].every((k) => keys[k] === false), id + ': blur releases ' + cases[id].join(' '));
    }
    const dropped = [];
    if (blur('hop')) vm.runInNewContext('(' + blur('hop') + ')()', { drop: (s) => dropped.push(s) });
    ok(dropped.join() === 'l,r', 'hop: blur drops both directions');
    const ups = [];
    const env = { spaceDown: true, keyUp: (t, cancelled) => ups.push(cancelled) };
    if (blur('morse')) vm.runInNewContext('(' + blur('morse') + ')()', env);
    ok(env.spaceDown === false && ups.join() === 'true', 'morse: blur cancels the keyed tone');
  }

  function testTowerDefenceHoldsBehindAWindow() {
    head('arcade: Tower Defence waits while a window is open');
    const src = (read('tower-defence').match(/\n {2}function loop\(now\) \{[\s\S]*?\n {2}\}\n/) || [])[0];
    ok(!!src, 'the loop is found');
    if (!src) return;
    let steps = 0;
    let open = true;
    const env = {
      S: { over: false, waveActive: true, effects: [] }, lastT: 1000, autoAt: 0, wasActive: false, raf: 0, AUTO_MS: 3000,
      prefs: { speed: 1, auto: true }, E: { step: () => { steps++; } }, document: { querySelector: () => (open ? {} : null) },
      requestAnimationFrame: () => 1, takeShots() {}, hudTick() {}, draw() {}, launchWave() { env.launched = true; },
      startBtn: {}, C: { t: () => '', num: String },
    };
    vm.createContext(env);
    vm.runInContext(src, env);
    env.loop(1016);
    ok(steps === 0, 'no step while a window is open');
    env.S.waveActive = false;
    env.wasActive = false;
    env.autoAt = 2000;
    env.loop(9000);
    ok(!env.launched && env.autoAt > 9000, 'the auto countdown stands still behind the window');
    open = false;
    env.S.waveActive = true;
    env.autoAt = 0;
    env.loop(9016);
    ok(steps === 1, 'the wave goes on once it is closed');
  }

  return { testHeldKeysDropOnBlur, testTowerDefenceHoldsBehindAWindow };
};
