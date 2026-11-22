# Denial Desk decisions

## 2026-11-21 · Scope

A billing clerk reviews a synthetic denial, finds the controlling rule, and prepares a cited first-level appeal for human review. Ten minutes is a usability target. Recovery and time savings require measurement.

Use one fictional payer, Northwind Health, and six categories: missing authorization, medical necessity, timely filing, coding, duplicate, and eligibility. Route other cases for specialist review. All policy windows and claim records are invented for this demo.

The organizer's [C1 brief](https://hackathon.homingo.co.in/problem-statements#c1) includes claims and billing and provides no linked claim dataset. Use synthetic records. Cite the official code reference separately from fictional policies.

Measure field-level extraction accuracy, support for cited letter statements, and time to a review-ready appeal. Also record classification, retrieval, invented facts and guardrail outcomes. Time and quality require a human study.

Keep the requested Haiku 5.5 and Sonnet 5.5 model IDs configurable on the server. The [model catalog](https://platform.claude.com/docs/en/models/overview) lists both. Distinguish local replay, model configuration and a successful provider call.

## 2026-11-22 · Build and evaluation

Renamed the product Counterfile and used a paper, ink and vermilion design with a typeset draft and adjacent source reader.

Advanced local implementation once the skeleton built. The judge path uses deterministic analysis so the casebook works without provider credentials. Haiku uses forced extraction. Sonnet uses automatic tools and structured output.

The development run found a prose token interpreted as a procedure code and one of two conflicting dates incorrectly recorded. The corrected pipeline completed all 48 synthetic packets, including 12 held out. Local results and mock model tests measure different behavior.

## Clerk workflow expansion

Added a captioned guide, browser-local queue, searchable rule desk and structured follow-up decisions. The workbench records collected evidence as a clerk-entered inventory line and runs analysis again. A saved case keeps documents, operational status and follow-up details in its browser. Reopening builds a fresh draft that requires its own review.

Added a seventh category for bundled services and routed confirmed coding errors and duplicate payments to a handoff. Mixed or unsupported reasons require a human check. Six additional synthetic cases exercise those decisions while the original 48-case evaluation stays comparable.

## Case review and handoff

The case brief leads with one action and its supporting sources. The field inspector shows competing excerpts and compares printed with calculated deadlines. Editing a transcription reruns the full analysis. A saved case retains explicit verification holds. Conflicting claim references and unresolved dates keep the deadline unconfirmed.

Export distinguishes reviewed packets from drafts with missing evidence. Print and text outputs include open items, evidence and source provenance. Supervisor handoffs include the recommended action and supporting records. Browser OCR now has its own raw-document evaluation and the clerk trial has a written protocol.
