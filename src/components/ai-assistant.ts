import { icons } from "./icons";
import type { AiChatMessage, AiHabitInsight, PeriodView } from "../types/models";
import { escapeHtml, formatHours, formatRp } from "../utils/format";

function renderMessageText(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br />");
}

function renderActionCard(msg: AiChatMessage): string {
  const act = msg.action;
  if (!act) return "";

  const isDelete = act.kind === "delete_entry";
  const isExport = act.kind === "export_excel";
  const isDone = Boolean(msg.actionDone);
  const badgeVal =
    act.kind === "save_entry" && act.ot_hours !== null
      ? act.ot_hours > 0
        ? `${formatHours(act.ot_hours)}j · +${formatRp(act.estimated_pay ?? 0)}`
        : "Tanpa OT"
      : isExport && act.estimated_pay !== null
        ? `${formatHours(act.ot_hours ?? 0)}j · ${formatRp(act.estimated_pay)}`
        : "";

  return `
    <div class="ai-action-card ${isDelete ? "is-danger" : ""} ${isDone ? "is-done" : ""}">
      <div class="ai-action-copy">
        <strong>${escapeHtml(act.summary)}</strong>
        ${badgeVal ? `<span class="ai-action-meta num">${escapeHtml(badgeVal)}</span>` : ""}
      </div>
      <div class="ai-action-btns">
        ${
          isDone
            ? `<span class="ai-done-pill">${icons.check}<span>${isDelete ? "Terhapus" : isExport ? "Diunduh" : "Tersimpan"}</span></span>`
            : `<button
                type="button"
                class="${isDelete ? "ai-act-btn is-danger" : "ai-act-btn is-mint"}"
                data-ai-exec="${escapeHtml(msg.id)}"
              >
                ${escapeHtml(act.label)}
              </button>`
        }
      </div>
    </div>
  `;
}

export function renderAiAssistant(
  view: PeriodView,
  messages: AiChatMessage[],
  insight: AiHabitInsight,
  remoteActive = false
): string {
  const todaySlot = view.days.find((d) => d.date === view.today);
  const todayNeedsInput = Boolean(
    todaySlot &&
      todaySlot.day_kind !== "empty_slot" &&
      !todaySlot.entry
  );

  const lastSuggestions =
    [...messages].reverse().find((m) => m.role === "ai" && m.suggestions?.length)?.suggestions ??
    ["Pulang jam 9", "Total gaji?", "Hari kosong?", "Prediksi tutup buku"];

  return `
    <div class="modal-backdrop ai-backdrop" id="ai-backdrop">
      <section class="modal-sheet ai-sheet" role="dialog" aria-modal="true" aria-label="Asisten AI Lokal Offline">
        <div class="sheet-handle" aria-hidden="true"></div>

        <header class="ai-header">
          <div class="ai-brand">
            <span class="ai-brand-ico" aria-hidden="true">${icons.sparkles}</span>
            <div class="ai-brand-copy">
              <div class="ai-title-row">
                <h3>${remoteActive ? "Asisten AI" : "Asisten AI Lokal"}</h3>
                <span class="ai-offline-pill">
                  <span class="ai-offline-dot" aria-hidden="true"></span>
                  ${remoteActive ? "Qwen3-4B · Hybrid" : "Offline"}
                </span>
              </div>
              <small>${remoteActive ? "Otak Qwen3-4B di server rumah + parser offline" : "Proses 100% di perangkat · tanpa internet"}</small>
            </div>
          </div>

          <div class="ai-head-actions">
            ${
              messages.length > 0
                ? `<button type="button" class="ai-icon-btn" id="ai-clear-chat" aria-label="Bersihkan riwayat chat">${icons.trash}</button>`
                : ""
            }
            <button type="button" class="drawer-close-btn" id="ai-close" aria-label="Tutup asisten AI">${icons.close}</button>
          </div>
        </header>

        <div class="ai-insight-card">
          <div class="ai-insight-top">
            <span class="ai-insight-label">Analisis Lokal · ${escapeHtml(view.summary.period_label)}</span>
            <span class="ai-cutoff-tag num">H-${insight.days_to_cutoff}</span>
          </div>
          <strong class="ai-insight-head">${escapeHtml(insight.headline)}</strong>
          <span class="ai-insight-sub num">${escapeHtml(insight.subline)}</span>
        </div>

        <div class="ai-thread" id="ai-thread">
          ${
            todayNeedsInput
              ? `
            <div class="ai-checkin-card">
              <div class="ai-checkin-head">
                <span class="ai-checkin-dot" aria-hidden="true"></span>
                <strong>Check-in Harian</strong>
                <span class="num">${todaySlot!.day_num} ${todaySlot!.month_short}</span>
              </div>
              <p>Pulang jam berapa hari ini? Ketuk balas cepat atau ketik di bawah.</p>
              <div class="ai-checkin-chips">
                <button type="button" class="ai-quick-reply" data-ai-prompt="hari ini pulang jam 21:00">21:00</button>
                <button type="button" class="ai-quick-reply" data-ai-prompt="hari ini pulang jam 22:00">22:00</button>
                <button type="button" class="ai-quick-reply" data-ai-prompt="hari ini pulang jam 18:30">18:30</button>
                <button type="button" class="ai-quick-reply muted" data-ai-prompt="hari ini sakit">Sakit</button>
                <button type="button" class="ai-quick-reply muted" data-ai-prompt="hari ini izin">Izin</button>
              </div>
            </div>`
              : ""
          }

          ${
            messages.length === 0
              ? `
            <div class="ai-bubble is-ai">
              <div class="ai-bubble-text">
                Halo! Saya asisten AI lokal untuk mencatat lembur secepat balas chat.<br /><br />
                Coba ketik santai seperti <strong>&ldquo;pulang jam 9&rdquo;</strong>, <strong>&ldquo;kemarin setengah 10&rdquo;</strong>, <strong>&ldquo;tgl 12 pulang 18.30&rdquo;</strong>, atau tanya <strong>&ldquo;prediksi tutup buku&rdquo;</strong>.
              </div>
            </div>`
              : messages
                  .map(
                    (m) => `
                  <div class="ai-bubble ${m.role === "user" ? "is-user" : "is-ai"}${m.source === "loading" ? " is-loading" : ""}">
                    ${m.source === "qwen3-server" ? `<span class="ai-src-tag">Qwen3-4B · Server Rumah</span>` : ""}
                    <div class="ai-bubble-text">${renderMessageText(m.text)}</div>
                    ${m.role === "ai" ? renderActionCard(m) : ""}
                    <span class="ai-bubble-time num">${escapeHtml(m.time)}</span>
                  </div>`
                  )
                  .join("")
          }
        </div>

        <div class="ai-suggestions" aria-label="Saran perintah cepat">
          ${lastSuggestions
            .map(
              (s) =>
                `<button type="button" class="ai-sug-chip" data-ai-prompt="${escapeHtml(s)}">${escapeHtml(s)}</button>`
            )
            .join("")}
        </div>

        <form class="ai-composer" id="ai-form" autocomplete="off">
          <input
            type="text"
            class="ai-input"
            id="ai-input"
            placeholder="Ketik: &quot;pulang jam 9&quot; atau &quot;total gaji?&quot;"
            aria-label="Tulis pesan untuk asisten AI lokal"
          />
          <button type="submit" class="ai-send-btn" aria-label="Kirim pesan">${icons.send}</button>
        </form>
      </section>
    </div>
  `;
}
