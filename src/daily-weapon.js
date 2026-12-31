// V0267 每日兵器：按当天日期确定性生成随机兵器、三槽起始部件（刃/柄/芯）与当日专属规则，同一天所有对局配置完全相同！
import { WEAPONS } from "./weapons.js";
import { iconSvg } from "./icons.js";
import { FOUNDRY_PARTS, applyFoundryPartsToPlayer } from "./foundry.js";
import { createEnemy, createStageTerrain } from "./enemies.js";

export const DAILY_WEAPON_SAVE_KEY = "starblade_daily_weapon_v1";
export const DAILY_WEAPON_ROUNDS = 3;

export const DAILY_WEAPON_RULES = Object.freeze([
  {
    id: "glass_forge", name: "玻璃熔炉", color: "#f43f5e", icon: "clash",
    desc: "主角伤害 +45%，但开局最大生命减半（保底 45），刀尖起舞。",
    applyPlayer(p) { p.dmgMult = +(p.dmgMult * 1.45).toFixed(4); p.maxHp = Math.max(45, Math.round(p.maxHp * 0.5)); p.hp = Math.min(p.hp, p.maxHp); },
    enemyHpMult: 1.0,
  },
  {
    id: "parry_feast", name: "看破盛宴", color: "#38f2ff", icon: "parry",
    desc: "弹反窗口与右键恢复 +35%、看破伤害 +60%，普通攻速 -12%。",
    applyPlayer(p) { p.parryWindowMult = +(p.parryWindowMult * 1.35).toFixed(4); p.parryDmgMult = +(p.parryDmgMult * 1.60).toFixed(4); p.atkSpeedMult = +(p.atkSpeedMult * 0.88).toFixed(4); },
    enemyHpMult: 1.0,
  },
  {
    id: "turbo_furnace", name: "涡轮超频", color: "#ffd166", icon: "sprint",
    desc: "移速 +25%、体力恢复时间 -28%，敌军移速同步提升 +18%。",
    applyPlayer(p) { p.speedMult = +(p.speedMult * 1.25).toFixed(4); p.dashCdMult = +(p.dashCdMult * 0.72).toFixed(4); },
    enemyHpMult: 1.0, enemySpdMult: 1.18,
  },
  {
    id: "crit_storm", name: "暴击风暴", color: "#ff9f1c", icon: "lightning",
    desc: "基础暴击率 +28%，敌军全体生命值 +25%，用极致暴击撕碎防线。",
    applyPlayer(p) { p.critChance = Math.min(0.95, +(p.critChance + 0.28).toFixed(4)); },
    enemyHpMult: 1.25,
  },
  {
    id: "heavy_impact", name: "重击破阵", color: "#ff5a36", icon: "hammer",
    desc: "攻击范围 +22%、击退力 +35%，敌军附带更强护甲与精英压迫。",
    applyPlayer(p) { p.rangeMult = +(p.rangeMult * 1.22).toFixed(4); p.knockMult = +(p.knockMult * 1.35).toFixed(4); },
    enemyHpMult: 1.15,
  },
  {
    id: "energy_surge", name: "星核狂涌", color: "#c084fc", icon: "nova",
    desc: "开局满 100 能量且充能效率 +45%，敌军生命 +20%，奥义连发！",
    applyPlayer(p) { p.energy = 100; p.energyGainMult = +(p.energyGainMult * 1.45).toFixed(4); },
    enemyHpMult: 1.20,
  },
]);

export function getDailyDateKey(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDailyWeaponSpec(dateKey = getDailyDateKey()) {
  const key = String(dateKey || getDailyDateKey()).slice(0, 10);
  const seed = hashSeed(`STARBLADE_DAILY_WEAPON_V1::${key}`);
  const rng = mulberry32(seed);

  const pick = arr => arr[Math.floor(rng() * arr.length) % arr.length];
  const weapon = pick(WEAPONS);
  const blades = FOUNDRY_PARTS.filter(p => p.slot === "blade");
  const grips = FOUNDRY_PARTS.filter(p => p.slot === "grip");
  const cores = FOUNDRY_PARTS.filter(p => p.slot === "core");
  const parts = [pick(blades), pick(grips), pick(cores)];
  const rule = pick(DAILY_WEAPON_RULES);
  const bossPool = ["twin_a", "boss", "carrier"];
  const bossType = pick(bossPool);

  return {
    dateKey: key,
    seed,
    weaponId: weapon.id,
    weapon,
    parts,
    partIds: parts.map(p => p.id),
    ruleId: rule.id,
    rule,
    bossType,
    rounds: DAILY_WEAPON_ROUNDS,
  };
}

const DW_CSS = `
#dw-overlay{position:fixed;inset:0;z-index:104;background:rgba(4,7,15,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#dw-overlay.hidden{display:none!important;}
.dw-modal{width:min(1040px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:10px;padding:14px 18px;border-radius:18px;background:linear-gradient(160deg,rgba(12,18,32,.98),rgba(6,10,20,.98));border:1px solid rgba(56,242,255,.46);box-shadow:0 24px 90px rgba(0,0,0,.72);color:#edf5ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.dw-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.dw-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#38f2ff;}
.dw-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff;}
.dw-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.dw-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(56,242,255,.1);border:1px solid rgba(56,242,255,.35);font-size:11px;color:#ccf6ff;}
.dw-pill b{font:900 13.5px/1 ui-monospace,Menlo,monospace;color:#fff;}
.dw-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#edf5ff;font-size:18px;line-height:1;cursor:pointer;}
.dw-hero{display:grid;grid-template-columns:1.15fr 1fr;gap:10px;}
.dw-box{padding:12px 14px;border-radius:13px;background:rgba(16,22,38,.88);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;gap:6px;}
.dw-box-head{display:flex;align-items:center;gap:10px;}
.dw-ic{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.07);color:var(--dc,#38f2ff);flex:0 0 38px;}
.dw-ic .ic{width:22px;height:22px;}
.dw-bname{font-size:16px;font-weight:900;color:var(--dc,#fff);}
.dw-btag{font-size:10.5px;color:#9eb5d1;margin-top:2px;}
.dw-bdesc{font-size:11px;line-height:1.45;color:#c7d8ee;}
.dw-parts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;}
.dw-part{padding:10px 11px;border-radius:12px;background:rgba(16,20,34,.88);border:1px solid color-mix(in srgb,var(--pc,#ffd166) 36%,transparent);display:flex;flex-direction:column;gap:4px;}
.dw-ptop{display:flex;align-items:center;gap:7px;}
.dw-ptop .ic{width:16px;height:16px;color:var(--pc,#ffd166);}
.dw-pname{font-size:13px;font-weight:900;color:#fff7e8;}
.dw-pslot{margin-left:auto;font-size:9.5px;font-weight:900;padding:2px 6px;border-radius:999px;background:rgba(255,255,255,.08);color:var(--pc,#ffd166);}
.dw-pdesc{font-size:10.5px;color:#b8c8df;line-height:1.4;}
.dw-foot{display:flex;align-items:center;gap:10px;padding-top:2px;}
.dw-status{font-size:11px;color:#a7d8f0;margin-right:auto;}
.dw-start{padding:9px 20px;border-radius:10px;border:1px solid rgba(56,242,255,.7);background:linear-gradient(135deg,#0284c7,#38f2ff);color:#04111e;font-size:13px;font-weight:900;cursor:pointer;}
.dw-start:hover{filter:brightness(1.06);}
.dw-btn{padding:7px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#e2ecf8;font-size:11.5px;font-weight:800;cursor:pointer;}
#dw-hud{position:fixed;left:20px;bottom:102px;z-index:24;pointer-events:none;display:none;align-items:center;gap:9px;padding:6px 13px;border-radius:10px;background:rgba(8,16,30,.92);border:1px solid rgba(56,242,255,.55);box-shadow:0 8px 24px rgba(0,0,0,.55);font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#dcf6ff;font-size:11.5px;font-weight:900;}
#dw-hud.show{display:inline-flex;}
#dw-hud .ic{width:14px;height:14px;color:#38f2ff;}
`;

export class DailyWeaponMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.spec = null;
    this.state = null;
    this._starting = false;
    this._prevWeaponId = null;
    this.records = this._loadRecords();
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_DAILY_WEAPON__ = this;
  }
  _loadRecords() {
    try {
      const p = JSON.parse(localStorage.getItem(DAILY_WEAPON_SAVE_KEY) || "null");
      return {
        byDate: p?.byDate && typeof p.byDate === "object" ? p.byDate : {},
        totalClears: Math.max(0, Math.floor(Number(p?.totalClears) || 0)),
      };
    } catch { return { byDate: {}, totalClears: 0 }; }
  }
  _saveRecords() {
    try { localStorage.setItem(DAILY_WEAPON_SAVE_KEY, JSON.stringify(this.records)); } catch {}
  }
  getTodaySpec(dateKey) {
    return buildDailyWeaponSpec(dateKey || getDailyDateKey());
  }
  _injectStyles() {
    if (document.getElementById("dw-style")) return;
    const st = document.createElement("style");
    st.id = "dw-style";
    st.textContent = DW_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("dw-hud")) {
      const hud = document.createElement("div");
      hud.id = "dw-hud";
      document.body.appendChild(hud);
      this.hudEl = hud;
    } else {
      this.hudEl = document.getElementById("dw-hud");
    }
    if (!document.getElementById("dw-overlay")) {
      const ov = document.createElement("div");
      ov.id = "dw-overlay";
      ov.className = "overlay hidden";
      ov.innerHTML = `
        <div class="dw-modal">
          <header class="dw-head">
            <div>
              <div class="dw-kicker">当日随机兵器与固定三部件</div>
              <h2 class="dw-title">每日兵器试炼</h2>
            </div>
            <div class="dw-head-right">
              <span class="dw-pill">日期 <b id="dw-date">----</b></span>
              <span class="dw-pill">种子 <b id="dw-seed">#0</b></span>
              <span class="dw-pill">今日战绩 <b id="dw-today-rec">未通关</b></span>
              <button id="dw-close" class="dw-x" type="button" title="关闭">×</button>
            </div>
          </header>
          <div id="dw-hero" class="dw-hero"></div>
          <div id="dw-parts" class="dw-parts"></div>
          <footer class="dw-foot">
            <span id="dw-status" class="dw-status">同一自然日内全员共享同一把兵器、同一套三槽部件与同一条当日规则，三轮速通赢取每日首通大奖！</span>
            <button id="dw-back-btn" class="dw-btn" type="button">返回</button>
            <button id="dw-start-btn" class="dw-start" type="button">携今日兵器出击 (3 轮)</button>
          </footer>
        </div>`;
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("dw-overlay");
    }
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      if (e.target?.closest?.("#dw-start-btn")) { this.start(this._previewDateKey); return; }
      if (e.target?.closest?.("#dw-close") || e.target?.closest?.("#dw-back-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__DAILY_WEAPON_HOOKED__ || !g.events?.on) return;
    g.__DAILY_WEAPON_HOOKED__ = true;

    g.events.on("start", () => {
      if (!this._starting && this.active) this.abort(false);
    });
    g.events.on("title", () => {
      if (this.active) this.abort(false);
    });
    g.events.on("step", ({ dt }) => {
      if (this.active && this.state && !this.state.finished && g.mode === "playing") {
        this._update(dt);
      }
    });
  }

  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(dateKey) {
    this._previewDateKey = dateKey || getDailyDateKey();
    window.__STARBLADE_HUB__?.toggle?.(false);
    document.getElementById("title-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.renderBoard(this._previewDateKey);
    return this.getTodaySpec(this._previewDateKey);
  }
  close() {
    this.overlay?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.remove("hidden");
  }

  renderBoard(dateKey = getDailyDateKey()) {
    if (!this.overlay) return;
    const spec = this.getTodaySpec(dateKey);
    const rec = this.records.byDate[spec.dateKey];
    const $ = id => this.overlay.querySelector("#" + id);
    $("dw-date").textContent = spec.dateKey;
    $("dw-seed").textContent = `#${String(spec.seed).slice(0, 6)}`;
    $("dw-today-rec").textContent = rec?.cleared ? `已通关 · 最高 ${rec.bestScore}` : "尚未通关";

    const w = spec.weapon;
    const r = spec.rule;
    $("dw-hero").innerHTML = `
      <article class="dw-box" style="--dc:${w.color}">
        <div class="dw-box-head">
          <span class="dw-ic">${iconSvg(w.icon)}</span>
          <div>
            <div class="dw-bname">今日指定兵器 · ${w.name}</div>
            <div class="dw-btag">${w.tag || w.en}</div>
          </div>
        </div>
        <div class="dw-bdesc">${w.desc}</div>
      </article>
      <article class="dw-box" style="--dc:${r.color};border-color:color-mix(in srgb,${r.color} 45%,transparent)">
        <div class="dw-box-head">
          <span class="dw-ic">${iconSvg(r.icon)}</span>
          <div>
            <div class="dw-bname">今日规则 · ${r.name}</div>
            <div class="dw-btag">全员同日固定词条 · 三轮决战</div>
          </div>
        </div>
        <div class="dw-bdesc">${r.desc}</div>
      </article>`;

    $("dw-parts").innerHTML = spec.parts.map(p => `
      <article class="dw-part" data-dw-part="${p.id}" style="--pc:${p.color}">
        <div class="dw-ptop">${iconSvg(p.icon)}<span class="dw-pname">${p.name}</span><span class="dw-pslot">${p.slotName}槽</span></div>
        <div class="dw-pdesc">${p.desc}</div>
      </article>`).join("");
  }

  start(dateKey = getDailyDateKey()) {
    const spec = this.getTodaySpec(dateKey);
    const g = this.game;
    try {
      window.__STARBLADE_TUTORIAL__?.stop?.(false);
      window.__STARBLADE_DOJO__?.stop?.(false, false);
      window.__STARBLADE_BOSSRUSH__?.abort?.();
      window.__STARBLADE_HORDE__?.stop?.(false);
      window.__STARBLADE_FURNACE_DEFENSE__?.abort?.(false);
      window.__STARBLADE_GLADIATOR__?.abort?.(false);
      window.__STARBLADE_BOSS_WAGER__?.abort?.(false);
      window.__STARBLADE_HUB__?.toggle?.(false);
    } catch {}

    this.overlay?.classList.add("hidden");
    this._prevWeaponId = g.meta?.data?.selectedWeapon || g.weapon?.id || "katana";
    this._starting = true;
    this.active = true;
    this.spec = spec;
    this.state = {
      round: 1,
      totalRounds: spec.rounds,
      elapsed: 0,
      transitionTimer: 0,
      finished: false,
      victory: false,
    };

    g.selectWeapon(spec.weaponId);
    g.startRun(false, false, "dailyWeapon", spec.seed);
    g.sandbox = false;
    g.endless = false;
    g.waveDelay = 0;

    // Apply today's exact 3 standardized Forge Parts (blade / grip / core) + Daily Rule!
    const synthFoundry = {
      level: 3,
      unlockedParts: spec.partIds.slice(),
      equippedParts: {
        blade: spec.parts[0].id,
        grip: spec.parts[1].id,
        core: spec.parts[2].id,
      },
    };
    applyFoundryPartsToPlayer(g.player, synthFoundry);
    spec.rule.applyPlayer(g.player);
    g.player.dailyWeaponSpec = { dateKey: spec.dateKey, weaponId: spec.weaponId, partIds: spec.partIds, ruleId: spec.ruleId };

    this._starting = false;
    this._spawnRound(1);
    this._syncHud();
    this.hudEl?.classList.add("show");
    g.events?.emit?.("dailyWeapon:start", { spec });
    return { spec, state: this.state };
  }

  abort(returnHome = false) {
    this.active = false;
    this.hudEl?.classList.remove("show");
    if (this._prevWeaponId) {
      const prev = this._prevWeaponId;
      this._prevWeaponId = null;
      try { this.game.selectWeapon(prev); } catch {}
    }
    if (returnHome) this.game.returnToTitle();
  }

  _spawnRound(roundNum) {
    const g = this.game;
    const spec = this.spec;
    this.state.round = roundNum;
    this.state.transitionTimer = 0;
    g.enemies = []; g.bullets = []; g.mines = []; g.waveDelay = 0;

    const layout = roundNum === 3 ? "boss_pillars" : roundNum === 2 ? "furnace" : "quad_cover";
    const terrain = createStageTerrain(layout, g.arenaW, g.arenaH);
    g.pillars = terrain.pillars || [];
    g.barrels = terrain.barrels || [];

    const W = g.arenaW, H = g.arenaH;
    const hpMult = spec.rule.enemyHpMult || 1;
    const spdMult = spec.rule.enemySpdMult || 1;
    const list = roundNum === 1
      ? [{ type: "rusher", n: 4 }, { type: "shooter", n: 2 }, { type: "spread", n: 1 }]
      : roundNum === 2
      ? [{ type: "warden", n: 2, elite: true }, { type: "assassin", n: 2 }, { type: "sniper", n: 2 }]
      : spec.bossType === "twin_a"
      ? [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }]
      : [{ type: spec.bossType, n: 1 }];

    let idx = 0;
    for (const ent of list) {
      for (let i = 0; i < ent.n; i++) {
        const ang = (idx++ / 7) * Math.PI * 2;
        const ex = Math.max(120, Math.min(W - 120, W * 0.5 + Math.cos(ang) * (roundNum === 3 ? 130 : 280)));
        const ey = Math.max(120, Math.min(H - 120, H * 0.34 + Math.sin(ang) * (roundNum === 3 ? 60 : 140)));
        const e = createEnemy(ent.type, ex, ey, 0.95 + roundNum * 0.08, { elite: !!ent.elite });
        if (hpMult !== 1) { e.hp = Math.round(e.hp * hpMult); e.maxHp = e.hp; }
        if (spdMult !== 1) e.speed *= spdMult;
        g.enemies.push(e);
      }
    }
    g.enemyGrid?.rebuild?.(g.enemies);
    g.audio?.setBossMode?.(roundNum === 3);
    g.vfx?.addText?.(W * 0.5, H * 0.44, `每日兵器 · 第 ${roundNum}/${spec.rounds} 轮 · ${spec.rule.name}`, spec.rule.color, 21, -28, 1.1);
    this._syncHud();
  }

  _update(dt) {
    const g = this.game;
    const st = this.state;
    g.waveDelay = 0;
    st.elapsed += dt;

    if (st.transitionTimer > 0) {
      st.transitionTimer -= dt;
      if (st.transitionTimer <= 0) this._spawnRound(st.round + 1);
      return;
    }

    if (g.enemies.length === 0) {
      if (st.round >= st.totalRounds) {
        this._finish(true);
      } else {
        g.player.hp = Math.min(g.player.maxHp, g.player.hp + 25);
        g.audio?.playUpgradePick?.();
        st.transitionTimer = 0.8;
      }
      return;
    }
    this._syncHud();
  }

  _finish(victory) {
    const g = this.game;
    const st = this.state;
    const spec = this.spec;
    st.finished = true;
    st.victory = victory;
    this.active = false;
    this.hudEl?.classList.remove("show");
    g.audio?.setBossMode?.(false);

    const score = Math.max(100, Math.round((g.score || 0) + (victory ? 5000 : 0) + Math.max(0, 300 - st.elapsed) * 12));
    if (victory) {
      const prev = this.records.byDate[spec.dateKey];
      const firstToday = !prev?.cleared;
      this.records.byDate[spec.dateKey] = {
        cleared: true,
        weaponId: spec.weaponId,
        partIds: spec.partIds,
        ruleId: spec.ruleId,
        bestScore: Math.max(prev?.bestScore || 0, score),
        bestSec: prev?.bestSec ? Math.min(prev.bestSec, +st.elapsed.toFixed(1)) : +st.elapsed.toFixed(1),
      };
      if (firstToday) {
        this.records.totalClears++;
        g.runShards += 180;
        g.meta?.addShards?.(180);
        window.__STARBLADE_FOUNDRY__?.store?.addMaterials?.({ slag_iron: 4, cinder_coal: 3, molten_core: 2 });
      }
      this._saveRecords();
    }

    if (this._prevWeaponId) {
      const prev = this._prevWeaponId;
      this._prevWeaponId = null;
      try { g.selectWeapon(prev); } catch {}
    }

    g.mode = victory ? "victory" : "gameover";
    const sum = g._buildSummary();
    sum.score = score;
    sum.stage = victory
      ? `每日兵器 ${spec.dateKey} 通关 · ${spec.weapon.name} (${spec.rule.name})`
      : `每日兵器 ${spec.dateKey} 止步第 ${st.round}/${st.totalRounds} 轮`;
    g.ui?.syncMeta?.(g.meta);
    g.ui?.showEnd?.(victory, sum);
    g.events?.emit?.("dailyWeapon:finish", { victory, dateKey: spec.dateKey, score });
  }

  _syncHud() {
    if (!this.hudEl || !this.spec || !this.state) return;
    const spec = this.spec;
    this.hudEl.innerHTML = `${iconSvg(spec.weapon.icon)}<span>每日兵器 ${spec.dateKey} · ${spec.weapon.name} · ${spec.rule.name} · 第 ${this.state.round}/${this.state.totalRounds} 轮</span>`;
  }
}
