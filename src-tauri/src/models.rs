use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RoundingMode {
    FloorHour,
    HalfHour,
    NearestHour,
}

impl Default for RoundingMode {
    fn default() -> Self {
        Self::FloorHour
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DayKind {
    Weekday,
    Saturday,
    Sunday,
    Holiday,
    EmptySlot,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub no: u32,
    pub nik: String,
    pub sub: String,
    pub nama: String,
    pub tgl_masuk: Option<String>,
    pub status: String,
    pub jenis_kelamin: String,
    pub company_name: String,
    pub dept_header: String,
    pub report_title: String,
    pub sheet_name: String,
}

impl Default for Profile {
    fn default() -> Self {
        Self {
            no: 1,
            nik: String::new(),
            sub: "CONTOH".to_string(),
            nama: "KARYAWAN CONTOH".to_string(),
            tgl_masuk: None,
            status: "ON".to_string(),
            jenis_kelamin: "L".to_string(),
            company_name: "PT HAENG SUNG RAYA INDONESIA".to_string(),
            dept_header: "HRD & GA DEPT".to_string(),
            report_title: "ABSENSI KARYAWAN LPK DEPT. HARNESS".to_string(),
            sheet_name: "Rekap Support".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub gaji_pokok: f64,
    pub tarif_ot_biasa: f64,
    pub tarif_ot_libur: f64,
    pub cutoff_day: u32,
    pub jam_masuk_normal: String,
    pub jam_pulang_mulai_ot: String,
    pub istirahat_libur_menit: u32,
    pub rounding_mode: RoundingMode,
    pub default_shift: String,
    pub default_jam_pulang: String,
    pub include_hidden_columns: bool,
    pub include_salary_sheet: bool,
    pub dark_mode: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            gaji_pokok: 3_300_000.0,
            tarif_ot_biasa: 17_000.0,
            tarif_ot_libur: 21_000.0,
            cutoff_day: 25,
            jam_masuk_normal: "07:30".to_string(),
            jam_pulang_mulai_ot: "17:00".to_string(),
            istirahat_libur_menit: 60,
            rounding_mode: RoundingMode::FloorHour,
            default_shift: "x1".to_string(),
            default_jam_pulang: "21:00".to_string(),
            include_hidden_columns: true,
            include_salary_sheet: true,
            dark_mode: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HolidayItem {
    pub date: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DayEntry {
    pub date: String,
    pub shift_code: Option<String>,
    pub sabtu_shift: Option<String>,
    pub jam_masuk: Option<String>,
    pub jam_pulang: Option<String>,
    pub ot_biasa: f64,
    pub ot_libur: f64,
    pub manual_override: bool,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppDatabase {
    pub version: u32,
    pub profile: Profile,
    pub settings: Settings,
    pub custom_holidays: Vec<HolidayItem>,
    pub entries: BTreeMap<String, DayEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeriodDay {
    pub col_index: usize,
    pub col_letter: String,
    pub day_num: u32,
    pub date: Option<String>,
    pub weekday_short: String,
    pub weekday_full: String,
    pub month_short: String,
    pub day_kind: DayKind,
    pub holiday_name: Option<String>,
    pub is_yakult_col: bool,
    pub entry: Option<DayEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeriodSummary {
    pub period_year: i32,
    pub period_month: u32,
    pub period_label: String,
    pub range_label: String,
    pub hadir_biasa: f64,
    pub hadir_sabtu: f64,
    pub s3_count: u32,
    pub yakult_count: u32,
    pub sakit_count: u32,
    pub skd_count: u32,
    pub izin_count: u32,
    pub alfa_count: u32,
    pub ot_biasa_jam: f64,
    pub ot_libur_jam: f64,
    pub total_ot_jam: f64,
    pub gaji_pokok: f64,
    pub upah_ot_biasa: f64,
    pub upah_ot_libur: f64,
    pub total_upah_ot: f64,
    pub total_gaji: f64,
    pub days_filled: u32,
    pub workdays_total: u32,
    pub workdays_missing: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportInfo {
    pub file_name: String,
    pub file_path: String,
    pub updated_at: String,
    pub size_bytes: u64,
    pub auto_saved: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeriodView {
    pub today: String,
    pub active_period_year: i32,
    pub active_period_month: u32,
    pub profile: Profile,
    pub settings: Settings,
    pub custom_holidays: Vec<HolidayItem>,
    pub days: Vec<PeriodDay>,
    pub summary: PeriodSummary,
    pub export_info: Option<ExportInfo>,
    pub masa_kerja_label: String,
    pub export_dir: String,
    pub available_periods: Vec<PeriodOption>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeriodOption {
    pub year: i32,
    pub month: u32,
    pub label: String,
    pub total_ot_jam: f64,
    pub total_gaji: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaveDayInput {
    pub date: String,
    pub shift_code: Option<String>,
    pub sabtu_shift: Option<String>,
    pub jam_masuk: Option<String>,
    pub jam_pulang: Option<String>,
    pub ot_hours: Option<f64>,
    pub use_checkout_time: bool,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OtPreview {
    pub date: String,
    pub day_kind: DayKind,
    pub ot_hours: f64,
    pub rate_per_hour: f64,
    pub estimated_pay: f64,
    pub is_holiday_rate: bool,
    pub explanation: String,
}
