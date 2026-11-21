import { getHealth } from "../../lib/health";

export const dynamic = "force-dynamic";
export const metadata = { title: "System status — Counterfile" };

const labels = {
  unconfigured: "Configuration needed",
  unchecked: "Awaiting first check",
  available: "Last check succeeded",
  unavailable: "Last check failed",
};

export default function StatusPage() {
  const { model } = getHealth();
  return (
    <section className="workspace" data-page="status" aria-labelledby="status-title">
      <div className="masthead">
        <span>Counterfile <b aria-hidden="true">/</b> System status</span>
        <span className="edition">Synthetic demo</span>
      </div>
      <header className="page-heading">
        <h1 id="status-title">System status<span className="heading-period">.</span></h1>
      </header>
      <section className="case-panel" aria-labelledby="services-title">
        <div className="panel-heading"><h2 id="services-title">Service checks</h2></div>
        <dl style={{ padding: "0 clamp(17px, 3vw, 25px)" }}>
          {[
            ["Application", "Available"],
            ["Extraction model", labels[model.status]],
            ...(model.checkedAt ? [["Last checked on this instance", model.checkedAt.replace("T", " ").slice(0, 19) + " UTC"]] : []),
          ].map(([name, value]) => (
            <div key={name} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px 20px", padding: "16px 0", borderBottom: "1px solid var(--line)" }}>
              <dt>{name}</dt>
              <dd style={{ color: "var(--muted)" }}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </section>
  );
}
