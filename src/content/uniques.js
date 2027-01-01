// 隐藏区域的遗物。机关可以提前解，四把钥匙齐了才拿得到，哪个难度都有（转职只有修罗有，不能拿它当门槛）。
export const UNIQUES = [
  {
    id: "relic_bell", name: "哑钟", region: "bellwell", from: "倒悬钟井", hint: "去古寺竹林找古钟，或去钟楼齿轮城找停摆的齿轮。靠近暗门，按 G。",
    color: "#51688d", accent: "#ffda88", cost: 0, gift: "hidden",
    story: "守井人把钟舌摘了，怕惊醒水底的孩子。可有人举刀时，它还会响一声。",
    trait: "右键看破成功时，周围的时间会慢下来。", price: "擦身闪仍能反击，但不再减慢时间。",
    art: '<circle cx="60" cy="21" r="13" stroke="#fcd887" stroke-width="8"/><path fill="#334466" d="M15 92Q30 73 30 49Q32 26 60 25Q88 26 90 49Q90 73 105 92Z"/><path fill="#85c7cd" d="M29 78L38 45Q43 33 60 32L53 78Z"/><path fill="#ffce76" d="M10 85H110L114 101H6ZM25 48H95V60H25Z"/><path stroke="#f9edcb" d="M12 36L4 60M108 36L116 60"/>',
  },
  {
    id: "relic_ink", name: "断章笔", region: "inkhall", from: "墨影回廊", hint: "蜂巢书库的书架后、监狱高塔的墙缝里都有一道墨痕。靠近暗门，按 G。",
    color: "#383762", accent: "#b3dcff", cost: 0, gift: "hidden",
    story: "抄书人只写到敌人露出破绽那一行。余下的半句，他用脚步写完。",
    trait: "破防后，隔几步也能按 X 滑过去终结。墙和深渊会挡住去路。", price: "敌人的破防时间缩短三成。",
    art: '<path d="M8 101Q12 53 55 27Q13 62 29 100L83 87L23 110Z" fill="#73acc6"/><path fill="#353465" d="M45 73L91 8L108 21L57 82Z"/><path fill="#bfdbff" stroke="none" d="M50 70L92 12L96 15Z"/><path fill="#fff6e2" d="M43 69L60 83Q50 105 15 110Q32 98 29 86Z"/><path fill="#e9b460" d="M44 58L71 78L62 90L35 69ZM85 13L94 3L113 17L105 29Z"/>',
  },
];

export const wearing = (game, id) => !!game.world?.active && !game.trial && !game.retroV1 &&
  game.world.save?.gear?.relic === id && !!game.world.save.gearOwned?.includes(id);

export function startFocus(game) {
  game.slowMoTimer = Math.max(game.slowMoTimer, 0.85 + game.player.mods.chrono * 0.4);
  game.audio.setSlowMo(true);
}
