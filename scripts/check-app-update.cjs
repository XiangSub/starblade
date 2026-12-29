const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync, spawn } = require("node:child_process");
const { test } = require("node:test");
const { createAppUpdater, manifestName, newer } = require("../electron/app-update.cjs");
const { appId } = require("../electron/feed.cjs");

const feed = "https://feed.test/";
const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
const key = publicKey.export({ type: "spki", format: "pem" });

function release(files, { version, platform = "darwin", arch = "arm64", data, signer = privateKey, file }) {
  file ||= "STARBLADE-" + version + (platform === "darwin" ? "-mac-arm64.zip" : "-win-x64.exe");
  const manifest = Buffer.from(JSON.stringify({ app: appId, platform, arch, version, file, size: data.length,
    sha512: crypto.createHash("sha512").update(data).digest("base64") }));
  const name = "updates/" + manifestName(platform, arch);
  files.clear();
  files.set(name, manifest);
  files.set(name + ".sig", crypto.sign(null, manifest, signer).toString("base64"));
  files.set("dl/" + file, data);
}

function setup(t, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-app-update-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const app = path.join(root, "apps/STARBLADE.app");
  fs.mkdirSync(path.join(app, "Contents/MacOS"), { recursive: true });
  const files = new Map(), log = [];
  const request = async (url, { headers = {} } = {}) => {
    log.push(url);
    assert.ok(url.startsWith(feed));
    const body = files.get(url.slice(feed.length));
    if (body === undefined) return new Response("", { status: 404 });
    if (!headers.Range) return new Response(body);
    log.push(headers.Range);
    return new Response(body.subarray(Number(/^bytes=(\d+)-$/.exec(headers.Range)[1])), { status: 206 });
  };
  const config = { version: "2.61.0", platform: "darwin", arch: "arm64", key, feed, request,
    execPath: path.join(app, "Contents/MacOS/STARBLADE"), userData: path.join(root, "data"), ...extra };
  return { root, app, files, log, config };
}

test("Versions compare numerically", () => {
  assert.ok(newer("2.61.10", "2.61.9"));
  assert.ok(newer("3.0.0", "2.99.99"));
  assert.ok(!newer("2.61.0", "2.61.0"));
  assert.ok(!newer("2.60.9", "2.61.0"));
});

test("Signed newer build is downloaded once and kept for quit", async t => {
  const { files, log, config } = setup(t);
  const data = crypto.randomBytes(300000);
  release(files, { version: "2.62.0", data });
  const updater = createAppUpdater(config);
  assert.deepEqual(await updater.check(), { version: "2.62.0" });
  assert.equal(fs.readFileSync(updater.pending.path).equals(data), true);
  const downloads = log.filter(u => u.endsWith(".zip")).length;
  fs.rmSync(updater.pending.path);
  assert.deepEqual(await updater.check(), { version: "2.62.0" }, "A later check in the same session does not read the file again");
  assert.equal(log.filter(u => u.endsWith(".zip")).length, downloads);
  fs.writeFileSync(updater.pending.path, data);
  assert.deepEqual(await createAppUpdater(config).check(), { version: "2.62.0" });
  assert.equal(log.filter(u => u.endsWith(".zip")).length, downloads, "Verified download is reused");
  // After the update is installed, the leftovers disappear.
  assert.equal(await createAppUpdater({ ...config, version: "2.62.0" }).check(), null);
  assert.equal(fs.existsSync(path.join(config.userData, "app-update")), false);
});

test("Missing, older, foreign, forged and corrupted releases are refused", async t => {
  const { files, config } = setup(t);
  const data = crypto.randomBytes(1000);
  assert.equal(await createAppUpdater(config).check(), null, "No release yet");
  release(files, { version: "2.60.0", data });
  assert.equal(await createAppUpdater(config).check(), null, "Older release");
  release(files, { version: "2.62.0", data, arch: "x64" });
  assert.equal(await createAppUpdater(config).check(), null, "Other architecture has another manifest");
  release(files, { version: "2.62.0", data, signer: crypto.generateKeyPairSync("ed25519").privateKey });
  await assert.rejects(createAppUpdater(config).check(), /Bad update signature/);
  release(files, { version: "2.62.0", data, file: "../evil.zip" });
  await assert.rejects(createAppUpdater(config).check(), /Invalid update manifest/);
  release(files, { version: "2.62.0", data });
  files.set("dl/STARBLADE-2.62.0-mac-arm64.zip", crypto.randomBytes(1000));
  const updater = createAppUpdater(config);
  await assert.rejects(updater.check(), /hash mismatch/);
  assert.equal(updater.pending, null);
  assert.equal(updater.install(), false);
  assert.deepEqual(fs.readdirSync(path.join(config.userData, "app-update")), []);
});

test("Quitting halfway through a download continues where it stopped", async t => {
  const { files, log, config } = setup(t);
  const data = crypto.randomBytes(300000);
  release(files, { version: "2.62.0", data });
  // The connection dies after 100000 bytes, as if the player had quit the game.
  const cut = async (url, options) => {
    const response = await config.request(url, options);
    if (!url.endsWith(".zip")) return response;
    let sent = false;
    return new Response(new ReadableStream({ pull(c) {
      if (sent) return c.error(Error("connection lost"));
      sent = true; c.enqueue(data.subarray(0, 100000));
    } }));
  };
  await assert.rejects(createAppUpdater({ ...config, request: cut }).check(), /connection lost/);
  const updater = createAppUpdater(config);
  assert.deepEqual(await updater.check(), { version: "2.62.0" });
  assert.ok(log.includes("bytes=100000-"), "Only the rest is requested");
  assert.ok(fs.readFileSync(updater.pending.path).equals(data));
});

test("A complete download is not fetched twice when the scanner blocked its last step", async t => {
  const { files, log, config } = setup(t);
  const data = crypto.randomBytes(5000);
  release(files, { version: "2.62.0", data });
  const dir = path.join(config.userData, "app-update");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "STARBLADE-2.62.0-mac-arm64.zip.part"), data);
  const updater = createAppUpdater(config);
  assert.deepEqual(await updater.check(), { version: "2.62.0" });
  assert.equal(log.some(u => u.endsWith(".zip")), false);
  assert.ok(fs.readFileSync(updater.pending.path).equals(data));
});

test("A newer release that fails to download leaves the waiting one installable", async t => {
  const { files, config } = setup(t);
  release(files, { version: "2.62.0", data: crypto.randomBytes(5000) });
  const updater = createAppUpdater(config);
  await updater.check();
  const waiting = updater.pending.path;
  release(files, { version: "2.63.0", data: crypto.randomBytes(5000) });
  files.set("dl/STARBLADE-2.63.0-mac-arm64.zip", crypto.randomBytes(5000));
  await assert.rejects(updater.check(), /hash mismatch/);
  assert.equal(updater.pending.version, "2.62.0");
  assert.ok(fs.existsSync(waiting));
  release(files, { version: "2.64.0", data: crypto.randomBytes(5000) });
  assert.deepEqual(await updater.check(), { version: "2.64.0" });
  assert.equal(fs.existsSync(waiting), false, "Replaced downloads do not pile up");
  fs.rmSync(updater.pending.path); // removed by a virus scanner
  assert.equal(updater.install(), false, "Nothing to start, nothing to crash");
});

test("A half download that no longer fits is thrown away", async t => {
  const { files, config } = setup(t);
  const data = crypto.randomBytes(5000);
  release(files, { version: "2.62.0", data });
  const dir = path.join(config.userData, "app-update"), part = path.join(dir, "STARBLADE-2.62.0-mac-arm64.zip.part");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(part, crypto.randomBytes(2000)); // same name, different build
  await assert.rejects(createAppUpdater(config).check(), /hash mismatch/);
  assert.equal(fs.existsSync(part), false);
  assert.deepEqual(await createAppUpdater(config).check(), { version: "2.62.0" });
  fs.rmSync(dir, { recursive: true });
  fs.mkdirSync(dir);
  fs.writeFileSync(part, crypto.randomBytes(9000)); // longer than the real file
  assert.deepEqual(await createAppUpdater(config).check(), { version: "2.62.0" });
});

test("A full or read-only disk fails the check, not the game", { skip: process.platform === "win32" }, async t => {
  const { files, config } = setup(t);
  release(files, { version: "2.62.0", data: crypto.randomBytes(300000) });
  const dir = path.join(config.userData, "app-update");
  fs.mkdirSync(dir, { recursive: true });
  fs.chmodSync(dir, 0o500);
  try {
    await assert.rejects(createAppUpdater(config).check(), /EACCES/);
    // The error arrives while the download is waiting for the network.
    const slow = async (url, options) => {
      const response = await config.request(url, options);
      if (!url.endsWith(".zip")) return response;
      const data = Buffer.from(await response.arrayBuffer()), chunks = [data.subarray(0, 100000), data.subarray(100000, 200000), data.subarray(200000)];
      return new Response(new ReadableStream({ async pull(c) { await new Promise(r => setTimeout(r, 30)); const next = chunks.shift(); if (next) c.enqueue(next); else c.close(); } }));
    };
    const hung = new Promise(resolve => setTimeout(resolve, 3000, "hung").unref());
    await assert.rejects(Promise.race([createAppUpdater({ ...config, request: slow }).check(), hung]), /EACCES/);
  } finally {
    fs.chmodSync(dir, 0o700); // or the temporary folder cannot be removed
  }
});

test("Mac copies outside a writable folder are left alone", async t => {
  const { app, files, config } = setup(t, {});
  release(files, { version: "2.62.0", data: Buffer.from("x") });
  const moved = path.join(path.dirname(app), "AppTranslocation", "STARBLADE.app/Contents/MacOS/STARBLADE");
  assert.deepEqual(await createAppUpdater({ ...config, execPath: moved }).check(), { blocked: "translocated" });
  assert.deepEqual(await createAppUpdater({ ...config, platform: "linux" }).check(), { blocked: "unsupported" });
});

test("Installations that keep failing are reported instead of retried forever", async t => {
  const { files, config } = setup(t);
  release(files, { version: "2.62.0", data: crypto.randomBytes(1000) });
  const dir = path.join(config.userData, "app-update");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "pending.json"), JSON.stringify({ version: "2.62.0", attempts: 3 }));
  assert.deepEqual(await createAppUpdater(config).check(), { failed: "2.62.0" });
});

test("Mac installer that cannot unpack leaves the installed app alone", { skip: process.platform !== "darwin" }, async t => {
  const { app, files, config } = setup(t);
  fs.writeFileSync(path.join(app, "Contents/MacOS/STARBLADE"), "the installed game");
  release(files, { version: "2.62.0", data: crypto.randomBytes(5000) }); // signed, but not a zip
  const running = spawn("sleep", ["0.2"]);
  const updater = createAppUpdater({ ...config, pid: running.pid });
  await updater.check();
  assert.equal(updater.install(), true);
  const logFile = path.join(config.userData, "app-update/install.log");
  const finished = () => /unpack failed/.test(fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8") : "");
  for (let i = 0; i < 100 && !finished(); i++) await new Promise(r => setTimeout(r, 100));
  assert.ok(finished(), fs.readFileSync(logFile, "utf8"));
  assert.equal(fs.readFileSync(path.join(app, "Contents/MacOS/STARBLADE"), "utf8"), "the installed game");
  const beside = () => fs.readdirSync(path.dirname(app)).filter(name => name !== "STARBLADE.app");
  for (let i = 0; i < 50 && beside().length; i++) await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(beside(), [], "Nothing left next to the app");
});

test("Mac installer swaps the bundle after the app exits", { skip: process.platform !== "darwin" }, async t => {
  const { root, app, files, config } = setup(t);
  const make = (dir, marker) => {
    const bundle = path.join(dir, "STARBLADE.app");
    fs.mkdirSync(path.join(bundle, "Contents/MacOS"), { recursive: true });
    fs.mkdirSync(path.join(bundle, "Contents/Resources"), { recursive: true });
    fs.copyFileSync("/usr/bin/true", path.join(bundle, "Contents/MacOS/STARBLADE"));
    fs.writeFileSync(path.join(bundle, "Contents/Resources/version"), marker);
    fs.writeFileSync(path.join(bundle, "Contents/Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>STARBLADE</string>
<key>CFBundleIdentifier</key><string>com.starblade.game</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`);
    execFileSync("codesign", ["--force", "--deep", "-s", "-", bundle]);
    return bundle;
  };
  fs.rmSync(app, { recursive: true });
  make(path.dirname(app), "old");
  const next = make(path.join(root, "build"), "new");
  const zip = path.join(root, "next.zip");
  execFileSync("ditto", ["-c", "-k", "--keepParent", next, zip]);
  release(files, { version: "2.62.0", data: fs.readFileSync(zip) });

  const running = spawn("sleep", ["0.5"]);
  const updater = createAppUpdater({ ...config, pid: running.pid });
  assert.deepEqual(await updater.check(), { version: "2.62.0" });
  assert.equal(updater.install(), true);
  assert.equal(updater.install(), false, "Only one installer per run");
  const versionFile = path.join(app, "Contents/Resources/version");
  // 换包时旧的刚搬走、新的还没就位，这几毫秒里读不到文件是正常的
  const installed = () => fs.existsSync(versionFile) && fs.readFileSync(versionFile, "utf8");
  for (let i = 0; i < 100 && installed() !== "new"; i++) await new Promise(r => setTimeout(r, 100));
  const logFile = path.join(config.userData, "app-update/install.log");
  assert.equal(installed(), "new", fs.readFileSync(logFile, "utf8"));
  for (let i = 0; i < 50 && fs.existsSync(path.join(config.userData, "app-update/pending.json")); i++) await new Promise(r => setTimeout(r, 100));
  const beside = () => fs.readdirSync(path.dirname(app)).filter(name => name !== "STARBLADE.app");
  for (let i = 0; i < 50 && beside().length; i++) await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(beside(), [], "Nothing left next to the app");
  assert.equal(fs.existsSync(path.join(config.userData, "app-update/pending.json")), false);
  execFileSync("codesign", ["--verify", "--deep", "--strict", app]);
});
