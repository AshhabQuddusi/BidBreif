import { createHash, timingSafeEqual } from "node:crypto";
import { getHealth, probeHealth } from "../../../lib/health";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function GET(): Response {
  return json(getHealth());
}

export async function POST(request: Request): Promise<Response> {
  const token = process.env.HEALTH_PROBE_TOKEN?.trim();
  if (!token) return json({ error: "The operator probe is unconfigured." }, 503);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const authorization = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(authorization), digest(`Bearer ${token}`))) {
    return json({ error: "Operator authentication required." }, 401);
  }
  const health = await probeHealth();
  return json(health, health.model.status === "available" ? 200 : 503);
}
