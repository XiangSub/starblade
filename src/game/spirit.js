// 三个角色各自的被动和连招末击，都不占新的能量条，看兵器的光和敌人身上的印记就知道。
// 行者·剑意：看破、擦身闪、拉满弓攒一层，五层时下一次末击特别重；末击打在有破绽的人身上更疼，收刀也快。
// 剑鬼·战意：打人和挨打都涨，停手就掉；越高出手越快，末击额外破甲。残血时更疼，杀人回一点血。
// 霜月影·霜印：背后、闪避之后、连着打同一个人都会留印，四层就有幻影追上来补一刀；末击也带一道幻影。
import { characterStore } from "../characters.js";
import { hitGuard } from "../finisher.js";
import { dashSilhouette } from "../world/ronin.js";

export const SPIRIT = Object.freeze({
  kage: Object.freeze({ max: 5, keep: 12, fade: 3, energy: 4, burst: 1.6, opening: 1.25, sheathe: 0.6, lastCut: 170 }),
  shura: Object.freeze({ hit: 0.035, heavy: 0.07, saw: 0.012, hurt: 0.2, idle: 3, fade: 0.15, haste: 0.18, desperate: 0.35, pain: 1.15, knock: 1.25, feast: 2, rage: 5 }),
  yuki: Object.freeze({ full: 4, last: 6, gap: 0.2, after: 1.2, streak: 4, wait: 0.2, damage: 46, chill: 1.4, echo: 0.3, burst: 26, reach: 520 }),
});
const CYAN = "#38f2ff", GOLD = "#f5c451", RED = "#ff3b6b", VIOLET = "#c084fc";
const turn = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
const clamp01 = v => Math.max(0, Math.min(1, v));

// 每日试炼用标准属性，怀旧终端保持 1.0 的手感，都不分角色
const heroOf = game => (game.trial || game.retroV1 ? null : characterStore.getActive().id);
const fresh = () => ({ n: 0, t: 0, fury: 0, haste: 1, rage: 0, dashAt: -Infinity, swing: null, foe: null, streak: 0, queue: [] });
export const spiritOf = p => (p.spirit ||= fresh());
// 兵器的光有多亮：剑意按层数，战意按高低
export const spiritGlow = p => (p.spirit ? Math.max(p.spirit.n / SPIRIT.kage.max, p.spirit.fury) : 0);

// 这一下是不是连招末击。弓看满弦，链锯没有末击，锯到最热的那一口算
function isFinisher(game, s, cause) {
  if (cause?.phantom) return false;
  if (cause?.slash) return !!s.swing?.isHeavy && s.swing.at === game.time;
  if (cause?.arrow) return !!cause.arrow.bowPerfect && cause.arrow.bowType !== "counter";
  if (!cause?.chainsaw || cause.heatMult < 2.7 || game.time - (s.sawAt ?? -Infinity) < 1) return false;
  s.sawAt = game.time;
  return true;
}
const isOpenTo = e => (e.isBoss ? e.staggerTimer > 0 : e.stunTimer > 0) || e.state === "windup" || e.state === "lunge";

export function hookSpirit(game) {
  const on = (name, id, fn) => game.events.on(name, data => { if (heroOf(game) === id) fn(spiritOf(game.player), data); });
  game.events.on("slash", ({ attack }) => { spiritOf(game.player).swing = { isHeavy: attack.isHeavy, at: game.time }; });
  // 剑意
  for (const name of ["parry", "dodge", "bow:perfect", "precise"]) on(name, "kage", s => sharpen(game, s));
  on("before:hit", "kage", (s, hit) => strikeTrue(game, s, hit));
  on("ult", "kage", s => { if (s.n >= SPIRIT.kage.max) { s.n = 0; s.queue.push({ t: 0.4, run: () => lastCut(game) }); } });
  // 战意
  on("hit", "shura", (s, { cause }) => rouse(s, cause?.chainsaw ? SPIRIT.shura.saw : isFinisher(game, s, cause) ? SPIRIT.shura.heavy : SPIRIT.shura.hit));
  on("hurt", "shura", s => rouse(s, SPIRIT.shura.hurt));
  on("before:hit", "shura", (s, hit) => smash(game, s, hit));
  on("kill", "shura", s => { const p = game.player; if (s.fury >= 0.5) p.hp = Math.min(p.maxHp, p.hp + SPIRIT.shura.feast); });
  on("ult", "shura", s => { if (s.fury >= 0.95) { s.rage = SPIRIT.shura.rage; game.vfx.addRing(game.player.x, game.player.y, 130, RED, 8, 0.4); } });
  // 霜印
  on("hit", "yuki", (s, { enemy, cause, damage }) => brand(game, s, enemy, cause, damage));
  on("ult", "yuki", () => shatterAll(game));
  game.events.on("draw", ({ ctx, isBloom }) => { if (!isBloom && heroOf(game) === "yuki") drawMarks(ctx, game); });
}

export function updateSpirit(game, dt) {
  const p = game.player, s = spiritOf(p), id = heroOf(game);
  for (const job of s.queue.splice(0)) { if ((job.t -= dt) > 0) s.queue.push(job); else job.run(); }
  if (p.dashTimer > 0) s.dashAt = game.time;
  if (id !== "kage") s.n = 0;
  else if (s.n > 0 && (s.t -= dt) <= 0) { s.n--; s.t = SPIRIT.kage.fade; }
  if (id !== "shura") s.fury = s.rage = 0;
  else if (s.rage > 0) { s.rage = Math.max(0, s.rage - dt); s.fury = 1; }
  else if ((s.t -= dt) <= 0) s.fury = Math.max(0, s.fury - SPIRIT.shura.fade * dt);
  // 出手速度跟着战意走。先除掉上一次的，再乘上现在的
  const haste = 1 + SPIRIT.shura.haste * s.fury;
  if (haste !== s.haste) { p.atkSpeedMult = p.atkSpeedMult / s.haste * haste; s.haste = haste; }
  glint(game, s, id);
}

// 满了以后身上冒一点光屑，不用看界面也知道
function glint(game, s, id) {
  const p = game.player, full = (id === "kage" && s.n >= SPIRIT.kage.max) || (id === "shura" && s.fury > 0.9);
  if (!full || game.time - (s.glintAt ?? -Infinity) < 0.16) return;
  s.glintAt = game.time;
  game.vfx.spawnSparks(p.x + Math.cos(p.aimAngle) * 22, p.y - 6 + Math.sin(p.aimAngle) * 18, 2, id === "kage" ? CYAN : RED, -Math.PI / 2, 0.7, 30, 90);
}

// ---------- 剑意 ----------
function sharpen(game, s) {
  const { max, keep, energy } = SPIRIT.kage, p = game.player;
  p.energy = Math.min(100, p.energy + energy * p.energyGainMult);
  s.t = keep;
  if (s.n >= max) return;
  if (++s.n === max) { game.audio.playGuardReady(); game.vfx.addRing(p.x, p.y, 58, CYAN, 4, 0.28); }
}

function strikeTrue(game, s, hit) {
  if (!isFinisher(game, s, hit.cause)) return;
  const { max, burst, opening, sheathe } = SPIRIT.kage, p = game.player, e = hit.enemy;
  if (isOpenTo(e)) { hit.damage *= opening; p.slashCd *= sheathe; }
  // 一刀扫到几个人都吃到，用掉的是同一份剑意
  if (s.n < max && s.spentAt !== game.time) return;
  s.n = 0; s.spentAt = game.time;
  hit.damage *= burst;
  const a = Math.atan2(e.y - p.y, e.x - p.x);
  game.vfx.addSlash({ x: e.x, y: e.y, angle: a, arc: 2.2, radius: e.r + 58, dir: 1, color: CYAN, core: "#ffffff", width: 24, life: 0.22 });
  game.vfx.addText(e.x, e.y - e.r - 34, "剑意", CYAN, 20, -46, 0.6);
}

// 满剑意放 Q：收刀时再补一刀，落在最厚实的那个人身上
function lastCut(game) {
  const p = game.player, near = game.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 460), e = near.sort((a, b) => b.hp - a.hp)[0];
  if (!e) return;
  const a = Math.atan2(e.y - p.y, e.x - p.x);
  game.vfx.addBeam(e.x - Math.cos(a) * 120, e.y - Math.sin(a) * 120, e.x + Math.cos(a) * 120, e.y + Math.sin(a) * 120, CYAN, 26, 0.24);
  game.vfx.addText(e.x, e.y - e.r - 34, "终极一击", CYAN, 22, -46, 0.8);
  game.audio.playExecute();
  game.damageEnemy(e, Math.round(SPIRIT.kage.lastCut * p.dmgMult), true, Math.cos(a) * 200, Math.sin(a) * 200, false, false, { phantom: true, angle: a });
}

// ---------- 战意 ----------
function rouse(s, more) { s.fury = clamp01(s.fury + more); s.t = SPIRIT.shura.idle; }

function smash(game, s, hit) {
  const { desperate, pain, knock } = SPIRIT.shura, p = game.player, e = hit.enemy;
  if (p.hp / p.maxHp < desperate) hit.damage *= pain;
  if (!isFinisher(game, s, hit.cause)) return;
  hitGuard(game, e, "heavy");
  if (!e.knockImmune && !e.isBoss) { const a = hit.cause.angle ?? p.aimAngle; e.vx += Math.cos(a) * 260 * knock; e.vy += Math.sin(a) * 260 * knock; }
  game.vfx.addRing(e.x, e.y, e.r + 40, RED, 6, 0.24);
}

// ---------- 霜印 ----------
function brand(game, s, e, cause, damage) {
  if (cause?.phantom || cause?.frostMark || e.hp <= 0) return;
  const y = SPIRIT.yuki, p = game.player, m = (e.frostMark ||= { n: 0, t: 0, at: -Infinity });
  s.streak = s.foe === e ? s.streak + 1 : 1; s.foe = e;
  if (isFinisher(game, s, cause)) s.queue.push({ t: y.wait, run: () => phantomCut(game, e, damage * y.echo) });
  const from = cause?.angle ?? Math.atan2(e.y - p.y, e.x - p.x);
  const earned = (e.angle != null && turn(e.angle - from) < 1.2) || game.time - s.dashAt < y.after || s.streak % y.streak === 0;
  if (!earned || game.time - m.at < y.gap) return;
  Object.assign(m, { n: game.time - m.t > y.last ? 1 : m.n + 1, t: game.time, at: game.time });
  if (m.n < y.full) return;
  m.n = 0;
  s.queue.push({ t: y.wait, run: () => { phantomCut(game, e, y.damage * p.dmgMult); if (e.hp > 0) { e.chillTimer = Math.max(e.chillTimer || 0, y.chill); hitGuard(game, e, "heavy"); } } });
}

// 幻影从另一侧穿过来补一刀。它自己打的不再留印，不会没完没了
function phantomCut(game, e, damage) {
  if (e.hp <= 0 || !game.enemies.includes(e)) return;
  const p = game.player, a = Math.atan2(p.y - e.y, p.x - e.x) + 0.5, x = e.x - Math.cos(a) * 62, y = e.y - Math.sin(a) * 62;
  game.vfx.addGhost(x, y, 0, VIOLET, 0.3, dashSilhouette(game, VIOLET), 384);
  game.vfx.addSlash({ x: e.x, y: e.y, angle: a, arc: 2.3, radius: e.r + 46, dir: -1, color: VIOLET, core: "#f0f9ff", width: 20, life: 0.2 });
  game.vfx.spawnSparks(e.x, e.y, 10, "#bae6fd", a, 1, 120, 320);
  game.damageEnemy(e, Math.max(1, Math.round(damage)), false, Math.cos(a) * 60, Math.sin(a) * 60, false, false, { phantom: true, angle: a });
}

function shatterAll(game) {
  const { burst, reach, last, chill } = SPIRIT.yuki, p = game.player;
  for (const e of game.enemies.slice()) {
    const m = e.frostMark;
    if (!m?.n || game.time - m.t > last || e.hp <= 0 || Math.hypot(e.x - p.x, e.y - p.y) > reach) continue;
    const n = m.n; m.n = 0;
    e.chillTimer = Math.max(e.chillTimer || 0, chill);
    game.vfx.addRing(e.x, e.y, e.r + 50, "#bae6fd", 6, 0.3);
    game.damageEnemy(e, Math.round(burst * n * p.dmgMult), true, 0, 0, false, false, { frostMark: true });
  }
}

function drawMarks(ctx, game) {
  for (const e of game.enemies) {
    const m = e.frostMark;
    if (!m?.n || game.time - m.t > SPIRIT.yuki.last || e.hp <= 0) continue;
    ctx.save();
    ctx.translate(e.x, e.y - e.r - 20);
    ctx.globalAlpha *= Math.min(1, (SPIRIT.yuki.last - (game.time - m.t)) * 1.5);
    for (let i = 0; i < m.n; i++) { // 一层一枚小月牙
      ctx.save(); ctx.translate((i - (m.n - 1) / 2) * 13, 0);
      ctx.beginPath(); ctx.arc(0, 0, 6, 0.6, 5.7); ctx.quadraticCurveTo(-1.5, 0, 6 * Math.cos(0.6), 6 * Math.sin(0.6)); ctx.closePath();
      ctx.lineWidth = 3; ctx.strokeStyle = "#0b0a1c"; ctx.stroke(); ctx.fillStyle = "#d8c4ff"; ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}
