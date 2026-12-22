// Recovery from a refused file. The page names each script and stylesheet it loads with the SHA-384 of its bytes
// (Subresource Integrity), and the browser refuses a file that does not match: most often an older copy left in its
// cache after the site was updated. This file loads first and is the one file without a hash, so it runs even then.
// When a file was refused, it asks the server for a fresh copy of each such file, which replaces the browser's cached
// one, and reloads the page once. The attempt is recorded with the page's version: the same page refused again within
// ten minutes is not retried, so the page cannot reload in a loop, while a newer page, or the same one once the
// site's ten-minute cache (GitHub Pages and Cloudflare) has passed, gets one attempt of its own. A copy opened from
// disk carries no hashes.
(() => {
  "use strict";

  const RELOADED = "citizendata.integrityReload";
  const RETRY_AFTER_MS = 10 * 60 * 1000;
  const page = globalThis.document.querySelector('meta[name="citizendata-page-version"]')?.content ?? "";
  const refused = new Set();

  globalThis.addEventListener("error", (event) => {
    const element = event.target;
    const script = element instanceof globalThis.HTMLScriptElement;
    if (!(script || element instanceof globalThis.HTMLLinkElement) || !element.integrity) return;
    refused.add(script ? element.src : element.href);
  }, true);

  globalThis.addEventListener("load", () => {
    let attempt;
    try {
      if (refused.size === 0) {
        globalThis.sessionStorage.removeItem(RELOADED);
        return;
      }
      attempt = JSON.parse(globalThis.sessionStorage.getItem(RELOADED) ?? "null");
    } catch {
      // Without session storage the page is not reloaded: a loop could not be stopped.
      return;
    }
    if (attempt?.page === page && Date.now() - attempt.at < RETRY_AFTER_MS) {
      globalThis.console.error(`Refused after a reload, the files do not match this page: ${[...refused].join(", ")}`);
      return;
    }
    globalThis.sessionStorage.setItem(RELOADED, JSON.stringify({ page, at: Date.now() }));
    Promise.allSettled([...refused].map((address) => globalThis.fetch(address, { cache: "reload" }))).then(() => globalThis.location.reload());
  });
})();
