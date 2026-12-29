# 内容接入

从独立 ES 模块导出带稳定 id 的对象，在 ../registry.js 对应 catalog 中显式引入，或放入本目录对应清单。注册时拒绝空 id 和重复 id。数组顺序影响初始兵器、每日轮换和选卡，请在末尾追加，保留旧 id。

- 兵器参照 katana.js。用现有 style 复用动作，可选 update(game, dt, realDt) 和 onSlash(game, attack)。attack 包含 step、aim、isHeavy、riposte，可写入 rangeMult、damageMult、forceCrit。特殊状态存放在 game.player，切勿写入共享定义。
- 敌人参照 rusher.js。create 返回新实例，update 收到目标距离、角度和减速倍率。size 是绘制尺寸，sprite 不填时沿用 id。新 Boss 的 create 应设 isBoss。与普通敌人使用不同 id。
- 地形参照 terrain.js。build 接受场地中心、放置函数和地形数组。升级、精英词缀和挑战词缀分别维护在 upgrades.js、affixes.js、mutators.js。
- 事件通过 game.events.on(name, handler) 订阅，返回退订函数。业务逻辑用 step，渲染用 draw，不在渲染中改变战斗状态。
