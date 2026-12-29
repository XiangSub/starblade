// V0090 对决入场画面：双方立绘、名牌与场地，自动淡出、可跳过且完全不阻塞操作（不暂停、不拦截输入）。
import { heroIdentity, getDuelOpponent } from "./portraits.js";

export class DuelIntro {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.lastOpponentId = "";
    this.met = new Set(); // 这一局已经见过的首领，倒下重来不再放一遍
    this.duration = 2400;
    this.hideTimer = null;
    this._mount();
    this._bindSkip();
    game.events.on("start", () => { this.met = new Set(); });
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
          <span class="duel-role">出战</span>
          <strong id="duel-hero-name"></strong>
          <small id="duel-hero-sub"></small>
        </div>
      </div>
      <div class="duel-center">
        <div class="duel-venue" id="duel-venue"></div>
        <div class="duel-vs">VS</div>
        <div class="duel-sub" id="duel-sub"></div>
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
    this.foeTag = q("duel-foe-tag"); this.venue = q("duel-venue"); this.sub = q("duel-sub");
  }
  _bindSkip() {
    // 只监听、不拦截：按任意新键或点击既跳过入场，也照常触发移动/攻击/弹反
    window.addEventListener("keydown", e => { if (this.active && !e.repeat) this.skip(); }, true);
    window.addEventListener("mousedown", () => { if (this.active) this.skip(); }, true);
    window.addEventListener("pointerdown", () => { if (this.active) this.skip(); }, true);
  }
  showOpponent(opponent, opts = {}) {
    if (!opponent || !this.el) return;
    if (this.game?.world?.isModalOpen?.() || document.querySelector(".overlay:not(.hidden)")) return;
    document.getElementById("stage-banner")?.classList.add("hidden");
    const hero = heroIdentity(this.game);
    const set = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
    if (this.heroImg) { this.heroImg.src = hero.portrait; this.heroImg.alt = hero.alt; }
    if (this.foeImg) { this.foeImg.src = opponent.path || opponent.portrait; this.foeImg.alt = `${opponent.name} 立绘`; }
    set(this.heroName, `${hero.name} · ${hero.title}`);
    set(this.heroSub, hero.sub);
    set(this.foeName, opponent.name || "未知对手");
    set(this.foeSub, opponent.title || "");
    set(this.foeTag, opponent.tag || "对决对手");
    set(this.venue, opts.venue || opponent.venue || "对决");
    set(this.sub, opts.sub || opponent.title || "");
    this.lastOpponentId = opponent.id || opponent.name || "";
    this.active = true;
    document.body.classList.add("duel-intro-on");
    this.el.classList.remove("hidden");
    // 重新触发滑入动画
    this.el.classList.remove("show");
    void this.el.offsetWidth;
    this.el.classList.add("show");
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.skip(), opts.duration || this.duration);
  }
  hasMet(id) { return this.met.has(id); }
  // 首领只在第一次照面时放
  showBoss(opponent, opts) {
    if (this.hasMet(opponent.id)) return;
    this.met = new Set([...this.met, opponent.id]);
    this.showOpponent(opponent, opts);
  }
  showFor(kind, id, extra = {}, opts = {}) {
    const opp = getDuelOpponent(kind, id, extra);
    this.showOpponent(opp, opts);
    return opp;
  }
  skip() {
    if (!this.active) return;
    this.active = false;
    clearTimeout(this.hideTimer);
    this.el?.classList.remove("show");
    setTimeout(() => {
      if (!this.active) {
        this.el?.classList.add("hidden");
        document.body.classList.remove("duel-intro-on");
      }
    }, 240);
  }
  hide() { clearTimeout(this.hideTimer); this.active = false; document.body.classList.remove("duel-intro-on"); this.el?.classList.remove("show"); this.el?.classList.add("hidden"); }
}
