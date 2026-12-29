// V0064 主线第一章（共 10 步）：从雨港醒来 → 结识天桥集市机修师阿洛 → 整装过桥 → 重启熔炉总闸 → 夺取火钥匙，每一步均有清晰路标与指引！
import { SHRINES, KEYS, FOLK } from "./city-data.js";
import { FORGE_SWITCH } from "./city-mechanics.js";
import { glow, FONT } from "./city.js";

const TAU = Math.PI * 2;
const LORD_STEPS = { harbor: 3, market: 7, forge: 10 }; // 城里的首领各在第几步打
const SHORTEST_STEP = 2.5; // 两步之间至少隔这么久，让人看清下一步是什么

export const CHAPTER_1_STEPS = [
  { id: "ch1_01", step: 1,  title: "雨港苏醒 · 绑定存档点",     hint: "走到金色菱形下的绿色方块旁",         x: SHRINES[0].x,    y: SHRINES[0].y,    reward: 20 },
  { id: "ch1_02", step: 2,  title: "试锋雨夜 · 清扫雨港巡逻",   hint: "跟着箭头清掉雨港的巡逻。红圈亮起时按右键弹反，或按空格冲刺躲开", x: 960, y: 1680, reward: 25, area: "harbor", clear: 3 },
  { id: "ch1_03", step: 3,  title: "雨港首领 · 夺取雨钥匙",     hint: "码头尽头是「雨夜刽子手」。看清他冲刺的方向再躲，打倒后捡起雨钥匙", x: KEYS[0].x, y: KEYS[0].y, reward: 60 },
  { id: "ch1_04", step: 4,  title: "过天桥 · 寻找机修师阿洛",   hint: "向东过天桥，在集市西侧找阿洛按 G 对话", x: FOLK.luo.x,      y: FOLK.luo.y,      reward: 35 },
  { id: "ch1_05", step: 5,  title: "整装待发 · 造访老陈商铺",   hint: "到阿洛西南侧找老陈，按 G 打开商店",     x: FOLK.shopkeeper.x, y: FOLK.shopkeeper.y, reward: 25 },
  { id: "ch1_06", step: 6,  title: "灯笼主街 · 清场并点亮存档点", hint: "沿灯笼主街向东点亮存档点，再清掉街上的巡逻", x: SHRINES[1].x, y: SHRINES[1].y, reward: 25, shrine: "market", area: "market", clear: 4 },
  { id: "ch1_07", step: 7,  title: "集市首领 · 夺取灯钥匙",     hint: "「千面商人」会丢地雷、叫帮手。先清帮手，打倒他后捡起灯钥匙", x: KEYS[1].x, y: KEYS[1].y, reward: 60 },
  { id: "ch1_08", step: 8,  title: "炉膛前哨 · 清场并点亮存档点", hint: "从集市向北过吊桥，避开冲压机与熔岩槽，点亮存档点再清掉巡逻", shrine: "forge", area: "forge", clear: 4,       x: SHRINES[2].x,    y: SHRINES[2].y,    reward: 30 },
  { id: "ch1_09", step: 9,  title: "重启能源 · 拉下熔炉总闸",   hint: "在熔炉中轴总闸挥刀或按 G 启动，唤醒熔心监工",   x: FORGE_SWITCH.x,  y: FORGE_SWITCH.y,  reward: 40 },
  { id: "ch1_10", step: 10, title: "熔炉决战 · 夺取火钥匙",     hint: "击败熔心监工并拾取「火钥匙」与电磁抓钩",       x: KEYS[2].x,       y: KEYS[2].y,       reward: 120 },
];

export class StoryChapter1 {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this._bindEvents();
    window.__STARBLADE_STORY__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (typeof s.ch1Step !== "number") s.ch1Step = 0;
    if (!s.ch1Cleared || typeof s.ch1Cleared !== "object") s.ch1Cleared = {}; // 每个区打倒了几个巡逻，提前打的也算
    if (typeof s.ch1Done !== "boolean") s.ch1Done = false;
    return s;
  }

  applyRewardPassives() {
    const s = this._ensureSave();
    if (s.ch1Done && this.game?.player) {
      this.game.player.maxHp += 10;
      this.game.player.hp = this.game.player.maxHp;
    }
  }

  _bindEvents() {
    this.game.events.on("kill", ({ enemy } = {}) => {
      if (!this.adv.active || this.adv.map?.id !== "city" || !enemy?.spec) return;
      const s = this._ensureSave(), area = this.adv.map.area(enemy.spec[1], enemy.spec[2]);
      if (s.ch1Done) return;
      s.ch1Cleared = { ...s.ch1Cleared, [area]: (s.ch1Cleared[area] || 0) + 1 };
      this.adv._persist();
    });
  }

  get current() {
    const s = this._ensureSave();
    if (s.ch1Done || s.ch1Step >= CHAPTER_1_STEPS.length) return null;
    return CHAPTER_1_STEPS[s.ch1Step];
  }

  // 还没轮到打这个首领：它守着原地不主动追人
  isWaiting(lordId) { const s = this._ensureSave(); return !s.ch1Done && s.ch1Step + 1 < (LORD_STEPS[lordId] || 0); }

  // 这一步要清的区里还活着的巡逻
  _patrols(area) { return this.game.enemies.filter(e => e.spec && e.hp > 0 && this.adv.map.area(e.spec[1], e.spec[2]) === area); }

  // 清场的步骤还差几个。写的数比街上实有的多时按实有的算，不让人站着等怪重新出来
  get left() {
    const cur = this.current;
    if (!cur?.clear) return 0;
    const owed = Math.max(0, cur.clear - (this.adv.save.ch1Cleared?.[cur.area] || 0));
    return this.adv.lesson?.active ? owed : Math.min(owed, this._patrols(cur.area).length);
  }

  // 该往哪走：打首领的步骤去它那里（钥匙掉了就去捡）；清场先点存档点，再找这个区里最近的巡逻
  get spot() {
    const cur = this.current, p = this.game.player, s = this.adv.save;
    const hasShrine = id => s.shrine === id || (s.visitedShrines || []).includes(id);
    const lord = cur && Object.keys(LORD_STEPS).find(id => LORD_STEPS[id] === cur.step);
    if (lord) return this.adv.droppedKey(lord) || cur;
    if (!cur?.clear || !this.left || (cur.shrine && !hasShrine(cur.shrine))) return cur;
    const far = e => Math.hypot(e.x - p.x, e.y - p.y), foes = this._patrols(cur.area);
    return foes.length ? foes.reduce((a, b) => (far(b) < far(a) ? b : a)) : cur;
  }

  get isActive() {
    return this.adv.active && this.adv.map?.id === "city" && !!this.current;
  }

  get goalText() {
    const cur = this.current;
    if (!cur) return null;
    return `主线 ${cur.step}/10 · ${cur.title}`;
  }

  get waypoint() {
    const cur = this.current, spot = this.spot;
    return cur ? { x: spot.x, y: spot.y, title: cur.title } : null;
  }

  _advance() {
    const s = this._ensureSave();
    const doneStep = CHAPTER_1_STEPS[s.ch1Step];
    if (!doneStep) return;
    const g = this.game, p = g.player;
    s.ch1Step++;
    if (g.meta?.data) {
      g.meta.data.shards = (g.meta.data.shards || 0) + doneStep.reward;
      g.meta.save?.();
    }
    if (s.ch1Step >= CHAPTER_1_STEPS.length) {
      s.ch1Done = true;
      p.maxHp += 10; p.hp = Math.min(p.maxHp, p.hp + 40);
      this.adv._persist();
      g.audio?.playSynergy?.();
      g.vfx?.addRing?.(p.x, p.y, 240, "#f5c451", 9, 0.55);
      g.showBanner("主线第一章完成", "熔炉重燃 · 抓钩入手", "获得永久生命 +10 与 +120✦ 星尘，继续收集其余钥匙与城外封印！");
      return;
    }
    this.adv._persist();
    g.audio?.playPickup?.(true);
    g.vfx?.addRing?.(p.x, p.y, 130, "#f5c451", 5, 0.35);
    g.vfx?.addText?.(p.x, p.y - 58, `主线推进 · +${doneStep.reward}✦`, "#f5c451", 19, -40, 1.1); // 下一步写什么由左上角的目标卡说
  }

  update() {
    if (!this.isActive || this.adv.down > 0) return;
    const s = this._ensureSave();
    const p = this.game.player;
    const cur = this.current;
    if (!cur) return;
    const dist = Math.hypot(p.x - cur.x, p.y - cur.y);

    // Check exact completion condition for each of the 10 Chapter 1 steps (with graceful catch-up for later progress!)
    const hasShrine = id => s.shrine === id || (s.visitedShrines || []).includes(id);
    const ok =
      (cur.step === 1 && (hasShrine("harbor") || dist < 86 || s.met)) ||
      (cur.step === 2 && (!this.left || (s.keys || []).includes("harbor") || s.met)) ||
      (cur.step === 3 && ((s.keys || []).includes("harbor") || s.forgeSwitch)) ||
      (cur.step === 4 && s.met) ||
      (cur.step === 5 && (this.adv.shop?.open || s.shopVisited || Object.keys(s.bought || {}).length > 0 || s.forgeSwitch)) ||
      (cur.step === 6 && ((hasShrine("market") && !this.left) || (s.keys || []).includes("market") || s.forgeSwitch)) ||
      (cur.step === 7 && ((s.keys || []).includes("market") || s.forgeSwitch)) ||
      (cur.step === 8 && ((hasShrine("forge") && !this.left) || s.forgeSwitch)) ||
      (cur.step === 9 && !!s.forgeSwitch) ||
      (cur.step === 10 && (s.keys || []).includes("forge"));

    const time = this.game.time;
    if (this._stepAt === undefined || time < this._stepAt) this._stepAt = time; // 刚进游戏或重新开局，重新计时
    if (ok && time - this._stepAt >= SHORTEST_STEP) { this._stepAt = time; this._advance(); }
  }

  drawBelow(ctx, t) {
    if (!this.isActive || this.adv.fighting) return; // 首领已经在打了，不用再标它原来站的地方
    const cur = this.spot, v = this.adv.view;
    if (!cur || !v.sees(cur.x, cur.y, 200)) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55 + Math.sin(t * 4.5) * 0.18;
    ctx.drawImage(glow("#f5c451"), cur.x - 68, cur.y - 68, 136, 136);
    ctx.restore();

    ctx.save();
    // Pulsing golden waypoint beacon ring on the street
    const k = (t * 0.8) % 1;
    ctx.strokeStyle = "#f5c451";
    ctx.lineWidth = 3;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath(); ctx.arc(cur.x, cur.y, 24 + k * 42, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    // Rotating golden diamond waypoint icon
    ctx.translate(cur.x, cur.y - 44 + Math.sin(t * 4) * 5);
    ctx.fillStyle = "#f5c451";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(9, 0); ctx.lineTo(0, 11); ctx.lineTo(-9, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawScreen(ctx) {
    if (!this.isActive || this.adv.mapOpen || this.adv.shop?.open || this.adv.down > 0) return;
    const cur = this.current, p = this.game.player;
    const distM = Math.max(0, Math.round(Math.hypot(cur.x - p.x, cur.y - p.y) / 10));
    const x = 22, y = 128, bw = 304, bh = 62;
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 26, 0.9)";
    ctx.strokeStyle = "#f5c451";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 11); ctx.fill(); ctx.stroke();

    // Left gold indicator bar
    ctx.fillStyle = "#f5c451";
    ctx.fillRect(x + 1, y + 8, 4, bh - 16);

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `800 10.5px ${FONT}`;
    ctx.fillStyle = "#f5c451";
    ctx.fillText(`主线第一章 · 第 ${cur.step} / ${CHAPTER_1_STEPS.length} 步`, x + 14, y + 16);

    ctx.textAlign = "right";
    ctx.font = `800 11px ${FONT}`;
    ctx.fillStyle = "#8df7ff";
    ctx.fillText(distM > 0 ? `距离 ${distM} 米` : "就在眼前", x + bw - 12, y + 16);

    ctx.textAlign = "left";
    ctx.font = `900 13.5px ${FONT}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(cur.title, x + 14, y + 34, bw - 26);

    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(cur.hint, x + 14, y + 51, bw - 24);
    ctx.restore();
  }
}
