// V0045 潜行与背刺：从巡逻敌视野盲区接近可一击处决（左键或 X）；正面暴露拉响警报将在 1.15 秒后呼叫增援小队（速杀可中断警报）！
import { remapKey, actionLabel } from "../settings.js";
import { createEnemy } from "../enemies.js";
import { lordFight } from "./boss-lair.js";
import { isReady } from "./pacing.js";

const TAU = Math.PI * 2;
const REINFORCE_POOL = ["rusher", "shooter", "assassin"];

export class StealthSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.backstabTarget = null;
    this.activeAlarm = null; // { caller, t, dur, x, y }
    this.alarmCd = 0;
    this.dropBeacons = [];   // visual reinforcement landing markers
    this.stealthAlpha = 0;
    this._bindEvents();
    window.__STARBLADE_STEALTH__ = this;
  }

  reset() {
    this.backstabTarget = null;
    this.activeAlarm = null;
    this.alarmCd = 0;
    this.dropBeacons.length = 0;
    this.stealthAlpha = 0;
  }

  _bindEvents() {
    const g = this.game;
    window.addEventListener("keydown", e => {
      if (remapKey(e.code) !== "KeyX" || e.repeat || g.mode !== "playing") return;
      if (!this.adv.active || this.adv.blocksCombatInput) return;
      if (this.backstabTarget && this.backstabTarget.hp > 0 && !this.backstabTarget.alert) {
        e.stopImmediatePropagation();
        this.executeBackstab(this.backstabTarget);
      }
    }, true);
  }

  // Returns true if player is outside enemy's forward vision cone & enemy is an unalerted non-Boss patrol!
  isBehindBlindSpot(e) {
    if (!e || e.hp <= 0 || !e.post || e.alert || e.isBoss || e.isLord) return false;
    const p = this.game.player;
    const angToPlayer = Math.atan2(p.y - e.y, p.x - e.x);
    let turn = angToPlayer - (e.angle || 0);
    turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    return turn >= 0.98;
  }

  // Called in adventure._guard(before:hit) -> turns blind-spot sneak slash into instant silent execution!
  tryBackstabHit(d) {
    const e = d?.enemy;
    if (!e || e._silentBackstab || !this.isBehindBlindSpot(e)) return false;
    e._silentBackstab = true;
    d.damage = Math.max(d.damage, e.hp, Math.round((e.maxHp || 80) * 1.25));
    this._playBackstabFx(e);
    return true;
  }

  // Active [X] Backstab Execution lunge from behind!
  executeBackstab(e) {
    if (!this.isBehindBlindSpot(e)) return false;
    const g = this.game, p = g.player;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d > 150) return false;
    e._silentBackstab = true;
    // Dash right behind enemy's shadow on execution!
    const bx = e.x - Math.cos(e.angle || 0) * 28, by = e.y - Math.sin(e.angle || 0) * 28;
    if (this.adv.map.walkable(bx, by, p.r)) {
      p.x = bx; p.y = by; p.safeX = bx; p.safeY = by;
    }
    p.aimAngle = Math.atan2(e.y - p.y, e.x - p.x);
    p.invuln = Math.max(p.invuln || 0, 0.32);
    this._playBackstabFx(e);
    const execDmg = Math.max(e.hp, Math.round((e.maxHp || 80) * 1.25));
    g.damageEnemy(e, execDmg, true, 0, 0, false);
    this.backstabTarget = null;
    return true;
  }

  _playBackstabFx(e) {
    const g = this.game, p = g.player;
    p.energy = Math.min(100, (p.energy || 0) + 25);
    g.hitstop = Math.max(g.hitstop || 0, 0.065);
    g.audio?.playExecute?.();
    g.vfx?.addShake?.(9);
    g.vfx?.addRing?.(e.x, e.y, 135, "#ff3b6b", 7, 0.36);
    g.vfx?.addRing?.(e.x, e.y, 88, "#ffd166", 4, 0.26);
    g.vfx?.spawnSparks?.(e.x, e.y, 26, "#ff3b6b", null, TAU, 110, 320);
    g.vfx?.addText?.(e.x, e.y - 38, "潜行背刺 · 一击处决! +25能量", "#ffd166", 20, -48, 1.15);
  }

  // Called from adventure._raise(e) when a patrolling enemy spots the player!
  onEnemyAlert(e) {
    if (!e || e.isBoss || e.isLord || e.reinforcement || e._silentBackstab || !e.post) return;
    if (lordFight(this.game)) return; // 首领战里不叫增援，人已经够多了
    if (this.alarmCd > 0 || this.activeAlarm || !isReady(this.game, "alarm")) return;
    const p = this.game.player;
    if (Math.hypot(e.x - p.x, e.y - p.y) > 480) return;
    this.activeAlarm = { caller: e, t: 0, dur: 1.15, x: e.x, y: e.y };
    this.game.audio?.playWarning?.();
    this.game.vfx?.addRing?.(e.x, e.y, 120, "#ff3b6b", 5, 0.4);
  }

  _dispatchReinforcements(originX, originY) {
    const g = this.game, map = this.adv.map;
    this.alarmCd = 26;
    const spawned = [];
    for (let k = 0; k < 2; k++) {
      let sx = null, sy = null;
      for (let attempt = 0; attempt < 18; attempt++) {
        const a = (k * Math.PI) + attempt * 0.55;
        const dist = 230 + (attempt % 3) * 55;
        const tx = originX + Math.cos(a) * dist, ty = originY + Math.sin(a) * dist;
        if (map.walkable(tx, ty, 24) && Math.hypot(tx - g.player.x, ty - g.player.y) > 150) {
          sx = tx; sy = ty; break;
        }
      }
      if (sx === null) {
        const st = map.street(originX + (k ? 200 : -200), originY);
        sx = st[0]; sy = st[1];
      }
      const type = REINFORCE_POOL[(Math.floor(g.time * 10) + k) % REINFORCE_POOL.length];
      const e = createEnemy(type, sx, sy, map.tier(sx, sy) * this.adv.might * 1.15, { speedMult: g.difficulty.speedMult || 1 });
      e.post = [[sx, sy], [sx, sy]];
      e.leg = 0;
      e.alert = true;
      e.reinforcement = true;
      e.stateTimer = 0.75;
      g.enemies.push(e);
      spawned.push(e);
      this.dropBeacons.push({ x: sx, y: sy, t: 0, dur: 0.75 });
      g.vfx?.addRing?.(sx, sy, 105, "#ff3b6b", 6, 0.42);
    }
    if (spawned.length) {
      g.audio?.playBossRoar?.();
      g.vfx?.addShake?.(7);
      g.vfx?.addText?.(originX, originY - 46, `警报拉响! 增援 ×${spawned.length}`, "#ff5a78", 20, -44, 1.25);
    }
    return spawned;
  }

  update(dt) {
    const g = this.game, p = g.player;
    if (this.alarmCd > 0) this.alarmCd = Math.max(0, this.alarmCd - dt);

    // 1. Track active alarm countdown (killing the caller cancels the alarm!)
    if (this.activeAlarm) {
      const al = this.activeAlarm;
      if (!al.caller || al.caller.hp <= 0 || !al.caller.alert) {
        this.activeAlarm = null;
        p.energy = Math.min(100, (p.energy || 0) + 12);
        g.vfx?.addText?.(al.x, al.y - 34, "警报中断! +12能量", "#5ef2c2", 18, -40, 1.0);
      } else {
        al.x = al.caller.x; al.y = al.caller.y;
        al.t += dt;
        if (al.t >= al.dur) {
          this.activeAlarm = null;
          this._dispatchReinforcements(al.x, al.y);
        }
      }
    }

    // 2. Tick drop beacons
    for (let i = this.dropBeacons.length - 1; i >= 0; i--) {
      this.dropBeacons[i].t += dt;
      if (this.dropBeacons[i].t >= this.dropBeacons[i].dur) this.dropBeacons.splice(i, 1);
    }

    // 3. Find closest unalerted enemy approachable from blind spot for Backstab Lock-On!
    let best = null, bestD = 138;
    const anyAlertNear = g.enemies.some(e => e.hp > 0 && e.alert && Math.hypot(e.x - p.x, e.y - p.y) < 340);
    if (this.adv.down <= 0 && !this.adv.hop && !this.adv.mapOpen) {
      for (const e of g.enemies) {
        if (!this.isBehindBlindSpot(e)) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bestD && this.adv.map.sight(p.x, p.y, e.x, e.y)) {
          bestD = d; best = e;
        }
      }
    }
    this.backstabTarget = best;
    const targetAlpha = (best || (!anyAlertNear && g.enemies.some(e => e.post && !e.alert && Math.hypot(e.x - p.x, e.y - p.y) < 280))) ? 1 : 0;
    this.stealthAlpha += (targetAlpha - this.stealthAlpha) * Math.min(1, dt * 8);
  }

  drawBelow(ctx, t) {
    const p = this.game.player;
    if (this.stealthAlpha <= 0.08 && !this.dropBeacons.length) return;
    ctx.save();
    // Keep the stealth indicator quiet when patrolling nearby; brighten only when a backstab target is locked in range.
    if (this.stealthAlpha > 0.08) {
      const canStab = !!this.backstabTarget;
      const r = 34 + Math.sin(t * 5) * 1.5;
      ctx.globalAlpha = this.stealthAlpha * (canStab ? 0.68 : 0.24);
      ctx.strokeStyle = canStab ? "#c8a6f0" : "#5e6f94";
      ctx.lineWidth = canStab ? 1.7 : 1.2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + 0.25;
        ctx.moveTo(p.x + Math.cos(a) * r, p.y + 12 + Math.sin(a) * 12);
        ctx.ellipse(p.x, p.y + 12, r, 12, 0, a, a + 1.05);
      }
      ctx.stroke();
    }

    // 2. Reinforcement drop beacons
    for (const db of this.dropBeacons) {
      const k = db.t / db.dur;
      ctx.strokeStyle = "#ff3b6b";
      ctx.lineWidth = 4;
      ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.arc(db.x, db.y, 18 + k * 76, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  drawAbove(ctx, t) {
    const bt = this.backstabTarget;
    if (!bt && !this.activeAlarm) return;
    ctx.save();
    if (bt && bt.hp > 0 && !bt.alert) {
      // Short brackets leave the enemy silhouette and attack lane clear.
      const r = bt.r + 10 + Math.sin(t * 6) * 1.8;
      ctx.save();
      ctx.translate(bt.x, bt.y);
      ctx.beginPath();
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        ctx.moveTo(sx * (r - 8), sy * r);
        ctx.lineTo(sx * r, sy * r);
        ctx.lineTo(sx * r, sy * (r - 8));
      }
      ctx.strokeStyle = "#080d19"; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.strokeStyle = "#ffe0a2"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();

      const msg = `潜行背刺 · 左键 / ${actionLabel("finisher")} 一击处决`;
      this.game.prompts.offer({ kind: "strike", text: msg, x: bt.x, y: bt.y - bt.r - 33, color: "#ffe082" });
    }

    // 2. Active Alarm Siren Radar Beacon above spotting enemy!
    if (this.activeAlarm && this.activeAlarm.caller?.hp > 0) {
      const al = this.activeAlarm;
      const prog = al.t / al.dur;
      const ringR = 26 + ((t * 95) % 68);
      ctx.strokeStyle = "#ff3b6b";
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(al.x, al.y, ringR, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;

      const msg = `正在呼叫增援 ${Math.ceil((al.dur - al.t) * 10) / 10} 秒 · 速杀中断`;
      this.game.prompts.offer({ kind: "danger", text: msg, key: "alarm", x: al.x, y: al.y - 42, color: "#ffb8c6", ratio: prog });
    }
    ctx.restore();
  }
}
