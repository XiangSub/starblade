// 打赢送的遗物：等打完、安静下来，时间停住，亮一张卡：是什么、有什么用、什么代价，戴不戴自己选。转职的问话也用这张卡（ask）
// 东西在亮卡之前就已经存好了，这时候关掉游戏也不会丢
import { padName } from "../settings.js";

const CALM = 1.6; // 四周安静这么多秒才亮
const ART = { // 每件一张小图，120×120
  relic_moon: ['<path d="M72 4A54 54 0 1 0 116 82A43 43 0 1 1 72 4Z" fill="#ffe9a8"/><path d="M6 108L92 20L108 34L24 122Q8 124 6 108Z" fill="#dfe7fb"/><path d="M14 110L94 27L100 32L20 116Z" fill="#fff" stroke="none"/><path d="M6 108L20 94L38 108L24 122Q8 124 6 108Z" fill="#7f95d8"/><path d="M82 30L92 20L108 34L98 44Z" fill="#ffcc75"/><path d="M52 62L66 76" stroke="#7f95d8" stroke-width="7"/>'],
  relic_star: ['<path d="M60 8L98 60L60 112L22 60Z" fill="#a21caf"/><path d="M60 8L98 60L60 60Z" fill="#e879f9"/><path d="M60 60L22 60L60 112Z" fill="#6b1580"/><path d="M60 36L78 60L60 84L42 60Z" fill="#fff"/><path d="M6 60H20M100 60H114M60 -2V6M60 114V122" stroke="#f0abfc" stroke-width="5"/>'],
};

export class RelicCard {
  // wear(slot, id)：真的戴上
  constructor(adventure, wear) {
    Object.assign(this, { adv: adventure, wear, waiting: [], quiet: 0, now: null });
    window.addEventListener("keydown", e => this._onKey(e), true);
    adventure.game.events.on("title", () => this.clear());
  }

  get open() { return !!this.now; }
  queue(card) { this.waiting.push(card); }
  offer(slot, def, taken) {
    this.queue({
      art: def.art ?? ART[def.id]?.[0], tag: def.region ? def.from + " · 遗物" : "得到遗物", title: def.name, lines: def.story ? [def.story, def.trait] : [def.trait], price: `代价：${def.price}`,
      note: `一次只能戴一件，${taken ? `现在戴着「${taken}」。` : ""}之后按 ${padName("pause") ?? "Esc"} 随时能换。`,
      yes: taken ? "换上这件" : "戴上", no: "先收着", careful: !!taken, // 已经戴着一件的，手快按回车不会把它换掉
      done: wear => { if (wear) this.wear(slot, def.id); else this.adv.game.audio?.playPickup?.(false); },
    });
  }
  // 马上亮一张问话的卡，不等四周安静。done(true) 是选了左边那个
  ask(card) { if (this.now) return false; this.now = card; this._show(); return true; }
  clear() { this.waiting = []; this._hide(); }

  // 每帧看一眼：打着架、说着话、放着过场的时候都先等着
  update(realDt) {
    if (this.now || !this.waiting.length) return;
    const { adv } = this, { game } = adv, busy = adv.busyNearby || adv.fight.running || adv.down > 0 || adv.travel || adv.isModalOpen() || game.mode !== "playing" || game.duelIntro?.active || game.finale?.active || game.player.ult;
    this.quiet = busy ? 0 : this.quiet + realDt;
    if (this.quiet < CALM) return;
    [this.now, ...this.waiting] = this.waiting;
    this.quiet = 0;
    this._show();
  }

  _show() {
    const { game } = this.adv, { art, tag, title, lines, price, note, yes, no, careful } = this.now, el = (tag, props, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
    game._clearInputs();
    game.audio?.playSynergy?.();
    this.root = el("section", { id: "relic-card", className: "relic-card" },
      el("div", { className: "relic-art", innerHTML: `<svg viewBox="-4 -6 128 132" fill="none" stroke="#050817" stroke-width="5" stroke-linejoin="round" aria-hidden="true">${art ?? ""}</svg>` }),
      el("div", { className: "relic-say" },
        el("em", { textContent: tag }), el("h2", { id: "relic-name", textContent: title }), ...lines.map(textContent => el("p", { textContent })), ...(price ? [el("p", { className: "price", textContent: price })] : []),
        el("p", { className: "note", textContent: note }),
        el("div", { className: "relic-pick" },
          el("button", { type: "button", id: "relic-wear", textContent: yes, onclick: () => this._done(true) }),
          ...(no ? [el("button", { type: "button", id: "relic-keep", textContent: no, onclick: () => this._done(false) })] : []))));
    this.root.setAttribute("role", "dialog"); this.root.setAttribute("aria-modal", "true"); this.root.setAttribute("aria-labelledby", "relic-name");
    document.getElementById("title-overlay").after(this.root);
    this.shownAt = performance.now();
    document.getElementById(careful ? "relic-keep" : "relic-wear").focus({ preventScroll: true });
  }
  _done(picked) {
    const { done } = this.now;
    this._hide();
    done(picked);
  }
  _hide() { this.now = null; this.root?.remove(); this.root = null; }

  _onKey(e) {
    if (!this.now) return;
    e.stopImmediatePropagation();
    if (e.code === "Tab" || e.key.startsWith("Arrow")) { e.preventDefault(); (document.getElementById(document.activeElement?.id === "relic-wear" ? "relic-keep" : "relic-wear") ?? document.getElementById("relic-wear")).focus(); }
    else if (e.repeat || performance.now() - this.shownAt < 350) e.preventDefault(); // 刚亮出来的一瞬间，打架时按着的键不算
    else if (e.code === "Escape") { e.preventDefault(); this._done(false); }
  }
}
