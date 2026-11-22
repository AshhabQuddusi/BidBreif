export type Category = "authorization" | "medical-necessity" | "timely-filing" | "coding" | "duplicate" | "eligibility" | "bundling";
export type CaseInput = { denialText: string; claimText: string; asOf: string };
export const fieldLabels = {
  claimId: "Claim reference", payer: "Payer", serviceDate: "Date of service",
  procedureCode: "Procedure code", diagnosisCode: "Diagnosis code", billedAmount: "Billed amount",
  denialDate: "Denial date", denialCodes: "Denial codes", appealDeadline: "Printed appeal deadline"
} as const;
export type FieldKey = keyof typeof fieldLabels;
export type FieldCandidate = {
  value: string | number | string[] | null;
  quote: string;
  document: "Denial notice" | "Claim form";
};
export type Field = FieldCandidate & {
  confidence: "high" | "low";
  candidates?: FieldCandidate[];
};
export type Fields = Record<FieldKey, Field>;
export type Source = { id: string; title: string; text: string; source: string };
export type Chunk = Source & {
  category: Category | "general"; kind: "code" | "policy" | "template";
  code?: string; codeSystem?: string; requiredEvidence?: string[];
};
export type Statement = { text: string; citations: string[] };
export type TraceEntry = { tool: string; detail: string };
export type NextAction = {
  kind: "prepare-appeal" | "correct-claim" | "reconcile-duplicate" | "reconcile-coverage" | "review-deadline" | "separate-reasons" | "specialist-review" | "confirm-records";
  title: string; instructions: string[]; citations: string[];
};
export type Packet = {
  mode: "local" | "live"; asOf: string; fields: Fields; category: Category | null;
  outcome: "draft" | "review" | "refuse"; issues: string[];
  deadline: string | null; daysRemaining: number | null;
  evidence: {label: string; present: boolean}[];
  plan: string; strength: string; sources: Source[]; letter: Statement[];
  policyIds: string[]; trace: TraceEntry[]; reviewSeal?: string; nextAction?: NextAction;
  deadlineComparison?: { printed: string; calculated: string };
};
