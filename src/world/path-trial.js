// 转职的师父和试炼，只有「一刀修罗」有。四把钥匙齐了就能学，三条路都能先试一遍，选定一条就不能再改；不转职也能走完主线：
// 武极：第一章赢过的街头剑客在集市南街等你，用末击截断他三次（直接打倒也算）。炎狱、雷霆：找盲眼周说话，用火种或者雷打到六个人。
// 二转：转了职、带回五道封印以后，盲眼周让你和自己的影子打一场。打赢了跟着角色多一样本事，不用选。
// 试炼里先把那条路借你用。倒下马上重来，不回存档点；走远了就当没打。过了还没想好，就先放着，再去找他就能定，不用重打
import { createEnemy } from "../enemies.js";
import { unit } from "../registry.js";
import { characterStore } from "../characters.js";
import { PATHS, SECOND_TURN, canTurn, knowsPath } from "../content/paths/index.js";
import { actionLabel, controlHint } from "../settings.js";
import { FOLK } from "./city-data.js";
import { callLord, sendAway } from "./rematch.js";
import { CHAPTER_1_STEPS } from "./story-ch1.js";

const KEYS_NEEDED = 4, SEALS_NEEDED = 5;
const TALK = 96, LEAVE = 760; // 走到多近能说话；走开多远算不打了
const CLEAR = 420, SETTLE = 60; // 试炼时附近的巡逻先收起来，打完这么久以后再回来
const NORTH = -Math.PI / 2, AROUND = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI];
const SWORDS = '<path d="M20 112L88 20L104 6L100 28L34 118Z" fill="#dfe7fb"/><path d="M28 112L92 26L97 30L34 116Z" fill="#fff" stroke="none"/><path d="M100 112L32 20L16 6L20 28L86 118Z" fill="#ffb347"/><path d="M60 36L68 54L88 46L76 62L94 74L72 74L66 94L56 76L36 84L46 66L28 54L50 54Z" fill="#fff6d8"/>';
const FLAME = '<path d="M60 4C76 26 100 42 98 76C96 104 78 116 60 116C40 116 22 102 22 74C22 54 38 46 42 26C50 32 56 18 60 4Z" fill="#ff7a2e"/><path d="M62 46C74 62 82 72 79 88C77 102 70 106 60 106C48 106 41 100 42 84C42 70 57 62 62 46Z" fill="#ffd166"/><path d="M60 78C66 86 68 90 66 96C65 101 62 102 60 102C55 102 53 99 53 93C53 87 58 84 60 78Z" fill="#fff6d8" stroke="none"/>';
const SPARK = '<path d="M8 100L24 92L30 116L14 122Z" fill="#4b5b78"/><path d="M92 96L106 90L112 114L98 120Z" fill="#4b5b78"/><path d="M66 2L24 66L52 66L38 118L98 48L66 48L84 2Z" fill="#ffe14d"/><path d="M66 12L38 60L60 60L50 96L84 54L58 54L74 12Z" fill="#fffbe0" stroke="none"/>';
const SHADOW = '<path d="M14 116L30 58L60 34L60 116Z" fill="#dfe7fb"/><path d="M106 116L90 58L60 34L60 116Z" fill="#33446a"/><path d="M14 50L60 12L60 40Z" fill="#ffb347"/><path d="M106 50L60 12L60 40Z" fill="#7a5cff"/><path d="M36 62L56 58L54 66L40 70Z" fill="#050817" stroke="none"/><path d="M84 62L64 58L66 66L80 70Z" fill="#ff9ae0" stroke="none"/><path d="M60 4V122" fill="none"/>';
const DUEL = CHAPTER_1_STEPS.find(o => o.id === "duelist"), SEER = { x: FOLK.fortune.x, y: 1735 };

// 盲眼周教的两条：三个一批，倒光了再来一批，用那条路打到六个人
const magic = ({ goal, ask, ...words }) => Object.freeze({
  spot: SEER, apart: 0, need: 6, event: "path:magic", beaten: false,
  foes: [-0.5, 0, 0.5].map(turn => ({ type: "rusher", hp: 3, rest: 1.1, turn, far: 250 })),
  score: (foes, { hits }) => hits.filter(e => foes.includes(e)).length,
  who: "盲眼周", left: "想学了再来找盲眼周", goal: { where: "盲眼周的卦摊前", ...goal }, ask: { tag: "盲眼周", ...ask }, ...words,
});

const TRIALS = Object.freeze({
  martial: Object.freeze({
    spot: { x: DUEL.x, y: DUEL.y }, apart: 190, need: 3, count: "截断", event: "path:clash",
    foes: [{ type: "duelist", hp: 12, rest: 1.4, champion: true }], // 血量倍数，第一章那次是 9
    beaten: true, // 直接打倒也算过
    score: (foes, { enemy }) => (foes.includes(enemy) ? 1 : 0),
    title: "武极试炼", who: "街头剑客", banner: "用连招最后一下，撞断他的刀", again: "等他的刀亮了再撞，不用抢", left: "街头剑客还在集市南街等你",
    goal: { title: "撞断他的刀", where: "集市南街", how: "他的刀一亮，用连招最后一下撞上去。截断三次就算会了，打倒他也算" },
    ask: { art: SWORDS, tag: "街头剑客", title: "再打一场？", lines: ["四把钥匙都拿齐了，你够格学这一手。", "我出刀的时候，用你连招的最后一下撞上来，撞得断，就算你会。"] },
  }),
  fire: magic({
    count: "烧到", title: "炎狱试炼", banner: "末击留火种，右键引爆，烧到六个人", again: "先留好火种，再把人引过来",
    goal: { title: "用火种炸到六个人", how: "连招最后一下留火种，最多三枚。右键打中人，离他最近的火种就炸开" },
    ask: { art: FLAME, title: "借你一把火？", lines: ["连招最后一下打中的地方，会留一枚火种。", "右键打中人，离他最近的那枚就炸开。炸到六个人，就算你会。"] },
  }),
  bolt: magic({
    count: "电到", title: "雷霆试炼", banner: "末击插雷桩，右键连雷，电到六个人", again: "先把桩插在人群旁边，再打中间那个",
    goal: { title: "用雷电到六个人", how: "连招最后一下插雷桩，最多三根。右键打中人，雷从他身上连到每根桩，线上的都挨一下" },
    ask: { art: SPARK, title: "借你一道雷？", lines: ["连招最后一下打中的地方，会插一根雷桩。", "右键打中人，雷就从他身上连到每根桩。电到六个人，就算你会。"] },
  }),
  second: Object.freeze({
    spot: SEER, apart: 150, need: Infinity, count: "", event: "path:clash", score: () => 0, beaten: true, lord: true,
    foes: [{ type: "lord_mirror", hp: 0.55, rest: 1.6, turn: 0.35, far: 230 }], // 和城外那个倒影比，血少一半
    title: "二转试炼", who: "倒影", banner: "它学过你的每一招。打赢它", again: "它出招前刀会先亮，看准了再还手", left: "想再试，还是找盲眼周",
    goal: { title: "打赢自己的影子", where: "盲眼周的卦摊前", how: "它会用你的打法。看准它出手，用右键看破，再一口气打完" },
    ask: { art: SHADOW, tag: "盲眼周", title: "见见自己的影子？", lines: ["五道封印照出了另一个你，它学过你的每一招。", "打赢它，这身本事才真是你的，还会再多一样。"] },
  }),
});

export class PathTrial {
  constructor(adventure) {
    Object.assign(this, { adv: adventure, game: adventure.game, id: null, foes: [], count: 0, cleared: [], body: null });
    const { events } = this.game;
    for (const [id, trial] of Object.entries(TRIALS)) events.on(trial.event, data => { if (this.id === id) this._score(trial.score(this.foes, data)); });
    for (const name of ["title", "start"]) events.on(name, () => this._end());
  }

  get running() { return !!this.id; }
  get lent() { return PATHS[this.id] ? this.id : null; } // 试炼时借着用的那条路
  lends(id) { return this.id === id; }
  get _name() { return PATHS[this.id]?.name ?? SECOND_TURN.name; }
  get trial() { return TRIALS[this.id]; }
  get status() { const { count, need } = this.trial; return count && `${count} ${Math.min(this.count, need)}/${need}`; }
  get goal() {
    const { trial, foes } = this, p = this.game.player, far = e => Math.hypot(e.x - p.x, e.y - p.y), near = foes.length ? foes.reduce((a, b) => (far(b) < far(a) ? b : a)) : trial.spot;
    return { kind: "main", phase: `path_${this.id}`, tag: `试炼 · ${this._name}`, ...trial.goal, status: this.status, outcome: this.trial.lord ? "多一样本事" : `学会${this._name}`, reward: "转职", target: { x: near.x, y: near.y }, distance: null };
  }

  // 现在能不能学：修罗难度、主线没完、钥匙齐了、还没选定。二转要选定以后再带回五道封印
  offers(id) {
    const { adv, game } = this, { save } = adv, chosen = !!save.gear?.path;
    const ready = id === "second" ? chosen && save.seals.length >= SEALS_NEEDED && !knowsPath(save, id) : !chosen && save.keys.length >= KEYS_NEEDED;
    return ready && canTurn(game) && !this.running && adv.map.id === "city" && !save.done;
  }
  get waiting() { return this.offers("martial"); } // 剑客站在街上等着
  get spot() { return this.waiting ? TRIALS.martial.spot : null; }
  get isNear() { const p = this.game.player; return this.waiting && !this.adv.fighting && Math.hypot(p.x - DUEL.x, p.y - DUEL.y) < TALK; }
  get hint() { const who = [this.offers("martial") && "街头剑客在集市南街", ["fire", "bolt", "second"].some(id => this.offers(id)) && "盲眼周在集市东头"].filter(Boolean); return who.length ? `${who.join("，")}等你` : ""; }

  talk() { return this.isNear && !this.adv.isModalOpen() && this.adv.down <= 0 && this.invite("martial"); }
  invite(id) {
    if (!this.offers(id)) return false;
    if (knowsPath(this.adv.save, id)) return this._settle(id); // 试炼早就过了，只差点头
    return this.adv.gear.card.ask({
      ...TRIALS[id].ask, note: "不打也能走完主线。倒下了马上重来，不扣东西。", yes: "来", no: "改天", done: yes => { if (yes) this._begin(id); else this.game.audio.playPickup(false); },
    });
  }

  update() {
    const { adv, game: g } = this;
    if (!this.running) { this._announce(); return; }
    const { trial } = this, p = g.player;
    this.foes = this.foes.filter(e => e.hp > 0 && g.enemies.includes(e));
    if (this.count >= trial.need || (!this.foes.length && trial.beaten)) { this._pass(); return; }
    if (Math.hypot(p.x - trial.spot.x, p.y - trial.spot.y) > LEAVE || adv.map.id !== "city") { this._end(); g.ui.showToast("试炼先停在这里", trial.left); return; }
    if (!this.foes.length) this._call();
  }

  // 第一次能学的时候（或者旧存档早就够了），说一声去哪找他们。二转再说一次
  _announce() {
    const { adv, game: g } = this, told = adv.save.tips?.path ?? 0, now = this.offers("second") ? 4 : this.hint ? 3 : 0;
    if (now <= told || adv.fighting || adv.isModalOpen()) return;
    adv.save.tips = { ...adv.save.tips, path: now };
    adv._persist();
    if (now === 4) g.ui.showToast("盲眼周看见了你的影子", "五道封印齐了，去集市东头找他，本事还能再进一步", "#c084fc");
    else g.ui.showToast("有人想教你新本事", `${this.hint}。想去再去`, "#f5c451");
  }

  _begin(id) {
    const { adv, game: g } = this, { spot, title, who, banner } = TRIALS[id], cleared = g.enemies.filter(e => e.spec && Math.hypot(e.x - spot.x, e.y - spot.y) < CLEAR);
    g.enemies = g.enemies.filter(e => !cleared.includes(e));
    Object.assign(this, { id, cleared: cleared.map(e => e.spec) });
    this._restart();
    g.audio.playWarning();
    g.showBanner(title, who, banner);
    adv.dialogue?.close();
  }

  _open(x, y) { const { map } = this.adv, { spot } = this.trial; return map.walkable(x, y, 26) && map.sight(spot.x, spot.y, x, y); }
  // 离 spot 这么远、朝这个方向附近站得下人的地方
  _place(angle, far) {
    const { spot } = this.trial;
    return AROUND.map(d => ({ x: spot.x + Math.cos(angle + d) * far, y: spot.y + Math.sin(angle + d) * far })).find(o => this._open(o.x, o.y)) ?? { ...spot };
  }

  // 两边各就各位，次数从头数。剑客那边从北边的街口找起，南边是深渊和城门
  _restart() {
    const { adv, game: g, trial } = this, p = g.player;
    sendAway(g, this.foes);
    adv.strikes.length = 0;
    Object.assign(this, { foes: [], count: 0 });
    g.bullets.length = g.hazards.length = 0;
    g._clearInputs();
    Object.assign(p, { ...(trial.apart ? this._place(NORTH, trial.apart) : trial.spot), vx: 0, vy: 0, safeX: undefined, hp: p.maxHp, invuln: 1.2, glide: null });
    this._call();
  }

  _call() {
    const { adv, game: g, trial } = this, { spot } = trial, t = adv.map.tier(spot.x, spot.y);
    this.foes = trial.foes.map(({ type, hp, rest, champion = false, turn = 0, far = 0 }) => {
      const at = far ? this._place(turn + (turn ? 0 : Math.PI), far) : spot; // 两个从东边来，一个从西边来
      const e = trial.lord ? callLord(adv, type, at, hp) : createEnemy(type, at.x, at.y, t * t * (g.difficulty.hpMult || 1) * hp, { speedMult: g.difficulty.speedMult || 1, warm: true });
      Object.assign(e, { alert: true, champion, fight: "path_trial", state: "idle", stateTimer: rest });
      g.vfx.addRing(e.x, e.y, 58, "#f5c451", 4, 0.36);
      return e;
    });
    g.enemies = [...g.enemies, ...this.foes];
  }

  // 倒下的那一刻由它接住：两边都回满，次数重新数
  catchFall() {
    if (!this.running) return false;
    this._restart();
    this.game.audio.playPickup(true);
    this.game.showBanner("再来", this.trial.who, this.trial.again);
    return true;
  }

  _score(n) {
    if (!n) return;
    this.count += n;
    const p = this.game.player;
    this.game.vfx.addText(p.x, p.y - 92, this.status, "#f5c451", 20, -30, 1.1);
  }

  // 先存好再亮卡，这时候关掉游戏也不会丢
  _pass() {
    const { adv, game: g, id } = this, { save } = adv, { art } = this.trial.ask;
    save.gearOwned = [...new Set([...(save.gearOwned || []), (PATHS[id] ?? SECOND_TURN).owned])];
    adv.gear.collectShield(true);
    adv.gear.collectUniques(true);
    adv._persist();
    this._end();
    g.player.hp = g.player.maxHp;
    g.bullets.length = 0;
    if (PATHS[id]) { this._settle(id); return; }
    const turn = SECOND_TURN.heroes[characterStore.getActive().id];
    adv.gear.card.ask({ art, tag: SECOND_TURN.name, title: turn.name, lines: [turn.line], note: "不用选，一直都在。", yes: "收下", done: () => g.audio.playPickup(true) });
  }

  // 定不定这条路。选了就不能改，所以先不选那个按钮拿着焦点，手快按回车不会选错
  _settle(id) {
    const { name, lines, price } = PATHS[id], { art } = TRIALS[id].ask;
    return this.adv.gear.card.ask({
      art, tag: "转职", title: name, lines, price: `代价：${price}`, note: "只能选一条，选了就不能改。想先试试别的，就先不选，回头再来找他，不用重打。",
      yes: "就走这条", no: "先不选", careful: true, done: yes => { if (yes) this.choose(id); else this.game.audio.playPickup(false); },
    });
  }

  choose(id) {
    const { adv, game: g } = this;
    if (adv.save.gear?.path || !knowsPath(adv.save, id)) return false;
    adv.save.gear = { ...adv.save.gear, path: id };
    adv._persist();
    g.audio.playPickup(true);
    return true;
  }

  _end() {
    const { adv, game: g, foes } = this;
    if (this.running) {
      sendAway(g, foes);
      if (this.trial.lord) g.audio.setBossMode(false);
      for (const e of foes) g.vfx.addRing(e.x, e.y, 58, "#f5c451", 4, 0.36);
      adv.respawns.push(...this.cleared.map(spec => ({ spec, wait: SETTLE })));
    }
    Object.assign(this, { id: null, foes: [], count: 0, cleared: [] });
  }

  // 等着的时候剑客就站在街上，和打起来时是同一个人。盲眼周本来就在摊子前
  draw(ctx, inFront) {
    const { game: g } = this;
    if (!this.waiting || DUEL.y > g.player.y !== inFront || !this.adv.view.sees(DUEL.x, DUEL.y, 110)) return;
    this.body ||= Object.assign(createEnemy("duelist", DUEL.x, DUEL.y, 1, { warm: true }), { state: "idle", stateTimer: 9 });
    this.body.angle = Math.atan2(g.player.y - DUEL.y, g.player.x - DUEL.x);
    ctx.save(); ctx.translate(DUEL.x, DUEL.y); ctx.rotate(this.body.angle);
    unit("duelist").draw(ctx, this.body, g.time, false);
    ctx.restore();
  }
  offerPrompt() {
    if (this.isNear) this.game.prompts.offer({ kind: "use", key: "path-trial", text: controlHint(`[${actionLabel("interact")}] 和街头剑客说话`), x: DUEL.x, y: DUEL.y - 84, color: "#ffe9b8" });
  }
}
