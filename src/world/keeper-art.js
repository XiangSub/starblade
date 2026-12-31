// 对话、商店和修刀铺左边的大立绘：住民的半身像，画法和主角的立绘一样，见 folk-bust.js
import { drawBust } from "./folk-bust.js";

const WIDTH = 1000, HEIGHT = 1060;

const posters = new Map();

/** @param {string} id FOLK 里的人物 @returns {string} 透明底 PNG 的 data URL */
export function keeperPoster(id) {
  if (!posters.has(id)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
    const g = canvas.getContext("2d");
    drawBust(g, id);
    posters.set(id, canvas.toDataURL("image/png"));
  }
  return posters.get(id);
}
