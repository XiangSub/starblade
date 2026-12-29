// Full application updates. The website only hosts the files: a build is
// installed only when its manifest carries a valid signature from the release
// key embedded in this application (see scripts/release.mjs).
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { once } = require("node:events");
const { finished } = require("node:stream/promises");
const { spawn } = require("node:child_process");
const { site, fetchSigned } = require("./feed.cjs");
const { readJSON, rename } = require("./files.cjs");

const maxAttempts = 3;

// Runs after the application has exited. Arguments are passed positionally,
// never interpolated into the script. $work lies next to the application: everything that can fail
// halfway happens there, and the swap itself is two renames on the same volume.
const macInstaller = `set -eu
pid=$1 zip=$2 app=$3 work=$4 state=$5
echo "$(date) install $zip -> $app"
i=0
while kill -0 "$pid" 2>/dev/null; do
  i=$((i + 1)); [ "$i" -gt 600 ] && { echo "still running"; exit 1; }
  sleep 0.1
done
trap 'rm -rf "$work"' EXIT
rm -rf "$work"; mkdir -p "$work"
/usr/bin/ditto -x -k "$zip" "$work" || { echo "unpack failed"; exit 1; }
new=$(/usr/bin/find "$work" -maxdepth 1 -name '*.app' -type d | head -n 1)
[ -n "$new" ] || { echo "no app in archive"; exit 1; }
# Archive integrity is already proven by the signed SHA-512; this only guards
# against installing some other application over this one.
id=$(/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$new/Contents/Info.plist")
[ "$id" = "com.starblade.game" ] || { echo "unexpected bundle $id"; exit 1; }
old="$app.previous"
rm -rf "$old"
mv "$app" "$old"
if mv "$new" "$app"; then rm -rf "$old"; else mv "$old" "$app"; echo "swap failed"; exit 1; fi
rm -rf "$zip" "$state"
echo "$(date) installed"
`;

function parts(version) {
  return String(version).split(".").map(n => parseInt(n, 10) || 0);
}

function newer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

function manifestName(platform, arch) {
  return "update-" + platform + "-" + arch + ".json";
}

function checkManifest(m, expect) {
  if (m.platform !== expect.platform || m.arch !== expect.arch) throw Error("Update for another build");
  if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^[\w.-]+\.(zip|exe)$/.test(m.file) ||
      !Number.isSafeInteger(m.size) || m.size <= 0 || m.size > 600e6 ||
      !/^[A-Za-z0-9+/]{86}==$/.test(m.sha512)) throw Error("Invalid update manifest");
  return m;
}

async function fileHash(file) {
  const hash = crypto.createHash("sha512");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("base64");
}

function writable(file) {
  try { fs.accessSync(file, fs.constants.W_OK); return true; } catch { return false; }
}

function createAppUpdater({ version, platform, arch, execPath, userData, request, key, feed = site, pid = process.pid }) {
  const dir = path.join(userData, "app-update");
  const stateFile = path.join(dir, "pending.json");
  const bundle = platform === "darwin" ? path.resolve(execPath, "../../..") : null;
  let pending = null, busy = null, installed = false;

  function blocked() {
    if (platform === "darwin") {
      if (!bundle.endsWith(".app")) return "unsupported";
      if (/[\\/]AppTranslocation[\\/]/.test(bundle)) return "translocated";
      if (!writable(bundle) || !writable(path.dirname(bundle))) return "read-only";
      return null;
    }
    return platform === "win32" ? null : "unsupported";
  }

  // A quit or a dropped connection leaves the .part file behind. The next check continues it.
  async function download(url, dest, m) {
    let hash = crypto.createHash("sha512"), size = 0;
    const existing = (await fs.promises.stat(dest).catch(() => null))?.size || 0;
    if (existing > 0 && existing < m.size) {
      for await (const chunk of fs.createReadStream(dest)) { hash.update(chunk); size += chunk.length; }
    }
    const response = await request(url, {
      signal: AbortSignal.timeout(30 * 60000), cache: "no-store", credentials: "omit",
      headers: size ? { Range: "bytes=" + size + "-" } : {},
    });
    if (!response.ok || !response.body) throw Error("HTTP " + response.status);
    if (size && response.status !== 206) { hash = crypto.createHash("sha512"); size = 0; }
    const out = fs.createWriteStream(dest, { flags: size ? "a" : "w" }), written = finished(out);
    written.catch(() => {}); // a full disk is reported by the await below
    try {
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > m.size) break;
        hash.update(chunk);
        // After a disk error there is no "drain" any more, only the rejection of written.
        if (!out.write(chunk)) await Promise.race([once(out, "drain"), written]);
      }
    } finally {
      out.end();
      await written;
    }
    if (size !== m.size || hash.digest("base64") !== m.sha512) {
      await fs.promises.rm(dest, { force: true });
      throw Error("Update hash mismatch");
    }
  }

  async function matches(file, m) {
    try {
      return (await fs.promises.stat(file)).size === m.size && await fileHash(file) === m.sha512;
    } catch { return false; }
  }

  async function run() {
    const state = readJSON(stateFile);
    if (state && !newer(state.version, version)) {
      // The previous update was installed (or superseded). Drop its files.
      await fs.promises.rm(dir, { recursive: true, force: true });
    }
    const reason = blocked();
    if (reason) return { blocked: reason };
    const manifest = await fetchSigned({ request, feed, name: manifestName(platform, arch), key });
    if (!manifest) return null;
    const m = checkManifest(manifest, { platform, arch });
    if (!newer(m.version, version)) return null;
    if (pending?.version === m.version) return { version: m.version };
    const file = path.join(dir, m.file);
    const previous = readJSON(stateFile);
    const attempts = previous?.version === m.version ? previous.attempts || 0 : 0;
    if (attempts >= maxAttempts) return { failed: m.version };
    if (!await matches(file, m)) {
      await fs.promises.mkdir(dir, { recursive: true });
      // An older download that is waiting to be installed stays until the newer one is complete.
      const part = file + ".part", keep = ["install.log", m.file + ".part", pending?.file];
      for (const old of await fs.promises.readdir(dir)) {
        if (!keep.includes(old)) await fs.promises.rm(path.join(dir, old), { recursive: true, force: true });
      }
      if (!await matches(part, m)) await download(feed + "dl/" + m.file, part, m);
      await rename(part, file);
    }
    const next = { version: m.version, file: m.file, size: m.size, sha512: m.sha512, attempts };
    await fs.promises.writeFile(stateFile + ".new", JSON.stringify(next));
    await rename(stateFile + ".new", stateFile);
    const replaced = pending?.path;
    pending = { ...next, path: file };
    if (replaced) await fs.promises.rm(replaced, { force: true }).catch(error => console.warn("Old installer:", error.message));
    return { version: m.version };
  }

  function check() {
    if (!busy) busy = run().finally(() => { busy = null; });
    return busy;
  }

  // Called from will-quit. Only hands a verified archive to the installer.
  function install() {
    if (!pending || installed || blocked() || !fs.existsSync(pending.path)) return false;
    installed = true;
    fs.writeFileSync(stateFile, JSON.stringify({ ...pending, path: undefined, attempts: pending.attempts + 1 }));
    const log = fs.openSync(path.join(dir, "install.log"), "a");
    const options = { detached: true, stdio: ["ignore", log, log] };
    const work = bundle && path.join(path.dirname(bundle), ".starblade-update");
    const installer = platform === "darwin"
      ? spawn("/bin/sh", ["-c", macInstaller, "starblade-update", String(pid), pending.path, bundle, work, stateFile], options)
      // NSIS installer in silent mode: per-user, replaces the closed app in the folder the player chose.
      : spawn(pending.path, ["/S", "--updated"], options);
    installer.on("error", error => console.warn("Installer:", error.message)); // blocked by a virus scanner
    installer.unref();
    fs.closeSync(log);
    return true;
  }

  return { check, install, get pending() { return pending; } };
}

module.exports = { createAppUpdater, manifestName, newer };
