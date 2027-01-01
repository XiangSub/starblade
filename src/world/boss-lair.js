// 首领战和存档点周围的规矩：开打时街上的小兵先散开、手下有上限；存档点旁边不站岗；倒下从最近的、点亮过的存档点起来
const SHRINE_CLEAR = 200, STEP_OUT = 24, LAIR = 620, BACK_IN = 60;
const CROWD = { normal: 5, hard: 6, nightmare: 7, shura: 8 }, CROWD_NEAR = 900; // 首领战里身边最多几个小怪
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const lordFight = game => game.enemies.some(e => e.isLord && e.alert && e.hp > 0 && !e.caller);

/** 还能再叫几个帮手 */
export function crowdRoom(game) {
  const here = game.enemies.filter(e => !e.isBoss && e.hp > 0 && (e.alert || e.caller) && far(e, game.player) < CROWD_NEAR).length;
  return Math.max(0, (CROWD[game.difficulty?.id] ?? CROWD.normal) - here);
}

/** 首领一出手，附近还没发现你的巡逻散开，过一阵再回来；拉到一半的警报也停掉 */
export function clearLair(adv, lord) {
  const g = adv.game, leaving = g.enemies.filter(e => e.spec && !e.alert && !e.squad && !e.isBoss && far(e, lord) < LAIR);
  for (const e of leaving) { g.vfx.spawnSparks(e.x, e.y, 6, "#9aa7bd", -Math.PI / 2, 1.2, 40, 130); adv.respawns.push({ spec: e.spec, wait: BACK_IN }); }
  g.enemies = g.enemies.filter(e => !leaving.includes(e));
  adv.stealth.activeAlarm = null;
}

// 存档点 s 离 a 到 b 这条路最近有多远
function gapTo(s, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + dx * k - s.x, ay + dy * k - s.y);
}
const TURNS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI], LEGS = [180, 110, 50, 0];

/** 站岗、巡逻的路从存档点旁边过，就整条挪到外面：从远的那头往外走，不会来回穿过存档点 */
export function offShrine(map, from, to) {
  const s = map.shrines?.find(o => gapTo(o, from, to) < SHRINE_CLEAR);
  if (!s) return [from, to];
  const [fx, fy] = [from, to].sort((a, b) => Math.hypot(b[0] - s.x, b[1] - s.y) - Math.hypot(a[0] - s.x, a[1] - s.y))[0];
  const out = Math.atan2(fy - s.y, fx - s.x), near = Math.max(SHRINE_CLEAR + STEP_OUT, Math.hypot(fx - s.x, fy - s.y));
  const at = (turn, r) => [s.x + Math.cos(out + turn) * r, s.y + Math.sin(out + turn) * r], open = ([x, y]) => map.walkable(x, y, STEP_OUT);
  const turn = TURNS.find(t => open(at(t, near)));
  if (turn === undefined) return [from, to];
  return [at(turn, near), at(turn, near + LEGS.find(leg => open(at(turn, near + leg)) && open(at(turn, near + leg / 2))))];
}

/** 点亮过的存档点里离这儿最近的一个；一个都没有就是 undefined */
export function nearestLit(map, save, at) {
  const lit = map.shrines.filter(s => s.id === save.shrine || save.visitedShrines?.includes(s.id));
  return lit.reduce((best, s) => (!best || far(s, at) < far(best, at) ? s : best), undefined);
}
