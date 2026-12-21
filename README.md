# 乱斗楚河 · 成语卡牌象棋

[**在线试玩（打电脑）**](https://darkfulqy.github.io/luandou-chuhe/) · [下载源码](https://github.com/darkfulqy/luandou-chuhe/archive/refs/heads/main.zip) · [双人联机](#双人联机)

打出「调虎离山」，把对方的将拖到河边，再让埋伏好的车冲过去。也可以给自己的帅来一张「黄袍加身」，从此能走车、能跳马，还能杀出九宫。

![乱斗楚河实机截图，红方执先，棋盘下方是手牌，右侧显示玩法与战报](docs/game.png)

## 第一局怎么下

- **走棋**　红方先手。点自己的棋子，再点落点。通常每回合走一步，吃掉对方将帅就赢。技能不能直接击杀将帅。
- **出牌**　每回合抽一张牌，气珠上限增长并回满。拖出手牌，瞄准目标后松手，拖回手牌区即可取消。出牌不消耗走棋步数。
- **换手**　点「结束回合」交给对手。走完棋且没有能打的牌时，游戏会自动结束回合。

每方牌库有 53 张牌，共 38 种成语技能。手里最多留 8 张，满手时再抽到的牌会被烧掉。

## 双人联机

在线试玩页和直接双击打开的 `index.html` 都支持单机对战。和朋友开房时，需要一台安装了 Node.js 的电脑运行随附的服务器，无需安装 npm 依赖。

```sh
git clone https://github.com/darkfulqy/luandou-chuhe.git
cd luandou-chuhe
node server.js
```

1. 两台设备连入同一个允许设备互访的网络，双方都打开终端输出的**局域网地址**。用这个地址开房，复制的邀请链接才能在另一台设备上打开。
2. 房主点「联机对战」→「开房间」，把邀请链接或四位房间号发给朋友。
3. 朋友打开邀请链接点「加入」，或在同一服务器的联机界面输入房间号。两人到齐自动开局。

默认使用 3000 端口，可通过环境变量 `PORT` 修改。只在本机测试时，可以用两个独立的浏览器窗口打开 <http://localhost:3000>。

服务器仅在内存中保存房间和最新局面，重启后对局会丢失。游戏规则由浏览器执行，服务器只转发动作和同步状态，适合在可信网络中与朋友对战。

## 提交改动与测试

向 `main` 提交 PR 或更新 PR 时，[Game CI](https://github.com/darkfulqy/luandou-chuhe/actions/workflows/ci.yml) 会在 Chromium 中运行游戏测试。可在 PR 的 **Checks** 查看结果和报错。最新提交通过后，机器人会在 PR 下提醒维护者审阅。合并由维护者决定，合并后主分支会再跑一次测试。

本地运行测试需要 Node.js 20 或以上版本，建议使用 Node.js 24。测试会自动启动临时服务器，请留出 37621 端口。

```sh
npm ci
npx playwright install chromium
npm test
```

## 代码与许可

- [index.html](index.html) 包含棋规、技能、电脑对手、Canvas 绘图和音效。搜索 `SKILLS` 可找到卡牌定义。
- [server.js](server.js) 用 Node.js 内置模块提供页面、房间管理、SSE 推送和 HTTP 消息转发。

本项目采用 [GNU GPL 第 3 版](LICENSE)（`GPL-3.0-only`）。
