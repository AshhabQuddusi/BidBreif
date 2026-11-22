import type { Metadata } from "next";
import corpus from "../../data/corpus/chunks.json";
import { RulesBrowser } from "./rules-browser";
import "./rules.css";

export const metadata: Metadata = {
  title: "Rules desk — Counterfile",
  description: "Browse public denial code references and fictional Northwind Health appeal policies.",
};

type Query = { source?: string | string[] };

export default async function RulesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { source } = await searchParams;
  const sourceId = (Array.isArray(source) ? source[0] : source) || "";
  const records = corpus.filter(record => record.kind === "code" || record.kind === "policy");
  return <div className="workspace rules-page" data-page="rules">
    <div className="masthead"><span>Counterfile <b aria-hidden="true">/</b> Rules desk</span><span className="edition">Synthetic demo</span></div>
    <header className="page-heading"><h1>Rules desk<span className="heading-period">.</span></h1><p>Look up a public denial code or a policy from the fictional Northwind Health manual.</p></header>
    <RulesBrowser key={sourceId} initialSource={sourceId} records={records} />
  </div>;
}
