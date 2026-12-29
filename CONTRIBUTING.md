# 参与 Pulse MQTT

提交问题前先搜索已有 Issue。描述系统版本、应用版本、协议、传输方式、最短复现步骤、预期结果和实际结果。请使用本地测试数据，移除账号、密码、真实设备编号和业务地址。

## 提交改动

1. Fork 仓库并从 main 创建分支，按 [开发说明](README.md#开发与打包) 配置环境。
2. 每个 PR 聚焦一个问题。协议与调度改动请增加回归测试，界面改动请遵循 [设计规范](DESIGN.md) 并附桌面与窄屏截图。
3. 运行 `npm test`、`npm run build` 和 `cargo test --locked --manifest-path src-tauri/Cargo.toml`。桌面集成测试步骤见 [验证](README.md#验证)。
4. 说明验证平台和未验证范围。请勿提交编译产物、密钥、个人配置或真实消息。

提交代码时请确认有权以本仓库的 [MIT 许可证](LICENSE) 提供该贡献。
