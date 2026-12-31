// 每把兵器通用「收械 / 拔刃 / 初拔首击」系统：
// - 行走脱战自动收械（城内和平探索默认收起武器，行走移速 +8% 更自然轻快）；
// - 按 [R] 键随时主动收械/拔刃（任何帧均可被冲刺/弹反/攻击打断，零卡手）；
// - 收械状态下首次出手触发专属拔刃动画 + 每把兵器独有的「初拔首击」战斗属性加成！
import { remapKey } from "./settings.js";
import { hitGuard } from "./finisher.js";
import { getChainsawState } from "./content/chainsaw.js";
import { getHammerState } from "./content/hammer.js";
import { heaveState } from "./content/greatsword.js";
import { guardOf } from "./content/guard.js";
import { gunsOf } from "./content/pistols.js";
import { whipOf } from "./content/whipsword.js";
import { getAnchorState } from "./content/anchor.js";

export const SHEATHE_KEY = "KeyR";
export const STOWED_SPEED_MULT = 1.08;
export const FIRST_DRAW_COOLDOWN = 3.2;
export const AUTO_SHEATHE_DELAY = 2.4;

// 各把兵器的收械挂点类型、收拔节奏与初拔首击属性定义
export const SHEATHE_SPECS = Object.freeze({
  katana: {
    socket: "hip_scabbard",
    drawSec: 0.17,
    sheatheSec: 0.34,
    firstDrawName: "一闪居合",
    firstDrawColor: "#7ff2ff",
    firstDrawDesc: "拔刀首击范围 +45%、伤害 +35% 必暴突进（与居合无缝联动）",
  },
  daggers: {
    socket: "twin_scabbard",
    drawSec: 0.14,
    sheatheSec: 0.28,
    firstDrawName: "暗影双闪",
    firstDrawColor: "#c084fc",
    firstDrawDesc: "双鞘瞬拔首击必暴伤害 +30%，触发 1.2 秒迅步加速",
  },
  scythe: {
    socket: "back_diagonal",
    drawSec: 0.24,
    sheatheSec: 0.38,
    firstDrawName: "死神初刈",
    firstDrawColor: "#ff3865",
    firstDrawDesc: "背镰离心展开化作 300° 真空拉扯横扫，伤害 +35%、范围 +32%",
  },
  lance: {
    socket: "back_collapse",
    drawSec: 0.21,
    sheatheSec: 0.34,
    firstDrawName: "磁轨破阵",
    firstDrawColor: "#38bdf8",
    firstDrawDesc: "背矛磁轨瞬展贯刺，射程 +38%、伤害 +35% 必暴并强力破甲削韧",
  },
  chakram: {
    socket: "waist_clip",
    drawSec: 0.16,
    sheatheSec: 0.28,
    firstDrawName: "相位初旋",
    firstDrawColor: "#1ed760",
    firstDrawDesc: "腰扣摘轮骤速起旋，伤害 +35%、额外齐射相位光轮并预赋接环增幅",
  },
  gauntlets: {
    socket: "sleeve_cool",
    drawSec: 0.18,
    sheatheSec: 0.28,
    firstDrawName: "点火重轰",
    firstDrawColor: "#fb923c",
    firstDrawDesc: "双拳对撞点火轰出必暴重拳，伤害 +40%、震晕击退并直充 +3 拳劲",
  },
  anchor: {
    socket: "back_diagonal",
    drawSec: 0.26,
    sheatheSec: 0.42,
    firstDrawName: "坠鲸重压",
    firstDrawColor: "#7dd3fc",
    firstDrawDesc: "卸锚过顶借重力重砸，伤害 +45%、范围 +28%、附带寒霜减速与强削韧",
  },
  bow: {
    socket: "back_bow",
    drawSec: 0.18,
    sheatheSec: 0.30,
    firstDrawName: "迅矢初弦",
    firstDrawColor: "#a5f3fc",
    firstDrawDesc: "抽弓第一箭蓄力速度 ×2.0、伤害 +30% 且必定穿透冻结",
  },
  hammer: {
    socket: "back_diagonal",
    drawSec: 0.26,
    sheatheSec: 0.42,
    firstDrawName: "燃炉初锻",
    firstDrawColor: "#ff6b35",
    firstDrawDesc: "摘锤燃炉重砸，伤害 +45%、范围 +25%，直接预叠 2 层锻打印记",
  },
  whipsword: {
    socket: "back_waist",
    drawSec: 0.18,
    sheatheSec: 0.3,
    firstDrawName: "游龙出水",
    firstDrawColor: "#c3ec4f",
    firstDrawDesc: "第一鞭伤害 +30%、范围 +20%，从头到尾都算刀尖",
  },
  flyswords: {
    socket: "back_fan",
    drawSec: 0.16,
    sheatheSec: 0.3,
    firstDrawName: "六星出鞘",
    firstDrawColor: "#9fb4ff",
    firstDrawDesc: "第一把剑伤害加倍，六把剑一起张开，把身边的人推开",
  },
  pistols: {
    socket: "hip_holster",
    drawSec: 0.14,
    sheatheSec: 0.24,
    firstDrawName: "双星出膛",
    firstDrawColor: "#ff8fb0",
    firstDrawDesc: "拔枪就打，第一匣是热弹，每发多疼两成",
  },
  bulwark: {
    socket: "back_diagonal",
    drawSec: 0.28,
    sheatheSec: 0.44,
    firstDrawName: "山门开",
    firstDrawColor: "#8ea6ff",
    firstDrawDesc: "卸盾砸地，伤害 +35%、范围 +30%，防御值当场补满",
  },
  swordshield: {
    socket: "back_diagonal",
    drawSec: 0.2,
    sheatheSec: 0.34,
    firstDrawName: "玉阙开门",
    firstDrawColor: "#5fe0b4",
    firstDrawDesc: "亮盾直刺，伤害 +35%、范围 +25%，防御值当场补满",
  },
  greatsword: {
    socket: "drag",
    drawSec: 0.26,
    sheatheSec: 0.42,
    firstDrawName: "开江第一剑",
    firstDrawColor: "#e2c275",
    firstDrawDesc: "剑从地上抡起来顺势横斩，伤害 +40%、范围 +25%，紧接着的蓄力从一级开始",
  },
  chainsaw: {
    socket: "hip_lock",
    drawSec: 0.20,
    sheatheSec: 0.32,
    firstDrawName: "点火狂锯",
    firstDrawColor: "#ff5a48",
    firstDrawDesc: "拉绳点火瞬间预热至 1.8× 切割倍率，1 秒免耗油并补油 +15%",
  },
});

export function getSheatheSpec(weaponId) {
  return SHEATHE_SPECS[weaponId] || SHEATHE_SPECS.katana;
}

export function getSheatheState(p, startStowed = false) {
  if (!p) return null;
  if (!p.sheathe) {
    p.sheathe = {
      phase: startStowed ? "stowed" : "drawn", // "stowed" | "drawing" | "drawn" | "sheathing"
      stow: startStowed ? 1 : 0,               // 1 = 完全收械入鞘/背挂，0 = 完全拔出在手
      phaseT: 0,                               // 当前过渡已过时间
      phaseDur: 0.2,                           // 当前过渡总时长
      fromAttack: false,                       // 本次拔刃是否直接衔接攻击（拔刀斩）
      peaceTime: startStowed ? AUTO_SHEATHE_DELAY : 0,
      firstDrawReady: startStowed,             // 初拔首击是否已蓄势就绪
      firstDrawGrace: 0,                       // 手动按 R 拔刀后的宽限窗口，允许顺手接初拔首击
      manualHoldT: 0,                          // 手动按 R 拔刀后的保持计时，防止居合自动立刻收回
      firstDrawCd: 0,                          // 初拔内置冷却，防止原地狂按 R+左键刷必暴
      glintTimer: 0,                           // 鞘口/挂扣锁合闪光计时
      bowFirstDraw: false,                     // 冰弦弓抽弓第一箭加成的激活标记
      sawFreeFuelT: 0,                         // 链锯拉绳点火免耗油计时
      lastWeaponId: null,
      triggerCount: 0,
      lastFirstDraw: null,
    };
  }
  return p.sheathe;
}

function anyModalOpen(game) {
  if (window.__STARBLADE_HUB__?.open) return true;
  if (game?.world?.blocksCombatInput) return true;
  if (typeof document !== "undefined") {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return true;
    if (document.querySelector(".overlay:not(.hidden)")) return true;
  }
  return false;
}

export class WeaponSheatheMode {
  constructor(game) {
    this.game = game;
    this._bindEvents();
    this._bindKey();
    if (typeof window !== "undefined") window.__STARBLADE_SHEATHE__ = this;
  }

  _bindKey() {
    if (typeof window === "undefined") return;
    window.addEventListener("keydown", e => {
      if (remapKey(e.code) !== SHEATHE_KEY || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const g = this.game;
      if (!g || g.mode !== "playing" || anyModalOpen(g)) return;
      this.toggleManual();
    });
  }

  _bindEvents() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", ({ player }) => {
      if (!player) return;
      player.sheathe = null;
      // 裂渊城/城外冒险默认和平收械入场；试炼场/靶场/竞技场保持拔刃迎战（完全兼容全部试炼数值回归）
      const startStowed = !!g.world;
      const st = getSheatheState(player, startStowed);
      st.lastWeaponId = g.weapon?.id || "katana";
    });

    g.events.on("before:slash", ({ player, weapon, attack }) => {
      if (!player || !weapon || !attack) return;
      const st = getSheatheState(player, false);
      const wid = weapon.id || "katana";

      // 正在收械或已收械时直接攻击：立刻无缝转入拔刀斩（零卡顿）
      const wasStowedOrGrace = st.phase === "stowed"
        || (st.phase === "sheathing" && st.stow >= 0.45)
        || (st.phase === "drawing" && st.firstDrawReady)
        || st.firstDrawGrace > 0;

      if (st.phase !== "drawn") {
        this._beginDraw(player, wid, true);
      }
      st.peaceTime = 0;

      if (wasStowedOrGrace && st.firstDrawReady && st.firstDrawCd <= 0) {
        this._applyMeleeFirstDraw(player, weapon, attack, st);
      } else {
        st.firstDrawGrace = 0;
      }
    });

    g.events.on("parry", ({ player }) => {
      if (!player) return;
      const st = getSheatheState(player, false);
      st.peaceTime = 0;
      if (st.phase === "stowed" || st.phase === "sheathing") {
        this._beginDraw(player, g.weapon?.id || "katana", false);
      }
    });

    g.events.on("hurt", ({ player }) => {
      const p = player || g.player;
      if (!p) return;
      const st = getSheatheState(p, false);
      st.peaceTime = 0;
      if (st.phase === "sheathing") this._beginDraw(p, g.weapon?.id || "katana", false);
    });

    g.events.on("step", ({ dt = 1 / 60, realDt = 1 / 60 }) => {
      this._step(dt, realDt);
    });

    // 极简战斗内状态提示：仅在收械或初拔就绪时在左下角极克制展示一行小字（符合 docs/ART_DIRECTION.md）
    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || g.mode !== "playing" || !g.player) return;
      const p = g.player;
      const st = p.sheathe;
      if (!st || st.glintTimer <= 0) return;
      const k = Math.min(1, st.glintTimer / 0.28);
      const spec = getSheatheSpec(g.weapon?.id || "katana");
      const face = Math.cos(p.aimAngle || 0) < 0 ? -1 : 1;
      const gx = p.x + face * (spec.socket.includes("scabbard") ? -8 : -10);
      const gy = p.y + (spec.socket.includes("scabbard") ? 4 : -14);
      const r = 16 * Math.sin(k * Math.PI);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.globalAlpha = k;
      ctx.fillStyle = "#fff8dc";
      ctx.beginPath();
      ctx.moveTo(-r, 0); ctx.lineTo(-r * 0.18, -r * 0.18);
      ctx.lineTo(0, -r * 0.85); ctx.lineTo(r * 0.18, -r * 0.18);
      ctx.lineTo(r, 0); ctx.lineTo(r * 0.18, r * 0.18);
      ctx.lineTo(0, r * 0.85); ctx.lineTo(-r * 0.18, r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  toggleManual() {
    const g = this.game, p = g?.player;
    if (!p) return null;
    const wid = g.weapon?.id || "katana";
    const st = getSheatheState(p, false);
    // 冲刺/受击/倒地瞬间允许按 R，不打断保命逻辑
    if (p.dashTimer > 0 || (g.world?.down || 0) > 0) return st;

    if (st.phase === "stowed" || st.phase === "sheathing") {
      // 手动拔刃：保留 1.6s 初拔窗口并短时保持拔刃态，避免太刀居合立刻把刀又塞回鞘里
      this._beginDraw(p, wid, false);
      st.manualHoldT = 1.5;
      if (st.firstDrawReady && st.firstDrawCd <= 0) st.firstDrawGrace = 1.6;
      return st;
    }
    this._beginSheathe(p, wid, true);
    return st;
  }

  _beginSheathe(p, weaponId, manual = false) {
    const g = this.game;
    const st = getSheatheState(p, false);
    const spec = getSheatheSpec(weaponId);
    st.phase = "sheathing";
    st.lastWeaponId = weaponId;
    st.phaseDur = spec.sheatheSec * (manual ? 0.85 : 1.0);
    st.phaseT = st.stow * st.phaseDur;
    st.fromAttack = false;
    st.firstDrawGrace = 0;
    st.bowFirstDraw = false;
    // 停掉拉弓/锯切
    if (p.bowState?.drawing) { p.bowState.drawing = false; p.bowState.drawTime = 0; }
    if (p.chainsawState?.sawing) { p.chainsawState.sawing = false; p.chainsawSawing = false; }
    if (manual) {
      g.audio?.playParryWhiff?.();
      // 太刀按 R 战术纳刀：快速推进居合蓄势，收完即亮金色真·居合窗口
      if (weaponId === "katana" && p.iaijutsu && !p.iaijutsu.ready) {
        p.iaijutsu.idle = Math.max(p.iaijutsu.idle || 0, 0.35);
      }
    }
  }

  _beginDraw(p, weaponId, fromAttack = false) {
    const g = this.game;
    const st = getSheatheState(p, false);
    const spec = getSheatheSpec(weaponId);
    st.phase = "drawing";
    st.lastWeaponId = weaponId;
    // 直接攻击拔刀更干脆利落（快 30%），绝不拖泥带水
    st.phaseDur = spec.drawSec * (fromAttack ? 0.72 : 1.0);
    st.phaseT = (1 - st.stow) * st.phaseDur;
    st.fromAttack = fromAttack;
    st.peaceTime = 0;
    if (!fromAttack) {
      g.audio?.playParryWhiff?.();
      if (weaponId === "gauntlets") {
        g.vfx?.addRing?.(p.x, p.y - 6, 48, "#fb923c", 4, 0.22);
        g.vfx?.spawnSparks?.(p.x, p.y - 6, 10, "#ffd166");
      } else if (weaponId === "lance") {
        g.vfx?.addRing?.(p.x, p.y, 44, "#38bdf8", 3, 0.2);
      } else if (weaponId === "chainsaw") {
        g.vfx?.spawnSparks?.(p.x, p.y, 8, "#ff9f1c");
      }
    }
  }

  // 供冰弦弓拉弦起始 / 链锯按住点火调用：从收械态直接起手时触发各自初拔特性
  onPrimaryHoldStart(weaponId) {
    const g = this.game, p = g?.player;
    if (!p) return false;
    const st = getSheatheState(p, false);
    const wasReady = (st.phase === "stowed" || (st.phase === "sheathing" && st.stow >= 0.45) || st.firstDrawGrace > 0)
      && st.firstDrawReady && st.firstDrawCd <= 0;

    if (st.phase !== "drawn") this._beginDraw(p, weaponId, true);
    st.peaceTime = 0;
    if (!wasReady) return false;

    const spec = getSheatheSpec(weaponId);
    st.firstDrawReady = false;
    st.firstDrawGrace = 0;
    st.firstDrawCd = FIRST_DRAW_COOLDOWN;
    st.triggerCount++;
    st.lastFirstDraw = { weaponId, name: spec.firstDrawName, time: +(g.time || 0).toFixed(3) };

    if (weaponId === "bow") {
      st.bowFirstDraw = true;
      g.vfx?.addRing?.(p.x, p.y, 68, spec.firstDrawColor, 4, 0.26);
      g.vfx?.spawnSparks?.(p.x, p.y, 12, "#fff3b0");
      g.vfx?.addText?.(p.x, p.y - 54, `拔弓 · ${spec.firstDrawName}!`, spec.firstDrawColor, 18, -40, 0.72);
      g.audio?.playParryWhiff?.();
      g.events?.emit?.("weapon:first_draw", { player: p, weaponId, spec });
      return true;
    }

    if (weaponId === "chainsaw") {
      const cs = getChainsawState(p);
      cs.grindTime = Math.max(cs.grindTime || 0, 1.1);
      cs.heatMult = Math.max(cs.heatMult || 1, 1.8);
      cs.fuel = Math.min(cs.maxFuel || 100, (cs.fuel || 0) + 15);
      if (cs.fuel > 0) { cs.outOfFuel = false; p.chainsawBlunt = false; }
      st.sawFreeFuelT = 1.0;
      g.vfx?.addRing?.(p.x, p.y, 82, "#ff9f1c", 6, 0.28);
      g.vfx?.spawnSparks?.(p.x + Math.cos(p.aimAngle || 0) * 24, p.y + Math.sin(p.aimAngle || 0) * 24, 18, "#ffd166", p.aimAngle || 0, 1.1, 160, 380);
      g.vfx?.addShake?.(7, Math.cos(p.aimAngle || 0), Math.sin(p.aimAngle || 0));
      g.vfx?.addText?.(p.x, p.y - 54, `拉绳 · ${spec.firstDrawName}! ×1.8`, "#ffd166", 19, -44, 0.78);
      g.audio?.playExecute?.();
      g.events?.emit?.("weapon:first_draw", { player: p, weaponId, spec });
      return true;
    }
    return false;
  }

  _applyMeleeFirstDraw(p, weapon, attack, st) {
    const g = this.game;
    const wid = weapon.id || "katana";
    // 太刀居合已就绪但闪光窗口已过：交给 katana.js 按普通居合结算，绝不强行恢复 flashTimer 变成必暴
    if (wid === "katana" && p.iaijutsu?.ready && !(p.iaijutsu.flashTimer > 0)) {
      st.firstDrawGrace = 0;
      return;
    }
    const spec = getSheatheSpec(wid);
    st.firstDrawReady = false;
    st.firstDrawGrace = 0;
    st.firstDrawCd = FIRST_DRAW_COOLDOWN;
    st.triggerCount++;
    st.lastFirstDraw = { weaponId: wid, name: spec.firstDrawName, time: +(g.time || 0).toFixed(3) };
    attack.firstDraw = { weaponId: wid, name: spec.firstDrawName };

    const aim = attack.aim ?? p.aimAngle ?? 0;
    const ux = Math.cos(aim), uy = Math.sin(aim);

    if (wid === "katana") {
      // 如果 katana.js 居合尚未就绪（例如按 R 刚收刀或短停拔刀），由通用初拔补足拔刀斩加成；若居合闪光仍在窗口内则交由居合触发真·居合，避免双倍叠加失衡
      if (!p.iaijutsu?.ready) {
        attack.rangeMult *= 1.45;
        attack.damageMult *= 1.35;
        attack.forceCrit = true;
        p.vx += ux * 220; p.vy += uy * 220;
        g.vfx?.addBeam?.(p.x + ux * 16, p.y + uy * 16, p.x + ux * 168, p.y + uy * 168, "#7ff2ff", 10, 0.2);
        g.vfx?.addRing?.(p.x, p.y, 118, "#7ff2ff", 5, 0.26);
        g.vfx?.addShake?.(8, ux, uy);
        g.audio?.playExecute?.();
        g.vfx?.addText?.(p.x, p.y - 58, `拔刀 · ${spec.firstDrawName}!`, "#7ff2ff", 20, -46, 0.78);
      } else if (p.iaijutsu.flashTimer > 0) {
        // 仅在居合闪光仍亮时小幅补足窗口，确保掐准时机的真·居合稳定命中
        p.iaijutsu.flashTimer = Math.max(p.iaijutsu.flashTimer, 0.22);
      }
    } else if (wid === "daggers") {
      attack.damageMult *= 1.30;
      attack.forceCrit = true;
      p.speedBoostTimer = Math.max(p.speedBoostTimer || 0, 1.2);
      p.vx += ux * 180; p.vy += uy * 180;
      g.vfx?.addRing?.(p.x, p.y, 92, "#c084fc", 5, 0.24);
      g.vfx?.spawnSparks?.(p.x + ux * 28, p.y + uy * 28, 16, "#53f2ff", aim, 1.2, 160, 360);
      g.vfx?.addText?.(p.x, p.y - 54, `拔刃 · ${spec.firstDrawName}!`, "#c084fc", 19, -44, 0.76);
      g.audio?.playDash?.(true);
    } else if (wid === "scythe") {
      attack.damageMult *= 1.35;
      attack.rangeMult *= 1.32;
      attack.arcMult = Math.max(attack.arcMult || 1, 5.2 / Math.max(1, weapon.baseArc || 2.75));
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0 || e.knockImmune) continue;
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
        if (d <= 240 && d > 48) { e.vx += (dx / d) * 320; e.vy += (dy / d) * 320; }
      }
      g.vfx?.addRing?.(p.x, p.y, 168, "#ff3865", 7, 0.30);
      g.vfx?.addShake?.(8, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 56, `展镰 · ${spec.firstDrawName}!`, "#ff3865", 20, -46, 0.8);
      g.audio?.playExecute?.();
    } else if (wid === "lance") {
      attack.damageMult *= 1.35;
      attack.rangeMult *= 1.38;
      attack.forceCrit = true;
      p.vx += ux * 210; p.vy += uy * 210;
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= 280) hitGuard(g, e, "heavy");
      }
      g.vfx?.addBeam?.(p.x + ux * 18, p.y + uy * 18, p.x + ux * 310, p.y + uy * 310, "#38bdf8", 16, 0.24);
      g.vfx?.addRing?.(p.x, p.y, 100, "#38bdf8", 5, 0.24);
      g.vfx?.addShake?.(8, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 56, `展矛 · ${spec.firstDrawName}!`, "#38bdf8", 20, -46, 0.78);
      g.audio?.playLaser?.();
    } else if (wid === "chakram") {
      attack.damageMult *= 1.35;
      if (p.chakramMastery) p.chakramMastery.catchEmpowered = true;
      const b = g.bulletPool?.acquire?.();
      if (b) {
        const a2 = aim + 0.22;
        b.x = p.x + Math.cos(a2) * 26; b.y = p.y + Math.sin(a2) * 26;
        b.vx = Math.cos(a2) * 840; b.vy = Math.sin(a2) * 840;
        b.r = 19; b.dmg = Math.round(weapon.baseDmg * 1.1 * (p.dmgMult || 1));
        b.color = "#f5c451"; b.friendly = true; b.gold = false; b.pierce = true;
        b._hitSet?.clear?.(); b.hitSet = b._hitSet || new Set();
        b.life = 1.55; b.angle = a2; b.spin = 0; b.isChakram = true;
        b.outTimer = 0.34; b.returning = false;
        g.bullets.push(b);
      }
      g.vfx?.addRing?.(p.x, p.y, 108, "#1ed760", 5, 0.26);
      g.vfx?.addText?.(p.x, p.y - 54, `摘轮 · ${spec.firstDrawName}!`, "#1ed760", 19, -44, 0.76);
      g.audio?.playSynergy?.();
    } else if (wid === "gauntlets") {
      attack.damageMult *= 1.40;
      attack.forceCrit = true;
      if (!p.gauntletFury) {
        p.gauntletFury = { ki: 0, maxKi: 10, decayTimer: 0, waves: [], detonations: 0, inWaveDmg: false };
      }
      p.gauntletFury.ki = Math.min(p.gauntletFury.maxKi || 10, (p.gauntletFury.ki || 0) + 3);
      p.gauntletFury.decayTimer = 5.0;
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0 || e.knockImmune) continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d <= 155) { e.vx += (dx / d) * 420; e.vy += (dy / d) * 420; e.stunTimer = Math.max(e.stunTimer || 0, 0.65); }
      }
      g.vfx?.addRing?.(p.x, p.y, 155, "#fb923c", 8, 0.30);
      g.vfx?.spawnSparks?.(p.x + ux * 20, p.y + uy * 20, 22, "#ffd166", aim, 1.5, 160, 420);
      g.vfx?.addShake?.(11, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 56, `启拳 · ${spec.firstDrawName}! +3拳劲`, "#ffd166", 20, -46, 0.82);
      g.audio?.playExecute?.();
    } else if (wid === "anchor") {
      attack.damageMult *= 1.45;
      attack.rangeMult *= 1.28;
      const ast = getAnchorState(p);
      ast.stretch = Math.max(ast.stretch || 0, 0.85);
      ast.chainLen = Math.max(ast.chainLen || 1, 1.85);
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= 190) {
          e.chillTimer = Math.max(e.chillTimer || 0, 2.4);
          hitGuard(g, e, "heavy");
        }
      }
      g.vfx?.addRing?.(p.x, p.y, 165, "#7dd3fc", 7, 0.30);
      g.vfx?.addShake?.(10, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 56, `卸锚 · ${spec.firstDrawName}!`, "#7dd3fc", 20, -46, 0.8);
      g.audio?.playWallSlam?.({ style: "anchor", x: p.x, y: p.y });
    } else if (wid === "whipsword") {
      attack.damageMult *= 1.3;
      attack.rangeMult *= 1.2;
      whipOf(p).draw = true;
      g.vfx?.addRing?.(p.x, p.y, 170, "#c3ec4f", 6, 0.28);
      g.vfx?.addText?.(p.x, p.y - 56, `抽刃 · ${spec.firstDrawName}!`, "#f6ffd2", 20, -46, 0.78);
      g.audio?.playWhip?.(true);
    } else if (wid === "flyswords") {
      attack.damageMult *= 2;
      for (const e of g.enemies || []) if (e.hp > 0 && !e.knockImmune && !e.isBoss && Math.hypot(e.x - p.x, e.y - p.y) <= 120 + e.r) { const a = Math.atan2(e.y - p.y, e.x - p.x); e.vx += Math.cos(a) * 420; e.vy += Math.sin(a) * 420; }
      g.vfx?.addRing?.(p.x, p.y, 120, "#9fb4ff", 6, 0.28);
      g.vfx?.addText?.(p.x, p.y - 58, `开阵 · ${spec.firstDrawName}!`, "#eef2ff", 20, -46, 0.78);
      g.audio?.playSwordCall?.(4);
    } else if (wid === "pistols") {
      const guns = gunsOf(p);
      Object.assign(guns, { hot: true, ammo: Math.max(guns.ammo, 1) });
      g.vfx?.addRing?.(p.x, p.y, 84, "#ffd166", 5, 0.24);
      g.vfx?.addText?.(p.x, p.y - 56, `拔枪 · ${spec.firstDrawName}!`, "#ffe9f0", 19, -44, 0.74);
      g.audio?.playGunLoad?.(true);
    } else if (wid === "bulwark") {
      attack.damageMult *= 1.35;
      attack.rangeMult *= 1.30;
      Object.assign(guardOf(p, "bulwark"), { value: 100, held: 0, flash: 0.35 });
      g.vfx?.addRing?.(p.x, p.y, 150, "#8ea6ff", 6, 0.3);
      g.vfx?.addShake?.(10, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 60, `卸盾 · ${spec.firstDrawName}!`, "#e6ecff", 20, -46, 0.8);
      g.audio?.playWallSlam?.({ style: "bulwark", x: p.x, y: p.y });
    } else if (wid === "swordshield") {
      attack.damageMult *= 1.35;
      attack.rangeMult *= 1.25;
      Object.assign(guardOf(p, "swordshield"), { value: 100, held: 0, flash: 0.35 });
      p.vx += ux * 190; p.vy += uy * 190;
      g.vfx?.addRing?.(p.x, p.y, 110, "#5fe0b4", 5, 0.26);
      g.vfx?.addShake?.(6, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 56, `亮盾 · ${spec.firstDrawName}!`, "#dcfff2", 20, -46, 0.78);
      g.audio?.playGuardReady?.();
    } else if (wid === "greatsword") {
      attack.damageMult *= 1.40;
      attack.rangeMult *= 1.25;
      heaveState(p).head = 0.35;
      g.vfx?.addRing?.(p.x, p.y, 150, "#e2c275", 5, 0.28);
      g.vfx?.addShake?.(9, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 58, `起剑 · ${spec.firstDrawName}!`, "#fff1c9", 20, -46, 0.8);
      g.audio?.playWallSlam?.({ style: "greatsword", x: p.x, y: p.y });
    } else if (wid === "hammer") {
      attack.damageMult *= 1.45;
      attack.rangeMult *= 1.25;
      const hst = getHammerState(p);
      let near = null, bd = 210;
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bd) { bd = d; near = e; }
      }
      if (near) {
        hst.forgeTargetId = near.id;
        hst.forgeTarget = near;
        hst.forgeStacks = Math.max(hst.forgeStacks || 0, 1);
        hst.forgeLastHitTime = g.time || 0;
      }
      g.vfx?.addRing?.(p.x, p.y, 175, "#ff6b35", 8, 0.32);
      g.vfx?.spawnSparks?.(p.x + ux * 26, p.y + uy * 26, 20, "#ffd166", aim, 1.6, 150, 400);
      g.vfx?.addShake?.(12, ux, uy);
      g.vfx?.addText?.(p.x, p.y - 58, `摘锤 · ${spec.firstDrawName}!`, "#ffd166", 20, -48, 0.82);
      g.audio?.playExecute?.();
    }

    g.events?.emit?.("weapon:first_draw", { player: p, weaponId: wid, spec, attack });
  }

  _step(dt, realDt) {
    const g = this.game, p = g?.player;
    if (!p || g.mode !== "playing") return;
    const wid = g.weapon?.id || "katana";
    const st = getSheatheState(p, !!g.world);

    // 切换兵器时，若之前是收械状态则平滑保持收械并同步新兵器；若在战斗态则保持拔刃
    if (st.lastWeaponId && st.lastWeaponId !== wid) {
      st.bowFirstDraw = false;
      st.sawFreeFuelT = 0;
      st.firstDrawGrace = 0;
    }
    st.lastWeaponId = wid;

    if (st.firstDrawCd > 0) st.firstDrawCd = Math.max(0, st.firstDrawCd - dt);
    if (st.firstDrawGrace > 0) st.firstDrawGrace = Math.max(0, st.firstDrawGrace - dt);
    if (st.manualHoldT > 0) st.manualHoldT = Math.max(0, st.manualHoldT - dt);
    if (st.glintTimer > 0) st.glintTimer = Math.max(0, st.glintTimer - realDt);
    if (st.sawFreeFuelT > 0) st.sawFreeFuelT = Math.max(0, st.sawFreeFuelT - dt);

    // 任意进攻/拉弓/链锯/弹反动作，立即无缝取消收械
    const activeAction = p.slashSwingTimer > 0 || p.parryActive > 0 || !!this.game.weapon?.isGuarding?.(this.game)
      || !!p.bowState?.drawing || !!p.chainsawState?.sawing || !!p.ult?.stance || p.ult?.phase === "hold"; // 按着大招瞄准的时候，兵器也该在手里
    if (activeAction && (st.phase === "stowed" || st.phase === "sheathing")) {
      this._beginDraw(p, wid, true);
    }

    // 太刀居合就绪自动真·入鞘：仅在非手动刚刚按 R 拔刀保持期内自动归鞘
    if (wid === "katana" && p.iaijutsu?.ready && !activeAction && st.phase === "drawn" && p.dashTimer <= 0 && st.manualHoldT <= 0) {
      this._beginSheathe(p, wid, false);
    }

    // 推进收械/拔刃连续进度 (stow: 0 = 手持，1 = 归鞘/背挂)
    if (st.phase === "sheathing") {
      st.phaseT += dt;
      st.stow = Math.min(1, st.phaseT / Math.max(0.05, st.phaseDur));
      if (st.stow >= 1) {
        st.phase = "stowed";
        st.stow = 1;
        st.glintTimer = 0.28;
        if (st.firstDrawCd <= 0) st.firstDrawReady = true;
        g.audio?.playPickup?.(false);
      }
    } else if (st.phase === "drawing") {
      st.phaseT += dt;
      st.stow = Math.max(0, 1 - st.phaseT / Math.max(0.05, st.phaseDur));
      if (st.stow <= 0) {
        st.phase = "drawn";
        st.stow = 0;
        st.fromAttack = false;
      }
    } else if (st.phase === "stowed") {
      st.stow = 1;
      // 冷却转好后在鞘中自动重新蓄满初拔就绪并闪一下微光
      if (!st.firstDrawReady && st.firstDrawCd <= 0) {
        st.firstDrawReady = true;
        st.glintTimer = 0.24;
      }
    } else {
      st.stow = 0;
    }

    // 城内/城外和平脱战一段时间后自动优雅收械（走路不端着武器僵硬乱晃）
    const enemyNear = (g.enemies || []).some(e => e && e.alert && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 320);
    if (activeAction || enemyNear || p.dashTimer > 0) {
      st.peaceTime = 0;
    } else if (g.world && st.phase === "drawn") {
      st.peaceTime += dt;
      if (st.peaceTime >= AUTO_SHEATHE_DELAY) {
        this._beginSheathe(p, wid, false);
      }
    }

    // 收械行走轻盈感：提供温和 +8% 移速加成，并严格执行地图与柱体碰撞解算（绝不穿墙）
    if (st.phase === "stowed" && p.dashTimer <= 0 && !p.lowSliding) {
      const spd = Math.hypot(p.vx || 0, p.vy || 0);
      if (spd > 30) {
        p.x = Math.max(30, Math.min((g.arenaW || 1440) - 30, p.x + p.vx * (STOWED_SPEED_MULT - 1) * dt));
        p.y = Math.max(30, Math.min((g.arenaH || 860) - 30, p.y + p.vy * (STOWED_SPEED_MULT - 1) * dt));
        g.world?.collide?.(p, p.r);
        for (const pl of g.pillars || []) {
          const pdx = p.x - pl.x, pdy = p.y - pl.y;
          const dist = Math.hypot(pdx, pdy) || 1;
          const minD = pl.r + p.r;
          if (dist < minD) { p.x = pl.x + (pdx / dist) * minD; p.y = pl.y + (pdy / dist) * minD; }
        }
      }
    }
  }

  getDiagnostics() {
    const p = this.game?.player;
    const st = p?.sheathe;
    return st ? { ...st, weaponId: this.game?.weapon?.id || "katana" } : null;
  }
}
