import { drawPasserby } from "./passersby.js";
import { random, fxRandom } from "../rng.js";
// V0159 目标轮换与 30 种街头事件：6 大目标类型严格保证连续 3 次任务绝不重复同一种目标，30 种事件优先推送玩家未见过的！
import { createEnemy } from "../enemies.js";
import { glow } from "./city.js";
import { nameplate, plate } from "./landmark-art.js";
import { FOLK } from "./city-data.js";
import { isColdSpot, isReady } from "./pacing.js";
import { STREET_DUELS } from "../portraits.js";
import { duelMoves } from "../content/duelists.js";

const TAU = Math.PI * 2;

// 解救类事件里要救的是谁
const RESCUED = {
  ev_lost_child: { kind: "child", label: "迷路的小孩" }, ev_trapped_medic: { kind: "medic", label: "夜班医生" }, ev_courier_escort: { kind: "courier", label: "受伤信使" },
  ev_broken_drone: { kind: "drone", label: "故障快递机" }, ev_elder_umbrella: { kind: "elder", label: "拾伞老人" },
};
const PERSON_LABEL_RISE = 84;

export const OBJECTIVE_KINDS = ["rescue", "bounty", "recover", "sabotage", "survive", "duel"];

export const KIND_META = {
  rescue:   { label: "解救护送", color: "#5ef2c2" },
  bounty:   { label: "街头追剿", color: "#ff5a78" },
  recover:  { label: "追赃拾遗", color: "#ffd166" },
  sabotage: { label: "破坏拆解", color: "#ff9f43" },
  survive:  { label: "坚守信标", color: "#38f2ff" },
  duel:     { label: "街头切磋", color: "#c084fc" },
};

// 30 Distinct Street Events (5 per each of the 6 objective archetypes = 30 total!)
export const STREET_EVENTS = [
  // === rescue (5) ===
  { id: "ev_lost_child",     kind: "rescue",   name: "迷路的小孩",     desc: "击退围堵杂兵，护送雨夜迷路的小孩到安全点",     reward: 45 },
  { id: "ev_trapped_medic",  kind: "rescue",   name: "夜班医生遇袭",   desc: "解救被围困在街角的夜班医生",                   reward: 50 },
  { id: "ev_courier_escort", kind: "rescue",   name: "星尘信使求助",   desc: "替受伤信使清理障碍并抵达接应光圈",             reward: 45 },
  { id: "ev_broken_drone",   kind: "rescue",   name: "故障快递机",     desc: "靠近重启卡在路边的民用快递机并保护它",         reward: 40 },
  { id: "ev_elder_umbrella", kind: "rescue",   name: "雨巷拾伞老人",   desc: "赶走滋事恶徒，帮老人找回发光雨伞",             reward: 45 },
  // === bounty (5) ===
  { id: "ev_alley_muggers",  kind: "bounty",   name: "雨巷抢匪团伙",   desc: "拦下正在洗劫摊位的霓虹抢匪小队",               reward: 50 },
  { id: "ev_fleeing_thief",  kind: "bounty",   name: "追捕疾驰窃贼",   desc: "追上携带赃物的滑轮窃贼并将其击倒",             reward: 55 },
  { id: "ev_neon_gang",      kind: "bounty",   name: "飞车帮截杀",     desc: "击溃在街头飙车滋事的霓虹飞车帮",               reward: 55 },
  { id: "ev_blackmarket_hit",kind: "bounty",   name: "黑市通缉犯",     desc: "清剿潜伏在街区暗角的黑市高价通缉犯",           reward: 60 },
  { id: "ev_rogue_hound",    kind: "bounty",   name: "失控机械猎犬",   desc: "清除冲上主街的失控巡逻机械犬",                 reward: 45 },
  // === recover (5) ===
  { id: "ev_stolen_cargo",   kind: "recover",  name: "追回被劫货箱",   desc: "找回散落在街角的两只星尘商铺货箱",             reward: 45 },
  { id: "ev_dropped_data",   kind: "recover",  name: "散落黑匣子",     desc: "回收坠落街面的 2 枚加密飞行黑匣子",            reward: 50 },
  { id: "ev_train_drop",     kind: "recover",  name: "快车抛投包裹",   desc: "在被拾荒者抢走前拾取 2 只深渊快车空投包",      reward: 45 },
  { id: "ev_lost_blueprint", kind: "recover",  name: "阿洛遗失图纸",   desc: "替机修师阿洛捡回被风吹散的 2 份零件图纸",      reward: 50 },
  { id: "ev_energy_cells",   kind: "recover",  name: "泄漏星核电池",   desc: "紧急回收 2 颗掉落在街面的高能星核电池",        reward: 50 },
  // === sabotage (5) ===
  { id: "ev_power_blackout", kind: "sabotage", name: "街区突发停电",   desc: "挥刀劈开过载短路箱，重启周边霓虹路灯",         reward: 50 },
  { id: "ev_jammer_tower",   kind: "sabotage", name: "信号干扰塔",     desc: "斩断两座非法架设的电磁信号干扰柱",             reward: 50 },
  { id: "ev_illegal_turret", kind: "sabotage", name: "非法棱镜炮塔",   desc: "劈毁暗巷里自动锁敌的违章棱镜炮桩",             reward: 55 },
  { id: "ev_hacked_billboard",kind:"sabotage", name: "暴走全息桩",     desc: "击碎乱发高频闪光的被黑全息广告桩",             reward: 45 },
  { id: "ev_mine_sweep",     kind: "sabotage", name: "清理街头星雷",   desc: "安全斩爆黑帮埋在路口的 2 枚遥控星雷桩",        reward: 50 },
  // === survive (5) ===
  { id: "ev_grid_surge",     kind: "survive",  name: "电网过载守点",   desc: "站在稳压信标圈内坚守 6 秒直至电压恢复",        reward: 55 },
  { id: "ev_drone_swarm",    kind: "survive",  name: "无人机群袭",     desc: "守住紧急通讯光圈 6 秒并顶住巡飞蜂袭扰",        reward: 55 },
  { id: "ev_siren_lockdown", kind: "survive",  name: "街区封锁扫描",   desc: "留在屏蔽干扰圈内 6 秒躲过天眼全频扫描",        reward: 50 },
  { id: "ev_cryo_leak",      kind: "survive",  name: "冷媒管道泄压",   desc: "守在泄压阀旁 6 秒完成自动密封抢修",            reward: 50 },
  { id: "ev_ember_squall",   kind: "survive",  name: "熔炉灰暴来袭",   desc: "坚守避风补给圈 6 秒护住露天货摊",              reward: 50 },
  // === duel (5) ===
  { id: "ev_ronin_challenge",kind: "duel",     name: "流浪浪人切磋",   desc: "迎战街头游侠剑客，一对一分出高下",             reward: 65 },
  { id: "ev_shadow_blade",   kind: "duel",     name: "暗巷影刃挑战",   desc: "击败现身约战的蒙面影刃刺客",                   reward: 65 },
  { id: "ev_arena_champ",    kind: "duel",     name: "地下拳王约战",   desc: "在街头正面击倒前来踢馆的地下格斗冠军",         reward: 65 },
  { id: "ev_prism_duelist",  kind: "duel",     name: "棱镜剑客试招",   desc: "与追寻强者的棱镜剑客堂堂正正决斗",             reward: 65 },
  { id: "ev_bounty_hunter",  kind: "duel",     name: "赏金猎人拦路",   desc: "正面击退盯上你的金牌赏金猎人",                 reward: 70 },
];

export class StreetEventSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.active = null;
    this.cooldown = 8;
    this.walkDist = 0;
    this._lastPos = null;
    this.powerFlash = 0;
    window.__STARBLADE_EVENTS__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (!Array.isArray(s.seenEvents)) s.seenEvents = [];
    if (!Array.isArray(s.recentObjKinds)) s.recentObjKinds = [];
    if (!Number.isFinite(s.eventsDone)) s.eventsDone = 0;
    if (typeof s.lastEventId !== "string") s.lastEventId = "";
    return s;
  }

  applyMilestoneBonus() {
    const s = this._ensureSave();
    const tiers = Math.floor(s.seenEvents.length / 5);
    const p = this.game?.player;
    if (p && tiers > 0) {
      p.maxHp += tiers * 4;
      p.hp = p.maxHp;
    }
  }

  reset() {
    this.active = null;
    this.cooldown = 8;
    this.walkDist = 0;
    this._lastPos = null;
    this.powerFlash = 0;
  }

  // Strict non-consecutive event ID & 3-consecutive non-repeat objective kind picker, ALWAYS preferring unseen events first!
  pickNextEvent(rngFn = random) {
    const s = this._ensureSave();
    const forbidden = new Set(s.recentObjKinds.slice(-2));
    const eligible = STREET_EVENTS.filter(ev => ev.id !== s.lastEventId && !forbidden.has(ev.kind));
    const unseen = eligible.filter(ev => !s.seenEvents.includes(ev.id));
    // 没看过的里面，先抽剩得最多的那一类；不然最后几个会撞上「三次内不同类」的规则，没看完就开始重复
    const leftOf = kind => STREET_EVENTS.filter(ev => ev.kind === kind && !s.seenEvents.includes(ev.id)).length, most = Math.max(0, ...unseen.map(ev => leftOf(ev.kind)));
    const pool = unseen.length ? unseen.filter(ev => leftOf(ev.kind) === most) : eligible;
    const chosen = pool[Math.floor(rngFn() * pool.length)] || STREET_EVENTS.find(e => e.id !== s.lastEventId) || STREET_EVENTS[0];

    s.lastEventId = chosen.id;
    s.recentObjKinds = [...s.recentObjKinds.slice(-1), chosen.kind];
    if (!s.seenEvents.includes(chosen.id)) s.seenEvents.push(chosen.id);
    this.adv._persist();
    return chosen;
  }

  _findSpot(originX, originY, minD = 160, maxD = 320) {
    const map = this.adv.map;
    const folk = map.id === "city" ? Object.values(FOLK) : [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU + fxRandom() * 0.25;
      const d = minD + ((i * 53) % (maxD - minD));
      const x = originX + Math.cos(a) * d, y = originY + Math.sin(a) * d;
      if (map.walkable(x, y, 24) && folk.every(f => Math.hypot(x - f.x, y - f.y) > 105)) return { x, y };
    }
    const st = map.street(originX + 180, originY);
    return { x: st[0], y: st[1] };
  }

  triggerEvent(forceEvent = null) {
    const g = this.game, p = g.player, map = this.adv.map;
    const def = forceEvent || this.pickNextEvent();
    const spot = this._findSpot(p.x, p.y, 175, 290);
    const ev = {
      def,
      kind: def.kind,
      color: KIND_META[def.kind].color,
      x: spot.x,
      y: spot.y,
      t: 0,
      holdTime: 0,
      holdNeed: 6.0,
      nodes: [],
      foes: [],
      done: false,
    };

    const spawnFoe = (type, x, y, elite = false) => {
      const t = map.tier(x, y);
      const e = createEnemy(type, x, y, t * t * (g.difficulty.hpMult || 1) * 1.45, { elite, speedMult: g.difficulty.speedMult || 1, warm: !isColdSpot(map, x, y) });
      e.post = [[x, y], [x, y]];
      e.leg = 0;
      e.alert = true;
      e.streetEventId = def.id;
      g.enemies.push(e);
      ev.foes.push(e);
      return e;
    };

    if (def.kind === "rescue") {
      ev.nodes.push({ x: spot.x, y: spot.y, done: false, label: RESCUED[def.id]?.label || "受困市民" });
      const s2 = this._findSpot(spot.x, spot.y, 65, 110);
      spawnFoe("rusher", s2.x, s2.y, false);
    } else if (def.kind === "bounty") {
      spawnFoe("skater", spot.x, spot.y, false);
      const s2 = this._findSpot(spot.x, spot.y, 70, 120);
      spawnFoe("hound", s2.x, s2.y, false);
    } else if (def.kind === "recover") {
      const s2 = this._findSpot(spot.x, spot.y, 90, 160);
      ev.nodes.push(
        { x: spot.x, y: spot.y, done: false, label: "遗落目标 #1" },
        { x: s2.x, y: s2.y, done: false, label: "遗落目标 #2" },
      );
    } else if (def.kind === "sabotage") {
      const s2 = this._findSpot(spot.x, spot.y, 90, 160);
      const isBlackout = def.id === "ev_power_blackout";
      ev.nodes.push(
        { x: spot.x, y: spot.y, done: false, label: isBlackout ? "短路配电箱 #1" : "违章装置 #1" },
        { x: s2.x, y: s2.y, done: false, label: isBlackout ? "短路配电箱 #2" : "违章装置 #2" },
      );
    } else if (def.kind === "survive") {
      ev.holdTime = 0;
      const s2 = this._findSpot(spot.x, spot.y, 120, 180);
      spawnFoe("drone", s2.x, s2.y, false);
    } else if (def.kind === "duel") {
      const rival = spawnFoe("duelist", spot.x, spot.y, true);
      rival.look = STREET_DUELS.find(d => d.eventId === def.id)?.style; // 场上的人和对决头像是同一个
      if (rival.look === "champ") rival.r = 23;
      rival.hp = rival.maxHp = Math.round(rival.maxHp * duelMoves(rival).hp);
    }

    this.active = ev;
    if (def.kind === "duel") g.duelIntro?.showFor("street", def.id, { venue: "裂渊城 · 街头切磋" });
    this.walkDist = 0;
    this.cooldown = 75;
    g.audio?.playWarning?.();
    g.vfx?.addRing?.(spot.x, spot.y, 130, ev.color, 6, 0.42);
    g.ui?.showToast?.(`街头事件：${def.name}`, `${KIND_META[def.kind].label} · ${def.desc}`, ev.color);
    return ev;
  }

  completeActive() {
    const ev = this.active;
    if (!ev || ev.done) return false;
    ev.done = true;
    if (ev.def.id === "ev_power_blackout") this.powerFlash = 0.7;
    this.active = null;
    const g = this.game, p = g.player, s = this._ensureSave();
    const prevTiers = Math.floor((s.seenEvents.length - 1) / 5);
    s.eventsDone = (s.eventsDone || 0) + 1;
    const rw = ev.def.reward || 45;
    if (g.meta?.data) {
      g.meta.data.shards = (g.meta.data.shards || 0) + rw;
      g.meta.save?.();
    }
    p.hp = Math.min(p.maxHp, p.hp + 20);
    p.energy = Math.min(100, (p.energy || 0) + 25);
    if (Math.floor(s.seenEvents.length / 5) > prevTiers) {
      p.maxHp += 4; p.hp = Math.min(p.maxHp, p.hp + 4);
    }
    this.adv._persist();
    g.audio?.playSynergy?.();
    g.vfx?.addRing?.(p.x, p.y, 160, ev.color, 7, 0.45);
    g.vfx?.addText?.(p.x, p.y - 44, `事件完成! +${rw}✦`, ev.color, 21, -46, 1.25);
    return true;
  }

  getProgressText() {
    const ev = this.active;
    if (!ev) return "";
    if (ev.kind === "survive") return `坚守光圈 ${ev.holdTime.toFixed(1)} / ${ev.holdNeed.toFixed(0)} 秒`;
    if (ev.kind === "bounty" || ev.kind === "duel") {
      const alive = ev.foes.filter(e => e.hp > 0).length;
      return `击败目标 ${ev.foes.length - alive} / ${ev.foes.length}`;
    }
    if (ev.kind === "rescue") {
      const foesLeft = ev.foes.filter(e => e.hp > 0).length;
      return foesLeft > 0 ? `先清敌（剩 ${foesLeft}）再护送` : "靠近市民完成解救";
    }
    const done = ev.nodes.filter(n => n.done).length;
    return `${ev.kind === "sabotage" ? "挥刀击碎" : "回收"} ${done} / ${ev.nodes.length}`;
  }

  update(dt) {
    const g = this.game, p = g.player, w = this.adv;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.powerFlash > 0) this.powerFlash = Math.max(0, this.powerFlash - dt);

    if (this._lastPos) {
      const stepD = Math.hypot(p.x - this._lastPos[0], p.y - this._lastPos[1]);
      if (stepD < 140) this.walkDist += stepD;
    }
    this._lastPos = [p.x, p.y];

    // Auto-trigger next unseen non-repeating Street Event as player roams the streets!
    if (!this.active) {
      if (isReady(g, "streetEvents") && this.cooldown <= 0 && this.walkDist >= 620 && !w.fighting && w.down <= 0 && !w.hop && !w.mapOpen && !w.shop?.open) {
        this.triggerEvent();
      }
      return;
    }

    const ev = this.active;
    ev.t += dt;
    // Cancel cleanly if player walks far away (> 980px) or times out (75s)
    if (ev.t > 75 || Math.hypot(p.x - ev.x, p.y - ev.y) > 980) {
      this.active = null;
      this.cooldown = 12;
      return;
    }

    if (ev.kind === "bounty" || ev.kind === "duel") {
      if (ev.foes.every(e => e.hp <= 0)) this.completeActive();
    } else if (ev.kind === "rescue") {
      const clear = ev.foes.every(e => e.hp <= 0);
      if (clear && Math.hypot(p.x - ev.x, p.y - ev.y) < 62) this.completeActive();
    } else if (ev.kind === "recover") {
      for (const nd of ev.nodes) {
        if (!nd.done && Math.hypot(p.x - nd.x, p.y - nd.y) < 58) {
          nd.done = true;
          g.audio?.playPickup?.(true);
          g.vfx?.addRing?.(nd.x, nd.y, 110, ev.color, 5, 0.35);
        }
      }
      if (ev.nodes.every(n => n.done)) this.completeActive();
    } else if (ev.kind === "sabotage") {
      for (const nd of ev.nodes) {
        if (!nd.done && Math.hypot(p.x - nd.x, p.y - nd.y) < 120 && p.slashSwingTimer > 0) {
          nd.done = true;
          g.audio?.playShieldBreak?.();
          g.vfx?.addRing?.(nd.x, nd.y, 125, ev.color, 6, 0.36);
          g.vfx?.spawnSparks?.(nd.x, nd.y, 16, ev.color);
        }
      }
      if (ev.nodes.every(n => n.done)) this.completeActive();
    } else if (ev.kind === "survive") {
      if (Math.hypot(p.x - ev.x, p.y - ev.y) <= 115) {
        ev.holdTime += dt;
        if (ev.holdTime >= ev.holdNeed) this.completeActive();
      }
    }
  }

  drawBelow(ctx, t) {
    const ev = this.active;
    if (!ev) return;
    const v = this.adv.view;
    ctx.save();
    if (ev.kind === "survive" && v.sees(ev.x, ev.y, 180)) {
      const pct = Math.min(1, ev.holdTime / ev.holdNeed);
      ctx.fillStyle = "rgba(56, 242, 255, 0.14)";
      ctx.beginPath(); ctx.arc(ev.x, ev.y, 110, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(56, 242, 255, 0.4)";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(ev.x, ev.y, 110, 0, TAU); ctx.stroke();
      ctx.strokeStyle = "#5ef2c2";
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(ev.x, ev.y, 110, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * pct); ctx.stroke();
    }

    // Bespoke world props for signature events: Lost Child lantern, Neon Gang pursuit hover-bike, Muggers crates, Blackout arcs!
    if (ev.def.id === "ev_neon_gang") {
      for (const foe of ev.foes) {
        if (foe.hp <= 0 || !v.sees(foe.x, foe.y, 140)) continue;
        ctx.save();
        ctx.translate(foe.x, foe.y);
        ctx.rotate(Math.atan2(foe.vy || 0.01, foe.vx || 1));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255,90,120,0.45)";
        ctx.fillRect(-34, -4, 22, 8);
        ctx.strokeStyle = "#38f2ff"; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.roundRect(-18, -11, 36, 22, 7); ctx.stroke();
        ctx.restore();
      }
    } else if (ev.def.id === "ev_alley_muggers" && v.sees(ev.x, ev.y, 140)) {
      ctx.save();
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(ev.x, ev.y, 64, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    for (const nd of ev.nodes) {
      if (nd.done || !v.sees(nd.x, nd.y, 160)) continue;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.68 + Math.sin(t * 5 + nd.x) * 0.2;
      ctx.drawImage(glow(ev.color), nd.x - 56, nd.y - 56, 112, 112);
      if (ev.def.id === "ev_power_blackout") {
        ctx.strokeStyle = "#38f2ff"; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(nd.x, nd.y);
        ctx.lineTo(nd.x + Math.cos(t * 19 + nd.x) * 26, nd.y + Math.sin(t * 23 + nd.y) * 26);
        ctx.stroke();
      }
      ctx.restore();
      const person = RESCUED[ev.def.id], labelY = nd.y - (person ? PERSON_LABEL_RISE : 34);
      ctx.strokeStyle = ev.color;
      if (person) drawPasserby(ctx, person.kind, nd.x, nd.y, t, this.game.player.x < nd.x ? -1 : 1);
      else {
        ctx.fillStyle = "rgba(10, 14, 28, 0.88)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(nd.x, nd.y, 20, 0, TAU); ctx.fill(); ctx.stroke();
      }
      nameplate(ctx, this.game, nd.label, nd.x, labelY, "#ffffff", nd.y + 40);
    }
    ctx.restore();
  }

  // Compact top-left Street Event Tracker Pill + Blackout darkness spotlight veil!
  drawScreen(ctx, w = 1440, h = 860) {
    if (this.powerFlash > 0 && !this.adv.mapOpen) {
      ctx.save();
      ctx.fillStyle = `rgba(180,248,255,${this.powerFlash * 0.35})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    const ev = this.active;
    if (!ev || this.adv.mapOpen || this.adv.shop?.open || this.adv.down > 0) return;

    // Real blackout darkness spotlight centered around the Ronin + bright sparking breaker boxes punching THROUGH the darkness!
    if (ev.def.id === "ev_power_blackout") {
      const g = this.game, p = g.player;
      const sx = w * 0.5 + (p.x - g.camX) * g.camScale;
      const sy = h * 0.5 + (p.y - g.camY) * g.camScale;
      const flick = 0.94 + Math.sin(g.time * 28) * 0.04;
      ctx.save();
      const grad = ctx.createRadialGradient(sx, sy, 95 * flick, sx, sy, 390 * flick);
      grad.addColorStop(0, "rgba(3,5,14,0.02)");
      grad.addColorStop(0.55, "rgba(3,5,14,0.52)");
      grad.addColorStop(1, "rgba(2,4,10,0.82)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Punch bright sparking breaker boxes, jagged cyan electric arcs & 100% crisp labels ON TOP of the blackout darkness!
      for (const nd of ev.nodes) {
        if (nd.done) continue;
        const nx = w * 0.5 + (nd.x - g.camX) * g.camScale;
        const ny = h * 0.5 + (nd.y - g.camY) * g.camScale;
        if (nx < -80 || nx > w + 80 || ny < -80 || ny > h + 80) continue;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(glow("#ff9f43"), nx - 64, ny - 64, 128, 128);
        ctx.drawImage(glow("#38f2ff"), nx - 44, ny - 44, 88, 88);
        ctx.strokeStyle = "#7cf8ff";
        ctx.lineWidth = 2.6;
        for (let k = 0; k < 3; k++) {
          const ang = g.time * 9 + k * 2.1 + nd.x;
          const mx = nx + Math.cos(ang) * 18 + Math.sin(ang * 3) * 6;
          const my = ny + Math.sin(ang) * 18 + Math.cos(ang * 2) * 6;
          const ex = nx + Math.cos(ang + 0.25) * 34;
          const ey = ny + Math.sin(ang + 0.25) * 34;
          ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = "#181d33";
        ctx.strokeStyle = "#ffb347";
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(nx, ny, 19, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#38f2ff";
        ctx.beginPath(); ctx.arc(nx, ny, 6, 0, TAU); ctx.fill();
        plate(ctx, this.game, { text: nd.label, color: "#8df7ff" }, () => ({ x: nx, y: ny - 33 })); // 这里已经是屏幕坐标
      }
      ctx.restore();
    }

    // V0088：街头事件不再单独占左上角卡片，统一由唯一主目标卡底部的「可选」行提示，不抢主线位置
    void this._ensureSave();
  }
}
