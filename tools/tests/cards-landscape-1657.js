'use strict';
// #1657: on a phone held sideways (640x360, 844x390) Shelem and Hokm stacked the table
// above the hand, twice the height of the game area, and the hand sat below the fold.
// The geometry was measured in headless Chrome on the branch; these checks keep the
// side-by-side layout and its old-WebView twin from going away.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const src = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');

  function testCardsLandscape1657() {
    head('Shelem and Hokm: table beside the hand on a short wide screen (#1657)');
    for (const [id, p] of [['hokm', 'hk'], ['shelem', 'sh']]) {
      const h = src(id);
      // only a short wide area turns, so a laptop window keeps the stacked table
      const q = (h.match(/@container game \(min-aspect-ratio: 3 \/ 2\) and \(max-height: 520px\) \{[\s\S]*?\n {2}\}/) || [''])[0];
      ok(q.length > 0, id + ': a container query for a short wide game area exists');
      ok(new RegExp('\\.' + p + '-wrap \\{[^}]*display: grid;[^}]*grid-template-areas: "tcol top" "tcol ').test(q), id + ': there the table has a column of its own beside the hand');
      ok(new RegExp('\\.' + p + '-wrap \\{[^}]*--cw: clamp\\([^;]*100cqh').test(q), id + ': there the cards are sized by the height');
      // WebView 79-104 has no container queries: the core marks the area instead
      ok(new RegExp('\\.ch-nocq \\.ch-gamemain\\.ch-short\\.ch-wider \\.' + p + '-wrap \\{[^}]*display: grid;[^}]*grid-template-areas: "tcol top" "tcol ').test(h), id + ': the same layout without container queries');
      for (const a of ['top', 'hand', 'status']) ok(new RegExp('\\.' + p + '-' + a + ' \\{ grid-area: ' + a + '; \\}').test(h), id + ': .' + p + '-' + a + ' is placed in its area');
    }
    // every rule of the old-WebView twin is scoped to the short wide area, and the twin has
    // the query's rules one for one: a second rule on one line went out unprefixed and hid
    // the word under the trump and bid box on every screen, portrait and desktop too
    const PRE = '.ch-nocq .ch-gamemain.ch-short.ch-wider ';
    const rulesOf = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.split('{')).filter(r => r.length === 2)
      .map(r => [r[0].trim(), r[1].replace(/\s+/g, ' ').trim()]);
    for (const [id, p] of [['hokm', 'hk'], ['shelem', 'sh']]) {
      const h = src(id);
      const q = (h.match(/@container game \(min-aspect-ratio: 3 \/ 2\) and \(max-height: 520px\) \{([\s\S]*?)\n {2}\}/) || ['', ''])[1];
      const from = h.indexOf('\n  ' + PRE), to = h.indexOf('\n  .' + p + '-top { grid-area: top; }');
      ok(q && from > 0 && to > from, id + ': the query and its twin are found');
      if (!(q && from > 0 && to > from)) continue;
      const twin = rulesOf(h.slice(from, to)), inQ = rulesOf(q);
      ok(twin.length > 5 && inQ.length === twin.length, id + ': the twin has as many rules as the query (' + inQ.length + ' / ' + twin.length + ')');
      const loose = twin.filter(r => r[0].split(',').some(s => s.trim().indexOf(PRE) !== 0)).map(r => r[0]);
      ok(loose.length === 0, id + ': every twin rule is scoped to the short wide area' + (loose.length ? ' (unscoped: ' + loose.join(' | ') + ')' : ''));
      const same = inQ.every(([sel, body], i) => twin[i] && twin[i][0] === sel.split(',').map(x => PRE + x.trim()).join(', ') &&
        twin[i][1] === body);
      ok(same, id + ': each twin rule repeats the query\'s rule, same order and same values');
    }
    // the fallback writes the stacked --cw inline from its cq rule; a twin --cw in vh lost to
    // it, so an old WebView dealt 40px cards beside the table
    for (const [id, p] of [['hokm', 'hk'], ['shelem', 'sh']]) {
      ok(new RegExp('\\.ch-nocq \\.ch-gamemain\\.ch-short\\.ch-wider \\.' + p + '-wrap \\{ --cw: clamp\\([^;]*100cqh').test(src(id)), id + ': the twin writes --cw in cq units for the fallback to turn into px');
    }
    // "Points −540" beside the name wrapped to three lines and pushed Shelem's status and bid
    // button below a 640x360 fold: there the word goes and the number stays
    const sh = src('shelem');
    ok(/el\('span', \{ class: 'sh-team__p' \}, \[el\('span', \{ class: 'sh-team__l', text: C\.t\('points'\)/.test(sh), 'shelem: the points word has a span of its own');
    ok((sh.match(/\.sh-team__l \{ display: none; \}/g) || []).length === 2, 'shelem: the short wide area hides the points word, with and without container queries');
    // while a question is asked the status line moves under the cards: under the question it
    // left Hokm's English status 30px and Shelem's put-back button 50px below a 640x360 fold
    const areas = [['hokm', '.hk-wrap--ask', '"tcol top" "tcol hand" "pick hand" "pick status"'],
      ['shelem', '.sh-wrap--ask', '"top hand" "tcol hand" "tcol ask" "status ask"'],
      ['shelem', '.sh-wrap--bury', '"top hand" "tcol hand" "ask hand" "ask status"']];
    for (const [id, sel, a] of areas) {
      const h = src(id), esc = sel.replace(/[.-]/g, '\\$&');
      const n = (h.match(new RegExp(esc + ' \\{ grid-template-areas: ' + a.replace(/"/g, '"') + '; \\}', 'g')) || []).length;
      ok(n === 2, id + ': ' + sel + ' places its rows as ' + a + ', with and without container queries (' + n + ' rules)');
    }
    // the fallback, run for real on a fake game area: short is 520px or less
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  ui.hasContainerQueries = function');
    const end = core.indexOf('\n  // WebViews older than Chrome 88 drop aspect-ratio (#1303)', at);
    ok(at > 0 && end > at, 'chogan.js has ui.fitFallback to run');
    if (!(at > 0 && end > at)) return;
    function classes(W, H) {
      const on = {};
      const main = { isConnected: true, clientWidth: W, clientHeight: H, addEventListener() {},
        classList: { toggle(c, v) { on[c] = !!v; } }, querySelectorAll: () => [] };
      const CSS = { supports: (pr, v) => !/cq/.test(String(v)) };
      const sb = { ui: {}, CSS, window: { CSS, addEventListener() {} },
        document: { documentElement: { classList: { add() {} } } },
        getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0', getPropertyValue: () => '1' }) };
      vm.runInNewContext(core.slice(at, end), sb);
      sb.ui.fitFallback(main);
      return on;
    }
    const phone = classes(616, 299), laptop = classes(1280, 730);
    ok(phone['ch-short'] === true && phone['ch-wider'] === true, 'a 640x360 phone\'s game area is wider and short (' + JSON.stringify(phone) + ')');
    ok(laptop['ch-short'] === false, 'a laptop window is not short (' + JSON.stringify(laptop) + ')');
  }
  return { testCardsLandscape1657 };
};
