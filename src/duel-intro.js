// V0090 对决入场画面：双方立绘、名牌与场地，自动淡出、可跳过且完全不阻塞操作（不暂停、不拦截输入）。
import { STREET_DUELS, duelPortraitPath, getDuelOpponent, heroIdentity, swapPortrait } from "./portraits.js";

const WARM_EVERY = 1; // 秒。多久看一次还有谁的立绘没下载

export class DuelIntro {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.lastOpponentId = "";
    this.met = new Set(); // 这一局已经见过的首领，倒下重来不再放一遍
    this.warmed = new Map(); this.loading = null; this.warmIn = 0;
    this.duration = 2400;
    this.hideTimer = null;
    this.fadeTimer = null;
    this._mount();
    this._bindSkip();
    game.events.on("start", () => { this.hide(); this.met.clear(); });
    // 首领已退回岗位时立即撤掉出场画面，不能让它在别的街区继续挡住交谈。
    game.events.on("step", ({ realDt }) => {
      if ((this.warmIn -= realDt) <= 0) { this.warmIn = WARM_EVERY; this._warm(); }
      if (!this.active) return;
      this.remaining -= realDt;
      if (this.remaining <= 0 || (this.bossIntro && game.world && !game.world.fighting)) this.skip();
    });
    window.__STARBLADE_DUEL__ = this;
  }
  _mount() {
    if (document.getElementById("duel-intro")) { this.el = document.getElementById("duel-intro"); this._refs(); return; }
    const el = document.createElement("div");
    el.id = "duel-intro";
    el.className = "hidden";
    el.setAttribute("aria-live", "polite");
    el.innerHTML = `
      <div class="duel-veil"></div>
      <div class="duel-side duel-left">
        <img id="duel-hero-img" class="duel-portrait" alt="" draggable="false">
        <div class="duel-plate">
          <span class="duel-role" id="duel-hero-title"></span>
          <strong id="duel-hero-name"></strong>
          <small id="duel-hero-sub"></small>
        </div>
      </div>
      <div class="duel-center">
        <div class="duel-venue" id="duel-venue"></div>
        <div class="duel-vs">VS</div>
      </div>
      <div class="duel-side duel-right">
        <img id="duel-foe-img" class="duel-portrait" alt="" draggable="false">
        <div class="duel-plate">
          <span class="duel-role" id="duel-foe-tag"></span>
          <strong id="duel-foe-name"></strong>
          <small id="duel-foe-sub"></small>
        </div>
      </div>
      <div class="duel-skip">按任意键跳过</div>
    `;
    document.body.appendChild(el);
    this.el = el;
    this._refs();
  }
  _refs() {
    const q = id => this.el.querySelector(`#${id}`);
    this.heroImg = q("duel-hero-img"); this.foeImg = q("duel-foe-img");
    this.heroName = q("duel-hero-name"); this.heroSub = q("duel-hero-sub");
    this.foeName = q("duel-foe-name"); this.foeSub = q("duel-foe-sub");
    this.foeTag = q("duel-foe-tag"); this.venue = q("duel-venue"); this.heroTitle = q("duel-hero-title");
  }
  // 立绘提前下载好：这张图上的首领，城里还有会来切磋的人。一次一张，不和别的抢网速
  _warm() {
    const { world, enemies } = this.game;
    if (!world || this.loading) return;
    const next = [
      ...enemies.filter(e => e.isLord).map(e => duelPortraitPath("lord", e.type)),
      ...(world.map?.id === "city" ? STREET_DUELS : []).map(d => duelPortraitPath("street", d.id)),
    ].find(src => !this.warmed.has(src));
    if (!next) return;
    const img = this.loading = new Image();
    this.warmed.set(next, img);
    img.onload = img.onerror = () => { this.loading = null; }; // 没下载到也不要紧，出场时会再要一次
    img.src = next;
  }
  _bindSkip() {
    // 只监听、不拦截：按任意新键或点击既跳过入场，也照常触发移动/攻击/弹反
    window.addEventListener("keydown", e => { if (this.active && !e.repeat) this.skip(); }, true);
    window.addEventListener("mousedown", () => { if (this.active) this.skip(); }, true);
    window.addEventListener("pointerdown", () => { if (this.active) this.skip(); }, true);
  }
  showOpponent(opponent, opts = {}) {
    if (!opponent || !this.el || this.game?.finale?.active) return; // 一照面就打死了，直接看斩杀
    if (this.game?.world?.isModalOpen?.() || document.querySelector(".overlay:not(.hidden)")) return;
    document.getElementById("stage-banner")?.classList.add("hidden");
    const hero = heroIdentity(this.game);
    const set = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
    swapPortrait(this.heroImg, hero.portrait, hero.alt);
    swapPortrait(this.foeImg, opponent.path || opponent.portrait, `${opponent.name} 立绘`);
    set(this.heroName, hero.name);
    set(this.heroTitle, hero.title);
    set(this.heroSub, hero.sub);
    set(this.foeName, opponent.name || "未知对手");
    set(this.foeSub, opts.sub || opponent.title || "");
    const venue = opts.venue || opponent.venue || "对决";
    set(this.foeTag, opponent.tag && !venue.includes(opponent.tag) ? opponent.tag : "对手");
    set(this.venue, venue);
    clearTimeout(this.fadeTimer);
    this.lastOpponentId = opponent.id || opponent.name || "";
    this.active = true;
    document.body.classList.add("duel-intro-on");
    this.el.classList.remove("hidden");
    this.el.classList.add("show");
    clearTimeout(this.hideTimer);
    const duration = opts.duration || this.duration;
    this.remaining = duration / 1000;
    this.bossIntro = !!opts.rememberBoss;
    this.isHost = !!opts.host; // 试炼门的守关人：首领等他亮完相再出场，不然一闪就没了
    this.hideTimer = setTimeout(() => this.skip(), duration);
    if (opts.rememberBoss) this.met.add(opponent.id);
  }
  hasMet(id) { return this.met.has(id); }
  // 首领只在第一次照面时放
  showBoss(opponent, opts) {
    if (this.hasMet(opponent.id)) return;
    this.showOpponent(opponent, { ...opts, rememberBoss: true });
  }
  showFor(kind, id, extra = {}, opts = {}) {
    const opp = getDuelOpponent(kind, id, extra);
    this.showOpponent(opp, { host: kind === "trial", ...opts });
    return opp;
  }
  skip() {
    if (!this.active) return;
    this.active = false;
    clearTimeout(this.hideTimer);
    this.el?.classList.remove("show");
    this.fadeTimer = setTimeout(() => this.hide(), 180);
  }
  hide() {
    clearTimeout(this.hideTimer);
    clearTimeout(this.fadeTimer);
    this.active = false;
    document.body.classList.remove("duel-intro-on");
    this.el?.classList.remove("show");
    this.el?.classList.add("hidden");
  }
}
