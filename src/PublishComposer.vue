<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import {
  AlignLeft,
  Bookmark,
  Braces,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CornerDownLeft,
  Crosshair,
  Maximize2,
  Minimize2,
  Plus,
  Send,
  X,
} from "lucide-vue-next";
import { fresh, type Msg, type Profile } from "./model";
import { lang, t } from "./i18n";
import JsonText from "./JsonText.vue";

const props = defineProps<{
  profile: Profile;
  targetName: string;
  expanded: boolean;
}>();
const emit = defineEmits<{
  expand: [];
  send: [];
  schedule: [];
  save: [];
  library: [];
  notice: [message: string];
}>();
const tabs = computed(() => [
  props.profile.draft,
  ...(props.profile.extras ?? []),
]);
const draft = computed(
  () => tabs.value[props.profile.tab ?? 0] ?? props.profile.draft,
);
const strip = ref<HTMLElement>();
const rail = ref<HTMLElement>();
const overflow = ref(false);
const canScrollLeft = ref(false);
const canScrollRight = ref(false);
const renaming = ref<Msg>();
const newName = ref("");

function checkEdges() {
  const list = strip.value!;
  canScrollLeft.value = list.scrollLeft > 1;
  canScrollRight.value =
    list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
}
function scrollDrafts(direction: number) {
  const list = strip.value!;
  const bounds = list.getBoundingClientRect();
  const items = Array.from(list.children);
  if (direction < 0) items.reverse();
  for (const item of items) {
    const tab = item.getBoundingClientRect();
    const gap =
      direction < 0 ? bounds.left - tab.left : tab.right - bounds.right;
    if (gap > 1) {
      list.scrollLeft += direction * Math.ceil(gap);
      return;
    }
  }
}
function wheelDrafts(event: WheelEvent) {
  if (!overflow.value || event.ctrlKey || event.deltaX || !event.deltaY) return;
  event.preventDefault();
  const list = strip.value!;
  list.scrollLeft +=
    event.deltaY *
    (event.deltaMode === 1
      ? list.clientHeight
      : event.deltaMode === 2
        ? list.clientWidth
        : 1);
}
function revealTab() {
  const list = strip.value;
  const item = list?.querySelector(".chosen");
  const area = rail.value;
  if (!list || !item || !area) return;
  // Compare against the room available *without* arrow buttons. Measuring the
  // smaller viewport alone would leave arrows stuck on after closing a tab.
  const free =
    area.clientWidth -
    area.lastElementChild!.getBoundingClientRect().width -
    parseFloat(getComputedStyle(area).columnGap);
  overflow.value = tabs.value.length > 1 && list.scrollWidth > free + 1;
  const tab = item.getBoundingClientRect(),
    bounds = list.getBoundingClientRect();
  if (tab.right > bounds.right)
    list.scrollLeft += Math.ceil(tab.right - bounds.right);
  else if (tab.left < bounds.left)
    list.scrollLeft -= Math.ceil(bounds.left - tab.left);
  checkEdges();
}
const stripResize = new ResizeObserver(revealTab);
onMounted(() => stripResize.observe(rail.value!));
onUnmounted(() => stripResize.disconnect());
watch(
  [
    tabs,
    draft,
    renaming,
    lang,
    overflow,
    () => draft.value.label || draft.value.topic,
  ],
  revealTab,
  {
    flush: "post",
  },
);
watch(draft, syncScroll, { flush: "post" });

function focusTab(index: number) {
  props.profile.tab = Math.min(tabs.value.length - 1, Math.max(index, 0));
  nextTick(() => {
    strip.value
      ?.querySelector<HTMLButtonElement>(".chosen .pick-draft")
      ?.focus({ preventScroll: true });
    revealTab();
  });
}
function addTab() {
  const profile = props.profile;
  (profile.extras ??= []).push(fresh());
  profile.tab = profile.extras.length;
}
function closeTab(i: number) {
  const profile = props.profile,
    m = tabs.value[i];
  if (!profile.extras?.length) return;
  if ((m.body || m.topic || m.label) && !confirm(t("关闭此草稿？"))) return;
  if (i === 0) profile.draft = profile.extras.shift()!;
  else profile.extras.splice(i - 1, 1);
  focusTab(i - 1);
}
async function rename(i: number) {
  props.profile.tab = i;
  renaming.value = tabs.value[i];
  newName.value = renaming.value.label ?? "";
  await nextTick();
  const field = strip.value?.querySelector("input");
  field?.focus();
  field?.select();
}
function finishRename(commit: boolean, restoreFocus = false) {
  if (!renaming.value) return;
  if (commit) renaming.value.label = newName.value.trim() || undefined;
  renaming.value = undefined;
  if (restoreFocus)
    nextTick(() =>
      strip.value
        ?.querySelector<HTMLButtonElement>("button[aria-pressed=true]")
        ?.focus(),
    );
}
function prettify() {
  try {
    draft.value.body = JSON.stringify(JSON.parse(draft.value.body), null, 2);
  } catch {
    emit("notice", "JSON 格式错误");
  }
}
const placeholder = computed(() =>
  draft.value.format === "JSON"
    ? '{\n  "status": "online"\n}'
    : draft.value.format === "HEX"
      ? "01 02 FF"
      : t("输入消息内容"),
);
const input = ref<HTMLTextAreaElement>();
const mirror = ref<HTMLElement>();
const gutter = ref<HTMLElement>();
const composing = ref(false);
// Keep the native input visible for IME composition and large payloads.
const highlight = computed(
  () =>
    draft.value.format === "JSON" &&
    draft.value.body.length > 0 &&
    draft.value.body.length <= 32768 &&
    !composing.value,
);
const numbers = computed(() => {
  const text = draft.value.body || placeholder.value;
  if (text.length > 65536) return "";
  const count = text.split("\n", 4097).length;
  if (count > 4096) return "";
  return Array.from({ length: count }, (_, n) => n + 1).join("\n");
});
// Scroll both presentation layers with the native textarea.
function syncScroll() {
  if (!input.value) return;
  const { scrollTop, scrollLeft } = input.value;
  if (mirror.value)
    mirror.value.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
  if (gutter.value)
    gutter.value.style.transform = `translateY(${-scrollTop}px)`;
}
watch(highlight, syncScroll, { flush: "post" });
function shortcut(event: KeyboardEvent) {
  if (event.isComposing || (!event.ctrlKey && !event.metaKey)) return;
  event.preventDefault();
  if (!event.repeat) emit("send");
}
</script>

<template>
  <section class="composer" :class="{ expanded }" :aria-label="t('发布消息')">
    <div class="row draftbar">
      <div ref="rail" class="row draft-rail" @wheel="wheelDrafts">
        <button
          v-if="overflow"
          class="icon draft-prev"
          :disabled="!canScrollLeft"
          :title="t('向左滚动草稿')"
          @click="scrollDrafts(-1)"
        >
          <ChevronLeft />
        </button>
        <div ref="strip" class="row drafts" @scroll="checkEdges">
          <div
            v-for="(m, i) in tabs"
            :key="i"
            class="row draft"
            :class="{ chosen: draft === m }"
          >
            <input
              v-if="renaming === m"
              v-model="newName"
              :aria-label="t('重命名草稿')"
              :placeholder="m.topic || t('草稿') + ' ' + (i + 1)"
              maxlength="80"
              @blur="finishRename(true)"
              @keydown.enter="!$event.isComposing && finishRename(true, true)"
              @keydown.esc.stop="finishRename(false, true)"
            />
            <button
              v-else
              class="pick-draft"
              :aria-pressed="draft === m"
              :title="
                [m.label, m.topic, t('双击或按 F2 重命名')]
                  .filter(Boolean)
                  .join('\n')
              "
              :tabindex="draft === m ? 0 : -1"
              @click="focusTab(i)"
              @dblclick="rename(i)"
              @keydown.f2.prevent="rename(i)"
              @keydown.left.prevent="focusTab(i - 1)"
              @keydown.right.prevent="focusTab(i + 1)"
              @keydown.home.prevent="focusTab(0)"
              @keydown.end.prevent="focusTab(tabs.length - 1)"
            >
              <Braces v-if="draft === m" />
              <span class="truncate">{{
                m.label || m.topic || t("草稿") + " " + (i + 1)
              }}</span>
            </button>
            <button
              v-if="tabs.length > 1 && draft === m && !renaming"
              class="close"
              :title="t('关闭草稿')"
              @click="closeTab(i)"
            >
              <X />
            </button>
          </div>
        </div>
        <button
          v-if="overflow"
          class="icon draft-next"
          :disabled="!canScrollRight"
          :title="t('向右滚动草稿')"
          @click="scrollDrafts(1)"
        >
          <ChevronRight />
        </button>
        <button class="icon" :title="t('新建草稿')" @click="addTab">
          <Plus />
        </button>
      </div>
      <button class="save" :title="t('存为常用')" @click="emit('save')">
        <Bookmark />{{ t("存为常用") }}
      </button>
      <button
        class="icon expand"
        :title="t(expanded ? '还原发布区' : '放大发布区')"
        @click="emit('expand')"
      >
        <Minimize2 v-if="expanded" /><Maximize2 v-else />
      </button>
    </div>
    <div class="publish-box">
      <div class="row topic">
        <div class="row topic-field">
          <label class="row"
            >Topic<input
              v-model="draft.topic"
              spellcheck="false"
              :placeholder="t('输入发布主题，例如 device/01/cmd')"
          /></label>
          <button class="icon" :title="t('常用消息')" @click="emit('library')">
            <ChevronDown />
          </button>
        </div>
        <label class="row picker qos">
          QoS <b>{{ draft.qos }}</b><ChevronDown />
          <select v-model="draft.qos" aria-label="QoS">
            <option v-for="q in [0, 1, 2]" :key="q" :value="q">{{ q }}</option>
          </select>
        </label>
        <label class="row retain">
          Retain<input v-model="draft.retain" type="checkbox" role="switch" />
        </label>
      </div>
      <div class="editor">
        <div v-if="numbers" class="lines" aria-hidden="true">
          <div ref="gutter">{{ numbers }}</div>
        </div>
        <div class="payload">
          <div v-if="highlight" ref="mirror" class="mirror" aria-hidden="true">
            <JsonText :text="draft.body" />
          </div>
          <textarea
            :key="profile.id + ':' + (profile.tab ?? 0)"
            ref="input"
            v-model="draft.body"
            wrap="off"
            spellcheck="false"
            autocomplete="off"
            :class="{ highlight }"
            :aria-label="t('消息内容')"
            :placeholder="placeholder"
            @scroll="syncScroll"
            @compositionstart="composing = true"
            @compositionend="composing = false"
            @keydown.enter="shortcut"
          ></textarea>
        </div>
      </div>
      <div class="row actions">
        <label class="row picker format">
          <Braces />{{ draft.format }}<ChevronDown />
          <select v-model="draft.format" :aria-label="t('格式')">
            <option v-for="f in ['JSON', 'Text', 'HEX']" :key="f">
              {{ f }}
            </option>
          </select>
        </label>
        <button
          v-if="draft.format === 'JSON'"
          class="prettify"
          :title="t('格式化')"
          @click="prettify"
        >
          <AlignLeft />{{ t("格式化") }}
        </button>
        <span class="spacer" />
        <span class="row target" :title="targetName">
          <Crosshair /><span class="truncate"
            >{{ t("发往") }}{{ targetName }}</span
          >
        </span>
        <button class="outline" @click="emit('schedule')">
          <Clock3 />{{ t("定时发送") }}
        </button>
        <button class="primary" title="Ctrl + Enter" @click="emit('send')">
          <Send />{{ t("发送")
          }}<span class="row shortcut" aria-hidden="true"
            >Ctrl <CornerDownLeft
          /></span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.composer {
  --draft-bar: 57px;
  --topic-bar: 52px;
  --editor-line: 23px;
  --editor-rows: 5;
  --draft-gap: var(--s2);
  --editor-pad-start: var(--body);
  --editor-pad-end: var(--label);
  --action-bar: 61px;
  --action-height: 37px;
  --editor-font: var(--label);
  --line-gutter: var(--s12);
  flex: none;
  min-width: 0;
  font-size: var(--body);
  color: var(--muted);
}
.composer,
.publish-box {
  display: flex;
  flex-direction: column;
}
.publish-box {
  background: var(--panel);
  border: var(--line) solid var(--stroke);
  border-radius: var(--outer);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.expanded,
.expanded .publish-box,
.expanded .editor {
  flex: 1;
  min-height: 0;
}
.draftbar,
.topic,
.actions {
  flex: none;
}
.draftbar {
  height: var(--draft-bar);
}
.draft-rail {
  flex: 1;
  min-width: 0;
  container-type: inline-size;
  gap: var(--draft-gap);
}
.drafts {
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  min-width: 0;
}
.drafts::-webkit-scrollbar {
  display: none;
}
.draft {
  flex: none;
  max-width: min(var(--wide), 100%);
  border-radius: var(--s2);
  gap: 0;
  font-size: var(--label);
}
.draft:not(:only-child) {
  max-width: min(var(--wide), 100cqi - 3 * (var(--unit) + var(--draft-gap)));
}
.draft:only-child {
  max-width: min(var(--wide), 100cqi - var(--unit) - var(--draft-gap));
}
.draft button,
.draft input {
  height: var(--s8);
  outline-offset: calc(-1 * var(--focus));
  border-radius: inherit;
  min-width: 0;
}
.pick-draft {
  flex: auto;
}
.draft.chosen {
  background: var(--tint);
  color: var(--blue);
}
.chosen .pick-draft {
  font-weight: 600;
  color: inherit;
}
.chosen .pick-draft:not(:only-child) {
  padding-right: 0;
}
.close {
  width: var(--s8);
  color: inherit;
}
.close svg,
.picker svg:last-of-type {
  width: var(--body);
  height: var(--body);
}
.expand,
.qos,
.prettify {
  position: relative;
}
.expand::before,
.qos::before,
.prettify::before {
  content: "";
  position: absolute;
  left: 0;
  height: var(--s4);
  width: var(--line);
  background: var(--stroke);
}
.expand::before {
  left: calc(-1 * var(--s2));
}
.topic {
  height: var(--topic-bar);
  gap: var(--s5);
  padding-inline: var(--s5);
  border-bottom: var(--line) solid var(--border);
}
.topic-field,
.topic-field label,
.topic-field input {
  flex: 1;
  min-width: 0;
}
.topic-field label {
  gap: var(--s3);
  font-weight: 500;
}
.topic-field input {
  padding: 0 var(--s1);
  border: none;
  background: transparent;
  color: var(--ink);
  font: var(--label) var(--mono);
  letter-spacing: -0.02em;
}
.topic-field .icon {
  margin-right: calc(-1 * var(--s2));
}
.picker,
.retain {
  cursor: pointer;
  position: relative;
  height: var(--unit);
  border-radius: var(--r);
}
.picker select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}
.picker:focus-within {
  outline: var(--focus) solid var(--blue);
}
.picker:hover {
  color: var(--ink);
}
.qos {
  gap: var(--round);
  padding-left: var(--s5);
}
.qos b {
  color: var(--ink);
}
.retain input {
  margin: 0;
  appearance: none;
  cursor: pointer;
  background: var(--switch-track);
  width: var(--s7);
  height: var(--s4);
  border-radius: var(--s4);
  border: 0;
  padding: var(--focus);
}
.retain input:checked {
  background: var(--accent);
}
.retain input::after {
  content: "";
  display: block;
  width: var(--s3);
  height: var(--s3);
  background: white;
  border-radius: 50%;
  box-shadow: var(--btn);
}
.retain input:checked::after {
  transform: translateX(100%);
}
.editor {
  height: var(
    --editor-height,
    calc(
      var(--editor-line) * var(--editor-rows) + var(--editor-pad-start) +
        var(--editor-pad-end)
    )
  );
  display: flex;
  color: var(--pun);
}
.lines,
.payload {
  overflow: hidden;
  white-space: pre;
  font: var(--editor-font)/var(--editor-line) var(--mono);
}
.lines {
  flex: none;
  width: var(--line-gutter);
  color: var(--dim);
  text-align: center;
  font-size: var(--tiny);
  user-select: none;
}
.payload {
  position: relative;
  flex: 1;
  min-width: 0;
  letter-spacing: -0.02em;
  tab-size: 2;
}
.payload:only-child {
  margin-left: var(--s4);
}
.lines > div,
.mirror,
.editor textarea {
  padding-block: var(--editor-pad-start) var(--editor-pad-end);
}
.mirror,
.editor textarea {
  position: absolute;
  inset: 0;
  padding-inline: 0 var(--s3);
  font: inherit;
  letter-spacing: inherit;
  white-space: inherit;
  tab-size: inherit;
}
.mirror {
  pointer-events: none;
}
.editor:focus-within {
  outline: var(--focus) solid var(--blue);
  outline-offset: calc(-1 * var(--focus));
}
.editor textarea {
  width: 100%;
  height: 100%;
  resize: none;
  border: none;
  outline: none;
  background: transparent;
  color: var(--ink);
  caret-color: var(--blue);
}
.editor textarea.highlight {
  color: transparent;
}
.editor textarea::selection {
  background: var(--tint);
  color: var(--ink);
}
.actions {
  height: var(--action-bar);
  gap: var(--s3);
  padding-inline: var(--s5) var(--label);
  border-top: var(--line) solid var(--border);
  background: var(--action-bg);
}
.format {
  color: var(--text);
  font-weight: 600;
}
.format svg:last-of-type {
  color: var(--muted);
}
.prettify {
  padding-left: var(--label);
}
.target {
  min-width: 0;
  margin-right: var(--r);
}
.actions .primary,
.actions .outline {
  font-size: var(--editor-font);
  height: var(--action-height);
  border-radius: var(--round);
  padding-inline: var(--label);
}
.shortcut {
  gap: var(--s1);
  padding-left: var(--round);
  border-left: var(--line) solid var(--ctrl);
  font-size: var(--tiny);
}
.shortcut svg {
  width: var(--s3);
  height: var(--s3);
}
@media (max-height: 890px) {
  .composer {
    --draft-bar: 50px;
  }
}
@media (max-height: 740px) {
  .composer {
    --editor-line: var(--s5);
    --editor-pad-start: var(--s2);
    --editor-pad-end: var(--s2);
  }
}
@media (max-width: 1050px) {
  .target {
    display: none;
  }
}
@media (max-width: 599px) {
  .composer {
    --draft-bar: 54px;
    --draft-gap: var(--s1);
    --topic-bar: calc(2 * var(--touch));
    --editor-font: var(--body);
    --editor-line: 22px;
    --editor-pad-start: var(--s2);
    --editor-pad-end: var(--s2);
    --line-gutter: var(--s8);
    --action-bar: 58px;
    --action-height: var(--touch);
  }
  .draftbar,
  .drafts {
    gap: var(--draft-gap);
  }
  .draft {
    font-size: var(--body);
  }
  .draft button,
  .draft input {
    height: var(--touch);
  }
  .draft button {
    padding-inline: var(--s1);
    gap: var(--s1);
  }
  .draft .close {
    width: var(--touch);
  }
  .draftbar .save,
  .prettify {
    width: var(--touch);
    padding: 0;
    font-size: 0;
    gap: 0;
  }
  .composer:not(.expanded) .expand,
  .shortcut,
  .prettify::before,
  .qos::before {
    display: none;
  }
  .topic {
    flex-wrap: wrap;
    gap: 0 var(--s5);
    padding-inline: var(--label);
  }
  .topic-field {
    flex-basis: 100%;
  }
  .topic-field label {
    gap: var(--s2);
  }
  .qos {
    padding: 0;
  }
  .actions {
    padding-inline: var(--round);
    gap: var(--s1);
  }
  .actions .primary,
  .actions .outline {
    gap: var(--r);
    padding-inline: var(--s2);
  }
}
@media (max-width: 599px) and (max-height: 680px) {
  .composer {
    --editor-rows: 3;
  }
}
@media (max-width: 599px) and (max-height: 620px) {
  .composer {
    --editor-rows: 2;
  }
}
@media (max-width: 359px) {
  .actions {
    padding-inline: var(--s1);
  }
  .format svg:first-child {
    display: none;
  }
}
</style>
