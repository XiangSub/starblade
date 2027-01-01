// 首领的部位：记打在哪边、打坏时换招、框出现在正打着哪里。规则和表在 content/lord-parts.js
import { endTechnique } from "./content/lord-techniques.js";
import { lords } from "./content/lords.js";
import { PART_RULE, partsOf, sideOf, swapPhases } from "./content/lord-parts.js";

const FRAME = "#fff9ef", DARK = "#070b19", SHOW_NEAR = 170, NAME_SIZE = 13, HERO = { w: 30, h: 42, up: 12 };
const wholeDef = e => lords.find(l => l.id === e.type); // 完好时的招式表
const busyInAir = e => e.move === "slam" && e.state === "act"; // 跳到半空时不能停，会停在墙里

export class BossParts {
  constructor(game) {
    this.game = game;
    game.events.on("hit", ({ enemy, damage }) => this._count(enemy, damage));
    game.events.on("step", () => { for (const e of game.enemies) if (e.parts) this._watch(e); });
    game.events.on("draw", ({ ctx, isBloom }) => { if (!isBloom && game.mode === "playing") this._draw(ctx); });
  }

  // 现在这个位置打得到的是哪个部位；已经坏了就是 null
  _facing(e) {
    const p = this.game.player, side = sideOf(e.x, e.y, p.x, p.y), part = partsOf(e.type)?.find(o => o.side === side);
    return part && !e.parts?.[part.id]?.broken ? part : null;
  }

  _count(e, damage) {
    if (!e || e.hp <= 0 || e.caller || !this.game.world || !partsOf(e.type)) return;
    const part = this._facing(e);
    if (!part) return;
    const need = e.maxHp * part.share, had = e.parts?.[part.id]?.damage || 0, now = had + Math.min(damage, need * PART_RULE.hitCap);
    e.parts = { ...e.parts, [part.id]: { damage: now, broken: false, due: now >= need } };
  }

  _watch(e) {
    if (!e.alert && e.hp >= e.maxHp) { this._mend(e); return; } // 脱战回了岗位：回满血，部位也长好
    for (const part of partsOf(e.type)) if (e.parts[part.id]?.due && !busyInAir(e) && e.hp > 0) this._break(e, part);
  }

  _mend(e) {
    if (e.brokenParts) e.def = wholeDef(e);
    e.parts = e.brokenParts = null;
  }

  _break(e, part) {
    const { game: g } = this, { box } = part, flip = part.side === "flank" && g.player.x < e.x ? -1 : 1;
    e.parts = { ...e.parts, [part.id]: { ...e.parts[part.id], broken: true, due: false } };
    e.brokenParts = [...(e.brokenParts || []), part.id];
    const whole = wholeDef(e);
    e.def = { ...whole, phases: swapPhases(e.type, whole.phases, e.brokenParts) };
    endTechnique(e);
    if (!(e.staggerTimer > 0)) Object.assign(e, { state: "idle", stateTimer: PART_RULE.stop, beam: null, lift: 0 }); // 正破着防就不再叠一次停顿
    window.__STARBLADE_PART_BREAK__?.engine.triggerBreak(e, { id: part.id, label: "", color: "#ffd166", ox: (box.x * flip) / e.r, oy: box.y / e.r, debrisKinds: part.debris || ["plate"] }, g);
    g.vfx.addText(e.x, e.y - e.r - 46, part.gone, "#ffcf68", 28, -30, 1.3);
    g.vfx.addShake(9);
    g.audio.playShieldBreak();
    g.events.emit("boss:part", { enemy: e, part: part.id, broken: e.brokenParts });
  }

  // 白色四角框住正在打的部位，伤得越重框得越紧；上面的小白条是打了多少。破防、能终结的时候先让出来
  _draw(ctx) {
    const g = this.game, p = g.player;
    if (!g.world || g.duelIntro?.active || g.finale?.active) return;
    for (const e of g.enemies) {
      if (!e.alert || e.hp <= 0 || e.staggerTimer > 0 || e.caller || !partsOf(e.type) || Math.hypot(e.x - p.x, e.y - p.y) > e.r + SHOW_NEAR) continue;
      const part = this._facing(e);
      if (!part) continue;
      const { box } = part, done = Math.min(1, (e.parts?.[part.id]?.damage || 0) / (e.maxHp * part.share)), flip = part.side === "flank" && p.x < e.x ? -1 : 1;
      const grow = 1.22 - done * 0.3, w = box.w * grow, h = box.h * grow, arm = Math.min(12, w * 0.4);
      ctx.save();
      ctx.beginPath(); ctx.rect(e.x - 400, e.y - 400, 800, 800); ctx.ellipse(p.x, p.y - HERO.up, HERO.w, HERO.h, 0, 0, Math.PI * 2); ctx.clip("evenodd"); // 主角站在前面，框从他身后过
      ctx.translate(e.x + box.x * flip, e.y + box.y);
      ctx.lineCap = "square";
      for (const [color, width] of [[DARK, 5.4], [FRAME, 2.4]]) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) { ctx.moveTo(sx * w, sy * (h - arm)); ctx.lineTo(sx * w, sy * h); ctx.lineTo(sx * (w - arm), sy * h); }
        ctx.stroke();
      }
      ctx.font = `800 ${NAME_SIZE}px "PingFang SC","Microsoft YaHei",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.lineJoin = "round";
      ctx.strokeStyle = DARK; ctx.lineWidth = 4; ctx.strokeText(part.name, 0, -h - 7); ctx.fillStyle = FRAME; ctx.fillText(part.name, 0, -h - 7);
      ctx.fillStyle = DARK; ctx.fillRect(-w * 0.6 - 1, -h - 6, w * 1.2 + 2, 5); ctx.fillStyle = FRAME; ctx.fillRect(-w * 0.6, -h - 5, w * 1.2 * done, 3);
      ctx.restore();
      g.prompts.offer({ kind: "weak", text: `站在哪边就打哪边，打坏${part.name}，他得换招`, key: "lord-part", teach: "lord-part", brief: 5, x: e.x, y: e.y + e.r + 58, color: "#ffe699" });
    }
  }
}
