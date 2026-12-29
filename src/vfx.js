import { fxRandom } from "./rng.js";
import { ObjectPool } from "./pool.js";
// Starblade High-FPS VFX & Neon Glow Engine
// Features: Dual-pass half-res bloom, persistent scorch decals, tapered plasma slash ribbons,
// procedural jagged lightning arcs, geometric shatter shards, bouncing sparks, shockwaves,
// directional spring camera shake, chromatic flash, object pooling (V0094), and crisp combat callouts.

const MAX_SHOUTS = 3, MAX_TEXTS = 22, CROWDED_TEXTS = 9, BIG_NUMBER = 20; // 飘字上限；挤的时候不再冒小伤害数字

export class VfxEngine {
  constructor(arenaW, arenaH) {
    this.arenaW = arenaW;
    this.arenaH = arenaH;

    // Persistent floor decal buffer (ember scorch marks, dash skids, shatter burns)
    this.decalCanvas = document.createElement("canvas");
    this.decalCanvas.width = arenaW;
    this.decalCanvas.height = arenaH;
    this.decalCtx = this.decalCanvas.getContext("2d");

    // Half-resolution bloom buffer for real shader-like neon glow at 120fps
    this.bloomScale = 0.35;
    this.bloomCanvas = document.createElement("canvas");
    this.bloomCtx = this.bloomCanvas.getContext("2d");
    this.blurCanvas = document.createElement("canvas");
    this.blurCtx = this.blurCanvas.getContext("2d");

    // Object pools (V0094: zero-GC reuse for particles, shockwave rings, and floating texts)
    this.particlePool = new ObjectPool(
      () => ({ type: "spark", x: 0, y: 0, vx: 0, vy: 0, size: 2, len: 0, color: "#fff", life: 0, maxLife: 0, drag: 4, rot: undefined, vrot: 0 }),
      p => { p.rot = undefined; p.vrot = 0; p.len = 0; p.life = 0; },
      { prewarm: 640, maxSize: 1024 }
    );
    this.ringPool = new ObjectPool(
      () => ({ x: 0, y: 0, r: 0, startR: 0, maxR: 0, color: "#fff", width: 4, life: 0, maxLife: 0 }),
      r => { r.life = 0; },
      { prewarm: 96, maxSize: 256 }
    );
    this.textPool = new ObjectPool(
      () => ({ x: 0, y: 0, text: "", color: "#fff", size: 18, vy: 0, life: 0, maxLife: 0, scale: 1 }),
      t => { t.text = ""; t.life = 0; },
      { prewarm: 64, maxSize: 128 }
    );

    // Object arrays
    this.particles = [];
    this.impacts = [];
    this.shakePhase = 0;
    this.soft = false;
    this.slashes = [];
    this.rings = [];
    this.bolts = [];
    this.ghosts = [];
    this.texts = [];
    this.labels = new Map();
    this.labelPixels = 0;
    this.beams = [];
    this.deaths = [];

    // Camera juice state
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeMag = 0;
    this.shakeDirX = 0;
    this.shakeDirY = 0;
    this.flashAlpha = 0;
    this.flashColor = "#ffffff";
    this.chromaTimer = 0;
    this.hasDecals = false;
    this.decalFadeAcc = 0;
    this.decalAge = 0;
    this.quality = "high";
    this.shakeEnabled = true;
    this.flashEnabled = true;
  }

  // Keep fades and compositing local to the part of a large map that has actually burned.
  markDecal(x, y, radius, x2 = x, y2 = y) {
    const left = Math.floor(Math.min(x, x2) - radius);
    const top = Math.floor(Math.min(y, y2) - radius);
    const right = Math.ceil(Math.max(x, x2) + radius);
    const bottom = Math.ceil(Math.max(y, y2) + radius);
    const b = this.decalBounds;
    if (!this.hasDecals) this.decalBounds = { left, top, right, bottom };
    else {
      b.left = Math.min(b.left, left); b.top = Math.min(b.top, top);
      b.right = Math.max(b.right, right); b.bottom = Math.max(b.bottom, bottom);
    }
    this.hasDecals = true;
    this.decalAge = 0;
  }

  drawDecals(ctx, cx, cy, rx, ry) {
    if (!this.hasDecals) return;
    const b = this.decalBounds;
    const x = Math.max(b.left, Math.floor(cx - rx), 0);
    const y = Math.max(b.top, Math.floor(cy - ry), 0);
    const w = Math.min(b.right, Math.ceil(cx + rx), this.arenaW) - x;
    const h = Math.min(b.bottom, Math.ceil(cy + ry), this.arenaH) - y;
    if (w > 0 && h > 0) ctx.drawImage(this.decalCanvas, x, y, w, h, x, y, w, h);
  }

  setQuality(q) {
    this.quality = ["high", "medium", "low"].includes(q) ? q : "high";
    this.resizeBloom(this.viewW || 1440, this.viewH || 860);
  }

  resizeBloom(w, h) {
    this.viewW = w; this.viewH = h;
    // Only the blurred light buffer is bounded. Radii stay in screen pixels.
    const medium = this.quality === "medium";
    const scale = this.quality === "low" ? 0.22 : medium ? 0.28 : 0.35;
    this.bloomScale = Math.min(scale, (medium ? 400 : 480) / Math.max(w, h));
    const bw = Math.max(160, Math.round(w * this.bloomScale));
    const bh = Math.max(90, Math.round(h * this.bloomScale));
    if (this.bloomCanvas.width !== bw || this.bloomCanvas.height !== bh) {
      this.bloomCanvas.width = bw;
      this.bloomCanvas.height = bh;
      this.blurCanvas.width = bw;
      this.blurCanvas.height = bh;
      this.blurCtx.filter = "blur(" + 9 * this.bloomScale + "px)";
    }
  }

  // strength 是泛光的浓度。用滤色而不是相加：叠再多层也只会变亮，不会一下烧成纯白
  compositeBloom(ctx, width, height, strength = 0.68) {
    // 低画质关闭泛光合成；均衡画质略降低泛光强度
    if (this.quality === "low") return;
    // Blur before scaling, so the filter touches ~12% as many pixels at DPR 1.
    this.blurCtx.clearRect(0, 0, this.blurCanvas.width, this.blurCanvas.height);
    this.blurCtx.drawImage(this.bloomCanvas, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = strength * (this.quality === "medium" ? 0.78 : 1);
    ctx.drawImage(this.blurCanvas, 0, 0, width, height);
    ctx.restore();
  }

  setArena(width, height) {
    this.hasDecals = false;
    this.decalAge = 0;
    this.decalFadeAcc = 0;
    this.arenaW = this.decalCanvas.width = width;
    this.arenaH = this.decalCanvas.height = height;
  }

  clearArena() {
    this.hasDecals = false;
    this.decalAge = 0;
    this.decalFadeAcc = 0;
    this.decalCtx.clearRect(0, 0, this.arenaW, this.arenaH);
    this.particlePool.releaseAll(this.particles);
    this.impacts.length = 0;
    this.shakeX = this.shakeY = this.shakeDirX = this.shakeDirY = 0;
    this.slashes.length = 0;
    this.ringPool.releaseAll(this.rings);
    this.bolts.length = 0;
    this.ghosts.length = 0;
    this.textPool.releaseAll(this.texts);
    this.beams.length = 0;
    this.deaths.length = 0;
    this.shakeMag = 0;
    this.flashAlpha = 0;
    this.chromaTimer = 0;
  }

  impact(x, y, angle, color, heavy) {
    if (this.impacts.length >= 16) this.impacts.shift();
    const life = heavy ? 0.17 : 0.105;
    this.impacts.push({ x, y, angle, color, life, maxLife: life, size: heavy ? 70 : 37 });
  }

  addShake(mag, dx = 0, dy = 0) {
    if (!this.shakeEnabled) return;
    if (this.soft) mag *= 0.24;
    this.shakePhase = 0;
    this.shakeMag = Math.min(34, Math.max(this.shakeMag, mag) + mag * 0.28);
    if (dx || dy) {
      const len = Math.hypot(dx, dy) || 1;
      this.shakeDirX = (dx / len) * mag * 0.55;
      this.shakeDirY = (dy / len) * mag * 0.55;
    }
  }

  addFlash(color = "#ffffff", alpha = 0.24, chroma = 0) {
    if (!this.flashEnabled) return;
    if (this.soft) { alpha *= 0.32; chroma = 0; }
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
    if (chroma > 0) this.chromaTimer = Math.max(this.chromaTimer, chroma);
  }

  addSlash({ x, y, angle, arc, radius, dir = 1, color = "#38f2ff", core = "#ffffff", width = 26, life = 0.2 }) {
    this.slashes.push({ x, y, angle, arc, radius, dir, color, core, width, life, maxLife: life });
    // V0081：重斩在地面留下细刀痕与几粒火星焦点（不再是一整条宽光带）
    if (width >= 28) {
      this.markDecal(x, y, radius + 6);
      const c = this.decalCtx;
      c.save();
      c.translate(x, y);
      c.lineCap = "round";
      const a0 = angle - arc * 0.42, a1 = angle + arc * 0.42;
      c.strokeStyle = "rgba(3,5,12,0.34)"; c.lineWidth = 4.2;
      c.beginPath(); c.arc(0, 0, radius * 0.78, a0, a1); c.stroke();
      c.strokeStyle = color === "#f5c451" ? "rgba(245,196,81,0.34)" : "rgba(56,242,255,0.28)";
      c.lineWidth = 1.7;
      c.beginPath(); c.arc(0, 0, radius * 0.78, a0, a1); c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.26)"; c.lineWidth = 0.9;
      c.beginPath(); c.arc(0, 0, radius * 0.78 - 2.2, a0 + 0.05, a1 - 0.05); c.stroke();
      for (let i = 0; i < 5; i++) {
        const p = i / 4, a = a0 + (a1 - a0) * p, rr = radius * (0.74 + (i % 2) * 0.08);
        c.fillStyle = color === "#f5c451" ? "rgba(245,196,81,0.42)" : "rgba(120,245,255,0.36)";
        c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.5 + (i % 3), 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  }

  addRing(x, y, maxR, color = "#38f2ff", width = 4, life = 0.32, startR = 8) {
    const ring = this.ringPool.acquire();
    ring.x = x; ring.y = y; ring.r = startR; ring.startR = startR;
    ring.maxR = maxR; ring.color = color; ring.width = width;
    ring.life = life; ring.maxLife = life;
    this.rings.push(ring);
  }

  addBolt(x1, y1, x2, y2, color = "#38f2ff", width = 3, life = 0.2) {
    const pts = [{ x: x1, y: y1 }];
    const steps = 6;
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist, ny = dx / dist;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const jitter = (fxRandom() - 0.5) * Math.min(46, dist * 0.22);
      pts.push({ x: x1 + dx * t + nx * jitter, y: y1 + dy * t + ny * jitter });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, width, life, maxLife: life });
  }

  addBeam(x1, y1, x2, y2, color = "#ff3b6b", width = 18, life = 0.26) {
    this.beams.push({ x1, y1, x2, y2, color, width, life, maxLife: life });
    this.markDecal(x1, y1, 6, x2, y2);
    const c = this.decalCtx;
    c.save();
    c.lineCap = "round";
    c.strokeStyle = "rgba(3,5,12,0.32)"; c.lineWidth = 5.2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = "rgba(255,90,120,0.28)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = "rgba(255,240,240,0.26)"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.restore();
  }

  addGhost(x, y, angle, color = "#38f2ff", life = 0.26, sprite = null, drawSize = 86) {
    const prev = this.ghosts.at(-1);
    if (prev && prev.sprite === sprite && prev.color === color &&
        prev.maxLife - prev.life < 0.036 && Math.hypot(x - prev.x, y - prev.y) < 34) return;
    this.ghosts.push({ x, y, angle, color, life, maxLife: life, sprite, drawSize });
  }

  // V0085：被刀斩的敌人沿刀路分成两半滑开，亮边和模型画风与本体一致
  addDeathCleave(x, y, angle, color = "#38f2ff", r = 18, isBoss = false, image = null, extent = 0) {
    const life = isBoss ? 0.95 : 0.58;
    this.deaths.push({ x, y, angle, color, r, isBoss, image, extent, life, maxLife: life, seed: this.deaths.length * 1.7 + fxRandom() * 3 });
  }

  // 往上找一行空位，加宽排重半径与垂直行距，彻底杜绝多行战斗文字重叠成一团
  _freeLine(x, y, text, size) {
    const width = label => [...label.text].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 1 : 0.6), 0) * label.size;
    const own = width({ text, size }); let line = y;
    for (let i = 0; i < 10; i++) {
      const hit = this.texts.find(o => Math.abs(o.x - x) < (width(o) + own) * 0.62 && Math.abs(o.y - line) < (o.size + size) * 0.82);
      if (!hit) break;
      line = hit.y - (hit.size + size) * 0.88;
    }
    return line;
  }

  addText(x, y, text, color = "#ffffff", size = 18, vy = -64, life = 0.72) {
    const isNumber = /^[-+]?\d+!?$/.test(text);
    if (isNumber && size < BIG_NUMBER && this.texts.length >= CROWDED_TEXTS) return;
    if (!isNumber) {
      const kind = text.replace(/[-+\d.!！]/g, ""), shouts = this.texts.filter(o => /[^-+\d!]/.test(o.text));
      if (shouts.some(o => o.text.replace(/[-+\d.!！]/g, "") === kind && Math.hypot(o.x - x, o.y - y) < 260)) return; // 同一种招呼不重复喊
      if (shouts.length >= MAX_SHOUTS) this.textPool.release(this.texts.splice(this.texts.indexOf(shouts[0]), 1)[0]); // 满了就顶掉最旧的，新消息不能丢
    }
    if (this.texts.length >= MAX_TEXTS) this.textPool.release(this.texts.shift());
    const t = this.textPool.acquire();
    t.x = x + (fxRandom() - 0.5) * 18;
    t.y = this._freeLine(t.x, y, text, size);
    t.text = text; t.color = color; t.size = size; t.vy = vy;
    t.life = life; t.maxLife = life; t.scale = 1.45;
    this.texts.push(t);
  }

  spawnSparks(x, y, count, color = "#38f2ff", dirAngle = null, spread = Math.PI * 2, speedMin = 120, speedMax = 440) {
    count = Math.max(1, Math.round(count * (this.quality === "low" ? 0.5 : this.quality === "medium" ? 0.75 : 1)));
    count = Math.min(count, 480 - this.particles.length);
    for (let i = 0; i < count; i++) {
      const a = dirAngle === null
        ? fxRandom() * Math.PI * 2
        : dirAngle + (fxRandom() - 0.5) * spread;
      const sp = speedMin + fxRandom() * (speedMax - speedMin);
      const life = 0.18 + fxRandom() * 0.34;
      const pt = this.particlePool.acquire();
      pt.type = "spark"; pt.x = x; pt.y = y;
      pt.vx = Math.cos(a) * sp; pt.vy = Math.sin(a) * sp;
      pt.size = 1.8 + fxRandom() * 2.8; pt.len = 7 + fxRandom() * 14;
      pt.color = color; pt.life = life; pt.maxLife = life; pt.drag = 4.8;
      pt.rot = undefined; pt.vrot = 0;
      this.particles.push(pt);
    }
  }

  spawnShatter(x, y, count, color = "#ff3b6b", sizeBase = 7) {
    // V0083：爆裂残迹只留细碎放射刀痕与焦点，不再是一大片彩色光斑
    this.markDecal(x, y, sizeBase * 3.4 + 4);
    const c = this.decalCtx;
    c.save();
    c.translate(x, y);
    const rad = sizeBase * 3.2;
    const grad = c.createRadialGradient(0, 0, 1, 0, 0, rad);
    grad.addColorStop(0, "rgba(0,0,0,0.36)");
    grad.addColorStop(0.45, color === "#38f2ff" ? "rgba(56,242,255,0.09)" : "rgba(255,59,107,0.09)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = grad;
    c.beginPath(); c.arc(0, 0, rad, 0, Math.PI * 2); c.fill();
    c.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + fxRandom() * 0.5, r0 = rad * (0.22 + fxRandom() * 0.15), r1 = rad * (0.6 + fxRandom() * 0.42);
      c.strokeStyle = "rgba(3,5,12,0.34)"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a + 0.08) * r1, Math.sin(a + 0.08) * r1); c.stroke();
      c.strokeStyle = color === "#38f2ff" ? "rgba(120,245,255,0.32)" : "rgba(255,140,120,0.3)"; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a + 0.08) * r1, Math.sin(a + 0.08) * r1); c.stroke();
    }
    c.fillStyle = "rgba(255,236,200,0.42)"; c.beginPath(); c.arc(0, 0, 2.4, 0, Math.PI * 2); c.fill();
    c.restore();

    count = Math.max(1, Math.round(count * (this.quality === "low" ? 0.5 : this.quality === "medium" ? 0.75 : 1)));
    count = Math.min(count, 620 - this.particles.length);
    for (let i = 0; i < count; i++) {
      const a = fxRandom() * Math.PI * 2;
      const sp = 90 + fxRandom() * 340;
      const life = 0.35 + fxRandom() * 0.45;
      const pt = this.particlePool.acquire();
      pt.type = "shard"; pt.x = x; pt.y = y;
      pt.vx = Math.cos(a) * sp; pt.vy = Math.sin(a) * sp;
      pt.rot = fxRandom() * Math.PI * 2; pt.vrot = (fxRandom() - 0.5) * 14;
      pt.size = sizeBase * (0.55 + fxRandom() * 0.8); pt.len = 0;
      pt.color = i % 3 === 0 ? "#ffffff" : color;
      pt.life = life; pt.maxLife = life; pt.drag = 3.4;
      this.particles.push(pt);
    }
  }

  spawnDust(x, y, color = "rgba(180,220,255,0.35)") {
    const a = fxRandom() * Math.PI * 2;
    const sp = 20 + fxRandom() * 55;
    const life = 0.25 + fxRandom() * 0.22;
    const pt = this.particlePool.acquire();
    pt.type = "dot"; pt.x = x; pt.y = y;
    pt.vx = Math.cos(a) * sp; pt.vy = Math.sin(a) * sp;
    pt.size = 2 + fxRandom() * 3.5; pt.len = 0;
    pt.color = color; pt.life = life; pt.maxLife = life; pt.drag = 4.0;
    pt.rot = undefined; pt.vrot = 0;
    this.particles.push(pt);
  }

  update(dt, realDt) {
    // Camera shake decays on real time so hitstop still feels punchy
    if (this.shakeMag > 0.15) {
      this.shakeMag *= Math.pow(0.0012, realDt);
      this.shakeDirX *= Math.pow(0.0005, realDt);
      this.shakeDirY *= Math.pow(0.0005, realDt);
      this.shakePhase += realDt * 94;
      const phase = this.shakePhase;
      this.shakeX = Math.sin(phase) * this.shakeMag * 0.52 + this.shakeDirX * Math.cos(phase * 0.55);
      this.shakeY = Math.sin(phase * 1.32) * this.shakeMag * 0.43 + this.shakeDirY * Math.cos(phase * 0.55);
    } else {
      this.shakeMag = this.shakeX = this.shakeY = 0;
    }

    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - realDt * 1.9);
    if (this.chromaTimer > 0) this.chromaTimer = Math.max(0, this.chromaTimer - realDt);

    // V0083：地面刀痕与焦点每 0.25 秒淡一格，约 10 秒完全消失，不再永久留大片光带
    if (this.hasDecals) {
      const step = 0.25;
      this.decalFadeAcc += realDt;
      this.decalAge += realDt;
      if (this.decalFadeAcc >= step || this.decalAge >= 10) {
        const n = Math.min(8, Math.floor(this.decalFadeAcc / step));
        this.decalFadeAcc = n ? this.decalFadeAcc - n * step : this.decalFadeAcc;
        const c = this.decalCtx;
        c.save();
        if (this.decalAge >= 10) {
          c.clearRect(0, 0, this.arenaW, this.arenaH);
          this.hasDecals = false;
          this.decalAge = 0;
          this.decalFadeAcc = 0;
        } else if (n > 0) {
          c.globalCompositeOperation = "destination-out";
          c.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.9, n)})`;
          const b = this.decalBounds;
          c.fillRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
        }
        c.restore();
      }
    } else {
      this.decalFadeAcc = 0;
      this.decalAge = 0;
    }

    // Update particles (with arena wall bounce & zero-GC object pool release!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        this.particlePool.release(p);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 8 || p.x > this.arenaW - 8) { p.vx *= -0.7; p.x = Math.max(8, Math.min(this.arenaW - 8, p.x)); }
      if (p.y < 8 || p.y > this.arenaH - 8) { p.vy *= -0.7; p.y = Math.max(8, Math.min(this.arenaH - 8, p.y)); }
      if (p.rot !== undefined) p.rot += p.vrot * dt;
    }

    const decay = arr => {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life -= dt;
        if (arr[i].life <= 0) arr.splice(i, 1);
      }
    };
    decay(this.impacts);
    decay(this.slashes);
    decay(this.bolts);
    decay(this.ghosts);
    decay(this.beams);
    decay(this.deaths);

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings[i] = this.rings[this.rings.length - 1];
        this.rings.pop();
        this.ringPool.release(r);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - p, 3);
      r.r = r.startR + (r.maxR - r.startR) * ease;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= realDt;
      if (t.life <= 0) {
        this.texts[i] = this.texts[this.texts.length - 1];
        this.texts.pop();
        this.textPool.release(t);
        continue;
      }
      t.y += t.vy * realDt;
      t.vy *= Math.exp(-3.6 * realDt);
      t.scale += (1 - t.scale) * Math.min(1, realDt * 18);
    }
  }

  // Draw glowing VFX into either main ctx or bloom ctx
  drawWorldVfx(ctx, isBloom = false) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const enhanced = !this.soft && this.quality !== "low";
    // A needle of white light follows the cut. The colored shell feeds bloom.
    for (const hit of this.impacts) {
      const f = hit.life / hit.maxLife;
      const length = hit.size * (1.5 - 0.6 * f);
      ctx.save();
      ctx.translate(hit.x, hit.y);
      ctx.rotate(hit.angle);
      if (enhanced && !isBloom) {
        const heavy = hit.size > 50;
        corona(ctx, hit.size * (1.26 - f * 0.83), hit.color, 1 - f, heavy ? 12 : 6, f * 0.28);
        if (heavy) {
          ctx.save();
          ctx.scale(1, 0.44);
          ctx.strokeStyle = "#fff2bb"; ctx.lineWidth = 1.6;
          ctx.globalAlpha = f;
          ctx.beginPath(); ctx.arc(0, 0, length, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.globalAlpha = f * 0.85;
      for (let axis = 0; axis < 2; axis++) {
        const extent = axis ? length * 0.47 : length;
        const width = (isBloom ? 5 : 3) * f; // 细而利落的一道光，不是一大团
        ctx.fillStyle = isBloom || axis ? hit.color : "#ffffff";
        ctx.beginPath();
        ctx.moveTo(-extent, 0);
        ctx.lineTo(0, -width);
        ctx.lineTo(extent, 0);
        ctx.lineTo(0, width);
        ctx.fill();
        ctx.rotate(1.22);
      }
      ctx.restore();
    }

    // Dash afterimage ghosts
    for (const g of this.ghosts) {
      const a = (g.life / g.maxLife) ** 1.5 * (isBloom ? 0.21 : 0.36);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = a;
      if (g.sprite) {
        const half = (g.drawSize || 86) * 0.5;
        ctx.drawImage(g.sprite, -half, -half, g.drawSize || 86, g.drawSize || 86);
      } else {
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(-13, -12);
        ctx.lineTo(-7, 0);
        ctx.lineTo(-13, 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // V0085：刀斩死亡——两片沿刀路切开的剪影向两侧滑开并淡出
    for (const d of this.deaths) {
      const p = 1 - d.life / d.maxLife;
      const a = Math.pow(1 - p, 1.05);
      const spread = d.r * (0.32 + p * 1.25);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      ctx.globalAlpha = a;
      // 刀路白光
      ctx.strokeStyle = "#ffffff";
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(1.4, d.r * 0.16) * (1 - p * 0.7);
      ctx.beginPath();
      ctx.moveTo(-d.r * (1.05 + p * 0.35), 0);
      ctx.lineTo(d.r * (1.05 + p * 0.35), 0);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(0, side * spread * 0.6);
        ctx.rotate(side * (0.12 + p * 0.38));
        if (d.image) {
          drawFragment(ctx, d, side, p, isBloom);
          ctx.restore();
          continue;
        }
        const R = d.r;
        ctx.beginPath();
        ctx.moveTo(-R * 0.95, 0);
        ctx.quadraticCurveTo(-R * 0.82, side * R * 0.66, -R * 0.05, side * R * 0.9);
        ctx.quadraticCurveTo(R * 0.8, side * R * 0.68, R * 0.95, 0);
        ctx.closePath();
        ctx.fillStyle = "rgba(7,11,22,0.9)";
        ctx.fill();
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-R * 0.72, side * R * 0.15);
        ctx.quadraticCurveTo(-R * 0.05, side * R * 0.62, R * 0.72, side * R * 0.15);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Shockwave rings
    for (const r of this.rings) {
      const a = Math.pow(r.life / r.maxLife, 1.2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = a * (isBloom ? 0.48 : 0.68);
      ctx.lineWidth = Math.max(1, r.width * a * (isBloom ? 1.8 : 1));
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      if (enhanced && !isBloom && r.width >= 7 && r.maxR >= 120) {
        ctx.save();
        ctx.translate(r.x, r.y);
        corona(ctx, r.r, r.color, 1 - r.life / r.maxLife, r.maxR > 220 ? 16 : 8, a * 0.38);
        ctx.restore();
      }
    }

    // Laser beams
    for (const b of this.beams) {
      const a = b.life / b.maxLife;
      ctx.lineCap = "round";
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = a * (isBloom ? 0.5 : 0.72);
      ctx.lineWidth = b.width * a * (isBloom ? 1.45 : 0.82);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      if (!isBloom) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = b.width * a * 0.36;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
    }

    for (const s of this.slashes) drawSlash(ctx, s, isBloom, enhanced);

    // Jagged lightning arcs
    for (const b of this.bolts) {
      const a = b.life / b.maxLife;
      ctx.globalAlpha = a;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * (isBloom ? 2.4 : 1.15);
      ctx.beginPath();
      b.pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      if (!isBloom) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1, b.width * 0.45);
        ctx.stroke();
      }
    }

    // Reject particles outside the current pass (including the reduced bloom buffer).
    const m = ctx.getTransform();
    const left = -m.e / m.a - 56, right = (ctx.canvas.width - m.e) / m.a + 56;
    const top = -m.f / m.d - 56, bottom = (ctx.canvas.height - m.f) / m.d + 56;
    const sparks = new Map();
    for (const p of this.particles) {
      if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;
      const a = Math.min(1, (p.life / p.maxLife) * 1.3);

      if (p.type === "spark") {
        const spd = Math.hypot(p.vx, p.vy) || 1;
        const tail = Math.min(p.len, spd * 0.045) * (isBloom ? 1.3 : 1);
        const dx = p.vx / spd, dy = p.vy / spd;
        const w = p.size * (isBloom ? 0.9 : 0.58);
        // Group by color and fade. Additive sparks have no depth ordering.
        const opacity = Math.max(1, Math.round(a * 12));
        const key = p.color + ":" + opacity;
        let batch = sparks.get(key);
        if (!batch) {
          batch = { color: p.color, alpha: opacity / 12, path: new Path2D() };
          sparks.set(key, batch);
        }
        const path = batch.path;
        path.moveTo(p.x + dx * w, p.y + dy * w);
        path.lineTo(p.x - dy * w, p.y + dx * w);
        path.lineTo(p.x - dx * tail, p.y - dy * tail);
        path.lineTo(p.x + dy * w, p.y - dx * w);
        path.closePath();
      } else if (p.type === "shard") {
        const sz = p.size * (0.4 + 0.6 * a) * (isBloom ? 1.35 : 1);
        const x = Math.cos(p.rot) * sz, y = Math.sin(p.rot) * sz;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x + x, p.y + y);
        ctx.lineTo(p.x - 0.7*x + 0.6*y, p.y - 0.7*y - 0.6*x);
        ctx.lineTo(p.x - 0.4*x - 0.75*y, p.y - 0.4*y + 0.75*x);
        ctx.fill();
      } else if (!isBloom) {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const { color, alpha, path } of sparks.values()) {
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fill(path);
    }
    ctx.restore();
  }

  // Stroke glyphs once, at a fixed resolution. Camera zoom and hit pulses used to
  // rasterize a different font size for every number on every frame.
  _label(t, density, font, stroke = "rgba(6,8,14,0.88)", lineWidth = 4, spacing = "0px") {
    const key = [density, font, t.color, stroke, lineWidth, spacing, t.text].join("/");
    const cached = this.labels.get(key);
    if (cached) return cached;
    const image = document.createElement("canvas");
    const pen = image.getContext("2d");
    pen.font = font;
    pen.letterSpacing = spacing;
    const width = Math.ceil(pen.measureText(t.text).width + 14), height = Math.ceil(t.size * 1.6 + 10);
    image.width = width * density;
    image.height = height * density;
    pen.scale(density, density);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = font;
    pen.letterSpacing = spacing;
    pen.lineWidth = lineWidth;
    pen.strokeStyle = stroke;
    pen.strokeText(t.text, width / 2, height / 2);
    pen.fillStyle = t.color;
    pen.fillText(t.text, width / 2, height / 2);
    // Two limits bound both resident pixels and the number of canvas surfaces.
    const pixels = image.width * image.height;
    while (this.labels.size && (this.labelPixels + pixels > 4000000 || this.labels.size >= 96)) {
      const oldest = this.labels.keys().next().value;
      this.labelPixels -= this.labels.get(oldest).pixels;
      this.labels.delete(oldest);
    }
    const label = { image, width, height, pixels };
    this.labels.set(key, label);
    this.labelPixels += pixels;
    return label;
  }

  drawName(ctx, text, x, y, color) {
    const density = Math.min(4, Math.ceil(ctx.getTransform().a));
    const size = Number(ctx.font.match(/([.0-9]+)px/)?.[1]) || 20;
    const { image, width, height } = this._label({ text, color, size }, density,
      ctx.font, ctx.strokeStyle, ctx.lineWidth, ctx.letterSpacing);
    const top = ctx.textBaseline === "middle" ? y : y - size * 0.35;
    ctx.drawImage(image, x - width / 2, top - height / 2, width, height);
  }

  drawTexts(ctx) {
    if (!this.texts.length) return;
    ctx.save();
    const m = ctx.getTransform();
    const density = m.a > 2.7 ? 4 : m.a > 1.6 ? 3 : 2;
    const minWorldX = (16 - m.e) / (m.a || 1);
    const maxWorldX = (ctx.canvas.width - 16 - m.e) / (m.a || 1);
    for (const t of this.texts) {
      const font = `900 ${t.size}px -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif`;
      const { image, width, height } = this._label(t, density, font);
      const w = width * t.scale, h = height * t.scale;
      let x = t.x - w / 2, y = t.y - h / 2;
      if ((x + w) * m.a + m.e < 0 || x * m.a + m.e > ctx.canvas.width ||
          (y + h) * m.d + m.f < 0 || y * m.d + m.f > ctx.canvas.height) continue;
      x = Math.max(minWorldX, Math.min(maxWorldX - w, x));
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.8);
      ctx.drawImage(image, x, y, w, h);
    }
    ctx.restore();
  }

  drawScreenOverlays(ctx, w, h, slowMoFrac) {
    // Bullet-time vignette aura
    if (slowMoFrac > 0.02) {
      // Only intensity changes during a dodge. Keep one mask per viewport.
      if (this.vignette?.w !== w || this.vignette?.h !== h) {
        const image = document.createElement("canvas");
        const scale = 384 / Math.max(w, h);
        image.width = Math.ceil(w * scale);
        image.height = Math.ceil(h * scale);
        const pen = image.getContext("2d");
        pen.scale(image.width / w, image.height / h);
        const grad = pen.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28,
          w / 2, h / 2, Math.max(w, h) * 0.72);
        grad.addColorStop(0, "rgba(56,242,255,0)");
        grad.addColorStop(1, "#38f2ff");
        pen.fillStyle = grad;
        pen.fillRect(0, 0, w, h);
        this.vignette = { image, w, h };
      }
      ctx.save();
      ctx.globalAlpha *= slowMoFrac * 0.24;
      ctx.drawImage(this.vignette.image, 0, 0, w, h);
      ctx.restore();
    }

    // Chromatic edge split flash on parries / heavy hits
    if (this.chromaTimer > 0) {
      const a = Math.min(1, this.chromaTimer / 0.16) * 0.22;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255,59,107,${a.toFixed(3)})`;
      ctx.fillRect(0, 0, 14, h);
      ctx.fillStyle = `rgba(56,242,255,${a.toFixed(3)})`;
      ctx.fillRect(w - 14, 0, 14, h);
      ctx.restore();
    }

    // Impact screen flash
    if (this.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = edgeFlash(ctx, this.flashColor, w, h);
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

// 整屏闪色：四边浓、中间淡，冲击感还在，主角和敌人不会被一起蒙住
const FLASH_CENTER = "30"; // 中间只留两成
function edgeFlash(ctx, color, w, h) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.24, w / 2, h / 2, Math.hypot(w, h) * 0.54);
  g.addColorStop(0, color + FLASH_CENTER); g.addColorStop(1, color);
  return g;
}

// A sweep is parameterized in the direction of travel, including reverse and full-circle cuts.
function drawSlash(ctx, s, bloom, enhanced) {
  const age = 1 - s.life / s.maxLife;
  const head = Math.min(1, age * 3.4);
  const tail = Math.max(0, (age - 0.14) * 1.16);
  const span = (head - tail) * s.arc;
  if (span <= 0) return;
  const alpha = (1 - age) ** 1.2;
  const width = s.width * (1 - age * 0.48);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle + s.dir * s.arc * (tail - 0.5));
  ctx.scale(1, s.dir);
  // Exact outer arcs and a tapered return edge keep the tip sharp at high zoom.
  function ribbon(radius, depth, from, to, color, opacity) {
    const steps = Math.max(8, Math.ceil(span * (to - from) * 8));
    ctx.beginPath();
    ctx.arc(0, 0, radius, span * from, span * to);
    for (let i = steps - 1; i >= 0; i--) {
      const u = i / steps, a = span * (from + u * (to - from));
      const r = Math.max(1, radius - depth * Math.sin(Math.PI * u) * (0.32 + u));
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * opacity;
    ctx.fill();
  }
  if (bloom) {
    ribbon(s.radius + 4, width * 0.85, 0, 1, s.color, 0.6);
  } else {
    ctx.globalCompositeOperation = "source-over";
    ribbon(s.radius, width, 0, 1, "#0b1542", 0.64);
    ribbon(s.radius, width * 0.81, 0.04, 1, s.color, 0.58);
    ribbon(s.radius, width * 0.37, 0, 1, s.color, 1);
    ribbon(s.radius + 1, 4.6, 0.09, 1, s.core, 1);
    ribbon(s.radius + 6, 1.8, 0.18, 0.82, s.color, 1);
    ribbon(Math.max(2, s.radius - width * 0.63), 2, 0.36, 0.82, s.core, 0.78);
    if (enhanced) {
      const heavy = s.width >= 30;
      const offset = 9 + age * 14;
      ribbon(s.radius + offset, heavy ? 4.2 : 2.6, 0.16, 0.94, s.color, 0.8);
      ribbon(s.radius + offset + 3, 1.3, 0.54, 0.9, s.core, 0.94);
      if (heavy) {
        ribbon(s.radius + offset * 1.62, 3.6, 0.26, 0.71, s.color, 0.68);
        ribbon(Math.max(5, s.radius - width), 4, 0.03, 0.49, s.color, 0.85);
      }
      ctx.save();
      ctx.rotate(span);
      ctx.translate(s.radius, 0);
      ctx.rotate(-0.32);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#fffdf4";
      ctx.beginPath();
      ctx.moveTo(-14, 0); ctx.lineTo(-2, -2); ctx.lineTo(0, -29);
      ctx.lineTo(2, -2); ctx.lineTo(14, 0); ctx.lineTo(2, 2);
      ctx.lineTo(0, 22); ctx.lineTo(-2, 2); ctx.fill();
      ctx.restore();
    }
    // Tangential splinters peel off along the cut. No random draws in the render pass.
    for (let i = 0; i < 7; i++) {
      ctx.save();
      ctx.rotate(span * (i + 0.7) / 8);
      ctx.translate(s.radius + 4 + age * (17 + i % 3 * 18), 0);
      ctx.rotate(-0.42);
      ctx.fillStyle = i % 2 ? s.color : s.core;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(0, -2); ctx.lineTo(1.6, 0); ctx.lineTo(0, 6 + i % 3 * 4); ctx.lineTo(-1, 1);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// A corona of broken wave fronts and hot splinters, tied to the simulation clock.
// Leave the centre open so the opponent and the player's guard stay readable.
function corona(ctx, radius, color, age, count, spin) {
  const a = (1 - age) ** 1.5;
  ctx.save();
  ctx.rotate(spin);
  for (let i = 0; i < count; i++) {
    const k = (i * 7 % 11) / 11;
    const r = radius * (0.78 + k * 0.22);
    ctx.rotate(2 * Math.PI / count);
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.9 + a * 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r, 0.03, (2.1 + k * 2.7) / count); ctx.stroke();
    ctx.fillStyle = i % 3 ? color : "#fff9e4";
    const x = r + (6 + 15 * k) * age;
    ctx.beginPath();
    ctx.moveTo(x - 8, 0); ctx.lineTo(x, -2.2 * a);
    ctx.lineTo(x + (9 + k * 23) * a, 0); ctx.lineTo(x, 2.2 * a);
    ctx.fill();
  }
  ctx.restore();
}

function drawFragment(ctx, d, side, p, bloom) {
  const r = d.r;
  const half = d.extent / 2;
  if (!bloom) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath(); ctx.rect(-half * 1.5, 0, half * 3, side * half * 1.5); ctx.clip();
    ctx.rotate(-d.angle);
    ctx.drawImage(d.image, -half, -half, d.extent, d.extent);
    ctx.restore();
  }
  ctx.strokeStyle = d.color;
  ctx.lineWidth = bloom ? 6 : 2;
  ctx.beginPath(); ctx.moveTo(-r * 0.81, 0); ctx.lineTo(r, 0); ctx.stroke();
  if (bloom) return;
  ctx.fillStyle = d.color;
  for (let i = 0; i < 5; i++) {
    const x = r * (0.8 - i * 0.4);
    const y = -side * r * p * (0.26 + 0.35 * Math.sin(i * 13 + d.seed));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5, y + side * 2);
    ctx.lineTo(x + 2, y + side * 6); ctx.fill();
  }
}
