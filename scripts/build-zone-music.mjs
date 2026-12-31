// 把雨港的箫（src/music/theme.js 的合成器编曲）算成录音文件，这样才能和别的区慢慢接过去。只在 Mac 上跑（要用系统的 afconvert）
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/build-zone-music.mjs   OUT=<目录>，默认 assets/music
// 前面多留两秒、后面多留一秒，循环点就是 2 秒和 2 秒加一整圈，回声会自然接到下一圈
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), root = new URL("../", import.meta.url).pathname;
const OUT = process.env.OUT || path.join(root, "assets/music"), FILE = "harbor-explore";

const render = async () => {
  const { THEME_SCORE, CITY_ZONE_ARRANGEMENTS, ThemeSynthEngine } = await import("/src/music/theme.js");
  const RATE = 48000, LEAD_IN = 2, TAIL = 1, STEPS = THEME_SCORE.BARS * 16;
  const { bpm } = CITY_ZONE_ARRANGEMENTS.harbor, step = 60 / bpm / 4, loop = STEPS * step;
  // 连着算三圈，只留中间那圈：上一圈的回声已经在里面了
  const ac = new OfflineAudioContext(2, Math.round(loop * 3 * RATE), RATE), master = ac.createGain(); master.connect(ac.destination);

  // 和线上听到的一样：平时那一档会削掉一些低音和高音
  const low = ac.createBiquadFilter(), high = ac.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 160; low.gain.value = -16; high.type = "highshelf"; high.frequency.value = 4200; high.gain.value = -7; low.connect(high); high.connect(master);
  const engine = new ThemeSynthEngine({ ctx: ac, bgmGain: low, layers: { applied: { drums: false, bass: false, lowHp: false } } }); engine.mode = engine.playMode = "explore"; engine.setZone("harbor"); engine.playZone = "harbor"; engine._ensureResources(ac);
  for (let s = 0; s < STEPS * 3 - 1; s++) engine._triggerStep(s % STEPS, s * step + 0.005, step);
  const done = await ac.startRendering(), from = Math.round((loop - LEAD_IN) * RATE), length = Math.round((LEAD_IN + loop + TAIL) * RATE), L = done.getChannelData(0), R = done.getChannelData(1);
  let peak = 0; for (let i = from; i < from + length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const pcm = new Int16Array(length * 2), k = 0.84 / peak * 32767; for (let i = 0; i < length; i++) { pcm[i * 2] = L[from + i] * k; pcm[i * 2 + 1] = R[from + i] * k; }
  const bytes = new Uint8Array(pcm.buffer); let text = ""; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { text: btoa(text), rate: RATE, bpm, start: LEAD_IN, end: +(LEAD_IN + loop).toFixed(6) };
};

const wav = (data, rate) => { const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40); return Buffer.concat([h, data]); };
const server = createStaticServer(root); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage(); page.on("pageerror", e => console.error(e.message)); await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const { text, rate, bpm, start, end } = await page.evaluate(render), temp = path.join(tmpdir(), `${FILE}.wav`);
  writeFileSync(temp, wav(Buffer.from(text, "base64"), rate));
  execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "128000", temp, path.join(OUT, `${FILE}.m4a`)]); rmSync(temp);
  console.log(JSON.stringify({ file: `${FILE}.m4a`, bpm, start, end }));
} finally { await browser.close(); server.close(); }
