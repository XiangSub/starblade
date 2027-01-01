import { iconSvg } from "./icons.js";
import { drawPilot, drawRelic, mounts } from "./title-art.js";

const byId = id => document.getElementById(id);

function clear(canvas) {
  const c = canvas.getContext("2d");
  c.resetTransform();
  c.clearRect(0, 0, canvas.width, canvas.height);
  return c;
}

// 斜放着的兵器立绘。双刃和重拳画一对
export function paintRelic(canvas, { id, color }) {
  const relic = clear(canvas);
  const { center, length } = mounts[id] || mounts.katana;
  relic.translate(440, 380);
  relic.rotate(id === "bow" ? 0.36 : -0.62);
  const paired = id === "daggers" || id === "gauntlets";
  const scale = (paired ? 595 : 850) / length;
  if (paired) {
    relic.save();
    relic.translate(66, -108);
    relic.scale(scale, scale);
    relic.translate(-center, 0);
    drawRelic(relic, id, color);
    relic.restore();
    relic.translate(-66, 108);
  }
  relic.scale(scale, scale);
  relic.translate(-center, 0);
  drawRelic(relic, id, color);
}

let paintedKey;
export function paintLoadout(hero) {
  const key = hero.portraitId;
  if (key === paintedKey) return false;
  paintedKey = key;
  const pilot = clear(byId("pilot-poster"));
  pilot.translate(927, 32);
  pilot.scale(-1, 1);
  drawPilot(pilot, hero);

  paintRelic(byId("relic-poster"), hero.weapon);
  return true;
}

// The combat icons identify skills. Use equipment silhouettes in the picker.
const equipment = {
  katana: "M3 26L9 20L6 17L8 15L11 18Q22 10 29 2L28 8L14 21L17 24L15 26L12 23L6 29Z",
  daggers: "M1 22L6 17L3 14L5 12L8 15L15 6L22 3L19 10L11 18L13 20L11 22L9 20L4 25Z M10 28L16 22L14 20L16 18L18 20L25 12L31 10L28 17L21 23L23 25L21 27L19 25L13 31Z",
  lance: "M2 27L17 13L13 12L21 6L31 1L26 12L20 19L19 15L5 30Z",
  scythe: "M2 28L20 10L12 4Q27 4 29 27Q25 16 22 13L5 31Z",
  gauntlets: "M3 22L4 11L7 10L7 16L9 16L9 6H13V14H15V4H19V14H21V6H25V15H27V9H30V19L24 25V29H10V26Z",
  chakram: "M16 1L26 3L22 5Q29 8 30 16L28 26L26 22Q22 29 16 30L5 28L10 26Q2 22 1 16L4 5L6 10Q9 3 16 1Z M7 16A9 9 0 1 0 25 16A9 9 0 1 0 7 16Z",
};

export function equipmentIcon(weapon) {
  const d = equipment[weapon.id];
  return d ? `<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>` : iconSvg(weapon.id);
}

export function bindTitleMenu(game, secondaryOpen) {
  const armory = byId("armory-overlay");
  const records = byId("records-overlay");
  const body = armory.querySelector(".meta-body");
  const more = byId("armory-more");
  const stage = armory.querySelector(".loadout-stage");
  const inExtras = () => body.scrollTop >= stage.offsetHeight / 2;
  const updateMore = () => {
    const label = inExtras() ? "角色与兵器 ↑" : "强化与玩法 ↓";
    if (more.textContent !== label) more.textContent = label;
  };
  more.addEventListener("click", () => {
    body.scrollTop = inExtras() ? 0 : stage.offsetHeight;
    updateMore();
  });
  body.addEventListener("scroll", updateMore, { passive: true });

  const all = [...document.querySelectorAll(".title-menu button")];
  const shown = () => all.filter(button => !button.classList.contains("hidden")); // 没有存档时有的按钮不出现，上下键跳过它
  function select(item) {
    for (const button of all) button.classList.toggle("selected", button === item);
  }
  for (const item of all) {
    item.addEventListener("pointermove", e => { if (e.movementX || e.movementY) select(item); }); // 菜单自己挪了位置、鼠标没动的时候不算
    item.addEventListener("focus", () => select(item));
  }
  game.events.on("title", () => select(shown()[0]));
  function closeArmory() {
    armory.classList.add("hidden");
    byId("btn-armory").focus();
  }
  byId("btn-armory-close").addEventListener("click", closeArmory);
  byId("btn-armory-x").addEventListener("click", closeArmory);
  byId("title-hero-badge").addEventListener("keydown", e => {
    if (e.key === "Enter" || e.code === "Space") {
      e.preventDefault();
      e.currentTarget.click();
    }
  });
  window.addEventListener("keydown", e => {
    if (game.mode !== "title" || byId("title-overlay").classList.contains("hidden")) return;
    const dialog = !records.classList.contains("hidden") ? records :
      !armory.classList.contains("hidden") && !secondaryOpen(armory) ? armory : null;
    if (dialog) {
      if (e.code === "Escape") {
        e.preventDefault();
        if (e.repeat) return;
        if (dialog === records) byId("btn-records-close").click();
        else closeArmory();
      } else if (e.code === "Tab") {
        const buttons = [...dialog.querySelectorAll("button:enabled")].filter(b => b.getClientRects().length);
        const first = buttons[0], last = buttons.at(-1);
        if (e.target === (e.shiftKey ? first : last)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      } else if (dialog === armory && e.target.matches?.(".pick-pill") && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const row = e.target.parentElement;
        const options = [...row.children];
        const columns = row.id === "weapon-picker" ? 8 : options.length;
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
        const target = options.indexOf(e.target) + step;
        if (Math.abs(step) > 1 && !options[target]) {
          const rows = [byId("char-picker"), byId("weapon-picker"), byId("diff-picker")];
          const next = rows[(rows.indexOf(row) + Math.sign(step) + rows.length) % rows.length];
          next.querySelector(".active").focus();
        } else {
          options[(target + options.length) % options.length].focus();
        }
      }
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey || secondaryOpen()) return;
    const items = shown(), index = items.findIndex(b => b.classList.contains("selected"));
    if (e.code === "ArrowDown" || e.code === "ArrowUp") {
      e.preventDefault();
      const next = items[(index + (e.code === "ArrowDown" ? 1 : -1) + items.length) % items.length];
      select(next);
      next.focus();
    } else if (e.key === "Enter") {
      if (e.target.closest?.("button,[role=button],input") && !items.includes(e.target)) return;
      e.preventDefault();
      if (!e.repeat) items[Math.max(0, index)].click();
    }
  }, true);
}
