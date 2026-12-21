// Recovery from a refused file. The page names each script and stylesheet it loads with the SHA-384 of its bytes
// (Subresource Integrity), and the browser refuses a file that does not match: most often an older copy left in its
// cache after the site was updated. This file loads first and is the one file without a hash, so it runs even then.
// When a file was refused, it asks the server for a fresh copy of each such file, which replaces the browser's cached
// one, and reloads the page once. A second refusal in the same tab is not retried, so the page cannot reload in a
// loop. A copy opened from disk carries no hashes, so nothing is refused there.
(() => {
  "use strict";

  const RELOADED = "citizendata.integrityReload";
  const refused = new Set();

  globalThis.addEventListener("error", (event) => {
    const element = event.target;
    const script = element instanceof globalThis.HTMLScriptElement;
    if (!(script || element instanceof globalThis.HTMLLinkElement) || !element.integrity) return;
    refused.add(script ? element.src : element.href);
  }, true);

  globalThis.addEventListener("load", () => {
    let reloaded;
    try {
      reloaded = globalThis.sessionStorage.getItem(RELOADED);
      if (refused.size === 0) globalThis.sessionStorage.removeItem(RELOADED);
    } catch {
      // Without session storage the page is not reloaded: a loop could not be stopped.
      return;
    }
    if (refused.size === 0) return;
    if (reloaded) {
      globalThis.console.error(`Refused after a reload, the files do not match this page: ${[...refused].join(", ")}`);
      return;
    }
    globalThis.sessionStorage.setItem(RELOADED, "1");
    Promise.allSettled([...refused].map((address) => globalThis.fetch(address, { cache: "reload" }))).then(() => globalThis.location.reload());
  });
})();
