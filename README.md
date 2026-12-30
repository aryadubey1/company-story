# A company's story

Turns a company's raw filings into a story a business owner can read in a minute. Built for FileSure's take-home project. The company and its figures are made up.

**Live page:** https://aryadubey1.github.io/company-story/

## Run it

```
npm start     # opens a local server on port 4173
npm test      # Node 20 or later, nothing to install
```

It is plain HTML, CSS and JavaScript with no build step, so any static host works.

## How it fits together

```
filings.json
   |
clean.js    reads and checks the file, fixes what it can, logs every problem
   |
story.js    turns clean filings into headlines, yearly events and chart values
   |
app.js      draws the page (chart.js draws the chart, dom.js builds elements)
```

`clean.js` and `story.js` never touch the page, so the tests run them directly. `format.js` holds dates, financial years and rupee formatting. `samples.js` holds the awkward inputs behind the "Use other data" button.

## Rules we follow

- Never change a number silently. Each fix is listed on the page with the filing number.
- Never estimate a missing year. It stays a gap.
- Correct a unit only when the year is 20 times or more away from the years on both sides, and another unit brings it within 5 times of both. Otherwise show it as filed and flag it.
- Say "not in this data", not "never filed". We can only see this file.

## Problems found in the data

| Problem | Filing | What we did |
|---|---|---|
| 2021-22 accounts filed twice | S1166, S1171 | Used the revised version |
| 2023-24 figures labelled lakhs, almost certainly crores | S1239 | Read as crores and said so |
| No accounts for 2020-21 | none | Left a gap |
| No annual return for six years | none | Said so |
| Loan repaid before it was registered | S1190, S1102 | Marked the date as unclear |
| Same filing listed twice | S1081 | Counted once |
| Date written as 29/10/2019 | S1081 | Read day first |
| 2019-20 accounts filed in January 2021, usually October | S1129 | Shown as filed, not called late |
| Filings out of date order | S1130, S1190 | Sorted by date |
| Rupees, lakhs and crores mixed | all accounts | Converted to one unit |

## Limits

- It reads one company at a time, in the same format as `filings.json`.
- A wrong unit in the first or last year is not detected, because there is only one neighbour to compare with.
