# Browser intake evaluation

This separate suite runs synthetic raw documents through the actual upload, PDF.js and Tesseract paths, then checks the local analysis API and rendered disposition. It does not change the original 48-case text evaluation.

The recorded browser run passed **5 of 5 scenarios**. The conflicting scans preserved both source excerpts and yielded review holds with no confirmed deadline. [Run results](results.json)

| Scenario | Raw input | Expected |
|---|---|---|
| Clean scan | PDF containing only a page image and a matching claim TXT | Read the notice, calculate the deadline and produce a cited draft with one missing attachment |
| Second trial scan | Another image-only PDF and matching claim TXT | Verify that the two clerk-trial packets can reach the same workflow from distinct documents |
| Conflicting dates | Skewed, blurred JPEG and a claim with a different denial date | Surface the conflict without confirming a deadline or drafting |
| Mismatched claim | Image-only PDF and a form with a different claim reference | Hold the appeal and withhold deadline confirmation |
| Unreadable scan | PNG containing light speckle without text | Ask for a clearer image or transcribed source |

## Run the suite

Start the Counterfile dev server with `pnpm dev`. Install Playwright and Chromium in a scratch directory or use an existing Playwright module and browser. The harness needs no browser dependency in the app itself. One PowerShell setup from the repository root follows.

```powershell
npm install --prefix ../counterfile-ocr-tools playwright
npx --prefix ../counterfile-ocr-tools playwright install chromium
$env:PLAYWRIGHT_MODULE=(Resolve-Path ../counterfile-ocr-tools/node_modules/playwright).Path
node evals/ocr/run.cjs http://127.0.0.1:3000
```

Set optional `CHROMIUM_PATH` to use an existing Chrome or Chromium executable. Adjust the port to match the dev server. The browser uses a fresh context for each scenario and navigates from an expired sample so every analysis uses the same fictional reference date. The app's own readers process files and the harness checks that the OCR worker ran.

`results.json` records the browser version, UTC run timestamp, SHA-256 fixture hashes and checks for each case. The five scenarios cover a narrow intake workflow with one fictional payer. Regenerate the raw inputs with `python evals/ocr/generate.py` using Pillow 10.1 or later and ReportLab.
