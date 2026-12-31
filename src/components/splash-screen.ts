import wordmarkImg from "../assets/haeng-sung-wordmark.webp";

/**
 * Pure vector point-symmetric curved ribbons traced directly from the
 * official HAENG SUNG logo silhouette (viewBox 0 0 100 100, center 50,50).
 */
const RIBBON_TOP_D =
  "M 86 10 C 76 10 66 13.5 58 21.5 L 18 65.5 C 14.5 69.5 13 73.5 13 77 L 36 77 C 37 72 40 67.5 44.5 62.5 L 70 33.5 C 76 26.8 81.5 22.5 87 20.2 L 89 10.5 Z";

const RIBBON_TOP_SMOOTH =
  "M 87.5 11.5 C 77.5 11.2 66.5 11.2 61.5 11.6 C 56.5 12 50 17.5 44 24.5 L 11.5 60.5 C 9.5 62.8 10 65 13.5 65 L 33 65 C 36.2 65 37.8 63.4 39.8 60.8 C 41.8 58.2 44.8 54.4 48.5 50.2 L 66 30.8 C 72.5 23.6 79 18.2 86.5 15.2 C 90.2 13.7 91 11.6 87.5 11.5 Z";

// 180° point-symmetric pair matching exact HAENG SUNG S-slash geometry!
void RIBBON_TOP_D;

export interface SplashController {
  destroy(): void;
}

const SPLASH_DURATION_MS = 8150;

export function mountSplashScreen(onDone: () => void): SplashController {
  let finished = false;
  const overlay = document.createElement("div");
  overlay.className = "sp-overlay";
  overlay.setAttribute("role", "presentation");
  overlay.setAttribute("aria-label", "Splash screen Haeng Sung HSRI OT");

  overlay.innerHTML = `
    <div class="sp-stage">
      <svg class="sp-svg" viewBox="0 0 340 260" aria-hidden="true">
        <defs>
          <linearGradient id="hs-grad-hot" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#F6B9C5" />
            <stop offset="48%" stop-color="#E15482" />
            <stop offset="100%" stop-color="#C81658" />
          </linearGradient>
          <linearGradient id="hs-grad-soft" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#FCE7EC" />
            <stop offset="100%" stop-color="#F2B4C2" />
          </linearGradient>
          <linearGradient id="hs-grad-screen" x1="15%" y1="100%" x2="85%" y2="0%">
            <stop offset="0%" stop-color="#DF4273" />
            <stop offset="55%" stop-color="#F08AA5" />
            <stop offset="100%" stop-color="#FCE3E9" />
          </linearGradient>
        </defs>

        <!-- BEAT 1: 4 Staggered Brand Squares -->
        <g>
          <rect class="sp-sq sp-sq-1" x="98" y="114" width="26" height="26" rx="4" fill="#1B1C1E" />
          <rect class="sp-sq sp-sq-2" x="136" y="116" width="28" height="28" rx="4" fill="#F2A8B8" />
          <rect class="sp-sq sp-sq-3" x="176" y="114" width="28" height="28" rx="4" fill="#DF4D79" />
          <rect class="sp-sq sp-sq-4" x="216" y="116" width="24" height="24" rx="4" fill="#C91856" />
        </g>

        <!-- BEAT 2: Tilted Smartphone + Rp Speech Bubble -->
        <g class="sp-phone-group">
          <g transform="translate(152 130) rotate(-6)">
            <rect x="-26" y="-44" width="52" height="88" rx="9" fill="#FFFFFF" />
            <rect x="-21" y="-34" width="42" height="68" rx="5" fill="url(#hs-grad-screen)" />
            <rect class="sp-phone-stroke" x="-26" y="-44" width="52" height="88" rx="9" fill="none" stroke="#1B1C1E" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
            <line x1="-8" y1="38" x2="8" y2="38" stroke="#1B1C1E" stroke-width="2.6" stroke-linecap="round" />
          </g>
          <g class="sp-rp-bubble" transform="translate(198 112)">
            <path d="M 0 -30 A 30 30 0 1 1 -18 24 L -31 32 L -26 14 A 30 30 0 0 1 0 -30 Z" fill="url(#hs-grad-soft)" stroke="#1B1C1E" stroke-width="3.2" stroke-linejoin="round" />
            <text x="1" y="8" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="800" fill="#1B1C1E" letter-spacing="-0.04em">Rp</text>
          </g>
        </g>

        <!-- BEAT 3: Overtime Clock Hub + 8 Radiating Shift Nodes -->
        <g class="sp-clock-group">
          <g class="sp-clock-orbit">
            ${[0, 45, 90, 135, 180, 225, 270, 315]
              .map((deg) => {
                const rad = (deg * Math.PI) / 180;
                const x1 = 170 + Math.cos(rad) * 34;
                const y1 = 130 + Math.sin(rad) * 34;
                const x2 = 170 + Math.cos(rad) * 56;
                const y2 = 130 + Math.sin(rad) * 56;
                const cx = 170 + Math.cos(rad) * 62;
                const cy = 130 + Math.sin(rad) * 62;
                const fill = deg % 90 === 0 ? "#C91856" : "#DF4D79";
                return `
                  <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#1B1C1E" stroke-width="2.6" stroke-linecap="round" />
                  <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6" fill="${fill}" stroke="#1B1C1E" stroke-width="2.4" />
                `;
              })
              .join("")}
          </g>
          <circle cx="170" cy="130" r="32" fill="url(#hs-grad-soft)" stroke="#1B1C1E" stroke-width="3.2" />
          <line class="sp-clock-hand-hr" x1="170" y1="130" x2="170" y2="112" stroke="#1B1C1E" stroke-width="3.6" stroke-linecap="round" />
          <line class="sp-clock-hand-min" x1="170" y1="130" x2="170" y2="106" stroke="#C91856" stroke-width="3" stroke-linecap="round" />
          <circle cx="170" cy="130" r="4" fill="#1B1C1E" />
        </g>

        <!-- BEAT 4: Excel Report Window + Verified Check Shield -->
        <g class="sp-laptop-group">
          <rect x="118" y="92" width="104" height="68" rx="8" fill="url(#hs-grad-soft)" stroke="#1B1C1E" stroke-width="3.2" stroke-linejoin="round" />
          <line x1="104" y1="168" x2="236" y2="168" stroke="#1B1C1E" stroke-width="4" stroke-linecap="round" />
          <!-- Subtle spreadsheet grid accents -->
          <line x1="132" y1="118" x2="208" y2="118" stroke="#DF4D79" stroke-opacity="0.45" stroke-width="2" />
          <line x1="132" y1="134" x2="208" y2="134" stroke="#DF4D79" stroke-opacity="0.45" stroke-width="2" />
          <line x1="152" y1="106" x2="152" y2="148" stroke="#DF4D79" stroke-opacity="0.45" stroke-width="2" />
          <line x1="188" y1="106" x2="188" y2="148" stroke="#DF4D79" stroke-opacity="0.45" stroke-width="2" />

          <g class="sp-shield-drop">
            <path d="M 170 68 L 198 79 L 198 110 C 198 128 186 142 170 148 C 154 142 142 128 142 110 L 142 79 Z" fill="url(#hs-grad-hot)" stroke="#1B1C1E" stroke-width="3.2" stroke-linejoin="round" />
            <path class="sp-check-draw" d="M 157 109 L 166 118 L 184 98" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
          </g>
        </g>
      </svg>

      <!-- BEAT 5: Official HAENG SUNG Dual Curved Ribbon Mark + Wordmark Lockup -->
      <div class="sp-logo-lockup">
        <svg class="sp-mark-svg" viewBox="0 0 110 98" aria-hidden="true">
          <defs>
            <!-- Separate gradients so BOTH ribbons go soft blush bottom-left -> deep crimson top-right -->
            <linearGradient id="hs-logo-rib-top" x1="12%" y1="95%" x2="88%" y2="8%">
              <stop offset="0%" stop-color="#F6B5C3" />
              <stop offset="48%" stop-color="#E14E7E" />
              <stop offset="100%" stop-color="#C81658" />
            </linearGradient>
            <linearGradient id="hs-logo-rib-bot" x1="88%" y1="8%" x2="12%" y2="95%">
              <stop offset="0%" stop-color="#F6B5C3" />
              <stop offset="48%" stop-color="#E14E7E" />
              <stop offset="100%" stop-color="#C81658" />
            </linearGradient>
            <clipPath id="hs-rib-clip">
              <path d="${RIBBON_TOP_SMOOTH}" transform="translate(-4 -4)" />
              <path d="${RIBBON_TOP_SMOOTH}" transform="translate(113 102) rotate(180)" />
            </clipPath>
          </defs>
          <!-- Outer <g> holds static placement so CSS animation transforms never overwrite it -->
          <g transform="translate(-4 -4)">
            <path class="sp-ribbon-top" d="${RIBBON_TOP_SMOOTH}" fill="url(#hs-logo-rib-top)" />
          </g>
          <g transform="translate(113 102) rotate(180)">
            <path class="sp-ribbon-bot" d="${RIBBON_TOP_SMOOTH}" fill="url(#hs-logo-rib-bot)" />
          </g>
          <g clip-path="url(#hs-rib-clip)">
            <rect class="sp-shimmer" x="0" y="0" width="32" height="120" fill="rgba(255,255,255,0.65)" />
          </g>
        </svg>

        <div class="sp-wordmark-wrap">
          <img class="sp-wordmark-img" src="${wordmarkImg}" alt="HAENG SUNG" draggable="false" />
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", "#FFFFFF");

  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    // Mount onboarding/app underneath FIRST so cross-dissolve has zero blank gap
    onDone();
    requestAnimationFrame(() => {
      overlay.classList.add("is-exiting");
    });
    window.setTimeout(() => overlay.remove(), 960);
  };

  const timer = window.setTimeout(finish, SPLASH_DURATION_MS);
  overlay.addEventListener("click", finish);

  return {
    destroy() {
      finished = true;
      window.clearTimeout(timer);
      overlay.remove();
    },
  };
}
