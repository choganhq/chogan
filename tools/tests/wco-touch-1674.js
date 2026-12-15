'use strict';
// #1674: on a Windows tablet a finger carrying a piece up to the top edge ended on the
// window-drag strip, Windows took it as a window move and the game's drag was lost.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testWcoTouch() {
    head('Window drag strip is for a mouse only (#1674)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const wco = (css.match(/@media \(display-mode: window-controls-overlay\) \{([\s\S]*?)\n\}/) || [])[1] || '';
    ok(wco.length > 200, 'the overlay block was found');
    const fine = (wco.match(/@media \(pointer: fine\) \{([\s\S]*)\n  \}/) || [])[1] || '';
    ok(fine.length > 50, 'the fine-pointer block was found');
    ok(/ch-gamebar[^{]*\{[^}]*app-region: drag/.test(fine) && /ch-menu::before/.test(fine), 'the game bar and the menu strip drag the window with a mouse');
    ok(!/app-region: drag/.test(wco.replace(fine, '')), 'no drag region exists outside the fine-pointer block, so touch never moves the window');
    ok(/\.ch-gamebar button[^{]*\{[^}]*app-region: no-drag/.test(fine), 'its buttons stay clickable');
  }
  return { testWcoTouch };
};
