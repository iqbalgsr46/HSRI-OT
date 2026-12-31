import { icons } from "../components/icons";
import type { PeriodView } from "../types/models";
import { escapeHtml, formatHours, formatRp } from "../utils/format";

function formatShortRp(value: number): string {
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `Rp ${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(2).replace(".", ",")} jt`;
  }
  if (value >= 1_000) {
    return `Rp ${Math.round(value / 1_000)} rb`;
  }
  return formatRp(value);
}

export function renderRekap(view: PeriodView, showExcelTable: boolean): string {
  const { profile, summary, days, settings, export_info } = view;
  const total = Math.max(1, summary.total_gaji);
  const rawPokok = (summary.gaji_pokok / total) * 100;
  const rawBiasa = (summary.upah_ot_biasa / total) * 100;
  const rawLibur = (summary.upah_ot_libur / total) * 100;
  const pctPokok = Math.round(rawPokok);
  const pctBiasa = Math.round(rawBiasa);
  const pctLibur = Math.max(0, 100 - pctPokok - pctBiasa);
  const absentTotal =
    summary.sakit_count +
    summary.skd_count +
    summary.izin_count +
    summary.alfa_count;
  const hasOt = summary.total_ot_jam > 0;
  const sizeKb =
    export_info && export_info.size_bytes > 0
      ? `${(export_info.size_bytes / 1024).toFixed(1)} KB`
      : null;

  return `
    <!-- TOP EMERALD AURORA HEADER — Calm, spacious, alive -->
    <div class="aurora-zone rk-aurora">
      <header class="rk-topbar">
        <button type="button" class="glass-circle-btn" id="btn-rekap-prev" aria-label="Periode sebelumnya">
          ${icons.arrowLeft}
        </button>
        <div class="rk-topbar-center">
          <span class="rk-eyebrow">Tutup buku tanggal ${settings.cutoff_day}</span>
          <h1 class="rk-period-title">${escapeHtml(summary.period_label)}</h1>
        </div>
        <button type="button" class="glass-circle-btn" id="btn-rekap-next" aria-label="Periode berikutnya">
          ${icons.arrowRight}
        </button>
      </header>

      <!-- Floating Luminous Salary Hero (replaces stiff 3-circle row) -->
      <section class="rk-hero">
        <span class="rk-hero-label">Total Estimasi Gaji</span>
        <div class="rk-hero-amount num">
          <span class="rk-hero-cur">Rp</span>${Math.round(summary.total_gaji).toLocaleString("id-ID")}
        </div>

        <div class="rk-status-pills">
          <span class="rk-chip ${hasOt ? "mint" : "muted"} num">
            ${hasOt ? `<span class="rk-live-dot" aria-hidden="true"></span>+${formatHours(summary.total_ot_jam)} jam OT` : "Belum ada OT"}
          </span>
          <span class="rk-chip num">${summary.hadir_biasa.toFixed(0)} hadir</span>
          <span class="rk-chip num">${absentTotal} absen</span>
        </div>
      </section>

      <!-- Frosted Glass Composition Card with Fluid Stacked Bar -->
      <section class="rk-comp-card">
        <div class="rk-comp-bar" aria-label="Komposisi gaji pokok dan lembur">
          ${rawPokok > 0 ? `<span class="rk-bar-seg pokok" style="width:${rawPokok.toFixed(2)}%"></span>` : ""}
          ${rawBiasa > 0 ? `<span class="rk-bar-seg biasa" style="width:${rawBiasa.toFixed(2)}%"></span>` : ""}
          ${rawLibur > 0 ? `<span class="rk-bar-seg libur" style="width:${rawLibur.toFixed(2)}%"></span>` : ""}
        </div>

        <div class="rk-comp-cols">
          <div class="rk-comp-col">
            <span class="rk-col-head"><span class="rk-col-dot pokok"></span>Pokok</span>
            <strong class="num">${formatShortRp(summary.gaji_pokok)}</strong>
            <small class="num">${pctPokok}%</small>
          </div>
          <div class="rk-comp-col">
            <span class="rk-col-head"><span class="rk-col-dot biasa"></span>OT Biasa</span>
            <strong class="num">${formatHours(summary.ot_biasa_jam)} jam</strong>
            <small class="num">${pctBiasa}%</small>
          </div>
          <div class="rk-comp-col">
            <span class="rk-col-head"><span class="rk-col-dot libur"></span>OT Libur</span>
            <strong class="num">${formatHours(summary.ot_libur_jam)} jam</strong>
            <small class="num">${pctLibur}%</small>
          </div>
        </div>

        ${
          !hasOt
            ? `<button type="button" class="rk-empty-cta" data-go-tab="catat">
                <span>Catat jam pulang pertama di Statistik</span>
                ${icons.chevronRight}
              </button>`
            : ""
        }
      </section>
    </div>

    <!-- DARK OBSIDIAN CURVED SHEET (Exact "Claim your rewards" clone) -->
    <div class="dark-sheet">
      <div class="sheet-notch" aria-hidden="true"></div>

      <section class="rk-sec">
        <div class="sec-head">
          <h2 class="sec-title">Laporan Excel PT HSRI</h2>
        </div>

        <div class="rk-action-cards">
          <div class="rk-action-card">
            <span class="row-ico sq">${icons.download}</span>
            <div class="rk-ac-meta">
              <div class="rk-ac-title-row">
                <strong>Unduh .xlsx</strong>
                <span class="rk-mint-tag">Realtime</span>
              </div>
              <small>${export_info ? escapeHtml(export_info.file_name) : "Format HR PT HSRI"}</small>
            </div>
            <button type="button" class="rk-pill-cta mint" id="btn-export-download">Unduh</button>
          </div>

          <div class="rk-action-card">
            <span class="row-ico sq">${icons.share}</span>
            <div class="rk-ac-meta">
              <div class="rk-ac-title-row">
                <strong>Bagikan</strong>
                <span class="rk-mint-tag">HR</span>
              </div>
              <small>Kirim ke WhatsApp, Drive, atau Excel</small>
            </div>
            <button type="button" class="rk-pill-cta mint" id="btn-export-share">Kirim</button>
          </div>

          <div class="rk-action-card">
            <span class="row-ico sq">${icons.sheet}</span>
            <div class="rk-ac-meta">
              <div class="rk-ac-title-row">
                <strong>Tabel Sheet</strong>
              </div>
              <small>${escapeHtml(profile.sheet_name)}${settings.include_salary_sheet ? " + Rekap Gaji" : ""}</small>
            </div>
            <button type="button" class="rk-pill-cta ghost" id="btn-toggle-excel">
              ${showExcelTable ? "Tutup" : "Lihat"}
            </button>
          </div>
        </div>
      </section>

      <!-- Clean Breakdown Card -->
      <section class="rk-sec">
        <div class="sec-head">
          <h2 class="sec-title">Rincian komponen</h2>
        </div>

        <div class="group-card">
          <button type="button" class="list-row" data-go-tab="akun">
            <span class="row-ico">${icons.wallet}</span>
            <span class="row-meta">
              <span class="row-title">Gaji Pokok</span>
              <span class="row-sub">Tetap per bulan</span>
            </span>
            <span class="row-right">
              <span class="row-val num">${formatRp(summary.gaji_pokok)}</span>
              <span class="row-subval num">${pctPokok}%</span>
            </span>
          </button>

          <button type="button" class="list-row" data-go-tab="catat">
            <span class="row-ico">${icons.clock}</span>
            <span class="row-meta">
              <span class="row-title">OT Biasa</span>
              <span class="row-sub num">${formatHours(summary.ot_biasa_jam)} jam &times; ${formatRp(settings.tarif_ot_biasa)}</span>
            </span>
            <span class="row-right">
              <span class="row-val num">${formatRp(summary.upah_ot_biasa)}</span>
              <span class="row-subval num">${pctBiasa}%</span>
            </span>
          </button>

          <button type="button" class="list-row" data-go-tab="catat">
            <span class="row-ico">${icons.sun}</span>
            <span class="row-meta">
              <span class="row-title">OT Libur</span>
              <span class="row-sub num">${formatHours(summary.ot_libur_jam)} jam &times; ${formatRp(settings.tarif_ot_libur)}</span>
            </span>
            <span class="row-right">
              <span class="row-val num">${formatRp(summary.upah_ot_libur)}</span>
              <span class="row-subval num">${pctLibur}%</span>
            </span>
          </button>

          <button type="button" class="list-row" data-go-tab="catat">
            <span class="row-ico">${icons.check}</span>
            <span class="row-meta">
              <span class="row-title">Hadir Kerja</span>
              <span class="row-sub">Hari biasa &amp; Sabtu</span>
            </span>
            <span class="row-right">
              <span class="row-val num">${summary.hadir_biasa.toFixed(1)} hari</span>
              <span class="row-subval num">Sbt ${summary.hadir_sabtu.toFixed(0)}</span>
            </span>
          </button>

          <button type="button" class="list-row" data-go-tab="catat">
            <span class="row-ico">${icons.dots}</span>
            <span class="row-meta">
              <span class="row-title">S / SKD / I / A</span>
              <span class="row-sub">Ketidakhadiran</span>
            </span>
            <span class="row-right">
              <span class="row-val num">${summary.sakit_count} / ${summary.skd_count} / ${summary.izin_count} / ${summary.alfa_count}</span>
              <span class="row-subval num">${absentTotal} hari</span>
            </span>
          </button>
        </div>
      </section>

      ${
        showExcelTable
          ? `
        <section class="excel-panel">
          <div class="excel-file-meta">
            <strong>${export_info ? escapeHtml(export_info.file_name) : "Belum dibuat"}</strong>
            <div>Sheet: ${escapeHtml(profile.sheet_name)}${settings.include_salary_sheet ? " + Rekap Gaji" : ""}${sizeKb ? ` &bull; ${sizeKb}` : ""} &bull; ${export_info?.updated_at || "-"}</div>
          </div>

          <div class="excel-scroll">
            <table class="excel-table">
              <thead>
                <tr>
                  <th class="xl-cyan xl-sticky" rowspan="3">NO / SUB / NAMA</th>
                  <th class="xl-cyan" rowspan="3">ST</th>
                  <th class="xl-cyan" rowspan="3">JK</th>
                  <th class="xl-cyan" colspan="${days.length}">PERIODE ${escapeHtml(summary.period_label)}</th>
                  <th class="xl-cyan" rowspan="3">HADIR<br/>Biasa</th>
                  <th class="xl-cyan" rowspan="3">HADIR<br/>Sabtu</th>
                  <th class="xl-green" rowspan="3">S</th>
                  <th class="xl-green" rowspan="3">SKD</th>
                  <th class="xl-yellow" rowspan="3">I</th>
                  <th class="xl-red" rowspan="3">A</th>
                  <th class="xl-cyan" colspan="2">JAM OT</th>
                  <th class="xl-cyan" rowspan="3">TOT<br/>OT</th>
                </tr>
                <tr>
                  <th class="xl-cyan" colspan="${days.length}" style="font-size:9px; font-weight:600;">
                    ${escapeHtml(profile.company_name)} &bull; ${escapeHtml(profile.report_title)}
                  </th>
                  <th class="xl-cyan" rowspan="2">BIASA</th>
                  <th class="xl-cyan" rowspan="2">LIBUR</th>
                </tr>
                <tr>
                  ${days
                    .map(
                      (d) =>
                        `<th class="xl-cyan">${d.day_kind === "empty_slot" ? "" : d.day_num}</th>`
                    )
                    .join("")}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="xl-sticky" rowspan="4" style="min-width:116px; max-width:124px; white-space:normal; line-height:1.25;">
                    <div style="font-size:9px; color:#374151;">#${profile.no} &bull; ${escapeHtml(profile.sub)}</div>
                    <div style="font-size:10px; color:#000;">${escapeHtml(profile.nama)}</div>
                    <div style="font-size:8px; font-weight:400; color:#4b5563;">1:Biasa 2:Sbt 3:OTB 4:OTL</div>
                  </td>
                  <td rowspan="4" style="font-weight:700;">${escapeHtml(profile.status)}</td>
                  <td rowspan="4">${escapeHtml(profile.jenis_kelamin)}</td>
                  ${days
                    .map((d) => {
                      const cls =
                        d.day_kind === "saturday"
                          ? "xl-sat"
                          : d.day_kind === "sunday" || d.day_kind === "holiday"
                            ? "xl-hol"
                            : "";
                      return `<td class="${cls}">${escapeHtml(d.entry?.shift_code || "")}</td>`;
                    })
                    .join("")}
                  <td rowspan="4" style="font-weight:700;">${summary.hadir_biasa > 0 ? summary.hadir_biasa.toFixed(1) : "-"}</td>
                  <td rowspan="4" style="font-weight:700;">${summary.hadir_sabtu > 0 ? summary.hadir_sabtu.toFixed(1) : "-"}</td>
                  <td rowspan="4" class="xl-green">${summary.sakit_count || "-"}</td>
                  <td rowspan="4" class="xl-green">${summary.skd_count || "-"}</td>
                  <td rowspan="4" class="xl-yellow">${summary.izin_count || "-"}</td>
                  <td rowspan="4" class="xl-red">${summary.alfa_count || "-"}</td>
                  <td rowspan="4" style="font-weight:700;">${summary.ot_biasa_jam > 0 ? formatHours(summary.ot_biasa_jam) : "-"}</td>
                  <td rowspan="4" style="font-weight:700;">${formatHours(summary.ot_libur_jam)}</td>
                  <td rowspan="4" style="font-weight:700;">${formatHours(summary.total_ot_jam)}</td>
                </tr>
                <tr>
                  ${days
                    .map((d) => {
                      const cls =
                        d.day_kind === "saturday"
                          ? "xl-sat"
                          : d.day_kind === "sunday" || d.day_kind === "holiday"
                            ? "xl-hol"
                            : "";
                      return `<td class="${cls}">${escapeHtml(d.entry?.sabtu_shift || "")}</td>`;
                    })
                    .join("")}
                </tr>
                <tr>
                  ${days
                    .map((d) => {
                      const cls =
                        d.day_kind === "saturday"
                          ? "xl-sat"
                          : d.day_kind === "sunday" || d.day_kind === "holiday"
                            ? "xl-hol"
                            : "";
                      const v =
                        d.entry && d.entry.ot_biasa > 0
                          ? formatHours(d.entry.ot_biasa)
                          : "";
                      return `<td class="${cls}">${v}</td>`;
                    })
                    .join("")}
                </tr>
                <tr>
                  ${days
                    .map((d) => {
                      const cls =
                        d.day_kind === "saturday"
                          ? "xl-sat"
                          : d.day_kind === "sunday" || d.day_kind === "holiday"
                            ? "xl-hol"
                            : "";
                      const v =
                        d.entry && d.entry.ot_libur > 0
                          ? formatHours(d.entry.ot_libur)
                          : "";
                      return `<td class="${cls}">${v}</td>`;
                    })
                    .join("")}
                </tr>
              </tbody>
            </table>
          </div>
          ${
            settings.include_salary_sheet
              ? `
            <div class="excel-sheet2-box">
              <div class="excel-sheet2-title">Sheet 2 &mdash; Rekap Gaji (Link Rumus Otomatis)</div>
              <div class="excel-sheet2-row"><span>Gaji Pokok</span><strong class="num">${formatRp(summary.gaji_pokok)}</strong></div>
              <div class="excel-sheet2-row"><span>OT Biasa (${formatHours(summary.ot_biasa_jam)}j &times; ${formatRp(settings.tarif_ot_biasa)})</span><strong class="num">${formatRp(summary.upah_ot_biasa)}</strong></div>
              <div class="excel-sheet2-row"><span>OT Libur (${formatHours(summary.ot_libur_jam)}j &times; ${formatRp(settings.tarif_ot_libur)})</span><strong class="num">${formatRp(summary.upah_ot_libur)}</strong></div>
              <div class="excel-sheet2-row total"><span>TOTAL ESTIMASI GAJI</span><strong class="num">${formatRp(summary.total_gaji)}</strong></div>
            </div>`
              : ""
          }
        </section>`
          : ""
      }
    </div>
  `;
}
