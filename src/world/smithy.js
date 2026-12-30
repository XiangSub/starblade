// V0067 永久成长 · 雨港修刀铺（老铁）：消耗星尘永久锻造兵器伤害、生命上限、星核、弹反、攻速与暴击；展示全作永久能力与成长总览，冒险模式绝不出现随机三选一！
import { iconSvg } from "../icons.js";
import { FOLK } from "./city-data.js";
import { CITY_SECRETS } from "./city-mechanics.js";
import { WEAPON_TREES } from "./move-tree.js";
import { keeperPoster } from "./keeper-art.js";

export const FORGE_UPGRADES = [
  {
    id: "blade",
    name: "星刃淬火",
    icon: "blade",
    color: "#ff7a2e",
    maxRank: 5,
    costs: [40, 65, 95, 130, 175],
    perRankText: "每级永久 +8% 兵器基础伤害",
    applyStep(p) { p.dmgMult = Number((p.dmgMult + 0.08).toFixed(4)); },
  },
  {
    id: "armor",
    name: "纳米内甲",
    icon: "heart",
    color: "#5ef2c2",
    maxRank: 5,
    costs: [35, 60, 90, 125, 165],
    perRankText: "每级永久 +12 最大生命上限",
    applyStep(p) { p.maxHp += 12; p.hp = Math.min(p.maxHp, p.hp + 12); },
  },
  {
    id: "energy",
    name: "星核扩容",
    icon: "nova",
    color: "#ffd166",
    maxRank: 4,
    costs: [45, 75, 110, 150],
    perRankText: "每级永久 +12% 充能效率与 +12 初始星核",
    applyStep(p) {
      p.energyGainMult = Number(((p.energyGainMult || 1) + 0.12).toFixed(4));
      p.energy = Math.min(100, (p.energy || 0) + 12);
    },
  },
  {
    id: "parry",
    name: "太刀见切",
    icon: "parry",
    color: "#38f2ff",
    maxRank: 4,
    costs: [50, 80, 115, 155],
    perRankText: "每级永久弹反窗口 +18 毫秒、伤害 +3%",
    applyStep(p) {
      p.parryWindowBonus = Number(((p.parryWindowBonus || 0) + 0.018).toFixed(4));
      p.dmgMult = Number((p.dmgMult + 0.03).toFixed(4));
    },
  },
  {
    id: "haste",
    name: "疾风轻刃",
    icon: "rapid",
    color: "#60a5fa",
    maxRank: 4,
    costs: [45, 75, 110, 150],
    perRankText: "每级永久 +6% 攻击速度与 +4% 移动速度",
    applyStep(p) {
      p.atkSpeedMult = Number(((p.atkSpeedMult || 1) + 0.06).toFixed(4));
      p.speedMult = Number(((p.speedMult || 1) + 0.04).toFixed(4));
    },
  },
  {
    id: "crit",
    name: "裂渊开锋",
    icon: "lightning",
    color: "#c084fc",
    maxRank: 4,
    costs: [50, 85, 125, 170],
    perRankText: "每级永久 +5% 暴击率与 +12% 暴击倍率",
    applyStep(p) {
      p.critChance = Number(((p.critChance || 0.12) + 0.05).toFixed(4));
      p.critMult = Number((p.critMult + 0.12).toFixed(4));
    },
  },
];

const SMITHY_CSS = `
.sbsm-overlay{
  position:fixed;inset:0;z-index:51;display:none;align-items:center;justify-content:center;padding:24px;
  background:rgba(6,7,16,.78);backdrop-filter:blur(6px);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
}
.sbsm-overlay.open{display:flex}
.sbsm-panel{
  width:min(960px,95vw);max-height:90vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;
  background:linear-gradient(155deg,rgba(12,18,36,.98),rgba(6,10,20,.99));
  border:1.5px solid rgba(245,196,81,.52);box-shadow:0 26px 72px rgba(0,0,0,.9),0 0 32px rgba(245,196,81,.14);
  color:#f5f7ff;
}
.sbsm-head{
  display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 20px;
  border-bottom:1px solid rgba(245,196,81,.22);background:linear-gradient(90deg,rgba(245,196,81,.12),rgba(56,242,255,.05));
}
.sbsm-head-left{display:flex;align-items:center;gap:12px;min-width:0}
.sbsm-av{width:52px;height:52px;border-radius:11px;border:1.5px solid rgba(245,196,81,.55);background:#070d1c;object-fit:cover;flex:none}
.sbsm-title{display:flex;align-items:center;gap:10px;font-size:19px;font-weight:900;color:#fff}
.sbsm-title .ic{width:20px;height:20px;color:#ffd166}
.sbsm-sub{font-size:12px;color:#cbd5e1;margin-top:2px;font-weight:600}
.sbsm-right{display:flex;align-items:center;gap:10px}
.sbsm-shards{
  padding:6px 13px;border-radius:999px;background:rgba(255,209,102,.15);border:1px solid rgba(255,209,102,.55);
  color:#ffe082;font:900 13px/1 ui-monospace,monospace;
}
.sbsm-close{
  border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.07);color:#fff;
  border-radius:9px;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;
}
.sbsm-summary{
  display:flex;flex-wrap:wrap;gap:8px;padding:11px 20px;
  background:rgba(255,255,255,.03);border-bottom:1px solid rgba(255,255,255,.08);
}
.sbsm-pill{
  font-size:11.5px;font-weight:800;padding:4px 10px;border-radius:999px;
  background:rgba(56,242,255,.1);border:1px solid rgba(56,242,255,.32);color:#ccf9ff;
}
.sbsm-pill.gold{background:rgba(255,209,102,.12);border-color:rgba(255,209,102,.42);color:#ffe082}
.sbsm-pill.mint{background:rgba(94,242,194,.12);border-color:rgba(94,242,194,.4);color:#8effdc}
.sbsm-pill.lock{background:rgba(148,163,184,.08);border-color:rgba(148,163,184,.26);color:#a9bdd8}
.sbsm-grid{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;padding:14px 20px 18px;
}
.sbsm-card{
  display:flex;flex-direction:column;gap:8px;padding:13px 15px;border-radius:13px;
  background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.13);
}
.sbsm-card.maxed{border-color:rgba(94,242,194,.45);background:rgba(94,242,194,.07)}
.sbsm-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sbsm-name{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:900;color:#fff}
.sbsm-name .ic{width:18px;height:18px;flex:none}
.sbsm-lv{font:900 12px/1 ui-monospace,monospace;color:#ffd166}
.sbsm-desc{font-size:12px;color:#cbd5e1;line-height:1.4;margin:0}
.sbsm-pips{display:flex;gap:5px}
.sbsm-pip{flex:1;height:6px;border-radius:99px;background:rgba(148,163,184,.24);border:1px solid rgba(148,163,184,.22)}
.sbsm-pip.on{background:linear-gradient(90deg,#ff7a2e,#ffd166);box-shadow:0 0 8px rgba(255,209,102,.55)}
.sbsm-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px}
.sbsm-bonus{font-size:11.5px;color:#94a3b8;font-weight:700}
.sbsm-btn{
  border:1px solid rgba(255,209,102,.65);background:linear-gradient(135deg,rgba(255,122,46,.32),rgba(255,209,102,.22));
  color:#fff;border-radius:8px;padding:6px 13px;font-size:12px;font-weight:900;cursor:pointer;
}
.sbsm-btn:disabled{opacity:.45;cursor:not-allowed}
.sbsm-btn.done{border-color:rgba(94,242,194,.5);background:rgba(94,242,194,.16);color:#5ef2c2;opacity:1}
`;

export class BladesmithForge {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.open = false;
    this._injectStyles();
    this._mountDom();
    this._bindKeys();
    window.__STARBLADE_SMITHY__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (!s.smithy || typeof s.smithy !== "object") s.smithy = {};
    return s.smithy;
  }

  rankOf(id) {
    return Math.max(0, Number(this._ensureSave()[id] || 0));
  }

  // 主线让玩家来淬火时，头一次不收钱：钱先花在别处的人也走得下去
  get firstIsFree() { return this.adv.story?.current?.id === "smith" && !FORGE_UPGRADES.some(item => this.rankOf(item.id)); }

  costOf(item) {
    const r = this.rankOf(item.id);
    if (r >= item.maxRank) return null;
    return this.firstIsFree ? 0 : item.costs[r];
  }

  applyPermanentUpgrades() {
    const p = this.game?.player;
    if (!p) return;
    for (const item of FORGE_UPGRADES) {
      const r = Math.min(item.maxRank, this.rankOf(item.id));
      for (let i = 0; i < r; i++) item.applyStep(p);
    }
  }

  forge(id) {
    const item = FORGE_UPGRADES.find(o => o.id === id);
    if (!item) return false;
    const rank = this.rankOf(id);
    if (rank >= item.maxRank) return false;
    const free = this.firstIsFree;
    const cost = this.costOf(item);
    const shards = this.game.meta?.data?.shards || 0;
    if (shards < cost) {
      this.game.audio?.playWarning?.();
      this.game.ui?.showToast?.("星尘不足", `需要 ${cost}✦，当前仅 ${shards}✦`, "#ff6b81");
      return false;
    }
    this.game.meta.data.shards -= cost;
    this.game.meta.save?.();
    this._ensureSave()[id] = rank + 1;
    item.applyStep(this.game.player);
    this.adv._persist();
    this.game.audio?.playSynergy?.();
    const p = this.game.player;
    this.game.vfx?.addRing?.(p.x, p.y, 170, item.color, 7, 0.45);
    if (free && this.open) this.firstResult = item;
    else this.game.ui?.showToast?.(`锻造完成：${item.name} ${rank + 1} 级`, `永久生效 · ${item.perRankText}`, item.color);
    this.render(id);
    return true;
  }

  _injectStyles() {
    if (document.getElementById("sbsm-style")) return;
    const st = document.createElement("style");
    st.id = "sbsm-style";
    st.textContent = SMITHY_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (!document.getElementById("sbsm-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbsm-overlay";
      ov.className = "sbsm-overlay";
      ov.addEventListener("click", e => { if (e.target === ov) this.toggle(false); });
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("sbsm-overlay");
    }
  }

  _bindKeys() {
    window.addEventListener("keydown", e => {
      if (!this.open) return;
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(false);
      }
    }, true);
  }

  toggle(force) {
    const next = typeof force === "boolean" ? force : !this.open;
    this.firstResult = null;
    this.open = next;
    if (next) {
      this.game.duelIntro?.hide?.();
      this.adv.dialogue?.close?.();
      this.adv.sideQuests?.toggleBoard?.(false);
      this.adv.shop?.toggle?.(false);
      this.game._clearInputs?.();
      this.overlay?.classList.add("open");
      this.render();
    } else {
      this.overlay?.classList.remove("open");
    }
  }

  render(selectedId) {
    if (!this.overlay) return;
    const s = this.adv.save, p = this.game.player;
    const free = this.firstIsFree, result = this.firstResult;
    const shards = this.game.meta?.data?.shards || 0;
    const movesCount = Object.values(s.moveTree || {}).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
    const totalMoves = Object.values(WEAPON_TREES).reduce((n, list) => n + list.length, 0);
    const totalForgeLv = FORGE_UPGRADES.reduce((n, item) => n + this.rankOf(item.id), 0);
    const maxForgeLv = FORGE_UPGRADES.reduce((n, item) => n + item.maxRank, 0);

    this.overlay.innerHTML = `
      <div class="sbsm-panel${free ? " first-forge" : ""}">
        <div class="sbsm-head">
          <div class="sbsm-head-left">
            <img class="sbsm-av" src="${keeperPoster("bladesmith")}" alt="老铁" draggable="false">
            <div>
              <div class="sbsm-title">老铁的修刀铺</div>
              <div class="sbsm-sub">锻好的本事永久有效，倒下也不会丢 · 已锻 ${totalForgeLv} / ${maxForgeLv}</div>
            </div>
          </div>
          <div class="sbsm-right">
            <span class="sbsm-shards">持有星尘 ✦ ${shards}</span>
            <button type="button" class="sbsm-close" id="sbsm-close">离开 [ESC]</button>
          </div>
        </div>
        <div class="sbsm-summary">
          <span class="sbsm-pill mint">最大生命 ${Math.round(p.maxHp)}</span>
          <span class="sbsm-pill gold">刃伤倍率 ${Number((p.dmgMult * 100).toFixed(1))}%</span>
          ${free || result ? "" : `
          <span class="sbsm-pill">已习招式 ${movesCount}/${totalMoves}</span>
          <span class="sbsm-pill">秘宝 ${(s.secrets || []).length}/${CITY_SECRETS.length}</span>
          <span class="sbsm-pill ${s.grapple ? "mint" : "lock"}">${s.grapple ? "已获：电磁抓钩" : "未获：电磁抓钩"}</span>
          <span class="sbsm-pill mint">已获：破墙重击</span>
          <span class="sbsm-pill mint">已获：磁力手</span>
          <span class="sbsm-pill mint">已获：潜行背刺</span>`}
        </div>
        ${result ? `
        <section class="forge-result">
          <div class="forge-label">首次淬火完成</div>
          <h3>${iconSvg(result.icon)}${result.name}　1 级</h3>
          <p role="status">${result.perRankText.replace("每级永久", "永久")} · 未消耗星尘</p>
          <p>下一站 · 向西南走，到码头仓库</p>
          <div class="forge-actions">
            <button type="button" id="forge-return">回到雨港</button>
            <button type="button" id="forge-more">查看星尘价格</button>
          </div>
        </section>` : `
        <div class="sbsm-grid">
          ${free ? '<div class="forge-brief"><strong class="forge-label">首次淬火</strong>任选一项免费升级，之后锻造需要星尘。</div>' : ""}
          ${FORGE_UPGRADES.map(item => {
            const rank = this.rankOf(item.id);
            const maxed = rank >= item.maxRank;
            const cost = this.costOf(item);
            const canBuy = !maxed && shards >= cost;
            return `
              <div class="sbsm-card ${maxed ? "maxed" : ""}">
                <div class="sbsm-top">
                  <span class="sbsm-name">${iconSvg(item.icon)}<span>${item.name}</span></span>
                  <span class="sbsm-lv">${rank} / ${item.maxRank} 级</span>
                </div>
                <p class="sbsm-desc">${item.perRankText}</p>
                <div class="sbsm-pips">
                  ${Array.from({ length: item.maxRank }, (_, i) => `<span class="sbsm-pip ${i < rank ? "on" : ""}"></span>`).join("")}
                </div>
                <div class="sbsm-foot">
                  <span class="sbsm-bonus">${maxed ? "已满级" : cost ? (canBuy ? "永久生效" : `还差 ${cost - shards} 星尘`) : "永久生效"}</span>
                  <button type="button" class="sbsm-btn ${maxed ? "done" : ""}" data-forge-id="${item.id}" aria-label="${item.name} · ${maxed ? "已满级" : cost ? `锻造需要 ${cost} 星尘` : "免费淬火"}" ${!canBuy ? "disabled" : ""}>
                    ${maxed ? "已满级" : cost ? `锻造 · ${cost}✦` : "免费淬火"}
                  </button>
                </div>
              </div>
            `;
          }).join("")}
        </div>`}
      </div>
    `;
    // 连点选项时结果页已经出现，第二下不要误触返回、进入付费列表或移走键盘焦点。
    if (result) {
      const panel = this.overlay.querySelector(".sbsm-panel");
      for (const event of ["mousedown", "click"]) panel.addEventListener(event, e => {
        if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); }
      }, true);
    }
    this.overlay.querySelector("#forge-return")?.addEventListener("click", () => this.toggle(false));
    this.overlay.querySelector("#forge-more")?.addEventListener("click", () => {
      this.firstResult = null;
      this.render();
    });
    if (this.open) {
      const target = result ? "#forge-return" : selectedId ? `[data-forge-id="${selectedId}"]:enabled` : "[data-forge-id]:enabled";
      (this.overlay.querySelector(target) || this.overlay.querySelector("#sbsm-close")).focus({ preventScroll: true });
    }
    this.overlay.querySelector("#sbsm-close")?.addEventListener("click", () => this.toggle(false));
    this.overlay.querySelectorAll("[data-forge-id]").forEach(btn => {
      btn.addEventListener("click", e => { if (e.detail <= 1) this.forge(btn.dataset.forgeId); });
    });
  }
}

export const SMITHY_NPC = FOLK.bladesmith;
