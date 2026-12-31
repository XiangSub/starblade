// 顺畅：姿势时间和位置一起跟着屏幕插值；帧数连续跟不上才自动降画质，玩家自己选过就不动
import assert from "node:assert/strict";
const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
const { FixedStep, STEP } = await import("../src/fixed-step.js"), { AutoQuality } = await import("../src/auto-quality.js"), { SettingsStore } = await import("../src/settings.js");

// 144 赫兹：每帧画出来的位置和姿势时间都要均匀往前走
const seen = []; const game = { mode: "playing", time: 0, camX: 0, camY: 0, player: { x: 0, y: 0 }, enemies: [], bullets: [], _stepPlaying(dt) { this.time += dt; this.player.x += 300 * dt; }, _render() { seen.push([this.time, this.player.x]); } };
const clock = new FixedStep(); for (let i = 0; i < 60; i++) { clock.advance(game, 1 / 144); clock.render(game); }
const gaps = k => seen.slice(5).map((s, i) => s[k] - seen[i + 4][k]);
for (const d of gaps(0)) assert.ok(Math.abs(d - 1 / 144) < 1e-6, `姿势时间一顿一顿：这一帧走了 ${d.toFixed(5)} 秒`);
for (const d of gaps(1)) assert.ok(Math.abs(d - 300 / 144) < 1e-3, `位置一顿一顿：${d}`);
assert.ok(Math.abs(game.time - clock.ticks * STEP) < 1e-9, "画完没有把时间还原");

// 卡一下之后照常走：落下的时间只补一点点，不能三倍速追回来（敌人抬手会突然变快，短按会被当成长按）
const steps = frames => { const c = new FixedStep(), g = { mode: "playing", camX: 0, camY: 0, player: { x: 0, y: 0 }, enemies: [], bullets: [], _stepPlaying() {} }; return frames.map(f => { const was = c.ticks; c.advance(g, f); return (c.ticks - was) * STEP; }); };
const sum = a => a.reduce((t, v) => t + v, 0), after = steps([0.6, ...Array(10).fill(1 / 60)]).slice(1);
assert.ok(sum(after) - 10 / 60 < 0.06, `卡一下之后快放了 ${(sum(after) - 10 / 60).toFixed(3)} 秒`);
const uneven = Array.from({ length: 60 }, (_, i) => i % 2 ? 0.012 : 0.062); // 帧有长有短，平均跟得上就一点都不能丢
assert.ok(Math.abs(sum(steps(uneven)) - sum(uneven)) < 0.03, "帧长短不齐时游戏变慢了");

// 模拟一台电脑：每个画质档位能跑多少帧
const rig = (fps, level = 0, manual = false) => { const m = { level, manual, moves: [] }; m.auto = new AutoQuality({ lower: () => { if (m.manual || m.level >= 2) return false; m.level++; m.moves.push(m.level); return true; }, restore: () => { m.level = 0; m.moves.push(0); } }); m.run = s => { for (let t = 0; t < s;) { const dt = 1 / fps[m.level]; m.auto.sample(dt); t += dt; } return m; }; return m; };
assert.deepEqual(rig([60, 60, 60]).run(60).moves, [], "60 帧不该降"); assert.deepEqual(rig([50, 50, 50]).run(60).moves, [], "50 赫兹屏幕不该降");
assert.deepEqual(rig([32, 60, 60]).run(5).moves, [], "刚进场就降，读图的卡顿也算进去了"); assert.deepEqual(rig([32, 60, 60]).run(60).moves, [1], "降一档就顺了，应该停在那一档");
assert.deepEqual(rig([22, 30, 41]).run(90).moves, [1, 2], "慢电脑应该停在最低画质");
assert.deepEqual(rig([30, 30, 30]).run(120).moves, [1, 2, 0], "屏幕本来就锁 30 帧：降了没用，要还原成高画质，也不再折腾");
assert.deepEqual(rig([30, 30, 30], 0, true).run(60).moves, [], "玩家自己选的档位被动了"); assert.deepEqual(rig([22, 30, 41], 2).run(60).moves, [], "上次就降到最低的慢电脑，这次不该又变回高画质");
const hiccup = rig([60, 60, 60]); for (let i = 0; i < 8; i++) { hiccup.run(4); hiccup.auto.sample(0.19); hiccup.auto.sample(9); } assert.deepEqual(hiccup.moves, [], "偶尔卡一下、切出去再回来就降了");

let s = new SettingsStore(); assert.equal(s.data.autoQuality, true); assert.equal(s.data.quality, "high");
assert.equal(s.lowerQuality(), true); assert.equal(s.data.quality, "medium"); assert.equal(new SettingsStore().data.quality, "medium", "下次打开又从最卡的开始");
s.lowerQuality(); assert.equal(s.data.quality, "low"); assert.equal(s.lowerQuality(), false, "最低了还在降");
s.update({ quality: "high" }); assert.equal(s.data.autoQuality, false); assert.equal(s.lowerQuality(), false, "玩家自己选的档位被改了"); assert.equal(s.data.quality, "high"); assert.equal(new SettingsStore().data.autoQuality, false);
s.update({ quality: "auto" }); assert.deepEqual([s.data.autoQuality, s.data.quality], [true, "high"]);
const key = [...store.keys()][0], old = q => { const d = { ...JSON.parse(store.get(key)), quality: q }; delete d.autoQuality; store.set(key, JSON.stringify(d)); return new SettingsStore().data; };
assert.equal(old("high").autoQuality, true, "旧设置里的默认高画质没有改成自动"); assert.deepEqual([old("low").autoQuality, old("low").quality], [false, "low"], "旧设置里自己选的低画质被改了");
console.log("顺畅检查通过：144 赫兹下位置和姿势都均匀；连续掉帧才降一档；玩家自己选的档位不动。");

// 宠物跟在肩膀旁边，任何时候都不挡住主角（身体大约左右 26、上 50 下 26）
const { companionSpot } = await import("../src/companion.js");
for (const side of [-1, 1]) for (let phase = 0; phase < 7; phase += 0.1) { const [x] = companionSpot({ x: 0, y: 0 }, side, phase); assert.ok(Math.abs(x) - 18 > 26, `宠物压在主角身上：离中线 ${x.toFixed(0)}`); assert.equal(Math.sign(x), side); }
console.log("宠物检查通过：不会挡住主角。");
