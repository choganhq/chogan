/* Apple checks a screenshot after the upload returns, so one early look misses a rejection (#1476). */
const { spawnSync } = require('child_process');

module.exports = function (T) {
  const { ok, head, path, ROOT } = T;

  function testDelivery() {
    head('App Store screenshot delivery (#1476)');
    const run = states => spawnSync('python3', ['-B', '-c', [
      'import json, sys, time, types',
      'sys.modules["jwt"] = types.ModuleType("jwt"); m = types.ModuleType("asc"); m.__file__ = sys.argv[1]',
      'exec(open(sys.argv[1], encoding="utf-8").read().rsplit("main()", 1)[0], m.__dict__)',
      'steps = json.loads(sys.argv[2]); time.sleep = lambda s: None',
      'def call(*a, **k):',
      '    st = steps.pop(0) if len(steps) > 1 else steps[0]',
      '    return 200, {"data": [{"id": "1", "attributes": {"assetDeliveryState": {"state": st}}}]}',
      'm.call = call',
      'if not hasattr(m, "wait_delivery"): sys.exit(3)',
      'm.wait_delivery("set")'
    ].join('\n'), path.join(ROOT, 'tools', 'apple-asc.py'), JSON.stringify(states)], { encoding: 'utf8' });
    ok(run(['UPLOAD_COMPLETE', 'COMPLETE']).status === 0, 'an image that completes later passes');
    const late = run(['UPLOAD_COMPLETE', 'FAILED']);
    ok(late.status === 1 && late.stdout.includes('FAILED'), 'an image rejected later fails the run (' + late.status + ')');
    ok(run(['UPLOAD_COMPLETE']).status === 1, 'an image that never completes fails the run');
  }

  return { testDelivery };
};
