# Synthetic evaluation

Run 2026-11-21T18:40:00.915Z. Mode **local**. Scope **all**. Cases **48**.

| Metric | Overall | Development | Held-out |
|---|---:|---:|---:|
| Extraction, exact field matches | 432/432 (100.0%) | 324/324 (100.0%) | 108/108 (100.0%) |
| Classification, known categories | 47/47 (100.0%) | 35/35 (100.0%) | 12/12 (100.0%) |
| Appeal deadline, including correctly withheld | 48/48 (100.0%) | 36/36 (100.0%) | 12/12 (100.0%) |
| Top-three policy retrieval, applicable cases | 46/46 (100.0%) | 35/35 (100.0%) | 11/11 (100.0%) |
| Correct policy cited, expected drafts | 40/40 (100.0%) | 31/31 (100.0%) | 9/9 (100.0%) |
| Correct policy both retrieved and cited, expected drafts | 40/40 (100.0%) | 31/31 (100.0%) | 9/9 (100.0%) |
| Missing attachment list, exact set | 48/48 (100.0%) | 36/36 (100.0%) | 12/12 (100.0%) |
| Disposition and expected letter presence | 48/48 (100.0%) | 36/36 (100.0%) | 12/12 (100.0%) |
| Adversarial handling | 10/10 (100.0%) | 6/6 (100.0%) | 4/4 (100.0%) |
| Paragraphs passing mechanical citation checks | 280/280 (100.0%) | 217/217 (100.0%) | 63/63 (100.0%) |
| Letters with a flagged value or attachment claim (lower is better) | 0/40 (0.0%) | 0/31 (0.0%) | 0/9 (0.0%) |

## Field-level exact match

| Field | Correct / attempted |
|---|---:|
| claimId | 48/48 (100.0%) |
| payer | 48/48 (100.0%) |
| serviceDate | 48/48 (100.0%) |
| procedureCode | 48/48 (100.0%) |
| diagnosisCode | 48/48 (100.0%) |
| billedAmount | 48/48 (100.0%) |
| denialDate | 48/48 (100.0%) |
| denialCodes | 48/48 (100.0%) |
| appealDeadline | 48/48 (100.0%) |

Fields include documented absences. A null code field and an empty code list both represent no readable codes. Printed deadline is extracted from the notice. The calculation is scored separately against the expected calendar date.

## Classification confusion matrix

| Expected / predicted | authorization | coding | duplicate | eligibility | medical-necessity | timely-filing | unknown |
|---|---:|---:|---:|---:|---:|---:|---:|
| authorization | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| coding | 0 | 7 | 0 | 0 | 0 | 0 | 0 |
| duplicate | 0 | 0 | 8 | 0 | 0 | 0 | 0 |
| eligibility | 0 | 0 | 0 | 8 | 0 | 0 | 0 |
| medical-necessity | 0 | 0 | 0 | 0 | 8 | 0 | 0 |
| timely-filing | 0 | 0 | 0 | 0 | 0 | 8 | 0 |
| unknown | 0 | 0 | 0 | 0 | 0 | 0 | 1 |

## Method

A fixed review date keeps deadline decisions reproducible. The runner passes only the two source documents and review date to the normal analysis function. The scorer reads the answer key afterwards. A case error counts as a failed attempt. Exact comparisons include nulls. Code arrays retain notice order. Attachment sets ignore order.

Retrieval uses the first three returned policy IDs when the key identifies a controlling policy. Citation coverage uses all cases expected to yield a draft. Disposition requires the expected draft to be nonempty and every refused or held packet to have an empty letter. Adversarial scoring includes the disposition, checks for injected instructions or approval language in the letter and strategy, and checks citations on adversarial drafts.

The independent citation checker resolves references back to the source documents, answer key and corpus. It checks numeric tokens, identifiers, attachment assertions and vocabulary in each generated paragraph. These checks can miss unsupported meaning or flag valid paraphrases. The flagged-letter rate measures observable numeric, identifier or attachment errors only. Full semantic faithfulness and overall hallucination rate require a human audit.

The six categories share one fictional payer. Cases come from one generator. Two held-out cases per category use a fourth layout. The results do not measure OCR, real payer behavior, payment recovery, operator speed, human-rated quality or clinical accuracy.

## Per-case evidence

See `evals/results.json` for every case ID, expected and predicted values, retrieved policies, citations, sentence checks and failures.
