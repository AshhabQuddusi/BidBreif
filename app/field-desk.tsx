import { useState } from "react";
import { fieldLabels, type Field, type FieldKey, type Packet } from "../lib/types";

const keys = Object.keys(fieldLabels) as FieldKey[];
function needsCheck(key: FieldKey, field: Field) {
  return field.confidence === "low" && (key !== "appealDeadline" || Boolean(field.quote || field.candidates?.length));
}

export function FieldDesk({ packet, held, confirmed, locked, onHold, onConfirm, onCorrect, onReplace }: {
  packet: Packet; held: FieldKey[]; confirmed: FieldKey[]; locked: boolean;
  onHold: (key: FieldKey, blocked: boolean) => void; onCorrect: () => void;
  onConfirm: (key: FieldKey) => void;
  onReplace: (document: Field["document"], quote: string, replacement: string) => void;
}) {
  const flagged = keys.filter(key => held.includes(key) || needsCheck(key, packet.fields[key]) ||
    (key === "appealDeadline" && packet.deadlineComparison));
  const [selected, setSelected] = useState<FieldKey>(() => flagged[0] ?? "claimId");
  const [correction, setCorrection] = useState<string | null>(null);
  const field = packet.fields[selected];
  const comparison = selected === "appealDeadline" ? packet.deadlineComparison : undefined;
  const candidates = field.candidates?.length ? field.candidates :
    field.quote ? [{document:field.document, quote:field.quote, value:field.value}] : [];
  const conflict = new Set(candidates.filter(candidate => candidate.value !== null).map(candidate => JSON.stringify(candidate.value))).size > 1;
  const canConfirm = field.value !== null && field.confidence === "high" && Boolean(field.quote) && !comparison;
  const single = candidates.length === 1 && !comparison && !candidates[0].quote.includes("\n") && candidates[0].quote.length <= 600 ? candidates[0] : null;
  const activeHold = held.includes(selected);
  const parsed = Array.isArray(field.value) ? field.value.join(", ") : field.value ?? "Unconfirmed";
  const ordered = [...flagged, ...keys.filter(key => !flagged.includes(key))];
  const status = (key: FieldKey) => held.includes(key) ? "On hold" : flagged.includes(key) ? "Check source" : confirmed.includes(key) ? "Confirmed" : "";
  const selectField = (key: FieldKey) => { setSelected(key); setCorrection(null); };

  return <section className="field-desk" aria-labelledby="field-desk-title">
    <header className="field-desk-heading"><h2 id="field-desk-title">Check the extracted fields</h2>
      <button type="button" className="button secondary" disabled={locked} onClick={onCorrect}>Edit full documents</button>
    </header>
    <div className="field-split">
      <label className="field-picker">Field to verify
        <select value={selected} onChange={event => selectField(event.target.value as FieldKey)} disabled={locked}>
          {ordered.map(key => <option key={key} value={key}>{fieldLabels[key]}{status(key) ? ` (${status(key)})` : ""}</option>)}
        </select>
      </label>
      <div className="field-index" role="group" aria-label="Fields">
        {ordered.map(key => <button type="button" key={key} aria-pressed={key === selected} disabled={locked} onClick={() => selectField(key)}>
          <span>{fieldLabels[key]}</span>{status(key) && <small>{status(key)}</small>}
        </button>)}
      </div>
      <div className="field-inspector" aria-live="polite">
        <header className="field-inspector-heading">
          <h3>{fieldLabels[selected]}</h3>
          <p className="field-reading"><span>Extracted value</span> <strong>{parsed}</strong></p>
        </header>
        {comparison && <div className="field-quotes deadline-compare">
          <p><span>Printed on the notice</span><strong>{comparison.printed}</strong></p>
          <p><span>Calculated using payer rule R07</span><strong>{comparison.calculated}</strong></p>
        </div>}
        {(comparison || conflict) && <p className="field-conflict">These sources disagree. Get corrected matching documents before continuing.</p>}
        {candidates.length > 0 ? <div className="field-quotes">
          {candidates.map((candidate, index) => <blockquote key={index}><cite>{candidate.document}</cite>{candidate.quote}</blockquote>)}
        </div> : <p className={selected === "appealDeadline" ? "field-empty" : "field-conflict"}>
          {selected === "appealDeadline" ? "No printed date was found. Check the calculated date in the case brief." : "Counterfile found no readable source line for this field."}
        </p>}
        {correction !== null && single && <div className="transcription-editor">
          <label htmlFor="revised-line">Correct the transcription</label>
          <p>Match the corrected source. Counterfile will check all fields and regenerate the draft.</p>
          <input id="revised-line" type="text" value={correction} maxLength={600} disabled={locked} onChange={event => setCorrection(event.target.value)} />
          <div className="actions-wrap">
            <button type="button" className="button primary" disabled={locked || !correction.trim() || correction.trim() === single.quote}
              onClick={() => onReplace(single.document, single.quote, correction)}>Apply and recheck</button>
            <button type="button" className="text-button" disabled={locked} onClick={() => setCorrection(null)}>Cancel</button>
          </div>
        </div>}
        {activeHold && <p className="field-conflict">Export stays on hold until this field can be verified.</p>}
        {correction === null && <div className="actions-wrap">
          {canConfirm && <button type="button" className="button secondary" disabled={locked || (confirmed.includes(selected) && !activeHold)}
            onClick={() => onConfirm(selected)}>
            {confirmed.includes(selected) && !activeHold ? "Confirmed" : "Confirm value"}
          </button>}
          <button type="button" className="button secondary" disabled={locked} onClick={single ? () => setCorrection(single.quote) : onCorrect}>
            {single ? "Correct transcription" : "Replace or correct documents"}
          </button>
          <button type="button" className="text-button" disabled={locked}
            onClick={() => onHold(selected, !activeHold)}>{activeHold ? "Undo hold" : "I can’t verify this"}</button>
        </div>}
      </div>
    </div>
  </section>;
}
