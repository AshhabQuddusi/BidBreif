import { getHealth } from "../../lib/health";
import "./status.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "System status — Counterfile",
  description: "Check whether the Counterfile workspace and its extraction model are available.",
};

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
      <section className="status-register" aria-labelledby="services-title">
        <h2 id="services-title">Service checks</h2>
        <dl>
          {[
            ["Application", "Available"],
            ["Extraction model", labels[model.status]],
            ...(model.checkedAt ? [["Last checked on this instance", model.checkedAt.replace("T", " ").slice(0, 19) + " UTC"]] : []),
          ].map(([name, value]) => (
            <div key={name} className="status-entry">
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </section>
  );
}
