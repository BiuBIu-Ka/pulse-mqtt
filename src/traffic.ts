import { computed, onUnmounted, ref, shallowReactive, type Ref } from "vue";

export type Counts = { received: number; sent: number };
export type Delta = Counts & { id: string };

// Roll up IPC batches into completed one-second samples, independently per broker.
// Never keep the packets themselves, and don't draw invented history on startup.
export function useTraffic(selected: Ref<string>) {
  const seconds = () => Math.floor(Date.now() / 1000);
  const tick = ref(seconds());
  const buckets = new Map<string, Map<number, Counts>>();
  const connectedAt = shallowReactive(new Map<string, number>());
  const timer = window.setInterval(() => {
    const now = seconds();
    if (tick.value === now) return;
    for (const [id, samples] of buckets) {
      for (const second of samples.keys())
        if (second < now - 60 || second > now) samples.delete(second);
      if (!samples.size) buckets.delete(id);
    }
    tick.value = now;
  }, 1000);
  onUnmounted(() => window.clearInterval(timer));
  function record(deltas: Delta[]) {
    const now = seconds();
    for (const { id, received, sent } of deltas) {
      let samples = buckets.get(id);
      if (!samples) buckets.set(id, (samples = new Map()));
      const current = samples.get(now) ?? { received: 0, sent: 0 };
      current.received += received;
      current.sent += sent;
      samples.set(now, current);
    }
  }
  function setConnected(id: string, connected: boolean) {
    if (connected) {
      if (!connectedAt.has(id)) connectedAt.set(id, seconds());
    } else connectedAt.delete(id);
  }
  const history = computed(() => {
    const now = tick.value,
      samples = buckets.get(selected.value);
    return Array.from(
      { length: 60 },
      (_, i) => samples?.get(now - 60 + i) ?? { received: 0, sent: 0 },
    );
  });
  const elapsed = computed(() => {
    const now = tick.value;
    const duration = Math.max(
      0,
      now - (connectedAt.get(selected.value) ?? now),
    );
    return [
      Math.floor(duration / 3600),
      Math.floor(duration / 60) % 60,
      duration % 60,
    ]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  });
  return { history, elapsed, setConnected, record };
}
