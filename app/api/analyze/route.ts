import { randomUUID } from "node:crypto";
import { z } from "zod";
import demos from "../../../data/demo.json";
import { checkDocuments } from "../../../lib/intake";
import { analyzeLocal } from "../../../lib/pipeline";
import { readJson, reserveRun } from "../../../lib/http";
import { sealReview } from "../../../lib/review";

export const runtime = "nodejs";
export const maxDuration = 120;
const bodySchema = z.object({
  sampleId:z.string().max(40).optional(), asOfSampleId:z.string().max(40).optional(),
  denialText:z.string().max(18000).optional(), claimText:z.string().max(18000).optional(),
  mode:z.enum(["local","live"]).default("local")
}).strict();

export async function POST(request:Request):Promise<Response> {
  try {
    const parsed = bodySchema.safeParse(await readJson(request,150000));
    if (!parsed.success) return Response.json({error:"Use a sample or two documents under 18,000 characters each."},{status:400});
    const body = parsed.data;
    const sample = demos.find(s=>s.id===body.sampleId);
    const clockId = body.asOfSampleId ?? "";
    const sampleDate = demos.find(s=>s.id===clockId)?.asOf;
    // Saved cases from the old casebook still use their original review date.
    const asOf = sampleDate ?? (/^DEMO-00[245678]$/.test(clockId) ? "2026-11-21" : undefined);
    if (body.sampleId && !sample || clockId && !asOf) return Response.json({error:"Select an available sample."},{status:400});
    const input = sample ?? {denialText:body.denialText ?? "",claimText:body.claimText ?? "",asOf:asOf ?? new Date().toISOString().slice(0,10)};
    checkDocuments(input.denialText,input.claimText);
    if (body.mode==="live" && (!process.env.ANTHROPIC_API_KEY?.trim() || !process.env.ANTHROPIC_EXTRACT_MODEL?.trim() || !process.env.ANTHROPIC_DRAFT_MODEL?.trim())) {
      return Response.json({error:"Live AI requires the operator’s Anthropic key and model configuration. Choose local analysis to continue."},{status:503});
    }
    const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "shared" : "local";
    const session = /(?:^|;\s*)cf_session=([a-f0-9-]{36})(?:;|$)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? randomUUID();
    const mode = body.mode;
    if (!reserveRun([mode+":ip:"+ip,mode+":session:"+session],mode==="live" ? 6 : 180)) return Response.json({error:"The hourly analysis limit has been reached. Retry after the hour."},{status:429});
    const encoder = new TextEncoder();
    const disconnected = new AbortController();
    const signal = AbortSignal.any([request.signal, disconnected.signal]);
    const stream = new ReadableStream({
      async start(controller) {
        const write = (item:unknown) => {
          if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(item)+"\n"));
        };
        try {
          write({stage:"Reading documents"});
          let packet;
          if (mode==="live") {
            const {analyzeLive} = await import("../../../lib/live");
            packet = await analyzeLive(input,stage=>write({stage}),signal);
          } else {
            write({stage:"Decoding the notice and retrieving payer rules"});
            packet = analyzeLocal(input);
          }
          if (packet.outcome==="draft") packet.reviewSeal = sealReview(packet.letter,packet.sources);
          write({packet});
        } catch {
          write({error:mode==="live" ? "The model could not finish this case. Retry or choose local analysis." : "The case could not be read. Inspect the source text and retry."});
        } finally { if (!disconnected.signal.aborted) controller.close(); }
      },
      cancel() { disconnected.abort(); },
    });
    return new Response(stream,{headers:{"Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Set-Cookie":"cf_session="+session+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600"+(process.env.VERCEL ? "; Secure" : "")}});
  } catch(error) {
    return Response.json({error:error instanceof Error ? error.message : "Check the documents and retry."},{status:400});
  }
}
