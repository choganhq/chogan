'use strict';
// #1612: the hidden wiring mode of Lights Off promises exactly one solving combination,
// a wiring that is not a switch per lamp, and a second saved board that leaves the first alone
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, vm, ROOT } = T;
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

  function testLightsWiring() {
    head('Lights Off — hidden wiring (#1612)');
    const E = loadEngine('lights', 'LightsEngineFactory');
    const sizes = Array.from({ length: 22 }, (_, k) => k + 4);
    ok(JSON.stringify(E.WSIZES) === JSON.stringify(sizes), 'any count from 4 to 25 switches can be chosen');

    // full rank over GF(2), by the test's own elimination: then one combination and no other
    const rank = (w) => {
      const rows = w.slice();
      let r = 0;
      for (let bit = 0; bit < w.length; bit++) {
        const at = rows.findIndex((m, i) => i >= r && (m >> bit) & 1);
        if (at < 0) continue;
        [rows[r], rows[at]] = [rows[at], rows[r]];
        for (let i = r + 1; i < rows.length; i++) if ((rows[i] >> bit) & 1) rows[i] ^= rows[r];
        r++;
      }
      return r;
    };
    const cnt = (m) => m.toString(2).split('1').length - 1;
    const wrong = [], brute = [];
    let made = 0;
    for (const n of sizes) {
      const r = rng(1612 + n), full = (1 << n) - 1;
      for (let t = 0; t < (n <= 10 ? 100 : 30); t++) {
        const w = E.genWiring(n, r), x = E.solveWiring(w, n);
        made++;
        if (!x || x.length !== n || rank(w) !== n || E.lamps(w, x) !== full) { wrong.push(n + ' not unique'); continue; }
        const perLamp = Array.from({ length: n }, (_, l) => w.filter((m) => (m >> l) & 1).length);
        const k = x.filter(Boolean).length;
        if (!(w.length === n && w.every((m) => cnt(m) >= 2 && m <= full) && perLamp.every((v) => v >= 2) && k >= 2 && k < n)) wrong.push(n + ' boring');
        // the small boards once more without any elimination: every combination tried
        if (n <= 10 && t < 30) {
          let hits = 0;
          for (let c = 0; c <= full; c++) if (E.lamps(w, Array.from({ length: n }, (_, i) => (c >> i) & 1)) === full) hits++;
          brute.push(hits === 1);
        }
      }
    }
    ok(made === 1150 && wrong.length === 0, 'every size 4 to 25: one solving combination, no switch per lamp, answer neither one flip nor all on (' + made + ' wirings; ' + (wrong.slice(0, 4).join(', ') || 'none wrong') + ')');
    ok(brute.length === 210 && brute.every(Boolean), 'sizes 4 to 10: trying every combination finds exactly one (' + brute.length + ')');

    // the grid of lamps and switches: no size is left without a usable shape
    const slots = [[336, 360], [366, 500], [344, 276], [880, 690]];
    const narrow = [];
    if (E.wireCols) for (const n of sizes) for (const [w, h] of slots) {
      const c = E.wireCols(n, w, h), size = Math.min(w / c, h / (Math.ceil(n / c) * 2.3));
      if (!(c >= 2 && c <= n && size >= 30)) narrow.push(n + '@' + w + 'x' + h + ' ' + Math.round(size));
    }
    ok(!!E.wireCols && narrow.length === 0, 'every size has columns at least 30px wide on a 360px phone, upright, sideways and on a laptop (' + (narrow.slice(0, 4).join(', ') || 'all') + ')');
    let out = 0, stuck = 0;
    if (E.wireStep) for (const n of sizes) for (let c = 2; c <= n; c++) {
      const seen = new Set([0]), queue = [0];
      while (queue.length) {
        const i = queue.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = E.wireStep(n, c, i, dx, dy);
          if (!(Number.isInteger(j) && j >= 0 && j < n)) out++;
          else if (!seen.has(j)) { seen.add(j); queue.push(j); }
        }
      }
      if (seen.size !== n) stuck++;
    }
    ok(!!E.wireStep && out === 0 && stuck === 0, 'the arrows reach every switch and never leave a grid with a short last row (' + out + ' out, ' + stuck + ' unreachable)');
    const pay = E.wireReward ? sizes.map((n) => E.wireReward(n)) : [];
    ok(pay.length === 22 && String([pay[0], pay[2], pay[4], pay[6]]) === '2,8,4,16,6,25,9,36' && pay.every((p, i) => p[0] >= 1 && p[0] <= 12 && p[1] <= 50 && (!i || (p[0] >= pay[i - 1][0] && p[1] >= pay[i - 1][1]))),
      'every size pays, more switches never less, never above the biggest classic board');

    const onePerLamp = [1, 2, 4, 8];
    ok(E.solveWiring(onePerLamp, 4) && !E.goodWiring(onePerLamp, 4), 'one switch per lamp has one answer and is refused as boring');
    ok(E.solveWiring([3, 6, 12, 7], 4) !== null && E.solveWiring([3, 6, 5, 9], 4) === null, 'independent switches solve; 3 ^ 6 ^ 5 = 0 does not');
    ok(E.solveWiring([3, 6, 5, 3], 4) === null && !E.goodWiring([3, 6, 5, 3], 4), 'a singular wiring has no single answer and is refused');
    ok(E.wireStars(8, 4, 0) === 3 && E.wireStars(9, 4, 0) === 2 && E.wireStars(13, 4, 0) === 1 && E.wireStars(4, 4, 1) === 2 && E.wireStars(20, 4, 1) === 1, 'stars go by moves per switch, a hint leaves two at most');

    const w = E.genWiring(4, rng(7)), good = { n: 4, w: w, sw: [0, 0, 0, 0], moves: 0, hints: 0 };
    const bad = (o) => !E.validWiring(Object.assign({}, good, o));
    ok(E.validWiring(good), 'a fresh wiring save is accepted');
    ok(bad({ n: 5 }) && bad({ n: 26 }) && bad({ w: [3, 6, 5, 3] }) && bad({ w: [3, 6, 5, 99] }) && bad({ sw: [0, 0, 2, 0] }) && bad({ sw: [0, 0] }) && bad({ moves: -1 }) && bad({ sw: E.solveWiring(w, 4) }) && !E.validWiring(null),
      'a damaged, out of range or already solved save is refused');

    const big = E.genWiring(25, rng(25));
    ok(E.validWiring({ n: 25, w: big, sw: big.map(() => 0), moves: 0, hints: 0 }), 'a 25-switch save is accepted');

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

    // The page's own functions, run on fakes: a result on its way, and where the focus goes
    const cut = (name) => {
      const from = page.indexOf('\n  function ' + name + '(');
      return from < 0 ? '' : page.slice(from, page.indexOf('\n  }\n', from) + 4);
    };
    function world() {
      const w = { later: [], finished: [], asked: 0, started: 0, focused: [] };
      const button = (k) => ({ disabled: false, getAttribute: () => k, focus() { w.focused.push(k); w.document.activeElement = this; } });
      const buttons = {};
      w.document = { activeElement: null, querySelector: () => null };
      w.top = { contains: (a) => !!a, querySelector: (q) => { const k = q.slice(9, -2); return buttons[k] || (buttons[k] = button(k)); } };
      Object.assign(w, {
        S: { n: 4, moves: 3 }, ended: true, pending: false, mode: 'wire', prefs: {}, startedAt: 0, WTUT: [],
        C: { now: () => 0, time: () => '', feedback() {}, t: (k) => k, ui: { reduceMotion: () => false, confirm() { w.asked++; } } },
        ctx: { finish: (r) => w.finished.push({ mode: w.mode, r: r }), store: { set() {}, get: () => true }, showTutorial() {} },
        setTimeout: (f) => w.later.push(f), save() {}, render() {}, resume() {}, fresh() { w.started++; }, isWire: () => w.mode === 'wire', button
      });
      vm.createContext(w);
      vm.runInContext(['finishUp', 'topKey', 'focusTop', 'setSize', 'setMode', 'afterWindow', 'askNew'].map(cut).join('\n'), w);
      return w;
    }
    const race = world();
    race.finishUp({ lines: [] });
    race.setMode('classic');
    race.setSize(9);
    race.askNew();
    const held = race.mode === 'wire' && race.started === 0 && race.finished.length === 0;
    race.later.forEach((f) => f());
    ok(held && race.finished.length === 1 && race.finished[0].mode === 'wire', 'until the result has opened, neither mode, size nor new puzzle can take its board away');
    race.setMode('classic');
    race.ended = false; race.S = { n: 5, moves: 2 };
    race.askNew();
    ok(race.mode === 'classic' && race.asked === 1 && race.started === 0, 'a reopened result asks before it replaces a half-played board');
    ok((page.match(/onAgain: [^\n]*askNew/g) || []).length === 2 && !/onAgain: [^\n]*fresh/.test(page), 'both result windows go through that question');
    const keys = world();
    keys.ended = false; keys.S = { n: 4, moves: 0 };
    keys.document.activeElement = keys.button('size9');
    keys.setSize(9);
    keys.document.activeElement = keys.button('modeclassic');
    keys.setMode('classic');
    ok(String(keys.focused) === 'size9,modeclassic', 'the focus returns to the size or mode that was chosen (' + keys.focused + ')');

    // a board that changes shape without the screen changing size, without container queries
    const src2 = core.slice(core.indexOf('  ui.hasContainerQueries = function'), core.indexOf('\n  // WebViews older than Chrome 88 drop aspect-ratio (#1303)'));
    const kid = { style: {} }, heard = {};
    const fit = { clientWidth: 360, clientHeight: 600, style: {}, firstElementChild: kid, parentNode: { classList: { contains: () => false } } };
    const main = { isConnected: true, clientWidth: 360, clientHeight: 700, classList: { toggle() {} }, querySelectorAll: () => [fit],
      addEventListener: (t, f) => { heard[t] = f; } };
    let ratio = '1';
    const sb = { ui: {}, CSS: { supports: () => false }, document: { documentElement: { classList: { add() {} } } },
      getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0', getPropertyValue: () => ratio }) };
    sb.window = { CSS: sb.CSS, addEventListener() {} };
    vm.runInNewContext(src2, sb);
    sb.ui.fitFallback(main);
    const first = kid.style.width;
    ratio = '0.5';
    if (heard['ch-refit']) heard['ch-refit']();
    ok(first === '360px' && kid.style.width === '300px', 'old WebViews size the board again when its shape changes (' + first + ' then ' + kid.style.width + ')');
    ok(/new Event\('ch-refit'\)/.test(page), 'the page asks for that after it changes the shape');
  }

  return { testLightsWiring };
};
