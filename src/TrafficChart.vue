<script setup lang="ts">
import { computed } from "vue";
import { ArrowDownLeft, ArrowUpRight } from "lucide-vue-next";
import { t } from "./i18n";
import type { Counts } from "./traffic";

const props = defineProps<{ samples: Counts[] }>();
const channels = ["received", "sent"] as const;
const latest = computed(() => props.samples.at(-1)!);
const curves = computed(() => {
  const peak = Math.max(
    1,
    ...props.samples.map((p) => Math.max(p.received, p.sent)),
  );
  return channels.map((key) => {
    const values = props.samples.map((p) => 55 - (50 * p[key]) / peak);
    const step = 212 / (values.length - 1);
    let path = "M0 " + values[0];
    for (let i = 1; i < values.length - 1; i++) {
      path +=
        " Q" +
        i * step +
        "," +
        values[i] +
        " " +
        (i + 0.5) * step +
        "," +
        (values[i] + values[i + 1]) / 2;
    }
    return path + " L212 " + values.at(-1);
  });
});
const units = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
</script>
<template>
  <section class="monitor" :aria-label="t('实时流量')">
    <div class="row">
      {{ t("实时流量") }}<span class="spacer" /><small>{{
        t("近 60 秒")
      }}</small>
    </div>
    <svg
      class="graph"
      viewBox="0 0 212 56"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <g v-for="(key, i) in channels" :key="key" :class="key">
        <defs>
          <linearGradient :id="key" x2="0" y2="1">
            <stop stop-color="currentColor" stop-opacity=".15" />
            <stop offset="1" stop-color="currentColor" stop-opacity=".01" />
          </linearGradient>
        </defs>
        <path :d="curves[i] + ' L212,56 L0,56 Z'" :fill="'url(#' + key + ')'" />
        <path
          :d="curves[i]"
          stroke="currentColor"
          stroke-linejoin="round"
          fill="none"
        />
      </g>
    </svg>
    <div class="row stats">
      <span class="row" :title="t('接收') + ' ' + latest.received + ' msg/s'"
        ><ArrowDownLeft class="received" />{{ units.format(latest.received)
        }}<small>msg/s</small></span
      >
      <span class="row" :title="t('发送') + ' ' + latest.sent + ' msg/s'"
        ><ArrowUpRight class="sent" />{{ units.format(latest.sent)
        }}<small>msg/s</small></span
      >
    </div>
  </section>
</template>
<style scoped>
.monitor {
  margin-top: auto;
  padding: var(--s3) var(--round) var(--s6);
  font-size: var(--body);
  color: var(--text);
}
.graph {
  display: block;
  width: 100%;
  height: var(--graph);
  margin: var(--s3) 0 var(--s2);
}
.stats {
  justify-content: space-between;
  font-weight: 600;
  font-size: var(--large);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.stats span {
  gap: var(--s1);
}
.stats small {
  font-weight: 400;
}
.received {
  color: var(--green);
}
.sent {
  color: var(--blue);
}
@media (max-height: 890px) {
  .monitor {
    padding-bottom: var(--s3);
  }
}
@media (max-height: 805px) {
  .graph {
    margin: var(--r) 0;
  }
  .monitor {
    padding-top: var(--s2);
  }
}
@media (max-width: 1050px) {
  .monitor {
    padding-inline: var(--s1);
  }
  .stats {
    font-size: var(--body);
  }
}
@media (max-height: 700px) {
  .monitor > .row:first-child,
  .graph {
    display: none;
  }
}
</style>
