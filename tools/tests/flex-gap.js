'use strict';
// #1313: WebViews older than Chrome 84 read gap on a flex box but leave no room, so rows of
// buttons, chips and labels touched and the menu's filter rows ran together. The core's
// fallback for old WebViews (#1303) now also finds the flex boxes with a gap in the raw CSS
// and gives the gap to their items as margins. Current engines never run any of it.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testFlexGapFallback() {
    head('flex gap on WebViews older than Chrome 84 (#1313)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  ui.hasAspectRatio = function');
    const end = core.indexOf('\n  ui.aspectFallback();\n', at);
    ok(at > 0 && end > at, 'chogan.js has the old-WebView fallback, started once at load');
    if (!(at > 0 && end > at)) return;
    const src = core.slice(at, end);

    function load(sb) {
      sb.ui = { hasContainerQueries: () => false };
      if (!sb.window) sb.window = sb;
      vm.runInNewContext(src, sb);
      return sb.ui;
    }

    // 1. Engines with aspect-ratio have flex gap: nothing is measured or added to the page
    let touched = 0;
    const modern = load({ CSS: { supports: () => true }, document: { createElement() { touched++; } } });
    ok(typeof modern.hasFlexGap === 'function' && modern.hasFlexGap() === true && touched === 0,
      'an engine with aspect-ratio counts as having flex gap without a measurement');

    // 2. Which margin stands in for the gap
    const ui = load({ CSS: { supports: () => false } });
    const box = (o) => Object.assign({ display: 'flex', flexDirection: 'row', flexWrap: 'nowrap', direction: 'ltr', columnGap: '8px', rowGap: '4px' }, o);
    const plan = (o) => ui.gapPlan ? ui.gapPlan(box(o)) : undefined;
    const p1 = plan({});
    ok(p1 && p1.main === 'marginLeft' && p1.gap === 8 && p1.cross === null, 'a row puts the column gap before each later item (' + JSON.stringify(p1) + ')');
    const p2 = plan({ direction: 'rtl' });
    ok(p2 && p2.main === 'marginRight', 'in Persian the row runs right to left, so the gap is on the right');
    const p3 = plan({ flexDirection: 'row-reverse' });
    ok(p3 && p3.main === 'marginRight', 'a reversed row puts it on the right');
    const p4 = plan({ flexDirection: 'column' });
    ok(p4 && p4.main === 'marginTop' && p4.gap === 4, 'a column uses the row gap above each later item');
    const p5 = plan({ flexDirection: 'column-reverse' });
    ok(p5 && p5.main === 'marginBottom', 'a reversed column puts it below');
    const p6 = plan({ flexWrap: 'wrap' });
    ok(p6 && p6.cross === 'marginTop' && p6.crossGap === 4, 'a wrapping row also spaces its lines');
    ok(plan({ display: 'grid' }) === null && plan({ display: 'block' }) === null, 'grids (gap since Chrome 66) and blocks need nothing');
    ok(plan({ columnGap: 'normal', rowGap: 'normal' }) === null && plan({ columnGap: '0px', rowGap: '0px' }) === null, 'a box without a gap needs nothing');
    const p7 = plan({ display: 'inline-flex' });
    ok(p7 && p7.main === 'marginLeft', 'inline-flex boxes count too');

    // 3. The parser keeps the rules that give a gap, and only those
    const gaps = [];
    ui.aspectRules('.a { display: flex; gap: var(--s-2); } .b { gap: 0; } .c { row-gap: 6px; } .d { column-gap: normal; }' +
      ' @media (min-width: 600px) { .e { gap: 4px 8px; } } .f { margin: 0; }', null, null, null, gaps);
    ok(gaps.map((g) => g.sel).join() === '.a,.c,.e' && gaps[2].media.join() === '(min-width: 600px)',
      'rules with a gap are found, with their @media; zero and normal are not (' + gaps.map((g) => g.sel).join() + ')');

    // 4. Every rule with a gap in the core, the menu and every game page is found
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
      const plain = css.replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
      const n = [...plain.matchAll(/\{([^{}]*)\}/g)].filter((m) => [...m[1].matchAll(/(?:^|[;\s])(?:row-|column-)?gap\s*:([^;]*)/g)]
        .some((g) => !/^(0(px)?|normal)(\s+(0(px)?|normal))?$/.test(g[1].replace(/!important/, '').trim()))).length;
      const got = [];
      ui.aspectRules(css, () => true, null, null, got);
      decl += n; found += got.length;
      if (got.length !== n) missed.push(f + ' ' + got.length + '/' + n);
    }
    ok(T.games().length >= 30 && read === files.length, 'the core, the menu and every game page were read (' + read + ' of ' + files.length + ')');
    ok(decl >= 300 && !missed.length, 'every rule with a gap outside @container is found (' + found + ' of ' + decl + (missed.length ? '; ' + missed.slice(0, 5).join(' | ') : '') + ')');

    // 5. The pass itself, on a small fake page without flex gap: a row of three chips in a
    // wrapping row, the third on a second line, and a column built with an inline gap
    function el(cs, kids, top) {
      const e = { style: {}, children: kids || [], cs: Object.assign({ display: 'block', position: 'static', marginLeft: '0px', marginRight: '0px', marginTop: '0px', marginBottom: '0px' }, cs), offsetTop: top || 0 };
      e.children.forEach((k) => { k.parentNode = e; });
      return e;
    }
    const chips = [el({}, [], 0), el({}, [], 0), el({}, [], 30), el({ position: 'absolute' }, [], 0)];
    const row = el({ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr', columnGap: '8px', rowGap: '6px' }, chips);
    const items = [el({}), el({ marginTop: '2px' }), el({})];
    const col = el({ display: 'flex', flexDirection: 'column', flexWrap: 'nowrap', direction: 'ltr', columnGap: '12px', rowGap: '12px' }, items);
    const sheet = { textContent: '.row { display: flex; flex-wrap: wrap; gap: 6px 8px; }' };
    let frame = null;
    const fake = {
      CSS: { supports: () => false },
      getComputedStyle: (e) => e.cs,
      requestAnimationFrame: (f) => { frame = f; },
      addEventListener() {}, matchMedia: () => ({ matches: true }),
      document: {
        documentElement: { appendChild() {} },
        createElement: () => ({ style: {}, scrollHeight: 0, appendChild() {}, parentNode: { removeChild() {} } }),
        addEventListener() {},
        querySelectorAll: (s) => s === 'style' ? [sheet] : s === '.row' ? [row] : s === '[style*="gap"]' ? [col] : []
      }
    };
    fake.window = fake;
    const page = load(fake);
    page.aspectFallback();
    ok(typeof frame === 'function', 'the fallback starts on an engine without aspect-ratio and flex gap');
    if (typeof frame !== 'function') return;
    frame();
    frame();                                                  // a second pass must not add the gap twice
    ok(!chips[0].style.marginLeft && chips[1].style.marginLeft === '8px', 'the second chip on a line gets the column gap before it (' + JSON.stringify(chips.map((c) => c.style)) + ')');
    ok(!chips[2].style.marginLeft && chips[2].style.marginTop === '6px', 'the chip that starts the second line gets the row gap above it, not beside it');
    ok(!chips[3].style.marginLeft && !chips[3].style.marginTop, 'an absolutely placed item is left alone');
    ok(!items[0].style.marginTop && items[2].style.marginTop === '12px', 'a column built with an inline gap gets it above each later item');
    ok(!items[1].style.marginTop, 'an item with its own margin on that side keeps it');
  }

  // #1313: the rest of what broke the menu and the core on WebViews before Chrome 87
  function testOldWebViewCore() {
    head('core CSS and menu on WebViews before Chrome 87 (#1313)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    // padding-inline and friends (Chrome 87) left the menu's filter chips at the wide padding,
    // so the players row broke onto two lines; a physical pair means the same in every engine
    const shorthands = css.match(/(^|[;{\s])(padding|margin)-(inline|block)\s*:|(^|[;{\s])(margin|padding)-block-(start|end)\s*:|(^|[;{\s])inset-(inline|block)\s*:/g) || [];
    ok(/padding-left: 6px; padding-right: 6px/.test(css) && shorthands.length === 0,
      'the core CSS has no logical shorthand that Chrome 79-86 drops (' + shorthands.map((s) => s.trim()).join(' ') + ')');
    // every inset-inline-start has a physical twin for engines that do not know it
    const sels = [];
    css.replace(/([^{};]+)\{[^{}]*inset-inline-start\s*:/g, (m, s) => { sels.push(s.trim()); return m; });
    const fb = css.match(/@supports not \(inset-inline-start: 0\) \{[\s\S]*?\n\}/);
    const missing = sels.filter((s) => !fb || !(fb[0].includes('[dir="ltr"] ' + s + ' {') && fb[0].includes('[dir="rtl"] ' + s + ' {')));
    ok(sels.length >= 4 && !missing.length, 'each of the ' + sels.length + ' rules with inset-inline-start has left and right twins for old engines (missing: ' + missing.join(' | ') + ')');
    // Element.matches(':focus-visible') throws before Chrome 86: arrow keys in the menu threw
    const bare = (menu.match(/\.matches\(\s*['"]:focus-visible['"]\s*\)/g) || []).length;
    const guarded = /function focusVisible\(n\) \{ try \{ return n\.matches\(':focus-visible'\); \} catch \(e\) \{ return true; \} \}/.test(menu);
    ok(guarded && bare === 1 && /focusVisible\(cur\)/.test(menu), 'the menu asks for :focus-visible only inside a try (' + bare + ' call, guarded ' + guarded + ')');
    // the tab bar's selected tab had no fill without color-mix (Chrome 111); the tint is behind
    // @supports, since a color-mix holding var() after the plain fill still won over it (#1566)
    ok(/\.ch-nav__item\[aria-selected="true"\] \{[^}]*background: var\(--c-surface-2\); \}/.test(css) &&
      /@supports \(background: color-mix[^{]*\{[^@]*\.ch-nav__item\[aria-selected="true"\] \{ background: color-mix/.test(css),
      'the selected tab keeps a plain fill where color-mix is not understood');
  }

  return { testFlexGapFallback, testOldWebViewCore };
};
