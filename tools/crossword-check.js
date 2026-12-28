#!/usr/bin/env node
// Checks the crossword content of one or more languages (#1590), for whoever writes a
// new www/games/crossword/words/<lang>.js: every level must build into one grid, every
// crossing must share a cell, and no clue may contain its own answer.
// A pack's optional `hard` set (#1981) is checked the same way, and may repeat no answer.
//   node tools/crossword-check.js fa en      check these languages
//   node tools/crossword-check.js --all      every language in LOCALES
//   SHOW=1 node tools/crossword-check.js fa  also print each grid
// Exit 0: all good. 1: a level fails. 2: cannot test (no such file, engine not found).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'www/games/crossword');

function engine() {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const m = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//);
  if (!m) return null;
  const box = { module: { exports: {} }, self: {} };
  vm.runInNewContext(m[1], box);
  return box.module.exports();
}

function pack(lang) {
  const file = path.join(DIR, 'words', lang + '.js');
  if (!fs.existsSync(file)) return null;
  const box = { self: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), box);
  return (box.self.CROSSWORD_WORDS || {})[lang] || null;
}

function locales() {
  const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
  const m = src.match(/LOCALES\s*=\s*\[([\s\S]*?)\];/);
  return m ? [...m[1].matchAll(/code:\s*'([a-z]+)'/g)].map(x => x[1]) : [];
}

// every problem with one language's file, as lines; [] when it is good. opts narrows the
// sets or passes a pack in, for the tests
function check(E, lang, show, opts) {
  const P = (opts && opts.pack) || pack(lang);
  if (!P) return { missing: true, errs: ['www/games/crossword/words/' + lang + '.js is missing or does not set CROSSWORD_WORDS.' + lang] };
  const sets = (opts && opts.sets) || (P.hard !== undefined ? ['levels', 'hard'] : ['levels']);
  const errs = [], counts = {};
  if (P.keys !== undefined && (!Array.isArray(P.keys) || !P.keys.length)) errs.push(lang + ': keys must be a list of key rows');
  const letters = {};
  (P.keys || []).forEach(r => Array.from(r).forEach(c => { letters[c] = 1; }));
  // answers already used: the whole normal set, then each hard one as it is met
  const used = {};
  E.parse(P).forEach(lv => lv.words.forEach(w => { used[w.cells.join('')] = 'the normal set'; }));
  let words = 0;
  sets.forEach(set => {
    const hard = set === 'hard', levels = E.parse(P, set), where = lang + (hard ? ' hard' : '');
    counts[set] = levels.length;
    if (levels.length < 8) errs.push(where + ': ' + levels.length + ' levels, at least 8 wanted');
    levels.forEach((lv, n) => {
      const t0 = Date.now(), L = E.build(lv), ms = Date.now() - t0;
      words += lv.words.length;
      const tag = where + ' level ' + (n + 1) + ' "' + lv.title + '"';
      if (lv.words.length < 6 || lv.words.length > 14) errs.push(tag + ': ' + lv.words.length + ' words, 6 to 14 wanted');
      E.validate(lv, L, P).forEach(e => errs.push(tag + ': ' + e));
      if (hard) lv.words.forEach(w => {
        const a = w.cells.join('');
        if (used[a]) errs.push(tag + ': "' + w.answer + '" is already in ' + used[a]);
        used[a] = 'hard level ' + (n + 1);
      });
      // a cell the keyboard cannot type would make the level unsolvable
      if (P.keys) lv.words.forEach(w => w.cells.forEach(c => { if (!letters[c]) errs.push(tag + ': "' + w.answer + '" needs "' + c + '", which is not on the keyboard'); }));
      if (ms > 1500) errs.push(tag + ': took ' + ms + ' ms to build, keep it under 1500');
      if (show && L) {
        console.log('\n' + tag + ' (' + L.w + '×' + L.h + ', ' + ms + ' ms)');
        for (let y = 0; y < L.h; y++) {
          let row = '';
          for (let x = 0; x < L.w; x++) { const c = L.grid[y * L.w + x]; row += (c === null ? '·' : c) + ' '; }
          console.log('  ' + row);
        }
      }
    });
  });
  if (lang === 'fa') {
    // Persian is written with Persian ye and kaf; the Arabic forms look the same and
    // would make a typed ی never match
    if (/[يك]/.test(P.levels + (P.hard || ''))) errs.push('fa: Arabic ي or ك in the content, use ی and ک');
  }
  return { levels: counts.levels || 0, hard: counts.hard || 0, words, errs };
}

function main() {
  const args = process.argv.slice(2);
  const langs = args.includes('--all') ? locales() : args.filter(a => !a.startsWith('-'));
  if (!langs.length) { console.error('usage: node tools/crossword-check.js <lang>... | --all'); process.exit(2); }
  const E = engine();
  if (!E) { console.error('the engine block was not found in www/games/crossword/index.html'); process.exit(2); }
  let bad = 0, missing = 0;
  for (const lang of langs) {
    const r = check(E, lang, !!process.env.SHOW);
    if (r.missing) { missing++; console.log(lang + ': no content yet'); continue; }
    const kb = (fs.statSync(path.join(DIR, 'words', lang + '.js')).size / 1024).toFixed(1);
    console.log(lang + ': ' + r.levels + ' levels, ' + (r.hard ? r.hard + ' hard, ' : '') + r.words + ' words, ' + kb + ' KB, ' + (r.errs.length ? r.errs.length + ' problems' : 'ok'));
    r.errs.forEach(e => console.log('  ' + e));
    if (r.errs.length) bad++;
  }
  if (bad) process.exit(1);
  if (missing) process.exit(2);
}

if (require.main === module) main();
module.exports = { engine, pack, check, locales };
