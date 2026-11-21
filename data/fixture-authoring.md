# Synthetic packet authoring

The checked-in fixtures are rendered by a deterministic TypeScript generator. It uses a fixed review date of November 21, 2026. Each category has six development examples and two held-out examples. The held-out inputs use a different document layout. All examples share the same authoring system, which limits claims about generalization.

The following prompt can produce additional candidate packets from a privately supplied answer key. No model was used to generate the checked-in fixtures.

> Write one fictional denial notice and one fictional claim summary for a billing clerk. Use only the supplied answer key, adjustment-code interpretations, and policy excerpts. Put the denial date, payer and adjustment in the notice. Put the service date, procedure, diagnosis, amount and attachment inventory in the claim. Include the same synthetic claim identifier on both documents. Keep verdicts, retrieval identifiers and expected outcomes out of the text. Honor the requested challenge condition, including any deliberate missing field or disagreement. Do not add a person’s name, actual contact details, or clinical findings. Return the two document texts. Preserve all amounts and dates exactly.

Keep any evaluation answer key outside the production retrieval corpus. Spot-check paired documents against the key before adding cases. For an unreadable pair, unknown payer, or conflicting denial dates, the key records unavailable values explicitly.

Rebuild from the project root with `pnpm exec tsx data/generate-fixtures.ts`. The optional command `python data/render-sample.py` rebuilds the first demo’s photocopy-style PDF using ReportLab. The PDF retains a text layer. Its companion claim summary is in `public/samples/authorization-claim.txt`.
