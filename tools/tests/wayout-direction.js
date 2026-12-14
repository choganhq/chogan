'use strict';
// #1621: Way Out can colour arrows by the way they point, for colour-blind and low-vision players
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;

  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const contrast = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // Machado, Oliveira and Fernandes (2009), severity 1.0, applied to linear RGB
  const SIGHT = {
    normal: null,
    protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
  };
  function lab(h, m) {
    let c = rgb(h);
    if (m) c = m.map((r) => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])));
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047), y = f(lum(c)),
      z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const dE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

  function testWayOutDirectionColours() {
    head('Way Out: colour by direction (#1621)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/wayout/index.html'), 'utf8');
    const read = (re) => { const out = []; ((re.exec(html) || [''])[0]).replace(/--wo-d(\d): (#[0-9A-Fa-f]{6})/g, (_, i, c) => { out[i] = c; }); return out; };
    const light = read(/:root \{ --wo-d0[^}]*\}/), dark = read(/:root\[data-theme="dark"\] \{ --wo-d0[^}]*\}/);
    const system = read(/:root:not\(\[data-theme="light"\]\) \{\s*--wo-d0[^}]*\}/);
    ok(light.length === 4 && dark.length === 4, 'four direction colours, light and dark (' + light.length + ' and ' + dark.length + ')');
    ok(dark.length === 4 && system.join() === dark.join(), 'the system dark mode uses the same dark colours');

    // every board surface of every theme the core has, sorted into light and dark by how bright it is
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const surfaces = [];
    css.replace(/--c-surface(?:-2)?:\s*(#[0-9A-Fa-f]{6})/g, (_, c) => { surfaces.push(c); });
    const bgs = [surfaces.filter((c) => lum(rgb(c)) > 0.5), surfaces.filter((c) => lum(rgb(c)) <= 0.5)];
    ok(bgs[0].length >= 6 && bgs[1].length >= 6, 'the board surfaces were read from the core (' + bgs[0].length + ' light, ' + bgs[1].length + ' dark)');
    let low = 99;
    const near = {};
    [light, dark].forEach((set, k) => set.forEach((c, i) => {
      bgs[k].forEach((b) => { low = Math.min(low, contrast(c, b)); });
      set.forEach((o, j) => {
        if (j <= i) return;
        Object.keys(SIGHT).forEach((s) => { const d = dE(lab(c, SIGHT[s]), lab(o, SIGHT[s])); near[s] = Math.min(near[s] === undefined ? 999 : near[s], d); });
      });
    }));
    ok(light.length === 4 && low >= 3, 'every direction colour is 3:1 or more against every board (lowest ' + low.toFixed(2) + ')');
    Object.keys(SIGHT).forEach((s) => {
      ok(near[s] >= 45, 'the four directions stay apart with ' + s + ' sight (closest dE ' + Math.round(near[s] || 0) + ')');
    });

    ok(/prefs\.byDir = prefs\.byDir === true;/.test(html), 'off unless the player turned it on');
    ok(/class: 'wo-arrow wo-hue-' \+ hue\[a\] \+ ' wo-dir-' \+ d \}/.test(html) && (html.match(/\.wo-dir-\d \{ --wo-d: var\(--wo-d\d\); \}/g) || []).length === 4,
      'each arrow carries the class of the way it points');
    const plain = html.indexOf('.wo-board.wo-plain .wo-arrow {'), byDir = html.indexOf('.wo-board.wo-bydir .wo-arrow { --wo-c: var(--wo-d); }');
    ok(plain > 0 && byDir > plain, 'direction colours win over both the hues and the one-colour look, only on a board that asks');
    ok(/svg\.classList\.toggle\('wo-bydir', prefs\.byDir\);/.test(html) && /prefs\.byDir = on; ctx\.store\.set\('prefs', prefs\);/.test(html),
      'the gear switch is applied to the board and kept');
    ok((html.match(/\bdirColours: '[^']+'/g) || []).length === LOCALE_CODES.length, 'the switch is labelled in every language');
  }

  return { testWayOutDirectionColours };
};
