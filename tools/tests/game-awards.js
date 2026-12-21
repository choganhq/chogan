'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1821: a game's own awards are one tap away in its bar.
  function testGameAwardsButton() {
    head('Game bar: this game\'s awards button (#1821)');
    const js = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const mount = (/mount: function \(\) \{[^]*?return ctx;\n      \},/.exec(js) || [''])[0];
    ok(mount.length > 0, 'found the game bar mount');
    ok(/Chogan\.achievements\.all\.filter\(function \(d\) \{ return Chogan\.achievements\.game\(d\.id\) === cfg\.id;/.test(mount), 'the button lists the awards whose game is this one');
    ok(/if \(mine\.length\)/.test(mount), 'a game without awards gets no button');
    ok(/data-awards/.test(mount) && /Chogan\.icon\('trophy', 22\)/.test(mount) && /Chogan\.t\('achievements'\)/.test(mount), 'a trophy button labelled with the core string, no new text');
    ok(/asReading\(function \(\) \{[^]*?Chogan\.achievements\.ready\(/.test(mount), 'the window pauses the game like help and waits for the award texts');
    ok(mount.indexOf('data-awards') < mount.indexOf('bar.appendChild(fsBtn)'), 'the fullscreen button stays last in the bar');
    ok(/@media \(max-width: 339px\)\s*\{\s*\.ch-gamebar \[data-awards\]\s*\{\s*display:\s*none/.test(css), 'the button steps aside on a 320px phone, where bars overflowed with it');
    ok(/\.ch-achs--one\s*\{\s*grid-template-columns:\s*1fr/.test(css), 'the window lists the awards in one column');
  }
  return { testGameAwardsButton };
};
