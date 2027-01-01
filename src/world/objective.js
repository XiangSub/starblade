// 现在这一刻的唯一主目标：做什么（title，动词开头）、到了怎么做（how）、去哪（target），标在目标头上的名字和动作（mark）。
// 主线 > 城外这张图的机关和首领 > 下一道封印 > 自由探索。别处只读，不改它
import { controlHint, actionLabel } from "../settings.js";
import { KEYS, THRONE } from "./city-data.js";
import { regions } from "./region.js";
import { nextCrossing } from "./crossings.js";
import { CHAPTER_1_STEPS } from "./story-ch1.js";
import { fightHint } from "../content/right-hints.js";
import { nextSealRoute, wantsMoreSeals, SEALS_FOR_THRONE } from "./seal-route.js";
import { freeGoal, hiddenPlace } from "./free-goals.js";
import { taskHowto } from "./task-howto.js";
import { unit } from "../registry.js";

const PICK_UP = name => `首领倒下了，走到发光的「${name}」旁边就能捡起来`;
const CH1_OUTCOME = {
  save: "倒下后从这里满血起身",
  smith: "刀从此更锋利，之后有材料还能接着锻造",
  luo: "结识机修师阿洛，弄清四把钥匙与王座之门",
  shop: "带上装备，去灯笼主街帮忙",
  lantern: "点亮集市存档点，补给与复活点前移",
  duelist: "练熟看破，首领也会这一招",
  guards: "手下散了，刽子手才会露面",
  lord_harbor: "拿到第一把钥匙",
  lord_market: "拿到第二把钥匙，再往北就是熔炉区",
  forge_gate: "点亮熔炉存档点，缩短重跑路线",
  switch: "唤醒熔心监工，开启熔炉决战",
  lord_forge: "夺得火钥匙与永久能力「电磁抓钩」，解锁城外探索",
};
const RISE = { folk: 92, shrine: 82, lord: 150, door: 128, key: 62, spot: 52 }; // 名字标在目标头上多高，按那样东西有多高
const LORD_ACT = "走到面前开打", DOOR_ACT = "走进去", PICK_ACT = "走过去捡";

const spotOf = o => (o ? { x: o.x, y: o.y } : null);

function chapterOne(adv) {
  const { story, fight, map, game } = adv, cur = story.current, { goal } = story, spot = story.spot, zone = map.info(map.area(cur.x, cur.y))?.name || "裂渊城";
  const fallen = !!spot.lord, lord = cur.boss ? unit(KEYS.find(k => k.id === cur.boss).lord).name : "", hint = (goal === cur && fightHint(cur.id, game.weapon?.id)) || goal.hint;
  const [name, act] = fallen ? [spot.name, PICK_ACT] : cur.boss ? [lord, LORD_ACT] : goal.mark, rise = fallen ? RISE.key : cur.boss ? RISE.lord : cur.folk ? RISE.folk : goal !== cur || cur.id === "save" ? RISE.shrine : RISE.spot;
  return {
    id: `${cur.id}${goal === cur ? "" : ":after"}${fallen ? ":pick" : ""}`, kind: "main", phase: "chapter1", tag: `主线 第一章 · 第 ${cur.step} / ${CHAPTER_1_STEPS.length} 步`,
    title: fallen ? `捡起${spot.name}` : goal.title, where: zone, how: fallen ? PICK_UP(spot.name) : fight.owed ? `还有 ${fight.owed} 批人没打完，回来接着打` : hint,
    status: fight.status, outcome: CH1_OUTCOME[cur.id] || `获得 +${cur.reward} 星尘并推进主线`, reward: `+${cur.reward} 星尘`,
    target: spotOf(spot), mark: { name, act, rise }, busy: adv.fighting || fight.running,
  };
}

function lastKey(adv) {
  const { save, map } = adv, key = KEYS.find(k => !save.keys.includes(k.id)) || KEYS[0], lord = unit(key.lord)?.name || "区域首领", fallen = adv.droppedKey(key.id), zone = map.info(map.area(key.x, key.y))?.name || "裂渊城", left = KEYS.length - save.keys.length;
  return {
    id: `key:${key.id}${fallen ? ":pick" : ""}`, kind: "main", phase: "chapter2_keys", tag: "主线 第二章 · 四钥八封",
    title: fallen ? `捡起${key.name}` : `去${zone}打倒${lord}`, where: zone,
    how: fallen ? PICK_UP(key.name) : `他倒下会掉${key.name}，${left > 1 ? `还差 ${left} 把` : "这是最后一把"}。血不满先去绿色存档点回满`,
    outcome: `钥匙进度 ${save.keys.length}/4，解锁对应城门与通往城外的路`, reward: "钥匙 +1",
    target: spotOf(fallen || key), mark: fallen ? { name: key.name, act: PICK_ACT, rise: RISE.key } : { name: lord, act: LORD_ACT, rise: RISE.lord },
  };
}

function nextSeal(adv) {
  const { save, map } = adv, route = nextSealRoute(map.id, save.seals), next = route?.goal || regions[0], via = route?.via || next, gate = map.gates?.find(k => k.to === via.id);
  const what = save.seals.length ? `里面的首领带着封印，还差 ${SEALS_FOR_THRONE - save.seals.length} 道` : `里面的首领带着封印。凑够 ${SEALS_FOR_THRONE} 道封印，王座的门才会开`;
  return {
    id: `seal:${next.id}`, kind: "main", phase: "chapter2_seals", tag: `主线 第二章 · 四钥八封 · 封印 ${save.seals.length}/${SEALS_FOR_THRONE}`,
    title: `出城去${next.name}`, where: `城外 · ${next.name}`,
    how: via.id !== next.id ? `先走进写着「${via.name}」的门，再从那里去${next.name}` : `走进写着「${next.name}」的门。${what}`,
    outcome: `封印进度 ${save.seals.length + 1}/${SEALS_FOR_THRONE}，集齐后王座之门开启`, reward: "封印 +1",
    target: spotOf(gate), mark: { name: via.name, act: DOOR_ACT, rise: RISE.door },
  };
}

const throne = () => ({
  id: "throne", kind: "main", phase: "chapter2_throne", tag: "主线 第二章 · 王座决战",
  title: "登上王座打倒星渊巨像", where: "裂渊中枢 · 王座圆台", how: "封印够了。走上城心的圆台就开打，星渊巨像会叫来你打败过的首领",
  outcome: "击败它，裂渊城安静下来，解锁自由探索与剩余收集", reward: "主线完成", target: spotOf(THRONE), mark: { name: "王座", act: "走上去开打" },
});

function inCity(adv) {
  const { save } = adv;
  if (adv.story?.isActive) return chapterOne(adv);
  if (save.done) return freeGoal(adv);
  return save.keys.length < KEYS.length ? lastKey(adv) : save.seals.length < SEALS_FOR_THRONE ? nextSeal(adv) : throne();
}

// 城外：先做机关，再打首领，捡起封印，去下一处
function outside(adv) {
  const { map, save, game } = adv, left = adv._tasks();
  if (left.length) {
    const { title, name, act, how } = taskHowto(map, game.weapon?.id), more = `还剩 ${left.length} 处`;
    const common = { id: `${map.id}:task:${left.length}`, title, more, where: map.name, how, target: spotOf(left[0]), mark: { name, act }, kind: "main" };
    return map.hidden
      ? { ...common, phase: "hidden_task", tag: `隐藏区域 · ${map.name}`, outcome: `完成「${map.task.label}」，揭开隐藏结局`, reward: "隐藏结局" }
      : { ...common, phase: "map_task", tag: `当前地图目标 · ${map.name}`, outcome: `完成后首领现身，击败夺取「${map.name}」封印`, reward: "封印 ×1" };
  }
  if (map.hidden) {
    const exit = map.gates?.find(k => k.to === "city" || adv._open(k)) || map.start;
    return { id: `${map.id}:done`, kind: "free", phase: "hidden_done", tag: `隐藏区域 · ${map.name}`, title: "回到来时的门", where: "返回入口", how: "这里的隐藏结局已经看到了，从哪扇开着的门出去都行", outcome: "隐藏见闻与地图记录永久保留", reward: "隐藏见闻", target: spotOf(exit), mark: { name: "出口", act: DOOR_ACT, rise: RISE.door } };
  }
  return adv._has(map.id) ? sealTaken(adv) : outsideLord(adv);
}

function outsideLord(adv) {
  const { map } = adv, lord = map.lords[0], name = unit(lord.lord)?.name || "区域首领", fallen = adv.droppedKey(lord.id);
  return {
    id: `${map.id}:lord${fallen ? ":pick" : ""}`, kind: "main", phase: "map_lord", tag: `当前地图目标 · ${map.name}`,
    title: fallen ? `捡起${map.name}的封印` : `打倒首领${name}`, where: map.name,
    how: fallen ? PICK_UP("封印") : "首领在等你，走到他面前就开打。血不满先去绿色存档点回满。他倒下会掉封印",
    outcome: `拾取「${map.name}」封印带回裂渊城`, reward: "封印 ×1", target: spotOf(fallen || lord), mark: fallen ? { name: "封印", act: PICK_ACT, rise: RISE.key } : { name, act: LORD_ACT, rise: RISE.lord }, busy: adv.fighting,
  };
}

function sealTaken(adv) {
  const { map, save } = adv, stop = wantsMoreSeals(save) ? nextSealRoute(map.id, save.seals)?.via : null, onward = stop && stop.id !== "city" ? stop : null; // 下一站就在隔壁时直接过去，不用先回城
  const hidden = save.done && !stop ? hiddenPlace(adv) : null; // 封印拿齐以后，城外只剩暗门可找
  const gate = map.gates?.find(k => k.to === (onward?.id || "city")) || map.start, name = onward?.name || "裂渊城";
  return {
    id: `${map.id}:leave:${onward?.id || "city"}`, kind: "main", phase: "map_done", tag: `当前地图目标 · ${map.name}`,
    title: onward ? `接着去${name}` : "带着封印回裂渊城", where: onward ? name : "回城城门",
    how: onward ? `封印到手了。走进写着「${name}」的门，不用先回城` : "封印到手了。走进写着「裂渊城」的门就回去",
    outcome: onward ? `进入${name}，继续找下一道封印` : "回城后可前往下一个城外区域", reward: "已获得封印",
    target: spotOf(gate), mark: { name, act: DOOR_ACT, rise: RISE.door }, ...(hidden && { ...hidden, kind: "free", tag: `自由探索 · ${map.name}` }),
  };
}

// 跨岛时，眼前能走到的跳台或镜面才是行动目标。终点留在 destination，地图上要标
function viaCrossing(adv, obj) {
  const { map, game } = adv, crossing = nextCrossing(map, adv.hop?.to || game.player, obj.target);
  if (!crossing) return obj;
  const mirror = crossing.kind === "mirror", goal = obj.mark?.name || obj.title;
  return {
    ...obj, destination: obj.target, target: crossing, mark: mirror ? { name: "镜面", act: "按 G", rise: 84 } : { name: "跳台", act: "踩上去", rise: RISE.spot },
    how: mirror ? `${goal}在对岸。站到发亮的镜面上按 G，就和对岸的倒影换了位置` : `${goal}在对岸。踩上发亮的跳台，会自动飞过去。别自己往深渊冲`,
  };
}

// 可选的事只在大地图和这一行里写，不抢主目标
function optionalLine(adv, obj) {
  const journal = actionLabel("journal"), opt = [], quest = adv.sideQuests?.activeQuest, event = adv.streetEvents?.active?.def?.name;
  if (obj.kind === "free") return `[${journal}] 全部委托 · [${actionLabel("map")}] 大地图`;
  if (adv.map.id === "city") {
    if (adv.pathTrial?.hint) opt.push(adv.pathTrial.hint);
    if (quest) opt.push(`支线「${quest.title}」[${journal}]`);
    if (event) opt.push(`街头事件「${event}」`);
  }
  return opt.length ? `可选：${opt.join(" · ")}` : `可选：[${journal}] 日志里的委托 · 街头事件 · 收集`;
}

export function buildObjective(adv) {
  const { player: p } = adv.game, running = adv.pathTrial?.running ? adv.pathTrial.goal : adv.rematch?.running ? adv.rematch.goal : null;
  const plain = running || (adv.map.id === "city" ? inCity(adv) : outside(adv)), { busy, ...obj } = running ? plain : viaCrossing(adv, plain);
  const far = ({ x, y }) => Math.round(Math.hypot(x - p.x, y - p.y) / 10);
  return {
    ...obj, id: obj.id || obj.phase, distance: running ? obj.distance ?? null : busy || !obj.target ? null : far(obj.target), optional: optionalLine(adv, obj), how: controlHint(obj.how || ""),
    ...(obj.mark && { mark: { ...obj.mark, act: controlHint(obj.mark.act) } }),
  };
}
