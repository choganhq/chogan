'use strict';
// With several people on one phone and no profile name, "You" points at nobody (#1328).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const GAMES = {
    backgammon: [1, m => ({ S: { mode: m } }), '2p', 'ai'], checkers: [1, m => ({ S: { mode: m } }), '2p', 'ai'],
    mancala: [0, m => ({ S: { mode: m } }), '2p', 'ai'], reversi: [1, m => ({ S: { mode: m } }), '2p', 'ai'],
    eightball: [0, m => ({ F: { mode: m } }), '2p', 'ai'], snooker: [0, m => ({ F: { mode: m } }), '2p', 'ai'],
    chain: [1, m => ({ G: { mode: m, players: 2 } }), 'people', 'bots'], bowling: [0, m => ({ G: { mode: m } }), 'people', 'bot'],
    darts: [0, m => ({ G: { mode: m } }), 'people', 'bot'], ludo: [0, m => ({ G: { mode: m, players: 2, kinds: m === 'people' ? ['h', 'h'] : ['h', 'b'] } }), 'people', 'bots'],
    snakes: [0, m => ({ G: { mode: m, players: 2 } }), 'people', 'bots'], goose: [0, n => ({ humans: () => n }), 2, 1]
  };
  function label(src, game, mode, profile) {
    const [seat, state] = GAMES[game];
    const fn = (src.match(/\n  function pname\([a-z]+\) \{[\s\S]*?\n  \}/) || [''])[0];
    if (!fn) return null;
    const C = { state: { profile: { name: profile } }, num: String, players: { name: () => '' }, t: k => k };
    // Ludo's pname counts people among themselves (#2110) with these; the other games have none
    const own = ['isBot', 'countOf', 'rankOf'].map(n => (src.match(new RegExp('\\n  function ' + n + '\\([^\\n]*\\}(?=\\n)')) || [''])[0]).join('');
    return vm.runInNewContext(own + fn + '\npname(' + seat + ')', Object.assign({ C }, state(mode)));
  }
  function testSeatOne() {
    head('Seat one is not "You" when several people share the phone');
    for (const game of Object.keys(GAMES)) {
      const src = fs.readFileSync(path.join(ROOT, 'www/games', game, 'index.html'), 'utf8');
      const [, , many, solo] = GAMES[game];
      const shared = label(src, game, many, '');
      ok(shared === 'seatOne' || shared === 'playerN', game + ': shared phone says player one, got ' + shared);
      ok(label(src, game, solo, '') === 'you', game + ': against a bot it is still "you"');
      ok(label(src, game, many, 'Sara') === 'Sara', game + ': the profile name wins');
    }
    const page = g => fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
    for (const g of ['bowling', 'darts', 'goose', 'ludo', 'snakes']) {
        // Ludo's one person can sit on any colour (#2110), so it asks "not a bot" rather than "seat one"
        const first = g === 'ludo' ? '!isBot\\(G\\.s\\.turn\\)' : 'G\\.s\\.turn === 0';
        ok(new RegExp(first + " && !\\([^?]+\\) \\? C\\.t\\('yourTurn'\\)").test(page(g)), g + ': "Your turn" is not said on a shared phone');
    }
    const starts = (page('backgammon').match(/\n  function startsTitle\(i\) \{[\s\S]*?\n  \}/) || [''])[0];
    const say = mode => starts && vm.runInNewContext(starts + '\nstartsTitle(1)', {
      S: { mode: mode }, pname: () => 'p1', C: { state: { profile: { name: '' } }, t: k => k } });
    ok(say('2p') === 'starts' && say('ai') === 'youStart', 'backgammon: "You start" is only said against the computer');
    for (const [g, re] of [['chain', /lines: \(vsBots \? \[\{ label: C\.t\('movesLabel'\)/], ['ludo', /lines: vsBots \? \[/],
      ['snakes', /lines: vsBots \? \[/], ['goose', /lines: solo \? \[/], ['darts', /var lines = G\.mode === 'people' \? \[\]/]]) {
      ok(re.test(page(g)), g + ': the result window drops seat one\'s own counters on a shared phone');
    }
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    ok((core.match(/\n\s+seatOne: '[^']+',/g) || []).length === 14, 'the core names player one in all 14 languages');
  }
  return { testSeatOne };
};
