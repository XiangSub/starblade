// 兵器熟练度的词条，每条都有真效果。名字和说明在 src/weapon-mastery.js，这里只写什么时候触发、发生什么。
// 写法：PERKS[兵器][词条] = { 事件: k => … }。k 里有 g 游戏、p 玩家、d 事件带来的数据、mem 这一条自己记的东西、dt。
// 事件除了游戏自己的，还有 dash（刚冲出去）和 dashing（冲刺途中每一步）。
// 有几条直接写在兵器文件里：速收居合（katana.js）、接环瞬冲（weapons.js）、速弦凝霜（bow.js）、瞬转拉锯（chainsaw.js），巨剑和两把盾也是
import { hitGuard } from "../finisher.js";
import { alongLine, clearBullets, inCircle } from "./right-click.js";

const ICE = "#7dd3fc", GOLD = "#f5c451", FIRE = "#ff6b35";
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const living = (g, o, r, skip = null) => g.enemies.filter(e => e.hp > 0 && e !== skip && gap(e, o) <= r + e.r);
const closest = (g, o, r, skip) => living(g, o, r, skip).sort((a, b) => gap(a, o) - gap(b, o))[0];
const isLight = e => !e.isBoss && !e.elite && !e.knockImmune;
const chilled = (e, time) => { e.chillTimer = Math.max(e.chillTimer || 0, time); };

function hurt(g, e, damage, { a = 0, push = 0, stun = 0, chill = 0, crit = false } = {}) {
  if (e.hp <= 0) return;
  if (chill) chilled(e, chill);
  if (stun && !e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, stun);
  if (damage) g.damageEnemy(e, Math.round(damage * g.player.dmgMult), crit, Math.cos(a) * push, Math.sin(a) * push, false);
}
// 炸开一圈
function burst({ g }, x, y, radius, damage, color, more = {}) {
  g.vfx?.addRing?.(x, y, radius, color, 5, 0.28);
  for (const e of living(g, { x, y }, radius, more.skip)) hurt(g, e, damage, { ...more, a: angleTo({ x, y }, e) });
}
// 打一条线
function lineHit({ g }, from, to, width, damage, color, more = {}) {
  g.vfx?.addBeam?.(from.x, from.y, to.x, to.y, color, width * 0.6, 0.2);
  for (const e of g.enemies.slice()) if (e.hp > 0 && alongLine(from, to, width + e.r)(e)) hurt(g, e, damage, { a: angleTo(from, to), ...more });
}
function bolt({ g, p }, o, angle, damage, color, more = {}) {
  g.bullets.push({ x: o.x, y: o.y, vx: Math.cos(angle) * 760, vy: Math.sin(angle) * 760, r: 9, dmg: Math.round(damage * p.dmgMult), color, friendly: true, life: (more.homing ? 360 : 230) / 760, angle, /* 追人的要拐弯，多留一点 */ ...(more.pierce ? { hitSet: new Set() } : {}), ...more });
}
const pushAway = ({ g, p }, radius, speed) => { for (const e of living(g, p, radius)) if (isLight(e)) { const a = angleTo(p, e); e.vx += Math.cos(a) * speed; e.vy += Math.sin(a) * speed; } };
const pullIn = (g, to, list, speed) => { for (const e of list) if (isLight(e) && gap(e, to) > 60) { const a = angleTo(e, to); e.vx += Math.cos(a) * speed; e.vy += Math.sin(a) * speed; } };
const ahead = (p, d, a = p.aimAngle) => ({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
// 某样东西刚换了一个新的，就返回它
const fresh = (mem, key, value) => { const changed = value && value !== mem[key]; mem[key] = value; return changed ? value : null; };
// 留在地上一会儿的东西
const leave = (mem, field) => { mem.fields = [...(mem.fields || []), { t: field.time, tick: 0, ...field }].slice(-4); };
function stepFields({ mem, dt }, act) {
  if (!mem.fields?.length) return;
  for (const f of mem.fields) { f.t -= dt; f.tick -= dt; if (f.tick <= 0) { f.tick = 0.4; act(f); } }
  mem.fields = mem.fields.filter(f => f.t > 0);
}

export const PERKS = {
  katana: {
    linger_wave: { step(k) { // 留刃开始往回收的那一下
      for (const b of k.p.lingerBlades || []) {
        if (b.phase !== "return" || b.waved) continue;
        b.waved = true;
        const e = closest(k.g, b, 260);
        bolt(k, b, e ? angleTo(b, e) : k.p.aimAngle, 40, "#5efbff", { r: 18, pierce: true, isWave: true });
      }
    } },
    parry_iai: { parry({ g, p }) {
      if (!p.iaijutsu) return;
      p.iaijutsu.ready = true;
      p.iaijutsu.flashTimer = 0.55;
      g.vfx?.addText?.(p.x, p.y - 54, "弹反瞬居合!", GOLD, 19, -46, 0.7);
    } },
    cross_draw: { slash(k) { // 真·居合：在刀尖那里再横着来一道
      const last = fresh(k.mem, "draw", k.p.iaijutsu?.lastDraw);
      if (!last?.isJust) return;
      const c = ahead(k.p, 90, k.d.attack.aim), side = k.d.attack.aim + Math.PI / 2;
      lineHit(k, { x: c.x - Math.cos(side) * 85, y: c.y - Math.sin(side) * 85 }, { x: c.x + Math.cos(side) * 85, y: c.y + Math.sin(side) * 85 }, 26, 48, GOLD);
    } },
    storm_linger: { step({ g, p, mem, dt }) {
      mem.cd = Math.max(0, (mem.cd || 0) - dt);
      const b = mem.cd <= 0 && (p.lingerBlades || []).find(o => o.phase === "spin"), e = b && closest(g, b, 120);
      if (!e) return;
      mem.cd = 0.35;
      g.vfx?.addBolt?.(b.x, b.y, e.x, e.y, "#38f2ff", 3, 0.16);
      hurt(g, e, 20);
    } },
  },

  daggers: {
    chain_pin: { kill({ g, p, d: { enemy } }) {
      const pin = p.shadowPin, next = enemy && pin?.lastWarp?.targetId === enemy.id && g.enemies.find(o => o.hp > 0 && o !== enemy);
      if (!next) return;
      const a = angleTo(p, next);
      pin.proj = { x: p.x, y: p.y, vx: Math.cos(a) * 1180, vy: Math.sin(a) * 1180, angle: a, life: 0.24 };
    } },
    dash_clone: { dash: k => burst(k, k.p.x, k.p.y, 90, 30, "#c084fc", { push: 160 }) },
    parry_knives: { parry: k => { for (const off of [-0.32, 0.32]) bolt(k, k.p, k.p.aimAngle + off, 28, "#c084fc", { r: 8, homing: true }); } },
    frost_blink: { step(k) { if (fresh(k.mem, "warp", k.p.shadowPin?.lastWarp)) burst(k, k.p.x, k.p.y, 100, 18, ICE, { chill: 2 }); } },
    shadow_fan: { hit(k) {
      k.mem.hits = (k.mem.hits || 0) + 1;
      if (k.mem.hits % 8 === 0) burst(k, k.p.x, k.p.y, 100, 22, "#c084fc", { crit: true });
    } },
  },

  scythe: {
    vortex_pull: { slash({ g, p, d }) {
      if (!d.attack.isHeavy) return;
      g.vfx?.addRing?.(p.x, p.y, 130, "#ff3b6b", 4, 0.26);
      pullIn(g, p, living(g, p, 150), 460);
    } },
    parry_soul: { parry({ p }) { if (p.scytheSoul) Object.assign(p.scytheSoul, { stacks: Math.min(3, p.scytheSoul.stacks + 1), timer: 8 }); } },
    soul_clear: { "before:slash"({ g, p, d }) {
      if (!d.attack.isHeavy || p.scytheSoul?.stacks < 3 || !clearBullets(g, inCircle(p.x, p.y, 130)).length) return;
      g.vfx?.addRing?.(p.x, p.y, 130, "#ff3b6b", 7, 0.3);
    } },
    reap_nova: { kill: k => k.d.enemy && burst(k, k.d.enemy.x, k.d.enemy.y, 80, 24, "#ff3b6b", { skip: k.d.enemy }) },
    abyss_wake: { dash({ mem, p }) { mem.from = { x: p.x, y: p.y }; }, dashing(k) {
      if (k.p.scytheSoul?.stacks < 3 || !k.mem.from || gap(k.p, k.mem.from) < 55) return;
      k.mem.from = { x: k.p.x, y: k.p.y };
      burst(k, k.p.x, k.p.y, 72, 26, "#ff3b6b");
    } },
  },

  lance: {
    kick_recall: { hit({ p }) { if (p.lanceThrow?.state === "stuck") p.lanceThrow.stuckTimer -= 0.5; } },
    wall_emp: { step(k) { // 掷出去扎中的第一个人
      const s = k.p.lanceThrow;
      if (s?.state !== "flying") { k.mem.done = false; return; }
      if (k.mem.done || !(s.pierceHits > 0)) return;
      k.mem.done = true;
      burst(k, s.x, s.y, 90, 45, "#38bdf8", { stun: 0.5 });
    } },
    parry_rail: { parry({ g, p }) {
      const e = closest(g, p, 280); // 只打画面里的
      if (!e) return;
      g.vfx?.addBeam?.(p.x, p.y, e.x, e.y, "#38bdf8", 18, 0.22);
      g.damageEnemy(e, Math.round(46 * p.dmgMult), true, 0, 0, true);
    } },
    catch_shock: { step(k) {
      const now = k.p.lanceThrow?.state, was = k.mem.was;
      k.mem.was = now;
      if (now === "held" && (was === "stuck" || was === "returning")) burst(k, k.p.x, k.p.y, 100, 34, "#38bdf8", { push: 460 });
    } },
    twin_rails: { slash(k) {
      if (!k.d.attack.isHeavy) return;
      for (const off of [-0.245, 0.245]) lineHit(k, ahead(k.p, 24, k.d.attack.aim + off), ahead(k.p, 180, k.d.attack.aim + off), 20, 34, "#38bdf8");
    } },
  },

  chakram: {
    parry_ring: { parry({ p }) { if (p.chakramMastery) p.chakramMastery.extraRings = Math.min(2, p.chakramMastery.extraRings + 1); } },
    mirror_throw: {
      "before:slash": ({ p, mem }) => { mem.strong = !!p.chakramMastery?.catchEmpowered; },
      slash({ g, p, mem, d }) {
        if (!mem.strong) return;
        const a = d.attack.aim + Math.PI;
        g.bullets.push({ x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 26, vx: Math.cos(a) * 790, vy: Math.sin(a) * 790, r: 17, dmg: Math.round(26 * p.dmgMult), color: GOLD, friendly: true, pierce: true, hitSet: new Set(), life: 1.55, angle: a, spin: 0, isChakram: true, outTimer: 0.26, returning: false, __masteryChecked: true });
      },
    },
    wall_shards: { step(k) { // 还没飞到头就折返，就是撞上墙了
      const seen = (k.mem.seen ||= new Set());
      for (const b of k.g.bullets) {
        if (!b.isChakram) { seen.delete(b); continue; }
        if (!b.returning || b.recalled) { if (!b.returning) seen.delete(b); continue; }
        if (seen.has(b)) continue;
        seen.add(b);
        if (!(b.outTimer > 0)) continue;
        for (const off of [-0.5, 0.5]) bolt(k, b, Math.atan2(b.vy, b.vx) + off, 24, "#1ed760", { r: 8, homing: true });
      }
    } },
    tether_beam: { step({ g, mem, dt }) {
      const rings = g.bullets.filter(b => b.isChakram);
      if (rings.length < 3 || (mem.cd = (mem.cd || 0) - dt) > 0) return;
      mem.cd = 0.25;
      const e = g.enemies.find(o => o.hp > 0 && gap(o, rings[0]) < 120);
      if (!e) return;
      g.vfx?.addBolt?.(rings[0].x, rings[0].y, e.x, e.y, "#1ed760", 3, 0.16);
      hurt(g, e, 18);
    } },
  },

  gauntlets: {
    parry_ki: { parry({ p: { gauntletFury: s } }) { if (s) Object.assign(s, { ki: Math.min(s.maxKi, s.ki + 3), decayTimer: 5 }); } },
    aftershock: { slash(k) {
      if (!k.d.attack.isHeavy) return;
      clearBullets(k.g, inCircle(k.p.x, k.p.y, 100));
      k.g.vfx?.addRing?.(k.p.x, k.p.y, 100, "#fb923c", 6, 0.28);
      pushAway(k, 100, 300);
    } },
    wall_det: { step(k) { // 冲击波散掉的地方
      const waves = k.p.gauntletFury?.waves || [];
      for (const w of k.mem.waves || []) if (!waves.includes(w)) burst(k, w.x, w.y, 90, 60, "#ffd166", { push: 420 });
      k.mem.waves = [...waves];
    } },
    dash_tackle: { dash({ mem }) { mem.met = new Set(); }, dashing({ g, p, mem }) {
      const s = p.gauntletFury, met = (mem.met ||= new Set());
      for (const e of s ? living(g, p, p.r + 26) : []) if (!met.has(e)) { met.add(e); Object.assign(s, { ki: Math.min(s.maxKi, s.ki + 2), decayTimer: 5 }); }
    } },
    back_blast: { step(k) {
      const n = k.p.gauntletFury?.detonations || 0, more = n > (k.mem.n ?? n);
      k.mem.n = n;
      if (!more) return;
      const o = ahead(k.p, -60);
      burst(k, o.x, o.y, 80, 50, "#fb923c", { push: 560 });
    } },
  },

  anchor: {
    ice_drag: { step(k) { // 拽到面前再炸开
      const hook = fresh(k.mem, "hook", k.p.anchorState?.hookLast);
      if (hook?.ok && hook.type === "enemy") k.mem.wait = 0.2;
      if (!(k.mem.wait > 0) || (k.mem.wait -= k.dt) > 0) return;
      const o = ahead(k.p, 60);
      burst(k, o.x, o.y, 90, 20, ICE, { chill: 2.2 });
    } },
    parry_slam: { parry({ mem }) { mem.ready = true; }, "before:slash"({ g, p, mem, d }) {
      if (!mem.ready || !d.attack.isHeavy) return;
      mem.ready = false;
      d.attack.rangeMult *= 1.12;
      g.vfx?.addRing?.(p.x, p.y, 90, ICE, 5, 0.24);
    } },
    anchor_quake: { slash(k) {
      if (!k.d.attack.isHeavy) return;
      clearBullets(k.g, inCircle(k.p.x, k.p.y, 140));
      k.g.vfx?.addRing?.(k.p.x, k.p.y, 140, ICE, 6, 0.3);
      for (const e of living(k.g, k.p, 140)) chilled(e, 1.4);
      pushAway(k, 140, 260);
    } },
    chain_pull: { step({ g, p, mem }) {
      const hook = fresh(mem, "hook", p.anchorState?.hookLast);
      if (hook?.ok && hook.type === "enemy") pullIn(g, p, g.enemies.filter(e => e.hp > 0 && alongLine(p, ahead(p, 300), 90)(e)), 620);
    } },
    whale_wake: {
      slash({ g, mem, d }) { mem.at = d.attack.isHeavy && (d.attack.anchorChainLen || 0) >= 1.8 ? g.time : -9; },
      kill(k) { if (k.d.enemy && k.g.time - (k.mem.at ?? -9) <= 0.12) burst(k, k.d.enemy.x, k.d.enemy.y, 90, 48, ICE, { chill: 1.6, skip: k.d.enemy }); },
    },
  },

  bow: {
    parry_volley: { parry(k) { for (const off of [-0.3, 0, 0.3]) bolt(k, k.p, k.p.aimAngle + off, 30, "#bae6fd", { homing: true }); for (const e of living(k.g, k.p, 160)) chilled(e, 1.6); } },
    pierce_chill: { "bow:embed"(k) {
      const { perfect, type, x, y, angle, enemyId } = k.d.embedded;
      if (perfect && type === "enemy") burst(k, x + Math.cos(angle) * 44, y + Math.sin(angle) * 44, 95, 28, ICE, { chill: 1.8, skip: k.g.enemies.find(e => e.id === enemyId) });
    } },
    backstep_ice: {
      dash: ({ mem, p }) => leave(mem, { x: p.x, y: p.y, r: 105, time: 2.6 }),
      step: k => stepFields(k, f => { for (const e of living(k.g, f, f.r)) hurt(k.g, e, 6, { chill: 0.8 }); }),
      "draw:ground"({ d: { ctx }, mem }) {
        for (const f of mem.fields || []) { ctx.save(); ctx.globalAlpha = Math.min(0.34, f.t * 0.34); ctx.fillStyle = "#a5d8ff"; ctx.beginPath(); ctx.ellipse(f.x, f.y + 14, f.r, f.r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha *= 2; ctx.strokeStyle = "#e0f7ff"; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore(); }
      },
    },
    aurora_shot: {
      "bow:embed"({ g, mem, d: { embedded: o } }) {
        if (!o.perfect || o.type !== "enemy" || g.time < (mem.next || 0)) return;
        mem.next = g.time + 1.2;
        mem.falls = [0, 1, 2].map(i => ({ t: 0.22 + i * 0.1, x: o.x + Math.cos(i * 2.1) * 42, y: o.y + Math.sin(i * 2.1) * 42 }));
      },
      step(k) {
        for (const f of k.mem.falls || []) if ((f.t -= k.dt) <= 0) { k.g.vfx?.addBeam?.(f.x + 30, f.y - 260, f.x, f.y, "#bae6fd", 10, 0.18); burst(k, f.x, f.y, 70, 26, "#bae6fd", { chill: 1.2 }); }
        if (k.mem.falls) k.mem.falls = k.mem.falls.filter(f => f.t > 0);
      },
    },
  },

  hammer: {
    beat_spark: { "hammer:forge": k => k.d.forge.onBeat && k.d.enemy && burst(k, k.d.enemy.x, k.d.enemy.y, 80, 22, FIRE) },
    parry_anvil: { parry({ g, p, d }) { // 马上砸他，就当踩中了第三拍
      const e = d.enemies?.find(o => o.hp > 0) || closest(g, p, 160);
      if (!e || !p.hammerState) return;
      Object.assign(p.hammerState, { forgeStacks: 2, forgeTargetId: e.id, forgeTarget: e, forgeLastHitTime: g.time - 0.44 });
      g.vfx?.addRing?.(e.x, e.y, e.r + 46, "#ffd166", 5, 0.28);
    } },
    molten_crack: {
      "hammer:slam": ({ p, mem, d }) => { if (d.slam.isHeavy) leave(mem, { from: ahead(p, 40), to: ahead(p, 160), a: p.aimAngle, time: 2.4 }); },
      step: k => stepFields(k, f => { for (const e of k.g.enemies.slice()) if (e.hp > 0 && alongLine(f.from, f.to, 26 + e.r)(e)) hurt(k.g, e, 14); }),
      "draw:ground"({ d: { ctx }, mem }) {
        for (const f of mem.fields || []) {
          ctx.save(); ctx.globalAlpha = Math.min(1, f.t); ctx.lineJoin = "bevel";
          for (const [color, width] of [["#160806", 15], [FIRE, 8], ["#ffd166", 3]]) {
            ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
            for (let i = 0; i <= 6; i++) { const bend = i % 2 ? 9 : i ? -7 : 0, x = f.from.x + (f.to.x - f.from.x) * i / 6 - Math.sin(f.a) * bend, y = f.from.y + (f.to.y - f.from.y) * i / 6 + Math.cos(f.a) * bend + 14; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
            ctx.stroke();
          }
          ctx.restore();
        }
      },
    },
    heavy_guard: { "hammer:slam": ({ g, mem, d }) => { if (d.slam.isHeavy) mem.until = g.time + 0.7; }, "before:hurt"({ g, p, mem, d }) {
      if (g.time > (mem.until || 0)) return;
      d.damage = Math.max(1, Math.round(d.damage * 0.65));
      g.vfx?.addRing?.(p.x, p.y, 50, FIRE, 4, 0.2);
    } },
    forge_nova: { kill: k => k.d.enemy?.armorShatterTimer > 0 && burst(k, k.d.enemy.x, k.d.enemy.y, 90, 60, FIRE, { push: 380, skip: k.d.enemy }) },
  },

  chainsaw: {
    parry_vent: { parry({ g, p }) {
      if (p.sawRev) Object.assign(p.sawRev, { heat: 0, stall: 0 });
      if (p.chainsawState) p.chainsawState.grindTime = Math.max(p.chainsawState.grindTime, 1.8);
      g.vfx?.addRing?.(p.x, p.y, 84, "#ffd166", 4, 0.24);
    } },
    oil_spray: { "chainsaw:tick"(k) {
      if (k.d.mult < 2 || (k.mem.n = (k.mem.n || 0) + 1) % 6) return;
      const o = ahead(k.p, 72);
      burst(k, o.x, o.y, 70, 12, FIRE);
      for (const e of living(k.g, o, 70)) hitGuard(k.g, e, "light");
    } },
    slide_rip: { dash({ g, mem }) { mem.until = g.time + 1.2; }, "chainsaw:tick"({ g, p, mem, d }) {
      if (g.time > (mem.until || 0)) return;
      mem.until = 0;
      const e = closest(g, p, 110);
      if (!e) return;
      hurt(g, e, 46, { crit: true });
      g.vfx?.addText?.(e.x, e.y - e.r - 24, "撕裂!", "#ffd166", 18, -44, 0.6);
    } },
    overrev_saw: { kill({ g, p }) {
      const s = p.chainsawState;
      if (!(s?.heatMult >= 2)) return;
      s.fuel = Math.min(s.fuelMax || 100, s.fuel + 10);
      clearBullets(g, inCircle(p.x, p.y, 115));
      g.vfx?.addRing?.(p.x, p.y, 115, "#ff9f1c", 4, 0.24);
    } },
  },
};

// 哪些事件要听。step 另外派生出 dash、dashing
export const PERK_EVENTS = Object.freeze([...new Set(Object.values(PERKS).flatMap(list => Object.values(list).flatMap(Object.keys)))].filter(name => !["step", "dash", "dashing"].includes(name)));
