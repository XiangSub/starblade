// V0265 角斗合约：连续击败十名指定精英，条件一场比一场刁钻（限时、禁冲刺、必弹反、禁奥义、无伤、连击、1 HP 绝境）！
import { iconSvg } from "./icons.js";
import { createEnemy, createStageTerrain } from "./enemies.js";

export const GLADIATOR_SAVE_KEY = "starblade_gladiator_v1";
export const GLADIATOR_TOTAL_BOUTS = 10;

export const GLADIATOR_BOUTS = Object.freeze([
  {
    bout: 1, champion: "熔钢卫长", enemyType: "warden", layout: "boss_pillars", scale: 1.05,
    color: "#ff9f43", icon: "heavy", rewardShards: 18,
    condText: "35 秒内击杀",
    rules: { timeLimit: 35 },
  },
  {
    bout: 2, champion: "赤刃猎犬", enemyType: "rusher", layout: "quad_cover", scale: 1.15,
    color: "#fb923c", icon: "sprint", rewardShards: 22,
    condText: "禁冲刺",
    rules: { noDash: true },
  },
  {
    bout: 3, champion: "弹幕裁决者", enemyType: "shooter", layout: "quad_cover", scale: 1.18,
    color: "#38bdf8", icon: "parry", rewardShards: 26,
    condText: "弹反至少 1 次",
    rules: { minParries: 1 },
  },
  {
    bout: 4, champion: "星雷爆手", enemyType: "bomber", layout: "furnace", scale: 1.22,
    color: "#f5c451", icon: "bomb", rewardShards: 30,
    condText: "禁奥义 · 30 秒内击杀",
    rules: { noUlt: true, timeLimit: 30 },
  },
  {
    bout: 5, champion: "影步刺客", enemyType: "assassin", layout: "boss_pillars", scale: 1.26,
    color: "#c084fc", icon: "clash", rewardShards: 36,
    condText: "禁冲刺 · 弹反至少 2 次",
    rules: { noDash: true, minParries: 2 },
  },
  {
    bout: 6, champion: "白昼狙手", enemyType: "sniper", layout: "quad_cover", scale: 1.30,
    color: "#38f2ff", icon: "nova", rewardShards: 42,
    condText: "全程无伤击杀",
    rules: { noHit: true },
  },
  {
    bout: 7, champion: "裂渊母巢", enemyType: "summoner", layout: "furnace", scale: 1.34,
    color: "#c084fc", icon: "comet", rewardShards: 48,
    condText: "禁奥义 · 25 秒内速杀",
    rules: { noUlt: true, timeLimit: 25 },
  },
  {
    bout: 8, champion: "星霰统领", enemyType: "spread", layout: "quad_cover", scale: 1.38,
    color: "#ff5a36", icon: "lightning", rewardShards: 54,
    condText: "全程无伤 · 连击 15+",
    rules: { noHit: true, minCombo: 15 },
  },
  {
    bout: 9, champion: "锻炉督军", enemyType: "warden", layout: "boss_pillars", scale: 1.44,
    color: "#ff6b81", icon: "hammer", rewardShards: 64,
    condText: "1 点生命 · 弹反至少 2 次",
    rules: { oneHp: true, minParries: 2 },
  },
  {
    bout: 10, champion: "地心剑豪", enemyType: "assassin", layout: "furnace", scale: 1.52,
    color: "#ffd166", icon: "chainsaw", rewardShards: 90,
    condText: "1 血 · 禁冲刺/奥义 · 22 秒 · 2 次弹反",
    rules: { oneHp: true, noDash: true, noUlt: true, timeLimit: 22, minParries: 2 },
  },
]);

export function createGladiatorState() {
  return {
    boutIdx: 0,
    boutsCleared: 0,
    boutElapsed: 0,
    totalElapsed: 0,
    boutParries: 0,
    boutMaxCombo: 0,
    boutHitsTaken: 0,
    shardsEarned: 0,
    transitionTimer: 0,
    finished: false,
    victory: false,
    failReason: "",
    championId: null,
  };
}

export function evaluateBoutCompletion(state, spec) {
  if (!state || !spec) return { ok: false, reason: "invalid" };
  const r = spec.rules || {};
  if (r.timeLimit && state.boutElapsed > r.timeLimit) {
    return { ok: false, reason: `超时（限 ${r.timeLimit} 秒）` };
  }
  if (r.noHit && state.boutHitsTaken > 0) {
    return { ok: false, reason: "违反无伤合约（本场已受击）" };
  }
  if (r.minParries && state.boutParries < r.minParries) {
    return { ok: false, reason: `弹反次数不足（${state.boutParries}/${r.minParries}）` };
  }
  if (r.minCombo && state.boutMaxCombo < r.minCombo) {
    return { ok: false, reason: `连击数未达标（${state.boutMaxCombo}/${r.minCombo}）` };
  }
  return { ok: true, bout: spec.bout, champion: spec.champion };
}

export function ruleCountOf(spec) {
  return Object.keys(spec?.rules || {}).length;
}

const GLAD_CSS = `
#glad-overlay{position:fixed;inset:0;z-index:103;background:rgba(4,6,14,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#glad-overlay.hidden{display:none!important;}
.gl-modal{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 18px;border-radius:18px;background:linear-gradient(160deg,rgba(24,10,16,.98),rgba(8,10,18,.98));border:1px solid rgba(255,90,54,.5);box-shadow:0 24px 90px rgba(0,0,0,.72);color:#f5ede6;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.gl-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.gl-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ff5a36;}
.gl-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff6e8;}
.gl-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.gl-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(255,90,54,.14);border:1px solid rgba(255,90,54,.4);font-size:11px;color:#ffd8cc;}
.gl-pill b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff5dc;}
.gl-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f5ede6;font-size:18px;line-height:1;cursor:pointer;}
.gl-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;}
.gl-card{padding:9px 10px;border-radius:11px;background:rgba(16,18,30,.88);border:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:5px;}
.gl-card.cleared{border-color:rgba(74,222,128,.45);background:rgba(34,197,94,.08);}
.gl-card.final{border-color:rgba(255,209,102,.52);background:rgba(255,159,67,.1);}
.gl-card-top{display:flex;align-items:center;gap:6px;}
.gl-ic{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);border:1px solid color-mix(in srgb,var(--gc,#ff9f43) 45%,transparent);color:var(--gc,#ff9f43);flex:0 0 28px;}
.gl-ic .ic{width:16px;height:16px;}
.gl-num{font:900 10px/1 ui-monospace,Menlo,monospace;color:var(--gc,#ffd166);}
.gl-cname{font-size:12.5px;font-weight:900;color:#fff7ec;}
.gl-cond{font-size:10.5px;line-height:1.42;color:#ffd6c4;min-height:30px;}
.gl-cfoot{display:flex;align-items:center;justify-content:space-between;font-size:10px;color:#9db1cc;margin-top:auto;}
.gl-cfoot b{color:#ffd166;}
.gl-foot{display:flex;align-items:center;gap:10px;padding-top:3px;}
.gl-desc{font-size:11px;color:#c9d6e8;margin-right:auto;}
.gl-start{padding:9px 20px;border-radius:10px;border:1px solid rgba(255,209,102,.72);background:linear-gradient(135deg,#ff7849,#ffd166);color:#140c08;font-size:13px;font-weight:900;cursor:pointer;}
.gl-start:hover{filter:brightness(1.08);}
.gl-btn{padding:7px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#e2ecf8;font-size:11.5px;font-weight:800;cursor:pointer;}
#glad-hud{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:26;pointer-events:none;display:none;align-items:center;gap:12px;padding:7px 16px;border-radius:12px;background:rgba(22,8,14,.92);border:1px solid rgba(255,90,54,.62);box-shadow:0 10px 32px rgba(0,0,0,.62);font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#fff4e6;}
#glad-hud.show{display:inline-flex;}
.gl-h-bout{font:900 13px/1 ui-monospace,Menlo,monospace;color:#ffd166;}
.gl-h-champ{font-size:12.5px;font-weight:900;color:#ff8da6;}
.gl-h-conds{display:flex;align-items:center;gap:7px;font:900 11px/1 ui-monospace,Menlo,monospace;}
.gl-h-chip{padding:3px 7px;border-radius:6px;background:rgba(255,255,255,.07);border:1px solid rgba(255,159,67,.42);color:#ffe4be;}
.gl-h-chip.ok{border-color:#4ade80;background:rgba(34,197,94,.2);color:#bbf7d0;}
.gl-h-chip.warn{border-color:#f87171;background:rgba(239,68,68,.22);color:#fecaca;}
`;

export class GladiatorContractsMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.state = null;
    this._starting = false;
    this._baseMaxHp = 100;
    this._baseMaxDashes = 2;
    this.records = this._loadRecords();
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_GLADIATOR__ = this;
  }
  _loadRecords() {
    try {
      const p = JSON.parse(localStorage.getItem(GLADIATOR_SAVE_KEY) || "null");
      return {
        clears: Math.max(0, Math.floor(Number(p?.clears) || 0)),
        bestBout: Math.max(0, Math.floor(Number(p?.bestBout) || 0)),
        bestSec: Number(p?.bestSec) > 0 ? +Number(p.bestSec).toFixed(1) : 0,
        totalRuns: Math.max(0, Math.floor(Number(p?.totalRuns) || 0)),
      };
    } catch { return { clears: 0, bestBout: 0, bestSec: 0, totalRuns: 0 }; }
  }
  _saveRecords() {
    try { localStorage.setItem(GLADIATOR_SAVE_KEY, JSON.stringify(this.records)); } catch {}
  }
  _injectStyles() {
    if (document.getElementById("glad-style")) return;
    const st = document.createElement("style");
    st.id = "glad-style";
    st.textContent = GLAD_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("glad-hud")) {
      const hud = document.createElement("div");
      hud.id = "glad-hud";
      document.body.appendChild(hud);
      this.hudEl = hud;
    } else {
      this.hudEl = document.getElementById("glad-hud");
    }
    if (!document.getElementById("glad-overlay")) {
      const ov = document.createElement("div");
      ov.id = "glad-overlay";
      ov.className = "overlay hidden";
      ov.innerHTML = `
        <div class="gl-modal">
          <header class="gl-head">
            <div>
              <div class="gl-kicker">十连精英角斗</div>
              <h2 class="gl-title">裂渊角斗合约榜</h2>
            </div>
            <div class="gl-head-right">
              <span class="gl-pill">最高连胜 <b id="gl-best-bout">0 / 10</b></span>
              <span class="gl-pill">十连制霸 <b id="gl-clears">0 次</b></span>
              <button id="gl-close" class="gl-x" type="button" title="关闭">×</button>
            </div>
          </header>
          <div id="gl-grid" class="gl-grid"></div>
          <footer class="gl-foot">
            <span class="gl-desc">连续挑战十名指定精英冠军，每场附加逐步升级的苛刻合约条件；任意一场违约或倒下即终止。十连全胜额外斩获 +360 ✦ 星尘与龙炉史诗材料！</span>
            <button id="gl-back-btn" class="gl-btn" type="button">返回</button>
            <button id="gl-start-btn" class="gl-start" type="button">签下合约 · 开启十连战</button>
          </footer>
        </div>`;
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("glad-overlay");
    }
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      if (e.target?.closest?.("#gl-start-btn")) { this.start(); return; }
      if (e.target?.closest?.("#gl-close") || e.target?.closest?.("#gl-back-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__GLADIATOR_HOOKED__ || !g.events?.on) return;
    g.__GLADIATOR_HOOKED__ = true;

    g.events.on("start", () => {
      if (!this._starting && this.active) this.abort(false);
    });
    g.events.on("title", () => {
      if (this.active) this.abort(false);
    });
    g.events.on("parry", () => {
      if (!this.active || !this.state || this.state.finished) return;
      this.state.boutParries++;
      this._syncHud();
    });
    g.events.on("hurt", () => {
      if (!this.active || !this.state || this.state.finished) return;
      this.state.boutHitsTaken++;
      const spec = GLADIATOR_BOUTS[this.state.boutIdx];
      if (spec?.rules?.noHit) {
        this._finish(false, "违反无伤合约（本场受击）");
      }
    });
    g.events.on("step", ({ dt }) => {
      if (this.active && this.state && !this.state.finished && g.mode === "playing") {
        this._update(dt);
      }
    });
  }

  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open() {
    window.__STARBLADE_HUB__?.toggle?.(false);
    document.getElementById("title-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.renderBoard();
    return this.records;
  }
  close() {
    this.overlay?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.remove("hidden");
  }

  renderBoard() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    $("gl-best-bout").textContent = `${this.records.bestBout} / ${GLADIATOR_TOTAL_BOUTS}`;
    $("gl-clears").textContent = `${this.records.clears} 次`;
    $("gl-grid").innerHTML = GLADIATOR_BOUTS.map(b => {
      const cleared = this.records.bestBout >= b.bout;
      return `<article class="gl-card${cleared ? " cleared" : ""}${b.bout === 10 ? " final" : ""}" data-gl-bout="${b.bout}" style="--gc:${b.color}">
        <div class="gl-card-top">
          <span class="gl-ic">${iconSvg(b.icon)}</span>
          <div>
            <div class="gl-num">第 ${b.bout} / 10 场</div>
            <div class="gl-cname">${b.champion}</div>
          </div>
        </div>
        <div class="gl-cond">${b.condText}</div>
        <div class="gl-cfoot">
          <span>${cleared ? "已征服" : `条件 ×${ruleCountOf(b)}`}</span>
          <b>+${b.rewardShards} ✦</b>
        </div>
      </article>`;
    }).join("");
  }

  start(seed = null) {
    const g = this.game;
    try {
      window.__STARBLADE_TUTORIAL__?.stop?.(false);
      window.__STARBLADE_DOJO__?.stop?.(false, false);
      window.__STARBLADE_BOSSRUSH__?.abort?.();
      window.__STARBLADE_HORDE__?.stop?.(false);
      window.__STARBLADE_FURNACE_DEFENSE__?.abort?.(false);
      window.__STARBLADE_HUB__?.toggle?.(false);
    } catch {}

    this.overlay?.classList.add("hidden");
    this._starting = true;
    this.active = true;
    this.state = createGladiatorState();

    g.startRun(false, false, "gladiator", seed);
    g.sandbox = false;
    g.endless = false;
    g.waveDelay = 0;
    this._baseMaxHp = Math.max(100, g.player.maxHp || 100);
    this._baseMaxDashes = Math.max(2, g.player.maxDashes || 2);
    this._starting = false;

    this.records.totalRuns++;
    this._saveRecords();

    this._spawnBout(0);
    this.hudEl?.classList.add("show");
    return this.state;
  }

  abort(returnHome = false) {
    this.active = false;
    this.hudEl?.classList.remove("show");
    if (returnHome) this.game.returnToTitle();
  }

  _spawnBout(idx) {
    const g = this.game;
    const st = this.state;
    const spec = GLADIATOR_BOUTS[idx];
    st.boutIdx = idx;
    st.boutElapsed = 0;
    st.boutParries = 0;
    st.boutMaxCombo = 0;
    st.boutHitsTaken = 0;
    st.transitionTimer = 0;

    g.enemies = [];
    g.bullets = [];
    g.mines = [];
    g.waveDelay = 0;
    const terrain = createStageTerrain(spec.layout || "boss_pillars", g.arenaW, g.arenaH);
    g.pillars = terrain.pillars || [];
    g.barrels = terrain.barrels || [];

    const p = g.player;
    p.x = g.arenaW * 0.35;
    p.y = g.arenaH * 0.55;
    p.vx = 0; p.vy = 0;
    p.dashTimer = 0;
    p.invuln = 0.6;

    // Apply strict per-bout contract restrictions!
    const r = spec.rules || {};
    if (r.oneHp) {
      p.maxHp = 1; p.hp = 1; p.shieldReady = false; p.revivesLeft = 0;
    } else {
      p.maxHp = this._baseMaxHp; p.hp = this._baseMaxHp;
    }
    if (r.noDash) {
      p.maxDashes = 0; p.dashes = 0; p.dashRecharge = 0;
    } else {
      p.maxDashes = this._baseMaxDashes; p.dashes = this._baseMaxDashes; p.dashRecharge = 0;
    }
    if (r.noUlt) {
      p.energy = 0;
      g.buffers.ult = 0;
    }

    const cx = g.arenaW * 0.68, cy = g.arenaH * 0.48;
    const champ = createEnemy(spec.enemyType, cx, cy, spec.scale, { elite: true });
    champ.elite = true;
    champ.affix = { id: `glad_${spec.bout}`, label: `角斗精英 · ${spec.champion}`, color: spec.color };
    champ.hp = Math.round(champ.hp * 1.45);
    champ.maxHp = champ.hp;
    champ.gladiatorChampion = true;
    st.championId = champ.id;
    g.enemies = [champ];
    g.enemyGrid?.rebuild?.(g.enemies);

    g.camX = g.arenaW * 0.52;
    g.camY = g.arenaH * 0.52;
    g.vfx?.addRing?.(cx, cy, 150, spec.color, 7, 0.38);
    g.vfx?.addText?.(cx, cy - 68, `第 ${spec.bout}/10 场 · ${spec.champion}`, spec.color, 21, -34, 1.15);
    g.events?.emit?.("gladiator:bout_start", { bout: spec.bout, champion: spec.champion, rules: spec.rules });
    this._syncHud();
  }

  _update(dt) {
    const g = this.game;
    const st = this.state;
    const spec = GLADIATOR_BOUTS[st.boutIdx];
    const r = spec.rules || {};
    const p = g.player;

    g.waveDelay = 0;
    st.totalElapsed += dt;

    // Inter-bout breather before spawning next designated elite
    if (st.transitionTimer > 0) {
      st.transitionTimer -= dt;
      if (st.transitionTimer <= 0) {
        this._spawnBout(st.boutIdx + 1);
      }
      return;
    }

    st.boutElapsed += dt;
    if ((g.combo || 0) > st.boutMaxCombo) st.boutMaxCombo = g.combo;

    // Continuously enforce active restrictions during the bout!
    if (r.noDash) { p.maxDashes = 0; p.dashes = 0; p.dashRecharge = 0; g.buffers.dash = 0; }
    if (r.noUlt) { p.energy = 0; g.buffers.ult = 0; }
    if (r.oneHp && p.hp > 1) { p.maxHp = 1; p.hp = 1; }

    if (r.timeLimit && st.boutElapsed > r.timeLimit) {
      this._finish(false, `超时未击杀（限 ${r.timeLimit} 秒）`);
      return;
    }

    // Check if the designated elite champion (and any summoned minions) are defeated!
    const champAlive = g.enemies.some(e => e && e.hp > 0 && e.gladiatorChampion);
    if (!champAlive) {
      // Clear any leftover summoner adds cleanly
      g.enemies = [];
      const verdict = evaluateBoutCompletion(st, spec);
      if (!verdict.ok) {
        this._finish(false, verdict.reason);
        return;
      }
      st.boutsCleared = spec.bout;
      st.shardsEarned += spec.rewardShards;
      g.runShards += spec.rewardShards;
      g.meta?.addShards?.(spec.rewardShards);
      if (st.boutsCleared > this.records.bestBout) {
        this.records.bestBout = st.boutsCleared;
        this._saveRecords();
      }
      g.audio?.playUpgradePick?.();
      g.vfx?.addRing?.(p.x, p.y, 130, "#4ade80", 6, 0.35);
      g.vfx?.addText?.(p.x, p.y - 62, `第 ${spec.bout} 场合约达成! +${spec.rewardShards} ✦`, "#4ade80", 20, -42, 0.95);
      g.events?.emit?.("gladiator:bout_clear", { bout: spec.bout, champion: spec.champion, rewardShards: spec.rewardShards });

      if (spec.bout >= GLADIATOR_TOTAL_BOUTS) {
        this._finish(true, "");
      } else {
        st.transitionTimer = 0.85;
      }
      return;
    }

    this._syncHud();
  }

  _finish(victory, failReason = "") {
    const g = this.game;
    const st = this.state;
    st.finished = true;
    st.victory = victory;
    st.failReason = failReason;
    this.active = false;
    this.hudEl?.classList.remove("show");

    if (st.boutsCleared > this.records.bestBout) this.records.bestBout = st.boutsCleared;
    if (victory) {
      this.records.clears++;
      const t = +st.totalElapsed.toFixed(1);
      if (!this.records.bestSec || t < this.records.bestSec) this.records.bestSec = t;
      g.runShards += 360;
      g.meta?.addShards?.(360);
      window.__STARBLADE_FOUNDRY__?.store?.addMaterials?.({ molten_core: 4, titan_rivet: 3, dragon_ember: 2 });
      if (window.__STARBLADE_LEGACY__?.store && g.weapon?.id) {
        window.__STARBLADE_LEGACY__.store.recordVictory(g.weapon.id, {
          mode: "角斗合约10连胜",
          score: st.shardsEarned * 25 + 6000,
          kills: 10,
          maxCombo: g.stats.maxCombo || 0,
          parries: g.stats.parries || 0,
          runSec: st.totalElapsed,
          grade: "S",
        });
      }
    }
    this._saveRecords();

    g.mode = victory ? "victory" : "gameover";
    const sum = g._buildSummary();
    sum.stage = victory
      ? "角斗合约 10/10 · 十连制霸"
      : `角斗合约止步第 ${st.boutIdx + 1}/10 场 · ${failReason || "战败"}`;
    g.ui?.syncMeta?.(g.meta);
    g.ui?.showEnd?.(victory, sum);
    g.events?.emit?.("gladiator:finish", { victory, boutsCleared: st.boutsCleared, failReason });
  }

  _syncHud() {
    if (!this.hudEl || !this.state) return;
    const st = this.state;
    const spec = GLADIATOR_BOUTS[st.boutIdx];
    const r = spec.rules || {};
    const chips = [];
    if (r.timeLimit) {
      const left = Math.max(0, r.timeLimit - st.boutElapsed);
      chips.push(`<span class="gl-h-chip${left <= 6 ? " warn" : ""}">限时 ${left.toFixed(1)} 秒</span>`);
    }
    if (r.oneHp) chips.push(`<span class="gl-h-chip warn">1 点生命绝境</span>`);
    if (r.noHit) chips.push(`<span class="gl-h-chip${st.boutHitsTaken === 0 ? " ok" : " warn"}">无伤</span>`);
    if (r.noDash) chips.push(`<span class="gl-h-chip warn">禁冲刺</span>`);
    if (r.noUlt) chips.push(`<span class="gl-h-chip warn">禁奥义</span>`);
    if (r.minParries) {
      const done = st.boutParries >= r.minParries;
      chips.push(`<span class="gl-h-chip${done ? " ok" : ""}">弹反 ${st.boutParries}/${r.minParries}</span>`);
    }
    if (r.minCombo) {
      const done = st.boutMaxCombo >= r.minCombo;
      chips.push(`<span class="gl-h-chip${done ? " ok" : ""}">连击 ${st.boutMaxCombo}/${r.minCombo}</span>`);
    }

    this.hudEl.innerHTML = `
      <span class="gl-h-bout">角斗 ${spec.bout}/${GLADIATOR_TOTAL_BOUTS}</span>
      <span class="gl-h-champ">${spec.champion}</span>
      <span class="gl-h-conds">${chips.join("")}</span>`;
  }
}
