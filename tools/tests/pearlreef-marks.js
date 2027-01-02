'use strict';
// #2131: a player's own guesses on hidden creatures, and the magnified board. The guesses are
// tested as rules first (they walk with their creature and go with it), then both are played
// with real touches in Chrome.
const reefPage = require('../reef-page.js');

module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('pearlreef', 'ReefEngineFactory');
  const J = JSON.stringify;
  const has = typeof E.carryMarks === 'function' && typeof E.keepMarks === 'function' && typeof E.unseen === 'function';
  // pieces: [post, side, kind]
  const pos = (list, turn) => {
    const S = { mode: 'setup', open: false, board: [], down: [], floor: [], moved: [], turn: turn || 1, quiet: 0, plies: 0, swap: false, first: false, shown: [false, false, false], result: null, history: [], last: null };
    for (let i = 0; i < 60; i++) { S.board.push(0); S.down.push(false); S.floor.push(0); S.moved.push(false); }
    list.concat([[55, 1, 2], [4, 2, 2]]).forEach((q) => { S.board[q[0]] = q[1] * 100 + q[2]; });
    return S;
  };
  const after = (S, marks, from, to, me) => { const r = E.apply(S, { from, to }); return r && E.carryMarks(S, marks, r, me || 1); };

  // a fixed game in which the computer, as side 2, moves a front creature that never met anyone
  const L1 = E.autoLayout(1, rng(3)), L2 = E.autoLayout(2, rng(4));
  const S0 = E.newSetup(L1, L2);
  const quiet = E.actions(S0, 1).filter((m) => !S0.board[m.to]);
  const session = (over) => ({ session: { s: Object.assign({ mode: 'ai', game: 'setup', level: 'easy', open: false, elapsed: 1000, start: [L1, L2], moves: [] }, over) } });

  return {
    testPearlReefMarkRules() {
      head('Pearl Reef: a guess walks with its creature and goes with it (#2131)');
      ok(has, 'the engine knows guesses');
      if (has) {
        ok(J(after(pos([[25, 2, 5], [40, 1, 3]], 2), { 25: 7, 4: 14 }, 25, 30)) === J({ 4: 14, 30: 7 }), 'a creature that steps takes its guess along, the others stay');
        ok(J(after(pos([[25, 2, 5], [30, 1, 3]], 2), { 25: 7 }, 25, 30)) === J({ 30: 7 }), 'one that wins carries it to the post it took');
        ok(J(after(pos([[25, 2, 3], [30, 1, 5]], 2), { 25: 7 }, 25, 30)) === '{}', 'one that loses its challenge takes the guess out of the game');
        ok(J(after(pos([[25, 2, 3], [30, 1, 5]], 1), { 25: 7 }, 30, 25)) === '{}', 'a captured creature too');
        ok(J(after(pos([[25, 2, 6], [30, 1, 5]], 1), { 25: 7 }, 30, 25)) === J({ 25: 7 }), 'one that holds its post keeps the guess');
        ok(J(after(pos([[25, 2, 5], [30, 1, 5]], 1), { 25: 7 }, 30, 25)) === '{}', 'and when both leave, so does the guess');
        ok(J(after(pos([[25, 2, 9], [30, 1, 10], [1, 2, 12]], 1), { 25: 9, 1: 11 }, 30, 25)) === '{}', 'a pearl shown by the loss of its whale needs no guess');
        const S = pos([[25, 2, 5], [30, 1, 3]], 1);
        ok(J(E.keepMarks(S, { 25: 7, 30: 5, 10: 3, 4: 99, '-1': 2, x: 2, 55: 'a' }, 1)) === J({ 25: 7 }), 'a damaged list keeps only real guesses on hidden creatures');
        ok(J(E.keepMarks(S, null, 1)) === '{}' && J(E.keepMarks(S, { 30: 4, 25: 4 }, 2)) === J({ 30: 4 }), 'and each player has their own side of it');
        S.open = true;
        ok(!E.unseen(S, 25, 1), 'with open pieces there is nothing to guess');
        // the computer must not learn from them: nothing of the guesses lies in its state
        ok(!/marks/i.test(E.aiMove.toString() + E.guess.toString() + E.apply.toString()), 'the computer and the rules never look at the guesses');
      }
      const html = fs.readFileSync(path.join(ROOT, 'www/games/pearlreef/index.html'), 'utf8');
      const KEYS = ['markT', 'markNone', 'mCare', 'mAsk', 'mBig', 'mSmall', 'zoomIn', 'zoomOut', 'zoomTap', 'rulesMarks', 'rulesZoom'];
      ok(LOCALE_CODES.length >= 14, 'there are languages to check');
      LOCALE_CODES.forEach((l) => {
        const block = (html.match(new RegExp('\\n      ' + l + ': \\{\\n([\\s\\S]*?)\\n      \\}')) || [])[1] || '';
        const gone = KEYS.filter((k) => !new RegExp('\\b' + k + ": '[^']+'").test(block));
        ok(!gone.length, l + ' has every new text (missing: ' + gone.join(', ') + ')');
      });
    },

    async testPearlReefMarksByTouch() {
      head('Pearl Reef: guesses and the magnified board under a real finger (#2131)');
      await reefPage(T, async (pg) => {
        // where a post is on the page now, read through the window the board shows
        const at = (p) => pg.ev(`(function () { var s = document.querySelector('.pr-svg'), r = s.getBoundingClientRect(), v = s.getAttribute('viewBox').split(' ').map(Number);
          var row = Math.floor(${p} / 5), x = (${p} % 5) * 72 + 36, y = 31 + row * 50 + (row > 5 ? 28 : 0); return [r.left + (x - v[0]) / v[2] * r.width, r.top + (y - v[1]) / v[3] * r.height]; })()`);
        const tapPost = async (p) => { const q = await at(p); await pg.tap(q[0], q[1]); };
        const view = () => pg.ev("document.querySelector('.pr-svg').getAttribute('viewBox').split(' ').map(Number)");
        // the posts of a list that lie outside the window, with room for the whole creature
        const outside = async (list) => {
          const v = await view(), out = [];
          for (const p of list) { const q = [(p % 5) * 72 + 36, 31 + Math.floor(p / 5) * 50 + (p > 29 ? 28 : 0)]; if (q[0] - 24 < v[0] || q[0] + 24 > v[0] + v[2] || q[1] - 24 < v[1] || q[1] + 24 > v[1] + v[3]) out.push(p); }
          return out;
        };
        const slips = () => pg.ev("[].map.call(document.querySelectorAll('.pr-svg .pr-slip'), function (e) { return +e.getAttribute('data-mark'); })");
        const panel = () => pg.ev("!!document.querySelector('.ch-scrim .pr-marks')");
        const saved = () => pg.ev("JSON.parse(localStorage.getItem('chogan.pearlreef.session')).s");
        const code = (n) => `document.querySelector('.pr-marks [data-code="${n}"]')`;
        const gone = () => pg.until("!document.querySelector('.ch-scrim')");
        const magnifier = "document.querySelector('.pr-zoom')";

        // ---- guesses; the save here is one from before this change, without any
        await pg.open(session());
        ok((await slips()).length === 0 && (await saved()).moves.length === 0, 'an older save opens, with no guesses');
        const front = [25, 26, 27, 28, 29].find((p) => S0.board[p]);
        await tapPost(front);
        ok(await panel(), 'a tap on a hidden creature opens the panel');
        ok(await pg.ev("document.querySelectorAll('.pr-marks button').length") === 16, 'with sixteen marks');
        await pg.sleep(300);
        await pg.tapOn(code(7)); await gone();
        ok(J(await slips()) === '[7]', 'the chosen mark lies on the board (' + J(await slips()) + ')');
        ok(J((await saved()).marks) === J([{ [front]: 7 }, {}]), 'and in the save (' + J((await saved()).marks) + ')');
        await pg.reload();
        ok(J(await slips()) === '[7]', 'it is there again after a reload');
        await tapPost(front); await pg.sleep(300);
        ok(await pg.ev(`${code(7)}.getAttribute('aria-pressed')`) === 'true', 'the panel shows the mark in place');
        await pg.tapOn(code(14)); await gone();
        ok(J(await slips()) === '[14]', 'another mark takes its place');
        await tapPost(front); await pg.sleep(300);
        await pg.tapOn("[].filter.call(document.querySelectorAll('.ch-scrim button'), function (b) { return b.textContent === 'Clear the mark'; })[0]"); await gone();
        ok((await slips()).length === 0 && J((await saved()).marks) === '[{},{}]', 'and it can be cleared');

        // ---- every front creature marked, then the computer moves one of them
        const all = {}; for (let p = 0; p < 30; p++) if (S0.board[p]) all[p] = 1 + p % 9;
        await pg.open(session({ marks: [all, {}] }));
        ok((await slips()).length === 25, 'saved marks are all drawn');
        const mv = quiet[0];
        await tapPost(mv.from); await pg.sleep(450); await tapPost(mv.to);
        ok(await pg.until("JSON.parse(localStorage.getItem('chogan.pearlreef.session')).s.moves.length === 2", 100), 'a move by touch still works, and the computer answers');
        const s = await saved(), a = s.moves[1], took = E.newSetup(L1, L2);
        E.apply(took, { from: s.moves[0][0], to: s.moves[0][1] });
        const res = E.apply(took, { from: a[0], to: a[1] });
        const held = res.out === 'move' || res.out === 'win';
        ok(s.marks[0][a[0]] === undefined && s.marks[0][a[1]] === (held ? all[a[0]] : undefined), 'the mark went with the creature the computer moved (' + J(a) + ' ' + res.out + ')');

        // ---- the magnifier
        await pg.open(session());
        ok(J(await view()) === '[0,0,360,640]', 'the board starts whole');
        await pg.tapOn(magnifier); await pg.sleep(300);
        let v = await view();
        ok(v[2] < 200 && v[3] < 360, 'the magnifier enlarges the board (' + J(v) + ')');
        const box = await pg.ev("(function () { var r = document.querySelector('.pr-svg').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()");
        const mid = [box[0] + box[2] / 2, box[1] + box[3] / 2];
        await pg.drag(mid, [mid[0], mid[1] + 90]);
        let w = await view();
        ok(Math.abs((v[1] - w[1]) - 90 / box[3] * v[3]) < 12 && w[2] === v[2], 'one finger drags it along with itself (' + J([v, w]) + ')');
        ok(!(await panel()) && !(await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length")), 'and the drag neither chooses nor marks');
        // a move played on the magnified board
        const near = quiet.find((m) => Math.abs(m.from - m.to) === 5) || quiet[0];
        const q = await at(near.from);
        await pg.drag(mid, [mid[0] + mid[0] - q[0], mid[1] + mid[1] - q[1]]);
        await tapPost(near.from);
        ok(await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length") > 0, 'a tap on the magnified board chooses the creature under it');
        await tapPost(near.to);
        ok(J((await saved()).moves[0]) === J([near.from, near.to]), 'and the next tap moves it (' + J((await saved()).moves[0]) + ')');
        await pg.tapOn(magnifier); await pg.sleep(300);
        ok(J(await view()) === '[0,0,360,640]', 'the same button shows the whole board again');

        // ---- magnify on tap: a phone does it without being asked
        await pg.open(session());
        // a creature with a short reach: everything it can do fits an enlarged window
        const span = (p) => { const l = [p].concat(E.destinations(S0, p)), xs = l.map((n) => n % 5), ys = l.map((n) => Math.floor(n / 5)); return Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 0.7); };
        const small = quiet.slice().sort((m, n) => span(m.from) - span(n.from))[0];
        await tapPost(small.from); await pg.sleep(450);
        v = await view();
        ok(v[2] < 320, 'a tap on a creature enlarges the board round it (' + J(v) + ')');
        const inside = []; for (const p of [small.from].concat(E.destinations(S0, small.from))) { const c = await at(p); if (c[0] < box[0] || c[0] > box[0] + box[2] || c[1] < box[1] || c[1] > box[1] + box[3]) inside.push(p); }
        ok(!inside.length, 'with every post it can go to in the window (outside: ' + inside.join() + ')');
        await tapPost(small.to); await pg.sleep(300);
        ok(J((await saved()).moves[0]) === J([small.from, small.to]) && J(await view()) === '[0,0,360,640]', 'its move is played and the whole board comes back');

        // ---- a creature that can go far: the window is as wide as its farthest posts need. In a
        // game already under way, where the currents have opened
        const far = (() => {
          for (let n = 1; n < 400; n++) {
            const r = rng(n), A = [E.autoLayout(1, r), E.autoLayout(2, r)], G = E.newSetup(A[0], A[1]);
            for (let i = 0; i < 30 && !G.result; i++) E.apply(G, E.aiMove(G, 'easy', r));
            if (G.result || G.turn !== 1) continue;
            const p = E.actions(G, 1).map((m) => m.from).find((x) => { const t = E.destinations(G, x).map((d) => Math.floor(d / 5)); return Math.max(...t) - Math.min(...t) >= 7 && Math.max(...t) - Math.min(...t) < 9; });
            if (p !== undefined) return { G, A, p };
          }
          return null;
        })();
        ok(!!far, 'there is a creature with a long reach');
        const reach = [far.p].concat(E.destinations(far.G, far.p));
        const long = session({ start: far.A, moves: far.G.history });
        await pg.open(long);
        await tapPost(far.p); await pg.sleep(450);
        let miss = await outside(reach);
        ok(!miss.length, 'every post of a long reach is in the window (outside: ' + miss.join() + ')');
        await pg.open(long);
        await pg.tapOn(magnifier); await pg.sleep(300);
        // the window may not hold the creature yet: drag it to the middle, as a person would
        for (let n = 0; n < 3; n++) {
          const c = await at(far.p);
          await pg.drag(mid, [0, 1].map((i) => mid[i] + Math.max(-150, Math.min(150, mid[i] - c[i]))));
        }
        ok((await view())[2] < 200, 'the window is still the narrow one');
        await tapPost(far.p); await pg.sleep(450);
        miss = await outside(reach);
        ok(await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length") > 0 && !miss.length, 'also when the magnifier had opened it narrower (outside: ' + miss.join() + ')');

        // ---- the switch behind the gear turns it off, and that is remembered
        await pg.open(session());
        await pg.tapOn("document.querySelector('.pr-top .ch-badge')"); await pg.sleep(300);
        const sw = "[].filter.call(document.querySelectorAll('.ch-scrim [role=\"switch\"]'), function (b) { return b.offsetParent; }).pop()";
        ok(await pg.ev(`${sw}.getAttribute('aria-checked')`) === 'true', 'the switch behind the gear shows it on');
        await pg.tapOn(sw); await pg.sleep(100);
        ok(await pg.ev("localStorage.getItem('chogan.pearlreef.tapZoom')") === 'false', 'turning it off is kept');
        await pg.open(Object.assign(session(), { tapZoom: false }));
        await tapPost(small.from); await pg.sleep(450);
        ok(J(await view()) === '[0,0,360,640]' && await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length") > 0, 'and a tap then chooses on the whole board');

        // ---- two fingers, last: after a pinch this emulated Chrome sends the pages it opens next
        // no touches, only clicks (one driven by Playwright does not do it)
        await pg.open(session());
        await pg.pinch(mid, 80, 160);
        v = await view();
        ok(Math.abs(v[2] - 180) < 8, 'two fingers enlarge it as far as they part (' + J(v) + ')');
        ok(!(await panel()) && !(await pg.ev("document.querySelectorAll('.pr-svg [stroke=\"var(--pr-mark)\"]').length")), 'without choosing or marking');
        await pg.pinch(mid, 200, 60);
        ok(J(await view()) === '[0,0,360,640]', 'and bring it back');
      });
    }
  };
};
