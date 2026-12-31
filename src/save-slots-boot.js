// 开机第一件事：上次换存档换到一半就断了的话，先退回去。要排在 main.js 的第一行，赶在各个系统读档之前
import { recoverSwitch } from "./save-slots.js";

try { if (recoverSwitch()) console.warn("上次换存档没有换完，已经退回原来那一档"); }
catch (error) { console.error("存档位没有恢复成", error); }
