use crate::models::{
    AppDatabase, DayEntry, DayKind, HolidayItem, OtPreview, PeriodDay, PeriodSummary, RoundingMode,
    Settings,
};
use chrono::{Datelike, Duration, NaiveDate, Weekday};

/// Yakult columns in the HR Excel template: K, M, R, T, Y, AA, AF, AH, AM
/// Relative to day slot index (J = 0):
pub const YAKULT_SLOT_INDICES: [usize; 9] = [1, 3, 8, 10, 15, 17, 22, 24, 29];

pub fn month_name_id(month: u32) -> &'static str {
    match month {
        1 => "JANUARI",
        2 => "FEBRUARI",
        3 => "MARET",
        4 => "APRIL",
        5 => "MEI",
        6 => "JUNI",
        7 => "JULI",
        8 => "AGUSTUS",
        9 => "SEPTEMBER",
        10 => "OKTOBER",
        11 => "NOVEMBER",
        12 => "DESEMBER",
        _ => "UNKNOWN",
    }
}

pub fn month_short_id(month: u32) -> &'static str {
    match month {
        1 => "Jan",
        2 => "Feb",
        3 => "Mar",
        4 => "Apr",
        5 => "Mei",
        6 => "Jun",
        7 => "Jul",
        8 => "Agu",
        9 => "Sep",
        10 => "Okt",
        11 => "Nov",
        12 => "Des",
        _ => "?",
    }
}

pub fn weekday_short_id(wd: Weekday) -> &'static str {
    match wd {
        Weekday::Mon => "Sen",
        Weekday::Tue => "Sel",
        Weekday::Wed => "Rab",
        Weekday::Thu => "Kam",
        Weekday::Fri => "Jum",
        Weekday::Sat => "Sab",
        Weekday::Sun => "Min",
    }
}

pub fn weekday_full_id(wd: Weekday) -> &'static str {
    match wd {
        Weekday::Mon => "Senin",
        Weekday::Tue => "Selasa",
        Weekday::Wed => "Rabu",
        Weekday::Thu => "Kamis",
        Weekday::Fri => "Jumat",
        Weekday::Sat => "Sabtu",
        Weekday::Sun => "Minggu",
    }
}

pub fn col_index_to_letter(mut idx: usize) -> String {
    let mut s = String::new();
    loop {
        let rem = idx % 26;
        s.push((b'A' + rem as u8) as char);
        if idx < 26 {
            break;
        }
        idx = idx / 26 - 1;
    }
    s.chars().rev().collect()
}

pub fn prev_month(year: i32, month: u32) -> (i32, u32) {
    if month == 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    }
}

pub fn next_month(year: i32, month: u32) -> (i32, u32) {
    if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    }
}

pub fn days_in_month(year: i32, month: u32) -> u32 {
    let (ny, nm) = next_month(year, month);
    let first_next = NaiveDate::from_ymd_opt(ny, nm, 1).expect("valid date");
    (first_next - Duration::days(1)).day()
}

/// Maps a calendar date to the payroll period (year, month) for a given cutoff day (default 25).
/// Example: 2026-11-26 -> (2026, 12); 2026-12-25 -> (2026, 12); 2026-12-26 -> (2027, 1).
pub fn period_for_date(date: NaiveDate, cutoff_day: u32) -> (i32, u32) {
    if date.day() > cutoff_day {
        next_month(date.year(), date.month())
    } else {
        (date.year(), date.month())
    }
}

/// Built-in Indonesian national holidays for 2025-2027 (user can add/override in custom_holidays).
pub fn builtin_holidays() -> Vec<HolidayItem> {
    let list = [
        // 2025
        ("2025-01-01", "Tahun Baru Masehi"),
        ("2025-01-27", "Isra Mikraj"),
        ("2025-01-29", "Tahun Baru Imlek"),
        ("2025-03-29", "Hari Suci Nyepi"),
        ("2025-03-31", "Idul Fitri 1446 H"),
        ("2025-04-01", "Idul Fitri 1446 H"),
        ("2025-04-18", "Wafat Yesus Kristus"),
        ("2025-05-01", "Hari Buruh Internasional"),
        ("2025-05-12", "Hari Raya Waisak"),
        ("2025-05-29", "Kenaikan Yesus Kristus"),
        ("2025-06-01", "Hari Lahir Pancasila"),
        ("2025-06-06", "Idul Adha 1446 H"),
        ("2025-06-27", "Tahun Baru Islam"),
        ("2025-08-17", "Hari Kemerdekaan RI"),
        ("2025-09-05", "Maulid Nabi Muhammad SAW"),
        ("2025-12-25", "Hari Raya Natal"),
        // 2026
        ("2026-01-01", "Tahun Baru Masehi"),
        ("2026-01-16", "Isra Mikraj"),
        ("2026-02-17", "Tahun Baru Imlek"),
        ("2026-03-19", "Hari Suci Nyepi"),
        ("2026-03-21", "Idul Fitri 1447 H"),
        ("2026-03-22", "Idul Fitri 1447 H"),
        ("2026-04-03", "Wafat Yesus Kristus"),
        ("2026-05-01", "Hari Buruh Internasional"),
        ("2026-05-14", "Kenaikan Yesus Kristus"),
        ("2026-05-27", "Idul Adha 1447 H"),
        ("2026-05-31", "Hari Raya Waisak"),
        ("2026-06-01", "Hari Lahir Pancasila"),
        ("2026-06-16", "Tahun Baru Islam"),
        ("2026-08-17", "Hari Kemerdekaan RI"),
        ("2026-08-25", "Maulid Nabi Muhammad SAW"),
        ("2026-12-25", "Hari Raya Natal"),
        // 2027
        ("2027-01-01", "Tahun Baru Masehi"),
        ("2027-01-05", "Isra Mikraj"),
        ("2027-02-06", "Tahun Baru Imlek"),
        ("2027-03-09", "Hari Suci Nyepi"),
        ("2027-03-10", "Idul Fitri 1448 H"),
        ("2027-03-11", "Idul Fitri 1448 H"),
        ("2027-03-26", "Wafat Yesus Kristus"),
        ("2027-05-01", "Hari Buruh Internasional"),
        ("2027-05-06", "Kenaikan Yesus Kristus"),
        ("2027-05-17", "Idul Adha 1448 H"),
        ("2027-05-20", "Hari Raya Waisak"),
        ("2027-06-01", "Hari Lahir Pancasila"),
        ("2027-06-06", "Tahun Baru Islam"),
        ("2027-08-15", "Maulid Nabi Muhammad SAW"),
        ("2027-08-17", "Hari Kemerdekaan RI"),
        ("2027-12-25", "Hari Raya Natal"),
    ];
    list.iter()
        .map(|(d, n)| HolidayItem {
            date: (*d).to_string(),
            name: (*n).to_string(),
        })
        .collect()
}

pub fn find_holiday_name(date_str: &str, custom_holidays: &[HolidayItem]) -> Option<String> {
    if let Some(h) = custom_holidays.iter().find(|h| h.date == date_str) {
        return Some(h.name.clone());
    }
    builtin_holidays()
        .into_iter()
        .find(|h| h.date == date_str)
        .map(|h| h.name)
}

pub fn classify_day(date: NaiveDate, custom_holidays: &[HolidayItem]) -> (DayKind, Option<String>) {
    let ds = date.format("%Y-%m-%d").to_string();
    if let Some(name) = find_holiday_name(&ds, custom_holidays) {
        return (DayKind::Holiday, Some(name));
    }
    match date.weekday() {
        Weekday::Sat => (DayKind::Saturday, None),
        Weekday::Sun => (DayKind::Sunday, None),
        _ => (DayKind::Weekday, None),
    }
}

pub fn is_holiday_kind(kind: &DayKind) -> bool {
    matches!(kind, DayKind::Saturday | DayKind::Sunday | DayKind::Holiday)
}

/// Builds the fixed 31-column cycle matching Excel columns J (idx 9) through AN (idx 39).
/// For cutoff_day = 25: slots 0..6 are days 26..31 of previous month, slots 6..31 are days 1..25 of current month.
pub fn build_period_days(
    db: &AppDatabase,
    period_year: i32,
    period_month: u32,
) -> Vec<PeriodDay> {
    let cutoff = db.settings.cutoff_day.clamp(1, 28);
    let (py, pm) = prev_month(period_year, period_month);
    let prev_days = days_in_month(py, pm);

    let mut result = Vec::with_capacity(31);
    let mut slot = 0usize;

    // First half: (cutoff+1)..=31 of previous month
    for d in (cutoff + 1)..=31 {
        let excel_col_idx = 9 + slot; // J = 9
        let col_letter = col_index_to_letter(excel_col_idx);
        let is_yakult_col = YAKULT_SLOT_INDICES.contains(&slot);

        if d <= prev_days {
            let date = NaiveDate::from_ymd_opt(py, pm, d).expect("valid prev date");
            let date_str = date.format("%Y-%m-%d").to_string();
            let (day_kind, holiday_name) = classify_day(date, &db.custom_holidays);
            result.push(PeriodDay {
                col_index: slot,
                col_letter,
                day_num: d,
                date: Some(date_str.clone()),
                weekday_short: weekday_short_id(date.weekday()).to_string(),
                weekday_full: weekday_full_id(date.weekday()).to_string(),
                month_short: month_short_id(pm).to_string(),
                day_kind,
                holiday_name,
                is_yakult_col,
                entry: db.entries.get(&date_str).cloned(),
            });
        } else {
            // Skipped slot (e.g. Nov 31) so columns AO..AY stay aligned with HR Excel template
            result.push(PeriodDay {
                col_index: slot,
                col_letter,
                day_num: d,
                date: None,
                weekday_short: String::new(),
                weekday_full: String::new(),
                month_short: String::new(),
                day_kind: DayKind::EmptySlot,
                holiday_name: None,
                is_yakult_col,
                entry: None,
            });
        }
        slot += 1;
    }

    // Second half: 1..=cutoff of current month
    for d in 1..=cutoff {
        let excel_col_idx = 9 + slot;
        let col_letter = col_index_to_letter(excel_col_idx);
        let is_yakult_col = YAKULT_SLOT_INDICES.contains(&slot);
        let date = NaiveDate::from_ymd_opt(period_year, period_month, d).expect("valid curr date");
        let date_str = date.format("%Y-%m-%d").to_string();
        let (day_kind, holiday_name) = classify_day(date, &db.custom_holidays);
        result.push(PeriodDay {
            col_index: slot,
            col_letter,
            day_num: d,
            date: Some(date_str.clone()),
            weekday_short: weekday_short_id(date.weekday()).to_string(),
            weekday_full: weekday_full_id(date.weekday()).to_string(),
            month_short: month_short_id(period_month).to_string(),
            day_kind,
            holiday_name,
            is_yakult_col,
            entry: db.entries.get(&date_str).cloned(),
        });
        slot += 1;
    }

    result
}

pub fn summarize_period(
    db: &AppDatabase,
    period_year: i32,
    period_month: u32,
    days: &[PeriodDay],
) -> PeriodSummary {
    let mut hadir_biasa = 0.0;
    let mut hadir_sabtu = 0.0;
    let mut s3_count = 0u32;
    let mut yakult_count = 0u32;
    let mut sakit_count = 0u32;
    let mut skd_count = 0u32;
    let mut izin_count = 0u32;
    let mut alfa_count = 0u32;
    let mut ot_biasa_jam = 0.0;
    let mut ot_libur_jam = 0.0;
    let mut days_filled = 0u32;
    let mut workdays_total = 0u32;
    let mut workdays_missing = 0u32;

    for pd in days {
        if pd.day_kind == DayKind::EmptySlot {
            continue;
        }
        let is_wd = pd.day_kind == DayKind::Weekday;
        if is_wd {
            workdays_total += 1;
        }
        if let Some(ref e) = pd.entry {
            let has_shift = e
                .shift_code
                .as_deref()
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            let has_sabtu = e
                .sabtu_shift
                .as_deref()
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            if has_shift || has_sabtu || e.ot_biasa > 0.0 || e.ot_libur > 0.0 {
                days_filled += 1;
            } else if is_wd {
                workdays_missing += 1;
            }

            if let Some(code) = e.shift_code.as_deref() {
                match code.trim().to_ascii_lowercase().as_str() {
                    "x1" | "x2" => {
                        hadir_biasa += 1.0;
                        if pd.is_yakult_col {
                            yakult_count += 1;
                        }
                    }
                    "x3" => {
                        hadir_biasa += 1.0;
                        s3_count += 1;
                        if pd.is_yakult_col {
                            yakult_count += 1;
                        }
                    }
                    "s" => sakit_count += 1,
                    "skd" => skd_count += 1,
                    "i" => izin_count += 1,
                    "a" => alfa_count += 1,
                    _ => {}
                }
            }

            if let Some(scode) = e.sabtu_shift.as_deref() {
                match scode.trim().to_ascii_lowercase().as_str() {
                    "x1" | "x2" => hadir_sabtu += 1.0,
                    "x3" => {
                        hadir_sabtu += 1.0;
                        s3_count += 1;
                    }
                    _ => {}
                }
            }

            ot_biasa_jam += e.ot_biasa;
            ot_libur_jam += e.ot_libur;
        } else if is_wd {
            workdays_missing += 1;
        }
    }

    let total_ot_jam = ot_biasa_jam + ot_libur_jam;
    let gaji_pokok = db.settings.gaji_pokok;
    let upah_ot_biasa = ot_biasa_jam * db.settings.tarif_ot_biasa;
    let upah_ot_libur = ot_libur_jam * db.settings.tarif_ot_libur;
    let total_upah_ot = upah_ot_biasa + upah_ot_libur;
    let total_gaji = gaji_pokok + total_upah_ot;

    let first_date = days.iter().find_map(|d| d.date.as_deref());
    let last_date = days.iter().rev().find_map(|d| d.date.as_deref());
    let range_label = match (first_date, last_date) {
        (Some(a), Some(b)) => {
            let da = NaiveDate::parse_from_str(a, "%Y-%m-%d").ok();
            let db_d = NaiveDate::parse_from_str(b, "%Y-%m-%d").ok();
            match (da, db_d) {
                (Some(na), Some(nb)) => format!(
                    "{} {} {} – {} {} {}",
                    na.day(),
                    month_short_id(na.month()),
                    na.year(),
                    nb.day(),
                    month_short_id(nb.month()),
                    nb.year()
                ),
                _ => format!("{a} – {b}"),
            }
        }
        _ => String::new(),
    };

    PeriodSummary {
        period_year,
        period_month,
        period_label: format!("{} {}", month_name_id(period_month), period_year),
        range_label,
        hadir_biasa,
        hadir_sabtu,
        s3_count,
        yakult_count,
        sakit_count,
        skd_count,
        izin_count,
        alfa_count,
        ot_biasa_jam,
        ot_libur_jam,
        total_ot_jam,
        gaji_pokok,
        upah_ot_biasa,
        upah_ot_libur,
        total_upah_ot,
        total_gaji,
        days_filled,
        workdays_total,
        workdays_missing,
    }
}

pub fn parse_hhmm(s: &str) -> Option<i32> {
    let parts: Vec<&str> = s.trim().split(':').collect();
    if parts.len() != 2 {
        return None;
    }
    let h: i32 = parts[0].parse().ok()?;
    let m: i32 = parts[1].parse().ok()?;
    if !(0..=23).contains(&h) || !(0..=59).contains(&m) {
        return None;
    }
    Some(h * 60 + m)
}

fn apply_rounding(raw_minutes: i32, mode: &RoundingMode) -> f64 {
    if raw_minutes <= 0 {
        return 0.0;
    }
    let hours = raw_minutes as f64 / 60.0;
    match mode {
        RoundingMode::FloorHour => (hours + 1e-9).floor(),
        RoundingMode::HalfHour => ((hours * 2.0) + 1e-9).floor() / 2.0,
        RoundingMode::NearestHour => hours.round(),
    }
}

/// Calculates overtime hours from checkout time using the user's real factory schedule:
/// - Weekday: masuk 07:30, mulai hitung OT 17:00 -> pulang 21:00 = 4 jam OT Biasa!
/// - Holiday/Sat/Sun: (pulang - masuk) - istirahat (default 60 mnt jika durasi > 4 jam) -> OT Libur!
pub fn calculate_ot_preview(
    date_str: &str,
    jam_masuk: Option<&str>,
    jam_pulang: &str,
    custom_holidays: &[HolidayItem],
    settings: &Settings,
) -> Result<OtPreview, String> {
    let date = NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
        .map_err(|_| format!("Format tanggal tidak valid: {date_str}"))?;
    let (day_kind, _) = classify_day(date, custom_holidays);
    let is_hol = is_holiday_kind(&day_kind);

    let in_str = jam_masuk
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&settings.jam_masuk_normal);
    let in_min = parse_hhmm(in_str).ok_or_else(|| format!("Jam masuk tidak valid: {in_str}"))?;
    let mut out_min =
        parse_hhmm(jam_pulang).ok_or_else(|| format!("Jam pulang tidak valid: {jam_pulang}"))?;

    // Handle overnight shift checkout (e.g., masuk 07:30/21:00, pulang 01:00 next day)
    if out_min < in_min {
        out_min += 24 * 60;
    }

    let (ot_hours, rate, explanation) = if is_hol {
        let gross = out_min - in_min;
        let deduct = if gross > 240 {
            settings.istirahat_libur_menit as i32
        } else {
            0
        };
        let net_min = (gross - deduct).max(0);
        let hrs = apply_rounding(net_min, &settings.rounding_mode);
        let exp = if deduct > 0 {
            format!(
                "Libur: {in_str}–{jam_pulang} dikurangi {deduct} mnt istirahat = {} jam",
                format_hours_compact(hrs)
            )
        } else {
            format!(
                "Libur: {in_str}–{jam_pulang} = {} jam",
                format_hours_compact(hrs)
            )
        };
        (hrs, settings.tarif_ot_libur, exp)
    } else {
        let start_ot_min = parse_hhmm(&settings.jam_pulang_mulai_ot)
            .ok_or_else(|| "Jam mulai OT di pengaturan tidak valid".to_string())?;
        // Adjust start_ot relative to in_min if overnight checkout
        let effective_start = if out_min >= 24 * 60 && start_ot_min < in_min {
            start_ot_min + 24 * 60
        } else {
            start_ot_min
        };
        let net_min = (out_min - effective_start).max(0);
        let hrs = apply_rounding(net_min, &settings.rounding_mode);
        let exp = format!(
            "Hari biasa: pulang {jam_pulang} − mulai OT {} = {} jam",
            settings.jam_pulang_mulai_ot,
            format_hours_compact(hrs)
        );
        (hrs, settings.tarif_ot_biasa, exp)
    };

    Ok(OtPreview {
        date: date_str.to_string(),
        day_kind,
        ot_hours,
        rate_per_hour: rate,
        estimated_pay: ot_hours * rate,
        is_holiday_rate: is_hol,
        explanation,
    })
}

pub fn format_hours_compact(h: f64) -> String {
    if (h - h.round()).abs() < 1e-6 {
        format!("{}", h.round() as i64)
    } else {
        format!("{h:.1}")
    }
}

/// Computes Excel-compatible Masa Kerja text like "6 tahun 5 bulan "
pub fn compute_masa_kerja(tgl_masuk: Option<&str>, today: NaiveDate) -> String {
    let Some(s) = tgl_masuk.filter(|s| !s.trim().is_empty()) else {
        return String::new();
    };
    let Ok(start) = NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d") else {
        return String::new();
    };
    if start > today {
        return "0 tahun 0 bulan".to_string();
    }
    let mut years = today.year() - start.year();
    let mut months = today.month() as i32 - start.month() as i32;
    if today.day() < start.day() {
        months -= 1;
    }
    if months < 0 {
        years -= 1;
        months += 12;
    }
    format!("{years} tahun {months} bulan ")
}

/// Builds an empty DayEntry or updates it cleanly according to day_kind and user settings.
pub fn build_entry_from_fields(
    day_kind: &DayKind,
    date: String,
    shift_code: Option<String>,
    sabtu_shift: Option<String>,
    jam_masuk: Option<String>,
    jam_pulang: Option<String>,
    ot_hours: Option<f64>,
    use_checkout_time: bool,
    note: String,
    custom_holidays: &[HolidayItem],
    settings: &Settings,
) -> Result<Option<DayEntry>, String> {
    let cleaned_shift = shift_code
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let cleaned_sabtu = sabtu_shift
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let cleaned_in = jam_masuk
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let cleaned_out = jam_pulang
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let is_absent = cleaned_shift
        .as_deref()
        .map(|c| matches!(c.to_ascii_lowercase().as_str(), "s" | "skd" | "i" | "a"))
        .unwrap_or(false);

    let (ot_biasa, ot_libur, manual_override, final_in, final_out) = if is_absent {
        (0.0, 0.0, false, None, None)
    } else if use_checkout_time {
        if let Some(ref out_s) = cleaned_out {
            let preview = calculate_ot_preview(
                &date,
                cleaned_in.as_deref(),
                out_s,
                custom_holidays,
                settings,
            )?;
            let eff_in = cleaned_in.or_else(|| Some(settings.jam_masuk_normal.clone()));
            if is_holiday_kind(day_kind) {
                (0.0, preview.ot_hours, false, eff_in, Some(out_s.clone()))
            } else {
                (preview.ot_hours, 0.0, false, eff_in, Some(out_s.clone()))
            }
        } else {
            (0.0, 0.0, false, cleaned_in, None)
        }
    } else {
        let hrs = ot_hours.unwrap_or(0.0).max(0.0);
        if is_holiday_kind(day_kind) {
            (0.0, hrs, true, cleaned_in, cleaned_out)
        } else {
            (hrs, 0.0, true, cleaned_in, cleaned_out)
        }
    };

    // If user completely cleared this date, delete the record
    if cleaned_shift.is_none()
        && cleaned_sabtu.is_none()
        && ot_biasa == 0.0
        && ot_libur == 0.0
        && final_out.is_none()
        && note.trim().is_empty()
    {
        return Ok(None);
    }

    Ok(Some(DayEntry {
        date,
        shift_code: cleaned_shift,
        sabtu_shift: cleaned_sabtu,
        jam_masuk: final_in,
        jam_pulang: final_out,
        ot_biasa,
        ot_libur,
        manual_override,
        note: note.trim().to_string(),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::create_default_db;

    #[test]
    fn checkout_21_00_is_4_hours_weekday() {
        let settings = Settings::default();
        let preview = calculate_ot_preview("2026-12-28", Some("07:30"), "21:00", &[], &settings)
            .expect("valid calculation");
        assert_eq!(preview.day_kind, DayKind::Weekday);
        assert_eq!(preview.ot_hours, 4.0);
        assert_eq!(preview.estimated_pay, 68_000.0);
    }

    #[test]
    fn checkout_22_00_is_5_hours_weekday() {
        let settings = Settings::default();
        let preview = calculate_ot_preview("2026-12-16", Some("07:30"), "22:00", &[], &settings)
            .expect("valid calculation");
        assert_eq!(preview.ot_hours, 5.0);
        assert_eq!(preview.estimated_pay, 85_000.0);
    }

    #[test]
    fn checkout_saturday_18_30_is_10_hours_holiday() {
        let settings = Settings::default();
        let preview = calculate_ot_preview("2026-12-12", Some("07:30"), "18:30", &[], &settings)
            .expect("valid calculation");
        assert_eq!(preview.day_kind, DayKind::Saturday);
        assert!(preview.is_holiday_rate);
        assert_eq!(preview.ot_hours, 10.0);
        assert_eq!(preview.estimated_pay, 210_000.0);
    }

    #[test]
    fn december_2026_seed_matches_exact_excel_and_salary() {
        let db = create_default_db();
        let days = build_period_days(&db, 2026, 12);
        assert_eq!(days.len(), 31);
        // Column O (index 5) is Nov 31 -> EmptySlot
        assert_eq!(days[5].col_letter, "O");
        assert_eq!(days[5].day_kind, DayKind::EmptySlot);
        // Dec 25 (index 30) is Christmas -> Holiday
        assert_eq!(days[30].col_letter, "AN");
        assert_eq!(days[30].day_kind, DayKind::Holiday);

        let sum = summarize_period(&db, 2026, 12, &days);
        assert_eq!(sum.hadir_biasa, 21.0);
        assert_eq!(sum.hadir_sabtu, 0.0);
        assert_eq!(sum.ot_biasa_jam, 85.0);
        assert_eq!(sum.ot_libur_jam, 10.0);
        assert_eq!(sum.total_ot_jam, 95.0);
        assert_eq!(sum.yakult_count, 5);
        assert_eq!(sum.upah_ot_biasa, 1_445_000.0);
        assert_eq!(sum.upah_ot_libur, 210_000.0);
        assert_eq!(sum.total_gaji, 4_955_000.0);
    }

    #[test]
    fn cutoff_period_assignment() {
        let d1 = NaiveDate::from_ymd_opt(2026, 12, 25).unwrap();
        assert_eq!(period_for_date(d1, 25), (2026, 12));
        let d2 = NaiveDate::from_ymd_opt(2026, 12, 26).unwrap();
        assert_eq!(period_for_date(d2, 25), (2027, 1));
    }
}
