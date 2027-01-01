// V0046 主动道具槽：按 C 使用，Shift+C 或点击槽位切换，含烟雾、诱饵、医疗针等 8 种战术道具，均可在天桥集市商店购得，靶场无限试用！
import { remapKey, actionLabel } from "../settings.js";
import { iconSvg } from "../icons.js";
import { glow } from "./city.js";
import { isReady } from "./pacing.js";
import { dashSilhouette } from "./ronin.js";

const TAU = Math.PI * 2;
const DECOY = { life: 3.8, dmg: 125, radius: 175 };

export const ACTIVE_ITEMS = [
  { id: "smoke",          name: "影遁烟雾弹",   icon: "dodge",     color: "#a855f7", cost: 25, max: 5, cd: 3.8, desc: "原地释放 5.5 秒浓雾隐身区，打断巡逻警戒，随时绕后背刺！" },
  { id: "decoy",          name: "全息诱饵信标", icon: "nova",      color: "#38f2ff", cost: 30, max: 5, cd: 4.5, desc: "投放你的全息幻影，引开周边敌人 3.8 秒，结束时爆炸，伤害 125。" },
  { id: "med_stim",       name: "纳米医疗针",   icon: "heart",     color: "#5ef2c2", cost: 30, max: 5, cd: 2.8, desc: "立刻回复 55% 最大生命（至少 +55）并附带 0.5 秒无敌护膜。" },
  { id: "emp_grenade",    name: "超频电磁雷",  icon: "lightning", color: "#f5c451", cost: 35, max: 5, cd: 4.8, desc: "26 米内释放电磁脉冲：清敌弹、麻痹 2.4 秒并造成 75 破韧伤。" },
  { id: "cryo_mine",      name: "液氮霜冻雷",   icon: "frost",     color: "#9be8ff", cost: 30, max: 5, cd: 4.0, desc: "脚下布设液氮冰雷，触发 19 米冰爆（110 伤害 + 冻结缓速）。" },
  { id: "overdrive_cell", name: "星核过载电池", icon: "comet",     color: "#ff5fa2", cost: 40, max: 4, cd: 5.5, desc: "瞬间补充 +55 能量、补满体力，并进入 5 秒狂热攻速状态。" },
  { id: "cluster_bomb",   name: "热熔集束炸弹", icon: "bomb",      color: "#ff7a2e", cost: 35, max: 5, cd: 4.2, desc: "朝瞄准方向抛掷集束爆弹，0.45 秒后炸出 145 伤害与强力击退。" },
  { id: "aegis_capsule",  name: "光盾护膜胶囊", icon: "parry",     color: "#ffd166", cost: 40, max: 4, cd: 6.5, desc: "展开 2.2 秒绝对光盾并立刻将周围 18 米内的敌弹震反为金色反击弹。" },
];

const ITEM_CSS = `
.sbact-hud{
  position:fixed;left:22px;bottom:22px;z-index:22;display:none;align-items:center;gap:10px;
  padding:8px 13px;border-radius:14px;cursor:pointer;user-select:none;
  background:linear-gradient(145deg,rgba(12,16,32,.92),rgba(8,10,22,.94));
  border:1.5px solid rgba(56,242,255,.45);box-shadow:0 10px 28px rgba(0,0,0,.65);
  color:#f4f7ff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  transition:border-color .15s,transform .12s;
}
.sbact-hud.show{display:flex}
.sbact-hud:hover{border-color:#ffd166;transform:translateY(-1px)}
.sbact-key{
  min-width:24px;height:24px;padding:0 6px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;
  background:rgba(255,209,102,.18);border:1px solid rgba(255,209,102,.7);color:#ffe082;
  font:900 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
}
.sbact-ic{
  width:32px;height:32px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;
  background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);
}
.sbact-ic .ic{width:20px;height:20px}
.sbact-meta{display:flex;flex-direction:column;gap:2px;min-width:112px}
.sbact-name{font-size:12.5px;font-weight:900;color:#fff;white-space:nowrap}
.sbact-sub{font-size:10.5px;font-weight:700;color:#94a3b8;white-space:nowrap}
.sbact-cnt{
  font:900 15px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#5ef2c2;min-width:28px;text-align:right;
}
`;

export class ActiveItems {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.cd = 0;
    this.smokes = [];
    this.bombs = [];
    this.cryos = [];
    this.aegisTimer = 0;
    this.sandboxEquip = "smoke";
    this._injectStyles();
    this._mountHud();
    this._bindEvents();
    window.__STARBLADE_ITEMS__ = this;
  }

  _injectStyles() {
    if (document.getElementById("sbact-style")) return;
    const st = document.createElement("style");
    st.id = "sbact-style";
    st.textContent = ITEM_CSS;
    document.head.appendChild(st);
  }

  _mountHud() {
    if (!document.getElementById("sb-active-slot")) {
      const el = document.createElement("div");
      el.id = "sb-active-slot";
      el.className = "sbact-hud";
      el.addEventListener("click", () => this.cycleEquipped());
      document.body.appendChild(el);
      this.hudEl = el;
    } else {
      this.hudEl = document.getElementById("sb-active-slot");
    }
  }

  _bindEvents() {
    const g = this.game;
    window.addEventListener("keydown", e => {
      if (remapKey(e.code) !== "KeyC" || e.repeat || g.mode !== "playing") return;
      if (!this.adv.active && !g.sandbox) return;
      if (this.adv.active && (this.adv.blocksCombatInput || this.adv.lesson?.active)) return;
      if (!e.shiftKey && window.__STARBLADE_ICE_PLUNGE__?.wantsKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.shiftKey) this.cycleEquipped();
      else this.useEquipped();
    }, true);

    g.events.on("title", () => this._syncHud(false));
    g.events.on("start", () => this._syncHud());
    g.events.on("step", d => {
      if (!this.adv.active && g.sandbox) this.update(d.dt);
    });
    g.events.on("draw", d => {
      if (!this.adv.active && g.sandbox && !d.isBloom) {
        this.drawBelow(d.ctx, g.time);
        this.drawAbove(d.ctx, g.time);
      }
    });
  }

  resetArena() {
    this.smokes.length = 0;
    this.bombs.length = 0;
    this.cryos.length = 0;
    this.aegisTimer = 0;
    this.cd = 0;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (!s.items || typeof s.items !== "object") {
      s.items = { smoke: 1, med_stim: 1 };
    }
    if (!s.equippedItem || !ACTIVE_ITEMS.some(x => x.id === s.equippedItem)) {
      s.equippedItem = "smoke";
    }
    return s;
  }

  getCount(id) {
    if (this.game.sandbox && !this.adv.active) return 99;
    return this._ensureSave().items[id] || 0;
  }

  getEquippedId() {
    if (this.game.sandbox && !this.adv.active) return this.sandboxEquip;
    return this._ensureSave().equippedItem;
  }

  equip(id) {
    if (!ACTIVE_ITEMS.some(x => x.id === id)) return false;
    if (this.game.sandbox && !this.adv.active) {
      this.sandboxEquip = id;
    } else {
      const s = this._ensureSave();
      s.equippedItem = id;
      this.adv._persist();
    }
    this._syncHud();
    return true;
  }

  cycleEquipped() {
    const cur = this.getEquippedId();
    const isSb = this.game.sandbox && !this.adv.active;
    const pool = isSb ? ACTIVE_ITEMS : ACTIVE_ITEMS.filter(x => this.getCount(x.id) > 0);
    const list = pool.length ? pool : ACTIVE_ITEMS;
    const idx = list.findIndex(x => x.id === cur);
    const next = list[(idx + 1) % list.length];
    if (next) {
      this.equip(next.id);
      this.game.audio?.playPickup?.(false);
    }
    return next?.id;
  }

  buyItem(id) {
    const def = ACTIVE_ITEMS.find(x => x.id === id);
    if (!def) return false;
    const s = this._ensureSave();
    const cur = s.items[id] || 0;
    if (cur >= def.max) return false;
    if (!this.game.meta || this.game.meta.data.shards < def.cost) return false;
    const bought = this.adv.buy(def.cost, save => {
      save.items = { ...save.items, [id]: cur + 1 };
      if (!(save.items[save.equippedItem] > 0)) save.equippedItem = id;
    });
    if (!bought) return false;
    this.game.audio?.playPickup?.(true);
    this.game.ui?.showToast?.(`购入道具：${def.name}`, `当前持有 ×${s.items[id]} · 按 [${actionLabel("active")}] 随时使用`, def.color);
    this._syncHud();
    return true;
  }

  get inSmoke() {
    const p = this.game.player;
    return this.smokes.some(sm => Math.hypot(p.x - sm.x, p.y - sm.y) <= sm.r);
  }

  useEquipped(forceId = null) {
    const g = this.game, p = g.player;
    const id = forceId || this.getEquippedId();
    const def = ACTIVE_ITEMS.find(x => x.id === id);
    if (!def || this.cd > 0) return false;
    const isSb = g.sandbox && !this.adv.active;
    const cnt = this.getCount(id);
    if (!isSb && cnt <= 0) {
      g.audio?.playParryWhiff?.();
      g.vfx?.addText?.(p.x, p.y - 42, `${def.name}已用尽（集市商店可买）`, "#ff8da6", 16, -34, 1.1);
      return false;
    }

    if (!isSb) {
      const s = this._ensureSave();
      s.items[id] = Math.max(0, cnt - 1);
      this.adv._persist();
    }
    this.cd = def.cd;
    this._activateEffect(def);
    this._syncHud();
    return true;
  }

  _activateEffect(def) {
    const g = this.game, p = g.player;
    this._textSlot = ((this._textSlot || 0) + 1) % 3;
    g.vfx?.addText?.(p.x, p.y - 46 - this._textSlot * 24, `${def.name}!`, def.color, 19, -44, 0.95);

    if (def.id === "smoke") {
      this.smokes.push({ x: p.x, y: p.y, r: 165, life: 5.5, maxLife: 5.5 });
      p.invuln = Math.max(p.invuln || 0, 0.45);
      // Blind nearby non-Boss enemies so you can instantly drop aggro & stealth backstab!
      for (const e of g.enemies) {
        if (e.hp > 0 && !e.isBoss && !e.isLord && Math.hypot(e.x - p.x, e.y - p.y) < 280) {
          e.alert = false;
          e.lost = 0;
        }
      }
      g.audio?.playDash?.(true);
      g.vfx?.addRing?.(p.x, p.y, 165, "#a855f7", 7, 0.45);
      g.vfx?.spawnSparks?.(p.x, p.y, 20, "#c084fc", null, TAU, 80, 210);
    } else if (def.id === "decoy") {
      const dx = p.x + Math.cos(p.aimAngle || 0) * 68, dy = p.y + Math.sin(p.aimAngle || 0) * 68;
      const pos = this.adv.active && !this.adv.map.walkable(dx, dy, 18) ? { x: p.x, y: p.y } : { x: dx, y: dy };
      // 用引擎现成的诱饵：画主角剪影、敌人会转去打它、到点爆炸
      g.decoys.push({ silhouette: dashSilhouette(g, "#38f2ff"), x: pos.x, y: pos.y, angle: p.aimAngle || 0, timer: DECOY.life, maxTimer: DECOY.life, dmg: DECOY.dmg, r: DECOY.radius });
      g.audio?.playPickup?.(true);
      g.vfx?.addRing?.(pos.x, pos.y, 110, "#38f2ff", 5, 0.35);
    } else if (def.id === "med_stim") {
      const heal = Math.max(55, Math.round(p.maxHp * 0.55));
      p.hp = Math.min(p.maxHp, p.hp + heal);
      p.invuln = Math.max(p.invuln || 0, 0.55);
      g.audio?.playPickup?.(true);
      g.vfx?.addRing?.(p.x, p.y, 130, "#5ef2c2", 6, 0.4);
      g.vfx?.addText?.(p.x, p.y - 24, `+${heal} 生命`, "#5ef2c2", 22, -48, 1.0);
    } else if (def.id === "emp_grenade") {
      const R = 260;
      for (const b of g.bullets) {
        if (!b.friendly && Math.hypot(b.x - p.x, b.y - p.y) <= R) b.life = 0;
      }
      for (const e of g.enemies.slice()) {
        if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= R + e.r) {
          if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, 2.4);
          g.damageEnemy(e, 75, true, 0, 0, false);
        }
      }
      g.audio?.playShieldBreak?.();
      g.vfx?.addShake?.(10);
      g.vfx?.addRing?.(p.x, p.y, R, "#f5c451", 8, 0.42);
      g.vfx?.spawnSparks?.(p.x, p.y, 26, "#f5c451", null, TAU, 140, 360);
    } else if (def.id === "cryo_mine") {
      this.cryos.push({ x: p.x, y: p.y, r: 185, life: 3.0, arm: 0.25 });
      g.audio?.playPickup?.(false);
      g.vfx?.addRing?.(p.x, p.y, 70, "#9be8ff", 4, 0.3);
    } else if (def.id === "overdrive_cell") {
      p.energy = Math.min(100, (p.energy || 0) + 55);
      p.dashes = p.maxDashes;
      p.parryFrenzyTimer = Math.max(p.parryFrenzyTimer || 0, 5.0);
      g.audio?.playSynergy?.();
      g.vfx?.addRing?.(p.x, p.y, 150, "#ff5fa2", 7, 0.4);
      g.vfx?.spawnSparks?.(p.x, p.y, 24, "#ff5fa2", null, TAU, 110, 300);
    } else if (def.id === "cluster_bomb") {
      const ang = p.aimAngle || 0;
      let tx = p.x + Math.cos(ang) * 150, ty = p.y + Math.sin(ang) * 150;
      if (this.adv.active && !this.adv.map.walkable(tx, ty, 16)) {
        tx = p.x + Math.cos(ang) * 65; ty = p.y + Math.sin(ang) * 65;
      }
      this.bombs.push({ sx: p.x, sy: p.y, tx, ty, t: 0, dur: 0.45, r: 190 });
      g.audio?.playDash?.(false);
    } else if (def.id === "aegis_capsule") {
      this.aegisTimer = 2.4;
      p.invuln = Math.max(p.invuln || 0, 2.2);
      for (const b of g.bullets) {
        if (!b.friendly && Math.hypot(b.x - p.x, b.y - p.y) <= 175) {
          const a = Math.atan2(b.y - p.y, b.x - p.x);
          b.vx = Math.cos(a) * 680; b.vy = Math.sin(a) * 680;
          b.friendly = true; b.isCounter = true; b.color = "#ffd166"; b.dmg = Math.max(45, b.dmg * 2);
        }
      }
      g.audio?.playParry?.();
      g.vfx?.addRing?.(p.x, p.y, 175, "#ffd166", 7, 0.38);
    }
  }

  update(dt) {
    const g = this.game, p = g.player;
    if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
    if (this.aegisTimer > 0) this.aegisTimer = Math.max(0, this.aegisTimer - dt);

    // 1. Smoke clouds (suppress aggro inside!)
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      this.smokes[i].life -= dt;
      if (this.smokes[i].life <= 0) this.smokes.splice(i, 1);
    }

    // 2. Cryo Mines
    for (let i = this.cryos.length - 1; i >= 0; i--) {
      const cm = this.cryos[i];
      cm.arm = Math.max(0, cm.arm - dt);
      cm.life -= dt;
      const triggered = cm.arm <= 0 && g.enemies.some(e => e.hp > 0 && Math.hypot(e.x - cm.x, e.y - cm.y) <= 68 + e.r);
      if (triggered || cm.life <= 0) {
        this.cryos.splice(i, 1);
        g.audio?.playShieldBreak?.();
        g.vfx?.addShake?.(8);
        g.vfx?.addRing?.(cm.x, cm.y, cm.r, "#9be8ff", 8, 0.42);
        for (const e of g.enemies.slice()) {
          if (e.hp > 0 && Math.hypot(e.x - cm.x, e.y - cm.y) <= cm.r + e.r) {
            e.chillTimer = Math.max(e.chillTimer || 0, 3.5);
            if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, 1.6);
            g.damageEnemy(e, 110, true, 0, 0, false);
          }
        }
      }
    }

    // 3. Cluster Bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bm = this.bombs[i];
      bm.t += dt;
      if (bm.t >= bm.dur) {
        this.bombs.splice(i, 1);
        g.audio?.playWallSlam?.();
        g.audio?.playShieldBreak?.();
        g.vfx?.addShake?.(11);
        g.vfx?.addRing?.(bm.tx, bm.ty, bm.r, "#ff7a2e", 9, 0.44);
        g.vfx?.spawnSparks?.(bm.tx, bm.ty, 28, "#ffd166", null, TAU, 130, 360);
        for (const e of g.enemies.slice()) {
          if (e.hp > 0 && Math.hypot(e.x - bm.tx, e.y - bm.ty) <= bm.r + e.r) {
            const a = Math.atan2(e.y - bm.ty, e.x - bm.tx);
            g.damageEnemy(e, 145, true, Math.cos(a) * 540, Math.sin(a) * 540, true);
          }
        }
      }
    }

    this._syncHud();
  }

  _syncHud(forceVisible) {
    if (!this.hudEl) return;
    const g = this.game;
    const visible = typeof forceVisible === "boolean"
      ? forceVisible
      : (g.mode === "playing" && (this.adv.active || g.sandbox) && !(this.adv.active && (this.adv.blocksCombatInput || this.adv.lesson?.active || !isReady(g, "items"))));
    this.hudEl.classList.toggle("show", visible);
    if (!visible) return;

    const id = this.getEquippedId();
    const def = ACTIVE_ITEMS.find(x => x.id === id) || ACTIVE_ITEMS[0];
    const isSb = g.sandbox && !this.adv.active;
    const cnt = isSb ? "∞" : `×${this.getCount(id)}`;
    const key = actionLabel("active");
    const sub = this.cd > 0 ? `冷却 ${this.cd.toFixed(1)} 秒` : `Shift+${key} 换一个`;
    const sig = `${id}|${cnt}|${key}|${sub}`;
    if (this._lastHudSig === sig) return;
    this._lastHudSig = sig;
    this.hudEl.title = `点击切换主动道具 · 按 [${key}] 使用`;
    this.hudEl.style.borderColor = this.cd > 0 ? "rgba(148,163,184,.4)" : def.color;
    this.hudEl.innerHTML = `
      <span class="sbact-key"></span>
      <span class="sbact-ic" style="color:${def.color}">${iconSvg(def.icon)}</span>
      <span class="sbact-meta">
        <span class="sbact-name">${def.name}</span>
        <span class="sbact-sub"></span>
      </span>
      <span class="sbact-cnt" style="color:${cnt === "×0" ? "#ff6b81" : "#5ef2c2"}">${cnt}</span>
    `;
    this.hudEl.querySelector(".sbact-key").textContent = key;
    this.hudEl.querySelector(".sbact-sub").textContent = sub;
  }

  drawBelow(ctx, t) {
    ctx.save();
    // 1. Smoke Clouds (layered swirling stealth mist!)
    for (const sm of this.smokes) {
      const fade = Math.min(1, sm.life / 1.2);
      ctx.save();
      ctx.globalAlpha = 0.42 * fade;
      const q = ctx.createRadialGradient(sm.x, sm.y, 18, sm.x, sm.y, sm.r);
      q.addColorStop(0, "rgba(128, 72, 210, 0.9)");
      q.addColorStop(0.6, "rgba(58, 32, 108, 0.65)");
      q.addColorStop(1, "rgba(24, 16, 48, 0)");
      ctx.fillStyle = q;
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, TAU); ctx.fill();
      // Animated swirling smoke puffs
      for (let k = 0; k < 6; k++) {
        const a = t * 0.65 + k * (TAU / 6);
        const px = sm.x + Math.cos(a) * sm.r * 0.46, py = sm.y + Math.sin(a) * sm.r * 0.46;
        ctx.fillStyle = "rgba(192, 132, 252, 0.32)";
        ctx.beginPath(); ctx.arc(px, py, 44 + Math.sin(t * 3 + k) * 8, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 0.85 * fade;
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, t * 0.4, t * 0.4 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Cryo Mines on floor
    for (const cm of this.cryos) {
      ctx.fillStyle = "#162d42";
      ctx.strokeStyle = "#9be8ff";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cm.x, cm.y, 14, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(155,232,255,0.4)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(cm.x, cm.y, 56, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  drawAbove(ctx, t) {
    const p = this.game.player;
    ctx.save();
    // 1. Flying Cluster Bombs
    for (const bm of this.bombs) {
      const k = bm.t / bm.dur;
      const x = bm.sx + (bm.tx - bm.sx) * k, y = bm.sy + (bm.ty - bm.sy) * k - Math.sin(k * Math.PI) * 65;
      ctx.strokeStyle = "rgba(255, 122, 46, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(bm.tx, bm.ty, bm.r * k, 0, TAU); ctx.stroke();
      ctx.fillStyle = "#ff7a2e";
      ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
    }

    // 2. Golden Aegis Shield Aura around player
    if (this.aegisTimer > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 2.6);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i * (TAU / 6);
        const px = Math.cos(a) * 34, py = Math.sin(a) * 34;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}
