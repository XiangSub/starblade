import { fxRandom } from "../rng.js";
// 裂墙：全城 5 处带裂纹的封锁墙，哪把兵器都打得开。每下裂开一点，四下以内碎；按住左键连斩到末击、弓拉满弦，一下就碎
import { glow, FONT, HIDING_ALPHA } from "./city.js";
import { isReady } from "./pacing.js";
import { StrikeTargets } from "./strike-targets.js";

const TAU = Math.PI * 2;
const WALL_NEAR = 185; // 离裂墙这么近才提示怎么砸
const CRACK = { light: 0.25, heavy: 0.5, gap: 0.15 }; // 一下裂多少；隔这么久才算下一下，链锯和双匕不会一眨眼就磨穿
const HEAVY_CD = 0.45; // 出手比这慢的兵器，每下都算重的
const SHOT_SIZE = 30; // 箭、子弹、飞剑离墙中间这么近算打中
const FULL_DRAW = 0.9; // 弓拉到这么满、双枪和飞剑的收尾那下，一下就碎
const STRUCK_FOR = 0.5;

// 没打碎之前挡路，打碎以后一直开着
export const BREAKABLE_WALLS = [
  { id: "wall_harbor_inn",   name: "雨港旅店碎岩墙", zone: "harbor", dir: "h", x1: 390,  x2: 445,  y: 1914, color: "#ffd166" },
  { id: "wall_harbor_fish",  name: "鱼档横巷裂墙",   zone: "harbor", dir: "v", x: 510,  y1: 1452, y2: 1500, color: "#38f2ff" },
  { id: "wall_harbor_ramen", name: "拉面修刀暗道墙", zone: "harbor", dir: "h", x1: 1110, x2: 1150, y: 1468, color: "#ffd166" },
  { id: "wall_market_tea",   name: "集市烤串碎岩墙", zone: "market", dir: "h", x1: 2415, x2: 2470, y: 2095, color: "#ffb347" },
  { id: "wall_market_plaza", name: "义体街角爆破墙", zone: "market", dir: "h", x1: 2310, x2: 2350, y: 1493, color: "#5ef2c2" },
];

export function wallCenter(w) {
  return w.dir === "h" ? [(w.x1 + w.x2) * 0.5, w.y] : [w.x, (w.y1 + w.y2) * 0.5];
}

export class WallBreaker {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.charge = 0;        // 0..1 hold-to-charge gauge
    this.chargeFlash = 0;   // brief golden flash when fully charged
    this.debris = [];       // flying shattered masonry chunks
    this.wallFlash = {};    // hit-bounce flash per wall id
    this.cracks = {};       // 每面墙裂了多少，0 到 1
    this.nextHit = {};
    this.struckAt = -9;
    const spots = BREAKABLE_WALLS.map(wall => { const [x, y] = wallCenter(wall); return { x, y, r: SHOT_SIZE, wall }; });
    this.targets = new StrikeTargets({ id: "city", task: { get at() { return spots.filter(o => !(adventure.save.brokenWalls || []).includes(o.wall.id)); } } });
    this.sandboxWall = { x: 720, y: 260, w: 96, broken: false, respawn: 0, hitFlash: 0 };
    this._bounceMsgAt = 0;
    this._bindEvents();
    window.__STARBLADE_WALLBREAKER__ = this;
  }

  _bindEvents() {
    const g = this.game;
    g.events.on("before:slash", d => {
      if (!d?.attack || d.weapon?.ranged || d.weapon?.chargePrimary) return; // 弓、枪、飞剑看箭落在哪，不看这一挥
      const charged = this.charge >= 0.42 || (d.attack.isHeavy && g.lmbDown);
      if (d.attack.isHeavy && charged) {
        d.attack.chargedFinisher = true;
        d.attack.damageMult *= 1.38;
        d.attack.rangeMult *= 1.2;
        d.attack.forceCrit = true;
        this.charge = 0;
        this.chargeFlash = 0.28;
        const p = d.player;
        g.audio?.playWallSlam?.();
        g.vfx?.addShake?.(9);
        if (!this.nearWall(p)) return; // 平时打怪也会走到这里，圈和字只在真的能砸墙时出
        g.vfx?.addRing?.(p.x + Math.cos(d.attack.aim) * 44, p.y + Math.sin(d.attack.aim) * 44, 145, "#ffd166", 7, 0.32);
        g.vfx?.spawnSparks?.(p.x + Math.cos(d.attack.aim) * 44, p.y + Math.sin(d.attack.aim) * 44, 22, "#ffd166", d.attack.aim, 1.4, 140, 380);
        g.vfx?.addText?.(p.x, p.y - 46, "破墙重击!", "#ffd166", 20, -48, 0.78);
      }
    });

    g.events.on("slash", d => {
      if (!d?.attack) return;
      if (this.adv.active && this.adv.map.id === "city") {
        if (!d.weapon?.ranged && !d.weapon?.chargePrimary) this._checkCityWallHit(d.player, d.attack, d.radius || 120);
      } else if (g.sandbox && !this.adv.active) {
        this._checkSandboxWallHit(d.player, d.attack, d.radius || 120);
      }
    });

    g.events.on("step", d => {
      if (!this.adv.active && g.sandbox) this.updateSandbox(d.dt);
    });

    g.events.on("draw", d => {
      if (!this.adv.active && g.sandbox && !d.isBloom) this.drawSandbox(d.ctx, g.time);
    });
  }

  // Trigger a charged heavy finisher cleanly (used by release or tests!)
  unleashChargedFinisher() {
    const g = this.game, p = g.player;
    const comboLen = g.weapon?.comboLen || 3;
    p.comboStep = comboLen - 1;
    p.comboReset = 0.68;
    p.slashCd = 0;
    this.charge = 1;
    return g._trySlash();
  }

  isWallClosed(w, x, y, r) {
    const broken = w?.save?.brokenWalls || [];
    for (const bw of BREAKABLE_WALLS) {
      if (broken.includes(bw.id)) continue;
      if (bw.dir === "h") {
        if (x >= bw.x1 - r && x <= bw.x2 + r && Math.abs(y - bw.y) < 16 + r) return true;
      } else {
        if (y >= bw.y1 - r && y <= bw.y2 + r && Math.abs(x - bw.x) < 16 + r) return true;
      }
    }
    return false;
  }

  _checkCityWallHit(p, attack, radius) {
    const w = this.adv;
    const broken = w.save.brokenWalls || [];
    const reach = radius + 48;
    for (const bw of BREAKABLE_WALLS) {
      if (broken.includes(bw.id)) continue;
      const [cx, cy] = wallCenter(bw);
      const d = Math.hypot(cx - p.x, cy - p.y);
      if (d > reach) continue;
      // Verify player is roughly facing the wall (or very close)
      const ang = Math.atan2(cy - p.y, cx - p.x);
      const diff = Math.abs(Math.atan2(Math.sin(ang - attack.aim), Math.cos(ang - attack.aim)));
      if (d > 58 && diff > 1.35) continue;

      this._crack(bw, attack.chargedFinisher ? 1 : attack.isHeavy || (this.game.weapon?.cd || 0) >= HEAVY_CD ? CRACK.heavy : CRACK.light, ang);
    }
  }

  get justStruck() { return this.game.time - this.struckAt < STRUCK_FOR; }

  // 墙挨了一下。amount 到 1 就碎
  _crack(bw, amount, from) {
    const g = this.game, now = g.time;
    if (amount < 1 && now < (this.nextHit[bw.id] || 0)) return;
    this.nextHit[bw.id] = now + CRACK.gap; this.struckAt = now;
    const total = (this.cracks[bw.id] || 0) + amount, [cx, cy] = wallCenter(bw);
    this.cracks = { ...this.cracks, [bw.id]: Math.min(1, total) };
    if (total > 0.99) { this.shatterWall(bw); return; }
    this.wallFlash[bw.id] = 0.22;
    g.audio?.playWallSlam?.();
    g.vfx?.addShake?.(3);
    g.vfx?.spawnSparks?.(cx, cy, 8, "#ffd166", from + Math.PI, 1.4, 80, 180);
    this._spawnDebris(cx, cy, bw.color, 4);
    if (now <= this._bounceMsgAt) return;
    this._bounceMsgAt = now + 1.5;
    g.vfx?.addText?.(cx, cy - 42, "裂开了，再来!", "#ffd166", 16, -34, 1.15);
  }

  // 箭、子弹、飞剑和链锯打中的墙
  _checkContacts() {
    if (this.adv.map.id !== "city") return;
    for (const { wall, x, y } of this.targets.hits) if (wall) this._crack(wall, this.targets.power >= FULL_DRAW ? 1 : CRACK.light, Math.atan2(y - this.game.player.y, x - this.game.player.x));
  }

  shatterWall(bw) {
    const w = this.adv, g = this.game;
    if ((w.save.brokenWalls || []).includes(bw.id)) return false;
    w.earn(30, save => { save.brokenWalls = [...(save.brokenWalls || []), bw.id]; });
    this.cracks = { ...this.cracks, [bw.id]: 0 };
    const [cx, cy] = wallCenter(bw);
    this._spawnDebris(cx, cy, bw.color);
    g.hitstop = Math.max(g.hitstop || 0, 0.075);
    g.audio?.playShieldBreak?.();
    g.audio?.playWallSlam?.();
    g.vfx?.addShake?.(13);
    g.vfx?.addRing?.(cx, cy, 160, bw.color, 9, 0.45);
    g.vfx?.addRing?.(cx, cy, 105, "#ffffff", 5, 0.3);
    g.vfx?.spawnSparks?.(cx, cy, 32, "#ffd166", null, TAU, 120, 360);
    g.vfx?.addText?.(cx, cy - 44, `${bw.name}击碎! 新路开启 +30✦`, "#5ef2c2", 21, -46, 1.35);
    g.ui?.showToast?.(`破墙开辟新路：${bw.name}`, "永久打通捷径并获得 +30 ✦ 星尘", "#5ef2c2");
    return true;
  }

  _checkSandboxWallHit(p, attack, radius) {
    const sw = this.sandboxWall;
    if (sw.broken) return;
    const d = Math.hypot(sw.x - p.x, sw.y - p.y);
    if (d > radius + 54) return;
    if (attack.chargedFinisher) {
      sw.broken = true;
      sw.respawn = 3.2;
      this._spawnDebris(sw.x, sw.y, "#ffd166");
      this.game.audio?.playShieldBreak?.();
      this.game.vfx?.addShake?.(10);
      this.game.vfx?.addRing?.(sw.x, sw.y, 140, "#ffd166", 7, 0.4);
      this.game.vfx?.addText?.(sw.x, sw.y - 36, "靶场裂墙粉碎!", "#5ef2c2", 19, -42, 1.1);
    } else {
      sw.hitFlash = 0.2;
      this.game.audio?.playParryWhiff?.();
      this.game.vfx?.addText?.(sw.x, sw.y - 36, "长按左键打出蓄力末击破墙!", "#ffd166", 15, -30, 0.9);
    }
  }

  _spawnDebris(cx, cy, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + (fxRandom() - 0.5) * 0.4;
      const spd = 110 + fxRandom() * 210;
      this.debris.push({
        x: cx + (fxRandom() - 0.5) * 18,
        y: cy + (fxRandom() - 0.5) * 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 5 + fxRandom() * 7,
        rot: fxRandom() * TAU,
        vr: (fxRandom() - 0.5) * 12,
        life: 0.65 + fxRandom() * 0.35,
        maxLife: 1.0,
        color: i % 3 === 0 ? color : "#52586c",
      });
    }
  }

  _tickCommon(dt) {
    const g = this.game;
    if (g.lmbDown) {
      this.charge = Math.min(1, this.charge + dt / 0.36);
    } else {
      this.charge = Math.max(0, this.charge - dt * 2.4);
    }
    if (this.chargeFlash > 0) this.chargeFlash = Math.max(0, this.chargeFlash - dt);
    for (const k of Object.keys(this.wallFlash)) {
      if (this.wallFlash[k] > 0) this.wallFlash[k] = Math.max(0, this.wallFlash[k] - dt);
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= Math.exp(-3.6 * dt); d.vy *= Math.exp(-3.6 * dt);
      d.rot += d.vr * dt;
      if (d.life <= 0) this.debris.splice(i, 1);
    }
  }

  update(dt) {
    this._tickCommon(dt);
    this._checkContacts();
  }

  // 旁边有没有还没砸开的裂墙
  nearWall(p) {
    if (!this.adv.active) return !!this.game.sandbox;
    if (this.adv.map.id !== "city") return false;
    const broken = this.adv.save.brokenWalls || [];
    return BREAKABLE_WALLS.some(bw => { const [x, y] = wallCenter(bw); return !broken.includes(bw.id) && Math.hypot(p.x - x, p.y - y) < WALL_NEAR; });
  }

  updateSandbox(dt) {
    this._tickCommon(dt);
    const sw = this.sandboxWall;
    if (sw.hitFlash > 0) sw.hitFlash = Math.max(0, sw.hitFlash - dt);
    if (sw.broken) {
      sw.respawn -= dt;
      if (sw.respawn <= 0) sw.broken = false;
    }
  }

  drawBelow(ctx, t) {
    if (this.adv.map.id !== "city") return;
    const v = this.adv.view, broken = this.adv.save.brokenWalls || [];
    ctx.save();
    for (const bw of BREAKABLE_WALLS) {
      const [cx, cy] = wallCenter(bw);
      if (!v.sees(cx, cy, 180)) continue;
      const isBroken = broken.includes(bw.id);
      if (isBroken) {
        // Rubble footprints along opened new corridor!
        ctx.fillStyle = "rgba(95, 106, 128, 0.42)";
        for (const [dx, dy, rw, rh] of [[-18, -8, 10, 7], [14, 10, 11, 6], [-10, 14, 9, 6], [18, -12, 8, 6]]) {
          ctx.fillRect(cx + dx, cy + dy, rw, rh);
        }
      } else {
        // Keep distant masonry subdued until the player can use the side tools.
        if (!isReady(this.game, "sideTools") || Math.hypot(this.game.player.x - cx, this.game.player.y - cy) >= WALL_NEAR) continue;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.24 + Math.sin(t * 4.5 + cx) * 0.08;
        ctx.drawImage(glow(bw.color), cx - 44, cy - 44, 88, 88);
        ctx.restore();
        ctx.strokeStyle = "rgba(255, 209, 102, 0.52)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy + 14); ctx.lineTo(cx - 4, cy + 6); ctx.lineTo(cx + 12, cy + 16);
        ctx.moveTo(cx - 12, cy - 14); ctx.lineTo(cx + 2, cy - 6); ctx.lineTo(cx + 16, cy - 12);
        ctx.stroke();
      }
    }
    ctx.restore();
    this._drawWalls(ctx, false);
  }

  // 站在主角南边的墙离镜头更近，画在主角前面；北边的画在后面，人才不会被身后的墙盖住
  _drawWalls(ctx, inFront) {
    const p = this.game.player, v = this.adv.view, broken = this.adv.save.brokenWalls || [];
    if (this.adv.map.id !== "city") return;
    for (const bw of BREAKABLE_WALLS) {
      const [cx, cy] = wallCenter(bw), foot = bw.dir === "h" ? bw.y : bw.y2;
      if (foot > p.y !== inFront || broken.includes(bw.id) || !v.sees(cx, cy, 220)) continue;
      const half = bw.dir === "h" ? (bw.x2 - bw.x1) / 2 : 13, hidesHero = inFront && Math.abs(p.x - cx) < half + 20 && foot - p.y < 90;
      ctx.save(); if (hidesHero) ctx.globalAlpha *= HIDING_ALPHA;
      this._drawWall(ctx, bw, cx, cy);
      ctx.restore();
    }
  }

  _drawWall(ctx, bw, cx, cy) {
    const p = this.game.player, v = this.adv.view;
    const flash = (this.wallFlash[bw.id] || 0) > 0;
    const nearby = isReady(this.game, "sideTools") && Math.hypot(p.x - cx, p.y - cy) < 185;
    const wallH = 38;

    // Draw explicit 3D wall block spanning wall-to-wall across the alley!
    const xA = bw.dir === "h" ? bw.x1 : bw.x - 13;
    const xB = bw.dir === "h" ? bw.x2 : bw.x + 13;
    const yA = bw.dir === "h" ? bw.y - 12 : bw.y1;
    const yB = bw.dir === "h" ? bw.y + 12 : bw.y2;

    // Front vertical face (yB -> yB - wallH) so silhouette pops unmistakably even directly overhead!
    const bL = v.point(xA, yB, 0), bR = v.point(xB, yB, 0);
    const tL = v.point(xA, yB - wallH, 26), tR = v.point(xB, yB - wallH, 26);
    const topBL = v.point(xA, yA - wallH, 26), topBR = v.point(xB, yA - wallH, 26);

    // Masonry side/front face (quiet dark industrial masonry when idle; illuminates only when nearby/flashing)
    ctx.fillStyle = flash ? "#5a432a" : "#181e2c";
    ctx.beginPath();
    ctx.moveTo(bL[0], bL[1]); ctx.lineTo(bR[0], bR[1]); ctx.lineTo(tR[0], tR[1]); ctx.lineTo(tL[0], tL[1]);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = nearby || flash ? "#58627a" : "#070b14";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Top concrete cap
    ctx.fillStyle = flash ? "#725838" : "#222a3c";
    ctx.beginPath();
    ctx.moveTo(tL[0], tL[1]); ctx.lineTo(tR[0], tR[1]); ctx.lineTo(topBR[0], topBR[1]); ctx.lineTo(topBL[0], topBL[1]);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = nearby || flash ? bw.color : "#323d52";
    ctx.lineWidth = nearby || flash ? 1.6 : 1.0;
    ctx.stroke();
    const fx = (bL[0] + bR[0] + tL[0] + tR[0]) * 0.25;
    const fy = (bL[1] + bR[1] + tL[1] + tR[1]) * 0.25;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.strokeStyle = flash ? "#fff3b5" : nearby ? bw.color : "rgba(86,104,130,0.42)";
    ctx.lineWidth = nearby || flash ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.moveTo(4, -16); ctx.lineTo(-4, -4); ctx.lineTo(3, -2); ctx.lineTo(-5, 16);
    ctx.moveTo(0, 5); ctx.lineTo(8, 1); ctx.lineTo(12, 5);
    const crack = this.cracks[bw.id] || 0; // 打一下多裂开几道
    if (crack > 0) { ctx.moveTo(-4, -4); ctx.lineTo(-13, -8); ctx.lineTo(-19, -2); ctx.moveTo(-5, 16); ctx.lineTo(-14, 11); }
    if (crack >= 0.5) { ctx.moveTo(3, -2); ctx.lineTo(13, -9); ctx.lineTo(21, -7); ctx.moveTo(12, 5); ctx.lineTo(20, 12); }
    if (crack >= 0.75) { ctx.moveTo(-13, -8); ctx.lineTo(-17, -16); ctx.moveTo(-14, 11); ctx.lineTo(-23, 14); ctx.moveTo(4, -16); ctx.lineTo(12, -17); }
    ctx.stroke();
    ctx.restore();

    // Contextual pill prompt placed cleanly away from the wall face!
    if (nearby) {
      const msg = `${bw.name} · 打几下就碎`;
      this.game.prompts.offer({ kind: "use", text: msg, x: fx, y: p.y < cy ? bL[1] + 33 : tL[1] - 21, color: "#ffe699" });
    }
  }

  drawAbove(ctx, t) {
    const p = this.game.player;
    ctx.save();

    // 1. 蓄力圈：只在裂墙旁边画，不然整场战斗主角身上都套着一个黄圈
    if (this.charge > 0.15 && this.nearWall(p)) {
      const ready = this.charge >= 0.42;
      const r = 34 - this.charge * 10;
      ctx.strokeStyle = ready ? "#ffd166" : "rgba(255, 209, 102, 0.65)";
      ctx.lineWidth = ready ? 3.5 : 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * this.charge);
      ctx.stroke();
      if (ready) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.55 + Math.sin(t * 18) * 0.2;
        ctx.drawImage(glow("#ffd166"), p.x - 48, p.y - 48, 96, 96);
        ctx.restore();
      }
    }

    // 2. 主角北边的墙已经在 drawBelow 画过；南边的离镜头更近，现在盖到主角前面
    this._drawWalls(ctx, true);

    // 3. Flying shattered masonry debris chunks
    for (const d of this.debris) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life / 0.45);
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.size * 0.5, -d.size * 0.5, d.size, d.size);
      ctx.restore();
    }
    ctx.restore();
  }

  drawSandbox(ctx, t) {
    const sw = this.sandboxWall;
    ctx.save();
    if (!sw.broken) {
      ctx.fillStyle = sw.hitFlash > 0 ? "#6e5232" : "#2e2838";
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3;
      ctx.fillRect(sw.x - sw.w * 0.5, sw.y - 18, sw.w, 36);
      ctx.strokeRect(sw.x - sw.w * 0.5, sw.y - 18, sw.w, 36);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y - 9); ctx.lineTo(sw.x + 9, sw.y); ctx.lineTo(sw.x, sw.y + 9); ctx.lineTo(sw.x - 9, sw.y);
      ctx.closePath(); ctx.fill();
      ctx.font = `800 12px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe699";
      ctx.fillText("蓄力末击破墙靶", sw.x, sw.y - 26);
    }
    for (const d of this.debris) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life / 0.45);
      ctx.translate(d.x, d.y); ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.size * 0.5, -d.size * 0.5, d.size, d.size);
      ctx.restore();
    }
    ctx.restore();
  }
}
