// The page this run opens from disk: the dashboard as Download Dash gives it, without integrity attributes.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { offlineDashboardCopy } from "../../support/offline-dashboard-copy.mjs";

export const dashboardPage = pathToFileURL(path.join(await offlineDashboardCopy("dashboard-page"), "index.html")).href;
