import { mulberry32, withRandom } from "./rng.js";
export { mulberry32 };
// V0062: Weekly Challenge — Fixed ISO-Week Seed + Fixed Mutators, Resets Every Monday, Stores Best Score Only!
// Self-contained module with zero edits to game.js/enemies.js/index.html; vector icons via icons.js.

import { WEAPONS } from "./weapons.js";
import { MUTATORS, mutatorStore } from "./mutators.js";
import { createStageTerrain, spawnWaveEnemies } from "./enemies.js";
import { iconSvg } from "./icons.js";

const WEEKLY_SAVE_KEY = "starblade_weekly_v1";

// Deterministic ISO-8601 week key (rotates every Monday 00:00 local time!)
export function getIsoWeekKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay() || 7; // Monday = 1 ... Sunday = 7
  d.setDate(d.getDate() + 4 - day);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function buildWeeklySpec(date = new Date()) {
  const weekKey = getIsoWeekKey(date);
  const seed = hashSeed("STARBLADE_WEEKLY_" + weekKey);
  const rng = mulberry32(seed);

  const weapon = WEAPONS[Math.floor(rng() * WEAPONS.length)];
  const mutPool = [...MUTATORS];
  const mut1 = mutPool.splice(Math.floor(rng() * mutPool.length), 1)[0];
  const mut2 = mutPool.splice(Math.floor(rng() * mutPool.length), 1)[0];
  const layouts = ["twin_pillars", "quad_cover", "furnace", "cross_arena", "boss_pillars"];
  const bossFinal = rng() > 0.5 ? "carrier" : "boss";

  const stages = [
    {
      name: "周常哨站 · I",
      layout: layouts[Math.floor(rng() * 4)],
      entries: [{ type: "rusher", n: 5 }, { type: "shooter", n: 3 }, { type: "bomber", n: 2 }],
    },
    {
      name: "周常封锁 · II",
      layout: layouts[Math.floor(rng() * 4)],
      entries: [{ type: "spread", n: 3 }, { type: "sniper", n: 2 }, { type: "assassin", n: 2 }, { type: "rusher", n: 4 }],
    },
    {
      name: "双影试炼 · 三",
      layout: "boss_pillars",
      boss: true,
      bossName: "双子棱镜刺客",
      entries: [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }],
    },
    {
      name: "重装熔炉 · IV",
      layout: "furnace",
      entries: [{ type: "warden", n: 2 }, { type: "summoner", n: 2 }, { type: "bomber", n: 4 }, { type: "sniper", n: 2 }],
    },
    {
      name: bossFinal === "carrier" ? "天基母舰终战 · V" : "星渊巨像终战 · V",
      layout: "boss_pillars",
      boss: true,
      bossName: bossFinal === "carrier" ? "天基轰炸母舰" : "星渊巨像",
      entries: [{ type: bossFinal, n: 1 }],
    },
  ];

  return {
    weekKey,
    seed,
    seedCode: seed.toString(16).toUpperCase().slice(0, 6),
    weapon,
    mutators: [mut1, mut2],
    stages,
  };
}

const WEEKLY_CSS = `
.sbwk-row{
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  width:100%;margin-top:8px;padding:7px 12px;border-radius:11px;cursor:pointer;
  background:rgba(192,132,252,.09);border:1px solid rgba(192,132,252,.38);color:#eef6ff;
  font-size:12px;transition:border-color .15s,background .15s,transform .12s;
}
.sbwk-row:hover{border-color:#c084fc;background:rgba(192,132,252,.16);transform:translateY(-1px)}
.sbwk-left{display:flex;align-items:center;gap:7px;font-weight:900;color:#d8b4fe;white-space:nowrap}
.sbwk-left .ic{width:14px;height:14px}
.sbwk-mid{font-size:11.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sbwk-best{font-size:11.5px;font-weight:900;color:#f5c451;white-space:nowrap}
.sbwk-hud{
  position:fixed;left:50%;top:116px;transform:translateX(-50%);z-index:16;pointer-events:none;
  display:none;align-items:center;gap:10px;padding:5px 14px;border-radius:999px;
  background:rgba(20,10,32,.92);border:1px solid rgba(192,132,252,.6);
  box-shadow:0 8px 24px rgba(0,0,0,.55),0 0 18px rgba(192,132,252,.24);
  font:900 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#e9d5ff;letter-spacing:.05em;
}
.sbwk-hud.show{display:inline-flex}
`;

export class WeeklyChallenge {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.stageIdx = 0;
    this.spec = buildWeeklySpec();
    this.savedMutators = null;
    this.savedWeaponId = null;
    this.records = this._load();

    this._injectStyles();
    this._mountDom();
    this._hookGame();
  }

  _load(now = new Date()) {
    const curWeek = getIsoWeekKey(now);
    try {
      const raw = localStorage.getItem(WEEKLY_SAVE_KEY);
      if (!raw) return { weekKey: curWeek, bestScore: 0, bestTimeSec: 0, bestCleared: false, archive: [] };
      const p = JSON.parse(raw);
      if (p.weekKey !== curWeek) {
        const archive = Array.isArray(p.archive) ? p.archive : [];
        if (p.bestScore > 0) archive.unshift({ weekKey: p.weekKey, bestScore: p.bestScore, bestCleared: !!p.bestCleared });
        return { weekKey: curWeek, bestScore: 0, bestTimeSec: 0, bestCleared: false, archive: archive.slice(0, 12) };
      }
      return {
        weekKey: curWeek,
        bestScore: p.bestScore || 0,
        bestTimeSec: p.bestTimeSec || 0,
        bestCleared: !!p.bestCleared,
        archive: Array.isArray(p.archive) ? p.archive : [],
      };
    } catch {
      return { weekKey: curWeek, bestScore: 0, bestTimeSec: 0, bestCleared: false, archive: [] };
    }
  }

  _save() {
    try { localStorage.setItem(WEEKLY_SAVE_KEY, JSON.stringify(this.records)); } catch {}
    this._refreshButton();
  }

  _injectStyles() {
    if (document.getElementById("sbwk-style")) return;
    const st = document.createElement("style");
    st.id = "sbwk-style";
    st.textContent = WEEKLY_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    const dailyBtn = document.getElementById("btn-daily");
    if (dailyBtn && !document.getElementById("btn-weekly")) {
      const btn = document.createElement("button");
      btn.id = "btn-weekly";
      btn.type = "button";
      btn.className = "sbwk-row hidden"; // 和每日试炼一起先收起来（用户 2027-01-01）
      btn.addEventListener("click", () => this.start());
      dailyBtn.insertAdjacentElement("afterend", btn);
      this.titleBtn = btn;
      this._refreshButton();
    }

    if (!document.getElementById("sbwk-hud")) {
      const hud = document.createElement("div");
      hud.id = "sbwk-hud";
      hud.className = "sbwk-hud";
      document.body.appendChild(hud);
      this.hudEl = hud;
    }
  }

  _refreshButton() {
    if (!this.titleBtn) return;
    const s = this.spec;
    const bestTxt = this.records.bestScore > 0
      ? `本周最佳 ${this.records.bestScore}${this.records.bestCleared ? " · 通关" : ""}`
      : "本周待挑战";
    this.titleBtn.innerHTML = `
      <span class="sbwk-left">${iconSvg("comet")}<span>每周挑战 ${s.weekKey}</span></span>
      <span class="sbwk-mid">${s.weapon.name} · ${s.mutators.map(m => m.name).join(" + ")} · #${s.seedCode}</span>
      <span class="sbwk-best">${bestTxt}</span>
    `;
  }

  _restorePlayerConfig() {
    if (this.savedMutators) {
      mutatorStore.active = new Set(this.savedMutators);
      this.savedMutators = null;
    }
    if (this.savedWeaponId) {
      this.game.selectWeapon?.(this.savedWeaponId);
      this.savedWeaponId = null;
    }
  }

  _hookGame() {
    if (this.game.__SBWK_HOOKED__) return;
    this.game.__SBWK_HOOKED__ = true;

    const g = this.game;
    let startingSelf = false;
    const rawStart = this.start.bind(this);
    this.start = (date = new Date()) => {
      startingSelf = true;
      try { rawStart(date); } finally { startingSelf = false; }
    };

    if (g.events?.on) {
      g.events.on("start", () => { if (!startingSelf && this.active) this.abort(true); });
      g.events.on("title", () => {
        this.lastEndedWeekly = false;
        if (this.active) this.abort(true);
      });
      g.events.on("step", () => {
        if (this.active && g.mode === "gameover") {
          this._recordBest(false);
          this.abort(false);
          this.lastEndedWeekly = true;
        } else if (this.active && g.mode === "title") {
          this.abort(true);
        } else if (this.active && this.hudEl) {
          this.hudEl.textContent = `每周挑战 ${this.spec.weekKey} · 第 ${this.stageIdx + 1}/${this.spec.stages.length} 关 · 种子 #${this.spec.seedCode}`;
        }
      });
    } else {
      const origStartRun = g.startRun.bind(g);
      g.startRun = (...args) => {
        if (!startingSelf && this.active) this.abort(true);
        return origStartRun(...args);
      };
      const origStep = g._stepPlaying.bind(g);
      g._stepPlaying = realDt => {
        origStep(realDt);
        if (this.active && g.mode === "gameover") {
          this._recordBest(false);
          this.abort(false);
          this.lastEndedWeekly = true;
        } else if (this.active && g.mode === "title") {
          this.abort(true);
        } else if (this.active && this.hudEl) {
          this.hudEl.textContent = `每周挑战 ${this.spec.weekKey} · 第 ${this.stageIdx + 1}/${this.spec.stages.length} 关 · 种子 #${this.spec.seedCode}`;
        }
      };
      const origReturn = g.returnToTitle.bind(g);
      g.returnToTitle = (...args) => {
        this.lastEndedWeekly = false;
        if (this.active) this.abort(true);
        return origReturn(...args);
      };
    }

    const origRestart = g.restartRun?.bind(g);
    if (origRestart) {
      g.restartRun = (...args) => {
        if (this.lastEndedWeekly) {
          this.start();
          return;
        }
        return origRestart(...args);
      };
    }

    const origAdvance = g._advanceWaveOrStage.bind(g);
    g._advanceWaveOrStage = (...args) => {
      if (this.active) {
        this._onStageCleared();
        return;
      }
      return origAdvance(...args);
    };

    const origPick = g.pickUpgrade.bind(g);
    g.pickUpgrade = idx => {
      if (!this.active) return origPick(idx);
      const prevSandbox = g.sandbox;
      g.sandbox = true;
      try { origPick(idx); } finally { g.sandbox = prevSandbox; }
      this._spawnStage(this.stageIdx + 1);
    };
  }

  start(date = new Date()) {
    const g = this.game;
    this.spec = buildWeeklySpec(date);
    this.records = this._load(date);
    window.__STARBLADE_HORDE__?.stop?.(false);
    window.__STARBLADE_BOSSRUSH__?.abort?.();
    window.__STARBLADE_TUTORIAL__?.stop?.(false);

    // Temporarily snapshot player's weapon & mutators so Weekly doesn't overwrite normal loadout!
    if (!this.savedMutators) this.savedMutators = new Set(mutatorStore.active);
    if (!this.savedWeaponId) this.savedWeaponId = g.weapon?.id || "katana";
    mutatorStore.active = new Set(this.spec.mutators.map(m => m.id));

    this.active = true;
    this.lastEndedWeekly = false;
    this.stageIdx = 0;

    g.selectWeapon?.(this.spec.weapon.id);
    g.startRun(false, false, "campaign", this.spec.seed);
    g.sandbox = false;
    g.endless = false;
    this._spawnStage(0);
    this.hudEl?.classList.add("show");
  }

  abort(clearRestartFlag = true) {
    this.active = false;
    if (clearRestartFlag) this.lastEndedWeekly = false;
    this.hudEl?.classList.remove("show");
    this._restorePlayerConfig();
    this._refreshButton();
  }

  _spawnStage(idx) {
    const g = this.game;
    const st = this.spec.stages[idx];
    this.stageIdx = idx;
    g.bullets.length = 0;
    g.mines.length = 0;
    g.hazards.length = 0;
    g.decoys.length = 0;

    // Each weekly stage starts on its own random stream.
    const stageRng = mulberry32(hashSeed(`${this.spec.weekKey}_STAGE_${idx}`));
    withRandom(stageRng, () => {
      const terrain = createStageTerrain(st.layout, g.arenaW, g.arenaH);
      g.pillars = terrain.pillars;
      g.barrels = terrain.barrels;
      g.enemies = spawnWaveEnemies(st.entries, g.arenaW, g.arenaH, g.player, 1 + idx * 0.14, {
        pillars: g.pillars,
        eliteChance: 0.25,
        speedMult: 1.05,
      });
    });

    g.currentBossName = st.bossName || "";
    g.audio?.setBossMode?.(!!st.boss);
    if (st.boss) g.audio?.playBossRoar?.();
    g.showBanner(
      `每周挑战 ${this.spec.weekKey} · #${this.spec.seedCode}`,
      st.name,
      `${this.spec.weapon.name} · 词缀：${this.spec.mutators.map(m => m.name).join(" + ")}`
    );
    g.waveDelay = 0;
  }

  _recordBest(cleared) {
    const g = this.game;
    const score = g._totalScore ? g._totalScore() : g.score || 0;
    let isNewBest = false;
    if (score > this.records.bestScore) {
      this.records.bestScore = score;
      this.records.bestTimeSec = Number((g.runTime || 0).toFixed(1));
      isNewBest = true;
    }
    if (cleared) this.records.bestCleared = true;
    this._save();
    return { score, isNewBest };
  }

  _onStageCleared() {
    const g = this.game;
    g._vacuumAllPickups?.();
    if (this.stageIdx + 1 >= this.spec.stages.length) {
      const { score, isNewBest } = this._recordBest(true);
      const reward = 180;
      g.runShards += reward;
      g.meta?.addShards?.(reward);
      g.ui?.syncMeta?.(g.meta);
      g.audio?.playSynergy?.();
      g.ui?.showToast?.(
        isNewBest ? `每周挑战新纪录! ${score}` : "每周挑战通关!",
        `${this.spec.weekKey} 种子 #${this.spec.seedCode} · 奖励 +${reward} ✦ 星尘`,
        "#c084fc"
      );
      this.abort(false);
      this.lastEndedWeekly = true;
      g.mode = "victory";
      g.audio?.setBossMode?.(false);
      g.audio?.setSlowMo?.(false);
      const sum = g._buildSummary();
      sum.stage = `每周挑战 ${this.spec.weekKey} (5/5)`;
      g.ui.showEnd(true, sum);
      return;
    }

    g.player.hp = Math.min(g.player.maxHp, g.player.hp + 25);
    // Seed upgrade draft deterministically per stage!
    const draftRng = mulberry32(hashSeed(`${this.spec.weekKey}_DRAFT_${this.stageIdx}`));
    withRandom(draftRng, () => {
      g._openUpgradeDraft();
    });
  }
}
