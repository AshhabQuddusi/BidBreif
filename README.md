# Counterfile

Counterfile helps a billing clerk turn a synthetic insurance denial into a first-level appeal with a source for each statement. Built for [Homingo Hack Days C1](https://hackathon.homingo.co.in/problem-statements#c1).

## Who it is for and when the task is finished

- **User.** A clinic or outsourced billing clerk who has no specialist appeals training.
- **One task.** Review a denied claim for the fictional Northwind Health payer and prepare a first-level appeal packet for a human reviewer.
- **Done.** For an eligible sample, the reviewer can trace the denial reason, appeal deadline and letter statements to their sources, identify missing attachments, and copy or print after confirming review. Expired windows and confirmed inactive coverage produce a reason and next action without an appeal letter. Conflicting or unreadable records go to review.

The usability target is a review-ready packet in ten minutes. The human study will measure it.

![The Counterfile case brief showing the next action beside the appeal deadline](docs/counterfile-preview.png)

## Try a case

1. Open **Quick start** for the captioned walkthrough and practice links. In **Prior authorization**, the case brief shows the next action, the deadline calculation and its sources. The primary button opens the outstanding attachment.
2. Try **Conflicting denial dates**. Select **Check flagged fields** to see the original source lines side by side. Confirm a supported value, correct its transcription or place it on hold. A correction reruns analysis. A hold blocks export and stays with a saved case.
3. Collect the required evidence and open the appeal. Select **[R01]** to inspect the payer rule. Enter a reviewer name and confirm to export a reviewed packet with the letter, checklist, open items and source index. An incomplete evidence list keeps the export labelled as a draft.
4. Use **Save to queue** to follow up later. In **Case queue**, assign a clerk, set a follow-up date, add a note or archive a case. Reopen a case to analyze its current documents.
5. Try **Expired filing appeal**, **Confirmed coding correction** or **Confirmed duplicate claim** for a cited handoff. Search the **Rules desk** by adjustment code or denial category.

**Add documents** accepts synthetic TXT, PDF, PNG and JPEG by file picker or drop. [Practice files](public/samples) are included. Samples use a fixed review date. A new case uses the current UTC date.

Queue records and source text are stored in the browser that saved them. Reopening resumes the source documents and creates a fresh analysis when you run it. Export requires review of the current draft.

## Run locally

Use Node.js 24 and pnpm 11. From the repository root:

~~~sh
pnpm install --frozen-lockfile
pnpm dev
~~~

Open the local URL printed by Next.js. Local rules run without an API key. Build and dev commands copy the PDF and OCR workers and language data into the local public directory.

~~~sh
pnpm test
pnpm typecheck
pnpm build
pnpm eval
pnpm eval:report
~~~

See the [release and demo guide](docs/DEMO.md) for Anthropic setup, Vercel and the submission checklist.

The [pitch deck](docs/Counterfile-pitch.pdf) includes the workflow, evaluation and proposed pilot.

## How analysis works

~~~mermaid
flowchart LR
  U[Denial and claim] --> X[Extract and validate fields]
  X --> T[Decode codes and retrieve policy]
  T --> D[Calculate deadline and compare evidence]
  D -->|Expired, inactive, or unresolved| H[Stop or refer for review]
  D -->|Can proceed| L[Draft with source references]
  L --> V[Verify and revise]
  V --> R[Reviewer confirms and exports draft]
~~~

- **Intake.** PDF.js reads PDF text. Tesseract reads scans in the browser. The app blocks common phone and SSN patterns. Use fictional records only.
- **Local rules.** The parser retains source lines. Code lookup and MiniSearch identify the denial category and applicable policy. Calendar arithmetic calculates the inclusive appeal deadline. A grounded template builds the letter and checklist.
- **Live AI.** Haiku extracts typed fields with exact quotes. Sonnet calls the policy, code and deadline tools, then drafts with citations. A separate Sonnet request checks every indexed statement. Code checks references, values and missing attachment placeholders. One repair attempt precedes escalation to a reviewer.
- **Review and export.** The draft connects each paragraph to its sources. The edit check accepts existing verified statements and complete cited source sentences. Human confirmation gates copying and printing. Counterfile never submits an appeal.

## Evaluation

48 generated packets cover six categories for one fictional payer. We used 36 development cases and kept 12 in a separate split until the parser fixes were ready.

The expanded workflow adds a seventh category, bundling, and separates appeal, claim correction, payment reconciliation and specialist review. Six independent synthetic scope cases exercise these routes. Run `pnpm exec tsx evals/scope.ts`.

The [browser intake suite](evals/ocr/README.md) passed five raw-document scenarios, including image-only PDFs, conflicting dates, mismatched claim references and an unreadable scan. The [recorded results](evals/ocr/results.json) include fixture hashes and expected outcomes.

| Metric | Local result |
|---|---:|
| Exact field matches | 432/432 |
| Correct denial category when known | 47/47 |
| Applicable policy in top three | 46/46 |
| Expected policy cited in draft | 40/40 |
| Deadline and missing-evidence sets | 48/48 each |
| Correct dispositions | 48/48 |
| Held-out dispositions | 12/12 |
| Adversarial outcomes | 10/10 |
| Paragraphs passing mechanical citation checks | 280/280 |
| Letters with a flagged number, identifier or attachment claim | 0/40 |

The [report](evals/report.md) includes denominators, confusion matrix and scoring method. [Per-case results](evals/results.json) and [run history](evals/history/README.md) document baseline and final results. Source checks are mechanical. Human semantic review, live-provider performance, time savings and payment recovery remain unmeasured. The dataset shares a fixture generator.

## Data, AI tools, models and libraries

Northwind Health, its policies and all claim records are fictional. The official brief linked no claim dataset. The corpus paraphrases selected public [X12 CARC](https://x12.org/codes/claim-adjustment-reason-codes) and [X12 RARC](https://x12.org/codes/remittance-advice-remark-codes) entries. The 60-day appeal window applies to the fictional policy.

- **Application.** Node.js, pnpm, Next.js, React, React DOM, TypeScript, Tailwind CSS, PostCSS, Zod and MiniSearch.
- **Import.** PDF.js, Tesseract.js, Tesseract WASM and English trained data. ReportLab generated the example PDF. Poppler rendered PDFs for verification.
- **Models.** Anthropic TypeScript SDK and Messages API, with [Claude Haiku 5.5 and Claude Sonnet 5.5](https://platform.claude.com/docs/en/models/overview). Local analysis makes zero provider calls.
- **Checks and demo.** Vitest, tsx, Playwright, Chromium, Windows Speech Synthesis and FFmpeg.
- **AI disclosure.** Codex assisted with implementation, synthetic data, tests, documentation and demo assets. See [DECISIONS.md](docs/DECISIONS.md).

## Next validation

The [clerk trial protocol](docs/CLERK-TRIAL.md) provides matched synthetic scans, counterbalanced assignments, a timed handoff task and a blank scorecard. Run it with three to five first-time users and report completion times, critical errors and assisted attempts.
