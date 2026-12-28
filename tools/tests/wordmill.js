// Word Mill (#1982): the phrases of every language, the rules, the replayed save, the bots, the page.
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('wordmill', 'WordMillEngineFactory');
  const DIR = path.join(ROOT, 'www/games/wordmill');

  const packs = {};
  function pack(lang) {
    if (!packs[lang]) {
      const self = {};
      vm.runInNewContext(fs.readFileSync(path.join(DIR, 'words', lang + '.js'), 'utf8'), { self });
      packs[lang] = E.parse(lang, self.WORDMILL_PHRASES[lang]);
    }
    return packs[lang];
  }
  // a pack of one's own, so the rules are checked against phrases written here
  const TINY = () => E.parse('en', '## food\nhot tea\n## home\nred door\n## nature\ncalm sea');
  const game = (texts, seed) => E.newGame(TINY(), 2, texts || ['hot tea'], seed || 1);
  // puts the mill on a blade as if it had been turned there
  const at = (s, value) => { s.blade = E.BLADES.indexOf(value); s.phase = 'letter'; return s; };
  // a seed whose first turn stops on the blade
  function seedFor(value) {
    for (let seed = 1; seed < 500; seed++) {
      const s = game(null, seed);
      E.apply(s, 'w');
      if (E.BLADES[s.blade] === value) return seed;
    }
    return -1;
  }

  function play(lang, players, levels, rounds, seed) {
    const p = pack(lang), rnd = rng(seed + 7);
    const s = E.newGame(p, players, E.pick(p, rounds, [], rnd), seed);
    let n = 0, bad = null;
    while (s.phase !== 'over' && n < 3000) {
      const before = s.total.slice(), a = E.botAction(s, levels[s.turn], rnd);
      if (!E.apply(s, a)) { bad = 'illegal ' + JSON.stringify(a) + ' in ' + s.phase; break; }
      if (s.total.some((x, i) => x < before[i])) { bad = 'points were taken away'; break; }
      n++;
    }
    return { s, n, bad };
  }

  return {
    testWordmillPhrases: () => {
      head('wordmill: sixty phrases in every language');
      ok(E.LANGS.join() === LOCALE_CODES.join(), 'a set for every language of the app');
      LOCALE_CODES.forEach((l) => {
        const p = pack(l), texts = p.list.map((x) => x.text);
        const each = E.CATS.map((c) => p.list.filter((x) => x.cat === c).length);
        ok(p.list.length === 60 && each.every((n) => n === 12), l + ': five themes of twelve (' + each + ')');
        ok(new Set(texts).size === 60 && new Set(p.list.map((x) => x.keys.join(''))).size === 60, l + ': no phrase twice');
        const long = p.list.filter((x) => x.keys.length < 7 || x.keys.length > 25 || x.words.some((w) => w.length > 13));
        ok(!long.length, l + ': every phrase fits the board ' + long.map((x) => x.text));
        // a box no key can open would never be finished
        const stray = [];
        p.list.forEach((x) => x.words.forEach((w) => w.forEach((b) => { if (!b.k && b.c !== '-') stray.push(b.c + ' in ' + x.text); })));
        ok(!stray.length, l + ': every box has a key ' + stray);
        const flat = E.KB[l].join('');
        ok(new Set(Array.from(flat)).size === Array.from(flat).length, l + ': no key twice');
      });
      ok(pack('zh').list.every((x) => /^[\u4e00-\u9fff]+$/.test(x.alt) && Array.from(x.alt).length === x.words.length), 'a pinyin word for each Chinese character');
    },

    testWordmillScripts: () => {
      head('wordmill: what a box is in each script');
      const one = (l, t) => E.boxes(l, t).map((w) => w.map((b) => b.k + '/' + b.c + '/' + b.m).join(' ')).join(' | ');
      ok(one('fr', 'thé glacé') === 't/T/ h/H/ e/É/ | g/G/ l/L/ a/A/ c/C/ e/É/', 'accents fold to their key and show when open');
      ok(one('fa', 'آش') === 'ا/آ/ ش/ش/' && E.boxes('fa', 'می\u200cروم')[0].length === 5, 'Persian: آ is under ا, the half-space is no box');
      ok(one('hi', 'गरम चाय') === 'ग/ग/ र/र/ म/म/ | च/चा/ा य/य/', 'Hindi: the vowel sign is given, the consonant is asked');
      ok(E.boxes('hi', 'पेड़')[0][1].m === '', 'Hindi: the dot that changes a letter is not given away');
      ok(E.boxes('pt', 'a-b')[0][1].k === '', 'a hyphen is given');
    },

    testWordmillRules: () => {
      head('wordmill: letters, breeze, calm, saying the phrase');
      let s = at(game(), 50);
      ok(E.apply(s, ['l', 't']) && s.total[0] === 100 && s.turn === 0 && s.phase === 'spin', 'two T at 50 pay 100 and the turn stays');
      at(s, 50);
      ok(E.apply(s, ['l', 'e']) && s.total[0] === 100 + E.VOWEL, 'a vowel pays ' + E.VOWEL + ' whatever the blade');
      at(s, 50);
      ok(!E.apply(s, ['l', 't']) && !E.apply(s, ['l', '?']) && !E.apply(s, 'w'), 'a used letter, a non-letter and a second turn are refused');
      ok(E.apply(s, ['l', 'z']) && s.turn === 1 && s.total[0] === 110, 'a miss passes the turn and costs nothing');
      at(s, 20); E.apply(s, ['l', 'h']); at(s, 20); E.apply(s, ['l', 'o']); at(s, 20); E.apply(s, ['l', 'a']);
      ok(s.phase === 'over' && s.total[1] === 20 + 10 + 10 + E.LAST && s.solved[1] === 1, 'the last letter ends the phrase with its bonus');

      s = game();
      ok(!E.apply(s, ['s', 'hot']) && s.turn === 0, 'half a phrase cannot be said');
      ok(E.apply(s, ['s', 'hottee']) && s.turn === 1 && s.total.join() === '0,0', 'a wrong phrase passes the turn and costs nothing');
      ok(E.apply(s, ['s', 'hottea']) && s.total[1] === E.SOLVE + 6 * E.EARLY, 'the phrase pays more for boxes still shut');

      const calm = seedFor('calm'), breeze = seedFor('breeze');
      ok(calm > 0 && breeze > 0, 'both special blades come up');
      s = game(null, calm); E.apply(s, 'w');
      ok(s.turn === 1 && s.phase === 'spin' && s.total.join() === '0,0', 'calm air passes the turn');
      s = game(null, breeze); E.apply(s, 'w');
      ok(s.turn === 0 && s.phase === 'spin' && E.hidden(s) < 6 && s.total[0] >= E.VOWEL, 'a breeze opens a letter and the turn stays');

      s = game(['hot tea', 'red door', 'calm sea']);
      E.apply(s, ['s', 'hottea']);
      ok(s.phase === 'next' && !E.apply(s, 'w') && E.apply(s, 'n') && s.round === 1 && s.turn === 1 && E.hidden(s) === 7, 'the next phrase starts shut, with the next player');
      s.total = [40, 40]; ok(E.winner(s) === -1, 'level points are a draw');
      s.total = [40, 50]; ok(E.winner(s) === 1, 'more points win');
      const stops = new Set();
      for (let seed = 1; seed < 400; seed++) { const g = game(null, seed); E.apply(g, 'w'); stops.add(g.blade); }
      ok(stops.size === E.BLADES.length, 'every blade can stop on top');
    },

    testWordmillPick: () => {
      head('wordmill: which phrases come up');
      const p = pack('en'), rnd = rng(3), seen = E.pick(p, 5, [], rnd);
      ok(new Set(seen).size === 5 && new Set(seen.map((t) => p.by[t].cat)).size === 5, 'five phrases, five themes');
      let again = 0, old = seen.slice();
      for (let i = 0; i < 5; i++) { const n = E.pick(p, 5, old, rnd); again += n.filter((t) => old.indexOf(t) >= 0).length; old = old.concat(n); }
      ok(again === 0, 'none returns while others are unseen');
    },

    testWordmillSave: () => {
      head('wordmill: a save replays the same game');
      const r = play('en', 3, ['hard', 'easy', 'medium'], 3, 21), p = pack('en');
      const half = r.s.acts.slice(0, Math.floor(r.s.acts.length / 2));
      const back = E.replay(p, 3, r.s.texts, 21, JSON.parse(JSON.stringify(r.s.acts)));
      ok(back && back.phase === 'over' && back.total.join() === r.s.total.join() && back.solved.join() === r.s.solved.join(), 'the whole game replays');
      ok(half.length > 5 && E.replay(p, 3, r.s.texts, 21, half).phase !== 'over', 'half of it is half a game');
      ok(E.replay(p, 3, r.s.texts, 21, [['l', 'a']]) === null && E.replay(p, 3, r.s.texts, 21, 'x') === null, 'impossible actions are refused');
      ok(E.replay(p, 3, ['no such phrase'], 21, []) === null && E.replay(p, 4, r.s.texts, 21, []) === null && E.replay(p, 2, ['toString'], 21, []) === null, 'bad settings are refused');
    },

    testWordmillBots: () => {
      head('wordmill: bots finish games by the rules');
      let done = 0, acts = 0, count = 0;
      LOCALE_CODES.forEach((l, i) => [2, 3].forEach((players) => {
        const r = play(l, players, ['easy', 'medium', 'hard'], E.ROUNDS[i % 3], 40 + i);
        count++; acts += r.n;
        if (!r.bad && r.s.phase === 'over' && r.s.solved.reduce((a, b) => a + b, 0) === r.s.texts.length) done++;
        else ok(false, l + ': ' + (r.bad || r.s.phase));
      }));
      ok(count === LOCALE_CODES.length * 2 && done === count, done + ' of ' + count + ' games finished (' + Math.round(acts / count) + ' actions on average)');
      const beats = (a, b) => {
        let w = 0;
        for (let i = 0; i < 80; i++) {
          const r = play('en', 2, i % 2 ? [b, a] : [a, b], 3, 300 + i);
          if (E.winner(r.s) === i % 2) w++;
        }
        return w;
      };
      const m = beats('medium', 'easy'), h = beats('hard', 'medium');
      ok(m > 48, 'medium beats easy (' + m + '/80)');
      ok(h > 48, 'hard beats medium (' + h + '/80)');
      // the bot works from what is on the table: with nothing open it cannot name the phrase
      const s = game(['calm sea']);
      ok(['easy', 'medium', 'hard'].every((l) => E.botAction(s, l, rng(1)) === 'w'), 'a bot never says a phrase that is all shut');
      const p = pack('en'), q = E.newGame(p, 2, [p.list[0].text], 1);
      ok(E.fits(q).indexOf(p.list[0]) >= 0 && E.fits(q).every((x) => x.cat === p.list[0].cat), 'its candidates come from the theme and the boxes');
    },

    testWordmillPage: () => {
      head('wordmill: page, listing and awards');
      const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
      const gm = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.find((g) => g.id === 'wordmill');
      ok(gm && gm.cat === 'puzzle' && gm.people === 3 && gm.path === 'games/wordmill/index.html', 'listed as a puzzle for three');
      ok(gm.files.join() === LOCALE_CODES.map((l) => 'games/wordmill/words/' + l + '.js').join(), 'the phrase files are listed for offline use');
      ok(LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'named in every language, page and list alike');
      ok(html.indexOf("var ACCENT = '" + gm.color + "'") > 0, 'the page draws the listed accent');
      // The violets are crowded: three earlier shades each broke another game's own colour check.
      const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
      const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      const lab = (x) => {
        const [r, g, b] = rgb(x).map(lin), t = (v) => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
        const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
        return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
      };
      const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
      const others = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games.filter((g) => g.id !== 'wordmill');
      const guards = new Set(require('../accent-exclusions').ACCENT_GUARDS);
      const near = (list) => list.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
      const close = near(others.filter((g) => g.cat === gm.cat || guards.has(g.id))), any = near(others);
      ok(others.length > 100 && guards.size > 15 && close[1] >= 15 && any[1] >= 8, 'the accent is ΔE 15 from the puzzles and the games that ask it (nearest ' + close[0] + ', ' + close[1].toFixed(1) + '), 8 from the rest (nearest ' + any[0] + ', ' + any[1].toFixed(1) + ')');
      const lum = rgb(gm.color).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
      ok(1.05 / (lum + 0.05) >= 4.5, 'white text on the accent keeps 4.5:1');
      ok(fs.readFileSync(path.join(DIR, 'icon.svg'), 'utf8').indexOf('fill="' + gm.soft + '"') > 0, 'the icon sits on the soft colour');
      const used = Array.from(new Set((html.match(/C\.t\('(wm\w+)'/g) || []).map((m) => m.slice(5, -1))));
      ok(used.length > 45, used.length + ' game strings are used');
      const missing = used.filter((k) => html.split('\n        ' + k + ': ').length - 1 !== LOCALE_CODES.length);
      ok(!missing.length, 'every used string is defined once per language ' + missing.join(' '));
      // Restart opened the options without pausing, and the bots played on behind them.
      const opens = html.split('function settings()').map((x) => x.match(/\bsettings\b(?=\)| \})/g) || []).reduce((n, x) => n + x.length, 0);
      const paused = (html.match(/C\.ui\.asReading\(settings\)/g) || []).length;
      ok(paused === 3 && opens === paused, 'the badge, the gear and restart all pause the bots while the options are open (' + paused + ' of ' + opens + ')');
      // The last letter pays extra, and nothing told the players so.
      ['wmRules', 'wmD2'].forEach((k) => {
        const lines = html.split('\n        ' + k + ': ').slice(1).map((x) => x.split('\n')[0]);
        ok(lines.length === LOCALE_CODES.length && lines.every((x) => x.indexOf('{l}') > 0), k + ' tells of the last-letter bonus in every language');
        ok(new RegExp("C\\.t\\('" + k + "', \\{[^}]*\\bl: C\\.num\\(E\\.LAST\\)").test(html), k + ' takes the bonus from the engine');
      });
      ok(/ctx\.autosave\(/.test(html) && /ctx\.loadSave\(\)/.test(html) && /ctx\.tutorialIfNew\(TUT\)/.test(html), 'saves, resumes and teaches');
      ok(!/\b(goBtn|noBtn|delBtn)\.hidden\b/.test(html) && /\.wm-off \{ visibility: hidden; \}/.test(html), 'an idle button keeps its room, so nothing moves under a finger');
      const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
      const rows = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8').split('\n');
      ['wm-win', 'wm-early', 'wm-hard'].forEach((id) => {
        ok(core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0, id + ' is listed and can be earned');
        const row = rows.find((x) => x.indexOf("id: '" + id + "'") > 0) || '';
        ok(LOCALE_CODES.every((l) => row.indexOf(' ' + l + ": '") > 0 && row.indexOf(' d' + l + ": '") > 0), id + ' is told in every language');
      });
      ok(core.indexOf("wm: 'wordmill'") > 0, 'the award prefix maps to the game');
    }
  };
};
