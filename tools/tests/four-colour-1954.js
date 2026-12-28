'use strict';
// #1954: a low-vision player could not tell a spade from a club, both white in the dark
// theme. "Four-colour deck" in the gear of every suited card game paints clubs green and
// diamonds blue. It is one shared preference in the core, off by default.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const core = read('www/lib/chogan.js');
  const css = read('www/lib/chogan.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // every game that deals the core's cards or writes ♣ or ♠ itself; a new card game is
  // caught here without anyone remembering this file
  const page = (id) => read('www/games/' + id + '/index.html');
  const suited = JSON.parse(read('www/games.json')).games.map((g) => g.id)
    .filter((id) => { const h = page(id); return /C\.cards\.(?:el|GLYPH)\b/.test(h) || /[♣♠]/.test(h); });
  const KNOWN = ['freecell', 'pasur', 'hokm', 'blackjack', 'klondike', 'crazyeights', 'ginrummy', 'shelem', 'spider', 'nainjaune', 'speed', 'durak', 'pyramid', 'basra', 'doudizhu'];

  // the core's deck block on its own, with a fake page
  function deck(settings, vars) {
    const root = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
    const el = (tag, props, kids) => ({ tag, props: props || {}, kids: kids || [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this['on' + t] = fn; } });
    const box = { state: { settings }, saves: 0, modals: [], el, Math, encodeURIComponent,
      cssVar: (n, f) => (vars && vars[n]) || f,
      document: { head: { appendChild() {} }, documentElement: root, getElementById: () => ({}) } };
    box.Chogan = { t: (k) => k, feedback() {}, icon: () => el('svg'),
      ui: { segmented: () => el('seg'), switch: (on, fn) => { const n = el('switch'); n.on = on; n.flip = fn; return n; }, modal: (o) => { box.modals.push(o); } } };
    box.saveSettings = () => { box.saves++; };
    const m = core.match(/\n  Chogan\.cards = \(function \(\) \{[\s\S]*?\n  \}\)\(\);\n/);
    vm.createContext(box);
    vm.runInContext('var cards = (function () { ' + m[0].replace('Chogan.cards =', 'return') + ' })();', box);
    return { K: box.cards, box, root };
  }

  function testFourColourCore() {
    head('Four-colour deck: one shared setting in the core (#1954)');
    ok(/\n {4}fourColor: false,/.test((core.match(/var DEFAULT_SETTINGS = \{[\s\S]*?\n  \};/) || [''])[0]), 'it is a core setting and off by default');
    ok((core.match(/fourColor: '[^']+',/g) || []).length === LOCALE_CODES.length, 'its name is written in every language');
    ok(/Chogan\.cards\.applyBack\(\);\s*Chogan\.cards\.applyDeck\(\);/.test(core), 'the saved choice is applied when a page boots');
    const { K, box, root } = deck({});
    ok(typeof K.applyDeck === 'function' && typeof K.deckRow === 'function' && typeof K.deckGear === 'function', 'the core has the setting, its row and its gear');
    if (typeof K.deckRow === 'function') {
      K.applyDeck();
      ok(!('data-deck' in root.attrs), 'with nothing saved the root carries no mark, so cards look as before');
      let redraws = 0;
      const sw = K.deckRow(() => { redraws++; }).kids[1];
      ok(sw.on === false && sw.attrs['aria-label'] === 'fourColor', 'the switch starts off and is named for a screen reader');
      sw.flip(true);
      ok(box.state.settings.fourColor === true && box.saves === 1 && root.attrs['data-deck'] === 'four' && redraws === 1, 'on: saved, marked on the root, and the game is told to repaint');
      ok(K.deckRow().kids[1].on === true, 'the next gear shows it on');
      sw.flip(false);
      ok(box.state.settings.fourColor === false && box.saves === 2 && !('data-deck' in root.attrs) && redraws === 2, 'off again: saved and the mark is gone');
      box.state.settings.fourColor = 'yes'; K.applyDeck();
      ok(!('data-deck' in root.attrs), 'a corrupt saved value counts as off');
      // Dicelands and other games without suits share speedGear and must not offer a deck
      const rows = (g) => { g.onclick(); const b = box.modals.pop().body[0].kids; return b.map((r) => r.kids[0].props.text).join(); };
      ok(rows(K.speedGear()) === 'cardSpeed' && rows(K.deckGear()) === 'cardSpeed,fourColor', 'only the suited gear holds the row');
      const cls = [0, 1, 2, 3].map((s) => K.el(20 + s).props.class.split(' '));
      ok(cls.every((c, s) => c.indexOf('ch-suit--' + s) > 0 && (c.indexOf('ch-pcard--red') > 0) === (s === 1 || s === 2)), 'a card carries its suit, and red stays diamonds and hearts');
      ok([0, 1, 2, 3].map(K.isRed).join() === 'false,true,true,false', 'the rule of red and black suits is untouched');
      ok(['7♣︎', '7♦︎', '7♥︎', '7♠'].every((l, s) => K.ink(l) === K.ink(s)) && new Set([0, 1, 2, 3].map(K.ink)).size === 4, 'a picture takes its ink from the suit in its label');
      ok(K.inks('#111111', '#222222').join() === '#111111,#222222,#222222,#111111', 'a canvas with the option off gets the two usual colours');
      ok(deck({}, { '--ch-club': '#0A0A0A', '--ch-diamond': '#0B0B0B' }).K.inks('#111111', '#222222').join() === '#0A0A0A,#0B0B0B,#222222,#111111', 'and with it on, four');
    }
  }

  /* ---- colours: read from the stylesheet, on every palette ---- */
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  const lum = (h) => { const c = rgb(h); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const lab = (h) => {
    const [r, g, b] = rgb(h), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  function vars(sel) {
    const o = {};
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (m[1].split(',').map((s) => s.trim()).indexOf(sel) < 0) continue;
      for (const d of m[2].matchAll(/--((?:c|ch)-[a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*[;}]/g)) o[d[1]] = d[2];
    }
    return o;
  }

  function testFourColourInks() {
    head('Four-colour deck: the colours read and differ in every theme (#1954)');
    const on = vars(':root[data-deck="four"]');
    const dark = vars(':root[data-deck="four"][data-theme="dark"]'), auto = vars(':root[data-deck="four"]:not([data-theme="light"])');
    ok(!!on['ch-club'] && !!on['ch-diamond'] && !!dark['ch-club'] && !!dark['ch-diamond'], 'clubs and diamonds have a light and a dark colour');
    ok(!!dark['ch-club'] && JSON.stringify(dark) === JSON.stringify(auto), 'the dark colours are the same for the system and the chosen dark theme');
    ok(on['ch-club-paper'] === on['ch-club'] && on['ch-diamond-paper'] === on['ch-diamond'] && !dark['ch-club-paper'], 'a card that stays white keeps the light colours in the dark theme');
    if (on['ch-club'] && dark['ch-club']) {
      const ids = ['default'].concat([...new Set([...css.matchAll(/:root\[data-colors="([a-z]+)"\]/g)].map((m) => m[1]))]);
      ok(ids.length >= 6, 'every palette is checked (' + ids.join(', ') + ')');
      // the faces measured below are the palette's surfaces; a game with a face of its own
      // colour would escape the check, so there must be none
      const faceVars = suited.flatMap((id) => [...page(id).matchAll(/--(?:ch-pface|fc-face|ps-face|bs-face):\s*([^;}]+)/g)].map((m) => id + ' ' + m[1].trim()));
      const odd = faceVars.filter((f) => !/ var\(--(?:c-surface(?:-3)?|ps-face|bs-face)\)$/.test(f));
      ok(faceVars.length >= suited.length - 1 && !odd.length, 'every card face is a surface of the palette (' + faceVars.length + ' found' + (odd.length ? ', not: ' + odd.join(', ') : '') + ')');
      for (const id of ids) {
        for (const mode of ['light', 'dark']) {
          const pal = '[data-colors="' + id + '"]', d = mode === 'dark';
          const v = Object.assign({}, vars(':root'), d ? vars(':root[data-theme="dark"]') : {},
            id === 'default' ? {} : vars(':root' + pal), id !== 'default' && d ? vars(':root' + pal + '[data-theme="dark"]') : {});
          const c = d ? dark : on;
          const inks = { club: c['ch-club'], diamond: c['ch-diamond'], heart: v['c-bad'], spade: v['c-text'] };
          const faces = [v['c-surface'], v['c-surface-2']].concat(d ? [v['c-surface-3']] : []);
          const low = [];
          faces.forEach((f) => ['club', 'diamond'].forEach((k) => { const r = cr(inks[k], f); if (!(r >= 4.5)) low.push(k + ' on ' + f + ' ' + r.toFixed(2)); }));
          ok(!low.length, id + ' ' + mode + ': green and blue read at 4.5:1 on ' + faces.length + ' card faces' + (low.length ? ' (' + low.join('; ') + ')' : ''));
          const names = Object.keys(inks), near = [];
          names.forEach((a, i) => names.slice(i + 1).forEach((b) => { const e = dE(inks[a], inks[b]); if (!(e >= 40)) near.push(a + '/' + b + ' ' + e.toFixed(0)); }));
          ok(!near.length, id + ' ' + mode + ': all four suits are at least ΔE 40 apart' + (near.length ? ' (' + near.join('; ') + ')' : ''));
        }
      }
      // (0,3,0): it must beat a game's own ".xx-suits button.xx-red", so the root attribute stays in the selector
      ok(/:root\[data-deck="four"\] \.ch-suit--0 \{ color: var\(--ch-club\); \}/.test(css) && /:root\[data-deck="four"\] \.ch-suit--1 \{ color: var\(--ch-diamond\); \}/.test(css), 'the classes colour only under the root mark');
      ok(/:root\[data-deck="four"\] \.ch-suit--2 \{ color: var\(--c-bad\); \}/.test(css) && /:root\[data-deck="four"\] \.ch-suit--3 \{ color: var\(--c-text\); \}/.test(css) && (css.match(/\.ch-suit--/g) || []).length === 4, 'hearts and spades keep the usual red and text colours');
    }
  }

  function testFourColourGames() {
    head('Four-colour deck: every suited card game has it (#1954)');
    ok(KNOWN.every((id) => suited.indexOf(id) >= 0), 'the search finds all ' + KNOWN.length + ' known games (' + suited.join(', ') + ')');
    for (const id of suited) {
      const h = page(id);
      ok(/C\.cards\.deckRow\(/.test(h) || /C\.cards\.deckGear\(/.test(h), id + ': the switch is in the gear');
      // a suit painted by hand in the two old colours would stay black and red with the option on
      const old = h.match(/(?:red|isRed\([^)]*\)|\/\[[♥♦]{2}\]\/\.test\([^)]*\)) \? (?:T\.red|red|'var\(--c-bad\)'|'#[0-9A-F]{6}') :[^;+]*/g) || [];
      ok(!old.length, id + ': no suit is painted from red and black alone' + (old.length ? ' (' + old.join(' | ') + ')' : ''));
      // any element marked red by its suit must also carry the suit
      const marks = h.split('\n').filter((l) => /=== 1 \|\| [^?]*=== 2 \? '[^']*red ?'/.test(l) && !/classList|suitBox\.className|hk-trumpbox'|sh-deal'/.test(l));
      const bare = marks.filter((l) => !/C\.cards\.suitClass\(/.test(l));
      ok(!bare.length, id + ': suits outside the cards follow too (' + marks.length + ')' + (bare.length ? ' ' + bare[0].trim().slice(0, 90) : ''));
    }
    const tag = { hokm: /class: 'hk-trumpbox__s' \+ [^\n]*suitClass\(S\.trump\)/, shelem: /class: 'sh-deal__s ' \+ C\.cards\.suitClass\(S\.trump\)/, crazyeights: /el\('b', \{ class: C\.cards\.suitClass\(R\.suit\)/, nainjaune: /el\('b', \{ class: C\.cards\.suitClass\(/, pasur: /class: C\.cards\.suitClass\(0\)/ };
    for (const id of Object.keys(tag)) ok(tag[id].test(page(id)), id + ': the trump, suit or clubs mark on the table takes its suit colour');
    ok(/C\.cards\.deckGear\(draw\)/.test(page('freecell')), 'freecell: the canvas table repaints on the switch');
    for (const id of ['freecell', 'klondike', 'spider']) ok((page(id).match(/C\.cards\.inks\(/g) || []).length === 2, id + ': the canvas and the share picture take the four inks');
  }

  return { testFourColourCore, testFourColourInks, testFourColourGames };
};
