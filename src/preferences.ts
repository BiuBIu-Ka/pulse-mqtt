import { ref, watch } from "vue";

export const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];
const stored = localStorage.getItem("pulse:theme") as Theme;
export const theme = ref<Theme>(themes.includes(stored) ? stored : "system");
export const detailed = ref(localStorage.getItem("pulse:density") === "detail");

const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  document.documentElement.dataset.theme =
    theme.value === "system"
      ? systemDark.matches
        ? "dark"
        : "light"
      : theme.value;
}
applyTheme();
systemDark.addEventListener("change", applyTheme);
watch(theme, (v) => {
  applyTheme();
  localStorage.setItem("pulse:theme", v);
});
watch(detailed, (v) =>
  localStorage.setItem("pulse:density", v ? "detail" : "compact"),
);
