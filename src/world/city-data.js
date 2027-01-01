// 裂渊城的地图数据：五个区围着深渊，由桥连成一圈。坐标单位是像素。
export const CITY_W = 3600;
export const CITY_H = 2400;

export const ZONES = {
  harbor: { name: "雨港下城", en: "RAIN HARBOR", floor: "#39435a", walk: "#4c5872", wall: ["#0d1322", "#2a3757"], neon: ["#35e6ff", "#ff3d9a", "#8b7bff"], air: "rain" },
  market: { name: "天桥集市", en: "SKYBRIDGE MARKET", floor: "#4a3d4c", walk: "#665064", wall: ["#1b1120", "#4a2f4c"], neon: ["#ffb347", "#ff5fa2", "#5ef2c2"], air: "rain" },
  forge: { name: "熔炉区", en: "THE FORGE", floor: "#4a3a33", walk: "#624a3e", wall: ["#1a0e0a", "#54301f"], neon: ["#ff7a2e", "#ffd166", "#ff4d3d"], air: "ember" },
  ice: { name: "冰封水厂", en: "FROZEN WATERWORKS", floor: "#4d637a", walk: "#6d879f", wall: ["#101d2e", "#3f5f7d"], neon: ["#9be8ff", "#5aa9ff", "#e8fbff"], air: "snow" },
  core: { name: "裂渊中枢", en: "THE RIFT", floor: "#3f3b5c", walk: "#5a5480", wall: ["#120e24", "#3b3266"], neon: ["#f5c451", "#b58cff", "#35e6ff"], air: "ember" },
};

// 能走的地面。bridge 表示桥，两端会和陆地重叠一点，走过去不会卡住。
export const PLATES = [
  { zone: "harbor", x: 200, y: 1300, w: 1300, h: 900 },
  { zone: "market", x: 1950, y: 1350, w: 1450, h: 850 },
  { zone: "forge", x: 2300, y: 200, w: 1100, h: 800 },
  { zone: "ice", x: 200, y: 200, w: 1050, h: 750 },
  { zone: "harbor", x: 1500, y: 1636, w: 450, h: 168, bridge: "x" },
  { zone: "market", x: 2741, y: 1000, w: 168, h: 350, bridge: "y" },
  { zone: "ice", x: 616, y: 950, w: 168, h: 350, bridge: "y" },
  { zone: "core", x: 1250, y: 501, w: 1050, h: 168, bridge: "x" },
];
export const THRONE = { x: 1775, y: 585, r: 330 };

const b = (zone, x, y, w, d, h, text) => ({ zone, x, y, w, d, h, text });
export const BUILDINGS = [
  // 雨港：左边是窄巷，右下是卸货码头
  b("harbor", 240, 1340, 140, 256, 210, "雨港"), b("harbor", 440, 1340, 140, 112, 150, "修伞"), b("harbor", 440, 1500, 140, 96, 260, "鱼档"),
  b("harbor", 820, 1340, 290, 256, 300, "拉面"), b("harbor", 1150, 1340, 310, 256, 165, "修刀"), b("harbor", 240, 1844, 150, 316, 260, "深夜"), b("harbor", 445, 1844, 135, 140, 190, "旅店"), b("harbor", 445, 2030, 135, 130, 330, "当铺"),
  // 集市：左下是三家挤在一起的小铺，右上是露天广场
  b("market", 1990, 1390, 320, 206, 190, "集市"), b("market", 2350, 1390, 355, 206, 285, "义体"), b("market", 1990, 1844, 170, 316, 310, "黑市"), b("market", 2215, 1844, 200, 130, 150, "茶馆"), b("market", 2215, 2030, 200, 130, 240, "算命"), b("market", 2470, 1844, 235, 316, 175, "烤串"), b("market", 2945, 1900, 415, 260, 340, "典当"),
  // 熔炉：上面一排炉膛，右下是浇铸场
  b("forge", 2340, 240, 160, 225, 200, "熔炉"), b("forge", 2550, 240, 155, 225, 320, "风箱"), b("forge", 2945, 240, 415, 180, 290, "锻造"), b("forge", 2340, 705, 365, 255, 260, "危险"),
  // 水厂：左上是冻住的蓄水池，建筑都靠右
  b("ice", 820, 240, 160, 225, 180, "冷库"), b("ice", 1035, 240, 175, 225, 300, "水塔"), b("ice", 240, 705, 340, 205, 280, "泵站"), b("ice", 820, 705, 390, 205, 235, "封锁"),
];

export const STREETS = [[200, 1720, 3400, 1720], [700, 200, 700, 2200], [2825, 200, 2825, 2200], [200, 585, 3400, 585]];
export const CROSSINGS = [[700, 1720], [2825, 1720], [2825, 585], [700, 585]];

const row = (list, kind, w, d, h) => list.map(([x, y, color]) => ({ x, y, w, d, h, color, kind }));
export const PROPS = [
  // 天桥集市 8 处斜俯视夜市摊位（76×36×52，略南移 4px 彻底让出老陈/阿岚/大虎脚底留白，统一暗绯紫主色）
  ...row([[2000, 1806, "#7e2c4e"], [2082, 1806, "#5a2846"], [2235, 1806, "#7e2c4e"], [2322, 1806, "#6a3352"], [2486, 1806, "#7e2c4e"], [2574, 1806, "#5a2846"], [2958, 1862, "#7e2c4e"], [3160, 1862, "#6a3352"]], "stall", 76, 36, 52),
  // 雨港与熔炉旧化工业货箱（统一 36×34×36，避开名牌、熔岩槽、传送带与秘宝）
  ...row([[472, 1604], [512, 1608], [1154, 1604], [840, 2148], [880, 2152]], "crate", 36, 34, 36),
  ...row([[2948, 916], [2990, 916], [3292, 916], [3334, 916]], "crate", 36, 34, 36),
  // 冰封水厂 3 座斜俯视圆柱冷库罐（70×58×86，避开蓄水池、冰面与封锁楼体）
  ...row([[840, 634], [980, 634], [1120, 634]], "tank", 70, 58, 86),
  // 雨港停放工业轿车（统一 174×80×44，低饱和分区色，避开主道、窄巷、存档点与城门；别停在楼和路口的夹角里，斜着走会卡死）
  ...row([[215, 1762, "#1c2d40"], [980, 2112, "#242d42"], [1276, 1836, "#1f3142"]], "car", 174, 80, 44),
];

export const LAVA = [[2738, 220, 9, 270], [2738, 690, 9, 300], [2903, 220, 9, 270], [2320, 497, 405, 9], [2930, 497, 450, 9], [2320, 664, 405, 9], [2930, 960, 450, 9]];
export const BARRELS = [[2560, 560], [2620, 640], [3180, 520], [3240, 560], [2790, 880], [1000, 1690], [3300, 1700], [520, 560]];

// 存档点：靠近就回满血并记住这里。
export const SHRINES = [
  { id: "harbor", x: 610, y: 1752, label: "雨港" }, { id: "market", x: 2825, y: 1530, label: "集市" },
  { id: "forge", x: 2825, y: 330, label: "熔炉" }, { id: "ice", x: 700, y: 330, label: "水厂" }, { id: "core", x: 1390, y: 585, label: "中枢" },
];

// 每个区一位首领带着手下守钥匙，打败就拿到钥匙，之后不再出现。
export const KEYS = [
  { id: "harbor", x: 1130, y: 1970, color: "#35e6ff", name: "雨钥匙", lord: "lord_harbor", squad: [["harbor_sentinel", -130, -70], ["harbor_bug", 130, -70]] },
  { id: "market", x: 3150, y: 1580, color: "#ffb347", name: "灯钥匙", lord: "lord_market", squad: [["market_illusion", -120, -90], ["market_thief", 120, -90], ["market_illusion", 0, 120]] },
  { id: "forge", x: 3130, y: 740, color: "#ff7a2e", name: "火钥匙", lord: "lord_forge", squad: [["forge_golem", 0, -140]] },
  { id: "ice", x: 420, y: 410, color: "#9be8ff", name: "冰钥匙", lord: "lord_ice", squad: [["ice_jelly", -120, 90], ["ice_rhino", 120, 90], ["ice_jelly", 0, -140]] },
];

// 街上的巡逻：[种类, 起点 x, y, 终点 x, y]。每个区再按 MATES 给他们配上同伴，不会落单。
export const PATROLS = [
  ["rusher", 850, 1672, 1100, 1672], ["shooter", 700, 1900, 700, 2120], ["rusher", 700, 1380, 700, 1560], // 码头首领家门口不站巡逻，免得清巡逻时把它惊动
  ["rusher", 1560, 1690, 1880, 1690], ["shooter", 1880, 1754, 1580, 1754],
  ["rusher", 2600, 1760, 2700, 1760], ["spread", 2825, 1900, 2825, 2080], ["assassin", 2960, 1770, 2860, 1770], ["rusher", 2760, 1700, 2980, 1700],
  ["shooter", 2790, 1060, 2790, 1290], ["rusher", 2860, 1290, 2860, 1060],
  ["bomber", 2400, 610, 2680, 610], ["warden", 2825, 760, 2825, 930], ["bomber", 2860, 440, 2860, 300], ["shooter", 3000, 520, 3330, 520],
  ["sniper", 330, 600, 560, 600], ["shooter", 700, 760, 700, 900], ["rusher", 660, 1010, 660, 1240], ["rusher", 740, 1240, 740, 1010], ["summoner", 900, 560, 1120, 560],
  ["assassin", 1330, 620, 1440, 620], ["spread", 2060, 560, 2200, 560], ["rusher", 1600, 760, 1760, 800],
];
export const MATES = { harbor: ["harbor_sentinel", "harbor_bug"], market: ["market_illusion", "market_thief"], forge: ["forge_golem", "forge_priest"], ice: ["ice_jelly", "ice_rhino"], core: ["core_colossus", "core_timecop"] };

// 通往别处的门。need 是要先拿到的钥匙，"all" 表示四把都要。
export const GATES = [
  { to: "metro", x: 262, y: 1640, need: "harbor" }, { to: "wreck", x: 1430, y: 2130, need: "harbor" }, { to: "park", x: 2825, y: 2150, need: "market" },
  { to: "power", x: 3350, y: 600, need: "forge" }, { to: "garden", x: 240, y: 560, need: "ice" }, { to: "clock", x: 2230, y: 610, need: "all" },
];

export const FOLK = {
  luo:        { x: 2230, y: 1698, name: "阿洛",   role: "机修师",   coat: "#c9752e", hat: "#e9b04c", line: "裂渊底下的巨像醒了，过来，我把全城局势讲给你听。", met: "拿不准该去哪儿，就来问我。" },
  shopkeeper: { x: 2055, y: 1765, name: "老陈",   role: "集市商店", coat: "#8f3258", hat: "#ffb347", isShop: true, line: "要买护板、道具，还是学新招？都在里头，自己挑。" },
  teahouse:   { x: 2330, y: 1765, name: "阿岚",   role: "茶馆老板", coat: "#2c6b63", hat: "#5ef2c2", line: "雨夜喝口热茶。坐下歇歇，聊聊城里的风声。" },
  skewer:     { x: 2515, y: 1765, name: "大虎",   role: "烤串摊主", coat: "#7d2f24", hat: "#ff7a2e", line: "刚烤好的星火肉串！来一串，我给你讲熔炉区的门道。" },
  fortune:    { x: 3095, y: 1825, name: "盲眼周", role: "算命先生", coat: "#3b2c66", hat: "#b58cff", line: "气运随刀光流转……且听老朽算一卦钥匙与秘宝方位。" },
  bladesmith: { x: 1262, y: 1690, name: "老铁",   role: "修刀铺主", coat: "#3e4a61", hat: "#ffd166", line: "你这把星刃底子不错！坐下聊聊锻刀和雨港暗巷的秘密。" },
  engineer:   { x: 2875, y: 390,  name: "苏禾",   role: "熔炉技师", coat: "#a83b28", hat: "#ff9f43", line: "总闸快压不住高温了！听我说冲压机和熔心监工的弱点。" },
  watcher:    { x: 765,  y: 390,  name: "林伯",   role: "水厂守闸", coat: "#285478", hat: "#9be8ff", line: "冷库水位每隔一阵就暴涨。过来聊两句，我指点你怎么过断桥。" },
};
export const START = { x: 420, y: 1720 };
