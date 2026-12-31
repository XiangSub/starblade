// V0090 立绘与头像统一解析：角色 × 兵器 × 涂装 -> 独立英雄图；16 首领 / 对决对手 / 竞技场首领各有独立肖像。
// 图片统一放在 assets/portraits，由 scripts/build-portraits.mjs 用标题立绘与对手模型生成；新增或改画角色、兵器、涂装、首领后重跑一次。
import { CHARACTERS, getCharacter, characterStore } from "./characters.js";
import { SKINS, getSkin, skinStore } from "./skins.js";
import { WEAPONS, getWeapon } from "./weapons.js";
import { pilotPortrait } from "./title-art.js";
import { lords } from "./content/lords.js";

export const PORTRAIT_DIR = "assets/portraits";

// A custom paint job has no static file. Keep the current palette only,
// including the finish, so repeated HUD updates never redraw the portrait.
const customPortraits = new Map();
let customPalette;
export function heroPortraitId(charId, weaponId, skinId) {
  const custom = skinId === "custom_diy" ? skinStore.data.custom : null;
  const suffix = custom ? `-${custom.accentHex}-${custom.finish}` : "";
  return `hero-${charId}-${weaponId}-${skinId}${suffix}`;
}
export function heroPortraitPath(charId, weaponId, skinId) {
  if (skinId !== "custom_diy") return `${PORTRAIT_DIR}/${heroPortraitId(charId, weaponId, skinId)}.png`;
  const { accentHex, finish } = skinStore.data.custom;
  const palette = accentHex + finish;
  if (customPalette !== palette) {
    customPalette = palette;
    customPortraits.clear();
  }
  const character = getCharacter(charId), weapon = getWeapon(weaponId);
  const key = character.id + "/" + weapon.id;
  if (!customPortraits.has(key)) {
    const canvas = pilotPortrait({ character, weapon, skin: getSkin(skinId) });
    customPortraits.set(key, canvas.toDataURL("image/png"));
  }
  return customPortraits.get(key);
}

// 换立绘。浏览器会一直挂着上一张，直到新的下载完；网慢的时候就成了别人的脸顶着新名字。
// 所以先收起来，下载好、解码完再露面。没下载到就空着，名牌还在，下次再试
export function swapPortrait(img, src, alt) {
  img.alt = alt;
  if (img.getAttribute("src") === src) return;
  img.style.visibility = "hidden";
  img.src = src;
  img.decode().then(
    () => { img.style.visibility = ""; },
    () => { if (img.getAttribute("src") === src && img.complete) img.removeAttribute("src"); }, // 又换了人也会走到这里，那时不归这次管
  );
}

// 当前出战配置（标题页 / HUD / 星刃中枢 / 对决入场共用同一解析）
export function heroIdentity(game) {
  const character = characterStore.getActive();
  const weaponId = game?.weapon?.id || game?.meta?.data?.selectedWeapon || "katana";
  const weapon = game?.weapon || getWeapon(weaponId);
  const skin = skinStore.getActive();
  return {
    character, weapon, skin,
    portraitId: heroPortraitId(character.id, weapon.id, skin.id),
    portrait: heroPortraitPath(character.id, weapon.id, skin.id),
    name: character.name,
    en: character.en,
    title: character.title,
    sub: `${weapon.name} · ${skin.name}`,
    alt: `${character.name} · ${weapon.name} · ${skin.name}`,
  };
}

// ---------- 对决对手名录 ----------
export const TEMPLE_DUELS = Object.freeze([
  { id: "temple_gate", name: "守门剑客", title: "古寺竹林 · 山门第一战", accent: "#9fe8b8", style: "monk" },
  { id: "temple_shadow", name: "影武者", title: "古寺竹林 · 竹影第二战", accent: "#8fd8c8", style: "shadow" },
  { id: "temple_twin", name: "双剑", title: "古寺竹林 · 山门终战", accent: "#f5c451", style: "twin" },
]);
export const STREET_DUELS = Object.freeze([
  { id: "street_ronin", eventId: "ev_ronin_challenge", name: "流浪浪人", title: "街头游侠剑客", accent: "#38f2ff", style: "ronin" },
  { id: "street_shadow", eventId: "ev_shadow_blade", name: "暗巷影刃", title: "蒙面影刃刺客", accent: "#c084fc", style: "shadow" },
  { id: "street_champ", eventId: "ev_arena_champ", name: "地下拳王", title: "街头格斗冠军", accent: "#ff8a3d", style: "champ" },
  { id: "street_prism", eventId: "ev_prism_duelist", name: "棱镜剑客", title: "追寻强者的剑客", accent: "#ff7ac0", style: "prism" },
  { id: "street_bounty", eventId: "ev_bounty_hunter", name: "赏金猎人", title: "金牌赏金猎人", accent: "#f5c451", style: "bounty" },
]);
export const TRIAL_DUELS = Object.freeze([
  { id: "trial_campaign", modeId: "campaign", name: "十关守门人 · 玄", title: "十关经典战役守关人", accent: "#38f2ff", style: "arbiter" },
  { id: "trial_endless", modeId: "endless", name: "无尽引路人 · 渊", title: "无尽深渊引路人", accent: "#ffd166", style: "seer" },
  { id: "trial_horde", modeId: "horde", name: "狂潮监军 · 烬", title: "永动狂潮监军", accent: "#ff5a78", style: "berserk" },
  { id: "trial_boss_rush", modeId: "boss_rush", name: "首领仲裁者 · 铠", title: "首领连战仲裁者", accent: "#ff9f43", style: "knight" },
  { id: "trial_daily", modeId: "daily", name: "日轮裁判 · 曜", title: "每日试炼裁判", accent: "#5ef2c2", style: "arbiter" },
  { id: "trial_weekly", modeId: "weekly", name: "周轮裁判 · 轮", title: "每周挑战裁判", accent: "#c084fc", style: "seer" },
  { id: "trial_retro", modeId: "retroV1", name: "旧世终端守卫 · 零", title: "1.0 怀旧终端守卫", accent: "#ffd166", style: "retro" },
]);
export const ARENA_BOSSES = Object.freeze({
  astra: { id: "astra", name: "星渊巨像", title: "吞光者", accent: "#f5c451", color: "#ff3b6b" },
  carrier: { id: "carrier", name: "轨道航母", title: "歼星过载", accent: "#38f2ff", color: "#c084fc" },
  twins: { id: "twins", name: "双子棱镜刺客", title: "双影", accent: "#c084fc", color: "#ff3b6b" },
});

const findTemple = id => TEMPLE_DUELS.find(d => d.id === id) || TEMPLE_DUELS[0];
const findStreet = id => STREET_DUELS.find(d => d.id === id || d.eventId === id) || STREET_DUELS[0];
const findTrial = id => TRIAL_DUELS.find(d => d.id === id || d.modeId === id) || TRIAL_DUELS[0];
const findLord = id => lords.find(l => l.id === id) || lords[0];

export function duelPortraitPath(kind, id) {
  if (kind === "lord") return `${PORTRAIT_DIR}/lord-${findLord(id).id}.png`;
  if (kind === "boss") return `${PORTRAIT_DIR}/boss-${(ARENA_BOSSES[id] ? id : "astra")}.png`;
  if (kind === "temple") return `${PORTRAIT_DIR}/duel-${findTemple(id).id}.png`;
  if (kind === "street") return `${PORTRAIT_DIR}/duel-${findStreet(id).id}.png`;
  if (kind === "trial") return `${PORTRAIT_DIR}/duel-${findTrial(id).id}.png`;
  return `${PORTRAIT_DIR}/duel-${TEMPLE_DUELS[0].id}.png`;
}

export function getDuelOpponent(kind, id, extra = {}) {
  let meta;
  if (kind === "lord") {
    const l = findLord(id);
    meta = { id: l.id, name: extra.name || l.name, title: extra.title || l.title, accent: l.color, tag: "区域首领", venue: extra.venue || "裂渊城 · 首领战" };
  } else if (kind === "boss") {
    const b = ARENA_BOSSES[id] || ARENA_BOSSES.astra;
    meta = { id: b.id, name: extra.name || b.name, title: extra.title || b.title, accent: b.accent, tag: "首领", venue: extra.venue || "深空竞技场 · 首领战" };
  } else if (kind === "temple") {
    const d = findTemple(id);
    meta = { ...d, name: extra.name || d.name, tag: "古寺竹林 · 一对一", venue: extra.venue || "古寺竹林 · 一对一" };
  } else if (kind === "street") {
    const d = findStreet(id);
    meta = { ...d, name: extra.name || d.name, tag: "街头切磋", venue: extra.venue || "裂渊城 · 街头切磋" };
  } else {
    const d = findTrial(id);
    meta = { ...d, name: extra.name || d.name, tag: "试炼门守关人", venue: extra.venue || "裂渊试炼门" };
  }
  return { ...meta, tag: meta.tag || "对决对手", path: duelPortraitPath(kind, meta.id), portrait: duelPortraitPath(kind, meta.id) };
}

export const PORTRAIT_ROSTER = Object.freeze({
  characters: CHARACTERS.map(c => c.id),
  weapons: WEAPONS.map(w => w.id),
  skins: SKINS.map(s => s.id),
  lords: lords.map(l => l.id),
  temple: TEMPLE_DUELS.map(d => d.id),
  street: STREET_DUELS.map(d => d.id),
  trial: TRIAL_DUELS.map(d => d.id),
  arenaBosses: Object.keys(ARENA_BOSSES),
});

// 让 Node 构建脚本与浏览器共用同一份完整清单
export function allHeroPortraitIds() {
  const out = [];
  for (const c of CHARACTERS) for (const w of WEAPONS) for (const s of SKINS) out.push(heroPortraitId(c.id, w.id, s.id));
  return out;
}
export function allDuelPortraitFiles() {
  return [
    ...lords.map(l => `lord-${l.id}.png`),
    ...Object.keys(ARENA_BOSSES).map(id => `boss-${id}.png`),
    ...TEMPLE_DUELS.map(d => `duel-${d.id}.png`),
    ...STREET_DUELS.map(d => `duel-${d.id}.png`),
    ...TRIAL_DUELS.map(d => `duel-${d.id}.png`),
  ];
}
export function allHeroPortraitFiles() {
  return allHeroPortraitIds().map(id => `${id}.png`);
}
