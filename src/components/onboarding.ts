import art1 from "../assets/onboarding-1.webp";
import art2 from "../assets/onboarding-2.webp";
import art3 from "../assets/onboarding-3.webp";

export const ONBOARDING_STORAGE_KEY = "hsri_ot_onboarded_v1";

interface OnboardingSlide {
  titleLines: [string, string];
  bodyHtml: string;
  image: string;
  imageAlt: string;
  primaryLabel: string;
  helperTop: string;
  helperBold: string;
  helperAction: "skip" | "register";
}

const SLIDES: OnboardingSlide[] = [
  {
    titleLines: ["Malas Catat", "Lembur?"],
    bodyHtml:
      "Cukup isi <strong>jam pulang saja</strong> tiap hari, tanpa ribet rekap ulang menjelang tanggal 25.",
    image: art1,
    imageAlt: "Ilustrasi pekerja memikirkan jam pulang dan rekap lembur",
    primaryLabel: "Next",
    helperTop: "Sudah paham?",
    helperBold: "Lewati dulu",
    helperAction: "skip",
  },
  {
    titleLines: ["Hitung", "otomatis"],
    bodyHtml:
      "Dari <strong>jam pulang &amp; tarif lembur</strong>, gaji pokok hingga total rupiah langsung terhitung rapi.",
    image: art2,
    imageAlt: "Ilustrasi pekerja menyiram koin Rupiah besar",
    primaryLabel: "Next",
    helperTop: "Ingin cepat?",
    helperBold: "Lewati dulu",
    helperAction: "skip",
  },
  {
    titleLines: ["Excel", "siap kirim"],
    bodyHtml:
      "Format <strong>PT HSRI</strong> otomatis terupdate realtime, siap diunduh dan dibagikan kapan saja.",
    image: art3,
    imageAlt: "Ilustrasi pekerja membawa laporan Excel yang sudah selesai",
    primaryLabel: "Login",
    helperTop: "Belum punya akun?",
    helperBold: "Daftar baru",
    helperAction: "register",
  },
];

export function shouldShowOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== "1";
  } catch {
    return false;
  }
}

export function markOnboardingDone(): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
  } catch {
    // Abaikan jika penyimpanan browser dibatasi
  }
}

export interface OnboardingController {
  destroy(): void;
}

/**
 * Mounts the 3-screen swipeable onboarding overlay ONCE so transitions,
 * pointer dragging, cross-fading pastel mesh gradients, and staggered ink
 * reveals run at native 60fps without re-rendering DOM nodes.
 */
export function mountOnboarding(
  onComplete: (authMode: "login" | "register") => void,
  fromSplash = false
): OnboardingController {
  let index = 0;
  let dragging = false;
  let startX = 0;
  let lastX = 0;
  let lastT = 0;
  let velocity = 0;
  let deltaX = 0;
  let exited = false;

  const overlay = document.createElement("div");
  overlay.className = `ob-overlay${fromSplash ? " from-splash" : ""}`;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Pengenalan aplikasi HSRI OT");

  overlay.innerHTML = `
    <div class="ob-shell">
      <div class="ob-bg-layer bg-0 active" data-bg="0"></div>
      <div class="ob-bg-layer bg-1" data-bg="1"></div>
      <div class="ob-bg-layer bg-2" data-bg="2"></div>

      <div class="ob-progress" role="tablist" aria-label="Tahap pengenalan">
        ${SLIDES.map(
          (_, i) => `
          <button type="button" class="ob-seg-btn ${i === 0 ? "is-active" : ""}" data-seg="${i}" aria-label="Halaman ${i + 1} dari ${SLIDES.length}">
            <span class="ob-seg-track"><span class="ob-seg-fill"></span></span>
          </button>`
        ).join("")}
      </div>

      <div class="ob-viewport" id="ob-viewport">
        <div class="ob-track" id="ob-track">
          ${SLIDES.map(
            (s, i) => `
            <section class="ob-slide slide-${i} ${i === 0 ? "is-active" : ""}" data-slide="${i}">
              <h1 class="ob-title">${s.titleLines[0]}<br/>${s.titleLines[1]}</h1>
              <div class="ob-art-stage">
                <img class="ob-art-img" src="${s.image}" alt="${s.imageAlt}" draggable="false" />
              </div>
              <p class="ob-body">${s.bodyHtml}</p>
            </section>`
          ).join("")}
        </div>
      </div>

      <footer class="ob-footer">
        <button type="button" class="ob-primary-btn" id="ob-primary-btn">
          <span class="ob-btn-label" id="ob-btn-label">${SLIDES[0].primaryLabel}</span>
        </button>
        <button type="button" class="ob-side-link" id="ob-side-link">
          <span id="ob-helper-top">${SLIDES[0].helperTop}</span>
          <strong id="ob-helper-bold">${SLIDES[0].helperBold}</strong>
        </button>
      </footer>
    </div>
  `;

  document.body.appendChild(overlay);

  const track = overlay.querySelector<HTMLElement>("#ob-track")!;
  const viewport = overlay.querySelector<HTMLElement>("#ob-viewport")!;
  const primaryBtn = overlay.querySelector<HTMLButtonElement>("#ob-primary-btn")!;
  const btnLabel = overlay.querySelector<HTMLElement>("#ob-btn-label")!;
  const sideLink = overlay.querySelector<HTMLButtonElement>("#ob-side-link")!;
  const helperTop = overlay.querySelector<HTMLElement>("#ob-helper-top")!;
  const helperBold = overlay.querySelector<HTMLElement>("#ob-helper-bold")!;
  const bgLayers = Array.from(overlay.querySelectorAll<HTMLElement>("[data-bg]"));
  const segBtns = Array.from(overlay.querySelectorAll<HTMLButtonElement>("[data-seg]"));
  const slides = Array.from(overlay.querySelectorAll<HTMLElement>("[data-slide]"));

  function updateThemeColor() {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        "content",
        index === 0 ? "#F5E9CB" : index === 1 ? "#BCEAE8" : "#C6EDF6"
      );
    }
  }

  function goTo(next: number) {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, next));
    const changed = clamped !== index;
    index = clamped;

    track.classList.remove("is-dragging");
    track.style.transform = `translate3d(-${(index * 100) / SLIDES.length}%, 0, 0)`;

    bgLayers.forEach((bg, i) => {
      bg.style.opacity = "";
      bg.classList.toggle("active", i === index);
    });
    segBtns.forEach((btn, i) => {
      btn.classList.toggle("is-active", i === index);
      btn.classList.toggle("is-done", i < index);
    });
    slides.forEach((sl, i) => sl.classList.toggle("is-active", i === index));

    const slide = SLIDES[index];
    if (changed && btnLabel.textContent !== slide.primaryLabel) {
      btnLabel.classList.add("is-swap");
      window.setTimeout(() => {
        btnLabel.textContent = slide.primaryLabel;
        btnLabel.classList.remove("is-swap");
      }, 160);
    } else {
      btnLabel.textContent = slide.primaryLabel;
    }

    helperTop.textContent = slide.helperTop;
    helperBold.textContent = slide.helperBold;
    primaryBtn.setAttribute("aria-label", slide.primaryLabel);
    updateThemeColor();
  }

  function finish(targetMode: "login" | "register") {
    if (exited) return;
    exited = true;
    markOnboardingDone();
    onComplete(targetMode);
    requestAnimationFrame(() => {
      overlay.classList.add("is-exiting");
    });
    window.setTimeout(() => overlay.remove(), 480);
  }

  // Click handlers
  primaryBtn.addEventListener("click", () => {
    if (index < SLIDES.length - 1) {
      goTo(index + 1);
    } else {
      finish("login");
    }
  });

  sideLink.addEventListener("click", () => {
    const action = SLIDES[index].helperAction;
    if (action === "register") {
      finish("register");
    } else {
      finish("login");
    }
  });

  segBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      goTo(Number(btn.dataset.seg));
    });
  });

  // Smooth 1:1 pointer drag/swipe with live gradient blend & rubber-band edge resistance
  const onPointerDown = (ev: PointerEvent) => {
    if (exited || ev.button !== 0) return;
    dragging = true;
    startX = ev.clientX;
    lastX = ev.clientX;
    lastT = performance.now();
    velocity = 0;
    deltaX = 0;
    track.classList.add("is-dragging");
    viewport.classList.add("is-dragging");
    viewport.setPointerCapture(ev.pointerId);
  };

  const onPointerMove = (ev: PointerEvent) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    velocity = (ev.clientX - lastX) / dt; // px/ms
    lastX = ev.clientX;
    lastT = now;

    let dx = ev.clientX - startX;
    // Rubber-band edge resistance
    if ((index === 0 && dx > 0) || (index === SLIDES.length - 1 && dx < 0)) {
      dx *= 0.28;
    }
    deltaX = dx;

    const width = viewport.clientWidth || 390;
    const basePct = -(index * 100) / SLIDES.length;
    const shiftPct = (dx / width) * (100 / SLIDES.length);
    track.style.transform = `translate3d(${basePct + shiftPct}%, 0, 0)`;

    // Live background mesh cross-fade following finger position
    const progress = Math.max(-1, Math.min(1, -dx / width));
    bgLayers.forEach((bg, i) => {
      if (i === index) {
        bg.style.opacity = String(1 - Math.abs(progress) * 0.9);
      } else if (
        (progress > 0 && i === index + 1) ||
        (progress < 0 && i === index - 1)
      ) {
        bg.style.opacity = String(Math.abs(progress) * 0.9);
      } else {
        bg.style.opacity = "0";
      }
    });
  };

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    viewport.classList.remove("is-dragging");
    const width = viewport.clientWidth || 390;
    if (deltaX < -width * 0.18 || velocity < -0.45) {
      goTo(index + 1);
    } else if (deltaX > width * 0.18 || velocity > 0.45) {
      goTo(index - 1);
    } else {
      goTo(index);
    }
  };

  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);

  // Keyboard navigation (desktop preview convenience)
  const onKeyDown = (ev: KeyboardEvent) => {
    if (exited) return;
    if (ev.key === "ArrowRight") goTo(index + 1);
    else if (ev.key === "ArrowLeft") goTo(index - 1);
    else if (ev.key === "Enter") {
      if (index < SLIDES.length - 1) goTo(index + 1);
      else finish("login");
    }
  };
  window.addEventListener("keydown", onKeyDown);

  updateThemeColor();

  return {
    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      overlay.remove();
    },
  };
}
