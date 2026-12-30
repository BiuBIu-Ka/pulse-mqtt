<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, PanelBottomClose, Square, X } from "lucide-vue-next";
import { t } from "./i18n";

const props = defineProps<{ activeSession: boolean }>();
const emit = defineEmits<{ persist: []; notice: [message: string] }>();
const fullscreen = defineModel<boolean>("fullscreen", { required: true });
const win = getCurrentWindow();
const maximized = ref(false);
const prompt = ref<HTMLDialogElement>();
const canRestore = computed(() => maximized.value || fullscreen.value);
const sizeLabel = computed(() => t(canRestore.value ? "还原窗口" : "最大化"));

function failed(error: unknown) {
  console.error(error);
  emit("notice", t("窗口操作失败"));
}

// OS shortcuts, edge snaps and the native drag region can change the window
// independently of the buttons. Read the actual state once resizing settles.
let timer: number | undefined;
function sync() {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      [maximized.value, fullscreen.value] = await Promise.all([
        win.isMaximized(),
        win.isFullscreen(),
      ]);
    } catch (error) {
      failed(error);
    }
  }, 60);
}

async function toggleFullscreen() {
  try {
    const next = !(await win.isFullscreen());
    await win.setFullscreen(next);
    fullscreen.value = next;
    sync();
  } catch (error) {
    failed(error);
  }
}
function hide() {
  prompt.value?.close();
  emit("persist");
  win.hide().catch(failed);
}
function quit() {
  prompt.value?.close();
  emit("persist");
  win.destroy().catch(failed);
}
function requestClose() {
  if (!props.activeSession) quit();
  else if (!prompt.value?.open) prompt.value?.showModal();
}
defineExpose({ hide });

function shortcut(event: KeyboardEvent) {
  if (event.isComposing || event.defaultPrevented || prompt.value?.open) return;
  if (
    event.ctrlKey &&
    event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    event.code === "KeyH"
  ) {
    event.preventDefault();
    if (!event.repeat) hide();
    return;
  }
  if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
  if (event.key === "F11" || (event.key === "Escape" && fullscreen.value)) {
    event.preventDefault();
    if (!event.repeat) void toggleFullscreen();
  }
}

let unlisten: Promise<() => void>;
onMounted(() => {
  sync();
  window.addEventListener("resize", sync);
  window.addEventListener("focus", sync);
  window.addEventListener("keydown", shortcut);
  unlisten = win.onCloseRequested((event) => {
    event.preventDefault();
    requestClose();
  });
  unlisten.catch(failed);
});
onUnmounted(() => {
  clearTimeout(timer);
  window.removeEventListener("resize", sync);
  window.removeEventListener("focus", sync);
  window.removeEventListener("keydown", shortcut);
  void unlisten.then(
    (off) => off(),
    () => {},
  );
});
</script>

<template>
  <div
    class="window-controls"
    role="group"
    :aria-label="t('窗口控制')"
    :data-tauri-drag-region="fullscreen ? undefined : 'deep'"
  >
    <div class="window-wordmark">
      <img src="../logo.svg" alt="" draggable="false" />
      <strong>Pulse <b>MQTT</b></strong>
    </div>
    <button
      data-window-action="minimize"
      :aria-label="t('最小化')"
      :title="t('最小化')"
      @click="win.minimize().catch(failed)"
    >
      <Minus />
    </button>
    <button
      data-window-action="maximize"
      :aria-label="sizeLabel"
      :title="sizeLabel"
      @click="
        fullscreen
          ? toggleFullscreen()
          : win.toggleMaximize().then(sync, failed)
      "
    >
      <Copy v-if="canRestore" /><Square v-else />
    </button>
    <button
      data-window-action="close"
      :aria-label="t('关闭窗口')"
      :title="t('关闭窗口')"
      @click="requestClose"
    >
      <X />
    </button>
  </div>
  <dialog
    ref="prompt"
    class="quit-prompt"
    aria-labelledby="quit-title"
    aria-describedby="quit-info"
    @keydown.stop
  >
    <h3 id="quit-title">{{ t("退出 Pulse MQTT？") }}</h3>
    <p id="quit-info">
      {{ t("退出会断开所有连接并停止定时发送。隐藏到托盘可让它们继续运行。") }}
    </p>
    <div class="row">
      <button autofocus @click="prompt?.close()">{{ t("取消") }}</button>
      <button class="outline" @click="hide">
        <PanelBottomClose />{{ t("隐藏到托盘") }}
      </button>
      <button class="danger" @click="quit">{{ t("退出") }}</button>
    </div>
  </dialog>
</template>
