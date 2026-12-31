// 拿盾的兵器的大招。写法和 table.js 一样
import { isOpen } from "../dagger-step.js";
import { inFront } from "../guard.js";
import { clearBullets, inCircle } from "../right-click.js";
import { glideTo } from "../glide.js";
import { at, away, awaken, blast, cleave, field, gather, isHeavy, lasting, lineCut, nearest, strike } from "./parts.js";

const JADE = "#5fe0b4", IRON = "#8ea6ff", ICE = "#bae6fd", TAU = Math.PI * 2;

// 盾墙：站在哪、朝哪、多宽。o 离墙多远（正的是墙外面，朝敌人那边）
const RAMPART = { ahead: 78, half: 150, thick: 46 };
const beyond = (f, o) => (o.x - f.x) * Math.cos(f.aim) + (o.y - f.y) * Math.sin(f.aim);
const along = (f, o) => Math.abs((o.y - f.y) * Math.cos(f.aim) - (o.x - f.x) * Math.sin(f.aim));

export const SHIELD_ULTS = {
  swordshield: {
    kage: {
      name: "借力打力",
      kind: "混合",
      charge: 28,
      time: 2.6,
      tip: "架盾站定，挡下几下就还回去几剑；再按一次提前还手",
      begin(game, u) {
        Object.assign(u, { safe: 2.8, stance: true, taken: 0, caught: new Set() });
        game.audio.playGuardReady();
      },
      step(game, u) {
        const p = game.player;
        p.slashCd = Math.max(p.slashCd, 0.1);
        p.vx *= 0.85; p.vy *= 0.85;
        const shots = clearBullets(game, inCircle(p.x, p.y, 110)).length,
          foes = nearest(game, p, 130).filter(e => e.state === "lunge" && !u.caught.has(e));
        for (const e of foes) {
          u.caught.add(e);
          if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, 0.6);
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          if (!isHeavy(e)) { e.vx += Math.cos(a) * 420; e.vy += Math.sin(a) * 420; }
        }
        if (!shots && !foes.length) return;
        u.taken = Math.min(6, u.taken + foes.length + shots * 0.5);
        game.audio.playGuard(0.2);
        game.vfx.addRing(p.x, p.y, 70 + u.taken * 8, JADE, 4, 0.22);
      },
      again(game, u) {
        u.left = 0;
      },
      end(game, u) {
        u.stance = false;
        const p = game.player, count = 4 + Math.floor(u.taken);
        u.safe = Math.max(u.safe, count * 0.09 + 0.2);
        for (let i = 0; i < count; i++)
          at(u, i * 0.09, () => {
            const foes = nearest(game, p, 440), e = foes[i % Math.max(1, foes.length)], aim = e ? Math.atan2(e.y - p.y, e.x - p.x) : p.aimAngle;
            p.slashSwingTimer = 0.13; p.comboStep = 1;
            lineCut(game, u, { length: 440, width: 26, damage: 165, aim, color: i % 2 ? "#ffffff" : JADE });
            game.audio.playSlash(i % 3, i, game.weapon.style, { x: p.x, y: p.y });
          });
      },
    },
    shura: {
      name: "盾墙推进",
      kind: "混合",
      charge: 36,
      time: 1.5,
      tip: "顶着盾往前冲，一路上的人都推着走，最后狠狠撞开",
      begin(game, u) {
        Object.assign(u, { safe: 2, leech: 2, tick: 0 });
        game.audio.playDash(true);
      },
      step(game, u, dt) {
        const p = game.player, cos = Math.cos(u.aim), sin = Math.sin(u.aim);
        p.slashCd = Math.max(p.slashCd, 0.1);
        const foes = nearest(game, p, 96).filter(e => inFront({ x: p.x, y: p.y, aimAngle: u.aim }, e.x, e.y, 1.25)),
          stuck = foes.some(e => isHeavy(e) && away(e, p) < p.r + e.r + 26); // 推不动的，就顶在他身上磨，不从他身上穿过去
        p.vx = stuck ? 0 : cos * 430; p.vy = stuck ? 0 : sin * 430;
        for (const e of foes) if (!isHeavy(e) && isOpen(game, e.x + cos * 14, e.y + sin * 14)) { e.vx = cos * 440; e.vy = sin * 440; }
        clearBullets(game, b => Math.hypot(b.x - p.x, b.y - p.y) < 90);
        if ((u.tick -= dt) > 0) return;
        u.tick = 0.16;
        lasting(u, () => { for (const e of foes) strike(game, u, e, 62, { angle: u.aim, crit: false, stun: 0.4 }); });
        const o = { x: p.x + cos * 40, y: p.y + sin * 40 };
        game.vfx.addSlash({ ...o, angle: u.aim, arc: 2.2, radius: 64, dir: 1, color: u.color, core: "#ffffff", width: 26, life: 0.18 });
        if (foes.length) { game.audio.playGuard(0.4); game.vfx.addShake(5, cos, sin); }
      },
      end(game, u) {
        cleave(game, u, 250, 470, { push: 980, stun: 1 });
        game.audio.playQuake(2);
      },
    },
    yuki: {
      name: "镜盾",
      kind: "领域",
      charge: 36,
      time: 6,
      tip: "三面冰镜绕着你转，飞来的子弹照原样打回去，靠近的人会冻慢，最后一起炸开",
      begin(game, u) {
        awaken(game, u, { haste: 1.15 });
        const mirrors = field(game, u, { art: "mirrors", follow: "player", radius: 118, every: 0.3 });
        mirrors.onTick = f => {
          for (const e of nearest(game, f, f.radius)) strike(game, u, e, 30, { chill: 0.9, crit: false, push: 40 });
        };
      },
      step(game, u) {
        const p = game.player;
        for (const b of clearBullets(game, inCircle(p.x, p.y, 130))) {
          const e = nearest(game, b, 520)[0], a = e ? Math.atan2(e.y - b.y, e.x - b.x) : Math.atan2(b.y - p.y, b.x - p.x), far = e ? Math.hypot(e.x - b.x, e.y - b.y) : 260;
          game.vfx.addBeam(b.x, b.y, b.x + Math.cos(a) * far, b.y + Math.sin(a) * far, ICE, 9, 0.2);
          if (e) strike(game, u, e, 95, { angle: a, chill: 0.9 });
          game.audio.playGuard(0.1);
        }
      },
      end(game, u) {
        const p = game.player;
        for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + p.aimAngle; blast(game, u, p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 90, 130, 170, { chill: 1.6, stun: 0.4, quiet: i > 0, color: ICE }); }
        game.audio.playExecute();
      },
    },
  },
  bulwark: {
    kage: {
      name: "定军",
      kind: "领域",
      charge: 34,
      time: 5,
      tip: "把盾插在身前成一堵墙，人过不来、子弹打不穿；再按一次整面墙推出去",
      begin(game, u) {
        const p = game.player;
        awaken(game, u, { haste: 1.2 });
        u.wall = field(game, u, { art: "rampart", x: p.x + Math.cos(u.aim) * RAMPART.ahead, y: p.y + Math.sin(u.aim) * RAMPART.ahead, radius: RAMPART.half, aim: u.aim, every: 0.3 });
        u.wall.onTick = f => {
          for (const e of nearest(game, f, f.radius + 30)) if (Math.abs(beyond(f, e)) < RAMPART.thick + e.r && along(f, e) < f.radius) strike(game, u, e, 34, { angle: f.aim, crit: false, push: 260, stun: 0.3 });
        };
        blast(game, u, u.wall.x, u.wall.y, 170, 160, { stun: 0.6 });
        game.audio.playQuake(1);
      },
      step(game, u) {
        const f = u.wall;
        clearBullets(game, b => Math.abs(beyond(f, b)) < 34 && along(f, b) < f.radius);
        for (const e of nearest(game, f, f.radius + 40)) { // 挡在外面的过不来
          const d = beyond(f, e), gap = RAMPART.thick * 0.5 + e.r;
          if (isHeavy(e) || along(f, e) > f.radius || d < 0 || d > gap) continue;
          const x = e.x + Math.cos(f.aim) * (gap - d), y = e.y + Math.sin(f.aim) * (gap - d);
          if (isOpen(game, x, y)) { e.x = x; e.y = y; }
        }
      },
      again(game, u) {
        u.left = 0;
      },
      end(game, u) {
        const { x, y, aim } = u.wall;
        for (let i = 0; i < 3; i++) at(u, i * 0.09, () => blast(game, u, x + Math.cos(aim) * (50 + i * 95), y + Math.sin(aim) * (50 + i * 95), 135, 190, { push: 900, stun: 0.8, shatter: true, quiet: i === 1, color: IRON }));
        game.audio.playQuake(2);
      },
    },
    shura: {
      name: "攻城",
      kind: "瞬间爆发",
      charge: 30,
      tip: "顶着盾一路撞过去，沿路的人全带走；撞上墙，再震一次",
      begin(game, u) {
        const p = game.player, cos = Math.cos(u.aim), sin = Math.sin(u.aim), k = [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12].find(n => isOpen(game, p.x + cos * 430 * n, p.y + sin * 430 * n)) ?? 0, run = 0.42, seen = new Set();
        Object.assign(u, { safe: 1.4, leech: 4 });
        if (k) glideTo(p, { x: p.x + cos * 430 * k, y: p.y + sin * 430 * k }, run, "dash");
        game.audio.playDash(true);
        for (let i = 0; i < 9; i++)
          at(u, (i / 8) * run, () => {
            for (const e of nearest(game, p, 92)) {
              if (seen.has(e)) continue;
              seen.add(e);
              strike(game, u, e, 300, { angle: u.aim, push: 520, stun: 0.8 });
            }
            for (const e of seen) { // 顶在盾前面一起走
              const to = { x: p.x + cos * (p.r + e.r + 26), y: p.y + sin * (p.r + e.r + 26) };
              if (e.hp > 0 && !isHeavy(e) && away(e, to) < 130 && isOpen(game, to.x, to.y)) { e.x += (to.x - e.x) * 0.5; e.y += (to.y - e.y) * 0.5; }
            }
            clearBullets(game, inCircle(p.x, p.y, 90));
          });
        at(u, run + 0.05, () => { cleave(game, u, 240, 380, { push: 900 }); game.audio.playQuake(2); });
        if (k < 1) at(u, run + 0.24, () => { blast(game, u, p.x + cos * 40, p.y + sin * 40, 230, 260, { stun: 1, shatter: true }); game.audio.playQuake(2); });
      },
    },
    yuki: {
      name: "四面壁",
      kind: "领域",
      charge: 38,
      time: 6,
      tip: "四面盾影绕着你转，挡子弹、撞开靠近的人，最后一起合拢",
      begin(game, u) {
        const walls = field(game, u, { art: "panes", follow: "player", radius: 126, every: 0.3 });
        walls.onTick = f => {
          for (const e of nearest(game, f, f.radius)) strike(game, u, e, 34, { chill: 0.9, crit: false, push: 200 });
        };
      },
      step(game) {
        clearBullets(game, inCircle(game.player.x, game.player.y, 126));
      },
      end(game, u) {
        const p = game.player;
        gather(game, 260, TAU * 0.9);
        u.safe = Math.max(u.safe, 0.4);
        at(u, 0.26, () => { blast(game, u, p.x, p.y, 190, 460, { chill: 2, push: 300, stun: 0.6, shatter: true, color: ICE }); game.audio.playQuake(2); });
      },
    },
  },
};
