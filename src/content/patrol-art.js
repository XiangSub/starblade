// 3/4 upright comic-noir patrol silhouettes unified with drawRonin & field-art.js.
import { ink } from "../combat-art.js";
import { paintUnit, dark, pearl, gold } from "./field-art.js";
import { walker, blade, shield, halo } from "./foe-art.js";

const windups = new Set(["windup", "aim", "arming", "snipe_aim", "summon_windup", "telegraph"]);

function carbine({ plate, facet, neon, line }) {
  plate("M-4 -4L10 -6L25 -4L27 2L14 4L-4 3Z", "#26334d");
  facet("M4 -5L23 -3L13 -1L4 -1Z", pearl);
  neon("M12 -2H26L24 1H12Z");
  line("M8 -5V3M16 -4V3", dark, 1.8);
}

function triCannon({ plate, facet, neon, line }) {
  plate("M-4 -7L11 -11L24 -8L27 0L24 8L11 11L-4 7Z", "#2e1f38");
  facet("M6 -9L22 -6L14 -2L6 -3Z", pearl);
  neon("M14 -7L25 -6L24 -3H14ZM14 -1H26V2H14ZM14 4H24L25 7L14 7Z");
  line("M8 -10V10", dark, 2);
}

function sniperRail({ plate, facet, neon, line, wind, jewel }) {
  plate("M-12 -2L4 -6L34 -7L36 -2L12 2L-10 5Z", "#1f2e47");
  facet("M4 -5L33 -6L14 -2Z", pearl);
  neon("M12 -4H34V-2H12Z", wind ? gold : "#38bdf8");
  line("M14 -6V0M23 -6.5V-1", dark, 2);
  plate("M2 -10L13 -11L13 -6L2 -6Z", dark);
  if (wind) jewel(37, -4, 3.6, gold);
}

const MODELS = {
  rusher(q) {
    // Low-slung twin-blade crimson cyber-prowler
    q.pair(s => q.at(6, 7, Math.sin(q.t * 14) * s * 0.25, () => {
      q.plate("M-5 -2L4 -4L9 9L14 14L3 15L-1 6Z", dark);
      q.neon("M3 11L12 12L10 15L3 14Z");
    }));
    q.plate("M-20 4L-14 -11L4 -14L17 -5L13 8L-9 10Z");
    q.facet("M-14 -9L4 -12L11 -6L-4 -3Z", q.edge);
    q.plate("M-6 -14L4 -22L16 -14L14 -5L2 -5Z", dark);
    q.neon("M2 -13L15 -11L11 -7L2 -9Z", q.wind ? gold : q.light);
    q.at(10, 0, q.attack * 0.5 + 0.15, () => {
      q.plate("M-4 -4L10 -12L28 -6L18 1L26 9L9 6L-4 4Z", dark);
      q.neon("M8 -9L27 -6L15 -1ZM8 3L25 8L14 4Z", q.wind ? gold : q.accent);
    });
  },
  shooter(q) {
    walker(q, "visor", carbine, false);
    q.plate("M-19 -8L-10 -14L-10 2L-18 4Z", dark);
    q.neon("M-16 -10L-12 -10L-12 0L-16 1Z");
  },
  spread(q) {
    q.plate("M-22 -14L-10 -18L-8 4L-20 6Z", "#261a32");
    q.neon("M-19 -12L-12 -14L-12 -7L-19 -6Z", gold);
    walker(q, "helm", triCannon, false);
  },
  assassin(q) {
    q.at(-6, -4, q.pulse * 0.14, () => {
      q.plate("M8 -6L-12 -8L-26 6L-17 9L-22 20L-6 15L8 21Z", "#1c1534");
      q.neon("M-24 6L-12 0L-16 8Z");
    });
    walker(q, "hood", k => {
      k.at(0, -3, -0.35, () => blade(k));
      k.at(2, 4, 0.55, () => blade(k));
    }, false);
  },
  warden(q) {
    // Colossal horned orange aegis-juggernaut
    q.pair(s => q.at(9, 8, Math.sin(q.t * 8) * s * 0.14, () => {
      q.plate("M-6 -3L6 -4L10 13L14 17L-4 17L-7 6Z", dark);
      q.neon("M-1 13H12V16H-1Z");
    }));
    q.plate("M-23 -12L-11 -22L11 -22L23 -12L18 11L-18 11Z");
    q.facet("M-17 -15L0 -20L17 -15L11 -4L-11 -4Z", q.edge);
    q.plate("M-12 -16L-15 -29L-5 -21L0 -26L5 -21L15 -29L12 -16L9 -8L-9 -8Z", dark);
    q.neon("M-8 -15H8L5 -10H-5Z", q.wind ? pearl : gold);
    q.at(15, 0, q.attack * 0.35, () => shield(q));
    q.at(-16, -2, -q.attack * 0.3, () => {
      q.plate("M-10 -8L2 -12L6 8L-8 10Z", "#2d2028");
      q.neon("M-7 1L3 0L2 5L-6 6Z");
    });
  },
  bomber(q) {
    // Hunched volatile ember-core demo bot
    q.pair(s => q.at(7, 8, Math.sin(q.t * 16) * s * 0.28, () => {
      q.plate("M-4 -2L4 -3L7 10L11 13L-1 13Z", dark);
    }));
    q.plate("M-19 2L-15 -14L0 -20L15 -14L19 2L11 12L-11 12Z");
    q.plate("M-11 -10L0 -15L11 -10L12 3L0 8L-12 3Z", dark);
    const hot = q.wind ? pearl : "#ff5c33";
    q.neon("M-7 -6L0 -11L7 -6L7 1L0 5L-7 1Z", hot);
    q.jewel(0, -3, q.wind ? 4.4 : 3.2, gold);
    q.line("M-14 -8H-8M8 -8H14M-12 4H-7M7 4H12", gold, 2);
  },
  sniper(q) {
    walker(q, "brim", sniperRail, true);
  },
  summoner(q) {
    // Levitating violet hex-monolith herald
    halo(q, 6, q.wind ? gold : "#c084fc");
    q.at(0, Math.sin(q.t * 4) * 2.5, 0, () => {
      q.plate("M0 -24L15 -12L12 10L0 22L-12 10L-15 -12Z");
      q.facet("M0 -21L12 -11L0 -2L-12 -11Z", q.edge);
      q.plate("M-8 -8L0 -15L8 -8L6 5L0 11L-6 5Z", dark);
      q.jewel(0, -3, q.wind ? 5.2 : 4.0, q.wind ? gold : "#d8b4fe");
      q.pair(() => {
        q.plate("M15 -8L24 -14L22 4L14 6Z", "#261b48");
        q.neon("M17 -6L22 -10L21 1L16 3Z");
      });
    });
  },
};

const SPECS = {
  rusher:   { body: "#26182c", trim: "#ff3b6b", glow: "#ff9bb5" },
  shooter:  { body: "#1d283f", trim: "#ff9f1c", glow: "#ffe099" },
  spread:   { body: "#2c1b30", trim: "#fb7185", glow: "#ffc2ce" },
  assassin: { body: "#1f1738", trim: "#c084fc", glow: "#ecd4ff" },
  warden:   { body: "#2a2024", trim: "#f97316", glow: "#ffd199" },
  bomber:   { body: "#2c1c20", trim: "#ff5c33", glow: "#ffd166" },
  sniper:   { body: "#18283e", trim: "#38bdf8", glow: "#bdf2ff" },
  summoner: { body: "#221840", trim: "#a855f7", glow: "#e9d5ff" },
};

export function drawPatrol(g, e, time, bloom, size) {
  const model = MODELS[e.type];
  if (!model) return;
  const spec = SPECS[e.type];
  const charge = windups.has(e.state);
  const light = e.chillTimer > 0 ? "#94efff" : (e.color || spec.trim);
  g.save();
  if (e.type === "shooter" && e.state === "backstep") {
    const lift = Math.sin(Math.PI * (e.stateTimer || 0) / 0.36);
    g.scale(1 + lift * 0.14, 1 + lift * 0.14);
    ink(g, "M12 -11L34 -9L15 -7ZM12 11L32 9L15 7Z", light);
  }
  if (e.type === "shooter" && e.state === "reload") {
    g.strokeStyle = light; g.lineWidth = bloom ? 4 : 2;
    g.beginPath(); g.arc(0, 0, 26, -Math.PI / 2, Math.PI * (1.5 - 2 * (e.stateTimer || 0) / 1.45)); g.stroke();
  }
  if (e.type === "assassin" && !charge && e.state !== "lunge") g.globalAlpha *= 0.85;
  paintUnit(g, { ...e, hitFlash: 0 }, time, bloom, model, { ...spec, trim: light }, false);
  g.restore();
}

export function isPatrol(type) {
  return Object.hasOwn(MODELS, type);
}
