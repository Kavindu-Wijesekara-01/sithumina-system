/**
 * electron-builder never copies a folder named node_modules into extraResources, but the
 * Admin server needs its own. Copied here, before the installer is made.
 */
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const from = path.join(__dirname, "..", "server", "node_modules");
  const to = path.join(context.appOutDir, "resources", "server", "node_modules");
  if (!fs.existsSync(from)) throw new Error("server/node_modules is missing. Run npm run build:app first.");
  fs.cpSync(from, to, { recursive: true });
};
