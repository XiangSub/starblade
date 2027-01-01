// V0041 电磁抓钩（鼠标中键）：勾住灯柱、塔吊与轻型敌人，可荡过断桥，也能将轻敌拉入深渊；靶场同样可随时练习！
import { glow, rgba, clamp, lerp, HIDING_ALPHA } from "./city.js";
import { isKnown, isReady } from "./pacing.js";

const TAU = Math.PI * 2;
const MAX_RANGE = 490;
const CRANE_AMBER = "#6a5730", CRANE_STEEL = "#46546b"; // 吊架的漆和钢，压在背景亮度里
// 点到线段的距离
const awayFrom = ([x, y], [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - ax - dx * k, y - ay - dy * k); };
const LOCKED_HINT_RANGE = 150; // 还没拿到抓钩时，走近塔吊才说在哪里拿
export const HEAVY_TYPES = new Set(["warden", "shellback", "boss", "carrier"]);

// 裂渊城四座跨桥高空塔吊（含水厂断桥塔吊，与 V0056 断桥锚点完全统一）
export const CITY_CRANES = [
  { id: "crane_ice_bridge",    name: "水厂断桥塔吊", x: 696,  y: 1127, z: 130, span: [{ x: 676, y: 1192 },  { x: 676, y: 1062 }], hideLabel: true },
  { id: "crane_harbor_bridge", name: "雨港天桥塔吊", x: 1725, y: 1720, z: 136, span: [{ x: 1555, y: 1720 }, { x: 1895, y: 1720 }] },
  { id: "crane_market_bridge", name: "熔炉吊桥塔吊", x: 2825, y: 1175, z: 136, span: [{ x: 2825, y: 1320 }, { x: 2825, y: 1030 }] },
  { id: "crane_core_bridge",   name: "中枢悬桥塔吊", x: 2115, y: 585,  z: 136, span: [{ x: 2260, y: 585 },  { x: 1970, y: 585 }] },
];

export class GrappleHook {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.cd = 0;
    this.pulls = [];
    this.falls = [];
    this.sandboxHop = null;
    this.hoverTarget = null;
    this._lockMsgAt = 0;
    this._bindInput();
    this._bindSandbox();
    window.__STARBLADE_GRAPPLE__ = this;
  }

  get unlocked() {
    return !!this.adv.save.grapple || !!this.game.sandbox;
  }

  _bindInput() {
    window.addEventListener("auxclick", e => {
      if (e.button === 1 && this.game.mode === "playing") e.preventDefault();
    });
    window.addEventListener("mousedown", e => {
      if (e.button !== 1 || this.game.mode !== "playing") return;
      if (!this.adv.active && !this.game.sandbox) return;
      if (this.adv.active && this.adv.blocksCombatInput) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.fire();
    }, true);
  }

  _bindSandbox() {
    const g = this.game;
    g.events.on("step", d => {
      if (!g.sandbox || this.adv.active) return;
      this.updateSandbox(d.dt);
    });
    g.events.on("draw", d => {
      if (!g.sandbox || this.adv.active || d.isBloom) return;
      this.drawSandbox(d.ctx, g.time);
    });
  }

  _worldAim() {
    const g = this.game, p = g.player;
    if (typeof g.mouseX === "number" && typeof g.mouseY === "number" && (g.mouseX !== 0 || g.mouseY !== 0)) {
      const wx = g.camX + (g.mouseX - g.viewW * 0.5) / (g.camScale || 1);
      const wy = g.camY + (g.mouseY - g.viewH * 0.5) / (g.camScale || 1);
      return [wx, wy];
    }
    return [p.x + Math.cos(p.aimAngle || 0) * 240, p.y + Math.sin(p.aimAngle || 0) * 240];
  }

  _isLightEnemy(e) {
    return e && e.hp > 0 && !e.isBoss && !e.isLord && !HEAVY_TYPES.has(e.type);
  }

  _canPlungeEnemy(map, p, e) {
    if (!map?.isAbyss) return false;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    // Check abyss either between enemy and player (chasm pull) OR right behind player (edge whip throw!)
    for (let k = 0.25; k <= 0.85; k += 0.2) {
      if (map.isAbyss(e.x + dx * k, e.y + dy * k)) return "chasm";
    }
    for (const past of [78, 118, 158]) {
      if (map.isAbyss(p.x + ux * past, p.y + uy * past)) return "whip";
    }
    return false;
  }

  _sandboxPosts() {
    const g = this.game;
    return [
      { kind: "lamp", x: g.arenaW * 0.22, y: g.arenaH * 0.5, z: 70, name: "靶场抓钩柱" },
      { kind: "lamp", x: g.arenaW * 0.78, y: g.arenaH * 0.5, z: 70, name: "靶场抓钩柱" },
    ];
  }

  findTarget(aimX, aimY) {
    const g = this.game, p = g.player;
    const [ax, ay] = aimX !== undefined ? [aimX, aimY] : this._worldAim();
    const candidates = [];

    if (this.adv.active) {
      const map = this.adv.map, view = this.adv.view;
      // 1. Tower Cranes (city cranes + outer region jump-pad midpoints)
      if (map.id === "city") {
        for (const cr of CITY_CRANES) {
          const dp = Math.hypot(cr.x - p.x, cr.y - p.y);
          if (dp <= MAX_RANGE) candidates.push({ kind: "crane", obj: cr, x: cr.x, y: cr.y, z: cr.z, name: cr.name, dp, da: Math.hypot(cr.x - ax, cr.y - ay), bonus: 95 });
        }
      } else if (map.pads?.length) {
        for (let i = 0; i < map.pads.length; i += 2) {
          const pad = map.pads[i];
          const mx = (pad.x + pad.to.x) * 0.5, my = (pad.y + pad.to.y) * 0.5;
          const dp = Math.hypot(mx - p.x, my - p.y);
          if (dp <= MAX_RANGE) {
            const cr = { id: `pad_${i}`, name: "悬空塔吊", x: mx, y: my, z: 120, span: [{ x: pad.x, y: pad.y }, { x: pad.to.x, y: pad.to.y }] };
            candidates.push({ kind: "crane", obj: cr, x: mx, y: my, z: 120, name: cr.name, dp, da: Math.hypot(mx - ax, my - ay), bonus: 85 });
          }
        }
      }
      // 2. Light Enemies
      for (const e of g.enemies) {
        if (!this._isLightEnemy(e)) continue;
        const dp = Math.hypot(e.x - p.x, e.y - p.y);
        if (dp < 55 || dp > MAX_RANGE) continue;
        if (!map.sight(p.x, p.y, e.x, e.y)) continue;
        const plunge = this._canPlungeEnemy(map, p, e);
        candidates.push({ kind: "enemy", obj: e, x: e.x, y: e.y, z: 22, name: plunge ? "拉下深渊!" : "拉拽轻敌", plunge, dp, da: Math.hypot(e.x - ax, e.y - ay), bonus: plunge ? 110 : 75 });
      }
      // 3. Street Lamps
      for (const l of view?.lamps || []) {
        const dp = Math.hypot(l.x - p.x, l.y - p.y);
        if (dp < 92 || dp > MAX_RANGE) continue;
        candidates.push({ kind: "lamp", obj: l, x: l.x, y: l.y, z: 96, name: "勾住灯柱", dp, da: Math.hypot(l.x - ax, l.y - ay), bonus: 40 });
      }
    } else if (g.sandbox) {
      for (const e of g.enemies) {
        if (!this._isLightEnemy(e)) continue;
        const dp = Math.hypot(e.x - p.x, e.y - p.y);
        if (dp < 55 || dp > MAX_RANGE) continue;
        candidates.push({ kind: "enemy", obj: e, x: e.x, y: e.y, z: 20, name: "拉拽轻敌", dp, da: Math.hypot(e.x - ax, e.y - ay), bonus: 70 });
      }
      for (const post of this._sandboxPosts()) {
        const dp = Math.hypot(post.x - p.x, post.y - p.y);
        if (dp < 90 || dp > MAX_RANGE + 140) continue;
        candidates.push({ kind: "lamp", obj: post, x: post.x, y: post.y, z: 70, name: post.name, dp, da: Math.hypot(post.x - ax, post.y - ay), bonus: 40 });
      }
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => (a.da * 1.15 + a.dp * 0.25 - a.bonus) - (b.da * 1.15 + b.dp * 0.25 - b.bonus));
    const best = candidates[0];
    return best.da <= 290 || best.dp <= 220 ? best : null;
  }

  fire(aimX, aimY) {
    const g = this.game, p = g.player;
    if (!this.unlocked) {
      if (g.time > this._lockMsgAt) {
        this._lockMsgAt = g.time + 1.8;
        g.audio?.playParryWhiff?.();
        g.vfx?.addText?.(p.x, p.y - 42, "还没有抓钩。熔炉的首领身上有一副", "#ffd166", 17, -34, 1.15);
      }
      return false;
    }
    if (this.cd > 0 || this.adv.hop || this.sandboxHop) return false;
    const tgt = this.findTarget(aimX, aimY);
    if (!tgt) {
      g.audio?.playParryWhiff?.();
      return false;
    }

    if (tgt.kind === "crane") {
      const sp = tgt.obj.span;
      const d0 = Math.hypot(p.x - sp[0].x, p.y - sp[0].y);
      const d1 = Math.hypot(p.x - sp[1].x, p.y - sp[1].y);
      const dest = d0 <= d1 ? { ...sp[1] } : { ...sp[0] };
      this.adv.hop = { x: p.x, y: p.y, to: dest, t: 0, time: 0.36, grapple: true, anchor: { x: tgt.x, y: tgt.y, z: tgt.z } };
      this.cd = 0.85;
      g.audio?.playDash?.(true);
      g.vfx?.addRing?.(tgt.x, tgt.y, 82, "#38f2ff", 5, 0.3);
      g.vfx?.spawnSparks?.(tgt.x, tgt.y, 14, "#ffd166", null, TAU, 90, 220);
      g.vfx?.addText?.(tgt.x, tgt.y - 34, "塔吊抓钩飞渡!", "#38f2ff", 19, -40, 0.78);
      return true;
    }

    if (tgt.kind === "lamp") {
      const ang = Math.atan2(p.y - tgt.y, p.x - tgt.x);
      let dest = { x: tgt.x + Math.cos(ang) * 42, y: tgt.y + Math.sin(ang) * 42 };
      if (this.adv.active) {
        const map = this.adv.map;
        if (!map.walkable(dest.x, dest.y, p.r)) {
          const [sx, sy] = map.street(tgt.x, tgt.y);
          dest = { x: sx, y: sy };
        }
        const dur = clamp(tgt.dp / 1050, 0.22, 0.38);
        this.adv.hop = { x: p.x, y: p.y, to: dest, t: 0, time: dur, grapple: true, anchor: { x: tgt.x, y: tgt.y, z: 96 } };
      } else {
        this.sandboxHop = { x: p.x, y: p.y, to: dest, t: 0, time: 0.26, anchor: { x: tgt.x, y: tgt.y, z: 70 } };
      }
      this.cd = 0.95;
      g.audio?.playDash?.(true);
      g.vfx?.addRing?.(tgt.x, tgt.y, 70, "#38f2ff", 5, 0.28);
      g.vfx?.spawnSparks?.(tgt.x, tgt.y, 12, "#38f2ff", null, TAU, 80, 200);
      g.vfx?.addText?.(tgt.x, tgt.y - 30, "灯柱飞荡!", "#8df7ff", 17, -36, 0.7);
      return true;
    }

    if (tgt.kind === "enemy") {
      const e = tgt.obj;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      const plunge = this.adv.active ? this._canPlungeEnemy(this.adv.map, p, e) : false;
      const dest = plunge === "whip"
        ? { x: p.x + ux * 145, y: p.y + uy * 145 }
        : { x: p.x - ux * 52, y: p.y - uy * 52 };
      e.stunTimer = Math.max(e.stunTimer || 0, 0.85);
      e.alert = true;
      this.pulls.push({ enemy: e, sx: e.x, sy: e.y, ex: dest.x, ey: dest.y, ux, uy, t: 0, dur: 0.26, plunge });
      this.cd = 0.95;
      g.audio?.playDash?.(true);
      g.audio?.playGraze?.();
      g.vfx?.addRing?.(e.x, e.y, 64, "#38f2ff", 4, 0.25);
      g.vfx?.spawnSparks?.(e.x, e.y, 12, "#38f2ff", null, TAU, 90, 230);
      g.vfx?.addText?.(e.x, e.y - 28, plunge ? "抓钩甩落深渊!" : "抓钩拉拽!", plunge ? "#ffd166" : "#38f2ff", 18, -38, 0.72);
      return true;
    }
    return false;
  }

  _plungeEnemy(e, x, y, ux, uy) {
    const g = this.game, p = g.player;
    this.falls.push({ x, y, r: e.r || 18, color: e.color || "#ff5a78", t: 0, dur: 0.56, vx: ux * 130, vy: uy * 130 });
    this.cd = 0; // Stylish Abyss Plunge immediately refreshes Grapple!
    p.energy = Math.min(100, (p.energy || 0) + 18);
    g.audio?.playShieldBreak?.();
    g.vfx?.addShake?.(8);
    g.vfx?.addRing?.(x, y, 120, "#38f2ff", 7, 0.4);
    g.vfx?.spawnSparks?.(x, y, 22, "#ffd166", null, TAU, 100, 290);
    g.vfx?.addText?.(x, y - 34, "深渊坠杀! +18能量", "#ffd166", 21, -46, 1.05);
    g.damageEnemy(e, Math.max(e.hp, Math.round(e.maxHp || 100)), true, 0, 0, false);
  }

  update(dt) {
    const g = this.game, map = this.adv.map;
    if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);

    // Update enemy pulls (checking solid walls AND abyss plunges!)
    for (let i = this.pulls.length - 1; i >= 0; i--) {
      const pr = this.pulls[i], e = pr.enemy;
      if (!e || e.hp <= 0) { this.pulls.splice(i, 1); continue; }
      pr.t = Math.min(1, pr.t + dt / pr.dur);
      const ease = 1 - Math.pow(1 - pr.t, 2);
      const nx = pr.sx + (pr.ex - pr.sx) * ease;
      const ny = pr.sy + (pr.ey - pr.sy) * ease;
      if (map?.isAbyss?.(nx, ny)) {
        this.pulls.splice(i, 1);
        this._plungeEnemy(e, nx, ny, pr.ux, pr.uy);
        continue;
      }
      if (map?.solid?.(nx, ny)) {
        this.pulls.splice(i, 1);
        g.damageEnemy(e, 28, false, 0, 0, false);
        continue;
      }
      e.x = nx; e.y = ny; e.vx = 0; e.vy = 0; e.safeX = nx; e.safeY = ny;
      if (pr.t >= 1) {
        this.pulls.splice(i, 1);
        if (e.hp > 0) g.damageEnemy(e, 24, false, 0, 0, false);
      }
    }

    // Update visual abyss plunge animations
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t += dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.vx *= Math.exp(-2.8 * dt); f.vy *= Math.exp(-2.8 * dt);
      if (f.t >= f.dur) this.falls.splice(i, 1);
    }

    this.hoverTarget = this.unlocked && !this.adv.hop && !this.adv.mapOpen && !this.adv.shop?.open && this.adv.down <= 0
      ? this.findTarget()
      : null;
  }

  updateSandbox(dt) {
    const g = this.game, p = g.player;
    if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
    if (this.sandboxHop) {
      const h = this.sandboxHop;
      h.t = Math.min(1, h.t + dt / h.time);
      p.x = h.x + (h.to.x - h.x) * h.t;
      p.y = h.y + (h.to.y - h.y) * h.t;
      p.vx = p.vy = 0; p.invuln = Math.max(p.invuln, 0.2);
      if (h.t >= 1) { this.sandboxHop = null; g.vfx?.addRing?.(p.x, p.y, 75, "#38f2ff", 4, 0.25); }
    }
    for (let i = this.pulls.length - 1; i >= 0; i--) {
      const pr = this.pulls[i], e = pr.enemy;
      if (!e || e.hp <= 0) { this.pulls.splice(i, 1); continue; }
      pr.t = Math.min(1, pr.t + dt / pr.dur);
      const ease = 1 - Math.pow(1 - pr.t, 2);
      e.x = pr.sx + (pr.ex - pr.sx) * ease;
      e.y = pr.sy + (pr.ey - pr.sy) * ease;
      e.vx = e.vy = 0;
      if (pr.t >= 1) { this.pulls.splice(i, 1); if (e.hp > 0) g.damageEnemy(e, 24, false, 0, 0, false); }
    }
    this.hoverTarget = !this.sandboxHop ? this.findTarget() : null;
  }

  _drawCable(ctx, x1, y1, x2, y2, t) {
    ctx.save();
    ctx.strokeStyle = "rgba(56, 242, 255, 0.45)";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

    // Crackling electric helix strand
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    ctx.strokeStyle = "#38f2ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const segs = 10;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const jitter = (i === 0 || i === segs) ? 0 : Math.sin(u * 18 + t * 40) * 6;
      const px = x1 + dx * u + nx * jitter, py = y1 + dy * u + ny * jitter;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  drawBelow(ctx) {
    if (!this.falls.length) return;
    ctx.save();
    for (const f of this.falls) {
      const k = clamp(f.t / f.dur, 0, 1);
      const sc = 1 - k * 0.88;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.translate(f.x, f.y + k * 42);
      ctx.rotate(k * 9);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(0, 0, f.r * sc, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  drawAbove(ctx, t) {
    const v = this.adv.view, p = this.game.player;
    ctx.save();

    // 1. Overhead 3D Industrial Tower Cranes across Abyss City's skybridges
    if (this.adv.map.id === "city") {
      for (const cr of CITY_CRANES) {
        if (!v.sees(cr.x, cr.y, 320)) continue;
        // Determine perpendicular bridge-side mast footing so crane stands solidly beside the bridge deck!
        const horizBridge = Math.abs(cr.span[1].x - cr.span[0].x) >= Math.abs(cr.span[1].y - cr.span[0].y);
        const mastX = horizBridge ? cr.x : cr.x + 86;
        const mastY = horizBridge ? cr.y - 96 : cr.y;
        const counterX = horizBridge ? cr.x : cr.x + 132;
        const counterY = horizBridge ? cr.y - 142 : cr.y;

        const base = v.point(mastX, mastY, 0);
        const mastTop = v.point(mastX, mastY, cr.z + 44);
        const counterPt = v.point(counterX, counterY, cr.z + 32);
        const tipPt = v.point(cr.x, cr.y, cr.z + 28);
        const pulley = v.point(cr.x, cr.y, cr.z);

        // 吊架只是背景：线条压暗，从主角头顶盖过去时再淡下去；亮的只留能抓的那个圈
        const chest = [p.x, p.y - 36], covers = Math.min(awayFrom(chest, base, mastTop), awayFrom(chest, counterPt, tipPt)) < 46;
        cr.alpha = lerp(cr.alpha ?? 1, covers ? HIDING_ALPHA : 1, 0.12);
        ctx.save();
        ctx.globalAlpha *= cr.alpha;
        // Tower Mast Ground Footing Pad + Shadow
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(base[0] - 18, base[1] - 14, 36, 28);
        ctx.fillStyle = "#2b354a";
        ctx.strokeStyle = CRANE_AMBER;
        ctx.lineWidth = 2;
        ctx.fillRect(base[0] - 14, base[1] - 10, 28, 20);
        ctx.strokeRect(base[0] - 14, base[1] - 10, 28, 20);

        // Twin Steel Mast Uprights + Amber Cross-Braced Lattice Struts (base -> mastTop)
        const drawTruss = (p1, p2, halfW, segs) => {
          const dx = p2[0] - p1[0], dy = p2[1] - p1[1], d = Math.hypot(dx, dy) || 1;
          const nx = -dy / d * halfW, ny = dx / d * halfW;
          // Dark steel backing fill so truss pops crisply against asphalt & abyss
          ctx.fillStyle = "rgba(16, 22, 36, 0.85)";
          ctx.beginPath();
          ctx.moveTo(p1[0] - nx, p1[1] - ny); ctx.lineTo(p2[0] - nx, p2[1] - ny);
          ctx.lineTo(p2[0] + nx, p2[1] + ny); ctx.lineTo(p1[0] + nx, p1[1] + ny);
          ctx.closePath(); ctx.fill();
          // X-bracing diagonals in industrial safety amber
          ctx.strokeStyle = CRANE_AMBER;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let i = 0; i < segs; i++) {
            const u0 = i / segs, u1 = (i + 1) / segs;
            const ax = p1[0] + dx * u0, ay = p1[1] + dy * u0;
            const bx = p1[0] + dx * u1, by = p1[1] + dy * u1;
            ctx.moveTo(ax - nx, ay - ny); ctx.lineTo(bx + nx, by + ny);
            ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx - nx, by - ny);
          }
          ctx.stroke();
          // Heavy steel side chords
          ctx.strokeStyle = CRANE_STEEL;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(p1[0] - nx, p1[1] - ny); ctx.lineTo(p2[0] - nx, p2[1] - ny);
          ctx.moveTo(p1[0] + nx, p1[1] + ny); ctx.lineTo(p2[0] + nx, p2[1] + ny);
          ctx.stroke();
        };

        drawTruss(base, mastTop, 10, 5);
        drawTruss(counterPt, tipPt, 8.5, 6);

        // Counterweight Concrete Block at rear of crane jib
        ctx.fillStyle = "#232d3d";
        ctx.strokeStyle = CRANE_AMBER;
        ctx.lineWidth = 2;
        ctx.fillRect(counterPt[0] - 13, counterPt[1] - 9, 26, 18);
        ctx.strokeRect(counterPt[0] - 13, counterPt[1] - 9, 26, 18);

        // Diagonal Suspension Guy Wires from Mast Peak to Jib Tip & Counterweight
        ctx.strokeStyle = "rgba(126, 112, 74, 0.6)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(mastTop[0], mastTop[1] - 14); ctx.lineTo(tipPt[0], tipPt[1]);
        ctx.moveTo(mastTop[0], mastTop[1] - 14); ctx.lineTo(counterPt[0], counterPt[1]);
        ctx.stroke();

        // Blinking Red Aviation Beacon atop Mast Peak
        const blink = 0.55 + Math.sin(t * 7 + cr.x) * 0.45;
        ctx.fillStyle = `rgba(190, 58, 78, ${(blink * 0.6).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(mastTop[0], mastTop[1] - 14, 3.5, 0, TAU); ctx.fill();

        // Vertical Steel Hoist Cable dropping from Jib Tip -> Magnetic Grapple Pulley Ring
        ctx.strokeStyle = CRANE_STEEL;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(tipPt[0], tipPt[1]); ctx.lineTo(pulley[0], pulley[1]); ctx.stroke();

        // 抓钩圈：拿到抓钩才亮，之前只是暗暗一个圈
        ctx.fillStyle = "#10182b";
        ctx.strokeStyle = this.unlocked ? "#38f2ff" : CRANE_AMBER;
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(pulley[0], pulley[1], 13, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = this.unlocked ? "#ffffff" : CRANE_STEEL;
        ctx.beginPath(); ctx.arc(pulley[0], pulley[1], 4.5, 0, TAU); ctx.fill();
        if (this.unlocked) {
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha *= 0.58 + Math.sin(t * 4.5 + cr.x) * 0.16;
          ctx.drawImage(glow("#38f2ff"), pulley[0] - 46, pulley[1] - 46, 92, 92);
        }
        ctx.restore();

        if (!cr.hideLabel && Math.hypot(p.x - cr.x, p.y - cr.y) < (this.unlocked ? 340 : LOCKED_HINT_RANGE) && isReady(this.game, "sideTools")) {
          const hovered = this.hoverTarget?.obj === cr;
          const msg = hovered ? cr.name : (this.unlocked ? "塔吊 · 按中键荡过去" : "塔吊 · 有了抓钩才能荡过去");
          this.game.prompts.offer({ kind: "use", text: msg, x: pulley[0], y: pulley[1] - 38, color: this.unlocked ? "#8df7ff" : "#cbd5e1" });
        }
      }
    }

    // 2. Active grapple cables (player swinging OR pulling an enemy!)
    if (this.adv.hop?.grapple && this.adv.hop.anchor) {
      const anc = this.adv.hop.anchor;
      const top = v.point(anc.x, anc.y, anc.z || 96);
      this._drawCable(ctx, p.x, p.y, top[0], top[1], t);
    }
    for (const pr of this.pulls) {
      if (pr.enemy && pr.enemy.hp > 0) this._drawCable(ctx, p.x, p.y, pr.enemy.x, pr.enemy.y, t);
    }

    // 3. Live rotating Diamond Lock-On Reticle on best grapple target
    const ht = this.hoverTarget;
    if (ht && this.unlocked && isKnown(this.game, "grapple") && v.sees(ht.x, ht.y, 160)) {
      const pt = ht.kind === "enemy" ? [ht.x, ht.y] : v.point(ht.x, ht.y, ht.z);
      const col = ht.plunge ? "#ffd166" : "#38f2ff";
      const r = 20 + Math.sin(t * 9) * 3;
      ctx.save();
      ctx.translate(pt[0], pt[1]);
      ctx.rotate(t * 2.2);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-r * 0.65, -r * 0.65, r * 1.3, r * 1.3);
      ctx.restore();
      const tag = ht.kind === "crane" ? "[中键] 勾住塔吊荡过去" : `[中键] ${ht.name}`;
      this.game.prompts.offer({ kind: "use", text: tag, x: pt[0], y: pt[1] + 33, color: ht.plunge ? "#ffe082" : "#bff7ff", teach: ht.plunge ? undefined : `grapple_${ht.kind}` });
    }
    ctx.restore();
  }

  drawSandbox(ctx, t) {
    const p = this.game.player;
    ctx.save();
    for (const post of this._sandboxPosts()) {
      ctx.fillStyle = "#16243a";
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(post.x, post.y, 16, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(post.x, post.y, 5, 0, TAU); ctx.fill();
    }
    if (this.sandboxHop) this._drawCable(ctx, p.x, p.y, this.sandboxHop.anchor.x, this.sandboxHop.anchor.y, t);
    for (const pr of this.pulls) {
      if (pr.enemy && pr.enemy.hp > 0) this._drawCable(ctx, p.x, p.y, pr.enemy.x, pr.enemy.y, t);
    }
    const ht = this.hoverTarget;
    if (ht) {
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(ht.x, ht.y, 22 + Math.sin(t * 8) * 3, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
}
