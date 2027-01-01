// 老铁的腕盾。开局选好的兵器仍记在 loadout，装上时只接管换刃键。
import { blockHit, guardOf, inFront, stepGuard } from "./guard.js";
import { clash } from "./blunt-hit.js";
import { hitGuard } from "../finisher.js";

export const BUCKLER = Object.freeze({
  owner: "off_shield", name: "铁匠腕盾", color: "#65e0c1", arc: Math.PI / 4,
  tireAfter: 0.35, tire: 42, restAfter: 0.65, rest: 24, broken: 0.95,
  cost: { light: 35, heavy: 50, boss: 65 }, full: 65, half: 35, halfCut: 0.65, weakCut: 0.3,
  hold: 0.16, bash: 0.22, cooldown: 1.1, reach: 64, damage: 14,
});
export const freeHand = id => id === "chakram" || id === "flyswords" || id === "whipsword";
export const hasShield = save => !!save?.gearOwned?.includes(BUCKLER.owner);
export const wearsShield = g => !!g.world?.active && !!g.world.save?.gear?.offShield && freeHand(g.weapon?.id)
  && !g.trial && !g.retroV1 && !g.sandbox && hasShield(g.world.save);
export const raised = p => p?.guard?.owner === BUCKLER.owner && p.guard.up;
export const shieldDamage = (g, damage, x, y) => blockHit(g, BUCKLER, damage, x, y);

const busy = p => p.hp <= 0 || p.frozen || p.glide || p.lowSliding || p.dashTimer > 0 || p.ult || p.parryActive > 0;
export function startShield(g) {
  const p = g.player;
  if (busy(p) || g.world.blocksCombatInput || g.finale?.active || g.duelIntro?.active) return;
  const s = guardOf(p, BUCKLER.owner);
  if (s.press == null && !s.broken && !(s.bash > 0)) s.press = 0;
}

export function lowerShield(p) {
  const s = p?.guard;
  if (s?.owner !== BUCKLER.owner) return;
  s.press = null;
  s.bash = 0;
  s.up = false;
}

// 点按在松手时起势，盾顶出去后才结算一次。不给武器叠末击、右键点火或换刃连携。
function bump(g, aim) {
  const p = g.player, hits = [];
  for (const e of g.enemies.slice()) {
    if (e.hp <= 0 || Math.hypot(e.x - p.x, e.y - p.y) > BUCKLER.reach + e.r ||
        !inFront(p, e.x, e.y, BUCKLER.arc) || !g.world.map.sight(p.x, p.y, e.x, e.y)) continue;
    hits.push(e);
    const push = e.isBoss || e.knockImmune ? 0 : 330;
    g.damageEnemy(e, Math.round(BUCKLER.damage * p.dmgMult), false, Math.cos(aim) * push, Math.sin(aim) * push, false, false, { phantom: true, offShield: true });
    hitGuard(g, e, "light");
  }
  if (hits.length) {
    clash(g, aim, hits);
    g.audio.playGuard(0.4);
    g.hitstop = Math.max(g.hitstop, 0.038);
  }
}

export function stepShield(g, dt) {
  const p = g.player, s = guardOf(p, BUCKLER.owner);
  if (busy(p) || g.world.blocksCombatInput) lowerShield(p);
  const down = g.keys.has("KeyV") || g.padShield;
  if (s.press != null) {
    if (down) s.press += dt;
    else {
      if (s.press < BUCKLER.hold && !(s.readyAt > g.time) && !s.broken && !(p.slashSwingTimer > 0)) {
        s.bash = BUCKLER.bash;
        s.readyAt = g.time + BUCKLER.cooldown;
        p.slashCd = Math.max(p.slashCd, s.bash);
        g.audio.playWeaponSFX("swordshield", "miss", { volume: 0.5 });
      }
      s.press = null;
    }
  }
  if (s.bash > 0) {
    const before = s.bash;
    s.bash = Math.max(0, before - dt);
    if (before > 0.14 && s.bash <= 0.14) bump(g, p.aimAngle);
  }
  stepGuard(g, BUCKLER, dt, s.press >= BUCKLER.hold);
  if (s.broken > 0) s.press = null; // 崩盾之后必须松开重按
}
