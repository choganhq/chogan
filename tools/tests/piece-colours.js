'use strict';
// #2144: a Janggi set is green and red, not blue and red, and so is a Sittuyin set, not black
// and red. The colour, every name shown for it and the Sittuyin board's diagonals are checked.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

  const lin = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  const lum = (h) => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  // Machado et al. 2009, severity 1
  const CVD = {
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]]
  };
  const lab = (rgb) => {
    const [r, g, b] = rgb.map((v) => Math.min(1, Math.max(0, v)));
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const seen = (hex, m) => lab(m.map((row) => row.reduce((t, v, i) => t + v * lin(hex)[i], 0)));
  const apart = (a, b, m) => Math.hypot(...seen(a, m).map((v, i) => v - seen(b, m)[i]));

  const vars = (html, name) => [...html.matchAll(new RegExp('^\\s*' + name + ': (#[0-9A-Fa-f]{6});', 'gm'))].map((m) => m[1]);
  const strings = (html, key) => [...html.matchAll(new RegExp('^\\s+' + key + ": '((?:[^'\\\\]|\\\\.)*)',?$", 'gm'))].map((m) => m[1]);

  // in LOCALES order; lower case, matched as a part of the sentence
  const GREEN = { fa: 'سبز', en: 'green', zh: '绿', de: 'grün', es: 'verde', pl: 'zielon', fr: 'vert', ar: 'أخضر', hi: 'हर', ru: 'зел', pt: 'verde', it: 'verd', el: 'πράσιν', ca: 'verd' };

  function checkColour(game, html, side) {
    const green = vars(html, side), red = vars(html, side.replace(/-[a-z]+$/, game === 'janggi' ? '-han' : '-red'));
    ok(green.length === 3 && red.length === 3, game + ': light, system dark and dark each name both sides (' + green.length + ', ' + red.length + ')');
    green.forEach((g, i) => {
      const [r, gg, b] = [1, 3, 5].map((k) => parseInt(g.slice(k, k + 2), 16));
      ok(gg > r && gg > b, game + ': the second side is green, not ' + g);
      ok(contrast(g, '#FFFFFF') >= 4.5, game + ': white on ' + g + ' reaches 4.5:1');
      ok(contrast(g, red[i] || g) >= 1.4, game + ': ' + g + ' and ' + red[i] + ' differ in lightness for a colour-blind player');
      Object.keys(CVD).forEach((k) => ok(apart(g, red[i] || g, CVD[k]) >= 20, game + ': ' + g + ' and ' + red[i] + ' stay apart under ' + k));
    });
    // captured pieces sit on the app's own background, which is near black in the dark theme
    const text = vars(html, side + '-text');
    ok(text.length === 3 && text.slice(1).every((t) => contrast(t, '#1E1E1E') >= 4.5), game + ': captured green pieces are readable on a dark background (' + text.join(' ') + ')');
  }

  function checkWords(game, html, keys) {
    keys.forEach((key) => {
      const list = strings(html, key);
      ok(list.length === LOCALE_CODES.length, game + ': ' + key + ' is in every language (' + list.length + ')');
      list.forEach((s, i) => ok(s.toLowerCase().indexOf(GREEN[LOCALE_CODES[i]]) >= 0, game + ' ' + LOCALE_CODES[i] + ': ' + key + ' says green: ' + s.slice(0, 60)));
    });
  }

  function testPieceColours() {
    head('Traditional piece colours (#2144)');
    const janggi = read('www/games/janggi/index.html');
    checkColour('janggi', janggi, '--jn-cho');
    checkWords('janggi', janggi, ['jnChoTurn', 'jnChoWins', 'jnWhyCount', 'jnRules', 'jnSetupNote', 'jnTutText0']);

    const st = read('www/games/sittuyin/index.html');
    checkColour('sittuyin', st, '--st-green');
    checkWords('sittuyin', st, ['stGreenTurn', 'stGreenWins', 'stPlaceGreen']);
    ok(!/stBlackTurn|stBlackWins|stPlaceBlack|--st-black/.test(st), 'sittuyin: no black side is left');
    ok(!/st-promo-|st-tint/.test(st), 'sittuyin: the board has no coloured squares');
    ok((st.match(/class="st-diag"/g) || []).length === 2, 'sittuyin: both diagonals are still drawn');

    const promo = strings(st, 'stTutText3');
    ok(promo.length === LOCALE_CODES.length && !promo.some((s) => /سایه|shaded|阴影|schattier|sombread|zacieni|grisée|مظلل|छायांकित|затен|ombreggi|σκιασ|ombrejad/.test(s)),
      'sittuyin: the tutorial does not speak of shaded squares (' + promo.length + ' languages)');

    ['janggi', 'sittuyin'].forEach((g) => {
      const icon = read('www/games/' + g + '/icon.svg');
      ok(/#06463A/.test(icon) && !/#1B5A9B|#2A2A2E/i.test(icon), g + ': the icon shows the green side');
    });
  }

  return { testPieceColours };
};
