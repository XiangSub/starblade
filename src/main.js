import "./save-slots-boot.js"; // 要排第一：换档换到一半断了的话，先退回去再读档
import { iconSvg } from "./icons.js";
import { StarbladeGame } from "./game.js";
import { Adventure } from "./world/adventure.js";
import { TitleProgress } from "./title-progress.js";
import { startNewEra } from "./new-era.js";
import { SaveManager } from "./save-manager.js";
import { NewGame } from "./new-game.js";
import { TrialGateSystem } from "./world/trial-gate.js";
import { OpeningSequence } from "./music/opening.js";
import { WEAPONS, DIFFICULTIES, getWeapon } from "./weapons.js";
import { TALENTS, ACHIEVEMENTS } from "./meta.js";
import { dailyPlan } from "./challenges.js";
import { UPGRADES, SYNERGIES } from "./upgrades.js";
import { AutoQuality } from "./auto-quality.js";
import { settingsStore, KEY_ACTIONS, keyLabel, actionLabel, inputText, padName, AUDIO_BUSES } from "./settings.js";
import { audioSettingsFrom } from "./audio-accessibility.js";
import { CHARACTERS, characterStore } from "./characters.js";
import { loadoutMoves } from "./loadout-moves.js";
import { carriesTwo, offHandOf } from "./off-hand.js";
import { paintLoadout, bindTitleMenu, equipmentIcon } from "./title-menu.js";
import { LoadoutPreview } from "./loadout-preview.js";
import { heroPortraitPath, heroIdentity, duelPortraitPath, getDuelOpponent, swapPortrait } from "./portraits.js";
import { skinStore } from "./skins.js";
import { DuelIntro } from "./duel-intro.js";
import { levelLine } from "./difficulty-notes.js";
import { NoticeQueue } from "./notices.js";
import { ErrorRecoverySystem } from "./error-recovery.js";
import { watchUpdates } from "./update-notice.js";
import { ownWeapons, savedLoadout } from "./loadout-lock.js";

const $ = id => document.getElementById(id);
function setText(el, value) {
  if (el.textContent !== String(value)) el.textContent = value;
}

// Inject real game-icons vector SVGs into bottom skill HUD
$("ic-slash").innerHTML = iconSvg("blade");
$("ic-parry").innerHTML = iconSvg("clash");
$("ic-dash").innerHTML = iconSvg("sprint");
$("ic-ult").innerHTML = iconSvg("nova");

// 冒险里附近有敌人盯着你时算打斗，提示先等着；菜单和竞技场照常
const isFighting = () => {
  const g = window.__STARBLADE__, p = g?.player, w = g?.world;
  if (!w || g.mode !== "playing" || !p || w.shop?.open || w.smithy?.open || w.dialogue?.open) return false;
  return g.enemies.some(e => (e.alert || !e.post) && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 560);
};
const isRecapping = () => !!window.__STARBLADE__?.world?.recap?.showing; // 刚回来，先听那张卡说完
const notices = new NoticeQueue({ show: o => ui._drawToast(o), hide: () => ui._clearToast(), isBusy: () => isFighting() || isRecapping() });
setInterval(() => { if (!notices.idle) notices.tick(); }, 200);

const ui = {
  clearToastsInstant() {
    notices.clear();
    const stack = $("toast-stack");
    if (stack) stack.replaceChildren();
  },
  showTitle() {
    this.clearToastsInstant();
    game?.duelIntro?.hide();
    $("title-overlay").classList.remove("hidden");
    $("hud").classList.add("hidden");
    $("skill-bar").classList.add("hidden");
    $("boss-hud").classList.add("hidden");
    $("pause-overlay").classList.add("hidden");
    $("end-overlay").classList.add("hidden");
    $("upgrade-overlay").classList.add("hidden");
    $("sandbox-bar").classList.add("hidden");
    $("stage-banner").classList.add("hidden");
  },
  showPlaying(isSandbox) {
    this.clearToastsInstant();
    $("title-overlay").classList.add("hidden");
    $("pause-overlay").classList.add("hidden");
    $("end-overlay").classList.add("hidden");
    $("upgrade-overlay").classList.add("hidden");
    $("armory-overlay").classList.add("hidden");
    $("records-overlay").classList.add("hidden");
    const hudEl = $("hud");
    hudEl.classList.remove("hidden");
    hudEl.style.visibility = "";
    const banEl = $("stage-banner");
    if (banEl) banEl.style.visibility = "";
    $("skill-bar").classList.remove("hidden");
    $("sandbox-bar").classList.toggle("hidden", !isSandbox);
  },
  showPause(open) {
    if (open) {
      const story = game.world, lesson = story?.lesson, learning = lesson?.active;
      const exploring = story && !story.fighting;
      const goal = story?.guide?.objective?.title;
      const finishKey = actionLabel("finisher");
      if (learning) lesson.cancelSkip();
      const practicing = !!game.tutorial?.active; // 工坊里的新手引导
      const hint = learning ? "练习时街上没有敌人。返回游戏后，长按回车可跳过教学。"
        : practicing ? "返回后长按回车可以离开练习。"
        : game.trial ? "红圈收拢时冲刺，借落雷击杀敌人。坚持 90 秒可获得 4500 分。"
        : exploring ? "" : `擦弹后 1.5 秒内用左键反击。破防后靠近按 ${finishKey} 终结。`;
      setText($("pause-hint"), inputText(hint));
      setText(document.querySelector("#pause-overlay .up-title"), learning || practicing ? "教学暂停" : exploring ? "探索暂停" : "战斗暂停");
      $("btn-resume").innerHTML = `${learning || practicing ? "继续练习" : exploring ? "继续探索" : "继续战斗"} <kbd>${padName("pause") ?? "ESC"}</kbd>`;
      const restart = $("btn-restart-pause");
      restart.textContent = learning || practicing ? "重新练习" : story ? "回到存档点" : "重新开局";
      restart.classList.toggle("btn-warn", !story);
      $("btn-home-pause").classList.toggle("btn-warn-ghost", !story);
      $("pause-seed").textContent = learning || practicing ? "离开后，下次进入将从头练习。"
        : story ? "进度已自动保存，随时可以离开" : `离开或重开将放弃当前试炼进度 · 局内种子 · ${game.seed}`;
      const build = game.player.relics.map(r => r.name + (r.rank > 1 ? " ×" + r.rank : ""));
      $("pause-build").textContent = learning ? `雨港训练 · 第 ${lesson.step + 1} 步`
        : goal ? `当前目标：${goal}` : build.length ? build.join("  /  ") : "连续击杀间隔不超过 2 秒，每 3 杀补一段体力。";
    }
    if (open) notices.park(); else notices.unpark();
    $("pause-overlay").classList.toggle("hidden", !open);
    if (open) $("btn-resume").focus({ preventScroll: true });
  },
  showBanner(sub, title, desc) {
    $("sb-sub").textContent = sub;
    $("sb-title").textContent = title;
    $("sb-desc").textContent = desc;
    const el = $("stage-banner");
    el.classList.remove("hidden");
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
  },
  hideBanner() {
    $("stage-banner").classList.add("hidden");
  },
  setMuteIcon(muted) {
    const btn = $("btn-mute");
    if (btn) { btn.textContent = muted ? "静" : "音"; btn.title = muted ? "取消静音" : "音效/配乐静音开关"; }
  },
  showToast(title, body, color = "#f5c451", level = "normal") { notices.push({ title, body, color }, level); },
  _drawToast({ title, body, color }) {
    const stack = $("toast-stack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast-item";
    el.style.borderColor = color;
    const heading = document.createElement("strong");
    heading.style.color = color;
    heading.textContent = title;
    const details = document.createElement("span");
    details.textContent = body;
    el.append(heading, details);
    stack.replaceChildren(el);
  },
  _clearToast() {
    const el = $("toast-stack")?.firstElementChild;
    if (!el) return;
    el.style.opacity = "0";
    el.style.transition = "opacity .35s ease";
    setTimeout(() => el.remove(), 360);
  },
  syncRelics(relics, synergyIds = []) {
    $("hud-relics").innerHTML = relics
      .map(r => `<span class="relic-chip">${iconSvg(r.icon)}<span>${r.name}${r.rank > 1 ? ` ×${r.rank}` : ""}</span></span>`)
      .join("");
    const synHost = $("hud-synergies");
    if (synHost) {
      synHost.innerHTML = synergyIds
        .map(id => SYNERGIES.find(s => s.id === id))
        .filter(Boolean)
        .map(s => `<span class="syn-chip">${iconSvg(s.icon)}<span>✦ ${s.name}</span></span>`)
        .join("");
    }
  },
  syncMeta(meta) {
    const d = meta.data;
    const focused = document.activeElement.closest("#armory-overlay .pick-pill");
    const hero = syncHeroIdentity();
    if (!$("armory-overlay").classList.contains("hidden") && paintLoadout(hero)) preview.restart();
    const charHost = $("char-picker");
    if (charHost) {
      const fixed = savedLoadout(); // 这一档定过了：只显示自己那一个、那一把
      charHost.innerHTML = CHARACTERS.filter(c => !fixed || c.id === characterStore.data.active).map(c => `<button type="button" class="pick-pill${c.id === characterStore.data.active ? " active" : ""}" data-char="${c.id}" title="${c.name}" aria-label="${c.name}" aria-pressed="${c.id === hero.character.id}">
        <img src="${heroPortraitPath(c.id, d.selectedWeapon, hero.skin.id)}" alt="" draggable="false">
        <span>${c.name}</span></button>`).join("");
      charHost.querySelectorAll("[data-char]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (characterStore.equip(btn.dataset.char)) {
            ui.syncMeta(game.meta);
          }
        });
      });
    }
    const cDesc = $("char-desc");
    if (cDesc) setText(cDesc, characterStore.getActive().desc);
    setText($("char-dodge"), characterStore.getActive().dodge);
    setText($("char-passive"), characterStore.getActive().passive);
    const plan = dailyPlan();
    const best = d.records.trialDay === plan.day ? d.records.trialBest : 0;
    $("daily-kit").textContent = plan.weapon.name + "  /  " + plan.synergy.name + "  ·  标准属性";
    $("daily-record").textContent = best ? "今日最高 " + best.toLocaleString("en") + "  ›" : "挑战纪录  ›";
    const shardEl = $("title-shards");
    if (shardEl) shardEl.textContent = `✦ ${d.shards}`;
    const armoryShards = $("armory-shards");
    if (armoryShards) armoryShards.textContent = `✦ ${d.shards}`;

    // Weapon selector pills
    const wpHost = $("weapon-picker");
    if (wpHost) {
      const two = carriesTwo(game), offId = two ? offHandOf(game, WEAPONS).id : null, fixed = savedLoadout();
      for (const id of ["char-picker", "weapon-picker"]) $(id).classList.toggle("fixed", !!fixed);
      setText($("char-head"), fixed ? "角色" : "选择角色"); setText($("weapon-head"), fixed ? "兵器" : "选择兵器");
      $("carry-hint").textContent = fixed ? "难度、角色和兵器都是开局选定的。想换，就开一档新的冒险" : two ? "点两把：后点的拿在手里，先点的背在身后" : "挑一把。最高难度「一刀修罗」能带两把";
      wpHost.innerHTML = (fixed ? ownWeapons(game) : WEAPONS).map(w =>
        `<button type="button" class="pick-pill${w.id === d.selectedWeapon ? " active" : w.id === offId ? " off" : ""}" data-weapon="${w.id}" title="${w.name}" aria-label="${w.name}${w.id === d.selectedWeapon ? "，拿在手里" : w.id === offId ? "，背在身后" : ""}" aria-pressed="${w.id === d.selectedWeapon}">${equipmentIcon(w)}<span>${w.name}</span>${w.id === d.selectedWeapon ? "<em>手里</em>" : w.id === offId ? "<em>背后</em>" : ""}</button>`
      ).join("");
      wpHost.querySelectorAll("[data-weapon]").forEach(btn => {
        btn.addEventListener("click", () => { if (!fixed) game.selectWeapon(btn.dataset.weapon, true); });
      });
      const curW = getWeapon(d.selectedWeapon);
      $("weapon-name").textContent = curW.name;
      $("weapon-tag").textContent = curW.tag;
      $("weapon-desc").replaceChildren(...loadoutMoves(curW.id, hero.character.id, actionLabel("burst")).map(([key, text]) => {
        const row = document.createElement("span"), cap = document.createElement("kbd");
        cap.textContent = key; row.append(cap, text);
        return row;
      }));
      const skillName = document.querySelector("#slot-slash .skill-name");
      if (skillName) skillName.textContent = curW.name;
    }

    // Difficulty selector pills
    const dfHost = $("diff-picker");
    if (dfHost) {
      const fixed = savedLoadout();
      dfHost.innerHTML = DIFFICULTIES.filter(df => !fixed || df.id === d.selectedDifficulty).map(df =>
        `<button type="button" class="pick-pill diff${df.id === d.selectedDifficulty ? " active" : ""}" data-diff="${df.id}" aria-pressed="${df.id === d.selectedDifficulty}" title="${levelLine(df.id)}">${df.name}</button>`
      ).join("");
      setText($("diff-note"), levelLine(d.selectedDifficulty));
      dfHost.querySelectorAll("[data-diff]").forEach(btn => {
        btn.addEventListener("click", () => { if (!fixed) game.selectDifficulty(btn.dataset.diff); });
      });
    }

    // Replacing the picker buttons must not drop keyboard focus.
    if (focused) {
      const key = Object.keys(focused.dataset)[0];
      document.querySelector(`#armory-overlay [data-${key}="${focused.dataset[key]}"]`)?.focus({ preventScroll: true });
    }

    // Armory talent grid
    const tGrid = $("talent-grid");
    if (tGrid) {
      tGrid.innerHTML = TALENTS.map(t => {
        const rank = meta.getTalentRank(t.id);
        const cost = meta.getTalentCost(t);
        const maxed = cost === null;
        const canBuy = !maxed && d.shards >= cost;
        return `
          <div class="talent-card${maxed ? " maxed" : ""}">
            <div class="talent-top">
              <div class="talent-ic">${iconSvg(t.icon)}</div>
              <span class="talent-rank">${rank}/${t.maxRank} 级</span>
            </div>
            <div class="talent-name">${t.name}</div>
            <div class="talent-desc">${t.desc}</div>
            <div class="talent-eff${rank === 0 ? " zero" : ""}">${t.effectText(rank)}</div>
            <button type="button" class="talent-buy" data-talent="${t.id}" ${canBuy ? "" : "disabled"}>
              ${maxed ? "✦ 已满级" : `升级 · ✦ ${cost}`}
            </button>
          </div>
        `;
      }).join("");
      tGrid.querySelectorAll("[data-talent]").forEach(btn => {
        btn.addEventListener("click", () => game.buyTalent(btn.dataset.talent));
      });
    }

    // Records & Achievements grid
    const r = d.records;
    const unlockedCount = Object.keys(d.achievements).length;
    const achCountEl = $("records-ach-count");
    if (achCountEl) achCountEl.textContent = `${unlockedCount} / ${ACHIEVEMENTS.length}`;

    const cHost = $("career-stats");
    if (cHost) {
      const fastStr = r.fastestClearSec ? `${Math.floor(r.fastestClearSec / 60)}:${String(r.fastestClearSec % 60).padStart(2, "0")}` : "--:--";
      cHost.innerHTML = `
        <div class="stat-cell"><small>历史最高分</small><b>${r.bestScore.toLocaleString("en")}</b></div>
        <div class="stat-cell"><small>最高推进</small><b>第 ${r.bestStage || 0} 关</b></div>
        <div class="stat-cell"><small>通关次数</small><b>${r.totalClears} / ${r.totalRuns}</b></div>
        <div class="stat-cell"><small>最快通关</small><b>${fastStr}</b></div>
        <div class="stat-cell"><small>累计斩杀</small><b>${r.totalKills}</b></div>
        <div class="stat-cell"><small>累计看破</small><b>${r.totalParries}</b></div>
      `;
    }

    const aHost = $("ach-grid");
    if (aHost) {
      aHost.innerHTML = ACHIEVEMENTS.map(a => {
        const done = !!d.achievements[a.id];
        return `
          <div class="ach-card${done ? " unlocked" : ""}">
            <div class="ach-ic">${iconSvg(a.icon)}</div>
            <div class="ach-body">
              <div class="ach-title"><span>${done ? "✓ " : ""}${a.name}</span><span class="ach-rew">+${a.reward} ✦</span></div>
              <div class="ach-desc">${a.desc}</div>
            </div>
          </div>
        `;
      }).join("");
    }
  },
  showUpgradeDraft(cards, onPick, opts = {}) {
    notices.clear();
    const host = $("upgrade-cards");
    host.innerHTML = "";
    cards.forEach((u, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "up-card" + (u.epic ? " epic" : "");
      const pair = SYNERGIES.find(s => s.req.includes(u.id) && !game.player.synergies.has(s.id));
      const partner = pair && UPGRADES.find(card => card.id !== u.id && pair.req.includes(card.id));
      const pairing = partner ? '<div class="pairing">搭配「' + partner.name + '」解锁 ' + pair.name + '</div>' : "";
      const synBadge = u.synergyHint ? `<div class="up-syn-hint">✦ 觉醒传奇共鸣：${u.synergyHint}</div>` : "";
      btn.innerHTML = `
        <div class="up-head">
          <div class="up-ic">${iconSvg(u.icon)}</div>
          <span class="up-key">${idx + 1}</span>
        </div>
        <div class="up-tag">${u.tag}${u.nextRank > 1 ? ` · ${u.nextRank} 级` : ""}</div>
        <div class="up-name">${u.name}</div>
        <div class="up-desc">${u.desc}</div>
        ${synBadge || pairing}
        <div class="up-stat">${u.stat}</div>
      `;
      btn.addEventListener("click", () => onPick(idx));
      host.appendChild(btn);
    });
    const rerollBtn = $("btn-reroll");
    if (rerollBtn) {
      const left = opts.rerollsLeft || 0;
      rerollBtn.innerHTML = left > 50 ? `${iconSvg("nova")}<span>重随强化</span> <kbd>R</kbd><span>（无限）</span>` : `${iconSvg("nova")}<span>重随强化</span> <kbd>R</kbd><span>（剩余 ${left} 次）</span>`;
      rerollBtn.disabled = left <= 0;
      rerollBtn.onclick = () => opts.onReroll?.();
    }
    $("upgrade-overlay").classList.remove("hidden");
    this.clearToastsInstant();
  },
  hideUpgradeDraft() {
    $("upgrade-overlay").classList.add("hidden");
  },
  showEnd(victory, sum) {
    this.clearToastsInstant();
    $("end-kicker").textContent = victory ? "第 10 关通过 · 深渊大捷" : "信号中断 · 本局结束";
    $("end-title").textContent = victory ? "星渊巨像已被斩碎！" : "星刃熄灭，带回星尘再战";
    $("end-grade").textContent = sum.grade;
    $("btn-endless").classList.toggle("hidden", !victory || !!sum.trial);
    $("end-detail").textContent = "最高连杀 " + game.stats.bestStreak + "  ·  悬赏 " + game.stats.contracts + "  ·  擦弹反击 " + game.stats.ripostes + "  ·  终结 " + game.stats.finishers;
    if (sum.trial) {
      $("end-kicker").textContent = sum.personalBest ? "每日挑战 · 今日新纪录" : "每日挑战 · 90 秒";
      $("end-title").textContent = victory ? "雷暴试炼完成" : "试炼中断";
      $("end-detail").textContent = "今日最高 " + sum.best + "  ·  历史最高 " + sum.allTime;
    }
    $("end-stats").innerHTML = `
      <div class="stat-cell"><small>最终得分 (${sum.diffName})</small><b>${sum.score.toLocaleString("en")}</b></div>
      <div class="stat-cell"><small>兵器 / 进度</small><b>${sum.weaponName} · ${String(sum.stage || "")}</b></div>
      <div class="stat-cell"><small>本局收获星尘</small><b style="color:var(--gold)">+${sum.shards} ✦</b></div>
      <div class="stat-cell"><small>总斩杀 / 最高连击</small><b>${sum.kills} / ${sum.maxCombo}</b></div>
      <div class="stat-cell"><small>看破 / 极限擦弹</small><b>${sum.parries} / ${sum.perfectDodges}</b></div>
      <div class="stat-cell"><small>传奇共鸣 / 耗时</small><b>${sum.synergiesCount} 项 · ${sum.time}</b></div>
    `;
    $("end-overlay").classList.remove("hidden");
  },
  updateHud(s) {
    syncHeroIdentity();
    const c = s.contract;
    const badge = $("contract");
    const text = c ? (c.done ? "悬赏完成  ·  重随 +1" :
      "悬赏  /  " + c.label + "  " + (s.stats[c.key] - c.start) + " / " + c.goal) : "";
    if (badge.textContent !== text) {
      badge.textContent = text;
      badge.classList.toggle("hidden", !c);
      badge.classList.toggle("complete", !!c?.done);
    }
    const slot = $("slot-slash");
    slot.classList.toggle("charged", s.charged);
    const name = slot.querySelector(".skill-name");
    const label = s.charged ? "反击就绪" : s.weaponName;
    if (name.textContent !== label) name.textContent = label;
    const slashIc = $("ic-slash");
    if (slashIc && s.weaponIcon && slashIc.dataset.ic !== s.weaponIcon) {
      slashIc.dataset.ic = s.weaponIcon;
      slashIc.innerHTML = iconSvg(s.weaponIcon);
    }
    setText($("hud-stage"), s.stageText);
    setText($("hud-wave"), s.waveText);
    const shardHud = $("hud-shards");
    if (shardHud) setText(shardHud, `✦ ${s.shards}`);

    const hpRatio = s.hp / Math.max(1, s.maxHp);
    const lowHp = s.hp > 0 && hpRatio <= 0.30;
    const hpPct = `${Math.max(0, Math.min(100, hpRatio * 100)).toFixed(1)}%`;
    const hpZero = s.hp <= 0;
    $("hp-fill").style.transition = hpZero ? "none" : "";
    $("hp-lag").style.transition = hpZero ? "none" : "";
    $("hp-fill").style.width = hpPct;
    $("hp-lag").style.width = hpPct;
    const hpTextEl = $("hp-text");
    setText(hpTextEl, `${Math.ceil(s.hp)}/${s.maxHp}`);
    if (hpTextEl) hpTextEl.classList.toggle("low", lowHp);

    const enPct = `${Math.max(0, Math.min(100, s.energy)).toFixed(0)}%`;
    $("energy-fill").style.width = enPct;
    $("energy-fill").classList.toggle("ready", s.ultReady);
    setText($("energy-text"), s.ultReady ? `满能 [${actionLabel("burst")}]` : s.ultEarly ? `一半威力 ${enPct} [${actionLabel("burst")}]` : enPct);

    $("level-row").classList.toggle("hidden", !s.level); // 只有冒险里有等级
    if (s.level) { setText($("level-text"), `${s.level} 级`); $("level-fill").style.width = `${(s.levelFrac * 100).toFixed(1)}%`; }

    // 当前兵器的状态（架刀的防御值这些）：用到才显示，用完淡出
    const state = s.weaponState, stateEl = $("weapon-state");
    stateEl.classList.toggle("on", !!state);
    if (state) {
      stateEl.classList.toggle("low", !!state.low); stateEl.classList.toggle("bright", !!state.bright);
      if (stateEl.dataset.icon !== state.icon) { stateEl.dataset.icon = state.icon; $("weapon-state-icon").innerHTML = iconSvg(state.icon); }
      setText($("weapon-state-label"), state.label);
      $("weapon-state-fill").style.width = `${(state.frac * 100).toFixed(1)}%`;
    }

    const vitalCard = document.querySelector("#hud .vital-card");
    if (vitalCard) {
      vitalCard.classList.toggle("low-hp", lowHp);
      vitalCard.classList.toggle("ult-ready", !!s.ultReady);
    }
    document.body.classList.toggle("low-hp-alert", lowHp && game.mode === "playing");

    const heroAvatar = $("hero-avatar-frame");
    if (heroAvatar) {
      heroAvatar.classList.toggle("ready", s.ultReady);
      heroAvatar.classList.toggle("hurt", !!s.playerHurt);
    }

    const shieldPill = $("hud-shield-pill");
    if (shieldPill) shieldPill.classList.toggle("hidden", !s.shieldReady);
    const revPill = $("hud-revive-pill");
    if (revPill) {
      revPill.classList.toggle("hidden", !(s.revivesLeft > 0));
      if (s.revivesLeft > 0) setText(revPill, `✦ 复苏 ×${s.revivesLeft}`);
    }

    const gradeEl = $("style-grade");
    if (gradeEl.textContent !== s.grade || s.gradePop) {
      gradeEl.textContent = s.grade;
      gradeEl.className = `style-grade grade-${s.grade}` + (s.gradePop ? " pop" : "");
    }
    if (s.gradePop) setTimeout(() => gradeEl.classList.remove("pop"), 160);

    setText($("combo-count"), s.combo);
    $("streak").classList.toggle("hidden", s.streak < 2);
    if (s.streak >= 2) setText($("streak"), s.streak + " 连杀  /  " + (3 - s.streak % 3) + " 杀补体力");
    $("combo-timer").style.width = `${(s.comboFrac * 100).toFixed(1)}%`;
    setText($("hud-score"), String(s.score).padStart(6, "0"));

    $("slot-slash").classList.toggle("active", s.slashActive);
    setText($("slot-parry").querySelector(".skill-name"), s.rightName);
    $("slot-parry").classList.toggle("active", s.parryActive);
    $("cd-parry").style.height = `${Math.max(0, Math.min(100, s.parryCdFrac * 100)).toFixed(0)}%`;
    $("cd-dash").style.height = s.dashCharges === 0 ? `${Math.max(0, Math.min(100, s.dashCdFrac * 100)).toFixed(0)}%` : "0%";
    setText($("dash-charges"), "•".repeat(s.dashCharges) + "◦".repeat(Math.max(0, s.maxDashes - s.dashCharges)));
    $("slot-ult").classList.toggle("ready", s.ultReady);
    $("cd-ult").style.height = `${Math.max(0, 100 - s.energy).toFixed(0)}%`;

    const bossHud = $("boss-hud");
    if (s.boss) {
      bossHud.classList.remove("hidden");
      setText($("boss-name"), s.boss.name);
      const portrait = bossHud.querySelector(".boss-portrait-img");
      const source = s.boss.portrait || "assets/portraits/boss-astra.png";
      if (portrait.getAttribute("src") !== source) {
        swapPortrait(portrait, source, s.boss.name);
        bossHud.querySelector(".boss-tag").textContent = s.boss.tag || (s.boss.isCarrier ? "无畏母舰" : s.boss.isTwins ? "双子首领" : "首领");
      }
      const bp = `${(s.boss.hpFrac * 100).toFixed(1)}%`;
      $("boss-fill").style.width = bp;
      $("boss-fill").style.minWidth = s.boss.hpFrac > 0 ? "2px" : "0";
      $("boss-lag").style.width = bp;
      setText($("boss-phase"), s.boss.lastStand ?? (s.boss.isCarrier
        ? (s.boss.phase === 3 ? "第三阶段 · 轨道齐射" : s.boss.phase === 2 ? "第二阶段 · 舰母过载" : "轨道航母")
        : s.boss.isTwins
        ? (s.boss.phase >= 2 ? "双影狂暴" : "双子形态")
        : (s.boss.phase === 3 ? "第三阶段 · 狂暴" : s.boss.phase === 2 ? "第二阶段" : "第一阶段")));
      $("boss-stagger").classList.toggle("hidden", !s.boss.staggered);
      const bossFrame = $("boss-portrait-frame");
      if (bossFrame) bossFrame.classList.toggle("staggered", !!s.boss.staggered);
    } else {
      bossHud.classList.add("hidden");
    }
  },
};

const game = new StarbladeGame($("game-canvas"), ui);
window.__STARBLADE__ = game;
game.errorRecovery = new ErrorRecoverySystem(game);
game.audio.game = game;
game.settings = settingsStore;
game.duelIntro = new DuelIntro(game);
// 选人页右边会动的预览。正在演哪一招，那一行的按键就亮起来
const preview = new LoadoutPreview(game, $("relic-live"), act => $("weapon-desc").querySelectorAll("span").forEach((row, i) => row.classList.toggle("on", i === act)));
let lastHeroIdentityKey = "";
function syncHeroIdentity(force = false) {
  const hero = heroIdentity(game);
  const key = `${hero.portraitId}|${hero.name}|${hero.sub}`;
  if (!force && key === lastHeroIdentityKey) return hero;
  lastHeroIdentityKey = key;
  const src = hero.portrait;
  for (const id of ["title-hero-img", "hero-avatar-img", "armory-hero-img", "sbx-hero-img"]) {
    const img = $(id);
    if (img) swapPortrait(img, src, hero.alt);
  }
  const put = (id, val) => { const el = $(id); if (el) setText(el, val); };
  put("title-hero-name", `${hero.name} · ${hero.title}`);
  put("title-hero-sub", hero.sub);
  put("hud-hero-name", `${hero.name} · ${hero.skin.name}`);
  put("armory-hero-name", `${hero.name} · ${hero.title}`);
  put("armory-hero-sub", hero.sub);
  put("sbx-hero-name", `${hero.name} · ${hero.title}`);
  put("sbx-hero-sub", hero.sub);
  return hero;
}
ui.syncHeroIdentity = syncHeroIdentity;
skinStore.listeners.add(() => { syncHeroIdentity(true); });
characterStore.listeners.add(() => { syncHeroIdentity(true); });

// V0087 设置面板：画质 / 震屏 / 闪光 / 紧凑战斗界面 / 键位重绑，即时生效并持久化
const setOverlay = $("settings-overlay");
function applySettings() {
  const d = settingsStore.data;
  document.body.classList.toggle("hud-minimal", d.minimalHud !== false);
  if (game.vfx.quality !== d.quality) {
    game.vfx.setQuality(d.quality);
    game.resize();
  }
  game.vfx.shakeEnabled = d.shake !== false;
  game.vfx.flashEnabled = d.flash !== false;
  // V0079 音乐 / 音效 / 界面 / 播报四条独立音量 + 单声道
  const audio = audioSettingsFrom(d);
  game.audio.setChannelVolumes?.({ music: audio.music, sfx: audio.sfx, ui: audio.ui, announce: audio.announce });
  if (game.audio.mono !== audio.mono) game.audio.setMono?.(audio.mono);
  window.__STARBLADE_AIM_ASSIST__?.syncFromSettings?.();
}
function watchQuality() {
  game.autoQuality = new AutoQuality({
    lower: () => settingsStore.lowerQuality(),
    restore: () => settingsStore.update({ quality: "auto" }),
  });
}
watchQuality();
let capturingKeyAction = null;
function renderKeybinds() {
  const host = $("settings-keybinds");
  const bindings = settingsStore.data.keybinds;
  const key = action => keyLabel(bindings[action]);
  for (const { id, label } of KEY_ACTIONS) {
    let btn = host.querySelector(`[data-action="${id}"]`);
    if (!btn) {
      const row = document.createElement("div");
      row.className = "keybind-row";
      const name = document.createElement("span");
      name.textContent = label;
      btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.action = id;
      btn.addEventListener("click", () => {
        capturingKeyAction = id;
        renderKeybinds();
        btn.focus();
      });
      row.append(name, btn);
      host.appendChild(row);
    }
    const listening = capturingKeyAction === id;
    btn.classList.toggle("capturing", listening);
    setText(btn, listening ? "按新键…" : key(id));
    btn.setAttribute("aria-label", label + " " + btn.textContent);
  }
  const instructions = [ // 和 index.html 操作说明里的行一一对应
    ["up", "left", "down", "right"].map(key).join(" "), "左键", "右键 / " + key("parry"),
    key("dash"), "按住 " + key("sprint"), key("burst") + " / " + key("finisher"), key("swap"), "F / " + key("map") + " / " + key("pause"),
  ];
  setText(setOverlay.querySelectorAll(".controls-grid .ctrl span")[2], game.weapon.rightName || "兵器右键");
  setOverlay.querySelectorAll(".settings-controls kbd").forEach((el, i) => setText(el, instructions[i]));
}
function syncSettingsUi() {
  const d = settingsStore.data;
  const q = $("set-quality"); if (q) q.value = d.autoQuality ? "auto" : d.quality;
  const mh = $("set-minimal-hud"); if (mh) mh.checked = d.minimalHud !== false;
  const sh = $("set-shake"); if (sh) sh.checked = d.shake !== false;
  const fl = $("set-flash"); if (fl) fl.checked = d.flash !== false;
  for (const b of AUDIO_BUSES) {
    const inp = $("set-vol-" + b.id), out = $("set-vol-" + b.id + "-val"), v = d[b.key] ?? 80;
    if (inp) inp.value = String(v);
    if (out) setText(out, v);
  }
  const mono = $("set-mono"); if (mono) mono.checked = !!d.mono;
  const aim = $("set-aim-assist"); if (aim) aim.checked = d.aimAssist !== false;
  const aimS = $("set-aim-strength");
  const aimVal = Math.round((Number.isFinite(Number(d.aimAssistStrength)) ? Number(d.aimAssistStrength) : 0.75) * 100);
  if (aimS) aimS.value = String(aimVal);
  const aimOut = $("set-aim-strength-val"); if (aimOut) aimOut.textContent = `${aimVal}%`;
  renderKeybinds();
}
let settingsOpener;
function openSettings(event) {
  settingsOpener = event.currentTarget;
  syncSettingsUi();
  setOverlay.classList.remove("hidden");
  setOverlay.querySelector(".settings-body").scrollTop = 0;
  $("set-quality").focus({ preventScroll: true });
}
function closeSettings() {
  capturingKeyAction = null;
  setOverlay.classList.add("hidden");
  settingsOpener?.focus({ preventScroll: true });
}
$("set-quality").addEventListener("change", e => { settingsStore.update({ quality: e.target.value }); watchQuality(); });
$("set-minimal-hud").addEventListener("change", e => settingsStore.update({ minimalHud: e.target.checked }));
$("set-shake").addEventListener("change", e => settingsStore.update({ shake: e.target.checked }));
$("set-flash").addEventListener("change", e => settingsStore.update({ flash: e.target.checked }));
for (const { id, key } of AUDIO_BUSES) {
  const inp = $("set-vol-" + id);
  inp.addEventListener("input", () => settingsStore.update({ [key]: Number(inp.value) }));
  inp.addEventListener("change", () => game.audio.playUi?.("confirm"));
}
for (const [id, key] of [["set-mono", "mono"], ["set-aim-assist", "aimAssist"]]) {
  $(id).addEventListener("change", e => {
    settingsStore.update({ [key]: e.target.checked });
    game.audio.playUi?.("confirm");
  });
}
$("set-aim-strength").addEventListener("input", e => settingsStore.update({ aimAssistStrength: Number(e.target.value) / 100 }));
$("set-aim-strength").addEventListener("change", () => game.audio.playUi?.("confirm"));
// 所有界面按钮点击走独立 UI 音量总线
document.addEventListener("click", e => {
  const btn = e.target?.closest?.("button");
  if (btn && !btn.disabled) game.audio.playUi?.("click");
}, true);
$("btn-settings-reset-keys")?.addEventListener("click", () => { capturingKeyAction = null; settingsStore.resetKeybinds(); });
$("btn-settings-close")?.addEventListener("click", closeSettings);
$("btn-settings-x")?.addEventListener("click", closeSettings);
$("btn-pause-x")?.addEventListener("click", () => game.togglePause());
$("title-hero-badge")?.addEventListener("click", () => $("btn-armory")?.click());
$("btn-settings")?.addEventListener("click", openSettings);
$("btn-settings-pause")?.addEventListener("click", openSettings);
// A modal owns keyboard input until it closes. Keep native select, range,
// checkbox and button behavior while preventing gameplay shortcuts behind it.
function cycleDialogFocus(e, dialog) {
  const controls = [...dialog.querySelectorAll("button:enabled, input:enabled, select:enabled")]
    .filter(el => el.getClientRects().length);
  const first = controls[0], last = controls.at(-1);
  if (!dialog.contains(e.target) || e.target === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }
}
window.addEventListener("keydown", e => {
  if (!setOverlay.classList.contains("hidden")) {
    e.stopImmediatePropagation();
    if (capturingKeyAction) {
      e.preventDefault();
      if (e.repeat) return;
      const action = capturingKeyAction;
      capturingKeyAction = null;
      if (e.code !== "Escape") settingsStore.setKeybind(action, e.code);
      renderKeybinds();
    } else if (e.code === "Escape") {
      e.preventDefault();
      if (!e.repeat) closeSettings();
    } else if (e.code === "Tab") cycleDialogFocus(e, setOverlay);
    return;
  }
  if (game.mode !== "paused" || $("pause-overlay").classList.contains("hidden")) return;
  if (e.code === "Escape" || e.code === settingsStore.data.keybinds.pause) return;
  if (e.code === "Tab") cycleDialogFocus(e, $("pause-overlay"));
  if (["Tab", "Space", "Enter", "NumpadEnter"].includes(e.code)) e.stopImmediatePropagation();
}, true);
settingsStore.listeners.add(() => { syncSettingsUi(); applySettings(); });
applySettings();
syncSettingsUi();
ui.syncMeta(game.meta);
// Start the original Starblade Title Theme smoothly upon first user gesture
const unlockTitleTheme = () => {
  if (game.mode === "title" && !game.audio.bgmRunning) game.audio.startBgm("title");
  window.removeEventListener("pointerdown", unlockTitleTheme);
  window.removeEventListener("keydown", unlockTitleTheme);
};
window.addEventListener("pointerdown", unlockTitleTheme, { passive: true });
window.addEventListener("keydown", unlockTitleTheme, { passive: true });

const soft = $("soft-effects");
soft.checked = game.vfx.soft = !!game.meta.data.softEffects;
soft.addEventListener("change", () => {
  game.meta.data.softEffects = game.vfx.soft = soft.checked;
  game.meta.save();
  window.__STARBLADE_CAMERA__?.setReducedMotion?.(soft.checked);
});

const muteOpt = $("mute-audio");
const syncMute = muted => {
  game.audio.setMuted(muted);
  ui.setMuteIcon(muted);
  if (muteOpt) muteOpt.checked = !!muted;
  game.meta.data.muted = !!muted;
  game.meta.save();
};
if (game.meta.data.muted) syncMute(true);
muteOpt?.addEventListener("change", () => syncMute(muteOpt.checked));

// Wire UI Buttons
const trialGate = new TrialGateSystem(game);
const opening = new OpeningSequence(game);
$("btn-trial-gate")?.addEventListener("click", () => trialGate.toggle(true));
$("btn-opening")?.addEventListener("click", () => opening.play());
$("btn-daily").addEventListener("click", () => game.startRun(false, true));
let adventure = null;
startNewEra();
new TitleProgress(game, () => adventure);
const openSlots = wantEmpty => { newGame.wantEmpty = wantEmpty; newGame.open("slot"); };
const saves = new SaveManager(game, () => adventure, () => openSlots(false));
const newGame = new NewGame(game, {
  enter: () => { adventure ??= new Adventure(game); adventure.start(); },
  openSaves: () => saves.open(),
});
$("btn-adventure").addEventListener("click", () => {
  if (!adventure && saves.broken) { saves.open(); return; } // 存档坏了，先选一份
  newGame.start();
});
$("btn-new-game").addEventListener("click", () => openSlots(newGame.hasProgress));
$("btn-load-save").addEventListener("click", () => openSlots(false));
$("btn-start").addEventListener("click", () => game.startRun(false));
$("btn-sandbox").addEventListener("click", () => game.startRun(true));
function openArmory() {
  $("armory-overlay").classList.remove("hidden");
  ui.syncMeta(game.meta);
  $("armory-overlay").querySelector(".meta-body").scrollTop = 0;
  $("char-picker").querySelector(".active")?.focus({ preventScroll: true });
}
$("btn-armory").addEventListener("click", openArmory);
$("btn-open-hub")?.addEventListener("click", () => {
  $("armory-overlay").classList.add("hidden");
  window.__STARBLADE_HUB__?.toggle(true);
});
$("btn-records").addEventListener("click", () => {
  ui.syncMeta(game.meta);
  $("records-overlay").classList.remove("hidden");
  $("btn-records-close").focus({ preventScroll: true });
});
function closeRecords() {
  $("records-overlay").classList.add("hidden");
  $("btn-records").focus({ preventScroll: true });
}
$("btn-records-close").addEventListener("click", closeRecords);
$("btn-records-x").addEventListener("click", closeRecords);
$("btn-end-armory").addEventListener("click", () => {
  $("end-overlay").classList.add("hidden");
  game.returnToTitle();
  openArmory();
});

$("btn-mute").addEventListener("click", () => syncMute(!game.audio.muted));
$("btn-fs").addEventListener("click", () => game.toggleFullscreen());
$("btn-pause").addEventListener("click", () => game.togglePause());
$("btn-resume").addEventListener("click", () => game.togglePause());
$("btn-restart-pause").addEventListener("click", () => game.restartRun());
$("btn-home-pause").addEventListener("click", () => game.returnToTitle());
$("btn-retry").addEventListener("click", () => game.restartRun());
$("btn-endless").addEventListener("click", () => game.enterEndless());
$("btn-end-home").addEventListener("click", () => game.returnToTitle());
$("btn-sb-parry").addEventListener("click", () => game.practice("parry"));
$("btn-sb-guard").addEventListener("click", () => game.practice("guard"));
$("btn-sb-reset").addEventListener("click", () => game.practice(null));
$("btn-sb-spawn").addEventListener("click", () => game.spawnSandboxPack());
$("btn-sb-upgrade").addEventListener("click", () => game.openSandboxUpgrade());
$("btn-sb-exit").addEventListener("click", () => game.startRun(false));

// 标题页的版本号与「有新版」提示，网页版和桌面版共用
watchUpdates({ version: $("title-version"), notice: $("title-update") });

const anyTitleSecondaryOpen = except => {
  for (const id of ["armory-overlay", "records-overlay", "settings-overlay", "upgrade-overlay", "end-overlay", "pause-overlay"]) {
    const el = $(id); if (el && el !== except && !el.classList.contains("hidden")) return true;
  }
  if (saves.isOpen || newGame.isOpen || window.__STARBLADE_HUB__?.open) return true;
  if (document.getElementById("sbtg-overlay")?.classList.contains("open")) return true;
  if (document.getElementById("sbop-overlay")?.classList.contains("open")) return true;
  return false;
};
bindTitleMenu(game, anyTitleSecondaryOpen);

// Electron Desktop integration
if (window.starbladeDesktop?.isDesktop) {
  const quitBtn = $("btn-quit");
  if (quitBtn) {
    quitBtn.classList.remove("hidden");
    quitBtn.addEventListener("click", () => window.starbladeDesktop.quit());
  }
}
