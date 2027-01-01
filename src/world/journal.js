// 冒险日志（按 J）：左边六个页签，右边是这一页。开着的时候时间停住（adventure.isModalOpen）。
// 键盘：上下换页签，右进到内容里，左回到页签，Tab 一个一个走，Esc 或再按 J 关。手柄走 pad-menu.js，LB、RB 和大地图连成一圈
import { nearest } from "../pad-menu.js";
import { actionLabel, padName, remapKey } from "../settings.js";
import { JournalNotes } from "./journal-notes.js";
import { PAGES, el } from "./journal-pages.js";

const CONTROLS = "button:enabled, [tabindex='0']";
const WAYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const SCROLL_STEP = 90;
const overflows = box => box.scrollHeight > box.clientHeight + 1;

export class Journal {
  constructor(adventure) {
    Object.assign(this, { adv: adventure, game: adventure.game, open: false, page: PAGES[0].id, lord: null, notes: new JournalNotes(adventure) });
    this._mount();
    window.addEventListener("keydown", e => this._onKey(e), true);
  }

  _mount() {
    document.getElementById("sbsq-overlay")?.remove(); // 换存档会重新来一遍
    this.tabs = el("nav", { className: "jn-tabs" }, ...PAGES.map(({ id, label }) => {
      const tab = el("button", { type: "button", className: "jn-tab", textContent: label, onclick: () => this.turnTo(id) });
      tab.dataset.tab = id; tab.setAttribute("role", "tab");
      return tab;
    }));
    this.tabs.setAttribute("role", "tablist"); this.tabs.setAttribute("aria-orientation", "vertical");
    this.view = el("div", { className: "jn-page" }); this.view.setAttribute("role", "tabpanel");
    this.closer = el("button", { type: "button", id: "sbsq-close", className: "sbsq-close", onclick: () => this.toggle(false) });
    this.overlay = el("div", { id: "sbsq-overlay", className: "sbsq-overlay", onclick: e => { if (e.target === this.overlay) this.toggle(false); } },
      el("div", { className: "sbsq-panel" },
        el("div", { className: "sbsq-head" }, el("h2", { id: "sbsq-title", className: "sbsq-title", textContent: "冒险日志" }), this.closer),
        this.tabs, this.view));
    this.overlay.setAttribute("role", "dialog"); this.overlay.setAttribute("aria-modal", "true"); this.overlay.setAttribute("aria-labelledby", "sbsq-title");
    document.body.append(this.overlay);
  }

  toggle(force, page = this.page) {
    this.open = force ?? !this.open;
    this.overlay.classList.toggle("open", this.open);
    if (!this.open) return;
    this.game._clearInputs();
    this.lord = this.notes.foe?.type ?? this.lord; // 正打着谁，首领那页就先翻到谁
    this.turnTo(page);
    this._focus(this._tab);
  }

  turnTo(page) {
    this.page = page;
    for (const tab of this.tabs.children) { const on = tab.dataset.tab === page; tab.classList.toggle("on", on); tab.setAttribute("aria-selected", String(on)); }
    this.refresh();
  }

  // 从大地图翻过来：往后翻到第一页，往前翻到最后一页
  turnToEnd(by) { this.turnTo(PAGES.at(by > 0 ? 0 : -1).id); this._focus(this._tab); }

  refresh() {
    if (!this.open) return;
    const { adv, lord } = this, { draw } = PAGES.find(o => o.id === this.page), wasInside = this.view.contains(document.activeElement);
    this.closer.textContent = `关闭 [${padName("back") ?? `${actionLabel("journal")} / ESC`}]`;
    this.view.dataset.page = this.page;
    this.view.replaceChildren(...draw({
      adv, lord, turnTo: page => { this.turnTo(page); this._focus(this._tab); }, pickLord: id => { this.lord = id; },
      accept: id => { adv.sideQuests.accept(id); this.toggle(false); },
    }));
    for (const box of this.view.querySelectorAll(".jn-body, .jn-scroll")) if (overflows(box) && !box.querySelector(CONTROLS)) box.tabIndex = 0; // 没有按钮的长页，停在上面就能滚
    this.view.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: "nearest" }); // 选中的首领排在名单下面时，也要看得见
    if (wasInside) this._focus(this._tab);
  }

  get _tab() { return this.tabs.querySelector(".on"); }
  _focus(control) {
    control.focus({ preventScroll: true });
    (control.closest(".sbsq-card") ?? control).scrollIntoView({ block: "nearest" });
    if (control.getAttribute("role") === "radio" && control.getAttribute("aria-checked") !== "true") control.click(); // 停在谁身上就看谁
  }

  _onKey(e) {
    const { adv, game } = this;
    if (!adv.active || game.mode !== "playing") return;
    const isJournalKey = remapKey(e.code) === "KeyJ";
    if (!this.open && !(isJournalKey && !e.repeat && !adv.isModalOpen() && adv.down <= 0)) return;
    if (isJournalKey) { if (!e.repeat) this.toggle(); }
    else if (e.code === "Escape") this.toggle(false);
    else if (e.code === "Tab") this._walk(e.shiftKey ? -1 : 1);
    else if (WAYS[e.code]) this._steer(e.code);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  _walk(step) {
    const controls = [...this.overlay.querySelectorAll(CONTROLS)], at = controls.indexOf(document.activeElement);
    const next = controls[(at + step + controls.length) % controls.length];
    this._focus(next);
  }

  _steer(key) {
    const here = this.overlay.contains(document.activeElement) ? document.activeElement : this._tab, [dx, dy] = WAYS[key];
    if (this.tabs.contains(here) && dy) { // 在页签上，上下就是换页
      const tab = [...this.tabs.children][[...this.tabs.children].indexOf(this._tab) + dy];
      if (tab) { this.turnTo(tab.dataset.tab); this._focus(tab); }
      return;
    }
    const inside = [...this.view.querySelectorAll(CONTROLS)].filter(o => o !== here);
    if (this.tabs.contains(here)) { if (dx > 0 && inside.length) this._focus(inside.find(o => o.getAttribute("aria-checked") === "true") ?? inside[0]); return; }
    const next = nearest(here.getBoundingClientRect(), here === this.closer ? [...inside, this._tab] : [...inside, this.closer], [dx, dy]);
    if (dy && here.tabIndex === 0 && here.matches("div")) here.scrollBy({ top: dy * SCROLL_STEP });
    else if (next) this._focus(next);
    else if (dx < 0) this._focus(this._tab);
  }
}
