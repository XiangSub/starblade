// 手柄走菜单：方向键和左摇杆挪光标，A 确认，B 返回，LB、RB 翻页签，右摇杆滚动。
// 哪层在最上面、哪个按钮没被挡住，都问浏览器「鼠标点这里会点到谁」，鼠标点不到的它也选不到。
// 只有真的在用手柄时才动光标；一碰键盘鼠标就让开。
import { PAD, codeOf, padNamesFor, sendKey, tapKey } from "./pad-keys.js";
import { showPadNames } from "./settings.js";

const OPEN = ".overlay:not(.hidden), .sbx-overlay:not(.sbx-hidden)"; // 打着的时候也可能开着的面板
const LAYER = '[class*="overlay"], [role="dialog"], [role="alertdialog"]';
const ITEMS = 'button:enabled, input:enabled, select:enabled, a[href], [role="button"], [tabindex="0"]';
const RANGE = 'input[type="range"]', TABS = "[data-tab], [data-sbmkt-tab]", PICKED = '[aria-checked="true"], [aria-pressed="true"], .selected, .on, .active';
const PUSHED = 0.55, REPEAT_AFTER = 420, REPEAT_EVERY = 150; // 摇杆推多深算数；按住多久开始连走、多久走一格（毫秒）
const FRESH = 200; // 新界面刚跳出来的这一会儿，确认键不算，免得打着架顺手点掉
const SCROLL_DEAD = 0.25, SCROLL_SPEED = 20, SIDEWAYS = 3, OVERLAP = 8; // SIDEWAYS：横向错开一格，当作远了三倍
const RANGE_STEPS = 20; // 滑条从头到尾按这么多下
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const scrolls = el => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);
const bodyOf = el => el.closest("label") ?? el; // 勾选框本身很小，连着说明一起算
const topLayer = () => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(LAYER) ?? null;
const centre = box => [box.left + box.width / 2, box.top + box.height / 2];

// 鼠标点得到，或者滚一下就点得到
function isReachable(el, layer) {
  const body = bodyOf(el), box = body.getBoundingClientRect(), [x, y] = centre(box);
  if (!box.width || !box.height) return false;
  for (let up = body.parentElement; up && up !== layer.parentElement; up = up.parentElement) {
    if (!scrolls(up)) continue;
    const view = up.getBoundingClientRect();
    if (y < view.top || y > view.bottom) return true;
  }
  return body.contains(document.elementFromPoint(x, y));
}

// 从 from 往一个方向看，最近的是谁。正对着的优先
export function nearest(from, items, [dx, dy]) {
  const [fx, fy] = centre(from);
  const scored = items.map(el => {
    const box = bodyOf(el).getBoundingClientRect(), [x, y] = centre(box), ahead = (x - fx) * dx + (y - fy) * dy;
    const gap = dx ? (dx > 0 ? box.left - from.right : from.left - box.right) : dy > 0 ? box.top - from.bottom : from.top - box.bottom;
    const aside = dx ? Math.max(0, box.top - from.bottom, from.top - box.bottom) : Math.max(0, box.left - from.right, from.left - box.right);
    if (ahead < 4 || (gap < -OVERLAP && aside > 0)) return null; // 斜着压在一起的，算上下，不算左右
    return { el, score: Math.max(0, gap) + aside * SIDEWAYS + Math.abs(dx ? y - fy : x - fx) * 0.2 };
  }).filter(Boolean);
  return scored.sort((a, b) => a.score - b.score)[0]?.el ?? null;
}

export class PadMenu {
  // pad 是 GamepadController，按键的新按、按住都问它
  constructor(game, pad) {
    Object.assign(this, { game, pad, using: false, layer: null, since: 0, last: null, shown: null, held: null, nextAt: 0, holding: "" });
    const away = e => { if (e.isTrusted && (e.type !== "pointermove" || e.movementX || e.movementY)) this.use(null); };
    for (const type of ["keydown", "pointerdown", "pointermove", "wheel"]) window.addEventListener(type, away, { capture: true, passive: true });
  }

  // 换到手柄（传手柄）或换回键鼠（传 null）。提示里的键名跟着换
  use(device) {
    if (this.using === !!device) return;
    this.using = !!device;
    this.shown = null;
    showPadNames(device ? padNamesFor(device.id) : null);
    document.body.classList.toggle("pad-on", this.using);
  }

  // 返回 true 就是菜单接管了，这一帧不要再当成战斗按键
  update(device) {
    const { game: g, pad } = this, now = performance.now(), pressed = button => pad._pressed(device, button);
    if (device.buttons.some((_, i) => pressed(i)) || device.axes.some(v => Math.abs(v) > PUSHED)) this.use(device);
    if (this.holding && !pad._down(device, PAD.VIEW)) { sendKey("keyup", this.holding); this.holding = ""; }

    const layer = g.mode !== "playing" || g.world?.blocksCombatInput || document.querySelector(OPEN) ? topLayer() : null;
    if (layer !== this.layer) Object.assign(this, { layer, since: now, last: null, held: this._direction(device), nextAt: Infinity }); // 推着摇杆进来的，先松开再算
    if (layer) { if (this.using) this._drive(device, pressed, now); return true; }
    if (g.mode !== "playing") return true;
    if (g.world?.blocksCombatInput) { this._scene(pressed); return true; }
    if (g.duelIntro?.active && device.buttons.some((_, i) => pressed(i))) g.duelIntro.skip();
    if (pressed(PAD.VIEW)) this._interact();
    return false;
  }

  // ---------- 网页上的界面 ----------
  _drive(device, pressed, now) {
    const { layer, game: g } = this;
    let here = this._here;
    if (!here) here = this._focus((this.last && this._closest(this.last)) ?? this._home()); // 界面重画过，光标没了：回到原来那附近
    if (here && here !== this.shown) { this.shown = here; if (!here.matches(":focus-visible")) this._focus(here); } // 界面自己挪过来的光标，也要看得见
    const way = this._steer(this._direction(device), now);
    if (way && here) this._go(here, way);
    else if (pressed(PAD.A)) { if (now - this.since > FRESH && here) this._confirm(here); }
    else if (pressed(PAD.B)) tapKey("Escape", document.activeElement ?? document.body);
    else if (pressed(PAD.LB) || pressed(PAD.RB)) this._turn(pressed(PAD.RB) ? 1 : -1);
    else if (pressed(PAD.START)) {
      if (layer.id === "title-overlay") document.getElementById("btn-adventure").click();
      else if (layer.id === "pause-overlay") g.togglePause();
    }
    this._scroll(device.axes[3] ?? 0);
  }

  get _here() { const el = document.activeElement; return el && this.layer.contains(el) && el.matches(ITEMS) ? el : null; }
  get _items() { return [...this.layer.querySelectorAll(ITEMS)].filter(el => isReachable(el, this.layer)); }
  // 刚打开时停在哪：已经选中的那个，没有就停在主按钮，再没有就第一个不是「关闭」的
  _home() {
    const items = this._items, has = selector => items.find(el => el.matches(selector));
    return has(PICKED) ?? has(".btn-primary") ?? items.find(el => !/close|-x(-|$)/.test(`${el.id} ${el.className}`)) ?? items[0] ?? null;
  }
  _closest(box) {
    const [x, y] = centre(box), far = el => { const [a, b] = centre(bodyOf(el).getBoundingClientRect()); return Math.hypot(a - x, b - y); };
    return this._items.sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  _focus(el) {
    if (!el) return null;
    if (el === document.activeElement) el.blur(); // 已经在它身上的话，再要一次不会补画框
    el.focus({ preventScroll: true, focusVisible: true }); // 刚用鼠标点过，浏览器默认不画框，要说一声
    bodyOf(el).scrollIntoView({ block: "nearest", inline: "nearest" });
    if (el.getAttribute("role") === "radio" && el.getAttribute("aria-checked") !== "true") el.click(); // 单选的一排，停在哪张就是选哪张，和键盘一样
    this.last = bodyOf(el).getBoundingClientRect();
    this.shown = el;
    return el;
  }

  _direction({ axes: [x = 0, y = 0], buttons }) {
    const on = i => !!buttons[i]?.pressed;
    if (on(PAD.UP) || on(PAD.DOWN)) return on(PAD.UP) ? "up" : "down";
    if (on(PAD.LEFT) || on(PAD.RIGHT)) return on(PAD.LEFT) ? "left" : "right";
    if (Math.max(Math.abs(x), Math.abs(y)) < PUSHED) return null;
    return Math.abs(x) > Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? "up" : "down";
  }
  // 按一下走一格；按住不放，停一停再接着走
  _steer(way, now) {
    if (way !== this.held) { this.held = way; this.nextAt = now + REPEAT_AFTER; return way; }
    if (!way || now < this.nextAt) return null;
    this.nextAt = now + REPEAT_EVERY;
    return way;
  }
  _go(here, way) {
    if ((way === "left" || way === "right") && this._adjust(here, way === "right" ? 1 : -1)) return;
    const items = this._items, next = items[items.indexOf(here) + STEP[way][1]];
    if (here.matches(RANGE) && next?.matches(RANGE)) { this._focus(next); return; } // 左右留给调大小了，并排的滑条就上下挨个走
    this._focus(nearest(bodyOf(here).getBoundingClientRect(), items.filter(el => el !== here), STEP[way]));
  }

  // 滑条和下拉框：左右就是调它
  _adjust(el, by) {
    if (el.matches(RANGE)) el.value = Number(el.value) + by * Math.max(Number(el.step) || 1, (el.max - el.min) / RANGE_STEPS);
    else if (el.matches("select")) el.selectedIndex = (el.selectedIndex + by + el.options.length) % el.options.length;
    else return false;
    for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
    return true;
  }
  // 当作按了回车；界面没自己处理，就和浏览器一样点一下
  _confirm(el) {
    if (tapKey("Enter", el).prevented || !el.isConnected) return;
    if (el.matches("select")) this._adjust(el, 1); else el.click(); // 下拉框用手柄展不开，按一下换下一项
  }

  _turn(by) {
    const tabs = [...this.layer.querySelectorAll(TABS)].filter(el => el.getClientRects().length), at = tabs.findIndex(el => el.matches(PICKED));
    if (!tabs.length) return;
    if (this.game.world?.sideQuests?.boardOpen && !tabs[at + by]) { this._flip("journal", "map"); return; } // 冒险日志翻到头，接着是大地图
    const next = tabs[(at + by + tabs.length) % tabs.length];
    next.click();
    this._focus(next);
  }
  _scroll(push) {
    if (Math.abs(push) < SCROLL_DEAD) return;
    let box = this._here;
    while (box && box !== this.layer && !scrolls(box)) box = box.parentElement;
    if (!box || !scrolls(box)) box = [this.layer, ...this.layer.querySelectorAll("*")].find(scrolls);
    if (box) box.scrollTop += push * SCROLL_SPEED;
  }

  // ---------- 画在画布上的：开场白和对白、大地图、倒地 ----------
  _scene(pressed) {
    const w = this.game.world;
    if (w.guide.introActive) {
      if (pressed(PAD.A)) tapKey("Enter"); else if (pressed(PAD.B)) tapKey("Escape");
    } else if (w.mapOpen) {
      if (pressed(PAD.B)) tapKey("Escape"); else if (pressed(PAD.VIEW)) tapKey(codeOf("map"));
      else if (pressed(PAD.LB) || pressed(PAD.RB)) { this._flip("map", "journal"); w.journal.turnToEnd(pressed(PAD.RB) ? 1 : -1); }
    } else if (w.down > 0) {
      if (pressed(PAD.A)) tapKey(codeOf("dash"));
    } else if (w.lesson.demo.active && pressed(PAD.VIEW)) this._hold("Enter");
  }
  _flip(from, to) { tapKey(codeOf(from)); tapKey(codeOf(to)); }

  // ---------- View 键 ----------
  // 身边有能互动的就互动；教学里长按跳过；都没有就打开地图。手柄上只剩这一个键空着
  _interact() {
    const { world: w, tutorial } = this.game, use = codeOf("interact");
    if (tutorial?.active) { this._hold("Enter"); return; }
    if (sendKey("keydown", use).taken || !w?.active || (!w.lesson.active && w.magnetHand.inReach)) { this.holding = use; return; }
    w.magnetHand.letGo();
    sendKey("keyup", use);
    if (w.lesson.active) this._hold("Enter"); else tapKey(codeOf("map"));
  }
  _hold(code) { this.holding = code; sendKey("keydown", code); }
}
