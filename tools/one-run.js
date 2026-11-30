// One test run at a time on a machine (#1375): tools/test.js uses every core, and several
// at once took the load on a 4-core host past 50. Same lock as tools/browser-check.sh.
// The process restarts itself under flock; CHOGAN_TEST_LOCK marks that it holds it.
'use strict';
const { spawnSync } = require('child_process');

module.exports = function () {
  if (process.env.CHOGAN_TEST_LOCK || spawnSync('flock', ['--version']).status !== 0) return;
  const lock = process.env.CHOGAN_LOCK_FILE || '/tmp/chogan-tests.lock';
  if (spawnSync('flock', ['-n', lock, 'true']).status !== 0) console.log('Waiting for another test run to finish…');
  const run = spawnSync('flock', ['-o', lock, process.execPath].concat(process.execArgv, process.argv.slice(1)),
    { stdio: 'inherit', env: Object.assign({}, process.env, { CHOGAN_TEST_LOCK: '1' }) });
  process.exit(run.status === null ? 1 : run.status);
};
