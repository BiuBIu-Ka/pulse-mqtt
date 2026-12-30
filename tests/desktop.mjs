import { ca, matrix } from "./transports.mjs";
import { chromium } from "playwright-core";
import aedes from "aedes";
import net from "node:net";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const broker = aedes(),
  server = net.createServer(broker.handle);
let received = 0;
broker.on("publish", (p, c) => {
  if (c) received++;
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const app = spawn(
  process.env.PULSE_EXE || "src-tauri/target/debug/pulse-mqtt.exe",
  [],
  {
    env: {
      ...process.env,
      SSL_CERT_FILE: ca,
      WEBVIEW2_USER_DATA_FOLDER: mkdtempSync(join(tmpdir(), "pulse-webview-")),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=19228",
    },
    stdio: "inherit",
  },
);
let browser, page;
mkdirSync("screens", { recursive: true });
try {
  for (let i = 0; i < 80; i++) {
    await wait(250);
    try {
      const response = await fetch("http://127.0.0.1:19228/json/version");
      if (response.ok) break;
    } catch {}
  }
  browser = await chromium.connectOverCDP("http://127.0.0.1:19228");
  const context = browser.contexts()[0];
  page = context.pages()[0] || (await context.waitForEvent("page"));
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => console.error(e));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const fill = (s, v) => page.getByLabel(s, { exact: true }).fill(v);
  const headerShot = async (mode) => {
    const { width, height } = await page
      .locator(".shell")
      .evaluate((shell) => ({
        width: shell.clientWidth,
        height: shell.querySelector("main > header").offsetHeight,
      }));
    await page.screenshot({
      path: "screens/desktop-" + mode + "-header.png",
      clip: { x: 0, y: 0, width, height },
    });
  };
  await click("配置连接");
  await fill("主机", "127.0.0.1");
  await fill("端口", String(port));
  await click("保存连接");
  await click("连接");
  await page.getByText("已连接", { exact: true }).waitFor();
  await click("添加订阅");
  await fill("主题过滤器", "pulse/#");
  await click("订阅到 本地服务器");
  await wait(300);
  await page
    .getByPlaceholder("输入发布主题", { exact: false })
    .fill("pulse/status");
  await fill("消息内容", '{"value":42}');
  await click("发送");
  await page.locator(".packet .in").first().waitFor();
  console.log("TCP echo OK");
  await click("定时发送");
  await fill("间隔（毫秒）", "250");
  await fill("发送次数（0 为不限）", "3");
  await click("启动任务");
  await page.getByText("已完成", { exact: true }).waitFor();
  await wait(350);
  assert.equal(received, 4);
  assert.equal(await page.locator(".packet .timed").count(), 3);
  assert.equal(await page.locator(".feed.detail-mode").count(), 0);
  await click("关闭");
  await page.locator('button[data-mode="light"]').click();
  await headerShot("light");
  await page.screenshot({ path: "screens/desktop-live.png" });
  await click("关闭窗口");
  await page.locator("dialog.quit-prompt[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog.quit-prompt").waitFor({ state: "hidden" });
  await page.getByText("已连接", { exact: true }).waitFor();
  console.log("Connected session protected on close OK");
  await page.locator('button[data-mode="dark"]').click();
  await page.locator(".density").click();
  await page
    .locator('html[data-theme="dark"] .feed.detail-mode .packet')
    .first()
    .waitFor();
  await headerShot("dark");
  await page.screenshot({ path: "screens/desktop-dark.png" });
  await page.locator(".density").click();
  await page.locator('button[data-mode="light"]').click();
  await click("定时发送");
  await fill("发送次数（0 为不限）", "0");
  await click("启动任务");
  await wait(600);
  for (const c of Object.values(broker.clients)) c.conn.destroy();
  await page.getByText("连接已断开", { exact: true }).waitFor();
  await wait(300);
  const n = received;
  await page.getByText("已连接", { exact: true }).waitFor();
  await wait(650);
  assert.equal(received, n);
  if (!(await page.getByRole("dialog").count())) await click("定时任务");
  await click("恢复");
  await wait(900);
  assert(received > n);
  await click("暂停");
  console.log("Timer count, reconnect pause, resume OK", received);
  await page.screenshot({ path: "screens/desktop-jobs.png" });
  await click("关闭");
  // A single local-time send must fire exactly once alongside an interval job.
  const before = received;
  await click("定时发送");
  await fill("间隔（毫秒）", "200");
  await fill("发送次数（0 为不限）", "4");
  await click("启动任务");
  await click("关闭");
  await click("定时发送");
  await page.locator(".drawer select").selectOption({ label: "指定时间" });
  const now = new Date();
  const planned = new Date(
    now.getTime() + 4000 - now.getTimezoneOffset() * 60000,
  );
  await fill("本地时间", planned.toISOString().slice(0, 19));
  await click("启动任务");
  await wait(4700);
  assert.equal(received, before + 5);
  console.log("Parallel and one-shot OK");
  await click("关闭");
  await click("断开");
  await matrix(page);

  // Hiding the window must keep Rust's scheduler and the broker session alive.
  await page.locator('main header button[title="编辑连接"]').click();
  await page.getByLabel("传输协议").selectOption("tcp");
  await page.getByLabel("MQTT 版本").selectOption("3.1.1");
  await fill("端口", String(port));
  await click("保存连接");
  await click("连接");
  await page.getByText("已连接", { exact: true }).waitFor();
  await click("定时发送");
  await page.locator(".drawer select").selectOption({ label: "循环发送" });
  await fill("间隔（毫秒）", "250");
  await fill("发送次数（0 为不限）", "0");
  await click("启动任务");
  await page
    .locator(".drawer")
    .getByText("运行中", { exact: true })
    .first()
    .waitFor();
  await click("关闭窗口");
  await page.locator(".quit-prompt[open]").waitFor();
  await click("隐藏到托盘");
  await page.waitForFunction(
    async () =>
      !(await window.__TAURI_INTERNALS__.invoke("plugin:window|is_visible", {
        label: "main",
      })),
    null,
    { polling: 100 },
  );
  const atHide = received;
  for (let i = 0; i < 30 && received < atHide + 3; i++) await wait(100);
  assert(received >= atHide + 3, "Scheduled messages stopped in tray");
  console.log("Scheduled messages received while hidden OK");
} catch (e) {
  console.error(
    e,
    page?.url(),
    await page
      ?.locator("body")
      .innerText({ timeout: 1000 })
      .catch(() => ""),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  app.kill();
  server.close();
  broker.close();
  setTimeout(() => process.exit(process.exitCode || 0), 600);
}
