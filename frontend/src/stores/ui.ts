import { computed, ref, watch } from "vue";
import { defineStore } from "pinia";
import * as api from "../api/settings";
import { asAppError } from "../api/errors";
import { setLocale, type Locale } from "../i18n";
import type { AppError, Settings } from "../types";
import { NO_GROUP } from "../composables/connectionGroups";

type MonitorSettings = Pick<Settings, "monitorRawDays" | "monitorHourlyDays" | "monitorDailyDays" | "monitorMaxMiB" | "monitorIntervalSec" | "monitorLiveAuto" | "monitorLiveIntervalSec">;

export type Theme = "light" | "dark" | "system";
export type MainView = "queries" | "monitor";
export type SidebarView = "connections" | "schema" | "queries" | "history";
export interface Toast {
  id: number;
  kind: "info" | "success" | "error";
  message: string;
  action?: { label: string; run: () => void };
}

export const SIDEBAR_MIN = 240;
export const SIDEBAR_MAX = 480;
const TOAST_MS = 4000;
const PERSIST_MS = 500;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Estado visual y ajustes de usuario. Go (SettingsService) es la fuente de verdad: aquí se proyectan y los cambios de
// tema, idioma, anchos y límites se guardan con debounce, pero solo después de haber cargado los guardados.
export const useUiStore = defineStore("ui", () => {
  const theme = ref<Theme>("system");
  const systemDark = ref(false);
  const sidebarWidth = ref(300);
  const sidebarCollapsed = ref(false);
  const splitRatio = ref(0.5);
  const sidebarView = ref<SidebarView>("connections");
  /** Qué ocupa el área principal (spec 22 ⚑D12): no se persiste; el workspace de consultas sigue montado debajo. */
  const mainView = ref<MainView>("queries");
  const locale = ref<Locale>("es");
  const showSystemDatabases = ref(false);
  const confirmEdits = ref(true);
  const maxRows = ref(100_000);
  const maxResultMemoryMiB = ref(512);
  const historyRetention = ref(5000);
  const settingsOpen = ref(false);
  /** Grupos de conexiones plegados en la lista (spec 17); NO_GROUP = «Sin grupo». Se guarda con el resto de ajustes. */
  const collapsedGroups = ref<string[]>([]);
  // Retención y muestreo del monitoreo (spec 22): los edita la sección de Ajustes del Monitor; aquí solo viajan de ida y
  // vuelta para que guardar otros ajustes no los pierda (Go valida el conjunto completo).
  const monitor = ref<MonitorSettings>({ monitorRawDays: 7, monitorHourlyDays: 90, monitorDailyDays: 365, monitorMaxMiB: 500, monitorIntervalSec: 30, monitorLiveAuto: true, monitorLiveIntervalSec: 2 });
  let knownGroupIds: string[] | null = null;
  /** LIMIT automático para SELECT simples (0 = sin límite; el tope real es MaxRows de Go). */
  const autoLimit = ref(1000);
  const toasts = ref<Toast[]>([]);
  let toastSeq = 0;

  const snapshotKey = () => JSON.stringify(snapshot());
  const resolvedTheme = computed<"light" | "dark">(() => (theme.value === "system" ? (systemDark.value ? "dark" : "light") : theme.value));

  function setSidebarWidth(px: number) {
    sidebarWidth.value = clamp(Math.round(px), SIDEBAR_MIN, SIDEBAR_MAX);
  }
  function resizeSidebar(deltaPx: number) {
    setSidebarWidth(sidebarWidth.value + deltaPx);
  }
  function setSplitRatio(r: number) {
    splitRatio.value = clamp(r, 0.1, 0.9);
  }
  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value;
  }
  function selectSidebarView(view: SidebarView) {
    // Pulsar la vista activa pliega/despliega, como en un IDE.
    if (sidebarView.value === view && !sidebarCollapsed.value) sidebarCollapsed.value = true;
    else {
      sidebarView.value = view;
      sidebarCollapsed.value = false;
    }
  }

  function toggleMonitor() {
    mainView.value = mainView.value === "monitor" ? "queries" : "monitor";
  }

  function toast(kind: Toast["kind"], message: string, action?: Toast["action"]) {
    const id = ++toastSeq;
    toasts.value.push({ id, kind, message, action });
    // Los errores quedan hasta cerrarse manualmente.
    if (kind !== "error") setTimeout(() => dismissToast(id), TOAST_MS);
    return id;
  }
  function dismissToast(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  watch(locale, setLocale, { immediate: true });

  const snapshot = (): Settings => ({
    theme: theme.value, locale: locale.value, maxRows: maxRows.value, maxResultMemoryMiB: maxResultMemoryMiB.value,
    historyRetention: historyRetention.value, showSystemDatabases: showSystemDatabases.value, confirmEdits: confirmEdits.value,
    sidebarWidth: sidebarWidth.value, splitRatio: splitRatio.value, collapsedGroups: [...collapsedGroups.value],
    ...monitor.value,
  });
  function apply(s: Settings) {
    theme.value = s.theme as Theme;
    locale.value = s.locale as Locale;
    maxRows.value = s.maxRows;
    maxResultMemoryMiB.value = s.maxResultMemoryMiB;
    historyRetention.value = s.historyRetention;
    showSystemDatabases.value = s.showSystemDatabases;
    confirmEdits.value = s.confirmEdits;
    sidebarWidth.value = s.sidebarWidth;
    splitRatio.value = s.splitRatio;
    collapsedGroups.value = [...(s.collapsedGroups ?? [])];
    monitor.value = {
      monitorRawDays: s.monitorRawDays, monitorHourlyDays: s.monitorHourlyDays, monitorDailyDays: s.monitorDailyDays,
      monitorMaxMiB: s.monitorMaxMiB, monitorIntervalSec: s.monitorIntervalSec,
      monitorLiveAuto: s.monitorLiveAuto ?? true, monitorLiveIntervalSec: s.monitorLiveIntervalSec || 2,
    };
    prune();
  }

  const isGroupCollapsed = (id: string) => collapsedGroups.value.includes(id);
  function toggleGroup(id: string) {
    collapsedGroups.value = isGroupCollapsed(id) ? collapsedGroups.value.filter((x) => x !== id) : [...collapsedGroups.value, id];
  }
  /**
   * Olvida los ids de grupos que ya no existen. Si un guardado se pierde (p. ej. al cerrar justo después de borrar un
   * grupo), el id quedaría para siempre y, al llegar al tope de Go (500), este campo haría fallar TODOS los ajustes.
   */
  function pruneGroups(existingIds: string[]) {
    knownGroupIds = existingIds;
    prune();
  }
  // La carga de ajustes y la de grupos arrancan a la vez y pueden acabar en cualquier orden: se poda al llegar la
  // lista de grupos y también al aplicar los ajustes, y da igual cuál sea la última.
  function prune() {
    if (!knownGroupIds) return;
    const keep = collapsedGroups.value.filter((id) => id === NO_GROUP || knownGroupIds!.includes(id));
    if (keep.length !== collapsedGroups.value.length) collapsedGroups.value = keep;
  }
  /** Al borrar un grupo, su id deja de recordarse (si no, la lista de ajustes crecería con ids muertos). */
  function forgetGroup(id: string) {
    collapsedGroups.value = collapsedGroups.value.filter((x) => x !== id);
  }

  // Sin esto, el primer guardado (p. ej. al redimensionar) pisaría lo guardado con los valores por defecto.
  let loaded = false;
  let lastSaved = "";
  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  async function load() {
    try {
      apply(await api.getSettings());
      lastSaved = snapshotKey();
      loaded = true;
    } catch (e) {
      toast("error", asAppError(e).message);
    }
  }
  function schedulePersist() {
    if (!loaded || snapshotKey() === lastSaved) return;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(persistNow, PERSIST_MS);
  }
  async function persistNow() {
    persistTimer = null;
    if (!loaded || snapshotKey() === lastSaved) return;
    try {
      const sent = snapshot();
      await api.setSettings(sent);
      lastSaved = JSON.stringify(sent);
    } catch (e) {
      toast("error", asAppError(e).message);
    }
  }
  /** Guarda ya lo pendiente (p. ej. al soltar un divisor) sin esperar al debounce. */
  async function flushPersist() {
    if (persistTimer) clearTimeout(persistTimer);
    await persistNow();
  }
  watch(snapshotKey, schedulePersist);

  /** Guarda de inmediato los ajustes del diálogo; si Go los rechaza, devuelve el error y no cambia nada. */
  async function saveSettings(s: Settings): Promise<AppError | null> {
    try {
      apply(await api.setSettings(s));
      lastSaved = snapshotKey();
      return null;
    } catch (e) {
      return asAppError(e);
    }
  }

  return {
    theme, systemDark, resolvedTheme, sidebarWidth, sidebarCollapsed, splitRatio, sidebarView, locale, autoLimit, toasts,
    showSystemDatabases, confirmEdits, maxRows, maxResultMemoryMiB, historyRetention, settingsOpen, collapsedGroups, monitor, mainView, toggleMonitor, isGroupCollapsed,
    toggleGroup, forgetGroup, pruneGroups, load, saveSettings, flushPersist,
    setSidebarWidth, resizeSidebar, setSplitRatio, toggleSidebar, selectSidebarView, toast, dismissToast,
  };
});
