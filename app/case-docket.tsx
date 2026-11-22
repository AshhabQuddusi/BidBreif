import type { ReactNode } from "react";
import type { Packet } from "../lib/types";

export function CaseDocket({
  packet, title, description, outcomeLabel, deadlineLabel, deadlineNote, reason, amount, action, sources,
}: {
  packet: Packet; title: string; description: string; outcomeLabel: string; deadlineLabel: string;
  deadlineNote: string; reason: string; amount: string; action: ReactNode; sources: ReactNode;
}) {
  const deadlineSource = packet.sources.find(source => source.id === "D01");
  const overdue = packet.daysRemaining !== null && packet.daysRemaining < 0;

  return <section className="case-docket" aria-labelledby="docket-action">
    <div className="docket-tab"><span>Case brief</span><span className={"docket-stamp " + packet.outcome}>{outcomeLabel}</span></div>
    <div className="docket-body">
      <div className="docket-action">
        <span className="folio">Next action</span>
        <h2 id="docket-action">{title}</h2>
        <p>{description}</p>
        <div className="docket-controls">{action}</div>
        {sources}
      </div>
      <aside className={"docket-deadline" + (overdue ? " docket-overdue" : "")} aria-label="Appeal deadline">
        <span className="folio">Appeal deadline</span>
        {packet.deadline ? <time dateTime={packet.deadline}>{deadlineLabel}</time> : <strong>Unconfirmed</strong>}
        <p>{deadlineNote}</p>
        <small>As of {packet.asOf}</small>
        {deadlineSource && <details className="deadline-source">
          <summary>See deadline calculation</summary>
          <p>{deadlineSource.text}</p>
          <small>{deadlineSource.source}</small>
        </details>}
      </aside>
    </div>
    <dl className="docket-facts">
      <div><dt>Denial code</dt><dd>{reason}</dd></div>
      <div><dt>Billed amount</dt><dd>{amount}</dd></div>
    </dl>
  </section>;
}
