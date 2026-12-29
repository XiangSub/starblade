// V0072 踩点开场片头（23 秒）：忠实还原 docs/concept/opening.html，旋律逐栋点亮全城 → 静音熄灯 → 拔刀一闪 → 落点全城爆燃连斩 → 星刃裂渊标题浮现。
// 支持随时跳过（ESC / 空格 / 点击），严格遵守「减弱闪光（softEffects）」无障碍设置。
import { THEME_SCORE, renderThemeOpening } from "./theme.js";
import { ZONES, PLATES, THRONE, BUILDINGS, STREETS, CITY_W, CITY_H } from "../world/city-data.js";
import { drawRonin } from "../world/ronin.js";
import { iconSvg } from "../icons.js";

const TAU = Math.PI * 2;
const EYE = 1150;
const W = 1280, H = 720;
const START = [1725, 1720];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = x => x < 0.5 ? 4 * x ** 3 : 1 - ((-2 * x + 2) ** 3) / 2;
const mix = (T, t0, t1, a, b) => lerp(a, b, ease(clamp((T - t0) / (t1 - t0), 0, 1)));
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const mkRng = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;

const OPENING_CSS = `
.sbop-overlay{
  position:fixed;inset:0;z-index:92;display:none;flex-direction:column;align-items:center;justify-content:center;
  background:#040610;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
}
.sbop-overlay.open{display:flex}
.sbop-canvas{width:100vw;height:100vh;object-fit:contain;display:block;background:#040610}
.sbop-hud{
  position:fixed;left:28px;right:28px;bottom:20px;z-index:95;
  display:flex;align-items:center;justify-content:space-between;gap:16px;pointer-events:none;
}
.sbop-bar-wrap{display:flex;flex-direction:column;gap:5px;min-width:280px;max-width:440px;flex:1}
.sbop-phase{display:flex;align-items:center;gap:10px;font-size:12px;font-weight:800;color:#dbeafe}
.sbop-phase-pill{
  padding:2px 8px;border-radius:999px;background:rgba(56,242,255,.16);border:1px solid rgba(56,242,255,.45);
  color:#8df3ff;font-size:11px;font-weight:900;
}
.sbop-soft-tag{
  padding:2px 8px;border-radius:999px;background:rgba(94,242,194,.16);border:1px solid rgba(94,242,194,.45);
  color:#8effdc;font-size:11px;font-weight:800;
}
.sbop-track{height:4px;border-radius:99px;background:rgba(255,255,255,.18);overflow:hidden}
.sbop-fill{height:100%;width:0%;background:linear-gradient(90deg,#38f2ff,#ffd166);transition:width 40ms linear}
.sbop-skip{
  pointer-events:auto;display:inline-flex;align-items:center;gap:8px;
  border:1.5px solid rgba(255,255,255,.32);background:rgba(8,12,26,.86);color:#fff;
  border-radius:999px;padding:8px 16px;font-size:13px;font-weight:800;cursor:pointer;
  box-shadow:0 8px 24px rgba(0,0,0,.6);
}
.sbop-skip:hover{border-color:#ffd166;color:#ffe082}
.sbop-skip .ic{width:15px;height:15px;color:#ffd166}
`;

export class OpeningSequence {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.t = 0;
    this.duration = THEME_SCORE.LENGTH; // ~23.42s
    this._raf = 0;
    this._audioHandle = null;
    this._clock = null;
    this._lastFrame = 0;
    this._glows = {};
    this._sceneReady = false;
    this._injectStyles();
    this._mountDom();
    this._bindKeys();
    window.__STARBLADE_OPENING__ = this;
  }

  get softMode() {
    return !!(this.game?.vfx?.soft || this.game?.meta?.data?.softEffects);
  }

  _injectStyles() {
    if (document.getElementById("sbop-style")) return;
    const st = document.createElement("style");
    st.id = "sbop-style";
    st.textContent = OPENING_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (!document.getElementById("sbop-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbop-overlay";
      ov.className = "sbop-overlay";
      ov.innerHTML = `
        <canvas id="sbop-canvas" class="sbop-canvas" width="${W}" height="${H}"></canvas>
        <div class="sbop-hud">
          <div class="sbop-bar-wrap">
            <div class="sbop-phase">
              <span class="sbop-phase-pill" id="sbop-phase">旋律点亮全城</span>
              <span id="sbop-time">00:00 / 00:23</span>
              <span class="sbop-soft-tag" id="sbop-soft" style="display:none">减弱闪光已生效</span>
            </div>
            <div class="sbop-track"><div class="sbop-fill" id="sbop-fill"></div></div>
          </div>
          <button type="button" class="sbop-skip" id="sbop-skip">${iconSvg("sprint")}<span>跳过片头 [ESC / 空格]</span></button>
        </div>
      `;
      document.body.appendChild(ov);
      this.overlay = ov;
      this.canvas = ov.querySelector("#sbop-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.phaseEl = ov.querySelector("#sbop-phase");
      this.timeEl = ov.querySelector("#sbop-time");
      this.softEl = ov.querySelector("#sbop-soft");
      this.fillEl = ov.querySelector("#sbop-fill");
      ov.querySelector("#sbop-skip")?.addEventListener("click", () => this.skip());
    } else {
      this.overlay = document.getElementById("sbop-overlay");
      this.canvas = document.getElementById("sbop-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.phaseEl = document.getElementById("sbop-phase");
      this.timeEl = document.getElementById("sbop-time");
      this.softEl = document.getElementById("sbop-soft");
      this.fillEl = document.getElementById("sbop-fill");
    }
  }

  _bindKeys() {
    window.addEventListener("keydown", e => {
      if (!this.active) return;
      if (e.code === "Escape" || e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.skip();
      }
    }, true);
  }

  _glow(color) {
    if (this._glows[color]) return this._glows[color];
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const k = c.getContext("2d");
    const r = k.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, rgba(color, 1));
    r.addColorStop(0.35, rgba(color, 0.42));
    r.addColorStop(1, rgba(color, 0));
    k.fillStyle = r;
    k.fillRect(0, 0, 128, 128);
    this._glows[color] = c;
    return c;
  }

  _initScene() {
    if (this._sceneReady) return;
    this._sceneReady = true;
    const R = mkRng(7);
    this._rng = R;
    this._blds = BUILDINGS.map((b, i) => {
      const z = ZONES[b.zone] || ZONES.harbor;
      return {
        ...b,
        color: z.neon[i % 3],
        on: 0,
        flash: 0,
      };
    });
    this._order = [...this._blds].sort(
      (p, q) => Math.hypot(p.x + p.w / 2 - START[0], p.y + p.d / 2 - START[1]) - Math.hypot(q.x + q.w / 2 - START[0], q.y + q.d / 2 - START[1])
    );
    this._drops = Array.from({ length: 160 }, () => ({ x: R(), y: R(), z: R() * 620 }));
    this._rift = Array.from({ length: 60 }, (_, i) => [lerp(-300, CITY_W + 300, i / 59), 1150 + Math.sin(i * 0.42) * 160 + Math.sin(i * 1.13) * 55]);

    const { BAR, S, DROP } = THEME_SCORE;
    this._openingKicks = THEME_SCORE.kicks.filter(k => k < DROP + BAR * 2 - 0.01);
    this._spotsAt = [[190, -38], [-170, 34], [320, 30], [-300, -40], [430, -20], [60, 44], [560, 8]];
    this._route = [
      [DROP + BAR * 2, 2285, 1728],
      [DROP + BAR * 3.2, 2745, 1720],
      [DROP + BAR * 3.8, 2825, 1640],
      [DROP + BAR * 5.2, 2825, 1120],
      [DROP + BAR * 7, 2825, 600],
    ];
    this._cuts = Array.from({ length: 5 }, (_, i) => (6 + i) * BAR + 8 * S);
  }

  _along(T) {
    const route = this._route;
    for (let i = 1; i < route.length; i++) {
      if (T < route[i][0]) {
        const p = route[i - 1], q = route[i];
        const k = clamp((T - p[0]) / (q[0] - p[0]), 0, 1);
        return [lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
      }
    }
    return [route.at(-1)[1], route.at(-1)[2]];
  }

  _resetState() {
    this._initScene();
    this.t = 0;
    this._fired = {};
    this._sparks = [];
    this._shards = [];
    this._halos = [];
    this._show = { zoom: 1.5, dark: 0.92, beat: 0, sx: 0, sy: 0, white: 0, cutLine: 0 };
    this._hero = { x: START[0], y: START[1], a: 0, step: 0, slash: 0, slashDir: 1 };
    this._cam = { x: START[0], y: START[1] };
    for (const b of this._blds) { b.on = 0; b.flash = 0; }
    this._guards = this._spotsAt.map(([x, y], i) => ({
      gx: START[0] + x, gy: START[1] + y,
      x: START[0] + Math.sign(x) * 900, y: START[1] + y,
      d: x > 0 ? -1 : 1, big: i === 6 || i === 2, on: 1,
    }));
    for (const c of this._cuts) {
      const [x, y] = this._along(c + 0.05), [px, py] = this._along(c - 0.1);
      this._guards.push({ x: x + Math.sign(x - px) * 46, y: y + Math.sign(y - py) * 46, d: x - px > 1 ? -1 : 1, big: 0, on: 1, late: c });
    }
  }

  _once(k, fn) {
    if (!this._fired[k]) { this._fired[k] = 1; fn(); }
  }

  _slay(e, ang) {
    const R = this._rng;
    e.on = 0;
    this._hero.slash = 0.22;
    this._hero.slashDir *= -1;
    this._hero.a = ang;
    this._show.white = Math.max(this._show.white, this.softMode ? 0.02 : 0.08);
    for (let i = 0; i < 22; i++) {
      const a = ang + (R() - 0.5) * 1.7, v = 220 + R() * 580;
      this._sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.48, c: i % 3 ? "#ffd27a" : "#fff" });
    }
    for (let i = 0; i < 8; i++) {
      const a = R() * TAU, v = 80 + R() * 240;
      this._shards.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: R() * 6, s: 6 + R() * 10, l: 0.85 });
    }
    this._halos.push({ x: e.x, y: e.y, l: 0.45, m: 0.45, r: 150, c: "#ffd27a" });
  }

  _direct(T, dt) {
    const { BAR, S, DROP, CUT, BLADE } = THEME_SCORE;
    const show = this._show, hero = this._hero, cam = this._cam, soft = this.softMode;
    const k = THEME_SCORE.kicks.filter(x => x <= T).at(-1);
    show.beat = k === undefined ? 0 : Math.exp(-(T - k) * 7.5);
    show.white = Math.max(0, show.white - dt * 2.8);

    THEME_SCORE.notes.forEach((n, i) => {
      if (n.t <= T && n.t > T - 0.5) {
        this._once("n" + i, () => {
          if (n.t < CUT) {
            const b = this._order[i % this._order.length];
            b.on = 1;
            b.flash = soft ? 0.35 : 1;
            this._halos.push({ x: hero.x, y: hero.y, l: 0.8, m: 0.8, r: 90 + i * 10, c: b.color });
          } else if (n.t >= DROP) {
            this._halos.push({ x: hero.x, y: hero.y, l: 0.5, m: 0.5, r: 120, c: "#8df3ff" });
          }
        });
      }
    });
    for (const b of this._blds) b.flash = Math.max(0, b.flash - dt * 2.2);

    // Camera choreography: close -> pull wide as city lights -> tight on blackout -> burst on Drop!
    show.zoom = T < CUT ? mix(T, 0, CUT, 1.72, 0.7)
      : T < DROP ? 1.92
      : T < DROP + BAR * 2 ? mix(T, DROP, DROP + BAR * 0.7, 1.52, 1.12)
      : T < DROP + BAR * 4 ? mix(T, DROP + BAR * 2, DROP + BAR * 3, 1.12, 0.92)
      : T < BAR * 11 ? mix(T, DROP + BAR * 4, DROP + BAR * 5, 0.92, 0.75)
      : 0.95;
    show.zoom *= 1 + show.beat * (soft ? 0.008 : 0.028);
    const sh = (!soft && T >= DROP) ? show.beat * 7 : 0;
    show.sx = (this._rng() - 0.5) * sh;
    show.sy = (this._rng() - 0.5) * sh;

    show.dark = T < CUT ? mix(T, 0, CUT, 0.94, 0.42)
      : T < DROP ? 0.985
      : Math.max(0, 0.6 - (T - DROP) * 4);
    if (T >= CUT && T < DROP) for (const b of this._blds) b.on = 0;
    if (T >= DROP) {
      this._once("lights", () => {
        for (const b of this._blds) { b.on = 1; b.flash = soft ? 0.28 : 1; }
        show.white = soft ? 0.05 : 0.38;
      });
    }

    if (T < DROP) {
      this._guards.slice(0, 7).forEach((e, i) => {
        const q = mix(T, BAR * (1.4 + i * 0.08), BAR * 3.1, 0, 1);
        e.x = lerp(START[0] + Math.sign(e.gx - START[0]) * 900, e.gx, q);
        e.y = e.gy;
        e.d = e.gx > hero.x ? -1 : 1;
      });
      hero.a = Math.sin(T * 0.5) * 0.12;
      if (T >= BLADE) this._once("draw", () => { hero.slash = 0.22; show.cutLine = 1; });
    }
    show.cutLine = Math.max(0, show.cutLine - dt * 2.4);

    this._openingKicks.forEach((k2, i) => {
      const e = this._guards[i];
      if (!e) return;
      const from = i ? [this._guards[i - 1].gx, this._guards[i - 1].gy] : START, lead = 0.085;
      if (T >= k2 - lead && T < k2 + 0.02 && T >= DROP - lead) {
        const q = clamp((T - k2 + lead) / lead, 0, 1);
        hero.x = lerp(from[0], e.gx, q);
        hero.y = lerp(from[1], e.gy, q);
      }
      if (T >= k2) this._once("k" + i, () => { hero.x = e.gx; hero.y = e.gy; this._slay(e, Math.atan2(e.gy - from[1], e.gx - from[0])); });
    });

    if (T >= DROP + BAR * 2 && T < BAR * 11) {
      const [x, y] = this._along(T), px = hero.x, py = hero.y;
      hero.x = x; hero.y = y;
      if (dt > 0 && Math.hypot(x - px, y - py) > 0.5) {
        const want = Math.atan2(y - py, x - px);
        hero.a += Math.atan2(Math.sin(want - hero.a), Math.cos(want - hero.a)) * Math.min(1, dt * 14);
      }
      hero.step += dt * 17;
    }
    this._guards.forEach((e, i) => { if (e.late && T >= e.late) this._once("c" + i, () => this._slay(e, hero.a)); });

    let cx = hero.x, cy = hero.y;
    [[0, 2825, 585], [3, 700, 585], [6, 1775, 585]].forEach(([s, x, y]) => {
      if (T >= BAR * 11 + s * S) {
        cx = x; cy = y; hero.x = x; hero.y = y;
        this._once("shot" + s, () => { show.white = soft ? 0.04 : 0.2; hero.slash = 0.2; });
      }
    });
    const f = T < DROP || T >= BAR * 11 ? 1 : Math.min(1, dt * 7);
    cam.x = lerp(cam.x, cx, f);
    cam.y = lerp(cam.y, cy, f);
    hero.slash = Math.max(0, hero.slash - dt);

    for (const list of [this._sparks, this._shards]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.l -= dt;
        if (p.l <= 0) { list.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.exp(-dt * 4); p.vy *= Math.exp(-dt * 4);
        if (p.a !== undefined) p.a += dt * 9;
      }
    }
    for (let i = this._halos.length - 1; i >= 0; i--) {
      this._halos[i].l -= dt;
      if (this._halos[i].l <= 0) this._halos.splice(i, 1);
    }
  }

  _draw(T, dt) {
    const g = this.ctx, show = this._show, cam = this._cam, hero = this._hero;
    const { BAR, S, CUT, BLADE, DROP } = THEME_SCORE;
    const VW = W / show.zoom, VH = H / show.zoom;
    const P = (x, y, z = 0) => {
      const s = EYE / (EYE - z);
      return [VW / 2 + (x - cam.x) * s, VH / 2 + (y - cam.y) * s, s];
    };

    g.setTransform(show.zoom, 0, 0, show.zoom, show.sx, show.sy);
    // 1. Deep Abyss Backdrop + Glowing Rift Crack
    const bg = g.createRadialGradient(VW / 2, VH / 2, 60, VW / 2, VH / 2, 820 * VW / W);
    bg.addColorStop(0, "#16204a"); bg.addColorStop(0.55, "#0b1130"); bg.addColorStop(1, "#060818");
    g.fillStyle = bg; g.fillRect(0, 0, VW, VH);

    g.save(); g.globalCompositeOperation = "lighter"; g.lineJoin = "round";
    for (const [lw, col, al] of [[70, "#6a43ff", 0.22], [24, "#35c6ff", 0.4], [6, "#eafcff", 0.85]]) {
      g.strokeStyle = rgba(col, al * (0.85 + 0.15 * Math.sin(T * 2)));
      g.lineWidth = lw; g.beginPath();
      this._rift.forEach(([x, y], i) => {
        const p = P(x, y, -1300);
        if (!i) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
      });
      g.stroke();
    }
    g.restore();

    // 2. City Plates + Roads + Throne Disc
    for (const pl of PLATES) {
      const z = ZONES[pl.zone] || ZONES.harbor;
      const a = P(pl.x, pl.y), b = P(pl.x + pl.w, pl.y + pl.h);
      g.fillStyle = z.floor;
      g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      g.strokeStyle = rgba(z.neon[0], 0.35);
      g.lineWidth = 2;
      g.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
    const tp = P(THRONE.x, THRONE.y);
    g.fillStyle = ZONES.core.floor;
    g.beginPath(); g.arc(tp[0], tp[1], THRONE.r * tp[2], 0, TAU); g.fill();
    g.strokeStyle = "rgba(245,196,81,0.75)"; g.lineWidth = 4; g.stroke();

    // Lane dashes
    g.setLineDash([42, 30]); g.lineWidth = 4; g.strokeStyle = "rgba(255,255,255,0.22)";
    g.beginPath();
    for (const [x1, y1, x2, y2] of STREETS) {
      const a = P(x1, y1), b = P(x2, y2);
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
    }
    g.stroke(); g.setLineDash([]);

    // 3. Night Shadow Overlay + Lit Building Floor Glows
    if (show.dark > 0.02) {
      g.fillStyle = `rgba(3,5,16,${show.dark * 0.88})`;
      g.fillRect(0, 0, VW, VH);
      g.save(); g.globalCompositeOperation = "lighter";
      for (const b of this._blds) {
        if (!b.on) continue;
        const p = P(b.x + b.w / 2, b.y + b.d / 2);
        const r = b.w * 0.9;
        g.globalAlpha = 0.32 + b.flash * 0.35;
        g.drawImage(this._glow(b.color), p[0] - r, p[1] - r, r * 2, r * 2);
      }
      g.restore();
    }

    // 4. Guards (bold-ink armored sentinels with glowing red eyes in blackout!)
    for (const e of this._guards) {
      if (!e.on) continue;
      const [x, y] = P(e.x, e.y);
      if (x < -120 || x > VW + 120 || y < -120 || y > VH + 120) continue;
      const sz = e.big ? 24 : 18;
      g.save(); g.translate(x, y); g.rotate(e.d > 0 ? 0 : Math.PI);
      g.fillStyle = "rgba(0,0,0,0.48)";
      g.beginPath(); g.ellipse(0, 6, sz * 1.15, sz * 0.72, 0, 0, TAU); g.fill();
      g.fillStyle = "#1c1f32"; g.strokeStyle = "#050817"; g.lineWidth = 4;
      g.beginPath(); g.moveTo(sz * 0.9, -sz * 0.55); g.lineTo(-sz * 0.85, -sz * 0.88); g.lineTo(-sz * 1.05, 0); g.lineTo(-sz * 0.85, sz * 0.88); g.lineTo(sz * 0.9, sz * 0.55); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#5c2536"; g.strokeStyle = "#ff6b81"; g.lineWidth = 1.6;
      g.beginPath(); g.roundRect(-sz * 0.45, -sz * 0.55, sz * 1.05, sz * 1.1, 4); g.fill(); g.stroke();
      g.fillStyle = "#ff4438"; g.fillRect(sz * 0.32, -6, 6, 12);
      g.fillStyle = "#fff1f2"; g.fillRect(sz * 0.48, -4, 2.5, 8);
      g.restore();
      if (show.dark > 0.85 && !e.late) {
        g.save(); g.globalCompositeOperation = "lighter";
        g.drawImage(this._glow("#ff4438"), x + e.d * 14 - 28, y - 28, 56, 56);
        g.restore();
      }
    }

    // 5. Hero Ronin (actual bold-ink comic-cyber character sprite matching title & gameplay!)
    {
      const [x, y] = P(hero.x, hero.y);
      g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.28;
      g.drawImage(this._glow("#35e6ff"), x - 110, y - 110, 220, 220);
      g.restore();
      if (this.game?._makePlayer) {
        if (!this._cutPlayer) {
          this._cutPlayer = { ...this.game._makePlayer(), scarf: [], maxDashes: 0, bladeSide: 1 };
        }
        const cp = this._cutPlayer;
        cp.x = x; cp.y = y; cp.vx = Math.cos(hero.a) * (T >= DROP ? 220 : 0); cp.vy = Math.sin(hero.a) * (T >= DROP ? 220 : 0);
        cp.aimAngle = hero.a;
        cp.slashSwingTimer = hero.slash;
        cp.slashSwingDur = 0.22;
        cp.slashSwingAngle = hero.a;
        cp.slashSwingDir = hero.slashDir;
        cp.bladeSide = hero.slashDir;
        const stage = Object.create(this.game, { player: { value: cp }, world: { value: null }, time: { value: T } });
        g.save();
        g.translate(x, y);
        g.scale(1.18, 1.18);
        cp.x = 0; cp.y = 0;
        drawRonin(g, stage, false);
        g.restore();
      }

      if (hero.slash > 0) {
        const k = 1 - hero.slash / 0.22;
        g.save(); g.translate(x, y); g.rotate(hero.a); g.scale(1, hero.slashDir); g.globalCompositeOperation = "lighter";
        for (const [r0, r1, col, al] of [[68, 142, "#35e6ff", 0.55], [104, 142, "#d9fbff", 0.9]]) {
          g.fillStyle = rgba(col, al * (1 - k));
          g.beginPath();
          g.arc(0, 0, r1, -1.3, -1.3 + 2.6 * Math.min(1, k * 2.4));
          g.arc(12, 0, r0, -1.3 + 2.6 * Math.min(1, k * 2.4), -1.3, true);
          g.fill();
        }
        g.restore();
      }
    }

    // 6. 2.5D Extruded Comic-Ink Neon Buildings (sequentially illuminated by the melody!)
    const dist = b => Math.hypot(Math.max(b.x - cam.x, 0, cam.x - b.x - b.w), Math.max(b.y - cam.y, 0, cam.y - b.y - b.d));
    const vis = this._blds.filter(b => b.x < cam.x + VW * 0.65 && b.x + b.w > cam.x - VW * 0.65 && b.y < cam.y + VH * 0.68 && b.y + b.d > cam.y - VH * 0.68).sort((a, b) => dist(b) - dist(a));
    for (const b of vis) {
      const on = b.on * (1 + show.beat * 0.42);
      const z = ZONES[b.zone] || ZONES.harbor;
      const X0 = b.x, Y0 = b.y, X1 = b.x + b.w, Y1 = b.y + b.d;
      const faces = [];
      if (cam.y < Y0) faces.push([X0, Y0, X1, Y0, 0.55]);
      if (cam.x < X0) faces.push([X0, Y0, X0, Y1, 0.8]);
      if (cam.x > X1) faces.push([X1, Y0, X1, Y1, 0.8]);
      if (cam.y > Y1) faces.push([X0, Y1, X1, Y1, 1]);
      for (const [x1, y1, x2, y2, shade] of faces) {
        const a = P(x1, y1), c = P(x2, y2), d = P(x2, y2, b.h), e = P(x1, y1, b.h);
        g.fillStyle = z.wall[0]; g.strokeStyle = "#040712"; g.lineWidth = 3;
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fill(); g.stroke();
        // Lit window bands across dark facades
        if (on > 0.08) {
          g.fillStyle = rgba(b.color, Math.min(0.65, 0.28 * shade * on));
          for (let row = 0.22; row <= 0.78; row += 0.22) {
            const p0 = [lerp(a[0], e[0], row), lerp(a[1], e[1], row)];
            const p1 = [lerp(c[0], d[0], row), lerp(c[1], d[1], row)];
            g.strokeStyle = rgba(b.color, Math.min(0.75, 0.35 * shade * on));
            g.lineWidth = 2.4;
            g.beginPath(); g.moveTo(lerp(p0[0], p1[0], 0.14), lerp(p0[1], p1[1], 0.14)); g.lineTo(lerp(p0[0], p1[0], 0.86), lerp(p0[1], p1[1], 0.86)); g.stroke();
          }
        }
      }
      const p = P(X0, Y0, b.h), rw = b.w * p[2], rh = b.d * p[2];
      g.fillStyle = z.wall[1]; g.fillRect(p[0], p[1], rw, rh);
      g.fillStyle = "rgba(10,16,32,0.55)";
      g.fillRect(p[0] + rw * 0.14, p[1] + rh * 0.14, rw * 0.28, rh * 0.22);
      g.fillRect(p[0] + rw * 0.56, p[1] + rh * 0.18, rw * 0.24, rh * 0.18);
      if (show.dark > 0.02) { g.fillStyle = `rgba(3,5,16,${show.dark * (0.86 - on * 0.4)})`; g.fillRect(p[0], p[1], rw, rh); }
      g.strokeStyle = "#040712"; g.lineWidth = 4; g.strokeRect(p[0], p[1], rw, rh);
      g.save(); g.globalCompositeOperation = "lighter";
      g.strokeStyle = rgba(b.color, Math.min(1, 0.12 + 0.8 * on)); g.lineWidth = 2.2; g.strokeRect(p[0] + 2, p[1] + 2, rw - 4, rh - 4);
      if (b.flash > 0.02) {
        g.globalAlpha = b.flash * (this.softMode ? 0.25 : 0.65);
        g.drawImage(this._glow(b.color), p[0] - rw * 0.25, p[1] - rh * 0.25, rw * 1.5, rh * 1.5);
      }
      if (b.text && on > 0.1) {
        g.globalAlpha = Math.min(1, on);
        g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `900 ${Math.max(18, Math.round(Math.min(rw, rh) * 0.24))}px "PingFang SC",sans-serif`;
        g.strokeStyle = "#040712"; g.lineWidth = 5; g.strokeText(b.text, p[0] + rw * 0.5, p[1] + rh * 0.55);
        g.fillStyle = b.color;
        g.fillText(b.text, p[0] + rw * 0.5, p[1] + rh * 0.55);
      }
      g.restore();
    }

    // 7. Rain + Beat Halos + Combat Sparks & Shards
    g.save();
    g.strokeStyle = "rgba(190,225,255,0.32)"; g.lineWidth = 1.4; g.beginPath();
    for (const d of this._drops) {
      d.z -= dt * 1400;
      if (d.z < 0) d.z += 620;
      const x = cam.x + (d.x - 0.5) * VW * 1.1, y = cam.y + (d.y - 0.5) * VH * 1.1;
      const a = P(x, y, d.z), b = P(x, y, d.z + 44);
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
    }
    g.stroke();
    g.globalCompositeOperation = "lighter";
    for (const h of this._halos) {
      const p = P(h.x, h.y), k = 1 - h.l / h.m;
      g.globalAlpha = (1 - k) * 0.7; g.strokeStyle = h.c; g.lineWidth = 2 + (1 - k) * 4;
      g.beginPath(); g.arc(p[0], p[1], 20 + h.r * (1 - (1 - k) ** 3), 0, TAU); g.stroke();
    }
    g.lineCap = "round";
    for (const s of this._sparks) {
      const p = P(s.x, s.y); g.globalAlpha = Math.min(1, s.l * 3); g.strokeStyle = s.c; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] - s.vx * 0.045, p[1] - s.vy * 0.045); g.stroke();
    }
    g.restore();
    for (const s of this._shards) {
      const p = P(s.x, s.y); g.save(); g.translate(p[0], p[1]); g.rotate(s.a); g.globalAlpha = Math.min(1, s.l * 1.5);
      g.fillStyle = "#8f4a50"; g.strokeStyle = "#ffb09a"; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(s.s, 0); g.lineTo(-s.s * 0.7, -s.s * 0.7); g.lineTo(-s.s * 0.4, s.s * 0.8); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }

    // 8. Screen-Space Cinema Overlays: Blade Cut-Line, Drop Flash (respecting softMode!), Title Finale, Letterbox Bars
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (show.cutLine > 0) {
      const k = show.cutLine;
      g.save(); g.translate(W / 2, H / 2); g.rotate(-0.16);
      g.fillStyle = `rgba(255,255,255,${Math.min(1, k * (this.softMode ? 0.55 : 1.5))})`;
      const hh = 3 + k * k * (this.softMode ? 7 : 16);
      g.beginPath(); g.moveTo(-W * 0.62, 0); g.quadraticCurveTo(0, -hh, W * 0.62, 0); g.quadraticCurveTo(0, hh, -W * 0.62, 0); g.fill();
      g.restore();
    }
    if (show.white > 0) {
      const wAlpha = this.softMode ? Math.min(0.05, show.white) : show.white;
      g.fillStyle = `rgba(235,248,255,${wAlpha})`;
      g.fillRect(0, 0, W, H);
    }

    const end = T - (BAR * 11 + 8 * S);
    if (end > 0) {
      const k = clamp(end * 5, 0, 1);
      g.fillStyle = `rgba(4,6,16,${0.65 * k})`; g.fillRect(0, 0, W, H);
      g.textAlign = "center"; g.textBaseline = "middle";
      g.save(); g.translate(W / 2, H / 2 - 14); g.scale(1.22 - 0.22 * k, 1.22 - 0.22 * k); g.globalAlpha = k;
      g.font = '900 118px "PingFang SC","Microsoft YaHei",sans-serif';
      g.shadowColor = "#35e6ff"; g.shadowBlur = 40; g.fillStyle = "#ffffff";
      g.fillText("星刃裂渊", 0, 0);
      g.restore();
      g.fillStyle = "#f5c451"; g.fillRect(W / 2 - 220 * k, H / 2 + 70, 440 * k, 3);
      g.font = '800 16px ui-monospace,monospace'; g.fillStyle = `rgba(141,243,255,${k * 0.9})`;
      g.fillText("STARBLADE // ABYSSAL OVERDRIVE", W / 2, H / 2 + 102);
    }

    // Cinema letterbox bars (opaque 58px bottom band cleanly frames progress & skip controls)
    g.fillStyle = "#03050d";
    g.fillRect(0, 0, W, 46);
    g.fillRect(0, H - 62, W, 62);
    g.strokeStyle = "rgba(56,242,255,0.22)";
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, 46); g.lineTo(W, 46); g.moveTo(0, H - 62); g.lineTo(W, H - 62); g.stroke();

    // Sync HUD phase pill & progress bar
    if (this.phaseEl) {
      this.phaseEl.textContent = T < CUT ? "旋律点亮全城" : T < BLADE ? "全城静音" : T < DROP ? "拔刀一闪" : T < BAR * 11 ? "落点 · 霓虹连斩" : "星刃裂渊";
    }
    if (this.timeEl) {
      const cur = Math.min(23, Math.floor(T));
      this.timeEl.textContent = `00:${String(cur).padStart(2, "0")} / 00:23`;
    }
    if (this.softEl) this.softEl.style.display = this.softMode ? "inline-flex" : "none";
    if (this.fillEl) this.fillEl.style.width = `${clamp((T / this.duration) * 100, 0, 100).toFixed(1)}%`;
  }

  play() {
    this._resetState();
    this.active = true;
    this.game.audio?.stopBgm?.();
    this.game.audio?.unlock?.();
    const ac = this.game.audio?.ctx;
    if (ac && this.game.audio?.master) {
      const t0 = ac.currentTime + 0.08;
      this._audioHandle = renderThemeOpening(ac, this.game.audio.bgmGain || this.game.audio.master, t0);
      this._clock = () => Math.max(0, ac.currentTime - t0);
    } else {
      const startMs = performance.now();
      this._clock = () => (performance.now() - startMs) / 1000;
    }
    this.overlay?.classList.add("open");
    this._lastFrame = performance.now();
    cancelAnimationFrame(this._raf);
    const loop = now => {
      if (!this.active) return;
      const targetT = this._clock ? this._clock() : (this.t + 1 / 60);
      if (targetT >= this.duration + 0.4) {
        this.skip();
        return;
      }
      this._advanceTo(targetT);
      this._draw(this.t, Math.min(0.05, (now - this._lastFrame) / 1000));
      this._lastFrame = now;
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
    return true;
  }

  _advanceTo(targetT) {
    let steps = 0;
    while (this.t < targetT - 1e-6 && steps++ < 2400) {
      const dt = Math.min(1 / 60, targetT - this.t);
      this.t += dt;
      this._direct(this.t, dt);
    }
  }

  // Deterministic seek API for QA & frame inspection (mirrors docs/concept/opening.html __demo.seek!)
  seek(targetT) {
    this._clock = null;
    cancelAnimationFrame(this._raf);
    this.active = true;
    this.overlay?.classList.add("open");
    if (targetT < this.t || !this._sceneReady) this._resetState();
    this._advanceTo(targetT);
    this._draw(this.t, 1 / 60);
    return {
      t: this.t,
      dark: this._show.dark,
      white: this._show.white,
      cutLine: this._show.cutLine,
      litBuildings: this._blds.filter(b => b.on > 0).length,
      totalBuildings: this._blds.length,
      softMode: this.softMode,
    };
  }

  skip() {
    if (!this.active) return;
    this.active = false;
    cancelAnimationFrame(this._raf);
    this._audioHandle?.stop?.();
    this._audioHandle = null;
    this._clock = null;
    this.overlay?.classList.remove("open");
    if (this.game.mode === "title") {
      this.game.audio?.setMusicMode?.("title");
      if (this.game.audio?.ctx) this.game.audio.startBgm("title");
    }
  }
}
