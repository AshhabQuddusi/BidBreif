"use client";

import { useRef, useState } from "react";
import demoCases from "../data/demo.json";
import type { Packet } from "../lib/types";
import { readDocument } from "../lib/import-file";
import { CaseReview } from "./case-review";

type DemoCase = { id: string; title: string; denialText: string; claimText: string; asOf: string };
const cases: DemoCase[] = demoCases;
type Inputs = { denialText: string; claimText: string };
const emptyInputs = { denialText: "", claimText: "" };
const documentLabels = { denialText: "Denial notice", claimText: "Claim form" } as const;

function FileIllustration() {
  return (
    <div className="archive-art" aria-hidden="true">
      <div className="archive-shadow" />
      <div className="archive-back" />
      <div className="archive-claim"><span>CLAIM FORM</span><i /><i /><i /></div>
      <div className="archive-letter"><span>DENIAL NOTICE</span><i /><i /><i /><strong>DENIED</strong></div>
      <div className="archive-face"><span>APPEAL FILE</span><i /></div>
    </div>
  );
}

export default function ClaimsWorkspace() {
  const [chosen, setChosen] = useState(0);
  const [source, setSource] = useState<"sample" | "custom">("sample");
  const [inputs, setInputs] = useState<Inputs>(emptyInputs);
  const [referenceId, setReferenceId] = useState<string>();
  const [mode, setMode] = useState<"local" | "live">("local");
  const [packet, setPacket] = useState<Packet>();
  const [analysisId, setAnalysisId] = useState(0);
  const [showReview, setShowReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState("");
  const [error, setError] = useState("");
  const [stages, setStages] = useState<string[]>([]);
  const [analyzed, setAnalyzed] = useState<{ inputs: Inputs; referenceId?: string }>();
  const intakeHeading = useRef<HTMLHeadingElement>(null);
  const activeSample = cases[chosen];
  const locked = busy || Boolean(fileBusy);

  function openIntake() {
    setShowReview(false);
    setError("");
    requestAnimationFrame(() => intakeHeading.current?.focus());
  }

  function correctInputs() {
    if (!analyzed) return;
    setInputs(analyzed.inputs);
    setReferenceId(analyzed.referenceId);
    setSource("custom");
    openIntake();
  }

  async function importFile(key: keyof Inputs, file: File) {
    setFileBusy(documentLabels[key]);
    setError("");
    try {
      const contents = await readDocument(file);
      setInputs(old => ({ ...old, [key]: contents }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "This file could not be read. Paste the synthetic text instead.");
    } finally {
      setFileBusy("");
    }
  }

  async function analyze() {
    const sample = source === "sample" ? activeSample : undefined;
    const submitted = sample ? { denialText: sample.denialText, claimText: sample.claimText } : { ...inputs };
    setBusy(true);
    setError("");
    setStages(["Opening case file"]);
    try {
      const result = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample ? { sampleId: sample.id, mode } : { ...submitted, asOfSampleId: referenceId, mode }),
        signal: AbortSignal.timeout(150_000),
      });
      if (!result.ok || !result.body) {
        const info = await result.json().catch(() => ({}));
        throw new Error(info.error || "The analysis service could not open this case. Try again.");
      }
      const reader = result.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      let output: Packet | undefined;
      const consume = (line: string) => {
        if (!line.trim()) return;
        const item = JSON.parse(line) as { stage?: string; packet?: Packet; error?: string };
        if (item.error) throw new Error(item.error);
        if (item.stage) setStages(old => [...old, item.stage!]);
        if (item.packet) output = item.packet;
      };
      try {
        while (true) {
          const chunk = await reader.read();
          pending += decoder.decode(chunk.value, { stream: !chunk.done });
          const lines = pending.split("\n");
          pending = lines.pop() ?? "";
          lines.forEach(consume);
          if (chunk.done) break;
        }
        consume(pending);
      } finally {
        await reader.cancel().catch(() => {});
      }
      if (!output) throw new Error("The analysis stopped before a case packet was returned. Try again.");
      setPacket(output);
      setAnalysisId(old => old + 1);
      setAnalyzed({ inputs: submitted, referenceId: sample?.id || referenceId });
      setShowReview(true);
      window.scrollTo(0, 0);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "TimeoutError"
        ? "The analysis timed out. Your documents are still here. Try again."
        : failure instanceof Error ? failure.message : "The analysis failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace" data-page="claims">
      <div className="masthead"><span>Claims operations <b aria-hidden="true">/</b> {showReview ? "Case review" : "Workspace"}</span><span className="edition">Synthetic demo</span></div>
      {packet && analyzed && (
        <div hidden={!showReview}>
          <CaseReview key={analysisId} packet={packet} inputs={analyzed.inputs} onCorrect={correctInputs} onIntake={openIntake} active={showReview} />
        </div>
      )}
      {!showReview && <>
        <header className="page-heading intake-heading">
          <h1 ref={intakeHeading} tabIndex={-1}>Claims workspace<span className="heading-period">.</span></h1>
          <p>Turn a denial notice into an appeal you can trace back to the file.</p>
        </header>
        <section className="intake-shell" aria-label="Case intake">
          <div className="intake-bar">
            <div className="file-tabs" aria-label="Document source">
              <button type="button" aria-pressed={source === "sample"} disabled={locked} onClick={() => { setSource("sample"); setError(""); }}>Sample casebook</button>
              <button type="button" aria-pressed={source === "custom"} disabled={locked} onClick={() => { setSource("custom"); setError(""); }}>Your documents</button>
            </div>
            <label className="mode-control">Analysis <select disabled={locked} value={mode} onChange={e => setMode(e.target.value as typeof mode)}><option value="local">Local rules</option><option value="live">Live AI</option></select></label>
          </div>
          {source === "sample" ? <div className="sample-spread">
            <div className="case-cover">
              <div className="cover-art"><FileIllustration /></div>
              <div className="cover-body">
                <span className="folio">Selected file · {String(chosen + 1).padStart(2,"0")} / {String(cases.length).padStart(2,"0")}</span>
                <h2>{activeSample.title}</h2>
                <p>Review this denial with its matching claim form and fictional payer policy.</p>
                <button type="button" className="button primary" disabled={locked} onClick={analyze}>{busy ? "Analyzing case…" : error ? "Retry sample case" : "Review sample case"}</button>
              </div>
            </div>
            <div className="case-index">
              <h2>Sample casebook</h2>
              <p>Choose a file to review.</p>
              <ol>{cases.map((entry, i) => <li key={entry.id}>
                <button type="button" className="index-entry" aria-pressed={chosen === i} onClick={() => { setChosen(i); setError(""); }} disabled={locked}>
                  <span className="index-number">{String(i + 1).padStart(2,"0")}</span><span>{entry.title}</span>
                </button>
              </li>)}</ol>
            </div>
          </div> : <div className="custom-intake">
            <div className="section-intro"><h2>{referenceId ? "Correct the case documents" : "Open a case file"}</h2>
              <p>Paste synthetic records or import a TXT, PDF, PNG, or JPEG file. Imported text stays editable before analysis.</p></div>
            {!referenceId && <details className="sample-downloads"><summary>Download a sample document pair</summary><div>
              <a href="/samples/authorization-notice.pdf" download>Scanned denial notice (PDF)</a>
              <a href="/samples/authorization-claim.txt" download>Matching claim form (TXT)</a>
            </div></details>}
            {referenceId && <p className="inline-note">Reviewing against the sample’s reference date. <button type="button" className="text-button" disabled={locked} onClick={() => { setReferenceId(undefined); setInputs(emptyInputs); setError(""); }}>Start a new case</button></p>}
            <div className="document-pair">
              {(Object.keys(documentLabels) as (keyof Inputs)[]).map(key => <div className="input-doc" key={key}>
                <div className="doc-label"><label htmlFor={key}>{documentLabels[key]}</label><label className="file-button">Choose file<input type="file" aria-label={`Import ${documentLabels[key].toLowerCase()}`} disabled={locked} accept=".txt,.pdf,.png,.jpg,.jpeg" onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (file) void importFile(key, file); }} /></label></div>
                <textarea id={key} disabled={locked} value={inputs[key]} placeholder={`Paste the synthetic ${documentLabels[key].toLowerCase()} here…`} onChange={e => setInputs(old => ({ ...old, [key]: e.target.value }))} rows={8} />
              </div>)}
            </div>
            <button type="button" className="button primary" disabled={locked || !inputs.denialText.trim() || !inputs.claimText.trim()} onClick={analyze}>{busy ? "Analyzing case…" : error ? "Retry analysis" : "Analyze documents"}</button>
          </div>}
        </section>
        {(busy || fileBusy) && <div className="progress-note" role="status"><span className="working-dot" />{fileBusy ? `Reading ${fileBusy.toLowerCase()}…` : stages[stages.length - 1]}</div>}
        {error && <div className="error-note" role="alert">{error}</div>}
        {packet && <p className="return-link"><button type="button" className="text-button" disabled={locked} onClick={() => setShowReview(true)}>Return to the open case</button></p>}
        <footer className="workspace-foot"><span>Counterfile</span><span>Appeals workbench</span></footer>
      </>}
    </div>
  );
}
