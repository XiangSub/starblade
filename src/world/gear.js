// V0048 装备与外观：斗笠、披风、刀鞘、护手四个部位，既实时改变浪人外形，又各带一条永久实用特性！
// 第五个部位是遗物：只戴一件，改的是按键，有好处也有代价，做的事在 src/content/relics.js
import { UNIQUES } from "../content/uniques.js";
import { canTurn, knowsAny } from "../content/paths/index.js";
import { BUCKLER, freeHand, hasShield, lowerShield } from "../content/off-shield.js";
import { actionLabel, padName } from "../settings.js";
import { iconSvg } from "../icons.js";
import { stepIndex } from "./chapter-ids.js";
import { GearPanel } from "./gear-panel.js";
import { RelicCard } from "./relic-card.js";

export const GEAR_SLOTS = [
  { id: "relic",    label: "遗物", icon: "comet" },
  { id: "hat",      label: "斗笠", icon: "dodge" },
  { id: "cloak",    label: "披风", icon: "sprint" },
  { id: "scabbard", label: "刀鞘", icon: "blade" },
  { id: "bracer",   label: "护手", icon: "parry" },
];

export const GEAR_CATALOG = {
  relic: [
    { id: "relic_none",    name: "空着", cost: 0, color: "#141f3a", swatch: "#26324a", accent: "#64748b", trait: "不戴遗物，冲刺和跑步都照旧" },
    { id: "relic_gravity", name: "重力靴", cost: 90, color: "#3b2a63", swatch: "#6a4fb0", accent: "#ffb347", trait: "冲刺落地，震开四周的小怪", price: "打架时跑步多耗六成体力，冲刺后不再滑行", boot: "#4a3680" },
    { id: "relic_moon",    name: "残月刀鞘", cost: 0, gift: "duelist", from: "打赢街头剑客得到", brief: "连招最后一刀过后，原地再补一刀，但收刀变慢", color: "#8fa3d6", swatch: "#cfdcff", accent: "#ffffff", trait: "连招最后一刀过后，原地再补一刀，四成伤害。弓要踩准满弦，链锯要锯满一秒再松手", price: "收刀慢三成；一冲刺、一换兵器，补的那刀就没了", sheath: { color: "#dfe7fb", stripe: "#7f95d8", tassel: "#cfdcff" } },
    { id: "relic_star",    name: "逆流星核", cost: 0, gift: "lord_harbor", from: "打赢雨港首领得到", brief: "能量过半就能放 Q，但只有一半威力", color: "#5b2a86", swatch: "#a855f7", accent: "#f0abfc", trait: "能量过半就能放 Q。没攒满时威力和时间都只有一半，攒满再放照旧", price: "不管攒了多少，放完都清空", core: "#d946ef" },
    ...UNIQUES,
  ],
  hat: [
    { id: "hat_straw",   name: "浪人竹笠", cost: 0,   color: "#d4b06a", swatch: "#d9b46c", accent: "#8df3ff", trait: "经典雨夜竹编斗笠（基础平衡）", style: "straw" },
    { id: "hat_cyber",   name: "霓虹折光笠", cost: 65,  color: "#1c334d", swatch: "#296998", accent: "#38f2ff", trait: "暴击率 +5%", critBonus: 0.05, style: "cyber" },
    { id: "hat_crimson", name: "赤鬼铁笠", cost: 85,  color: "#4a1724", swatch: "#a62a48", accent: "#ff5a78", trait: "斩击伤害 +6%", dmgMult: 1.06, style: "crimson" },
    { id: "hat_gilded",  name: "星穹金笠", cost: 110, color: "#e8d294", swatch: "#f0cc6b", accent: "#ffd166", trait: "能量获取 +18%", energyMult: 1.18, style: "gilded" },
  ],
  cloak: [
    { id: "cloak_indigo",  name: "雨港青披", cost: 0,   color: "#27506e", swatch: "#367ca8", mid: "#16314a", edge: "#0c1b2e", ribbon: "#38f2ff", trait: "雨港标配防雨披风（基础平衡）" },
    { id: "cloak_phantom", name: "幽影夜帷", cost: 65,  color: "#381c59", swatch: "#6d3aa8", mid: "#211036", edge: "#110720", ribbon: "#c084fc", trait: "移动速度 +6%", speedMult: 1.06 },
    { id: "cloak_ember",   name: "熔炉火氅", cost: 85,  color: "#7a2c16", swatch: "#cc5224", mid: "#4d1a0d", edge: "#240a05", ribbon: "#ffd166", trait: "最大生命 +18", hpBonus: 18 },
    { id: "cloak_frost",   name: "霜海银羽", cost: 105, color: "#7cc8e8", swatch: "#84d2f2", mid: "#3f7fa6", edge: "#1b3f5c", ribbon: "#e8fbff", trait: "体力恢复时间 -14%", dashCdMult: 0.86 },
  ],
  scabbard: [
    { id: "scab_wood",  name: "黑漆木鞘", cost: 0,   color: "#1b2234", swatch: "#475569", stripe: "#8df3ff", tassel: "#ff4d6a", trait: "传统漆木刀鞘（基础平衡）" },
    { id: "scab_volt",  name: "雷纹导鞘", cost: 70,  color: "#15324a", swatch: "#2470a8", stripe: "#38f2ff", tassel: "#ffd166", trait: "斩击范围 +5%", rangeMult: 1.05 },
    { id: "scab_blood", name: "绯红鬼鞘", cost: 90,  color: "#4d1222", swatch: "#b52645", stripe: "#ff3b6b", tassel: "#ff8a7a", trait: "击杀敌人回复 +4 生命", killHeal: 4 },
    { id: "scab_star",  name: "星渊流光鞘", cost: 115, color: "#2d1b54", swatch: "#6941b8", stripe: "#ffd166", tassel: "#c084fc", trait: "末击重斩伤害 +10%", heavyBonus: 1.1 },
  ],
  bracer: [
    { id: "brac_cloth",  name: "麻布缠手", cost: 0,   color: "#86a8cc", swatch: "#c2b08d", trim: "#d6c6a5", trait: "轻便护腕缠带（基础平衡）" },
    { id: "brac_iron",   name: "重钢反震护手", cost: 70,  color: "#4a5568", swatch: "#7c8ba1", trim: "#ffd166", trait: "弹反窗口与右键恢复 +15%", parryMult: 1.15 },
    { id: "brac_plasma", name: "超频磁感护手", cost: 90,  color: "#1d5b7a", swatch: "#2991b8", trim: "#5ef2c2", trait: "攻击速度 +7%", atkSpdMult: 1.07 },
    { id: "brac_gold",   name: "星芒金甲护手", cost: 115, color: "#d4a644", swatch: "#e5b84b", trim: "#fff1c2", trait: "看破额外回复 +10 能量", parryEnergy: 10 },
  ],
};

export const DEFAULT_GEAR = {
  relic: "relic_none",
  hat: "hat_straw",
  cloak: "cloak_indigo",
  scabbard: "scab_wood",
  bracer: "brac_cloth",
};

// 自己买过或捡到过装备没有（开局就有的不算）
export const hasOwnGear = save => (save.gearOwned || []).some(id => !Object.values(DEFAULT_GEAR).includes(id));

export function getGearDef(slot, id) {
  const list = GEAR_CATALOG[slot] || [];
  return list.find(x => x.id === id) || list[0];
}

export class GearSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this._applied = null;
    this.card = new RelicCard(adventure, (slot, id) => this.buyOrEquip(slot, id));
    this.panel = new GearPanel(adventure, this);
    this._bindHooks();
    window.__STARBLADE_GEAR__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (!s.gear || typeof s.gear !== "object") s.gear = { ...DEFAULT_GEAR };
    for (const sl of GEAR_SLOTS) {
      if (!s.gear[sl.id]) s.gear[sl.id] = DEFAULT_GEAR[sl.id];
    }
    if (!Array.isArray(s.gearOwned)) s.gearOwned = Object.values(DEFAULT_GEAR);
    for (const defId of Object.values(DEFAULT_GEAR)) {
      if (!s.gearOwned.includes(defId)) s.gearOwned.push(defId);
    }
    return s;
  }

  getEquipped() {
    const s = this._ensureSave();
    return {
      relic: getGearDef("relic", s.gear.relic),
      hat: getGearDef("hat", s.gear.hat),
      cloak: getGearDef("cloak", s.gear.cloak),
      scabbard: getGearDef("scabbard", s.gear.scabbard),
      bracer: getGearDef("bracer", s.gear.bracer),
    };
  }

  isOwned(id) {
    return this._ensureSave().gearOwned.includes(id);
  }

  // 打赢某一场就送的装备，先存好。刚打赢的亮一张卡让人自己选戴不戴；旧存档早就打过那一场的，进游戏时补上，只说一声
  collectGifts(justWon) {
    this.collectShield(justWon);
    this.collectUniques(justWon);
    const s = this._ensureSave(), passed = step => s.ch1Done || s.ch1Step > stepIndex(step) || !!s.ch1Fights?.includes(step);
    for (const { id: slot, label } of GEAR_SLOTS) for (const def of GEAR_CATALOG[slot]) {
      if (!def.gift || def.region || s.gearOwned.includes(def.id) || !passed(def.gift)) continue;
      s.gearOwned = [...s.gearOwned, def.id];
      this.adv._persist();
      if (justWon) this.card.offer(slot, def, s.gear[slot] === DEFAULT_GEAR[slot] ? "" : getGearDef(slot, s.gear[slot]).name);
      else this.game.ui?.showToast?.(`得到${label}：${def.name}`, `${def.brief}。按 ${padName("pause") ?? "Esc"} 可以换上`, "#ffd166");
    }
  }

  collectUniques(justWon) {
    const s = this._ensureSave();
    if (s.keys.length < 4) return; // 四把钥匙齐了才看得懂来历，哪个难度都一样
    const gifts = UNIQUES.filter(def => !s.gearOwned.includes(def.id) &&
      [0, 1, 2].every(i => s.tasks?.[def.region]?.includes(i)));
    if (!gifts.length) return;
    s.gearOwned.push(...gifts.map(def => def.id));
    this.adv._persist();
    if (justWon) {
      for (const def of gifts) this.card.offer("relic", def, s.gear.relic === DEFAULT_GEAR.relic ? "" : getGearDef("relic", s.gear.relic).name);
    } else {
      this.game.ui.showToast("找回遗物 · " + gifts.map(def => def.name).join("、"), `按 ${padName("pause") ?? "Esc"} 查看来历和用法`, "#ffd166");
    }
  }

  // 两道封印和一转谁先谁后都行。老铁的赠品单独记，不进老陈的商店。
  collectShield(justWon) {
    const s = this._ensureSave(), g = this.game;
    if (hasShield(s) || !canTurn(g) || !knowsAny(s) || new Set(s.seals).size < 2) return;
    s.gearOwned.push(BUCKLER.owner);
    this.adv._persist();
    const can = freeHand(g.weapon.id), pause = padName("pause") ?? "Esc";
    if (!justWon || !can) {
      g.ui.showToast("老铁送了你一面腕盾", can ? `按 ${pause} 在副手栏戴上` : "回旋刃、御剑和链刃能用，在副手栏查看");
      return;
    }
    this.card.queue({
      title: BUCKLER.name, tag: "老铁的赠礼",
      art: '<path fill="#152136" d="M12 21L60 5L108 21L101 70L60 115L19 70Z"/><path fill="#fbd382" d="M21 27L60 14L99 27L92 66L60 102L28 66Z"/><path fill="#298672" d="M32 34L60 24L88 34L82 62L60 88L38 62Z"/><path fill="#6decce" stroke="none" d="M34 36L58 27V82L40 60Z"/><path fill="#fff3ce" d="M48 49L60 33L72 49L60 66Z"/>',
      lines: [`点按 ${actionLabel("swap")} 撞人，按住挡正面。盾小，挡不了几下。`],
      price: "戴着只能留一枚火种或一根雷桩。举盾时不能引爆。",
      note: (g.difficulty.twoWeapons ? "腕盾占用背后那把兵器的位置。卸下就能换刃。" : "") + `按 ${pause} 可以换。`,
      yes: "戴上", no: "先收着", careful: true, done: yes => { if (yes) this.wearShield(true); },
    });
  }

  wearShield(on) {
    const s = this._ensureSave(), g = this.game;
    if (!hasShield(s) || (on && !freeHand(g.weapon.id)) || this.panel.locked) return false;
    lowerShield(g.player);
    s.gear.offShield = on;
    if (on && g.magic) g.magic.seeds = g.magic.seeds.slice(-1);
    this.adv._persist();
    g.audio.playPickup(false);
    return true;
  }

  // 换上手里已经有的一件，马上生效并存好
  wear(slot, id) {
    const s = this._ensureSave();
    if (getGearDef(slot, id)?.id !== id || !s.gearOwned.includes(id)) return false;
    s.gear = { ...s.gear, [slot]: id };
    this.adv._persist();
    this.applyStats();
    this.game.audio?.playPickup?.(false);
    return true;
  }

  buyOrEquip(slot, id) {
    const def = getGearDef(slot, id);
    if (!def || def.id !== id) return false;
    const s = this._ensureSave();
    if (!s.gearOwned.includes(id)) {
      if (def.gift) return false; // 买不到，只能打赢
      if ((this.game.meta?.data?.shards ?? 0) < def.cost) return false;
      if (!this.adv.buy(def.cost, save => { save.gearOwned = [...save.gearOwned, id]; save.gear = { ...save.gear, [slot]: id }; })) return false;
      this.game.audio?.playSynergy?.();
      this.applyStats();
    } else if (!this.wear(slot, id)) return false;
    this.game.vfx?.addRing?.(this.game.player.x, this.game.player.y, 125, def.accent || def.trim || def.stripe || def.ribbon || "#ffd166", 6, 0.36);
    this.game.ui?.showToast?.(`已装备：${def.name}`, def.price ? `${def.trait}。代价：${def.price}` : def.trait, "#ffd166");
    return true;
  }

  // Idempotently undo previous gear deltas and apply currently equipped gear traits!
  applyStats() {
    const p = this.game?.player;
    if (!p) return;
    const prev = this._applied, full = p.hp >= p.maxHp; // 满血换完还是满血，受伤的不回血，不然来回换就能一直加
    if (prev && prev.player === p) {
      if (prev.crit) p.critChance -= prev.crit;
      if (prev.dmg) p.dmgMult /= prev.dmg;
      if (prev.energy) p.energyGainMult /= prev.energy;
      if (prev.speed) p.speedMult /= prev.speed;
      if (prev.hp) p.maxHp -= prev.hp;
      if (prev.dashCd) p.dashCdMult /= prev.dashCd;
      if (prev.range) p.rangeMult /= prev.range;
      if (prev.parry) p.parryWindowMult /= prev.parry;
      if (prev.atkSpd) p.atkSpeedMult /= prev.atkSpd;
    }

    const eq = this.getEquipped();
    const cur = {
      player: p,
      crit: eq.hat.critBonus || 0,
      dmg: eq.hat.dmgMult || 1,
      energy: eq.hat.energyMult || 1,
      speed: eq.cloak.speedMult || 1,
      hp: eq.cloak.hpBonus || 0,
      dashCd: eq.cloak.dashCdMult || 1,
      range: eq.scabbard.rangeMult || 1,
      parry: eq.bracer.parryMult || 1,
      atkSpd: eq.bracer.atkSpdMult || 1,
    };
    if (cur.crit) p.critChance = (p.critChance || 0.14) + cur.crit;
    if (cur.dmg !== 1) p.dmgMult *= cur.dmg;
    if (cur.energy !== 1) p.energyGainMult = (p.energyGainMult || 1) * cur.energy;
    if (cur.speed !== 1) p.speedMult = (p.speedMult || 1) * cur.speed;
    if (cur.hp) p.maxHp += cur.hp;
    p.hp = full ? p.maxHp : Math.min(p.hp, p.maxHp);
    if (cur.dashCd !== 1) p.dashCdMult = (p.dashCdMult || 1) * cur.dashCd;
    if (cur.range !== 1) p.rangeMult = (p.rangeMult || 1) * cur.range;
    if (cur.parry !== 1) p.parryWindowMult = (p.parryWindowMult || 1) * cur.parry;
    if (cur.atkSpd !== 1) p.atkSpeedMult = (p.atkSpeedMult || 1) * cur.atkSpd;
    this._applied = cur;
  }

  _bindHooks() {
    const g = this.game;
    g.events.on("before:slash", d => {
      if (!this.adv.active || !d?.attack?.isHeavy) return;
      const eq = this.getEquipped();
      if (eq.scabbard.heavyBonus) d.attack.damageMult *= eq.scabbard.heavyBonus;
    });
    g.events.on("kill", () => {
      if (!this.adv.active) return;
      const eq = this.getEquipped();
      if (eq.scabbard.killHeal) g.player.hp = Math.min(g.player.maxHp, g.player.hp + eq.scabbard.killHeal);
    });
    g.events.on("parry", () => {
      if (!this.adv.active) return;
      const eq = this.getEquipped();
      if (eq.bracer.parryEnergy) g.player.energy = Math.min(100, (g.player.energy || 0) + eq.bracer.parryEnergy);
    });
  }

  renderShopPanel(container, onRefresh) {
    const shards = this.game.meta?.data?.shards ?? 0;
    const eq = this.getEquipped();
    const activeTraits = GEAR_SLOTS.map(sl => `${sl.label}：${eq[sl.id].name}`).join(" · ");

    const rows = GEAR_SLOTS.map(sl => {
      const items = GEAR_CATALOG[sl.id].filter(it => !it.region);
      const curId = eq[sl.id].id;
      const cards = items.map(it => {
        const owned = this.isOwned(it.id);
        const equipped = curId === it.id;
        const canBuy = owned || (!it.gift && shards >= it.cost);
        const swatch = it.swatch || it.color;
        const accent = it.accent || it.ribbon || it.stripe || it.trim || "#38f2ff";
        const btnTxt = equipped ? "穿戴中" : owned ? "换上" : it.gift ? it.from : `解锁 · ✦ ${it.cost}`;
        return `
          <div class="sbgr-card${equipped ? " on" : ""}">
            <div class="sbgr-head">
              <span class="sbgr-sw" style="background:${swatch};box-shadow:inset 0 0 0 2px rgba(4,7,16,.55),0 0 0 1.5px ${accent}"></span>
              <span class="sbgr-name">${it.name}</span>
            </div>
            <div class="sbgr-trait">${it.trait}${it.price ? `<em>代价：${it.price}</em>` : ""}</div>
            <button type="button" class="sbgr-btn${equipped ? " on" : owned ? " own" : ""}" data-gr-slot="${sl.id}" data-gr-id="${it.id}" ${equipped || !canBuy ? "disabled" : ""}>${btnTxt}</button>
          </div>
        `;
      }).join("");
      return `
        <div class="sbgr-row">
          <div class="sbgr-slot">${iconSvg(sl.icon)}<span>${sl.label}</span></div>
          <div class="sbgr-list">${cards}</div>
        </div>
      `;
    }).join("");

    container.innerHTML = `
      <div class="sbgr-wrap">
        <div class="sbgr-summary">当前外观搭配：<strong>${activeTraits}</strong></div>
        ${rows}
      </div>
    `;
    container.querySelectorAll("[data-gr-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (this.buyOrEquip(btn.dataset.grSlot, btn.dataset.grId)) onRefresh();
      });
    });
  }
}
