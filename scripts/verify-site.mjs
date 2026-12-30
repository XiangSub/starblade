// Checks the live website the way players use it: page, game, signed manifests and complete installers.
//   node scripts/verify-site.mjs [--revision <commit>] [--url https://ensis.pages.dev/]
//   node scripts/verify-site.mjs --before <commit>   before uploading: does this commit contain what is live now?
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { includesCommit } from "./commit.mjs";

const require = createRequire(import.meta.url);
const { validManifest } = require("../electron/content.cjs");
const { manifestName } = require("../electron/app-update.cjs");
const { fetchSigned, site } = require("../electron/feed.cjs");
const key = require("../electron/update-key.cjs").publicKey;
const { values: { url, revision, before } } = parseArgs({ options: { url: { type: "string", default: site }, revision: { type: "string" }, before: { type: "string" } } });
const SAMPLE = 12;
const deadline = Date.now() + 120000;

const must = (ok, what) => { if (!ok) throw Error(what); };
const get = async (address, options) => {
  const response = await fetch(url + address, { cache: "no-store", redirect: "manual", ...options });
  must(response.ok, `/${address}: HTTP ${response.status}`);
  return response;
};

// For a few seconds after a deployment some Cloudflare locations still answer with the previous one,
// so a new manifest can meet an old signature. Only what is still wrong at the deadline is a failure.
async function settled(check) {
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}

async function readRelease() {
  const latest = await get("latest.json").then(r => r.json());
  must(!revision || latest.revision === revision, `${url} still shows ${latest.revision.slice(0, 7)}`);
  return latest;
}

async function checkGame(latest) {
  must((await get("").then(r => r.text())).includes("v" + latest.version), "The download page shows another version");
  const announced = (await get("play/")).headers.get("link")?.match(/rel=modulepreload/g)?.length || 0;
  must(announced > 100, "The game page does not announce its modules, first visits will be slow");
  const manifest = await fetchSigned({ request: fetch, feed: url, name: "content.json", key });
  must(manifest && validManifest(manifest) && manifest.revision === latest.revision, "content.json does not match latest.json");
  const step = Math.ceil(manifest.files.length / SAMPLE);
  const sample = manifest.files.filter((f, i) => i % step === 0 || /^(index\.html|src\/main\.js)$/.test(f.path));
  await Promise.all(sample.map(async file => {
    const data = Buffer.from(await get("play/" + (file.path === "index.html" ? "" : file.path)).then(r => r.arrayBuffer()));
    must(crypto.createHash("sha256").update(data).digest("hex") === file.sha256, "Wrong content: " + file.path);
  }));
  return `game v${manifest.version}, ${manifest.files.length} files, ${sample.length} compared`;
}

async function checkInstaller(name, platform, arch, { file, size }) {
  const manifest = await fetchSigned({ request: fetch, feed: url, name: manifestName(platform, arch), key });
  must(manifest?.file === file && manifest.size === size, `The ${name} manifest names another installer`);
  const hash = crypto.createHash("sha512");
  let received = 0;
  for await (const chunk of (await get("dl/" + file)).body) { hash.update(chunk); received += chunk.length; }
  must(received === size && hash.digest("base64") === manifest.sha512, `${file} arrives damaged (${received} of ${size} bytes)`);
  return `${file}, ${Math.round(size / 1048576)} MB, signature and SHA-512 correct`;
}

if (before) {
  const live = (await get("latest.json").then(r => r.json())).revision;
  must(includesCommit(before, live), `线上是 ${live.slice(0, 7)}，这次要发布的提交里没有它。装好的游戏只收更新的内容，这样发上去玩家收不到，还会丢掉线上已有的改动。先把它合进来再发布。`);
  console.log(`线上是 ${live.slice(0, 7)}，这次的提交包含它，可以发布。`);
  process.exit(0);
}

const latest = await settled(readRelease);
const results = await Promise.all([
  settled(() => checkGame(latest)),
  settled(() => checkInstaller("Windows", "win32", "x64", latest.downloads.windows)),
  settled(() => checkInstaller("Mac", "darwin", "arm64", latest.downloads.mac)),
]);
console.log(`${url} is live with ${latest.revision.slice(0, 7)}\n  ${results.join("\n  ")}`);
