// Assembles the website that publish-cf.sh uploads to Cloudflare Pages.
//   node scripts/build-site.mjs [--ref <commit>] [--out dist/site]
// Everything comes from a commit, so unfinished work in the folder never goes online.
//
//   /              download page (site/)
//   /play/         the game, also the source of content updates for installed copies
//   /updates/      signed manifests: content.json, update-<platform>-<arch>.json
//   /dl/<file>     installers, joined by site/_worker.js from /parts/
//   /latest.json   what is online right now
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { describeCommit, exportCommit } from "./commit.mjs";
import { checkKeyPair, loadPrivateKey, writeSigned } from "./signing.mjs";

const require = createRequire(import.meta.url);
const { gameFile, validManifest } = require("../electron/content.cjs");
const { manifestName, newer } = require("../electron/app-update.cjs");
const { appId, readSigned, site: siteUrl } = require("../electron/feed.cjs");

const root = path.resolve(import.meta.dirname, "..");
export const MAX_FILE_BYTES = 25 * 1024 * 1024; // Cloudflare Pages
const MAX_FILES = 20000;                        // Cloudflare Pages, free plan
const PART_BYTES = 10 * 1024 * 1024;
const MAX_PARTS = 48;                           // the worker may read 50 files per download
const MAX_HEADER_LINE = 2000;                   // Cloudflare Pages, one line of _headers
const platforms = {
  windows: { platform: "win32", arch: "x64" },
  mac: { platform: "darwin", arch: "arm64" },
};

const listFiles = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join("/")).sort();
const digest = (algorithm, data, encoding) => crypto.createHash(algorithm).update(data).digest(encoding);

function addGame(source, out, commit, privateKey) {
  const files = listFiles(source).filter(name => !/(^|\/)(README\.md|\.DS_Store)$/.test(name)).map(name => {
    if (!gameFile(name)) throw Error(`${name}: electron/content.cjs does not allow this kind of file, installed games would refuse it`);
    const data = fs.readFileSync(path.join(source, name)), dest = path.join(out, "play", name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    return { path: name, size: data.length, sha256: digest("sha256", data, "hex") };
  });
  const { version, revision, build } = commit;
  fs.writeFileSync(path.join(out, "play/package.json"),
    JSON.stringify({ name: "starblade", version, starbladeRevision: revision, starbladeBuild: build }));
  const manifest = { app: appId, kind: "content", version, revision, build, files };
  if (!validManifest(manifest)) throw Error("Installed games would refuse this content manifest");
  writeSigned(path.join(out, "updates/content.json"), manifest, privateKey);
}

// Builds from before the move to Cloudflare carry no build number and still look for updates on GitHub.
function newestInstaller(releases, { platform, arch }, publicKey) {
  const found = fs.existsSync(releases) ? fs.readdirSync(releases) : [];
  const newest = found.map(name => path.join(releases, name, manifestName(platform, arch))).filter(file => fs.existsSync(file + ".sig"))
    .map(file => ({ file, manifest: JSON.parse(fs.readFileSync(file, "utf8")) }))
    .filter(r => Number.isSafeInteger(r.manifest.build))
    .reduce((best, r) => best && !newer(r.manifest.version, best.manifest.version) ? best : r, null);
  // Only the one about to go out has to carry our signature: check-windows-update.mjs leaves old test versions here.
  return newest && { file: newest.file, manifest: readSigned(fs.readFileSync(newest.file), fs.readFileSync(newest.file + ".sig", "utf8"), publicKey) };
}

function addInstaller(out, name, release) {
  const { file, size, sha512, version } = release.manifest;
  const data = fs.readFileSync(path.join(path.dirname(release.file), file));
  if (data.length !== size || digest("sha512", data, "base64") !== sha512) throw Error(`${file} does not match its manifest`);
  const dir = path.join(out, "parts", file), count = Math.ceil(size / PART_BYTES);
  if (count > MAX_PARTS) throw Error(`${file} is too large: ${count} parts, at most ${MAX_PARTS}`);
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < count; i++) {
    fs.writeFileSync(path.join(dir, String(i).padStart(3, "0")), data.subarray(i * PART_BYTES, (i + 1) * PART_BYTES));
  }
  const etag = `"${digest("sha512", data, "hex").slice(0, 32)}"`;
  fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ size, partSize: PART_BYTES, etag }));
  const { platform, arch } = platforms[name];
  for (const ext of ["", ".sig"]) fs.copyFileSync(release.file + ext, path.join(out, "updates", manifestName(platform, arch) + ext));
  return { version, file, size, url: siteUrl + "dl/" + file, sha256: digest("sha256", data, "hex") };
}

function fillPage(file, commit, downloads) {
  const values = { version: commit.version, date: new Date(commit.build * 1000).toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }) };
  for (const [name, d] of Object.entries(downloads)) {
    Object.assign(values, { [name + ".url"]: "/dl/" + d.file, [name + ".version"]: d.version, [name + ".size"]: Math.round(d.size / 1048576) + " MB" });
  }
  const page = fs.readFileSync(file, "utf8").replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
    if (!(key in values)) throw Error(`${path.basename(file)}: unknown placeholder ${key}`);
    return values[key];
  });
  fs.writeFileSync(file, page);
}

// The game is a few hundred modules importing each other. On its own the browser learns about each layer only
// after the previous one has arrived, so someone far from a warm server waits many round trips. The page
// announces all of them, and they are fetched together.
function announceModules(game, out) {
  const found = new Set(), read = name => fs.readFileSync(path.join(game, name), "utf8");
  const visit = name => {
    if (found.has(name) || !fs.existsSync(path.join(game, name))) return;
    found.add(name);
    const imports = read(name).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+\.js)["']/g);
    for (const [, target] of imports) visit(path.posix.join(path.posix.dirname(name), target));
  };
  for (const [, script] of read("index.html").matchAll(/<script[^>]+src="([^"]+\.js)"/g)) visit(script);
  if (!found.size) throw Error("index.html loads no script, nothing to announce");
  const lines = [];
  for (const name of found) {
    const link = `</play/${name}>;rel=modulepreload`, last = lines.at(-1);
    if (last && last.length + link.length + 2 <= MAX_HEADER_LINE) lines[lines.length - 1] = `${last}, ${link}`;
    else lines.push(`  Link: ${link}`);
  }
  fs.appendFileSync(path.join(out, "_headers"), `/play/\n${lines.join("\n")}\n`);
}

function checkLimits(out) {
  const files = listFiles(out);
  if (files.length > MAX_FILES) throw Error(`${files.length} files, Cloudflare Pages allows ${MAX_FILES}`);
  for (const name of files) {
    if (/(^|\/)\./.test(name)) throw Error("Hidden file: " + name);
    if (fs.statSync(path.join(out, name)).size > MAX_FILE_BYTES) throw Error(name + " is larger than 25 MiB");
  }
  return files.length;
}

export async function buildSite({ out, releases, ref = "HEAD", privateKey, publicKey }) {
  checkKeyPair(privateKey, publicKey);
  if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, "latest.json"))) {
    throw Error(`${out} is not a site build, refusing to replace it`);
  }
  const installers = Object.fromEntries(Object.entries(platforms).map(([name, target]) => {
    const release = newestInstaller(releases, target, publicKey);
    if (!release) throw Error(`No ${name} installer in ${releases}. Run ./publish-cf.sh --app once.`);
    return [name, release];
  }));
  const commit = describeCommit(ref);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const work = fs.mkdtempSync(out + "-"), next = path.join(work, "site"), game = path.join(work, "game");
  try {
    exportCommit(commit.revision, ["site"], work);
    exportCommit(commit.revision, ["index.html", "style.css", "src", "assets"], game);
    fs.mkdirSync(path.join(next, "updates"));
    addGame(game, next, commit, privateKey);
    announceModules(game, next);
    const downloads = Object.fromEntries(Object.entries(installers).map(([name, release]) => [name, addInstaller(next, name, release)]));
    fillPage(path.join(next, "index.html"), commit, downloads);
    fs.writeFileSync(path.join(next, "_redirects"),
      Object.entries(downloads).map(([name, d]) => `/download/${name} /dl/${d.file} 302\n`).join(""));
    const latest = { ...commit, play: siteUrl + "play/", downloads };
    fs.writeFileSync(path.join(next, "latest.json"), JSON.stringify(latest, null, 2) + "\n");
    const files = checkLimits(next);
    fs.rmSync(out, { recursive: true, force: true });
    fs.renameSync(next, out);
    return { ...latest, files };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  const { values } = parseArgs({ options: { ref: { type: "string" }, out: { type: "string", default: "dist/site" } } });
  const site = await buildSite({
    out: path.resolve(root, values.out), releases: path.join(root, "dist/release"), ref: values.ref,
    privateKey: loadPrivateKey(), publicKey: require("../electron/update-key.cjs").publicKey,
  });
  console.log(`v${site.version} (${site.revision.slice(0, 7)}), ${site.files} files in ${values.out}`);
  for (const [name, d] of Object.entries(site.downloads)) console.log(`  ${name}: ${d.file}, ${Math.round(d.size / 1048576)} MB`);
}
