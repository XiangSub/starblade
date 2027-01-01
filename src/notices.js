// 右上角的提示一次只出一条：打斗时先等着，重复的合并，次要的只在空闲时才出
const SHOW = 3.6, SHOW_WHEN_CROWDED = 2, GAP = 0.6, QUIET_GAP = 12, LONGEST_WAIT = 15, LONGEST_LINE = 4;

export class NoticeQueue {
  // show(提示) 和 hide() 由界面提供；isBusy() 返回是不是正在打斗；now() 返回秒
  constructor({ show, hide, isBusy = () => false, now = () => performance.now() / 1000 }) {
    Object.assign(this, { show, hide, isBusy, now, current: null, waiting: [], parked: [], lastEnd: -Infinity });
  }

  // 暂停：正亮着的和排着队的先收好，继续以后重新出。暂停页里新冒出来的照常
  park() {
    this.parked = [...this.parked, ...(this.current ? [this.current] : []), ...this.waiting];
    this.waiting = [];
    if (this.current) { this.current = null; this.hide(); }
  }

  unpark() {
    this.waiting = [...this.parked.map(o => ({ ...o, at: this.now() })), ...this.waiting].slice(0, LONGEST_LINE);
    this.parked = [];
    this.tick();
  }

  get idle() { return !this.current && !this.waiting.length; }

  // level：normal 排队；quiet 是在别处也查得到的次要消息，没空就不出
  push(notice, level = "normal") {
    if (this.current?.title === notice.title || this.waiting.some(o => o.title === notice.title)) return false;
    if (level === "quiet" && (!this.idle || this.isBusy() || this.now() - this.lastEnd < QUIET_GAP)) return false;
    this.waiting = [...this.waiting, { ...notice, at: this.now() }].slice(-LONGEST_LINE);
    this.tick();
    return true;
  }

  clear() { this.waiting = []; this.parked = []; this.lastEnd = -Infinity; if (this.current) { this.current = null; this.hide(); } }

  tick() {
    const now = this.now();
    if (this.current && now - this.current.shownAt >= (this.waiting.length ? SHOW_WHEN_CROWDED : SHOW)) { this.current = null; this.lastEnd = now; this.hide(); }
    const [next, ...rest] = this.waiting;
    if (this.current || !next || now - this.lastEnd < GAP || (this.isBusy() && now - next.at < LONGEST_WAIT)) return;
    this.current = { ...next, shownAt: now }; this.waiting = rest; this.show(next);
  }
}
