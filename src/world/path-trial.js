// 武极的师父：四把钥匙齐了，第一章赢过的街头剑客回到集市南街等你。走过去按 G，他先把武极借你，和他打一场。
// 用末击截断他三次就算会了，直接把他打倒也算。倒下马上重来，不回存档点；走远了就当没打，他回原地等着。过了再自己选走不走这条路
import { createEnemy } from "../enemies.js";
import { unit } from "../registry.js";
import { PATHS, knowsPath } from "../content/paths/index.js";
import { actionLabel, controlHint, padName } from "../settings.js";
import { CHAPTER_1_STEPS } from "./story-ch1.js";

const KEYS_NEEDED = 4, CUTS_NEEDED = 3;
const TALK = 96, LEAVE = 760, APART = 190; // 走到多近能说话；走开多远算不打了；重来时隔多远
const NORTH = -Math.PI / 2;
const TOUGH = 12; // 血量倍数。第一章那次是 9
const CLEAR = 420, SETTLE = 60; // 试炼时附近的巡逻先收起来，打完这么久以后再回来
const ART = '<path d="M20 112L88 20L104 6L100 28L34 118Z" fill="#dfe7fb"/><path d="M28 112L92 26L97 30L34 116Z" fill="#fff" stroke="none"/><path d="M100 112L32 20L16 6L20 28L86 118Z" fill="#ffb347"/><path d="M60 36L68 54L88 46L76 62L94 74L72 74L66 94L56 76L36 84L46 66L28 54L50 54Z" fill="#fff6d8"/>';
const SPOT = CHAPTER_1_STEPS.find(o => o.id === "duelist");

export class PathTrial {
  constructor(adventure) {
    Object.assign(this, { adv: adventure, game: adventure.game, foe: null, cuts: 0, lent: null, body: null });
    const on = (name, run) => this.game.events.on(name, run);
    on("path:clash", ({ enemy }) => { if (this.foe && enemy === this.foe) this._cut(); });
    on("title", () => this._end());
    on("start", () => this._end());
  }

  get running() { return !!this.foe; }
  get spot() { return this.waiting ? SPOT : null; }
  // 他在街上等着：钥匙齐了、主线没完、还没学会
  get waiting() { const { adv } = this; return !this.foe && adv.map.id === "city" && !adv.save.done && adv.save.keys.length >= KEYS_NEEDED && !knowsPath(adv.save, "martial"); }
  get isNear() { const p = this.game.player; return this.waiting && !this.adv.fighting && Math.hypot(p.x - SPOT.x, p.y - SPOT.y) < TALK; }
  get status() { return `截断 ${this.cuts}/${CUTS_NEEDED}`; }
  get goal() {
    return { kind: "main", phase: "path_trial", tag: "试炼 · 武极", title: "撞断他的刀", where: "集市南街", how: "他的刀一亮，用连招最后一下撞上去。截断三次就算会了，打倒他也算", status: this.status, outcome: "学会武极", reward: "传承", target: { x: this.foe.x, y: this.foe.y }, distance: null };
  }

  talk() {
    if (!this.isNear || this.adv.isModalOpen() || this.adv.down > 0) return false;
    return this.adv.gear.card.ask({
      art: ART, tag: "街头剑客", title: "再打一场？", lines: ["四把钥匙都拿齐了，你够格学这一手。", "我出刀的时候，用你连招的最后一下撞上来，撞得断，就算你会。"],
      note: "不打也能走完主线。倒下了马上重来，不扣东西。", yes: "来", no: "改天", done: yes => { if (yes) this._begin(); else this.game.audio.playPickup(false); },
    });
  }

  update() {
    const { adv, game: g, foe } = this;
    if (!foe) { this._announce(); return; }
    if (foe.hp <= 0 || !g.enemies.includes(foe) || this.cuts >= CUTS_NEEDED) { this._pass(); return; }
    if (Math.hypot(g.player.x - SPOT.x, g.player.y - SPOT.y) > LEAVE || adv.map.id !== "city") { this._end(); g.ui.showToast("试炼先停在这里", "街头剑客还在集市南街等你"); }
  }

  // 第一次齐了钥匙（或者旧存档早就齐了），说一声去哪找他
  _announce() {
    const { adv, game: g } = this;
    if (!this.waiting || adv.save.tips?.path || adv.fighting || adv.isModalOpen()) return;
    adv.save.tips = { ...adv.save.tips, path: 1 };
    adv._persist();
    g.ui.showToast("街头剑客在找你", "他在集市南街，说要教你最后一手。想去再去", "#f5c451");
  }

  _begin() {
    const { adv, game: g } = this, near = e => Math.hypot(e.x - SPOT.x, e.y - SPOT.y) < CLEAR, cleared = g.enemies.filter(e => e.spec && near(e));
    g.enemies = g.enemies.filter(e => !cleared.includes(e));
    this.cleared = cleared.map(e => e.spec);
    Object.assign(this, { cuts: 0, lent: "martial" });
    this._place(this._foe());
    g.audio.playWarning();
    g.showBanner("武极试炼", "街头剑客", "用连招最后一下，撞断他的刀");
  }

  _foe() {
    const { adv, game: g } = this, t = adv.map.tier(SPOT.x, SPOT.y);
    return Object.assign(createEnemy("duelist", SPOT.x, SPOT.y, t * t * (g.difficulty.hpMult || 1) * TOUGH, { speedMult: g.difficulty.speedMult || 1, warm: true }), { alert: true, champion: true, fight: "path_trial" });
  }

  // 两边各就各位：他在原地，主角退到一刀够不着的地方。从北边的街口找起，南边是深渊和城门
  _place(foe) {
    const { adv, game: g } = this, p = g.player;
    const open = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI].map(d => ({ x: SPOT.x + Math.cos(NORTH + d) * APART, y: SPOT.y + Math.sin(NORTH + d) * APART })).find(o => adv.map.walkable(o.x, o.y, 26) && adv.map.sight(SPOT.x, SPOT.y, o.x, o.y));
    if (this.foe) g.enemies = g.enemies.filter(e => e !== this.foe);
    this.foe = Object.assign(foe, { state: "idle", stateTimer: 1.4 });
    g.enemies = [...g.enemies, foe];
    g.bullets.length = g.hazards.length = 0;
    g._clearInputs();
    Object.assign(p, { ...open, vx: 0, vy: 0, safeX: undefined, hp: p.maxHp, invuln: 1.2, glide: null });
    g.vfx.addRing(foe.x, foe.y, 58, "#f5c451", 4, 0.36);
  }

  // 倒下的那一刻由它接住：两边都回满，次数重新数
  catchFall() {
    if (!this.foe) return false;
    this.cuts = 0;
    this._place(this._foe());
    this.game.audio.playPickup(true);
    this.game.showBanner("再来", "街头剑客", "等他的刀亮了再撞，不用抢");
    return true;
  }

  _cut() {
    this.cuts++;
    this.game.vfx.addText(this.foe.x, this.foe.y - 92, this.status, "#f5c451", 20, -30, 1.1);
  }

  // 先存好再亮卡，这时候关掉游戏也不会丢
  _pass() {
    const { adv, game: g } = this, path = PATHS.martial, { save } = adv;
    save.gearOwned = [...new Set([...(save.gearOwned || []), path.owned])];
    adv._persist();
    this._end();
    g.player.hp = g.player.maxHp;
    g.bullets.length = 0;
    adv.gear.card.ask({
      art: ART, tag: "学会传承", title: path.name, lines: path.lines, price: `代价：${path.price}`, note: `之后按 ${padName("pause") ?? "Esc"}，在「身上带着」里随时能换。`,
      yes: "走这条路", no: "先不走", done: yes => { if (yes) this.choose("martial"); else g.audio.playPickup(false); },
    });
  }

  // 走哪条路，null 是哪条都不走。不花钱，随时换
  choose(id) {
    const { adv, game: g } = this;
    if (id && !knowsPath(adv.save, id)) return false;
    adv.save.gear = { ...adv.save.gear, path: id };
    adv._persist();
    g.audio.playPickup(true);
    return true;
  }

  _end() {
    const { adv, game: g } = this;
    if (this.foe) {
      g.enemies = (g.enemies || []).filter(e => e !== this.foe);
      g.vfx.addRing(this.foe.x, this.foe.y, 58, "#f5c451", 4, 0.36);
      adv.respawns.push(...(this.cleared || []).map(spec => ({ spec, wait: SETTLE })));
    }
    Object.assign(this, { foe: null, cuts: 0, lent: null, cleared: [] });
  }

  // 等着的时候他就站在街上，和打起来时是同一个人
  draw(ctx, inFront) {
    const { game: g } = this;
    if (!this.waiting || SPOT.y > g.player.y !== inFront || !this.adv.view.sees(SPOT.x, SPOT.y, 110)) return;
    this.body ||= Object.assign(createEnemy("duelist", SPOT.x, SPOT.y, 1, { warm: true }), { state: "idle", stateTimer: 9 });
    this.body.angle = Math.atan2(g.player.y - SPOT.y, g.player.x - SPOT.x);
    ctx.save(); ctx.translate(SPOT.x, SPOT.y); ctx.rotate(this.body.angle);
    unit("duelist").draw(ctx, this.body, g.time, false);
    ctx.restore();
  }
  offerPrompt() {
    if (this.isNear) this.game.prompts.offer({ kind: "use", key: "path-trial", text: controlHint(`[${actionLabel("interact")}] 和街头剑客说话`), x: SPOT.x, y: SPOT.y - 84, color: "#ffe9b8" });
  }
}
