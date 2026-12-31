use crate::ai::{compute_habit_insight, process_local_ai, AiHabitInsight, AiResponse};
use crate::excel::{export_file_name, generate_excel_bytes, generate_excel_to_dir};
use crate::models::{
    AppDatabase, DayKind, ExportInfo, HolidayItem, OtPreview, PeriodOption, PeriodView, Profile,
    SaveDayInput, Settings,
};
use crate::period::{
    build_entry_from_fields, build_period_days, calculate_ot_preview, classify_day,
    compute_masa_kerja, month_name_id, next_month, period_for_date, prev_month, summarize_period,
};
use crate::store::save_db;
use chrono::{Local, NaiveDate};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, State};
#[cfg(not(target_os = "android"))]
use tauri::Manager;

pub struct AppState {
    pub db: Mutex<AppDatabase>,
    pub data_dir: PathBuf,
    pub export_dir: PathBuf,
}

fn build_period_options(db: &AppDatabase, active_y: i32, active_m: u32) -> Vec<PeriodOption> {
    let mut set = BTreeSet::new();
    set.insert((active_y, active_m));
    let (py, pm) = prev_month(active_y, active_m);
    set.insert((py, pm));
    let (ny, nm) = next_month(active_y, active_m);
    set.insert((ny, nm));

    // Include every period that has recorded entries (e.g., seeded Des 2026!)
    for date_str in db.entries.keys() {
        if let Ok(nd) = NaiveDate::parse_from_str(date_str, "%Y-%m-%d") {
            set.insert(period_for_date(nd, db.settings.cutoff_day));
        }
    }

    set.into_iter()
        .rev()
        .map(|(y, m)| {
            let days = build_period_days(db, y, m);
            let sum = summarize_period(db, y, m, &days);
            PeriodOption {
                year: y,
                month: m,
                label: format!("{} {}", month_name_id(m), y),
                total_ot_jam: sum.total_ot_jam,
                total_gaji: sum.total_gaji,
            }
        })
        .collect()
}

fn existing_export_info(db: &AppDatabase, export_dir: &Path, y: i32, m: u32) -> Option<ExportInfo> {
    let file_name = export_file_name(db, y, m);
    let path = export_dir.join(&file_name);
    let meta = fs::metadata(&path).ok()?;
    let modified = meta
        .modified()
        .ok()
        .map(|t| {
            let dt: chrono::DateTime<Local> = t.into();
            dt.format("%Y-%m-%d %H:%M:%S").to_string()
        })
        .unwrap_or_default();
    Some(ExportInfo {
        file_name,
        file_path: path.to_string_lossy().to_string(),
        updated_at: modified,
        size_bytes: meta.len(),
        auto_saved: true,
    })
}

fn build_period_view(state: &AppState, year: i32, month: u32) -> Result<PeriodView, String> {
    let db = state
        .db
        .lock()
        .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
    let today = Local::now().date_naive();
    let days = build_period_days(&db, year, month);
    let summary = summarize_period(&db, year, month, &days);
    let export_info = existing_export_info(&db, &state.export_dir, year, month)
        .or_else(|| generate_excel_to_dir(&db, year, month, &state.export_dir, true).ok());
    let masa_kerja_label = compute_masa_kerja(db.profile.tgl_masuk.as_deref(), today);
    let available_periods = build_period_options(&db, year, month);

    Ok(PeriodView {
        today: today.format("%Y-%m-%d").to_string(),
        active_period_year: year,
        active_period_month: month,
        profile: db.profile.clone(),
        settings: db.settings.clone(),
        custom_holidays: db.custom_holidays.clone(),
        days,
        summary,
        export_info,
        masa_kerja_label,
        export_dir: state.export_dir.to_string_lossy().to_string(),
        available_periods,
    })
}

#[tauri::command]
pub fn get_period_view(
    state: State<'_, AppState>,
    year: Option<i32>,
    month: Option<u32>,
) -> Result<PeriodView, String> {
    let today = Local::now().date_naive();
    let cutoff = state
        .db
        .lock()
        .map(|d| d.settings.cutoff_day)
        .unwrap_or(25);
    let (default_y, default_m) = period_for_date(today, cutoff);
    let y = year.unwrap_or(default_y);
    let m = month.unwrap_or(default_m).clamp(1, 12);
    build_period_view(&state, y, m)
}

#[tauri::command]
pub fn preview_ot_from_checkout(
    state: State<'_, AppState>,
    date: String,
    jam_masuk: Option<String>,
    jam_pulang: String,
) -> Result<OtPreview, String> {
    let db = state
        .db
        .lock()
        .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
    calculate_ot_preview(
        &date,
        jam_masuk.as_deref(),
        &jam_pulang,
        &db.custom_holidays,
        &db.settings,
    )
}

#[tauri::command]
pub fn save_day_entry(
    state: State<'_, AppState>,
    input: SaveDayInput,
    view_year: i32,
    view_month: u32,
) -> Result<PeriodView, String> {
    let nd = NaiveDate::parse_from_str(&input.date, "%Y-%m-%d")
        .map_err(|_| format!("Tanggal tidak valid: {}", input.date))?;

    let (entry_period_y, entry_period_m) = {
        let mut db = state
            .db
            .lock()
            .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
        let (day_kind, _) = classify_day(nd, &db.custom_holidays);
        let built = build_entry_from_fields(
            &day_kind,
            input.date.clone(),
            input.shift_code,
            input.sabtu_shift,
            input.jam_masuk,
            input.jam_pulang,
            input.ot_hours,
            input.use_checkout_time,
            input.note,
            &db.custom_holidays,
            &db.settings,
        )?;
        match built {
            Some(entry) => {
                db.entries.insert(input.date.clone(), entry);
            }
            None => {
                db.entries.remove(&input.date);
            }
        }
        save_db(&state.data_dir, &db)?;
        let p = period_for_date(nd, db.settings.cutoff_day);
        // Real-time auto-export to Excel on every save!
        let _ = generate_excel_to_dir(&db, p.0, p.1, &state.export_dir, true)?;
        p
    };

    let _ = (entry_period_y, entry_period_m);
    build_period_view(&state, view_year, view_month)
}

#[tauri::command]
pub fn delete_day_entry(
    state: State<'_, AppState>,
    date: String,
    view_year: i32,
    view_month: u32,
) -> Result<PeriodView, String> {
    {
        let mut db = state
            .db
            .lock()
            .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
        db.entries.remove(&date);
        save_db(&state.data_dir, &db)?;
        let _ = generate_excel_to_dir(&db, view_year, view_month, &state.export_dir, true)?;
    }
    build_period_view(&state, view_year, view_month)
}

#[tauri::command]
pub fn quick_fill_missing_workdays(
    state: State<'_, AppState>,
    year: i32,
    month: u32,
    jam_pulang: String,
    up_to_date: Option<String>,
) -> Result<PeriodView, String> {
    let limit = up_to_date
        .as_deref()
        .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok());

    {
        let mut db = state
            .db
            .lock()
            .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
        let days = build_period_days(&db, year, month);
        let default_shift = db.settings.default_shift.clone();
        let default_in = db.settings.jam_masuk_normal.clone();
        let custom_holidays = db.custom_holidays.clone();
        let settings = db.settings.clone();

        for pd in days {
            if pd.day_kind != DayKind::Weekday {
                continue;
            }
            let Some(date_str) = pd.date else { continue };
            if pd.entry.is_some() {
                continue;
            }
            if let Some(lim) = limit {
                if let Ok(nd) = NaiveDate::parse_from_str(&date_str, "%Y-%m-%d") {
                    if nd > lim {
                        continue;
                    }
                }
            }
            if let Ok(Some(entry)) = build_entry_from_fields(
                &DayKind::Weekday,
                date_str.clone(),
                Some(default_shift.clone()),
                None,
                Some(default_in.clone()),
                Some(jam_pulang.clone()),
                None,
                true,
                String::new(),
                &custom_holidays,
                &settings,
            ) {
                db.entries.insert(date_str, entry);
            }
        }
        save_db(&state.data_dir, &db)?;
        let _ = generate_excel_to_dir(&db, year, month, &state.export_dir, true)?;
    }

    build_period_view(&state, year, month)
}

#[tauri::command]
pub fn update_profile_and_settings(
    state: State<'_, AppState>,
    profile: Profile,
    settings: Settings,
    custom_holidays: Vec<HolidayItem>,
    view_year: i32,
    view_month: u32,
) -> Result<PeriodView, String> {
    {
        let mut db = state
            .db
            .lock()
            .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
        db.profile = profile;
        db.settings = settings;
        db.custom_holidays = custom_holidays;
        save_db(&state.data_dir, &db)?;
        let _ = generate_excel_to_dir(&db, view_year, view_month, &state.export_dir, true)?;
    }
    build_period_view(&state, view_year, view_month)
}

#[tauri::command]
pub fn export_excel_now(
    app: AppHandle,
    state: State<'_, AppState>,
    year: i32,
    month: u32,
) -> Result<ExportInfo, String> {
    let db = state
        .db
        .lock()
        .map_err(|_| "Gagal mengakses state aplikasi".to_string())?
        .clone();

    // Always update internal realtime export copy
    let info = generate_excel_to_dir(&db, year, month, &state.export_dir, false)?;

    // Also try copying straight to user's Downloads folder (desktop) so it's immediately accessible!
    #[cfg(not(target_os = "android"))]
    {
        if let Ok(dl_dir) = app.path().download_dir() {
            let folder = dl_dir.join("Absensi_PT_HSRI");
            if let Ok(dl_info) = generate_excel_to_dir(&db, year, month, &folder, false) {
                return Ok(dl_info);
            }
        }
    }

    let _ = app;
    Ok(info)
}

#[tauri::command]
pub fn get_excel_base64(
    state: State<'_, AppState>,
    year: i32,
    month: u32,
) -> Result<(String, String), String> {
    let db = state
        .db
        .lock()
        .map_err(|_| "Gagal mengakses state aplikasi".to_string())?
        .clone();
    let (bytes, _) = generate_excel_bytes(&db, year, month)?;
    let name = export_file_name(&db, year, month);
    Ok((name, base64_encode(&bytes)))
}

#[tauri::command]
pub fn reset_to_seed_data(
    state: State<'_, AppState>,
    view_year: i32,
    view_month: u32,
) -> Result<PeriodView, String> {
    {
        let mut db = state
            .db
            .lock()
            .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
        *db = crate::store::create_default_db();
        save_db(&state.data_dir, &db)?;
        let _ = generate_excel_to_dir(&db, view_year, view_month, &state.export_dir, true)?;
    }
    build_period_view(&state, view_year, view_month)
}

#[tauri::command]
pub fn ai_chat(
    state: State<'_, AppState>,
    year: i32,
    month: u32,
    message: String,
) -> Result<AiResponse, String> {
    let db = state
        .db
        .lock()
        .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
    let today = Local::now().date_naive();
    Ok(process_local_ai(&db, year, month, today, &message))
}

#[tauri::command]
pub fn ai_daily_insight(
    state: State<'_, AppState>,
    year: i32,
    month: u32,
) -> Result<AiHabitInsight, String> {
    let db = state
        .db
        .lock()
        .map_err(|_| "Gagal mengakses state aplikasi".to_string())?;
    let today = Local::now().date_naive();
    Ok(compute_habit_insight(&db, year, month, today))
}

/// Zero-dependency base64 encoder so we can offer instant download/blob fallback inside WebView too.
fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}
