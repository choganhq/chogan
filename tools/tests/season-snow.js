// #2101: the Christmas snow on the menu was one kind of plain dot. This runs the real
// particle layer against a recording canvas and reads back what was stamped on a frame.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, vm } = T;

  // Runs the menu's decorate() with the Christmas look and returns the drawing calls of
  // two frames a second apart (times are fed by hand, so nothing waits).
  function snow(opts) {
    const frames = [], stamps = [], dots = [];
    let cur = null, layer = null;
    const el = () => {
      const state = { globalAlpha: 1, angle: 0, stack: [] };
      const ctx = new Proxy(state, {
        get: (o, k) => k in o ? o[k]
          : k === 'rotate' ? (a) => { o.angle += a; }
          : k === 'save' ? () => o.stack.push([o.globalAlpha, o.angle])
          : k === 'restore' ? () => { [o.globalAlpha, o.angle] = o.stack.pop(); }
          : k === 'drawImage' ? (img, x, y, w) => cur && (layer = o) && cur.push({ img, size: w, alpha: o.globalAlpha, angle: o.angle })
          : k === 'arc' ? (x, y, r) => { if (cur) dots.push({ o, r, alpha: o.globalAlpha }); }
          : () => {}
      });
      const node = {
        width: 0, height: 0, style: {}, getContext: () => ctx, setAttribute() {}, appendChild() {},
        insertBefore() {}, getBoundingClientRect: () => ({ width: 390 }), classList: { add() {}, remove() {} }
      };
      return node;
    };
    const root = el();
    root.getAttribute = () => null;
    const win = {
      location: { search: '?season=christmas' }, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
      document: { documentElement: root, head: el(), body: el(), createElement: el, addEventListener() {}, removeEventListener() {} },
      Chogan: { state: { settings: opts.settings || {} }, strings() {}, ui: { reduceMotion: () => !!opts.reduce } },
      addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {},
      requestAnimationFrame: (f) => { frames.push(f); return frames.length; }
    };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'www/lib/season.js'), 'utf8'), { window: win, Intl, Math, Date, Object, Number });
    const header = { querySelector: () => null, parentNode: { insertBefore() {} }, getBoundingClientRect: () => ({ width: 390 }) };
    win.ChoganSeason.decorate(header);
    for (const t of [1000, 1100, 1200]) {
      cur = []; dots.length = 0;
      for (const f of frames.splice(0)) f(t);
      cur.dots = dots.filter((d) => d.o === layer); // arcs inside a sprite are not flakes
      stamps.push(cur);
    }
    return stamps;
  }

  function testSeasonSnow() {
    head('Seasonal looks: the Christmas snow has shapes, turns, and differs in size and opacity (#2101)');
    const [, a, b] = snow({});
    const n = a.length + a.dots.length;
    ok(n >= 20 && n <= 48, 'a phone screen gets 20 to 48 flakes, no more than before (' + n + ')');
    ok(a.length > 0, 'crystals are stamped (' + a.length + ')');
    ok(a.dots.length > 0 && a.dots.every((d) => d.r >= 1.2 && d.r <= 2.4), 'the far dots are real circles, not shrunk pictures (' + a.dots.length + ')');
    const uniq = (f) => new Set(a.map(f)).size;
    ok(uniq((d) => d.img) >= 4, 'several different flake pictures are on screen (' + uniq((d) => d.img) + ')');
    ok(uniq((d) => d.img) <= 8, 'the pictures are drawn once and reused: at most 4 shapes in 2 colours (' + uniq((d) => d.img) + ')');
    const sizes = a.map((d) => d.size), alphas = a.map((d) => d.alpha);
    ok(Math.max(...sizes) >= 1.4 * Math.min(...sizes) && Math.min(...sizes) >= 10 && Math.max(...sizes) <= 20, 'crystals differ in size, 10 to 20px (' + Math.min(...sizes).toFixed(1) + ' to ' + Math.max(...sizes).toFixed(1) + ')');
    ok(Math.max(...alphas) - Math.min(...alphas) >= 0.3 && Math.min(...alphas) >= 0.35 && Math.max(...alphas) <= 0.95, 'some are faint and some strong (' + Math.min(...alphas).toFixed(2) + ' to ' + Math.max(...alphas).toFixed(2) + ')');
    const turns = b.map((d, i) => d.angle - a[i].angle);
    ok(b.length === a.length && turns.some((x) => x > 0.01) && turns.some((x) => x < -0.01), 'they turn, some one way and some the other');
    ok(snow({ reduce: true }).every((f) => !f.length), 'nothing falls under reduced motion');
    ok(snow({ settings: { seasonal: false } }).every((f) => !f.length), 'nothing falls with holiday decorations off');
  }

  return { testSeasonSnow };
};
