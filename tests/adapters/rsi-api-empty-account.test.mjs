// An account that holds nothing: RSI answers page 1 of an empty paged list with a page count of 0, and an empty hangar
// shows RSI's empty-hangar row (class `empy-list` or `empty-list`) in its list. A build of such an account finishes
// with every section complete and empty. A row under a page count of 0 is refused; so is a hangar page 1 with no pledge
// and no empty-hangar row, or with that row beside other entries.
import assert from "node:assert/strict";
import test from "node:test";
import { createExtensionHarness } from "../support/extension-harness.mjs";
import { offscreenParser } from "../support/extension-harness/offscreen-parser-document.mjs";
import { harness } from "./rsi-api-in-a-sandbox.mjs";

const NOTHING = { pledges: 0, buybacks: 0, orders: 0, storeCredit: 0, uec: 0, rec: 0, olderHangarLogRows: 0, prospects: 0, recruits: 0, legacyRecruits: 0, organizationMembers: 0 };
const INPUT = { accountId: "VerifiedCitizen", cursor: null, concurrentRequestStaggerMs: 0 };
const emptyPage = (data) => ({ kind: "json", body: { success: 1, code: "OK", msg: "OK", data } });
const failureOf = (promise) => promise.then(() => assert.fail("the step did not fail"), (error) => error);

test("a build of an account that holds nothing finishes with every section complete", async () => {
  const extension = await createExtensionHarness({ account: { counts: NOTHING } });
  const tab = extension.openTab();
  await tab.build();
  assert.equal((await extension.finishJob()).status, "complete");
  const job = await extension.repository.getJob(extension.state().lastTerminalJobId);
  assert.deepEqual(job.setAsideSections ?? [], []);
  for (const section of ["pledges", "hangarLog", "buybacks"]) assert.equal(job.recordsBySection[section], 0, section);
});

test("the Hangar Log and the buy-backs read page 1 with a page count of 0 as an empty list", async () => {
  for (const [id, fragment] of [["hangarLog", "hangarLog"], ["buybacks", "buybacks"]]) {
    const { api } = harness([emptyPage({ page: 1, pagecount: 0, rendered: "" })], { [fragment]: { raw: [] } });
    const step = await api.collectStep({ id }, INPUT);
    assert.equal(step.done, true, id);
    assert.deepEqual(JSON.parse(JSON.stringify(step.raw)), [], id);
  }
});

test("a row under a page count of 0 is a changed contract for the Hangar Log and the buy-backs", async () => {
  const row = { hangarLog: { rawTimestamp: "now", subjectId: 1, subjectName: "Package" }, buybacks: { buybackId: 1, title: "Package" } };
  for (const [id, code] of [["hangarLog", "RSI_HANGAR_LOG_PAGE_COUNT_INVALID"], ["buybacks", "RSI_BUYBACKS_PAGE_COUNT_INVALID"]]) {
    const { api } = harness([emptyPage({ page: 1, pagecount: 0, rendered: "<div></div>" })], { [id]: { raw: [row[id]] } });
    const error = await failureOf(api.collectStep({ id }, INPUT));
    assert.deepEqual([error.signal.kind, error.signal.code], ["contract", code], id);
  }
});

const HANGAR = (list) => ({ kind: "html", body: `<html><title>My Hangar</title><ul class="list-items">${list}</ul></html>` });
const hangarStep = (page, parsed) => harness([page], { pledges: { pageCount: 1, ...parsed } }).api.collectStep({ id: "pledges" }, INPUT);

test("a hangar page 1 with no pledge is empty only when it shows RSI's empty-hangar row and nothing else", async () => {
  assert.equal((await hangarStep(HANGAR("<li class=\"empy-list\"></li>"), { raw: [], emptyHangar: { marker: true, empty: true } })).done, true);
  for (const emptyHangar of [{ marker: false, empty: false }, { marker: true, empty: false }, undefined]) {
    const error = await failureOf(hangarStep(HANGAR(""), { raw: [], emptyHangar }));
    assert.equal(error.signal.code, "RSI_PLEDGES_CONTRACT_CHANGED", JSON.stringify(emptyHangar));
  }
  const beside = await failureOf(hangarStep(HANGAR(""), { raw: [{ pledgeId: 1, title: "Package" }], emptyHangar: { marker: true, empty: false } }));
  assert.equal(beside.signal.code, "RSI_PLEDGES_CONTRACT_CHANGED", "the empty-hangar row beside a pledge");
});

test("the hangar parser reports RSI's empty-hangar row, and an entry beside it, whatever that entry gave", async () => {
  const parse = offscreenParser({ recordingConsole: console })().parse;
  const read = (list) => parse({ kind: "CITIZENDATA_PARSE_RSI_MARKUP", fragmentType: "pledges", html: `<main><ul class="list-items">${list}</ul></main>`, context: { baseUrl: "https://robertsspaceindustries.com/account/pledges?page=1", page: 1 } });
  for (const marker of ["<li class=\"empy-list\">Empty</li>", "<li><div class=\"empty-list\">Empty</div></li>"]) {
    const answer = await read(marker);
    assert.deepEqual([answer.raw.length, answer.emptyHangar], [0, { marker: true, empty: true }], marker);
  }
  const untitled = await read("<li class=\"empy-list\"></li><li><div class=\"changed-title\">Package</div></li>");
  assert.deepEqual([untitled.raw.length, untitled.emptyHangar], [0, { marker: true, empty: false }]);
  assert.deepEqual((await read("")).emptyHangar, { marker: false, empty: false }, "a list with nothing in it is not RSI's empty hangar");
});
