// V0028 受伤手感：掉血瞬间音乐断 0.1 秒 + 一声心跳 + 屏幕边缘按来袭方向亮红。
// 监听 hurt 事件（携带 damage/fromX/fromY），不改 game.js：音频走 audio.cutMusicForGap / playHeartbeat，
// 方向红光用 #sbx-hurt-edge 四边叠层并在 step 中按实时衰减。

export const HURT_FEEL_CONFIG = Object.freeze({
  musicGapMs: 100,
  musicGapSec: 0.1,
  heartbeat: Object.freeze({ source: "hurt", thumps: 2, lubHz: 64, dubHz: 50, gapSec: 0.14, durationSec: 0.42, gain: 0.58 }),
  edge: Object.freeze({
    durationMs: 420, durationSec: 0.42, maxIntensity: 0.9, fadePower: 1.6,
    color: "#ff2d55", innerColor: "#ff3b6b", sides: Object.freeze(["top", "right", "bottom", "left"]),
    note: "红光从受击来袭方向对应的屏幕边缘向内渐隐",
  }),
  labels: Object.freeze({ hurt: "受伤", musicGap: "音乐瞬断", heartbeat: "受伤心跳", edge: "方向红边" }),
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
const RAD2DEG = 180 / Math.PI;

export function normalizeHurtDirection({ fromX, fromY, playerX = 0, playerY = 0, aimAngle = 0 } = {}) {
  const px = Number(playerX) || 0, py = Number(playerY) || 0;
  const fx = Number(fromX), fy = Number(fromY);
  let angle = Number.isFinite(Number(aimAngle)) ? Number(aimAngle) : 0;
  let dx = 0, dy = 0, dist = 0, sourceProvided = false;
  if (Number.isFinite(fx) && Number.isFinite(fy)) {
    dx = fx - px; dy = fy - py; dist = Math.hypot(dx, dy);
    if (dist > 1e-6) { angle = Math.atan2(dy, dx); sourceProvided = true; }
  }
  if (!sourceProvided) { dx = Math.cos(angle); dy = Math.sin(angle); dist = 0; }
  const cx = Math.cos(angle), cy = Math.sin(angle);
  const weights = {
    top: +Math.max(0, -cy).toFixed(4),
    right: +Math.max(0, cx).toFixed(4),
    bottom: +Math.max(0, cy).toFixed(4),
    left: +Math.max(0, -cx).toFixed(4),
  };
  let side = "right", best = -1;
  for (const s of ["right", "left", "bottom", "top"]) {
    if (weights[s] > best + 1e-9) { best = weights[s]; side = s; }
  }
  if (best <= 0.0001) { side = "right"; weights.right = 1; }
  const angleDeg = +((angle * RAD2DEG) % 360).toFixed(2);
  return {
    angle, angleDeg, dx: +dx.toFixed(4), dy: +dy.toFixed(4), dist: +dist.toFixed(3),
    vectorX: +cx.toFixed(4), vectorY: +cy.toFixed(4), weights, side,
    primaryWeight: weights[side], sourceProvided,
  };
}
export function edgeSideOpacities(direction, intensity = HURT_FEEL_CONFIG.edge.maxIntensity) {
  const inten = clamp(Number.isFinite(Number(intensity)) ? Number(intensity) : 0, 0, 1.5);
  const w = direction?.weights || { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    top: +(inten * (Number(w.top) || 0)).toFixed(3),
    right: +(inten * (Number(w.right) || 0)).toFixed(3),
    bottom: +(inten * (Number(w.bottom) || 0)).toFixed(3),
    left: +(inten * (Number(w.left) || 0)).toFixed(3),
  };
}
export function edgeIntensityAt(elapsedSec, { durationSec = HURT_FEEL_CONFIG.edge.durationSec, maxIntensity = HURT_FEEL_CONFIG.edge.maxIntensity, fadePower = HURT_FEEL_CONFIG.edge.fadePower } = {}) {
  const dur = Math.max(0.01, Number(durationSec) || HURT_FEEL_CONFIG.edge.durationSec);
  const t = clamp((Number(elapsedSec) || 0) / dur, 0, 1);
  if (t >= 1) return 0;
  if (t <= 0) return maxIntensity;
  return +(maxIntensity * Math.pow(1 - t, fadePower)).toFixed(4);
}
export function computeHurtEdge({ fromX, fromY, playerX = 0, playerY = 0, aimAngle = 0, intensity = HURT_FEEL_CONFIG.edge.maxIntensity, elapsedSec = 0, durationSec = HURT_FEEL_CONFIG.edge.durationSec } = {}) {
  const direction = normalizeHurtDirection({ fromX, fromY, playerX, playerY, aimAngle });
  const liveIntensity = edgeIntensityAt(elapsedSec, { durationSec, maxIntensity: intensity });
  const opacities = edgeSideOpacities(direction, liveIntensity);
  return {
    ...direction, intensity: liveIntensity, maxIntensity: intensity, elapsedSec: +Math.max(0, Number(elapsedSec) || 0).toFixed(4), durationSec,
    opacities, active: liveIntensity > 0.0005, sideOpacity: opacities[direction.side],
  };
}

const HURT_CSS = `
#sbx-hurt-edge{position:fixed;inset:0;pointer-events:none;z-index:44;opacity:0;overflow:hidden;display:block;}
#sbx-hurt-edge.on{opacity:1;}
#sbx-hurt-edge .sbdh-side{position:absolute;opacity:0;will-change:opacity;filter:blur(1.5px);}
#sbx-hurt-edge .sbdh-side.top{left:0;right:0;top:0;height:22vh;background:linear-gradient(to bottom,rgba(255,45,85,.94),rgba(255,61,107,.42) 46%,rgba(255,59,107,0) 100%);}
#sbx-hurt-edge .sbdh-side.right{top:0;bottom:0;right:0;width:22vw;background:linear-gradient(to left,rgba(255,45,85,.94),rgba(255,61,107,.42) 46%,rgba(255,59,107,0) 100%);}
#sbx-hurt-edge .sbdh-side.bottom{left:0;right:0;bottom:0;height:22vh;background:linear-gradient(to top,rgba(255,45,85,.94),rgba(255,61,107,.42) 46%,rgba(255,59,107,0) 100%);}
#sbx-hurt-edge .sbdh-side.left{top:0;bottom:0;left:0;width:22vw;background:linear-gradient(to right,rgba(255,45,85,.94),rgba(255,61,107,.42) 46%,rgba(255,59,107,0) 100%);}
`;

export class DamageFeelSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.config = HURT_FEEL_CONFIG;
    this.active = null;
    this.lastHurt = null;
    this.history = [];
    this.maxHistory = 40;
    this.counts = { hurts: 0, musicGaps: 0, heartbeats: 0, edgeFlashes: 0, skipped: 0 };
    this._seq = 0;
    this._fadeTimer = null;
    this._off = [];
    this.el = null;
    this.sides = {};
    this._mountDom();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_DAMAGE_FEEL__ = this;
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("hurt", payload => this._onHurt(payload || {})));
    this._off.push(g.events.on("step", ({ realDt } = {}) => this._advance(realDt)));
    this._off.push(g.events.on("start", () => this._onRunStart()));
    this._off.push(g.events.on("title", () => this._clearEdge("title")));
  }
  _mountDom() {
    if (typeof document === "undefined") return;
    if (!document.getElementById("sbx-hurt-edge-style")) {
      const st = document.createElement("style");
      st.id = "sbx-hurt-edge-style";
      st.textContent = HURT_CSS;
      document.head.appendChild(st);
    }
    let el = document.getElementById("sbx-hurt-edge");
    if (!el) {
      el = document.createElement("div");
      el.id = "sbx-hurt-edge";
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = ["top", "right", "bottom", "left"].map(side => `<div class="sbdh-side ${side}" data-hurt-side="${side}"></div>`).join("");
      document.body.appendChild(el);
    }
    this.el = el;
    for (const side of ["top", "right", "bottom", "left"]) {
      this.sides[side] = el.querySelector(`.sbdh-side[data-hurt-side="${side}"]`);
      if (this.sides[side]) this.sides[side].style.opacity = "0";
    }
    el.classList.remove("on");
    el.dataset.hurtActive = "0";
    el.dataset.hurtColor = this.config.edge.color;
    el.dataset.hurtDurationMs = String(this.config.edge.durationMs);
    el.dataset.hurtMusicGapMs = String(this.config.musicGapMs);
  }
  _onRunStart() {
    this._clearEdge("run_start");
    this.active = null;
    this.lastHurt = null;
    this.history.length = 0;
    this.counts = { hurts: 0, musicGaps: 0, heartbeats: 0, edgeFlashes: 0, skipped: 0 };
    clearTimeout(this._fadeTimer); this._fadeTimer = null;
  }
  _clearEdge(reason = "clear") {
    if (this.active) { this.active.finished = true; this.active.finishReason = reason; }
    this.active = null;
    clearTimeout(this._fadeTimer); this._fadeTimer = null;
    if (this.el) {
      this.el.classList.remove("on");
      this.el.dataset.hurtActive = "0";
      this.el.dataset.hurtIntensity = "0";
      for (const side of ["top", "right", "bottom", "left"]) if (this.sides[side]) this.sides[side].style.opacity = "0";
    }
  }
  _onHurt(payload) {
    const g = this.game;
    if (!g) return null;
    const p = g.player;
    const dmg = Number(payload.damage) || 0;
    if (dmg <= 0) {
      this.counts.skipped++;
      return null;
    }
    const cfg = this.config;
    const audio = g.audio;
    const musicGap = audio?.cutMusicForGap?.(cfg.musicGapSec, { reason: "hurt", damage: dmg }) || null;
    if (musicGap) this.counts.musicGaps++;
    const heartbeat = audio?.playHeartbeat?.({ ...cfg.heartbeat, source: "hurt" }) || null;
    if (heartbeat) this.counts.heartbeats++;
    const direction = normalizeHurtDirection({
      fromX: payload.fromX, fromY: payload.fromY,
      playerX: p?.x ?? 0, playerY: p?.y ?? 0, aimAngle: p?.aimAngle ?? 0,
    });
    const maxIntensity = cfg.edge.maxIntensity;
    const opacities = edgeSideOpacities(direction, maxIntensity);
    const seq = ++this._seq;
    const tick = Number(g.clock?.ticks) || 0;
    const rec = {
      seq, at: nowMs(), tick, damage: dmg,
      hpAfter: p?.hp ?? null, maxHp: p?.maxHp ?? null,
      side: direction.side, angleDeg: direction.angleDeg, vectorX: direction.vectorX, vectorY: direction.vectorY,
      weights: { ...direction.weights }, sourceProvided: direction.sourceProvided,
      fromX: Number.isFinite(Number(payload.fromX)) ? Number(payload.fromX) : null,
      fromY: Number.isFinite(Number(payload.fromY)) ? Number(payload.fromY) : null,
      playerX: p?.x ?? 0, playerY: p?.y ?? 0,
      musicGapMs: cfg.musicGapMs,
      musicGap: musicGap ? { durationMs: musicGap.durationMs, gainDuring: musicGap.gainDuring, restoreGain: musicGap.restoreGain, count: musicGap.count } : null,
      heartbeat: heartbeat ? { source: heartbeat.source, thumps: heartbeat.thumps, lubHz: heartbeat.lubHz, dubHz: heartbeat.dubHz, gapSec: heartbeat.gapSec, durationSec: heartbeat.durationSec, gain: heartbeat.gain } : null,
      edgeDurationMs: cfg.edge.durationMs, maxIntensity, sideOpacities: opacities,
    };
    this.active = {
      seq, tick, damage: dmg, elapsed: 0, durationSec: cfg.edge.durationSec, maxIntensity,
      direction, sideOpacities: opacities, intensity: maxIntensity, finished: false,
      record: rec,
    };
    this.lastHurt = rec;
    this.history.push(rec);
    if (this.history.length > this.maxHistory) this.history.shift();
    this.counts.hurts++;
    this.counts.edgeFlashes++;
    this._paintActive();
    clearTimeout(this._fadeTimer);
    this._fadeTimer = setTimeout(() => {
      if (this.active && this.active.seq === seq) this._finishActive("timer");
    }, cfg.edge.durationMs + 40);
    try {
      g.events.emit("hurtFeel", {
        record: rec, side: direction.side, weights: { ...direction.weights },
        musicGapMs: cfg.musicGapMs, heartbeat: !!heartbeat, edgeDurationMs: cfg.edge.durationMs,
      });
    } catch {}
    return rec;
  }
  _renderOpaque(opacities, intensity, elapsed, activeFlag = "1") {
    if (!this.el) return;
    this.el.classList.toggle("on", activeFlag === "1");
    this.el.dataset.hurtActive = activeFlag;
    this.el.dataset.hurtIntensity = Number(intensity).toFixed(3);
    this.el.dataset.hurtColor = this.config.edge.color;
    for (const side of ["top", "right", "bottom", "left"]) {
      if (this.sides[side]) this.sides[side].style.opacity = String(opacities[side] ?? 0);
      this.el.dataset[`hurtWeight${side[0].toUpperCase()}${side.slice(1)}`] = String(opacities[side] ?? 0);
    }
    this.el.style.opacity = activeFlag === "1" ? "1" : "0";
  }
  _paintActive() {
    const a = this.active;
    if (!a) return;
    const intensity = edgeIntensityAt(a.elapsed, { durationSec: a.durationSec, maxIntensity: a.maxIntensity });
    const opacities = edgeSideOpacities(a.direction, intensity);
    a.intensity = intensity; a.sideOpacities = opacities;
    this._renderOpaque(opacities, intensity, a.elapsed, intensity > 0.0005 ? "1" : "0");
    if (this.el) {
      const rec = a.record;
      this.el.dataset.hurtSide = a.direction.side;
      this.el.dataset.hurtAngle = String(a.direction.angleDeg);
      this.el.dataset.hurtAngleDeg = String(a.direction.angleDeg);
      this.el.dataset.hurtVectorX = String(a.direction.vectorX);
      this.el.dataset.hurtVectorY = String(a.direction.vectorY);
      this.el.dataset.hurtWeights = JSON.stringify(a.direction.weights);
      this.el.dataset.hurtElapsedMs = String(Math.round(a.elapsed * 1000));
      this.el.dataset.hurtDurationMs = String(this.config.edge.durationMs);
      this.el.dataset.hurtDamage = String(a.damage);
      this.el.dataset.hurtMusicGapMs = String(this.config.musicGapMs);
      this.el.dataset.hurtHeartbeat = "1";
      this.el.dataset.hurtId = String(a.seq);
      this.el.dataset.hurtTargetEdge = a.direction.side;
    }
  }
  _advance(realDt) {
    const a = this.active;
    if (!a || a.finished) return;
    const step = Math.max(0, Number(realDt) || 0);
    a.elapsed = +(a.elapsed + step).toFixed(6);
    if (a.elapsed >= a.durationSec - 1e-9) {
      this._finishActive("fade");
      return;
    }
    this._paintActive();
  }
  _finishActive(reason = "fade") {
    const a = this.active;
    if (!a) return;
    a.finished = true; a.finishReason = reason;
    this.active = null;
    clearTimeout(this._fadeTimer); this._fadeTimer = null;
    if (this.el) {
      this.el.classList.remove("on");
      this.el.dataset.hurtActive = "0";
      this.el.dataset.hurtIntensity = "0";
      this.el.dataset.hurtElapsedMs = String(this.config.edge.durationMs);
      for (const side of ["top", "right", "bottom", "left"]) if (this.sides[side]) this.sides[side].style.opacity = "0";
    }
  }
  getActive() {
    const a = this.active;
    if (!a) return null;
    return {
      active: true, seq: a.seq, damage: a.damage, side: a.direction.side, angleDeg: a.direction.angleDeg,
      vectorX: a.direction.vectorX, vectorY: a.direction.vectorY, sourceProvided: a.direction.sourceProvided,
      weights: { ...a.direction.weights }, elapsedMs: Math.round(a.elapsed * 1000), remainingMs: Math.max(0, Math.round((a.durationSec - a.elapsed) * 1000)),
      durationMs: this.config.edge.durationMs, intensity: +a.intensity.toFixed(4), sideOpacities: { ...a.sideOpacities },
      musicGapMs: this.config.musicGapMs, heartbeat: a.record.heartbeat,
    };
  }
  getDiagnostics() {
    const g = this.game, audio = g?.audio;
    const a = this.active;
    return {
      config: { ...this.config, heartbeat: { ...this.config.heartbeat }, edge: { ...this.config.edge } },
      counts: { ...this.counts },
      active: this.getActive(),
      lastHurt: this.lastHurt ? JSON.parse(JSON.stringify(this.lastHurt)) : null,
      history: this.history.slice(-10).map(h => JSON.parse(JSON.stringify(h))),
      overlay: this.el ? {
        exists: true, visible: this.el.classList.contains("on"), opacity: this.el.style.opacity,
        dataset: { hurtActive: this.el.dataset.hurtActive, hurtSide: this.el.dataset.hurtSide || null, hurtAngleDeg: this.el.dataset.hurtAngleDeg || null, hurtWeights: this.el.dataset.hurtWeights ? JSON.parse(this.el.dataset.hurtWeights) : null, hurtIntensity: this.el.dataset.hurtIntensity, hurtElapsedMs: this.el.dataset.hurtElapsedMs || null, hurtDurationMs: this.el.dataset.hurtDurationMs, hurtMusicGapMs: this.el.dataset.hurtMusicGapMs, hurtColor: this.el.dataset.hurtColor },
        sides: Object.fromEntries(["top", "right", "bottom", "left"].map(s => [s, { opacity: this.sides[s]?.style.opacity ?? null }])),
        sideCount: this.el.querySelectorAll(".sbdh-side").length,
      } : null,
      audio: {
        musicGap: audio?.getMusicGapState?.() || null,
        lastHeartbeat: audio?.lastHeartbeatInfo ? { ...audio.lastHeartbeatInfo } : null,
        heartbeatCount: audio?.heartbeatCount || 0,
        musicGapCount: audio?.musicGapCount || 0,
      },
      note: "掉血瞬间：音乐总线断 0.1 秒后恢复；叠加一声 lub-dub 心跳；屏幕对应来袭方向边缘亮红并在 0.42 秒内衰减。",
    };
  }
  resetLog() {
    this._clearEdge("reset");
    this.lastHurt = null; this.history.length = 0;
    this.counts = { hurts: 0, musicGaps: 0, heartbeats: 0, edgeFlashes: 0, skipped: 0 };
    return this.getDiagnostics();
  }
  destroy() {
    clearTimeout(this._fadeTimer);
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
    this.el?.remove();
  }
}
