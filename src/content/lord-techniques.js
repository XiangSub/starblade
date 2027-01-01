// 冒险首领的难度变招。保留原有招式顺序，在两招之间插入一次有固定落点的攻击。
// 每行依次为困难招、噩梦接招、修罗招。修罗残血时三招连用，每击重新预警。
import { drawShapeCue } from "../a11y-shapes.js";
import { slamGround } from "./blunt-hit.js";
import { swapTech } from "./lord-parts.js";

const KIT = {
  lord_harbor:  ["雨幕千刃", "cut", "cross", "fan"],
  lord_market:  ["千面围场", "traps", "seal", "cross"],
  lord_forge:   ["炉心崩落", "hammer", "rails", "pulse"],
  lord_ice:     ["碎冰潮", "seal", "cross", "hammer"],
  lord_metro:   ["末班双轨", "rails", "cut", "track"],
  lord_wreck:   ["沉船涡流", "pulse", "hammer", "seal"],
  lord_garden:  ["棘花绽放", "traps", "pulse", "fan"],
  lord_park:    ["提线绞索", "cross", "traps", "rails"],
  lord_temple:  ["三刀问心", "cut", "fan", "cross"],
  lord_prison:  ["封锁线", "track", "rails", "traps"],
  lord_clock:   ["倒转时针", "cross", "seal", "cut"],
  lord_mirror:  ["镜面折光", "fan", "cut", "rails"],
  lord_power:   ["雷网过载", "track", "traps", "pulse"],
  lord_beast:   ["断脊重踏", "hammer", "pulse", "track"],
  lord_library: ["合页封印", "rails", "cross", "seal"],
  lord_airship: ["舰炮齐射", "fan", "track", "hammer"],
  boss:         ["王座裁决", "seal", "rails", "fan"],
};
// 每种落点在日志里怎么叫、怎么躲。白边以内会挨打
const SHAPES = Object.freeze({
  cut: { name: "横切", tip: "一条白边横在你脚下。往前或者往后走出去" },
  track: { name: "直劈", tip: "一条白边从首领那边直指你脚下。往旁边走出去" },
  rails: { name: "双轨", tip: "两条白边把你夹在中间。站着别动" },
  cross: { name: "交叉", tip: "你脚下打了个叉。正对着首领，往前或者往后走出去" },
  hammer: { name: "落锤", tip: "你脚下一个大圈。马上跑到圈外面" },
  pulse: { name: "外环", tip: "首领身边一道环。贴到跟前，或者退到环外面" },
  seal: { name: "圈牢", tip: "一道环把你围在中间。站着别动" },
  traps: { name: "四面雷", tip: "四个圈围着你，中间是空的。站着别动" },
  fan: { name: "三连线", tip: "三条白边在你脚下交叉。从两条中间的空当走出去" },
});
export const techniquesOf = type => KIT[type].slice(1);
export const describeTechnique = (type, move) => ({ name: `${KIT[type][0]}·${SHAPES[move].name}`, tip: SHAPES[move].tip });
const TIER = { hard: 1, nightmare: 2, shura: 3 };
const TAU = Math.PI * 2, LAST_STAND = 0.15, STAND_MAX = 7;

// 白边即伤害边界，按脚下中心判定。两侧封路、圆环和围雷的中央都有安全区。
function zones(move, e, p) {
  const a = Math.atan2(p.y - e.y, p.x - e.x);
  const line = (turn, shift = 0) => ({
    x: p.x - Math.sin(a + turn) * shift, y: p.y + Math.cos(a + turn) * shift,
    angle: a + turn, half: 245, width: 35,
  });
  const circle = (x, y, radius, inner = 0) => ({ x, y, radius, inner });
  switch (move) {
    case "cut": return [line(Math.PI / 2)];
    case "track": return [line(0)];
    case "rails": return [line(0, -92), line(0, 92)];
    case "cross": return [line(Math.PI / 4), line(-Math.PI / 4)];
    case "hammer": return [circle(p.x, p.y, 108)];
    case "pulse": return [circle(e.x, e.y, 218, 93)];
    case "seal": return [circle(p.x, p.y, 170, 76)];
    case "traps": return Array.from({ length: 4 }, (_, i) => {
      const t = a + i * Math.PI / 2;
      return circle(p.x + Math.cos(t) * 118, p.y + Math.sin(t) * 118, 60);
    });
    case "fan": return [line(0), line(Math.PI / 3), line(-Math.PI / 3)];
  }
}

function contains(z, p) {
  const dx = p.x - z.x, dy = p.y - z.y;
  if (z.radius) {
    const d = Math.hypot(dx, dy);
    return z.inner <= d && d <= z.radius;
  }
  const c = Math.cos(z.angle), s = Math.sin(z.angle);
  return Math.abs(dx * c + dy * s) <= z.half && Math.abs(dy * c - dx * s) <= z.width;
}

function warn(e, g, moves, index) {
  const move = moves[index], duration = (move === "fan" || move === "hammer") ? 1.05 : 0.88;
  e.state = "technique";
  e.vx = e.vy = 0;
  e.windupAngle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
  e.technique = { moves, index, duration, left: duration, zones: zones(move, e, g.player) };
  g.audio.playWarning();
}

// 初次交手先出原本的第一招。每三次普通出招穿插一次变招，计数不占用原招式的下标。
export function beginTechnique(e, g, turn) {
  const tier = TIER[g.difficulty?.id];
  if (!tier || !g.world || !KIT[e.type] || e.caller || g.world.down > 0 || e.lost > 0) return false;
  const [name, first, second, third] = KIT[e.type];
  const final = tier === 3 && e.hp <= e.maxHp * LAST_STAND;
  const entering = final && !e.lastStand;
  if (!final) Object.assign(e, { lastStand: null, standAt: undefined, stood: false });
  const due = e.techDue; // 换阶段了还没露过这一手：先放一次，不然打得快的人从头到尾看不到
  if (!entering && !due && (turn % 3 !== 1 || e.techTurn === turn)) return false;
  if (entering) {
    e.lastStand = name;
    g.audio.playBossRoar();
    g.vfx.addRing(e.x, e.y, e.r + 36, "#ffcf68", 4, 0.32);
  }
  else if (!e.techNamed && !final) g.vfx.addText(e.x, e.y - e.r - 34, name, "#ffcf68", 28, -30, 1.3); // 头一回放这招时报出名字，让人知道是新招
  e.techNamed = true;
  e.techTurn = due ? 1 : turn; e.techDue = false;
  const moves = final ? [first, second, third]
    : tier === 3 ? [second, third]
    : tier === 2 ? [first, second] : [first];
  warn(e, g, moves.map(m => swapTech(e.type, m, e.brokenParts || [])), 0); // 锤子没了就不能再落锤
  return true;
}

// 收招、破防和部位破坏走同一个出口。普通变招被打断不能提前消耗残血绝技。
export function endTechnique(e) {
  if (e.lastStand) e.stood = true;
  e.technique = null;
}

export function resetTechniques(e) {
  Object.assign(e, { technique: null, techTurn: undefined, techDue: false, techNamed: false,
    turnIdx: 0, patternIdx: 0, standAt: undefined, lastStand: null, stood: false });
}

/** 修罗：三连绝技放完或被打断前保留最后一点血。最多护 STAND_MAX 秒。 */
export function holdLastStand(g, e, amount) {
  if (!e.isBoss || g.difficulty?.id !== "shura" || !g.world || e.caller || e.stood || !KIT[e.type]) return amount;
  if (!e.isLord && g.world.boss !== e) return amount;
  // 反击和三拍锻碎会在下一次 AI 更新前直接结算伤害。
  if (e.lastStand && e.staggerTimer > 0) {
    endTechnique(e);
    return amount;
  }
  const floor = Math.floor(e.maxHp * LAST_STAND);
  if (e.hp - amount > floor) return amount;
  if (e.standAt === undefined) {
    e.standAt = g.time;
    if (!(e.move === "slam" && e.state === "act") && e.state !== "technique") Object.assign(e, { staggerTimer: 0, breakDuration: 0, technique: null, beam: null, state: "idle", stateTimer: 0 }); // 挣开，马上起手；跳在半空的等落地
  }
  if (g.time - e.standAt > STAND_MAX) return amount;
  return Math.max(0, Math.min(amount, e.hp > floor ? e.hp - floor : e.hp - 1));
}

// 预警消失，血条上的招名也要一起收。已用掉保护后再出三连，不再提示锁血。
export function lastStandLabel(g, e) {
  const held = !e.stood && e.standAt !== undefined && g.time - e.standAt <= STAND_MAX;
  if (!e.lastStand) return held ? "修罗 · 绝技将至" : null;
  if (e.state !== "technique" || !e.technique || e.staggerTimer > 0) return null;
  const beat = e.technique.index + 1;
  const hint = held && e.hp <= 1 ? "破防可斩杀" : "破防可打断";
  return `${e.lastStand} ${beat}/3 · ${hint}`;
}

function impact(z, e, g) {
  if (z.radius) {
    if (z.inner) g.vfx.addRing(z.x, z.y, z.radius, e.color, 6, 0.22);
    else slamGround(g, z.x, z.y, z.radius, null); // 实心的圈是砸下来的，地要裂
    g.vfx.spawnSparks(z.x, z.y, 9, e.color);
  } else {
    const dx = Math.cos(z.angle) * z.half, dy = Math.sin(z.angle) * z.half;
    g.vfx.addBeam(z.x - dx, z.y - dy, z.x + dx, z.y + dy, e.color, 12, 0.14);
  }
}

// 连段计时独立于普通招式的阶段加速。被打断、倒下或脱战时撤销未落下的攻击。
export function advanceTechnique(e, g, dt) {
  if (e.state !== "technique") return false;
  const t = e.technique;
  e.vx = e.vy = 0;
  if (t && g.world && !g.world.down && !g.world.hop && !(e.lost > 0) && !(e.staggerTimer > 0) && e.hp > 0) {
    t.left -= dt;
    if (t.left > 1e-8) return true;
    for (const z of t.zones) impact(z, e, g);
    g.audio.playWallSlam();
    g.vfx.addShake(5);
    // 多条刃线交叉时只结算一次。躲到实墙后也能避开。
    if (t.zones.some(z => contains(z, g.player)) && g.world.map.sight(e.x, e.y, g.player.x, g.player.y)) {
      g.damagePlayer(16, e.x, e.y);
    }
    if (t.index + 1 < t.moves.length && !g.world.down) {
      warn(e, g, t.moves, t.index + 1);
      return true;
    }
  }
  endTechnique(e);
  e.state = "idle";
  e.stateTimer = 1.15;
  return true;
}

// 预警从中心向白边填满。先画深色衬边，浅色地面上也能分清安全区。
export function drawTechnique(ctx, e) {
  const t = e.technique;
  if (!t || e.state !== "technique" || e.hp <= 0 || e.staggerTimer > 0) return;
  const k = Math.max(0, 1 - t.left / t.duration);
  ctx.save();
  ctx.lineJoin = "round";
  for (const z of t.zones) {
    ctx.save();
    ctx.translate(z.x, z.y);
    if (!z.radius) ctx.rotate(z.angle);
    const path = fraction => {
      ctx.beginPath();
      if (z.radius) {
        ctx.arc(0, 0, z.inner + (z.radius - z.inner) * fraction, 0, TAU);
        if (z.inner) { ctx.moveTo(z.inner, 0); ctx.arc(0, 0, z.inner, 0, TAU, true); }
      } else ctx.rect(-z.half, -z.width * fraction, z.half * 2, z.width * fraction * 2);
    };
    path(1);
    ctx.fillStyle = "rgba(240,28,60,0.17)"; ctx.fill();
    ctx.strokeStyle = "#380818cf"; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = k > 0.75 ? "#fff9ef" : "#ffa2ab"; ctx.lineWidth = 2; ctx.stroke();
    path(k); ctx.fillStyle = "rgba(255,49,75,0.28)"; ctx.fill();
    // 让两端的刀尖向中心合拢。倒数时不移动外框，以免看错受击范围。
    if (!z.radius) {
      ctx.fillStyle = "#fff2de";
      for (let side = -1; side <= 1; side += 2) {
        const x = side * (z.half - 5 - (z.half - 143) * k);
        ctx.beginPath();
        ctx.moveTo(x, -10); ctx.lineTo(x - side * 15, 0); ctx.lineTo(x, 10); ctx.lineTo(x - side * 7, 0);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  const z = t.zones[0];
  // 危险三角避开被锁定角色的身体。双轨的安全通道里不画警告。
  if (z.radius) {
    const offset = z.inner ? (z.inner + z.radius) / 2 : z.radius * 0.68;
    drawShapeCue(ctx, z.x, z.y + offset, 13, "danger", "#fff9ef", 2);
  } else {
    // 尽量放在远离首领的一侧，纵向预警优先放下方，避开街边的屋檐。
    const dx = Math.cos(z.angle), dy = Math.sin(z.angle);
    const flip = Math.abs(dy) > 0.85 ? dy < 0 : (z.x - e.x) * dx + (z.y - e.y) * dy < 0;
    const delta = (flip ? -1 : 1) * 100;
    drawShapeCue(ctx, z.x + dx * delta, z.y + dy * delta, 12, "danger", "#fff9ef", 2);
  }
  ctx.restore();
}
