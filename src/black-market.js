// Mid-Run Black Market Tactical Shop (Press [B] anytime during a run to buy rare & cursed relics!)
import { iconSvg } from "./icons.js";

export const MARKET_ITEMS = [
  {
    id: "medkit",
    name: "紧急纳米急救舱",
    tag: "即时回复",
    icon: "heart",
    color: "#1ed760",
    cost: 25,
    desc: "立刻恢复 +50 生命，并清空周围敌方弹幕。",
    buy(g) {
      if (!g.difficulty?.oneHit) g.player.hp = Math.min(g.player.maxHp, g.player.hp + 50);
      for (let i = g.bullets.length - 1; i >= 0; i--) if (!g.bullets[i].friendly) g.bullets.splice(i, 1);
      g.vfx.addRing(g.player.x, g.player.y, 180, "#1ed760", 7, 0.38);
    },
  },
  {
    id: "supercharge",
    name: "星核瞬满电容",
    tag: "爆发补给",
    icon: "nova",
    color: "#38f2ff",
    cost: 30,
    desc: "立刻将星核充能至满格，并回满全部冲刺次数。",
    buy(g) {
      g.player.energy = 100;
      g.player.dashes = g.player.maxDashes;
      g.vfx.addRing(g.player.x, g.player.y, 150, "#38f2ff", 6, 0.35);
    },
  },
  {
    id: "reroll_pack",
    name: "星核重铸芯片包",
    tag: "构筑神物",
    icon: "comet",
    color: "#f5c451",
    cost: 25,
    desc: "立刻获得 +3 次过关强化重随机会。",
    buy(g) {
      g.rerollsLeft = (g.rerollsLeft || 0) + 3;
    },
  },
  {
    id: "cursed_pact",
    name: "狂战血契",
    tag: "高危诅咒",
    icon: "clash",
    color: "#ff3b6b",
    cost: 40,
    once: true,
    desc: "最大生命 -25%，全伤害 +55% 且移速 +18%。",
    buy(g) {
      const p = g.player;
      if (!g.difficulty?.oneHit) {
        p.maxHp = Math.max(25, Math.round(p.maxHp * 0.75));
        p.hp = Math.min(p.hp, p.maxHp);
      }
      p.dmgMult *= 1.55;
      p.speedMult *= 1.18;
      g.vfx.addFlash("#ff3b6b", 0.32, 0.16);
    },
  },
  {
    id: "tesla_core",
    name: "雷神超导核心",
    tag: "传奇圣物",
    icon: "lightning",
    color: "#c084fc",
    cost: 55,
    once: true,
    desc: "每 2.4 秒向附近 4 名敌军倾泻连锁闪电。",
    buy(g) {
      g.player.__teslaCore = (g.player.__teslaCore || 0) + 1;
    },
  },
  {
    id: "chrono_chip",
    name: "永恒超频芯片",
    tag: "传奇圣物",
    icon: "sprint",
    color: "#f5c451",
    cost: 55,
    once: true,
    desc: "本局攻速 +22%、冲刺上限 +1、暴击率 +18%。",
    buy(g) {
      const p = g.player;
      p.atkSpeedMult += 0.22;
      p.maxDashes += 1;
      p.dashes = p.maxDashes;
      p.critChance += 0.18;
    },
  },
];

export class BlackMarketShop {
  constructor(game) {
    this.game = game;
    this.open = false;
    this.boughtOnce = new Set();
    this.teslaCd = 2.4;
    this._mountDom();
    window.addEventListener("keydown", e => {
      if (e.code === "KeyB" && !this.game.world?.active && (this.game.mode === "playing" || this.open)) {
        e.preventDefault();
        this.toggle();
      } else if (e.code === "Escape" && this.open) {
        this.toggle(false);
      }
    });
  }

  reset() {
    this.boughtOnce.clear();
    this.teslaCd = 2.4;
    this.toggle(false);
  }

  _mountDom() {
    if (document.getElementById("sbx-market-overlay")) return;
    const el = document.createElement("div");
    el.id = "sbx-market-overlay";
    el.className = "sbx-overlay sbx-hidden";
    el.innerHTML = `
      <div class="sbx-modal" style="width:min(880px,94vw)">
        <div class="sbx-header">
          <div class="sbx-header-top">
            <div class="sbx-title-wrap">
              <small>随身战术黑市 · 按 B 随时呼出</small>
              <h3>暗网星尘黑市</h3>
            </div>
            <div class="sbx-header-right">
              <strong id="sbx-bm-shards" style="color:#f5c451;font-size:15px;padding:5px 11px;border-radius:9px;background:rgba(245,196,81,.12);border:1px solid rgba(245,196,81,.36)">✦ 0</strong>
              <button type="button" class="sbx-close" id="sbx-bm-close" title="关闭">✕</button>
            </div>
          </div>
        </div>
        <div class="sbx-body" id="sbx-bm-body"></div>
      </div>
    `;
    document.body.appendChild(el);
    this.overlay = el;
    el.querySelector("#sbx-bm-close").addEventListener("click", () => this.toggle(false));
    el.addEventListener("click", e => { if (e.target === el) this.toggle(false); });
  }

  toggle(force) {
    const next = typeof force === "boolean" ? force : !this.open;
    if (next && this.game.mode !== "playing") return;
    this.open = next;
    this.overlay.classList.toggle("sbx-hidden", !this.open);
    if (this.open) {
      this.prevMode = this.game.mode;
      this.game.mode = "paused";
      this.game.audio?.setSlowMo?.(true);
      this.render();
    } else if (this.game.mode === "paused") {
      this.game.mode = "playing";
      this.game.audio?.setSlowMo?.(this.game.slowMoTimer > 0);
    }
  }

  render() {
    const shards = this.game.meta?.data?.shards ?? 0;
    const bal = this.overlay.querySelector("#sbx-bm-shards");
    if (bal) bal.textContent = `持有星尘 ✦ ${shards}`;
    const host = this.overlay.querySelector("#sbx-bm-body");
    host.innerHTML = `
      <div class="sbx-grid-3">
        ${MARKET_ITEMS.map(it => {
          const soldOut = it.once && this.boughtOnce.has(it.id);
          const canBuy = !soldOut && shards >= it.cost;
          return `
            <div class="sbx-card${soldOut ? " active-gold" : ""}">
              <div class="sbx-swatch" style="background:${it.color}"></div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="width:28px;height:28px;border-radius:8px;flex:0 0 28px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);border:1px solid ${it.color}55;color:${it.color}">${iconSvg(it.icon || "nova")}</span>
                <strong style="flex:1;min-width:0">${it.name}</strong>
                <span class="sbx-tag" style="color:${it.color};white-space:nowrap">${it.tag}</span>
              </div>
              <p>${it.desc}</p>
              <button type="button" class="sbx-btn ${soldOut ? "ghost" : "gold"}" data-bm="${it.id}" ${canBuy ? "" : "disabled"}>
                ${soldOut ? "✓ 已装备" : `购买 · ✦ ${it.cost}`}
              </button>
            </div>
          `;
        }).join("")}
      </div>
      <div style="margin-top:12px;font-size:11px;color:#94a3b8;display:flex;justify-content:space-between;align-items:center">
        <span>试炼战斗中随时按 <kbd>B</kbd> 打开黑市 · 购买效果即时生效</span>
        <span>按 <kbd>ESC</kbd> 返回战斗</span>
      </div>
    `;
    host.querySelectorAll("[data-bm]").forEach(btn => {
      btn.addEventListener("click", () => this.buyItem(btn.dataset.bm));
    });
  }

  buyItem(id) {
    const it = MARKET_ITEMS.find(x => x.id === id);
    if (!it) return;
    if (it.once && this.boughtOnce.has(id)) return;
    if (!this.game.meta || this.game.meta.data.shards < it.cost) return;
    this.game.meta.data.shards -= it.cost;
    this.game.meta.save();
    this.game.ui?.syncMeta?.(this.game.meta);
    if (it.once) this.boughtOnce.add(id);
    it.buy(this.game);
    this.game.audio?.playSynergy?.();
    this.game.ui?.showToast?.(`黑市交易完成：${it.name}`, it.desc, it.color);
    this.render();
  }

  update(dt) {
    const g = this.game;
    if (g.mode !== "playing" || !g.player?.__teslaCore) return;
    this.teslaCd -= dt;
    if (this.teslaCd <= 0 && g.enemies.length > 0) {
      this.teslaCd = 2.4;
      const targets = [...g.enemies]
        .filter(e => e.hp > 0)
        .sort((a, b) => Math.hypot(a.x - g.player.x, a.y - g.player.y) - Math.hypot(b.x - g.player.x, b.y - g.player.y))
        .slice(0, 4);
      if (targets.length) {
        g.audio?.playLightning?.();
        let px = g.player.x, py = g.player.y;
        for (const t of targets) {
          g.vfx.addBolt(px, py, t.x, t.y, "#f5c451", 4, 0.25);
          g.damageEnemy(t, Math.round(38 * g.player.dmgMult), true, 0, 0, false);
          px = t.x; py = t.y;
        }
      }
    }
  }
}
