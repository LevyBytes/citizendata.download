// The release number is written in one place: the "version" of manifests/chrome.json. `npm run sync:schemas` writes
// it into the files below, and every other file reads it, so no file of the repository writes it, or an older number
// of the same minor release, by hand.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { RELEASE } from "../support/release-version.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TEXT_FILE = /\.(?:c?js|mjs|json|md|html|css|txt|ya?ml|svg|xml|webmanifest)$/iu;
const [major, minor] = RELEASE.split(".");
const SAME_MINOR = new RegExp(`(?<![0-9.])${major}\\.${minor}\\.[0-9]+(?![0-9])`, "gu");
// manifests/chrome.json, and the files sync:schemas writes from it.
const WRITTEN_FROM_THE_MANIFEST = new Set(["manifests/chrome.json", "manifests/firefox.json", "package.json", "extension/shared/release-version.js", "docs/scripts/release-version.js"]);

function repositoryFiles() {
  const listed = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: repositoryRoot, encoding: "utf8" });
  assert.equal(listed.status, 0, listed.stderr);
  return listed.stdout.split("\0").filter((name) => name && TEXT_FILE.test(name) && !name.startsWith("tests/work-temp"));
}

test(`no file but manifests/chrome.json and the files written from it names a ${major}.${minor} release number`, () => {
  const found = [];
  for (const name of repositoryFiles()) {
    if (WRITTEN_FROM_THE_MANIFEST.has(name)) continue;
    let text;
    try {
      text = readFileSync(path.join(repositoryRoot, name), "utf8");
    } catch {
      continue;
    }
    for (const match of text.matchAll(SAME_MINOR)) found.push(`${name}: ${match[0]}`);
  }
  assert.deepEqual(found, []);
});

test("the manifests and the package carry the release version", () => {
  for (const name of ["package.json", "manifests/chrome.json", "manifests/firefox.json"]) {
    assert.equal(JSON.parse(readFileSync(path.join(repositoryRoot, name), "utf8")).version, RELEASE, name);
  }
  assert.equal(JSON.parse(readFileSync(path.join(repositoryRoot, "manifests/chrome.json"), "utf8")).version_name, RELEASE);
});
