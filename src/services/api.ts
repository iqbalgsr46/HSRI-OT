import { invoke } from "@tauri-apps/api/core";
import type {
  AiHabitInsight,
  AiReminderSettings,
  AiResponse,
  ExportInfo,
  HolidayItem,
  OtPreview,
  PeriodView,
  Profile,
  RemoteAiSettings,
  SaveDayInput,
  Settings,
} from "../types/models";
import { computeLocalAiInsight, runBrowserLocalAi } from "./local-ai";
import {
  mockDeleteDayEntry,
  mockGetPeriodView,
  mockPreviewOt,
  mockQuickFill,
  mockResetSeed,
  mockSaveDayEntry,
  mockUpdateSettings,
} from "./mock-store";

declare global {
  interface Window {
    HsriAndroid?: {
      saveExcelToDownloads(fileName: string, base64Data: string): string;
      shareExcel(fileName: string, base64Data: string): string;
      configureSmartReminder?(
        enabled: boolean,
        hour: number,
        minute: number,
        followupEnabled: boolean,
        followupMinutes: number
      ): string;
      sendTestSmartNotification?(): string;
      notifyTodayLogged?(dateStr: string): string;
      consumePendingNotifEntries?(): string;
      configureRemoteAi?(
        enabled: boolean,
        endpoint: string,
        apiKey: string,
        model: string
      ): string;
      openBatterySettings?(): string;
    };
  }
}

export function isAndroidBridgeAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.HsriAndroid?.configureSmartReminder);
}

export function syncSmartReminderToDevice(reminder: AiReminderSettings): void {
  const [h, m] = reminder.time.split(":").map((n) => Number(n) || 0);
  window.HsriAndroid?.configureSmartReminder?.(
    reminder.enabled,
    h,
    m,
    reminder.followupEnabled,
    reminder.followupMinutes
  );
}

export function triggerDeviceTestNotification(): string | null {
  if (!window.HsriAndroid?.sendTestSmartNotification) return null;
  return window.HsriAndroid.sendTestSmartNotification();
}

export function notifyDeviceTodayLogged(dateStr: string): void {
  window.HsriAndroid?.notifyTodayLogged?.(dateStr);
}

export function consumeDevicePendingNotifEntries(): SaveDayInput[] {
  const raw = window.HsriAndroid?.consumePendingNotifEntries?.();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SaveDayInput[]) : [];
  } catch {
    return [];
  }
}

export function openDeviceBatterySettings(): void {
  window.HsriAndroid?.openBatterySettings?.();
}

export function syncRemoteAiToDevice(remote: RemoteAiSettings): void {
  window.HsriAndroid?.configureRemoteAi?.(
    remote.enabled,
    remote.endpoint,
    remote.apiKey,
    remote.model
  );
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

export async function getPeriodView(year?: number, month?: number): Promise<PeriodView> {
  if (!isTauriRuntime()) return mockGetPeriodView(year, month);
  return invoke<PeriodView>("get_period_view", { year, month });
}

export async function previewOtFromCheckout(
  date: string,
  jamMasuk: string | null,
  jamPulang: string
): Promise<OtPreview> {
  if (!isTauriRuntime()) return mockPreviewOt(date, jamMasuk, jamPulang);
  return invoke<OtPreview>("preview_ot_from_checkout", { date, jamMasuk, jamPulang });
}

export async function saveDayEntry(
  input: SaveDayInput,
  viewYear: number,
  viewMonth: number
): Promise<PeriodView> {
  if (!isTauriRuntime()) return mockSaveDayEntry(input, viewYear, viewMonth);
  return invoke<PeriodView>("save_day_entry", { input, viewYear, viewMonth });
}

export async function deleteDayEntry(
  date: string,
  viewYear: number,
  viewMonth: number
): Promise<PeriodView> {
  if (!isTauriRuntime()) return mockDeleteDayEntry(date, viewYear, viewMonth);
  return invoke<PeriodView>("delete_day_entry", { date, viewYear, viewMonth });
}

export async function quickFillMissingWorkdays(
  year: number,
  month: number,
  jamPulang: string,
  upToDate: string | null
): Promise<PeriodView> {
  if (!isTauriRuntime()) return mockQuickFill(year, month, jamPulang, upToDate);
  return invoke<PeriodView>("quick_fill_missing_workdays", {
    year,
    month,
    jamPulang,
    upToDate,
  });
}

export async function updateProfileAndSettings(
  profile: Profile,
  settings: Settings,
  customHolidays: HolidayItem[],
  viewYear: number,
  viewMonth: number
): Promise<PeriodView> {
  if (!isTauriRuntime()) {
    return mockUpdateSettings(profile, settings, customHolidays, viewYear, viewMonth);
  }
  return invoke<PeriodView>("update_profile_and_settings", {
    profile,
    settings,
    customHolidays,
    viewYear,
    viewMonth,
  });
}

export async function resetToSeedData(viewYear: number, viewMonth: number): Promise<PeriodView> {
  if (!isTauriRuntime()) return mockResetSeed(viewYear, viewMonth);
  return invoke<PeriodView>("reset_to_seed_data", { viewYear, viewMonth });
}

export async function askLocalAi(view: PeriodView, message: string): Promise<AiResponse> {
  if (!isTauriRuntime()) return runBrowserLocalAi(view, message);
  return invoke<AiResponse>("ai_chat", {
    year: view.active_period_year,
    month: view.active_period_month,
    message,
  });
}

export async function getLocalAiInsight(view: PeriodView): Promise<AiHabitInsight> {
  if (!isTauriRuntime()) return computeLocalAiInsight(view);
  return invoke<AiHabitInsight>("ai_daily_insight", {
    year: view.active_period_year,
    month: view.active_period_month,
  });
}

function triggerBlobDownload(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Unduh file `.xlsx` ASLI di semua platform:
 * - Android APK: Rust `rust_xlsxwriter` -> `MediaStore.Downloads/Absensi_PT_HSRI/`
 * - Desktop Tauri: Rust `rust_xlsxwriter` -> `Downloads/Absensi_PT_HSRI/` + blob fallback
 * - Preview Browser (`localhost:4173`): lazy `exceljs` -> download `.xlsx` asli identik HR PT HSRI
 */
export async function downloadPeriodExcel(view: PeriodView): Promise<{
  info: ExportInfo;
  message: string;
}> {
  if (isTauriRuntime()) {
    const info = await invoke<ExportInfo>("export_excel_now", {
      year: view.active_period_year,
      month: view.active_period_month,
    });
    const [fileName, base64] = await invoke<[string, string]>("get_excel_base64", {
      year: view.active_period_year,
      month: view.active_period_month,
    });
    if (window.HsriAndroid) {
      const res = window.HsriAndroid.saveExcelToDownloads(fileName, base64);
      if (res.startsWith("ERROR:")) throw new Error(res.slice(6));
      info.file_path = res.replace(/^OK:/, "");
      return { info, message: `Tersimpan di ${info.file_path}` };
    }
    const bytes = base64ToBytes(base64);
    triggerBlobDownload(
      fileName,
      new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    );
    return { info, message: `File Excel diunduh: ${fileName}` };
  }

  const { generateBrowserXlsx } = await import("./browser-excel");
  const { fileName, bytes, blob } = await generateBrowserXlsx(view);
  triggerBlobDownload(fileName, blob);
  const nowStr = new Date().toLocaleString("id-ID", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return {
    info: {
      file_name: fileName,
      file_path: `Folder Downloads browser (${fileName})`,
      updated_at: nowStr,
      size_bytes: bytes.byteLength,
      auto_saved: false,
    },
    message: `File .xlsx asli diunduh: ${fileName}`,
  };
}

/**
 * Bagikan file `.xlsx` ASLI:
 * - Android APK: native `FileProvider` Share Sheet (WhatsApp, Excel, Google Drive)
 * - Browser: Web Share API jika mendukung file, atau fallback download `.xlsx` asli
 */
export async function sharePeriodExcel(view: PeriodView): Promise<{
  info: ExportInfo | null;
  message: string;
}> {
  if (isTauriRuntime()) {
    const [fileName, base64] = await invoke<[string, string]>("get_excel_base64", {
      year: view.active_period_year,
      month: view.active_period_month,
    });
    if (window.HsriAndroid) {
      const res = window.HsriAndroid.shareExcel(fileName, base64);
      if (res.startsWith("ERROR:")) throw new Error(res.slice(6));
      return { info: null, message: "Membuka menu bagikan Excel..." };
    }
    const bytes = base64ToBytes(base64);
    triggerBlobDownload(
      fileName,
      new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    );
    return { info: null, message: `File diunduh: ${fileName}` };
  }

  const { generateBrowserXlsx } = await import("./browser-excel");
  const { fileName, bytes, blob } = await generateBrowserXlsx(view);
  const file = new File([blob], fileName, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: fileName,
      text: `Absensi & Lembur PT HSRI — ${view.summary.period_label}`,
      files: [file],
    });
    return { info: null, message: `Berhasil dibagikan: ${fileName}` };
  }

  triggerBlobDownload(fileName, blob);
  return {
    info: {
      file_name: fileName,
      file_path: `Folder Downloads browser (${fileName})`,
      updated_at: new Date().toLocaleTimeString("id-ID"),
      size_bytes: bytes.byteLength,
      auto_saved: false,
    },
    message: `Browser belum mendukung Share langsung — file ${fileName} diunduh`,
  };
}
