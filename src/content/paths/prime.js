// 「下一刀直接是末击」还在不在。单独放一个文件：双枪、御剑、弓每帧要问它，不能把整套武极都拉进去
import { pathOf } from "./index.js";

const NEVER = -Infinity;
export const primeFor = (game, seconds) => { game.player.primeUntil = game.time + seconds; };
export const dropPrime = game => { game.player.primeUntil = NEVER; };
export const isPrimed = game => pathOf(game) === "martial" && game.time < (game.player.primeUntil ?? NEVER);
// 弓用：拉弓的时候问一次，问到了就用掉
export function takePrime(game) {
  if (!isPrimed(game)) return false;
  dropPrime(game);
  return true;
}
