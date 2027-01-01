// V0018: Weapon Mastery (10 Levels per Weapon via Kills + Parries -> 5 Move Variants at Lv 2/4/6/8/10, ZERO raw stat padding!)
// Persisted in starblade_weapon_mastery_v1; uses vector icons from icons.js.

import { WEAPONS } from "./weapons.js";
import { ownWeapons } from "./loadout-lock.js";
import { iconSvg } from "./icons.js";
import { PERKS, PERK_EVENTS } from "./content/mastery-perks.js";

const MASTERY_SAVE_KEY = "starblade_weapon_mastery_v1";

// Cumulative XP thresholds for Lv 1 .. Lv 10 (Kill = +10 XP, Parry = +25 XP)
export const LEVEL_XP = [0, 0, 50, 130, 240, 380, 560, 780, 1050, 1380, 1800];

export const WEAPON_VARIANTS = {
  katana: [
    { lv: 2, id: "fast_sheath",  name: "速收居合", desc: "收刀进居合只要 0.42 秒，原来是 0.6 秒。" },
    { lv: 4, id: "linger_wave",  name: "双轨留刃", desc: "留刃开始往回收时，朝最近的敌人劈出一道剑波（40 伤害）。" },
    { lv: 6, id: "parry_iai",    name: "弹反瞬居合", desc: "弹反成功，立刻进入居合，下一刀必暴。" },
    { lv: 8, id: "cross_draw",   name: "十字拔刀", desc: "掐准的居合，在刀尖处再横着斩一道（48 伤害）。" },
    { lv: 10, id: "storm_linger", name: "无双星闪", desc: "留刃原地旋转时，每 0.35 秒电一下旁边的敌人（20 伤害）。" },
  ],
  daggers: [
    { lv: 2, id: "chain_pin",    name: "疾影连钉", desc: "瞬移追杀杀掉目标后，自动朝下一个敌人掷出影钉。" },
    { lv: 4, id: "dash_clone",   name: "分身影刃", desc: "冲刺的起点留下一圈影刃，切开 9 米内的敌人（30 伤害）。" },
    { lv: 6, id: "parry_knives", name: "看破双星", desc: "看破时多射出两把会追人的飞刃（各 28 伤害）。" },
    { lv: 8, id: "frost_blink",  name: "霜影背刺", desc: "瞬移追杀落地时，10 米内的敌人被冻慢 2 秒（18 伤害）。" },
    { lv: 10, id: "shadow_fan",  name: "幻影绝杀", desc: "每打中 8 下，身边 10 米内的敌人都挨一刀（22 伤害）。" },
  ],
  scythe: [
    { lv: 2, id: "vortex_pull",  name: "磁吸旋风", desc: "第三刀转圈时，把 15 米内的敌人往身边拉。" },
    { lv: 4, id: "parry_soul",   name: "续魂看破", desc: "看破多叠一层吸魂，并把时间续满 8 秒。" },
    { lv: 6, id: "soul_clear",   name: "魂爆清弹", desc: "吸魂满三层时，第三刀转圈会震碎 13 米内的子弹。" },
    { lv: 8, id: "reap_nova",    name: "收割余震", desc: "重镰杀掉敌人时，原地炸开 8 米（24 伤害）。" },
    { lv: 10, id: "abyss_wake",  name: "裂渊镰域", desc: "吸魂满三层时冲刺，沿路一连炸开几圈（各 26 伤害）。" },
  ],
  lance: [
    { lv: 2, id: "kick_recall",  name: "闪电回矛", desc: "矛掷在外面时，每踢中一下，它早 0.5 秒飞回来。" },
    { lv: 4, id: "wall_emp",     name: "磁爆落点", desc: "掷出去的矛扎中第一个人时，炸开 9 米电磁环（45 伤害，晕 0.5 秒）。" },
    { lv: 6, id: "parry_rail",   name: "看破轨道炮", desc: "看破时朝最近的敌人射出一道穿甲光束（46 伤害）。" },
    { lv: 8, id: "catch_shock",  name: "回程震击", desc: "矛回到手里的一瞬，把贴身的敌人震开（34 伤害）。" },
    { lv: 10, id: "twin_rails",  name: "双轨共振", desc: "第三枪左右各多一道光束（各 34 伤害）。" },
  ],
  chakram: [
    { lv: 2, id: "parry_ring",   name: "看破增环", desc: "看破时多攒一枚光环，最多同时三枚。" },
    { lv: 4, id: "catch_dash",   name: "接环瞬冲", desc: "亲手接住飞回来的光环，恢复一段体力。" },
    { lv: 6, id: "mirror_throw", name: "双环交叉", desc: "接住以后的下一掷，朝背后也掷出一枚（26 伤害）。" },
    { lv: 8, id: "wall_shards",  name: "相位折射", desc: "光环撞墙弹回来时，散出两片会追人的星片（各 24 伤害）。" },
    { lv: 10, id: "tether_beam", name: "风暴电弧", desc: "场上有三枚光环时，不停电击旁边的敌人（18 伤害）。" },
  ],
  gauntlets: [
    { lv: 2, id: "parry_ki",     name: "看破聚劲", desc: "看破直接攒三格拳劲。" },
    { lv: 4, id: "aftershock",   name: "碎地余波", desc: "第三拳震散 10 米内的子弹，并把人推开。" },
    { lv: 6, id: "wall_det",     name: "贯墙爆破", desc: "十格冲击波到头或撞墙时，炸开 9 米（60 伤害）。" },
    { lv: 8, id: "dash_tackle",  name: "冲锋铁山靠", desc: "冲刺擦过敌人，每个人给两格拳劲。" },
    { lv: 10, id: "back_blast",  name: "双星爆气", desc: "放十格冲击波时，背后也炸开一片（50 伤害），追在后面的人被掀飞。" },
  ],
  anchor: [
    { lv: 2, id: "ice_drag",     name: "寒链拖拽", desc: "把人拽到面前时，炸开一圈寒霜，冻慢 2 秒（20 伤害）。" },
    { lv: 4, id: "parry_slam",   name: "看破沉砸", desc: "看破以后，下一次「砸」够得远一成多。" },
    { lv: 6, id: "anchor_quake", name: "冰海震潮", desc: "「砸」落地时，震碎 14 米内的子弹，把人推开并冻慢。" },
    { lv: 8, id: "chain_pull",   name: "回链聚敌", desc: "抛锚拽人时，锚链旁边的小怪一起被带过来。" },
    { lv: 10, id: "whale_wake",  name: "深海鲸啸", desc: "链条放到够长再砸死人，尸体炸开 9 米（48 伤害）。" },
  ],
  bow: [
    { lv: 2, id: "frost_nock",   name: "速弦凝霜", desc: "拉满弓快一成多。" },
    { lv: 4, id: "parry_volley", name: "看破冰齐射", desc: "看破时射出三支会追人的冰箭（各 30 伤害），身边的人被冻慢。" },
    { lv: 6, id: "pierce_chill", name: "贯霜穿矢", desc: "完美箭射穿一个人时，他身后炸开一片冰刺（28 伤害）。" },
    { lv: 8, id: "backstep_ice", name: "后跳霜阵", desc: "冲刺的起点留下一片冰面，站在上面的人走不快。" },
    { lv: 10, id: "aurora_shot", name: "极光箭雨", desc: "完美箭命中后，再落下三支冰矢（各 26 伤害）。1.2 秒一次。" },
  ],
  hammer: [
    { lv: 2, id: "beat_spark",   name: "合拍溅火", desc: "踩中锻打的拍子时，火花溅到 8 米内的人（22 伤害）。" },
    { lv: 4, id: "parry_anvil",  name: "看破铁砧", desc: "看破后马上砸他，直接当作踩中第三拍，当场碎甲。" },
    { lv: 6, id: "molten_crack", name: "裂地熔缝", desc: "第二下重砸，在身前留下一道烧两秒多的裂缝（每次 14 伤害）。" },
    { lv: 8, id: "heavy_guard",  name: "重锻霸体", desc: "重砸后 0.7 秒内挨打，少掉三成半的血。" },
    { lv: 10, id: "forge_nova",  name: "地心轰鸣", desc: "杀掉被碎甲的敌人时，炸开 9 米（60 伤害）。" },
  ],
  whipsword: [
    { lv: 2, id: "quick_lash",  name: "急缠", desc: "缠人恢复快四分之一。" },
    { lv: 4, id: "wide_tip",    name: "长首", desc: "刀尖那一截更长，更容易打出最疼的那下。" },
    { lv: 6, id: "tail_guard",  name: "龙尾", desc: "绕身那一圈震碎够得到的子弹。" },
    { lv: 8, id: "iron_wrist",  name: "铁腕", desc: "贴身时的伤害从五成半提到八成。" },
    { lv: 10, id: "double_lash", name: "双缠", desc: "缠住一个人时，把他旁边 15 米内的另一个也缠住。" },
  ],
  flyswords: [
    { lv: 2, id: "quick_call",   name: "急令", desc: "收剑时，剑飞回来快四分之一。" },
    { lv: 4, id: "long_reach",   name: "远指", desc: "剑射得更远，多两成。" },
    { lv: 6, id: "nail_down",    name: "钉影", desc: "被飞剑射中的人冻慢 1.2 秒。" },
    { lv: 8, id: "calm_edge",    name: "静锋", desc: "收剑看破以后，马上又能绕身护一圈，回复 6 点能量。" },
    { lv: 10, id: "second_wind", name: "剑回身轻", desc: "六把一起收回来，走路快一阵子（1.6 秒）。" },
  ],
  pistols: [
    { lv: 2, id: "fast_hands",   name: "快手", desc: "换弹快两成。" },
    { lv: 4, id: "long_barrel",  name: "长铳管", desc: "最疼的距离远 6 米。" },
    { lv: 6, id: "big_mark",     name: "星标", desc: "冲刺留下的标记炸得更大、更疼，都多一半。" },
    { lv: 8, id: "hot_hands",    name: "热膛", desc: "掐准换弹，回复 4 点能量。" },
    { lv: 10, id: "last_word",   name: "最后一发", desc: "最后一发打死人，立刻装好一匣热弹。" },
  ],
  bulwark: [
    { lv: 2, id: "steady_feet",   name: "稳步", desc: "架着盾走得更快，从平时的三成提到四成多。" },
    { lv: 4, id: "heavy_charge",  name: "推山", desc: "冲撞少花三成防御值，满防御能连撞四次。" },
    { lv: 6, id: "quick_turn",    name: "转盾", desc: "架着盾转身快六成，不容易被绕到侧面。" },
    { lv: 8, id: "wall_mender",   name: "夯土", desc: "放下盾打中人，防御值多恢复一半。" },
    { lv: 10, id: "echo_plant",   name: "镇地", desc: "顿盾看破时，把身边一圈人一起震开（80 伤害）。" },
  ],
  swordshield: [
    { lv: 2, id: "quick_rest",    name: "收放自如", desc: "放下盾 0.4 秒就开始恢复防御值，原来要 0.8 秒。" },
    { lv: 4, id: "borrow_force",  name: "借劲", desc: "每挡住一下，回复 3 点能量。" },
    { lv: 6, id: "long_hold",     name: "久守", desc: "举盾 3.6 秒以后才开始累，原来是 2.4 秒。" },
    { lv: 8, id: "sharp_answer",  name: "以牙还牙", desc: "盾击看破以后的那一剑，伤害再加四分之一。" },
    { lv: 10, id: "last_stand",   name: "不破", desc: "快被打崩时撑住一次，防御值回到四分之一。20 秒一次。" },
  ],
  greatsword: [
    { lv: 2, id: "quick_heave",  name: "一息蓄势", desc: "第一级蓄力来得更快，按住 0.22 秒就有。" },
    { lv: 4, id: "iron_ram",     name: "扛山", desc: "肩撞扛下一击时，回复 8 点生命。" },
    { lv: 6, id: "crisp_edge",   name: "恰到好处", desc: "刚蓄满的一瞬松手，竖劈再重两成。" },
    { lv: 8, id: "wave_breaker", name: "断浪", desc: "蓄到二级以上的竖劈，劈碎身前一路的子弹。" },
    { lv: 10, id: "river_split", name: "开山", desc: "三级竖劈对首领和精英多削一次架势。" },
  ],
  chainsaw: [
    { lv: 2, id: "rev_boost",    name: "瞬转拉锯", desc: "锯转得更快热起来，快三成半。" },
    { lv: 4, id: "parry_vent",   name: "看破泄压", desc: "看破时引擎立刻凉下来，转速留在高处。" },
    { lv: 6, id: "oil_spray",    name: "炽油飞溅", desc: "锯热以后，火油不停溅到旁边的人（12 伤害），也削他们的架势。" },
    { lv: 8, id: "slide_rip",    name: "滑铲撕裂", desc: "冲刺后 1.2 秒内第一下锯上去，多撕一道暴击（46 伤害起）。" },
    { lv: 10, id: "overrev_saw", name: "狂啸超转", desc: "锯热时杀掉敌人，补 10 点油，震碎身边的子弹。" },
  ],
};

export function xpToLevel(xp) {
  let lv = 1;
  for (let i = 2; i <= 10; i++) {
    if (xp >= LEVEL_XP[i]) lv = i;
  }
  return lv;
}

export class WeaponMasterySystem {
  constructor(game) {
    this.game = game;
    this.data = this._load();
    this._mem = {}; // 每条词条自己记的东西，开新的一局就清
    this._hookEvents();
  }

  _load() {
    try {
      const raw = localStorage.getItem(MASTERY_SAVE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const out = {};
      for (const w of WEAPONS) {
        const cur = parsed[w.id] || {};
        out[w.id] = { xp: cur.xp || 0, kills: cur.kills || 0, parries: cur.parries || 0 };
      }
      return out;
    } catch {
      const out = {};
      for (const w of WEAPONS) out[w.id] = { xp: 0, kills: 0, parries: 0 };
      return out;
    }
  }

  save() {
    try { localStorage.setItem(MASTERY_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }

  getEntry(weaponId) {
    if (!this.data[weaponId]) this.data[weaponId] = { xp: 0, kills: 0, parries: 0 };
    return this.data[weaponId];
  }

  getLevel(weaponId) {
    return xpToLevel(this.getEntry(weaponId).xp);
  }

  hasVariant(weaponId, variantId) {
    const list = WEAPON_VARIANTS[weaponId] || [];
    const v = list.find(x => x.id === variantId);
    return !!(v && this.getLevel(weaponId) >= v.lv);
  }

  getUnlockedVariants(weaponId) {
    const lv = this.getLevel(weaponId);
    return (WEAPON_VARIANTS[weaponId] || []).filter(v => lv >= v.lv);
  }

  addXp(weaponId, amount, kind = "kill") {
    if (!weaponId || amount <= 0) return null;
    const entry = this.getEntry(weaponId);
    const prevLv = xpToLevel(entry.xp);
    entry.xp = Math.min(LEVEL_XP[10], entry.xp + amount);
    if (kind === "kill") entry.kills++;
    else if (kind === "parry") entry.parries++;
    const nextLv = xpToLevel(entry.xp);
    this.save();

    if (nextLv > prevLv) {
      const w = WEAPONS.find(x => x.id === weaponId);
      const unlocked = (WEAPON_VARIANTS[weaponId] || []).filter(v => v.lv > prevLv && v.lv <= nextLv);
      const vDesc = unlocked.length
        ? `解锁招式变体：${unlocked.map(u => `「${u.name}」`).join("、")}`
        : `继续击杀与看破以解锁 ${Math.min(10, nextLv + (nextLv % 2 === 0 ? 2 : 1))} 级招式变体`;
      this.game.audio?.playSynergy?.();
      this.game.ui?.showToast?.(`${w?.name || weaponId} 熟练度升至 ${nextLv} 级!`, vDesc, w?.color || "#38f2ff", "quiet");
      if (this.game.player) {
        this.game.vfx?.addRing?.(this.game.player.x, this.game.player.y, 165, w?.color || "#f5c451", 7, 0.42);
      }
      return { prevLv, nextLv, unlocked };
    }
    return null;
  }

  _hookEvents() {
    const g = this.game;
    if (g.__SB_MASTERY_HOOKED__ || !g.events?.on) return;
    g.__SB_MASTERY_HOOKED__ = true;

    g.events.on("kill", ({ enemy }) => {
      if (g.sandbox || !g.weapon?.id) return;
      const wId = g.weapon.id;
      this.addXp(wId, enemy?.isBoss ? 40 : enemy?.elite ? 20 : 10, "kill");
    });

    g.events.on("parry", ({ player }) => {
      if (!g.weapon?.id || !player) return;
      const wId = g.weapon.id;
      if (!g.sandbox) this.addXp(wId, 25, "parry");
    });

    // 词条：手里这把已经解锁的，挨个去叫（src/content/mastery-perks.js）
    for (const name of PERK_EVENTS) g.events.on(name, d => this._runPerks(name, d));
    g.events.on("start", () => { this._mem = {}; });
    g.events.on("step", d => {
      const p = g.player;
      if (g.mode !== "playing" || !p) return;
      this._runPerks("step", d);
      const dashing = p.dashTimer > 0;
      if (dashing && !this._dashing) this._runPerks("dash", d);
      if (dashing) this._runPerks("dashing", d);
      this._dashing = dashing;
    });
  }

  _runPerks(event, d) {
    const g = this.game, p = g.player, wId = g.weapon?.id, list = PERKS[wId];
    if (!list || !p || (this._busy && event === "hit")) return; // 词条自己打中的不再触发「打中」类的词条
    for (const id in list) {
      const run = list[id][event];
      if (!run || !this.hasVariant(wId, id)) continue;
      const was = this._busy;
      this._busy = true;
      try { run({ g, p, d, dt: d?.dt || 0, mem: (this._mem[`${wId}:${id}`] ||= {}) }); } finally { this._busy = was; }
    }
  }

  renderMasteryPanelHtml() {
    return `
      <div style="margin-top:16px;padding:14px 16px;border-radius:16px;background:rgba(8,14,26,.92);border:1px solid rgba(56,242,255,.32)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:900;color:#38f2ff">
            <span style="width:18px;height:18px;display:inline-flex">${iconSvg("blade")}</span>
            <span>兵器熟练度 · 1–10 级（每两级解锁一条）</span>
          </div>
          <span style="font-size:11.5px;color:#94a3b8">击杀 +10 经验 · 看破 +25 经验</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">
          ${ownWeapons(this.game).map(w => {
            const entry = this.getEntry(w.id);
            const lv = xpToLevel(entry.xp);
            const curFloor = LEVEL_XP[lv] || 0;
            const nextCeil = lv < 10 ? LEVEL_XP[lv + 1] : LEVEL_XP[10];
            const pct = lv >= 10 ? 100 : Math.min(100, Math.round(((entry.xp - curFloor) / Math.max(1, nextCeil - curFloor)) * 100));
            const vars = WEAPON_VARIANTS[w.id] || [];
            return `
              <div style="padding:11px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.1)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
                  <strong style="color:${w.color};font-size:13.5px">${w.name}</strong>
                  <span style="font:900 12px/1 ui-monospace,monospace;color:#f5c451">${lv}/10 级</span>
                </div>
                <div style="height:5px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;margin-bottom:6px">
                  <div style="width:${pct}%;height:100%;background:${w.color}"></div>
                </div>
                <div style="font-size:10.5px;color:#94a3b8;margin-bottom:7px">击杀 ${entry.kills} · 看破 ${entry.parries} · 经验 ${entry.xp}/${nextCeil}</div>
                <div style="display:flex;flex-direction:column;gap:4px">
                  ${vars.map(v => {
                    const on = lv >= v.lv;
                    return `<div style="font-size:10.5px;line-height:1.38;color:${on ? "#e2e8f0" : "#8aa0bc"}">
                      <b style="color:${on ? w.color : "#94a3b8"}">[${v.lv} 级] ${v.name}</b>：${v.desc}
                    </div>`;
                  }).join("")}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }
}
