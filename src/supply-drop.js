import { random, fxRandom } from "./rng.js";
import { remapKey } from "./settings.js";
import { isReady } from "./world/pacing.js";
import { nameplate } from "./world/landmark-art.js";
import { drawQuestProp, questRing, questRise } from "./world/quest-art.js";
// Mid-Run Orbital Supply Drop Pods (Touch or Press [G] to Claim Tactical Buffs & Jackpots!)

const SUPPLY_TYPES = [
  { id: "overcharge", name: "超载电池", prop: "cell",   color: "#38f2ff", desc: "星核 100% 满能 + 6 秒无限冲刺!" },
  { id: "fury",       name: "狂暴血清", prop: "serum",  color: "#ff3b6b", desc: "10 秒伤害 +65% · 攻速 +40%!" },
  { id: "medbay",     name: "急救箱",   prop: "medkit", color: "#1ed760", desc: "恢复 +35 生命并清空附近弹幕!" },
  { id: "vault",      name: "星尘箱",   prop: "cargo",  color: "#f5c451", desc: "喷涌 +35 额外星尘结晶!" },
  { id: "emp",        name: "电磁炸弹", prop: "bomb",   color: "#c084fc", desc: "全图电磁震荡眩晕全部敌军!" },
];

export class SupplyDropManager {
  constructor(game, announcer = null) {
    this.game = game;
    this.announcer = announcer;
    this.pods = [];
    this.spawnTimer = 18;
    this.furyTimer = 0;
    this.infDashTimer = 0;

    window.addEventListener("keydown", e => {
      if (remapKey(e.code) === "KeyG" && !e.repeat && !e.defaultPrevented && this.game.mode === "playing" && !this.game.world?.isModalOpen?.()) {
        this.tryClaimNearest(145);
      }
    });
  }

  reset() {
    this.pods.length = 0;
    this.spawnTimer = 15;
    this.furyTimer = 0;
    this.infDashTimer = 0;
  }

  // 冒险里只在真的打起来时空投，不会站着看任务也掉一个，也不压在城门上
  _inBattle() {
    const g = this.game, p = g.player;
    if (!g.world) return g.enemies.length > 0;
    return isReady(g, "supply") && g.enemies.some(e => (e.alert || !e.post) && Math.hypot(e.x - p.x, e.y - p.y) < 700) && !g.world.map.gates?.some(k => Math.hypot(k.x - p.x, k.y - p.y) < 260);
  }

  spawnPod(forcedType = null) {
    const g = this.game;
    const type = forcedType
      ? (SUPPLY_TYPES.find(t => t.id === forcedType) || SUPPLY_TYPES[0])
      : SUPPLY_TYPES[Math.floor(random() * SUPPLY_TYPES.length)];

    let x = g.arenaW * 0.5, y = g.arenaH * 0.5;
    for (let tries = 0; tries < 24; tries++) {
      x = 180 + random() * (g.arenaW - 360);
      y = 140 + random() * (g.arenaH - 280);
      const clearPillar = (g.pillars || []).every(pl => Math.hypot(x - pl.x, y - pl.y) > pl.r + 56);
      const farPlayer = Math.hypot(x - g.player.x, y - g.player.y) > 170;
      if (clearPillar && farPlayer) break;
    }

    if (g.world) [x, y] = g.world.street(g.player); // 城里只落在街上

    this.pods.push({ x, y, type, r: 24, life: 16, dropAnim: 0.45 });
    g.vfx.addBeam(x, y - 460, x, y, type.color, 26, 0.36);
    g.vfx.addRing(x, y, 130, type.color, 6, 0.38);
    g.vfx.spawnSparks(x, y, 22, type.color);
    g.vfx.addText(x, y - 42, `空投：${type.name}!`, type.color, 18, -42, 1.15);
    g.audio?.playUpgradePick?.();
  }

  tryClaimNearest(maxDist = 48) {
    const p = this.game.player;
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const pod = this.pods[i];
      if (Math.hypot(p.x - pod.x, p.y - pod.y) <= maxDist + pod.r) {
        this.pods.splice(i, 1);
        this._applyReward(pod);
        return true;
      }
    }
    return false;
  }

  _applyReward(pod) {
    this.game.events.emit("supply", { pod });
    const g = this.game;
    const p = g.player;
    const t = pod.type;
    g.audio?.playSynergy?.();
    g.vfx.addRing(pod.x, pod.y, 190, t.color, 8, 0.42);
    g.vfx.spawnSparks(pod.x, pod.y, 30, t.color);
    g.vfx.addText(pod.x, pod.y - 36, `✦ ${t.name}：${t.desc}`, t.color, 19, -52, 1.2);
    this.announcer?.pushStyle(`+ 补给 ${t.name}`, t.color);

    if (t.id === "overcharge") {
      p.energy = 100;
      p.dashes = p.maxDashes;
      this.infDashTimer = 6.0;
    } else if (t.id === "fury") {
      this.furyTimer = 10.0;
    } else if (t.id === "medbay") {
      if (!g.difficulty?.oneHit) p.hp = Math.min(p.maxHp, p.hp + 35);
      else if (p.mods.aegis > 0) p.shieldReady = true;
      for (let i = g.bullets.length - 1; i >= 0; i--) {
        if (!g.bullets[i].friendly) g.bullets.splice(i, 1);
      }
    } else if (t.id === "vault") {
      const bonus = Math.round(35 * (g.difficulty?.shardMult || 1));
      g.runShards += bonus;
      g.meta?.addShards?.(bonus);
    } else if (t.id === "emp") {
      g.vfx.addRing(p.x, p.y, 580, "#c084fc", 10, 0.5);
      g.audio?.playLightning?.();
      for (const e of [...g.enemies]) {
        if (e.hp <= 0) continue;
        if (g.world && Math.hypot(e.x - p.x, e.y - p.y) > 700) continue; // 城里只电附近的，不然半座城都空了
        e.stunTimer = Math.max(e.stunTimer || 0, e.isBoss ? 1.2 : 2.2);
        g.vfx.addBolt(pod.x, pod.y, e.x, e.y, "#c084fc", 3.5, 0.25);
        g.damageEnemy(e, Math.round(68 * p.dmgMult), true, 0, 0, false);
      }
    }
  }

  getFuryMults() {
    return this.furyTimer > 0 ? { dmg: 1.65, spd: 1.4 } : { dmg: 1, spd: 1 };
  }

  update(dt) {
    const g = this.game;
    if (g.mode !== "playing") return;

    if (this.furyTimer > 0) {
      this.furyTimer = Math.max(0, this.furyTimer - dt);
      if (fxRandom() < 0.35) g.vfx.spawnSparks(g.player.x, g.player.y, 1, "#ff3b6b", -Math.PI * 0.5, 2.2, 40, 120);
    }
    if (this.infDashTimer > 0) {
      this.infDashTimer = Math.max(0, this.infDashTimer - dt);
      g.player.dashes = g.player.maxDashes;
      g.player.dashRecharge = 0;
    }

    // Periodically drop an orbital supply pod during active battles!
    if (this._inBattle() && this.pods.length < 1) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 22 + random() * 10;
        this.spawnPod();
      }
    }

    for (let i = this.pods.length - 1; i >= 0; i--) {
      const pod = this.pods[i];
      pod.life -= dt;
      if (pod.dropAnim > 0) pod.dropAnim = Math.max(0, pod.dropAnim - dt);
      if (pod.life <= 0) { this.pods.splice(i, 1); continue; }
      // Auto-claim on touch!
      if (Math.hypot(g.player.x - pod.x, g.player.y - pod.y) <= g.player.r + pod.r + 12) {
        this.pods.splice(i, 1);
        this._applyReward(pod);
      }
    }
  }

  draw(ctx, isBloom) {
    const g = this.game;
    if (g.mode === "title") return;
    for (const pod of this.pods) {
      const col = pod.type.color;
      const pulse = 1 + Math.sin(g.time * 8) * 0.14;
      ctx.save();
      ctx.translate(pod.x, pod.y);

      if (isBloom) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.45;
        ctx.beginPath(); ctx.arc(0, 0, pod.r * pulse, 0, Math.PI * 2); ctx.stroke();
      } else {
        questRing(ctx, 0, 0, 32, col, g.time);
        drawQuestProp(ctx, pod.type.prop, 0, 0, g.time, col);
      }
      ctx.restore();
      if (!isBloom) nameplate(ctx, g, pod.type.name, pod.x, pod.y - questRise(pod.type.prop), col, pod.y + 40);
    }
  }
}
