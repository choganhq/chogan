'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  // #1393: every game page parsed 320 KB of award titles in eleven languages at start,
  // about 50 ms of first paint at 6x CPU. The core now keeps each award's id and icon, the
  // texts live in lib/awards.js, and the core loads that file only when an award is won or
  // the Awards screen opens. These checks keep the two lists in step, and make sure no
  // notice is ever shown before its title exists.
  const CORE = path.join(ROOT, 'www/lib/chogan.js');
  const AWARDS = path.join(ROOT, 'www/lib/awards.js');

  // Awards from before Polish (#542) and French were added never got those two languages;
  // they fall back to English. This list may only shrink: a new award needs every language,
  // and an award translated later must leave the list (the check below says which).
  const NO_PL_FR = ('first-play play-10 play-50 play-200 sampler coins-100 coins-1000 daily-1 daily-25 streak-3 streak-7 ' +
    'streak-30 tier-silver tier-gold tier-diamond tier-legend night-owl td-win td-perfect td-stars td-endless sd-win ' +
    'sd-expert sd-clean sd-fast ms-win ms-large ms-fast dt-win dt-hard dt-chain dt-shutout ng-win ng-large ng-fast mc-win ' +
    'mc-hard mc-capture fc-win fc-clean fc-fast pg-win pg-centre pg-clean rv-win rv-hard rv-corners gk-win gk-hard cr-win ' +
    'cr-hard cr-chain lu-win lu-hard lu-hunter sl-win sl-ladder sl-snake dr-win dr-hard dt-180 bw-win bw-hard bw-turkey ' +
    'sp-win sp-five sp-tidy jg-win jg-48 jg-clean ck-win ck-hard ck-clean kl-win kl-three kl-fast ce-win ce-hard ce-eight ' +
    'gr-win gr-gin gr-under sh-win sh-hard sh-shelem spi-win spi-two spi-four pr-win pr-big pr-sharp gor-win gor-hard ' +
    'gor-sharp hop-500 hop-2k hop-summit tnk-win tnk-hard tnk-big pp-win pp-hard pp-rally air-win air-hard air-shut smn-10 ' +
    'smn-20 smn-daily lit-perfect lit-big lit-daily cor-win cor-hard cor-flag go-win go-hard bj-win bj-21 eb-win eb-hard ' +
    'eb-run sn-win sn-hard sn-break gl-win gl-deep gl-clean bg-win bg-hard bg-gammon mr-win mr-hard mr-clean bs-win bs-hard ' +
    'bs-intact br-win br-large br-clean cb-win cb-hard cb-quick bo-first bo-flawless bo-all ps-win ps-hard ps-surs hk-win ' +
    'hk-hard hk-kot bd-sprint bd-tetris bd-marathon mj-win mj-turtle mj-clean wo-win wo-deep wo-clean cs-mate cs-bot xq-win ' +
    'xq-fast xq-clean').split(' ');

  function coreAwards(core) {
    const a = core.indexOf('  var ACH = [\n'), b = core.indexOf('\n  ];\n', a);
    if (a < 0 || b < 0) return null;
    return core.slice(a + 14, b).split('\n');
  }

  // the rows lib/awards.js hands to the core, read by running it
  function textRows() {
    const got = [];
    const sb = { Chogan: { achievements: { addTexts: (rows) => got.push(rows) } } };
    vm.createContext(sb);
    vm.runInContext(fs.readFileSync(AWARDS, 'utf8'), sb, { filename: 'awards.js' });
    return got;
  }

  function testAwardTextsFile() {
    head('Award texts: one line in lib/awards.js for every award in the core (#1393)');
    const core = fs.readFileSync(CORE, 'utf8');
    const lines = coreAwards(core);
    ok(!!lines && lines.length > 300, 'the core lists its awards in ACH (' + (lines ? lines.length : 0) + ')');
    if (!lines) return;
    const rowRe = /^    \{ id: '([a-z0-9-]+)', icon: '([a-z0-9-]+)' \},?$/;
    const bad = lines.filter((l) => !rowRe.test(l));
    ok(!bad.length, 'each award in the core is only { id, icon } on its own line' + (bad.length ? ': ' + bad[0].slice(0, 100) : ''));
    const ids = lines.map((l) => (l.match(rowRe) || [])[1]).filter(Boolean);
    ok(new Set(ids).size === ids.length, 'award ids are unique in the core');

    ok(fs.existsSync(AWARDS), 'www/lib/awards.js exists');
    if (!fs.existsSync(AWARDS)) return;
    const calls = textRows();
    ok(calls.length === 1 && Array.isArray(calls[0]), 'lib/awards.js hands its rows to Chogan.achievements.addTexts once');
    const rows = calls[0] || [];
    ok(rows.length > 300, 'it has the award texts (' + rows.length + ' rows)');
    const src = fs.readFileSync(AWARDS, 'utf8');
    ok((src.match(/^  \{ id: '[a-z0-9-]+', /gm) || []).length === rows.length, 'one award per line, so the per-game tests can read a line');
    const rowIds = rows.map((r) => r.id);
    ok(new Set(rowIds).size === rowIds.length, 'no award has two text lines');
    const orphan = rowIds.filter((id) => ids.indexOf(id) < 0);
    const missing = ids.filter((id) => rowIds.indexOf(id) < 0);
    ok(!orphan.length, 'every text line belongs to an award in the core' + (orphan.length ? ' (no award: ' + orphan.join(', ') + ')' : ''));
    ok(!missing.length, 'every award in the core has its text line' + (missing.length ? ' (no texts: ' + missing.join(', ') + ')' : ''));
    ok(LOCALE_CODES.length >= 11, 'the languages come from LOCALES (' + LOCALE_CODES.join(' ') + ')');
    const gaps = [];
    for (const r of rows) {
      for (const l of LOCALE_CODES) {
        if (NO_PL_FR.indexOf(r.id) >= 0 && (l === 'pl' || l === 'fr')) continue;
        for (const k of [l, 'd' + l]) if (typeof r[k] !== 'string' || !r[k].trim()) gaps.push(r.id + '.' + k);
      }
      // a title is keyed by the language ('de'), its description by 'd' + language ('dde')
      const extra = Object.keys(r).filter((k) => k !== 'id' && LOCALE_CODES.indexOf(k) < 0 && !(k[0] === 'd' && LOCALE_CODES.indexOf(k.slice(1)) >= 0));
      if (extra.length) gaps.push(r.id + ' has ' + extra.join(','));
    }
    ok(!gaps.length, 'every award has a title and a description in every language' + (gaps.length ? ': ' + gaps.slice(0, 8).join(' ') + (gaps.length > 8 ? ' …' : '') : ''));
    const translated = NO_PL_FR.filter((id) => { const r = rows.find((x) => x.id === id); return !r || r.pl || r.fr; });
    ok(!translated.length, 'the list of awards without Polish and French only holds awards still without them' + (translated.length ? ' (remove: ' + translated.join(', ') + ')' : ''));
  }

  // The core in a context whose document records the script it adds
  function boot() {
    const ls = {};
    const store = {
      getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); },
      removeItem: (k) => { delete ls[k]; }, key: (i) => Object.keys(ls)[i] || null,
      get length() { return Object.keys(ls).length; }
    };
    const el = () => new Proxy(function () {}, {
      get: (t, p) => (p === 'length' ? 0 : el()), apply: () => el(), set: () => true
    });
    const added = [];
    const headEl = { appendChild: (n) => { added.push(n); n.parentNode = headEl; return n; }, removeChild: (n) => { n.parentNode = null; } };
    const doc = new Proxy({}, {
      get: (t, p) => {
        if (p === 'currentScript') return { src: 'http://x/lib/chogan.js?v=1' };
        if (p === 'head') return headEl;
        if (p === 'createElement') return (tag) => (tag === 'script' ? { tagName: 'SCRIPT' } : el());
        return el();
      }
    });
    const win = {
      localStorage: store, document: doc, navigator: { language: 'en', languages: ['en'] },
      location: { search: '', hash: '', href: 'http://x/games/sudoku/', pathname: '/games/sudoku/' },
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
      history: { replaceState() {}, pushState() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
      Date, Math, JSON
    };
    win.window = win; win.self = win; win.globalThis = win;
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(CORE, 'utf8'), win, { filename: 'chogan.js' });
    const toasts = [];
    if (win.Chogan && win.Chogan.ui) win.Chogan.ui.toast = (o) => { toasts.push(o); };
    return { win, C: win.Chogan, added, toasts, ls };
  }

  function testAwardTextsOnDemand() {
    head('Award texts load on first need, and no notice shows without them (#1393)');
    const { win, C, added, toasts } = boot();
    const A = C.achievements;
    ok(typeof A.ready === 'function' && typeof A.addTexts === 'function', 'the core has Chogan.achievements.ready and addTexts');
    if (typeof A.ready !== 'function' || typeof A.addTexts !== 'function') return;
    ok(added.length === 0, 'starting a page loads no award texts');
    ok(A.all.length > 300 && A.def('first-play') && A.def('first-play').icon === 'star', 'def() and all answer at once, before the texts');
    ok(A.def('nope') === null, 'an unknown id still has no award');

    const won = A.unlock('first-play');
    ok(won === true && A.has('first-play') && A.count() === 1, 'unlock() saves the award at once and returns true');
    ok(toasts.length === 0, 'no notice before the texts are in (it would have no title)');
    ok(added.length === 1 && added[0].src === 'http://x/lib/awards.js', 'the texts are fetched from lib/awards.js beside the core (' + (added[0] && added[0].src) + ')');
    ok(A.unlock('first-play') === false, 'winning it again returns false, as before');
    A.unlock('play-10');
    let early = 0;
    A.ready(() => { early++; });
    ok(added.length === 1 && early === 0, 'a second award and a waiting screen do not fetch the file again');

    // the fetch fails (offline, nothing cached): the next need tries again
    added[0].onerror();
    ok(toasts.length === 0 && early === 0, 'a failed fetch shows no notice without a title');
    A.ready();
    ok(added.length === 2 && added[1].src === 'http://x/lib/awards.js', 'after a failed fetch the next need fetches again');

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8'), win, { filename: 'awards.js' });
    ok(toasts.length === 2, 'both notices show once the texts arrive (' + toasts.length + ')');
    ok(toasts.every((t) => typeof t.title === 'string' && t.title.trim() && typeof t.sub === 'string' && t.sub.trim() && t.ms === 7000),
      'each notice has a title and a description, and stays 7 s');
    ok(toasts[0] && toasts[0].title === 'First step' && toasts[0].icon === 'star', 'the notice reads the award\'s English title and icon (' + (toasts[0] && toasts[0].title) + ')');
    ok(early === 1, 'a screen waiting for the texts is drawn once they arrive');
    ok(A.def('first-play').fa && A.def('first-play').den && A.all.indexOf(A.def('first-play')) >= 0, 'def() and all now carry the texts on the same objects');
    let now = 0;
    A.ready(() => { now++; });
    ok(now === 1, 'once loaded, ready() runs its callback at once');
    A.unlock('play-50');
    ok(toasts.length === 3 && added.length === 2, 'a later award shows its notice at once, with no new fetch');
    const t = C.achText(A.def('play-50'));
    ok(t.title && t.sub, 'Chogan.achText works as before');
    // an id the core does not know cannot add an award through the texts
    A.addTexts([{ id: 'made-up', en: 'X', den: 'Y' }]);
    ok(A.def('made-up') === null, 'a text line without its award adds nothing');
  }

  function testAwardTextsWiring() {
    head('Award texts: offline cache and the Awards screen (#1393)');
    const sw = fs.readFileSync(path.join(ROOT, 'www/sw.js'), 'utf8');
    const shell = (sw.match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || '';
    ok(/'\.\/lib\/awards\.js'/.test(shell), 'the service worker precaches lib/awards.js, so awards read offline');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const a = menu.indexOf('function viewAchievements()'), b = menu.indexOf('\n  }\n', a);
    ok(a > 0 && /C\.achievements\.ready\(draw\)/.test(menu.slice(a, b)), 'the Awards screen draws its tiles once the texts are in');
    // no page carries the texts at start again
    const pages = [];
    (function walk(d) {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) walk(p); else if (f.name.endsWith('.html')) pages.push(p);
      }
    })(path.join(ROOT, 'www'));
    ok(pages.length > 50, 'pages to scan (' + pages.length + ')');
    const eager = pages.filter((p) => /<script[^>]+awards\.js/.test(fs.readFileSync(p, 'utf8')));
    ok(!eager.length, 'no page loads lib/awards.js with a script tag' + (eager.length ? ': ' + eager.map((p) => path.relative(ROOT, p)).join(', ') : ''));
  }

  return { testAwardTextsFile, testAwardTextsOnDemand, testAwardTextsWiring };
};
