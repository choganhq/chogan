'use strict';
// #1902: an expert player found the Sudoku shadings too close (the peer shading of the
// default light theme was ΔE 10 from a plain cell, the given tiles ΔE 4 to 7, the frame
// lines 1.3:1) and asked for a bigger board. Every theme except the high-contrast one now
// separates peer, same-digit, selected and given tiles from a plain cell by more than
// tools/tests/sudoku-themes.js demands (ΔE 6 there); the contrast theme is left alone.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lum = (h) => { const c = rgb(h).map(lin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const lab = (h) => {
    const [r, g, b] = rgb(h).map(lin);
    const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  };
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const decls = (body) => { const o = {}; for (const m of body.matchAll(/--sd-([a-z-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) o[m[1]] = m[2].toUpperCase(); return o; };

  function testSudokuContrast1902() {
    head('Sudoku: clearer shadings and a bigger board (#1902)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/sudoku/index.html'), 'utf8');
    const style = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
    const sets = [];
    for (const m of style.matchAll(/^  \[data-sd-theme="([a-z]+)"\] \{([^}]*)\}/gm)) sets.push([m[1] + ' light', m[1], decls(m[2])]);
    for (const m of style.matchAll(/^  :root\[data-theme="dark"\] \[data-sd-theme="([a-z]+)"\] \{([^}]*)\}/gm)) sets.push([m[1] + ' dark', m[1], decls(m[2])]);
    ok(sets.length === 12, 'twelve colour sets read (' + sets.length + ')');
    let n = 0;
    for (const [name, id, v] of sets) {
      if (id === 'contrast') continue;
      n++;
      const low = [];
      // Ocean is pinned by tools/tests/sudoku-themes.js (#851, owner 2026-11-20): light Ocean
      // keeps its pale frame (its shadings gain by saturation, not darkness), dark Ocean its
      // frame and selection
      const keep = name === 'ocean light' ? ['frame/cell contrast'] : name === 'ocean dark' ? ['same/sel', 'frame/cell contrast'] : [];
      const min = (what, val, lim) => { if (!(val >= lim) && !keep.includes(what)) low.push(what + ' ' + val.toFixed(1) + ' < ' + lim); };
      min('cell/peer', dE(v.cell, v.peer), 12);
      min('cell/same', dE(v.cell, v.same), 12);
      min('cell/sel', dE(v.cell, v.sel), 12);
      min('cell/given-bg', dE(v.cell, v['given-bg']), 8);
      min('peer/same', dE(v.peer, v.same), 8);
      min('same/sel', dE(v.same, v.sel), 9);
      min('ring/sel contrast', cr(v.ring, v.sel), 3.5);
      min('frame/cell contrast', cr(v.frame, v.cell), 1.5);
      min('given ink on given-bg', cr(v.given, v['given-bg']), 4.5);
      min('yours on peer', cr(v.user, v.peer), 4.5);
      ok(!low.length, name + ': shadings are told apart at a glance' + (low.length ? ': ' + low.join('; ') : ''));
    }
    ok(n === 10, 'ten non-contrast sets were checked (' + n + ')');
    // the harsh yellow theme the player disliked is a separate choice and stays as it was
    const c = sets.find((s) => s[0] === 'contrast light');
    ok(!!c && c[2].sel === '#FFD000' && c[2].peer === '#FFF6CC', 'the high-contrast theme is unchanged');

    // a bigger board: 2px from the screen's edges, and in a wide window the game bar stands
    // at the side so the board has the whole height
    ok(/\.ch-gamemain \{ padding: var\(--s-1\) calc\(2px \+ var\(--safe-r\)\) var\(--s-1\) calc\(2px \+ var\(--safe-l\)\); \}/.test(style),
      'the board keeps only 2px from the sides of a phone');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    ok(/@media \(min-aspect-ratio: 3\/2\) \{\s*\.ch-gameroot\.ch-gameroot--rail \{ flex-direction: row;/.test(core) && /\.ch-gameroot--rail \.ch-gamebar \{\s*flex-direction: column;/.test(core)
      && /\n    rail: true,/.test(html) && /cfg\.rail \? ' ch-gameroot--rail'/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')),
      'in a wide window the game bar stands beside the board');
    ok(/@media \(max-width: 420px\) and \(max-height: 700px\) \{\s*\.sd-top \{[^}]*flex-wrap: nowrap;/.test(style) && /class: 'ch-badge sd-count'/.test(html),
      'on a short phone the level row stays on one line');
    const fs1 = (style.match(/\.sd-cell \{[^}]*?font-size: max\(15px, ([0-9.]+)cqi\)/) || [])[1];
    ok(parseFloat(fs1) >= 6, 'digits fill at least 6% of the board width (' + fs1 + 'cqi)');
  }
  return { testSudokuContrast1902 };
};
