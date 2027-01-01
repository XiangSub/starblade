// 冲压机抬着的时候，不能把站在它下面的主角和首领盖住：谁被机头挡到，机头就变淡；真砸下来的那一下照样是实的
export const PRESS_FADE = Object.freeze({ up: 0.2, warn: 0.24, pinned: 0.65, speed: 9 }); // 抬着、快砸了、砸到底主角在里面；每秒淡多快
const HEAD_UP = 36; // 机头有多厚

// 机头离地多高（画出来的高度，比真的矮一点）
export const headHeight = st => (st.z / 185) * 92;

// 机头这会儿在画面上占的那一块（世界坐标）
export function headBox(view, pr, st) {
  const z = headHeight(st), x = pr.w * 0.46, y = pr.h * 0.46;
  const spots = [[-x, -y, z], [x, y, z], [-x, -y, z + HEAD_UP], [x, y, z + HEAD_UP]].map(([dx, dy, up]) => view.point(pr.x + dx, pr.y + dy, up));
  return { x0: Math.min(...spots.map(p => p[0])), x1: Math.max(...spots.map(p => p[0])), y0: Math.min(...spots.map(p => p[1])), y1: Math.max(...spots.map(p => p[1])) };
}

// 人画出来大约占多大：首领按个头算，别的人都差不多高
const bodyOf = o => ({ side: Math.max(24, o.r * 1.3), up: Math.max(48, o.r * 1.7), down: Math.max(24, o.r) });
const covers = (box, o) => { const b = bodyOf(o); return o.x + b.side > box.x0 && o.x - b.side < box.x1 && o.y + b.down > box.y0 && o.y - b.up < box.y1; };

// 机头该有多实
export function pressAlpha(view, pr, st, hero, foes) {
  if (st.mode === "slam") return 1;
  const box = headBox(view, pr, st), onHero = covers(box, hero);
  if (st.mode === "down") return onHero ? PRESS_FADE.pinned : 1;
  return onHero || foes.some(e => e.hp > 0 && covers(box, e)) ? PRESS_FADE[st.mode] : 1;
}

// 变淡、变回来都是慢慢的，只有砸下来那一下马上变实
export const easeAlpha = (now, goal, mode, dt) => (mode === "slam" ? 1 : now + Math.max(-PRESS_FADE.speed * dt, Math.min(PRESS_FADE.speed * dt, goal - now)));
