<p align="center"><img src="logo.svg" alt="Pulse MQTT" width="76"></p>

<h1 align="center">Pulse MQTT</h1>

<p align="center">一个多语言桌面 MQTT 调试工具，适合设备联调、消息回放和定时测试。</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-2563eb"></a>
  <img alt="MQTT 3.1.1 and 5.0" src="https://img.shields.io/badge/MQTT-3.1.1%20%7C%205.0-07836a">
  <a href="https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml"><img alt="Packaging" src="https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml/badge.svg"></a>
</p>

<p align="center"><a href="README.en.md">English</a> · <a href="https://github.com/BiuBIu-Ka/pulse-mqtt/releases/latest">下载最新版</a> · <a href="#开始调试">快速上手</a> · <a href="CHANGELOG.md">更新记录</a> · <a href="CONTRIBUTING.md">参与开发</a></p>

![浅色工作区，使用示例数据展示紧凑消息列表和三个发布标签](docs/images/workspace.png)

[深色双行视图](docs/images/workspace-dark.png) · [多连接与多标签](docs/images/many-topics.png) · [Windows 本地 MQTT 收发实测](docs/images/live.png)

## 工作区与快捷键

- 拖动顶栏空白处可移动窗口，双击可最大化或还原。右上角只保留最小化、最大化或还原、关闭三个按钮。**F11** 切换全屏，**Esc** 优先收起弹窗或放大的编辑器。
- 左下角可以切换浅色、深色或跟随系统，也可选择中文、English、日本語或 한국어。
- 消息列表默认紧凑。点击暂停按钮左侧的布局图标切换双行，列表会保留筛选条件。按 **/** 搜索，点击记录查看完整报文。主题和消息布局会在下次打开时恢复。
- 发布区的 **+** 为当前连接新建独立草稿。双击标签或按 **F2** 重命名，切换标签会保留主题、正文、格式、QoS 和 Retain。拖动中间分隔条调整高度，双击还原。定时任务使用启动时的消息副本。
- 左下角曲线按当前连接展示最近 60 秒每秒收发条数。计数发生在消息合并和显示队列限流前。发送数按客户端成功提交统计，设备回执需另行核对。
- 连接、订阅和消息列表分别滚动。窗口较矮时，左下角保留实时收发速率。发布标签放不下时可用两侧箭头、滚轮或触控板横滑浏览。标签获得焦点后可用方向键切换，Home 和 End 跳到首尾。
- 从侧栏底部的信息图标或设置进入[关于 Pulse MQTT](docs/images/about.png)，可以复制项目地址，打开 [GitHub 仓库](https://github.com/BiuBIu-Ka/pulse-mqtt)、作者主页或 MIT 许可证。

打开「定时任务」查看提交次数、失败次数、累计正文大小和上次及下次提交时间。定时发送的消息带时钟标记。连续相同的消息按来源分别显示重复次数，其他记录插入后重新计数。例如 A、A、B、A 显示为 A ×2、B、A。

高频调试时，客户端约每 120 毫秒拉取一批记录。待显示队列最多容纳 512 条或约 2 MiB，超限时跳过较早的显示记录并提示数量。历史最多保留 1,000 行，同时受正文容量限制。任务统计独立于显示队列。

## 获取应用

打开 [GitHub Releases](https://github.com/BiuBIu-Ka/pulse-mqtt/releases/latest)，在 **Assets** 中选择适合系统的安装包。可用同一版本的 `SHA256SUMS.txt` 核对下载文件。

| 平台 | 构建格式 | 说明 |
| --- | --- | --- |
| Windows x64 | EXE / MSI | 一般选 `setup.exe`，使用 Windows Installer 时选 MSI。 |
| macOS | DMG | 通用安装包，适用于 Apple Silicon 和 Intel。 |
| Linux x64 | AppImage / DEB | AppImage 添加执行权限后可直接运行，Debian 和 Ubuntu 可选择 DEB。 |

目前的打包流程未配置发行签名或 macOS 公证。桌面端运行测试在 Windows 上完成。开发版可从 [GitHub Actions](https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml) 的 **Artifacts** 获取，也可以[从源码构建](#开发与打包)。

## 可以用它做什么

| 场景 | 操作 |
| --- | --- |
| 对比设备上报 | 同时连接多个服务器，用主题和正文搜索记录，按收发方向过滤。 |
| 调试二进制协议 | 在 JSON、Text 和 HEX 间切换，设置 QoS 和 Retain。 |
| 复用设备指令 | 将消息按名称、分组和备注保存到独立库或全局库，发送前核对目标。 |
| 反复执行测试 | 按间隔循环或在指定时间发送，多个任务可独立暂停、恢复。 |
| 保留测试样本 | 导入导出消息库和历史记录，点击旧消息即可填回发布区。 |

<details>
<summary>查看常用消息库和定时任务截图</summary>

### 常用消息库

![按连接保存的状态查询命令](docs/images/library.png)

### 定时任务

![定时任务的手动暂停和已完成状态](docs/images/tasks.png)

</details>

## 连接前准备

Pulse MQTT 是客户端。请先准备一个有权访问的 MQTT Broker。以下示例假设本机已有一个允许读写测试主题的服务。

## 开始调试

1. 首次启动预置本地服务器 localhost 1883。点「配置连接」填写主机、端口、协议及凭据，保存后点「连接」。主机不带协议，WS/WSS 单独填写路径。TLS 和 WSS 使用受信任的证书，不提供跳过校验的开关。
2. 点击「添加订阅」，输入 pulse/#。在发布区输入 pulse/status，选 JSON 并填入 `{"value":42}`，点「发送」或按 Ctrl + Enter。在有读写权限的服务器上可看到收发记录。点击记录查看详情或填回发布区。HEX 示例为 `01 02 FF`。
3. 点击「存为常用」，选择当前连接独立库或全局库。也可在消息库直接新建。发送前核对目标连接。导出范围为当前库的筛选结果，导入 JSON 数组会追加到当前库。历史导入导出针对当前连接。
4. 用「定时发送」选择循环间隔与次数，次数 0 表示不限，或指定本地时间单次发送。首条循环消息在一个间隔后提交。任务固定到创建时的连接和消息副本。切换当前连接不改变已启动的任务。
5. 按 **Ctrl + Shift + H** 或在设置里选「隐藏到托盘」可保持连接和定时任务。点右上角关闭时，若有连接或运行中的任务，可选择隐藏、退出或取消；空闲时直接退出。托盘菜单可显示窗口、暂停所有任务或彻底退出。Linux 桌面需支持 AppIndicator。退出会停止所有任务，重新启动后手动恢复。

## 运行边界

- 断线后每 4 秒尝试重新连接并恢复订阅，定时任务保持暂停。调度器检测到系统时间回退或两次检查间隔超过 1.5 秒时暂停全部运行任务。该检测也可能在高负载时触发。手动恢复不补发，错过的单次任务需重新创建。
- 间隔可按毫秒输入，实际延迟受系统调度、网络和队列影响。计数和发送记录表示本地 MQTT 客户端已接受请求，不能证明设备已执行。请用订阅回显或设备应答核对。Retain 会影响后续订阅者。
- 连接配置、草稿、消息库、任务与所有连接合计最近 1,000 条记录保存在当前用户的 WebView 本地存储中，受容量限制。密码仅保存在运行内存。消息正文和导出文件未加密，请妥善保管。
- MQTT 3.1.1 和 5.0 支持 TCP、TLS、WS、WSS，发布与订阅支持 QoS 0/1/2。界面提供常用字段，未覆盖 MQTT 5 的所有扩展属性。

## 开发与打包

使用 Node.js 22.16+、npm 和 Rust stable。Windows 安装 MSVC C++ 工具、Windows SDK 和 WebView2，macOS 安装 Xcode 命令行工具，Linux 依赖见 [构建工作流](.github/workflows/package.yml)。若 Windows 当前终端找不到 cargo，先执行 `$env:Path="$HOME\.cargo\bin;$env:Path"`。

```sh
npm ci
npm run tauri dev
```

前端单独预览用 `npm run dev`，浏览器模式只调试界面。发布构建在对应平台运行 `npm run package`。也可单独指定格式。

| 平台 | 命令 |
| --- | --- |
| Windows | `npx tauri build --bundles nsis,msi` |
| macOS | `npx tauri build --bundles dmg` |
| Linux | `npx tauri build --bundles deb,appimage` |

安装包通常位于 src-tauri/target/release/bundle。macOS 通用包需安装 aarch64-apple-darwin、x86_64-apple-darwin 两个 Rust target 并传入 `--target universal-apple-darwin`。

推送 main 分支会触发打包。也可以手动运行 Package Pulse MQTT，或推送 v 开头的版本标签。工作流在三个系统构建，将安装包保存为 Actions artifacts。按需配置发行签名和 Apple 公证。当前工作流未向外部发布安装包。

## 验证

- `npm test` 检查配置隔离与有效负载。运行 `cargo test --manifest-path src-tauri/Cargo.toml` 检查定时及消息规则。
- `npm run build` 运行 Vue 类型检查和前端构建。
- 在 Windows 上启动前端并编译调试版后，运行 `npm run test:window` 检查原生窗口操作。环境变量 `PULSE_EXE` 可指定独立运行的 Windows 构建，此时无需启动开发服务器。
- 启动前端后运行 `npm run test:overflow`，在临时浏览器中用 48 个连接、120 条订阅、40 个草稿和 1,000 条历史消息检查滚动范围。
- 开启 `npm run dev` 后，在装有 Chrome 的环境运行 `npm run test:screens`，查看 screens 下的桌面及窄屏截图。运行 `npm run test:workspace` 可使用模拟收发数据检查双主题和两种消息布局。
- Windows 桌面集成测试需要 Node、OpenSSL、WebView2 和运行中的前端。执行 `cargo build --manifest-path src-tauri/Cargo.toml` 后运行 `npm run test:desktop`。测试单独启动桌面程序、临时 WebView 用户目录和本地测试服务，用 Aedes 验证订阅回显和断线暂停，再用 mqtt-packet 回显端点验证两种版本与四种传输的组合。临时证书仅在子进程设置。

## 参与和许可

[更新记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [安全报告](SECURITY.md)

项目源码使用 [MIT 许可证](LICENSE)。依赖及图标保留各自的许可，见 [第三方声明](THIRD_PARTY_NOTICES.md)。
