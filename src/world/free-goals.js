// 打完主线之后，左上角的目标卡指向下一件还没做的事：先是正在追踪的委托，再依次是剩下的封印、没接的委托、暗门、秘宝
import { FOLK } from "./city-data.js";
import { regions } from "./region.js";
import { DEFS, HIDDEN_DEFS } from "./region-data.js";
import { CITY_SECRETS } from "./city-mechanics.js";
import { SIDE_QUESTS } from "./side-quests.js";
import { TRIAL_GATE_POS } from "./trial-gate.js";
import { doorToward, nextSealRoute } from "./seal-route.js";

const gateSpot = (map, id) => { const gate = map.gates?.find(k => k.to === id); return gate ? { x: gate.x, y: gate.y } : null; };
const spotOf = o => (o ? { x: o.x, y: o.y } : null);

function trackedQuest({ sideQuests }) {
  const quest = sideQuests?.activeQuest;
  if (!quest) return null;
  return { title: `委托：${quest.title}`, where: "裂渊城", how: quest.hint, outcome: `交差领 ${quest.reward} 星尘`, reward: `+${quest.reward} 星尘`, target: spotOf(sideQuests.waypoint || FOLK[quest.giver]) };
}

function remainingSeal({ map, save }) {
  const route = nextSealRoute(map.id, save.seals);
  if (!route) return null;
  const { goal, via } = route;
  return {
    title: `剩下的封印：${goal.name}`, where: `城外 · ${goal.name}`, how: via.id === goal.id ? "从城门进去，完成地图目标，再打倒那里的首领" : `先进${via.name}，再从那里的门去${goal.name}`,
    outcome: `封印 ${save.seals.length + 1}/${regions.length}，生命和伤害继续提高`, reward: "封印 +1", target: gateSpot(map, via.id),
  };
}

function waitingClient({ save }) {
  const done = save.sideQuests?.completed || [], quest = SIDE_QUESTS.find(q => !done.includes(q.id)), client = quest && FOLK[quest.giver];
  if (!client) return null;
  return { title: `${client.name}有事找你`, where: `裂渊城 · ${client.role}${client.name}`, how: `走近${client.name}说话，接下「${quest.title}」；按 J 也能看全部委托`, outcome: `委托 ${done.length}/${SIDE_QUESTS.length}`, reward: `+${quest.reward} 星尘`, target: spotOf(client) };
}

// 三处暗门：没撬开的给线索，撬开了还没走完的指回去。人已经在那张图上时直接指着暗门
export function hiddenPlace({ map, save }) {
  const opened = save.hiddenEntrances || [];
  for (const place of HIDDEN_DEFS) {
    const cleared = (save.tasks[place.id] || []).length >= (place.task?.at.length || 0);
    if (opened.includes(place.id) && cleared) continue;
    const hosts = [...DEFS].sort((a, b) => (b.id === map.id) - (a.id === map.id)), found = opened.includes(place.id);
    for (const region of hosts) {
      const door = region.gates.find(([to, , extra]) => to === place.id && extra?.hidden); if (!door) continue;
      const next = region.id === map.id ? place : doorToward(map.id, save.seals, region.id); if (!next) continue;
      return {
        title: found ? `走完暗门后的${place.name}` : `${region.name}里还有一道暗门`, where: `城外 · ${region.name}`, how: found ? `从${region.name}的暗门进去，完成三处机关` : `线索：${door[2].clue}，靠近后按 G 撬开`,
        outcome: "看到一段隐藏结局", reward: "隐藏结局", target: gateSpot(map, next.id),
      };
    }
  }
  return null;
}

function missingSecrets({ save }) {
  const left = CITY_SECRETS.length - new Set(save.secrets || []).size;
  if (left <= 0) return null;
  return { title: `城里还有 ${left} 处秘宝`, where: "裂渊城的墙缝、屋顶和岔路", how: "留意发光的墙缝、屋顶的爬梯和地上的霓虹箭头；盲眼周知道还差几处", outcome: "每处秘宝都永久变强一点", reward: "永久成长", target: spotOf(FOLK.fortune) };
}

const EVERYTHING_DONE = { title: "城里的事都办完了", where: "雨港 · 裂渊试炼门", how: "想再练手就去试炼门，十关、首领连战和每日试炼都在那里", outcome: "打出更高的评级和纪录", reward: "纪录", target: spotOf(TRIAL_GATE_POS) };

export function freeGoal(adventure) {
  const goal = trackedQuest(adventure) || remainingSeal(adventure) || waitingClient(adventure) || hiddenPlace(adventure) || missingSecrets(adventure) || EVERYTHING_DONE;
  return { kind: "free", phase: "free", tag: "主线已完成 · 自由探索", ...goal };
}
