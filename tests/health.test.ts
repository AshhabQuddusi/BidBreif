import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../app/api/health/route";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { messages = { create }; },
}));

function probe(token = "operator-test") {
  return POST(new Request("http://localhost/api/health", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  }));
}

describe("health", () => {
  let variant = 0;
  beforeEach(() => {
    variant++;
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_EXTRACT_MODEL", `test-model-${variant}`);
    vi.stubEnv("HEALTH_PROBE_TOKEN", "operator-test");
    create.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("reports missing provider configuration without making a call", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const response = await probe();
    expect(response.status).toBe(503);
    expect((await response.json()).model.status).toBe("unconfigured");
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps public reads and unauthorized requests free", async () => {
    expect((await GET().json()).model.status).toBe("unchecked");
    expect((await probe("wrong")).status).toBe(401);
    vi.stubEnv("HEALTH_PROBE_TOKEN", "");
    expect((await probe()).status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  it("shares concurrent checks and caches their result for five minutes", async () => {
    vi.useFakeTimers();
    create.mockResolvedValue({});
    const [a, b] = await Promise.all([probe(), probe()]);
    expect(a.status).toBe(200);
    expect(await a.json()).toEqual(await b.json());
    expect((await GET().json()).model.status).toBe("available");
    await probe();
    expect(create).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5 * 60_000);
    await probe();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("reports and caches failed checks without exposing provider error details", async () => {
    create.mockRejectedValue(new Error("provider-private-detail"));
    const result = await probe();
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({
      app: "available",
      model: { status: "unavailable", checkedAt: expect.any(String) },
    });
    await probe();
    expect(create).toHaveBeenCalledTimes(1);
  });
});
