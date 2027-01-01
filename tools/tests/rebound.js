'use strict';
// #1846: Rebound, a self-bouncing ball through 20 side-scrolling levels. The engine is cut out of the page. A beam-search
// bot written here (not part of the game) clears every level by the real rules; a ball that is never steered
// has to stall on every level; and each rule is run again against a deliberately broken copy of the engine so it is
// proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/rebound/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('rebound', 'ReboundEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=ReboundEngineFactory();', sb);
    return sb.E;
  }

  // each action: steer direction and a nudge on its first frame, held for IV frames
  const ACTS = [[1, 0], [0, 0], [-1, 0], [1, 1], [0, 1], [-1, 1], [1, -1], [0, -1]];
  const IV = 12;
  function solve(En, n, width, layers) {
    const L = En.level(n);
    let beam = [{ S: En.newLevel(n), score: 0 }];
    for (let layer = 0; layer < layers; layer++) {
      const next = new Map();
      for (const b of beam) {
        for (const [dx, nu] of ACTS) {
          if (nu && b.S.nudged) continue;
          const C = En.clone(b.S); let died = false;
          for (let i = 0; i < IV; i++) { En.step(C, { dx, nudge: i === 0 ? nu : 0 }); if (C.dead) { died = true; break; } if (C.won) break; }
          if (died) continue;
          if (C.won) return C;
          const sc = C.x + Math.min(C.vx, 150) * 1.2 + C.got * 50 - (C.stall > 0 ? 100 : 0);
          const key = Math.round(C.x / 6) + ':' + Math.round(C.y / 10) + ':' + Math.round(C.vx / 10) + ':' + C.got + ':' + (C.nudged ? 1 : 0) + ':' + Math.round(C.vy / 60);
          const cur = next.get(key);
          if (!cur || cur.score < sc) next.set(key, { S: C, score: sc });
        }
      }
      beam = [...next.values()].sort((a, b) => b.score - a.score).slice(0, width);
      if (!beam.length) return null;
    }
    return null;
  }
  // widens the search only when a narrow one fails, which keeps the easy levels cheap
  function clear(En, n) {
    for (const w of [24, 60, 150]) { const r = solve(En, n, w, 700); if (r) return { S: r, w }; }
    return null;
  }
  function idle(En, n) {
    const S = En.newLevel(n); let i = 0;
    while (!S.dead && !S.won && i < 60 * 60) { En.step(S, { dx: 0, nudge: 0 }); i++; }
    return S;
  }

  function testRules() {
    head('Rebound: levels, momentum, nudge, exit');
    ok(E.W === 480 && E.H === 300 && E.LEVELS === 20, 'a 480x300 field and 20 levels');
    let fine = true, lens = [];
    for (let n = 1; n <= E.LEVELS; n++) { const L = E.level(n); lens.push(L.w); fine = fine && L.orbs.length === L.total && L.need >= 1 && L.need <= L.total && L.segs.length > 0; }
    ok(lens.length === 20 && fine && lens.every((w) => w >= 2300) && E.level(20).total > E.level(1).total, 'every level has orbs, a door that needs at most all of them, a real length, and the last has more orbs than the first');
    ok(eq(E.level(7), E.level(7)) && !eq(E.level(7).orbs, E.level(8).orbs), 'a level is fixed by its number');
    const any = (k) => Array.from({ length: 20 }, (_, i) => E.level(i + 1)[k].length).some((c) => c > 0);
    ok(any('spikes') && any('gaps') && any('springs') && any('blocks') && any('rotors') && Array.from({ length: 20 }, (_, i) => E.level(i + 1).segs.some((q) => q.c)).some(Boolean) && Array.from({ length: 20 }, (_, i) => E.level(i + 1).gaps.some((q) => q.water)).some(Boolean), 'across the 20 levels there are spikes, water, pits, springs, moving blocks, spinners and crumbling slabs');
    ok(E.level(12).blocks.length + E.level(13).rotors.length > 0 && E.level(1).gaps.length === 0, 'the harder hazards come later and the first level has no gaps');
    ok(E.level(1).spikes.length === 0 && E.level(1).blocks.length === 0 && E.level(1).rotors.length === 0, 'the first level is free of them');
    // the nudge: a horizontal change only, once per airborne period, never the arc
    const A = E.newLevel(1); let n = 0;
    while (A.vy >= 0 && n < 600) { E.step(A, { dx: 0, nudge: 0 }); n++; }
    while (A.vy < 0 && n < 600) { E.step(A, { dx: 0, nudge: 0 }); n++; }
    const B = E.clone(A), vy0 = A.vy, vx0 = A.vx;
    const ev = E.step(B, { dx: 0, nudge: 1 });
    const Z = E.clone(A); E.step(Z, { dx: 0, nudge: 0 });
    ok(ev.some((e) => e.e === 'nudge') && B.vx > vx0 && B.vy === Z.vy && vy0 === A.vy, 'a nudge in the air changes sideways speed and leaves the vertical speed alone');
    const B2 = E.clone(B); E.step(B2, { dx: 0, nudge: 1 });
    ok(Math.abs(B2.vx - B.vx) < E.STEER * E.DT * 2 + 1 && B.nudged === true, 'a second nudge in the same flight does nothing');
    let apexA = 1e9, apexB = 1e9; const P = E.clone(A), Q = E.clone(A);
    E.step(P, { dx: 0, nudge: 1 });
    for (let i = 0; i < 90 && !P.dead; i++) { E.step(P, { dx: 0, nudge: 0 }); E.step(Q, { dx: 0, nudge: 0 }); apexA = Math.min(apexA, P.y); apexB = Math.min(apexB, Q.y); }
    ok(apexA >= apexB - 0.5, 'a nudge never lifts the ball above the arc it was already on');
    // momentum
    const F = E.newLevel(1), vs = F.vx; let landed = 0;
    for (let i = 0; i < 400 && landed === 0; i++) { const ev2 = E.step(F, { dx: 0, nudge: 0 }); if (ev2.some((e) => e.e === 'bounce')) landed = i + 1; }
    ok(landed > 0 && F.vx < vs, 'a landing on flat ground costs momentum (' + vs + ' to ' + F.vx.toFixed(0) + ')');
    const slope = E.level(2).segs.find((s) => s.s > 0.2);
    ok(!!slope, 'there are downhill slopes to be had');
    // exit
    const X = E.newLevel(1), L1 = E.level(1);
    X.x = L1.w - 4; X.y = E.groundY(L1.segs[L1.segs.length - 1], L1.w - 4) - E.R - 1; X.vx = 100; X.vy = 0; X.got = 0;
    let sdead = null;
    for (let i = 0; i < 120 && !X.dead && !X.won; i++) E.step(X, { dx: 1, nudge: 0 });
    sdead = X.dead;
    ok(!X.won && sdead === 'locked', 'reaching the exit without enough orbs ends the level as locked');
    const Y = E.newLevel(1); Y.x = L1.w - 4; Y.y = X.y; Y.vx = 100; Y.vy = 0;
    for (let i = 0; i < L1.need; i++) { Y.orb[i] = 1; } Y.got = L1.need;
    for (let i = 0; i < 120 && !Y.dead && !Y.won; i++) E.step(Y, { dx: 1, nudge: 0 });
    ok(Y.won && !Y.dead, 'with enough orbs it opens');
    ok(E.stars(Object.assign(E.clone(Y), { got: L1.total })) === 3 && E.stars(Object.assign(E.clone(Y), { got: L1.need })) === 1 && E.score(Y) > E.score(E.newLevel(1)), 'all orbs is three stars, just the door one, and a win scores');
    // progress
    ok(eq(E.openLevels({ done: 3 }), [1, 2, 3, 4]) && eq(E.openLevels({ done: 20 }), [...Array(20).keys()].map((i) => i + 1)) && E.nextLevel(5) === 6 && E.nextLevel(20) === 20, 'finished levels and the next one are open; the last level has no next');
    ok(E.recordWin({ done: 3 }, 2).done === 3 && E.recordWin({ done: 3 }, 4).done === 4 && E.recordWin({ done: 5 }, 2).done === 5, 'a win moves progress on and never back');
    ok(E.cleanProgress(null).done === 0 && E.cleanProgress({ done: 99 }).done === 0 && E.cleanProgress({ done: 'x' }).done === 0 && E.cleanProgress({ done: 7 }).done === 7, 'junk progress becomes none');
  }

  function bots(from, to) {
    const t0 = Date.now(); const widths = [];
    for (let n = from; n <= to; n++) {
      const r = clear(E, n), L = E.level(n);
      ok(!!r && r.S.won && r.S.got >= L.need, 'level ' + n + ' is cleared by the rules with ' + (r ? r.S.got : 0) + '/' + L.total + ' orbs (door ' + L.need + ', search ' + (r ? r.w : '-') + ')');
      widths.push(r ? r.w : 0);
    }
    ok(widths.length === to - from + 1, 'every level of the range was tried');
    return Date.now() - t0;
  }
  function testBotEarly() { head('Rebound: a bot clears levels 1 to 10'); const ms = bots(1, 10); ok(ms < 20000, 'and in time (' + ms + ' ms)'); }
  function testBotLate() { head('Rebound: a bot clears levels 11 to 20'); const ms = bots(11, 20); ok(ms < 40000, 'and in time (' + ms + ' ms)'); }

  function testIdle() {
    head('Rebound: a ball that is never steered stalls');
    let all = 0, bad = [];
    for (let n = 1; n <= E.LEVELS; n++) { const S = idle(E, n); all++; if (S.won) bad.push(n); else if (!S.dead) bad.push(n); }
    ok(all === 20 && bad.length === 0, 'on every level the idle ball dies or stalls and never reaches the exit' + (bad.length ? ' (not on: ' + bad.join(',') + ')' : ''));
    const s1 = idle(E, 1);
    ok(s1.dead !== null && s1.got < E.level(1).need, 'on level one it gets nowhere near enough orbs');
    ok(E.level(1).segs.length > 2 && idle(E, 1).tick < 60 * 40, 'and it is over in well under a minute');
  }

  // #2116: levels 1, 2 and 18 opened with a climb so steep that a ball with only its starting speed stopped on
  // it. The player here always steers forward and misses one nudge in four, at seeded random moments: a
  // player who never misses gets through even the old climbs, and one who never nudges stalls nearly everywhere. Hazards are switched off, so nothing but lost momentum can end a run.
  function testOpeningClimb() {
    head('Rebound: a ball steered forward does not stall on the opening climb');
    const swaps = [["if (S.y + R > fl + 10) {", 'if (S.y + R > fl) { S.y = fl - R; S.vy = -clamp(BASE_V + V_PER * S.vx, BASE_V, MAX_V); S.nudged = false; } if (false) {']]
      .concat(['spike', 'block', 'rotor'].map((w) => ["S.dead = '" + w + "'; ev.push({ e: 'die', why: '" + w + "' }); return ev;", '']));
    let src = engineSrc;
    for (const [from, to] of swaps) { if (src.indexOf(from) < 0) throw new Error('hazard not found: ' + from); src = src.replace(from, to); }
    const sb = {}; vm.createContext(sb); vm.runInContext(src + ';this.E=ReboundEngineFactory();', sb);
    const Soft = sb.E, stuck = []; let runs = 0, other = 0, worst = 0;
    for (let n = 1; n <= Soft.LEVELS; n++) {
      let stalls = 0, tries = 0;
      const rnd = T.rng(2116 + n);
      for (let k = 0; k < 80; k++) {
        const S = Soft.newLevel(n); let lands = -1, t = 0, at = -1;
        for (let i = 0; i < 3600 && !S.dead && !S.won && S.x < 700; i++) {
          if (S.lands !== lands) { lands = S.lands; t = 0; at = rnd() < 0.75 ? rnd.int(26) : -1; }
          Soft.step(S, { dx: 1, nudge: t++ === at ? 1 : 0 });
        }
        tries++; runs++;
        if (S.dead === 'stall') stalls++; else if (S.x < 700) other++;
      }
      worst = Math.max(worst, stalls);
      if (stalls > tries / 10) stuck.push(n + ' (' + stalls + '/' + tries + ')');
    }
    ok(runs === 20 * 80 && other === 0, 'every run either got through the opening or stalled (' + runs + ' runs, ' + other + ' ended otherwise)');
    ok(stuck.length === 0, 'no level stops it in the opening 700 units in more than one run of ten (worst ' + worst + ' of 80)' + (stuck.length ? '; stalled on: ' + stuck.join(', ') : ''));
    // players have results on the other levels, so those must stay exactly as they were before the fix
    const crypto = require('crypto');
    const before = {
    3: 'ea2e5ef55a70', 4: '11185872d346', 5: 'caf32113dc9c', 6: '18f199359387', 7: '0c3c03d178fa', 8: 'b1d70675b87d',
    9: '1ed72ff5b0c4', 10: '890b89ecfb1f', 11: '28bbec475224', 12: '3ecf9c512282', 13: '7409406f93d0', 14: 'f217d8ea69fe',
    15: '93760293466e', 16: 'e91765f9a2bc', 17: '6f6f23693438', 19: '5915f12d9b29', 20: '35f82d1ea2d5' };
    const moved = Object.keys(before).filter((n) => crypto.createHash('sha256').update(JSON.stringify(E.level(+n))).digest('hex').slice(0, 12) !== before[n]);
    ok(Object.keys(before).length === 17 && moved.length === 0, 'the 17 other levels are laid out exactly as before' + (moved.length ? ' (changed: ' + moved.join(', ') + ')' : ''));
  }

  function testMutations() {
    head('Rebound: the checks above fail on a broken engine');
    // flat ground costs nothing: the idle ball must no longer stall on level 1
    const free = broken('S.vx -= FLAT_LOSS', 'S.vx -= 0');
        const f3 = idle(free, 3);
    ok(f3.dead === null && f3.x > 5 * idle(E, 3).x, 'without the flat-ground cost the idle ball rolls on for a minute (so the idle check can fail)');
    ok(idle(E, 3).dead === 'stall', 'while the real engine stalls it');
    // stalling is not fatal: the idle ball must then run to the exit or die otherwise
    const noStall = broken("S.dead = 'stall';", 'S.stall = 0;');
    ok(idle(noStall, 1).dead !== 'stall', 'without the stall rule nothing ends a stopped ball (so the stall check can fail)');
    // the exit ignores the orbs
    const open = broken('S.got >= L.need', 'true');
    const X = open.newLevel(1), L1 = open.level(1);
    X.x = L1.w - 4; X.y = open.groundY(L1.segs[L1.segs.length - 1], L1.w - 4) - open.R - 1; X.vx = 100; X.vy = 0;
    for (let i = 0; i < 120 && !X.dead && !X.won; i++) open.step(X, { dx: 1, nudge: 0 });
    ok(X.won === true, 'a door that ignores the orbs lets an empty-handed ball win (so the locked check can fail)');
    // the nudge lifts the arc
    const lift = broken('S.vx = clamp(S.vx + nu * NUDGE, 0, VMAX);', 'S.vx = clamp(S.vx + nu * NUDGE, 0, VMAX); S.vy -= 80;');
    const A = lift.newLevel(1); let n = 0;
    while (A.vy >= 0 && n < 600) { lift.step(A, { dx: 0, nudge: 0 }); n++; }
    while (A.vy < 0 && n < 600) { lift.step(A, { dx: 0, nudge: 0 }); n++; }
    const Z = lift.clone(A), Z0 = lift.clone(A); lift.step(Z, { dx: 0, nudge: 1 }); lift.step(Z0, { dx: 0, nudge: 0 });
    ok(Math.abs(Z.vy - Z0.vy) > 1, 'a nudge that adds lift changes the vertical speed, which the nudge check would catch');
    // the bot fails without the shot at the orbs: a ball with no pickups can never open a door
    const blind = broken('S.got++;', 'S.got += 0;');
    const bf = solve(blind, 1, 24, 700);
    ok(!bf, 'if orbs counted for nothing the level is not cleared (so the clear check can fail)');
    // restore must be able to refuse
    const lax = broken('o.got !== got', 'false');
    const g = E.newLevel(1); g.got = 3;
    ok(E.restore(JSON.parse(JSON.stringify(g))) === null && lax.restore(JSON.parse(JSON.stringify(g))) !== null, 'a save whose orb count disagrees with its orbs is refused, and a lax restore would take it');
  }

  function testSave() {
    head('Rebound: saved levels');
    const S = E.newLevel(4);
    for (let i = 0; i < 300; i++) E.step(S, { dx: i % 120 < 60 ? 1 : 0, nudge: i % 90 === 3 ? 1 : 0 });
    const o = JSON.parse(JSON.stringify(E.snapshot(S)));
    const R = E.restore(o);
    ok(!!R && eq(R, S) && R !== o && !S.dead, 'a saved level comes back exactly as it was, as a copy');
    for (let i = 0; i < 200; i++) { E.step(R, { dx: 1, nudge: 0 }); E.step(S, { dx: 1, nudge: 0 }); }
    ok(eq(R, S), 'and plays on the same way');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(broke((x) => { x.v = 2; }) && broke((x) => { x.level = 21; }) && broke((x) => { x.level = '4'; }) && broke((x) => { x.level = 0; }), 'a wrong version or level is refused');
    ok(broke((x) => { x.x = 99999; }) && broke((x) => { x.y = NaN; }) && broke((x) => { x.vx = -3; }) && broke((x) => { x.vx = 9999; }), 'a ball off the level or at an impossible speed is refused');
    ok(broke((x) => { x.orb = [1]; }) && broke((x) => { x.orb[0] = 2; }) && broke((x) => { x.cr = null; }) && broke((x) => { x.got = x.got + 1; }), 'damaged orb or slab lists are refused');
    ok(broke((x) => { x.dead = 'spike'; }) && broke((x) => { x.won = true; }), 'a finished level is not a save');
    ok(E.restore(null) === null && E.restore('x') === null && E.restore({}) === null && E.restore([]) === null && E.restore(undefined) === null, 'junk is refused');
  }

  function testPage() {
    head('Rebound: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'rebound');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/rebound/index.html', 'Rebound is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'rebound').length === 1, 'it is listed once');
    ok(LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names the game exactly as games.json does, in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'rebound');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/rebound/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html) && /ArrowLeft/.test(html) && /rb-zone/.test(html) && /C\.keyIs/.test(html), 'two touch zones first, keys second');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--rb-zone:/.test(fixed[1]), 'dark colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(rb[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 28, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 12 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['rbLevelN'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['rb-win', 'rb-gold', 'rb-streak'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /rb: 'rebound'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Rebound |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
  }

  return { testRules, testBotEarly, testBotLate, testIdle, testOpeningClimb, testMutations, testSave, testPage };
};
