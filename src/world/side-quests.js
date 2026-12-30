// V0066 十条支线系统：覆盖 找人 / 护送 / 清据点 / 追赃 / 解谜 五大类共 10 条独立支线，每条目标玩法互不重复，支持对话接取与 [J] 委托日志切换追踪！
import { drawPasserby } from "./passersby.js";
import { remapKey, actionLabel } from "../settings.js";
import { createEnemy } from "../enemies.js";
import { iconSvg } from "../icons.js";
import { FOLK } from "./city-data.js";
import { glow, FONT } from "./city.js";
import { isColdSpot } from "./pacing.js";

const TAU = Math.PI * 2;

export const SIDE_QUESTS = [
  {
    id: "sq_find_courier",
    title: "失联信使",
    category: "找人",
    objectiveType: "find_beacon",
    color: "#38f2ff",
    icon: "comet",
    giver: "luo",
    reward: 55,
    desc: "雨港北巷发来微弱求救信标，沿信号找到躲在暗巷后的受伤信使并带回加密口信。",
    hint: "前往雨港北街定位脉冲求救信标",
    data: { x: 690, y: 1460 },
  },
  {
    id: "sq_find_cat",
    title: "雨夜黑猫",
    category: "找人",
    objectiveType: "find_quiet",
    color: "#5ef2c2",
    icon: "heart",
    giver: "teahouse",
    reward: 50,
    desc: "阿岚养在茶馆的霓虹瞳黑猫溜进了集市西街，轻步靠近安抚它（别冲刺惊吓）即可带回。",
    hint: "步行轻靠近集市西街的黑猫并安抚",
    data: { x: 2185, y: 1680 },
  },
  {
    id: "sq_escort_cart",
    title: "冷链护航",
    category: "护送",
    objectiveType: "escort_follow",
    color: "#ffb347",
    icon: "sprint",
    giver: "skewer",
    reward: 75,
    desc: "护送大虎的悬浮冰鲜货车穿过北侧熔炉吊桥抵达熔炉前街，留神桥头劫匪拦截！",
    hint: "贴近悬浮货车护送至熔炉北口",
    data: { start: { x: 2825, y: 1340 }, dest: { x: 2825, y: 760 } },
  },
  {
    id: "sq_escort_vip",
    title: "冰桥引路",
    category: "护送",
    objectiveType: "escort_vip",
    color: "#9be8ff",
    icon: "dodge",
    giver: "watcher",
    reward: 75,
    desc: "林伯的年轻检修学徒被困在水厂南口，带她安全走过西侧冰桥返回雨港大道。",
    hint: "引领水厂检修学徒安全抵达雨港大道",
    data: { start: { x: 700, y: 920 }, dest: { x: 650, y: 1620 } },
  },
  {
    id: "sq_outpost_dock",
    title: "码头暗哨",
    category: "清据点",
    objectiveType: "clear_outpost",
    color: "#ff5a48",
    icon: "clash",
    giver: "bladesmith",
    reward: 70,
    desc: "一伙暴走劫掠小队霸占了雨港东南卸货码头，彻底清剿据点内的 3 名精英守卫。",
    hint: "清剿雨港东南码头的 3 名劫掠小队",
    data: { x: 1020, y: 2020, squad: [["hound", -70, -35], ["rusher", 70, -30], ["shooter", 0, 60]] },
  },
  {
    id: "sq_outpost_foundry",
    title: "拆毁干扰塔",
    category: "清据点",
    objectiveType: "destroy_relay",
    color: "#ff7a2e",
    icon: "heavy",
    giver: "engineer",
    reward: 75,
    desc: "熔炉西侧浇铸场竖起了两座敌军电磁干扰塔，挥刀劈碎两座红光中继柱！",
    hint: "挥刀摧毁熔炉西侧的 2 座信号干扰塔",
    data: { towers: [{ x: 2480, y: 625 }, { x: 2670, y: 550 }] },
  },
  {
    id: "sq_recover_ledger",
    title: "追回黑市账本",
    category: "追赃",
    objectiveType: "chase_thief",
    color: "#ffd166",
    icon: "rapid",
    giver: "shopkeeper",
    reward: 80,
    desc: "一名高速数据飞贼顺走了老陈的供货账本并沿集市环路逃窜，拦下并击倒他夺回账本！",
    hint: "追捕并击倒集市环路上的高速数据飞贼",
    data: {
      start: { x: 2825, y: 1740 },
      loop: [[2825, 1740], [2825, 1520], [2280, 1700], [2825, 1960]],
    },
  },
  {
    id: "sq_recover_crates",
    title: "回收香料散货",
    category: "追赃",
    objectiveType: "collect_stolen",
    color: "#fb923c",
    icon: "bomb",
    giver: "skewer",
    reward: 60,
    desc: "劫匪溃逃时把三箱星火香料遗落在雨港天桥与集市沿线，把全部 3 只发光货箱捡回来。",
    hint: "沿雨港天桥与集市大街回收 3 只失窃香料箱",
    data: { crates: [{ x: 1580, y: 1720 }, { x: 1860, y: 1720 }, { x: 2620, y: 1745 }] },
  },
  {
    id: "sq_puzzle_valves",
    title: "三阀泄压",
    category: "解谜",
    objectiveType: "puzzle_sequence",
    color: "#a78bfa",
    icon: "lightning",
    giver: "engineer",
    reward: 85,
    desc: "熔炉主干道三座高压阀需按 ①蓝 → ②金 → ③红 顺序挥刀开启，顺序错误会重置！",
    hint: "按 ①蓝 → ②金 → ③红 顺序开启熔炉三座压力阀",
    data: {
      valves: [
        { x: 2780, y: 585, order: 1, label: "① 蓝阀", color: "#38f2ff" },
        { x: 2980, y: 585, order: 2, label: "② 金阀", color: "#ffd166" },
        { x: 3180, y: 585, order: 3, label: "③ 红阀", color: "#ff5a48" },
      ],
    },
  },
  {
    id: "sq_puzzle_runes",
    title: "水镜三星阵",
    category: "解谜",
    objectiveType: "puzzle_harmony",
    color: "#c084fc",
    icon: "frost",
    giver: "fortune",
    reward: 90,
    desc: "冰封水厂三座星象地砖需在 14 秒限时内连续踏亮形成共振，利用冲刺一口气串联三点！",
    hint: "在 14 秒内连续踏亮冰封水厂三座星象地砖",
    data: {
      limit: 14,
      nodes: [{ x: 500, y: 585 }, { x: 700, y: 470 }, { x: 700, y: 740 }],
    },
  },
];

const SQ_CSS = `
.sbsq-overlay{
  position:fixed;inset:0;z-index:50;display:none;align-items:center;justify-content:center;padding:24px;
  background:rgba(4,6,16,.76);backdrop-filter:blur(6px);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
}
.sbsq-overlay.open{display:flex}
.sbsq-panel{
  width:min(1040px,95vw);max-height:92vh;display:flex;flex-direction:column;border-radius:18px;overflow:hidden;
  background:linear-gradient(155deg,rgba(14,19,36,.98),rgba(8,10,22,.99));
  border:1.5px solid rgba(56,242,255,.5);box-shadow:0 24px 68px rgba(0,0,0,.88);color:#f3f7ff;
}
.sbsq-head{
  display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;
  border-bottom:1px solid rgba(255,255,255,.1);background:rgba(56,242,255,.06);
}
.sbsq-title{font-size:18px;font-weight:900;color:#fff;display:flex;align-items:center;gap:10px}
.sbsq-title .ic{width:19px;height:19px;color:#38f2ff}
.sbsq-sub{font-size:11.5px;color:#94a3b8;font-weight:600;margin-top:2px}
.sbsq-close{
  border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#fff;
  border-radius:9px;padding:5px 12px;font-size:12px;font-weight:800;cursor:pointer;transition:border-color .15s,background .15s;
}
.sbsq-close:hover,.sbsq-close:focus-visible{border-color:#38f2ff;background:rgba(56,242,255,.14);outline:none}
.sbsq-grid{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px 16px 14px;overflow-y:auto;
}
.sbsq-grid::-webkit-scrollbar{width:7px}
.sbsq-grid::-webkit-scrollbar-track{background:rgba(10,14,28,.65);border-radius:99px}
.sbsq-grid::-webkit-scrollbar-thumb{background:rgba(56,242,255,.52);border-radius:99px}
.sbsq-card{
  display:flex;flex-direction:column;gap:4px;padding:9px 12px;border-radius:11px;
  background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);
}
.sbsq-card.active{border-color:#38f2ff;background:rgba(56,242,255,.1);box-shadow:0 0 18px rgba(56,242,255,.16)}
.sbsq-card.done{border-color:rgba(94,242,194,.42);background:rgba(94,242,194,.06)}
.sbsq-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sbsq-name{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:900;color:#fff}
.sbsq-name .ic{width:16px;height:16px;flex:none}
.sbsq-cat{
  font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;
  background:rgba(255,255,255,.09);color:#e2e8f0;
}
.sbsq-desc{font-size:11.5px;line-height:1.38;color:#cbd5e1;margin:0}
.sbsq-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px}
.sbsq-meta{font-size:11px;color:#ffd166;font-weight:800}
.sbsq-btn{
  border:1px solid rgba(56,242,255,.55);background:rgba(56,242,255,.16);color:#fff;
  border-radius:7px;padding:4px 10px;font-size:11.5px;font-weight:800;cursor:pointer;transition:border-color .15s,background .15s;
}
.sbsq-btn:hover:not(:disabled),.sbsq-btn:focus-visible:not(:disabled){border-color:#38f2ff;background:rgba(56,242,255,.28);outline:none}
.sbsq-btn.tracking{border-color:#ffd166;background:rgba(255,209,102,.2);color:#ffe082}
.sbsq-btn.done,.sbsq-btn:disabled{opacity:1;border-color:rgba(148,163,184,.28);background:#172033;color:#94a3b8;cursor:not-allowed}
.sbsq-btn.done{border-color:rgba(94,242,194,.36);color:#6ee7b7}
`;

export class SideQuestSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.boardOpen = false;
    this.rt = null;
    this._injectStyles();
    this._mountDom();
    this._bindEvents();
    window.__STARBLADE_SIDEQUESTS__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (!s.sideQuests || typeof s.sideQuests !== "object") {
      s.sideQuests = { accepted: [], completed: [], activeId: null };
    }
    if (!Array.isArray(s.sideQuests.accepted)) s.sideQuests.accepted = [];
    if (!Array.isArray(s.sideQuests.completed)) s.sideQuests.completed = [];
    return s.sideQuests;
  }

  applyMilestoneBonuses() {
    const sq = this._ensureSave();
    const tiers = Math.floor(sq.completed.length / 3);
    if (tiers > 0 && this.game?.player) {
      this.game.player.maxHp += tiers * 6;
      this.game.player.hp = this.game.player.maxHp;
    }
  }

  _injectStyles() {
    if (document.getElementById("sbsq-style")) return;
    const st = document.createElement("style");
    st.id = "sbsq-style";
    st.textContent = SQ_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (!document.getElementById("sbsq-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbsq-overlay";
      ov.className = "sbsq-overlay";
      ov.addEventListener("click", e => { if (e.target === ov) this.toggleBoard(false); });
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("sbsq-overlay");
    }
  }

  _bindEvents() {
    window.addEventListener("keydown", e => {
      if (!this.adv.active || this.game.mode !== "playing") return;
      if (remapKey(e.code) === "KeyJ" && !e.repeat && (this.boardOpen || (!this.adv.isModalOpen?.() && this.adv.down <= 0))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggleBoard();
      } else if (e.code === "Escape" && this.boardOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggleBoard(false);
      }
    }, true);

    this.game.events.on("slash", () => {
      if (!this.adv.active || this.adv.map?.id !== "city" || !this.rt) return;
      this._onPlayerSlash();
    });

    this.game.events.on("kill", ({ enemy }) => {
      if (!this.adv.active || this.adv.map?.id !== "city" || !this.rt || !enemy) return;
      if (this.rt.id === "sq_outpost_dock" && enemy.sqId === "sq_outpost_dock") {
        this.rt.killed = (this.rt.killed || 0) + 1;
        if (this.rt.killed >= this.rt.total) this.complete("sq_outpost_dock");
      } else if (this.rt.id === "sq_recover_ledger" && enemy.sqId === "sq_recover_ledger") {
        this.complete("sq_recover_ledger");
      }
    });
  }

  get activeQuest() {
    const sq = this._ensureSave();
    if (!sq.activeId || sq.completed.includes(sq.activeId)) return null;
    return SIDE_QUESTS.find(q => q.id === sq.activeId) || null;
  }

  getQuestForNpc(npcId) {
    const sq = this._ensureSave();
    // Prefer an uncompleted quest given by this NPC (active first, then unaccepted)
    const list = SIDE_QUESTS.filter(q => q.giver === npcId && !sq.completed.includes(q.id));
    if (!list.length) return null;
    return list.find(q => q.id === sq.activeId) || list[0];
  }

  accept(id) {
    const q = SIDE_QUESTS.find(o => o.id === id);
    if (!q) return false;
    const sq = this._ensureSave();
    if (sq.completed.includes(id)) return false;
    if (!sq.accepted.includes(id)) sq.accepted.push(id);
    sq.activeId = id;
    this._initRuntime(q);
    this.adv._persist();
    this.game.audio?.playPickup?.(true);
    this.game.ui?.showToast?.(`接取支线：${q.title}`, `${q.category} · ${q.hint}`, q.color);
    if (this.boardOpen) this.renderBoard();
    return true;
  }

  resetRuntimeForCity() {
    this._clearQuestEnemies();
    const q = this.activeQuest;
    if (q && this.adv.map?.id === "city") this._initRuntime(q);
    else this.rt = null;
  }

  _clearQuestEnemies() {
    const g = this.game;
    if (g?.enemies) g.enemies = g.enemies.filter(e => !e.sqId);
  }

  _initRuntime(q) {
    this._clearQuestEnemies();
    if (!q) { this.rt = null; return; }
    const d = q.data;
    if (q.objectiveType === "find_beacon" || q.objectiveType === "find_quiet") {
      this.rt = { id: q.id, x: d.x, y: d.y };
    } else if (q.objectiveType === "escort_follow" || q.objectiveType === "escort_vip") {
      this.rt = { id: q.id, x: d.start.x, y: d.start.y, dest: { ...d.dest }, ambushed: false, moving: false };
    } else if (q.objectiveType === "clear_outpost") {
      this.rt = { id: q.id, x: d.x, y: d.y, spawned: false, killed: 0, total: d.squad.length };
    } else if (q.objectiveType === "destroy_relay") {
      this.rt = { id: q.id, towers: d.towers.map((t, i) => ({ x: t.x, y: t.y, hp: 60, maxHp: 60, id: i })) };
    } else if (q.objectiveType === "chase_thief") {
      this.rt = { id: q.id, spawned: false, leg: 1, x: d.start.x, y: d.start.y };
    } else if (q.objectiveType === "collect_stolen") {
      this.rt = { id: q.id, crates: d.crates.map(c => ({ x: c.x, y: c.y, taken: false })) };
    } else if (q.objectiveType === "puzzle_sequence") {
      this.rt = { id: q.id, nextOrder: 1, valves: d.valves.map(v => ({ ...v, lit: false })), cooldown: 0 };
    } else if (q.objectiveType === "puzzle_harmony") {
      this.rt = { id: q.id, timer: 0, limit: d.limit, nodes: d.nodes.map(n => ({ ...n, lit: false })) };
    }
  }

  _spawnQuestEnemy(type, x, y, sqId, elite = false, hpMult = 1.2) {
    const g = this.game, map = this.adv.map;
    const [sx, sy] = map.walkable(x, y, 24) ? [x, y] : map.street(x, y);
    const e = createEnemy(type, sx, sy, map.tier(sx, sy) * hpMult, { elite, speedMult: 1.05, warm: !isColdSpot(map, sx, sy) });
    e.post = [[sx, sy], [sx, sy]];
    e.leg = 0;
    e.alert = true;
    e.sqId = sqId;
    g.enemies.push(e);
    g.vfx?.addRing?.(sx, sy, 70, "#ff5a48", 4, 0.35);
    return e;
  }

  complete(id) {
    const q = SIDE_QUESTS.find(o => o.id === id);
    const sq = this._ensureSave();
    if (!q || sq.completed.includes(id)) return false;
    const prevTier = Math.floor(sq.completed.length / 3);
    sq.completed.push(id);
    if (sq.activeId === id) {
      sq.activeId = sq.accepted.find(aid => !sq.completed.includes(aid)) || null;
    }
    this._clearQuestEnemies();
    this.rt = null;
    const g = this.game, p = g.player;
    if (g.meta?.data) {
      g.meta.data.shards = (g.meta.data.shards || 0) + q.reward;
      g.meta.save?.();
    }
    const nextTier = Math.floor(sq.completed.length / 3);
    let bonusTxt = `+${q.reward}✦ 星尘`;
    if (nextTier > prevTier) {
      p.maxHp += 6;
      p.hp = Math.min(p.maxHp, p.hp + 25);
      bonusTxt += " · 里程碑永久 +6 最大生命！";
    }
    this.adv._persist();
    g.audio?.playSynergy?.();
    g.vfx?.addRing?.(p.x, p.y, 190, q.color, 7, 0.5);
    g.ui?.showToast?.(`支线完成：${q.title} (${sq.completed.length}/10)`, bonusTxt, q.color);
    const nextQ = this.activeQuest;
    if (nextQ && this.adv.map?.id === "city") this._initRuntime(nextQ);
    if (this.boardOpen) this.renderBoard();
    return true;
  }

  _onPlayerSlash() {
    const p = this.game.player, rt = this.rt;
    if (!rt) return;
    if (rt.id === "sq_outpost_foundry") {
      let allDown = true;
      for (const tw of rt.towers) {
        if (tw.hp > 0 && Math.hypot(p.x - tw.x, p.y - tw.y) < 145) {
          tw.hp = Math.max(0, tw.hp - 35);
          this.game.vfx?.spawnSparks?.(tw.x, tw.y, 14, "#ff7a2e");
          this.game.vfx?.addRing?.(tw.x, tw.y, 75, "#ff7a2e", 4, 0.25);
          this.game.audio?.playHit?.(true);
        }
        if (tw.hp > 0) allDown = false;
      }
      if (allDown) this.complete("sq_outpost_foundry");
    } else if (rt.id === "sq_puzzle_valves" && rt.cooldown <= 0) {
      const hit = rt.valves.find(v => !v.lit && Math.hypot(p.x - v.x, p.y - v.y) < 125);
      if (hit) this._triggerValve(hit);
    }
  }

  _triggerValve(v) {
    const rt = this.rt, g = this.game;
    if (!rt || rt.id !== "sq_puzzle_valves") return;
    if (v.order === rt.nextOrder) {
      v.lit = true;
      rt.nextOrder++;
      rt.cooldown = 0.25;
      g.audio?.playPickup?.(true);
      g.vfx?.addRing?.(v.x, v.y, 90, v.color, 5, 0.35);
      g.vfx?.addText?.(v.x, v.y - 42, `${v.label} 已开启`, v.color, 18, -32, 0.9);
      if (rt.nextOrder > rt.valves.length) this.complete("sq_puzzle_valves");
    } else {
      rt.nextOrder = 1;
      rt.cooldown = 0.6;
      for (const o of rt.valves) o.lit = false;
      g.audio?.playWarning?.();
      g.vfx?.addRing?.(v.x, v.y, 100, "#ff4d5a", 5, 0.35);
      g.vfx?.addText?.(v.x, v.y - 42, "顺序错误！请按 ①蓝→②金→③红", "#ff6b81", 17, -28, 1.2);
    }
  }

  get waypoint() {
    const q = this.activeQuest, rt = this.rt;
    if (!q || !rt || this.adv.map?.id !== "city") return null;
    if (q.objectiveType === "find_beacon" || q.objectiveType === "find_quiet" || q.objectiveType === "clear_outpost") {
      return { x: rt.x, y: rt.y, label: q.title, color: q.color };
    }
    if (q.objectiveType === "escort_follow" || q.objectiveType === "escort_vip") {
      const p = this.game.player;
      return Math.hypot(p.x - rt.x, p.y - rt.y) < 220
        ? { x: rt.dest.x, y: rt.dest.y, label: `${q.title} · 终点`, color: q.color }
        : { x: rt.x, y: rt.y, label: `${q.title} · 护送目标`, color: q.color };
    }
    if (q.objectiveType === "destroy_relay") {
      const tw = rt.towers.find(t => t.hp > 0);
      return tw ? { x: tw.x, y: tw.y, label: q.title, color: q.color } : null;
    }
    if (q.objectiveType === "chase_thief") {
      const thief = this.game.enemies.find(e => e.sqId === "sq_recover_ledger" && e.hp > 0);
      return thief ? { x: thief.x, y: thief.y, label: "追捕飞贼", color: q.color } : { x: rt.x, y: rt.y, label: q.title, color: q.color };
    }
    if (q.objectiveType === "collect_stolen") {
      const cr = rt.crates.find(c => !c.taken);
      return cr ? { x: cr.x, y: cr.y, label: q.title, color: q.color } : null;
    }
    if (q.objectiveType === "puzzle_sequence") {
      const nv = rt.valves.find(v => v.order === rt.nextOrder);
      return nv ? { x: nv.x, y: nv.y, label: nv.label, color: nv.color } : null;
    }
    if (q.objectiveType === "puzzle_harmony") {
      const nd = rt.nodes.find(n => !n.lit);
      return nd ? { x: nd.x, y: nd.y, label: q.title, color: q.color } : null;
    }
    return null;
  }

  get progressText() {
    const q = this.activeQuest, rt = this.rt;
    if (!q || !rt) return "";
    if (q.objectiveType === "escort_follow" || q.objectiveType === "escort_vip") {
      return `距终点 ${Math.round(Math.hypot(rt.dest.x - rt.x, rt.dest.y - rt.y) / 10)} 米`;
    }
    if (q.objectiveType === "clear_outpost") return `肃清 ${rt.killed}/${rt.total}`;
    if (q.objectiveType === "destroy_relay") return `已摧毁 ${rt.towers.filter(t => t.hp <= 0).length}/${rt.towers.length}`;
    if (q.objectiveType === "collect_stolen") return `已回收 ${rt.crates.filter(c => c.taken).length}/${rt.crates.length}`;
    if (q.objectiveType === "puzzle_sequence") return `进度 ${rt.nextOrder - 1}/${rt.valves.length}`;
    if (q.objectiveType === "puzzle_harmony") {
      const n = rt.nodes.filter(o => o.lit).length;
      return rt.timer > 0 ? `共振 ${n}/3 · 余 ${rt.timer.toFixed(1)} 秒` : `踏亮 ${n}/3`;
    }
    return q.category;
  }

  update(dt) {
    if (!this.adv.active || this.adv.map?.id !== "city" || this.adv.down > 0) return;
    const q = this.activeQuest;
    if (!q) { this.rt = null; return; }
    if (!this.rt || this.rt.id !== q.id) this._initRuntime(q);
    const rt = this.rt, p = this.game.player, g = this.game;

    if (q.objectiveType === "find_beacon") {
      if (Math.hypot(p.x - rt.x, p.y - rt.y) < 74) this.complete(q.id);
    } else if (q.objectiveType === "find_quiet") {
      const d = Math.hypot(p.x - rt.x, p.y - rt.y);
      if (d < 74 && (p.dashTimer || 0) <= 0) this.complete(q.id);
    } else if (q.objectiveType === "escort_follow" || q.objectiveType === "escort_vip") {
      const distP = Math.hypot(p.x - rt.x, p.y - rt.y);
      const dx = rt.dest.x - rt.x, dy = rt.dest.y - rt.y, rem = Math.hypot(dx, dy);
      rt.moving = distP < 250;
      if (rt.moving && rem > 12) {
        const spd = q.objectiveType === "escort_follow" ? 138 : 148;
        rt.x += (dx / rem) * spd * dt;
        rt.y += (dy / rem) * spd * dt;
      }
      if (!rt.ambushed && rem < Math.hypot(q.data.dest.x - q.data.start.x, q.data.dest.y - q.data.start.y) * 0.58) {
        rt.ambushed = true;
        this._spawnQuestEnemy("rusher", rt.x - 45, rt.y - 30, q.id, false, 1.0);
        this._spawnQuestEnemy("hound", rt.x + 45, rt.y + 30, q.id, false, 1.0);
        g.vfx?.addText?.(rt.x, rt.y - 52, "劫匪拦截！掩护目标！", "#ff7a2e", 18, -32, 1.3);
      }
      if (rem < 54) this.complete(q.id);
    } else if (q.objectiveType === "clear_outpost") {
      if (!rt.spawned && Math.hypot(p.x - rt.x, p.y - rt.y) < 420) {
        rt.spawned = true;
        for (const [type, ox, oy] of q.data.squad) {
          this._spawnQuestEnemy(type, rt.x + ox, rt.y + oy, q.id, true, 1.25);
        }
        g.vfx?.addText?.(rt.x, rt.y - 60, "码头暗哨现身！", "#ff5a48", 20, -34, 1.2);
      }
    } else if (q.objectiveType === "chase_thief") {
      if (!rt.spawned && Math.hypot(p.x - rt.x, p.y - rt.y) < 380) {
        rt.spawned = true;
        const thief = this._spawnQuestEnemy("skater", rt.x, rt.y, q.id, true, 1.35);
        thief.color = "#ffd166";
        g.vfx?.addText?.(rt.x, rt.y - 52, "数据飞贼逃窜中！截住他！", "#ffd166", 19, -34, 1.4);
      } else if (rt.spawned) {
        const thief = g.enemies.find(e => e.sqId === "sq_recover_ledger" && e.hp > 0);
        if (thief) {
          const wp = q.data.loop[rt.leg % q.data.loop.length];
          const dx = wp[0] - thief.x, dy = wp[1] - thief.y, dd = Math.hypot(dx, dy);
          if (dd < 42) rt.leg = (rt.leg + 1) % q.data.loop.length;
          else {
            thief.vx = (dx / dd) * 195;
            thief.vy = (dy / dd) * 195;
          }
        }
      }
    } else if (q.objectiveType === "collect_stolen") {
      let left = 0;
      for (const c of rt.crates) {
        if (!c.taken && Math.hypot(p.x - c.x, p.y - c.y) < 66) {
          c.taken = true;
          g.audio?.playPickup?.(true);
          g.vfx?.addRing?.(c.x, c.y, 84, q.color, 5, 0.35);
          g.vfx?.addText?.(c.x, c.y - 36, "回收香料箱", q.color, 17, -34, 0.9);
        }
        if (!c.taken) left++;
      }
      if (left === 0) this.complete(q.id);
    } else if (q.objectiveType === "puzzle_sequence") {
      rt.cooldown = Math.max(0, (rt.cooldown || 0) - dt);
      if (rt.cooldown <= 0) {
        const stepped = rt.valves.find(v => !v.lit && Math.hypot(p.x - v.x, p.y - v.y) < 52);
        if (stepped) this._triggerValve(stepped);
      }
    } else if (q.objectiveType === "puzzle_harmony") {
      if (rt.timer > 0) {
        rt.timer -= dt;
        if (rt.timer <= 0) {
          rt.timer = 0;
          for (const n of rt.nodes) n.lit = false;
          g.audio?.playWarning?.();
          g.vfx?.addText?.(p.x, p.y - 46, "三星共振超时，重新踏阵！", "#c084fc", 17, -30, 1.2);
        }
      }
      for (const n of rt.nodes) {
        if (!n.lit && Math.hypot(p.x - n.x, p.y - n.y) < 58) {
          n.lit = true;
          if (rt.timer <= 0) rt.timer = rt.limit;
          g.audio?.playPickup?.(true);
          g.vfx?.addRing?.(n.x, n.y, 90, q.color, 5, 0.35);
        }
      }
      if (rt.nodes.every(n => n.lit)) this.complete(q.id);
    }
  }

  drawBelow(ctx, t) {
    const q = this.activeQuest, rt = this.rt, v = this.adv.view;
    if (!q || !rt || this.adv.map?.id !== "city") return;

    const pulse = 1 + Math.sin(t * 5) * 0.14;
    if (q.objectiveType === "find_beacon" || q.objectiveType === "find_quiet") {
      if (!v.sees(rt.x, rt.y, 120)) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(glow(q.color), rt.x - 84, rt.y - 84, 168, 168);
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = q.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rt.x, rt.y, 28 * pulse, 0, TAU); ctx.stroke();
      drawPasserby(ctx, q.objectiveType === "find_quiet" ? "cat" : "courier", rt.x, rt.y, t, this.adv.game.player.x < rt.x ? -1 : 1);
      ctx.restore();
    } else if (q.objectiveType === "escort_follow" || q.objectiveType === "escort_vip") {
      if (v.sees(rt.dest.x, rt.dest.y, 120)) {
        ctx.save();
        ctx.strokeStyle = q.color; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(rt.dest.x, rt.dest.y, 44 * pulse, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      if (v.sees(rt.x, rt.y, 140)) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(glow(q.color), rt.x - 90, rt.y - 90, 180, 180);
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = rt.moving ? "#5ef2c2" : "#ffd166";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(rt.x, rt.y, 56, 0, TAU); ctx.stroke();
        drawPasserby(ctx, q.objectiveType === "escort_follow" ? "cart" : "apprentice", rt.x, rt.y, t, rt.dest.x < rt.x ? -1 : 1);
        ctx.restore();
      }
    } else if (q.objectiveType === "clear_outpost") {
      if (v.sees(rt.x, rt.y, 160)) {
        ctx.save();
        ctx.strokeStyle = "#ff5a48"; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.arc(rt.x, rt.y, 110, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    } else if (q.objectiveType === "destroy_relay") {
      for (const tw of rt.towers) {
        if (tw.hp <= 0 || !v.sees(tw.x, tw.y, 120)) continue;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(glow("#ff5a48"), tw.x - 84, tw.y - 84, 168, 168);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#2b161b"; ctx.strokeStyle = "#ff7a2e"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(tw.x, tw.y, 22, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ff4d5a";
        ctx.fillRect(tw.x - 24, tw.y - 36, 48 * (tw.hp / tw.maxHp), 6);
        ctx.restore();
      }
    } else if (q.objectiveType === "collect_stolen") {
      for (const c of rt.crates) {
        if (c.taken || !v.sees(c.x, c.y, 100)) continue;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(glow(q.color), c.x - 64, c.y - 64, 128, 128);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#4d2c19"; ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(c.x - 16, c.y - 14, 32, 28, 6); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    } else if (q.objectiveType === "puzzle_sequence") {
      for (const va of rt.valves) {
        if (!v.sees(va.x, va.y, 110)) continue;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = va.lit ? 0.95 : 0.45;
        ctx.drawImage(glow(va.color), va.x - 72, va.y - 72, 144, 144);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        ctx.fillStyle = va.lit ? va.color : "#141a2b";
        ctx.strokeStyle = va.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(va.x, va.y, 24, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `900 13px ${FONT}`;
        ctx.fillStyle = va.lit ? "#0a0d18" : "#fff";
        ctx.fillText(String(va.order), va.x, va.y);
        ctx.restore();
      }
    } else if (q.objectiveType === "puzzle_harmony") {
      for (const n of rt.nodes) {
        if (!v.sees(n.x, n.y, 110)) continue;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = n.lit ? 0.95 : 0.48;
        ctx.drawImage(glow(q.color), n.x - 74, n.y - 74, 148, 148);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        ctx.strokeStyle = n.lit ? "#5ef2c2" : q.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(n.x, n.y, 28, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawScreen(ctx) {
    const q = this.activeQuest;
    if (!q || this.adv.map?.id !== "city" || this.adv.mapOpen || this.adv.down > 0) return;
    const x = 22;
    const y = (this.adv.guide?.cardBottom ?? 176) + 8;
    const bw = 276, bh = 54;
    ctx.save();
    ctx.fillStyle = "rgba(8,14,28,0.88)";
    ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 11); ctx.fill();
    ctx.strokeStyle = q.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.font = `800 11px ${FONT}`;
    ctx.fillStyle = q.color;
    ctx.fillText(`支线 · ${q.category} · ${this.progressText}`, x + 12, y + 17, bw - 24);
    ctx.font = `700 12.5px ${FONT}`;
    ctx.fillStyle = "#eef4ff";
    ctx.fillText(`${q.title} — ${q.hint}`, x + 12, y + 37, bw - 24);
    ctx.restore();
  }

  toggleBoard(force) {
    const next = typeof force === "boolean" ? force : !this.boardOpen;
    this.boardOpen = next;
    if (next) {
      this.game._clearInputs?.();
      this.renderBoard();
      this.overlay?.classList.add("open");
    } else {
      this.overlay?.classList.remove("open");
    }
  }

  renderBoard() {
    if (!this.overlay) return;
    const sq = this._ensureSave();
    const doneCount = sq.completed.length;
    this.overlay.innerHTML = `
      <div class="sbsq-panel">
        <div class="sbsq-head">
          <div>
            <div class="sbsq-title">城里的委托 ${doneCount} / ${SIDE_QUESTS.length}</div>
            <div class="sbsq-sub">一次追踪一条，每做完 3 条最大生命永久 +6</div>
          </div>
          <button type="button" class="sbsq-close" id="sbsq-close">关闭</button>
        </div>
        <div class="sbsq-grid">
          ${SIDE_QUESTS.map(q => {
            const done = sq.completed.includes(q.id);
            const active = sq.activeId === q.id && !done;
            const giver = FOLK[q.giver]?.name || "住民";
            const btnText = done ? "已完成" : active ? "当前追踪中" : "接取并追踪";
            const btnCls = done ? "sbsq-btn done" : active ? "sbsq-btn tracking" : "sbsq-btn";
            return `
              <div class="sbsq-card ${done ? "done" : active ? "active" : ""}">
                <div class="sbsq-row">
                  <span class="sbsq-name" style="color:${q.color}">${iconSvg(q.icon)}<span>${q.title}</span></span>
                  <span class="sbsq-cat" style="color:${q.color};border:1px solid ${q.color}55">${q.category}</span>
                </div>
                <p class="sbsq-desc">${q.desc}</p>
                <div class="sbsq-foot">
                  <span class="sbsq-meta">委托人：${giver} · 奖励 +${q.reward}✦</span>
                  <button type="button" class="${btnCls}" data-sq-id="${q.id}" ${done ? "disabled" : ""}>${btnText}</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
    this.overlay.querySelector("#sbsq-close").textContent = `关闭 [${actionLabel("journal")} / ESC]`;
    this.overlay.querySelector("#sbsq-close")?.addEventListener("click", () => this.toggleBoard(false));
    this.overlay.querySelectorAll("[data-sq-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.accept(btn.dataset.sqId);
        this.toggleBoard(false);
      });
    });
  }
}
