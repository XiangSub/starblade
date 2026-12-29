import { random } from "./rng.js";
import { registry } from "./registry.js";
import { unifiedSave } from "./unified-save.js";
// 6 Pact-of-Punishment Style Combat Mutators for High-Risk High-Reward Replayability

const MUTATOR_SAVE_KEY = "starblade_mutators_v1";

export const MUTATORS = registry.mutators.all;

export class MutatorStore {
  constructor() {
    this.active = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const arr = unifiedSave.readSection("mutators");
      if (!arr) return new Set();
      return new Set(Array.isArray(arr) ? arr.filter(id => MUTATORS.some(m => m.id === id)) : []);
    } catch {
      return new Set();
    }
  }

  save() {
    const res = unifiedSave.writeSection("mutators", [...this.active], { source: "mutators" });
    if (!res.ok) { try { localStorage.setItem(MUTATOR_SAVE_KEY, JSON.stringify([...this.active])); } catch {} }
    for (const fn of this.listeners) fn(this.active);
  }

  has(id) { return this.active.has(id); }

  toggle(id) {
    if (this.active.has(id)) this.active.delete(id);
    else this.active.add(id);
    this.save();
  }

  clear() {
    this.active.clear();
    this.save();
  }

  getRewardBonus() {
    let b = 0;
    for (const m of MUTATORS) {
      if (this.active.has(m.id)) b += m.bonus;
    }
    return b;
  }

  getActiveList() {
    return MUTATORS.filter(m => this.active.has(m.id));
  }
}

export const mutatorStore = new MutatorStore();

export class MutatorEngine {
  constructor(game) {
    this.game = game;
    this.drainAcc = 0;
    this.hellAcc = 0;
  }

  onRunStart() {
    const g = this.game;
    const p = g.player;
    this.drainAcc = 0;
    this.hellAcc = 0;
    if (mutatorStore.has("glass_cannon")) {
      p.dmgMult *= 1.75;
      p.critChance += 0.25;
    }
    if (mutatorStore.has("bloodlust")) {
      p.dmgMult *= 1.30;
    }
  }

  onWaveSpawn() {
    const g = this.game;
    if (g.mode !== "playing") return;

    if (mutatorStore.has("barrel_frenzy")) {
      for (let k = 0; k < 3; k++) {
        const bx = 180 + random() * (g.arenaW - 360);
        const by = 140 + random() * (g.arenaH - 280);
        if (Math.hypot(bx - g.player.x, by - g.player.y) > 130) {
          g.barrels.push({ id: random().toString(36).slice(2), x: bx, y: by, r: 19, hp: 20, maxHp: 20, hitFlash: 0 });
        }
      }
    }

    if (mutatorStore.has("elite_legion")) {
      let promoted = 0;
      const affixes = [
        { id: "frenzied", label: "狂暴", color: "#ff3b6b" },
        { id: "voltaic", label: "电磁", color: "#38f2ff" },
        { id: "splitter", label: "分裂", color: "#c084fc" },
      ];
      for (const e of g.enemies) {
        if (promoted >= 2) break;
        if (!e.isBoss && !e.elite && !e.mini) {
          e.elite = true;
          e.affix = affixes[Math.floor(random() * affixes.length)];
          e.hp = Math.round(e.hp * 1.6);
          e.maxHp = e.hp;
          e.score = Math.round(e.score * 2);
          e.shardDrop = Math.round((e.shardDrop || 3) * 2.5);
          promoted++;
        }
      }
    }
  }

  onKill(e) {
    const g = this.game;
    const p = g.player;
    if (mutatorStore.has("bloodlust") && !g.difficulty?.oneHit) {
      p.hp = Math.min(p.maxHp, p.hp + 5);
    }
    if (mutatorStore.has("barrel_frenzy") && e?.elite) {
      g.mines.push({ x: e.x, y: e.y, timer: 0.65, dmg: Math.round(70 * p.dmgMult), r: 135 });
    }
    const bonus = mutatorStore.getRewardBonus();
    if (bonus > 0 && !g.sandbox) {
      const extra = Math.round((e?.shardDrop || 2) * bonus);
      if (extra > 0) {
        g.runShards += extra;
        g.meta?.addShards?.(extra);
      }
    }
  }

  update(dt) {
    const g = this.game;
    if (g.mode !== "playing" || g.sandbox) return;

    // Bloodlust steady combat drain (stops at 1 HP if arena cleared)
    if (mutatorStore.has("bloodlust") && g.enemies.length > 0 && !g.difficulty?.oneHit) {
      this.drainAcc += dt * 1.8;
      if (this.drainAcc >= 1) {
        const lost = Math.floor(this.drainAcc);
        this.drainAcc -= lost;
        g.player.hp = Math.max(1, g.player.hp - lost);
      }
    }

    // Bullet Hell periodic reflectable gold counter-orbs from random living enemies!
    if (mutatorStore.has("bullet_hell") && g.enemies.length > 0) {
      this.hellAcc += dt;
      if (this.hellAcc >= 2.2) {
        this.hellAcc = 0;
        const shooter = g.enemies[Math.floor(random() * g.enemies.length)];
        if (shooter && shooter.hp > 0) {
          const ang = Math.atan2(g.player.y - shooter.y, g.player.x - shooter.x);
          g.spawnBullet(shooter.x, shooter.y, ang, 355, 13, "#f5c451", 9, false, true);
        }
      }
    }
  }
}
