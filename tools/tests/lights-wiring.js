'use strict';
// #1612: the hidden wiring mode of Lights Off promises exactly one solving combination,
// a wiring that is not a switch per lamp, and a second saved board that leaves the first alone
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, vm, ROOT } = T;
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

  function testLightsWiring() {
    head('Lights Off — hidden wiring (#1612)');
    const E = loadEngine('lights', 'LightsEngineFactory');
    ok(Array.isArray(E.WSIZES) && E.WSIZES[0] === 4 && E.WSIZES.length >= 3 && E.WSIZES.every((n) => n <= 12), 'sizes start at 4 switches and stay small enough for a phone');
    if (!Array.isArray(E.WSIZES)) return;

    for (const n of E.WSIZES) {
      const r = rng(1612 + n), full = (1 << n) - 1;
      let one = 0, same = 0, mixed = 0, weight = 0, made = 0;
      for (let t = 0; t < 200; t++) {
        const w = E.genWiring(n, r);
        // every one of the 2^n combinations, without the solver
        const hits = [];
        for (let c = 0; c <= full; c++) {
          let m = 0;
          for (let i = 0; i < n; i++) if ((c >> i) & 1) m ^= w[i];
          if (m === full) hits.push(c);
        }
        made++;
        if (hits.length === 1) one++;
        const x = E.solveWiring(w, n);
        if (x && x.reduce((a, v, i) => a | (v << i), 0) === hits[0]) same++;
        const cnt = (m) => m.toString(2).split('1').length - 1;
        const perLamp = Array.from({ length: n }, (_, l) => w.filter((m) => (m >> l) & 1).length);
        if (w.length === n && w.every((m) => cnt(m) >= 2 && m <= full) && perLamp.every((k) => k >= 2)) mixed++;
        const k = x ? x.filter(Boolean).length : 0;
        if (k >= 2 && k < n) weight++;
      }
      ok(made === 200 && one === 200, n + ' switches: 200 wirings, each with exactly one solving combination (' + one + ')');
      ok(same === 200, n + ' switches: the solver finds that combination (' + same + ')');
      ok(mixed === 200, n + ' switches: every switch moves 2+ lamps and every lamp hangs on 2+ switches (' + mixed + ')');
      ok(weight === 200, n + ' switches: the answer is neither one flip nor every switch on (' + weight + ')');
    }

    const onePerLamp = [1, 2, 4, 8];
    ok(E.solveWiring(onePerLamp, 4) && !E.goodWiring(onePerLamp, 4), 'one switch per lamp has one answer and is refused as boring');
    ok(E.solveWiring([3, 6, 12, 7], 4) !== null && E.solveWiring([3, 6, 5, 9], 4) === null, 'independent switches solve; 3 ^ 6 ^ 5 = 0 does not');
    ok(E.solveWiring([3, 6, 5, 3], 4) === null && !E.goodWiring([3, 6, 5, 3], 4), 'a singular wiring has no single answer and is refused');
    ok(E.wireStars(8, 4, 0) === 3 && E.wireStars(9, 4, 0) === 2 && E.wireStars(13, 4, 0) === 1 && E.wireStars(4, 4, 1) === 2 && E.wireStars(20, 4, 1) === 1, 'stars go by moves per switch, a hint leaves two at most');

    const w = E.genWiring(4, rng(7)), good = { n: 4, w: w, sw: [0, 0, 0, 0], moves: 0, hints: 0 };
    const bad = (o) => !E.validWiring(Object.assign({}, good, o));
    ok(E.validWiring(good), 'a fresh wiring save is accepted');
    ok(bad({ n: 5 }) && bad({ w: [3, 6, 5, 3] }) && bad({ w: [3, 6, 5, 99] }) && bad({ sw: [0, 0, 2, 0] }) && bad({ sw: [0, 0] }) && bad({ moves: -1 }) && bad({ sw: E.solveWiring(w, 4) }) && !E.validWiring(null),
      'a damaged, out of range or already solved save is refused');

    // the core keeps the first mode's board: run its own save function against a fake store
    const core = read('www/lib/chogan.js');
    const at = core.indexOf('save: function () {', core.indexOf('var slot'));
    const end = core.indexOf('\n      },', at);
    const src = core.slice(at + 'save: '.length, end) + '\n}';
    let slot = 'classic board', hidden = 0;
    const run = (answer) => vm.runInNewContext('(' + src + ')()', {
      saveFn: () => answer, slot: 'session', Date: Date, Object: Object,
      store: { set: (k, v) => { slot = v; }, remove: () => { slot = null; } },
      hideResultBtn: () => { hidden++; }
    });
    run({ keep: true, inProgress: true });
    const liveKept = slot === 'classic board' && hidden === 1;
    run({ keep: true, inProgress: false });
    ok(liveKept && slot === 'classic board' && hidden === 1, 'a save that answers keep neither empties nor overwrites the slot');
    run({ inProgress: false });
    ok(slot === null, 'without keep a finished board still empties the slot');
    ok(/if \(!o\.keepSave\) ctx\.clearSave\(\);/.test(core), 'finishing a kept board leaves the slot alone');

    const page = read('www/games/lights/index.html');
    ok(/keepSave: true/.test(page) && /ctx\.store\.set\('wiring'/.test(page) && /keep: true/.test(page), 'the wiring board is saved under its own key');
    ok(/wire\.addEventListener\('keydown', onArrow\)/.test(page), 'the switches can be walked with the arrows');
    ok(/var mode = !dailyDate && prefs\.mode === 'wire'/.test(page), 'the daily stays the neighbours puzzle');
  }

  return { testLightsWiring };
};
