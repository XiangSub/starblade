// 双铳的大招。写法和 table.js 一样
import { away, awaken, field, lineCut, nearest, strike } from "./parts.js";

const STAR = "#ff8fb0", ICE = "#bae6fd", GOLD = "#ffd166", TAU = Math.PI * 2;
const grow = u => (0.55 + 0.45 * u.power) * (u.perfect ? 1.2 : 1); // 蓄多少打多少，掐准再加两成

export const GUN_ULTS = {
  pistols: {
    kage: {
      name: "并星一炮",
      kind: "蓄力释放",
      charge: 28,
      tip: "两把枪并成一门炮，长按瞄准，一炮打穿整条线；轻按是三连炮",
      hold: { kind: "line", range: 900, time: 0.9 },
      begin(game, u) {
        const p = game.player, shots = u.held ? 1 : 3;
        for (let i = 0; i < shots; i++)
          u.jobs.push({ t: i * 0.16, run: () => {
            const aim = u.held ? u.aim : p.aimAngle;
            p.slashSwingTimer = 0.22;
            if (p.guns) p.guns.kick = [1, 1];
            lineCut(game, u, { length: 900, width: u.held ? 46 : 26, damage: u.held ? 980 * grow(u) : 270, aim, shatter: true, color: i % 2 ? "#ffffff" : GOLD });
            p.vx -= Math.cos(aim) * (u.held ? 420 : 160); p.vy -= Math.sin(aim) * (u.held ? 420 : 160);
            game.audio.playGun(true);
            game.audio.playLaser();
          } });
      },
    },
    shura: {
      name: "不歇火",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "七秒里不用换弹，射得更快，打中回血，杀一个多撑一会儿",
      begin(game, u) {
        awaken(game, u, { haste: 1.35, leech: 0.8, extend: 0.7 });
        u.endless = true;
        game.player.slashSwingTimer = 0.13; // 枪先拔出来
        const s = game.player.guns;
        if (s) Object.assign(s, { reload: 0, tried: false, ammo: Math.max(1, s.ammo), hot: true });
      },
      end(game, u) {
        for (let i = 0; i < 12; i++) lineCut(game, u, { length: 260, width: 18, damage: 70, aim: (i / 12) * TAU, color: STAR });
      },
    },
    yuki: {
      name: "雪夜连珠",
      kind: "领域",
      charge: 38,
      time: 6,
      tip: "身边浮出四把霜铳，自己找人打，打中就冻慢；最后一起齐射",
      begin(game, u) {
        const guns = field(game, u, { art: "guns", follow: "player", radius: 74, every: 0.22 });
        guns.shots = 0;
        game.player.slashSwingTimer = 0.13;
        guns.onTick = f => volley(game, u, f, 1, 58);
      },
      end(game, u) {
        const f = u.fields.find(o => o.art === "guns");
        if (f) for (let i = 0; i < 4; i++) volley(game, u, f, 2, 95);
        game.audio.playExecute();
      },
    },
  },
};

// 四把霜铳轮着开火，各打离自己最近的人
function volley(game, u, f, count, damage) {
  const i = f.shots++ % 4, a = f.spin * 1.6 + (i / 4) * TAU, from = { x: f.x + Math.cos(a) * f.radius, y: f.y + Math.sin(a) * f.radius * 0.8 - 12 };
  for (const e of nearest(game, from, 430).slice(0, count)) {
    game.vfx.addBeam(from.x, from.y, e.x, e.y, ICE, 6, 0.12);
    strike(game, u, e, damage, { angle: Math.atan2(e.y - from.y, e.x - from.x), chill: 1, crit: false, push: away(from, e) < 120 ? 60 : 20 });
  }
  game.audio.playSlash(0, 0, "pistols", from);
}
