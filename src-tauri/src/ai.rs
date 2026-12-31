use crate::models::{AppDatabase, DayKind, SaveDayInput};
use crate::period::{
    build_period_days, calculate_ot_preview, classify_day, format_hours_compact, is_holiday_kind,
    month_short_id, next_month, prev_month, summarize_period, weekday_full_id,
};
use chrono::{Datelike, Duration, NaiveDate, Weekday};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AiActionKind {
    SaveEntry,
    DeleteEntry,
    ExportExcel,
    OpenTab,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProposedAction {
    pub kind: AiActionKind,
    pub label: String,
    pub summary: String,
    pub save_input: Option<SaveDayInput>,
    pub delete_date: Option<String>,
    pub target_tab: Option<String>,
    pub date_label: Option<String>,
    pub ot_hours: Option<f64>,
    pub estimated_pay: Option<f64>,
    pub is_holiday_rate: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiHabitInsight {
    pub typical_checkout: String,
    pub avg_weekday_ot: f64,
    pub filled_days: u32,
    pub missing_days: u32,
    pub days_to_cutoff: i64,
    pub projected_ot_hours: f64,
    pub projected_total_gaji: f64,
    pub headline: String,
    pub subline: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiResponse {
    pub reply: String,
    pub action: Option<AiProposedAction>,
    pub suggestions: Vec<String>,
    pub insight: Option<AiHabitInsight>,
}

fn format_rp_id(val: f64) -> String {
    let rounded = val.round() as i64;
    let abs_str = rounded.abs().to_string();
    let mut out = String::new();
    for (i, ch) in abs_str.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            out.push('.');
        }
        out.push(ch);
    }
    let formatted: String = out.chars().rev().collect();
    if rounded < 0 {
        format!("-Rp {formatted}")
    } else {
        format!("Rp {formatted}")
    }
}

fn format_date_id(nd: NaiveDate) -> String {
    format!(
        "{}, {} {} {}",
        weekday_full_id(nd.weekday()),
        nd.day(),
        month_short_id(nd.month()),
        nd.year()
    )
}

fn parse_month_name(tok: &str) -> Option<u32> {
    match tok {
        "jan" | "januari" => Some(1),
        "feb" | "februari" => Some(2),
        "mar" | "maret" => Some(3),
        "apr" | "april" => Some(4),
        "mei" => Some(5),
        "jun" | "juni" => Some(6),
        "jul" | "juli" => Some(7),
        "agu" | "ags" | "agustus" => Some(8),
        "sep" | "sept" | "september" => Some(9),
        "okt" | "oktober" => Some(10),
        "nov" | "november" => Some(11),
        "des" | "desember" => Some(12),
        _ => None,
    }
}

fn parse_weekday_name(tok: &str) -> Option<Weekday> {
    match tok {
        "senin" | "sen" => Some(Weekday::Mon),
        "selasa" | "sel" => Some(Weekday::Tue),
        "rabu" | "rab" => Some(Weekday::Wed),
        "kamis" | "kam" => Some(Weekday::Thu),
        "jumat" | "jum'at" | "jum" => Some(Weekday::Fri),
        "sabtu" | "sab" => Some(Weekday::Sat),
        "minggu" | "min" | "ahad" => Some(Weekday::Sun),
        _ => None,
    }
}

fn parse_iso_in_text(lower: &str) -> Option<NaiveDate> {
    for tok in lower.split_whitespace() {
        let clean = tok.trim_matches(|c: char| !c.is_ascii_digit() && c != '-');
        if clean.len() == 10 {
            if let Ok(nd) = NaiveDate::parse_from_str(clean, "%Y-%m-%d") {
                return Some(nd);
            }
        }
    }
    None
}

fn tokenize(lower: &str) -> Vec<String> {
    lower
        .split(|c: char| c.is_whitespace() || c == ',' || c == ';' || c == '?' || c == '!')
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .collect()
}

fn resolve_date(
    lower: &str,
    tokens: &[String],
    today: NaiveDate,
    active_year: i32,
    active_month: u32,
    cutoff_day: u32,
) -> (NaiveDate, bool) {
    if let Some(nd) = parse_iso_in_text(lower) {
        return (nd, true);
    }
    if lower.contains("kemarin") || lower.contains("kemaren") || lower.contains("kmrn") {
        return (today - Duration::days(1), true);
    }
    if lower.contains("besok") || lower.contains("bsk") {
        return (today + Duration::days(1), true);
    }
    if lower.contains("hari ini")
        || lower.contains("hr ini")
        || lower.contains("sekarang")
        || lower.contains("skrg")
        || lower.contains("tadi")
    {
        return (today, true);
    }

    // Check explicit "tgl 12" / "tanggal 12" / "12 des"
    for i in 0..tokens.len() {
        if (tokens[i] == "tgl" || tokens[i] == "tanggal") && i + 1 < tokens.len() {
            if let Ok(day) = tokens[i + 1].trim_end_matches('.').parse::<u32>() {
                if (1..=31).contains(&day) {
                    let explicit_m = tokens.get(i + 2).and_then(|t| parse_month_name(t));
                    if let Some(nd) = pick_day_in_cycle(day, explicit_m, active_year, active_month, cutoff_day) {
                        return (nd, true);
                    }
                }
            }
        }
        if i + 1 < tokens.len() {
            if let Ok(day) = tokens[i].parse::<u32>() {
                if (1..=31).contains(&day) {
                    if let Some(m) = parse_month_name(&tokens[i + 1]) {
                        if let Some(nd) = pick_day_in_cycle(day, Some(m), active_year, active_month, cutoff_day) {
                            return (nd, true);
                        }
                    }
                }
            }
        }
    }

    // Check weekday reference ("sabtu", "minggu", "jumat lalu")
    for tok in tokens {
        if let Some(target_wd) = parse_weekday_name(tok) {
            for offset in 0..7 {
                let candidate = today - Duration::days(offset);
                if candidate.weekday() == target_wd {
                    return (candidate, true);
                }
            }
        }
    }

    (today, false)
}

fn pick_day_in_cycle(
    day: u32,
    explicit_month: Option<u32>,
    active_year: i32,
    active_month: u32,
    cutoff_day: u32,
) -> Option<NaiveDate> {
    if let Some(m) = explicit_month {
        let (py, pm) = prev_month(active_year, active_month);
        let y = if m == pm {
            py
        } else if m == active_month {
            active_year
        } else {
            let (ny, nm) = next_month(active_year, active_month);
            if m == nm {
                ny
            } else {
                active_year
            }
        };
        return NaiveDate::from_ymd_opt(y, m, day);
    }
    if day > cutoff_day {
        let (py, pm) = prev_month(active_year, active_month);
        NaiveDate::from_ymd_opt(py, pm, day)
    } else {
        NaiveDate::from_ymd_opt(active_year, active_month, day)
    }
}

fn parse_hour_with_context(raw_h: u32, raw_m: u32, lower: &str, is_checkout: bool) -> Option<String> {
    if raw_m > 59 || raw_h > 24 {
        return None;
    }
    let has_pagi = lower.contains("pagi");
    let has_malam = lower.contains("malam") || lower.contains("mlm") || lower.contains("malem");
    let has_sore = lower.contains("sore");
    let has_siang = lower.contains("siang");

    let mut h = raw_h;
    if h == 24 {
        h = 0;
    } else if h == 12 && has_malam {
        h = 0;
    } else if (1..=11).contains(&h) {
        if has_malam || has_sore {
            h += 12;
        } else if has_siang && h <= 4 {
            h += 12;
        } else if !has_pagi && is_checkout && (5..=11).contains(&h) {
            // Indonesian casual checkout: "pulang jam 9" means 21:00, "pulang jam 8" means 20:00
            h += 12;
        }
    }

    if h > 23 {
        return None;
    }
    Some(format!("{h:02}:{raw_m:02}"))
}

fn parse_checkout_time(lower: &str, tokens: &[String]) -> Option<String> {
    // 1. "setengah 10" / "stgh 9" -> 21:30 / 20:30
    for i in 0..tokens.len() {
        if matches!(tokens[i].as_str(), "setengah" | "stgh" | "stengah") {
            if let Some(next_num) = tokens.get(i + 1).and_then(|t| t.parse::<u32>().ok()) {
                let adj = if next_num == 1 { 12 } else { next_num.saturating_sub(1) };
                return parse_hour_with_context(adj, 30, lower, true);
            }
        }
    }

    // 2. Explicit HH:MM or HH.MM anywhere (ignoring date strings like 2026-12-12)
    for tok in tokens {
        let trimmed = tok.trim_matches(|c: char| !c.is_ascii_digit() && c != ':' && c != '.');
        if let Some((hs, ms)) = trimmed.split_once(':').or_else(|| trimmed.split_once('.')) {
            if hs.len() <= 2 && ms.len() == 2 {
                if let (Ok(h), Ok(m)) = (hs.parse::<u32>(), ms.parse::<u32>()) {
                    if h <= 23 && m <= 59 {
                        return parse_hour_with_context(h, m, lower, true);
                    }
                }
            }
        }
    }

    // 3. After trigger words: "jam 9", "plg 21", "pulang 9", "keluar 8", "pukul 21"
    for i in 0..tokens.len() {
        let t = tokens[i].as_str();
        if matches!(t, "jam" | "pukul" | "plg" | "pulang" | "keluar" | "balik" | "selesai") {
            let mut j = i + 1;
            if tokens.get(j).map(|s| s.as_str()) == Some("jam") {
                j += 1;
            }
            if let Some(raw) = tokens.get(j) {
                let clean = raw.trim_end_matches('.');
                // Avoid eating "jam ot" or "4 jam"
                if let Ok(h) = clean.parse::<u32>() {
                    let next_word = tokens.get(j + 1).map(|s| s.as_str()).unwrap_or("");
                    if matches!(next_word, "jam" | "j" | "hr" | "hari" | "menit" | "mnt") {
                        continue;
                    }
                    // Skip plain day numbers like "pulang tgl 12"
                    if h <= 24 {
                        return parse_hour_with_context(h, 0, lower, true);
                    }
                }
            }
        }
    }

    None
}

fn parse_explicit_ot_hours(tokens: &[String]) -> Option<f64> {
    for i in 0..tokens.len() {
        let raw = tokens[i].replace(',', ".");
        // Match "4j" or "4.5j"
        if let Some(num_part) = raw.strip_suffix('j') {
            if let Ok(val) = num_part.parse::<f64>() {
                if (0.0..=24.0).contains(&val) && val > 0.0 {
                    return Some(val);
                }
            }
        }
        // Match "4 jam" or "3.5 jam"
        if let Ok(val) = raw.parse::<f64>() {
            let next = tokens.get(i + 1).map(|s| s.as_str()).unwrap_or("");
            if matches!(next, "jam" | "j") && (0.0..=24.0).contains(&val) {
                let prev = if i > 0 { tokens[i - 1].as_str() } else { "" };
                if prev != "jam" && prev != "pukul" {
                    return Some(val);
                }
            }
        }
    }
    None
}

fn parse_shift_code(lower: &str, tokens: &[String]) -> Option<String> {
    for tok in tokens {
        match tok.as_str() {
            "x1" => return Some("x1".to_string()),
            "x2" => return Some("x2".to_string()),
            "x3" => return Some("x3".to_string()),
            _ => {}
        }
    }
    if lower.contains("shift 1") || lower.contains("s1") {
        return Some("x1".to_string());
    }
    if lower.contains("shift 2") || lower.contains("s2") {
        return Some("x2".to_string());
    }
    if lower.contains("shift 3") || lower.contains("s3") {
        return Some("x3".to_string());
    }
    None
}

fn parse_absence(lower: &str, tokens: &[String]) -> Option<(&'static str, &'static str, String)> {
    let (code, label) = if tokens.iter().any(|t| t == "skd") {
        ("SKD", "SKD (Surat Dokter)")
    } else if tokens.iter().any(|t| t == "sakit") {
        ("S", "Sakit")
    } else if tokens.iter().any(|t| t == "izin" || t == "ijin") {
        ("I", "Izin")
    } else if tokens.iter().any(|t| t == "alfa" || t == "alpha" || t == "bolos") {
        ("A", "Alfa")
    } else if lower.contains("tidak masuk") || lower.contains("ga masuk") || lower.contains("gak masuk") {
        ("I", "Izin")
    } else {
        return None;
    };

    // Strip common filler words to keep concise optional note
    let mut note_parts = Vec::new();
    for t in tokens {
        if matches!(
            t.as_str(),
            "hari" | "ini" | "hr" | "kemarin" | "kmrn" | "kemaren" | "besok" | "bsk"
                | "tgl" | "tanggal" | "sakit" | "skd" | "izin" | "ijin" | "alfa" | "alpha"
                | "bolos" | "tidak" | "ga" | "gak" | "masuk" | "saya" | "aku" | "gue" | "gw"
                | "tolong" | "catat" | "isi" | "karena" | "krn" | "soalnya" | "ya" | "dong"
                | "senin" | "selasa" | "rabu" | "kamis" | "jumat" | "sabtu" | "minggu"
        ) || t.parse::<u32>().is_ok()
            || parse_month_name(t).is_some()
        {
            continue;
        }
        note_parts.push(t.as_str());
    }
    Some((code, label, note_parts.join(" ")))
}

/// Computes local habit insight & forecast strictly from recorded offline entries.
pub fn compute_habit_insight(
    db: &AppDatabase,
    year: i32,
    month: u32,
    today: NaiveDate,
) -> AiHabitInsight {
    let days = build_period_days(db, year, month);
    let summary = summarize_period(db, year, month, &days);

    // Count most frequent checkout time across ALL stored weekday entries
    let mut checkout_counts: BTreeMap<String, usize> = BTreeMap::new();
    let mut wd_ot_sum = 0.0;
    let mut wd_ot_cnt = 0usize;
    for entry in db.entries.values() {
        if entry.ot_biasa > 0.0 {
            wd_ot_sum += entry.ot_biasa;
            wd_ot_cnt += 1;
            if let Some(ref out) = entry.jam_pulang {
                *checkout_counts.entry(out.clone()).or_insert(0) += 1;
            }
        }
    }

    let typical_checkout = checkout_counts
        .into_iter()
        .max_by_key(|(_, cnt)| *cnt)
        .map(|(t, _)| t)
        .unwrap_or_else(|| db.settings.default_jam_pulang.clone());

    let avg_weekday_ot = if wd_ot_cnt > 0 {
        (wd_ot_sum / wd_ot_cnt as f64 * 10.0).round() / 10.0
    } else {
        let preview = calculate_ot_preview(
            &today.format("%Y-%m-%d").to_string(),
            Some(&db.settings.jam_masuk_normal),
            &typical_checkout,
            &db.custom_holidays,
            &db.settings,
        );
        preview
            .map(|p| if p.is_holiday_rate { 4.0 } else { p.ot_hours })
            .unwrap_or(4.0)
    };

    // Days remaining until cutoff end of this period (or today's period)
    let period_end = days
        .iter()
        .rev()
        .find_map(|d| d.date.as_deref())
        .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
        .unwrap_or(today);
    let days_to_cutoff = (period_end - today).num_days().max(0);

    // Project missing weekdays using learned typical weekday OT
    let extra_ot = summary.workdays_missing as f64 * avg_weekday_ot;
    let projected_ot_hours = summary.total_ot_jam + extra_ot;
    let projected_total_gaji = summary.total_gaji + extra_ot * db.settings.tarif_ot_biasa;

    let headline = if wd_ot_cnt > 0 {
        format!(
            "Pola pulang favorit {typical_checkout} · rata-rata {}j/hari",
            format_hours_compact(avg_weekday_ot)
        )
    } else {
        format!("Target default pulang {typical_checkout} · siap mencatat")
    };

    let subline = if summary.workdays_missing > 0 {
        format!(
            "Sisa {} hari kerja kosong · estimasi tutup buku {}",
            summary.workdays_missing,
            format_rp_id(projected_total_gaji)
        )
    } else {
        format!(
            "Semua hari kerja terisi · tutup buku dalam {days_to_cutoff} hari"
        )
    };

    AiHabitInsight {
        typical_checkout,
        avg_weekday_ot,
        filled_days: summary.days_filled,
        missing_days: summary.workdays_missing,
        days_to_cutoff,
        projected_ot_hours,
        projected_total_gaji,
        headline,
        subline,
    }
}

pub fn process_local_ai(
    db: &AppDatabase,
    year: i32,
    month: u32,
    today: NaiveDate,
    message: &str,
) -> AiResponse {
    let raw = message.trim();
    let lower = raw.to_lowercase();
    let tokens = tokenize(&lower);
    let days = build_period_days(db, year, month);
    let summary = summarize_period(db, year, month, &days);
    let insight = compute_habit_insight(db, year, month, today);

    if raw.is_empty() {
        return AiResponse {
            reply: "Tulis perintah singkat seperti \"pulang jam 9\", \"kemarin sakit\", atau tanya \"total gaji bulan ini?\".".to_string(),
            action: None,
            suggestions: vec![
                "Pulang jam 9".to_string(),
                "Total gaji?".to_string(),
                "Hari kosong?".to_string(),
                "Prediksi tutup buku".to_string(),
            ],
            insight: Some(insight),
        };
    }

    // 1. Delete / Cancel intent (guard against accidental DB reset phrase)
    let has_delete = tokens
        .iter()
        .any(|t| matches!(t.as_str(), "hapus" | "batalin" | "batalkan" | "kosongin"))
        || (lower.contains("reset") && !lower.contains("data awal") && !lower.contains("semua"));
    if has_delete {
        let (target_date, _) =
            resolve_date(&lower, &tokens, today, year, month, db.settings.cutoff_day);
        let ds = target_date.format("%Y-%m-%d").to_string();
        let label = format_date_id(target_date);
        let has_entry = db.entries.contains_key(&ds);
        if !has_entry {
            return AiResponse {
                reply: format!("Tidak ada catatan tersimpan untuk {label}."),
                action: None,
                suggestions: vec!["Hari kosong?".to_string(), "Total gaji?".to_string()],
                insight: Some(insight),
            };
        }
        return AiResponse {
            reply: format!("Siap, mau menghapus catatan absensi & lembur pada {label}?"),
            action: Some(AiProposedAction {
                kind: AiActionKind::DeleteEntry,
                label: "Hapus Catatan".to_string(),
                summary: format!("Kosongkan entri {label}"),
                save_input: None,
                delete_date: Some(ds),
                target_tab: None,
                date_label: Some(label),
                ot_hours: None,
                estimated_pay: None,
                is_holiday_rate: None,
            }),
            suggestions: vec!["Total gaji?".to_string(), "Hari kosong?".to_string()],
            insight: Some(insight),
        };
    }

    // 2. Absence status intent ("hari ini sakit", "kemarin izin", "skd")
    if let Some((code, label_status, note)) = parse_absence(&lower, &tokens) {
        let (target_date, _) =
            resolve_date(&lower, &tokens, today, year, month, db.settings.cutoff_day);
        let ds = target_date.format("%Y-%m-%d").to_string();
        let date_label = format_date_id(target_date);
        let (day_kind, _) = classify_day(target_date, &db.custom_holidays);
        let is_hol = is_holiday_kind(&day_kind);
        let note_desc = if note.is_empty() {
            String::new()
        } else {
            format!(" · Catatan: {note}")
        };
        return AiResponse {
            reply: format!("Oke, saya siapkan status {label_status} ({code}) untuk {date_label}{note_desc}."),
            action: Some(AiProposedAction {
                kind: AiActionKind::SaveEntry,
                label: "Simpan Status".to_string(),
                summary: format!("{date_label} · Status {code}{note_desc}"),
                save_input: Some(SaveDayInput {
                    date: ds,
                    shift_code: if is_hol { None } else { Some(code.to_string()) },
                    sabtu_shift: if is_hol { Some(code.to_string()) } else { None },
                    jam_masuk: None,
                    jam_pulang: None,
                    ot_hours: Some(0.0),
                    use_checkout_time: false,
                    note,
                }),
                delete_date: None,
                target_tab: None,
                date_label: Some(date_label),
                ot_hours: Some(0.0),
                estimated_pay: Some(0.0),
                is_holiday_rate: Some(is_hol),
            }),
            suggestions: vec!["Total gaji?".to_string(), "Hari kosong?".to_string()],
            insight: Some(insight),
        };
    }

    // 3. Log checkout time / direct OT hours intent
    let has_log_verb = tokens.iter().any(|t| {
        matches!(
            t.as_str(),
            "pulang" | "plg" | "keluar" | "balik" | "selesai" | "catat" | "isi" | "masuk"
        )
    });
    let explicit_hours = parse_explicit_ot_hours(&tokens);
    let parsed_checkout = if has_log_verb || lower.contains("jam ") || lower.contains(':') || lower.contains("setengah") {
        parse_checkout_time(&lower, &tokens)
    } else {
        None
    };

    if explicit_hours.is_some() && !has_log_verb && parsed_checkout.is_none() {
        // Explicit "lembur 4 jam" or "ot 5j"
        if lower.contains("berapa") || lower.contains("total") {
            // Fall through to Q&A
        } else if let Some(hours) = explicit_hours {
            let (target_date, _) =
                resolve_date(&lower, &tokens, today, year, month, db.settings.cutoff_day);
            let ds = target_date.format("%Y-%m-%d").to_string();
            let date_label = format_date_id(target_date);
            let (day_kind, hol_name) = classify_day(target_date, &db.custom_holidays);
            let is_hol = is_holiday_kind(&day_kind);
            let rate = if is_hol {
                db.settings.tarif_ot_libur
            } else {
                db.settings.tarif_ot_biasa
            };
            let pay = hours * rate;
            let shift = parse_shift_code(&lower, &tokens)
                .unwrap_or_else(|| db.settings.default_shift.clone());
            let kind_tag = hol_name
                .map(|n| format!("Libur {n}"))
                .unwrap_or_else(|| {
                    if is_hol {
                        "Tarif Libur".to_string()
                    } else {
                        "Hari Biasa".to_string()
                    }
                });
            return AiResponse {
                reply: format!(
                    "Siap! Lembur {} jam ({kind_tag}) untuk {date_label} → +{}. Ketuk Simpan untuk memasukkan ke absensi & Excel.",
                    format_hours_compact(hours),
                    format_rp_id(pay)
                ),
                action: Some(AiProposedAction {
                    kind: AiActionKind::SaveEntry,
                    label: "Simpan Lembur".to_string(),
                    summary: format!(
                        "{date_label} · {} jam ({kind_tag})",
                        format_hours_compact(hours)
                    ),
                    save_input: Some(SaveDayInput {
                        date: ds,
                        shift_code: if is_hol { None } else { Some(shift) },
                        sabtu_shift: None,
                        jam_masuk: Some(db.settings.jam_masuk_normal.clone()),
                        jam_pulang: None,
                        ot_hours: Some(hours),
                        use_checkout_time: false,
                        note: String::new(),
                    }),
                    delete_date: None,
                    target_tab: None,
                    date_label: Some(date_label),
                    ot_hours: Some(hours),
                    estimated_pay: Some(pay),
                    is_holiday_rate: Some(is_hol),
                }),
                suggestions: vec!["Total gaji?".to_string(), "Hari kosong?".to_string()],
                insight: Some(insight),
            };
        }
    }

    if let Some(checkout) = parsed_checkout {
        let (target_date, _) =
            resolve_date(&lower, &tokens, today, year, month, db.settings.cutoff_day);
        let ds = target_date.format("%Y-%m-%d").to_string();
        let date_label = format_date_id(target_date);
        let shift = parse_shift_code(&lower, &tokens)
            .unwrap_or_else(|| db.settings.default_shift.clone());
        let (day_kind, hol_name) = classify_day(target_date, &db.custom_holidays);
        let is_hol = is_holiday_kind(&day_kind);

        if let Ok(prev) = calculate_ot_preview(
            &ds,
            Some(&db.settings.jam_masuk_normal),
            &checkout,
            &db.custom_holidays,
            &db.settings,
        ) {
            let kind_note = hol_name
                .map(|n| format!(" • Libur {n}"))
                .unwrap_or_else(|| if is_hol { " • Tarif Libur".to_string() } else { String::new() });
            return AiResponse {
                reply: format!(
                    "Terbaca pulang jam {checkout} pada {date_label}{kind_note}. Estimasi lembur {} jam (+{}). Tekan Simpan untuk langsung sync ke Excel.",
                    format_hours_compact(prev.ot_hours),
                    format_rp_id(prev.estimated_pay)
                ),
                action: Some(AiProposedAction {
                    kind: AiActionKind::SaveEntry,
                    label: "Simpan ke Absensi".to_string(),
                    summary: format!(
                        "{date_label} · {}Pulang {checkout}",
                        if is_hol { "".to_string() } else { format!("Shift {shift} · ") }
                    ),
                    save_input: Some(SaveDayInput {
                        date: ds,
                        shift_code: if is_hol { None } else { Some(shift) },
                        sabtu_shift: None,
                        jam_masuk: Some(db.settings.jam_masuk_normal.clone()),
                        jam_pulang: Some(checkout),
                        ot_hours: None,
                        use_checkout_time: true,
                        note: String::new(),
                    }),
                    delete_date: None,
                    target_tab: None,
                    date_label: Some(date_label),
                    ot_hours: Some(prev.ot_hours),
                    estimated_pay: Some(prev.estimated_pay),
                    is_holiday_rate: Some(is_hol),
                }),
                suggestions: vec!["Total gaji?".to_string(), "Prediksi tutup buku".to_string()],
                insight: Some(insight),
            };
        }
    }

    // 4. Export Excel intent
    if lower.contains("export")
        || lower.contains("ekspor")
        || lower.contains("unduh")
        || lower.contains("download")
        || lower.contains("excel")
        || lower.contains("xlsx")
    {
        return AiResponse {
            reply: format!(
                "File Excel {} siap dibuat langsung offline ({} jam OT · {}).",
                summary.period_label,
                format_hours_compact(summary.total_ot_jam),
                format_rp_id(summary.total_gaji)
            ),
            action: Some(AiProposedAction {
                kind: AiActionKind::ExportExcel,
                label: "Unduh .xlsx".to_string(),
                summary: format!("Export Excel {}", summary.period_label),
                save_input: None,
                delete_date: None,
                target_tab: None,
                date_label: None,
                ot_hours: Some(summary.total_ot_jam),
                estimated_pay: Some(summary.total_gaji),
                is_holiday_rate: None,
            }),
            suggestions: vec!["Total gaji?".to_string(), "Hari kosong?".to_string()],
            insight: Some(insight),
        };
    }

    // 5. Prediction / Habit Forecast intent
    if lower.contains("prediksi")
        || lower.contains("proyeksi")
        || lower.contains("akhir bulan")
        || lower.contains("perkiraan")
        || lower.contains("estimasi tutup")
    {
        return AiResponse {
            reply: format!(
                "Dari pola datamu, kamu paling sering pulang jam {} (rata-rata {} jam/hari kerja). Dengan {} hari kerja kosong tersisa di {}, estimasi akhir tutup buku mencapai {} jam OT atau total {}.",
                insight.typical_checkout,
                format_hours_compact(insight.avg_weekday_ot),
                insight.missing_days,
                summary.period_label,
                format_hours_compact(insight.projected_ot_hours),
                format_rp_id(insight.projected_total_gaji)
            ),
            action: None,
            suggestions: vec![
                "Hari kosong?".to_string(),
                "Lembur paling lama?".to_string(),
                "Unduh Excel".to_string(),
            ],
            insight: Some(insight),
        };
    }

    // 6. Missing workdays intent
    if lower.contains("kosong") || lower.contains("belum diisi") || lower.contains("bolong") || lower.contains("kurang") {
        let missing: Vec<String> = days
            .iter()
            .filter(|d| d.day_kind == DayKind::Weekday && d.entry.is_none() && d.date.is_some())
            .map(|d| format!("{} {}", d.day_num, d.month_short))
            .collect();
        if missing.is_empty() {
            return AiResponse {
                reply: format!(
                    "Mantap! Semua hari kerja pada periode {} sudah terisi lengkap ({} HK).",
                    summary.period_label,
                    summary.workdays_total
                ),
                action: Some(AiProposedAction {
                    kind: AiActionKind::ExportExcel,
                    label: "Unduh .xlsx".to_string(),
                    summary: format!("Export rekap {}", summary.period_label),
                    save_input: None,
                    delete_date: None,
                    target_tab: None,
                    date_label: None,
                    ot_hours: Some(summary.total_ot_jam),
                    estimated_pay: Some(summary.total_gaji),
                    is_holiday_rate: None,
                }),
                suggestions: vec!["Total gaji?".to_string(), "Prediksi tutup buku".to_string()],
                insight: Some(insight),
            };
        }
        let preview = if missing.len() > 8 {
            format!("{} (+{} lainnya)", missing[..8].join(", "), missing.len() - 8)
        } else {
            missing.join(", ")
        };
        return AiResponse {
            reply: format!(
                "Ada {} hari kerja yang belum diisi di {}: {preview}. Kamu bisa ketik contoh \"tgl {} pulang jam 9\".",
                missing.len(),
                summary.period_label,
                missing[0].split_whitespace().next().unwrap_or("28")
            ),
            action: Some(AiProposedAction {
                kind: AiActionKind::OpenTab,
                label: "Buka Tabel Absensi".to_string(),
                summary: format!("{} hari kerja kosong", missing.len()),
                save_input: None,
                delete_date: None,
                target_tab: Some("catat".to_string()),
                date_label: None,
                ot_hours: None,
                estimated_pay: None,
                is_holiday_rate: None,
            }),
            suggestions: vec!["Pulang jam 9".to_string(), "Prediksi tutup buku".to_string()],
            insight: Some(insight),
        };
    }

    // 7. Peak overtime day intent
    if lower.contains("paling lama")
        || lower.contains("rekor")
        || lower.contains("tertinggi")
        || lower.contains("terbanyak")
        || lower.contains("puncak")
    {
        let peak = days
            .iter()
            .filter_map(|d| {
                let e = d.entry.as_ref()?;
                let h = if is_holiday_kind(&d.day_kind) {
                    e.ot_libur
                } else {
                    e.ot_biasa
                };
                if h > 0.0 {
                    Some((d, h, is_holiday_kind(&d.day_kind)))
                } else {
                    None
                }
            })
            .max_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
        return if let Some((pd, hrs, is_hol)) = peak {
            let rate = if is_hol {
                db.settings.tarif_ot_libur
            } else {
                db.settings.tarif_ot_biasa
            };
            AiResponse {
                reply: format!(
                    "Lembur tertinggi di {} adalah {}, {} {} sebanyak {} jam (+{}).",
                    summary.period_label,
                    pd.weekday_full,
                    pd.day_num,
                    pd.month_short,
                    format_hours_compact(hrs),
                    format_rp_id(hrs * rate)
                ),
                action: None,
                suggestions: vec!["Total gaji?".to_string(), "Prediksi tutup buku".to_string()],
                insight: Some(insight),
            }
        } else {
            AiResponse {
                reply: format!("Belum ada catatan jam lembur pada periode {}.", summary.period_label),
                action: None,
                suggestions: vec!["Pulang jam 9".to_string(), "Kemarin pulang 22".to_string()],
                insight: Some(insight),
            }
        };
    }

    // 8. Cut-off countdown intent
    if lower.contains("tutup buku") || lower.contains("cut off") || lower.contains("cutoff") || lower.contains("sisa hari") {
        return AiResponse {
            reply: format!(
                "Siklus {} ditutup tanggal {} (sisa {} hari lagi dari hari ini). Saat ini {} hari sudah tercatat.",
                summary.period_label,
                db.settings.cutoff_day,
                insight.days_to_cutoff,
                summary.days_filled
            ),
            action: None,
            suggestions: vec!["Hari kosong?".to_string(), "Total gaji?".to_string()],
            insight: Some(insight),
        };
    }

    // 9. Tariff & rules intent
    if lower.contains("tarif") || lower.contains("aturan") || lower.contains("rumus") || lower.contains("perjam") || lower.contains("per jam") {
        return AiResponse {
            reply: format!(
                "Aturan aktif saat ini: Gaji Pokok {}, OT Biasa {}/jam (masuk {}, mulai OT {}), OT Libur {}/jam (potong istirahat {} mnt bila > 4 jam).",
                format_rp_id(db.settings.gaji_pokok),
                format_rp_id(db.settings.tarif_ot_biasa),
                db.settings.jam_masuk_normal,
                db.settings.jam_pulang_mulai_ot,
                format_rp_id(db.settings.tarif_ot_libur),
                db.settings.istirahat_libur_menit
            ),
            action: Some(AiProposedAction {
                kind: AiActionKind::OpenTab,
                label: "Ubah di Setelan".to_string(),
                summary: "Atur tarif, jam masuk & tutup buku".to_string(),
                save_input: None,
                delete_date: None,
                target_tab: Some("akun".to_string()),
                date_label: None,
                ot_hours: None,
                estimated_pay: None,
                is_holiday_rate: None,
            }),
            suggestions: vec!["Total gaji?".to_string(), "Pulang jam 9".to_string()],
            insight: Some(insight),
        };
    }

    // 10. Salary / OT summary intent
    if lower.contains("gaji")
        || lower.contains("upah")
        || lower.contains("lembur")
        || lower.contains("ot")
        || lower.contains("rekap")
        || lower.contains("total")
        || lower.contains("penghasilan")
        || lower.contains("pendapatan")
        || lower.contains("ringkasan")
    {
        return AiResponse {
            reply: format!(
                "Rekap {}:\n• Gaji Pokok: {}\n• OT Biasa: {} jam ({})\n• OT Libur: {} jam ({})\n• Total Estimasi: {} ({} HK hadir).",
                summary.period_label,
                format_rp_id(summary.gaji_pokok),
                format_hours_compact(summary.ot_biasa_jam),
                format_rp_id(summary.upah_ot_biasa),
                format_hours_compact(summary.ot_libur_jam),
                format_rp_id(summary.upah_ot_libur),
                format_rp_id(summary.total_gaji),
                summary.hadir_biasa as u32
            ),
            action: None,
            suggestions: vec![
                "Prediksi tutup buku".to_string(),
                "Hari kosong?".to_string(),
                "Unduh Excel".to_string(),
            ],
            insight: Some(insight),
        };
    }

    // 11. Greeting / help fallback
    AiResponse {
        reply: "Saya Asisten AI Lokal (100% offline, tanpa internet). Coba ketik:\n• \"pulang jam 9\" atau \"setengah 10\"\n• \"kemarin pulang 22\" atau \"tgl 12 pulang 18.30\"\n• \"hari ini sakit demam\" / \"izin\"\n• \"total gaji?\", \"hari kosong?\", atau \"prediksi tutup buku\"".to_string(),
        action: None,
        suggestions: vec![
            "Pulang jam 9".to_string(),
            "Total gaji?".to_string(),
            "Hari kosong?".to_string(),
            "Prediksi tutup buku".to_string(),
        ],
        insight: Some(insight),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::create_default_db;

    #[test]
    fn parses_casual_evening_checkout() {
        let db = create_default_db();
        let today = NaiveDate::from_ymd_opt(2026, 12, 31).unwrap();
        let res = process_local_ai(&db, 2027, 1, today, "pulang jam 9");
        let act = res.action.expect("should propose save action");
        assert_eq!(act.kind, AiActionKind::SaveEntry);
        let input = act.save_input.unwrap();
        assert_eq!(input.date, "2026-12-31");
        assert_eq!(input.jam_pulang.as_deref(), Some("21:00"));
        assert_eq!(act.ot_hours, Some(4.0));
        assert_eq!(act.estimated_pay, Some(68_000.0));
    }

    #[test]
    fn parses_setengah_sepuluh_and_yesterday() {
        let db = create_default_db();
        let today = NaiveDate::from_ymd_opt(2026, 12, 31).unwrap();
        let res = process_local_ai(&db, 2027, 1, today, "kemarin pulang setengah 10");
        let act = res.action.expect("should propose save action");
        let input = act.save_input.unwrap();
        assert_eq!(input.date, "2026-12-30");
        assert_eq!(input.jam_pulang.as_deref(), Some("21:30"));
    }

    #[test]
    fn parses_absence_with_note() {
        let db = create_default_db();
        let today = NaiveDate::from_ymd_opt(2026, 12, 31).unwrap();
        let res = process_local_ai(&db, 2027, 1, today, "hari ini sakit demam");
        let act = res.action.expect("should propose status action");
        let input = act.save_input.unwrap();
        assert_eq!(input.shift_code.as_deref(), Some("S"));
        assert_eq!(input.note, "demam");
    }

    #[test]
    fn answers_seeded_december_salary_summary() {
        let db = create_default_db();
        let today = NaiveDate::from_ymd_opt(2026, 12, 24).unwrap();
        let res = process_local_ai(&db, 2026, 12, today, "total gaji berapa?");
        assert!(res.reply.contains("Rp 4.955.000"));
        assert!(res.reply.contains("85 jam"));
        assert!(res.reply.contains("10 jam"));
    }

    #[test]
    fn learns_typical_checkout_and_forecasts() {
        let db = create_default_db();
        let today = NaiveDate::from_ymd_opt(2026, 12, 24).unwrap();
        let insight = compute_habit_insight(&db, 2026, 12, today);
        assert_eq!(insight.typical_checkout, "21:00");
        assert!(insight.avg_weekday_ot >= 4.0);
    }

    #[test]
    fn proposes_delete_for_existing_date() {
        let db = create_default_db();
        let today = NaiveDate::from_ymd_opt(2026, 12, 24).unwrap();
        let res = process_local_ai(&db, 2026, 12, today, "hapus tgl 12");
        let act = res.action.expect("should propose delete");
        assert_eq!(act.kind, AiActionKind::DeleteEntry);
        assert_eq!(act.delete_date.as_deref(), Some("2026-12-12"));
    }
}
