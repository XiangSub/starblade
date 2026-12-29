// Sprite & Emissive Bloom Atlas for STARBLADE 2.1 Visual Pack
// - Preloads 21 HD top-down cyber-mecha sprites + 21 emissive Bloom maps
// - Auto-routes Hero sprites ("hero_a"/"hero_b") by equipped weapon (Katana / Daggers / Scythe / Lance)
// - Real-time per-skin metallic + neon pixel shader cache for 6 unlockable Armor Skins
// - Exposes getEnemy(), getProp(), getHero(), and boots independent Addon (Wardrobe/Bestiary/Gamepad/Desktop)

import { skinStore, getSkin } from "./skins.js";

const SPRITE_KEYS = [
  "hero_a",
  "hero_b",
  "hero_daggers_a",
  "hero_daggers_b",
  "hero_scythe_a",
  "hero_scythe_b",
  "hero_lance_a",
  "hero_lance_b",
  "hero_chakram_a",
  "hero_chakram_b",
  "hero_gauntlets_a",
  "hero_gauntlets_b",
  "rusher",
  "shooter",
  "spread",
  "assassin",
  "warden",
  "bomber",
  "sniper",
  "summoner",
  "twin_a",
  "twin_b",
  "boss",
  "carrier",
  "pillar",
  "barrel",
];

const HERO_WEAPON_PREFIX = {
  katana: "hero",
  daggers: "hero_daggers",
  scythe: "hero_scythe",
  lance: "hero_lance",
  chakram: "hero_chakram",
  gauntlets: "hero_gauntlets",
};

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function makeTintCanvas(img, color) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

// Bake crisp armor + neon accent recolor for a hero sprite + glow map (runs once per skin, cached at 120fps!)
function bakeSkinnedCanvas(srcImg, skin, isGlow = false) {
  const w = srcImg.naturalWidth || srcImg.width;
  const h = srcImg.naturalHeight || srcImg.height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.drawImage(srcImg, 0, 0);
  if (!skin || skin.id === "kage_cyan") return c;

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [ar, ag, ab] = skin.accentRgb;
  const tint = skin.armorTint;
  const lift = skin.armorLift || 1;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 8) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    // Cyan neon visor & armor trim pixels (b & g dominate r) -> shift cleanly to skin accent color!
    const isCyanAccent = (b > r + 24 && g > r + 14) || (isGlow && b > r + 16);
    if (isCyanAccent) {
      const lum = clamp((r * 0.25 + g * 0.5 + b * 0.25) / 220, 0.35, 1.35);
      const hot = clamp((minC - 160) / 95, 0, 1); // preserve blazing white core!
      const tr = clamp(Math.round(ar * lum * (1 - hot) + 255 * hot), 0, 255);
      const tg = clamp(Math.round(ag * lum * (1 - hot) + 255 * hot), 0, 255);
      const tb = clamp(Math.round(ab * lum * (1 - hot) + 255 * hot), 0, 255);
      d[i] = tr; d[i + 1] = tg; d[i + 2] = tb;
    } else if (!isGlow && sat < 0.26 && tint) {
      // Metallic armor plates: blend smoothly toward skin's armor material (e.g. titanium white / carbon crimson)
      const baseLum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const lifted = clamp(baseLum * lift, 0, 1);
      const mix = lift > 1.1 ? 0.52 : 0.36;
      d[i] = clamp(Math.round(r * lift * (1 - mix) + tint[0] * lifted * mix), 0, 255);
      d[i + 1] = clamp(Math.round(g * lift * (1 - mix) + tint[1] * lifted * mix), 0, 255);
      d[i + 2] = clamp(Math.round(b * lift * (1 - mix) + tint[2] * lifted * mix), 0, 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

export class SpriteBank {
  constructor() {
    this.entries = new Map();
    this.skinCache = new Map(); // `${key}:${skinId}` -> wrapper entry
    this.loadedCount = 0;
    this.totalCount = SPRITE_KEYS.length * 2;
    this.activeSkinId = skinStore.data.active;
    skinStore.listeners.add(d => {
      this.activeSkinId = d.active;
      // Clear DIY custom skin cache entries whenever user edits custom RGB colors
      for (const k of this.skinCache.keys()) {
        if (k.endsWith(":custom_diy")) this.skinCache.delete(k);
      }
    });
    this._preloadAll();
    this._bootAddonOnce();
  }

  _bootAddonOnce() {
    if (typeof window === "undefined" || window.__STARBLADE_ADDON_BOOTED__) return;
    window.__STARBLADE_ADDON_BOOTED__ = true;
    import("./desktop-addon.js")
      .then(mod => mod.initStarbladeAddon?.())
      .catch(() => {});
  }

  _preloadAll() {
    for (const key of SPRITE_KEYS) {
      const entry = {
        key,
        ready: false,
        glowReady: false,
        img: new Image(),
        glow: new Image(),
        white: null,
        frost: null,
        gold: null,
        cyan: null,
        crimson: null,
        violet: null,
      };
      this.entries.set(key, entry);

      entry.img.onload = () => {
        entry.white = makeTintCanvas(entry.img, "#ffffff");
        entry.frost = makeTintCanvas(entry.img, "#7dd3fc");
        entry.gold = makeTintCanvas(entry.img, "#f5c451");
        entry.cyan = makeTintCanvas(entry.img, "#38f2ff");
        entry.crimson = makeTintCanvas(entry.img, "#ff3b6b");
        entry.violet = makeTintCanvas(entry.img, "#c084fc");
        entry.ready = true;
        this.loadedCount++;
      };
      entry.img.onerror = () => {
        this.loadedCount++;
      };
      entry.img.src = `assets/sprites/${key}.png`;

      entry.glow.onload = () => {
        entry.glowReady = true;
        this.loadedCount++;
      };
      entry.glow.onerror = () => {
        this.loadedCount++;
      };
      entry.glow.src = `assets/sprites/${key}-glow.png`;
    }
  }

  getRaw(key) {
    const e = this.entries.get(key);
    return e && e.ready ? e : null;
  }

  getHero(weaponId = "katana", side = "a", skinId = this.activeSkinId) {
    const prefix = HERO_WEAPON_PREFIX[weaponId] || "hero";
    const resolvedKey = `${prefix}_${side === "b" ? "b" : "a"}`;
    const base = this.getRaw(resolvedKey) || this.getRaw(`hero_${side === "b" ? "b" : "a"}`);
    if (!base) return null;
    if (!skinId || skinId === "kage_cyan") return base;

    const cacheKey = `${base.key}:${skinId}`;
    const cached = this.skinCache.get(cacheKey);
    if (cached) {
      // Populate skinned glow once glow image finishes loading
      if (!cached.glowReady && base.glowReady) {
        cached.glow = bakeSkinnedCanvas(base.glow, getSkin(skinId), true);
        cached.glowReady = true;
      }
      return cached;
    }

    const skin = getSkin(skinId);
    const wrapped = {
      ...base,
      img: bakeSkinnedCanvas(base.img, skin, false),
      glow: base.glowReady ? bakeSkinnedCanvas(base.glow, skin, true) : base.glow,
      glowReady: base.glowReady,
      cyan: makeTintCanvas(base.img, skin.accentHex),
    };
    this.skinCache.set(cacheKey, wrapped);
    return wrapped;
  }

  getEnemy(type) {
    return this.getRaw(type);
  }

  getProp(kind) {
    return this.getRaw(kind);
  }

  // Backward-compatible lookup used by game.js!
  // Automatically resolves active Weapon + Armor Skin for "hero_a" / "hero_b".
  get(key) {
    if (key === "hero_a" || key === "hero_b") {
      const side = key === "hero_b" ? "b" : "a";
      const activeWeapon = (typeof window !== "undefined" && window.__STARBLADE__?.weapon?.id) || "katana";
      return this.getHero(activeWeapon, side, this.activeSkinId);
    }
    return this.getRaw(key);
  }

  isAllReady() {
    return this.loadedCount >= this.totalCount;
  }
}
