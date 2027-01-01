// 开局选定的难度、角色和兵器，这一档一直用它（用户 2027-01-01：「我开局选的武器 我只可以用那个 同样 开局选的角色是那个就是那个」「开局难度写死」）。
// 记在主线存档的 loadout 里：{ level, hero, weapon, off }。off 只有最高难度有，也是开局挑的。二周目不带过去，开始时重新挑。
// 每日、每周这些自带兵器的挑战不归这里管，打完会换回来
import { CHARACTERS, characterStore } from "./characters.js";
import { carriesTwo, offHandOf } from "./off-hand.js";
import { DIFFICULTIES, WEAPONS } from "./weapons.js";

const SAVE_KEY = "starblade_adventure_v1";
const has = (list, id) => list.some(o => o.id === id);

/** 存档里定下的那一份；还没定、或者认不出来是 null */
export function loadoutOf(save) {
  const o = save?.loadout;
  return o && has(CHARACTERS, o.hero) && has(WEAPONS, o.weapon) ? { level: has(DIFFICULTIES, o.level) ? o.level : "", hero: o.hero, weapon: o.weapon, off: has(WEAPONS, o.off) && o.off !== o.weapon ? o.off : "" } : null;
}
/** 正在玩的这一档定下的。标题页也能用，不用先进城 */
export function savedLoadout(storage = localStorage) {
  try { return loadoutOf(JSON.parse(storage.getItem(SAVE_KEY) ?? "null")); } catch { return null; } // 坏档由存档管理去修，这里当作还没定
}

/** 手里能用的：一把，最高难度多一把背在身后的。升级、熟练度、道场都只列这些 */
export function ownWeapons(game) {
  const off = carriesTwo(game) ? offHandOf(game, WEAPONS) : null;
  return [game.weapon, off].filter((w, i, all) => w && all.indexOf(w) === i);
}

/** 进城的时候：定过的就换回那一份，没定过的把现在这一份定下来。返回要存的 loadout */
export function settleLoadout(game, save) {
  const own = loadoutOf(save) ?? { level: "", hero: characterStore.getActive().id, weapon: game.weapon.id, off: "" }, level = own.level || game.difficulty.id;
  if (game.difficulty.id !== level) game.selectDifficulty(level);
  const two = carriesTwo(game), backwards = two && game.weapon.id === own.off; // 上次收手时，拿在手里的是背后那把
  if (characterStore.getActive().id !== own.hero) characterStore.equip(own.hero);
  if (game.weapon.id !== own.weapon && !backwards) game.selectWeapon(own.weapon);
  const off = two ? own.off || offHandOf(game, WEAPONS).id : own.off, behind = backwards ? own.weapon : off;
  if (two && game.meta.data.offWeapon !== behind) game.meta.setWeapon(game.weapon.id, behind);
  return { ...own, level, off };
}

/** 旧存档、二周目还没定过：接着玩之前问一次 */
export function unsettled(storage = localStorage) {
  let save;
  try { save = JSON.parse(storage.getItem(SAVE_KEY) ?? "null"); } catch { return false; }
  return !!save?.savedAt && !loadoutOf(save);
}
