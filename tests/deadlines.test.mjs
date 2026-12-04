import assert from "node:assert/strict";
import test from "node:test";
import { analyzeTender } from "../lib/analyze.mjs";

const document = (name, text) => ({ name, pages: [text] });

test("exposes both dates of an extension in source order, including successive amendments", async () => {
  const extension = "Revised bid submission deadline: extended from 7 December 2026, 13:00 IST to 9 December 2026, 13:00 IST.";
  const result = await analyzeTender([
    document("Tender", "Bid submission deadline: 7 December 2026, 13:00 IST."),
    document("Corrigendum 1", extension),
    document("Corrigendum 2", "Bid submission end date extended to 11.12.2026 at 3.00 PM IST."),
  ]);
  assert.equal(result.deadlineConflict, true);
  assert.equal(result.deadlineNeedsReview, true);
  assert.deepEqual(result.deadlines.map(({ document: source }) => source), ["Tender", "Corrigendum 1", "Corrigendum 2"]);
  assert.deepEqual(result.deadlines[1], {
    itemId: 2, excerpt: extension, document: "Corrigendum 1", page: 1, line: 1, readings: [
      { label: "Original", value: "7 December 2026, 13:00 IST", valid: true, hasTime: true },
      { label: "Revised", value: "9 December 2026, 13:00 IST", valid: true, hasTime: true },
    ],
  });
  assert.deepEqual(result.deadlines[2].readings, [{ label: "Revised", value: "11.12.2026 at 3.00 PM IST", valid: true, hasTime: true }]);
});

test("compares explicit IST, UTC and ISO offsets as instants, including a date rollover", async () => {
  const result = await analyzeTender([
    document("Tender", "Closing date: 21 December 2026, 02:30 IST."),
    document("Corrigendum", "Closing date: 2026-12-20T21:00Z."),
    document("Schedule", "Closing date: 21 Dec 2026 at 2.30 a.m. +05:30."),
  ]);
  assert.equal(result.deadlines.length, 3);
  assert.equal(result.deadlineConflict, false);
  assert.equal(result.deadlineNeedsReview, false);
  const different = await analyzeTender([
    document("Tender", "Closing date: 21 December 2026, 12:00 IST."),
    document("Corrigendum", "Closing date: 21 December 2026, 12:00 UTC."),
  ]);
  assert.equal(different.deadlineConflict, true);
});

test("labels an invalid calendar date, clock or offset for review", async () => {
  const result = await analyzeTender([document("Tender", [
    "Closing date: 31 February 2026, 11:00 IST.",
    "Closing date: 7 December 2026, 24:00 IST.",
    "Closing date: 7 December 2026, 13:80 UTC.",
    "Closing date: 7 December 2026, 13:20 UTC+14:30.",
    "Closing date: 7 December 2026, 13:20 UTC+5.",
  ].join("\n"))]);
  assert.equal(result.deadlineNeedsReview, true);
  assert.deepEqual(result.deadlines.map(row => row.readings[0].valid), [false, false, false, false, false]);
  assert.match(result.notes[0], /incomplete or invalid/);
});

test("distinguishes submission from opening and clarification dates on the same line", async () => {
  const result = await analyzeTender([document("Tender", [
    "Submission deadline: 7 December 2026, 13:00 IST; Bid opening date: 11 December 2026, 13:00 IST.",
    "Clarification deadline is 6 December 2026, 13:00 IST.",
    "The bid opening date must be displayed as 11 December 2026.",
    "The request for the site plan must reach the buyer by 2 December 2026.",
  ].join("\n"))], async candidates => candidates.map(({ id }) => ({ id, kind: "deadline" })));
  assert.equal(result.deadlineConflict, false);
  assert.equal(result.deadlines.length, 1);
  assert.deepEqual(result.deadlines[0].readings, [{ label: "Stated", value: "7 December 2026, 13:00 IST", valid: true, hasTime: true }]);
});

test("keeps the submission end date in flattened official critical-date rows", async () => {
  const result = await analyzeTender([document("Tender", [
    "Bid Submission Start Date 16-Oct-2026 11:00 AM Bid Submission End Date 21-Oct-2026 05:30 PM",
    "Bid Opening Date 23-Oct-2026 02:30 PM Bid Submission End Date 21-Oct-2026 05:30 PM",
    "Start date and time for submission of the Bids: 16-Oct-2026 11:00 AM",
  ].join("\n"))], async candidates => candidates.map(({ id }) => ({ id, kind: "deadline" })));
  assert.equal(result.deadlineNeedsReview, false);
  assert.deepEqual(result.deadlines.map(({ line, readings }) => [line, readings[0].value, readings.length]), [
    [1, "21-Oct-2026 05:30 PM", 1],
    [2, "21-Oct-2026 05:30 PM", 1],
  ]);
});

test("keeps deposit and download dates out of the submission deadline", async () => {
  const result = await analyzeTender([document("Tender", [
    "Tender Closing Date and Time: 20-Dec-2026, 17:00 EMD Submission: 18-Dec-2026, 17:00.",
    "Closing date: 20-Dec-2026, 17:00; Last date for downloading tender documents: 16-Dec-2026, 17:00.",
    "Last date for submission of Original DD/BC/FDR etc. towards EMD: 18-Dec-2026, 17:00.",
  ].join("\n"))], async candidates => candidates.map(({ id }) => ({ id, kind: "deadline" })));
  assert.equal(result.deadlineNeedsReview, false);
  assert.deepEqual(result.deadlines.map(({ readings }) => readings.map(({ value }) => value)), [
    ["20-Dec-2026, 17:00"], ["20-Dec-2026, 17:00"],
  ]);
});

test("recognizes ordinal dates and hour-only or compact official closing times", async () => {
  const result = await analyzeTender([
    document("Tender", "Tender Closing Date and Time: 27.10.2026 13:00"),
    document("Corrigendum", "The last date and time for submission of sealed bids has been extended to 27th October, 2026 at 13 Hrs."),
    document("Schedule", "Last date and time of uploading of Tender will be 27.10.2026 up to 1300 Hrs."),
    document("Portal", "The last date for submission of Bid is 27-10-2026 at 1 PM."),
  ]);
  assert.equal(result.deadlineNeedsReview, false);
  assert.deepEqual(result.deadlines.map(({ readings }) => readings.map(({ value, valid, hasTime }) => [value, valid, hasTime])), [
    [["27.10.2026 13:00", true, true]],
    [["27th October, 2026 at 13 Hrs", true, true]],
    [["27.10.2026 up to 1300 Hrs", true, true]],
    [["27-10-2026 at 1 PM.", true, true]],
  ]);
});

test("retains a time before a date and asks to verify the time when a second source only gives a day", async () => {
  const result = await analyzeTender([
    document("Tender", "The last date for Bid submission is by 17:00 hrs on 17 October 2026."),
    document("Schedule", "Last date for Bid submission: 17.10.2026"),
  ]);
  assert.equal(result.deadlineConflict, false);
  assert.equal(result.deadlineNeedsReview, true);
  assert.deepEqual(result.deadlines.map(row => row.readings[0].value), ["17:00 hrs on 17 October 2026", "17.10.2026"]);
  assert.deepEqual(result.deadlines.map(row => row.readings[0].hasTime), [true, false]);
  assert.match(result.notes[0], /omit a time/);
});

test("retains a wrapped deadline's physical source lines and later source IDs", async () => {
  const result = await analyzeTender([
    document("Tender", "Bid submission deadline:\n7 December 2026, 13:00 IST.\nGST: Attach the registration certificate."),
  ]);
  assert.deepEqual(result.items.map(({ id, line, lineEnd }) => [id, line, lineEnd]), [[1, 1, 2], [3, 3, undefined]]);
  assert.equal(result.deadlines[0].lineEnd, 2);
  assert.equal(result.deadlines[0].excerpt, "Bid submission deadline:\n7 December 2026, 13:00 IST.");
});

test("finds an explicit receipt deadline with time before a day-first date in wrapped prose", async () => {
  const result = await analyzeTender([
    document("Tender", "Addressed to: The sealed bids should reach\nthe Institute, latest by 16:00 hrs by 09 October 2026."),
  ]);
  assert.equal(result.deadlineNeedsReview, false);
  assert.equal(result.deadlines[0].lineEnd, 2);
  assert.deepEqual(result.deadlines[0].readings, [{ label: "Stated", value: "16:00 hrs by 09 October 2026", valid: true, hasTime: true }]);
});

test("asks for the original notice when an amendment names a different tender ID", async () => {
  const result = await analyzeTender([
    document("Tender", "Tender ID: 2026_ABC_1\nClosing date: 21 December 2026, 15:00 IST."),
    document("Mismatched corrigendum", "Tender ID: 2026_ABC_2\nClosing date: 21 December 2026, 15:00 IST."),
  ]);
  assert.equal(result.deadlineConflict, false);
  assert.equal(result.deadlineNeedsReview, true);
  assert.deepEqual(result.referenceMismatches, ["Mismatched corrigendum"]);
  assert.match(result.notes[0], /different tender reference or ID/);
});
