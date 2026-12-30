// 第一章两次进店用同一套回执。领取或购买后，先让玩家看清效果与去向。
import { iconSvg } from "../icons.js";

export function showReceipt(root, { id, label, item, title, effect, next, leave, more, onLeave, onMore }) {
  root.innerHTML = `
    <div class="keeper-label">${label}</div>
    <h3>${iconSvg(item.icon)}${title}</h3>
    <p role="status">${effect}</p>
    <p>下一站 · ${next}</p>
    <div class="keeper-actions">
      <button type="button" class="keeper-return" id="${id}-return">${leave}</button>
      <button type="button" id="${id}-more">${more}</button>
    </div>
  `;
  const back = root.querySelector(".keeper-return");
  back.addEventListener("click", onLeave);
  root.querySelector(`#${id}-more`).addEventListener("click", onMore);
  back.focus({ preventScroll: true });
}

// 点击后货架会重排，双击的第二下不能落在新的购买、离开或继续按钮上。
export function guardRepeatClicks(panel) {
  for (const event of ["mousedown", "click"]) panel.addEventListener(event, e => {
    if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  panel.addEventListener("keydown", e => {
    if (e.repeat && e.key === "Enter") e.preventDefault();
  }, true);
}
