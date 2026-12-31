// One place for the settings gear (#1558): every game that has options keeps its gear as a
// round icon button at the end of the row under the game bar. It was in four places: the game
// bar (a fourth button there cuts the game's name at 390px, #409), a named tile among the
// bottom tools (Sudoku, Mathdoku, Minesweeper, Tile Box), beside other buttons (Territories,
// Way Out) or in the cue controls (Pool, Snooker), so a player had to hunt for it per game.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // a full-screen scene with no row above it: the bar is its only place
  const BAR_ONLY = {
    petgame: 'a full-screen scene with no row under the game bar',
    sortingyard: 'a scene that fills the page, with no row under the game bar'
  };

  function testGearPlace() {
    head('Settings gear: one place in every game (#1558)');
    const dir = path.join(ROOT, 'www/games');
    const games = fs.readdirSync(dir).filter((g) => fs.existsSync(path.join(dir, g, 'index.html')))
      .map((g) => [g, fs.readFileSync(path.join(dir, g, 'index.html'), 'utf8')])
      .filter(([, h]) => /C\.icon\('gear'|icon: 'gear'|tool\('gear'|\['gear'/.test(h));
    // the floor keeps the list from passing empty if the gear's markup ever changes shape
    ok(games.length >= 60, 'the games with a gear were found (' + games.length + ')');
    const inBar = [], inTools = [], notIcon = [], noLabel = [], notAppended = [];
    games.forEach(([g, h]) => {
      if (BAR_ONLY[g]) return;
      if (/ctx\.button\(\{ icon: 'gear'/.test(h)) inBar.push(g);
      if (/tool\('gear'|\['gear',/.test(h)) inTools.push(g);
      const m = /var (\w+) = el\('button', \{ class: 'ch-iconbtn[^']*'([^\n]*)C\.icon\('gear', 2\d\)/.exec(h) ||
        /el\('button', \{ class: 'ch-iconbtn[^']*'([^\n]*)C\.icon\('gear', 2\d\)/.exec(h);
      if (!m) { notIcon.push(g); return; }
      if (!/'aria-label': C\.t\('\w+'\)/.test(m[0])) noLabel.push(g);
      // a gear held in a variable must be put into a row; one built inline already is
      if (m.length === 3 && !new RegExp('appendChild\\(' + m[1] + '\\)|, ' + m[1] + '\\]|\\[' + m[1] + '[,\\]]').test(h)) notAppended.push(g);
    });
    ok(!inBar.length, 'no gear is a game bar button, where it cut the name (' + (inBar.join(', ') || 'none') + ')');
    ok(!inTools.length, 'no gear is a named tile among the bottom tools (' + (inTools.join(', ') || 'none') + ')');
    ok(!notIcon.length, 'every gear is a round icon button (' + (notIcon.join(', ') || 'all') + ')');
    ok(!noLabel.length, 'every gear has a spoken name (' + (noLabel.join(', ') || 'all') + ')');
    ok(!notAppended.length, 'every gear is placed in a row (' + (notAppended.join(', ') || 'all') + ')');
    Object.keys(BAR_ONLY).forEach((g) => {
      const h = (games.find(([n]) => n === g) || [])[1] || '';
      ok(/ctx\.button\(\{ icon: 'gear'/.test(h), g + ': still a game bar gear, because it has ' + BAR_ONLY[g] + ' (drop it from the list once it has a row)');
    });

    // the four games whose gear was a bottom tile: the tile is gone, so the tool grid lost a column
    // Sudoku later gained fill run, snapshots (#1960) and redo (#2067): seven tiles in two rows of four
    [['sudoku', 'sd-tools', 4], ['mathdoku', 'md-tools', 4], ['minesweeper', 'ms-tools', 4], ['tilebox', 'tb-tools', 2]].forEach(([g, cls, n]) => {
      const h = (games.find(([x]) => x === g) || [])[1] || '';
      ok(new RegExp('\\.' + cls + ' \\{[^}]*grid-template-columns: repeat\\(' + n + ',').test(h), g + ': the tool grid has ' + n + ' columns, one tile per tool');
    });
    // Territories and Way Out: the gear left the hint buttons for the size and level row
    const tr = (games.find(([x]) => x === 'territories') || [])[1] || '';
    ok(/class: 'tr-actions' \}, \[hintBtn, clearBtn\]\)/.test(tr) && /top\.appendChild\(gear\);/.test(tr), 'territories: the gear ends the size and level row, the hint buttons stand alone');
    const wo = (games.find(([x]) => x === 'wayout') || [])[1] || '';
    ok(/class: 'ch-iconbtn wo-gear'/.test(wo) && /top\.appendChild\(gb\);/.test(wo), 'wayout: the gear ends the level row');
    // Pool and Snooker: the gear left the cue controls for the players row, before the daily return
    ['eightball', 'snooker'].forEach((g) => {
      const h = (games.find(([x]) => x === g) || [])[1] || '';
      const draw = h.slice(h.indexOf('function drawPlayers'), h.indexOf('function drawPlayers') + 3000);
      ok(/\[powerBar, fineL, fineR\]/.test(h) && (draw.match(/playersRow\.appendChild\(gear\)/g) || []).length === 2, g + ': the gear ends the players row in a daily and a normal game');
    });
    // Xiangqi and Shogi: their row with the gear sat in the side column, below the board on a phone;
    // ch-above puts it under the game bar like in every other game
    ['xiangqi', 'shogi'].forEach((g) => {
      const h = (games.find(([x]) => x === g) || [])[1] || '';
      ok(/var topRow = el\('div', \{ class: '(xq|sg)-top ch-above' \}\)/.test(h), g + ': the row with the gear is above the board (ch-above)');
    });
  }
  return { testGearPlace };
};
