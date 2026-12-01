'use strict';
// #1303: on an Android 8 phone the menu showed names without icons, every card was a 2px
// line and Lights Off, Sums, Doubles, Number Drop and others had no board. Its WebView
// predates Chrome 88 and drops aspect-ratio, which sizes the menu icons, the shared cards
// and most boards; #790 only covered the one box directly inside .ch-fit. The core now
// reads the aspect-ratio rules from the raw CSS there and sets the missing side in pixels,
// and works out the card widths written in cq units (--cw), which the same WebViews drop.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testAspectFallback() {
    head('aspect-ratio on WebViews older than Chrome 88 (#1303)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  ui.hasAspectRatio = function');
    const end = core.indexOf('\n  ui.aspectFallback();\n', at);
    ok(at > 0 && end > at, 'chogan.js has the aspect-ratio fallback, started once at load');
    if (!(at > 0 && end > at)) return;
    const src = core.slice(at, end);
    ok(/ui\.aspectFallback = function \(\) \{\s*var noAr = !ui\.hasAspectRatio\(\), noCq = !ui\.hasContainerQueries\(\);\s*if \(!\(noAr \|\| noCq\) \|\| ui\.aspectFallback\.on\) return;/.test(src),
      'browsers that know aspect-ratio and container queries return before anything is read or written');

    function load(extra) {
      const sb = Object.assign({}, extra || {});
      // the core's own test for container queries, as fitFallback (#790) uses it
      sb.ui = { hasContainerQueries: () => !!(sb.CSS && sb.CSS.supports('container-type: size')) };
      vm.runInNewContext(src, sb);
      return sb.ui;
    }
    const ui = load();

    // 1. The parser, on the shapes the pages use
    const r = ui.aspectRules([
      '/* .x { aspect-ratio: 9 } */',
      '.a { width: var(--cw); aspect-ratio: 5 / 7; }',
      '.b svg { height: 70%; width: auto; aspect-ratio: 1 / 2; }',
      '.c { width: 10px; height: 20px; aspect-ratio: 1; }',
      '@media (min-width: 600px) { .d { aspect-ratio: 1; } }',
      '@container game (min-aspect-ratio: 5 / 4) { .e { aspect-ratio: 2; } }',
      '@supports (aspect-ratio: 1) { .f { aspect-ratio: 1; } }',
      '@supports (display: grid) { .g { aspect-ratio: auto 2 / 3 !important; } }',
      '.h { min-height: 4px; }',
    ].join('\n'), (c) => !/aspect-ratio/.test(c));
    const by = {};
    r.forEach((x) => { by[x.sel] = x; });
    ok(Object.keys(by).join(',') === '.a,.b svg,.d,.g',
      'rules found: width-led, height-led, inside @media and a true @supports; not a comment, both sides given, @container or a false @supports (' + Object.keys(by).join(',') + ')');
    ok(by['.a'] && by['.a'].from === 'w' && by['.a'].ar === '5 / 7', 'a rule with a width gets its height worked out');
    ok(by['.b svg'] && by['.b svg'].from === 'h', 'a rule with only a height (Trio\'s symbol) gets its width worked out');
    ok(by['.d'] && by['.d'].media.join() === '(min-width: 600px)', 'the @media condition is kept, so a rotation is asked again');
    ok(by['.g'] && by['.g'].ar === '2 / 3', '"auto" and !important are dropped from the value');

    // 2. Every aspect-ratio rule in the core and every page is found
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
    const styles = (html) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    const files = ['www/lib/chogan.css', 'www/index.html'].concat(T.games().map((g) => 'www/games/' + g.id + '/index.html'));
    let decl = 0, found = 0, read = 0;
    const missed = [];
    for (const f of files) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) { missed.push(f + ' (missing)'); continue; }
      read++;
      const raw = fs.readFileSync(p, 'utf8');
      const css = strip(f.endsWith('.css') ? raw : styles(raw));
      // outside @container and outside rules that give both a width and a height
      const plain = css.replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
      const n = [...plain.matchAll(/\{([^{}]*)\}/g)].filter((m) => /(^|[;\s])aspect-ratio\s*:/.test(m[1]) &&
        !(/(^|[;\s])width\s*:(?!\s*auto)/.test(m[1]) && /(^|[;\s])height\s*:(?!\s*auto)/.test(m[1]))).length;
      const got = ui.aspectRules(css, () => true).length;
      decl += n; found += got;
      if (got !== n) missed.push(f + ' ' + got + '/' + n);
    }
    ok(T.games().length >= 30 && read === files.length, 'the core, the menu and every game page were read (' + read + ' of ' + files.length + ')');
    ok(decl >= 60 && !missed.length, 'every aspect-ratio rule outside @container is found (' + found + ' of ' + decl + (missed.length ? '; ' + missed.slice(0, 5).join(' | ') : '') + ')');

    // 2b. The card widths written in cq units (--cw), which the same WebViews drop
    const cq = [];
    ui.aspectRules('.w { --cw: clamp(44px, min(14cqw, (100cqh - 330px) / 2.6), 104px); --x: 3px; gap: 2cqw; }' +
      ' @container game (min-aspect-ratio: 5 / 4) { .w { --cw: 9cqw; } } .v { --sw: 10px; }', null, cq);
    ok(cq.length === 1 && cq[0].sel === '.w' && Object.keys(cq[0].vars).join() === '--cw',
      'only custom properties in cq units are kept, and not inside @container (' + JSON.stringify(cq) + ')');
    const px = ui.cqPx('clamp(44px, min(14cqw, (100cqh - 330px) / 2.6), 104px)', 400, 800);
    ok(px === 'clamp(44px, min(56px, (800px - 330px) / 2.6), 104px)', 'cqw and cqh become pixels of the container, the rest stays for the browser (' + px + ')');
    ok(ui.cqPx('1.5cqi 10cqb 10cqmin 10cqmax .5cqw', 200, 100) === '3px 10px 10px 20px 1px', 'cqi, cqb, cqmin, cqmax and a leading point (' + ui.cqPx('1.5cqi 10cqb 10cqmin 10cqmax .5cqw', 200, 100) + ')');
    let cqDecl = 0, cqFound = 0;
    const cqMissed = [];
    for (const f of files) {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, 'utf8');
      const css = strip(f.endsWith('.css') ? raw : styles(raw)).replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
      const n = [...css.matchAll(/\{([^{}]*)\}/g)].reduce((a, m) => a + (m[1].match(/(?:^|[;\s])--[\w-]+\s*:[^;]*\dcq(?:w|h|i|b|min|max)\b/g) || []).length, 0);
      const got = [];
      ui.aspectRules(css, () => true, got);
      const k = got.reduce((a, r) => a + Object.keys(r.vars).length, 0);
      cqDecl += n; cqFound += k;
      if (k !== n) cqMissed.push(f + ' ' + k + '/' + n);
    }
    ok(cqDecl >= 10 && !cqMissed.length, 'every custom property in cq units outside @container is found (' + cqFound + ' of ' + cqDecl + (cqMissed.length ? '; ' + cqMissed.slice(0, 5).join(' | ') : '') + ')');

    // 3. The values and the box arithmetic
    const get = (n) => ({ '--fit-ar': ' calc(9 / 10) ', '--k': '' }[n]);
    const vals = [['5 / 7', 5 / 7], ['0.7', 0.7], ['1', 1], ['var(--fit-ar)', 0.9], ['var(--k, 2)', 2], ['var(--none)', 0]]
      .map(([v, want]) => [v, ui.aspectValue(v, get), want]);
    ok(vals.every(([, g, w]) => Math.abs(g - w) < 1e-9), 'ratios read: ' + vals.map(([v, g]) => v + '=' + (+g.toFixed(3))).join(', '));
    const z = { x: 0, y: 0 };
    const b1 = ui.aspectBox('w', 5 / 7, { w: 70, h: 2, border: true, pad: z, bord: z, maxH: Infinity });
    const b2 = ui.aspectBox('w', 1, { w: 100, h: 0, border: false, pad: { x: 10, y: 10 }, bord: { x: 2, y: 2 }, maxH: Infinity });
    const b3 = ui.aspectBox('w', 1, { w: 366, h: 19, border: true, pad: z, bord: z, maxH: 300 });
    const b4 = ui.aspectBox('h', 1 / 2, { w: 0, h: 80, border: false, pad: z, bord: z, maxH: Infinity });
    ok(b1.height === 98 && b1.width === undefined, 'a 70px card at 5:7 is 98px tall (' + JSON.stringify(b1) + ')');
    ok(b2.height === 88 && b2.width === undefined, 'content-box: the ratio is of the content, padding and border aside (' + JSON.stringify(b2) + ')');
    ok(b3.height === 300 && b3.width === 300, 'a max-height binds the width too, so a square board stays square (' + JSON.stringify(b3) + ')');
    ok(b4.width === 40 && b4.height === undefined, 'a height-led box gets its width (' + JSON.stringify(b4) + ')');

    // 4. A run on fake boxes: the old engine knows neither aspect-ratio nor cq units
    function el(sel, w, h, inline) {
      const style = Object.assign({ width: '', height: '' }, inline || {});
      style.getPropertyValue = (n) => style[n] || '';
      style.setProperty = (n, v) => { style[n] = v; };
      style.removeProperty = (n) => { delete style[n]; };
      return { sel, offsetWidth: w, offsetHeight: h, style,
        getBoundingClientRect: () => ({ width: w, height: h }), compareDocumentPosition: () => 4, parentNode: null };
    }
    const card = el('.kl-card', 47, 2), board = el('.lt-board', 366, 19), icon = el('.ch-game__icon', 113, 0), own = el('.own', 50, 30, { height: '30px' });
    const area = { clientWidth: 400, clientHeight: 800 };
    const wrap = el('.ce-wrap', 400, 300);
    wrap.parentNode = { closest: (s) => (s === '.ch-fit, .ch-gamemain' ? area : null) };
    const all = [card, board, icon, own, wrap];
    const sheet = '.kl-card { width: var(--cw); aspect-ratio: 5 / 7; } .lt-board { width: 100%; aspect-ratio: 1; max-height: 100%; }' +
      ' .ch-games--grid .ch-game__icon { width: 100%; height: auto; aspect-ratio: 1; } .own { aspect-ratio: 1; }' +
      ' .ce-wrap { --cw: clamp(44px, min(14cqw, (100cqh - 330px) / 2.6), 104px); }';
    const doc = {
      // an engine without aspect-ratio also measures flex gap (#1313); this one has none
      documentElement: { appendChild() {} },
      createElement: () => ({ style: {}, scrollHeight: 0, appendChild() {}, parentNode: { removeChild() {} } }),
      addEventListener() {},
      querySelectorAll: (s) => (s === 'style' ? [{ textContent: sheet }] : /^link/.test(s) ? [] :
        all.filter((e) => s === e.sel || (s === '.ch-games--grid .ch-game__icon' && e === icon))),
    };
    const CSS = { supports: () => false };
    const cs = (e) => ({ display: 'block', boxSizing: 'border-box', maxHeight: e === board ? '400px' : 'none',
      paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0',
      borderLeftWidth: '0', borderRightWidth: '0', borderTopWidth: '0', borderBottomWidth: '0', getPropertyValue: () => '' });
    const win = { CSS, addEventListener() {}, matchMedia: () => ({ matches: true }), requestAnimationFrame: (f) => f() };
    const u2 = load({ window: win, document: doc, CSS, getComputedStyle: cs });
    u2.aspectFallback();
    ok(card.style.height === '65.8px' && icon.style.height === '113px' && board.style.height === '366px',
      'the fallback gives the card, the menu icon and the Lights Off board their height (' + [card, icon, board].map((e) => e.style.height).join(', ') + ')');
    ok(own.style.height === '30px' && own.style.width === '', 'a size the game set inline is left alone');
    // this engine knows no clamp() either, so the whole width is worked out (#1360)
    ok(wrap.style['--cw'] === '56px', 'the card width is set in pixels of the game area (' + wrap.style['--cw'] + ')');
    const was = card.style.height;
    u2.aspectFallback();
    ok(card.style.height === was, 'starting it twice does nothing twice');
    const yes = { supports: () => true };
    const u3 = load({ window: Object.assign({}, win, { CSS: yes }), document: doc, CSS: yes, getComputedStyle: cs });
    const fresh = el('.kl-card', 47, 2), freshWrap = el('.ce-wrap', 400, 300);
    freshWrap.parentNode = wrap.parentNode;
    all.push(fresh, freshWrap);
    u3.aspectFallback();
    ok(fresh.style.height === '' && !freshWrap.style['--cw'], 'where aspect-ratio and container queries work nothing is written');
    // Chrome 88 to 104: aspect-ratio works, container queries do not
    const mid = { supports: (c) => !/container/.test(c) };
    const u4 = load({ window: Object.assign({}, win, { CSS: mid }), document: doc, CSS: mid, getComputedStyle: cs });
    u4.aspectFallback();
    ok(fresh.style.height === '' && /^clamp\(44px, min\(56px/.test(freshWrap.style['--cw'] || ''),
      'with aspect-ratio but no container queries only the card width is written (' + (fresh.style.height || 'no height') + ', ' + freshWrap.style['--cw'] + ')');

    // 5. Found by the independent check: a drag, and a card stretched by all four insets
    const fill = [];
    ui.aspectRules('.pk .c { position: absolute; top: -2px; right: -2px; bottom: -2px; left: -2px; width: auto; }' +
      ' .a { top: 0; left: 0; } .b { top: 0; right: auto; bottom: 0; left: 0; }', null, null, fill);
    ok(fill.map((x) => x.sel).join() === '.pk .c', 'only a rule with all four insets counts as stretched (' + fill.map((x) => x.sel).join() + ')');
    const rec = (was, now, name) => [{ type: 'attributes', attributeName: name || 'style', oldValue: was, target: { getAttribute: () => now } }];
    ok(typeof ui.aspectDirty === 'function' && !ui.aspectDirty(rec('top: 4px; transform: translate(1px, 2px);', 'top: 4px; transform: translate(9px, 8px); z-index: 5; transition: none;')),
      'a drag move (transform, z-index, transition) starts no pass');
    ok(typeof ui.aspectDirty === 'function' && ui.aspectDirty(rec('top: 4px', 'top: 4px; width: 20px')) && ui.aspectDirty([{ type: 'childList' }]) &&
      ui.aspectDirty(rec('a', 'a b', 'class')), 'a new size, a new node or a new class still does');
    ok(typeof ui.aspectDirty === 'function' && !ui.aspectDirty(rec('sp-card sp-card--drag', 'sp-card sp-card--drag', 'class')),
      'adding a class that is already there starts no pass');
    const seat = el('.pk .c', 2, 2);
    const u5 = load({ window: win, CSS, getComputedStyle: (e) => Object.assign(cs(e), { position: 'absolute' }),
      document: { documentElement: doc.documentElement, createElement: doc.createElement, addEventListener() {}, querySelectorAll: (s) => (s === 'style'
        ? [{ textContent: '.pk .c { aspect-ratio: 5 / 7; } .pk .c { position: absolute; top: -2px; right: -2px; bottom: -2px; left: -2px; width: auto; }' }]
        : s === '.pk .c' ? [seat] : []) } });
    u5.aspectFallback();
    ok(seat.style.height === 'calc(100% - (-2px) - (-2px))' && seat.style.width === 'calc(100% - (-2px) - (-2px))',
      'a card stretched by all four insets is sized by them, not by the ratio (' + (seat.style.width || '-') + ' x ' + (seat.style.height || '-') + ')');
  }
  return { testAspectFallback };
};
