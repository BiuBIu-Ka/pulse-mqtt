<script setup lang="ts">
import {
  computed,
  ref,
  shallowRef,
  watch,
  onMounted,
  onUnmounted,
  nextTick,
} from "vue";
import {
  Search,
  Play,
  Pause,
  Trash2,
  Rows3,
  Rows2,
  X,
  Radio,
  SlidersHorizontal,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Timer,
  Copy,
  Ellipsis,
} from "lucide-vue-next";
import { lang, t } from "./i18n";
import { detailed } from "./preferences";
import JsonText from "./JsonText.vue";
import type { Packet } from "./model";

const props = defineProps<{
  logs: Packet[];
  selected: string;
  online: boolean;
  connecting: boolean;
  skipped: number;
}>();
const emit = defineEmits<{
  clear: [];
  configure: [];
  subscribe: [];
  detail: [packet: Packet];
  copy: [body: string];
}>();
const query = ref(""),
  direction = ref("全部"),
  paused = shallowRef<Packet[] | null>(null),
  shown = ref(80);
const stream = ref<HTMLDivElement>(),
  input = ref<HTMLInputElement>(),
  searching = ref(false);
const visible = computed(() => {
  const term = query.value.toLowerCase();
  return (paused.value ?? props.logs).filter(
    (p) =>
      p.id === props.selected &&
      (direction.value === "全部" || direction.value.includes(p.dir)) &&
      (!term ||
        p.msg.topic.toLowerCase().includes(term) ||
        p.msg.body.toLowerCase().includes(term)),
  );
});
const filtered = computed(() => !!query.value || direction.value !== "全部");
watch(
  () => props.selected,
  () => {
    paused.value = null;
    query.value = "";
    direction.value = "全部";
    searching.value = false;
  },
);
watch([() => props.selected, query, direction], () => {
  shown.value = 80;
  if (stream.value) stream.value.scrollTop = 0;
});
defineExpose({
  resume: () => {
    paused.value = null;
  },
});
watch(detailed, async () => {
  const container = stream.value;
  const before = container?.querySelector(".packet")?.clientHeight;
  if (!container || !before) return;
  const row = container.scrollTop / before;
  await nextTick();
  container.scrollTop =
    row * (container.querySelector(".packet")?.clientHeight ?? before);
});
const keys = new WeakMap<Packet, number>();
let seq = 0;
function packetKey(packet: Packet) {
  if (!keys.has(packet)) keys.set(packet, ++seq);
  return keys.get(packet)!;
}
function stamp(ms: number) {
  const date = new Date(ms);
  return (
    date.toTimeString().slice(0, 8) +
    "." +
    String(date.getMilliseconds()).padStart(3, "0")
  );
}
async function search() {
  searching.value = true;
  await nextTick();
  input.value?.focus();
}
function shortcut(event: KeyboardEvent) {
  if (
    event.key !== "/" ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    !stream.value?.offsetParent ||
    (event.target instanceof Element &&
      event.target.closest("input,textarea,select,[contenteditable]")) ||
    stream.value?.closest("[inert]")
  )
    return;
  event.preventDefault();
  search();
}
onMounted(() => window.addEventListener("keydown", shortcut));
onUnmounted(() => window.removeEventListener("keydown", shortcut));
function dismissSearch() {
  query.value = "";
  searching.value = false;
  input.value?.blur();
}
</script>
<template>
  <section
    class="feed"
    :class="{ 'detail-mode': detailed, translated: lang !== 0 }"
  >
    <div class="row toolbar" :class="{ searching: searching || !!query }">
      <h2>{{ t("消息记录") }}</h2>
      <small class="amount">{{ visible.length.toLocaleString() }}</small><span
        class="spacer"
      />
      <button class="icon find" :title="t('搜索主题或内容')" @click="search">
        <Search />
      </button>
      <div class="search">
        <Search /><input
          ref="input"
          type="text"
          v-model="query"
          :placeholder="t('搜索主题或内容')"
          :aria-label="t('搜索主题或内容')"
          @keydown.esc.stop="dismissSearch"
          @blur="searching = false"
        />
        <button
          class="icon"
          v-if="query"
          :title="t('清除搜索')"
          @click="dismissSearch"
        >
          <X /></button
        ><kbd v-else>/</kbd>
      </div>
      <div class="row filters" role="group" :aria-label="t('消息方向')">
        <button
          v-for="value in ['全部', '接收', '发送']"
          :key="value"
          :aria-label="t('消息方向') + ' · ' + t(value)"
          :aria-pressed="direction === value"
          @click="direction = value"
        >
          {{ value === "发送" && lang !== 0 ? t("已发消息") : t(value) }}
        </button>
      </div>
      <div class="row tools">
        <button
          class="icon density"
          :title="t(detailed ? '切换紧凑模式' : '切换双行模式')"
          :aria-label="t(detailed ? '切换紧凑模式' : '切换双行模式')"
          @click="detailed = !detailed"
        >
          <Rows2 v-if="detailed" /><Rows3 v-else />
        </button>
        <button
          class="icon pause"
          :title="t(paused ? '恢复滚动' : '暂停滚动')"
          :aria-pressed="!!paused"
          @click="paused = paused ? null : logs.slice()"
        >
          <Play v-if="paused" /><Pause v-else />
        </button>
        <button
          class="icon clear"
          :title="t('清空记录')"
          @mousedown.prevent
          @click="emit('clear')"
        >
          <Trash2 />
        </button>
      </div>
    </div>
    <div v-if="paused" class="error">
      {{ t("已暂停刷新，后台仍在记录消息") }}
    </div>
    <small v-if="skipped" class="error"
      >{{ t("显示队列超限，已跳过") }} {{ skipped }}</small
    >
    <div ref="stream" class="stream">
      <div v-if="!visible.length" class="empty">
        <div class="signal"><Radio /></div>
        <h3>
          {{
            t(filtered ? "没有匹配的消息" : online ? "等待消息" : "尚无消息")
          }}
        </h3>
        <p>
          {{
            t(
              filtered
                ? "试试其他关键词"
                : online
                  ? "订阅主题或发送第一条消息"
                  : "连接服务器后，在这里查看收发记录",
            )
          }}
        </p>
        <button
          class="outline"
          v-if="!filtered"
          @click="online ? emit('subscribe') : emit('configure')"
          :disabled="!online && connecting"
        >
          <Plus v-if="online" /><SlidersHorizontal v-else />{{
            t(online ? "添加订阅" : "配置连接")
          }}
        </button>
      </div>
      <div
        class="record"
        v-for="p in visible.slice(0, shown)"
        :key="packetKey(p)"
        v-memo="[p, lang]"
      >
        <button class="packet" @click="emit('detail', p)">
          <span
            :class="p.dir === '收' ? 'in' : 'out'"
            class="dir"
            :title="t(p.dir)"
            ><ArrowDownLeft v-if="p.dir === '收'" /><ArrowUpRight
              v-else
            /><span>{{ t(p.dir) }}</span></span
          >
          <span class="content">
            <span class="meta">
              <code class="subject truncate" :title="p.msg.topic">{{
                p.msg.topic
              }}</code>
              <small class="qos">QoS {{ p.msg.qos }}</small>
              <span v-if="(p.count ?? 1) > 1" class="repeat"
                >×{{ p.count }}</span
              >
              <small v-if="p.timed" class="timed"
                ><Timer />{{ t("定时") }}</small
              >
              <span class="spacer"></span><time>{{ stamp(p.time) }}</time>
            </span>
            <code class="payload truncate"
              ><JsonText
                v-if="p.msg.format === 'JSON'"
                :text="p.msg.body.slice(0, 320)"
              /><template v-else>{{ p.msg.body.slice(0, 320) }}</template
              >{{ p.msg.body.length > 320 ? "…" : "" }}</code
            >
          </span>
        </button>
        <div class="row quick">
          <button
            class="icon"
            :title="t('复制内容')"
            @click="emit('copy', p.msg.body)"
          >
            <Copy />
          </button>
          <button
            class="icon"
            :title="t('消息详情')"
            @click="emit('detail', p)"
          >
            <Ellipsis />
          </button>
        </div>
      </div>
      <button v-if="visible.length > shown" @click="shown += 80">
        {{ t("加载更多") }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.feed {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.toolbar {
  height: var(--toolbar);
  flex: none;
  gap: var(--round);
}
h2 {
  font-size: var(--heading);
  letter-spacing: -0.02em;
  white-space: nowrap;
}
.amount {
  padding: var(--focus) var(--s2);
  font-size: var(--body);
  font-weight: 500;
  border-radius: var(--r);
  background: var(--canvas);
}
.search,
.filters {
  border-radius: var(--round);
  background: var(--canvas);
  color: var(--muted);
  height: var(--unit);
  display: flex;
  align-items: center;
}
.search {
  width: var(--search-width);
  padding: 0 var(--s2) 0 var(--s3);
  gap: var(--s2);
  min-width: 0;
}
.search input {
  border: 0;
  background: transparent;
  outline: none;
  color: var(--ink);
  padding: 0;
  flex: 1;
}
.search:focus-within {
  outline: var(--focus) solid var(--blue);
}
.search .icon {
  width: var(--s5);
  height: var(--s5);
}
kbd {
  border: var(--line) solid var(--stroke);
  border-radius: var(--s1);
  font-size: var(--tiny);
  width: var(--s4);
  text-align: center;
}
.filters {
  gap: 0;
  padding: calc(var(--s1) - var(--line));
}
.filters button {
  height: 100%;
  padding: 0 var(--s3);
  border: 0;
}
.filters [aria-pressed="true"] {
  color: var(--ink);
  background: var(--on-icon);
  box-shadow: var(--btn);
}
.tools {
  gap: var(--s1);
  margin-left: var(--s2);
  padding-left: var(--s3);
  position: relative;
}
.tools::before {
  content: "";
  height: 50%;
  position: absolute;
  left: 0;
  border-left: var(--line) solid var(--stroke);
}
.tools button:last-child {
  margin-right: calc(-1 * var(--s1));
}
.pause[aria-pressed="true"],
.feed:not(.detail-mode) .density {
  color: var(--blue);
}
.clear:hover {
  color: var(--red);
  background: var(--warn);
}
.find {
  display: none;
}
.stream {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  margin: 0 calc(-1 * var(--s4));
  padding: 0 var(--s4);
  overflow-anchor: none;
}
.record {
  position: relative;
}
.packet {
  height: var(--compact-row);
  position: relative;
  width: 100%;
  padding: 0;
  border: 0;
  gap: var(--s4);
  color: var(--ink);
  font-weight: 400;
  text-align: left;
}
.packet:hover:not(:disabled) {
  background: transparent;
}
.packet:focus-visible {
  outline-offset: calc(-1 * var(--focus));
}
.record:not(:last-of-type):after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  height: var(--line);
  background: var(--sep);
}
.record:is(:hover, :focus-within)::before {
  content: "";
  position: absolute;
  inset: 0 calc(-1 * var(--label));
  background: var(--hover);
  border-radius: var(--round);
}
.record:is(:hover, :focus-within)::after,
.record:has(+ :is(:hover, :focus-within))::after {
  display: none;
}

.dir,
.timed {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--s1);
  font-size: var(--tiny);
  font-weight: 500;
}
.dir {
  order: 1;
  background: var(--positive);
  color: var(--green);
  border-radius: var(--r);
  width: var(--dir);
  height: var(--s6);
  flex: none;
}
.out {
  background: var(--tint);
  color: var(--blue);
}
.dir svg {
  stroke-width: 2.2;
  width: var(--large);
  height: var(--large);
}
.content,
.meta {
  display: contents;
}
.subject {
  order: 2;
  flex: none;
  font-size: var(--label);
  font-weight: 500;
  width: clamp(var(--edit), 21%, var(--subject));
  letter-spacing: -0.015em;
}
.qos {
  order: 3;
  font-size: var(--body);
  flex: none;
  min-width: var(--touch);
}
.payload {
  --key: var(--code-key);
  order: 4;
  flex: 1;
  letter-spacing: 0;
  color: var(--text);
  min-width: 0;
}
.meta .spacer {
  display: none;
}
time {
  color: var(--hint);
  font: var(--body) var(--mono);
  flex: none;
  min-width: var(--time);
}
.repeat,
.timed {
  order: 5;
  flex: none;
}
.repeat {
  font-weight: 600;
  color: var(--blue);
  background: var(--tint);
  font-size: var(--tiny);
  border-radius: var(--r);
  padding: var(--line) var(--r);
  max-width: var(--time);
  overflow: hidden;
  text-overflow: ellipsis;
}
.timed svg {
  width: var(--body);
  height: var(--body);
}
.quick {
  display: none;
  position: absolute;
  bottom: var(--s2);
  right: calc(-1 * var(--s2));
  gap: 0;
  background: var(--hover);
}
.detail-mode .record:is(:hover, :focus-within) .quick {
  display: flex;
}
.detail-mode .record:is(:hover, :focus-within) .payload {
  padding-right: var(--bar);
}
.detail-mode .record::after {
  left: var(--s12);
}
.detail-mode .packet {
  height: var(--detail-row);
}
.detail-mode .dir {
  order: 0;
  height: var(--s8);
  width: var(--s8);
  border-radius: var(--round);
  margin-bottom: var(--s3);
}
.detail-mode .dir svg {
  width: var(--medium-icon);
  height: var(--medium-icon);
}
.detail-mode .dir span {
  display: none;
}
.detail-mode .content {
  display: block;
  flex: 1;
  min-width: 0;
}
.detail-mode .meta {
  display: flex;
  align-items: center;
  gap: var(--s3);
}
.detail-mode .meta > * {
  order: 0;
}
.detail-mode .meta .spacer {
  display: block;
}
.detail-mode .subject {
  width: auto;
  max-width: none;
  font-size: var(--large);
  font-weight: 600;
  flex: 0 1 auto;
}
.detail-mode .payload {
  display: block;
  margin-top: var(--s1);
  font-size: var(--label);
}
time {
  text-align: right;
}
.empty {
  min-height: 100%;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: var(--s2);
  padding: var(--s3);
  text-align: center;
}
.signal {
  display: grid;
  place-items: center;
  background: var(--tint);
  color: var(--blue);
  width: var(--s12);
  height: var(--s12);
  border-radius: 50%;
  margin-bottom: var(--s1);
}
.signal svg {
  width: var(--s6);
  height: var(--s6);
}
.empty button {
  margin-top: var(--s2);
}
@media (max-width: 1400px) {
  .packet {
    gap: var(--s3);
  }
  .subject {
    width: 21%;
    max-width: var(--subject-sm);
  }
}
@media (max-width: 1120px) {
  .packet {
    gap: var(--s2);
  }
  .tools {
    gap: 0;
    margin-left: 0;
    padding-left: var(--s2);
  }
  .filters button {
    padding: 0 var(--s2);
  }
  .dir {
    width: var(--touch);
  }
  .subject {
    font-size: var(--body);
    width: min(33%, var(--subject-sm));
  }
}
@media (max-width: 1050px) {
  .search {
    display: none;
  }
  .find {
    display: flex;
    background: var(--canvas);
  }
  .searching .find,
  .searching .spacer,
  .searching .amount {
    display: none;
  }
  .searching .search {
    display: flex;
    flex: 1;
  }
  .detail-mode .subject {
    font-size: var(--label);
  }
  .detail-mode .payload {
    font-size: var(--body);
  }
  .detail-mode .record::after {
    left: var(--touch);
  }
  .qos {
    font-size: var(--tiny);
    min-width: var(--unit);
  }
}
@media (max-width: 970px) {
  .toolbar.searching h2 {
    display: none;
  }
}
@media (max-width: 599px) {
  .toolbar {
    gap: var(--s1);
    height: var(--mobile-toolbar);
  }
  h2 {
    font-size: var(--large);
  }
  .tools {
    padding-left: 0;
  }
  .tools:before,
  .amount,
  .clear,
  .toolbar.searching .filters {
    display: none;
  }
  .filters button {
    padding-inline: var(--r);
    font-size: var(--tiny);
  }
  .find {
    background: none;
  }
  .toolbar > .icon,
  .tools .icon {
    width: var(--touch);
  }
  .toolbar.searching .clear {
    display: flex;
  }
  .toolbar.searching {
    flex-wrap: wrap;
    height: auto;
    padding-block: var(--s2);
  }
  .toolbar.searching .filters {
    display: flex;
    order: 1;
    flex-basis: 100%;
  }
  .toolbar.searching .filters button {
    flex: 1;
    height: var(--unit);
  }
  .stream {
    margin-inline: calc(-1 * var(--s2));
    padding-inline: var(--s2);
  }
  .record:is(:hover, :focus-within)::before {
    inset-inline: calc(-1 * var(--s2));
  }
  .packet,
  .detail-mode .packet {
    height: var(--phone-row);
    gap: var(--s2);
  }
  .dir,
  .detail-mode .dir {
    order: 0;
    width: var(--s6);
    height: var(--s6);
    border-radius: var(--r);
    margin-bottom: var(--s6);
  }
  .dir span,
  .qos,
  .detail-mode .record:is(:hover, :focus-within) .quick {
    display: none;
  }
  .content {
    display: block;
    flex: 1;
    min-width: 0;
  }
  .meta,
  .detail-mode .meta {
    display: flex;
    align-items: center;
    gap: var(--r);
  }
  .meta > * {
    order: 0;
  }
  .meta .spacer {
    display: block;
  }
  .meta .subject,
  .detail-mode .subject {
    width: auto;
    max-width: none;
    font-size: var(--body);
    font-weight: 600;
    flex: 0 1 auto;
  }
  .payload,
  .detail-mode .record:is(:hover, :focus-within) .payload {
    display: block;
    margin-top: var(--s1);
    padding: 0;
    font-size: var(--body);
  }
  .record:not(:last-of-type)::after {
    left: var(--s8);
  }
  .detail-mode .packet {
    height: var(--phone-detail);
  }
  .detail-mode .dir {
    margin-bottom: var(--touch);
  }
  .detail-mode .payload,
  .detail-mode .record:is(:hover, :focus-within) .payload {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow-wrap: anywhere;
  }
  .repeat {
    font-size: var(--tiny);
    padding-inline: var(--s1);
  }
  time {
    font-size: var(--tiny);
    min-width: 0;
  }
}
@media (max-width: 480px) {
  .translated .toolbar h2 {
    font-size: var(--body);
  }
  .translated .toolbar .filters button {
    padding-inline: var(--s1);
  }
}
@media (max-width: 425px) {
  .translated .toolbar h2 {
    display: none;
  }
  .translated .toolbar > .spacer {
    display: none;
  }
  .translated .toolbar {
    justify-content: space-between;
  }
}
@media (max-width: 370px) {
  .toolbar h2 {
    display: none;
  }
  .toolbar > .spacer {
    display: none;
  }
  .toolbar {
    justify-content: space-between;
  }
}
@media (max-height: 680px) {
  .signal {
    display: none;
  }
  .empty {
    padding: var(--s1);
    gap: var(--s1);
  }
}
</style>
