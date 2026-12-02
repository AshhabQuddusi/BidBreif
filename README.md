# BidBrief

BidBrief helps a clerk at a small Indian business turn a government tender and any corrigendum into a source-linked checklist for a manager to review before bidding.

Built for Homingo Hack Days, LLM Apps C1, **The $15-an-hour expert**. [Problem statement](https://hackathon.homingo.co.in/problem-statements#c1)

[Download the 55-second demo](docs/demo.mp4) to see a live local model run and the review brief export.

## The task

- **User** — A clerk at a small supplier who has limited tender experience.
- **One job** — Read a tender and up to three corrigenda, identify the paperwork and deadlines, and tell a manager what still needs checking.
- **Finished** — The clerk has checked the checklist against the cited lines, marked available and missing evidence, and downloaded a brief with open items and any deadline differences. The manager decides whether to bid.

The practice bid is a fictional HVAC maintenance tender influenced by a public IIT Dharwad tender. It includes Indian procurement examples like GST and PAN certificates, a CA-certified turnover statement with UDIN, and an EMD or exemption document. [Public eProcure listing](https://eprocure.gov.in/eprocure/app?component=%24DirectLink_0&page=FrontEndAdvancedSearchResult&service=direct&sp=SbTKECih8xvM9Apjy8DqmYA%3D%3D)

## Run locally

Use Node.js 22.12 or later and pnpm 11.25.

```sh
pnpm install --frozen-lockfile
pnpm start
```

Open [localhost:3260](http://127.0.0.1:3260) and select **Check sample**. To check your own papers, choose **Use my papers**, then add an English PDF or TXT file or paste English text. Each file can be up to 4 MB, each PDF up to 12 pages, and the combined extracted text up to 45,000 characters. For a scanned PDF, paste text from OCR. Use public or synthetic documents during the demo.

### Language and spoken guidance

The interface and downloaded checklist support English and all 22 languages in India’s Eighth Schedule. **Choose language** lists each language in its own script and remembers the choice on the device. **Hear the steps** plays a bundled spoken guide in the selected language. The guide downloads when tapped and can be stopped with the same button. BidBrief reads English tender notices and cites the original text in the results. The interface translations are drafts pending fluent-speaker review. [National Portal of India](https://www.india.gov.in/category/justice-law-grievances)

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

The hosted preview replays the recorded Qwen result for the exact practice documents and uses text checks for uploaded or pasted documents. You get the same behaviour locally when the model URL is unset. A local run with the model configured shows **AI and text checks** in the result. If a configured call fails, the app keeps the text matches and reports that model review was interrupted. The hosted preview currently requires Vercel sign-in. [BidBrief preview](https://bid-breif.vercel.app/)

## How it works

PDF.js extracts text page by page. The checklist reports pages without selectable text and retains the original page numbering. Text checks find labelled requirements and pass candidate prose lines to the configured model. The model returns source IDs and categories. BidBrief validates the IDs and cites the exact source lines, including clear continuations. Model coverage shows how many candidate clauses were reviewed.

When a corrigendum gives both an original and a revised deadline, both readings appear with their citation. The reviewer checks the buyer’s notice, chooses a cited deadline, and records a note for the handoff. The export leads with unresolved dates and open evidence. Changes to the input require reanalysis before exporting.

- **AI tools** — OpenAI Codex supported implementation and testing. Qwen3-0.6B Q4_K_M classifies the candidate clauses via llama.cpp.
- **Speech generation** — The bundled guides are synthetic narration of fixed BidBrief instructions. eSpeak NG 1.52 generated the rule-based voices. Bodo, Dogri, and Maithili use Kenpath’s Svara-TTS v1. Kashmiri uses GAASH Lab’s Bolbosh. Sanskrit uses Hemanth HM’s Ninada v5.1.2 with AI4Bharat Rasa training data (CC BY 4.0). Santali uses Ashraf01k’s Santali Piper model. Manipuri uses the Meitei Mayek speech generator. The output is encoded as MP3 using FFmpeg. [eSpeak NG](https://github.com/espeak-ng/espeak-ng) · [Svara-TTS](https://huggingface.co/kenpath/svara-tts-v1) · [Bolbosh](https://github.com/gaash-lab/Bolbosh) · [Ninada](https://huggingface.co/gnumanth/ninada) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Santali Piper](https://huggingface.co/Ashraf01k/vernacular-pedagogy-santhali) · [Meitei Mayek](https://www.meiteimayek.com/tts)
- **Libraries and runtime** — PDF.js (`pdfjs-dist`), Node.js, and browser JavaScript. The browser plays the pre-generated MP3s and can fall back to a matching [device voice](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) if playback fails. The [Noto font licenses](docs/font-licenses/) cover the self-hosted Indian-script fonts.

## Reproduce the evaluation

```sh
pnpm test
pnpm eval
```

In the bundled HVAC practice case, text checks returned eight items. A local Qwen run returned nine, including the signing-authority requirement on page 2, line 5 of the practice tender.

Across five synthetic development cases, text checks found **16 of 29** annotated requirements. Text checks plus local Qwen found **29 of 29** with zero extra items, assigned **28 of 29** categories correctly, and reproduced all **29** cited source lines. All five expected deadline outcomes matched. The five model-assisted analyses took **6.4 seconds** total on the test machine. [Recorded benchmark](eval/results.json)

Run `pnpm eval` with `BIDBRIEF_MODEL_URL` set to include the local model. A separate development check on selected pages of a public tender and its corrigendum passed seven of eight checks after fixes. The [evaluation notes](eval/README.md) explain the scope and the remaining PDF extraction issue. The judge demo and clerk scorecard are in the [submission notes](docs/SUBMISSION.md).
