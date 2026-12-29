// Live 60fps In-Game Combat Highlight Video Recorder + V0077 15s Auto Vertical Beat-Synced Highlight
import { HIGHLIGHT_DURATION, VERTICAL_W, VERTICAL_H, HighlightScorer, alignSlashesToBeats, composeVerticalFrame } from "./highlight.js";

const AUTO_CLIP_KEY = "starblade_auto_clip";

export class HighlightRecorder {
  constructor(game) {
    this.game = game;
    this.recording = false;
    this.recorder = null;
    this.chunks = [];
    this.startTime = 0;
    this.timerId = 0;
    // V0077 自动十五秒竖屏高光
    this.autoDuration = HIGHLIGHT_DURATION;
    this.autoActive = false;
    this.autoEnabled = localStorage.getItem(AUTO_CLIP_KEY) === "1"; // 默认不录：边打边录会拖慢画面
    this.autoStartPerf = 0;
    this.autoDurationActual = HIGHLIGHT_DURATION;
    this.scorer = new HighlightScorer();
    this.slashTimes = [];
    this.lastAlignment = null;
    this.pendingHighlight = null;
    this.lastSaved = null;
    this.autoFrames = 0;
    this._autoComposer = 0;
    this._autoRec = null;
    this._autoChunks = [];
    this._lastFinishers = 0;
    this._lastBossDrop = 0;
    this.verticalCanvas = document.createElement("canvas");
    this.verticalCanvas.width = VERTICAL_W; this.verticalCanvas.height = VERTICAL_H;
    this.verticalCanvas.id = "sbx-highlight-canvas";
    this.verticalCtx = this.verticalCanvas.getContext("2d");
    this._mountBadge();
    this._mountSaveButton();
    this._hookGameEvents();

    window.addEventListener("keydown", e => {
      if (e.code === "F9") {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  _hookGameEvents() {
    const ev = this.game?.events; if (!ev?.on) return;
    ev.on("parry", () => this.note("parry"));
    ev.on("dodge", () => this.note("graze"));
    ev.on("barrel", () => this.note("barrel"));
    ev.on("hurt", () => this.note("hurt"));
    ev.on("kill", d => this.note(d?.enemy?.isBoss ? "boss" : d?.enemy?.elite ? "elite" : "kill"));
    ev.on("slash", () => { if (this.autoActive) this._recordSlashAt(performance.now() / 1000); });
    ev.on("hit", () => { if (this.autoActive) this._recordSlashAt(performance.now() / 1000); });
    ev.on("step", () => this._onStep());
  }
  note(kind, now = performance.now() / 1000) {
    if (this.game.mode !== "playing") return this.scorer.heat;
    this.scorer.add(kind, now);
    if (this.autoEnabled && this.scorer.shouldTrigger(now)) this.triggerAutoHighlight();
    return this.scorer.heat;
  }
  _onStep() {
    const g = this.game; if (g.mode !== "playing") return;
    if ((g.stats?.finishers || 0) > this._lastFinishers) { this._lastFinishers = g.stats.finishers; this.note("finisher"); }
    const hist = g.audio?.beatSync?.history || [];
    for (const rec of hist) {
      if (rec.kind === "boss_phase" && rec.dropTime > this._lastBossDrop + 0.001) { this._lastBossDrop = rec.dropTime; this.note("boss_phase", rec.at || performance.now() / 1000); }
    }
  }
  _recordSlashAt(now) {
    if (!this.autoActive) return;
    const t = now - this.autoStartPerf;
    if (t < 0) return;
    if (!this.slashTimes.length || t - this.slashTimes[this.slashTimes.length - 1] > 0.04) this.slashTimes.push(t);
  }

  _mountSaveButton() {
    if (document.getElementById("sbx-highlight-save")) return;
    const btn = document.createElement("button");
    btn.id = "sbx-highlight-save"; btn.type = "button";
    btn.textContent = "保存刚录好的 15 秒竖屏片段"; btn.className = "btn-secondary";
    btn.style.display = "none";
    btn.addEventListener("click", () => this.saveHighlight());
    (document.querySelector("#pause-overlay .modal-actions") || document.body).appendChild(btn);
    this.saveBtn = btn;
    const toggle = document.getElementById("auto-clip");
    if (!toggle) return;
    toggle.checked = this.autoEnabled;
    toggle.addEventListener("change", () => { this.autoEnabled = toggle.checked; localStorage.setItem(AUTO_CLIP_KEY, toggle.checked ? "1" : "0"); });
  }
  _showSaveButton(show) { if (this.saveBtn) this.saveBtn.style.display = show ? "inline-flex" : "none"; }

  triggerAutoHighlight(duration = null) {
    if (this.autoActive || this.recording) return false;
    if (this.game.mode !== "playing") return false;
    const dur = duration != null ? Number(duration) : this.autoDuration;
    this.autoActive = true;
    this.autoStartPerf = performance.now() / 1000;
    this.autoDurationActual = dur > 0 ? dur : HIGHLIGHT_DURATION;
    this.slashTimes = []; this.lastAlignment = null; this.autoFrames = 0;
    this._showSaveButton(false);
    // 竖屏合成 + MediaRecorder
    this._autoChunks = []; this._autoRec = null;
    try {
      if (typeof this.verticalCanvas.captureStream === "function" && typeof MediaRecorder !== "undefined") {
        const stream = this.verticalCanvas.captureStream(60);
        const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9"
          : MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm";
        this._autoRec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
        this._autoRec.ondataavailable = ev => { if (ev.data && ev.data.size > 0) this._autoChunks.push(ev.data); };
        this._autoRec.onstop = () => this._finishAutoBlob();
        this._autoRec.start(200);
      }
    } catch { this._autoRec = null; }
    if (this.badge) this.badge.style.display = "inline-flex";
    this._composeAutoFrame();
    return true;
  }
  _composeAutoFrame() {
    if (!this.autoActive) return;
    const now = performance.now() / 1000;
    const elapsed = now - this.autoStartPerf;
    if (elapsed >= this.autoDurationActual) { this.finishAutoHighlight(); return; }
    const g = this.game, audio = g.audio;
    const bpm = audio?.theme?.playBpm || audio?.theme?.bpm || 132;
    const alignment = alignSlashesToBeats(this.slashTimes, bpm, 0);
    this.lastAlignment = alignment;
    const hero = window.__STARBLADE_CHARACTER__?.getActive?.();
    composeVerticalFrame(this.verticalCtx, g.canvas, {
      time: elapsed, bpm, anchor: 0,
      alignedSlashes: alignment.aligned,
      character: hero?.name || "星刃行者",
      weapon: g.weapon?.name || "太刀",
      skin: "当前涂装",
      streak: g.streak || 0, parries: g.stats?.parries || 0, finishers: g.stats?.finishers || 0,
    });
    this.autoFrames++;
    if (this.badge) this.badge.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:#f5c451"></span><span>正在录片段 ${Math.max(0, this.autoDurationActual - elapsed).toFixed(1)} 秒 · 9:16</span>`;
    this._autoComposer = requestAnimationFrame(() => this._composeAutoFrame());
  }
  finishAutoHighlight() {
    if (!this.autoActive) return;
    this.autoActive = false;
    cancelAnimationFrame(this._autoComposer); this._autoComposer = 0;
    if (this.badge) this.badge.style.display = "none";
    if (this._autoRec && this._autoRec.state !== "inactive") { try { this._autoRec.stop(); } catch { this._finishAutoBlob(); } }
    else this._finishAutoBlob();
  }
  _finishAutoBlob() {
    const blob = new Blob(this._autoChunks, { type: "video/webm" });
    this._autoChunks = []; this._autoRec = null;
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    this.pendingHighlight = {
      url, blob, filename: `STARBLADE-Highlight-15s-Vertical-${stamp}.webm`,
      width: VERTICAL_W, height: VERTICAL_H, duration: HIGHLIGHT_DURATION, frames: this.autoFrames,
      alignment: this.lastAlignment,
    };
    this._showSaveButton(true);
    this._toast("15 秒片段录好了", "按 ESC 暂停，在菜单里保存", "#1ed760");
  }
  saveHighlight() {
    const h = this.pendingHighlight;
    if (!h) return false;
    const a = document.createElement("a");
    a.href = h.url; a.download = h.filename;
    document.body.appendChild(a); a.click(); a.remove();
    this.lastSaved = { file: h.filename, width: h.width, height: h.height, duration: h.duration, frames: h.frames, at: Date.now(), hasBeatAlignment: !!h.alignment };
    this._showSaveButton(false);
    this.pendingHighlight = null;
    this._toast("15 秒竖屏高光已保存", `${h.filename} · 9:16 · ${h.width}×${h.height}`, "#1ed760");
    return true;
  }
  _toast(title, body, color) { this.game.ui?.showToast?.(title, body, color); }

  _mountBadge() {
    if (document.getElementById("sbx-rec-pill")) return;
    const el = document.createElement("div");
    el.id = "sbx-rec-pill";
    el.style.cssText = `
      position:fixed;left:20px;bottom:64px;z-index:30;pointer-events:none;
      display:none;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;
      background:rgba(32,8,14,.92);border:1px solid #ff3b6b;color:#fff;
      font:900 11.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
      box-shadow:0 0 18px rgba(255,59,107,.45);
    `;
    document.body.appendChild(el);
    this.badge = el;
  }

  toggle() {
    if (this.recording) this.stop();
    else this.start();
  }

  start() {
    const canvas = document.getElementById("game-canvas");
    if (!canvas || typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      this.game.ui?.showToast?.("录屏不可用", "当前环境不支持 Canvas MediaRecorder", "#ff3b6b");
      return false;
    }
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm";
    try {
      const stream = canvas.captureStream(60);
      this.chunks = [];
      this.recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      this.recorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) this.chunks.push(ev.data); };
      this.recorder.onstop = () => this._exportBlob();
      this.recorder.start(250);
      this.recording = true;
      this.startTime = performance.now();
      if (this.badge) this.badge.style.display = "inline-flex";
      this.timerId = setInterval(() => this._tickBadge(), 250);
      this._tickBadge();
      this.game.ui?.showToast?.("开始录制 60fps 战局高光", "再次按 [F9] 结束并保存 .webm 视频", "#ff3b6b");
      return true;
    } catch (err) {
      this.game.ui?.showToast?.("录屏启动失败", String(err), "#ff3b6b");
      return false;
    }
  }

  _tickBadge() {
    if (!this.recording || !this.badge) return;
    const sec = Math.floor((performance.now() - this.startTime) / 1000);
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    this.badge.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:#ff3b6b"></span><span>录像 ${m}:${s} · [F9 停止]</span>`;
    if (sec >= 45) this.stop();
  }

  stop() {
    if (!this.recording) return;
    this.recording = false;
    clearInterval(this.timerId);
    if (this.badge) this.badge.style.display = "none";
    try { this.recorder?.stop(); } catch {}
  }

  _exportBlob() {
    if (!this.chunks.length) return;
    const blob = new Blob(this.chunks, { type: "video/webm" });
    this.chunks = [];
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `STARBLADE-Highlight-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    this.game.ui?.showToast?.("60fps 高光视频已保存!", "已导出 .webm 战斗录像文件", "#1ed760");
  }
}
