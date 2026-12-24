'use strict';
// #1898: a hut row stayed grey and untappable with its exact dice on the table, because it
// had no path to stand on and nothing said so
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path } = T;
  function testHamlet1898() {
    head('Hamlet locked row hint (#1898)');
    const E = loadEngine('hamlet', 'HamletEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/hamlet/index.html'), 'utf8');
    const S = E.newGame(1); S.dice = [1, 3, 3, 5, 2]; S.rolls = 1;
    ok(E.pay(S, 'hut') !== null && !E.canBuild(S, 'hut'), 'the exact hut dice are there yet the hut cannot be built without a path');
    ok(E.needsPath(S, 'hut') === true, 'that case is reported as "needs a path"');
    ok(E.needsPath(S, 'path') === false, 'a path is never held back by a path');
    S.built.path = 1;
    ok(E.needsPath(S, 'hut') === false && E.canBuild(S, 'hut'), 'with a path the hut builds and nothing is reported');
    const W = E.newGame(1); W.dice = [1, 6, 3, 6, 2]; W.rolls = 1;
    ok(E.needsPath(W, 'hut') === true, 'suns paying the missing faces still count');
    const N = E.newGame(1); N.dice = [1, 1, 2, 2, 4]; N.rolls = 1;
    ok(E.needsPath(N, 'hut') === false, 'dice that cannot pay the hut give no hint');
    ok(/needsPath\(S, k\)/.test(html) && /hmRowLock', \{ b: BNAME\[blockedKind\]/.test(html), 'the status line shows the lock reason');
  }
  return { testHamlet1898 };
};
