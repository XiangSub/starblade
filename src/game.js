// Starblade 2.0 Core Orchestrator — V0096 模块化拆分（战斗/敌人/子弹/渲染/界面同步各文件 <= 600 行）
import { lowerShield, startShield, wearsShield } from "./content/off-shield.js";
import { VIEW_UNITS } from "./world/art-style.js";
import { FixedStep } from "./fixed-step.js";
import { remapKey } from "./settings.js";
import { fxRandom } from "./rng.js";
import { GameEvents } from "./events.js";
import { ObjectPool } from "./pool.js";
import { SpatialGrid } from "./spatial-grid.js";
import { SoundEngine } from "./audio.js";
import { VfxEngine } from "./vfx.js";
import { SpriteBank } from "./sprites.js";
import { PromptBoard } from "./world/prompt-board.js";
import { BossFinale } from "./boss-finale.js";
import { hookSpirit } from "./game/spirit.js";
import "./content/paths/fire.js";
import "./content/paths/bolt.js";
import { hookMagic } from "./content/paths/magic.js";
import { hookSecond } from "./content/paths/second.js";
import { hookMartial } from "./content/paths/martial.js";
import { hookMoon } from "./content/moon-sheath.js";
import { cancelHold, hookUlt } from "./game/ult.js";
import { heroIdentity } from "./portraits.js";
import { LowHealth } from "./low-health.js";
import { BattleMarks } from "./battle-marks.js";
import { OffHand, draw, offHandOf, stow, swapStrike, swapTarget } from "./off-hand.js";
import { getWeapon, getDifficulty, WEAPONS } from "./weapons.js";
import { cooldownLeft, inheritComboStep } from "./swap-chain.js";
import { MetaStore } from "./meta.js";
import { flowMethods } from "./game/flow.js";
import { playerMethods } from "./game/player.js";
import { combatMethods } from "./game/combat.js";
import { enemyMethods } from "./game/enemies.js";
import { bulletMethods, createPooledBullet, resetPooledBullet } from "./game/bullets.js";
import { hudSyncMethods } from "./game/hud-sync.js";
import { renderWorldMethods } from "./game/render-world.js";
import { renderEntityMethods } from "./game/render-entities.js";

const DEFAULT_ARENA_W = 1440;
const DEFAULT_ARENA_H = 860;
const SHOUT_HEIGHT = 0.02; // 飘字占屏幕高度多少

export class StarbladeGame {
  // 选人页的活动预览（loadout-preview.js）自带声音和存档的替身，图片和正式游戏共用
  constructor(canvas, ui, { audio = new SoundEngine(), meta = new MetaStore(), sprites = new SpriteBank() } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ui = ui;
    this.events = new GameEvents();
    this.arenaW = DEFAULT_ARENA_W;
    this.arenaH = DEFAULT_ARENA_H;

    this.audio = audio;
    this.audio.situations?.bindGame?.(this);
    this.audio.beatSync?.bindGame?.(this);
    this.vfx = new VfxEngine(this.arenaW, this.arenaH);
    this.bulletPool = new ObjectPool(createPooledBullet, resetPooledBullet, { prewarm: 384, maxSize: 1536 });
    this.enemyGrid = new SpatialGrid(64);
    this._sepBuf = [];
    this._bulletHitBuf = [];
    this._slashBuf = [];
    this._orbitBuf = [];
    if (typeof window !== "undefined") {
      window.__STARBLADE_POOLS__ = {
        bullets: this.bulletPool,
        particles: this.vfx.particlePool,
        rings: this.vfx.ringPool,
        texts: this.vfx.textPool,
      };
    }
    this.sprites = sprites;
    this.prompts = new PromptBoard();
    this.simulating = false; // 正在走一步模拟里；检查脚本直接调伤害时不是
    this.finale = new BossFinale(this);
    hookSpirit(this);
    hookMartial(this);
    hookMagic(this);
    hookSecond(this);
    hookMoon(this);
    this.offHand = new OffHand(this, WEAPONS);
    this.lowHealth = new LowHealth(this);
    this.marks = new BattleMarks(this);
    hookUlt(this, game => heroIdentity(game).portrait);
    this.meta = meta;
    this.meta.onAchievement = ach => {
      this.audio.playAchievement();
      this.ui.showToast?.(`成就解锁：${ach.name}`, `+${ach.reward} 星尘结晶 · ${ach.desc}`, "#f5c451");
      this.ui.syncMeta?.(this.meta);
    };
    this.meta.onUnsaved = () => {
      this.ui.syncMeta?.(this.meta);
      this.ui.showToast?.("没有买成", "存档没有写进去，星尘没有扣。浏览器可能没有空间了", "#ff6b81");
    };

    this.weapon = getWeapon(this.meta.data.selectedWeapon);
    this.difficulty = getDifficulty(this.meta.data.selectedDifficulty);

    // Core states: title | playing | upgrade | paused | victory | gameover
    this.mode = "title";
    this.sandbox = false;
    this._lastDuelBossKey = "";
    this.audio?.setMusicZone?.(null);
    this.endless = false;
    this.time = 0;
    this.clock = new FixedStep();
    this.runTime = 0;
    this.hitstop = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1;
    this.bannerTimer = 0;
    this.waveDelay = 0;

    // Input state
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseWorldX = this.arenaW * 0.5;
    this.mouseWorldY = this.arenaH * 0.5;
    this.lmbDown = false;
    this.mouseDown = false;
    this.rmbDown = false;
    this.rmbPressAt = 0;
    this.buffers = { slash: 0, parry: 0, dash: 0, ult: 0, finisher: 0 };

    // Viewport / camera transform
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.camX = this.arenaW * 0.5;
    this.camY = this.arenaH * 0.5;
    this.camScale = 1;

    // Entities & Tactical Arena Props
    this.player = this._makePlayer();
    this.enemies = [];
    this.bullets = [];
    this.mines = [];
    this.pillars = [];
    this.barrels = [];
    this.hazards = [];
    this.decoys = [];
    this.pickups = [];
    this.stageIdx = 0;
    this.waveIdx = 0;
    this.runShards = 0;
    this.rerollsLeft = 0;
    this.stageDamageTaken = 0;
    this.currentBossName = "";
    this.bossCapacity = 0;

    // Run scoring & combat metrics
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.stylePoints = 0;
    this.lastGrade = "D";
    this.streak = this.streakTime = 0;
    this.stats = { bestStreak: 0, kills: 0, maxCombo: 0, parries: 0, perfectDodges: 0, wallSlams: 0, hitsTaken: 0, contracts: 0, ripostes: 0, ultimates: 0, finishers: 0 };
    this.currentDraft = [];
    this.swapChainLog = [];
    this.lastSwapSlash = null;

    // Ambient floating embers for title/arena atmosphere
    this.embers = Array.from({ length: 48 }, () => ({
      x: fxRandom() * this.arenaW,
      y: fxRandom() * this.arenaH,
      vx: (fxRandom() - 0.5) * 18,
      vy: -8 - fxRandom() * 22,
      r: 1.2 + fxRandom() * 2.2,
      color: fxRandom() < 0.35 ? "#f5c451" : "#38f2ff",
      phase: fxRandom() * Math.PI * 2,
    }));

    this.resize();
    this._bindEvents();
    this.lastFrame = performance.now();
    requestAnimationFrame(t => this._loop(t));
  }

  // carry：选人页连着点两把，先点的那把背到身后
  selectWeapon(id, carry = false) {
    if (this.trial && this.mode === "paused") {
      this.ui.showToast("试炼兵器锁定", "返回标题后可更换兵器");
      return;
    }
    const before = this.weapon, off = before && offHandOf(this, WEAPONS).id;
    if (before && before.id !== id) { lowerShield(this.player); stow(this); }
    this.weapon = getWeapon(id);
    this.meta.setWeapon(this.weapon.id, before && before.id !== id && (carry || off === id) ? before.id : off === id ? null : off);
    this.weapon?.onEquip?.(this);
    if (before?.id !== id) draw(this);
    if (this.mode === "playing") this._syncHud();
    else this.ui.syncMeta?.(this.meta);
  }

  // V0019：V / 滚轮瞬切兵器时打出一记换刃斩，继承前一把连段数；同一把兵器 5 秒内不重复触发。
  hotSwapWeapon(dir = 1, wheel = false) {
    if (this.mode !== "playing" || this.trial) return null;
    if (typeof window !== "undefined" && window.__STARBLADE_DOJO__?.active) return null;
    if (this.player?.anchorState?.plant || this.player?.anchorState?.swing) return null;
    const p = this.player, cur = this.weapon;
    if (!p || !cur || p.guard?.broken > 0) return null; // 被打崩的硬直，不能靠换兵器躲掉
    if (wearsShield(this)) {
      if (!wheel) startShield(this);
      return null;
    }
    const next = swapTarget(this, WEAPONS);
    if (!next && !wheel) this.offHand.refuse();
    if (!next || next.id === cur.id) return null;
    const prevStep = p.comboReset > 0 ? p.comboStep : 0;
    const prevReset = p.comboReset || 0;
    const prevCombo = this.combo;
    const now = this.time;
    p.swapChainCd ||= {};
    const cdLeft = cooldownLeft(p.swapChainCd, next.id, now);
    // 切换本身永远生效
    this.selectWeapon(next.id);
    const entry = {
      time: +now.toFixed(3), from: cur.id, to: next.id,
      inheritedCombo: prevStep, savedHitCombo: prevCombo,
      prevComboReset: +prevReset.toFixed(3),
      triggered: false, reason: cdLeft > 0 ? "cooldown" : "ok",
      cooldownLeft: +cdLeft.toFixed(3), slashStep: null, isHeavy: false, range: null,
    };
    if (cdLeft > 0) {
      // 同一把兵器冷却中：普通换刃，不触发换刃斩，也不继承连段
      p.comboStep = 0;
      p.comboReset = 0;
      p.slashCd = Math.min(p.slashCd, 0.04);
      this.vfx?.addRing?.(p.x, p.y, 88, next.color, 4, 0.22);
      this.vfx?.addText?.(p.x, p.y - 44, next.name, "#9fb2cc", 16, -40, 0.72);
      this.audio?.playDash?.(true);
      this.swapChainLog.push(entry); if (this.swapChainLog.length > 60) this.swapChainLog.shift();
      return entry;
    }
    // 触发换刃连携：记录目标兵器冷却，继承前一把段位，立刻打出一记换刃斩
    p.swapChainCd[next.id] = now;
    p.comboStep = inheritComboStep(prevStep, prevReset, next.comboLen || 3);
    p.lastSwapInherited = prevStep;
    p.comboReset = Math.max(prevReset, 0.68);
    p.slashCd = 0;
    p.swapPending = { from: cur.id, to: next.id, inheritedCombo: prevStep, savedHitCombo: prevCombo, time: now };
    this.swapChainLog.push(entry);
    if (this.swapChainLog.length > 60) this.swapChainLog.shift();
    const slashed = swapStrike(this);
    if (!slashed) {
      p.swapPending = null;
      entry.reason = "slash_failed";
      delete p.swapChainCd[next.id];
      p.comboStep = 0; p.comboReset = 0;
    } else {
      entry.triggered = true;
      entry.comboStepAfter = p.comboStep;
      entry.savedHitComboAfter = this.combo;
    }
    this.vfx?.addRing?.(p.x, p.y, 112, next.color, 6, 0.28);
    this.audio?.playDash?.(true);
    this.events?.emit?.("swapchain", { entry, player: p, from: cur.id, to: next.id });
    return entry;
  }

  selectDifficulty(id) {
    this.difficulty = getDifficulty(id);
    this.meta.setDifficulty(this.difficulty.id);
    this.ui.syncMeta?.(this.meta);
  }

  buyTalent(id) {
    if (this.meta.buyTalent(id)) {
      this.audio.unlock();
      this.audio.playUpgradePick();
      this.ui.syncMeta?.(this.meta);
      return true;
    }
    return false;
  }

  // 换一张地图。world 提供碰撞、镜头目标和画面，留空就是原来的竞技场。
  setWorld(world, width = 1440, height = 860) {
    this.world = world;
    document.body.classList.toggle("in-world", !!world); // 不在城里时没有任务指引，界面要写第几波
    this.arenaW = width;
    this.arenaH = height;
    this.vfx.setArena(width, height);
    this.deck = null;
    this.resize();
  }

  resize() {
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    // V0087 画质档位：低 1×、均衡 1.25×、高原画质（世界 1.5× / 竞技场 2×）
    const dprCap = this.vfx.quality === "low" ? 1 : this.vfx.quality === "medium" ? 1.25 : (this.world ? 1.5 : 2);
    this.dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.vfx.resizeBloom(this.viewW, this.viewH);
    // Keep crisp PC battlefield zoom
    const fitX = (this.viewW - 40) / this.arenaW;
    const fitY = (this.viewH - 40) / this.arenaH;
    this.camScale = Math.max(0.78, Math.min(1.16, Math.min(fitX, fitY) * 1.12));
    // V0082：冒险模式镜头拉近，主角从约 8% 屏高提到约 12%；战斗时 Adventure 会再推近 7.5%
    if (this.world) this.camScale = Math.max(1.36, Math.min(2.55, this.viewH / VIEW_UNITS));
    this.vfx.shoutSize = SHOUT_HEIGHT * this.viewH / this.camScale;
  }

  _bindEvents() {
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", e => {
      if (window.__STARBLADE_HUB__?.open) return;
      const raw = e.code;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(raw)) e.preventDefault();
      const code = remapKey(raw);
      if (code === "__rebound__") return;
      if (this.mode === "playing" && this.world?.blocksCombatInput) {
        // 开场允许任意按键跳过，但不让这次按键同时消耗冲刺或释放技能。
        const guide = this.world.guide;
        if (guide?.introActive && guide.isOpening) this.keys.add(code);
        return;
      }
      this.keys.add(code);

      if (e.repeat && ["KeyP", "Escape", "KeyF", "KeyM", "KeyR", "Digit1", "Digit2", "Digit3"].includes(code)) return;
      if (this.mode === "upgrade") {
        if (code === "Digit1" && this.currentDraft[0]) this.pickUpgrade(0);
        if (code === "Digit2" && this.currentDraft[1]) this.pickUpgrade(1);
        if (code === "Digit3" && this.currentDraft[2]) this.pickUpgrade(2);
        if (code === "KeyR") this.rerollDraft();
        return;
      }
      if (code === "KeyF") {
        this.toggleFullscreen();
        return;
      }
      if ((code === "Escape" || code === "KeyP") && (this.mode === "playing" || this.mode === "paused")) {
        if (code === "Escape" && this.world?.mapOpen) { this.world.mapOpen = false; return; }
        this.togglePause();
        return;
      }
      if (code === "KeyR" && (this.mode === "gameover" || this.mode === "victory")) {
        this.restartRun();
        return;
      }
      if (this.mode !== "playing") return;

      if (code === "Space" && !this.world?.guide?.eatsDash(e.repeat)) this.buffers.dash = 0.14;
      if (code === "KeyE" && !(e.repeat && this.weapon.rightClick)) this.buffers.parry = 0.14;
      if (code === "KeyQ" && !e.repeat) this.buffers.ult = 0.16;
      if (code === "KeyX" && !e.repeat) this.buffers.finisher = 0.14;
      if (code === "KeyT" && !e.repeat) this.weapon?.onTKey?.(this);
    });

    window.addEventListener("keyup", e => { const code = remapKey(e.code); this.keys.delete(code); if (e.code !== code) this.keys.delete(e.code); });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this._clearInputs();
      if (this.mode === "playing") this.togglePause();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.keys.clear();
        this._clearInputs();
        if (this.mode === "playing") this.togglePause();
        this.audio?.suspendForBackground?.();
      } else {
        this.audio?.resumeFromBackground?.();
      }
    });
    window.addEventListener("pageshow", () => this.audio?.resumeFromBackground?.());
    window.addEventListener("pagehide", () => {
      this.world?._persist?.();
      this.audio?.suspendForBackground?.();
    });

    const updateAim = e => {
      const r = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
    };
    this.canvas.addEventListener("mousemove", updateAim);
    this.canvas.addEventListener("mousedown", e => {
      updateAim(e);
      this.audio.unlock();
      if (this.mode !== "playing") return;
      if (this.world?.guide?.introActive) {
        if (e.button === 0) this.world.guide.advanceIntro();
        return;
      }
      if (this.world?.blocksCombatInput) return;
      if (e.button === 0) {
        this.lmbDown = true;
        this.mouseDown = true;
        if (this.weapon?.chargePrimary) {
          this.weapon.onPrimaryDown?.(this);
        } else {
          this.buffers.slash = 0.14;
        }
      } else if (e.button === 2) {
        this.rmbDown = true;
        this.rmbPressAt = (typeof performance !== "undefined" ? performance.now() : Date.now());
        this.buffers.parry = 0.15;
      }
    });
    window.addEventListener("mouseup", e => {
      if (e.button === 0) {
        const wasDown = this.lmbDown;
        this.lmbDown = false; this.mouseDown = false;
        if (wasDown && this.weapon?.chargePrimary) {
          if (this.world?.blocksCombatInput) this.weapon.onPrimaryCancel?.(this);
          else this.weapon.onPrimaryUp?.(this);
        }
      }
      else if (e.button === 2) {
        const wasDown = this.rmbDown;
        this.rmbDown = false;
        const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
        const duration = Math.max(0, (now - (this.rmbPressAt || 0)) / 1000);
        if (wasDown && this.mode === "playing" && !this.world?.blocksCombatInput && !this.trial && duration <= 0.32) {
          this.weapon?.onRightClick?.(this, { short: true, duration });
        }
      }
    });
    this.canvas.addEventListener("contextmenu", e => e.preventDefault());
  }

  toggleFullscreen() {
    if (window.starbladeDesktop?.toggleFullscreen) {
      window.starbladeDesktop.toggleFullscreen().catch(() => {});
      return;
    }
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  _clearInputs() {
    lowerShield(this.player);
    this.padShield = false;
    cancelHold(this.player);
    if (this.lmbDown && this.weapon?.chargePrimary) this.weapon.onPrimaryCancel?.(this);
    for (const key in this.buffers) this.buffers[key] = 0;
    this.lmbDown = false;
    this.mouseDown = false;
    this.rmbDown = false;
    this.rmbPressAt = 0;
  }
}

Object.assign(
  StarbladeGame.prototype,
  flowMethods,
  playerMethods,
  combatMethods,
  enemyMethods,
  bulletMethods,
  hudSyncMethods,
  renderWorldMethods,
  renderEntityMethods,
);
