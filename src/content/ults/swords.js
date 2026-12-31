// 悬星剑阵的大招。写法和 table.js 一样
import { away, awaken, blast, field, nearest, skyfall, strike } from "./parts.js";
import { clearBullets, inCircle } from "../right-click.js";

const GOLD = "#ffd166", ICE = "#bae6fd", TAU = Math.PI * 2;
const grow = u => (0.55 + 0.45 * u.power) * (u.perfect ? 1.2 : 1); // 蓄多少打多少，掐准再加两成

export const SWORD_ULTS = {
  flyswords: {
    kage: {
      name: "六剑归一",
      kind: "蓄力释放",
      charge: 30,
      tip: "长按选一块地方，六把剑合成一把从天上落下来；轻按就落在准星那里，轻一些",
      hold: { kind: "spot", range: 460, radius: 170, time: 0.8 },
      begin(game, u) {
        game.player.slashSwingTimer = 0.22; // 背上的剑先张开
        const { x, y } = u.spot, power = u.held ? grow(u) : 0.62;
        for (let i = 0; i < 6; i++) { // 六把先围着落点钉一圈
          const a = (i / 6) * TAU, sx = x + Math.cos(a) * 120, sy = y + Math.sin(a) * 96;
          u.jobs.push({ t: i * 0.04, run: () => { game.vfx.addBeam(sx, sy - 260, sx, sy, u.color, 7, 0.16); for (const e of nearest(game, { x: sx, y: sy }, 46)) strike(game, u, e, 40, { stun: 0.5, crit: false }); } });
        }
        skyfall(game, u, { x, y, radius: 170, delay: 0.5, damage: 900 * power, art: "greatsword", shatter: true, stun: 1, color: GOLD });
      },
    },
    shura: {
      name: "剑雨狂潮",
      kind: "持续觉醒",
      charge: 40,
      time: 6.5,
      tip: "剑不听令了，自己追着人砍，打中回血，杀一个多撑一会儿",
      begin(game, u) {
        awaken(game, u, { haste: 1.2, leech: 0.7, extend: 0.7 });
        game.player.slashSwingTimer = 0.13;
        const rain = field(game, u, { art: "", follow: "player", radius: 330, every: 0.16 });
        rain.onTick = f => {
          const list = nearest(game, f, f.radius), e = list[Math.floor((f.n = (f.n || 0) + 1) % Math.max(1, Math.min(4, list.length)))];
          if (!e) return;
          const a = f.n * 2.4, from = { x: e.x + Math.cos(a) * 130, y: e.y + Math.sin(a) * 130 };
          game.vfx.addBeam(from.x, from.y, e.x - Math.cos(a) * 60, e.y - Math.sin(a) * 60, f.n % 2 ? "#ffffff" : u.color, 8, 0.14);
          strike(game, u, e, 62, { angle: a + Math.PI, crit: false, push: 30 });
          game.audio.playSlash(f.n % 2, 0, "flyswords", from);
        };
      },
      end(game, u) {
        blast(game, u, game.player.x, game.player.y, 230, 330, { shatter: true, push: 620, stun: 0.6 });
      },
    },
    yuki: {
      name: "冰莲剑阵",
      kind: "领域",
      charge: 36,
      time: 6,
      tip: "六把剑在准星那里插成一圈，圈里的人冻慢、一直挨刀，最后往中间一合",
      begin(game, u) {
        game.player.slashSwingTimer = 0.22;
        const p = game.player, { x, y } = u.spot, d = away(p, u.spot);
        field(game, u, { art: "lotus", x: d > 420 ? p.x : x, y: d > 420 ? p.y : y, radius: 165, every: 0.3, damage: 40, chill: 1 });
        game.audio.playSwordCall(4);
      },
      step(game, u) {
        for (const f of u.fields) clearBullets(game, inCircle(f.x, f.y, f.radius));
      },
      end(game, u) {
        const f = u.fields.find(o => o.art === "lotus");
        if (!f) return;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4; game.vfx.addBeam(f.x + Math.cos(a) * f.radius, f.y + Math.sin(a) * f.radius * 0.82, f.x, f.y, ICE, 10, 0.24); }
        blast(game, u, f.x, f.y, f.radius, 380, { chill: 2, stun: 0.6, push: -160, shatter: true, color: ICE });
        game.audio.playExecute();
      },
    },
  },
};
