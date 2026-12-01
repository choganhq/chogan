'use strict';
// #1360: in an old WebView the Nain Jaune hand was 2px wide. The game lays its hand out from
// a measured card while the page is still loading, before the core's fallback has written
// --cw in px, and nothing told it to lay the hand out again. A game's own resize handler also
// runs before the core's pass, so turning the phone read the old width too. The core now
// sends `resize` after a pass that changed a card value, and only then.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testFallbackSignal() {
    head('Games lay their cards out again after the fallback has sized them (#1360)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  ui.hasAspectRatio = function');
    const end = core.indexOf('\n  ui.aspectFallback();\n', at);
    ok(at > 0 && end > at, 'chogan.js has the layout fallback');
    if (!(at > 0 && end > at)) return;

    // supports: what CSS.supports answers. Returns the fake page around one .nj-wrap.
    function page(supports) {
      const style = {};
      style.getPropertyValue = (k) => style[k] || '';
      style.setProperty = (k, v) => { style[k] = v; };
      style.removeProperty = (k) => { delete style[k]; };
      const area = { clientWidth: 400, clientHeight: 800 };
      const wrap = { style, offsetWidth: 400, offsetHeight: 300, parentNode: { closest: () => area },
        getBoundingClientRect: () => ({ width: 400, height: 300 }), compareDocumentPosition: () => 4 };
      const sheet = '.nj-wrap { --cw: clamp(40px, min(11cqw, (100cqh - 420px) / 1.6), 92px); }';
      const doc = {
        documentElement: { appendChild() {} },
        createElement: () => ({ style: {}, scrollHeight: 0, appendChild() {}, parentNode: { removeChild() {} } }),
        addEventListener() {},
        querySelectorAll: (s) => (s === 'style' ? [{ textContent: sheet }] : s === '.nj-wrap' ? [wrap] : []),
      };
      const listeners = [], frames = [];
      let sent = 0;
      const win = {
        innerWidth: 400, innerHeight: 800, matchMedia: () => ({ matches: true }),
        addEventListener: (type, f) => { if (type === 'resize') listeners.push(f); },
        dispatchEvent: (e) => { if (e.type === 'resize') { sent++; listeners.slice().forEach((f) => f(e)); } },
        requestAnimationFrame: (f) => frames.push(f),
      };
      const CSS = { supports };
      const cs = () => ({ display: 'block', boxSizing: 'border-box', maxHeight: 'none',
        paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0', getPropertyValue: () => '' });
      const sb = { window: win, document: doc, CSS, getComputedStyle: cs,
        Event: function (type) { this.type = type; } };
      sb.ui = { hasContainerQueries: () => !!CSS.supports('container-type: size') };
      vm.runInNewContext(core.slice(at, end), sb);
      sb.ui.aspectFallback();
      return {
        area, style, listeners, win,
        sent: () => sent,
        // runs queued passes; a loop of pass, resize, pass would never empty the queue
        flush: () => { let n = 0; while (frames.length && n < 20) { n++; frames.shift()(); } return n; },
      };
    }

    for (const [name, supports] of [['below Chrome 79', () => false],
      ['Chrome 79 to 104', (p, v) => (v === undefined ? !/container|aspect/.test(p) : true)]]) {
      const p = page(supports);
      // the game: renders while loading, and again on every resize
      const seen = [];
      const render = () => seen.push(p.style['--cw'] || '');
      render();
      p.win.addEventListener('resize', render);
      const frames = p.flush();
      const first = seen[seen.length - 1];
      ok(seen[0] === '' && /px/.test(first), name + ': the game, rendered before the card width existed, is rendered again with it (' + first + ')');
      ok(p.sent() === 1 && frames < 20, name + ': one resize, no loop (' + p.sent() + ' sent, ' + frames + ' passes)');

      // a real resize that changes nothing must not make a second one
      p.listeners.slice().forEach((f) => f({ type: 'resize' }));
      p.flush();
      ok(p.sent() === 1, name + ': a pass with the same values sends nothing (' + p.sent() + ')');

      // turning the phone: the game's own handler runs first, with the old width
      p.area.clientWidth = 700; p.area.clientHeight = 480;
      p.listeners.slice().forEach((f) => f({ type: 'resize' }));
      const stale = seen[seen.length - 1];
      p.flush();
      const turned = seen[seen.length - 1];
      ok(stale === first && turned !== first && turned === p.style['--cw'] && p.sent() === 2,
        name + ': after a turn the game is rendered with the new width (' + stale + ' then ' + turned + ')');
    }
  }
  return { testFallbackSignal };
};
