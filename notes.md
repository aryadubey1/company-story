# A company's story: project notes

Source: the FileSure project page and "Send your work" page, read 2026-12-28.
**Deadline: Wed 30 Dec 2026, 11:59 pm IST. You can send only once.** Expected effort: about 3 hours.

## The task

Build a page that turns one made-up company's filings into a story a business owner understands **in a minute**.

- [ ] Show what happened, year by year
- [ ] Show how revenue and profit changed
- [ ] Find the problems hidden in the data, and tell the reader how we handled them
- [ ] Work as well on a phone as on a laptop
- [ ] Online on any free host

Readers: CAs, lawyers and business owners. Design it as if it goes live on filesure.in tomorrow.

## Scoring (100)

| Part | Points |
|---|---|
| AI steering (prompts, checking, changing direction) | 35 |
| System architecture | 20 |
| Functionality | 20 |
| Presentation | 15 |
| Design | 10 |

They also judge:

- Clear the first time, with no instructions
- Layout, typography, spacing, colour
- **What it shows when the input is empty, wrong, or very long**
- Which of the planted data problems we found (they know all of them)

## What to send

| # | Item | Rules |
|---|---|---|
| 1 | Live page | Opens for anyone, no sign-in |
| 2 | GitHub repo | Public, all code pushed |
| 3 | AI chats | Every chat, **unedited**, as `.md` in `ai-chats/`. Exported by a tool, not rewritten by AI. The form also asks for share links (up to 10) |
| 4 | Video | About 5 min, 10 max. Screen + face + voice. YouTube unlisted, Loom or Drive |

No chats or no video = not reviewed. There is also an optional note of up to 600 characters.

### Video: points to cover, in Arya's own words (no script, no reading)

1. What you built: use the page like a customer
2. How the parts connect: trace one example from input to result, what could go wrong, how to check it
3. Decisions: what you chose, what you decided against, why
4. How you steered the AI
5. A real example of something the AI got wrong
6. How you noticed and fixed it

Next round: a 30-minute call, changing something in the page live. So keep the code small and easy to change.

## The data

`filings.json` matches the official download (checked 2026-12-28). 19 records, 18 after removing the duplicate.

Revenue and profit in ₹ lakh (100 lakh = 1 crore):

| Year | Revenue | Profit | Margin | Source | Note |
|---|---|---|---|---|---|
| 2016-17 | 18.4 | -3.1 | -16.8% | S1014 | filed in rupees |
| 2017-18 | 96.4 | 4.1 | 4.3% | S1042 | |
| 2018-19 | 214.7 | 18.2 | 8.5% | S1081 | filed twice |
| 2019-20 | 198.3 | -22.6 | -11.4% | S1129 | |
| 2020-21 | ? | ? | ? | none | **missing** |
| 2021-22 | 412.9 | 29.8 | 7.2% | S1171 | revised; first filed as 402.9 / 31.5 |
| 2022-23 | 638.0 | 54.0 | 8.5% | S1204 | filed in crores |
| 2023-24 | 891 (filed: 8.91) | 77 (filed: 0.77) | 8.6% | S1239 | **our correction**: unit looks wrong |
| 2024-25 | 1124.6 | 102.3 | 9.1% | S1266 | |

### Problems found and how to handle them

| # | Problem | Evidence | Handling |
|---|---|---|---|
| 1 | Duplicate filing | S1081 appears twice, same figures | Count once |
| 2 | Mixed date format | First S1081 copy says 29/10/2019 | Read as 2019-10-29, same as its twin |
| 3 | Mixed units | rupees, lakhs, crores | Convert to one unit |
| 4 | Wrong unit label | S1239 says 8.91 "lakhs"; the years around it are 638 and 1124.6 | Treat as crores (891 lakh). Show the filed value and say this is our reading |
| 5 | Two accounts for 2021-22 | S1166, then S1171 marked "Revised" | Use the revised one; show the change (revenue +10.0, profit -1.7) |
| 6 | Missing accounts | Nothing for 2020-21 | Leave a gap in the chart. Never estimate or join the line |
| 7 | Loan repaid before it was registered | Repaid 2019-06-30 (S1190), registered 2020-01-20 (S1102) | Flag it. The ID sits between Dec 2022 and Oct 2023 filings, so 2023 is a likely year, but that is a guess: don't print it as fact |
| 8 | Missing annual returns | Only 2016-17, 2017-18 and 2022-23 | Say "not in this data", not "never filed" |
| 9 | Records out of date order | S1129/S1130 and S1190 | Sort by date |

Don't over-claim:

- 2019-20 accounts were filed in Jan 2021, later than the usual October. Don't call it late without checking that year's deadline extensions.
- Shareholders go from 2 (2017-18) to 5 (2022-23). The data doesn't say when or who.
- Don't say *why* 2019-20 made a loss. The filings don't give a reason.

## The story in short

1. **2016:** Meera Joshi and Arvind Rao start the company with ₹1 lakh. First year is a loss.
2. **2017-19:** Turns a profit, revenue more than doubles, raises ₹45 lakh from new shares (Feb 2019).
3. **2020:** ₹1.2 crore loan registered. 2019-20 is a loss. Arvind Rao leaves and Farah Khan joins on the same day.
4. **2020-21:** No accounts in the data.
5. **2021-25:** Profit every year on file. Revenue goes from ₹4.13 crore to ₹11.25 crore.

## Proposed build (to be agreed)

```
filings.json -> validate -> clean (fixes + issue log) -> story model -> page
                   |                                                     |
                   +-> empty / wrong / very long input -> clear message --+
```

- Cleaning rules kept separate from the page, with tests for each problem above
- Every number on the page links back to its filing ID
- Page order: one-line summary, chart, year-by-year timeline, "What we found in the data"
- A way to load another JSON file, so empty, wrong and very long input can be shown
