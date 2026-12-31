// 每把兵器 × 三个角色各一招 Q。名字和打法照 docs/URGENT.md 的组合表。
// kind 五种：瞬间爆发、持续觉醒、混合、领域、蓄力释放。charge 是正常打架从空到满要多少秒；time 是持续多久。
// hold：长按瞄准，松手才放。line 是一条线，spot 是一块地方；power 0～1 是蓄了多少，perfect 是刚好蓄满那一下松手
import { ahead, at, away, awaken, barrage, blast, blinkCuts, cleave, field, gather, ghost, isHeavy, lineCut, nearest, skyfall, strike } from "./parts.js";
import { isOpen } from "../dagger-step.js";
import { glideTo } from "../glide.js";
import { alongLine } from "../right-click.js";
import { GUN_ULTS } from "./guns.js";
import { SHIELD_ULTS } from "./shields.js";
import { SWORD_ULTS } from "./swords.js";
import { WHIP_ULTS } from "./whip.js";

const ICE = "#bae6fd",
  GOLD = "#f5c451";
const line = (range, time = 0.8) => ({ kind: "line", range, time }),
  spot = (range, radius, time = 0.7) => ({ kind: "spot", range, radius, time });
const grow = u => (0.55 + 0.45 * u.power) * (u.perfect ? 1.2 : 1); // 蓄多少打多少，掐准再加两成
// 幻影从几个方向一起穿过同一个人
const cross = (game, u, count, damage, more = {}) => {
  const e = nearest(game, game.player, 460)[0],
    c = e || ahead(game.player, 120);
  for (let i = 0; i < count; i++)
    at(u, i * 0.07, () => {
      const a = u.aim + ((i * Math.PI) / count) * 1.7,
        x = c.x - Math.cos(a) * 110,
        y = c.y - Math.sin(a) * 110;
      ghost(game, u, x, y);
      game.vfx.addBeam(x, y, c.x + Math.cos(a) * 110, c.y + Math.sin(a) * 110, i % 2 ? ICE : u.color, 14, 0.26);
      for (const o of nearest(game, c, 120))
        if (alongLine({ x, y }, { x: x + Math.cos(a) * 220, y: y + Math.sin(a) * 220 }, o.r + 26)(o))
          strike(game, u, o, damage, { angle: a, ...more });
      game.audio.playSlash(2, i, game.weapon.style, { x, y });
    });
};
const behind = (game, reach) => {
  const p = game.player,
    e = nearest(game, p, reach)[0];
  if (!e) return;
  const a = Math.atan2(e.y - p.y, e.x - p.x),
    to = { x: e.x + Math.cos(a) * (e.r + 40), y: e.y + Math.sin(a) * (e.r + 40) };
  if (isOpen(game, to.x, to.y)) glideTo(p, to, 0.14, "dash");
};
// 熄火前把剩下的时间一次烧掉，三个角色的链锯都能这样收
const burnOut = (game, u) => {
  const left = u.left;
  u.left = 0;
  u.skipEnd = true;
  blast(game, u, game.player.x, game.player.y, 190, 110 + 62 * left, { shatter: true, push: 800, stun: 0.8 });
  game.audio.playRev();
  game.audio.playQuake(2);
};

export const ULTS = {
  ...SHIELD_ULTS,
  ...GUN_ULTS,
  ...SWORD_ULTS,
  ...WHIP_ULTS,
  katana: {
    kage: {
      name: "一瞬千斩",
      kind: "瞬间爆发",
      charge: 25,
      tip: "轻按穿过人群留下斩痕，收刀一起爆开；长按瞄准，一刀远距离贯穿",
      hold: line(640),
      begin(game, u) {
        if (u.held) {
          lineCut(game, u, { length: 640, width: 34, damage: 900 * grow(u), move: true, shatter: true });
          return;
        }
        game.slowMoTimer = Math.max(game.slowMoTimer, 0.4);
        blinkCuts(game, u, { count: 7, reach: 420, gap: 0.07, damage: 115 });
      },
    },
    shura: {
      name: "修罗断狱",
      kind: "混合",
      charge: 45,
      time: 6,
      tip: "正面重斩破甲，接着六秒狂暴拔刀，打中回血，收招再斩一刀",
      begin(game, u) {
        cleave(game, u, 210, 480);
        awaken(game, u, { haste: 1.35, damage: 1.15, leech: 1, extend: 0.6 });
      },
      end(game, u) {
        cleave(game, u, 230, 380);
      },
    },
    yuki: {
      name: "镜花水月",
      kind: "持续觉醒",
      charge: 40,
      time: 8,
      tip: "三道幻影跟着你一起挥刀，最后同时收刀，人落在目标背后",
      begin(game, u) {
        awaken(game, u, { echo: { count: 3, power: 0.22 }, right: 1.6 });
      },
      end(game, u) {
        cross(game, u, 3, 130, { chill: 1.4 });
        behind(game, 420);
      },
    },
  },
  daggers: {
    kage: {
      name: "极影十六斩",
      kind: "瞬间爆发",
      charge: 28,
      tip: "锁住一群人来回穿梭十六刀，打在破绽上更疼",
      begin(game, u) {
        blinkCuts(game, u, { count: 16, reach: 460, gap: 0.045, damage: 58, wait: 0.18 });
      },
    },
    shura: {
      name: "修罗乱舞",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "出手快一半，影步恢复快一倍，每杀一个多撑一会儿",
      begin(game, u) {
        awaken(game, u, { haste: 1.55, right: 2, leech: 1, extend: 0.8 });
      },
      end(game, u) {
        cleave(game, u, 170, 400);
      },
    },
    yuki: {
      name: "千面幻舞",
      kind: "持续觉醒",
      charge: 40,
      time: 8,
      tip: "四道幻影从不同方向学你出手，最后一起穿过目标",
      begin(game, u) {
        awaken(game, u, { echo: { count: 4, power: 0.17 }, right: 1.6 });
      },
      end(game, u) {
        cross(game, u, 4, 110, { chill: 1.2 });
      },
    },
  },
  scythe: {
    kage: {
      name: "断魂圆舞",
      kind: "混合",
      charge: 40,
      time: 3.2,
      tip: "边走边转，把人卷进来，最后一圈破甲",
      begin(game, u) {
        field(game, u, { follow: "player", radius: 200, every: 0.2, damage: 45, pull: 170, art: "whirl" });
      },
      end(game, u) {
        blast(game, u, game.player.x, game.player.y, 235, 480, { shatter: true, push: 760 });
      },
    },
    shura: {
      name: "血狱收割",
      kind: "混合",
      charge: 45,
      time: 7,
      tip: "巨镰横扫，之后刃更长、打中回血，残血的直接收走",
      begin(game, u) {
        cleave(game, u, 300, 420, { push: -200 });
        awaken(game, u, { range: 1.3, damage: 1.25, leech: 2, execute: 0.18 });
      },
      end(game, u) {
        cleave(game, u, 320, 480);
      },
    },
    yuki: {
      name: "冥月葬歌",
      kind: "领域",
      charge: 35,
      time: 7,
      tip: "脚下铺开月蚀，敌人脚底不断升起镰刃",
      begin(game, u) {
        const f = field(game, u, { radius: 270, every: 0.5, art: "eclipse", chill: 1 });
        f.onTick = () => {
          for (const e of nearest(game, f, f.radius).slice(0, 4)) {
            u.sprouts.push({ x: e.x, y: e.y, t: 0, life: 0.45, art: "scythe" });
            strike(game, u, e, 82, { chill: 1, push: 0 });
          }
        };
      },
    },
  },
  lance: {
    kage: {
      name: "贯星一线",
      kind: "蓄力释放",
      charge: 30,
      tip: "长按蓄电，越久射得越远越疼，掐准松手有雷",
      hold: line(1200, 0.9),
      begin(game, u) {
        const length = 500 + 700 * u.power;
        lineCut(game, u, { length, width: 30 + 16 * u.power, damage: 830 * grow(u), color: u.perfect ? GOLD : u.color, shatter: true });
        game.audio.playLaser();
        if (u.perfect)
          for (const e of nearest(game, ahead(game.player, length * 0.5), length * 0.6).slice(0, 4)) {
            game.vfx.addBolt(e.x, e.y - 260, e.x, e.y, GOLD, 6, 0.3);
            strike(game, u, e, 120, { stun: 0.8 });
          }
      },
    },
    shura: {
      name: "破军龙枪",
      kind: "蓄力释放",
      charge: 32,
      tip: "挺枪冲过去，把轻的一路顶走，末段下砸",
      hold: line(540, 0.7),
      begin(game, u) {
        const p = game.player,
          wall = game.enemies
            .filter(e => e.hp > 0 && isHeavy(e) && alongLine(p, ahead(p, 540), e.r + 30)(e))
            .sort((a, b) => away(a, p) - away(b, p))[0],
          reach = Math.min(340 + 200 * u.power, wall ? Math.max(60, away(wall, p) - wall.r - 20) : Infinity); /* 顶到重的就停在他面前 */
        u.safe = 0.8;
        const carried = game.enemies.filter(
          e =>
            e.hp > 0 &&
            !isHeavy(e) &&
            Math.abs(Math.atan2(Math.sin(Math.atan2(e.y - p.y, e.x - p.x) - u.aim), Math.cos(Math.atan2(e.y - p.y, e.x - p.x) - u.aim))) < 0.5 &&
            away(e, p) < reach,
        );
        lineCut(game, u, { length: reach + (wall ? wall.r + 40 : 0), width: 46, damage: 300 * grow(u), move: true, push: 0, stun: 0.9 });
        const end = p.glide?.to || p;
        carried.forEach((e, i) => {
          if (e.hp > 0) glideTo(e, { x: end.x + Math.cos(u.aim) * 60, y: end.y + Math.sin(u.aim) * 60 + (i - carried.length / 2) * 14 }, 0.18);
        });
        at(u, 0.3, () => {
          const o = ahead(p, 50);
          blast(game, u, o.x, o.y, 175, 680 * grow(u), { shatter: true, push: 800, stun: 1 });
          game.audio.playQuake(2);
        });
      },
    },
    yuki: {
      name: "万枪霜阵",
      kind: "领域",
      charge: 35,
      time: 3.2,
      tip: "冰矛一排一排落下，封住前面的路",
      hold: spot(520, 200, 0.5),
      begin(game, u) {
        const o = u.spot,
          across = u.aim + Math.PI / 2;
        for (let row = 0; row < 5; row++)
          for (let i = -2; i <= 2; i++)
            skyfall(game, u, {
              x: o.x + Math.cos(across) * i * 74 + Math.cos(u.aim) * (row - 2) * 58,
              y: o.y + Math.sin(across) * i * 74 + Math.sin(u.aim) * (row - 2) * 58,
              radius: 62,
              delay: 0.35 + row * 0.5 + Math.abs(i) * 0.04,
              damage: 150,
              art: "lance",
              chill: 1.6,
              push: 0,
              stun: 0.3,
            });
      },
    },
  },
  chakram: {
    kage: {
      name: "轨道切割",
      kind: "领域",
      charge: 35,
      time: 7,
      tip: "刀阵跟着准星走，再按一次收拢绞杀",
      begin(game, u) {
        u.ring = field(game, u, { x: u.spot.x, y: u.spot.y, follow: "mouse", radius: 115, every: 0.25, damage: 30, art: "blades", count: 6 });
      },
      again(game, u) {
        Object.assign(u.ring, { radius: 62, every: 0.1, damage: 42, tight: true });
        u.left = 0.8;
      },
      end(game, u) {
        blast(game, u, u.ring.x, u.ring.y, 130, 300, { shatter: true });
      },
    },
    shura: {
      name: "赤轮绞肉机",
      kind: "持续觉醒",
      charge: 35,
      time: 7,
      tip: "刀轮贴着身子转，跑得越快越疼，再按一次全部甩出去",
      begin(game, u) {
        awaken(game, u, { speed: 1.25, leech: 1 });
        const p = game.player;
        u.ring = field(game, u, { follow: "player", radius: 125, every: 0.2, art: "blades", count: 5 });
        u.ring.onTick = f => {
          for (const e of nearest(game, f, f.radius))
            strike(game, u, e, 18 + 16 * Math.min(1.4, Math.hypot(p.vx, p.vy) / 340), { crit: false, push: 40 });
        };
      },
      again(game, u) {
        u.left = 0;
      },
      end(game, u) {
        blast(game, u, game.player.x, game.player.y, 250, 320, { push: 800 });
      },
    },
    yuki: {
      name: "月轮结界",
      kind: "领域",
      charge: 35,
      time: 8,
      tip: "三个月轮围成结界，穿过连线就受伤、变慢，再按一次收拢冻住",
      begin(game, u) {
        u.ring = field(game, u, { x: u.spot.x, y: u.spot.y, radius: 200, every: 0.3, art: "wheels" });
        u.ring.onTick = f => {
          for (const e of nearest(game, f, f.radius + 20))
            strike(game, u, e, away(e, f) > f.radius * 0.35 ? 34 : 18, { chill: 1, crit: false, push: 0 });
        };
      },
      again(game, u) {
        u.left = 0;
      },
      end(game, u) {
        blast(game, u, u.ring.x, u.ring.y, 210, 330, { chill: 2.4, stun: 1, push: -260, color: ICE });
      },
    },
  },
  gauntlets: {
    kage: {
      name: "寸劲崩星",
      kind: "瞬间爆发",
      charge: 25,
      tip: "贴身一寸拳打穿护甲，半秒后劲力在里面炸开",
      begin(game, u) {
        const p = game.player,
          e = nearest(game, p, 280)[0];
        u.safe = 1.1;
        if (e) {
          p.aimAngle = u.aim = Math.atan2(e.y - p.y, e.x - p.x);
          const near = Math.max(0, away(e, p) - e.r - 46),
            to = ahead(p, near);
          if (near > 20 && isOpen(game, to.x, to.y)) glideTo(p, to, 0.12, "dash");
        }
        at(u, 0.14, () => {
          const o = ahead(p, 60);
          p.slashSwingTimer = 0.22;
          blast(game, u, o.x, o.y, 80, 250, { shatter: true, push: 0, stun: 1 });
          game.audio.playWallSlam();
        });
        at(u, 0.75, () => {
          const o = e && e.hp > 0 ? e : ahead(p, 90);
          blast(game, u, o.x, o.y, 150, 600, { push: 1000, color: GOLD });
          game.audio.playQuake(2);
        });
      },
    },
    shura: {
      name: "百裂霸拳",
      kind: "混合",
      charge: 42,
      time: 5,
      tip: "连拳往前推，最后一拳轰飞撞墙，之后拳劲攒得更快",
      begin(game, u) {
        u.left += 1.1;
        barrage(game, u, { count: 14, gap: 0.07, reach: 130, damage: 48, advance: 46, last: { damage: 420, push: 1500 } });
        awaken(game, u, { haste: 1.25, leech: 1, right: 1.4 });
      },
    },
    yuki: {
      name: "八方幻拳",
      kind: "瞬间爆发",
      charge: 28,
      tip: "八道幻影围上去打出拳印，最后一起引爆",
      begin(game, u) {
        const p = game.player,
          foes = nearest(game, p, 380),
          e = foes[0];
        u.safe = 1.2;
        const c = e || ahead(p, 130);
        for (let i = 0; i < 8; i++)
          at(u, i * 0.08, () => {
            const a = ((i * Math.PI) / 4) * 3,
              x = c.x + Math.cos(a) * 74,
              y = c.y + Math.sin(a) * 74;
            ghost(game, u, x, y);
            game.vfx.addSlash({
              x: c.x,
              y: c.y,
              angle: a + Math.PI,
              arc: 1.4,
              radius: 60,
              dir: 1,
              color: u.color,
              core: "#ffffff",
              width: 20,
              life: 0.18,
            });
            for (const o of nearest(game, c, 80)) strike(game, u, o, 62, { angle: a + Math.PI, stun: 0.5, push: 0 });
            game.audio.playWallSlam();
          });
        at(u, 0.95, () => {
          blast(game, u, c.x, c.y, 170, 440, { shatter: true, chill: 1.5, color: ICE });
          game.audio.playQuake(1);
        });
      },
    },
  },
  anchor: {
    kage: {
      name: "天锁贯地",
      kind: "蓄力释放",
      charge: 30,
      tip: "长按选地方，锚链把自己拽过去，落地砸开",
      hold: spot(480, 200),
      begin(game, u) {
        const p = game.player;
        u.safe = 0.8;
        if (isOpen(game, u.spot.x, u.spot.y)) glideTo(p, u.spot, 0.26, "leap");
        game.vfx.addBeam(p.x, p.y, u.spot.x, u.spot.y, u.color, 10, 0.26);
        at(u, 0.28, () => {
          blast(game, u, p.x, p.y, 200, 1000 * grow(u), { shatter: true, stun: 1.2, push: 600 });
          game.audio.playQuake(2);
        });
      },
    },
    shura: {
      name: "深渊处刑",
      kind: "混合",
      charge: 40,
      tip: "把轻的全拖到身边，抡锚连砸四下，末击最重",
      begin(game, u) {
        const p = game.player;
        u.safe = 1.9;
        gather(game, 430, 2.4);
        for (let i = 0; i < 5; i++)
          at(u, 0.3 + i * 0.29, () => {
            p.slashSwingTimer = 0.22;
            p.bladeSide = i % 2 ? 1 : -1;
            p.comboStep = i % 3;
            const o = ahead(p, 50);
            blast(game, u, o.x, o.y, i === 4 ? 230 : 180, i === 4 ? 480 : 190, { shatter: i === 4, push: i === 4 ? 1000 : 30, stun: 0.8 });
            game.audio.playQuake(i === 4 ? 2 : 0);
          });
      },
    },
    yuki: {
      name: "永冻深海",
      kind: "蓄力释放",
      charge: 32,
      tip: "长按选地方，冰链先捆住里面的人，巨锚再从天上落下来",
      hold: spot(540, 200),
      begin(game, u) {
        const o = u.spot;
        for (const e of nearest(game, o, 200)) {
          e.chillTimer = Math.max(e.chillTimer || 0, 2.2);
          if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, 1.4);
          game.vfx.addBeam(o.x, o.y, e.x, e.y, ICE, 7, 0.5);
        }
        skyfall(game, u, { ...o, radius: 200, delay: 0.9, damage: 1050 * grow(u), art: "anchor", shatter: true, chill: 2, color: ICE });
      },
    },
  },
  bow: {
    kage: {
      name: "百步穿星",
      kind: "瞬间爆发",
      charge: 25,
      tip: "同时锁住几个人，八箭连发，专找破绽",
      begin(game, u) {
        const p = game.player;
        u.safe = 0.9;
        for (let i = 0; i < 8; i++)
          at(u, i * 0.08, () => {
            const list = nearest(game, p, 760),
              e = list[i % Math.min(5, Math.max(1, list.length))],
              a = e ? Math.atan2(e.y - p.y, e.x - p.x) : p.aimAngle + (i - 3.5) * 0.1,
              end = e || ahead(p, 700);
            game.vfx.addBeam(p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 24, end.x, end.y, i % 2 ? GOLD : u.color, 11, 0.2);
            game.audio.playSlash(2, i, "bow", { x: p.x, y: p.y });
            if (e) strike(game, u, e, 108, { angle: a, push: 120, shatter: i === 7 });
          });
      },
    },
    shura: {
      name: "裂弦狂射",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "拉弓快一倍多，每一箭都炸开",
      begin(game, u) {
        awaken(game, u, { haste: 2.2, leech: 1, extend: 0.7 });
        u.burst = { radius: 95, damage: 70 };
      },
      end(game, u) {
        cross(game, u, 3, 130);
      },
    },
    yuki: {
      name: "极寒箭域",
      kind: "领域",
      charge: 35,
      time: 6,
      tip: "长按选地方落下箭雨，站在里面拉弓更快，最后冻住的一起碎开",
      hold: spot(560, 230, 0.5),
      begin(game, u) {
        awaken(game, u, { haste: 1.6 });
        u.ring = field(game, u, { x: u.spot.x, y: u.spot.y, radius: 230, every: 0.3, damage: 38, chill: 1.4, art: "rain" });
      },
      end(game, u) {
        blast(game, u, u.ring.x, u.ring.y, 240, 380, { chill: 0, stun: 1, color: ICE, push: 200 });
      },
    },
  },
  greatsword: {
    kage: {
      name: "借势断江",
      kind: "混合",
      charge: 30,
      time: 1.8,
      tip: "架剑站定，谁先出手就反手劈开谁；没人来，就自己劈下去",
      begin(game, u) {
        u.safe = 2;
        u.stance = true; // 架着不动，画在 hero-anim.js
        game.audio.playGuardReady();
      },
      step(game, u) {
        const p = game.player;
        p.slashCd = Math.max(p.slashCd, 0.1);
        p.vx *= 0.8; p.vy *= 0.8;
        const e = nearest(game, p, 170).find(o => o.state === "windup" || o.state === "lunge"),
          shot = game.bullets.some(b => !b.friendly && Math.hypot(b.x - p.x, b.y - p.y) < 90);
        if (u.t < 0.25 || (!e && !shot)) return;
        if (e) p.aimAngle = Math.atan2(e.y - p.y, e.x - p.x);
        u.answered = true;
        u.left = 0;
      },
      end(game, u) {
        const p = game.player, power = u.answered ? 1 : 0.7;
        u.stance = false;
        u.aim = p.aimAngle;
        p.slashSwingTimer = 0.22; p.comboStep = 0;
        lineCut(game, u, { length: 560, width: 40, damage: 860 * power, shatter: true, stun: 0.8, color: u.answered ? GOLD : u.color });
        game.audio.playQuake(2);
      },
    },
    shura: {
      name: "断头台",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "七秒里蓄力快一倍，打中回血，残血的直接斩了，每杀一个多撑一会儿",
      begin(game, u) {
        awaken(game, u, { haste: 1.2, leech: 1, extend: 0.8, execute: 0.18 });
        u.heaveSpeed = 2;
      },
      end(game, u) {
        cleave(game, u, 260, 430);
      },
    },
    yuki: {
      name: "迟来的剑",
      kind: "混合",
      charge: 38,
      time: 7,
      tip: "走过的地方留下剑痕，最多八道，再按一次或时间到了一起落下来，最后一剑落在脚边，最大",
      begin(game, u) {
        u.scars = [];
        u.trail = 0;
      },
      step(game, u, dt) {
        const p = game.player, last = u.scars.at(-1);
        if ((u.trail -= dt) > 0 || u.scars.length >= 8 || (last && away(last, p) < 60)) return;
        u.trail = 0.3;
        const scar = { x: p.x, y: p.y, t: 0, life: 99, art: "spike", spike: true };
        u.scars.push(scar);
        u.sprouts.push(scar);
        game.vfx.spawnSparks(p.x, p.y, 6, ICE);
      },
      again(game, u) {
        u.left = 0;
      },
      end(game, u) {
        const { x, y } = game.player, falls = [...u.scars.slice(0, 7).map(o => ({ x: o.x, y: o.y, radius: 105 })), { x, y, radius: 150 }]; // 站着没动也有最后这一剑
        u.sprouts = u.sprouts.filter(o => !o.spike);
        falls.forEach((o, i) => skyfall(game, u, { ...o, delay: 0.18 + i * 0.07, damage: 240, art: "lance", chill: 1.6, push: 60, stun: 0.5, color: ICE }));
      },
    },
  },
  hammer: {
    kage: {
      name: "天坠破甲",
      kind: "瞬间爆发",
      charge: 28,
      tip: "轻按就地砸，长按选落点跳过去，锤心最疼",
      hold: spot(440, 230),
      begin(game, u) {
        const p = game.player,
          land = u.held && isOpen(game, u.spot.x, u.spot.y);
        u.safe = 0.9;
        if (land) glideTo(p, u.spot, 0.3, "leap");
        at(u, land ? 0.32 : 0.14, () => {
          p.slashSwingTimer = 0.22;
          blast(game, u, p.x, p.y, 240, 420, { push: 700, stun: 0.8 });
          blast(game, u, p.x, p.y, 95, 530, { shatter: true, quiet: true, push: 200, stun: 1.2 });
          game.audio.playQuake(2);
        });
      },
    },
    shura: {
      name: "炼狱四重奏",
      kind: "瞬间爆发",
      charge: 30,
      time: 3.4,
      tip: "连砸四下，一下比一下重，最后撕开熔岩",
      begin(game, u) {
        const p = game.player;
        u.safe = 1.9;
        [
          [120, 130],
          [160, 190],
          [205, 260],
          [270, 440],
        ].forEach(([radius, damage], i) =>
          at(u, 0.12 + i * 0.4, () => {
            p.slashSwingTimer = 0.22;
            const o = ahead(p, 40);
            blast(game, u, o.x, o.y, radius, damage, { push: i === 3 ? 900 : 60, stun: 0.6, shatter: i === 3 });
            game.audio.playQuake(Math.min(2, i));
            if (i === 3) field(game, u, { x: o.x, y: o.y, radius: 190, every: 0.3, damage: 16, art: "lava" });
          }),
        );
      },
    },
    yuki: {
      name: "冰川崩塌",
      kind: "领域",
      charge: 32,
      time: 5,
      tip: "砸出一片冰刺，再按一次全部引爆",
      begin(game, u) {
        const p = game.player;
        u.spikes = [];
        for (let i = 0; i < 7; i++)
          at(u, i * 0.07, () => {
            const d = 70 + i * 46,
              a = u.aim + (i % 2 ? 0.3 : -0.3) * Math.min(1, i / 2),
              x = u.from.x + Math.cos(a) * d,
              y = u.from.y + Math.sin(a) * d;
            if (!isOpen(game, x, y)) return;
            u.spikes.push({ x, y });
            u.sprouts.push({ x, y, t: 0, life: 99, art: "spike", spike: true });
            blast(game, u, x, y, 74, 90, { chill: 1.6, push: 0, stun: 0.6, color: ICE });
          });
        p.slashSwingTimer = 0.22;
        game.audio.playQuake(1);
      },
      again(game, u) {
        u.left = 0;
      },
      end(game, u) {
        u.spikes.forEach((o, i) => at(u, i * 0.05, () => blast(game, u, o.x, o.y, 125, 235, { chill: 1, push: 260, color: ICE })));
        u.sprouts = u.sprouts.filter(o => !o.spike);
        game.audio.playShieldBreak();
      },
    },
  },
  chainsaw: {
    kage: {
      name: "寸光走锯",
      kind: "持续觉醒",
      charge: 40,
      time: 6,
      tip: "穿过三个人再开锯，跑得更快，锯在破绽上能多撑一会儿，再按一次提前引爆",
      begin(game, u) {
        u.free = true;
        blinkCuts(game, u, { count: 3, reach: 420, gap: 0.09, damage: 100, wait: 0.12 });
        awaken(game, u, { speed: 1.35, damage: 1.35 });
        u.precise = 0.05;
      },
      again: burnOut,
      end(game, u) {
        blast(game, u, game.player.x, game.player.y, 170, 320);
      },
    },
    shura: {
      name: "炼狱引擎",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "解开引擎限制，不费油、不过热，每杀一个多撑一会儿，再按一次提前引爆",
      begin(game, u) {
        u.free = true;
        awaken(game, u, { damage: 1.5, leech: 1, extend: 0.9, speed: 1.15 });
        game.audio.playRev();
      },
      again: burnOut,
      end(game, u) {
        blast(game, u, game.player.x, game.player.y, 190, 320, { push: 800 });
      },
    },
    yuki: {
      name: "双影霜锯",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "两道幻影一起锯，走过的地方结霜，再按一次提前引爆",
      begin(game, u) {
        u.free = true;
        awaken(game, u, { echo: { count: 2, power: 0.3 }, speed: 1.15 });
        u.trail = 0;
      },
      step(game, u, dt) {
        if ((u.trail -= dt) > 0) return;
        u.trail = 0.35;
        field(game, u, { radius: 62, every: 0.35, damage: 14, chill: 1.2, art: "frost", life: 1.8 });
      },
      again: burnOut,
      end(game, u) {
        blast(game, u, game.player.x, game.player.y, 180, 320, { chill: 2, color: ICE });
      },
    },
  },
};
export const ultOf = (weaponId, hero) => (ULTS[weaponId] || ULTS.katana)[hero] || ULTS[weaponId]?.kage || ULTS.katana.kage;
