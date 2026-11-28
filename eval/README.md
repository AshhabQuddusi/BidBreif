# BidBrief evaluation

Run the text-only baseline with `pnpm eval`. Set `BIDBRIEF_MODEL_URL` to a running local model server, for example `http://127.0.0.1:3261`, and run the same command to compare it with the live model. The default model alias is `Qwen3-0.6B`.

The fixture set contains five synthetic tender scenarios. It includes the practice bid and four development scenarios. All five informed implementation checks. Each annotated requirement names its file, page, source line and expected category. The runner reports precision and recall twice, once for finding the right source line and once for finding the right line with the right category. It separately checks whether each displayed excerpt matches that file and line, whether deadline warnings match expectations, and elapsed time.

The [recorded output](results.json) is one local run. Exact citations show that the text comes from the submitted sources. Category accuracy and false positives have their own scores. These short synthetic cases do not measure accuracy across full government tenders, performance on scanned PDFs, or clerk outcomes.
