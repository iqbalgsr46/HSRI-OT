import type { PeriodDay, Settings } from "../types/models";
import { formatHours } from "./format";

export interface LocalOtResult {
  hours: number;
  pay: number;
  isHol: boolean;
  explain: string;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function roundOvertimeMinutes(
  minutes: number,
  mode: Settings["rounding_mode"]
): number {
  if (minutes <= 0) return 0;
  const hours = minutes / 60;
  if (mode === "half_hour") return Math.floor(hours * 2 + 1e-9) / 2;
  if (mode === "nearest_hour") return Math.round(hours);
  return Math.floor(hours + 1e-9);
}

/** Preview instan sisi klien — cerminan logika Rust `period::calculate_ot_preview`. */
export function computeLocalOtPreview(
  pd: PeriodDay | undefined,
  jamPulang: string,
  settings: Settings
): LocalOtResult {
  const isHol = pd ? pd.day_kind !== "weekday" : false;
  const inStr = settings.jam_masuk_normal;
  const inMin = parseTimeToMinutes(inStr);
  let outMin = parseTimeToMinutes(jamPulang || settings.default_jam_pulang);
  if (outMin < inMin) outMin += 1440;

  let hours = 0;
  let explain = "";

  if (isHol) {
    const gross = outMin - inMin;
    const deduct = gross > 240 ? settings.istirahat_libur_menit : 0;
    hours = roundOvertimeMinutes(gross - deduct, settings.rounding_mode);
    explain =
      deduct > 0
        ? `Libur: ${inStr}–${jamPulang} dikurangi ${deduct} mnt istirahat = ${formatHours(hours)} jam`
        : `Libur: ${inStr}–${jamPulang} = ${formatHours(hours)} jam`;
  } else {
    const startMin = parseTimeToMinutes(settings.jam_pulang_mulai_ot);
    const effectiveStart = outMin >= 1440 && startMin < inMin ? startMin + 1440 : startMin;
    hours = roundOvertimeMinutes(outMin - effectiveStart, settings.rounding_mode);
    explain = `Biasa: pulang ${jamPulang} − mulai OT ${settings.jam_pulang_mulai_ot} = ${formatHours(hours)} jam`;
  }

  const rate = isHol ? settings.tarif_ot_libur : settings.tarif_ot_biasa;
  return { hours, pay: hours * rate, isHol, explain };
}
