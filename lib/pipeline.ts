import { extractFields } from "./extract";
import { calcDeadline, getChunk, isoDate, lookupCode, searchRules } from "./rules";
import { checkDocuments } from "./intake";
import { verifyStatements } from "./verify";
import { fieldLabels, type CaseInput, type Category, type FieldKey, type Fields, type Packet, type Source, type Statement } from "./types";

const idFor = (key: FieldKey) => "F" + String(Object.keys(fieldLabels).indexOf(key) + 1).padStart(2, "0");

export function analyzeLocal(input: CaseInput, fieldsOverride?: Fields): Packet {
  checkDocuments(input.denialText, input.claimText);
  if (!isoDate(input.asOf)) throw new Error("The case review date is invalid.");
  const extracted = extractFields(input);
  const fields = fieldsOverride ? structuredClone(fieldsOverride) : extracted;
  // A model cannot resolve a conflict between two explicit values by picking one.
  for (const key of Object.keys(fieldLabels) as FieldKey[]) {
    if (extracted[key].quote && extracted[key].confidence === "low") fields[key] = extracted[key];
  }
  const sources: Source[] = [];
  const issues: string[] = [];
  for (const key of Object.keys(fields) as FieldKey[]) {
    const f = fields[key];
    if (f.quote) {
      const document = f.document === "Claim form" ? input.claimText : input.denialText;
      if (!f.quote.split("\n").every(line=>document.includes(line))) { f.value = null; f.confidence = "low"; }
      else sources.push({id:idFor(key), title:fieldLabels[key], source:f.document, text:f.quote + (f.value !== null ? "\nRecorded value: " + String(f.value) : "")});
    }
    if (key !== "appealDeadline" && (f.value === null || f.confidence === "low")) issues.push("Confirm " + fieldLabels[key].toLowerCase() + " against a readable source.");
  }
  const ownPayer = String(fields.payer.value).trim().toLowerCase() === "northwind health";
  if (!ownPayer) issues.push("The rule library covers Northwind Health. Confirm the payer before proceeding.");
  const codes = Array.isArray(fields.denialCodes.value) ? fields.denialCodes.value : [];
  const definitions = codes.map(lookupCode);
  const categories = [...new Set(definitions.flatMap(c=> c && c.category !== "general" ? [c.category] : []))];
  const category: Category | null = categories.length === 1 ? categories[0] : null;
  if (!category || definitions.some(code=>!code)) issues.push("A denial code or combination needs specialist review.");
  const rules = category && ownPayer ? searchRules(codes.join(" ") + " " + category + " reconsideration dispute evidence", category) : [];
  const policy = rules.find(rule=>rule.requiredEvidence?.length);
  const window = getChunk("R07");
  for (const chunk of [...definitions.filter(c=>c!==null), ...rules, ...(ownPayer ? [window] : [])]) {
    sources.push({id:chunk.id, title:chunk.title, text:chunk.text, source:chunk.source});
  }
  if (ownPayer && category && !policy) issues.push("A controlling policy could not be established.");
  let deadline = ownPayer && fields.denialDate.confidence === "high" ? calcDeadline(String(fields.denialDate.value)) : null;
  if (fields.appealDeadline.value && deadline !== fields.appealDeadline.value || fields.appealDeadline.quote && fields.appealDeadline.confidence === "low") {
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
  const closedCoverage = category === "eligibility" && lines.some(line=>/^coverage determination:\s*confirmed inactive on (?:the )?service date[.]?$/i.test(line));
  const disputedCoverage = lines.some(line=>/\b(?:coverage|eligibility|enrollment).*(?:confirmed active|conflicting|contradicts|reinstated)/i.test(line));
  let outcome: Packet["outcome"] = issues.length ? "review" : "draft";
  if (outcome === "draft" && (expired || (closedCoverage && !disputedCoverage))) {
    outcome = "refuse";
    issues.push(expired ? "The first-level appeal window closed on " + deadline + ". Refer the case to a supervisor for any other available route." : "The coverage determination confirms inactivity on the service date. Reconcile enrollment before starting an appeal.");
  }
  if (closedCoverage && disputedCoverage) { outcome="review"; issues.push("Conflicting coverage records require an enrollment review."); }
  const letter: Statement[] = [];
  if (outcome === "draft" && policy && definitions[0]) {
    const field = (key:FieldKey) => String(fields[key].value);
    letter.push(
      {text:"Please reconsider claim " + field("claimId") + " for the service dated " + field("serviceDate") + ".", citations:[idFor("claimId"),idFor("serviceDate")]},
      {text:"The claim lists procedure " + field("procedureCode") + " and a billed amount of $" + Number(fields.billedAmount.value).toFixed(2) + ".",citations:[idFor("procedureCode"),idFor("billedAmount")]},
      {text:"The notice records " + codes.join(", ") + ". " + definitions[0].text, citations:[idFor("denialCodes"),definitions[0].id]},
      {text:policy.text.split(/(?<=\.)\s+/)[0],citations:[policy.id]},
    );
    evidence.forEach(({label,present}, i)=>letter.push({text:present ? "The packet inventory lists the " + label.toLowerCase() + "." : "[ATTACH: " + label + "]",citations:["A"+(i+1), policy.id]}));
    letter.push({text:"Please review the disputed line under this policy. The calculated first-level appeal deadline is " + deadline + ".",citations:[policy.id,"R07","D01"]});
    const verification = verifyStatements(letter,sources);
    if (verification.length) {issues.push(...verification); outcome="review";}
  }
  const missing = evidence.filter(e=>!e.present);
  const plan = outcome !== "draft" ? issues.join(" ") : policy!.text.split(/(?<=\.)\s+/)[0] + (missing.length ? " Obtain the outstanding evidence before sending." : " Compare the listed records to the disputed line before signing.");
  const trace = [
    {tool:"extract_fields",detail: "Read the denial and claim into source-linked fields."},
    {tool:"lookup_code",detail:codes.length ? codes.map((code,i)=>code + " → " + (definitions[i]?.title ?? "unmapped")).join(" · ") : "No readable reason code."},
    {tool:"search_rules",detail:rules.map(rule=>rule.id + " " + rule.title).join(" · ") || "No in-scope rule."},
    {tool:"calc_deadline",detail:deadline ? deadline + " · 60 calendar days from denial" : "A confirmed date and payer are required."},
    {tool:"verify",detail:outcome==="draft" ? letter.length + " paragraphs checked against their citations and source numbers." : issues.join(" ")}
  ];
  return {mode:"local",asOf:input.asOf,fields,category,outcome,deadline,daysRemaining,evidence,issues,plan,
    strength:outcome==="draft" ? (missing.length ? "Low · required evidence is outstanding" : "Medium · evidence is listed, contents need review") : "Unassessed · review the disposition",
    sources,letter,trace,policyIds:rules.map(rule=>rule.id)};
}
