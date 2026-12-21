// The dashboard as Download Dash gives it: a copy of docs/ whose index.html has no integrity attributes, which a page
// opened from disk cannot check (Chrome refuses every file that carries one there). Browser checks that open the
// dashboard from disk open such a copy, written to a tests/work-temp-* folder. The attributes are taken out by the
// dashboard's own offline-copy.js.
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
await import("../../docs/scripts/release-version.js");
await import("../../docs/scripts/offline-copy.js");

export async function removeIntegrity(docsFolder) {
  const index = path.join(docsFolder, "index.html");
  await writeFile(index, globalThis.CitizenDataOfflineCopy.withoutIntegrity(await readFile(index, "utf8")));
}

// `name` is the work-temp folder's own name, so checks that run at once do not share one.
export async function offlineDashboardCopy(name) {
  const docs = path.join(repositoryRoot, "tests", `work-temp-${name}`, "docs");
  await rm(path.dirname(docs), { recursive: true, force: true });
  await cp(path.join(repositoryRoot, "docs"), docs, { recursive: true });
  await removeIntegrity(docs);
  return docs;
}
