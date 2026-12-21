// An account that holds nothing (PARSER_HARDENING.md §13.2): RSI answers page 1 of an empty paged list with a page
// count of 0, and the hangar page of an empty hangar has its list with no pledge. A build of such an account finishes
// with every section complete and empty; a row under a page count of 0, or a hangar page with no list, is refused.
import assert from "node:assert/strict";
import test from "node:test";
import { createExtensionHarness } from "../support/extension-harness.mjs";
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

test("an empty hangar page needs its list: without it the page is a changed contract", async () => {
  const page = { kind: "html", body: "<html><title>Hangar</title><ul class=\"list-items\"></ul></html>" };
  const empty = harness([page], { pledges: { raw: [], listFound: true, pageCount: 1 } });
  assert.equal((await empty.api.collectStep({ id: "pledges" }, INPUT)).done, true);
  const gone = harness([page], { pledges: { raw: [], listFound: false, pageCount: 1 } });
  assert.equal((await failureOf(gone.api.collectStep({ id: "pledges" }, INPUT))).signal.code, "RSI_PLEDGES_CONTRACT_CHANGED");
});
