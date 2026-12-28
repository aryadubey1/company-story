// Awkward inputs, so anyone can see how the page copes with them.
export const samples = {
  empty: '{ "company": "New Company Private Limited", "filings": [] }',
  broken: '{ "company": "Cut Off Private Limited", "filings": [ { "id": "S1", "form": "Acc',
  long() {
    const filings = [{ id: 'L1', form: 'Incorporation', filed: '1984-05-02', financial_year: null, directors: ['Venkatanarasimharajuvaripeta Subramaniam Krishnamurthy', 'Annapoorneshwari Lakshminarayanan'], capital_inr: 500000 }];
    let n = 2;
    for (let i = 0; i < 41; i++) {
      const y = 1984 + i, revenue = Math.round(40 * 1.13 ** i * (1 + 0.18 * Math.sin(i)) * 10) / 10;
      const fy = `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
      filings.push({ id: `L${n++}`, form: 'Accounts', filed: `${y + 1}-10-28`, financial_year: fy, unit: 'lakhs', revenue, profit: Math.round(revenue * 0.09 * Math.cos(i / 2) * 10) / 10 });
      if (i % 10 === 4) for (let k = 0; k < 9; k++) filings.push({ id: `L${n++}`, form: k % 2 ? 'Director left' : 'Director joined', filed: `${y}-12-${10 + k}`, financial_year: null, name: `Director Number ${i + (k >> 1)}` });
    }
    return JSON.stringify({ company: 'The Great Southern Peninsular Corrugated Packaging, Paperboard, Printing and Allied Industries (International) Private Limited', filings });
  },
};
