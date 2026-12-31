#!/usr/bin/env node
// Checks the Word Fold content of one or more languages (#2080), for whoever writes a new
// www/games/wordfold/words/<lang>.js: every level must be solvable by the game's own rules
// with that language's word list, and leave exactly the answer of its sentence.
//   node tools/wordfold-check.js fa en          check these languages
//   node tools/wordfold-check.js --all          every words file there is
//   node tools/wordfold-check.js en --show      also print the shortest way through each level
// Exit 0: all good. 1: a level fails. 2: cannot test (no such file, engine not found).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'www/games/wordfold');
// per difficulty: starting words, and the fewest and most levels a file may hold
const START = { easy: [3, 3], medium: [3, 4], hard: [4, 4] };
const LEAST = 8, MOST_LETTERS = 24, LONGEST = 100, FEWEST_WORDS = 2000;

function engine() {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const m = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//);
  if (!m) return null;
  const box = { module: { exports: {} } };
  vm.runInNewContext(m[1], box);
  return box.module.exports();
}

function pack(lang) {
  const file = path.join(DIR, 'words', lang + '.js');
  if (!fs.existsSync(file)) return null;
  const box = { self: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), box);
  return (box.self.WORDFOLD_WORDS || {})[lang] || null;
}

function langs() {
  return fs.readdirSync(path.join(DIR, 'words')).filter(f => /^[a-z]+\.js$/.test(f)).map(f => f.slice(0, -3)).sort();
}

// every problem of one language's file, as lines; [] when it is good
function check(E, lang, show, given) {
  const P = given || pack(lang);
  if (!P) return { missing: true, errs: ['www/games/wordfold/words/' + lang + '.js is missing or does not set WORDFOLD_WORDS.' + lang], count: 0 };
  const errs = [];
  let data;
  try { data = E.parse(P); } catch (e) { return { errs: [lang + ': ' + e.message], count: 0 }; }
  const { words, levels } = data, size = Object.keys(words).length;
  if (size < FEWEST_WORDS) errs.push(lang + ': ' + size + ' words, at least ' + FEWEST_WORDS + ' wanted');
  // a digit or a comma left in the list would be a tile nobody expects
  const letters = {};
  Object.keys(words).forEach(w => Array.from(w).forEach(c => { letters[c] = 1; }));
  Object.keys(letters).forEach(c => { if (!/\p{L}/u.test(c)) errs.push(lang + ': "' + c + '" in the word list is not a letter'); });
  if (lang === 'fa' && /[يىك]/.test(P.levels)) errs.push('fa: an Arabic ي or ك in the levels, use ی and ک');

  const demo = String(P.demo || '').split(/\s+/);
  if (demo.length !== 3) errs.push(lang + ': demo needs three pieces');
  else {
    if (!words[E.key(demo[1], P)]) errs.push(lang + ': the demo folds "' + demo[1] + '", which is not in the list');
    if (!words[E.key(demo[0] + demo[2], P)]) errs.push(lang + ': the demo leaves "' + demo[0] + demo[2] + '", which is not in the list');
    if (E.cells(demo.join(''), P).length > 8) errs.push(lang + ': the demo is longer than 8 letters');
  }

  const rows = {}, answers = {}, texts = {};
  let count = 0;
  E.DIFFS.forEach(diff => {
    const set = levels[diff];
    if (set.length < LEAST) errs.push(lang + ' ' + diff + ': ' + set.length + ' levels, at least ' + LEAST + ' wanted');
    set.forEach((lv, n) => {
      const at = lang + ' ' + diff + ' ' + (n + 1) + ' (' + lv.answer + ')', bad = s => errs.push(at + ': ' + s);
      count++;
      const ts = E.tiles(lv, P), row = E.textOf(ts), len = Array.from(lv.key).length;
      if (lv.start.length < START[diff][0] || lv.start.length > START[diff][1]) bad(lv.start.length + ' starting words, wanted ' + START[diff].join(' to '));
      lv.start.forEach(w => {
        const k = E.key(w, P);
        if (!words[k]) bad('starting word "' + w + '" is not in the list');
        if (k === lv.key) bad('the answer is a starting word');
      });
      if (len < 3 || len > 9) bad('the answer has ' + len + ' letters, wanted 3 to 9');
      if (ts.length > MOST_LETTERS) bad(ts.length + ' letters in the row, at most ' + MOST_LETTERS);
      if (row.includes(lv.key)) bad('the answer can be read in the first row');
      if (rows[row]) bad('same letters as ' + rows[row]);
      if (answers[lv.key]) bad('same answer as ' + answers[lv.key]);
      if (texts[lv.text]) bad('same sentence as ' + texts[lv.text]);
      rows[row] = answers[lv.key] = texts[lv.text] = at;
      if (!E.POSES.includes(lv.pose)) bad('no pose "' + lv.pose + '"');
      if (!E.PROPS.includes(lv.prop)) bad('no prop "' + lv.prop + '"');
      const parts = lv.text.split('___');
      if (parts.length !== 2 || lv.text.replace('___', '').includes('_')) bad('the sentence needs exactly one ___');
      if (lv.text.length > LONGEST) bad('the sentence has ' + lv.text.length + ' characters, at most ' + LONGEST);
      const said = lv.text.split(/[^\p{L}\p{M}'’\u200c-]+/u).map(w => E.key(w, P));
      if (said.includes(lv.key)) bad('the sentence says the answer');
      const way = E.solve(ts, lv.key, words);
      if (!way) { bad('cannot be solved with this list'); return; }
      if (way.length < 2) bad('one fold solves it');
      if (show) {
        let now = ts;
        const steps = way.map(([a, b]) => { const w = E.textOf(now.slice(a, b + 1)); now = E.fold(now, a, b); return w; });
        console.log('  ' + diff + ' ' + (n + 1) + '  ' + lv.start.join(' ') + '  -' + steps.join(' -') + '  = ' + E.textOf(now));
      }
    });
  });
  return { errs, count, size };
}

function main() {
  const args = process.argv.slice(2), show = args.includes('--show');
  const E = engine();
  if (!E) { console.error('cannot test: the engine block of www/games/wordfold/index.html was not found'); process.exit(2); }
  const list = args.includes('--all') ? langs() : args.filter(a => !a.startsWith('-'));
  if (!list.length) { console.error('usage: node tools/wordfold-check.js <lang>... | --all [--show]'); process.exit(2); }
  let bad = 0, missing = 0;
  list.forEach(lang => {
    const r = check(E, lang, show);
    if (r.missing) missing++; else if (r.errs.length) bad++;
    console.log(lang + ': ' + r.count + ' levels, ' + (r.size || 0) + ' words, ' + (r.errs.length ? r.errs.length + ' problems' : 'ok'));
    r.errs.forEach(e => console.log('  ' + e));
  });
  process.exit(bad ? 1 : missing ? 2 : 0);
}

module.exports = { engine, pack, check, langs };
if (require.main === module) main();
