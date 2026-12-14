'use strict';
// Tangram (#1629): a filled shape clears the save, so the shape kept for the next visit must
// already be the next one. It stayed at the filled shape, and closing the app on the result
// window reopened that same shape, empty (found in the play-test).
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT } = T;

  function testTangramReopen() {
    head('Tangram: after a filled shape the next visit opens the next one');
    const E = loadEngine('tangram', 'TangramEngineFactory');
    const N = E.LEVELS.length;
    ok(typeof E.nextShape === 'function', 'the engine names the shape that follows a filled one');
    if (typeof E.nextShape !== 'function') return;
    ok(E.nextShape({ 4: 3 }, 4) === 5, 'after shape 5 comes shape 6');
    ok(E.nextShape({ 4: 3, 5: 1, 6: 2 }, 4) === 7, 'shapes already filled are skipped');
    ok(E.nextShape({ [N - 1]: 3 }, N - 1) === 0, 'after the last shape the first one not filled');
    const all = {};
    for (let i = 0; i < N; i++) all[i] = 3;
    ok(E.nextShape(all, 7) === 8 && E.nextShape(all, N - 1) === 0, 'with every shape filled, simply the next in order');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/tangram/index.html'), 'utf8');
    const win = (html.match(/\n  function win\(\) \{[\s\S]*?\n  \}\n/) || [''])[0];
    ok(win.length > 0, 'the page has its win function');
    const keep = win.indexOf("ctx.store.set('level', E.nextShape(stars, lv))"), clear = win.indexOf('ctx.clearSave()');
    ok(keep > 0 && clear > keep, 'a win keeps the next shape before it clears the save');
    ok(/startLevel\(nxt\)/.test(html) && /var nxt = E\.nextShape\(stars, lv\)/.test(html), 'the result window\'s Next goes to the same shape');
  }

  return { testTangramReopen };
};
