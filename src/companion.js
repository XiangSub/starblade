// 4 Unlockable AI Tactical Companion Drones for STARBLADE
// Orbits the player, fights autonomously, renders into both Main & Bloom passes!
import { companionQuestStore, getCompanionFormStats } from "./companion-quests.js";
import { unifiedSave } from "./unified-save.js";

const DRONE_SAVE_KEY = "starblade_drones_v1";

export const DRONES = [
  {
    id: "none",
    name: "关闭伴侣机",
    en: "SOLO MODE",
    cost: 0,
    color: "#64748b",
    tag: "纯粹单人",
    desc: "不携带浮游伴侣机，纯粹考验个人走位与弹反操作。",
  },
  {
    id: "aegis_pod",
    name: "脉冲拦截机",
    en: "AEGIS POD",
    cost: 0,
    color: "#38f2ff",
    tag: "免费标配 · 拦弹掩护",
    desc: "每 1.35 秒自动激光击落附近 1 枚敌弹，并持续点射掩护火力协助连击。",
  },
  {
    id: "volt_wasp",
    name: "连锁电弧蜂",
    en: "VOLT WASP",
    cost: 70,
    color: "#c084fc",
    tag: "群体清场 · 3 连电弧",
    desc: "每 1.85 秒释放高压连锁闪电，在 3 名敌人间弹跳造成雷伤与短暂麻痹。",
  },
  {
    id: "nova_collector",
    name: "星尘磁吸仪",
    en: "NOVA COLLECTOR",
    cost: 85,
    color: "#1ed760",
    tag: "续航刷钱 · +25% 星尘",
    desc: "全图超大范围磁吸星尘与血包、星尘收获额外 +25%，每 11 秒自动修复 +5 生命！",
  },
  {
    id: "orbital_striker",
    name: "轨道轰炸信标",
    en: "ORBITAL STRIKER",
    cost: 120,
    color: "#f5c451",
    tag: "首领杀手 · 天基炮击",
    desc: "每 4.0 秒锁定场上最高血量目标或首领，召唤炽金轨道星炮造成大范围轰炸！",
  },
];

export function getDrone(id) {
  return DRONES.find(d => d.id === id) || DRONES[1];
}

// 跟在背后的肩膀旁边上下浮动。以前绕着主角转圈，转到上面会盖住脸，看着像穿模
export function companionSpot({ x, y }, side, phase) {
  return [x + side * (62 + Math.cos(phase) * 5), y - 30 + Math.sin(phase) * 8];
}

export class DroneStore {
  constructor() {
    this.data = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const parsed = unifiedSave.readSection("companion");
      if (!parsed) return { active: "aegis_pod", unlocked: ["none", "aegis_pod"] };
      const unlocked = Array.isArray(parsed.unlocked) ? parsed.unlocked : ["none", "aegis_pod"];
      if (!unlocked.includes("none")) unlocked.unshift("none");
      if (!unlocked.includes("aegis_pod")) unlocked.push("aegis_pod");
      const active = unlocked.includes(parsed.active) ? parsed.active : "aegis_pod";
      return { active, unlocked };
    } catch {
      return { active: "aegis_pod", unlocked: ["none", "aegis_pod"] };
    }
  }

  save() {
    const res = unifiedSave.writeSection("companion", this.data, { source: "companion" });
    if (!res.ok) { try { localStorage.setItem(DRONE_SAVE_KEY, JSON.stringify(this.data)); } catch {} }
    for (const fn of this.listeners) fn(this.data);
    return res.ok;
  }

  isUnlocked(id) { return this.data.unlocked.includes(id); }
  getActive() { return getDrone(this.data.active); }

  equip(id) {
    if (!this.isUnlocked(id)) return false;
    this._explicitEquip = true;
    this.data.active = id;
    this.save();
    return true;
  }

  unlockWithMeta(id, meta) {
    const d = getDrone(id);
    if (!d) return false;
    if (this.isUnlocked(id)) return this.equip(id);
    const before = this.data;
    return !!meta?.spend(d.cost, {
      take: () => { this.data = { ...before, active: id, unlocked: [...before.unlocked, id] }; },
      giveBack: () => { this.data = before; for (const fn of this.listeners) fn(before); },
      save: () => this.save(),
    });
  }

  exportData() { return { ...this.data }; }
  importData(obj) {
    if (!obj || typeof obj !== "object") return;
    const unlocked = Array.isArray(obj.unlocked) ? [...new Set(["none", "aegis_pod", ...obj.unlocked])] : ["none", "aegis_pod"];
    const active = unlocked.includes(obj.active) ? obj.active : "aegis_pod";
    this.data = { active, unlocked };
    this.save();
  }
}

export const droneStore = new DroneStore();
if (typeof window !== "undefined") {
  window.__STARBLADE_DRONE_STORE__ = droneStore;
  window.__STARBLADE_DRONES__ = DRONES;
}

export class CompanionController {
  constructor(game, telemetry = null) {
    this.game = game;
    this.telemetry = telemetry;
    this.x = game.player.x - 42;
    this.y = game.player.y - 36;
    this.angle = 0;
    this.orbit = 0;
    this.side = -1; // 跟在主角背后哪一边
    this.primaryCd = 0.6;
    this.secondaryCd = 1.2;
    this.healCd = 10;
    this.lockTarget = null;
    this.lockTimer = 0;
    this.lockDuration = 0.72;
  }

  reset() {
    this.angle = this.orbit = 0;
    this.side = -1;
    const p = this.game.player;
    this.x = p.x - 44;
    this.y = p.y - 36;
    this.primaryCd = 0.5;
    this.secondaryCd = 1.0;
    this.healCd = 10;
    this.lockTarget = null;
    this.lockTimer = 0;
  }

  // 练招的时候别抢着打靶子，也别把练习用的子弹打掉。每帧叫一次就一直歇着
  rest(seconds = 2) {
    this.primaryCd = Math.max(this.primaryCd, seconds);
    this.secondaryCd = Math.max(this.secondaryCd, seconds);
  }

  _isSuppressedInCh1(cfg) {
    const g = this.game;
    return !!(g?.world?.active && !g.world.save?.ch1Done && cfg?.id === "aegis_pod" && !droneStore._explicitEquip);
  }

  update(dt) {
    const cfg = droneStore.getActive();
    if (!cfg || cfg.id === "none" || this._isSuppressedInCh1(cfg)) return;
    const g = this.game;
    const p = g.player;
    if (!p || g.mode !== "playing") return;
    const form = companionQuestStore.isForm2Active(cfg.id) ? 2 : 1;
    const stats = getCompanionFormStats(cfg.id, form) || {};

    this.orbit += dt * 2.1;
    const aim = Math.cos(p.aimAngle);
    if (Math.abs(aim) > 0.3) this.side = aim > 0 ? -1 : 1; // 朝正上正下瞄准时不来回换边
    const [tx, ty] = companionSpot(p, this.side, this.orbit);
    this.x += (tx - this.x) * Math.min(1, dt * 8.5);
    this.y += (ty - this.y) * Math.min(1, dt * 8.5);

    // 大地图上只打已经开战的敌人，不替玩家惊动巡逻队，也不隔着全城打首领
    const foes = g.world ? g.enemies.filter(e => (e.alert || !e.post) && Math.hypot(e.x - p.x, e.y - p.y) < 800) : g.enemies;
    const nearest = foes.reduce((a, e) => !a || Math.hypot(e.x - this.x, e.y - this.y) < Math.hypot(a.x - this.x, a.y - this.y) ? e : a, null);
    this.angle = nearest ? Math.atan2(nearest.y - this.y, nearest.x - this.x) : p.aimAngle;

    this.primaryCd -= dt;
    this.secondaryCd -= dt;

    if (cfg.id === "aegis_pod") {
      // Intercept nearby non-gold enemy bullet
      if (this.primaryCd <= 0) {
        let bestIdx = -1, bestD = stats.range ?? 185;
        for (let i = 0; i < g.bullets.length; i++) {
          const b = g.bullets[i];
          if (b.friendly || b.gold) continue;
          const d = Math.hypot(b.x - p.x, b.y - p.y);
          if (d < bestD) { bestD = d; bestIdx = i; }
        }
        if (bestIdx >= 0) {
          const b = g.bullets[bestIdx];
          g.bullets.splice(bestIdx, 1);
          this.primaryCd = stats.interceptCd ?? 1.35;
          g.vfx.addBeam(this.x, this.y, b.x, b.y, "#38f2ff", 6, 0.14);
          g.vfx.spawnSparks(b.x, b.y, 10, "#38f2ff");
          g.audio.playLightning();
        }
      }
      // Rhythmic cover fire bolt
      if (this.secondaryCd <= 0 && nearest && Math.hypot(nearest.x - this.x, nearest.y - this.y) < 420) {
        this.secondaryCd = stats.fireCd ?? 0.82;
        const dmg = Math.round((stats.dmg ?? 14) * p.dmgMult);
        g.vfx.addBeam(this.x, this.y, nearest.x, nearest.y, "#38f2ff", 4, 0.1);
        this._dealDroneDamage(nearest, dmg, false);
      }
    } else if (cfg.id === "volt_wasp") {
      if (this.primaryCd <= 0 && nearest && Math.hypot(nearest.x - this.x, nearest.y - this.y) < (stats.range ?? 430)) {
        this.primaryCd = stats.lightningCd ?? 1.85;
        const dmg = Math.round((stats.dmg ?? 24) * p.dmgMult);
        const visited = new Set();
        let curX = this.x, curY = this.y, curTarget = nearest;
        for (let jump = 0; jump < (stats.jumps ?? 3) && curTarget; jump++) {
          visited.add(curTarget.id);
          g.vfx.addBolt(curX, curY, curTarget.x, curTarget.y, "#c084fc", 3.4, 0.22);
          curTarget.stunTimer = Math.max(curTarget.stunTimer || 0, stats.stun ?? 0.25);
          this._dealDroneDamage(curTarget, dmg, jump === 0);
          curX = curTarget.x; curY = curTarget.y;
          let next = null, bestD = 260;
          for (const o of foes) {
            if (o.hp <= 0 || visited.has(o.id)) continue;
            const d = Math.hypot(o.x - curX, o.y - curY);
            if (d < bestD) { bestD = d; next = o; }
          }
          curTarget = next;
        }
        g.audio.playLightning();
      }
    } else if (cfg.id === "nova_collector") {
      // Arena-wide pickup magnet!
      for (const pk of g.pickups) {
        const dx = p.x - pk.x, dy = p.y - pk.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > (stats.magnetDist ?? 180)) {
          pk.vx += ((dx / dist) * (stats.magnetForce ?? 560) - pk.vx) * Math.min(1, dt * 6);
          pk.vy += ((dy / dist) * (stats.magnetForce ?? 560) - pk.vy) * Math.min(1, dt * 6);
        }
      }
      // Periodic +5 HP repair
      this.healCd -= dt;
      if (this.healCd <= 0) {
        this.healCd = stats.healCd ?? 11;
        if (p.hp < p.maxHp) {
          const heal = stats.heal ?? 5;
          p.hp = Math.min(p.maxHp, p.hp + heal);
          g.vfx.addRing(p.x, p.y, 72, "#1ed760", 4, 0.3);
          g.vfx.addText(p.x, p.y - 34, `+${heal} 生命`, "#1ed760", 14, -46, 0.7);
          g.audio.playPickup(true);
        }
      }
      // Light emerald pulse defense shot
      if (this.secondaryCd <= 0 && nearest && Math.hypot(nearest.x - this.x, nearest.y - this.y) < 340) {
        this.secondaryCd = stats.fireCd ?? 1.3;
        g.vfx.addBeam(this.x, this.y, nearest.x, nearest.y, "#1ed760", 4, 0.12);
        this._dealDroneDamage(nearest, Math.round((stats.dmg ?? 12) * p.dmgMult), false);
      }
    } else if (cfg.id === "orbital_striker") {
      if (this.lockTimer > 0) {
        this.lockTimer -= dt;
        if (this.lockTimer <= 0 && this.lockTarget) {
          const tx = this.lockTarget.hp > 0 ? this.lockTarget.x : this.lockTarget.x;
          const ty = this.lockTarget.hp > 0 ? this.lockTarget.y : this.lockTarget.y;
          this.lockTarget = null;
          const blastDmg = Math.round((stats.blastDmg ?? 82) * p.dmgMult);
          g.audio.playLaser();
          g.vfx.addBeam(tx + 40, ty - 420, tx, ty, "#f5c451", 28, 0.32);
          g.vfx.addRing(tx, ty, stats.blastRadius ?? 130, "#f5c451", 7, 0.36);
          g.vfx.spawnSparks(tx, ty, 22, "#f5c451");
          g.vfx.addShake(8);
          for (const e of [...g.enemies]) {
            if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= (stats.blastRadius ?? 130) + e.r) {
              this._dealDroneDamage(e, blastDmg, true);
            }
          }
        }
      } else if (this.primaryCd <= 0 && foes.length > 0) {
        // Pick highest-HP enemy (or Boss)
        let target = null, maxHp = -1;
        for (const e of foes) {
          if (e.hp > maxHp) { maxHp = e.hp; target = e; }
        }
        if (target) {
          this.lockTarget = target;
          this.lockTimer = stats.lockTimer ?? 0.72;
          this.lockDuration = this.lockTimer;
          this.primaryCd = stats.strikeCd ?? 4.0;
          g.vfx.addBeam(this.x, this.y, target.x, target.y, "#f5c451", 2.5, 0.25);
        }
      }
    }
  }

  _dealDroneDamage(e, dmg, isCrit) {
    if (!e || e.hp <= 0) return;
    if (this.telemetry) this.telemetry.record("drone", dmg);
    this.game.damageEnemy(e, dmg, isCrit, 0, 0, false);
  }

  getForm(id = droneStore.getActive().id) {
    return companionQuestStore.isForm2Active(id) ? 2 : 1;
  }

  draw(ctx, isBloom) {
    const cfg = droneStore.getActive();
    if (!cfg || cfg.id === "none" || this.game.mode === "title" || this._isSuppressedInCh1(cfg)) return;
    const form2 = companionQuestStore.isForm2Active(cfg.id);

    // Orbital Striker target reticle telegraph
    if (!isBloom && this.lockTimer > 0 && this.lockTarget) {
      const { x, y } = this.lockTarget;
      const prog = 1 - Math.max(0, this.lockTimer / (this.lockDuration || 0.72));
      ctx.save();
      ctx.strokeStyle = "#f5c451";
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(x, y, 64 - prog * 34, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(x, y, 125, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Bold-ink comic-noir cyber-pod drone silhouette (matching drawRonin & drawProjectile)
    const col = cfg.color;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (isBloom) {
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.arc(3, 0, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.arc(0, 0, form2 ? 17 : 13, -1.0, 1.0); ctx.stroke();
    } else {
      // Hover ground contact shadow
      ctx.fillStyle = "rgba(2,5,12,0.52)";
      ctx.beginPath(); ctx.ellipse(-2, 12, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
      // Form 2 deployed wing fins (bold comic-ink armor plates)
      if (form2) {
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(9, sgn * 4); ctx.lineTo(20, sgn * 16); ctx.lineTo(7, sgn * 14); ctx.lineTo(-5, sgn * 8);
          ctx.closePath();
          ctx.fillStyle = "#18243a"; ctx.fill();
          ctx.lineWidth = 4.2; ctx.strokeStyle = "#050817"; ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(10, sgn * 6); ctx.lineTo(17, sgn * 14); ctx.lineTo(10, sgn * 11); ctx.closePath(); ctx.fill();
        }
      }
      // Main armored chassis shell (thick black ink + 2-tone cel shading)
      ctx.beginPath();
      ctx.moveTo(17, 0); ctx.lineTo(4, -12); ctx.lineTo(-12, -10); ctx.lineTo(-8, 0); ctx.lineTo(-12, 10); ctx.lineTo(4, 12);
      ctx.closePath();
      ctx.fillStyle = "#152036"; ctx.fill();
      ctx.lineWidth = 4.6; ctx.strokeStyle = "#050817"; ctx.stroke();
      // Upper lit cel-shaded dorsal armor plate
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(3, -8.5); ctx.lineTo(-7, -7); ctx.lineTo(-5, 0); ctx.lineTo(3, -1.5);
      ctx.closePath();
      ctx.fillStyle = "#2b3f63"; ctx.fill();
      // Tail thruster glow bar
      ctx.strokeStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-10, -5); ctx.lineTo(-7, 0); ctx.lineTo(-10, 5); ctx.stroke();
      // Armored optic housing + glowing cyber visor core
      ctx.fillStyle = "#070b18";
      ctx.beginPath(); ctx.arc(4, 0, 6.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(4.4, 0, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(5.4, -1.1, 1.8, 0, Math.PI * 2); ctx.fill();
      if (form2) {
        // Fore crest prism
        ctx.fillStyle = "#fff8dc"; ctx.strokeStyle = "#050817"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(18, -3.5); ctx.lineTo(22, 0); ctx.lineTo(18, 3.5); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }
}
