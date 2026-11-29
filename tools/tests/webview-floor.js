'use strict';
// The Android app asks for WebView 79 (#1313): below it the layout falls apart, so it shows
// www/old-webview.html. That page runs on the very engines that fail, and also after any
// failed main-page load, so it must work alone and always offer a way on.
const vm = require('vm');
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  function testWebViewFloor() {
    head('WebView floor and its update page (#1313)');
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8'));
    ok((cfg.android || {}).minWebViewVersion === 79, 'the app asks for WebView 79 (' + (cfg.android || {}).minWebViewVersion + ')');
    const rel = (cfg.server || {}).errorPath;
    const file = rel ? path.join(ROOT, 'www', rel) : '';
    const html = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    ok(html.length > 0, 'the error page exists in www (' + rel + ')');
    ok(!/<link[^>]+stylesheet|<script[^>]+src=/.test(html), 'it loads no shared style or script');
    ok(/href="index\.html"/.test(html), 'it always offers to open the app');
    const js = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
    ok(js.length > 0 && !/=>|`|\b(const|let|class|async)\b|\?\.|\?\?/.test(js), 'its script is ES5');
    function render(saved, device) {
      const els = {}, root = {};
      vm.runInNewContext(js, {
        localStorage: { getItem: () => saved },
        navigator: { language: device },
        document: { documentElement: root, getElementById: (id) => (els[id] = els[id] || {}) }
      });
      return { lang: root.lang, dir: root.dir, title: (els.title || {}).textContent, text: (els.text || {}).textContent, go: (els.go || {}).textContent };
    }
    ok(LOCALE_CODES.length > 0, 'there are languages to check');
    const titles = new Set();
    for (const c of LOCALE_CODES) {
      const r = js ? render(JSON.stringify({ lang: c }), 'en-US') : {};
      ok(r.lang === c && !!r.title && !!r.text && !!r.go && r.dir === (c === 'fa' || c === 'ar' ? 'rtl' : 'ltr'), c + ': the update page speaks it');
      titles.add(r.title);
    }
    ok(titles.size === LOCALE_CODES.length, 'every language has its own words (' + titles.size + ')');
    ok(!!js && render(null, 'de-AT').lang === 'de', 'with no saved choice it follows the device');
    ok(!!js && render('{broken', 'xx').lang === 'en', 'a broken save and an unknown device language give English');
  }
  return { testWebViewFloor };
};
