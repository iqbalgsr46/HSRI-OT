import { MONTH_NAMES_ID } from "./constants";

export function formatRp(value: number): string {
  return "Rp " + Math.round(value).toLocaleString("id-ID");
}

export function formatHours(hours: number): string {
  if (Math.abs(hours - Math.round(hours)) < 1e-6) {
    return String(Math.round(hours));
  }
  return hours.toFixed(1);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function escapeAttr(input: string): string {
  return escapeHtml(input);
}

export function columnIndexToLetter(index: number): string {
  let n = index;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function sanitizeFilePart(input: string): string {
  let out = "";
  for (const ch of input.trim()) {
    if (/[A-Za-z0-9]/.test(ch)) {
      out += ch;
    } else if ((ch === " " || ch === "-" || ch === "_") && !out.endsWith("_")) {
      out += "_";
    }
  }
  return out.replace(/^_+|_+$/g, "");
}

/** Sama persis dengan Rust `excel::export_file_name`: Absensi_PT_HSRI_Desember_2026_KARYAWAN_CONTOH.xlsx */
export function buildExportFileName(nama: string, year: number, month: number): string {
  const mRaw = MONTH_NAMES_ID[month - 1] ?? "BULAN";
  const mTitle = mRaw.charAt(0) + mRaw.slice(1).toLowerCase();
  const safeName = sanitizeFilePart(nama) || "Karyawan";
  return `Absensi_PT_HSRI_${mTitle}_${year}_${safeName}.xlsx`;
}

export function getPeriodForDate(dateStr: string, cutoffDay: number): [number, number] {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (d > cutoffDay) {
    return m === 12 ? [y + 1, 1] : [y, m + 1];
  }
  return [y, m];
}
