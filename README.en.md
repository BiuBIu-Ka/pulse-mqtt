# Pulse MQTT

[简体中文](README.md) · [Download](https://github.com/BiuBIu-Ka/pulse-mqtt/releases/latest) · [Build artifacts](https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml) · [MIT License](LICENSE)

Pulse MQTT is a desktop client for testing MQTT devices. It supports MQTT 3.1.1 and 5.0 over TCP, TLS, WebSocket and secure WebSocket. Switch between Simplified Chinese, English, Japanese and Korean in the sidebar.

![Compact workspace with sample MQTT traffic and three publish tabs](docs/images/workspace.png)

[Dark two-line view](docs/images/workspace-dark.png) · [Multiple connections and drafts](docs/images/many-topics.png) · [Windows test with a local MQTT broker](docs/images/live.png)

## Download

Choose an installer under **Assets** in the [latest release](https://github.com/BiuBIu-Ka/pulse-mqtt/releases/latest). Windows x64 users can choose the setup EXE or MSI. The universal macOS DMG supports Apple Silicon and Intel. Linux x64 users can run the AppImage after making it executable or install the DEB on Debian or Ubuntu. Verify downloads against `SHA256SUMS.txt` from the same release.

## Workspace

Use the sidebar to select light, dark or system appearance. Messages open in compact mode by default. The layout button next to Pause switches to a two-line view. Both preferences persist. Press **/** to search, double-click a draft tab or press **F2** to rename it, and drag the divider to resize the editor.

Drag an empty area of the header to move the window, or double-click to maximize or restore it. The three window controls minimize, maximize or restore, and close. **F11** toggles full screen. **Esc** dismisses an open dialog or expanded editor first, then exits full screen.

Connections, subscriptions and messages scroll independently. Use the arrows, mouse wheel or trackpad to browse overflowing draft tabs. With a tab focused, use the arrow keys to switch tabs or Home and End to jump to the first or last tab.

Open [About Pulse MQTT](docs/images/about.png) from the sidebar information icon or Settings to copy the repository URL or visit the [GitHub project](https://github.com/BiuBIu-Ka/pulse-mqtt), author profile or MIT license.

The 60-second graph counts messages per connection before display limits or duplicate grouping. Sent counts reflect local submissions. Check the device response to confirm delivery.

## Try a round trip

1. Start a broker you control. The default profile points to `localhost:1883`. Edit it with **配置连接** and click **连接** to connect.
2. Choose **添加订阅** and subscribe to `pulse/#`.
3. Publish `{"value":42}` to `pulse/status` with **发送** or Ctrl + Enter. Check the incoming message to verify delivery.
4. Use **存为常用** to save the message for one connection or all connections. **定时发送** starts an interval or one-time job.

[Message library](docs/images/library.png) · [Scheduled jobs](docs/images/tasks.png)

Use **Ctrl + Shift + H** or **Settings → Hide to tray** to keep connections and tasks running in the background. Closing an idle window quits the app. With active connections or tasks, choose to hide, quit or cancel. Disconnects pause jobs for the affected connection. A clock rollback or a scheduler gap longer than 1.5 seconds pauses all jobs. Resume manually. Missed sends are skipped.

The app stores drafts, profiles, saved messages, tasks and up to 1,000 recent records locally. Passwords stay in memory. Payloads and exports are unencrypted.

## Build

Install Node.js 22.16+, stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Run `npm ci` and `npm run tauri dev`. Run `npm run package` on the target OS to build installers.

The [workflow](.github/workflows/package.yml) targets Windows EXE/MSI, universal macOS DMG and Linux DEB/AppImage. Only Windows has been tested locally. Packages are unsigned. See [contribution notes](CONTRIBUTING.md) and [security reporting](SECURITY.md).
