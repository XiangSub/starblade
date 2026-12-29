// Game content updates for installed copies (electron/content.cjs).
//   node --test scripts/check-updates.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { test } = require("node:test");
const { createContent, gameFile } = require("../electron/content.cjs");
const { appId } = require("../electron/feed.cjs");

const feed = "https://feed.test/";
const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
const key = publicKey.export({ type: "spki", format: "pem" });
const BASE = "a".repeat(40), NEXT = "b".repeat(40), LATER = "c".repeat(40);
const names = ["index.html", "style.css", "src/main.js", "src/game.js", "assets/icon.png"];

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-updates-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bundled = path.join(root, "bundle"), userData = path.join(root, "data");
  for (const name of [...names, "electron/main.cjs"]) {
    fs.mkdirSync(path.dirname(path.join(bundled, name)), { recursive: true });
    fs.writeFileSync(path.join(bundled, name), "installed " + name);
  }
  const live = new Map(), log = [];
  let fail = () => null;
  const request = async url => {
    log.push(url.slice(feed.length));
    assert.ok(url.startsWith(feed), "Only the feed may be contacted: " + url);
    const name = url.slice(feed.length);
    const failure = fail(name);
    if (failure) return failure;
    return live.has(name) ? new Response(live.get(name)) : new Response("", { status: 404 });
  };
  // Publishes the installed game with some files changed, the way scripts/build-site.mjs does.
  const publish = ({ revision, build, changed = {}, signer = privateKey, edit = m => m }) => {
    const files = names.map(name => {
      const data = Buffer.from(changed[name] ?? "installed " + name);
      live.set("play/" + (name === "index.html" ? "" : name), data);
      return { path: name, size: data.length, sha256: crypto.createHash("sha256").update(data).digest("hex") };
    });
    const manifest = Buffer.from(JSON.stringify(edit({ app: appId, kind: "content", version: "5.0." + build, revision, build, files })));
    live.set("updates/content.json", manifest);
    live.set("updates/content.json.sig", crypto.sign(null, manifest, signer).toString("base64"));
  };
  const config = { bundled, userData, base: BASE, build: 100, version: "5.0.0", request, key, feed };
  return { root, bundled, userData, live, log, config, publish, failWith: f => { fail = f; } };
}
const read = (source, name) => fs.readFileSync(path.join(source.root, name), "utf8");

test("A newer build is downloaded, kept and used from the next start", async t => {
  const { bundled, userData, log, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "new main" } });
  const first = createContent(config), initial = first.select();
  assert.equal(initial.root, bundled);
  assert.equal(initial.version, "5.0.0");

  assert.equal((await first.check(initial)).version, "5.0.200");
  assert.deepEqual(log.filter(n => n.startsWith("play/")), ["play/src/main.js"], "Only changed files are downloaded");

  const restarted = createContent(config), active = restarted.select();
  assert.equal(active.revision, NEXT);
  assert.equal(active.version, "5.0.200");
  assert.equal(read(active, "src/main.js"), "new main");
  assert.equal(read(active, "index.html"), "installed index.html");
  assert.equal(fs.existsSync(path.join(active.root, "electron/main.cjs")), false);
  assert.equal(await restarted.check(active), null, "Already up to date");
  assert.deepEqual(fs.readdirSync(path.join(userData, "game-content")).sort(), ["active.json", NEXT]);
});

test("index.html is fetched from the folder address, because Pages redirects the file name", async t => {
  const { log, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "index.html": "new page" } });
  const content = createContent(config);
  assert.ok(await content.check(content.select()));
  assert.ok(log.includes("play/"));
  assert.equal(read(createContent(config).select(), "index.html"), "new page");
});

test("A long session notices each new build once and never loses the running one", async t => {
  const { userData, log, config, publish } = setup(t);
  const content = createContent(config), running = content.select();
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "second" } });
  assert.equal((await content.check(running)).build, 200);
  const downloads = log.filter(n => n.startsWith("play/")).length;
  assert.equal((await content.check(running)).build, 200, "Still offered");
  assert.equal(log.filter(n => n.startsWith("play/")).length, downloads, "But not downloaded again");
  const applied = content.select();
  assert.equal(applied.revision, NEXT, "Can be applied without restarting the program");
  publish({ revision: LATER, build: 300, changed: { "src/main.js": "third" } });
  assert.equal((await content.check(applied)).build, 300);
  assert.equal(read(applied, "src/main.js"), "second", "The running game keeps its files");
  assert.deepEqual(fs.readdirSync(path.join(userData, "game-content")).sort(), ["active.json", NEXT, LATER].sort());
});

test("Older or equal builds never replace the installed game", async t => {
  const { bundled, config, publish } = setup(t);
  for (const build of [99, 100]) {
    publish({ revision: NEXT, build, changed: { "src/main.js": "old" } });
    const content = createContent(config);
    assert.equal(await content.check(content.select()), null);
    assert.equal(createContent(config).select().root, bundled);
  }
});

test("Forged, foreign, broken and malformed updates are refused", async t => {
  const { bundled, live, config, publish } = setup(t);
  const check = () => { const c = createContent(config); return c.check(c.select()); };
  const next = { revision: NEXT, build: 200, changed: { "src/main.js": "evil" } };
  publish({ ...next, signer: crypto.generateKeyPairSync("ed25519").privateKey });
  await assert.rejects(check(), /Bad update signature/);
  publish({ ...next, edit: m => ({ ...m, app: "com.other.game" }) });
  await assert.rejects(check(), /another app/);
  publish({ ...next, edit: m => ({ ...m, kind: "app" }) });
  await assert.rejects(check(), /Invalid content manifest/);
  for (const file of ["../main.js", "electron/preload.cjs", "src/con.js", "INDEX.html"]) {
    publish({ ...next, edit: m => ({ ...m, files: [...m.files, { ...m.files[0], path: file }] }) });
    await assert.rejects(check(), /Invalid content manifest/, file);
  }
  publish({ ...next, edit: m => ({ ...m, files: m.files.filter(f => f.path !== "src/game.js") }) });
  await assert.rejects(check(), /Invalid content manifest/, "Entry point missing");
  publish(next);
  live.set("play/src/main.js", "EVIL"); // same length, other content
  await assert.rejects(check(), /Invalid file src\/main\.js/);
  live.delete("updates/content.json.sig");
  assert.equal(await check(), null, "Nothing published yet");
  assert.equal(createContent(config).select().root, bundled);
  assert.equal(fs.existsSync(path.join(config.userData, "game-content", "stage")), false, "No leftovers");
});

test("A hostile host cannot flood the memory before anything is verified", async t => {
  const { live, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "new main" } });
  // Far too long answers: count what the updater takes before it gives up.
  const flood = name => {
    let sent = 0;
    const request = async url => {
      if (!url.endsWith(name)) return config.request(url);
      return new Response(new ReadableStream({ pull(c) { if ((sent += 65536) > 40e6) c.close(); else c.enqueue(new Uint8Array(65536)); } }));
    };
    return { request, sent: () => sent };
  };
  for (const [name, limit] of [["updates/content.json", 8e6], ["updates/content.json.sig", 1e6], ["play/src/main.js", 1e6]]) {
    const hostile = flood(name), content = createContent({ ...config, request: hostile.request });
    await assert.rejects(content.check(content.select()), /too large/, name);
    assert.ok(hostile.sent() < limit, `${name}: took ${hostile.sent()} bytes`);
  }
  assert.ok(live.size > 0);
});

test("One dropped request is retried, being offline keeps the working copy", async t => {
  const { config, publish, failWith } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "new main" } });
  let drops = 1;
  failWith(name => name === "play/src/main.js" && drops-- > 0 ? new Response("", { status: 502 }) : null);
  const content = createContent(config);
  assert.ok(await content.check(content.select()));
  const offline = createContent({ ...config, request: async () => { throw Error("offline"); } });
  const active = offline.select();
  await assert.rejects(offline.check(active), /offline/);
  assert.equal(offline.select().revision, NEXT);
});

test("A build that does not start falls back to the installed game", async t => {
  const { bundled, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "broken" } });
  const content = createContent(config);
  await content.check(content.select());
  const active = content.select();
  assert.equal(content.reject(active).root, bundled);
  assert.equal(content.select().root, bundled);
  assert.equal(await content.check(content.select()), null, "Not downloaded again in this session");
  const restarted = createContent(config);
  assert.equal(restarted.select().root, bundled);
  assert.equal(await restarted.check(restarted.select()), null, "Nor after a restart");
  publish({ revision: LATER, build: 300, changed: { "src/main.js": "fixed" } });
  assert.equal((await restarted.check(restarted.select())).build, 300, "But the repaired build is");
});

test("A full disk does not keep the player on a build that does not start", { skip: process.platform === "win32" }, async t => {
  const { userData, bundled, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "broken" } });
  const content = createContent(config);
  await content.check(content.select());
  const active = content.select(), state = path.join(userData, "game-content/active.json");
  fs.chmodSync(state, 0o400);
  assert.equal(content.reject(active).root, bundled);
  assert.equal(content.select().root, bundled);
});

test("Windows virus scanners holding fresh files only delay an update", async t => {
  const { config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "new main" } });
  const rename = fs.promises.rename;
  t.after(() => { fs.promises.rename = rename; });
  let busy = 3;
  fs.promises.rename = async (from, to) => {
    if (busy-- > 0) throw Object.assign(Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
    return rename(from, to);
  };
  const content = createContent(config);
  assert.equal((await content.check(content.select())).build, 200);
});

test("Checks that overlap take turns", async t => {
  const { userData, log, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "new main" } });
  const content = createContent(config), running = content.select();
  const results = await Promise.all([content.check(running), content.check(running), content.check(running)]);
  assert.deepEqual(results.map(r => r.build), [200, 200, 200]);
  assert.equal(log.filter(n => n.startsWith("play/")).length, 1, "Downloaded once");
  assert.deepEqual(fs.readdirSync(path.join(userData, "game-content")).sort(), ["active.json", NEXT]);
});

test("Installing a new program version drops downloads made for the old one", async t => {
  const { userData, bundled, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200, changed: { "src/main.js": "new main" } });
  const content = createContent(config);
  await content.check(content.select());
  const upgraded = createContent({ ...config, base: LATER, build: 300 });
  assert.equal(upgraded.select().root, bundled);
  assert.equal(await upgraded.check(upgraded.select()), null);
  assert.equal(fs.existsSync(path.join(userData, "game-content", NEXT)), false);
});

test("Local project mode and unversioned builds never contact the feed", async t => {
  const { bundled, userData, log, config, publish } = setup(t);
  publish({ revision: NEXT, build: 200 });
  const dev = createContent({ ...config, base: null, build: null });
  assert.equal(await dev.check(dev.select()), null);
  fs.writeFileSync(path.join(bundled, "package.json"), JSON.stringify({ name: "starblade", version: "7.8.9" }));
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(path.join(userData, "local-project.json"), JSON.stringify({ root: bundled }));
  const content = createContent(config), local = content.select();
  assert.ok(local.local);
  assert.equal(local.version, "7.8.9");
  assert.equal(await content.check(local), null);
  assert.deepEqual(log, []);
});

test("Only game files can ever be written or served", () => {
  for (const file of names) assert.equal(gameFile(file), true, file);
  for (const file of ["../main.js", "assets/../../game.js", "src/con.js", "src/evil.exe", "src/../../.git/config", "electron/preload.cjs", "package.json", "assets/raw/a.png"])
    assert.equal(gameFile(file), false, file);
});
