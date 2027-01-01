// A finished race names its result under the board, not the next turn (#1334).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testFinishedLine() {
    head('Snakes and Ladders, Ludo: the line under a finished board');
    for (const g of ['snakes', 'ludo']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      const fn = (html.match(/\n  function drawBar\(\) \{[\s\S]*?\n  \}/) || [''])[0];
      ok(fn, g + ': drawBar found');
      const draw = (mode, winner) => {
        const status = {}, frame = {};
        // Ludo names a team's winners through its own helpers (#2110): run the page's, not stubs
        const own = ['humanSeat', 'onSide', 'winnerText'].map((n) =>
          (html.match(new RegExp('\\n  function ' + n + '\\([^\\n]*\\}(?=\\n)|\\n  function ' + n + '\\([\\s\\S]*?\\n  \\}')) || [''])[0]).join('');
        vm.runInNewContext(own + fn + '\ndrawBar()', {
          E: { partner: () => -1 },
          status, die: { style: { setProperty(k, v) { frame[k] = v; } }, classList: { toggle() {} } }, drawDie() {},
          G: { done: true, mode, kinds: ['h', 'b'], msg: 'msg', phase: 'roll', players: 2, s: { turn: 1, winner, colours: [0, 1] } },
          isBot: () => false, pname: i => 'p' + i, C: { t: (k, v) => v ? k + ':' + v.n : k } });
        return { text: status.textContent, frame: frame['--pc'] };
      };
      const line = (mode, winner) => draw(mode, winner).text;
      ok(line('people', 0) === 'playerWon:p0', g + ': a shared game names the winner');
      ok(line('bots', 0) === 'won', g + ': a win against bots says so');
      ok(line('bots', 1) === 'playerWon:p1', g + ': a bot that wins is named, not just "you lost"');
      // play() moves the turn on even after the winning move
      ok(/-c0\)$/.test(draw('people', 0).frame), g + ': the die frame keeps the winner\'s colour, not the next player\'s');
    }
  }
  return { testFinishedLine };
};
