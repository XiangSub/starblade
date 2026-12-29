// V0266 Boss 赌斗：开打前自选首领并自由叠加苛刻赌约条件（一血/无伤/速斩/禁冲刺/禁奥义/狂暴/弹反/连击），条件越狠赔率与奖励越高！
import { iconSvg } from "./icons.js";
import { createEnemy, createStageTerrain } from "./enemies.js";

export const BOSS_WAGER_SAVE_KEY = "starblade_boss_wager_v1";

export const WAGER_BOSSES = Object.freeze([
  {
    id: "twins", name: "双子棱镜刺客", en: "TWIN PHANTOMS", color: "#c084fc", icon: "clash",
    baseShards: 110, layout: "boss_pillars",
    desc: "双影高速协同突袭，残影陨落后另一体狂暴过载。",
    entries: [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }],
  },
  {
    id: "astra", name: "星渊巨像", en: "ASTRA CORE", color: "#ff5a36", icon: "nova",
    baseShards: 160, layout: "boss_pillars",
    desc: "三阶段全能星渊主宰，散射、重砸、十字激光与狂暴螺旋。",
    entries: [{ type: "boss", n: 1 }],
  },
  {
    id: "carrier", name: "天基轰炸母舰", en: "ORBITAL CARRIER", color: "#38bdf8", icon: "lightning",
    baseShards: 190, layout: "quad_cover",
    desc: "轨道无畏母舰，地毯轰炸、双翼激光与蜂群无人机齐发。",
    entries: [{ type: "carrier", n: 1 }],
  },
]);
export const WAGER_BOSS_BY_ID = Object.freeze(Object.fromEntries(WAGER_BOSSES.map(b => [b.id, b])));

export const WAGER_CONDITIONS = Object.freeze([
  { id: "one_hp",      name: "一血死斗",   mult: 1.20, icon: "heart",     color: "#f43f5e", desc: "主角强制锁 1 点生命，禁用星盾与复活，一击必倒。" },
  { id: "no_hit",      name: "无伤赌约",   mult: 0.80, icon: "parry",     color: "#38f2ff", desc: "全程零受击，受到任意伤害立刻判赌约失败。" },
  { id: "boss_frenzy", name: "狂暴双倍压", mult: 0.70, icon: "heavy",     color: "#ff5a36", desc: "首领生命值 +60%，移动与攻击节奏加快 25%。" },
  { id: "speed_45",    name: "45 秒速斩",  mult: 0.65, icon: "sprint",    color: "#ffd166", desc: "必须在 45 秒倒计时结束前斩杀首领。" },
  { id: "no_dash",     name: "禁冲刺",     mult: 0.55, icon: "clash",     color: "#fb923c", desc: "本场冲刺次数锁定为 0，纯靠走位与弹反周旋。" },
  { id: "parry_3",     name: "三连弹反令", mult: 0.50, icon: "nova",      color: "#38bdf8", desc: "击败首领前必须累计成功弹反至少 3 次。" },
  { id: "combo_30",    name: "三十连斩令", mult: 0.45, icon: "comet",     color: "#4ade80", desc: "本场最高连击数必须达到 30 以上。" },
  { id: "no_ult",      name: "禁奥义",     mult: 0.40, icon: "lightning", color: "#c084fc", desc: "星核能量锁定为 0，禁止释放 Q 终极奥义。" },
]);
export const WAGER_COND_BY_ID = Object.freeze(Object.fromEntries(WAGER_CONDITIONS.map(c => [c.id, c])));

export function computeWagerPayout(bossId, conditionIds = []) {
  const boss = WAGER_BOSS_BY_ID[bossId] || WAGER_BOSSES[1];
  const unique = [...new Set((conditionIds || []).filter(id => !!WAGER_COND_BY_ID[id]))];
  const bonusMult = unique.reduce((sum, id) => sum + WAGER_COND_BY_ID[id].mult, 0);
  const multiplier = +(1 + bonusMult).toFixed(2);
  const shards = Math.round(boss.baseShards * multiplier);
  const materials = { slag_iron: Math.max(2, Math.round(multiplier * 2)) };
  if (multiplier >= 1.8) materials.molten_core = Math.round(multiplier);
  if (multiplier >= 2.8) materials.titan_rivet = Math.max(1, Math.floor(multiplier - 1.5));
  if (multiplier >= 3.8) materials.dragon_ember = Math.max(1, Math.floor(multiplier - 2.5));
  const riskLabel = multiplier >= 4.0 ? "弑神豪赌" : multiplier >= 2.5 ? "绝境死斗" : multiplier >= 1.5 ? "高险赌约" : "常规赌斗";
  return { bossId: boss.id, bossName: boss.name, conditions: unique, multiplier, shards, materials, riskLabel };
}

export function evaluateWagerCompletion(state, condIds = []) {
  const set = new Set(condIds || []);
  if (set.has("speed_45") && state.elapsed > 45) return { ok: false, reason: "超时未斩杀（限 45 秒）" };
  if (set.has("no_hit") && state.hitsTaken > 0) return { ok: false, reason: "违反无伤赌约（已受击）" };
  if (set.has("parry_3") && state.parries < 3) return { ok: false, reason: `弹反次数不足（${state.parries}/3）` };
  if (set.has("combo_30") && state.maxCombo < 30) return { ok: false, reason: `连击数未达标（${state.maxCombo}/30）` };
  return { ok: true };
}

const WAGER_CSS = `
#bwag-overlay{position:fixed;inset:0;z-index:104;background:rgba(4,6,14,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#bwag-overlay.hidden{display:none!important;}
.bw-modal{width:min(1100px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 18px;border-radius:18px;background:linear-gradient(160deg,rgba(24,14,10,.98),rgba(8,10,18,.98));border:1px solid rgba(255,209,102,.52);box-shadow:0 24px 90px rgba(0,0,0,.74);color:#f5eee4;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.bw-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.bw-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ffd166;}
.bw-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff7e6;}
.bw-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.bw-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(255,209,102,.12);border:1px solid rgba(255,209,102,.4);font-size:11px;color:#ffeab8;}
.bw-pill b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff8dc;}
.bw-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f5eee4;font-size:18px;line-height:1;cursor:pointer;}
.bw-bosses{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;}
.bw-boss{padding:10px 12px;border-radius:12px;background:rgba(16,18,30,.86);border:1px solid rgba(255,255,255,.12);text-align:left;cursor:pointer;color:#edf4fc;display:flex;align-items:flex-start;gap:10px;}
.bw-boss.selected{border-color:var(--bc,#ffd166);background:color-mix(in srgb,var(--bc,#ffd166) 15%,rgba(16,18,30,.92));box-shadow:inset 0 0 14px color-mix(in srgb,var(--bc,#ffd166) 14%,transparent);}
.bw-bic{width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:var(--bc,#ffd166);flex:0 0 34px;margin-top:1px;}
.bw-bic .ic{width:20px;height:20px;}
.bw-bbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;}
.bw-btop{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.bw-bname{font-size:13.5px;font-weight:900;color:#fff7e8;white-space:nowrap;}
.bw-bdesc{font-size:10.5px;color:#a9bbd4;line-height:1.42;}
.bw-bbase{font:900 11.5px/1 ui-monospace,Menlo,monospace;color:#ffd166;white-space:nowrap;flex:none;padding:2px 7px;border-radius:999px;background:rgba(255,209,102,.12);border:1px solid rgba(255,209,102,.32);}
.bw-sec-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:900;color:#ffd8a8;}
.bw-sec-acts{display:flex;gap:6px;}
.bw-mini-btn{padding:3px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e2ecf8;font-size:10.5px;font-weight:800;cursor:pointer;}
.bw-conds{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}
.bw-cond{padding:8px 10px;border-radius:11px;background:rgba(16,20,32,.86);border:1px solid rgba(255,255,255,.1);text-align:left;cursor:pointer;color:#edf4fc;display:flex;flex-direction:column;gap:4px;}
.bw-cond.on{border-color:var(--cc,#ffd166);background:color-mix(in srgb,var(--cc,#ffd166) 16%,rgba(16,20,32,.92));}
.bw-ctop{display:flex;align-items:center;gap:6px;}
.bw-ctop .ic{width:14px;height:14px;color:var(--cc,#ffd166);}
.bw-cname{font-size:12px;font-weight:900;}
.bw-cmult{margin-left:auto;font:900 11.5px/1 ui-monospace,Menlo,monospace;color:#ffd166;}
.bw-cdesc{font-size:10px;line-height:1.38;color:#b2c2d8;}
.bw-payout{display:flex;align-items:center;gap:14px;padding:9px 13px;border-radius:12px;background:rgba(255,209,102,.09);border:1px solid rgba(255,209,102,.38);flex-wrap:wrap;}
.bw-p-risk{font-size:13px;font-weight:900;color:#ffd166;}
.bw-p-mult{font:900 18px/1 ui-monospace,Menlo,monospace;color:#ff9f43;}
.bw-p-shards{font:900 15px/1 ui-monospace,Menlo,monospace;color:#fff6cc;}
.bw-p-mats{font-size:11px;color:#cbd5e1;margin-left:auto;}
.bw-foot{display:flex;align-items:center;gap:10px;}
.bw-note{font-size:10.5px;color:#a6b8d0;margin-right:auto;}
.bw-start{padding:9px 20px;border-radius:10px;border:1px solid rgba(255,209,102,.7);background:linear-gradient(135deg,#ff5a36,#ffd166);color:#140c08;font-size:13px;font-weight:900;cursor:pointer;}
.bw-start:hover{filter:brightness(1.06);}
.bw-btn{padding:7px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#e2ecf8;font-size:11.5px;font-weight:800;cursor:pointer;}
#bwag-hud{position:fixed;left:50%;top:114px;transform:translateX(-50%);z-index:26;pointer-events:none;display:none;align-items:center;gap:11px;padding:6px 15px;border-radius:12px;background:rgba(22,12,8,.92);border:1px solid rgba(255,209,102,.65);box-shadow:0 10px 32px rgba(0,0,0,.62);font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#fff6e2;}
#bwag-hud.show{display:inline-flex;}
.bw-h-title{font:900 12.5px/1 ui-monospace,Menlo,monospace;color:#ffd166;}
.bw-h-pay{font:900 12px/1 ui-monospace,Menlo,monospace;color:#ff9f43;}
.bw-h-chips{display:flex;align-items:center;gap:6px;font:900 10.5px/1 ui-monospace,Menlo,monospace;}
.bw-h-chip{padding:3px 7px;border-radius:6px;background:rgba(255,255,255,.07);border:1px solid rgba(255,209,102,.42);color:#ffe8b8;}
.bw-h-chip.ok{border-color:#4ade80;background:rgba(34,197,94,.2);color:#bbf7d0;}
.bw-h-chip.warn{border-color:#f87171;background:rgba(239,68,68,.22);color:#fecaca;}
`;

export class BossWagerMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.selectedBossId = "astra";
    this.selectedConds = new Set(["no_hit", "speed_45"]);
    this.state = null;
    this._starting = false;
    this.records = this._loadRecords();
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_BOSS_WAGER__ = this;
  }
  _loadRecords() {
    try {
      const p = JSON.parse(localStorage.getItem(BOSS_WAGER_SAVE_KEY) || "null");
      return {
        wins: Math.max(0, Math.floor(Number(p?.wins) || 0)),
        bestMultiplier: Number(p?.bestMultiplier) > 0 ? +Number(p.bestMultiplier).toFixed(2) : 0,
        highestPayout: Math.max(0, Math.floor(Number(p?.highestPayout) || 0)),
        totalShardsWon: Math.max(0, Math.floor(Number(p?.totalShardsWon) || 0)),
      };
    } catch { return { wins: 0, bestMultiplier: 0, highestPayout: 0, totalShardsWon: 0 }; }
  }
  _saveRecords() {
    try { localStorage.setItem(BOSS_WAGER_SAVE_KEY, JSON.stringify(this.records)); } catch {}
  }
  _injectStyles() {
    if (document.getElementById("bwag-style")) return;
    const st = document.createElement("style");
    st.id = "bwag-style";
    st.textContent = WAGER_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("bwag-hud")) {
      const hud = document.createElement("div");
      hud.id = "bwag-hud";
      document.body.appendChild(hud);
      this.hudEl = hud;
    } else {
      this.hudEl = document.getElementById("bwag-hud");
    }
    if (!document.getElementById("bwag-overlay")) {
      const ov = document.createElement("div");
      ov.id = "bwag-overlay";
      ov.className = "overlay hidden";
      ov.innerHTML = `
        <div class="bw-modal">
          <header class="bw-head">
            <div>
              <div class="bw-kicker">高风险首领赌斗</div>
              <h2 class="bw-title">深渊首领赌斗台</h2>
            </div>
            <div class="bw-head-right">
              <span class="bw-pill">赌斗胜场 <b id="bw-wins">0</b></span>
              <span class="bw-pill">最高倍率 <b id="bw-best-mult">×0.00</b></span>
              <span class="bw-pill">单局最高赏金 <b id="bw-best-pay">0 ✦</b></span>
              <button id="bw-close" class="bw-x" type="button" title="关闭">×</button>
            </div>
          </header>
          <div id="bw-bosses" class="bw-bosses"></div>
          <div class="bw-sec-head">
            <span>开打前自选加码条件（叠加越多，赔率与稀有熔铸材料越丰厚）</span>
            <div class="bw-sec-acts">
              <button id="bw-clear-conds" class="bw-mini-btn" type="button">清空条件</button>
              <button id="bw-all-conds" class="bw-mini-btn" type="button" style="border-color:rgba(255,209,102,.5);color:#ffd166">全选满倍豪赌</button>
            </div>
          </div>
          <div id="bw-conds" class="bw-conds"></div>
          <div id="bw-payout" class="bw-payout"></div>
          <footer class="bw-foot">
            <span class="bw-note">所有已选条件将在战斗中严格生效，任意一条违约立即判负；成功斩杀首领即刻兑现全部翻倍赏金！</span>
            <button id="bw-back-btn" class="bw-btn" type="button">返回</button>
            <button id="bw-start-btn" class="bw-start" type="button">立下赌约 · 开战！</button>
          </footer>
        </div>`;
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("bwag-overlay");
    }
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const b = e.target?.closest?.("[data-bw-boss]");
      if (b) { this.selectedBossId = b.dataset.bwBoss; this.renderSetup(); return; }
      const c = e.target?.closest?.("[data-bw-cond]");
      if (c) {
        const id = c.dataset.bwCond;
        if (this.selectedConds.has(id)) this.selectedConds.delete(id);
        else this.selectedConds.add(id);
        this.renderSetup();
        return;
      }
      if (e.target?.closest?.("#bw-clear-conds")) { this.selectedConds.clear(); this.renderSetup(); return; }
      if (e.target?.closest?.("#bw-all-conds")) { this.selectedConds = new Set(WAGER_CONDITIONS.map(x => x.id)); this.renderSetup(); return; }
      if (e.target?.closest?.("#bw-start-btn")) { this.start(); return; }
      if (e.target?.closest?.("#bw-close") || e.target?.closest?.("#bw-back-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__BOSS_WAGER_HOOKED__ || !g.events?.on) return;
    g.__BOSS_WAGER_HOOKED__ = true;

    g.events.on("start", () => {
      if (!this._starting && this.active) this.abort(false);
    });
    g.events.on("title", () => {
      if (this.active) this.abort(false);
    });
    g.events.on("parry", () => {
      if (!this.active || !this.state || this.state.finished) return;
      this.state.parries++;
      this._syncHud();
    });
    g.events.on("hurt", () => {
      if (!this.active || !this.state || this.state.finished) return;
      this.state.hitsTaken++;
      if (this.state.condSet.has("no_hit")) {
        this._finish(false, "违反无伤赌约（已受击）");
      }
    });
    g.events.on("step", ({ dt }) => {
      if (this.active && this.state && !this.state.finished && g.mode === "playing") {
        this._update(dt);
      }
    });
  }

  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open() {
    window.__STARBLADE_HUB__?.toggle?.(false);
    document.getElementById("title-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.renderSetup();
    return this.getPreviewPayout();
  }
  close() {
    this.overlay?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.remove("hidden");
  }
  getPreviewPayout() {
    return computeWagerPayout(this.selectedBossId, [...this.selectedConds]);
  }
  renderSetup() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    $("bw-wins").textContent = String(this.records.wins);
    $("bw-best-mult").textContent = `×${this.records.bestMultiplier.toFixed(2)}`;
    $("bw-best-pay").textContent = `${this.records.highestPayout} ✦`;

    $("bw-bosses").innerHTML = WAGER_BOSSES.map(b => `
      <button type="button" class="bw-boss${this.selectedBossId === b.id ? " selected" : ""}" data-bw-boss="${b.id}" style="--bc:${b.color}">
        <span class="bw-bic">${iconSvg(b.icon)}</span>
        <div class="bw-bbody">
          <div class="bw-btop"><span class="bw-bname">${b.name}</span><span class="bw-bbase">底池 ${b.baseShards} ✦</span></div>
          <div class="bw-bdesc">${b.desc}</div>
        </div>
      </button>`).join("");

    $("bw-conds").innerHTML = WAGER_CONDITIONS.map(c => {
      const on = this.selectedConds.has(c.id);
      return `<button type="button" class="bw-cond${on ? " on" : ""}" data-bw-cond="${c.id}" style="--cc:${c.color}">
        <div class="bw-ctop">${iconSvg(c.icon)}<span class="bw-cname">${c.name}</span><span class="bw-cmult">+${Math.round(c.mult * 100)}%</span></div>
        <div class="bw-cdesc">${c.desc}</div>
      </button>`;
    }).join("");

    const pay = this.getPreviewPayout();
    const matNames = { slag_iron: "矿渣铁", molten_core: "熔核晶", titan_rivet: "巨匠铆钉", dragon_ember: "龙炉余火" };
    const matLine = Object.entries(pay.materials).map(([k, v]) => `${matNames[k] || k} ×${v}`).join(" · ");
    $("bw-payout").innerHTML = `
      <span class="bw-p-risk">${pay.riskLabel}（已加 ${pay.conditions.length} 项条件）</span>
      <span class="bw-p-mult">总赔率 ×${pay.multiplier.toFixed(2)}</span>
      <span class="bw-p-shards">胜出赏金 ${pay.shards} ✦</span>
      <span class="bw-p-mats">附赠材料：${matLine}</span>`;
  }

  start(opts = {}) {
    if (opts.bossId && WAGER_BOSS_BY_ID[opts.bossId]) this.selectedBossId = opts.bossId;
    if (Array.isArray(opts.conditions)) this.selectedConds = new Set(opts.conditions.filter(id => !!WAGER_COND_BY_ID[id]));
    const payout = this.getPreviewPayout();
    const bossSpec = WAGER_BOSS_BY_ID[payout.bossId];
    const g = this.game;

    try {
      window.__STARBLADE_TUTORIAL__?.stop?.(false);
      window.__STARBLADE_DOJO__?.stop?.(false, false);
      window.__STARBLADE_BOSSRUSH__?.abort?.();
      window.__STARBLADE_HORDE__?.stop?.(false);
      window.__STARBLADE_FURNACE_DEFENSE__?.abort?.(false);
      window.__STARBLADE_GLADIATOR__?.abort?.(false);
      window.__STARBLADE_HUB__?.toggle?.(false);
    } catch {}

    this.overlay?.classList.add("hidden");
    this._starting = true;
    this.active = true;
    this.state = {
      bossId: bossSpec.id,
      bossName: bossSpec.name,
      condSet: new Set(payout.conditions),
      conditions: payout.conditions.slice(),
      payout,
      elapsed: 0,
      parries: 0,
      maxCombo: 0,
      hitsTaken: 0,
      finished: false,
      victory: false,
      failReason: "",
    };

    g.startRun(false, false, "bossWager", opts.seed ?? null);
    g.sandbox = false;
    g.endless = false;
    g.waveDelay = 0;

    const terrain = createStageTerrain(bossSpec.layout || "boss_pillars", g.arenaW, g.arenaH);
    g.pillars = terrain.pillars || [];
    g.barrels = terrain.barrels || [];
    g.enemies = [];
    g.bullets = [];
    g.mines = [];

    const p = g.player;
    p.x = g.arenaW * 0.5;
    p.y = g.arenaH * 0.72;
    p.vx = 0; p.vy = 0;
    const cs = this.state.condSet;
    if (cs.has("one_hp")) { p.maxHp = 1; p.hp = 1; p.shieldReady = false; p.revivesLeft = 0; }
    if (cs.has("no_dash")) { p.maxDashes = 0; p.dashes = 0; p.dashRecharge = 0; }
    if (cs.has("no_ult")) { p.energy = 0; g.buffers.ult = 0; }

    const frenzy = cs.has("boss_frenzy");
    for (let i = 0; i < bossSpec.entries.length; i++) {
      const ent = bossSpec.entries[i];
      for (let k = 0; k < ent.n; k++) {
        const bx = g.arenaW * 0.5 + (bossSpec.entries.length > 1 ? (i === 0 ? -150 : 150) : 0);
        const by = g.arenaH * 0.30;
        const b = createEnemy(ent.type, bx, by, 1.0);
        if (frenzy) {
          b.hp = Math.round(b.hp * 1.6);
          b.maxHp = b.hp;
          b.speed *= 1.25;
        }
        b.wagerBoss = true;
        g.enemies.push(b);
      }
    }
    g.enemyGrid?.rebuild?.(g.enemies);
    g.audio?.setBossMode?.(true);
    g.camX = g.arenaW * 0.5;
    g.camY = g.arenaH * 0.50;
    this._starting = false;

    g.vfx?.addRing?.(g.arenaW * 0.5, g.arenaH * 0.30, 220, "#ffd166", 8, 0.45);
    g.vfx?.addText?.(g.arenaW * 0.5, g.arenaH * 0.50, `赌斗开战 · ×${payout.multiplier.toFixed(2)} (${payout.shards} ✦)`, "#ffd166", 22, -26, 1.2);
    g.events?.emit?.("wager:start", { payout });
    this._syncHud();
    this.hudEl?.classList.add("show");
    return this.state;
  }

  abort(returnHome = false) {
    this.active = false;
    this.hudEl?.classList.remove("show");
    if (returnHome) this.game.returnToTitle();
  }

  _update(dt) {
    const g = this.game;
    const st = this.state;
    const cs = st.condSet;
    const p = g.player;
    g.waveDelay = 0;
    st.elapsed += dt;
    if ((g.combo || 0) > st.maxCombo) st.maxCombo = g.combo;

    if (cs.has("no_dash")) { p.maxDashes = 0; p.dashes = 0; p.dashRecharge = 0; g.buffers.dash = 0; }
    if (cs.has("no_ult")) { p.energy = 0; g.buffers.ult = 0; }
    if (cs.has("one_hp") && p.hp > 1) { p.maxHp = 1; p.hp = 1; }

    if (cs.has("speed_45") && st.elapsed > 45) {
      this._finish(false, "超时未斩杀（限 45 秒）");
      return;
    }

    const bossesAlive = g.enemies.some(e => e && e.hp > 0 && e.wagerBoss);
    if (!bossesAlive) {
      g.enemies = [];
      const check = evaluateWagerCompletion(st, st.conditions);
      if (!check.ok) this._finish(false, check.reason);
      else this._finish(true, "");
      return;
    }

    this._syncHud();
  }

  _finish(victory, failReason = "") {
    const g = this.game;
    const st = this.state;
    st.finished = true;
    st.victory = victory;
    st.failReason = failReason;
    this.active = false;
    this.hudEl?.classList.remove("show");
    g.audio?.setBossMode?.(false);

    if (victory) {
      const pay = st.payout;
      this.records.wins++;
      if (pay.multiplier > this.records.bestMultiplier) this.records.bestMultiplier = pay.multiplier;
      if (pay.shards > this.records.highestPayout) this.records.highestPayout = pay.shards;
      this.records.totalShardsWon += pay.shards;
      this._saveRecords();

      g.runShards += pay.shards;
      g.meta?.addShards?.(pay.shards);
      window.__STARBLADE_FOUNDRY__?.store?.addMaterials?.(pay.materials);
      if (window.__STARBLADE_LEGACY__?.store && g.weapon?.id) {
        window.__STARBLADE_LEGACY__.store.recordVictory(g.weapon.id, {
          mode: `首领赌斗 ×${pay.multiplier.toFixed(2)}`,
          score: pay.shards * 20,
          kills: 1,
          maxCombo: st.maxCombo,
          parries: st.parries,
          runSec: st.elapsed,
          grade: pay.multiplier >= 3.0 ? "SS" : "S",
        });
      }
    }

    g.mode = victory ? "victory" : "gameover";
    const sum = g._buildSummary();
    sum.stage = victory
      ? `首领赌斗大捷 · ×${st.payout.multiplier.toFixed(2)} 斩获 ${st.payout.shards} ✦`
      : `首领赌斗落败 · ${failReason || "战败"}`;
    g.ui?.syncMeta?.(g.meta);
    g.ui?.showEnd?.(victory, sum);
    g.events?.emit?.("wager:finish", { victory, payout: st.payout, failReason });
  }

  _syncHud() {
    if (!this.hudEl || !this.state) return;
    const st = this.state;
    const cs = st.condSet;
    const chips = [];
    if (cs.has("speed_45")) {
      const left = Math.max(0, 45 - st.elapsed);
      chips.push(`<span class="bw-h-chip${left <= 8 ? " warn" : ""}">限时 ${left.toFixed(1)} 秒</span>`);
    }
    if (cs.has("one_hp")) chips.push(`<span class="bw-h-chip warn">1 点生命</span>`);
    if (cs.has("no_hit")) chips.push(`<span class="bw-h-chip${st.hitsTaken === 0 ? " ok" : " warn"}">无伤</span>`);
    if (cs.has("no_dash")) chips.push(`<span class="bw-h-chip warn">禁冲刺</span>`);
    if (cs.has("no_ult")) chips.push(`<span class="bw-h-chip warn">禁奥义</span>`);
    if (cs.has("boss_frenzy")) chips.push(`<span class="bw-h-chip warn">狂暴</span>`);
    if (cs.has("parry_3")) chips.push(`<span class="bw-h-chip${st.parries >= 3 ? " ok" : ""}">弹反 ${st.parries}/3</span>`);
    if (cs.has("combo_30")) chips.push(`<span class="bw-h-chip${st.maxCombo >= 30 ? " ok" : ""}">连击 ${st.maxCombo}/30</span>`);

    this.hudEl.innerHTML = `
      <span class="bw-h-title">赌斗 · ${st.bossName}</span>
      <span class="bw-h-pay">×${st.payout.multiplier.toFixed(2)} (${st.payout.shards} ✦)</span>
      <span class="bw-h-chips">${chips.join("")}</span>`;
  }
}
