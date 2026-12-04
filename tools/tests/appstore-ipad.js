/* The App Store refuses an app that runs on iPad without 13-inch screenshots (#1110). */
'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testAppStoreIpadShots() {
    head('App Store iPad screenshots (#1110)');
    const dir = path.join(ROOT, 'fastlane/metadata/ios/en-US/screenshots/ipad');
    const shots = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.png')) : [];
    ok(shots.length === 8, 'eight iPad screenshots are kept (' + shots.length + ')');
    const sizes = shots.map(f => { const b = fs.readFileSync(path.join(dir, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); });
    ok(sizes.length > 0 && sizes.every(s => s === '2064x2752'), 'each is 2064x2752 (' + sizes.join(' ') + ')');
    const asc = fs.readFileSync(path.join(ROOT, 'tools/apple-asc.py'), 'utf8');
    ok(/APP_IPAD_PRO_3GEN_129/.test(asc) && /APP_IPHONE_67/.test(asc), 'listing uploads the iPad set as well as the iPhone one');
  }
  return { testAppStoreIpadShots };
};
