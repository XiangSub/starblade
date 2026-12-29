// 6-Round Dedicated Boss Rush Speedrun Cup (incl. 3rd Apex Boss Orbital Carrier!) with Live Split Timer
import { createStageTerrain, spawnWaveEnemies } from "./enemies.js";
import { unifiedSave } from "./unified-save.js";

const BR_SAVE_KEY = "starblade_boss_rush_v1";

export const BOSS_RUSH_ROUNDS = [
  {
    round: 1,
    name: "双子棱镜刺客",
    sub: "首领连战 1 / 6",
    desc: "极光幻影与绯红狙影联手突袭",
    layout: "boss_pillars",
    bossName: "双子棱镜刺客",
    scale: 0.92,
    entries: [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }],
  },
  {
    round: 2,
    name: "重装光束军团",
    sub: "首领连战 2 / 6",
    desc: "3 名精英光束骑士 + 2 名轨道狙击手交叉火力阵",
    layout: "quad_cover",
    bossName: "光束裁决军团",
    scale: 1.05,
    elites: true,
    entries: [{ type: "warden", n: 3 }, { type: "sniper", n: 2 }],
  },
  {
    round: 3,
    name: "星渊巨像",
    sub: "首领连战 3 / 6",
    desc: "三阶段终极兵器正面硬刚！",
    layout: "boss_pillars",
    bossName: "星渊巨像",
    scale: 0.95,
    entries: [{ type: "boss", n: 1 }],
  },
  {
    round: 4,
    name: "天基轰炸母舰",
    sub: "首领连战 4 / 6",
    desc: "全新 3 号无畏母舰！轨道地毯轰炸 + 双联宽翼光束 + 蜂群机库弹射！",
    layout: "quad_cover",
    bossName: "天基轰炸母舰",
    scale: 1.0,
    entries: [{ type: "carrier", n: 1 }],
  },
  {
    round: 5,
    name: "超载双影与蜂巢母体",
    sub: "首领连战 5 / 6",
    desc: "强化双子刺客 + 双蜂巢召唤体高压围剿",
    layout: "furnace",
    bossName: "超载双子",
    scale: 1.15,
    entries: [{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }, { type: "summoner", n: 2 }],
  },
  {
    round: 6,
    name: "终焉三王",
    sub: "首领连战 6 / 6 · 终局",
    desc: "星渊巨像 + 天基轰炸母舰 + 双子刺客同时降临！全通斩获 +350 星尘！",
    layout: "boss_pillars",
    bossName: "终焉三王",
    scale: 0.92,
    entries: [{ type: "boss", n: 1 }, { type: "carrier", n: 1 }, { type: "twin_a", n: 1 }],
  },
];

export function formatSplit(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms).padStart(2, "0")}`;
}

export class BossRushController {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.roundIdx = 0;
    this.elapsed = 0;
    this.clearDelay = 0;
    this.records = this._load();
    this._mountTimerBadge();
  }

  _load() {
    try {
      const p = unifiedSave.readSection("bossRush");
      if (!p) return { clears: 0, bestSec: 0, bestByWeapon: {}, history: [] };
      return {
        clears: p.clears || 0,
        bestSec: p.bestSec || 0,
        bestByWeapon: p.bestByWeapon || {},
        history: Array.isArray(p.history) ? p.history : [],
      };
    } catch {
      return { clears: 0, bestSec: 0, bestByWeapon: {}, history: [] };
    }
  }

  _save() {
    const res = unifiedSave.writeSection("bossRush", this.records, { source: "bossRush" });
    if (!res.ok) { try { localStorage.setItem(BR_SAVE_KEY, JSON.stringify(this.records)); } catch {} }
  }

  _mountTimerBadge() {
    if (document.getElementById("sbx-br-hud")) return;
    const el = document.createElement("div");
    el.id = "sbx-br-hud";
    el.style.cssText = `
      position:fixed;left:50%;top:116px;transform:translateX(-50%);z-index:16;pointer-events:none;
      display:none;align-items:center;gap:10px;padding:5px 14px;border-radius:999px;
      background:rgba(16,10,24,.9);border:1px solid rgba(245,196,81,.55);
      box-shadow:0 8px 24px rgba(0,0,0,.5),0 0 18px rgba(245,196,81,.22);
      font:900 12.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#f5c451;letter-spacing:.06em;
    `;
    document.body.appendChild(el);
    this.hudEl = el;
  }

  start() {
    const g = this.game;
    this.active = true;
    this.roundIdx = 0;
    this.elapsed = 0;
    this.clearDelay = 0;

    g.startRun(false, false, "bossRush");
    g.sandbox = false;
    g.endless = false;
    g.player.energy = 100;
    g.player.maxHp += 35;
    g.player.hp = g.player.maxHp;
    this._spawnRound(0);
    if (this.hudEl) this.hudEl.style.display = "inline-flex";
    this.update(0);
  }

  abort() {
    this.active = false;
    if (this.hudEl) this.hudEl.style.display = "none";
  }

  _spawnRound(idx) {
    const g = this.game;
    const rd = BOSS_RUSH_ROUNDS[idx];
    this.roundIdx = idx;
    this.clearDelay = 0;
    g.bullets.length = 0;
    g.mines.length = 0;
    g.hazards.length = 0;
    g.decoys.length = 0;
    const terrain = createStageTerrain(rd.layout, g.arenaW, g.arenaH);
    g.pillars = terrain.pillars;
    g.barrels = terrain.barrels;
    g.currentBossName = rd.bossName;
    g.audio.setBossMode(true);
    g.audio.playBossRoar();
    g.showBanner(rd.sub, rd.name, rd.desc);
    g.enemies = spawnWaveEnemies(rd.entries, g.arenaW, g.arenaH, g.player, rd.scale * (g.difficulty?.hpMult || 1), {
      pillars: g.pillars,
      eliteChance: rd.elites ? 1.0 : 0,
      speedMult: g.difficulty?.speedMult || 1,
    });
    g.waveIdx = idx;
    g._waveReady();
    g.waveDelay = 0;
  }

  // Intercept wave/stage clear when Boss Rush is active
  onStageClearOverride() {
    if (!this.active) return false;
    const g = this.game;
    g.events.emit("clear", { stage: this.roundIdx, bossRush: true });
    g._vacuumAllPickups?.();
    if (this.roundIdx + 1 >= BOSS_RUSH_ROUNDS.length) {
      // CHAMPION VICTORY!!
      this.active = false;
      if (this.hudEl) this.hudEl.style.display = "none";
      const totalSec = this.elapsed;
      const wId = g.weapon?.id || "katana";
      const isPb = !this.records.bestSec || totalSec < this.records.bestSec;
      this.records.clears++;
      if (isPb) this.records.bestSec = Number(totalSec.toFixed(2));
      if (!this.records.bestByWeapon[wId] || totalSec < this.records.bestByWeapon[wId]) {
        this.records.bestByWeapon[wId] = Number(totalSec.toFixed(2));
      }
      this.records.history.unshift({
        sec: Number(totalSec.toFixed(2)),
        weapon: g.weapon?.name || "星光太刀",
        diff: g.difficulty?.short || "标准",
        date: new Date().toLocaleDateString(),
      });
      this.records.history = this.records.history.slice(0, 8);
      this._save();

      const jackpot = Math.round(350 * (g.difficulty?.shardMult || 1));
      g.runShards += jackpot;
      g.meta?.addShards?.(jackpot);
      g.audio?.playSynergy?.();
      g.ui?.showToast?.(
        isPb ? "首领连战新纪录达成!" : "首领连战全通制霸!",
        `用时 ${formatSplit(totalSec)} · 斩获 +${jackpot} ✦ 星尘大奖!`,
        "#f5c451"
      );
      g.mode = "victory";
      g.audio.setBossMode(false);
      g.audio.setSlowMo(false);
      const sum = g._buildSummary();
      sum.stage = `首领连战 ${BOSS_RUSH_ROUNDS.length}/${BOSS_RUSH_ROUNDS.length} (${formatSplit(totalSec)})`;
      g.ui.showEnd(true, sum);
      return true;
    }

    // Heal 35 HP & open Upgrade Draft before next Boss!
    if (!g.difficulty?.oneHit) {
      g.player.hp = Math.min(g.player.maxHp, g.player.hp + 35);
    }
    g.player.energy = Math.min(100, g.player.energy + 45);
    g._openUpgradeDraft();
    return true;
  }

  onAfterUpgradePick() {
    if (!this.active) return false;
    this._spawnRound(this.roundIdx + 1);
    return true;
  }

  update(realDt) {
    if (!this.active) return;
    const g = this.game;
    if (g.mode === "title" || g.mode === "gameover") {
      this.abort();
      return;
    }
    if (g.mode === "playing") {
      this.elapsed += realDt;
    }
    if (this.hudEl) {
      const pbTxt = this.records.bestSec ? ` · 最佳 ${formatSplit(this.records.bestSec)}` : "";
      this.hudEl.textContent = `首领连战 ${this.roundIdx + 1}/${BOSS_RUSH_ROUNDS.length} · ${formatSplit(this.elapsed)}${pbTxt}`;
    }
  }
}
