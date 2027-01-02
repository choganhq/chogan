'use strict';
// #2130: in the dark theme these games still drew a daytime scene (or white tiles).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const lum = (h) => {
    const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  function testDarkScenes() {
    head('Dark theme scenes (#2130)');
    const core = read('www/lib/chogan.js');
    const src = ['isDark', 'night', 'nightSky'].map((n) => (core.match(new RegExp('Chogan\\.' + n + ' = function \\([\\s\\S]*?(?:\\};\\n|\\n  \\};)')) || [''])[0]);
    ok(src.every((s) => s), 'the core answers whether the theme is dark and draws the night sky');
    const at = (attr, system, eink) => {
      const sb = { Chogan: { eink: () => eink }, global: { matchMedia: () => ({ matches: system }) }, document: { documentElement: { getAttribute: () => attr } } };
      vm.runInNewContext(src.join('\n'), sb);
      return !!(sb.Chogan.night && sb.Chogan.night());
    };
    ok(src.every((s) => s) && at('dark', false, false) && at(null, true, false) && !at('light', true, false) && !at(null, false, false), 'night follows the chosen theme, and the system\'s on auto');
    ok(src.every((s) => s) && !at('dark', true, true), 'e-ink never gets the night scene');
    ok(/Chogan\.applyTheme = function[\s\S]{0,1500}?new global\.Event\('chogan:theme'\)/.test(core), 'a theme change is announced, so a still canvas is repainted');

    // the canvas games: ask for night, repaint on a theme change, keep their day sky
    const games = { rebound: '#9FD3F2', leap: '#BDE6F6', critterhop: '#BDE6F6', hoops: '#F4E4D0', ballpit: '#5FA8F2', snowrun: '#9FD6E8', acorn: '#BFE0F2' };
    Object.keys(games).forEach((id) => {
      const html = read('www/games/' + id + '/index.html');
      ok(/C\.night && C\.night\(\)/.test(html) && /addEventListener\('chogan:theme'/.test(html) && (id === 'hoops' || /C\.nightSky\(/.test(html)) && html.indexOf(games[id]) > 0,
        id + ' paints a night scene in the dark theme, repaints on a change and keeps its day colours');
    });

    // what the player has to see stands out from the lightest part of the night sky
    const SKY = '#28345E';
    const seen = { rebound: ['#9470C4', '#F0505A', '#FFE3CC', '#A9ACB8', '#C9CCD6'], leap: ['#D9C9A8'], critterhop: ['#9B7FF0', '#F2933F', '#3CC4A6', '#EC6C97', '#C4BEDD', '#F26A58', '#CFE0FF'], snowrun: ['#E3F1FF', '#C3D3E8', '#D9C9A8'], acorn: ['#FFE9B0', '#F0DCB4', '#E0B878'] };
    Object.keys(seen).forEach((id) => {
      const html = read('www/games/' + id + '/index.html');
      const bad = seen[id].filter((c) => html.indexOf(c) < 0 || cr(c, SKY) < 3);
      ok(seen[id].length && !bad.length, id + ': the night colours of things to see have 3:1 on the night sky' + (bad.length ? ' (not: ' + bad.join(', ') + ')' : ''));
    });

    // the two tile games are plain DOM, so their dark look is CSS, for both ways of being dark
    [['bendmatch', '{ --bm-face:'], ['lasttile', '.lt-tile']].forEach(([id, sel]) => {
      const html = read('www/games/' + id + '/index.html');
      const auto = '@media (prefers-color-scheme: dark) {\n    :root:not([data-theme="light"]):not([data-colors="eink"]) ' + sel;
      ok(html.indexOf(auto) > 0 && html.indexOf(':root[data-theme="dark"]:not([data-colors="eink"]) ' + sel) > 0, id + ' darkens its tiles for a dark system and a dark setting, not on e-ink');
    });
  }
  return { testDarkScenes };
};
