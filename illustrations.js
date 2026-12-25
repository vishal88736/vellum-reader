/* ==========================================================================
   Bespoke Editorial Risograph SVGs, Journal Badges & UI Icons
   ========================================================================== */

(function () {
  // Grain filter definition injected once into hidden SVG defs if desired
  const GRAIN_FILTER = `
    <filter id="risoGrain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.92" numOctaves="2" stitchTiles="stitch" result="noise"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.07  0 0 0 0 0.05  0 0 0 0.09 0" in="noise" result="tint"/>
      <feBlend mode="multiply" in="SourceGraphic" in2="tint"/>
    </filter>`;

  const ICONS = {
    search: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
    profile: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="9.5" r="3.1"/><path d="M6.6 18.8c1.1-2.5 3.1-3.8 5.4-3.8s4.3 1.3 5.4 3.8"/></svg>`,
    chevronRight: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>`,
    chevronLeft: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg>`,
    chevronDown: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    arrowRight: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`,
    plus: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    more: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>`,
    sliders: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"><path d="M4 7h10M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 12h4M12 12h8"/><circle cx="10" cy="12" r="2"/><path d="M4 17h12M20 17h0"/><circle cx="18" cy="17" r="2"/></svg>`,
    bell: `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v3.7l-1.6 2.5A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .8-1.8L18 12.7V9a6 6 0 0 0-6-6Zm-2.2 15.5a2.3 2.3 0 0 0 4.4 0H9.8Z"/></svg>`,
    bookmark: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4.5h11a1 1 0 0 1 1 1v14.8l-6.5-4.3-6.5 4.3V5.5a1 1 0 0 1 1-1Z"/></svg>`,
    bookmarkFilled: `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 4a1.5 1.5 0 0 0-1.5 1.5v15a.5.5 0 0 0 .78.41L12 16.75l6.22 4.16a.5.5 0 0 0 .78-.41v-15A1.5 1.5 0 0 0 17.5 4h-11Z"/></svg>`,
    check: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.7 4.7L19 7.8"/></svg>`,
    comment: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 17 17h-5.8l-4 3.2V17H7a2.5 2.5 0 0 1-2.5-2.5v-8Z"/><path d="M8.5 9h7M8.5 12.5h4.5"/></svg>`,
    toc: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M5 11.2h10.5M5 15.4h14M5 19.6h8.5"/></svg>`,
    quotesOutline: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"><path d="M9.8 11.2c0-2.6 1-4.6 3-5.8l-.8-1.4C9.2 5.4 7.8 7.8 7.8 11.2v4.3h4v-4.3H9.8Zm7.2 0c0-2.6 1-4.6 3-5.8l-.8-1.4C16.4 5.4 15 7.8 15 11.2v4.3h4v-4.3h-2Z" transform="translate(-1.6 1.8)"/></svg>`,
    bookOpen: `<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><path d="M3.2 6.3a1 1 0 0 1 1-.9c2.5-.1 5.1.5 7 1.8v11.6c-1.9-1.1-4.4-1.7-7-1.6a1 1 0 0 1-1-1V6.3Zm17.6 0a1 1 0 0 0-1-.9c-2.5-.1-5.1.5-7 1.8v11.6c1.9-1.1 4.4-1.7 7-1.6a1 1 0 0 0 1-1V6.3Z"/></svg>`,
    library: `<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><rect x="3.5" y="6.5" width="3.2" height="12.5" rx=".8"/><rect x="7.8" y="4.2" width="3.2" height="14.8" rx=".8"/><rect x="12.1" y="7.5" width="2.8" height="11.5" rx=".8"/><path d="M16.1 5.3a.8.8 0 0 1 1-.6l1.8.5a.8.8 0 0 1 .6 1l-2.6 12.1a.8.8 0 0 1-1 .6l-1.8-.5a.8.8 0 0 1-.6-1l2.6-12.1Z" transform="rotate(-11 17 12)"/></svg>`,
    calendar: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 9.5h16" stroke-width="2"/><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5V9.5H4V5.5Z" fill="currentColor" stroke="none"/><circle cx="8.5" cy="13.2" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="13.2" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="13.2" r="1" fill="currentColor" stroke="none"/><circle cx="8.5" cy="16.6" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="16.6" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="16.6" r="1" fill="currentColor" stroke="none"/></svg>`,
    quotes: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M9.6 11.4c0-2.1 1-3.6 2.8-4.7l-1.2-1.8C8.3 6.5 6.8 8.9 6.8 12c0 2.9 1.6 4.8 3.9 4.8 1.9 0 3.3-1.3 3.3-3.1 0-1.6-1.2-2.8-2.8-2.8-.6 0-1.2.2-1.6.5Zm7.6 0c0-2.1 1-3.6 2.8-4.7l-1.2-1.8c-2.9 1.6-4.4 4-4.4 7.1 0 2.9 1.6 4.8 3.9 4.8 1.9 0 3.3-1.3 3.3-3.1 0-1.6-1.2-2.8-2.8-2.8-.6 0-1.2.2-1.6.5Z" transform="translate(-2 1.2)"/></svg>`,
    lockOpen: `<svg width="14" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.3-2.2"/></svg>`,
  };

  /* Helper to draw double-ring circular journal badges */
  function badgeCircle({ bg, ring = "rgba(255,255,255,0.45)", text, fontSize = 15, italic = true, stack = null, textColor = "#fff" }) {
    const label = stack
      ? `<text x="36" y="${stack.y1}" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="${italic ? "italic" : "normal"}" font-weight="600" font-size="${fontSize}" fill="${textColor}">${stack.l1}</text>
         <text x="36" y="${stack.y2}" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="${italic ? "italic" : "normal"}" font-weight="600" font-size="${stack.size2 || fontSize}" fill="${textColor}">${stack.l2}</text>`
      : `<text x="36" y="41.5" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="${italic ? "italic" : "normal"}" font-weight="600" font-size="${fontSize}" fill="${textColor}">${text}</text>`;
    return `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="36" cy="36" r="35" fill="${bg}"/>
      <circle cx="36" cy="36" r="30.5" fill="none" stroke="${ring}" stroke-width="1.2"/>
      ${label}
    </svg>`;
  }

  /* Morning Report Sunrise-over-Open-Book Emblem */
  const MORNING_EMBLEM = `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="mrSun" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8b24c"/>
        <stop offset="100%" stop-color="#df6433"/>
      </linearGradient>
    </defs>
    <!-- Sunbeams -->
    <g stroke-linecap="round">
      <line x1="70" y1="14" x2="70" y2="33" stroke="#e4723c" stroke-width="3.4"/>
      <line x1="56" y1="18" x2="62" y2="35" stroke="#ee9a47" stroke-width="2.4"/>
      <line x1="84" y1="18" x2="78" y2="35" stroke="#ee9a47" stroke-width="2.4"/>
      <line x1="42" y1="26" x2="53" y2="39" stroke="#e4723c" stroke-width="3.2"/>
      <line x1="98" y1="26" x2="87" y2="39" stroke="#e4723c" stroke-width="3.2"/>
      <line x1="30" y1="38" x2="46" y2="46" stroke="#f0a84f" stroke-width="2.3"/>
      <line x1="110" y1="38" x2="94" y2="46" stroke="#f0a84f" stroke-width="2.3"/>
      <line x1="22" y1="53" x2="41" y2="56" stroke="#e4723c" stroke-width="3"/>
      <line x1="118" y1="53" x2="99" y2="56" stroke="#e4723c" stroke-width="3"/>
    </g>
    <!-- Sun dome -->
    <path d="M46 61 A24 24 0 0 1 94 61 Z" fill="url(#mrSun)"/>
    <path d="M51 61 A19 19 0 0 1 89 61 Z" fill="none" stroke="#fff3d0" stroke-width="1" opacity="0.45"/>
    <!-- Open book base -->
    <path d="M22 60 C39 60 56 64 70 74 C84 64 101 60 118 60 L122 83 C103 82 84 85 70 95 C56 85 37 82 18 83 Z" fill="#174c3e"/>
    <path d="M27 56 C42 56 57 60 70 70 L70 81 C56 72 41 69 24 69 Z" fill="#fdfaf0" stroke="#174c3e" stroke-width="1.2"/>
    <path d="M113 56 C98 56 83 60 70 70 L70 81 C84 72 99 69 116 69 Z" fill="#f7f2e4" stroke="#174c3e" stroke-width="1.2"/>
    <path d="M29 61 C42 61 55 64 66 72" fill="none" stroke="#d5cfc0" stroke-width="1.2"/>
    <path d="M111 61 C98 61 85 64 74 72" fill="none" stroke="#d5cfc0" stroke-width="1.2"/>
    <path d="M29 65 C41 65 54 68 65 76" fill="none" stroke="#d5cfc0" stroke-width="1.2"/>
    <path d="M111 65 C99 65 86 68 75 76" fill="none" stroke="#d5cfc0" stroke-width="1.2"/>
  </svg>`;

  const JOURNAL_BADGES = {
    daily: `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="36" cy="36" r="35" fill="#f6e5aa"/>
      <circle cx="36" cy="36" r="31" fill="none" stroke="#e3c05c" stroke-width="1.3"/>
      <g stroke-linecap="round">
        <line x1="36" y1="15" x2="36" y2="22" stroke="#df6c36" stroke-width="2"/>
        <line x1="27" y1="17" x2="30" y2="23" stroke="#e99842" stroke-width="1.5"/>
        <line x1="45" y1="17" x2="42" y2="23" stroke="#e99842" stroke-width="1.5"/>
        <line x1="20" y1="23" x2="25" y2="27" stroke="#df6c36" stroke-width="1.8"/>
        <line x1="52" y1="23" x2="47" y2="27" stroke="#df6c36" stroke-width="1.8"/>
        <line x1="16" y1="31" x2="22" y2="32" stroke="#e99842" stroke-width="1.5"/>
        <line x1="56" y1="31" x2="50" y2="32" stroke="#e99842" stroke-width="1.5"/>
      </g>
      <path d="M25 34 A11 11 0 0 1 47 34 Z" fill="#e57a37"/>
      <path d="M16 34 C23 34 30 36 36 40 C42 36 49 34 56 34 L57 42 C49 42 42 44 36 47 C30 44 23 42 15 42 Z" fill="#174c3e"/>
      <path d="M18 32 C24 32 30 34 36 38 L36 43 C30 39 24 38 17 38 Z" fill="#fdfaf0"/>
      <path d="M54 32 C48 32 42 34 36 38 L36 43 C42 39 48 38 55 38 Z" fill="#f5efd9"/>
      <text x="36" y="56.5" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="italic" font-weight="600" font-size="13.5" fill="#1b4336">Daily</text>
    </svg>`,
    cardio: `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="36" cy="36" r="35" fill="#f4bfa0"/>
      <circle cx="36" cy="36" r="31" fill="none" stroke="#e19471" stroke-width="1.4"/>
      <rect x="24" y="19" width="24" height="21" rx="2.5" fill="none" stroke="#314e44" stroke-width="2"/>
      <path d="M31.5 28.5c0-1.9 2.4-2.5 3.3-.8.9-1.7 3.3-1.1 3.3.8 0 2.1-3.3 4.1-3.3 4.1s-3.3-2-3.3-4.1Z" fill="#314e44" transform="translate(-4.4 -3.2) scale(0.86)"/>
      <line x1="37" y1="26" x2="43.5" y2="26" stroke="#314e44" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="28.5" y1="33.5" x2="43.5" y2="33.5" stroke="#314e44" stroke-width="1.8" stroke-linecap="round"/>
      <text x="36" y="56" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-weight="500" font-size="12.5" fill="#233730">Cardio</text>
    </svg>`,
    cardioOnly: `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="40" cy="40" r="38" fill="#f6be9c"/>
      <circle cx="40" cy="40" r="33.5" fill="none" stroke="#e19471" stroke-width="1.6"/>
      <rect x="27" y="29" width="26" height="22" rx="2.5" fill="none" stroke="#354f45" stroke-width="2.1"/>
      <path d="M34.5 36.2c0-1.8 2.2-2.4 3-.8.8-1.6 3-1 3 .8 0 2-3 3.7-3 3.7s-3-1.7-3-3.7Z" fill="#354f45" transform="translate(-1.5 -0.8) scale(0.95)"/>
      <line x1="41.5" y1="36.2" x2="48" y2="36.2" stroke="#354f45" stroke-width="1.9" stroke-linecap="round"/>
      <line x1="32" y1="44.2" x2="48" y2="44.2" stroke="#354f45" stroke-width="1.9" stroke-linecap="round"/>
    </svg>`,
    ehj: badgeCircle({ bg: "#27417e", text: "EHJ", fontSize: 18 }),
    ha: badgeCircle({ bg: "#195a4f", text: "HA", fontSize: 19 }),
    jamahf: badgeCircle({ bg: "#244938", fontSize: 15, stack: { l1: "JAMA", l2: "HF", y1: 33, y2: 49, size2: 15 } }),
    nejmai: badgeCircle({ bg: "#3a2350", text: "AI", fontSize: 19 }),
    ejpc: badgeCircle({ bg: "#175a4c", text: "EJPC", fontSize: 15 }),
    ajpc: badgeCircle({ bg: "#ae4f2b", text: "AJPC", fontSize: 15 }),
    jamacardiol: badgeCircle({ bg: "#332a5c", fontSize: 12.5, stack: { l1: "JAMA", l2: "Cardiol.", y1: 32, y2: 46, size2: 11.5 } }),
    circ: badgeCircle({ bg: "#822f2c", text: "Circ.", fontSize: 15.5 }),
    jacc: badgeCircle({ bg: "#2e4e40", text: "JACC", fontSize: 14.5 }),
    annals: badgeCircle({ bg: "#1b6359", text: "Annals", fontSize: 13 }),
    bmj: badgeCircle({ bg: "#3e2754", text: "BMJ", fontSize: 15.5 }),
    lancet: badgeCircle({ bg: "#9e2a2f", text: "Lancet", fontSize: 13 }),
    jamaopen: badgeCircle({ bg: "#1d4587", fontSize: 12.5, stack: { l1: "JAMA", l2: "Open", y1: 33, y2: 47, size2: 12.5 } }),
    nature: badgeCircle({ bg: "#6d3420", text: "Nature", fontSize: 12.5 }),
  };

  /* Richly layered risograph/gouache editorial artwork SVGs */
  const ARTWORKS = {
    /* Screen 1 Hero & Screen 4 Reader — Concentric Peptide Cells */
    peptides: `<svg viewBox="0 0 240 280" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="240" height="280" fill="#23576d"/>
      <g filter="url(#risoGrain)">
        <!-- Big cream/coral cell upper right -->
        <circle cx="152" cy="72" r="46" fill="#f7f2e3"/>
        <circle cx="152" cy="72" r="32" fill="#e16a52"/>
        <circle cx="152" cy="72" r="19" fill="#f3c95b"/>
        <circle cx="152" cy="72" r="8" fill="#fdfaf0"/>
        <!-- Corner teal cell top left -->
        <circle cx="28" cy="18" r="40" fill="#e96f55"/>
        <circle cx="28" cy="18" r="24" fill="#f9f3e2"/>
        <circle cx="28" cy="18" r="11" fill="#1b3250"/>
        <!-- Large bottom-right coral/aqua bubble -->
        <circle cx="212" cy="176" r="44" fill="#70c0ba"/>
        <circle cx="212" cy="176" r="31" fill="#e46b53"/>
        <circle cx="212" cy="176" r="17" fill="#f8f2e4"/>
        <circle cx="212" cy="176" r="8" fill="#1f4c61"/>
        <!-- Bottom left navy cell -->
        <circle cx="42" cy="240" r="36" fill="#162d49"/>
        <circle cx="42" cy="240" r="22" fill="#68bbb7"/>
        <circle cx="42" cy="240" r="11" fill="#f7cb5e"/>
        <!-- Mid-left bright orange cell -->
        <circle cx="64" cy="112" r="23" fill="#e36d4e"/>
        <circle cx="64" cy="112" r="14" fill="#f5cb5b"/>
        <circle cx="64" cy="112" r="6" fill="#faf4e6"/>
        <!-- Aqua small cells -->
        <circle cx="116" cy="178" r="25" fill="#71c3bc"/>
        <circle cx="116" cy="178" r="15" fill="#1b3352"/>
        <circle cx="116" cy="178" r="6.5" fill="#f8f2e1"/>
        <circle cx="136" cy="252" r="27" fill="#1a3450"/>
        <circle cx="136" cy="252" r="16" fill="#71c3bc"/>
        <circle cx="136" cy="252" r="7" fill="#f3c95b"/>
        <circle cx="18" cy="162" r="20" fill="#f4ecd8"/>
        <circle cx="18" cy="162" r="11" fill="#e16a52"/>
        <circle cx="18" cy="162" r="4.5" fill="#162d49"/>
        <!-- Tiny bubble cluster -->
        <circle cx="218" cy="40" r="17" fill="#6cc0ba"/>
        <circle cx="218" cy="40" r="9" fill="#1a3450"/>
        <circle cx="88" cy="22" r="12" fill="#f6f1e2"/>
        <circle cx="88" cy="22" r="6" fill="#e36c51"/>
        <circle cx="195" cy="112" r="11" fill="#f5cb5b"/>
        <circle cx="195" cy="112" r="5" fill="#fffaf0"/>
        <!-- Risograph speckles -->
        <g fill="#f6f2e4" opacity="0.72">
          <circle cx="106" cy="42" r="2.1"/><circle cx="38" cy="78" r="1.8"/><circle cx="122" cy="128" r="2.4"/>
          <circle cx="94" cy="146" r="1.6"/><circle cx="164" cy="154" r="2.2"/><circle cx="52" cy="186" r="2.5"/>
          <circle cx="86" cy="212" r="1.7"/><circle cx="176" cy="222" r="2.1"/><circle cx="212" cy="246" r="1.9"/>
          <circle cx="152" cy="198" r="1.4"/><circle cx="26" cy="124" r="1.5"/><circle cx="204" cy="82" r="1.9"/>
          <circle cx="110" cy="96" r="1.4"/><circle cx="72" cy="158" r="1.2"/><circle cx="168" cy="18" r="2.0"/>
          <circle cx="15" cy="92" r="1.6"/><circle cx="228" cy="122" r="1.7"/><circle cx="96" cy="264" r="2.2"/>
        </g>
        <g fill="#8fd2cc" opacity="0.5">
          <circle cx="128" cy="14" r="3"/><circle cx="62" cy="64" r="2.5"/><circle cx="184" cy="136" r="3"/>
          <circle cx="22" cy="202" r="2.4"/><circle cx="162" cy="266" r="2.8"/><circle cx="98" cy="124" r="2"/>
        </g>
      </g>
    </svg>`,

    /* Screen 1, 2, 3 — Anatomical Heart on Periwinkle Blue */
    heart: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#8ea7da"/>
      <g filter="url(#risoGrain)">
        <circle cx="62" cy="60" r="46" fill="#ebeef5" stroke="#536da6" stroke-width="1.2"/>
        <circle cx="62" cy="60" r="39" fill="none" stroke="#9fb1d8" stroke-width="1" stroke-dasharray="3 2"/>
        <!-- Vena cava & vessels -->
        <path d="M40 34 C38 22 46 20 50 30 L52 46 L42 46 Z" fill="#2c4d8a" stroke="#182b4d" stroke-width="1.3"/>
        <path d="M52 38 C52 19 66 15 74 26 L71 39 Z" fill="#d94c38" stroke="#221d1a" stroke-width="1.3"/>
        <rect x="57" y="16" width="5.5" height="10" rx="2" fill="#d94c38" stroke="#221d1a" stroke-width="1.1"/>
        <rect x="64" y="15" width="5.5" height="11" rx="2" fill="#d94c38" stroke="#221d1a" stroke-width="1.1"/>
        <path d="M74 34 C84 34 89 41 85 48 L70 46 Z" fill="#2c4d8a" stroke="#182b4d" stroke-width="1.3"/>
        <!-- Heart body -->
        <path d="M46 43 C32 45 28 63 38 78 C49 95 69 102 82 95 C94 87 95 65 86 50 C80 41 68 38 59 41 C54 43 50 42 46 43 Z" fill="#dc4e3a" stroke="#231c18" stroke-width="1.6"/>
        <!-- Shading & highlight -->
        <path d="M41 53 C34 62 39 79 52 88 C62 94 74 96 81 91 C72 86 57 77 50 64 C47 59 45 55 41 53 Z" fill="#c13b2c" opacity="0.5"/>
        <!-- Coronary arteries -->
        <path d="M60 44 C61 55 57 68 50 84 M60 58 C68 62 76 70 83 80 M57 69 C50 71 45 75 41 79 M68 62 C73 56 79 53 84 52" fill="none" stroke="#f9f3e5" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M63 45 C65 55 62 67 57 78" fill="none" stroke="#fce29c" stroke-width="1.1" stroke-linecap="round"/>
        <!-- Bottom-left medallion with radiation droplet -->
        <circle cx="24" cy="96" r="18" fill="#faf7ef" stroke="#42588c" stroke-width="1.5"/>
        <path d="M24 83 C24 83 14.5 94 14.5 100.5 C14.5 106 18.8 110 24 110 C29.2 110 33.5 106 33.5 100.5 C33.5 94 24 83 24 83 Z" fill="#2b3d73"/>
        <path d="M24 87 C24 87 19.5 95 19.5 100 C19.5 103 21.5 105.5 24 106 Z" fill="#fdfaf0"/>
      </g>
    </svg>`,

    /* Screen 2 — Nature Y Sunburst */
    natureY: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#ebd67c"/>
      <g filter="url(#risoGrain)">
        <g fill="#f6e9a9" opacity="0.72">
          <polygon points="60,60 0,0 26,0"/><polygon points="60,60 54,0 78,0"/>
          <polygon points="60,60 104,0 120,22"/><polygon points="60,60 120,56 120,82"/>
          <polygon points="60,60 120,112 90,120"/><polygon points="60,60 58,120 34,120"/>
          <polygon points="60,60 0,104 0,76"/><polygon points="60,60 0,44 0,22"/>
        </g>
        <circle cx="60" cy="60" r="39" fill="#fdf5cc" opacity="0.6"/>
        <circle cx="60" cy="60" r="28" fill="#fefbe3" opacity="0.45"/>
        <!-- Sparkles -->
        <path d="M95 26 l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#df6b4c" opacity="0.8"/>
        <circle cx="24" cy="92" r="2.2" fill="#23375a" opacity="0.45"/>
        <!-- Monumental Serif Y -->
        <text x="61.5" y="95" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-weight="700" font-size="94" fill="#c7833a" opacity="0.35">Y</text>
        <text x="59" y="93" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-weight="700" font-size="94" fill="#1e3152">Y</text>
      </g>
    </svg>`,

    /* Screen 2 & 7 — Brain Stroke with Spark & Pill */
    brain: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#0f5f59"/>
      <g filter="url(#risoGrain)">
        <circle cx="60" cy="60" r="46" fill="#177870" stroke="#0b4642" stroke-width="1.3"/>
        <circle cx="60" cy="60" r="39" fill="none" stroke="#61b5ac" stroke-width="1" opacity="0.5"/>
        <!-- Tiny stars -->
        <g fill="#f6f2e2" opacity="0.8">
          <path d="M96 18 l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z"/>
          <circle cx="20" cy="24" r="1.8"/><circle cx="102" cy="86" r="1.5"/>
        </g>
        <!-- Brain silhouette -->
        <path d="M24 59 C20 45 31 32 45 33 C51 25 69 24 78 33 C92 31 102 42 100 56 C103 66 95 76 84 76 C77 81 67 80 61 75 C57 82 54 88 53 93 L45 91 C46 84 48 77 45 73 C33 74 22 68 24 59 Z" fill="#df6e5d" stroke="#231c1a" stroke-width="1.6"/>
        <!-- Folds -->
        <g fill="none" stroke="#faf0df" stroke-width="1.7" stroke-linecap="round">
          <path d="M32 54 C38 45 47 47 50 56"/>
          <path d="M48 39 C56 36 65 40 67 49"/>
          <path d="M72 39 C80 39 87 46 85 55"/>
          <path d="M36 65 C43 69 52 66 56 59"/>
          <path d="M68 68 C76 72 86 67 90 59"/>
          <path d="M72 52 C78 52 80 59 75 64"/>
        </g>
        <!-- Golden spark -->
        <polygon points="62,38 65,50 77,46 68,55 76,64 64,61 60,72 57,60 45,62 54,53 47,44 58,48" fill="#f8d25a" stroke="#e48731" stroke-width="0.9"/>
        <!-- Bottom-left pill medallion -->
        <circle cx="24" cy="96" r="18" fill="#faf7ef" stroke="#184c44" stroke-width="1.4"/>
        <g transform="translate(24 96) rotate(-38)">
          <rect x="-11" y="-5" width="22" height="10" rx="5" fill="#faf8f3" stroke="#2a2822" stroke-width="1.2"/>
          <path d="M0 -5 H6 A5 5 0 0 1 6 5 H0 Z" fill="#df5140"/>
          <line x1="0" y1="-5" x2="0" y2="5" stroke="#2a2822" stroke-width="1"/>
        </g>
      </g>
    </svg>`,

    /* Screen 2 — Liver on Lilac + Golden Sun */
    liver: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#e6cadd"/>
      <g filter="url(#risoGrain)">
        <circle cx="62" cy="67" r="35" fill="#f6ce5c"/>
        <path d="M18 82 C13 60 22 41 44 37 C63 34 83 34 103 28 C108 35 103 48 86 56 C70 63 54 67 42 78 C32 87 21 89 18 82 Z" fill="#cf4149" stroke="#2a1e1d" stroke-width="1.5"/>
        <path d="M27 72 C25 56 33 46 49 43 C63 41 80 39 95 34" fill="none" stroke="#e9797e" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
        <path d="M61 36 C56 48 52 60 44 74" fill="none" stroke="#99272d" stroke-width="1.4" stroke-linecap="round"/>
      </g>
    </svg>`,

    /* Screen 2 — AI Prostate Magnifying Glass over Floral Circuits */
    aiProstate: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#ad4331"/>
      <g filter="url(#risoGrain)">
        <!-- Cellular floral background -->
        <circle cx="20" cy="20" r="18" fill="#e59a4a" opacity="0.7"/>
        <circle cx="20" cy="20" r="9" fill="#f7eed8"/>
        <circle cx="102" cy="22" r="20" fill="#2c605c" opacity="0.8"/>
        <circle cx="102" cy="22" r="8" fill="#e6be5d"/>
        <circle cx="106" cy="96" r="22" fill="#d97149" opacity="0.8"/>
        <circle cx="106" cy="96" r="10" fill="#1e3c4c"/>
        <circle cx="26" cy="96" r="16" fill="#264b56" opacity="0.7"/>
        <circle cx="70" cy="14" r="7" fill="#f5e9ce"/>
        <circle cx="14" cy="60" r="8" fill="#e6be5d"/>
        <!-- Magnifier handle -->
        <line x1="36" y1="84" x2="10" y2="112" stroke="#1e2226" stroke-width="11" stroke-linecap="round"/>
        <line x1="36" y1="84" x2="10" y2="112" stroke="#c78b46" stroke-width="5" stroke-linecap="round"/>
        <!-- Brass lens -->
        <circle cx="63" cy="57" r="34" fill="#faf4e6" stroke="#24201c" stroke-width="4"/>
        <circle cx="63" cy="57" r="30" fill="none" stroke="#d49c54" stroke-width="2.2"/>
        <!-- Circuit traces -->
        <g stroke="#2a1f36" stroke-width="1.6" stroke-linecap="round">
          <path d="M51 34 V45 M63 32 V45 M75 34 V45"/>
          <path d="M51 69 V80 M63 69 V82 M75 69 V80"/>
          <path d="M40 46 H51 M38 57 H51 M40 68 H51"/>
          <path d="M75 46 H86 M75 57 H88 M75 68 H86"/>
        </g>
        <!-- Microchip -->
        <rect x="49" y="43" width="28" height="28" rx="4" fill="#46254a" stroke="#1e1522" stroke-width="1.5"/>
        <rect x="55" y="49" width="16" height="16" rx="2" fill="#d9573f"/>
        <g fill="#f8d86b">
          <circle cx="59" cy="53" r="1.4"/><circle cx="63" cy="53" r="1.4"/><circle cx="67" cy="53" r="1.4"/>
          <circle cx="59" cy="57" r="1.4"/><circle cx="63" cy="57" r="1.4"/><circle cx="67" cy="57" r="1.4"/>
          <circle cx="59" cy="61" r="1.4"/><circle cx="63" cy="61" r="1.4"/><circle cx="67" cy="61" r="1.4"/>
        </g>
      </g>
    </svg>`,

    /* Screen 2 — Cardiac Rehab Sneaker over Waves */
    sneaker: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#a29ed6"/>
      <g filter="url(#risoGrain)">
        <circle cx="52" cy="56" r="39" fill="#f5e393"/>
        <!-- Waves -->
        <path d="M0 84 Q30 72 60 84 T120 80 L120 120 L0 120 Z" fill="#2d4482"/>
        <path d="M0 95 Q35 84 72 95 T120 92 L120 120 L0 120 Z" fill="#203160"/>
        <path d="M0 87 Q30 75 60 87 T120 83" fill="none" stroke="#8fb0e0" stroke-width="1.6" opacity="0.6"/>
        <!-- Red canvas sneaker -->
        <g transform="translate(8 14) rotate(-8 54 54)">
          <path d="M12 52 L28 32 L54 44 L86 44 C98 44 104 52 104 60 L104 66 L10 66 Z" fill="#dc4e3c" stroke="#221b18" stroke-width="1.5"/>
          <path d="M84 44 C97 44 104 52 104 60 L104 64 L82 64 Z" fill="#faf5e7" stroke="#221b18" stroke-width="1.2"/>
          <rect x="9" y="64" width="96" height="10" rx="4" fill="#fbf7eb" stroke="#221b18" stroke-width="1.5"/>
          <line x1="12" y1="69" x2="101" y2="69" stroke="#d84f3c" stroke-width="1.6"/>
          <!-- Laces -->
          <g stroke="#fbf7eb" stroke-width="2.2" stroke-linecap="round">
            <line x1="42" y1="42" x2="50" y2="38"/><line x1="49" y1="45" x2="57" y2="41"/><line x1="56" y1="48" x2="64" y2="44"/>
          </g>
          <!-- Golden star -->
          <polygon points="73,47 75.5,53 82,53.5 77,57.5 78.5,64 73,60.2 67.5,64 69,57.5 64,53.5 70.5,53" fill="#f7cf54" stroke="#b96d29" stroke-width="0.8"/>
        </g>
        <!-- Top-left open book badge -->
        <circle cx="32" cy="24" r="14" fill="#faf6ea" stroke="#45447c" stroke-width="1.2"/>
        <path d="M24 20 C27 20 30 21 32 23 C34 21 37 20 40 20 V29 C37 29 34 30 32 32 C30 30 27 29 24 29 Z" fill="none" stroke="#2a2948" stroke-width="1.3"/>
        <line x1="32" y1="23" x2="32" y2="32" stroke="#2a2948" stroke-width="1.2"/>
      </g>
    </svg>`,

    /* Screen 3 & 7 — Knitted Baby Socks on Deep Teal */
    socks: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#10665f"/>
      <g filter="url(#risoGrain)">
        <g fill="#f9f5e6" opacity="0.72">
          <path d="M18 22 l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4Z"/>
          <circle cx="102" cy="76" r="2"/><circle cx="20" cy="98" r="1.7"/><circle cx="96" cy="20" r="1.5"/>
        </g>
        <!-- Left sock -->
        <g transform="translate(8 10) rotate(-10 38 56)">
          <path d="M20 18 H46 V58 C46 72 58 76 62 84 C65 92 55 98 44 96 C26 93 20 82 20 66 Z" fill="#f7f2e3" stroke="#183834" stroke-width="1.5"/>
          <rect x="20" y="18" width="26" height="15" rx="2" fill="#8ad1c3" stroke="#183834" stroke-width="1.4"/>
          <line x1="27" y1="18" x2="27" y2="33" stroke="#10665f" stroke-width="1"/>
          <line x1="33" y1="18" x2="33" y2="33" stroke="#10665f" stroke-width="1"/>
          <line x1="39" y1="18" x2="39" y2="33" stroke="#10665f" stroke-width="1"/>
          <path d="M20 68 C29 66 34 74 31 85 C23 82 20 75 20 68 Z" fill="#e67e6d"/>
          <path d="M51 79 C59 80 64 87 60 93 C53 96 47 93 47 86 C47 82 49 80 51 79 Z" fill="#8ad1c3"/>
          <!-- Mint heart -->
          <path d="M34 52 C34 48 40 48 40 52 C40 56 34 60 34 60 C34 60 28 56 28 52 C28 48 34 48 34 52 Z" fill="#63b9a8"/>
        </g>
        <!-- Right sock -->
        <g transform="translate(36 8) rotate(8 42 58)">
          <path d="M20 22 H46 V62 C46 76 58 80 62 88 C65 96 55 102 44 100 C26 97 20 86 20 70 Z" fill="#f9f5e8" stroke="#183834" stroke-width="1.5"/>
          <rect x="20" y="22" width="26" height="15" rx="2" fill="#e67c6a" stroke="#183834" stroke-width="1.4"/>
          <line x1="27" y1="22" x2="27" y2="37" stroke="#b94e3f" stroke-width="1"/>
          <line x1="33" y1="22" x2="33" y2="37" stroke="#b94e3f" stroke-width="1"/>
          <line x1="39" y1="22" x2="39" y2="37" stroke="#b94e3f" stroke-width="1"/>
          <path d="M20 72 C29 70 34 78 31 89 C23 86 20 79 20 72 Z" fill="#f2c45e"/>
          <path d="M51 83 C59 84 64 91 60 97 C53 100 47 97 47 90 Z" fill="#e67c6a"/>
          <path d="M34 56 C34 52 40 52 40 56 C40 60 34 64 34 64 C34 64 28 60 28 56 C28 52 34 52 34 56 Z" fill="#e05644"/>
        </g>
        <!-- Heart medallion -->
        <circle cx="80" cy="30" r="15.5" fill="#faf6ea" stroke="#144d48" stroke-width="1.4"/>
        <path d="M80 25.5 C80 20.5 89 20.5 89 26.5 C89 32.5 80 39 80 39 C80 39 71 32.5 71 26.5 C71 20.5 80 20.5 80 25.5 Z" fill="#df5340"/>
      </g>
    </svg>`,

    /* Screen 3 — Glucose Meter / Semaglutide */
    diabetes: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#e6c8df"/>
      <g filter="url(#risoGrain)">
        <circle cx="56" cy="54" r="35" fill="#f6d25f"/>
        <g transform="translate(62 60) rotate(18)">
          <!-- Test strip -->
          <rect x="-6" y="-48" width="12" height="22" rx="1.5" fill="#faf6ea" stroke="#222a28" stroke-width="1.3"/>
          <path d="M0 -55 C0 -55 -4.5 -49 -4.5 -45.5 A4.5 4.5 0 0 0 4.5 -45.5 C4.5 -49 0 -55 0 -55 Z" fill="#df4b3d"/>
          <!-- Meter body -->
          <rect x="-22" y="-30" width="44" height="62" rx="12" fill="#1b746a" stroke="#163532" stroke-width="1.7"/>
          <rect x="-14" y="-20" width="28" height="28" rx="5" fill="#f8f4e8" stroke="#163532" stroke-width="1.2"/>
          <path d="M0 -13 C0 -13 -6.5 -4 -6.5 0.5 A6.5 6.5 0 0 0 6.5 0.5 C6.5 -4 0 -13 0 -13 Z" fill="#e04f3f"/>
          <circle cx="0" cy="18" r="5" fill="#8ad1c3"/>
        </g>
        <!-- Pill medallion -->
        <circle cx="24" cy="92" r="18" fill="#faf6ea" stroke="#7d4f73" stroke-width="1.2"/>
        <g transform="translate(24 92) rotate(-32)">
          <rect x="-11" y="-5" width="22" height="10" rx="5" fill="#faf8f2" stroke="#2b2626" stroke-width="1.2"/>
          <path d="M0 -5 H6 A5 5 0 0 1 6 5 H0 Z" fill="#df4c3d"/>
        </g>
      </g>
    </svg>`,

    /* Screen 3 — School Nutrition Pear */
    pear: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#e26b50"/>
      <g filter="url(#risoGrain)">
        <circle cx="58" cy="64" r="40" fill="#f7eed9" opacity="0.3"/>
        <!-- Stem & leaves -->
        <path d="M58 34 C58 24 63 18 68 15" fill="none" stroke="#184c40" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M62 28 C74 18 88 22 92 31 C80 39 68 37 62 28 Z" fill="#1b5e50" stroke="#143730" stroke-width="1.2"/>
        <path d="M54 32 C42 22 30 27 26 36 C38 42 48 40 54 32 Z" fill="#2a7968" stroke="#143730" stroke-width="1.2"/>
        <!-- Pear -->
        <path d="M57 32 C47 32 42 46 39 58 C34 72 24 80 28 96 C32 108 46 112 58 112 C71 112 86 106 88 92 C90 77 78 68 74 54 C70 43 67 32 57 32 Z" fill="#f5cc58" stroke="#26201a" stroke-width="1.6"/>
        <path d="M39 76 C36 86 38 97 46 102" fill="none" stroke="#fef2bc" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
        <!-- Open book badge -->
        <circle cx="88" cy="36" r="15" fill="#faf6ea" stroke="#993a28" stroke-width="1.2"/>
        <path d="M79 32 C83 32 86 33 88 35 C90 33 93 32 97 32 V42 C93 42 90 43 88 45 C86 43 83 42 79 42 Z" fill="none" stroke="#2b211e" stroke-width="1.4"/>
        <line x1="88" y1="35" x2="88" y2="45" stroke="#2b211e" stroke-width="1.3"/>
      </g>
    </svg>`,

    /* Screen 7 — Medicaid Coins + Baby Sock Medallion */
    medicaid: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>${GRAIN_FILTER}</defs>
      <rect width="120" height="120" fill="#41695e"/>
      <g filter="url(#risoGrain)">
        <g fill="#f6f1e0" opacity="0.7">
          <circle cx="20" cy="28" r="2"/><circle cx="100" cy="24" r="1.6"/><circle cx="98" cy="48" r="2"/>
        </g>
        <!-- Left coin stack -->
        <g>
          ${[100,92,84,76,68,60].map(y => `<ellipse cx="28" cy="${y}" rx="17" ry="5.5" fill="#df6e53" stroke="#26201c" stroke-width="1.1"/><ellipse cx="28" cy="${y-2.5}" rx="16.5" ry="4.8" fill="#f3c66e"/>`).join("")}
        </g>
        <!-- Middle coin stack -->
        <g>
          ${[104,96,88,80,72,64,56,48].map(y => `<ellipse cx="60" cy="${y}" rx="17" ry="5.5" fill="#e06f55" stroke="#26201c" stroke-width="1.1"/><ellipse cx="60" cy="${y-2.5}" rx="16.5" ry="4.8" fill="#f5cc74"/>`).join("")}
        </g>
        <!-- Right coin stack -->
        <g>
          ${[102,94,86,78,70,62].map(y => `<ellipse cx="92" cy="${y}" rx="17" ry="5.5" fill="#dc6a50" stroke="#26201c" stroke-width="1.1"/><ellipse cx="92" cy="${y-2.5}" rx="16.5" ry="4.8" fill="#f2c46a"/>`).join("")}
        </g>
        <!-- Sock medallion -->
        <circle cx="60" cy="30" r="18" fill="#faf6ea" stroke="#234139" stroke-width="1.5"/>
        <path d="M55 18 H64 V30 C64 34 68 36 69 39 C70 42 66 44 62 43 C56 42 54 38 54 33 Z" fill="#e3624d" transform="rotate(-12 61 30)"/>
        <circle cx="60" cy="27" r="2.2" fill="#faf6ea"/>
      </g>
    </svg>`,

    /* Screen 7 — Five AI Discoveries Chip (generated risograph artwork) */
    aiDiscovery: `<img src="assets/art/ai-discovery.jpg" alt="Circuit chip illustration" />`,

    /* Screen 8 — Perforated Postage Stamp Microchip (generated risograph artwork) */
    aiStamp: `<img src="assets/art/ai-stamp.jpg" alt="Microchip postage stamp illustration" />`,

    /* Reading Diary Mini Cards */
    diary14: `<svg viewBox="0 0 80 104" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="80" height="104" fill="#7094c2"/>
      <path d="M0 78 Q22 60 44 74 T80 68 L80 104 L0 104 Z" fill="#1d6558"/>
      <path d="M0 88 Q30 74 60 88 T80 84 L80 104 L0 104 Z" fill="#163e4a"/>
      <path d="M16 56 C8 56 6 42 18 40 C22 26 44 26 50 38 C64 36 72 46 66 56 Z" fill="#f7f3e6" stroke="#2c4460" stroke-width="1.2"/>
      <rect x="33" y="38" width="16" height="16" rx="2" fill="#e06147"/>
      <g stroke="#2a2835" stroke-width="1.2"><path d="M37 33 v5 M41 33 v5 M45 33 v5 M37 54 v5 M41 54 v5 M45 54 v5 M28 43 h5 M28 49 h5 M49 43 h5 M49 49 h5"/></g>
      <circle cx="41" cy="46" r="2.2" fill="#f9d86c"/>
    </svg>`,
    diary15: `<svg viewBox="0 0 80 104" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="80" height="104" fill="#82bdb1"/>
      <path d="M0 0 L80 0 L80 104 L0 104 Z" fill="none"/>
      <line x1="0" y1="68" x2="80" y2="104" stroke="#539689" stroke-width="18" opacity="0.5"/>
      <circle cx="38" cy="48" r="25" fill="#f5efd9" stroke="#23221d" stroke-width="3.2"/>
      <line x1="56" y1="66" x2="78" y2="96" stroke="#23221d" stroke-width="7" stroke-linecap="round"/>
      <g stroke="#2e312d" stroke-width="2" stroke-linecap="round">
        <line x1="22" y1="36" x2="52" y2="36"/><line x1="20" y1="45" x2="54" y2="45"/>
        <line x1="22" y1="54" x2="48" y2="54"/><line x1="28" y1="63" x2="45" y2="63"/>
      </g>
    </svg>`,
    diary16: `<svg viewBox="0 0 80 104" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="80" height="104" fill="#85284c"/>
      <circle cx="18" cy="22" r="14" fill="#e58654"/><circle cx="18" cy="22" r="7" fill="#f8d86b"/><circle cx="18" cy="22" r="2.5" fill="#631b35"/>
      <circle cx="62" cy="18" r="11" fill="#d94e67"/><circle cx="62" cy="18" r="5" fill="#faf0dc"/>
      <circle cx="48" cy="54" r="18" fill="#ea6f58"/><circle cx="48" cy="54" r="10" fill="#5e1938"/><circle cx="48" cy="54" r="4" fill="#f8d86b"/>
      <circle cx="14" cy="74" r="13" fill="#c74368"/><circle cx="14" cy="74" r="6" fill="#f7cb66"/>
      <circle cx="68" cy="86" r="16" fill="#e4944e"/><circle cx="68" cy="86" r="8" fill="#85284c"/><circle cx="68" cy="86" r="3" fill="#faf0dc"/>
      <circle cx="28" cy="96" r="7" fill="#faf0dc"/><circle cx="70" cy="40" r="6" fill="#f7cb66"/>
    </svg>`,
    diary17: `<svg viewBox="0 0 80 104" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="80" height="104" fill="#1e5a91"/>
      <path d="M22 -10 C5 18 68 28 54 58 C42 82 6 88 26 116" fill="none" stroke="#f7eed9" stroke-width="24" stroke-linecap="round"/>
      <path d="M22 -10 C5 18 68 28 54 58 C42 82 6 88 26 116" fill="none" stroke="#df543f" stroke-width="15" stroke-linecap="round"/>
      <circle cx="66" cy="24" r="3" fill="#f7eed9" opacity="0.65"/>
      <circle cx="14" cy="60" r="2.2" fill="#f7eed9" opacity="0.6"/>
      <circle cx="68" cy="86" r="2.5" fill="#f7cb66" opacity="0.7"/>
    </svg>`,
    diary18: `<svg viewBox="0 0 80 104" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="80" height="104" fill="#c95b42"/>
      <path d="M58 -10 C22 18 76 42 36 66 C8 82 54 96 40 116" fill="none" stroke="#f8efe0" stroke-width="22" stroke-linecap="round"/>
      <path d="M58 -10 C22 18 76 42 36 66 C8 82 54 96 40 116" fill="none" stroke="#992935" stroke-width="14" stroke-linecap="round"/>
      <circle cx="52" cy="52" r="15" fill="#faf6ea" stroke="#7d2c27" stroke-width="1.4"/>
      <g transform="translate(52 52) rotate(-32)">
        <rect x="-9" y="-4" width="18" height="8" rx="4" fill="#faf8f2" stroke="#2a2422" stroke-width="1.1"/>
        <path d="M0 -4 H5 A4 4 0 0 1 5 4 H0 Z" fill="#df4f3f"/>
      </g>
    </svg>`,
  };

  window.UI = {
    ICONS,
    MORNING_EMBLEM,
    JOURNAL_BADGES,
    ARTWORKS,
  };
})();
