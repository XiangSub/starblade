// Windows Electron desktop smoke test (for GitHub Actions windows-latest).
// Verifies the unpacked STARBLADE.exe package, launches it cleanly with isolated userData,
// confirms the window opens and closes cleanly (persisting window-state.json), and checks 0 runtime errors.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const asar = require("@electron/asar");
const root = path.resolve(import.meta.dirname, "..");
const unpackedDir = path.join(root, "dist", "win-unpacked");
const exePath = path.join(unpackedDir, "STARBLADE.exe");
const asarPath = path.join(unpackedDir, "resources", "app.asar");
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

assert.ok(fs.existsSync(exePath), `Missing packaged executable: ${exePath}`);
assert.ok(fs.existsSync(asarPath), `Missing app.asar: ${asarPath}`);

const bundledPkg = JSON.parse(asar.extractFile(asarPath, "package.json").toString("utf8"));
assert.equal(bundledPkg.name, rootPkg.name, "Bundled package name mismatch");
assert.equal(bundledPkg.version, rootPkg.version, "Bundled package version mismatch");
console.log(`Packaged Windows app verified: ${bundledPkg.productName} v${bundledPkg.version} (rev ${(bundledPkg.starbladeRevision || "none").slice(0, 7)})`);

const tmpUserData = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "starblade-win-smoke-"));
const stateFile = path.join(tmpUserData, "window-state.json");
const errorLog = path.join(tmpUserData, "logs", "runtime-errors.log");
const sleep = ms => new Promise(r => setTimeout(r, ms));

let child = null;
let exited = false;
let exitCode = null;
try {
  child = spawn(exePath, [], {
    cwd: unpackedDir,
    env: { ...process.env, STARBLADE_USER_DATA: tmpUserData },
    stdio: "ignore",
  });
  child.on("exit", code => {
    exited = true;
    exitCode = code;
  });

  // Stay alive for 10s so BrowserWindow finishes ready-to-show and page boot.
  for (let i = 0; i < 20; i++) {
    if (exited) throw new Error(`STARBLADE.exe exited prematurely during startup (code ${exitCode})`);
    await sleep(500);
  }

  // Send graceful WM_CLOSE so mainWindow.on("close") writes window-state.json.
  execFileSync("taskkill", ["/PID", String(child.pid)], { stdio: "inherit" });
  for (let i = 0; i < 40 && !exited; i++) await sleep(500);
  assert.ok(exited, "STARBLADE.exe did not exit cleanly after WM_CLOSE");

  assert.ok(fs.existsSync(stateFile), "window-state.json was not written — BrowserWindow may not have opened cleanly");
  const st = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  assert.ok(Number(st.width) >= 1024 && Number(st.height) >= 640, `Unexpected window-state: ${JSON.stringify(st)}`);

  if (fs.existsSync(errorLog)) {
    const text = fs.readFileSync(errorLog, "utf8").trim();
    assert.equal(text, "", `Unexpected runtime-errors.log:\n${text}`);
  }
  console.log(`Windows desktop launch smoke PASSED (window ${st.width}x${st.height}, exit ${exitCode}, 0 runtime errors)`);
} finally {
  if (child && !exited) {
    try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
  }
  if (process.env.WIN_SMOKE_LOG_DIR && fs.existsSync(tmpUserData)) {
    fs.mkdirSync(process.env.WIN_SMOKE_LOG_DIR, { recursive: true });
    for (const rel of ["window-state.json", "logs/runtime-errors.log"]) {
      const src = path.join(tmpUserData, rel);
      if (fs.existsSync(src)) {
        const dest = path.join(process.env.WIN_SMOKE_LOG_DIR, path.basename(rel));
        fs.copyFileSync(src, dest);
      }
    }
  }
  try { fs.rmSync(tmpUserData, { recursive: true, force: true }); } catch {}
}
