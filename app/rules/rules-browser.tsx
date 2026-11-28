"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

type Reference = {
  id: string; kind: string; category: string; title: string; text: string; source: string;
  code?: string; codeSystem?: string; requiredEvidence?: string[];
};

const categoryLabels: Record<string,string> = {
  authorization: "Prior authorization", "medical-necessity": "Medical necessity",
  "timely-filing": "Timely filing", coding: "Coding", eligibility: "Eligibility",
  duplicate: "Duplicate claims", general: "General", bundling: "Bundling",
};
const categoryLabel = (category: string) => categoryLabels[category] || category;
const kindLabel = (kind: string) => kind === "code" ? "Denial code" : "Payer policy";

function matchesQuery(record: Reference, query: string) {
  // A remittance group prefix can be attached to the CARC number on a notice.
  const groupCode = /^(?:co|pr|oa|pi|cr)[\s-]*(\d+)$/i.exec(query.trim());
  if (groupCode) return record.codeSystem === "CARC" && record.code === groupCode[1];
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const terms = trimmed.match(/[a-z0-9]+/g);
  if (!terms) return false;
  const text = [record.id, record.code, record.codeSystem, record.title, record.text, record.requiredEvidence?.join(" "),
    kindLabel(record.kind), categoryLabel(record.category), record.source].join(" ").toLowerCase();
  const numbers: string[] = text.match(/\b\d+\b/g) ?? [];
  return terms.every(term => /^\d+$/.test(term) ? numbers.includes(term) : text.includes(term));
}

export function RulesBrowser({ records, initialSource }: { records: Reference[]; initialSource: string }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [requested, setRequested] = useState(initialSource.toUpperCase());
  const [ready, setReady] = useState(false);
  const detailRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const categories = [...new Set(records.map(r => r.category))].sort((a,b) => categoryLabel(a).localeCompare(categoryLabel(b)));
  const results = records.filter(r => (!kind || r.kind === kind) && (!category || r.category === category) && matchesQuery(r,query));
  const current = requested ? results.find(r => r.id === requested) : results[0];
  const unknown = Boolean(requested) && !records.some(record => record.id === requested);
  const hasFilters = Boolean(query || kind || category);

  useEffect(() => {
    setReady(true);
    function restoreAddress() {
      setRequested((new URLSearchParams(window.location.search).get("source") || "").toUpperCase());
      setQuery(""); setKind(""); setCategory("");
    }
    window.addEventListener("popstate",restoreAddress);
    return () => window.removeEventListener("popstate",restoreAddress);
  }, []);

  function clearSelection() {
    setRequested("");
    if (!window.location.search) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("source");
    window.history.replaceState(window.history.state,"",url);
  }

  function resetFilters() {
    setQuery(""); setKind(""); setCategory(""); clearSelection();
    searchRef.current?.focus();
  }

  function openSource(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (new URLSearchParams(window.location.search).get("source") !== id) {
      window.history.pushState(null,"",event.currentTarget.href);
    }
    setRequested(id);
    if (window.matchMedia("(max-width: 720px)").matches) {
      requestAnimationFrame(() => detailRef.current?.focus());
    }
  }

  return <div className="rules-browser">
    <div className="rules-navigation">
      <div className="rules-filters" role="search" aria-label="Find a reference">
        <label>Search references<input ref={searchRef} name="reference-search" disabled={!ready} type="search" placeholder="Code, citation ID, or keywords" value={query} onChange={e => { setQuery(e.target.value); clearSelection(); }} /></label>
        <label>Source type<select name="source-type" disabled={!ready} value={kind} onChange={e => { setKind(e.target.value); clearSelection(); }}><option value="">All sources</option><option value="policy">Payer policies</option><option value="code">Denial codes</option></select></label>
        <label>Denial type<select name="denial-type" disabled={!ready} value={category} onChange={e => { setCategory(e.target.value); clearSelection(); }}><option value="">All denial types</option>{categories.map(key => <option key={key} value={key}>{categoryLabel(key)}</option>)}</select></label>
      </div>
      <section className="rules-index" aria-labelledby="rules-results">
        <div className="rules-index-header"><h2 id="rules-results">Source index</h2><span role="status">{results.length} {results.length === 1 ? "result" : "results"}</span></div>
        {results.length ? <ul className="rules-records">{results.map(r => <li key={r.id}><a href={`/rules?source=${encodeURIComponent(r.id)}`} onClick={e => openSource(e,r.id)} aria-current={r.id === current?.id ? "true" : undefined}>
          <span className="rule-id">{r.id}</span><span><strong>{r.title}</strong><small><span>{kindLabel(r.kind)}</span><span>{categoryLabel(r.category)}</span></small></span>
        </a></li>)}</ul> : <div className="rules-empty"><p>No matching sources.</p><span>Try a shorter term or clear the filters.</span></div>}
        {hasFilters && <button className="rules-reset" type="button" onClick={resetFilters}>Clear filters</button>}
      </section>
    </div>
    <section className="rules-reader" aria-label="Selected source" tabIndex={-1} ref={detailRef}>
        {current ? <>
          <h2>{current.title}</h2>
          <div className="rules-reader-heading">
            <div className="rules-category"><span>{kindLabel(current.kind)}</span><span>{categoryLabel(current.category)}</span>{current.kind === "policy" && <span>Fictional Northwind policy</span>}</div>
            <a href={`/rules?source=${current.id}`} aria-label={`Permanent link to ${current.id}`}>[{current.id}]</a>
          </div>
          <p className="rules-passage">{current.text}</p>
          {Boolean(current.requiredEvidence?.length) && <div className="rules-evidence"><h3>Required evidence</h3><ul>{current.requiredEvidence?.map(item => <li key={item}>{item}</li>)}</ul></div>}
          <div className="rules-attribution"><h3>Source</h3>{/^https?:\/\//.test(current.source) ? <><p>Counterfile’s plain-language code reference. See the official code list for its published wording.</p><a href={current.source} target="_blank" rel="noreferrer">{current.source}</a></> : <p>{current.source}</p>}</div>
        </> : <div className="rules-empty"><h2>{unknown ? "Source not found" : "No source selected"}</h2><p>{unknown ? `“${requested}” does not identify an indexed code or policy. Choose a source from the index.` : "A matching code or policy will appear here when you adjust your search."}</p></div>}
    </section>
  </div>;
}
