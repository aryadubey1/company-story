// Revenue and profit, one column per year. Each column is a button.
import { el } from './dom.js';
import { money, LAKH, CRORE } from './format.js';

export function chart(years, onSelect) {
  const filed = years.filter((y) => y.accounts).map((y) => y.accounts);
  const rev = scale(filed.map((a) => a.revenue)), pro = scale(filed.map((a) => a.profit));
  const buttons = years.map((y) => column(y, rev, pro, () => select(y)));
  const scroller = el('div', { class: 'scroller' }, el('div', { class: 'columns', style: `--n:${years.length}` }, buttons));

  function select(y) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(years[i] === y)));
    onSelect(y);
  }
  const node = el('div', { class: 'chart' },
    el('p', { class: 'cap cap-rev' }, el('b', {}, 'Revenue'), ` in ₹ ${rev.unit}`),
    el('p', { class: 'cap cap-pro' }, el('b', {}, 'Profit or loss'), ` in ₹ ${pro.unit}`),
    scroller);
  select(years.at(-1));
  requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });
  return node;
}

function scale(values) {
  const max = Math.max(0, ...values), min = Math.min(0, ...values), size = Math.max(max, -min);
  const [div, unit] = size >= 5 * CRORE ? [CRORE, 'crore'] : [LAKH, 'lakh'];
  const range = max - min || 1;
  const label = (v) => { const n = Math.abs(v / div); return (v < 0 ? '−' : '') + n.toLocaleString('en-IN', { maximumFractionDigits: n >= 100 ? 0 : unit === 'crore' && n < 100 ? 2 : 1 }); };
  return { unit, label, zero: (-min / range) * 100, height: (v) => (Math.abs(v) / range) * 100 };
}

function column(y, rev, pro, onclick) {
  const a = y.accounts;
  if (!a) return el('button', { type: 'button', class: 'col gap', onclick, 'aria-label': `${y.fy}: no accounts in this data` },
    el('span', { class: 'box' }, el('span', { class: 'none' }, el('span', {}, 'No accounts')), el('span', { class: 'fy' }, short(y.fy))));
  const loss = a.profit < 0;
  return el('button', { type: 'button', class: `col${a.flags.length ? ' flagged' : ''}`, onclick, 'aria-label': `${y.fy}: revenue ${money(a.revenue)}, ${loss ? 'loss' : 'profit'} ${money(a.profit)}${a.flags.length ? ', see note' : ''}` },
    el('span', { class: 'box' }, el('span', { class: 'plot rev' }, el('span', { class: 'bar', style: `bottom:${rev.zero}%;height:${rev.height(a.revenue)}%` }, el('i', {}, rev.label(a.revenue))))),
    el('span', { class: 'box low' }, el('span', { class: 'plot pro', style: `--zero:${pro.zero}%` }, el('span', { class: `bar ${loss ? 'loss' : 'gain'}`, style: `${loss ? `top:${100 - pro.zero}%` : `bottom:${pro.zero}%`};height:${pro.height(a.profit)}%` }, el('i', {}, pro.label(a.profit)))),
      el('span', { class: 'fy' }, short(y.fy))));
}
const short = (fy) => `${fy.slice(2, 4)}-${fy.slice(5)}`;
