'use strict';
// #1630 play-test: dark's bot only counted pieces and let the king walk out of almost every
// game, at hard too. Its evaluation now sees shut corners and the king's next-move lines.
module.exports = function (T) {
  const { ok, head, loadEngine } = T;

  function testHnefataflBot() {
    head('Hnefatafl: the dark bot (#1630)');
    const E = loadEngine('hnefatafl', 'HnefataflEngineFactory');
    const FILES = 'abcdefghijk';
    const sq = (s) => (11 - Number(s.slice(1))) * 11 + FILES.indexOf(s[0]);
    const board = (dark, light, king) => {
      const b = new Array(121).fill(0);
      [[dark, 1], [light, 2], [king, 3]].forEach(([l, v]) => { if (l) l.split(' ').forEach((s) => { b[sq(s)] = v; }); });
      return b;
    };
    // scored from dark's side: more is better for dark
    const forDark = (dark, light, king) => E.evaluate(board(dark, light, king), 1);
    const lightMen = 'e6 g6 f5 f7';

    // b10 shuts a11 with c11 and a9 and cannot be taken against the corner; b11 can
    const seal = forDark('b10 k5', lightMen, 'f6'), touch = forDark('b11 k5', lightMen, 'f6');
    ok(seal - touch >= 4, 'a piece on the diagonal that shuts a corner is worth more than one touching the corner (' + seal + ' against ' + touch + ')');
    const shut = forDark('c11 b10 a9 k5', lightMen, 'f6'), open = forDark('c11 b10 a8 k5', lightMen, 'f6');
    ok(shut - open >= 20, 'a corner shut by all three pieces is worth far more than two of them (' + shut + ' against ' + open + ')');

    // the king on d4 reaches d1, which looks at a1 and k1 both; a piece on d2 takes that away
    const blocked = forDark('d2 a7 k7 g11 e11', '', 'd4'), loose = forDark('h8 a7 k7 g11 e11', '', 'd4');
    ok(blocked - loose >= 25, 'taking away a square from which the king would see two corners counts (' + blocked + ' against ' + loose + ')');

    // a king beside a corner is on the edge, cannot be taken there and steps in next move: the
    // search must see that as lost for dark, not as one line it can still block (medium let the
    // king reach j1 and lost in 26 moves)
    const beside = board('k2 e5 e7', 'c3', 'j1'), far = board('k2 e5 e7', 'c3', 'h3');
    const t = E.terminal ? E.terminal(beside, 1, 0) : null;
    ok(t !== null && t <= -50000, 'dark to move with the king beside a corner has lost (' + t + ')');
    ok(!!E.terminal && E.terminal(far, 1, 0) === null && E.terminal(board('k2', 'c3', 'f6'), 1, 0) === null, 'a king further off is still in play');

    // one open line nobody can block is as lost as two: the king took the blocker on k2
    // against the corner and no dark piece could reach k2 again
    const none = E.terminal ? E.terminal(board('k5 f3 e1', 'c7', 'k3'), 1, 0) : null;
    const can = E.terminal ? E.terminal(board('k5 f3 e1 c2', 'c7', 'k3'), 1, 0) : 0;
    ok(none !== null && none <= -50000 && can === null, 'a line no dark piece can reach is lost, one it can block is not (' + none + ', ' + can + ')');
  }
  return { testHnefataflBot };
};
