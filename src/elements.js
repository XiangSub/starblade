// V0110 元素底层：冰、火、雷、毒、光、暗六大元素共用一套附着、叠层、保鲜期、衰减、周期结算与反应注册规则，供后续各季构筑/兵器/首领直接复用。
import { fxRandom } from "./rng.js";

export const ELEMENT_IDS = Object.freeze(["ice", "fire", "lightning", "poison", "light", "dark"]);

export const ELEMENT_DEFS = Object.freeze({
  ice: Object.freeze({
    id: "ice", name: "冰", en: "ICE",
    color: "#38f2ff", ink: "#082f49",
    maxStacks: 10, holdSec: 2.4, decayPerSec: 1.6, tickSec: 0,
    bossRateMult: 0.65,
  }),
  fire: Object.freeze({
    id: "fire", name: "火", en: "FIRE",
    color: "#ff7a2e", ink: "#431407",
    maxStacks: 10, holdSec: 2.6, decayPerSec: 1.4, tickSec: 0.65,
    dotPerStack: 6, bossRateMult: 0.75,
  }),
  lightning: Object.freeze({
    id: "lightning", name: "雷", en: "LIGHTNING",
    color: "#f5c451", ink: "#422006",
    maxStacks: 10, holdSec: 2.2, decayPerSec: 1.8, tickSec: 0,
    vulnPerStack: 0.05, bossRateMult: 0.75,
  }),
  poison: Object.freeze({
    id: "poison", name: "毒", en: "POISON",
    color: "#34d399", ink: "#022c22",
    maxStacks: 10, holdSec: 3.6, decayPerSec: 0.9, tickSec: 0.75,
    dotPerStack: 4.5, bossRateMult: 0.80,
  }),
  light: Object.freeze({
    id: "light", name: "光", en: "LIGHT",
    color: "#fff3b0", ink: "#422006",
    maxStacks: 10, holdSec: 2.8, decayPerSec: 1.4, tickSec: 0,
    vulnPerStack: 0.04, energyPerHit: 1.2, bossRateMult: 0.80,
  }),
  dark: Object.freeze({
    id: "dark", name: "暗", en: "DARK",
    color: "#c084fc", ink: "#2e1065",
    maxStacks: 10, holdSec: 3.0, decayPerSec: 1.2, tickSec: 0,
    burstAtMax: 10, burstConsume: 5, burstDmg: 115, bossRateMult: 0.75,
  }),
});

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function getElementDef(id) {
  return ELEMENT_DEFS[id] || null;
}

export function ensureElementState(target) {
  if (!target || typeof target !== "object") return null;
  if (!target.elements || typeof target.elements !== "object" || !target.elements.slots) {
    target.elements = { slots: {}, totalApplied: 0 };
  }
  return target.elements;
}

export function getElementStacks(target, elementId) {
  const slot = target?.elements?.slots?.[elementId];
  return slot ? +slot.stacks.toFixed(3) : 0;
}

export function getActiveElements(target) {
  const slots = target?.elements?.slots;
  if (!slots) return [];
  const list = [];
  for (const id of ELEMENT_IDS) {
    const s = slots[id];
    if (s && s.stacks > 0) {
      list.push({
        id,
        def: ELEMENT_DEFS[id],
        stacks: s.stacks,
        displayStacks: Math.max(1, Math.ceil(s.stacks - 1e-6)),
        holdTimer: s.holdTimer,
        ratio: clamp(s.stacks / ELEMENT_DEFS[id].maxStacks, 0, 1),
      });
    }
  }
  return list;
}

export function applyElement(target, elementId, amount = 1, { raw = false, source = "direct" } = {}) {
  const def = getElementDef(elementId);
  if (!target || !def) return { ok: false, reason: "invalid_element" };
  const addRaw = Math.max(0, Number(amount) || 0);
  if (addRaw <= 0) return { ok: false, reason: "zero_amount" };

  const st = ensureElementState(target);
  const effAdd = raw || !target.isBoss ? addRaw : addRaw * (def.bossRateMult || 0.75);
  let slot = st.slots[elementId];
  const firstAttach = !slot || slot.stacks <= 0;
  const prevStacks = slot ? slot.stacks : 0;
  if (!slot) {
    slot = { id: elementId, stacks: 0, holdTimer: def.holdSec, tickAcc: 0, lastSource: source };
    st.slots[elementId] = slot;
  }

  slot.stacks = clamp(slot.stacks + effAdd, 0, def.maxStacks);
  slot.holdTimer = def.holdSec;
  slot.lastSource = source;
  st.totalApplied++;

  return {
    ok: true,
    element: elementId,
    def,
    prevStacks: +prevStacks.toFixed(3),
    stacks: +slot.stacks.toFixed(3),
    added: +(slot.stacks - prevStacks).toFixed(3),
    maxStacks: def.maxStacks,
    capped: slot.stacks >= def.maxStacks - 1e-6,
    firstAttach,
    source,
  };
}

export function consumeElement(target, elementId, amount = Infinity) {
  const slot = target?.elements?.slots?.[elementId];
  if (!slot || slot.stacks <= 0) return { consumed: 0, remaining: 0 };
  const take = Math.min(slot.stacks, Math.max(0, Number(amount) || 0));
  slot.stacks = Math.max(0, slot.stacks - take);
  const remaining = +slot.stacks.toFixed(3);
  if (slot.stacks <= 1e-6) delete target.elements.slots[elementId];
  return { consumed: +take.toFixed(3), remaining };
}

export function stepElements(target, dt) {
  const slots = target?.elements?.slots;
  if (!slots) return { ticks: [], decayedOut: [] };
  const d = Math.max(0, Math.min(0.1, Number(dt) || 0));
  const ticks = [];
  const decayedOut = [];

  for (const id of ELEMENT_IDS) {
    const slot = slots[id];
    if (!slot) continue;
    const def = ELEMENT_DEFS[id];

    if (def.tickSec > 0 && slot.stacks > 0) {
      slot.tickAcc += d;
      while (slot.tickAcc >= def.tickSec) {
        slot.tickAcc -= def.tickSec;
        ticks.push({ element: id, def, stacks: slot.stacks });
      }
    }

    if (slot.holdTimer > 0) {
      slot.holdTimer = Math.max(0, slot.holdTimer - d);
    } else {
      slot.stacks = Math.max(0, slot.stacks - def.decayPerSec * d);
      if (slot.stacks <= 1e-6) {
        delete slots[id];
        decayedOut.push(id);
      }
    }
  }
  return { ticks, decayedOut };
}

export function computeElementDamageAmp(target) {
  const slots = target?.elements?.slots;
  if (!slots) return 1.0;
  let bonus = 0;
  if (slots.lightning?.stacks > 0) bonus += slots.lightning.stacks * ELEMENT_DEFS.lightning.vulnPerStack;
  if (slots.light?.stacks > 0) bonus += slots.light.stacks * ELEMENT_DEFS.light.vulnPerStack;
  return +(1 + Math.min(0.90, bonus)).toFixed(3);
}

function drawElementGlyph(ctx, id, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  if (id === "ice") {
    // 六角霜晶
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      ctx.moveTo(Math.cos(a) * -r, Math.sin(a) * -r);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
  } else if (id === "fire") {
    // 尖焰菱形
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0.2 * r); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0.2 * r);
    ctx.closePath(); ctx.fill();
  } else if (id === "lightning") {
    // 折线雷电
    ctx.moveTo(r * 0.25, -r); ctx.lineTo(-r * 0.55, 0.1 * r); ctx.lineTo(0.1 * r, 0.1 * r);
    ctx.lineTo(-r * 0.25, r); ctx.lineTo(r * 0.55, -0.1 * r); ctx.lineTo(-0.1 * r, -0.1 * r);
    ctx.closePath(); ctx.fill();
  } else if (id === "poison") {
    // 毒滴
    ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.9, r * 0.3, 0, r); ctx.quadraticCurveTo(-r * 0.9, r * 0.3, 0, -r);
    ctx.closePath(); ctx.fill();
  } else if (id === "light") {
    // 四芒星光
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.3, -r * 0.3); ctx.lineTo(r, 0); ctx.lineTo(r * 0.3, r * 0.3);
    ctx.lineTo(0, r); ctx.lineTo(-r * 0.3, r * 0.3); ctx.lineTo(-r, 0); ctx.lineTo(-r * 0.3, -r * 0.3);
    ctx.closePath(); ctx.fill();
  } else if (id === "dark") {
    // 新月暗蚀
    ctx.arc(0, 0, r * 0.85, 0.35, Math.PI * 2 - 0.35);
    ctx.arc(r * 0.35, 0, r * 0.65, Math.PI * 2 - 0.55, 0.55, true);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export class ElementalSystem {
  constructor(game) {
    this.game = game;
    this.reactions = new Map();
    this.stats = {
      applied: Object.fromEntries(ELEMENT_IDS.map(id => [id, 0])),
      ticks: { fire: 0, poison: 0 },
      darkBursts: 0,
      reactionsTriggered: 0,
    };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_ELEMENTS__ = this;
  }

  _reactionKey(a, b) {
    return [a, b].sort().join("+");
  }

  registerReaction(elemA, elemB, handler) {
    if (!ELEMENT_DEFS[elemA] || !ELEMENT_DEFS[elemB] || typeof handler !== "function") return false;
    this.reactions.set(this._reactionKey(elemA, elemB), handler);
    return true;
  }

  apply(target, elementId, stacks = 1, opts = {}) {
    if (!target || (typeof target.hp === "number" && target.hp <= 0)) return { ok: false };
    const g = this.game;
    const res = applyElement(target, elementId, stacks, opts);
    if (!res.ok) return res;
    this.stats.applied[elementId] = (this.stats.applied[elementId] || 0) + 1;

    // 同步兼容老属性与 V0103 冻结三段
    if (elementId === "fire") target.burnTimer = Math.max(target.burnTimer || 0, 2.6);
    if (elementId === "ice" && !opts.skipFreezeBridge && typeof window !== "undefined") {
      window.__STARBLADE_FREEZE__?.applyFrost?.(target, stacks * 12);
    }

    // 暗元素叠满 10 层触发「暗蚀爆裂」
    if (elementId === "dark" && res.capped) {
      const def = ELEMENT_DEFS.dark;
      consumeElement(target, "dark", def.burstConsume);
      this.stats.darkBursts++;
      const dmg = Math.round(def.burstDmg * (g.player?.dmgMult || 1));
      g.damageEnemy?.(target, dmg, true, 0, 0, false, false, { elementBurst: "dark" });
      g.vfx?.addRing?.(target.x, target.y, 110, def.color, 6, 0.30);
      g.vfx?.spawnSparks?.(target.x, target.y, 16, def.color, null, Math.PI * 2, 120, 320);
      g.vfx?.addText?.(target.x, target.y - (target.r || 18) - 48, `暗蚀爆裂 -${dmg}!`, def.color, 18, -48, 0.78);
      g.events?.emit?.("element:burst", { enemy: target, element: "dark", damage: dmg });
    }

    // 检查已注册的双元素反应（供 V0147 冰火热震及后续各季直接挂载）
    const active = getActiveElements(target);
    for (const other of active) {
      if (other.id === elementId) continue;
      const fn = this.reactions.get(this._reactionKey(elementId, other.id));
      if (fn) {
        const out = fn({ game: g, target, primary: elementId, secondary: other.id, system: this });
        if (out !== false) {
          this.stats.reactionsTriggered++;
          g.events?.emit?.("element:reaction", { target, pair: [elementId, other.id], result: out });
        }
      }
    }

    g.events?.emit?.("element:apply", { target, ...res });
    return res;
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("enemy:element", ev => {
      if (ev?.enemy && ev?.element) this.apply(ev.enemy, ev.element, ev.stacks ?? 1, ev);
    });

    // 雷/光易伤统一结算
    g.events.on("before:hit", ev => {
      if (!ev?.enemy || typeof ev.damage !== "number") return;
      const amp = computeElementDamageAmp(ev.enemy);
      if (amp > 1) ev.damage = Math.round(ev.damage * amp);
    });

    // 现有冰/火/雷模组与 V0103 冻结自动映射到统一元素层 + 光印命中回能
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      const p = g.player;
      if (!e || e.hp <= 0 || ev?.cause?.elementDot || ev?.cause?.elementBurst) return;
      if (p?.mods?.frost > 0) this.apply(e, "ice", 1 + p.mods.frost, { source: "mod_frost", skipFreezeBridge: true });
      if (p?.mods?.blaze > 0) this.apply(e, "fire", 1 + p.mods.blaze, { source: "mod_blaze" });
      if (p?.mods?.lightning > 0) this.apply(e, "lightning", 1 + p.mods.lightning, { source: "mod_lightning" });
      const lightStacks = getElementStacks(e, "light");
      if (lightStacks > 0 && p) {
        p.energy = Math.min(100, (p.energy || 0) + Math.min(8, lightStacks * ELEMENT_DEFS.light.energyPerHit));
      }
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;
      for (const e of (g.enemies || []).slice()) {
        if (!e || e.hp <= 0 || !e.elements?.slots) continue;
        const { ticks } = stepElements(e, dt);
        for (const tk of ticks) {
          if (e.hp <= 0) break;
          const dmg = Math.max(1, Math.round(tk.stacks * (tk.def.dotPerStack || 5) * (g.player?.dmgMult || 1)));
          if (this.stats.ticks[tk.element] != null) this.stats.ticks[tk.element]++;
          g.damageEnemy?.(e, dmg, false, 0, 0, false, false, { elementDot: tk.element });
          if (fxRandom() < 0.7) {
            g.vfx?.spawnSparks?.(e.x, e.y, 4, tk.def.color, -Math.PI * 0.5, 1.4, 35, 110);
          }
        }
      }
    });

    // 在 3D 物件之上清晰绘制六大元素紧凑叠层芯片（纯矢量几何图标 + 层数 + 衰减条，零 Emoji！）
    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._drawElementBadges(ctx);
    });
  }

  _drawElementBadges(ctx) {
    const g = this.game;
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0 || !e.elements?.slots) continue;
      const active = getActiveElements(e);
      if (!active.length) continue;

      const r = e.r || 18;
      const chipW = 36, chipH = 18, gap = 4;
      const totalW = active.length * chipW + (active.length - 1) * gap;
      const startX = e.x - totalW * 0.5;
      const topY = e.y - r - 38;

      ctx.save();
      for (let i = 0; i < active.length; i++) {
        const item = active[i];
        const x = startX + i * (chipW + gap);
        const col = item.def.color;

        ctx.fillStyle = "rgba(6, 14, 26, 0.92)";
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(x, topY, chipW, chipH, 5);
        ctx.fill();
        ctx.stroke();

        // 矢量元素几何徽记 + 叠层数
        drawElementGlyph(ctx, item.id, x + 9, topY + 7.5, 4.4, col);
        ctx.fillStyle = col;
        ctx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(String(item.displayStacks), x + chipW - 5, topY + 8);

        // 底部衰减/满层细条
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.fillRect(x + 3, topY + chipH - 3.5, chipW - 6, 2);
        ctx.fillStyle = col;
        ctx.fillRect(x + 3, topY + chipH - 3.5, (chipW - 6) * item.ratio, 2);
      }
      ctx.restore();
    }
  }

  getDiagnostics() {
    const afflicted = (this.game?.enemies || []).filter(e => getActiveElements(e).length > 0).length;
    return {
      elements: ELEMENT_IDS,
      afflictedEnemies: afflicted,
      registeredReactions: [...this.reactions.keys()],
      stats: {
        applied: { ...this.stats.applied },
        ticks: { ...this.stats.ticks },
        darkBursts: this.stats.darkBursts,
        reactionsTriggered: this.stats.reactionsTriggered,
      },
    };
  }
}
