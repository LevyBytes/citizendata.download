// The release this tree builds: the "version" of manifests/chrome.json, the one place the release number is written.
// Tests read it here instead of writing the number out, so a release changes no test.
import { readFileSync } from "node:fs";

export const RELEASE = JSON.parse(readFileSync(new URL("../../manifests/chrome.json", import.meta.url), "utf8")).version;
