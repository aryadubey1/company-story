// Dates, financial years and rupee amounts. No page code here.
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const LAKH = 100000;
export const CRORE = 10000000;

const trim = (n, digits) => Number(n.toFixed(digits)).toLocaleString('en-IN');

export function money(rupees) {
  const n = Math.abs(rupees);
  if (n >= CRORE) return `₹${trim(n / CRORE, 2)} crore`;
  if (n >= LAKH) return `₹${trim(n / LAKH, 1)} lakh`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

// Reads 2019-10-29 and the Indian day-first forms 29/10/2019 and 29-10-2019.
export function parseDate(text) {
  const s = String(text ?? '').trim();
  let y, m, d, match;
  if ((match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = match.map(Number);
  else if ((match = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) [, d, m, y] = match.map(Number);
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  const real = date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  if (!real || y < 1850 || y > 2100) return null;
  return date.toISOString().slice(0, 10);
}

export function showDate(iso) {
  if (!iso) return 'date not readable';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const showMonth = (iso) => showDate(iso).split(' ').slice(1).join(' ');

// Indian financial years run April to March: "2018-19".
export const fyName = (start) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
export const fyStart = (fy) => Number(fy.slice(0, 4));
export function fyOf(iso) {
  const [y, m] = iso.split('-').map(Number);
  return fyName(m >= 4 ? y : y - 1);
}
export function isFy(text) {
  return /^\d{4}-\d{2}$/.test(text ?? '') && fyName(fyStart(text)) === text;
}

export function list(items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
