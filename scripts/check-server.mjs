// V0097 server.mjs 启动稳定性自动化测试：
// 1. 仓库路径与请求路径同时包含中文与空格时正常启动并返回 UTF-8 文件，拦截路径穿越与非法编码。
// 2. 指定端口（及连续下一个端口）被占用时自动切换到下一个可用端口并打印真实地址。
// 3. 默认仓库启动耗时 < 1 秒且正常返回首页与拆分后的核心模块。
// 用法：node scripts/check-server.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import http from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function spawnServer(scriptPath, cwd, port) {
  const t0 = performance.now();
  const child = spawn(process.execPath, [scriptPath], {
    cwd,
    env: { ...process.env, PORT: String(port), NO_OPEN: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return new Promise((resolve, reject) => {
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Server timed out starting: out=${out} err=${err}`));
    }, 8000);
    child.stdout.on("data", chunk => {
      out += chunk.toString("utf8");
      const m = out.match(/http:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve({ child, port: Number(m[1]), out, startMs: +(performance.now() - t0).toFixed(1) });
      }
    });
    child.stderr.on("data", chunk => { err += chunk.toString("utf8"); });
    child.once("exit", code => {
      clearTimeout(timer);
      reject(new Error(`Server exited early (${code}): out=${out} err=${err}`));
    });
  });
}

function occupyPort(port) {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(port, "127.0.0.1", () => resolve(s));
  });
}

async function main() {
  // 1. Test Chinese + Space directory AND Chinese + Space asset URL
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-v0097-"));
  const cjkDir = path.join(tmpBase, "星刃 裂渊 测试目录");
  const subDir = path.join(cjkDir, "资源 文件夹");
  fs.mkdirSync(subDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, "server.mjs"), path.join(cjkDir, "server.mjs"));
  fs.writeFileSync(path.join(cjkDir, "index.html"), "<!doctype html><title>星刃测试</title>", "utf8");
  fs.writeFileSync(path.join(subDir, "中文 文件.json"), JSON.stringify({ ok: true, name: "星刃裂渊" }), "utf8");
  fs.writeFileSync(path.join(tmpBase, "outside.txt"), "OUTSIDE_SECRET", "utf8");

  const rawGetStatus = (port, rawPath) => new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: rawPath, method: "GET" }, res => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", reject);
    req.end();
  });

  let srv1, srv2, srv3;
  const blockers = [];
  try {
    const p1 = 16100 + Math.floor(Math.random() * 200);
    srv1 = await spawnServer(path.join(cjkDir, "server.mjs"), cjkDir, p1);
    const rIndex = await fetch(`http://127.0.0.1:${srv1.port}/`);
    assert.equal(rIndex.status, 200);
    assert.ok((await rIndex.text()).includes("星刃测试"));

    const encodedUrl = `http://127.0.0.1:${srv1.port}/${encodeURIComponent("资源 文件夹")}/${encodeURIComponent("中文 文件.json")}`;
    const rCjk = await fetch(encodedUrl);
    assert.equal(rCjk.status, 200);
    const json = await rCjk.json();
    assert.equal(json.ok, true);
    assert.equal(json.name, "星刃裂渊");

    const rTraversalStatus = await rawGetStatus(srv1.port, "/%2e%2e/outside.txt");
    assert.equal(rTraversalStatus, 403, `Expected 403 for traversal, got ${rTraversalStatus}`);

    const rBadStatus = await rawGetStatus(srv1.port, "/%E0%A4%A");
    assert.equal(rBadStatus, 400);

    // 2. Test occupied port fallback (occupy basePort AND basePort + 1 -> must bind basePort + 2!)
    const p2 = 16400 + Math.floor(Math.random() * 200);
    blockers.push(await occupyPort(p2));
    blockers.push(await occupyPort(p2 + 1));
    srv2 = await spawnServer(path.join(ROOT, "server.mjs"), ROOT, p2);
    assert.equal(srv2.port, p2 + 2, `Expected port fallback to ${p2 + 2}, got ${srv2.port}`);
    assert.ok(srv2.out.includes(String(p2 + 2)), "Output did not mention fallback port");
    const rFallback = await fetch(`http://127.0.0.1:${srv2.port}/`);
    assert.equal(rFallback.status, 200);

    // 3. Test repo root fast startup (< 1000ms) + split modules served cleanly
    const p3 = 16700 + Math.floor(Math.random() * 200);
    srv3 = await spawnServer(path.join(ROOT, "server.mjs"), ROOT, p3);
    assert.ok(srv3.startMs < 1000, `Startup took ${srv3.startMs}ms (limit 1000ms)`);
    const rMod = await fetch(`http://127.0.0.1:${srv3.port}/src/game/flow.js`);
    assert.equal(rMod.status, 200);

    console.log(JSON.stringify({
      cjkDirOk: true,
      cjkUrlOk: true,
      traversalBlocked: rTraversalStatus,
      badUriBlocked: rBadStatus,
      portFallback: { requested: p2, occupied: [p2, p2 + 1], bound: srv2.port },
      repoStartMs: srv3.startMs,
    }, null, 2));
    console.log("V0097 server.mjs Chinese/space paths & port fallback check PASSED!");
  } finally {
    srv1?.child?.kill();
    srv2?.child?.kill();
    srv3?.child?.kill();
    for (const b of blockers) b.close();
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

await main();
