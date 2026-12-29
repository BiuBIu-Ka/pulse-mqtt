import net from "node:net";
import tls from "node:tls";
import https from "node:https";
import http from "node:http";
import { WebSocketServer, createWebSocketStream } from "ws";
import packet from "mqtt-packet";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const cwd = mkdtempSync(join(tmpdir(), "pulse-certs-"));
writeFileSync(join(cwd, "test.cnf"), "[req]\ndistinguished_name=dn\n[dn]\n");
const run = (s) =>
  execFileSync("openssl", s.split(" "), { cwd, stdio: "pipe" });
writeFileSync(
  join(cwd, "server.ext"),
  "subjectAltName=IP:127.0.0.1\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n",
);
run(
  "req -config test.cnf -x509 -newkey rsa:2048 -nodes -days 1 -keyout ca.key -out ca.crt -subj /CN=PulseTest -addext basicConstraints=critical,CA:TRUE",
);
run(
  "req -config test.cnf -newkey rsa:2048 -nodes -keyout server.key -out server.csr -subj /CN=127.0.0.1",
);
run(
  "x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 1 -out server.crt -extfile server.ext",
);
const opts = {
  key: readFileSync(join(cwd, "server.key")),
  cert: readFileSync(join(cwd, "server.crt")),
};
export const ca = join(cwd, "ca.crt");
function echo(socket) {
  const parser = packet.parser();
  let protocolVersion = 4;
  const write = (p) => socket.write(packet.generate(p, { protocolVersion }));
  socket.on("error", () => {}).on("data", (buf) => parser.parse(buf));
  parser.on("packet", (p) => {
    if (p.cmd === "connect") {
      protocolVersion = p.protocolVersion;
      write({
        cmd: "connack",
        sessionPresent: false,
        returnCode: 0,
        reasonCode: 0,
      });
    }
    if (p.cmd === "subscribe")
      write({ cmd: "suback", messageId: p.messageId, granted: [0] });
    if (p.cmd === "publish")
      write({
        cmd: "publish",
        topic: p.topic,
        payload: p.payload,
        qos: 0,
        retain: false,
      });
    if (p.cmd === "pingreq") write({ cmd: "pingresp" });
  });
}
export async function matrix(page) {
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  for (const protocol of ["tcp", "ws", "tls", "wss"]) {
    const server = {
      tcp: () => net.createServer(echo),
      tls: () => tls.createServer(opts, echo),
      ws: () => http.createServer(),
      wss: () => https.createServer(opts),
    }[protocol]();
    if (protocol.startsWith("ws"))
      new WebSocketServer({ server, path: "/mqtt" }).on("connection", (ws) =>
        echo(createWebSocketStream(ws)),
      );
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      for (const v of ["3.1.1", "5.0"]) {
        await page.locator('main header button[title="编辑连接"]').click();
        await page.getByLabel("传输协议").selectOption(protocol);
        await page.getByLabel("MQTT 版本").selectOption(v);
        await page.getByLabel("端口").fill(String(server.address().port));
        await click("保存连接");
        await click("连接");
        await page
          .getByText("已连接", { exact: true })
          .waitFor({ timeout: 4500 });
        const topic = "pulse/" + protocol + "/" + v;
        await page
          .getByPlaceholder("输入发布主题", { exact: false })
          .fill(topic);
        await click("发送");
        await page
          .locator(".packet")
          .filter({ has: page.locator(".in") })
          .filter({ hasText: topic })
          .first()
          .waitFor();
        await click("断开");
        console.log(protocol, v, "OK");
      }
    } finally {
      server.close();
    }
  }
}
