// The six traits are also used as named, deterministic slots in the training arena.
import { ICONS } from "../icons.js";

export const traits = [
  { id: "drain", label: "吸血", color: "#ff426e", icon: "heart", sides: 3, tip: "附近玩家受伤时回复一半实际伤害" },
  { id: "reflect", label: "反射", color: "#eab6ff", icon: "parry", sides: 4, tip: "受击蓄光后发射一枚可弹反的金弹" },
  { id: "veil", label: "隐身", color: "#9d9aff", icon: "dodge", sides: 5, tip: "远处隐身，出招或被击时显形" },
  { id: "ice_armor", label: "冰甲", color: "#70eaff", icon: "frost", sides: 6, tip: "前三次受击减伤一半" },
  { id: "revenge", label: "复仇", color: "#ff8a46", icon: "clash", sides: 8, tip: "附近同伴阵亡后加快出招四秒" },
  { id: "leader", label: "领袖", color: "#ffe47e", icon: "nova", sides: 10, tip: "附近其他敌人的出招计时加快" },
];

const near = (a, b, radius) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= radius ** 2;
const awake = e => e.hp > 0 && (!e.post || e.alert);

export function onHeroLoss(g, loss) {
  if (loss <= 0) return;
  for (const e of g.enemies) {
    if (e.affix?.id !== "drain" || !awake(e) || !near(e, g.player, 220)) continue;
    const amount = Math.min(e.maxHp - e.hp, Math.ceil(loss / 2));
    if (amount <= 0) continue;
    e.hp += amount;
    g.vfx.addBolt(g.player.x, g.player.y, e.x, e.y, e.affix.color, 2, 0.16);
    g.vfx.addText(e.x, e.y - 45, "+" + amount, e.affix.color);
  }
}

export function onAllyDeath(g, fallen) {
  for (const e of g.enemies) {
    if (e.affix?.id !== "revenge" || !awake(e) || !near(e, fallen, 290)) continue;
    e.revengeTime = 4;
    g.vfx.addRing(e.x, e.y, 64, e.affix.color);
  }
}

export function traitDamage(g, e, amount) {
  if (amount <= 0) return amount;
  if (e.armorHits > 0) {
    if (--e.armorHits === 0) {
      g.vfx.spawnShatter(e.x, e.y, 10, e.affix.color);
      g.audio.playLightning();
    }
    return Math.ceil(amount / 2);
  }
  if (e.affix?.id === "reflect" && !e.reflectTime && !e.reflectCd && amount < e.hp) {
    e.reflectTime = 0.48;
    e.reflectAngle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
    g.audio.playWarning({ x: e.x, y: e.y, source: "reflect" });
  }
  return amount;
}

export function updateTraits(g, dt) {
  const leaders = [];
  for (const e of g.enemies) {
    e.led = false;
    if (!awake(e)) continue;
    if (e.affix?.id === "leader") leaders.push(e);
    if (e.revengeTime > 0) e.revengeTime = Math.max(0, e.revengeTime - dt);
    if (e.reflectCd > 0) e.reflectCd = Math.max(0, e.reflectCd - dt);
    if (e.reflectTime > 0 && !e.frozen && !(e.stunTimer > 0)) {
      e.reflectTime = Math.max(0, e.reflectTime - dt);
      if (!e.reflectTime) {
        g.spawnBullet(e.x, e.y, e.reflectAngle, 330, 9, "#f5c451", 8, false, true);
        g.audio.playEnemyShoot();
        e.reflectCd = 1.6;
      }
    }
  }
  for (const leader of leaders) for (const e of g.enemies) {
    if (e !== leader && !e.isBoss && awake(e) && near(e, leader, 230)) e.led = true;
  }
}

export function concealed(e, p) {
  return e.affix?.id === "veil" && e.state === "idle" && !e.hitFlash && !e.stunTimer && !near(e, p, 170);
}

const icons = new Map();
export function drawTrait(ctx, e, t) {
  const { sides, icon, color } = e.affix;
  const r = e.r + 13, step = (2 * Math.PI) / sides;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = e.revengeTime > 0 || e.armorHits > 0 ? 3.5 : 2;
  if (icon === "dodge" || (icon === "frost" && !e.armorHits)) ctx.setLineDash([4, 5]);
  const spin = icon === "clash" && e.revengeTime > 0 ? t * 3 : -Math.PI / 2;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = spin + i * step;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  if (icon === "nova" || icon === "heart") {
    ctx.globalAlpha = 0.38; ctx.lineWidth = 1.3; ctx.setLineDash([6, 10]);
    ctx.beginPath(); ctx.arc(0, 0, icon === "nova" ? 230 : 220, 0, 2 * Math.PI); ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([]);
  }
  if (e.reflectTime > 0) {
    ctx.save(); ctx.rotate(e.reflectAngle);
    ctx.strokeStyle = "#ffe883"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(150, 0); ctx.stroke();
    ctx.fillStyle = "#fff5b5"; ctx.beginPath(); ctx.arc(r + 8, 0, 8 - e.reflectTime * 10, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }
  ctx.translate(-r, -r * 0.7);
  ctx.fillStyle = "#081022"; ctx.strokeStyle = color; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  if (!icons.has(icon)) {
    const path = new Path2D();
    for (const m of ICONS[icon].matchAll(/\bd="([^"]+)"/g)) path.addPath(new Path2D(m[1]));
    icons.set(icon, path);
  }
  ctx.translate(-7, -7); ctx.scale(14 / 512, 14 / 512);
  ctx.fillStyle = color; ctx.fill(icons.get(icon));
  ctx.restore();
}
