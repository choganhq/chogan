'use strict';
// #1916: Gem Flow stopped being a game of its own and became a mode of Gem Rows. Its players
// must keep what they had (best score, runs, an unfinished run, stats, pins, awards, coins),
// and every old way into Gem Flow (menu pin, home-screen shortcut, bookmark, ?daily=) must
// still land on it. Schema step 2 -> 3 moves the saved data; games/gemflow/ forwards.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const CORE = path.join(ROOT, 'www/lib/chogan.js');
  const page = fs.readFileSync(path.join(ROOT, 'www/games/gemrows/index.html'), 'utf8');
  const engines = page.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const F = new Function(engines + '\nreturn typeof GemFlowEngineFactory === "function" ? GemFlowEngineFactory() : null;')();

  function boot(pre) {
    const ls = Object.assign({}, pre);
    const store = {
      getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); },
      removeItem: (k) => { delete ls[k]; }, key: (i) => Object.keys(ls)[i] || null,
      get length() { return Object.keys(ls).length; }
    };
    const el = () => new Proxy(function () {}, {
      get: (t, p) => (p === 'length' ? 0 : el()), apply: () => el(), set: () => true
    });
    const win = {
      localStorage: store, document: el(), navigator: { language: 'en', languages: ['en'] },
      location: { search: '', hash: '', href: 'http://x/', pathname: '/' },
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
      history: { replaceState() {}, pushState() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
      Date, Math, JSON
    };
    win.window = win; win.self = win; win.globalThis = win;
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(CORE, 'utf8'), win, { filename: 'chogan.js' });
    return { C: win.Chogan, ls };
  }
  const read = (ls, k) => { try { return JSON.parse(ls[k]); } catch (e) { return undefined; } };

  function testGemFlowMigration() {
    head('Gem Flow merged into Gem Rows: saved progress moves along (#1916)');
    ok(!!F, 'the Gem Rows page carries the Gem Flow engine');
    if (!F) return;
    // a real run in progress, a few moves in
    const run = F.newRun(77);
    for (let k = 0; k < 4 && !run.done; k++) { const m = F.moves(run)[0]; F.swap(run, m[0], m[1]); }
    const snap = F.snapshot(run);
    const day = '2026-12-24';
    const only = {
      'chogan.app.schema': '2',
      'chogan.gemflow.progress': JSON.stringify({ runs: 7, best: 9100 }),
      'chogan.gemflow.session': JSON.stringify({ inProgress: true, at: 1766000000000, s: snap }),
      'chogan.gemflow.tutSeen': 'true',
      'chogan.app.stats': JSON.stringify({
        plays: 9, timeMs: 5000, streak: { count: 2, best: 3, last: day },
        byGame: { gemflow: { plays: 7, wins: 5, timeMs: 4000, best: { score: 9100 } }, sudoku: { plays: 2, wins: 1, timeMs: 1000, best: {} } },
        daily: { [day]: { gemflow: { won: true } } },
        days: { [day]: { p: 2, t: 1000, w: 1, g: ['gemflow', 'sudoku'] } }
      }),
      'chogan.app.settings': JSON.stringify({ lang: 'en', pinned: ['gemflow', 'sudoku'], hidden: [] }),
      'chogan.app.recent': JSON.stringify(['gemflow', 'sudoku']),
      'chogan.app.dailyPick': JSON.stringify({ date: day, id: 'gemflow' }),
      'chogan.app.achievements': JSON.stringify({ 'gfl-first': 1766000000000, 'gfl-prism': 1766000000001 }),
      'chogan.app.coins': '120'
    };
    const a = boot(only);
    ok(a.C.schema && a.C.schema.version >= 3 && typeof a.C.schema.steps[2] === 'function', 'the core has schema step 2 -> 3');
    ok(a.ls['chogan.app.schema'] === String(a.C.schema.version) && a.C.schema.result.status === 'migrated', 'a shape-2 install is migrated and stamped (' + JSON.stringify(a.C.schema.result) + ')');
    const p = read(a.ls, 'chogan.gemrows.progress') || {};
    ok(p.runs === 7 && p.flow === 9100, 'runs and the best score are in Gem Rows\' progress (' + JSON.stringify(p) + ')');
    ok(p.mode === 'flow', 'someone who only played Gem Flow opens on Gem Flow');
    const sv = read(a.ls, 'chogan.gemrows.session') || {};
    ok(sv.flow === 1 && sv.inProgress === true && JSON.stringify(sv.s) === JSON.stringify(snap), 'the unfinished run is a Gem Rows save marked flow:1, board unchanged');
    const back = sv.s && F.restore(sv.s);
    ok(!!back && back.played === run.played && back.score === run.score && back.moves === run.moves, 'the Gem Flow engine takes the moved run back as it was');
    ok(a.ls['chogan.gemrows.tutSeen'] === 'true', 'a tutorial already seen is not shown again');
    const st = read(a.ls, 'chogan.app.stats') || {};
    const gs = (st.byGame || {}).gemrows || {};
    ok(gs.plays === 7 && gs.wins === 5 && gs.timeMs === 4000 && gs.best && gs.best.flow === 9100, 'the shared stats count the plays under Gem Rows, best run as best.flow (' + JSON.stringify(gs) + ')');
    ok(st.byGame && st.byGame.sudoku && st.byGame.sudoku.plays === 2 && st.plays === 9, 'other games and the totals are untouched');
    ok(st.daily && st.daily[day] && st.daily[day].gemrows && st.daily[day].gemrows.won === true, 'a daily result moves to Gem Rows');
    ok(st.days && st.days[day] && JSON.stringify(st.days[day].g) === '["gemrows","sudoku"]', 'the day\'s list of games names Gem Rows');
    const set = read(a.ls, 'chogan.app.settings') || {};
    ok(JSON.stringify(set.pinned) === '["gemrows","sudoku"]' && set.lang === 'en', 'a pinned Gem Flow is now a pinned Gem Rows, other settings kept');
    ok(JSON.stringify(read(a.ls, 'chogan.app.recent')) === '["gemrows","sudoku"]', 'recent games name Gem Rows');
    const pick = read(a.ls, 'chogan.app.dailyPick') || {};
    ok(pick.id === 'gemrows' && pick.date === day, 'the day\'s featured game follows');
    ok(a.ls['chogan.app.achievements'] === only['chogan.app.achievements'] && a.ls['chogan.app.coins'] === '120', 'earned awards and coins are as they were');
    ok(a.ls['chogan.gemflow.progress'] === only['chogan.gemflow.progress'] && a.ls['chogan.gemflow.session'] === only['chogan.gemflow.session'], 'Gem Flow\'s own keys stay for an older app');
    const again = boot(a.ls);
    ok(again.C.schema.result.status === 'current' && JSON.stringify(read(again.ls, 'chogan.app.stats')) === JSON.stringify(st), 'the next launch does not move anything twice');

    // played both: what Gem Rows has wins, the two counts add up, a pin is not doubled
    const both = boot({
      'chogan.app.schema': '2',
      'chogan.gemrows.progress': JSON.stringify({ unlocked: 5, endless: 3000, stars: { 1: 3 }, runs: 1, flow: 800 }),
      'chogan.gemrows.session': JSON.stringify({ inProgress: true, at: 1, s: { level: 5 }, ms: 9 }),
      'chogan.gemflow.progress': JSON.stringify({ runs: 3, best: 500 }),
      'chogan.gemflow.session': JSON.stringify({ inProgress: true, at: 2, s: snap }),
      'chogan.app.stats': JSON.stringify({ plays: 13, timeMs: 1, byGame: { gemrows: { plays: 10, wins: 4, timeMs: 100, best: { level: 4, flow: 800 } }, gemflow: { plays: 3, wins: 1, timeMs: 50, best: { score: 500 } } } }),
      'chogan.app.settings': JSON.stringify({ pinned: ['gemrows', 'gemflow'], hidden: ['gemflow'] })
    });
    const bp = read(both.ls, 'chogan.gemrows.progress') || {};
    ok(bp.unlocked === 5 && bp.endless === 3000 && bp.stars && bp.stars[1] === 3, 'Gem Rows levels and endless best are kept');
    ok(bp.runs === 3 && bp.flow === 800 && !('mode' in bp), 'runs and best take the larger of the two; a Gem Rows player still opens on levels');
    ok(JSON.parse(both.ls['chogan.gemrows.session']).s.level === 5, 'a level in progress is not replaced by the Gem Flow run');
    const bs = ((read(both.ls, 'chogan.app.stats') || {}).byGame || {}).gemrows || {};
    ok(bs.plays === 13 && bs.wins === 5 && bs.timeMs === 150 && bs.best.level === 4 && bs.best.flow === 800, 'plays add up and the better best stays (' + JSON.stringify(bs) + ')');
    const bset = read(both.ls, 'chogan.app.settings') || {};
    ok(JSON.stringify(bset.pinned) === '["gemrows"]' && JSON.stringify(bset.hidden) === '["gemrows"]', 'a game pinned twice is pinned once');

    // garbage and nothing to do: no throw, nothing invented
    const junk = boot({
      'chogan.app.schema': '2',
      'chogan.gemflow.progress': 'not json',
      'chogan.gemflow.session': JSON.stringify({ s: 5 }),
      'chogan.app.stats': '{broken',
      'chogan.app.settings': JSON.stringify([1, 2]),
      'chogan.app.recent': JSON.stringify({ a: 'gemflow' }),
      'chogan.app.dailyPick': 'null'
    });
    ok(junk.C.schema.result.status === 'migrated', 'unreadable data does not stop the step');
    ok(!('chogan.gemrows.progress' in junk.ls) && !('chogan.gemrows.session' in junk.ls), 'nothing is made up from unreadable Gem Flow data');
    ok(junk.ls['chogan.gemflow.progress'] === 'not json' && junk.ls['chogan.app.settings'] === '[1,2]', 'what cannot be read is left as it was');
    const fresh = boot({});
    ok(!Object.keys(fresh.ls).some((k) => k.indexOf('chogan.gemrows.') === 0), 'a fresh install gets no Gem Rows keys from the step');
  }

  function testGemFlowOldLinks() {
    head('Gem Flow merged into Gem Rows: old links still open it (#1916)');
    const stubFile = path.join(ROOT, 'www/games/gemflow/index.html');
    ok(fs.existsSync(stubFile), 'games/gemflow/index.html still exists, for shortcuts and bookmarks');
    const stub = fs.existsSync(stubFile) ? fs.readFileSync(stubFile, 'utf8') : '';
    const js = (stub.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
    const go = (search, hash) => {
      let to = null;
      vm.runInNewContext(js, { location: { search: search, hash: hash || '', replace: (u) => { to = u; } } });
      return to;
    };
    const cases = [
      ['', '', '../gemrows/index.html?mode=flow'],
      ['?from=shortcut', '', '../gemrows/index.html?mode=flow&from=shortcut'],
      ['?daily=2026-12-25', '', '../gemrows/index.html?mode=flow&daily=2026-12-25'],
      ['?mode=old&from=shortcut', '#x', '../gemrows/index.html?mode=flow&from=shortcut#x']
    ];
    ok(js.length > 50, 'the page has its forwarding script');
    cases.forEach((c) => { let to = null; try { to = go(c[0], c[1]); } catch (e) { to = 'threw ' + e.message; } ok(to === c[2], 'games/gemflow/' + (c[0] || '') + (c[1] || '') + ' forwards to ' + c[2] + ' (got ' + to + ')'); });
    ok(/<link rel="icon" href="\.\.\/gemrows\/icon\.svg"/.test(stub) && /noindex/.test(stub), 'it shows the Gem Rows icon and is not indexed');
    ok(/var askedFlow = \/\(\^\|\[\?&\]\)mode=flow\(&\|\$\)\/\.test\(location\.search\.slice\(1\)\);\s*var wantFlow = askedFlow \|\| prog\.mode === 'flow';/.test(page), 'Gem Rows opens Gem Flow for mode=flow');
    ok(!fs.existsSync(path.join(ROOT, 'www/games/gemflow/icon.svg')), 'the old icon is gone, nothing points at it');

    const games = T.games();
    ok(games.length > 100 && !games.some((g) => g.id === 'gemflow') && games.some((g) => g.id === 'gemrows'), 'the menu lists Gem Rows and no longer Gem Flow');
    const sw = fs.readFileSync(path.join(ROOT, 'www/sw.js'), 'utf8');
    ok(/const SHELL = \[[\s\S]*?'\.\/games\/gemflow\/index\.html'[\s\S]*?\];/.test(sw), 'the service worker precaches the old address, so a shortcut opens offline');
    const ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/whatsnew/ids.json'), 'utf8'));
    ok(ids.length > 100 && ids.indexOf('gemflow') < 0, 'whatsnew/ids.json no longer lists it');
    const manifest = fs.readFileSync(path.join(ROOT, 'www/manifest.webmanifest'), 'utf8');
    const menu = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok(!/gemflow/.test(manifest) && !/gemflow/.test(menu), 'no fixed shortcut or menu line names gemflow');
    const core = fs.readFileSync(CORE, 'utf8');
    ok(/\bgfl: 'gemrows'/.test(core), 'Gem Flow awards (gfl-*) now belong to Gem Rows on the Awards screen');

    // awards: all four still exist, and the merged game shows no title twice in one language
    const lines = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8').split('\n').filter((l) => /^\s*\{ id: '(gmr|gfl)-/.test(l));
    const aw = lines.map((l) => new Function('return ' + l.trim().replace(/,$/, ''))());
    ok(['gfl-first', 'gfl-chain', 'gfl-prism', 'gfl-ten'].every((id) => aw.some((x) => x.id === id) && new RegExp("\\{ id: '" + id + "'").test(core)), 'the four Gem Flow awards are still there, so earned ones stay unlocked');
    ok(aw.length >= 9, 'Gem Rows and Gem Flow awards were read (' + aw.length + ')');
    const twice = [];
    T.LOCALE_CODES.forEach((l) => { const t = aw.map((x) => x[l]); t.forEach((v, i) => { if (!v || t.indexOf(v) !== i) twice.push(l + ':' + v); }); });
    ok(!twice.length, 'no award title of Gem Rows is used twice in one language' + (twice.length ? ' (' + twice.join(', ') + ')' : ''));
    // the descriptions name the game Flow now lives in (stems, since some languages inflect the name)
    const gemRows = { dfa: 'گوهرچین', den: 'Gem Rows', dzh: '宝石连线', dde: 'Edelsteinreihen', des: 'Filas de gemas', dpl: /Rz(ę|ą)d\S* klejnotów/, dfr: 'Rangées de gemmes', dar: 'صفوف الجواهر', dhi: 'रत्न कतार', dru: /Ряд\S* самоцветов/, dpt: 'Fileiras de gemas', dit: 'File di gemme', del: 'Σειρές πετραδιών', dca: 'Files de gemmes' };
    const gfl = aw.filter((x) => /^gfl-/.test(x.id));
    const unnamed = [];
    gfl.forEach((x) => Object.keys(gemRows).forEach((k) => { if (!new RegExp(gemRows[k]).test(x[k] || '')) unnamed.push(x.id + ':' + k); }));
    ok(gfl.length === 4 && Object.keys(gemRows).length === T.LOCALE_CODES.length && !unnamed.length, 'every Gem Flow award description names Gem Rows in all languages' + (unnamed.length ? ' (' + unnamed.length + ' do not: ' + unnamed.slice(0, 5).join(', ') + ')' : ''));
    ok(gfl.length === 4 && !/رود گوهر/.test(gfl.find((x) => x.id === 'gfl-first').fa), 'the Persian title of the first run no longer carries the old game name');
  }

  return { testGemFlowMigration, testGemFlowOldLinks };
};
