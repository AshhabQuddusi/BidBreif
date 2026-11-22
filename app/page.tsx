import ClaimsWorkspace from "./workbench";

type Query = {case?: string | string[]; sample?: string | string[]};
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const savedId = typeof query.case === "string" ? query.case : undefined;
  const initialSample = typeof query.sample === "string" ? query.sample : undefined;
  const liveEnabled = [
    process.env.ANTHROPIC_API_KEY,
    process.env.ANTHROPIC_EXTRACT_MODEL,
    process.env.ANTHROPIC_DRAFT_MODEL,
  ].every(value => Boolean(value?.trim()));
  return <ClaimsWorkspace key={JSON.stringify([savedId, initialSample])} savedId={savedId} initialSample={initialSample} liveEnabled={liveEnabled} />;
}
