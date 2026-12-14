'use strict';
// #1484: every game wrote the text it hands to Share in Persian ('چوگان · …', 'روزانه',
// ' متر', ' حرکت'), so a player in English or German sent friends Persian whatever the app
// said. The first lines now come from the core's Chogan.shareHead and the rest from the
// game's own strings. These groups read every share expression in the shipped games and the
// template, and evaluate some of them in the real core in English and Persian.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const CORE = path.join(ROOT, 'www/lib/chogan.js');
  const FA = /[؀-ۿ]/;

  function files() {
    const dir = path.join(ROOT, 'www/games');
    const out = fs.readdirSync(dir).map((g) => path.join(dir, g, 'index.html')).filter((f) => fs.existsSync(f));
    out.push(path.join(ROOT, 'template/game/index.html'));
    return out;
  }
  const label = (f) => path.relative(ROOT, f);

  // From src[i] on, the text up to the first ',' ';' or unmatched closer outside brackets,
  // strings and comments: one expression. With block set, a balanced { … } instead.
  function scan(src, i, block) {
    let depth = 0, q = null;
    const start = i;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (q) { if (ch === '\\') i++; else if (ch === q) q = null; continue; }
      if (ch === "'" || ch === '"' || ch === '`') { q = ch; continue; }
      if (ch === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
      if (ch === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) {
        if (depth === 0) break;
        depth--;
        if (block && depth === 0) return src.slice(start, i + 1);
      } else if (!block && depth === 0 && (ch === ',' || ch === ';')) break;
    }
    return src.slice(start, i);
  }
  const literals = (code) => (code.replace(/\/\/[^\n]*/g, '').match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g) || []);

  // every place a game builds text for Share: shareText: …, var share = …, function share() { … }
  function shareSites(src) {
    const out = [];
    let m;
    const re = /shareText:\s*|var share = |function share\([^)]*\)\s*/g;
    while ((m = re.exec(src))) {
      const at = m.index + m[0].length;
      out.push(m[0].startsWith('function') ? scan(src, at, true) : scan(src, at, false));
    }
    return out;
  }

  function testShareTextHasNoPersian() {
    head('Share text: no Persian words written into any game (#1484)');
    const list = files();
    ok(list.length > 100, 'the game files to check are found (' + list.length + ')');
    let checked = 0, sites = 0;
    for (const f of list) {
      const src = fs.readFileSync(f, 'utf8');
      const found = shareSites(src);
      if (!found.length) continue;
      checked++; sites += found.length;
      const fa = [];
      found.forEach((e) => literals(e).forEach((s) => { if (FA.test(s)) fa.push(s); }));
      ok(fa.length === 0, label(f) + ': no Persian literal in its share text' + (fa.length ? ' (found ' + fa.join(' | ') + ')' : ''));
      // the header is the core's (or, in battleship and wordsearch, which were already right,
      // the core's app name), so the app name, game name and daily line follow the language
      const named = (e) => /\bshareHead\(/.test(e) || /C\.t\('appName'\)/.test(e);
      ok(found.some(named) || /\bshareHead\(/.test(src) || /var name = C\.t\('appName'\)/.test(src),
        label(f) + ': its share text starts from C.shareHead or the core app name');
    }
    // most games share a result; a scanner that matched nothing would pass every check above
    ok(checked >= 80, 'share text found in ' + checked + ' games, ' + sites + ' places');
  }

  function bootCore() {
    const ls = {};
    const store = {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
      setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; },
      key: (i) => Object.keys(ls)[i] || null, get length() { return Object.keys(ls).length; }
    };
    const el = () => new Proxy(function () {}, { get: (t, p) => (p === 'length' ? 0 : el()), apply: () => el(), set: () => true });
    const win = {
      localStorage: store, document: el(), navigator: { language: 'en', languages: ['en'] },
      location: { search: '', hash: '', href: 'http://x/', pathname: '/', reload() {} },
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
      history: { replaceState() {}, pushState() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
      URLSearchParams, Date, Math, JSON, APP_VERSION: '1.2.3'
    };
    win.window = win; win.self = win; win.globalThis = win;
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(CORE, 'utf8'), win, { filename: 'chogan.js' });
    return win;
  }

  // the game's own C.game({ … }) config: id, name and strings, without its code
  function gameCfg(src) {
    const at = src.indexOf('C.game({');
    if (at < 0) return null;
    const body = scan(src, at + 'C.game('.length, true);
    const pick = (key) => {
      const m = new RegExp('\\n\\s*' + key + ':\\s*').exec(body);
      return m ? scan(body, m.index + m[0].length, false) : 'null';
    };
    return vm.runInNewContext('({ id: ' + pick('id') + ', name: ' + pick('name') + ', strings: ' + pick('strings') + ' })');
  }

  // Evaluates game g's n-th share expression in the booted core with vars as its locals,
  // in lang. Returns the text, or the error's message so a failure names it.
  function shareOf(g, n, vars, lang) {
    const f = path.join(ROOT, g === 'template' ? 'template/game/index.html' : 'www/games/' + g + '/index.html');
    const src = fs.readFileSync(f, 'utf8');
    const expr = shareSites(src)[n];
    try {
      const win = bootCore();
      const C = win.Chogan;
      const cfg = gameCfg(src);
      try { C.game(Object.assign({}, cfg)); } catch (e) { /* the game's DOM is not here; name and strings are set first */ }
      C.state.settings.lang = lang;
      win.__vars = vars;
      return vm.runInContext('(function (C, v) { with (v) { return (' + expr + '); } })(Chogan, __vars)', win);
    } catch (e) { return 'ERROR ' + e.message; }
  }

  function testShareTextFollowsLanguage() {
    head('Share text: written in the app language, read back from the real core (#1484)');
    const cases = [
      ['template', 0, { pts: 120, daily: null }, 'en', 'Chogan · Sample Game\nScore 120'],
      ['hop', 0, { dailyDate: '2026-12-04', m: 42 }, 'en', 'Chogan · Hop\nDaily 2026-12-04\n42 m'],
      ['hop', 0, { dailyDate: '2026-12-04', m: 42 }, 'fa', 'چوگان · جهش\nروزانه 2026-12-04\n۴۲ متر'],
      ['klondike', 0, { S: { daily: null, hist: { length: 87 } }, ms: 125000 }, 'en', 'Chogan · Klondike\nMoves: 87 · 2:05'],
      ['simon', 0, { dailyDate: null, n: 9 }, 'de', 'Chogan · Echo\nRunde 9'],
      ['towerup', 0, { dailyDate: null, h: 14 }, 'en', 'Chogan · Tower Up\nHeight 14'],
      ['peg', 0, { S: { daily: null }, res: { centre: false, pegs: 3 } }, 'en', 'Chogan · Peg Solitaire\nPegs left: 3']
    ];
    let ran = 0;
    for (const [g, n, vars, lang, want] of cases) {
      const got = String(shareOf(g, n, vars, lang));
      ran++;
      if (want) ok(got === want, g + ' (' + lang + '): share text is ' + JSON.stringify(want) + ' (got ' + JSON.stringify(got) + ')');
      if (lang !== 'fa') ok(!FA.test(got) && !/^ERROR/.test(got) && got.startsWith('Chogan · '),
        g + ' (' + lang + '): no Persian, starts with the app name (got ' + JSON.stringify(got) + ')');
    }
    ok(ran === cases.length, 'every share case ran (' + ran + ')');
    ok(/g\.fillText\(Chogan\.t\('appName'\), xs, 150\)/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')),
      'the share picture writes the app name in the app language, not by writing direction');
  }

  return { testShareTextHasNoPersian, testShareTextFollowsLanguage };
};
