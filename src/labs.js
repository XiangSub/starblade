// 开发时调音效、调手感的面板，玩家看不到。要用时在控制台执行 localStorage.starblade_labs = 1 再刷新
export const LABS_OPEN = globalThis.localStorage?.getItem("starblade_labs") === "1";
