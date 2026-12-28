'use strict';
// #1590: Crossword, our own puzzles and clues, one content file per language
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, vm, LOCALE_CODES } = T;
  // Every app language has puzzles. A new language with none yet is listed here (the page
  // then plays English), so the check below never passes a language by accident.
  const PENDING = [];
  const packOf = (l) => require(path.join(T.ROOT, 'tools/crossword-check.js')).pack(l);

  function testCrossword() {
    head('Crossword (#1590)');
    const t0 = Date.now();
    // a missing folder throws here, which stops the whole run instead of skipping the group
    const E = loadEngine('crossword', 'CrosswordEngineFactory');
    const DIR = path.join(T.ROOT, 'www/games/crossword');
    const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
    const core = T.awardCore();
    const pack = (l) => {
      const f = path.join(DIR, 'words', l + '.js');
      if (!fs.existsSync(f)) return null;
      const box = { self: {} };
      vm.runInNewContext(fs.readFileSync(f, 'utf8'), box);
      return (box.self.CROSSWORD_WORDS || {})[l] || null;
    };

    // cells: one letter, one Hindi syllable or one Chinese character; spelling variants folded
    const P0 = { fold: { 'ي': 'ی', 'ك': 'ک', 'آ': 'ا' } };
    ok(E.cells('هندوانه', P0).length === 7 && E.cells('آب‌میوه', P0).join('') === 'ابمیوه' && E.cells('كيك', P0).join('') === 'کیک',
      'Persian splits into letters, drops the half-space and folds ي ك آ to ی ک ا');
    ok(E.cells('लोमड़ी', { split: 'akshara' }).join('|') === 'लो|म|ड़ी' && E.cells('苹果', {}).length === 2 && E.cells("Rock-'n' roll", {}).join('') === 'rocknroll',
      'Hindi splits into syllables, Chinese into characters, and spaces, hyphens and apostrophes take no square');

    const have = LOCALE_CODES.filter((l) => fs.existsSync(path.join(DIR, 'words', l + '.js')));
    const list = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = list.find((g) => g.id === 'crossword');
    const haveConst = (html.match(/var HAVE = \[([^\]]*)\]/) || [])[1] || '';
    ok(have.length >= 2 && have.indexOf('fa') >= 0 && have.indexOf('en') >= 0 &&
      JSON.stringify(have.slice().sort()) === JSON.stringify(haveConst.match(/[a-z]+/g).sort()) &&
      !!gm && JSON.stringify(gm.files.slice().sort()) === JSON.stringify(have.map((l) => 'games/crossword/words/' + l + '.js').sort()),
      'the written languages (' + have.join(', ') + ') are the same in words/, the page\'s HAVE list and games.json files, so each is precached');
    ok(LOCALE_CODES.every((l) => (have.indexOf(l) >= 0) !== (PENDING.indexOf(l) >= 0)) && PENDING.length + have.length === LOCALE_CODES.length,
      'every app language has puzzles or is listed as pending (pending: ' + (PENDING.join(', ') || 'none') + ')');

    // each level is built once and shared; the checker goes first, so its per-level
    // time limit measures the real build
    const grids = new Map();
    const build = (v) => {
      const k = v.title + '|' + v.words.map((w) => w.answer).join('|');
      if (!grids.has(k)) grids.set(k, E.build(v));
      return grids.get(k);
    };
    // the command line itself runs on one language, below
    const checker = require(path.join(T.ROOT, 'tools/crossword-check.js'));
    const bad = have.map((l) => checker.check(Object.assign({}, E, { build }), l, false, { sets: ['levels'] })).reduce((a, r) => a.concat(r.errs || [r.missing]), []);
    ok(have.length && !bad.length, 'tools/crossword-check.js passes every written language' + (bad.length ? ': ' + bad.slice(0, 4).join('; ') : ''));

    // The key check: every level of every written language builds, and every crossing,
    // run and clue is right, checked by the engine and again here independently
    let levels = 0, words = 0;
    const errs = [];
    have.forEach((l) => {
      const P = pack(l);
      if (!P) { errs.push(l + ': does not set CROSSWORD_WORDS.' + l); return; }
      const lv = E.parse(P);
      if (lv.length < 12) errs.push(l + ': only ' + lv.length + ' levels');
      if (P.keys) {
        const keys = {};
        P.keys.forEach((r) => Array.from(r).forEach((c) => { keys[c] = 1; }));
        lv.forEach((v) => v.words.forEach((w) => w.cells.forEach((c) => { if (!keys[c]) errs.push(l + ': "' + w.answer + '" needs a key for ' + c); })));
      }
      lv.forEach((v, n) => {
        levels++; words += v.words.length;
        const L = build(v), tag = l + ' ' + (n + 1);
        E.validate(v, L, P).forEach((e) => errs.push(tag + ': ' + e));
        if (!L) return;
        if (v.words.length < 6 || L.w > 12 || L.h > 12) errs.push(tag + ': ' + v.words.length + ' words in ' + L.w + '×' + L.h);
        // independent: each entry's squares spell its answer, and a square shared by an
        // across and a down entry is the same cell in both
        const at = {};
        L.entries.forEach((e) => {
          e.cells.forEach((c, i) => {
            const k = e.dir === 'a' ? e.y * L.w + e.x + i : (e.y + i) * L.w + e.x;
            if (L.grid[k] !== c) errs.push(tag + ': "' + e.answer + '" square ' + i);
            if (at[k] !== undefined && at[k] !== c) errs.push(tag + ': crossing at ' + k);
            at[k] = c;
          });
          const clue = E.cells(e.clue, P).join('');
          if (!e.clue || clue.indexOf(e.cells.join('')) >= 0) errs.push(tag + ': the clue of "' + e.answer + '" holds the answer');
        });
        const crossings = L.entries.length > 1 && L.grid.filter((c, k) => c !== null && E.through(L, k).every((x) => x >= 0)).length;
        if (crossings < L.entries.length - 1) errs.push(tag + ': ' + crossings + ' crossings for ' + L.entries.length + ' words');
        // one level a language: every level twice took the group past its time budget
        if (!n && E.build(v).grid.join() !== L.grid.join()) errs.push(tag + ': builds differently twice');
      });
    });
    ok(levels >= 24 && !errs.length, 'every level of ' + have.join(', ') + ' builds into one grid where each crossing shares a letter, every run is a word and no clue holds its answer (' +
      levels + ' levels, ' + words + ' words' + (errs.length ? '; ' + errs.slice(0, 4).join('; ') : '') + ')');
    const faSrc = fs.readFileSync(path.join(DIR, 'words/fa.js'), 'utf8');
    ok(faSrc.length > 2000 && !/[يك]/.test(faSrc.replace(/fold:[^}]*\}/, '')), 'Persian content uses ی and ک, never the Arabic ي and ك');
    const sizes = have.map((l) => l + ' ' + (fs.statSync(path.join(DIR, 'words', l + '.js')).size / 1024).toFixed(1) + ' KB');
    // the hard set is a second set of puzzles in the same file, with its own budget of the same size
    ok(have.every((l) => {
      const hard = Buffer.byteLength((pack(l) || {}).hard || '');
      return hard < 24 * 1024 && fs.statSync(path.join(DIR, 'words', l + '.js')).size - hard < 24 * 1024;
    }), 'each set of puzzles stays small (' + sizes.join(', ') + ')');

    // play rules on a real level
    const P = pack('en'), L = E.build(E.parse(P)[0]);
    const fill = L.grid.map((c) => c || '');
    ok(E.solved(L, fill) && E.full(L, fill) && !E.wrong(L, fill).length, 'the answer grid counts as solved');
    const k = L.grid.findIndex((c) => c !== null), f2 = fill.slice();
    f2[k] = f2[k] === 'z' ? 'q' : 'z';
    ok(!E.solved(L, f2) && E.full(L, f2) && E.wrong(L, f2).join() === String(k), 'one wrong square is found and named');
    ok(E.stars(0) === 3 && E.stars(2) === 2 && E.stars(3) === 1, 'no hints gives three stars, one or two give two');
    const ch = E.choices(L, 0, 12);
    ok(L.entries[0].cells.every((c) => ch.indexOf(c) >= 0) && new Set(ch).size === ch.length && ch.length <= 12, 'the choice keyboard always holds the letters of the chosen word, once each');
    const good = { fill: L.grid.map(() => ''), rev: L.grid.map(() => 0), hints: 0, cur: 0 };
    const edit = (f) => { const x = JSON.parse(JSON.stringify(good)); f(x); return x; };
    ok(E.valid(good, L) && [edit((x) => { x.fill.pop(); }), edit((x) => { x.rev = null; }), edit((x) => { x.cur = 99; }), edit((x) => { x.hints = -1; }),
      edit((x) => { x.fill[L.grid.indexOf(null) >= 0 ? L.grid.indexOf(null) : 0] = L.grid.indexOf(null) >= 0 ? 'a' : 7; })].every((x) => !E.valid(x, L)),
      'an edited save is refused (size, reveals, entry, hints, a letter on a black square)');
    ok(/E\.valid\(saved, layout\(n\)\)/.test(html) && /saved\.fp === E\.fingerprint/.test(html) && /ctx\.autosave\(/.test(html) && /ctx\.finish\(/.test(html),
      'the page reopens a save only for the same level and words, saves as it goes and ends through the core');

    // the page
    ok(/var topRow = el\('div', \{ class: 'xw-top ch-above' \}, \[topEl, gear\]\)/.test(html) && !/ctx\.button\(\{ icon: 'gear'/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html) && /RTL\[LANG\] \? 'rtl' : 'ltr'/.test(html),
      'options behind a gear at the end of the row under the game bar, a first-visit tutorial, and right-to-left grids for Persian and Arabic');
    ok(!/localStorage|history\.(push|replace)State|https?:\/\/(?!www\.w3\.org)/.test(html), 'no direct storage, no history entries and no outside resources');
    const ids = ['xw-win', 'xw-clean', 'xw-all'];
    ok(ids.every((id) => html.indexOf("unlock('" + id + "')") > 0 && core.split("id: '" + id + "'").length === 2) && /xw: 'crossword'/.test(core), 'the three awards exist once each and are unlocked');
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
    ok(awardLines.length > 100 && !dupTitles.length, 'each Crossword award has its own title in every language (' + (dupTitles.join(', ') || 'none shared') + ')');
    const blocks = LOCALE_CODES.map((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{([\\s\\S]*?)\\n      \\}')); return [l, m ? (m[1].match(/\b(xw[A-Z][A-Za-z0-9]*):/g) || []).map((k) => k.slice(0, -1)) : []]; });
    const en = blocks.find((b) => b[0] === 'en')[1];
    ok(en.length > 30 && blocks.every((b) => b[1].length === en.length && en.every((k) => b[1].indexOf(k) >= 0)),
      'every string is in all ' + LOCALE_CODES.length + ' languages (' + en.length + ' keys)');
    ok(!!gm && gm.people === 1 && gm.cat === 'puzzle' && gm.daily === false && list.filter((g) => g.id === 'crossword').length === 1 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]),
      'Crossword is listed once, under puzzles, for one player, with no daily puzzle, named in every language');
    const icon = fs.readFileSync(path.join(DIR, 'icon.svg'), 'utf8');
    ok(!!gm && new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const near = (cat) => list.filter((g) => g.id !== 'crossword' && (cat ? g.cat === 'puzzle' : g.cat !== 'puzzle')).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const np = near(true), no = near(false);
    ok(np[1] >= 15 && no[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0,
      'the accent differs from the other puzzles by ΔE ≥ 15 (nearest ' + np[0] + ', ' + np[1].toFixed(1) + ') and the rest by ≥ 8 (nearest ' + no[0] + ', ' + no[1].toFixed(1) + '), keeps white text at 4.5:1 and matches the page');
    const run = T.spawnSync(process.execPath, [path.join(T.ROOT, 'tools/crossword-check.js'), 'en'], { encoding: 'utf8' });
    ok(run.status === 0 && /^en: \d+ levels, .* ok$/m.test(run.stdout), 'and runs from the command line (' + run.stdout.trim() + ')');
    // #1650 hunt: the core has no plurals, so a count before a noun read "1 squares are not right yet".
    const wrong = [...html.matchAll(/xwWrong: '([^']*)'/g)].map((m) => m[1]);
    const counted = wrong.filter((w) => !/[:：] \{n\}$/.test(w) && !/(خانه|格|Неверных)/.test(w));
    ok(wrong.length === LOCALE_CODES.length && !counted.length, 'the wrong-squares line reads right for a count of one in every language (' + counted.join(' | ') + ')');
    ok(Date.now() - t0 < 6000, 'the Crossword tests finish in under 6 s (' + (Date.now() - t0) + ' ms)');
  }
  // #1981: the hard sets are their own group, so twice the grids does not eat the time
  // limit of the group above
  function testCrosswordHard() {
    head('Crossword hard puzzles (#1981)');
    const t0 = Date.now();
    const E = loadEngine('crossword', 'CrosswordEngineFactory');
    const checker = require(path.join(T.ROOT, 'tools/crossword-check.js'));
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/crossword/index.html'), 'utf8');
    const withHard = LOCALE_CODES.filter((l) => (packOf(l) || {}).hard !== undefined);
    ok(withHard.indexOf('en') >= 0, 'English has a hard set (languages with one: ' + withHard.join(', ') + ')');
    const res = withHard.map((l) => checker.check(E, l, false, { sets: ['hard'] }));
    const errs = res.reduce((a, r) => a.concat(r.errs), []);
    ok(withHard.length && res.every((r) => r.hard === 16) && !errs.length, 'every hard set has 16 puzzles that build, fit the keyboard, keep the answer out of the clue and repeat no answer (' +
      res.reduce((a, r) => a + r.words, 0) + ' words' + (errs.length ? '; ' + errs.slice(0, 4).join('; ') : '') + ')');
    // the rules must bite: a repeated answer and a clue that gives its answer away
    const bad = { levels: '## A\nlemon | Sour\n', hard: '## B\nlemon | Yellow\nmelon | A melon is one\n' };
    const got = checker.check(E, 'xx', false, { pack: bad, sets: ['hard'] }).errs.join('\n');
    ok(/"lemon" is already in the normal set/.test(got) && /clue of "melon" gives the answer away/.test(got), 'and the check refuses a normal answer used again or a clue that holds its answer');
    ok(E.parse(bad).length === 1 && E.parse(bad)[0].title === 'A' && E.parse(bad, 'hard')[0].title === 'B' && E.parse({ levels: '' }, 'hard').length === 0,
      'the normal set stays what the page read before; the hard set is read only when asked for');
    ok(/if \(HARD\.length\) body\.unshift/.test(html) && /prefs\.hard = v === 'hard'; ctx\.store\.set\('prefs', prefs\)/.test(html) && /if \(S\.hard\) o\.hard = true;/.test(html),
      'the puzzle list offers the choice only with a hard set, remembers it, and marks only a hard save');
    ok(Date.now() - t0 < 8000, 'the hard Crossword tests finish in under 8 s (' + (Date.now() - t0) + ' ms)');
  }
  return { testCrossword, testCrosswordHard };
};
