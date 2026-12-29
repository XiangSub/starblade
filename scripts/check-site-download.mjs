// Download worker checks (site/_worker.js): installers stored as parts must arrive as one intact file.
//   node --test scripts/check-site-download.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";

// Workers global: a stream that fails when it does not carry exactly the promised number of bytes.
globalThis.FixedLengthStream = class extends TransformStream {
  constructor(length) {
    let seen = 0;
    super({
      transform(chunk, controller) { seen += chunk.byteLength; controller.enqueue(chunk); },
      flush() { if (seen !== length) throw TypeError("FixedLengthStream closed early"); },
    });
  }
};
const worker = (await import("../site/_worker.js")).default;

const NAME = "STARBLADE-Setup-9.9.9-win-x64.exe", PART = 1000;
const data = crypto.randomBytes(PART * 3 + 456);
const etag = '"abc123"';

function site({ without = [] } = {}) {
  const files = new Map([["/parts/" + NAME + "/index.json", JSON.stringify({ size: data.length, partSize: PART, etag })]]);
  for (let i = 0; i * PART < data.length; i++) files.set(`/parts/${NAME}/${String(i).padStart(3, "0")}`, data.subarray(i * PART, (i + 1) * PART));
  for (const name of without) files.delete(`/parts/${NAME}/${name}`);
  const log = [];
  const env = { ASSETS: { async fetch(target) {
    const { pathname } = new URL(target.url || target);
    log.push(pathname);
    return files.has(pathname) ? new Response(files.get(pathname)) : new Response("not found page", { status: 404 });
  } } };
  const get = (path, init) => {
    const tasks = [];
    const ctx = { waitUntil: p => tasks.push(p) };
    return worker.fetch(new Request("https://ensis.test" + path, init), env, ctx);
  };
  return { get, log };
}
const bytes = async r => Buffer.from(await r.arrayBuffer());

test("Whole installer arrives as one intact file", async () => {
  const { get } = site();
  const r = await get("/dl/" + NAME);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Content-Length"), String(data.length));
  assert.equal(r.headers.get("Content-Disposition"), `attachment; filename="${NAME}"`);
  assert.equal(r.headers.get("Accept-Ranges"), "bytes");
  assert.equal(r.headers.get("ETag"), etag);
  assert.match(r.headers.get("Cache-Control"), /immutable/);
  assert.match(r.headers.get("Cache-Control"), /no-transform/);
  assert.ok((await bytes(r)).equals(data));
});

test("HEAD answers without reading any part", async () => {
  const { get, log } = site();
  const r = await get("/dl/" + NAME, { method: "HEAD" });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Content-Length"), String(data.length));
  assert.equal((await bytes(r)).length, 0);
  assert.deepEqual(log, [`/parts/${NAME}/index.json`]);
});

test("Interrupted downloads resume at any byte", async () => {
  const { get } = site();
  const last = data.length - 1;
  for (const [range, start, end] of [
    ["bytes=0-0", 0, 0], ["bytes=0-", 0, last], ["bytes=1000-", 1000, last], ["bytes=1500-", 1500, last],
    ["bytes=999-1000", 999, 1000], ["bytes=10-2500", 10, 2500], ["bytes=3400-99999", 3400, last], ["bytes=-7", last - 6, last],
    ["bytes=3000-3455", 3000, last], ["bytes=1000-1999", 1000, 1999],
  ]) {
    const r = await get("/dl/" + NAME, { headers: { Range: range } });
    assert.equal(r.status, 206, range);
    assert.equal(r.headers.get("Content-Range"), `bytes ${start}-${end}/${data.length}`, range);
    assert.equal(r.headers.get("Content-Length"), String(end - start + 1), range);
    assert.ok((await bytes(r)).equals(data.subarray(start, end + 1)), range);
  }
});

test("A resume only reads the parts it still needs", async () => {
  const { get, log } = site();
  await bytes(await get("/dl/" + NAME, { headers: { Range: "bytes=2500-" } }));
  assert.deepEqual(log.slice(1), [`/parts/${NAME}/002`, `/parts/${NAME}/003`]);
});

test("Ranges that cannot be served", async () => {
  const { get } = site();
  for (const range of [`bytes=${data.length}-`, "bytes=-0"]) {
    const r = await get("/dl/" + NAME, { headers: { Range: range } });
    assert.equal(r.status, 416, range);
    assert.equal(r.headers.get("Content-Range"), `bytes */${data.length}`);
  }
  for (const range of ["bytes=5-2", "bytes=0-1,5-6", "items=0-1", "bytes=-"]) {
    const r = await get("/dl/" + NAME, { headers: { Range: range } });
    assert.equal(r.status, 200, range + " is ignored");
    assert.ok((await bytes(r)).equals(data));
  }
});

test("A replaced installer is never glued onto an old half download", async () => {
  const { get } = site();
  const stale = await get("/dl/" + NAME, { headers: { Range: "bytes=1500-", "If-Range": '"other"' } });
  assert.equal(stale.status, 200);
  assert.ok((await bytes(stale)).equals(data));
  const same = await get("/dl/" + NAME, { headers: { Range: "bytes=1500-", "If-Range": etag } });
  assert.equal(same.status, 206);
  await bytes(same);
  assert.equal((await get("/dl/" + NAME, { headers: { "If-None-Match": etag } })).status, 304);
});

test("A missing part breaks the transfer instead of delivering a short file", async () => {
  const { get } = site({ without: ["002"] });
  await assert.rejects(bytes(await get("/dl/" + NAME)));
});

test("Everything else stays a plain static site", async () => {
  const { get, log } = site();
  assert.equal((await get("/dl/STARBLADE-Setup-0.0.1-win-x64.exe")).status, 404);
  assert.equal((await get("/dl/..%2F..%2Fsecret.zip")).status, 404);
  assert.equal((await get("/play/")).status, 404);
  assert.ok(log.includes("/play/"));
  assert.equal((await get("/dl/" + NAME, { method: "POST" })).status, 405);
});
