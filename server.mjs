import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.dirname(__filename);
const DEFAULT_PORT = Number(process.env.PORT || 4173);
const MAX_PORT_ATTEMPTS = Number(process.env.MAX_PORT_ATTEMPTS || 50);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".woff2": "font/woff2",
};

export function resolveRequestFile(rootDir, reqUrl = "/") {
  const root = path.resolve(rootDir);
  const rawPath = String(reqUrl || "/").split("?")[0].split("#")[0];
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { status: 400, error: "Bad Request" };
  }
  if (decoded.includes("\0")) return { status: 400, error: "Bad Request" };
  const normalized = decoded.replace(/\\/g, "/");
  const rel = normalized === "/" ? "index.html" : normalized.replace(/^\/+/, "");
  const file = path.resolve(root, rel);
  const relative = path.relative(root, file);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return { status: 403, error: "Forbidden" };
  }
  return { status: 200, file };
}

export function createStaticServer(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  return http.createServer((req, res) => {
    const resolved = resolveRequestFile(root, req.url);
    if (resolved.status !== 200) {
      res.writeHead(resolved.status, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(resolved.error);
      return;
    }
    const { file } = resolved;
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    if (!stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    const stream = fs.createReadStream(file);
    stream.on("error", () => {
      if (!res.headersSent) res.writeHead(500);
      res.end("Internal Server Error");
    });
    stream.pipe(res);
  });
}

export function startServer({
  root = DEFAULT_ROOT,
  port = DEFAULT_PORT,
  host = "127.0.0.1",
  maxAttempts = MAX_PORT_ATTEMPTS,
  open = !process.env.NO_OPEN,
} = {}) {
  const startPort = Number.isFinite(Number(port)) && Number(port) > 0 ? Math.floor(Number(port)) : 4173;
  const server = createStaticServer(root);

  return new Promise((resolve, reject) => {
    let attempt = 0;
    let currentPort = startPort;

    const onError = err => {
      if (err && err.code === "EADDRINUSE" && attempt < maxAttempts) {
        attempt++;
        currentPort = startPort + attempt;
        server.listen(currentPort, host);
        return;
      }
      server.off("listening", onListening);
      reject(err);
    };

    const onListening = () => {
      server.off("error", onError);
      const addr = server.address();
      const boundPort = typeof addr === "object" && addr ? addr.port : currentPort;
      const url = `http://${host}:${boundPort}/`;
      if (boundPort !== startPort) {
        console.log(`\n  ! 端口 ${startPort} 已被占用，已自动切换至 ${boundPort}`);
      }
      console.log(`\n  ✦ 星刃裂渊 STARBLADE 已启动: ${url}`);
      console.log("  按 Ctrl+C 停止服务器\n");
      if (open) {
        const cmd = process.platform === "darwin"
          ? `open "${url}"`
          : process.platform === "win32"
          ? `start "" "${url}"`
          : `xdg-open "${url}"`;
        exec(cmd);
      }
      resolve({ server, port: boundPort, startPort, url });
    };

    server.on("error", onError);
    server.once("listening", onListening);
    server.listen(currentPort, host);
  });
}

function isMainEntry() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === __filename;
  }
}

if (isMainEntry()) {
  startServer().catch(err => {
    console.error("STARBLADE 服务器启动失败:", err?.message || err);
    process.exit(1);
  });
}
