'use strict';
// #1542: with "Show errors" off, a wrong digit still played the error buzz and shook the cell,
// which gave the mistake away.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testSudokuSilentErrors() {
    head('Sudoku: a wrong digit is silent when Show errors is off (#1542)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/sudoku/index.html'), 'utf8');
    const at = html.indexOf('if (v !== S.solution[selected]) {');
    const end = html.indexOf('dropPeerNotes(selected, v);', at);
    ok(at > 0 && end > at, 'the digit placement branch is found');
    if (!(at > 0 && end > at)) return;
    const body = html.slice(at, end);
    ok(/if \(prefs\.showErrors\) \{[^}]*C\.feedback\('bad'\)[^}]*C\.ui\.shake/.test(body),
      'the error buzz and the shake only run when Show errors is on');
    ok(!/^\s*C\.feedback\('bad'\);/m.test(body), 'no unconditional error buzz is left in the branch');
    ok(/else C\.feedback\('place'\)/.test(body), 'with Show errors off the digit sounds like a normal placement');
  }
  return { testSudokuSilentErrors };
};
