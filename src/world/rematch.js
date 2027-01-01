// 首领回忆：打倒过的首领，回到他倒下的地方按 G，能再打一场。记最快用时，不掉钥匙、不给奖励，也不影响主线。
// 倒下就算了，人在原地站起来，不回存档点；走远了他自己散掉
import { unit } from "../registry.js";
import { actionLabel, controlHint } from "../settings.js";
import { clearLair } from "./boss-lair.js";
import { isReady } from "./pacing.js";

const AFTER_WIN = 20; // 刚打倒他、刚捡起钥匙的这几秒先不提
const TALK = 84, LEAVE = 900, APART = 210, REST = 1.6;
const AROUND = [Math.PI / 2, 1, 2.1, 0.4, 2.7, -0.4, 3.5, -Math.PI / 2];

/** 32.4 秒写成「32 秒」，过了一分钟写「1 分 05 秒」 */
export const clockText = sec => { const s = Math.round(sec); return s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${String(s % 60).padStart(2, "0")} 秒`; };

/** 叫一个首领出来单挑：血和招式按城外首领的算法，share 是血打几折。不带钥匙，倒下不掉东西 */
export function callLord(adv, type, at, share = 1) {
  const { game } = adv, e = adv._post(type, at.x, at.y, at.x, at.y, false), { name } = unit(type);
  delete e.post; // 不站岗，走远了也不会自己回血
  e.hp = e.maxHp = Math.round(e.maxHp * share);
  Object.assign(e, { alert: true, state: "idle", stateTimer: REST, angle: Math.PI / 2 });
  Object.assign(game, { bossCapacity: 0, currentBossName: name });
  game.audio.setBossMode(true);
  return e;
}
/** 这几个人和他们叫来的帮手一起收走 */
export function sendAway(game, foes) { game.enemies = (game.enemies || []).filter(e => !foes.includes(e) && !foes.some(o => e.caller === o.id)); }

export class Rematch {
  constructor(adventure) {
    Object.assign(this, { adv: adventure, game: adventure.game, foe: null, key: null, time: 0, fresh: { map: null, ids: [] } });
    this.game.events.on("kill", ({ enemy }) => { if (enemy?.isLord && enemy.key) this.fresh = { map: adventure.map, ids: [...(this.fresh.map === adventure.map ? this.fresh.ids : []), enemy.key.id] }; });
    for (const name of ["title", "start"]) this.game.events.on(name, () => this._end());
  }

  get running() { return !!this.foe; }
  get best() { return this.adv.save.rematch?.[this.key?.id]; }
  // 身边有没有打倒过的首领。掉在地上的钥匙还没捡的不算；刚打倒的也先不提，离开这张图再回来才说
  get near() {
    const { adv, game } = this, p = game.player;
    if (this.running || adv.pathTrial.running || adv.fighting || adv.fight.running || adv.down > 0 || !isReady(game, "rematch")) return null;
    const since = game.time - adv.tookAt; if (since >= 0 && since < AFTER_WIN) return null;
    return adv.map.lords.find(k => k.lord && adv._has(k.id) && !adv.droppedKey(k.id) && !(this.fresh.map === adv.map && this.fresh.ids.includes(k.id)) && Math.hypot(p.x - k.x, p.y - k.y) < TALK) ?? null;
  }
  get goal() {
    const { foe, key } = this, best = this.best;
    return { kind: "main", phase: "rematch", tag: "首领回忆", title: `再打一场 · ${unit(key.lord).name}`, where: this.adv.map.name ?? "裂渊城", how: best ? `最快 ${clockText(best)}。打倒他就记下来，不影响主线` : "打倒他就记下用时，不影响主线", status: clockText(this.time), outcome: "纪录", reward: "纪录", target: { x: foe.x, y: foe.y }, distance: null };
  }

  talk() {
    const key = this.near;
    if (!key || this.adv.isModalOpen()) return false;
    const { adv, game: g } = this, p = g.player;
    const open = AROUND.map(a => ({ x: key.x + Math.cos(a) * APART, y: key.y + Math.sin(a) * APART })).find(o => adv.map.walkable(o.x, o.y, 26) && adv.map.sight(key.x, key.y, o.x, o.y));
    Object.assign(this, { key, time: 0 });
    if (open) Object.assign(p, { ...open, safeX: undefined });
    Object.assign(p, { vx: 0, vy: 0, hp: p.maxHp, invuln: 1.2, glide: null });
    adv.strikes.length = g.bullets.length = g.hazards.length = 0;
    this.foe = callLord(adv, key.lord, key);
    this.foe.replay = true; // 重打不涨等级、不掉星尘
    clearLair(adv, this.foe);
    g.enemies = [...g.enemies, this.foe];
    g._clearInputs();
    g.audio.playBossRoar();
    g.showBanner("首领回忆", unit(key.lord).name, unit(key.lord).title);
    return true;
  }

  update(dt) {
    const { foe, game: g, adv } = this, p = g.player;
    if (!foe) return;
    if (foe.hp <= 0 || !g.enemies.includes(foe)) { this._won(); return; }
    this.time += dt;
    if (adv.map.lords.includes(this.key) && Math.hypot(p.x - this.key.x, p.y - this.key.y) <= LEAVE) return;
    this._end();
    g.ui.showToast("首领散了", "想打了再回来");
  }

  // 倒下的那一刻由它接住
  catchFall() {
    if (!this.foe) return false;
    const { game: g } = this, p = g.player, { name } = unit(this.key.lord);
    this._end();
    g.bullets.length = g.hazards.length = 0;
    Object.assign(p, { hp: p.maxHp, invuln: 1.5, vx: 0, vy: 0 });
    g.audio.playPickup(true);
    g.showBanner("这次没打过", name, "不扣东西，想再来就按一下");
    return true;
  }

  _won() {
    const { adv, game: g, key, time, best } = this, faster = !best || time < best;
    if (faster) { adv.save.rematch = { ...adv.save.rematch, [key.id]: +time.toFixed(2) }; adv._persist(); }
    this._end();
    g.showBanner(faster && best ? "新纪录" : "首领回忆", unit(key.lord).name, faster && best ? `${clockText(time)}，快了 ${clockText(Math.max(1, best - time))}` : `用时 ${clockText(time)}${best && !faster ? `，最快 ${clockText(best)}` : ""}`);
  }

  _end() {
    const { game: g, foe, adv } = this;
    if (!foe) return;
    sendAway(g, [foe]);
    adv.strikes.length = 0;
    g.audio.setBossMode(false);
    Object.assign(this, { foe: null, time: 0 });
  }

  offerPrompt() {
    const key = this.near;
    if (!key) return;
    const best = this.adv.save.rematch?.[key.id];
    this.game.prompts.offer({ kind: "use", key: "rematch", text: controlHint(`[${actionLabel("interact")}] 再打一场 · ${unit(key.lord).name}${best ? ` · 最快 ${clockText(best)}` : ""}`), x: key.x, y: key.y - 70, color: "#ffd0a8" });
  }
}
