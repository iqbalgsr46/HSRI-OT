import type {
  DayEntry,
  HolidayItem,
  OtPreview,
  PeriodDay,
  PeriodOption,
  PeriodView,
  Profile,
  SaveDayInput,
  Settings,
} from "../types/models";
import {
  BUILTIN_HOLIDAYS,
  MONTH_NAMES_ID,
  MONTH_SHORT_ID,
  WEEKDAY_FULL_ID,
  WEEKDAY_SHORT_ID,
  YAKULT_SLOT_INDICES,
} from "../utils/constants";
import {
  buildExportFileName,
  columnIndexToLetter,
  getPeriodForDate,
} from "../utils/format";
import { parseTimeToMinutes, roundOvertimeMinutes } from "../utils/overtime";

const MOCK_STORAGE_KEY = "absensi_hsri_preview_db_v1";

interface MockDatabase {
  profile: Profile;
  settings: Settings;
  custom_holidays: HolidayItem[];
  entries: Record<string, DayEntry>;
}

function createSeedDatabase(): MockDatabase {
  const entries: Record<string, DayEntry> = {};
  const weekdays = [
    "2026-11-26", "2026-11-27", "2026-11-30",
    "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
    "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11",
    "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18",
    "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24",
  ];
  for (const date of weekdays) {
    const isFive = date === "2026-12-16";
    entries[date] = {
      date,
      shift_code: "x1",
      sabtu_shift: null,
      jam_masuk: "07:30",
      jam_pulang: isFive ? "22:00" : "21:00",
      ot_biasa: isFive ? 5 : 4,
      ot_libur: 0,
      manual_override: false,
      note: "",
    };
  }
  entries["2026-12-12"] = {
    date: "2026-12-12",
    shift_code: null,
    sabtu_shift: null,
    jam_masuk: "07:30",
    jam_pulang: "18:30",
    ot_biasa: 0,
    ot_libur: 10,
    manual_override: false,
    note: "Lembur Sabtu (data awal Excel Des 2026)",
  };

  return {
    profile: {
      no: 1,
      nik: "",
      sub: "CONTOH",
      nama: "KARYAWAN CONTOH",
      tgl_masuk: null,
      status: "ON",
      jenis_kelamin: "L",
      company_name: "PT HAENG SUNG RAYA INDONESIA",
      dept_header: "HRD & GA DEPT",
      report_title: "ABSENSI KARYAWAN LPK DEPT. HARNESS",
      sheet_name: "Rekap Support",
    },
    settings: {
      gaji_pokok: 3300000,
      tarif_ot_biasa: 17000,
      tarif_ot_libur: 21000,
      cutoff_day: 25,
      jam_masuk_normal: "07:30",
      jam_pulang_mulai_ot: "17:00",
      istirahat_libur_menit: 60,
      rounding_mode: "floor_hour",
      default_shift: "x1",
      default_jam_pulang: "21:00",
      include_hidden_columns: true,
      include_salary_sheet: true,
      dark_mode: false,
    },
    custom_holidays: [],
    entries,
  };
}

function loadDb(): MockDatabase {
  try {
    const raw = localStorage.getItem(MOCK_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as MockDatabase;
  } catch {
    // Abaikan JSON rusak lalu seed ulang
  }
  const seeded = createSeedDatabase();
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function saveDb(db: MockDatabase): void {
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(db));
}

function classifyDate(dateStr: string, db: MockDatabase) {
  const custom = db.custom_holidays.find((h) => h.date === dateStr);
  if (custom) return { kind: "holiday" as const, name: custom.name };
  if (BUILTIN_HOLIDAYS[dateStr]) {
    return { kind: "holiday" as const, name: BUILTIN_HOLIDAYS[dateStr] };
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  if (wd === 6) return { kind: "saturday" as const, name: null };
  if (wd === 0) return { kind: "sunday" as const, name: null };
  return { kind: "weekday" as const, name: null };
}

function buildPeriodDays(db: MockDatabase, year: number, month: number): PeriodDay[] {
  const cutoff = Math.min(28, Math.max(1, db.settings.cutoff_day));
  const py = month === 1 ? year - 1 : year;
  const pm = month === 1 ? 12 : month - 1;
  const prevDays = new Date(py, pm, 0).getDate();
  const days: PeriodDay[] = [];
  let slot = 0;

  for (let d = cutoff + 1; d <= 31; d++) {
    if (d <= prevDays) {
      const ds = `${py}-${String(pm).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const wd = new Date(py, pm - 1, d).getDay();
      const c = classifyDate(ds, db);
      days.push({
        col_index: slot,
        col_letter: columnIndexToLetter(9 + slot),
        day_num: d,
        date: ds,
        weekday_short: WEEKDAY_SHORT_ID[wd],
        weekday_full: WEEKDAY_FULL_ID[wd],
        month_short: MONTH_SHORT_ID[pm - 1],
        day_kind: c.kind,
        holiday_name: c.name,
        is_yakult_col: YAKULT_SLOT_INDICES.has(slot),
        entry: db.entries[ds] || null,
      });
    } else {
      days.push({
        col_index: slot,
        col_letter: columnIndexToLetter(9 + slot),
        day_num: d,
        date: null,
        weekday_short: "",
        weekday_full: "",
        month_short: "",
        day_kind: "empty_slot",
        holiday_name: null,
        is_yakult_col: YAKULT_SLOT_INDICES.has(slot),
        entry: null,
      });
    }
    slot++;
  }

  for (let d = 1; d <= cutoff; d++) {
    const ds = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const wd = new Date(year, month - 1, d).getDay();
    const c = classifyDate(ds, db);
    days.push({
      col_index: slot,
      col_letter: columnIndexToLetter(9 + slot),
      day_num: d,
      date: ds,
      weekday_short: WEEKDAY_SHORT_ID[wd],
      weekday_full: WEEKDAY_FULL_ID[wd],
      month_short: MONTH_SHORT_ID[month - 1],
      day_kind: c.kind,
      holiday_name: c.name,
      is_yakult_col: YAKULT_SLOT_INDICES.has(slot),
      entry: db.entries[ds] || null,
    });
    slot++;
  }

  return days;
}

function summarize(db: MockDatabase, year: number, month: number, days: PeriodDay[]) {
  let hadirBiasa = 0;
  let hadirSabtu = 0;
  let s3 = 0;
  let yakult = 0;
  let sakit = 0;
  let skd = 0;
  let izin = 0;
  let alfa = 0;
  let otBiasa = 0;
  let otLibur = 0;
  let filled = 0;
  let wdTotal = 0;
  let wdMissing = 0;

  for (const pd of days) {
    if (pd.day_kind === "empty_slot") continue;
    const isWd = pd.day_kind === "weekday";
    if (isWd) wdTotal++;

    const e = pd.entry;
    if (e && (e.shift_code || e.sabtu_shift || e.ot_biasa > 0 || e.ot_libur > 0)) {
      filled++;
    } else if (isWd) {
      wdMissing++;
    }

    if (e?.shift_code) {
      const code = e.shift_code.toLowerCase();
      if (code === "x1" || code === "x2" || code === "x3") {
        hadirBiasa++;
        if (code === "x3") s3++;
        if (pd.is_yakult_col) yakult++;
      } else if (code === "s") sakit++;
      else if (code === "skd") skd++;
      else if (code === "i") izin++;
      else if (code === "a") alfa++;
    }

    if (e?.sabtu_shift) {
      const sc = e.sabtu_shift.toLowerCase();
      if (sc === "x1" || sc === "x2" || sc === "x3") {
        hadirSabtu++;
        if (sc === "x3") s3++;
      }
    }

    if (e) {
      otBiasa += e.ot_biasa;
      otLibur += e.ot_libur;
    }
  }

  const upahBiasa = otBiasa * db.settings.tarif_ot_biasa;
  const upahLibur = otLibur * db.settings.tarif_ot_libur;
  const first = days.find((d) => d.date)?.date ?? "";
  const last = [...days].reverse().find((d) => d.date)?.date ?? "";

  return {
    period_year: year,
    period_month: month,
    period_label: `${MONTH_NAMES_ID[month - 1]} ${year}`,
    range_label: `${first} – ${last}`,
    hadir_biasa: hadirBiasa,
    hadir_sabtu: hadirSabtu,
    s3_count: s3,
    yakult_count: yakult,
    sakit_count: sakit,
    skd_count: skd,
    izin_count: izin,
    alfa_count: alfa,
    ot_biasa_jam: otBiasa,
    ot_libur_jam: otLibur,
    total_ot_jam: otBiasa + otLibur,
    gaji_pokok: db.settings.gaji_pokok,
    upah_ot_biasa: upahBiasa,
    upah_ot_libur: upahLibur,
    total_upah_ot: upahBiasa + upahLibur,
    total_gaji: db.settings.gaji_pokok + upahBiasa + upahLibur,
    days_filled: filled,
    workdays_total: wdTotal,
    workdays_missing: wdMissing,
  };
}

function buildAvailablePeriods(db: MockDatabase, activeY: number, activeM: number): PeriodOption[] {
  const keys = new Set<string>();
  const add = (y: number, m: number) => keys.add(`${y}-${String(m).padStart(2, "0")}`);
  add(activeY, activeM);
  add(activeM === 1 ? activeY - 1 : activeY, activeM === 1 ? 12 : activeM - 1);
  add(activeM === 12 ? activeY + 1 : activeY, activeM === 12 ? 1 : activeM + 1);

  for (const ds of Object.keys(db.entries)) {
    const [py, pm] = getPeriodForDate(ds, db.settings.cutoff_day);
    add(py, pm);
  }

  return [...keys]
    .sort((a, b) => b.localeCompare(a))
    .map((k) => {
      const [y, m] = k.split("-").map(Number);
      const sum = summarize(db, y, m, buildPeriodDays(db, y, m));
      return {
        year: y,
        month: m,
        label: `${MONTH_NAMES_ID[m - 1]} ${y}`,
        total_ot_jam: sum.total_ot_jam,
        total_gaji: sum.total_gaji,
      };
    });
}

export function mockPreviewOt(
  date: string,
  jamMasuk: string | null,
  jamPulang: string
): OtPreview {
  const db = loadDb();
  const c = classifyDate(date, db);
  const isHol = c.kind !== "weekday";
  const inStr = jamMasuk || db.settings.jam_masuk_normal;
  const inMin = parseTimeToMinutes(inStr);
  let outMin = parseTimeToMinutes(jamPulang);
  if (outMin < inMin) outMin += 1440;

  let hours = 0;
  let explanation = "";
  if (isHol) {
    const gross = outMin - inMin;
    const ded = gross > 240 ? db.settings.istirahat_libur_menit : 0;
    hours = roundOvertimeMinutes(gross - ded, db.settings.rounding_mode);
    explanation = `Libur: ${inStr}–${jamPulang} − ${ded} mnt istirahat = ${hours} jam`;
  } else {
    const startMin = parseTimeToMinutes(db.settings.jam_pulang_mulai_ot);
    const eff = outMin >= 1440 && startMin < inMin ? startMin + 1440 : startMin;
    hours = roundOvertimeMinutes(outMin - eff, db.settings.rounding_mode);
    explanation = `Hari biasa: pulang ${jamPulang} − mulai OT ${db.settings.jam_pulang_mulai_ot} = ${hours} jam`;
  }

  const rate = isHol ? db.settings.tarif_ot_libur : db.settings.tarif_ot_biasa;
  return {
    date,
    day_kind: c.kind,
    ot_hours: hours,
    rate_per_hour: rate,
    estimated_pay: hours * rate,
    is_holiday_rate: isHol,
    explanation,
  };
}

export function mockGetPeriodView(year?: number, month?: number): PeriodView {
  const db = loadDb();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [defY, defM] = getPeriodForDate(today, db.settings.cutoff_day);

  const y = year ?? defY;
  const m = month ?? defM;
  const days = buildPeriodDays(db, y, m);
  const summary = summarize(db, y, m, days);

  return {
    today,
    active_period_year: y,
    active_period_month: m,
    profile: db.profile,
    settings: db.settings,
    custom_holidays: db.custom_holidays,
    days,
    summary,
    export_info: {
      file_name: buildExportFileName(db.profile.nama, y, m),
      file_path: "Folder Unduhan Browser (format .xlsx asli)",
      updated_at: "Siap unduh",
      size_bytes: 0,
      auto_saved: false,
    },
    masa_kerja_label: "",
    export_dir: "Downloads",
    available_periods: buildAvailablePeriods(db, y, m),
  };
}

export function mockSaveDayEntry(input: SaveDayInput, vy: number, vm: number): PeriodView {
  const db = loadDb();
  const c = classifyDate(input.date, db);
  const isHol = c.kind !== "weekday";
  const cleanedShift = input.shift_code?.trim() || null;
  const cleanedSabtu = input.sabtu_shift?.trim() || null;
  const cleanedNote = input.note.trim();
  const isAbsent = Boolean(
    cleanedShift && ["s", "skd", "i", "a"].includes(cleanedShift.toLowerCase())
  );

  let otBiasa = 0;
  let otLibur = 0;
  let finalOut: string | null = null;
  let finalIn: string | null = null;

  if (!isAbsent) {
    if (input.use_checkout_time && input.jam_pulang?.trim()) {
      const p = mockPreviewOt(input.date, input.jam_masuk, input.jam_pulang.trim());
      if (isHol) otLibur = p.ot_hours;
      else otBiasa = p.ot_hours;
      finalIn = input.jam_masuk?.trim() || db.settings.jam_masuk_normal;
      finalOut = input.jam_pulang.trim();
    } else if (!input.use_checkout_time) {
      const h = Math.max(0, input.ot_hours ?? 0);
      if (isHol) otLibur = h;
      else otBiasa = h;
      finalIn = input.jam_masuk?.trim() || null;
      finalOut = input.jam_pulang?.trim() || null;
    }
  }

  // Samakan perilaku dengan Rust `period.rs`: hapus entry bila seluruh field kosong
  if (
    !cleanedShift &&
    !cleanedSabtu &&
    otBiasa === 0 &&
    otLibur === 0 &&
    !finalOut &&
    !cleanedNote
  ) {
    delete db.entries[input.date];
  } else {
    db.entries[input.date] = {
      date: input.date,
      shift_code: cleanedShift,
      sabtu_shift: cleanedSabtu,
      jam_masuk: finalIn,
      jam_pulang: finalOut,
      ot_biasa: otBiasa,
      ot_libur: otLibur,
      manual_override: !input.use_checkout_time,
      note: cleanedNote,
    };
  }
  saveDb(db);
  return mockGetPeriodView(vy, vm);
}

export function mockDeleteDayEntry(date: string, vy: number, vm: number): PeriodView {
  const db = loadDb();
  delete db.entries[date];
  saveDb(db);
  return mockGetPeriodView(vy, vm);
}

export function mockQuickFill(
  year: number,
  month: number,
  jamPulang: string,
  upToDate: string | null
): PeriodView {
  const db = loadDb();
  for (const pd of buildPeriodDays(db, year, month)) {
    if (pd.day_kind !== "weekday" || !pd.date || pd.entry) continue;
    if (upToDate && pd.date > upToDate) continue;
    const p = mockPreviewOt(pd.date, db.settings.jam_masuk_normal, jamPulang);
    db.entries[pd.date] = {
      date: pd.date,
      shift_code: db.settings.default_shift,
      sabtu_shift: null,
      jam_masuk: db.settings.jam_masuk_normal,
      jam_pulang: jamPulang,
      ot_biasa: p.ot_hours,
      ot_libur: 0,
      manual_override: false,
      note: "",
    };
  }
  saveDb(db);
  return mockGetPeriodView(year, month);
}

export function mockUpdateSettings(
  profile: Profile,
  settings: Settings,
  customHolidays: HolidayItem[],
  vy: number,
  vm: number
): PeriodView {
  const db = loadDb();
  db.profile = profile;
  db.settings = settings;
  db.custom_holidays = customHolidays;
  saveDb(db);
  return mockGetPeriodView(vy, vm);
}

export function mockResetSeed(vy: number, vm: number): PeriodView {
  localStorage.removeItem(MOCK_STORAGE_KEY);
  return mockGetPeriodView(vy, vm);
}
