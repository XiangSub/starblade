// V0095 空间哈希网格（SpatialGrid）：加速碰撞检测、敌人软分离与最近敌人寻敌，零帧内堆分配。

export class SpatialGrid {
  constructor(cellSize = 128) {
    this.cellSize = cellSize;
    this._invCellSize = 1 / cellSize;
    this._buckets = new Map();
    this._used = [];
    this._usedCount = 0;
    this.count = 0;
    this.maxRadius = 24;
    this.minCx = 0;
    this.maxCx = 0;
    this.minCy = 0;
    this.maxCy = 0;
    this._source = null;
    this.rebuilds = 0;
    this.queries = 0;
    this.candidatesChecked = 0;
  }

  clear() {
    for (let i = 0; i < this._usedCount; i++) {
      this._used[i].length = 0;
    }
    this._usedCount = 0;
    this.count = 0;
    this.maxRadius = 24;
    this._source = null;
  }

  rebuild(items) {
    for (let i = 0; i < this._usedCount; i++) {
      this._used[i].length = 0;
    }
    this._usedCount = 0;
    this.count = 0;
    this.maxRadius = 24;
    this._source = items;
    this.rebuilds++;
    if (!items || items.length === 0) return;

    const inv = this._invCellSize;
    let minCx = 1e9, maxCx = -1e9, minCy = 1e9, maxCy = -1e9;
    let maxR = 24;
    let alive = 0;

    for (let i = 0, len = items.length; i < len; i++) {
      const item = items[i];
      if (!item || (item.hp !== undefined && item.hp <= 0)) continue;
      if (item._sgIdx === undefined) {
        Object.defineProperty(item, "_sgIdx", { value: i, writable: true, enumerable: false });
      } else {
        item._sgIdx = i;
      }
      const cx = Math.floor(item.x * inv);
      const cy = Math.floor(item.y * inv);
      if (cx < minCx) minCx = cx;
      if (cx > maxCx) maxCx = cx;
      if (cy < minCy) minCy = cy;
      if (cy > maxCy) maxCy = cy;
      const r = item.r || 18;
      if (r > maxR) maxR = r;

      const key = ((cx + 4096) & 0x3fff) | (((cy + 4096) & 0x3fff) << 14);
      let bucket = this._buckets.get(key);
      if (bucket === undefined) {
        bucket = [];
        this._buckets.set(key, bucket);
      }
      if (bucket.length === 0) {
        this._used[this._usedCount++] = bucket;
      }
      bucket.push(item);
      alive++;
    }

    this.count = alive;
    this.maxRadius = maxR;
    this.minCx = alive ? minCx : 0;
    this.maxCx = alive ? maxCx : 0;
    this.minCy = alive ? minCy : 0;
    this.maxCy = alive ? maxCy : 0;
  }

  ensureSynced(items) {
    if (!items || items.length === 0) {
      if (this.count > 0) this.clear();
      return;
    }
    if (this._source !== items || this.count !== items.length) {
      this.rebuild(items);
    }
  }

  queryRadius(x, y, radius, out = []) {
    out.length = 0;
    if (this.count === 0) return out;
    this.queries++;
    const inv = this._invCellSize;
    const span = radius + this.maxRadius;
    const x0 = Math.max(this.minCx, Math.floor((x - span) * inv));
    const x1 = Math.min(this.maxCx, Math.floor((x + span) * inv));
    const y0 = Math.max(this.minCy, Math.floor((y - span) * inv));
    const y1 = Math.min(this.maxCy, Math.floor((y + span) * inv));

    for (let cy = y0; cy <= y1; cy++) {
      const cyShift = ((cy + 4096) & 0x3fff) << 14;
      for (let cx = x0; cx <= x1; cx++) {
        const bucket = this._buckets.get(((cx + 4096) & 0x3fff) | cyShift);
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0, len = bucket.length; i < len; i++) {
          this.candidatesChecked++;
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }

  queryNearest(x, y, maxRange = Infinity, filterFn = null) {
    if (this.count === 0) return null;
    this.queries++;
    const inv = this._invCellSize;
    const cx0 = Math.floor(x * inv);
    const cy0 = Math.floor(y * inv);

    let best = null;
    let bestDSq = maxRange === Infinity ? Infinity : maxRange * maxRange;
    let bestIdx = 1e9;

    const maxBoundRing = Math.max(
      Math.abs(cx0 - this.minCx),
      Math.abs(this.maxCx - cx0),
      Math.abs(cy0 - this.minCy),
      Math.abs(this.maxCy - cy0)
    );
    let maxRing = maxRange === Infinity
      ? maxBoundRing
      : Math.min(maxBoundRing, Math.ceil(maxRange * inv) + 1);

    const checkCell = (cx, cy) => {
      if (cx < this.minCx || cx > this.maxCx || cy < this.minCy || cy > this.maxCy) return;
      const bucket = this._buckets.get(((cx + 4096) & 0x3fff) | (((cy + 4096) & 0x3fff) << 14));
      if (!bucket || bucket.length === 0) return;
      for (let i = 0, len = bucket.length; i < len; i++) {
        const item = bucket[i];
        this.candidatesChecked++;
        if (item.hp !== undefined && item.hp <= 0) continue;
        if (filterFn && !filterFn(item)) continue;
        const dx = item.x - x;
        const dy = item.y - y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDSq || (dSq === bestDSq && (item._sgIdx ?? 0) < bestIdx)) {
          bestDSq = dSq;
          best = item;
          bestIdx = item._sgIdx ?? 0;
          const exactD = Math.sqrt(bestDSq);
          const needRing = Math.ceil(exactD * inv) + 1;
          if (needRing < maxRing) maxRing = needRing;
        }
      }
    };

    for (let ring = 0; ring <= maxRing; ring++) {
      if (ring === 0) {
        checkCell(cx0, cy0);
      } else {
        const xMin = cx0 - ring, xMax = cx0 + ring;
        const yMin = cy0 - ring, yMax = cy0 + ring;
        for (let cx = xMin; cx <= xMax; cx++) {
          checkCell(cx, yMin);
          checkCell(cx, yMax);
        }
        for (let cy = yMin + 1; cy <= yMax - 1; cy++) {
          checkCell(xMin, cy);
          checkCell(xMax, cy);
        }
      }
    }
    return best;
  }

  stats() {
    return {
      cellSize: this.cellSize,
      count: this.count,
      usedCells: this._usedCount,
      rebuilds: this.rebuilds,
      queries: this.queries,
      candidatesChecked: this.candidatesChecked,
      avgCandidatesPerQuery: this.queries > 0 ? Number((this.candidatesChecked / this.queries).toFixed(2)) : 0,
    };
  }
}
