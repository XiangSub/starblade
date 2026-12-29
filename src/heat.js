// V0063 + V0263: Abyss Heat 40-Level Punishment Protocol (Unlocked after Campaign Clear)
// 8 base clauses (20 Heat) + 20 Forge-Dynasty clauses (20 Heat, including 5 Boss-Move-Altering clauses) = 40 Heat Levels!
// Scales Starcore Shards (+12%/heat, up to +480%) & Score (+10%/heat, up to +400%)!

import { iconSvg } from "./icons.js";
import { createEnemy } from "./enemies.js";
import { random } from "./rng.js";

const HEAT_SAVE_KEY = "starblade_heat_v1";
export const HEAT_MAX_LEVEL = 40;

export const HEAT_BASE_CLAUSES = Object.freeze([
  { id: "enemy_hp",       name: "深渊厚甲", icon: "heavy",     maxRank: 4, tier: "base", bossMove: false, color: "#ff3b6b", desc: "每级使敌人与首领生命值 +15%（最高 +60%）。" },
  { id: "enemy_spd",      name: "超频加速", icon: "sprint",    maxRank: 3, tier: "base", bossMove: false, color: "#f97316", desc: "每级使敌人移速与攻速 +9%（最高 +27%）。" },
  { id: "enemy_dmg",      name: "致命锋芒", icon: "clash",     maxRank: 3, tier: "base", bossMove: false, color: "#ef4444", desc: "每级使玩家受到的伤害 +20%（最高 +60%）。" },
  { id: "elite_surge",    name: "精英狂潮", icon: "lightning", maxRank: 3, tier: "base", bossMove: false, color: "#f5c451", desc: "每级每波额外强化 1 名普通敌军为词缀精英。" },
  { id: "healing_cut",    name: "断绝汲取", icon: "heart",     maxRank: 2, tier: "base", bossMove: false, color: "#c084fc", desc: "每级降低过关回复与血包回复量 35%（最高 -70%）。" },
  { id: "boss_overdrive", name: "霸主觉醒", icon: "nova",      maxRank: 2, tier: "base", bossMove: false, color: "#38bdf8", desc: "每级使首领护盾韧性 +30% 且开局直接加速出招。" },
  { id: "fragile_hull",   name: "裂甲危局", icon: "bomb",      maxRank: 2, tier: "base", bossMove: false, color: "#fb7185", desc: "每级使玩家开局最大生命值 -15%（最高 -30%）。" },
  { id: "scarce_reroll",  name: "铁血构筑", icon: "parry",     maxRank: 1, tier: "base", bossMove: false, color: "#94a3b8", desc: "本局过关强化重随次数清零，考验临场构筑。" },
]); // Sum = 20 Heat Levels

export const HEAT_NEW_CLAUSES = Object.freeze([
  // 5 Boss-Move-Altering Clauses (改变 Boss 招式)
  { id: "boss_double_radial", name: "双环星爆", icon: "nova",      maxRank: 1, tier: "dynasty", bossMove: true,  color: "#f43f5e", desc: "【首领变招】首领环形散射追加一层错相高速金红反旋星环，形成双层交叉弹幕。" },
  { id: "boss_triple_charge", name: "三连狂冲", icon: "sprint",    maxRank: 1, tier: "dynasty", bossMove: true,  color: "#fb923c", desc: "【首领变招】首领突进冲锋额外追加 1 次折返冲刺，并沿途布设裂渊感应星雷。" },
  { id: "boss_quake_slam",    name: "熔岩震地", icon: "hammer",    maxRank: 1, tier: "dynasty", bossMove: true,  color: "#ff5a36", desc: "【首领变招】首领跃击重砸范围扩大 25%，落点散射升级为 12 发旋转弹幕与二次熔岩环。" },
  { id: "boss_hex_laser",     name: "六芒射线", icon: "lightning", maxRank: 1, tier: "dynasty", bossMove: true,  color: "#38bdf8", desc: "【首领变招】首领十字激光光束翻倍（4 束 / 三阶 6 束）并夹带交错穿刺火矢。" },
  { id: "boss_spiral_vortex", name: "双影旋涡", icon: "comet",     maxRank: 1, tier: "dynasty", bossMove: true,  color: "#c084fc", desc: "【首领变招】首领螺旋弹幕扩为 5 臂漩涡，双子首领扇射与狙击均追加追猎金弹。" },
  // 15 Combat / Arena / Economy Penalty Clauses
  { id: "bullet_haste",       name: "疾弹风暴", icon: "wave",      maxRank: 1, tier: "dynasty", bossMove: false, color: "#f97316", desc: "敌方所有弹幕初速度提升 +22%，压迫走位与擦弹节奏。" },
  { id: "parry_tight",        name: "苛刻弹反", icon: "parry",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#38f2ff", desc: "玩家弹反判定窗口缩短 25%，要求更精准的格挡时机。" },
  { id: "dash_tax",           name: "滞重推进", icon: "sprint",    maxRank: 1, tier: "dynasty", bossMove: false, color: "#94a3b8", desc: "冲刺充能冷却时间延长 25%，频繁闪避更吃节奏。" },
  { id: "energy_drain",       name: "能量漏泄", icon: "lightning", maxRank: 1, tier: "dynasty", bossMove: false, color: "#a855f7", desc: "星核能量获取效率降低 25%，奥义积攒明显变慢。" },
  { id: "armor_plates",       name: "铸铁护甲", icon: "heavy",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#cbd5e1", desc: "每波额外为 2 名普通敌军披挂厚重铁甲（需破甲/重击应对）。" },
  { id: "death_embers",       name: "临终余烬", icon: "comet",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#ff6b35", desc: "普通敌人阵亡时向四面溅射 4 发灼热余烬弹（可弹反/擦弹）。" },
  { id: "shield_break_tax",   name: "破盾震荡", icon: "clash",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#f43f5e", desc: "玩家受击后的短暂无敌保护时间缩短 30%。" },
  { id: "no_crit_luck",       name: "冷铁钝刃", icon: "chainsaw",  maxRank: 1, tier: "dynasty", bossMove: false, color: "#64748b", desc: "玩家基础暴击率降低 8%（最低保底 2%）。" },
  { id: "wave_reinforce",     name: "增援潮涌", icon: "bomb",      maxRank: 1, tier: "dynasty", bossMove: false, color: "#f59e0b", desc: "每一波战斗额外刷出 1 名突击兵从侧翼夹击。" },
  { id: "boss_enrage_early",  name: "暴怒阈值", icon: "nova",      maxRank: 1, tier: "dynasty", bossMove: false, color: "#ef4444", desc: "首领进入二阶与三阶狂暴的血量阈值均提前 10%（75% / 40%）。" },
  { id: "combo_decay",        name: "严苛连评", icon: "clash",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#ec4899", desc: "连击维持时间衰减加快 45%，停手更易断连。" },
  { id: "narrow_reach",       name: "重压抑刃", icon: "heavy",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#fb7185", desc: "高压重力场使玩家兵器攻击范围缩小 10%。" },
  { id: "low_knockback",      name: "沉步磐石", icon: "hammer",    maxRank: 1, tier: "dynasty", bossMove: false, color: "#94a3b8", desc: "敌军抗击退强化，玩家击退力度降低 25%。" },
  { id: "hazard_mines",       name: "地雷密布", icon: "bomb",      maxRank: 1, tier: "dynasty", bossMove: false, color: "#f5c451", desc: "每波开场在战场外围自动布设 2 枚敌方感应地雷。" },
  { id: "iron_economy",       name: "稀缺补给", icon: "heart",     maxRank: 1, tier: "dynasty", bossMove: false, color: "#7dd3fc", desc: "过关自动回复额外减少 6 点，续航压力倍增。" },
]); // Sum = 20 Heat Levels (5 Boss-Move + 15 Combat/Arena)

export const HEAT_BOSS_MOVE_CLAUSES = Object.freeze(HEAT_NEW_CLAUSES.filter(c => c.bossMove));
export const HEAT_CLAUSES = Object.freeze([...HEAT_BASE_CLAUSES, ...HEAT_NEW_CLAUSES]); // 28 clauses, total 40 Heat Levels!
export const HEAT_CLAUSE_BY_ID = Object.freeze(Object.fromEntries(HEAT_CLAUSES.map(c => [c.id, c])));

const HEAT_CSS = `
.sbht-panel{
  margin-top:16px;padding:14px 16px;border-radius:16px;
  background:linear-gradient(155deg,rgba(24,10,20,.92),rgba(10,14,26,.95));
  border:1px solid rgba(255,59,107,.44);
}
.sbht-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.sbht-title{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:900;color:#ff6b8f}
.sbht-title .ic{width:18px;height:18px}
.sbht-meter{display:flex;align-items:center;gap:9px;font-size:12px;font-weight:900;flex-wrap:wrap}
.sbht-tabs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.sbht-tab{
  padding:4px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.14);
  background:rgba(255,255,255,.04);color:#b7c9e2;font-size:11px;font-weight:800;cursor:pointer;
}
.sbht-tab.active{border-color:#ff5a7d;background:rgba(255,59,107,.2);color:#fff}
.sbht-tab.boss.active{border-color:#ffd166;background:rgba(255,159,67,.22);color:#fff6d6}
.sbht-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.sbht-card{
  padding:9px 10px;border-radius:11px;background:rgba(255,255,255,.038);border:1px solid rgba(255,255,255,.1);
  display:flex;flex-direction:column;gap:4px;
}
.sbht-card.boss-mod{border-color:rgba(255,159,67,.35);background:rgba(255,107,53,.07)}
.sbht-card.on{border-color:rgba(255,59,107,.68);background:rgba(255,59,107,.12)}
.sbht-card.boss-mod.on{border-color:rgba(255,209,102,.78);background:rgba(255,140,66,.18)}
.sbht-card-top{display:flex;align-items:center;justify-content:space-between;gap:5px}
.sbht-card-top strong{display:flex;align-items:center;gap:5px;font-size:12px;color:#fff}
.sbht-card-top .ic{width:14px;height:14px}
.sbht-btag{font-size:9.5px;font-weight:900;padding:1px 5px;border-radius:999px;background:rgba(255,209,102,.18);color:#ffd166}
.sbht-card p{margin:0;font-size:10.5px;color:#b2c2d8;line-height:1.38;flex:1}
.sbht-step{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:3px}
.sbht-step button{
  width:25px;height:23px;border-radius:7px;border:1px solid rgba(255,255,255,.2);
  background:rgba(255,255,255,.08);color:#fff;font-weight:900;cursor:pointer;
}
.sbht-step button:disabled{opacity:.35;cursor:not-allowed}
.sbht-step span{font:900 11.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#f5c451}
.sbht-hud{
  position:fixed;left:20px;bottom:64px;z-index:15;pointer-events:none;
  display:none;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;
  background:rgba(28,8,18,.9);border:1px solid rgba(255,59,107,.58);color:#ff8da6;
  font:900 11.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
}
.sbht-hud.show{display:inline-flex}
.sbht-hud .ic{width:13px;height:13px}
`;

export class AbyssHeatSystem {
  constructor(game) {
    this.game = game;
    this.data = this._load();
    this._tempHeatBonus = 0;
    this._filter = "all"; // "all" | "base" | "dynasty" | "boss"
    this._injectStyles();
    this._mountHud();
    this._hookEvents();
  }

  _load() {
    try {
      const raw = localStorage.getItem(HEAT_SAVE_KEY);
      if (!raw) return { ranks: {}, bestCleared: 0 };
      const p = JSON.parse(raw);
      return { ranks: p.ranks && typeof p.ranks === "object" ? p.ranks : {}, bestCleared: p.bestCleared || 0 };
    } catch {
      return { ranks: {}, bestCleared: 0 };
    }
  }

  save() {
    try { localStorage.setItem(HEAT_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }

  isUnlocked() {
    const m = this.game.meta?.data;
    if (!m) return false;
    const ach = m.achievements;
    const hasBossAch = Array.isArray(ach) ? ach.includes("boss_slayer") : !!(ach && ach.boss_slayer);
    return (m.clears || 0) >= 1 || hasBossAch;
  }

  getRank(id) {
    const clause = HEAT_CLAUSE_BY_ID[id];
    if (!clause || !this.isUnlocked()) return 0;
    return Math.max(0, Math.min(clause.maxRank, Math.floor(Number(this.data.ranks[id]) || 0)));
  }

  getBaseHeat() {
    if (!this.isUnlocked()) return 0;
    return HEAT_CLAUSES.reduce((sum, c) => sum + Math.min(c.maxRank, this.getRank(c.id)), 0);
  }

  getTotalHeat() {
    return Math.min(HEAT_MAX_LEVEL, this.getBaseHeat() + Math.max(0, Math.floor(Number(this._tempHeatBonus) || 0)));
  }

  getActiveBossMoveIds() {
    if (!this.isUnlocked()) return [];
    return HEAT_BOSS_MOVE_CLAUSES.filter(c => this.getRank(c.id) > 0).map(c => c.id);
  }

  isBossMoveActive(id) {
    return this._isActiveInRun() && this.getRank(id) > 0;
  }

  hasActiveClause(id) {
    return this._isActiveInRun() && this.getRank(id) > 0;
  }

  setTemporaryHeat(n) {
    this._tempHeatBonus = Math.max(0, Math.min(HEAT_MAX_LEVEL, Math.floor(Number(n) || 0)));
    this.refreshHud();
    return this._tempHeatBonus;
  }

  clearTemporaryHeat() {
    this._tempHeatBonus = 0;
    this.refreshHud();
  }

  getTemporaryHeat() { return Math.max(0, Math.floor(Number(this._tempHeatBonus) || 0)); }

  refreshHud() {
    if (!this.hudEl) return;
    const active = this._isActiveInRun() ? this.getTotalHeat() : 0;
    this.hudEl.classList.toggle("show", active > 0);
    if (active > 0) {
      const extra = this._tempHeatBonus > 0 ? ` · 挑战券+${this._tempHeatBonus}` : "";
      const bossMods = this.getActiveBossMoveIds().length;
      const bossTag = bossMods > 0 ? ` · 首领变招×${bossMods}` : "";
      this.hudEl.innerHTML = `${iconSvg("clash")}<span>深渊热度 ${active}/${HEAT_MAX_LEVEL} 级${extra}${bossTag} · +${Math.round(this.getShardBonusFrac() * 100)}% ✦</span>`;
    }
  }

  getShardBonusFrac() {
    return this.getTotalHeat() * 0.12;
  }

  getScoreBonusFrac() {
    return this.getTotalHeat() * 0.10;
  }

  setRank(id, val) {
    const clause = HEAT_CLAUSE_BY_ID[id];
    if (!clause || !this.isUnlocked()) return false;
    const clamped = Math.max(0, Math.min(clause.maxRank, Math.round(val)));
    this.data.ranks[id] = clamped;
    this.save();
    return true;
  }

  resetAll() {
    this.data.ranks = {};
    this.save();
  }

  maxAll() {
    if (!this.isUnlocked()) return;
    for (const c of HEAT_CLAUSES) this.data.ranks[c.id] = c.maxRank;
    this.save();
  }

  _injectStyles() {
    if (document.getElementById("sbht-style")) return;
    const st = document.createElement("style");
    st.id = "sbht-style";
    st.textContent = HEAT_CSS;
    document.head.appendChild(st);
  }

  _mountHud() {
    if (document.getElementById("sbht-hud")) {
      this.hudEl = document.getElementById("sbht-hud");
      return;
    }
    const el = document.createElement("div");
    el.id = "sbht-hud";
    el.className = "sbht-hud";
    document.body.appendChild(el);
    this.hudEl = el;
  }

  _isActiveInRun() {
    const g = this.game;
    return this.getTotalHeat() > 0 && !g.sandbox && !g.trial && !window.__STARBLADE_TUTORIAL__?.active;
  }

  _applyToEnemies(enemies) {
    if (!this._isActiveInRun() || !Array.isArray(enemies)) return;
    const hpMult = 1 + this.getRank("enemy_hp") * 0.15;
    const spdMult = 1 + this.getRank("enemy_spd") * 0.09;
    let extraElites = this.getRank("elite_surge");
    let extraArmor = this.getRank("armor_plates") > 0 ? 2 : 0;
    const bossRank = this.getRank("boss_overdrive");

    for (const e of enemies) {
      if (e.__heatApplied) continue;
      e.__heatApplied = true;
      if (hpMult > 1) {
        e.hp = Math.round(e.hp * hpMult);
        e.maxHp = Math.round(e.maxHp * hpMult);
      }
      if (spdMult > 1) e.speed *= spdMult;
      if (extraElites > 0 && !e.isBoss && !e.elite) {
        e.elite = true;
        e.affix = e.affix || { id: "frenzied", label: "热度超载", color: "#ff3b6b" };
        e.hp = Math.round(e.hp * 1.45);
        e.maxHp = e.hp;
        extraElites--;
      }
      if (extraArmor > 0 && !e.isBoss && !e.armor) {
        e.armor = true;
        extraArmor--;
      }
      if (bossRank > 0 && e.isBoss) {
        e.guard = Math.round((e.guard ?? 20) * (1 + bossRank * 0.3));
        e.stateTimer = Math.min(e.stateTimer || 0.4, 0.25);
      }
    }
  }

  _spawnWaveExtras() {
    const g = this.game;
    if (!this._isActiveInRun() || !g.player) return;
    const p = g.player;
    const W = g.arenaW || 1680, H = g.arenaH || 960;

    if (this.getRank("wave_reinforce") > 0 && g.enemies.length < 24) {
      const ang = random() * Math.PI * 2;
      const sx = Math.max(70, Math.min(W - 70, p.x + Math.cos(ang) * 320));
      const sy = Math.max(70, Math.min(H - 70, p.y + Math.sin(ang) * 260));
      const extra = createEnemy("rusher", sx, sy, 1 + (g.stageIdx || 0) * 0.08, { speedMult: g.difficulty?.speedMult || 1 });
      g.enemies.push(extra);
      this._applyToEnemies([extra]);
    }

    if (this.getRank("hazard_mines") > 0 && Array.isArray(g.mines)) {
      for (let i = 0; i < 2; i++) {
        const ang = random() * Math.PI * 2;
        const dist = 210 + random() * 140;
        const mx = Math.max(80, Math.min(W - 80, p.x + Math.cos(ang) * dist));
        const my = Math.max(80, Math.min(H - 80, p.y + Math.sin(ang) * dist));
        g.mines.push({ x: mx, y: my, r: 24, armTimer: 0.7, pulse: 0, life: 14, heatMine: true });
      }
    }
  }

  _hookEvents() {
    const g = this.game;
    if (g.__SBHT_HOOKED__) return;
    g.__SBHT_HOOKED__ = true;

    const onStart = () => {
      const heat = this._isActiveInRun() ? this.getTotalHeat() : 0;
      this.refreshHud();
      if (heat <= 0) return;

      const p = g.player;
      const hullRank = this.getRank("fragile_hull");
      if (hullRank > 0 && !g.difficulty?.oneHit) {
        p.maxHp = Math.max(30, Math.round(p.maxHp * (1 - hullRank * 0.15)));
        p.hp = Math.min(p.hp, p.maxHp);
      }
      if (this.getRank("scarce_reroll") > 0) g.rerollsLeft = 0;
      if (this.getRank("parry_tight") > 0) p.parryWindowMult = +(p.parryWindowMult * 0.75).toFixed(4);
      if (this.getRank("dash_tax") > 0) p.dashCdMult = +(p.dashCdMult * 1.25).toFixed(4);
      if (this.getRank("energy_drain") > 0) p.energyGainMult = +(p.energyGainMult * 0.75).toFixed(4);
      if (this.getRank("no_crit_luck") > 0) p.critChance = Math.max(0.02, +(p.critChance - 0.08).toFixed(4));
      if (this.getRank("narrow_reach") > 0) p.rangeMult = +(p.rangeMult * 0.90).toFixed(4);
      if (this.getRank("low_knockback") > 0) p.knockMult = +(p.knockMult * 0.75).toFixed(4);

      this._applyToEnemies(g.enemies);
    };

    const onWave = ({ enemies } = {}) => {
      this._applyToEnemies(enemies || g.enemies);
      this._spawnWaveExtras();
    };

    const onStep = ({ dt, realDt } = {}) => {
      if (!this._isActiveInRun() || g.mode !== "playing") return;
      // 疾弹风暴: boost newly spawned enemy bullet velocity by +22% once
      if (this.getRank("bullet_haste") > 0 && g.bullets?.length) {
        for (let i = 0; i < g.bullets.length; i++) {
          const b = g.bullets[i];
          if (!b || b.friendly || b.__heatHasted) continue;
          b.__heatHasted = true;
          b.vx *= 1.22;
          b.vy *= 1.22;
        }
      }
      // 严苛连评: accelerate combo decay by +45%
      if (this.getRank("combo_decay") > 0 && g.comboTimer > 0 && realDt > 0) {
        g.comboTimer = Math.max(0, g.comboTimer - realDt * 0.45);
      }
    };

    const onHurt = ({ damage } = {}) => {
      if (!this._isActiveInRun()) return;
      const dmgRank = this.getRank("enemy_dmg");
      if (dmgRank > 0 && damage > 0 && g.player.hp > 0 && !g.difficulty?.oneHit) {
        const extra = Math.max(1, Math.round(damage * dmgRank * 0.2));
        g.player.hp = Math.max(0, g.player.hp - extra);
      }
      if (this.getRank("shield_break_tax") > 0 && g.player.invuln > 0) {
        g.player.invuln = +(g.player.invuln * 0.70).toFixed(3);
      }
    };

    const onKill = ({ enemy } = {}) => {
      if (!this._isActiveInRun() || !enemy) return;
      const bonus = this.getShardBonusFrac();
      if (bonus > 0) {
        const add = Math.max(1, Math.round((enemy.shardDrop || 2) * bonus));
        g.runShards += add;
        g.meta?.addShards?.(add);
      }
      const scoreBonus = this.getScoreBonusFrac();
      if (scoreBonus > 0 && enemy.score) {
        g.score += Math.round(enemy.score * scoreBonus);
      }
      // 临终余烬: non-boss enemies scatter 4 parryable ember shots on death!
      if (this.getRank("death_embers") > 0 && !enemy.isBoss && g.spawnBullet) {
        const base = random() * Math.PI * 0.5;
        for (let k = 0; k < 4; k++) {
          g.spawnBullet(enemy.x, enemy.y, base + (k * Math.PI) / 2, 270, 11, "#ff6b35", 7.5, false, k === 0);
        }
      }
    };

    const onClear = ({ stage } = {}) => {
      if (!this._isActiveInRun()) return;
      const healCut = this.getRank("healing_cut");
      if (healCut > 0 && !g.difficulty?.oneHit) {
        g.player.hp = Math.max(1, Math.round(g.player.hp - 20 * healCut * 0.35));
      }
      if (this.getRank("iron_economy") > 0 && !g.difficulty?.oneHit) {
        g.player.hp = Math.max(1, g.player.hp - 6);
      }
      const heat = this.getTotalHeat();
      if (stage >= 9 && heat > this.data.bestCleared) {
        this.data.bestCleared = heat;
        this.save();
        const jackpot = heat * 20;
        g.runShards += jackpot;
        g.meta?.addShards?.(jackpot);
        g.ui?.syncMeta?.(g.meta);
        g.ui?.showToast?.(`深渊热度 ${heat} 级首次制霸!`, `斩获热度首通大奖 +${jackpot} ✦ 星尘`, "#ff3b6b");
      }
    };

    if (g.events?.on) {
      g.events.on("start", onStart);
      g.events.on("wave", onWave);
      g.events.on("step", onStep);
      g.events.on("hurt", onHurt);
      g.events.on("kill", onKill);
      g.events.on("clear", onClear);
      g.events.on("title", () => this.hudEl?.classList.remove("show"));
    }
  }

  _filteredClauses() {
    if (this._filter === "base") return HEAT_BASE_CLAUSES;
    if (this._filter === "dynasty") return HEAT_NEW_CLAUSES;
    if (this._filter === "boss") return HEAT_BOSS_MOVE_CLAUSES;
    return HEAT_CLAUSES;
  }

  renderPanelHtml() {
    const unlocked = this.isUnlocked();
    const total = this.getTotalHeat();
    const bossOn = this.getActiveBossMoveIds().length;
    if (!unlocked) {
      return `
        <div class="sbht-panel">
          <div class="sbht-head">
            <div class="sbht-title">${iconSvg("clash")}<span>深渊热度协议 · ${HEAT_MAX_LEVEL} 级进阶惩罚（未解锁）</span></div>
            <span class="sbx-tag" style="color:#94a3b8">通关任意难度 10 关战役后解锁</span>
          </div>
          <p style="margin:0;font-size:12px;color:#94a3b8">击败第 10 关终极首领《星渊巨像》后，可自由组合 28 条惩罚条款（含 5 条首领招式变异）至最高 ${HEAT_MAX_LEVEL} 级热度，最高获取 +480% 星尘与 +400% 得分！</p>
        </div>
      `;
    }
    const list = this._filteredClauses();
    return `
      <div class="sbht-panel">
        <div class="sbht-head">
          <div class="sbht-title">${iconSvg("clash")}<span>深渊热度协议（最高 ${HEAT_MAX_LEVEL} 级 · 历史最高通关 ${this.data.bestCleared} 级）</span></div>
          <div class="sbht-meter">
            <span style="color:#ff3b6b">当前热度 ${total} / ${HEAT_MAX_LEVEL}</span>
            <span style="color:#ffd166">首领变招 ${bossOn} / 5</span>
            <span style="color:#f5c451">星尘 +${Math.round(this.getShardBonusFrac() * 100)}% · 得分 +${Math.round(this.getScoreBonusFrac() * 100)}%</span>
            <button type="button" class="sbx-btn ghost" id="sbht-zero">归零</button>
            <button type="button" class="sbx-btn crimson" id="sbht-max">满热 ${HEAT_MAX_LEVEL}</button>
          </div>
        </div>
        <div class="sbht-tabs">
          <button type="button" class="sbht-tab${this._filter === "all" ? " active" : ""}" data-heat-tab="all">全部 (${HEAT_CLAUSES.length} 条 · 40 级)</button>
          <button type="button" class="sbht-tab${this._filter === "base" ? " active" : ""}" data-heat-tab="base">基础惩罚 (8 条 · 20 级)</button>
          <button type="button" class="sbht-tab${this._filter === "dynasty" ? " active" : ""}" data-heat-tab="dynasty">王朝新增 (20 条 · 20 级)</button>
          <button type="button" class="sbht-tab boss${this._filter === "boss" ? " active" : ""}" data-heat-tab="boss">首领招式变异 (5 条)</button>
        </div>
        <div class="sbht-grid">
          ${list.map(c => {
            const rk = this.getRank(c.id);
            return `
              <div class="sbht-card${c.bossMove ? " boss-mod" : ""}${rk > 0 ? " on" : ""}" data-heat-card="${c.id}">
                <div class="sbht-card-top">
                  <strong style="color:${c.color}">${iconSvg(c.icon)}<span>${c.name}</span></strong>
                  ${c.bossMove ? `<span class="sbht-btag">首领变招</span>` : `<span style="font-size:10px;color:#94a3b8">上限 ${c.maxRank}</span>`}
                </div>
                <p>${c.desc}</p>
                <div class="sbht-step">
                  <button type="button" data-heat-dec="${c.id}" ${rk <= 0 ? "disabled" : ""}>-</button>
                  <span>${rk} / ${c.maxRank} 级</span>
                  <button type="button" data-heat-inc="${c.id}" ${rk >= c.maxRank ? "disabled" : ""}>+</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  bindPanelEvents(container, onChange) {
    container.querySelector("#sbht-zero")?.addEventListener("click", () => { this.resetAll(); onChange(); });
    container.querySelector("#sbht-max")?.addEventListener("click", () => { this.maxAll(); onChange(); });
    container.querySelectorAll("[data-heat-tab]").forEach(b => {
      b.addEventListener("click", () => {
        this._filter = b.dataset.heatTab || "all";
        onChange();
      });
    });
    container.querySelectorAll("[data-heat-dec]").forEach(b => {
      b.addEventListener("click", () => {
        this.setRank(b.dataset.heatDec, this.getRank(b.dataset.heatDec) - 1);
        onChange();
      });
    });
    container.querySelectorAll("[data-heat-inc]").forEach(b => {
      b.addEventListener("click", () => {
        this.setRank(b.dataset.heatInc, this.getRank(b.dataset.heatInc) + 1);
        onChange();
      });
    });
  }
}
