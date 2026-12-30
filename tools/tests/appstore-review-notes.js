/* Apple asked for the answers to guideline 2.1 in the Notes field too (#1110). */
const { spawnSync } = require('child_process');

module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  function testReviewNotes() {
    head('App Store review notes (#1110)');
    const file = path.join(ROOT, 'fastlane/metadata/ios/review_notes.txt');
    const bytes = fs.existsSync(file) ? Buffer.byteLength(fs.readFileSync(file, 'utf8').trim()) : 0;
    ok(bytes > 0 && bytes <= 4000, 'the notes fit the 4000 byte field (' + bytes + ')');
    const run = keep => spawnSync('python3', ['-B', '-c', [
      'import sys, types',
      'sys.modules["jwt"] = types.ModuleType("jwt"); m = types.ModuleType("asc"); m.__file__ = sys.argv[1]',
      'exec(open(sys.argv[1], encoding="utf-8").read().rsplit("main()", 1)[0], m.__dict__)',
      'saved = {}; keep = sys.argv[2] == "keep"',
      'def call(method, path, body=None):',
      '    if method == "PATCH":',
      '        if keep: saved.update(body["data"]["attributes"])',
      '        return 200, {"data": {}}',
      '    if "appStoreReviewDetail" in path: return 200, {"data": {"id": "d", "attributes": dict(saved)}}',
      '    return 200, {"data": [{"id": "1", "attributes": {"appStoreState": "REJECTED"}}]}',
      'm.call = call',
      'if not hasattr(m, "review_notes"): sys.exit(3)',
      'm.review_notes()'
    ].join('\n'), path.join(ROOT, 'tools', 'apple-asc.py'), keep], { encoding: 'utf8' });
    ok(run('keep').status === 0, 'the notes are written and read back');
    ok(run('lose').status === 1, 'notes that do not read back fail the run');
  }

  return { testReviewNotes };
};
