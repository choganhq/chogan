'use strict';
// Tile Tunes for small children (#1349, #1351, #1403): a "step by step" mode behind the gear
// where the column of tiles moves only on a right tap, and a wrong tap only sounds unless
// "mistakes don't lose" is switched off. It leaves bests, the endless record and the daily alone.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  function testTileTunesStill() {
    head('Tile Tunes: step by step (#1349, #1351, #1403)');
    const E = loadEngine('tiletunes', 'TileTunesEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/tiletunes/index.html'), 'utf8');

    const S = E.newGame({ song: 'ode', speed: 'normal', still: true });
    ok(S.still === true && S.wait === true, 'a still game starts, and waits');
    const lane = () => E.next(S).lane;
    const wrong = () => E.tap(S, (lane() + 1) % 4);
    const first = wrong();
    ok(first.type === 'wrong' && first.lost === false && S.miss === 0, 'a wrong tap before the first tile sounds wrong and costs nothing');
    ok(E.tap(S, lane()).type === 'hit' && S.i === 1, 'a right tap brings the next tile');
    const pos = S.pos;
    ok(S.wait === true && E.tick(S, 60) === null && S.pos === pos && S.miss === 0, 'the tiles never move, however long the child takes');
    for (let k = 0; k < 20; k++) wrong();
    ok(S.i === 1 && S.miss === 0 && S.over === null, 'twenty wrong taps do not end the song');
    ok(E.valid(S) && E.valid(JSON.parse(JSON.stringify(S))), 'a still game can be saved and read back');
    E.pause(S);
    ok(S.pos === pos && E.valid(S), 'a pause leaves it as it was');
    ok(!E.valid(Object.assign({}, S, { miss: 1 })) && !E.valid(Object.assign({}, S, { wait: false })) && !E.valid(Object.assign({}, S, { still: 'yes' })) && !E.valid(Object.assign({}, S, { endless: true, done: 0, songs: 0 })), 'a damaged still save is refused');

    // every song can be tapped through, repeated notes and all, without the board moving
    let played = 0;
    const stuck = [];
    for (const song of E.SONGS) {
      const G = E.newGame({ song: song.id, still: true });
      const n = E.chart(song.id).notes.length;
      for (let k = 0; k < n && !G.over; k++) E.tap(G, E.next(G).lane);
      const R = E.result(G);
      if (!(R.won && R.still && R.stars === 0 && R.hits === n)) stuck.push(song.id);
      played++;
    }
    ok(played === E.SONGS.length && played >= 8 && !stuck.length, 'every song can be finished, with no stars (' + played + ' songs' + (stuck.length ? '; failed: ' + stuck.join(', ') : '') + ')');

    const both = E.newGame({ song: 'ode', still: true, endless: true });
    ok(both.endless === true && both.still === undefined, 'endless play is never a still game');
    const plain = E.newGame({ song: 'ode' });
    ok(plain.still === undefined && E.tap(plain, (E.next(plain).lane + 1) % 4).type === 'none' && E.result(plain).still === false, 'the ordinary game is unchanged');

    // #1403: the whole column is on the board, one row per tile, and steps on with each tap
    const C1 = E.newGame({ song: 'ode', still: true });
    const col = () => (E.column ? E.column(C1) : []);
    ok(col().length === E.VIEW + 1 && col().every((x, k) => x.row === k && x.i === k), 'the coming tiles are all in the column before the first tap');
    E.tap(C1, E.next(C1).lane);
    ok(col().length === E.VIEW + 2 && col()[0].row === -1 && col()[1].row === 0 && col()[1].i === 1, 'a right tap steps the column on by one row');
    ok(/if \(S\.still\) \{ drawSteps\(g, P, V, pad, now\); return; \}/.test(html) && /E\.column\(S\)\.forEach/.test(html), 'the board draws that column');

    // #1403: with "mistakes don't lose" off, three wrong taps end the song
    const H = E.newGame({ song: 'ode', still: true, forgive: false });
    const miss = () => E.tap(H, (E.next(H).lane + 1) % 4);
    ok(miss().type === 'none' && H.miss === 0, 'a stray tap before the first tile is no slip');
    E.tap(H, E.next(H).lane);
    miss(); miss();
    ok(H.miss === 2 && H.over === null && E.valid(JSON.parse(JSON.stringify(H))), 'two slips are counted and saved');
    ok(E.tick(H, 60) === null && H.miss === 2, 'and still nothing moves by itself');
    const third = miss();
    ok(third.lost === true && H.over === 'lost' && E.result(H).won === false && E.result(H).stars === 0 && E.valid(H), 'the third slip loses the song');
    ok(E.newGame({ song: 'ode', still: true }).strict === undefined && E.newGame({ song: 'ode', forgive: false }).strict === undefined, 'mistakes are free by default, and the switch means nothing in the moving game');
    ok(!E.valid(Object.assign({}, E.newGame({ song: 'ode' }), { strict: true })), 'a moving game never carries it');
    ok(/forgive: prefs\.forgive !== false \}\);/.test(html) && /prefs\.forgive = v; ctx\.store\.set\('prefs', prefs\);/.test(html) && /\[stillRow, forgiveRow, /.test(html), 'the second switch is behind the gear, on unless turned off');
    ok(/tSlips\.hidden = !!S\.still && !S\.strict;/.test(html), 'the slip dots show when mistakes count');

    // the page: behind the gear, off in the daily song, and nothing recorded
    ok(/still: !!prefs\.still, forgive: prefs\.forgive !== false \}\);/.test(html) && /S = daily \? E\.newGame\(\{ song: dailySong\(daily\), speed: 'normal' \}\) :/.test(html), 'the daily song never takes the still mode');
    ok(/C\.t\('ttStill'\)/.test(html) && /prefs\.still = v; ctx\.store\.set\('prefs', prefs\);/.test(html) && /dailyDate \? \[tBadge, tNotes, tSlips\] : \[tBadge, tNotes, tSlips, gear\]/.test(html), 'the switch is behind the gear, which the daily song does not have');
    // the still sheet leaves headers out, and ui.modal throws on a null in its body: the gear would not open again
    ok(/list\n      \]\.filter\(Boolean\)/.test(html), 'the entries left out of the still sheet are dropped before the dialog is built');
    const a = html.indexOf('function finishStill('), b = html.indexOf('function finishEndless(');
    const body = a > 0 && b > a ? html.slice(a, b) : '';
    ok(body.length > 100 && !/achievements|best\[|endlessBest|'best'|'endless'|coins:|points:|stars:|timeMs|C\.stats/.test(body), 'finishing it writes no best, record, award, star, coin or point');
    ok(/if \(R\.still\) \{ finishStill\(R\); return; \}/.test(html), 'a still song takes that finish and no other');
    ok(/\} else if \(S\.still && !S\.strict\) \{\s*\/\/[^\n]*\n\s*C\.feedback\('bad'\);\s*return;/.test(html), 'a wrong tap plays the wrong sound and nothing else');
    const help = html.slice(html.indexOf('function showHelp('), html.indexOf('function apply('));
    ok(help.length > 100 && !/ttStill/.test(help), 'the option is not in the help');
    const labelled = (html.match(/ttStill: '[^']+', ttStillNote: '[^']+', ttForgive: '[^']+', ttForgiveNote: '[^']+', /g) || []).length;
    ok(labelled === LOCALE_CODES.length, 'the labels exist in every language (' + labelled + ' of ' + LOCALE_CODES.length + ')');
  }
  return { testTileTunesStill };
};
