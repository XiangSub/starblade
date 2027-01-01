import { resetTechniques } from "../content/lord-techniques.js";
import { clearLair, nearestLit, offShrine } from "./boss-lair.js";
import { VIEW_UNITS } from "./art-style.js";
import { drawControls, drawSubtitle } from "./guide-panels.js";
import { gate, launchPad, taskPlate, checkpoint, nameplate } from "./landmark-art.js";
import { random } from "../rng.js";
// 冒险模式：裂渊城和它外面的十二个地方。拿四把钥匙开城门，带回足够的封印，才能打开王座。
// 战斗沿用原来的引擎，这里负责地图切换、敌人的岗位、首领、难度、目标、存档和地图界面。
import { createEnemy } from "../enemies.js";
import { unit } from "../registry.js";
import { city, glow, rgba, HIDING_ALPHA } from "./city.js";
import { THRONE, FOLK } from "./city-data.js";
import { FORGE_SWITCH, CITY_SECRETS } from "./city-mechanics.js";
import { regions, hiddenRegions, openRegion } from "./region.js";
import { isColdSpot, isReady, knownBefore } from "./pacing.js";
import { News } from "./news.js";
import { drawRonin, drawFolk } from "./hero.js";
import { Score } from "./score.js";
import { MarketShop } from "./market-shop.js";
import { GrappleHook } from "./grapple.js";
import { AbyssFall } from "./abyss-fall.js";
import { WallBreaker } from "./wall-breaker.js";
import { MagnetHand } from "./magnet-hand.js";
import { StealthSystem } from "./stealth.js";
import { ActiveItems } from "./active-items.js";
import { WeaponMoveTree } from "./move-tree.js";
import { GearSystem, DEFAULT_GEAR } from "./gear.js";
import { CITY_ZONE_TIERS, getZoneThreat, getPlayerPowerRank, getDominanceState, drawZoneThreatBadge } from "./zone-tier.js";
import { MapPhaseSystem, ROOTED } from "./map-phases.js";
import { MapUsageTracker } from "./map-usage.js";
import { StreetEventSystem } from "./street-events.js";
import { StoryChapter1 } from "./story-ch1.js";
import { StoryFight } from "./story-fight.js";
import { PathTrial } from "./path-trial.js";
import { Rematch } from "./rematch.js";
import { Growth, startingXp } from "./level.js";
import { PLAN, migrateStep } from "./chapter-ids.js";
import { getAtmosphere, atmosphereLabel, drawTimeOfDay, WEATHERS, TIMES } from "./atmosphere.js";
import { DialogueSystem } from "./dialogue.js";
import { SideQuestSystem, SIDE_QUESTS } from "./side-quests.js";
import { Journal } from "./journal.js";
import { keepChronicle } from "./journal-facts.js";
import { CELL, exploredShare } from "./map-progress.js";
import { BladesmithForge } from "./smithy.js";
import { TrialGateSystem, TRIAL_GATE_POS } from "./trial-gate.js";
import { drawDrop } from "./drop-art.js";
import { drawShapeCue } from "../a11y-shapes.js";
import { settingsStore, remapKey, controlHint } from "../settings.js";
import { GuideSystem, drawGuideMarker, isRiskyGate } from "./guide.js";
import { Recap } from "./recap.js";
import { newSeed, varyPatrols } from "./varied.js";
import { harder } from "./cycle.js";
import { drawMapScreen } from "./map-screen.js";
import { drawFallen, drawZoneBanner } from "./announce.js";
import { Ending } from "./ending.js";
import { writeTogether } from "../save-journal.js";
import { dropOldest, keepCopy } from "../save-history.js";
import { unifiedSave } from "../unified-save.js";
import { settleLoadout } from "../loadout-lock.js";
import { drawTaskDevice, taskStays } from "./task-art.js";
import { StrikeTargets } from "./strike-targets.js";
import { TEACH_TIMES, voiceOf } from "./prompt-board.js";
import { FirstLesson } from "./first-lesson.js";
import { TEMPLE_DUELS, heroIdentity } from "../portraits.js";

const SAVE_KEY = "starblade_adventure_v1";
const UNSAVED_REMINDER = 60; // 存不进去时，隔这么多秒才再提醒一次
const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
const TAU = Math.PI * 2;
const NAMEPLATE_RISE = 84; // 住民名牌离脚底的高度，要高过最高的帽子
export const SEALS_NEEDED = 8;
export const FALL_DURATION = 1.45; // 倒下后 1.45 秒内（严格 < 2 秒）从最近存档点站起
const TOUGH = { lord: 5.6, foe: 1.6, final: 13 }; // 血量倍数，用 scripts/check-difficulty.mjs 量过再改
const MAPS = new Map([city, ...regions, ...hiddenRegions].map(m => [m.id, m]));
const LAIR_RANGE = 1100;
const CROWD_RANGE = 340, crowdLimit = tier => (tier < 1.15 ? 1 : tier < 1.6 ? 2 : 3); // 这么大一片地方最多站几只，越往后越多
const STROLL_HINT = 3; // 一口气走这么多秒还没跑过，提醒一次可以加速跑
const QUIET_START = 160; // 教学刚做完时，这么近的地方先不放怪
const BOSS_SIGHT = 260, FOE_SIGHT = 400; // 首领和小怪多远看得见人
const CHAT_RANGE = 420; // 这么近有人在打你，住民就先不说话
const ENTER_GAP = 340; // 首领进场时至少离人这么远
const FACE_OFF = 1.2, ARRIVE = 3; // 首领要和人面对面站这么久才动手；刚进图、刚跳到岛上、刚站起来的这几秒不算
const INTRO_HOLD = 2.8, AFTER_INTRO = 0.45; // 对决画面放着的时候首领和手下都等一等；一跳过就动手
const TALK = ["你能站在这儿，说明那把刀认你了。", "裂渊底下的东西醒了。城里四个首领各守一把钥匙，拿到哪把，就能开那边的门。", "王座还要八道封印。城里的钥匙拿齐了，再去城外把封印带回来。", "他们不会让你好过的。倒下没关系，看清楚再上。"];
const fresh = () => ({ keys: [], seals: [], tasks: {}, been: [], map: "city", shrine: "", met: false, done: false, seen: [], fog: {}, bought: {}, worldSeed: 0, cycle: 0, loadout: {}, rematch: {}, forgeSwitch: false, grapple: false, shortcuts: [], secrets: [], brokenWalls: [], magLocks: [], items: { smoke: 1, med_stim: 1 }, equippedItem: "smoke", moveTree: {}, gear: { ...DEFAULT_GEAR }, gearOwned: Object.values(DEFAULT_GEAR), mapVisits: {}, mapUsage: {}, lastPhase: {}, phaseBounties: {}, seenEvents: [], recentObjKinds: [], eventsDone: 0, hiddenEntrances: [], ch1Step: 0, ch1Plan: PLAN, ch1Fights: [], ch1Done: false, xp: 0, introSeen: false, talkedNpc: [], npcGifts: {}, sideQuests: { accepted: [], completed: [], activeId: null }, smithy: {}, seenCold: false, lastEventId: "", clock: 0, falls: 0, endingPending: false, tips: {}, lesson: "", savedAt: 0, known: [], seenMoves: {}, heard: {}, chronicle: [] });

export class Adventure {
  constructor(game) {
    this.game = game; this.map = city; this.talkAt = -1; this.card = 0; this.down = 0; this.reviveFlash = 0; this.wakeHint = 0; this.mapOpen = false; this.respawns = []; this.drops = []; this.strikes = []; this.zone = ""; this.fade = 0; this.ambientFolk = null;
    this.entryT = 0; this.entryDuration = 1; this.entryName = ""; this.entrySub = ""; this.entryHint = ""; this.entryKeys = new Set(); this.entryZone = ""; this.atmo = getAtmosphere("city", "harbor");
    this.seen = new Set();
    const defSave = fresh();
    try {
      const stored = localStorage.getItem(SAVE_KEY), raw = JSON.parse(stored || "{}");
      if (!stored) defSave.worldSeed = newSeed(); // 全新的档才摇，老档照旧
      if (stored) keepCopy(stored, { who: heroIdentity(game).name, force: raw.ch1Plan !== PLAN }); // 换成新格式之前，旧的先留一份
      const safe = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
      const out = { ...defSave };
      for (const [k, dv] of Object.entries(defSave)) {
        const v = safe[k];
        if (v == null) continue;
        if (Array.isArray(dv)) out[k] = Array.isArray(v) ? v : dv;
        else if (typeof dv === "object") out[k] = (typeof v === "object" && !Array.isArray(v)) ? { ...dv, ...v } : dv;
        else if (typeof v === typeof dv) out[k] = v;
      }
      if (Array.isArray(safe.visitedShrines)) out.visitedShrines = safe.visitedShrines;
      if (typeof safe.shopVisited === "boolean") out.shopVisited = safe.shopVisited;
      out.ch1Step = migrateStep(safe);
      if (stored && !Array.isArray(safe.known)) out.known = knownBefore(out); // 改成一件一件出来之前的存档：那时候已经看得到的照常都在
      if (typeof safe.xp !== "number") out.xp = startingXp(out.keys.length + out.seals.length); // 旧存档没有等级，按打倒过几个首领折算
      if (typeof safe.clock !== "number" && (out.keys.length || out.ch1Step)) out.clock = -1; // 旧存档没从头记过时间，结算卡就不写用时
      this.save = out;
    } catch { this.save = defSave; }
    if (!MAPS.has(this.save.map)) this.save.map = "city";
    this.score = new Score(game);
    this.shop = new MarketShop(this);
    this.grapple = new GrappleHook(this);
    this.abyssFall = new AbyssFall(this);
    this.wallBreaker = new WallBreaker(this);
    this.magnetHand = new MagnetHand(this);
    this.stealth = new StealthSystem(this);
    this.items = new ActiveItems(this);
    this.moveTree = new WeaponMoveTree(this);
    this.gear = new GearSystem(this);
    this.phases = new MapPhaseSystem(this);
    this.usage = new MapUsageTracker(this);
    this.streetEvents = new StreetEventSystem(this);
    this.story = new StoryChapter1(this);
    this.fight = new StoryFight(this); this.pathTrial = new PathTrial(this); this.rematch = new Rematch(this);
    this.growth = new Growth(this);
    this.guide = new GuideSystem(this); this.recap = new Recap(this); this.news = new News(this);
    this.ending = new Ending(this);
    this.lesson = new FirstLesson(this);
    this.dialogue = new DialogueSystem(this);
    this.sideQuests = new SideQuestSystem(this); this.journal = new Journal(this);
    this.smithy = new BladesmithForge(this);
    this.trialGate = window.__STARBLADE_TRIAL_GATE__ || new TrialGateSystem(game, this);
    this.trialGate.attachAdventure(this);
    this.off = [
      game.events.on("title", () => {
        if (this.active) this._persist();
        this.score.leave(); this.mapOpen = false; this.guide?.clearIntroUi?.(); this.ending.hide(); this.lesson.hide(); this.shop.setProximity(false); this.shop.toggle(false); this.dialogue.setProximity(null); this.dialogue.close(); this.sideQuests.toggleBoard(false); this.smithy.toggle(false); this.trialGate.setProximity(null); this.trialGate.toggle(false);
        const h = document.getElementById("hud"); if (h) h.style.visibility = ""; document.body.classList.remove("fallen");
        const b = document.getElementById("stage-banner"); if (b) b.style.visibility = "";
      }),
      game.events.on("start", d => {
        if (d.kind !== "adventure") {
          if (this.seen?.size) this._persist();
          this.score.leave(); this.mapOpen = false; this.guide?.clearIntroUi?.(); this.ending.hide(); this.lesson.hide(); this.shop.setProximity(false); this.shop.toggle(false); this.dialogue.setProximity(null); this.dialogue.close(); this.sideQuests.toggleBoard(false); this.smithy.toggle(false); this.trialGate.setProximity(null); this.trialGate.toggle(false);
          const h = document.getElementById("hud"); if (h) h.style.visibility = ""; document.body.classList.remove("fallen");
          const b = document.getElementById("stage-banner"); if (b) b.style.visibility = "";
        }
      }),
      game.events.on("before:step", d => { if (this.active && (this.isModalOpen() || this.down > 0 || this.travel)) d.dt *= (this.isModalOpen() || this.travel) ? 0 : 0.25; }),
      game.events.on("step", d => {
        if (!this.active) return;
        if (this.isModalOpen()) game.vfx.update(d.realDt, d.realDt); // 说话、逛店时时间停住，已经放出来的特效照常放完，不定在半空
        this.update(d.realDt, d.dt);
      }),
      ...["bow:shot", "ranged:shot"].map(name => game.events.on(name, ({ shot, player }) => {
        if (this.active && !this.blocksCombatInput) this.strikeTargets?.trackShot(shot, player);
      })),
      game.events.on("kill", d => { if (this.active) this._onKill(d.enemy); }),
      game.events.on("before:hit", d => { if (this.active) this._guard(d); }),
      game.events.on("before:hurt", d => { if (this.active) d.damage *= this.lesson.active ? 0 : 1 + (this.tier - 1) * 0.6; }), // 学招的时候不掉血
      game.events.on("before:advance", d => { if (this.active) d.handled = true; }),
    ];
    window.addEventListener("keyup", e => { if (e.code === "Enter") this.lesson.releaseSkip(); }, true);
    window.addEventListener("blur", () => this.lesson.cancelSkip());
    window.addEventListener("keydown", e => {
      if (!this.active || game.mode !== "playing") return;
      if (this.guide?.introActive) {
        if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.guide.skipIntro(); return; }
        if (e.code === "Space" || e.code === "Enter" || e.code === "KeyE") { e.preventDefault(); e.stopImmediatePropagation(); this.guide.advanceIntro(); return; }
      }
      const code = remapKey(e.code);
      if (code === "__rebound__") return;
      if (this.lesson.active && code === "Enter" && !this.isModalOpen()) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) this.lesson.startSkip();
        return;
      }
      if (code === "KeyM") {
        if (this.blocksCombatInput && !this.mapOpen) return;
        e.stopImmediatePropagation();
        if (!e.repeat) {
          this.mapOpen = !this.mapOpen;
          if (this.mapOpen) game._clearInputs();
        }
      } else if (e.code === "Escape" && this.mapOpen) {
        e.preventDefault(); e.stopImmediatePropagation(); this.mapOpen = false;
      } else if (code === "Space" && !e.repeat && this.down > 0 && this.down < FALL_DURATION - 0.35) {
        e.preventDefault(); e.stopImmediatePropagation(); this._stand();
      } else if (this.blocksCombatInput) {
        return;
      } else if (code === "KeyG" && !e.repeat && this._atGate(this.askGate)) {
        e.preventDefault(); e.stopImmediatePropagation(); this._go(this.askGate.to); this.askGate = null;
      } else if (code === "KeyG" && !e.repeat && this.phases.usePad()) {
        e.preventDefault(); e.stopImmediatePropagation();
      } else if (code === "KeyG" && !e.repeat && (this.pathTrial.talk() || this.rematch.talk())) {
        e.preventDefault(); e.stopImmediatePropagation();
      } else if (code === "KeyG" && !e.repeat && this.lesson.tryStart()) {
        e.preventDefault(); e.stopImmediatePropagation();
      } else if (code === "KeyG" && !e.repeat && this.map === city) {
        if (this.map.play?.nearShortcut) { e.stopImmediatePropagation(); this.map.play.openShortcut(this, this.map.play.nearShortcut); }
        else if (this.map.play?.nearSecret) { e.stopImmediatePropagation(); this.map.play.claimSecret(this, this.map.play.nearSecret); }
        else if (this.map.play?.nearSwitch) { e.stopImmediatePropagation(); this.map.play.pullForgeSwitch(this); }
        else if (this.map.play?.nearGrapple && this.save.grapple) { e.stopImmediatePropagation(); this.map.play.tryBridgeGrapple(this); }
      } else if (code === "KeyG" && !e.repeat) {
        if (this.map.play?.tryInteract?.(this)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
        const gate = this.map.gates.find(k => k.hidden && !this._hiddenUnlocked(k) && Math.hypot(k.x - this.game.player.x, k.y - this.game.player.y) < 80);
        if (gate) { e.preventDefault(); e.stopImmediatePropagation(); this.unlockHiddenGate(gate); }
      }
    }, true);
  }

  get active() { return this.game.world === this; }
  isModalOpen() { return !!(this.mapOpen || this.shop?.open || this.dialogue?.open || this.sideQuests?.boardOpen || this.smithy?.open || this.trialGate?.open || this.gear?.card.open || this.guide?.introActive || this.ending?.open); }
  // 菜单、过场和倒地期间仍会收到按键，只有当前界面可以响应。
  get blocksCombatInput() { return this.isModalOpen() || this.down > 0 || !!this.travel || this.lesson.demo.active; }
  get wins() { return this.save.keys.length + this.save.seals.length; }
  get tier() { const p = this.game.player; return this.map.tier(p.x, p.y); }

  start(seed) {
    const g = this.game, map = this._mapOf(this.save.map), lastSaved = this.save.savedAt; // 下面一进城就会存一次，先记下上回是什么时候
    this.mapOpen = false; this.down = 0; this.reviveFlash = 0; this.wakeHint = 4.2; this.talkAt = -1; this.travel = null;
    this.save.loadout = settleLoadout(g, this.save); // 开局选定的角色和兵器，别处换过的也换回来
    g.setWorld(this, map.W, map.H); g.startRun(false, false, "adventure", seed);
    g.difficulty = harder(g.difficulty, this); // 二周目起敌人更强
    this.growth.apply(); // 到目前为止的等级；下面是商店、秘宝这些永久加成
    this.shop.applyOwnedPermanentUpgrades();
    city.play?.applyOwnedSecrets?.(this);
    this.magnetHand.applyOwnedLocks();
    this.moveTree.applyPassives();
    this.gear.applyStats();
    this.phases.applyOwnedBountyRewards();
    this.streetEvents.applyMilestoneBonus();
    this.story.applyRewardPassives();
    this.sideQuests.applyMilestoneBonuses();
    this.smithy.applyPermanentUpgrades();
    this._load(map, map.shrines.find(s => s.id === this.save.shrine) || map.start);
    g.vfx.addRing(g.player.x, g.player.y, 150, "#38f2ff", 6, 0.45);
    this.lesson.begin();
    this.guide.maybeStartIntro();
    this.recap.arrive(lastSaved);
    this.gear.collectGifts(false); // 会出一条提示，排在回来那张卡后面
    this.ending.resume();
  }

  _mapOf(id) { return id === "city" ? city : openRegion(id); }
  // 换一张地图。只留城和当前这张的画面，别的释放掉。
  _load(map, at) {
    const g = this.game, p = g.player;
    this.strikeTargets = map.task?.kind === "strike" ? new StrikeTargets(map) : map === city ? this.wallBreaker.targets : null;
    this.map = map; this.view = map.scene ||= map.view(); this.zone = ""; this.boss = this.entrance = null; this.guide && (this.guide.objective = null); this.hop = null; this.gateLock = true; this.save.map = map.id; if (!this.save.been.includes(map.id)) this.save.been.push(map.id);
    this.entryT = 0; this.card = 0; this.entryName = ""; this.entrySub = ""; this.entryHint = ""; this.entryKeys = new Set();
    if (g.duelIntro?.active) g.duelIntro.hide(); // 换图时上一张图的对决画面不能跟过来
    if (p.inCold) g.ui?.clearToastsInstant?.(); // 「这里很冷」也不能跟到不冷的图上
    if (g.arenaW !== map.W || g.arenaH !== map.H) g.setWorld(this, map.W, map.H);
    this.seen = new Set(map.id === "city" ? this.save.seen : this.save.fog[map.id] || []);
    for (const list of [this.respawns, this.drops, this.strikes, g.bullets, g.hazards, g.mines, g.decoys, g.pickups]) list.length = 0;
    Object.assign(p, { x: at.x, y: at.y, vx: 0, vy: 0, safeX: undefined }); p.invuln = Math.max(p.invuln, 1.2); g.camX = p.x; g.camY = p.y; g.vfx.clearArena();
    this.fight.reset(); this.news.reset(); this.guide.course = null; this.arrivedAt = g.time;
    this.populate();
    this.placeBarrels();
    g.audio.setBossMode(false); this.abyssFall.reset(); this.stealth.reset(); this.items.resetArena(); this.streetEvents.reset(); this.sideQuests.resetRuntimeForCity(); if (map.id === "city") this.magnetHand.resetCityCrates(); map.play?.enter?.(this); this.phases.enterMap(map); this.usage?.onLoad(map.id === "city" ? (map.area(at.x, at.y) || "harbor") : map.id); this._persist();
    g.audio?.setMusicZone?.(map.id === "city" ? (map.area(at.x, at.y) || "harbor") : null);
    g.audio?.cinematic?.leaveTitle?.({ bridge: true, fadeSec: 1.35 });
    const radio = window.__STARBLADE_JUKEBOX__; // 按 N 点过别的歌，就一直放他点的
    if (radio?.trackId && radio.trackId !== "synthwave") { if (!radio.timer) g.audio.startBgm("explore"); } else if (!g.audio?.cinematic?.endingOn) this.score.enter(map.id, map.id === "city" ? map.area(at.x, at.y) || "harbor" : "");
  }
  // 太挤的地方少放几只，一个屏幕里看得过来
  spread(specs) {
    const map = this.map, tally = new Map(), add = key => { const n = tally.get(key) || 0; tally.set(key, n + 1); return n; };
    // 每个区里每种怪先各留一只，少见的先挑位置；不然常见的几种把位置占满，每个区看起来都一样
    const queue = specs.map(spec => ({ spec, turn: add(`${map.area(spec[1], spec[2])}|${spec[0]}`) }));
    for (const spec of specs) add(spec[0]);
    queue.sort((a, b) => a.turn - b.turn || tally.get(a.spec[0]) - tally.get(b.spec[0]));
    return queue.reduce((kept, { spec }) => (kept.filter(o => Math.hypot(o[1] - spec[1], o[2] - spec[2]) < CROWD_RANGE).length < crowdLimit(map.tier(spec[1], spec[2])) ? [...kept, spec] : kept), []);
  }
  // 教学时木人旁边不放油桶，砍木人才不会把它砍炸
  placeBarrels() {
    const map = this.map, learning = map === city && FirstLesson.neededBy(this.save);
    this.game.barrels = map.barrels.map(([x, y], i) => ({ id: `${map.id}-${i}`, x, y, r: 19, hp: 20, maxHp: 20, hitFlash: 0 })).filter(b => !learning || !FirstLesson.isRoom(b));
  }
  // 教学没做完，城里一只怪都没有；教学一做完再放出来，离得近的先不放
  // 街上谁站哪：每个新档不一样，这个档里一直不变
  patrolsOf(map) { return (this._patrols?.map === map ? this._patrols : (this._patrols = { map, list: varyPatrols(map.patrols || [], this.save.worldSeed, (x, y) => map.area?.(x, y) || "", map.id) })).list; }
  get patrols() { return this.patrolsOf(this.map); }
  populate() {
    const g = this.game, p = g.player, map = this.map; g.enemies = [];
    if (FirstLesson.neededBy(this.save) && map === city) return;
    const quiet = this.lesson.taught ? QUIET_START : 0;
    g.enemies = this.spread(this.patrolsOf(map).filter(spec => Math.hypot(spec[1] - p.x, spec[2] - p.y) > quiet && !this.fight.reserves(spec))).map(spec => this._patrol(spec));
    for (const k of map.lords) if (!this._has(k.id) && !this._notYet(k.id)) g.enemies.push(...this._squad(k));
  }
  // 主线还没走到他，他就不在街上
  _notYet(id) { return this.map === city && this.story.isWaiting(id); }
  // 主线走到这个首领了，让他站到自己的地盘上，等玩家走过去
  enterLord(id) {
    const k = this.map === city && city.lords.find(o => o.id === id);
    if (!k || this._has(id) || this.droppedKey(id) || this.game.enemies.some(e => e.key === k)) return;
    const squad = this._squad(k);
    for (const e of squad) this._keepAway(e);
    this.game.enemies.push(...squad);
    this.arrivedAt = this.game.time;
  }
  // 人正好站在他的地盘上时，让他落在几步以外，不在身边凭空冒出来；他会自己走回岗位
  _keepAway(e) {
    const g = this.game, p = g.player, from = (x, y) => Math.hypot(x - e.x, y - e.y);
    if (from(p.x, p.y) >= ENTER_GAP) return;
    const around = Array.from({ length: 24 }, (_, i) => [p.x + Math.cos(i * TAU / 24) * ENTER_GAP, p.y + Math.sin(i * TAU / 24) * ENTER_GAP]);
    const spot = around.filter(([x, y]) => this.map.walkable(x, y, e.r) && this.map.sight(p.x, p.y, x, y)).sort((a, b) => from(...a) - from(...b))[0];
    if (spot) [e.x, e.y] = spot;
    g.vfx.addRing(e.x, e.y, e.r + 40, e.color, 6, 0.4);
  }
  // 首领倒下后还没捡的钥匙
  droppedKey(id) { return this.drops.find(o => o.lord && o.id === id) || null; }
  _has(id) { return this.save.keys.includes(id) || this.save.seals.includes(id); }
  _go(to) { this.travel = { to, t: 0, moved: false }; this.game.audio.playDash(true); }

  // V0086：进入新区域时打出地名、天气与光线，镜头拉远一秒；任意新按键/攻击/冲刺/弹反可跳过，不暂停操作
  _startAreaEntry(zone) {
    const g = this.game, map = this.map, info = map.info(zone) || {};
    this.entryZone = zone;
    this.entryName = info.name || map.name || "";
    this.entrySub = info.en || "";
    this.entryHint = info.hint || "";
    this.atmo = getAtmosphere(map.id, zone);
    this.entryT = this.entryDuration;
    this.card = 3;
    this.entryKeys = new Set(g.keys || []);
  }
  skipAreaEntry() {
    this.entryT = 0;
    this.card = 0;
  }

  // ---------- 引擎接口 ----------
  collide(o, r) {
    if (this.hop && o === this.game.player) return false;
    // Closed one-way iron shortcut gates & unbroken marked walls block passage cleanly while leaving walkable() untouched!
    if (this.map === city && (this.map.play?.isShortcutClosed?.(this, o.x, o.y, r) || this.wallBreaker?.isWallClosed?.(this, o.x, o.y, r))) {
      const blocked = (px, py) => this.map.play?.isShortcutClosed?.(this, px, py, r) || this.wallBreaker?.isWallClosed?.(this, px, py, r);
      if (o.safeX !== undefined) {
        if (!blocked(o.safeX, o.y) && this.map.walkable(o.safeX, o.y, r)) o.x = o.safeX;
        else if (!blocked(o.x, o.safeY) && this.map.walkable(o.x, o.safeY, r)) o.y = o.safeY;
        else { o.x = o.safeX; o.y = o.safeY; }
      }
      return true;
    }
    const rawX = o.x, rawY = o.y;
    const hit = this.map.collide(o, r);
    if (hit && this.abyssFall.checkCollide(o, r, rawX, rawY)) return false;
    return hit;
  }
  solid(x, y) { return this.map.solid(x, y); }
  reach(x, y, a, max) { return this.map.reach(x, y, a, max); }
  sees(e) { return this.view.sees(e.x, e.y, 160) && (this.map.play?.shows?.(this, e) ?? true); }
  street(p) { const a = random() * TAU; return this.map.street(p.x + Math.cos(a) * 420, p.y + Math.sin(a) * 300); }
  hero(ctx, isBloom) {
    if (!this.abyssFall?.drawHeroOverride?.(ctx, isBloom)) drawRonin(ctx, this.game, isBloom);
    if (isBloom) return;
    window.__STARBLADE_WEAPON_TINT__?.drawMeter(ctx);
    if (this.map === city) this._drawResidents(ctx, true);
  }

  // 站在主角南边的人离镜头更近，画在主角前面；北边的画在后面
  _drawResidents(ctx, inFront) {
    if (this.lesson.first) return;
    this.pathTrial.draw(ctx, inFront);
    const { player, time, enemies } = this.game;
    for (const [id, f] of Object.entries(FOLK)) {
      if (f.y > player.y !== inFront || !this.view.sees(f.x, f.y, 110)) continue;
      if (f.isShop || f === FOLK.bladesmith) {
        ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.4 + Math.sin(time * 3) * 0.1;
        ctx.drawImage(glow(f.isShop ? "#ffb347" : "#ff7a2e"), f.x - 86, f.y - 86, 172, 172); ctx.restore();
      }
      // 身边正在打架时变淡，不挡住敌人的动作
      const fight = inFront && enemies.some(e => (e.alert || !e.post) && Math.hypot(e.x - f.x, e.y - f.y) < 130);
      ctx.save(); if (fight) ctx.globalAlpha = 0.35;
      drawFolk(ctx, f, time, id, player.x < f.x ? -1 : 1); // 转身看着你
      ctx.restore();
    }
  }

  // 关掉精简界面时底部有技能栏，提示整体抬到它上面
  _promptLift() {
    if (!(this.game.time - (this.liftAt ?? -1) < 0.5) || this.game.time < this.liftAt) {
      this.liftAt = this.game.time; const bar = document.querySelector(".skill-bar")?.getBoundingClientRect(); this.lift = bar?.height ? Math.round(innerHeight - bar.top) : 0;
      document.documentElement.style.setProperty("--prompt-lift", `${this.lift}px`);
    }
    return this.lift;
  }
  shine(ctx) { this.view.shine(ctx); }

  get place() { return this.map.info(this.zone)?.name || this.map.name; }
  get goal() {
    const s = this.save;
    const pb = this.phases?.activeBountyText;
    if (this.map !== city) { const left = this._tasks(); if (left.length) return `${this.map.task.label} ${this.map.task.at.length - left.length}/${this.map.task.at.length}`; if (this.map.noLord) return "隐藏结局已揭开，可从入口返回"; return this._has(this.map.id) ? (pb || "封印已到手，去别处看看") : `打败${unit(this.map.lords[0].lord).name}`; }
    if (this.story?.isActive) return this.story.goalText;
    if (!s.met) return "去天桥集市找机修师阿洛";
    if (s.keys.length < 4) return `打败首领，拿钥匙 ${s.keys.length}/4`;
    if (s.done) return pb || this.guide.buildObjective().title;
    return s.seals.length < SEALS_NEEDED ? `带回封印 ${s.seals.length}/${SEALS_NEEDED}` : "去裂渊中枢决战";
  }
  // 箭头指向最近的目标
  get target() {
    const p = this.game.player, s = this.save, near = list => list.length ? list.reduce((a, k) => Math.hypot(k.x - p.x, k.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? k : a) : null;
    // V0088：箭头、小地图与大地图统一指向唯一主目标（主线优先）
    const obj = this.guide ? (this.guide.objective || this.guide.buildObjective()) : null;
    if (obj?.destination) return obj.target;
    // 回血掉落仍会画在地上，但不抢主线的金色箭头。
    if (this.drops.length) {
      const loot = near(this.drops.filter(drop => drop.lord));
      if (loot) return loot;
    }
    if (obj) return obj.target || null;
    if (this.map !== city) return near(this._tasks()) || (this.map.noLord ? near(this.map.gates.filter(k => this._open(k))) : this._has(this.map.id) ? near(this.map.gates.filter(k => this._open(k))) : this.map.lords[0]);
    if (this.story?.isActive) return this.story.waypoint;
    if (!s.met) return FOLK.luo;
    if (s.keys.length < 4) return near(this.map.lords.filter(k => !this._has(k.id)));
    return s.done ? null : s.seals.length >= SEALS_NEEDED ? THRONE : near(this.map.gates.filter(k => !this._has(k.to))) || near(this.map.gates);
  }
  // 路线由指引统一计算，不能再从角色当前位置反推一次。
  get waypoint() { return this.target; }
  // 箭头指着的门碰到就进；其他门要按 G，免得打斗中一脚踩出去
  _isGuided(k) { const to = this.guide?.buildObjective().target; return !!to && to.x === k.x && to.y === k.y; }
  _atGate(k) { const p = this.game.player; return !!k && this.map.gates.includes(k) && Math.hypot(k.x - p.x, k.y - p.y) < 60; }
  _tasks() { const t = this.map.task; if (!t) return []; const done = this.save.tasks[this.map.id] || []; return t.at.filter((_, i) => !done.includes(i)); }
  // 主线走到拉总闸那一步才拉得动，免得在旁边打架时一刀把监工提前叫醒
  get switchWorks() { return this.story.current?.id === "switch" || !this.story.isWaiting("forge"); }
  // 总闸能用（还没拉，或拿到火钥匙后可以切停机）、而且离它比离人更近时，G 键归总闸
  switchFirst(npc) {
    const p = this.game.player, d = o => Math.hypot(p.x - o.x, p.y - o.y);
    return this.map === city && this.switchWorks && (!this.save.forgeSwitch || this._has("forge")) && d(FORGE_SWITCH) < 95 && d(FORGE_SWITCH) < d(npc);
  }
  _hiddenUnlocked(k) { return !k.hidden || (this.save.hiddenEntrances || []).includes(k.hiddenId || k.to); }
  _open(k) {
    if (k.hidden) return this._hiddenUnlocked(k);
    return !k.need ? k.to === "city" || this._has(this.map.id) || !!this.map.hidden || this.save.been.includes(k.to) : k.need === "all" ? this.save.keys.length === 4 : this._has(k.need);
  }
  unlockHiddenGate(k) {
    if (!k || !k.hidden) return false;
    const id = k.hiddenId || k.to; const list = this.save.hiddenEntrances ||= [];
    if (list.includes(id)) return false;
    list.push(id); this._persist();
    const g = this.game, dest = MAPS.get(k.to);
    g.audio?.playSynergy?.(); g.vfx?.addRing?.(k.x, k.y, 130, "#f5c451", 6, 0.5);
    g.vfx?.addText?.(k.x, k.y - 50, `发现隐藏入口：${dest?.name || k.to}`, "#f5c451", 22, -40, 1.4);
    g.ui?.showToast?.(`发现隐藏入口：${dest?.name || k.to}`, controlHint(k.clue || "暗门已撬开，再按 G 进入"), "#f5c451");
    return true;
  }

  // 没发现玩家的敌人在这里巡逻，返回 false 表示这一帧不进入战斗思考。
  awake(e, dt) {
    if (this.hop || this.travel || (this.entrance && !e.isBoss)) return false;
    // 同时出手的人数有上限，围上来也留得出看清前摇的空当；越往后上限越高
    if (!e.isBoss && e.state === "idle" && e.stateTimer < 0.08 && this.busy >= Math.min(5, 2 + Math.floor(this.wins / 2))) e.stateTimer = 0.12;
    if (!e.post) return true;
    const p = this.game.player, d = Math.hypot(p.x - e.x, p.y - e.y), far = e.isBoss ? 1150 : 950;
    if (e.disguised && !e.alert) { if (d > (e.ambushRadius || 108) && e.hp >= e.maxHp) return false; e.alert = true; return true; } // 装成星尘的鱼不巡逻，也不会先喊「!」
    if (e.alert) { e.lost = d > far || this._leftLair(e) || (e.isBoss && this.down > 0) ? (e.lost || 0) + dt : 0; if (e.lost > 3) this._calm(e); return true; } // 跟丢时在画面外，直接回岗位并恢复：走回去会被楼挡住，带伤会一直拉警报
    let turn = Math.atan2(p.y - e.y, p.x - e.x) - e.angle; turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    const closeSpot = turn < 1.15 ? 120 : 38;
    const inSmoke = this.items?.inSmoke, sight = e.isBoss ? BOSS_SIGHT : FOE_SIGHT;
    const settled = e.isBoss || this.game.time - this.arrivedAt > ARRIVE; // 刚读档、刚进图、刚站起来的几秒，小怪还没发现你；先动手打他就不算
    const seen = settled && !this.sheltered && !inSmoke && (d < closeSpot || (d < sight && (e.isBoss || turn < 0.95) && this.map.sight(e.x, e.y, p.x, p.y)));
    if (this.down <= 0 && (e.hp < e.maxHp || (e.isBoss ? this._squaresUp(e, seen, dt) : seen))) { this._raise(e); return true; }
    const [tx, ty] = e.post[e.leg], gap = Math.hypot(tx - e.x, ty - e.y); e.vx = e.vy = 0;
    if (gap < 8) { e.idle = (e.idle || 0) + dt; if (e.idle > 1.3) { e.idle = 0; e.leg = 1 - e.leg; } }
    else { const face = Math.atan2(ty - e.y, tx - e.x) - e.angle; e.angle += Math.atan2(Math.sin(face), Math.cos(face)) * Math.min(1, dt * 5); e.x += (tx - e.x) / gap * 58 * dt; e.y += (ty - e.y) / gap * 58 * dt; if (this.map.collide(e, e.r)) e.leg = 1 - e.leg; }
    return false;
  }
  // 首领不会冲到脸上来：玩家走到跟前站定了，或者先动手打他，他才开打
  _squaresUp(e, seen, dt) {
    e.watch = seen && this.game.time - this.arrivedAt > ARRIVE ? (e.watch || 0) + dt : 0;
    return e.watch >= FACE_OFF;
  }
  // 玩家离开首领的地盘，它就不追了；不然会一路跟进集市，没法说话也进不了店
  _leftLair(e) { const p = this.game.player; return !!(e.isLord && e.key) && Math.hypot(p.x - e.key.x, p.y - e.key.y) > LAIR_RANGE; }
  _calm(e) { e.alert = false; e.lost = 0; e.state = "idle"; e.hp = e.maxHp; if (e.isBoss) { resetTechniques(e); e.phase = 1; e.beam = null; e.lift = 0; e.staggerTimer = 0; this.game.bossCapacity = 0; this.game.audio.setBossMode(false); } [e.x, e.y] = e.post[0]; e.safeX = undefined; }

  // 倒下不结算，2 秒内从最近的存档点站起来，拿到的东西都还在，但敌人也都回来了。
  fall() {
    if (this.down > 0 || this.pathTrial.catchFall() || this.rematch.catchFall()) return;
    this.down = FALL_DURATION;
    this.wakeAt = nearestLit(this.map, this.save, this.game.player); // 倒在哪儿，就从最近的、点亮过的那个起来
    this.save.falls++;
    this.mapOpen = false;
    this.shop?.toggle?.(false);
    this.dialogue?.close?.();
    this.sideQuests?.toggleBoard?.(false);
    this.smithy?.toggle?.(false);
    this.trialGate?.toggle?.(false);
    const p = this.game.player; p.hp = 1; p.invuln = 99; p.vx = p.vy = 0; this.hop = null; this.game._clearInputs(); this.game.audio.setSlowMo(true); this.game._syncHud?.();
    this.game.vfx.addRing(p.x, p.y, 130, "#ff6b81", 6, 0.4);
  }

  update(realDt, dt) {
    const g = this.game, p = g.player, map = this.map, near = (o, r) => Math.hypot(p.x - o.x, p.y - o.y) < r;
    if (this.travel) { const t = this.travel; t.t += realDt; if (t.t > 0.35 && !t.moved) { t.moved = true; const next = this._mapOf(t.to), door = next.gates.find(k => k.to === map.id) || next.start; this._load(next, { x: door.x, y: door.y }); } if (t.t > 0.8) this.travel = null; return; }
    this.guide.update(realDt); this.recap.update(realDt); this.gear.card.update(realDt); this.pathTrial.update(); this.rematch.update(dt);
    this.news.update(realDt, this._isQuiet); this.ending.update(realDt); this._entrance(dt); this.lesson.update(dt, realDt);
    if (this.save.clock >= 0 && !this.isModalOpen()) this.save.clock += realDt;
    if (this.down > 0 && (this.down -= realDt) <= 0) this._stand();
    if (this.reviveFlash > 0) this.reviveFlash = Math.max(0, this.reviveFlash - realDt);
    if (this._showControls()) this.wakeHint = Math.max(0, this.wakeHint - realDt * (p.slashSwingTimer > 0 ? 3.2 : 1));
    const zone = map.area(p.x, p.y); if (zone && zone !== this.zone) { this.zone = zone; this._startAreaEntry(zone); }
    this.usage?.tick(realDt);
    if (p.sprinting && !(this.save.tips?.sprint >= TEACH_TIMES)) this.save.tips = { ...this.save.tips, sprint: TEACH_TIMES }; // 跑过一次就算会了
    this.strolled = !p.sprinting && Math.hypot(p.vx, p.vy) > 200 && !this.busyNearby ? (this.strolled || 0) + dt : 0;
    this.atmo = getAtmosphere(map.id, this.zone);
    this.view.fightLevel = this.fighting ? 2 : this.busyNearby ? 1 : 0;
    this.view.update(dt, this.atmo.weather); this.card = Math.max(0, this.card - realDt);
    if (this.entryT > 0) {
      this.entryT = Math.max(0, this.entryT - realDt);
      let newKey = false;
      if (g.keys) for (const k of g.keys) if (!this.entryKeys.has(k)) { newKey = true; break; }
      const acting = p.slashSwingTimer > 0 || p.dashTimer > 0 || p.parryActive > 0;
      const skipping = newKey || g.lmbDown || acting || g.buffers?.slash > 0 || g.buffers?.dash > 0 || g.buffers?.parry > 0;
      if (skipping) this.skipAreaEntry();
    }
    const dangerNow = this.fighting || g.enemies.some(e => (e.alert || !e.post) && Math.hypot(e.x - p.x, e.y - p.y) < 900);
    this.busyNearby = dangerNow;
    const musicDanger = this.fighting || g.enemies.some(e => (e.alert || !e.post) && Math.hypot(e.x - p.x, e.y - p.y) < 560);
    const musicMood = this.boss ? "final" : this.fighting ? "boss" : musicDanger ? "battle" : "explore";
    if (map.id === "city") {
      g.audio?.setMusicZone?.(this.zone || "harbor"); this.score.setZone(this.zone);
      if (!g.audio.cinematic?.endingOn && !this.score.on && !this.score.token && !g.audio.bgmRunning && !window.__STARBLADE_JUKEBOX__?.timer) g.audio?.startBgm?.(musicMood === "final" ? "boss" : musicMood);
    } else g.audio?.setMusicZone?.(null);
    this.score.update(realDt, musicMood);
    // V0075 自适应分层：探索无鼓无低音；遇敌加鼓；连杀（3 连杀或 10 连击）加低音；残血抽高频（统一下一小节线切换）
    const inFight = this.score.steady !== "explore"; // 鼓点和编曲用同一个气氛，不会一个停了一个还在打
    g.audio?.setAdaptiveMusicState?.({
      explore: !inFight,
      combat: inFight,
      streak: dangerNow && ((g.streak || 0) >= 3 || (g.combo || 0) >= 10),
      lowHp: p.hp / Math.max(1, p.maxHp) <= 0.3,
    });
    this.sheltered = near(map.start, 170) || map.shrines.some(s => near(s, 170))
      || (map === city && (near(FOLK.bladesmith, 125) || near(FOLK.shopkeeper, 145) || near(FOLK.luo, 145))); // 出生点、存档点与友善商铺旁，不先动手就不会被发现
    if (this.card > 0 && (p.slashSwingTimer > 0 || this.fighting)) this.card = 0;
    if (this.isModalOpen() && g.duelIntro?.active) g.duelIntro.hide();
    this.busy = g.enemies.reduce((n, e) => n + (!e.isBoss && (e.state === "windup" || e.state === "lunge") ? 1 : 0), 0);
    this._updateZoom(realDt);
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL); for (let y = -3; y <= 3; y++) for (let x = -4; x <= 4; x++) if (x * x * 0.6 + y * y < 10) this.seen.add((cy + y) * 40 + cx + x);
    this._hop(dt);
    if (!this.blocksCombatInput) this.strikeTargets?.update(g, this.save.tasks[map.id]);
    map.play?.update?.(this, dt); this.grapple.update(dt); this.abyssFall.update(dt, this.isModalOpen() ? 0 : realDt); this.wallBreaker.update(dt); this.magnetHand.update(dt); this.stealth.update(dt); this.items.update(dt); this.phases.update(dt); if (!this.lesson.active) { this.streetEvents.update(dt); this.fight.update(dt); this.story.update(); this.sideQuests.update(dt); this.growth.update(realDt); } this._land(dt);

    // 存档点：回满血，但倒下的敌人也会重新站起来（同时重置城市液氮冷却罐）
    for (const s of map.shrines) if (this.lesson.shrineAvailable(s) && near(s, 62) && (this.save.shrine !== s.id || p.hp < p.maxHp) && this.down <= 0) {
      if (!Array.isArray(this.save.visitedShrines)) this.save.visitedShrines = [];
      if (!this.save.visitedShrines.includes(s.id)) this.save.visitedShrines.push(s.id);
      p.hp = p.maxHp; this.save.shrine = s.id; this._persist(); g.audio.playPickup(true); g.vfx.addRing(s.x, s.y, 130, "#5ef2c2", 6, 0.5); g.vfx.addText(s.x, s.y - 40, "已记住这里", "#8effdc", 20, -46, 1);
      this.lesson.onBound(s);
      for (const r of this.respawns) r.wait = 0;
      map.play?.resetCryoTanks?.();
    }
    for (let i = this.drops.length - 1; i >= 0; i--) if (near(this.drops[i], 58)) this._take(this.drops.splice(i, 1)[0]);
    if (map.task && !this.blocksCombatInput) this._work(near);
    this.strikeTargets?.endStep();
    if (map === city && !this.lesson.active) this._town(near, realDt);
    else { this.ambientFolk = null; this.shop.setProximity(false); this.dialogue.setProximity(null); this.trialGate.setProximity(null); }
    if (!map.gates.some(k => near(k, 105))) this.gateLock = false;
    const door = this.down <= 0 && !this.fighting && map.gates.find(k => near(k, 44) && !(k.hidden && !this._hiddenUnlocked(k))); this.askGate = door && this._open(door) && (this.gateLock || !this._isGuided(door)) ? door : null; if (door && !this.askGate) { if (this._open(door)) this._go(door.to); else if (!(this.noteAt > g.time)) { this.noteAt = g.time + 2.5; g.vfx.addText(door.x, door.y - 60, this._why(door), "#ffd9a0", 20, -20, 1.6); } }
    for (let i = this.respawns.length - 1; i >= 0; i--) { const r = this.respawns[i]; if ((r.wait -= dt) <= 0 && Math.hypot(r.spec[1] - p.x, r.spec[2] - p.y) > 800) { this.respawns.splice(i, 1); g.enemies.push(this._patrol(r.spec)); } }
  }
  get fighting() { return this.game.enemies.some(e => e.isBoss && e.alert && e.hp > 0) || !!this.boss; }
  // V0082：探索用标准近镜，进入战斗（首领、警报、近身出招）平滑再推近 7.5%，不遮挡 HUD 与预警
  _updateZoom(realDt) {
    const g = this.game, p = g.player;
    const base = Math.max(1.36, Math.min(2.55, g.viewH / VIEW_UNITS));
    const inCombat = this.fighting || g.enemies.some(e => {
      if (e.hp <= 0) return false;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      return (e.alert && d < 760) || ((e.state === "windup" || e.state === "lunge") && d < 420);
    });
    let pull = 0;
    if (this.entryT > 0) {
      const p = 1 - this.entryT / this.entryDuration;
      pull = p < 0.22 ? p / 0.22 : p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.28);
    }
    const target = base * (inCombat && this.down <= 0 && !this.travel ? 1.075 : 1) * (1 - 0.15 * pull);
    g.camScale += (target - g.camScale) * Math.min(1, realDt * (this.entryT > 0 ? 7.0 : 2.8));
  }
  _why(k) { if (k.hidden && !this._hiddenUnlocked(k)) return controlHint("暗门被锁着，靠近裂缝按 G 撬开"); if (!k.need) return "先打倒这里的首领，拿到封印"; if (k.need === "all") return "四把钥匙齐了才能开"; return `这扇门要${city.lords.find(o => o.id === k.need).name}才能开`; }

  finishLuoTalk() {
    this.talkAt = -1;
    if (this.save.met) return;
    this.save.met = true;
    this._persist();
  }

  _town(near, realDt) {
    const g = this.game, s = this.save, p = g.player, luo = FOLK.luo;
    const bossNear = g.enemies.some(e => e.isBoss && e.alert && e.hp > 0 && near(e, 520));
    // 集市商店与住民互斥靠近检测：打开商店自身时不再触发自闭，只屏蔽其他冲突弹窗提示
    const keeper = FOLK.shopkeeper, wanted = this.story.current?.folk; // 几个人挨着站时，先跟主线要找的那个说话
    this.brawl = bossNear || this.fight.running || g.enemies.some(e => e.alert && e.hp > 0 && near(e, CHAT_RANGE)); // 正打着：住民不搭话、不冒气泡、不弹对话牌。主线要找的那个人照常，不然被追着就交不了差
    const quiet = id => this.brawl && id !== wanted;
    const canBase = this.down <= 0 && !bossNear;
    const otherForShop = this.mapOpen || this.dialogue?.open || this.smithy?.open || this.sideQuests?.boardOpen || this.trialGate?.open;
    const otherForDlg = this.mapOpen || this.shop?.open || this.smithy?.open || this.sideQuests?.boardOpen || this.trialGate?.open;
    const keeperDist = (canBase && !quiet("shopkeeper") && !otherForShop && keeper && near(keeper, 155)) ? (wanted === "shopkeeper" ? 0 : Math.hypot(keeper.x - p.x, keeper.y - p.y)) : Infinity;
    let bestNpcId = null, bestNpcDist = Infinity;
    if (canBase && !otherForDlg) {
      for (const [id, f] of Object.entries(FOLK)) {
        if (id === "shopkeeper" || quiet(id) || !near(f, 130)) continue;
        const d = id === wanted ? 0 : Math.hypot(f.x - p.x, f.y - p.y);
        if (d < bestNpcDist) { bestNpcDist = d; bestNpcId = id; }
      }
    }
    const pickShop = this.shop?.open ? (canBase && !otherForShop) : (keeperDist < Infinity && keeperDist <= bestNpcDist);
    this.shop.setProximity(pickShop);
    this.dialogue.setProximity(!pickShop && !this.shop?.open ? bestNpcId : null);
    const gateNearKind = (canBase && !this.isModalOpen() && !pickShop && !bestNpcId)
      ? (near(TRIAL_GATE_POS, 92) ? "gate" : null)
      : null;
    this.trialGate.setProximity(gateNearKind);
    this._syncFolkPrompt();
    // 住民挨得很近。对话、名牌和路过时的声音都跟随当前的交互对象。
    const speaker = pickShop ? keeper : FOLK[this.dialogue.nearNpcId];
    const canSpeak = canBase && !this.guide.offCourse && !this.isModalOpen() && !this.fighting && !g.duelIntro?.active;
    if (s.met || !near(luo, 360)) this.talkAt = -1;
    if (canSpeak && !s.met && (!speaker || speaker === luo)) {
      if (this.talkAt < 0 && near(luo, 190)) this.talkAt = 0;
      if (this.talkAt >= 0 && (this.talkAt += realDt) >= TALK.length * 3.6) {
        this.finishLuoTalk();
        g.audio.playUpgradePick();
        if (!this.story?.isActive) g.showBanner("新目标", "四把钥匙", controlHint("按 M 看地图，先从哪边开始由你定"));
      }
    }
    this.ambientFolk = canSpeak && !this.brawl && speaker?.line && (speaker !== luo || this.talkAt < 0) ? speaker : null;
    if (s.keys.length === 4 && !s.done && !this.boss && this.down <= 0 && near(THRONE, THRONE.r - 90)) { if (s.seals.length >= SEALS_NEEDED) this._summon(); else if (!(this.noteAt > g.time)) { this.noteAt = g.time + 4; g.vfx.addText(THRONE.x, THRONE.y - 60, `王座还锁着，封印 ${s.seals.length}/${SEALS_NEEDED}`, "#f5c451", 24, -20, 2); } }
  }
  // 首领变阶段时掉一个回血球，撑到那一刻就有机会翻盘
  mercy(e) { const a = random() * TAU, [x, y] = this.map.walkable(e.x + Math.cos(a) * 190, e.y + Math.sin(a) * 190, 20) ? [e.x + Math.cos(a) * 190, e.y + Math.sin(a) * 190] : this.map.street(e.x, e.y); this.drops.push({ x, y, color: "#5ef2c2", heal: 0.35 }); }
  _take(k) {
    if (k.heal) { const p = this.game.player, n = Math.round(p.maxHp * k.heal); p.hp = Math.min(p.maxHp, p.hp + n); this.game.audio.playPickup(true); this.game.vfx.addText(p.x, p.y - 34, `+${n}`, "#5ef2c2", 26, -44, 0.9); return; }
    const g = this.game, s = this.save, p = g.player, isKey = this.map === city; (isKey ? s.keys : s.seals).push(k.id);
    if (!isKey) this.gear.collectShield(true);
    if (isKey && k.id === "forge") s.grapple = true;
    this._persist(); if (isKey && s.keys.length === 4) this.gear.collectUniques(false); // 隐藏地图早就走通的，这时候补上
    this.tookAt = g.time; p.hp = Math.min(p.maxHp, p.hp + 40); g.audio.playSynergy(); g.vfx.addRing(k.x, k.y, 240, k.color, 9, 0.6);
    const keySub = k.id === "forge"
      ? "还有一副抓钩：准星对着灯柱按鼠标中键，就能荡过去"
      : s.keys.length < 4 ? `还差 ${4 - s.keys.length} 把，四把齐了就能出城` : "四把齐了，可以出城了";
    g.showBanner(isKey ? `钥匙 ${s.keys.length} / 4` : `封印 ${s.seals.length} / ${SEALS_NEEDED}`, k.name, isKey ? keySub : s.seals.length === SEALS_NEEDED ? "够了，王座的门开了" : `还差 ${SEALS_NEEDED - s.seals.length} 道，王座的门才会开`);
  }

  // ---------- 目标：捡东西、砍机关、决斗 ----------
  _work(near) {
    const g = this.game, t = this.map.task, done = this.save.tasks[this.map.id] ||= []; if (done.length >= t.at.length) return;
    t.at.forEach((o, i) => {
      if (done.includes(i)) return; const guards = g.enemies.some(e => e.squad === `${this.map.id}:${i}`);
      const hit = t.kind === "strike"
        ? this.strikeTargets.hits.has(o) || (near(o, 150) && g.player.slashSwingTimer > 0)
        : t.kind === "duel" ? o.called && !guards : near(o, 60) && !guards;
      if (t.kind === "duel" && !o.called && near(o, 330) && this.down <= 0) { o.called = true; for (const [type, dx, dy, elite] of o.squad) { const e = this._post(type, o.x + dx, o.y + dy, o.x + dx, o.y + dy, elite); e.squad = `${this.map.id}:${i}`; g.enemies.push(e); this._raise(e); } g.showBanner("", o.name, "一对一"); const duelId = (TEMPLE_DUELS[i] || TEMPLE_DUELS[0]).id; g.duelIntro?.showFor("temple", duelId, { name: o.name, venue: "古寺竹林 · 一对一" }); return; }
      if (!hit) { if (guards && near(o, 60) && !(this.noteAt > g.time)) { this.noteAt = g.time + 2.5; g.vfx.addText(o.x, o.y - 50, "先打败看守", "#ffd9a0", 20, -20, 1.4); } return; }
      done.push(i); this._persist(); g.audio.playPickup(true); g.vfx.addRing(o.x, o.y, 200, "#f5c451", 7, 0.5); g.vfx.addText(o.x, o.y - 46, `${t.label} ${done.length}/${t.at.length}`, "#f5c451", 24, -36, 1.4);
      if (done.length === t.at.length) {
        if (this.map.lords[0]) g.showBanner("", unit(this.map.lords[0].lord).name, "首领现身了，跟着箭头走");
        else { this.gear.collectUniques(true); g.showBanner("隐藏区域", this.map.name, "三处机关全部完成 · 隐藏结局已揭开"); g.audio?.playSynergy?.(); this._persist(); }
      }
    });
    if (done.length === t.at.length && this.map.lords[0] && !this._has(this.map.id) && !g.enemies.some(e => e.isBoss)) g.enemies.push(...this._squad(this.map.lords[0]));
  }

  // ---------- 跳板：从一块地飞到另一块 ----------
  _hop(dt) {
    const g = this.game, p = g.player, pads = this.map.pads; if (!this.hop && !pads) return;
    if (this.hop) { const h = this.hop; h.t = Math.min(1, h.t + dt / h.time); const k = h.t; p.x = h.x + (h.to.x - h.x) * k; p.y = h.y + (h.to.y - h.y) * k; p.vx = p.vy = 0; p.invuln = Math.max(p.invuln, 0.25); this.lift = Math.sin(k * Math.PI); if (k >= 1) { this.hop = null; this.lift = 0; p.safeX = undefined; this.arrivedAt = g.time; g.vfx.addRing(p.x, p.y, 90, "#ffffff", 5, 0.3); g.vfx.addShake(5); } return; }
    if (this.down > 0) return; const pad = pads.find(o => Math.hypot(p.x - o.x, p.y - o.y) < 40); if (!pad) return;
    this.hop = { x: p.x, y: p.y, to: pad.to, t: 0, time: 0.35 + Math.hypot(pad.to.x - p.x, pad.to.y - p.y) / 1500 }; g.audio.playDash(true); g.vfx.addRing(p.x, p.y, 110, "#bff7ff", 5, 0.3);
  }

  // ---------- 落点预警：先画圈，时间到才伤人 ----------
  strike(x, y, r, delay, damage, color, friendlyFire = false) { if (this.strikes.length < 90) this.strikes.push({ x, y, r, delay, left: delay, damage, color, friendlyFire }); }
  _land(dt) {
    if (this.boss && this.echoes?.length && this.boss.hp < this.boss.maxHp * this.echoes.length * 0.3) { const type = this.echoes.shift(); this.call(this.boss, type, type === "duelist" ? 2 : 1); this.game.audio.playBossRoar(); this.game.showBanner("", type === "duelist" ? "守门剑客" : unit(type).name, "它叫来了帮手"); }
    const g = this.game, p = g.player; for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; if (!s || (s.left -= dt) > 0) continue; this.strikes.splice(i, 1); g.events.emit("strike:land", s);
      g.vfx.addRing(s.x, s.y, s.r, s.color, 8, 0.32); g.vfx.spawnSparks(s.x, s.y, 14, s.color); if (this.view.sees(s.x, s.y, 200)) { g.vfx.addShake(5); g.audio.playWallSlam(); }
      if (!this.hop && Math.hypot(p.x - s.x, p.y - s.y) < s.r + p.r * 0.5) g.damagePlayer(s.damage, s.x, s.y); if (s.friendlyFire) for (const e of g.enemies.slice()) if (!e.isBoss && Math.hypot(e.x - s.x, e.y - s.y) < s.r + e.r) g.damageEnemy(e, 60, false, 0, 0); }
  }

  // ---------- 敌人 ----------
  // 首领随推进微调保持手感张力；街头巡逻怪严格锁定区域难度，成长后回访老区域能明显感受实力压制！
  get might() { return (1 + this.wins * 0.06) * (this.game.difficulty.hpMult || 1); }
  _post(type, x, y, x2, y2, elite) {
    const isLord = !!unit(type).isLord;
    const t = this.map.tier(x, y);
    const diffHp = this.game.difficulty.hpMult || 1;
    const diffSpd = this.game.difficulty.speedMult || 1;
    const scale = isLord ? t * this.might * TOUGH.lord : t * t * diffHp * TOUGH.foe;
    const speedMult = isLord ? diffSpd * (1 + this.wins * 0.012) : diffSpd * (0.94 + t * 0.11);
    const e = createEnemy(type, x, y, scale, { elite, speedMult, warm: !isColdSpot(this.map, x, y) });
    if (!isLord) { [[x, y], [x2, y2]] = offShrine(this.map, [x, y], [x2, y2]); Object.assign(e, { x, y }); } // 存档点旁边不站岗
    e.post = [[x, y], [x2, y2]]; e.leg = 1; e.angle = Math.atan2(y2 - y, x2 - x); return e;
  }
  _patrol(spec) { const e = this._post(...spec.slice(0, 5), !ROOTED.has(spec[0]) && (spec[5] || (this.wins > 0 && random() < 0.06 + this.wins * 0.02))); e.spec = spec; return e; }
  _squad(k) {
    if (this.map.task && this._tasks().length) return []; const at = ([type, dx, dy, elite]) => { const [x, y] = this.map.walkable(k.x + dx, k.y + dy, 24) ? [k.x + dx, k.y + dy] : this.map.street(k.x + dx, k.y + dy), e = this._post(type, x, y, x + 40, y, elite); e.squad = k.id; return e; };
    const lord = at([k.lord, 0, 0]); lord.hp = lord.maxHp = Math.round(lord.maxHp * this.story.lordHp(k.id)); lord.post[1] = lord.post[0]; lord.key = k; lord.angle = Math.PI / 2; return [lord, ...k.squad.map(at)];
  }
  _raise(e) {
    const g = this.game; g.audio.playWarning(); if (e.isLord) clearLair(this, e);
    for (const o of g.enemies) if (o.post && !o.alert && !o.disguised && (o === e || (e.squad && o.squad === e.squad && !o.isLord) || (!o.isBoss && Math.hypot(o.x - e.x, o.y - e.y) < 260))) {
      o.alert = true; o.state = "idle"; o.stateTimer = o.isBoss ? 1.1 : 0.35 + random() * 0.5; g.vfx.addText(o.x, o.y - o.r - 18, "!", "#ff5a48", 32, -34, 0.7);
      if (o.isLord) { this._holdForIntro(o, o.type); const u = unit(o.type); g.bossCapacity = 0; g.currentBossName = u.name; g.audio.setBossMode(true); g.audio.playBossRoar(); g.vfx.addShake(16); g.showBanner("", u.name, u.title); }
    }
    this.stealth.onEnemyAlert(e);
  }
  _holdForIntro(boss, id) {
    if (!this.game.duelIntro || this.game.duelIntro.hasMet(id)) return;
    boss.stateTimer = INTRO_HOLD;
    this.entrance = { boss, left: INTRO_HOLD, shown: false };
  }
  _entrance(dt) {
    const o = this.entrance; if (!o) return;
    this.game.player.invuln = Math.max(this.game.player.invuln, AFTER_INTRO + 0.05); // 画面挡着，机关和飞过来的子弹也不算
    const showing = this.game.duelIntro.active; o.left -= dt; o.shown ||= showing;
    if (o.left > 0 && (showing || !o.shown)) return;
    if (o.boss.state === "idle") o.boss.stateTimer = Math.min(o.boss.stateTimer, AFTER_INTRO);
    this.entrance = null;
  }
  // 首领叫来的手下不掉东西，首领倒下时一起散掉
  call(lord, type, n) {
    const g = this.game; for (let i = 0; i < n; i++) { const a = i / n * TAU + g.time, [x, y] = this.map.walkable(lord.x + Math.cos(a) * 150, lord.y + Math.sin(a) * 150, 24) ? [lord.x + Math.cos(a) * 150, lord.y + Math.sin(a) * 150] : this.map.street(lord.x, lord.y), e = createEnemy(type, x, y, this.map.tier(x, y) * this.might * (unit(type).isLord ? 1.6 : 1), { speedMult: this.game.difficulty.speedMult || 1 }); e.caller = lord.id; e.stateTimer = 0.9; g.enemies.push(e); g.vfx.addRing(x, y, 70, e.color, 4, 0.4); }
  }
  _guard(d) {
    const e = d.enemy, u = unit(e.type);
    if (this.stealth.tryBackstabHit(d)) return;
    if (e.post && !e.alert && !e.isBoss) d.damage *= 2.2; // 背后偷袭
    if (u.block?.(e, this.game)) { d.damage *= 0.12; if (!(e.blockAt > this.game.time)) { e.blockAt = this.game.time + 0.35; this.game.vfx.addText(e.x, e.y - e.r - 14, "挡住了，绕后或看破", "#cfe6ff", 16, -30, 0.7); } }
  }
  _onKill(e) {
    if (!e) return; const g = this.game;
    if (e.spec) this.respawns.push({ spec: e.spec, wait: 150 });
    if (e !== this.boss && !this.lesson.active) this.growth.gain(e);
    for (const o of unit(e.type).death?.(e, g, createEnemy) || []) g.enemies.push(o);
    if (e.isLord && e.key) { g.enemies = g.enemies.filter(o => o.caller !== e.id); this.strikes.length = 0; for (const b of g.bullets) if (!b.friendly) b.life = 0; /* 引擎可能正在遍历子弹，不能换掉数组 */ g.audio.setBossMode(false); this.score.calmDown(); /* 首领一倒音乐就收，不再接着打五秒 */ const [x, y] = this.map.walkable(e.x, e.y, 30) ? [e.x, e.y] : this.map.street(e.x, e.y); this.drops = [...this.drops.filter(o => o.lord), { ...e.key, x, y }]; /* 前一个首领的钥匙还没捡就留着：清掉的话它不会再出现，主线就卡死了 */ }
    if (e === this.boss) { this.boss = null; g.enemies = g.enemies.filter(o => o.caller !== e.id); this.save.done = true; g.audio.setBossMode(false); g.showBanner("裂渊城", "安静下来了", "星渊巨像倒下了"); this.ending.begin(); }
  }
  _summon() {
    const g = this.game, b = this.boss = createEnemy("boss", THRONE.x, THRONE.y - 150, TOUGH.final * this.might); g.enemies.push(b); g.bossCapacity = 0; g.currentBossName = "星渊巨像"; this._holdForIntro(b, "astra"); this.echoes = ["duelist", "lord_mirror"];
    this.score.prepareFinal(); g.audio.setBossMode(true); g.audio.playBossRoar(); g.vfx.addShake(24); g.vfx.addRing(THRONE.x, THRONE.y, 330, "#f5c451", 12, 0.8); g.showBanner("王座之门已开", "星渊巨像", "它会叫来你打败过的东西");
  }
  _stand() {
    const g = this.game, p = g.player, map = this.map, at = this.wakeAt || map.start; this.down = 0; if (this.wakeAt) this.save.shrine = this.wakeAt.id; this.wakeAt = undefined; this.reviveFlash = 0.65;
    g.hitstop = 0; g.slowMoTimer = 0;
    g.enemies = g.enemies.filter(e => e.post && !(e.squad && map.task?.kind === "duel" && !e.isBoss)); if (map.task?.kind === "duel") for (const o of map.task.at) o.called = false;
    this.boss = this.entrance = null; this.arrivedAt = g.time; g.bullets.length = g.hazards.length = this.strikes.length = 0; g.audio.setBossMode(false); this.score.calmDown(); g.audio.setSlowMo(false); for (const e of g.enemies) this._calm(e);
    for (const r of this.respawns.splice(0)) g.enemies.push(this._patrol(r.spec));
    Object.assign(p, { x: at.x, y: at.y, vx: 0, vy: 0, hp: p.maxHp, invuln: 2, safeX: undefined }); g.camX = p.x; g.camY = p.y; g.audio.playPickup(true);
    g.vfx.addRing(p.x, p.y, 200, "#5ef2c2", 8, 0.55);
    g.vfx.addRing(p.x, p.y, 110, "#ffffff", 4, 0.35);
    g.vfx.addText(p.x, p.y - 44, `已从「${at.label || "起点"}」站起`, "#8effdc", 19, -38, 1.0);
  }
  abandon() { this._write = () => {}; } // 换存档、从头开始之前调用，别把旧进度又写回去
  // 花星尘换东西是一笔：两份存档都写进去才算数，不然钱和东西都退回原样。change 只改 save，效果等成功了再加
  buy(cost, change) {
    const { meta, ui } = this.game, had = meta.data.shards, before = structuredClone(this.save);
    if (had < cost) return false;
    if (this._settle(-cost, change)) return true;
    meta.data.shards = had;
    for (const key of Object.keys(this.save)) if (!(key in before)) delete this.save[key];
    Object.assign(this.save, before);
    ui.syncMeta?.(meta);
    ui.showToast?.("没有买成", "存档没有写进去，星尘没有扣。浏览器可能没有空间了，先从工坊导出一份进度", "#ff6b81");
    return false;
  }
  // 领奖励也是一笔。写不进去时先记在这一局里，存档里两边都没动，下次还能再领
  earn(shards, change = () => {}) { return this._settle(shards, change) || this._warnUnsaved(); }
  _settle(shards, change) {
    const { meta, ui } = this.game;
    let changed = false;
    const apply = () => { if (changed) return; changed = true; meta.data.shards = (meta.data.shards || 0) + shards; change(this.save); };
    const ok = writeTogether(() => { apply(); if (!meta.save()) throw Error("星尘没有写进去"); this._write(); });
    apply(); // 连第一步都没走到时，奖励也要到手
    if (!ok) unifiedSave.reload();
    this.unsettled = !ok; // 有一笔只记在这一局里：下次存档要两份一起写
    ui.syncMeta?.(meta);
    return ok;
  }
  _warnUnsaved() {
    if (!(this.warnedAt > this.game.time - UNSAVED_REMINDER)) { this.warnedAt = this.game.time; this.game.ui.showToast?.("进度没有存进去", "浏览器可能没有空间了。先从工坊导出一份进度，再关掉游戏", "#ff6b81"); }
    return false;
  }
  _persist() { if (this.unsettled) return this.earn(0); try { this._write(); return true; } catch (error) { console.warn("主线进度没有写进去", error); return this._warnUnsaved(); } }
  _write() { const s = this.save; if (this.map === city) s.seen = [...this.seen]; else s.fog[this.map.id] = [...this.seen];
    s.chronicle = keepChronicle(s); s.savedAt = Date.now(); const raw = JSON.stringify(s);
    for (;;) { try { localStorage.setItem(SAVE_KEY, raw); break; } catch (error) { if (!dropOldest()) throw error; } } // 空间不够时，先让出最旧的自动备份
    keepCopy(raw, { who: heroIdentity(this.game).name });
  }

  // ---------- 画面 ----------
  below(ctx) {
    const g = this.game, t = g.time, v = this.view, map = this.map; v.look(g.camX, g.camY, g.viewW / g.camScale, g.viewH / g.camScale); v.below(ctx, t); this.abyssFall.drawBelow(ctx, t);
    if (!this.lesson.first) { map.play?.below?.(this, ctx, t); this.grapple.drawBelow(ctx, t); this.wallBreaker.drawBelow(ctx, t); this.magnetHand.drawBelow(ctx, t); this.stealth.drawBelow(ctx, t); this.items.drawBelow(ctx, t); this.phases.drawBelow(ctx, t); this.streetEvents.drawBelow(ctx, t); } if (!this.lesson.active) { this.guide.drawBelow(ctx, t); this.sideQuests.drawBelow(ctx, t); } this.lesson.drawBelow(ctx, t);
    if (!this.lesson.first) for (const k of map.gates) if (v.sees(k.x, k.y, 120)) this._drawGate(ctx, k, t);
    for (const s of map.shrines) if (this.lesson.shrineAvailable(s) && v.sees(s.x, s.y, 90)) this._drawShrine(ctx, s, t);
    for (const o of map.pads || []) if (v.sees(o.x, o.y, 60)) this._drawPad(ctx, o, t);
    this._drawTasks(ctx, t, false);
    for (const s of this.strikes) { if (!v.sees(s.x, s.y, s.r)) continue; const k = 1 - s.left / s.delay; ctx.save(); /* 预警不跟地图颜色走，永远是红底白边，哪张图上都看得清 */ ctx.fillStyle = `rgba(255,40,50,${0.16 + k * 0.14})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(255,40,50,0.34)"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * k, 0, TAU); ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = "rgba(120,0,12,0.75)"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = k > 0.75 ? "#ffffff" : "#ffd9d9"; ctx.stroke(); drawShapeCue(ctx, s.x, s.y, Math.min(18, Math.max(10, s.r * 0.26)), "danger", "#ff5b6e", 1.8); ctx.restore(); }
    for (const k of this.drops) drawDrop(ctx, k, t);
    if (map === city) {
      if (!this.lesson.first) this.trialGate.drawCityLandmarks(ctx, t);
    }
    for (const e of g.enemies) {
      if (!this.sees(e)) continue; ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.3; const s = e.r * 2.8; ctx.drawImage(glow(e.color), e.x - s, e.y - s, s * 2, s * 2);
      if (e.post && !e.alert && !e.isBoss && !e.disguised && !e.stationary) {
        const dp = Math.hypot(e.x - g.player.x, e.y - g.player.y);
        if (dp < 540) {
          const fade = dp > 360 ? Math.max(0.2, 1 - (dp - 360) / 180) : 1;
          const coneR = 205;
          ctx.globalAlpha = 1;
          ctx.fillStyle = `rgba(255,70,92,${(0.042 * fade).toFixed(3)})`;
          ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, coneR, e.angle - 0.44, e.angle + 0.44); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = `rgba(255,112,126,${(0.14 * fade).toFixed(3)})`; ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.angle - 0.44) * coneR, e.y + Math.sin(e.angle - 0.44) * coneR);
          ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.angle + 0.44) * coneR, e.y + Math.sin(e.angle + 0.44) * coneR);
          ctx.stroke();
        }
      }
      ctx.restore(); const u = unit(e.type); if (u.telegraph && (!e.post || e.alert)) u.telegraph(ctx, e); else if (u.draw && e.state === "windup") this._drawWindup(ctx, e, u);
    }
  }
  // 人物之前先画的一批：有人站在前面的楼、主角北边的居民。返回被这些楼挡住的敌人，由 _render 更早画
  coveredEnemies() { const g = this.game; return this.view.plan(g.time, g.player, g.enemies.filter(e => this.sees(e)), this.map === city ? Object.values(FOLK) : []); }
  behind(ctx) { this.view.behind(ctx, this.game.time); if (!this.lesson.first) this.map.play?.behind?.(this, ctx, this.game.time); if (this.map === city) this._drawResidents(ctx, false); }
  above(ctx) {
    this.lesson.drawAbove(ctx);
    if (this.strolled > STROLL_HINT) this.game.prompts.offer({ kind: "status", text: "按住 Shift 加速跑", x: this.game.player.x, y: this.game.player.y - 84, teach: "sprint" });
    this.view.above(ctx, this.game.time);
    this.pathTrial.offerPrompt(); this.rematch.offerPrompt();
    if (this.lesson.first) return; // 教学时不画机关、名牌这些还用不到的东西
    this.map.play?.above?.(this, ctx, this.game.time);
    this.grapple.drawAbove(ctx, this.game.time);
    this.abyssFall.drawAbove(ctx, this.game.time);
    this.wallBreaker.drawAbove(ctx, this.game.time);
    this.magnetHand.drawAbove(ctx, this.game.time);
    this.stealth.drawAbove(ctx, this.game.time);
    this.items.drawAbove(ctx, this.game.time);
    this._drawTasks(ctx, this.game.time, true);
    this.streetEvents.drawAbove(ctx);
    this.sideQuests.drawAbove(ctx);
    if (this.map === city) {
      this.trialGate.drawCityLabels(ctx);
      if (this.blocksCombatInput || this.fighting || this.game.duelIntro?.active) return;
      const goal = this.guide.objective?.target;
      for (const f of Object.values(FOLK)) {
        if (!this.view.sees(f.x, f.y, 85)) continue;
        const main = goal?.x === f.x && goal.y === f.y;
        const near = Math.hypot(f.x - this.game.player.x, f.y - this.game.player.y) < 330;
        // 交谈气泡始终与敌人的红色血条形状不同。近处才写名字，避开主角与主线菱形。
        if (this.brawl) continue;
        if (main || (!near && !isReady(this.game, "quests"))) continue; // 主线要找的人头上有金色的名字；别人等能接委托了，远处才冒气泡
        const y = f.y - 60;
        if (Math.abs(f.x - this.game.player.x) < 54 && Math.abs(y - this.game.player.y + 6) < 50) continue;
        ctx.save(); ctx.translate(f.x, y);
        ctx.fillStyle = "#69f6d0"; ctx.strokeStyle = "#060917"; ctx.lineWidth = 2.4;
        ctx.lineJoin = "round"; ctx.beginPath();
        ctx.moveTo(-11, -8); ctx.lineTo(11, -8); ctx.lineTo(11, 6); ctx.lineTo(2, 6);
        ctx.lineTo(-4, 11); ctx.lineTo(-4, 6); ctx.lineTo(-11, 6); ctx.closePath();
        ctx.stroke(); ctx.fill();
        ctx.fillStyle = "#07182a";
        for (let x = -6; x <= 4; x += 5) ctx.fillRect(x, -2, 2.5, 2.5);
        if (near && !this.fight.running) {
          const text = `${f.name} · ${f.role}`;
          ctx.font = `800 13px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
          ctx.lineWidth = 4; ctx.strokeText(text, 0, -12);
          ctx.fillStyle = "#adffe8"; ctx.fillText(text, 0, -12);
        }
        ctx.restore();
      }
    }
  }

  // 新怪物出手前，地上画出它要打的方向或范围
  _drawWindup(ctx, e, u) {
    ctx.save(); ctx.strokeStyle = rgba(e.color, 0.8); ctx.fillStyle = rgba(e.color, 0.16); ctx.lineWidth = 3; ctx.beginPath();
    if (u.ring) { ctx.arc(e.x, e.y, u.ring, 0, TAU); ctx.fill(); } else { ctx.setLineDash([12, 9]); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.windupAngle) * 190, e.y + Math.sin(e.windupAngle) * 190); } ctx.stroke(); ctx.restore();
    const mx = u.ring ? e.x : e.x + Math.cos(e.windupAngle) * 120, my = u.ring ? e.y : e.y + Math.sin(e.windupAngle) * 120;
    drawShapeCue(ctx, mx, my, 12, e.type === "duelist" ? "parry" : "danger", e.type === "duelist" ? "#f5c451" : "#ff5b6e", 1.8);
  }
  _drawGate(ctx, k, t) {
    if (k.hidden && !this._hiddenUnlocked(k)) {
      const p = this.game.player, d = Math.hypot(k.x - p.x, k.y - p.y); if (d > 320) return;
      ctx.save(); ctx.translate(k.x, k.y);
      const a = Math.max(0, Math.min(1, 1 - d / 320));
      ctx.strokeStyle = `rgba(220,200,150,${0.35 + a * 0.45})`; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-18, -22); ctx.lineTo(-4, -8); ctx.lineTo(-12, 6); ctx.lineTo(4, 18); ctx.lineTo(14, 26); ctx.moveTo(4, -24); ctx.lineTo(10, -6); ctx.lineTo(2, 4); ctx.stroke();
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.25 + a * 0.35; ctx.drawImage(glow("#f5c451"), -70, -70, 140, 140); ctx.restore();
      if (d < 170) {
        ctx.save(); ctx.textAlign = "center"; ctx.font = `800 16px ${FONT}`; ctx.lineWidth = 4.5; ctx.strokeStyle = "rgba(4,6,14,0.85)";
        const text = controlHint(`${k.clue || "暗门裂缝"} · 按 G 撬开`); ctx.fillStyle = "#ffe0a0"; this.game.vfx.drawName(ctx, text, k.x, k.y - 46, ctx.fillStyle); ctx.restore();
      }
      return;
    }
    const open = this._open(k), dest = MAPS.get(k.to);
    const color = open ? dest.tint || "#f5c451" : "#8a93a8";
    ctx.save();
    ctx.translate(k.x, k.y);
    const talked = isReady(this.game, "gates"); // 主线叫你出城之前，它只是一扇暗着的铁门；走到跟前才写能不能进
    if (!talked) ctx.globalAlpha *= 0.5;
    gate(ctx, open && talked, talked ? color : "#5a6478", t);
    ctx.restore();
    if (!talked && k !== this.askGate) return;
    const risky = open && isRiskyGate(this.map.id, k.to, this.save.seals);
    const suffix = !open ? "（锁着）" : k === this.askGate ? controlHint(" · 按 G 进入") : risky ? "（很难）" : "";
    nameplate(ctx, this.game, dest.name + suffix, k.x, k.y + 51,
      !open ? "#ffb391" : risky ? "#ffcd70" : "#e3faff", k.y + 67);
  }
  _drawPad(ctx, o, t) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(Math.atan2(o.to.y - o.y, o.to.x - o.x));
    launchPad(ctx, t);
    ctx.restore();
  }
  // 任务物件按前后分两次画，挡住主角时变淡；打勾的铁板贴在地上，永远在脚下
  _drawTasks(ctx, t, inFront) {
    const { map, view } = this, p = this.game.player, finished = this.save.tasks[map.id] || [];
    map.task?.at.forEach((o, i) => {
      const done = finished.includes(i), flat = done && !taskStays(map.id), lamp = map.play?.state?.lamps?.[i]; // 引魂灯会灭，灭了灯桥也没了
      if (!view.sees(o.x, o.y, 100) || (!flat && o.y + 20 > p.y) !== inFront) return;
      ctx.save();
      if (inFront && Math.abs(o.x - p.x) < 52 && o.y - p.y < 104) ctx.globalAlpha *= HIDING_ALPHA;
      this._drawTask(ctx, o, done, t, lamp ? lamp.lit > 0 : done);
      ctx.restore();
    });
  }
  _drawTask(ctx, o, done, t, on = done) {
    ctx.save();
    ctx.translate(o.x, o.y);
    done && !taskStays(this.map.id) ? taskPlate(ctx, true) : drawTaskDevice(ctx, this.map.id, t, on);
    ctx.restore();
  }
  _drawShrine(ctx, s, t) {
    ctx.save();
    ctx.translate(s.x, s.y);
    checkpoint(ctx, this.save.shrine === s.id, t);
    ctx.restore();
  }

  _streetLine(ctx, w, h, f, text, full) {
    const scale = Math.max(1, h / 900);
    ctx.save();
    ctx.scale(scale, scale);
    drawSubtitle(ctx, { x: w / 2 / scale, y: (h - this._promptLift()) / scale - 142, width: Math.min(860, w / scale - 72), name: f.name, text, full, accent: f.hat || "#5ef2c2" });
    ctx.restore();
  }

  _showControls() {
    return this.wakeHint > 0 && !this.save.lesson && this.map === city && !this.guide.introActive &&
      !this.game.duelIntro?.active && !this.fighting && this.talkAt < 0 &&
      !this.ambientFolk && !this.isModalOpen() && this.down <= 0 && voiceOf(this) === ""; // 在屏幕最底下，和提示牌不挤：不用等牌子收，旁边的练习桩会一直亮着
  }

  // 谁都没在说话，顶上也没有横幅：可以介绍新东西
  get _isQuiet() { return ["", "news"].includes(voiceOf(this)) && !!document.getElementById("stage-banner")?.classList.contains("hidden"); }
  // 轮到这一处说话了吗。暂停页打开时谁都不说
  _talks(voice) { return this.game.mode === "playing" && this.game.prompts.lets(voice, this); }
  // [G] 牌子和居民的话一起出、一起收
  _syncFolkPrompt() { const talks = this._talks("folk"); document.body.classList.toggle("folk-wait", !talks); return talks; }
  // 走进新地方那几秒的地名横幅，轮不轮得到它另说
  get zoneCardUp() {
    return this.card > 0 && !!this.map.info(this.zone) && !this.lesson.active && !this.game.duelIntro?.active && !this.fighting && !this.isModalOpen() && !this.guide.introActive;
  }

  screen(ctx, w, h) {
    const g = this.game, t = g.time, map = this.map; ctx.save(); ctx.textBaseline = "middle"; drawTimeOfDay(ctx, w, h, this.atmo?.time || "night"); this.phases.drawScreenAtmosphere(ctx, w, h, t);
    if (this.gear.card.open) { ctx.restore(); return; }
    map.play?.screen?.(this, ctx, w, h);
    if (g.finale.active) { ctx.restore(); return; } // 斩杀首领时只留画面，不画界面
    if (this.lesson.active) this.lesson.drawScreen(ctx, w, h);
    if (!this.mapOpen && !g.duelIntro?.active && !this.guide.introActive && !this.lesson.active) {
      // The compact HUD has no skill bar. Leave the first waypoint visible at 720p.
      const minimal = settingsStore.data.minimalHud !== false;
      const mw = Math.min(230, w * 0.18), s = mw / map.W, x = w - mw - 22;
      const y = h - map.H * s - (minimal ? 28 : 132);
      ctx.fillStyle = "rgba(6,10,20,0.5)"; ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x - 7, y - 7, mw + 14, map.H * s + 14, 10); ctx.fill(); ctx.stroke();
      this._chart(ctx, x, y, s, false);
      if (!minimal && isReady(g, "threat")) drawZoneThreatBadge(this, ctx, w, h);
      this.streetEvents.drawScreen(ctx, w, h);
      this.guide.drawScreen(ctx, w, h);
      this.sideQuests.drawScreen(ctx);
    }
    if (!this.guide.introActive && !g.duelIntro?.active && this._talks("recap")) this.recap.draw(ctx, w, h);
    if (this._talks("news")) this.news.draw(ctx, w, h);
    const z = map.info(this.zone); if (this._talks("zone")) {
      const a = Math.max(0, Math.min(1, Math.min(this.card, 3 - this.card) * 2));
      const zt = getZoneThreat(this, this.zone, this.tier), dom = getDominanceState(getPlayerPowerRank(this), zt.rank), ph = this.phases.phase;
      drawZoneBanner(ctx, w, h, { name: z.name, note: isReady(g, "threat") ? dom.text : "", tone: ph.id === "first" ? dom.color : ph.color, hint: controlHint(this.entryHint) }, a, this.guide.below(h * 0.1));
    }
    if (this._syncFolkPrompt() && !this.guide.offCourse && !this.fighting && !g.duelIntro?.active && !this.isModalOpen() && this.down <= 0) {
      if (this.talkAt >= 0 && !this.ambientFolk) {
        const i = Math.min(TALK.length - 1, Math.floor(this.talkAt / 3.6));
        const n = Math.floor((this.talkAt - i * 3.6) * 26);
        this._streetLine(ctx, w, h, FOLK.luo, TALK[i].slice(0, n), TALK[i]);
      } else if (this.ambientFolk) {
        const f = this.ambientFolk; this._streetLine(ctx, w, h, f, (this.save.met && f.met) || f.line);
      }
    }
    this._promptLift();
    if (this.mapOpen) this._drawMap(ctx, w, h, t);
    const hudEl = document.getElementById("hud");
    if (hudEl && this.game.mode === "playing") hudEl.style.visibility = this.mapOpen ? "hidden" : "";
    const banEl = document.getElementById("stage-banner");
    if (banEl) banEl.style.visibility = this.mapOpen ? "hidden" : "";
    document.body.classList.toggle("fallen", this.down > 0);
    if (this._showControls()) drawControls(ctx, w, h, Math.min(1, this.wakeHint), g.weapon.rightName);
    if (this.reviveFlash > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(94,242,194,${this.reviveFlash * 0.7})`;
      ctx.lineWidth = 16 * this.reviveFlash;
      ctx.strokeRect(0, 0, w, h);
      ctx.restore();
    }
    if (this.down > 0) {
      const shrine = this.wakeAt;
      drawFallen(ctx, w, h, { place: shrine ? `「${shrine.label}」存档点` : "入口", progress: Math.max(0, Math.min(1, 1 - this.down / FALL_DURATION)) });
    }
    if (this.travel) { ctx.globalAlpha = Math.min(1, this.travel.t < 0.35 ? this.travel.t / 0.3 : (0.8 - this.travel.t) / 0.3); ctx.fillStyle = "#04050c"; ctx.fillRect(0, 0, w, h); }
    if (this.guide.introActive) this.guide.drawIntro(ctx, w, h);
    ctx.restore();
  }

  // Base geography and unexplored cells are static until a new cell is seen.
  // Keep the moving objective, gates, player and quest markers out of the cache.
  _chartBase(ctx, s, big) {
    const { map, seen } = this;
    map.chart(ctx, s, big);
    ctx.fillStyle = big ? "rgba(6,10,22,0.78)" : "rgba(8,14,28,0.58)";
    for (let j = 0; j < map.H / CELL; j++) {
      for (let i = 0; i < map.W / CELL; i++) {
        if (!seen.has(j * 40 + i)) ctx.fillRect(i * CELL * s, j * CELL * s, CELL * s + 0.6, CELL * s + 0.6);
      }
    }
  }

  _chart(ctx, x, y, s, big) {
    const map = this.map, W = map.W, H = map.H, z = big ? Math.max(1, this.game.viewH / 1080) : 1; // 大屏上图标跟着放大
    const known = o => this.seen.has(Math.floor(o.y / CELL) * 40 + Math.floor(o.x / CELL));
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, W * s, H * s); ctx.clip(); ctx.translate(x, y);
    if (big) this._chartBase(ctx, s, true);
    else {
      const cache = this.minimapBase, dpr = this.game.dpr;
      if (!cache || cache.seen !== this.seen || cache.count !== this.seen.size || s !== cache.s || dpr !== cache.dpr) {
        const image = cache?.image || document.createElement("canvas");
        image.width = Math.ceil(W * s * dpr);
        image.height = Math.ceil(H * s * dpr);
        const pen = image.getContext("2d");
        pen.scale(dpr, dpr);
        this._chartBase(pen, s, false);
        this.minimapBase = { image, s, dpr, seen: this.seen, count: this.seen.size };
      }
      const { image } = this.minimapBase;
      ctx.drawImage(image, 0, 0, image.width / dpr, image.height / dpr);
    }
    for (const o of map.shrines) if (known(o)) drawGuideMarker(ctx, o.x * s, o.y * s, "shrine", (big ? 6.5 : 3.2) * z, "#5ef2c2");
    // 标出已开启的门（白环）与未开的门（灰红锁环+横杠）
    for (const k of map.gates) if (known(k) && isReady(this.game, "gates") && !(k.hidden && !this._hiddenUnlocked(k))) {
      const open = this._open(k);
      drawGuideMarker(ctx, k.x * s, k.y * s, "gate", (big ? 7 : 3.4) * z, open ? "#b58cff" : "#ff6b81", { locked: !open });
    }
    // 集市商店、雨港修刀铺与试炼门标记
    if (map === city) {
      for (const [npc, kind, col] of [[FOLK.shopkeeper, "shop", "#ffb347"], [FOLK.bladesmith, "shop", "#ff7a2e"], [this.trialGate.inStreet && TRIAL_GATE_POS, "optional", "#c084fc"], [this.pathTrial.spot, "optional", "#f5c451"]]) {
        if (!npc || !known(npc)) continue;
        drawGuideMarker(ctx, npc.x * s, npc.y * s, kind, (big ? 6.5 : 3.2) * z, col);
      }
    }
    // 已发现的隐藏秘宝（裂渊城金星标记）
    if (map === city && big && this.save.secrets?.length) {
      ctx.fillStyle = "#ffe066";
      for (const id of this.save.secrets) {
        const sec = CITY_SECRETS.find(o => o.id === id);
        if (!sec) continue;
        ctx.beginPath(); ctx.arc(sec.x * s, sec.y * s, 4, 0, TAU); ctx.fill();
      }
    }
    for (const o of this._tasks()) drawGuideMarker(ctx, o.x * s, o.y * s, "main", (big ? 7 : 3.4) * z, "#f5c451");
    if (map !== city || this.save.met) for (const k of map.lords) if (!this._has(k.id) && !this._notYet(k.id) && !this._tasks().length) { const fallen = this.droppedKey(k.id), at = fallen || k; drawGuideMarker(ctx, at.x * s, at.y * s, fallen ? "main" : "danger", (big ? 7 : 3.4) * z, fallen ? "#f5c451" : "#ff5a48"); }
    if (map === city && !this.save.met) drawGuideMarker(ctx, FOLK.luo.x * s, FOLK.luo.y * s, "optional", (big ? 7 : 3.4) * z, "#ffb347");
    // 当前激活支线目标脉冲青圈
    const sqWp = this.sideQuests?.waypoint;
    if (sqWp && map === city) {
      const pulse = 1 + Math.sin(this.game.time * 5.5) * 0.22;
      drawGuideMarker(ctx, sqWp.x * s, sqWp.y * s, "optional", (big ? 7 : 3.4) * z, "#38f2ff");
      ctx.strokeStyle = sqWp.color || "#38f2ff";
      ctx.lineWidth = big ? 2.4 : 1.5;
      ctx.beginPath(); ctx.arc(sqWp.x * s, sqWp.y * s, ((big ? 11 : 5.5) * z) * pulse, 0, TAU); ctx.stroke();
    }
    // 当前激活目标脉冲金圈（大地图与小地图均高亮标出！）
    const tgt = this.target;
    if (tgt) {
      // 用短虚线连接这一跳的起落点，避免把所有岛屿间的虚线都当成桥。
      if (this.guide?.objective?.destination && tgt.to) {
        const dx = (tgt.to.x - tgt.x) * s, dy = (tgt.to.y - tgt.y) * s;
        const length = Math.hypot(dx, dy);
        ctx.save();
        ctx.translate(tgt.x * s, tgt.y * s);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.scale(z, z);
        const end = length / z, tip = big ? 9 : 4;
        ctx.strokeStyle = "#ffcf68"; ctx.fillStyle = "#ffcf68";
        ctx.lineWidth = big ? 2.5 : 1.3;
        ctx.setLineDash(big ? [7, 6] : [3, 3]);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(end - tip, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(end, 0); ctx.lineTo(end - tip, tip * 0.58);
        ctx.lineTo(end - tip, -tip * 0.58); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      const pulse = 1 + Math.sin(this.game.time * 6) * 0.25;
      ctx.strokeStyle = "#f5c451";
      ctx.lineWidth = big ? 2.6 : 1.6;
      ctx.beginPath(); ctx.arc(tgt.x * s, tgt.y * s, ((big ? 13 : 6.5) * z) * pulse, 0, TAU); ctx.stroke();
      drawGuideMarker(ctx, tgt.x * s, tgt.y * s, "main", (big ? 8 : 4) * z, "#f5c451");
    }
    const p = this.game.player; ctx.translate(p.x * s, p.y * s); ctx.rotate(p.aimAngle); ctx.fillStyle = "#fff"; ctx.scale((big ? 1.6 : 1) * z, (big ? 1.6 : 1) * z); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  _drawMap(ctx, w, h) {
    const found = this.map === city ? ` · 秘宝 ${(this.save.secrets || []).length}/${CITY_SECRETS.length} · 支线 ${(this.save.sideQuests?.completed || []).length}/${SIDE_QUESTS.length}` : "";
    drawMapScreen(ctx, w, h, this, regions, `已探索 ${exploredShare(this.map.id, this.seen)}%${found}`);
  }
}
