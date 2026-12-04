// The unattended runs ran on Opus around the clock and took a large share of the plan (#1478).
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testWatchModel() {
    head('watcher model');
    const sh = fs.readFileSync(path.join(ROOT, 'tools', 'watch', 'watch.sh'), 'utf8');
    const models = sh.match(/--model\s+\S+/g) || [];
    ok(models.length === 1 && models[0] === '--model claude-sonnet-5-5',
      'the watcher starts its run on Sonnet (' + models.join(', ') + ')');
  }
  return { testWatchModel };
};
