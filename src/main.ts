import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/caveat/700.css";
import "@fontsource-variable/fraunces/full.css";
import "./styles/index.css";

import {
  askLocalAi,
  consumeDevicePendingNotifEntries,
  deleteDayEntry,
  downloadPeriodExcel,
  getLocalAiInsight,
  getPeriodView,
  isAndroidBridgeAvailable,
  notifyDeviceTodayLogged,
  openDeviceBatterySettings,
  resetToSeedData,
  saveDayEntry,
  sharePeriodExcel,
  syncRemoteAiToDevice,
  syncSmartReminderToDevice,
  triggerDeviceTestNotification,
  updateProfileAndSettings,
} from "./services/api";
import {
  askRemoteServerAi,
  clearAiChatHistory,
  loadAiChatHistory,
  loadAiReminderSettings,
  loadRemoteAiSettings,
  markReminderShownToday,
  saveAiChatHistory,
  saveAiReminderSettings,
  saveRemoteAiSettings,
  shouldRouteToRemoteLlm,
  wasReminderShownToday,
} from "./services/local-ai";
import { icons } from "./components/icons";
import { renderAiAssistant } from "./components/ai-assistant";
import { type DayModalState, renderDayModal } from "./components/day-modal";
import {
  type ConfirmDialogState,
  renderConfirmDialog,
  renderMenuDrawer,
} from "./components/menu-drawer";
import {
  type AuthAccount,
  getActiveAuthAccount,
  syncAccountFromProfile,
} from "./services/auth";
import { type AuthMode, mountAuthScreen } from "./components/auth-screen";
import { mountOnboarding } from "./components/onboarding";
import { mountSplashScreen } from "./components/splash-screen";
import type {
  AiChatMessage,
  AiHabitInsight,
  AiReminderSettings,
  HolidayItem,
  PeriodView,
  RemoteAiSettings,
  RoundingMode,
  RouteId,
} from "./types/models";
import { formatRp, getPeriodForDate } from "./utils/format";
import { renderAkun } from "./views/akun";
import { type CatatFilter, renderCatat } from "./views/catat";
import { renderHome } from "./views/home";
import { renderRekap } from "./views/rekap";

const TAB_ORDER: RouteId[] = ["home", "catat", "rekap", "akun"];
const SHEET_CLOSE_MS = 270;

type ScreenAnim = "none" | "is-entering" | "tab-from-right" | "tab-from-left" | "tab-soft-swap";

let activeTab: RouteId = "home";
let view: PeriodView | null = null;
let modalState: DayModalState | null = null;
let menuOpen = false;
let aiOpen = false;
let confirmState: ConfirmDialogState | null = null;
let aiMessages: AiChatMessage[] = loadAiChatHistory();
let aiInsight: AiHabitInsight | null = null;
let aiReminder: AiReminderSettings = loadAiReminderSettings();
let remoteAi: RemoteAiSettings = loadRemoteAiSettings();
let reminderInterval: number | null = null;
let hideBalance = false;
let showExcelTable = false;
let catatFilter: CatatFilter = "semua";
let hasPendingExport = false;
let isAuthenticated = false;
let activeAuthAccount: AuthAccount | null = null;
let toastTimer: number | null = null;
let toastRemoveTimer: number | null = null;
let overlayCloseTimer: number | null = null;
let logoutTeardownTimer: number | null = null;
let onboardingHandle: { destroy(): void } | null = null;
let authHandle: { destroy(): void } | null = null;
let splashHandle: { destroy(): void } | null = null;

// Persistent DOM references — floating bottom nav NEVER gets destroyed on tab/modal updates!
const appEl = document.getElementById("app")!;
let screenHostEl: HTMLElement | null = null;
let navHostEl: HTMLElement | null = null;
let overlayHostEl: HTMLElement | null = null;

function ensureShell(): void {
  if (screenHostEl && navHostEl && overlayHostEl && screenHostEl.isConnected) return;

  appEl.innerHTML = `
    <div class="app-shell">
      <main class="screen" id="screen-host"></main>
    </div>
    <nav class="floating-nav is-hidden" id="floating-nav" aria-label="Navigasi utama">
      <button type="button" class="fnav-btn active" data-nav-tab="home" aria-label="Beranda">
        ${icons.navHome}
      </button>
      <button type="button" class="fnav-btn" data-nav-tab="catat" aria-label="Statistik & Kalender">
        ${icons.navCatat}
      </button>
      <button type="button" class="fnav-btn" data-nav-tab="rekap" aria-label="Rekap Gaji & Excel">
        ${icons.navRekap}
      </button>
      <button type="button" class="fnav-btn" data-nav-tab="akun" aria-label="Akun & Setelan">
        ${icons.navUser}
      </button>
    </nav>
    <div id="overlay-host"></div>
  `;

  screenHostEl = document.getElementById("screen-host")!;
  navHostEl = document.getElementById("floating-nav")!;
  overlayHostEl = document.getElementById("overlay-host")!;

  navHostEl.querySelectorAll<HTMLButtonElement>("[data-nav-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigateTab(btn.dataset.navTab as RouteId);
    });
  });
}

function syncNavUI(): void {
  ensureShell();
  if (!navHostEl) return;
  navHostEl.classList.toggle("is-hidden", !isAuthenticated || !view);
  navHostEl.querySelectorAll<HTMLButtonElement>("[data-nav-tab]").forEach((btn) => {
    const isAct = btn.dataset.navTab === activeTab;
    btn.classList.toggle("active", isAct);
    btn.setAttribute("aria-current", isAct ? "page" : "false");
  });
}

function getActiveKontrak(): string | null {
  return activeAuthAccount?.kontrak ?? getActiveAuthAccount()?.kontrak ?? null;
}

function playScreenAnim(anim: ScreenAnim): void {
  if (!screenHostEl || anim === "none") return;
  screenHostEl.classList.remove("is-entering", "tab-from-right", "tab-from-left", "tab-soft-swap");
  void screenHostEl.offsetWidth;
  screenHostEl.classList.add(anim);
}

function showToast(message: string, isError = false): void {
  if (toastTimer) window.clearTimeout(toastTimer);
  if (toastRemoveTimer) window.clearTimeout(toastRemoveTimer);

  document.querySelectorAll<HTMLElement>(".toast").forEach((old) => {
    old.classList.remove("is-visible");
    old.classList.add("is-hiding");
    window.setTimeout(() => old.remove(), 240);
  });

  const el = document.createElement("div");
  el.className = `toast${isError ? " error" : ""}`;
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.appendChild(el);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.classList.add("is-visible");
    });
  });

  toastTimer = window.setTimeout(() => {
    el.classList.remove("is-visible");
    el.classList.add("is-hiding");
    toastRemoveTimer = window.setTimeout(() => el.remove(), 260);
  }, 3000);
}

function getTodayTargetSlot(v: PeriodView) {
  return (
    v.days.find((d) => d.date === v.today) ||
    [...v.days].reverse().find((d) => d.date && d.day_kind !== "empty_slot")
  );
}

function openSplash(nextStep: "onboarding" | "login" = "onboarding") {
  if (splashHandle) splashHandle.destroy();
  splashHandle = mountSplashScreen(() => {
    splashHandle = null;
    if (nextStep === "onboarding") {
      openOnboarding(true);
    } else {
      openAuth("login", true);
    }
  });
}

function openOnboarding(fromSplash = false) {
  if (onboardingHandle) onboardingHandle.destroy();
  if (authHandle) {
    authHandle.destroy();
    authHandle = null;
  }
  onboardingHandle = mountOnboarding((targetAuthMode) => {
    onboardingHandle = null;
    openAuth(targetAuthMode, true);
  }, fromSplash);
}

function openAuth(initialMode: AuthMode = "login", fromTransition = false) {
  if (authHandle) authHandle.destroy();
  const fallbackProfile = view
    ? { nama: view.profile.nama, sub: view.profile.sub }
    : { nama: "KARYAWAN CONTOH", sub: "CONTOH" };

  authHandle = mountAuthScreen({
    initialMode,
    fallbackProfile,
    fromTransition,
    onOpenOnboarding: () => {
      authHandle = null;
      openOnboarding(true);
    },
    onAuthenticated: async (account, isNewRegistration) => {
      if (!view) {
        view = await getPeriodView();
      }
      const nextNama = account.nama.toUpperCase();
      const nextSub = account.yayasan.toUpperCase();
      if (view.profile.nama !== nextNama || view.profile.sub !== nextSub) {
        view = await updateProfileAndSettings(
          { ...view.profile, nama: nextNama, sub: nextSub },
          view.settings,
          view.custom_holidays,
          view.active_period_year,
          view.active_period_month
        );
        hasPendingExport = true;
      }
      if (logoutTeardownTimer) {
        window.clearTimeout(logoutTeardownTimer);
        logoutTeardownTimer = null;
      }
      activeAuthAccount = account;
      isAuthenticated = true;
      authHandle = null;
      activeTab = "home";
      syncSmartReminderToDevice(aiReminder);
      syncRemoteAiToDevice(remoteAi);
      await flushPendingDeviceNotifEntries(false);
      renderScreen("is-entering");
      window.scrollTo({ top: 0 });
      showToast(
        isNewRegistration
          ? `Akun ${account.nama} (${account.yayasan}) siap dipakai!`
          : `Selamat datang, ${account.nama}!`
      );
    },
  });
}

function logoutToLogin(): void {
  if (logoutTeardownTimer) window.clearTimeout(logoutTeardownTimer);
  closeAllOverlaysImmediate();
  openAuth("login", true);
  // Tear down private app content cleanly AFTER auth overlay finishes covering the viewport
  logoutTeardownTimer = window.setTimeout(() => {
    logoutTeardownTimer = null;
    isAuthenticated = false;
    renderScreen("none");
  }, 480);
}

function navigateTab(target: RouteId): void {
  if (!isAuthenticated || !view) return;
  if (target === activeTab) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  const fromIdx = TAB_ORDER.indexOf(activeTab);
  const toIdx = TAB_ORDER.indexOf(target);
  const anim: ScreenAnim = toIdx > fromIdx ? "tab-from-right" : "tab-from-left";
  activeTab = target;
  renderScreen(anim);
  window.scrollTo({ top: 0 });
}

function renderScreen(anim: ScreenAnim = "none"): void {
  ensureShell();
  syncNavUI();

  if (!screenHostEl) return;

  if (!isAuthenticated) {
    document.body.classList.add("screen-dark");
    screenHostEl.innerHTML = "";
    screenHostEl.setAttribute("aria-hidden", "true");
    return;
  }

  screenHostEl.removeAttribute("aria-hidden");

  if (!view) {
    screenHostEl.innerHTML = `<div style="margin:auto; font-weight:600; font-size:20px; letter-spacing:-0.02em;">HSRI OT</div>`;
    return;
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", "#082824");
  document.body.classList.add("screen-dark");

  const activeKontrak = getActiveKontrak();
  let content = "";
  if (activeTab === "home") {
    content = renderHome(view, hideBalance, hasPendingExport, activeKontrak);
  } else if (activeTab === "catat") {
    content = renderCatat(view, catatFilter);
  } else if (activeTab === "rekap") {
    content = renderRekap(view, showExcelTable);
  } else {
    content = renderAkun(view, activeKontrak, aiReminder, remoteAi);
  }

  screenHostEl.innerHTML = content;
  playScreenAnim(anim);
  bindScreenEvents();
}

// ---------- OVERLAY LAYER (Zero flicker on background screen & nav!) ----------

function clearOverlayTimer(): void {
  if (overlayCloseTimer) {
    window.clearTimeout(overlayCloseTimer);
    overlayCloseTimer = null;
  }
}

function closeAllOverlaysImmediate(): void {
  clearOverlayTimer();
  menuOpen = false;
  aiOpen = false;
  modalState = null;
  confirmState = null;
  if (overlayHostEl) overlayHostEl.innerHTML = "";
}

function animateOverlayOpen(): void {
  const backdrop = overlayHostEl?.querySelector<HTMLElement>(".modal-backdrop");
  if (!backdrop) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      backdrop.classList.add("is-open");
    });
  });
}

function closeOverlaySmooth(afterClose?: () => void): void {
  clearOverlayTimer();
  const backdrop = overlayHostEl?.querySelector<HTMLElement>(".modal-backdrop");
  if (!backdrop) {
    menuOpen = false;
    aiOpen = false;
    modalState = null;
    confirmState = null;
    afterClose?.();
    return;
  }
  backdrop.classList.remove("is-open");
  backdrop.classList.add("is-closing");
  overlayCloseTimer = window.setTimeout(() => {
    overlayCloseTimer = null;
    menuOpen = false;
    aiOpen = false;
    modalState = null;
    confirmState = null;
    if (overlayHostEl) overlayHostEl.innerHTML = "";
    afterClose?.();
  }, SHEET_CLOSE_MS);
}

function openMenuDrawer(): void {
  if (!view || !overlayHostEl) return;
  clearOverlayTimer();
  aiOpen = false;
  modalState = null;
  confirmState = null;
  menuOpen = true;
  overlayHostEl.innerHTML = renderMenuDrawer(view, hasPendingExport, getActiveKontrak(), activeTab);
  bindMenuEvents();
  animateOverlayOpen();
}

function formatChatClock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function scrollAiThreadBottom(): void {
  const thread = document.getElementById("ai-thread");
  if (thread) {
    thread.scrollTop = thread.scrollHeight;
  }
}

async function openAiAssistant(): Promise<void> {
  if (!view || !overlayHostEl) return;
  clearOverlayTimer();
  menuOpen = false;
  modalState = null;
  confirmState = null;
  aiOpen = true;
  aiInsight = await getLocalAiInsight(view);
  overlayHostEl.innerHTML = renderAiAssistant(
    view,
    aiMessages,
    aiInsight,
    remoteAi.enabled && Boolean(remoteAi.endpoint)
  );
  bindAiEvents();
  animateOverlayOpen();
  requestAnimationFrame(() => scrollAiThreadBottom());
}

function refreshAiAssistantInPlace(): void {
  if (!aiOpen || !view || !overlayHostEl || !aiInsight) return;
  const activeFlag = remoteAi.enabled && Boolean(remoteAi.endpoint);
  const existing = overlayHostEl.querySelector<HTMLElement>(".ai-sheet");
  if (!existing) {
    overlayHostEl.innerHTML = renderAiAssistant(view, aiMessages, aiInsight, activeFlag);
    bindAiEvents();
    animateOverlayOpen();
    requestAnimationFrame(() => scrollAiThreadBottom());
    return;
  }
  const tpl = document.createElement("div");
  tpl.innerHTML = renderAiAssistant(view, aiMessages, aiInsight, activeFlag);
  const next = tpl.querySelector<HTMLElement>(".ai-sheet");
  if (next) {
    existing.innerHTML = next.innerHTML;
    bindAiEvents();
    requestAnimationFrame(() => scrollAiThreadBottom());
  }
}

async function sendAiPrompt(rawText: string): Promise<void> {
  const text = rawText.trim();
  if (!text || !view) return;
  const userMsg: AiChatMessage = {
    id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: "user",
    text,
    time: formatChatClock(),
  };
  aiMessages = [...aiMessages, userMsg];
  const res = await askLocalAi(view, text);
  if (res.insight) aiInsight = res.insight;

  const useRemote =
    remoteAi.enabled &&
    Boolean(remoteAi.endpoint) &&
    shouldRouteToRemoteLlm(res, text);

  if (!useRemote) {
    const aiMsg: AiChatMessage = {
      id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "ai",
      text: res.reply,
      time: formatChatClock(),
      action: res.action,
      actionDone: false,
      suggestions: res.suggestions,
      source: "local",
    };
    aiMessages = [...aiMessages, aiMsg];
    saveAiChatHistory(aiMessages);
    refreshAiAssistantInPlace();
    return;
  }

  const loadingId = `a-load-${Date.now()}`;
  aiMessages = [
    ...aiMessages,
    {
      id: loadingId,
      role: "ai",
      text: "Qwen3-4B di server rumah sedang berpikir...",
      time: formatChatClock(),
      source: "loading",
    },
  ];
  refreshAiAssistantInPlace();

  let lastStreamPaint = 0;
  try {
    const remoteReply = await askRemoteServerAi(
      view,
      aiMessages.slice(0, -2),
      text,
      remoteAi,
      (partial) => {
        const now = performance.now();
        if (now - lastStreamPaint < 120) return;
        lastStreamPaint = now;
        aiMessages = aiMessages.map((m) =>
          m.id === loadingId
            ? { ...m, text: partial, source: "qwen3-server" }
            : m
        );
        refreshAiAssistantInPlace();
      }
    );
    aiMessages = aiMessages.map((m) =>
      m.id === loadingId
        ? {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: "ai",
            text: remoteReply,
            time: formatChatClock(),
            suggestions: ["Pulang jam 9", "Total gaji?", "Hari kosong?"],
            source: "qwen3-server",
          }
        : m
    );
  } catch (err) {
    const reason =
      err instanceof DOMException && err.name === "AbortError"
        ? "waktu tunggu habis"
        : err instanceof Error
          ? err.message
          : "server belum terjangkau";
    aiMessages = aiMessages.map((m) =>
      m.id === loadingId
        ? {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: "ai",
            text: `${res.reply}\n\n(Qwen3-4B: ${reason} — dijawab mode offline.)`,
            time: formatChatClock(),
            action: res.action,
            actionDone: false,
            suggestions: res.suggestions,
            source: "local",
          }
        : m
    );
  }
  saveAiChatHistory(aiMessages);
  refreshAiAssistantInPlace();
}

async function executeAiAction(msgId: string): Promise<void> {
  if (!view) return;
  const msg = aiMessages.find((m) => m.id === msgId);
  if (!msg || !msg.action || msg.actionDone) return;
  const act = msg.action;
  try {
    if (act.kind === "save_entry" && act.save_input) {
      view = await saveDayEntry(
        act.save_input,
        view.active_period_year,
        view.active_period_month
      );
      notifyDeviceTodayLogged(act.save_input.date);
      hasPendingExport = true;
      msg.actionDone = true;
      aiInsight = await getLocalAiInsight(view);
      saveAiChatHistory(aiMessages);
      renderScreen("none");
      refreshAiAssistantInPlace();
      showToast(`Tersimpan via AI • Total ${formatRp(view.summary.total_gaji)}`);
    } else if (act.kind === "delete_entry" && act.delete_date) {
      view = await deleteDayEntry(
        act.delete_date,
        view.active_period_year,
        view.active_period_month
      );
      hasPendingExport = true;
      msg.actionDone = true;
      aiInsight = await getLocalAiInsight(view);
      saveAiChatHistory(aiMessages);
      renderScreen("none");
      refreshAiAssistantInPlace();
      showToast("Catatan dihapus via AI & Excel sync");
    } else if (act.kind === "export_excel") {
      msg.actionDone = true;
      saveAiChatHistory(aiMessages);
      await handleExportExcel(view);
      refreshAiAssistantInPlace();
    } else if (act.kind === "open_tab" && act.target_tab) {
      const target = act.target_tab;
      closeOverlaySmooth(() => navigateTab(target));
    }
  } catch (err) {
    showToast(String(err), true);
  }
}

function bindAiEvents(): void {
  if (!overlayHostEl) return;
  document.getElementById("ai-close")?.addEventListener("click", () => closeOverlaySmooth());
  document.getElementById("ai-backdrop")?.addEventListener("click", (ev) => {
    if (ev.target === ev.currentTarget) closeOverlaySmooth();
  });
  document.getElementById("ai-clear-chat")?.addEventListener("click", () => {
    aiMessages = [];
    clearAiChatHistory();
    refreshAiAssistantInPlace();
    showToast("Riwayat chat AI dibersihkan");
  });
  document.getElementById("ai-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const inp = document.getElementById("ai-input") as HTMLInputElement | null;
    if (!inp) return;
    const val = inp.value;
    inp.value = "";
    void sendAiPrompt(val);
  });
  overlayHostEl.querySelectorAll<HTMLButtonElement>("[data-ai-prompt]").forEach((btn) => {
    btn.onclick = () => {
      void sendAiPrompt(btn.dataset.aiPrompt || "");
    };
  });
  overlayHostEl.querySelectorAll<HTMLButtonElement>("[data-ai-exec]").forEach((btn) => {
    btn.onclick = () => {
      void executeAiAction(btn.dataset.aiExec || "");
    };
  });
}

async function flushPendingDeviceNotifEntries(showRefresh = true): Promise<void> {
  if (!view) return;
  const pending = consumeDevicePendingNotifEntries();
  if (pending.length === 0) return;
  try {
    for (const item of pending) {
      view = await saveDayEntry(item, view.active_period_year, view.active_period_month);
    }
    hasPendingExport = true;
    if (showRefresh && isAuthenticated) {
      renderScreen("tab-soft-swap");
      showToast(`${pending.length} catatan dari notif HP tersinkron & Excel diperbarui!`);
    }
  } catch {
    // Keep silent if empty or transient
  }
}

function dismissSmartNotifBanner(): void {
  document.querySelectorAll<HTMLElement>(".smart-notif-banner").forEach((el) => {
    el.classList.remove("is-visible");
    el.classList.add("is-hiding");
    window.setTimeout(() => el.remove(), 280);
  });
}

async function handleSmartNotifReply(rawText: string): Promise<void> {
  if (!view) return;
  const clean = rawText.trim();
  if (!clean) return;
  if (["libur", "skip", "lewati", "off"].includes(clean.toLowerCase())) {
    markReminderShownToday(view.today);
    dismissSmartNotifBanner();
    showToast("Pengingat hari ini dilewati. Besok aktif lagi.");
    return;
  }
  const normalized =
    /^\d{1,2}([:.]\d{2})?$/.test(clean) ? `hari ini pulang ${clean}` : `hari ini ${clean}`;
  const res = await askLocalAi(view, normalized);
  if (res.action?.kind === "save_entry" && res.action.save_input) {
    view = await saveDayEntry(
      res.action.save_input,
      view.active_period_year,
      view.active_period_month
    );
    notifyDeviceTodayLogged(res.action.save_input.date);
    markReminderShownToday(view.today);
    hasPendingExport = true;
    dismissSmartNotifBanner();
    renderScreen("tab-soft-swap");
    showToast(
      `Tercatat dari notif! ${res.action.summary} (${formatRp(res.action.estimated_pay ?? 0)})`
    );
  } else {
    showToast("Format belum terbaca — contoh: 9, 21.30, setengah 10, sakit", true);
  }
}

function showSmartNotifBanner(isTest = false): void {
  if (!view) return;
  dismissSmartNotifBanner();
  const todaySlot = view.days.find((d) => d.date === view!.today);
  const isHol = todaySlot ? todaySlot.day_kind !== "weekday" : false;
  const p1 = isHol ? "18:30" : view.settings.default_jam_pulang;
  const [p1h, p1m] = p1.split(":").map((n) => Number(n) || 0);
  const p2 = isHol
    ? "libur"
    : `${String((p1h + 1) % 24).padStart(2, "0")}:${String(p1m).padStart(2, "0")}`;
  const estHours = isHol
    ? Math.max(0, Math.floor((18 * 60 + 30 - 7 * 60 - 30 - view.settings.istirahat_libur_menit) / 60))
    : Math.max(0, Math.floor(((p1h < 7 ? p1h + 24 : p1h) * 60 + p1m - (Number(view.settings.jam_pulang_mulai_ot.split(":")[0]) * 60 + Number(view.settings.jam_pulang_mulai_ot.split(":")[1] || 0))) / 60));
  const estPay = estHours * (isHol ? view.settings.tarif_ot_libur : view.settings.tarif_ot_biasa);
  const banner = document.createElement("aside");
  banner.className = "smart-notif-banner";
  banner.setAttribute("role", "alert");
  banner.innerHTML = `
    <div class="sn-head">
      <span class="sn-app-ico" aria-hidden="true">${icons.sparkles}</span>
      <span class="sn-app-name">HSRI OT · Pengingat Pintar</span>
      <span class="sn-time">${isTest ? "pratinjau" : "sekarang"}</span>
      <button type="button" class="sn-dismiss" id="sn-dismiss" aria-label="Tutup pengingat">${icons.close}</button>
    </div>
    <div class="sn-body">
      <strong>${isHol ? "Hari ini libur — masuk lembur?" : "Pulang jam berapa hari ini?"}</strong>
      <p>${
        isHol
          ? `Tarif libur ${formatRp(view.settings.tarif_ot_libur)}/j. Balas jam pulang (mis. 18:30) atau ketuk Libur.`
          : `Default pulang ${p1} (${estHours}j · +${formatRp(estPay)}). Balas langsung tanpa buka halaman!`
      }</p>
    </div>
    <div class="sn-actions">
      <button type="button" class="sn-chip" data-sn-quick="${p1}">${p1}</button>
      <button type="button" class="sn-chip ${isHol ? "muted" : ""}" data-sn-quick="${p2}">${isHol ? "Libur" : p2}</button>
      <button type="button" class="sn-chip muted" data-sn-quick="sakit">Sakit</button>
    </div>
    <form class="sn-reply-form" id="sn-reply-form" autocomplete="off">
      <input class="sn-reply-input" id="sn-reply-input" type="text" placeholder="Balas cepat: 9, 21.30, izin..." aria-label="Balas jam pulang" />
      <button type="submit" class="sn-reply-send" aria-label="Kirim balasan">${icons.send}</button>
    </form>
  `;
  document.body.appendChild(banner);
  requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add("is-visible")));

  banner.querySelector("#sn-dismiss")?.addEventListener("click", dismissSmartNotifBanner);
  banner.querySelectorAll<HTMLButtonElement>("[data-sn-quick]").forEach((btn) => {
    btn.onclick = () => void handleSmartNotifReply(btn.dataset.snQuick || "");
  });
  banner.querySelector("#sn-reply-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const inp = banner.querySelector("#sn-reply-input") as HTMLInputElement | null;
    if (inp) void handleSmartNotifReply(inp.value);
  });
}

async function triggerLocalCheckinNotification(forceTest = false): Promise<void> {
  if (!view) return;
  if (isAndroidBridgeAvailable()) {
    const res = triggerDeviceTestNotification();
    if (res === "PERMISSION_REQUESTED") {
      showToast("Izinkan notifikasi HP lalu coba tekan Tes Notif lagi");
    } else if (res === "OK") {
      showToast("Notifikasi ala WhatsApp dikirim ke panel atas HP!");
    } else if (res?.startsWith("ERROR:")) {
      showToast(res.slice(6), true);
    }
    return;
  }

  // Browser preview: show real interactive WhatsApp-style floating banner AND optional OS notification!
  showSmartNotifBanner(forceTest);
  if ("Notification" in window && forceTest && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      // Ignore permission prompt errors cleanly
    }
  }
  if ("Notification" in window && Notification.permission === "granted") {
    try {
      const n = new Notification("HSRI OT · Pulang jam berapa hari ini?", {
        body: "Balas jam pulang langsung tanpa buka aplikasi.",
        tag: "hsri-ot-checkin",
      });
      n.onclick = () => {
        window.focus();
        showSmartNotifBanner(false);
      };
    } catch {
      // Banner above already shown
    }
  }
}

function startDailyReminderLoop(): void {
  if (reminderInterval) window.clearInterval(reminderInterval);
  reminderInterval = window.setInterval(() => {
    if (!isAuthenticated || !view || !aiReminder.enabled) return;
    const todaySlot = view.days.find((d) => d.date === view!.today);
    if (!todaySlot || todaySlot.day_kind === "empty_slot" || todaySlot.entry) return;
    if (wasReminderShownToday(view.today)) return;
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    if (nowHHMM >= aiReminder.time) {
      markReminderShownToday(view.today);
      void triggerLocalCheckinNotification(false);
    }
  }, 30_000);
}

function openConfirmDialog(state: ConfirmDialogState): void {
  if (!overlayHostEl) return;
  clearOverlayTimer();
  menuOpen = false;
  modalState = null;
  confirmState = state;
  overlayHostEl.innerHTML = renderConfirmDialog(state);
  bindConfirmEvents();
  animateOverlayOpen();
}

function openDayModalByDate(dateStr: string): void {
  if (!view || !overlayHostEl) return;
  const pd = view.days.find((d) => d.date === dateStr);
  if (!pd || pd.day_kind === "empty_slot") return;
  clearOverlayTimer();
  menuOpen = false;
  confirmState = null;
  const isHol = pd.day_kind !== "weekday";
  modalState = {
    pd,
    mode: pd.entry?.manual_override ? "manual" : "checkout",
    shiftCode: pd.entry?.shift_code ?? (isHol ? "" : view.settings.default_shift),
    sabtuShift: pd.entry?.sabtu_shift ?? "",
    jamMasuk: pd.entry?.jam_masuk ?? view.settings.jam_masuk_normal,
    jamPulang:
      pd.entry?.jam_pulang ??
      (isHol ? "18:30" : view.settings.default_jam_pulang),
    otManual: String(
      pd.entry
        ? isHol
          ? pd.entry.ot_libur
          : pd.entry.ot_biasa
        : isHol
          ? 10
          : 4
    ),
    note: pd.entry?.note ?? "",
  };
  overlayHostEl.innerHTML = renderDayModal(modalState, view);
  bindDayModalEvents();
  animateOverlayOpen();
}

/** Update ONLY the inner sheet body so chips/presets NEVER cause backdrop flicker or re-slide! */
function refreshDayModalInPlace(): void {
  if (!modalState || !view || !overlayHostEl) return;
  const existingSheet = overlayHostEl.querySelector<HTMLElement>(".modal-sheet");
  if (!existingSheet) {
    overlayHostEl.innerHTML = renderDayModal(modalState, view);
    bindDayModalEvents();
    animateOverlayOpen();
    return;
  }
  const tpl = document.createElement("div");
  tpl.innerHTML = renderDayModal(modalState, view);
  const nextSheet = tpl.querySelector<HTMLElement>(".modal-sheet");
  if (nextSheet) {
    existingSheet.innerHTML = nextSheet.innerHTML;
    bindDayModalEvents();
  }
}

// ---------- DATA ACTIONS ----------

async function loadPeriod(year?: number, month?: number, anim: ScreenAnim = "tab-soft-swap") {
  try {
    view = await getPeriodView(year, month);
    renderScreen(anim);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function switchPeriod(delta: number) {
  if (!view) return;
  let y = view.active_period_year;
  let m = view.active_period_month + delta;
  if (m < 1) {
    m = 12;
    y -= 1;
  } else if (m > 12) {
    m = 1;
    y += 1;
  }
  await loadPeriod(y, m, "tab-soft-swap");
}

async function quickSaveToday(currentView: PeriodView) {
  const slot = getTodayTargetSlot(currentView);
  if (!slot || !slot.date) return;
  const isHol = slot.day_kind !== "weekday";
  const defaultOut = isHol ? "18:30" : currentView.settings.default_jam_pulang;
  try {
    view = await saveDayEntry(
      {
        date: slot.date,
        shift_code: isHol ? null : currentView.settings.default_shift,
        sabtu_shift: null,
        jam_masuk: currentView.settings.jam_masuk_normal,
        jam_pulang: defaultOut,
        ot_hours: null,
        use_checkout_time: true,
        note: slot.entry?.note || "",
      },
      currentView.active_period_year,
      currentView.active_period_month
    );
    hasPendingExport = true;
    notifyDeviceTodayLogged(slot.date);
    renderScreen("tab-soft-swap");
    showToast(
      `Tersimpan ${slot.day_num} ${slot.month_short} (${defaultOut}) • Total ${formatRp(view.summary.total_gaji)}`
    );
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleExportExcel(currentView: PeriodView) {
  showToast("Menyiapkan file Excel (.xlsx)...");
  try {
    const result = await downloadPeriodExcel(currentView);
    hasPendingExport = false;
    view = { ...currentView, export_info: result.info };
    renderScreen("none");
    showToast(result.message);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleShareExcel(currentView: PeriodView) {
  showToast("Menyiapkan file Excel untuk dibagikan...");
  try {
    const result = await sharePeriodExcel(currentView);
    if (result.info) {
      hasPendingExport = false;
      view = { ...currentView, export_info: result.info };
      renderScreen("none");
    }
    showToast(result.message);
  } catch (err) {
    const msg = String(err);
    if (msg.toLowerCase().includes("abort") || msg.toLowerCase().includes("cancel")) {
      return;
    }
    showToast(msg, true);
  }
}

// ---------- EVENT BINDINGS ----------

function bindScreenEvents() {
  if (!view || !screenHostEl) return;
  const currentView = view;

  // Cross-links inside screens
  screenHostEl.querySelectorAll<HTMLElement>("[data-go-tab]").forEach((el) => {
    el.onclick = () => {
      navigateTab(el.dataset.goTab as RouteId);
    };
  });

  // Jump period pill
  screenHostEl.querySelectorAll<HTMLElement>("[data-jump-period]").forEach((el) => {
    el.onclick = () => {
      const [y, m] = el.dataset.jumpPeriod!.split("-").map(Number);
      void loadPeriod(y, m, "tab-soft-swap");
    };
  });

  // Open day modal
  screenHostEl.querySelectorAll<HTMLElement>("[data-open-date]").forEach((el) => {
    el.onclick = () => {
      const ds = el.dataset.openDate;
      if (ds) openDayModalByDate(ds);
    };
  });

  // HOME actions
  document.getElementById("btn-toggle-hide-rp")?.addEventListener("click", () => {
    hideBalance = !hideBalance;
    renderScreen("tab-soft-swap");
  });
  document.getElementById("btn-home-ai")?.addEventListener("click", () => {
    void openAiAssistant();
  });
  document.getElementById("btn-home-export")?.addEventListener("click", () => {
    void handleExportExcel(currentView);
  });
  document.getElementById("btn-home-menu")?.addEventListener("click", openMenuDrawer);
  document.getElementById("btn-home-empty-cta")?.addEventListener("click", () => {
    const slot = getTodayTargetSlot(currentView);
    if (slot?.date) openDayModalByDate(slot.date);
  });
  document.getElementById("btn-home-quick-save")?.addEventListener("click", () => {
    void quickSaveToday(currentView);
  });
  document.getElementById("btn-home-swap-period")?.addEventListener("click", () => {
    const isCurrent = currentView.days.some((d) => d.date === currentView.today);
    if (isCurrent) {
      void switchPeriod(-1);
    } else {
      const [ty, tm] = getPeriodForDate(currentView.today, currentView.settings.cutoff_day);
      void loadPeriod(ty, tm, "tab-soft-swap");
    }
  });
  document.getElementById("btn-home-open-today")?.addEventListener("click", () => {
    const slot = getTodayTargetSlot(currentView);
    if (slot?.date) openDayModalByDate(slot.date);
  });

  // CATAT actions
  screenHostEl.querySelectorAll<HTMLButtonElement>("[data-catat-filter]").forEach((btn) => {
    btn.onclick = () => {
      catatFilter = btn.dataset.catatFilter as CatatFilter;
      renderScreen("tab-soft-swap");
      if (catatFilter === "kalender") {
        setTimeout(() => {
          document.getElementById("cal-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      }
    };
  });
  document.getElementById("btn-catat-scroll-cal")?.addEventListener("click", () => {
    catatFilter = "kalender";
    renderScreen("tab-soft-swap");
    setTimeout(() => {
      document.getElementById("cal-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  });
  document.getElementById("btn-catat-prev")?.addEventListener("click", () => void switchPeriod(-1));
  document.getElementById("btn-catat-next")?.addEventListener("click", () => void switchPeriod(1));
  document.getElementById("btn-cal-prev")?.addEventListener("click", () => void switchPeriod(-1));
  document.getElementById("btn-cal-next")?.addEventListener("click", () => void switchPeriod(1));
  document.getElementById("btn-cal-today")?.addEventListener("click", () => {
    const [ty, tm] = getPeriodForDate(currentView.today, currentView.settings.cutoff_day);
    void loadPeriod(ty, tm, "tab-soft-swap");
  });

  // REKAP actions
  document.getElementById("btn-rekap-prev")?.addEventListener("click", () => void switchPeriod(-1));
  document.getElementById("btn-rekap-next")?.addEventListener("click", () => void switchPeriod(1));
  document.getElementById("btn-export-download")?.addEventListener("click", () => void handleExportExcel(currentView));
  document.getElementById("btn-export-share")?.addEventListener("click", () => void handleShareExcel(currentView));
  document.getElementById("btn-toggle-excel")?.addEventListener("click", () => {
    showExcelTable = !showExcelTable;
    renderScreen("none");
    if (showExcelTable) {
      requestAnimationFrame(() => {
        document.querySelector(".excel-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  });

  // AKUN / Settings form
  const form = document.getElementById("settings-form") as HTMLFormElement | null;
  if (form) {
    const readForm = () => {
      const g = (id: string) =>
        (document.getElementById(id) as HTMLInputElement | HTMLSelectElement)?.value ?? "";
      const c = (id: string) =>
        (document.getElementById(id) as HTMLInputElement)?.checked ?? false;
      return {
        profile: {
          no: Math.max(1, Number(g("p-no")) || 1),
          nik: g("p-nik").trim(),
          sub: g("p-sub").trim().toUpperCase(),
          nama: g("p-nama").trim().toUpperCase(),
          tgl_masuk: g("p-tgl-masuk").trim() || null,
          status: g("p-status").trim().toUpperCase() || "ON",
          jenis_kelamin: g("p-jk") || "L",
          company_name: g("p-company").trim(),
          dept_header: g("p-dept").trim(),
          report_title: g("p-report").trim(),
          sheet_name: g("p-sheet").trim() || "Rekap Support",
        },
        settings: {
          gaji_pokok: Math.max(0, Number(g("s-gaji")) || 0),
          tarif_ot_biasa: Math.max(0, Number(g("s-ot-biasa")) || 0),
          tarif_ot_libur: Math.max(0, Number(g("s-ot-libur")) || 0),
          cutoff_day: Math.min(28, Math.max(1, Number(g("s-cutoff")) || 25)),
          jam_masuk_normal: g("s-in") || "07:30",
          jam_pulang_mulai_ot: g("s-start-ot") || "17:00",
          istirahat_libur_menit: Math.max(0, Number(g("s-ist-libur")) || 0),
          rounding_mode: (g("s-round") || "floor_hour") as RoundingMode,
          default_shift: currentView.settings.default_shift,
          default_jam_pulang: g("s-def-out") || "21:00",
          include_hidden_columns: c("s-hidden-cols"),
          include_salary_sheet: c("s-salary-sheet"),
          dark_mode: false,
        },
      };
    };

    document.getElementById("btn-add-holiday")?.addEventListener("click", async () => {
      const d = (document.getElementById("new-hol-date") as HTMLInputElement).value;
      const n = (document.getElementById("new-hol-name") as HTMLInputElement).value.trim();
      if (!d || !n) {
        showToast("Isi tanggal dan keterangan libur", true);
        return;
      }
      const { profile, settings } = readForm();
      const holidays: HolidayItem[] = [
        ...currentView.custom_holidays.filter((h) => h.date !== d),
        { date: d, name: n },
      ].sort((a, b) => a.date.localeCompare(b.date));
      view = await updateProfileAndSettings(
        profile,
        settings,
        holidays,
        currentView.active_period_year,
        currentView.active_period_month
      );
      hasPendingExport = true;
      renderScreen("none");
      showToast("Hari libur ditambahkan");
    });

    screenHostEl.querySelectorAll<HTMLButtonElement>("[data-del-holiday]").forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.delHoliday);
        const { profile, settings } = readForm();
        const holidays = currentView.custom_holidays.filter((_, i) => i !== idx);
        view = await updateProfileAndSettings(
          profile,
          settings,
          holidays,
          currentView.active_period_year,
          currentView.active_period_month
        );
        hasPendingExport = true;
        renderScreen("none");
        showToast("Hari libur dihapus");
      };
    });

    document.getElementById("btn-ai-test-notif")?.addEventListener("click", () => {
      void triggerLocalCheckinNotification(true);
    });
    document.getElementById("ai-rem-enabled")?.addEventListener("change", (ev) => {
      aiReminder = { ...aiReminder, enabled: (ev.target as HTMLInputElement).checked };
      saveAiReminderSettings(aiReminder);
      syncSmartReminderToDevice(aiReminder);
      startDailyReminderLoop();
    });
    document.getElementById("ai-rem-time")?.addEventListener("change", (ev) => {
      const val = (ev.target as HTMLInputElement).value || "21:00";
      aiReminder = { ...aiReminder, time: val };
      saveAiReminderSettings(aiReminder);
      syncSmartReminderToDevice(aiReminder);
      startDailyReminderLoop();
    });
    document.getElementById("ai-rem-followup")?.addEventListener("change", (ev) => {
      aiReminder = { ...aiReminder, followupEnabled: (ev.target as HTMLInputElement).checked };
      saveAiReminderSettings(aiReminder);
      syncSmartReminderToDevice(aiReminder);
      startDailyReminderLoop();
    });
    document.getElementById("btn-ai-battery-settings")?.addEventListener("click", () => {
      openDeviceBatterySettings();
    });
    document.getElementById("ai-remote-enabled")?.addEventListener("change", (ev) => {
      remoteAi = { ...remoteAi, enabled: (ev.target as HTMLInputElement).checked };
      saveRemoteAiSettings(remoteAi);
      syncRemoteAiToDevice(remoteAi);
    });
    document.getElementById("ai-remote-url")?.addEventListener("change", (ev) => {
      remoteAi = { ...remoteAi, endpoint: (ev.target as HTMLInputElement).value.trim() };
      saveRemoteAiSettings(remoteAi);
      syncRemoteAiToDevice(remoteAi);
    });
    document.getElementById("ai-remote-key")?.addEventListener("change", (ev) => {
      remoteAi = { ...remoteAi, apiKey: (ev.target as HTMLInputElement).value.trim() };
      saveRemoteAiSettings(remoteAi);
      syncRemoteAiToDevice(remoteAi);
    });

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        const remOn = (document.getElementById("ai-rem-enabled") as HTMLInputElement | null)?.checked ?? aiReminder.enabled;
        const remTime = (document.getElementById("ai-rem-time") as HTMLInputElement | null)?.value || aiReminder.time;
        const remFollowup = (document.getElementById("ai-rem-followup") as HTMLInputElement | null)?.checked ?? aiReminder.followupEnabled;
        aiReminder = { ...aiReminder, enabled: remOn, time: remTime, followupEnabled: remFollowup };
        saveAiReminderSettings(aiReminder);
        syncSmartReminderToDevice(aiReminder);
        startDailyReminderLoop();

        const llmOn = (document.getElementById("ai-remote-enabled") as HTMLInputElement | null)?.checked ?? remoteAi.enabled;
        const llmUrl = (document.getElementById("ai-remote-url") as HTMLInputElement | null)?.value.trim() || remoteAi.endpoint;
        const llmKey = (document.getElementById("ai-remote-key") as HTMLInputElement | null)?.value.trim() ?? remoteAi.apiKey;
        remoteAi = { ...remoteAi, enabled: llmOn, endpoint: llmUrl, apiKey: llmKey };
        saveRemoteAiSettings(remoteAi);
        syncRemoteAiToDevice(remoteAi);

        const { profile, settings } = readForm();
        view = await updateProfileAndSettings(
          profile,
          settings,
          currentView.custom_holidays,
          currentView.active_period_year,
          currentView.active_period_month
        );
        activeAuthAccount = syncAccountFromProfile(
          activeAuthAccount?.id ?? null,
          profile.nama,
          profile.sub
        );
        hasPendingExport = true;
        renderScreen("none");
        showToast("Pengaturan tersimpan & Excel sync!");
      } catch (err) {
        showToast(String(err), true);
      }
    };

    document.getElementById("btn-logout-akun")?.addEventListener("click", logoutToLogin);
    document.getElementById("btn-reset-seed")?.addEventListener("click", () => {
      openConfirmDialog({
        title: "Reset ke Data Awal?",
        message:
          "Semua catatan lokal dan perubahan profil akan dikembalikan ke data awal Desember 2026 contoh (95 jam OT).",
        confirmLabel: "Ya, Reset",
        action: "reset_seed",
      });
    });
  }
}

function bindMenuEvents(): void {
  if (!view || !overlayHostEl) return;
  const currentView = view;

  document.getElementById("menu-close")?.addEventListener("click", () => closeOverlaySmooth());
  document.getElementById("menu-backdrop")?.addEventListener("click", (ev) => {
    if (ev.target === ev.currentTarget) closeOverlaySmooth();
  });

  overlayHostEl.querySelectorAll<HTMLElement>("[data-menu-go]").forEach((el) => {
    el.onclick = () => {
      const target = el.dataset.menuGo as RouteId;
      closeOverlaySmooth();
      navigateTab(target);
    };
  });

  overlayHostEl.querySelectorAll<HTMLElement>("[data-menu-period]").forEach((el) => {
    el.onclick = () => {
      const [y, m] = el.dataset.menuPeriod!.split("-").map(Number);
      closeOverlaySmooth();
      void loadPeriod(y, m, "tab-soft-swap");
    };
  });

  document.getElementById("menu-go-today")?.addEventListener("click", () => {
    const [ty, tm] = getPeriodForDate(currentView.today, currentView.settings.cutoff_day);
    closeOverlaySmooth();
    void loadPeriod(ty, tm, "tab-soft-swap");
  });
  document.getElementById("menu-download-excel")?.addEventListener("click", () => {
    closeOverlaySmooth(() => void handleExportExcel(currentView));
  });
  document.getElementById("menu-share-excel")?.addEventListener("click", () => {
    closeOverlaySmooth(() => void handleShareExcel(currentView));
  });
  document.getElementById("menu-open-preview")?.addEventListener("click", () => {
    showExcelTable = true;
    closeOverlaySmooth();
    navigateTab("rekap");
    setTimeout(() => {
      document.querySelector(".excel-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 180);
  });
  document.getElementById("menu-logout")?.addEventListener("click", logoutToLogin);
}

function bindConfirmEvents(): void {
  if (!view || !confirmState) return;
  const currentView = view;
  const cs = confirmState;

  document.getElementById("confirm-close")?.addEventListener("click", () => closeOverlaySmooth());
  document.getElementById("confirm-cancel")?.addEventListener("click", () => closeOverlaySmooth());
  document.getElementById("confirm-backdrop")?.addEventListener("click", (ev) => {
    if (ev.target === ev.currentTarget) closeOverlaySmooth();
  });
  document.getElementById("confirm-ok")?.addEventListener("click", async () => {
    closeOverlaySmooth(async () => {
      try {
        if (cs.action === "reset_seed") {
          view = await resetToSeedData(2026, 12);
          hasPendingExport = true;
          activeTab = "home";
          renderScreen("tab-soft-swap");
          showToast("Data contoh Desember 2026 dimuat ulang");
        }
      } catch (err) {
        showToast(String(err), true);
      }
    });
  });
}

function bindDayModalEvents(): void {
  if (!view || !modalState || !overlayHostEl) return;
  const currentView = view;
  const ms = modalState;

  document.getElementById("modal-close")?.addEventListener("click", () => closeOverlaySmooth());
  document.getElementById("day-modal-backdrop")?.addEventListener("click", (ev) => {
    if (ev.target === ev.currentTarget) closeOverlaySmooth();
  });

  overlayHostEl.querySelectorAll<HTMLButtonElement>("[data-modal-mode]").forEach((btn) => {
    btn.onclick = () => {
      ms.mode = btn.dataset.modalMode as "checkout" | "manual";
      refreshDayModalInPlace();
    };
  });
  document.getElementById("modal-time-out")?.addEventListener("change", (ev) => {
    ms.jamPulang = (ev.target as HTMLInputElement).value;
    refreshDayModalInPlace();
  });
  document.getElementById("modal-time-in")?.addEventListener("input", (ev) => {
    ms.jamMasuk = (ev.target as HTMLInputElement).value;
  });
  document.getElementById("modal-ot-manual")?.addEventListener("input", (ev) => {
    ms.otManual = (ev.target as HTMLInputElement).value;
  });
  document.getElementById("modal-ot-manual")?.addEventListener("change", (ev) => {
    ms.otManual = (ev.target as HTMLInputElement).value;
    refreshDayModalInPlace();
  });
  document.getElementById("modal-note")?.addEventListener("input", (ev) => {
    ms.note = (ev.target as HTMLInputElement).value;
  });

  overlayHostEl.querySelectorAll<HTMLButtonElement>("[data-modal-preset]").forEach((btn) => {
    btn.onclick = () => {
      ms.jamPulang = btn.dataset.modalPreset!;
      refreshDayModalInPlace();
    };
  });
  overlayHostEl.querySelectorAll<HTMLButtonElement>("[data-modal-shift]").forEach((btn) => {
    btn.onclick = () => {
      ms.shiftCode = btn.dataset.modalShift!;
      refreshDayModalInPlace();
    };
  });
  overlayHostEl.querySelectorAll<HTMLButtonElement>("[data-modal-sabtu]").forEach((btn) => {
    btn.onclick = () => {
      ms.sabtuShift = btn.dataset.modalSabtu!;
      refreshDayModalInPlace();
    };
  });

  document.getElementById("modal-save")?.addEventListener("click", async () => {
    try {
      const isHol = ms.pd.day_kind !== "weekday";
      const isAbsent = ["S", "SKD", "I", "A"].includes(ms.shiftCode);
      view = await saveDayEntry(
        {
          date: ms.pd.date!,
          shift_code: isHol ? null : ms.shiftCode || null,
          sabtu_shift: isHol ? ms.sabtuShift || null : null,
          jam_masuk: isAbsent ? null : ms.jamMasuk || null,
          jam_pulang: !isAbsent && ms.mode === "checkout" ? ms.jamPulang : null,
          ot_hours:
            !isAbsent && ms.mode === "manual" ? Number(ms.otManual) || 0 : null,
          use_checkout_time: ms.mode === "checkout",
          note: ms.note,
        },
        currentView.active_period_year,
        currentView.active_period_month
      );
      hasPendingExport = true;
      notifyDeviceTodayLogged(ms.pd.date!);
      closeOverlaySmooth(() => {
        renderScreen("tab-soft-swap");
        showToast(`Tersimpan! Total ${formatRp(view!.summary.total_gaji)} • Excel sync`);
      });
    } catch (err) {
      showToast(String(err), true);
    }
  });

  document.getElementById("modal-delete")?.addEventListener("click", async () => {
    try {
      view = await deleteDayEntry(
        ms.pd.date!,
        currentView.active_period_year,
        currentView.active_period_month
      );
      hasPendingExport = true;
      closeOverlaySmooth(() => {
        renderScreen("tab-soft-swap");
        showToast("Catatan dihapus & Excel sync");
      });
    } catch (err) {
      showToast(String(err), true);
    }
  });
}

// Smooth Escape close for any open modal/drawer
window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && (menuOpen || aiOpen || modalState || confirmState)) {
    closeOverlaySmooth();
  }
});

window.addEventListener("hsri-notif-sync", () => {
  void flushPendingDeviceNotifEntries(true);
});

startDailyReminderLoop();

void (async () => {
  renderScreen("none");
  openSplash("onboarding");
  await loadPeriod(undefined, undefined, "none");
})();
