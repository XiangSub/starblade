// 隔了一阵子再回来：进城时斜出一张卡，说离开了多久、上次做完了什么、接下来做什么。
// 不停时间、不挡操作；走着看也行，一打起来就收走
import { STEP_IDS } from "./chapter-ids.js";
import { FONT } from "./city.js";
import { DIM, GOLD, PAPER, slab, slanted, unitOf } from "./slant-art.js";
import { wrapLines } from "./guide-ink.js";

export const AWAY = 20 * 60 * 1000; // 离开超过二十分钟才说，刚关掉又打开的不用提醒
const SHOW = 10, SHOW_WHEN_WAITED = 5, FADE = 0.35, WIDE = 620; // 亮几秒；后面有人等着说话时亮几秒；进出多久；说明一行最宽多少
const TITLE = Symbol("大字那一行");
// 第一章每一步做完了怎么说。冒险日志的「经过」也用这一份
export const DID = {
  save: "在雨港的存档点醒了过来", first_fight: "打退了街头混混", smith: "在修刀铺给刀淬了火", docks: "清掉了码头偷货的人", luo: "过桥见到了机修师阿洛", shop: "在老陈那里挑了装备",
  lantern: "赶走了灯笼主街收保护费的", duelist: "赢了街头剑客", guards: "清掉了刽子手的手下", lord_harbor: "打倒雨夜刽子手，拿到雨钥匙", north: "在集市北街追上了逃走的同伙", lord_market: "打倒千面商人，拿到灯钥匙",
  forge_gate: "打进了熔炉区", forge_elite: "打赢了矿渣傀儡", switch: "拉下了熔炉总闸", lord_forge: "打倒熔心监工，拿到火钥匙",
};

export function awayText(ms) {
  const minutes = Math.floor(ms / 60000), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  return days ? `${days} 天` : hours ? `${hours} 小时` : `${minutes} 分钟`;
}

// 上次做完的最后一件事。什么都还没做就返回空
export function lastDone(save) {
  if (save.done) return "打穿了主线";
  if (save.seals?.length) return `带回了 ${save.seals.length} 道封印`;
  if (save.ch1Done) return save.keys?.length > 3 ? "集齐了四把钥匙" : `走完第一章，手上有 ${save.keys?.length || 0} 把钥匙`;
  return DID[STEP_IDS[(save.ch1Step || 0) - 1]] || "";
}

export class Recap {
  constructor(adventure) { Object.assign(this, { adv: adventure, card: null, t: 0 }); }
  get showing() { return !!this.card; }

  // savedAt：这份存档上一次存下来的时间。要在这次进城存档之前先读出来
  arrive(savedAt, now = Date.now()) {
    this.card = null;
    const { adv } = this, did = lastDone(adv.save), away = now - savedAt;
    if (!savedAt || !(away > AWAY) || !did || adv.lesson.active) return; // 老存档没记时间，不知道离开多久就不说
    this.t = 0;
    this.card = { away: awayText(away), did, side: adv.sideQuests?.activeQuest?.title || "", ...this._next(adv.guide.buildObjective()) };
  }

  _next(goal) { return { title: goal?.title || this.adv.goal, how: goal?.how || "" }; }

  update(realDt) {
    if (!this.card) return;
    const { adv } = this;
    if (adv.fighting || adv.busyNearby || adv.fight.running || adv.down > 0 || adv.travel || adv.game.mode !== "playing") { this.card = null; return; } // 打起来就别挡着
    if (adv.isModalOpen() || adv.mapOpen) return; // 开着地图、说着话，先不走字
    adv.card = 0; // 地名那条横幅让位
    if (adv.guide.objective) Object.assign(this.card, this._next(adv.guide.objective)); // 刚进来主线就往前走了一步，跟着改
    this.t += realDt;
    if (this.t > SHOW_WHEN_WAITED && this._isWaitedFor()) this.t = Math.max(this.t, SHOW - FADE);
    if (this.t >= SHOW) this.card = null;
  }

  // 身边有人要搭话，或者有别的提示牌在排队
  _isWaitedFor() { const { adv } = this; return adv.game.prompts.waiting || !!(adv.dialogue?.nearNpcId || adv.shop?.nearKeeper || adv.trialGate?.nearKind); }

  draw(ctx, w, h) {
    const { card } = this;
    if (!card || this.adv.isModalOpen() || this.adv.mapOpen) return;
    const u = unitOf(w, h), k = Math.max(0, Math.min(1, this.t / FADE, (SHOW - this.t) / FADE));
    ctx.save(); ctx.font = `700 ${18 * u}px ${FONT}`; const how = wrapLines(ctx, card.how, WIDE * u).slice(0, 2); ctx.restore();
    const lines = [[`离开了 ${card.away}。上次你${card.did}。接下来：`, GOLD, 20], TITLE, ...how.map(line => [line, PAPER, 18]), ...(card.side ? [[`手上还有支线：${card.side}`, DIM, 17]] : [])];
    ctx.save();
    ctx.globalAlpha *= k; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.font = `900 ${42 * u}px ${FONT}`;
    let width = ctx.measureText(card.title).width;
    for (const o of lines) if (o !== TITLE) { ctx.font = `700 ${o[2] * u}px ${FONT}`; width = Math.max(width, ctx.measureText(o[0]).width); }
    const rows = lines.filter(o => o !== TITLE && o[0]).length, height = (76 + rows * 32) * u, x = w / 2 - width / 2 - 40 * u - (1 - k) * 44 * u, y = this.adv.guide.below(h * 0.1);
    slab(ctx, x, y, width + 160 * u, height);
    let at = y + 28 * u;
    for (const o of lines) {
      if (o === TITLE) { slanted(ctx, card.title, x + 58 * u, at + 14 * u, 42 * u); at += 56 * u; continue; }
      if (!o[0]) continue;
      ctx.font = `700 ${o[2] * u}px ${FONT}`; ctx.fillStyle = o[1]; ctx.fillText(o[0], x + (64 - (at - y) / u * 0.14) * u, at); at += 32 * u; // 底板是斜的，越往下越靠左
    }
    ctx.restore();
  }
}
