'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  // The chosen pill of a segmented control jumped to the new choice (#1481). The core's own
  // code runs here against a small fake DOM, so the test sees where the pill starts and ends.
  const js = () => fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');

  function world(opts) {
    const all = [];
    const animations = [];
    function node(cls) {
      const n = {
        cls: (cls || '').split(' ').filter(Boolean), kids: [], attrs: {}, listeners: {}, parentNode: null,
        classList: {
          add: (c) => { if (!n.cls.includes(c)) n.cls.push(c); },
          remove: (c) => { n.cls = n.cls.filter((x) => x !== c); },
          contains: (c) => n.cls.includes(c)
        },
        getAttribute: (k) => n.attrs[k],
        setAttribute: (k, v) => { n.attrs[k] = String(v); },
        addEventListener: (k, f) => { n.listeners[k] = f; },
        appendChild: (c) => { c.parentNode = n; n.kids.push(c); return c; },
        removeChild: (c) => { n.kids = n.kids.filter((x) => x !== c); c.parentNode = null; return c; },
        querySelectorAll: (sel) => (sel === 'button' ? n.kids.filter((x) => x.tag === 'button') : n.kids.filter((x) => x.cls.includes(sel.slice(1))))
      };
      return n;
    }
    function el(tag, props) {
      const n = node(props.class);
      n.tag = tag;
      n.style = props.style;
      if (props['aria-selected']) n.attrs['aria-selected'] = props['aria-selected'];
      if (tag === 'button') {
        const at = () => n.parentNode.kids.indexOf(n);
        Object.defineProperties(n, {
          offsetLeft: { get: () => 3 + at() * 52 }, offsetTop: { get: () => 3 },
          offsetWidth: { get: () => 50 }, offsetHeight: { get: () => 38 }
        });
        n.animate = () => {};
      }
      if (tag === 'span') {
        // an absolutely placed pill has a box of its own, here the one it was given
        n.offsetLeft = parseInt(props.style.left, 10); n.offsetTop = parseInt(props.style.top, 10);
        n.offsetWidth = parseInt(props.style.width, 10); n.offsetHeight = parseInt(props.style.height, 10);
        n.animate = (frames, timing) => { const run = { frames, timing }; animations.push(run); return run; };
      }
      if (props.class === 'ch-seg') all.push(n);
      return n;
    }
    const ui = { reduceMotion: () => opts.reduce() };
    const $$ = (sel, root) => (root ? Array.prototype.slice.call(root.querySelectorAll(sel)) : all.filter((x) => x.attached !== false));
    const src = (js().match(/(  function boxOf\(b\)[\s\S]*?)?  ui\.segmented = function[\s\S]*?\n  \};/) || [''])[0];
    vm.runInNewContext(src, { ui, el, $$, Chogan: { feedback: () => {} } });
    return { ui, all, animations, src };
  }

  const three = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }];
  const pills = (w) => w.kids.filter((x) => x.cls.includes('ch-seg__pill'));

  function testSegSlide() {
    head('Segmented control: the chosen pill slides to the new choice (#1481)');
    let reduce = false;
    let w = world({ reduce: () => reduce });
    ok(/ui\.segmented = function/.test(w.src), 'ui.segmented is found in the core');
    const got = [];
    let seg = w.ui.segmented(three, 'a', (v) => got.push(v));
    const tap = (s, i) => s.querySelectorAll('button')[i].listeners.click();

    tap(seg, 2);
    ok(got.join() === 'c', 'the choice still reaches the caller');
    const run = w.animations[0];
    ok(w.animations.length === 1 && run.frames[0].left === '3px' && run.frames[1].left === '107px',
      'a pill travels from the old choice to the new one');
    ok(pills(seg).length === 1 && seg.cls.includes('ch-seg--sliding'), 'the chosen button gives up its own fill while the pill is on its way');
    tap(seg, 1);
    ok(pills(seg).length === 1, 'a second tap mid-slide leaves only one pill');
    if (run) run.onfinish();
    ok(seg.cls.includes('ch-seg--sliding'), 'the first slide ending does not cut the second one short');
    if (w.animations[1]) w.animations[1].onfinish();
    ok(pills(seg).length === 0 && !seg.cls.includes('ch-seg--sliding'), 'the pill is gone once it has arrived');

    const before = w.animations.length;
    tap(seg, 1);
    ok(w.animations.length === before, 'tapping the choice already made moves nothing');
    reduce = true;
    tap(seg, 0);
    ok(w.animations.length === before, 'reduced motion: no slide');
    reduce = false;
    seg = w.ui.segmented(three, 'a', () => { reduce = true; });
    tap(seg, 2);
    ok(w.animations.length === before, 'choosing Animations: Off does not animate on its way out');

    // theme, language and motion redraw the page: the slide goes on in the new picker
    reduce = false;
    w = world({ reduce: () => false });
    let fresh = null;
    const old = w.ui.segmented(three, 'a', () => {
      old.isConnected = false;
      old.attached = false;
      fresh = w.ui.segmented(three, 'c', () => {});
    });
    old.querySelectorAll('button')[2].listeners.click();
    ok(fresh && w.animations.length === 1 && pills(fresh).length === 1, 'a redrawn picker takes over the slide');

    // a second tap mid-slide starts from where the pill is, not from where it was going
    w = world({ reduce: () => false });
    seg = w.ui.segmented(three, 'a', () => {});
    tap(seg, 2);
    const flying = pills(seg)[0];
    if (flying) Object.assign(flying, { offsetLeft: 40, offsetTop: 3, offsetWidth: 50, offsetHeight: 38 });
    tap(seg, 1);
    ok(w.animations[1] && w.animations[1].frames[0].left === '40px', 'a second tap mid-slide goes on from where the pill is');
    ok(typeof w.ui.stopSlide === 'function', 'a screen can stop a slide it overrides');
    if (w.ui.stopSlide) w.ui.stopSlide(seg);
    ok(pills(seg).length === 0 && !seg.cls.includes('ch-seg--sliding'), 'a stopped slide leaves nothing behind');
    ok(/C\.ui\.stopSlide\(row\);/.test(fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8')), 'Esc, which resets the menu filters itself, stops the slide');

    // a game's own switch built on aria-pressed (Sums: erase or keep)
    ok(typeof w.ui.slideChoice === 'function', 'a game can slide its own switch');
    if (w.ui.slideChoice) {
      const sw = w.ui.segmented(three, 'a', () => {});
      const bs = sw.querySelectorAll('button');
      bs.forEach((b, i) => { delete b.attrs['aria-selected']; b.setAttribute('aria-pressed', i === 0); });
      const n = w.animations.length;
      w.ui.slideChoice(sw, () => bs.forEach((b, i) => b.setAttribute('aria-pressed', i === 1)));
      ok(w.animations.length === n + 1 && w.animations[n].frames[1].left === '55px', 'the pill slides to the button now pressed');
    }
    ok(/C\.ui\.slideChoice\(tools, render\)/.test(fs.readFileSync(path.join(ROOT, 'www/games/sums/index.html'), 'utf8')), 'the Sums erase/keep switch uses it');

    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    ok(/\.ch-seg__pill \{ position: absolute;/.test(css) && /\.ch-seg button \{[^}]*z-index: 1;/.test(css), 'the pill is laid under the labels');
  }

  return { testSegSlide };
};
