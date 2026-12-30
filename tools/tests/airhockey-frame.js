'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #2017: Air Hockey painted a full-screen gradient and eight soft glows in every frame and
  // read the layout before each one, so a slow phone showed about 12 frames a second. The
  // page's own scripts run here over a fake canvas, and a running frame is counted.
  function testAirHockeyFrame() {
    head('Air Hockey: what one frame costs (#2017)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/airhockey/index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script>\n([^]*?)<\/script>/g)].map((m) => m[1]);
    ok(scripts.length === 2, 'the page has its engine and its own script');

    const n = { glows: 0, gradients: 0, layout: 0, copies: 0 };
    let slot = { left: 0, top: 0, width: 360, height: 640 }, frames = [], resized = null, clock = 0;
    const context = () => {
      const g = { shadowBlur: 0, createRadialGradient: () => { n.gradients++; return { addColorStop() {} }; }, drawImage: () => { n.copies++; } };
      for (const f of ['fill', 'stroke', 'fillRect', 'fillText', 'strokeText']) g[f] = () => { if (g.shadowBlur > 0) n.glows++; };
      for (const f of ['setTransform', 'scale', 'save', 'restore', 'translate', 'rotate', 'beginPath', 'moveTo', 'lineTo', 'arc']) g[f] = () => {};
      return g;
    };
    const node = (tag) => {
      const g = tag === 'canvas' ? context() : null;
      return {
        width: 0, height: 0, style: {}, textContent: '', innerHTML: '',
        appendChild(c) { return c; }, addEventListener() {}, getContext: () => g,
        getBoundingClientRect: () => { n.layout++; return Object.assign({ right: slot.width, bottom: slot.height }, slot); }
      };
    };
    const no = () => {};
    const ctx = {
      store: { get: (k, d) => d, set: no }, firstLevel: (l) => l, button: no, main: node('div'), mount: no,
      autosave: no, save: no, clearSave: no, loadSave: () => null, tutorialIfNew: no, finish: no
    };
    const C = {
      el: (tag) => node(tag), boot: no, game: () => ctx, t: (k) => k, num: String, now: () => clock, icon: () => node('i'),
      state: { profile: {} }, players: { name: () => '' }, audio: { sfx: no }, feedback: no, onPause: no, onResume: no,
      eink: () => false, keyIs: () => false, ui: { reduceMotion: () => false, renamable: no }
    };
    const sb = {
      Chogan: C, URLSearchParams, location: { search: '' }, devicePixelRatio: 2, performance: { now: () => clock },
      document: { hidden: false, body: {}, createElement: node, querySelector: () => null, addEventListener: no },
      getComputedStyle: () => { n.layout++; return { getPropertyValue: () => '', fontFamily: 'x' }; },
      requestAnimationFrame: (f) => { frames.push(f); return 1; }, setTimeout: no,
      ResizeObserver: function (f) { resized = f; this.observe = no; }, addEventListener: no
    };
    sb.window = sb;
    // a fixed serve and bot: a goal inside the sixty frames redraws the page, which reads the
    // layout once and failed this check about one run in eight
    let seed = 1;
    sb.Math = Object.create(Math);
    sb.Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    vm.createContext(sb);
    for (const s of scripts) vm.runInContext(s, sb);
    const run = (count) => {
      let done = 0;
      for (let i = 0; i < count && frames.length; i++, done++) { clock += 1000 / 60; const q = frames; frames = []; q.forEach((f) => f(clock)); }
      return done;
    };
    const zero = () => { for (const k of Object.keys(n)) n[k] = 0; };

    ok(run(5) === 5 && n.glows >= 5, 'the match runs, and its glows are painted (' + n.glows + ')');
    zero();
    const ran = run(60);
    ok(ran === 60 && n.copies > 0, 'sixty running frames were drawn from kept pictures (' + n.copies + ' copies)');
    ok(n.glows === 0, 'no running frame paints a glow (' + n.glows + ')');
    ok(n.gradients === 0, 'no running frame builds a gradient (' + n.gradients + ')');
    ok(n.layout === 0, 'no running frame reads the layout (' + n.layout + ')');

    // a new slot size, as on a rotation, paints the table and the pieces again, once
    zero();
    slot = { left: 0, top: 0, width: 300, height: 500 };
    ok(typeof resized === 'function', 'the page watches its slot');
    if (resized) resized();
    ok(n.gradients === 1 && n.glows >= 5, 'a resize paints the table again (' + n.gradients + ' gradient, ' + n.glows + ' glows)');
    zero();
    run(30);
    ok(n.gradients === 0 && n.glows === 0 && n.copies > 0, 'and the frames after it only copy it');
  }
  return { testAirHockeyFrame };
};
