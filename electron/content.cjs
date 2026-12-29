// Updates are limited to the sandboxed game. Main, preload and dependencies
// always come from the installed application, never from a downloaded tree.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { site, fetchSigned, readCapped } = require("./feed.cjs");
const { readJSON, rename } = require("./files.cjs");

const revision = /^[0-9a-f]{40}$/;
const required = ["index.html", "style.css", "src/main.js", "src/game.js"];
const supported = /^(?:index\.html|style\.css|(?:src|assets)\/(?:[\w-]+\/)*[\w.-]+\.(?:js|mjs|json|css|m4a|ogg|wav|png|webp|svg|jpg))$/;
const parallelDownloads = 6;
const attemptsPerFile = 3;

function gameFile(name) {
  return supported.test(name) && !name.startsWith("assets/raw/") &&
    !name.split("/").some(part => /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
}

function validRoot(root) {
  return required.every(file => fs.existsSync(path.join(root, file)));
}

function localProject(userData) {
  const root = readJSON(path.join(userData, "local-project.json"))?.root;
  if (typeof root !== "string" || !path.isAbsolute(root) || !validRoot(root)) return;
  const project = readJSON(path.join(root, "package.json"));
  if (project?.name === "starblade") return { root, local: true, version: project.version };
}

function validManifest(m) {
  if (m.kind !== "content" || !revision.test(m.revision) || !Number.isSafeInteger(m.build) ||
      !/^\d+\.\d+\.\d+$/.test(m.version) || !Array.isArray(m.files) || m.files.length > 4000) return false;
  const names = new Set(m.files.map(f => String(f.path).toLowerCase()));
  return names.size === m.files.length && required.every(name => m.files.some(f => f.path === name && f.size)) &&
    m.files.every(f => gameFile(f.path) && /^[0-9a-f]{64}$/.test(f.sha256) &&
      Number.isSafeInteger(f.size) && f.size >= 0 && f.size <= 25 * 1024 * 1024) &&
    m.files.reduce((sum, f) => sum + f.size, 0) <= 300e6;
}

function matches(data, file) {
  return data?.length === file.size && createHash("sha256").update(data).digest("hex") === file.sha256;
}

// Works through the list with a few parallel workers and stops at the first failure.
async function eachParallel(items, work) {
  const queue = items.values();
  let failure = null;
  await Promise.all(Array.from({ length: parallelDownloads }, async () => {
    for (const item of queue) {
      if (failure) return;
      try { await work(item); } catch (error) { failure ??= error; }
    }
  }));
  if (failure) throw failure;
}

function createContent({ bundled, userData, base, build, version, request, key, feed = site }) {
  const cache = path.join(userData, "game-content");
  const stage = path.join(cache, "stage");
  const stateFile = path.join(cache, "active.json");
  const folder = id => path.join(cache, id);
  const builtin = { root: bundled, revision: base, build, version };
  let remoteDisabled = false;

  function cached() {
    const state = readJSON(stateFile);
    // A download only belongs to the program version that fetched it.
    if (state?.base !== base || !revision.test(state?.revision) || !validRoot(folder(state.revision))) return builtin;
    return { root: folder(state.revision), revision: state.revision, build: state.build, version: state.version };
  }

  function select() {
    return localProject(userData) || (remoteDisabled ? builtin : cached());
  }

  // A build that does not start is remembered, so it is not downloaded again and again.
  function reject(source) {
    remoteDisabled = true;
    if (!source.local && source.root !== bundled && cached().revision === source.revision) {
      try {
        fs.writeFileSync(stateFile, JSON.stringify({ base, rejected: source.revision }));
      } catch (error) {
        console.warn("Rejected build:", error.message); // the installed game must start all the same
      }
    }
    return builtin;
  }

  async function download(file) {
    // Pages answers /play/index.html with a redirect to /play/.
    const url = feed + "play/" + (file.path === "index.html" ? "" : file.path);
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await request(url, { signal: AbortSignal.timeout(60000), cache: "no-store", credentials: "omit", redirect: "error" });
        if (!response.ok) throw Error("HTTP " + response.status);
        const data = await readCapped(response, file.size);
        if (!matches(data, file)) throw Error("Invalid file " + file.path);
        return data;
      } catch (error) {
        if (attempt === attemptsPerFile) throw error;
      }
    }
  }

  async function install(manifest, current) {
    await fs.promises.rm(stage, { recursive: true, force: true }); // left behind when the game was closed mid-download
    try {
      await eachParallel(manifest.files, async file => {
        const dest = path.join(stage, file.path);
        await fs.promises.mkdir(path.dirname(dest), { recursive: true });
        // Unchanged files are copied from the running game without a network request.
        const own = await fs.promises.readFile(path.join(current.root, file.path)).catch(() => null);
        await fs.promises.writeFile(dest, matches(own, file) ? own : await download(file));
      });
      if (!validRoot(stage)) throw Error("Missing entry point");
      // Only publish complete snapshots. The active window keeps its old root.
      await fs.promises.rm(folder(manifest.revision), { recursive: true, force: true });
      await rename(stage, folder(manifest.revision));
      const state = { base, revision: manifest.revision, build: manifest.build, version: manifest.version };
      await fs.promises.writeFile(stateFile + ".new", JSON.stringify(state));
      await rename(stateFile + ".new", stateFile);
    } finally {
      await fs.promises.rm(stage, { recursive: true, force: true });
    }
  }

  // Removes snapshots that neither run now nor start next.
  async function clean(keep) {
    for (const name of await fs.promises.readdir(cache).catch(() => [])) {
      if (revision.test(name) && !keep.includes(name)) await fs.promises.rm(folder(name), { recursive: true, force: true });
    }
  }

  async function run(current) {
    if (remoteDisabled || current.local || !Number.isSafeInteger(current.build)) return null;
    const manifest = await fetchSigned({ request, feed, name: "content.json", key });
    if (manifest && !validManifest(manifest)) throw Error("Invalid content manifest");
    const wanted = manifest && manifest.build > Math.max(current.build, cached().build) &&
      manifest.revision !== readJSON(stateFile)?.rejected;
    if (wanted) await install(manifest, current);
    const ready = cached();
    await clean([current.revision, ready.revision]).catch(error => console.warn("Old game files:", error.message));
    return ready.build > current.build ? ready : null;
  }

  // Resolves to the newer build once it is ready to use, or null when there is none.
  // Checks take turns because they share the staging folder.
  let queue = Promise.resolve();
  function check(current) {
    const result = queue.then(() => run(current));
    queue = result.catch(() => {});
    return result;
  }

  return { select, reject, check, builtin };
}

module.exports = { createContent, gameFile, validManifest };
