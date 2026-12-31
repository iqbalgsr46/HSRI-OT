import type {
  AiChatMessage,
  AiHabitInsight,
  AiProposedAction,
  AiReminderSettings,
  AiResponse,
  DayKind,
  PeriodView,
  RemoteAiSettings,
} from "../types/models";
import { MONTH_SHORT_ID, WEEKDAY_FULL_ID } from "../utils/constants";
import { formatHours, formatRp } from "../utils/format";
import { computeLocalOtPreview } from "../utils/overtime";
import { mockPreviewOt } from "./mock-store";

const AI_CHAT_KEY = "hsri_ot_local_ai_chat_v1";
const AI_REMINDER_KEY = "hsri_ot_local_ai_reminder_v1";
const AI_NOTIFIED_DATE_KEY = "hsri_ot_local_ai_last_notified_v1";
const AI_REMOTE_KEY = "hsri_ot_remote_ai_v1";

export const DEFAULT_REMOTE_AI_ENDPOINT = "";

export function loadRemoteAiSettings(): RemoteAiSettings {
  try {
    const raw = localStorage.getItem(AI_REMOTE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RemoteAiSettings>;
      return {
        enabled: Boolean(parsed.enabled),
        endpoint:
          typeof parsed.endpoint === "string" && parsed.endpoint.trim()
            ? parsed.endpoint.trim()
            : DEFAULT_REMOTE_AI_ENDPOINT,
        apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "",
        model:
          typeof parsed.model === "string" && parsed.model.trim()
            ? parsed.model.trim()
            : "qwen3-4b-instruct-2507",
      };
    }
  } catch {
    // Fallback default
  }
  return {
    enabled: false,
    endpoint: DEFAULT_REMOTE_AI_ENDPOINT,
    apiKey: "",
    model: "qwen3-4b-instruct-2507",
  };
}

export function saveRemoteAiSettings(cfg: RemoteAiSettings): void {
  localStorage.setItem(AI_REMOTE_KEY, JSON.stringify(cfg));
}

export function shouldRouteToRemoteLlm(localRes: AiResponse, text: string): boolean {
  if (localRes.action) return false;
  const lower = text.trim().toLowerCase();
  if (!lower) return false;
  // Exact quick stats questions stay instant offline; everything open-ended goes to Qwen3-4B!
  const isStrictQuickStat =
    /^(total gaji|gaji berapa|hari kosong|prediksi tutup buku|lembur paling lama|sisa hari tutup buku|tarif lembur)\??$/.test(
      lower
    );
  return !isStrictQuickStat;
}

export async function askRemoteServerAi(
  view: PeriodView,
  history: AiChatMessage[],
  userText: string,
  remote: RemoteAiSettings,
  onDelta?: (partialText: string) => void
): Promise<string> {
  const { profile, summary, settings } = view;
  // Compact system prompt (~75 tokens instead of ~400!) for fast mobile CPU prompt eval
  const systemPrompt =
    `Asisten AI bahasa Indonesia milik ${profile.nama} (${profile.sub}). Jawab ringkas, jelas, natural. ` +
    `Data ${summary.period_label} (tutup tgl ${settings.cutoff_day}, hari ini ${view.today}): ` +
    `Pokok ${formatRp(summary.gaji_pokok)}, OT biasa ${formatHours(summary.ot_biasa_jam)}j (${formatRp(settings.tarif_ot_biasa)}/j), ` +
    `OT libur ${formatHours(summary.ot_libur_jam)}j (${formatRp(settings.tarif_ot_libur)}/j), ` +
    `Total ${formatRp(summary.total_gaji)}, ${summary.workdays_missing} hari kosong.`;

  // Keep only last 2 messages for snappy prompt eval on mobile CPU
  const recent = history
    .filter((m) => m.source !== "loading" && (m.role === "user" || m.role === "ai"))
    .slice(-2)
    .map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text.slice(0, 280),
    }));

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 120_000);
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (remote.apiKey) {
      headers.Authorization = `Bearer ${remote.apiKey}`;
    }
    const useStream = Boolean(onDelta);
    const resp = await fetch(remote.endpoint, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: remote.model || "qwen3-4b-instruct-2507",
        messages: [
          { role: "system", content: systemPrompt },
          ...recent,
          { role: "user", content: userText },
        ],
        max_tokens: 240,
        temperature: 0.5,
        stream: useStream,
      }),
    });
    if (!resp.ok) {
      if (resp.status === 401) throw new Error("API Key salah / belum sesuai");
      if (resp.status === 502 || resp.status === 504) throw new Error("Server AI sedang memuat ulang");
      throw new Error(`HTTP ${resp.status}`);
    }

    if (useStream && resp.body) {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let full = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const piece = parsed.choices?.[0]?.delta?.content;
            if (piece) {
              full += piece;
              onDelta?.(full);
            }
          } catch {
            // Skip partial chunk cleanly
          }
        }
      }
      const finalText = full.trim();
      if (!finalText) throw new Error("Jawaban kosong dari server LLM");
      return finalText;
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("Jawaban kosong dari server LLM");
    return content;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function loadAiChatHistory(): AiChatMessage[] {
  try {
    const raw = localStorage.getItem(AI_CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-30) : [];
  } catch {
    return [];
  }
}

export function saveAiChatHistory(messages: AiChatMessage[]): void {
  try {
    localStorage.setItem(AI_CHAT_KEY, JSON.stringify(messages.slice(-30)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearAiChatHistory(): void {
  localStorage.removeItem(AI_CHAT_KEY);
}

export function loadAiReminderSettings(): AiReminderSettings {
  try {
    const raw = localStorage.getItem(AI_REMINDER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiReminderSettings>;
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : true,
        time: typeof parsed.time === "string" && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : "21:00",
        followupEnabled: parsed.followupEnabled !== undefined ? Boolean(parsed.followupEnabled) : true,
        followupMinutes:
          typeof parsed.followupMinutes === "number" && parsed.followupMinutes >= 15
            ? Math.min(180, Math.round(parsed.followupMinutes))
            : 45,
      };
    }
  } catch {
    // Fallback default
  }
  return { enabled: true, time: "21:00", followupEnabled: true, followupMinutes: 45 };
}

export function saveAiReminderSettings(settings: AiReminderSettings): void {
  localStorage.setItem(AI_REMINDER_KEY, JSON.stringify(settings));
}

export function wasReminderShownToday(today: string): boolean {
  return localStorage.getItem(AI_NOTIFIED_DATE_KEY) === today;
}

export function markReminderShownToday(today: string): void {
  localStorage.setItem(AI_NOTIFIED_DATE_KEY, today);
}

function parseIso(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toIso(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatDateId(dt: Date): string {
  return `${WEEKDAY_FULL_ID[dt.getDay()]}, ${dt.getDate()} ${MONTH_SHORT_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

function parseMonthName(tok: string): number | null {
  switch (tok) {
    case "jan": case "januari": return 1;
    case "feb": case "februari": return 2;
    case "mar": case "maret": return 3;
    case "apr": case "april": return 4;
    case "mei": return 5;
    case "jun": case "juni": return 6;
    case "jul": case "juli": return 7;
    case "agu": case "ags": case "agustus": return 8;
    case "sep": case "sept": case "september": return 9;
    case "okt": case "oktober": return 10;
    case "nov": case "november": return 11;
    case "des": case "desember": return 12;
    default: return null;
  }
}

function parseWeekdayName(tok: string): number | null {
  switch (tok) {
    case "minggu": case "min": case "ahad": return 0;
    case "senin": case "sen": return 1;
    case "selasa": case "sel": return 2;
    case "rabu": case "rab": return 3;
    case "kamis": case "kam": return 4;
    case "jumat": case "jum'at": case "jum": return 5;
    case "sabtu": case "sab": return 6;
    default: return null;
  }
}

function tokenize(lower: string): string[] {
  return lower
    .split(/[\s,;?!]+/)
    .filter(Boolean);
}

function pickDayInCycle(
  day: number,
  explicitMonth: number | null,
  activeY: number,
  activeM: number,
  cutoffDay: number
): Date | null {
  const prevY = activeM === 1 ? activeY - 1 : activeY;
  const prevM = activeM === 1 ? 12 : activeM - 1;
  const nextY = activeM === 12 ? activeY + 1 : activeY;
  const nextM = activeM === 12 ? 1 : activeM + 1;

  let y = activeY;
  let m = activeM;
  if (explicitMonth !== null) {
    m = explicitMonth;
    if (explicitMonth === prevM) y = prevY;
    else if (explicitMonth === nextM) y = nextY;
  } else if (day > cutoffDay) {
    y = prevY;
    m = prevM;
  }
  const dt = new Date(y, m - 1, day);
  if (dt.getMonth() !== m - 1 || dt.getDate() !== day) return null;
  return dt;
}

function resolveDate(
  lower: string,
  tokens: string[],
  view: PeriodView
): Date {
  const today = parseIso(view.today);
  const isoMatch = lower.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }
  if (lower.includes("kemarin") || lower.includes("kemaren") || lower.includes("kmrn")) {
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  }
  if (lower.includes("besok") || lower.includes("bsk")) {
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  }
  if (
    lower.includes("hari ini") ||
    lower.includes("hr ini") ||
    lower.includes("sekarang") ||
    lower.includes("skrg") ||
    lower.includes("tadi")
  ) {
    return today;
  }

  for (let i = 0; i < tokens.length; i++) {
    if ((tokens[i] === "tgl" || tokens[i] === "tanggal") && i + 1 < tokens.length) {
      const day = Number(tokens[i + 1].replace(/\.$/, ""));
      if (Number.isInteger(day) && day >= 1 && day <= 31) {
        const expM = tokens[i + 2] ? parseMonthName(tokens[i + 2]) : null;
        const dt = pickDayInCycle(day, expM, view.active_period_year, view.active_period_month, view.settings.cutoff_day);
        if (dt) return dt;
      }
    }
    if (i + 1 < tokens.length && /^\d{1,2}$/.test(tokens[i])) {
      const day = Number(tokens[i]);
      const expM = parseMonthName(tokens[i + 1]);
      if (expM !== null && day >= 1 && day <= 31) {
        const dt = pickDayInCycle(day, expM, view.active_period_year, view.active_period_month, view.settings.cutoff_day);
        if (dt) return dt;
      }
    }
  }

  for (const tok of tokens) {
    const wd = parseWeekdayName(tok);
    if (wd !== null) {
      for (let off = 0; off < 7; off++) {
        const cand = new Date(today.getFullYear(), today.getMonth(), today.getDate() - off);
        if (cand.getDay() === wd) return cand;
      }
    }
  }

  return today;
}

function parseHourWithContext(rawH: number, rawM: number, lower: string): string | null {
  if (rawM > 59 || rawH > 24 || rawH < 0) return null;
  const hasPagi = lower.includes("pagi");
  const hasMalam = lower.includes("malam") || lower.includes("mlm") || lower.includes("malem");
  const hasSore = lower.includes("sore");
  const hasSiang = lower.includes("siang");

  let h = rawH;
  if (h === 24) h = 0;
  else if (h === 12 && hasMalam) h = 0;
  else if (h >= 1 && h <= 11) {
    if (hasMalam || hasSore) h += 12;
    else if (hasSiang && h <= 4) h += 12;
    else if (!hasPagi && h >= 5 && h <= 11) h += 12;
  }
  if (h > 23) return null;
  return `${String(h).padStart(2, "0")}:${String(rawM).padStart(2, "0")}`;
}

function parseCheckoutTime(lower: string, tokens: string[]): string | null {
  for (let i = 0; i < tokens.length; i++) {
    if (["setengah", "stgh"].includes(tokens[i])) {
      const nextNum = Number(tokens[i + 1]);
      if (Number.isInteger(nextNum) && nextNum >= 1 && nextNum <= 24) {
        const adj = nextNum === 1 ? 12 : nextNum - 1;
        return parseHourWithContext(adj, 30, lower);
      }
    }
  }

  for (const tok of tokens) {
    const clean = tok.replace(/^[^\d]+|[^\d]+$/g, "");
    const m = clean.match(/^(\d{1,2})[:.](\d{2})$/);
    if (m) {
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (h <= 23 && min <= 59) return parseHourWithContext(h, min, lower);
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    if (["jam", "pukul", "plg", "pulang", "keluar", "balik", "selesai"].includes(tokens[i])) {
      let j = i + 1;
      if (tokens[j] === "jam") j++;
      const raw = tokens[j]?.replace(/\.$/, "");
      if (raw && /^\d{1,2}$/.test(raw)) {
        const nextWord = tokens[j + 1] || "";
        if (["jam", "j", "hr", "hari", "menit", "mnt"].includes(nextWord)) continue;
        const h = Number(raw);
        if (h <= 24) return parseHourWithContext(h, 0, lower);
      }
    }
  }

  return null;
}

function parseExplicitOtHours(tokens: string[]): number | null {
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i].replace(",", ".");
    if (raw.endsWith("j")) {
      const val = Number(raw.slice(0, -1));
      if (!Number.isNaN(val) && val > 0 && val <= 24) return val;
    }
    const val = Number(raw);
    if (!Number.isNaN(val) && val > 0 && val <= 24) {
      const next = tokens[i + 1] || "";
      const prev = tokens[i - 1] || "";
      if (["jam", "j"].includes(next) && prev !== "jam" && prev !== "pukul") {
        return val;
      }
    }
  }
  return null;
}

function parseShiftCode(lower: string, tokens: string[]): string | null {
  for (const tok of tokens) {
    if (tok === "x1" || tok === "x2" || tok === "x3") return tok;
  }
  if (lower.includes("shift 1") || lower.includes("s1")) return "x1";
  if (lower.includes("shift 2") || lower.includes("s2")) return "x2";
  if (lower.includes("shift 3") || lower.includes("s3")) return "x3";
  return null;
}

function parseAbsence(lower: string, tokens: string[]): { code: string; label: string; note: string } | null {
  let code = "";
  let label = "";
  if (tokens.includes("skd")) {
    code = "SKD"; label = "SKD (Surat Dokter)";
  } else if (tokens.includes("sakit")) {
    code = "S"; label = "Sakit";
  } else if (tokens.includes("izin") || tokens.includes("ijin")) {
    code = "I"; label = "Izin";
  } else if (tokens.some((t) => ["alfa", "alpha", "bolos"].includes(t))) {
    code = "A"; label = "Alfa";
  } else if (lower.includes("tidak masuk") || lower.includes("ga masuk") || lower.includes("gak masuk")) {
    code = "I"; label = "Izin";
  } else {
    return null;
  }

  const skip = new Set([
    "hari", "ini", "hr", "kemarin", "kmrn", "kemaren", "besok", "bsk",
    "tgl", "tanggal", "sakit", "skd", "izin", "ijin", "alfa", "alpha",
    "bolos", "tidak", "ga", "gak", "masuk", "saya", "aku", "gue", "gw",
    "tolong", "catat", "isi", "karena", "krn", "soalnya", "ya", "dong",
    "senin", "selasa", "rabu", "kamis", "jumat", "sabtu", "minggu",
  ]);
  const noteParts = tokens.filter((t) => !skip.has(t) && !/^\d+$/.test(t) && parseMonthName(t) === null);
  return { code, label, note: noteParts.join(" ") };
}

export function computeLocalAiInsight(view: PeriodView): AiHabitInsight {
  const { days, summary, settings } = view;
  const counts = new Map<string, number>();
  let otSum = 0;
  let otCnt = 0;

  for (const d of days) {
    if (d.day_kind === "weekday" && d.entry && d.entry.ot_biasa > 0) {
      otSum += d.entry.ot_biasa;
      otCnt++;
      if (d.entry.jam_pulang) {
        counts.set(d.entry.jam_pulang, (counts.get(d.entry.jam_pulang) || 0) + 1);
      }
    }
  }

  let typicalCheckout = settings.default_jam_pulang;
  let bestCount = 0;
  counts.forEach((cnt, time) => {
    if (cnt > bestCount) {
      bestCount = cnt;
      typicalCheckout = time;
    }
  });

  const avgWeekdayOt =
    otCnt > 0
      ? Math.round((otSum / otCnt) * 10) / 10
      : Math.max(0, computeLocalOtPreview(undefined, typicalCheckout, settings).hours || 4);

  const todayDt = parseIso(view.today);
  const lastDateStr = [...days].reverse().find((d) => d.date)?.date || view.today;
  const endDt = parseIso(lastDateStr);
  const diffDays = Math.max(0, Math.round((endDt.getTime() - todayDt.getTime()) / 86_400_000));

  const extraOt = summary.workdays_missing * avgWeekdayOt;
  const projectedOtHours = summary.total_ot_jam + extraOt;
  const projectedTotalGaji = summary.total_gaji + extraOt * settings.tarif_ot_biasa;

  const headline =
    otCnt > 0
      ? `Pola pulang favorit ${typicalCheckout} · rata-rata ${formatHours(avgWeekdayOt)}j/hari`
      : `Target default pulang ${typicalCheckout} · siap mencatat`;

  const subline =
    summary.workdays_missing > 0
      ? `Sisa ${summary.workdays_missing} hari kerja kosong · estimasi tutup buku ${formatRp(projectedTotalGaji)}`
      : `Semua hari kerja terisi · tutup buku dalam ${diffDays} hari`;

  return {
    typical_checkout: typicalCheckout,
    avg_weekday_ot: avgWeekdayOt,
    filled_days: summary.days_filled,
    missing_days: summary.workdays_missing,
    days_to_cutoff: diffDays,
    projected_ot_hours: projectedOtHours,
    projected_total_gaji: projectedTotalGaji,
    headline,
    subline,
  };
}

export function runBrowserLocalAi(view: PeriodView, message: string): AiResponse {
  const raw = message.trim();
  const lower = raw.toLowerCase();
  const tokens = tokenize(lower);
  const { summary, settings, days } = view;
  const insight = computeLocalAiInsight(view);

  if (!raw) {
    return {
      reply: `Tulis perintah singkat seperti "pulang jam 9", "kemarin sakit", atau tanya "total gaji bulan ini?".`,
      action: null,
      suggestions: ["Pulang jam 9", "Total gaji?", "Hari kosong?", "Prediksi tutup buku"],
      insight,
    };
  }

  // 1. Delete / Cancel intent
  const hasDelete =
    tokens.some((t) => ["hapus", "batalin", "batalkan", "kosongin"].includes(t)) ||
    (lower.includes("reset") && !lower.includes("data awal") && !lower.includes("semua"));
  if (hasDelete) {
    const dt = resolveDate(lower, tokens, view);
    const ds = toIso(dt);
    const dateLabel = formatDateId(dt);
    const existing = days.find((d) => d.date === ds)?.entry;
    if (!existing) {
      return {
        reply: `Tidak ada catatan tersimpan untuk ${dateLabel}.`,
        action: null,
        suggestions: ["Hari kosong?", "Total gaji?"],
        insight,
      };
    }
    return {
      reply: `Siap, mau menghapus catatan absensi & lembur pada ${dateLabel}?`,
      action: {
        kind: "delete_entry",
        label: "Hapus Catatan",
        summary: `Kosongkan entri ${dateLabel}`,
        save_input: null,
        delete_date: ds,
        target_tab: null,
        date_label: dateLabel,
        ot_hours: null,
        estimated_pay: null,
        is_holiday_rate: null,
      },
      suggestions: ["Total gaji?", "Hari kosong?"],
      insight,
    };
  }

  // 2. Absence status intent
  const absence = parseAbsence(lower, tokens);
  if (absence) {
    const dt = resolveDate(lower, tokens, view);
    const ds = toIso(dt);
    const dateLabel = formatDateId(dt);
    const pd = days.find((d) => d.date === ds);
    const isHol = pd ? pd.day_kind !== "weekday" : dt.getDay() === 0 || dt.getDay() === 6;
    const noteDesc = absence.note ? ` · Catatan: ${absence.note}` : "";
    return {
      reply: `Oke, saya siapkan status ${absence.label} (${absence.code}) untuk ${dateLabel}${noteDesc}.`,
      action: {
        kind: "save_entry",
        label: "Simpan Status",
        summary: `${dateLabel} · Status ${absence.code}${noteDesc}`,
        save_input: {
          date: ds,
          shift_code: isHol ? null : absence.code,
          sabtu_shift: isHol ? absence.code : null,
          jam_masuk: null,
          jam_pulang: null,
          ot_hours: 0,
          use_checkout_time: false,
          note: absence.note,
        },
        delete_date: null,
        target_tab: null,
        date_label: dateLabel,
        ot_hours: 0,
        estimated_pay: 0,
        is_holiday_rate: isHol,
      },
      suggestions: ["Total gaji?", "Hari kosong?"],
      insight,
    };
  }

  // 3. Checkout / Direct OT hours intent
  const hasLogVerb = tokens.some((t) =>
    ["pulang", "plg", "keluar", "balik", "selesai", "catat", "isi", "masuk"].includes(t)
  );
  const explicitHours = parseExplicitOtHours(tokens);
  const parsedCheckout =
    hasLogVerb || lower.includes("jam ") || lower.includes(":") || lower.includes("setengah")
      ? parseCheckoutTime(lower, tokens)
      : null;

  if (
    explicitHours !== null &&
    !hasLogVerb &&
    parsedCheckout === null &&
    !lower.includes("berapa") &&
    !lower.includes("total")
  ) {
    const dt = resolveDate(lower, tokens, view);
    const ds = toIso(dt);
    const dateLabel = formatDateId(dt);
    const pd = days.find((d) => d.date === ds);
    const isHol = pd ? pd.day_kind !== "weekday" : dt.getDay() === 0 || dt.getDay() === 6;
    const rate = isHol ? settings.tarif_ot_libur : settings.tarif_ot_biasa;
    const pay = explicitHours * rate;
    const shift = parseShiftCode(lower, tokens) || settings.default_shift;
    const kindTag = pd?.holiday_name
      ? `Libur ${pd.holiday_name}`
      : isHol
        ? "Tarif Libur"
        : "Hari Biasa";
    return {
      reply: `Siap! Lembur ${formatHours(explicitHours)} jam (${kindTag}) untuk ${dateLabel} → +${formatRp(pay)}. Ketuk Simpan untuk memasukkan ke absensi & Excel.`,
      action: {
        kind: "save_entry",
        label: "Simpan Lembur",
        summary: `${dateLabel} · ${formatHours(explicitHours)} jam (${kindTag})`,
        save_input: {
          date: ds,
          shift_code: isHol ? null : shift,
          sabtu_shift: null,
          jam_masuk: settings.jam_masuk_normal,
          jam_pulang: null,
          ot_hours: explicitHours,
          use_checkout_time: false,
          note: "",
        },
        delete_date: null,
        target_tab: null,
        date_label: dateLabel,
        ot_hours: explicitHours,
        estimated_pay: pay,
        is_holiday_rate: isHol,
      },
      suggestions: ["Total gaji?", "Hari kosong?"],
      insight,
    };
  }

  if (parsedCheckout) {
    const dt = resolveDate(lower, tokens, view);
    const ds = toIso(dt);
    const dateLabel = formatDateId(dt);
    const shift = parseShiftCode(lower, tokens) || settings.default_shift;
    const prev = mockPreviewOt(ds, settings.jam_masuk_normal, parsedCheckout);
    const pd = days.find((d) => d.date === ds);
    const isHol = prev.is_holiday_rate;
    const kindNote = pd?.holiday_name
      ? ` • Libur ${pd.holiday_name}`
      : isHol
        ? " • Tarif Libur"
        : "";
    return {
      reply: `Terbaca pulang jam ${parsedCheckout} pada ${dateLabel}${kindNote}. Estimasi lembur ${formatHours(prev.ot_hours)} jam (+${formatRp(prev.estimated_pay)}). Tekan Simpan untuk langsung sync ke Excel.`,
      action: {
        kind: "save_entry",
        label: "Simpan ke Absensi",
        summary: `${dateLabel} · ${isHol ? "" : `Shift ${shift} · `}Pulang ${parsedCheckout}`,
        save_input: {
          date: ds,
          shift_code: isHol ? null : shift,
          sabtu_shift: null,
          jam_masuk: settings.jam_masuk_normal,
          jam_pulang: parsedCheckout,
          ot_hours: null,
          use_checkout_time: true,
          note: "",
        },
        delete_date: null,
        target_tab: null,
        date_label: dateLabel,
        ot_hours: prev.ot_hours,
        estimated_pay: prev.estimated_pay,
        is_holiday_rate: isHol,
      },
      suggestions: ["Total gaji?", "Prediksi tutup buku"],
      insight,
    };
  }

  // 4. Export Excel intent
  if (
    lower.includes("export") ||
    lower.includes("ekspor") ||
    lower.includes("unduh") ||
    lower.includes("download") ||
    lower.includes("excel") ||
    lower.includes("xlsx")
  ) {
    return {
      reply: `File Excel ${summary.period_label} siap dibuat langsung offline (${formatHours(summary.total_ot_jam)} jam OT · ${formatRp(summary.total_gaji)}).`,
      action: {
        kind: "export_excel",
        label: "Unduh .xlsx",
        summary: `Export Excel ${summary.period_label}`,
        save_input: null,
        delete_date: null,
        target_tab: null,
        date_label: null,
        ot_hours: summary.total_ot_jam,
        estimated_pay: summary.total_gaji,
        is_holiday_rate: null,
      },
      suggestions: ["Total gaji?", "Hari kosong?"],
      insight,
    };
  }

  // 5. Prediction / Habit forecast
  if (
    lower.includes("prediksi") ||
    lower.includes("proyeksi") ||
    lower.includes("akhir bulan") ||
    lower.includes("perkiraan") ||
    lower.includes("estimasi tutup")
  ) {
    return {
      reply: `Dari pola datamu, kamu paling sering pulang jam ${insight.typical_checkout} (rata-rata ${formatHours(insight.avg_weekday_ot)} jam/hari kerja). Dengan ${insight.missing_days} hari kerja kosong tersisa di ${summary.period_label}, estimasi akhir tutup buku mencapai ${formatHours(insight.projected_ot_hours)} jam OT atau total ${formatRp(insight.projected_total_gaji)}.`,
      action: null,
      suggestions: ["Hari kosong?", "Lembur paling lama?", "Unduh Excel"],
      insight,
    };
  }

  // 6. Missing workdays
  if (
    lower.includes("kosong") ||
    lower.includes("belum diisi") ||
    lower.includes("bolong") ||
    lower.includes("kurang")
  ) {
    const missing = days
      .filter((d) => d.day_kind === ("weekday" as DayKind) && !d.entry && d.date)
      .map((d) => `${d.day_num} ${d.month_short}`);
    if (missing.length === 0) {
      const exportAction: AiProposedAction = {
        kind: "export_excel",
        label: "Unduh .xlsx",
        summary: `Export rekap ${summary.period_label}`,
        save_input: null,
        delete_date: null,
        target_tab: null,
        date_label: null,
        ot_hours: summary.total_ot_jam,
        estimated_pay: summary.total_gaji,
        is_holiday_rate: null,
      };
      return {
        reply: `Mantap! Semua hari kerja pada periode ${summary.period_label} sudah terisi lengkap (${summary.workdays_total} HK).`,
        action: exportAction,
        suggestions: ["Total gaji?", "Prediksi tutup buku"],
        insight,
      };
    }
    const preview =
      missing.length > 8
        ? `${missing.slice(0, 8).join(", ")} (+${missing.length - 8} lainnya)`
        : missing.join(", ");
    return {
      reply: `Ada ${missing.length} hari kerja yang belum diisi di ${summary.period_label}: ${preview}. Kamu bisa ketik contoh "tgl ${missing[0].split(" ")[0]} pulang jam 9".`,
      action: {
        kind: "open_tab",
        label: "Buka Tabel Absensi",
        summary: `${missing.length} hari kerja kosong`,
        save_input: null,
        delete_date: null,
        target_tab: "catat",
        date_label: null,
        ot_hours: null,
        estimated_pay: null,
        is_holiday_rate: null,
      },
      suggestions: ["Pulang jam 9", "Prediksi tutup buku"],
      insight,
    };
  }

  // 7. Peak OT day
  if (
    lower.includes("paling lama") ||
    lower.includes("rekor") ||
    lower.includes("tertinggi") ||
    lower.includes("terbanyak") ||
    lower.includes("puncak")
  ) {
    let best: { d: (typeof days)[number]; hrs: number; isHol: boolean } | null = null;
    for (const d of days) {
      if (!d.entry) continue;
      const isHol = d.day_kind !== "weekday";
      const hrs = isHol ? d.entry.ot_libur : d.entry.ot_biasa;
      if (hrs > 0 && (!best || hrs > best.hrs)) best = { d, hrs, isHol };
    }
    if (best) {
      const rate = best.isHol ? settings.tarif_ot_libur : settings.tarif_ot_biasa;
      return {
        reply: `Lembur tertinggi di ${summary.period_label} adalah ${best.d.weekday_full}, ${best.d.day_num} ${best.d.month_short} sebanyak ${formatHours(best.hrs)} jam (+${formatRp(best.hrs * rate)}).`,
        action: null,
        suggestions: ["Total gaji?", "Prediksi tutup buku"],
        insight,
      };
    }
    return {
      reply: `Belum ada catatan jam lembur pada periode ${summary.period_label}.`,
      action: null,
      suggestions: ["Pulang jam 9", "Kemarin pulang 22"],
      insight,
    };
  }

  // 8. Cut-off countdown
  if (
    lower.includes("tutup buku") ||
    lower.includes("cut off") ||
    lower.includes("cutoff") ||
    lower.includes("sisa hari")
  ) {
    return {
      reply: `Siklus ${summary.period_label} ditutup tanggal ${settings.cutoff_day} (sisa ${insight.days_to_cutoff} hari lagi dari hari ini). Saat ini ${summary.days_filled} hari sudah tercatat.`,
      action: null,
      suggestions: ["Hari kosong?", "Total gaji?"],
      insight,
    };
  }

  // 9. Tariff & rules
  if (
    lower.includes("tarif") ||
    lower.includes("aturan") ||
    lower.includes("rumus") ||
    lower.includes("perjam") ||
    lower.includes("per jam")
  ) {
    return {
      reply: `Aturan aktif saat ini: Gaji Pokok ${formatRp(settings.gaji_pokok)}, OT Biasa ${formatRp(settings.tarif_ot_biasa)}/jam (masuk ${settings.jam_masuk_normal}, mulai OT ${settings.jam_pulang_mulai_ot}), OT Libur ${formatRp(settings.tarif_ot_libur)}/jam (potong istirahat ${settings.istirahat_libur_menit} mnt bila > 4 jam).`,
      action: {
        kind: "open_tab",
        label: "Ubah di Setelan",
        summary: "Atur tarif, jam masuk & tutup buku",
        save_input: null,
        delete_date: null,
        target_tab: "akun",
        date_label: null,
        ot_hours: null,
        estimated_pay: null,
        is_holiday_rate: null,
      },
      suggestions: ["Total gaji?", "Pulang jam 9"],
      insight,
    };
  }

  // 10. Salary / OT summary
  if (
    lower.includes("gaji") ||
    lower.includes("upah") ||
    lower.includes("lembur") ||
    lower.includes("ot") ||
    lower.includes("rekap") ||
    lower.includes("total") ||
    lower.includes("penghasilan") ||
    lower.includes("pendapatan") ||
    lower.includes("ringkasan")
  ) {
    return {
      reply: `Rekap ${summary.period_label}:\n• Gaji Pokok: ${formatRp(summary.gaji_pokok)}\n• OT Biasa: ${formatHours(summary.ot_biasa_jam)} jam (${formatRp(summary.upah_ot_biasa)})\n• OT Libur: ${formatHours(summary.ot_libur_jam)} jam (${formatRp(summary.upah_ot_libur)})\n• Total Estimasi: ${formatRp(summary.total_gaji)} (${Math.round(summary.hadir_biasa)} HK hadir).`,
      action: null,
      suggestions: ["Prediksi tutup buku", "Hari kosong?", "Unduh Excel"],
      insight,
    };
  }

  // 11. Help / Greeting fallback
  return {
    reply: `Saya Asisten AI Lokal (100% offline, tanpa internet). Coba ketik:\n• "pulang jam 9" atau "setengah 10"\n• "kemarin pulang 22" atau "tgl 12 pulang 18.30"\n• "hari ini sakit demam" / "izin"\n• "total gaji?", "hari kosong?", atau "prediksi tutup buku"`,
    action: null,
    suggestions: ["Pulang jam 9", "Total gaji?", "Hari kosong?", "Prediksi tutup buku"],
    insight,
  };
}
