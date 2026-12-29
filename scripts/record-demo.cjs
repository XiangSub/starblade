// Automated 60fps Live Gameplay Demo Video (.webm) + Animated GitHub GIF + 4 HD Showcase Screenshots
// Zero external dependencies (no ffmpeg needed): uses Electron Chromium MediaRecorder + pure-Node LZW GIF89a encoder!
const { app, BrowserWindow, ipcMain } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const MEDIA_DIR = path.join(ROOT, "docs", "media");
fs.mkdirSync(MEDIA_DIR, { recursive: true });

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

function startStaticServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
      const filePath = path.join(ROOT, rel);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

// --- Pure-Node High-Speed Cyber-Neon GIF89a Animated Encoder ---
function buildNeonPalette() {
  // 216 standard 6x6x6 cube + 40 curated cyber-neon / dark-abyss accents = 256 colors!
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  const levels = [0, 51, 102, 153, 204, 255];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx * 3] = levels[r];
        pal[idx * 3 + 1] = levels[g];
        pal[idx * 3 + 2] = levels[b];
        idx++;
      }
    }
  }
  const extras = [
    [4, 6, 11], [7, 11, 20], [10, 17, 30], [15, 25, 44], [22, 36, 62],
    [30, 48, 78], [16, 20, 32], [24, 30, 46], [38, 46, 68], [56, 70, 96],
    [56, 242, 255], [20, 184, 225], [141, 247, 255], [56, 189, 248], [125, 211, 252],
    [245, 196, 81], [255, 224, 128], [255, 159, 28], [251, 146, 60], [249, 115, 22],
    [255, 59, 107], [225, 29, 72], [255, 112, 148], [255, 92, 51], [190, 24, 68],
    [192, 132, 252], [168, 85, 247], [139, 92, 246], [244, 114, 182], [216, 180, 254],
    [30, 215, 96], [16, 185, 129], [134, 239, 172], [0, 245, 212], [20, 140, 90],
    [148, 163, 184], [203, 213, 225], [241, 246, 252], [180, 30, 50], [12, 48, 66],
  ];
  for (const [r, g, b] of extras) {
    pal[idx * 3] = r;
    pal[idx * 3 + 1] = g;
    pal[idx * 3 + 2] = b;
    idx++;
  }
  // Build fast 32x32x32 RGB555 -> palette index LUT
  const lut = new Uint8Array(32768);
  for (let r5 = 0; r5 < 32; r5++) {
    const r = (r5 << 3) | (r5 >> 2);
    for (let g5 = 0; g5 < 32; g5++) {
      const g = (g5 << 3) | (g5 >> 2);
      for (let b5 = 0; b5 < 32; b5++) {
        const b = (b5 << 3) | (b5 >> 2);
        let best = 0, bestD = 1e9;
        for (let i = 0; i < 256; i++) {
          const dr = r - pal[i * 3];
          const dg = g - pal[i * 3 + 1];
          const db = b - pal[i * 3 + 2];
          const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (d < bestD) { bestD = d; best = i; }
        }
        lut[(r5 << 10) | (g5 << 5) | b5] = best;
      }
    }
  }
  return { pal, lut };
}

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out = [];
  let bitBuf = 0, bitCnt = 0;
  let subBlock = [];

  const flushSub = () => {
    if (subBlock.length > 0) {
      out.push(subBlock.length, ...subBlock);
      subBlock = [];
    }
  };
  const emit = (code, size) => {
    bitBuf |= code << bitCnt;
    bitCnt += size;
    while (bitCnt >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) flushSub();
      bitBuf >>= 8;
      bitCnt -= 8;
    }
  };

  // Fast flat hash table (16384 slots) for LZW (prefix << 8 | suffix)
  const TABLE_SIZE = 16384;
  const keys = new Int32Array(TABLE_SIZE);
  const vals = new Int16Array(TABLE_SIZE);
  const resetTable = () => { keys.fill(-1); };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  resetTable();
  emit(clearCode, codeSize);

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    let slot = ((key * 2654435761) >>> 18) & (TABLE_SIZE - 1);
    let found = -1;
    while (keys[slot] !== -1) {
      if (keys[slot] === key) { found = vals[slot]; break; }
      slot = (slot + 1) & (TABLE_SIZE - 1);
    }
    if (found !== -1) {
      prefix = found;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        keys[slot] = key;
        vals[slot] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode, codeSize);
        resetTable();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }
  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCnt > 0) {
    subBlock.push(bitBuf & 0xff);
  }
  flushSub();
  out.push(0); // block terminator
  return Buffer.from(out);
}

function encodeAnimatedGif(framesRgba, width, height, delayCs = 11) {
  const { pal, lut } = buildNeonPalette();
  const parts = [];
  const u16 = v => Buffer.from([v & 0xff, (v >> 8) & 0xff]);

  // Header + Logical Screen Descriptor (Global Color Table 256 colors)
  parts.push(Buffer.from("GIF89a"));
  parts.push(u16(width), u16(height));
  parts.push(Buffer.from([0xf7, 0x00, 0x00])); // GCT flag=1, color res=7, sort=0, size=7 (256)
  parts.push(Buffer.from(pal));

  // Netscape 2.0 Application Extension (Infinite Loop)
  parts.push(Buffer.from([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
  ]));

  const indices = new Uint8Array(width * height);
  for (const rgba of framesRgba) {
    for (let p = 0, q = 0; p < indices.length; p++, q += 4) {
      const r5 = rgba[q] >> 3;
      const g5 = rgba[q + 1] >> 3;
      const b5 = rgba[q + 2] >> 3;
      indices[p] = lut[(r5 << 10) | (g5 << 5) | b5];
    }
    // Graphics Control Extension
    parts.push(Buffer.from([0x21, 0xf9, 0x04, 0x04, delayCs & 0xff, (delayCs >> 8) & 0xff, 0x00, 0x00]));
    // Image Descriptor
    parts.push(Buffer.from([0x2c]), u16(0), u16(0), u16(width), u16(height), Buffer.from([0x00]));
    // Min LZW Code Size + Compressed Data
    parts.push(Buffer.from([8]), lzwEncode(indices, 8));
  }
  parts.push(Buffer.from([0x3b])); // GIF Trailer
  return Buffer.concat(parts);
}

const wait = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const { server, port } = await startStaticServer();
  ipcMain.handle("starblade:set-title", () => {});

  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    useContentSize: true,
    show: false,
    backgroundColor: "#06080f",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  const errors = [];
  win.webContents.on("console-message", (_e, level, msg) => {
    if (level >= 2) errors.push(msg);
  });
  win.webContents.on("page-title-updated", e => e.preventDefault());

  await win.loadURL(`http://127.0.0.1:${port}/index.html`);
  await win.webContents.executeJavaScript(`
    new Promise(resolve => {
      const t = setInterval(() => {
        if (window.__STARBLADE__?.sprites?.isAllReady() && window.__STARBLADE_HORDE__ && window.__STARBLADE_HUB__) {
          clearInterval(t);
          resolve(true);
        }
      }, 60);
    })
  `);
  await wait(350);

  // Give plenty of demo shards so skins/wardrobe look rich
  await win.webContents.executeJavaScript(`
    window.__STARBLADE__.meta.data.shards = Math.max(window.__STARBLADE__.meta.data.shards, 520);
    window.__STARBLADE__.meta.save();
    window.__STARBLADE__.ui.syncMeta(window.__STARBLADE__.meta);
  `);
  await wait(240);

  // Screenshot 1: Title Screen (6 Weapons + 4 Difficulties + AI Key Art + Non-Stop Carnage)
  const titleImg = await win.webContents.capturePage();
  fs.writeFileSync(path.join(MEDIA_DIR, "shot-title.png"), titleImg.toPNG());
  console.log("Captured docs/media/shot-title.png");

  // Screenshot 4: Overdrive Cyber Hub (8 Skins + DIY RGB Studio + 6 Weapon Preview)
  await win.webContents.executeJavaScript(`window.__STARBLADE_HUB__.toggle(true);`);
  await wait(360);
  const hubImg = await win.webContents.capturePage();
  fs.writeFileSync(path.join(MEDIA_DIR, "shot-hub.png"), hubImg.toPNG());
  console.log("Captured docs/media/shot-hub.png");

  await win.webContents.executeJavaScript(`window.__STARBLADE_HUB__.toggle(false);`);
  await wait(160);

  // Start Live Choreographed 60fps Video + Animated GIF Capture!
  const GIF_W = 540, GIF_H = 304;
  await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__;
      const horde = window.__STARBLADE_HORDE__;
      g.audio.muted = true; // silent during automated recording

      // Select Abyssal Scythe + Equip Bolt Arc drone for fireworks!
      g.selectWeapon("scythe");
      horde.start();

      // Grant juicy starter upgrades for instant visual fireworks (Lightning + Wave + Comet + Orbit Blades + Nova)
      const p = g.player;
      p.hp = p.maxHp = 260;
      p.mods.lightning = 2;
      p.mods.wave = 2;
      p.mods.comet = 1;
      p.mods.orbitBlades = 2;
      p.mods.frost = 1;
      p.dmgMult = 1.65;
      p.atkSpeedMult = 1.35;
      p.energy = 85;
      g.ui.syncRelics([
        { id: "lightning", name: "雷霆链刃", icon: "lightning", rank: 2 },
        { id: "wave", name: "真空剑波", icon: "wave", rank: 2 },
        { id: "comet", name: "星陨坠击", icon: "comet", rank: 1 },
        { id: "orbit", name: "浮游星刃", icon: "blade", rank: 2 },
      ], ["thunder_wave"]);
      p.synergies.add("thunder_wave");

      // Spawn a rich cluster of barrels & enemies for immediate action!
      for (let i = 0; i < 3; i++) {
        g.barrels.push({ id: "dm" + i, x: p.x + (i - 1) * 145, y: p.y - 120, r: 19, hp: 20, maxHp: 20, hitFlash: 0 });
      }

      // Setup 60fps MediaRecorder on live game canvas
      const canvas = document.getElementById("game-canvas");
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm;codecs=vp8";
      const stream = canvas.captureStream(60);
      const chunks = [];
      const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_500_000 });
      mr.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      mr.start(250);

      // Setup offscreen downscaler for animated GitHub GIF frames
      const gifCanvas = document.createElement("canvas");
      gifCanvas.width = ${GIF_W};
      gifCanvas.height = ${GIF_H};
      const gifCtx = gifCanvas.getContext("2d", { willReadFrequently: true });
      const gifFrames = [];

      // Autonomous Pro-Player AI Pilot (dodges, slashes, parries, dashes, swaps weapons!)
      const startMs = performance.now();
      let scene = 0;
      let lastSwap = 0;
      const aiTimer = setInterval(() => {
        if (g.mode !== "playing") return;
        const elapsed = (performance.now() - startMs) / 1000;
        p.hp = Math.max(p.hp, p.maxHp * 0.85); // never die mid-showcase
        // Dismiss big stage intro banner cleanly at 2.0s so action screenshots are unobstructed!
        if (elapsed > 2.0 && elapsed < 2.2) {
          document.getElementById("stage-banner")?.classList.add("hidden");
        }

        // Scene transitions for maximum showcase variety!
        if (elapsed > 3.6 && scene === 0) {
          scene = 1;
          g.selectWeapon("chakram");
          g.vfx.addRing(p.x, p.y, 130, "#1ed760", 6, 0.3);
          g.vfx.addText(p.x, p.y - 52, "⚔ 相位回旋刃 · PHASE CHAKRAM", "#1ed760", 24, -44, 1.0);
          horde._showQuickChoices();
        } else if (elapsed > 7.2 && scene === 1) {
          scene = 2;
          if (horde.pendingChoices) horde.pickQuick(0);
          g.selectWeapon("gauntlets");
          g.vfx.addRing(p.x, p.y, 150, "#fb923c", 7, 0.32);
          g.vfx.addText(p.x, p.y - 52, "⚔ 裂星重拳 · NOVA GAUNTLETS", "#fb923c", 24, -44, 1.0);
          // Summon 3rd Apex Boss: ORBITAL CARRIER with Showcase Boss HP so all its patterns shine!
          horde._spawnBossInvasion();
          const carrier = g.enemies.find(e => e.isCarrier);
          if (carrier) {
            carrier.hp = carrier.maxHp = 8800;
            carrier.x = g.arenaW * 0.56;
            carrier.y = g.arenaH * 0.34;
            carrier.state = "carpetBomb";
            carrier.stateTimer = 0.05;
            g.bossCapacity = carrier.maxHp;
          }
          setTimeout(() => document.getElementById("stage-banner")?.classList.add("hidden"), 900);
        } else if (elapsed > 11.4 && scene === 2) {
          scene = 3;
          g.selectWeapon("lance");
          p.energy = 100;
          g._tryUlt(); // Unleash Q Starburst Supernova!
          g.vfx.addText(p.x, p.y - 68, "✦ STARBURST SUPERNOVA!", "#f5c451", 28, -50, 1.1);
        }

        // Keep Carrier alive during Scene 2 so shot-carrier.png & video show full Boss fight!
        const liveCarrier = g.enemies.find(e => e.isCarrier);
        if (liveCarrier && elapsed < 11.2) {
          liveCarrier.hp = Math.max(liveCarrier.hp, liveCarrier.maxHp * 0.42);
        }

        // Aim at nearest enemy (or barrel first in Scene 0!)
        let target = null;
        if (scene === 0 && g.barrels.length > 0) target = g.barrels[0];
        if (!target && g.enemies.length > 0) {
          target = g.enemies.reduce((best, e) => (!best || Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y)) ? e : best, null);
        }
        if (target) {
          const dx = target.x - p.x, dy = target.y - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          p.aimAngle = Math.atan2(dy, dx);

          // Orbit/approach movement via velocity keys simulation
          g.keys.clear();
          const idealDist = g.weapon.id === "chakram" ? 210 : g.weapon.id === "lance" ? 190 : 88;
          const strafe = Math.sin(elapsed * 2.4) > 0 ? 1 : -1;
          const moveAng = dist > idealDist ? p.aimAngle : p.aimAngle + strafe * 1.45;
          const mx = Math.cos(moveAng), my = Math.sin(moveAng);
          if (mx > 0.25) g.keys.add("KeyD"); else if (mx < -0.25) g.keys.add("KeyA");
          if (my > 0.25) g.keys.add("KeyS"); else if (my < -0.25) g.keys.add("KeyW");

          // Continuous slashing!
          g.mouseDown = true;
          g._trySlash();

          // Parry incoming bullets automatically!
          const closeBullet = g.bullets.find(b => !b.friendly && Math.hypot(b.x - p.x, b.y - p.y) < 120);
          if (closeBullet) g._tryParry();
          else if (dist > 260 && p.dashes > 0 && elapsed - lastSwap > 0.85) {
            lastSwap = elapsed;
            g._tryDash();
          }
        }
      }, 65);

      // Capture 1 frame every 135ms (~7.4 fps, ~100 frames over 13.8s!) for ultra-compact smooth GitHub GIF
      const gifTimer = setInterval(() => {
        gifCtx.drawImage(canvas, 0, 0, ${GIF_W}, ${GIF_H});
        const imgData = gifCtx.getImageData(0, 0, ${GIF_W}, ${GIF_H});
        // Base64 encode raw RGBA Uint8Array (actually faster to store Uint8Array in window and pull chunked)
        gifFrames.push(imgData.data);
      }, 135);

      window.__DEMO_REC__ = {
        mr, chunks, aiTimer, gifTimer, gifFrames,
        stop() {
          clearInterval(aiTimer);
          clearInterval(gifTimer);
          g.keys.clear();
          g.mouseDown = false;
          return new Promise(resolve => {
            mr.onstop = async () => {
              const blob = new Blob(chunks, { type: "video/webm" });
              const buf = await blob.arrayBuffer();
              const bytes = new Uint8Array(buf);
              let bin = "";
              const step = 0x8000;
              for (let i = 0; i < bytes.length; i += step) {
                bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
              }
              resolve({ webmB64: btoa(bin), frameCount: gifFrames.length, webmBytes: bytes.length });
            };
            mr.stop();
          });
        },
        getGifFrameB64(idx) {
          const arr = gifFrames[idx];
          if (!arr) return null;
          let bin = "";
          const step = 0x8000;
          for (let i = 0; i < arr.length; i += step) {
            bin += String.fromCharCode.apply(null, arr.subarray(i, i + step));
          }
          return btoa(bin);
        },
      };
    })();
  `);

  // Capture Screenshot 2 during Scene 2 (Chakram + Non-Stop Carnage + Quick [1][2][3] Bar, zero intro banner!)
  await wait(4800);
  const carnageImg = await win.webContents.capturePage();
  fs.writeFileSync(path.join(MEDIA_DIR, "shot-carnage.png"), carnageImg.toPNG());
  console.log("Captured docs/media/shot-carnage.png");

  // Capture Screenshot 3 during Scene 3 (3rd Boss Orbital Carrier hull clear + active Carpet-Bomb Rings + Boss HUD Portrait!)
  await wait(3800);
  await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__;
      const c = g.enemies.find(e => e.isCarrier);
      if (c) {
        c.hitFlash = 0;
        c.staggerTimer = 0;
        c.x = g.arenaW * 0.54;
        c.y = g.arenaH * 0.34;
        c.bombTargets = [
          { x: g.player.x + 150, y: g.player.y - 30, r: 90, timer: 0.28, maxTimer: 1.0 },
          { x: g.player.x - 150, y: g.player.y + 70, r: 90, timer: 0.48, maxTimer: 1.0 },
          { x: c.x + 210, y: c.y + 165, r: 90, timer: 0.68, maxTimer: 1.0 },
          { x: c.x - 210, y: c.y + 150, r: 90, timer: 0.16, maxTimer: 1.0 },
        ];
        g.vfx.addBeam(c.x - 210, 12, c.x - 210, c.y + 150, "#ff3b6b", 34, 0.36);
        g.vfx.addRing(c.x - 210, c.y + 150, 108, "#f5c451", 7, 0.36);
      }
      g.enemies.forEach(e => { e.hitFlash = 0; });
    })();
  `);
  await wait(90);
  const carrierImg = await win.webContents.capturePage();
  fs.writeFileSync(path.join(MEDIA_DIR, "shot-carrier.png"), carrierImg.toPNG());
  console.log("Captured docs/media/shot-carrier.png");

  // Let Scene 4 (Railgun Lance + Q Starburst Supernova) finish!
  await wait(4800);

  const result = await win.webContents.executeJavaScript(`window.__DEMO_REC__.stop()`);
  const webmBuf = Buffer.from(result.webmB64, "base64");
  const webmPath = path.join(MEDIA_DIR, "starblade-demo.webm");
  fs.writeFileSync(webmPath, webmBuf);
  console.log(`Saved ${webmPath} (${(webmBuf.length / 1024 / 1024).toFixed(2)} MB)`);

  // Pull up to 96 captured RGBA frames & encode crisp animated GitHub GIF!
  const take = Math.min(result.frameCount, 96);
  const framesRgba = [];
  for (let i = 0; i < take; i++) {
    const b64 = await win.webContents.executeJavaScript(`window.__DEMO_REC__.getGifFrameB64(${i})`);
    if (b64) framesRgba.push(Buffer.from(b64, "base64"));
  }
  console.log(`Encoding ${framesRgba.length} frames (${GIF_W}x${GIF_H}) into docs/media/starblade-preview.gif ...`);
  const gifBuf = encodeAnimatedGif(framesRgba, GIF_W, GIF_H, 12);
  const gifPath = path.join(MEDIA_DIR, "starblade-preview.gif");
  fs.writeFileSync(gifPath, gifBuf);
  console.log(`Saved ${gifPath} (${(gifBuf.length / 1024 / 1024).toFixed(2)} MB)`);

  if (errors.length) console.error("Console errors during demo:", errors);
  server.close();
  app.quit();
});
