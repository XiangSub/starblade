// Windows end-to-end update test. Runs on a GitHub Actions Windows runner:
// builds an old and a new installer signed with a throwaway key, installs the
// old one silently, lets it download the new one from a local feed, closes it
// normally and checks that the installed copy became the new version.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const asar = require("@electron/asar");
const root = path.resolve(import.meta.dirname, "..");
const tmp = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "starblade-win-"));
const env = { ...process.env, STARBLADE_SIGNING_KEY: path.join(tmp, "key.pem") };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const node = (...args) => execFileSync(process.execPath, args, { cwd: root, env, stdio: "inherit" });
const OLD = "2.0.1", NEW = "2.0.2";

async function until(what, test, seconds) {
  for (let i = 0; i < seconds * 2; i++) { if (await test()) return; await sleep(500); }
  throw Error("Timed out: " + what);
}

function findExe() {
  const base = path.join(process.env.LOCALAPPDATA, "Programs");
  for (const dir of fs.existsSync(base) ? fs.readdirSync(base) : []) {
    const exe = path.join(base, dir, "STARBLADE.exe");
    if (fs.existsSync(exe)) return exe;
  }
}

function installedVersion(exe) {
  try { return JSON.parse(asar.extractFile(path.join(path.dirname(exe), "resources/app.asar"), "package.json")).version; }
  catch { return null; }
}

// Throwaway key: the real release key never leaves the developer machine.
fs.copyFileSync(path.join(root, "electron/update-key.cjs"), path.join(tmp, "update-key.cjs"));
try {
  node("scripts/release.mjs", "--init-key");
  node("scripts/release.mjs", "--win", "--version", OLD);
  const setup = path.join(tmp, "old-setup.exe");
  fs.copyFileSync(path.join(root, "dist/release/v" + OLD, `STARBLADE-Setup-${OLD}-win-x64.exe`), setup);
  node("scripts/release.mjs", "--win", "--version", NEW);
  const feedDir = path.join(root, "dist/release/v" + NEW);

  // 玩家自己选的位置：装到那里，更新之后也必须还在那里
  const chosen = path.join(tmp, "MyGames", "STARBLADE");
  execFileSync(setup, ["/S", "/D=" + chosen], { stdio: "inherit", windowsVerbatimArguments: true });
  const exe = path.join(chosen, "STARBLADE.exe");
  if (!fs.existsSync(exe)) throw Error("Installer ignored the chosen folder " + chosen);
  if (findExe()) throw Error("Installer also wrote to the default folder");
  console.log("Installed", exe, installedVersion(exe));
  if (installedVersion(exe) !== OLD) throw Error("Old version not installed");

  const server = http.createServer((req, res) => {
    const file = path.join(feedDir, path.basename(decodeURIComponent(req.url)));
    console.log("feed", req.url);
    if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Length": fs.statSync(file).size });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const data = path.join(tmp, "data");
  const appEnv = { ...process.env, STARBLADE_USER_DATA: data, STARBLADE_UPDATE_FEED: `http://127.0.0.1:${server.address().port}/` };
  const pending = path.join(data, "app-update/pending.json");

  let app = spawn(exe, [], { env: appEnv, stdio: "ignore" });
  let exited = false;
  app.on("exit", () => { exited = true; });
  await until("download", () => fs.existsSync(pending), 180);
  console.log("Downloaded", fs.readFileSync(pending, "utf8"));
  await sleep(2000);
  // Normal close (WM_CLOSE), so will-quit runs and starts the installer.
  execFileSync("taskkill", ["/PID", String(app.pid)], { stdio: "inherit" });
  await until("app exit", () => exited, 30);
  await until("new version installed", () => installedVersion(exe) === NEW, 180);
  console.log("Installed version is now", installedVersion(exe));
  if (findExe()) throw Error("Update moved the game back to the default folder");

  app = spawn(exe, [], { env: appEnv, stdio: "ignore" });
  await until("cleanup on next start", () => !fs.existsSync(pending), 60);
  execFileSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "inherit" });
  const log = path.join(data, "app-update/install.log"); // 只供排查，静默安装时可能没有
  console.log(fs.existsSync(log) ? fs.readFileSync(log, "utf8") || "(empty install log)" : "(no install log)");
  server.close();
  console.log("Windows update test passed");
} finally {
  fs.copyFileSync(path.join(tmp, "update-key.cjs"), path.join(root, "electron/update-key.cjs"));
}
