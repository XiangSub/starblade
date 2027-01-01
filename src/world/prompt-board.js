// 画面里的操作提示牌。各处把「现在能做什么」报上来，同一时刻只画最要紧的一块，免得字叠字、盖住主角和敌人。
// 回来的那张卡、居民的话、走反的提醒、地名横幅也归这里排队（voiceOf）：同一时刻只有一处在说话。
// 地名、物件名不走这里，用 landmark-art.js 的 nameplate。
import { controlHint } from "../settings.js";
import { plate } from "./landmark-art.js";

// 数字越大越要紧：会送命的 > 马上能打出的一击 > 能按的机关 > 敌人的弱点 > 自己的状态
const RANK = { danger: 5, strike: 4, use: 3, weak: 2, status: 1 };
const USE_RANK_IN_FIGHT = 1.5; // 打架时先看弱点，开箱开门靠后
const FIGHT_RANGE = 420;
const HERO = { side: 34, above: 74, below: 62, gap: 78 };
const LORD_TALL = 2.6; // 首领从脚到头顶大约是半径的这么多倍
const KEEP_MARGIN = 40; // 换牌的迟滞：别的牌子要近出这么多才换，免得两块来回闪
const PLATE_GAP = 24; // 两块牌子上下至少隔这么远
const EDGE = 18;
const CORNER = { w: 388, h: 316 }; // 左上角的血条和任务卡
const MAP_CORNER = { w: 290, h: 215 }; // 右下角的小地图
const cornerWidth = game => Math.max(CORNER.w, game.world?.guide?.card?.right || 0); // 大屏上目标的字跟着放大，要让得更宽
const HINT_BAR = 140; // 最下面一行按键说明
export const TEACH_TIMES = 5; // 教学类的话说过几次就够了；已经会做的，冒险里直接记成这么多次
const TEACH_GAP = 4; // 几秒内反复冒出来只算一次
const BRIEF_GAP = 1; // 说几秒就收的牌子，条件断开这么久再回来才重新说

// 除了提示牌，画面上还有几处会说话。谁在说：回来那张卡 > 身边能搭话的人（字幕连同 [G]）> 走反了的提醒 > 阿洛隔着街喊话 > 第一次见到的新东西 > 新地方的地名
export function voiceOf(world) {
  if (!world) return "";
  if (world.recap?.showing) return "recap";
  const play = world.map?.play, takenG = world.askGate || play?.nearSwitch || play?.nearShortcut || play?.nearSecret; // 这时按 G 是开箱开门，不是说话
  if (!takenG && (world.dialogue?.nearNpcId || world.shop?.nearKeeper || world.trialGate?.nearKind)) return "folk";
  if (world.guide?.offCourse) return "turn";
  if (!takenG && world.talkAt >= 0) return "folk";
  if (world.news?.showing) return "news";
  return world.zoneCardUp ? "zone" : "";
}
// 它们说话时，只有这么要紧的提示牌能插嘴；插嘴的时候它们先收起来，所以哪一刻都只有一处在说话
const INTERRUPTS = { recap: RANK.danger, folk: RANK.strike, turn: RANK.strike, news: RANK.strike, zone: RANK.strike };

const inFight = game => game.enemies.some(e => e.hp > 0 && e.alert && Math.hypot(e.x - game.player.x, e.y - game.player.y) < FIGHT_RANGE);
const isCovered = game => game.duelIntro?.active || game.finale?.active || game.tutorial?.active || game.world?.lesson?.active || game.world?.mapOpen || game.world?.isModalOpen?.() || game.world?.down > 0;

export class PromptBoard {
  constructor() { this.offers = []; this.names = []; this.shown = null; this.waiting = false; this.taughtAt = {}; this.brief = {}; }

  // 这一处现在能不能说话：轮到它，而且没有更要紧的牌子亮着
  lets(voice, world) { return !this.shown && voiceOf(world) === voice; }

  // 这一帧已经画出来的地名牌，提示牌要让开
  reserve(x, y, halfWidth) { this.names = [...this.names, { x, y, halfWidth }]; }

  // key 相同就当作同一块牌子，倒计时这类每帧变字的要自己给 key。teach 是「教你怎么玩」的话，学会了就不再说。brief：亮这么多秒就收
  offer({ kind, text, key = text, x, y, color, ratio, cue, teach, brief }) {
    this.offers = [...this.offers, { kind, text, key, x, y, color, ratio, cue, teach, brief }];
  }

  isOver({ key, brief }) { return !!brief && (this.brief[key]?.shown || 0) >= brief; }

  // 这一帧收尾：记下说几秒就收的那些牌子已经亮了多久
  settle(game, best) {
    const now = game.time, alive = Object.entries(this.brief).filter(([, o]) => now >= o.last && now - o.last < BRIEF_GAP), old = Object.fromEntries(alive);
    const seen = this.offers.filter(o => o.brief).map(({ key }) => [key, { last: now, shown: (old[key]?.shown || 0) + (best?.key === key && old[key] ? now - old[key].last : 0) }]);
    this.brief = { ...old, ...Object.fromEntries(seen) };
    this.offers = [];
    this.remember(game, best);
  }

  isLearned(game, { teach, key }) { return !!teach && key !== this.shown && (game.world?.save?.tips?.[teach] || 0) >= TEACH_TIMES; }

  // 记下这一帧画的是哪块；教学类的新冒出来一次，就在存档里记一次
  remember(game, best) {
    const fresh = best?.teach && best.key !== this.shown, save = game.world?.save;
    this.shown = best?.key ?? null;
    if (!fresh || !save) return;
    const since = game.time - (this.taughtAt[best.teach] ?? -Infinity); // 重新开局时间会归零，倒退了也算隔得够久
    if (since >= 0 && since < TEACH_GAP) return;
    this.taughtAt = { ...this.taughtAt, [best.teach]: game.time };
    save.tips = { ...save.tips, [best.teach]: (save.tips?.[best.teach] || 0) + 1 };
  }

  pick(game) {
    const fight = inFight(game), p = game.player;
    const rank = o => (o.kind === "use" && fight ? USE_RANK_IN_FIGHT : RANK[o.kind]);
    const distance = o => Math.hypot(o.x - p.x, o.y - p.y) - (o.key === this.shown ? KEEP_MARGIN : 0);
    const order = (a, b) => rank(b) - rank(a) || distance(a) - distance(b), floor = INTERRUPTS[voiceOf(game.world)] || 0;
    const wanted = this.offers.filter(o => this.isOnScreen(game, o) && !this.isLearned(game, o) && !this.isOver(o)), heard = wanted.filter(o => rank(o) >= floor);
    this.waiting = wanted.length > heard.length;
    return heard.sort(order)[0] || null;
  }

  isOnScreen(game, { x, y }) {
    return Math.abs(x - game.camX) * game.camScale < game.viewW / 2 && Math.abs(y - game.camY) * game.camScale < game.viewH / 2;
  }

  // 不出屏幕、不压左上角的卡片和小地图；挡到主角就挪到脚下
  place(game, offer, halfWidth) {
    const p = game.player, s = game.camScale, halfW = game.viewW / 2, halfH = game.viewH / 2;
    const w = halfWidth * s + EDGE, sx = Math.max(w, Math.min(game.viewW - w, halfW + (offer.x - game.camX) * s));
    const x = game.camX + (sx - halfW) / s;
    const top = sx - w < cornerWidth(game) ? CORNER.h : EDGE;
    const bottom = game.viewH - (sx + w > game.viewW - MAP_CORNER.w ? MAP_CORNER.h : HINT_BAR);
    const fit = y => game.camY + (Math.max(top, Math.min(bottom, halfH + (y - game.camY) * s)) - halfH) / s;
    const y = fit(offer.y);
    const hitsHero = Math.abs(x - p.x) < halfWidth + HERO.side && y > p.y - HERO.above && y < p.y + HERO.below;
    const hitsLord = game.enemies.some(e => e.isBoss && e.hp > 0 && Math.abs(x - e.x) < halfWidth + e.r && y > e.y - e.r * LORD_TALL && y < e.y + e.r);
    const clear = hitsHero || hitsLord ? fit(p.y + HERO.gap) : y;
    const name = this.names.find(o => Math.abs(o.x - x) < o.halfWidth + halfWidth && Math.abs(o.y - clear) < PLATE_GAP);
    const preferred = name ? fit(name.y + PLATE_GAP) : clear;
    // 岛边的坠落警示常与任务物件同高，优先换到角色另一侧，仍然保留警告。
    const world = game.world, goal = world?.guide?.objective?.target;
    if (goal && world.map?.task && Math.abs(goal.x - x) < halfWidth + 32 &&
        preferred > goal.y - 89 && preferred < goal.y + 43) {
      const other = fit(p.y + (preferred <= p.y ? HERO.gap : -HERO.gap));
      if (Math.abs(other - p.y) >= HERO.above && (other <= goal.y - 89 || other >= goal.y + 43) &&
          !this.names.some(o => Math.abs(o.x - x) < o.halfWidth + halfWidth && Math.abs(o.y - other) < PLATE_GAP)) {
        return { x, y: other };
      }
    }
    return { x, y: preferred };
  }

  draw(ctx, game) {
    this.waiting = false;
    const best = game.mode === "playing" && !isCovered(game) ? this.pick(game) : null;
    this.settle(game, best);
    if (best) {
      best.text = controlHint(best.text);
      plate(ctx, game, best, halfWidth => this.place(game, best, halfWidth));
    }
    this.names = [];
  }
}
