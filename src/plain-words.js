// 头上飘的字：只有老玩家懂的词，换成一看就明白的话。兵器自己的文件里照旧写原来的名字
const PLAIN = Object.freeze({
  "居合就绪!": "收好刀了，下一刀更远更重!",
  "真·居合拔刀斩!!": "掐得正准，必定暴击!!",
});

export const plainWords = text => PLAIN[text] ?? text;
