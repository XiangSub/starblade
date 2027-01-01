// 存档位那五张卡上写什么：谁、拿什么、什么难度、玩到哪、人在哪个地方、什么时候存的
import { getCharacter } from "./characters.js";
import { heroPortraitPath } from "./portraits.js";
import { SLOTS, activeSlot, entriesOf } from "./save-slots.js";
import { describeProgress } from "./title-progress.js";
import { getDifficulty, getWeapon } from "./weapons.js";
import { SHRINES } from "./world/city-data.js";
import { cycleName } from "./world/cycle.js";
import { levelOf } from "./world/level.js";
import { TRACKED_MAPS } from "./world/map-usage.js";
import { isSound } from "./save-history.js";

const parse = raw => { try { return JSON.parse(raw ?? "null"); } catch { return null; } };
const two = n => String(n).padStart(2, "0");
const when = at => { const d = new Date(at); return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`; };

const CITY_ENTRY = "harbor"; // 没碰过存档点的，进城都从雨港醒来

const inCity = id => SHRINES.some(s => s.id === id); // 城里五个区各有一个存档点，两边用同一个编号

/** 读这一档会在哪个地方醒来，和 Adventure.start 用同一条规矩：城外回到那张图，城里回到最近碰过的存档点。认不出来的地图当成在城里 */
export function regionOf({ map, shrine }) {
  return TRACKED_MAPS.find(o => o.id === map && !inCity(map)) ?? TRACKED_MAPS.find(o => o.id === (inCity(shrine) ? shrine : CITY_ENTRY));
}

/** @returns {{ n: number, active: boolean, state: "empty"|"used"|"broken", hero?: string, gear?: string, level?: number, place?: string, region?: string, scene?: string, saved?: string, portrait?: string }} */
export function slotCard(n, storage = localStorage) {
  const card = { n, active: n === activeSlot(storage) }, entries = entriesOf(n, storage), raw = entries?.starblade_adventure_v1;
  if (!entries || (raw !== undefined && !isSound(raw))) return { ...card, state: "broken" };
  if (raw === undefined) return { ...card, state: "empty" };
  const save = parse(raw), place = describeProgress(save) || "刚进城";
  const growth = parse(entries.starblade_save)?.data?.techTree ?? parse(entries.starblade_save_v2) ?? {};
  const region = regionOf(save), hero = getCharacter(parse(entries.starblade_character_v1)?.active), weapon = getWeapon(growth.selectedWeapon);
  return {
    ...card, state: "used", done: !!save.done, cycle: cycleName(save.cycle), place, region: region.name, scene: `assets/places/${region.id}.webp`, level: levelOf(save.xp || 0), hero: hero.name, gear: `${weapon.name} · ${getDifficulty(growth.selectedDifficulty).name}`,
    saved: save.savedAt ? `${when(save.savedAt)} 保存` : "", portrait: heroPortraitPath(hero.id, weapon.id, "kage_cyan"),
  };
}
export const slotCards = storage => Array.from({ length: SLOTS }, (_, i) => slotCard(i + 1, storage));
