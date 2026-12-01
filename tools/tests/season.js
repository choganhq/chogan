// Seasonal looks on the menu (#1407): the dates, the tables' expiry, the switch and
// the packaging. The look itself is checked by screenshots; these pin what can break
// silently, such as a table that ran out or a file the APK or service worker missed.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  const FILE = path.join(ROOT, 'www/lib/season.js');

  function load() {
    if (!fs.existsSync(FILE)) return null;
    delete require.cache[require.resolve(FILE)];
    return require(FILE);
  }

  function testSeasonDates() {
    head('Seasonal looks follow the device date (#1407)');
    const S = load();
    ok(!!S && typeof S.at === 'function', 'www/lib/season.js exports at(date)');
    if (!S) return;
    const at = (y, m, d) => S.at(new Date(y, m - 1, d));
    // [date, expected]: the edges of every window. Jalali dates were read from the
    // browser's Persian calendar: 29-30 Azar 1405 = 20-21 Dec 2026, 24 Esfand 1405 =
    // 15 Mar 2027, 13 Farvardin 1406 = 2 Apr 2027, 30 Azar 1407 = 20 Dec 2028.
    const cases = [
      [[2026, 12, 9], null], [[2026, 12, 10], 'christmas'], [[2026, 12, 19], 'christmas'],
      [[2026, 12, 20], 'yalda'], [[2026, 12, 21], 'yalda'], [[2026, 12, 22], 'christmas'],
      [[2026, 12, 31], 'christmas'], [[2027, 1, 1], 'christmas'], [[2027, 1, 6], 'christmas'], [[2027, 1, 7], null],
      [[2028, 12, 19], 'yalda'], [[2028, 12, 20], 'yalda'], [[2028, 12, 21], 'christmas'],
      [[2027, 3, 14], null], [[2027, 3, 15], 'nowruz'], [[2027, 3, 20], 'nowruz'], [[2027, 3, 21], 'nowruz'],
      [[2027, 4, 2], 'nowruz'], [[2027, 4, 3], null],
      // CNY 2027: new year 6 Feb, Lantern Festival 20 Feb (Hong Kong Observatory)
      [[2027, 2, 4], null], [[2027, 2, 5], 'cny'], [[2027, 2, 6], 'cny'], [[2027, 2, 20], 'cny'], [[2027, 2, 21], null],
      // CNY 2034: the Lantern Festival falls in March
      [[2034, 2, 18], 'cny'], [[2034, 3, 5], 'cny'], [[2034, 3, 6], null],
      // Diwali 2027: 29 Oct, two days either side (timeanddate.com)
      [[2027, 10, 26], null], [[2027, 10, 27], 'diwali'], [[2027, 10, 29], 'diwali'], [[2027, 10, 31], 'diwali'], [[2027, 11, 1], null],
      [[2029, 11, 5], 'diwali'], [[2031, 11, 14], 'diwali'], [[2027, 7, 1], null]
    ];
    ok(cases.length > 30, 'the date cases are listed (' + cases.length + ')');
    const bad = cases.filter(([d, want]) => at(...d) !== want).map(([d, want]) => d.join('-') + ' gave ' + at(...d) + ', expected ' + want);
    ok(!bad.length, 'every window starts and ends on its day' + (bad.length ? ': ' + bad.join('; ') : ''));
    ok(S.IDS.length === 5 && ['christmas', 'yalda', 'nowruz', 'cny', 'diwali'].every((id) => S.IDS.includes(id)), 'the five occasions are known');
  }

  function testSeasonTables() {
    head('The Chinese New Year and Diwali tables do not run out (#1407)');
    const S = load();
    ok(!!S && !!S.CNY && !!S.DIWALI, 'both tables are exported');
    if (!S) return;
    const years = (t) => Object.keys(t).map(Number).sort((a, b) => a - b);
    const cy = years(S.CNY), dy = years(S.DIWALI);
    ok(cy.length >= 8 && dy.length >= 8, 'each table covers at least eight years (' + cy.length + ', ' + dy.length + ')');
    ok(cy.every((y, i) => !i || y === cy[i - 1] + 1) && dy.every((y, i) => !i || y === dy[i - 1] + 1), 'neither table skips a year');
    const now = new Date(), today = S.dayNum(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const left = S.coveredUntil() - today;
    ok(left >= 365, 'the tables cover at least one more year (' + left + ' days left); add the next years from the sources named in season.js');
    // plausibility: new year 21 Jan - 20 Feb, Lantern Festival 14 days later; Diwali mid-Oct to mid-Nov
    const cnyOk = cy.every((y) => {
      const [m, d, lm, ld] = S.CNY[y];
      const nd = S.dayNum(y, m, d), ln = S.dayNum(y, lm, ld);
      return nd >= S.dayNum(y, 1, 21) && nd <= S.dayNum(y, 2, 20) && ln - nd === 14;
    });
    ok(cnyOk, 'every Chinese New Year falls between 21 Jan and 20 Feb, with the Lantern Festival 14 days on');
    ok(dy.every((y) => { const n = S.dayNum(y, ...S.DIWALI[y]); return n >= S.dayNum(y, 10, 13) && n <= S.dayNum(y, 11, 16); }), 'every Diwali falls between 13 Oct and 16 Nov');
  }

  function testSeasonWiring() {
    head('Seasonal looks: switch, strings, packaging and safety (#1407)');
    const src = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '';
    ok(!!src, 'www/lib/season.js exists');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const sw = fs.readFileSync(path.join(ROOT, 'www/sw.js'), 'utf8');
    const ci = fs.readFileSync(path.join(ROOT, '.github/workflows/test.yml'), 'utf8');
    ok(/<script src="lib\/chogan\.js"><\/script>\s*<script src="lib\/season\.js"><\/script>/.test(html), 'the menu loads season.js right after the core');
    ok(/'\.\/lib\/season\.js'/.test(sw), 'the service worker precaches season.js, so the look works offline');
    ok(/assets\/public\/lib\/season\.js/.test(ci), 'the APK check expects season.js');
    ok(/\n\s+seasonal: true,/.test(core), 'the switch is on by default');
    ok(/label: C\.t\('seasonLooks'\), get: function \(\) \{ return s\.seasonal !== false; \}/.test(html), 'Profile has the switch');
    ok(/ChoganSeason\.decorate\(head\)/.test(html) && /function render\(keep\) \{[\s\S]{0,300}ChoganSeason\.stop\(\)/.test(html), 'the home view decorates, and every render stops the particles first');
    const games = fs.readdirSync(path.join(ROOT, 'www/games')).filter((g) => fs.existsSync(path.join(ROOT, 'www/games', g, 'index.html')));
    ok(games.length > 0 && games.every((g) => !fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8').includes('season.js')), 'no game loads it (' + games.length + ' games)');
    ok(/@media \(max-width: 389px\)[^\n]*ch-sz-char/.test(src) && /@media \(max-width: 339px\)[^\n]*ch-sz-char/.test(src), 'narrow phones shrink the character, so the coin pill does not cover it');
    // every language has the switch's label, in the menu's own string table
    const starts = LOCALE_CODES.map((c) => ({ c, i: html.indexOf('\n    ' + c + ': {\n') }));
    ok(starts.every((s) => s.i > 0), 'every language block was found in index.html');
    const missing = starts.filter((s, k) => {
      const next = starts.slice(k + 1).map((x) => x.i).filter((i) => i > s.i);
      const block = html.slice(s.i, next.length ? Math.min(...next) : html.indexOf('\n  });', s.i));
      return !/\n\s+seasonLooks: '[^']+',/.test(block);
    }).map((s) => s.c);
    ok(!missing.length, 'seasonLooks is in all ' + LOCALE_CODES.length + ' languages' + (missing.length ? '; missing: ' + missing.join(', ') : ''));
    // the decoration never takes a tap, never runs under reduced motion and never breaks the menu
    ok(/\.ch-sz-canvas \{[^}]*pointer-events: none/.test(src) && /\.ch-sz-wrap \{[^}]*pointer-events: none/.test(src), 'the canvas and band take no pointer events');
    ok(/if \(!P \|\| reduce\(\) \|\| run\) return;/.test(src), 'no particles under reduced motion');
    ok(/if \(doc\.hidden\)/.test(src) && /visibilitychange/.test(src), 'particles pause while the page is hidden');
    ok(/function decorate\(head\) \{\s*try \{/.test(src), 'decorate() is wrapped in try');
    ok(!/#app[^{]*\{[^}]*z-index/.test(src), 'no stacking context on #app, which would trap dialogs under the bar');
  }

  function testSeasonSwitch() {
    head('Seasonal looks: the switch and the preview parameter (#1407)');
    if (!fs.existsSync(FILE)) { ok(false, 'www/lib/season.js exists'); return; }
    const vm = T.vm, code = fs.readFileSync(FILE, 'utf8');
    function run(search, settings) {
      const win = { location: { search }, document: { documentElement: { getAttribute: () => null } }, Chogan: { state: { settings } } };
      vm.runInNewContext(code, { window: win, Intl, Math, Date, Object, Number });
      return win.ChoganSeason.current();
    }
    ok(run('?season=nowruz', {}) === 'nowruz', '?season=nowruz forces the Nowruz look');
    ok(run('?season=off', {}) === null, '?season=off shows none');
    ok(run('?season=nowruz', { seasonal: false }) === null, 'the switch turned off wins over a preview');
    ok(run('?x=1&season=diwali', { seasonal: true }) === 'diwali', 'the parameter is read anywhere in the query');
  }

  // Without the Persian calendar, Intl quietly answers in Gregorian: month 9 day 30 would
  // read as Yalda in September and Nowruz would take over Christmas.
  function testSeasonNoPersianCalendar() {
    head('Seasonal looks: a browser with no Persian calendar (#1407)');
    if (!fs.existsSync(FILE)) { ok(false, 'www/lib/season.js exists'); return; }
    const fake = { DateTimeFormat: function (locale, opts) { return new Intl.DateTimeFormat('en-US-u-nu-latn', opts); } };
    const win = { location: { search: '' }, document: { documentElement: { getAttribute: () => null } } };
    T.vm.runInNewContext(fs.readFileSync(FILE, 'utf8'), { window: win, Intl: fake, Math, Date, Object, Number });
    const at = (y, m, d) => win.ChoganSeason.at(new Date(y, m - 1, d));
    ok(at(2027, 9, 29) === null, 'no Yalda in September');
    ok(at(2026, 12, 24) === 'christmas', 'no Nowruz over Christmas');
    ok(!/margin-block/.test(fs.readFileSync(FILE, 'utf8')), 'no margin-block, which Chrome 79 to 86 ignore');
  }

  return { testSeasonDates, testSeasonTables, testSeasonWiring, testSeasonSwitch, testSeasonNoPersianCalendar };
};
