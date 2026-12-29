import { random } from "./rng.js";
// NON-STOP HORDE CARNAGE MODE — The Battle Literally NEVER Stops!
// Continuous warp-portal enemy spawns, escalating Threat Level, live 45s Boss Invasions (Twins / Carrier / Astra Core),
// and Non-Blocking Mid-Fight [1][2][3] Quick Level-Up Strip so action NEVER pauses!

import { createStageTerrain, createEnemy } from "./enemies.js";
import { rollUpgrades, checkNewSynergies, applyTrialUpgrade, isTrialMode } from "./upgrades.js";

const CARNAGE_SAVE_KEY = "starblade_carnage_v1";

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export class HordeCarnageMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.elapsed = 0;
    this.kills = 0;
    this.xp = 0;
    this.xpNeed = 8;
    this.level = 1;
    this.threatLv = 1;
    this.spawnAcc = 0;
    this.barrelAcc = 0;
    this.eventAcc = 24;
    this.bossAcc = 38;
    this.bossCycle = 0;
    this.pendingChoices = null;
    this.records = this._load();
    this._mountDom();
    this._bindKeys();
  }

  _load() {
    try {
      const raw = localStorage.getItem(CARNAGE_SAVE_KEY);
      if (!raw) return { bestSec: 0, bestKills: 0, runs: 0 };
      const p = JSON.parse(raw);
      return { bestSec: p.bestSec || 0, bestKills: p.bestKills || 0, runs: p.runs || 0 };
    } catch {
      return { bestSec: 0, bestKills: 0, runs: 0 };
    }
  }

  _save() {
    try { localStorage.setItem(CARNAGE_SAVE_KEY, JSON.stringify(this.records)); } catch {}
  }

  _mountDom() {
    if (!document.getElementById("sbx-carnage-hud")) {
      const hud = document.createElement("div");
      hud.id = "sbx-carnage-hud";
      hud.style.cssText = `
        position:fixed;left:50%;top:116px;transform:translateX(-50%);z-index:16;pointer-events:none;
        display:none;align-items:center;gap:12px;padding:6px 16px;border-radius:999px;
        background:rgba(24,8,18,.92);border:1px solid rgba(255,59,107,.58);
        box-shadow:0 8px 26px rgba(0,0,0,.55),0 0 22px rgba(255,59,107,.24);
        font:900 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#fff;letter-spacing:.05em;
      `;
      document.body.appendChild(hud);
      this.hudEl = hud;
    }

    if (!document.getElementById("sbx-quick-draft")) {
      const bar = document.createElement("div");
      bar.id = "sbx-quick-draft";
      bar.style.cssText = `
        position:fixed;left:50%;bottom:112px;transform:translateX(-50%);z-index:25;
        display:none;align-items:center;gap:8px;padding:8px 12px;border-radius:16px;
        background:rgba(9,15,28,.94);border:1.5px solid rgba(245,196,81,.68);backdrop-filter:blur(10px);
        box-shadow:0 16px 40px rgba(0,0,0,.7),0 0 28px rgba(245,196,81,.26);
        font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
      `;
      document.body.appendChild(bar);
      this.quickBar = bar;
    }
  }

  _bindKeys() {
    window.addEventListener("keydown", e => {
      if (!this.active || !this.pendingChoices || this.game.mode !== "playing") return;
      if (e.code === "Digit1") this.pickQuick(0);
      else if (e.code === "Digit2") this.pickQuick(1);
      else if (e.code === "Digit3") this.pickQuick(2);
    });
  }

  start() {
    const g = this.game;
    this.active = true;
    this.elapsed = 0;
    this.kills = 0;
    this.xp = 0;
    this.xpNeed = 7;
    this.level = 1;
    this.threatLv = 1;
    this.spawnAcc = 0;
    this.barrelAcc = 10;
    this.eventAcc = 22;
    this.bossAcc = 38;
    this.bossCycle = 0;
    this.pendingChoices = null;

    g.startRun(false, false, "horde");
    g.sandbox = false;
    g.endless = false;
    g.waveDelay = 0;
    g.enemies = [];
    const terrain = createStageTerrain("quad_cover", g.arenaW, g.arenaH);
    g.pillars = terrain.pillars;
    g.barrels = terrain.barrels;
    g.player.energy = 100;
    g.player.maxHp += 40;
    g.player.hp = g.player.maxHp;
    g.audio.setBossMode(false);
    g.showBanner("无尽模式", "永动狂潮 · 无限连杀", "零停顿刷怪 · 击杀积攒能量按 [1/2/3] 战斗中瞬选强化 · 每 45 秒首领空降！");

    // Initial wave of 8 enemies immediately!
    for (let i = 0; i < 8; i++) this._warpSpawnOne();
    g._waveReady();
    if (this.hudEl) this.hudEl.style.display = "inline-flex";
    if (this.quickBar) this.quickBar.style.display = "none";
  }

  stop(recordPb = false) {
    if (recordPb && this.active) {
      this.records.runs++;
      if (this.elapsed > this.records.bestSec) this.records.bestSec = Math.round(this.elapsed);
      if (this.kills > this.records.bestKills) this.records.bestKills = this.kills;
      this._save();
    }
    this.active = false;
    this.pendingChoices = null;
    if (this.hudEl) this.hudEl.style.display = "none";
    if (this.quickBar) this.quickBar.style.display = "none";
  }

  _warpSpawnOne(forcedType = null) {
    const g = this.game;
    const p = g.player;
    const pool = this.threatLv < 2
      ? ["rusher", "rusher", "shooter", "bomber", "spread"]
      : this.threatLv < 4
      ? ["rusher", "shooter", "spread", "bomber", "assassin", "sniper"]
      : ["rusher", "spread", "bomber", "assassin", "sniper", "summoner", "warden"];
    const type = forcedType || pool[Math.floor(random() * pool.length)];

    let x = g.arenaW * 0.5, y = g.arenaH * 0.25;
    if (!forcedType || (forcedType !== "boss" && forcedType !== "carrier")) {
      for (let tries = 0; tries < 22; tries++) {
        const edge = Math.floor(random() * 4);
        if (edge === 0) { x = 80 + random() * (g.arenaW - 160); y = 75; }
        else if (edge === 1) { x = 80 + random() * (g.arenaW - 160); y = g.arenaH - 75; }
        else if (edge === 2) { x = 75; y = 80 + random() * (g.arenaH - 160); }
        else { x = g.arenaW - 75; y = 80 + random() * (g.arenaH - 160); }
        if (Math.hypot(x - p.x, y - p.y) > 250) break;
      }
    }

    const scale = (0.9 + this.threatLv * 0.16) * (g.difficulty?.hpMult || 1);
    const elite = !forcedType && random() < Math.min(0.45, 0.12 + this.threatLv * 0.05);
    const e = createEnemy(type, x, y, scale, { elite, speedMult: (g.difficulty?.speedMult || 1) * (1 + this.threatLv * 0.03) });
    g.enemies.push(e);
    g.vfx.addRing(x, y, e.isBoss ? 180 : 65, e.color, e.isBoss ? 8 : 4, 0.34);
    g.vfx.spawnSparks(x, y, e.isBoss ? 24 : 8, e.color);
    return e;
  }

  _spawnBossInvasion() {
    const g = this.game;
    const kind = this.bossCycle % 3;
    this.bossCycle++;
    g.audio.setBossMode(true);
    g.audio.playBossRoar();
    g.vfx.addFlash("#ff3b6b", 0.34, 0.2);

    if (kind === 0) {
      this._warpSpawnOne("carrier");
      g.currentBossName = "天基轰炸母舰";
      g.showBanner("首领来袭", "天基轰炸母舰空降!", "躲避地毯轨道轰炸 · 弹反金球破防!");
    } else if (kind === 1) {
      this._warpSpawnOne("twin_a");
      this._warpSpawnOne("twin_b");
      g.currentBossName = "双子棱镜刺客";
      g.showBanner("首领来袭", "双子棱镜刺客突袭!", "永动战场双王降临!");
    } else {
      this._warpSpawnOne("boss");
      g.currentBossName = "星渊巨像";
      g.showBanner("首领来袭", "星渊巨像降临!", "击碎巨像斩获海量星尘与升级!");
    }
  }

  onKill(e) {
    if (!this.active) return;
    this.kills++;
    this.xp += e?.isBoss ? 6 : e?.elite ? 2.5 : 1;
    if (this.xp >= this.xpNeed && !this.pendingChoices) {
      this.xp -= this.xpNeed;
      this.level++;
      this.xpNeed = Math.round(7 + this.level * 2.4);
      this._showQuickChoices();
    }
  }

  _showQuickChoices() {
    const g = this.game;
    if (!isTrialMode(g)) return;
    const luck = g.meta?.getTalentRank?.("luck") || 0;
    const cards = rollUpgrades(g.player, 3, [], luck, g);
    if (!cards.length) return;
    this.pendingChoices = cards;
    if (!this.quickBar) return;
    this.quickBar.innerHTML = `
      <span style="font-size:11px;font-weight:900;color:#f5c451;white-space:nowrap">${this.level} 级 瞬选：</span>
      ${cards.map((u, i) => `
        <button type="button" data-qpick="${i}" style="
          border:1px solid ${u.synergyHint ? "#f5c451" : "rgba(56,242,255,.4)"};border-radius:10px;padding:6px 10px;
          background:rgba(255,255,255,.06);color:#fff;cursor:pointer;text-align:left;font-size:11.5px;
        ">
          <b style="color:#f5c451">[${i + 1}]</b> <b>${u.name}</b>
          <span style="display:block;font-size:10px;color:${u.synergyHint ? "#fde047" : "#94a3b8"}">${u.synergyHint ? `✦共鸣:${u.synergyHint}` : u.tag}</span>
        </button>
      `).join("")}
    `;
    this.quickBar.querySelectorAll("[data-qpick]").forEach(btn => {
      btn.addEventListener("click", () => this.pickQuick(Number(btn.dataset.qpick)));
    });
    this.quickBar.style.display = "flex";
    g.audio?.playUpgradePick?.();
  }

  pickQuick(idx) {
    if (!this.pendingChoices) return;
    const up = this.pendingChoices[idx];
    if (!up) return;
    const g = this.game;
    const p = g.player;
    this.pendingChoices = null;
    if (this.quickBar) this.quickBar.style.display = "none";

    applyTrialUpgrade(p, up);
    p.pickedCounts[up.id] = (p.pickedCounts[up.id] || 0) + 1;
    const existing = p.relics.find(r => r.id === up.id);
    if (existing) existing.rank = p.pickedCounts[up.id];
    else p.relics.push({ id: up.id, name: up.name, icon: up.icon, rank: 1 });

    const newSyns = checkNewSynergies(p, g);
    if (newSyns.length > 0) {
      g.audio.playSynergy();
      g.meta?.unlockAchievement?.("synergy_1");
      for (const syn of newSyns) {
        g.vfx.addFlash("#f5c451", 0.34, 0.2);
        g.ui?.showToast?.(`✦ 传奇共鸣觉醒：${syn.name}`, syn.desc, syn.color);
      }
    } else {
      g.audio.playUpgradePick();
    }
    if (!g.difficulty?.oneHit) p.hp = Math.min(p.maxHp, p.hp + 12);
    g.ui?.syncRelics?.(p.relics, Array.from(p.synergies));
    g.events.emit("pick", { card: up, handled: true });
    g.vfx.addRing(p.x, p.y, 160, "#f5c451", 6, 0.36);
    g.vfx.addText(p.x, p.y - 54, `${up.name}!`, "#f5c451", 21, -50, 0.9);
  }

  update(realDt) {
    if (!this.active) return;
    const g = this.game;
    if (g.mode === "title" || g.mode === "gameover") {
      this.stop(true);
      return;
    }
    if (g.mode !== "playing") return;

    // Suppress normal wave-clear pauses forever!
    g.waveDelay = 0;

    this.elapsed += realDt;
    this.threatLv = 1 + Math.floor(this.elapsed / 18);

    // Maintain continuous intense battlefield density (never empty!)
    const targetDensity = Math.min(18, 7 + this.threatLv * 2);
    this.spawnAcc -= realDt;
    if (g.enemies.length < targetDensity && this.spawnAcc <= 0) {
      const burst = g.enemies.length < 4 ? 3 : 1;
      for (let k = 0; k < burst; k++) this._warpSpawnOne();
      this.spawnAcc = Math.max(0.45, 1.55 - this.threatLv * 0.12);
    }

    // Drop fresh explosive barrels every 12s if below 4!
    this.barrelAcc -= realDt;
    if (this.barrelAcc <= 0) {
      this.barrelAcc = 12;
      if (g.barrels.length < 4) {
        const bx = 180 + random() * (g.arenaW - 360);
        const by = 140 + random() * (g.arenaH - 280);
        g.barrels.push({ id: random().toString(36).slice(2), x: bx, y: by, r: 19, hp: 20, maxHp: 20, hitFlash: 0 });
        g.vfx.addRing(bx, by, 55, "#ff5c33", 4, 0.3);
      }
    }

    // Dynamic Battlefield Surge Events every 26s so the fight NEVER gets stale!
    this.eventAcc -= realDt;
    if (this.eventAcc <= 0) {
      this.eventAcc = 26;
      const roll = Math.floor(random() * 3);
      if (roll === 0) {
        // Barrel Air-Drop Ring!
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + random() * 0.4;
          const bx = Math.max(120, Math.min(g.arenaW - 120, g.player.x + Math.cos(a) * 230));
          const by = Math.max(120, Math.min(g.arenaH - 120, g.player.y + Math.sin(a) * 210));
          g.barrels.push({ id: random().toString(36).slice(2), x: bx, y: by, r: 19, hp: 20, maxHp: 20, hitFlash: 0 });
          g.vfx.addRing(bx, by, 72, "#ff5c33", 5, 0.34);
        }
        g.vfx.addText(g.player.x, g.player.y - 64, "爆桶空投支援!", "#ff5c33", 24, -42, 1.1);
      } else if (roll === 1) {
        // Instant Overdrive Energy Surge!
        g.player.energy = 100;
        g.player.dashes = g.player.maxDashes;
        g.vfx.addRing(g.player.x, g.player.y, 200, "#f5c451", 8, 0.42);
        g.vfx.addText(g.player.x, g.player.y - 64, "星核瞬满超频!", "#f5c451", 24, -42, 1.1);
        g.audio.playSynergy();
      } else {
        // Orbital Ally Bombardment on nearest 5 enemies!
        const targets = g.enemies.filter(e => e.hp > 0).slice(0, 5);
        for (const t of targets) {
          g.vfx.addBeam(t.x, Math.max(10, t.y - 420), t.x, t.y, "#38f2ff", 28, 0.28);
          g.vfx.addRing(t.x, t.y, 96, "#38f2ff", 5, 0.32);
          g.damageEnemy(t, Math.round(95 * g.player.dmgMult), true, 0, 0, true);
        }
        g.audio.playLaser();
        g.vfx.addText(g.player.x, g.player.y - 64, "轨道友军炮火覆盖!", "#38f2ff", 24, -42, 1.1);
      }
    }

    // Boss Invasion every 45 seconds!
    const hasBoss = g.enemies.some(e => e.isBoss);
    if (!hasBoss) {
      g.audio.setBossMode(false);
      this.bossAcc -= realDt;
      if (this.bossAcc <= 0) {
        this.bossAcc = 45;
        this._spawnBossInvasion();
      }
    }

    if (this.hudEl) {
      const xpPct = Math.min(100, Math.round((this.xp / this.xpNeed) * 100));
      const bossCd = hasBoss ? "! 首领激战中" : `首领倒计时 ${Math.ceil(this.bossAcc)} 秒`;
      this.hudEl.innerHTML = `<span style="color:#ff3b6b">永动狂潮</span><span>${formatTime(this.elapsed)}</span><span>${this.kills} 斩</span><span style="color:#f5c451">威胁 ${this.threatLv} 级</span><span style="color:#38f2ff">升级 ${xpPct}%</span><span style="color:#c084fc">${bossCd}</span>`;
    }
  }
}
