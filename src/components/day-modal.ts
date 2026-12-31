import { icons } from "./icons";
import type { PeriodDay, PeriodView } from "../types/models";
import { escapeAttr, formatHours, formatRp } from "../utils/format";
import { computeLocalOtPreview } from "../utils/overtime";

export interface DayModalState {
  pd: PeriodDay;
  mode: "checkout" | "manual";
  shiftCode: string;
  sabtuShift: string;
  jamMasuk: string;
  jamPulang: string;
  otManual: string;
  note: string;
}

export function renderDayModal(state: DayModalState, view: PeriodView): string {
  const { pd } = state;
  const isHol = pd.day_kind !== "weekday";
  const isSat = pd.day_kind === "saturday";
  const isAbsent = ["S", "SKD", "I", "A"].includes(state.shiftCode);
  const calc =
    state.mode === "checkout"
      ? computeLocalOtPreview(pd, state.jamPulang, view.settings)
      : {
          hours: Math.max(0, Number(state.otManual) || 0),
          pay:
            Math.max(0, Number(state.otManual) || 0) *
            (isHol ? view.settings.tarif_ot_libur : view.settings.tarif_ot_biasa),
          isHol,
          explain: isHol ? "Input manual OT Libur" : "Input manual OT Biasa",
        };

  const presets = isHol
    ? ["16:30", "17:30", "18:30", "19:30"]
    : ["17:00", "19:00", "20:00", "21:00", "22:00"];

  const tagLabel = pd.holiday_name
    ? `${pd.holiday_name} • ${formatRp(view.settings.tarif_ot_libur)}/j`
    : pd.day_kind === "saturday"
      ? `Sabtu • ${formatRp(view.settings.tarif_ot_libur)}/j`
      : pd.day_kind === "sunday"
        ? `Minggu • ${formatRp(view.settings.tarif_ot_libur)}/j`
        : `Hari Biasa • ${formatRp(view.settings.tarif_ot_biasa)}/j`;

  return `
    <div class="modal-backdrop" id="day-modal-backdrop">
      <div class="modal-sheet">
        <div class="sheet-handle"></div>
        <div class="sheet-header">
          <div>
            <h3>${pd.weekday_full}, ${pd.day_num} ${pd.month_short}</h3>
            <span class="modal-tag ${pd.day_kind}">${tagLabel}</span>
          </div>
          <button type="button" class="modal-close-btn" id="modal-close" aria-label="Tutup dialog">${icons.close}</button>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:12.5px; font-weight:600; color:var(--ink-secondary);">Pulang jam berapa?</span>
          <div class="mode-pills">
            <button type="button" class="${state.mode === "checkout" ? "active" : ""}" data-modal-mode="checkout">Jam</button>
            <button type="button" class="${state.mode === "manual" ? "active" : ""}" data-modal-mode="manual">Manual</button>
          </div>
        </div>

        ${
          !isAbsent
            ? `
          <div class="modal-time-row">
            ${
              state.mode === "checkout"
                ? `<input id="modal-time-out" class="modal-time-input" type="time" value="${state.jamPulang}" aria-label="Jam pulang" />`
                : `<input id="modal-ot-manual" class="modal-time-input" type="number" step="0.5" min="0" max="24" value="${state.otManual}" aria-label="Jam OT manual" />`
            }
            <div class="modal-ot-box ${isHol ? "hol" : ""}">
              <strong class="num">${formatHours(calc.hours)} jam</strong>
              <span class="num">+${formatRp(calc.pay)}</span>
            </div>
          </div>
          <div class="modal-explain">${calc.explain}</div>
          ${
            state.mode === "checkout"
              ? `
            <div class="pill-grid">
              ${presets
                .map(
                  (t) =>
                    `<button type="button" class="pill-btn num ${isHol ? "hol" : ""} ${
                      state.jamPulang === t ? "active" : ""
                    }" data-modal-preset="${t}">${t}</button>`
                )
                .join("")}
            </div>
            <div class="modal-field">
              <label for="modal-time-in">Jam Masuk</label>
              <input id="modal-time-in" type="time" value="${state.jamMasuk}" />
            </div>`
              : ""
          }`
            : `<div class="modal-explain">Status <strong style="color:#fff">${state.shiftCode}</strong> — lembur otomatis 0 jam.</div>`
        }

        ${
          !isHol
            ? `
          <div class="modal-field">
            <label>Shift / Status Kehadiran</label>
            <div class="pill-grid">
              ${["", "x1", "x2", "x3", "S", "SKD", "I", "A"]
                .map((c) => {
                  const cls =
                    c === "S" || c === "SKD"
                      ? "s-green"
                      : c === "I"
                        ? "s-yellow"
                        : c === "A"
                          ? "s-red"
                          : "";
                  return `<button type="button" class="pill-btn ${cls} ${
                    state.shiftCode === c ? "active" : ""
                  }" data-modal-shift="${c}">${c || "—"}</button>`;
                })
                .join("")}
            </div>
          </div>`
            : isSat
              ? `
          <div class="modal-field">
            <label>Hadir Kerja Sabtu (baris 2 Excel — opsional)</label>
            <div class="pill-grid">
              ${["", "x1", "x2", "x3"]
                .map(
                  (c) =>
                    `<button type="button" class="pill-btn hol ${
                      state.sabtuShift === c ? "active" : ""
                    }" data-modal-sabtu="${c}">${c || "Tidak"}</button>`
                )
                .join("")}
            </div>
          </div>`
              : ""
        }

        <div class="modal-field">
          <label for="modal-note">Catatan (opsional)</label>
          <input id="modal-note" type="text" value="${escapeAttr(state.note)}" placeholder="Contoh: Target produksi harness" />
        </div>

        <div class="modal-actions">
          ${
            pd.entry
              ? `<button type="button" class="modal-del-btn" id="modal-delete">${icons.trash} Hapus</button>`
              : ""
          }
          <button type="button" class="btn-mint" id="modal-save">
            ${icons.check}
            <span>Simpan &amp; Sync Excel</span>
          </button>
        </div>
      </div>
    </div>
  `;
}
