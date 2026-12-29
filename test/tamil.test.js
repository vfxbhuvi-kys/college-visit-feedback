const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const read = (f) => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');

test('every word on the student form has Tamil', () => {
  const TA = require('../public/tamil');
  const window = {};
  new Function('window', read('public/config.js'))(window);
  const { purposes, offices } = window.CONFIG;
  const onPage = [...read('public/index.html').matchAll(/data-i18n>([^<]+)</g)].map((m) => m[1]);
  const inScript = [...read('public/form.js').matchAll(/\bt\('((?:[^'\\]|\\.)+)'\)/g)].map((m) => m[1]);
  const fromServer = [...read('lib/app.js').matchAll(/error: '([^']+)'/g)].map((m) => m[1])
    .filter((e) => !/password|Log in|tries/i.test(e)); // Vice Principal pages stay in English
  const results = [...read('public/form.js').matchAll(/'(Result: [^']+)'/g)].map((m) => m[1]);
  const problems = JSON.parse(read('public/form.js').match(/const PROBLEMS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const ideas = JSON.parse(read('public/form.js').match(/const IDEAS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const words = ['Number of visits', 'Waiting time', 'Work completed', 'Overall', ...ideas, ...problems, 'Please select the difficulties you faced', ...results, 'Other', ...purposes, ...offices, ...onPage, ...inScript, ...fromServer];
  assert.ok(onPage.length > 25, 'page words are marked');
  assert.deepStrictEqual(words.filter((w) => !TA[w]), []);
});
