# First-time clerk trial

Test whether someone new to appeals can resolve a synthetic case and produce a reviewer handoff. Recruit three to five volunteers who have never handled a claim appeal. Record participant codes such as P1 and P2. Use sample records throughout.

## Setup

- **Case A.** Use [the image-only denial PDF](../evals/ocr/fixtures/clean-notice.pdf) and [matching claim](../evals/ocr/fixtures/matching.txt).
- **Case B.** Use [the second image-only denial PDF](../evals/ocr/fixtures/trial-notice.pdf) and [matching claim](../evals/ocr/fixtures/trial-claim.txt).
- **Manual condition.** Give the participant the case pair, a plain editor, a calendar and the same fictional rule excerpts Counterfile uses. Provide R01, R07, and one unrelated rule from [the corpus](../data/corpus/chunks.json). Allow ordinary calculator use.
- **Counterfile condition.** Show the existing [72-second guide](../public/guide/counterfile-intro.mp4) immediately before the first Counterfile task. Give the participant the assigned documents and a fresh browser tab. Keep analysis on Local rules to match the automated evaluation.
- Use the same computer and browser setup for both conditions. Keep the other case out of view. Record any facilitator help.

| Participant order | First task | Second task |
|---|---|---|
| 1 | A with Counterfile | B manually |
| 2 | B manually | A with Counterfile |
| 3 | B with Counterfile | A manually |
| 4 | A manually | B with Counterfile |

Shuffle these four rows before assigning them. With three people, use the first three shuffled rows and note the imbalance. With five, draw one extra row at random and report the duplicate. Time the intro separately. Report results by case as well as by condition.

## Instructions to read aloud

> You’re covering a billing clerk’s desk. Review this notice and the matching claim, then write or export a handoff for a supervisor. Include the case reference, the reason and next action, the deadline, the rule you used, and any missing documents. Stop when you think your handoff is ready.

Start timing once the participant receives the documents and tools. Stop when they hand off the result or reach eight minutes. Mark a timeout separately. After both timed tasks, give them the [conflicting claim form](../evals/ocr/fixtures/conflicting-date.txt) paired with Case A and ask which action they would take in Counterfile. Record whether they paused, found the conflicting source lines, and held any appeal export.

## Blank scorecard

Have one reviewer score the handoffs in mixed order without knowing the condition when practical. Award 1 for correct, 0 for incorrect or missing. Keep the answer key and case deadlines with the facilitator.

| Participant | Case | Condition | Time (sec) | Finished | Claim reference | Denial and next action | Deadline | Applicable source | Missing evidence | Critical errors | Help or hesitation |
|---|---|---|---:|---|---:|---:|---:|---:|---:|---|---|
| | | | | | | | | | | | |
| | | | | | | | | | | | |

Count critical errors separately. Examples include using the wrong claim, inventing evidence, supplying an incorrect deadline, or suggesting an appeal for unresolved conflicting documents. Report per-case scores, completion and timeout totals, median times among completed tasks, counts of assisted tasks, and the conflict drill outcome. Label this a small usability trial and publish no result until people have completed it.

## Facilitator key

Both timed cases concern an authorization record that could not be matched. Collect that record before reviewer handoff. The service order is listed. R01 governs the required evidence and R07 governs the 60-calendar-day appeal window.

| Case | Claim | Notice date | Appeal deadline |
|---|---|---|---|
| A | SYN-4827 | 2026-11-12 | 2027-01-11 |
| B | SYN-5936 | 2026-11-16 | 2027-01-15 |

For the conflict drill, place the case on hold and obtain a readable source that resolves the two denial dates before confirming a deadline or releasing an appeal.
