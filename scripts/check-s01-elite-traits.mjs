import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18874";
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
  await page.goto("http://127.0.0.1:" + port + "/?seed=34");
  await page.waitForFunction(() => window.__STARBLADE_HUB__);
  const result = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const { traits, updateTraits, concealed, drawTrait } = await import("/src/content/elite-traits.js");
    const g = window.__STARBLADE__, hub = window.__STARBLADE_HUB__, host = document.createElement("div");
    hub._renderLab(host);
    const shapes = new Set(), icons = new Set();
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const check = (ok, label) => { if (!ok) throw Error(label); };
    for (const { id } of traits) {
      host.querySelector('[data-preset="trait_' + id + '"]').click();
      const [e, ally] = g.enemies, p = g.player;
      check(e.affix.id === id, id);
      g._render();
      ctx.clearRect(0, 0, 128, 128); ctx.save(); ctx.translate(64, 64);
      drawTrait(ctx, e, 0);
      ctx.restore();
      const bitmap = (x,y,w,h) => ctx.getImageData(x,y,w,h).data.filter((v,i) => i%4 === 3).join(",");
      shapes.add(bitmap(0,0,128,128));
      const r = e.r + 13;
      // The badge has an opaque backing. Compare only the bright strokes inside it.
      const data = ctx.getImageData(64-r-7,64-r*0.7-7,14,14).data;
      const mask = [];
      for (let k = 0; k < data.length; k += 4)
        mask.push(Number(Math.max(data[k], data[k+1], data[k+2]) > 120));
      check(mask.reduce((a,b) => a+b, 0) > 6, "missing icon " + id);
      icons.add(mask.join(""));
      if (id === "drain") {
        e.y = p.y - 120; e.hp -= 55;
        const old = e.hp;
        p.invuln = 2; g.damagePlayer(12,e.x,e.y); check(e.hp === old, "invulnerable");
        p.invuln = 0; g.damagePlayer(12,e.x,e.y); check(e.hp > old && e.hp <= e.maxHp, id);
      }
      if (id === "reflect") {
        g.damageEnemy(e,10,false,0,0);
        updateTraits(g,0.3); g._render(); check(!g.bullets.length, "warning");
        updateTraits(g,0.2); check(g.bullets.length === 1 && g.bullets[0].gold, id);
      }
      if (id === "veil") {
        check(concealed(e,p), id); e.state = "windup"; check(!concealed(e,p), "reveal");
      }
      if (id === "ice_armor") {
        for (const damage of [5,5,5,10]) {
          const hp = e.hp;
          g.damageEnemy(e,10,false,0,0);
          check(hp - e.hp === damage, id);
        }
      }
      if (id === "revenge") {
        g.damageEnemy(ally,99999,false,0,0);
        check(e.revengeTime > 0, id); updateTraits(g,4.1); check(!e.revengeTime, "expire");
      }
      if (id === "leader") {
        updateTraits(g,0.1); check(ally.led && !e.led,id);
        ally.x += 400; updateTraits(g,0.1); check(!ally.led,"leave");
      }
    }
    for (let i = 0; i < 60; i++) check(!createEnemy("rusher",0,0,1,{elite:true,retroV1:true}).affix.icon, "retro");
    return [shapes.size, icons.size];
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result, [6,6]);
  console.log("V0036 六词缀效果、轮廓、技能图标、练习与怀旧通过");
} finally {
  await browser?.close();
  server.kill();
}
