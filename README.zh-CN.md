# Sports Tracker Widget 体育赛事桌面小组件

[English](README.md)

一个简洁的 macOS 桌面小组件（基于 [Übersicht](https://tracesof.net/uebersicht/)），追踪你关注的
F1 车手、NHL 球队和羽毛球选手。

- **直接在小组件里选择关注对象**：任意 F1 车手、任意 NHL 球队，以及羽毛球各单项世界排名前 100，
  每个项目最多 6 个，不用改配置文件。
- **只显示想看的项目**：F1、NHL、羽毛球可以分别开关。

- **F1**：下一个 session 倒计时、整个比赛周末的赛程、带 S1/S2/S3 分段的赛道图，
  每位车手的上一站正赛成绩、车手积分榜排名，以及本周末各 session 的成绩。
- **NHL**：下一场比赛（Apple Sports 风格的对阵，含双方战绩和近 10 场状态）、上一场比分、
  赛区排名和季后赛形势（外卡排位、与季后赛线的分差），赛区（Division）/ 分区（Conference）/ 外卡三种排名表，
  以及含近期战绩和赛季数据的球队卡片。
- **羽毛球**：世界排名及每周 ▲▼ 变化、上一场比分、下一场比赛或下一站报名赛事，
  以及签表路线：逐轮显示可能遇到的对手，点击"等N队"可展开全部可能对手及其世界排名。
- 最近 24 小时内开始的比赛会高亮；近期没有比赛的运动自动收起成一行；小组件可以拖动到任意位置。

数据层和显示层分离：`fetch.py` 输出一份通用的 `data.json`，任何客户端都可以读取
（iPhone 版使用同样的格式）。

## 功能截图

**选择球队和选手。** 点卡片上方的 **＋ 关注**，选一个项目，按分组浏览或搜索名字，勾选后保存。
只会重新抓取改动过的项目，通常几秒到十几秒完成。旁边的 F1、NHL、羽毛球按钮用来显示或隐藏对应的卡片。

![F1、NHL 和羽毛球的关注面板](docs/images/follow.png)

**收起状态。** 如果某个运动没有正在进行的比赛、48 小时内没有比赛、24 小时内也没结束比赛，
就收起成一行，只显示下一场和倒计时。点 ▸ 展开；拖动任意卡片的标题栏可以移动小组件。

<img src="docs/images/overview-collapsed.png" width="420" alt="收起状态">

**F1。** 赛车风格的卡片，用所关注车手的车队颜色：轮次编号、分成 S1/S2/S3 的赛道图、
带发车灯的倒计时（每过一天多亮一盏，session 开始时显示 "LIGHTS OUT"）、本周末赛程，
以及每位车手的一行信息。点 **LATEST** 显示最近一个 session 的完整排名（被套圈的显示 "+N Lap"），
点 **STANDINGS** 显示车手积分榜，关注的车手会高亮。

![F1 卡片、上一站排名、车手积分榜](docs/images/f1.png)

**NHL。** 下一场比赛显示在冰场风格的对阵里，带双方战绩和连胜/连败；队名下面是季后赛形势；
最近一场以比分牌显示。点赛区排名（例如"Pacific #5"）展开排名表，可切换 Division、
Conference 和 Wild Card，红线标出最后一个季后赛名额。点自己的球队名或下一场的对手，会展开球队卡片：
各级排名、最近 5 场、主客场战绩、强打和少打成功率、得分前三和主力门将。
关注多支球队时，每支队都有自己的排名表和配色。点比分牌展开射门数、每节进球（进球者、助攻、PP/SH/EN、实时比分）、
点球大战和三星球员。比赛进行中，对阵会变成实时比分，显示节数和剩余时间，约每 20 秒更新。

![NHL 卡片、排名表和比赛详情](docs/images/nhl.png)

**羽毛球。** 绿色球场风格：世界排名和每周升降，下一站赛事和签表路线（时间线形式，
点"等N队"可展开所有可能对手及其世界排名），最近一场以球场比分板显示。点比分板展开用时、
场馆、每局的逐分得分走势图和技术统计。

![羽毛球卡片、可能对手列表、比赛详情和得分走势图](docs/images/badminton.png)

## 环境要求

- macOS，Python 3.9 及以上（系统自带的 `python3` 即可）
- [Übersicht](https://tracesof.net/uebersicht/)

## 安装

```bash
git clone https://github.com/Caranthir-Xu/sports-tracker-widget.git
cd sports-tracker-widget
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python fetch.py          # 试运行，生成 ./data.json
./launchd/install.sh               # 部署并设置每 30 分钟自动运行
```

然后打开 Übersicht → 偏好设置 → **Widgets Folder**，选择本仓库的 `widget/` 文件夹。

macOS 的隐私保护不允许 launchd 定时任务读取"文稿"（Documents）文件夹，所以 `install.sh`
会把数据层复制到 `~/Library/Application Support/sports-tracker/` 运行。修改 `fetch.py`、
`providers/` 或 `config.yaml` 后需要重新运行一次 `install.sh`。卸载：`./launchd/install.sh remove`。

## iPhone 小组件（Scriptable）

`ios/` 里是 iPhone 版，基于 [Scriptable](https://scriptable.app)。数据在手机上直接抓取
（数据层的 JavaScript 版本，输出同样格式的 `data.json`），不依赖 Mac。
尺寸：小号（最近一场）、中号（单项运动）、大号（三项概览）和锁屏小组件；点击小组件会打开可交互的详情页。

1. 安装 Scriptable，打开一次，并在 iCloud 云盘设置中打开 Scriptable。
2. 在 Mac 上运行 `./ios/install.sh`，会把 `Sports Data.js` 和 `Sports Tracker.js` 复制到
   Scriptable 的 iCloud 文件夹；也可以手动把这两个文件放进 Scriptable。
3. 添加 Scriptable 小组件，脚本选 **Sports Tracker**；参数可填 `f1`、`nhl` 或 `badminton`
   （留空则自动显示最近要开始的比赛）。

在 Mac 上选的球队和选手会通过 iCloud 同步到手机（单向），小组件下次刷新或打开详情页时生效。
小组件只显示最近有比赛的几个，详情页显示全部。不用 Mac 的话，编辑 `Sports Tracker.js` 顶部的 `CONFIG`（不看的项目整段删掉即可）。

## 更新

新版本不会自动安装。如果改过 `config.yaml`，先备份，然后在项目文件夹里运行：

```bash
git pull
./launchd/install.sh
./ios/install.sh                   # 用 iPhone 小组件的才需要
```

- **下载 ZIP 安装的：** 重新下载，替换原来的文件夹（位置不变，Übersicht 才能找到 `widget/`），再运行上面的安装脚本。
- **iPhone 上不用操作：** `./ios/install.sh` 会把新版放进 iCloud，小组件下次刷新就是新版（点一下可以马上打开新版）。
- **手动把文件放进 Scriptable 的：** 重新复制那两个文件，自己改过的 `CONFIG` 会被覆盖。
- 在小组件里选好的球队和选手会保留。
- 如果桌面上没有变化，重启一次 Übersicht。

**2026 年 12 月 22 日之前 clone 过的：** 提交历史重写过，`git pull` 会提示分支分叉。这一次需要重新下载
（见[安装](#安装)），以后按上面的步骤更新即可。

## 配置

关注对象直接在小组件里选（**＋ 关注**），保存在本机的
`~/Library/Application Support/sports-tracker/selection.json`。不看某个项目的话，在里面点「不关注这个项目」，
Mac 和手机上都不会再出现。删除 `selection.json`就会恢复成
`config.yaml` 里的默认名单。比赛时间默认按设备所在时区显示；想固定某个时区，或设置额外输出位置（`extra_outputs`），也在 `config.yaml` 里改。
每个运动在 `providers/` 里有一个 provider，接口统一为
`fetch_subject(subject) -> {ranking, next, last, profile}`。
某个数据源失败时，对应项目会保留上一次成功的数据并标记为过期，不影响其他项目。

羽毛球选手的中文译名在 `providers/badminton_names_zh.yaml` 中，可自行补充或修改。

## 数据来源

全部免费，无需 API key。大部分是非官方接口，可能随时变化。

| 运动 | 来源 |
|---|---|
| F1 | [OpenF1](https://openf1.org)（赛程、成绩）、[Jolpica](https://github.com/jolpica/jolpica-f1)（积分榜）、MultiViewer（赛道轮廓） |
| NHL | `api-web.nhle.com`（NHL 非官方接口） |
| 羽毛球 | BWF 官网内部接口（有 Cloudflare 防护，通过 `curl_cffi` 请求） |

`data.json` 的格式见 [docs/data-schema.md](docs/data-schema.md)，各接口细节和注意事项见 [docs/](docs) 里各项目的文档，总览见 [CLAUDE.md](CLAUDE.md)。

仅供个人使用，与 Formula 1、NHL、BWF 无关。
