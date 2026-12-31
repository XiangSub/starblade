// V0092 自动玩家（BotPlayer）：会走位、弹反、闪避、终结、放大与随机选卡构筑的自动测试机器人。
// 可在浏览器或无头回归中驱动任意兵器与难度连跑数百局，验证零报错、零卡死与零数值 NaN。

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BotPlayer {
  constructor(game, opts = {}) {
    this.game = game;
    this.seed = (opts.seed ?? 2026092) >>> 0;
    this.rng = mulberry32(this.seed);
    this.skill = opts.skill ?? 0.86; // 0..1 parry/dodge reliability
    this.allowReroll = opts.allowReroll ?? true;
    this._strafeDir = this.rng() < 0.5 ? 1 : -1;
    this._strafeTimer = 0;
    this._chargeTicks = 0;
    this.metrics = {
      ticks: 0,
      upgradesPicked: 0,
      rerolls: 0,
      parryInputs: 0,
      dashInputs: 0,
      slashInputs: 0,
      finisherInputs: 0,
      ultInputs: 0,
      cards: [],
    };
  }

  _setMoveKeys(dx, dy) {
    const k = this.game.keys;
    k.delete("KeyW"); k.delete("KeyS"); k.delete("KeyA"); k.delete("KeyD");
    if (dx > 0.22) k.add("KeyD");
    else if (dx < -0.22) k.add("KeyA");
    if (dy > 0.22) k.add("KeyS");
    else if (dy < -0.22) k.add("KeyW");
  }

  _aimAt(tx, ty) {
    const g = this.game;
    const scale = g.camScale || 1;
    const vw = g.viewW || 1280;
    const vh = g.viewH || 720;
    g.mouseX = vw * 0.5 + (tx - g.camX) * scale;
    g.mouseY = vh * 0.5 + (ty - g.camY) * scale;
    g.mouseWorldX = tx;
    g.mouseWorldY = ty;
    g.player.aimAngle = Math.atan2(ty - g.player.y, tx - g.player.x);
  }

  _pickTarget() {
    const g = this.game, p = g.player;
    let best = null, bestScore = Infinity;
    for (const e of g.enemies) {
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      let weight = d;
      if (e.breakDuration > 0 || e.staggerTimer > 0) weight *= 0.55;
      else if (e.type === "bomber" && e.state === "arming") weight *= 0.7;
      else if (e.isBoss) weight *= 0.85;
      if (weight < bestScore) { bestScore = weight; best = e; }
    }
    return best;
  }

  step(dt = 1 / 60) {
    const g = this.game, p = g.player;
    this.metrics.ticks++;

    // Handle random card build drafting whenever stage clear opens upgrade modal
    if (g.mode === "upgrade") {
      if (this.allowReroll && g.rerollsLeft > 0 && this.rng() < 0.22) {
        g.rerollDraft();
        this.metrics.rerolls++;
      }
      const n = g.currentDraft?.length || 0;
      if (n > 0) {
        const pick = Math.floor(this.rng() * n);
        const card = g.currentDraft[pick];
        if (card) this.metrics.cards.push(card.id);
        g.pickUpgrade(pick);
        this.metrics.upgradesPicked++;
      }
      return;
    }

    if (g.mode !== "playing" || !p) return;

    // 1. Validate finite simulation state (catch NaN bugs immediately!)
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.hp)) {
      throw new Error(`Bot detected non-finite player state: x=${p.x}, y=${p.y}, hp=${p.hp}`);
    }

    this._strafeTimer -= dt;
    if (this._strafeTimer <= 0) {
      this._strafeDir = -this._strafeDir;
      this._strafeTimer = 0.65 + this.rng() * 0.9;
    }

    const target = this._pickTarget();
    const w = g.weapon || { range: 115, chargePrimary: false };
    const wantDist = w.id === "bow" ? 290 : w.id === "pistols" ? 150 : w.id === "flyswords" ? 230 : w.id === "whipsword" ? 170 : w.id === "chainsaw" ? 62 : Math.max(58, (w.range || 115) * 0.68);

    // 2. Threat detection for Parry & Dash-Graze
    let nearestThreat = null, nearestThreatDist = Infinity;
    for (const b of g.bullets) {
      if (!b || b.friendly) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      const closing = (p.x - b.x) * b.vx + (p.y - b.y) * b.vy > 0;
      if (closing && d < nearestThreatDist) {
        nearestThreatDist = d;
        nearestThreat = b;
      }
    }
    let lunger = null, lungerDist = Infinity;
    for (const e of g.enemies) {
      if (!e || e.hp <= 0) continue;
      if (e.state === "lunge" || e.state === "windup" || e.state === "charge" || e.state === "arming") {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < lungerDist) { lungerDist = d; lunger = e; }
      }
    }

    // 3. Steering vector: engage target + strafe + avoid arena edge + dodge arming bombers/pillars
    let mx = 0, my = 0;
    if (target) {
      const dx = target.x - p.x, dy = target.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      if (d > wantDist + 24) { mx += nx; my += ny; }
      else if (d < wantDist * 0.55) { mx -= nx * 0.9; my -= ny * 0.9; }
      // Orbit strafe
      mx += -ny * this._strafeDir * 0.72;
      my += nx * this._strafeDir * 0.72;
    }
    // Repel away from arming bombers & nearby hazards
    for (const e of g.enemies) {
      if (e.type === "bomber" && e.state === "arming") {
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
        if (d < 165) { mx += (dx / d) * 1.8; my += (dy / d) * 1.8; }
      }
    }
    // Keep away from arena corners/borders
    const aw = g.arenaW || 1440, ah = g.arenaH || 860;
    if (p.x < 110) mx += 1.2;
    else if (p.x > aw - 110) mx -= 1.2;
    if (p.y < 110) my += 1.2;
    else if (p.y > ah - 110) my -= 1.2;
    this._setMoveKeys(mx, my);

    // 4. Aiming (prefer incoming bullet to parry-reflect, else primary enemy)
    if (nearestThreat && nearestThreatDist < 120) {
      this._aimAt(nearestThreat.x, nearestThreat.y);
    } else if (target) {
      this._aimAt(target.x, target.y);
    }

    // 5. Defensive reflexes: Parry incoming bullets/lunges or Dash-Graze!
    if ((nearestThreatDist < 96 || lungerDist < 130) && this.rng() < this.skill) {
      if (p.parryCd <= 0) {
        g.buffers.parry = 0.14;
        this.metrics.parryInputs++;
      } else if (p.dashes > 0 && p.dashTimer <= 0) {
        g.buffers.dash = 0.14;
        this.metrics.dashInputs++;
      }
    } else if (target && Math.hypot(target.x - p.x, target.y - p.y) > wantDist + 240 && p.dashes > 1 && p.dashTimer <= 0 && this.rng() < 0.08) {
      g.buffers.dash = 0.14;
      this.metrics.dashInputs++;
    }

    // 6. Starburst Ultimate [Q] when full energy & enemies alive
    if (p.energy >= 100 && g.enemies.length > 0) {
      g.buffers.ult = 0.16;
      this.metrics.ultInputs++;
    }

    // 7. Finisher [X] when staggered/broken elite or boss is in reach
    if (target && (target.breakDuration > 0 || target.staggerTimer > 0) && Math.hypot(target.x - p.x, target.y - p.y) < 170) {
      g.buffers.finisher = 0.14;
      this.metrics.finisherInputs++;
    }

    // 8. Weapon attacks (supports standard combo weapons AND chargePrimary bow!)
    if (target) {
      const dist = Math.hypot(target.x - p.x, target.y - p.y);
      if (w.chargePrimary) {
        // 和真人一样按下、松开：弓拉满再放，链锯贴着就一直按
        const hold = w.id === "bow" ? this._chargeTicks < 53 : dist < 170;
        if (hold && !g.lmbDown) { g.lmbDown = true; w.onPrimaryDown(g); this.metrics.slashInputs++; }
        else if (!hold && g.lmbDown) { g.lmbDown = false; w.onPrimaryUp(g); }
        this._chargeTicks = hold ? this._chargeTicks + 1 : 0;
      } else if (dist <= (w.range || 115) * 1.18 + (target.r || 18)) {
        g.buffers.slash = 0.14;
        this.metrics.slashInputs++;
      }
    } else if (g.lmbDown) {
      g.lmbDown = false;
      if (w.chargePrimary) w.onPrimaryUp(g);
    }
  }
}

// Run one complete randomized headless campaign match from Stage 1 to victory or gameover!
export function runBotCampaignMatch(game, opts = {}) {
  const {
    weaponId = "katana",
    difficultyId = "normal",
    seed = 1001,
    skill = 0.86,
    maxTicks = 60 * 210, // 3.5 simulated minutes safety ceiling
    dt = 1 / 60,
  } = opts;

  game.audio.muted = true;
  game.selectWeapon(weaponId);
  game.selectDifficulty(difficultyId);
  game.startRun(false, false, "campaign", seed);

  const bot = new BotPlayer(game, { seed: seed ^ 0x9e3779b9, skill });
  let ticks = 0;
  while (ticks < maxTicks && (game.mode === "playing" || game.mode === "upgrade")) {
    bot.step(dt);
    if (game.mode === "playing") {
      game._stepPlaying(dt);
      if (game.waveDelay > 0 && game.enemies.length === 0) {
        // Fast-forward idle inter-wave breathing room so 200 matches finish rapidly while running all simulation hooks
        game.waveDelay = Math.min(game.waveDelay, 0.02);
      }
    }
    ticks++;
  }
  game.keys.clear();
  game.lmbDown = false;

  const outcome = game.mode === "victory" ? "victory" : game.mode === "gameover" ? "gameover" : "timeout";
  return {
    seed,
    weaponId,
    difficultyId,
    outcome,
    ticks,
    stageReached: (game.stageIdx || 0) + 1,
    kills: game.stats?.kills || 0,
    parries: game.stats?.parries || 0,
    perfectDodges: game.stats?.perfectDodges || 0,
    finishers: game.stats?.finishers || 0,
    upgradesPicked: bot.metrics.upgradesPicked,
    rerolls: bot.metrics.rerolls,
    synergies: game.player?.synergies?.size || 0,
    score: game.score || 0,
  };
}
