// 各区、各种气氛的音量校准。同一句旋律换了乐器，响度能差 18 dB，这里把它们拉到同一把尺上：
// 平时最轻，打斗响一点，首领战最响。改了编曲或音色后跑 scripts/check-music-levels.mjs 重新量（要开着鼓点那层量）。
export const MUSIC_TARGET = Object.freeze({ explore: -24, battle: -22, boss: -21 }); // 音乐总线上的响度（LUFS）

// 校准量（分贝）。首领编曲不分区；没写到的是 0
const TRIM = Object.freeze({
  harbor: { explore: 0, battle: 0.2 }, market: { explore: 7.5, battle: 6.3 }, forge: { explore: 7.5, battle: 5.4 }, ice: { explore: 8.1, battle: 5.7 }, core: { explore: 2.5, battle: 2.5 },
});
const BOSS_TRIM = 4.2;

export function musicTrim(mode, zone = null) {
  if (mode === "boss") return BOSS_TRIM;
  return TRIM[zone]?.[mode] ?? 0;
}

// 总输出的软顶：0.7 以下原样通过，以上越来越平，最高不超过 -1 dB，激烈时不会破音
export const CEILING = 10 ** (-1 / 20);
const KNEE = 0.7, CURVE_RANGE = 4;
export function softCeiling(x) {
  const size = Math.abs(x);
  return size <= KNEE ? x : Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh((size - KNEE) / (CEILING - KNEE)));
}
export function ceilingCurve(points = 8193) { return Float32Array.from({ length: points }, (_, i) => softCeiling((i / (points - 1) * 2 - 1) * CURVE_RANGE)); }
const OUTPUT_DB = -2; // 整局大约 -17 LUFS，长时间玩不累耳朵
export const CEILING_DRIVE = 10 ** (OUTPUT_DB / 20) / CURVE_RANGE;
