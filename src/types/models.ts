export type RoundingMode = "floor_hour" | "half_hour" | "nearest_hour";

export type DayKind =
  | "weekday"
  | "saturday"
  | "sunday"
  | "holiday"
  | "empty_slot";

export type RouteId = "home" | "catat" | "rekap" | "akun";

export interface Profile {
  no: number;
  nik: string;
  sub: string;
  nama: string;
  tgl_masuk: string | null;
  status: string;
  jenis_kelamin: string;
  company_name: string;
  dept_header: string;
  report_title: string;
  sheet_name: string;
}

export interface Settings {
  gaji_pokok: number;
  tarif_ot_biasa: number;
  tarif_ot_libur: number;
  cutoff_day: number;
  jam_masuk_normal: string;
  jam_pulang_mulai_ot: string;
  istirahat_libur_menit: number;
  rounding_mode: RoundingMode;
  default_shift: string;
  default_jam_pulang: string;
  include_hidden_columns: boolean;
  include_salary_sheet: boolean;
  dark_mode: boolean;
}

export interface HolidayItem {
  date: string;
  name: string;
}

export interface DayEntry {
  date: string;
  shift_code: string | null;
  sabtu_shift: string | null;
  jam_masuk: string | null;
  jam_pulang: string | null;
  ot_biasa: number;
  ot_libur: number;
  manual_override: boolean;
  note: string;
}

export interface PeriodDay {
  col_index: number;
  col_letter: string;
  day_num: number;
  date: string | null;
  weekday_short: string;
  weekday_full: string;
  month_short: string;
  day_kind: DayKind;
  holiday_name: string | null;
  is_yakult_col: boolean;
  entry: DayEntry | null;
}

export interface PeriodSummary {
  period_year: number;
  period_month: number;
  period_label: string;
  range_label: string;
  hadir_biasa: number;
  hadir_sabtu: number;
  s3_count: number;
  yakult_count: number;
  sakit_count: number;
  skd_count: number;
  izin_count: number;
  alfa_count: number;
  ot_biasa_jam: number;
  ot_libur_jam: number;
  total_ot_jam: number;
  gaji_pokok: number;
  upah_ot_biasa: number;
  upah_ot_libur: number;
  total_upah_ot: number;
  total_gaji: number;
  days_filled: number;
  workdays_total: number;
  workdays_missing: number;
}

export interface ExportInfo {
  file_name: string;
  file_path: string;
  updated_at: string;
  size_bytes: number;
  auto_saved: boolean;
}

export interface PeriodOption {
  year: number;
  month: number;
  label: string;
  total_ot_jam: number;
  total_gaji: number;
}

export interface PeriodView {
  today: string;
  active_period_year: number;
  active_period_month: number;
  profile: Profile;
  settings: Settings;
  custom_holidays: HolidayItem[];
  days: PeriodDay[];
  summary: PeriodSummary;
  export_info: ExportInfo | null;
  masa_kerja_label: string;
  export_dir: string;
  available_periods: PeriodOption[];
}

export interface SaveDayInput {
  date: string;
  shift_code: string | null;
  sabtu_shift: string | null;
  jam_masuk: string | null;
  jam_pulang: string | null;
  ot_hours: number | null;
  use_checkout_time: boolean;
  note: string;
}

export interface OtPreview {
  date: string;
  day_kind: DayKind;
  ot_hours: number;
  rate_per_hour: number;
  estimated_pay: number;
  is_holiday_rate: boolean;
  explanation: string;
}

export type AiActionKind = "save_entry" | "delete_entry" | "export_excel" | "open_tab";

export interface AiProposedAction {
  kind: AiActionKind;
  label: string;
  summary: string;
  save_input: SaveDayInput | null;
  delete_date: string | null;
  target_tab: RouteId | null;
  date_label: string | null;
  ot_hours: number | null;
  estimated_pay: number | null;
  is_holiday_rate: boolean | null;
}

export interface AiHabitInsight {
  typical_checkout: string;
  avg_weekday_ot: number;
  filled_days: number;
  missing_days: number;
  days_to_cutoff: number;
  projected_ot_hours: number;
  projected_total_gaji: number;
  headline: string;
  subline: string;
}

export interface AiResponse {
  reply: string;
  action: AiProposedAction | null;
  suggestions: string[];
  insight: AiHabitInsight | null;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "ai";
  text: string;
  time: string;
  action?: AiProposedAction | null;
  actionDone?: boolean;
  suggestions?: string[];
  source?: "local" | "qwen3-server" | "loading";
}

export interface RemoteAiSettings {
  enabled: boolean;
  endpoint: string;
  apiKey: string;
  model: string;
}

export interface AiReminderSettings {
  enabled: boolean;
  time: string;
  followupEnabled: boolean;
  followupMinutes: number;
}
