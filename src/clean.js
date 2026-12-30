// Raw filings in, trustworthy filings and a log of every problem out.
// Rule: never change a number silently. Every fix or doubt becomes an issue.
import { parseDate, showDate, showMonth, isFy, fyName, fyStart, money, list, plural } from './format.js';

const UNITS = { rupees: 1, lakhs: 1e5, crores: 1e7 };
const MAX_CHARS = 2_000_000;
const MAX_FILINGS = 5000;

// A problem that stops us telling any story. The page shows title + message.
export class InputError extends Error {
  constructor(title, message) { super(message); this.title = title; }
}

export function parseInput(text) {
  if (!text || !text.trim()) throw new InputError('This file is empty', 'There is nothing in it to read. Choose a JSON file with a list of filings.');
  if (text.length > MAX_CHARS) throw new InputError('This file is too big', 'We can read files up to about 2 MB. Try one company at a time.');
  let data;
  try { data = JSON.parse(text); }
  catch { throw new InputError('We can’t read this file', 'It isn’t valid JSON. It may be cut off, or be a different kind of file.'); }
  if (!data || typeof data !== 'object' || !Array.isArray(data.filings)) throw new InputError('No filings found', 'The file is valid JSON, but it has no “filings” list, so there is no story to tell.');
  if (!data.filings.length) throw new InputError('No filings yet', 'The “filings” list is empty. The story starts with the first filing.');
  if (data.filings.length > MAX_FILINGS) throw new InputError('Too many filings', `We can read up to ${MAX_FILINGS.toLocaleString('en-IN')} filings at once. This file has ${data.filings.length.toLocaleString('en-IN')}.`);
  return data;
}

// kind: 'changed' (a figure you see differs from one filed),
//       'open'    (we could not settle it), 'tidied' (no effect on the story)
// swaps: what was filed and what we show instead, as { label, from, to }
export function clean(data) {
  const issues = [];
  const log = (code, kind, title, found, did, ids = [], years = [], swaps = []) => issues.push({ code, kind, title, found, did, ids: [...new Set(ids)], years, swaps });

  let filings = readRecords(data.filings, log);
  if (!filings.length) throw new InputError('No filings we can use', 'The list has entries, but none has a form type we can read.');
  filings = dropDuplicates(filings, log);
  checkOrder(filings, log);
  filings.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));

  const accounts = chooseAccounts(filings, log);
  fixUnits(accounts, log);
  findGaps(accounts, filings, log);
  checkLoans(filings, log);
  checkTiming(filings, log);

  const name = typeof data.company === 'string' && data.company.trim() ? data.company.trim() : 'Unnamed company';
  const rank = { changed: 0, open: 1, tidied: 2 };
  issues.sort((a, b) => rank[a.kind] - rank[b.kind]);
  return { company: name, filings, accounts, issues };
}

function readRecords(raw, log) {
  const filings = [], unusable = [], oddDates = [], badDates = [];
  raw.forEach((r, i) => {
    if (!r || typeof r !== 'object' || typeof r.form !== 'string' || !r.form.trim()) { unusable.push(i + 1); return; }
    const f = { id: String(r.id ?? `row ${i + 1}`), form: r.form.trim(), date: parseDate(r.filed), fy: isFy(r.financial_year) ? r.financial_year : null, raw: r };
    if (!f.date) badDates.push(f);
    else if (f.date !== r.filed) oddDates.push(f);
    filings.push(f);
  });
  if (unusable.length) log('unusable', 'open', `${plural(unusable.length, 'entry', 'entries')} could not be read`, `No form type at position ${list(unusable.slice(0, 5).map(String))}${unusable.length > 5 ? ' and more' : ''} in the list.`, 'Left out of the story.');
  if (oddDates.length) log('date-format', 'tidied', 'A date was written differently', `${oddDates[0].id} is dated “${oddDates[0].raw.filed}”. Most dates are written year first.`, `Read day first, as ${showDate(oddDates[0].date)}${oddDates.length > 1 ? `. Same for ${oddDates.length - 1} more` : ''}.`, oddDates.map((f) => f.id));
  if (badDates.length) log('bad-date', 'open', 'Some dates could not be read', `${badDates[0].id} is dated “${badDates[0].raw.filed ?? 'nothing'}”.`, 'Kept the filings, but left dated events out of the timeline.', badDates.map((f) => f.id));
  return filings;
}

function dropDuplicates(filings, log) {
  const seen = new Map(), same = [], clash = [];
  const content = (f) => JSON.stringify({ ...f.raw, filed: f.date });
  for (const f of filings) {
    const first = seen.get(f.id);
    if (!first) seen.set(f.id, f);
    else if (content(first) === content(f)) same.push(f.id);
    else { clash.push(f.id); seen.set(`${f.id}#${seen.size}`, f); }
  }
  if (same.length) log('duplicate', 'tidied', 'The same filing appears twice', `${list([...new Set(same)].slice(0, 5))} is in the list more than once with the same figures.`, 'Counted it once.', same);
  if (clash.length) log('id-clash', 'open', 'One filing number, different contents', `${list([...new Set(clash)].slice(0, 5))} is used for filings that don’t match.`, 'Kept them all and treated them as separate filings.', clash);
  return [...seen.values()];
}

function checkOrder(filings, log) {
  const dated = filings.filter((f) => f.date);
  const late = dated.filter((f, i) => i && f.date < dated[i - 1].date);
  if (late.length) log('order', 'tidied', 'Filings are listed out of date order', `${list(late.slice(0, 5).map((f) => f.id))} ${late.length === 1 ? 'comes' : 'come'} after filings with later dates.`, 'Sorted everything by date.', late.map((f) => f.id));
}

function chooseAccounts(filings, log) {
  const byYear = new Map(), units = new Set(), broken = [];
  for (const f of filings.filter((x) => x.form === 'Accounts')) {
    const { revenue, profit, unit } = f.raw;
    if (!f.fy || !UNITS[unit] || !Number.isFinite(revenue) || !Number.isFinite(profit)) { broken.push(f.id); continue; }
    units.add(unit);
    const entry = { fy: f.fy, id: f.id, date: f.date, unit, filedRevenue: revenue, filedProfit: profit, revenue: Math.round(revenue * UNITS[unit]), profit: Math.round(profit * UNITS[unit]), revised: /revis/i.test(f.raw.note ?? ''), flags: [] };
    byYear.set(f.fy, [...(byYear.get(f.fy) ?? []), entry]);
  }
  if (broken.length) log('bad-accounts', 'open', 'Some accounts could not be used', `${list(broken.slice(0, 5))} ${broken.length === 1 ? 'has' : 'have'} a missing or unreadable year, unit, revenue or profit.`, 'Left the figures out. We did not fill them in.', broken);
  if (units.size > 1) log('units', 'tidied', 'Amounts use different units', `Accounts are filed in ${list([...units])}.`, 'Converted everything to rupees first, then shown in lakh or crore.');

  const chosen = [];
  for (const [fy, versions] of byYear) {
    versions.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
    const pick = versions.findLast((v) => v.revised) ?? versions.at(-1);
    if (versions.length > 1) {
      const old = versions.find((v) => v !== pick);
      pick.flags.push('revised');
      pick.timesFiled = versions.length;
      pick.figuresChanged = versions.some((v) => v.revenue !== pick.revenue || v.profit !== pick.profit);
      log('revised', 'changed', `${fy} accounts were filed ${versions.length === 2 ? 'twice' : `${versions.length} times`}`,
        `First ${money(old.revenue)} revenue and ${result(old.profit)} (${old.id}), then ${money(pick.revenue)} and ${result(pick.profit)} (${pick.id}${pick.revised ? ', marked “Revised”' : ''}).`,
        `Used the ${pick.revised ? 'revised' : 'latest'} figures.`, versions.map((v) => v.id), [fy],
        [{ label: 'Revenue', from: money(old.revenue), to: money(pick.revenue) }, { label: 'Result', from: result(old.profit), to: result(pick.profit) }]);
    }
    chosen.push(pick);
  }
  return chosen.sort((a, b) => fyStart(a.fy) - fyStart(b.fy));
}
const result = (profit) => `${money(profit)} ${profit < 0 ? 'loss' : 'profit'}`;

// If a year is 20x or more away from the years on both sides, and another unit
// would bring it in line with both, the unit label is probably wrong.
function fixUnits(accounts, log) {
  const near = (a, b, times) => a > 0 && b > 0 && Math.max(a / b, b / a) <= times;
  const original = accounts.map((a) => a.revenue);
  accounts.forEach((a, i) => {
    const before = original[i - 1], after = original[i + 1], now = original[i];
    if (!(before > 0 && after > 0 && now > 0) || near(now, before, 20) || near(now, after, 20)) return;
    const unit = Object.keys(UNITS).find((u) => u !== a.unit && near(a.filedRevenue * UNITS[u], before, 5) && near(a.filedRevenue * UNITS[u], after, 5));
    if (!unit) {
      a.flags.push('outlier');
      log('outlier', 'open', `${a.fy} revenue looks out of place`, `${a.id} says ${money(now)}. The years around it are ${money(before)} and ${money(after)}.`, 'Shown as filed. Check the original document.', [a.id], [a.fy]);
      return;
    }
    a.revenue = Math.round(a.filedRevenue * UNITS[unit]);
    a.profit = Math.round(a.filedProfit * UNITS[unit]);
    a.flags.push('unit');
    log('unit-label', 'changed', `${a.fy} is probably in ${unit}, not ${a.unit}`,
      `${a.id} says ${a.filedRevenue} ${a.unit}. The years around it are ${money(before)} and ${money(after)}.`,
      `Shown as ${money(a.revenue)}. This is our reading, so check the original document.`, [a.id], [a.fy],
      [{ label: 'Revenue', from: `${a.filedRevenue} ${a.unit}`, to: money(a.revenue) }, { label: a.profit < 0 ? 'Loss' : 'Profit', from: `${Math.abs(a.filedProfit)} ${a.unit}`, to: money(a.profit) }]);
  });
}

function findGaps(accounts, filings, log) {
  if (!accounts.length) { log('no-accounts', 'open', 'No accounts in this data', 'None of the filings has usable revenue and profit.', 'Told the story from the other filings only.'); return; }
  const span = [];
  for (let y = fyStart(accounts[0].fy); y <= fyStart(accounts.at(-1).fy); y++) span.push(fyName(y));
  const have = new Set(accounts.map((a) => a.fy));
  const gaps = span.filter((fy) => !have.has(fy));
  if (gaps.length) log('missing-accounts', 'open', `No accounts for ${shortList(gaps)}`, 'Other years have accounts, but this data has none here.', 'Left a gap in the chart. We did not estimate it.', [], gaps);
  const returns = new Set(filings.filter((f) => f.form === 'Annual return').map((f) => f.fy));
  const noReturn = span.filter((fy) => !returns.has(fy));
  if (returns.size && noReturn.length) log('missing-returns', 'open', `Annual returns are missing for ${plural(noReturn.length, 'year')}`, `Nothing for ${shortList(noReturn)}. They may exist outside this data.`, 'Shareholder numbers are shown only for years with a return.', [], noReturn);
}
const shortList = (years) => years.length > 8 ? `${years.slice(0, 6).join(', ')} and ${years.length - 6} more years` : list(years);

function checkLoans(filings, log) {
  const loans = filings.filter((f) => f.form === 'Loan registered');
  for (const paid of filings.filter((f) => f.form === 'Loan repaid')) {
    const match = loans.filter((l) => l.raw.lender === paid.raw.lender && l.raw.amount_inr === paid.raw.amount_inr);
    if (!match.length || !paid.date || match.some((l) => !l.date || l.date <= paid.date)) continue;
    paid.dateDoubt = true;
    log('loan-order', 'open', 'A loan was repaid before it was registered',
      `${paid.id} says the ${money(paid.raw.amount_inr)} loan from ${paid.raw.lender} was repaid by ${showDate(paid.date)}. ${match[0].id} registers the same loan on ${showDate(match[0].date)}.`,
      `Shown as repaid, date unclear.${idHint(paid, filings)}`, [paid.id, match[0].id]);
  }
}

// Accounts first filed 45 days or more later than this company usually takes.
// Needs four years to know what is usual. Later versions don't count.
function checkTiming(filings, log) {
  const first = new Map();
  for (const f of filings) if (f.form === 'Accounts' && f.fy && f.date && !first.has(f.fy)) first.set(f.fy, f);
  if (first.size < 4) return;
  const wait = (f) => (Date.parse(f.date) - Date.UTC(fyStart(f.fy) + 1, 2, 31)) / 864e5;
  const all = [...first.values()], waits = all.map(wait).sort((a, b) => a - b), usual = waits[Math.floor(waits.length / 2)];
  const slow = all.filter((f) => wait(f) - usual >= 45), typical = all.find((f) => wait(f) === usual);
  if (!slow.length) return;
  log('timing', 'open', `${shortList(slow.map((f) => f.fy))} accounts were filed later than usual`,
    `${slow[0].id} is dated ${showDate(slow[0].date)}. This company usually files around ${new Date(typical.date).toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' })}.`,
    `Shown as filed. This data doesn’t say why, or whether a deadline was missed.${slow.length === 1 ? idHint(slow[0], filings, 'date') : ''}`, slow.map((f) => f.id), slow.map((f) => f.fy));
}

// Filing numbers mostly rise with time, so the neighbours hint at a real date.
function idHint(target, filings, part = 'year') {
  const num = (f) => Number(f.id.match(/^\D*(\d+)$/)?.[1] ?? NaN);
  const others = filings.filter((f) => f !== target && f.date && !Number.isNaN(num(f)));
  const before = others.filter((f) => num(f) < num(target)).sort((a, b) => num(a) - num(b)).at(-1);
  const after = others.filter((f) => num(f) > num(target)).sort((a, b) => num(a) - num(b))[0];
  if (!before || !after || before.date > after.date || (target.date >= before.date && target.date <= after.date)) return '';
  return ` Its number falls between filings from ${showMonth(before.date)} and ${showMonth(after.date)}, so the ${part} may be a typing mistake.`;
}
