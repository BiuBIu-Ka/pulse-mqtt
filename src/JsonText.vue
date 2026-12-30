<script setup lang="ts">
import { computed } from "vue";
const props = defineProps<{ text: string }>();

// Text interpolation keeps untrusted MQTT data inert. Avoid unbounded token DOM.
const tokens = computed(() => {
  const text = props.text;
  if (text.length > 32768) return;
  const budget = text.length <= 320 ? 96 : 1200;
  const parts: { value: string; kind: string }[] = [];
  const pattern =
    /"(?:[^"\\]|\\.)*"(\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g;
  let pos = 0;
  for (const match of text.matchAll(pattern)) {
    if (parts.length > budget) return;
    if (match.index > pos)
      parts.push({ value: text.slice(pos, match.index), kind: "" });
    const value = match[1] ? match[0].slice(0, -match[1].length) : match[0];
    parts.push({
      value,
      kind: match[1]
        ? "key"
        : value.startsWith('"')
          ? "val"
          : /^[-\d]/.test(value)
            ? "num"
            : "bool",
    });
    pos = match.index + value.length;
  }
  if (pos < text.length) parts.push({ value: text.slice(pos), kind: "" });
  return parts;
});
</script>
<template>
  <span class="json-text"
    ><template v-if="tokens"
      ><span v-for="(part, index) in tokens" :key="index" :class="part.kind">{{
        part.value
      }}</span></template
    ><template v-else>{{ text }}</template></span
  >
</template>
<style scoped>
.json-text {
  color: var(--pun);
}
.key {
  color: var(--key);
}
.val {
  color: var(--val);
}
.num {
  color: var(--num);
}
.bool {
  color: var(--bool);
}
</style>
