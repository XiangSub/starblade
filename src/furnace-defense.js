// V0264 守炉模式：守住地心熔炉十五波，敌人掉落本局专属材料（废铁/焦炭/熔晶），波间只能用本局捡到的材料加固熔炉防线！
import { iconSvg } from "./icons.js";
import { createEnemy, createStageTerrain } from "./enemies.js";
import { random } from "./rng.js";

export const FURNACE_DEFENSE_SAVE_KEY = "starblade_furnace_defense_v1";
export const FURNACE_TOTAL_WAVES = 15;

export const FURNACE_RUN_MATS = Object.freeze([
  { id: "scrap",   name: "废铁", color: "#94a3b8", icon: "heavy" },
  { id: "coal",    name: "焦炭", color: "#fb923c", icon: "comet" },
  { id: "crystal", name: "熔晶", color: "#38f2ff", icon: "nova"  },
]);

export const FURNACE_FORTIFICATIONS = Object.freeze([
  {
    id: "repair",
    name: "熔铁急修",
    icon: "heart",
    color: "#4ade80",
    maxLevel: 99,
    repeatable: true,
    cost: { scrap: 3 },
    desc: "立即修复熔炉 +150 点耐久（可重复加固）。",
  },
  {
    id: "armor",
    name: "锻钢炉甲",
    icon: "heavy",
    color: "#ffd166",
    maxLevel: 5,
    cost: { scrap: 4, coal: 2 },
    desc: "每级使熔炉最大耐久 +90、当前耐久 +90，并减少 10% 攻城伤害。",
  },
  {
    id: "shield",
    name: "热能护盾",
    icon: "parry",
    color: "#38bdf8",
    maxLevel: 4,
    cost: { scrap: 3, coal: 3 },
    desc: "为熔炉注入 +120 点热能护盾（优先吸收攻城伤害，波间可续充）。",
  },
  {
    id: "turret",
    name: "自动熔渣炮台",
    icon: "lightning",
    color: "#ff9f1c",
    maxLevel: 4,
    cost: { scrap: 5, coal: 3, crystal: 1 },
    desc: "在熔炉外环架设 1 座自动炮台，每 0.85 秒向逼近敌人发射高热熔渣弹。",
  },
  {
    id: "magma_ring",
    name: "熔岩护城环",
    icon: "comet",
    color: "#ff5a36",
    maxLevel: 3,
    cost: { scrap: 4, coal: 4, crystal: 1 },
    desc: "在熔炉周身展开灼热火环（每级扩大范围并提升灼烧伤害与减速）。",
  },
  {
    id: "blade_temper",
    name: "炉火淬刃",
    icon: "hammer",
    color: "#f43f5e",
    maxLevel: 5,
    cost: { scrap: 3, coal: 2 },
    desc: "借炉火淬炼自身兵器：本局伤害 +12% 并立即恢复主角 +30 生命。",
  },
]);
export const FURNACE_FORT_BY_ID = Object.freeze(Object.fromEntries(FURNACE_FORTIFICATIONS.map(f => [f.id, f])));

export const FURNACE_WAVES = Object.freeze([
  { wave: 1,  title: "试探前哨",     scale: 0.90, entries: [{ type: "rusher", n: 5 }, { type: "shooter", n: 2 }] },
  { wave: 2,  title: "铁骑冲阵",     scale: 0.95, entries: [{ type: "rusher", n: 6 }, { type: "spread", n: 2 }] },
  { wave: 3,  title: "火网压境",     scale: 1.00, entries: [{ type: "rusher", n: 5 }, { type: "shooter", n: 3 }, { type: "bomber", n: 2 }] },
  { wave: 4,  title: "狙击破壁",     scale: 1.05, entries: [{ type: "warden", n: 2 }, { type: "sniper", n: 2 }, { type: "rusher", n: 4 }] },
  { wave: 5,  title: "双影袭炉",     scale: 0.92, boss: true, entries: [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }, { type: "rusher", n: 3 }] },
  { wave: 6,  title: "蜂巢工兵",     scale: 1.12, entries: [{ type: "summoner", n: 2 }, { type: "bomber", n: 3 }, { type: "rusher", n: 5 }] },
  { wave: 7,  title: "暗影切入",     scale: 1.16, entries: [{ type: "assassin", n: 3 }, { type: "spread", n: 3 }, { type: "warden", n: 2 }] },
  { wave: 8,  title: "重装推进",     scale: 1.20, elites: 1, entries: [{ type: "warden", n: 4 }, { type: "shooter", n: 4 }, { type: "bomber", n: 2 }] },
  { wave: 9,  title: "交叉轨道炮",   scale: 1.24, elites: 2, entries: [{ type: "sniper", n: 4 }, { type: "assassin", n: 3 }, { type: "rusher", n: 5 }] },
  { wave: 10, title: "星渊巨像攻城", scale: 0.94, boss: true, entries: [{ type: "boss", n: 1 }, { type: "shooter", n: 2 }, { type: "bomber", n: 2 }] },
  { wave: 11, title: "爆破狂潮",     scale: 1.30, elites: 2, entries: [{ type: "bomber", n: 6 }, { type: "rusher", n: 6 }, { type: "summoner", n: 2 }] },
  { wave: 12, title: "精英方阵",     scale: 1.34, elites: 3, entries: [{ type: "warden", n: 4 }, { type: "sniper", n: 3 }, { type: "assassin", n: 3 }] },
  { wave: 13, title: "双母体压迫",   scale: 1.38, elites: 3, entries: [{ type: "summoner", n: 3 }, { type: "spread", n: 4 }, { type: "warden", n: 3 }] },
  { wave: 14, title: "绝境铁流",     scale: 1.42, elites: 4, entries: [{ type: "warden", n: 4 }, { type: "assassin", n: 4 }, { type: "sniper", n: 3 }, { type: "bomber", n: 4 }] },
  { wave: 15, title: "熔炉终局围城", scale: 1.00, boss: true, elites: 2, entries: [{ type: "boss", n: 1 }, { type: "twin_a", n: 1 }, { type: "warden", n: 2 }] },
]);

export function createFurnaceRunState() {
  return {
    wave: 1,
    totalWaves: FURNACE_TOTAL_WAVES,
    furnace: {
      x: 840, y: 480, r: 48,
      hp: 600, maxHp: 600,
      shield: 0, maxShield: 0,
      hitFlash: 0,
    },
    runMats: { scrap: 0, coal: 0, crystal: 0 },
    fortLevels: { repair: 0, armor: 0, shield: 0, turret: 0, magma_ring: 0, blade_temper: 0 },
    totalFortifies: 0,
    totalDropsPicked: 0,
    kills: 0,
    elapsed: 0,
    inIntermission: false,
    finished: false,
    victory: false,
  };
}

export function canApplyFortification(state, fortId) {
  const f = FURNACE_FORT_BY_ID[fortId];
  if (!f || !state) return { ok: false, reason: "invalid" };
  const lv = Number(state.fortLevels?.[fortId]) || 0;
  if (!f.repeatable && lv >= f.maxLevel) return { ok: false, reason: "max", level: lv };
  if (fortId === "repair" && state.furnace.hp >= state.furnace.maxHp) return { ok: false, reason: "full_hp" };
  const missing = {};
  let ok = true;
  for (const [mid, need] of Object.entries(f.cost)) {
    const have = Math.floor(Number(state.runMats?.[mid]) || 0);
    if (have < need) { missing[mid] = need - have; ok = false; }
  }
  if (!ok) return { ok: false, reason: "materials", cost: f.cost, missing };
  return { ok: true, cost: f.cost, fort: f, nextLevel: lv + 1 };
}

export function applyFortificationToState(state, fortId, player = null) {
  const check = canApplyFortification(state, fortId);
  if (!check.ok) return check;
  for (const [mid, need] of Object.entries(check.cost)) {
    state.runMats[mid] = Math.max(0, Math.floor(Number(state.runMats[mid]) || 0) - need);
  }
  state.fortLevels[fortId] = (state.fortLevels[fortId] || 0) + 1;
  state.totalFortifies++;

  const fn = state.furnace;
  if (fortId === "repair") {
    fn.hp = Math.min(fn.maxHp, fn.hp + 150);
  } else if (fortId === "armor") {
    fn.maxHp += 90;
    fn.hp = Math.min(fn.maxHp, fn.hp + 90);
  } else if (fortId === "shield") {
    fn.maxShield = Math.max(fn.maxShield, state.fortLevels.shield * 120);
    fn.shield = Math.min(fn.maxShield, fn.shield + 120);
  } else if (fortId === "blade_temper" && player) {
    player.dmgMult = +(player.dmgMult * 1.12).toFixed(4);
    player.hp = Math.min(player.maxHp, player.hp + 30);
  }
  return { ok: true, fortId, level: state.fortLevels[fortId], furnace: { ...fn }, runMats: { ...state.runMats } };
}

const FD_DEF_CSS = `
#fdef-hud{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:26;pointer-events:none;display:none;align-items:center;gap:12px;padding:7px 16px;border-radius:12px;background:rgba(16,10,12,.92);border:1px solid rgba(255,140,66,.58);box-shadow:0 10px 32px rgba(0,0,0,.6);font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#fff4e2;}
#fdef-hud.show{display:inline-flex;}
.fdef-h-wave{font:900 13px/1 ui-monospace,Menlo,monospace;color:#ffd166;}
.fdef-h-bar{width:136px;height:10px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;border:1px solid rgba(255,140,66,.36);position:relative;}
.fdef-h-fill{height:100%;background:linear-gradient(90deg,#ff5a36,#ffd166);transition:width .15s;}
.fdef-h-sh{position:absolute;inset:0;background:rgba(56,189,248,.48);transition:width .15s;}
.fdef-h-hp{font:900 11.5px/1 ui-monospace,Menlo,monospace;color:#ffe4be;}
.fdef-h-mats{display:flex;align-items:center;gap:8px;font:900 11.5px/1 ui-monospace,Menlo,monospace;}
.fdef-h-mat{display:inline-flex;align-items:center;gap:3px;}
.fdef-h-mat .ic{width:12px;height:12px;}
#fdef-inter-overlay{position:fixed;inset:0;z-index:102;background:rgba(5,7,14,.84);backdrop-filter:blur(7px);display:flex;align-items:center;justify-content:center;padding:12px;}
#fdef-inter-overlay.hidden{display:none!important;}
.fdef-modal{width:min(1040px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 18px;border-radius:18px;background:linear-gradient(160deg,rgba(22,12,11,.98),rgba(8,10,18,.98));border:1px solid rgba(255,140,66,.52);box-shadow:0 24px 90px rgba(0,0,0,.72);color:#f5ede2;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.fdef-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.fdef-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ff9f43;}
.fdef-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff6e5;}
.fdef-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.fdef-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(255,140,66,.12);border:1px solid rgba(255,159,67,.38);font-size:11.5px;color:#ffe6c2;}
.fdef-pill b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff8e6;}
.fdef-note{padding:6px 10px;border-radius:9px;background:rgba(255,209,102,.08);border:1px solid rgba(255,209,102,.28);font-size:11px;color:#ffe6a8;}
.fdef-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;}
.fdef-card{padding:10px 11px;border-radius:12px;background:rgba(16,20,32,.88);border:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:5px;}
.fdef-card-top{display:flex;align-items:center;gap:7px;}
.fdef-ic{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:var(--fc,#ff9f43);}
.fdef-ic .ic{width:16px;height:16px;}
.fdef-cname{font-size:13px;font-weight:900;color:#fff6e8;}
.fdef-clv{margin-left:auto;font:900 11px/1 ui-monospace,Menlo,monospace;color:var(--fc,#ffd166);}
.fdef-cdesc{font-size:10.5px;line-height:1.4;color:#b4c3d8;min-height:30px;}
.fdef-cfoot{display:flex;align-items:center;gap:6px;margin-top:auto;padding-top:3px;}
.fdef-costs{display:flex;flex-wrap:wrap;gap:4px;font-size:10px;flex:1;}
.fdef-chip{padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#e8dfd4;}
.fdef-chip.miss{color:#fda4af;border-color:rgba(248,113,113,.45);}
.fdef-buy{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,159,67,.5);background:rgba(255,140,66,.24);color:#fff6e2;font-size:11px;font-weight:900;cursor:pointer;white-space:nowrap;}
.fdef-buy:hover:not(:disabled){border-color:#ffd166;background:rgba(255,140,66,.38);}
.fdef-buy:disabled{opacity:.44;cursor:not-allowed;}
.fdef-foot{display:flex;align-items:center;gap:9px;padding-top:3px;}
.fdef-status{font-size:11px;color:#ffd8a8;margin-right:auto;}
.fdef-next{padding:8px 18px;border-radius:10px;border:1px solid rgba(255,209,102,.65);background:linear-gradient(135deg,#ff5a36,#ff9f1c);color:#fff;font-size:13px;font-weight:900;cursor:pointer;}
.fdef-next:hover{filter:brightness(1.08);}
.fdef-quit{padding:7px 13px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#d7e3f4;font-size:11.5px;font-weight:800;cursor:pointer;}
`;

export class FurnaceDefenseMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.state = null;
    this.drops = [];
    this.turretBolts = [];
    this._turretCd = 0;
    this._magmaTick = 0;
    this._siegeCd = new WeakMap();
    this._starting = false;
    this._lastMsg = "";
    this.records = this._loadRecords();
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FURNACE_DEFENSE__ = this;
  }
  _loadRecords() {
    try {
      const p = JSON.parse(localStorage.getItem(FURNACE_DEFENSE_SAVE_KEY) || "null");
      return {
        clears: Math.max(0, Math.floor(Number(p?.clears) || 0)),
        bestWave: Math.max(0, Math.floor(Number(p?.bestWave) || 0)),
        bestFurnaceHp: Math.max(0, Math.floor(Number(p?.bestFurnaceHp) || 0)),
        totalRuns: Math.max(0, Math.floor(Number(p?.totalRuns) || 0)),
      };
    } catch { return { clears: 0, bestWave: 0, bestFurnaceHp: 0, totalRuns: 0 }; }
  }
  _saveRecords() {
    try { localStorage.setItem(FURNACE_DEFENSE_SAVE_KEY, JSON.stringify(this.records)); } catch {}
  }
  _injectStyles() {
    if (document.getElementById("fdef-style")) return;
    const st = document.createElement("style");
    st.id = "fdef-style";
    st.textContent = FD_DEF_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("fdef-hud")) {
      const hud = document.createElement("div");
      hud.id = "fdef-hud";
      document.body.appendChild(hud);
      this.hudEl = hud;
    } else {
      this.hudEl = document.getElementById("fdef-hud");
    }
    if (!document.getElementById("fdef-inter-overlay")) {
      const ov = document.createElement("div");
      ov.id = "fdef-inter-overlay";
      ov.className = "overlay hidden";
      ov.innerHTML = `
        <div class="fdef-modal">
          <header class="fdef-head">
            <div>
              <div class="fdef-kicker">波间熔炉加固</div>
              <h2 class="fdef-title" id="fdef-inter-title">第 1 波击退 · 整备熔炉防线</h2>
            </div>
            <div class="fdef-head-right">
              <span class="fdef-pill">熔炉耐久 <b id="fdef-inter-hp">600 / 600</b></span>
              <span class="fdef-pill">废铁 <b id="fdef-m-scrap">0</b></span>
              <span class="fdef-pill" style="border-color:rgba(251,146,60,.45)">焦炭 <b id="fdef-m-coal">0</b></span>
              <span class="fdef-pill" style="border-color:rgba(56,242,255,.45)">熔晶 <b id="fdef-m-crystal">0</b></span>
            </div>
          </header>
          <div class="fdef-note">守炉规则：波间仅可使用本局击杀敌人掉落并拾取的战地材料（废铁 / 焦炭 / 熔晶）进行加固，无法动用据点外库存。</div>
          <div id="fdef-grid" class="fdef-grid"></div>
          <footer class="fdef-foot">
            <span id="fdef-status" class="fdef-status">选择加固项目后点击右侧按钮迎战下一波。</span>
            <button id="fdef-quit-btn" class="fdef-quit" type="button">撤离返回标题</button>
            <button id="fdef-next-btn" class="fdef-next" type="button">迎战第 2 波</button>
          </footer>
        </div>`;
      document.body.appendChild(ov);
      this.interOverlay = ov;
    } else {
      this.interOverlay = document.getElementById("fdef-inter-overlay");
    }
  }
  _bind() {
    this.interOverlay?.addEventListener("click", e => {
      const buy = e.target?.closest?.("[data-fdef-buy]");
      if (buy && !buy.disabled) { this.fortify(buy.dataset.fdefBuy); return; }
      if (e.target?.closest?.("#fdef-next-btn")) { this.launchNextWave(); return; }
      if (e.target?.closest?.("#fdef-quit-btn")) { this.abort(true); return; }
    });
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__FURNACE_DEFENSE_HOOKED__ || !g.events?.on) return;
    g.__FURNACE_DEFENSE_HOOKED__ = true;

    g.events.on("start", () => {
      if (!this._starting && this.active) this.abort(false);
    });
    g.events.on("title", () => {
      if (this.active) this.abort(false);
    });
    g.events.on("kill", ({ enemy }) => {
      if (!this.active || !this.state || !enemy) return;
      this.state.kills++;
      this._spawnMaterialDrop(enemy);
    });
    g.events.on("step", ({ dt }) => {
      if (this.active && this.state && !this.state.finished && !this.state.inIntermission && g.mode === "playing") {
        this._update(dt);
      }
    });
    g.events.on("draw", ({ ctx, isBloom }) => {
      if (this.active && this.state) this._draw(ctx, isBloom);
    });
  }

  start(seed = null) {
    const g = this.game;
    try {
      window.__STARBLADE_TUTORIAL__?.stop?.(false);
      window.__STARBLADE_DOJO__?.stop?.(false, false);
      window.__STARBLADE_BOSSRUSH__?.abort?.();
      window.__STARBLADE_HORDE__?.stop?.(false);
      window.__STARBLADE_FOUNDRY__?.overlay?.classList.add("hidden");
      window.__STARBLADE_STRONGHOLD__?.overlay?.classList.add("hidden");
      window.__STARBLADE_HUB__?.toggle?.(false);
    } catch {}

    this._starting = true;
    this.active = true;
    this.state = createFurnaceRunState();
    this.drops = [];
    this.turretBolts = [];
    this._turretCd = 0;
    this._magmaTick = 0;
    this._lastMsg = "";

    g.startRun(false, false, "furnaceDefense", seed);
    g.sandbox = false;
    g.endless = false;
    // Prevent default campaign wave auto-advance while Furnace Defense owns the waves
    g.waveDelay = 0;
    this.state.furnace.x = g.arenaW * 0.5;
    this.state.furnace.y = g.arenaH * 0.5;
    g.player.x = this.state.furnace.x;
    g.player.y = this.state.furnace.y + 115;
    g.camX = this.state.furnace.x;
    g.camY = this.state.furnace.y;
    this._starting = false;

    this.records.totalRuns++;
    this._saveRecords();

    this._spawnWave(1);
    this._syncHud();
    this.hudEl?.classList.add("show");
    return this.state;
  }

  abort(returnHome = false) {
    this.active = false;
    this.drops = [];
    this.turretBolts = [];
    this.hudEl?.classList.remove("show");
    this.interOverlay?.classList.add("hidden");
    if (returnHome) this.game.returnToTitle();
  }

  _spawnWave(waveNum) {
    const g = this.game;
    const spec = FURNACE_WAVES[Math.max(0, Math.min(FURNACE_WAVES.length - 1, waveNum - 1))];
    this.state.wave = waveNum;
    this.state.inIntermission = false;
    this.interOverlay?.classList.add("hidden");
    g.mode = "playing";
    g.waveDelay = 0;
    g.enemies = [];
    g.bullets = [];
    g.mines = [];

    const terrain = createStageTerrain("furnace", g.arenaW, g.arenaH);
    // Keep center furnace zone clear of pillars/barrels
    const fx = this.state.furnace.x, fy = this.state.furnace.y;
    g.pillars = (terrain.pillars || []).filter(pl => Math.hypot(pl.x - fx, pl.y - fy) > 170);
    g.barrels = (terrain.barrels || []).filter(br => Math.hypot(br.x - fx, br.y - fy) > 140);

    let eliteBudget = spec.elites || 0;
    const W = g.arenaW, H = g.arenaH;
    for (const entry of spec.entries) {
      for (let i = 0; i < entry.n; i++) {
        // Spawn cleanly along perimeter gates encircling the central furnace
        const side = Math.floor(random() * 4);
        let x, y;
        if (side === 0) { x = 100 + random() * (W - 200); y = 78; }
        else if (side === 1) { x = 100 + random() * (W - 200); y = H - 78; }
        else if (side === 2) { x = 78; y = 100 + random() * (H - 200); }
        else { x = W - 78; y = 100 + random() * (H - 200); }
        const makeElite = eliteBudget > 0 && !["boss", "twin_a", "twin_b", "carrier"].includes(entry.type);
        if (makeElite) eliteBudget--;
        const e = createEnemy(entry.type, x, y, spec.scale, { elite: makeElite });
        g.enemies.push(e);
      }
    }
    g.enemyGrid?.rebuild?.(g.enemies);
    g.audio?.setBossMode?.(!!spec.boss);
    g.vfx?.addRing?.(fx, fy, 200, "#ff9f1c", 7, 0.4);
    g.vfx?.addText?.(fx, fy - 86, `守炉第 ${waveNum} / ${FURNACE_TOTAL_WAVES} 波 · ${spec.title}`, "#ffd166", 22, -32, 1.35);
    g.events?.emit?.("furnace:wave", { wave: waveNum, title: spec.title, enemies: g.enemies });
    this._syncHud();
  }

  _spawnMaterialDrop(enemy) {
    const isBoss = !!enemy.isBoss;
    const isElite = !!enemy.elite;
    const drops = isBoss
      ? [{ id: "scrap", qty: 5 }, { id: "coal", qty: 4 }, { id: "crystal", qty: 2 }]
      : isElite
      ? [{ id: "scrap", qty: 2 }, { id: "coal", qty: 2 }, { id: "crystal", qty: 1 }]
      : [{ id: "scrap", qty: 1 }, ...(random() < 0.65 ? [{ id: "coal", qty: 1 }] : [])];

    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const ang = (i / Math.max(1, drops.length)) * Math.PI * 2 + random() * 0.8;
      this.drops.push({
        id: d.id,
        qty: d.qty,
        x: enemy.x + Math.cos(ang) * (10 + i * 8),
        y: enemy.y + Math.sin(ang) * (10 + i * 8),
        life: 30,
      });
    }
  }

  _collectAllRemainingDrops() {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      this.state.runMats[d.id] = (this.state.runMats[d.id] || 0) + d.qty;
      this.state.totalDropsPicked += d.qty;
    }
    this.drops.length = 0;
  }

  _damageFurnace(rawDmg, fromX, fromY) {
    const fn = this.state.furnace;
    const armorLv = this.state.fortLevels.armor || 0;
    const red = Math.max(0.45, 1 - armorLv * 0.10);
    let dmg = Math.max(1, Math.round(rawDmg * red));
    fn.hitFlash = 0.22;

    if (fn.shield > 0) {
      const absorbed = Math.min(fn.shield, dmg);
      fn.shield -= absorbed;
      dmg -= absorbed;
      this.game.vfx?.addRing?.(fn.x, fn.y, fn.r + 22, "#38bdf8", 4, 0.2);
    }
    if (dmg > 0) {
      fn.hp = Math.max(0, fn.hp - dmg);
      this.game.vfx?.spawnSparks?.(fn.x, fn.y, 10, "#ff5a36", Math.atan2(fn.y - fromY, fn.x - fromX), 1.4, 100, 260);
      this.game.vfx?.addText?.(fn.x, fn.y - fn.r - 18, `熔炉 -${dmg}`, "#f87171", 15, -36, 0.65);
    }
    this._syncHud();
    if (fn.hp <= 0) this._finish(false);
  }

  _update(dt) {
    const g = this.game;
    const st = this.state;
    const fn = st.furnace;
    const p = g.player;
    st.elapsed += dt;
    if (fn.hitFlash > 0) fn.hitFlash = Math.max(0, fn.hitFlash - dt);

    // Override campaign wave delay so Furnace Defense strictly controls wave progression!
    g.waveDelay = 0;

    // 1. Vacuum & collect run-only material drops
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.life -= dt;
      const dx = p.x - d.x, dy = p.y - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 130) {
        d.x += (dx / dist) * 420 * dt;
        d.y += (dy / dist) * 420 * dt;
      }
      if (dist < 28) {
        st.runMats[d.id] = (st.runMats[d.id] || 0) + d.qty;
        st.totalDropsPicked += d.qty;
        g.audio?.playPickup?.(false);
        this.drops.splice(i, 1);
      } else if (d.life <= 0) {
        this.drops.splice(i, 1);
      }
    }

    // 2. Furnace Siege AI & Magma Ring Barrier damage
    const magmaLv = st.fortLevels.magma_ring || 0;
    const magmaRad = magmaLv > 0 ? 132 + magmaLv * 28 : 0;
    this._magmaTick += dt;
    const doMagmaPulse = magmaLv > 0 && this._magmaTick >= 0.42;
    if (doMagmaPulse) this._magmaTick = 0;

    for (let i = g.enemies.length - 1; i >= 0; i--) {
      const e = g.enemies[i];
      if (!e || e.hp <= 0) continue;
      const dx = fn.x - e.x, dy = fn.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const playerDist = Math.hypot(p.x - e.x, p.y - e.y);

      // Pull invaders steadily toward the Furnace when player isn't directly aggroing them at melee range
      if (playerDist > 155 && dist > fn.r + (e.r || 18) + 6) {
        const pull = (e.speed || 120) * 0.42;
        e.vx += ((dx / dist) * pull - e.vx) * Math.min(1, dt * 2.2);
        e.vy += ((dy / dist) * pull - e.vy) * Math.min(1, dt * 2.2);
      }

      // Magma ring scorch & slow
      if (doMagmaPulse && dist <= magmaRad + (e.r || 18)) {
        e.chillTimer = Math.max(e.chillTimer || 0, 0.55);
        g.damageEnemy(e, 10 + magmaLv * 8, false, 0, 0, false, false, { furnaceMagma: true });
        if (e.hp <= 0) continue;
      }

      // Siege contact damage to Furnace!
      if (dist <= fn.r + (e.r || 18) + 12) {
        const cd = (this._siegeCd.get(e) || 0) - dt;
        if (cd <= 0) {
          this._siegeCd.set(e, 0.85);
          this._damageFurnace(e.isBoss ? 36 : e.elite ? 22 : 12, e.x, e.y);
          if (!this.active || st.finished) return;
        } else {
          this._siegeCd.set(e, cd);
        }
      }
    }

    // 3. Automated Slag Turrets mounted around the Furnace
    const turretLv = st.fortLevels.turret || 0;
    if (turretLv > 0 && g.enemies.length > 0) {
      this._turretCd -= dt;
      if (this._turretCd <= 0) {
        this._turretCd = 0.85;
        const sorted = g.enemies
          .filter(e => e && e.hp > 0)
          .sort((a, b) => Math.hypot(a.x - fn.x, a.y - fn.y) - Math.hypot(b.x - fn.x, b.y - fn.y));
        for (let t = 0; t < turretLv; t++) {
          const target = sorted[t % sorted.length];
          if (!target) break;
          const slotAng = (t / turretLv) * Math.PI * 2 + (g.time || 0) * 0.6;
          const ox = fn.x + Math.cos(slotAng) * (fn.r + 14);
          const oy = fn.y + Math.sin(slotAng) * (fn.r + 14);
          const aim = Math.atan2(target.y - oy, target.x - ox);
          this.turretBolts.push({ x: ox, y: oy, vx: Math.cos(aim) * 620, vy: Math.sin(aim) * 620, dmg: 26, life: 1.2 });
        }
      }
    }

    for (let i = this.turretBolts.length - 1; i >= 0; i--) {
      const b = this.turretBolts[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      let dead = b.life <= 0;
      if (!dead) {
        const hit = g.enemies.find(e => e && e.hp > 0 && Math.hypot(e.x - b.x, e.y - b.y) <= (e.r || 18) + 8);
        if (hit) {
          g.damageEnemy(hit, b.dmg, false, b.vx * 0.15, b.vy * 0.15, false, false, { furnaceTurret: true });
          g.vfx?.spawnSparks?.(hit.x, hit.y, 5, "#ff9f1c");
          dead = true;
        }
      }
      if (dead) this.turretBolts.splice(i, 1);
    }

    // 4. Wave Clear check -> Intermission Fortify Shop OR Wave 15 Victory!
    if (g.enemies.length === 0) {
      this._collectAllRemainingDrops();
      if (st.wave >= FURNACE_TOTAL_WAVES) {
        this._finish(true);
      } else {
        this._openIntermission();
      }
      return;
    }

    this._syncHud();
  }

  _openIntermission() {
    const g = this.game;
    const st = this.state;
    st.inIntermission = true;
    g.mode = "upgrade"; // Cleanly pauses gameplay loop without launching roguelike card draft!
    this._lastMsg = `第 ${st.wave} 波击退！场内材料已自动收回，仅可使用本局材料加固熔炉。`;
    this.interOverlay?.classList.remove("hidden");
    this.renderIntermission();
    g.events?.emit?.("furnace:intermission", { waveCleared: st.wave, runMats: { ...st.runMats }, furnace: { ...st.furnace } });
  }

  fortify(fortId) {
    if (!this.active || !this.state?.inIntermission) return { ok: false, reason: "not_intermission" };
    const res = applyFortificationToState(this.state, fortId, this.game.player);
    if (res.ok) {
      const f = FURNACE_FORT_BY_ID[fortId];
      this._lastMsg = `加固成功：「${f.name}」已强化（${res.level} 级）！`;
      this.game.audio?.playUpgradePick?.();
      this.game.events?.emit?.("furnace:fortify", res);
    } else {
      this._lastMsg = res.reason === "full_hp" ? "熔炉当前满耐久，无需急修。" : res.reason === "max" ? "该防线已升至满级。" : "本局拾取材料不足。";
      this.game.audio?.playWarning?.();
    }
    this.renderIntermission();
    this._syncHud();
    return res;
  }

  launchNextWave() {
    if (!this.active || !this.state?.inIntermission) return;
    this._spawnWave(this.state.wave + 1);
  }

  _finish(victory) {
    const g = this.game;
    const st = this.state;
    st.finished = true;
    st.victory = victory;
    this.active = false;
    this.hudEl?.classList.remove("show");
    this.interOverlay?.classList.add("hidden");

    const clearedWaves = victory ? FURNACE_TOTAL_WAVES : Math.max(0, st.wave - 1);
    if (clearedWaves > this.records.bestWave) this.records.bestWave = clearedWaves;
    if (victory) {
      this.records.clears++;
      if (st.furnace.hp > this.records.bestFurnaceHp) this.records.bestFurnaceHp = st.furnace.hp;
    }
    this._saveRecords();

    const rewardShards = victory ? 280 : clearedWaves * 12;
    g.runShards += rewardShards;
    g.meta?.addShards?.(rewardShards);
    if (window.__STARBLADE_FOUNDRY__?.store) {
      window.__STARBLADE_FOUNDRY__.store.addMaterials(victory
        ? { slag_iron: 8, cinder_coal: 6, quench_oil: 4, molten_core: 4, titan_rivet: 2, dragon_ember: 2 }
        : { slag_iron: Math.max(1, Math.floor(clearedWaves / 2)), cinder_coal: Math.floor(clearedWaves / 3) });
    }
    if (victory && window.__STARBLADE_LEGACY__?.store && g.weapon?.id) {
      window.__STARBLADE_LEGACY__.store.recordVictory(g.weapon.id, {
        mode: "守炉15波通关",
        score: st.kills * 120 + st.furnace.hp * 10,
        kills: st.kills,
        maxCombo: g.stats.maxCombo || 0,
        parries: g.stats.parries || 0,
        runSec: st.elapsed,
        grade: st.furnace.hp >= 480 ? "S" : "A",
      });
    }

    g.mode = victory ? "victory" : "gameover";
    g.audio?.setBossMode?.(false);
    const sum = g._buildSummary();
    sum.stage = victory ? "守炉 15/15 波 · 完美守成" : `守炉止步第 ${st.wave}/15 波`;
    g.ui?.syncMeta?.(g.meta);
    g.ui?.showEnd?.(victory, sum);
    g.events?.emit?.("furnace:finish", { victory, clearedWaves, furnaceHp: st.furnace.hp, rewardShards });
  }

  _syncHud() {
    if (!this.hudEl || !this.state) return;
    const st = this.state;
    const fn = st.furnace;
    const hpPct = Math.max(0, Math.min(100, (fn.hp / Math.max(1, fn.maxHp)) * 100));
    const shPct = fn.maxShield > 0 ? Math.max(0, Math.min(100, (fn.shield / fn.maxShield) * 100)) : 0;
    this.hudEl.innerHTML = `
      <span class="fdef-h-wave">守炉 ${st.wave}/${FURNACE_TOTAL_WAVES} 波</span>
      <div class="fdef-h-bar">
        <div class="fdef-h-fill" style="width:${hpPct.toFixed(1)}%"></div>
        ${shPct > 0 ? `<div class="fdef-h-sh" style="width:${shPct.toFixed(1)}%"></div>` : ""}
      </div>
      <span class="fdef-h-hp">熔炉 ${fn.hp}/${fn.maxHp}${fn.shield > 0 ? ` +盾${fn.shield}` : ""}</span>
      <span class="fdef-h-mats">
        ${FURNACE_RUN_MATS.map(m => `<span class="fdef-h-mat" style="color:${m.color}">${iconSvg(m.icon)}<span>${m.name} ${st.runMats[m.id] || 0}</span></span>`).join("")}
      </span>`;
  }

  renderIntermission() {
    if (!this.interOverlay || !this.state) return;
    const st = this.state;
    const $ = id => this.interOverlay.querySelector("#" + id);
    const nextSpec = FURNACE_WAVES[Math.min(FURNACE_WAVES.length - 1, st.wave)];
    $("fdef-inter-title").textContent = `第 ${st.wave} / ${FURNACE_TOTAL_WAVES} 波击退 · 波间熔炉加固`;
    $("fdef-inter-hp").textContent = `${st.furnace.hp} / ${st.furnace.maxHp}${st.furnace.shield > 0 ? ` (+盾 ${st.furnace.shield})` : ""}`;
    $("fdef-m-scrap").textContent = String(st.runMats.scrap || 0);
    $("fdef-m-coal").textContent = String(st.runMats.coal || 0);
    $("fdef-m-crystal").textContent = String(st.runMats.crystal || 0);
    $("fdef-next-btn").textContent = `迎战第 ${st.wave + 1} 波 · ${nextSpec?.title || ""}`;
    $("fdef-status").textContent = this._lastMsg;

    $("fdef-grid").innerHTML = FURNACE_FORTIFICATIONS.map(f => {
      const lv = st.fortLevels[f.id] || 0;
      const chk = canApplyFortification(st, f.id);
      const costHtml = Object.entries(f.cost).map(([mid, need]) => {
        const m = FURNACE_RUN_MATS.find(x => x.id === mid);
        const have = st.runMats[mid] || 0;
        return `<span class="fdef-chip${have < need ? " miss" : ""}">${m?.name || mid} ${have}/${need}</span>`;
      }).join("");
      const btnText = chk.ok ? "消耗加固" : chk.reason === "max" ? "已满级" : chk.reason === "full_hp" ? "耐久已满" : "本局材料不足";
      return `<article class="fdef-card" data-fdef-card="${f.id}" style="--fc:${f.color}">
        <div class="fdef-card-top">
          <span class="fdef-ic">${iconSvg(f.icon)}</span>
          <span class="fdef-cname">${f.name}</span>
          <span class="fdef-clv">${f.repeatable ? `已修 ${lv} 次` : `${lv} / ${f.maxLevel} 级`}</span>
        </div>
        <div class="fdef-cdesc">${f.desc}</div>
        <div class="fdef-cfoot">
          <div class="fdef-costs">${costHtml}</div>
          <button type="button" class="fdef-buy" data-fdef-buy="${f.id}" ${chk.ok ? "" : "disabled"}>${btnText}</button>
        </div>
      </article>`;
    }).join("");
  }

  _draw(ctx, isBloom) {
    const st = this.state;
    const fn = st.furnace;
    const t = this.game.time || 0;

    // 1. Magma Ring Barrier around Furnace
    const magmaLv = st.fortLevels.magma_ring || 0;
    if (magmaLv > 0) {
      const r = 132 + magmaLv * 28;
      ctx.save();
      ctx.translate(fn.x, fn.y);
      ctx.strokeStyle = "#ff5a36";
      ctx.globalAlpha = isBloom ? 0.55 : 0.72;
      ctx.lineWidth = isBloom ? 10 : 3.2;
      ctx.setLineDash([18, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, r, t * 0.8, t * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Central Molten Furnace Core Structure
    ctx.save();
    ctx.translate(fn.x, fn.y);
    const hpFrac = Math.max(0, fn.hp / Math.max(1, fn.maxHp));
    const glowR = isBloom ? 84 : 68;
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, glowR);
    grad.addColorStop(0, `rgba(255, 224, 130, ${0.42 * hpFrac + 0.12})`);
    grad.addColorStop(0.55, `rgba(255, 90, 54, ${0.34 * hpFrac + 0.1})`);
    grad.addColorStop(1, "rgba(255, 90, 54, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Octagonal iron chassis
    ctx.fillStyle = fn.hitFlash > 0 ? "#fca5a5" : "#1e2433";
    ctx.strokeStyle = "#ff9f43";
    ctx.lineWidth = isBloom ? 6 : 3;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * fn.r, py = Math.sin(a) * fn.r;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (!isBloom) ctx.fill();
    ctx.stroke();

    // Glowing inner magma core
    ctx.fillStyle = hpFrac > 0.35 ? "#ffd166" : "#ef4444";
    ctx.beginPath();
    ctx.arc(0, 0, 19 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
    ctx.fill();

    // Thermal Shield Dome
    if (fn.shield > 0) {
      ctx.strokeStyle = "#38bdf8";
      ctx.globalAlpha = isBloom ? 0.8 : 0.9;
      ctx.lineWidth = isBloom ? 7 : 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, fn.r + 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Mounted Automated Slag Turrets
    const turretLv = st.fortLevels.turret || 0;
    for (let k = 0; k < turretLv; k++) {
      const a = (k / turretLv) * Math.PI * 2 + t * 0.6;
      const tx = Math.cos(a) * (fn.r + 14), ty = Math.sin(a) * (fn.r + 14);
      ctx.fillStyle = "#ff9f1c";
      ctx.strokeStyle = "#fff8dc";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 8, 0, Math.PI * 2);
      ctx.fill();
      if (!isBloom) ctx.stroke();
    }

    // Clean in-world Furnace HP bar cleanly below the circular molten lava moat
    if (!isBloom) {
      const bw = 104;
      const by = fn.r + 50;
      ctx.fillStyle = "rgba(8, 12, 22, 0.9)";
      ctx.strokeStyle = "#ff9f43";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5 - 4, by - 5, bw + 8, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hpFrac > 0.35 ? "#ff9f1c" : "#ef4444";
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, by - 1, bw * hpFrac, 6, 2);
      ctx.fill();
      ctx.fillStyle = "#fff4dc";
      ctx.font = "bold 10.5px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(`地心熔炉 ${fn.hp}/${fn.maxHp}`, 0, by + 18);
    }
    ctx.restore();

    // 3. Dropped Run Materials on floor
    for (const d of this.drops) {
      const meta = FURNACE_RUN_MATS.find(m => m.id === d.id);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = meta?.color || "#ffd166";
      ctx.globalAlpha = isBloom ? 0.75 : 0.95;
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(7, 0); ctx.lineTo(0, 8); ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. Flying Slag Turret Bolts
    for (const b of this.turretBolts) {
      ctx.save();
      ctx.fillStyle = isBloom ? "#ff9f1c" : "#fff7d6";
      ctx.beginPath();
      ctx.arc(b.x, b.y, isBloom ? 7 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
