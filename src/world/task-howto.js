// 城外每张图的机关：现在要做什么、那东西长什么样、到了怎么做。{打} 按手里的兵器换成砍、射、锯
const HIT = { bow: "射它一箭", chainsaw: "用链锯锯它一下", pistols: "打它一枪", flyswords: "射它一剑", gauntlets: "打它一拳", hammer: "砸它一锤" };
const hitWith = weaponId => HIT[weaponId] || "砍它一刀";

const TASKS = Object.freeze({
  metro: { title: "砍下铁轨边的道岔", name: "道岔", act: "{打}", how: "道岔是铁轨边挂着红牌的扳杆，走到跟前{打}。听见喇叭就离开铁轨，车会撞人" },
  wreck: { title: "打捞沉在水边的箱子", name: "沉箱", act: "走过去", how: "先打倒箱子旁边的看守，再走到箱子上就能捞起来。涨潮前离开低处的木板" },
  garden: { title: "采下星花", name: "星花", act: "走过去", how: "先打倒花旁边的看守，再走到花跟前就能采下" },
  park: { title: "打爆头奖气球", name: "头奖气球", act: "{打}", how: "头奖气球是戴金冠的红气球，{打}就爆。普通气球打爆了回血、回能量" },
  temple: { title: "赢下三场决斗", name: "对手", act: "走近就开打", how: "走到金色标记那里，对手就会出来。一对一打倒他，再去下一处" },
  clock: { title: "把停住的齿轮打正", name: "齿轮", act: "{打}", how: "走到停住的齿轮旁{打}，它就转回来。钟一响，躲开推过来的那道波" },
  mirror: { title: "拿回真名牌", name: "真名牌", act: "走过去", how: "先打倒牌子旁边的看守，再走到牌子跟前就能拿到" },
  power: { title: "点亮高塔", name: "高塔", act: "{打}", how: "走到塔下{打}，塔就亮了。站在亮处不会被雷劈" },
  beast: { title: "敲响安抚鼓", name: "大鼓", act: "{打}", how: "走到大鼓旁{打}。地上出现箭头就站稳，脚下的巨兽要翻身了" },
  library: { title: "找回丢了的书页", name: "书页", act: "走过去", how: "先打倒书页旁边的看守，再走过去捡起来。书架会挪，门合上了就换条路" },
  bellwell: { title: "敲响回声钟", name: "回声钟", act: "{打}", how: "钟响的时候井水会退，踩着钟声走过去，{打}。停一拍会被冲回来" },
  inkhall: { title: "找出失落的书页", name: "书页", act: "{打}", how: "走到金色标记的书页旁{打}。下墨雨时站在自己砍出来的墨痕上，墨雨淋不到" },
  lantern: { title: "点亮引路的纸灯", name: "纸灯", act: "{打}", how: "走到岸边的纸灯旁{打}，水上会浮出一段灯桥。灯灭之前跑过去，灭了可以再点" },
});

/** 这张图的机关怎么做。没写过的图按通用的说 */
export function taskHowto(map, weaponId) {
  const hit = hitWith(weaponId), fill = text => text.replaceAll("{打}", hit), { title = map.task.label, name = map.task.label, act = "走过去", how = "跟着箭头走到金色标记那里" } = TASKS[map.id] || {};
  return { title, name, act: fill(act), how: fill(how) };
}
