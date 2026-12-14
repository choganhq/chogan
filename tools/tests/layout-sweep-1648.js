'use strict';
// #1648: a layout sweep at 360x640 (fa) and 1280x800 (en) found controls and cards under
// the fold, cut names and a board that shrank when a message appeared. The geometry was
// proven in headless Chrome on the PR; these checks keep each cause from coming back.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  const src = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');

  function testWiderFallback1648() {
    head('Old WebViews turn Backgammon and Chain at the same 3 / 2 as container queries (#1648)');
    // the fallback, run for real on a fake game area: 1.3 is wide for the core (5 / 4)
    // but not for the boards that turn at 3 / 2
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  ui.hasContainerQueries = function');
    const end = core.indexOf('\n  // WebViews older than Chrome 88 drop aspect-ratio (#1303)', at);
    ok(at > 0 && end > at, 'chogan.js has ui.fitFallback to run');
    function classes(W, H) {
      const on = {};
      const main = { isConnected: true, clientWidth: W, clientHeight: H, addEventListener() {},
        classList: { toggle(c, v) { on[c] = !!v; } }, querySelectorAll: () => [] };
      const CSS = { supports: (p, v) => !/cq/.test(String(v)) };
      const sb = { ui: {}, CSS, window: { CSS, addEventListener() {} },
        document: { documentElement: { classList: { add() {} } } },
        getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0', getPropertyValue: () => '1' }) };
      vm.runInNewContext(core.slice(at, end), sb);
      sb.ui.fitFallback(main);
      return on;
    }
    if (at > 0 && end > at) {
      const a = classes(1300, 1000), b = classes(1600, 1000), c = classes(1000, 1000);
      ok(a['ch-wide'] === true && a['ch-wider'] === false, 'at 1.3 the area is wide (5 / 4) but not wider (3 / 2) (' + JSON.stringify(a) + ')');
      ok(b['ch-wide'] === true && b['ch-wider'] === true, 'at 1.6 it is both (' + JSON.stringify(b) + ')');
      ok(c['ch-wide'] === false && c['ch-wider'] === false, 'a square area is neither (' + JSON.stringify(c) + ')');
    }
    // every game whose own container query turns at 3 / 2 uses ch-wider without them
    const ids = T.games().map((g) => g.id).filter((id) => /@container game \(min-aspect-ratio: 3 \/ 2\)/.test(src(id)));
    for (const id of ['backgammon', 'chain', 'airhockey', 'pingpong', 'tower-defence']) ok(ids.indexOf(id) >= 0, id + ' turns at 3 / 2 (' + ids.join(', ') + ')');
    for (const id of ids) {
      const h = src(id);
      // ch-wide stays only beside a game's own 5 / 4 query (Tower Defence's short landscape)
      const has54 = /@container game \(min-aspect-ratio: 5 \/ 4\)/.test(h);
      // Shelem and Hokm add the core's ch-short to it: they turn only on a short area (#1657)
      ok(/\.ch-nocq \.ch-gamemain(?:\.ch-short)?\.ch-wider /.test(h) && (has54 || !/\.ch-nocq \.ch-gamemain\.ch-wide /.test(h)), id + ': the no-container-query twin of its 3 / 2 rule uses ch-wider, not the core\'s 5 / 4 ch-wide');
    }
    ok(/\.ch-nocq \.ch-gamemain\.ch-wider \.td-canvasbox \{ --fit-ar: calc\(15 \/ 10\);/.test(src('tower-defence')), 'tower-defence: the board lies on its side at 3 / 2 without container queries too');
  }

  function testLayoutRules1648() {
    head('Controls on screen, names whole, the board steady (#1648)');
    // Tower Defence: the note reserved 1.4em but its text inherited line-height 1.7
    const td = (src('tower-defence').match(/\.td-note \{([^}]*)\}/) || [])[1] || '';
    const lh = parseFloat((td.match(/line-height:\s*([\d.]+)\s*;/) || [])[1]);
    const mh = parseFloat((td.match(/min-height:\s*([\d.]+)em/) || [])[1]);
    ok(td.length > 0 && lh > 0 && mh >= lh - 0.001, 'tower-defence: the message row reserves a whole line (' + mh + 'em for a line of ' + lh + ')');

    // Battleship: the placing sea leaves room for the tray and the buttons
    const bs = src('battleship');
    ok(/wrap\.classList\.toggle\('bs-wrap--place', S\.phase === 'place'\)/.test(bs), 'battleship: the page marks the placing phase');
    const place = bs.match(/\.bs-wrap--place \.bs-box \{ max-width: min\([^;]*calc\(100vh - [\d.]+rem\)\); \}/g) || [];
    ok(place.length === 2, 'battleship: the placing sea is capped by the height left over, upright and on its side (' + place.length + ' rules)');

    // Gomoku, Go, Checkers: two equal halves cut the opponent's name
    for (const [id, p] of [['gomoku', 'gk'], ['go', 'go'], ['checkers', 'ck']]) {
      const r = (src(id).match(new RegExp('\\.' + p + '-player \\{([^}]*)\\}')) || [])[1] || '';
      ok(r.length > 0 && /flex: 1 1 auto;/.test(r) && !/flex: 1;/.test(r), id + ': each player box starts from its own name, not from half the row');
      // in the narrow side column of a 640x360 phone the boxes shrank below "You" and cut it
      // to "Y…": a box may not shrink under its name's longest word, and a long name wraps
      ok(r.length > 0 && !/min-width: 0/.test(r), id + ': a player box never shrinks below its own name');
      const n = (src(id).match(new RegExp('\\.' + p + '-player__name \\{([^}]*)\\}')) || [])[1] || '';
      ok(n.length > 0 && !/nowrap|ellipsis|min-width: 0/.test(n) && /overflow-wrap: break-word/.test(n), id + ': a long name wraps onto a second line instead of being cut');
    }

    // Shelem and Hokm: while a question is asked the table folds so the hand stays on screen
    for (const [id, p, box] of [['shelem', 'sh', 'askBox'], ['hokm', 'hk', 'pickBox']]) {
      const h = src(id);
      ok(new RegExp("wrap\\.classList\\.toggle\\('" + p + "-wrap--ask', ").test(h), id + ': the page marks the asking phase');
      ok(new RegExp('\\.' + p + '-wrap--ask \\.' + p + '-fan \\{ display: none; \\}').test(h) &&
        new RegExp('\\.' + p + '-wrap--ask \\.' + p + '-trick \\{ height: calc\\(var\\(--cw\\) \\* 1\\.4 \\+ 4px\\); \\}').test(h),
        id + ': while asking, the seats hide their backs and the empty trick is one card tall');
      ok(new RegExp('@container game \\(max-height: 600px\\) \\{\\s*\\.' + p + '-wrap \\{ gap: 4px; \\}').test(h), id + ': a short game area packs the rows closer');
    }

    // Hokm's trump pick kept two rows for five cards; Shelem's put-back filled three rows
    ok(/\.hk-wrap--ask \.hk-hand \{ min-height: 0; \}/.test(src('hokm')), 'hokm: the five-card trump pick does not keep room for a 13-card hand');
    ok(/wrap\.classList\.toggle\('sh-wrap--bury', S\.phase === 'widow' && S\.declarer === 0\)/.test(src('shelem')) && /\.sh-wrap--bury \.sh-trick \{ display: none; \}/.test(src('shelem')),
      'shelem: while four of sixteen cards are put back the empty trick gives way');

    // Peak: an odd last rival takes the middle of its row on wide screens
    ok(/\.pk-seat:last-child:nth-child\(odd\) \{ grid-column: 1 \/ -1; justify-self: center;/.test(src('peak')), 'peak: a lone last rival is centred');
  }
  return { testWiderFallback1648, testLayoutRules1648 };
};
