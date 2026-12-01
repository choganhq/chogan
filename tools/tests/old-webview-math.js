'use strict';
// #1358, #1359, #1360: an Android 8 phone whose WebView is older than Chrome 79 still had
// every card game but FreeCell, Klondike and Spider broken after #1303, its game bar under
// the status bar, no floating menu bar, and the update page on every start. Those engines
// know calc() but not clamp(), min() or max(): the card width (--cw) and every --safe-*
// inset were invalid where they were used. The core now works such values out to px, the
// insets have a max()-free twin, and "Open anyway" is remembered for that engine.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testOldWebViewMath() {
    head('clamp(), min() and max() on WebViews older than Chrome 79 (#1358, #1360)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  ui.hasAspectRatio = function');
    const end = core.indexOf('\n  ui.aspectFallback();\n', at);
    ok(at > 0 && end > at, 'chogan.js has the layout fallback, started once at load');
    const src = at > 0 && end > at ? core.slice(at, end) : '';
    function load(extra) {
      const sb = Object.assign({}, extra || {});
      sb.ui = { hasContainerQueries: () => !!(sb.CSS && sb.CSS.supports('container-type: size')) };
      vm.runInNewContext(src, sb);
      return sb.ui;
    }
    const ui = load();
    const has = typeof ui.mathPx === 'function';
    ok(has, 'the core can work out clamp/min/max/calc in px');
    const mp = (e, get, vw, vh) => (has ? ui.mathPx(e, get, vw, vh) : NaN);

    // 1. The arithmetic, on the shapes the pages write
    const cases = [
      ['clamp(44px, min(56px, (800px - 330px) / 2.6), 104px)', 56],
      ['clamp(44px, min(70px, (500px - 330px) / 2.6), 104px)', 65.38],
      ['clamp(44px, min(200px, 900px), 104px)', 104],
      ['clamp(44px, 10px, 104px)', 44],
      ['max(560px, calc(80px * 8))', 640],
      ['calc(var(--cw) * .86)', 86],
      ['clamp(26px, min(var(--cw) * .62, (700px - 400px) / 8), 32px)', 32],
      ['calc(var(--none, 12px) + 1px)', 13],
      ['calc(10px - -4px)', 14],
      ['clamp(56px, 6.5vw, 84px)', 56],
      ['3px', 3],
    ];
    const get = (n) => ({ '--cw': '100px' }[n]);
    const bad = cases.filter(([e, want]) => !(Math.abs(mp(e, get, 400, 800) - want) < 0.01));
    ok(!bad.length, 'every expression comes out right' + (bad.length ? ' (wrong: ' + bad.map(([e]) => e + ' = ' + mp(e, get, 400, 800)).join(' | ') + ')' : ''));
    const refused = ['calc(100% - 4px)', '2em', 'var(--none)', 'clamp(1px, 2px)', 'min(1px', 'alert(1)', '1px 2px'];
    ok(has && refused.every((e) => isNaN(mp(e, get, 400, 800))), 'a %, an em, a missing var or a broken expression gives no number, so the text stays');

    // 2. Every card width a page writes in cq units comes out in its own bounds
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
    const styles = (html) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    const files = ['www/lib/chogan.css'].concat(T.games().map((g) => 'www/games/' + g.id + '/index.html'));
    let n = 0;
    const wrong = [];
    for (const f of files) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, 'utf8');
      const css = strip(f.endsWith('.css') ? raw : styles(raw));
      const got = [];
      if (has) ui.aspectRules(css, () => true, got);
      // a phone held upright and turned, as the reporter used it; a later rule may read an
      // earlier one's --cw (Peak's rows), as the element's style does in the page
      for (const [w, h] of [[358, 640], [700, 320]]) {
        const vals = {};
        for (const r of got) {
          for (const name of Object.keys(r.vars)) {
            const v = mp(ui.cqPx(r.vars[name], w, h), (k) => vals[k], 390, 740);
            vals[name] = v + 'px';
            n++;
            const lim = /^clamp\(\s*([\d.]+)px,[\s\S]*,\s*([\d.]+)px\s*\)$/.exec(r.vars[name]);
            if (!(v > 0) || (lim && (v < +lim[1] - 0.01 || v > +lim[2] + 0.01))) wrong.push(f + ' ' + r.sel + ' ' + name + ' = ' + v);
          }
        }
      }
    }
    ok(n >= 24 && !wrong.length, 'every cq custom property of every page is worked out to px within its clamp (' + n + ' values' + (wrong.length ? '; ' + wrong.slice(0, 4).join(' | ') : '') + ')');

    // 3. A run on fake boxes: an engine with neither cq units nor clamp/min/max
    function el(sel) {
      const style = {};
      style.getPropertyValue = (k) => style[k] || '';
      style.setProperty = (k, v) => { style[k] = v; };
      style.removeProperty = (k) => { delete style[k]; };
      return { sel, offsetWidth: 400, offsetHeight: 300, style, parentNode: null,
        getBoundingClientRect: () => ({ width: 400, height: 300 }), compareDocumentPosition: () => 4 };
    }
    function run(supports) {
      const wrap = el('.dk-wrap');
      const area = { clientWidth: 400, clientHeight: 800 };
      wrap.parentNode = { closest: (s) => (s === '.ch-fit, .ch-gamemain' ? area : null) };
      const sheet = '.dk-wrap { --cw: clamp(44px, min(14cqw, (100cqh - 330px) / 2.6), 104px); --kw: min(var(--cw) * .62, 100cqh / 20); }';
      const CSS = { supports };
      const doc = {
        documentElement: { appendChild() {} },
        createElement: () => ({ style: {}, scrollHeight: 0, appendChild() {}, parentNode: { removeChild() {} } }),
        addEventListener() {},
        querySelectorAll: (s) => (s === 'style' ? [{ textContent: sheet }] : s === '.dk-wrap' ? [wrap] : []),
      };
      const cs = () => ({ display: 'block', boxSizing: 'border-box', maxHeight: 'none',
        paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0', getPropertyValue: () => '' });
      const win = { CSS, innerWidth: 400, innerHeight: 800, addEventListener() {}, matchMedia: () => ({ matches: true }), requestAnimationFrame: (f) => f() };
      load({ window: win, document: doc, CSS, getComputedStyle: cs }).aspectFallback();
      return wrap.style;
    }
    const old = src ? run(() => false) : {};
    ok(old['--cw'] === '56px' && old['--kw'] === '34.72px', 'below Chrome 79 the card width and the width made from it are plain px (' + old['--cw'] + ', ' + old['--kw'] + ')');
    // Chrome 79 to 104 knows clamp(): only the cq units are turned into px, as before
    const mid = src ? run((p, v) => (v === undefined ? !/container|aspect/.test(p) : true)) : {};
    ok(/^clamp\(44px, min\(56px/.test(mid['--cw'] || ''), 'from Chrome 79 the browser still does the clamp (' + mid['--cw'] + ')');
  }

  function testOldWebViewInsets() {
    head('Safe-area insets and the menu bar without max() (#1360, #1359)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // the first :root block holds the tokens; the @supports twin must give each math one a plain value
    const rootBody = (/(?:^|\})\s*:root\s*\{([^{}]*)\}/.exec(css) || [])[1] || '';
    const mathVars = [...rootBody.matchAll(/(--[\w-]+)\s*:\s*[^;]*\b(?:min|max|clamp)\(/g)].map((m) => m[1]);
    ok(mathVars.length >= 4, 'the tokens that use min/max/clamp are found (' + mathVars.join(', ') + ')');
    const twin = /@supports\s+not\s*\(\s*width:\s*max\(1px,\s*2px\)\s*\)\s*\{\s*:root\s*\{([^{}]*)\}\s*\}/.exec(css);
    ok(!!twin, 'chogan.css has an @supports block for engines without max()');
    const body = twin ? twin[1] : '';
    const missing = mathVars.filter((v) => !new RegExp('(?:^|[;\\s])' + v + '\\s*:\\s*[^;]+').test(body));
    ok(mathVars.length > 0 && !missing.length, 'every such token has a value there' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''));
    ok(!!body && !/\b(?:min|max|clamp)\(/.test(body), 'and none of those values needs min/max/clamp');
    ok(['t', 'b', 'l', 'r'].every((k) => new RegExp('--safe-' + k + ':\\s*var\\(--ch-inset-' + k + ',').test(body)),
      'the app\'s own insets (#1205) come first there, so the game bar clears the status bar');
    const nav = /@supports\s+not\s*\(\s*width:\s*min\(1px,\s*2px\)\s*\)\s*\{\s*\.ch-nav\s*\{([^{}]*)\}\s*\}/.exec(css);
    ok(!!nav && /width:\s*calc\(/.test(nav[1]) && /max-width:\s*480px/.test(nav[1]), 'the floating menu bar has a width without min()');
    const navAt = nav ? nav.index : -1, rail = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    ok(navAt > 0 && rail > navAt, 'and it comes before the landscape rail, which keeps its own width');
  }

  function testOldWebViewRemember() {
    head('"Open anyway" on the WebView page is remembered (#1358)');
    const html = fs.readFileSync(path.join(ROOT, 'www/old-webview.html'), 'utf8');
    const js = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
    ok(js.length > 0, 'the page has its script');
    function start(store, version, session) {
      const els = {}, went = [];
      const mem = session || {};
      vm.runInNewContext(js, {
        localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
        navigator: { language: 'de', userAgent: 'Mozilla/5.0 (Linux; Android 8.0.0; wv) Chrome/' + version + '.0.3945.136 Mobile Safari/537.36' },
        sessionStorage: { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; } },
        location: { replace: (u) => went.push(u) },
        document: { documentElement: {}, getElementById: (id) => (els[id] = els[id] || {}) },
      });
      return { went: went.join(' '), go: els.go };
    }
    const store = {};
    const first = start(store, 72);
    ok(first.went === '' && !!first.go && typeof first.go.onclick === 'function', 'an old engine sees the page the first time');
    if (first.go && typeof first.go.onclick === 'function') first.go.onclick();
    ok(store['chogan.webview.skip'] === '72', 'a tap on "Open anyway" is stored for this engine (' + store['chogan.webview.skip'] + ')');
    const session = {};
    ok(start(store, 72, session).went === 'index.html', 'the next start opens the app straight away');
    ok(start(store, 72, session).went === '', 'but only once a run, so a menu that fails to load cannot loop');
    ok(start(store, 74).went === '', 'a different engine asks again');
    ok(start({}, 72).went === '', 'without the choice the page stays');
  }
  return { testOldWebViewMath, testOldWebViewInsets, testOldWebViewRemember };
};
