<script setup lang="ts">
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Copy, ExternalLink, Github } from "lucide-vue-next";
import { version, license, repository } from "../package.json";
import { t } from "./i18n";

const emit = defineEmits<{ notice: [message: string] }>();
const source = repository.url.replace(/^git\+/, "").replace(/\.git$/, "");
const author = source.slice(0, source.lastIndexOf("/"));
const links = {
  repository: source,
  author,
  license: source + "/blob/main/LICENSE",
};
function visit(event: MouseEvent, page: keyof typeof links) {
  if (!isTauri()) return;
  event.preventDefault();
  invoke("open_project", { page }).catch(() =>
    emit("notice", "无法打开浏览器，请复制开源地址"),
  );
}
async function copySource() {
  try {
    await navigator.clipboard.writeText(source);
    emit("notice", "已复制开源地址");
  } catch {
    emit("notice", "无法访问剪贴板");
  }
}
</script>
<template>
  <section class="about">
    <div class="row identity">
      <img src="../logo.svg" alt="" />
      <div>
        <div class="row">
          <strong>Pulse <b>MQTT</b></strong>
          <code>v{{ version }}</code>
        </div>
        <p>{{ t("开源 MQTT 桌面调试工具") }}</p>
      </div>
    </div>
    <div class="row">
      <Github />{{ t("开源地址") }}<span class="spacer" />
      <button
        class="icon"
        :title="t('复制开源地址')"
        :aria-label="t('复制开源地址')"
        @click="copySource"
      >
        <Copy />
      </button>
    </div>
    <a
      :href="source"
      target="_blank"
      rel="noopener noreferrer"
      @click="visit($event, 'repository')"
      >{{ source }} <ExternalLink
    /></a>
    <div class="row link-row">
      {{ t("作者") }}
      <a
        :href="links.author"
        target="_blank"
        rel="noopener noreferrer"
        @click="visit($event, 'author')"
        >BiuBIu-Ka <ExternalLink
      /></a>
    </div>
    <div class="row link-row">
      {{ t("开源协议") }}
      <a
        :href="links.license"
        target="_blank"
        rel="noopener noreferrer"
        @click="visit($event, 'license')"
        >{{ license }} <ExternalLink
      /></a>
    </div>
  </section>
</template>
<style scoped>
.identity {
  gap: var(--s4);
  padding-block: var(--s2) var(--s6);
  margin-bottom: var(--s4);
  border-bottom: var(--line) solid var(--border);
}
img {
  width: var(--s12);
}
p {
  margin-top: var(--s1);
}
code {
  font-size: var(--tiny);
  color: var(--muted);
  padding: var(--focus) var(--r);
  background: var(--canvas);
  border-radius: var(--r);
}
a {
  display: inline-flex;
  align-items: center;
  gap: var(--s2);
  color: var(--blue);
  text-decoration: none;
  min-height: var(--unit);
  max-width: 100%;
}
a:hover {
  text-decoration: underline;
}
a svg {
  width: var(--label);
  height: var(--label);
}
.about > a {
  margin-bottom: var(--s4);
}
.link-row {
  justify-content: space-between;
  border-top: var(--line) solid var(--border);
  padding-block: var(--s2);
}
</style>
