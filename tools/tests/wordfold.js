'use strict';
// Word Fold (#2080): the folding rules, and every level of every words file solved with the
// shipped engine, so a puzzle nobody can finish shows up here and not on a phone.
const checker = require('../wordfold-check.js');

module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const DIR = path.join(ROOT, 'www', 'games', 'wordfold');

  function testWordFold() {
    head('Word Fold: rules');
    const E = loadEngine('wordfold', 'WordFoldEngineFactory');
    const pack = { fold: { 'é': 'e' }, words: 'cat sun moon cup on dog', levels: '' };
    const words = E.parse(pack).words, row = (s) => Array.from(s).map((ch, id) => ({ id, ch, w: 0 }));
    ok(words.cat === 1 && !words.on, 'words shorter than three letters are left out of the list');
    ok(E.key('É-t é', pack) === 'ete', 'accents fold and spaces and hyphens get no tile');
    ok(E.refuse(row('mocupon'), 2, 4, words) === '', 'a listed word may be folded');
    ok(E.refuse(row('mocupon'), 5, 6, words) === 'short' && E.refuse(row('mocupon'), 1, 3, words) === 'unknown' && E.refuse(row('cat'), 0, 2, words) === 'all',
      'two letters, an unlisted word and the whole row are refused, each with its reason');
    ok(E.textOf(E.fold(row('mocupon'), 2, 4)) === 'moon', 'the gap closes');
    ok(JSON.stringify(E.solve(row('mocupon'), 'moon', words)) === '[[2,4]]', 'solve finds the fold');
    ok(E.solve(row('mocapon'), 'moon', words) === null && E.solve(row('moon'), 'moon', words).length === 0, 'null when it cannot be reached, nothing to do when it is there');
    ok(E.options(row('xyz'), words).length === 0, 'a row with no word in it has no move');
    ok(E.stars(0) === 3 && E.stars(1) === 2 && E.stars(2) === 2 && E.stars(3) === 1, 'stars by hints');
    const g1 = E.grid(14, 358, 260), g2 = E.grid(14, 900, 300);
    ok(g1.s * g1.cols <= 358 && g1.s * g1.rows <= 260 && g1.cols * g1.rows >= 14 && g1.s >= 44, 'fourteen letters fit a phone with tiles a finger can hit (' + g1.s + ')');
    ok(g2.rows === 1, 'and stay on one row where there is room');

    head('Word Fold: the words files');
    const page = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
    const have = (page.match(/var HAVE = \[([\s\S]*?)\];/) || ['', ''])[1].match(/[a-z]{2}/g) || [];
    const files = checker.langs();
    ok(have.length >= 2 && have.indexOf('fa') >= 0 && have.indexOf('en') >= 0, 'Persian and English have their own puzzles (' + have.join(' ') + ')');
    ok(have.slice().sort().join() === files.join(), 'every words file is in HAVE and the other way round (' + files.join(' ') + ')');
    ok(have.every((l) => LOCALE_CODES.indexOf(l) >= 0), 'only languages of the app');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www', 'games.json'), 'utf8')).games, meta = games.find((g) => g.id === 'wordfold');
    ok(!!meta && meta.files.slice().sort().join() === files.map((l) => 'games/wordfold/words/' + l + '.js').join(), 'games.json keeps each of them for offline play');
    files.forEach((lang) => {
      const r = checker.check(E, lang);
      ok(!r.errs.length && r.count >= 24, lang + ': ' + r.count + ' levels, all solvable, ' + r.size + ' words' + (r.errs.length ? ' — ' + r.errs.slice(0, 5).join('; ') : ''));
    });

    head('Word Fold: the checker can fail');
    const en = checker.pack('en');
    const broken = (from, to) => checker.check(E, 'en', false, Object.assign({}, en, { levels: en.levels.replace(from, to) })).errs.join('\n');
    const line = en.levels.split('\n').find((l) => l.indexOf('|') > 0), f = line.split('|').map((s) => s.trim());
    ok(/cannot be solved/.test(broken(line, [f[0], 'quiz', f[2], f[3]].join(' | '))), 'an answer the letters cannot leave is caught');
    ok(/same letters/.test(broken(line, line + '\n' + line)), 'a level written twice is caught');
    ok(/exactly one ___/.test(broken(line, [f[0], f[1], f[2], 'No gap here.'].join(' | '))), 'a sentence without its gap is caught');
    ok(/says the answer/.test(broken(line, [f[0], f[1], f[2], 'My ' + f[1] + ' is a ___.'].join(' | '))), 'a sentence that gives the answer away is caught');
    ok(/no prop/.test(broken(line, [f[0], f[1], 'happy zeppelin', f[3]].join(' | '))), 'a prop nobody drew is caught');
    ok(/levels line/.test(broken(line, 'one | two')), 'a line that is not a level is caught');

    head('Word Fold: saves and the page');
    const lv = E.parse(en).levels.easy[0], ts = E.tiles(lv, en), w = E.parse(en).words, way = E.solve(ts, lv.key, w);
    ok(E.replay(lv, en, w, way.slice(0, 1)).length === 2, 'a save replays its folds');
    ok(E.replay(lv, en, w, way) === null && E.replay(lv, en, w, [[0, 1]]) === null && E.replay(lv, en, w, [[0, 99]]) === null && E.replay(lv, en, w, 'x') === null,
      'a finished, refused or broken save is thrown away');
    // a bot that only makes shortest-way folds wins every English level by the page's own rules
    const all = [].concat.apply([], E.DIFFS.map((d) => E.parse(en).levels[d]));
    ok(all.every((l) => { let now = E.tiles(l, en); for (const [a, b] of E.solve(now, l.key, w)) { if (E.refuse(now, a, b, w)) return false; now = E.fold(now, a, b); } return E.textOf(now) === l.key; }),
      'the solver only makes folds a player may make');
    ok(new Set(all.map(E.fingerprint)).size === all.length, 'every level has its own fingerprint');
    const names = (block) => ((page.match(new RegExp('var ' + block + ' = \\{([\\s\\S]*?)\\n  \\};')) || ['', ''])[1].match(/^ {4}([a-z]+):/gm) || []).map((s) => s.trim().slice(0, -1)).sort().join();
    ok(names('FACE') === E.POSES.slice().sort().join() && names('PROP') === E.PROPS.slice().sort().join(), 'the page draws every pose and prop a level may ask for');
    ok(/HAVE\.indexOf\(C\.state\.settings\.lang\) >= 0 \? C\.state\.settings\.lang : 'en'/.test(page), 'a language without its own file plays the English puzzles');
    ['wfd-win', 'wfd-hard', 'wfd-all'].forEach((id) => ok(page.indexOf("unlock('" + id + "')") > 0, id + ' is given by the page'));
    // a reload, another puzzle or coming back must not lose the reward or forget a hint
    ok(/ctx\.finish\(\{[\s\S]{0,200}wait:/.test(page) && !/setTimeout\(function \(\) \{\s*ctx\.finish/.test(page), 'the win is recorded at once, only its dialog waits (#1986)');
    ok(/S\.hints\+\+;[^\n]*setUsed\(L, S\.hints\)/.test(page) && /Math\.max\(hints, usedHints\(L\)\)/.test(page) && /setUsed\(L, 0\)/.test(page), 'hints are remembered for each puzzle until it is solved');
  }

  return { testWordFold };
};
