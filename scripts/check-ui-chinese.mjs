// 界面文字和街头对手检查。node scripts/check-ui-chinese.mjs
// 规则：大字、战斗字、提示、按钮和小标题一律中文；英文只留给标志、地名、兵器名和歌名的小副标题（en 字段）
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ALLOWED = new Set(["STARBLADE", "ABYSSAL", "OVERDRIVE", "ESC", "WASD", "FPS", "JSON", "PNG", "DIY", "RGB", "TAB", "SSS", "NPC"]);
const SUBTITLE = /\ben\s*[:=]/; // 英文副标题字段
const LOGO = /STARBLADE · (FROST SEA|FORGE DYNASTY) EDITION/;
// 缩写和单位也要说中文：生命、级、连击、拍/分；距离用「米」（10 像素算 1 米，和箭头上的一致），时间用「秒」「毫秒」
const ABBREVIATION = /(?<![A-Z_])(HP|HITS?|BPM|DPS)(?![A-Z_])|\bL[Vv]\b|[\d}] ?(px|ms|s|m)(?=[\u4e00-\u9fff，。；：、）!！]| ?· | [\u4e00-\u9fff])/;
const abbreviated = text => /[\u4e00-\u9fff]|^(HP|HITS?)$|\bL[Vv]\.? ?[\d$]/.test(text) && ABBREVIATION.test(text.replace(/<[^>]*>/g, " ")) || /\$\{[^{}]*\} ?(BPM|HP|HITS?|ms|m)$/.test(text.trim()) || /^ ?(BPM|HP|ms)$/.test(text);
const filesIn = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? filesIn(path.join(dir, e.name)) : e.name.endsWith(".js") ? [path.join(dir, e.name)] : []));
const english = text => (text.replace(/\$\{[^}]*\}/g, " ").match(/\b[A-Z]{3,}\b/g) || []).filter(word => !ALLOWED.has(word));

const found = [];
for (const file of filesIn(path.join(ROOT, "src"))) {
  fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line) || /状态: mode=/.test(line)) return; // 后一种是给开发者复制的诊断信息
    for (const { 1: a, 2: b, 3: c, index } of line.matchAll(/"([^"]*)"|`([^`]*)`|>([^<>]+)</g)) {
      const text = a ?? b ?? c ?? "", words = english(text.replace(LOGO, ""));
      if (abbreviated(text)) found.push(`${path.relative(ROOT, file)}:${i + 1} 缩写或单位：${text.slice(0, 60)}`);
      // 单个词又没有中文，多半是代码里的代号；带空格或中文的才是给人看的
      const shown = /[\u4e00-\u9fff]/.test(text) || /[A-Z]{3,}[ ·/]/.test(text) && !/[{}();=\[\]?]/.test(text.replace(/\$\{[^}]*\}/g, ""));
      if (words.length && shown && !SUBTITLE.test(line.slice(Math.max(0, index - 8), index + 1))) found.push(`${path.relative(ROOT, file)}:${i + 1} ${words.join(" ")}`);
    }
  });
}
const page = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, "");
for (const [, text] of page.matchAll(/>([^<>]+)</g)) if (english(text).length || abbreviated(text.trim())) found.push(`index.html ${text.trim()}`);
assert.deepEqual(found, [], `界面里还有英文：\n${found.join("\n")}`);

// 五位街头对手：每个约战事件都有自己的样子，头像也是同一个人画的
const { STREET_DUELS } = await import("../src/portraits.js"), { DUEL_LOOKS, duelMoves } = await import("../src/content/duelists.js");
const builder = fs.readFileSync(path.join(ROOT, "scripts/build-portraits.mjs"), "utf8");
assert.deepEqual(STREET_DUELS.map(d => d.style).sort(), [...DUEL_LOOKS].sort(), "对手名录和画法对不上");
for (const duel of STREET_DUELS) assert.ok(builder.includes(`${duel.id}: ["duelist:${duel.style}"]`), `${duel.name} 的头像不是用场上的本人画的`);
assert.equal(new Set(DUEL_LOOKS.map(look => JSON.stringify(duelMoves({ look })))).size, DUEL_LOOKS.length, "有两位对手打法一样");
console.log("界面文字和街头对手检查通过");
