export type Msg = {
  topic: string;
  body: string;
  format: string;
  qos: number;
  retain: boolean;
};
export type Profile = {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: string;
  path: string;
  version: string;
  user: string;
  password: string;
  client: string;
  subs: { topic: string; qos: number }[];
  draft: Msg;
};
export type Entry = Msg & {
  id: string;
  name: string;
  group: string;
  note: string;
  target: string;
};
export type Job = {
  id: string;
  target: string;
  message: Msg;
  interval: number;
  at: number;
  limit: number;
  sent: number;
  next: number;
  reason: string;
};
export type Packet = { id: string; time: number; dir: string; msg: Msg };
export const uid = () => crypto.randomUUID();
export const fresh = (): Msg => ({
  topic: "",
  body: "",
  format: "JSON",
  qos: 0,
  retain: false,
});
export const initial = (): Profile => ({
  name: "本地服务器",
  id: uid(),
  host: "localhost",
  port: 1883,
  protocol: "tcp",
  path: "/mqtt",
  version: "3.1.1",
  user: "",
  password: "",
  client: "pulse-" + uid().slice(0, 8),
  subs: [],
  draft: fresh(),
});
export function clean(m: Msg): Msg {
  const { topic, body, format, qos, retain } = m;
  if (
    typeof topic != "string" ||
    !topic ||
    /[+#\0]/.test(topic) ||
    typeof body != "string" ||
    !["JSON", "Text", "HEX"].includes(format) ||
    ![0, 1, 2].includes(qos) ||
    typeof retain != "boolean"
  )
    throw Error("请检查主题、格式与 QoS");
  if (format === "JSON")
    try {
      JSON.parse(body);
    } catch {
      throw Error("JSON 格式错误，请检查内容或切换为 Text");
    }
  if (format === "HEX" && !/^([a-f\d]{2})*$/i.test(body.replace(/\s/g, "")))
    throw Error("HEX 需要成对的十六进制字符");
  return { topic, body, format, qos, retain };
}
export function read<T>(key: string, fallback: T): T {
  try {
    return (
      JSON.parse(localStorage.getItem("pulse:" + key) ?? "null") ?? fallback
    );
  } catch {
    return fallback;
  }
}
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export const stamp = (n: number) =>
  new Date(n).toLocaleTimeString("zh-CN", { hour12: false });
export function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
