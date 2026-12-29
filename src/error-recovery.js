// V0098 错误自救：捕获运行时异常与连续帧崩溃，写入本地持久化日志，弹出可复制诊断面板并支持「从本关重开」。
import { iconSvg } from "./icons.js";
import { getWeapon } from "./weapons.js";

export const ERROR_LOG_KEY = "starblade_error_log_v1";
export const MAX_ERROR_LOG_ENTRIES = 50;

const MODAL_STYLE_ID = "starblade-error-recovery-style";

function safeJsonParse(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function normalizeError(err, fallbackMsg = "Unknown runtime error") {
  if (err instanceof Error) {
    return {
      name: err.name || "Error",
      message: err.message || fallbackMsg,
      stack: String(err.stack || `${err.name}: ${err.message}`),
    };
  }
  if (err && typeof err === "object") {
    const msg = err.message || err.reason?.message || String(err.reason || err);
    const stack = err.stack || err.reason?.stack || (err.filename ? `${err.filename}:${err.lineno || 0}:${err.colno || 0}` : "");
    return { name: err.name || "RuntimeError", message: String(msg || fallbackMsg), stack: String(stack || msg) };
  }
  return { name: "RuntimeError", message: String(err || fallbackMsg), stack: String(err || fallbackMsg) };
}

function ensureStyles() {
  if (typeof document === "undefined" || document.getElementById(MODAL_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = MODAL_STYLE_ID;
  style.textContent = `
    .err-overlay {
      position: fixed; inset: 0; z-index: 9999;
      display: flex; align-items: center; justify-content: center;
      padding: 24px; background: rgba(4, 7, 15, 0.82);
      backdrop-filter: blur(10px);
    }
    .err-overlay.hidden { display: none; }
    .err-card {
      width: min(680px, 94vw);
      background: linear-gradient(165deg, rgba(16, 22, 38, 0.97), rgba(8, 12, 22, 0.98));
      border: 1px solid rgba(255, 77, 109, 0.55);
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.65), 0 0 36px rgba(255, 77, 109, 0.16);
      border-radius: 14px; padding: 24px 26px; color: #e9f2ff;
      display: flex; flex-direction: column; gap: 14px;
    }
    .err-head { display: flex; align-items: center; gap: 14px; }
    .err-icon {
      width: 44px; height: 44px; border-radius: 10px; flex: 0 0 44px;
      display: grid; place-items: center;
      background: rgba(255, 77, 109, 0.16);
      border: 1px solid rgba(255, 77, 109, 0.5);
      color: #ff6b8b;
    }
    .err-icon svg { width: 24px; height: 24px; }
    .err-kicker {
      font-size: 11px; letter-spacing: 0.18em; font-weight: 700;
      color: #ff6b8b; text-transform: uppercase;
    }
    .err-title { margin: 2px 0 0; font-size: 22px; font-weight: 800; color: #f6fbff; }
    .err-meta {
      display: flex; flex-wrap: wrap; gap: 8px;
      font-size: 12px; color: #a7bedb;
    }
    .err-pill {
      padding: 4px 10px; border-radius: 999px;
      background: rgba(56, 242, 255, 0.09);
      border: 1px solid rgba(56, 242, 255, 0.28);
      color: #bfefff;
    }
    .err-pill.warn {
      background: rgba(245, 196, 81, 0.1);
      border-color: rgba(245, 196, 81, 0.35);
      color: #ffe29a;
    }
    .err-desc { margin: 0; font-size: 13px; line-height: 1.55; color: #b9cce6; }
    .err-report {
      width: 100%; height: 170px; resize: none; box-sizing: border-box;
      padding: 12px 14px; border-radius: 10px;
      background: rgba(4, 8, 16, 0.9);
      border: 1px solid rgba(124, 152, 196, 0.28);
      color: #d6e9ff; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px; line-height: 1.5;
    }
    .err-report:focus { outline: 1px solid #38f2ff; }
    .err-foot {
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; flex-wrap: wrap; margin-top: 2px;
    }
    .err-status { font-size: 12px; color: #7ee8fa; min-height: 16px; }
    .err-actions { display: flex; gap: 10px; flex-wrap: wrap; }
  `;
  document.head.appendChild(style);
}

export class ErrorRecoverySystem {
  constructor(game) {
    this.game = game;
    this.visible = false;
    this.lastEntry = null;
    this._el = null;
    this._onWindowError = null;
    this._onRejection = null;
    this._offFrame = null;
    this._bind();
    if (typeof window !== "undefined") window.__STARBLADE_ERROR_RECOVERY__ = this;
  }

  _bind() {
    if (typeof window === "undefined") return;
    this._onWindowError = ev => {
      const msg = String(ev?.message || ev?.error?.message || "");
      if (msg.includes("ResizeObserver loop")) return;
      this.report(ev?.error || { message: msg, filename: ev?.filename, lineno: ev?.lineno, colno: ev?.colno }, {
        source: "window.error",
        showModal: true,
      });
    };
    this._onRejection = ev => {
      this.report(ev?.reason || "Unhandled promise rejection", {
        source: "unhandledrejection",
        showModal: true,
      });
    };
    window.addEventListener("error", this._onWindowError);
    window.addEventListener("unhandledrejection", this._onRejection);
    if (this.game?.events?.on) {
      this._offFrame = this.game.events.on("frameError", payload => {
        const consecutive = Number(payload?.consecutive) || 1;
        this.report(payload?.error || "Frame loop error", {
          source: "frameLoop",
          // Single-frame self-healing logs silently; repeated consecutive crashes open the recovery modal!
          showModal: consecutive >= 3,
        });
      });
    }
  }

  getLogs() {
    try {
      const raw = localStorage.getItem(ERROR_LOG_KEY);
      return raw ? safeJsonParse(raw, []) : [];
    } catch {
      return [];
    }
  }

  clearLogs() {
    try { localStorage.removeItem(ERROR_LOG_KEY); } catch {}
  }

  _buildContext() {
    const g = this.game;
    const stageNum = (g?.stageIdx || 0) + 1;
    const waveNum = (g?.waveIdx || 0) + 1;
    return {
      mode: g?.mode || "unknown",
      runKind: g?.world ? "adventure" : g?.trial ? "daily" : g?.sandbox ? "sandbox" : g?.endless ? "endless" : g?.retroV1 ? "retroV1" : "campaign",
      stage: stageNum,
      wave: waveNum,
      weapon: g?.weapon?.id || "unknown",
      difficulty: g?.difficulty?.id || "normal",
      seed: g?.seed ?? null,
      platform: window.starbladeDesktop?.isDesktop ? `desktop/${window.starbladeDesktop.platform}` : "web",
    };
  }

  formatEntry(entry) {
    const ctx = entry.context || {};
    return [
      `=== STARBLADE 运行异常诊断报告 ===`,
      `时间: ${entry.at}`,
      `来源: ${entry.source} (${ctx.platform || "web"})`,
      `状态: mode=${ctx.mode} · kind=${ctx.runKind} · STAGE ${ctx.stage} WAVE ${ctx.wave}`,
      `配置: weapon=${ctx.weapon} · difficulty=${ctx.difficulty} · seed=${ctx.seed ?? "-"}`,
      `错误: ${entry.name}: ${entry.message}`,
      `堆栈:`,
      entry.stack || "(无堆栈信息)",
    ].join("\n");
  }

  report(err, { source = "runtime", showModal = true } = {}) {
    const norm = normalizeError(err);
    const entry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      source,
      name: norm.name,
      message: norm.message,
      stack: norm.stack.slice(0, 2400),
      context: this._buildContext(),
    };
    this.lastEntry = entry;

    // Persist locally into localStorage ring buffer
    const logs = this.getLogs();
    logs.push(entry);
    while (logs.length > MAX_ERROR_LOG_ENTRIES) logs.shift();
    try {
      localStorage.setItem(ERROR_LOG_KEY, JSON.stringify(logs));
    } catch {}

    // Also persist to native log file when running inside Electron desktop shell
    try {
      window.starbladeDesktop?.appendErrorLog?.(this.formatEntry(entry));
    } catch {}

    if (showModal) this.show(entry, logs.length);
    return entry;
  }

  _ensureModal() {
    if (this._el) return this._el;
    ensureStyles();
    const root = document.getElementById("game-root") || document.body;
    const overlay = document.createElement("div");
    overlay.id = "error-recovery-overlay";
    overlay.className = "err-overlay hidden";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = `
      <div class="err-card">
        <div class="err-head">
          <div class="err-icon">${iconSvg("dodge")}</div>
          <div>
            <div class="err-kicker">错误自救</div>
            <h2 class="err-title">检测到运行异常，已自动写入本地日志</h2>
          </div>
        </div>
        <div id="err-meta-pills" class="err-meta"></div>
        <p class="err-desc">战斗进度与强化构筑已保留。你可以直接从当前关卡安全重开，或复制下方诊断信息用于排查。</p>
        <textarea id="err-report-text" class="err-report" readonly spellcheck="false"></textarea>
        <div class="err-foot">
          <span id="err-copy-status" class="err-status"></span>
          <div class="err-actions">
            <button id="btn-err-restart-stage" class="btn-primary" type="button">从本关重开</button>
            <button id="btn-err-copy" class="btn-secondary" type="button">复制错误信息</button>
            <button id="btn-err-home" class="btn-ghost" type="button">返回标题</button>
          </div>
        </div>
      </div>
    `;
    root.appendChild(overlay);
    overlay.querySelector("#btn-err-restart-stage").addEventListener("click", () => this.restartCurrentStage());
    overlay.querySelector("#btn-err-copy").addEventListener("click", () => this.copyReport());
    overlay.querySelector("#btn-err-home").addEventListener("click", () => {
      this.hide();
      this.game?.returnToTitle?.();
    });
    this._el = overlay;
    return overlay;
  }

  show(entry = this.lastEntry, totalLogs = this.getLogs().length) {
    if (typeof document === "undefined" || !entry) return;
    const el = this._ensureModal();
    if (this.game?.mode === "playing") {
      this.game.mode = "paused";
      this.game._clearInputs?.();
    }
    const ctx = entry.context || {};
    const pills = el.querySelector("#err-meta-pills");
    pills.innerHTML = "";
    const addPill = (text, warn = false) => {
      const span = document.createElement("span");
      span.className = warn ? "err-pill warn" : "err-pill";
      span.textContent = text;
      pills.appendChild(span);
    };
    addPill(`第 ${ctx.stage || 1} 关 · 第 ${ctx.wave || 1} 波`);
    addPill(`兵器 ${ctx.weapon ? getWeapon(ctx.weapon).name : "未知"} · 种子 ${ctx.seed ?? "-"}`);
    addPill(`本地日志已写入（共 ${totalLogs} 条）`, true);

    const textarea = el.querySelector("#err-report-text");
    textarea.value = this.formatEntry(entry);
    el.querySelector("#err-copy-status").textContent = window.starbladeDesktop?.isDesktop
      ? "已同步写入 localStorage 与桌面 logs/runtime-errors.log"
      : "已保存至浏览器本地日志 (starblade_error_log_v1)";
    el.classList.remove("hidden");
    this.visible = true;
  }

  hide() {
    if (this._el) this._el.classList.add("hidden");
    this.visible = false;
  }

  async copyReport() {
    const el = this._ensureModal();
    const textarea = el.querySelector("#err-report-text");
    const status = el.querySelector("#err-copy-status");
    const text = textarea.value || "";
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {}
    if (!ok) {
      try {
        textarea.focus();
        textarea.select();
        ok = document.execCommand("copy");
      } catch {}
    }
    status.textContent = ok ? "已复制诊断信息到剪贴板" : "已全选诊断文本，请按 Ctrl+C / Cmd+C 复制";
    return ok;
  }

  restartCurrentStage() {
    this.hide();
    if (typeof this.game?.restartCurrentStage === "function") {
      this.game.restartCurrentStage();
    } else {
      this.game?.restartRun?.();
    }
  }
}
