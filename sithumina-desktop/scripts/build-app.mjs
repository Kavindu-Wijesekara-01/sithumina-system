/**
 * Builds the Admin dashboard (from ../sithumina) as a self-contained server in ./server,
 * which the desktop app runs on this computer.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.resolve(here, "..", "sithumina");
const out = path.join(here, "server");

if (!existsSync(path.join(web, "node_modules"))) {
  console.error("Run `npm install` in the sithumina folder first.");
  process.exit(1);
}
if (!existsSync(path.join(web, ".env"))) {
  console.warn("No sithumina/.env found: the public Firebase settings must be there (NEXT_PUBLIC_FIREBASE_*).");
}

const run = spawnSync("npx", ["next", "build"], {
  cwd: web,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, SITHUMINA_DESKTOP: "1", NODE_ENV: "production" },
});
if (run.status !== 0) process.exit(run.status ?? 1);

const standalone = path.join(web, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("The build produced no standalone server (.next/standalone/server.js).");
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(standalone, out, { recursive: true });
cpSync(path.join(web, ".next", "static"), path.join(out, ".next", "static"), { recursive: true });
if (existsSync(path.join(web, "public"))) cpSync(path.join(web, "public"), path.join(out, "public"), { recursive: true });
rmSync(path.join(out, ".env"), { force: true });
console.log("Admin server ready in", out);
