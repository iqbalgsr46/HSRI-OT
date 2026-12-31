import { icons } from "./icons";
import type { PeriodView, RouteId } from "../types/models";
import { escapeHtml, formatHours, formatRp } from "../utils/format";

const NAV_ITEMS: Array<{ id: RouteId; label: string; icon: string }> = [
  { id: "home", label: "Beranda", icon: icons.navHome },
  { id: "catat", label: "Statistik & Kalender", icon: icons.navCatat },
  { id: "rekap", label: "Rekap & Excel", icon: icons.navRekap },
  { id: "akun", label: "Setelan", icon: icons.navUser },
];

export function renderMenuDrawer(
  view: PeriodView,
  hasPendingExport: boolean,
  activeKontrak?: string | null,
  activeTab: RouteId = "home"
): string {
  const { profile, summary, available_periods, settings } = view;
  const isArchive = !view.days.some((d) => d.date === view.today);
  const initials =
    profile.nama
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "HS";
  const subMeta = [profile.sub, activeKontrak].filter(Boolean).join(" · ");

  return `
    <div class="modal-backdrop menu-backdrop" id="menu-backdrop">
      <aside class="modal-sheet menu-sheet" role="dialog" aria-modal="true" aria-label="Menu utama HSRI OT">
        <header class="drawer-header">
          <div class="drawer-profile">
            <div class="drawer-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
            <div class="drawer-profile-copy">
              <strong>${escapeHtml(profile.nama)}</strong>
              <span>${escapeHtml(subMeta || "HSRI OT")}</span>
            </div>
          </div>
          <button type="button" class="drawer-close-btn" id="menu-close" aria-label="Tutup menu">${icons.close}</button>
        </header>

        <div class="drawer-scroll">
          <section class="drawer-section" aria-label="Navigasi">
            <div class="drawer-section-head">
              <span class="drawer-section-label">Navigasi</span>
            </div>
            <div class="drawer-group">
              ${NAV_ITEMS.map((item) => {
                const isActive = item.id === activeTab;
                return `
                  <button
                    type="button"
                    class="drawer-nav-row${isActive ? " is-active" : ""}"
                    data-menu-go="${item.id}"
                    ${isActive ? 'aria-current="page"' : ""}
                  >
                    <span class="drawer-row-ico">${item.icon}</span>
                    <span class="drawer-row-label">${item.label}</span>
                    <span class="drawer-row-end">${isActive ? '<span class="drawer-active-dot" aria-hidden="true"></span>' : icons.chevronRight}</span>
                  </button>`;
              }).join("")}
            </div>
          </section>

          <section class="drawer-section" aria-label="Laporan Excel">
            <div class="drawer-section-head">
              <span class="drawer-section-label">Laporan Excel</span>
              <span class="drawer-section-meta">${escapeHtml(summary.period_label)}</span>
            </div>
            <button type="button" class="btn-mint drawer-primary-btn" id="menu-download-excel">
              ${icons.download}
              <span>Unduh .xlsx</span>
              ${hasPendingExport ? '<span class="drawer-pending-dot" aria-label="Ada perubahan baru"></span>' : ""}
            </button>
            <div class="drawer-group">
              <button type="button" class="drawer-row" id="menu-share-excel">
                <span class="drawer-row-ico subtle">${icons.share}</span>
                <span class="drawer-row-label">Bagikan ke WhatsApp / HR</span>
                <span class="drawer-row-end">${icons.chevronRight}</span>
              </button>
              <button type="button" class="drawer-row" id="menu-open-preview">
                <span class="drawer-row-ico subtle">${icons.sheet}</span>
                <span class="drawer-row-label">Pratinjau &ldquo;${escapeHtml(profile.sheet_name)}&rdquo;</span>
                <span class="drawer-row-end">${icons.chevronRight}</span>
              </button>
            </div>
          </section>

          <section class="drawer-section" aria-label="Periode Tutup Buku">
            <div class="drawer-section-head">
              <span class="drawer-section-label">Periode Tutup Buku</span>
              <span class="drawer-section-meta">Tgl 26&ndash;${settings.cutoff_day}</span>
            </div>
            ${
              isArchive
                ? `<button type="button" class="drawer-today-btn" id="menu-go-today">
                    <span class="drawer-today-copy">
                      <strong>Kembali ke Hari Ini</strong>
                      <small>${escapeHtml(view.today)}</small>
                    </span>
                    <span class="drawer-today-badge">Aktif</span>
                  </button>`
                : ""
            }
            <div class="drawer-group">
              ${available_periods
                .map((p) => {
                  const active =
                    p.year === summary.period_year && p.month === summary.period_month;
                  return `
                    <button
                      type="button"
                      class="drawer-period-row${active ? " is-active" : ""}"
                      data-menu-period="${p.year}-${p.month}"
                    >
                      <span class="drawer-period-copy">
                        <strong>${escapeHtml(p.label)}</strong>
                        <small class="num">${formatHours(p.total_ot_jam)} jam OT</small>
                      </span>
                      <span class="drawer-period-right">
                        <span class="drawer-period-val num">${formatRp(p.total_gaji)}</span>
                        ${active ? '<span class="drawer-active-dot" aria-hidden="true"></span>' : ""}
                      </span>
                    </button>`;
                })
                .join("")}
            </div>
          </section>
        </div>

        <footer class="drawer-footer">
          <button type="button" class="drawer-logout-btn" id="menu-logout">
            <span class="drawer-logout-ico">${icons.logout}</span>
            <span>Keluar / Ganti Akun</span>
            <span class="drawer-row-end">${icons.chevronRight}</span>
          </button>
        </footer>
      </aside>
    </div>
  `;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  action: "reset_seed";
}

export function renderConfirmDialog(state: ConfirmDialogState): string {
  return `
    <div class="modal-backdrop" id="confirm-backdrop">
      <div class="modal-sheet confirm-sheet">
        <div class="sheet-handle"></div>
        <div class="sheet-header">
          <h3>${escapeHtml(state.title)}</h3>
          <button type="button" class="modal-close-btn" id="confirm-close" aria-label="Batal">${icons.close}</button>
        </div>
        <p class="modal-explain" style="margin:0; font-size:13.5px; line-height:1.5;">
          ${escapeHtml(state.message)}
        </p>
        <div class="modal-actions" style="margin-top:6px;">
          <button type="button" class="btn-ghost-pill" id="confirm-cancel">Batal</button>
          <button type="button" class="${state.action === "reset_seed" ? "modal-del-btn confirm-danger-fill" : "btn-mint"}" id="confirm-ok" style="flex:1; justify-content:center;">
            ${escapeHtml(state.confirmLabel)}
          </button>
        </div>
      </div>
    </div>
  `;
}
