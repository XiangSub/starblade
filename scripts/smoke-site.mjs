// Opens the freshly built site in a real browser before it goes online: the download page must show and
// the game must start. Installed copies update from the same files, so a build that does not start stops here.
//   node scripts/smoke-site.mjs [dist/site]
// Needs only Google Chrome. Set CHROME to use another Chromium.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createStaticServer } from "../server.mjs";

const root = path.resolve(import.meta.dirname, "..");
const site = path.resolve(root, process.argv[2] || "dist/site");
const chrome = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(file => file && fs.existsSync(file));
if (!chrome) throw Error("Google Chrome not found. Set CHROME to a Chromium browser.");

const { version } = JSON.parse(fs.readFileSync(path.join(site, "latest.json"), "utf8"));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-smoke-"));
const server = createStaticServer(site);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

async function open(address) {
  const { stdout } = await promisify(execFile)(chrome, ["--headless=new", "--mute-audio", "--no-first-run", "--user-data-dir=" + profile,
    "--window-size=1440,860", "--virtual-time-budget=20000", "--dump-dom", base + address], { maxBuffer: 1e8, timeout: 90000 }).catch(error => {
    // Chrome sometimes hangs while closing, after it has already printed the whole page. The checks below still read that page.
    if (/Teardown watchdog expired/.test(error.stderr) && error.stdout?.trimEnd().endsWith("</html>")) return error;
    throw error;
  });
  return stdout;
}
try {
  const home = await open("/index.html");
  if (!home.includes(`v${version}`)) throw Error("The download page does not show v" + version);
  // src/main.js writes the version as its last step, after every module has loaded.
  const game = await open("/play/index.html");
  if (!game.includes(`>版本 v${version}<`)) throw Error("The game did not start. Open it with: node server.mjs");
  console.log(`Browser check passed: download page and game v${version}`);
} finally {
  server.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
