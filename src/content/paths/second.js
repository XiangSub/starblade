// 二转：和自己的影子打赢一场以后，跟着角色多一样本事，不用选。
// 行者：剑意满的时候，引爆完火种、雷桩还留着，能再引一次，第二次只有一半（magic.js）；武极截断以后马上能再截（martial.js）。
// 剑鬼：战意过半的时候，引爆或截断成功，人直接冲到他面前。霜月影：引爆或截断成功，原地留一个分身，小怪去打它，骗不到首领
import { characterStore } from "../../characters.js";
import { SPIRIT, spiritOf } from "../../game/spirit.js";
import { dashSilhouette } from "../../world/ronin.js";
import { isOpen } from "../dagger-step.js";
import { glideTo } from "../glide.js";
import { knowsPath, pathOf } from "./index.js";

export const SECOND = Object.freeze({
  again: 0.8, // 冲过去、留分身至少隔这么久
  fury: 0.5, near: 90, rush: 0.16, room: 16, // 战意多高才冲；已经这么近就不冲；冲多久；停在他跟前留多大空
  shadow: 1.8, // 分身站多久
  half: 0.5, // 剑意满时留下来的那一枚，第二次打几成
});
const TURNS = [0, 0.5, -0.5, 1, -1];

// 二转在不在：学会了，或者正在和影子打（先借着用）
const turned = game => !!pathOf(game) && (game.world.pathTrial?.lends("second") || knowsPath(game.world.save, "second"));
const heroIs = (game, id) => turned(game) && characterStore.getActive().id === id;
// 剑意满着，或者就是这一刀把满的剑意用掉的
export const keenEdge = game => { const s = spiritOf(game.player); return heroIs(game, "kage") && (s.n >= SPIRIT.kage.max || s.spentAt === game.time); };

export function hookSecond(game) {
  game.events.on("path:clash", ({ enemy }) => reward(game, enemy));
  game.events.on("path:magic", ({ hits }) => { if (hits.length) reward(game, hits[0]); });
}

function reward(game, e) {
  const p = game.player;
  if (game.time < (p.secondAt ?? -Infinity)) return;
  const done = heroIs(game, "shura") ? rushTo(game, e) : heroIs(game, "yuki") ? leaveShadow(game) : false;
  if (done) p.secondAt = game.time + SECOND.again;
}

function rushTo(game, e) {
  const p = game.player, a = Math.atan2(p.y - e.y, p.x - e.x), far = e.r + p.r + SECOND.room;
  if (e.hp <= 0 || p.glide || spiritOf(p).fury < SECOND.fury || Math.hypot(e.x - p.x, e.y - p.y) < SECOND.near + e.r) return false;
  const to = TURNS.map(d => ({ x: e.x + Math.cos(a + d) * far, y: e.y + Math.sin(a + d) * far })).find(o => isOpen(game, o.x, o.y) && game.world.map.sight(p.x, p.y, o.x, o.y));
  if (!to) return false; // 隔着墙或者深渊就不冲
  game.vfx.addGhost(p.x, p.y, 0, "#ff3b6b", 0.3, dashSilhouette(game, "#ff3b6b"), 384);
  glideTo(p, to, SECOND.rush, "dash");
  game.audio.playDash(false);
  return true;
}

function leaveShadow(game) {
  const p = game.player, color = "#c084fc";
  game.decoys = [...game.decoys.filter(d => !d.quiet), { quiet: true, color, silhouette: dashSilhouette(game, color), x: p.x, y: p.y, angle: p.aimAngle, timer: SECOND.shadow, maxTimer: SECOND.shadow, dmg: 0, r: 0 }]; // 同时只留一个
  return true;
}
