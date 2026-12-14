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
      // Diwali 2027: 29 Oct, two days either side (timeanddate.com); since #1416 it shares
      // those days with Halloween week, which starts on the 25th
      [[2027, 10, 26], 'halloween'], [[2027, 10, 27], 'diwali,halloween'], [[2027, 10, 29], 'diwali,halloween'], [[2027, 10, 31], 'diwali,halloween'], [[2027, 11, 1], null],
      [[2029, 11, 5], 'diwali'], [[2031, 11, 14], 'diwali'], [[2027, 7, 1], null]
    ];
    ok(cases.length > 30, 'the date cases are listed (' + cases.length + ')');
    const bad = cases.filter(([d, want]) => at(...d) !== want).map(([d, want]) => d.join('-') + ' gave ' + at(...d) + ', expected ' + want);
    ok(!bad.length, 'every window starts and ends on its day' + (bad.length ? ': ' + bad.join('; ') : ''));
    const NINE = ['christmas', 'yalda', 'nowruz', 'cny', 'diwali', 'easter', 'tirgan', 'midautumn', 'halloween'];
    ok(S.IDS.length === NINE.length && NINE.every((id, i) => S.IDS[i] === id), 'the nine occasions are known, in their order (#1416)');
  }

  // #1416: Easter, Tirgan, Mid-Autumn and Halloween, and the days two occasions share
  function testSeasonMore() {
    head('Seasonal looks: Easter, Tirgan, Mid-Autumn, Halloween and shared days (#1416)');
    const S = load();
    ok(!!S && typeof S.easter === 'function' && typeof S.all === 'function' && !!S.MIDAUTUMN, 'season.js exports easter(), all() and the Mid-Autumn table');
    if (!S || typeof S.easter !== 'function' || !S.MIDAUTUMN) return;
    const at = (y, m, d) => S.at(new Date(y, m - 1, d));
    // Western Easter Sundays, from published tables (also matched by the computus by hand)
    const sundays = { 2025: [4, 20], 2026: [4, 5], 2027: [3, 28], 2028: [4, 16], 2029: [4, 1], 2030: [4, 21], 2031: [4, 13], 2032: [3, 28], 2033: [4, 17], 2034: [4, 9], 2035: [3, 25], 2036: [4, 13], 2038: [4, 25], 2285: [3, 22] };
    const wrongE = Object.keys(sundays).filter((y) => S.easter(+y).join('-') !== sundays[y].join('-'));
    ok(!wrongE.length, 'Easter Sunday is right for ' + Object.keys(sundays).length + ' known years' + (wrongE.length ? '; wrong: ' + wrongE.join(', ') : ''));
    // Tirgan: 11 Tir 1406 = 2 Jul 2027, 15 Tir = 6 Jul (browser's Persian calendar);
    // 11 Tir 1407 = 1 Jul 2028 after the leap year
    const cases = [
      // Easter 2026 (5 Apr): Good Friday 3 Apr to Easter Monday 6 Apr, the day after Nowruz ends
      [[2026, 4, 2], 'nowruz'], [[2026, 4, 3], 'easter'], [[2026, 4, 6], 'easter'], [[2026, 4, 7], null],
      // Easter 2030 (21 Apr): Nowruz is over by then
      [[2030, 4, 18], null], [[2030, 4, 19], 'easter'], [[2030, 4, 22], 'easter'], [[2030, 4, 23], null],
      [[2027, 7, 1], null], [[2027, 7, 2], 'tirgan'], [[2027, 7, 6], 'tirgan'], [[2027, 7, 7], null],
      // Mid-Autumn 2027: 15 Sep, two days either side; 2028: 3 Oct
      [[2027, 9, 12], null], [[2027, 9, 13], 'midautumn'], [[2027, 9, 15], 'midautumn'], [[2027, 9, 17], 'midautumn'], [[2027, 9, 18], null],
      [[2028, 9, 30], null], [[2028, 10, 1], 'midautumn'], [[2028, 10, 5], 'midautumn'], [[2028, 10, 6], null],
      // Halloween: 25-31 Oct; 2028's Diwali (17 Oct) is over by then
      [[2028, 10, 24], null], [[2028, 10, 25], 'halloween'], [[2028, 10, 31], 'halloween'], [[2028, 11, 1], null],
      // Easter takes Nowruz's place on its days (owner, 2026-12-01); shared days: only Diwali 2027 (29 Oct) inside Halloween week
      [[2027, 3, 25], 'nowruz'], [[2027, 3, 26], 'easter'], [[2027, 3, 29], 'easter'], [[2027, 3, 30], 'nowruz'],
      // Easter 2029 (1 Apr): Nowruz ends on 1 Apr that year (13 Farvardin 1408)
      [[2029, 3, 30], 'easter'], [[2029, 4, 1], 'easter'], [[2029, 4, 2], 'easter'], [[2029, 4, 3], null],
      [[2027, 10, 26], 'halloween'], [[2027, 10, 27], 'diwali,halloween'], [[2027, 10, 31], 'diwali,halloween'],
      [[2030, 10, 24], 'diwali'], [[2030, 10, 25], 'diwali,halloween'], [[2030, 10, 28], 'diwali,halloween'], [[2030, 10, 29], 'halloween'],
      [[2032, 10, 30], 'halloween'], [[2032, 10, 31], 'diwali,halloween'], [[2032, 11, 1], 'diwali']
    ];
    const bad = cases.filter(([d, want]) => at(...d) !== want).map(([d, want]) => d.join('-') + ' gave ' + at(...d) + ', expected ' + want);
    ok(!bad.length, 'every new window and shared day starts and ends on its day (' + cases.length + ' cases)' + (bad.length ? ': ' + bad.join('; ') : ''));
    // every day of the tables' years: only the two known pairs ever share, and never Yalda with Christmas
    const pairs = {}; let days = 0;
    for (let t = new Date(2027, 0, 1); t.getFullYear() <= 2036; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) {
      days++;
      const l = S.all(t);
      if (l.length > 1) pairs[l.join(',')] = (pairs[l.join(',')] || 0) + 1;
      if (l.length && S.at(t) !== l.join(',')) pairs.mismatch = 1;
    }
    const keys = Object.keys(pairs).sort();
    ok(days === 3653 && keys.join(' ') === 'diwali,halloween', 'from 2027 to 2036 only Diwali with Halloween share days, Nowruz never shows beside Easter (' + days + ' days: ' + JSON.stringify(pairs) + ')');
    ok(pairs['diwali,halloween'] === 14, 'the shared days are counted exactly (14)');
    // the Mid-Autumn table: 7 Sep to 8 Oct, every year, and it does not run out
    const my = Object.keys(S.MIDAUTUMN).map(Number).sort((a, b) => a - b);
    ok(my.length >= 8 && my.every((y, i) => !i || y === my[i - 1] + 1), 'the Mid-Autumn table covers at least eight years without a gap (' + my.length + ')');
    ok(my.every((y) => { const n = S.dayNum(y, ...S.MIDAUTUMN[y]); return n >= S.dayNum(y, 9, 7) && n <= S.dayNum(y, 10, 8); }), 'every Mid-Autumn Festival falls between 7 Sep and 8 Oct');
    const last = Math.max(...my);
    ok(S.coveredUntil() <= S.dayNum(last, ...S.MIDAUTUMN[last]) + S.MIDAUTUMN_SPAN, 'coveredUntil() also stops at the end of the Mid-Autumn table, so the expiry warning sees it');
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
    // #1669: the Daily Challenge card on the menu can be switched off in Profile
    ok(/\n\s+dailyBanner: true,/.test(core), 'the daily card is shown by default');
    ok(/settings\.dailyBanner !== false\) page\.appendChild\(hero\)/.test(html), 'the menu skips the daily card when the switch is off');
    ok(/label: C\.t\('dailyBanner'\), get: function \(\) \{ return s\.dailyBanner !== false; \}/.test(html), 'Profile has the daily card switch');
    ok(html.split("\n      dailyBanner: '").length - 1 === LOCALE_CODES.length, 'dailyBanner is in all ' + LOCALE_CODES.length + ' languages');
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
    // #1416: a combined look survives a URL whichever way the list was written
    ok(run('?season=halloween,diwali', {}) === 'diwali,halloween', '?season=halloween,diwali previews both, in their order');
    ok(run('?season=easter+nowruz', {}) === 'nowruz,easter', "a '+' (a space in a query string) joins two looks");
    ok(run('?season=easter%2Cnowruz', {}) === 'nowruz,easter' && run('?season=easter%20nowruz', {}) === 'nowruz,easter', 'an encoded comma or space works too');
    ok(run('?season=christmas,yalda,nowruz', {}).split(',').length === 2, 'a preview of three looks shows two, like the most any date does');
    ok(run('?season=easter,bogus', {}) === null, 'an unknown name in the list shows none');
    ok(['easter', 'tirgan', 'midautumn', 'halloween'].every((id) => run('?season=' + id, {}) === id), 'each new look has its preview');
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
    ok(at(2027, 4, 12) === null && at(2027, 7, 3) === null, 'no Tirgan on 12 April (month 4 read as Tir) or in July without it (#1416)');
    ok(!/margin-block/.test(fs.readFileSync(FILE, 'utf8')), 'no margin-block, which Chrome 79 to 86 ignore');
  }

  // The profile's pill row hides its scrollbar, so with a mouse it could not be scrolled
  // sideways at all; a wheel and a drag have to do it.
  function testProfileJumpMouse() {
    head('The profile pill row scrolls with a mouse wheel and a drag');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok(/jump\.addEventListener\('wheel'/.test(html), 'the row maps the wheel onto its own scroll');
    ok(/jump\.addEventListener\('pointermove'/.test(html), 'the row can be dragged with a mouse');
  }

  return { testProfileJumpMouse, testSeasonDates, testSeasonMore, testSeasonTables, testSeasonWiring, testSeasonSwitch, testSeasonNoPersianCalendar };
};
