// Packages the offline dashboard from this checkout, as Download Dash does from the hosted site: the same builder
// (docs/scripts/offline-copy.js), the same file list, and each file checked against its SHA-384. It is the local copy
// of a release before the site serves it. Usage: node scripts/package-dashboard.mjs [--out <folder>]
// Writes <out>/citizendata-dashboard-<release>.zip, <out> being dist/ unless named, and prints its SHA-256. The
// generated copies must be current (npm run check:schemas), as the copy is checked against them. A ZIP of the same
// name left by an earlier run is removed before any check, so a failed run leaves none; other files stay.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docsRoot = path.join(repositoryRoot, "docs");
const { out } = parseArgs({ options: { out: { type: "string" } }, strict: true }).values;
const outputRoot = path.resolve(out ?? path.join(repositoryRoot, "dist"));

for (const name of ["zip-store.js", "release-version.js", "offline-copy-files.js", "offline-copy.js"]) await import(`../docs/scripts/${name}`);
const Copy = globalThis.CitizenDataOfflineCopy;
const zipPath = path.join(outputRoot, Copy.fileName());
await rm(zipPath, { force: true });

const check = spawnSync(process.execPath, [path.join(repositoryRoot, "scripts", "sync-schemas.mjs"), "--check"], { encoding: "utf8" });
if (check.status !== 0) throw new Error(`The generated copies are stale; run npm run sync:schemas first.\n${check.stderr}`);

const sri = (bytes) => `sha384-${createHash("sha384").update(bytes).digest("base64")}`;

// The site, read from this checkout: a file is answered only when its bytes have the hash the page asks for.
async function fetchFromCheckout(address, { integrity } = {}) {
  const bytes = await readFile(path.join(docsRoot, ...address.split("/")));
  if (integrity && sri(bytes) !== integrity) throw new TypeError(`${address} does not have the hash its list names.`);
  return { ok: true, status: 200, text: async () => bytes.toString("utf8"), arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
}

const html = await readFile(path.join(docsRoot, "index.html"), "utf8");
const listTag = [...html.matchAll(/<script\b[^>]*>/gu)].map(([tag]) => tag).find((tag) => tag.includes('src="scripts/offline-copy-files.js"'));
const listIntegrity = / integrity="([^"]+)"/u.exec(listTag ?? "")?.[1];
const pageVersion = /<meta name="citizendata-page-version" content="([^"]+)">/u.exec(html)?.[1];
const result = await Copy.build({ listIntegrity, pageVersion, fetcher: fetchFromCheckout });
await mkdir(outputRoot, { recursive: true });
await writeFile(zipPath, result.archive);
console.log(`PASS offline dashboard: ${path.relative(repositoryRoot, zipPath)}, ${result.files} files`);
console.log(`PASS SHA-256: ${createHash("sha256").update(result.archive).digest("hex")}`);
