// 街头混混：雨港和集市街上的「突击虫」画成人。只换样子，种类、血量、出招时机和受击范围都不变，别处照旧是虫
import { dark, gold, paintUnit, pearl } from "./field-art.js";
import { walker } from "./foe-art.js";

const STREETS = new Set(["harbor", "market"]); // 城里有人住的这两个区
const STEEL = "#8b96ad", WOOD = "#a8703f";

// 手里拿的都从手心往外画，起手和挥出去由 walker 转手腕
function pipe({ plate, facet, line }) {
  plate("M-6 -3L22 -10L24 -4L-5 4Z", STEEL);
  facet("M-4 -2L21 -9L22 -7L-3 0Z", pearl);
  plate("M20 -14L29 -15L30 -1L22 -2Z", "#5c6780");
  line("M23 -12L25 -4M3 -5L4 1", dark, 1.6);
}
function bat({ plate, facet, line }) {
  plate("M-6 -2L9 -6L25 -15L32 -11L30 -5L12 1L-5 3Z", WOOD);
  facet("M9 -5L25 -14L29 -11L12 -3Z", "#d39a5f");
  line("M-3 -2L-2 2M1 -3L2 1M5 -4L6 0", pearl, 1.8);
}
function wrench({ plate, facet, line }) {
  plate("M-6 -2L16 -7L18 -14L25 -15L23 -9L28 -7L32 -11L32 -3L24 2L17 -1L-5 4Z", STEEL);
  facet("M-3 -1L16 -6L18 -4L-2 1Z", pearl);
  line("M20 -5L25 -3", gold, 2);
}

const GANG = [
  { hat: "band", hand: pipe, body: "#3b2431", coat: false },
  { hat: "mohawk", hand: bat, body: "#2c2a40", coat: false },
  { hat: "hood", hand: wrench, body: "#38302a", coat: true },
].map(({ hat, hand, body, coat }, i) => {
  const model = q => walker(q, hat, hand, coat), colors = { trim: "#ff3b6b", glow: "#ffd5dd", body }; // 身上那道红和别处的突击虫一样，一眼认得出是敌人
  return { size: 76, draw: (g, e, time, bloom) => paintUnit(g, { ...e, type: `thug-${i}` }, time, bloom, model, colors) };
});

/** 这个敌人在街上该画成谁；照原来的画就是 null。第一次看到他时站在哪个区，就一直是那个样子 */
export function streetLook(world, e) {
  if (e.type !== "rusher" || world?.map?.id !== "city") return null;
  e.thug ??= STREETS.has(world.map.area(e.x, e.y)) ? 1 + Math.floor(Math.abs(e.x * 0.37 + e.y * 0.73)) % GANG.length : 0;
  return GANG[e.thug - 1] ?? null;
}
