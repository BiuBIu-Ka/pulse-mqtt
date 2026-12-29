<script setup lang="ts">
import { lang, languages, t } from "./i18n";
watch(
  lang,
  () => {
    document.documentElement.lang = ["zh-CN", "en", "ja", "ko"][lang.value];
    localStorage.setItem("pulse:lang", String(lang.value));
    if (isTauri())
      invoke("language", {
        labels: ["显示窗口", "暂停全部任务", "退出 Pulse MQTT"].map(t),
      }).catch(console.error);
  },
  { immediate: true },
);

import { shallowRef, ref, computed, watch, onMounted } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Plus,
  ChevronRight,
  Plug,
  Search,
  Trash2,
  Pause,
  Play,
  ArrowDownLeft,
  ArrowUpRight,
  Send,
  Braces,
  BookMarked,
  Timer,
  Bookmark,
  Radio,
  X,
  Pencil,
  Download,
  Upload,
  PanelLeft,
  Unplug,
  SlidersHorizontal,
  History,
  Clock3,
  ArrowDownUp,
} from "lucide-vue-next";
import {
  fresh,
  mergeHistory,
  initial,
  clone,
  clean,
  read,
  uid,
  stamp,
  download,
  type Profile,
  type Entry,
  type Packet,
  type Job,
  type Msg,
} from "./model";
const profiles = ref(read<Profile[]>("profiles", [initial()])),
  selected = ref(profiles.value[0].id);
const current = computed(() =>
    profiles.value.find((p) => p.id === selected.value)!,
  ),
  tabs = computed(() => [current.value.draft, ...(current.value.extras ?? [])]),
  draft = computed(
    () => tabs.value[current.value.tab ?? 0] ?? current.value.draft,
  );
function addTab() {
  const p = current.value;
  (p.extras ??= []).push(fresh());
  p.tab = p.extras.length;
}
function closeTab(i: number) {
  const p = current.value,
    active = p.tab ?? 0;
  const m = tabs.value[i];
  if ((m.body || m.topic) && !confirm(t("关闭此草稿？"))) return;
  if (i === 0) p.draft = p.extras!.shift()!;
  else p.extras!.splice(i - 1, 1);
  p.tab = Math.max(0, active - (i <= active ? 1 : 0));
}
const library = ref(read<Entry[]>("library", [])),
  logs = shallowRef(mergeHistory([], read<Packet[]>("logs", []).reverse()));
const jobs = ref(
  read<Job[]>("jobs", []).map((j) => ({
    ...j,
    reason: j.reason || "应用重新启动",
  })),
);
const state = ref<Record<string, string>>({}),
  errors = ref<Record<string, string>>({});
const online = computed(() => state.value[selected.value] === "已连接");
const panel = ref(""),
  sidebar = ref(false),
  query = ref(""),
  direction = ref("全部"),
  paused = shallowRef<Packet[] | null>(null);
const notice = ref(""),
  sub = ref(""),
  sq = ref(0),
  form = ref(initial()),
  item = ref({} as Entry),
  scope = ref("local"),
  term = ref(""),
  sort = ref(false);
const interval = ref(1000),
  limit = ref(0),
  at = ref(""),
  mode = ref("循环发送"),
  detail = ref<Packet>(),
  file = ref<HTMLInputElement>();
let timeout: number;
function toast(s: unknown) {
  notice.value = t(String(s).replace(/^Error: /, ""));
  clearTimeout(timeout);
  timeout = window.setTimeout(() => (notice.value = ""), 3700);
}
function store(name: string, v: unknown) {
  try {
    localStorage.setItem("pulse:" + name, JSON.stringify(v));
  } catch {
    toast("本地存储已满，请导出并清理历史");
  }
}
watch(
  profiles,
  (ps) =>
    store(
      "profiles",
      ps.map((p) => ({ ...p, password: "" })),
    ),
  { deep: true, immediate: true },
);
watch(library, (v) => store("library", v), { deep: true });
let pending = false;
function persist() {
  store("logs", logs.value);
  store("jobs", jobs.value);
  pending = false;
}
function later() {
  if (!pending) {
    pending = true;
    setTimeout(persist, 2000);
  }
}
window.addEventListener("pagehide", persist);
const skipped = ref(0),
  shown = ref(80),
  historyLimit = ref(50);
watch([selected, query, direction], () => (shown.value = 80));
watch(panel, () => (historyLimit.value = 50));
const history = computed(() =>
  logs.value.filter((p) => p.id === selected.value),
);
async function refresh() {
  try {
    const batch = await invoke<{
      packets: Packet[];
      skipped: number;
      progress: Partial<Job>[];
    }>("drain");
    if (batch.packets.length || batch.skipped) {
      skipped.value += batch.skipped;
      logs.value = mergeHistory(logs.value, batch.packets, !!batch.skipped);
      later();
    }
    for (const update of batch.progress) {
      const j = jobs.value.find((j) => j.id === update.id);
      if (j && !j.reason && j.sent !== (update.sent ?? 0)) {
        Object.assign(j, update);
        later();
      }
    }
  } catch (e) {
    toast(e);
  } finally {
    window.setTimeout(refresh, 120);
  }
}
const visible = computed(() =>
  (paused.value ?? logs.value).filter(
    (p) =>
      p.id === selected.value &&
      (direction.value === "全部" || direction.value.includes(p.dir)) &&
      (p.msg.topic + " " + p.msg.body)
        .toLowerCase()
        .includes(query.value.toLowerCase()),
  ),
);
function createEntry() {
  item.value = {
    id: uid(),
    name: "",
    group: "",
    note: "",
    target: scope.value === "local" ? selected.value : "",
    topic: "",
    body: "",
    format: "JSON",
    retain: false,
    qos: 0,
  };
  open("编辑常用消息");
}
const entries = computed(() =>
  library.value
    .filter(
      (l) =>
        l.target === (scope.value === "local" ? selected.value : "") &&
        [l.name, l.group, l.note, l.topic]
          .join(" ")
          .toLowerCase()
          .includes(term.value.toLowerCase()),
    )
    .sort((a, b) =>
      sort.value ? (a.group + a.name).localeCompare(b.group + b.name, "zh") : 0,
    ),
);
const nameOf = (id: string) =>
  profiles.value.find((p) => p.id === id)?.name || "未知连接";
const running = computed(() => jobs.value.filter((j) => !j.reason).length);
onMounted(async () => {
  if (!isTauri()) return;
  await listen<{ id: string; online: boolean; error: string }>(
    "status",
    ({ payload: p }) => {
      if (state.value[p.id]) {
        state.value[p.id] = p.online ? "已连接" : "重连中";
        errors.value[p.id] = p.error || "";
      }
    },
  );

  await listen<string>("notice", (e) => toast(e.payload));
  await listen<Job>("job", ({ payload: j }) => {
    const i = jobs.value.findIndex((v) => v.id === j.id);
    if (i >= 0) jobs.value[i] = j;
    else jobs.value.unshift(j);
    later();
  });
  void refresh();
});
async function call(cmd: string, args: Record<string, unknown>) {
  if (!isTauri()) throw Error("请在 Pulse MQTT 桌面应用中使用网络功能");
  await invoke(cmd, clone(args));
}
function open(s = "") {
  sidebar.value = false;
  panel.value = s;
  term.value = "";
}
function choose(id: string) {
  selected.value = id;
  paused.value = null;
  query.value = "";
  direction.value = "全部";
  open();
}
function edit(p?: Profile) {
  form.value = p ? clone(p) : { ...initial(), name: "", host: "" };
  open(p ? "编辑连接" : "新建连接");
}
function saveProfile() {
  const p = form.value;
  if (
    !p.name.trim() ||
    !p.host.trim() ||
    !p.client.trim() ||
    p.port < 1 ||
    p.port > 65535 ||
    !Number.isInteger(p.port)
  )
    return toast("请填写连接名称、主机、端口及客户端 ID");
  if (profiles.value.some((x) => x.name === p.name && x.id !== p.id))
    return toast("连接名称已存在");
  const i = profiles.value.findIndex((x) => x.id === p.id);
  if (i < 0) profiles.value.push(p);
  else profiles.value[i] = p;
  choose(p.id);
}
function removeProfile() {
  const id = form.value.id;
  if (
    profiles.value.length === 1 ||
    jobs.value.some((j) => j.target === id) ||
    library.value.some((l) => l.target === id)
  )
    return toast("需要保留一个连接，请先清理关联任务和独立消息");
  if (!confirm(t("删除连接及其历史记录？"))) return;
  profiles.value = profiles.value.filter((p) => p.id !== id);
  logs.value = logs.value.filter((l) => l.id !== id);
  later();
  choose(profiles.value[0].id);
}
async function toggle() {
  const p = current.value,
    id = p.id;
  try {
    if (state.value[id]) {
      await call("disconnect", { id });
      delete state.value[id];
      delete errors.value[id];
    } else {
      state.value[id] = "连接中";
      await call("connect", { profile: p });
    }
  } catch (e) {
    delete state.value[id];
    toast(e);
  }
}
async function subscribe(
  topic = sub.value.trim(),
  qos = sq.value,
  remove = false,
) {
  const p = current.value;
  if (!topic) return toast("请输入订阅主题");
  try {
    await call("subscription", { id: p.id, topic, qos, remove });
    p.subs = p.subs.filter((s) => s.topic !== topic);
    if (!remove) p.subs.push({ topic, qos });
    sub.value = "";
    open();
  } catch (e) {
    toast(e);
  }
}
async function send(m: Msg) {
  try {
    const message = clean(m);
    if (!online.value) return toast(t("请先连接") + " " + current.value.name);
    const target = current.value;
    await call("publish", { id: target.id, message });
    if (panel.value === "消息库") toast(t("已提交到") + " " + target.name);
  } catch (e) {
    toast(e);
  }
}
function prettify() {
  try {
    draft.value.body = JSON.stringify(JSON.parse(draft.value.body), null, 2);
  } catch {
    toast("JSON 格式错误");
  }
}
function saveAs(l?: Entry) {
  try {
    item.value = l
      ? clone(l)
      : {
          ...clean(draft.value),
          name: "",
          note: "",
          group: "",
          id: uid(),
          target: selected.value,
        };
    open("编辑常用消息");
  } catch (e) {
    toast(e);
  }
}
function saveEntry() {
  const l = item.value;
  try {
    clean(l);
    if (!l.name.trim()) return toast("请输入名称");
    library.value = [l, ...library.value.filter((x) => x.id !== l.id)];
    scope.value = l.target ? "local" : "global";
    open("消息库");
  } catch (e) {
    toast(e);
  }
}
function fill(m: Msg) {
  try {
    Object.assign(draft.value, clean(m));
    open();
  } catch (e) {
    toast(e);
  }
}
function deleteEntry(id: string) {
  if (confirm(t("删除这条常用消息？")))
    library.value = library.value.filter((x) => x.id !== id);
}
async function importData() {
  const input = file.value!,
    f = input.files?.[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data)) throw Error("请选择导出的 JSON 数组");
    if (panel.value === "消息库") {
      const target = scope.value === "local" ? selected.value : "";
      const rows = data.map((x) => ({
        ...clean(x),
        id: uid(),
        name: String(x.name || x.topic),
        group: String(x.group || ""),
        note: String(x.note || ""),
        target,
      }));
      library.value = [...rows, ...library.value];
    } else {
      const rows = data.map((x) => ({
        msg: clean(x.msg),
        dir: x.dir === "发" ? "发" : "收",
        id: selected.value,
        time: Number(x.time) || Date.now(),
        count: Number.isSafeInteger(x.count) && x.count > 0 ? x.count : 1,
        first: Number(x.first) || undefined,
      }));
      logs.value = mergeHistory(logs.value, rows.reverse());
      later();
    }
    toast(t("已导入") + " " + data.length);
  } catch (e) {
    toast(e);
  } finally {
    input.value = "";
  }
}
function clearHistory() {
  if (confirm(t("清空当前连接的全部历史记录？"))) {
    logs.value = logs.value.filter((l) => l.id !== selected.value);
    paused.value = null;
    later();
  }
}
async function act(action: string, job: Job) {
  try {
    await call("task", { action, job });
    if (action === "remove") {
      jobs.value = jobs.value.filter((j) => j.id !== job.id);
      later();
    }
    if (action === "start") open("定时任务");
  } catch (e) {
    toast(e);
  }
}
function schedule() {
  try {
    const once = mode.value === "指定时间";
    const start = once ? new Date(at.value).getTime() : 0;
    if (once && !(start > Date.now())) return toast("请选择未来时间");
    if (
      !once &&
      (!Number.isSafeInteger(interval.value) ||
        interval.value < 1 ||
        !Number.isSafeInteger(limit.value) ||
        limit.value < 0)
    )
      return toast("请输入有效间隔和次数");
    act("start", {
      id: uid(),
      target: selected.value,
      message: clean(draft.value),
      interval: once ? 0 : interval.value,
      at: start,
      limit: once ? 1 : limit.value,
      sent: 0,
      next: 0,
      reason: "",
    });
  } catch (e) {
    toast(e);
  }
}
</script>
<template>
  <div class="shell" @keydown.esc="open()">
    <input ref="file" type="file" hidden accept=".json" @change="importData" />
    <div v-if="sidebar" class="veil" @click="sidebar = false"></div>
    <aside :inert="!!panel" :class="{ shown: sidebar }">
      <header>
        <img src="../logo.svg" alt="" /><strong>Pulse <b>MQTT</b></strong
        ><button
          class="mobile icon"
          :aria-label="t('关闭侧栏')"
          @click="sidebar = false"
        >
          <X />
        </button>
      </header>
      <section class="connections">
        <div class="row caption">
          {{ t("连接") }} <small>{{ profiles.length }}</small><span
            class="spacer"
          /><button class="icon" :title="t('新建连接')" @click="edit()">
            <Plus />
          </button>
        </div>
        <div
          v-for="p in profiles"
          :key="p.id"
          class="profile"
          :class="{ active: p.id === selected }"
        >
          <button class="pick" @click="choose(p.id)">
            <i :class="{ on: state[p.id] === '已连接' }" /><span
              class="truncate"
              >{{ p.name === "本地服务器" ? t("本地服务器") : p.name
              }}<small>{{ p.host }}:{{ p.port }}</small></span
            >
          </button>
          <button
            class="icon"
            :disabled="!!state[p.id]"
            :title="t('编辑连接（需先断开）')"
            @click="edit(p)"
          >
            <Pencil />
          </button>
        </div>
        <button class="add" @click="edit()"><Plus />{{ t("新建连接") }}</button>
        <div class="row caption">
          {{ t("订阅主题") }} <small>{{ current.subs.length }}</small><span
            class="spacer"
          /><button
            class="icon"
            :title="t('添加订阅')"
            @click="open('添加订阅')"
          >
            <Plus />
          </button>
        </div>
        <div v-for="s in current.subs" :key="s.topic" class="row">
          <Radio /><span class="truncate" :title="s.topic">{{ s.topic }}</span
          ><small>Q{{ s.qos }}</small
          ><button
            class="icon"
            :title="t('取消订阅')"
            @click="subscribe(s.topic, s.qos, true)"
          >
            <X />
          </button>
        </div>
        <button
          class="quiet"
          v-if="!current.subs.length"
          @click="open('添加订阅')"
        >
          <Plus />{{ t("添加订阅") }}
        </button>
      </section>
      <nav>
        <select aria-label="Language" v-model="lang">
          <option v-for="(l, i) in languages" :value="i">{{ l }}</option>
        </select>
        <button @click="open('消息库')">
          <BookMarked />{{ t("常用消息") }}
          <span class="spacer" /><ChevronRight />
        </button>
        <button @click="open('定时任务')">
          <Timer />{{ t("定时任务") }}
          <small v-if="running">{{ running }}</small><span
            class="spacer"
          /><ChevronRight />
        </button>
        <button @click="open('历史记录')">
          <History />{{ t("历史记录") }}<span class="spacer" /><ChevronRight />
        </button>
      </nav>
    </aside>
    <main :inert="!!panel || sidebar">
      <header>
        <button
          class="mobile icon"
          :aria-label="t('连接管理')"
          @click="sidebar = true"
        >
          <PanelLeft />
        </button>
        <h1 class="truncate">
          {{ current.name === "本地服务器" ? t("本地服务器") : current.name }}
        </h1>
        <span class="badge" :class="{ connected: online }"
          ><i :class="{ on: online }" />{{
            t(state[selected] || "未连接")
          }}</span
        >
        <small class="desktop"
          >{{ current.protocol.toUpperCase() }} · MQTT
          {{ current.version }}</small
        ><span class="spacer" />
        <button
          class="icon"
          :title="t('编辑连接')"
          :disabled="!!state[selected]"
          @click="edit(current)"
        >
          <SlidersHorizontal />
        </button>
        <button
          :class="state[selected] ? 'outline' : 'primary'"
          @click="toggle"
        >
          <Unplug v-if="state[selected]" /><Plug v-else />{{
            state[selected] ? t("断开") : t("连接")
          }}
        </button>
      </header>
      <div class="error" v-if="errors[selected]">
        {{ errors[selected] }} · {{ t("4 秒后重试") }}
      </div>
      <div class="workspace">
        <section class="feed">
          <div class="row toolbar">
            <h2>{{ t("消息记录") }}</h2>
            <small>{{ visible.length }}</small> <span class="spacer" /><label
              class="search"
              ><Search /><input
                :placeholder="t('搜索主题或内容')"
                v-model="query"
            /></label>
            <select v-model="direction" :aria-label="t('消息方向')">
              <option value="全部">{{ t("全部") }}</option>
              <option value="接收">{{ t("接收") }}</option>
              <option value="发送">{{ t("发送") }}</option>
            </select>
            <button
              class="icon"
              :title="t(paused ? '恢复滚动' : '暂停滚动')"
              @click="paused = paused ? null : logs.slice()"
            >
              <Play v-if="paused" /><Pause v-else />
            </button>
            <button class="icon" :title="t('清空记录')" @click="clearHistory">
              <Trash2 />
            </button>
          </div>
          <div v-if="paused" class="error">
            {{ t("已暂停刷新，后台仍在记录消息") }}
          </div>
          <small v-if="skipped" class="error"
            >{{ t("显示队列超限，已跳过") }} {{ skipped }}</small
          >
          <div class="stream">
            <div v-if="!visible.length" class="empty">
              <div class="signal"><Radio /></div>
              <h3>
                {{
                  query
                    ? t("没有匹配的消息")
                    : online
                      ? t("等待消息")
                      : t("尚无消息")
                }}
              </h3>
              <p>
                {{
                  query
                    ? t("试试其他关键词")
                    : online
                      ? t("订阅主题或发送第一条消息")
                      : t("连接服务器后，在这里查看收发记录")
                }}
              </p>
              <button
                class="outline"
                v-if="!query"
                @click="online ? open('添加订阅') : edit(current)"
                :disabled="!online && !!state[selected]"
              >
                <Plus v-if="online" /><SlidersHorizontal v-else />{{
                  online ? t("添加订阅") : t("配置连接")
                }}
              </button>
            </div>
            <button
              v-for="(p, i) in visible.slice(0, shown)"
              :key="i"
              class="packet"
              @click="
                detail = p;
                open('消息详情');
              "
            >
              <small
                >{{ stamp(p.time) }}
                <b v-if="(p.count ?? 1) > 1">×{{ p.count }}</b></small
              ><span :class="p.dir === '收' ? 'in' : 'out'"
                ><ArrowDownLeft v-if="p.dir === '收'" /><ArrowUpRight
                  v-else
                />{{ t(p.dir) }}</span
              >
              <code class="truncate">{{ p.msg.topic }}</code><small
                >Q{{ p.msg.qos }}</small
              ><code class="truncate">{{ p.msg.body.slice(0, 240) }}</code>
            </button>
            <button v-if="visible.length > shown" @click="shown += 80">
              {{ t("加载更多") }}
            </button>
          </div>
        </section>
        <section class="composer">
          <div class="row heading">
            <h2>{{ t("发布消息") }}</h2>
            <span class="spacer" /><button @click="open('消息库')">
              <BookMarked />{{ t("常用消息") }}</button
            ><button @click="saveAs()"><Bookmark />{{ t("存为常用") }}</button>
          </div>
          <div class="row draftbar">
            <div class="row drafts">
              <div
                v-for="(m, i) in tabs"
                :key="i"
                :class="{ chosen: (current.tab ?? 0) === i }"
                class="row draft"
              >
                <button
                  :title="m.topic"
                  :aria-pressed="(current.tab ?? 0) === i"
                  @click="current.tab = i"
                >
                  <span class="truncate">{{
                    m.topic || t("草稿") + " " + (i + 1)
                  }}</span>
                </button>
                <button
                  v-if="tabs.length > 1"
                  class="icon"
                  :title="t('关闭草稿')"
                  @click="closeTab(i)"
                >
                  <X />
                </button>
              </div>
            </div>
            <button class="icon" :title="t('新建草稿')" @click="addTab">
              <Plus />
            </button>
          </div>
          <div class="row topic">
            <label class="field"
              ><b>Topic</b
              ><input
                v-model="draft.topic"
                :placeholder="t('输入发布主题，例如 device/01/cmd')"
            /></label>
            <label class="field"
              >QoS<select v-model="draft.qos">
                <option v-for="q in [0, 1, 2]" :value="q">{{ q }}</option>
              </select></label
            >
            <label class="check"
              ><input type="checkbox" v-model="draft.retain" />Retain</label
            >
          </div>
          <div class="editor">
            <div class="row">
              <div class="tabs">
                <button
                  v-for="fmt in ['JSON', 'Text', 'HEX']"
                  :class="{ chosen: draft.format === fmt }"
                  @click="draft.format = fmt"
                >
                  {{ fmt }}
                </button>
              </div>
              <span class="spacer" /><button
                v-if="draft.format === 'JSON'"
                @click="prettify"
              >
                <Braces />{{ t("格式化") }}
              </button>
            </div>
            <textarea
              spellcheck="false"
              v-model="draft.body"
              :aria-label="t('消息内容')"
              @keydown.ctrl.enter="send(draft)"
              :placeholder="
                draft.format === 'JSON'
                  ? '{\n  &quot;status&quot;: &quot;online&quot;\n}'
                  : draft.format === 'HEX'
                    ? '01 02 FF'
                    : t('输入消息内容')
              "
            ></textarea>
          </div>
          <div class="row actions">
            <small class="truncate"
              >{{ t("目标") }} ·
              {{
                current.name === "本地服务器" ? t("本地服务器") : current.name
              }}</small
            ><span class="spacer" />
            <button class="outline" @click="open('定时发送')">
              <Clock3 />{{ t("定时发送") }}
            </button>
            <button class="primary" title="Ctrl + Enter" @click="send(draft)">
              <Send />{{ t("发送") }}
            </button>
          </div>
        </section>
      </div>
    </main>
    <div v-if="panel" class="veil" @click.self="open()">
      <section class="drawer" role="dialog" :aria-label="t(panel)">
        <header>
          <h2>{{ t(panel) }}</h2>
          <span class="spacer" /><button
            class="icon"
            :aria-label="t('关闭')"
            @click="open()"
          >
            <X />
          </button>
        </header>
        <div class="fields">
          <template v-if="panel === '新建连接' || panel === '编辑连接'">
            <label
              >{{ t("连接名称")
              }}<input
                v-model.trim="form.name"
                :placeholder="t('例如 测试服务器')"
            /></label>
            <div class="pair">
              <label
                >{{ t("传输协议")
                }}<select
                  v-model="form.protocol"
                  @change="
                    form.port = (
                      { tcp: 1883, tls: 8883, ws: 8083, wss: 8084 } as Record<
                        string,
                        number
                      >
                    )[form.protocol]
                  "
                >
                  <option v-for="t in ['tcp', 'tls', 'ws', 'wss']" :value="t">
                    {{ t.toUpperCase() }}
                  </option>
                </select></label
              >
              <label
                >{{ t("MQTT 版本")
                }}<select v-model="form.version">
                  <option>3.1.1</option>
                  <option>5.0</option>
                </select></label
              >
            </div>
            <div class="pair host">
              <label
                >{{ t("主机")
                }}<input
                  v-model.trim="form.host"
                  placeholder="localhost" /></label
              ><label
                >{{ t("端口") }}<input type="number" v-model.number="form.port"
              /></label>
            </div>
            <label v-if="form.protocol.startsWith('ws')"
              >{{ t("WebSocket 路径") }}<input v-model="form.path"
            /></label>
            <label
              >{{ t("客户端 ID") }}<input v-model.trim="form.client" /></label
            ><label>{{ t("用户名") }}<input v-model="form.user" /></label>
            <label
              >{{ t("密码（仅本次运行有效）")
              }}<input
                type="password"
                autocomplete="off"
                v-model="form.password"
            /></label>
            <div class="row">
              <button
                class="danger"
                v-if="panel === '编辑连接'"
                @click="removeProfile"
              >
                <Trash2 />{{ t("删除") }}</button
              ><span class="spacer" /><button
                class="primary"
                @click="saveProfile"
              >
                {{ t("保存连接") }}
              </button>
            </div>
          </template>
          <template v-else-if="panel === '添加订阅'">
            <label
              >{{ t("主题过滤器")
              }}<input
                v-model="sub"
                placeholder="device/+/status"
                @keydown.enter="subscribe()"
            /></label>
            <label
              >QoS<select v-model="sq">
                <option v-for="q in [0, 1, 2]" :value="q">{{ q }}</option>
              </select></label
            >
            <button class="primary" @click="subscribe()">
              {{ t("订阅到") }}
              {{
                current.name === "本地服务器" ? t("本地服务器") : current.name
              }}
            </button></template
          >
          <template v-else-if="panel === '编辑常用消息'">
            <label>{{ t("名称") }}<input v-model="item.name" /></label
            ><label
              >{{ t("消息库")
              }}<select v-model="item.target">
                <option :value="selected">
                  {{
                    current.name === "本地服务器"
                      ? t("本地服务器")
                      : current.name
                  }}
                </option>
                <option value="">{{ t("全局") }}</option>
              </select></label
            >
            <label>{{ t("分组") }}<input v-model="item.group" /></label
            ><label>Topic<input v-model="item.topic" /></label>
            <div class="pair">
              <label
                >{{ t("格式")
                }}<select v-model="item.format">
                  <option>JSON</option>
                  <option>Text</option>
                  <option>HEX</option>
                </select></label
              >
              <label
                >QoS<select v-model="item.qos">
                  <option v-for="q in [0, 1, 2]" :value="q">{{ q }}</option>
                </select></label
              >
            </div>
            <label class="check"
              ><input type="checkbox" v-model="item.retain" />Retain</label
            >
            <label
              >{{ t("内容") }}<textarea v-model="item.body"></textarea></label
            ><label>{{ t("备注") }}<input v-model="item.note" /></label>
            <button class="primary" @click="saveEntry">
              {{ t("保存消息") }}
            </button></template
          >
          <template v-else-if="panel === '消息库' || panel === '历史记录'">
            <div class="row">
              <button class="outline" @click="file?.click()">
                <Upload />{{ t("导入") }}</button
              ><button
                class="outline"
                @click="
                  download(
                    panel,
                    panel === '消息库'
                      ? entries
                      : logs.filter((p) => p.id === selected),
                  )
                "
              >
                <Download />{{ t("导出") }}
              </button>
              <button v-if="panel === '消息库'" @click="sort = !sort">
                <ArrowDownUp />{{ sort ? t("按分组") : t("最近保存") }}
              </button>
            </div>
            <template v-if="panel === '消息库'">
              <select v-model="scope">
                <option value="local">
                  {{ t("独立库") }} ·
                  {{
                    current.name === "本地服务器"
                      ? t("本地服务器")
                      : current.name
                  }}
                </option>
                <option value="global">{{ t("全局消息库") }}</option>
              </select>
              <input
                v-model="term"
                :placeholder="t('搜索名称、主题、分组或备注')"
              />
              <div class="row">
                <b
                  >{{ t("发送目标") }} ·
                  {{
                    current.name === "本地服务器"
                      ? t("本地服务器")
                      : current.name
                  }}</b
                ><span class="spacer" /><button
                  class="outline"
                  @click="createEntry"
                >
                  <Plus />{{ t("新建消息") }}
                </button>
              </div>
              <p v-if="!entries.length">
                {{ t("暂无匹配消息。可在发布区填写内容后点击「存为常用」。") }}
              </p>
              <article v-for="l in entries" :key="l.id">
                <b>{{ l.group ? l.group + " / " : "" }}{{ l.name }}</b
                ><code>{{ l.topic }}</code
                ><small>{{ l.note }}</small>
                <pre>{{ l.body }}</pre>
                <div class="row">
                  <button
                    class="icon"
                    :title="t('编辑消息')"
                    @click="saveAs(l)"
                  >
                    <Pencil /></button
                  ><button
                    class="icon"
                    :title="t('删除消息')"
                    @click="deleteEntry(l.id)"
                  >
                    <Trash2 /></button
                  ><span class="spacer" /><button @click="fill(l)">
                    {{ t("填入") }}</button
                  ><button class="primary" @click="send(l)">
                    {{ t("发送") }}
                  </button>
                </div>
              </article>
            </template>
            <template v-else
              ><b
                >{{
                  current.name === "本地服务器" ? t("本地服务器") : current.name
                }}
                · {{ t("本地最近 1,000 条（所有连接合计）") }}</b
              >
              <article v-for="p in history.slice(0, historyLimit)">
                <small
                  >{{ new Date(p.time).toLocaleString() }} · {{ t(p.dir) }} ×{{
                    p.count ?? 1
                  }}</small
                ><code>{{ p.msg.topic }}</code>
                <pre>{{ p.msg.body.slice(0, 512) }}</pre>
                <button @click="fill(p.msg)">{{ t("填入发布区") }}</button>
              </article>
              <button
                v-if="history.length > historyLimit"
                @click="historyLimit += 50"
              >
                {{ t("加载更多") }}
              </button></template
            >
          </template>
          <template v-else-if="panel === '定时发送'">
            <b
              >{{
                current.name === "本地服务器" ? t("本地服务器") : current.name
              }}
              · {{ draft.topic || t("尚未填写主题") }}</b
            >
            <pre>{{ draft.body }}</pre>
            <select v-model="mode">
              <option value="循环发送">{{ t("循环发送") }}</option>
              <option value="指定时间">{{ t("指定时间") }}</option>
            </select>
            <label v-if="mode === '指定时间'"
              >{{ t("本地时间")
              }}<input type="datetime-local" step="1" v-model="at"
            /></label>
            <template v-else
              ><label
                >{{ t("间隔（毫秒）")
                }}<input type="number" min="1" v-model.number="interval"
              /></label>
              <label
                >{{ t("发送次数（0 为不限）")
                }}<input type="number" min="0" v-model.number="limit" /></label
            ></template>
            <p>
              {{
                t("断线或休眠后暂停，需要手动恢复。关闭窗口后仍在托盘运行。")
              }}
            </p>
            <button class="primary" @click="schedule">
              {{ t("启动任务") }}</button><button @click="open('定时任务')">
              {{ t("查看全部任务") }}
            </button>
          </template>
          <template v-else-if="panel === '定时任务'">
            <small v-if="jobs.length">{{ t("提交数不代表设备已收到") }}</small>
            <p v-if="!jobs.length">
              {{ t("暂无任务。在发布区填写主题和内容后，选择「定时发送」。") }}
            </p>
            <article v-for="j in jobs" :key="j.id">
              <b>{{ nameOf(j.target) }} · {{ j.message.topic }}</b
              ><small
                >{{
                  j.interval
                    ? j.interval + " ms"
                    : new Date(j.at).toLocaleString()
                }}
                · {{ t("已提交") }} {{ j.sent }} / {{ j.limit || "∞" }}</small
              >
              <div class="metrics">
                <small
                  >{{ t("提交失败") }} <b>{{ j.failures || 0 }}</b></small
                ><small
                  >{{ t("累计数据") }}
                  <b>{{ (j.bytes_sent || 0).toLocaleString() }} B</b></small
                >
                <small
                  >{{ t("上次提交") }}
                  <b>{{ j.last_sent ? stamp(j.last_sent) : "—" }}</b></small
                ><small
                  >{{ t("下次提交") }}
                  <b>{{ !j.reason && j.next ? stamp(j.next) : "—" }}</b></small
                >
              </div>
              <progress
                v-if="j.limit"
                :value="j.sent"
                :max="j.limit"
              ></progress>
              <pre>{{ j.message.body.slice(0, 512) }}</pre>
              <div class="row">
                <span>{{ t(j.reason || "运行中") }}</span><span
                  class="spacer"
                /><button
                  class="outline"
                  v-if="j.reason !== '已完成'"
                  @click="act(j.reason ? 'resume' : 'pause', j)"
                >
                  {{ j.reason ? t("恢复") : t("暂停") }}</button
                ><button
                  class="icon"
                  :title="t('移除任务')"
                  @click="act('remove', j)"
                >
                  <Trash2 />
                </button>
              </div></article
          ></template>
          <template v-else-if="detail"
            ><b>{{ detail.msg.topic }}</b
            ><small
              >{{ new Date(detail.time).toLocaleString() }} ·
              {{ t(detail.dir) }} ×{{ detail.count ?? 1 }} · QoS
              {{ detail.msg.qos }} · Retain {{ detail.msg.retain }} ·
              {{ detail.msg.format }}</small
            >
            <small v-if="detail.first"
              >{{ t("首次") }}
              {{ new Date(detail.first).toLocaleString() }}</small
            >
            <pre>{{ detail.msg.body }}</pre>
            <button class="primary" @click="fill(detail.msg)">
              {{ t("填入发布区") }}
            </button></template
          >
        </div>
      </section>
    </div>
    <div v-if="notice" class="toast" role="status">{{ notice }}</div>
  </div>
</template>
