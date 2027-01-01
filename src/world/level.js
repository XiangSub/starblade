// 等级：杀怪得经验，升级就更能打，并回一半血。节奏和数值的来历见 docs/PACING.md
import { WEAPON_TREES } from "./move-tree.js";

export const PER_LEVEL = Object.freeze({ hp: 5, dmg: 0.035 });
export const MAX_LEVEL = 30;
const FIRST_NEED = 40, NEED_STEP = 25; // 升第一级要多少经验，之后每级多要多少
const XP = { foe: 10, elite: 35, called: 0, lord: 120 }; // 首领叫来的手下不给经验，免得打到一半升级回血
export const LEARN_AT = [3, 6]; // 到这两级，手上的兵器自己学会下一招
const LEVELS_PER_WIN = 2; // 没有经验记录的旧存档，按打倒过几个首领折算
const HEAL = 0.5; // 升级回多少血。回满的话，后面一路升级就倒不下
const CALM = 0.7; // 四周安静这么多秒，才用大横幅说升级的事
const BURST = { radius: 170, dmg: 40, push: 420 };

const needFor = level => FIRST_NEED + NEED_STEP * (level - 1);
export const xpAt = level => Array.from({ length: level - 1 }, (_, i) => needFor(i + 1)).reduce((a, b) => a + b, 0);
export function levelOf(xp) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpAt(level + 1)) level++;
  return level;
}
export const xpFor = e => (e.isLord || e.isBoss ? XP.lord : e.caller ? XP.called : e.elite || e.champion ? XP.elite : XP.foe);
export const startingXp = wins => xpAt(Math.min(MAX_LEVEL, 1 + Math.round(wins * LEVELS_PER_WIN)));

export class Growth {
  constructor(adventure) { this.adv = adventure; this.game = adventure.game; this.shown = 1; this.news = null; this.quiet = 0; }

  get level() { return levelOf(this.adv.save.xp); }

  // 离下一级走了多少，0 到 1
  get progress() {
    const { xp } = this.adv.save, { level } = this;
    return level >= MAX_LEVEL ? 1 : (xp - xpAt(level)) / needFor(level);
  }

  // 进游戏时一次加上到目前为止的全部等级
  apply() {
    const p = this.game.player, gained = this.level - 1;
    this.shown = this.level; this.news = null;
    p.maxHp += PER_LEVEL.hp * gained; p.hp = p.maxHp;
    p.dmgMult *= 1 + PER_LEVEL.dmg * gained;
  }

  gain(enemy) {
    if (enemy.replay) return; // 首领回忆里重打的不算
    const { save } = this.adv, need = xpAt(this.level + 1) - save.xp;
    save.xp += enemy.isLord || enemy.isBoss ? Math.max(xpFor(enemy), need) : xpFor(enemy); // 打倒首领必升一级
  }

  // 升级放到这一步的最后再办：杀怪的那一刻引擎还在逐个结算伤害
  update(realDt) {
    while (this.shown < this.level) this._levelUp(++this.shown);
    if (this.news) this._tell(realDt);
  }

  // 打着的时候横幅会挡住敌人，等打完、别的横幅也收了再说；这段时间又升了几级就合成一条
  _tell(realDt) {
    const { adv, game: g, news } = this, busy = adv.busyNearby || adv.fighting || adv.fight?.running || adv.down > 0 || adv.travel || adv.isModalOpen() || g.bannerTimer > 0;
    this.quiet = busy ? 0 : this.quiet + realDt;
    if (this.quiet < CALM) return;
    this.news = null; this.quiet = 0;
    const { move, ups } = news;
    g.showBanner("升级", `${this.shown} 级`, move ? `学会新招「${move.name}」：${move.desc}` : `生命 +${PER_LEVEL.hp * ups}，伤害 +${+(PER_LEVEL.dmg * 100 * ups).toFixed(1)}%`);
  }

  _levelUp(level) {
    const g = this.game, p = g.player, move = LEARN_AT.includes(level) ? this._learn() : null;
    p.maxHp += PER_LEVEL.hp; p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * HEAL));
    p.dmgMult *= (1 + PER_LEVEL.dmg * (level - 1)) / (1 + PER_LEVEL.dmg * (level - 2));
    this.adv._persist();
    g.audio.playSynergy();
    g.vfx.addRing(p.x, p.y, BURST.radius, "#ffcf5c", 8, 0.5); g.vfx.spawnSparks(p.x, p.y, 26, "#ffcf5c");
    for (const e of g.enemies.slice()) { // 升级的一下把围着的小怪震开
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (e.isBoss || e.hp <= 0 || d > BURST.radius) continue;
      const a = Math.atan2(e.y - p.y, e.x - p.x);
      g.damageEnemy(e, BURST.dmg, false, Math.cos(a) * BURST.push, Math.sin(a) * BURST.push);
    }
    g.vfx.addText(p.x, p.y - 92, `升级 ${level} 级`, "#ffcf5c", 26, -34, 1.5);
    this.news = { move: move || this.news?.move, ups: (this.news?.ups || 0) + 1 };
  }

  // 手上兵器的下一招，不花星尘
  _learn() {
    const id = this.game.weapon.id, { moveTree } = this.adv, owned = moveTree.getUnlocked(id);
    const node = WEAPON_TREES[id]?.find(n => !owned.includes(n.id) && n.req.every(r => owned.includes(r)));
    if (!node) return null;
    this.adv.save.moveTree = { ...this.adv.save.moveTree, [id]: [...owned, node.id] };
    moveTree.applyPassives();
    return node;
  }
}
