// Start the dev server first. All connections, history and clipboard writes
// are local to this disposable browser context.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

function seed() {
  const rows = (n, create) =>
    Array.from({ length: n }, (_, i) => create(i + 1));
  const messages = rows(40, (i) => ({
    topic: `plant/line-${i}/temperature/controller/commands/change-mode`,
    body: JSON.stringify({ line: i, mode: "auto" }),
    format: "JSON",
    qos: 1,
    retain: false,
  }));
  const profiles = rows(48, (i) => ({
    id: String(i),
    name: `设备调试环境 ${i}`,
    host: `line-${i}.example.test`,
    client: "pulse-" + i,
    protocol: "tcp",
    port: 1883,
    version: "5.0",
    subs: [],
    draft: messages[0],
  }));
  Object.assign(profiles[0], {
    subs: rows(120, (i) => ({ topic: `plant/line-${i}/+/status`, qos: 1 })),
    extras: messages.slice(1),
    tab: messages.length - 1,
  });
  const logs = rows(1000, (i) => ({
    id: "1",
    time: 1770000000000 - i * 250,
    dir: i % 2 ? "收" : "发",
    msg: { ...messages[i % messages.length], body: JSON.stringify({ seq: i }) },
  }));
  localStorage.setItem("pulse:profiles", JSON.stringify(profiles));
  localStorage.setItem("pulse:logs", JSON.stringify(logs));
  Object.defineProperty(navigator, "clipboard", {
    value: {
      async writeText(text) {
        window.copied = text;
      },
    },
  });
  window.isTauri = true;
  window.projectPages = [];
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" } },
    transformCallback: (fn) => fn,
    async invoke(cmd, args) {
      if (cmd === "open_project") {
        window.projectPages.push(args.page);
        return;
      }
      if (cmd === "drain")
        return { packets: [], skipped: 0, progress: [], traffic: [] };
      if (cmd === "plugin:event|listen") return 1;
      if (cmd === "plugin:app|version") return "0.1.1";
      if (cmd === "language" || cmd.startsWith("plugin:window|is_"))
        return false;
      throw Error("Unexpected IPC: " + cmd);
    },
  };
}

const browser = await chromium.launch({
  channel: "chrome",
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
try {
  const page = await browser.newPage({ locale: "zh-CN" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const el = (s) => page.locator(s);
  const shot = (name) =>
    page.screenshot({
      path: "screens/overflow/" + name + ".png",
      animations: "disabled",
    });
  await page.addInitScript(seed);
  await page.goto("http://localhost:1420");
  await el(".draft-next").waitFor();
  assert.equal(await el(".draft").count(), 40);
  assert.equal((await el(".amount").innerText()).replace(/\D/g, ""), "1000");

  const activeVisible = () =>
    page.waitForFunction(() => {
      const tab = document
        .querySelector(".draft.chosen")
        .getBoundingClientRect();
      const strip = document.querySelector(".drafts").getBoundingClientRect();
      return (
        tab.width > 0 &&
        tab.left >= strip.left - 1 &&
        tab.right <= strip.right + 1
      );
    });
  const active = el(".chosen .pick-draft");
  await activeVisible();
  const end = await el(".drafts").evaluate((strip) => strip.scrollLeft);
  assert(end > 0);
  await el(".draft-prev").click();
  await page.waitForFunction(
    (x) => document.querySelector(".drafts").scrollLeft < x,
    end,
  );
  await el(".draft-next").click();
  await activeVisible();
  await el(".drafts").hover();
  await page.mouse.wheel(0, -240);
  await page.waitForFunction(
    (x) => document.querySelector(".drafts").scrollLeft < x - 100,
    end,
  );
  assert.match(await active.innerText(), /line-40\//);
  for (const [key, line] of Object.entries({
    Home: 1,
    ArrowRight: 2,
    ArrowLeft: 1,
    End: 40,
  })) {
    await active.press(key);
    await activeVisible();
    assert((await active.innerText()).includes("/line-" + line + "/"));
  }

  for (const [width, height] of [
    [1440, 960],
    [1240, 820],
    [840, 650],
    [390, 844],
    [360, 580],
  ]) {
    await page.setViewportSize({ width, height });
    await activeVisible();
    for (const selector of [
      ".draftbar",
      ".editor textarea",
      ".actions .primary",
      '[title="新建草稿"]',
    ]) {
      const box = await el(selector).boundingBox();
      assert(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width + 1 &&
          box.y + box.height <= height + 1,
        width + ": " + selector,
      );
    }
    await shot(width);
    if (width < 840) await el("main>header .mobile.icon").click();
    await el(".profiles-list").waitFor();
    assert.equal(await el(".profiles-list .profile").count(), 48);
    assert.equal(await el(".subscription-list .subscription").count(), 120);
    const issues = await page.evaluate(() => {
      const failures = [];
      const get = (s) => document.querySelector(s);
      const fixed = [
        "html",
        "main",
        ".workspace",
        ".rail-body",
        "footer",
        ".draftbar",
      ];
      const positions = () =>
        fixed.map((s) => {
          const node = get(s),
            rect = node.getBoundingClientRect();
          if (
            node.scrollHeight > node.clientHeight + 1 ||
            node.scrollWidth > node.clientWidth + 1 ||
            rect.bottom > innerHeight + 1
          )
            failures.push(
              s +
                " overflow " +
                (node.scrollWidth - node.clientWidth) +
                "x" +
                (node.scrollHeight - node.clientHeight),
            );
          return [rect.top, node.scrollTop, node.scrollLeft];
        });
      const initial = JSON.stringify(positions());
      for (const name of [".profiles-list", ".subscription-list", ".stream"]) {
        const node = get(name);
        node.scrollTop = node.scrollHeight;
        if (
          node.clientHeight < 24 ||
          !node.scrollTop ||
          node.scrollWidth > node.clientWidth + 1 ||
          !/auto|scroll/.test(getComputedStyle(node).overflowY)
        )
          failures.push(name + " not scrollable");
        if (JSON.stringify(positions()) !== initial)
          failures.push(name + " moved workspace");
        node.scrollTop = 0;
      }
      return failures;
    });
    assert.deepEqual(issues, [], width + ": " + issues);
    if (width < 840) await shot(width + "-sidebar");
    if (width === 1240) {
      // Selecting the last connection from the title bar should reveal it in
      // the list, even as the subscriptions group shrinks to its empty state.
      await el(".broker select").selectOption("48");
      await page.waitForFunction(() => {
        const list = document.querySelector(".profiles-list");
        const active = list.querySelector(".profile.active");
        return (
          list.scrollTop > 0 &&
          active.offsetTop + active.offsetHeight <=
            list.scrollTop + list.clientHeight + 1
        );
      });
      await el(".broker select").selectOption("1");
      await activeVisible();
      assert.equal(
        await el(".profiles-list").evaluate((list) => list.scrollTop),
        0,
      );
    }
    if (width === 1240 || width === 390) {
      await el("aside .about-button").click();
      const about = el(".drawer");
      const repository = "https://github.com/BiuBIu-Ka/pulse-mqtt";
      assert((await about.innerText()).includes(repository));
      await shot(width + "-about");
      await page.keyboard.press("Escape");
    } else if (width < 840) await page.keyboard.press("Escape");
    assert.deepEqual(errors, []);
    console.log(width, height, "overflow OK");
  }
  await el('[title="新建草稿"]').click();
  await activeVisible();
  assert.equal(await el(".draft").count(), 41);
  await el(".draft.chosen .close").click();
  await activeVisible();
  assert.equal(await el(".draft").count(), 40);
  await el("main>header .mobile.icon").click();
  await el('aside [title="设置"]').click();
  await el(".drawer").getByRole("button", { name: "关于 Pulse MQTT" }).click();
  await el(".drawer").getByRole("button", { name: /复制/ }).first().click();
  assert.equal(
    await page.evaluate(() => window.copied),
    "https://github.com/BiuBIu-Ka/pulse-mqtt",
  );
  const links = el(".about a");
  assert.deepEqual(
    await links.evaluateAll((anchors) => anchors.map((a) => a.href)),
    [
      "https://github.com/BiuBIu-Ka/pulse-mqtt",
      "https://github.com/BiuBIu-Ka",
      "https://github.com/BiuBIu-Ka/pulse-mqtt/blob/main/LICENSE",
    ],
  );
  for (const anchor of await links.all()) await anchor.click();
  assert.deepEqual(await page.evaluate(() => window.projectPages), [
    "repository",
    "author",
    "license",
  ]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
