import { random } from "../rng.js";
// 每张城外地图自己的玩法。enter 进图时重置，update 每帧推进，below/above/screen 画在角色下面、上面和屏幕上。
// w 是冒险模式本身，w.game 是引擎。shows 返回 false 的敌人不画本体。
import { glow, rgba } from "./city.js";
import { unit } from "../registry.js";
const TAU = Math.PI * 2, U = 11, FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
const done = (w, i) => (w.save.tasks[w.map.id] || []).includes(i);
const everyone = w => [w.game.player, ...w.game.enemies.filter(e => !e.isBoss && (!e.post || e.alert))];
const notice = (ctx, w, h, text, color, a = 1, adv = null) => {
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `800 22px ${FONT}`;
  const y = adv?.card > 0 ? Math.max(256, h * 0.35) : h * 0.2;
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(6,10,22,0.82)"; ctx.strokeStyle = rgba(color, 0.52); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 20, y - 20, tw + 40, 40, 12); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,6,14,0.85)"; ctx.strokeText(text, w / 2, y);
  ctx.fillStyle = color; ctx.fillText(text, w / 2, y); ctx.restore();
};
// 转动的圆盘带着上面的人一起走
const carry = (w, x, y, r0, r1, turn) => { for (const o of everyone(w)) { if (w.hop && o === w.game.player) continue; const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy); if (d < r0 || d > r1) continue; const c = Math.cos(turn), s = Math.sin(turn), nx = x + dx * c - dy * s, ny = y + dx * s + dy * c; if (w.map.walkable(nx, ny, o.r)) { o.x = nx; o.y = ny; } } };

export const PLAY = {
  // 列车绕圈跑，撞到谁算谁
  metro(map) {
    const track = map.def && map.floor[0].road.map(([x, y]) => [x * U, y * U]), legs = track.slice(1).map((p, i) => ({ a: track[i], b: p, d: Math.hypot(p[0] - track[i][0], p[1] - track[i][1]) })), total = legs.reduce((s, l) => s + l.d, 0), CARS = 5, GAP = 172;
    const at = s => { s = (s % total + total) % total; for (const l of legs) { if (s <= l.d) { const k = s / l.d; return [l.a[0] + (l.b[0] - l.a[0]) * k, l.a[1] + (l.b[1] - l.a[1]) * k, Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0])]; } s -= l.d; } return [...track[0], 0]; };
    return {
      enter() { this.s = 0; this.horn = 0; },
      update(w, dt) {
        const g = w.game, p = g.player; this.s += dt * 640; this.horn -= dt; this.warn = false;
        for (let k = 1; k < 9; k++) { const [x, y] = at(this.s + k * 105); if (Math.hypot(x - p.x, y - p.y) < 130) { this.warn = true; if (this.horn <= 0) { this.horn = 5; g.audio.playWarning(); } } }
        for (let c = 0; c < CARS; c++) { const [x, y, a] = at(this.s - c * GAP), cos = Math.cos(a), sin = Math.sin(a); for (const o of everyone(w)) { const dx = o.x - x, dy = o.y - y, u = dx * cos + dy * sin, v = -dx * sin + dy * cos; if (Math.abs(u) > 86 + o.r || Math.abs(v) > 40 + o.r * 0.7) continue; const side = v < 0 ? -1 : 1; o.vx = -sin * side * 620 + cos * 260; o.vy = cos * side * 620 + sin * 260; if (o === p) g.damagePlayer(24, x, y); else if (!(o.railAt > g.time)) { o.railAt = g.time + 0.8; g.damageEnemy(o, 90, true, 0, 0); } } }
      },
      below(w, ctx) {
        ctx.save(); ctx.lineJoin = "round"; for (const [width, color, dash] of [[70, "rgba(8,12,22,0.55)", []], [56, "rgba(150,170,200,0.28)", [8, 22]]]) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.beginPath(); track.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
        ctx.setLineDash([]); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(200,220,245,0.6)"; for (const side of [-24, 24]) for (const l of legs) { const nx = -(l.b[1] - l.a[1]) / l.d * side, ny = (l.b[0] - l.a[0]) / l.d * side; ctx.beginPath(); ctx.moveTo(l.a[0] + nx, l.a[1] + ny); ctx.lineTo(l.b[0] + nx, l.b[1] + ny); ctx.stroke(); }
        ctx.globalCompositeOperation = "lighter"; for (let k = 0; k < 10; k++) { const [x, y] = at(this.s + 60 + k * 90); if (w.view.sees(x, y, 160)) { ctx.globalAlpha = (0.75 - k * 0.07) * (Math.sin(w.game.time * 18) * 0.25 + 0.75); ctx.drawImage(glow("#ffd166"), x - 110, y - 110, 220, 220); } } ctx.restore();
      },
      above(w, ctx) {
        for (let c = CARS - 1; c >= 0; c--) { const [x, y, a] = at(this.s - c * GAP); if (!w.view.sees(x, y, 200)) continue; const p = w.view.point(x, y, 62); ctx.save(); ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.translate(x, y); ctx.rotate(a); ctx.fillRect(-84, -44, 168, 88); ctx.restore(); ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a); ctx.scale(p[2], p[2]); ctx.fillStyle = "#223247"; ctx.beginPath(); ctx.roundRect(-82, -40, 164, 80, c ? 8 : 22); ctx.fill(); ctx.strokeStyle = "#5ef2c2"; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = "#ffe9b0"; for (let i = 0; i < 5; i++) { ctx.fillRect(-68 + i * 28, -36, 18, 7); ctx.fillRect(-68 + i * 28, 29, 18, 7); } ctx.fillStyle = "#16202f"; ctx.fillRect(-60, -16, 110, 32); if (!c) { ctx.globalCompositeOperation = "lighter"; ctx.drawImage(glow("#fff4cf"), 20, -130, 300, 260); } ctx.restore(); }
      },
      screen(w, ctx, W, H) { if (this.warn) notice(ctx, W, H, "列车来了，贴边！", "#ffd166", 1, w); },
    };
  },
  // 潮水：低处的木板会被淹，站在水里走不动还掉血
  wreck(map) {
    const low = map.floor.filter(s => s.road || s.disc), wet = (x, y) => low.some(s => s.disc ? Math.hypot(x / U - s.disc[0], y / U - s.disc[1]) < s.disc[2] : s.road.some((q, i) => { if (!i) return false; const a = s.road[i - 1], dx = q[0] - a[0], dy = q[1] - a[1], t = Math.max(0, Math.min(1, ((x / U - a[0]) * dx + (y / U - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x / U - a[0] - dx * t, y / U - a[1] - dy * t) < s.w / 2; })) && !map.floor.some(s => s.poly && inPoly(s.poly, x / U, y / U));
    return {
      enter() { this.t = 0; this.bite = 0; }, get level() { const k = this.t % 46; return k < 28 ? 0 : k < 31 ? (k - 28) / 3 : k < 43 ? 1 : (46 - k) / 3; },
      update(w, dt) { this.t += dt; const g = w.game, p = g.player; if (this.level > 0.6 && !w.hop && wet(p.x, p.y)) { p.vx *= Math.exp(-5 * dt); p.vy *= Math.exp(-5 * dt); this.bite += dt; if (this.bite > 0.9) { this.bite = 0; g.damagePlayer(9, p.x, p.y + 20); } } else this.bite = 0; },
      below(w, ctx, t) { const k = this.level; if (k <= 0) return; ctx.save(); ctx.scale(U, U); ctx.globalAlpha = 0.62 * k; ctx.fillStyle = ctx.strokeStyle = "#1c6f94"; ctx.lineCap = ctx.lineJoin = "round"; for (const s of low) { ctx.beginPath(); if (s.disc) { ctx.arc(...s.disc, 0, TAU); ctx.fill(); } else { ctx.lineWidth = s.w; s.road.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); } } ctx.restore(); ctx.save(); ctx.globalAlpha = 0.5 * k; ctx.strokeStyle = "#bfeeff"; ctx.lineWidth = 2; const c = w.view.cam; for (let i = 0; i < 60; i++) { const x = Math.floor((c.x - c.vw / 2) / 90) * 90 + i % 15 * 90, y = Math.floor((c.y - c.vh / 2) / 150) * 150 + Math.floor(i / 15) * 150 + (i % 2) * 70; if (!wet(x, y)) continue; const s = Math.sin(t * 1.6 + x) * 8; ctx.beginPath(); ctx.moveTo(x - 22 + s, y); ctx.quadraticCurveTo(x + s, y - 8, x + 22 + s, y); ctx.stroke(); } ctx.restore(); },
      screen(w, ctx, W, H) { const k = this.t % 46; if (k > 24 && k < 31) notice(ctx, W, H, "涨潮了，往高处走", "#7fd8ff", 1, w); },
    };
  },
  // V0259 重做：打气球——挥刀打爆飘在园里的气球，回能/小回血并炸伤附近敌人
  park(map) {
    const state = { balloons: [], popped: 0, burst: 0, t: 0, next: 0 };
    const spawn = () => {
      if (state.balloons.length >= 7) return;
      state.balloons.push({ x: (40 + random() * 240) * U, y: (34 + random() * 132) * U, vx: (random() - 0.5) * 70, vy: (random() - 0.5) * 45, bob: random() * TAU, tone: Math.floor(random() * 3) });
    };
    return {
      state,
      enter() { state.balloons = []; state.popped = 0; state.burst = 0; state.t = 0; state.next = 0; for (let i = 0; i < 7; i++) spawn(); },
      update(w, dt) {
        const g = w.game, p = g.player; state.t += dt; state.burst = Math.max(0, state.burst - dt);
        if (state.balloons.length < 6 && (state.next -= dt) <= 0) { state.next = 0.9; spawn(); }
        for (let i = state.balloons.length - 1; i >= 0; i--) {
          const b = state.balloons[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < 30 * U || b.x > 290 * U) { b.vx *= -1; b.x = Math.max(30 * U, Math.min(290 * U, b.x)); }
          if (b.y < 28 * U || b.y > 172 * U) { b.vy *= -1; b.y = Math.max(28 * U, Math.min(172 * U, b.y)); }
          const pop = w.strikeTargets?.hits.has(b) ||
            (p.slashSwingTimer > 0.06 && Math.hypot(p.x - b.x, p.y - b.y) < 150);
          if (!pop) continue;
          state.balloons.splice(i, 1); state.popped++; state.burst = 0.35;
          g.vfx.addRing(b.x, b.y, 110, "#ffd166", 4, 0.28);
          g.vfx.spawnSparks(b.x, b.y, 10, ["#ff7ac0", "#5ef2c2", "#ffd166"][b.tone]);
          p.energy = Math.min(100, p.energy + 8); p.hp = Math.min(p.maxHp, p.hp + 4);
          for (const e of g.enemies) { if (e.isBoss || e.hp <= 0) continue; if (Math.hypot(e.x - b.x, e.y - b.y) < 150) g.damageEnemy(e, 24, true, 0, 0); }
          g.vfx.addText(b.x, b.y - 24, "气球爆了 +能量", "#ffd166", 16, -28, 0.75);
          g.audio.playPickup?.();
        }
      },
      below(w, ctx, t) {
        for (const b of state.balloons) {
          if (!w.view.sees(b.x, b.y, 160)) continue;
          const sway = Math.sin(t * 2.6 + b.bob) * 8;
          ctx.save(); ctx.translate(b.x, b.y + sway);
          ctx.strokeStyle = "rgba(230,240,255,0.4)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(sway * 0.5, 34, 0, 44); ctx.stroke();
          const cols = [["#ff7ac0", "#ffe0ef"], ["#5ef2c2", "#e0fff7"], ["#ffd166", "#fff4cc"]][b.tone];
          const q = ctx.createRadialGradient(-5, -6, 2, 0, 0, 20); q.addColorStop(0, cols[1]); q.addColorStop(1, cols[0]);
          ctx.fillStyle = q; ctx.beginPath(); ctx.ellipse(0, 0, 16, 19, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = "#050817"; ctx.lineWidth = 3.2; ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-4, -5, 8, -2.5, -1.3); ctx.stroke();
          ctx.fillStyle = "#f5c451"; ctx.beginPath(); ctx.moveTo(-4, 18); ctx.lineTo(4, 18); ctx.lineTo(0, 23); ctx.closePath(); ctx.fill(); ctx.restore();
        }
      },
      screen(w, ctx, W, H) { if (state.burst > 0) notice(ctx, W, H, `气球爆了！已打爆 ${state.popped} 只`, "#ffd166", Math.min(1, state.burst * 3), w); },
    };
  },
  // 三道山门，赢一场开一道
  temple(map) {
    const doors = [{ x: 104 * U, need: [0] }, { x: 212 * U, need: [1, 2] }]; let w0 = null; const shut = d => w0 && !d.need.every(i => done(w0, i)); map.closed = (x, y, r) => doors.some(d => Math.abs(x - d.x) < 18 + r && shut(d));
    return { enter(w) { w0 = w; }, below(w, ctx, t) { for (const d of doors) if (shut(d) && w.view.sees(d.x, 1100, 120)) { ctx.save(); ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 5; i++) { ctx.globalAlpha = 0.5 + Math.sin(t * 3 + i) * 0.25; ctx.strokeStyle = i % 2 ? "#f5c451" : "#9fe8b8"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(d.x - 14 + i * 7, 1034); ctx.lineTo(d.x - 14 + i * 7, 1166); ctx.stroke(); } ctx.drawImage(glow("#f5c451"), d.x - 120, 980, 240, 240); ctx.restore(); } } };
  },
  // 探照灯：照到就拉响警报
  prison(map) {
    const X = 160 * U, Y = 100 * U, LONG = 1120; return {
      enter() { this.a = 2; this.cool = 3; this.alarm = 0; },
      update(w, dt) { const g = w.game, p = g.player, d = Math.hypot(p.x - X, p.y - Y); this.a += dt * 0.42; this.cool -= dt; this.alarm -= dt; const off = Math.atan2(p.y - Y, p.x - X) - this.a, turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))); if (this.cool <= 0 && w.down <= 0 && d > 230 && d < LONG && turn < 0.12) { this.cool = 7; this.alarm = 2; g.audio.playWarning(); for (const e of g.enemies) if (e.post && !e.alert && !e.isBoss && Math.hypot(e.x - p.x, e.y - p.y) < 760) w._raise(e); for (let i = 0; i < 4; i++) w.strike(p.x + p.vx * i * 0.3, p.y + p.vy * i * 0.3, 88, 0.85 + i * 0.3, 16, "#ff6a5a"); } },
      above(w, ctx) { const q = ctx.createRadialGradient(X, Y, 60, X, Y, LONG), hot = this.alarm > 0; q.addColorStop(0, hot ? "rgba(255,110,90,0.5)" : "rgba(255,244,190,0.46)"); q.addColorStop(1, "rgba(255,244,190,0.03)"); ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(X, Y); ctx.arc(X, Y, LONG, this.a - 0.12, this.a + 0.12); ctx.fill(); ctx.restore(); },
      screen(w, ctx, W, H) { if (this.alarm > 0) notice(ctx, W, H, "被照到了！", "#ff6a5a", Math.min(1, this.alarm), w); },
    };
  },
  // 齿轮带着人转，每到整点反向，并从中心推出一道波
  clock(map) {
    const gears = map.floor.filter(s => s.disc).map(s => ({ x: s.disc[0] * U, y: s.disc[1] * U, r: s.disc[2] * U })); return {
      enter() { this.t = 0; this.dir = 1; this.a = 0; this.waves = []; },
      update(w, dt) {
        const g = w.game, p = g.player, before = Math.floor(this.t / 20); this.t += dt; this.a += dt * 0.13 * this.dir; gears.forEach((o, i) => { if (Math.hypot(o.x - p.x, o.y - p.y) < o.r + 500) carry(w, o.x, o.y, 60, o.r, dt * 0.13 * this.dir * (i % 2 ? -1 : 1)); });
        if (Math.floor(this.t / 20) > before) { this.dir *= -1; g.audio.playBossRoar(); g.vfx.addShake(12); for (const o of gears) this.waves.push({ ...o, at: 0 }); }
        for (let i = this.waves.length - 1; i >= 0; i--) { const o = this.waves[i], was = o.at; o.at += 430 * dt; const d = Math.hypot(p.x - o.x, p.y - o.y); if (d < o.r && d >= was - 12 && d <= o.at + 12) g.damagePlayer(18, o.x, o.y); if (o.at > o.r) this.waves.splice(i, 1); }
      },
      below(w, ctx) { gears.forEach((o, i) => { if (!w.view.sees(o.x, o.y, o.r)) return; ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(this.a * (i % 2 ? -1 : 1)); ctx.strokeStyle = "rgba(255,220,140,0.5)"; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(0, 0, o.r * 0.9, 0, TAU); ctx.stroke(); for (let k = 0; k < 8; k++) { ctx.rotate(TAU / 8); ctx.fillStyle = "rgba(60,36,8,0.32)"; ctx.fillRect(60, -13, o.r - 90, 26); ctx.fillStyle = "rgba(255,220,140,0.4)"; ctx.fillRect(o.r - 40, -20, 26, 40); } ctx.restore(); }); ctx.save(); for (const o of this.waves) { ctx.globalAlpha = 0.9; ctx.strokeStyle = "#ff8a4a"; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(o.x, o.y, o.at, 0, TAU); ctx.stroke(); ctx.strokeStyle = "#fff0c8"; ctx.lineWidth = 3; ctx.stroke(); } ctx.restore(); },
      screen(w, ctx, W, H) { const left = 20 - this.t % 20; if (left < 3) notice(ctx, W, H, `整点还有 ${Math.ceil(left)}`, "#ffd166", 1, w); },
    };
  },
  // V0259 重做：照镜子——站上镜面踏板按 G，与中央水线的倒影交换位置，跨过断开的街
  mirror() {
    const cx = 160 * U;
    const pairs = [[70, 76], [70, 126]].map(([lx, ly]) => ({ lx: lx * U, ly: ly * U, rx: (320 - lx) * U, ry: ly * U }));
    const state = { near: null, cd: 0, swaps: 0 };
    return {
      state,
      portals: pairs.map(q => [q.lx, q.ly, q.rx, q.ry]),
      enter() { state.cd = 0; state.near = null; state.swaps = 0; },
      update(w, dt) {
        state.cd = Math.max(0, state.cd - dt);
        const p = w.game.player; let near = null, best = 74;
        for (const q of pairs) for (const side of ["l", "r"]) {
          const x = side === "l" ? q.lx : q.rx, y = side === "l" ? q.ly : q.ry, d = Math.hypot(p.x - x, p.y - y);
          if (d < best) { best = d; near = { q, side }; }
        }
        state.near = near;
      },
      tryInteract(w) {
        if (!state.near || state.cd > 0) return false;
        const g = w.game, p = g.player, { q, side } = state.near;
        const to = side === "l" ? [q.rx, q.ry] : [q.lx, q.ly];
        g.vfx.addRing(p.x, p.y, 86, "#a9b8ff", 5, 0.32);
        p.x = to[0]; p.y = to[1]; p.vx = p.vy = 0; p.safeX = p.x; p.safeY = p.y;
        g.vfx.addRing(p.x, p.y, 120, "#ff9ae0", 6, 0.45);
        g.vfx.addText(p.x, p.y - 54, "镜面换位", "#a9b8ff", 22, -30, 1.1);
        g.audio.playUi?.("confirm");
        state.cd = 0.65; state.swaps++; state.near = null;
        return true;
      },
      below(w, ctx, t) {
        const p = w.game.player;
        ctx.save();
        ctx.strokeStyle = "rgba(169,184,255,0.22)"; ctx.lineWidth = 3; ctx.setLineDash([14, 16]);
        ctx.beginPath(); ctx.moveTo(cx, 40 * U); ctx.lineTo(cx, 160 * U); ctx.stroke(); ctx.setLineDash([]);
        for (const q of pairs) for (const [x, y, col] of [[q.lx, q.ly, "#a9b8ff"], [q.rx, q.ry, "#ff9ae0"]]) {
          if (!w.view.sees(x, y, 220)) continue;
          ctx.save(); ctx.translate(x, y); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6 + Math.sin(t * 5 + x * 0.01) * 0.2;
          ctx.drawImage(glow(col), -74, -74, 148, 148); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(8,14,32,0.6)"; ctx.beginPath(); ctx.ellipse(0, 0, 34, 22, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
          ctx.beginPath(); ctx.ellipse(0, 0, 22, 13, 0, 0, TAU); ctx.stroke(); ctx.restore();
        }
        const mx = Math.max(24 * U, Math.min(296 * U, 2 * cx - p.x)), my = p.y;
        if (w.view.sees(mx, my, 200)) { ctx.save(); ctx.globalAlpha = 0.35; ctx.translate(mx, my); ctx.fillStyle = "#ff9ae0"; ctx.beginPath(); ctx.ellipse(0, 0, 16, 24, 0, 0, TAU); ctx.fill(); ctx.restore(); }
        ctx.restore();
      },
      screen(w, ctx, W, H) { if (state.near && state.cd <= 0) notice(ctx, W, H, "照镜子 · 按 G 与倒影换位", "#a9b8ff", 1, w); },
    };
  },
  // 黑夜和落雷，亮着的塔下面是安全的
  power(map) {
    const lit = w => map.task.at.filter((_, i) => done(w, i)); return {
      enter() { this.t = 2; }, update(w, dt) { const p = w.game.player; if ((this.t -= dt) > 0 || w.down > 0) return; this.t = 2.7; if (lit(w).some(o => Math.hypot(o.x - p.x, o.y - p.y) < 230)) return; for (let i = 0; i < 3; i++) w.strike(p.x + p.vx * 0.35 * i + (random() - 0.5) * 120 * i, p.y + p.vy * 0.35 * i + (random() - 0.5) * 120 * i, 76, 0.9 + i * 0.16, 17, "#8ea2ff"); w.game.audio.playLightning(); },
      above(w, ctx) { const v = w.view, c = v.cam, p = w.game.player, dark = 0.8 - lit(w).length * 0.075, q = ctx.createRadialGradient(p.x, p.y, 170, p.x, p.y, 560); q.addColorStop(0, "rgba(4,3,18,0)"); q.addColorStop(1, `rgba(4,3,18,${dark})`); ctx.save(); ctx.fillStyle = q; ctx.fillRect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh); ctx.globalCompositeOperation = "lighter"; for (const o of lit(w)) if (v.sees(o.x, o.y, 300)) { ctx.globalAlpha = 0.6; ctx.drawImage(glow("#f7f38a"), o.x - 260, o.y - 260, 520, 520); } ctx.restore(); },
    };
  },
  // 巨兽翻身，所有人都往一边滑
  beast() {
    return { enter() { this.t = 0; this.a = 0; }, update(w, dt) { const k = this.t % 13; this.t += dt; if (this.t % 13 < k) { this.a = random() * TAU; this.told = false; } if (k > 9 && !this.told) { this.told = true; w.game.audio.playWarning(); } this.warn = k > 9 && k <= 10.4; this.roll = k > 10.4; if (this.roll) { w.game.vfx.addShake(3); for (const o of everyone(w)) { o.vx += Math.cos(this.a) * 1500 * dt; o.vy += Math.sin(this.a) * 1500 * dt; } } },
      screen(w, ctx, W, H) { if (!this.warn && !this.roll) return; notice(ctx, W, H, this.warn ? "它要翻身了" : "站稳！", "#ffc98a", 1, w); ctx.save(); ctx.translate(W / 2, H * (w?.card > 0 ? 0.44 : 0.3)); ctx.rotate(this.a); ctx.fillStyle = "#ffc98a"; for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(w.game.time * 6 - i)); ctx.beginPath(); ctx.moveTo(-34 + i * 30, -15); ctx.lineTo(-8 + i * 30, 0); ctx.lineTo(-34 + i * 30, 15); ctx.fill(); } ctx.restore(); } };
  },
  // 书架定时挪动：有的门合上，有的门打开，但总留着一条能走通的路
  library(map) {
    const rooms = map.floor.filter(s => s.poly).map(s => { const n = s.poly.length; return [s.poly.reduce((a, p) => a + p[0], 0) / n * U, s.poly.reduce((a, p) => a + p[1], 0) / n * U]; }), doors = []; rooms.forEach((a, i) => rooms.forEach((b, j) => { if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 70 * U) doors.push({ i, j, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, a: Math.atan2(b[1] - a[1], b[0] - a[0]), open: true, at: 0 }); }));
    map.doors = doors; map.closed = (x, y, r) => doors.some(d => { if (d.at < 0.7) return false; const dx = x - d.x, dy = y - d.y, u = dx * Math.cos(d.a) + dy * Math.sin(d.a), v = -dx * Math.sin(d.a) + dy * Math.cos(d.a); return Math.abs(u) < 20 + r && Math.abs(v) < 190; });
    return {
      enter() { this.t = 0; for (const d of doors) { d.open = true; d.at = 0; } },
      shuffle(w) { const root = rooms.map((_, i) => i), find = i => root[i] === i ? i : find(root[i]), p = w.game.player; for (const d of doors.map(d => [random(), d]).sort((a, b) => a[0] - b[0]).map(q => q[1])) { const a = find(d.i), b = find(d.j), busy = Math.hypot(p.x - d.x, p.y - d.y) < 120; d.open = a !== b || busy || random() < 0.15; if (a !== b) root[a] = b; } },
      update(w, dt) {
        const before = Math.floor(this.t / 17); this.t += dt;
        if (Math.floor(this.t / 17) > before) { this.shuffle(w); w.game.audio.playWallSlam(); w.game.vfx.addShake(8); }
        const p = w.game.player;
        for (const d of doors) {
          d.at = Math.max(0, Math.min(1, d.at + (d.open ? -1 : 1) * dt * 1.4));
          if (d.at >= 0.65 && p) {
            const dx = p.x - d.x, dy = p.y - d.y, cos = Math.cos(d.a), sin = Math.sin(d.a);
            const u = dx * cos + dy * sin, v = -dx * sin + dy * cos;
            const need = 24 + (p.r || 16);
            if (Math.abs(u) < need && Math.abs(v) < 194) {
              const side = u >= 0 ? 1 : -1;
              const push = need - Math.abs(u) + 4;
              p.x += cos * side * push; p.y += sin * side * push;
            }
          }
        }
      },
      below(w, ctx) { for (const d of doors) { if (!w.view.sees(d.x, d.y, 240)) continue; ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a); const h = 182 * d.at; for (const k of [-1, 1]) { ctx.fillStyle = "#3a2214"; ctx.fillRect(-19, k > 0 ? 182 - h : -182, 38, h); ctx.strokeStyle = "#ffcf8a"; ctx.lineWidth = 2; ctx.strokeRect(-19, k > 0 ? 182 - h : -182, 38, h); for (let i = 0; i < h / 14 - 1; i++) { ctx.fillStyle = ["#a4553c", "#9ad0ff", "#ffcf8a", "#5f8a6a"][i % 4]; ctx.fillRect(-12, (k > 0 ? 185 - h : -179) + i * 14, 24, 10); } } ctx.restore(); } },
      screen(w, ctx, W, H) { const left = 17 - this.t % 17; if (left < 2.5) notice(ctx, W, H, "书架要挪了", "#ffcf8a", 1, w); },
    };
  },
  // 炮火盯着脚下这艘船，待得越久越密
  airship(map) {
    const ships = map.floor.filter(s => s.oval), on = p => ships.findIndex(s => Math.hypot((p.x / U - s.oval[0]) / s.oval[2], (p.y / U - s.oval[1]) / s.oval[3]) < 1.05); return {
      enter() { this.ship = -1; this.stay = 0; this.t = 3; }, update(w, dt) { const p = w.game.player, k = on(p); if (k !== this.ship && k >= 0) { this.ship = k; this.stay = 0; } this.stay += dt; if ((this.t -= dt) > 0 || w.down > 0 || w.hop) return; this.t = Math.max(0.55, 2.4 - this.stay * 0.026); const a = random() * TAU, d = random() * 190; w.strike(p.x + p.vx * 0.5, p.y + p.vy * 0.5, 84, 1.05, 17, "#ff5a5a", true); w.strike(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 84, 1.3, 17, "#ff5a5a", true); },
      screen(w, ctx, W, H) { if (this.stay > 40 && this.stay % 20 < 3) notice(ctx, W, H, "这艘船撑不住了，往前跳", "#ff5a5a", 1, w); },
    };
  },
  // V0257 隐藏图 1：倒悬钟井——四拍一循环，钟响时才能通过悬空钟舌
  bellwell(map) {
    const state = { ringing: false, t: 0, beat: -1, warned: false };
    const inGap = (x, y) => { const ux = x / U, uy = y / U; return ux > 133 && ux < 156 && uy > 78 && uy < 112; };
    map.closed = (x, y) => !state.ringing && inGap(x, y);
    return {
      state,
      enter() { state.t = 0; state.ringing = true; state.beat = -1; state.warned = false; },
      update(w, dt) {
        const g = w.game, p = g.player; state.t += dt;
        const phase = state.t % 2.4; state.ringing = phase < 0.95;
        const beat = Math.floor(state.t / 0.6);
        if (beat !== state.beat) { state.beat = beat; if (state.ringing && !g.audio?.muted) g.audio?._tone?.(430, 860, 0.14, "triangle", 0.16); }
        if (!state.ringing && inGap(p.x, p.y) && w.down <= 0) {
          g.damagePlayer(14, p.x, p.y);
          const tx = (p.x / U < 160 ? 100 : 210) * U;
          p.x += (tx - p.x) * 0.35;
          g.vfx?.addText(p.x, p.y - 40, "钟声停了，被井水推回来", "#9fb2cc", 18, -34, 0.9);
        }
      },
      below(w, ctx, t) {
        const p = w.game.player;
        if (!w.view.sees(160 * U, 100 * U, 700)) return;
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        for (let k = 0; k < 2; k++) { const r = ((state.t * 260 + k * 130) % 520); ctx.globalAlpha = (1 - r / 520) * (state.ringing ? 0.28 : 0.08); ctx.strokeStyle = "#c8d8ff"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(160 * U, 100 * U, r, 0, TAU); ctx.stroke(); }
        if (!state.ringing) { ctx.globalAlpha = 0.24; ctx.fillStyle = "#314b72"; ctx.fillRect(133 * U, 78 * U, 23 * U, 34 * U); }
        ctx.restore();
        ctx.save(); ctx.strokeStyle = state.ringing ? "rgba(200,225,255,0.85)" : "rgba(90,110,150,0.35)"; ctx.lineWidth = 5; ctx.setLineDash(state.ringing ? [] : [10, 12]); ctx.beginPath(); ctx.arc(160 * U, 100 * U, 42, 0, TAU); ctx.stroke(); ctx.restore();
      },
      above(w, ctx, t) {
        const x = 160 * U, y = 72 * U, sw = Math.sin(state.t * Math.PI * 2 / 2.4) * 0.18;
        if (!w.view.sees(x, y, 360)) return;
        ctx.save(); ctx.translate(x, y); ctx.rotate(sw); ctx.fillStyle = "#b48a3a"; ctx.strokeStyle = "#fff0b8"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-26, -22); ctx.quadraticCurveTo(-30, 34, 0, 46); ctx.quadraticCurveTo(30, 34, 26, -22); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f5c451"; ctx.fillRect(-8, 43, 16, 10); ctx.restore();
      },
      screen(w, ctx, W, H) { notice(ctx, W, H, state.ringing ? "钟响 · 快过钟舌！" : "静拍 · 等下一声钟", state.ringing ? "#c8d8ff" : "#7f91ab", 1, w); },
    };
  },
  // V0257 隐藏图 2：墨影回廊——挥刀留下墨痕，站墨痕上挡墨雨；墨痕拖慢墨渍虫
  inkhall(map) {
    const state = { marks: [], rainT: 2.6, warn: null, slashHeld: false };
    return {
      state,
      enter() { state.marks.length = 0; state.rainT = 2.6; state.warn = null; state.slashHeld = false; },
      update(w, dt) {
        const g = w.game, p = g.player;
        if ((w.strikeTargets?.inkAttack || (p.slashSwingTimer > 0 && !state.slashHeld)) && !w.blocksCombatInput) {
          state.slashHeld = true;
          const mx = p.x + Math.cos(p.aimAngle) * 72, my = p.y + Math.sin(p.aimAngle) * 72;
          state.marks.push({ x: mx, y: my, life: 3.0, max: 3.0 });
          if (state.marks.length > 18) state.marks.shift();
          g.vfx?.addRing?.(mx, my, 46, "#9ad0ff", 3, 0.25);
        }
        if (p.slashSwingTimer <= 0) state.slashHeld = false;
        for (let i = state.marks.length - 1; i >= 0; i--) if ((state.marks[i].life -= dt) <= 0) state.marks.splice(i, 1);
        for (const e of g.enemies) {
          if (!e || e.isBoss) continue;
          const on = state.marks.some(m => Math.hypot(e.x - m.x, e.y - m.y) < 72);
          e.inkSlow = on ? 1 : 0;
          if (on) { e.vx *= Math.max(0, 1 - 1.5 * dt); e.vy *= Math.max(0, 1 - 1.5 * dt); }
        }
        if (state.rainT > 0) state.rainT -= dt;
        else if (!state.warn) state.warn = { x: p.x, y: p.y, t: 1.05 };
        if (state.warn) {
          state.warn.t -= dt;
          if (state.warn.t <= 0) {
            const onInk = state.marks.some(m => Math.hypot(p.x - m.x, p.y - m.y) < 68);
            if (!onInk) g.damagePlayer(13, state.warn.x, state.warn.y);
            else p.energy = Math.min(100, p.energy + 5);
            state.warn = null; state.rainT = 2.8;
          }
        }
      },
      below(w, ctx, t) {
        ctx.save();
        for (const m of state.marks) { const a = Math.min(1, m.life / m.max); ctx.globalAlpha = 0.35 + a * 0.4; ctx.fillStyle = "#101a34"; ctx.beginPath(); ctx.ellipse(m.x, m.y, 66, 40, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "#9ad0ff"; ctx.lineWidth = 3; ctx.stroke(); }
        if (state.warn) { const k = 1 - Math.max(0, state.warn.t) / 1.05; ctx.globalAlpha = 0.95; ctx.strokeStyle = "#9ad0ff"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(state.warn.x, state.warn.y, 108 * (0.55 + k * 0.45), 0, TAU); ctx.stroke(); ctx.fillStyle = "rgba(20,40,70,0.25)"; ctx.fill(); }
        ctx.restore();
      },
      screen(w, ctx, W, H) { if (state.warn) notice(ctx, W, H, "墨雨将至 · 站上墨痕", "#9ad0ff", 1, w); },
    };
  },
  // V0257 隐藏图 3：纸灯渡——砍亮纸灯浮出灯桥，灯灭前跑过断崖
  lantern(map) {
    const lamps = map.task.at.map(o => ({ x: o.x, y: o.y, lit: 0 }));
    const bridges = [
      [[80, 74], [102, 80]], [[166, 96], [190, 104]], [[254, 128], [272, 132]],
    ].map(([a, b]) => ({ ax: a[0] * U, ay: a[1] * U, bx: b[0] * U, by: b[1] * U }));
    const state = { lamps, slashHeld: false };
    const segDist = (x, y, b) => { const dx = b.bx - b.ax, dy = b.by - b.ay, t = Math.max(0, Math.min(1, ((x - b.ax) * dx + (y - b.ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - b.ax - dx * t, y - b.ay - dy * t); };
    map.playWalkable = (x, y, r) => bridges.some((b, i) => state.lamps[i] && state.lamps[i].lit > 0 && segDist(x, y, b) < 30 + r);
    return {
      state,
      enter() { for (const l of state.lamps) l.lit = 0; state.slashHeld = false; },
      update(w, dt) {
        const g = w.game, p = g.player;
        for (let i = 0; i < state.lamps.length; i++) if (state.lamps[i].lit > 0) state.lamps[i].lit = Math.max(0, state.lamps[i].lit - dt);
        const swing = p.slashSwingTimer > 0 && !state.slashHeld;
        state.slashHeld = p.slashSwingTimer > 0;
        if (w.blocksCombatInput) return;
        for (const [i, lamp] of state.lamps.entries()) {
          const contact = w.strikeTargets?.hits.has(map.task.at[i]);
          if (!contact && !(swing && Math.hypot(p.x - lamp.x, p.y - lamp.y) < 155)) continue;
          if (lamp.lit < 8.7) {
            g.audio?._tone?.(660, 1320, 0.2, "triangle", 0.18);
            g.vfx?.addRing?.(lamp.x, lamp.y, 110, "#ffd166", 5, 0.35);
          }
          lamp.lit = 9;
        }
      },
      below(w, ctx, t) {
        ctx.save();
        for (let i = 0; i < bridges.length; i++) {
          const b = bridges[i], lit = state.lamps[i]?.lit || 0, a = Math.min(1, lit / 1.5);
          ctx.lineCap = "round"; ctx.lineWidth = a > 0.05 ? 58 : 10; ctx.strokeStyle = a > 0.05 ? `rgba(255,209,102,${0.22 + a * 0.42})` : "rgba(120,160,180,0.18)";
          ctx.beginPath(); ctx.moveTo(b.ax, b.ay); ctx.lineTo(b.bx, b.by); ctx.stroke();
          if (a > 0.05) { ctx.strokeStyle = `rgba(255,244,200,${0.5 + a * 0.4})`; ctx.lineWidth = 4; ctx.setLineDash([16, 20]); ctx.lineDashOffset = -t * 80; ctx.beginPath(); ctx.moveTo(b.ax, b.ay); ctx.lineTo(b.bx, b.by); ctx.stroke(); ctx.setLineDash([]); }
        }
        for (const l of state.lamps) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = l.lit > 0 ? 0.85 : 0.18; ctx.drawImage(glow("#ffd166"), l.x - 120, l.y - 120, 240, 240); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.fillStyle = l.lit > 0 ? "#ffd166" : "#5f7480"; ctx.beginPath(); ctx.ellipse(l.x, l.y, 22, 30, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "#fff4c8"; ctx.lineWidth = 2.5; ctx.stroke(); }
        ctx.restore();
      },
      screen(w, ctx, W, H) { if (state.lamps.some(l => l.lit > 0)) notice(ctx, W, H, "灯桥亮了 · 灯灭前跑过去", "#ffd166", 1, w); },
    };
  },
};
function inPoly(p, x, y) { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; }
