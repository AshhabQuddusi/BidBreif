import type { Metadata } from "next";
import "./guide.css";

export const metadata: Metadata = {
  title: "Clerk guide — Counterfile",
  description: "Learn how to review a synthetic claim denial and prepare a sourced appeal.",
};

export default function GuidePage() {
  return <div className="workspace guide-page" data-page="guide">
    <div className="masthead"><span>Counterfile <b aria-hidden="true">/</b> Clerk guide</span><span className="edition">Synthetic demo</span></div>
    <header className="page-heading"><h1>Clerk guide<span className="heading-period">.</span></h1><p>Follow a denial from the notice to a reviewed appeal packet.</p></header>
    <div className="guide-start">
      <section className="guide-video" aria-labelledby="video-heading">
        <div className="guide-section-heading"><h2 id="video-heading">Watch a case review</h2></div>
        <video controls playsInline preload="metadata" poster="/guide/poster.png" aria-label="Counterfile introduction for billing clerks">
          <source src="/guide/counterfile-intro.mp4" type="video/mp4" />
          <track kind="captions" src="/guide/en.vtt" srcLang="en" label="English" default />
          <a href="/guide/counterfile-intro.mp4">Download the introduction video</a>
        </video>
      </section>
      <div className="guide-reading">
        <section className="guide-steps" aria-labelledby="quick-start">
          <div className="guide-section-heading"><h2 id="quick-start">Your first case</h2></div>
          <ol>
            <li><h3>Open a file</h3><p>In <strong>Sample casebook</strong>, select a file and choose <strong>Review sample case</strong>. For your own synthetic pair, choose <strong>Add documents</strong>.</p></li>
            <li><h3>Check the decision</h3><p>Read the denial reason, deadline, and next action. Compare uncertain fields with the original documents.</p></li>
            <li><h3>Review the packet</h3><p>Open each citation, check the attachments, and enter your name under <strong>Reviewed by</strong>. Confirm the review to copy, print, or download the draft.</p></li>
          </ol>
        </section>
        <details className="guide-transcript"><summary>Read the video transcript</summary>
          <p>Welcome to Counterfile. Start in the Sample casebook and open Prior authorization. For your own practice files, choose Add documents. Use the denial notice and claim form with the same claim reference.</p>
          <p>Read the reason, appeal deadline, and next action on the case brief. The authorization record is missing. After you locate it, record it as collected. Counterfile checks the draft again.</p>
          <p>Open the appeal letter. Select a reference to see the exact rule or source beside the draft. When you have checked the letter and attachments, enter your name and confirm the review. You can then download, print or copy the draft.</p>
          <p>Save the case to the queue. Use Edit details to add a clerk, a follow-up date or a note. Reopen the case from this browser to check it again. For other outcomes, follow the next action on the case brief.</p>
        </details>
      </div>
    </div>
    <section className="guide-practice" aria-labelledby="practice">
      <h2 id="practice">Try it with a sample</h2>
      <div className="guide-examples">
        <article><h3>Trace an appeal</h3><p>Inspect the prior authorization rule and find the outstanding attachment in the draft.</p><a className="button primary" href="/?sample=DEMO-001">Open authorization case</a></article>
        <article><h3>Recognize a closed window</h3><p>Compare the calculated deadline with the review date and read the recommended next step.</p><a className="button secondary" href="/?sample=DEMO-003">Open expired case</a></article>
      </div>
    </section>
    <div className="guide-reference">
      <section aria-labelledby="guide-glossary"><h2 id="guide-glossary">Terms in the file</h2><dl>
        <dt>EOB</dt><dd>An explanation of benefits shows how the payer processed a claim.</dd>
        <dt>CARC and RARC</dt><dd>A claim adjustment reason code explains a payment adjustment. A remittance advice remark code adds detail.</dd>
        <dt>Citation</dt><dd>A bracketed ID links a statement to a document excerpt, a code, or a rule. Select it to inspect the source.</dd>
      </dl><a href="/rules" className="guide-text-link">Look up a code or payer rule</a></section>
      <section aria-labelledby="guide-faq"><h2 id="guide-faq">At the desk</h2>
        <details><summary>Where are saved cases?</summary><p>Choose <strong>Save to queue</strong> to keep a case. Return to the <a href="/queue" className="guide-text-link">case queue</a> in the same browser to reopen it. Clearing site data removes the local copies.</p></details>
        <details><summary>What if a fact is missing?</summary><p>Check the original notice or claim form. Correct the source text and run analysis again when you have the information. Keep outstanding attachments on the checklist.</p></details>
        <details><summary>Who approves an appeal?</summary><p>A human reviewer checks the draft and its cited material. Edited wording needs another source check before export. The reviewer handles submission to the payer.</p></details>
        <details><summary>Why is there no letter?</summary><p>An expired filing window or an unresolved conflict can stop drafting. Follow the case’s next action and check the cited material before deciding how to proceed.</p></details>
      </section>
    </div>
  </div>;
}
