import { clearUlt, introPlaying, stepIntro } from "./ult.js";
import { updateTraits } from "../content/elite-traits.js";
import { updateWalls } from "../content/warden-wall.js";
// V0096 主循环、关卡流程与状态切换（从 src/game.js 拆分）
import { fxRandom, seedRun } from "../rng.js";
import { STAGES, createEnemy, createStageTerrain, spawnWaveEnemies } from "../enemies.js";
import { rollUpgrades, applyTrialUpgrade, isTrialMode } from "../upgrades.js";
import { getWeapon, getDifficulty } from "../weapons.js";
import { dailyPlan, startTrial, spawnTrialWave, finishTrial, updateTrial, nextContract, updateContract } from "../challenges.js";
import { RETRO_STAGES } from "../world/trial-gate.js";

export const flowMethods = {
  restartRun() {
    if (this.tutorial?.active) return this.tutorial.start(); // 工坊的新手引导：重来就是从第一招再练
    if (this.world) return this.world.start();
    this.startRun(this.sandbox, !!this.trial, this.retroV1 ? "retroV1" : "campaign");
  },

  // V0098 错误自救：保留当前关卡、兵器与构筑，清理瞬时异常状态并从本关安全重开
  restartCurrentStage() {
    this._consecutiveFrameErrors = 0;
    this.hitstop = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1;
    this.waveDelay = 0;
    this.audio.setSlowMo(false);
    this._clearInputs();
    this._clearBullets();
    this.mines.length = 0;
    this.hazards.length = 0;
    this.decoys.length = 0;
    this.vfx.clearArena();

    if (this.world) {
      const p = this.player;
      clearUlt(this); // 大招放到一半也收掉，加过的数值还回去
      Object.assign(p, { hp: p.maxHp, vx: 0, vy: 0, invuln: 1.4 });
      this.mode = "playing";
      this.ui.showPlaying(false);
      this.world._stand?.();
      this._syncHud();
      return;
    }
    if (this.trial) return this.startRun(false, true);
    if (this.sandbox) {
      this.mode = "playing";
      this.ui.showPlaying(true);
      this.practice(this.drill);
      return;
    }
    if (this.mode === "title") {
      this.returnToTitle();
      return;
    }
    const p = this.player;
    p.x = this.arenaW * 0.5;
    p.y = this.arenaH * 0.68;
    p.vx = 0; p.vy = 0;
    p.hp = p.maxHp;
    p.invuln = 1.25;
    p.dashes = p.maxDashes;
    p.parryCd = 0;
    p.parryActive = 0;
    p.slashCd = 0;
    this.mode = "playing";
    this.ui.showPlaying(false);
    if (this.endless) this._beginEndlessStage();
    else this._beginStage(this.stageIdx);
    this._syncHud();
  },

  _stageList() {
    return this.retroV1 ? RETRO_STAGES : STAGES;
  },

  togglePause() {
    if (this.mode === "playing") {
      this._clearInputs();
      this.mode = "paused";
      this.audio.setSlowMo(true);
      this.ui.showPause(true);
    } else if (this.mode === "paused") {
      this.mode = "playing";
      this.audio.setSlowMo(this.slowMoTimer > 0);
      this.ui.showPause(false);
    }
  },

  returnToTitle() {
    this.world?._persist?.(); // 清掉世界之前先存档，不然地图探索和游玩时间会丢
    if (this.world) this.setWorld(null);
    this.trial = this.contract = null;
    this.endless = false;
    this.weapon = getWeapon(this.meta.data.selectedWeapon);
    this.difficulty = getDifficulty(this.meta.data.selectedDifficulty);
    this.mode = "title";
    this.sandbox = false;
    this._lastDuelBossKey = "";
    this.audio.setBossMode(false);
    this.audio.setSlowMo(false);
    this.vfx.clearArena();
    this.enemies.length = 0;
    this._clearBullets();
    this.mines.length = 0;
    this.pillars.length = 0;
    this.barrels.length = 0;
    this.hazards.length = 0;
    this.decoys.length = 0;
    this.pickups.length = 0;
    this.ui.syncMeta?.(this.meta);
    this.ui.showTitle();
    this.audio.setMusicMode("title");
    if (!window.__STARBLADE_JUKEBOX__?.timer) this.audio.startBgm("title"); // 冒险里放的是录音，离开时已经停了，这里不开就没声音
    this.events.emit("title");
  },

  startRun(isSandbox = false, daily = false, mode = "campaign", seed) {
    this.clock.reset();
    this.autoQuality?.restart();
    this.audio?.setMusicZone?.(null);
    this.time = 0;
    if (this.world && mode !== "adventure") this.setWorld(null);
    this.runKind = isSandbox ? "sandbox" : daily ? "daily" : mode;
    this._lastDuelBossKey = "";
    this._clearInputs();
    this.waveDelay = 0;
    this.bossCapacity = 0;
    this.contract = null;
    this.drill = null;
    this.trial = daily ? dailyPlan() : null;
    const requested = new URLSearchParams(location.search).get("seed");
    const fixed = /^\d{1,10}$/.test(requested) && Number(requested) <= 0xffffffff
      ? Number(requested) : undefined;
    this.seed = seedRun(seed ?? this.trial?.day ?? fixed);
    this.audio.unlock();
    this.audio.setMusicMode(mode === "adventure" ? "explore" : "battle");
    if (mode !== "adventure") this.audio.startBgm("battle"); // 冒险的音乐由 world/score.js 按地图放
    this.audio.setSlowMo(false);

    this.weapon = this.trial?.weapon ?? getWeapon(this.meta.data.selectedWeapon);
    this.difficulty = getDifficulty(daily ? "normal" : this.meta.data.selectedDifficulty);
    this.sandbox = isSandbox;
    this.retroV1 = (mode === "retroV1");
    this.endless = false;
    this.mode = "playing";
    this.runTime = 0;
    this.hitstop = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1;
    this.stageIdx = this.waveIdx = 0;
    this.score = 0;
    this.combo = this.comboTimer = 0;
    this.stylePoints = 0;
    this.lastGrade = "D";
    this.swapChainLog = [];
    this.lastSwapSlash = null;
    this.runShards = 0;
    this.stageDamageTaken = 0;
    this.rerollsLeft = this.meta.getTalentRank("reroll") + (isSandbox ? 99 : 0);
    this.streak = this.streakTime = 0;
    this.stats = { bestStreak: 0, kills: 0, maxCombo: 0, parries: 0, perfectDodges: 0, wallSlams: 0, hitsTaken: 0, contracts: 0, ripostes: 0, ultimates: 0, finishers: 0 };

    this.player = this._makePlayer();
    this.weapon?.onEquip?.(this);
    this.enemies = [];
    this._clearBullets();
    this.mines = [];
    this.pillars = [];
    this.barrels = [];
    this.hazards = [];
    this.decoys = [];
    this.pickups = [];
    this.vfx.clearArena();
    this.camX = this.player.x;
    this.camY = this.player.y;

    this.events.emit("start", { kind: this.runKind, player: this.player });
    this.ui.showPlaying(isSandbox);
    if (mode !== "campaign" && mode !== "retroV1") {
      this.ui.syncRelics([], []);
      return;
    }
    if (daily) {
      startTrial(this);
    } else if (isSandbox) {
      this.player.energy = 100;
      const t = createStageTerrain("twin_pillars", this.arenaW, this.arenaH);
      this.pillars = t.pillars;
      this.barrels = t.barrels;
      this.spawnSandboxPack();
      this.showBanner("训练场", `试刀靶场 · ${this.weapon.name}`, "每把兵器随便试，没有输赢");
    } else {
      // Max Luck talent grants 1 bonus starting upgrade (Trial-only!)
      if (isTrialMode(this) && this.meta.getTalentRank("luck") >= 3) {
        const bonus = rollUpgrades(this.player, 1, [], 3, this)[0];
        if (bonus) {
          applyTrialUpgrade(this.player, bonus);
          this.player.pickedCounts[bonus.id] = 1;
          this.player.relics.push({ id: bonus.id, name: bonus.name, icon: bonus.icon });
        }
      }
      this._beginStage(0);
    }
    this.ui.syncRelics(this.player.relics, Array.from(this.player.synergies));
    this._syncHud();
  },

  practice(drill) {
    if (!this.sandbox || this.mode !== "playing") return;
    this.drill = drill;
    this.bossCapacity = 0;
    this.audio.setBossMode(false);
    this.ui.hideBanner();
    this.waveDelay = this.slowMoTimer = this.hitstop = 0;
    this.audio.setSlowMo(false);
    this.timeScale = 1;
    this.enemies = [];
    this._clearBullets();
    this.mines = [];
    this.hazards = [];
    this.decoys = [];
    this.vfx.clearArena();
    this._clearInputs();
    Object.assign(this.player, { x: this.arenaW / 2, y: this.arenaH * 0.68, vx: 0, vy: 0,
      hp: this.player.maxHp, parryCd: 0, parryActive: 0, dashes: this.player.maxDashes,
      energy: 100, dashTimer: 0, slashCd: 0, riposte: 0 });
    if (!drill) {
      const terrain = createStageTerrain("twin_pillars", this.arenaW, this.arenaH);
      this.pillars = terrain.pillars;
      this.barrels = terrain.barrels;
      this.spawnSandboxPack();
      return;
    }
    this.pillars = [];
    this.barrels = [];
    const parry = drill === "parry";
    const e = createEnemy(parry ? "spread" : "warden", this.arenaW / 2, this.arenaH * 0.32, 2,
      { elite: !parry });
    this.enemies.push(e);
    this.showBanner("训练场", parry ? "看破与擦弹" : "破防与终结",
      parry ? "球贴到身前时按右键，或冲刺擦弹后左键反击" : "重击削减青条，出现黄色提示后靠近按 X");
  },

  spawnSandboxPack() {
    const pack = [
      { type: "rusher", n: 2 },
      { type: "shooter", n: 1 },
      { type: "spread", n: 1 },
      { type: "bomber", n: 1 },
      { type: "sniper", n: 1 },
      { type: "assassin", n: 1 },
    ];
    const spawned = spawnWaveEnemies(pack, this.arenaW, this.arenaH, this.player, 1, { pillars: this.pillars, eliteChance: 0.25 });
    for (const e of spawned) {
      e.x = Math.max(96, Math.min(this.arenaW - 96, e.x));
      e.y = Math.max(120, Math.min(this.arenaH - 120, e.y));
    }
    this.enemies.push(...spawned);
    this.vfx.addRing(this.arenaW * 0.5, this.arenaH * 0.5, 160, "#38f2ff", 4, 0.35);
  },

  openSandboxUpgrade() {
    if (this.mode !== "playing") return;
    this._openUpgradeDraft();
  },

  enterEndless() {
    this.endless = true;
    this.mode = "playing";
    this.stageIdx = STAGES.length;
    this.player.hp = this.player.maxHp;
    this.ui.showPlaying(false);
    this._beginEndlessStage();
  },

  _beginStage(idx) {
    const stages = this._stageList();
    this.stageIdx = idx;
    this.bossCapacity = 0;
    this.contract = nextContract(this, !!stages[idx].boss);
    this.waveIdx = 0;
    this.stageDamageTaken = 0;
    this._clearBullets();
    this.mines.length = 0;
    this.hazards.length = 0;
    this.decoys.length = 0;
    const st = stages[idx];
    const terrain = createStageTerrain(st.layout || "open_barrels", this.arenaW, this.arenaH);
    this.pillars = terrain.pillars;
    this.barrels = terrain.barrels;
    this.currentBossName = st.bossName || "星渊巨像";
    this.audio.setBossMode(!!st.boss);
    this.showBanner(st.sub, st.name, st.desc);
    if (st.boss) this.audio.playBossRoar();
    this._spawnCurrentWave();
  },

  _beginEndlessStage() {
    this.waveIdx = 0;
    this.stageDamageTaken = 0;
    this._clearBullets();
    this.mines.length = 0;
    this.hazards.length = 0;
    this.decoys.length = 0;
    const lv = this.stageIdx - STAGES.length + 1;
    if (lv >= 12) this.meta.unlockAchievement("endless_12");
    const isApex = lv % 4 === 0;
    const isTwins = !isApex && lv % 2 === 0;
    const isBoss = isApex || isTwins;
    this.bossCapacity = 0;
    this.contract = nextContract(this, isBoss);
    const layouts = ["twin_pillars", "quad_cover", "furnace", "cross_arena", "boss_pillars"];
    const terrain = createStageTerrain(isBoss ? "boss_pillars" : layouts[lv % layouts.length], this.arenaW, this.arenaH);
    this.pillars = terrain.pillars;
    this.barrels = terrain.barrels;
    this.currentBossName = isTwins ? "双子棱镜刺客" : "星渊巨像";
    this.audio.setBossMode(isBoss);
    this.showBanner(
      `无尽 第 ${lv} 层`,
      isApex ? "星渊再临" : isTwins ? "双影复仇" : "无尽深渊",
      isBoss ? "超载强化首领降临 · 丰厚星尘掉落！" : "高密度精英混合狂潮"
    );
    const scale = (1.35 + lv * 0.24) * this.difficulty.hpMult;
    const entries = isApex
      ? [{ type: "boss", n: 1 }]
      : isTwins
      ? [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }]
      : [
          { type: "rusher", n: 3 + Math.min(5, lv) },
          { type: "bomber", n: 2 + Math.min(3, Math.floor(lv / 2)) },
          { type: "sniper", n: 2 },
          { type: "summoner", n: 1 + (lv >= 3 ? 1 : 0) },
          { type: "warden", n: Math.min(3, 1 + Math.floor(lv / 2)) },
        ];
    this.enemies = spawnWaveEnemies(entries, this.arenaW, this.arenaH, this.player, scale, {
      pillars: this.pillars,
      eliteChance: Math.min(0.65, this.difficulty.eliteChance + 0.12 + lv * 0.04),
      speedMult: this.difficulty.speedMult * (1 + lv * 0.03),
    });
    this._waveReady();
    this.enemies.forEach(e => this.vfx.addRing(e.x, e.y, e.r * 3, e.color, 4, 0.35));
  },

  _waveReady() {
    // A boss may die between simulation ticks before the HUD has painted.
    this.bossCapacity = this.enemies.reduce((hp, e) => hp + (e.isBoss ? e.maxHp : 0), 0);
    this.events.emit("wave", { stage: this.stageIdx, wave: this.waveIdx, enemies: this.enemies });
  },

  _spawnCurrentWave() {
    const st = this._stageList()[this.stageIdx];
    const entries = st.waves[this.waveIdx];
    const scale = (1 + this.stageIdx * 0.11) * this.difficulty.hpMult;
    const eliteChance = this.stageIdx === 0 ? 0 : Math.min(0.55, this.difficulty.eliteChance + this.stageIdx * 0.025);
    this.enemies = spawnWaveEnemies(entries, this.arenaW, this.arenaH, this.player, scale, {
      pillars: this.pillars,
      eliteChance, retroV1: this.retroV1,
      speedMult: this.difficulty.speedMult,
    });
    this._waveReady();
    this.enemies.forEach(e => {
      this.vfx.addRing(e.x, e.y, e.r * 3.2, e.color, 4, 0.36);
      this.vfx.spawnSparks(e.x, e.y, 8, e.color);
    });
  },

  showBanner(sub, title, desc) {
    this.bannerTimer = 2.3;
    this.ui.showBanner(sub, title, desc);
  },

  _advanceWaveOrStage() {
    if (this.events.emit("before:advance", { handled: false }).handled) return;
    if (this.trial) {
      this._vacuumAllPickups();
      this.waveIdx++;
      spawnTrialWave(this);
      return;
    }
    if (this.sandbox) {
      if (this.drill) this.practice(this.drill);
      else this.spawnSandboxPack();
      return;
    }
    this._vacuumAllPickups();
    const stages = this._stageList();
    if (this.endless || this.waveIdx + 1 >= stages[this.stageIdx].waves.length) {
      this.events.emit("clear", { stage: this.stageIdx, endless: this.endless });
    }
    if (this.endless) {
      this._openUpgradeDraft();
      return;
    }
    const st = stages[this.stageIdx];
    if (this.waveIdx + 1 < st.waves.length) {
      this.waveIdx++;
      this._spawnCurrentWave();
      return;
    }
    if (this.stageDamageTaken === 0) this.meta.unlockAchievement("flawless");
    const clearBonus = Math.round((12 + this.stageIdx * 4) * this.difficulty.shardMult);
    this.runShards += clearBonus;
    this.meta.addShards(clearBonus);

    if (this.stageIdx + 1 >= stages.length) {
      this.mode = "victory";
      this.audio.setBossMode(false);
      this.audio.setSlowMo(false);
      const sum = this._buildSummary();
      this.meta.recordRunEnd({
        victory: true, score: sum.score, stageNum: stages.length,
        kills: this.stats.kills, maxCombo: this.stats.maxCombo, parries: this.stats.parries,
        runSec: this.runTime, weaponId: this.weapon.id,
      });
      this.ui.syncMeta?.(this.meta);
      this.events.emit("victory", { weaponId: this.weapon.id, summary: sum });
      this.ui.showEnd(true, sum);
      return;
    }
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
    this._openUpgradeDraft();
  },

  _vacuumAllPickups() {
    for (const pk of this.pickups) {
      if (pk.kind === "shard") {
        this.runShards += pk.val;
        this.meta.addShards(pk.val);
      } else if (pk.kind === "heal") {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + pk.val);
      }
    }
    this.pickups.length = 0;
  },

  _loop(now) {
    try {
      this._frame(now);
      this._consecutiveFrameErrors = 0;
    } catch (error) {
      this.frameErrorCount = (this.frameErrorCount || 0) + 1;
      this._consecutiveFrameErrors = (this._consecutiveFrameErrors || 0) + 1;
      this.lastFrameError = { now, mode: this.mode, stage: this.stageIdx, error };
      console.error("[STARBLADE] frame failed", this.lastFrameError);
      this.events.emit("frameError", {
        error,
        count: this.frameErrorCount,
        consecutive: this._consecutiveFrameErrors,
        mode: this.mode,
        stage: this.stageIdx,
      });
      // An exception inside a draw pass may leave a transformed or clipped context.
      this.ctx.reset();
      this.vfx.bloomCtx.reset();
    } finally {
      requestAnimationFrame(t => this._loop(t));
    }
  },

  _frame(now) {
    const elapsed = Math.max(0, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.mode === "playing") {
      this.autoQuality?.sample(elapsed);
      this.clock.advance(this, elapsed);
      this._syncHud();
      this._updateDirectionalThreats();
      if (!this.world && this.audio?.layers) {
        const p = this.player;
        this.audio.setAdaptiveMusicState({
          explore: false,
          combat: this.enemies.length > 0 || this.bullets.length > 0 || this.enemies.length === 0,
          streak: (this.streak || 0) >= 3,
          lowHp: p.hp / Math.max(1, p.maxHp) <= 0.3,
        });
      }
    } else if (this.mode === "paused") this.world?.score?.settle?.();
    else if (this.mode === "title") {
      this.time += Math.min(elapsed, 0.05);
      this._stepAmbient(Math.min(elapsed, 0.05));
      if (this.audio?.layers) this.audio.setAdaptiveMusicState({ explore: false, combat: false, streak: false, lowHp: false });
    }
    this.audio?.layers?.update(Math.min(elapsed, 0.05));
    this.clock.render(this);
  },

  _stepAmbient(dt) {
    if (this.world) return; // 城里有自己的天气，镜头也只跟着主角
    for (const em of this.embers) {
      em.x += em.vx * dt;
      em.y += em.vy * dt;
      if (em.y < -10) { em.y = this.arenaH + 10; em.x = fxRandom() * this.arenaW; }
      if (em.x < -10) em.x = this.arenaW + 10;
      if (em.x > this.arenaW + 10) em.x = -10;
    }
    if (this.mode !== "title") return;
    this.camX = this.arenaW * 0.5 + Math.cos(this.time * 0.25) * 35;
    this.camY = this.arenaH * 0.5 + Math.sin(this.time * 0.35) * 22;
  },

  _stepPlaying(realDt) {
    if (this.finale.active) { this.finale.step(realDt); return; } // 首领斩杀时别的都停着
    if (introPlaying(this)) { stepIntro(this, realDt); return; } // 大招切入图那一会儿也是
    this.time += realDt;
    this.simulating = true;
    try {
      const dt = this.events.emit("before:step", { dt: realDt }).dt;
      const frozen = this.hitstop > 0;
      this._simulate(dt);
      this.events.emit("step", { realDt, dt: frozen ? 0 : dt * this.timeScale });
    } finally { this.simulating = false; }
  },

  _simulate(realDt) {
    this.runTime += realDt;
    if (this.trial && this.runTime >= 90) {
      this.runTime = 90;
      return finishTrial(this, true);
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDt;
      if (this.bannerTimer <= 0) this.ui.hideBanner();
    }

    // Hitstop freeze frames!
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - realDt);
      this.vfx.update(0, realDt);
      return;
    }

    // Bullet-time smooth timeScale
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - realDt);
      this.timeScale += (0.32 - this.timeScale) * Math.min(1, realDt * 22);
      if (this.slowMoTimer <= 0) this.audio.setSlowMo(false);
    } else {
      this.timeScale += (1 - this.timeScale) * Math.min(1, realDt * 14);
    }

    const dt = realDt * this.timeScale;
    this.enemyGrid.ensureSynced(this.enemies);
    this._stepAmbient(dt);
    this._updateWorldMouse();
    if (this.lmbDown && !this.weapon?.chargePrimary && this.player.slashCd <= 0.04) this.buffers.slash = Math.max(0.08, this.buffers.slash);
    this.weapon.update?.(this, dt, realDt);
    this._updatePlayer(dt, realDt);
    // A buffered input gets a chance to fire before expiry. Hitstop consumes no buffer time.
    for (const key in this.buffers) this.buffers[key] = Math.max(0, this.buffers[key] - realDt);
    if (this.mode !== "playing") return;
    this._updateMines(dt);
    this._updateTerrainAndExtras(dt);
    if (this.mode !== "playing") return;
    if (!this.retroV1) updateTraits(this, dt);
    this._updateEnemies(dt);
    updateWalls(this, dt);
    if (this.mode !== "playing") return;
    this._updateBullets(dt);
    if (this.mode !== "playing") return;
    if (this.trial) updateTrial(this, dt);
    else updateContract(this);
    if (this.mode !== "playing") return;
    this.vfx.update(dt, realDt);

    // Wave progression delay
    if (this.waveDelay > 0) {
      this.waveDelay -= realDt;
      if (this.waveDelay <= 0 && this.enemies.length === 0) {
        this._advanceWaveOrStage();
      }
    }

    this.streakTime = Math.max(0, this.streakTime - dt);
    if (!this.streakTime) this.streak = 0;

    // Combo & Style decay
    if (this.comboTimer > 0) {
      this.comboTimer -= realDt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    this.stylePoints = Math.max(0, this.stylePoints - realDt * (this.combo > 0 ? 3.2 : 9.5));

    // Smooth camera follow with subtle aim-lead offset
    const leadX = (this.mouseWorldX - this.player.x) * 0.14;
    const leadY = (this.mouseWorldY - this.player.y) * 0.14;
    const edge = this.world ? 0 : 0.25;
    const targetCamX = Math.max(this.arenaW * edge, Math.min(this.arenaW * (1 - edge), this.player.x + Math.max(-120, Math.min(120, leadX))));
    const targetCamY = Math.max(this.arenaH * edge, Math.min(this.arenaH * (1 - edge), this.player.y + Math.max(-90, Math.min(90, leadY))));
    this.camX += (targetCamX - this.camX) * Math.min(1, realDt * 7.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, realDt * 7.5);

  },

  _updateWorldMouse() {
    this.mouseWorldX = (this.mouseX - this.viewW * 0.5) / this.camScale + this.camX;
    this.mouseWorldY = (this.mouseY - this.viewH * 0.5) / this.camScale + this.camY;
    this.player.aimAngle = Math.atan2(this.mouseWorldY - this.player.y, this.mouseWorldX - this.player.x);
  },
};
