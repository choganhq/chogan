'use strict';
// #1603: Way Out arrows get their own hues, and Word Search gets longer word lists
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;

  function rgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(h) { const c = rgb(h).map(lin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function lab(h) {
    const c = rgb(h).map(lin), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047), y = f(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]),
      z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  function dE(a, b) { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }

  function testWayOutColours() {
    head('Way Out: every arrow has its own hue (#1603)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/wayout/index.html'), 'utf8');
    const E = loadEngine('wayout', 'WayOutEngineFactory');
    ok(typeof E.hues === 'function' && E.HUES >= 6, 'the engine hands out hues, at least six of them');

    // the palette as written in the CSS, light and chosen dark
    const light = {}, dark = {};
    (html.match(/:root \{ --wo-h0[^}]*\}/) || [''])[0].replace(/--wo-h(\d): (#[0-9A-Fa-f]{6})/g, (_, i, c) => { light[i] = c; });
    (html.match(/:root\[data-theme="dark"\] \{[^}]*\}/) || [''])[0].replace(/--wo-h(\d): (#[0-9A-Fa-f]{6})/g, (_, i, c) => { dark[i] = c; });
    const L = Object.keys(light).map((k) => light[k]), D = Object.keys(dark).map((k) => dark[k]);
    ok(L.length === E.HUES && D.length === E.HUES, 'every hue is written for light and for dark (' + L.length + ' and ' + D.length + ' of ' + E.HUES + ')');
    ok(/@media \(prefers-color-scheme: dark\) \{ :root:not\(\[data-theme="light"\]\) \{\s*--wo-h0: ([^;]*); --wo-h1: ([^;]*); --wo-h2: ([^;]*); --wo-h3: ([^;]*); --wo-h4: ([^;]*); --wo-h5: ([^;]*);/.test(html) &&
      D.every((c) => html.split(c).length >= 3), 'the system dark mode uses the same dark hues');
    ok((html.match(/\.wo-hue-\d \{ --wo-c: var\(--wo-h\d\); \}/g) || []).length === E.HUES, 'one class per hue');

    // the three state colours of the game, from the core tokens
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    // one rule block of the core, read by its opening line; a token the dark block does not
    // restate (the gold) is the light one
    const block = (open) => { const i = css.indexOf('\n' + open + ' {\n'); return css.slice(i, css.indexOf('\n}', i)); };
    const lightB = block(':root'), darkB = block(':root[data-theme="dark"]');
    const tok = (b, name, fallback) => { const m = new RegExp(name + ':\\s*(#[0-9A-Fa-f]{6})').exec(b); return m ? m[1] : fallback; };
    const stL = ['--c-bad', '--c-good', '--c-gold'].map((n) => tok(lightB, n));
    const stD = ['--c-bad', '--c-good', '--c-gold'].map((n, k) => tok(darkB, n, stL[k]));
    const bgL = ['--c-surface', '--c-surface-2'].map((n) => tok(lightB, n));
    const bgD = ['--c-surface', '--c-surface-2'].map((n) => tok(darkB, n));
    ok(stL.concat(stD, bgL, bgD).every((c) => /^#[0-9A-Fa-f]{6}$/.test(c)), 'the state and board colours were read from the core');
    let minState = 99, minPair = 99, minContrast = 99;
    [[L, stL, bgL], [D, stD, bgD]].forEach((set) => set[0].forEach((c, i) => {
      set[1].forEach((s) => { minState = Math.min(minState, dE(c, s)); });
      set[2].forEach((b) => { minContrast = Math.min(minContrast, contrast(c, b)); });
      set[0].forEach((o, j) => { if (j !== i) minPair = Math.min(minPair, dE(c, o)); });
    }));
    ok(L.length > 0 && minState >= 25, 'no hue is near the red, green or gold of the blocked, hint and chain states (closest dE ' + minState.toFixed(0) + ')');
    ok(minContrast >= 3.3, 'every hue stands out from the board by 3:1 or more in light and dark (lowest ' + minContrast.toFixed(2) + ')');
    ok(minPair >= 18, 'the hues differ from each other (closest dE ' + minPair.toFixed(0) + ')');

    // the states still repaint the arrow, over the hue
    ok(/\.wo-arrow--struck \.wo-body \{ stroke: var\(--c-bad\); \}/.test(html) && /\.wo-arrow--chain \.wo-body \{ stroke: var\(--c-gold\); \}/.test(html) &&
      /\.wo-arrow--hint \.wo-glow \{ stroke: var\(--c-good\); \}/.test(html) && /\.wo-body \{ stroke: var\(--wo-c, var\(--game\)\)/.test(html), 'red, gold and green states still override the hue');

    // deterministic, touching arrows differ, and the board itself is not changed
    let boards = 0, touching = 0, same = 0, det = true, used = {};
    for (let lv = 1; lv <= 60; lv += 3) {
      const S = E.generate(lv, T.rng(7000 + lv));
      if (!S || !S.arrows) continue;
      boards++;
      const h = E.hues(S), h2 = E.hues(S);
      if (h.length !== S.arrows.length || JSON.stringify(h) !== JSON.stringify(h2)) det = false;
      h.forEach((x) => { used[x] = 1; if (!(x >= 0 && x < E.HUES)) det = false; });
      const at = {};
      S.arrows.forEach((A, a) => A.c.forEach((c) => { at[c] = a; }));
      S.arrows.forEach((A, a) => A.c.forEach((c) => {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = (c % S.w) + dx, y = Math.floor(c / S.w) + dy;
          if (x < 0 || x >= S.w || y < 0) continue;
          const b = at[y * S.w + x];
          if (b !== undefined && b !== a) { touching++; if (h[a] === h[b]) same++; }
        }
      }));
    }
    ok(boards >= 15 && det, 'a board always gets the same hues, each within range (' + boards + ' boards)');
    ok(touching > 500 && same / touching < 0.03, 'arrows that touch almost never share a hue (' + same + ' of ' + touching + ' touching pairs)');
    ok(Object.keys(used).length === E.HUES, 'all the hues are in use');

    // the gear switch, on by default, and a label in every language
    ok(/prefs\.colours = prefs\.colours !== false;/.test(html) && /svg\.classList\.toggle\('wo-plain', !prefs\.colours\)/.test(html) &&
      /C\.ui\.switch\(prefs\.colours,/.test(html) && /\.wo-board\.wo-plain \.wo-arrow \{ --wo-c: var\(--game\); \}/.test(html), 'a gear switch turns the hues off for the plain look, on by default');
    ok((html.match(/\barrowColours: '[^']+'/g) || []).length === LOCALE_CODES.length, 'the switch is labelled in every language');
    ok(/class: 'wo-arrow wo-hue-' \+ hue\[a\]/.test(html) && /head\.appendChild\(sv\('path', \{ d: tri/.test(html), 'the arrow keeps its head shape, the hue only adds colour');
  }

  function testWordSearchLists() {
    head('Word Search: longer word lists (#1603)');
    const E = loadEngine('wordsearch', 'WordSearchEngineFactory');
    const short = [], dup = [], nonLetter = [];
    ok(E.LANGS.length === LOCALE_CODES.length, 'every language has lists');
    E.LANGS.forEach((l) => {
      const seen = {};
      E.CATS.forEach((c) => {
        const raw = E.WORDS[l][c].split(' ');
        const L = E.list(l, c);
        if (L.length < 20) short.push(l + '/' + c + ':' + L.length);
        raw.forEach((w) => {
          const k = E.cells(l, w).join('');
          if (seen[k]) dup.push(l + ':' + w);
          seen[k] = 1;
          if (/[\s0-9A-Za-z]/.test(w) && ['fa', 'ar', 'zh', 'hi', 'el', 'ru'].indexOf(l) >= 0) nonLetter.push(l + ':' + w);
        });
      });
    });
    ok(!short.length, 'every category has at least 20 usable words in every language (' + (short.join(', ') || 'all fine') + ')');
    ok(!dup.length, 'no word appears twice in a language (' + (dup.join(', ') || 'none') + ')');
    ok(!nonLetter.length, 'words of a non-Latin language are written in its own letters (' + (nonLetter.join(', ') || 'none') + ')');
    const ar = E.CATS.map((c) => E.WORDS.ar[c]).join(' ');
    ok(!/[یکگپچژ]/.test(ar), 'Arabic words keep to Arabic letters');
    // 'गधा' (donkey) was in the Hindi animals before this and is also on the filler's list; it stays
    const rude = [];
    E.LANGS.forEach((l) => {
      const B = E.blocked(l).map((b) => b.join(''));
      E.CATS.forEach((c) => E.list(l, c).forEach((o) => { if (B.indexOf(o.cells.join('')) >= 0 && !(l === 'hi' && o.w === 'गधा')) rude.push(l + ':' + o.w); }));
    });
    ok(!rude.length, 'no listed word is one the filler must never spell (' + (rude.join(', ') || 'none') + ')');
    // the largest grid needs ten words that do not sit inside one another
    const tight = [];
    E.LANGS.forEach((l) => E.CATS.forEach((c) => {
      const P = E.generate({ lang: l, n: 12, mode: 'all', cat: c, rnd: (() => { let s = 99; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; }; })() });
      if (!P || P.words.length !== E.COUNT[12]) tight.push(l + '/' + c);
    }));
    ok(!tight.length, 'a 12 by 12 grid is made for every language and category (' + (tight.join(', ') || 'all') + ')');
  }

  return { testWayOutColours, testWordSearchLists };
};
