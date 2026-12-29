// Builds and signs the desktop installers. Publishing them is up to ./publish-cf.sh.
//   node scripts/release.mjs --init-key                 create the signing key once
//   node scripts/release.mjs [--mac] [--win]            both platforms by default
//   node scripts/release.mjs --version 1.2.3 --ref abc  other version or commit
//   node scripts/release.mjs --unpublished              stop if the website already has this version
// Builds from a commit, so unfinished work in the folder never ends up in an installer.
// The private key never enters the repository. Losing it means installed copies can no longer
// update themselves and must be reinstalled by hand.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { describeCommit, exportCommit } from "./commit.mjs";
import { checkKeyPair, keyFile, loadPrivateKey, writeSigned } from "./signing.mjs";

const require = createRequire(import.meta.url);
const { manifestName, newer } = require("../electron/app-update.cjs");
const { appId, site } = require("../electron/feed.cjs");
const root = path.resolve(import.meta.dirname, "..");

const targets = {
  mac: { platform: "darwin", arch: "arm64", file: v => `STARBLADE-${v}-mac-arm64.zip`, build: ["--mac", "zip", "--arm64"] },
  win: { platform: "win32", arch: "x64", file: v => `STARBLADE-Setup-${v}-win-x64.exe`, build: ["--win", "nsis", "--x64"] },
};

function initKey() {
  if (fs.existsSync(keyFile)) throw Error("Key already exists: " + keyFile);
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  fs.mkdirSync(path.dirname(keyFile), { recursive: true, mode: 0o700 });
  fs.writeFileSync(keyFile, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const publicFile = path.join(root, "electron/update-key.cjs"), pem = publicKey.export({ type: "spki", format: "pem" }).trim();
  fs.writeFileSync(publicFile, "// Ed25519 key that signs desktop releases (scripts/release.mjs).\n" +
    "module.exports = { publicKey: " + JSON.stringify(pem) + " };\n");
  console.log(`Private key: ${keyFile}  (back it up, never commit it)\nPublic key:  ${path.relative(root, publicFile)}`);
}

function run(args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: "inherit", ...options });
    child.on("error", reject).on("exit", code => code === 0 ? resolve() : reject(Error("electron-builder failed with code " + code)));
  });
}

// Browsers mark downloads as quarantined, and macOS calls an app with a broken signature "damaged"
// without offering any way to open it.
function checkMacSignature(zip, work) {
  if (process.platform !== "darwin") return;
  execFileSync("ditto", ["-x", "-k", zip, work]);
  execFileSync("codesign", ["--verify", "--deep", "--strict", path.join(work, "STARBLADE.app")]);
}

async function buildTarget({ platform, arch, file, build }, commit, version, out, privateKey) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-release-")), stage = path.join(work, "app");
  try {
    exportCommit(commit.revision, ["index.html", "style.css", "src", "assets", "electron", "build", "package.json"], stage);
    // The folder's key, because check-windows-update.mjs swaps in a throwaway pair. Checked as it is packed:
    // copies that trust another key could never update again.
    fs.copyFileSync(path.join(root, "electron/update-key.cjs"), path.join(stage, "electron/update-key.cjs"));
    checkKeyPair(privateKey, require(path.join(stage, "electron/update-key.cjs")).publicKey);
    fs.symlinkSync(path.join(root, "node_modules"), path.join(stage, "node_modules"), "junction");
    await run([path.join(root, "scripts/build-desktop.mjs"), ...build, "--publish", "never", "-c.extraMetadata.version=" + version],
      { cwd: stage, env: { ...process.env, STARBLADE_REVISION: commit.revision } });
    const name = file(version), built = path.join(stage, "dist", name), data = fs.readFileSync(built);
    if (platform === "darwin") checkMacSignature(built, path.join(work, "unpacked"));
    fs.copyFileSync(built, path.join(out, name));
    writeSigned(path.join(out, manifestName(platform, arch)), {
      app: appId, platform, arch, version, file: name, size: data.length,
      sha512: crypto.createHash("sha512").update(data).digest("base64"), revision: commit.revision, build: commit.build,
    }, privateKey);
    return `${name}, ${Math.round(data.length / 1048576)} MB`;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// Installed copies only take higher versions, and a published file name must never change its content.
async function checkUnpublished(version) {
  const response = await fetch(site + "latest.json", { cache: "no-store" });
  if (!response.ok) return; // nothing online yet
  const { downloads } = await response.json();
  const online = Object.values(downloads).map(d => d.version).find(v => !newer(version, v));
  if (online) throw Error(`The website already has v${online}. Raise the version in package.json and commit it first.`);
}

async function release({ mac, win, version: wanted, ref, unpublished }) {
  const privateKey = loadPrivateKey();
  const commit = describeCommit(ref), version = wanted || commit.version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Bad version " + version);
  if (unpublished) await checkUnpublished(version);
  const out = path.join(root, "dist/release/v" + version);
  fs.mkdirSync(out, { recursive: true });
  const names = mac || win ? [mac && "mac", win && "win"].filter(Boolean) : Object.keys(targets);
  const built = await Promise.all(names.map(name => buildTarget(targets[name], commit, version, out, privateKey)));
  console.log(`Signed v${version} (${commit.revision.slice(0, 7)}) in ${path.relative(root, out)}:\n  ${built.join("\n  ")}`);
}

const { values } = parseArgs({ options: {
  "init-key": { type: "boolean" }, mac: { type: "boolean" }, win: { type: "boolean" }, version: { type: "string" }, ref: { type: "string" },
  unpublished: { type: "boolean" },
} });
if (values["init-key"]) initKey(); else await release(values);
