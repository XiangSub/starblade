// 把雨港的箫和水厂的水滴曲算成录音文件。旋律只用 src/music/theme.js 里那句主旋律，一个音都不改。只在 Mac 上跑（要用系统的 afconvert）
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/build-zone-music.mjs [harbor drops]   OUT=<目录>，默认 assets/music
// 每首前面多留两秒、后面多留一秒，循环点就是 2 秒和 2 秒加一整圈，回声会自然接到下一圈
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), root = new URL("../", import.meta.url).pathname;
const OUT = process.env.OUT || path.join(root, "assets/music"), FILES = { harbor: "harbor-explore", drops: "ice-drops" }, names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FILES);

const render = async name => {
  const { THEME_SCORE, THEME_CHORDS, CITY_ZONE_ARRANGEMENTS, ThemeSynthEngine } = await import("/src/music/theme.js"), { mulberry32 } = await import("/src/rng.js");
  const RATE = 48000, LEAD_IN = 2, TAIL = 1, STEPS = THEME_SCORE.BARS * 16, hz = m => 440 * 2 ** ((m - 69) / 12);
  const bpm = name === "harbor" ? CITY_ZONE_ARRANGEMENTS.harbor.bpm : 76, step = 60 / bpm / 4, loop = STEPS * step;
  // 连着算三圈，只留中间那圈：上一圈的回声已经在里面了
  const ac = new OfflineAudioContext(2, Math.round(loop * 3 * RATE), RATE), master = ac.createGain(); master.connect(ac.destination);

  // 水厂冷库的回声：又长又冷，越往后越闷；左右不一样，听着才有空间
  const room = ac.createConvolver(), wet = ac.createGain(), seconds = 5.2, ir = ac.createBuffer(2, RATE * seconds, RATE);
  for (let c = 0; c < 2; c++) { const r = mulberry32(31 + c), d = ir.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE, open = 0.9 * Math.exp(-t * 0.8) + 0.08; low += ((r() * 2 - 1) - low) * open; d[i] = t < 0.028 ? 0 : low * Math.exp(-t * 1.25); } }
  room.buffer = ir; room.connect(wet); wet.gain.value = 0.5; wet.connect(master);
  const echo = ac.createDelay(2), back = ac.createGain(), dull = ac.createBiquadFilter(); echo.delayTime.value = step * 3; back.gain.value = 0.36; dull.type = "lowpass"; dull.frequency.value = 2600; echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(room);

  // 一滴水：水下的小气泡在响。音高很快往上滑到位，然后像玻璃一样散掉；上面再叠一声更尖、滑得更快的「啵」
  const drop = (t, midi, vol, pan = 0, far = 0.5) => {
    const f = hz(midi), side = ac.createStereoPanner(), near = ac.createGain(), away = ac.createGain(); side.pan.value = pan; near.gain.value = 1 - far * 0.75; away.gain.value = 0.35 + far * 0.75; side.connect(near); near.connect(master); side.connect(away); away.connect(room); if (far < 0.8) side.connect(echo);
    const tone = (from, to, slide, peak, fade) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + slide); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.0018); g.gain.exponentialRampToValueAtTime(0.0001, t + fade); o.connect(g); g.connect(side); o.start(t); o.stop(t + fade + 0.02); };
    tone(f * 0.7, f, 0.02, vol, 0.55); tone(f * 2.76, f * 2.756, 0.02, vol * 0.26, 0.24); tone(f * 1.8, Math.min(9500, f * 6), 0.05, vol * 0.75, 0.075);
  };
  // 铺在底下的冷气：和弦慢慢鼓起来又落下去
  const pad = (t, notes, length, vol) => { for (const [i, m] of notes.entries()) for (const cents of [-6, 5]) { const o = ac.createOscillator(), g = ac.createGain(), soft = ac.createBiquadFilter(); o.type = "triangle"; o.frequency.value = hz(m); o.detune.value = cents; soft.type = "lowpass"; soft.frequency.value = 900; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + length * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + length * 1.15); o.connect(soft); soft.connect(g); const side = ac.createStereoPanner(); side.pan.value = (i - 1) * 0.5; g.connect(side); side.connect(master); side.connect(room); o.start(t); o.stop(t + length * 1.2); } };
  const SCALE = [69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93]; // A 小调五声，和主旋律同一套音
  const drips = (start, count, seed, vol, low) => { const r = mulberry32(seed); for (let i = 0; i < count; i++) drop(start + r() * loop, SCALE[low + Math.floor(r() * (SCALE.length - low))] + (r() < 0.5 ? 12 : 0), vol * (0.35 + r() * 0.65), r() * 1.6 - 0.8, 0.75 + r() * 0.25); };

  if (name === "harbor") {
    // 和线上听到的一样：平时那一档会削掉一些低音和高音
    const low = ac.createBiquadFilter(), high = ac.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 160; low.gain.value = -16; high.type = "highshelf"; high.frequency.value = 4200; high.gain.value = -7; low.connect(high); high.connect(master);
    const engine = new ThemeSynthEngine({ ctx: ac, bgmGain: low, layers: { applied: { drums: false, bass: false, lowHp: false } } }); engine.mode = engine.playMode = "explore"; engine.setZone("harbor"); engine.playZone = "harbor"; engine._ensureResources(ac);
    for (let s = 0; s < STEPS * 3 - 1; s++) engine._triggerStep(s % STEPS, s * step + 0.005, step);
  }
  for (let turn = 0; turn < 3 && name === "drops"; turn++) {
    const at = turn * loop, bar = step * 16;
    for (let b = 0; b < THEME_SCORE.BARS; b++) pad(at + b * bar, THEME_CHORDS[b % 4], bar, 0.009);
    for (const n of THEME_SCORE.notes) { const t = at + (n.bar * 16 + n.step) * step; drop(t, n.m, 0.34, Math.sin(n.bar * 1.7 + n.step) * 0.4, 0.3); if (n.lenSteps >= 4) drop(t + step * 2, n.m + 12, 0.07, -0.5, 0.7); }
    drips(at, 34, 8, 0.1, 5); // 远处零零星星的滴水
  }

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
  for (const name of names) {
    if (!FILES[name]) throw Error(`没有这一首：${name}`);
    const { text, rate, bpm, start, end } = await page.evaluate(render, name), temp = path.join(tmpdir(), `${FILES[name]}.wav`);
    writeFileSync(temp, wav(Buffer.from(text, "base64"), rate));
    execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "128000", temp, path.join(OUT, `${FILES[name]}.m4a`)]); rmSync(temp);
    console.log(JSON.stringify({ file: `${FILES[name]}.m4a`, bpm, start, end }));
  }
} finally { await browser.close(); server.close(); }
