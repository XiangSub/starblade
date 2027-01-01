// Shared graphic language for narrative frames, street dialogue and mission cards.
import { actionLabel, inputText, padName } from "../settings.js";

export const FONT = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
export const CYAN = "#68f3ff", GOLD = "#ffcf66", MINT = "#6cf3c7";
const INK = "#050918", PAPER = "#edf6ff";

function shape(c, points, fill, stroke, weight = 1) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(); }
}

function slash(c, x, y, w, h, fill, skew = 7) {
  shape(c, [[x + skew, y], [x + w, y], [x + w - skew, y + h], [x, y + h]], fill);
}

function frame(c, w, h, accent, cut) {
  const outline = [[0, 0], [w, 0], [w, h - cut], [w - cut, h], [0, h]];
  c.lineJoin = "round";
  shape(c, outline, "#080e20f8", INK, 4);
  shape(c, outline, "#0c1427", "#344862", 1);
  c.fillStyle = accent;
  c.fillRect(0, 0, 3, h);
  c.fillRect(0, 0, Math.min(78, w / 3), 2);
  shape(c, [[w, h - cut], [w - cut, h], [w - cut - 6, h], [w, h - cut - 6]], accent);
}

function keycap(c, key, x, y, color, max = 84) {
  c.font = `800 12px ${FONT}`;
  const w = Math.min(max, Math.ceil(c.measureText(key).width) + 16);
  c.fillStyle = "#15243c"; c.strokeStyle = "#445978"; c.lineWidth = 1;
  c.beginPath(); c.roundRect(x, y, w, 22, 4); c.fill(); c.stroke();
  c.fillStyle = color; c.textAlign = "center";
  c.fillText(key, x + w / 2, y + 11.5, w - 8);
  c.textAlign = "left";
  return w;
}

export function drawSpeech(c, { width, height, image, name, lines, accent, index, count, opening }) {
  const portrait = 174, inset = 28, tx = portrait + 17, tagH = 26, tagY = 16;
  c.save();
  c.textAlign = "left"; c.textBaseline = "middle";
  frame(c, width, height, accent, 20);

  // A diagonal crop uses the same actual portrait as the loadout and combat HUD.
  c.save();
  shape(c, [[3, 2], [portrait, 2], [portrait - inset, height - 2], [3, height - 2]], "#15233b");
  c.clip();
  if (image) {
    const size = Math.max(portrait, height);
    c.drawImage(image, -inset * 0.27, (height - size) / 2, size, size);
  }
  c.restore();
  slash(c, portrait - inset - 5, 2, inset + 6, height - 4, INK, inset);
  slash(c, portrait - inset, 2, inset + 3, height - 4, accent, inset);

  c.font = `900 15px ${FONT}`;
  const tagW = Math.ceil(c.measureText(name).width) + 30;
  slash(c, tx - 3, tagY, tagW, tagH, accent);
  c.fillStyle = INK; c.fillText(name, tx + 11, tagY + tagH / 2);
  for (let i = 0; i < 3; i++) {
    slash(c, tx + tagW + i * 7, tagY, 11, tagH, i ? "#344962" : "#60738e");
  }
  if (count) {
    const end = width - 73;
    for (let i = 0; i < count; i++) {
      slash(c, end - (count - i) * 19, tagY + tagH / 2 - 3, 17, 6,
        i <= index ? accent : "#30415d", 3);
    }
    c.font = `800 13px ${FONT}`; c.textAlign = "right"; c.fillStyle = PAPER;
    c.fillText(`${index + 1} / ${count}`, width - 24, tagY + tagH / 2);
    c.textAlign = "left";
  }
  c.fillStyle = PAPER;
  c.font = `600 19px ${FONT}`;
  const y = lines.length === 1 ? 81 : 68;
  lines.forEach((line, i) => c.fillText(line, tx, y + i * 27, width - tx - 24));

  const top = height - 37;
  let x = tx;
  for (const key of padName("confirm") ? [padName("confirm")] : ["空格", "回车", "左键"]) x += keycap(c, key, x, top, accent) + 6;
  c.fillStyle = "#b6c8e2"; c.font = `600 13px ${FONT}`;
  c.fillText("下一句", x + 3, top + 11);
  x += 76;
  x += keycap(c, inputText("Esc"), x, top, accent) + 8;
  c.fillStyle = "#b6c8e2"; c.font = `600 13px ${FONT}`;
  c.fillText(opening ? "跳过开场" : "跳过对白", x, top + 11);
  c.restore();
}

// 路过时听见的话。只是一行字幕，没有框也没有头像，不会让人以为要按键翻页。x 是正中间，full 是整句，边打字边出也不会左右晃
export function drawSubtitle(c, { x, y, width, name, text, full = text, accent }) {
  c.save();
  c.font = `700 19px ${FONT}`; c.textAlign = "left"; c.textBaseline = "middle"; c.lineJoin = "round";
  const who = `${name}：`, lead = c.measureText(who).width, total = lead + c.measureText(full).width, k = Math.min(1, width / total);
  c.translate(x - total * k / 2, y); c.scale(k, k);
  c.strokeStyle = "#050918e0"; c.lineWidth = 5;
  c.strokeText(who, 0, 0); c.strokeText(text, lead, 0);
  c.fillStyle = accent; c.fillText(who, 0, 0);
  c.fillStyle = PAPER; c.fillText(text, lead, 0);
  c.restore();
}

export function drawControls(c, w, h, alpha, rightName = "兵器右键") {
  const move = [...new Set(["up", "left", "down", "right"].map(actionLabel))].join("");
  const items = [[move, "移动"], [inputText("左键"), "挥刃"], [inputText("右键"), rightName],
    [actionLabel("dash"), "冲刺"], [actionLabel("sprint"), "加速跑"], [actionLabel("map"), "地图"], [actionLabel("journal"), "委托"]];
  c.save();
  c.textBaseline = "middle"; c.font = `800 12px ${FONT}`;
  const widths = items.map(([key]) => Math.min(78, Math.ceil(c.measureText(key).width) + 16));
  c.font = `700 13px ${FONT}`;
  const words = items.map(([, action]) => c.measureText(action).width);
  const box = widths.reduce((sum, v, i) => sum + v + words[i] + 26, 20);
  c.translate(w / 2, h - 129);
  const scale = Math.min(1, (w - 550) / box);
  c.scale(Math.max(0.72, scale), Math.max(0.72, scale));
  c.translate(-box / 2, 0);
  c.globalAlpha *= alpha;
  frame(c, box, 40, CYAN, 10);
  let x = 14;
  items.forEach(([key, action], i) => {
    x += keycap(c, key, x, 9, CYAN, widths[i]) + 6;
    c.font = `700 13px ${FONT}`; c.fillStyle = PAPER; c.fillText(action, x, 20);
    x += words[i] + 20;
  });
  c.restore();
}

export function objectiveFrame(c, width, height, color, compact) {
  frame(c, width, height, color, 11);
  if (compact) return;
  // The top field and the angular corner align with the health panel above.
  shape(c, [[4, 2], [width - 1, 2], [width - 1, 57], [4, 57]], "#13223a");
  c.fillStyle = "#324462"; c.fillRect(4, 57, width - 5, 1);
  for (let i = 0; i < 3; i++) slash(c, width - 40 + i * 8, 44, 10, 9, "#304564", 5);
}
