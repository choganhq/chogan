'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, ROOT } = T;
  // #1616: dragging the sight and letting go hit the exact spot every time. With reduced
  // motion (Android's "remove animations") the page dropped the wobble altogether, and
  // with it on, a release at any moment was steadier than the hard bot.
  function testDartsWobble() {
    head('Darts: the dragged sight wobbles enough to be a game (#1616)');
    const E = loadEngine('darts', 'DartsEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/darts/index.html'), 'utf8');
    // the page's own sightNow, run as it is
    const fn = (name) => (new RegExp('\\n  function ' + name + '\\([^]*?\\n  }\\n').exec(html) || [''])[0];
    const consts = (/\n  var WOBBLE = [\d.]+, SCATTER = [\d.]+;\n/.exec(html) || [''])[0];
    ok(fn('sightNow').length > 0, 'sightNow found in Darts');
    let t = 0;
    const sb = { E, C: { ui: { reduceMotion: () => false } }, performance: { now: () => t }, aiming: { at: [0, -0.6] }, kbAim: null, G: {} };
    vm.createContext(sb);
    vm.runInContext(consts + fn('wobble') + fn('sightNow') + '\nthis.sight = sightNow;', sb);
    // standard deviation of the sight per axis over two minutes of holding still
    const spread = (mode, level, reduced) => {
      sb.G = { mode, level };
      sb.C.ui.reduceMotion = () => reduced;
      let n = 0, sum = 0;
      for (t = 0; t < 120000; t += 17, n++) { const p = sb.sight(); sum += p[0] * p[0] + (p[1] + 0.6) * (p[1] + 0.6); }
      return Math.sqrt(sum / n / 2);
    };
    const easy = spread('bot', 'easy', false), medium = spread('bot', 'medium', false), hard = spread('bot', 'hard', false);
    ok(easy >= 0.05 && medium >= 0.075 && hard >= 0.09, 'the sight strays well past the treble ring, 0.047 wide (' + [easy, medium, hard].map((v) => v.toFixed(3)) + ')');
    ok(easy < medium && medium < hard && hard <= 0.11, 'a harder opponent means a shakier hand, never wilder than 0.11');
    ok(Math.abs(spread('people', 'hard', false) - medium) < 1e-9 && Math.abs(spread('solo', 'medium', false) - medium) < 1e-9, 'two players and the daily wobble as on medium');
    ok(Math.abs(spread('bot', 'medium', true) - medium) < 1e-9, 'reduced motion keeps the wobble (' + spread('bot', 'medium', true).toFixed(3) + ')');
    // too quick to cancel with the finger: in a quarter second the sight moves more than the treble ring is wide
    sb.C.ui.reduceMotion = () => false;
    sb.G = { mode: 'bot', level: 'medium' };
    let moved = 0, k = 0;
    for (let s = 0; s < 60000; s += 250, k++) { t = s; const a = sb.sight(); t = s + 250; const b = sb.sight(); moved += Math.hypot(a[0] - b[0], a[1] - b[1]); }
    ok(moved / k >= 0.08, 'the sight moves on average ' + (moved / k).toFixed(3) + ' in a quarter second');
  }
  return { testDartsWobble };
};
