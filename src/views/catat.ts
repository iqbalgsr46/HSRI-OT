import { icons } from "../components/icons";
import type { PeriodDay, PeriodView } from "../types/models";
import { MONTH_SHORT_ID, WEEKDAY_SHORT_ID } from "../utils/constants";
import { escapeHtml, formatHours, formatRp } from "../utils/format";

export type CatatFilter = "semua" | "biasa" | "libur" | "kalender";

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatShortDateId(dateStr: string): string {
  const dt = parseIsoDate(dateStr);
  return `${dt.getDate()} ${MONTH_SHORT_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

function formatTodayLabelId(dateStr: string): string {
  const dt = parseIsoDate(dateStr);
  return `${WEEKDAY_SHORT_ID[dt.getDay()]}, ${dt.getDate()} ${MONTH_SHORT_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

type CalGridCell =
  | { kind: "outside"; dayNum: number; monthShort: string; isSat: boolean; isSun: boolean }
  | { kind: "active"; pd: PeriodDay; isFirstOfCycle: boolean; isFirstOfMonth: boolean };

function buildCalendarGrid(days: PeriodDay[]): {
  cells: CalGridCell[];
  holidays: Array<{ date: string; label: string; name: string }>;
  rangeHuman: string;
} {
  const activeDays = days.filter(
    (d): d is PeriodDay & { date: string } => Boolean(d.date) && d.day_kind !== "empty_slot"
  );
  if (activeDays.length === 0) {
    return { cells: [], holidays: [], rangeHuman: "" };
  }

  const first = activeDays[0];
  const last = activeDays[activeDays.length - 1];
  const firstDt = parseIsoDate(first.date);
  const lastDt = parseIsoDate(last.date);

  // Monday-first offset: Mon=0 .. Sun=6
  const leadingCount = (firstDt.getDay() + 6) % 7;
  const trailingCount = 6 - ((lastDt.getDay() + 6) % 7);

  const cells: CalGridCell[] = [];

  for (let i = leadingCount; i >= 1; i--) {
    const dt = new Date(firstDt.getFullYear(), firstDt.getMonth(), firstDt.getDate() - i);
    const wd = dt.getDay();
    cells.push({
      kind: "outside",
      dayNum: dt.getDate(),
      monthShort: MONTH_SHORT_ID[dt.getMonth()],
      isSat: wd === 6,
      isSun: wd === 0,
    });
  }

  const holidays: Array<{ date: string; label: string; name: string }> = [];
  activeDays.forEach((pd, idx) => {
    cells.push({
      kind: "active",
      pd,
      isFirstOfCycle: idx === 0,
      isFirstOfMonth: pd.day_num === 1,
    });
    if (pd.day_kind === "holiday" && pd.holiday_name) {
      holidays.push({
        date: pd.date,
        label: `${pd.day_num} ${pd.month_short}`,
        name: pd.holiday_name,
      });
    }
  });

  for (let i = 1; i <= trailingCount; i++) {
    const dt = new Date(lastDt.getFullYear(), lastDt.getMonth(), lastDt.getDate() + i);
    const wd = dt.getDay();
    cells.push({
      kind: "outside",
      dayNum: dt.getDate(),
      monthShort: MONTH_SHORT_ID[dt.getMonth()],
      isSat: wd === 6,
      isSun: wd === 0,
    });
  }

  return {
    cells,
    holidays,
    rangeHuman: `${formatShortDateId(first.date)} – ${formatShortDateId(last.date)}`,
  };
}

function buildAreaChartSvg(
  days: PeriodDay[],
  filter: CatatFilter,
  tarifBiasa: number,
  tarifLibur: number
): { svg: string; calloutDate: string | null } {
  const validDays = days.filter((d) => d.date && d.day_kind !== "empty_slot");
  const w = 360;
  const h = 152;
  const padL = 8;
  const padR = 8;
  const padT = 36;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const series = validDays.map((d) => {
    const e = d.entry;
    if (!e) return { day: d, val: 0, pay: 0 };
    const b = e.ot_biasa;
    const l = e.ot_libur;
    if (filter === "biasa") return { day: d, val: b, pay: b * tarifBiasa };
    if (filter === "libur") return { day: d, val: l, pay: l * tarifLibur };
    return { day: d, val: b + l, pay: b * tarifBiasa + l * tarifLibur };
  });

  // Find peak day (for crisp white callout pill matching the reference chart)
  let peakIdx = -1;
  let peakVal = 0;
  series.forEach((p, idx) => {
    if (p.val >= peakVal && p.val > 0) {
      peakVal = p.val;
      peakIdx = idx;
    }
  });

  // Smooth curve helper (monotonic-feeling quadratic segments)
  const maxV = Math.max(4, ...series.map((p) => p.val));
  const denom = Math.max(1, series.length - 1);
  const pts = series.map((p, idx) => ({
    x: padL + (idx / denom) * plotW,
    y: padT + plotH - (p.val / maxV) * (plotH * 0.88),
    ...p,
  }));

  let lineD = "";
  let areaD = "";
  if (pts.length > 0) {
    lineD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const cx = (prev.x + curr.x) / 2;
      lineD += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    const baseY = padT + plotH;
    areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;
  }

  // Highlighted peak/focus slice + vertical hairline + white rounded pill callout
  const focus = peakIdx >= 0 ? pts[peakIdx] : null;
  let calloutSvg = "";
  if (focus) {
    const labelText = `${focus.day.day_num} ${focus.day.month_short} · ${formatHours(focus.val)}j`;
    const pillW = Math.max(76, labelText.length * 6.8 + 16);
    const pillX = Math.max(4, Math.min(w - pillW - 4, focus.x - pillW / 2));
    const pillY = 4;
    const baseY = padT + plotH;
    calloutSvg = `
      <line x1="${focus.x.toFixed(1)}" y1="${pillY + 22}" x2="${focus.x.toFixed(1)}" y2="${baseY}" stroke="rgba(255,255,255,0.48)" stroke-width="1" />
      <circle cx="${focus.x.toFixed(1)}" cy="${focus.y.toFixed(1)}" r="4.5" fill="#9AF2D4" stroke="#082420" stroke-width="1.5" />
      <rect x="${pillX.toFixed(1)}" y="${pillY}" width="${pillW.toFixed(1)}" height="22" rx="11" fill="#F5F8F7" />
      <text x="${(pillX + pillW / 2).toFixed(1)}" y="${pillY + 14.5}" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" font-weight="700" fill="#071512">${labelText}</text>
    `;
  }

  // Axis ticks (~6 evenly spaced dates)
  const tickStep = Math.max(1, Math.floor((pts.length - 1) / 5));
  const ticks = pts
    .filter((_, i) => i === 0 || i === pts.length - 1 || i % tickStep === 0)
    .slice(0, 6)
    .map(
      (p) =>
        `<text x="${p.x.toFixed(1)}" y="${h - 4}" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="10" font-weight="500" fill="rgba(180,200,194,0.62)">${p.day.day_num} ${p.day.month_short}</text>`
    )
    .join("");

  return {
    calloutDate: focus?.day.date ?? null,
    svg: `
      <svg class="stat-chart-svg" viewBox="0 0 ${w} ${h}" aria-label="Grafik lembur harian">
        <defs>
          <linearGradient id="hsri-area-fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#6EE2BC" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#6EE2BC" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${areaD ? `<path d="${areaD}" fill="url(#hsri-area-fill)" />` : ""}
        ${lineD ? `<path d="${lineD}" fill="none" stroke="#8EEFCF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />` : ""}
        ${calloutSvg}
        ${ticks}
      </svg>
    `,
  };
}

export function renderCatat(view: PeriodView, filter: CatatFilter = "semua"): string {
  const { days, summary, settings } = view;

  // Metric matched to active filter pill
  const statPay =
    filter === "biasa"
      ? summary.upah_ot_biasa
      : filter === "libur"
        ? summary.upah_ot_libur
        : summary.total_upah_ot;
  const statHours =
    filter === "biasa"
      ? summary.ot_biasa_jam
      : filter === "libur"
        ? summary.ot_libur_jam
        : summary.total_ot_jam;

  const chart = buildAreaChartSvg(
    days,
    filter === "kalender" ? "semua" : filter,
    settings.tarif_ot_biasa,
    settings.tarif_ot_libur
  );
  const cal = buildCalendarGrid(days);
  const isCurrentPeriod = days.some((d) => d.date === view.today);
  const todayLabel = formatTodayLabelId(view.today);

  // 4-segment proportional bar values (matching reference hatched pill bar!)
  const wBiasa = Math.max(summary.ot_biasa_jam > 0 ? 12 : 0, summary.ot_biasa_jam);
  const wLibur = Math.max(summary.ot_libur_jam > 0 ? 10 : 0, summary.ot_libur_jam);
  const wHadir = Math.max(summary.hadir_biasa > 0 ? 10 : 0, summary.hadir_biasa);
  const wKosong = Math.max(summary.workdays_missing > 0 ? 8 : 0, summary.workdays_missing);
  const barSum = Math.max(1, wBiasa + wLibur + wHadir + wKosong);

  const tabs: { id: CatatFilter; label: string }[] = [
    { id: "semua", label: "Semua" },
    { id: "biasa", label: "Biasa" },
    { id: "libur", label: "Libur" },
    { id: "kalender", label: "Kalender" },
  ];

  const tableDays = days.filter((d) => {
    if (!d.date || d.day_kind === "empty_slot") return false;
    if (filter === "biasa") return d.day_kind === "weekday";
    if (filter === "libur") return d.day_kind !== "weekday";
    return true;
  });

  let tableHours = 0;
  let tablePay = 0;
  for (const d of tableDays) {
    if (!d.entry) continue;
    const isHol = d.day_kind !== "weekday";
    const h = isHol ? d.entry.ot_libur : d.entry.ot_biasa;
    tableHours += h;
    tablePay += h * (isHol ? settings.tarif_ot_libur : settings.tarif_ot_biasa);
  }

  return `
    <!-- TOP EMERALD AURORA ZONE (Exact Left Screen clone) -->
    <div class="aurora-zone">
      <header class="stat-topbar">
        <h1 class="stat-title">Statistik</h1>
        <div class="stat-top-actions">
          <button type="button" class="glass-circle-btn" id="btn-catat-scroll-cal" aria-label="Buka kalender 26 sampai ${settings.cutoff_day}">
            ${icons.calendar}
          </button>
          <button type="button" class="glass-circle-btn" data-go-tab="akun" aria-label="Buka setelan tarif & jadwal">
            ${icons.navUser}
          </button>
        </div>
      </header>

      <!-- 4-slot translucent segmented pill bar (Day / Week / Month / 6 months clone) -->
      <div class="stat-seg-bar" role="tablist" aria-label="Filter statistik lembur">
        ${tabs
          .map(
            (t) => `
          <button type="button" class="stat-seg-btn ${filter === t.id ? "active" : ""}" data-catat-filter="${t.id}" role="tab" aria-selected="${filter === t.id}">
            ${t.label}
          </button>`
          )
          .join("")}
      </div>

      <!-- Headline Stat + Live SVG Area Chart -->
      <section class="stat-hero">
        <div class="stat-hero-val-row">
          <span class="stat-hero-val num"><span class="stat-hero-cur">Rp</span>${Math.round(statPay).toLocaleString("id-ID")}</span>
          <span class="stat-delta num">&uarr; ${formatHours(statHours)} jam</span>
        </div>

        <div class="stat-chart-wrap" ${chart.calloutDate ? `data-open-date="${chart.calloutDate}"` : ""}>
          ${chart.svg}
        </div>
      </section>
    </div>

    <!-- DARK OBSIDIAN SHEET BELOW -->
    <div class="dark-sheet stat-sheet">
      <div class="stat-overview-head">
        <div>
          <span class="stat-ov-sub">Ringkasan lembur</span>
          <h2 class="stat-ov-title">Distribusi jam &amp; hadir</h2>
        </div>

        <div class="stat-period-pill">
          <button type="button" class="stat-period-arrow" id="btn-catat-prev" aria-label="Periode sebelumnya">${icons.arrowLeft}</button>
          <span class="num">${summary.period_label.replace(" 20", " '")}</span>
          <button type="button" class="stat-period-arrow" id="btn-catat-next" aria-label="Periode berikutnya">${icons.arrowRight}</button>
        </div>
      </div>

      <!-- Exact 4-Segment Solid + Hatched Rounded Pill Bar -->
      <div class="stat-dist-bar" aria-hidden="true">
        ${wBiasa > 0 ? `<span class="dist-seg mint" style="flex:${(wBiasa / barSum).toFixed(3)}"></span>` : ""}
        ${wLibur > 0 ? `<span class="dist-seg mint-soft" style="flex:${(wLibur / barSum).toFixed(3)}"></span>` : ""}
        ${wHadir > 0 ? `<span class="dist-seg hatch-light" style="flex:${(wHadir / barSum).toFixed(3)}"></span>` : ""}
        ${wKosong > 0 ? `<span class="dist-seg hatch-dark" style="flex:${(wKosong / barSum).toFixed(3)}"></span>` : ""}
      </div>

      <div class="stat-dist-list">
        <div class="stat-dist-row">
          <span class="dist-dot mint"></span>
          <span class="dist-label">OT Hari Biasa</span>
          <span class="dist-val num">${formatHours(summary.ot_biasa_jam)} jam</span>
        </div>
        <div class="stat-dist-row">
          <span class="dist-dot mint-soft"></span>
          <span class="dist-label">OT Hari Libur</span>
          <span class="dist-val num">${formatHours(summary.ot_libur_jam)} jam</span>
        </div>
        <div class="stat-dist-row">
          <span class="dist-dot hatch-light"></span>
          <span class="dist-label">Hadir Kerja (x1–x3)</span>
          <span class="dist-val num">${summary.hadir_biasa.toFixed(0)} hari</span>
        </div>
        <div class="stat-dist-row">
          <span class="dist-dot hatch-dark"></span>
          <span class="dist-label">Hari Kerja Kosong</span>
          <span class="dist-val num">${summary.workdays_missing} hari</span>
        </div>
      </div>

      <!-- Interactive Attendance & Overtime Table (manual entry per row, no auto/cheat fill) -->
      <section class="ot-table-sec">
        <div class="sec-head">
          <h2 class="sec-title">Tabel Absensi &amp; Lembur</h2>
          <span class="ot-table-hint">Ketuk baris untuk isi</span>
        </div>

        <div class="group-card ot-table-card">
          <div class="ot-thead">
            <span>Tanggal</span>
            <span class="ot-c-center">Shift</span>
            <span class="ot-c-center">Pulang</span>
            <span class="ot-c-center">OT</span>
            <span class="ot-c-right">Upah</span>
          </div>

          <div class="ot-tbody">
            ${
              tableDays.length > 0
                ? tableDays
                    .map((d) => {
                      const isToday = d.date === view.today;
                      const isHol = d.day_kind !== "weekday";
                      const e = d.entry;
                      const shift = e?.shift_code || e?.sabtu_shift || "";
                      const isAbsent = ["S", "SKD", "I", "A"].includes(shift.toUpperCase());
                      const hrs = e ? (isHol ? e.ot_libur : e.ot_biasa) : 0;
                      const pay =
                        hrs *
                        (isHol ? settings.tarif_ot_libur : settings.tarif_ot_biasa);
                      const dotCls = isToday
                        ? "today"
                        : d.day_kind === "saturday"
                          ? "sat"
                          : isHol
                            ? "hol"
                            : "";
                      const trCls = [
                        "ot-tr",
                        d.day_kind,
                        isToday ? "today" : "",
                      ]
                        .filter(Boolean)
                        .join(" ");
                      return `
                      <button type="button" class="${trCls}" data-open-date="${d.date}">
                        <span class="ot-c-date">
                          <span class="ot-day-dot ${dotCls}" aria-hidden="true"></span>
                          <strong class="num">${d.day_num}</strong>
                          <small>${d.weekday_short}</small>
                        </span>
                        <span class="ot-c-center">
                          ${
                            shift
                              ? `<span class="ot-shift-tag ${isAbsent ? "absent" : "present"}">${shift}</span>`
                              : `<span class="ot-muted">&mdash;</span>`
                          }
                        </span>
                        <span class="ot-c-center num">
                          ${e?.jam_pulang ? e.jam_pulang : `<span class="ot-muted">&mdash;</span>`}
                        </span>
                        <span class="ot-c-center num">
                          ${hrs > 0 ? `<span class="ot-jam-val">${formatHours(hrs)}j</span>` : `<span class="ot-muted">&mdash;</span>`}
                        </span>
                        <span class="ot-c-right num">
                          ${pay > 0 ? `<span class="ot-upah-val">${Math.round(pay).toLocaleString("id-ID")}</span>` : `<span class="ot-muted">&mdash;</span>`}
                        </span>
                      </button>`;
                    })
                    .join("")
                : `<div class="ot-empty-row">Tidak ada tanggal pada filter ini</div>`
            }
          </div>

          <div class="ot-tfoot">
            <span style="grid-column: span 3;">Total (${tableDays.length} hari)</span>
            <span class="ot-c-center ot-jam-val num">${formatHours(tableHours)}j</span>
            <span class="ot-c-right ot-upah-val num">${formatRp(tablePay)}</span>
          </div>
        </div>
      </section>

      <!-- Clean Realtime 7-Column Calendar (Sen–Min, aligned to actual weekday) -->
      <section class="cal-section" id="cal-section">
        <div class="cal-head">
          <div class="cal-head-copy">
            <h2 class="sec-title">Kalender</h2>
            <span class="cal-range-text num">${escapeHtml(cal.rangeHuman || summary.range_label)}</span>
          </div>
          <div class="cal-head-actions">
            ${
              !isCurrentPeriod
                ? `<button type="button" class="cal-today-chip" id="btn-cal-today">Hari Ini</button>`
                : ""
            }
            <div class="cal-nav-pill">
              <button type="button" class="cal-nav-btn" id="btn-cal-prev" aria-label="Periode sebelumnya">${icons.arrowLeft}</button>
              <button type="button" class="cal-nav-btn" id="btn-cal-next" aria-label="Periode berikutnya">${icons.arrowRight}</button>
            </div>
          </div>
        </div>

        <div class="cal-card">
          <div class="cal-realtime-bar">
            <span class="cal-live-date">
              <span class="cal-live-dot" aria-hidden="true"></span>
              <span>Hari ini: <strong style="color:#edf3f0;font-weight:600;">${escapeHtml(todayLabel)}</strong></span>
            </span>
            <span class="cal-cycle-tag num">Siklus 26&ndash;${settings.cutoff_day}</span>
          </div>

          <div class="cal-weekdays" aria-hidden="true">
            <span>Sen</span>
            <span>Sel</span>
            <span>Rab</span>
            <span>Kam</span>
            <span>Jum</span>
            <span class="is-sat">Sab</span>
            <span class="is-sun">Min</span>
          </div>

          <div class="cal-grid" role="grid" aria-label="Kalender absensi dan lembur">
            ${cal.cells
              .map((cell) => {
                if (cell.kind === "outside") {
                  const oCls = [
                    "cal-cell",
                    "is-outside",
                    cell.isSat ? "is-sat" : "",
                    cell.isSun ? "is-sun" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return `
                    <div class="${oCls}" aria-hidden="true">
                      <span class="cal-month-tag"></span>
                      <span class="cal-num num">${cell.dayNum}</span>
                      <span class="cal-meta"></span>
                    </div>`;
                }

                const pd = cell.pd;
                const isToday = pd.date === view.today;
                const isSat = pd.day_kind === "saturday";
                const isSun = pd.day_kind === "sunday";
                const isHoliday = pd.day_kind === "holiday";
                const isHolRate = isSat || isSun || isHoliday;
                const e = pd.entry;
                const hrs = e ? (isHolRate ? e.ot_libur : e.ot_biasa) : 0;
                const shift = (e?.shift_code || e?.sabtu_shift || "").toUpperCase();
                const isAbsent = ["S", "SKD", "I", "A"].includes(shift);

                const cls = [
                  "cal-cell",
                  isSat ? "is-sat" : "",
                  isSun ? "is-sun" : "",
                  isHoliday ? "is-holiday" : "",
                  isToday ? "is-today" : "",
                  hrs > 0 ? "has-ot" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                const monthTag = cell.isFirstOfCycle || cell.isFirstOfMonth ? pd.month_short : "";
                let metaHtml = "";
                if (hrs > 0) {
                  metaHtml = `<span class="cal-ot-txt num">${formatHours(hrs)}j</span>`;
                } else if (isAbsent) {
                  metaHtml = `<span class="cal-abs-txt">${escapeHtml(shift)}</span>`;
                } else if (shift) {
                  metaHtml = `<span class="cal-status-dot present" aria-label="Hadir"></span>`;
                } else if (isHoliday) {
                  metaHtml = `<span class="cal-status-dot holiday" aria-label="Hari libur"></span>`;
                }

                const ariaDesc = [
                  `${pd.weekday_full} ${pd.day_num} ${pd.month_short}`,
                  isToday ? "hari ini" : "",
                  pd.holiday_name ? `libur ${pd.holiday_name}` : "",
                  hrs > 0 ? `lembur ${formatHours(hrs)} jam` : "",
                ]
                  .filter(Boolean)
                  .join(", ");

                return `
                  <button type="button" class="${cls}" data-open-date="${pd.date}" aria-label="${escapeHtml(ariaDesc)}">
                    <span class="cal-month-tag">${escapeHtml(monthTag)}</span>
                    <span class="cal-num num">${pd.day_num}</span>
                    <span class="cal-meta">${metaHtml}</span>
                  </button>`;
              })
              .join("")}
          </div>

          <div class="cal-legend">
            <span><span class="cal-dot work"></span>Kerja</span>
            <span><span class="cal-dot sat"></span>Sabtu</span>
            <span><span class="cal-dot hol"></span>Minggu / Libur</span>
            <span><span class="cal-dot today"></span>Hari Ini</span>
          </div>

          ${
            cal.holidays.length > 0
              ? `<div class="cal-holiday-list">
                  ${cal.holidays
                    .map(
                      (h) => `
                    <button type="button" class="cal-holiday-row" data-open-date="${h.date}">
                      <span class="cal-holiday-date num">${escapeHtml(h.label)}</span>
                      <span class="cal-holiday-name">${escapeHtml(h.name)}</span>
                      ${icons.chevronRight}
                    </button>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>
      </section>
    </div>
  `;
}
