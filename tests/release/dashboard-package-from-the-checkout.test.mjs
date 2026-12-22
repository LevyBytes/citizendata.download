// npm run package:dashboard: the offline dashboard of this checkout, the copy Download Dash gives from the site. It
// holds docs/index.html without integrity attributes and every listed file, and is named for the release.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { RELEASE } from "../support/release-version.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("package:dashboard writes the offline dashboard of this checkout, named for the release", (t) => {
  const out = mkdtempSync(path.join(repositoryRoot, "tests", "work-temp-dashboard-package-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const run = spawnSync(process.execPath, [path.join(repositoryRoot, "scripts", "package-dashboard.mjs"), "--out", out], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const archive = readFileSync(path.join(out, `citizendata-dashboard-${RELEASE}.zip`)).toString("latin1");
  const listed = (/globalThis\.CITIZENDATA_OFFLINE_COPY_FILES = Object\.freeze\(\[([\s\S]*?)\]\.map/u.exec(readFileSync(path.join(repositoryRoot, "docs", "scripts", "offline-copy-files.js"), "utf8"))[1].match(/^ {2}\["/gmu) ?? []).length;
  assert.match(run.stdout, new RegExp(`${listed + 2} files`, "u"), "the listed files, index.html and the list itself");
  for (const name of ["docs/index.html", "docs/scripts/offline-copy-files.js", "docs/scripts/dashboard.js", "docs/styles/main.css"]) assert.ok(archive.includes(name), name);
  assert.ok(!archive.includes(' integrity="sha384-'), "no integrity attribute is left in the copy's page");
});
