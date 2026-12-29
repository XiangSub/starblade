// V0079 分轨音量与声音无障碍：音乐 / 音效 / 界面 / 播报四条独立音量总线，单声道下混与纯函数辅助。
export const AUDIO_BUSES = Object.freeze([
  { id: "music", key: "musicVolume", label: "音乐", desc: "主题编曲与区域配乐" },
  { id: "sfx", key: "sfxVolume", label: "音效", desc: "兵器、命中、弹反与环境音" },
  { id: "ui", key: "uiVolume", label: "界面", desc: "按钮、菜单与提示交互" },
  { id: "announce", key: "announceVolume", label: "播报", desc: "连杀播报、预警与方向提示" },
]);

export const DEFAULT_AUDIO_SETTINGS = Object.freeze({
  musicVolume: 80,
  sfxVolume: 90,
  uiVolume: 80,
  announceVolume: 85,
  mono: false,
});

export function clampVolume(v, fallback = 80) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}
export function volumeToGain(v) {
  return Math.max(0, Math.min(1, Number(v) / 100));
}
export function audioSettingsFrom(data = {}) {
  return {
    music: volumeToGain(clampVolume(data.musicVolume, 80)),
    sfx: volumeToGain(clampVolume(data.sfxVolume, 90)),
    ui: volumeToGain(clampVolume(data.uiVolume, 80)),
    announce: volumeToGain(clampVolume(data.announceVolume, 85)),
    mono: !!data.mono,
  };
}

// 立体声 -> 单声道下混：L/R 各乘 0.5 后合并到单声道，左右耳得到完全相同的声音
export function buildMonoDownmix(ctx, input, output) {
  const splitter = ctx.createChannelSplitter(2);
  const left = ctx.createGain(), right = ctx.createGain();
  left.gain.value = 0.5; right.gain.value = 0.5;
  let merger;
  if (typeof ctx.createChannelMerger === "function") {
    merger = ctx.createChannelMerger(1);
    input.connect(splitter);
    splitter.connect(left, 0);
    splitter.connect(right, 1);
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 0);
    merger.connect(output);
  } else {
    input.connect(splitter);
    splitter.connect(left, 0);
    splitter.connect(right, 1);
    left.connect(output);
    right.connect(output);
    merger = null;
  }
  return { splitter, left, right, merger };
}
