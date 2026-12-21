// The dashboard as Download Dash gives it: a copy whose page has no integrity attributes, which a page opened from
// disk cannot check (Chrome refuses every file that carries one there). Browser checks that open a dashboard from disk
// open such a copy, of docs/ or of the folder they were given, which is never changed. Each run copies into its own
// tests/work-temp-* folder, removed when the run ends. The attributes are taken out by the dashboard's offline-copy.js.
import { rmSync } from "node:fs";
import { cp, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const repositoryDocs = path.join(repositoryRoot, "docs");
await import("../../docs/scripts/release-version.js");
await import("../../docs/scripts/offline-copy.js");

export async function removeIntegrity(docsFolder, entry = "index.html") {
  const page = path.join(docsFolder, entry);
  await writeFile(page, globalThis.CitizenDataOfflineCopy.withoutIntegrity(await readFile(page, "utf8")));
}

// `source` is a dashboard folder or one HTML file in it; the answer is the same in the copy. `name` names the run's
// work-temp folder.
export async function offlineDashboardCopy(name, source = repositoryDocs) {
  const resolved = path.resolve(source);
  const isFolder = (await stat(resolved)).isDirectory();
  const entry = isFolder ? "index.html" : path.basename(resolved);
  const folder = path.join(repositoryRoot, "tests", `work-temp-${name}-${process.pid}`);
  process.once("exit", () => rmSync(folder, { recursive: true, force: true }));
  const copy = path.join(folder, "docs");
  await cp(isFolder ? resolved : path.dirname(resolved), copy, { recursive: true });
  await removeIntegrity(copy, entry);
  return isFolder ? copy : path.join(copy, entry);
}
