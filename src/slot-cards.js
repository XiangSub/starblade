// 存档位那五张卡上写什么：谁、拿什么、什么难度、玩到哪、什么时候存的
import { getCharacter } from "./characters.js";
import { heroPortraitPath } from "./portraits.js";
import { SLOTS, activeSlot, entriesOf } from "./save-slots.js";
import { describeProgress } from "./title-progress.js";
import { getDifficulty, getWeapon } from "./weapons.js";
import { levelOf } from "./world/level.js";
import { isSound } from "./save-history.js";

const parse = raw => { try { return JSON.parse(raw ?? "null"); } catch { return null; } };
const two = n => String(n).padStart(2, "0");
const when = at => { const d = new Date(at); return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`; };

/** @returns {{ n: number, active: boolean, state: "empty"|"used"|"broken", hero?: string, gear?: string, level?: number, place?: string, saved?: string, portrait?: string }} */
export function slotCard(n, storage = localStorage) {
  const card = { n, active: n === activeSlot(storage) }, entries = entriesOf(n, storage), raw = entries?.starblade_adventure_v1;
  if (!entries || (raw !== undefined && !isSound(raw))) return { ...card, state: "broken" };
  if (raw === undefined) return { ...card, state: "empty" };
  const save = parse(raw), place = describeProgress(save) || "刚进城";
  const growth = parse(entries.starblade_save)?.data?.techTree ?? parse(entries.starblade_save_v2) ?? {};
  const hero = getCharacter(parse(entries.starblade_character_v1)?.active), weapon = getWeapon(growth.selectedWeapon);
  return {
    ...card, state: "used", place, level: levelOf(save.xp || 0), hero: hero.name, gear: `${weapon.name} · ${getDifficulty(growth.selectedDifficulty).name}`,
    saved: save.savedAt ? `${when(save.savedAt)} 保存` : "", portrait: heroPortraitPath(hero.id, weapon.id, "kage_cyan"),
  };
}
export const slotCards = storage => Array.from({ length: SLOTS }, (_, i) => slotCard(i + 1, storage));
