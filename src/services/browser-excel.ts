import type { PeriodView } from "../types/models";
import { buildExportFileName } from "../utils/format";

function sanitizeSheetName(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[\\/*[\]:?]/g, "").trim();
  return (cleaned || fallback).slice(0, 31);
}

const THIN_BORDER = {
  top: { style: "thin" as const, color: { argb: "FF000000" } },
  left: { style: "thin" as const, color: { argb: "FF000000" } },
  bottom: { style: "thin" as const, color: { argb: "FF000000" } },
  right: { style: "thin" as const, color: { argb: "FF000000" } },
};

function solidFill(hex: string) {
  return {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: `FF${hex}` },
  };
}

/**
 * Generator `.xlsx` asli untuk mode preview browser (`localhost:4173`) menggunakan lazy `exceljs`.
 * Di APK Android, fungsi ini tidak pernah di-load — seluruh export ditangani oleh `rust_xlsxwriter`.
 */
export async function generateBrowserXlsx(
  view: PeriodView
): Promise<{ fileName: string; bytes: Uint8Array; blob: Blob }> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const { profile, settings, days, summary } = view;
  const sheet1Name = sanitizeSheetName(profile.sheet_name, "Rekap Support");

  const ws = wb.addWorksheet(sheet1Name, {
    views: [{ state: "frozen", xSplit: 9, ySplit: 10, topLeftCell: "J11" }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // Top headers (rows 1..5)
  ws.getCell("A1").value = profile.company_name;
  ws.getCell("A1").font = { name: "Arial", size: 11, bold: true };
  ws.getCell("A2").value = profile.dept_header;
  ws.getCell("A2").font = { name: "Arial", size: 10, bold: true, underline: true };
  ws.getCell("A4").value = profile.report_title;
  ws.getCell("A4").font = { name: "Arial", size: 11, bold: true };
  ws.getCell("A5").value = `BULAN : ${summary.period_label}`;
  ws.getCell("A5").font = { name: "Arial", size: 11, bold: true };

  const firstDate = days.find((d) => d.date)?.date;
  if (firstDate) {
    const [yy, mm, dd] = firstDate.split("-").map(Number);
    const cellG5 = ws.getCell("G5");
    cellG5.value = new Date(Date.UTC(yy, mm - 1, dd));
    cellG5.numFmt = "m/d/yyyy";
    cellG5.font = { name: "Arial", size: 9 };
  }

  // Column widths (A..AY = 1..51 in ExcelJS 1-based indexing)
  const widths: Record<number, number> = {
    1: 4.5, 2: 13, 3: 18, 4: 24, 5: 12.5, 6: 3, 7: 17, 8: 7, 9: 5.5,
    41: 7.5, 42: 7.5, 43: 5.5, 44: 7, 45: 5.5, 46: 5.5, 47: 5.5, 48: 5.5,
    49: 7.8, 50: 7.8, 51: 7.8,
  };
  for (let c = 1; c <= 51; c++) {
    ws.getColumn(c).width = widths[c] ?? 4.2;
  }
  if (settings.include_hidden_columns) {
    for (const c of [2, 5, 6, 7, 43, 44]) {
      ws.getColumn(c).hidden = true;
    }
  }

  ws.getRow(6).height = 8;
  ws.getRow(7).height = 18;
  ws.getRow(8).height = 18;
  ws.getRow(9).height = 18;
  ws.getRow(10).height = 14;
  for (let r = 11; r <= 14; r++) ws.getRow(r).height = 17.5;
  ws.getRow(15).height = 14;

  const paintHeader = (r1: number, c1: number, r2: number, c2: number, text: string, bg: string, size = 9) => {
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    const cell = ws.getCell(r1, c1);
    cell.value = text;
    cell.fill = solidFill(bg);
    cell.font = { name: "Arial", size, bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        ws.getCell(r, c).border = THIN_BORDER;
        ws.getCell(r, c).fill = solidFill(bg);
      }
    }
  };

  paintHeader(7, 1, 9, 1, "NO", "00FFFF");
  paintHeader(7, 2, 9, 2, "NIK", "00FFFF");
  paintHeader(7, 3, 9, 3, "SUB", "00FFFF");
  paintHeader(7, 4, 9, 4, "NAMA", "00FFFF");
  paintHeader(7, 5, 9, 5, "TGL MASUK\nAWAL", "00FFFF", 8);
  paintHeader(7, 6, 9, 6, "", "00FFFF");
  paintHeader(7, 7, 9, 7, "MK", "00FFFF");
  paintHeader(7, 8, 9, 8, "STATUS", "00FFFF", 8);
  paintHeader(7, 9, 9, 9, "JENIS\nKELAMIN", "00FFFF", 8);
  paintHeader(7, 10, 8, 40, "", "00FFFF");

  days.forEach((pd, slot) => {
    const col = 10 + slot;
    const cell = ws.getCell(9, col);
    cell.fill = solidFill("00FFFF");
    cell.font = { name: "Arial", size: 9, bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = THIN_BORDER;
    if (pd.day_kind === "empty_slot") {
      cell.value = null;
    } else if (slot === 0 || pd.day_num === 1) {
      cell.value = pd.day_num;
    } else {
      cell.value = { formula: `1+${days[slot - 1].col_letter}9`, result: pd.day_num };
    }
  });

  paintHeader(7, 41, 9, 41, "HADIR\nKERJA\nBiasa", "00FFFF", 8);
  paintHeader(7, 42, 9, 42, "HADIR\nKERJA\nSabtu", "00FFFF", 8);
  paintHeader(7, 43, 9, 43, "S3", "00FFFF");
  paintHeader(7, 44, 9, 44, "Yakult", "00FFFF", 8);
  paintHeader(7, 45, 9, 45, "S", "00B050");
  paintHeader(7, 46, 9, 46, "SKD", "00B050");
  paintHeader(7, 47, 9, 47, "I", "FFFF00");
  paintHeader(7, 48, 9, 48, "A", "FF0000");
  paintHeader(7, 49, 8, 50, "JAM OT", "00FFFF");
  paintHeader(9, 49, 9, 49, "BIASA", "00FFFF", 8);
  paintHeader(9, 50, 9, 50, "LIBUR", "00FFFF", 8);
  paintHeader(7, 51, 9, 51, "TOT OT", "00FFFF", 8);

  // Filter row 10
  for (let c = 1; c <= 51; c++) {
    const bg = c === 45 || c === 46 ? "00B050" : c === 47 ? "FFFF00" : c === 48 ? "FF0000" : "FFFFFF";
    const cell = ws.getCell(10, c);
    cell.fill = solidFill(bg);
    cell.border = THIN_BORDER;
  }

  // Left employee info (rows 11..14)
  for (let r = 11; r <= 14; r++) {
    for (let c = 1; c <= 9; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = solidFill("FFFFFF");
      cell.border = THIN_BORDER;
    }
  }
  ws.getCell(11, 1).value = profile.no;
  ws.getCell(11, 1).font = { name: "Arial", size: 9.5, bold: true };
  ws.getCell(11, 1).alignment = { horizontal: "center", vertical: "middle" };
  ws.getCell(11, 2).value = profile.nik;
  ws.getCell(11, 2).alignment = { horizontal: "center", vertical: "middle" };
  ws.getCell(11, 3).value = profile.sub;
  ws.getCell(11, 3).font = { name: "Arial", size: 9, bold: true };
  ws.getCell(11, 3).alignment = { horizontal: "left", vertical: "middle" };
  ws.getCell(11, 4).value = profile.nama;
  ws.getCell(11, 4).font = { name: "Arial", size: 9, bold: true };
  ws.getCell(11, 4).alignment = { horizontal: "left", vertical: "middle" };
  if (profile.tgl_masuk) {
    const [yy, mm, dd] = profile.tgl_masuk.split("-").map(Number);
    ws.getCell(11, 5).value = new Date(Date.UTC(yy, mm - 1, dd));
    ws.getCell(11, 5).numFmt = "d-mmm-yy";
    ws.getCell(11, 7).value = {
      formula: '""&DATEDIF(E11,TODAY(),"Y")&" tahun "&DATEDIF(E11,TODAY(),"YM")&" bulan "',
    };
  }
  ws.getCell(11, 8).value = profile.status;
  ws.getCell(11, 8).font = { name: "Arial", size: 9, bold: true };
  ws.getCell(11, 8).alignment = { horizontal: "center", vertical: "middle" };
  ws.getCell(11, 9).value = profile.jenis_kelamin;
  ws.getCell(11, 9).font = { name: "Arial", size: 9, bold: true };
  ws.getCell(11, 9).alignment = { horizontal: "center", vertical: "middle" };

  // Day grid J..AN
  days.forEach((pd, slot) => {
    const col = 10 + slot;
    const bg =
      pd.day_kind === "saturday"
        ? "A9D18E"
        : pd.day_kind === "sunday" || pd.day_kind === "holiday"
          ? "F4B183"
          : "FFFFFF";
    for (let r = 11; r <= 14; r++) {
      const cell = ws.getCell(r, col);
      cell.fill = solidFill(bg);
      cell.border = THIN_BORDER;
      cell.font = { name: "Arial", size: 8.5 };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    }
    if (pd.entry) {
      if (pd.entry.shift_code) ws.getCell(11, col).value = pd.entry.shift_code;
      if (pd.entry.sabtu_shift) ws.getCell(12, col).value = pd.entry.sabtu_shift;
      if (pd.entry.ot_biasa > 0) {
        ws.getCell(13, col).value = pd.entry.ot_biasa;
        ws.getCell(13, col).numFmt = "0.#;0.#;";
      }
      if (pd.entry.ot_libur > 0) {
        ws.getCell(14, col).value = pd.entry.ot_libur;
        ws.getCell(14, col).numFmt = "0.#;0.#;";
      }
    }
  });

  const paintSummary = (col: number, formula: string, result: number, bg: string, numFmt: string) => {
    ws.mergeCells(11, col, 14, col);
    for (let r = 11; r <= 14; r++) {
      ws.getCell(r, col).fill = solidFill(bg);
      ws.getCell(r, col).border = THIN_BORDER;
    }
    const cell = ws.getCell(11, col);
    cell.value = { formula, result };
    cell.font = { name: "Arial", size: 9.5, bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.numFmt = numFmt;
  };

  const yakultCols = ["K", "M", "R", "T", "Y", "AA", "AF", "AH", "AM"];
  const yFormula = ["x1", "x2", "x3"]
    .flatMap((sh) => yakultCols.map((c) => `COUNTIF(${c}11,"${sh}")`))
    .join("+");

  const fmtFloat = '_(* #,##0.0_);_(* (#,##0.0);_(* "-"??_);_(@_)';
  const fmtInt = '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)';
  paintSummary(41, '+COUNTIF(J11:AN11,"x1")+COUNTIF(J11:AN11,"x2")+COUNTIF(J11:AN11,"x3")', summary.hadir_biasa, "FFFFFF", fmtFloat);
  paintSummary(42, '+COUNTIF(J12:AN12,"x1")+COUNTIF(J12:AN12,"x2")+COUNTIF(J12:AN12,"x3")', summary.hadir_sabtu, "FFFFFF", fmtFloat);
  paintSummary(43, 'COUNTIF(J11:AN11,"x3")+COUNTIF(J12:AN12,"x3")', summary.s3_count, "FFFFFF", fmtFloat);
  paintSummary(44, yFormula, summary.yakult_count, "FFFFFF", fmtInt);
  paintSummary(45, 'COUNTIF(J11:AN11,"s")', summary.sakit_count, "00B050", fmtInt);
  paintSummary(46, 'COUNTIF(J11:AN11,"skd")', summary.skd_count, "00B050", fmtInt);
  paintSummary(47, 'COUNTIF(J11:AN11,"i")', summary.izin_count, "FFFF00", fmtInt);
  paintSummary(48, 'COUNTIF(J11:AN11,"a")', summary.alfa_count, "FF0000", fmtInt);
  paintSummary(49, "SUM(J13:AN13)", summary.ot_biasa_jam, "FFFFFF", "#,##0.##");
  paintSummary(50, "SUM(J14:AN14)", summary.ot_libur_jam, "FFFFFF", "#,##0.##");
  paintSummary(51, "+AW11+AX11", summary.total_ot_jam, "FFFFFF", "#,##0.##");

  // Green bottom bar row 15
  for (let c = 1; c <= 51; c++) {
    const cell = ws.getCell(15, c);
    cell.fill = solidFill("00B050");
    cell.border = THIN_BORDER;
  }
  ws.autoFilter = "A10:AY14";

  // Sheet 2: Rekap Gaji
  if (settings.include_salary_sheet) {
    const s1 = `'${sheet1Name.replace(/'/g, "''")}'`;
    const ws2 = wb.addWorksheet("Rekap Gaji", {
      views: [{ state: "frozen", xSplit: 0, ySplit: 10, topLeftCell: "A11" }],
    });
    [15, 10, 11, 12, 12, 11, 11, 26].forEach((w, i) => (ws2.getColumn(i + 1).width = w));

    ws2.mergeCells("A1:H1");
    ws2.getCell("A1").value = `  REKAP GAJI & LEMBUR — ${profile.nama}`;
    ws2.getCell("A1").font = { name: "Arial", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    ws2.getCell("A1").fill = solidFill("0F172A");
    ws2.getRow(1).height = 26;

    ws2.mergeCells("A2:H2");
    ws2.getCell("A2").value = `  ${profile.company_name}  •  Periode ${summary.period_label} (${summary.range_label})`;
    ws2.getCell("A2").font = { name: "Arial", size: 9.5, color: { argb: "FFCBD5E1" } };
    ws2.getCell("A2").fill = solidFill("0F172A");
    ws2.getRow(2).height = 18;

    const tblHdrs: [number, number, string][] = [
      [1, 3, "KOMPONEN GAJI"], [4, 4, "QTY / JAM"], [5, 5, "TARIF"], [6, 8, "JUMLAH (RP)"],
    ];
    for (const [c1, c2, txt] of tblHdrs) {
      if (c1 !== c2) ws2.mergeCells(4, c1, 4, c2);
      const cell = ws2.getCell(4, c1);
      cell.value = txt;
      cell.font = { name: "Arial", size: 9.5, bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      for (let c = c1; c <= c2; c++) {
        ws2.getCell(4, c).fill = solidFill("00FFFF");
        ws2.getCell(4, c).border = THIN_BORDER;
      }
    }

    const writeSalaryRow = (
      row: number,
      label: string,
      qty: number | { formula: string; result: number },
      rate: number | null,
      total: { formula: string; result: number },
      highlight = false
    ) => {
      ws2.mergeCells(row, 1, row, 3);
      ws2.mergeCells(row, 6, row, 8);
      for (let c = 1; c <= 8; c++) {
        ws2.getCell(row, c).border = THIN_BORDER;
        if (highlight) ws2.getCell(row, c).fill = solidFill(c >= 6 ? "DCFCE7" : "F1F5F9");
      }
      ws2.getCell(row, 1).value = label;
      ws2.getCell(row, 1).font = { name: "Arial", size: highlight ? 10.5 : 10, bold: highlight };
      ws2.getCell(row, 4).value = qty;
      ws2.getCell(row, 4).alignment = { horizontal: "center", vertical: "middle" };
      ws2.getCell(row, 4).numFmt = "#,##0.##";
      if (rate !== null) {
        ws2.getCell(row, 5).value = rate;
        ws2.getCell(row, 5).numFmt = '"Rp "#,##0';
        ws2.getCell(row, 5).alignment = { horizontal: "right", vertical: "middle" };
      }
      ws2.getCell(row, 6).value = total;
      ws2.getCell(row, 6).numFmt = '"Rp "#,##0';
      ws2.getCell(row, 6).font = { name: "Arial", size: highlight ? 11 : 10, bold: highlight };
      ws2.getCell(row, 6).alignment = { horizontal: "right", vertical: "middle" };
    };

    writeSalaryRow(5, "Gaji Pokok", 1, settings.gaji_pokok, { formula: "D5*E5", result: summary.gaji_pokok });
    writeSalaryRow(6, "Lembur Hari Biasa (OT Biasa)", { formula: `${s1}!AW11`, result: summary.ot_biasa_jam }, settings.tarif_ot_biasa, { formula: "D6*E6", result: summary.upah_ot_biasa });
    writeSalaryRow(7, "Lembur Hari Libur (Sabtu/Minggu/LN)", { formula: `${s1}!AX11`, result: summary.ot_libur_jam }, settings.tarif_ot_libur, { formula: "D7*E7", result: summary.upah_ot_libur });
    writeSalaryRow(8, "TOTAL ESTIMASI GAJI", { formula: "D6+D7", result: summary.total_ot_jam }, null, { formula: "SUM(F5:F7)", result: summary.total_gaji }, true);

    const logCols = ["Tanggal", "Hari", "Shift", "Jam Masuk", "Jam Pulang", "OT Biasa", "OT Libur", "Catatan / Keterangan"];
    logCols.forEach((h, i) => {
      const cell = ws2.getCell(10, i + 1);
      cell.value = h;
      cell.font = { name: "Arial", size: 9.5, bold: true };
      cell.fill = solidFill("00FFFF");
      cell.border = THIN_BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });

    let r = 11;
    for (const pd of days) {
      if (pd.day_kind === "empty_slot") continue;
      const bg =
        pd.day_kind === "saturday"
          ? "A9D18E"
          : pd.day_kind === "sunday" || pd.day_kind === "holiday"
            ? "F4B183"
            : "FFFFFF";
      for (let c = 1; c <= 8; c++) {
        const cell = ws2.getCell(r, c);
        cell.fill = solidFill(bg);
        cell.border = THIN_BORDER;
        cell.font = { name: "Arial", size: 9 };
        cell.alignment = { horizontal: c === 8 ? "left" : "center", vertical: "middle" };
      }
      ws2.getCell(r, 1).value = pd.date ?? "";
      ws2.getCell(r, 2).value = pd.weekday_full;
      if (pd.entry) {
        ws2.getCell(r, 3).value = pd.entry.shift_code || pd.entry.sabtu_shift || "-";
        ws2.getCell(r, 4).value = pd.entry.jam_masuk || "-";
        ws2.getCell(r, 5).value = pd.entry.jam_pulang || "-";
        if (pd.entry.ot_biasa > 0) ws2.getCell(r, 6).value = pd.entry.ot_biasa;
        if (pd.entry.ot_libur > 0) ws2.getCell(r, 7).value = pd.entry.ot_libur;
        ws2.getCell(r, 8).value = pd.entry.note || pd.holiday_name || "";
      } else {
        ws2.getCell(r, 8).value = pd.holiday_name || "";
      }
      r++;
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer as ArrayBuffer);
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const fileName = buildExportFileName(profile.nama, summary.period_year, summary.period_month);
  return { fileName, bytes, blob };
}
