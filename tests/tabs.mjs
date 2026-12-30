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
  const chosen = p.locator(".draft.chosen");
  await chosen.locator(".pick-draft").press("F2");
  await chosen.locator("input").fill("心跳上报");
  await chosen.locator("input").press("Enter");
  await p.reload();
  await chosen.getByText("心跳上报", { exact: true }).waitFor();
  assert.equal(await topic.inputValue(), "device/B");
  const editor = p.locator(".editor textarea");
  const json = '{\n  "value": "<strong>test</strong>",\n  "ok": true\n}';
  await editor.fill(json);
  assert.equal(await p.locator(".mirror").textContent(), json);
  assert.equal(await p.locator(".mirror strong").count(), 0);
  const before = await editor.boundingBox();
  await p.locator(".split").press("ArrowUp");
  assert.equal((await editor.boundingBox()).height, before.height + 16);
  await p.locator(".split").press("Enter");
  assert.equal((await editor.boundingBox()).height, before.height);
  await p.locator(".expand").click();
  assert(!(await p.locator(".feed").isVisible()));
  await p.keyboard.press("Escape");
  assert(await p.locator(".feed").isVisible());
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
