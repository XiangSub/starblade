// 打赢星渊巨像之后的收尾：灯一圈圈亮回来 → 四句对白（沿用开场那套画面）→ 结算卡。没看完就退出，下次进来补上
import { pathOf } from "../content/paths/index.js";
import { THRONE } from "./city-data.js";
import { regions } from "./region.js";
import { CITY_SECRETS } from "./city-mechanics.js";
import { SIDE_QUESTS } from "./side-quests.js";
import { freeGoal } from "./free-goals.js";
import { lords } from "../content/lords.js";
import { ARENA_BOSSES, duelPortraitPath, heroIdentity } from "../portraits.js";

const SETTLE_SECONDS = 3.6; // 留给击破的慢镜头和标语
const RESUME_SECONDS = 1.6;
const KEY_GUARD_MS = 500; // 刚跳出来时还按着的键不算数
const LIGHTS = ["#38f2ff", "#ffb347", "#ff7a2e", "#9be8ff"]; // 四把钥匙的颜色
const QUIET_RANGE = 1500, PATROL_BACK = 150, ALARM_REST = 30; // 近处的和正在追人的敌人都散掉，巡逻过一阵再回来，警报先不响
const LIGHT_GAP = 0.45, LIGHT_RADIUS = 420, LIGHT_GROWTH = 190;

// 转了哪条职，收尾多一句
const PATH_WORDS = { martial: "一招一式，走到这里了。刀还是那把刀。", fire: "火灭了。这回，亮的是城里的灯。", bolt: "雷停了，雨也小了。" };
const closingLines = (hasMoreSeals, path) => [
  { who: "星刃行者", text: "核心碎了。脚下的城，终于不再往下沉。" },
  { who: "阿洛", folk: "luo", text: "警报停了！你听，桥那头的灯一盏一盏亮回来了。" },
  { who: "老铁", folk: "bladesmith", text: "刀刃卷成这样还能赢，也就你了。拿来，我给你磨好。" },
  ...(PATH_WORDS[path] ? [{ who: "星刃行者", text: PATH_WORDS[path] }] : []),
  { who: "星刃行者", text: hasMoreSeals ? "城外还有几处没亮灯。歇一晚，再走。" : "城里城外的灯都亮了。今晚，先把刀放下。" },
];

export function playTimeText(seconds) {
  const minutes = Math.max(1, Math.floor(seconds / 60)), hours = Math.floor(minutes / 60);
  return hours ? `${hours} 小时 ${minutes % 60} 分` : `${minutes} 分钟`;
}

// 旧存档没记过用时和倒下几次（clock 是 -1），这两格就不写
function statCells(save) {
  const timed = save.clock >= 0 ? [["用时", playTimeText(save.clock)], ["倒下", save.falls ? `${save.falls} 次` : "没有倒下过"]] : [];
  return [
    ...timed,
    ["城外封印", `${save.seals.length} / ${regions.length}`],
    ["居民委托", `${save.sideQuests?.completed?.length || 0} / ${SIDE_QUESTS.length}`],
    ["城内秘宝", `${new Set(save.secrets || []).size} / ${CITY_SECRETS.length}`],
    ["街头事件", `${save.eventsDone || 0} 次`],
  ];
}

// 主角排第一个，后面是打过的首领，没打过的压暗排在最后
function portraitRow(game) {
  const { save } = game.world, hero = heroIdentity(game);
  const beaten = new Set([...save.keys, ...save.seals].map(id => `lord_${id}`));
  const faces = lords.map(l => ({ name: l.name, src: duelPortraitPath("lord", l.id), won: beaten.has(l.id) }));
  const bosses = [...faces, { name: ARENA_BOSSES.astra.name, src: duelPortraitPath("boss", "astra"), won: true }];
  return [{ name: hero.name, src: hero.portrait, won: true, isHero: true }, ...bosses.filter(f => f.won), ...bosses.filter(f => !f.won)];
}

export class Ending {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.wait = 0;
    this.lit = 0;
    this.openedAt = 0;
    this._mount();
    window.addEventListener("keydown", e => {
      if (!this.open) return;
      e.stopImmediatePropagation(); // 卡片开着时，地图、暂停这些键都不响应
      if (e.code !== "Escape" && (e.code !== "Enter" || this.el.contains(document.activeElement))) return;
      e.preventDefault();
      if (!e.repeat && performance.now() - this.openedAt > KEY_GUARD_MS) this.close();
    }, true);
  }

  get open() { return !this.el.classList.contains("hidden"); }

  _mount() {
    this.el = Object.assign(document.createElement("div"), { id: "ending-overlay", className: "overlay hidden" });
    this.el.innerHTML = `
      <div class="modal-box ending-box">
        <div class="up-kicker">主线完成</div>
        <h2 class="up-title">裂渊城安静下来了</h2>
        <p class="up-sub">星渊巨像的核心碎了，四把钥匙的光重新照着这座城。</p>
        <div class="ending-faces"></div>
        <div class="end-stats ending-stats"></div>
        <p class="ending-next"></p>
        <div class="modal-actions modal-actions-row">
          <button id="btn-ending-title" class="btn-ghost" type="button">返回标题</button>
          <button id="btn-ending-stay" class="btn-primary" type="button">继续探索</button>
        </div>
      </div>`;
    (document.getElementById("pause-overlay")?.parentElement || document.body).appendChild(this.el);
    this.el.querySelector("#btn-ending-stay").addEventListener("click", () => this.close());
    this.el.querySelector("#btn-ending-title").addEventListener("click", () => { this.close(); this.game.returnToTitle(); });
  }

  // 首领倒下时调用；存档里先记一笔，看完才划掉
  begin() {
    this.adv.save.endingPending = true;
    this.adv._persist();
    this.wait = SETTLE_SECONDS;
    this.lit = 0;
    this._quiet();
    this._preload();
    this.game.audio?.cinematic?.playEnding?.();
  }

  // 巨像一倒，警报、子弹、街头事件和附近的敌人一起散掉，台词说「安静下来」时真的安静。委托要找的人留着，不然委托做不完
  _quiet() {
    const { game: g, adv } = this, p = g.player, leaves = e => !e.sqId && (e.alert || Math.hypot(e.x - p.x, e.y - p.y) < QUIET_RANGE);
    for (const b of g.bullets) if (!b.friendly) b.life = 0; // 引擎可能正在遍历子弹，不能换掉数组
    adv.strikes.length = 0;
    adv.streetEvents.reset();
    adv.stealth.reset();
    adv.stealth.alarmCd = ALARM_REST;
    for (const e of g.enemies.filter(leaves)) { g.vfx.spawnSparks(e.x, e.y, 10, e.color); if (e.spec) adv.respawns.push({ spec: e.spec, wait: PATROL_BACK }); }
    g.enemies = g.enemies.filter(e => !leaves(e));
  }

  _lines() { return closingLines(this.adv.save.seals.length < regions.length, pathOf(this.game)); }

  // 说台词的几秒里先把头像载好，卡片一打开就是齐的
  _preload() {
    this.adv.guide.preload(this._lines());
    this.faces = portraitRow(this.game).map(f => Object.assign(new Image(), { src: f.src }));
  }

  resume() {
    this.hide();
    if (!this.adv.save.endingPending) return;
    this.wait = RESUME_SECONDS;
    this._preload();
    this.game.audio?.cinematic?.playEnding?.();
  }

  hide() {
    if (this.open) document.body.classList.remove("intro-on");
    this.wait = 0;
    this.lit = LIGHTS.length;
    this.el.classList.add("hidden");
    this.game.audio?.cinematic?.stopEnding?.();
  }

  update(realDt) {
    if (this.wait <= 0 || this.adv.down > 0 || this.adv.travel || this.adv.isModalOpen()) return;
    this.wait -= realDt;
    const shown = Math.floor((SETTLE_SECONDS - this.wait) / LIGHT_GAP);
    if (this.lit < LIGHTS.length && shown > this.lit) {
      this.game.vfx.addRing(THRONE.x, THRONE.y, LIGHT_RADIUS + this.lit * LIGHT_GROWTH, LIGHTS[this.lit], 10, 0.9);
      this.lit++;
    }
    if (this.wait <= 0) this._speak();
  }

  _speak() {
    this.game._clearInputs();
    this.game.keys.clear();
    this.adv.guide.playLines(this._lines(), () => this._showCard());
  }

  _showCard() {
    const { save } = this.adv, cell = ([label, value]) => `<div class="stat-cell"><small>${label}</small><b>${value}</b></div>`;
    this.el.querySelector(".ending-faces").innerHTML = portraitRow(this.game).map(f => `<img src="${f.src}" alt="${f.name}" title="${f.won ? f.name : `${f.name}（还没打）`}" class="${f.isHero ? "hero" : f.won ? "" : "unbeaten"}" draggable="false">`).join("");
    this.el.querySelector(".ending-stats").innerHTML = statCells(save).map(cell).join("");
    this.el.querySelector(".ending-next").textContent = `接下来可以做：${freeGoal(this.adv).title}。想带着这身本事从头来，标题页的存档卡上点「再来一周目」`;
    this.el.classList.remove("hidden");
    document.body.classList.add("intro-on"); // 道具框继续收着，别压在卡片上
    this.openedAt = performance.now();
    if (this.game.audio?.cinematic?.activeTrack !== "ending") this.game.audio.playSynergy();
  }

  close() {
    this.hide();
    this.adv.score.enter(this.adv.map.id, this.adv.zone); // 落幕曲收了，接回这张图的音乐
    this.adv.save.endingPending = false;
    this.adv._persist();
    this.game._clearInputs();
  }
}
