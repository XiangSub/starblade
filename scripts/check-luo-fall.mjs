import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18610";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("http://127.0.0.1:" + port + "/?seed=42");
  await page.waitForFunction(() => window.__STARBLADE__);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const { FOLK } = await import("/src/world/city-data.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player, ab = w.abyssFall;
    const check = (ok, why) => { if (!ok) throw Error(why); };
    (w.guide.skipIntro(), w.lesson.finish()); w.skipAreaEntry(); g.enemies = []; g.bullets = [];
    const step = count => { for (let i = 0; i < count; i++) g._stepPlaying(1 / 120); };
    Object.assign(p, { x: FOLK.luo.x, y: FOLK.luo.y + 60, vx: 0, vy: 0 });
    const { stepIndex } = await import("/src/world/chapter-ids.js");
    const line = () => document.getElementById("sbdlg-text").textContent;
    const oldStep = w.save.ch1Step, startShards = g.meta.data.shards;
    w.save.ch1Step = stepIndex("luo");
    for (const option of [0,1,2]) {
      w.save.met = false; w.talkAt = 1;
      w.dialogue.openNpc("luo");
      check(!w.save.met, "conversation advanced on opening");
      w.dialogue.pickOption(option);
      check(line().includes("箭头") && line().includes("老陈"), "第一次见阿洛后没有说去哪 " + option);
      check(document.getElementById("sbdlg-close").textContent.includes("结束对话"), "缺少返回提示");
      w.dialogue.close();
      check(w.save.met && w.talkAt === -1, "Luo option " + option);
      check(JSON.parse(localStorage.getItem("starblade_adventure_v1")).met, "meeting not saved");
    }
    check(g.meta.data.shards === startShards + 35 && p.energy === 100, "补给没有到账");
    w.dialogue.openNpc("luo"); w.dialogue.pickOption(2); w.dialogue.close();
    check(g.meta.data.shards === startShards + 35, "重复领取了补给");
    w.save.bought.armor_plate = 1;
    w.dialogue.openNpc("luo"); w.dialogue.pickOption(0);
    check(line().includes("灯笼主街"), "已买装备还要重复购买");
    w.dialogue.close(); delete w.save.bought.armor_plate;
    for (const [id, goal] of [["smith", "老铁"], ["docks", "仓库"], ["forge_elite", "重甲"]]) {
      w.save.ch1Step = stepIndex(id);
      w.dialogue.openNpc("luo"); w.dialogue.pickOption(0);
      check(line().includes(goal), "阿洛指错路 " + id); w.dialogue.close();
    }
    const space = () => { for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "Space", bubbles: true })); const dashes = g.buffers.dash > 0; g.buffers.dash = 0; return dashes; };
    w.save.known = [...w.save.known, "quests"]; // 委托按钮要到熔炉那一步才出现
    // 听完开场白直接走，或者从对话里点开委托板，都算找到他了，目标要往下走
    for (const [how, leave] of [["按 Esc 离开", () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true }))], ["点了支线委托", () => document.getElementById("sbdlg-quests").click()]]) {
      w.save.met = false; w.save.ch1Step = stepIndex("luo"); w.dialogue.openNpc("luo"); leave(); w.sideQuests.toggleBoard(false);
      check(!w.dialogue.open && w.save.met, `见过阿洛却不算：${how}`); check(!space(), `${how}以后多按的空格变成了冲刺`);
      step(400); check(w.story.current.id === "shop", `${how}以后目标还是「${w.story.current.title}」`); check(space(), "说完话过了半秒，空格还是不能冲刺");
    }
    w.save.met = false; w.dialogue.openNpc("teahouse"); w.dialogue.close(); check(!w.save.met, "跟别人说话也算见过阿洛"); w.save.met = true;
    w.save.ch1Step = oldStep;
    // 拿雨钥匙之后再问一次，不能跳过商店直接让人去熔炉。按键跟随重绑。
    const { settingsStore } = await import("/src/settings.js");
    settingsStore.setKeybind("map", "KeyG");
    const oldKeys = w.save.keys;
    w.save.keys = ["harbor"];
    w.dialogue.openNpc("luo");
    check(line().includes("老陈"), "阿洛没有指向商店");
    w.dialogue.pickOption(0);
    check(line().includes("按 G 打开大地图"), "阿洛仍在提示默认地图键");
    w.dialogue.close();
    w.shop.setProximity(true);
    check(document.getElementById("sbmkt-prompt").textContent.includes("[M]"), "商店交互提示没换键");
    w.shop.setProximity(false);
    w.save.known = [...w.save.known, "trialGate"]; // 第一章做完才亮，这里只查按键
    w.trialGate.setProximity("gate");
    check(document.getElementById("sbtg-prompt").textContent.includes("[M]"), "试炼门交互提示没换键");
    w.trialGate.setProximity(null);
    settingsStore.setKeybind("burst", "KeyV");
    p.energy = 0;
    w.dialogue.openNpc("skewer"); w.dialogue.pickOption(0);
    check(p.energy === 45 && line().includes("按 V") && !line().includes("满格"), "烤串补充量或爆发按键不对");
    w.dialogue.close();
    settingsStore.resetKeybinds();
    w.save.keys = oldKeys;
    w.save.met = false;
    step(120);
    const prior = w.talkAt;
    w.mapOpen = true; step(120); w.mapOpen = false;
    check(prior > 0 && prior === w.talkAt, "map consumed a line");
    step(1740);
    check(w.save.met, "ambient conversation did not complete");

    for (const knock of [false,true]) {
      g.hitstop = 0; g.timeScale = 0.32; g.slowMoTimer = 2;
      ab.reset(); g._clearInputs();
      Object.assign(p, { x: 1680, y: 1654, safeX: 1680, safeY: 1654, hp: 100, maxHp: 100,
        invuln: 0, hitFlash: knock ? 0.2 : 0, vx: 0, vy: knock ? -340 : 0, dashTimer: 0, dashes: 2 });
      if (!knock) { g.keys.add("KeyW"); g.buffers.dash = 0.14; }
      step(18); g.keys.clear();
      const hp = p.hp;
      // 掉一次扣 2%–8%：监狱那种窄路上难免掉几次，扣到 14% 时整段路会突然难好几倍
      check(ab.playerFall && hp <= 98 && hp >= 92, "missing fall or wrong cost, knock=" + knock + " hp=" + hp);
      step(70);
      check(!ab.playerFall && hp === p.hp && w.map.walkable(p.x, p.y, p.r) &&
        Math.hypot(p.x - 1680, p.y - 1654) < 55, "unsafe return");
    }
  });
  assert.deepEqual(errors, []);
  console.log("Luo branches, saved progress, map pause, slow-motion dash and knockback returns passed");
} finally {
  await browser?.close();
  server.kill();
}
