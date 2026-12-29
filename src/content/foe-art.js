import { paintUnit, dark, pearl, gold } from "./field-art.js";

// A joint at the hand lets the weapon wind up separately from the face and legs.
const hats = {
  crest: "M-13 -14L-7 -24L6 -25L11 -16L17 -13L3 -12Z",
  hood: "M-14 -8L-12 -21L-17 -27L4 -24L12 -13L4 -16L-4 -14L-8 -7Z",
  veil: "M-16 -6L-11 -24L1 -30L13 -14L3 -17L-6 -12L-9 0Z",
  kasa: "M-20 -13L-2 -24L20 -14L5 -11Z",
  band: "M-12 -15L-22 -21L-8 -20L-4 -25L6 -23L12 -15L5 -13Z",
  crown: "M-11 -12L-15 -25L-4 -19L0 -30L6 -19L14 -25L10 -12Z",
  pirate: "M-17 -25L-9 -22L-3 -27H5L12 -21L19 -24L11 -13L-10 -12Z",
  jester: "M-9 -11Q-12 -25 -25 -19Q-18 -33 -4 -21Q6 -36 19 -23L10 -24L6 -12Z",
  visor: "M-12 -13L-9 -22L4 -23L11 -17L13 -7L6 -12L0 -10Z",
  topknot: "M-13 -12L-15 -20L-7 -24L-13 -35L-3 -31L1 -25L9 -23L15 -14L6 -17L-2 -15Z",
  mohawk: "M-9 -14L-17 -25L-8 -23L-8 -35L1 -26L8 -34L9 -22L16 -23L10 -13L0 -16Z",
  brim: "M-28 -12L-12 -16L-10 -28L-3 -25L6 -29L11 -16L29 -16L12 -10L-10 -10Z",
  helm: "M-16 -5L-12 -22L0 -26L14 -19L10 -6L6 -14L-6 -13L-9 -4Z",
};

export function walker(q, hat, hand, coat = false) {
  const { plate, facet, neon, jewel, line, at, pair, edge, attack, t, pulse, wind } = q;
  pair(sign => at(0, 3, -Math.sin(t * 10) * 0.18 * sign, () => {
    plate("M0 0L8 -1L12 11L11 15L17 19L6 20L4 10L-1 7Z", dark);
    facet("M2 5L9 3L11 11L6 13Z");
    neon("M6 16L13 15L16 18L7 18Z");
  }));
  if (coat) {
    at(-4, -6, pulse * 0.11, () => {
      plate("M9 -3L-9 -5L-15 7L-27 12L-16 13L-20 22L-4 18L9 26L7 10Z");
      facet("M-7 -1L-14 10L-22 11L-11 12L-13 16L0 8Z");
      line("M-18 20L-6 14L7 24");
    });
  }
  plate("M-14 -7L-4 -12L8 -9L14 -1L9 9L2 13L-10 9L-16 3Z");
  facet("M-15 1L-10 -8L-3 -4L-6 4L-12 6ZM-2 -6L8 -8L4 2Z");
  line("M-11 6L7 9", gold, 1.8);
  neon("M-13 -9L-3 -6L-7 -2L-15 -4Z");
  plate("M-10 -16L2 -21L11 -16L9 -7L3 -4L-7 -8Z", dark);
  facet("M-6 -11L3 -8L8 -10L3 -5Z", edge);
  plate(hats[hat]);
  facet("M-11 -15L-5 -21L5 -20L-2 -18Z");
  neon("M-4 -13L10 -14L6 -11L0 -10Z", wind ? gold : q.light);
  jewel(-7, -14, 1.7);
  at(9, 1, attack * 0.59 + pulse * 0.035, () => {
    hand(q);
    plate("M-6 -2L1 -4L5 -1L2 4L-5 3Z", q.mid);
    line("M-5 -2L1 -3");
  });
}

export function blade({ plate, facet, neon, line, light }) {
  plate("M-6 -1L6 -3L26 -9L20 -3L6 2L-6 2Z", dark);
  facet("M5 -1L26 -9L20 -4Z", pearl);
  neon("M6 1L26 -9L20 -3L6 3Z", light);
  line("M4 -5L7 5", gold, 2);
}
function pistol({ plate, neon, line, facet, edge }) {
  plate("M0 -6L22 -4L26 -8V5L19 3L4 5Z");
  facet("M0 -6L22 -4L10 -2Z", edge);
  line("M15 -4V4M18 -4V4", gold);
  neon("M4 -1H25L23 2H7Z");
}
function lantern({ plate, neon, line, jewel, at, pulse }) {
  at(0, 0, pulse * 0.14, () => {
    line("M-2 0L4 -17L13 -13V-8M13 4V13", gold, 1.6);
    plate("M5 -5L9 -10H17L21 -5L18 5H8Z", dark);
    neon("M7 -4L10 -8H16L19 -4L16 3H10Z", gold);
    jewel(13, -3, 3, pearl); line("M8 5H18", pearl);
  });
}
export function shield({ plate, neon, facet, line, edge }) {
  plate("M1 -15L15 -19L22 -10L20 11L10 19L0 14Z");
  facet("M2 -13L15 -17L18 -12L10 -10L8 13L2 12Z");
  neon("M13 -14L19 -10L18 9L11 15L14 4Z");
  line("M4 -6H14M4 -3H12", edge, 1.4);
}
function bell({ plate, neon, line, jewel }) {
  plate("M-10 5L-7 0Q-7 -12 0 -12Q8 -11 7 0L10 5Z", "#2b2029");
  neon("M-10 5H10L6 2H-6Z", gold);
  line("M-5 0Q-6 -7 0 -10", "#d4a65a", 1.8); jewel(0, 7, 2.2, gold);
}
export function halo({ wheel, line, jewel, t }, n, color) {
  wheel(n, t * 0.96, () => {
    line("M-5 -24L3 -25L6 -22", color, 1.4);
    jewel(-4, -24, 2, color);
  });
}
function skate(q, street) {
  const { plate, neon, line, at, pulse } = q;
  at(0, 19, pulse * 0.065, () => {
    plate("M-31 -4L10 -2L27 -7L20 3H-21Z", dark);
    neon("M-29 -2L21 -3L15 1H-20Z");
    neon("M-37 1L-12 2L-23 5ZM-24 6L-6 4L-11 7Z", pearl);
  });
  if (street) line("M-4 -10Q-19 -22 -31 -15", "#ff4a83", 3);
  walker(q, street ? "visor" : "crest", street ? pistol : blade);
}
function staff(q) {
  q.line("M-4 17L11 -24", dark, 5);
  q.line("M-4 17L11 -24", gold, 2);
  q.at(10, -18, 0.3, () => bell(q));
}
function cog({ wheel, plate, facet, jewel, t, edge }, n) {
  wheel(n, -t, () => {
    plate("M-4 -10V-16H4V-10L8 -6L3 1L-5 -2L-8 -7Z");
    facet("M-4 -15H4L1 -11L-4 -10Z", edge);
  });
  jewel(0, 0, 5);
}

const models = {
  skater(q) { skate(q, true); },
  metro_skater(q) { skate(q, false); },
  duelist(q) {
    q.plate("M-7 -9L-32 -21L-25 -12L-34 -9L-3 -3Z", "#bb2547");
    walker(q, "kasa", blade, true);
  },
  temple_swordsman(q) {
    q.line("M-24 15L19 -6", dark, 6); q.line("M-24 15L19 -6", gold);
    walker(q, "band", k => { k.g.scale(1.32, 1); blade(k); }, true);
  },
  park_clown(q) {
    walker(q, "jester", k => {
      k.plate("M0 3L2 -6L10 -11L18 -8L22 0L18 8L7 10Z", "#2b334a");
      k.facet("M3 -4L10 -9L16 -6L12 1L3 1Z", "#4a587a");
      k.line("M12 -9Q11 -22 21 -16", dark, 4);
      k.line("M12 -9Q11 -22 21 -16", gold, 2); k.jewel(21, -16, 3.2, gold);
      k.neon("M4 -4L8 0L16 -3L11 6Z");
    });
    q.jewel(-24, -19, 3); q.jewel(20, -23, 3);
  },
  prison_shield(q) {
    q.line("M-19 -20L-13 10", "#ff874c", 4);
    walker(q, "visor", shield);
  },
  prison_flailer(q) {
    walker(q, "helm", k => {
      k.line("M1 1Q9 10 22 0", dark, 4.4);
      k.line("M1 1Q9 10 22 0", gold, 2);
      k.at(23, 0, k.t * 2, () => {
        k.plate("M-9 -7L0 -6L7 -10L6 0L10 8L0 6L-8 10L-6 0Z", "#2e364c");
        k.jewel(0, 0, 4);
      });
    });
  },
  mirror_soldier(q) {
    q.at(-20, 0, -0.4, () => shield(q));
    walker(q, "helm", k => {
      k.at(1, 0, -0.45, () => blade(k)); k.at(1, 0, 0.8, () => blade(k));
    });
  },
  beast_raider(q) {
    walker(q, "pirate", k => {
      k.plate("M0 -3Q18 0 24 -19Q30 6 3 4Z", "#a64d26");
      k.neon("M3 2Q21 4 24 -19Q31 7 3 4Z", gold);
    }, true);
  },
  library_scribe(q) {
    walker(q, "crown", k => {
      k.plate("M-5 12L11 -19L26 -25L20 -10L12 -7L16 -6Z", "#2a233d");
      k.neon("M11 -17L24 -23L19 -11L11 -9Z", gold);
      k.line("M-4 11L19 -18", "#9ad0ff", 1.8);
    }, true);
    q.plate("M-18 4L5 8L3 18L-20 15Z", "#261f38");
    q.line("M-14 8L0 10M-15 11L-4 13", gold, 1.8);
  },
  airship_gunner(q) {
    q.plate("M-8 5L-28 -25L-23 -3L-31 1Z", "#9badc8");
    walker(q, "band", pistol);
  },
  harbor_sentinel(q) {
    q.plate("M-18 14L-16 -20L-12 -22L-13 16Z", q.mid);
    q.neon("M-17 -17H-13L-14 1L-16 6Z");
    walker(q, "visor", lantern);
  },
  market_illusion(q) {
    walker(q, "hood", k => {
      k.plate("M0 0Q5 -24 19 -21Q30 -8 24 12Z", "#291430");
      k.facet("M0 0L10 -19L16 -21ZM0 0L24 -15L26 -9ZM0 0L26 0L24 8Z", "#6b2254");
      k.neon("M6 -18L19 -20L24 -6L21 9L17 -7Z", "#ff5fa2");
    }, true);
  },
  market_thief(q) {
    q.plate("M-6 -6L-18 -10L-25 4L-21 12L-6 8Z", "#814439");
    q.jewel(-18, 1, 4, gold);
    walker(q, "crest", k => { k.g.scale(0.65, 1); blade(k); });
  },
  priest(q) {
    halo(q, 6, "#8effaa");
    walker(q, "crown", staff, true);
  },
  forge_priest(q) {
    walker(q, "veil", k => {
      k.plate("M-2 -5L18 -13L21 11L-2 5Z", "#2a1820");
      k.facet("M2 -4L16 -10L16 0L2 0Z", "#522426");
      k.line("M6 -6L6 5M12 -8L12 7", gold, 2);
      k.neon("M19 -2L30 -6L26 1L30 5L19 5Z");
    }, true);
  },
  core_timecop(q) {
    halo(q, 12, q.accent);
    walker(q, "visor", k => {
      k.line("M1 0L17 -15", gold, 3); k.line("M1 0L14 9", pearl, 2);
      k.jewel(16, -15, 2);
    });
  },
  bellwell_monk(q) {
    walker(q, "hood", staff, true);
    q.at(-14, 5, -0.3, () => bell(q));
  },
  lantern_ferryman(q) {
    q.plate("M-29 14L-16 18H18L27 13L21 23H-22Z", "#1c2632");
    q.line("M-20 19H17", gold, 1.8);
    walker(q, "kasa", k => {
      k.line("M-9 -28L14 24", dark, 5.2); k.line("M-9 -28L14 24", gold, 2.2);
      k.plate("M9 16L18 22L14 28L7 22Z", "#2c3b4c");
    });
  },
  hound(q) {
    legs(q);
    q.plate("M-12 0L-33 -16L-27 -4L-16 5L-21 12L1 7L16 10L26 1L17 -5L8 -18L8 -10L-11 -12Z");
    q.facet("M-30 -12L-11 -1L-18 -5L-3 -8L3 -2L-8 1L-13 6Z");
    q.line("M-14 -4L0 -7L5 -3M-8 2L4 0", q.edge);
    q.neon("M-9 -12L-17 -18L3 -12L6 -6ZM12 -4L21 -1L14 1Z");
    q.facet("M12 3L23 1L20 7L18 4L15 10Z", pearl);
  },
  ice_rhino(q) {
    legs(q);
    q.plate("M-25 4L-23 -8L-8 -19L3 -16L15 -9L20 -3L31 -15L26 3L20 10L-1 7L-14 10Z", "#172d46");
    q.facet("M-22 -6L-9 -16L2 -13L-6 2L-18 1ZM2 -12L14 -6L7 3L-3 1Z", "#315b80");
    q.line("M-12 -14L-9 6M2 -13L4 6", dark, 2.2);
    q.plate("M18 -2L32 -16L26 2L17 4Z", dark);
    q.neon("M-7 -17L2 -22L5 -16L-2 -10ZM20 -1L31 -15L25 0Z", "#52c8ff");
    q.jewel(14, -3, 2.6, "#ff4d6d");
  },
  wreck_angler(q) {
    q.at(-14, 0, q.pulse * 0.24, () => {
      q.plate("M3 0L-16 -14L-11 0L-17 12Z", "#193044");
      q.neon("M-3 -3L-14 -10L-10 0L-14 9L-3 3Z");
    });
    q.plate("M-18 -2L-10 -14L6 -15L20 -8L24 -1L11 4L22 10L10 16L-11 13Z", "#132638");
    q.facet("M-13 -4L-7 -12L8 -11L4 -4L-8 -1Z", "#2b5270");
    q.plate("M8 1L22 -2L18 5L21 10L8 9Z", "#261420");
    q.facet("M11 0L21 -2L18 4L15 1L12 4ZM12 9L19 9L17 5L14 8Z", pearl);
    q.line("M2 -13Q13 -31 24 -18", dark, 4.4);
    q.line("M2 -13Q13 -31 24 -18", q.accent, 1.8);
    q.jewel(24, -18 + q.pulse, 4.2, gold); q.jewel(9, -6, 3, "#ff4d6d");
  },
  shellback(q) {
    claws(q);
    q.plate("M-19 6L-12 -15L-5 -11L3 -23L13 -12L18 7L7 16L-9 13Z", "#1c2c44");
    q.facet("M-16 3L-10 -12L-4 -9L-6 2L3 -19L8 -7L1 4Z", "#385b82");
    q.plate("M-11 4L11 2L8 12L-8 12Z", dark);
    q.neon("M-8 6L8 5L5 10H-5Z");
    q.jewel(-4, 7, 2, gold); q.jewel(5, 7, 2, gold);
  },
  wreck_hermit(q) {
    claws(q);
    q.plate("M-18 8L-21 -3L-10 -19L13 -19L20 0L10 10Z", "#1a2b3d");
    q.facet("M-17 -3L-10 -16H11L3 -10L-11 -6Z", "#35587a");
    q.line("M-12 3L-10 -8L5 -13L12 -4L5 2L-2 -3L3 -6", dark, 3.6);
    q.line("M-12 3L-10 -8L5 -13L12 -4L5 2L-2 -3L3 -6", q.accent, 1.8);
    q.plate("M-10 4H10L8 12H-8Z", dark);
    q.jewel(-5, 9, 2.4, gold); q.jewel(5, 9, 2.4, gold);
  },
  garden_vine(q) {
    q.wheel(5, q.t * 0.48, () => {
      q.at(0, -6, 0.25 + q.pulse * 0.19, () => {
        q.plate("M-5 0Q-19 -17 4 -25L1 -14L8 -16L2 -2Z", "#18362a");
        q.neon("M-4 -2Q-13 -18 4 -25L-5 -12Z", "#4ee89a");
      });
    });
    q.plate("M-15 -7L-4 -15L13 -10L13 8L1 15L-14 8Z", "#2e162c");
    q.facet("M-9 -3L0 -9L10 -3L3 7L-7 8Z", dark);
    q.neon("M-6 -2L0 -6L6 -2L2 5L-4 5Z", "#ff4d6d");
    q.jewel(0, 0, 4.4, gold);
  },
  garden_bellbird(q) {
    wings(q, false);
    q.plate("M-8 -5L0 -16L7 -10L16 -8L8 -5L4 7L10 28L0 21L-8 24L-4 3Z");
    q.neon("M-5 -6L0 -14L4 -11L2 2Z");
    q.at(1, 9, q.pulse * 0.25, () => bell(q));
  },
  library_bat(q) {
    wings(q, true);
    bat(q);
    q.pair(() => {
      q.plate("M4 3L18 4L25 14L9 17Z", "#2a2238");
      q.line("M10 8L17 7M12 12L20 11", gold, 1.6);
    });
  },
  bellwell_bat(q) {
    wings(q, false);
    bat(q);
    q.at(0, 15, q.pulse * 0.35, () => bell(q));
  },
  ice_jelly(q) {
    for (let i = -2; i <= 2; i++) q.at(i * 6, 3, Math.sin(q.t * 6 + i) * 0.22, () => {
      q.plate("M-3.5 0L-4.5 11L0 24L5 11L3.5 0Z", "#162d47");
      q.neon("M-1 11L0 23L2.5 11Z");
    });
    q.plate("M-23 2Q-17 -32 8 -21Q20 -17 22 3L0 9Z", "#152b42");
    q.facet("M-18 -3Q-11 -22 3 -20L-6 -10L6 -11L-5 0Z", "#316085");
    q.line("M-17 0L-6 -16L6 -16L17 0", dark, 2.2);
    q.neon("M-20 0L0 4L20 0L12 6L-2 8Z"); q.jewel(4, -6, 3.2, "#38f2ff");
  },
  phantom(q) {
    spirit(q);
    q.pair(() => q.at(8, -5, -0.7 + q.attack, () => blade(q)));
  },
  temple_shadow(q) {
    q.at(-10, 3, 2.45, () => blade(q));
    walker(q, "veil", blade, true);
    q.neon("M-9 -18L-27 -26L-21 -17L-29 -13Z");
  },
  mirror_invisible(q) {
    spirit(q);
    q.pair(() => q.at(17, 4, 0.35 + q.pulse * 0.15, () => {
      q.plate("M-4 -9L4 -23L6 2L0 15Z", q.mid);
      q.neon("M4 -23L2 5L-4 -9Z", pearl);
    }));
  },
  lantern_ghost(q) {
    spirit(q);
    q.at(14, 4, -0.2, () => lantern(q));
    q.plate("M-6 -11L-24 -19L-13 -6L-26 -3L-9 2Z", q.mid);
  },
  power_lighter(q) {
    spirit(q);
    q.plate("M-15 -10L-5 -24L13 -16L16 -2L9 12L-11 8Z", "#201a3c");
    q.facet("M-11 -9L-4 -20L9 -14L7 -2L-8 1Z", "#3a3166");
    q.plate("M-9 -9L6 -13L12 -4L6 6L-8 4Z", dark);
    q.neon("M-7 -5L-2 -8L2 -3L7 -7L9 -1L3 4L-5 2Z", "#f7f38a");
    q.line("M9 -2L19 -5", dark, 3.6);
    q.jewel(20, -5 + q.pulse * 3, 4.4, gold);
  },
  harbor_bug(q) {
    insect(q);
    q.plate("M-7 0L-23 -18L-5 -10L7 -14L2 0L6 12L-19 19Z");
    q.line("M-14 -3L-4 -6L4 -2M-15 3L-6 0", q.edge, 1.3);
    q.neon("M-19 -15L-5 -8L2 -11L-5 -2ZM-17 16L-3 10L1 4L-7 6Z");
  },
  beast_parasite(q) {
    insect(q);
    q.plate("M3 -6L-5 -22L-8 -12L-20 -19L-15 -6L-27 -3L-16 5L-16 15L1 8Z");
    q.facet("M-5 -18L-2 -6L-12 6L-17 -8Z");
    q.neon("M-20 -19L-8 -12L-7 -4ZM-27 -3L-16 1L-13 6Z");
  },
  clock_gearworm(q) {
    insect(q);
    q.at(-10, 3, 0, () => cog(q, 8));
    q.at(2, -7, 0, () => { q.g.scale(0.63, 0.63); cog(q, 6); });
  },
  inkhall_bug(q) {
    insect(q);
    for (let i = -1; i <= 1; i++) q.at(-4, 0, i * 0.56 + 0.13 * q.pulse, () => {
      q.plate("M0 -4Q-16 -11 -26 -2L-33 -6L-25 4L-12 0L0 5Z");
      q.neon("M-31 -5L-26 0L-9 -4L-23 2Z");
    });
  },
  drone(q) {
    q.pair(() => {
      q.plate("M7 -12L21 -14L24 -5L11 -4Z", "#232e46");
      q.at(16, -9, 0, () => rotor(q));
      q.plate("M6 5L19 6L22 14L9 14Z", "#232e46");
      q.at(14, 10, 0, () => rotor(q));
    });
    machine(q);
  },
  metro_ticket(q) {
    q.plate("M-20 -9H18L14 10L0 17L-15 11Z", "#1e2638");
    q.facet("M-16 -7H14L10 2H-12Z", "#354663");
    q.line("M-12 8H10M-9 12H6", gold, 2);
    q.plate("M-24 -16H24V-11H-24Z", dark);
    q.at(0, -14, 0, () => { q.g.scale(2.1, 0.55); rotor(q); });
    machine(q);
    q.at(12, 3, 0.45, () => pistol(q));
  },
  airship_heli(q) {
    q.plate("M-29 -12L-18 -5L8 -13L23 -6L25 6L15 12L-7 8L-24 2L-30 7Z", "#1c273c");
    q.facet("M-14 -4L8 -11L19 -5L12 1L-10 0Z", "#385075");
    q.plate("M6 -8L21 -4L23 4L8 3Z", dark);
    q.neon("M9 -5L20 -2L21 2L9 1Z", "#ff5a6e");
    q.plate("M-26 -16H26V-11H-26Z", "#283752");
    q.at(0, -14, 0, () => { q.g.scale(2.5, 0.55); rotor(q); });
    q.at(6, 11, 0, () => pistol(q));
  },
  clock_guard(q) {
    q.at(-9, 0, 0, () => cog(q, 7));
    walker(q, "helm", shield);
  },
  park_doll(q) {
    q.line("M-6 3L-24 -12", gold, 3);
    q.at(-23, -11, 0, () => { q.g.scale(0.46, 0.46); cog(q, 6); });
    walker(q, "crest", k => { k.g.scale(0.7, 0.7); bell(k); });
    q.plate("M-15 -16L-7 -19L-7 -29L6 -29L8 -18L14 -16Z");
    q.line("M-7 -20H8", gold, 3);
  },
  prism(q) {
    q.wheel(4, q.t * 1.15, i => {
      q.plate("M-7 -4L-11 -16L0 -27L11 -16L7 -4Z", i % 2 ? "#2b163d" : "#182c4d");
      q.neon("M-6 -15L0 -25L6 -15L0 -10Z", i % 2 ? "#ff4d94" : "#38bdf8");
    });
    q.plate("M-12 0L0 -13L12 0L0 13Z", "#161a30");
    q.jewel(0, 0, 5.5, pearl);
  },
  coil(q) {
    q.wheel(3, q.t * 1.15, () => {
      q.plate("M-5 -4L-11 -21L-3 -26L7 -20L5 -5Z", "#1e2444");
      q.neon("M-8 -21L-3 -25L6 -20L3 -17Z");
      q.line("M0 -20L8 -9L12 -14L17 -5", dark, 3.6);
      q.line("M0 -20L8 -9L12 -14L17 -5", gold, 1.8);
    });
    q.jewel(0, 0, 6);
  },
  power_pylon(q) {
    halo(q, 5, gold);
    q.plate("M-17 17L-13 5L-9 -19L0 -28L9 -19L13 5L17 17Z", "#1e1a44");
    q.facet("M0 -25L7 -18L10 5L14 14L0 12Z", "#352e6e");
    q.neon("M-14 -13L14 -13L12 -8H-12ZM-15 -2H15L13 3H-13Z");
    q.jewel(0, 9, 4.4, gold);
  },
  mortar(q) {
    q.pair(() => q.plate("M4 -2L19 2L24 15L8 18Z", "#262334"));
    machine(q);
    q.at(0, 0, -0.78 + q.attack * 0.36, () => {
      q.plate("M-4 -8L24 -10L28 -4V4L24 10L-4 8Z", "#22293e");
      q.neon("M8 -4H26V4H8Z", "#ff8a4a");
    });
  },
  forge_golem(q) {
    q.pair(() => q.plate("M6 -8L21 -22L24 -6L18 8Z", "#241926"));
    titan(q);
    q.neon("M-8 8L-6 -4L-2 2L2 -8L7 5L0 13Z", "#ff7426");
  },
  core_colossus(q) {
    halo(q, 6, gold); titan(q);
    q.plate("M-11 -16L-13 -28L-4 -22L0 -31L4 -22L13 -28L11 -16Z", "#2c1f3d");
    q.neon("M-9 -19L-10 -25L-3 -21L0 -28L3 -21L10 -25L9 -19Z", gold);
    q.jewel(0, 2, 5.5, gold);
  },
  inkhall_guard(q) {
    titan(q);
    q.plate("M-13 -14H13L15 11L0 16L-15 11Z", "#2b1b32");
    q.line("M-8 -9H8V5H-3V-1H3M-7 -5V9H7", "#9ad0ff", 2.2);
  },
};

function legs({ pair, at, plate, neon, t }) {
  pair(sign => at(10, 4, Math.sin(t * 14) * sign * 0.34, () => {
    plate("M-5 -3L5 -5L8 8L6 12L11 15L1 16L0 8Z");
    neon("M0 8L7 5L5 10L1 12Z");
  }));
}
function claws({ pair, at, plate, neon, attack, edge, facet }) {
  pair(() => at(13, 4, attack * 0.46, () => {
    plate("M-2 3L8 0L9 -13L18 -6L16 8L9 14L0 12Z");
    facet("M10 -11L17 -6L15 5L11 0Z", edge);
    neon("M1 10L9 11L16 4L11 15L0 13Z");
  }));
}
function wings({ pair, at, t, plate, facet, neon }, paper) {
  pair(() => at(2, -2, Math.sin(t * 12) * 0.24, () => {
    plate(paper ? "M0 3L9 -14L31 -17L23 6L14 -1L9 8Z" :
      "M0 4L8 -13L34 -21L25 -5L29 -4L15 4L18 8L4 7Z");
    facet("M4 0L11 -12L30 -17L19 -8Z");
    neon("M6 1L29 -16L17 -5L14 2Z");
  }));
}
function bat(q) {
  q.plate("M-10 -17L0 -10L10 -19L8 4L0 15L-8 3Z");
  q.neon("M-7 -7L-1 -3L-5 -2ZM8 -8L2 -3L6 -2Z", gold);
}
function spirit({ plate, neon, facet, at, pulse }) {
  at(-2, -3, pulse * 0.15, () => {
    plate("M-5 -9L11 2L1 23L-5 16L-22 25L-15 7L-26 9Z");
    facet("M-19 22L-9 3L1 5Z");
    neon("M-20 23L-13 10L-9 11Z");
  });
  plate("M-13 -6Q-5 -31 13 -14L16 -1L4 7Z");
  facet("M-5 -6L8 -12L14 -3L8 3Z", dark);
  neon("M0 -7L11 -8L7 -4Z");
}
function insect({ pair, at, plate, facet, neon, jewel, attack, t, edge }) {
  pair(sign => at(4, 0, 1.57 * sign, () => {
    plate("M-8 0L-20 7L-12 9L-17 16L-6 11L3 2Z", "#26334a");
  }));
  // Unified armored abdomen & thorax bridge so body never disconnects from mandibles
  plate("M-20 0L-11 -11L5 -10L11 0L5 10L-11 11Z");
  facet("M-16 0L-9 -8L4 -7L6 0L-9 2Z", edge);
  at(12, 0, 0.16 * Math.sin(t * 8) + attack * 0.14, () => {
    plate("M-11 0L-6 -11L9 -12L17 -4L6 -5L3 0L14 4L9 11L-6 9Z");
    neon("M-3 -8L9 -11L15 -5L7 -8ZM-3 5L11 5L9 9Z");
    jewel(-3, -2, 3.2, gold);
  });
}
function machine({ plate, facet, neon, jewel, edge }) {
  plate("M-17 -4L-9 -11L11 -9L18 0L11 9H-10Z");
  facet("M-16 -4L-9 -9L8 -8L13 -5Z", edge);
  neon("M-10 0L13 -3L8 3H-6Z");
  jewel(4, 0, 3);
}
function rotor({ wheel, plate, neon, t, jewel }) {
  wheel(3, t * 16, () => {
    plate("M0 2L-4 -7L0 -12L3 -9L2 0Z");
    neon("M-3 -7L0 -12L3 -9L0 -7Z");
  });
  jewel(0, 0, 2);
}
function titan({ pair, at, plate, facet, neon, attack, edge }) {
  // Grounded heavy juggernaut torso, armored legs, helmet visor, & heavy gauntlets
  pair(sign => plate(sign < 0 ? "M-13 11L-5 11L-6 23L-16 23Z" : "M5 11L13 11L16 23L6 23Z", dark));
  plate("M-19 -10L0 -18L19 -10L14 14L0 17L-14 14Z");
  facet("M-15 -8L0 -15L15 -8L9 1L-9 1Z", edge);
  plate("M-8 -19L0 -24L8 -19L7 -11L-7 -11Z", dark);
  neon("M-6 -16H6L4 -13H-4Z");
  pair(() => at(17, -2, attack * 0.44, () => {
    plate("M-6 -9L6 -12L14 -2L12 15L1 18L-6 9Z");
    facet("M-4 -7L5 -10L11 -3L5 2Z", edge);
    neon("M-2 7L12 4L11 7L-1 10Z");
  }));
}

const tones = {
  skater: "#5ef2c2", hound: "#ff5a48", drone: "#ffd166", mortar: "#ff8a4a", priest: "#9fe8b8",
  shellback: "#7fd8ff", phantom: "#a9b8ff", prism: "#ff9ecb", coil: "#8ea2ff", duelist: "#f5c451",
};
export function fieldModel(spec) {
  const model = models[spec.id];
  if (!model) throw Error("Missing field model: " + spec.id);
  return (g, e, time, bloom) => paintUnit(g, e, time, bloom, model, spec);
}
export const FOE_ART = Object.fromEntries(Object.entries(tones).map(([id, trim]) =>
  [id, fieldModel({ id, trim, body: "#23304a", glow: pearl })]));
