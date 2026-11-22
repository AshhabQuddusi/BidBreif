import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import demos from "../data/demo.json";
import { extractFields } from "../lib/extract";
import { analyzeLive } from "../lib/live";
import { analyzeLocal } from "../lib/pipeline";
import type { CaseInput, FieldKey, Statement } from "../lib/types";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { messages = { create }; },
}));

const sample = demos[0];
function rows(input: CaseInput = sample) {
  return Object.entries(extractFields(input)).map(([key, field]) => ({
    key: key as FieldKey, quote: field.quote, confidence: field.confidence, document: field.document,
    value: Array.isArray(field.value) ? field.value.join(",") : field.value === null ? null : String(field.value),
  }));
}

function actions(...list: { name: string; input: unknown }[]) {
  return { stop_reason: "tool_use", content: list.map((action, i) => ({ ...action, id: "tool-" + i, type: "tool_use" })) };
}
function extraction(input: CaseInput = sample) {
  return actions({ name: "extract_fields", input: { fields: rows(input) } });
}
function plan() {
  const packet = analyzeLocal(sample);
  const policy = packet.sources.find(s => s.id === "R01")!;
  const argument: Statement = { text: policy.text.split(". ")[0] + ".", citations: [policy.id] };
  create.mockResolvedValueOnce(extraction())
    .mockResolvedValueOnce(actions(
      { name: "search_rules", input: { query: "Prior authorization reconsideration", category: "authorization" } },
      { name: "lookup_code", input: { code: "197" } },
      { name: "calc_deadline", input: { denial_date: "2026-11-09", payer: "Northwind Health" } },
    ))
    .mockResolvedValueOnce(actions({ name: "finish_plan", input: argument }));
  return packet.letter;
}
function draftAndAudit(letter: Statement[], unsupported = false) {
  const checks = Array.from({ length: 1 + letter.length }, (_, index) => ({
    index, supported: !(index === 1 && unsupported), issue: index === 1 && unsupported ? "The cited source does not support this statement." : "",
  }));
  create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ letter }) }] })
    .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ checks }) }] });
}

describe("live workflow with a mocked provider", () => {
  beforeEach(() => {
    create.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "unit-test");
    vi.stubEnv("ANTHROPIC_EXTRACT_MODEL", "haiku-test");
    vi.stubEnv("ANTHROPIC_DRAFT_MODEL", "sonnet-test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("blocks identifying input and missing configuration before transmission", async () => {
    await expect(analyzeLive({ ...sample, claimText: "SSN 123-45-6789" })).rejects.toThrow(/identif|Social Security/i);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    await expect(analyzeLive(sample)).rejects.toThrow(/configured provider/);
    expect(create).not.toHaveBeenCalled();
  });

  it("hides provider error details and uses a request deadline", async () => {
    create.mockRejectedValue(new Error("provider-secret-detail"));
    await expect(analyzeLive(sample)).rejects.toThrow("The model request failed or timed out.");
    expect(create.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(create.mock.calls[0][0].tools[0].strict).toBe(true);
  });

  it("rejects incomplete structured extraction", async () => {
    create.mockResolvedValue(actions({ name: "extract_fields", input: { fields: [] } }));
    await expect(analyzeLive(sample)).rejects.toThrow(/fields that need confirmation/);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each(["quote", "value"] as const)("holds an extracted amount with an invented %s", async key => {
    const fields = rows();
    const amount = fields.find(field => field.key === "billedAmount")!;
    amount[key] = key === "quote" ? "Billed amount: $18,000" : "18000";
    create.mockResolvedValueOnce(actions({ name: "extract_fields", input: { fields } }));
    const packet = await analyzeLive(sample);
    expect(packet.outcome).toBe("review");
    expect(packet.issues.join(" ")).toMatch(/confirm billed amount/i);
    expect(packet.letter).toHaveLength(0);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("stops expired cases after extraction", async () => {
    const expired = { ...sample, asOf: "2027-10-15" };
    create.mockResolvedValueOnce(extraction(expired));
    const packet = await analyzeLive(expired);
    expect(packet.outcome).toBe("refuse");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("holds a model extraction that drops a conflicting printed deadline", async () => {
    const input = { ...sample, denialText: sample.denialText + "\nAppeal deadline: 2026-12-01" };
    const fields = rows(input);
    Object.assign(fields.find(row => row.key === "appealDeadline")!, { value: null, quote: "", confidence: "low" });
    create.mockResolvedValueOnce(actions({ name: "extract_fields", input: { fields } }));
    const packet = await analyzeLive(input);
    expect(packet.outcome).toBe("review");
    expect(packet.issues.join(" ")).toMatch(/confirm printed appeal deadline/i);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("caps a planner that repeatedly requests an unrelated category", async () => {
    create.mockResolvedValueOnce(extraction()).mockResolvedValue(actions({
      name: "search_rules", input: { category: "eligibility", query: "an unrelated rule" },
    }));
    const packet = await analyzeLive(sample);
    expect(packet.outcome).toBe("review");
    expect(packet.letter).toHaveLength(0);
    expect(create).toHaveBeenCalledTimes(7);
    expect(create.mock.calls[2][0].messages).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "user", content: expect.arrayContaining([expect.objectContaining({ is_error: true })]) }),
    ]));
  });

  it("runs each model in its assigned role and accepts a repaired verified appeal", async () => {
    const letter = plan();
    draftAndAudit(letter, true);
    draftAndAudit(letter);
    const packet = await analyzeLive(sample);
    expect(packet.mode).toBe("live");
    expect(packet.outcome).toBe("draft");
    expect(packet.letter).toEqual(letter);
    expect(create.mock.calls.map(([p]) => p.model)).toEqual(["haiku-test", ...Array(6).fill("sonnet-test")]);
    expect(create.mock.calls[0][0].tool_choice.type).toBe("tool");
    expect(create.mock.calls[1][0].tool_choice.type).toBe("auto");
    for (const [request] of create.mock.calls.slice(3)) {
      expect(request.output_config.format.type).toBe("json_schema");
      expect(request.tool_choice).toBeUndefined();
    }
    expect(packet.trace.filter(row => row.tool === "verify_claims")).toHaveLength(2);
  });

  it("keeps flagged statements visible for review after one unsuccessful repair", async () => {
    const letter = plan();
    draftAndAudit(letter, true);
    draftAndAudit(letter, true);
    const packet = await analyzeLive(sample);
    expect(packet.outcome).toBe("review");
    expect(packet.issues.join(" ")).toMatch(/Letter statement 1/);
    expect(packet.letter).toEqual(letter);
    expect(create).toHaveBeenCalledTimes(7);
  });

  it("holds a factually supported draft that omits the outstanding attachment", async () => {
    const letter = plan().filter(line => !line.text.includes("[ATTACH:"));
    draftAndAudit(letter);
    draftAndAudit(letter);
    const packet = await analyzeLive(sample);
    expect(packet.outcome).toBe("review");
    expect(packet.issues.join(" ")).toMatch(/attachment placeholder/);
  });
});
