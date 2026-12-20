# 在新电脑上复现四麻助手

目标配置为 Windows x64 便携版、四人南、`mix50`、常规舍牌 1～2 秒。运行目录为包含 `riichi.cmd` 的目录，支持 Git 源码和解压后的发行包。需要了解细节时先读 `windows/README.md`。

## 安装与验收

在 PowerShell 依次执行下列命令。请显式给出子命令，无参数双击模式会等待按键。

```powershell
.\riichi.cmd setup
if ($LASTEXITCODE -ne 0) { throw '便携包安装或模型校验失败' }
.\riichi.cmd strategy
.\riichi.cmd doctor
```

- 首次运行需要访问 GitHub。源码入口会校验并解压固定版本的 Windows 包，发行包直接使用自带的运行时。只有 `setup` 会下载文件。
- 使用主分支时，如果便携包传输中断，在原目录重新执行 `.\riichi.cmd setup` 即可续传。保留 `dist` 下的部分文件，等原安装进程退出后再重试。不要为此改动系统代理。
- 自检成功包含 `"selfTest":"passed"`。初始策略为 `mix50`。若用户要求复现混合版，而此处显示先前保存的其他策略，执行 `.\riichi.cmd strategy mix50`，再运行 `.\riichi.cmd check`。
- `doctor` 返回 0 表示本机配置和日志文件存在，3 表示缺少日志前置条件，1 表示程序、模型或命令有问题。按实际结果分别报告程序自检和日志状态。检查不会匹配、启动对战或控制鼠标。
- 已知日志目录不在默认位置时，将当前 PowerShell 进程的 `MAHJONG_HELPER_HOME` 指向同时含 `config.json` 和 `log` 的目录后重试。不要输出原始配置、账号、牌谱、凭据或私人路径。不要把真实日志、策略种子或代理文件提交到 Git。
- 只有用户要求实际操作时才启动会移动鼠标的模块。练习用 `.\riichi.cmd practice`，新四人南用 `.\riichi.cmd start`，同桌续接用 `.\riichi.cmd resume`。每次只启动一个进程。先等「等待新桌」再开局。保留前台、鼠标接管和 F8 检查。
- 非 Windows 环境可打开 `日麻自战.html`，或在源码目录运行 `npm ci --ignore-scripts` 和 `npm test`。便携客户端只支持 Windows x64。

安装失败时先检查网络、摘要、解压完整性和目录写权限。若自检报告 MSVCP140 或 VCRUNTIME140 缺失，参照 `windows/README.md` 中的微软官方链接处理 Visual C++ x64 运行库。日志缺失不会影响离线测试。不要将模拟成功描述为实战成功。
