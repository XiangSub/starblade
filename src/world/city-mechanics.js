import { nameplate } from "./landmark-art.js";
import { ramCap, grate, breaker, coolant, pylon } from "./machine-art.js";
import { fxRandom } from "../rng.js";
// 裂渊城各区专属机关（V0055 熔炉区：冲压机/传送带/蒸汽/熔岩/总闸；后续 V0056 水厂 & V0059 近路铁门均在此扩展）
import { LAVA, THRONE, KEYS } from "./city-data.js";
import { glow, rgba, FONT } from "./city.js";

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
  { x: 2775, y: 445, r: 54, phase: 0.4, period: 5.2 },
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

export const CRYO_TANKS_INIT = [
  { id: "ct1", x: 345, y: 315, r: 22 },
  { id: "ct2", x: 545, y: 325, r: 22 },
  { id: "ct3", x: 565, y: 565, r: 22 },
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
  { id: "sec_c_alley_2", kind: "alley", zone: "core",   name: "王座边缘秘匣",   x: 1995, y: 765,  clueAngle: 0.78,    reward: "dmg",   color: "#38f2ff" },
];

const SECRET_REWARD_META = {
  hp:    { label: "永久最大生命 +6",         apply: (p, freshClaim) => { p.maxHp += 6; p.hp = freshClaim ? Math.min(p.maxHp, p.hp + 25) : p.maxHp; } },
  dmg:   { label: "永久斩击伤害 +3%",        apply: (p) => { p.dmgMult *= 1.03; } },
  crit:  { label: "永久暴击率 +2%",          apply: (p, freshClaim) => { p.critChance = (p.critChance || 0.14) + 0.02; if (freshClaim) p.energy = Math.min(100, (p.energy || 0) + 35); } },
  speed: { label: "永久移速 +2% · 星尘 +45✦", apply: (p, freshClaim, g) => { p.speedMult = (p.speedMult || 1) * 1.02; if (freshClaim && g?.meta?.data) { g.meta.data.shards = (g.meta.data.shards || 0) + 45; g.meta.save?.(); } } },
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
      w.save.secrets = w.save.secrets || [];
      if (w.save.secrets.includes(sec.id)) return false;
      w.save.secrets.push(sec.id);
      const g = w.game, p = g.player;
      const meta = SECRET_REWARD_META[sec.reward];
      meta?.apply(p, true, g);
      w._persist();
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
      g.ui?.showToast?.(`发现秘宝 (${w.save.secrets.length}/20)：${sec.name}`, meta?.label || "已获得永久强化", sec.color);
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
      g.vfx?.addRing?.(tank.x, tank.y, 178, "#9be8ff", 9, 0.42);
      g.vfx?.addRing?.(tank.x, tank.y, 115, "#ffffff", 5, 0.3);
      g.vfx?.spawnSparks?.(tank.x, tank.y, 28, "#9be8ff", null, TAU, 130, 380);
      g.vfx?.addText?.(tank.x, tank.y - 34, "液氮爆裂 · 冰冻!", "#9be8ff", 21, -46, 0.9);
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
      g.vfx?.addRing?.(FORGE_SWITCH.x, FORGE_SWITCH.y, 220, "#ff7a2e", 9, 0.5);
      g.vfx?.spawnSparks?.(FORGE_SWITCH.x, FORGE_SWITCH.y, 26, "#ffd166", null, TAU, 120, 360);

      // Pull Master Switch -> Awaken Forge Area Boss immediately!
      const lord = g.enemies.find(e => e.squad === "forge" && e.isLord && e.hp > 0);
      if (lord) {
        w._raise(lord);
        g.showBanner("熔炉总闸已启动", "熔心监工苏醒!", "击败首领夺取火钥匙与「电磁抓钩」");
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
      this.nearSwitch = inForge && distSw < 92 && w.down <= 0;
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
            if (fxRandom() < 0.32) g.vfx?.spawnSparks?.(p.x, p.y + 8, 1, "#d8f6ff", null, TAU, 25, 70);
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
      this._drawShortcutsAbove(w, ctx);
      this._drawSecretsBelow(w, ctx, t);
      if (!v.sees(2850, 620, 820)) return;
      const activeMachinery = !w._has("forge") || this.forgePowerOn;

      ctx.save();
      // 1. Industrial Conveyor Belts with animated scrolling steel chevrons (slate charcoal bed + restrained amber trim)
      for (const b of FORGE_BELTS) {
        if (!v.sees(b.x + b.w * 0.5, b.y + b.h * 0.5, 260)) continue;
        ctx.fillStyle = "#15121a";
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "#050817";
        ctx.lineWidth = 5;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "rgba(255, 148, 64, 0.72)";
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, b.y, b.w, b.h);

        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        ctx.clip();
        const dir = Math.sign(b.vx || 1);
        const shift = activeMachinery ? ((t * b.vx * 0.55) % 34 + 34) % 34 : 0;
        ctx.strokeStyle = "rgba(255, 174, 82, 0.38)";
        ctx.lineWidth = 2.6;
        for (let x = b.x - 34 + shift; x < b.x + b.w + 34; x += 34) {
          ctx.beginPath();
          ctx.moveTo(x - dir * 10, b.y + 8);
          ctx.lineTo(x + dir * 10, b.y + b.h * 0.5);
          ctx.lineTo(x - dir * 10, b.y + b.h - 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Stamping Press Floor Hazard Pads (diagonal yellow-black industrial stripes + recessed steel anvil)
      for (const pr of FORGE_PRESSES) {
        if (!v.sees(pr.x, pr.y, 140)) continue;
        const st = activeMachinery ? pressState(this.t, pr) : { mode: "up", z: 185, warn: 0 };
        const x0 = pr.x - pr.w * 0.5, y0 = pr.y - pr.h * 0.5;
        // Diagonal warning hazard border
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, y0, pr.w, pr.h); ctx.clip();
        ctx.fillStyle = "#181414";
        ctx.fillRect(x0, y0, pr.w, pr.h);
        ctx.strokeStyle = st.warn > 0 ? "#ffd166" : "rgba(255,168,54,0.58)";
        ctx.lineWidth = 7;
        for (let sx = -pr.h; sx < pr.w + pr.h; sx += 20) {
          ctx.beginPath(); ctx.moveTo(x0 + sx, y0); ctx.lineTo(x0 + sx - pr.h, y0 + pr.h); ctx.stroke();
        }
        // Inner dark steel anvil plate
        ctx.fillStyle = st.warn > 0 ? `rgba(180, 28, 22, ${(0.55 + st.warn * 0.35).toFixed(2)})` : "#241e20";
        ctx.fillRect(x0 + 10, y0 + 10, pr.w - 20, pr.h - 20);
        ctx.strokeStyle = st.warn > 0 ? "#ffffff" : "#64585c";
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 + 10, y0 + 10, pr.w - 20, pr.h - 20);
        ctx.restore();
        ctx.strokeStyle = st.warn > 0 ? "#ffd166" : "#ff7a2e";
        ctx.lineWidth = st.warn > 0 ? 3.5 : 2.2;
        ctx.strokeRect(x0, y0, pr.w, pr.h);
        if (st.warn > 0) {
          const inset = (1 - st.warn) * 32;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.4;
          ctx.strokeRect(x0 + inset, y0 + inset * 0.8, pr.w - inset * 2, pr.h - inset * 1.6);
        }
      }

      // 2.5. V0282 Dual-Layer Differential-Flow Lava Surface (fast deep magma + slower basalt crusts + glowing cracks!)
      window.__STARBLADE_LAVA_SURFACE__?.drawCityFloor?.(ctx, w, t);

      // 3. Steam Vent Floor Grates
      for (const sv of FORGE_VENTS) {
        if (!v.sees(sv.x, sv.y, 120)) continue;
        const pwr = ventActive(this.t, sv);
        grate(ctx, sv.x, sv.y, pwr > 0.2);
      }

      // 4. Forge Master Breaker Console
      if (v.sees(FORGE_SWITCH.x, FORGE_SWITCH.y, 140)) {
        const pulled = !!w.save.forgeSwitch;
        const col = pulled ? "#5ef2c2" : "#ff7a2e";
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.65 + Math.sin(t * 5) * 0.2;
        ctx.drawImage(glow(col), FORGE_SWITCH.x - 76, FORGE_SWITCH.y - 76, 152, 152);
        ctx.restore();
        breaker(ctx, FORGE_SWITCH.x, FORGE_SWITCH.y, pulled);
      }
      ctx.restore();
    },

    above(w, ctx, t) {
      const v = w.view;
      this._drawIceAbove(w, ctx, t);
      this._drawCoreAbove(w, ctx, t);
      this._drawSecretsAbove(w, ctx, t);
      if (!v.sees(2850, 620, 820)) return;
      const activeMachinery = !w._has("forge") || this.forgePowerOn;

      ctx.save();
      // 1. 3D Extruded Overhead Hydraulic Stamping Rams with Corner Guide Pillars!
      for (const pr of FORGE_PRESSES) {
        if (!v.sees(pr.x, pr.y, 200)) continue;
        const st = activeMachinery ? pressState(this.t, pr) : { mode: "up", z: 185, warn: 0 };
        const x0 = pr.x - pr.w * 0.48, y0 = pr.y - pr.h * 0.48;
        const x1 = pr.x + pr.w * 0.48, y1 = pr.y + pr.h * 0.48;

        // 4 vertical steel guide rails anchoring the press cage directly to the floor pad!
        ctx.strokeStyle = "#5b5158";
        ctx.lineWidth = 4;
        for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
          const topRail = v.point(cx, cy, 245);
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(topRail[0], topRail[1]); ctx.stroke();
        }

        // Keep the floor warning and the player visible underneath a raised press.
        ctx.save();
        const p = w.game.player;
        if (Math.abs(p.x - pr.x) < pr.w / 2 + 32 && Math.abs(p.y - pr.y) < pr.h / 2 + 52)
          ctx.globalAlpha *= st.mode === "down" ? 0.65 : 0.35;
        // Dark piston shadow on floor shrinks/darkens as ram drops
        ctx.fillStyle = `rgba(0,0,0,${(0.24 + (1 - st.z / 185) * 0.5).toFixed(2)})`;
        ctx.fillRect(x0 + 4, y0 + 4, pr.w - 8, pr.h - 8);

        // Compute 4 bottom corners (z) & 4 top corners (z + 56) of the heavy hydraulic ram block
        const b00 = v.point(x0, y0, st.z), b10 = v.point(x1, y0, st.z), b11 = v.point(x1, y1, st.z), b01 = v.point(x0, y1, st.z);
        const t00 = v.point(x0, y0, st.z + 56), t10 = v.point(x1, y0, st.z + 56), t11 = v.point(x1, y1, st.z + 56), t01 = v.point(x0, y1, st.z + 56);
        const quad = (p1, p2, p3, p4, fill) => {
          ctx.fillStyle = fill;
          ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]); ctx.closePath(); ctx.fill();
        };
        // Extruded 3D side faces (always connect top head down to bottom ram face!)
        quad(b00, b10, t10, t00, "#241d22");
        quad(b01, b11, t11, t01, "#33282c");
        quad(b00, b01, t01, t00, "#2b2226");
        quad(b10, b11, t11, t10, "#3b2e30");

        // Top armored ram cap with glowing hydraulic core!
        const tw = t11[0] - t00[0], th = t11[1] - t00[1];
        ramCap(ctx, t00[0], t00[1], tw, th, st);
        ctx.restore();
      }

      // 2. Cel-Shaded Comic-Noir High-Pressure Steam Plumes (dark-inked puffs, zero flat raw circles)
      for (const sv of FORGE_VENTS) {
        if (!v.sees(sv.x, sv.y, 160)) continue;
        const pwr = ventActive(this.t, sv);
        if (pwr <= 0.05) continue;
        for (let k = 0; k < 5; k++) {
          const rise = ((t * 1.7 + k / 5) % 1);
          const pt = v.point(sv.x + Math.sin(t * 4.5 + k * 1.5) * 12, sv.y + Math.cos(t * 3.8 + k) * 9, 14 + rise * 130);
          const rad = (15 + rise * 30) * pt[2] * (0.55 + pwr * 0.45);
          const al = pwr * (1 - rise) * 0.68;
          ctx.save();
          ctx.globalAlpha = al;
          ctx.translate(pt[0], pt[1]);
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, TAU);
          ctx.arc(-rad * 0.55, rad * 0.16, rad * 0.62, 0, TAU);
          ctx.arc(rad * 0.52, rad * 0.12, rad * 0.58, 0, TAU);
          ctx.fillStyle = "#c8def0";
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = "#050817";
          ctx.stroke();
          // Cool cel-shadow crescent on lower puff half
          ctx.fillStyle = "rgba(44, 66, 94, 0.55)";
          ctx.beginPath();
          ctx.arc(0, rad * 0.25, rad * 0.72, 0.15, Math.PI - 0.15);
          ctx.fill();
          ctx.restore();
        }
      }

      // The mechanic stands above the switch. Keep its instruction below it.
      if (v.sees(FORGE_SWITCH.x, FORGE_SWITCH.y, 140)) {
        const { x, y } = FORGE_SWITCH;
        const pulled = !!w.save.forgeSwitch;
        const label = pulled ? (w._has("forge") ? "熔炉总闸 · 挥刀或按 G 切换" : "熔炉总闸 · 已启动") : "熔炉总闸 · 挥刀或按 G 拉下";
        nameplate(ctx, w.game, label, x, y + 45, pulled ? "#8effdc" : "#ffe082", y + 84);
      }
      ctx.restore();
    },

    _drawIceBelow(w, ctx, t) {
      const v = w.view;
      if (!v.sees(700, 680, 920)) return;
      ctx.save();

      // 1. Nocturnal Steel-Teal Ice Sheets with bold dark-ink fracture lines & restrained specular streaks
      for (const s of ICE_SHEETS) {
        if (!v.sees(s.x + s.w * 0.5, s.y + s.h * 0.5, 340)) continue;
        const grad = ctx.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h);
        grad.addColorStop(0, "rgba(22, 54, 84, 0.72)");
        grad.addColorStop(0.5, "rgba(16, 40, 66, 0.64)");
        grad.addColorStop(1, "rgba(32, 74, 110, 0.72)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 14); ctx.fill();
        ctx.strokeStyle = "#050817";
        ctx.lineWidth = 4.6;
        ctx.stroke();
        ctx.strokeStyle = "rgba(125, 211, 252, 0.52)";
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // Restrained crystalline specular streaks + dark-ink ice fissures
        ctx.save();
        ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 14); ctx.clip();
        ctx.strokeStyle = "rgba(186,236,255,0.11)";
        ctx.lineWidth = 10;
        for (let sx = -s.h; sx < s.w + s.h; sx += 84) {
          ctx.beginPath(); ctx.moveTo(s.x + sx, s.y); ctx.lineTo(s.x + sx - s.h * 0.6, s.y + s.h); ctx.stroke();
        }
        ctx.restore();
      }

      // Temporary frost patches from shattered Cryo Tanks
      for (const c of this.cryoPatches) {
        ctx.fillStyle = `rgba(155, 232, 255, ${(0.28 * Math.min(1, c.life / 2)).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(220, 248, 255, 0.55)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 2. Dynamic Coolant Water Basin (shows recessed pool frame + animated rising water level!)
      if (v.sees(WATER_BASIN.x + WATER_BASIN.w * 0.5, WATER_BASIN.y + WATER_BASIN.h * 0.5, 280)) {
        const wb = WATER_BASIN, wl = waterLevel(this.t);
        ctx.fillStyle = "#172c3f";
        ctx.fillRect(wb.x, wb.y, wb.w, wb.h);
        ctx.strokeStyle = "#5aa9ff";
        ctx.lineWidth = 2.4;
        ctx.strokeRect(wb.x, wb.y, wb.w, wb.h);
        if (wl > 0.02) {
          ctx.fillStyle = `rgba(42, 168, 226, ${(0.25 + wl * 0.45).toFixed(2)})`;
          ctx.fillRect(wb.x + 2, wb.y + 2, wb.w - 4, wb.h - 4);
          ctx.strokeStyle = `rgba(215, 248, 255, ${(0.35 + wl * 0.45).toFixed(2)})`;
          ctx.lineWidth = 2;
          for (let wy = wb.y + 22; wy < wb.y + wb.h - 10; wy += 28) {
            ctx.beginPath();
            for (let wx = wb.x + 12; wx < wb.x + wb.w - 12; wx += 36) {
              const s = Math.sin(t * 2.8 + wx * 0.05 + wy) * 5;
              ctx.moveTo(wx, wy + s); ctx.quadraticCurveTo(wx + 12, wy - 6 + s, wx + 24, wy + s);
            }
            ctx.stroke();
          }
        }
      }

      // 3. Broken Frozen Bridge Chasm + East Temporary Detour Catwalk + Grapple Anchor!
      if (v.sees(ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y, 260)) {
        const g = ICE_BRIDGE_GAP;
        // Chasm fracture across west 122px of the Ice bridge
        ctx.fillStyle = "#080f22";
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = "#9be8ff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y); ctx.lineTo(g.x + 40, g.y + 7); ctx.lineTo(g.x + 84, g.y - 4); ctx.lineTo(g.x + g.w, g.y + 3);
        ctx.moveTo(g.x, g.y + g.h); ctx.lineTo(g.x + 44, g.y + g.h - 6); ctx.lineTo(g.x + 90, g.y + g.h + 4); ctx.lineTo(g.x + g.w, g.y + g.h - 2);
        ctx.stroke();
        // East temporary steel grating detour catwalk (x: 738..784)
        ctx.fillStyle = "#3a4d62";
        ctx.fillRect(g.x + g.w, g.y - 4, 46, g.h + 8);
        ctx.strokeStyle = "#f5c451";
        ctx.lineWidth = 2.4;
        ctx.strokeRect(g.x + g.w, g.y - 4, 46, g.h + 8);
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 1.6;
        for (let gy = g.y + 4; gy < g.y + g.h; gy += 10) {
          ctx.beginPath(); ctx.moveTo(g.x + g.w + 4, gy); ctx.lineTo(g.x + g.w + 42, gy); ctx.stroke();
        }
        // Grapple anchor pads on both sides
        for (const pad of [g.southPad, g.northPad]) {
          ctx.strokeStyle = w.save.grapple ? "#38f2ff" : "rgba(155,232,255,0.45)";
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(pad.x, pad.y, 18, 0, TAU); ctx.stroke();
        }
      }
      ctx.restore();
    },

    _drawIceAbove(w, ctx, t) {
      const v = w.view;
      if (!v.sees(700, 680, 920)) return;
      ctx.save();

      // 1. 3D Destructible Liquid-Nitrogen Cryo Coolant Tanks!
      for (const tank of this.cryoTanks) {
        if (!tank.alive || !v.sees(tank.x, tank.y, 120)) continue;
        const top = v.point(tank.x, tank.y, 52);
        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.beginPath(); ctx.arc(tank.x, tank.y + 4, tank.r + 3, 0, TAU); ctx.fill();
        // Extruded tank body
        ctx.strokeStyle = "#2b4d68";
        ctx.lineWidth = tank.r * 1.9;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(tank.x, tank.y); ctx.lineTo(top[0], top[1]); ctx.stroke();
        // Glowing cryo glass dome top
        const rTop = tank.r * top[2];
        coolant(ctx, top[0], top[1], rTop);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.22 + Math.sin(t * 4 + tank.x) * 0.08;
        ctx.drawImage(glow("#7be4ff"), top[0] - 46, top[1] - 46, 92, 92);
        ctx.restore();
      }

      // 2. Overhead Grapple Crane Hook over Broken Ice Bridge
      if (v.sees(ICE_BRIDGE_GAP.anchor.x, ICE_BRIDGE_GAP.anchor.y, 240)) {
        const anc = ICE_BRIDGE_GAP.anchor;
        const top = v.point(anc.x, anc.y, 130);
        ctx.strokeStyle = "#f5c451";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(top[0], top[1], 14, 0, TAU); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(top[0], top[1], 5, 0, TAU); ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.65;
        ctx.drawImage(glow(w.save.grapple ? "#38f2ff" : "#f5c451"), top[0] - 48, top[1] - 48, 96, 96);
        ctx.restore();
        const label = w.save.grapple ? "断桥抓钩点 · 按 G / 中键飞渡" : "断桥（可走右侧临时栈桥 · 熔炉首领掉抓钩）";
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
        ctx.globalAlpha = 0.72 + Math.sin(t * 4) * 0.15;
        ctx.drawImage(glow("#f5c451"), -130, -130, 260, 260);
        ctx.restore();
      }
      ctx.strokeStyle = allKeys ? "#f5c451" : "#b58cff";
      ctx.lineWidth = 3.5;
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
      // 1. 4 Floating Abyssal Monolith Spires hovering beyond the circular Throne rim!
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI * 0.5) + Math.PI * 0.25 + Math.sin(t * 0.35 + i) * 0.04;
        const mx = THRONE.x + Math.cos(a) * 415, my = THRONE.y + Math.sin(a) * 415;
        const bob = Math.sin(t * 1.6 + i * 1.4) * 26;
        const bot = v.point(mx, my, -60 + bob), top = v.point(mx, my, 130 + bob);
        ctx.strokeStyle = "#2b244a";
        ctx.lineWidth = 22 * top[2];
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(bot[0], bot[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
        ctx.strokeStyle = "#b58cff";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bot[0], bot[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.55;
        ctx.drawImage(glow("#b58cff"), top[0] - 54, top[1] - 54, 108, 108);
        ctx.restore();
      }

      // 2. 4 Extruded 3D Key Pedestal Pylons on the Throne Rim!
      for (const py of this._corePylons()) {
        const lit = keys.includes(py.id);
        const top = v.point(py.px, py.py, lit ? 104 : 68);
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.beginPath(); ctx.arc(py.px, py.py + 4, 22, 0, TAU); ctx.fill();
        ctx.strokeStyle = lit ? "#2c2848" : "#1a1829";
        ctx.lineWidth = 26;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(py.px, py.py); ctx.lineTo(top[0], top[1]); ctx.stroke();
        pylon(ctx, top[0], top[1], lit ? py.color : "#7d89a4");
        if (lit) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.78;
          ctx.drawImage(glow(py.color), top[0] - 62, top[1] - 62, 124, 124);
          ctx.restore();
        }
        if (!w.boss) nameplate(ctx, w.game, `${py.name} · ${lit ? "已点亮" : "未取得"}`, top[0], top[1] - 34, lit ? "#ffffff" : "#a9b6cc", py.py + 40);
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

    _drawShortcutsBelow(w, ctx, t) {
      const v = w.view;
      const opened = w.save.shortcuts || [];
      ctx.save();
      for (const sg of SHORTCUT_GATES) {
        const mx = (sg.x1 + sg.x2) * 0.5;
        if (!v.sees(mx, sg.y, 160)) continue;
        const isOpen = opened.includes(sg.id);
        const latchY = sg.inside === "north" ? sg.y - 36 : sg.y + 36;
        // Floor track groove & bright latch lever pad on inside side
        ctx.fillStyle = "rgba(10, 14, 24, 0.88)";
        ctx.fillRect(sg.x1 - 2, sg.y - 9, sg.x2 - sg.x1 + 4, 18);
        ctx.strokeStyle = isOpen ? "#5ef2c2" : "#ff6b81";
        ctx.lineWidth = 2.4;
        ctx.strokeRect(sg.x1 - 2, sg.y - 9, sg.x2 - sg.x1 + 4, 18);
        // Glowing inside-only latch pad
        ctx.fillStyle = isOpen ? "rgba(94,242,194,0.5)" : "rgba(255,209,102,0.58)";
        ctx.beginPath(); ctx.arc(mx, latchY, 17, 0, TAU); ctx.fill();
        ctx.strokeStyle = isOpen ? "#5ef2c2" : "#ffd166";
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(mx, latchY, 5.5, 0, TAU); ctx.fill();
        if (!isOpen) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.78 + Math.sin(t * 5) * 0.18;
          ctx.drawImage(glow("#ffd166"), mx - 48, latchY - 48, 96, 96);
          ctx.restore();
        }
      }
      ctx.restore();
    },

    _drawShortcutsAbove(w, ctx) {
      const v = w.view, p = w.game.player;
      const opened = w.save.shortcuts || [];
      ctx.save();
      for (const sg of SHORTCUT_GATES) {
        const mx = (sg.x1 + sg.x2) * 0.5;
        if (!v.sees(mx, sg.y, 200)) continue;
        const isOpen = opened.includes(sg.id);
        const prog = this.shortcutAnim[sg.id] ?? (isOpen ? 1 : 0);
        const fullW = sg.x2 - sg.x1;
        const barW = fullW * (1 - prog * 0.84); // slides retracted into left wall when opened!

        // 3D Heavy Wall-to-Wall Iron Security Gate with dark-ink casings & restrained steel bars
        const fenceH = 34;
        const bL = v.point(sg.x1, sg.y + 6, 0), tL = v.point(sg.x1, sg.y + 6 - fenceH, 24);
        const bR = v.point(sg.x1 + barW, sg.y + 6, 0), tR = v.point(sg.x1 + barW, sg.y + 6 - fenceH, 24);
        ctx.fillStyle = isOpen ? "rgba(16, 36, 44, 0.72)" : "rgba(18, 12, 24, 0.88)";
        ctx.beginPath();
        ctx.moveTo(bL[0], bL[1]); ctx.lineTo(bR[0], bR[1]); ctx.lineTo(tR[0], tR[1]); ctx.lineTo(tL[0], tL[1]);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#050817"; ctx.lineWidth = 3.2; ctx.stroke();

        // Bold wall-to-wall vertical dark-inked steel bars
        const bars = Math.max(4, Math.round(barW / 10));
        for (let k = 0; k <= bars; k++) {
          const bx = sg.x1 + (barW * k) / bars;
          const p0 = v.point(bx, sg.y + 6, 0), p1 = v.point(bx, sg.y + 6 - fenceH - 4, 24);
          ctx.strokeStyle = "#050817"; ctx.lineWidth = 5.2;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
          ctx.strokeStyle = isOpen ? "#3c7a78" : "#4b556e"; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
        }
        // Horizontal dark-inked iron crossbeams with restrained hazard trim
        for (const [dy, hz, lw] of [[6, 0, 3.4], [6 - fenceH * 0.5, 12, 2.8], [6 - fenceH, 24, 4.0]]) {
          const hL = v.point(sg.x1, sg.y + dy, hz), hR = v.point(sg.x1 + barW, sg.y + dy, hz);
          ctx.strokeStyle = "#050817"; ctx.lineWidth = lw + 2.6;
          ctx.beginPath(); ctx.moveTo(hL[0], hL[1]); ctx.lineTo(hR[0], hR[1]); ctx.stroke();
          ctx.strokeStyle = isOpen ? "#5ef2c2" : (hz === 24 ? "#e0a24a" : "#b84562");
          ctx.lineWidth = lw * 0.72;
          ctx.beginPath(); ctx.moveTo(hL[0], hL[1]); ctx.lineTo(hR[0], hR[1]); ctx.stroke();
        }
        if (!isOpen) {
          const midGlow = v.point(mx, sg.y - 10, 14);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.58;
          ctx.drawImage(glow("#ff5a78"), midGlow[0] - 58, midGlow[1] - 58, 116, 116);
          ctx.restore();
        }

        // Contextual pill prompt placed cleanly ABOVE the iron gate & hero so bars remain 100% visible!
        if (!isOpen && Math.hypot(p.x - mx, p.y - sg.y) < 175) {
          const inside = this.isOnInsideSide(sg, p.y);
          const msg = inside ? `${sg.name} · 按 G / 挥刀打开近路` : `${sg.name} · 从另一侧拉闩开启`;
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
      const v = w.view;
      const found = w.save.secrets || [];
      ctx.save();
      for (const sec of CITY_SECRETS) {
        if (!v.sees(sec.x, sec.y, 190)) continue;
        const done = found.includes(sec.id);
        if (sec.kind === "wall") {
          // Scattered rubble, cracked masonry slab & leaking golden energy rays on ground layer (never clips over high building roofs!)
          ctx.fillStyle = done ? "rgba(65,75,95,0.45)" : "rgba(38,32,42,0.88)";
          for (const [dx, dy, rw, rh] of [[-12, 10, 9, 6], [8, 14, 10, 6], [-4, -14, 8, 5], [14, -8, 7, 5]]) {
            ctx.fillRect(sec.x + dx, sec.y + dy, rw, rh);
          }
          const wx = sec.wx, wy = sec.wy;
          if (!done) {
            const w0 = 26, h0 = 36;
            const b0 = v.point(wx - w0 * 0.5, wy + 8, 0), b1 = v.point(wx + w0 * 0.5, wy + 8, 0);
            const t0 = v.point(wx - w0 * 0.5, wy + 8 - h0, 26), t1 = v.point(wx + w0 * 0.5, wy + 8 - h0, 26);
            ctx.fillStyle = "#2b2533";
            ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(t1[0], t1[1]); ctx.lineTo(t0[0], t0[1]); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = "#6c627a";
            ctx.lineWidth = 2.4;
            ctx.stroke();
            const mx = (b0[0] + b1[0] + t0[0] + t1[0]) * 0.25;
            const my = (b0[1] + b1[1] + t0[1] + t1[1]) * 0.25;
            ctx.strokeStyle = "#ffd166";
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(mx - 7, my - 14); ctx.lineTo(mx + 2, my - 4); ctx.lineTo(mx - 4, my + 4); ctx.lineTo(mx + 6, my + 14);
            ctx.moveTo(mx + 2, my - 4); ctx.lineTo(mx + 10, my - 8);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = 0.55 + Math.sin(t * 4.5 + sec.x) * 0.2;
            ctx.drawImage(glow("#ffd166"), mx - 48, my - 48, 96, 96);
            ctx.restore();
          } else {
            ctx.fillStyle = "rgba(94,242,194,0.22)";
            ctx.beginPath(); ctx.arc(wx, wy, 10, 0, TAU); ctx.fill();
          }
        } else if (sec.kind === "roof") {
          // Glowing fire-escape ladder & vault chevron pad on walkable sidewalk pointing to the roof!
          const ang = Math.atan2(sec.ry - sec.y, sec.rx - sec.x);
          ctx.save();
          ctx.translate(sec.x, sec.y);
          ctx.fillStyle = done ? "rgba(18,32,34,0.6)" : "rgba(12,24,42,0.85)";
          ctx.strokeStyle = done ? "rgba(94,242,194,0.4)" : "#ffd166";
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.fill(); ctx.stroke();
          // Animated vault chevrons pointing straight toward the rooftop chest
          ctx.rotate(ang);
          ctx.strokeStyle = done ? "#5ef2c2" : "#38f2ff";
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          for (let i = 0; i < 3; i++) {
            const k = (t * 1.4 + i / 3) % 1;
            ctx.globalAlpha = done ? 0.35 : Math.sin(k * Math.PI);
            ctx.beginPath();
            ctx.moveTo(-10 + k * 24, -8); ctx.lineTo(-2 + k * 24, 0); ctx.lineTo(-10 + k * 24, 8);
            ctx.stroke();
          }
          ctx.restore();
          if (!done) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = 0.55 + Math.sin(t * 4 + sec.y) * 0.16;
            ctx.drawImage(glow("#38f2ff"), sec.x - 48, sec.y - 48, 96, 96);
            ctx.restore();
          }
        } else {
          // Alley secret: glowing painted neon chevron clue decals leading into the alcove!
          const a = sec.clueAngle ?? 0;
          if (!done) {
            ctx.save();
            ctx.translate(sec.x, sec.y);
            ctx.rotate(a);
            ctx.strokeStyle = sec.color;
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            for (let i = 0; i < 3; i++) {
              const ox = -54 + i * 14;
              ctx.globalAlpha = 0.35 + ((Math.sin(t * 5 - i * 1.1) + 1) * 0.32);
              ctx.beginPath(); ctx.moveTo(ox - 6, -8); ctx.lineTo(ox + 4, 0); ctx.lineTo(ox - 6, 8); ctx.stroke();
            }
            ctx.restore();
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = 0.62 + Math.sin(t * 4.2 + sec.x) * 0.18;
            ctx.drawImage(glow(sec.color), sec.x - 50, sec.y - 50, 100, 100);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    },

    _drawSecretsAbove(w, ctx, t) {
      const v = w.view, p = w.game.player;
      const found = w.save.secrets || [];
      ctx.save();
      for (const sec of CITY_SECRETS) {
        if (!v.sees(sec.x, sec.y, 240)) continue;
        const done = found.includes(sec.id);

        if (sec.kind === "wall") {
          continue; // Drawn on ground layer in _drawSecretsBelow so tall roofs never get clipped over by ground wall cracks
        } else if (sec.kind === "roof") {
          // Glowing dashed climb tether from sidewalk pad -> rooftop chest!
          const top = v.point(sec.rx, sec.ry, sec.rz);
          const pad = v.point(sec.x, sec.y, 4);
          if (!done) {
            ctx.strokeStyle = "rgba(255,209,102,0.58)";
            ctx.lineWidth = 2.4;
            ctx.setLineDash([7, 6]);
            ctx.beginPath(); ctx.moveTo(pad[0], pad[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
            ctx.setLineDash([]);
          }
          // 3D Ornate Golden Rooftop Treasure Chest perched right on top of the building roof!
          const cw = 28 * top[2], ch = 20 * top[2];
          ctx.fillStyle = "rgba(0,0,0,0.48)";
          ctx.fillRect(top[0] - cw * 0.52, top[1] - ch * 0.42 + 4, cw * 1.04, ch * 0.96);
          ctx.fillStyle = done ? "#263638" : "#4b2814";
          ctx.strokeStyle = done ? "#5ef2c2" : "#ffd166";
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.roundRect(top[0] - cw * 0.5, top[1] - ch * 0.5, cw, ch, 4); ctx.fill(); ctx.stroke();
          // Chest gold band & glowing gemstone lock
          ctx.fillStyle = done ? "#5ef2c2" : "#ffe066";
          ctx.fillRect(top[0] - cw * 0.5, top[1] - 2, cw, 4);
          ctx.fillStyle = done ? "#0b141a" : "#38f2ff";
          ctx.beginPath(); ctx.arc(top[0], top[1], 4 * top[2], 0, TAU); ctx.fill();
          if (!done) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = 0.72 + Math.sin(t * 4.6 + sec.rx) * 0.2;
            ctx.drawImage(glow("#ffd166"), top[0] - 58, top[1] - 58, 116, 116);
            ctx.restore();
          }
        } else {
          // Alley Relic Coffer (3D glowing chest on ground + floating glint diamond)
          const cw = 26, ch = 18;
          ctx.fillStyle = done ? "#1c2a30" : "#1f1938";
          ctx.strokeStyle = done ? "#5ef2c2" : sec.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.roundRect(sec.x - cw * 0.5, sec.y - ch * 0.5 - 4, cw, ch, 4); ctx.fill(); ctx.stroke();
          if (!done) {
            const bob = Math.sin(t * 4.5 + sec.x) * 4;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.moveTo(sec.x, sec.y - 24 + bob); ctx.lineTo(sec.x + 6, sec.y - 17 + bob);
            ctx.lineTo(sec.x, sec.y - 10 + bob); ctx.lineTo(sec.x - 6, sec.y - 17 + bob);
            ctx.closePath(); ctx.fill();
          }
        }

        // Contextual discoverable pill prompt when player stands nearby!
        if (!done && Math.hypot(p.x - sec.x, p.y - sec.y) < 155) {
          const action = sec.kind === "wall" ? "挥刀破墙" : sec.kind === "roof" ? "按 G 攀爬开箱" : "靠近 / 按 G 拾取";
          const msg = `${sec.name} · ${action}`;
          const pt = v.point(sec.x, sec.y - 46, 18);
          w.game.prompts.offer({ kind: "use", text: msg, x: pt[0], y: pt[1], color: sec.color });
        }
      }
      ctx.restore();
    },

    screen(w, ctx, W, H) {
      const p = w.game.player;
      if (p.x < 1300 && p.y < 1000 && !w.mapOpen && w.down <= 0) {
        const c = ((this.t % 24) + 24) % 24;
        if (c >= 11 && c < 14) {
          ctx.save();
          ctx.textAlign = "center";
          ctx.font = `800 22px ${FONT}`;
          ctx.lineWidth = 5;
          ctx.strokeStyle = "rgba(4,8,18,0.85)";
          ctx.strokeText("冷却池水位上涨 · 避开深水区!", W * 0.5, H * 0.2);
          ctx.fillStyle = "#9be8ff";
          ctx.fillText("冷却池水位上涨 · 避开深水区!", W * 0.5, H * 0.2);
          ctx.restore();
        }
      }
    },
  };
}
