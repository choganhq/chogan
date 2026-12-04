'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, spawnSync, ROOT } = T;
  // #1110: attaching the build and the price from CI, against a fake App Store Connect
  function testAppStorePrepare() {
    head('App Store prepare (#1110)');
    const r = spawnSync('python3', [path.join(ROOT, 'tools/tests/appstore_fake.py')], { encoding: 'utf8' });
    let out = {};
    try { out = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (e) { out = {}; }
    const normal = out.normal || {}, priced = out.priced || {}, missing = out.missing || {}, hollow = out.hollow || {};
    ok(normal.exit === 0 && normal.version === /APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'www/version.js'), 'utf8'))[1] && normal.build === 'build-now', 'the version takes APP_VERSION and the build numbered APP_VERSION_CODE (' + (r.stderr || '').slice(-200) + ')');
    ok(normal.price === 'free-point' && priced.exit === 0 && priced.price === null, 'a free price is set only when the app has none');
    ok(hollow.exit === 0 && hollow.price === 'free-point', 'a price schedule with no price in it counts as no price');
    const said = (normal.empty || []).join('\n');
    ok(!/copyright/.test(said) && /contactPhone/.test(said) && !/contactEmail/.test(said) && /keywords/.test(said) && !/description/.test(said), 'the report names the fields still empty, not the filled ones (' + said + ')');
    ok(missing.exit === 1 && missing.writes === 0, 'with no processed build for this version nothing is written');
    ok(normal.copyright === '2026 Chogan (choganhq)' && normal.category === 'GAMES' && priced.copyright === null && priced.category === null, 'the copyright and the Games category are set only where empty');
    ok(normal.submitted === false && normal.leaked === false, 'nothing is submitted for review and no contact reaches the public log');
  }
  return { testAppStorePrepare };
};
