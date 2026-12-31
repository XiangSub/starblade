import { random } from "./rng.js";
// Today's loadout rotates on the local calendar, independently of combat RNG.
import { WEAPONS } from "./weapons.js";
import { UPGRADES, SYNERGIES } from "./upgrades.js";
import { createStageTerrain, spawnWaveEnemies } from "./enemies.js";
import { drawShapeCue } from "./a11y-shapes.js";

const layouts = ["twin_pillars", "quad_cover", "cross_arena", "furnace", "open_barrels"];
export function dailyPlan(date = new Date()) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  return {
    day, weapon: WEAPONS[day % WEAPONS.length],
    synergy: SYNERGIES[(day + Math.floor(day / WEAPONS.length)) % SYNERGIES.length],
    layout: layouts[day % layouts.length],
  };
}

const packs = [
  ["rusher", "shooter", "spread"],
  ["bomber", "assassin", "shooter"],
  ["rusher", "sniper", "warden"],
];

export function spawnTrialWave(g) {
  const t = g.trial;
  const [front, rear, special] = packs[(t.day + g.waveIdx) % packs.length];
  const entries = [{ type: front, n: 3 }, { type: rear, n: 2 }, { type: special, n: 1 + t.phase }];
  if (t.phase === 2) entries.push({ type: "assassin", n: 1 });
  g.enemies = spawnWaveEnemies(entries, g.arenaW, g.arenaH, g.player, 0.93 + t.phase * 0.16, {
    pillars: g.pillars, eliteChance: 0.07 + 0.09 * t.phase, speedMult: 1 + t.phase * 0.09,
  });
  g._waveReady();
  for (const e of g.enemies) g.vfx.addRing(e.x, e.y, e.r * 3, e.color, 3, 0.35);
}

export function startTrial(g) {
  const t = g.trial;
  Object.assign(t, { phase: 0, nextStrike: 6, strike: null });
  const p = g.player;
  for (const id of t.synergy.req) {
    const card = UPGRADES.find(c => c.id === id);
    card.apply(p);
    p.pickedCounts[id] = 1;
    p.relics.push({ id, name: card.name, icon: card.icon, rank: 1 });
  }
  p.synergies.add(t.synergy.id);
  const terrain = createStageTerrain(t.layout, g.arenaW, g.arenaH);
  g.pillars = terrain.pillars;
  g.barrels = terrain.barrels;
  g.showBanner("每日挑战 · 90 秒", t.synergy.name, t.weapon.name + " · 引诱敌人进入红圈，落雷前冲刺脱身");
  spawnTrialWave(g);
}

export function finishTrial(g, survived) {
  if (g.mode !== "playing") return;
  g.mode = survived ? "victory" : "gameover";
  g.audio.setBossMode(false);
  g.audio.setSlowMo(false);
  g.ui.hideBanner();
  g._vacuumAllPickups();
  const sum = g._buildSummary();
  const r = g.meta.data.records;
  const previous = r.trialDay === g.trial.day ? r.trialBest : 0;
  r.trialDay = g.trial.day;
  r.trialBest = Math.max(previous, sum.score);
  r.trialAllTime = Math.max(r.trialAllTime || 0, sum.score);
  g.meta.save();
  g.ui.syncMeta(g.meta);
  g.ui.showEnd(survived, { ...sum, trial: true, stage: g.trial.synergy.name,
    best: r.trialBest, allTime: r.trialAllTime, personalBest: sum.score > previous });
}

export function updateTrial(g, dt) {
  const t = g.trial;
  const p = g.player;
  const phase = Math.floor(g.runTime / 30);
  if (phase > t.phase) {
    t.phase = phase;
    g.audio.setBossMode(phase === 2);
    p.hp = Math.min(p.maxHp, p.hp + 20);
    p.energy = Math.min(100, p.energy + 35);
    g.vfx.addRing(p.x, p.y, 140, "#4fffc4", 5, 0.42);
    g.ui.showToast(phase === 1 ? "第二轮 · 雷暴加速" : "最终轮 · 猎杀狂潮", "恢复 20 生命与 35 星核能量");
  }
  // Telegraph on simulation time, so hitstop and bullet time never steal the escape window.
  if (!t.strike && g.runTime >= t.nextStrike && g.runTime < 89) {
    t.strike = { x: p.x, y: p.y, radius: 103, remaining: 1 };
    t.nextStrike = g.runTime + 6 - t.phase * 1.4;
    g.audio.playWarning();
  }
  if (!t.strike) return;
  const s = t.strike;
  s.remaining -= dt;
  if (s.remaining > 0) return;
  t.strike = null;
  g.audio.playLightning();
  g.vfx.addBolt(s.x + 38, s.y - 460, s.x, s.y, "#ff547e", 8, 0.23);
  g.vfx.addRing(s.x, s.y, s.radius, "#ff547e", 7, 0.28);
  g.vfx.spawnSparks(s.x, s.y, 24, "#ff858d");
  g.vfx.addShake(8);
  for (const e of g.enemies.slice()) {
    if (Math.hypot(e.x - s.x, e.y - s.y) <= s.radius + e.r) g.damageEnemy(e, 155, false, 0, 0);
  }
  if (Math.hypot(p.x - s.x, p.y - s.y) <= s.radius + p.r) g.damagePlayer(18, s.x, s.y);
}

export function drawStrike(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = "rgba(255,45,88,0.14)";
  ctx.strokeStyle = "#ff466b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#ffafb7";
  ctx.beginPath();
  ctx.arc(0, 0, s.radius * Math.max(0, s.remaining), 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#ff466b";
    ctx.fillRect(-2, s.radius - 14, 4, 24);
  }
  drawShapeCue(ctx, 0, 0, Math.min(18, Math.max(9, s.radius * 0.25)), "danger", "#ff5b6e", 1.8);
  ctx.restore();
}

const contracts = [
  ["parries", "成功看破", 2], ["perfectDodges", "极限擦弹", 2],
  ["wallSlams", "撞墙或撞柱", 2], ["ripostes", "擦弹反击", 1],
  ["ultimates", "放出大招", 1], ["finishers", "破防终结", 1],
];

export function nextContract(g, boss) {
  const pool = contracts.filter(([key]) => key !== g.contract?.key &&
    (key !== "finishers" || boss) && (key !== "wallSlams" || !boss) &&
    (key !== "ultimates" || g.stageIdx > 0));
  const [key, label, goal] = pool[Math.floor(random() * pool.length)];
  return { key, label, goal, start: g.stats[key], done: false };
}

export function updateContract(g) {
  const c = g.contract;
  if (!c || c.done || g.stats[c.key] - c.start < c.goal) return;
  c.done = true;
  g.stats.contracts++;
  g.rerollsLeft++;
  g.runShards += 15;
  g.meta.addShards(15);
  g.audio.playPickup(true);
  g.ui.showToast("悬赏完成 · " + c.label, "星尘 +15  ·  本局强化重随 +1", "#65ffd4");
}
