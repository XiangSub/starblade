<div align="center">

<a href="https://ensis.pages.dev/"><img src="docs/github/cover.jpg" alt="星刃裂渊 STARBLADE：斗笠剑客握刀的特写，身后是绯红的斜切天空" width="100%"></a>

### [▶ 立即游玩](https://ensis.pages.dev/play/)　·　[⬇ 下载安装包](https://github.com/XiangSub/starblade/releases/latest)　·　[官网](https://ensis.pages.dev/)

</div>

雨一直下，城中央裂开一道光。提一把刀进城，集齐四把钥匙与八道封印，斩掉吞下最后光芒的星渊巨像。

键鼠操作的俯视角动作游戏，免费测试版。打开网页就能玩，也有 Windows 和 Mac 版。

<table>
  <tr>
    <td width="50%"><img src="docs/github/shot-slash.jpg" alt="一刀劈出金色弧光，首领破防"></td>
    <td width="50%"><img src="docs/github/shot-boss.jpg" alt="雨港码头上与雨夜刽子手对峙"></td>
  </tr>
</table>

<sub>截图来自正在制作的下一版，画面与现在能下载到的版本会有不同。</sub>

## 三个人，十把兵器

<img src="docs/github/characters.jpg" alt="星刃行者、绯红剑鬼、霜月影" width="100%">

<img src="docs/github/weapons.jpg" alt="十把兵器：太刀、影刃、重镰、星矛、回旋刃、重拳、船锚、弓、战锤、链锯" width="100%">

每把兵器的拿法和打法都不同，战斗中滚一下滚轮就能换。

## 一座城，城外十二张地图

<img src="docs/github/shot-market.jpg" alt="天桥集市，商店老板和住民站在霓虹灯下" width="100%">

集市上老陈卖装备，阿岚泡茶，大虎烤串。走出城门，路就不太平了：每张地图有自己的地形、机关和首领。

## 操作

| 按键 | 动作 |
| --- | --- |
| `W` `A` `S` `D` | 移动 |
| 鼠标左键 | 出刀，按住蓄力 |
| 鼠标右键或 `E` | 弹反 |
| 空格 | 冲刺躲开 |
| 滚轮 | 换兵器 |
| `Q` / `X` | 星核爆发 / 终结破防的敌人 |
| `G` / `M` | 对话和开门 / 看地图 |

按键可以在设置里改，也支持手柄。

## 下载安装

| 系统 | 文件 |
| --- | --- |
| Windows 10 或更新（64 位） | [STARBLADE-Setup-4.5.1-win-x64.exe](https://github.com/XiangSub/starblade/releases/download/v4.5.1/STARBLADE-Setup-4.5.1-win-x64.exe) |
| Mac（M1 或更新） | [STARBLADE-4.5.1-mac-arm64.zip](https://github.com/XiangSub/starblade/releases/download/v4.5.1/STARBLADE-4.5.1-mac-arm64.zip) |

- **Windows** 弹出「Windows 已保护你的电脑」时，点「更多信息」，再点「仍要运行」。
- **Mac** 第一次打开会被拦下。去「系统设置」的「隐私与安全性」，找到 STARBLADE，点「仍要打开」。

有这些提醒，是因为安装包没有购买微软和苹果的签名证书。装一次就好，以后有新内容，游戏会自己下载。

## 在自己电脑上运行源码

需要 [Node.js](https://nodejs.org/)，不用安装其他东西：

```bash
node server.mjs
```

游戏用原生 JavaScript 和 Canvas 2D 写成，没有用游戏引擎。

## 素材来源

图标来自 [game-icons.net](https://game-icons.net/)（Lorc、Willdabeast，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）。音效合成参考 [ZzFX](https://github.com/KilledByAPixel/ZzFX)（MIT）。
