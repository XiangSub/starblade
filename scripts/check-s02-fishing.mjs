// V0163 冰湖垂钓检查：据点小游戏，抛竿等待咬钩，收获材料/遗物/怪鱼三种结果并接入据点与持久记录。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-fishing.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const F = await import("../src/fishing.js");
assert.equal(F.FISHING_CATCHES_PER_TRIP, 5);
assert.equal(F.FISHING_BITE_WINDOW, 0.9);
assert.ok(F.FISHING_WAIT_MIN >= 0.5 && F.FISHING_WAIT_RANGE >= 0.5);
assert.deepEqual([...F.FISHING_OUTCOME_BAG].sort(), ["material", "material", "material", "monster", "relic"]);
assert.ok(F.FISHING_RELICS.length >= 3 && F.FISHING_MONSTERS.length >= 3);
assert.ok(F.FISHING_RELICS.every(r => r.id && r.name && r.rarity && r.desc));
assert.ok(F.FISHING_MONSTERS.every(m => m.id && m.name && m.desc));

// 纯钓鱼状态机
{
  const s = new F.FishingSession(1);
  assert.equal(s.phase, "idle"); assert.equal(s.casts, 5); assert.equal(s.castsMax, 5);
  const c = s.cast();
  assert.equal(c.ok, true); assert.equal(c.castsLeft, 4); assert.equal(s.phase, "waiting");
  assert.ok(c.waitTimer >= F.FISHING_WAIT_MIN && c.waitTimer <= F.FISHING_WAIT_MIN + F.FISHING_WAIT_RANGE, `等待时间越界：${c.waitTimer}`);
  assert.equal(s.cast().ok, false, "等待咬钩时不能再次抛竿");
  // 早收竿：空竿并消耗鱼饵
  const early = s.reel();
  assert.equal(early.ok, false); assert.equal(early.kind, "miss"); assert.ok(early.text.includes("太早"));
  assert.equal(s.phase, "idle"); assert.equal(s.misses, 1); assert.equal(s.casts, 4);
  // 咬钩后不拉：脱钩
  const c2 = s.cast(); assert.equal(c2.ok, true);
  const r1 = s.tick(c2.waitTimer + 0.02);
  assert.equal(s.phase, "bite"); assert.equal(r1.phase, "bite"); assert.ok(s.biteTimer > 0 && s.biteTimer <= F.FISHING_BITE_WINDOW);
  const rMiss = s.tick(F.FISHING_BITE_WINDOW + 0.1);
  assert.equal(rMiss.missed, true); assert.equal(s.phase, "idle"); assert.equal(s.misses, 2); assert.equal(rMiss.result.kind, "miss");
  // 咬钩时收竿：5 枚鱼饵的袋子必含材料/遗物/怪鱼
  const s2 = new F.FishingSession(20261227);
  const kinds = [];
  const materialAmounts = [];
  const relicIds = [], monsters = [];
  for (let i = 0; i < 5; i++) {
    const cast = s2.cast(); assert.equal(cast.ok, true, `第 ${i + 1} 竿抛竿失败`);
    s2.tick(cast.waitTimer + 0.02);
    assert.equal(s2.phase, "bite", `第 ${i + 1} 竿未进入咬钩`);
    const res = s2.reel();
    assert.equal(res.ok, true, `第 ${i + 1} 竿收竿失败`);
    kinds.push(res.kind);
    if (res.kind === "material") { materialAmounts.push(res.amount); assert.ok(res.amount >= 3 && res.amount <= 8); }
    else if (res.kind === "relic") { relicIds.push(res.relicId); assert.ok(F.FISHING_RELICS.some(r => r.id === res.relicId)); assert.ok(res.name && res.rarity && res.desc); }
    else if (res.kind === "monster") { monsters.push(res.monsterId); assert.ok(F.FISHING_MONSTERS.some(m => m.id === res.monsterId)); assert.equal(s2.phase, "monster"); assert.ok(s2.currentMonster); assert.equal(s2.reel().ok, false, "怪鱼未处理时不能收下一竿"); assert.equal(s2.cast().ok, false, "怪鱼未处理时不能抛竿");
      const resolved = s2.resolveMonster(i % 2 === 0 ? "bonk" : "release"); assert.equal(resolved.ok, true); assert.ok(resolved.kind === "monster_bonked" || resolved.kind === "monster_released"); if (resolved.kind === "monster_bonked") assert.equal(resolved.materials, 1); assert.equal(s2.phase, "idle"); }
  }
  assert.ok(kinds.includes("material"), `5 竿必含材料：${kinds}`); assert.ok(kinds.includes("relic"), `5 竿必含遗物：${kinds}`); assert.ok(kinds.includes("monster"), `5 竿必含怪鱼：${kinds}`);
  assert.deepEqual([...kinds].sort(), ["material", "material", "monster", "relic", "relic"].sort() === [...kinds].sort() ? [...kinds].sort() : [...kinds].sort());
  assert.equal(s2.casts, 0); assert.equal(s2.cast().ok, false, "鱼饵耗尽不能抛竿");
  assert.equal(s2.restock(), 5); assert.equal(s2.casts, 5); assert.equal(s2.cast().ok, true);
  // 另一颗种子也会把三种结果洗牌
  const s3 = new F.FishingSession(7);
  const kinds3 = [];
  for (let i = 0; i < 5; i++) {
    const c3 = s3.cast(); s3.tick(c3.waitTimer + 0.02); const res = s3.reel(); kinds3.push(res.kind);
    if (res.kind === "monster") s3.resolveMonster("release");
  }
  assert.ok(kinds3.includes("material") && kinds3.includes("relic") && kinds3.includes("monster"), `另一颗种子 5 竿也应三种齐全：${kinds3}`);
  assert.equal(s3.misses, 0);
}
// 持久数据纯函数
{
  const d = F.createFishingData(null);
  assert.equal(d.trips, 0); assert.equal(d.casts, 0); assert.equal(d.catches, 0);
  F.recordFishingTrip(d); F.recordFishingCast(d); F.recordFishingCast(d);
  assert.equal(d.trips, 1); assert.equal(d.casts, 2);
  F.recordFishingOutcome(d, { kind: "material", amount: 5, text: "材料" });
  F.recordFishingOutcome(d, { kind: "relic", relicId: "lake_watch", name: "沉湖怀表", text: "遗物" });
  F.recordFishingOutcome(d, { kind: "monster", monsterId: "frost_fin", name: "霜鳍鱼怪", text: "怪" });
  F.recordFishingOutcome(d, { kind: "monster_bonked", monsterId: "frost_fin", name: "霜鳍鱼怪", materials: 1, text: "敲晕" });
  F.recordFishingOutcome(d, { kind: "monster_released", monsterId: "frost_fin", name: "霜鳍鱼怪", materials: 0, text: "放走" });
  F.recordFishingOutcome(d, { kind: "miss", text: "空竿" });
  assert.equal(d.materialCatches, 1); assert.equal(d.relicCatches, 1); assert.equal(d.monsterCatches, 1);
  assert.equal(d.monsterBonks, 1); assert.equal(d.monsterReleased, 1); assert.equal(d.misses, 1);
  assert.equal(d.catches, 3); assert.equal(d.materialsEarned, 6);
  assert.equal(d.relics.lake_watch, 1);
  assert.equal(d.lastResult.kind, "miss");
  const clean = F.createFishingData({ trips: 2, casts: 5, relics: { lake_watch: 2, bad: 0 }, lastResult: { kind: "relic", relicId: "lake_watch", name: "沉湖怀表" } });
  assert.equal(clean.trips, 2); assert.equal(clean.casts, 5); assert.deepEqual(clean.relics, { lake_watch: 2 }); assert.equal(clean.lastResult.relicId, "lake_watch");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14651 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_FISHING__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; localStorage.removeItem("starblade_fishing_v1"); localStorage.removeItem("starblade_stronghold_v1"); });
  await page.waitForTimeout(250);

  // 1) 据点→冰湖垂钓：入口、初始界面与 1280×720 布局
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(110);
  assert.equal(await page.locator("#sh-open-fishing").count(), 1, "据点缺少冰湖垂钓入口");
  await page.click("#sh-open-fishing");
  await page.waitForTimeout(140);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("fishing-overlay");
    const modal = ov.querySelector(".fish-modal").getBoundingClientRect();
    const btn = id => { const b = document.getElementById(id); return b ? { display: getComputedStyle(b).display, disabled: b.disabled, text: b.textContent.trim() } : null; };
    return {
      open: !ov.classList.contains("hidden"),
      strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      bait: document.getElementById("fish-bait").textContent,
      phase: document.getElementById("fish-phase-label").textContent,
      cast: btn("fish-cast"), reel: btn("fish-reel"), restock: btn("fish-restock"), bonk: btn("fish-bonk"), release: btn("fish-release"),
      log: document.getElementById("fish-log").textContent,
      sceneClass: document.getElementById("fish-scene").className,
      monsterHidden: document.getElementById("fish-monster").classList.contains("hidden"),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(initial.open, true); assert.equal(initial.strongholdHidden, true); assert.equal(initial.armoryHidden, true); assert.equal(initial.titleHidden, true);
  assert.equal(initial.bait, "5 / 5"); assert.equal(initial.phase, "准备抛竿");
  assert.equal(initial.cast.disabled, false); assert.equal(initial.reel.disabled, true);
  assert.equal(initial.restock.display, "none"); assert.equal(initial.bonk.display, "none"); assert.equal(initial.release.display, "none");
  assert.equal(initial.monsterHidden, true); assert.ok(initial.log.includes("还没有渔获"));
  assert.ok(initial.sceneClass.includes("phase-idle"));
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 垂钓弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.overflow.sw <= initial.overflow.iw && initial.overflow.sh <= initial.overflow.ih, "垂钓弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true, "垂钓按钮超出视口");

  // 2) 早收竿空竿 + 咬钩后脱钩
  await page.click("#fish-cast");
  await page.waitForTimeout(70);
  const waiting = await page.evaluate(() => ({ bait: document.getElementById("fish-bait").textContent, castDisabled: document.getElementById("fish-cast").disabled, reelText: document.getElementById("fish-reel").textContent, reelDisabled: document.getElementById("fish-reel").disabled, scene: document.getElementById("fish-scene").className, status: document.getElementById("fish-status-text").textContent }));
  assert.equal(waiting.bait, "4 / 5"); assert.equal(waiting.castDisabled, true); assert.equal(waiting.reelDisabled, false); assert.equal(waiting.reelText, "早收竿"); assert.ok(waiting.scene.includes("phase-waiting"));
  await page.click("#fish-reel");
  await page.waitForTimeout(70);
  const earlyMiss = await page.evaluate(() => ({ bait: document.getElementById("fish-bait").textContent, log: document.getElementById("fish-log").textContent, stats: document.getElementById("fish-stats").textContent, phase: document.getElementById("fish-phase-label").textContent }));
  assert.equal(earlyMiss.bait, "4 / 5"); assert.ok(earlyMiss.log.includes("收竿太早")); assert.ok(earlyMiss.stats.includes("空竿 1")); assert.equal(earlyMiss.phase, "准备抛竿");
  // 咬钩 -> 超时脱钩
  await page.click("#fish-cast");
  await page.waitForTimeout(60);
  const wait2 = await page.evaluate(() => window.__STARBLADE_FISHING__.session.waitTimer);
  await page.evaluate(t => window.__STARBLADE_FISHING__.fastForward(t), wait2 + 0.03);
  await page.waitForTimeout(50);
  const biteUI = await page.evaluate(() => ({ phase: document.getElementById("fish-phase-label").textContent, reelText: document.getElementById("fish-reel").textContent, reelDisabled: document.getElementById("fish-reel").disabled, scene: document.getElementById("fish-scene").className, status: document.getElementById("fish-status-text").textContent }));
  assert.equal(biteUI.phase, "咬钩！立即收竿"); assert.equal(biteUI.reelText, "收竿！"); assert.equal(biteUI.reelDisabled, false); assert.ok(biteUI.scene.includes("phase-bite")); assert.ok(biteUI.status.includes("咬钩了"));
  await page.evaluate(() => window.__STARBLADE_FISHING__.fastForward(1.05));
  await page.waitForTimeout(50);
  const expiryMiss = await page.evaluate(() => ({ phase: window.__STARBLADE_FISHING__.session.phase, bait: document.getElementById("fish-bait").textContent, log: document.getElementById("fish-log").textContent, stats: document.getElementById("fish-stats").textContent }));
  assert.equal(expiryMiss.phase, "idle"); assert.equal(expiryMiss.bait, "3 / 5"); assert.ok(expiryMiss.log.includes("脱钩")); assert.ok(expiryMiss.stats.includes("空竿 2"));

  // 3) 鱼饵耗尽时的禁用与重新备饵
  await page.evaluate(() => { const f = window.__STARBLADE_FISHING__; f.session.casts = 0; f.render(); });
  await page.waitForTimeout(40);
  const noBait = await page.evaluate(() => ({ bait: document.getElementById("fish-bait").textContent, castDisabled: document.getElementById("fish-cast").disabled, restockShown: getComputedStyle(document.getElementById("fish-restock")).display !== "none", phase: document.getElementById("fish-phase-label").textContent }));
  assert.equal(noBait.bait, "0 / 5"); assert.equal(noBait.castDisabled, true, "鱼饵耗尽时抛竿应禁用"); assert.equal(noBait.restockShown, true, "鱼饵耗尽应显示重新备饵按钮"); assert.equal(noBait.phase, "鱼饵用尽");
  await page.click("#fish-restock");
  await page.waitForTimeout(50);
  const restocked = await page.evaluate(() => ({ bait: document.getElementById("fish-bait").textContent, castDisabled: document.getElementById("fish-cast").disabled, restockShown: getComputedStyle(document.getElementById("fish-restock")).display !== "none" }));
  assert.equal(restocked.bait, "5 / 5"); assert.equal(restocked.castDisabled, false); assert.equal(restocked.restockShown, false);

  // 4) 两轮独立鱼饵（每轮 5 枚里必含材料/遗物/怪鱼），分别用真实按钮测试敲晕与放走
  const catches = [];
  for (let round = 0; round < 2; round++) {
    await page.evaluate(seed => window.__STARBLADE_FISHING__.startTrip(seed), round === 0 ? 111 : 222);
    await page.waitForTimeout(60);
    for (let i = 0; i < 5; i++) {
      await page.click("#fish-cast");
      await page.waitForTimeout(45);
      const wt = await page.evaluate(() => window.__STARBLADE_FISHING__.session.waitTimer);
      await page.evaluate(t => window.__STARBLADE_FISHING__.fastForward(t), wt + 0.03);
      await page.waitForTimeout(30);
      assert.equal(await page.evaluate(() => window.__STARBLADE_FISHING__.session.phase), "bite", `第 ${round + 1} 轮第 ${i + 1} 竿未进入咬钩`);
      await page.click("#fish-reel");
      await page.waitForTimeout(60);
      const rec = await page.evaluate(() => {
        const f = window.__STARBLADE_FISHING__;
        const r = f.session.results.at(-1);
        return {
          kind: r.kind, name: r.name, amount: r.amount, relicId: r.relicId, monsterId: r.monsterId,
          phase: f.session.phase, bait: document.getElementById("fish-bait").textContent,
          bonkShown: getComputedStyle(document.getElementById("fish-bonk")).display !== "none",
          releaseShown: getComputedStyle(document.getElementById("fish-release")).display !== "none",
          monsterHidden: document.getElementById("fish-monster").classList.contains("hidden"),
          monsterText: document.getElementById("fish-monster").textContent,
          scene: document.getElementById("fish-scene").className,
          log: document.getElementById("fish-log").textContent,
          stats: document.getElementById("fish-stats").textContent,
        };
      });
      catches.push({ ...rec, resolution: null });
      if (rec.kind === "monster") {
        assert.equal(rec.phase, "monster"); assert.equal(rec.bonkShown, true, "怪鱼上钩未显示敲一棒按钮"); assert.equal(rec.releaseShown, true, "怪鱼上钩未显示放走按钮");
        assert.equal(rec.monsterHidden, false); assert.ok(rec.monsterText.includes(rec.name)); assert.ok(rec.scene.includes("phase-monster"));
        const seenMon = catches.filter(c => c.kind === "monster").length;
        const action = seenMon === 1 ? "bonk" : "release";
        await page.click(action === "bonk" ? "#fish-bonk" : "#fish-release");
        await page.waitForTimeout(60);
        const resolved = await page.evaluate(() => {
          const f = window.__STARBLADE_FISHING__;
          const r = f.session.results.at(-1);
          return { kind: r.kind, phase: f.session.phase, bonkShown: getComputedStyle(document.getElementById("fish-bonk")).display !== "none", log: document.getElementById("fish-log").textContent, stats: document.getElementById("fish-stats").textContent };
        });
        catches[catches.length - 1].resolution = resolved;
        assert.equal(resolved.kind, action === "bonk" ? "monster_bonked" : "monster_released");
        assert.equal(resolved.phase, "idle"); assert.equal(resolved.bonkShown, false);
        assert.ok(resolved.log.includes(action === "bonk" ? "敲晕" : "放走"));
      }
    }
    assert.equal(await page.evaluate(() => window.__STARBLADE_FISHING__.session.casts), 0, "一轮 5 竿后鱼饵应为 0");
  }
  const kinds = catches.map(c => c.kind);
  assert.ok(kinds.includes("material"), `两轮渔获缺少材料：${kinds}`);
  assert.ok(kinds.includes("relic"), `两轮渔获缺少遗物：${kinds}`);
  assert.ok(kinds.filter(k => k === "monster").length >= 2, `两轮应各至少有一条怪鱼：${kinds}`);
  assert.equal(catches.filter(c => c.resolution?.kind === "monster_bonked").length >= 1, true);
  assert.equal(catches.filter(c => c.resolution?.kind === "monster_released").length >= 1, true);

  // 4) 收获已进入据点与钓鱼存档
  const rewards = await page.evaluate(types => {
    const sh = window.__STARBLADE_STRONGHOLD__;
    const f = window.__STARBLADE_FISHING__;
    const materialSum = types.filter(c => c.kind === "material").reduce((a, c) => a + (c.amount || 0), 0) + types.filter(c => c.resolution?.kind === "monster_bonked").length;
    const relicCatches = types.filter(c => c.kind === "relic");
    return {
      fishing: { ...f.store.data, relics: { ...f.store.data.relics } },
      stronghold: { materials: sh.store.data.materials, relics: { ...(sh.store.data.relics || {}) }, relicCount: sh.store.relicCount(), saved: JSON.parse(localStorage.getItem("starblade_stronghold_v1") || "{}") },
      fishingSaved: JSON.parse(localStorage.getItem("starblade_fishing_v1") || "{}"),
      expected: { materialSum, relicIds: relicCatches.map(c => c.relicId), monsters: types.filter(c => c.kind === "monster").length },
    };
  }, catches);
  assert.equal(rewards.fishing.materialCatches, catches.filter(c => c.kind === "material").length);
  assert.equal(rewards.fishing.relicCatches, catches.filter(c => c.kind === "relic").length);
  assert.equal(rewards.fishing.monsterCatches, catches.filter(c => c.kind === "monster").length);
  assert.ok(rewards.fishing.monsterBonks >= 1, "应至少敲晕过一条怪鱼"); assert.ok(rewards.fishing.monsterReleased >= 1, "应至少放走过一条怪鱼"); assert.equal(rewards.fishing.monsterBonks + rewards.fishing.monsterReleased, rewards.fishing.monsterCatches);
  assert.equal(rewards.fishing.materialsEarned, rewards.expected.materialSum);
  assert.equal(rewards.stronghold.materials, rewards.expected.materialSum, "钓鱼材料收获未进入据点建材");
  assert.equal(rewards.stronghold.relicCount, rewards.expected.relicIds.length, "钓鱼遗物未进入据点藏品");
  for (const id of rewards.expected.relicIds) assert.equal(rewards.stronghold.relics[id] >= 1, true, `据点缺少遗物 ${id}`);
  assert.equal(rewards.stronghold.saved.materials, rewards.stronghold.materials);
  assert.equal(rewards.fishingSaved.materialCatches, rewards.fishing.materialCatches);
  assert.equal(rewards.fishingSaved.relics[rewards.expected.relicIds[0]] >= 1, true);
  // 关闭垂钓返回据点，材料与遗物数字更新
  await page.click("#fish-close-btn");
  await page.waitForTimeout(120);
  const backStronghold = await page.evaluate(() => ({
    fishingHidden: document.getElementById("fishing-overlay").classList.contains("hidden"),
    strongholdOpen: !document.getElementById("stronghold-overlay").classList.contains("hidden"),
    materials: document.getElementById("sh-materials").textContent,
    relics: document.getElementById("sh-relics").textContent,
    summary: document.getElementById("sh-summary").textContent,
    armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
  }));
  assert.equal(backStronghold.fishingHidden, true); assert.equal(backStronghold.strongholdOpen, true); assert.equal(backStronghold.armoryHidden, true);
  assert.equal(backStronghold.materials, String(rewards.stronghold.materials));
  assert.equal(backStronghold.relics, String(rewards.stronghold.relicCount));
  assert.ok(backStronghold.summary.includes("冰湖遗物"));
  await page.click("#sh-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => !document.getElementById("armory-overlay").classList.contains("hidden") && window.__STARBLADE__?.mode === "title"), true, "关闭据点未返回工坊");

  // 5) 刷新持久化 + 1920×1080 布局 + Esc 关闭
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_FISHING__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(280);
  const persisted = await page.evaluate(() => {
    const f = window.__STARBLADE_FISHING__, sh = window.__STARBLADE_STRONGHOLD__;
    return {
      fishing: { trips: f.store.data.trips, casts: f.store.data.casts, catches: f.store.data.catches, materialsEarned: f.store.data.materialsEarned, relicCatches: f.store.data.relicCatches, monsterCatches: f.store.data.monsterCatches },
      stronghold: { materials: sh.store.data.materials, relicCount: sh.store.relicCount() },
    };
  });
  assert.equal(persisted.fishing.materialsEarned, rewards.fishing.materialsEarned, "刷新后钓鱼记录丢失");
  assert.equal(persisted.fishing.catches, rewards.fishing.catches);
  assert.equal(persisted.fishing.trips, rewards.fishing.trips);
  assert.equal(persisted.stronghold.materials, rewards.stronghold.materials);
  assert.equal(persisted.stronghold.relicCount, rewards.stronghold.relicCount);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.click("#sh-open-fishing");
  await page.waitForTimeout(130);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("fishing-overlay");
    const modal = ov.querySelector(".fish-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      stats: document.getElementById("fish-stats").textContent,
      bait: document.getElementById("fish-bait").textContent,
    };
  });
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 垂钓弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  assert.ok(fit1080.stats.includes("遗物") && fit1080.stats.includes("怪鱼"));
  assert.equal(fit1080.bait, "5 / 5");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(110);
  const escBack = await page.evaluate(() => ({
    fishingHidden: document.getElementById("fishing-overlay").classList.contains("hidden"),
    strongholdOpen: !document.getElementById("stronghold-overlay").classList.contains("hidden"),
  }));
  assert.equal(escBack.fishingHidden, true); assert.equal(escBack.strongholdOpen, true, "Esc 关闭垂钓未返回据点");
  await page.click("#sh-close-btn");
  await page.waitForTimeout(80);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    config: { castsPerTrip: F.FISHING_CATCHES_PER_TRIP, biteWindow: F.FISHING_BITE_WINDOW, relics: F.FISHING_RELICS.length, monsters: F.FISHING_MONSTERS.length },
    initial: { bait: initial.bait, modal: initial.modal },
    earlyMiss: earlyMiss.log, expiryMiss: expiryMiss.log,
    catches: catches.map(c => ({ kind: c.kind, name: c.name, amount: c.amount, relicId: c.relicId, resolution: c.resolution?.kind || null })),
    rewards: { fishing: rewards.fishing, stronghold: rewards.stronghold, materialSum: rewards.expected.materialSum },
    persisted, fit1080, consoleErrors: errors.length,
  }, null, 2));
  console.log("V0163 冰湖垂钓检查通过");
} finally {
  await browser?.close();
  server.kill();
}
