'use strict';
// #1664: at 640x360 the flex column shrank the disc row and it spilled over the goal sentence.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testHanoiGoalRoom() {
    head('Tower of Hanoi: the goal sentence is not covered sideways (#1664)');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/hanoi/index.html'), 'utf8');
    ok(/@container game \(min-aspect-ratio: 5 \/ 4\) \{[\s\S]*?\.hn-top \{ flex: none; \}/.test(html), 'the disc row keeps its height in the side column');
  }
  return { testHanoiGoalRoom };
};
