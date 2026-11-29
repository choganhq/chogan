'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // The tappable mode badge is a <button class="ch-badge">; the core never reset the
  // browser's button look, so it showed a raised grey border and the system font.
  function testBadgeButton() {
    head('A badge that is a button looks like a badge');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const rule = (css.match(/\n\.ch-badge \{[^}]*\}/) || [''])[0];
    ok(rule.length > 0, 'the core has a .ch-badge rule');
    ok(/\n\s*border: 0;/.test(rule), '.ch-badge drops the button border');
    ok(/\n\s*font-family: inherit;/.test(rule), '.ch-badge takes the app font');
  }
  return { testBadgeButton };
};
