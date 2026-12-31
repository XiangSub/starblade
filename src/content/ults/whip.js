// 游龙链刃的大招。写法和 table.js 一样
import { isOpen } from "../dagger-step.js";
import { glideTo } from "../glide.js";
import { at, away, awaken, barrage, blast, cleave, field, isHeavy, nearest, strike } from "./parts.js";

const ICE = "#bae6fd", TAU = Math.PI * 2;

export const WHIP_ULTS = {
  whipsword: {
    kage: {
      name: "龙卷残云",
      kind: "瞬间爆发",
      charge: 26,
      tip: "站定连抽八鞭，扫过身前一大片，最后一鞭狠狠抽下去",
      begin(game, u) {
        const s = game.player.whip;
        barrage(game, u, { count: 8, gap: 0.075, reach: 290, arc: 1.05, damage: 105, push: 40, last: { damage: 380, push: 820 } });
        for (let i = 0; i < 9; i++) at(u, i * 0.075, () => { if (!s) return; const p = game.player, dir = i % 2 ? 1 : -1; s.swing = { t: 0, time: 0.16, aim: p.aimAngle, straight: i === 8, heavy: i === 8, radius: 290, from: p.aimAngle - dir * 1.3, sweep: 2.6 * dir }; game.audio.playWhip(i === 8); });
      },
    },
    shura: {
      name: "血龙缠身",
      kind: "持续觉醒",
      charge: 40,
      time: 7,
      tip: "链刃化成一条龙绕着你转，碰到就咬，打中回血，杀一个多撑一会儿",
      begin(game, u) {
        awaken(game, u, { haste: 1.15, leech: 0.7, extend: 0.7 });
        game.player.slashSwingTimer = 0.13;
        const dragon = field(game, u, { art: "dragon", follow: "player", radius: 170, every: 0.24 });
        dragon.onTick = f => { for (const e of nearest(game, f, f.radius)) strike(game, u, e, 58, { crit: false, push: -40 }); };
      },
      end(game, u) {
        cleave(game, u, 270, 400);
      },
    },
    yuki: {
      name: "寒江锁龙",
      kind: "混合",
      charge: 34,
      time: 1.5,
      tip: "霜链一下锁住身边所有人，拽到面前冻住，再一起抽碎",
      begin(game, u) {
        const p = game.player, foes = nearest(game, p, 430).slice(0, 8);
        u.safe = 1.9;
        u.bound = foes;
        p.slashSwingTimer = 0.22;
        game.audio.playWhip(true);
        foes.forEach((e, i) => {
          strike(game, u, e, 60, { chill: 2.4, stun: 1.6, crit: false });
          const a = p.aimAngle + (foes.length > 1 ? i / (foes.length - 1) - 0.5 : 0) * 1.7, to = { x: p.x + Math.cos(a) * 92, y: p.y + Math.sin(a) * 92 };
          if (!isHeavy(e) && away(e, to) > 40 && isOpen(game, to.x, to.y)) glideTo(e, to, 0.3);
        });
        if (p.whip) p.whip.ties = foes.map(e => ({ e, until: game.time + 1.6 }));
      },
      step(game) {
        const p = game.player;
        p.slashCd = Math.max(p.slashCd, 0.1);
        p.vx *= 0.8; p.vy *= 0.8;
      },
      end(game, u) {
        const p = game.player;
        if (p.whip) Object.assign(p.whip, { ties: [], swing: { t: 0, time: 0.3, aim: p.aimAngle, heavy: true, radius: 230, from: p.aimAngle - 2, sweep: TAU } });
        for (const e of u.bound) if (e.hp > 0) game.vfx.addRing(e.x, e.y, e.r + 40, ICE, 5, 0.26);
        blast(game, u, p.x, p.y, 240, 470, { chill: 1.4, push: 560, shatter: true, color: ICE });
        game.audio.playExecute();
      },
    },
  },
};
