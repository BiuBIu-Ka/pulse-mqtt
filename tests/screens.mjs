import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("screens", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ locale: "zh-CN" });
page.on("pageerror", (e) => {
  console.error(e);
  process.exitCode = 1;
});
await page.goto("http://localhost:1420");
await page.waitForSelector("main");
for (const width of [390, 599, 600, 839, 840, 1440]) {
  await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const snap = async (s) =>
    page.screenshot({ path: "screens/" + width + s + ".png" });
  await snap("");
  if (width === 390 || width === 1440) {
    await page.getByText("配置连接").click();
    await snap("-config");
    await page.getByLabel("关闭", { exact: true }).click();
    await page
      .getByPlaceholder("输入发布主题", { exact: false })
      .fill("device/01/cmd");
    await page.getByLabel("消息内容").fill('{"cmd":"status"}');
    await page.getByText("存为常用").click();
    await page.getByLabel("名称", { exact: true }).fill("状态查询");
    await page.getByText("保存消息").click();
    await snap("-library");
    await page.getByText("填入", { exact: true }).click();
    await page.getByText("定时发送", { exact: true }).first().click();
    await snap("-schedule");
    await page.getByLabel("关闭", { exact: true }).click();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector("main");
  }
}
await browser.close();
