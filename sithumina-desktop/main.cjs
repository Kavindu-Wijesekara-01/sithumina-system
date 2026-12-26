/**
 * Sithumina Admin: the Admin dashboard as a Windows desktop app.
 *
 * It starts the dashboard's own server on this computer (127.0.0.1, a free port,
 * nothing reachable from the network) and shows it in a window. The server talks to the
 * Firebase database with a service account key that the user picks once; the key is
 * stored encrypted with Windows (DPAPI, through Electron's safeStorage) and handed only to
 * that server. The public website is a separate deployment and has no Admin in it.
 */
const { app, BrowserWindow, Menu, dialog, ipcMain, safeStorage, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const KEY_FILE = () => path.join(app.getPath("userData"), "firebase-key.bin");
/** The database this app belongs to. A key from any other project cannot open it. */
const PROJECT_ID = "sithumina-transport-f7759";
const LOG_FILE = () => path.join(app.getPath("userData"), "server.log");

let server = null;
let origin = "";
let win = null;
let quitting = false;
let starting = false; // between the setup window closing and the dashboard opening

/* -------------------------------------------------------------- Firebase key */

const usingEmulator = () => Boolean(process.env.FIRESTORE_EMULATOR_HOST);

function readKey() {
  try {
    if (!fs.existsSync(KEY_FILE())) return null;
    return safeStorage.decryptString(fs.readFileSync(KEY_FILE()));
  } catch {
    return null;
  }
}

/** The text of a service account key file, if it is one. */
function parseKey(text) {
  let key;
  try {
    key = JSON.parse(text);
  } catch {
    return { error: "That file is not a JSON key file." };
  }
  if (key.type !== "service_account" || !key.private_key || !key.client_email || !key.project_id) {
    return { error: "That is not a Firebase service account key. Download one from Firebase: Project settings, Service accounts, Generate new private key." };
  }
  if (key.project_id !== PROJECT_ID) {
    return { error: `That key belongs to another Firebase project (${key.project_id}). Choose the key for ${PROJECT_ID}.` };
  }
  return { key };
}

async function chooseKey(parent) {
  const picked = await dialog.showOpenDialog(parent, {
    title: "Choose the Firebase service account key",
    properties: ["openFile"],
    filters: [{ name: "JSON key file", extensions: ["json"] }],
  });
  if (picked.canceled || !picked.filePaths[0]) return { cancelled: true };
  const { key, error } = parseKey(fs.readFileSync(picked.filePaths[0], "utf8"));
  if (error) return { error };
  if (!safeStorage.isEncryptionAvailable()) {
    return { error: "This computer cannot encrypt the key, so it was not saved." };
  }
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(KEY_FILE(), safeStorage.encryptString(JSON.stringify(key)));
  return { ok: true };
}

/* ------------------------------------------------------------------- Server */

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

const ping = (url) =>
  new Promise((resolve) => {
    http
      .get(url, (res) => {
        res.resume();
        resolve(res.statusCode > 0 && res.statusCode < 500);
      })
      .on("error", () => resolve(false));
  });

function appFolder() {
  // Packaged: resources/server. Developing: ./server (built by npm run build:app)
  const packed = path.join(process.resourcesPath || "", "server");
  return app.isPackaged ? packed : path.join(__dirname, "server");
}

async function startServer(keyJson) {
  const folder = appFolder();
  const entry = path.join(folder, "server.js");
  if (!fs.existsSync(entry)) throw new Error(`The Admin server is missing (${entry}). Run npm run build:app first.`);

  const port = Number(process.env.SITHUMINA_ADMIN_PORT) || (await freePort());
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
    NODE_ENV: "production",
    SITHUMINA_DESKTOP: "1",
    HOSTNAME: "127.0.0.1",
    PORT: String(port),
  };
  if (keyJson) env.FIREBASE_SERVICE_ACCOUNT = keyJson;

  const log = fs.createWriteStream(LOG_FILE(), { flags: "a" });
  server = spawn(process.execPath, [entry], { cwd: folder, env, windowsHide: true });
  server.stdout.pipe(log);
  server.stderr.pipe(log);
  server.on("exit", (code) => {
    server = null;
    if (!quitting) {
      dialog.showErrorBox("Sithumina Admin stopped", `The Admin server stopped (code ${code}). Details: ${LOG_FILE()}`);
      app.quit();
    }
  });

  origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    if (await ping(`${origin}/admin`)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`The Admin server did not start. Details: ${LOG_FILE()}`);
}

function stopServer() {
  quitting = true;
  if (server) server.kill();
  server = null;
}

/* ------------------------------------------------------------------- Windows */

function showSetup() {
  const setup = new BrowserWindow({
    width: 560,
    height: 360,
    resizable: false,
    autoHideMenuBar: true,
    title: "Sithumina Admin setup",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  setup.loadFile(path.join(__dirname, "setup.html"));
  return setup;
}

function showDashboard() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: "Sithumina Admin",
    backgroundColor: "#F7F5EE",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once("ready-to-show", () => win.show());
  // The window shows only the Admin server; every other address opens in the browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|tel|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(origin)) {
      event.preventDefault();
      if (/^(https?|tel|mailto):/i.test(url)) shell.openExternal(url);
    }
  });
  win.loadURL(`${origin}/admin`);
  return win;
}

async function launch() {
  let keyJson = null;
  if (!usingEmulator()) {
    keyJson = readKey();
    if (!keyJson) {
      const setup = showSetup();
      await new Promise((resolve) => {
        ipcMain.removeHandler("setup:choose-key");
        ipcMain.handle("setup:choose-key", async () => {
          const result = await chooseKey(setup);
          if (result.ok) {
            keyJson = readKey();
            resolve();
          }
          return result;
        });
        setup.on("closed", () => {
          if (!keyJson) app.quit();
        });
      });
      starting = true;
      for (const w of BrowserWindow.getAllWindows()) w.close();
    }
  }
  try {
    await startServer(keyJson);
  } catch (e) {
    dialog.showErrorBox("Sithumina Admin could not start", String(e.message || e));
    app.quit();
    return;
  }
  showDashboard();
  starting = false;
}

function menu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Admin",
        submenu: [
          { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => win && win.webContents.reload() },
          {
            label: "Change Firebase key...",
            click: async () => {
              const result = await chooseKey(win);
              if (result.ok) {
                dialog.showMessageBox({ message: "The key was saved. Sithumina Admin will restart.", buttons: ["OK"] });
                app.relaunch();
                app.quit();
              } else if (result.error) dialog.showErrorBox("Key not saved", result.error);
            },
          },
          { label: "Open log folder", click: () => shell.showItemInFolder(LOG_FILE()) },
          { type: "separator" },
          { role: "quit" },
        ],
      },
      { label: "View", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { role: "togglefullscreen" }] },
    ])
  );
}

ipcMain.handle("setup:quit", () => app.quit());

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    menu();
    launch();
  });
  app.on("before-quit", stopServer);
  app.on("window-all-closed", () => {
    if (!starting) app.quit();
  });
}
