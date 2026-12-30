// Clean filings in, the words and numbers the page shows out. No page code here.
import { CRORE, money, fyOf, fyStart, fyName, list, plural } from './format.js';

export function buildStory({ company, filings, accounts, issues }) {
  const years = buildYears(filings, accounts);
  return { company, headline: headline(accounts, company), summary: summary(accounts, issues), facts: facts(filings, accounts), chart: chartYears(accounts), years, issues, filings };
}

function headline(accounts, company) {
  if (!accounts.length) return `What ${company} has filed so far`;
  const first = accounts[0], last = accounts.at(-1);
  if (first === last) return `${money(last.revenue)} in revenue in ${last.fy}`;
  return `From ${money(first.revenue)} to ${money(last.revenue)} in revenue, ${first.fy} to ${last.fy}`;
}

function summary(accounts, issues) {
  if (!accounts.length) return ['There are no usable accounts in this data, so we can’t show revenue or profit.'];
  const last = accounts.at(-1), out = [];
  const losses = accounts.filter((a) => a.profit < 0).map((a) => a.fy);
  if (!losses.length) out.push('It made a profit in every year on file.');
  else if (losses.length === accounts.length) out.push('It made a loss in every year on file.');
  else if (losses.length <= 4) out.push(`It lost money in ${list(losses)}, and made a profit in every other year on file.`);
  else out.push(`It lost money in ${losses.length} of the ${accounts.length} years on file.`);
  const best = accounts.length > 1 && accounts.every((a) => a === last || (a.revenue < last.revenue && a.profit < last.profit));
  out.push(`${best ? `${last.fy} was its best year on file` : `In ${last.fy}`}${best ? ', with' : ' it made'} ${money(last.profit)} ${last.profit < 0 ? 'loss' : 'profit'} on ${money(last.revenue)} revenue.`);
  const gap = issues.find((i) => i.code === 'missing-accounts');
  if (gap) out.push(`${gap.title.replace('No accounts for', 'Accounts are missing for')}.`);
  return out;
}

function facts(filings, accounts) {
  const directors = new Map(), out = []; // name -> filing that made them a director
  const start = filings.find((f) => f.form === 'Incorporation');
  for (const f of filings) {
    if (f.form === 'Incorporation') (Array.isArray(f.raw.directors) ? f.raw.directors : []).forEach((d) => directors.set(String(d), f.id));
    if (f.form === 'Director joined' && f.raw.name) directors.set(String(f.raw.name), f.id);
    if (f.form === 'Director left') directors.delete(String(f.raw.name));
  }
  if (start?.date) out.push({ label: 'Started', value: start.date.slice(0, 4), ids: [start.id] });
  const last = accounts.at(-1);
  if (last && last.revenue > 0) out.push({ label: `Profit per ₹100 of revenue, ${last.fy}`, value: `${last.profit < 0 ? '−' : ''}₹${Math.abs(last.profit / last.revenue * 100).toFixed(1)}`, ids: [last.id] });
  if (directors.size) out.push({ label: 'Directors now', value: directors.size > 4 ? String(directors.size) : list([...directors.keys()]), ids: [...new Set(directors.values())] });
  const holders = filings.filter((f) => f.form === 'Annual return' && f.fy && Number.isFinite(f.raw.shareholders)).sort((a, b) => fyStart(a.fy) - fyStart(b.fy)).at(-1);
  if (holders) out.push({ label: `Shareholders, ${holders.fy}`, value: String(holders.raw.shareholders), ids: [holders.id] });
  return out;
}

// One entry per year from first to last accounts; missing years stay null.
function chartYears(accounts) {
  if (!accounts.length) return [];
  const byYear = new Map(accounts.map((a) => [a.fy, a])), out = [];
  for (let y = fyStart(accounts[0].fy); y <= fyStart(accounts.at(-1).fy); y++) {
    const fy = fyName(y), a = byYear.get(fy) ?? null;
    out.push({ fy, accounts: a, change: a ? compare(a, accounts[accounts.indexOf(a) - 1]) : null });
  }
  return out;
}

export function compare(now, before) {
  if (!before || before.revenue <= 0) return '';
  const ratio = now.revenue / before.revenue, pct = Math.round((ratio - 1) * 100);
  const apart = fyStart(now.fy) - fyStart(before.fy);
  const since = apart > 1 ? `${before.fy}, ${apart} years earlier` : before.fy;
  if (ratio >= 3) return `Revenue was ${ratio.toFixed(1)} times that of ${since}`;
  if (pct === 0) return `Revenue was about the same as in ${since}`;
  return `Revenue ${pct > 0 ? 'up' : 'down'} ${Math.abs(pct)}% on ${since}`;
}

function buildYears(filings, accounts) {
  const map = new Map();
  const year = (fy) => map.get(fy) ?? map.set(fy, { fy, accounts: null, events: [] }).get(fy);
  chartYears(accounts).forEach((c) => Object.assign(year(c.fy), { accounts: c.accounts, change: c.change, gap: !c.accounts }));

  let holders = null;
  for (const f of filings) {
    if (f.form === 'Accounts') continue;
    const fy = f.form === 'Annual return' ? f.fy : f.date && fyOf(f.date);
    if (!fy) continue;
    let text = describe(f);
    if (f.form === 'Annual return') {
      const n = f.raw.shareholders;
      if (!Number.isFinite(n)) continue;
      if (n === holders?.n) { holders = { n, fy }; continue; } // unchanged: not news
      text = `${plural(n, 'shareholder')} on record${holders ? `, compared with ${holders.n} in ${holders.fy}` : ''}`;
      holders = { n, fy };
    }
    year(fy).events.push({ text, date: f.date, id: f.id, doubt: Boolean(f.dateDoubt) });
  }
  const years = [...map.values()].sort((a, b) => fyStart(a.fy) - fyStart(b.fy));
  // A doubtful date can't be trusted to order events, so those go last.
  years.forEach((y) => { y.events.sort((a, b) => a.doubt - b.doubt); y.title = titleFor(y, accounts); if (y.title.includes('%')) y.change = ''; });
  return years;
}

function titleFor(y, accounts) {
  if (y.gap) return 'No accounts in this data';
  if (!y.accounts) return 'Other filings';
  const i = accounts.indexOf(y.accounts), a = y.accounts, before = accounts[i - 1];
  if (!before) return a.profit < 0 ? 'A loss in the first year on file' : 'A profit in the first year on file';
  const growth = a.revenue / before.revenue;
  if (a.profit < 0) return before.profit < 0 ? 'Another loss' : growth < 1 ? 'Revenue dipped, and it lost money' : 'Revenue grew, but it lost money';
  if (before.profit < 0) return accounts.slice(0, i).some((x) => x.profit >= 0) ? 'Back in profit' : 'First profit';
  if (accounts.slice(0, i).every((x) => x.revenue < a.revenue && x.profit < a.profit)) {
    if (growth >= 2) return 'Revenue more than doubled';
    const mark = [100, 10, 1].find((m) => before.revenue < m * CRORE && a.revenue >= m * CRORE);
    if (mark) return `Revenue passed ₹${mark} crore`;
    return before.profit > 0 ? `Revenue up ${Math.round((growth - 1) * 100)}%, profit up ${Math.round((a.profit / before.profit - 1) * 100)}%` : 'Revenue and profit grew';
  }
  return growth >= 1 ? 'Revenue grew' : 'Revenue fell';
}

function describe(f) {
  const r = f.raw, amount = (n) => Number.isFinite(n) ? money(n) : 'an unstated amount';
  switch (f.form) {
    case 'Incorporation': {
      const names = Array.isArray(r.directors) ? r.directors.map(String) : [];
      return `Company started with ${amount(r.capital_inr)} of capital${names.length ? `, by ${list(names)}` : ''}`;
    }
    case 'Share allotment': {
      const each = r.raised_inr / r.shares;
      return `Raised ${amount(r.raised_inr)} by issuing ${Number.isFinite(r.shares) ? r.shares.toLocaleString('en-IN') : 'new'} shares${Number.isFinite(each) ? `, at ${money(each)} each` : ''}`;
    }
    case 'Loan registered': return `Registered a loan of ${amount(r.amount_inr)} from ${r.lender ?? 'an unnamed lender'}`;
    case 'Loan repaid': return `Repaid the ${amount(r.amount_inr)} loan from ${r.lender ?? 'an unnamed lender'}`;
    case 'Director left': return `${r.name ?? 'A director'} left as director`;
    case 'Director joined': return `${r.name ?? 'Someone'} joined as director`;
    default: return `Filed: ${f.form}`;
  }
}
