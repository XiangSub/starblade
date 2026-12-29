// The game has one active simulation per page. Keep gameplay independent of
// render cadence, audio scheduling and persistent quest-board notifications.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
let battle, effects, sound, quests;
// Stable functions also work when consumers cache or destructure imports.
export const random = () => battle();
export const fxRandom = () => effects();
export const soundRandom = () => sound();
export const questRandom = () => quests();

export function seedRun(seed = newSeed()) {
  const value = seed >>> 0;
  battle = mulberry32(value);
  effects = mulberry32(value ^ 0x92341abc);
  sound = mulberry32(value ^ 0x21473465);
  quests = mulberry32(value ^ 0x39378035);
  return value;
}
seedRun();

// For synchronous, independently seeded weekly spawns and drafts only.
export function withRandom(generator, fn) {
  const previous = battle;
  battle = generator;
  try { return fn(); }
  finally { battle = previous; }
}
