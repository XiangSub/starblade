const { app, net, BrowserWindow, ipcMain, Menu, protocol, nativeImage, dialog, shell, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const ROOT_DIR = path.resolve(__dirname, "..");
// Lets a second copy run beside the installed one (update tests).
if (process.env.STARBLADE_USER_DATA) app.setPath("userData", path.resolve(process.env.STARBLADE_USER_DATA));
// 双显卡的电脑默认让省电的那块来画，打起来会掉帧。必须在 ready 之前设置。
app.commandLine.appendSwitch("force_high_performance_gpu");
const { createContent, gameFile } = require("./content.cjs");
const { createAppUpdater } = require("./app-update.cjs");
const { publicKey } = require("./update-key.cjs");
const testFeed = process.env.STARBLADE_UPDATE_FEED;
// 离线包（npm run build:win:offline）不联网：不查程序更新，也不查内容更新，新版本靠重新安装。
const { starbladeRevision = null, starbladeBuild = null, starbladeOffline: offline = false } = app.isPackaged ? require("../package.json") : {};
// Both updaters only accept what the embedded release key has signed, whichever feed it comes from.
const updateSource = {
  version: app.getVersion(),
  userData: app.getPath("userData"),
  request: (url, options) => net.fetch(url, options),
  key: publicKey,
  feed: /^(https:\/\/|http:\/\/127\.0\.0\.1:\d+\/)/.test(testFeed || "") ? testFeed.replace(/\/?$/, "/") : undefined,
};
const appUpdate = app.isPackaged && !offline ? createAppUpdater({
  ...updateSource, platform: process.platform, arch: process.arch, execPath: process.execPath,
}) : null;
const content = createContent({
  ...updateSource, bundled: ROOT_DIR, base: starbladeRevision, build: offline ? null : Number(starbladeBuild) || null,
});
const UPDATE_CHECK_MS = 30 * 60 * 1000;
let source = content.builtin;
// What the title screen may tell the player. The wording lives in the game (src/update-notice.js).
let updateState = {};
const MIME = {
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".webp": "image/webp",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

// Register custom app:// protocol so ES Modules, Web Audio, Canvas & PNG assets
// load cleanly inside app.asar on Windows/macOS with deterministic MIME types.
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;

function getStateFilePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function loadWindowState() {
  const fallback = { width: 1440, height: 860, maximized: false, fullScreen: false };
  try {
    const raw = fs.readFileSync(getStateFilePath(), "utf8");
    const st = JSON.parse(raw);
    const width = Math.max(1024, Math.min(3840, Number(st.width) || 1440));
    const height = Math.max(640, Math.min(2160, Number(st.height) || 860));
    const out = { width, height, maximized: !!st.maximized, fullScreen: !!st.fullScreen };
    if (typeof st.x === "number" && typeof st.y === "number") {
      // Ensure saved position is still inside an active display
      const visible = screen.getAllDisplays().some(d => {
        const b = d.workArea;
        return st.x >= b.x - 100 && st.x < b.x + b.width - 100 && st.y >= b.y - 40 && st.y < b.y + b.height - 80;
      });
      if (visible) { out.x = st.x; out.y = st.y; }
    }
    return out;
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isFull = win.isFullScreen();
    const isMax = win.isMaximized();
    const bounds = isMax || isFull ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(getStateFilePath(), JSON.stringify({
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      maximized: isMax, fullScreen: isFull,
    }, null, 2));
  } catch {}
}

function getScreenshotsDir() {
  const base = app.getPath("pictures") || app.getPath("userData");
  const dir = path.join(base, "STARBLADE");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// 只写在本机的 logs/graphics.json：玩家说卡的时候，看得出是哪块显卡、有没有真的用上。
async function recordGraphics() {
  try {
    const dir = path.join(app.getPath("userData"), "logs");
    await fs.promises.mkdir(dir, { recursive: true });
    const { gpuDevice } = await app.getGPUInfo("basic");
    const report = { time: new Date().toISOString(), version: app.getVersion(), features: app.getGPUFeatureStatus(), devices: gpuDevice };
    await fs.promises.writeFile(path.join(dir, "graphics.json"), JSON.stringify(report, null, 2));
  } catch (error) {
    console.warn("Graphics report:", error.message);
  }
}

function resolveAppIcon() {
  const candidates = [
    path.join(ROOT_DIR, "build", "icon.png"),
    path.join(ROOT_DIR, "build", "icon.ico"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function showUpdates(change) {
  updateState = { ...updateState, ...change };
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("starblade:update", updateState);
}

// Runs in the background and never touches a running fight: a new build waits until the player picks it.
async function checkUpdates() {
  const active = source;
  await Promise.all([
    content.check(active).then(ready => {
      if (ready && active === source) showUpdates({ next: { version: ready.version } });
    }).catch(error => console.warn("Content update:", error.message)),
    appUpdate?.check().then(result => {
      if (result) showUpdates({ app: result.version, failed: result.failed, blocked: ["translocated", "read-only"].includes(result.blocked) });
    }).catch(error => console.warn("App update:", error.message)),
  ]);
}

function createWindow() {
  const st = loadWindowState();
  mainWindow = new BrowserWindow({
    x: st.x,
    y: st.y,
    width: st.width,
    height: st.height,
    minWidth: 1024,
    minHeight: 640,
    title: "星刃裂渊 · STARBLADE",
    backgroundColor: "#06080e",
    autoHideMenuBar: true,
    show: false,
    icon: resolveAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    mainWindow.setMenuBarVisibility(false);
  }

  mainWindow.once("ready-to-show", () => {
    if (st.maximized) mainWindow.maximize();
    if (st.fullScreen) mainWindow.setFullScreen(true);
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on("close", () => saveWindowState(mainWindow));

  // Support F11 and Alt+Enter fullscreen toggle natively on Windows/macOS
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11" || (input.alt && input.key === "Enter")) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  mainWindow.webContents.on("context-menu", e => e.preventDefault());

  const win = mainWindow;
  const entry = "app://starblade/index.html";
  source = content.select();
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== entry) event.preventDefault();
  });
  win.webContents.on("did-finish-load", async () => {
    const active = source;
    if (active !== content.builtin) {
      const ready = await win.webContents.executeJavaScript("Boolean(window.__STARBLADE__)").catch(() => false);
      if (win.isDestroyed()) return;
      if (!ready) {
        source = content.reject(active);
        await win.loadURL(entry);
        return;
      }
    }
    showUpdates({ version: active.version, local: Boolean(active.local), next: null });
    checkUpdates();
  });
  win.loadURL(entry);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  protocol.handle("app", async request => {
    const url = new URL(request.url);
    let relPath;
    try { relPath = decodeURIComponent(url.pathname.slice(1)) || "index.html"; }
    catch { return new Response("Bad request", { status: 400 }); }
    if (url.host !== "starblade" || !gameFile(relPath)) {
      return new Response("Forbidden", { status: 403 });
    }
    const fullPath = path.join(source.root, relPath);
    try {
      const data = await fs.promises.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response("Not Found", { status: 404 });
    }
  });

  ipcMain.handle("starblade:toggle-fullscreen", () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle("starblade:set-title", (_ev, title) => {
    if (mainWindow && typeof title === "string" && title.length < 120) {
      mainWindow.setTitle(title);
    }
  });

  ipcMain.handle("starblade:screenshot", async () => {
    if (!mainWindow) return { ok: false };
    try {
      const img = await mainWindow.webContents.capturePage();
      const dir = getScreenshotsDir();
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const fileName = `STARBLADE-${stamp}.png`;
      const filePath = path.join(dir, fileName);
      await fs.promises.writeFile(filePath, img.toPNG());
      return { ok: true, fileName, filePath, dir };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle("starblade:open-screenshots", async () => {
    const dir = getScreenshotsDir();
    await shell.openPath(dir);
    return { ok: true, dir };
  });

  ipcMain.handle("starblade:export-save", async (_ev, jsonString) => {
    if (!mainWindow || typeof jsonString !== "string") return { ok: false };
    const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, "0")).join("-"); // 玩家当地的日期
    const res = await dialog.showSaveDialog(mainWindow, {
      title: "导出星刃裂渊存档备份",
      defaultPath: path.join(app.getPath("documents") || app.getPath("desktop"), `starblade-save-${day}.json`),
      filters: [{ name: "STARBLADE Save JSON", extensions: ["json"] }],
    });
    if (res.canceled || !res.filePath) return { ok: false };
    await fs.promises.writeFile(res.filePath, jsonString, "utf8");
    return { ok: true, filePath: res.filePath };
  });

  ipcMain.handle("starblade:import-save", async () => {
    if (!mainWindow) return { ok: false };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: "导入星刃裂渊存档备份",
      properties: ["openFile"],
      filters: [{ name: "STARBLADE Save JSON", extensions: ["json"] }],
    });
    if (res.canceled || !res.filePaths?.[0]) return { ok: false };
    const content = await fs.promises.readFile(res.filePaths[0], "utf8");
    return { ok: true, content, filePath: res.filePaths[0] };
  });

  ipcMain.handle("starblade:append-error-log", async (_ev, text) => {
    try {
      const dir = path.join(app.getPath("userData"), "logs");
      fs.mkdirSync(dir, { recursive: true });
      const filePath = path.join(dir, "runtime-errors.log");
      await fs.promises.appendFile(filePath, `${String(text || "")}\n\n`, "utf8");
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle("starblade:quit", () => {
    app.quit();
  });

  // The player accepted a downloaded build on the title screen: restart the game inside the same window.
  ipcMain.handle("starblade:apply-update", async () => {
    if (!mainWindow || !updateState.next) return false;
    source = content.select();
    await mainWindow.loadURL("app://starblade/index.html");
    return true;
  });

  createWindow();
  mainWindow.webContents.once("did-finish-load", recordGraphics);
  setInterval(checkUpdates, UPDATE_CHECK_MS);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("will-quit", () => {
  try { appUpdate?.install(); } catch (error) { console.warn("App install:", error.message); }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
