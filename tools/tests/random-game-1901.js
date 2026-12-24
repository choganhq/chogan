'use strict';
// #1901: a menu button opens a random game among those the menu shows. The pick is a pure
// function with an injected random; a hidden game is never in the pool.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testRandomGame1901() {
    head('Menu: random game button (#1901)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const a = html.indexOf('/* ==== RANDOM PICK START ==== */'), b = html.indexOf('/* ==== RANDOM PICK END ==== */');
    ok(a > 0 && b > a, 'the menu has the random pick block');
    if (!(a > 0 && b > a)) return;
    const ctx = {};
    vm.runInNewContext(html.slice(a, b) + ';this.randomPool=randomPool;this.pickRandom=pickRandom;', ctx);
    const games = [
      { id: 'a', cat: 'puzzle' }, { id: 'b', cat: 'puzzle' }, { id: 'c', cat: 'card' }, { id: 'd', cat: 'card' },
    ];
    const hid = new Set(['b']);
    const pool = ctx.randomPool(games, { isHidden: (g) => hid.has(g.id), cat: 'all' });
    ok(pool.map((g) => g.id).join() === 'a,c,d', 'a hidden game is not in the pool');
    ok(ctx.randomPool(games, { isHidden: (g) => hid.has(g.id), cat: 'puzzle' }).map((g) => g.id).join() === 'a', 'the category chip narrows the pool');
    ok(ctx.randomPool(games, { cat: 'all', fit: (g) => g.id !== 'c' }).length === 3, 'the players filter narrows the pool');
    ok(ctx.randomPool(games, { isHidden: (g) => hid.has(g.id), matches: (g) => g.id === 'b' || g.id === 'c' }).map((g) => g.id).join() === 'c', 'a search narrows the pool and still never yields a hidden game');
    ok(ctx.pickRandom([], () => 0.5) === null, 'an empty list gives null, not a crash');
    ok(ctx.pickRandom(null, () => 0.5) === null, 'a missing list gives null');
    ok(ctx.pickRandom(pool, () => 0).id === 'a', 'rnd 0 gives the first game');
    ok(ctx.pickRandom(pool, () => 0.5).id === 'c', 'rnd 0.5 gives the middle game');
    ok(ctx.pickRandom(pool, () => 0.999999).id === 'd', 'rnd just under 1 gives the last game');
    ok(ctx.pickRandom(pool, () => 1).id === 'd', 'rnd 1 is clamped to the last game');
    ok(ctx.pickRandom(pool, () => NaN).id === 'a', 'a bad rnd falls back to the first game');
    const seen = new Set();
    for (let i = 0; i < 300; i++) seen.add(ctx.pickRandom(pool, Math.random).id);
    ok(seen.size === 3 && !seen.has('b'), 'real random reaches every visible game and never the hidden one');
    ok(/randBtn/.test(html) && /C\.icon\('dice'/.test(html), 'the button is built with the dice icon');
    const m = html.match(/pickDay: '[^']*', randomGame: '[^']+'/g) || [];
    ok(m.length === 14, 'randomGame is in all 14 menu locales (' + m.length + ')');
    ok(/dice: 'M/.test(fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8')), 'the core has a dice icon');
  }
  return { testRandomGame1901 };
};
