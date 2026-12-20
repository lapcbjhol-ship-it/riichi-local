# 四麻助手的构建与核对

直接使用预设五五混合版请看[便携版说明](../windows/README.md)。下面是开发者从源码构建的路径。普通段位构建没有保存设置时会选 582500，便携包在新安装时写入 `mix50`。

## 复现 Windows 便携包

在 Windows x64 使用 Node.js 24.13.1、CPython 3.12 x64 和 .NET Framework 4.8。编译只需系统的 Framework64 C# 编译器。建议使用独立 Python 虚拟环境。下面的过程在本机生成压缩包，不启动游戏或修改已有的发行版目录。

~~~powershell
npm.cmd ci --ignore-scripts
python -m pip install numpy==2.4.4
npm.cmd run prepare:mortal
npm.cmd test
npm.cmd run test:mortal
npm.cmd run build
npm.cmd run pack:windows
~~~

`artifacts/win-package` 下生成 ZIP 和 `release.sha256`。打包器只取指定文件，校验上游模型、CPU 运行库、许可及便携 Node.js。模型的原始检查点、账号、日志、代理和续接记录不会被打包。源码中的 `windows/release.sha256` 固定对应已发布的 ZIP，编译器时间戳可能让本地重建包的摘要不同。便携版首次运行独立取得并校验上游编码器。测试重建包请直接解压到新的目录再执行 `.\riichi.cmd setup`。

运行 `npm.cmd run test:windows` 可单测日志诊断和完整性检查。三麻的 Python 依赖与准备步骤见[三麻说明](sanma/使用说明.md)，其原生模块和模型不随四麻包分发。

两个程序分别使用[人机版说明](使用说明.md)和[段位版说明](段位四人南.md)。人机版只接友人场三名电脑。段位版主程序只接新开的段位四人南。另有独立的续接入口，仅用于同目录主程序以 582500 或五五混合开始的银之间四人南。所有模式共用单实例保护。离线检查直接读模拟数据或本地已有牌谱，不开对局。

## 构建

在 riichi-local 根目录使用 Windows x64、.NET Framework 4.8 和默认目录安装的 Node.js 20 或更高版本。新环境使用 `npm ci --ignore-scripts` 安装锁定版本，再运行以下命令。

~~~powershell
npm run build:client
npm run pack:client
npm run build:ranked
npm run pack:ranked
~~~

前两条命令生成人机版，后两条生成段位版。程序分别输出到 `dist/四麻人机助手` 和 `dist/段位四人南助手`。编译前关闭要覆盖的 EXE。使用 `node client/build.js --stage` 或 `node client/build.js --stage --ranked` 可在 artifacts 目录生成独立的验收副本。构建时 C# 和 JS 各自固定桌型，每次通信均检查模式，防止文件混用。

段位版首次构建前，如 `artifacts/mortal-v4` 不存在，请先安装 Python 和 NumPy，再运行 `npm run prepare:mortal`。该步骤下载固定版本的三份公开模型、WASM 和许可文件，用 SHA-256 核对原件与生成结果。转换器只抽取数值参数，不执行权重中的代码。如已有原件，可用 `python -B client/mortal/prepare.py --sources 缓存目录` 指向包含 `mortal_582500.pth`、`mortal_298k.pth`、`s42.onnx`、`review.wasm` 的目录。推理使用固定版本的 Windows x64 ONNX Runtime 1.24.3。最终用户无需 Python。

段位包包含主程序、续接程序、切换策略工具、决策模块、三个 ONNX 文件、编码器、CPU 运行库、第三方许可与说明。压缩包只收录白名单文件，排除运行记录、续接记录、个人选择和训练参数。覆盖安装保留同目录已有的 `strategy.txt`。

段位四人南的独立验收副本在一桌完成后直接关闭。续接程序启动后最多等待 60 秒让雀魂回到前台，再核对本地记录。可用 `node client/verify-package.cjs --ranked` 在模拟日志上测试续接时的模型、起手、交接边界和终局检查。

运行 `npm run test:mortal` 可检查动作映射、模型选择和打包通信。这些测试只用人工构造的短事件，独立临时目录里运行的主程序使用 `--check-model`。不会启动对局、访问真实日志或发送鼠标输入。

`mix50` 共用 `582500.onnx` 和原版综合攻守。按本桌随机种子、局次、座位及提示序号选择分支，吃碰后的舍牌复用上个提示序号。单独运行 `node client/verify-package.cjs --mix` 可验证混合模式的选择、续接、记录校验和两种报告格式。纯策略仍沿用原有的 CSV 列。

## 无鼠标输入的检查

~~~powershell
npm test
npm run test:client
npm run test:package
& '.\artifacts\client-check\四麻人机助手.exe' --self-test
npm run test:ranked
& '.\artifacts\ranked-check\段位四人南助手.exe' --self-test
npm run test:desktop
npm run check:ranked
npm run test:report
~~~

- 前两项覆盖决策、状态转换和已有的一份完整半庄牌谱。逐事件输入本家当时可见的局面，核对每次决策、强制摸切和每局分数。
- 打包测试使用临时生成的虚拟牌谱，检查席位拒绝条件、结算锁定及两种复盘格式。EXE 自检用人工绘制的色块与几何符号模拟不同分辨率下的操作面板，不会向系统发送鼠标事件。
- `test:ranked` 会校验段位版决策模块和一场本地模拟半庄，包括递减的可用长考时间、操作已提交但回执未到的等待，以及逐步核对。
- `test:desktop` 另行编译测试宿主，用内存中的测试画面替换整个 Desktop.cs，不含系统鼠标输入代码。它运行实际的回合控制、通信和识别代码。整桌模拟关闭长考，轮换每帧额外耗时 0、60、100 毫秒三种情况，核对提示到首次点击的 1～2 秒目标、二次选择、候选位置与复盘。本机约需 5 分钟。
- 运行 `node client/verify-desktop.cjs --quick` 可单测等待及悬停期间他家先和、吃碰同时出现时选择碰，以及两组吃牌候选正反排列的情况。用例覆盖五六索与六八索、赤五六索与普通五六索，从点「吃」到选中组合，再到鸣牌后出牌。测试图形用于检查流程和几何关系，真实界面的颜色与动画仍需单独验证。
- `check:ranked` 只读本机历史四人南记录，跳过最近一分钟内仍有更新的桌。每次决策只提供当时可见的事件，独立检查动作和剩余时间。历史出牌由当时的玩家选择，不能把后续动作当作程序的点击回执。该测试不评估胜率。
- 复盘测试用一次性离线浏览器上下文核对切换牌局、筛选和移动端布局。使用系统中的 Chrome 或 Edge，也可以通过 CHROME_PATH 指定。

## 核对已经结束的本机半庄

~~~powershell
npm run check:hanchan
node client/verify-match.cjs 'artifacts/新复盘目录'
~~~

这两条命令只读取符合练习条件的最新一场。第二条导出 HTML 和 CSV，请用新目录以免覆盖旧文件。使用 `--progress` 代替目录时只汇总进度。程序按时间次序复现输入，并把连续复盘和单步计算的动作对照。记录只能证明哪些动作落地，是否中断和重启还要参考「运行记录」里的本地文本日志。

## 连续半庄的只读核对

每桌开始前用 `--play --debug` 启动一次。终局后保留同目录的日志、HTML 和 CSV。将连续两桌的日志文件名按时间从早到晚传给核对脚本。

~~~powershell
node client/verify-streak.cjs --full 第一桌日志文件名.log 第二桌日志文件名.log
~~~

脚本只读取本地记录，要求两桌相邻、每桌独立完成、没有恢复启动。它按事件编号核对决策、点击、回执和终局，逐事件重算全局，并比较自动导出的两种复盘。时间从牌谱出现操作提示算到助手收到回执，庄家起手动画单列，局间结算不计入操作耗时。多人同时鸣牌时若他家优先，无法由牌谱确定的动作会单列。最终排名需要与客户端结算画面核对。

加上 `--full` 会要求每桌走完东一至南四，允许连庄和西入。若发生提前击飞，核对完成后会返回退出码 2。去掉此参数可核对包含提前终局的对局。局面在点击前已经推进的记录单列为 `advanced`，不计入响应耗时。

核对结果中的 `score` 沿用末局记录。流局终局时，四家点数之和可能少于十万。脚本把差额与开局已有的立直棒和最后一局新增的立直棒核对，一致时在 `settlement` 中单列供托总额、分给本家的点数和推算的终局点数。资料不足时保留空值，以客户端为准。原始复盘保留局末分数。

## 模块分工

- `lib/input.js` 只提取牌局所需字段。人机版核对本家与三份电脑资料，段位版核对桌型、四席玩家和匹配信息。读入后不向决策模块或成品报告传递用户标识。
- `client/feed.js` 限定新桌、时钟和操作席位，用 `lib/practice.js` 重建策略视角，再核对后续动作。`client/match.js` 区分普通和牌、连庄、西入及终局。
- `client/feed.js` 仅缓存过滤后的事件和文件摘要。文件追加时先验证完整旧前缀，截断、改写、换文件时重新解析，再做单桌连续性检查。
- `client/mortal/runtime.js` 在启动时锁定一个策略。模型模式由 `events.js` 和 `encoder.js` 重建本家视角，`actions.js` 在合法动作中选分值最高的一项。规则库只提供状态与动作校验。复盘复用同一个策略实例。
- `lib/ranked.js` 保留旧版综合攻守和国士检查，选择 `classic` 时启用。原版的模拟牌谱和桌面识别测试保留原来的策略，人机版沿用 `full`。
- `Desktop.cs` 限定实际窗口与鼠标输入。`Vision.cs` 核对操作面板与亮牌，`Menu.cs` 比较鸣牌候选和手牌，`Program.cs` 负责单场运行与停机。`Bridge.cs` 仅向本地 Node 进程发送状态查询、最终点击提交、段位版吃牌菜单等待通知和结算后复盘请求。
- `node client/verify-desktop.cjs --circles` 单测三五筒与五六筒正反排列、选项图案重复后只等摸牌的情况。模拟过程中不能向未确认的多选菜单发送点击。保留测试程序与正式输入宿主的隔离。
- `lib/practice-report.js` 复算策略并核对牌谱。`client/report.js` 生成静态 HTML 和 CSV。报告不内嵌原始日志、客户端图像或登录数据。
