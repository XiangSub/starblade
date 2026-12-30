// Website build checks: builds the real site from the last commit with a throwaway key and fake
// installers, then lets the real desktop update code and the real download worker use it.
//   node --test scripts/check-site-build.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { buildSite, MAX_FILE_BYTES } from "./build-site.mjs";
import { includesCommit } from "./commit.mjs";
import { writeSigned } from "./signing.mjs";
import worker from "../site/_worker.js";

const require = createRequire(import.meta.url);
const { createContent } = require("../electron/content.cjs");
const { createAppUpdater, manifestName } = require("../electron/app-update.cjs");
const { appId } = require("../electron/feed.cjs");

const root = path.resolve(import.meta.dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1e8 }).trim();
const revision = git("rev-parse", "HEAD"); // others may commit while this runs, so everything uses the commit it started with
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-site-"));
const out = path.join(tmp, "site"), releases = path.join(tmp, "release");
const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
const key = publicKey.export({ type: "spki", format: "pem" });
const stranger = crypto.generateKeyPairSync("ed25519").privateKey;
const feed = "https://ensis.test/";
let site, files;

function installer(version, platform, arch, file, bytes, extra = { build: 1000 }, signer = privateKey) {
  const data = crypto.randomBytes(bytes), dir = path.join(releases, "v" + version);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), data);
  writeSigned(path.join(dir, manifestName(platform, arch)), {
    app: appId, platform, arch, version, file, size: data.length,
    sha512: crypto.createHash("sha512").update(data).digest("base64"), revision: "f".repeat(40), ...extra,
  }, signer);
  return data;
}

// Workers global. Node has no counterpart.
globalThis.FixedLengthStream ??= class extends TransformStream { constructor() { super(); } };

// Answers like Cloudflare Pages: static files, folder addresses, redirects for index.html, the worker for /dl/.
async function pages(input, init) {
  const request = new Request(input, init);
  const asset = target => {
    const { pathname } = new URL(target.url || target);
    if (pathname.endsWith("/index.html")) return new Response(null, { status: 308 });
    const file = path.join(out, decodeURIComponent(pathname), pathname.endsWith("/") ? "index.html" : "");
    return fs.existsSync(file) && fs.statSync(file).isFile() ? new Response(fs.readFileSync(file)) : new Response("missing", { status: 404 });
  };
  if (!new URL(request.url).pathname.startsWith("/dl/")) return asset(request);
  return worker.fetch(request, { ASSETS: { fetch: async t => asset(t) } }, { waitUntil() {} });
}

before(async () => {
  installer("1.0.0", "win32", "x64", "STARBLADE-Setup-1.0.0-win-x64.exe", 1000, {}); // from the GitHub days: no build number
  installer("2.0.2", "win32", "x64", "STARBLADE-Setup-2.0.2-win-x64.exe", 1000, { build: 1000 }, stranger); // left by check-windows-update.mjs, signed with its own key
  installer("8.9.0", "win32", "x64", "STARBLADE-Setup-8.9.0-win-x64.exe", 1000);
  installer("8.10.0", "win32", "x64", "STARBLADE-Setup-8.10.0-win-x64.exe", 45 * 1024 * 1024 + 7);
  installer("8.10.0", "darwin", "arm64", "STARBLADE-8.10.0-mac-arm64.zip", 26 * 1024 * 1024);
  site = await buildSite({ out, releases, ref: revision, privateKey, publicKey: key });
  files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
    .map(f => path.relative(out, path.join(f.parentPath, f.name)));
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test("Only website files go online, none too large for Pages", () => {
  const top = new Set(files.map(f => f.split(path.sep)[0]));
  for (const name of ["electron", "node_modules", "dist", "docs", "scripts", "roadmap", "build", ".git", ".github"]) assert.equal(top.has(name), false, name);
  assert.deepEqual(files.filter(f => /(^|\/)\.|\.(md|cjs|pem|sh|map|exe|zip)$/.test(f)), []);
  assert.equal(MAX_FILE_BYTES, 25 * 1024 * 1024);
  for (const f of files) assert.ok(fs.statSync(path.join(out, f)).size <= MAX_FILE_BYTES, f);
  assert.ok(files.length < 20000);
});

test("The game is exactly the committed one, whatever is being edited in the folder", () => {
  const committed = git("ls-tree", "-r", revision, "--", "index.html", "style.css", "src", "assets").split("\n")
    .map(line => line.split(/\s+/)).filter(([, , , name]) => !/README\.md$|DS_Store$/.test(name));
  assert.ok(committed.length > 500);
  for (const [, , blob, name] of committed) {
    const data = fs.readFileSync(path.join(out, "play", name));
    assert.equal(crypto.createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex"), blob, name);
  }
  assert.equal(files.filter(f => f.startsWith("play/")).length, committed.length + 1, "Plus package.json");
  const info = JSON.parse(fs.readFileSync(path.join(out, "play/package.json"), "utf8"));
  assert.deepEqual(info, {
    name: "starblade", version: JSON.parse(git("show", revision + ":package.json")).version,
    starbladeRevision: revision, starbladeBuild: Number(git("show", "-s", "--format=%ct", revision)),
  });
});

test("The game page announces every module, so a first visit does not wait for them layer by layer", () => {
  const [, rule] = fs.readFileSync(path.join(out, "_headers"), "utf8").split("\n/play/\n"), lines = rule.trimEnd().split("\n");
  const announced = [...rule.matchAll(/<\/play\/([^>]+)>;rel=modulepreload/g)].map(m => m[1]);
  for (const name of ["src/main.js", "src/game.js", "src/world/region.js", "src/modes-loader.js"]) assert.ok(announced.includes(name), name);
  for (const name of announced) assert.ok(fs.existsSync(path.join(out, "play", name)), name + " is announced but does not exist");
  assert.equal(new Set(announced).size, announced.length);
  for (const line of lines) { assert.match(line, /^  Link: </); assert.ok(line.length <= 2000, `${line.length} characters, Cloudflare ignores lines over 2000`); }
});

test("An installed game updates itself from this site", async () => {
  const bundled = path.join(tmp, "installed");
  fs.cpSync(path.join(out, "play"), bundled, { recursive: true });
  fs.writeFileSync(path.join(bundled, "src/main.js"), "an older main");
  fs.rmSync(path.join(bundled, "index.html"));
  const content = createContent({ bundled, userData: path.join(tmp, "data"), base: "a".repeat(40), build: 1, version: "0.0.1", request: pages, key, feed });
  const ready = await content.check(content.select());
  assert.equal(ready.version, site.version);
  for (const name of ["src/main.js", "index.html", "style.css"]) {
    assert.ok(fs.readFileSync(path.join(ready.root, name)).equals(fs.readFileSync(path.join(out, "play", name))), name);
  }
});

test("An installed program downloads the joined installer and accepts it", async () => {
  const app = path.join(tmp, "apps/STARBLADE.app/Contents/MacOS");
  fs.mkdirSync(app, { recursive: true });
  const common = { version: "8.9.0", execPath: path.join(app, "STARBLADE"), request: pages, key, feed };
  const mac = createAppUpdater({ ...common, platform: "darwin", arch: "arm64", userData: path.join(tmp, "mac") });
  const win = createAppUpdater({ ...common, platform: "win32", arch: "x64", userData: path.join(tmp, "win") });
  assert.deepEqual(await mac.check(), { version: "8.10.0" });
  assert.deepEqual(await win.check(), { version: "8.10.0" });
  assert.ok(fs.readFileSync(win.pending.path).equals(fs.readFileSync(path.join(releases, "v8.10.0/STARBLADE-Setup-8.10.0-win-x64.exe"))));
});

test("latest.json and the download page point at the newest installers", async () => {
  const latest = JSON.parse(fs.readFileSync(path.join(out, "latest.json"), "utf8"));
  assert.equal(latest.version, site.version);
  assert.equal(latest.revision, revision);
  assert.equal(latest.downloads.windows.version, "8.10.0", "8.10 is newer than 8.9");
  assert.equal(latest.downloads.mac.file, "STARBLADE-8.10.0-mac-arm64.zip");
  for (const d of Object.values(latest.downloads)) {
    const head = await pages(feed + new URL(d.url).pathname.slice(1), { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(Number(head.headers.get("Content-Length")), d.size);
  }
  const page = fs.readFileSync(path.join(out, "index.html"), "utf8");
  assert.doesNotMatch(page, /\{\{/, "Every placeholder is filled in");
  for (const d of Object.values(latest.downloads)) assert.ok(page.includes(new URL(d.url).pathname), d.file);
  assert.match(fs.readFileSync(path.join(out, "_redirects"), "utf8"), /^\/download\/windows \/dl\/STARBLADE-Setup-8\.10\.0-win-x64\.exe 302$/m);
  assert.ok(files.includes("404.html"), "Without it Pages answers every wrong address with the home page");
});

test("A commit that lacks what is already online cannot be published", () => {
  assert.equal(includesCommit("HEAD", "HEAD~3"), true);
  assert.equal(includesCommit("HEAD", "HEAD"), true, "publishing the same commit again is fine");
  assert.equal(includesCommit("HEAD~3", "HEAD"), false);
  assert.equal(includesCommit("HEAD", "0123456789abcdef0123456789abcdef01234567"), false, "an unknown commit is online");
});

test("Problems stop the build instead of reaching players", async () => {
  const options = { out: path.join(tmp, "bad"), releases, privateKey, publicKey: key };
  await assert.rejects(buildSite({ ...options, releases: path.join(tmp, "nothing") }), /--app/);
  await assert.rejects(buildSite({ ...options, privateKey: crypto.generateKeyPairSync("ed25519").privateKey }), /signing key/i);
  const keep = path.join(tmp, "keep");
  fs.mkdirSync(keep); fs.writeFileSync(path.join(keep, "photo.jpg"), "mine");
  await assert.rejects(buildSite({ ...options, out: keep }), /not a site build/);
  assert.ok(fs.existsSync(path.join(keep, "photo.jpg")));
  const file = path.join(releases, "v8.10.0/STARBLADE-8.10.0-mac-arm64.zip"), good = fs.readFileSync(file);
  fs.writeFileSync(file, good.subarray(1));
  await assert.rejects(buildSite(options), /does not match its manifest/);
  fs.writeFileSync(file, good);
  installer("8.11.0", "win32", "x64", "STARBLADE-Setup-8.11.0-win-x64.exe", 1000, { build: 1000 }, stranger);
  await assert.rejects(buildSite(options), /Bad update signature/);
});
