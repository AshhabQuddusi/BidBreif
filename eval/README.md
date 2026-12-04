# BidBrief evaluation

Run the text-only baseline with `pnpm eval`. Set `BIDBRIEF_MODEL_URL` to a running local model server, for example `http://127.0.0.1:3261`, and run the same command to compare it with the live model. The default model alias is `Qwen3-0.6B`.

The fixture set contains five synthetic tender scenarios. It includes the practice bid and four development scenarios. All five informed implementation checks. Each annotated requirement names its file, page, source line and expected category. The runner reports precision and recall twice, once for finding the right source line and once for finding the right line with the right category. It separately checks exact cited ranges, deadline warnings and elapsed time. A live run exits with an error if the model leaves any candidate clauses unchecked.

The [recorded output](results.json) is one local run. Exact citations show that the text comes from the submitted sources. Category accuracy and false positives have their own scores.

## Public PDF development check

We fixed eight checks before running PDF.js and local Qwen on pages 2–4 of GNLU tender PC-09/2026 and its one-page corrigendum. The checks cover the two submission dates, separate bid covers, the bid deposit, PAN and GST evidence, qualifying experience, and the turnover threshold. The first run passed **2 of 8** strict checks. After improving clause wrapping and rule detection, the same packet passed **7 of 8**. A second regression rerun on 4 December passed **8 of 8** after the reader began joining adjacent fragments of a printed amount. The ₹12,000 deposit then matched the source amount. Each run recovered both dates and flagged the discrepancy. [Original tender](https://gnlu.ac.in//Content/gnlu/pdf/tender/NIT%20Notice%20No%20PC-09_2026_RO%20Water%20Purifier%20AMC.pdf) · [Corrigendum](https://gnlu.ac.in//Content/gnlu/pdf/tender/Corrigendum_1_NIT%20Notice%20No%20PC-09_2026_RO%20Water%20Purifier%20AMC.pdf)

The PDF packet informed the fixes. The check covers selected pages and requirements. Whole-tender accuracy and clerk performance remain unmeasured.
