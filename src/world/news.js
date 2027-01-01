// 新东西第一次亮的时候，用一句话说清楚：这是什么、对你有什么用、不做行不行。每样只说一次，记在存档的 known 里。
// 什么时候轮到谁亮写在 pacing.js。这里只在没事的时候说：不打架、没人在说话、目标刚换时也先等等
import { actionLabel, controlHint } from "../settings.js";
import { isReady } from "./pacing.js";
import { FOLK } from "./city-data.js";
import { CITY_SECRETS, SHORTCUT_GATES } from "./city-mechanics.js";
import { BREAKABLE_WALLS, wallCenter } from "./wall-breaker.js";
import { MAG_LOCKS } from "./magnet-hand.js";
import { TRIAL_GATE_POS } from "./trial-gate.js";
import { FONT } from "./city.js";
import { DIM, PAPER, slab, slanted } from "./slant-art.js";
import { wrapLines } from "./guide-ink.js";
import { cardScale } from "./objective-card.js";

const SHOW = 7, READ = 3, FADE = 0.3; // 亮几秒；被打断时亮过这么久就算看过了；进出多久
const GAP = 14, SETTLE = 4; // 两样之间隔多久；主目标换了以后先让人看清楚
const SIGHT = 430; // 离这么近、又在画面里，才说得着

const nearest = (world, list) => {
  const p = world.game.player, far = o => Math.hypot(o.x - p.x, o.y - p.y), close = list.filter(o => far(o) < SIGHT && world.view.sees(o.x, o.y, -60));
  return close.length ? close.reduce((a, b) => (far(b) < far(a) ? b : a)) : null;
};
const inCity = world => world.map.id === "city";
const secretSpot = o => (o.kind === "wall" ? { x: o.wx, y: o.wy } : { x: o.x, y: o.y });

// spot：那样东西在哪，不在眼前就先不说。say：一句话，不超过两行
const NEWS = [
  { id: "items", name: "道具", spot: world => world.game.player, ring: false, say: () => `左下角是你带着的道具，按 ${actionLabel("active")} 用。烟雾弹扔出去，敌人就看不见你。不用也能过关` },
  { id: "secrets", name: "宝箱", spot: world => inCity(world) && nearest(world, CITY_SECRETS.filter(o => !world.save.secrets.includes(o.id)).map(secretSpot)), say: () => "屋顶、墙缝和岔路里藏着宝箱，打开一个就永久变强一点。想找再找，不影响主线" },
  { id: "ironGates", of: "secrets", name: "铁门", spot: world => inCity(world) && nearest(world, SHORTCUT_GATES.filter(o => !world.save.shortcuts.includes(o.id)).map(o => ({ x: (o.x1 + o.x2) / 2, y: o.y }))), say: () => "这扇门只能从里侧拉开。绕进去开了它，以后就多一条近路。不开也行" },
  { id: "streetEvents", name: "街头事件", spot: world => world.streetEvents.active, say: world => `${world.streetEvents.active.def.desc}。做完给星尘，不想管走开就行` },
  { id: "sideTools", name: "裂开的墙", spot: world => inCity(world) && nearest(world, BREAKABLE_WALLS.filter(o => !world.save.brokenWalls.includes(o.id)).map(o => { const [x, y] = wallCenter(o); return { x, y }; })), say: () => "这种墙砍几下就碎，后面是近路，还给星尘。不砍也行" },
  { id: "quests", name: "街坊的委托", spot: world => inCity(world) && nearest(world, Object.entries(FOLK).filter(([id]) => world.sideQuests?.getQuestForNpc?.(id)).map(([, f]) => f)), say: () => "头上有气泡的街坊会托你办事，走过去按 G 就能接。做完给星尘，不接也不影响主线" },
  { id: "gates", name: "出城的门", spot: world => inCity(world) && nearest(world, world.map.gates.filter(k => world._open(k))), say: () => "门后面是城外，每个地方都有一个首领和一道封印。先去金色箭头指的那扇，别的以后再说" },
  { id: "grapple", name: "抓钩", spot: world => world.grapple.unlocked && world.grapple.hoverTarget, say: () => "准星对着灯柱、塔吊或小怪按鼠标中键，就能荡过去，或者把他拽过来" },
  { id: "magnet", name: "磁铁箱", spot: world => inCity(world) && nearest(world, MAG_LOCKS.filter(o => !world.save.magLocks.includes(o.id))), say: () => "按住 G 能把铁箱吸过来。把它推进地上的六角槽，就永久变强一点。想开再开" },
  { id: "trialGate", name: "试炼门", spot: world => inCity(world) && nearest(world, [TRIAL_GATE_POS]), say: () => "想练手就走过去按 G，打完会回到城里。不打也不影响主线" },
  { id: "rematch", name: "再打一场", spot: world => world.rematch?.near, say: () => "打倒过的首领，回到他倒下的地方按 G 能再打一次，只记最快用时" },
  { id: "phases", name: "捷径和悬赏箱", spot: world => nearest(world, [...world.phases.shortcutPads, ...world.phases.bountyNodes.filter(o => !o.done)]), say: () => "发亮的台子站上去按 G，直接到另一头。悬赏箱走过去就拿，全拿到会永久变强一点。都可以不管" },
];

export class News {
  constructor(adventure) { Object.assign(this, { adv: adventure, game: adventure.game, card: null, t: 0, rest: 0 }); }

  get showing() { return !!this.card; }

  // 没在打（两批人中间那一下也算在打）
  get _isCalm() {
    const { adv, game: g } = this;
    return g.mode === "playing" && adv.active && !adv.lesson.active && !adv.busyNearby && !adv.fight.running && !adv.fight.owed && !adv.blocksCombatInput && !adv.hop && !g.duelIntro?.active && !g.finale?.active && !adv.pathTrial.running && !adv.rematch.running;
  }

  _isNew({ id, of = id }) { return isReady(this.game, of) && !this.adv.save.known.includes(id); }

  reset() { this.card = null; this.rest = 0; }

  // isFree：别处都没在说话（prompt-board.js 的 voiceOf 说了算）
  update(dt, isFree) {
    const { adv } = this;
    this.rest = Math.max(0, this.rest - dt);
    if (this.card) {
      if (!this._isCalm || !isFree) { this._close(this.t >= READ); return; }
      const at = this.card.spot(adv); if (at) this.card.at = { x: at.x, y: at.y };
      if ((this.t += dt) >= SHOW) this._close(true);
      return;
    }
    if (!this._isCalm || !isFree || this.rest > 0 || !adv.guide.card.isSettled(SETTLE)) return;
    for (const item of NEWS) {
      if (!this._isNew(item)) continue;
      const at = item.spot(adv); if (!at) continue;
      this.card = { ...item, at: { x: at.x, y: at.y }, text: controlHint(item.say(adv)) }; this.t = 0;
      this.game.audio?.playUpgradePick?.();
      return;
    }
  }

  _close(isRead) {
    const { adv, card } = this;
    this.card = null; this.rest = isRead ? GAP : 2;
    if (!isRead) return;
    adv.save.known = [...adv.save.known, card.id];
    adv._persist();
  }

  draw(ctx, w, h) {
    const { card, game: g } = this;
    if (!card || this.adv.isModalOpen()) return;
    const k = cardScale(h), alpha = Math.max(0, Math.min(1, this.t / FADE, (SHOW - this.t) / FADE)), width = 430 * k, pad = 54 * k;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    if (card.ring !== false) this._drawRing(ctx, g, card.at, k);
    ctx.font = `700 ${16 * k}px ${FONT}`;
    const lines = wrapLines(ctx, card.text, width), height = (58 + lines.length * 23) * k, x = w / 2 - width / 2 - pad - (1 - alpha) * 30 * k, y = this.adv.guide.below(h * 0.1);
    slab(ctx, x, y, width + pad * 2.4, height);
    slanted(ctx, card.name, x + pad, y + 27 * k, 25 * k);
    ctx.font = `700 ${25 * k}px ${FONT}`; const named = ctx.measureText(card.name).width;
    ctx.font = `700 ${13 * k}px ${FONT}`; ctx.fillStyle = DIM; ctx.fillText("新东西", x + pad + named + 22 * k, y + 29 * k);
    ctx.font = `700 ${16 * k}px ${FONT}`; ctx.fillStyle = PAPER;
    lines.forEach((line, i) => ctx.fillText(line, x + pad - 8 * k, y + (58 + i * 23) * k));
    ctx.restore();
  }

  // 说的是哪一样：在它身上画一圈
  _drawRing(ctx, g, { x, y }, k) {
    const sx = g.viewW / 2 + (x - g.camX) * g.camScale, sy = g.viewH / 2 + (y - g.camY) * g.camScale, r = (30 + Math.sin(g.time * 5) * 3) * g.camScale;
    ctx.save(); ctx.lineWidth = 3 * k; ctx.strokeStyle = "#0a0e1a"; ctx.beginPath(); ctx.ellipse(sx, sy, r + 2, r * 0.72 + 2, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2 * k; ctx.strokeStyle = "#fff3c9"; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.72, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
