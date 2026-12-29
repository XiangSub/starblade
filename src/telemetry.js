// Toggleable Live Combat Telemetry & DPS Breakdown Mini-HUD (Press TAB to toggle!)

export class CombatTelemetry {
  constructor(game) {
    this.game = game;
    this.visible = false;
    this.events = []; // { t, amt } over sliding 2.5s window
    this.totals = { weapon: 0, crit: 0, drone: 0, barrel: 0 };
    this.peakDps = 0;
    this.fps = 60;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.uiAcc = 0;

    this._mountDom();
    window.addEventListener("keydown", e => {
      if (e.code === "Tab" && e.shiftKey && this.game.mode === "playing") {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  _mountDom() {
    if (document.getElementById("sbx-telemetry")) return;
    const el = document.createElement("div");
    el.id = "sbx-telemetry";
    el.style.cssText = `
      position:fixed;right:20px;bottom:20px;z-index:16;pointer-events:none;
      display:none;width:230px;padding:10px 12px;border-radius:14px;
      background:rgba(8,13,24,.88);border:1px solid rgba(56,242,255,.32);backdrop-filter:blur(10px);
      font:700 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:#dbeafe;
      box-shadow:0 12px 30px rgba(0,0,0,.55);
    `;
    document.body.appendChild(el);
    this.el = el;
  }

  reset() {
    this.events.length = 0;
    this.totals = { weapon: 0, crit: 0, drone: 0, barrel: 0 };
    this.peakDps = 0;
  }

  toggle(force) {
    this.visible = typeof force === "boolean" ? force : !this.visible;
    if (this.el) this.el.style.display = this.visible && this.game.mode === "playing" ? "block" : "none";
  }

  record(source, amount) {
    if (!amount || amount <= 0) return;
    const now = performance.now() / 1000;
    this.events.push({ t: now, amt: amount });
    if (this.totals[source] !== undefined) this.totals[source] += amount;
    else this.totals.weapon += amount;
  }

  update(realDt) {
    this.fpsFrames++;
    this.fpsAcc += realDt;
    if (this.fpsAcc >= 0.4) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsFrames = 0;
      this.fpsAcc = 0;
    }

    if (!this.el) return;
    if (!this.visible || this.game.mode !== "playing") {
      this.el.style.display = "none";
      return;
    }
    this.el.style.display = "block";

    this.uiAcc += realDt;
    if (this.uiAcc < 0.12) return;
    this.uiAcc = 0;

    const now = performance.now() / 1000;
    const windowSec = 2.5;
    while (this.events.length > 0 && now - this.events[0].t > windowSec) this.events.shift();
    const sum = this.events.reduce((s, e) => s + e.amt, 0);
    const dps = Math.round(sum / windowSec);
    if (dps > this.peakDps) this.peakDps = dps;

    const totalAll = Math.max(1, this.totals.weapon + this.totals.crit + this.totals.drone + this.totals.barrel);
    const pct = k => Math.round((this.totals[k] / totalAll) * 100);

    this.el.innerHTML = `
      <div style="display:flex;justify-content:space-between;color:#38f2ff;font-weight:900;margin-bottom:4px">
        <span>伤害统计 [TAB]</span><span>${this.fps} FPS</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:900;color:#f5c451;margin-bottom:6px">
        <span>每秒伤害 ${dps}</span><span style="color:#94a3b8;font-size:11px">最高 ${this.peakDps}</span>
      </div>
      <div style="height:6px;border-radius:99px;overflow:hidden;display:flex;background:rgba(255,255,255,.08);margin-bottom:6px">
        <span style="width:${pct("weapon")}%;background:#38f2ff"></span>
        <span style="width:${pct("crit")}%;background:#f5c451"></span>
        <span style="width:${pct("drone")}%;background:#c084fc"></span>
        <span style="width:${pct("barrel")}%;background:#ff5c33"></span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;font-size:10.5px;color:#cbd5e1">
        <span><b style="color:#38f2ff">■</b> 普攻 ${pct("weapon")}%</span>
        <span><b style="color:#f5c451">■</b> 暴击 ${pct("crit")}%</span>
        <span><b style="color:#c084fc">■</b> 无人机 ${pct("drone")}%</span>
        <span><b style="color:#ff5c33">■</b> 爆破 ${pct("barrel")}%</span>
      </div>
    `;
  }
}
