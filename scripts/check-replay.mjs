// Run synchronously between browser frames. Compare the entire simulation
// trajectory, not just the final score. The rendering stream varies by cadence.
export async function checkReplay(page) {
  console.log(await page.evaluate(async () => {
    const { STEP, FixedStep } = await import("/src/fixed-step.js");
    const { random, soundRandom, fxRandom } = await import("/src/rng.js");
    const g = window.__STARBLADE__;
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    const probe = {
      player: { x: 0, y: 0 }, camX: 0, camY: 0, enemies: [], bullets: [], mode: "playing",
      _stepPlaying() { this.player.x += 10; },
      _render() { check(Math.abs(this.player.x - 5) < 1e-8, "Interpolation midpoint"); },
    };
    const clock = new FixedStep();
    clock.advance(probe, STEP * 1.5);
    clock.render(probe);
    check(probe.player.x === 10, "Pose leaked into simulation");
    probe.mode = "paused";
    clock.advance(probe, 1);
    check(clock.ticks === 1, "Clock advanced during pause");

    probe.mode = "playing";
    clock.reset();
    clock.advance(probe, 0.1);
    check(clock.ticks === 6, "Catch-up budget");
    clock.advance(probe, 0);
    check(clock.ticks === 12, "Short stall dropped ticks");

    // Fields sorted by name: state that is created on first use may join an object earlier or later, which changes nothing in play.
    const plain = (_, value) => value instanceof Set || value instanceof Map ? [...value]
      : value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
    function replay(seed, hz) {
      g.keys.clear();
      g.startRun(false, false, "campaign", seed);
      g.audio.muted = true;
      const log = [];
      const offInput = g.events.on("before:step", () => {
        const i = g.clock.ticks;
        g.mouseX = g.viewW / 2 + 200 * Math.sin(i / 40);
        g.mouseY = g.viewH / 2 - 100;
        g.lmbDown = true;
        if (i === 1) g.keys.add("KeyD");
        if (i === 60) g.keys.clear();
        if (i === 90) g.buffers.dash = 0.14;
        if (i === 150) g.buffers.parry = 0.14;
      });
      const offTrace = g.events.on("step", () => {
        log.push(JSON.stringify([g.player, g.enemies, g.bullets, g.pickups, g.stats, g.score, g.time], plain));
      });
      try {
        for (let frame = 0; frame < hz * 3; frame++) {
          g.clock.advance(g, 1 / hz);
          fxRandom();
          soundRandom();
          if (frame % 23 === 0) g.clock.render(g);
        }
        check(log.length === 360 && g.clock.ticks === 360, "Expected 360 ticks at " + hz);
        return { log, next: random() };
      } finally {
        offInput();
        offTrace();
      }
    }
    const first = replay(123456, 60);
    for (const hz of [120, 144]) {
      const repeat = replay(123456, hz);
      const diff = first.log.findIndex((frame, i) => frame !== repeat.log[i]);
      check(diff === -1 && first.next === repeat.next, "Replay diverged at tick " + (diff + 1) + " / " + hz);
    }
    check(first.log[0] !== replay(123457, 60).log[0], "Seed ignored");
    return "Replay OK: 360 identical ticks at 60/120/144 Hz, seed sensitivity and interpolation";
  }));
}
