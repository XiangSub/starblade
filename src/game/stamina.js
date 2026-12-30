// 体力：冲刺和加速跑共用一条。一段体力正好够冲刺一次，段数就是原来的「冲刺次数」，
// 所以旧的加成不用改：多一次冲刺就是多一段，冷却更短就是恢复更快，写 player.dashes 的地方也照样能用
export const STAMINA = Object.freeze({
  refill: 1.15, // 恢复一段要几秒，再乘角色自己的 dashCdMult
  run: 0.45, // 加速跑每秒用掉几段
  runSpeed: 1.35,
  start: 0.25, // 少于这么多就起不了跑，免得一顿一顿
});

const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];
const RUN_KEY = "ShiftLeft";

export function withStamina(player) {
  player.stamina = player.maxDashes;
  player.sprinting = player.winded = false;
  return Object.defineProperty(player, "dashes", {
    enumerable: true, configurable: true,
    get() { return Math.floor(this.stamina + 1e-6); },
    set(segments) { this.stamina = segments; },
  });
}

// 出刀、格挡、拉弓、锯东西、冲刺和被冻住的时候都不算在跑
function isBusy(game) {
  const p = game.player;
  return p.dashTimer > 0 || p.slashSwingTimer > 0 || p.parryActive > 0 || !!p.lowSliding || !!p.frozen || (game.lmbDown && !!game.weapon?.chargePrimary);
}

export function updateStamina(game, dt) {
  const p = game.player, held = game.keys.has(RUN_KEY);
  if (!held) p.winded = false; // 没力气以后要松开再按
  const wants = held && !p.winded && MOVE_KEYS.some(code => game.keys.has(code)) && !isBusy(game);
  p.sprinting = wants && p.stamina > (p.sprinting ? 0 : STAMINA.start);
  if (!p.sprinting) {
    if (p.stamina < p.maxDashes) p.stamina = Math.min(p.maxDashes, p.stamina + dt / (STAMINA.refill * p.dashCdMult));
    return;
  }
  p.stamina = Math.max(0, p.stamina - STAMINA.run * dt);
  if (p.stamina > 0) return;
  p.sprinting = false;
  p.winded = true;
}
