# Pulse MQTT

[简体中文](README.md) · [Build artifacts](https://github.com/BiuBIu-Ka/pulse-mqtt/actions/workflows/package.yml) · [MIT License](LICENSE)

Pulse MQTT is a desktop client for MQTT device testing. The main branch supports Simplified Chinese, English, Japanese and Korean. Switch languages in the sidebar. The v0.1.0 release is Chinese only. It supports MQTT 3.1.1 and 5.0 over TCP, TLS, WebSocket and secure WebSocket.

![Live MQTT messages and the publish editor](docs/images/workspace.png)

## Try a round trip

1. Start a broker you control. The default profile points to `localhost:1883`. Edit it with **配置连接** and click **连接** to connect.
2. Choose **添加订阅** and subscribe to `pulse/#`.
3. Publish `{"value":42}` to `pulse/status` with **发送** or Ctrl + Enter. Check the incoming message to verify delivery.
4. Use **存为常用** to save the message for one connection or all connections. **定时发送** starts an interval or one-time job.

[Message library](docs/images/library.png) · [Scheduled jobs](docs/images/tasks.png)

Closing the window leaves the app running in the tray. Disconnects pause jobs for the affected connection. A clock rollback or a scheduler gap longer than 1.5 seconds pauses all jobs. Resume manually. Missed sends are skipped.

The app stores drafts, profiles, saved messages, tasks and up to 1,000 recent records locally. Passwords stay in memory. Payloads and exports are unencrypted.

## Build

Install Node.js 22.16+, stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Run `npm ci` and `npm run tauri dev`. Run `npm run package` on the target OS to build installers.

The [workflow](.github/workflows/package.yml) targets Windows EXE/MSI, universal macOS DMG and Linux DEB/AppImage. Only Windows has been tested locally. Packages are unsigned. See [contribution notes](CONTRIBUTING.md) and [security reporting](SECURITY.md).
