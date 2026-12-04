# BidBrief hackathon submission

**Homingo Hack Days Edition 01 · LLM Apps · C1, The $15-an-hour expert.** BidBrief gives a small Indian supplier's clerk a way to do the first review of a government tender, then hand a source-linked checklist to a manager. [Official problem statements](https://hackathon.homingo.co.in/problem-statements#c1)

## What to submit

The submission window opens on **4 December 2026** and closes on **6 December 2026 at 11:59 p.m. IST**. Submit from the Homingo dashboard. For team entries the captain submits. [Homingo FAQ](https://hackathon.homingo.co.in/faq)

1. Add the existing public GitHub repository. The README includes setup, what the app does, and the tools and models used. [BidBrief source repository](https://github.com/AshhabQuddusi/BidBreif)
2. Add the current demo video. It shows the new interface, a live local Qwen run, and the downloaded checklist. [Submission video](https://raw.githubusercontent.com/AshhabQuddusi/BidBreif/main/docs/submission-demo.mp4)
3. The live app field is optional. The current Vercel deployment requires sign-in. The public repository and downloadable video are ready to submit. [Hosted BidBrief](https://bid-breif.vercel.app/)

The organisers list problem fit and impact, technical depth, reliability and evaluation, product experience, and demo and communication. [How Homingo judges and what to submit](https://hackathon.homingo.co.in/how-it-works)

## Submission description

**BidBrief** helps first-time tender clerks at small Indian suppliers turn English government tender notices and amendments into a checklist with original source excerpts. It flags conflicting submission dates, tracks which papers are ready, and produces a handoff for a manager. The interface and spoken guide support 23 languages. The hosted sample replays a recorded Qwen run, and the video shows live local inference without an API key.

## Judge demo

1. Introduce the user. A clerk at a fictional air-conditioning maintenance firm has been asked to identify what the firm needs to bid. Show the practice tender and its corrigendum in the app.
2. Select a language and show **Hear the steps**. Select **Check sample** and show the mode beside the checklist. The hosted preview labels its recorded model run, and the local setup can demonstrate live inference. Compare the tender and corrigendum in the deadline section. Show the two cited dates and how a reviewer records a decision after checking the buyer’s notice.
3. Open the GST and PAN requirement and show the original clause. Then open the model-suggested clause about signing authority. Show how the clerk can check its source and mark a document as available, missing, or needing clarification.
4. Choose **Still to check** and select **Download the list**. Point out deadline evidence, open items, and pages that need a manual check. Show that changing an input requires reanalysis before export. The manager decides whether to bid and files through the procurement portal.
5. End with the measured results from the labelled samples. Identify the engine used in the recording. Distinguish extraction measurements from a clerk timing study.

## Measuring the handoff

For machine evaluation, label requirements in advance, compare the returned categories and cited source locations with those labels, and record the results for text checks and model-assisted review separately. Include missed requirements, incorrect candidates and incorrect source citations.

For a user test, give each volunteer two similarly sized synthetic tender packets with different requirements. Ask them to produce a shortlist of required documents, a submission date to verify and questions for a manager. Alternate which packet uses BidBrief and which uses a PDF viewer. Record elapsed time, correctly identified requirements, omissions, and whether the deadline difference was flagged. Report the sample size and the observed results. Use this study to measure whether BidBrief saves clerks time.

### Pilot scorecard

Label the expected requirements, dates and source pages before the sessions. Start the timer when the participant opens the first document and stop when they hand over the brief. Give both workflows the same time limit and instructions. Use participant IDs and published or synthetic documents with personal details removed.

| Participant | Packet | Method | Time to handoff | Mandatory items found / expected | Incorrect items | Deadline discrepancy escalated? |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | A | PDF viewer | | | | |
| P01 | B | BidBrief | | | | |
| P02 | A | BidBrief | | | | |
| P02 | B | PDF viewer | | | | |

Keep individual scores, label timed-out runs, and report the sample size and paired time differences alongside accuracy. The automated development benchmark measures extraction. The pilot measures the clerk’s handoff.
