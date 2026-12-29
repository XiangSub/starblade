import { traits } from "./elite-traits.js";
export const affixes = [
  { id: "frenzied",  label: "狂暴",     color: "#ff3b6b" },
  { id: "voltaic",   label: "电磁",     color: "#38f2ff" },
  { id: "splitter",  label: "分裂",     color: "#c084fc" },
  { id: "zero_aura", label: "零度光环", color: "#38f2ff", element: "ice" },
  { id: "ice_thorn", label: "冰刺护甲", color: "#7dd3fc", element: "ice" },
  { id: "snowblind", label: "雪盲",     color: "#e0f2fe", element: "ice" },
  ...traits,
];
