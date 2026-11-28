"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import demoCases from "../data/demo.json";
import { loadQueueCase, saveQueueCase, setQueueStage, type QueueCase } from "../lib/case-queue";
import { replaceTranscriptionLine } from "../lib/transcription";
import type { Field, FieldKey, Packet } from "../lib/types";
import { readDocument } from "../lib/import-file";
import { CaseReview } from "./case-review";

type DemoCase = { id: string; title: string; denialText: string; claimText: string; asOf: string };
const cases: DemoCase[] = demoCases;
type Inputs = { denialText: string; claimText: string };
const emptyInputs = { denialText: "", claimText: "" };
const documentLabels = { denialText: "Denial notice", claimText: "Claim form" } as const;

function SampleDocuments({ sample }: { sample: DemoCase }) {
  return (
    <div className="sample-documents" aria-label="Source excerpts">
      <figure>
        <figcaption>Denial notice</figcaption>
        <blockquote>{sample.denialText.split("\n").filter(line => /^(Payer|Claim (ID|ref)|Denial date|Notice date|CARC):/i.test(line)).join("\n")}</blockquote>
      </figure>
      <figure>
        <figcaption>Claim form</figcaption>
        <blockquote>{sample.claimText.split("\n").filter(line => /^(Claim (ID|ref)|Denial date|Date of service|Service date|DOS|Billed amount|Charge):/i.test(line)).join("\n")}</blockquote>
      </figure>
    </div>
  );
}

export default function ClaimsWorkspace({ initialSample, savedId, liveEnabled }: {initialSample?: string; savedId?: string; liveEnabled: boolean}) {
  const [chosen, setChosen] = useState(() => Math.max(0, cases.findIndex(sample => sample.id === initialSample)));
  const [source, setSource] = useState<"sample" | "custom">(savedId ? "custom" : "sample");
  const [inputs, setInputs] = useState<Inputs>(emptyInputs);
  const [fileNames, setFileNames] = useState<Inputs>(emptyInputs);
  const [dropField, setDropField] = useState<keyof Inputs>();
  const [stored, setStored] = useState<QueueCase>();
  const [saveMessage, setSaveMessage] = useState("");
  const [referenceId, setReferenceId] = useState<string>();
  const [mode, setMode] = useState<"local" | "live">("local");
  const [packet, setPacket] = useState<Packet>();
  const [analysisId, setAnalysisId] = useState(0);
  const [showReview, setShowReview] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState("");
  const [error, setError] = useState("");
  const [stages, setStages] = useState<string[]>([]);
  const [analyzed, setAnalyzed] = useState<{ inputs: Inputs; title: string; referenceId?: string; queueId?: string; unverifiedFields: FieldKey[] }>();
  const intakeHeading = useRef<HTMLHeadingElement>(null);
  const sampleHeading = useRef<HTMLHeadingElement>(null);
  const request = useRef<AbortController>(null);
  const activeSample = cases[chosen];
  const locked = !hydrated || busy || Boolean(fileBusy);
  const documentsReady = Boolean(inputs.denialText.trim() && inputs.claimText.trim());

  useEffect(() => {
    setHydrated(true);
    if (!savedId) return;
    try {
      const entry = loadQueueCase(savedId);
      if (!entry) throw new Error("That case is not saved in this browser.");
      setStored(entry);
      setInputs({ denialText: entry.denialText, claimText: entry.claimText });
      setReferenceId(entry.referenceId);
      setMode(liveEnabled ? entry.mode : "local");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "This saved case could not be opened.");
    }
  }, [savedId, liveEnabled]);
  useEffect(() => () => request.current?.abort(), []);

  function openIntake() {
    setShowReview(false);
    setError("");
    setSaveMessage("");
    requestAnimationFrame(() => intakeHeading.current?.focus());
  }

  function startNew() {
    setInputs(emptyInputs);
    setFileNames(emptyInputs);
    setStored(undefined);
    setReferenceId(undefined);
    setSource("custom");
    openIntake();
  }

  function correctInputs() {
    if (!analyzed) return;
    setInputs(analyzed.inputs);
    setReferenceId(analyzed.referenceId);
    setFileNames(emptyInputs);
    try { setStored(analyzed.queueId ? loadQueueCase(analyzed.queueId) ?? undefined : undefined); }
    catch { setStored(undefined); }
    if (packet) setMode(packet.mode);
    setSource("custom");
    openIntake();
  }

  async function importFile(key: keyof Inputs, file: File) {
    setFileBusy(documentLabels[key]);
    setError("");
    try {
      const contents = await readDocument(file);
      setInputs(old => ({ ...old, [key]: contents }));
      setFileNames(old => ({ ...old, [key]: file.name }));
      setSaveMessage("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "This file could not be read. Paste the synthetic text instead.");
    } finally {
      setFileBusy("");
    }
  }

  function saveIntake() {
    setError("");
    try {
      setStored(saveQueueCase({ id: stored?.id, ...inputs, title: stored?.title ?? "Unreviewed case", referenceId, mode }));
      setSaveMessage("Intake saved in this browser.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The intake could not be saved.");
    }
  }

  function updateReviewStage(reviewed: boolean, id = analyzed?.queueId) {
    if (!id || !packet || packet.outcome !== "draft" || packet.evidence.some(item => !item.present)) return;
    try { setQueueStage(id, reviewed ? "reviewed" : "ready-for-review"); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The queue stage could not be updated."); }
  }

  function saveReview(reviewed: boolean) {
    if (!analyzed || !packet) return;
    setError("");
    try {
      const entry = saveQueueCase({ id: analyzed.queueId, ...analyzed.inputs, title: analyzed.title, referenceId: analyzed.referenceId, mode: packet.mode, packet, unverifiedFields: analyzed.unverifiedFields });
      if (reviewed) updateReviewStage(true, entry.id);
      setAnalyzed({ ...analyzed, queueId: entry.id });
      setSaveMessage("Case saved in this browser.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The case could not be saved.");
    }
  }

  async function analyze(editedCase?: NonNullable<typeof analyzed>, evidenceMode = mode) {
    if (request.current) return;
    const abort = new AbortController();
    request.current = abort;
    const sample = !editedCase && source === "sample" ? activeSample : undefined;
    const record = editedCase ?? {
      inputs: sample ? { denialText: sample.denialText, claimText: sample.claimText } : inputs,
      referenceId: sample?.id ?? referenceId, queueId: sample ? undefined : stored?.id,
      title: sample?.title ?? stored?.title ?? "Unreviewed case",
      unverifiedFields: sample ? [] : stored?.unverifiedFields ?? [],
    };
    setBusy(true);
    setError("");
    setSaveMessage("");
    setStages(["Opening case file"]);
    try {
      const result = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample ? { sampleId: sample.id, mode: evidenceMode } : { ...record.inputs, asOfSampleId: record.referenceId, mode: evidenceMode }),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(150_000)]),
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
      if (abort.signal.aborted) return;
      if (record.title === "Unreviewed case" && typeof output.fields.claimId.value === "string") record.title = output.fields.claimId.value;
      if (record.queueId) {
        try {
          setStored(saveQueueCase({ id: record.queueId, ...record.inputs, title: record.title, referenceId: record.referenceId, mode: output.mode, packet: output, unverifiedFields: record.unverifiedFields }));
          setSaveMessage("Queue updated.");
        } catch (failure) { setError(failure instanceof Error ? failure.message : "The findings are ready. The queue could not be updated."); }
      }
      setPacket(output);
      setAnalysisId(old => old + 1);
      setAnalyzed(record);
      setShowReview(true);
      window.scrollTo(0, 0);
    } catch (failure) {
      setError(abort.signal.aborted ? "Analysis stopped. Your documents are still here." : failure instanceof Error && failure.name === "TimeoutError"
        ? "The analysis timed out. Your documents are still here. Try again."
        : failure instanceof Error ? failure.message : "The analysis failed. Try again.");
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  function recordEvidence(label: string) {
    if (!analyzed || !packet) return;
    const inventory = "Attached: " + label;
    const declarations = [inventory.toLowerCase(), ("Missing: " + label).toLowerCase()];
    const lines = analyzed.inputs.claimText.trimEnd().split(/\r?\n/).filter(line => !declarations.includes(line.trim().toLowerCase()));
    void analyze({ ...analyzed, inputs: { ...analyzed.inputs, claimText: [...lines, inventory].join("\n") } }, packet.mode);
  }

  function updateSourceHold(key: FieldKey, blocked: boolean) {
    if (!analyzed || !packet || analyzed.unverifiedFields.includes(key) === blocked) return;
    const unverifiedFields = blocked ? [...analyzed.unverifiedFields, key] : analyzed.unverifiedFields.filter(item => item !== key);
    setAnalyzed({ ...analyzed, unverifiedFields });
    if (!analyzed.queueId) return;
    try {
      const entry = saveQueueCase({ id: analyzed.queueId, ...analyzed.inputs, title: analyzed.title, referenceId: analyzed.referenceId, mode: packet.mode, packet, unverifiedFields });
      setStored(entry);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The case queue could not record this hold.");
    }
  }

  function correctLine(document: Field["document"], quote: string, replacement: string) {
    if (!analyzed || !packet) return;
    const key = document === "Denial notice" ? "denialText" : "claimText";
    try {
      const corrected = replaceTranscriptionLine(analyzed.inputs[key], quote, replacement);
      void analyze({ ...analyzed, inputs: { ...analyzed.inputs, [key]: corrected } }, packet.mode);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Open the source documents to correct this line.");
    }
  }

  return (
    <div className="workspace workbench" data-page="claims">
      <div className="masthead"><span>Claims operations <b aria-hidden="true">/</b> {showReview ? "Case review" : "Workbench"}</span></div>
      {showReview && <div className="case-messages">
        {busy && <div className="progress-note" role="status"><span className="working-dot" />{stages.at(-1)} <button className="text-button" type="button" onClick={() => request.current?.abort()}>Stop</button></div>}
        {error && <p className="error-note" role="alert">{error}</p>}
        {saveMessage && <p className="save-note" role="status">{saveMessage} <Link href="/queue">Open case queue</Link></p>}
      </div>}
      {packet && analyzed && (
        <div hidden={!showReview}>
          <CaseReview key={analysisId} packet={packet} inputs={analyzed.inputs} onCorrect={correctInputs} onIntake={openIntake} active={showReview}
            locked={locked} saved={Boolean(analyzed.queueId)} onSave={saveReview} onReviewChange={updateReviewStage} onRecordEvidence={recordEvidence}
            unverifiedFields={analyzed.unverifiedFields} onSourceHold={updateSourceHold} onCorrectLine={correctLine} />
        </div>
      )}
      {!showReview && <>
        <header className="page-heading intake-heading workbench-heading">
          <div><h1 ref={intakeHeading} tabIndex={-1}>Claims workspace.</h1>
            <p>Find out why a claim was denied, what’s due and what to do next.</p></div>
          <Link className="button secondary guide-link" href="/guide"><span aria-hidden="true">▷</span> Watch intro</Link>
        </header>
        <ol className="workbench-steps" aria-label="Case workflow">
          <li aria-current="step"><b>1</b> Add documents</li>
          <li><b>2</b> Check the findings</li>
          <li><b>3</b> Review the next action</li>
        </ol>
        <section className="intake-shell" aria-label="Case intake">
          <div className="intake-bar">
            <div className="file-tabs" role="group" aria-label="Document source">
              <button type="button" aria-pressed={source === "custom"} disabled={locked} onClick={() => { setSource("custom"); setError(""); setSaveMessage(""); }}>Add documents</button>
              <button type="button" aria-pressed={source === "sample"} disabled={locked} onClick={() => { setSource("sample"); setError(""); setSaveMessage(""); }}>Sample casebook</button>
            </div>
            <label className="mode-control">Analysis <select disabled={locked} value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
              <option value="local">Local rules</option><option value="live" disabled={!liveEnabled}>{liveEnabled ? "Live AI" : "Live AI (unavailable)"}</option>
            </select></label>
          </div>
          {source === "sample" ? <div className="sample-spread">
            <div className="case-cover">
              <div className="cover-body">
                <h2 ref={sampleHeading}>{activeSample.title}</h2>
                <div className="case-cover-ref"><span>Practice case</span><span>{activeSample.id}</span></div>
                <p>Open a fictional denial with its claim. See the findings a reviewer would check.</p>
                <button type="button" className="button primary" disabled={locked} onClick={() => void analyze()}>{busy ? "Analyzing case…" : error ? "Retry sample case" : "Review sample case"}</button>
              </div>
              <SampleDocuments sample={activeSample} />
            </div>
            <div className="case-index">
              <h2>Sample casebook</h2>
              <p>Choose a file to review.</p>
              <ul>{cases.map((entry, i) => <li key={entry.id}>
                <button type="button" className="index-entry" aria-pressed={chosen === i} onClick={event => {
                  setChosen(i);
                  setError("");
                  if (event.detail > 0 && window.matchMedia("(max-width: 600px)").matches) {
                    requestAnimationFrame(() => sampleHeading.current?.scrollIntoView({ block: "center" }));
                  }
                }} disabled={locked}>
                  <span>{entry.title}</span><span className="case-index-ref" aria-hidden="true">{entry.id}</span>
                </button>
              </li>)}</ul>
            </div>
          </div> : <div className="custom-intake">
            <div className="section-intro intake-intro"><div><h2>{stored ? stored.title : referenceId ? "Correct the case documents" : "Open a case file"}</h2>
              <p>Use synthetic TXT, PDF, PNG or JPEG files. Check the imported text before analysis.</p></div>
              {(stored || referenceId) && <button type="button" className="button secondary" disabled={locked} onClick={startNew}>Start a new case</button>}
            </div>
            {stored && <p className="inline-note">Saved in this browser. Analyze the documents to make a fresh draft.</p>}
            {referenceId && <p className="inline-note">This practice case uses the sample review date.</p>}
            <div className="document-pair">
              {(Object.keys(documentLabels) as (keyof Inputs)[]).map(key => <div className="input-doc" key={key}>
                <div className="doc-label"><label htmlFor={key}>{documentLabels[key]}</label><span className={inputs[key].trim() ? "doc-ready" : "doc-needed"}>{inputs[key].trim() ? "Ready to check" : "Required"}</span></div>
                <div className={"document-import" + (dropField === key ? " is-over" : "")} onDragOver={e => { e.preventDefault(); if (!locked && e.dataTransfer.types.includes("Files")) setDropField(key); }}
                  onDragLeave={() => setDropField(undefined)} onDrop={e => { e.preventDefault(); setDropField(undefined); if (!locked && e.dataTransfer.files[0]) void importFile(key, e.dataTransfer.files[0]); }}>
                  <label className="file-button">Choose file<input type="file" aria-label={"Import " + documentLabels[key].toLowerCase()} disabled={locked} accept=".txt,.pdf,.png,.jpg,.jpeg"
                    onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (file) void importFile(key, file); }} /></label>
                  <span>{fileNames[key] || "or drop a file here"}</span>
                </div>
                <textarea id={key} disabled={locked} value={inputs[key]} maxLength={18000} aria-describedby={key + "-hint"} placeholder={"Or paste the " + documentLabels[key].toLowerCase() + " here"} onChange={e => { setInputs(old => ({ ...old, [key]: e.target.value })); setSaveMessage(""); }} rows={6} />
                <div className="document-hint"><small id={key + "-hint"}>{key === "denialText" ? "Include the payer, date and denial code." : "Match the claim reference on the notice."}</small>
                  {inputs[key] && <button type="button" className="text-button" disabled={locked} onClick={() => { setInputs(old => ({ ...old, [key]: "" })); setFileNames(old => ({ ...old, [key]: "" })); setSaveMessage(""); }}>Clear text</button>}
                </div>
              </div>)}
            </div>
            <div className="intake-actions">
              <button type="button" className="button primary" disabled={locked || !documentsReady} onClick={() => void analyze()}>{busy ? "Analyzing case…" : "Analyze documents"}</button>
              <button type="button" className="button secondary" disabled={locked || !documentsReady} onClick={saveIntake}>{stored ? "Save changes" : "Save to queue"}</button>
              <details className="sample-downloads"><summary>Download practice files</summary><div><a href="/samples/authorization-notice.pdf" download>Scanned notice (PDF)</a><a href="/samples/authorization-claim.txt" download>Claim form (TXT)</a></div></details>
            </div>
          </div>}
        </section>
        {(busy || fileBusy) && <div className="progress-note" role="status"><span className="working-dot" />{fileBusy ? "Reading " + fileBusy.toLowerCase() + "…" : stages.at(-1)}
          {busy && <button className="text-button" type="button" onClick={() => request.current?.abort()}>Stop</button>}</div>}
        {error && <div className="error-note" role="alert">{error}</div>}
        {packet && <p className="return-link"><button type="button" className="text-button" disabled={locked} onClick={() => setShowReview(true)}>Return to the open case</button></p>}
        {saveMessage && <p className="save-note" role="status">{saveMessage} <Link href="/queue">Open case queue</Link></p>}
      </>}
    </div>
  );
}
