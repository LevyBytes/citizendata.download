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
// work-temp folder. A page without integrity attributes needs no change and is used where it is, so files it loads
// from outside its folder (../) stay in reach. A page with them is copied with its folder; one that also loads from
// outside that folder is refused, as its copy would miss those files.
export async function offlineDashboardCopy(name, source = repositoryDocs) {
  const resolved = path.resolve(source);
  const isFolder = (await stat(resolved)).isDirectory();
  const entry = isFolder ? "index.html" : path.basename(resolved);
  const html = await readFile(isFolder ? path.join(resolved, entry) : resolved, "utf8");
  if (!/\sintegrity="/u.test(html)) return resolved;
  if (/\s(?:src|href)="\.\.\//u.test(html)) throw new Error(`${resolved} carries integrity hashes and loads files from outside its folder: pass the folder its files share, or a copy without the hashes.`);
  const folder = path.join(repositoryRoot, "tests", `work-temp-${name}-${process.pid}`);
  process.once("exit", () => rmSync(folder, { recursive: true, force: true }));
  const copy = path.join(folder, "docs");
  await cp(isFolder ? resolved : path.dirname(resolved), copy, { recursive: true });
  await removeIntegrity(copy, entry);
  return isFolder ? copy : path.join(copy, entry);
}
