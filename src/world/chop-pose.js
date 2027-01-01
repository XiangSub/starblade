// 断江巨剑的竖劈：剑从肩后抡过头顶，砸在身前的地上。
// 伤害在出手那一刻就算了，所以第一帧剑就已经砸到地，顿帧停住的正是砸到的那一刻；抡下来的那段路用几道剑影补上，从肩上往下一道一道收掉
const LENGTH = 94; // 手到剑尖，和 hero-weapons.js 里画的一样长
const REACH = 108; // 剑尖落在脚前多远
const RATTLE = Object.freeze({ size: 0.055, speed: 62, fade: 15 }); // 砸到地上，剑身震几下
const LIFT = 0.52; // 收招走到几成才把剑从沟里拔出来
export const CHOP = Object.freeze({ lunge: 9, lean: 0.4, crouch: 6.5, stance: 7 });
// pitch：剑和地面的夹角，2 出头是扛在肩后，1.57 是正头顶，0 是放平。gone：过了多久这道影子就没了
const GHOSTS = Object.freeze([[1.95, 0.14, 0.05], [1.4, 0.22, 0.07], [0.92, 0.33, 0.09], [0.52, 0.45, 0.11], [0.2, 0.56, 0.13]]
  .map(([pitch, alpha, gone]) => Object.freeze({ pitch, alpha, gone })));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const RAISED = [2, -19];
const gripAt = aim => [Math.cos(aim) * 21, -3 + Math.sin(aim) * 13];

// 剑插在地上的样子。aim 是左右翻面以后的方向；back 是收招走了几成（0 刚收招，1 收完），没收招就是 0
export function chopPose({ aim, lean, bobY, ground, since, back = 0 }) {
  const pull = clamp((back - LIFT) / (1 - LIFT), 0, 1), jerk = Math.sin(pull * Math.PI); // 往回一拽，剑尖跳起来一点，又落回地上
  const grip = gripAt(aim), hand = [grip[0] - pull * 9 * Math.cos(aim), grip[1] - pull * 4 * Math.sin(aim) - jerk * 3];
  const x = Math.cos(lean) * hand[0] - Math.sin(lean) * hand[1], y = Math.sin(lean) * hand[0] + Math.cos(lean) * hand[1] + bobY - 5;
  const dx = Math.cos(aim) * (REACH - pull * 12) - x, dy = ground + Math.sin(aim) * (REACH - pull * 12) - jerk * 9 - y;
  const rattle = Math.sin(since * RATTLE.speed) * Math.exp(-since * RATTLE.fade) * RATTLE.size;
  return { hand, angle: Math.atan2(dy, dx) - lean - rattle, stretch: clamp(Math.hypot(dx, dy) / LENGTH, 0.8, 1.06), behind: Math.sin(aim) < -0.35 };
}

// 抡下来的路上留的剑影。剑在竖着的一个面里转：往上、往下劈时看着会先缩短再伸长，不是横着扫过去
export function chopGhosts({ aim, lean, since }) {
  const grip = gripAt(aim);
  return GHOSTS.filter(o => since < o.gone).map(({ pitch, alpha, gone }) => {
    const x = Math.cos(pitch) * Math.cos(aim), y = Math.cos(pitch) * Math.sin(aim) - Math.sin(pitch), k = clamp(1 - pitch / GHOSTS[0].pitch, 0, 1);
    return { hand: [lerp(RAISED[0], grip[0], k), lerp(RAISED[1], grip[1], k)], angle: Math.atan2(y, x) - lean, stretch: clamp(Math.hypot(x, y), 0.3, 1.1), alpha: alpha * (1 - since / gone) };
  });
}

// 剑尖砸在地上哪一点，离主角多远（世界单位）。地沟从这里裂出去
export const chopSpot = (p, aim, scale, ground) => ({ x: p.x + Math.cos(aim) * (REACH - 8) * scale, y: p.y + (Math.sin(aim) * (REACH - 8) + ground) * scale });
