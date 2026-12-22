// The offline copy (Download Dash): a ZIP of this dashboard to open from disk. Each file is fetched from the site
// and checked against the SHA-384 listed in scripts/offline-copy-files.js, so the copy holds exactly the files this
// page was built with. index.html holds the hash of that list, so it is fetched apart: it must carry this page's own
// fingerprint (citizendata-page-version) and name the same list, or the site changed after this page was opened. Its integrity attributes are taken out: a page opened from disk cannot check them, and Chrome refuses
// every file that carries one there. The files sit under docs/, where the extension looks for a local copy.
(function initializeCitizenDataOfflineCopy(root, factory) {
  "use strict";

  const api = factory(root);
  root.CitizenDataOfflineCopy = api;
  if (typeof module === "object" && module?.exports) module.exports = api;
})(globalThis, function createCitizenDataOfflineCopy(root) {
  "use strict";

  const attributeOf = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? null;
  const listIntegrityIn = (html) => attributeOf([...html.matchAll(/<script\b[^>]*>/gu)].map(([tag]) => tag).find((tag) => attributeOf(tag, "src") === "scripts/offline-copy-files.js") ?? "", "integrity");
  const pageVersionIn = (html) => /<meta name="citizendata-page-version" content="([^"]*)">/u.exec(html)?.[1] ?? null;
  const LANES = 6;

  function requireApi(name, value) {
    if (!value) throw new Error(`${name} is unavailable.`);
    return value;
  }

  function fileName() {
    const version = root.CITIZENDATA_RELEASE_VERSION;
    if (typeof version !== "string" || !version) throw new Error("release-version.js must load before offline-copy.js is asked for a file name.");
    return `citizendata-dashboard-${version}.zip`;
  }

  function withoutIntegrity(html) {
    return html.replace(/ integrity="[^"]*"/gu, "");
  }

  // A file whose cached copy does not match is asked for once more, past the browser's cache.
  async function verifiedBytes(fetcher, address, integrity) {
    const read = async (cache) => {
      const response = await fetcher(address, { integrity, cache });
      if (!response.ok) throw new Error(`${address} answered HTTP ${response.status}.`);
      return new Uint8Array(await response.arrayBuffer());
    };
    try {
      return await read("default");
    } catch {
      return read("reload");
    }
  }

  async function build({ listIntegrity, pageVersion, files = root.CITIZENDATA_OFFLINE_COPY_FILES, fetcher = root.fetch?.bind(root), zip = root.CitizenDataZip } = {}) {
    requireApi("The offline copy file list", Array.isArray(files) && files.length ? files : null);
    requireApi("Fetch", fetcher);
    requireApi("ZIP writer", zip);
    if (typeof listIntegrity !== "string" || !listIntegrity) throw new TypeError("The page's own hash of the file list is required.");
    if (typeof pageVersion !== "string" || !pageVersion) throw new TypeError("The page's own version is required.");
    const index = await fetcher("index.html", { cache: "no-cache" });
    if (!index.ok) throw new Error(`index.html answered HTTP ${index.status}.`);
    const html = await index.text();
    if (pageVersionIn(html) !== pageVersion || listIntegrityIn(html) !== listIntegrity) throw new Error("OFFLINE_COPY_SITE_CHANGED");
    const entries = [{ name: "docs/index.html", bytes: new TextEncoder().encode(withoutIntegrity(html)) }];
    // The list cannot name itself; the page holds its hash.
    const all = [...files, ["scripts/offline-copy-files.js", listIntegrity]];
    let next = 0;
    const lane = async () => {
      while (next < all.length) {
        const [relativePath, integrity] = all[next++];
        entries.push({ name: `docs/${relativePath}`, bytes: await verifiedBytes(fetcher, relativePath, integrity) });
      }
    };
    await Promise.all(Array.from({ length: Math.min(LANES, all.length) }, lane));
    return Object.freeze({ fileName: fileName(), archive: zip.build(entries), files: entries.length });
  }

  function download(result, options = {}) {
    const documentValue = options.documentValue ?? root.document;
    const urlApi = options.urlApi ?? root.URL;
    const url = urlApi.createObjectURL(new Blob([result.archive], { type: "application/zip" }));
    const anchor = documentValue.createElement("a");
    anchor.href = url;
    anchor.download = result.fileName;
    anchor.hidden = true;
    documentValue.body.append(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
      (options.schedule ?? root.setTimeout)(() => urlApi.revokeObjectURL(url), 30000);
    }
  }

  return Object.freeze({ build, download, fileName, withoutIntegrity });
});
