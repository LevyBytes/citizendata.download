// Subresource Integrity and the offline copy (Download Dash): every script and stylesheet of the dashboard carries the
// SHA-384 of its file, but integrity-recovery.js, which loads first; the offline copy lists every file of docs/ but
// the hosted site's own, and builds a ZIP whose index.html has no integrity attribute, from checked files only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { RELEASE } from "../support/release-version.mjs";

const docs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs");
const read = (name) => readFileSync(path.join(docs, name));
const sri = (bytes) => `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
const html = read("index.html").toString("utf8");
const SITE_ONLY = ["index.html", "scripts/offline-copy-files.js", "CNAME", ".nojekyll", "robots.txt", "sitemap.xml", "404.html", ".well-known/security.txt"];

const context = vm.createContext({ TextEncoder, Uint8Array, console });
context.globalThis = context;
for (const name of ["scripts/zip-store.js", "scripts/release-version.js", "scripts/offline-copy-files.js", "scripts/offline-copy.js"]) vm.runInContext(read(name).toString("utf8"), context, { filename: name });
const Copy = context.CitizenDataOfflineCopy;
const LIST = JSON.parse(JSON.stringify(context.CITIZENDATA_OFFLINE_COPY_FILES));
const attributeOf = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? null;
// Every script with a src and every stylesheet link, whatever the order of their attributes.
const resources = [...html.matchAll(/<script\b[^>]*>|<link\b[^>]*>/gu)].map(([tag]) => tag)
  .filter((tag) => tag.startsWith("<script") ? attributeOf(tag, "src") !== null : (attributeOf(tag, "rel") ?? "").split(/\s+/u).includes("stylesheet"))
  .map((tag) => ({ name: attributeOf(tag, tag.startsWith("<script") ? "src" : "href"), integrity: attributeOf(tag, "integrity") }));
const listIntegrity = resources.find(({ name }) => name === "scripts/offline-copy-files.js").integrity;
const pageVersion = /<meta name="citizendata-page-version" content="([^"]+)">/u.exec(html)[1];

test("each script and stylesheet of the dashboard carries the SHA-384 of its file, but the recovery script, loaded first", () => {
  assert.deepEqual(resources[0], { name: "scripts/integrity-recovery.js", integrity: null }, "the recovery script loads first, with no hash");
  assert.ok(html.indexOf("integrity-recovery.js") < html.indexOf('rel="stylesheet"'), "it loads before every stylesheet");
  for (const { name, integrity } of resources.slice(1)) assert.equal(integrity, sri(read(name)), name);
  assert.ok(resources.length > 30);
  assert.equal(pageVersion, sri(Buffer.from(html.replace(pageVersion, ""))), "the page's fingerprint is its own SHA-384 with the value left empty");
});

test("the offline copy lists every file of docs/ but the hosted site's own, each with its SHA-384", () => {
  const walk = (folder) => readdirSync(path.join(docs, folder), { withFileTypes: true }).flatMap((entry) => {
    const name = folder ? `${folder}/${entry.name}` : entry.name;
    return entry.isDirectory() ? walk(name) : [name];
  });
  const expected = walk("").filter((name) => !SITE_ONLY.includes(name)).sort();
  assert.deepEqual(LIST.map(([name]) => name), expected);
  for (const [name, integrity] of LIST) assert.equal(integrity, sri(read(name)), name);
});

const response = (bytes, status = 200) => ({ ok: status === 200, status, text: async () => Buffer.from(bytes).toString("utf8"), arrayBuffer: async () => Uint8Array.from(bytes).buffer });
function site({ index = html, staleOnce = new Set() } = {}) {
  const asked = [];
  const fetcher = async (address, options) => {
    asked.push([address, options.cache]);
    if (address === "index.html") return response(Buffer.from(index));
    if (staleOnce.delete(address)) throw new TypeError("Failed to find a valid digest in the 'integrity' attribute");
    return response(read(address));
  };
  return { asked, fetcher };
}
const files = LIST.slice(0, 5);

test("the copy holds index.html without integrity attributes and each checked file, under docs/", async () => {
  const { fetcher } = site();
  const result = await Copy.build({ listIntegrity, pageVersion, files, fetcher });
  assert.equal(result.fileName, `citizendata-dashboard-${RELEASE}.zip`);
  assert.equal(result.files, files.length + 2, "the listed files, index.html and the list itself");
  assert.ok(Buffer.from(result.archive).toString("latin1").includes("docs/scripts/offline-copy-files.js"));
  const archive = Buffer.from(result.archive).toString("latin1");
  for (const [name] of files) assert.ok(archive.includes(`docs/${name}`), name);
  assert.ok(archive.includes("docs/index.html"));
  assert.ok(!archive.includes(' integrity="sha384-'), "no integrity attribute is left in the copy's page");
  assert.equal(Copy.withoutIntegrity('<script src="a.js" integrity="sha384-x"></script>'), '<script src="a.js"></script>');
});

test("a file refused from the cache is asked for once more past it, and a site updated since the page loaded stops the copy", async () => {
  const stale = site({ staleOnce: new Set([files[1][0]]) });
  await Copy.build({ listIntegrity, pageVersion, files, fetcher: stale.fetcher });
  assert.deepEqual(stale.asked.filter(([address]) => address === files[1][0]).map(([, cache]) => cache), ["default", "reload"]);
  for (const index of [html.replace(listIntegrity, "sha384-other"), html.replace(pageVersion, "sha384-other")]) {
    await assert.rejects(Copy.build({ listIntegrity, pageVersion, files, fetcher: site({ index }).fetcher }), /OFFLINE_COPY_SITE_CHANGED/u, "a changed list, or a page changed alone");
  }
});
