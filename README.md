# BidBrief

BidBrief helps a clerk at a small Indian business turn a government tender and any corrigendum into a source-linked checklist for a manager to review before bidding.

Built for Homingo Hack Days, LLM Apps C1, **The $15-an-hour expert**. [Problem statement](https://hackathon.homingo.co.in/problem-statements#c1)

[Download the 55-second demo](docs/demo.mp4) to see a live local model run and the review brief export.

## The task

- **User** — A clerk at a small supplier who has limited tender experience.
- **One job** — Read a tender and its optional corrigendum, identify the paperwork and deadlines, and tell a manager what still needs checking.
- **Finished** — The clerk has checked the checklist against the cited lines, marked available and missing evidence, and downloaded a brief with open items and any deadline differences. The manager decides whether to bid.

The practice bid is a fictional HVAC maintenance tender influenced by a public IIT Dharwad tender. It includes Indian procurement examples like GST and PAN certificates, a CA-certified turnover statement with UDIN, and an EMD or exemption document. [Public eProcure listing](https://eprocure.gov.in/eprocure/app?component=%24DirectLink_0&page=FrontEndAdvancedSearchResult&service=direct&sp=SbTKECih8xvM9Apjy8DqmYA%3D%3D)

## Run locally

Use Node.js 22.12 or later and pnpm 11.25.

```sh
pnpm install --frozen-lockfile
pnpm start
```

Open [localhost:3260](http://127.0.0.1:3260) and select **Review practice bid**. To review your own documents, upload a selectable PDF or TXT file, or paste the text. The upload limit is 4 MB per file and 12 pages per PDF. For scanned PDFs, paste text from OCR. Use public or synthetic documents during the demo.

### Enable the local model

Download llama.cpp build `b12833` with `llama-server` and the `Q4_K_M` GGUF quantization of Qwen3-0.6B. The model runs on your machine without an API key. [llama.cpp build b12833](https://github.com/ggml-org/llama.cpp/releases/tag/b12833) · [Qwen3-0.6B Q4_K_M weights](https://huggingface.co/bartowski/Qwen_Qwen3-0.6B-GGUF)

Start llama.cpp in a separate terminal. Adjust the executable and weights paths to match your downloads.

```sh
llama-server --model /path/to/Qwen_Qwen3-0.6B-Q4_K_M.gguf --alias Qwen3-0.6B --host 127.0.0.1 --port 3261 --ctx-size 8192 --parallel 1 --threads 4 --n-gpu-layers 0 --reasoning off --no-webui --cors-origins localhost --no-cors-credentials
```

Set the model URL when starting BidBrief in PowerShell.

```powershell
$env:BIDBRIEF_MODEL_URL = 'http://127.0.0.1:3261'
pnpm start
```

In bash or zsh, set the URL for the start command.

```sh
BIDBRIEF_MODEL_URL=http://127.0.0.1:3261 pnpm start
```

The hosted preview replays the recorded Qwen result for the exact practice documents and uses text checks for uploaded or pasted documents. You get the same behaviour locally when the model URL is unset. A local run with the model configured shows **Local LLM + text checks** in the result. If a configured call fails, the app keeps the text matches and reports that model review was interrupted. [BidBrief preview](https://counterfiles-dev.vercel.app/)

## How it works

PDF.js extracts text page by page. Text checks find labelled requirements and pass candidate prose lines to the configured model. The model returns source IDs and categories. BidBrief validates the IDs and quotes the selected text from the uploaded document, with the source file, page, and line number. If the tender and corrigendum give different deadlines, the brief includes both and asks the reviewer to confirm which one applies.

- **AI tools** — OpenAI Codex supported implementation and testing. Qwen3-0.6B Q4_K_M classifies the candidate clauses via llama.cpp.
- **Libraries and runtime** — PDF.js (`pdfjs-dist`), Node.js, and browser JavaScript.

## Reproduce the evaluation

```sh
pnpm test
pnpm eval
```

In the bundled HVAC practice case, text checks returned eight items. A local Qwen run returned nine, including the signing-authority requirement on page 2, line 5 of the practice tender.

Across five synthetic development cases, text checks found **16 of 29** annotated requirements. Text checks plus local Qwen found **29 of 29** with zero extra items, assigned **28 of 29** categories correctly, and reproduced all **29** cited source lines. All five expected deadline outcomes matched. The live calls took **5.7 seconds** total on the test machine. [Recorded benchmark](eval/results.json)

All 12 regression tests passed. Run `pnpm eval` with `BIDBRIEF_MODEL_URL` set to include the local model. These measurements reflect the development fixtures. Measuring clerk time and coverage across tender formats requires further testing. The judge demo and timing exercise are in the [submission notes](docs/SUBMISSION.md).
