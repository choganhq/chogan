'use strict';
// #2021: on Android the sort list opened as a system window in the system colours.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  function testSortPicker() {
    head('The sort choices are the app\'s own dialog, not a system <select> (#2021)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok(!/el\('select',\s*\{\s*class:\s*'ch-sort'/.test(html), 'no sort control is a <select>');
    ok((html.match(/sortPicker\((SORTS|AWARD_SORTS),/g) || []).length === 2, 'the games and the awards sorts both use the picker');
    const m = /\/\* ==== SORT PICKER START ==== \*\/([\s\S]*?)\/\* ==== SORT PICKER END ==== \*\//.exec(html);
    ok(!!m, 'index.html has the picker block');
    if (!m) return;
    function node(tag, props, kids) {
      const n = { tag, attrs: {}, kids: (kids || []).filter(Boolean), on: {}, textContent: (props && props.text) || '',
        setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, f) { this.on[k] = f; } };
      Object.assign(n.attrs, props);
      return n;
    }
    const dialogs = [], picked = [], focused = [];
    const ctx = { el: node, setTimeout: (f) => f(), C: { t: (k) => 't:' + k, feedback() {}, icon: () => node('svg'),
      ui: { focusKeep: (n) => focused.push(n),
        modal(o) { const d = { o, closed: null, box: {}, close(via) { d.closed = via; o.onClose(via); } }; dialogs.push(d); return d; } } } };
    vm.createContext(ctx);
    vm.runInContext(m[1], ctx);
    const btn = ctx.sortPicker(['default', 'name'], { default: 'sortDefault', name: 'sortName' }, 'default', (v) => picked.push(v));
    ok(btn.tag === 'button' && btn.attrs['aria-haspopup'] === 'dialog', 'the control is a button that opens a dialog');
    ok(btn.kids[0].textContent === 't:sortDefault' && /sortDefault/.test(btn.attrs['aria-label']), 'it names the sort in use');
    btn.on.click();
    const opts = () => dialogs[dialogs.length - 1].o.body.kids;
    ok(dialogs.length === 1 && opts().length === 2 && dialogs[0].o.closeButton === true, 'the dialog lists every sort and can be closed');
    ok(opts().map((o) => o.attrs['aria-checked']).join() === 'true,false', 'the one in use is checked');
    ok(focused[0] === opts()[0], 'and holds the focus');
    opts()[1].on.click();
    ok(picked.join() === 'name' && dialogs[0].closed === 'action', 'choosing one applies it and closes');
    ok(btn.kids[0].textContent === 't:sortName' && focused[focused.length - 1] === btn, 'the button shows it and gets the focus back');
    btn.on.click();
    opts()[1].on.click();
    ok(picked.length === 1, 'choosing the one in use changes nothing');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    ok(/\.ch-sortopt \{[^}]*min-height: 48px[^}]*color: var\(--c-text\)[^}]*background: var\(--c-surface\)/.test(css), 'the choices use the theme\'s surface and text and a 48px target');
  }
  return { testSortPicker };
};
