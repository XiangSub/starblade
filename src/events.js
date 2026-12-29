// Synchronous, scoped to one run host. Only before:* and routing events are
// mutable. Dispatch uses a snapshot so listeners can safely unsubscribe.
export class GameEvents {
  #channels = new Map();

  on(name, fn) {
    if (typeof fn !== "function") throw new TypeError("Event listener must be callable");
    const listeners = this.#channels.get(name) ?? new Set();
    this.#channels.set(name, listeners);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
      if (!listeners.size && this.#channels.get(name) === listeners) this.#channels.delete(name);
    };
  }

  emit(name, data = {}) {
    const listeners = this.#channels.get(name);
    if (listeners) for (const fn of [...listeners]) {
      try { fn(data); }
      catch (error) { console.error("[STARBLADE] listener failed", name, error); }
    }
    return data;
  }
}
