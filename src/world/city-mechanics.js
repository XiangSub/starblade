import { nameplate } from "./landmark-art.js";
import { ramCap, grate, breaker, coolant, pylon } from "./machine-art.js";
import { easeAlpha, headHeight, pressAlpha } from "./press-cover.js";
import { fxRandom } from "../rng.js";
// 裂渊城各区专属机关（V0055 熔炉区：冲压机/传送带/蒸汽/熔岩/总闸；后续 V0056 水厂 & V0059 近路铁门均在此扩展）
import { LAVA, THRONE, KEYS } from "./city-data.js";
import { glow, rgba, FONT, HIDING_ALPHA } from "./city.js";
import { isReady } from "./pacing.js";

const TAU = Math.PI * 2;

// V0055 熔炉区：工业传送带、重型液压冲压机、高压蒸汽口、总闸开关（全部避开车辆、木箱与楼体）
export const FORGE_BELTS = [
  { x: 2350, y: 594, w: 360, h: 60, vx: 138, vy: 0 },
  { x: 2945, y: 444, w: 380, h: 48, vx: -138, vy: 0 },
  { x: 2945, y: 848, w: 380, h: 56, vx: 138, vy: 0 },
];

export const FORGE_PRESSES = [
  { x: 2620, y: 622, w: 102, h: 80, phase: 0.0, period: 4.4 },
  { x: 3015, y: 582, w: 102, h: 86, phase: 1.5, period: 4.4 },
  { x: 3245, y: 582, w: 102, h: 86, phase: 3.0, period: 4.4 },
];

export const FORGE_VENTS = [
  { x: 2710, y: 428, r: 54, phase: 0.4, period: 5.2 },
  { x: 2875, y: 745, r: 54, phase: 2.1, period: 5.2 },
  { x: 3120, y: 462, r: 54, phase: 3.4, period: 5.2 },
  { x: 2960, y: 785, r: 54, phase: 1.2, period: 5.2 },
];

export const FORGE_SWITCH = { x: 2825, y: 468, r: 34 };

// V0056 冰封水厂：镜面冰区（打滑惯性）、周期涨落蓄水池、可打爆液氮冷却罐、断桥抓钩锚点与临时绕行栈桥
export const ICE_SHEETS = [
  { x: 255, y: 245, w: 380, h: 270 },
  { x: 645, y: 500, w: 545, h: 118 },
];

const BRIDGE_HINT_RANGE = 260;
export const WATER_BASIN = { x: 255, y: 535, w: 365, h: 138 };
const POOL_SIDE = 170; // 离池子这么近才提醒涨水

export const CRYO_TANKS_INIT = [
  { id: "ct1", x: 345, y: 315, r: 22 },
  { id: "ct2", x: 545, y: 325, r: 22 },
  { id: "ct3", x: 665, y: 476, r: 22 },
  { id: "ct4", x: 775, y: 525, r: 22 },
  { id: "ct5", x: 985, y: 555, r: 22 },
];

export const ICE_BRIDGE_GAP = {
  x: 616, y: 1096, w: 122, h: 62, // left 122px cracked gap; east 46px (x:738..784) is temporary steel detour catwalk!
  anchor: { x: 696, y: 1127 },
  southPad: { x: 676, y: 1192 },
  northPad: { x: 676, y: 1062 },
};

// V0059 四处单向铁门近路：卡在建筑窄巷之间，外侧锁死，绕到里侧拉闩或挥刀后永久敞开！
export const SHORTCUT_GATES = [
  { id: "harbor_alley", name: "雨港西巷铁门", x1: 380, x2: 440, y: 1472, inside: "north", color: "#35e6ff" },
  { id: "market_back",  name: "集市后巷铁门", x1: 2160, x2: 2215, y: 1995, inside: "south", color: "#ffb347" },
  { id: "forge_alley",  name: "熔炉风箱铁门", x1: 2500, x2: 2550, y: 355,  inside: "north", color: "#ff7a2e" },
  { id: "ice_canal",    name: "水厂冷库铁门", x1: 980,  x2: 1035, y: 355,  inside: "north", color: "#9be8ff" },
];

// V0060 二十处藏起来的东西：7处可破裂缝墙 + 7处屋顶宝箱（带爬梯线索）+ 6处岔路藏匣（带地面霓虹箭头线索），全部发放永久成长奖励！
export const CITY_SECRETS = [
  // === 雨港下城 (5) ===
  { id: "sec_h_roof_1",  kind: "roof",  zone: "harbor", name: "修伞楼顶密匣",   x: 608,  y: 1396, rx: 548,  ry: 1396, rz: 150, reward: "hp",    color: "#5ef2c2" },
  { id: "sec_h_roof_2",  kind: "roof",  zone: "harbor", name: "旅店天台箱",     x: 608,  y: 1914, rx: 548,  ry: 1914, rz: 190, reward: "dmg",   color: "#38f2ff" },
  { id: "sec_h_wall_1",  kind: "wall",  zone: "harbor", name: "鱼档裂缝暗壁",   x: 608,  y: 1550, wx: 586,  wy: 1550, reward: "speed", color: "#ffd166" },
  { id: "sec_h_wall_2",  kind: "wall",  zone: "harbor", name: "码头碎石密室",   x: 1442, y: 2035, wx: 1468, wy: 2035, reward: "crit",  color: "#ff5fa2" },
  { id: "sec_h_alley_1", kind: "alley", zone: "harbor", name: "当铺窄巷藏匣",   x: 512,  y: 2007, clueAngle: Math.PI, reward: "hp",    color: "#5ef2c2" },
  // === 天桥集市 (5) ===
  { id: "sec_m_roof_1",  kind: "roof",  zone: "market", name: "茶馆屋檐密匣",   x: 2442, y: 1910, rx: 2385, ry: 1910, rz: 150, reward: "dmg",   color: "#38f2ff" },
  { id: "sec_m_roof_2",  kind: "roof",  zone: "market", name: "烤串楼顶箱",     x: 2735, y: 1995, rx: 2675, ry: 1995, rz: 175, reward: "hp",    color: "#5ef2c2" },
  { id: "sec_m_wall_1",  kind: "wall",  zone: "market", name: "义体暗门裂墙",   x: 2732, y: 1495, wx: 2710, wy: 1495, reward: "speed", color: "#ffd166" },
  { id: "sec_m_wall_2",  kind: "wall",  zone: "market", name: "典当库房裂壁",   x: 3366, y: 1840, wx: 3384, wy: 1840, reward: "crit",  color: "#ff5fa2" },
  { id: "sec_m_alley_1", kind: "alley", zone: "market", name: "算命岔路藏匣",   x: 2315, y: 2002, clueAngle: 0,       reward: "dmg",   color: "#38f2ff" },
  // === 熔炉区 (4) ===
  { id: "sec_f_roof_1",  kind: "roof",  zone: "forge",  name: "熔炉烟囱顶箱",   x: 2525, y: 428,  rx: 2472, ry: 428,  rz: 200, reward: "hp",    color: "#5ef2c2" },
  { id: "sec_f_wall_1",  kind: "wall",  zone: "forge",  name: "浇铸槽裂岩壁",   x: 3085, y: 926,  wx: 3085, wy: 944,  reward: "dmg",   color: "#38f2ff" },
  { id: "sec_f_wall_2",  kind: "wall",  zone: "forge",  name: "西炉膛碎铁墙",   x: 2365, y: 558,  wx: 2338, wy: 558,  reward: "crit",  color: "#ff5fa2" },
  { id: "sec_f_alley_1", kind: "alley", zone: "forge",  name: "铁渣死角秘匣",   x: 3355, y: 865,  clueAngle: 0,       reward: "speed", color: "#ffd166" },
  // === 冰封水厂 (4) ===
  { id: "sec_i_roof_1",  kind: "roof",  zone: "ice",    name: "冷库冰檐宝箱",   x: 794,  y: 355,  rx: 848,  ry: 355,  rz: 180, reward: "hp",    color: "#5ef2c2" },
  { id: "sec_i_roof_2",  kind: "roof",  zone: "ice",    name: "封锁楼顶密匣",   x: 794,  y: 805,  rx: 848,  ry: 805,  rz: 235, reward: "crit",  color: "#ff5fa2" },
  { id: "sec_i_wall_1",  kind: "wall",  zone: "ice",    name: "泵站冻裂冰壁",   x: 606,  y: 805,  wx: 584,  wy: 805,  reward: "dmg",   color: "#38f2ff" },
  { id: "sec_i_alley_1", kind: "alley", zone: "ice",    name: "冰川岔角藏匣",   x: 268,  y: 268,  clueAngle: -2.35,   reward: "hp",    color: "#5ef2c2" },
  // === 裂渊中枢 (2) ===
  { id: "sec_c_alley_1", kind: "alley", zone: "core",   name: "北悬台星渊匣",   x: 1775, y: 298,  clueAngle: -Math.PI / 2, reward: "speed", color: "#ffd166" },
  { id: "sec_c_alley_2", kind: "alley", zone: "core",   name: "王座边缘秘匣",   x: 1930, y: 818,  clueAngle: 0.78,    reward: "dmg",   color: "#38f2ff" },
];

const SECRET_REWARD_META = {
  hp:    { label: "永久最大生命 +6",         apply: (p, freshClaim) => { p.maxHp += 6; p.hp = freshClaim ? Math.min(p.maxHp, p.hp + 25) : p.maxHp; } },
  dmg:   { label: "永久斩击伤害 +3%",        apply: (p) => { p.dmgMult *= 1.03; } },
  crit:  { label: "永久暴击率 +2%",          apply: (p, freshClaim) => { p.critChance = (p.critChance || 0.14) + 0.02; if (freshClaim) p.energy = Math.min(100, (p.energy || 0) + 35); } },
  speed: { label: "永久移速 +2% · 星尘 +45✦", shards: 45, apply: (p) => { p.speedMult = (p.speedMult || 1) * 1.02; } },
};

function waterLevel(t) {
  const c = ((t % 24) + 24) % 24;
  if (c < 11) return 0;
  if (c < 14) return (c - 11) / 3;
  if (c < 21.5) return 1;
  return (24 - c) / 2.5;
}

function pressState(t, pr) {
  const c = ((t + pr.phase) % pr.period + pr.period) % pr.period;
  if (c < 2.3) return { mode: "up", z: 185, warn: 0 };
  if (c < 3.35) return { mode: "warn", z: 185 - ((c - 2.3) / 1.05) * 45, warn: (c - 2.3) / 1.05 };
  if (c < 3.55) return { mode: "slam", z: 140 * (1 - (c - 3.35) / 0.2), warn: 1 };
  if (c < 4.0) return { mode: "down", z: 0, warn: 0 };
  return { mode: "up", z: ((c - 4.0) / 0.4) * 185, warn: 0 };
}

function ventActive(t, v) {
  const c = ((t + v.phase) % v.period + v.period) % v.period;
  if (c < 2.6) return 0;
  if (c < 3.2) return (c - 2.6) / 0.6 * 0.4; // hiss telegraph
  if (c < 4.8) return 1; // full steam blast
  return (5.2 - c) / 0.4;
}

export function createCityMechanics() {
  return {
    enter(w) {
      this.t = 0;
      this.lavaTick = 0;
      this.steamTick = 0;
      this.coldTick = 0;
      this.pressSlammed = new Set();
      this.pressAlphas = FORGE_PRESSES.map(() => 1);
      this.nearSwitch = false;
      this.nearGrapple = null;
      this.nearShortcut = null;
      this.nearSecret = null;
      this.shortcutAnim = {};
      for (const sg of SHORTCUT_GATES) this.shortcutAnim[sg.id] = (w.save.shortcuts || []).includes(sg.id) ? 1 : 0;
      this.forgePowerOn = !!w.save.forgeSwitch;
      this.resetCryoTanks();
      this.cryoPatches = [];
    },

    applyOwnedSecrets(w) {
      const found = w?.save?.secrets || [];
      const g = w?.game, p = g?.player;
      if (!p) return;
      for (const id of found) {
        const sec = CITY_SECRETS.find(s => s.id === id);
        if (!sec) continue;
        SECRET_REWARD_META[sec.reward]?.apply(p, false, g);
      }
      p.hp = p.maxHp;
    },

    claimSecret(w, sec) {
      if (!sec) return false;
      if ((w.save.secrets || []).includes(sec.id)) return false;
      const g = w.game, p = g.player;
      const meta = SECRET_REWARD_META[sec.reward];
      w.earn(meta?.shards || 0, save => { save.secrets = [...(save.secrets || []), sec.id]; });
      meta?.apply(p, true);
      const fx = sec.kind === "roof" ? sec.rx : sec.kind === "wall" ? sec.wx : sec.x;
      const fy = sec.kind === "roof" ? sec.ry : sec.kind === "wall" ? sec.wy : sec.y;
      if (sec.kind === "wall") {
        g.audio?.playShieldBreak?.();
        g.vfx?.addShake?.(9);
        g.vfx?.spawnSparks?.(fx, fy, 26, "#ffd166", null, TAU, 110, 320);
      } else {
        g.audio?.playPickup?.(true);
        g.vfx?.addShake?.(5);
        g.vfx?.spawnSparks?.(fx, fy, 20, sec.color, null, TAU, 90, 260);
      }
      g.vfx?.addRing?.(fx, fy, 130, sec.color, 6, 0.42);
      if (sec.kind === "roof") {
        g.vfx?.addBeam?.(p.x, p.y, fx, fy, "#ffd166", 7, 0.28);
      }
      g.vfx?.addText?.(sec.x, sec.y - 42, `${meta?.label || "永久强化"}!`, sec.color, 20, -44, 1.35);
      g.ui?.showToast?.(`找到一个宝箱（${w.save.secrets.length}/20）`, meta?.label || "已获得永久强化", sec.color);
      return true;
    },

    isShortcutClosed(w, x, y, r) {
      const opened = w?.save?.shortcuts || [];
      for (const sg of SHORTCUT_GATES) {
        if (opened.includes(sg.id)) continue;
        if (x >= sg.x1 - r && x <= sg.x2 + r && Math.abs(y - sg.y) < 14 + r) return true;
      }
      return false;
    },

    isOnInsideSide(sg, py) {
      return sg.inside === "north" ? py < sg.y - 6 : py > sg.y + 6;
    },

    openShortcut(w, sg) {
      if (!sg) return false;
      w.save.shortcuts = w.save.shortcuts || [];
      if (w.save.shortcuts.includes(sg.id)) return false;
      if (!this.isOnInsideSide(sg, w.game.player.y)) {
        const g = w.game;
        if (!(this._lockNote > g.time)) {
          this._lockNote = g.time + 1.8;
          g.audio?.playParryWhiff?.();
          g.vfx?.addText?.((sg.x1 + sg.x2) * 0.5, sg.y - 96, "铁门从另一侧插上了", "#ff8da6", 17, -28, 1.1);
        }
        return false;
      }
      w.save.shortcuts.push(sg.id);
      w._persist();
      const g = w.game, mx = (sg.x1 + sg.x2) * 0.5;
      g.audio?.playWallSlam?.();
      g.audio?.playPickup?.(true);
      g.vfx?.addShake?.(7);
      g.vfx?.addRing?.(mx, sg.y, 120, "#5ef2c2", 6, 0.4);
      g.vfx?.spawnSparks?.(mx, sg.y, 18, "#ffd166", null, TAU, 90, 240);
      g.vfx?.addText?.(mx, sg.y - 36, `${sg.name}已永久开启!`, "#5ef2c2", 20, -40, 1.2);
      g.ui?.showToast?.(`近路已打通：${sg.name}`, "这扇铁门今后永久保持敞开", "#5ef2c2");
      return true;
    },

    resetCryoTanks() {
      this.cryoTanks = CRYO_TANKS_INIT.map(c => ({ ...c, hp: 25, maxHp: 25, hitFlash: 0, alive: true }));
    },

    detonateCryoTank(w, tank) {
      if (!tank || !tank.alive) return false;
      tank.alive = false;
      const g = w.game;
      g.audio?.playShieldBreak?.();
      g.vfx?.addShake?.(11);
      g.vfx?.addRing?.(tank.x, tank.y, 168, "#28a8e0", 4.5, 0.34);
      g.vfx?.addRing?.(tank.x, tank.y, 96, "#52cdf5", 2.6, 0.24);
      g.vfx?.spawnSparks?.(tank.x, tank.y, 14, "#38bdf8", null, TAU, 110, 300);
      g.vfx?.addText?.(tank.x, tank.y - 34, "冷却罐炸了，旁边的都冻住!", "#9be8ff", 21, -46, 0.9);
      this.cryoPatches.push({ x: tank.x, y: tank.y, r: 120, life: 6.5 });

      // Freeze & damage all nearby enemies!
      for (const e of g.enemies.slice()) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - tank.x, e.y - tank.y) <= 178 + e.r) {
          e.chillTimer = Math.max(e.chillTimer || 0, 3.6);
          if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, 1.8);
          g.damageEnemy(e, 95, true, 0, 0, false);
        }
      }
      return true;
    },

    tryBridgeGrapple(w) {
      if (!this.nearGrapple || !w.save.grapple || w.hop) return false;
      const g = w.game, p = g.player;
      const dest = this.nearGrapple === "south" ? ICE_BRIDGE_GAP.northPad : ICE_BRIDGE_GAP.southPad;
      w.hop = { x: p.x, y: p.y, to: { ...dest }, t: 0, time: 0.36, grapple: true, anchor: { x: ICE_BRIDGE_GAP.anchor.x, y: ICE_BRIDGE_GAP.anchor.y, z: 130 } };
      g.audio?.playDash?.(true);
      g.vfx?.addBeam?.(p.x, p.y, ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y, "#38f2ff", 10, 0.32);
      g.vfx?.addRing?.(ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y, 70, "#f5c451", 5, 0.28);
      g.vfx?.addText?.(ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y - 36, "电磁抓钩飞渡!", "#38f2ff", 19, -40, 0.72);
      return true;
    },

    pullForgeSwitch(w) {
      const g = w.game;
      if (w.save.forgeSwitch) {
        // Already pulled once: allow toggling presses & belts into safe maintenance mode if Forge Boss is defeated!
        if (w._has("forge")) {
          this.forgePowerOn = !this.forgePowerOn;
          g.audio?.playUpgradePick?.();
          g.vfx?.addRing?.(FORGE_SWITCH.x, FORGE_SWITCH.y, 120, this.forgePowerOn ? "#ff7a2e" : "#5ef2c2", 6, 0.35);
          g.vfx?.addText?.(FORGE_SWITCH.x, FORGE_SWITCH.y - 44, this.forgePowerOn ? "熔炉产线重启" : "熔炉冲压停机", "#ffd166", 18, -36, 1.0);
        }
        return true;
      }
      w.save.forgeSwitch = true;
      this.forgePowerOn = true;
      w._persist();
      g.audio?.playBossRoar?.();
      g.vfx?.addShake?.(14);
      g.vfx?.addRing?.(FORGE_SWITCH.x, FORGE_SWITCH.y, 200, "#e66a24", 5, 0.42);
      g.vfx?.spawnSparks?.(FORGE_SWITCH.x, FORGE_SWITCH.y, 16, "#f0a040", null, TAU, 110, 300);

      // 监工在自己的炉膛里等着，不会当场冲过来：先让玩家回满血再过去
      if (!w._has("forge")) {
        g.showBanner("熔炉总闸已启动", "熔心监工醒了", "他在炉膛里等你。血不满先去旁边的绿色存档点");
      } else {
        g.showBanner("熔炉总闸已启动", "工业炉膛全速运转", "冲压机与传送带全面启动");
      }
      return true;
    },

    update(w, dt) {
      this.t += dt;
      const g = w.game, p = g.player;
      const inForge = p.x > 2180 && p.y < 1120;

      // Forge Master Switch proximity & slash/G activation
      const distSw = Math.hypot(p.x - FORGE_SWITCH.x, p.y - FORGE_SWITCH.y);
      this.nearSwitch = inForge && distSw < 92 && w.down <= 0 && w.switchWorks;
      if (this.nearSwitch && p.slashSwingTimer > 0 && !this._swHitLock) {
        this._swHitLock = 0.5;
        this.pullForgeSwitch(w);
      }
      if (this._swHitLock > 0) this._swHitLock = Math.max(0, this._swHitLock - dt);

      // === V0056 冰封水厂机关（冰面打滑惯性、周期涨落水位、可打爆液氮冷却罐、断桥抓钩锚点）===
      this._updateIceWaterworks(w, dt);
      // === V0059 单向铁门近路（靠近里侧按 G / 挥刀永久拉闩开启）===
      this._updateShortcuts(w, dt);
      // === V0060 二十处隐藏秘宝（裂缝墙/屋顶宝箱/岔路藏匣）===
      this._updateSecrets(w, dt);

      if (!inForge) return;

      const units = [p, ...g.enemies.filter(e => !e.isBoss && (!e.post || e.alert) && e.x > 2200 && e.y < 1100)];
      const activeMachinery = !w._has("forge") || this.forgePowerOn;

      // 1. Industrial Conveyor Belts (push player & active enemies smoothly, clamped to walkable!)
      if (activeMachinery) {
        for (const b of FORGE_BELTS) {
          for (const o of units) {
            if (o.x >= b.x && o.x <= b.x + b.w && o.y >= b.y && o.y <= b.y + b.h) {
              const nx = o.x + b.vx * dt;
              const ny = o.y + b.vy * dt;
              if (w.map.walkable(nx, ny, o.r)) {
                o.x = nx;
                o.y = ny;
              }
            }
          }
        }
      }

      // 机头挡到人就变淡（press-cover.js）
      this.pressAlphas = FORGE_PRESSES.map((pr, i) => {
        const st = activeMachinery ? pressState(this.t, pr) : { mode: "up", z: 185, warn: 0 };
        return easeAlpha(this.pressAlphas[i], pressAlpha(w.view, pr, st, p, g.enemies), st.mode, dt);
      });

      // 2. Heavy Stamping Presses (clear floor warning -> slamming piston damages both player & lured enemies!)
      if (activeMachinery) {
        for (let idx = 0; idx < FORGE_PRESSES.length; idx++) {
          const pr = FORGE_PRESSES[idx];
          const st = pressState(this.t, pr);
          if (st.mode === "slam" && !this.pressSlammed.has(idx)) {
            this.pressSlammed.add(idx);
            g.events?.emit?.("forge:press_slam", { index: idx, x: pr.x, y: pr.y, t: this.t, phase: pr.phase, period: pr.period });
            if (w.view.sees(pr.x, pr.y, 180)) {
              g.audio?.playWallSlam?.();
              g.vfx?.addShake?.(7);
              g.vfx?.addRing?.(pr.x, pr.y, 82, "#ff7a2e", 6, 0.28);
              g.vfx?.spawnSparks?.(pr.x, pr.y, 16, "#ffd166", null, TAU, 100, 280);
            }
            for (const o of units) {
              if (Math.abs(o.x - pr.x) <= pr.w * 0.5 + o.r * 0.6 && Math.abs(o.y - pr.y) <= pr.h * 0.5 + o.r * 0.6) {
                if (o === p) {
                  g.damagePlayer(22, pr.x, pr.y);
                } else if (o.hp > 0) {
                  g.damageEnemy(o, 115, true, 0, 0, false);
                  g.vfx?.addText?.(o.x, o.y - 26, "冲压粉碎!", "#ffd166", 17, -42, 0.65);
                }
              }
            }
          } else if (st.mode !== "slam" && st.mode !== "down") {
            this.pressSlammed.delete(idx);
          }
        }
      }

      // 3. High-Pressure Steam Vents (periodic push & scald if standing directly on active grate)
      this.steamTick -= dt;
      for (const v of FORGE_VENTS) {
        const power = ventActive(this.t, v);
        if (power >= 0.9) {
          const d = Math.hypot(p.x - v.x, p.y - v.y);
          if (d < v.r + p.r * 0.4) {
            const ang = Math.atan2(p.y - v.y, p.x - v.x);
            p.vx += Math.cos(ang) * 420 * dt;
            p.vy += Math.sin(ang) * 420 * dt;
            if (this.steamTick <= 0) {
              this.steamTick = 0.65;
              g.damagePlayer(8, v.x, v.y);
            }
          }
        }
      }

      // 4. Molten Lava Troughs (dash across safely; standing on glowing lava scalds!)
      this.lavaTick -= dt;
      if (this.lavaTick <= 0 && p.invuln <= 0 && !w.hop) {
        const inLava = LAVA.some(([lx, ly, lw, lh]) => p.x >= lx - 6 && p.x <= lx + lw + 6 && p.y >= ly - 6 && p.y <= ly + lh + 6);
        if (inLava) {
          this.lavaTick = 0.55;
          g.damagePlayer(10, p.x, p.y);
          g.vfx?.spawnSparks?.(p.x, p.y, 10, "#ff7a2e");
        }
      }
    },

    _updateIceWaterworks(w, dt) {
      const g = w.game, p = g.player;
      // Check proximity to Ice Broken Bridge Grapple Anchor (y: 1000..1260, x: 580..820)
      if (Math.hypot(p.x - ICE_BRIDGE_GAP.southPad.x, p.y - ICE_BRIDGE_GAP.southPad.y) < 76) this.nearGrapple = "south";
      else if (Math.hypot(p.x - ICE_BRIDGE_GAP.northPad.x, p.y - ICE_BRIDGE_GAP.northPad.y) < 76) this.nearGrapple = "north";
      else this.nearGrapple = null;

      // Update temporary frozen slip patches left by shattered Cryo Tanks
      for (let i = this.cryoPatches.length - 1; i >= 0; i--) {
        if ((this.cryoPatches[i].life -= dt) <= 0) this.cryoPatches.splice(i, 1);
      }

      const inIce = p.x < 1340 && p.y < 1040;
      if (!inIce) {
        const onDynamicIce = !!(window.__STARBLADE_ICE_INERTIA__?.forceOnIce || window.__STARBLADE_FROST_FLEET__?.isPointOnIceTrack?.(p.x, p.y));
        if (!onDynamicIce) p.onIceSheet = false;
        p.__iceSlideX = 0;
        p.__iceSlideY = 0;
        return;
      }

      // 1. Slick Ice Sheets -> V0102 native ice inertia handles velocity; keep __iceSlideX/Y synced for V0174/V0176!
      const onIce = ICE_SHEETS.some(s => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h)
        || this.cryoPatches.some(c => Math.hypot(p.x - c.x, p.y - c.y) <= c.r);
      p.onIceSheet = onIce;
      if (p._nativeIcePhysics) {
        if (onIce) { p.__iceSlideX = p.vx; p.__iceSlideY = p.vy; }
        else { p.__iceSlideX = (p.__iceSlideX || 0) * Math.exp(-10 * dt); p.__iceSlideY = (p.__iceSlideY || 0) * Math.exp(-10 * dt); }
      } else {
        const moveHeld = g.keys && (g.keys.has("KeyW") || g.keys.has("KeyA") || g.keys.has("KeyS") || g.keys.has("KeyD") || g.keys.has("ArrowUp") || g.keys.has("ArrowDown") || g.keys.has("ArrowLeft") || g.keys.has("ArrowRight"));
        const dx = p.__prevIceX !== undefined ? (p.x - p.__prevIceX) / Math.max(0.004, dt) : 0;
        const dy = p.__prevIceY !== undefined ? (p.y - p.__prevIceY) / Math.max(0.004, dt) : 0;
        if (onIce && !w.hop) {
          if (moveHeld && Math.hypot(dx, dy) > 40) {
            p.__iceSlideX = (p.__iceSlideX || 0) * 0.55 + dx * 0.45;
            p.__iceSlideY = (p.__iceSlideY || 0) * 0.55 + dy * 0.45;
            if (fxRandom() < 0.32) g.vfx?.spawnSparks?.(p.x, p.y + 8, 1, "#58c4f0", null, TAU, 25, 70);
          } else {
            const slideX = (p.__iceSlideX || 0) * Math.exp(-2.1 * dt);
            const slideY = (p.__iceSlideY || 0) * Math.exp(-2.1 * dt);
            p.__iceSlideX = slideX;
            p.__iceSlideY = slideY;
            if (Math.hypot(slideX, slideY) > 14) {
              const nx = p.x + slideX * dt * 0.85;
              const ny = p.y + slideY * dt * 0.85;
              if (w.map.walkable(nx, ny, p.r)) { p.x = nx; p.y = ny; }
            }
          }
        } else {
          p.__iceSlideX = (p.__iceSlideX || 0) * Math.exp(-10 * dt);
          p.__iceSlideY = (p.__iceSlideY || 0) * Math.exp(-10 * dt);
        }
      }
      p.__prevIceX = p.x;
      p.__prevIceY = p.y;

      // 2. Dynamic Coolant Water Basin Level (rises & drains cyclically; slows & chills!)
      const wl = waterLevel(this.t);
      this.waterLevel = wl;
      this.coldTick -= dt;
      const inWater = p.x >= WATER_BASIN.x && p.x <= WATER_BASIN.x + WATER_BASIN.w && p.y >= WATER_BASIN.y && p.y <= WATER_BASIN.y + WATER_BASIN.h;
      if (inWater && wl > 0.6 && !w.hop) {
        p.vx *= Math.exp(-3.8 * dt);
        p.vy *= Math.exp(-3.8 * dt);
        if (this.coldTick <= 0 && p.invuln <= 0) {
          this.coldTick = 0.95;
          g.damagePlayer(7, p.x, p.y);
          g.vfx?.addText?.(p.x, p.y - 34, "冰水冻伤!", "#7fd8ff", 15, -36, 0.6);
        }
      }

      // 3. Destructible Cryo Coolant Tanks (hit by player slash OR friendly bullets!)
      for (const tank of this.cryoTanks) {
        if (!tank.alive) continue;
        if (tank.hitFlash > 0) tank.hitFlash = Math.max(0, tank.hitFlash - dt);
        if (p.slashSwingTimer > 0 && Math.hypot(p.x - tank.x, p.y - tank.y) <= (g.weapon?.baseRange || 100) + tank.r + 18) {
          this.detonateCryoTank(w, tank);
          continue;
        }
        for (const b of g.bullets) {
          if (b.friendly && Math.hypot(b.x - tank.x, b.y - tank.y) <= b.r + tank.r) {
            this.detonateCryoTank(w, tank);
            break;
          }
        }
      }
    },

    below(w, ctx, t) {
      const v = w.view;
      this._drawIceBelow(w, ctx, t);
      this._drawCoreBelow(w, ctx, t);
      this._drawShortcutsBelow(w, ctx, t);
      this._drawShortcutsAbove(w, ctx, false);
      this._drawSecretsBelow(w, ctx, t);
      this._drawSecretsAbove(w, ctx, t, false);
      if (!v.sees(2850, 620, 820)) return;
      const activeMachinery = !w._has("forge") || this.forgePowerOn;

      ctx.save();
      // 1. Industrial Conveyor Belts with calm dark-iron track & subtle bronze chevrons
      for (const b of FORGE_BELTS) {
        if (!v.sees(b.x + b.w * 0.5, b.y + b.h * 0.5, 260)) continue;
        ctx.fillStyle = "#161217";
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "#060812";
        ctx.lineWidth = 3.2;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "rgba(196, 114, 58, 0.44)";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);

        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        ctx.clip();
        const dir = Math.sign(b.vx || 1);
        const shift = activeMachinery ? ((t * b.vx * 0.55) % 34 + 34) % 34 : 0;
        ctx.strokeStyle = "rgba(218, 134, 68, 0.28)";
        ctx.lineWidth = 2.0;
        for (let x = b.x - 34 + shift; x < b.x + b.w + 34; x += 34) {
          ctx.beginPath();
          ctx.moveTo(x - dir * 10, b.y + 8);
          ctx.lineTo(x + dir * 10, b.y + b.h * 0.5);
          ctx.lineTo(x - dir * 10, b.y + b.h - 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Stamping Press Floor Hazard Pads (muted dark-iron when idle, bright warning ONLY when telegraphing!)
      for (const pr of FORGE_PRESSES) {
        if (!v.sees(pr.x, pr.y, 140)) continue;
        const st = activeMachinery ? pressState(this.t, pr) : { mode: "up", z: 185, warn: 0 };
        const x0 = pr.x - pr.w * 0.5, y0 = pr.y - pr.h * 0.5;
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, y0, pr.w, pr.h); ctx.clip();
        ctx.fillStyle = "#161214";
        ctx.fillRect(x0, y0, pr.w, pr.h);
        ctx.strokeStyle = st.warn > 0 ? "#ffb84d" : "rgba(176,104,44,0.32)";
        ctx.lineWidth = 6;
        for (let sx = -pr.h; sx < pr.w + pr.h; sx += 22) {
          ctx.beginPath(); ctx.moveTo(x0 + sx, y0); ctx.lineTo(x0 + sx - pr.h, y0 + pr.h); ctx.stroke();
        }
        ctx.fillStyle = st.warn > 0 ? `rgba(168, 34, 24, ${(0.48 + st.warn * 0.34).toFixed(2)})` : "#1f191c";
        ctx.fillRect(x0 + 9, y0 + 9, pr.w - 18, pr.h - 18);
        ctx.strokeStyle = st.warn > 0 ? "#ffe0a6" : "#443a3e";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x0 + 9, y0 + 9, pr.w - 18, pr.h - 18);
        ctx.restore();
        ctx.strokeStyle = st.warn > 0 ? "#ffb84d" : "rgba(186,96,46,0.52)";
        ctx.lineWidth = st.warn > 0 ? 2.6 : 1.5;
        ctx.strokeRect(x0, y0, pr.w, pr.h);
        if (st.warn > 0) {
          const inset = (1 - st.warn) * 32;
          ctx.strokeStyle = "rgba(255,232,188,0.88)";
          ctx.lineWidth = 2.0;
          ctx.strokeRect(x0 + inset, y0 + inset * 0.8, pr.w - inset * 2, pr.h - inset * 1.6);
        }
      }

      // 2.5. Restrained molten ember shimmer inside Forge trenches (replaces blinding white-hot overlay)
      for (const [lx, ly, lw, lh] of LAVA) {
        if (!v.sees(lx + lw * 0.5, ly + lh * 0.5, Math.max(lw, lh) * 0.6 + 60)) continue;
        const up = lw < lh;
        const span = up ? lh : lw;
        ctx.fillStyle = "rgba(210, 92, 34, 0.42)";
        const step = 42, shift = ((t * 22) % step + step) % step;
        for (let k = shift; k < span - 14; k += step) {
          if (up) ctx.fillRect(lx + 2.5, ly + k, Math.max(2, lw - 5), 11);
          else ctx.fillRect(lx + k, ly + 2.5, 11, Math.max(2, lh - 5));
        }
      }

      // 3. Steam Vent Floor Grates
      for (const sv of FORGE_VENTS) {
        if (!v.sees(sv.x, sv.y, 120)) continue;
        const pwr = ventActive(this.t, sv);
        grate(ctx, sv.x, sv.y, pwr > 0.2);
      }

      // 4. Forge Master Breaker Console
      if (v.sees(FORGE_SWITCH.x, FORGE_SWITCH.y, 140)) {
        const pulled = !!w.save.forgeSwitch;
        const col = pulled ? "#4ad9aa" : "#ff7e36";
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.18 + Math.sin(t * 4) * 0.06;
        ctx.drawImage(glow(col), FORGE_SWITCH.x - 54, FORGE_SWITCH.y - 54, 108, 108);
        ctx.restore();
        breaker(ctx, FORGE_SWITCH.x, FORGE_SWITCH.y, pulled);
      }
      ctx.restore();
    },

    above(w, ctx, t) {
      const v = w.view;
      this._drawShortcutsAbove(w, ctx, true);
      this._drawIceAbove(w, ctx, t);
      this._warnWater(w);
      this._drawCoreAbove(w, ctx, t);
      this._drawSecretsAbove(w, ctx, t, true);
      if (!v.sees(2850, 620, 820)) return;
      const activeMachinery = !w._has("forge") || this.forgePowerOn;

      ctx.save();
      // 1. Grounded Oblique Hydraulic Stamping Rams (tight z-range & dark warm cast-iron housing)
      for (const [i, pr] of FORGE_PRESSES.entries()) {
        if (!v.sees(pr.x, pr.y, 200)) continue;
        const st = activeMachinery ? pressState(this.t, pr) : { mode: "up", z: 185, warn: 0 };
        const zVis = headHeight(st);
        const x0 = pr.x - pr.w * 0.46, y0 = pr.y - pr.h * 0.46;
        const x1 = pr.x + pr.w * 0.46, y1 = pr.y + pr.h * 0.46;

        ctx.save();
        ctx.globalAlpha *= this.pressAlphas[i];
        ctx.strokeStyle = "#2b2224";
        ctx.lineWidth = 2.6;
        for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
          const topRail = v.point(cx, cy, 134);
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(topRail[0], topRail[1]); ctx.stroke();
        }

        ctx.fillStyle = `rgba(0,0,0,${(0.24 + (1 - st.z / 185) * 0.48).toFixed(2)})`;
        ctx.fillRect(x0 + 4, y0 + 4, pr.w - 8, pr.h - 8);

        const b00 = v.point(x0, y0, zVis), b10 = v.point(x1, y0, zVis), b11 = v.point(x1, y1, zVis), b01 = v.point(x0, y1, zVis);
        const t00 = v.point(x0, y0, zVis + 36), t10 = v.point(x1, y0, zVis + 36), t11 = v.point(x1, y1, zVis + 36), t01 = v.point(x0, y1, zVis + 36);
        const quad = (p1, p2, p3, p4, fill) => {
          ctx.fillStyle = fill;
          ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]); ctx.closePath(); ctx.fill();
        };
        quad(b00, b10, t10, t00, "#191315");
        quad(b01, b11, t11, t01, "#271d1d");
        quad(b00, b01, t01, t00, "#1f1719");
        quad(b10, b11, t11, t10, "#2d2120");
        ctx.strokeStyle = "#08060a"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(b01[0], b01[1]); ctx.lineTo(b11[0], b11[1]); ctx.lineTo(t11[0], t11[1]); ctx.lineTo(t01[0], t01[1]); ctx.closePath(); ctx.stroke();

        const tw = t11[0] - t00[0], th = t11[1] - t00[1];
        ramCap(ctx, t00[0], t00[1], tw, th, st);
        ctx.restore();
      }

      // 2. Soft Warm Smoky Foundry Steam Wisps (zero hard-outlined blue barrel circles)
      for (const sv of FORGE_VENTS) {
        if (!v.sees(sv.x, sv.y, 160)) continue;
        const pwr = ventActive(this.t, sv);
        if (pwr <= 0.05) continue;
        for (let k = 0; k < 4; k++) {
          const rise = ((t * 1.4 + k / 4) % 1);
          const wx = sv.x + Math.sin(t * 3.2 + k * 1.7) * 10;
          const wy = sv.y - rise * 48 + Math.cos(t * 2.8 + k) * 5;
          const rad = (14 + rise * 24) * (0.6 + pwr * 0.4);
          const al = pwr * (1 - rise) * 0.28;
          ctx.save();
          ctx.globalAlpha = al;
          const q = ctx.createRadialGradient(wx, wy, rad * 0.15, wx, wy, rad);
          q.addColorStop(0, "rgba(122, 98, 86, 0.85)");
          q.addColorStop(0.55, "rgba(78, 62, 56, 0.45)");
          q.addColorStop(1, "rgba(48, 36, 34, 0)");
          ctx.fillStyle = q;
          ctx.beginPath(); ctx.ellipse(wx, wy, rad * 1.1, rad * 0.72, 0, 0, TAU); ctx.fill();
          ctx.restore();
        }
      }

      // The mechanic stands above the switch. Keep its instruction below it.
      if (v.sees(FORGE_SWITCH.x, FORGE_SWITCH.y, 140)) {
        const { x, y } = FORGE_SWITCH;
        const pulled = !!w.save.forgeSwitch;
        const label = pulled ? (w._has("forge") ? "熔炉总闸 · 挥刀或按 G 切换" : "熔炉总闸 · 已启动") : w.switchWorks ? "熔炉总闸 · 挥刀或按 G 拉下" : "熔炉总闸 · 先打退守卫";
        nameplate(ctx, w.game, label, x, y + 45, pulled ? "#8effdc" : w.switchWorks ? "#ffe082" : "#9aa6bf", y + 84);
      }
      ctx.restore();
    },

    _drawIceBelow(w, ctx, t) {
      const v = w.view;
      if (!v.sees(700, 680, 920)) return;
      ctx.save();

      // 1. Nocturnal Steel-Teal Ice Sheets with thin dark edges & subtle sheen
      for (const s of ICE_SHEETS) {
        if (!v.sees(s.x + s.w * 0.5, s.y + s.h * 0.5, 340)) continue;
        const grad = ctx.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h);
        grad.addColorStop(0, "rgba(18, 42, 66, 0.66)");
        grad.addColorStop(0.5, "rgba(14, 34, 54, 0.58)");
        grad.addColorStop(1, "rgba(24, 56, 84, 0.66)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 12); ctx.fill();
        ctx.strokeStyle = "#060b16";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = "rgba(116, 188, 224, 0.34)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.save();
        ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 12); ctx.clip();
        ctx.strokeStyle = "rgba(150,214,242,0.08)";
        ctx.lineWidth = 8;
        for (let sx = -s.h; sx < s.w + s.h; sx += 92) {
          ctx.beginPath(); ctx.moveTo(s.x + sx, s.y); ctx.lineTo(s.x + sx - s.h * 0.6, s.y + s.h); ctx.stroke();
        }
        ctx.restore();
      }

      // Temporary frost patches from shattered Cryo Tanks
      for (const c of this.cryoPatches) {
        ctx.fillStyle = `rgba(64, 152, 198, ${(0.16 * Math.min(1, c.life / 2)).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(116, 196, 232, 0.30)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 2. Dynamic Coolant Water Basin (visually cleared past West Garden gate x=240 + darkened water V <= 26%)
      if (v.sees(WATER_BASIN.x + WATER_BASIN.w * 0.5, WATER_BASIN.y + WATER_BASIN.h * 0.5, 280)) {
        const wb = WATER_BASIN, wl = waterLevel(this.t);
        const bx = wb.x + 54, bw = wb.w - 54, by = wb.y, bh = wb.h;
        ctx.fillStyle = "#162230";
        ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
        ctx.strokeStyle = "#060b14";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx - 4, by - 4, bw + 8, bh + 8);
        ctx.fillStyle = "#0a1420";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = "#060c16";
        ctx.fillRect(bx, by, bw, 12);
        if (wl > 0.02) {
          ctx.fillStyle = `rgba(16, 62, 92, ${(0.20 + wl * 0.26).toFixed(2)})`;
          ctx.fillRect(bx + 2, by + 8, bw - 4, bh - 10);
          ctx.strokeStyle = `rgba(116, 178, 212, ${(0.12 + wl * 0.16).toFixed(2)})`;
          ctx.lineWidth = 1.2;
          for (let wy = by + 24; wy < by + bh - 10; wy += 28) {
            ctx.beginPath();
            for (let wx = bx + 12; wx < bx + bw - 12; wx += 36) {
              const s = Math.sin(t * 2.8 + wx * 0.05 + wy) * 5;
              ctx.moveTo(wx, wy + s); ctx.quadraticCurveTo(wx + 12, wy - 6 + s, wx + 24, wy + s);
            }
            ctx.stroke();
          }
        }
        ctx.strokeStyle = "rgba(54, 92, 124, 0.38)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bw, bh);
      }

      // 3. Broken Frozen Bridge Chasm + East Temporary Detour Catwalk + Grapple Anchor!
      if (v.sees(ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y, 260)) {
        const g = ICE_BRIDGE_GAP;
        ctx.fillStyle = "#080e1c";
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = "rgba(125,204,238,0.58)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y); ctx.lineTo(g.x + 40, g.y + 7); ctx.lineTo(g.x + 84, g.y - 4); ctx.lineTo(g.x + g.w, g.y + 3);
        ctx.moveTo(g.x, g.y + g.h); ctx.lineTo(g.x + 44, g.y + g.h - 6); ctx.lineTo(g.x + 90, g.y + g.h + 4); ctx.lineTo(g.x + g.w, g.y + g.h - 2);
        ctx.stroke();
        ctx.fillStyle = "#263648";
        ctx.fillRect(g.x + g.w, g.y - 4, 46, g.h + 8);
        ctx.strokeStyle = "rgba(198,158,76,0.62)";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(g.x + g.w, g.y - 4, 46, g.h + 8);
        ctx.strokeStyle = "rgba(160,196,225,0.22)";
        ctx.lineWidth = 1.2;
        for (let gy = g.y + 4; gy < g.y + g.h; gy += 10) {
          ctx.beginPath(); ctx.moveTo(g.x + g.w + 4, gy); ctx.lineTo(g.x + g.w + 42, gy); ctx.stroke();
        }
        for (const pad of [g.southPad, g.northPad]) {
          ctx.strokeStyle = w.save.grapple ? "#38d9f5" : "rgba(126,198,228,0.36)";
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(pad.x, pad.y, 17, 11, 0, 0, TAU); ctx.stroke();
        }
      }
      ctx.restore();
    },

    _drawIceAbove(w, ctx, t) {
      const v = w.view;
      if (!v.sees(700, 680, 920)) return;
      ctx.save();

      // 1. Oblique 3D Pressurized Cryo Coolant Canisters (unified with Ice silos, zero flat top-down white badges)
      for (const tank of this.cryoTanks) {
        if (!tank.alive || !v.sees(tank.x, tank.y, 120)) continue;
        ctx.fillStyle = "rgba(3,6,14,0.62)";
        ctx.beginPath(); ctx.ellipse(tank.x, tank.y + 4, tank.r + 3, (tank.r + 3) * 0.54, 0, 0, TAU); ctx.fill();
        coolant(ctx, tank.x, tank.y, tank.r);
        if (tank.hitFlash > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.28;
          ctx.drawImage(glow("#4ea8d4"), tank.x - 36, tank.y - 46, 72, 72);
          ctx.restore();
        }
      }

      // 2. Overhead Grapple Crane Hook over Broken Ice Bridge
      if (v.sees(ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y, 240)) {
        const anc = ICE_BRIDGE_GAP.anchor;
        const top = v.point(anc.x, anc.y, 130);
        ctx.strokeStyle = "#d8b058";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(top[0], top[1], 13, 0, TAU); ctx.stroke();
        ctx.fillStyle = "#e6f6ff";
        ctx.beginPath(); ctx.arc(top[0], top[1], 4, 0, TAU); ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.22;
        ctx.drawImage(glow(w.save.grapple ? "#38d9f5" : "#c89e48"), top[0] - 36, top[1] - 36, 72, 72);
        ctx.restore();
        const label = w.save.grapple ? "按 G 荡过断桥" : "桥断了 · 从右边的木板走过去";
        if (Math.hypot(w.game.player.x - top[0], w.game.player.y - top[1]) < BRIDGE_HINT_RANGE)
          w.game.prompts.offer({ kind: "use", text: label, x: top[0], y: top[1] - 27, color: w.save.grapple ? "#8df7ff" : "#d8f2ff" });
      }
      ctx.restore();
    },

    // === V0057 裂渊中枢：四座钥匙能量柱、8 封印旋转王座门、悬浮深渊石碑 ===
    _corePylons() {
      const angles = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
      return KEYS.map((k, i) => ({
        ...k,
        px: THRONE.x + Math.cos(angles[i]) * 246,
        py: THRONE.y + Math.sin(angles[i]) * 246,
        angle: angles[i],
      }));
    },

    _drawCoreBelow(w, ctx, t) {
      const v = w.view;
      if (!v.sees(THRONE.x, THRONE.y, 520)) return;
      const keys = w.save.keys || [];
      const seals = w.save.seals || [];
      const allKeys = keys.length >= 4;
      const unlocked = allKeys && seals.length >= 8;

      ctx.save();
      // 1. Energy conduits from each of the 4 Key Pedestals into the central Throne Seal!
      for (const py of this._corePylons()) {
        const lit = keys.includes(py.id);
        ctx.strokeStyle = lit ? py.color : "rgba(130, 145, 185, 0.22)";
        ctx.lineWidth = lit ? 5 : 2.2;
        ctx.beginPath(); ctx.moveTo(py.px, py.py); ctx.lineTo(THRONE.x, THRONE.y); ctx.stroke();
        if (lit) {
          // Travelling energy pulse packet along conduit toward center!
          const u = (t * 0.9 + py.angle) % 1;
          const ux = py.px + (THRONE.x - py.px) * u, uy = py.py + (THRONE.y - py.py) * u;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(glow(py.color), ux - 28, uy - 28, 56, 56);
          ctx.restore();
        }
      }

      // 2. Central Rotating 8-Seal Throne Lock & Astral Gate Portal
      ctx.translate(THRONE.x, THRONE.y);
      ctx.save();
      ctx.rotate(t * (unlocked ? 0.85 : 0.2));
      const seg = TAU / 8;
      for (let i = 0; i < 8; i++) {
        const active = i < seals.length;
        ctx.strokeStyle = active ? "#f5c451" : "rgba(160, 150, 200, 0.25)";
        ctx.lineWidth = active ? 7 : 3;
        ctx.beginPath();
        ctx.arc(0, 0, 118, i * seg + 0.08, (i + 1) * seg - 0.08);
        ctx.stroke();
      }
      ctx.restore();

      // Inner core gate seal
      if (unlocked || w.boss) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.26 + Math.sin(t * 3.4) * 0.08;
        ctx.drawImage(glow("#c89e48"), -110, -110, 220, 220);
        ctx.restore();
      }
      ctx.strokeStyle = allKeys ? "rgba(220,178,84,0.72)" : "rgba(148,112,224,0.52)";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 10]);
      ctx.beginPath(); ctx.arc(0, 0, 74, t * -0.5, t * -0.5 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    },

    _drawCoreAbove(w, ctx, t) {
      const v = w.view;
      if (!v.sees(THRONE.x, THRONE.y, 580)) return;
      const keys = w.save.keys || [];
      const seals = w.save.seals || [];

      ctx.save();
      // 1. 4 Faceted Dark-Obsidian Abyssal Monolith Shards beyond the Throne rim (sharp angular rock, zero round sausages)
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI * 0.5) + Math.PI * 0.25 + Math.sin(t * 0.35 + i) * 0.03;
        const mx = THRONE.x + Math.cos(a) * 415, my = THRONE.y + Math.sin(a) * 415;
        const bob = Math.sin(t * 1.4 + i * 1.4) * 14;
        const bot = v.point(mx, my, -50 + bob), top = v.point(mx, my, 96 + bob);
        const wShard = 13 * top[2];
        ctx.fillStyle = "#120f20";
        ctx.beginPath();
        ctx.moveTo(top[0], top[1] - 14); ctx.lineTo(top[0] + wShard, top[1] + 6);
        ctx.lineTo(bot[0] + wShard * 0.65, bot[1]); ctx.lineTo(bot[0], bot[1] + 10);
        ctx.lineTo(bot[0] - wShard * 0.65, bot[1]); ctx.lineTo(top[0] - wShard, top[1] + 6);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#1d1832";
        ctx.beginPath();
        ctx.moveTo(top[0], top[1] - 14); ctx.lineTo(top[0] + wShard, top[1] + 6);
        ctx.lineTo(bot[0] + wShard * 0.65, bot[1]); ctx.lineTo(bot[0], bot[1] + 10);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(116,92,174,0.28)";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(top[0], top[1] - 14); ctx.lineTo(bot[0], bot[1] + 10); ctx.stroke();
      }

      // 2. 4 Grounded Oblique 3D Obsidian Key Obelisks on the Throne Rim
      for (const py of this._corePylons()) {
        const lit = keys.includes(py.id);
        ctx.fillStyle = "rgba(3,5,12,0.62)";
        ctx.beginPath(); ctx.ellipse(py.px, py.py + 5, 25, 13, 0, 0, TAU); ctx.fill();
        pylon(ctx, py.px, py.py, lit ? py.color : null);
        if (lit) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.22;
          ctx.drawImage(glow(py.color), py.px - 44, py.py - 84, 88, 88);
          ctx.restore();
        }
        if (!w.boss) nameplate(ctx, w.game, `${py.name} · ${lit ? "已点亮" : "未取得"}`, py.px, py.py - 76, lit ? "#ffffff" : "#9aa8be", py.py + 28);
      }

      // 3. Central Throne Gate Status Pill (when not yet fighting Boss)
      if (!w.boss && !w.save.done && Math.hypot(w.game.player.x - THRONE.x, w.game.player.y - THRONE.y) < 380) {
        const ready = keys.length >= 4 && seals.length >= 8;
        const msg = ready ? "王座封印已解 · 踏入中心迎战星渊巨像" : `裂渊王座 · 钥匙 ${keys.length}/4 · 城外封印 ${seals.length}/8`;
        nameplate(ctx, w.game, msg, THRONE.x, THRONE.y - 136, ready ? "#ffe082" : "#e2d4ff", THRONE.y + 136);
      }
      ctx.restore();
    },

    // === V0059 单向铁门近路逻辑与绘制 ===
    _updateShortcuts(w, dt) {
      const g = w.game, p = g.player;
      const opened = w.save.shortcuts || [];
      this.nearShortcut = null;
      for (const sg of SHORTCUT_GATES) {
        const isOpen = opened.includes(sg.id);
        const cur = this.shortcutAnim[sg.id] ?? (isOpen ? 1 : 0);
        this.shortcutAnim[sg.id] = isOpen ? Math.min(1, cur + dt * 2.6) : 0;
        if (isOpen) continue;
        const mx = (sg.x1 + sg.x2) * 0.5;
        if (Math.hypot(p.x - mx, p.y - sg.y) < 76) {
          this.nearShortcut = sg;
          if (p.slashSwingTimer > 0 && !this._sgHitLock) {
            this._sgHitLock = 0.45;
            this.openShortcut(w, sg);
          }
        }
      }
      if (this._sgHitLock > 0) this._sgHitLock = Math.max(0, this._sgHitLock - dt);
    },

    _drawShortcutsBelow(w, ctx) {
      const v = w.view;
      const opened = w.save.shortcuts || [];
      ctx.save();
      for (const sg of SHORTCUT_GATES) {
        const mx = (sg.x1 + sg.x2) * 0.5;
        if (!v.sees(mx, sg.y, 160)) continue;
        const isOpen = opened.includes(sg.id);
        const latchY = sg.inside === "north" ? sg.y - 36 : sg.y + 36;
        // 五城区统一暗钢滑轨与斜俯视椭圆拉闩（去粉红/黄大光圈）
        ctx.fillStyle = "rgba(10, 14, 24, 0.88)";
        ctx.fillRect(sg.x1 - 2, sg.y - 9, sg.x2 - sg.x1 + 4, 18);
        ctx.strokeStyle = isOpen ? "#4ad9aa" : "#3a4c66";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sg.x1 - 2, sg.y - 9, sg.x2 - sg.x1 + 4, 18);
        ctx.fillStyle = isOpen ? "rgba(74,217,170,0.35)" : "rgba(28,42,60,0.78)";
        ctx.beginPath(); ctx.ellipse(mx, latchY, 15, 9, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = isOpen ? "#4ad9aa" : rgba(sg.color || "#38d9f5", 0.48);
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = isOpen ? "#8effdc" : rgba(sg.color || "#8fd9f2", 0.85);
        ctx.beginPath(); ctx.arc(mx, latchY, 3.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    },

    // 主角南边的铁门离镜头更近，挡在主角前面；北边的画在主角后面
    _drawShortcutsAbove(w, ctx, inFront) {
      const v = w.view, p = w.game.player;
      const opened = w.save.shortcuts || [];
      ctx.save();
      for (const sg of SHORTCUT_GATES) {
        const mx = (sg.x1 + sg.x2) * 0.5;
        if (sg.y > p.y !== inFront || !v.sees(mx, sg.y, 200)) continue;
        ctx.globalAlpha = inFront && p.x > sg.x1 - 20 && p.x < sg.x2 + 20 && sg.y - p.y < 110 ? HIDING_ALPHA : 1;
        const isOpen = opened.includes(sg.id);
        const prog = this.shortcutAnim[sg.id] ?? (isOpen ? 1 : 0);
        const fullW = sg.x2 - sg.x1;
        const barW = fullW * (1 - prog * 0.84);

        // 五城区统一 64 单位人高暗钢防爆铁门（无粉红大光晕）
        const fenceH = 64;
        const bL = v.point(sg.x1, sg.y + 6, 0), tL = v.point(sg.x1, sg.y + 6 - fenceH, 24);
        const bR = v.point(sg.x1 + barW, sg.y + 6, 0), tR = v.point(sg.x1 + barW, sg.y + 6 - fenceH, 24);
        ctx.fillStyle = isOpen ? "rgba(16, 36, 44, 0.72)" : "rgba(14, 18, 28, 0.88)";
        ctx.beginPath();
        ctx.moveTo(bL[0], bL[1]); ctx.lineTo(bR[0], bR[1]); ctx.lineTo(tR[0], tR[1]); ctx.lineTo(tL[0], tL[1]);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#050817"; ctx.lineWidth = 3.0; ctx.stroke();

        const bars = Math.max(4, Math.round(barW / 10));
        for (let k = 0; k <= bars; k++) {
          const bx = sg.x1 + (barW * k) / bars;
          const p0 = v.point(bx, sg.y + 6, 0), p1 = v.point(bx, sg.y + 6 - fenceH - 4, 24);
          ctx.strokeStyle = "#050817"; ctx.lineWidth = 5.0;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
          ctx.strokeStyle = isOpen ? "#3c7a78" : "#44526a"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
        }
        for (const [dy, hz, lw] of [[6, 0, 3.2], [6 - fenceH * 0.5, 12, 2.6], [6 - fenceH, 24, 3.8]]) {
          const hL = v.point(sg.x1, sg.y + dy, hz), hR = v.point(sg.x1 + barW, sg.y + dy, hz);
          ctx.strokeStyle = "#050817"; ctx.lineWidth = lw + 2.4;
          ctx.beginPath(); ctx.moveTo(hL[0], hL[1]); ctx.lineTo(hR[0], hR[1]); ctx.stroke();
          ctx.strokeStyle = isOpen ? "#4ad9aa" : (hz === 24 ? "#3a506b" : "#283950");
          ctx.lineWidth = lw * 0.72;
          ctx.beginPath(); ctx.moveTo(hL[0], hL[1]); ctx.lineTo(hR[0], hR[1]); ctx.stroke();
        }

        // Contextual pill prompt placed cleanly ABOVE the iron gate & hero so bars remain 100% visible!
        if (!isOpen && isReady(w.game, "secrets") && Math.hypot(p.x - mx, p.y - sg.y) < 175) {
          const inside = this.isOnInsideSide(sg, p.y);
          const msg = inside ? "按 G 拉开铁门，以后多一条近路" : "铁门插着 · 绕到另一头才能拉开";
          const topMid = v.point(mx, sg.y, 92);
          w.game.prompts.offer({ kind: "use", text: msg, x: topMid[0], y: topMid[1] + (sg.inside === "north" ? 66 : -44), color: inside ? "#8effdc" : "#ffb3c1" });
        }
      }
      ctx.restore();
    },

    // === V0060 二十处藏起来的东西：可破裂缝墙、屋顶宝箱与岔路藏匣 ===
    _updateSecrets(w, dt) {
      const g = w.game, p = g.player;
      const found = w.save.secrets || [];
      this.nearSecret = null;
      if (!isReady(w.game, "secrets")) return; // 还没轮到：打架时不会莫名其妙捡到
      if (this._secHitLock > 0) this._secHitLock = Math.max(0, this._secHitLock - dt);
      for (const sec of CITY_SECRETS) {
        if (found.includes(sec.id)) continue;
        const d = Math.hypot(p.x - sec.x, p.y - sec.y);
        if (d < 84) {
          this.nearSecret = sec;
          if (sec.kind === "alley" && d < 42) {
            this.claimSecret(w, sec);
            break;
          }
          if (p.slashSwingTimer > 0 && !this._secHitLock) {
            this._secHitLock = 0.38;
            this.claimSecret(w, sec);
            break;
          }
        }
      }
    },

    _drawSecretsBelow(w, ctx, t) {
      const v = w.view, ready = isReady(w.game, "secrets");
      const found = w.save.secrets || [];
      ctx.save();
      for (const sec of CITY_SECRETS) {
        if (!v.sees(sec.x, sec.y, 190)) continue;
        const done = found.includes(sec.id);
        const near = ready && Math.hypot(w.game.player.x - sec.x, w.game.player.y - sec.y) < 165;
        if (sec.kind === "wall") {
          ctx.fillStyle = done ? "rgba(56,66,82,0.42)" : "rgba(32,28,38,0.88)";
          for (const [dx, dy, rw, rh] of [[-12, 10, 9, 6], [8, 14, 10, 6], [-4, -14, 8, 5], [14, -8, 7, 5]]) {
            ctx.fillRect(sec.x + dx, sec.y + dy, rw, rh);
          }
          const wx = sec.wx, wy = sec.wy;
          if (!done) {
            const w0 = 26, h0 = 36;
            const b0 = v.point(wx - w0 * 0.5, wy + 8, 0), b1 = v.point(wx + w0 * 0.5, wy + 8, 0);
            const t0 = v.point(wx - w0 * 0.5, wy + 8 - h0, 26), t1 = v.point(wx + w0 * 0.5, wy + 8 - h0, 26);
            ctx.fillStyle = "#22202d";
            ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(t1[0], t1[1]); ctx.lineTo(t0[0], t0[1]); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = "#4e5268";
            ctx.lineWidth = 1.8;
            ctx.stroke();
            const mx = (b0[0] + b1[0] + t0[0] + t1[0]) * 0.25;
            const my = (b0[1] + b1[1] + t0[1] + t1[1]) * 0.25;
            ctx.strokeStyle = near ? sec.color : "rgba(104,132,162,0.48)";
            ctx.lineWidth = near ? 2.2 : 1.7;
            ctx.beginPath();
            ctx.moveTo(mx - 7, my - 14); ctx.lineTo(mx + 2, my - 4); ctx.lineTo(mx - 4, my + 4); ctx.lineTo(mx + 6, my + 14);
            ctx.moveTo(mx + 2, my - 4); ctx.lineTo(mx + 10, my - 8);
            ctx.stroke();
            if (near) {
              ctx.strokeStyle = "rgba(225,244,255,0.55)";
              ctx.lineWidth = 1.0;
              ctx.stroke();
            }
          } else {
            ctx.fillStyle = "rgba(74,217,170,0.22)";
            ctx.beginPath(); ctx.ellipse(wx, wy, 10, 6, 0, 0, TAU); ctx.fill();
          }
        } else if (sec.kind === "roof") {
          const ang = Math.atan2(sec.ry - sec.y, sec.rx - sec.x);
          ctx.save();
          ctx.translate(sec.x, sec.y);
          // 全城统一斜俯视椭圆暗钢踏板（远离低调，走近才亮主色引导，严守每屏 <=3 亮源）
          ctx.fillStyle = done ? "rgba(18,32,34,0.5)" : "rgba(16,24,38,0.82)";
          ctx.strokeStyle = done ? "rgba(74,217,170,0.3)" : (near ? sec.color : "rgba(72,102,130,0.45)");
          ctx.lineWidth = near ? 1.8 : 1.2;
          ctx.beginPath(); ctx.ellipse(0, 0, 17, 10, 0, 0, TAU); ctx.fill(); ctx.stroke();
          if (!done && near) {
            ctx.rotate(ang);
            ctx.strokeStyle = sec.color; ctx.lineWidth = 2; ctx.lineCap = "round";
            for (let i = 0; i < 2; i++) {
              const k = (t * 1.3 + i / 2) % 1;
              ctx.globalAlpha = Math.sin(k * Math.PI) * 0.78;
              ctx.beginPath(); ctx.moveTo(-6 + k * 14, -5); ctx.lineTo(0 + k * 14, 0); ctx.lineTo(-6 + k * 14, 5); ctx.stroke();
            }
          }
          ctx.restore();
        } else {
          const a = sec.clueAngle ?? 0;
          if (!done && near) {
            ctx.save();
            ctx.translate(sec.x, sec.y);
            ctx.rotate(a);
            ctx.strokeStyle = sec.color;
            ctx.lineWidth = 1.8;
            ctx.lineCap = "round";
            for (let i = 0; i < 3; i++) {
              const ox = -54 + i * 14;
              ctx.globalAlpha = 0.28 + ((Math.sin(t * 5 - i * 1.1) + 1) * 0.18);
              ctx.beginPath(); ctx.moveTo(ox - 6, -8); ctx.lineTo(ox + 4, 0); ctx.lineTo(ox - 6, 8); ctx.stroke();
            }
            ctx.restore();
          }
        }
      }
      ctx.restore();
    },

    // 屋顶的箱子永远在上面；巷子里的藏匣在主角北边就画在身后，被前面的房顶盖住时也先画，不会浮在招牌上
    _drawSecretsAbove(w, ctx, t, inFront) {
      const v = w.view, p = w.game.player, ready = isReady(w.game, "secrets");
      const found = w.save.secrets || [];
      ctx.save();
      for (const sec of CITY_SECRETS) {
        if (!v.sees(sec.x, sec.y, 240) || (sec.kind === "roof" || (sec.y > p.y && !v.underRoof(sec.x, sec.y))) !== inFront) continue;
        const done = found.includes(sec.id);
        const near = ready && Math.hypot(p.x - sec.x, p.y - sec.y) < 165;

        if (sec.kind === "wall") {
          continue;
        } else if (sec.kind === "roof") {
          const top = v.point(sec.rx, sec.ry, sec.rz);
          const pad = v.point(sec.x, sec.y, 4);
          if (!done && near) {
            ctx.strokeStyle = rgba(sec.color || "#38d9f5", 0.45);
            ctx.lineWidth = 1.6;
            ctx.setLineDash([7, 6]);
            ctx.beginPath(); ctx.moveTo(pad[0], pad[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
            ctx.setLineDash([]);
          }
          const cw = 28 * top[2], ch = 20 * top[2];
          ctx.fillStyle = "rgba(0,0,0,0.48)";
          ctx.fillRect(top[0] - cw * 0.52, top[1] - ch * 0.42 + 4, cw * 1.04, ch * 0.96);
          ctx.fillStyle = done ? "#223236" : "#1d2738";
          ctx.strokeStyle = done ? "#4ad9aa" : (near ? sec.color : "#3c506b");
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.roundRect(top[0] - cw * 0.5, top[1] - ch * 0.5, cw, ch, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = done ? "#4ad9aa" : "#324660";
          ctx.fillRect(top[0] - cw * 0.5, top[1] - 2, cw, 3.5);
          ctx.fillStyle = done ? "#0b141a" : ready ? sec.color : "#3c506b";
          ctx.beginPath(); ctx.arc(top[0], top[1], 2.6 * top[2], 0, TAU); ctx.fill();
        } else {
          // Oblique 3D Dark-Steel Relic Footlocker (grounded shadow + front elevation + sloped lid + metal clasp)
          const cw = 30, ch = 15, lidH = 9;
          ctx.fillStyle = "rgba(3,5,12,0.58)";
          ctx.beginPath(); ctx.ellipse(sec.x, sec.y + 5, cw * 0.58, 7, 0, 0, TAU); ctx.fill();
          // Front wall
          ctx.fillStyle = done ? "#17242a" : "#192032";
          ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.roundRect(sec.x - cw * 0.5, sec.y - 6, cw, ch, [1, 1, 3, 3]); ctx.fill(); ctx.stroke();
          // Angled oblique lid
          ctx.fillStyle = done ? "#203238" : "#273147";
          ctx.beginPath();
          ctx.moveTo(sec.x - cw * 0.46, sec.y - 6 - lidH); ctx.lineTo(sec.x + cw * 0.46, sec.y - 6 - lidH);
          ctx.lineTo(sec.x + cw * 0.52, sec.y - 5); ctx.lineTo(sec.x - cw * 0.52, sec.y - 5);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          // Vertical iron straps & central lock clasp
          ctx.fillStyle = "#101624";
          ctx.fillRect(sec.x - cw * 0.34, sec.y - 6 - lidH + 1, 3, ch + lidH - 2);
          ctx.fillRect(sec.x + cw * 0.34 - 3, sec.y - 6 - lidH + 1, 3, ch + lidH - 2);
          ctx.fillStyle = done ? "#3b8a78" : (near ? sec.color : "#5a6b84");
          ctx.fillRect(sec.x - 3, sec.y - 8, 6, 5);
          if (!done && near) {
            const bob = Math.sin(t * 4.2 + sec.x) * 3.5;
            ctx.fillStyle = sec.color;
            ctx.beginPath();
            ctx.moveTo(sec.x, sec.y - 28 + bob); ctx.lineTo(sec.x + 5, sec.y - 22 + bob);
            ctx.lineTo(sec.x, sec.y - 16 + bob); ctx.lineTo(sec.x - 5, sec.y - 22 + bob);
            ctx.closePath(); ctx.fill();
          }
        }

        // Contextual discoverable pill prompt when player stands nearby!
        if (!done && ready && !w.brawl && Math.hypot(p.x - sec.x, p.y - sec.y) < 155) {
          const action = sec.kind === "wall" ? "墙后有宝箱 · 砍开它" : sec.kind === "roof" ? "屋顶有宝箱 · 按 G 爬上去" : "宝箱 · 走过去就开";
          const msg = action;
          const pt = v.point(sec.x, sec.y - 46, 18);
          w.game.prompts.offer({ kind: "use", text: msg, x: pt[0], y: pt[1], color: sec.color });
        }
      }
      ctx.restore();
    },

    // 冷却池开始涨水：站在池边的先提醒一声，和别的提示牌一起排队
    _warnWater(w) {
      const p = w.game.player, wb = WATER_BASIN, c = ((this.t % 24) + 24) % 24;
      const beside = p.x > wb.x - POOL_SIDE && p.x < wb.x + wb.w + POOL_SIDE && p.y > wb.y - POOL_SIDE && p.y < wb.y + wb.h + POOL_SIDE;
      if (c >= 11 && c < 14 && beside) w.game.prompts.offer({ kind: "danger", text: "冷却池涨水了 · 避开深水区", key: "water", x: p.x, y: p.y - 84, color: "#9be8ff", cue: "danger" });
    },
  };
}
