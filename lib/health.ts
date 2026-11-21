import Anthropic from "@anthropic-ai/sdk";

const cacheLifetimeMs = 5 * 60_000;

type ModelStatus = "unconfigured" | "unchecked" | "available" | "unavailable";

export type Health = {
  app: "available";
  model: { status: ModelStatus; checkedAt: string | null };
};

type ProbeCache = {
  modelId: string;
  result?: Health;
  active?: Promise<Health>;
};

// The status page and API route can be bundled separately in the same process.
const runtime = globalThis as typeof globalThis & { denialDeskProbe?: ProbeCache };

function snapshot(status: ModelStatus, checkedAt: string | null = null): Health {
  return { app: "available", model: { status, checkedAt } };
}

export function getHealth(): Health {
  const modelId = process.env.ANTHROPIC_EXTRACT_MODEL?.trim();
  if (!process.env.ANTHROPIC_API_KEY?.trim() || !modelId) {
    return snapshot("unconfigured");
  }
  const cache = runtime.denialDeskProbe;
  if (cache?.modelId === modelId && cache.result) return cache.result;
  return snapshot("unchecked");
}

export async function probeHealth(): Promise<Health> {
  const current = getHealth();
  if (current.model.status === "unconfigured") return current;
  const modelId = process.env.ANTHROPIC_EXTRACT_MODEL!.trim();
  let cache = runtime.denialDeskProbe;
  if (cache?.modelId !== modelId) {
    cache = { modelId };
    runtime.denialDeskProbe = cache;
  }
  if (cache.active) return cache.active;
  if (current.model.checkedAt && Date.now() - Date.parse(current.model.checkedAt) < cacheLifetimeMs) {
    return current;
  }
  const activeCache = cache;
  activeCache.active = (async () => {
    let status: ModelStatus = "available";
    try {
      const client = new Anthropic({ timeout: 5_000, maxRetries: 0 });
      await client.messages.create({
        model: modelId,
        max_tokens: 8,
        messages: [{ role: "user", content: "Reply OK." }],
      });
    } catch {
      status = "unavailable";
    }
    const result = snapshot(status, new Date().toISOString());
    activeCache.result = result;
    return result;
  })().finally(() => {
    delete activeCache.active;
  });
  return activeCache.active;
}
