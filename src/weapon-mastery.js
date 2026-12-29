// V0018: Weapon Mastery (10 Levels per Weapon via Kills + Parries -> 5 Move Variants at Lv 2/4/6/8/10, ZERO raw stat padding!)
// Persisted in starblade_weapon_mastery_v1; uses vector icons from icons.js.

import { WEAPONS } from "./weapons.js";
import { iconSvg } from "./icons.js";

const MASTERY_SAVE_KEY = "starblade_weapon_mastery_v1";

// Cumulative XP thresholds for Lv 1 .. Lv 10 (Kill = +10 XP, Parry = +25 XP)
export const LEVEL_XP = [0, 0, 50, 130, 240, 380, 560, 780, 1050, 1380, 1800];

export const WEAPON_VARIANTS = {
  katana: [
    { lv: 2, id: "fast_sheath",  name: "速收居合", desc: "收刀进架势时间由 0.6 秒缩短至 0.42 秒。" },
    { lv: 4, id: "linger_wave",  name: "双轨留刃", desc: "留刃开始召回瞬间向最近敌人发射一道青光剑波。" },
    { lv: 6, id: "parry_iai",    name: "弹反瞬居合", desc: "弹反成功瞬间立刻进入满闪光真·居合架势。" },
    { lv: 8, id: "cross_draw",   name: "十字拔刀", desc: "真·居合拔刀斩附加垂直交叉斩击波。" },
    { lv: 10, id: "storm_linger", name: "无双星闪", desc: "留刃旋斩期间周期向周围敌军劈出居合雷弧。" },
  ],
  daggers: [
    { lv: 2, id: "chain_pin",    name: "疾影连钉", desc: "影步瞬杀击杀目标后立刻向附近新敌甩出追击影钉。" },
    { lv: 4, id: "dash_clone",   name: "分身影刃", desc: "冲刺起点释放一枚爆裂影刃环切割周围敌人。" },
    { lv: 6, id: "parry_knives", name: "弹反双星", desc: "弹反成功时额外发射 2 枚自动追踪紫色飞刃。" },
    { lv: 8, id: "frost_blink",  name: "霜影背刺", desc: "影步瞬杀落地对 13 米内敌群施加冰缓冲击环。" },
    { lv: 10, id: "shadow_fan",  name: "幻影绝杀", desc: "每累计 8 次命中自动释放全周 360° 交叉影阵。" },
  ],
  scythe: [
    { lv: 2, id: "vortex_pull",  name: "磁吸旋风", desc: "第 3 击旋风触发范围聚怪，将周围 21 米敌军拉向中心。" },
    { lv: 4, id: "parry_soul",   name: "续魂弹反", desc: "成功弹反直接叠 +1 层吸魂并刷新 8 秒持续时间。" },
    { lv: 6, id: "soul_clear",   name: "魂爆清弹", desc: "满 3 层吸魂状态下旋风可震碎身周 15 米敌方弹幕。" },
    { lv: 8, id: "reap_nova",    name: "收割余震", desc: "重镰击杀敌人时原地爆发小型猩红灵魂冲击波。" },
    { lv: 10, id: "abyss_wake",  name: "裂渊镰域", desc: "满层吸魂冲刺时在路径引爆灼热裂渊星环。" },
  ],
  lance: [
    { lv: 2, id: "kick_recall",  name: "闪电回矛", desc: "空手飞踢命中敌军时立刻将插墙星矛的召回倒计时缩短 0.5 秒。" },
    { lv: 4, id: "wall_emp",     name: "磁爆落点", desc: "投掷星矛钉入墙壁瞬间触发 15 米高压电磁震荡环。" },
    { lv: 6, id: "parry_rail",   name: "弹反轨道炮", desc: "弹反成功时自动向最近敌人轰出一道穿透细轨激光。" },
    { lv: 8, id: "catch_shock",  name: "回程震击", desc: "捡回或召回星矛归手瞬间释放电弧震飞贴身敌人。" },
    { lv: 10, id: "twin_rails",  name: "双轨共振", desc: "第 3 击重刺额外向左右 ±14° 射出两道辅轨电磁光束。" },
  ],
  chakram: [
    { lv: 2, id: "parry_ring",   name: "弹反增环", desc: "成功弹反同样获得 +1 枚同场相位光环（上限仍为 3）。" },
    { lv: 4, id: "catch_dash",   name: "接环瞬冲", desc: "亲手接住返回的光环时立刻恢复 1 次冲刺次数。" },
    { lv: 6, id: "mirror_throw", name: "双环交叉", desc: "接环增幅状态掷环时额外射出一枚反角度副环。" },
    { lv: 8, id: "wall_shards",  name: "相位折射", desc: "回旋刃撞墙折返时向外散射 2 枚追踪青绿星片。" },
    { lv: 10, id: "tether_beam", name: "风暴电弧", desc: "场上同时存在 3 枚光环时周期电击连线附近的敌人。" },
  ],
  gauntlets: [
    { lv: 2, id: "parry_ki",     name: "弹反聚劲", desc: "成功弹反直接获得 +3 格拳劲！" },
    { lv: 4, id: "aftershock",   name: "碎地余波", desc: "第 3 击重轰后释放一圈震散近身弹幕的烈焰气浪。" },
    { lv: 6, id: "wall_det",     name: "贯墙爆破", desc: "爆气冲击波消散或撞墙时引爆 18 米烈日范围震爆。" },
    { lv: 8, id: "dash_tackle",  name: "冲锋铁山靠", desc: "冲刺擦过或撞击近身敌军时额外 +2 格拳劲。" },
    { lv: 10, id: "back_blast",  name: "双星爆气", desc: "满 10 格爆气时同步向身后释放保护性反冲气浪。" },
  ],
  anchor: [
    { lv: 2, id: "ice_drag",     name: "寒链拖拽", desc: "投锚命中目标后收链附带寒霜减速冲击波。" },
    { lv: 4, id: "parry_slam",   name: "弹反沉砸", desc: "弹反成功瞬间下一次重锚砸击范围扩大 25%。" },
    { lv: 6, id: "anchor_quake", name: "冰海震潮", desc: "第 3 击重砸落地掀起环状寒潮推开贴身弹幕。" },
    { lv: 8, id: "chain_pull",   name: "回链聚敌", desc: "召回霜鲸锚路径上的小怪向锚点微幅聚拢。" },
    { lv: 10, id: "whale_wake",  name: "深海鲸啸", desc: "蓄满重锚击杀敌军触发冰晶碎裂二次震爆。" },
  ],
  bow: [
    { lv: 2, id: "frost_nock",   name: "速弦凝霜", desc: "满蓄力拉弓耗时缩短，箭矢附带冰霜轨迹。" },
    { lv: 4, id: "parry_volley", name: "弹反冰齐射", desc: "成功弹反立刻朝目标散射三支寒冰追箭。" },
    { lv: 6, id: "pierce_chill", name: "贯霜穿矢", desc: "满蓄重箭穿透首名敌人后维持满额伤害。" },
    { lv: 8, id: "backstep_ice", name: "后跳霜阵", desc: "冲刺拉开身位时在原地留下短暂冰霜减速区。" },
    { lv: 10, id: "aurora_shot", name: "极光箭雨", desc: "满蓄暴击命中时引发小范围极光晶矢落雨。" },
  ],
  hammer: [
    { lv: 2, id: "beat_spark",   name: "合拍溅火", desc: "踩中锻打节拍挥锤时迸发环形熔铁火花。" },
    { lv: 4, id: "parry_anvil",  name: "弹反铁砧", desc: "成功弹反直接叠满锻锤蓄势与破韧加成。" },
    { lv: 6, id: "molten_crack", name: "裂地熔缝", desc: "第 3 击重砸沿地面留下一道短暂炽热余烬带。" },
    { lv: 8, id: "heavy_guard",  name: "重锻霸体", desc: "重砸后摇段获得短暂抗打断与小幅减伤。" },
    { lv: 10, id: "forge_nova",  name: "地心轰鸣", desc: "破韧击杀敌军时引爆 16 米熔心震荡波。" },
  ],
  chainsaw: [
    { lv: 2, id: "rev_boost",    name: "瞬转拉锯", desc: "起手连锯更快进入高转数红热切割状态。" },
    { lv: 4, id: "parry_vent",   name: "弹反泄压", desc: "成功弹反立刻排散过热积蓄并延续高转数。" },
    { lv: 6, id: "oil_spray",    name: "炽油飞溅", desc: "高转锯切命中时向外泼洒灼热火花削弱护盾。" },
    { lv: 8, id: "slide_rip",    name: "滑铲撕裂", desc: "冲刺滑铲贴近目标后首段锯切必触发暴击。" },
    { lv: 10, id: "overrev_saw", name: "狂啸超转", desc: "满转锯切击杀敌人延长超频锯刃并清碎近弹。" },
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
    this._hitTick = 0;
    this._tetherCd = 0;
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
        : `继续击杀与弹反以解锁 ${Math.min(10, nextLv + (nextLv % 2 === 0 ? 2 : 1))} 级招式变体`;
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

      // Scythe Lv 8: Reap Nova on kill!
      if (wId === "scythe" && this.hasVariant("scythe", "reap_nova") && enemy) {
        g.vfx?.addRing?.(enemy.x, enemy.y, 115, "#ff3b6b", 5, 0.28);
        for (const other of g.enemies.slice()) {
          if (other.hp > 0 && other !== enemy && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 115) {
            g.damageEnemy(other, Math.round(24 * g.player.dmgMult), false, 0, 0, false);
          }
        }
      }

      // Daggers Lv 2: Chain Pin if killed right after shadow warp!
      if (wId === "daggers" && this.hasVariant("daggers", "chain_pin") && g.player?.shadowPin?.lastWarp?.targetId === enemy?.id) {
        const nxt = g.enemies.find(o => o.hp > 0 && o !== enemy);
        if (nxt) {
          const a = Math.atan2(nxt.y - g.player.y, nxt.x - g.player.x);
          g.player.shadowPin.proj = { x: g.player.x, y: g.player.y, vx: Math.cos(a) * 1180, vy: Math.sin(a) * 1180, angle: a, life: 0.46 };
        }
      }
    });

    g.events.on("parry", ({ player }) => {
      if (!g.weapon?.id || !player) return;
      const wId = g.weapon.id;
      if (!g.sandbox) this.addXp(wId, 25, "parry");

      // Katana Lv 6: Parry immediately readies Just-Frame Iaijutsu!
      if (wId === "katana" && this.hasVariant("katana", "parry_iai") && player.iaijutsu) {
        player.iaijutsu.ready = true;
        player.iaijutsu.flashTimer = 0.55;
        g.vfx?.addText?.(player.x, player.y - 54, "弹反瞬居合!", "#f5c451", 19, -46, 0.7);
      }
      // Daggers Lv 6: Parry fires 2 homing violet throwing knives!
      if (wId === "daggers" && this.hasVariant("daggers", "parry_knives")) {
        for (const off of [-0.32, 0.32]) {
          const a = player.aimAngle + off;
          g.bullets.push({
            x: player.x, y: player.y, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760,
            r: 8, dmg: Math.round(28 * player.dmgMult), color: "#c084fc",
            friendly: true, homing: true, life: 0.9, angle: a,
          });
        }
      }
      // Scythe Lv 4: Parry stacks +1 Soul Siphon & refreshes 8s timer!
      if (wId === "scythe" && this.hasVariant("scythe", "parry_soul") && player.scytheSoul) {
        player.scytheSoul.stacks = Math.min(3, player.scytheSoul.stacks + 1);
        player.scytheSoul.timer = 8.0;
      }
      // Lance Lv 6: Parry fires a piercing counter railbeam at nearest enemy!
      if (wId === "lance" && this.hasVariant("lance", "parry_rail")) {
        const t = g.enemies.find(e => e.hp > 0);
        if (t) {
          g.vfx?.addBeam?.(player.x, player.y, t.x, t.y, "#38bdf8", 18, 0.22);
          g.damageEnemy(t, Math.round(46 * player.dmgMult), true, 0, 0, true);
        }
      }
      // Chakram Lv 2: Parry grants +1 extra chakram ring (up to 3 total)!
      if (wId === "chakram" && this.hasVariant("chakram", "parry_ring") && player.chakramMastery) {
        player.chakramMastery.extraRings = Math.min(2, player.chakramMastery.extraRings + 1);
      }
      // Gauntlets Lv 2: Parry grants +3 Fist Ki!
      if (wId === "gauntlets" && this.hasVariant("gauntlets", "parry_ki") && player.gauntletFury) {
        player.gauntletFury.ki = Math.min(player.gauntletFury.maxKi, player.gauntletFury.ki + 3);
        player.gauntletFury.decayTimer = 5.0;
      }
    });

    g.events.on("hit", () => {
      if (g.weapon?.id !== "daggers" || !this.hasVariant("daggers", "shadow_fan")) return;
      this._hitTick++;
      if (this._hitTick % 8 === 0 && g.player) {
        g.vfx?.addRing?.(g.player.x, g.player.y, 130, "#c084fc", 6, 0.25);
        for (const e of g.enemies.slice()) {
          if (e.hp > 0 && Math.hypot(e.x - g.player.x, e.y - g.player.y) <= 135) {
            g.damageEnemy(e, Math.round(22 * g.player.dmgMult), true, 0, 0, false);
          }
        }
      }
    });

    g.events.on("step", ({ dt }) => {
      if (g.mode !== "playing" || !g.player) return;
      // Chakram Lv 10: Storm Tether Beam when 3 rings are active simultaneously!
      if (g.weapon?.id === "chakram" && this.hasVariant("chakram", "tether_beam")) {
        const rings = g.bullets.filter(b => b.isChakram);
        if (rings.length >= 3) {
          this._tetherCd -= dt;
          if (this._tetherCd <= 0) {
            this._tetherCd = 0.25;
            const target = g.enemies.find(e => e.hp > 0 && Math.hypot(e.x - rings[0].x, e.y - rings[0].y) < 180);
            if (target) {
              g.vfx?.addBolt?.(rings[0].x, rings[0].y, target.x, target.y, "#1ed760", 3, 0.16);
              g.damageEnemy(target, Math.round(18 * g.player.dmgMult), false, 0, 0, false);
            }
          }
        }
      }
    });
  }

  renderMasteryPanelHtml() {
    return `
      <div style="margin-top:16px;padding:14px 16px;border-radius:16px;background:rgba(8,14,26,.92);border:1px solid rgba(56,242,255,.32)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:900;color:#38f2ff">
            <span style="width:18px;height:18px;display:inline-flex">${iconSvg("blade")}</span>
            <span>十大兵器熟练度 · 1–10 级（每两级解锁专属招式变体）</span>
          </div>
          <span style="font-size:11.5px;color:#94a3b8">击杀 +10 经验 · 弹反 +25 经验</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">
          ${WEAPONS.map(w => {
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
                <div style="font-size:10.5px;color:#94a3b8;margin-bottom:7px">击杀 ${entry.kills} · 弹反 ${entry.parries} · 经验 ${entry.xp}/${nextCeil}</div>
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
