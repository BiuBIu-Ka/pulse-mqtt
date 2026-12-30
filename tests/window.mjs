// Windows only. Set PULSE_EXE to test a standalone build without a dev server.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium } from "playwright-core";

if (process.platform !== "win32") {
  console.log("Window controls test requires Windows and WebView2.");
  process.exit(0);
}

// Use an ephemeral loopback port to avoid sharing an existing debugging session.
const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const { port } = socket.address();
await new Promise((resolve) => socket.close(resolve));
const endpoint = `http://127.0.0.1:${port}`;
const tempRoot = resolve(tmpdir());
const profile = await mkdtemp(join(tempRoot, "pulse-window-"));
const app = spawn(
  process.env.PULSE_EXE || "src-tauri/target/debug/pulse-mqtt.exe",
  [],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
  },
);

async function until(check, message, timeout = 8000) {
  const end = Date.now() + timeout;
  do {
    if (await check()) return;
    await wait(100);
  } while (Date.now() < end);
  assert.fail(message);
}

let browser;
try {
  await once(app, "spawn");
  await until(
    async () => {
      assert.equal(
        app.exitCode,
        null,
        "Pulse MQTT quit before WebView2 opened",
      );
      try {
        return (await fetch(endpoint + "/json/version")).ok;
      } catch {
        return false;
      }
    },
    "WebView2 debugging endpoint unavailable",
    20000,
  );
  browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0];
  const page = context.pages()[0] || (await context.waitForEvent("page"));
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const control = (action) =>
    page.locator(`.window-controls [data-window-action="${action}"]`);
  const drag = page.locator(".window-drag-space");

  // Query Tauri's native window state directly, independently of Vue.
  const expectState = (name, expected) =>
    until(
      async () =>
        (await page.evaluate(
          (key) =>
            window.__TAURI_INTERNALS__.invoke("plugin:window|is_" + key, {
              label: "main",
            }),
          name,
        )) === expected,
      `Expected native is_${name} = ${expected}`,
    );

  await control("minimize").waitFor();
  await expectState("decorated", false);
  await expectState("maximized", false);
  await expectState("fullscreen", false);
  await expectState("visible", true);
  for (const mode of ["light", "dark"]) {
    await page.locator(`button[data-mode="${mode}"]`).click();
    await page.locator(`html[data-theme="${mode}"]`).waitFor();
    await page.screenshot({ path: `screens/window-${mode}.png` });
  }
  console.log("Frameless WebView2 window, light and dark OK");

  // Keep the handle while the window is visible. Hidden windows are omitted by
  // MainWindowHandle. SW_RESTORE needs no additional production permissions.
  const powershell = async (script, extra = {}) => {
    const result = await promisify(execFile)(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference = 'Stop'\n" + script,
      ],
      {
        env: { ...process.env, PULSE_TEST_PID: String(app.pid), ...extra },
        windowsHide: true,
        timeout: 45000,
      },
    );
    return result.stdout.trim();
  };
  const hwnd = await powershell(
    "(Get-Process -Id $env:PULSE_TEST_PID).MainWindowHandle.ToInt64()",
  );
  assert.match(hwnd, /^[1-9]\d*$/);
  const restore = () =>
    powershell(
      `$handle = [IntPtr]([long]$env:PULSE_TEST_HWND)
       Add-Type -Namespace PulseTest -Name Window -MemberDefinition '
         [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr handle, int command);
         [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr handle, out uint pid);'
       [uint32]$owner = 0
       [void][PulseTest.Window]::GetWindowThreadProcessId($handle, [ref]$owner)
       if ($owner -ne [uint32]$env:PULSE_TEST_PID) { throw 'Unexpected window owner' }
       if (-not [PulseTest.Window]::ShowWindowAsync($handle, 9)) { throw 'SW_RESTORE failed' }`,
      { PULSE_TEST_HWND: hwnd },
    );

  await control("minimize").click();
  await expectState("minimized", true);
  await restore();
  await expectState("minimized", false);
  await expectState("visible", true);
  console.log("Minimize and restore OK");

  for (const toggle of [
    () => control("maximize").click(),
    () => drag.dblclick(),
  ]) {
    await toggle();
    await expectState("maximized", true);
    await toggle();
    await expectState("maximized", false);
  }
  console.log("Maximize and restore via button and title bar OK");

  assert.deepEqual(
    await page
      .locator(".window-controls button")
      .evaluateAll((buttons) =>
        buttons.map((button) => button.dataset.windowAction),
      ),
    ["minimize", "maximize", "close"],
  );
  await page.keyboard.press("F11");
  await expectState("fullscreen", true);
  await page.getByRole("button", { name: "还原窗口", exact: true }).click();
  await expectState("fullscreen", false);
  await page.keyboard.press("F11");
  await expectState("fullscreen", true);
  await page.keyboard.press("Escape");
  await expectState("fullscreen", false);
  await expectState("maximized", false);
  await control("maximize").click();
  await expectState("maximized", true);
  await control("maximize")
    .and(page.getByRole("button", { name: "还原窗口" }))
    .waitFor();
  await page.keyboard.press("F11");
  await expectState("fullscreen", true);
  await page.locator("footer button[title='设置']").click();
  await page.locator(".drawer").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".drawer").waitFor({ state: "hidden" });
  await expectState("fullscreen", true);
  await page.keyboard.press("Escape");
  await expectState("fullscreen", false);
  await expectState("maximized", true);
  await control("maximize").click();
  await expectState("maximized", false);
  console.log("Three window buttons, F11, restore and Escape OK");

  await page.keyboard.press("Control+Shift+h");
  await expectState("visible", false);
  await restore();
  await expectState("visible", true);
  await expectState("minimized", false);
  console.log("Hide to tray and restore native window OK");

  // Reproduce the single-connection case without connecting to a real broker.
  await page.evaluate(() => {
    const [p] = JSON.parse(localStorage.getItem("pulse:profiles"));
    p.subs = Array.from({ length: 24 }, (_, n) => ({
      topic: "line/" + (n + 1) + "/+/telemetry",
      qos: 0,
    }));
    p.extras = Array.from({ length: 18 }, (_, n) => ({
      ...p.draft,
      topic: "line/" + (n + 1) + "/status",
    }));
    p.tab = p.extras.length;
    localStorage.setItem("pulse:profiles", JSON.stringify([p]));
  });
  await page.reload();
  await page.locator(".draft-prev:enabled").waitFor();
  await page.locator("footer .about-button").waitFor();
  const layout = await page.evaluate(() => {
    const overflow = (selector) => {
      const el = document.querySelector(selector);
      return el.scrollHeight > el.clientHeight + 1;
    };
    return [
      ".profiles-list",
      ".subscription-list",
      ".rail-body",
      ".draftbar",
    ].map(overflow);
  });
  assert.deepEqual(layout, [false, true, false, false]);
  await page.screenshot({ path: "screens/window-many-topics.png" });
  await page.locator("footer .about-button").click();
  await page.locator(".about").waitFor();
  assert.equal(
    await page.locator(".about > a").getAttribute("href"),
    "https://github.com/BiuBIu-Ka/pulse-mqtt",
  );
  await page.screenshot({ path: "screens/window-about.png" });
  await page.keyboard.press("Escape");
  console.log("Bounded subscriptions, publish tabs and About OK");

  await control("close")
    .click()
    .catch((error) => {
      // A fast native exit can tear down CDP during the click.
      if (!page.isClosed()) throw error;
    });
  await until(() => app.exitCode !== null, "Close did not exit Pulse MQTT");
  assert.equal(app.exitCode, 0);
  assert.deepEqual(errors, []);
  console.log("Clean window exit OK");
} finally {
  await browser?.close().catch(() => {});
  if (app.pid && app.exitCode === null && app.signalCode === null) app.kill();
  // WebView2 subprocesses may briefly retain locks after the app closes.
  if (
    dirname(profile) === tempRoot &&
    profile.startsWith(join(tempRoot, "pulse-window-"))
  ) {
    await rm(profile, { recursive: true, force: true, maxRetries: 8 }).catch(
      (error) => console.warn("Temporary profile cleanup:", error.message),
    );
  }
}
