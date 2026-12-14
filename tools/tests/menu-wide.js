'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // A small reading of chogan.css: every style rule with the @media blocks around it, so a
  // check can ask which max-width or column rule wins at a given window size. @supports
  // blocks are read as applying unless they start with "not" (the fallbacks for old engines).
  function parseCss(css) {
    css = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [];
    let i = 0;
    function block(media) {
      while (i < css.length) {
        const open = css.indexOf('{', i), close = css.indexOf('}', i);
        if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return; }
        if (open === -1) { i = css.length; return; }
        const prelude = css.slice(i, open).trim();
        i = open + 1;
        if (/^@media/.test(prelude)) block(media.concat([prelude.replace(/^@media\s*/, '')]));
        else if (/^@supports\s+not\b/.test(prelude)) block(media.concat(['__never__']));
        else if (/^@/.test(prelude)) block(media);
        else {
          const end = css.indexOf('}', i);
          const decl = {};
          for (const d of css.slice(i, end).split(';')) {
            const k = d.indexOf(':');
            if (k > 0) decl[d.slice(0, k).trim()] = d.slice(k + 1).trim();
          }
          rules.push({ selectors: prelude.split(',').map((s) => s.trim()), media, decl });
          i = end + 1;
        }
      }
    }
    block([]);
    return rules;
  }
  function mediaMatches(q, w, h) {
    if (q === '__never__') return false;
    return q.split(',').some((one) => one.trim().split(/\s+and\s+/).every((c) => {
      const m = c.trim().match(/^\(\s*([a-z-]+)\s*:\s*([a-z0-9.]+)\s*\)$/);
      if (!m) return false;
      const v = parseFloat(m[2]);
      switch (m[1]) {
        case 'min-width': return w >= v;
        case 'max-width': return w <= v;
        case 'min-height': return h >= v;
        case 'max-height': return h <= v;
        case 'orientation': return m[2] === (w > h ? 'landscape' : 'portrait');
        default: return false;
      }
    }));
  }
  // The last rule (in source order) among single-class selectors of equal specificity.
  function winning(rules, selectors, prop, w, h) {
    let val = null;
    for (const r of rules) {
      if (!(prop in r.decl)) continue;
      if (!r.selectors.some((s) => selectors.includes(s))) continue;
      if (!r.media.every((q) => mediaMatches(q, w, h))) continue;
      val = r.decl[prop];
    }
    return val;
  }
  function rootVar(rules, name) {
    const r = rules.filter((x) => !x.media.length && x.selectors.includes(':root') && name in x.decl).pop();
    return r ? r.decl[name] : null;
  }
  function px(rules, v) {
    if (v == null) return null;
    const m = v.match(/^var\((--[a-z0-9-]+)\)$/);
    if (m) return px(rules, rootVar(rules, m[1]));
    return /^-?\d+(\.\d+)?px$/.test(v) ? parseFloat(v) : (v === 'none' ? Infinity : null);
  }

  // #974: on a desktop screen the menu kept the 560px page, so the game grid stopped at four
  // columns with empty space either side. A wide, tall window gives the menu a wide page.
  function testMenuWideOnDesktop() {
    head('Menu: a desktop window gives the menu the wide page (#974)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const rules = parseCss(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8'));
    const home = html.match(/function viewHome\(\) \{\s*\n\s*var page = el\('div', \{ class: '([^']*)' \}\);/);
    ok(!!home, 'viewHome creates its page element');
    ok(!!home && home[1].split(' ').includes('ch-page--home'), 'the home page carries ch-page--home');
    const at1280 = px(rules, winning(rules, ['.ch-page', '.ch-page--home'], 'max-width', 1280, 800));
    ok(at1280 >= 7 * 112 + 6 * 14 + 32, 'a 1280x800 window gives the home page room for seven 112px tiles (' + at1280 + 'px)');
  }

  // #1597: a 10.5-inch Android tablet (about 1500x900 CSS px) showed the menu as a 900px
  // column between two black bands, and an 800px portrait tablet kept the 560px phone page.
  // From tablet widths on, the home page takes the window's width; only a huge monitor caps it.
  function testMenuFillsTablet() {
    head('Menu: a tablet or wide window fills its width with the menu (#1597)');
    const rules = parseCss(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8'));
    ok(rules.length > 100, 'chogan.css was read into rules (' + rules.length + ')');
    const homeW = (w, h) => px(rules, winning(rules, ['.ch-page', '.ch-page--home'], 'max-width', w, h));
    const otherW = (w, h) => px(rules, winning(rules, ['.ch-page'], 'max-width', w, h));
    for (const [w, h, what] of [[390, 844, 'phone'], [800, 1280, 'tablet, upright'], [1280, 800, 'tablet, sideways'],
      [1500, 900, 'the reporter\'s 10.5-inch tablet'], [1366, 1024, 'large tablet'], [844, 390, 'turned phone']]) {
      const got = homeW(w, h);
      ok(got >= w, w + 'x' + h + ' (' + what + '): the home page may be as wide as the window (max-width ' + got + ')');
    }
    const big = homeW(1920, 1080);
    ok(big >= 1500 && big < 1920, '1920x1080: the home page uses most of the width but is capped (' + big + 'px)');
    ok(otherW(1280, 800) === 560, 'other pages keep their 560px reading width (' + otherW(1280, 800) + ')');

    // The list view: two cards a row were each half a tablet wide; a wide menu fits more.
    const gap = px(rules, rootVar(rules, '--s-3'));
    ok(gap > 0, 'the list gap --s-3 resolves (' + gap + 'px)');
    function listCols(w, h) {
      const v = winning(rules, ['.ch-games'], 'grid-template-columns', w, h);
      if (!v) return 1;
      if (v === '1fr 1fr') return 2;
      const m = v.match(/^repeat\(auto-fill,\s*minmax\((\d+)px,\s*1fr\)\)$/);
      if (!m) return 0;
      const content = Math.min(homeW(w, h), w) - 32;
      return Math.floor((content + gap) / (+m[1] + gap));
    }
    ok(listCols(390, 844) === 1, 'a phone keeps one list card a row (' + listCols(390, 844) + ')');
    ok(listCols(800, 1280) === 2, 'an upright tablet shows two list cards a row (' + listCols(800, 1280) + ')');
    ok(listCols(1280, 800) >= 3, 'a sideways tablet shows at least three list cards a row (' + listCols(1280, 800) + ')');
    ok(listCols(1500, 900) >= 3, 'the reporter\'s tablet shows at least three list cards a row (' + listCols(1500, 900) + ')');
    // the tile view's own rule must still win over the list's for tiles
    const tiles = winning(rules, ['.ch-games', '.ch-games--grid'], 'grid-template-columns', 1500, 900);
    ok(/minmax\(112px/.test(tiles || ''), 'the tile view keeps its 112px tiles on a wide menu (' + tiles + ')');
  }
  return { testMenuWideOnDesktop, testMenuFillsTablet };
};
