'use strict';
// #1658: the shared controls were 30 to 40px to tap, under the 44px NEW_GAME.md asks for.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testTouchTargets() {
    head('Shared controls have a 44px hit area');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const tangram = fs.readFileSync(path.join(ROOT, 'www/games/tangram/index.html'), 'utf8');
    const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const hit = (src, sel, pseudo = '::after') => {
      const rules = src.match(/[^{}]+\{[^{}]*\}/g) || [];
      return rules.some((r) => {
        const [names, body] = r.split('{');
        return names.split(',').some((n) => n.trim() === sel + pseudo) &&
          /content:/.test(body) && /position: absolute/.test(body) && /height: 44px/.test(body) &&
          /top: 50%/.test(body) && /margin-top: -22px/.test(body);
      });
    };
    ok(hit(css, 'button.ch-badge'), 'the tappable badge takes taps over 44px');
    ok(hit(css, '.ch-seg button'), 'a segmented button takes taps over 44px');
    ok(hit(tangram, '.tg-lvbtn'), "Tangram's level button takes taps over 44px");
    ok(/\n\.ch-badge \{[^}]*position: relative;/.test(css), 'the badge holds its own hit area');
    // 38px buttons need 6px between wrapped rows, or the areas overlap
    ok(/\.ch-seg--wrap \{ row-gap: 6px; \}/.test(css), 'wrapped rows leave room for the hit areas');
    ok(/\.ch-seg\.ch-langs \{[^}]*gap: 6px 1px;/.test(css), 'language rows leave room for the hit areas');

    // the round buttons are 34 to 44px wide, so their area is 44px both ways
    ['.ch-iconbtn', '.ch-search__clear'].forEach((sel) => {
      ok(new RegExp('\\n' + (sel === '.ch-iconbtn' ? '' : '\\.ch-iconbtn::after, ') + '\\' + sel + '::after[^{]*\\{ content: \'\'; position: absolute; top: 50%; left: 50%; width: 44px; height: 44px; margin: -22px 0 0 -22px; \\}').test(css),
        sel + ' takes taps over 44px both ways');
    });
    ok(hit(css, '.ch-btn--sm'), 'a small button takes taps over 44px');
    // ::after is the switch's knob
    ok(hit(css, '.ch-switch', '::before'), 'a switch takes taps over 44px');
    ok(/\.ch-sort \{ min-height: 44px; border: 0; border-top: 6px solid transparent; border-bottom: 6px solid transparent;/.test(css),
      'the sort list is 44px to tap around the same pill');
    // the scrolling side column clipped the first and last control's area to 37px
    ok((css.match(/max-height: calc\(100% \+ 14px\); overflow-y: auto;[^}]*padding-top: 7px; padding-bottom: 7px; margin-top: -7px; margin-bottom: -7px;/g) || []).length === 2,
      'the side column keeps room for the hit areas, with and without container queries');
    ok(/\.cb-top \.ch-seg button::after, \.cb-top \.ch-btn--sm::after \{ height: 50px; margin-top: -25px; \}/.test(read('www/games/mastermind/index.html')),
      "Mastermind's zoomed-down levels still get 44px");

    ok(/\.ap-zoom \{[^}]*flex-direction: column; gap: 8px; \}/.test(read('www/games/apiary/index.html')), "Apiary's stacked zoom buttons do not share a tap area");

    // sideways on a phone (640x360): rows that went under the header or out of the side column
    const mahjong = read('www/games/mahjong/index.html'), mines = read('www/games/minesweeper/index.html');
    const lying = /@media \(orientation: landscape\) and \(max-height: 430px\) \{\s*\.(mj|ms)-wrap \{ display: grid;/;
    ok(lying.test(mahjong) && /side \? mainH - 24 - 12/.test(mahjong), 'Mahjong stands its rows beside the board and sizes the board for it');
    ok(lying.test(mines) && /side \? 0 : wrap\.offsetHeight/.test(mines), 'Minesweeper stands its rows beside the board and sizes the board for it');
    ok(/\.ch-nocq [^{]*\.bg-top \.ch-seg \{ flex-wrap: wrap;/.test(read('www/games/backgammon/index.html')), "Backgammon's levels wrap in the side column");

    // #1660: width. A real width, since a wider ::after would take the neighbour's taps
    ok(/\n\.ch-seg button \{[^}]*min-width: 44px;/.test(css), 'a segmented button is at least 44px wide');
    const games = fs.readdirSync(path.join(ROOT, 'www/games'));
    ok(games.length > 0, 'there are games to check for narrower segmented buttons');
    const narrower = games.filter((g) => (read('www/games/' + g + '/index.html').match(/[^{}]+\{[^{}]*\}/g) || []).some((r) => {
      const [names, body] = r.split('{');
      const w = /(?:^|[;\s])min-width: (\d+)/.exec(body);
      return /\.ch-seg button(?![\w-]|::)/.test(names) && w && +w[1] < 44;
    }));
    ok(!narrower.length, 'no game lets a segmented button under 44px wide: ' + narrower.join(', '));
    ok(/\.cb-top \.ch-seg button \{ min-width: 50px; \}/.test(read('www/games/mastermind/index.html')), "Mastermind's zoomed-down levels are still 44px wide");
  }
  return { testTouchTargets };
};
