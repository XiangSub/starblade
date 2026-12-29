// V0168 伴侣机任务线检查：四台伴侣机各五步任务，携带出战用真实战斗事件推进，完成后解锁第二形态（新造型与更强数值）。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-companion-quests.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const Q = await import("../src/companion-quests.js");
const { DRONES } = await import("../src/companion.js");
assert.equal(Q.COMPANION_QUEST_SAVE_KEY, "starblade_companion_quests_v1");
assert.equal(Q.COMPANION_QUESTS.length, 4, "应有四台伴侣机任务线");
assert.deepEqual(Q.COMPANION_QUEST_IDS, ["aegis_pod", "volt_wasp", "nova_collector", "orbital_striker"]);
assert.deepEqual(Q.COMPANION_QUEST_IDS, DRONES.filter(d => d.id !== "none").map(d => d.id), "任务线应与四台实际伴侣机一一对应");
for (const q of Q.COMPANION_QUESTS) {
  const d = DRONES.find(x => x.id === q.id);
  assert.ok(d, `${q.id} 伴侣机不存在`);
  assert.equal(q.name, d.name); assert.equal(q.cost, d.cost); assert.equal(q.color, d.color);
  assert.equal(q.steps.length, 5, `${q.name} 应有五步任务`);
  assert.ok(q.form1Name && q.form2Name && q.form1Name !== q.form2Name);
  for (const s of q.steps) {
    assert.ok(Q.COMPANION_QUEST_STATS[s.stat], `${q.id} 未知任务统计 ${s.stat}`);
    assert.ok(s.label && Number.isInteger(s.target) && s.target >= 1);
  }
  assert.deepEqual(Object.keys(Q.getCompanionFormStats(q.id, 1)), Object.keys(Q.getCompanionFormStats(q.id, 2)), `${q.id} 两形态应共享数值字段`);
}
// 第二形态数值应全面强于第一形态
{
  assert.ok(Q.getCompanionFormStats("aegis_pod", 2).interceptCd < Q.getCompanionFormStats("aegis_pod", 1).interceptCd);
  assert.ok(Q.getCompanionFormStats("aegis_pod", 2).fireCd < Q.getCompanionFormStats("aegis_pod", 1).fireCd);
  assert.ok(Q.getCompanionFormStats("aegis_pod", 2).range > Q.getCompanionFormStats("aegis_pod", 1).range);
  assert.ok(Q.getCompanionFormStats("aegis_pod", 2).dmg > Q.getCompanionFormStats("aegis_pod", 1).dmg);
  const v1 = Q.getCompanionFormStats("volt_wasp", 1), v2 = Q.getCompanionFormStats("volt_wasp", 2);
  assert.ok(v2.lightningCd < v1.lightningCd && v2.dmg > v1.dmg && v2.jumps > v1.jumps && v2.range > v1.range && v2.stun > v1.stun);
  const n1 = Q.getCompanionFormStats("nova_collector", 1), n2 = Q.getCompanionFormStats("nova_collector", 2);
  assert.ok(n2.magnetDist > n1.magnetDist && n2.magnetForce > n1.magnetForce && n2.healCd < n1.healCd && n2.heal > n1.heal && n2.fireCd < n1.fireCd && n2.dmg > n1.dmg);
  const o1 = Q.getCompanionFormStats("orbital_striker", 1), o2 = Q.getCompanionFormStats("orbital_striker", 2);
  assert.ok(o2.lockTimer < o1.lockTimer && o2.strikeCd < o1.strikeCd && o2.blastDmg > o1.blastDmg && o2.blastRadius > o1.blastRadius);
  assert.equal(Q.getCompanionFormStats("none", 2), null);
  assert.equal(Q.getCompanionFormStats("aegis_pod", 3).interceptCd, Q.getCompanionFormStats("aegis_pod", 1).interceptCd);
}
// 纯状态机：顺序五步推进、越界/错步不推进、完成解锁第二形态与切换
{
  const d = Q.createCompanionQuestData(null);
  for (const id of Q.COMPANION_QUEST_IDS) assert.deepEqual(d.drones[id], { step: 0, progress: 0, done: false, form2: false, useForm2: true, completedAt: 0 });
  assert.equal(d.totalSteps, 0); assert.equal(d.formsUnlocked, 0);
  assert.equal(Q.recordQuestAction(d, "aegis_pod", "parry", 1).changed, false, "当前步骤为出击时弹反不应推进");
  assert.equal(Q.recordQuestAction(d, "bogus", "kill", 1).changed, false);
  assert.equal(Q.recordQuestAction(d, "aegis_pod", "bogus", 1).changed, false);
  const s0 = Q.recordQuestAction(d, "aegis_pod", "sortie", 1);
  assert.equal(s0.changed, true); assert.equal(s0.stepCompleted, true); assert.equal(d.drones.aegis_pod.step, 1);
  assert.equal(Q.recordQuestAction(d, "aegis_pod", "sortie", 1).changed, false, "多余出击不应推进下一步弹反");
  const p1 = Q.recordQuestAction(d, "aegis_pod", "parry", 2);
  assert.equal(p1.changed, true); assert.equal(d.drones.aegis_pod.step, 1); assert.equal(d.drones.aegis_pod.progress, 2);
  const p2 = Q.recordQuestAction(d, "aegis_pod", "parry", 1);
  assert.equal(p2.stepCompleted, true); assert.equal(d.drones.aegis_pod.step, 2); assert.equal(d.drones.aegis_pod.progress, 0);
  Q.recordQuestAction(d, "aegis_pod", "dodge", 4);
  assert.equal(d.drones.aegis_pod.step, 3);
  Q.recordQuestAction(d, "aegis_pod", "kill", 40);
  assert.equal(d.drones.aegis_pod.step, 4);
  const c1 = Q.recordQuestAction(d, "aegis_pod", "clear", 1);
  assert.equal(c1.form2Unlocked, false); assert.equal(d.drones.aegis_pod.progress, 1); assert.equal(Q.isForm2Unlocked(d, "aegis_pod"), false);
  const c2 = Q.recordQuestAction(d, "aegis_pod", "clear", 1);
  assert.equal(c2.form2Unlocked, true); assert.equal(d.drones.aegis_pod.done, true); assert.equal(d.drones.aegis_pod.form2, true); assert.equal(d.drones.aegis_pod.useForm2, true);
  assert.ok(d.drones.aegis_pod.completedAt > 0);
  assert.equal(d.drones.aegis_pod.step, 5); assert.equal(d.totalSteps, 5); assert.equal(d.formsUnlocked, 1);
  assert.equal(Q.isForm2Active(d, "aegis_pod"), true);
  assert.equal(Q.recordQuestAction(d, "aegis_pod", "kill", 50).changed, false, "任务完成后不再推进");
  // 溢出进度：volt 第2步 50 击杀，多余伤害不推进下一步
  Q.recordQuestAction(d, "volt_wasp", "sortie", 1);
  Q.recordQuestAction(d, "volt_wasp", "kill", 30);
  assert.equal(d.drones.volt_wasp.progress, 30);
  Q.recordQuestAction(d, "volt_wasp", "kill", 25);
  assert.equal(d.drones.volt_wasp.step, 2); assert.equal(d.drones.volt_wasp.progress, 0, "连锁清场溢出进度不应计入下一步通关");
  Q.recordQuestAction(d, "volt_wasp", "kill", 10);
  assert.equal(d.drones.volt_wasp.step, 2, "当前步骤为通关时击杀不推进");
  // 进度与百分比
  const prog = Q.getQuestProgress(d, "volt_wasp");
  assert.equal(prog.step, 2); assert.equal(prog.currentStep.label, "战场压制"); assert.ok(prog.percent >= 40 && prog.percent <= 60);
  // 未完成不能切换形态；完成后可切换且持久标记
  assert.equal(Q.toggleCompanionForm(d, "volt_wasp").ok, false);
  assert.equal(Q.toggleCompanionForm(d, "aegis_pod").form, 1);
  assert.equal(Q.isForm2Active(d, "aegis_pod"), false); assert.equal(Q.isForm2Unlocked(d, "aegis_pod"), true);
  assert.equal(Q.toggleCompanionForm(d, "aegis_pod").form, 2);
  assert.equal(Q.isForm2Active(d, "aegis_pod"), true);
  // 清洗越界数据
  const clean = Q.createCompanionQuestData({
    drones: {
      aegis_pod: { step: 99, progress: 9, form2: true, useForm2: false },
      volt_wasp: { step: 1, progress: 999, form2: true },
      nova_collector: { step: -3, progress: -1 },
      bogus: { step: 4 },
    },
  });
  assert.equal(clean.drones.aegis_pod.step, 5); assert.equal(clean.drones.aegis_pod.done, true); assert.equal(clean.drones.aegis_pod.form2, true); assert.equal(clean.drones.aegis_pod.useForm2, false);
  assert.equal(clean.drones.volt_wasp.step, 1); assert.equal(clean.drones.volt_wasp.progress, 50, "进行中步骤进度应钳制到目标值");
  assert.equal(clean.drones.nova_collector.step, 0); assert.equal(clean.drones.nova_collector.progress, 0);
  assert.equal(clean.formsUnlocked, 1); assert.equal(clean.totalSteps, 6);
  assert.equal(Q.getQuestProgress(clean, "aegis_pod").percent, 100);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14601 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_COMPANION_QUESTS__ && window.__STARBLADE_DRONE_STORE__ && window.__STARBLADE_COMPANION__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_companion_quests_v1", "starblade_drones_v1", "starblade_stronghold_v1", "starblade_double_tickets_v1", "starblade_showroom_v1", "starblade_crafting_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(300);

  // 1) 据点→伴侣机任务线：初始四卡五步与 1280×720 布局
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(110);
  assert.equal(await page.locator("#sh-open-companion-quests").count(), 1, "据点缺少伴侣机任务入口");
  await page.click("#sh-open-companion-quests");
  await page.waitForTimeout(130);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("companion-quest-overlay");
    const modal = ov.querySelector(".cq-modal").getBoundingClientRect();
    const ds = window.__STARBLADE_DRONE_STORE__;
    return {
      open: !ov.classList.contains("hidden"),
      strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      stats: { completed: document.getElementById("cq-completed").textContent, forms: document.getElementById("cq-forms").textContent },
      cards: [...ov.querySelectorAll("[data-cq-drone]")].map(c => ({
        id: c.dataset.cqDrone, active: c.classList.contains("active"), done: c.classList.contains("done"),
        steps: [...c.querySelectorAll("[data-cq-step]")].map(s => ({ cls: s.className.replace("cq-step ", "").trim(), text: s.textContent.replace(/\s+/g, " ").trim() })),
        buttons: [...c.querySelectorAll("button")].map(b => ({ kind: b.dataset.cqUnlock ? "unlock" : b.dataset.cqEquip ? "equip" : b.dataset.cqToggle ? "toggle" : "?", text: b.textContent.replace(/\s+/g, " ").trim(), disabled: b.disabled })),
        head: c.querySelector(".cq-name")?.textContent.replace(/\s+/g, " ").trim(),
      })),
      activeDrone: ds.getActive().id, unlocked: [...ds.data.unlocked],
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(initial.open, true); assert.equal(initial.strongholdHidden, true); assert.equal(initial.titleHidden, true); assert.equal(initial.armoryHidden, true);
  assert.deepEqual(initial.stats, { completed: "0 / 4", forms: "0 / 4" });
  assert.deepEqual(initial.cards.map(c => c.id), Q.COMPANION_QUEST_IDS);
  for (const cf of initial.cards) {
    assert.equal(cf.steps.length, 5, `${cf.id} 应显示五步任务`);
    assert.ok(cf.steps[0].cls.includes("current") && cf.steps[1].cls.includes("locked") || !cf.steps[1].cls.includes("done"), `${cf.id} 初始步骤状态异常`);
    assert.ok(cf.steps[1].cls !== "done" && cf.steps[1].cls !== "current");
    assert.ok(cf.head.includes("第一形态"));
  }
  assert.equal(initial.activeDrone, "aegis_pod"); assert.deepEqual(initial.unlocked, ["none", "aegis_pod"]);
  assert.ok(initial.cards.find(c => c.id === "aegis_pod").active);
  assert.ok(initial.cards.find(c => c.id === "aegis_pod").buttons.every(b => b.kind !== "equip"));
  const voltBtn = initial.cards.find(c => c.id === "volt_wasp").buttons.find(b => b.kind === "unlock");
  assert.equal(voltBtn.disabled, false); assert.ok(voltBtn.text.includes("70"));
  const novaBtn = initial.cards.find(c => c.id === "nova_collector").buttons.find(b => b.kind === "unlock");
  assert.equal(novaBtn.disabled, true, "星尘不足 85 时研发应禁用"); assert.ok(novaBtn.text.includes("85"));
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 任务弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.overflow.sw <= initial.overflow.iw && initial.overflow.sh <= initial.overflow.ih, "任务弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true, "任务弹层按钮超出视口");
  await page.click("#cq-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("companion-quest-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "关闭任务线未返回据点");
  await page.click("#sh-open-companion-quests");
  await page.waitForTimeout(70);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("companion-quest-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "Esc 关闭任务线未返回据点");

  // 2) 真实事件推进：脉冲拦截机 出击→弹反 步骤进度 UI 与持久化
  await page.click("#sh-open-companion-quests");
  await page.waitForTimeout(70);
  const ev1 = await page.evaluate(() => {
    const g = window.__STARBLADE__, qm = window.__STARBLADE_COMPANION_QUESTS__;
    g.events.emit("start", { kind: "campaign" });
    const afterSortie = { ...qm.store.data.drones.aegis_pod };
    g.events.emit("parry", { player: {} });
    g.events.emit("parry", { player: {} });
    const afterParry2 = { ...qm.store.data.drones.aegis_pod };
    const card = document.querySelector('[data-cq-drone="aegis_pod"]');
    return {
      afterSortie, afterParry2,
      saved: JSON.parse(localStorage.getItem("starblade_companion_quests_v1") || "{}").drones.aegis_pod,
      stepRows: [...card.querySelectorAll("[data-cq-step]")].map(s => ({ cls: s.className, text: s.textContent.replace(/\s+/g, " ").trim() })),
    };
  });
  assert.equal(ev1.afterSortie.step, 1); assert.equal(ev1.afterSortie.progress, 0, "出击一步应完成并进入弹反步");
  assert.equal(ev1.afterParry2.step, 1); assert.equal(ev1.afterParry2.progress, 2);
  assert.equal(ev1.saved.step, 1); assert.equal(ev1.saved.progress, 2);
  assert.ok(ev1.stepRows[0].cls.includes("done") && ev1.stepRows[0].text.includes("已完成"));
  assert.ok(ev1.stepRows[1].cls.includes("current") && ev1.stepRows[1].text.includes("2 / 3"));
  const ev2 = await page.evaluate(() => {
    const g = window.__STARBLADE__, qm = window.__STARBLADE_COMPANION_QUESTS__;
    g.events.emit("parry", { player: {} });
    return { ...qm.store.data.drones.aegis_pod };
  });
  assert.equal(ev2.step, 2); assert.equal(ev2.progress, 0, "第 3 次弹反应完成第二步进入擦弹步");

  // 3) UI 研发解锁三台锁定伴侣机并切回脉冲拦截机
  const unlock = await page.evaluate(() => { const g = window.__STARBLADE__; g.meta.data.shards = 1000; g.meta.save(); g.ui.syncMeta?.(g.meta); window.__STARBLADE_COMPANION_QUESTS__.render(); return g.meta.data.shards; });
  assert.equal(unlock, 1000);
  await page.click('[data-cq-unlock="volt_wasp"]');
  await page.waitForTimeout(80);
  const afterVolt = await page.evaluate(() => ({ active: window.__STARBLADE_DRONE_STORE__.getActive().id, unlocked: [...window.__STARBLADE_DRONE_STORE__.data.unlocked], shards: window.__STARBLADE__.meta.data.shards, cardActive: document.querySelector('[data-cq-drone="volt_wasp"]').classList.contains("active"), equipBtn: document.querySelectorAll('[data-cq-equip="aegis_pod"]').length }));
  assert.equal(afterVolt.active, "volt_wasp"); assert.ok(afterVolt.unlocked.includes("volt_wasp")); assert.equal(afterVolt.shards, 930, "研发连锁电弧蜂应扣 70 星尘");
  assert.equal(afterVolt.cardActive, true); assert.equal(afterVolt.equipBtn, 1, "已解锁的脉冲拦截机应提供设为出战按钮");
  await page.click('[data-cq-equip="aegis_pod"]');
  await page.waitForTimeout(70);
  assert.equal(await page.evaluate(() => window.__STARBLADE_DRONE_STORE__.getActive().id), "aegis_pod", "点击设为出战未切换回脉冲拦截机");
  await page.click('[data-cq-unlock="nova_collector"]');
  await page.waitForTimeout(60);
  await page.click('[data-cq-unlock="orbital_striker"]');
  await page.waitForTimeout(60);
  const allUnlocked = await page.evaluate(() => ({ ds: { active: window.__STARBLADE_DRONE_STORE__.getActive().id, unlocked: [...window.__STARBLADE_DRONE_STORE__.data.unlocked], saved: JSON.parse(localStorage.getItem("starblade_drones_v1") || "{}").unlocked }, shards: window.__STARBLADE__.meta.data.shards }));
  assert.equal(allUnlocked.shards, 1000 - 70 - 85 - 120, "三次研发应共扣 275 星尘");
  assert.equal(allUnlocked.ds.active, "orbital_striker"); assert.ok(allUnlocked.ds.unlocked.includes("nova_collector") && allUnlocked.ds.unlocked.includes("orbital_striker"));
  assert.equal(allUnlocked.ds.saved.length, 5);
  // 通过 UI 部署脉冲拦截机继续
  await page.click('[data-cq-equip="aegis_pod"]');
  await page.waitForTimeout(60);

  // 4) 用真实战斗事件完成四条任务线（每完成一步校验推进），解锁四个第二形态
  const completion = await page.evaluate(() => {
    const g = window.__STARBLADE__, qm = window.__STARBLADE_COMPANION_QUESTS__, ds = window.__STARBLADE_DRONE_STORE__, comp = window.__STARBLADE_COMPANION__;
    const events = {
      sortie: () => g.events.emit("start", { kind: "campaign" }),
      kill: () => g.events.emit("kill", { enemy: { id: "mob", isBoss: false, isLord: false }, isBarrelKill: false }),
      parry: () => g.events.emit("parry", { player: {} }),
      dodge: () => g.events.emit("dodge", { player: {} }),
      clear: () => g.events.emit("clear", { stage: 0, endless: false }),
      bossKill: () => g.events.emit("kill", { enemy: { id: "boss", isBoss: true, isLord: false }, isBarrelKill: false }),
    };
    const log = [];
    const ids = Object.keys(qm.store.data.drones);
    for (const q of ids) {
      ds.equip(q);
      let guard = 0;
      while (!qm.store.data.drones[q].done && guard++ < 6) {
        const prog = qm.store.getProgress(q);
        const st = prog.currentStep;
        const ctx = { id: q, step: prog.step, stat: st.stat, target: st.target, progressBefore: prog.progress };
        for (let i = 0; i < st.target; i++) events[st.stat]();
        const after = qm.store.getProgress(q);
        log.push({ ...ctx, stepAfter: after.step, done: after.done, form2: after.form2 });
        if (after.step <= prog.step) break;
      }
    }
    ds.equip("aegis_pod");
    const forms = {};
    for (const id of ids) { ds.equip(id); forms[id] = comp.getForm(id); }
    ds.equip("aegis_pod");
    return {
      log, forms, active: ds.getActive().id,
      data: { totalSteps: qm.store.data.totalSteps, formsUnlocked: qm.store.data.formsUnlocked, drones: Object.fromEntries(ids.map(id => [id, { ...qm.store.data.drones[id] }])) },
      completedCount: qm.store.completedCount(), formsCount: qm.store.formsCount(),
      saved: JSON.parse(localStorage.getItem("starblade_companion_quests_v1") || "{}").formsUnlocked,
    };
  });
  assert.equal(completion.log.length, 18, `脉冲拦截机已完成 2 步，其余应推进 18 步：${completion.log.length}`);
  assert.ok(completion.log.every(l => l.stepAfter === l.step + 1), "每一步都应由对应事件完成并进入下一步");
  assert.equal(completion.data.totalSteps, 20); assert.equal(completion.data.formsUnlocked, 4);
  assert.equal(completion.completedCount, 4); assert.equal(completion.formsCount, 4); assert.equal(completion.saved, 4);
  for (const id of Q.COMPANION_QUEST_IDS) {
    assert.equal(completion.data.drones[id].done, true, `${id} 未完成`);
    assert.equal(completion.data.drones[id].form2, true); assert.equal(completion.data.drones[id].useForm2, true);
    assert.equal(completion.forms[id], 2, `${id} 第二形态未生效`);
  }

  // 5) 全完成 UI、形态切换与第二形态实际渲染差异
  await page.waitForTimeout(100);
  const fullUI = await page.evaluate(() => {
    const qm = window.__STARBLADE_COMPANION_QUESTS__;
    qm.render();
    const ov = document.getElementById("companion-quest-overlay");
    const modal = ov.querySelector(".cq-modal").getBoundingClientRect();
    return {
      stats: { completed: document.getElementById("cq-completed").textContent, forms: document.getElementById("cq-forms").textContent },
      cards: [...ov.querySelectorAll("[data-cq-drone]")].map(c => ({ id: c.dataset.cqDrone, done: c.classList.contains("done"), active: c.classList.contains("active"), head: c.querySelector(".cq-name")?.textContent.replace(/\s+/g, " ").trim(), stepsDone: c.querySelectorAll(".cq-step.done").length, toggles: [...c.querySelectorAll("[data-cq-toggle]")].map(b => b.textContent.trim()) })),
      emptyUnlock: ov.querySelectorAll("[data-cq-unlock]").length,
      equip: ov.querySelectorAll("[data-cq-equip]").length,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.deepEqual(fullUI.stats, { completed: "4 / 4", forms: "4 / 4" });
  assert.equal(fullUI.emptyUnlock, 0); assert.equal(fullUI.equip, 3, "除出战中外的三台应可切换出战");
  for (const cf of fullUI.cards) {
    const q = Q.COMPANION_QUEST_BY_ID[cf.id];
    assert.equal(cf.done, true); assert.equal(cf.stepsDone, 5); assert.ok(cf.head.includes("第二形态") && cf.head.includes(q.form2Name), `${cf.id} 未显示第二形态名称`);
    assert.equal(cf.toggles.length, 1); assert.ok(cf.toggles[0].includes("第一形态"));
  }
  assert.ok(fullUI.modal.l >= 0 && fullUI.modal.t >= 0 && fullUI.modal.r <= 1280 && fullUI.modal.b <= 720, `全完成任务弹层超出 1280×720：${JSON.stringify(fullUI.modal)}`);
  assert.ok(fullUI.overflow.sw <= fullUI.overflow.iw && fullUI.overflow.sh <= fullUI.overflow.ih);
  assert.equal(fullUI.buttonsInView, true);
  // 切换形态 + 实际绘制调用差异（第二形态有额外双翼/晶冠/光环）
  const toggleDraw = await page.evaluate(() => {
    const cm = window.__STARBLADE_COMPANION_QUESTS__, comp = window.__STARBLADE_COMPANION__, g = window.__STARBLADE__;
    const callCount = () => {
      let n = 0;
      const ctx = new Proxy({}, { get(t, p) { if (p in t) return t[p]; return () => { n++; }; }, set(t, p, v) { t[p] = v; return true; } });
      comp.draw(ctx, false);
      return n;
    };
    g.mode = "playing";
    const form2Calls = callCount();
    const form2 = comp.getForm("aegis_pod");
    const btn = document.querySelector('[data-cq-toggle="aegis_pod"]');
    return { form2, form2Calls, btnText: btn.tagName, savedBefore: JSON.parse(localStorage.getItem("starblade_companion_quests_v1") || "{}").drones.aegis_pod.useForm2 };
  });
  assert.equal(toggleDraw.form2, 2); assert.ok(toggleDraw.form2Calls > 0);
  await page.click('[data-cq-toggle="aegis_pod"]');
  await page.waitForTimeout(80);
  const form1 = await page.evaluate(() => {
    const cm = window.__STARBLADE_COMPANION_QUESTS__, comp = window.__STARBLADE_COMPANION__;
    let n = 0;
    const ctx = new Proxy({}, { get(t, p) { if (p in t) return t[p]; return () => { n++; }; }, set(t, p, v) { t[p] = v; return true; } });
    comp.draw(ctx, false);
    const card = document.querySelector('[data-cq-drone="aegis_pod"]');
    return {
      form: comp.getForm("aegis_pod"), calls: n,
      head: card.querySelector(".cq-name")?.textContent.replace(/\s+/g, " ").trim(),
      toggleText: card.querySelector("[data-cq-toggle]")?.textContent.trim(),
      useForm2: cm.store.data.drones.aegis_pod.useForm2,
      saved: JSON.parse(localStorage.getItem("starblade_companion_quests_v1") || "{}").drones.aegis_pod.useForm2,
    };
  });
  assert.equal(form1.form, 1); assert.equal(form1.useForm2, false); assert.equal(form1.saved, false);
  assert.ok(form1.head.includes("第一形态") && form1.head.includes("标准拦截型"));
  assert.ok(form1.toggleText.includes("第二形态"));
  assert.ok(toggleDraw.form2Calls > form1.calls, `第二形态应有额外绘制（form2=${toggleDraw.form2Calls}, form1=${form1.calls}）`);
  // 切回第二形态用于持久化校验
  await page.click('[data-cq-toggle="aegis_pod"]');
  await page.waitForTimeout(70);
  assert.equal(await page.evaluate(() => window.__STARBLADE_COMPANION__.getForm("aegis_pod")), 2);
  await page.evaluate(() => { window.__STARBLADE__.mode = "title"; });

  // 6) 刷新持久化 + 1920×1080 布局
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_COMPANION_QUESTS__ && window.__STARBLADE_DRONE_STORE__ && window.__STARBLADE_COMPANION__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => {
    const ds = window.__STARBLADE_DRONE_STORE__, qs = window.__STARBLADE_COMPANION_QUESTS__.store, comp = window.__STARBLADE_COMPANION__;
    return { unlocked: [...ds.data.unlocked], active: ds.getActive().id, completed: qs.completedCount(), forms: qs.formsCount(), totalSteps: qs.data.totalSteps, formOfActive: comp.getForm(), useForm2: Object.fromEntries(Object.keys(qs.data.drones).map(id => [id, qs.data.drones[id].useForm2])) };
  });
  assert.equal(persisted.unlocked.length, 5, "刷新后四台伴侣机解锁状态丢失");
  assert.equal(persisted.active, "aegis_pod");
  assert.equal(persisted.completed, 4); assert.equal(persisted.forms, 4); assert.equal(persisted.totalSteps, 20);
  assert.equal(persisted.formOfActive, 2);
  assert.ok(Q.COMPANION_QUEST_IDS.every(id => persisted.useForm2[id] === true));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.click("#sh-open-companion-quests");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("companion-quest-overlay");
    const modal = ov.querySelector(".cq-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      cards: ov.querySelectorAll("[data-cq-drone]").length,
      steps: ov.querySelectorAll("[data-cq-step]").length,
      stats: { completed: document.getElementById("cq-completed").textContent, forms: document.getElementById("cq-forms").textContent },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(fit1080.cards, 4); assert.equal(fit1080.steps, 20); assert.deepEqual(fit1080.stats, { completed: "4 / 4", forms: "4 / 4" });
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 任务弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("companion-quest-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "Esc 关闭任务线未返回据点");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    quests: Q.COMPANION_QUESTS.map(q => ({ id: q.id, name: q.name, form2Name: q.form2Name, steps: q.steps.map(s => `${s.label}:${s.stat}x${s.target}`) })),
    formStats: Object.fromEntries(Q.COMPANION_QUEST_IDS.map(id => [id, { f1: Q.getCompanionFormStats(id, 1), f2: Q.getCompanionFormStats(id, 2) }])),
    initial: { stats: initial.stats, modal: initial.modal, cards: initial.cards.map(c => ({ id: c.id, steps: c.steps.length })) },
    ev1, ev2, unlock: afterVolt, allUnlocked,
    completion: { log: completion.log, data: completion.data, forms: completion.forms },
    fullUI: { stats: fullUI.stats, cards: fullUI.cards, modal: fullUI.modal },
    toggleDraw, form1, persisted, fit1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0168 伴侣机任务线检查通过");
} finally {
  await browser?.close();
  server.kill();
}
