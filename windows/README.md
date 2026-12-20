# Windows x64 便携版

支持桌面版 Windows 10/11 x64、.NET Framework 4.8、Windows PowerShell 和系统自带的 curl。请使用普通账户，在有写权限的本地目录完整解压。请勿从压缩包内部运行单个文件。

[ONNX Runtime 的 Windows 版本](https://onnxruntime.ai/docs/install/)需要 Microsoft Visual C++ x64 运行库。若自检提示缺少 MSVCP140 或 VCRUNTIME140，请从[微软官方下载页](https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist?view=msvc-170)选择 X64 版本安装或修复，随后重试 `setup`。不要单独下载第三方 DLL。

## 安装方式

- 从 [GitHub Releases](https://github.com/lapcbjhol-ship-it/riichi-local/releases/tag/v1.0.0) 下载 `riichi-local-win-x64.zip` 并解压。双击根目录 `riichi.cmd` 或在 PowerShell 运行 `.\riichi.cmd setup`。
- 从 Git 下载源码时，在仓库根目录同样运行 `.\riichi.cmd setup`。它会下载同版本 ZIP，使用 `windows/release.sha256` 校验，安装到 `dist/win-v1.0.0`。若已手动下载 ZIP，也可以直接将它放在 `riichi.cmd` 旁边。两种方式都可从原入口运行后续命令。
- 主分支的安装入口支持断点续传。下载中断后保留 `dist` 里的 `.zip.part`，回到同一目录再运行 `.\riichi.cmd setup`。下载器会显示续传位置，校验完整 ZIP 后才解压。手动放在根目录的 ZIP 会优先使用并保留。
- 下载便携包时优先遵循 `HTTPS_PROXY` 或 `ALL_PROXY`。若两者都未设置，安装器会尝试使用 Windows 已配置的本机 HTTP 代理。该设置只用于当前下载进程，不写入系统配置。
- 发行包内有固定版本的 Node.js、ONNX Runtime CPU、三款公开四麻模型、模式切换工具、人机版和离线页面。首次安装会从[作者仓库](https://github.com/lietxia/my_mortal/tree/f2dc4603d3fed49727be0ba053d7ffa93de67891/step4/public/wasm)下载编码器。安装完成后，本地推理和自检无需联网。
- 离线准备时，把 ZIP 和[原版编码器](https://raw.githubusercontent.com/lietxia/my_mortal/f2dc4603d3fed49727be0ba053d7ffa93de67891/step4/public/wasm/mortal_wasm_bg.wasm)带到目标机。先执行 `$env:RIICHI_ENCODER_FILE = 'D:\Downloads\mortal_wasm_bg.wasm'`，再执行 `.\riichi.cmd setup`。编码器必须为 879,599 字节，SHA-256 为 `c6cfac5a374ed7f2441aa97e04075e2390b487810cee89ff15c8c6bb127b1a61`。

## 验证与切换

如果 GitHub 原始文件下载失败，程序会尝试从 jsDelivr 下载同一提交的编码器。两处来源校验同一个固定摘要，未通过时停止。

| PowerShell 命令 | 实际效果 |
| --- | --- |
| `.\riichi.cmd setup` | 首次准备文件并自检。重复运行保留原有策略与复盘 |
| `.\riichi.cmd check` | 离线核对文件、模拟画面、选组保护与当前推理策略 |
| `.\riichi.cmd doctor` | 自检，再检查本机日志前置条件，不打印账号或记录内容 |
| `.\riichi.cmd strategy` | 显示当前四人南策略 |
| `.\riichi.cmd strategy mix50` | 设置原版与 582500 五五混合，并运行模型自检 |

其余策略代码为 `classic`、`582500`、`298k` 和 `s42`，也可双击 `ranked/切换策略.exe`。切换对下次启动生效。每次独立决策等概率选原版或 582500，立直和舍牌、吃碰选组和紧随的舍牌会沿用同一分支。每桌实际比例会有差异。

## 本机牌局日志

四麻客户端需要 Steam 简中雀魂和本机可用的 [mahjong-helper](https://github.com/EndlessCheng/mahjong-helper) 日志。参考环境为 mahjong-helper v0.2.8、已有的 MajsoulMax v2026.07.07 日志来源。助手只读取本机文件，不负责安装客户端、插件、代理或证书，也不需要 Skydive。可使用其他符合相同格式的本机日志源。

默认目录为 `%USERPROFILE%\Downloads\mahjong-helper-v0.2.8-win64-x64`。其他位置请在当前 PowerShell 窗口设置路径，再从同一窗口启动程序。

```powershell
$env:MAHJONG_HELPER_HOME = 'D:\Mahjong\mahjong-helper-v0.2.8-win64-x64'
.\riichi.cmd doctor
```

| 输出 | 含义 |
| --- | --- |
| `configured` | 配置中已有本机座位标识，无需上传账号 |
| `directory` | 能访问 `log` 子目录 |
| `hasLog` | 存在文件名符合 `gamedata-YYYYMMDD-HHMMSS.log` 格式的记录 |
| `ready` | 以上检查同时通过，仍需确认日志在新对局中持续更新 |

缺少日志时 `doctor` 返回 3。只有旧文件时也可能通过该检查。请在本机确认新对局会使文件修改时间前进。无须把原始文件发给其他人或 AI。没有日志时，可直接打开 `日麻自战.html` 验证离线自战。

## 需要实际操作时

**会移动真实鼠标。F8 停止助手，游戏计时仍会继续。** 发生前台切换、鼠标接管、牌桌变化或回执异常时要及时自行接手。自动操作可能违反平台规则并造成账号处罚。请优先用离线功能，遵守平台规则。

1. 启动本机日志来源，确认配置与日志可用。游戏使用默认布局，打开自动理牌，关闭自动摸切、自动和牌和跳过鸣牌。完整显示游戏窗口，客户区高度 600～2160 像素，宽高比 1.73～1.98。
2. 一次只选择下表中的一个入口。启动后将游戏留在前台。新桌程序要先出现「等待新桌」，再在游戏内开局，等待时限为 10 分钟。
3. 程序不会自动匹配下一桌。正常结束后，打开对应目录的 `运行记录` 查看 HTML、CSV 或日志。请在更新版本前保留需要的个人记录。

| 命令 | 范围 |
| --- | --- |
| `.\riichi.cmd practice` | 友人场四人半庄，300+0 秒，三名电脑，使用人机版策略 |
| `.\riichi.cmd start` | 标准段位四人南新桌，初始预设为五五混合。匹配房间由使用者选择 |
| `.\riichi.cmd resume` | 同一目录以五五混合或 582500 开始、且前一个进程已结束的银之间四人南。交接时已存在的提示会跳过 |

## 常见问题

- 报摘要不符时不要跳过校验。重新下载官方发布包，解压到新目录。编码器损坏时，先把旧文件移到别处，再执行 `setup`。
- 便携包程序位于 `ranked`、`practice` 两个目录，两者共用上一级的 `runtime`。请保留目录结构。四人南策略保存在 `ranked/strategy.txt`。源码入口安装后，以上目录都在 `dist/win-v1.0.0` 下。
- 命令报错时先运行 `.\riichi.cmd check` 分离程序问题与日志问题。只做安装时不需要登录游戏或操作鼠标。屏幕自检使用合成画面，不能保证所有皮肤和更新后的界面都能识别。
- 包内有各依赖的许可和来源说明。运行时取自 [Node.js 24.13.1](https://nodejs.org/dist/v24.13.1/)，四麻权重及推理图的来源与转换脚本见[项目源码](https://github.com/lapcbjhol-ship-it/riichi-local/tree/v1.0.0/client/mortal)。
