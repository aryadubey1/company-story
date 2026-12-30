import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseInput, clean, InputError } from '../src/clean.js';
import { buildStory } from '../src/story.js';
import { money, parseDate, fyOf } from '../src/format.js';
import { samples } from '../src/samples.js';

const text = readFileSync(new URL('../filings.json', import.meta.url), 'utf8');
const result = clean(parseInput(text));
const story = buildStory(result);
const issue = (code) => result.issues.find((i) => i.code === code);
const year = (fy) => result.accounts.find((a) => a.fy === fy);

test('duplicate filing is counted once', () => {
  assert.equal(result.filings.length, 18);
  assert.deepEqual(issue('duplicate').ids, ['S1081']);
});
test('day-first date is read correctly', () => {
  assert.equal(result.filings.find((f) => f.id === 'S1081').date, '2019-10-29');
  assert.ok(issue('date-format'));
});
test('rupees, lakhs and crores become one unit', () => {
  assert.equal(year('2016-17').revenue, 1840000);
  assert.equal(year('2017-18').revenue, 9640000);
  assert.equal(year('2022-23').revenue, 63800000);
  assert.ok(issue('units'));
});
test('2023-24 unit label is corrected and declared', () => {
  assert.equal(year('2023-24').revenue, 89100000);
  assert.equal(year('2023-24').profit, 7700000);
  assert.equal(issue('unit-label').kind, 'changed');
  assert.equal(result.issues.filter((i) => i.code === 'unit-label').length, 1);
});
test('revised accounts replace the first version', () => {
  assert.equal(year('2021-22').id, 'S1171');
  assert.deepEqual(issue('revised').ids, ['S1166', 'S1171']);
});
test('2020-21 stays a gap, never a number', () => {
  assert.equal(year('2020-21'), undefined);
  assert.equal(story.chart.find((c) => c.fy === '2020-21').accounts, null);
  assert.deepEqual(issue('missing-accounts').years, ['2020-21']);
});
test('loan repaid before registered is flagged with the number hint', () => {
  assert.deepEqual(issue('loan-order').ids, ['S1190', 'S1102']);
  assert.match(issue('loan-order').did, /Dec 2022 and Oct 2023/);
});
test('missing annual returns and wrong order are reported', () => {
  assert.equal(issue('missing-returns').years.length, 6);
  assert.deepEqual(issue('order').ids, ['S1130', 'S1190']);
});
test('accounts filed later than usual are noted, not called late', () => {
  assert.deepEqual(issue('timing').ids, ['S1129']);
  assert.match(issue('timing').found, /12 Jan 2021.*around October/);
  assert.doesNotMatch(issue('timing').title, /\blate\b/);
});
test('exactly ten problems, no false alarms', () => assert.equal(result.issues.length, 10));

test('story: director change sits in the year without accounts', () => {
  const y = story.years.find((x) => x.fy === '2020-21');
  assert.deepEqual(y.events.map((e) => e.id), ['S1130', 'S1131']);
});
test('story: names the current directors', () => {
  assert.equal(story.facts.find((f) => f.label === 'Directors now').value, 'Meera Joshi and Farah Khan');
});

test('story: every top fact names the filing it came from', () => {
  assert.deepEqual(story.facts.map((f) => f.ids), [['S1001'], ['S1266'], ['S1001', 'S1131'], ['S1205']]);
});

test('formatting', () => {
  assert.equal(money(112460000), '₹11.25 crore');
  assert.equal(money(-310000), '₹3.1 lakh');
  assert.equal(parseDate('31/02/2020'), null);
  assert.equal(fyOf('2019-03-31'), '2018-19');
  assert.equal(fyOf('2019-04-01'), '2019-20');
});

test('unusable input gives a clear error, not a crash', () => {
  for (const bad of ['', '   ', '{"filings": [', '[]', 'null', '{}', '{"filings": []}', '{"filings": [null, 5, {}]}']) {
    assert.throws(() => clean(parseInput(bad)), InputError, bad);
  }
});
test('messy values are reported, not shown as numbers', () => {
  const r = clean({ filings: [{ id: 1, form: 'Accounts', filed: 'soon', financial_year: '2020-21', unit: 'lakhs', revenue: 'lots', profit: 1 }, { form: 'Director joined', filed: '2020-01-01' }] });
  assert.equal(r.accounts.length, 0);
  assert.deepEqual(r.issues.map((i) => i.code).sort(), ['bad-accounts', 'bad-date', 'no-accounts']);
  assert.doesNotThrow(() => buildStory(r));
});
test('every sample behaves', () => {
  assert.throws(() => clean(parseInput(samples.empty)), InputError);
  assert.throws(() => clean(parseInput(samples.broken)), InputError);
  assert.ok(buildStory(clean(parseInput(samples.long()))).years.length >= 40);
});
