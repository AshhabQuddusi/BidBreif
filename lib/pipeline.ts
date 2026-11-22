import { extractFields } from "./extract";
import { calcDeadline, classifyCodes, getChunk, isoDate, searchRules } from "./rules";
import { checkDocuments } from "./intake";
import { verifyStatements } from "./verify";
import { fieldLabels, type CaseInput, type FieldKey, type Fields, type NextAction, type Packet, type Source, type Statement } from "./types";

const idFor = (key: FieldKey) => "F" + String(Object.keys(fieldLabels).indexOf(key) + 1).padStart(2, "0");

function confirmAction(issues: string[], citations: string[]): NextAction {
  return { kind: "confirm-records", title: "Resolve the flagged records", instructions: [
    ...issues, "Obtain the missing or corrected source and run the case again before releasing an appeal."
  ], citations };
}

export function holdLivePacket(packet: Packet, issues: string[], keepLetter = false): Packet {
  packet.outcome = "review";
  packet.issues.push(...issues);
  packet.nextAction = confirmAction(packet.issues, []);
  packet.plan = packet.issues.join(" ");
  packet.strength = "Unassessed · review the flagged material";
  if (!keepLetter) packet.letter = [];
  return packet;
}

function readDetermination(claimText: string, sources: Source[]) {
  // An adjustment is the payer's allegation. Only a labelled internal finding can confirm a correction or duplicate.
  const rules = [
    { label: "Coding", kind: "correct-claim", confirmed: /^(?:original claim contains a confirmed coding error|confirmed (?:coding error on original claim|incorrect original coding))\.?$/i,
      disputed: /^(?:original coding (?:is |was )?(?:confirmed |verified )?correct)\.?$/i },
    { label: "Duplicate", kind: "reconcile-duplicate", confirmed: /^(?:confirmed (?:same service as (?:the )?original paid claim|duplicate of (?:the )?original paid claim))\.?$/i,
      disputed: /^(?:confirmed (?:separate|distinct) (?:service|encounter))\.?$/i },
  ] as const;
  const findings: { kind: "correct-claim" | "reconcile-duplicate"; status: "confirmed" | "disputed" | "unresolved"; id: string }[] = [];
  for (const line of claimText.split(/\r?\n/)) {
    const match = /^\s*(coding|duplicate) (?:determination|finding|review)\s*:\s*(.+?)\s*$/i.exec(line);
    if (!match) continue;
    const rule = rules.find(item => item.label.toLowerCase() === match[1].toLowerCase())!;
    const id = "B" + (findings.length + 1);
    sources.push({ id, title: rule.label + " determination", source: "Claim form", text: line.trim() });
    const status = rule.confirmed.test(match[2]) ? "confirmed" : rule.disputed.test(match[2]) ? "disputed" : "unresolved";
    findings.push({ kind: rule.kind, status, id });
  }
  return findings;
}

export function analyzeLocal(input: CaseInput, fieldsOverride?: Fields): Packet {
  checkDocuments(input.denialText, input.claimText);
  if (!isoDate(input.asOf)) throw new Error("The case review date is invalid.");
  const extracted = extractFields(input);
  const fields = fieldsOverride ? structuredClone(fieldsOverride) : extracted;
  // Preserve exact labelled readings for review even when a model extracts the field.
  for (const key of Object.keys(fieldLabels) as FieldKey[]) {
    const local = extracted[key];
    if (local.quote && local.confidence === "low") fields[key] = local;
    else if (local.candidates) fields[key].candidates = local.candidates;
  }
  const sources: Source[] = [];
  const issues: string[] = [];
  const claimMismatch = extracted.claimId.value === null && extracted.claimId.candidates?.some(candidate => candidate.value !== null);
  const denialDateMismatch = extracted.denialDate.value === null && extracted.denialDate.candidates?.some(candidate => candidate.value !== null);
  const sourceDisagreement = claimMismatch || denialDateMismatch;
  for (const key of Object.keys(fields) as FieldKey[]) {
    const f = fields[key];
    if (f.quote) {
      const document = f.document === "Claim form" ? input.claimText : input.denialText;
      if (!f.quote.split("\n").every(line=>document.includes(line))) { f.value = null; f.confidence = "low"; }
      else sources.push({id:idFor(key), title:fieldLabels[key], source:f.document, text:f.quote + (f.value !== null ? "\nRecorded value: " + String(f.value) : "")});
    }
    if (key === "claimId" && claimMismatch) issues.push("The documents contain different claim references. Obtain matching records before assessing the appeal deadline.");
    else if (key !== "appealDeadline" && (f.value === null || f.confidence === "low")) issues.push("Confirm " + fieldLabels[key].toLowerCase() + " against a readable source.");
  }
  const ownPayer = String(fields.payer.value).trim().toLowerCase() === "northwind health";
  if (!ownPayer) issues.push("The rule library covers Northwind Health. Confirm the payer before proceeding.");
  const codes = Array.isArray(fields.denialCodes.value) ? fields.denialCodes.value : [];
  const { definitions, primary, categories, unknown, category } = classifyCodes(codes);
  let nextAction: NextAction | undefined;
  const codeRefs = [...(fields.denialCodes.quote ? [idFor("denialCodes")] : []), ...definitions.flatMap(d => d ? [d.id] : [])];
  if (!ownPayer && fields.payer.value) {
    nextAction = { kind: "specialist-review", title: "Obtain the payer's own policy", instructions: [
      "Locate this payer's applicable policy and appeal window. Refer the notice and claim form to an appeals specialist."
    ], citations: fields.payer.quote ? [idFor("payer")] : [] };
  } else if (categories.length > 1) {
    issues.push("The primary adjustments span different appeal categories.");
    nextAction = { kind: "separate-reasons", title: "Separate the adjustment reasons", instructions: [
      "Match each primary adjustment to its service line on the full remittance.",
      "Have the reviewer resolve each reason and select the controlling policy before drafting."
    ], citations: codeRefs };
  } else if (unknown.length || (codes.length && !primary.length)) {
    const reason = unknown.length ? "Unrecognized adjustment or remark codes: " + unknown.join(", ") + "." :
      "The notice lists remarks without a primary adjustment code.";
    issues.push(reason);
    nextAction = { kind: "specialist-review", title: "Escalate the remittance for code review", instructions: [
      reason, "Request the complete remittance and identify the primary adjustment before selecting a policy."
    ], citations: codeRefs };
  }
  if (!category && !issues.length) issues.push("A primary adjustment code is needed to select an appeal policy.");
  const rules = category && ownPayer ? searchRules(codes.join(" ") + " " + category + " reconsideration dispute evidence", category) : [];
  const policy = rules.find(rule=>rule.requiredEvidence?.length);
  const window = getChunk("R07");
  for (const chunk of [...definitions.filter(c=>c!==null), ...rules, ...(ownPayer ? [window] : [])]) {
    sources.push({id:chunk.id, title:chunk.title, text:chunk.text, source:chunk.source});
  }
  if (ownPayer && sourceDisagreement) sources.push(getChunk("R15"));
  if (ownPayer && nextAction && (nextAction.kind === "separate-reasons" || nextAction.kind === "specialist-review")) {
    sources.push(getChunk("R18"));
    nextAction.citations.push("R18");
  }
  if (ownPayer && category && !policy) issues.push("A controlling policy could not be established.");
  let deadline = ownPayer && !claimMismatch && fields.denialDate.confidence === "high" ? calcDeadline(String(fields.denialDate.value)) : null;
  const printed = extracted.appealDeadline.value;
  const deadlineComparison = deadline && typeof printed === "string" && printed !== deadline ? { printed, calculated: deadline } : undefined;
  if (deadlineComparison && !sources.some(source => source.id === idFor("appealDeadline"))) {
    const { document, quote } = extracted.appealDeadline;
    sources.push({ id: idFor("appealDeadline"), title: fieldLabels.appealDeadline, source: document, text: quote });
  }
  if (!claimMismatch && (deadlineComparison || fields.appealDeadline.value && deadline !== fields.appealDeadline.value || fields.appealDeadline.quote && fields.appealDeadline.confidence === "low")) {
    issues.push("The printed deadline and payer calculation require reconciliation.");
    deadline = null;
  }
  if (fields.denialDate.value && String(fields.denialDate.value) > input.asOf) issues.push("The notice is dated after the review date. Confirm the denial date.");
  const daysRemaining = deadline ? Math.round((Date.parse(deadline) - Date.parse(input.asOf))/86_400_000) : null;
  if (deadline) sources.push({id:"D01",title:"Calculated appeal deadline",source:"Calendar calculation · R07 and " + idFor("denialDate"),text:String(fields.denialDate.value) + " + 60 calendar days = " + deadline + ". Last day included."});
  const lines = (input.claimText + "\n" + input.denialText).split(/\r?\n/).map(line=>line.trim());
  const evidence = (policy?.requiredEvidence ?? []).map((label,i)=>{
    const attestation = lines.find(line=>line.toLowerCase() === "attached: " + label.toLowerCase());
    const missing = lines.find(line=>line.toLowerCase() === "missing: " + label.toLowerCase());
    if (attestation && missing) issues.push("The inventory disagrees about " + label.toLowerCase() + ".");
    sources.push({id:"A"+(i+1),title:label,source:"Packet inventory",text:attestation ?? (label + " is absent from the listed attachments.")});
    return {label,present:Boolean(attestation) && !missing};
  });
  const expired = daysRemaining !== null && daysRemaining < 0;
  const inactiveLine = lines.find(line=>/^coverage determination:\s*confirmed inactive on (?:the )?service date[.]?$/i.test(line));
  const closedCoverage = category === "eligibility" && Boolean(inactiveLine);
  if (closedCoverage && inactiveLine) sources.push({
    id: "E01", title: "Coverage determination", text: inactiveLine,
    source: input.claimText.includes(inactiveLine) ? "Claim form" : "Denial notice"
  });
  const disputedCoverage = lines.some(line=>/\b(?:coverage|eligibility|enrollment).*(?:confirmed active|conflicting|contradicts|reinstated)/i.test(line));
  const findings = readDetermination(input.claimText, sources);
  const confirmed = findings.find(finding => finding.status === "confirmed");
  const findingIds = findings.map(finding => finding.id);
  const findingCategory = (kind: "correct-claim" | "reconcile-duplicate") => kind === "correct-claim" ? "coding" : "duplicate";
  if (findings.some(f => f.status === "unresolved" || findingCategory(f.kind) !== category) ||
      (confirmed && findings.some(f => f.status === "disputed"))) {
    issues.push("The internal determination is unclear or disagrees with the notice. Reconcile the original service line and billing record.");
  }
  let outcome: Packet["outcome"] = issues.length ? "review" : "draft";
  if (outcome === "draft" && !confirmed && (expired || (closedCoverage && !disputedCoverage))) {
    outcome = "refuse";
    issues.push(expired ? "The first-level appeal window closed on " + deadline + ". Refer the case to a supervisor for any other available route." : "The coverage determination confirms inactivity on the service date. Reconcile enrollment before starting an appeal.");
    nextAction = expired ? { kind: "review-deadline", title: "Refer the closed appeal window to a supervisor", instructions: [
      "Confirm the notice and calculated deadline, then ask the supervisor to identify any other applicable route."
    ], citations: ["D01", "R07", idFor("denialDate")] } : { kind: "reconcile-coverage", title: "Reconcile the enrollment record", instructions: [
      "Compare the eligibility response and enrollment record for the service date. Reopen if contradictory evidence is found."
    ], citations: ["R06", "E01", idFor("serviceDate")] };
  } else if (outcome === "draft" && confirmed && policy) {
    outcome = "refuse";
    const correction = confirmed.kind === "correct-claim";
    const reason = correction ? "The internal coding review confirms an error in the original claim." :
      "The internal duplicate review confirms the same service on the original paid claim.";
    issues.push(reason);
    if (expired) issues.push("The first-level appeal window closed on " + deadline + ".");
    nextAction = { kind: confirmed.kind, title: correction ? "Prepare a corrected claim" : "Reconcile the original payment",
      instructions: correction ? ["Compare the original line with the coding worksheet and service documentation.",
        "Have billing check the correction process and its deadline, then prepare a replacement using the original claim reference."] :
        ["Match the disputed line to the original paid remittance and encounter.",
          "Record the payment reconciliation and close the duplicate appeal work item."],
      citations: [policy.id, ...findingIds, ...(expired ? ["D01"] : [])] };
  }
  if (closedCoverage && disputedCoverage) { outcome="review"; nextAction=undefined; issues.push("Conflicting coverage records require an enrollment review."); }
  const letter: Statement[] = [];
  if (outcome === "draft" && policy && primary[0]) {
    const field = (key:FieldKey) => String(fields[key].value);
    letter.push(
      {text:"Please reconsider claim " + field("claimId") + " for the service dated " + field("serviceDate") + ".", citations:[idFor("claimId"),idFor("serviceDate")]},
      {text:"The claim lists procedure " + field("procedureCode") + " and a billed amount of $" + Number(fields.billedAmount.value).toFixed(2) + ".",citations:[idFor("procedureCode"),idFor("billedAmount")]},
      {text:"The notice records " + codes.join(", ") + ". " + primary.map(code => code.text).join(" "), citations:[idFor("denialCodes"),...primary.map(code => code.id)]},
      {text:policy.text.split(/(?<=\.)\s+/)[0],citations:[policy.id]},
    );
    evidence.forEach(({label,present}, i)=>letter.push({text:present ? "The packet inventory lists the " + label.toLowerCase() + "." : "[ATTACH: " + label + "]",citations:["A"+(i+1), policy.id]}));
    letter.push({text:"Please review the disputed line under this policy. The calculated first-level appeal deadline is " + deadline + ".",citations:[policy.id,"R07","D01"]});
    const verification = verifyStatements(letter,sources);
    if (verification.length) {issues.push(...verification); outcome="review";}
  }
  const missing = evidence.filter(e=>!e.present);
  if (outcome === "draft" && policy) {
    nextAction = { kind: "prepare-appeal", title: "Prepare the first-level appeal", instructions: [
      ...(missing.length ? ["Obtain " + missing.map(item => item.label.toLowerCase()).join(" and ") + "."] : []),
      "Compare the sources with the disputed service, then review the complete packet before export."
    ], citations: [policy.id, "D01"] };
  }
  if (sourceDisagreement || deadlineComparison || !nextAction) {
    nextAction = confirmAction(issues, [
      ...(ownPayer && sourceDisagreement ? ["R15"] : []),
      ...(deadlineComparison ? ["R07", idFor("appealDeadline")] : []),
      ...findingIds,
    ]);
  }
  const plan = outcome !== "draft" ? issues.join(" ") : policy!.text.split(/(?<=\.)\s+/)[0] + (missing.length ? " Obtain the outstanding evidence before sending." : " Compare the listed records to the disputed line before signing.");
  const trace = [
    {tool:"extract_fields",detail: "Read the denial and claim into source-linked fields."},
    {tool:"lookup_code",detail:codes.length ? codes.map((code,i)=>code + " → " + (definitions[i]?.title ?? "unmapped")).join(" · ") : "No readable reason code."},
    {tool:"search_rules",detail:rules.map(rule=>rule.id + " " + rule.title).join(" · ") || "No in-scope rule."},
    {tool:"calc_deadline",detail:deadline ? deadline + " · 60 calendar days from denial" : claimMismatch ? "The deadline is withheld until the claim references match." : deadlineComparison ? "The printed deadline differs from the payer calculation." : "A confirmed date and payer are required."},
    {tool:"verify",detail:outcome==="draft" ? letter.length + " paragraphs checked against their citations and source numbers." : issues.join(" ")}
  ];
  return {mode:"local",asOf:input.asOf,fields,category,outcome,deadline,daysRemaining,evidence,issues,plan,
    strength:outcome==="draft" ? (missing.length ? "Low · required evidence is outstanding" : "Medium · evidence is listed, contents need review") : "Unassessed · review the disposition",
    sources,letter,trace,policyIds:rules.map(rule=>rule.id),nextAction,deadlineComparison};
}
