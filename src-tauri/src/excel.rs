use crate::models::{AppDatabase, DayKind, ExportInfo, PeriodDay, PeriodSummary};
use crate::period::{build_period_days, month_name_id, summarize_period};
use chrono::{Local, NaiveDate};
use rust_xlsxwriter::{
    Color, Format, FormatAlign, FormatBorder, Formula, Workbook, Worksheet, XlsxError,
};
use std::fs;
use std::path::Path;

const COLOR_CYAN: u32 = 0x00FFFF;
const COLOR_GREEN_STATUS: u32 = 0x00B050;
const COLOR_YELLOW: u32 = 0xFFFF00;
const COLOR_RED: u32 = 0xFF0000;
const COLOR_SATURDAY: u32 = 0xA9D18E;
const COLOR_HOLIDAY: u32 = 0xF4B183;
const COLOR_WHITE: u32 = 0xFFFFFF;
const COLOR_FOOTER_GREEN: u32 = 0x00B050;
const COLOR_DARK_NAVY: u32 = 0x0F172A;
const COLOR_LIGHT_SLATE: u32 = 0xF1F5F9;

pub fn sanitize_file_part(input: &str) -> String {
    let mut out = String::new();
    for ch in input.trim().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
        } else if (ch == ' ' || ch == '-' || ch == '_') && !out.ends_with('_') {
            out.push('_');
        }
    }
    out.trim_matches('_').to_string()
}

pub fn export_file_name(db: &AppDatabase, year: i32, month: u32) -> String {
    let m = month_name_id(month);
    let m_title = format!(
        "{}{}",
        &m[..1],
        m[1..].to_ascii_lowercase()
    );
    let nama = sanitize_file_part(&db.profile.nama);
    let nama_part = if nama.is_empty() {
        "Karyawan".to_string()
    } else {
        nama
    };
    format!("Absensi_PT_HSRI_{m_title}_{year}_{nama_part}.xlsx")
}

/// Generates a pixel-faithful PT HSRI `.xlsx` workbook matching the "Rekap Support"
/// sheet layout (with live formulas + cached results + exact colors + merges + freeze panes + autoFilter)
/// plus an optional Sheet 2 "Rekap Gaji" linked directly via Excel formulas!
pub fn generate_excel_bytes(
    db: &AppDatabase,
    period_year: i32,
    period_month: u32,
) -> Result<(Vec<u8>, PeriodSummary), String> {
    let days = build_period_days(db, period_year, period_month);
    let summary = summarize_period(db, period_year, period_month, &days);

    let mut workbook = Workbook::new();

    // Sheet 1: Exact HR template ("Rekap Support" by default)
    let sheet1_name = sanitize_sheet_name(&db.profile.sheet_name, "Rekap Support");
    let ws = workbook.add_worksheet();
    ws.set_name(&sheet1_name).map_err(xlsx_err)?;
    write_attendance_sheet(ws, db, &days, &summary).map_err(xlsx_err)?;

    // Sheet 2: Salary & Checkout Log (linked to Sheet 1 via live cross-sheet formulas)
    if db.settings.include_salary_sheet {
        let ws2 = workbook.add_worksheet();
        ws2.set_name("Rekap Gaji").map_err(xlsx_err)?;
        write_salary_sheet(ws2, db, &sheet1_name, &days, &summary).map_err(xlsx_err)?;
    }

    let bytes = workbook.save_to_buffer().map_err(xlsx_err)?;
    Ok((bytes, summary))
}

pub fn generate_excel_to_dir(
    db: &AppDatabase,
    period_year: i32,
    period_month: u32,
    export_dir: &Path,
    auto_saved: bool,
) -> Result<ExportInfo, String> {
    fs::create_dir_all(export_dir).map_err(|e| format!("Gagal membuat folder export: {e}"))?;
    let (bytes, _summary) = generate_excel_bytes(db, period_year, period_month)?;
    let file_name = export_file_name(db, period_year, period_month);
    let target = export_dir.join(&file_name);
    let tmp = export_dir.join(format!("{file_name}.tmp"));
    fs::write(&tmp, &bytes).map_err(|e| format!("Gagal menulis Excel sementara: {e}"))?;
    if target.exists() {
        let _ = fs::remove_file(&target);
    }
    fs::rename(&tmp, &target).map_err(|e| format!("Gagal menyimpan file Excel: {e}"))?;

    Ok(ExportInfo {
        file_name,
        file_path: target.to_string_lossy().to_string(),
        updated_at: Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        size_bytes: bytes.len() as u64,
        auto_saved,
    })
}

fn sanitize_sheet_name(raw: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|c| !matches!(c, '\\' | '/' | '*' | '[' | ']' | ':' | '?'))
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.chars().take(31).collect()
    }
}

fn xlsx_err(e: XlsxError) -> String {
    format!("Gagal membuat Excel: {e}")
}

fn make_header_fmt(bg_hex: u32, font_size: f64) -> Format {
    Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(font_size)
        .set_background_color(Color::RGB(bg_hex))
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_text_wrap()
        .set_border(FormatBorder::Thin)
}

fn write_attendance_sheet(
    ws: &mut Worksheet,
    db: &AppDatabase,
    days: &[PeriodDay],
    summary: &PeriodSummary,
) -> Result<(), XlsxError> {
    let title_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(11.0);
    let sub_title_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(10.0)
        .set_underline(rust_xlsxwriter::FormatUnderline::Single);
    let date_ref_fmt = Format::new()
        .set_font_name("Arial")
        .set_font_size(9.0)
        .set_num_format("m/d/yyyy");

    // Top company headers (rows 1-5, 0-indexed rows 0-4)
    ws.write_string_with_format(0, 0, &db.profile.company_name, &title_fmt)?;
    ws.write_string_with_format(1, 0, &db.profile.dept_header, &sub_title_fmt)?;
    ws.write_string_with_format(3, 0, &db.profile.report_title, &title_fmt)?;
    ws.write_string_with_format(
        4,
        0,
        format!("BULAN : {}", summary.period_label),
        &title_fmt,
    )?;

    if let Some(first_d) = days.iter().find_map(|d| d.date.as_deref()) {
        if let Ok(nd) = NaiveDate::parse_from_str(first_d, "%Y-%m-%d") {
            ws.write_date_with_format(4, 6, &nd, &date_ref_fmt)?;
        }
    }

    // Column widths matching screenshot proportions
    ws.set_column_width(0, 4.5)?; // A: NO
    ws.set_column_width(1, 13.0)?; // B: NIK (hidden)
    ws.set_column_width(2, 18.0)?; // C: SUB
    ws.set_column_width(3, 24.0)?; // D: NAMA
    ws.set_column_width(4, 12.5)?; // E: TGL MASUK AWAL (hidden)
    ws.set_column_width(5, 3.0)?; // F: spacer (hidden)
    ws.set_column_width(6, 17.0)?; // G: MK (hidden)
    ws.set_column_width(7, 7.0)?; // H: STATUS
    ws.set_column_width(8, 5.5)?; // I: JENIS KELAMIN
    for c in 9..=39 {
        ws.set_column_width(c, 4.2)?; // J..AN: 26..25
    }
    ws.set_column_width(40, 7.5)?; // AO: HADIR KERJA Biasa
    ws.set_column_width(41, 7.5)?; // AP: HADIR KERJA Sabtu
    ws.set_column_width(42, 5.5)?; // AQ: S3 (hidden)
    ws.set_column_width(43, 7.0)?; // AR: Yakult (hidden)
    ws.set_column_width(44, 5.5)?; // AS: S
    ws.set_column_width(45, 5.5)?; // AT: SKD
    ws.set_column_width(46, 5.5)?; // AU: I
    ws.set_column_width(47, 5.5)?; // AV: A
    ws.set_column_width(48, 7.8)?; // AW: JAM OT BIASA
    ws.set_column_width(49, 7.8)?; // AX: JAM OT LIBUR
    ws.set_column_width(50, 7.8)?; // AY: TOT OT

    // Match hidden columns from the real HR template (B, E, F, G, AQ, AR)
    if db.settings.include_hidden_columns {
        ws.set_column_hidden(1)?; // B NIK
        ws.set_column_hidden(4)?; // E TGL MASUK
        ws.set_column_hidden(5)?; // F spacer
        ws.set_column_hidden(6)?; // G MK
        ws.set_column_hidden(42)?; // AQ S3
        ws.set_column_hidden(43)?; // AR Yakult
    }

    // Header row heights (rows 7-10 -> 0-indexed 6..9)
    ws.set_row_height(5, 8.0)?;
    ws.set_row_height(6, 18.0)?;
    ws.set_row_height(7, 18.0)?;
    ws.set_row_height(8, 18.0)?;
    ws.set_row_height(9, 14.0)?; // AutoFilter bar row 10

    let cyan_hdr = make_header_fmt(COLOR_CYAN, 9.0);
    let cyan_hdr_sm = make_header_fmt(COLOR_CYAN, 8.0);
    let green_hdr = make_header_fmt(COLOR_GREEN_STATUS, 9.0);
    let yellow_hdr = make_header_fmt(COLOR_YELLOW, 9.0);
    let red_hdr = make_header_fmt(COLOR_RED, 9.0);

    // Left headers A..I (rows 7..9 merged)
    ws.merge_range(6, 0, 8, 0, "NO", &cyan_hdr)?;
    ws.merge_range(6, 1, 8, 1, "NIK", &cyan_hdr)?;
    ws.merge_range(6, 2, 8, 2, "SUB", &cyan_hdr)?;
    ws.merge_range(6, 3, 8, 3, "NAMA", &cyan_hdr)?;
    ws.merge_range(6, 4, 8, 4, "TGL MASUK\nAWAL", &cyan_hdr_sm)?;
    ws.merge_range(6, 5, 8, 5, "", &cyan_hdr)?;
    ws.merge_range(6, 6, 8, 6, "MK", &cyan_hdr)?;
    ws.merge_range(6, 7, 8, 7, "STATUS", &cyan_hdr_sm)?;
    ws.merge_range(6, 8, 8, 8, "JENIS\nKELAMIN", &cyan_hdr_sm)?;

    // Cyan strip above dates (J7:AN8)
    ws.merge_range(6, 9, 7, 39, "", &cyan_hdr)?;

    // Date headers row 9 (0-indexed 8) with Excel formulas matching original HR sheet
    for (slot, pd) in days.iter().enumerate() {
        let col = (9 + slot) as u16;
        if pd.day_kind == DayKind::EmptySlot {
            ws.write_blank(8, col, &cyan_hdr)?;
        } else if slot == 0 || pd.day_num == 1 {
            ws.write_number_with_format(8, col, pd.day_num as f64, &cyan_hdr)?;
        } else {
            let prev_letter = &days[slot - 1].col_letter;
            let f = Formula::new(format!("=1+{prev_letter}9")).set_result(pd.day_num.to_string());
            ws.write_formula_with_format(8, col, f, &cyan_hdr)?;
        }
    }

    // Right summary headers
    ws.merge_range(6, 40, 8, 40, "HADIR\nKERJA\nBiasa", &cyan_hdr_sm)?;
    ws.merge_range(6, 41, 8, 41, "HADIR\nKERJA\nSabtu", &cyan_hdr_sm)?;
    ws.merge_range(6, 42, 8, 42, "S3", &cyan_hdr)?;
    ws.merge_range(6, 43, 8, 43, "Yakult", &cyan_hdr_sm)?;

    ws.merge_range(6, 44, 8, 44, "S", &green_hdr)?;
    ws.merge_range(6, 45, 8, 45, "SKD", &green_hdr)?;
    ws.merge_range(6, 46, 8, 46, "I", &yellow_hdr)?;
    ws.merge_range(6, 47, 8, 47, "A", &red_hdr)?;

    ws.merge_range(6, 48, 7, 49, "JAM OT", &cyan_hdr)?;
    ws.write_string_with_format(8, 48, "BIASA", &cyan_hdr_sm)?;
    ws.write_string_with_format(8, 49, "LIBUR", &cyan_hdr_sm)?;
    ws.merge_range(6, 50, 8, 50, "TOT OT", &cyan_hdr_sm)?;

    // Row 10 (0-indexed 9) filter spacer row with matching colors
    for col in 0..=50u16 {
        let bg = match col {
            44 | 45 => COLOR_GREEN_STATUS,
            46 => COLOR_YELLOW,
            47 => COLOR_RED,
            _ => COLOR_WHITE,
        };
        let f = Format::new()
            .set_background_color(Color::RGB(bg))
            .set_border(FormatBorder::Thin);
        ws.write_blank(9, col, &f)?;
    }

    // Employee block: 4 rows (Excel rows 11..14 -> 0-indexed 10..13)
    for r in 10..=13u32 {
        ws.set_row_height(r, 17.5)?;
    }

    let left_num_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.5)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let left_text_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.0)
        .set_align(FormatAlign::Left)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let left_center_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.0)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let join_date_fmt = Format::new()
        .set_font_name("Arial")
        .set_font_size(8.5)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("d-mmm-yy")
        .set_border(FormatBorder::Thin);

    // Fill left merged employee columns across rows 11..14
    ws.write_number_with_format(10, 0, db.profile.no as f64, &left_num_fmt)?;
    ws.write_string_with_format(10, 1, &db.profile.nik, &left_center_fmt)?;
    ws.write_string_with_format(10, 2, &db.profile.sub, &left_text_fmt)?;
    ws.write_string_with_format(10, 3, &db.profile.nama, &left_text_fmt)?;

    let empty_white = Format::new()
        .set_background_color(Color::RGB(COLOR_WHITE))
        .set_border(FormatBorder::Thin);
    for r in 11..=13u32 {
        for c in 0..=8u16 {
            ws.write_blank(r, c, &empty_white)?;
        }
    }
    // Better visual border on left block: merge A..I vertically across 11:14 or keep row 11 top with box
    ws.write_blank(10, 4, &join_date_fmt)?;
    ws.write_blank(10, 5, &empty_white)?;
    if let Some(tgl) = db.profile.tgl_masuk.as_deref() {
        if let Ok(nd) = NaiveDate::parse_from_str(tgl.trim(), "%Y-%m-%d") {
            ws.write_date_with_format(10, 4, &nd, &join_date_fmt)?;
            let mk_formula = Formula::new(
                "=\"\"&DATEDIF(E11,TODAY(),\"Y\")&\" tahun \"&DATEDIF(E11,TODAY(),\"YM\")&\" bulan \"",
            );
            ws.write_formula_with_format(10, 6, mk_formula, &left_center_fmt)?;
        } else {
            ws.write_blank(10, 6, &empty_white)?;
        }
    } else {
        ws.write_blank(10, 6, &empty_white)?;
    }
    ws.write_string_with_format(10, 7, &db.profile.status, &left_center_fmt)?;
    ws.write_string_with_format(10, 8, &db.profile.jenis_kelamin, &left_center_fmt)?;

    // Date grid cells J..AN (rows 11..14)
    for (slot, pd) in days.iter().enumerate() {
        let col = (9 + slot) as u16;
        let bg = match pd.day_kind {
            DayKind::Saturday => COLOR_SATURDAY,
            DayKind::Sunday | DayKind::Holiday => COLOR_HOLIDAY,
            DayKind::Weekday | DayKind::EmptySlot => COLOR_WHITE,
        };
        let shift_fmt = Format::new()
            .set_font_name("Arial")
            .set_font_size(8.5)
            .set_background_color(Color::RGB(bg))
            .set_align(FormatAlign::Center)
            .set_align(FormatAlign::VerticalCenter)
            .set_border(FormatBorder::Thin);
        let ot_fmt = Format::new()
            .set_font_name("Arial")
            .set_font_size(8.5)
            .set_background_color(Color::RGB(bg))
            .set_align(FormatAlign::Center)
            .set_align(FormatAlign::VerticalCenter)
            .set_num_format("0.#;0.#;")
            .set_border(FormatBorder::Thin);
        let blank_fmt = Format::new()
            .set_background_color(Color::RGB(bg))
            .set_border(FormatBorder::Thin);

        if let Some(ref e) = pd.entry {
            // Row 11: Shift hari biasa / S / SKD / I / A
            if let Some(ref sc) = e.shift_code {
                ws.write_string_with_format(10, col, sc, &shift_fmt)?;
            } else {
                ws.write_blank(10, col, &blank_fmt)?;
            }
            // Row 12: Shift hari Sabtu
            if let Some(ref ssc) = e.sabtu_shift {
                ws.write_string_with_format(11, col, ssc, &shift_fmt)?;
            } else {
                ws.write_blank(11, col, &blank_fmt)?;
            }
            // Row 13: Jam OT Biasa
            if e.ot_biasa > 0.0 {
                write_clean_number(ws, 12, col, e.ot_biasa, &ot_fmt, &shift_fmt)?;
            } else {
                ws.write_blank(12, col, &blank_fmt)?;
            }
            // Row 14: Jam OT Libur
            if e.ot_libur > 0.0 {
                write_clean_number(ws, 13, col, e.ot_libur, &ot_fmt, &shift_fmt)?;
            } else {
                ws.write_blank(13, col, &blank_fmt)?;
            }
        } else {
            for r in 10..=13u32 {
                ws.write_blank(r, col, &blank_fmt)?;
            }
        }
    }

    // Summary columns AO..AY merged vertically across rows 11..14 (0-indexed 10..13)
    let hadir_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.5)
        .set_background_color(Color::RGB(COLOR_WHITE))
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("_(* #,##0.0_);_(* (#,##0.0);_(* \"-\"??_);_(@_)")
        .set_border(FormatBorder::Thin);
    let count_int_white = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.5)
        .set_background_color(Color::RGB(COLOR_WHITE))
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("_(* #,##0_);_(* (#,##0);_(* \"-\"_);_(@_)")
        .set_border(FormatBorder::Thin);
    let count_ot_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.5)
        .set_background_color(Color::RGB(COLOR_WHITE))
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("#,##0.##")
        .set_border(FormatBorder::Thin);

    let make_status_fmt = |bg: u32| {
        Format::new()
            .set_bold()
            .set_font_name("Arial")
            .set_font_size(9.5)
            .set_background_color(Color::RGB(bg))
            .set_align(FormatAlign::Center)
            .set_align(FormatAlign::VerticalCenter)
            .set_num_format("_(* #,##0_);_(* (#,##0);_(* \"-\"_);_(@_)")
            .set_border(FormatBorder::Thin)
    };

    // AO: HADIR KERJA Biasa
    let f_ao = Formula::new(
        "=+COUNTIF(J11:AN11,\"x1\")+COUNTIF(J11:AN11,\"x2\")+COUNTIF(J11:AN11,\"x3\")",
    )
    .set_result(format!("{}", summary.hadir_biasa));
    ws.merge_range(10, 40, 13, 40, "", &hadir_fmt)?;
    ws.write_formula_with_format(10, 40, f_ao, &hadir_fmt)?;

    // AP: HADIR KERJA Sabtu
    let f_ap = Formula::new(
        "=+COUNTIF(J12:AN12,\"x1\")+COUNTIF(J12:AN12,\"x2\")+COUNTIF(J12:AN12,\"x3\")",
    )
    .set_result(format!("{}", summary.hadir_sabtu));
    ws.merge_range(10, 41, 13, 41, "", &hadir_fmt)?;
    ws.write_formula_with_format(10, 41, f_ap, &hadir_fmt)?;

    // AQ: S3 (hidden)
    let f_aq = Formula::new("=COUNTIF(J11:AN11,\"x3\")+COUNTIF(J12:AN12,\"x3\")")
        .set_result(summary.s3_count.to_string());
    ws.merge_range(10, 42, 13, 42, "", &hadir_fmt)?;
    ws.write_formula_with_format(10, 42, f_aq, &hadir_fmt)?;

    // AR: Yakult (hidden) - exact HR template formula columns K,M,R,T,Y,AA,AF,AH,AM
    let yakult_cols = ["K", "M", "R", "T", "Y", "AA", "AF", "AH", "AM"];
    let mut yparts = Vec::new();
    for sh in ["x1", "x2", "x3"] {
        for c in yakult_cols {
            yparts.push(format!("COUNTIF({c}11,\"{sh}\")"));
        }
    }
    let f_ar = Formula::new(format!("={}", yparts.join("+")))
        .set_result(summary.yakult_count.to_string());
    ws.merge_range(10, 43, 13, 43, "", &count_int_white)?;
    ws.write_formula_with_format(10, 43, f_ar, &count_int_white)?;

    // AS: S (Green), AT: SKD (Green), AU: I (Yellow), AV: A (Red)
    let f_s_fmt = make_status_fmt(COLOR_GREEN_STATUS);
    let f_i_fmt = make_status_fmt(COLOR_YELLOW);
    let f_a_fmt = make_status_fmt(COLOR_RED);

    ws.merge_range(10, 44, 13, 44, "", &f_s_fmt)?;
    ws.write_formula_with_format(
        10,
        44,
        Formula::new("=COUNTIF(J11:AN11,\"s\")").set_result(summary.sakit_count.to_string()),
        &f_s_fmt,
    )?;

    ws.merge_range(10, 45, 13, 45, "", &f_s_fmt)?;
    ws.write_formula_with_format(
        10,
        45,
        Formula::new("=COUNTIF(J11:AN11,\"skd\")").set_result(summary.skd_count.to_string()),
        &f_s_fmt,
    )?;

    ws.merge_range(10, 46, 13, 46, "", &f_i_fmt)?;
    ws.write_formula_with_format(
        10,
        46,
        Formula::new("=COUNTIF(J11:AN11,\"i\")").set_result(summary.izin_count.to_string()),
        &f_i_fmt,
    )?;

    ws.merge_range(10, 47, 13, 47, "", &f_a_fmt)?;
    ws.write_formula_with_format(
        10,
        47,
        Formula::new("=COUNTIF(J11:AN11,\"a\")").set_result(summary.alfa_count.to_string()),
        &f_a_fmt,
    )?;

    // AW: JAM OT BIASA, AX: JAM OT LIBUR, AY: TOT OT
    let ot_biasa_fmt = if summary.ot_biasa_jam > 0.0 {
        &count_ot_fmt
    } else {
        &count_int_white
    };
    ws.merge_range(10, 48, 13, 48, "", ot_biasa_fmt)?;
    ws.write_formula_with_format(
        10,
        48,
        Formula::new("=SUM(J13:AN13)").set_result(format_num_result(summary.ot_biasa_jam)),
        ot_biasa_fmt,
    )?;

    ws.merge_range(10, 49, 13, 49, "", &count_ot_fmt)?;
    ws.write_formula_with_format(
        10,
        49,
        Formula::new("=SUM(J14:AN14)").set_result(format_num_result(summary.ot_libur_jam)),
        &count_ot_fmt,
    )?;

    ws.merge_range(10, 50, 13, 50, "", &count_ot_fmt)?;
    ws.write_formula_with_format(
        10,
        50,
        Formula::new("=+AW11+AX11").set_result(format_num_result(summary.total_ot_jam)),
        &count_ot_fmt,
    )?;

    // Green bottom bar matching screenshot
    ws.set_row_height(14, 14.0)?;
    let footer_fmt = Format::new()
        .set_background_color(Color::RGB(COLOR_FOOTER_GREEN))
        .set_border(FormatBorder::Thin);
    for col in 0..=50u16 {
        ws.write_blank(14, col, &footer_fmt)?;
    }

    // Freeze rows 1..10 & columns A..I, plus AutoFilter row 10
    ws.set_freeze_panes(10, 9)?;
    ws.autofilter(9, 0, 13, 50)?;
    ws.set_landscape();
    ws.set_print_fit_to_pages(1, 0);

    Ok(())
}

fn write_clean_number(
    ws: &mut Worksheet,
    row: u32,
    col: u16,
    val: f64,
    dec_fmt: &Format,
    _fallback: &Format,
) -> Result<(), XlsxError> {
    let clean = if (val - val.round()).abs() < 1e-6 {
        val.round()
    } else {
        val
    };
    ws.write_number_with_format(row, col, clean, dec_fmt)?;
    Ok(())
}

fn format_num_result(v: f64) -> String {
    if (v - v.round()).abs() < 1e-6 {
        format!("{}", v.round() as i64)
    } else {
        format!("{v}")
    }
}

fn write_salary_sheet(
    ws: &mut Worksheet,
    db: &AppDatabase,
    sheet1_name: &str,
    days: &[PeriodDay],
    summary: &PeriodSummary,
) -> Result<(), XlsxError> {
    let s1 = format!("'{}'", sheet1_name.replace('\'', "''"));

    ws.set_column_width(0, 15.0)?;
    ws.set_column_width(1, 10.0)?;
    ws.set_column_width(2, 11.0)?;
    ws.set_column_width(3, 12.0)?;
    ws.set_column_width(4, 12.0)?;
    ws.set_column_width(5, 11.0)?;
    ws.set_column_width(6, 11.0)?;
    ws.set_column_width(7, 26.0)?;

    let banner = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(13.0)
        .set_font_color(Color::RGB(COLOR_WHITE))
        .set_background_color(Color::RGB(COLOR_DARK_NAVY))
        .set_align(FormatAlign::Left)
        .set_align(FormatAlign::VerticalCenter);
    let sub_banner = Format::new()
        .set_font_name("Arial")
        .set_font_size(9.5)
        .set_font_color(Color::RGB(0xCBD5E1))
        .set_background_color(Color::RGB(COLOR_DARK_NAVY))
        .set_align(FormatAlign::Left)
        .set_align(FormatAlign::VerticalCenter);

    ws.set_row_height(0, 26.0)?;
    ws.set_row_height(1, 18.0)?;
    ws.merge_range(
        0,
        0,
        0,
        7,
        &format!("  REKAP GAJI & LEMBUR — {}", db.profile.nama),
        &banner,
    )?;
    ws.merge_range(
        1,
        0,
        1,
        7,
        &format!(
            "  {}  •  Periode {} ({})",
            db.profile.company_name, summary.period_label, summary.range_label
        ),
        &sub_banner,
    )?;

    let tbl_hdr = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(9.5)
        .set_background_color(Color::RGB(COLOR_CYAN))
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let label_fmt = Format::new()
        .set_font_name("Arial")
        .set_font_size(10.0)
        .set_align(FormatAlign::Left)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let label_bold = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(10.5)
        .set_background_color(Color::RGB(COLOR_LIGHT_SLATE))
        .set_align(FormatAlign::Left)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let num_hrs = Format::new()
        .set_font_name("Arial")
        .set_font_size(10.0)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("#,##0.##")
        .set_border(FormatBorder::Thin);
    let rp_fmt = Format::new()
        .set_font_name("Arial")
        .set_font_size(10.0)
        .set_align(FormatAlign::Right)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("\"Rp \"#,##0")
        .set_border(FormatBorder::Thin);
    let rp_total_fmt = Format::new()
        .set_bold()
        .set_font_name("Arial")
        .set_font_size(11.0)
        .set_background_color(Color::RGB(0xDCFCE7))
        .set_align(FormatAlign::Right)
        .set_align(FormatAlign::VerticalCenter)
        .set_num_format("\"Rp \"#,##0")
        .set_border(FormatBorder::Thin);

    // Salary summary table (rows 4..8)
    ws.set_row_height(3, 21.0)?;
    ws.merge_range(3, 0, 3, 2, "KOMPONEN GAJI", &tbl_hdr)?;
    ws.write_string_with_format(3, 3, "QTY / JAM", &tbl_hdr)?;
    ws.write_string_with_format(3, 4, "TARIF", &tbl_hdr)?;
    ws.merge_range(3, 5, 3, 7, "JUMLAH (RP)", &tbl_hdr)?;

    // Row 5: Gaji Pokok
    ws.set_row_height(4, 20.0)?;
    ws.merge_range(4, 0, 4, 2, "Gaji Pokok", &label_fmt)?;
    ws.write_number_with_format(4, 3, 1.0, &num_hrs)?;
    ws.write_number_with_format(4, 4, db.settings.gaji_pokok, &rp_fmt)?;
    ws.merge_range(4, 5, 4, 7, "", &rp_fmt)?;
    ws.write_formula_with_format(
        4,
        5,
        Formula::new("=D5*E5").set_result(format_num_result(summary.gaji_pokok)),
        &rp_fmt,
    )?;

    // Row 6: OT Hari Biasa (linked to Sheet 1 AW11!)
    ws.set_row_height(5, 20.0)?;
    ws.merge_range(5, 0, 5, 2, "Lembur Hari Biasa (OT Biasa)", &label_fmt)?;
    ws.write_formula_with_format(
        5,
        3,
        Formula::new(format!("={s1}!AW11")).set_result(format_num_result(summary.ot_biasa_jam)),
        &num_hrs,
    )?;
    ws.write_number_with_format(5, 4, db.settings.tarif_ot_biasa, &rp_fmt)?;
    ws.merge_range(5, 5, 5, 7, "", &rp_fmt)?;
    ws.write_formula_with_format(
        5,
        5,
        Formula::new("=D6*E6").set_result(format_num_result(summary.upah_ot_biasa)),
        &rp_fmt,
    )?;

    // Row 7: OT Hari Libur (linked to Sheet 1 AX11!)
    ws.set_row_height(6, 20.0)?;
    ws.merge_range(6, 0, 6, 2, "Lembur Hari Libur (Sabtu/Minggu/LN)", &label_fmt)?;
    ws.write_formula_with_format(
        6,
        3,
        Formula::new(format!("={s1}!AX11")).set_result(format_num_result(summary.ot_libur_jam)),
        &num_hrs,
    )?;
    ws.write_number_with_format(6, 4, db.settings.tarif_ot_libur, &rp_fmt)?;
    ws.merge_range(6, 5, 6, 7, "", &rp_fmt)?;
    ws.write_formula_with_format(
        6,
        5,
        Formula::new("=D7*E7").set_result(format_num_result(summary.upah_ot_libur)),
        &rp_fmt,
    )?;

    // Row 8: Total Estimasi Gaji
    ws.set_row_height(7, 23.0)?;
    ws.merge_range(7, 0, 7, 2, "TOTAL ESTIMASI GAJI", &label_bold)?;
    ws.write_formula_with_format(
        7,
        3,
        Formula::new("=D6+D7").set_result(format_num_result(summary.total_ot_jam)),
        &num_hrs,
    )?;
    ws.write_blank(7, 4, &label_bold)?;
    ws.merge_range(7, 5, 7, 7, "", &rp_total_fmt)?;
    ws.write_formula_with_format(
        7,
        5,
        Formula::new("=SUM(F5:F7)").set_result(format_num_result(summary.total_gaji)),
        &rp_total_fmt,
    )?;

    // Daily checkout log header (row 10)
    ws.set_row_height(9, 20.0)?;
    let log_headers = [
        "Tanggal",
        "Hari",
        "Shift",
        "Jam Masuk",
        "Jam Pulang",
        "OT Biasa",
        "OT Libur",
        "Catatan / Keterangan",
    ];
    for (c, h) in log_headers.iter().enumerate() {
        ws.write_string_with_format(9, c as u16, *h, &tbl_hdr)?;
    }

    let mut row = 10u32;
    for pd in days {
        if pd.day_kind == DayKind::EmptySlot {
            continue;
        }
        let bg = match pd.day_kind {
            DayKind::Saturday => COLOR_SATURDAY,
            DayKind::Sunday | DayKind::Holiday => COLOR_HOLIDAY,
            _ => COLOR_WHITE,
        };
        let cell_center = Format::new()
            .set_font_name("Arial")
            .set_font_size(9.0)
            .set_background_color(Color::RGB(bg))
            .set_align(FormatAlign::Center)
            .set_border(FormatBorder::Thin);
        let cell_left = Format::new()
            .set_font_name("Arial")
            .set_font_size(9.0)
            .set_background_color(Color::RGB(bg))
            .set_align(FormatAlign::Left)
            .set_border(FormatBorder::Thin);
        let cell_num = Format::new()
            .set_font_name("Arial")
            .set_font_size(9.0)
            .set_background_color(Color::RGB(bg))
            .set_align(FormatAlign::Center)
            .set_num_format("#,##0.##")
            .set_border(FormatBorder::Thin);

        let date_label = pd.date.as_deref().unwrap_or("");
        ws.write_string_with_format(row, 0, date_label, &cell_center)?;
        ws.write_string_with_format(row, 1, &pd.weekday_full, &cell_center)?;

        if let Some(ref e) = pd.entry {
            let sc = e
                .shift_code
                .as_deref()
                .or(e.sabtu_shift.as_deref())
                .unwrap_or("-");
            ws.write_string_with_format(row, 2, sc, &cell_center)?;
            ws.write_string_with_format(
                row,
                3,
                e.jam_masuk.as_deref().unwrap_or("-"),
                &cell_center,
            )?;
            ws.write_string_with_format(
                row,
                4,
                e.jam_pulang.as_deref().unwrap_or("-"),
                &cell_center,
            )?;
            if e.ot_biasa > 0.0 {
                ws.write_number_with_format(row, 5, e.ot_biasa, &cell_num)?;
            } else {
                ws.write_blank(row, 5, &cell_center)?;
            }
            if e.ot_libur > 0.0 {
                ws.write_number_with_format(row, 6, e.ot_libur, &cell_num)?;
            } else {
                ws.write_blank(row, 6, &cell_center)?;
            }
            let note = if !e.note.is_empty() {
                e.note.clone()
            } else if let Some(ref h) = pd.holiday_name {
                h.clone()
            } else {
                String::new()
            };
            ws.write_string_with_format(row, 7, &note, &cell_left)?;
        } else {
            ws.write_blank(row, 2, &cell_center)?;
            ws.write_blank(row, 3, &cell_center)?;
            ws.write_blank(row, 4, &cell_center)?;
            ws.write_blank(row, 5, &cell_center)?;
            ws.write_blank(row, 6, &cell_center)?;
            let note = pd.holiday_name.clone().unwrap_or_default();
            ws.write_string_with_format(row, 7, &note, &cell_left)?;
        }
        row += 1;
    }

    ws.set_freeze_panes(10, 0)?;
    ws.set_print_fit_to_pages(1, 0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::create_default_db;

    #[test]
    fn generates_valid_xlsx_bytes() {
        let db = create_default_db();
        let (bytes, sum) = generate_excel_bytes(&db, 2026, 12).expect("xlsx generation");
        assert!(bytes.len() > 2000);
        // ZIP signature PK\x03\x04
        assert_eq!(&bytes[..4], &[0x50, 0x4B, 0x03, 0x04]);
        assert_eq!(sum.total_ot_jam, 95.0);
        assert_eq!(sum.total_gaji, 4_955_000.0);
    }
}
