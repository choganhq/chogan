// Hatchling (#2056): a one-sitting pet-care game. The promises are that it always ends, that
// neglect never takes the animal away and that tapping blindly is not as good as choosing, so
// all three are checked by bots that play by the shipped engine.
'use strict';

module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, vm, LOCALE_CODES } = T;
  const E = () => loadEngine('hatchling', 'HatchlingEngineFactory');
  const copy = (s) => JSON.parse(JSON.stringify(s));
  const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

  // one turn ahead: growth now, the state it leaves behind, and optionally a care to favour
  function careful(G, s, favour) {
    let best = null, top = -Infinity;
    for (const a of G.ACTIONS) {
      const c = copy(s), o = G.act(c, a);
      let v = o.gain * 6 + G.NEEDS.reduce((m, n) => m + Math.sqrt(c.needs[n]) * 3, 0) - (c.mess ? 3 : 0) - (c.sick ? 12 : 0);
      if (favour && c.care[favour] > s.care[favour]) v += 11;
      if (v > top) { top = v; best = a; }
    }
    return best;
  }
  function play(G, animal, seed, pick) {
    const s = G.create(animal, seed), r = rng(seed + 11);
    let guard = 0, gains = [];
    while (!G.done(s) && guard++ < 500) gains.push(G.act(s, pick(s, r)).gain);
    return { s, gains };
  }
  const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

  function testHatchlingRules() {
    head('Hatchling: it always grows up, and choosing beats tapping');
    const G = E(), animals = Object.keys(G.ANIMALS);
    ok(animals.length === 3 && G.ACTIONS.length === 6, 'three animals and six actions');
    const blind = {
      random: (s, r) => G.ACTIONS[Math.floor(r() * 6)],
      cycle: (s) => G.ACTIONS[s.turn % 6]
    };
    for (const a of G.ACTIONS) blind['only ' + a] = () => a;
    for (const animal of animals) {
      const good = SEEDS.map((seed) => play(G, animal, seed, (s) => careful(G, s)));
      ok(good.every((g) => G.done(g.s)), animal + ': the careful bot raises it every time');
      const turns = good.map((g) => g.s.turn), three = good.filter((g) => G.stars(g.s) === 3).length;
      ok(three >= SEEDS.length * 0.9, animal + ': the careful bot earns three stars (' + three + '/' + SEEDS.length + ')');
      ok(median(turns) >= 55 && median(turns) <= 90, animal + ': a good game is 55 to 90 turns (' + median(turns) + ')');
      for (const name of Object.keys(blind)) {
        const runs = SEEDS.map((seed) => play(G, animal, seed, blind[name]));
        // neglect of every kind: it still grows every turn and still gets there
        ok(runs.every((g) => G.done(g.s) && g.gains.every((v) => v >= 1) && g.s.animal === animal), animal + ': ' + name + ' still ends with a grown animal, growing every turn');
        ok(runs.every((g) => G.stars(g.s) < 3), animal + ': ' + name + ' never earns three stars');
        ok(median(runs.map((g) => g.s.turn)) > median(turns) * 1.4, animal + ': ' + name + ' takes far longer than choosing');
      }
    }
    // a player who leans one way gets that look: meals by feeding before it is needed, the rest
    // by preferring that care when choosing
    for (const animal of animals) {
      for (const favour of G.FORMS) {
        const pick = favour === 'food' ? (s) => (s.needs.food <= 7 && !s.sick ? 'feed' : careful(G, s)) : (s) => careful(G, s, favour);
        const got = SEEDS.map((seed) => play(G, animal, seed, pick)).filter((g) => G.form(g.s) === favour).length;
        ok(got > SEEDS.length / 2, animal + ': leaning on ' + favour + ' care usually gives that grown look (' + got + '/' + SEEDS.length + ')');
      }
    }
  }

  function testHatchlingTurns() {
    head('Hatchling: one turn at a time, and the save goes on where it stopped');
    const G = E();
    const s = G.create('puff', 5);
    ok(G.stage(s) === 0 && s.turn === 0 && s.wish === 'food', 'a new animal is a baby that wants food');
    const o = G.act(s, 'feed');
    ok(o.wish && o.gain >= 3 && s.turn === 1, 'granting the wish is a bonus');
    const full = G.create('puff', 5); full.needs.food = 9;
    const st = G.act(full, 'feed');
    ok(full.sick && st.events.indexOf('stuffed') >= 0 && !st.wish && st.gain === 1, 'feeding a full animal makes its tummy ache');
    G.act(full, 'medicine');
    ok(!full.sick, 'medicine cures it');
    const m = G.create('puff', 5);
    for (let i = 0; i < 3; i++) { m.needs.food = 2; G.act(m, 'feed'); }
    ok(m.mess, 'every third meal leaves a mess');
    G.act(m, 'tidy');
    ok(!m.mess, 'tidying clears it');
    ok(G.act(m, 'fly') === null && m.turn === 4, 'an unknown action does nothing');
    ok(G.effects(Object.assign(copy(m), { sick: true }), 'play').fun < G.effects(Object.assign(copy(m), { sick: false }), 'play').fun, 'a sick animal gets less from play, and the button says so');

    const a = G.create('glim', 99);
    for (let i = 0; i < 17; i++) G.act(a, careful(G, a));
    const b = copy(a);
    ok(G.valid(b), 'a game in progress is a valid save');
    while (!G.done(a)) G.act(a, G.ACTIONS[a.turn % 6]);
    while (!G.done(b)) G.act(b, G.ACTIONS[b.turn % 6]);
    ok(JSON.stringify(a) === JSON.stringify(b), 'a reloaded game goes on exactly as it would have');
    ok(!G.valid(a), 'a finished animal is not resumed');
    for (const bad of [null, {}, Object.assign(G.create('puff', 1), { animal: 'constructor' }), Object.assign(G.create('puff', 1), { growth: -1 }), Object.assign(G.create('puff', 1), { wish: 'gold' }), Object.assign(G.create('puff', 1), { needs: { food: 99, clean: 1, fun: 1, rest: 1 } })]) ok(!G.valid(bad), 'a broken save is refused: ' + JSON.stringify(bad).slice(0, 60));
  }

  function testHatchlingPage() {
    head('Hatchling: every language, and nothing that waits for the clock');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/hatchling/index.html'), 'utf8');
    const block = html.slice(html.indexOf('strings: {') + 'strings: '.length, html.indexOf('\n  });', html.indexOf('strings: {')));
    const strings = vm.runInNewContext('(' + block + ')');
    ok(LOCALE_CODES.every((l) => !!strings[l]), 'strings for every language in LOCALES');
    const keys = Object.keys(strings.en);
    ok(keys.length > 40, 'the English strings were read (' + keys.length + ')');
    for (const l of LOCALE_CODES) {
      const t = strings[l] || {};
      const holes = keys.filter((k) => !t[k] || String(t[k].match(/\{\w\}/g)) !== String(strings.en[k].match(/\{\w\}/g)));
      ok(!holes.length, l + ': every string, with the same placeholders' + (holes.length ? ' (' + holes.join(', ') + ')' : ''));
    }
    const used = [...html.matchAll(/'(hl[A-Z]\w*)'/g)].map((m) => m[1]);
    ok(used.length > 30 && used.every((k) => keys.indexOf(k) >= 0 || strings.en[k + 'Note']), 'every string key the page names exists');
    const code = html.slice(html.indexOf('ENGINE START'));
    ok(!/setTimeout|setInterval|Date\.now|new Date/.test(code), 'no timer and no date: nothing happens while the player is away');
    ok(!/message: message/.test(code), 'the save holds what happened, not a translated sentence');
    ok(!/localStorage/.test(code), 'saves go through the core store');
  }

  return { testHatchlingRules, testHatchlingTurns, testHatchlingPage };
};
