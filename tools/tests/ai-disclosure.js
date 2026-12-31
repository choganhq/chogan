'use strict';
// A player deleted the app on finding out it is made with AI help, because neither
// the store page, the README nor the app said so (#2081).
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testAiDisclosure() {
    head('The project says it is made with AI help (#2081)');
    const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const readme = read('README.md');
    ok(/### How Chogan is made\n\nChogan is designed and maintained by one person, with a lot of help from AI tools/.test(readme), 'README says it in English');
    ok(/### چوگان چطور ساخته می‌شود\n\n[^\n]*هوش مصنوعی/.test(readme), 'README says it in Persian');
    // how each language writes "AI"
    const AI = { fa: 'هوش مصنوعی', en: 'AI tools', zh: 'AI 工具', de: 'KI-Werkzeugen', es: 'herramientas de IA', pl: 'narzędzi AI', fr: 'outils d’IA',
      ar: 'الذكاء الاصطناعي', hi: 'AI टूल्स', ru: 'инструменты ИИ', pt: 'ferramentas de IA', it: 'strumenti di IA', el: 'τεχνητής νοημοσύνης', ca: 'eines d’IA' };
    const meta = 'fastlane/metadata/android';
    const dirs = fs.readdirSync(path.join(ROOT, meta)).filter((d) => fs.existsSync(path.join(ROOT, meta, d, 'full_description.txt')));
    const lacking = dirs.filter((d) => { const w = AI[d.slice(0, 2)]; return !w || !read(meta + '/' + d + '/full_description.txt').includes(w); });
    ok(dirs.length === 14 && !lacking.length, 'every store description says it (' + dirs.length + ' checked, lacking: ' + lacking.join(' ') + ')');
    ok(read('fastlane/metadata/ios/en-US/description.txt').includes(AI.en), 'the App Store description says it');
    const js = read('www/lib/chogan.js');
    const codes = [...js.slice(js.indexOf('var LOCALES = [')).split('];')[0].matchAll(/code: '(\w+)'/g)].map((m) => m[1]);
    const said = [...js.matchAll(/^ +aboutMade: '(.*)',$/gm)].map((m) => m[1]);
    const missing = codes.filter((c) => !AI[c] || said.filter((s) => s.includes(AI[c])).length !== 1);
    ok(codes.length >= 14 && said.length === codes.length && !missing.length, 'every app language has the About line (' + said.length + ' of ' + codes.length + ', missing: ' + missing.join(' ') + ')');
    ok(/id: 'pf-made', text: C\.t\('aboutMade'\)/.test(read('www/index.html')), 'the About card shows the line');
  }
  return { testAiDisclosure };
};
