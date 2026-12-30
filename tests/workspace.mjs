// Run with node tests/workspace.mjs against npm run dev. Only the Tauri
// bridge and saved state are simulated in a disposable browser context.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

function installFixtures() {
  const draft = (label, cmd, seq) => ({
    label,
    topic: "factory/sensor-01/cmd",
    body: JSON.stringify({ cmd, deviceId: "sensor-01", seq }, null, 2),
    format: "JSON",
    qos: 1,
    retain: false,
  });
  const drafts = [
    draft("状态查询", "status", 128),
    draft("设备复位", "reset", 129),
    draft("心跳上报", "ping", 130),
  ];
  const profile = (id, name, host, tls = false) => ({
    id,
    name,
    host,
    port: tls ? 8883 : 1883,
    protocol: tls ? "tls" : "tcp",
    client: "pulse-" + id,
    path: "/mqtt",
    version: "5.0",
    password: "",
    user: "",
    subs: [],
    draft: { topic: "", body: "", format: "JSON", qos: 0, retain: false },
  });
  const dev = {
    ...profile("dev", "研发环境", "dev.iot.local"),
    subs: ["data", "status", "ack"].map((s, i) => ({
      topic: "factory/+/" + s,
      qos: i ? 1 : 0,
    })),
    draft: drafts[0],
    extras: drafts.slice(1),
  };
  const save = (key, data) =>
    localStorage.setItem("pulse:" + key, JSON.stringify(data));
  if (!localStorage.getItem("pulse:profiles")) {
    save("profiles", [
      dev,
      profile("local", "本地测试", "localhost"),
      profile("prod", "生产环境", "prod.iot.local", true),
    ]);
    save(
      "library",
      drafts.map(({ label, ...msg }, i) => ({
        ...msg,
        id: String(i),
        target: "dev",
        group: "设备调试",
        name: label,
        note: "",
      })),
    );
  }
  const when = (ms) => new Date(2026, 0, 1, 10, 32, 0, ms).getTime();
  const rows = [
    [
      "01/data",
      9425,
      '{ "temperature": 24.6, "humidity": 58, "pressure": 1013, "unit": "°C" }',
      128,
    ],
    [
      "01/ack",
      8812,
      '{ "cmd": "status", "result": "ok", "seq": 127, "battery": 93 }',
    ],
    [
      "01/cmd",
      8739,
      '{ "cmd": "status", "deviceId": "sensor-01", "seq": 127 }',
    ],
    ["02/status", 6097, '{ "online": true, "rssi": -52, "uptime": 8620 }', 3],
    [
      "02/data",
      5901,
      '{ "temperature": 25.1, "humidity": 57, "pressure": 1012, "unit": "°C" }',
    ],
    [
      "01/cmd",
      5314,
      '{ "cmd": "ping", "deviceId": "sensor-01", "seq": 126 }',
      1,
      true,
    ],
    ["01/status", 4812, '{ "online": true, "rssi": -48, "uptime": 8412 }', 8],
    ["02/ack", 4285, '{ "cmd": "config", "result": "ok", "seq": 125 }'],
    ["02/cmd", 4104, '{ "cmd": "config", "interval": 3000, "seq": 125 }'],
  ];
  const packets = rows.map(([path, ms, body, count = 1, timed]) => ({
    id: "dev",
    dir: path.endsWith("/cmd") ? "发" : "收",
    time: when(ms),
    count,
    timed,
    msg: {
      topic: "factory/sensor-" + path,
      body,
      format: "JSON",
      qos: path.endsWith("/data") ? 0 : 1,
      retain: false,
    },
  }));
  const pending = localStorage.getItem("pulse:logs")
    ? []
    : packets.slice().reverse();
  window.injectLongTopic = () =>
    pending.push({
      ...packets[0],
      time: when(9600),
      msg: {
        ...packets[0].msg,
        topic: "factory/" + "east-zone/packing-line/".repeat(10) + "details",
      },
    });
  const listeners = new Map();
  const emit = (event, payload) => listeners.get(event)({ event, payload });
  let online = false,
    lastSecond = -1;
  window.isTauri = true;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" } },
    transformCallback: (fn) => fn,
    async invoke(cmd, args) {
      switch (cmd) {
        case "plugin:window|is_maximized":
        case "plugin:window|is_fullscreen":
          return false;
        case "plugin:window|hide":
          window.hiddenToTray = true;
          return;
        case "plugin:window|destroy":
          window.exited = true;
          return;
        case "plugin:event|listen":
          listeners.set(args.event, args.handler);
          return listeners.size;
        case "language":
          return;
        case "connect":
          online = true;
          emit("status", { id: args.profile.id, online, error: "" });
          for (const i of [0, 1]) {
            const message = packets[i ? 2 : 5].msg;
            const interval = i ? 10000 : 5000;
            emit("job", {
              id: "job-" + i,
              target: "dev",
              message,
              interval,
              at: 0,
              limit: i ? 100 : 0,
              sent: 32,
              reason: "",
              last_sent: when(5314),
              next: when(5314 + interval),
              bytes_sent: 32 * message.body.length,
            });
          }
          return;
        case "disconnect":
          online = false;
          return;
        case "drain": {
          const second = Math.floor(Date.now() / 1000);
          const traffic = [];
          if (online && second !== lastSecond) {
            lastSecond = second;
            const offset = Math.max(0, Math.floor(when(8425) / 1000) - second);
            traffic.push({
              id: "dev",
              received:
                128 +
                Math.round(
                  24 * Math.sin(offset * 0.51) +
                    32 * Math.sin(offset * 1.93) -
                    22 * Math.sin(offset * 0.28),
                ),
              sent:
                32 +
                Math.round(
                  10 * Math.sin(offset * 0.65) + 16 * Math.sin(offset * 1.81),
                ),
            });
          }
          return {
            packets: online ? pending.splice(0) : [],
            skipped: 0,
            progress: [],
            traffic,
          };
        }
        default:
          throw Error("Unexpected IPC: " + cmd);
      }
    },
  };
}

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--disable-lcd-text", "--font-render-hinting=none"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: Number(process.env.PULSE_DPR ?? 1),
    colorScheme: "light",
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (err) => errors.push(err.message));
  const el = (selector) => page.locator(selector);
  const size = (width, height = 844) => page.setViewportSize({ width, height });
  const theme = (value) => el('button[data-mode="' + value + '"]').click();
  const themed = (value) => el('html[data-theme="' + value + '"]').waitFor();
  const close = () =>
    el(".drawer").getByRole("button", { name: "关闭", exact: true }).click();
  async function snap(name) {
    await page.screenshot({
      path:
        (process.env.PULSE_SCREENS || "screens/workspace") +
        "/" +
        name +
        ".png",
      animations: "disabled",
    });
    const overflowing = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          "html,main,main>header,.drawer,.fields,.window-controls",
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.className || e.tagName),
    );
    assert.deepEqual(overflowing, [], name + " overflow: " + overflowing);
    const controls = await el(".window-controls").boundingBox();
    assert.equal(await el(".window-controls button").count(), 3);
    assert.equal(await el('[data-window-action="fullscreen"]').count(), 0);
    const header = (await el(".drawer").count())
      ? ".drawer header h2"
      : "main>header .toggle";
    const action = await el(header).boundingBox();
    assert(
      action.y >= controls.y + controls.height ||
        action.x + action.width < controls.x,
      name + ": title overlaps window controls",
    );
    const rect = await el(".composer .primary").first().boundingBox();
    const { width, height } = page.viewportSize();
    assert(
      rect &&
        rect.x >= 0 &&
        rect.y >= 0 &&
        rect.x + rect.width <= width &&
        rect.y + rect.height <= height,
      name + ": send out of view",
    );
    assert.deepEqual(errors, []);
    console.log(name, "OK");
  }
  await page.clock.install({ time: new Date("2026-01-01T09:05:21+08:00") });
  await page.addInitScript(installFixtures);
  await page.goto("http://localhost:1420");
  await el(".feed").waitFor();
  assert.equal(await el(".feed.detail-mode").count(), 0);
  await theme("light");
  await el("main>header .toggle").click();
  await el(".packet").nth(8).waitFor();
  assert.match(await el(".packet").first().innerText(), /×128/);
  assert.match(await el(".editor textarea").inputValue(), /sensor-01/);
  // Advance virtual time to populate the real 60-second chart without a minute of waiting.
  await page.clock.fastForward(5148000);
  for (let i = 0; i < 60; i++) await page.clock.fastForward(1000);
  assert.match(await el(".stats").innerText(), /[1-9]/);
  assert.equal(await el(".packet .timed").count(), 1);
  assert.equal(
    await el(".editor .mirror").textContent(),
    await el(".editor textarea").inputValue(),
  );
  for (const mode of ["light", "dark"]) {
    await theme(mode);
    await themed(mode);
    await el(".packet").nth(1).hover();
    await snap(mode + "-compact");
    if (mode === "light") {
      await size(1366, 768);
      await el(".packet").nth(1).hover();
      await snap("1366");
      await size(1440, 960);
    }
    await el(".density").click();
    await el(".feed.detail-mode").waitFor();
    await el(".packet").nth(1).hover();
    await snap(mode + "-detail");
    if (mode === "light") await el(".density").click();
  }
  const icon = await el(".packet .dir").first().boundingBox();
  const topic = await el(".packet .subject").first().boundingBox();
  assert(icon.x < topic.x, "Direction precedes topic in detail view");
  await el(".packet").first().click();
  assert.match(await el(".drawer pre").innerText(), /24\.6/);
  await snap("1440-message");
  await close();
  await el('footer button[title="设置"]').click();
  await snap("1440-settings");
  await page.keyboard.press("Escape");
  await el(".drawer").waitFor({ state: "hidden" });
  await el('[data-window-action="close"]').click();
  await el(".quit-prompt[open]").waitFor();
  await snap("1440-quit");
  assert.equal(await el(".quit-prompt button:focus").innerText(), "取消");
  await page.keyboard.press("Escape");
  await el(".quit-prompt").waitFor({ state: "hidden" });
  assert(!(await page.evaluate(() => window.exited || window.hiddenToTray)));
  await el('[data-window-action="close"]').click();
  await el(".quit-prompt .outline").click();
  assert(await page.evaluate(() => window.hiddenToTray && !window.exited));
  await page.reload();
  await themed("dark");
  await el(".feed.detail-mode").waitFor();
  const largeRow = await el(".packet").first().boundingBox();
  await el(".density").focus();
  await page.keyboard.press("Enter");
  await el(".feed:not(.detail-mode)").waitFor();
  assert((await el(".packet").first().boundingBox()).height < largeRow.height);
  await theme("system");
  await themed("light");
  await page.emulateMedia({ colorScheme: "dark" });
  await themed("dark");
  await theme("light");
  await el(".filters button").filter({ hasText: "发送" }).click();
  assert.equal(await el(".packet").count(), 3);
  await el(".search input").fill("PING");
  assert.equal(await el(".packet").count(), 1);
  await el(".search input").fill("");
  await el(".filters button").first().click();
  assert.equal(await el(".packet").count(), 9);
  await el("main>header .toggle").click();
  await page.mouse.move(0, 0);
  for (const width of [1200, 1199, 1051, 1050, 840, 839, 600, 599, 360, 390]) {
    await size(width);
    await snap(width);
  }
  await el(".density").click();
  await el(".feed.detail-mode").waitFor();
  await page.mouse.move(0, 0);
  await snap("390-detail");
  await el(".pause").click();
  await page.evaluate(() => window.injectLongTopic());
  await page.clock.fastForward(300);
  assert.equal(await el(".packet").count(), 9);
  await el(".pause").click();
  await el(".packet").first().filter({ hasText: "east-zone" }).waitFor();
  await snap("390-long");
  await el(".find").click();
  await el(".search input").fill("east-zone");
  assert.equal(await el(".packet").count(), 1);
  await snap("390-search");
  await page.keyboard.press("Escape");
  await el("main>header .mobile.icon").click();
  await snap("390-sidebar");
  await el('footer button[title="设置"]').click();
  await snap("390-settings");
  await el('[data-window-action="close"]').click();
  await el(".quit-prompt[open]").waitFor();
  await snap("390-quit");
  await el(".quit-prompt button").first().click();
  assert(
    await el(".drawer").isVisible(),
    "Cancel keeps the previous drawer open",
  );
  await close();
  await size(1440, 960);
  await el(".density").click();
  await el(".feed:not(.detail-mode)").waitFor();
  await snap("1440-long");
  for (const width of [1440, 390]) {
    if (width === 390) await theme("dark");
    await size(width, width === 1440 ? 960 : 844);
    async function sidebarClick(selector, text) {
      if (width < 840) await el("main>header .mobile.icon").first().click();
      await el(selector).filter({ hasText: text }).first().click();
    }
    for (const [label, name] of [
      ["常用消息", "library"],
      ["定时任务", "jobs"],
    ]) {
      await sidebarClick("aside nav button", label);
      await el(".drawer article").first().waitFor();
      await snap(width + "-" + name);
      await close();
    }
    await sidebarClick(".profile .pick", "本地测试");
    await el(".empty").waitFor();
    await snap(width + "-empty");
    await page.getByRole("button", { name: "配置连接", exact: true }).click();
    await el(".drawer").waitFor();
    await snap(width + "-config");
    await close();
    await sidebarClick(".profile .pick", "研发环境");
  }
  for (const [lang, name] of [
    "关闭窗口",
    "Close window",
    "ウィンドウを閉じる",
    "창 닫기",
  ].entries()) {
    await size(1440, 960);
    await el("nav select").selectOption(String(lang));
    assert.equal(
      await el('[data-window-action="close"]').getAttribute("aria-label"),
      name,
    );
    for (const width of [1200, 1051, 840, 600, 360]) {
      await size(width);
      const header = await el("main>header .toggle").boundingBox();
      const bar = await el(".window-controls").boundingBox();
      assert(header.y >= bar.height || header.x + header.width < bar.x);
      assert(
        await el(".broker .truncate").evaluate(
          (node) => node.clientWidth >= 32,
        ),
        "Broker name obscured at " + width,
      );
    }
  }
  await el('[data-window-action="close"]').click();
  await el(".quit-prompt .danger").click();
  assert(await page.evaluate(() => window.exited));
  assert.deepEqual(errors, []);
  console.log("Window controls, confirmation and localized header widths OK");
} finally {
  await browser.close();
}
