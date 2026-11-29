// A finished race names its result under the board, not the next turn (#1334).
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testFinishedLine() {
    head('Snakes and Ladders, Ludo: the line under a finished board');
    for (const g of ['snakes', 'ludo']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      const fn = (html.match(/\n  function drawBar\(\) \{[\s\S]*?\n  \}/) || [''])[0];
      ok(fn, g + ': drawBar found');
      const line = (mode, winner) => {
        const status = {};
        vm.runInNewContext(fn + '\ndrawBar()', {
          status, die: { style: { setProperty() {} }, classList: { toggle() {} } }, drawDie() {},
          G: { done: true, mode, msg: 'msg', phase: 'roll', players: 2, s: { turn: 1, winner, colours: [0, 1] } },
          isBot: () => false, pname: i => 'p' + i, C: { t: (k, v) => v ? k + ':' + v.n : k } });
        return status.textContent;
      };
      ok(line('people', 0) === 'playerWon:p0', g + ': a shared game names the winner');
      ok(line('bots', 0) === 'won' && line('bots', 1) === 'lost', g + ': against bots it says won or lost');
    }
  }
  return { testFinishedLine };
};
