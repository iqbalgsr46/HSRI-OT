import { icons } from "../components/icons";
import { isAndroidBridgeAvailable } from "../services/api";
import type { AiReminderSettings, PeriodView, RemoteAiSettings } from "../types/models";
import { escapeAttr, escapeHtml, formatHours } from "../utils/format";
import { computeLocalOtPreview } from "../utils/overtime";

export function renderAkun(
  view: PeriodView,
  activeKontrak?: string | null,
  reminderSettings: AiReminderSettings = {
    enabled: true,
    time: "21:00",
    followupEnabled: true,
    followupMinutes: 45,
  },
  remoteAi: RemoteAiSettings = {
    enabled: false,
    endpoint: "",
    apiKey: "",
    model: "qwen3-4b-instruct-2507",
  }
): string {
  const { profile, settings, custom_holidays } = view;
  const initials =
    profile.nama
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "HS";

  const sampleWeekday = computeLocalOtPreview(
    {
      col_index: 0,
      col_letter: "J",
      day_num: 1,
      date: "2026-12-01",
      weekday_short: "Sel",
      weekday_full: "Selasa",
      month_short: "Des",
      day_kind: "weekday",
      holiday_name: null,
      is_yakult_col: false,
      entry: null,
    },
    settings.default_jam_pulang,
    settings
  );

  return `
    <!-- TOP EMERALD AURORA HEADER -->
    <div class="aurora-zone ak-aurora">
      <header class="ak-topbar">
        <h1 class="ak-page-title">Setelan</h1>
        <span class="ak-badge-pill">${escapeHtml(activeKontrak || profile.status)}</span>
      </header>

      <div class="ak-profile-card">
        <span class="ak-avatar">${escapeHtml(initials)}</span>
        <div class="ak-prof-meta">
          <strong>${escapeHtml(profile.nama)}</strong>
          <small>${escapeHtml(profile.sub)}${activeKontrak ? ` &bull; ${escapeHtml(activeKontrak)}` : ""} &bull; ${escapeHtml(profile.dept_header)}</small>
        </div>
      </div>
    </div>

    <!-- DARK OBSIDIAN CURVED SHEET -->
    <div class="dark-sheet">
      <div class="sheet-notch" aria-hidden="true"></div>

      <form id="settings-form" class="ak-form">
        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Gaji &amp; Tarif Lembur</h2>
            <p>Dipakai otomatis di Beranda, Statistik &amp; Sheet Rekap Gaji</p>
          </div>
          <div class="ak-field">
            <label for="s-gaji">Gaji Pokok (Rp)</label>
            <input id="s-gaji" type="number" step="50000" value="${settings.gaji_pokok}" />
          </div>
          <div class="ak-grid-2">
            <div class="ak-field">
              <label for="s-ot-biasa">OT Biasa / jam</label>
              <input id="s-ot-biasa" type="number" step="500" value="${settings.tarif_ot_biasa}" />
            </div>
            <div class="ak-field">
              <label for="s-ot-libur">OT Libur / jam</label>
              <input id="s-ot-libur" type="number" step="500" value="${settings.tarif_ot_libur}" />
            </div>
          </div>
        </section>

        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Jadwal &amp; Hitung Otomatis</h2>
            <p class="num">Masuk ${settings.jam_masuk_normal}, mulai OT ${settings.jam_pulang_mulai_ot} &rarr; pulang ${settings.default_jam_pulang} = ${formatHours(sampleWeekday.hours)} jam</p>
          </div>
          <div class="ak-grid-2">
            <div class="ak-field">
              <label for="s-in">Jam Masuk</label>
              <input id="s-in" type="time" value="${settings.jam_masuk_normal}" />
            </div>
            <div class="ak-field">
              <label for="s-start-ot">Mulai Lembur</label>
              <input id="s-start-ot" type="time" value="${settings.jam_pulang_mulai_ot}" />
            </div>
            <div class="ak-field">
              <label for="s-def-out">Default Pulang</label>
              <input id="s-def-out" type="time" value="${settings.default_jam_pulang}" />
            </div>
            <div class="ak-field">
              <label for="s-ist-libur">Istirahat Libur (mnt)</label>
              <input id="s-ist-libur" type="number" min="0" max="180" step="15" value="${settings.istirahat_libur_menit}" />
            </div>
            <div class="ak-field">
              <label for="s-cutoff">Tgl Tutup Buku</label>
              <input id="s-cutoff" type="number" min="1" max="28" value="${settings.cutoff_day}" />
            </div>
            <div class="ak-field">
              <label for="s-round">Pembulatan OT</label>
              <select id="s-round">
                <option value="floor_hour" ${settings.rounding_mode === "floor_hour" ? "selected" : ""}>1 jam (turun)</option>
                <option value="half_hour" ${settings.rounding_mode === "half_hour" ? "selected" : ""}>0.5 jam (turun)</option>
                <option value="nearest_hour" ${settings.rounding_mode === "nearest_hour" ? "selected" : ""}>Terdekat</option>
              </select>
            </div>
          </div>
        </section>

        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Profil Karyawan (Excel HR)</h2>
            <p>Langsung masuk ke header file Excel PT HSRI</p>
          </div>
          <div class="ak-grid-2">
            <div class="ak-field">
              <label for="p-no">NO Urut</label>
              <input id="p-no" type="number" min="1" value="${profile.no}" />
            </div>
            <div class="ak-field">
              <label for="p-nik">NIK (hidden)</label>
              <input id="p-nik" type="text" value="${escapeAttr(profile.nik)}" placeholder="Opsional" />
            </div>
          </div>
          <div class="ak-field">
            <label for="p-nama">Nama Lengkap</label>
            <input id="p-nama" type="text" value="${escapeAttr(profile.nama)}" />
          </div>
          <div class="ak-grid-2">
            <div class="ak-field">
              <label for="p-sub">Yayasan / SUB</label>
              <input id="p-sub" type="text" value="${escapeAttr(profile.sub)}" />
            </div>
            <div class="ak-field">
              <label for="p-status">Status HR</label>
              <input id="p-status" type="text" value="${escapeAttr(profile.status)}" />
            </div>
            <div class="ak-field">
              <label for="p-jk">Jenis Kelamin</label>
              <select id="p-jk">
                <option value="L" ${profile.jenis_kelamin === "L" ? "selected" : ""}>L</option>
                <option value="P" ${profile.jenis_kelamin === "P" ? "selected" : ""}>P</option>
              </select>
            </div>
            <div class="ak-field">
              <label for="p-tgl-masuk">Tgl Masuk (MK)</label>
              <input id="p-tgl-masuk" type="date" value="${profile.tgl_masuk || ""}" />
            </div>
          </div>
          <div class="ak-field">
            <label for="p-company">Nama Perusahaan</label>
            <input id="p-company" type="text" value="${escapeAttr(profile.company_name)}" />
          </div>
          <div class="ak-field">
            <label for="p-report">Judul Laporan</label>
            <input id="p-report" type="text" value="${escapeAttr(profile.report_title)}" />
          </div>
          <div class="ak-grid-2">
            <div class="ak-field">
              <label for="p-dept">Dept Header</label>
              <input id="p-dept" type="text" value="${escapeAttr(profile.dept_header)}" />
            </div>
            <div class="ak-field">
              <label for="p-sheet">Nama Sheet</label>
              <input id="p-sheet" type="text" value="${escapeAttr(profile.sheet_name)}" />
            </div>
          </div>
        </section>

        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Pengingat Pintar Harian</h2>
            <p>Chat ala WhatsApp di notif &middot; balas singkat offline, obrolan bebas ke Qwen3-4B</p>
          </div>
          <div class="ak-toggle-row">
            <div>
              <strong>Tanya jam pulang otomatis</strong>
              <span>Otomatis diam jika hari ini sudah diisi</span>
            </div>
            <label class="ak-switch">
              <input id="ai-rem-enabled" type="checkbox" aria-label="Aktifkan pengingat harian otomatis" ${reminderSettings.enabled ? "checked" : ""} />
              <span class="ak-slider"></span>
            </label>
          </div>
          <div class="ai-set-row">
            <div class="ak-field">
              <label for="ai-rem-time">Jam Pengingat</label>
              <input id="ai-rem-time" type="time" value="${escapeAttr(reminderSettings.time)}" />
            </div>
            <button type="button" class="btn-ghost-pill ai-test-btn" id="btn-ai-test-notif">
              ${icons.bell}
              <span>Tes Notif</span>
            </button>
          </div>
          <div class="ak-toggle-row">
            <div>
              <strong>Follow-up pintar (+${reminderSettings.followupMinutes} mnt)</strong>
              <span>Kirim 1&times; pengingat lagi jika terlewat &amp; masih kosong</span>
            </div>
            <label class="ak-switch">
              <input id="ai-rem-followup" type="checkbox" aria-label="Aktifkan pengingat follow-up otomatis" ${reminderSettings.followupEnabled ? "checked" : ""} />
              <span class="ak-slider"></span>
            </label>
          </div>
          ${
            isAndroidBridgeAvailable()
              ? `<button type="button" class="btn-ghost-pill full" id="btn-ai-battery-settings">
                  ${icons.info}
                  <span>Atur Izin Notifikasi &amp; Baterai HP</span>
                </button>`
              : ""
          }
        </section>

        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Server AI Eksternal (Qwen3-4B)</h2>
            <p>Opsional &middot; hubungkan endpoint OpenAI-compatible mandiri saat online</p>
          </div>
          <div class="ak-toggle-row">
            <div>
              <strong>Aktifkan mode Hybrid Qwen3-4B</strong>
              <span>Catat lembur tetap instan offline, obrolan bebas ke server</span>
            </div>
            <label class="ak-switch">
              <input id="ai-remote-enabled" type="checkbox" aria-label="Aktifkan Server AI Rumah Qwen3-4B" ${remoteAi.enabled ? "checked" : ""} />
              <span class="ak-slider"></span>
            </label>
          </div>
          <div class="ak-field">
            <label for="ai-remote-url">URL Endpoint Server</label>
            <input id="ai-remote-url" type="url" value="${escapeAttr(remoteAi.endpoint)}" placeholder="https://server-ai-anda.example.com/ai/v1/chat/completions" />
          </div>
          <div class="ak-field">
            <label for="ai-remote-key">API Key</label>
            <input id="ai-remote-key" type="password" value="${escapeAttr(remoteAi.apiKey)}" placeholder="Masukkan API key" autocomplete="off" />
          </div>
        </section>

        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Opsi Export Excel</h2>
          </div>
          <div class="ak-toggle-row">
            <div>
              <strong>Kolom tersembunyi HR</strong>
              <span>NIK, Tgl Masuk, MK, S3 &amp; Yakult</span>
            </div>
            <label class="ak-switch">
              <input id="s-hidden-cols" type="checkbox" aria-label="Sertakan kolom tersembunyi HR" ${settings.include_hidden_columns ? "checked" : ""} />
              <span class="ak-slider"></span>
            </label>
          </div>
          <div class="ak-toggle-row">
            <div>
              <strong>Sheet 2 "Rekap Gaji"</strong>
              <span>Rumus Gaji Pokok + OT + log jam pulang</span>
            </div>
            <label class="ak-switch">
              <input id="s-salary-sheet" type="checkbox" aria-label="Tambahkan Sheet 2 Rekap Gaji" ${settings.include_salary_sheet ? "checked" : ""} />
              <span class="ak-slider"></span>
            </label>
          </div>
        </section>

        <section class="ak-card">
          <div class="ak-card-head">
            <h2>Hari Libur Tambahan</h2>
            <p>Libur nasional 2025&ndash;2027 sudah otomatis terpasang</p>
          </div>
          <div class="ak-grid-2">
            <div class="ak-field">
              <label for="new-hol-date">Tanggal</label>
              <input id="new-hol-date" type="date" />
            </div>
            <div class="ak-field">
              <label for="new-hol-name">Keterangan</label>
              <input id="new-hol-name" type="text" placeholder="Cuti Bersama" />
            </div>
          </div>
          <button type="button" class="btn-ghost-pill full" id="btn-add-holiday">
            ${icons.plus}
            <span>Tambah Libur</span>
          </button>
          ${
            custom_holidays.length > 0
              ? `<div class="ak-hol-list">
                  ${custom_holidays
                    .map(
                      (h, idx) => `
                    <div class="ak-hol-row">
                      <div><strong>${escapeAttr(h.name)}</strong><span>${h.date}</span></div>
                      <button type="button" class="glass-circle-btn dark-subtle" aria-label="Hapus libur" data-del-holiday="${idx}">${icons.trash}</button>
                    </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </section>

        <button type="submit" class="btn-mint full">
          ${icons.check}
          <span>Simpan Pengaturan</span>
        </button>

        <div class="group-card">
          <button type="button" class="list-row" id="btn-logout-akun">
            <span class="row-ico">${icons.logout}</span>
            <span class="row-meta">
              <span class="row-title">Keluar Akun</span>
              <span class="row-sub">Kembali ke halaman Login / Ganti akun</span>
            </span>
            <span class="row-right"><span class="row-subval">${icons.chevronRight}</span></span>
          </button>
        </div>

        <button type="button" class="btn-danger-pill" id="btn-reset-seed">
          ${icons.trash}
          <span>Reset ke Data Awal</span>
        </button>
      </form>
    </div>
  `;
}
