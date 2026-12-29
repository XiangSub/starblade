// V0094 零分配对象池（ObjectPool）：复用子弹、粒子、飘字与冲击环对象，压低战斗期堆分配与单次 GC 停顿。

export class ObjectPool {
  constructor(factory, reset, { prewarm = 0, maxSize = 1024 } = {}) {
    this._factory = factory;
    this._reset = reset;
    this.maxSize = maxSize;
    this._free = [];
    this.created = 0;
    this.reused = 0;
    this.released = 0;
    for (let i = 0; i < prewarm; i++) {
      this._free.push(this._factory());
      this.created++;
    }
  }

  acquire() {
    if (this._free.length > 0) {
      this.reused++;
      return this._free.pop();
    }
    this.created++;
    return this._factory();
  }

  release(obj) {
    if (!obj) return;
    this.released++;
    if (this._free.length < this.maxSize) {
      this._reset(obj);
      this._free.push(obj);
    }
  }

  releaseAll(list) {
    if (!list || !list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      this.release(list[i]);
    }
    list.length = 0;
  }

  stats() {
    const total = this.created + this.reused;
    return {
      created: this.created,
      reused: this.reused,
      released: this.released,
      free: this._free.length,
      hitRate: total > 0 ? Number((this.reused / total).toFixed(4)) : 0,
    };
  }
}
