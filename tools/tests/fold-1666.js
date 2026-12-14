'use strict';
// #1666: after a high bid Shelem's turn line went under the fold of a 360x640 phone.
// #1667: on a phone held sideways Code Breaker's colours and Submit sat below it.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testFold1666() {
    head('Shelem turn line and sideways Code Breaker stay on screen');
    const read = (g) => fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const sh = read('shelem'), mm = read('mastermind');

    ok(/@media \(max-height: 700px\) \{\s*\.sh-wrap--ask \.sh-seat--top \{ flex-direction: row;/.test(sh),
      "while a bid is asked, the partner's name and bid share a line");

    const at = mm.indexOf('@container game (min-aspect-ratio: 3 / 2) and (max-height: 520px)');
    ok(at > 0, 'Code Breaker has a short and wide layout');
    const block = at > 0 ? mm.slice(at, mm.indexOf('\n  }', at)) : '';
    const rules = block.split('\n').map((l) => /^\s*(\.cb-wrap[^{]*?) \{ (.*) \}$/.exec(l)).filter(Boolean);
    ok(rules.length > 0, 'the short and wide layout has rules');
    ok(/\.cb-wrap \{[^}]*display: grid;[^}]*grid-template-areas: "board \." "board top" "board pal" "board acts" "board \.";/.test(block),
      'the board stands beside the level, the colours and Submit');
    // WebViews without container queries (79-104) need each rule written out again
    const missing = rules.filter((r) => mm.indexOf('.ch-nocq .ch-gamemain.ch-short.ch-wider ' + r[1] + ' { ' + r[2] + ' }') < 0);
    ok(rules.length > 0 && !missing.length, 'every rule has its twin without container queries: ' + missing.map((r) => r[1]).join(', '));
    ok(!/\.cb-(slot|color)\b[^{]*\{/.test(block), 'the slots and colours keep their 44px');
  }
  return { testFold1666 };
};
