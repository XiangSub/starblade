// 冒险日志每一页写什么：全部从这份存档算出来，只算已经知道的。这里只出数据和句子，怎么摆在 journal-pages.js
import { COLOSSUS_MOVES, COLOSSUS_PHASES } from "../content/colossus-moves.js";
import { describeMove, lords } from "../content/lords.js";
import { partsOf } from "../content/lord-parts.js";
import { describeTechnique, techniquesOf } from "../content/lord-techniques.js";
import { PATHS, canTurn, knowsPath } from "../content/paths/index.js";
import { ARENA_BOSSES, duelPortraitPath } from "../portraits.js";
import { STEP_IDS } from "./chapter-ids.js";
import { FOLK, KEYS, SHRINES, ZONES } from "./city-data.js";
import { CITY_SECRETS } from "./city-mechanics.js";
import { NPC_SCRIPTS } from "./dialogue.js";
import { DEFAULT_GEAR, GEAR_CATALOG } from "./gear.js";
import { TECH, notesOf } from "./journal-notes.js";
import { CELL, cellAt, exploredShare, exploredZone } from "./map-progress.js";
import { DID } from "./recap.js";
import { DEFS, HIDDEN_DEFS } from "./region-data.js";
import { U } from "./region.js";
import { SEALS_FOR_THRONE } from "./seal-route.js";
import { SIDE_QUESTS } from "./side-quests.js";
import { CHAPTER_1_STEPS } from "./story-ch1.js";

const FINAL = "boss"; // 星渊巨像在敌人表里的编号
const lordOf = place => lords.find(l => l.id === `lord_${place}`);
const placeOf = id => [...DEFS, ...HIDDEN_DEFS].find(d => d.id === id);

// ---------- 目标 ----------
// 做完眼下这件以后是什么：第一章写下一步的标题，别的时候目标自己带着
export function nextUp(adv, objective) {
  const next = adv.story.isActive && CHAPTER_1_STEPS[adv.save.ch1Step + 1];
  return next ? next.title : objective.outcome;
}
// 还差什么。转职只有修罗有，要等钥匙齐了（那时才有人来找你）才写；打完主线就不再教了
export function progress({ game, save, pathTrial }) {
  const learned = Object.values(PATHS).filter(o => knowsPath(save, o.id)).map(o => o.name), isOffered = save.keys.length >= KEYS.length && !save.done, chosen = PATHS[save.gear?.path]?.name;
  return {
    keys: KEYS.map(({ id, name, color }) => ({ name, color, got: save.keys.includes(id) })),
    seals: { got: save.seals.length, need: save.done || save.seals.length > SEALS_FOR_THRONE ? DEFS.length : SEALS_FOR_THRONE }, // 进王座要八道，打完以后剩下的也算
    paths: canTurn(game) && (learned.length || isOffered) ? { learned, chosen, teacher: pathTrial.hint } : null,
  };
}

// ---------- 经过 ----------
// 每件事一个编号。第一章打首领那一步就是拿到钥匙，只算一件
const KEY = "key:", STEP = "step:", SEAL = "seal:", RELIC = "relic:", PATH = "path:", DONE = "done";
const eventOfStep = ({ id, boss }) => (boss ? KEY + boss : STEP + id);
const RELICS = GEAR_CATALOG.relic.filter(o => o.id !== DEFAULT_GEAR.relic);

// 这份存档里发生过的事，按主线大概的先后排。老存档没打过的那几场不算
function happened(save) {
  const fought = new Set(save.ch1Fights || []), owned = new Set(save.gearOwned || []);
  const steps = CHAPTER_1_STEPS.slice(0, save.ch1Done ? STEP_IDS.length : save.ch1Step).filter(o => (o.boss ? save.keys.includes(o.boss) : !o.fight || fought.has(o.id)));
  const gifts = step => RELICS.filter(o => o.gift === step && owned.has(o.id)).map(o => RELIC + o.id);
  return [...new Set([
    ...steps.flatMap(o => [eventOfStep(o), ...gifts(o.id)]),
    ...save.keys.filter(lordOf).map(id => KEY + id),
    ...RELICS.filter(o => owned.has(o.id)).map(o => RELIC + o.id),
    ...Object.keys(PATHS).filter(id => knowsPath(save, id)).map(id => PATH + id),
    ...save.seals.filter(lordOf).map(id => SEAL + id),
    ...(save.done ? [DONE] : []),
  ])];
}
// 已经记下的顺序不动，新发生的接在后面。每次存档时调用
export function keepChronicle(save) {
  const now = happened(save), told = (save.chronicle || []).filter(id => now.includes(id));
  return [...told, ...now.filter(id => !told.includes(id))];
}

function sentence(event) {
  const [kind, id] = event.split(":");
  switch (`${kind}:`) {
    case STEP: return { kind: "step", text: DID[id] };
    case KEY: return { kind: "key", text: DID[`lord_${id}`] || `打倒${lordOf(id).name}，拿到${KEYS.find(k => k.id === id).name}` };
    case SEAL: return { kind: "seal", text: `打倒${lordOf(id).name}，带回${placeOf(id).name}的封印` };
    case RELIC: { const { name, gift } = RELICS.find(o => o.id === id); return { kind: "relic", text: `${gift ? "得到" : "买下"}遗物「${name}」` }; }
    case PATH: return { kind: "path", text: `过了「${PATHS[id].name}」的试炼` };
    default: return { kind: "done", text: `打倒${ARENA_BOSSES.astra.name}，裂渊城安静下来了` };
  }
}
export const chronicle = save => keepChronicle(save).map(sentence);

// ---------- 人物 ----------
// 他是谁、上哪找、找他有什么用。新加住民要在这里写一句
const WHO = Object.freeze({
  luo: "机修师，在集市西头。不知道该去哪儿，就来问。",
  shopkeeper: "在集市开店，卖装备、道具和招式。",
  teahouse: "茶馆老板，就在天桥东口。喝杯热茶能回血。",
  skewer: "在集市主街烤串。吃一串，星核能充一截。",
  fortune: "算命先生，在集市东头摆摊。秘宝还差几处，问得出来。",
  bladesmith: "修刀铺的铺主，在雨港。花星尘就能把兵器练强。",
  engineer: "熔炉的值守技师，守着总闸。",
  watcher: "水厂的守闸人，看着冷库的水位。",
});
// 只是客套的那几句，不算要紧事
const SMALL_TALK = Object.freeze({ luo: ["key_hunt"], teahouse: ["early", "after_forge", "finale"], skewer: ["after_forge", "finale"], bladesmith: ["after_forge", "finale"], fortune: ["finale"], engineer: ["finale"] });

// 阿洛在旁边听完也算认识；头一回淬火、头一回进店，是直接进铺子的
const hasMet = (save, id) => save.talkedNpc.includes(id)
  || (id === "luo" && save.met) || (id === "shopkeeper" && (save.shopVisited || Object.keys(save.bought || {}).length > 0))
  || (id === "bladesmith" && (save.ch1Done || save.ch1Step > STEP_IDS.indexOf("smith")));

// 说过的话里最近的一句要紧事。没记下来的（老存档、只进过铺子），写招呼人的那句；阿洛头一句讲的就是钥匙和王座，认识就一定听过
function wordsOf(save, id) {
  const { greetings } = NPC_SCRIPTS[id], noted = notesOf(save.heard, id).filter(stage => greetings[stage]), heard = noted.length || id !== "luo" ? noted : ["early"];
  const stage = heard.filter(stage => !SMALL_TALK[id]?.includes(stage)).at(-1) ?? heard.at(-1);
  return stage ? greetings[stage] : FOLK[id].line;
}
function errandOf({ save, sideQuests }, id) {
  const { accepted = [], completed = [] } = save.sideQuests || {}, mine = SIDE_QUESTS.filter(q => q.giver === id), left = mine.filter(q => !completed.includes(q.id));
  if (!left.length) return { text: mine.length ? "委托都办完了" : "没有委托", open: false };
  const quest = left.find(q => q.id === sideQuests.activeQuest?.id) ?? left.find(q => accepted.includes(q.id)) ?? left[0];
  const state = quest.id === sideQuests.activeQuest?.id ? "正在办" : accepted.includes(quest.id) ? "接了还没办完" : "有委托找你";
  return { text: `${state}：${quest.title}`, open: true };
}
export function people(adv) {
  const { save } = adv, met = Object.keys(FOLK).filter(id => hasMet(save, id));
  return { strangers: Object.keys(FOLK).length - met.length, met: met.map(id => ({ id, name: FOLK[id].name, who: WHO[id], said: wordsOf(save, id).replace(/\s*\n\s*/g, ""), errand: errandOf(adv, id) })) };
}

// ---------- 首领 ----------
const PLACE_OF_SIDE = { flank: "站在旁边打", above: "站在上边打", below: "站在下边打" };
const movesOf = id => (id === FINAL ? COLOSSUS_PHASES : lords.find(l => l.id === id).phases).flat();
function describe(id, move) {
  if (!move.startsWith(TECH)) return id === FINAL ? COLOSSUS_MOVES[move] : describeMove(move);
  return describeTechnique(id, move.slice(TECH.length));
}
// 存档里记着、但现在已经没有的招，跳过不写
function isReal(id, move) {
  if (move.startsWith(TECH)) { const tech = move.slice(TECH.length), parts = partsOf(id) || []; return techniquesOf(id).includes(tech) || parts.some(o => Object.values(o.tech || {}).includes(tech)); }
  return movesOf(id).includes(move) || (partsOf(id) || []).some(o => Object.values(o.swap).includes(move));
}
function lordPage(save, id) {
  const { name, title } = id === FINAL ? ARENA_BOSSES.astra : lords.find(l => l.id === id), seen = notesOf(save.seenMoves, id).filter(move => isReal(id, move));
  const won = id === FINAL ? save.done : [...save.keys, ...save.seals].some(place => `lord_${place}` === id);
  const lost = part => Object.keys(part.swap).filter(move => seen.includes(move)).map(move => describeMove(move).name);
  return {
    id, name, title, won, face: id === FINAL ? duelPortraitPath("boss", ARENA_BOSSES.astra.id) : duelPortraitPath("lord", id),
    moves: seen.map(move => describe(id, move)),
    unseen: new Set(movesOf(id).filter(move => !seen.includes(move))).size,
    parts: (partsOf(id) || []).map(part => ({ name: part.name, where: PLACE_OF_SIDE[part.side], lost: lost(part) })),
  };
}
// 交过手的才有，按主线先后排
export function metLords(save) {
  const met = new Set([...Object.keys(save.seenMoves || {}), ...[...save.keys, ...save.seals].map(id => `lord_${id}`), ...(save.done ? [FINAL] : [])]);
  return [...lords.map(l => l.id), FINAL].filter(id => met.has(id)).map(id => lordPage(save, id));
}

// ---------- 地图 ----------
const countLit = (save, ids) => ids.filter(id => id === save.shrine || save.visitedShrines?.includes(id)).length;
const NEARBY = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]; // 裂缝周围这几格都走到过，才算看见了线索
function hiddenDoors(save, def, seen) {
  const shut = def.gates.filter(([, , extra]) => extra?.hidden && !save.hiddenEntrances?.includes(extra.hiddenId));
  const isSeen = ([, [x, y]]) => NEARBY.every(([dx, dy]) => seen.has(cellAt(x * U + dx * CELL, y * U + dy * CELL)));
  return { shut: shut.length, clues: shut.filter(isSeen).map(([, , { clue }]) => clue) };
}
export function places(adv) {
  const { save } = adv, here = adv.map.id, seenOn = id => (id === here ? adv.seen : new Set(id === "city" ? save.seen : save.fog[id] || []));
  const city = seenOn("city"), secrets = new Set(save.secrets || []);
  const zones = Object.entries(ZONES).map(([zone, { name }]) => {
    const mine = CITY_SECRETS.filter(s => s.zone === zone), shrines = SHRINES.filter(s => s.id === zone).map(s => s.id);
    return { name, share: exploredZone(zone, city), lit: countLit(save, shrines), shrines: shrines.length, found: mine.filter(s => secrets.has(s.id)).length, secrets: mine.length };
  });
  const outside = [...DEFS, ...HIDDEN_DEFS].filter(def => save.been.includes(def.id)).map(def => {
    const seen = seenOn(def.id), shrines = def.shrines.map((_, i) => `${def.id}-${i}`);
    return { name: def.name, share: exploredShare(def.id, seen), lit: countLit(save, shrines), shrines: shrines.length, sealed: def.noLord ? null : save.seals.includes(def.id), ...hiddenDoors(save, def, seen) };
  });
  const isKnown = o => o.share > 0 || o.lit > 0;
  return { share: exploredShare("city", city), zones: zones.filter(isKnown), unseenZones: zones.filter(o => !isKnown(o)).length, outside };
}
