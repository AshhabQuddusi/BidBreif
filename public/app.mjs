const $ = id => document.getElementById(id);
const statuses = {
  unreviewed: "Unreviewed",
  available: "Evidence available",
  missing: "Missing evidence",
  clarification: "Needs clarification",
};

let practice;
let mode = "sample";
let busy = false;
let review;
let documents;
let activeId;
const checked = new Map();

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The tender could not be read.");
  return data;
}

function message(text, error = false) {
  const notice = $("notice");
  notice.dataset.error = String(error);
  notice.textContent = text;
  notice.hidden = !text;
}

function updateIntake() {
  $("sample-panel").hidden = mode !== "sample";
  $("upload-panel").hidden = mode !== "upload";
  $("sample-mode").setAttribute("aria-pressed", String(mode === "sample"));
  $("upload-mode").setAttribute("aria-pressed", String(mode === "upload"));
  $("sample-mode").disabled = busy;
  $("upload-mode").disabled = busy;
  $("uploads").disabled = busy;
  $("analyze").disabled = busy || !practice;
  $("analyze").textContent = busy ? "Reading tender…" : mode === "sample" ? "Review practice bid" : "Analyze documents";
  if (practice) {
    $("configuration").textContent = practice.model ? `Local model configured: ${practice.model}` :
      mode === "sample" && practice.recordedModel ? `Recorded ${practice.recordedModel} practice run` : "Text checks available";
  }
}

function setMode(next) {
  mode = next;
  message("");
  updateIntake();
}

function status(id) {
  return checked.get(id) ?? "unreviewed";
}

function visibleItems() {
  const filter = $("filter").value;
  return review.items.filter(item => filter === "all" || (filter === "available" ? status(item.id) === "available" : status(item.id) !== "available"));
}

function renderCounts() {
  const confirmed = review.items.filter(item => status(item.id) === "available").length;
  $("counts").textContent = `${confirmed} of ${review.items.length} marked available`;
}

function showSource(item, navigate = false) {
  activeId = item?.id;
  const page = $("source-page");
  page.replaceChildren();
  $("source-meta").textContent = item ? `${item.document}, page ${item.page}, line ${item.line}` : "Select a requirement to inspect its source.";
  $("source").hidden = !item;
  for (const row of $("requirements").children) {
    const active = Number(row.dataset.id) === activeId;
    row.dataset.active = String(active);
    row.querySelector("button").setAttribute("aria-pressed", String(active));
  }
  if (!item) return;
  const lines = documents[item.file].pages[item.page - 1].split(/\r?\n/);
  let highlight;
  for (const [index, text] of lines.entries()) {
    if (!text.trim()) continue;
    const active = index + 1 === item.line;
    const row = el("div", undefined, "source-line" + (active ? " highlight" : ""));
    const number = el("span", String(index + 1));
    number.setAttribute("aria-hidden", "true");
    row.append(number, el("span", text));
    page.append(row);
    if (active) highlight = row;
  }
  page.scrollTop = highlight ? Math.max(0, highlight.offsetTop - page.offsetTop - 36) : 0;
  if (navigate && matchMedia("(max-width: 760px)").matches) {
    $("source-heading").focus({ preventScroll: true });
    $("source").scrollIntoView({ block: "start" });
  }
}

function buildList() {
  const items = visibleItems();
  const children = items.map(item => {
    const row = el("li");
    row.dataset.id = String(item.id);
    const button = el("button", undefined, "clause");
    button.type = "button";
    button.append(el("strong", practice.labels[item.kind]), el("span", `${item.document}, page ${item.page}`));
    button.setAttribute("aria-controls", "source-page");
    button.addEventListener("click", () => showSource(item, true));
    const select = el("select");
    select.setAttribute("aria-label", `Evidence status for ${practice.labels[item.kind]}, ${item.document}, line ${item.line}`);
    for (const [value, label] of Object.entries(statuses)) {
      const option = el("option", label);
      option.value = value;
      select.append(option);
    }
    select.value = status(item.id);
    select.addEventListener("change", () => {
      checked.set(item.id, select.value);
      renderCounts();
      if (!visibleItems().includes(item)) {
        buildList();
        $("filter").focus();
      }
    });
    row.append(button, select);
    return row;
  });
  $("requirements").replaceChildren(...children);
  $("empty").hidden = Boolean(items.length);
  $("empty").textContent = review.items.length ? "No items match this filter." : "No requirements were extracted. Check the document text.";
  showSource(items.find(item => item.id === activeId) ?? items[0]);
}

function renderReview(reference) {
  checked.clear();
  if (review.deadlineConflict) {
    for (const item of review.items) {
      if (item.kind === "deadline") checked.set(item.id, "clarification");
    }
  }
  activeId = undefined;
  $("ref").textContent = reference;
  $("warnings").replaceChildren(...review.notes.map(note => el("p", note)));
  $("engine").textContent = review.engine;
  $("filter").value = "all";
  $("export").disabled = !review.items.length;
  $("review").hidden = false;
  renderCounts();
  buildList();
  $("review-heading").focus();
}

async function readDocument(fileId, textId, fallback) {
  const input = $(fileId);
  const text = $(textId).value.trim();
  if (text) return { name: fallback, pages: [text] };
  const file = input.files?.[0];
  if (!file) return null;
  if (file.size > 4 * 1024 * 1024) throw new Error("Choose a file of 4 MB or less.");
  if (/\.txt$/i.test(file.name)) return { name: file.name, pages: [await file.text()] };
  if (!/\.pdf$/i.test(file.name)) throw new Error("Choose a PDF or TXT file.");
  const { pages } = await request("/api/pdf", { method: "POST", headers: { "Content-Type": "application/pdf" }, body: file });
  return { name: file.name, pages };
}

async function analyze() {
  if (busy || !practice) return;
  busy = true;
  updateIntake();
  message("Reading the tender and locating requirement clauses…");
  try {
    let nextDocs = practice.documents;
    if (mode === "upload") {
      const tender = await readDocument("tender-file", "tender-text", "Tender text");
      if (!tender) throw new Error("Add the tender file or paste its text.");
      const corrigendum = await readDocument("revision-file", "revision-text", "Corrigendum text");
      nextDocs = corrigendum ? [tender, corrigendum] : [tender];
    }
    const next = await request("/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documents: nextDocs }),
    });
    documents = nextDocs;
    review = next;
    renderReview(mode === "sample" ? practice.reference : nextDocs.map(doc => doc.name).join(" / "));
    message("");
  } catch (error) {
    message(error instanceof Error ? error.message : "Unable to analyze these documents.", true);
  } finally {
    busy = false;
    updateIntake();
  }
}

function exportBrief() {
  const text = [
    "BidBrief review brief",
    $("ref").textContent,
    `Review mode: ${review.engine}`,
    ...review.notes,
    ...review.items.map(item => [
      `${practice.labels[item.kind]} — ${statuses[status(item.id)]}`,
      `${item.document}, page ${item.page}, line ${item.line} (${item.origin})`,
      item.excerpt,
    ].join("\n")),
    "Reviewer: confirm the original tender, applicable corrigenda, and evidence before filing.",
  ].join("\n\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = el("a");
  a.href = url;
  a.download = "bidbrief-review.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("sample-mode").addEventListener("click", () => setMode("sample"));
$("upload-mode").addEventListener("click", () => setMode("upload"));
$("analyze").addEventListener("click", analyze);
$("filter").addEventListener("change", buildList);
$("export").addEventListener("click", exportBrief);

try {
  practice = await request("/api/demo");
  $("sample-name").textContent = practice.name;
  $("sample-source").href = practice.source;
  $("sample-source").hidden = false;
  $("file-list").replaceChildren(...practice.documents.map(doc => {
    const row = el("li");
    row.append(el("strong", doc.name), el("span", `${doc.pages.length} ${doc.pages.length === 1 ? "page" : "pages"}`));
    return row;
  }));
  updateIntake();
} catch {
  $("configuration").textContent = "Document service unavailable";
  message("Reload the desk to try again.", true);
}
