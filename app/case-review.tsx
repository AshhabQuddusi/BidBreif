"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fieldLabels, type Field, type FieldKey, type Packet, type Source, type Statement } from "../lib/types";
import { appealCover, formatHandoff, printPacketText } from "../lib/export-packet";
import { CaseDocket } from "./case-docket";
import { FieldDesk } from "./field-desk";

const categories = {
  authorization: "Prior authorization", "medical-necessity": "Medical necessity",
  "timely-filing": "Timely filing", coding: "Coding", duplicate: "Duplicate claim", eligibility: "Eligibility",
  bundling: "Bundled services",
};
const outcomes = { draft: "Draft available", review: "Needs human review", refuse: "Appeal paused" };
const stamp = (statement: Statement) => [statement.text, ...statement.citations.map(id => `[${id}]`)].join(" ");
function parseLetter(text: string): Statement[] {
  return text.trim().split(/\n\s*\n/).filter(Boolean).map(paragraph => ({
    text: paragraph.replace(/\[([\w-]+)\]/g, "").trim(),
    citations: [...new Set(Array.from(paragraph.matchAll(/\[([\w-]+)\]/g), match => match[1]))],
  }));
}
function dateLabel(value: string | null) {
  if (!value) return "Unconfirmed";
  const timestamp = new Date(value + "T00:00:00Z");
  return Number.isNaN(timestamp.getTime()) ? value : new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(timestamp);
}
function showValue(packet: Packet, key: FieldKey): string {
  const value = packet.fields[key].value;
  if (value == null || value === "" || (Array.isArray(value) && !value.length)) return "Missing";
  if (Array.isArray(value)) return value.join(", ");
  if (key === "billedAmount" && typeof value === "number") return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return String(value);
}
function SourceText({ source }: { source: Source }) {
  return <><span className="source-id">[{source.id}]</span><h3>{source.title}</h3><blockquote>{source.text}</blockquote>
    <small>{/^https?:\/\/[^\s]+$/.test(source.source) ? <a href={source.source} rel="noreferrer" target="_blank">Open source ↗</a> : source.source}</small></>;
}

type Props = {
  packet: Packet; inputs: { denialText: string; claimText: string };
  active: boolean; onCorrect: () => void; onIntake: () => void;
  locked: boolean; saved: boolean; onSave: (reviewed: boolean) => void;
  onReviewChange: (reviewed: boolean) => void; onRecordEvidence: (label: string) => void;
  unverifiedFields: FieldKey[]; onSourceHold: (key: FieldKey, blocked: boolean) => void;
  onCorrectLine: (document: Field["document"], quote: string, replacement: string) => void;
};

export function CaseReview({ packet, inputs, onCorrect, onIntake, active, locked, saved, onSave, onReviewChange, onRecordEvidence, unverifiedFields, onSourceHold, onCorrectLine }: Props) {
  const [tab, setTab] = useState<"brief" | "letter" | "documents">("brief");
  const [letter, setLetter] = useState(packet.letter);
  const [edited, setEdited] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [reviewer, setReviewer] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [checkedFields, setCheckedFields] = useState<FieldKey[]>([]);
  const [feedback, setFeedback] = useState("");
  const [sourceId, setSourceId] = useState(packet.letter.flatMap(s => s.citations)[0] || packet.policyIds[0] || packet.sources[0]?.id);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sourceRef = useRef<HTMLElement>(null);
  const selected = packet.sources.find(s => s.id === sourceId);
  const evidenceRef = useRef<HTMLElement>(null);
  const sourceHold = unverifiedFields.length > 0;
  const canExport = !sourceHold && !locked && packet.outcome === "draft" && letter.length > 0 && edited === null && !checking && !issues.length && confirmed && Boolean(reviewer.trim());
  const missing = packet.evidence.filter(item => !item.present).length;
  const firstMissing = packet.evidence.find(item => !item.present);
  const remaining = packet.daysRemaining;
  const deadlineNote = remaining == null ? "Confirm the denial date" : remaining < 0 ? `${-remaining} days overdue` : remaining === 0 ? "Due on the review date" : `${remaining} days remaining`;
  const caseRef = showValue(packet, "claimId");
  const label = caseRef === "Missing" ? "Unidentified claim" : caseRef;
  const action = packet.nextAction;
  const actionSources = packet.sources.filter(source => action?.citations.includes(source.id));
  const appealAvailable = packet.outcome === "draft" && letter.length > 0;
  const needsEvidence = appealAvailable && firstMissing;
  const reviewed = canExport && !missing;
  const stage = sourceHold ? "Source hold" : needsEvidence ? "Needs evidence" : reviewed ? "Reviewed" :
    appealAvailable ? "Ready for review" : outcomes[packet.outcome];
  const cover = appealCover(packet, letter, label, canExport ? reviewer : "");
  useEffect(() => { if (active) titleRef.current?.focus({ preventScroll: true }); }, [active]);

  function selectSource(id: string) {
    setSourceId(id);
    if (window.matchMedia("(max-width: 850px)").matches) requestAnimationFrame(() => sourceRef.current?.scrollIntoView({ behavior: "instant", block: "start" }));
  }

  async function checkEdits() {
    if (edited === null) return;
    const statements = parseLetter(edited);
    setChecking(true);
    setFeedback("");
    try {
      if (!statements.length || statements.some(statement => !statement.text)) throw new Error("Include at least one complete appeal statement.");
      const response = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ letter: statements, sources: packet.sources, original: packet.letter, reviewSeal: packet.reviewSeal }), signal: AbortSignal.timeout(45_000) });
      const result = await response.json();
      if (!Array.isArray(result.issues)) throw new Error(result.error || "The revision could not be verified. Try again.");
      setIssues(result.issues);
      if (!response.ok && !result.issues.length) throw new Error("The revision could not be verified. Try again.");
      if (response.ok && !result.issues.length) {
        setLetter(statements);
        setEdited(null);
        setFeedback("Revised letter passed the source check. Review it before exporting.");
      }
    } catch (failure) {
      setIssues([failure instanceof Error ? failure.message : "Unable to check this revision. Try again."]);
    } finally { setChecking(false); }
  }

  async function copyLetter() {
    if (!canExport) return;
    try { await navigator.clipboard.writeText(printPacketText(cover, letter)); setFeedback("Appeal, checklist, and cited sources copied."); }
    catch { setFeedback("Clipboard access is unavailable in this browser. Use Print / PDF to save the reviewed packet."); }
  }

  function downloadText(text: string, suffix: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = (label.replace(/[^a-z0-9-]/gi, "-") || "counterfile") + suffix + ".txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openEvidence() {
    const item = evidenceRef.current?.querySelector<HTMLDetailsElement>(".record-evidence");
    if (!item) return;
    item.open = true;
    item.querySelector("summary")?.focus({preventScroll:true});
    item.scrollIntoView({block:"center"});
  }

  function downloadHandoff() {
    if (!action) return;
    downloadText(formatHandoff(packet, label, unverifiedFields), "-handoff");
  }

  function changeConfirmation(next: boolean) {
    if (next !== confirmed) onReviewChange(next);
    setConfirmed(next);
    setFeedback("");
  }

  return <>
    <div className="review-screen">
      <header className="page-heading review-heading">
        <div><span className="folio">Case review</span><h1 tabIndex={-1} ref={titleRef}>{label}<span className="heading-period">.</span></h1>
          <p>{packet.category ? categories[packet.category] : "Category unconfirmed"} <span className="quiet-rule">/</span> {showValue(packet, "payer")}</p></div>
        <div className="review-actions">
          <button type="button" className="button secondary" disabled={locked || checking} onClick={onIntake}>Change case</button>
          <button type="button" className="button primary" disabled={locked || checking} onClick={() => onSave(canExport)}>{saved ? "Update saved case" : "Save to queue"}</button>
        </div>
      </header>
      <div className="case-tabs" role="group" aria-label="Case sections">
        <button type="button" aria-pressed={tab === "brief"} onClick={() => setTab("brief")}>Case brief</button>
        {packet.letter.length > 0 && <button type="button" aria-pressed={tab === "letter"} onClick={() => setTab("letter")}>Appeal letter</button>}
        <button type="button" aria-pressed={tab === "documents"} onClick={() => setTab("documents")}>Source documents</button>
        <span className="mode-stamp">{packet.mode === "live" ? "Live AI" : "Local rules"}</span>
      </div>
      {tab === "brief" && <>
        <CaseDocket packet={packet}
          title={sourceHold ? "Verify the flagged source fields" : needsEvidence ? "Collect the " + firstMissing.label.toLowerCase() : action?.title ?? "Check the case findings"}
          description={sourceHold ? "Review the flagged values against the source documents before exporting." :
            needsEvidence ? "Find the document and add it to the case before review." : action?.instructions[0] ?? packet.plan}
          outcomeLabel={stage}
          deadlineLabel={dateLabel(packet.deadline)} deadlineNote={deadlineNote}
          reason={showValue(packet,"denialCodes")} amount={showValue(packet,"billedAmount")}
          action={sourceHold ? <button type="button" className="button primary" disabled={locked} onClick={() => setTab("documents")}>Check flagged fields</button>
            : needsEvidence ? <button type="button" className="button primary" disabled={locked} onClick={openEvidence}>Open attachment checklist</button>
            : appealAvailable ? <button type="button" className="button primary" disabled={locked} onClick={() => setTab("letter")}>Review the appeal</button>
              : action?.kind === "confirm-records" ? <button type="button" className="button primary" disabled={locked} onClick={() => setTab("documents")}>Check flagged fields</button>
                : <button type="button" className="button primary" disabled={locked || !action} onClick={downloadHandoff}>Download handoff</button>}
          sources={actionSources.length > 0 && <details className="docket-sources">
            <summary>See sources for this action <span>{actionSources.map(source => source.id).join(" · ")}</span></summary>
            {actionSources.map(source => <article key={source.id} className="rule-source">
              <SourceText source={source} />
              {/^[RC]\d+$/.test(source.id) && <Link href={"/rules?source=" + encodeURIComponent(source.id)}>Read in Rules desk</Link>}
            </article>)}
          </details>} />
        <div className="review-grid">
          <section className="paper-section strategy-section"><h2>{packet.outcome === "draft" ? "Appeal strategy" : "Review decision"}</h2>
            <p>{packet.plan}</p>
            {action && action.instructions.length > 1 && <ol className="strategy-steps">{action.instructions.map(instruction => <li key={instruction}>{instruction}</li>)}</ol>}
            <div className="actions-wrap">
              {letter.length > 0 && <button type="button" className="button secondary" disabled={locked} onClick={() => setTab("letter")}>Open appeal letter</button>}
              {packet.outcome !== "draft" && <button type="button" className="button secondary" disabled={locked} onClick={onCorrect}>Correct source documents</button>}
              {action && (sourceHold || action.kind === "confirm-records") && <button type="button" className="button secondary" disabled={locked} onClick={downloadHandoff}>Download review notes</button>}
            </div>
          </section>
          <section className="paper-section" ref={evidenceRef}><span className="folio">{missing ? `${missing} to collect` : "File inventory"}</span><h2>Attachment checklist</h2>
            {packet.evidence.length ? <ul className="evidence-list clerk-evidence">{packet.evidence.map(item => <li key={item.label}>
              <span className={"evidence-symbol " + (item.present ? "present" : "")} aria-hidden="true">{item.present ? "✓" : "!"}</span>
              <div><span>{item.label}</span><small>{item.present ? "Listed in the packet inventory" : "To collect"}</small>
                {!item.present && packet.outcome === "draft" && <details className="record-evidence">
                  <summary>Record as collected</summary>
                  <p>Use this after locating the document. Counterfile updates the inventory and checks the draft again.</p>
                  <button className="button secondary" type="button" aria-label={"Confirm collected: " + item.label} disabled={locked} onClick={() => onRecordEvidence(item.label)}>Confirm collected</button>
                </details>}
              </div>
            </li>)}</ul> : <p>Confirm the denial category to identify the required evidence.</p>}
          </section>
        </div>
        {packet.policyIds.length > 0 && <details className="review-details"><summary>Applicable payer rules <span>{packet.policyIds.length}</span></summary>
          {packet.policyIds.map(id => { const s = packet.sources.find(x => x.id === id); return s && <article key={id} className="rule-source"><SourceText source={s} /></article>; })}</details>}
        <details className="review-details"><summary>How this case was built <span>{packet.trace.length} steps</span></summary>
          <ol className="trace-list">{packet.trace.map((entry,i) => <li key={i}><strong>{entry.tool}</strong><p>{entry.detail}</p></li>)}</ol></details>
      </>}
      {tab === "documents" && <div className="documents-view">
        <FieldDesk packet={packet} held={unverifiedFields} confirmed={checkedFields} locked={locked} onCorrect={onCorrect} onReplace={onCorrectLine}
          onConfirm={key => { onSourceHold(key, false); setCheckedFields(old => old.includes(key) ? old : [...old, key]); }}
          onHold={(key, blocked) => {
            if (blocked) {
              setCheckedFields(old => old.filter(item => item !== key));
              setConfirmed(false);
              setFeedback("");
            }
            onSourceHold(key, blocked);
          }} />
        <details className="review-details"><summary>Submitted documents</summary><div className="raw-docs"><h3>Denial notice</h3><pre>{inputs.denialText}</pre><h3>Claim form</h3><pre>{inputs.claimText}</pre></div></details>
        <details className="review-details"><summary>Source index <span>{packet.sources.length} records</span></summary>{packet.sources.map(s => <article className="rule-source" key={s.id}><SourceText source={s} /></article>)}</details>
      </div>}
      {tab === "letter" && <div className="letter-view">
        <div className="letter-layout"><section className="letter-sheet">
          <div className="letter-mast"><span className="folio">First-level appeal</span><span className="draft-stamp">{reviewed ? "Reviewed" : "Draft"}</span></div>
          <h2>Appeal letter</h2><p className="letter-ref">{label} · {showValue(packet,"payer")}</p>
          {edited === null ? <div className="letter-body">{letter.map((s,i) => <p key={i}>{s.text} {s.citations.map(id => <button type="button" key={id} className={`cite ${id === sourceId ? "selected" : ""}`} aria-label={`Show source ${id}`} onClick={() => selectSource(id)}>[{id}]</button>)}</p>)}</div>
          : <div className="letter-editor"><label htmlFor="letter-text">Edit the draft</label><p>Separate paragraphs with a blank line. Keep source IDs in square brackets.</p><textarea id="letter-text" rows={17} value={edited} disabled={checking} onChange={e => { setEdited(e.target.value); setIssues([]); }} /></div>}
          {issues.length > 0 && <div className="error-note" role="alert"><strong>Revision needs attention</strong><ul>{issues.map((issue,i) => <li key={i}>{issue}</li>)}</ul></div>}
          <div className="actions-wrap">{edited === null ? <button type="button" className="button secondary" onClick={() => { setEdited(letter.map(stamp).join("\n\n")); changeConfirmation(false); }}>Edit draft</button> :
            <><button type="button" className="button primary" onClick={checkEdits} disabled={checking}>{checking ? "Checking…" : "Verify revision"}</button><button type="button" className="text-button" disabled={checking} onClick={() => { setEdited(null); setIssues([]); setFeedback(""); }}>Discard edits</button></>}</div>
        </section><aside className="citation-panel" ref={sourceRef} aria-live="polite"><span className="folio">Citation reader</span>
          {selected ? <SourceText source={selected} /> : <p>Choose a citation in the letter to inspect its source.</p>}
        </aside></div>
        <section className="paper-section export-section">
          <div className="packet-review-heading"><h2>Review &amp; export</h2><span className={"docket-stamp" + (sourceHold || missing ? " review" : reviewed ? " reviewed" : "")}>{stage}</span></div>
          <p>The export includes the letter, attachment checklist, open items and source index.</p>
          {missing > 0 && <div className="packet-open-items"><strong>Evidence to collect</strong><ul>{packet.evidence.filter(item => !item.present).map(item => <li key={item.label}>{item.label}</li>)}</ul>
            <p>The export is marked as a draft until these items are collected.</p></div>}
          {packet.outcome !== "draft" && <div className="error-note">Resolve the flagged case issues and analyze the documents again to enable export.</div>}
          {sourceHold && <p className="error-note">Check {unverifiedFields.map(key => fieldLabels[key].toLowerCase()).join(", ")} to resume export.</p>}
          <div className="review-form"><label>Reviewed by<input type="text" value={reviewer} maxLength={80} placeholder="Reviewer name" onChange={e => { setReviewer(e.target.value); changeConfirmation(false); }} /></label>
          <label className="confirm-check"><input type="checkbox" checked={confirmed} disabled={sourceHold || edited !== null || issues.length > 0 || checking || !reviewer.trim() || packet.outcome !== "draft"} onChange={e => changeConfirmation(e.target.checked)} />I reviewed the letter, sources, and attachments.</label></div>
          <div className="actions-wrap"><button type="button" className="button primary" disabled={!canExport} onClick={copyLetter}>{missing ? "Copy draft" : "Copy packet"}</button>
            <button type="button" className="button secondary" disabled={!canExport} onClick={() => { if (canExport) window.print(); }}>Print / PDF</button>
            <button type="button" className="button secondary" disabled={!canExport} onClick={() => { if (canExport) downloadText(printPacketText(cover, letter), reviewed ? "-reviewed-appeal" : "-appeal-draft"); }}>Download text</button></div>
          <p className="export-feedback" role="status">{feedback}</p>
        </section>
      </div>}
    </div>
    {active && <article className="print-packet">{canExport ? <>
      <header><strong>Counterfile · Synthetic demonstration</strong><h1>{cover.title}</h1>
        <p>{cover.claimRef} · {cover.payer} · Reviewed by {cover.reviewedBy}</p>
        <p>Appeal deadline {dateLabel(cover.deadline)}{cover.sources.some(source => source.id === "D01") ? " [D01]" : ""} · as of {cover.asOf}</p>
      </header>
      <h2>Open items</h2>{cover.unresolved.length ? <ul>{cover.unresolved.map(item => <li key={item}>{item}</li>)}</ul> : <p>None recorded.</p>}
      <h2>Appeal letter</h2>{letter.map((statement,i) => <p key={i}>{stamp(statement)}</p>)}
      <h2>Attachment checklist</h2><ul>{cover.evidence.map(item => <li key={item.label}>{item.present ? "Listed" : "Needed"} — {item.label}</li>)}</ul>
      <h2>Source index</h2>{cover.sources.map(source => <div className="print-source" key={source.id}><h3>[{source.id}] {source.title}</h3><small>{source.source}</small><p>{source.text}</p></div>)}
    </> : <p>Review and confirm the appeal before printing the packet.</p>}</article>}
  </>;
}
