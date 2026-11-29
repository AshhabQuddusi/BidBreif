const $ = id => document.getElementById(id);
const statuses = {
  unreviewed: "Unreviewed",
  available: "Evidence available",
  missing: "Missing evidence",
  clarification: "Needs clarification",
};

let practice;
let mode = "sample";
let activeRun;
let review;
let reviewCurrent = false;
let documents;
let activeId;
let deadlineChoices = [];
let deadlineConfirmation;
const checked = new Map();

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function request(url, options) {
  const response = await fetch(url, options);
  const data = response.headers.get("content-type")?.includes("application/json") ? await response.json() : null;
  if (!response.ok || !data) throw new Error(data?.error || (response.status === 413
    ? "The upload was too large. Choose a smaller file and try again."
    : "The tender service did not finish the request. Try again."));
  return data;
}

function message(text, error = false) {
  const notice = $("notice");
  notice.dataset.error = String(error);
  notice.textContent = text;
  notice.hidden = !text;
}

function updateIntake() {
  const busy = Boolean(activeRun);
  $("sample-panel").hidden = mode !== "sample";
  $("upload-panel").hidden = mode !== "upload";
  $("sample-mode").setAttribute("aria-pressed", String(mode === "sample"));
  $("upload-mode").setAttribute("aria-pressed", String(mode === "upload"));
  $("analyze").disabled = busy || !practice;
  $("analyze").textContent = busy ? "Reading tender…" : mode === "sample" ? "Review practice bid" : "Analyze documents";
  if (practice) {
    $("configuration").textContent = practice.model ? `Local model configured: ${practice.model}` :
      mode === "sample" && practice.recordedModel ? `Recorded ${practice.recordedModel} practice run` : "Text checks available";
  }
}

function setMode(next) {
  if (next === mode) return;
  mode = next;
  invalidateReview();
}

function updateReviewState() {
  $("stale-review").hidden = !review || reviewCurrent;
  $("export").disabled = !reviewCurrent || !review?.items.length;
  $("deadline-controls").disabled = !reviewCurrent || Boolean(review?.referenceMismatches?.length);
  $("requirements").querySelectorAll("select").forEach(select => { select.disabled = !reviewCurrent; });
}

function invalidateReview() {
  activeRun?.abort();
  activeRun = undefined;
  reviewCurrent = false;
  message("");
  updateIntake();
  updateReviewState();
}

function status(id) {
  return checked.get(id) ?? "unreviewed";
}

function visibleItems() {
  const filter = $("filter").value;
  return review.items.filter(item => {
    if (filter === "all") return true;
    if (item.kind === "deadline") return filter === "open" && !deadlineConfirmation;
    return filter === "available" ? status(item.id) === "available" : status(item.id) !== "available";
  });
}

function renderCounts() {
  const evidence = review.items.filter(item => item.kind !== "deadline");
  const confirmed = evidence.filter(item => status(item.id) === "available").length;
  $("counts").textContent = evidence.length ? `${confirmed} of ${evidence.length} evidence items marked available` : "No evidence items extracted";
}

function positionLabel(item) {
  const lines = item.lineEnd > item.line ? `lines ${item.line}–${item.lineEnd}` : `line ${item.line}`;
  return `${item.document}, page ${item.page}, ${lines}`;
}

function showSource(item, navigate = false) {
  activeId = item?.id;
  const page = $("source-page");
  page.replaceChildren();
  $("source-meta").textContent = item ? positionLabel(item) : "Select a requirement to inspect its source.";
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
    const active = index + 1 >= item.line && index + 1 <= (item.lineEnd ?? item.line);
    const row = el("div", undefined, "source-line" + (active ? " highlight" : ""));
    const number = el("span", String(index + 1));
    number.setAttribute("aria-hidden", "true");
    row.append(number, el("span", text));
    page.append(row);
    if (active && !highlight) highlight = row;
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
    button.append(el("strong", practice.labels[item.kind]), el("span", positionLabel(item)));
    button.setAttribute("aria-controls", "source-page");
    button.addEventListener("click", () => showSource(item, true));
    if (item.kind === "deadline") {
      const text = deadlineConfirmation?.source.itemId === item.id ? "Confirmed by reviewer" :
        deadlineConfirmation ? "Other cited date" : "Check date above";
      row.append(button, el("span", text, "deadline-row-state"));
      return row;
    }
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
  updateReviewState();
}

function coverageLine(file) {
  const readable = `${file.name} — ${file.readable} of ${file.pages} pages have readable text`;
  return file.unreadable.length ? `${readable}. Check ${file.unreadable.length === 1 ? "page" : "pages"} ${file.unreadable.join(", ")} manually.` : readable + ".";
}

function uncheckedCandidates() {
  const { candidates, reviewed } = review.modelCoverage ?? {};
  const remaining = Number.isInteger(candidates) && Number.isInteger(reviewed) ? candidates - reviewed : 0;
  return remaining > 0 ? `${remaining} candidate ${remaining === 1 ? "line needs" : "lines need"} manual review.` : "";
}

function renderCoverage() {
  const files = review.coverage ?? [];
  const unchecked = uncheckedCandidates();
  $("coverage").hidden = !files.length && !unchecked;
  $("coverage").open = files.some(file => file.unreadable.length) || Boolean(unchecked);
  $("coverage-files").replaceChildren(
    ...files.map(file => el("li", coverageLine(file))),
    ...(unchecked ? [el("li", unchecked)] : []),
  );
}

function updateDeadlineState() {
  $("deadline-state").textContent = deadlineConfirmation ? "Confirmed by reviewer — " + deadlineConfirmation.reading.value :
    review.referenceMismatches?.length ? "Check document references" :
      review.deadlineNeedsReview || review.deadlineConflict ? "Needs clarification" : "Awaiting confirmation";
  $("deadline-review").dataset.resolved = String(Boolean(deadlineConfirmation));
  $("clear-deadline").hidden = !deadlineConfirmation;
}

function renderDeadlines() {
  const sources = review.deadlines ?? [];
  const referenceMismatch = Boolean(review.referenceMismatches?.length);
  const dateOnly = sources.some(source => source.readings.some(reading => reading.valid && reading.hasTime === false));
  deadlineChoices = referenceMismatch ? [] : sources.flatMap(source =>
    source.readings.filter(reading => reading.valid && reading.hasTime !== false).map(reading => ({ reading, source })));
  $("deadline-review").hidden = !sources.length && !review.deadlineNeedsReview;
  $("deadline-form").hidden = !deadlineChoices.length;
  $("deadline-no-choice").hidden = Boolean(deadlineChoices.length);
  $("deadline-no-choice").textContent = referenceMismatch ? "Check that each corrigendum belongs to this tender, then analyze the corrected document set." :
    dateOnly ? "The source gives a date without a closing time. Check the official notice and analyze the confirmed date and time." :
      "Add a readable submission deadline from the official notice and analyze again.";
  $("deadline-note").setCustomValidity("");
  $("deadline-note").value = "";
  $("deadline-choice").replaceChildren(new Option("Select a cited date", ""), ...deadlineChoices.map(({ reading, source }, index) =>
    new Option(`${reading.label} — ${reading.value} (${positionLabel(source)})`, String(index))));
  $("deadline-sources").replaceChildren(...sources.map(source => {
    const card = el("article", undefined, "deadline-source");
    card.append(el("h4", positionLabel(source)));
    const readings = el("ul");
    for (const reading of source.readings) {
      const line = el("li");
      const description = !reading.valid ? " (check this date)" : reading.hasTime === false ? " (closing time missing)" : "";
      line.append(el("span", reading.label), el("strong", reading.value + description));
      readings.append(line);
    }
    card.append(readings, el("blockquote", source.excerpt));
    return card;
  }));
  updateDeadlineState();
}

function renderReview(reference) {
  checked.clear();
  deadlineConfirmation = undefined;
  activeId = undefined;
  $("ref").textContent = reference;
  $("warnings").replaceChildren(...review.notes.map(note => el("p", note)));
  $("engine").textContent = review.engine;
  $("filter").value = "all";
  $("review").hidden = false;
  renderCoverage();
  renderDeadlines();
  renderCounts();
  buildList();
  $("review-heading").focus();
}

async function readDocument(card, signal) {
  const title = card.querySelector("[data-document-title]").textContent;
  const method = card.querySelector("[data-method]").value;
  if (method === "paste") {
    const text = card.querySelector("textarea").value;
    if (!text.trim()) throw new Error(`Paste text for ${title.toLowerCase()} or choose to upload a file.`);
    return { name: title + " text", pages: [text] };
  }
  const file = card.querySelector("input[type=file]").files?.[0];
  if (!file) throw new Error(`Choose a file for ${title.toLowerCase()} or switch its input to pasted text.`);
  if (file.size > 4 * 1024 * 1024) throw new Error("Choose a file of 4 MB or less.");
  if (/\.txt$/i.test(file.name)) return { name: file.name, pages: [await file.text()] };
  if (!/\.pdf$/i.test(file.name)) throw new Error("Choose a PDF or TXT file.");
  const { pages } = await request("/api/pdf", { method: "POST", headers: { "Content-Type": "application/pdf" }, body: file, signal });
  return { name: file.name, pages };
}

async function analyze() {
  if (activeRun || !practice) return;
  const run = new AbortController();
  const { signal } = run;
  const sourceMode = mode;
  activeRun = run;
  reviewCurrent = false;
  updateIntake();
  updateReviewState();
  message("Reading the tender and locating requirement clauses…");
  try {
    let nextDocs = practice.documents;
    if (sourceMode === "upload") {
      nextDocs = [];
      for (const card of $("document-list").querySelectorAll("[data-document]")) {
        nextDocs.push(await readDocument(card, signal));
        signal.throwIfAborted();
      }
    }
    const next = await request("/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documents: nextDocs }), signal,
    });
    if (activeRun !== run) return;
    documents = nextDocs;
    review = next;
    reviewCurrent = true;
    renderReview(sourceMode === "sample" ? practice.reference : nextDocs.map(doc => doc.name).join(" / "));
    message("");
  } catch (error) {
    if (activeRun !== run) return;
    reviewCurrent = false;
    message(error instanceof Error ? error.message : "Unable to analyze these documents.", true);
  } finally {
    if (activeRun === run) {
      activeRun = undefined;
      updateIntake();
      updateReviewState();
    }
  }
}

function exportBrief() {
  if (!reviewCurrent || activeRun || !review?.items.length) return;
  const evidence = review.items.filter(item => item.kind !== "deadline");
  const open = evidence.filter(item => status(item.id) !== "available");
  const available = evidence.filter(item => status(item.id) === "available");
  const formatItem = item => [
    `${practice.labels[item.kind]} — ${statuses[status(item.id)]}`,
    `${positionLabel(item)} (${item.origin})`,
    item.excerpt,
  ].join("\n");
  const deadline = deadlineConfirmation ? [
    `Confirmed by reviewer — ${deadlineConfirmation.reading.value}`,
    positionLabel(deadlineConfirmation.source),
    deadlineConfirmation.source.excerpt,
    "Reviewer note — " + deadlineConfirmation.note,
  ].join("\n") : "Unresolved submission deadline — verify the official notice before filing.";
  const files = review.coverage ?? [];
  const unreadable = files.filter(file => file.unreadable.length);
  const checkedFiles = files.filter(file => !file.unreadable.length);
  const unchecked = uncheckedCandidates();
  const mismatches = review.referenceMismatches ?? [];
  const dateSources = (review.deadlines ?? []).map(source => [positionLabel(source), source.excerpt].join("\n"));
  const text = [
    "BidBrief review brief",
    $("ref").textContent,
    `Review mode — ${review.engine}`,
    "Open items",
    ...(!deadlineConfirmation ? [deadline] : []),
    ...(mismatches.length ? ["Check tender references for " + mismatches.join(", ") + "."] : []),
    ...unreadable.map(coverageLine),
    ...(unchecked ? [unchecked] : []),
    ...open.map(formatItem),
    ...(deadlineConfirmation && !unreadable.length && !unchecked && !open.length ? ["No open evidence items in this brief."] : []),
    ...review.notes,
    ...(deadlineConfirmation ? ["Confirmed deadline", deadline] : []),
    ...(dateSources.length ? ["Deadline sources", ...dateSources] : []),
    ...(checkedFiles.length ? ["Readable documents", ...checkedFiles.map(coverageLine)] : []),
    ...(available.length ? ["Evidence marked available", ...available.map(formatItem)] : []),
    "Confirm the original tender, applicable corrigenda, and evidence before filing.",
  ].join("\n\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = el("a");
  a.href = url;
  a.download = "bidbrief-review.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function syncDocument(card) {
  const mode = card.querySelector("[data-method]").value;
  card.querySelectorAll("[data-input]").forEach(field => { field.hidden = field.dataset.input !== mode; });
}

function syncCorrigenda() {
  const cards = [...$("document-list").querySelectorAll("[data-document]")].slice(1);
  cards.forEach((card, index) => {
    const heading = `Corrigendum ${index + 1}`;
    card.querySelector("[data-document-title]").textContent = heading;
    card.querySelector("[data-method-label]").textContent = heading + " input";
    card.querySelector("[data-file-label]").textContent = heading + " file";
    card.querySelector("[data-text-label]").textContent = heading + " text";
    card.querySelector("[data-remove]").setAttribute("aria-label", "Remove " + heading.toLowerCase());
  });
  $("add-corrigendum").disabled = cards.length >= 3;
}

$("sample-mode").addEventListener("click", () => setMode("sample"));
$("upload-mode").addEventListener("click", () => setMode("upload"));
$("document-list").addEventListener("change", event => {
  if (event.target.matches("[data-method]")) syncDocument(event.target.closest("[data-document]"));
  invalidateReview();
});
$("document-list").addEventListener("input", event => {
  if (event.target.matches("textarea")) invalidateReview();
});
$("document-list").addEventListener("click", event => {
  const remove = event.target.closest("[data-remove]");
  if (!remove) return;
  remove.closest("[data-document]").remove();
  syncCorrigenda();
  invalidateReview();
  $("add-corrigendum").focus();
});
$("add-corrigendum").addEventListener("click", () => {
  if ($("add-corrigendum").disabled) return;
  const card = $("corrigendum-template").content.firstElementChild.cloneNode(true);
  $("document-list").append(card);
  syncCorrigenda();
  invalidateReview();
  card.querySelector("[data-method]").focus();
});
$("deadline-form").addEventListener("submit", event => {
  event.preventDefault();
  const value = $("deadline-choice").value;
  const choice = value === "" ? null : deadlineChoices[Number(value)];
  if (!reviewCurrent || review.referenceMismatches?.length || !choice) return;
  const note = $("deadline-note").value.trim();
  if (!note) {
    $("deadline-note").setCustomValidity("Enter a note with the buyer notice you checked.");
    $("deadline-note").reportValidity();
    return;
  }
  deadlineConfirmation = { ...choice, note };
  updateDeadlineState();
  buildList();
});
function clearDeadline() {
  if (!deadlineConfirmation) return;
  deadlineConfirmation = undefined;
  updateDeadlineState();
  buildList();
}
$("deadline-choice").addEventListener("change", clearDeadline);
$("deadline-note").addEventListener("input", () => {
  $("deadline-note").setCustomValidity("");
  clearDeadline();
});
$("clear-deadline").addEventListener("click", () => {
  $("deadline-choice").value = "";
  $("deadline-note").value = "";
  clearDeadline();
  $("deadline-choice").focus();
});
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
