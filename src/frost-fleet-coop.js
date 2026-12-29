// V0130 霜械舰队自动协作系统：当冰棱水母（造掩体）、霜镜狙击手（掩体后占位狙击）、破冰犀兽（侧翼冲撞赶人）三种同场时自动协同作战！
import { createEnemy } from "./enemies.js";
import { groundSpot } from "./frost-fleet-system.js";

const ANNOUNCE_GAP = 45; // 「开始配合」最多隔这么久提醒一次
const TEAM_RANGE = 900; // 离玩家这么近才算同场
const TEAM_MARK = 6, TEAM_MARK_RISE = 30; // 队友头顶菱形的大小和高度
const ANCHOR_PATIENCE = 3; // 狙击手这么久还走不到掩体后面，就在原地架枪

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export class FrostFleetCoopSystem {
  constructor(game) {
    this.game = game;
    this.coopActive = false;
    this.trio = null; // { jelly, sniper, rhino, coverSpot, anchorSpot, herdVec }
    this._anchorWait = 0;
    this.stats = {
      engagements: 0,
      coverOrders: 0,
      coverBuilt: 0,
      sniperPositioned: 0,
      rhinoHerdCharges: 0,
    };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FROST_COOP__ = this;
  }

  _reset() {
    this._anchorWait = 0;
    this.coopActive = false;
    this.trio = null;
  }

  // 一键投放标准霜械舰队三人协同小队（水母 + 狙击手 + 破冰犀兽）
  spawnFrostTrio(cx, cy) {
    const g = this.game;
    if (!g) return null;
    const W = g.arenaW || 1600, H = g.arenaH || 900;
    const sniper = createEnemy("frost_sniper", clamp(cx + 215, 70, W - 70), clamp(cy - 30, 70, H - 70), 1);
    const jelly  = createEnemy("icicle_jelly", clamp(cx + 125, 70, W - 70), clamp(cy - 18, 70, H - 70), 1);
    const rhino  = createEnemy("frost_rhino",  clamp(cx - 25,  70, W - 70), clamp(cy + 148, 70, H - 70), 1);
    sniper.alert = jelly.alert = rhino.alert = true;
    jelly.stateTimer = 0.12;
    sniper.stateTimer = 0.55;
    rhino.stateTimer = 0.45;
    g.enemies.push(jelly, sniper, rhino);
    return { jelly, sniper, rhino };
  }

  // 只留当前三人小队的指令；换人以后，旧队员不会还照着过时的位置走
  _clearOrders(keep = []) {
    for (const e of this.game?.enemies || []) {
      if (e && e.coopOrder && !keep.includes(e)) e.coopOrder = null;
    }
  }

  _ground(x, y) { return groundSpot(this.game, x, y); }

  _evaluateTrio(dt = 0) {
    const g = this.game;
    const p = g?.player;
    if (!g || !p) return;

    const jellies = [];
    const snipers = [];
    const rhinos  = [];
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0 || (e.post && !e.alert) || Math.hypot(e.x - p.x, e.y - p.y) > TEAM_RANGE) continue; // 还没发现玩家的不参加
      if (e.type === "icicle_jelly") jellies.push(e);
      else if (e.type === "frost_sniper") snipers.push(e);
      else if (e.type === "frost_rhino") rhinos.push(e);
    }

    if (!jellies.length || !snipers.length || !rhinos.length) {
      if (this.coopActive) {
        this.coopActive = false;
        this.trio = null;
        this._clearOrders();
        g.events?.emit?.("frost:fleet_coop_broken", {});
      }
      return;
    }

    const nearest = list => list.reduce((a, b) =>
      Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b);
    const jelly = nearest(jellies);
    const sniper = nearest(snipers);
    const rhino = nearest(rhinos);

    const W = g.arenaW || 1600, H = g.arenaH || 900;
    const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;
    const bars = ff?.barricades || [];

    // 1. 选定/规划「水母掩体位」：挡在狙击手与玩家之间距狙击手 86px 处（如果附近已有冰棱路障则直接复用作为掩体！）
    const dirS2P = Math.atan2(p.y - sniper.y, p.x - sniper.x);
    let coverBar = null;
    let bestScore = Infinity;
    for (const bar of bars) {
      if (bar.hp <= 0) continue;
      const dS = Math.hypot(bar.x - sniper.x, bar.y - sniper.y);
      const dP = Math.hypot(bar.x - p.x, bar.y - p.y);
      const dSP = Math.hypot(p.x - sniper.x, p.y - sniper.y);
      if (dS <= 220 && dP >= 62 && dP < dSP + 40) {
        const sc = Math.abs(dS - 95);
        if (sc < bestScore) { bestScore = sc; coverBar = bar; }
      }
    }

    const cover = coverBar || this._ground(clamp(sniper.x + Math.cos(dirS2P) * 92, 68, W - 68), clamp(sniper.y + Math.sin(dirS2P) * 92, 68, H - 68));
    const coverSpotX = cover.x, coverSpotY = cover.y;

    // 2. 规划「狙击手占位锚点」：严格站在掩体背离玩家一侧 88px，背靠掩体稳定狙击！
    const awayFromPlayer = Math.atan2(coverSpotY - p.y, coverSpotX - p.x);
    const planned = this._ground(clamp(coverSpotX + Math.cos(awayFromPlayer) * 88, 64, W - 64), clamp(coverSpotY + Math.sin(awayFromPlayer) * 88, 64, H - 64));
    const arrived = Math.hypot(sniper.x - planned.x, sniper.y - planned.y) <= 58;
    this._anchorWait = arrived ? 0 : this._anchorWait + dt;
    const { x: anchorX, y: anchorY } = this._anchorWait > ANCHOR_PATIENCE ? sniper : planned;
    const inCoverPosition = arrived;
    if (inCoverPosition && !sniper._coopPosCounted) {
      sniper._coopPosCounted = true;
      this.stats.sniperPositioned++;
    }

    // 3. 规划「犀兽侧翼赶人向量」：从狙击线垂直侧翼发起包抄冲撞，把玩家从掩体/安全侧赶进狙击手的折线射击区！
    const lineAng = Math.atan2(p.y - sniper.y, p.x - sniper.x);
    const perpSide = ((rhino.x - p.x) * (-Math.sin(lineAng)) + (rhino.y - p.y) * Math.cos(lineAng)) >= 0 ? 1 : -1;
    const flankAng = lineAng + Math.PI * 0.5 * perpSide;
    const { x: flankX, y: flankY } = this._ground(clamp(p.x + Math.cos(flankAng) * 145, 64, W - 64), clamp(p.y + Math.sin(flankAng) * 145, 64, H - 64));
    // 冲撞方向指向玩家稍微偏向狙击手杀伤区的一侧，逼迫玩家滑向狙击折射点！
    const killZoneX = clamp(p.x - Math.cos(flankAng) * 85, 64, W - 64);
    const killZoneY = clamp(p.y - Math.sin(flankAng) * 85, 64, H - 64);
    const herdAngle = Math.atan2(killZoneY - rhino.y, killZoneX - rhino.x);

    // 分发三枚协同战术指令
    this._clearOrders([jelly, sniper, rhino]);
    jelly.coopOrder = {
      role: "build_cover",
      targetX: coverSpotX,
      targetY: coverSpotY,
      hasCover: !!coverBar,
      sniperId: sniper.id,
    };
    sniper.coopOrder = {
      role: "take_cover",
      anchorX, anchorY,
      coverSpotX, coverSpotY,
      hasCover: !!coverBar,
      inCoverPosition,
    };
    rhino.coopOrder = {
      role: "herd_player",
      flankX, flankY,
      killZoneX, killZoneY,
      herdAngle,
      sniperId: sniper.id,
    };

    if (!this.coopActive) {
      this.coopActive = true;
      this.stats.engagements++;
      this.stats.coverOrders++;
      const now = Number(g.time) || 0;
      if (this._announcedAt === undefined || now < this._announcedAt || now - this._announcedAt > ANNOUNCE_GAP) {
        this._announcedAt = now;
        g.vfx?.addText?.(p.x, p.y - 78, "它们开始配合了!", "#38f2ff", 18, -32, 1.05);
      }
      g.events?.emit?.("frost:fleet_coop_engaged", { jelly, sniper, rhino });
    }

    this.trio = {
      jelly, sniper, rhino,
      coverBar,
      coverSpot: { x: coverSpotX, y: coverSpotY },
      anchorSpot: { x: anchorX, y: anchorY },
      killZone: { x: killZoneX, y: killZoneY },
      inCoverPosition,
    };
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 水母在协同状态下落地生成的冰棱路障计为「协同造掩体」
    g.events.on("frost:barricade_spawn", ({ barricade } = {}) => {
      if (!this.coopActive || !barricade) return;
      this.stats.coverBuilt++;
      g.events.emit("frost:coop_cover_built", { barricade, trio: this.trio });
    });

    g.events.on("frost:coop_rhino_herd", () => {
      this.stats.rhinoHerdCharges++;
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;
      this._evaluateTrio(dt);
    });

    g.events.on("draw:ground", ({ ctx }) => {
      if (!ctx || g.mode !== "playing" || !this.coopActive || !this.trio) return;
      this._drawTacticalLinks(ctx);
    });

    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing" || !this.coopActive || !this.trio) return;
      this._drawTeamMarks(ctx);
    });
  }

  _drawTacticalLinks(ctx) {
    const { jelly, sniper, rhino, coverSpot, anchorSpot, killZone } = this.trio;
    if (!jelly || !sniper || !rhino) return;
    const t = Number(this.game?.time) || 0;

    ctx.save();
    // 1. 舰队三角战术协同连线（细腻半透明青金虚线，清晰传达三者自动协作关系！）
    ctx.strokeStyle = "rgba(8, 47, 73, 0.55)";
    ctx.lineWidth = 3.2;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -t * 28;
    ctx.beginPath();
    ctx.moveTo(jelly.x, jelly.y);
    ctx.lineTo(sniper.x, sniper.y);
    ctx.lineTo(rhino.x, rhino.y);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = "rgba(56, 242, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. 狙击手掩体占位锚圈（清晰标示狙击手正躲在冰棱掩体后占位！）
    ctx.save();
    ctx.translate(anchorSpot.x, anchorSpot.y);
    ctx.strokeStyle = "rgba(56, 242, 255, 0.72)";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 3. 水母掩体投放标靶虚线框
    ctx.save();
    ctx.translate(coverSpot.x, coverSpot.y);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.62)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // 4. 破冰犀兽「赶人」包抄箭头虚线（指向狙击手杀伤区！）
    if (rhino.hp > 0 && !rhino.bellyExposed) {
      const ang = Math.atan2(killZone.y - rhino.y, killZone.x - rhino.x);
      ctx.strokeStyle = "rgba(255, 209, 102, 0.68)";
      ctx.lineWidth = 2.0;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(rhino.x, rhino.y);
      ctx.lineTo(killZone.x, killZone.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // 驱赶箭头尖
      ctx.save();
      ctx.translate(killZone.x, killZone.y);
      ctx.rotate(ang);
      ctx.fillStyle = "#ffd166";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 三个队友头顶各一颗同队菱形；谁做什么在集结时已经说过，不再一直挂字
  _drawTeamMarks(ctx) {
    const { jelly, sniper, rhino } = this.trio;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#070e20";
    for (const [unit, color] of [[jelly, "#7dd3fc"], [sniper, "#38f2ff"], [rhino, "#ffd166"]]) {
      if (!unit || unit.hp <= 0 || unit.bellyExposed) continue;
      const x = unit.x, y = unit.y - (unit.r || 20) - TEAM_MARK_RISE;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - TEAM_MARK); ctx.lineTo(x + TEAM_MARK, y); ctx.lineTo(x, y + TEAM_MARK); ctx.lineTo(x - TEAM_MARK, y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  getDiagnostics() {
    return {
      coopActive: this.coopActive,
      inCoverPosition: !!this.trio?.inCoverPosition,
      hasCoverBar: !!this.trio?.coverBar,
      stats: { ...this.stats },
    };
  }
}
