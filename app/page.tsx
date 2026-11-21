export default function ClaimsWorkspace() {
  return (
    <div className="workspace" data-page="claims">
      <div className="masthead">
        <span>Claims operations <b aria-hidden="true">/</b> Workspace</span>
        <span className="edition">Synthetic demo</span>
      </div>
      <header className="page-heading">
        <h1>Claims workspace<span className="heading-period">.</span></h1>
        <p>Review a denial, find the payer rule, and prepare a sourced appeal.</p>
      </header>
      <section className="case-panel" aria-labelledby="current-case">
        <div className="panel-heading">
          <h2 id="current-case">Current case</h2>
          <span className="file-state">No file open</span>
        </div>
        <div className="empty-case">
          <div className="file-illustration" aria-hidden="true">
            <div className="folder-back" />
            <div className="illustration-letter"><i /><i /><i /><i /></div>
            <div className="folder-front"><span>CASE FILE</span></div>
          </div>
          <div className="empty-copy">
            <h3>Prepare a case file</h3>
            <p>Gather the denial notice and the matching claim form. Together they establish what the payer denied and what the clerk can verify.</p>
            <details className="intake-details">
              <summary>View intake requirements</summary>
              <dl>
                <dt>Denial letter or EOB</dt>
                <dd>Include the fictional payer, denial date, and reason given.</dd>
                <dt>Matching claim form</dt>
                <dd>Include the synthetic claim reference, service details, and billed amount.</dd>
              </dl>
            </details>
          </div>
        </div>
      </section>
    </div>
  );
}
