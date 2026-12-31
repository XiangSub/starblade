// 镜头跟随：跟着主角，朝准星偏一点。城里和首领打起来以后，他快出画、或者要钻到血条底下时，镜头再往他那边让一让。
// 只挪不拉远（拉远了看不清他出什么招），主角永远留在画面中间那一块。
const LEAD = 0.14, LEAD_MAX = { x: 120, y: 90 }, FOLLOW = 7.5, STAGE_FOLLOW = 12;
const FRAME_EASE = 3.2;                                   // 让位比平时跟得慢，首领左右冲的时候画面不跟着甩
const MARGIN = { top: 0.085, bottom: 0.06, side: 0.04 };  // 占画面的几成：上面要空出血条
const HERO_LIMIT = { x: 0.2, y: 0.28 };                   // 主角最多离画面中心多远
const BODY = 1.5;                                         // 画出来的身子比碰撞圈大
const REACH = 640, FADE = 160;                            // 离得太远就不管他，免得把镜头拽走
const STAGE_LIMIT = 0.3;                                  // 大招来回闪时，主角最多离镜头要去的地方多远
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** 正在和主角打的首领里最近的那个 */
export function framedBoss(game) {
  if (!game.world || game.world.down > 0) return null;
  const p = game.player, far = e => Math.hypot(e.x - p.x, e.y - p.y);
  return game.enemies.filter(e => e.isBoss && e.hp > 0 && (!e.post || e.alert) && far(e) < REACH + FADE).sort((a, b) => far(a) - far(b))[0] || null;
}

// 一个方向上要挪多少：首领占 [low, high]，画面能看清的是镜头前后 before、after 这么远；主角离镜头不超过 limit
function shift(cam, hero, [low, high], before, after, limit) {
  const need = high > cam + after ? high - cam - after : low < cam - before ? low - cam + before : 0;
  const room = Math.max(limit, Math.abs(cam - hero));
  return clamp(cam + need, hero - room, hero + room) - cam;
}

/** 镜头原本要停在 cam，为了把首领留在画面里该再挪多少（世界坐标） */
export function bossNudge(cam, hero, boss, view) {
  const w = view.w / view.scale, h = view.h / view.scale, body = boss.r * BODY;
  const strength = clamp((REACH + FADE - Math.hypot(boss.x - hero.x, boss.y - hero.y)) / FADE, 0, 1);
  const side = w * (0.5 - MARGIN.side);
  return {
    x: shift(cam.x, hero.x, [boss.x - body, boss.x + body], side, side, w * HERO_LIMIT.x) * strength,
    y: shift(cam.y, hero.y, [boss.y - body, boss.y + body], h * (0.5 - MARGIN.top), h * (0.5 - MARGIN.bottom), h * HERO_LIMIT.y) * strength,
  };
}

// 大招在人堆里来回闪：停在闪过的这几处中间，不跟着人一跳一跳；闪得太远才让
export function stageCentre(stage, hero, view) {
  const middle = (axis, size) => {
    const all = stage.map(o => o[axis]), room = size / view.scale * STAGE_LIMIT;
    return clamp((Math.min(...all) + Math.max(...all)) / 2, hero[axis] - room, hero[axis] + room);
  };
  return { x: middle("x", view.w), y: middle("y", view.h) };
}

export function followCamera(game, dt) {
  const p = game.player, view = { w: game.viewW, h: game.viewH, scale: game.camScale }, edge = game.world ? 0 : 0.25;
  const lead = (axis, mouse) => clamp((mouse - p[axis]) * LEAD, -LEAD_MAX[axis], LEAD_MAX[axis]);
  const eye = p.ult?.stage ? stageCentre(p.ult.stage, p, view) : { x: p.x + lead("x", game.mouseWorldX), y: p.y + lead("y", game.mouseWorldY) };
  const at = { x: clamp(eye.x, game.arenaW * edge, game.arenaW * (1 - edge)), y: clamp(eye.y, game.arenaH * edge, game.arenaH * (1 - edge)) };
  const boss = p.ult?.stage ? null : framedBoss(game), want = boss ? bossNudge(at, p, boss, view) : { x: 0, y: 0 };
  const held = game.camFrame || { x: 0, y: 0 }, ease = Math.min(1, dt * FRAME_EASE), follow = Math.min(1, dt * (p.ult?.stage ? STAGE_FOLLOW : FOLLOW));
  game.camFrame = { x: held.x + (want.x - held.x) * ease, y: held.y + (want.y - held.y) * ease };
  game.camX += (at.x + game.camFrame.x - game.camX) * follow;
  game.camY += (at.y + game.camFrame.y - game.camY) * follow;
}
