// V0096 HUD 界面同步、方向威胁提示、三选一草稿与结算汇总（从 src/game.js 拆分）
import { duelPortraitPath, getDuelOpponent } from "../portraits.js";
import { unit } from "../registry.js";
import { STAGES } from "../enemies.js";
import { rollUpgrades, checkNewSynergies, applyTrialUpgrade, isTrialMode } from "../upgrades.js";
import { STYLE_TIERS } from "./player.js";

export const hudSyncMethods = {
  _openUpgradeDraft(excludeIds = []) {
    if (!isTrialMode(this)) return false;
    this._clearInputs();
    this.mode = "upgrade";
    this.audio.setSlowMo(true);
    const luck = this.meta.getTalentRank("luck");
    this.currentDraft = rollUpgrades(this.player, 3, excludeIds, luck, this);
    if (this.currentDraft.length < 3) {
      const supplies = [
        { id: "power", name: "刃芯调校", icon: "blade", stat: "伤害倍率 +0.1",
          desc: "提升本局后续攻击伤害。", apply: p => { p.dmgMult += 0.1; } },
        { id: "charge", name: "高能补给", icon: "nova", stat: "星核与冲刺回满",
          desc: "下场战斗可立即释放星核爆发。", apply: p => { p.energy = 100; p.dashes = p.maxDashes; } },
        { id: "speed", name: "脉冲加速", icon: "rapid", stat: "攻速倍率 +0.08",
          desc: "缩短本局武器攻击间隔。", apply: p => { p.atkSpeedMult += 0.08; } },
      ];
      for (const item of supplies.slice(0, 3 - this.currentDraft.length)) {
        this.currentDraft.push({ ...item, supply: true, tag: "补给" });
      }
    }
    this.ui.showUpgradeDraft(this.currentDraft, idx => this.pickUpgrade(idx), {
      rerollsLeft: this.rerollsLeft,
      onReroll: () => this.rerollDraft(),
    });
  },

  rerollDraft() {
    if (this.mode !== "upgrade" || this.rerollsLeft <= 0) return;
    this.rerollsLeft--;
    this.audio.playDash(false);
    const prevIds = this.currentDraft.map(c => c.id);
    this._openUpgradeDraft(prevIds);
  },

  pickUpgrade(idx) {
    if (!isTrialMode(this)) return false;
    const up = this.currentDraft[idx];
    if (!up) return;
    applyTrialUpgrade(this.player, up);
    if (!up.supply) {
      this.player.pickedCounts[up.id] = (this.player.pickedCounts[up.id] || 0) + 1;
      const existing = this.player.relics.find(r => r.id === up.id);
      if (existing) existing.rank = this.player.pickedCounts[up.id];
      else this.player.relics.push({ id: up.id, name: up.name, icon: up.icon, rank: 1 });
    }

    const newSyns = checkNewSynergies(this.player, this);
    if (newSyns.length > 0) {
      this.audio.playSynergy();
      this.meta.unlockAchievement("synergy_1");
      for (const syn of newSyns) {
        this.vfx.addFlash("#f5c451", 0.36, 0.22);
        this.vfx.addRing(this.player.x, this.player.y, 260, syn.color, 9, 0.55);
        this.ui.showToast?.(`✦ 传奇共鸣觉醒：${syn.name}`, syn.desc, syn.color);
      }
    } else {
      this.audio.playUpgradePick();
    }

    this.audio.setSlowMo(false);
    this.ui.hideUpgradeDraft();
    this.ui.syncRelics(this.player.relics, Array.from(this.player.synergies));
    this.mode = "playing";
    this.vfx.addRing(this.player.x, this.player.y, 175, "#f5c451", 6, 0.42);
    this.vfx.addText(this.player.x, this.player.y - 62, `✦ ${up.name}`, "#f5c451", 22, -48, 1.0);

    if (this.events.emit("pick", { card: up, handled: false }).handled) return;
    if (!this.sandbox) {
      if (this.endless) {
        this.stageIdx++;
        this._beginEndlessStage();
      } else {
        this._beginStage(this.stageIdx + 1);
      }
    }
  },

  _totalScore() {
    const raw = this.score + this.stats.parries * 250 + this.stats.perfectDodges * 180;
    return Math.round((raw + (this.mode === "victory" ? 4500 : 0)) * this.difficulty.scoreMult);
  },

  _buildSummary() {
    const score = this._totalScore();
    const grade = score >= 26000 ? "SSS" : score >= 18000 ? "SS" : score >= 12000 ? "S" : score >= 7000 ? "A" : score >= 3500 ? "B" : "C";
    const stages = this._stageList();
    return {
      grade,
      score,
      stage: this.endless ? `无尽 ${this.stageIdx - STAGES.length + 1}` : this.retroV1 ? `怀旧 1.0 · 第 ${this.stageIdx + 1}/${stages.length} 关` : `第 ${this.stageIdx + 1}/${stages.length} 关`,
      kills: this.stats.kills,
      maxCombo: this.stats.maxCombo,
      parries: this.stats.parries,
      perfectDodges: this.stats.perfectDodges,
      shards: this.runShards,
      weaponName: this.weapon.name,
      diffName: this.difficulty.name,
      synergiesCount: this.player.synergies.size,
      time: `${Math.floor(this.runTime / 60)}:${String(Math.floor(this.runTime % 60)).padStart(2, "0")}`,
    };
  },

  _syncHud() {
    const p = this.player;
    const inWorld = !!this.world?.active;
    const allAlertBosses = this.enemies.filter(e => e.isBoss && (!e.post || e.alert) && (!inWorld || Math.hypot(e.x - p.x, e.y - p.y) <= 920));
    // 首领叫来的帮手排在后面，不抢血条和对决画面
    allAlertBosses.sort((a, b) => !!a.caller - !!b.caller || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const bosses = inWorld && allAlertBosses.length > 0 ? [allAlertBosses[0]] : allAlertBosses;
    let bossHud = null;
    if (bosses.length > 0) {
      const primary = bosses[0];
      const totalHp = bosses.reduce((s, b) => s + Math.max(0, b.hp), 0);
      const totalMax = bosses.reduce((s, b) => s + b.maxHp, 0) || 1;
      const cap = inWorld ? totalMax : (this.bossCapacity = Math.max(this.bossCapacity, totalMax));
      const maxPhase = bosses.reduce((m, b) => Math.max(m, b.phase || 1), 1);
      const anyStagger = bosses.some(b => b.staggerTimer > 0);
      let portrait = "assets/portraits/boss-astra.png", bossTag = "终极首领", oppKey = "boss", oppId = "astra";
      if (primary?.isLord || String(primary?.type || "").startsWith("lord_")) {
        oppKey = "lord"; oppId = primary.type; portrait = duelPortraitPath("lord", primary.type); bossTag = "区域首领";
      } else if (bosses.some(b => b.isTwinBoss)) {
        oppKey = "boss"; oppId = "twins"; portrait = duelPortraitPath("boss", "twins"); bossTag = "双子首领";
      } else if (bosses.some(b => b.isCarrier)) {
        oppKey = "boss"; oppId = "carrier"; portrait = duelPortraitPath("boss", "carrier"); bossTag = "重装舰母";
      }
      const resolvedName = inWorld
        ? (primary?.name || unit(primary?.type)?.name || this.currentBossName || "区域首领")
        : (this.currentBossName || primary?.name || "星渊巨像");
      bossHud = {
        name: resolvedName,
        hpFrac: Math.max(0, Math.min(1, totalHp / cap)),
        phase: maxPhase,
        isTwins: bosses.some(b => b.isTwinBoss),
        isCarrier: bosses.some(b => b.isCarrier),
        staggered: anyStagger,
        portrait, tag: bossTag,
      };
      // V0090：首领战首次亮血条时显示双方立绘与名牌（有弹窗打开时不劫持界面）
      const modalOpen = !!(this.world?.isModalOpen?.() || document.querySelector(".overlay:not(.hidden)"));
      if (portrait !== this._lastDuelBossKey && !modalOpen && !primary.caller) {
        this._lastDuelBossKey = portrait;
        const zoneName = inWorld ? (this.world?.map?.info?.(this.world?.zone)?.name || this.world?.map?.name) : null;
        const opp = getDuelOpponent(oppKey, oppId, {
          venue: zoneName ? `${zoneName} · 首领战` : "深空竞技场 · 首领战",
        });
        this.duelIntro?.showBoss(opp, { venue: opp.venue });
      }
    } else {
      this._lastDuelBossKey = "";
    }

    const tier = STYLE_TIERS[this._gradeIndex()];
    const popped = tier.grade !== this.lastGrade && this.stylePoints > 0;
    this.lastGrade = tier.grade;
    const horde = typeof window !== "undefined" ? window.__STARBLADE_HORDE__ : null;
    const bossRush = typeof window !== "undefined" ? window.__STARBLADE_BOSSRUSH__ : null;
    const stages = this._stageList();
    const curStage = stages[this.stageIdx] || stages[0];
    const stageText = horde?.active
      ? `永动狂潮 · ${horde.threatLv} 级`
      : bossRush?.active
      ? `首领连战`
      : this.trial ? "每日试炼 · " + Math.ceil(90 - this.runTime) + " 秒" : this.sandbox
      ? `靶场 · ${this.weapon.name}`
      : this.endless
      ? `无尽 ${this.stageIdx - STAGES.length + 1}`
      : this.retroV1
      ? `怀旧 1.0 · 第 ${this.stageIdx + 1} / ${stages.length} 关`
      : `第 ${this.stageIdx + 1} / ${stages.length} 关`;
    const waveText = horde?.active
      ? `${horde.kills} 斩`
      : bossRush?.active
      ? `第 ${bossRush.roundIdx + 1} / 6 轮`
      : this.trial ? "第 " + (this.waveIdx + 1) + " 波" : this.sandbox
      ? `${this.enemies.length} 敌`
      : this.endless
      ? `剩余 ${this.enemies.length}`
      : curStage.boss
      ? "首领战"
      : `第 ${this.waveIdx + 1}/${curStage.waves.length} 波`;

    this.ui.updateHud({
      stageText: this.world?.place ?? stageText, waveText: this.world?.goal ?? waveText,
      contract: this.contract, stats: this.stats, charged: p.riposte > 0,
      hp: this.world?.down > 0 ? 0 : p.hp, maxHp: p.maxHp,
      energy: p.energy,
      shieldReady: p.mods.aegis > 0 && p.shieldReady && !this.difficulty.oneHit,
      revivesLeft: p.revivesLeft,
      shards: this.meta.data.shards,
      runShards: this.runShards,
      diffName: this.difficulty.short,
      weaponName: this.weapon.name,
      weaponIcon: this.weapon.icon,
      grade: tier.grade, gradePop: popped,
      combo: this.combo, comboFrac: Math.max(0, this.comboTimer / (4.2 * (p.mods.comboFrenzy > 0 ? 1.4 : 1))),
      score: this._totalScore(), streak: this.streak,
      parryCdFrac: p.parryCd / 0.54,
      dashCharges: p.dashes, maxDashes: p.maxDashes,
      dashCdFrac: p.dashes < p.maxDashes ? 1 - p.dashRecharge / (1.15 * p.dashCdMult) : 0,
      ultReady: p.energy >= 100,
      playerHurt: p.hitFlash > 0,
      slashActive: p.slashSwingTimer > 0,
      parryActive: p.parryActive > 0,
      boss: bossHud,
    });
  },

  // V0078：扫描屏幕外的危险前摇/弹幕，按左右与距离播放方向提示（带冷却，避免刷屏）
  _updateDirectionalThreats() {
    if (this.mode !== "playing" || !this.audio?.playDirectionalDanger) return;
    const now = this.time, vw = this.viewW || 1280, vh = this.viewH || 720, cx = this.camX, cy = this.camY, sc = this.camScale || 1;
    this._threatCooldown ||= new Map();
    const dangerStates = new Set(["windup", "cast", "chargeWindup", "slamWindup", "snipe_aim", "aim", "summon_windup", "telegraph", "arming"]);
    for (const e of this.enemies) {
      if (!e || e.hp <= 0 || !dangerStates.has(e.state)) continue;
      const sx = (e.x - cx) * sc, sy = (e.y - cy) * sc;
      if (Math.abs(sx) <= vw * 0.5 + 18 && Math.abs(sy) <= vh * 0.5 + 18) continue;
      const key = `w:${e.type}:${Math.round(e.x / 90)}:${Math.round(e.y / 90)}`;
      if ((this._threatCooldown.get(key) || 0) > now) continue;
      this._threatCooldown.set(key, now + 1.15);
      if (this._threatCooldown.size > 80) this._threatCooldown.clear();
      this.audio.playDirectionalDanger(e.isBoss ? "boss" : "warning", e.x, e.y, { source: e.type, boss: !!e.isBoss });
    }
    let bulletPos = null;
    for (const b of this.bullets) {
      if (b.friendly) continue;
      const sx = (b.x - cx) * sc, sy = (b.y - cy) * sc;
      if (Math.abs(sx) > vw * 0.5 + 12 || Math.abs(sy) > vh * 0.5 + 12) { bulletPos = b; break; }
    }
    if (bulletPos && (this._threatCooldown.get("bullet") || 0) <= now) {
      this._threatCooldown.set("bullet", now + 0.9);
      this.audio.playDirectionalDanger("bullet", bulletPos.x, bulletPos.y, { source: "bullet" });
    }
  },
};
