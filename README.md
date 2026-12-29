<p align="center"><img src="logo.svg" alt="Pulse MQTT" width="76"></p>

<h1 align="center">Pulse MQTT</h1>

<p align="center">一个多语言桌面 MQTT 调试工具，适合设备联调、消息回放和定时测试。</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-2563eb"></a>
  <img alt="MQTT 3.1.1 and 5.0" src="https://img.shields.io/badge/MQTT-3.1.1%20%7C%205.0-07836a">
  <a href="https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml"><img alt="Packaging" src="https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml/badge.svg"></a>
</p>

<p align="center"><a href="README.en.md">English</a> · <a href="#获取应用">获取应用</a> · <a href="#开始调试">快速上手</a> · <a href="CONTRIBUTING.md">参与开发</a></p>

![Windows 桌面实测，订阅 pulse/# 并查看 pulse/status 收发记录](docs/images/workspace.png)

## 新版工作区

在左下角选择中文、English、日本語或 한국어。发布区的 **+** 会为当前连接新建独立草稿，切换标签会保留主题、正文、格式、QoS 和 Retain。定时任务使用启动时的消息副本。

打开「定时任务」查看提交次数、失败次数、累计正文大小和上次及下次提交时间。连续相同的消息显示重复次数，其他记录插入后重新计数。例如 A、A、B、A 显示为 A ×2、B、A。

高频调试时，客户端约每 120 毫秒拉取一批记录。待显示队列最多容纳 512 条或约 2 MiB，超限时跳过较早的显示记录并提示数量。历史最多保留 1,000 行，同时受正文容量限制。任务统计独立于显示队列。

## 获取应用

[下载已发布的稳定版](https://github.com/BiuBIu-Ka/pulse-mqtt/releases/latest)。以上新版功能请使用 main 分支最新构建，首版 v0.1.0 不包含这些功能。


从 [GitHub Actions](https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml) 选择成功的构建，在 **Artifacts** 下下载对应平台的压缩包。下载构建产物需要登录 GitHub。也可以[从源码构建](#开发与打包)。

| 平台 | 构建格式 | 说明 |
| --- | --- | --- |
| Windows x64 | EXE / MSI | 已在 Windows 上验证客户端收发。|
| macOS | DMG | 工作流面向 Intel 和 Apple Silicon，尚未实机验证。|
| Linux x64 | AppImage / DEB | 工作流使用 Ubuntu 22.04，尚未实机验证。|

目前的打包流程未配置发行签名或 macOS 公证。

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
5. 关闭窗口隐藏到托盘。托盘菜单可显示窗口、暂停所有任务或彻底退出。Linux 桌面需支持 AppIndicator。彻底退出停止所有任务，重新启动后手动恢复。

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
- 开启 `npm run dev` 后，在装有 Chrome 的环境运行 `npm run test:screens`，查看 screens 下的桌面及窄屏截图。
- Windows 桌面集成测试需要 Node、OpenSSL、WebView2 和运行中的前端。执行 `cargo build --manifest-path src-tauri/Cargo.toml` 后运行 `npm run test:desktop`。测试单独启动桌面程序、临时 WebView 用户目录和本地测试服务，用 Aedes 验证订阅回显和断线暂停，再用 mqtt-packet 回显端点验证两种版本与四种传输的组合。临时证书仅在子进程设置。

## 参与和许可

[更新记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [安全报告](SECURITY.md)

项目源码使用 [MIT 许可证](LICENSE)。依赖及图标保留各自的许可，见 [第三方声明](THIRD_PARTY_NOTICES.md)。
