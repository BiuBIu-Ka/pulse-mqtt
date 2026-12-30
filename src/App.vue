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

import {
  shallowRef,
  ref,
  computed,
  watch,
  onMounted,
  onUnmounted,
  nextTick,
} from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Plus,
  Plug,
  Trash2,
  BookMarked,
  Timer,
  X,
  Pencil,
  Download,
  Upload,
  PanelLeft,
  Unplug,
  SlidersHorizontal,
  History,
  Clock3,
  Copy,
  ArrowDownUp,
  ArrowLeft,
  PanelBottomClose,
  ChevronDown,
  Laptop,
  Server,
  Cloud,
  Ellipsis,
  Hash,
  Languages as LanguagesIcon,
  Settings,
  Info,
  Sun,
  Moon,
  Monitor,
} from "lucide-vue-next";
import MessageFeed from "./MessageFeed.vue";
import AboutPanel from "./AboutPanel.vue";
import WindowControls from "./WindowControls.vue";
import PublishComposer from "./PublishComposer.vue";
import TrafficChart from "./TrafficChart.vue";
import { theme, themes, detailed } from "./preferences";
import { useTraffic, type Delta } from "./traffic";
import {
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
  sidebar = ref(false);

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
  historyLimit = ref(50);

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
      traffic: Delta[];
    }>("drain");
    record(batch.traffic ?? []);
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
async function copyPayload(body: string) {
  try {
    await navigator.clipboard.writeText(body);
    toast("已复制消息内容");
  } catch {
    toast("无法访问剪贴板");
  }
}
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
const desktop = isTauri();
const controls = ref<InstanceType<typeof WindowControls>>();
const fullscreen = ref(false);
const dragRegion = computed(() =>
  desktop && !fullscreen.value ? "deep" : undefined,
);
const activeSession = computed(
  () => !!running.value || Object.keys(state.value).length > 0,
);
onMounted(async () => {
  if (!isTauri()) return;
  await listen<{ id: string; online: boolean; error: string }>(
    "status",
    ({ payload: p }) => {
      if (state.value[p.id]) {
        setConnected(p.id, p.online);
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
      setConnected(id, false);
      delete state.value[id];
      delete errors.value[id];
    } else {
      state.value[id] = "连接中";
      await call("connect", { profile: p });
    }
  } catch (e) {
    setConnected(id, false);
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
    await nextTick();
    const list = subscriptionList.value;
    if (list && !remove && selected.value === p.id)
      list.scrollTop = list.scrollHeight;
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
function saveAs(l?: Entry) {
  try {
    item.value = l
      ? clone(l)
      : {
          ...clean(draft.value),
          name: draft.value.label ?? "",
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
    if ("name" in m && typeof m.name === "string") draft.value.label = m.name;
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
        timed: (x.dir === "发" && x.timed === true) || undefined,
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
    feed.value?.resume();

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
const {
  history: samples,
  elapsed,
  setConnected,
  record,
} = useTraffic(selected);
const themesByName = {
  light: "浅色",
  dark: "深色",
  system: "跟随系统",
} as const;
const themeIcons = { light: Sun, dark: Moon, system: Monitor };
const displayName = (p: Profile) =>
  p.name === "本地服务器" ? t("本地服务器") : p.name;
const collapsed = ref(false),
  expanded = ref(false),
  mobile = window.matchMedia("(max-width: 839px)");
const narrow = ref(mobile.matches);
const drawer = ref<HTMLElement>();
const menu = ref<HTMLElement>();
const profileList = ref<HTMLElement>();
const subscriptionList = ref<HTMLElement>();
function revealConnection() {
  const list = profileList.value;
  const row = list?.querySelector<HTMLElement>(".profile.active");
  if (!list || !row || !list.clientHeight) return;
  const top = row.offsetTop - list.scrollTop;
  if (top < 0) list.scrollTop = row.offsetTop;
  else if (top + row.offsetHeight > list.clientHeight)
    list.scrollTop += top + row.offsetHeight - list.clientHeight;
}
watch([selected, sidebar, collapsed, narrow], revealConnection, {
  flush: "post",
});
watch(selected, () => {
  if (subscriptionList.value) subscriptionList.value.scrollTop = 0;
});
let returnTo: HTMLElement | null = null;
function trackWidth() {
  narrow.value = mobile.matches;
  sidebar.value = false;
}
onMounted(() => {
  mobile.addEventListener("change", trackWidth);
});
onUnmounted(() => mobile.removeEventListener("change", trackWidth));
function focusDialog() {
  const node = panel.value ? drawer.value : sidebar.value ? menu.value : null;
  if (node) node.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  else returnTo?.focus({ preventScroll: true });
}
watch([panel, sidebar], ([show, side], [was, wasSide]) => {
  if (!was && !wasSide && (show || side))
    returnTo = document.activeElement as HTMLElement;
  nextTick(focusDialog);
});
function escape(event: KeyboardEvent) {
  if (panel.value || sidebar.value) open();
  else if (expanded.value) expanded.value = false;
  else return;
  event.preventDefault();
}
function inspect(p: Profile) {
  if (!state.value[p.id]) return edit(p);
  choose(p.id);
  open("连接信息");
}
const workspace = ref<HTMLElement>();
const feed = ref<InstanceType<typeof MessageFeed>>();
const editorHeight = ref<number>();
const minEditor = 60;
const maxEditor = ref(600);
let drag: { top: number; height: number } | null = null;
function measure() {
  const pane = workspace.value;
  if (!pane || expanded.value) return 0;
  const height =
    pane.querySelector(".composer .editor")?.getBoundingClientRect().height ??
    0;
  const available =
    pane.querySelector(".feed")?.getBoundingClientRect().height ?? 0;
  maxEditor.value = Math.max(minEditor, Math.floor(height + available - 160));
  return height;
}
function resizeEditor(px: number) {
  editorHeight.value = Math.min(
    maxEditor.value,
    Math.max(minEditor, Math.round(px)),
  );
}
function startResize(event: PointerEvent) {
  if (event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag = { top: event.clientY, height: measure() };
}
function adjust(delta: number) {
  resizeEditor(measure() + delta);
}
function fitEditor() {
  if (!expanded.value && editorHeight.value != null) {
    measure();
    resizeEditor(editorHeight.value);
  }
}
onMounted(() => window.addEventListener("resize", fitEditor));
onUnmounted(() => window.removeEventListener("resize", fitEditor));
watch(expanded, () => nextTick(fitEditor));
</script>
<template>
  <div
    class="shell"
    :class="{ collapsed: collapsed && !narrow, framed: desktop }"
    @keydown.esc="escape"
  >
    <WindowControls
      v-if="desktop"
      ref="controls"
      v-model:fullscreen="fullscreen"
      :active-session="activeSession"
      @persist="persist"
      @notice="toast"
    />
    <input ref="file" type="file" hidden accept=".json" @change="importData" />
    <div v-if="sidebar" class="veil" @click="sidebar = false"></div>
    <aside ref="menu" :inert="!!panel" :class="{ shown: sidebar }">
      <header :data-tauri-drag-region="dragRegion">
        <h2 v-if="desktop" class="rail-title">{{ t("连接管理") }}</h2>
        <img src="../logo.svg" alt="" draggable="false" /><strong
          >Pulse <b>MQTT</b></strong
        ><span class="spacer" />
        <button
          class="icon"
          :title="t('关闭侧栏')"
          @click="narrow ? (sidebar = false) : (collapsed = true)"
        >
          <X v-if="narrow" /><PanelLeft v-else />
        </button>
      </header>
      <div class="rail-body">
        <section class="connections">
          <div class="row caption">
            {{ t("连接")
            }}<small v-if="profiles.length > 1">{{ profiles.length }}</small
            ><span class="spacer" /><button
              class="icon"
              :title="t('新建连接')"
              @click="edit()"
            >
              <Plus />
            </button>
          </div>
          <div
            class="profiles-list"
            ref="profileList"
            role="group"
            :aria-label="t('连接管理')"
          >
            <div
              v-for="p in profiles"
              :key="p.id"
              class="profile"
              :class="{ active: p.id === selected }"
            >
              <button
                class="pick"
                :aria-pressed="p.id === selected"
                :title="displayName(p) + ' · ' + p.host + ':' + p.port"
                @click="choose(p.id)"
              >
                <span class="host-icon"
                  ><Laptop
                    v-if="
                      ['localhost', '127.0.0.1', '::1'].includes(p.host)
                    " /><Server
                    v-else-if="['tls', 'wss'].includes(p.protocol)" /><Cloud
                    v-else /><i v-if="state[p.id] === '已连接'" class="on"
                /></span>
                <span class="truncate"
                  >{{ displayName(p)
                  }}<small class="truncate"
                    >{{ p.host }}:{{ p.port }}</small
                  ></span
                >
              </button>
              <button
                class="icon more"
                :title="t(state[p.id] ? '连接信息' : '编辑连接')"
                @click="inspect(p)"
              >
                <Ellipsis />
              </button>
            </div>
          </div>
          <div class="row caption">
            {{ t("订阅主题")
            }}<small v-if="current.subs.length">{{ current.subs.length }}</small
            ><span class="spacer" /><button
              class="icon"
              :title="t('添加订阅')"
              @click="open('添加订阅')"
            >
              <Plus />
            </button>
          </div>
          <div
            class="subscription-list"
            ref="subscriptionList"
            role="group"
            :aria-label="t('订阅主题')"
          >
            <div
              v-for="s in current.subs"
              :key="s.topic"
              class="row subscription"
            >
              <Hash /><code
                class="truncate"
                :title="s.topic + ' · QoS ' + s.qos"
                >{{ s.topic }}</code
              >
              <button
                class="icon"
                :title="t('取消订阅') + ' · QoS ' + s.qos"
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
          </div>
        </section>
        <nav>
          <div class="shortcuts">
            <button @click="open('消息库')">
              <BookMarked />{{ t("常用消息") }}
            </button>
            <button @click="open('定时任务')">
              <Timer />{{ t("定时任务") }}<span class="spacer" /><small
                v-if="running"
                >{{ running }}</small
              >
            </button>
            <button @click="open('历史记录')">
              <History />{{ t("历史记录") }}
            </button>
          </div>
          <TrafficChart :samples="samples" />
          <footer class="row">
            <div class="row theme-switch" role="group" :aria-label="t('外观')">
              <button
                v-for="value in themes"
                :key="value"
                :data-mode="value"
                :title="t(themesByName[value])"
                :aria-pressed="theme === value"
                @click="theme = value"
              >
                <component :is="themeIcons[value]" />
              </button>
            </div>
            <label class="language" :title="t('语言')"
              ><LanguagesIcon /><select aria-label="Language" v-model="lang">
                <option v-for="(l, i) in languages" :key="l" :value="i">
                  {{ l }}
                </option>
              </select></label
            >
            <button
              class="icon about-button"
              :title="t('关于 Pulse MQTT')"
              :aria-label="t('关于 Pulse MQTT')"
              @click="open('关于 Pulse MQTT')"
            >
              <Info />
            </button>
            <button class="icon" :title="t('设置')" @click="open('设置')">
              <Settings />
            </button>
          </footer>
        </nav>
      </div>
    </aside>
    <main :inert="!!panel || sidebar">
      <header :data-tauri-drag-region="dragRegion">
        <button
          v-if="narrow || collapsed"
          class="mobile icon"
          :aria-label="t('连接管理')"
          @click="narrow ? (sidebar = true) : (collapsed = false)"
        >
          <PanelLeft />
        </button>
        <h1 class="row broker">
          <span class="truncate">{{
            displayName(current)
          }}</span><ChevronDown />
          <select
            :value="selected"
            :aria-label="t('切换连接')"
            @change="choose(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="p in profiles" :key="p.id" :value="p.id">
              {{ displayName(p) }}
            </option>
          </select>
        </h1>
        <span class="badge" :class="{ connected: online }"
          ><i :class="{ on: online }" />{{
            t(state[selected] || "未连接")
          }}</span
        >
        <small class="desktop protocol"
          >MQTT {{ current.version }}　·　{{
            current.protocol.toUpperCase()
          }}</small
        ><span class="spacer window-drag-space" />
        <small v-if="online" class="row desktop duration" :title="t('连接时长')"
          ><Clock3 />{{ elapsed }}</small
        >
        <button
          class="icon preferences"
          :title="t(state[selected] ? '连接信息' : '编辑连接')"
          @click="inspect(current)"
        >
          <SlidersHorizontal />
        </button>
        <button
          class="toggle"
          :aria-label="t(state[selected] ? '断开' : '连接')"
          :class="state[selected] ? 'outline' : 'primary'"
          @click="toggle"
        >
          <Unplug v-if="state[selected]" /><Plug v-else />{{
            t(state[selected] ? "断开连接" : "连接")
          }}
        </button>
      </header>
      <div class="error" v-if="errors[selected]">
        {{ errors[selected] }} · {{ t("4 秒后重试") }}
      </div>
      <div
        ref="workspace"
        class="workspace"
        :style="{
          '--editor-height':
            editorHeight == null ? undefined : editorHeight + 'px',
        }"
      >
        <MessageFeed
          ref="feed"
          v-show="!expanded"
          :logs="logs"
          :selected="selected"
          :online="online"
          :connecting="!!state[selected]"
          :skipped="skipped"
          @clear="clearHistory"
          @configure="edit(current)"
          @subscribe="open('添加订阅')"
          @detail="
            (p) => {
              detail = p;
              open('消息详情');
            }
          "
          @copy="copyPayload"
        />
        <div
          v-if="!expanded"
          class="split"
          role="separator"
          tabindex="0"
          aria-orientation="horizontal"
          :aria-label="t('调整发布区高度')"
          :aria-valuemin="minEditor"
          :aria-valuemax="maxEditor"
          :aria-valuenow="editorHeight ?? 142"
          @dblclick="editorHeight = undefined"
          @pointerdown="startResize"
          @pointermove="
            drag && resizeEditor(drag.height + drag.top - $event.clientY)
          "
          @lostpointercapture="drag = null"
          @keydown.up.prevent="adjust(16)"
          @keydown.down.prevent="adjust(-16)"
          @keydown.enter.prevent="editorHeight = undefined"
        ></div>
        <PublishComposer
          :profile="current"
          :target-name="displayName(current)"
          :expanded="expanded"
          @expand="expanded = !expanded"
          @send="send(draft)"
          @schedule="open('定时发送')"
          @save="saveAs()"
          @library="open('消息库')"
          @notice="toast"
        />
      </div>
    </main>
    <div v-if="panel" class="veil" @click.self="open()">
      <section
        ref="drawer"
        class="drawer"
        role="dialog"
        aria-modal="true"
        :aria-label="t(panel)"
      >
        <header :data-tauri-drag-region="dragRegion">
          <h2 class="truncate" :title="t(panel)">{{ t(panel) }}</h2>
          <span class="spacer" /><button
            class="icon"
            :aria-label="t('关闭')"
            @click="open()"
          >
            <ArrowLeft v-if="desktop" /><X v-else />
          </button>
        </header>
        <div class="fields">
          <AboutPanel v-if="panel === '关于 Pulse MQTT'" @notice="toast" />
          <template v-else-if="panel === '设置'">
            <label
              >{{ t("外观")
              }}<select v-model="theme">
                <option v-for="value in themes" :key="value" :value="value">
                  {{ t(themesByName[value]) }}
                </option>
              </select></label
            >
            <label
              >{{ t("消息布局")
              }}<select v-model="detailed">
                <option :value="false">{{ t("紧凑模式") }}</option>
                <option :value="true">{{ t("双行模式") }}</option>
              </select></label
            >
            <label
              >{{ t("语言")
              }}<select v-model="lang">
                <option v-for="(l, i) in languages" :key="l" :value="i">
                  {{ l }}
                </option>
              </select></label
            >
            <button
              v-if="desktop"
              class="outline tray-action"
              @click="controls?.hide()"
            >
              <PanelBottomClose />{{ t("隐藏到托盘") }}
              <span class="spacer" /><small>Ctrl + Shift + H</small>
            </button>
            <button class="outline" @click="open('关于 Pulse MQTT')">
              <Info />{{ t("关于 Pulse MQTT") }}
            </button>
          </template>
          <template v-else-if="panel === '连接信息'">
            <h3>{{ displayName(current) }}</h3>
            <code
              >{{ current.protocol.toUpperCase() }} · {{ current.host }}:{{
                current.port
              }}{{
                current.protocol.startsWith("ws") ? current.path : ""
              }}</code
            >
            <p>MQTT {{ current.version }}</p>
            <p>{{ t("客户端 ID") }} · {{ current.client }}</p>
            <small>{{ t("编辑连接（需先断开）") }}</small>
            <button v-if="state[selected]" class="outline" @click="toggle">
              <Unplug />{{ t("断开连接") }}
            </button>
            <button v-else class="primary" @click="edit(current)">
              {{ t("编辑连接") }}
            </button>
          </template>
          <template v-else-if="panel === '新建连接' || panel === '编辑连接'">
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
              {{ displayName(current) }}
            </button></template
          >
          <template v-else-if="panel === '编辑常用消息'">
            <label>{{ t("名称") }}<input v-model="item.name" /></label
            ><label
              >{{ t("消息库")
              }}<select v-model="item.target">
                <option :value="selected">
                  {{ displayName(current) }}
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
                  {{ displayName(current) }}
                </option>
                <option value="global">{{ t("全局消息库") }}</option>
              </select>
              <input
                v-model="term"
                :placeholder="t('搜索名称、主题、分组或备注')"
              />
              <div class="row">
                <b>{{ t("发送目标") }} · {{ displayName(current) }}</b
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
                >{{ displayName(current) }} ·
                {{ t("本地最近 1,000 条（所有连接合计）") }}</b
              >
              <article v-for="p in history.slice(0, historyLimit)">
                <small
                  >{{ new Date(p.time).toLocaleString() }} · {{ t(p.dir)
                  }}{{ p.timed ? " · " + t("定时") : "" }} ×{{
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
              >{{ displayName(current) }} ·
              {{ draft.topic || t("尚未填写主题") }}</b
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
              {{ t("断线或休眠后需手动恢复。隐藏到托盘后任务继续运行。") }}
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
              {{ detail.msg.format
              }}{{ detail.timed ? " · " + t("定时") : "" }}</small
            >
            <small v-if="detail.first"
              >{{ t("首次") }}
              {{ new Date(detail.first).toLocaleString() }}</small
            >
            <pre>{{ detail.msg.body }}</pre>
            <button class="outline" @click="copyPayload(detail.msg.body)">
              <Copy />{{ t("复制内容") }}
            </button>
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
