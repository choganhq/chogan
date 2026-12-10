'use strict';
// #1536: today's challenge card must not move to another game when an update adds a game.
// It used hash % list length, so a longer list gave a new pick and a player who had finished
// today's challenge was offered a fresh one.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testDailyPickStable() {
  head("Today's challenge card keeps its game when the list grows (#1536)");
  const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
  const at = html.indexOf('function todaysFeatured(');
  const end = at > 0 ? html.indexOf('\n  }\n', at) : -1;
  ok(at > 0 && end > at, 'the menu has a todaysFeatured function');
  if (!(at > 0 && end > at)) return;

  const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const h = core.indexOf('function hash32(');
  ok(h > 0, 'the core has hash32');
  if (!(h > 0)) return;
  const hashEnd = core.indexOf('\n  }\n', h);
  const store = {};
  const ctx = { C: { store: { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } } } };
  vm.createContext(ctx);
  vm.runInContext(core.slice(h, hashEnd + 5) + '\nC.hash32 = hash32;\n' + html.slice(at, end + 5) + '\nthis.pick = todaysFeatured;', ctx);

  const games = (n) => Array.from({ length: n }, (_, i) => ({ id: 'g' + i }));
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
  let moved = 0;
  for (const day of days) {
    for (const k of Object.keys(store)) delete store[k];
    const first = ctx.pick(games(62), day).id;
    const after = ctx.pick(games(63), day).id;
    if (first !== after) moved++;
  }
  ok(moved === 0, 'adding a game after the first look at the day keeps the same card (' + moved + ' of ' + days.length + ' days moved)');

  // a new day picks again, and a kept game that left the list is replaced by a real one
  for (const k of Object.keys(store)) delete store[k];
  ctx.pick(games(5), '2026-12-01');
  const next = ctx.pick(games(5), '2026-12-02');
  ok(store.dailyPick.date === '2026-12-02' && store.dailyPick.id === next.id, 'a new day stores its own pick');
  store.dailyPick = { date: '2026-12-02', id: 'gone' };
  const repl = ctx.pick(games(5), '2026-12-02');
  ok(/^g[0-4]$/.test(repl.id) && store.dailyPick.id === repl.id, 'a kept game missing from the list falls back to a listed game');
  }
  return { testDailyPickStable };
};
