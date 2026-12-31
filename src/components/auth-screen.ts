import {
  type AuthAccount,
  YAYASAN_PRESETS,
  loadAuthStore,
  normalizeDisplayName,
  registerAuthAccount,
  touchAccountLogin,
} from "../services/auth";
import { escapeAttr, escapeHtml } from "../utils/format";

export type AuthMode = "login" | "register";

export interface AuthScreenOptions {
  initialMode: AuthMode;
  fallbackProfile: { nama: string; sub: string };
  fromTransition?: boolean;
  onAuthenticated: (account: AuthAccount, isNewRegistration: boolean) => void | Promise<void>;
  onOpenOnboarding?: () => void;
}

export interface AuthController {
  destroy(): void;
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "HS"
  );
}

const CHECK_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

/**
 * Mounts the editorial Login / Register overlay matching the exact Onboarding
 * visual language (Fraunces Variable serif, pastel mesh gradient, zero strokes,
 * smooth 60fps horizontal pane slide).
 */
export function mountAuthScreen(opts: AuthScreenOptions): AuthController {
  const initialStore = loadAuthStore(opts.fallbackProfile);
  let accounts: AuthAccount[] = initialStore.accounts;
  let mode: AuthMode =
    opts.initialMode === "login" && accounts.length === 0 ? "register" : opts.initialMode;

  let selectedAccountId: string | null =
    initialStore.lastAccountId ?? accounts[0]?.id ?? null;
  let selectedYayasan: string = YAYASAN_PRESETS[0];
  let loginNameDraft =
    accounts.find((a) => a.id === selectedAccountId)?.nama ?? "";
  let registerNameDraft = "";
  let loginError = "";
  let registerError = "";
  let exited = false;
  let submitting = false;

  const overlay = document.createElement("div");
  overlay.className = `auth-overlay${opts.fromTransition ? " from-transition" : ""}`;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Autentikasi HSRI OT");

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null;

  overlay.innerHTML = `
    <div class="auth-shell">
      <div class="auth-bg-layer bg-login ${mode === "login" ? "active" : ""}" data-auth-bg="login"></div>
      <div class="auth-bg-layer bg-register ${mode === "register" ? "active" : ""}" data-auth-bg="register"></div>

      <header class="auth-top">
        <div class="auth-progress" role="tablist" aria-label="Pilih mode autentikasi">
          <button type="button" class="auth-seg-btn ${mode === "login" ? "is-active" : "is-done"}" data-auth-mode="login" role="tab" aria-selected="${mode === "login"}" aria-label="Masuk">
            <span class="auth-seg-track"><span class="auth-seg-fill"></span></span>
          </button>
          <button type="button" class="auth-seg-btn ${mode === "register" ? "is-active" : ""}" data-auth-mode="register" role="tab" aria-selected="${mode === "register"}" aria-label="Daftar baru">
            <span class="auth-seg-track"><span class="auth-seg-fill"></span></span>
          </button>
        </div>

        <div class="auth-top-meta">
          <span class="auth-brand-tag">HAENG SUNG &bull; HSRI OT</span>
          ${
            opts.onOpenOnboarding
              ? `<button type="button" class="auth-info-link" id="auth-open-onboarding">Lihat pengenalan</button>`
              : ""
          }
        </div>
      </header>

      <div class="auth-viewport">
        <div class="auth-track ${mode === "register" ? "is-register" : ""}" id="auth-track">
          <!-- PANE 0: LOGIN -->
          <section class="auth-pane auth-pane-login ${mode === "login" ? "is-active" : ""}" aria-label="Halaman Masuk">
            <div class="auth-pane-inner">
              <div class="auth-copy">
                <h1 class="auth-title">Selamat<br/>datang</h1>
                <p class="auth-body">Pilih atau masukkan <strong>nama kamu</strong> untuk membuka rekap lembur &amp; Excel PT HSRI.</p>
              </div>

              <div class="auth-form-block">
                <div class="auth-field">
                  <label class="auth-label" for="auth-login-name">Nama Karyawan</label>
                  <input
                    id="auth-login-name"
                    class="auth-input"
                    type="text"
                    autocomplete="name"
                    placeholder="Contoh: Nama Karyawan"
                    value="${escapeAttr(loginNameDraft)}"
                  />
                </div>

                ${
                  accounts.length > 0
                    ? `
                  <div class="auth-field">
                    <span class="auth-label">Akun Tersimpan</span>
                    <div class="auth-account-list" id="auth-account-list">
                      ${accounts
                        .map((acc) => {
                          const isSel = acc.id === selectedAccount?.id;
                          return `
                          <button type="button" class="auth-account-card ${isSel ? "is-selected" : ""}" data-select-account="${escapeAttr(acc.id)}" aria-pressed="${isSel}">
                            <span class="auth-avatar">${escapeHtml(getInitials(acc.nama))}</span>
                            <span class="auth-acc-text">
                              <strong>${escapeHtml(acc.nama)}</strong>
                              <small>${escapeHtml(acc.yayasan)}${acc.kontrak && acc.kontrak.toUpperCase() !== acc.yayasan.toUpperCase() ? ` &bull; ${escapeHtml(acc.kontrak)}` : ""}</small>
                            </span>
                            <span class="auth-check" aria-hidden="true">${CHECK_ICON}</span>
                          </button>`;
                        })
                        .join("")}
                    </div>
                  </div>`
                    : `<p class="auth-empty-note">Belum ada akun tersimpan. Silakan buat akun dulu di halaman Daftar.</p>`
                }

                <p class="auth-error" id="auth-login-error" role="alert" hidden></p>
              </div>

              <p class="auth-footnote">Setiap membuka aplikasi, kamu diminta masuk kembali agar data tetap pribadi &amp; rapi.</p>
            </div>
          </section>

          <!-- PANE 1: REGISTER -->
          <section class="auth-pane auth-pane-register ${mode === "register" ? "is-active" : ""}" aria-label="Halaman Daftar">
            <div class="auth-pane-inner">
              <div class="auth-copy">
                <h1 class="auth-title">Buat<br/>akun baru</h1>
                <p class="auth-body">Cukup isi <strong>nama &amp; yayasan/kontrak</strong> &mdash; tanpa password, langsung siap catat lembur.</p>
              </div>

              <div class="auth-form-block auth-form-spacious">
                <div class="auth-field">
                  <label class="auth-label" for="auth-reg-name">Nama Lengkap</label>
                  <input
                    id="auth-reg-name"
                    class="auth-input"
                    type="text"
                    autocomplete="name"
                    placeholder="Contoh: Nama Karyawan"
                    value="${escapeAttr(registerNameDraft)}"
                  />
                </div>

                <div class="auth-field">
                  <span class="auth-label">Yayasan / Status</span>
                  <div class="auth-chip-grid auth-chip-grid-2" role="group" aria-label="Pilih nama yayasan atau kontrak">
                    ${YAYASAN_PRESETS.map(
                      (y) => `
                      <button type="button" class="auth-chip auth-chip-lg ${selectedYayasan === y ? "is-selected" : ""}" data-yayasan="${escapeAttr(y)}" aria-pressed="${selectedYayasan === y}">
                        ${escapeHtml(y)}
                      </button>`
                    ).join("")}
                  </div>
                </div>

                <p class="auth-error" id="auth-reg-error" role="alert" hidden></p>
              </div>
            </div>
          </section>
        </div>
      </div>

      <footer class="auth-footer">
        <button type="button" class="auth-primary-btn" id="auth-primary-btn">
          <span class="auth-btn-label" id="auth-btn-label">${mode === "login" ? "Masuk" : "Daftar & Masuk"}</span>
        </button>
        <button type="button" class="auth-side-link" id="auth-switch-link">
          <span id="auth-helper-top">${mode === "login" ? "Belum punya akun?" : "Sudah punya akun?"}</span>
          <strong id="auth-helper-bold">${mode === "login" ? "Daftar baru" : "Masuk saja"}</strong>
        </button>
      </footer>
    </div>
  `;

  document.body.appendChild(overlay);

  const track = overlay.querySelector<HTMLElement>("#auth-track")!;
  const bgLogin = overlay.querySelector<HTMLElement>('[data-auth-bg="login"]')!;
  const bgRegister = overlay.querySelector<HTMLElement>('[data-auth-bg="register"]')!;
  const segBtns = Array.from(overlay.querySelectorAll<HTMLButtonElement>("[data-auth-mode]"));
  const paneLogin = overlay.querySelector<HTMLElement>(".auth-pane-login")!;
  const paneRegister = overlay.querySelector<HTMLElement>(".auth-pane-register")!;
  const primaryBtn = overlay.querySelector<HTMLButtonElement>("#auth-primary-btn")!;
  const btnLabel = overlay.querySelector<HTMLElement>("#auth-btn-label")!;
  const switchLink = overlay.querySelector<HTMLButtonElement>("#auth-switch-link")!;
  const helperTop = overlay.querySelector<HTMLElement>("#auth-helper-top")!;
  const helperBold = overlay.querySelector<HTMLElement>("#auth-helper-bold")!;
  const loginInput = overlay.querySelector<HTMLInputElement>("#auth-login-name")!;
  const regInput = overlay.querySelector<HTMLInputElement>("#auth-reg-name")!;
  const loginErrorEl = overlay.querySelector<HTMLElement>("#auth-login-error")!;
  const regErrorEl = overlay.querySelector<HTMLElement>("#auth-reg-error")!;
  const onboardingBtn = overlay.querySelector<HTMLButtonElement>("#auth-open-onboarding");

  function updateThemeColor() {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", mode === "login" ? "#F5E9CB" : "#BCEAE8");
    }
  }

  function setError(target: AuthMode, msg: string) {
    if (target === "login") {
      loginError = msg;
      loginErrorEl.textContent = msg;
      loginErrorEl.hidden = !msg;
    } else {
      registerError = msg;
      regErrorEl.textContent = msg;
      regErrorEl.hidden = !msg;
    }
  }

  function syncModeUI(next: AuthMode) {
    const changed = next !== mode;
    mode = next;
    setError("login", "");
    setError("register", "");

    track.classList.toggle("is-register", mode === "register");
    bgLogin.classList.toggle("active", mode === "login");
    bgRegister.classList.toggle("active", mode === "register");
    paneLogin.classList.toggle("is-active", mode === "login");
    paneRegister.classList.toggle("is-active", mode === "register");

    segBtns.forEach((btn) => {
      const m = btn.dataset.authMode as AuthMode;
      const isAct = m === mode;
      btn.classList.toggle("is-active", isAct);
      btn.classList.toggle("is-done", mode === "register" && m === "login");
      btn.setAttribute("aria-selected", String(isAct));
    });

    const targetLabel = mode === "login" ? "Masuk" : "Daftar & Masuk";
    if (changed) {
      btnLabel.classList.add("is-swap");
      window.setTimeout(() => {
        btnLabel.textContent = targetLabel;
        btnLabel.classList.remove("is-swap");
      }, 150);
      if (mode === "register" && !registerNameDraft && loginNameDraft) {
        const normDraft = normalizeDisplayName(loginNameDraft);
        const alreadySaved = accounts.some((a) => a.nama === normDraft);
        if (!alreadySaved) {
          registerNameDraft = loginNameDraft;
          regInput.value = loginNameDraft;
        }
      }
    } else {
      btnLabel.textContent = targetLabel;
    }

    helperTop.textContent =
      mode === "login" ? "Belum punya akun?" : "Sudah punya akun?";
    helperBold.textContent = mode === "login" ? "Daftar baru" : "Masuk saja";
    primaryBtn.setAttribute("aria-label", targetLabel);
    updateThemeColor();
  }

  function updateAccountCards() {
    overlay.querySelectorAll<HTMLButtonElement>("[data-select-account]").forEach((btn) => {
      const active = btn.dataset.selectAccount === selectedAccountId;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function updateYayasanChips() {
    overlay.querySelectorAll<HTMLButtonElement>("[data-yayasan]").forEach((btn) => {
      const active = btn.dataset.yayasan === selectedYayasan;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  async function completeAuth(account: AuthAccount, isNewRegistration: boolean) {
    if (exited || submitting) return;
    submitting = true;
    primaryBtn.disabled = true;
    try {
      await opts.onAuthenticated(account, isNewRegistration);
      exited = true;
      overlay.classList.add("is-exiting");
      window.setTimeout(() => overlay.remove(), 480);
    } catch (err) {
      submitting = false;
      primaryBtn.disabled = false;
      setError(mode, String(err));
    }
  }

  function handleSubmit() {
    if (exited || submitting) return;
    if (mode === "login") {
      const typed = normalizeDisplayName(loginInput.value);
      let matched: AuthAccount | undefined;

      if (typed) {
        matched =
          accounts.find((a) => a.id === selectedAccountId && a.nama === typed) ??
          accounts.find((a) => a.nama === typed);
      } else if (selectedAccountId) {
        matched = accounts.find((a) => a.id === selectedAccountId);
      }

      if (!matched) {
        if (!typed) {
          setError("login", "Masukkan nama karyawan atau pilih akun tersimpan.");
        } else {
          registerNameDraft = typed;
          setError(
            "login",
            `Nama "${typed}" belum terdaftar. Ketuk "Daftar baru" untuk membuat akun.`
          );
        }
        return;
      }

      setError("login", "");
      const updated = touchAccountLogin(matched.id) ?? matched;
      void completeAuth(updated, false);
      return;
    }

    // REGISTER
    const nama = normalizeDisplayName(regInput.value);
    if (nama.length < 2) {
      setError("register", "Nama lengkap minimal 2 huruf.");
      regInput.focus();
      return;
    }

    const yayasan = selectedYayasan;

    setError("register", "");
    const account = registerAuthAccount({
      nama,
      yayasan,
      kontrak: "",
    });
    accounts = loadAuthStore().accounts;
    void completeAuth(account, true);
  }

  // Event bindings
  segBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      syncModeUI(btn.dataset.authMode as AuthMode);
    });
  });

  switchLink.addEventListener("click", () => {
    syncModeUI(mode === "login" ? "register" : "login");
  });

  primaryBtn.addEventListener("click", handleSubmit);

  loginInput.addEventListener("input", () => {
    loginNameDraft = loginInput.value;
    if (loginError) setError("login", "");
    const norm = normalizeDisplayName(loginInput.value);
    const match = accounts.find((a) => a.nama === norm);
    selectedAccountId = match?.id ?? null;
    updateAccountCards();
  });

  regInput.addEventListener("input", () => {
    registerNameDraft = regInput.value;
    if (registerError) setError("register", "");
  });

  overlay.querySelectorAll<HTMLButtonElement>("[data-select-account]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.selectAccount!;
      const acc = accounts.find((a) => a.id === id);
      if (!acc) return;
      selectedAccountId = acc.id;
      loginNameDraft = acc.nama;
      loginInput.value = acc.nama;
      setError("login", "");
      updateAccountCards();
    });
  });

  overlay.querySelectorAll<HTMLButtonElement>("[data-yayasan]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedYayasan = btn.dataset.yayasan!;
      setError("register", "");
      updateYayasanChips();
    });
  });

  onboardingBtn?.addEventListener("click", () => {
    if (exited || !opts.onOpenOnboarding) return;
    exited = true;
    overlay.classList.add("is-exiting");
    opts.onOpenOnboarding();
    window.setTimeout(() => overlay.remove(), 460);
  });

  const onKeyDown = (ev: KeyboardEvent) => {
    if (exited) return;
    if (ev.key === "Enter") {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "button" && document.activeElement !== primaryBtn) return;
      ev.preventDefault();
      handleSubmit();
    }
  };
  window.addEventListener("keydown", onKeyDown);

  updateThemeColor();

  return {
    destroy() {
      exited = true;
      window.removeEventListener("keydown", onKeyDown);
      overlay.remove();
    },
  };
}
