import { currentLanguage, languages, t, useLanguage } from "./i18n.mjs";

const $ = id => document.getElementById(id);
const statuses = ["unreviewed", "available", "missing", "clarification"];
const dateLabels = { Original: "oldDate", Revised: "newDate", Stated: "listedDate" };
const isolate = value => "\u2068" + value + "\u2069";

let practice;
let startupFailed = false;
let mode = "sample";
let activeRun;
let review;
let reviewCurrent = false;
let documents;
let activeId;
let deadlineChoices = [];
let deadlineConfirmation;
let notice;
let narration;
let speech;
let audioUnavailable = false;
const checked = new Map();

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

class DeskError extends Error {
  constructor(key, values) {
    super(key);
    this.key = key;
    this.values = values;
  }
}

async function request(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const key = error?.code === "pageLimit" ? "fileHelp" :
      error?.code === "textLimit" ? "textLimit" :
      response.status === 413 ? "tooLarge" :
      response.status === 422 && url === "/api/pdf" ? "scan" :
      response.status === 429 ? "retry" : "failed";
    throw new DeskError(key);
  }
  return response.json();
}

function renderNotice() {
  if (notice) $("notice").textContent = t(notice.key, notice.values);
  $("notice").dataset.error = String(Boolean(notice?.error));
  $("notice").hidden = !notice;
}

function message(key, error = false, values) {
  notice = key ? { key, error, values } : undefined;
  renderNotice();
}

function updateIntake() {
  const busy = Boolean(activeRun);
  $("sample-panel").hidden = mode !== "sample";
  $("upload-panel").hidden = mode !== "upload";
  $("sample-mode").setAttribute("aria-pressed", String(mode === "sample"));
  $("upload-mode").setAttribute("aria-pressed", String(mode === "upload"));
  $("analyze").disabled = busy || (mode === "sample" && !practice);
  $("analyze").textContent = t(busy ? "read" : mode === "sample" ? "runPractice" : "runOwn");
  $("configuration").hidden = mode !== "sample" || Boolean(practice) || startupFailed;
  $("configuration").textContent = t("loading");
}

function setMode(next) {
  if (next === mode) return;
  mode = next;
  invalidateReview();
  if (mode === "sample" && startupFailed) message("unavailable", true);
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
  clearDeadline();
  message();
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
  const done = evidence.filter(item => status(item.id) === "available").length;
  $("counts").textContent = t("count", { done, total: evidence.length });
}

function positionLabel(item) {
  const lines = item.lineEnd > item.line ? item.line + "–" + item.lineEnd : item.line;
  return t("position", { name: isolate(item.document), page: item.page, lines: isolate(lines) });
}

function showSource(item, navigate = false) {
  activeId = item?.id;
  const page = $("source-page");
  page.replaceChildren();
  $("source-meta").textContent = item ? positionLabel(item) : t("sourceEmpty");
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
    const quote = el("span", text);
    quote.dir = "auto";
    row.append(number, quote);
    page.append(row);
    if (active && !highlight) highlight = row;
  }
  page.scrollTop = highlight ? Math.max(0, highlight.offsetTop - 24) : 0;
  if (navigate && matchMedia("(max-width: 760px)").matches) {
    $("source-heading").focus({ preventScroll: true });
    $("source").scrollIntoView({ block: "start" });
  }
}

function deadlineStatus(item) {
  return deadlineConfirmation?.source.itemId === item.id
    ? t("confirmed", { date: isolate(deadlineConfirmation.reading.value) })
    : t(deadlineConfirmation ? "listedDate" : "pending");
}

function buildList() {
  const items = visibleItems();
  const children = items.map(item => {
    const row = el("li");
    row.dataset.id = String(item.id);
    const button = el("button", undefined, "clause");
    button.type = "button";
    const position = positionLabel(item);
    const label = t(item.kind);
    button.append(el("strong", label), el("span", position));
    button.setAttribute("aria-controls", "source-page");
    button.addEventListener("click", () => showSource(item, true));
    if (item.kind === "deadline") {
      row.append(button, el("span", deadlineStatus(item), "deadline-row-state"));
      return row;
    }
    const select = el("select");
    select.setAttribute("aria-label", t("evidenceStatus", { label, position }));
    select.replaceChildren(...statuses.map(value => new Option(t(value), value)));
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
  showSource(items.find(item => item.id === activeId) ?? items[0]);
  updateReviewState();
}

function coverageLine(file) {
  const readable = t("coverageLine", { name: isolate(file.name), done: file.readable, total: file.pages });
  return file.unreadable.length ? readable + " " + t("manualPages", { pages: isolate(file.unreadable.join(", ")) }) : readable;
}

function uncheckedCandidates() {
  const { candidates, reviewed } = review.modelCoverage ?? {};
  return candidates > reviewed ? t("manualLines", { n: candidates - reviewed }) : "";
}

function renderCoverage(reset = false) {
  const files = review.coverage ?? [];
  const unchecked = uncheckedCandidates();
  $("coverage").hidden = !files.length && !unchecked;
  if (reset) $("coverage").open = files.some(file => file.unreadable.length);
  $("coverage-files").replaceChildren(
    ...files.map(file => el("li", coverageLine(file))),
    ...(unchecked ? [el("li", unchecked)] : []),
  );
}

function updateDeadlineState() {
  $("deadline-state").textContent = deadlineConfirmation ?
    t("confirmed", { date: isolate(deadlineConfirmation.reading.value) }) : t("pending");
  $("deadline-review").dataset.resolved = String(Boolean(deadlineConfirmation));
  $("clear-deadline").hidden = !deadlineConfirmation;
}

function deadlineNoChoice() {
  if (review.referenceMismatches?.length) return "wrongNotice";
  if (review.deadlines?.some(source => source.readings.some(reading => reading.valid && reading.hasTime === false))) return "missingTime";
  return "missingDate";
}

function renderDeadlines(reset = false) {
  const sources = review.deadlines ?? [];
  const choiceValue = reset ? "" : $("deadline-choice").value;
  deadlineChoices = review.referenceMismatches?.length ? [] : sources.flatMap(source =>
    source.readings.filter(reading => reading.valid && reading.hasTime !== false).map(reading => ({ reading, source })));
  $("deadline-review").hidden = !sources.length && !review.deadlineNeedsReview;
  $("deadline-form").hidden = !deadlineChoices.length;
  $("deadline-no-choice").hidden = Boolean(deadlineChoices.length);
  $("deadline-no-choice").textContent = t(deadlineNoChoice());
  $("deadline-note").setCustomValidity("");
  if (reset) $("deadline-note").value = "";
  $("deadline-choice").replaceChildren(new Option(t("datePick"), ""), ...deadlineChoices.map(({ reading, source }, index) =>
    new Option(t(dateLabels[reading.label]) + " — " + isolate(reading.value) + " (" + positionLabel(source) + ")", String(index))));
  $("deadline-choice").value = choiceValue;
  $("deadline-sources").replaceChildren(...sources.map(source => {
    const card = el("article", undefined, "deadline-source");
    card.append(el("h4", positionLabel(source)));
    const readings = el("ul");
    for (const reading of source.readings) {
      const line = el("li");
      const description = !reading.valid ? t("badDate") : reading.hasTime === false ? t("missingTime") : "";
      line.append(el("span", t(dateLabels[reading.label])), el("strong", isolate(reading.value)));
      if (description) line.append(el("span", description));
      readings.append(line);
    }
    const quote = el("blockquote", source.excerpt);
    quote.dir = "auto";
    card.append(readings, quote);
    return card;
  }));
  updateDeadlineState();
}

function warnings() {
  const lines = [...new Set(review.notices ?? [])].map(key => t(key));
  if (review.referenceMismatches?.length) {
    const notice = t("wrongNotice");
    const index = lines.indexOf(notice);
    const line = notice + " " + isolate(review.referenceMismatches.join(", "));
    if (index >= 0) lines[index] = line;
    else lines.unshift(line);
  }
  return lines;
}

function engineLabel() {
  const key = review.engine.startsWith("Recorded ") ? "recorded" : review.modelRuns ? "live" : "textChecks";
  return t(key);
}

function renderResults(reset = false) {
  $("warnings").replaceChildren(...warnings().map(note => el("p", note)));
  $("engine").textContent = engineLabel();
  renderCoverage(reset);
  renderDeadlines(reset);
  renderCounts();
  buildList();
}

function renderReview(reference) {
  checked.clear();
  deadlineConfirmation = undefined;
  activeId = undefined;
  $("ref").textContent = reference;
  $("filter").value = "all";
  $("review").hidden = false;
  renderResults(true);
  $("review-heading").focus();
}

async function readDocument(card, index, signal) {
  const name = index ? t("change", { n: index }) : t("tender");
  const method = card.querySelector("[data-method]").dataset.method;
  if (method === "paste") {
    const text = card.querySelector("textarea").value;
    if (!text.trim()) throw new DeskError("textNeeded", { name });
    return { name, pages: [text] };
  }
  const file = card.querySelector("input[type=file]").files?.[0];
  if (!file) throw new DeskError("uploadNeeded", { name });
  if (file.size > 4 * 1024 * 1024) throw new DeskError("tooLarge");
  if (/\.txt$/i.test(file.name)) return { name: file.name, pages: [await file.text()] };
  if (!/\.pdf$/i.test(file.name)) throw new DeskError("fileType");
  const { pages } = await request("/api/pdf", { method: "POST", headers: { "Content-Type": "application/pdf" }, body: file, signal });
  return { name: file.name, pages };
}

async function analyze() {
  if (activeRun || (mode === "sample" && !practice)) return;
  const run = new AbortController();
  const { signal } = run;
  const sourceMode = mode;
  activeRun = run;
  reviewCurrent = false;
  clearDeadline();
  updateIntake();
  updateReviewState();
  message("read");
  try {
    let nextDocs = practice?.documents;
    if (sourceMode === "upload") {
      nextDocs = [];
      const cards = $("document-list").querySelectorAll("[data-document]");
      for (const [index, card] of cards.entries()) {
        nextDocs.push(await readDocument(card, index, signal));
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
    message();
    renderReview(sourceMode === "sample" ? practice.reference : nextDocs.map(doc => doc.name).join(" / "));
  } catch (error) {
    if (activeRun !== run) return;
    reviewCurrent = false;
    message(error instanceof DeskError ? error.key : "failed", true, error.values);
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
    t(item.kind) + " — " + t(status(item.id)),
    positionLabel(item) + " (" + (item.origin === "Text match" ? t("textChecks") : engineLabel()) + ")",
    item.excerpt,
  ].join("\n");
  const deadline = deadlineConfirmation ? [
    t("confirmed", { date: isolate(deadlineConfirmation.reading.value) }),
    positionLabel(deadlineConfirmation.source),
    deadlineConfirmation.source.excerpt,
    t("dateNote") + " " + deadlineConfirmation.note,
  ].join("\n") : t("checkDate");
  const files = review.coverage ?? [];
  const unreadable = files.filter(file => file.unreadable.length);
  const readable = files.filter(file => !file.unreadable.length);
  const unchecked = uncheckedCandidates();
  const dates = (review.deadlines ?? []).map(source => [positionLabel(source), source.excerpt].join("\n"));
  const text = [
    "BidBrief",
    $("ref").textContent,
    engineLabel(),
    t("deadline"),
    deadline,
    ...dates,
    ...warnings(),
    t("open"),
    ...unreadable.map(coverageLine),
    ...(unchecked ? [unchecked] : []),
    ...open.map(formatItem),
    ...(!open.length && !unreadable.length && !unchecked ? [t("noItems")] : []),
    ...(readable.length ? [t("coverage"), ...readable.map(coverageLine)] : []),
    ...(available.length ? [t("available"), ...available.map(formatItem)] : []),
    t("exportHelp"),
  ].join("\n\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = el("a");
  a.href = url;
  a.download = "bidbrief-review.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function applyLabels(root) {
  root.querySelectorAll("[data-t]").forEach(node => { node.textContent = t(node.dataset.t); });
}

function syncDocument(card) {
  const method = card.querySelector("[data-method]");
  const isFile = method.dataset.method === "file";
  card.querySelector("[data-input=file]").hidden = !isFile;
  card.querySelector("[data-input=paste]").hidden = isFile;
  method.textContent = t(isFile ? "paste" : "choose");
}

function syncDocuments() {
  const cards = $("document-list").querySelectorAll("[data-document]");
  for (const [index, card] of cards.entries()) {
    const name = index ? t("change", { n: index }) : t("tender");
    card.querySelector("[data-document-title]").textContent = name;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", name);
    card.querySelector("[data-remove]")?.setAttribute("aria-label", t("remove") + " " + name);
    syncDocument(card);
  }
  $("add-corrigendum").disabled = cards.length >= 4;
}

function renderSample() {
  if (!practice) return;
  $("file-list").replaceChildren(...practice.documents.map(doc => {
    const row = el("li");
    row.append(el("bdi", doc.name), el("span", t("pageCount", { n: doc.pages.length })));
    return row;
  }));
}

function renderAudio() {
  const playing = Boolean(narration || speech);
  $("listen").textContent = t(playing ? "stop" : "listen");
  $("listen").dataset.playing = String(playing);
  $("audio-status").textContent = t("noVoice");
  $("audio-status").hidden = !audioUnavailable;
}

function stopNarration() {
  const track = narration;
  narration = undefined;
  if (track) {
    track.pause();
    track.removeAttribute("src");
    track.load();
  }
  if (speech) {
    speech = undefined;
    window.speechSynthesis.cancel();
  }
}

function readSteps() {
  audioUnavailable = false;
  if (narration || speech) {
    stopNarration();
    renderAudio();
    return;
  }
  const track = new Audio("/audio/" + currentLanguage() + ".mp3");
  narration = track;
  track.addEventListener("ended", () => {
    if (narration !== track) return;
    stopNarration();
    renderAudio();
  }, { once: true });
  const failed = () => {
    if (narration !== track) return;
    stopNarration();
    readWithDeviceVoice();
  };
  track.addEventListener("error", failed, { once: true });
  track.play().catch(failed);
  renderAudio();
}

function readWithDeviceVoice() {
  const synth = window.speechSynthesis;
  const code = currentLanguage();
  const locale = languages[code][1];
  const voices = synth?.getVoices() ?? [];
  const voice = voices.find(voice => voice.lang.replace("_", "-").toLowerCase() === locale.toLowerCase()) ??
    voices.find(voice => voice.lang.split(/[-_]/)[0] === code);
  audioUnavailable = !voice;
  if (voice) {
    const steps = [t("intro"), t("practice") + ". " + t("runPractice"), t("own") + ". " + t("fileHelp"),
      t("reviewHelp"), t("checkDate"), t("download") + ". " + t("exportHelp")];
    const utterance = new SpeechSynthesisUtterance(steps.join(" "));
    utterance.voice = voice;
    utterance.lang = locale;
    utterance.rate = .9;
    speech = utterance;
    const complete = event => {
      if (speech !== utterance) return;
      speech = undefined;
      audioUnavailable = event.type === "error";
      renderAudio();
    };
    utterance.onend = complete;
    utterance.onerror = complete;
    synth.speak(utterance);
  }
  renderAudio();
}

async function setLanguage(code, updateUrl = false) {
  try {
    if (!await useLanguage(code)) return;
  } catch {
    if ($("language").value === code) {
      $("language").value = currentLanguage();
      message("retry", true);
    }
    return;
  }
  const [, lang, dir = "ltr"] = languages[code];
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  document.title = "BidBrief | " + t("title");
  $("language").value = code;
  if (updateUrl && new URLSearchParams(location.search).has("lang")) {
    const url = new URL(location.href);
    url.searchParams.set("lang", code);
    history.replaceState(null, "", url);
  }
  try { localStorage.setItem("bidbrief-language", code); } catch {}
  stopNarration();
  audioUnavailable = false;
  applyLabels(document);
  renderAudio();
  renderNotice();
  syncDocuments();
  updateIntake();
  renderSample();
  if (review) renderResults();
}

$("sample-mode").addEventListener("click", () => setMode("sample"));
$("upload-mode").addEventListener("click", () => setMode("upload"));
$("document-list").addEventListener("change", event => {
  if (event.target.matches("input[type=file]")) {
    const name = event.target.closest("label").querySelector("[data-filename]");
    name.textContent = event.target.files?.[0]?.name ?? "";
    name.hidden = !name.textContent;
    invalidateReview();
  }
});
$("document-list").addEventListener("input", event => {
  if (event.target.matches("textarea")) invalidateReview();
});
$("document-list").addEventListener("click", event => {
  const card = event.target.closest("[data-document]");
  const method = event.target.closest("[data-method]");
  if (method) {
    method.dataset.method = method.dataset.method === "file" ? "paste" : "file";
    syncDocument(card);
    invalidateReview();
    if (method.dataset.method === "paste") card.querySelector("textarea").focus();
  }
  if (event.target.closest("[data-remove]")) {
    card.remove();
    syncDocuments();
    invalidateReview();
    $("add-corrigendum").focus();
  }
});
$("add-corrigendum").addEventListener("click", () => {
  if ($("add-corrigendum").disabled) return;
  const card = $("corrigendum-template").content.firstElementChild.cloneNode(true);
  applyLabels(card);
  $("document-list").append(card);
  syncDocuments();
  invalidateReview();
  card.querySelector("input").focus();
});
$("deadline-form").addEventListener("submit", event => {
  event.preventDefault();
  const value = $("deadline-choice").value;
  const choice = value === "" ? null : deadlineChoices[Number(value)];
  if (!reviewCurrent || review.referenceMismatches?.length || !choice) return;
  const note = $("deadline-note").value.trim();
  if (!note) {
    $("deadline-note").setCustomValidity(t("dateNote"));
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
$("back-to-item").addEventListener("click", () => $("requirements").querySelector("[data-active=true] button")?.focus());
$("analyze").addEventListener("click", analyze);
$("filter").addEventListener("change", buildList);
$("export").addEventListener("click", exportBrief);
$("listen").addEventListener("click", readSteps);
$("language").replaceChildren(...Object.entries(languages).map(([code, [name, lang, dir = "ltr"]]) => {
  const option = new Option(name, code);
  option.lang = lang;
  option.dir = dir;
  return option;
}));
$("language").addEventListener("change", event => setLanguage(event.target.value, true));

let savedLanguage;
try { savedLanguage = localStorage.getItem("bidbrief-language"); } catch {}
const localeHint = new URLSearchParams(location.search).get("lang") ?? savedLanguage ?? navigator.language.split("-")[0];
await setLanguage(Object.hasOwn(languages, localeHint) ? localeHint : "en");

try {
  practice = await request("/api/demo");
  $("sample-source").href = practice.source;
  $("sample-source").hidden = false;
  $("sample-details").hidden = false;
  renderSample();
} catch {
  startupFailed = true;
  if (mode === "sample") message("unavailable", true);
}
updateIntake();
