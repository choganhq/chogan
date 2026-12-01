'use strict';
// Tile Tunes for small children (#1349, #1351): a "no scrolling" mode behind the gear where
// the tiles stand still, the next appears after a right tap and a wrong tap only sounds.
// It leaves the song bests, the endless record and the daily song alone.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  function testTileTunesStill() {
    head('Tile Tunes: no scrolling (#1349, #1351)');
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

    // the page: behind the gear, off in the daily song, and nothing recorded
    ok(/still: !!prefs\.still \}\);/.test(html) && /S = daily \? E\.newGame\(\{ song: dailySong\(daily\), speed: 'normal' \}\) :/.test(html), 'the daily song never takes the still mode');
    ok(/C\.t\('ttStill'\)/.test(html) && /prefs\.still = v; ctx\.store\.set\('prefs', prefs\);/.test(html) && /if \(!dailyDate\) ctx\.button\(\{ icon: 'gear'/.test(html), 'the switch is behind the gear, which the daily song does not have');
    // the still sheet leaves headers out, and ui.modal throws on a null in its body: the gear would not open again
    ok(/list\n      \]\.filter\(Boolean\)/.test(html), 'the entries left out of the still sheet are dropped before the dialog is built');
    const a = html.indexOf('function finishStill('), b = html.indexOf('function finishEndless(');
    const body = a > 0 && b > a ? html.slice(a, b) : '';
    ok(body.length > 100 && !/achievements|best\[|endlessBest|'best'|'endless'|coins:|points:|stars:|timeMs|C\.stats/.test(body), 'finishing it writes no best, record, award, star, coin or point');
    ok(/if \(R\.still\) \{ finishStill\(R\); return; \}/.test(html), 'a still song takes that finish and no other');
    ok(/\} else if \(S\.still\) \{\s*\/\/[^\n]*\n\s*C\.feedback\('bad'\);\s*return;/.test(html), 'a wrong tap plays the wrong sound and nothing else');
    const help = html.slice(html.indexOf('function showHelp('), html.indexOf('function apply('));
    ok(help.length > 100 && !/ttStill/.test(help), 'the option is not in the help');
    const labelled = (html.match(/ttStill: '[^']+', ttStillNote: '[^']+', /g) || []).length;
    ok(labelled === LOCALE_CODES.length, 'the labels exist in every language (' + labelled + ' of ' + LOCALE_CODES.length + ')');
  }
  return { testTileTunesStill };
};
