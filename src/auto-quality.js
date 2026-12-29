// 帧数一直跟不上就降一档画质。偶尔卡一下、刚进场读图、切出去再回来都不算
const SLOW_FRAME = 1 / 46; // 平均比这慢才算跟不上；50 赫兹的屏幕不受影响
const WINDOW = 3, SETTLE = 3, SLOW_WINDOWS = 2; // 秒、秒、连续几段
const STALL = 0.2; // 单帧超过这么久是切窗口或读图
const NO_HELP = 0.92; // 降到最低还省不到这点时间，说明不是画质的问题（比如屏幕锁在 30 帧）

export class AutoQuality {
  // lower() 降一档，降不了返回 false；restore() 还原成高画质
  constructor({ lower, restore }) {
    Object.assign(this, { lower, restore, first: 0, done: false });
    this.restart();
  }

  // 进场或刚降过档：先等画面稳下来再开始量
  restart() {
    this.settle = SETTLE;
    this.slow = 0;
    this.time = 0;
    this.frames = 0;
  }

  // 每帧喂一次用时
  sample(elapsed) {
    if (this.done || !(elapsed > 0) || elapsed > STALL) return;
    if (this.settle > 0) { this.settle -= elapsed; return; }
    this.time += elapsed;
    this.frames++;
    if (this.time < WINDOW) return;
    const average = this.time / this.frames;
    this.slow = average > SLOW_FRAME ? this.slow + 1 : 0;
    this.time = this.frames = 0;
    if (this.slow >= SLOW_WINDOWS) this._tooSlow(average);
  }

  _tooSlow(average) {
    this.restart();
    if (this.lower()) { this.first ||= average; return; }
    this.done = true;
    if (this.first && average > this.first * NO_HELP) this.restore();
  }
}
