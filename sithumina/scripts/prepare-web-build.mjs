/**
 * The public website is built without the Admin dashboard: Admin is a desktop app.
 *
 * Runs before `next build`. On Vercel (or with PRUNE_ADMIN=1) it deletes the Admin
 * pages from the build checkout, so none of that code is compiled or deployed.
 * Anywhere else (a developer's machine, the desktop build) it changes nothing, so
 * it can never remove files from a working copy by accident.
 */
import { rmSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prune = process.env.VERCEL === "1" || process.env.PRUNE_ADMIN === "1";
const desktop = process.env.SITHUMINA_DESKTOP === "1";

if (desktop || !prune) {
  console.log(`Admin pages kept (${desktop ? "desktop build" : "not a website build"}).`);
} else {
  const admin = path.join(root, process.env.PRUNE_ROOT_SRC || "src", "app", "admin");
  if (existsSync(admin)) rmSync(admin, { recursive: true, force: true });
  console.log("Website build: Admin pages removed. Admin runs in the desktop app only.");
}
