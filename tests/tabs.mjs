import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  await p.goto("http://localhost:1420");
  await p.waitForSelector(".draft");
  const topic = p.locator(".topic input").first();
  await topic.fill("device/A");
  await p.getByTitle("新建草稿").click();
  await topic.fill("device/B");
  await p.getByText("device/A", { exact: true }).click();
  assert.equal(await topic.inputValue(), "device/A");
  await p.reload();
  await p.getByText("device/B", { exact: true }).click();
  assert.equal(await topic.inputValue(), "device/B");
  for (let i = 0; i < 4; i++) {
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.locator("nav select").selectOption(String(i));
    for (const width of [1440, 390]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await p.screenshot({ path: "screens/lang-" + i + "-" + width + ".png" });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  }
} finally {
  await b.close();
}
