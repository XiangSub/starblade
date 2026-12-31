// 检查脚本共用：游戏里登记了哪些兵器。加新兵器时这些检查会自动带上它
import assert from "node:assert/strict";
import { WEAPONS } from "../src/weapons.js";

const AT_LEAST = 11; // 只会越来越多，少了就是漏登记
export const WEAPON_IDS = Object.freeze(WEAPONS.map(w => w.id));
assert.ok(WEAPON_IDS.length >= AT_LEAST && new Set(WEAPON_IDS).size === WEAPON_IDS.length, `兵器登记不对：${WEAPON_IDS}`);
