// Loads data, runs clean -> story, and draws the result.
import { el } from './dom.js';
import { chart } from './chart.js';
import { parseInput, clean, InputError } from './clean.js';
import { buildStory } from './story.js';
import { samples } from './samples.js';
import { money, showDate, plural } from './format.js';

const main = document.querySelector('#story');
const dialog = document.querySelector('#input');
const VISIBLE = 6; // longer lists are folded

function show(text) {
  try {
    const story = buildStory(clean(parseInput(text)));
    document.title = `${story.company}: its story, from its filings`;
    main.replaceChildren(...page(story));
  } catch (e) {
    if (!(e instanceof InputError)) console.error(e);
    showError(e instanceof InputError ? e : { title: 'Something went wrong', message: 'We couldn’t turn this file into a story.' });
  }
}

function showError({ title, message }) {
  document.title = title;
  main.replaceChildren(el('section', { class: 'error' }, el('h1', {}, title), el('p', {}, message),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'main', onclick: () => dialog.showModal() }, 'Choose another file'),
      el('button', { type: 'button', class: 'quiet', onclick: loadOriginal }, 'Show the original company'))));
}

async function loadOriginal() {
  try {
    const res = await fetch('filings.json');
    if (!res.ok) throw new Error(res.status);
    show(await res.text());
  } catch { showError({ title: 'The filings didn’t load', message: 'Check your connection and try again.' }); }
}

function page(s) {
  return [
    el('section', { class: s.chart.length > 0 ? 'intro split' : 'intro' },
      el('div', { class: 'lead' },
        el('p', { class: 'company' }, s.company),
        el('h1', {}, s.headline),
        el('p', { class: 'summary' }, s.summary.join(' ')),
        s.issues.length > 0 && el('p', { class: 'trust' }, el('a', { href: '#problems' }, `We found ${plural(s.issues.length, 'problem')} in the data. See what we did`))),
      s.chart.length > 0 && figures(s),
      s.facts.length > 0 && el('dl', { class: 'facts' }, s.facts.map((f) => el('div', {}, el('dt', {}, f.label), el('dd', {}, f.value), el('dd', { class: 'from-filing' }, f.ids.slice(0, 4).map((id) => source(id))))))),
    timeline(s),
    problems(s),
    register(s),
  ].filter(Boolean);
}

const NOTES = {
  revised: (a) => `Filed ${a.timesFiled === 2 ? 'twice' : `${a.timesFiled} times`}${a.figuresChanged ? ' with different figures' : ''}. We use the later${a.revised ? ', revised' : ''} version.`,
  unit: (a) => `The filing says ${a.filedRevenue} ${a.unit}, which doesn’t fit the years around it. We read it as ${money(a.revenue)}.`,
  outlier: () => 'This looks out of line with nearby years. Shown as filed.',
};
// Links a year's note to its own problem, or to the whole list if there isn't one.
const CODES = { revised: 'revised', unit: 'unit-label', outlier: 'outlier', gap: 'missing-accounts' };
const whatWeDid = (s, flag, fy) => {
  const i = s.issues.findIndex((x) => x.code === CODES[flag] && x.years.includes(fy));
  return el('a', { href: i < 0 ? '#problems' : `#problem-${i + 1}` }, 'What we did');
};
function figures(s) {
  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  const draw = (y) => {
    const a = y.accounts;
    readout.replaceChildren(el('h3', {}, y.fy), ...(a ? [
      el('p', { class: 'figures' }, el('span', {}, el('b', {}, money(a.revenue)), ' revenue'), el('span', { class: a.profit < 0 ? 'neg' : 'pos' }, el('b', {}, money(a.profit)), a.profit < 0 ? ' loss' : ' profit')),
      el('p', {}, y.change ? `${y.change}. ` : '', 'From ', source(a.id, 'filing'), '.'),
      ...a.flags.map((f) => el('p', { class: 'flag' }, NOTES[f](a), ' ', whatWeDid(s, f, y.fy))),
    ] : [el('p', {}, 'This data has no accounts for this year, so we left it blank. ', whatWeDid(s, 'gap', y.fy))]));
  };
  const flagged = s.chart.some((y) => y.accounts?.flags.length);
  return el('div', { class: 'figures-panel' }, el('h2', {}, 'Revenue and profit'),
    el('p', { class: 'hint' }, 'Pick a year to see its figures.', flagged && ' A dot marks one we changed.', ' Profit has its own scale.'),
    chart(s.chart, draw), readout);
}

function timeline(s) {
  return el('section', {}, el('h2', {}, 'Year by year'),
    el('p', { class: 'hint' }, 'Financial years, April to March. Dates are when each form was filed.'),
    s.years.length ? el('ol', { class: 'years' }, s.years.map((y) => el('li', { class: y.gap ? 'gap' : y.accounts ? (y.accounts.profit < 0 ? 'down' : 'up') : 'gap' },
      el('p', { class: 'when' }, y.fy),
      el('div', { class: 'result' }, el('h3', {}, y.title),
        y.accounts && el('p', { class: 'figures' }, el('span', {}, `${money(y.accounts.revenue)} revenue`), el('span', { class: y.accounts.profit < 0 ? 'neg' : 'pos' }, `${money(y.accounts.profit)} ${y.accounts.profit < 0 ? 'loss' : 'profit'}`), source(y.accounts.id)),
        y.change && el('p', { class: 'change' }, y.change),
        y.accounts?.flags.map((f) => el('p', { class: 'flag' }, NOTES[f](y.accounts)))),
      y.events.length > 0 && el('div', { class: 'happened' }, folded(y.events.map(event), 'ul', 'events', 'event')))))
      : el('p', {}, 'None of these filings has a date we can place on a timeline.'));
}
const event = (e) => el('li', { class: e.doubt && 'doubt' }, el('span', {}, e.text), ' ',
  el('small', {}, e.doubt ? ['Date unclear: the filing says ', showDate(e.date), ', before the loan was registered. '] : e.date ? `${showDate(e.date)} ` : '', source(e.id)));

const GROUPS = [
  ['changed', 'Figures we chose or corrected'],
  ['open', 'Questions the data can’t answer'],
  ['tidied', 'Small things we tidied up'],
];
function problems(s) {
  return el('section', { id: 'problems' }, el('h2', {}, s.issues.length ? `${plural(s.issues.length, 'problem')} we found in the data` : 'No problems found in the data'),
    el('p', { class: 'hint' }, s.issues.length ? 'And what we did about each one.' : 'Every filing could be read as it is.'),
    GROUPS.map(([kind, title]) => {
      const items = s.issues.filter((i) => i.kind === kind);
      return items.length > 0 && el('div', { class: `group ${kind}` }, el('h3', {}, title), el('ul', {}, items.map((i) => el('li', { id: `problem-${s.issues.indexOf(i) + 1}` },
        el('h4', {}, i.title), swaps(i.swaps), el('p', {}, i.found), el('p', { class: 'did' }, i.did),
        i.ids.length > 0 && el('p', { class: 'ids' }, i.ids.slice(0, 8).map((id) => [source(id), ' ']), i.ids.length > 8 && `and ${i.ids.length - 8} more`)))));
    }));
}

// What was filed next to what we show, for figures we changed.
const swaps = (rows) => rows.length > 0 && el('dl', { class: 'swaps' }, rows.map((r) => el('div', {},
  el('dt', {}, r.label),
  el('dd', { class: 'from' }, el('small', {}, 'Filed'), r.from),
  el('dd', { class: 'to' }, el('small', {}, 'We show'), r.to))));

function register(s) {
  const rows = s.filings.map((f) => el('li', { 'data-id': f.id, tabindex: '-1' },
    el('b', {}, f.id), el('span', {}, f.form), el('span', {}, showDate(f.date)), el('span', { class: 'raw' }, rawText(f.raw))));
  return el('section', {}, el('details', { id: 'register' }, el('summary', {}, `See all ${plural(s.filings.length, 'filing')}, as filed`), el('ul', { class: 'register' }, rows)));
}
const rawText = (raw) => Object.entries(raw).filter(([k, v]) => !['id', 'form', 'filed'].includes(k) && v != null).map(([k, v]) => `${k.replace('_inr', ' (₹)').replaceAll('_', ' ')}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ');

function folded(items, tag, cls, noun) {
  if (!items.length) return null;
  const first = el(tag, { class: cls }, items.slice(0, VISIBLE));
  if (items.length <= VISIBLE) return first;
  return [first, el('details', { class: 'more' }, el('summary', {}, `Show ${plural(items.length - VISIBLE, `more ${noun}`)}`), el(tag, { class: cls }, items.slice(VISIBLE)))];
}

// A filing number that opens the list of filings at that row, with a way back.
const source = (id, label = 'Filing') => {
  const link = el('button', { type: 'button', class: 'source', 'aria-label': `See filing ${id}`, onclick: () => {
    document.querySelector('#register').open = true;
    document.querySelector('.back')?.remove();
    const row = [...document.querySelectorAll('.register li')].find((r) => r.dataset.id === id);
    if (!row) return;
    row.append(el('button', { type: 'button', class: 'quiet back', onclick: (e) => {
      e.currentTarget.remove();
      const target = link.isConnected ? link : main;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: link.isConnected ? 'center' : 'start' });
    } }, 'Back to where you were'));
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
  } }, `${label} ${id}`);
  return link;
};

document.querySelector('#open-input').addEventListener('click', () => dialog.showModal());
document.querySelector('#file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  finish(await file.text());
});
dialog.addEventListener('click', (e) => {
  const name = e.target.dataset?.sample;
  if (name === undefined) return;
  if (!name) { dialog.close(); loadOriginal(); scrollTo(0, 0); return; }
  finish(typeof samples[name] === 'function' ? samples[name]() : samples[name]);
});
function finish(text) { dialog.close(); show(text); main.focus({ preventScroll: true }); scrollTo(0, 0); }

loadOriginal();
