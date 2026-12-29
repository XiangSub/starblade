// 商店和铁匠铺左边的大立绘：和街上站着的是同一个人，按海报尺寸重画一遍，放大也不糊
import { FOLK } from "./city-data.js";
import { drawFolk } from "./folk.js";

const WIDTH = 1000, HEIGHT = 1060;
const SCALE = 11.4; // 街上小人的单位放大到海报
const FOOT_Y = 700; // 小人原点在画布里的高度，帽尖和武器都不出界
const POSE = 0.5;

const posters = new Map();

/** @param {string} id FOLK 里的人物 @returns {string} 透明底 PNG 的 data URL */
export function keeperPoster(id) {
  if (!posters.has(id)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
    const g = canvas.getContext("2d");
    g.translate(WIDTH / 2, FOOT_Y);
    g.scale(SCALE, SCALE);
    drawFolk(g, { ...FOLK[id], x: 0, y: 0 }, POSE, id, 1);
    posters.set(id, canvas.toDataURL("image/png"));
  }
  return posters.get(id);
}
