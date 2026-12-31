// Q 大招的流程。招式在 src/content/ults/table.js，这里只管：攒能、长按瞄准、切入图、持续、再按一次、收尾。
// 攒能按「打中人的时间」算，不按刀数：一刀扫到十个人、链锯一秒锯十口，都和一刀一刀砍一样快
import { characterStore } from "../characters.js";
import { ultOf } from "../content/ults/table.js";
import { at, gather, ghost, isHeavy, lasting, nearest, stepField, strike } from "../content/ults/parts.js";
import { SHOW, isFirstCast, playUltVoice } from "../content/ults/show.js";
import { CORE, ultNeed } from "../content/relics.js";
import { drawAim, drawAura, drawFalls, drawField, drawSprouts } from "../content/ults/draw.js";

export const ULT = Object.freeze({
  gap: 0.9,
  contact: 0.72, // 两次打中最多算隔这么久；正常打架大约这么多时间在打中人
  tap: 0.17,
  overhold: 1.4, // 按得比这短算轻按；蓄满以后最多再拖这么久
  perfect: 0.14, // 蓄满前后这么久松手算掐准
  intro: SHOW.intro,
  zoom: 1.16,
  walk: 0.5,
});
const COLORS = { kage: "#38f2ff", shura: "#ff3b6b", yuki: "#c084fc" };
const TELL = 3.5; // 「Q 可以放了」亮几秒
const EXTEND_LIMIT = 4,
  extendLimit = u => EXTEND_LIMIT * (u.half ? CORE.power : 1);

export const heroOf = game => (game.trial ? "kage" : characterStore.getActive().id); // 试炼里不分角色，都用行者的
export const currentUlt = game => ultOf(game.weapon.id, heroOf(game));
export const ultActive = game => game.player.ult?.phase === "on";

// ---------- 攒能 ----------
function add(game, points) {
  const p = game.player;
  if (p.ult) return; // 大招还在放，不攒，免得无限续
  p.energy = Math.min(100, p.energy + points * p.energyGainMult * (1 + p.mods.ultStorm * 0.45));
}
export function chargeOnHit(game) {
  const p = game.player,
    since = Math.max(0, Math.min(ULT.gap, game.time - (p.ultHitAt ?? -Infinity)));
  p.ultHitAt = game.time;
  add(game, (since * 100) / (ULT.contact * currentUlt(game).charge));
}
// 看破、擦身闪、杀人这些一次性的奖励。写的是爆发类（25 秒）该给多少，充得慢的招给得少
export const chargeBonus = (game, points) => add(game, (points * 25) / currentUlt(game).charge);

// ---------- 按键 ----------
export function pressUlt(game) {
  const p = game.player,
    u = p.ult,
    w = game.world;
  if (u) {
    if (u.phase === "on" && u.def.again && !u.again && u.t > 0.25) {
      u.again = true;
      u.def.again(game, u);
    }
    return true;
  }
  if (p.energy < ultNeed(game) || p.frozen || p.glide || p.dashTimer > 0 || p.guard?.broken > 0) return false;
  if (w?.lesson?.active || w?.hop || w?.abyssFall?.playerFall || w?.down > 0) return true;
  const def = currentUlt(game),
    hold = !!def.hold && game.keys.has("KeyQ");
  p.ult = {
    def,
    hero: heroOf(game),
    weapon: game.weapon.id,
    map: w?.map,
    color: COLORS[heroOf(game)],
    phase: hold ? "hold" : "intro",
    t: 0,
    held: false,
    power: 0,
    perfect: false,
    again: false,
    skipEnd: false,
    ended: false,
    left: 0,
    safe: 0,
    force: 1,
    half: false, // 没攒满就放（逆流星核）：一次性的伤害减半，持续的时间减半
    spent: 100,
    hits: 0,
    extended: 0,
    harder: 1,
    leech: 0,
    extend: 0,
    jobs: [],
    fields: [],
    falls: [],
    sprouts: [],
    boosts: [],
    echo: null,
    aim: p.aimAngle,
    from: { x: p.x, y: p.y },
    spot: null,
  };
  aimAt(game, p.ult);
  if (!hold) open(game);
  return true;
}

function aimAt(game, u) {
  const p = game.player,
    { hold } = u.def,
    range = hold?.kind === "spot" ? hold.range : 460;
  u.aim = p.aimAngle;
  u.from = { x: p.x, y: p.y };
  const dx = (game.mouseWorldX ?? p.x) - p.x,
    dy = (game.mouseWorldY ?? p.y) - p.y,
    d = Math.hypot(dx, dy) || 1,
    k = Math.min(1, range / d);
  u.spot = { x: p.x + dx * k, y: p.y + dy * k };
}

export const cancelHold = p => {
  if (p?.ult?.phase === "hold") p.ult = null;
};
export function clearUlt(game) {
  const p = game.player,
    u = p.ult;
  if (!u) return;
  document.body.classList.remove("cut-in");
  for (const [key, times] of u.boosts) p[key] /= times;
  p.ult = null;
}

// 能量在这里才扣，长按取消不花能量
function open(game) {
  const p = game.player,
    u = p.ult;
  Object.assign(u, { half: p.energy < 100, spent: p.energy });
  p.energy = 0;
  game.stats.ultimates++;
  p.invuln = Math.max(p.invuln, 0.75);
  playUltVoice(game.audio, u.weapon, u.hero);
  u.first = game.simulating && isFirstCast(game, u.weapon, u.hero);
  Object.assign(u, { phase: "intro", t: 0, intro: u.first ? SHOW.first : SHOW.intro, camScale: game.camScale, face: portraitOf(game) });
  if (!game.simulating)
    begin(game); // 直接调用（检查脚本）不演切入
  else document.body.classList.add("cut-in"); // 血条和小地图先让开
}

const faces = new Map();
let facePath = () => ""; // 立绘的地址由 game.js 递进来：立绘表要读兵器表，在这里引会绕成一圈
function portraitOf(game) {
  const path = facePath(game);
  if (!faces.has(path)) {
    if (faces.size > 6) faces.clear();
    faces.set(path, Object.assign(new Image(), { src: path }));
  }
  return faces.get(path);
}

// 切入图那一小会儿别的都停着
export const introPlaying = game => game.player?.ult?.phase === "intro";
export function stepIntro(game, realDt) {
  const u = game.player.ult;
  u.t += realDt;
  const near = Math.min(1, u.t / (SHOW.intro / 2), (u.intro - u.t) / (SHOW.intro / 2)); // 拉近和退回的快慢不变，第一次只是中间多停一会儿
  game.camScale = u.camScale * (1 + (ULT.zoom - 1) * Math.sin((Math.max(0, near) * Math.PI) / 2));
  if (u.t < u.intro) return;
  game.camScale = u.camScale;
  document.body.classList.remove("cut-in");
  if (game.weapon.id !== u.weapon) {
    clearUlt(game);
    game.player.energy = u.spent;
    return;
  } // 这半秒里换了兵器，能量还给他
  game.simulating = true;
  try {
    begin(game);
  } finally {
    game.simulating = false;
  }
}

function begin(game) {
  const p = game.player,
    u = p.ult,
    storm = p.mods.ultStorm,
    span = (u.def.time || 0) * (u.half ? CORE.power : 1);
  Object.assign(u, { phase: "on", t: 0, left: span, span, force: 1 + storm * 0.5, from: { x: p.x, y: p.y } });
  for (let i = game.bullets.length - 1; i >= 0; i--)
    if (!game.bullets[i].friendly) {
      game.vfx.spawnSparks(game.bullets[i].x, game.bullets[i].y, 4, u.color);
      game._removeBullet(i);
    }
  game.vfx.addFlash(u.color, 0.22, 0.16);
  game.vfx.addShake(12);
  game.vfx.addRing(p.x, p.y, 260, u.color, 8, 0.4);
  if (storm) gather(game, 480);
  if (p.synergies.has("nova_minefield"))
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + game.time,
        x = p.x + Math.cos(a) * 195,
        y = p.y + Math.sin(a) * 195;
      game.mines.push({
        x: Math.max(80, Math.min(game.arenaW - 80, x)),
        y: Math.max(80, Math.min(game.arenaH - 80, y)),
        timer: 0.55 + k * 0.08,
        dmg: Math.round(92 * p.dmgMult),
        r: 145,
      });
    }
  u.def.begin(game, u);
  if (u.half) Object.assign(u, { extend: u.extend * CORE.power, precise: (u.precise || 0) * CORE.power });
  game.events.emit("ult", { player: p, ult: u });
}

// ---------- 每一步 ----------
export function updateUlt(game, dt) {
  const p = game.player,
    u = p.ult;
  if (!u) {
    if (p.energy >= ultNeed(game) / 2 && game.time - (p.faceAt ?? -Infinity) > 1) {
      p.faceAt = game.time;
      portraitOf(game);
    }
    return;
  } // 快攒满时先把立绘读进来
  if (game.weapon.id !== u.weapon || game.world?.map !== u.map || game.world?.down > 0) {
    clearUlt(game);
    return;
  } // 换兵器、过门、倒下，到此为止
  if (u.phase === "hold" && game.world?.blocksCombatInput) {
    p.ult = null;
    return;
  } // 瞄到一半开了地图或对话，就算了，不花能量
  u.t += dt;
  if (u.phase === "hold") {
    stepHold(game, u);
    return;
  }
  if (u.phase !== "on") return;
  if (u.safe > 0) {
    u.safe -= dt;
    p.invuln = Math.max(p.invuln, 0.1);
  }
  for (const job of u.jobs.splice(0)) {
    if ((job.t -= dt) > 0) u.jobs.push(job);
    else job.run();
  }
  for (const f of u.fields) stepField(game, u, f, dt);
  u.fields = u.fields.filter(f => !(f.life && f.t >= f.life));
  for (const f of u.falls) f.t -= dt;
  u.falls = u.falls.filter(f => f.t > 0);
  for (const s of u.sprouts) s.t += dt;
  u.sprouts = u.sprouts.filter(s => s.t < s.life);
  u.def.step?.(game, u, dt);
  if (u.left > 0) {
    u.left -= dt;
    if (u.left > 0) return;
  }
  if (!u.ended) {
    u.ended = true;
    u.echo = null;
    if (!u.skipEnd) u.def.end?.(game, u);
    u.fields = [];
  }
  if (!u.jobs.length && !u.falls.length) clearUlt(game);
}

function stepHold(game, u) {
  const p = game.player,
    { hold } = u.def;
  aimAt(game, u);
  p.slashCd = Math.max(p.slashCd, 0.1);
  if (game.keys.has("KeyQ") && u.t < hold.time + ULT.overhold) return;
  u.held = u.t > ULT.tap;
  u.power = u.held ? Math.min(1, u.t / hold.time) : 0;
  u.perfect = u.held && Math.abs(u.t - hold.time) <= ULT.perfect;
  if (u.perfect) game.events.emit("precise", { player: p });
  open(game);
}

// 瞄准的时候走得慢
export const ultWalk = p => (p.ult?.phase === "hold" ? ULT.walk : 1);

export function hookUlt(game, portraitPath) {
  facePath = portraitPath;
  const live = fn => data => {
    const u = game.player?.ult;
    if (u?.phase === "on" && !u.ended) fn(u, data);
  };
  game.events.on(
    "before:hit",
    live((u, hit) => {
      if (u.harder !== 1 && !hit.cause?.ult && !hit.cause?.phantom) hit.damage *= u.harder;
    }),
  );
  game.events.on(
    "hit",
    live((u, { enemy: e, cause, damage }) => {
      if (cause?.ult || cause?.phantom || cause?.frostMark) return;
      const p = game.player;
      if (u.leech) p.hp = Math.min(p.maxHp, p.hp + u.leech);
      if (u.execute && !isHeavy(e) && e.hp > 0 && e.hp / e.maxHp < u.execute)
        at(u, 0.02, () => {
          game.vfx.addText(e.x, e.y - e.r - 26, "收割", u.color, 20, -46, 0.6);
          strike(game, u, e, 99999);
        });
      if (u.precise && u.extended < extendLimit(u) && (e.stunTimer > 0 || e.staggerTimer > 0 || e.state === "windup")) {
        u.left += u.precise;
        u.extended += u.precise;
      }
      if (u.echo && game.time - (u.echoAt ?? -Infinity) >= 0.1) {
        u.echoAt = game.time;
        echo(game, u, e, damage);
      }
      if (u.burst && cause?.arrow)
        at(u, 0.01, () => {
          game.vfx.addRing(e.x, e.y, u.burst.radius, u.color, 7, 0.28);
          game.vfx.spawnSparks(e.x, e.y, 16, u.color);
          lasting(u, () => {
            for (const o of nearest(game, e, u.burst.radius))
              strike(game, u, o, u.burst.damage, { angle: Math.atan2(o.y - e.y, o.x - e.x), push: 240, crit: false });
          });
        });
    }),
  );
  game.events.on(
    "kill",
    live(u => {
      if (!u.extend || u.extended >= extendLimit(u)) return;
      u.left += u.extend;
      u.extended += u.extend;
    }),
  );
  for (const name of ["start", "title"])
    game.events.on(name, () => {
      document.body.classList.remove("cut-in");
      if (game.player) clearUlt(game);
    });
  game.events.on("draw:ground", ({ ctx }) => {
    const u = game.player.ult;
    if (!u) return;
    if (u.phase === "hold") drawAim(ctx, game, u);
    for (const f of u.fields) drawField(ctx, game, u, f, true);
    drawFalls(ctx, game, u, true);
    if (u.phase === "on") drawAura(ctx, game, u);
  });
  game.events.on("draw", ({ ctx, isBloom }) => {
    const u = game.player.ult;
    if (isBloom) return;
    if (game.mode === "playing") teach(game);
    if (!u) return;
    for (const f of u.fields) drawField(ctx, game, u, f, false);
    drawSprouts(ctx, game, u);
    drawFalls(ctx, game, u, false);
  });
}

// 攒满了告诉玩家这招叫什么、能不能长按；开着的时候告诉他能再按一次。说过几次就不再说（prompt-board 的 teach）
function teach(game) {
  const p = game.player,
    u = p.ult,
    def = u?.def || currentUlt(game),
    where = { x: p.x, y: p.y - 104 };
  if (!game.enemies.some(e => e.hp > 0 && e.alert && Math.hypot(e.x - p.x, e.y - p.y) < 420)) return;
  const early = p.energy < 100;
  if (!u && p.energy >= ultNeed(game))
    game.prompts.offer({
      kind: "strike",
      text: `Q ${def.name}${early ? " · 现在放只有一半威力" : def.hold ? " · 按住能瞄准" : ""}`,
      key: early ? "ult-early" : "ult-ready",
      teach: early ? "ult-early" : def.hold ? "ult-hold" : "ult-ready",
      brief: TELL, // 攒着不放的时候别一直盖在敌人身上，左下角的 [Q] 一直都在
      ...where,
      color: COLORS[heroOf(game)],
    });
  if (u?.phase === "on" && def.again && !u.again && u.t > 1.2)
    game.prompts.offer({ kind: "status", text: "再按 Q 提前收招", key: "ult-again", teach: "ult-again", ...where, color: u.color });
}

// 幻影跟着打：每道慢一点点，从不同方向补在同一个人身上
function echo(game, u, e, damage) {
  const p = game.player,
    { count, power } = u.echo;
  for (let i = 0; i < count; i++)
    at(u, 0.07 + i * 0.05, () => {
      if (e.hp <= 0 || !game.enemies.includes(e)) return;
      const a = Math.atan2(e.y - p.y, e.x - p.x) + ((i + 1) * Math.PI * 2) / (count + 1),
        x = e.x - Math.cos(a) * (e.r + 44),
        y = e.y - Math.sin(a) * (e.r + 44);
      ghost(game, u, x, y, 0.24);
      game.vfx.addSlash({
        x: e.x,
        y: e.y,
        angle: a,
        arc: 1.9,
        radius: e.r + 40,
        dir: i % 2 ? 1 : -1,
        color: u.color,
        core: "#f0f9ff",
        width: 15,
        life: 0.16,
      });
      game.damageEnemy(e, Math.max(1, Math.round(damage * power)), false, Math.cos(a) * 30, Math.sin(a) * 30, false, false, {
        phantom: true,
        angle: a,
      });
    });
}

// 觉醒还剩多少，给血条上方那一行用
export function ultStatus(game) {
  const u = game.player.ult;
  if (u?.phase === "hold")
    return { icon: "nova", label: u.def.name, frac: Math.min(1, u.t / u.def.hold.time), bright: Math.abs(u.t - u.def.hold.time) <= ULT.perfect };
  if (u?.phase !== "on" || !u.def.time || u.ended) return null;
  return { icon: "nova", label: u.def.name, frac: Math.min(1, u.left / u.span), low: u.left < 1.5 };
}
