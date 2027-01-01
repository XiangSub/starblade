// V0054: Skybridge Market Shop — Permanent Adventure Upgrades & Supplies (NO random 3-choice roguelike cards!)
import { remapKey, actionLabel, inputText } from "../settings.js";
// Uses vector icons from icons.js; persists purchases in adventure.save.bought so they carry across deaths & reloads.

import { iconSvg } from "../icons.js";
import { CITY_W, CITY_H } from "./city-data.js";
import { ACTIVE_ITEMS } from "./active-items.js";
import { showReceipt, guardRepeatClicks } from "./keeper-ui.js";
import { keeperPoster } from "./keeper-art.js";

export const SHOP_STOCK = [
  {
    id: "armor_plate",
    name: "黑市纳米护板",
    icon: "dodge",
    color: "#5ef2c2",
    max: 3,
    costs: [60, 95, 135],
    desc: "最大生命永久 +25，买下就回满。",
    apply(adv, game) {
      game.player.maxHp += 25;
      game.player.hp = game.player.maxHp;
    },
  },
  {
    id: "blade_hone",
    name: "星刃高频淬火石",
    icon: "blade",
    color: "#38f2ff",
    max: 3,
    costs: [75, 115, 160],
    desc: "武器伤害永久 +12%，打首领也算。",
    apply(adv, game) {
      game.player.dmgMult *= 1.12;
    },
  },
  {
    id: "dash_boots",
    name: "磁浮残影推进靴",
    icon: "sprint",
    color: "#c084fc",
    max: 1,
    costs: [110],
    desc: "体力永久多一段：能多冲刺一次，也跑得更久。",
    apply(adv, game) {
      game.player.maxDashes += 1;
      game.player.dashes = game.player.maxDashes;
    },
  },
  {
    id: "parry_core",
    name: "金芒看破共鸣核",
    icon: "parry",
    color: "#f5c451",
    max: 1,
    costs: [120],
    desc: "弹反窗口与右键恢复 +25%，暴击率永久 +8%。",
    apply(adv, game) {
      game.player.parryWindowMult = (game.player.parryWindowMult || 1) * 1.25;
      game.player.critChance = (game.player.critChance || 0.1) + 0.08;
    },
  },
  {
    id: "market_map",
    name: "裂渊城全区情报图",
    icon: "comet",
    color: "#ffb347",
    max: 1,
    costs: [45],
    desc: "整张城区地图立刻全亮，钥匙、存档点和城门都标出来。",
    apply(adv) {
      for (let cy = 0; cy < Math.ceil(CITY_H / 100); cy++) {
        for (let cx = 0; cx < Math.ceil(CITY_W / 100); cx++) {
          adv.seen.add(cy * 40 + cx);
        }
      }
      adv._persist();
    },
  },
  {
    id: "med_vial",
    name: "集市星露急救剂",
    icon: "heart",
    color: "#ff5fa2",
    max: 999,
    repeatable: true,
    costs: [25],
    desc: "立即回满生命和星核，仅本次生效。",
    full: p => p.hp >= p.maxHp && p.energy >= 100,
    apply(adv, game) {
      game.player.hp = game.player.maxHp;
      game.player.energy = 100;
    },
  },
];

const PLATE_COST = SHOP_STOCK.find(item => item.id === "armor_plate").costs[0];

const SHOP_CSS = `
.sbmkt-overlay{
  position:fixed;inset:0;z-index:48;display:none;align-items:center;justify-content:center;padding:20px;
  background:rgba(6,8,18,.78);backdrop-filter:blur(8px);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
}
.sbmkt-overlay.open{display:flex}
.sbmkt-modal{
  width:min(880px,94vw);max-height:90vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;
  background:linear-gradient(155deg,rgba(12,18,36,.98),rgba(6,10,20,.99));
  border:1.5px solid rgba(245,196,81,.50);box-shadow:0 28px 80px rgba(0,0,0,.88),0 0 36px rgba(56,242,255,.12);
  color:#f4f7ff;
}
.sbmkt-head{
  display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 20px;
  border-bottom:1px solid rgba(245,196,81,.2);background:linear-gradient(90deg,rgba(245,196,81,.1),rgba(56,242,255,.04));
}
.sbmkt-head-left{display:flex;align-items:center;gap:12px;min-width:0}
.sbmkt-av{width:50px;height:50px;border-radius:11px;border:1.5px solid rgba(255,179,71,.55);background:#070d1c;object-fit:cover;flex:none}
.sbmkt-head h3{margin:0;font-size:18px;font-weight:900;color:#fff}
.sbmkt-head small{display:block;font-size:10.5px;letter-spacing:.14em;color:#ffb347;font-weight:900;margin-bottom:2px}
.sbmkt-shards{font:900 15px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#f5c451}
.sbmkt-close{
  width:34px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.18);
  background:rgba(255,255,255,.06);color:#fff;font-size:15px;font-weight:900;cursor:pointer;
}
.sbmkt-close:hover{border-color:#ff5fa2;color:#ff5fa2}
.sbmkt-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:11px;padding:18px 20px}
.sbmkt-grid.items{grid-template-columns:repeat(4,1fr);gap:9px;padding:14px 18px}
.sbmkt-tabs{display:flex;gap:8px;padding:10px 20px 0;background:rgba(255,179,71,.04);border-bottom:1px solid rgba(255,255,255,.08)}
.sbmkt-tab{
  border:0;border-bottom:2.5px solid transparent;background:transparent;color:#94a3b8;
  padding:7px 14px 9px;font:800 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;cursor:pointer;
}
.sbmkt-tab.on{color:#ffd166;border-bottom-color:#ffb347}
.sbmkt-btn-row{display:flex;gap:6px;margin-top:auto}
.sbmkt-equip{
  border:1px solid rgba(56,242,255,.45);border-radius:10px;padding:7px 8px;font-size:11.5px;font-weight:800;cursor:pointer;
  background:rgba(56,242,255,.1);color:#8df7ff;white-space:nowrap;
}
.sbmkt-equip.on{background:rgba(94,242,194,.2);border-color:#5ef2c2;color:#5ef2c2;cursor:default}
.sbmkt-grid.tree{display:block;padding:12px 18px 16px}
.sbmt-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap}
.sbmt-pills{display:flex;gap:6px;flex-wrap:wrap}
.sbmt-wp{
  display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;cursor:pointer;
  border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#cbd5e1;font-size:11.5px;font-weight:800;
}
.sbmt-wp.on{border-color:var(--wc);background:rgba(56,242,255,.13);color:#fff}
.sbmt-wp small{font:800 10px/1 ui-monospace,monospace;color:#ffd166}
.sbmt-total{font:800 11.5px/1 ui-monospace,monospace;color:#5ef2c2}
.sbmt-tree{position:relative;display:flex;flex-direction:column;gap:16px}
.sbmt-lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0}
.sbmt-row{position:relative;z-index:1;display:grid;gap:12px;justify-content:center}
.sbmt-row.r1{grid-template-columns:255px}
.sbmt-row.r2{grid-template-columns:repeat(2,255px);gap:60px}
.sbmt-row.r3{grid-template-columns:repeat(3,1fr);gap:10px}
.sbmt-node{
  padding:9px 11px;border-radius:12px;background:rgba(12,15,28,.94);border:1.5px solid rgba(255,255,255,.13);
  display:flex;flex-direction:column;gap:5px;
}
.sbmt-node.owned{border-color:#5ef2c2;background:rgba(16,44,40,.92)}
.sbmt-node.ready{border-color:rgba(255,209,102,.65)}
.sbmt-node.locked{opacity:.66}
.sbmt-ntop{display:flex;align-items:center;gap:6px}
.sbmt-nic{width:20px;height:20px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);color:#ffd166}
.sbmt-nic .ic{width:13px;height:13px}
.sbmt-nname{font-size:12.5px;font-weight:900;color:#fff;flex:1}
.sbmt-tier{font:900 10px/1 ui-monospace,monospace;color:#94a3b8}
.sbmt-node p{margin:0;font-size:10.8px;color:#cbd5e1;line-height:1.35;min-height:29px}
.sbmt-btn{
  border:0;border-radius:8px;padding:5px 8px;font-size:11px;font-weight:900;cursor:pointer;
  background:linear-gradient(135deg,#ffd166,#ff9f43);color:#1a0d04;
}
.sbmt-btn.owned{background:rgba(94,242,194,.18);color:#5ef2c2;cursor:default}
.sbmt-btn.locked,.sbmt-btn:disabled:not(.owned){background:rgba(148,163,184,.16);color:#94a3b8;cursor:not-allowed}
.sbmkt-grid.wardrobe{display:block;padding:12px 18px 16px}
.sbgr-wrap{display:flex;flex-direction:column;gap:8px}
.sbgr-summary{font-size:11.5px;color:#94a3b8;padding:6px 10px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
.sbgr-summary strong{color:#ffd166}
.sbgr-row{display:grid;grid-template-columns:68px 1fr;gap:8px;align-items:stretch}
.sbgr-slot{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
  border-radius:10px;background:rgba(255,179,71,.08);border:1px solid rgba(255,179,71,.3);color:#ffd166;font-size:12px;font-weight:900;
}
.sbgr-slot .ic{width:17px;height:17px}
.sbgr-list{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.sbgr-card{
  padding:7px 9px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);
  display:flex;flex-direction:column;gap:4px;
}
.sbgr-card.on{border-color:#5ef2c2;background:rgba(94,242,194,.1)}
.sbgr-head{display:flex;align-items:center;gap:6px}
.sbgr-sw{width:14px;height:14px;border-radius:50%;border:0;flex-shrink:0}
.sbgr-name{font-size:12px;font-weight:900;color:#fff;white-space:nowrap}
.sbgr-trait{font-size:10.5px;color:#cbd5e1;line-height:1.3;min-height:26px}
.sbgr-trait em{display:block;font-style:normal;color:#ffb38a}
.sbgr-btn{
  border:0;border-radius:7px;padding:5px 7px;font-size:10.8px;font-weight:900;cursor:pointer;
  background:linear-gradient(135deg,#ffd166,#ff9f43);color:#1a0d04;margin-top:auto;
}
.sbgr-btn.own{background:rgba(56,242,255,.16);color:#8df7ff}
.sbgr-btn.on{background:rgba(94,242,194,.2);color:#5ef2c2;cursor:default}
.sbgr-btn:disabled:not(.on){background:rgba(30,41,59,.88);border:1px solid rgba(148,163,184,.22);color:#94a3b8;cursor:not-allowed}
.sbmkt-equip:disabled{background:rgba(30,41,59,.72);border-color:rgba(148,163,184,.2);color:#64748b;cursor:not-allowed}
.sbmkt-card{
  padding:13px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);
  display:flex;flex-direction:column;gap:7px;
}
.sbmkt-card.maxed{border-color:rgba(94,242,194,.45);background:rgba(94,242,194,.07)}
.sbmkt-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sbmkt-name{display:flex;align-items:center;gap:7px;font-weight:900;font-size:13.5px;color:#fff}
.sbmkt-ic{width:24px;height:24px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,.07)}
.sbmkt-ic .ic{width:15px;height:15px}
.sbmkt-rank{font:900 11px/1 ui-monospace,monospace;color:#ffb347}
.sbmkt-card p{margin:0;font-size:11.5px;color:#cbd5e1;line-height:1.45;flex:1}
.sbmkt-buy{
  margin-top:auto;border:0;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:900;cursor:pointer;
  background:linear-gradient(135deg,#ffb347,#ff8c38);color:#1a0d04;
}
.sbmkt-buy.done{background:rgba(94,242,194,.16);color:#5ef2c2;cursor:default}
.sbmkt-buy:disabled{opacity:.4;cursor:not-allowed}
.sbmkt-prompt{
  position:fixed;left:50%;bottom:calc(76px + var(--prompt-lift,0px));transform:translateX(-50%);z-index:24;
  display:none;align-items:center;gap:10px;padding:8px 16px;border-radius:999px;
  background:rgba(22,12,30,.92);border:1.5px solid rgba(255,179,71,.75);color:#fff;
  font:800 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  box-shadow:0 12px 30px rgba(0,0,0,.6),0 0 20px rgba(255,179,71,.28);cursor:pointer;
}
.sbmkt-prompt.show{display:inline-flex}
.sbmkt-prompt .ic{width:16px;height:16px;color:#ffb347}
`;

export class MarketShop {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.open = false;
    this.nearKeeper = false;
    this.tab = "gear";
    this._injectStyles();
    this._mountDom();
    this._bindKeys();
    window.__STARBLADE_MARKET_SHOP__ = this;
  }

  _injectStyles() {
    if (document.getElementById("sbmkt-style")) return;
    const st = document.createElement("style");
    st.id = "sbmkt-style";
    st.textContent = SHOP_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (!document.getElementById("sbmkt-prompt")) {
      const p = document.createElement("button");
      p.id = "sbmkt-prompt";
      p.type = "button";
      p.className = "sbmkt-prompt";
      p.innerHTML = `${iconSvg("blade")}<span></span>`;
      p.addEventListener("click", () => this.toggle(true));
      document.body.appendChild(p);
      this.promptEl = p;
    } else {
      this.promptEl = document.getElementById("sbmkt-prompt");
    }

    if (!document.getElementById("sbmkt-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbmkt-overlay";
      ov.className = "sbmkt-overlay";
      ov.innerHTML = `
        <div class="sbmkt-modal">
          <div class="sbmkt-head">
            <div class="sbmkt-head-left">
              <img class="sbmkt-av" src="${keeperPoster("shopkeeper")}" alt="老陈" draggable="false">
              <div>
                <h3>老陈的集市商铺</h3>
                <small>买下的装备永久有效，倒下也不会丢</small>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:14px">
              <span id="sbmkt-shards" class="sbmkt-shards">✦ 0</span>
              <button type="button" class="sbmkt-close" id="sbmkt-close">离开 [ESC]</button>
            </div>
          </div>
          <div class="sbmkt-tabs">
            <button type="button" class="sbmkt-tab on" data-sbmkt-tab="gear">永久装备</button>
            <button type="button" class="sbmkt-tab" data-sbmkt-tab="items">道具</button>
            <button type="button" class="sbmkt-tab" data-sbmkt-tab="tree">兵器招式</button>
            <button type="button" class="sbmkt-tab" data-sbmkt-tab="wardrobe">装备外观</button>
          </div>
          <div id="sbmkt-grid" class="sbmkt-grid"></div>
        </div>
      `;
      document.body.appendChild(ov);
      this.overlay = ov;
      guardRepeatClicks(ov.querySelector("#sbmkt-grid"));
      ov.querySelector("#sbmkt-close").addEventListener("click", () => this.toggle(false));
      ov.addEventListener("click", e => { if (e.target === ov) this.toggle(false); });
      ov.querySelectorAll("[data-sbmkt-tab]").forEach(btn => {
        btn.addEventListener("click", () => { this.tab = btn.dataset.sbmktTab; this.render(); });
      });
    } else {
      this.overlay = document.getElementById("sbmkt-overlay");
    }
  }

  _bindKeys() {
    window.addEventListener("keydown", e => {
      if (!this.adv.active || this.game.mode !== "playing") return;
      if (e.code === "Escape" && this.open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(false);
      } else if (remapKey(e.code) === "KeyG" && !e.repeat && this.nearKeeper && (this.open || (!this.adv.isModalOpen?.() && this.adv.down <= 0))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(!this.open);
      }
    }, true);
  }

  getBoughtCount(id) {
    const b = this.adv.save.bought || {};
    return b[id] || 0;
  }

  getCost(item) {
    const cnt = this.getBoughtCount(item.id);
    return item.costs[Math.min(cnt, item.costs.length - 1)];
  }

  applyOwnedPermanentUpgrades() {
    const g = this.game;
    const bought = this.adv.save.bought || {};
    const armor = bought.armor_plate || 0;
    const hone = bought.blade_hone || 0;
    const boots = bought.dash_boots || 0;
    const parry = bought.parry_core || 0;
    if (armor > 0) { g.player.maxHp += armor * 25; g.player.hp = g.player.maxHp; }
    if (hone > 0) g.player.dmgMult *= Math.pow(1.12, hone);
    if (boots > 0) { g.player.maxDashes += boots; g.player.dashes = g.player.maxDashes; }
    if (parry > 0) {
      g.player.parryWindowMult = (g.player.parryWindowMult || 1) * 1.25;
      g.player.critChance = (g.player.critChance || 0.1) + 0.08;
    }
  }

  setProximity(isNear) {
    this.nearKeeper = !!isNear && this.adv.active && this.game.mode === "playing" && !this.adv.mapOpen;
    this.promptEl?.classList.toggle("show", this.nearKeeper && !this.open);
    if (this.nearKeeper && this.promptEl) {
      const key = actionLabel("interact");
      const text = `天桥集市商店 · 老陈　[${key}] 或点击进入`;
      if (this.promptEl.textContent !== text) this.promptEl.querySelector("span").textContent = text;
    }
    if (!this.nearKeeper && this.open) this.toggle(false);
  }

  get firstGear() {
    return this.adv.story?.current?.id === "shop" && !Object.keys(this.adv.save.bought || {}).length;
  }

  toggle(force) {
    const next = typeof force === "boolean" ? force : !this.open;
    if (next && (!this.adv.active || this.game.mode !== "playing")) return;
    this.open = next;
    this.overlay?.classList.toggle("open", this.open);
    this.promptEl?.classList.toggle("show", this.nearKeeper && !this.open);
    if (this.open) {
      if (this.firstGear) this.tab = "gear";
      this.game.duelIntro?.hide?.();
      if (!this.adv.save.shopVisited) {
        this.adv.save.shopVisited = true;
        this.adv._persist();
      }
      this.game._clearInputs?.();
      this.render();
      if (this.firstGear) {
        const target = this.overlay.querySelector("[data-shop-buy]:enabled:not([data-shop-buy=med_vial])");
        (target || this.overlay.querySelector("#sbmkt-close")).focus({ preventScroll: true });
      }
    }
  }

  render(receipt) {
    const shards = this.game.meta?.data?.shards ?? 0;
    this.overlay.querySelector('[data-sbmkt-tab="items"]').textContent = `道具（按 ${actionLabel("active")} 用）`;
    this.overlay.querySelector("#sbmkt-close").textContent = inputText("离开 [ESC]");
    const bal = this.overlay.querySelector("#sbmkt-shards");
    if (bal) bal.textContent = `持有星尘 ✦ ${shards}`;
    this.overlay.querySelectorAll("[data-sbmkt-tab]").forEach(b => b.classList.toggle("on", b.dataset.sbmktTab === this.tab));
    const grid = this.overlay.querySelector("#sbmkt-grid");
    if (receipt) {
      const { item, cost } = receipt;
      grid.innerHTML = '<section class="keeper-result"></section>';
      showReceipt(grid.firstElementChild, {
        id: "shop", label: "整装待发 · 已购入", item, title: item.name,
        effect: `${item.desc}　消耗 ${cost} 星尘 · 剩余 ${shards}`,
        next: "沿灯笼主街向东，赶走收保护费的人", leave: "回到集市", more: "继续逛店",
        onLeave: () => this.toggle(false),
        onMore: () => { this.render(); this.overlay.querySelector('[data-sbmkt-tab="gear"]').focus(); },
      });
      return;
    }
    grid.classList.toggle("items", this.tab === "items");
    grid.classList.toggle("tree", this.tab === "tree");
    grid.classList.toggle("wardrobe", this.tab === "wardrobe");

    if (this.tab === "wardrobe") {
      this.adv.gear?.renderShopPanel(grid, () => this.render());
      return;
    }

    if (this.tab === "tree") {
      this.adv.moveTree?.renderShopPanel(grid, () => this.render());
      return;
    }

    if (this.tab === "items") {
      const ai = this.adv.items;
      const eq = ai?.getEquippedId();
      grid.innerHTML = ACTIVE_ITEMS.map(it => {
        const cnt = ai?.getCount(it.id) || 0;
        const full = cnt >= it.max;
        const canBuy = !full && shards >= it.cost;
        const isEq = eq === it.id;
        return `
          <div class="sbmkt-card${isEq ? " maxed" : ""}">
            <div class="sbmkt-top">
              <span class="sbmkt-name">
                <span class="sbmkt-ic">${iconSvg(it.icon)}</span>
                <span>${it.name}</span>
              </span>
              <span class="sbmkt-rank">${cnt} / ${it.max}</span>
            </div>
            <p>${it.desc}</p>
            <div class="sbmkt-btn-row">
              <button type="button" class="sbmkt-buy${full ? " done" : ""}" style="flex:1" data-item-buy="${it.id}" ${canBuy ? "" : "disabled"}>
                ${full ? "已满载" : `购买 · ✦ ${it.cost}`}
              </button>
              <button type="button" class="sbmkt-equip${isEq ? " on" : ""}" data-item-eq="${it.id}" ${cnt <= 0 && !isEq ? "disabled" : ""}>
                ${isEq ? "已装备" : cnt > 0 ? "装备" : "未持有"}
              </button>
            </div>
          </div>
        `;
      }).join("");
      grid.querySelectorAll("[data-item-buy]").forEach(btn => {
        btn.addEventListener("click", () => { if (ai?.buyItem(btn.dataset.itemBuy)) this.render(); });
      });
      grid.querySelectorAll("[data-item-eq]").forEach(btn => {
        btn.addEventListener("click", () => { ai?.equip(btn.dataset.itemEq); this.render(); });
      });
      return;
    }

    const first = this.firstGear;
    const hint = shards < PLATE_COST
      ? "星尘不够买护板，直接离店也能继续主线。"
      : "买一件永久装备或情报图。急救剂只补充生命和星核。";
    const brief = first ? `<div class="keeper-brief"><strong class="keeper-label">整装待发</strong>${hint}</div>` : "";
    grid.innerHTML = brief + SHOP_STOCK.map(item => {
      const cnt = this.getBoughtCount(item.id);
      const maxed = !item.repeatable && cnt >= item.max;
      const cost = this.getCost(item);
      const full = item.full?.(this.game.player);
      const canBuy = !maxed && !full && shards >= cost;
      const action = maxed ? "已永久拥有" : full ? "生命与星核已满"
        : canBuy ? `购买 · ${cost}✦` : `${cost}✦ · 还差 ${cost - shards} 星尘`;
      const rankTxt = item.repeatable ? "随时补给" : `${cnt} / ${item.max}`;
      return `
        <div class="sbmkt-card${maxed ? " maxed" : ""}">
          <div class="sbmkt-top">
            <span class="sbmkt-name">
              <span class="sbmkt-ic">${iconSvg(item.icon)}</span>
              <span>${item.name}</span>
            </span>
            <span class="sbmkt-rank">${rankTxt}</span>
          </div>
          <p>${item.desc}</p>
          <button type="button" class="sbmkt-buy${maxed ? " done" : ""}" data-shop-buy="${item.id}" aria-label="${item.name} · ${action}" ${canBuy ? "" : "disabled"}>
            ${action}
          </button>
        </div>
      `;
    }).join("");
    grid.querySelectorAll("[data-shop-buy]").forEach(btn => {
      btn.addEventListener("click", () => this.buy(btn.dataset.shopBuy));
    });
  }

  buy(id) {
    const item = SHOP_STOCK.find(x => x.id === id);
    if (!item || item.full?.(this.game.player)) return false;
    const cnt = this.getBoughtCount(id);
    if (!item.repeatable && cnt >= item.max) return false;
    const cost = this.getCost(item);
    if (!this.game.meta || this.game.meta.data.shards < cost) return false;

    const first = this.open && this.tab === "gear" && this.firstGear && !item.repeatable;
    if (!this.adv.buy(cost, save => { if (!item.repeatable) save.bought = { ...save.bought, [id]: cnt + 1 }; })) return false;
    item.apply(this.adv, this.game);
    this.game.audio?.playSynergy?.();
    this.game.vfx?.addRing?.(this.game.player.x, this.game.player.y, 140, item.color, 6, 0.36);
    if (first) this.render({ item, cost });
    else {
      this.game.ui?.showToast?.(`已购入：${item.name}`, item.desc, item.color);
      this.render();
      if (this.open && this.tab === "gear") {
        const button = this.overlay.querySelector(`[data-shop-buy="${id}"]:enabled`);
        (button || this.overlay.querySelector("#sbmkt-close")).focus({ preventScroll: true });
      }
    }
    return true;
  }
}
