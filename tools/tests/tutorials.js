'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  const CODES = ['fa', 'en', 'zh', 'de', 'es', 'pl', 'fr', 'ar', 'hi', 'ru', 'pt', 'it', 'el', 'ca'];

  // #1060: Go's tutorial began with liberties and captures and never said how a stone is
  // placed, which is what a first-time player was stuck on. It now opens with that step.
  function testGoTutorialStart() {
    head('Go tutorial starts with placing a stone (#1060)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/go/index.html'), 'utf8');
    ok((html.match(/tutTitle0: '[^']+', tutText0: '[^']+'/g) || []).length === CODES.length, 'the first card exists in every language');
    ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), 'it is the first card shown');
  }
  // #1060 round 2: these four tutorials explained goals and rules but not what the very
  // first tap or move looks like; each now opens with a card for it.
  function testFirstMoveTutorials() {
    head('Dicelands, Push Out, Corridor, Territories tutorials start with the first move (#1060)');
    for (const g of ['dicelands', 'pushout', 'corridor', 'territories']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '[^']+', tutText0: '[^']+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 3: Apiary, Shogi and Hillside explained pieces and goals, but not the
  // tap-a-piece-then-a-marked-cell flow a first-time player needs before anything else.
  function testFirstMoveTutorialsRound3() {
    head('Apiary, Shogi, Hillside tutorials start with the first move (#1060)');
    for (const g of ['apiary', 'shogi', 'hillside']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '[^']+', tutText0: '[^']+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 4: Backgammon, Senet and Fourfold opened on rules, not on the first action.
  function testFirstMoveTutorialsRound4() {
    head('Backgammon, Senet, Fourfold tutorials start with the first move (#1060)');
    for (const g of ['backgammon', 'senet', 'fourfold']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '[^']+', tutText0: '[^']+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 5: Hokm, Shelem and Nonogram opened on teams, bidding and what the numbers
  // mean; none of them said what to tap first.
  function testFirstMoveTutorialsRound5() {
    head('Hokm, Shelem, Nonogram tutorials start with the first move (#1060)');
    for (const g of ['hokm', 'shelem', 'nonogram']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 6: Dominoes, Pasur and Crazy Eights gave the matching rule first and never
  // said what to tap. Crazy Eights swaps its eights card for the Iranian one by index, so an
  // added first card must move that index too, or the new card is the one overwritten.
  function testFirstMoveTutorialsRound6() {
    head('Dominoes, Pasur, Crazy Eights tutorials start with the first move (#1060)');
    for (const g of ['dominoes', 'pasur', 'crazyeights']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
    const ce = fs.readFileSync(path.join(ROOT, 'www/games/crazyeights/index.html'), 'utf8');
    const at = ce.match(/if \(iranNow\(\)\) t\[(\d+)\] =/);
    const cards = (ce.match(/var TUT = \[([\s\S]*?)\n  \];/) || ['', ''])[1].match(/C\.t\('tutTitle\d'\)/g) || [];
    ok(!!at && cards[Number(at[1])] === "C.t('tutTitle2')", 'crazyeights: the Iranian card replaces the eights card, not another');
  }
  // #1060 round 7: Xiangqi opened on the river and palaces, Gin Rummy on melds and Durak on
  // the beating rule; none said what to tap.
  function testFirstMoveTutorialsRound7() {
    head('Xiangqi, Gin Rummy, Durak tutorials start with the first move (#1060)');
    for (const g of ['xiangqi', 'ginrummy', 'durak']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      // Durak builds its cards in a function, so look at which card comes first either way
      ok((html.match(/title: C\.t\('tutTitle\d'\)/) || [''])[0].includes('tutTitle0'), g + ': it is the first card shown');
    }
  }
  // #1060 round 8: FreeCell, Klondike and Spider opened on the goal and only said what a
  // tap does on the last card; a first-time player was left looking at a full table.
  function testFirstMoveTutorialsRound8() {
    head('FreeCell, Klondike, Spider tutorials start with the first move (#1060)');
    for (const g of ['freecell', 'klondike', 'spider']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 9: Sums, Mastermind and Gridlock opened on the goal; none said what the
  // first tap or drag is.
  function testFirstMoveTutorialsRound9() {
    head('Sums, Mastermind, Gridlock tutorials start with the first move (#1060)');
    for (const g of ['sums', 'mastermind', 'gridlock']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 10: Tower Defence and Minesweeper opened on the goal and Sudoku on the rule;
  // none said what to tap first.
  function testFirstMoveTutorialsRound10() {
    head('Tower Defence, Sudoku, Minesweeper tutorials start with the first move (#1060)');
    for (const g of ['tower-defence', 'sudoku', 'minesweeper']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 11: the cards of Yellow Dwarf, Trio and Gomoku never said what to tap first
  // (or who starts).
  function testFirstMoveTutorialsRound11() {
    head('Yellow Dwarf, Trio, Gomoku tutorials start with the first move (#1060)');
    for (const g of ['nainjaune', 'trio', 'gomoku']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/var TUT = \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 12: Koi-Koi, Corner to Corner and Peak never said what a turn looks like
  // under the finger (which tap plays a card, or places a piece).
  function testFirstMoveTutorialsRound12() {
    head('Koi-Koi, Corner to Corner, Peak tutorials start with the first move (#1060)');
    for (const g of ['koikoi', 'corners', 'peak']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/(?:var TUT =|return) \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 13: Hues, Battleship and Storekeeper left the first tap vague or for a later card
  function testFirstMoveTutorialsRound13() {
    head('Hues, Battleship, Storekeeper tutorials start with the first move (#1060)');
    for (const g of ['hues', 'battleship', 'storekeeper']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/(?:var TUT =|return) \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 14: Peg Solitaire, Dots and Boxes and Echo named no first tap
  function testFirstMoveTutorialsRound14() {
    head('Peg Solitaire, Dots and Boxes, Echo tutorials start with the first move (#1060)');
    for (const g of ['peg', 'dots', 'simon']) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok((html.match(/tutTitle0: '(?:[^'\\]|\\.)+', tutText0: '(?:[^'\\]|\\.)+'/g) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(/(?:var TUT =|return) \[\s*\{ title: C\.t\('tutTitle0'\), text: C\.t\('tutText0'\)/.test(html), g + ': it is the first card shown');
    }
  }
  // #1060 round 15: Reversi, Carrom and Button Football opened on the goal or a rule and
  // left the first tap, shot or flick to a later card. Carrom and Football prefix their keys.
  function testFirstMoveTutorialsRound15() {
    head('Reversi, Carrom, Button Football tutorials start with the first move (#1060)');
    for (const [g, p] of [['reversi', 'tut'], ['carrom', 'cmTut'], ['football', 'fbTut']]) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      const re = new RegExp(p + "Title0: '(?:[^'\\\\]|\\\\.)+', " + p + "Text0: '(?:[^'\\\\]|\\\\.)+'", 'g');
      ok((html.match(re) || []).length === CODES.length, g + ': the first card exists in every language');
      ok(new RegExp("(?:var TUT =|return) \\[\\s*\\{ title: C\\.t\\('" + p + "Title0'\\), text: C\\.t\\('" + p + "Text0'\\)").test(html), g + ': it is the first card shown');
    }
  }
  // The #1060 close check: Koi-Koi's first card stopped after the hand card, so the draw
  // half of the turn (and its own tap) was never told
  function testKoikoiDrawHalfTutorial() {
    head('Koi-Koi tutorial tells the draw half of the first turn (#1060)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/koikoi/index.html'), 'utf8');
    const cards = [...html.matchAll(/tutText0: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
    ok(cards.length === CODES.length, 'a first card in every language');
    const deck = ['دسته', 'deck', 'talii', 'pioche', 'الرزمة', 'गड्डी', 'колоды', 'monte', 'mazzo', 'τράπουλας', 'baralla', '牌堆', 'Stapels', 'mazo'];
    ok(cards.length > 0 && cards.every((c, i) => c.includes(deck[i])), 'each says the deck card turns up');
  }
  // The #1060 close check: a just-placed ship is no longer the selected one, so the first
  // tap on it only picks it and the second turns it. The card said one tap turns it.
  function testBattleshipTurnTutorial() {
    head('Battleship tutorial says a placed ship is picked first, then turned (#1060)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/battleship/index.html'), 'utf8');
    const cards = [...html.matchAll(/tutText0: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
    ok(cards.length === CODES.length, 'a first card in every language');
    // the words for "to pick it", in the order the game file lists its languages
    const pick = ['انتخاب شود', 'pick it', 'zaznaczyć', 'choisir', 'لتحديدها', 'चुनें', 'выбрать', 'escolher', 'selezionarla', 'επιλέξεις', 'agafar-lo', '选中', 'Auswählen', 'elegirlo'];
    ok(cards.length > 0 && cards.every((c, i) => c.includes(pick[i])), 'each names the picking tap');
  }
  return { testBattleshipTurnTutorial, testKoikoiDrawHalfTutorial, testFirstMoveTutorialsRound15, testFirstMoveTutorialsRound14, testFirstMoveTutorialsRound13,testFirstMoveTutorialsRound12, testFirstMoveTutorialsRound11, testFirstMoveTutorialsRound10, testFirstMoveTutorialsRound9, testFirstMoveTutorialsRound8, testFirstMoveTutorialsRound7, testFirstMoveTutorialsRound6, testFirstMoveTutorialsRound5, testGoTutorialStart, testFirstMoveTutorials, testFirstMoveTutorialsRound3, testFirstMoveTutorialsRound4 };
};
