'use strict';
// #1362: Word Search, our own word lists in every language of the app
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, LOCALE_CODES } = T;
  function testWordSearch() {
    head('Word Search (#1362)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('wordsearch', 'WordSearchEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/wordsearch/index.html'), 'utf8');
    const core = fs.readFileSync(path.join(T.ROOT, 'www/lib/chogan.js'), 'utf8');

    // the lists: every app language, every category, enough words that fit the smallest grid
    ok(LOCALE_CODES.length >= 11 && LOCALE_CODES.every((l) => E.LANGS.indexOf(l) >= 0) && E.LANGS.length === LOCALE_CODES.length,
      'there are word lists for exactly the ' + LOCALE_CODES.length + ' languages of the app');
    const short = [];
    LOCALE_CODES.forEach((l) => E.CATS.forEach((c) => {
      const L = E.list(l, c), fit8 = L.filter((o) => o.cells.length <= 8);
      if (L.length < 12 || fit8.length < E.COUNT[12] || new Set(L.map((o) => o.w)).size !== L.length) short.push(l + '/' + c + ':' + L.length);
    }));
    ok(!short.length, 'each language has at least 12 distinct usable words per category, enough for the largest grid (' + (short.join(', ') || 'all fine') + ')');
    const faAll = E.CATS.map((c) => E.WORDS.fa[c]).join(' ');
    ok(faAll.length > 100 && !/[يك]/.test(faAll), 'Persian words use ی and ک, never the Arabic ي and ك');
    // a cell is one letter, one Hindi syllable or one Chinese character; never a lone mark
    const marks = [];
    LOCALE_CODES.forEach((l) => E.CATS.forEach((c) => E.list(l, c).forEach((o) => {
      if (o.cells.some((x) => /^\p{M}/u.test(x) || /्$/.test(x) || /\s|‌/.test(x))) marks.push(l + ':' + o.w);
      if (o.cells.join('') !== o.w.normalize('NFC').replace(/[‌‍\s]/g, '').toUpperCase() && ['fa', 'ar', 'zh', 'hi'].indexOf(l) < 0) marks.push(l + ':' + o.w);
    })));
    ok(!marks.length, 'no cell starts with a combining mark or ends on a virama, and no cell holds a space or joiner (' + (marks.slice(0, 5).join(', ') || 'none') + ')');
    ok(E.cells('hi', 'लोमड़ी').join('|') === 'लो|म|ड़ी' && E.cells('fa', 'خرگوش').length === 5 && E.cells('de', 'Löwe').join('') === 'LÖWE' && E.cells('ar', 'زرافة').length === 5,
      'Hindi splits into syllables, Persian and Arabic into separate letters, Latin letters in capitals');
    ok(JSON.stringify(E.dirs('line', 'fa')) === '[[0,-1],[1,0]]' && JSON.stringify(E.dirs('line', 'en')) === '[[0,1],[1,0]]' && E.dirs('diag', 'ar').length === 4 && E.dirs('all', 'en').length === 8,
      'straight words read in the language\'s direction (right to left for Persian and Arabic); diagonals add two, every way makes eight');

    // the key check: every generated puzzle holds every one of its words, in every language
    let made = 0, failed = 0, broken = [];
    let seed = 1362;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
    LOCALE_CODES.forEach((l) => E.SIZES.forEach((n) => E.MODES.forEach((m) => E.CATS.forEach((c) => {
      const P = E.generate({ lang: l, n, mode: m, cat: c, rnd });
      if (!P) { failed++; return; }
      made++;
      const D = E.dirs(m, l).map((d) => d.join());
      const good = P.grid.length === n * n && P.grid.every((g) => g) && P.words.length === E.COUNT[n] && P.cat === c &&
        P.words.every((w) => {
          if (D.indexOf(w.dr + ',' + w.dc) < 0) return false;
          const ok1 = w.cells.every((ch, k) => P.grid[(w.r + w.dr * k) * n + w.c + w.dc * k] === ch);
          const e = E.end(w);
          return ok1 && E.match(P, [], w.r, w.c, e[0], e[1]) >= 0 && E.match(P, [], e[0], e[1], w.r, w.c) >= 0;
        }) &&
        E.valid({ v: 1, lang: P.lang, n, mode: m, cat: c, grid: P.grid, words: P.words, found: [], lines: [], hints: 0 });
      if (!good) broken.push(l + ' ' + n + ' ' + m + ' ' + c);
    }))));
    const expect = LOCALE_CODES.length * E.SIZES.length * E.MODES.length * E.CATS.length;
    ok(made === expect && failed === 0 && !broken.length,
      'every puzzle in every language, size, direction set and category holds all its words, found from either end (' + made + '/' + expect + (broken.length ? '; broken: ' + broken.slice(0, 4).join(', ') : '') + ')');

    // selections
    const P = E.generate({ lang: 'en', n: 10, mode: 'all', cat: 'animals', rnd: T.rng(1362) });
    ok(!!P && E.line(10, 0, 0, 2, 1) === null && E.line(10, 0, 0, 0, 3).join() === '0,1,2,3' && E.line(10, 3, 3, 0, 0).join() === '33,22,11,0',
      'a selection must be one row, column or diagonal');
    const w0 = P.words[0], e0 = E.end(w0);
    ok(E.match(P, [0], w0.r, w0.c, e0[0], e0[1]) !== 0 && E.match(P, [], w0.r, w0.c, w0.r, w0.c) === -1, 'a found word does not count twice, and a single cell is never a word');
    ok(E.generate({ lang: 'de', n: 8, mode: 'line', cat: 'food', rnd: T.rng(8) }) !== null &&
      JSON.stringify(E.generate({ lang: 'fa', n: 10, mode: 'diag', rnd: T.rng(5) })) === JSON.stringify(E.generate({ lang: 'fa', n: 10, mode: 'diag', rnd: T.rng(5) })),
      'the same seed makes the same puzzle, so the daily puzzle is the same for everyone');
    ok(E.stars(0) === 3 && E.stars(1) === 2 && E.stars(2) === 2 && E.stars(3) === 1, 'no hint gives three stars, one or two give two, more give one');

    // saves
    const S = { v: 1, lang: P.lang, n: P.n, mode: P.mode, cat: P.cat, grid: P.grid, words: P.words, found: [1], lines: [[0, 0, 0, 3, 0]], hints: 1 };
    const edit = (f) => { const x = JSON.parse(JSON.stringify(S)); f(x); return x; };
    ok(E.valid(S), 'a game in the middle reopens');
    const bad = [null, edit((x) => { x.v = 2; }), edit((x) => { x.n = 9; }), edit((x) => { x.mode = 'x'; }), edit((x) => { x.grid[x.words[0].r * x.n + x.words[0].c] = '?'; }),
      edit((x) => { x.grid.pop(); }), edit((x) => { x.words[0].dr = 5; }), edit((x) => { x.found = x.words.map((_, i) => i); x.lines = x.found.map(() => [0, 0, 0, 0, 0]); }),
      edit((x) => { x.lines = []; }), edit((x) => { x.hints = -1; })];
    ok(bad.every((x) => !E.valid(x)), 'an edited or finished save is refused (version, size, directions, grid, words, found, lines, hints)');
    ok(/E\.valid\(saved\)/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html), 'the page checks a save before reopening it, saves as it goes and ends through the core');
    ok(/C\.daily\('wordsearch', dailyDate\)\.rng/.test(html) && /DAILY = \{ ?n: 10, mode: 'diag' ?\}/.test(html), 'the daily puzzle is seeded by the day, 10×10 with diagonals');

    // the page
    ok(/C\.icon\('gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /C\.keyIs\(e, 'h'\)/.test(html) && /pointerdown/.test(html),
      'options behind a gear, a first-visit tutorial, touch drag and keys through C.keyIs');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['wd-win', 'wd-sharp', 'wd-daily'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /wd: 'wordsearch'/.test(core), 'the three awards exist once each and are unlocked');
    const awardLines = core.match(/\{ id: '[a-z0-9-]+'[^\n]*/g) || [];
    const dupTitles = [];
    ids.forEach((id) => {
      const line = awardLines.find((l) => l.indexOf("id: '" + id + "'") >= 0) || '';
      LOCALE_CODES.forEach((lc) => {
        const m = line.match(new RegExp('[ ,{]' + lc + ": '([^']+)'"));
        if (!m) { dupTitles.push(id + '/' + lc + ' missing'); return; }
        const same = awardLines.filter((l) => { const q = l.match(new RegExp('[ ,{]' + lc + ": '([^']+)'")); return q && q[1] === m[1]; });
        if (same.length !== 1) dupTitles.push(id + '/' + lc);
      });
    });
    ok(awardLines.length > 100 && !dupTitles.length, 'each Word Search award has its own title in every language (' + (dupTitles.join(', ') || 'none shared') + ')');
    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/\b(wd[A-Z][A-Za-z0-9]*):/g) || []).map((k) => k.slice(0, -1)) : []]; });
    const en = blocks.find((b) => b[0] === 'en')[1];
    ok(en.length > 30 && blocks.every((b) => b[1].length === en.length && en.every((k) => b[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'wordsearch');
    ok(!!gm && gm.people === 1 && gm.cat === 'puzzle' && list.filter((g) => g.id === 'wordsearch').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'Word Search is listed once, under puzzles, for one player, named in every language');
    const icon = fs.readFileSync(path.join(T.ROOT, 'www/games/wordsearch/icon.svg'), 'utf8');
    ok(!!gm && /^<svg[^>]*>\s*<rect width="96" height="96" rx="22" fill="#EFE4F0"\/>/.test(icon) && gm.soft === '#EFE4F0', 'the icon sits on the game\'s soft tint');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const hue = (x) => { const [r, g, b] = rgb(x), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
    const hd = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
    const near = list.filter((g) => g.id !== 'wordsearch').map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(near[1] >= 15 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && hd(hue(gm.color), 314) >= 15 && hd(hue(gm.color), 52) >= 15,
      'the accent differs from every other game by ΔE ≥ 15 (nearest ' + near[0] + ', ' + near[1].toFixed(1) + '), keeps white text at 4.5:1, stays clear of Chain Reaction and Ludo\'s hues and matches the page');
    ok(Date.now() - t0 < 3000, 'the Word Search tests finish in under 3 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testWordSearch };
};
