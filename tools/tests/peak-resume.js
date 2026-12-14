'use strict';
// Coming back to a finished match of Skull King's Peak must not finish it again: the resume
// hook went on to next(), which ran endGame and counted the match and its coins once more.
module.exports = ({ ok, head, fs, path, vm, ROOT }) => ({
  testPeakResumeAfterEnd() {
    head('peak: returning to a finished match');
    const src = fs.readFileSync(path.join(ROOT, 'www/games/peak/index.html'), 'utf8');
    const line = src.split('\n').find((l) => l.trim().startsWith('C.onResume('));
    ok(!!line, 'the resume hook was found');
    const run = (over, turn) => {
      const calls = [];
      let hook = null;
      vm.runInNewContext(line, {
        C: { onResume: (fn) => { hook = fn; } }, E: { over: () => over }, S: { turn }, M: { startedAt: 0 }, pausedAt: 0,
        next: () => calls.push('next'), autoLast: () => calls.push('autoLast'),
      });
      hook();
      return calls.join();
    };
    ok(run(true, 2) === '', 'a match a rival ended is left alone');
    ok(run(true, 0) === '', 'a match that ended on your turn is left alone');
    ok(run(false, 2) === 'next', 'a rival\'s turn goes on after the return');
    ok(run(false, 0) === 'autoLast', 'your last card is still played for you after the return');
  },
});
