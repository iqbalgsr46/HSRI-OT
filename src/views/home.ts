import { icons } from "../components/icons";
import type { PeriodView } from "../types/models";
import { escapeHtml, formatHours, formatRp } from "../utils/format";
import { computeLocalOtPreview } from "../utils/overtime";

function getGreetingId(): string {
  const hr = new Date().getHours();
  if (hr < 11) return "Selamat Pagi";
  if (hr < 15) return "Selamat Siang";
  if (hr < 18) return "Selamat Sore";
  return "Selamat Malam";
}

function formatAmountOnly(value: number): string {
  return Math.round(value).toLocaleString("id-ID");
}

export function renderHome(
  view: PeriodView,
  hideBalance: boolean,
  hasPendingExport: boolean,
  activeKontrak?: string | null
): string {
  const { profile, summary, settings, days } = view;
  const initials =
    profile.nama
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "HS";

  const isCurrentPeriod = days.some((d) => d.date === view.today);
  const todaySlot =
    days.find((d) => d.date === view.today) ||
    [...days].reverse().find((d) => d.date && d.day_kind !== "empty_slot");
  const isHolSlot = todaySlot ? todaySlot.day_kind !== "weekday" : false;
  const defaultOut = isHolSlot ? "18:30" : settings.default_jam_pulang;
  const quickCalc = computeLocalOtPreview(todaySlot, defaultOut, settings);

  const hasOt = summary.total_ot_jam > 0;
  const totalSafe = Math.max(1, summary.total_gaji);
  const pctPokok = Math.round((summary.gaji_pokok / totalSafe) * 100);
  const pctBiasa = Math.round((summary.upah_ot_biasa / totalSafe) * 100);
  const pctLibur = Math.max(0, 100 - pctPokok - pctBiasa);

  const quickLabel = isCurrentPeriod
    ? `Plg ${defaultOut}`
    : todaySlot
      ? `${todaySlot.day_num} ${todaySlot.month_short}`
      : "Catat";

  const decPeriod = view.available_periods.find(
    (p) => p.year === 2026 && p.month === 12
  );
  const todayNeedsAi = Boolean(
    isCurrentPeriod &&
      todaySlot &&
      todaySlot.day_kind !== "empty_slot" &&
      !todaySlot.entry
  );
  const showSeedJump =
    decPeriod &&
    !(summary.period_year === 2026 && summary.period_month === 12) &&
    !hasOt;

  const recentDays = days
    .filter(
      (d) =>
        d.date &&
        d.day_kind !== "empty_slot" &&
        d.entry &&
        (d.entry.shift_code ||
          d.entry.sabtu_shift ||
          d.entry.ot_biasa > 0 ||
          d.entry.ot_libur > 0)
    )
    .slice(-4)
    .reverse();

  return `
    <!-- TOP EMERALD AURORA HEADER -->
    <div class="aurora-zone home-aurora">
      <header class="home-topbar">
        <button type="button" class="home-profile-btn" data-go-tab="akun" aria-label="Buka profil & setelan">
          <span class="home-avatar">${escapeHtml(initials)}</span>
          <span class="home-greet">
            <small>${getGreetingId()}</small>
            <strong>${escapeHtml(profile.nama)}</strong>
          </span>
        </button>

        <div class="home-top-actions">
          <button type="button" class="glass-circle-btn" id="btn-home-ai" aria-label="Buka Asisten AI Lokal Offline">
            ${icons.sparkles}
            ${todayNeedsAi ? `<span class="notif-dot" aria-hidden="true"></span>` : ""}
          </button>
          <button type="button" class="glass-circle-btn" id="btn-home-export" aria-label="Unduh file Excel">
            ${icons.download}
            ${hasPendingExport ? `<span class="notif-dot" aria-hidden="true"></span>` : ""}
          </button>
          <button type="button" class="glass-circle-btn" id="btn-home-menu" aria-label="Buka menu navigasi">
            ${icons.menuLines}
          </button>
        </div>
      </header>

      <section class="home-balance-block">
        <div class="home-bal-eyebrow">
          <span>Estimasi gaji total</span>
          <button type="button" class="home-eye-btn" id="btn-toggle-hide-rp" aria-label="${hideBalance ? "Tampilkan nominal gaji" : "Sembunyikan nominal gaji"}">
            ${hideBalance ? icons.eyeOff : icons.eye}
          </button>
        </div>
        <div class="home-bal-row">
          ${
            hideBalance
              ? `<div class="home-bal-value num">•••••••</div>`
              : `<div class="home-bal-value num"><span class="home-bal-cur">Rp</span>${formatAmountOnly(summary.total_gaji)}</div>`
          }
          <span class="home-delta-pill ${hasOt ? "is-live" : "is-idle"} num">
            ${hasOt ? `<span class="home-live-dot" aria-hidden="true"></span>+${formatHours(summary.total_ot_jam)}j OT` : "Belum ada OT"}
          </span>
        </div>
      </section>

      <!-- Stacked Frosted Teal Cards tucked naturally behind the curved wallet pocket -->
      <div class="home-card-stack">
        <div class="glass-card-back">
          <span class="gcard-dots" aria-hidden="true">
            <span class="gdot-a"></span>
            <span class="gdot-b"></span>
          </span>
          <span class="gcard-sub num">&bull;&bull;&bull;&bull; 26&ndash;${settings.cutoff_day}</span>
        </div>
        <button type="button" class="glass-card-front" data-go-tab="rekap" aria-label="Buka rekap & Excel">
          <span class="gcard-brand">${escapeHtml(profile.sub)}${activeKontrak ? ` · ${escapeHtml(activeKontrak)}` : ""}</span>
          <span class="gcard-sub num">${escapeHtml(summary.period_label)}</span>
        </button>
      </div>
    </div>

    <!-- MAIN DARK OBSIDIAN CURVED SHEET (wallet pocket overlap) -->
    <div class="dark-sheet home-sheet">
      <div class="sheet-notch" aria-hidden="true"></div>

      <!-- 4 Distinct Tactile Action Pills -->
      <div class="home-actions-row">
        <button type="button" class="home-circle-action" id="btn-home-quick-save" aria-label="Simpan cepat ${quickLabel}">
          <span class="circle-action-ring">${icons.bolt}</span>
          <span class="circle-action-label">${quickLabel}</span>
        </button>
        <button type="button" class="home-circle-action" id="btn-home-open-today" aria-label="Pilih jam pulang">
          <span class="circle-action-ring">${icons.clock}</span>
          <span class="circle-action-label">Catat</span>
        </button>
        <button type="button" class="home-circle-action" id="btn-home-swap-period" aria-label="${isCurrentPeriod ? "Periode sebelumnya" : "Kembali ke hari ini"}">
          <span class="circle-action-ring">${icons.swap}</span>
          <span class="circle-action-label">${isCurrentPeriod ? "Bln Lalu" : "Hari Ini"}</span>
        </button>
        <button type="button" class="home-circle-action" data-go-tab="rekap" aria-label="Buka Rekap & Excel">
          <span class="circle-action-ring">${icons.sheet}</span>
          <span class="circle-action-label">Rekap</span>
        </button>
      </div>

      ${
        showSeedJump
          ? `
        <button type="button" class="home-seed-banner" data-jump-period="2026-12">
          <span class="row-ico tint">${icons.calendar}</span>
          <span class="row-meta">
            <span class="row-title">Data Desember 2026 tersedia</span>
            <span class="row-sub num">95 jam OT &bull; <span class="mint">${formatRp(decPeriod.total_gaji)}</span></span>
          </span>
          <span class="home-seed-cta">Buka</span>
        </button>`
          : ""
      }

      <!-- Section: Rincian penghasilan -->
      <section class="home-sec">
        <div class="sec-head">
          <h2 class="sec-title">Rincian penghasilan</h2>
          <button type="button" class="sec-pill-btn" data-go-tab="rekap">Lihat semua</button>
        </div>

        <div class="group-card">
          <button type="button" class="list-row home-earn-row" data-go-tab="akun">
            <span class="row-ico ${summary.gaji_pokok > 0 ? "tint" : ""}">${icons.wallet}</span>
            <span class="row-meta">
              <span class="row-title">Gaji Pokok</span>
              <span class="row-sub">Tetap &bull; <span class="mint">${summary.hadir_biasa.toFixed(0)} HK</span></span>
              <span class="home-mini-bar"><span style="width:${pctPokok}%"></span></span>
            </span>
            <span class="row-right">
              <span class="row-val num">${hideBalance ? "••••••" : formatRp(summary.gaji_pokok)}</span>
              <span class="row-subval num">${pctPokok}% total</span>
            </span>
          </button>

          <button type="button" class="list-row home-earn-row" data-go-tab="catat">
            <span class="row-ico ${summary.upah_ot_biasa > 0 ? "tint" : ""}">${icons.clock}</span>
            <span class="row-meta">
              <span class="row-title">OT Hari Biasa</span>
              <span class="row-sub num">${formatHours(summary.ot_biasa_jam)} jam &bull; <span class="mint">${formatRp(settings.tarif_ot_biasa)}/j</span></span>
              <span class="home-mini-bar"><span class="mint" style="width:${pctBiasa}%"></span></span>
            </span>
            <span class="row-right">
              <span class="row-val num ${summary.upah_ot_biasa === 0 ? "is-zero" : ""}">${hideBalance ? "••••••" : formatRp(summary.upah_ot_biasa)}</span>
              <span class="row-subval num">${summary.upah_ot_biasa > 0 ? `${pctBiasa}% total` : `${formatHours(quickCalc.hours)}j / plg ${defaultOut}`}</span>
            </span>
          </button>

          <button type="button" class="list-row home-earn-row" data-go-tab="catat">
            <span class="row-ico ${summary.upah_ot_libur > 0 ? "tint" : ""}">${icons.sun}</span>
            <span class="row-meta">
              <span class="row-title">OT Hari Libur</span>
              <span class="row-sub num">${formatHours(summary.ot_libur_jam)} jam &bull; <span class="mint">${formatRp(settings.tarif_ot_libur)}/j</span></span>
              <span class="home-mini-bar"><span class="soft" style="width:${pctLibur}%"></span></span>
            </span>
            <span class="row-right">
              <span class="row-val num ${summary.upah_ot_libur === 0 ? "is-zero" : ""}">${hideBalance ? "••••••" : formatRp(summary.upah_ot_libur)}</span>
              <span class="row-subval">${summary.upah_ot_libur > 0 ? `${pctLibur}% total` : "Sabtu &amp; Libur"}</span>
            </span>
          </button>
        </div>
      </section>

      <!-- Section: Aktivitas terbaru -->
      <section class="home-sec">
        <div class="sec-head">
          <h2 class="sec-title">Aktivitas terbaru</h2>
          <button type="button" class="sec-pill-btn" data-go-tab="catat">Lihat semua</button>
        </div>

        <div class="group-card">
          ${
            recentDays.length > 0
              ? recentDays
                  .map((d) => {
                    const e = d.entry!;
                    const isHol = d.day_kind !== "weekday";
                    const hrs = isHol ? e.ot_libur : e.ot_biasa;
                    const rate = isHol ? settings.tarif_ot_libur : settings.tarif_ot_biasa;
                    const pay = hrs * rate;
                    const shift = e.shift_code || e.sabtu_shift || (isHol ? "Libur" : "—");
                    return `
                    <button type="button" class="list-row" data-open-date="${d.date}">
                      <span class="row-ico ${isHol ? "amber" : "tint"}">${isHol ? icons.sun : icons.clock}</span>
                      <span class="row-meta">
                        <span class="row-title">${d.weekday_full}, ${d.day_num} ${d.month_short}</span>
                        <span class="row-sub">${escapeHtml(shift)}${e.jam_pulang ? ` &bull; Pulang ${e.jam_pulang}` : ""}</span>
                      </span>
                      <span class="row-right">
                        <span class="row-val num ${pay > 0 ? "mint" : "is-zero"}">${pay > 0 ? `+${formatRp(pay)}` : formatRp(0)}</span>
                        <span class="row-subval num">${formatHours(hrs)} jam OT</span>
                      </span>
                    </button>`;
                  })
                  .join("")
              : `
                <button type="button" class="list-row" id="btn-home-empty-cta">
                  <span class="row-ico tint">${icons.plus}</span>
                  <span class="row-meta">
                    <span class="row-title">Belum ada catatan periode ini</span>
                    <span class="row-sub">Ketuk untuk mengisi jam pulang pertama</span>
                  </span>
                  <span class="row-right">
                    <span class="home-mini-pill">Catat</span>
                  </span>
                </button>`
          }
        </div>
      </section>
    </div>
  `;
}
