"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  caseReadyForReview, listQueueCases, queuePrefix, queueStages, stageLabels, updateQueueCase, visibleQueueCases,
  type QueueCase, type QueueSort, type QueueStage,
} from "../../lib/case-queue";
import "./queue.css";

const dateLabel = (date: string) => new Intl.DateTimeFormat("en", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
const message = (error: unknown) => error instanceof Error ? error.message : "The saved case could not be updated.";
type EditFields = Pick<QueueCase,"clerk"|"notes"|"stage"|"followUp">;

function CaseEditor({item, onDone}: {item: QueueCase; onDone: (notice: string) => void}) {
  const [version] = useState(item.revision);
  const [changes, setChanges] = useState<EditFields>({clerk:item.clerk, notes:item.notes, stage:item.stage, followUp:item.followUp});
  const [error, setError] = useState("");
  function save(event: FormEvent) {
    event.preventDefault();
    try { updateQueueCase(item.id,changes,version); onDone("Case details saved."); }
    catch (failure) {setError(message(failure));}
  }
  return <form className="queue-edit" onSubmit={save} aria-label={"Edit " + item.title}>
    <div className="queue-fields">
      <label>Assigned clerk<input name="clerk" autoComplete="off" value={changes.clerk} maxLength={80} placeholder="Unassigned"
        onChange={e => setChanges({...changes,clerk:e.target.value})} /></label>
      <label>Stage<select name="stage" aria-label="Stage" value={changes.stage} onChange={e => setChanges({...changes,stage:e.target.value as QueueStage})}>
        {queueStages.map(s => <option key={s} value={s} disabled={
          (s === "reviewed" && item.stage !== "reviewed") || (s === "ready-for-review" && !caseReadyForReview(item))
        }>{stageLabels[s]}</option>)}
      </select></label>
      <label>Follow-up date<input name="follow-up" type="date" value={changes.followUp ?? ""} onChange={e => setChanges({...changes,followUp:e.target.value || null})} /></label>
    </div>
    <label>Case note<textarea name="note" value={changes.notes} maxLength={600} rows={2} placeholder="What should the next clerk know?"
      onChange={e => setChanges({...changes,notes:e.target.value})} /></label>
    {error && <p className="error-note" role="alert">{error}</p>}
    <div className="queue-edit-actions"><button type="submit" className="button primary">Save details</button>
      <button type="button" className="button secondary" onClick={() => onDone("")}>Close editor</button></div>
  </form>;
}

export default function CaseQueue() {
  const [data, setData] = useState<ReturnType<typeof listQueueCases> | null>(null);
  const [readError, setReadError] = useState("");
  const [writeError, setWriteError] = useState("");
  const [notice, setNotice] = useState("");
  const [term, setTerm] = useState("");
  const [stage, setStage] = useState<QueueStage|"all">("all");
  const [archived, setArchived] = useState(false);
  const [sort, setSort] = useState<QueueSort>("next");
  const [editing, setEditing] = useState<string|null>(null);
  const refresh = useCallback(() => {
    try { setData(listQueueCases()); setReadError(""); }
    catch (error) {setReadError(message(error)); setData(null);}
  },[]);
  useEffect(() => {
    refresh();
    const update = (e: StorageEvent) => { if (e.key === null || e.key.startsWith(queuePrefix)) refresh(); };
    window.addEventListener("storage",update);
    window.addEventListener("focus",refresh);
    return () => { window.removeEventListener("storage",update); window.removeEventListener("focus",refresh); };
  },[refresh]);
  const all = data?.cases ?? [];
  const activeCount = all.filter(c => !c.archived).length;
  const rows = visibleQueueCases(all,term,stage,archived,sort);
  function finish(text: string) { setEditing(null); setNotice(text); setWriteError(""); refresh(); }
  function toggleArchive(item: QueueCase) {
    try { updateQueueCase(item.id,{archived:!item.archived},item.revision); finish(item.archived ? "Case restored to the active queue." : "Case archived. Restore it from Archived."); }
    catch (failure) {setWriteError(message(failure)); refresh();}
  }
  return <div className="workspace queue-page" data-page="queue">
    <div className="masthead"><span>Claims operations <b aria-hidden="true">/</b> Case queue</span><span className="edition">Synthetic demo</span></div>
    <header className="page-heading queue-heading">
      <div><h1>Case queue<span className="heading-period">.</span></h1><p>Track deadlines, assign a clerk and pick up a saved case.</p></div>
      <a className="button secondary" href="/">Open workspace</a>
    </header>
    {readError && <div className="error-note" role="alert">{readError} <button type="button" className="text-button" onClick={refresh}>Retry</button></div>}
    {data?.unreadable ? <p className="error-note" role="alert">{data.unreadable} saved {data.unreadable === 1 ? "record could" : "records could"} not be read. The original browser data is preserved.</p> : null}
    {writeError && <p className="error-note" role="alert">{writeError}</p>}
    {!data && !readError && <p className="queue-loading" role="status">Reading this browser’s queue…</p>}
    {data && <section className="queue-list" aria-label="Saved cases">
      <div className="queue-band">
        <div className="file-tabs queue-tabs" aria-label="Case status">
          <button type="button" aria-pressed={!archived} onClick={() => {setArchived(false);setEditing(null);}}>Active <span>{activeCount}</span></button>
          <button type="button" aria-pressed={archived} onClick={() => {setArchived(true);setEditing(null);}}>Archived <span>{all.length-activeCount}</span></button>
        </div>
        <span className="folio">Saved in this browser</span>
      </div>
      <div className="queue-filters">
        <label>Find a case<input name="case-search" type="search" value={term} placeholder="Search by claim, payer or clerk" onChange={e => setTerm(e.target.value)} /></label>
        <label>Stage<select name="stage-filter" aria-label="Filter by stage" value={stage} onChange={e => setStage(e.target.value as typeof stage)}><option value="all">All stages</option>
          {queueStages.map(s => <option key={s} value={s}>{stageLabels[s]}</option>)}
        </select></label>
        <label>Sort by<select name="sort" aria-label="Sort cases" value={sort} onChange={e => setSort(e.target.value as QueueSort)}>
          <option value="next">Earliest next date</option><option value="deadline">Appeal deadline</option><option value="follow-up">Follow-up date</option>
          <option value="updated">Last updated</option><option value="claim">Claim reference</option>
        </select></label>
      </div>
      {!rows.length ? <div className="queue-empty">
        <h2>{term || stage !== "all" ? "No matching cases" : archived ? "No archived cases" : "Your queue is empty"}</h2>
        <p>{term || stage !== "all" ? "Try a different search or stage." : archived ? "Archived cases appear here and can be restored." : "Open a synthetic claim and choose Save to queue to add your first case."}</p>
        {(term || stage !== "all") && <button className="text-button" type="button" onClick={() => {setTerm("");setStage("all");}}>Clear filters</button>}
      </div> : <>
        <div className="queue-record queue-record-header" aria-hidden="true">
          <span>Case file</span><span>Stage</span><span>Dates</span><span>Actions</span>
        </div>
        <ul className="queue-rows">{rows.map(item => <li key={item.id}>
        <div className="queue-record">
          <div className="queue-identity">
            <h2><a href={"/?case="+encodeURIComponent(item.id)}>{item.title}</a></h2>
            <div className="queue-claim-meta">
              {item.claimId && <span>{item.claimId}</span>}
              {item.payer && <span>{item.payer}</span>}
              {!item.claimId && !item.payer && <span>Saved documents</span>}
            </div>
            <p>{item.clerk || "Unassigned"}</p>
          </div>
          <div><span className={"queue-stage stage-"+item.stage}>{stageLabels[item.stage]}</span></div>
          <div className="queue-dates">
            <dl><div><dt>Deadline</dt><dd>{item.deadline ? <time dateTime={item.deadline}>{dateLabel(item.deadline)}</time> : "Unconfirmed"}</dd></div>
            <div><dt>Follow-up</dt><dd>{item.followUp ? <time dateTime={item.followUp}>{dateLabel(item.followUp)}</time> : "Unscheduled"}</dd></div></dl>
          </div>
          <div className="queue-row-actions"><a className="button secondary" href={"/?case="+encodeURIComponent(item.id)}>Reopen case</a>
            <div><button type="button" className="text-button" aria-expanded={editing === item.id} aria-controls={"edit-"+item.id} onClick={() => {setEditing(editing === item.id ? null : item.id);setNotice("");}}>Edit details</button>
              <button type="button" className="text-button" onClick={() => toggleArchive(item)}>{item.archived ? "Restore" : "Archive"}</button></div>
          </div>
        </div>
        {item.notes && editing !== item.id && <p className="queue-note"><span>Case note</span> {item.notes}</p>}
        {editing === item.id && <div id={"edit-"+item.id}><CaseEditor item={item} onDone={finish} /></div>}
      </li>)}</ul></>}
    </section>}
    <p className="queue-notice" role="status">{notice}</p>
    <footer className="workspace-foot"><span>Counterfile</span><span>Case queue</span></footer>
  </div>;
}
