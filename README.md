# 四风牌室 · riichi-local

本地日麻自战、牌谱复盘和 Windows 四麻助手。便携版四人南预设为 **五五混合**，每次独立决策由原版综合攻守或 Mortal V4 582500 以相同概率给出建议。常规舍牌目标为提示后 1～2 秒，和牌、跳过、开局动画和选组有各自的时限处理。

**[下载 Windows x64 便携包](https://github.com/lapcbjhol-ship-it/riichi-local/releases/download/v1.0.0/riichi-local-win-x64.zip)** · [安装与排查](windows/README.md) · [给 AI 的操作说明](AGENTS.md) · [离线自战](OFFLINE.md)

## 快速开始

1. 把便携包完整解压到可写目录，双击 **`riichi.cmd`**。首次准备会从上游下载约 880 KB 的编码器并核对 SHA-256。包内已有 Node.js、CPU 运行库和四麻模型，无需安装 npm、Python、CUDA 或 Skydive。
2. 看到 `"selfTest":"passed"` 和 `"strategy":"mix50"` 表示便携程序及混合策略已经通过自检。这一步不需要游戏或账号，也不发送鼠标输入。
3. 只想体验离线自战，直接打开 `日麻自战.html` 即可。需要连接本机客户端时，另按[日志检查和启动步骤](windows/README.md)操作。

也可以让 AI 克隆仓库后，在 Windows PowerShell 执行以下命令。源码入口会下载同版本的便携包，校验后解压到 `dist/win-v1.0.0`。已有的选择和运行记录会保留。

```powershell
git clone https://github.com/lapcbjhol-ship-it/riichi-local.git
Set-Location riichi-local
.\riichi.cmd setup
.\riichi.cmd doctor
```

`doctor` 在本机没有配套日志时返回 3，这时仍可使用离线页面和程序自检。仓库不携带任何人的账号配置、客户端、真实对局、代理配置或证书。

## 直接发给另一台电脑的 AI

> 请下载 https://github.com/lapcbjhol-ship-it/riichi-local ，读 AGENTS.md。在 Windows x64 上运行 riichi.cmd setup 和 doctor，核对 mix50，告诉我自检和日志环境分别是否就绪。只做安装和检查，先别控制鼠标或开始游戏。

## 功能和边界

| 入口 | 用途 | 运行条件 |
| --- | --- | --- |
| [离线页面](OFFLINE.md) | 四家 AI 自战、批量测试、牌谱回放 | 浏览器，支持直接打开本地 HTML |
| [四麻人机](client/使用说明.md) | 友人场四人半庄，另三席为电脑 | Windows x64、300+0 秒、本机日志 |
| [四人南](client/段位四人南.md) | 五五混合、单模型、选组复核、同桌续接 | Windows x64、标准四人南、本机日志 |
| [三人南实验版](client/sanma/使用说明.md) | 独立三麻策略、拔北、同桌续接 | 仅源码，CPython 3.12 x64，需单独准备资源 |

客户端模块会移动真实鼠标。**F8 停止助手，游戏仍会继续计时。** 程序一次只处理一桌，匹配和下一桌需另行启动。自动操作会影响同桌玩家和实际段位，使用违规第三方软件可能导致账号受罚。请遵守所在平台规则，优先使用离线模拟。模型的混合比例不能保证任何评分、名次或段位。

## 从源码验证

安装 Node.js 20 以上版本，在项目根目录运行以下命令。基础测试只用合成数据，无需真实账号或模型。

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd run build
npm.cmd run test:adapter
```

Windows 压缩包的构建步骤见[构建文档](client/README.md)。离线页面中的 1,000 场样例均为本地模拟。第三方来源和许可见 [JS 依赖说明](THIRD-PARTY-NOTICES.txt)、[模型说明](client/mortal/notices.txt)和便携包中的许可文件。仓库与游戏运营方没有隶属关系。
