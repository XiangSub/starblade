// V0157 一图三面：每张地图拥有「初到」「事发后」「深夜」三种动态状态——灯光氛围、敌人布置、应急近路、附加悬赏各不相同，再回来绝不重样！
import { createEnemy } from "../enemies.js";
import { glow, rgba } from "./city.js";
import { nameplate } from "./landmark-art.js";
import { isColdSpot } from "./pacing.js";

const TAU = Math.PI * 2;

// 再回水厂时，守在那里的换成霜械舰队。三个一组排：头三种凑在一起就会自动配合（V0130）
const COLD_MIX = {
  aftermath: ["icicle_jelly", "frost_sniper", "frost_rhino", "cryo_sprayer", "frost_hermit", "cryo_sprayer"],
  night: ["snow_wraith", "frost_sniper", "frost_angler", "cryo_pod", "snow_wraith", "snow_wraith"],
};
export const ROOTED = new Set(["frost_angler", "cryo_pod"]); // 这两种守在原地，不巡逻，也不当精英

const WARM_EDGE = 0.26, WARM_BREATH = 0.04; // 「事发后」屏幕边缘暖色的浓度

export const MAP_PHASES = {
  first: {
    id: "first",
    name: "初到",
    title: "初到 · 首次踏足",
    color: "#38f2ff",
    enemyMix: null, // uses map's original patrol roster
    bountyLabel: null,
  },
  aftermath: {
    id: "aftermath",
    name: "事发后",
    title: "事发后 · 异变余波",
    color: "#ff9f43",
    beaconColor: "#ff7a2e",
    enemyMix: ["phantom", "mortar", "assassin", "prism", "coil", "priest"],
    bountyLabel: "事发后回收 · 清理异变核心",
    bountyReward: { shards: 60, stat: "hp", val: 4, text: "永久最大生命 +4 · 星尘 +60✦" },
  },
  night: {
    id: "night",
    name: "深夜",
    title: "深夜 · 暗夜潜行",
    color: "#c084fc",
    beaconColor: "#c084fc",
    enemyMix: ["sniper", "phantom", "duelist", "hound", "skater"],
    bountyLabel: "暗夜悬赏 · 夺取夜明信标",
    bountyReward: { shards: 75, stat: "dmg", val: 1.02, text: "永久斩击伤害 +2% · 星尘 +75✦" },
  },
};

const PAD_REACH = 44; // 离捷径这么近时可以按 G

export class MapPhaseSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.phase = MAP_PHASES.first;
    this.shortcutPads = [];  // phase-specific shortcut warp pads!
    this.padNear = null;
    this.bountyNodes = [];   // phase-specific secondary objective nodes!
    this._padCd = 0;
    this._fireflies = Array.from({ length: 28 }, (_, i) => ({
      u: (i * 0.37) % 1, v: (i * 0.61) % 1, sp: 0.4 + (i % 5) * 0.18, ph: i * 1.9,
    }));
    window.__STARBLADE_PHASES__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (!s.mapVisits || typeof s.mapVisits !== "object") s.mapVisits = {};
    if (!s.lastPhase || typeof s.lastPhase !== "object") s.lastPhase = {};
    if (!s.phaseBounties || typeof s.phaseBounties !== "object") s.phaseBounties = {};
    return s;
  }

  applyOwnedBountyRewards() {
    const s = this._ensureSave();
    const p = this.game?.player;
    if (!p) return;
    for (const key of Object.keys(s.phaseBounties)) {
      if (!s.phaseBounties[key]) continue;
      if (key.endsWith(":aftermath")) p.maxHp += 4;
      else if (key.endsWith(":night")) p.dmgMult *= 1.02;
    }
    p.hp = p.maxHp;
  }

  // Decide map phase on entry: first visit = "first"; revisiting or after clearing area alternates aftermath <-> night (never repeating lastPhase!)
  choosePhase(map) {
    const s = this._ensureSave();
    const id = map.id;
    const visits = (s.mapVisits[id] || 0) + 1;
    s.mapVisits[id] = visits;
    const cleared = id === "city"
      ? (s.done || (s.keys || []).length >= 2)
      : (s.seals || []).includes(id);
    const prev = s.lastPhase[id];

    let nextId = "first";
    // Keep Chapter 1 in its initial rain-night presentation until Chapter 1 finishes
    if ((visits >= 2 || cleared) && !(id === "city" && !s.ch1Done && !s.done)) {
      if (prev === "aftermath") nextId = "night";
      else if (prev === "night") nextId = "aftermath";
      else nextId = cleared ? "aftermath" : "night";
    }
    s.lastPhase[id] = nextId;
    return MAP_PHASES[nextId] || MAP_PHASES.first;
  }

  // Explicitly enter a chosen phase (also callable to switch at shrines or in automated tests!)
  enterMap(map, forcePhaseId = null) {
    this.phase = forcePhaseId && MAP_PHASES[forcePhaseId] ? MAP_PHASES[forcePhaseId] : this.choosePhase(map);
    if (forcePhaseId && MAP_PHASES[forcePhaseId]) {
      this._ensureSave().lastPhase[map.id] = forcePhaseId;
    }
    this.shortcutPads = []; this.padNear = null;
    this.bountyNodes = [];
    this._padCd = 0;

    if (this.phase.id === "first") return;
    this._remixEnemies(map);
    this._buildShortcuts(map);
    this._buildBounties(map);
  }

  _remixEnemies(map) {
    const g = this.game;
    const mix = this.phase.enemyMix;
    if (!mix?.length) return;
    const isNight = this.phase.id === "night";
    // Keep Area Lords & Bosses untouched; remix patrolling street garrison with distinct phase roster & shifted patrol routes!
    const kept = g.enemies.filter(e => e.isBoss || e.isLord || e.squad);
    const remixed = [];
    const patrols = this.adv.spread(map.patrols || []);
    let coldCount = 0;
    for (let i = 0; i < patrols.length; i++) {
      const spec = patrols[i];
      // Reverse & offset patrol legs so enemy placement feels genuinely different on return!
      const sx = isNight ? spec[3] : spec[1];
      const sy = isNight ? spec[4] : spec[2];
      const ex = isNight ? spec[1] : spec[3];
      const ey = isNight ? spec[2] : spec[4];
      if (!map.walkable(sx, sy, 20) || !map.walkable(ex, ey, 20)) continue;
      const cold = isColdSpot(map, sx, sy), coldMix = COLD_MIX[this.phase.id];
      const type = cold && coldMix ? coldMix[coldCount++ % coldMix.length] : mix[(i + (isNight ? 2 : 0)) % mix.length];
      const rooted = ROOTED.has(type);
      const elite = !rooted && (spec[5] || (i % (isNight ? 4 : 5) === 0));
      const t = map.tier(sx, sy) * (isNight ? 1.08 : 1.04);
      const e = createEnemy(type, sx, sy, t * t * (g.difficulty.hpMult || 1) * 1.6, {
        warm: !cold,
        elite,
        speedMult: (g.difficulty.speedMult || 1) * (isNight ? 1.08 : 1.04),
      });
      e.post = [[sx, sy], rooted ? [sx, sy] : [ex, ey]];
      e.leg = 1;
      e.angle = rooted ? 0 : Math.atan2(ey - sy, ex - sx);
      e.spec = rooted ? [type, sx, sy, sx, sy, false] : [type, sx, sy, ex, ey, elite]; // 倒下后按这个重新站岗
      e.phaseTag = this.phase.id;
      remixed.push(e);
    }
    g.enemies = [...kept, ...remixed];
  }

  _buildShortcuts(map) {
    // Build 2-way emergency shortcut pads linking entrance/shrines to far sector or exit gates!
    const shrines = map.shrines || [];
    const gates = map.gates || [];
    if (this.phase.id === "aftermath" && shrines.length >= 1 && gates.length >= 1) {
      const a = shrines[0];
      const far = gates[gates.length - 1] !== a ? gates[gates.length - 1] : shrines[shrines.length - 1];
      if (a && far && Math.hypot(a.x - far.x, a.y - far.y) > 260) {
        const ax = a.x + 92, ay = a.y;
        const bx = far.x - 92, by = far.y;
        const pA = map.walkable(ax, ay, 18) ? { x: ax, y: ay } : { x: a.x, y: a.y };
        const pB = map.walkable(bx, by, 18) ? { x: bx, y: by } : { x: far.x, y: far.y };
        this.shortcutPads.push(
          { x: pA.x, y: pA.y, to: pB, label: "事发后应急捷径", color: "#ff9f43" },
          { x: pB.x, y: pB.y, to: pA, label: "返回入口捷径", color: "#ff9f43" },
        );
      }
    } else if (this.phase.id === "night" && shrines.length >= 2) {
      const a = shrines[0], b = shrines[shrines.length - 1];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 260) {
        const ax = a.x - 92, ay = a.y;
        const bx = b.x + 92, by = b.y;
        const pA = map.walkable(ax, ay, 18) ? { x: ax, y: ay } : { x: a.x, y: a.y };
        const pB = map.walkable(bx, by, 18) ? { x: bx, y: by } : { x: b.x, y: b.y };
        this.shortcutPads.push(
          { x: pA.x, y: pA.y, to: pB, label: "暗夜密道折跃", color: "#c084fc" },
          { x: pB.x, y: pB.y, to: pA, label: "暗夜密道返程", color: "#c084fc" },
        );
      }
    }
  }

  _buildBounties(map) {
    const key = `${map.id}:${this.phase.id}`;
    if (this._ensureSave().phaseBounties[key]) return; // already completed permanently!
    const anchors = [];
    if (map.task?.at?.length) {
      for (const o of map.task.at.slice(0, 2)) anchors.push({ x: o.x, y: o.y });
    } else if (map.shrines?.length >= 2) {
      anchors.push({ x: map.shrines[1].x + 68, y: map.shrines[1].y });
      if (map.shrines[2]) anchors.push({ x: map.shrines[2].x - 68, y: map.shrines[2].y });
    }
    this.bountyNodes = anchors.map((pt, i) => {
      const [x, y] = map.walkable(pt.x, pt.y, 18) ? [pt.x, pt.y] : map.street(pt.x, pt.y);
      return { id: `${key}:${i}`, x, y, done: false };
    });
  }

  get activeBountyText() {
    if (!this.bountyNodes.length) return null;
    const done = this.bountyNodes.filter(n => n.done).length;
    if (done >= this.bountyNodes.length) return null;
    return `${this.phase.bountyLabel} ${done}/${this.bountyNodes.length}`;
  }

  update(dt) {
    if (this.phase.id === "first") return;
    const w = this.adv, g = this.game, p = g.player;
    if (this._padCd > 0) this._padCd = Math.max(0, this._padCd - dt);

    // 1. 捷径就摆在存档点和城门旁，踩到只提示，按 G 才走，跑过去或打架时不会被突然送走
    const canUse = this._padCd <= 0 && !w.hop && w.down <= 0 && !w.travel;
    this.padNear = canUse ? this.shortcutPads.find(pad => Math.hypot(p.x - pad.x, p.y - pad.y) < PAD_REACH) || null : null;

    // 2. Phase secondary bounty nodes (claim by approaching or slashing!)
    if (this.bountyNodes.length && w.down <= 0) {
      let changed = false;
      for (const nd of this.bountyNodes) {
        if (nd.done) continue;
        if (Math.hypot(p.x - nd.x, p.y - nd.y) < 58) {
          nd.done = true;
          changed = true;
          g.audio?.playPickup?.(true);
          g.vfx?.addRing?.(nd.x, nd.y, 130, this.phase.color, 6, 0.4);
          g.vfx?.addText?.(nd.x, nd.y - 36, `${this.phase.name}目标达成!`, this.phase.color, 19, -42, 1.0);
        }
      }
      if (changed && this.bountyNodes.every(n => n.done)) {
        const key = `${w.map.id}:${this.phase.id}`;
        this._ensureSave().phaseBounties[key] = true;
        const rw = this.phase.bountyReward;
        if (rw) {
          if (rw.stat === "hp") { p.maxHp += rw.val; p.hp = Math.min(p.maxHp, p.hp + 30); }
          else if (rw.stat === "dmg") p.dmgMult *= rw.val;
          if (g.meta?.data) { g.meta.data.shards = (g.meta.data.shards || 0) + rw.shards; g.meta.save?.(); }
          g.ui?.showToast?.(`${w.map.name} · ${this.phase.name}悬赏完成!`, rw.text, this.phase.color);
        }
        w._persist();
      }
    }
  }

  usePad() {
    const pad = this.padNear; if (!pad) return false;
    const g = this.game, p = g.player;
    this.padNear = null; this._padCd = 1.6;
    this.adv.hop = { x: p.x, y: p.y, to: { ...pad.to }, t: 0, time: 0.42 };
    g.audio?.playDash?.(true);
    g.vfx?.addRing?.(pad.x, pad.y, 110, pad.color, 6, 0.35);
    return true;
  }

  drawBelow(ctx, t) {
    if (this.phase.id === "first") return;
    const v = this.adv.view;
    ctx.save();

    // 1. Phase Emergency Shortcut Warp Pads
    for (const pad of this.shortcutPads) {
      if (!v.sees(pad.x, pad.y, 160)) continue;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.65 + Math.sin(t * 4.5) * 0.16;
      ctx.drawImage(glow(pad.color), pad.x - 62, pad.y - 62, 124, 124);
      ctx.restore();
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pad.x, pad.y, 26, 0, TAU); ctx.stroke();
      ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.arc(pad.x, pad.y, 17, t * 2, t * 2 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      nameplate(ctx, this.game, pad.label, pad.x, pad.y - 42, "#ffffff", pad.y + 42);
      if (pad === this.padNear) this.game.prompts.offer({ kind: "use", text: "[G] 走捷径", key: "shortcut", x: pad.x, y: pad.y + 46, color: pad.color });
    }

    // 2. Phase Secondary Bounty Objective Beacons
    for (const nd of this.bountyNodes) {
      if (nd.done || !v.sees(nd.x, nd.y, 160)) continue;
      // 悬赏与机关共用坐标。主目标没完成前不再叠一层发光方框和名牌。
      const index = this.adv.map.task?.at.findIndex(o => Math.hypot(o.x - nd.x, o.y - nd.y) < 48) ?? -1;
      if (index >= 0 && !this.adv.save.tasks[this.adv.map.id]?.includes(index)) continue;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.72 + Math.sin(t * 5 + nd.x) * 0.2;
      ctx.drawImage(glow(this.phase.color), nd.x - 64, nd.y - 64, 128, 128);
      ctx.restore();
      ctx.save();
      ctx.translate(nd.x, nd.y);
      ctx.rotate(t * 1.8);
      ctx.strokeStyle = this.phase.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.restore();
      nameplate(ctx, this.game, "可选 · " + this.phase.name + "悬赏", nd.x, nd.y - 34, this.phase.color, nd.y + 34);
    }
    ctx.restore();
  }

  // Soft lighting only. Reuse the radial mask while its opacity or centre changes.
  _vignette(w, h, night) {
    const key = w + "x" + h + (night ? "night" : "warm");
    if (this.vignetteKey === key) return this.vignette;
    const cv = document.createElement("canvas");
    const outer = Math.max(w, h) * (night ? 0.58 : 0.68);
    cv.width = cv.height = 384;
    const c = cv.getContext("2d");
    const inner = Math.min(0.98, (night ? 130 : Math.min(w, h) * 0.5) / outer);
    const q = c.createRadialGradient(192, 192, 192 * inner, 192, 192, 192);
    if (night) {
      q.addColorStop(0, "rgba(18,12,54,0.04)");
      q.addColorStop(0.55, "rgba(12,8,42,0.34)");
      q.addColorStop(1, "rgba(6,4,24,0.68)");
    } else {
      q.addColorStop(0, "rgba(255,110,40,0)");
      q.addColorStop(1, "#b42a12");
    }
    c.fillStyle = q;
    c.fillRect(0, 0, 384, 384);
    this.vignetteKey = key;
    this.vignette = { cv, outer };
    return this.vignette;
  }

  // Distinct screen-space lighting atmosphere per phase (Aftermath warm amber strobes / Midnight deep violet-noir spotlight!)
  drawScreenAtmosphere(ctx, w, h, t) {
    if (this.phase.id === "first" || this.adv.mapOpen) return;
    const g = this.game, p = g.player;
    ctx.save();
    if (this.phase.id === "aftermath") {
      // 只在屏幕边缘留暖色，中间保持霓虹本色；呼吸很慢，不闪
      const { cv, outer } = this._vignette(w, h, false);
      ctx.globalAlpha *= WARM_EDGE + Math.sin(t * 0.9) * WARM_BREATH;
      ctx.drawImage(cv, w / 2 - outer, h / 2 - outer, outer * 2, outer * 2);
    } else if (this.phase.id === "night") {
      // Deep midnight noir wash with luminous spotlight centered on the Ronin hero + drifting glowing night fireflies!
      const sx = w * 0.5 + (p.x - g.camX) * (g.camScale || 1);
      const sy = h * 0.5 + (p.y - g.camY) * (g.camScale || 1);
      const { cv, outer } = this._vignette(w, h, true);
      ctx.drawImage(cv, sx - outer, sy - outer, outer * 2, outer * 2);
      // At the map boundary the player can be well away from the camera centre.
      ctx.fillStyle = "rgba(6,4,24,0.68)";
      const left = Math.max(0, sx - outer), right = Math.min(w, sx + outer);
      if (left > 0) ctx.fillRect(0, 0, left, h);
      if (right < w) ctx.fillRect(right, 0, w - right, h);
      if (sy > outer) ctx.fillRect(left, 0, right - left, sy - outer);
      if (sy + outer < h) ctx.fillRect(left, sy + outer, right - left, h - sy - outer);
      // Drifting cyan-violet night fireflies
      ctx.globalCompositeOperation = "lighter";
      for (const ff of this._fireflies) {
        const fx = ((ff.u * w + Math.sin(t * ff.sp + ff.ph) * 48) % w + w) % w;
        const fy = ((ff.v * h + Math.cos(t * ff.sp * 0.8 + ff.ph) * 34) % h + h) % h;
        ctx.globalAlpha = 0.35 + Math.sin(t * 3.2 + ff.ph) * 0.3;
        ctx.fillStyle = ff.ph % 2 > 1 ? "#c084fc" : "#38f2ff";
        ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }
}
