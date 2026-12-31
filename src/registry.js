// Explicit imports keep browser and packaged builds identical without a bundler.
import { katana } from "./content/katana.js";
import { weapons } from "./content/weapons.js";
import { rusher } from "./content/rusher.js";
import { enemies, bosses } from "./content/units.js";
import { foes } from "./content/foes.js";
import { MAP_FOES } from "./content/map-foes.js";
import { FROST_FLEET_FOES } from "./content/frost-fleet.js";
import { anchor } from "./content/anchor.js";
import { bow } from "./content/bow.js";
import { hammer } from "./content/hammer.js";
import { chainsaw } from "./content/chainsaw.js";
import { greatsword } from "./content/greatsword.js";
import { swordshield } from "./content/swordshield.js";
import { bulwark } from "./content/bulwark.js";
import { pistols } from "./content/pistols.js";
import { flyswords } from "./content/flyswords.js";
import { whipsword } from "./content/whipsword.js";
import { lords } from "./content/lords.js";
import { layouts } from "./content/terrain.js";
import { upgrades } from "./content/upgrades.js";
import { mutators } from "./content/mutators.js";
import { affixes } from "./content/affixes.js";

export function catalog(entries) {
  const index = new Map();
  for (const entry of entries) {
    if (!entry.id || index.has(entry.id)) throw Error("Invalid or duplicate content ID: " + entry.id);
    index.set(entry.id, entry);
  }
  return Object.freeze({
    all: Object.freeze([...index.values()]),
    get: id => index.get(id),
  });
}

export const registry = Object.freeze({
  weapons: catalog([katana, ...weapons, anchor, bow, hammer, chainsaw, greatsword, swordshield, bulwark, pistols, flyswords, whipsword]), // 只能往后加：每日、每周按位置抽兵器
  enemies: catalog([rusher, ...enemies, ...foes, ...MAP_FOES, ...FROST_FLEET_FOES]),
  bosses: catalog([...bosses, ...lords]),
  terrain: catalog(layouts),
  upgrades: catalog(upgrades),
  mutators: catalog(mutators),
  affixes: catalog(affixes),
});
export const unit = id => registry.enemies.get(id) ?? registry.bosses.get(id);
