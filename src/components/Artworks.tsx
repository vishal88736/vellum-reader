"use client";

import React from "react";

/* Shared subtle risograph paper grain filter defs */
function GrainDef({ id }: { id: string }) {
  return (
    <defs>
      <filter id={id} x="0%" y="0%" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" result="n" />
        <feColorMatrix type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.07  0 0 0 0 0.05  0 0 0 0.085 0" in="n" result="t" />
        <feBlend mode="multiply" in="SourceGraphic" in2="t" />
      </filter>
    </defs>
  );
}

/** Morning Report Rising-Sun Open-Book Emblem */
export function MorningSunEmblem({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 100" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="vellumSun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F4B254" />
          <stop offset="100%" stopColor="#C85A32" />
        </linearGradient>
      </defs>
      <g strokeLinecap="round">
        <line x1="70" y1="12" x2="70" y2="33" stroke="#C85A32" strokeWidth="3.5" />
        <line x1="55" y1="17" x2="62" y2="35" stroke="#E89A48" strokeWidth="2.4" />
        <line x1="85" y1="17" x2="78" y2="35" stroke="#E89A48" strokeWidth="2.4" />
        <line x1="40" y1="25" x2="52" y2="39" stroke="#C85A32" strokeWidth="3" />
        <line x1="100" y1="25" x2="88" y2="39" stroke="#C85A32" strokeWidth="3" />
        <line x1="28" y1="38" x2="45" y2="46" stroke="#EFA64E" strokeWidth="2.3" />
        <line x1="112" y1="38" x2="95" y2="46" stroke="#EFA64E" strokeWidth="2.3" />
        <line x1="20" y1="53" x2="40" y2="56" stroke="#C85A32" strokeWidth="3" />
        <line x1="120" y1="53" x2="100" y2="56" stroke="#C85A32" strokeWidth="3" />
      </g>
      <path d="M46 61 A24 24 0 0 1 94 61 Z" fill="url(#vellumSun)" />
      <path d="M22 60 C39 60 56 64 70 74 C84 64 101 60 118 60 L122 83 C103 82 84 85 70 95 C56 85 37 82 18 83 Z" fill="#1D4D4F" />
      <path d="M27 56 C42 56 57 60 70 70 L70 81 C56 72 41 69 24 69 Z" fill="#FFFDF8" stroke="#1D4D4F" strokeWidth="1.2" />
      <path d="M113 56 C98 56 83 60 70 70 L70 81 C84 72 99 69 116 69 Z" fill="#F3EDE2" stroke="#1D4D4F" strokeWidth="1.2" />
    </svg>
  );
}

/**
 * Editorial Risograph Artworks — STRICTLY NO BAKED-IN TEXT inside comic panels or covers.
 * Live speech bubbles and captions always render as DOM/SVG overlays on top.
 */
export function EditorialArt({
  artKey,
  imageUrl,
  className = "w-full h-full object-cover",
}: {
  artKey: string;
  imageUrl?: string;
  className?: string;
}) {
  if (imageUrl && !imageUrl.startsWith("svg:")) {
    return <img src={imageUrl} alt="" className={className} />;
  }

  switch (artKey) {
    case "shakuntalaRing":
    case "comicShak4":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-ring" />
          <rect width="240" height="180" fill="#1D4D4F" />
          <g filter="url(#g-ring)">
            <path d="M0 118 Q60 96 120 118 T240 114 L240 180 L0 180 Z" fill="#143739" />
            <ellipse cx="120" cy="116" rx="76" ry="30" fill="#46837A" stroke="#0F2D2F" strokeWidth="2" />
            <ellipse cx="120" cy="113" rx="66" ry="24" fill="#6AA89C" />
            <ellipse cx="120" cy="96" rx="40" ry="20" fill="none" stroke="#F1C867" strokeWidth="11" />
            <ellipse cx="120" cy="96" rx="40" ry="20" fill="none" stroke="#B67C29" strokeWidth="1.8" />
            <ellipse cx="120" cy="76" rx="18" ry="12" fill="#C85A32" stroke="#1A1916" strokeWidth="1.8" />
            <circle cx="115" cy="72" r="4" fill="#FAF6EE" opacity="0.7" />
            <g fill="#FAF6EE" opacity="0.65">
              <circle cx="40" cy="36" r="2.2" /><circle cx="196" cy="40" r="2.6" /><circle cx="176" cy="150" r="1.8" />
              <path d="M58 60 Q72 44 82 62 Q70 72 58 60 Z" fill="#F2CFC2" />
              <path d="M180 62 Q196 50 202 68 Q186 76 180 62 Z" fill="#F2CFC2" />
            </g>
          </g>
        </svg>
      );

    case "comicShak1":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-s1" />
          <rect width="240" height="180" fill="#EBD7BE" />
          <g filter="url(#g-s1)">
            <circle cx="172" cy="56" r="36" fill="#F5B864" />
            <path d="M0 112 Q70 86 140 110 T240 102 L240 180 L0 180 Z" fill="#3B6E68" />
            <path d="M0 132 Q80 112 160 134 T240 128 L240 180 L0 180 Z" fill="#1D4D4F" />
            {/* Flowering vine arch */}
            <path d="M-8 14 Q64 4 98 62" fill="none" stroke="#1F3E3A" strokeWidth="7" strokeLinecap="round" />
            <circle cx="32" cy="18" r="7" fill="#C85A32" /><circle cx="58" cy="24" r="6" fill="#FAF6EE" /><circle cx="76" cy="42" r="7" fill="#E68A66" />
            {/* Seated woman silhouette in warm cream & terracotta */}
            <circle cx="118" cy="88" r="14" fill="#3B2B23" />
            <path d="M108 104 C98 118 94 146 92 166 L150 166 C146 138 138 114 126 104 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="1.8" />
            <path d="M108 104 C118 116 124 144 134 166 L152 166 C146 136 138 110 126 104 Z" fill="#FAF6EE" opacity="0.88" />
          </g>
        </svg>
      );

    case "comicShak2":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-s2" />
          <rect width="240" height="180" fill="#C85A32" />
          <g filter="url(#g-s2)">
            <circle cx="120" cy="84" r="64" fill="#E48854" opacity="0.7" />
            <circle cx="120" cy="84" r="42" fill="#F4C768" />
            {/* Bamboo gate */}
            <g stroke="#2C241B" strokeWidth="5" strokeLinecap="round">
              <line x1="36" y1="30" x2="36" y2="180" />
              <line x1="204" y1="30" x2="204" y2="180" />
              <line x1="20" y1="54" x2="220" y2="54" />
            </g>
            {/* Fiery sage silhouette */}
            <circle cx="120" cy="68" r="16" fill="#2A1F1B" />
            <path d="M104 60 Q120 34 136 60 Z" fill="#2A1F1B" />
            <path d="M98 88 C94 116 92 152 90 180 L150 180 C148 152 146 116 142 88 Z" fill="#1A1916" />
            <path d="M104 94 L136 94 L144 176 L96 176 Z" fill="#FAF6EE" opacity="0.9" />
            <path d="M140 100 L166 78" stroke="#1A1916" strokeWidth="8" strokeLinecap="round" />
            <circle cx="168" cy="76" r="6" fill="#F9E3A2" />
          </g>
        </svg>
      );

    case "comicShak3":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-s3" />
          <rect width="240" height="180" fill="#2E5F5C" />
          <g filter="url(#g-s3)">
            <path d="M0 128 Q120 92 240 128 L240 180 L0 180 Z" fill="#E8DCC3" />
            {/* Left friend */}
            <circle cx="88" cy="74" r="14" fill="#241C19" />
            <path d="M68 94 C64 126 62 156 60 180 L114 180 C112 152 108 122 102 94 Z" fill="#F2BF66" stroke="#1A1916" strokeWidth="1.8" />
            {/* Right friend */}
            <circle cx="148" cy="72" r="14" fill="#241C19" />
            <path d="M128 92 C124 124 122 154 120 180 L174 180 C172 152 168 120 162 92 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="1.8" />
            {/* Clasped hands focal circle */}
            <circle cx="118" cy="122" r="14" fill="#FAF6EE" stroke="#1A1916" strokeWidth="1.6" />
            <circle cx="118" cy="122" r="5" fill="#C85A32" />
          </g>
        </svg>
      );

    case "meghadutaCloud":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-megha" />
          <rect width="240" height="180" fill="#8FA6C7" />
          <g filter="url(#g-megha)">
            <circle cx="184" cy="48" r="28" fill="#F8E2A1" />
            <path d="M0 116 L72 68 L138 112 L198 76 L240 116 L240 180 L0 180 Z" fill="#1D4D4F" />
            <path d="M0 138 Q68 112 140 138 T240 132 L240 180 L0 180 Z" fill="#C85A32" opacity="0.86" />
            {/* Sweeping monsoon cloud */}
            <path d="M26 78 C12 78 10 52 30 48 C38 22 86 20 100 44 C122 36 146 52 142 74 C156 80 150 96 130 96 H34 C24 96 20 84 26 78 Z" fill="#233757" stroke="#FAF6EE" strokeWidth="2.5" />
            <path d="M40 96 L32 114 M66 96 L58 114 M92 96 L84 114 M118 96 L110 114" stroke="#E4EEF7" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 4" />
          </g>
        </svg>
      );

    case "meghadutaCity":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-city" />
          <rect width="240" height="180" fill="#263B59" />
          <g filter="url(#g-city)">
            <circle cx="120" cy="70" r="46" fill="#E89A55" opacity="0.7" />
            <path d="M20 144 V104 Q56 76 92 104 V144 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="1.6" />
            <path d="M88 144 V82 Q122 46 156 82 V144 Z" fill="#FAF6EE" stroke="#1A1916" strokeWidth="1.6" />
            <path d="M152 144 V108 Q186 80 220 108 V144 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="1.6" />
            <rect x="0" y="142" width="240" height="38" fill="#1D4D4F" />
            <g fill="#F8DC88">
              <circle cx="52" cy="154" r="3" /><circle cx="118" cy="158" r="3.5" /><circle cx="182" cy="154" r="3" />
            </g>
          </g>
        </svg>
      );

    case "kathaFire":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-katha" />
          <rect width="240" height="180" fill="#23324D" />
          <g filter="url(#g-katha)">
            <path d="M46 180 V78 A74 74 0 0 1 194 78 V180 Z" fill="#FAF6EE" opacity="0.1" stroke="#F4D28A" strokeWidth="2" />
            <circle cx="120" cy="100" r="46" fill="#C85A32" opacity="0.32" />
            <circle cx="120" cy="100" r="28" fill="#F2B449" opacity="0.48" />
            {/* Sacred fire flame */}
            <path d="M120 48 C134 74 148 92 142 114 C138 128 102 128 98 114 C92 92 106 74 120 48 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="1.8" />
            <path d="M120 72 C128 88 134 98 130 112 C128 120 112 120 110 112 C106 98 112 88 120 72 Z" fill="#F9D56E" />
            {/* Brass lamp bowl */}
            <path d="M78 126 H162 L148 148 H92 Z" fill="#D59A4B" stroke="#1A1916" strokeWidth="2" />
            <rect x="98" y="148" width="44" height="10" rx="4" fill="#A6702D" />
          </g>
        </svg>
      );

    case "kathaFork":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-fork" />
          <rect width="240" height="180" fill="#F3E5CE" />
          <g filter="url(#g-fork)">
            <circle cx="62" cy="48" r="26" fill="#1D4D4F" opacity="0.16" />
            <circle cx="178" cy="48" r="26" fill="#C85A32" opacity="0.26" />
            {/* Left calm path (Shreyas) */}
            <path d="M120 180 C118 124 72 108 62 48" fill="none" stroke="#1D4D4F" strokeWidth="26" strokeLinecap="round" />
            {/* Right gilded path (Preyas) */}
            <path d="M120 180 C122 124 168 108 178 48" fill="none" stroke="#E5A24C" strokeWidth="26" strokeLinecap="round" />
            <circle cx="62" cy="48" r="10" fill="#FAF6EE" stroke="#1D4D4F" strokeWidth="3" />
            <circle cx="178" cy="48" r="10" fill="#C85A32" stroke="#1A1916" strokeWidth="2" />
          </g>
        </svg>
      );

    case "kuralLamp":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-kural" />
          <rect width="240" height="180" fill="#325C52" />
          <g filter="url(#g-kural)">
            <circle cx="120" cy="74" r="52" fill="#F3CA68" opacity="0.25" />
            {/* Palm leaf scroll */}
            <rect x="34" y="102" width="172" height="44" rx="10" fill="#E6D0A3" stroke="#1A1916" strokeWidth="2" />
            <line x1="56" y1="116" x2="184" y2="116" stroke="#8C6D46" strokeWidth="2.2" />
            <line x1="56" y1="130" x2="162" y2="130" stroke="#8C6D46" strokeWidth="2.2" />
            {/* Hanging brass lamp */}
            <line x1="120" y1="0" x2="120" y2="66" stroke="#D89E4A" strokeWidth="3" />
            <path d="M120 44 C128 56 130 66 120 74 C110 66 112 56 120 44 Z" fill="#F9D56E" />
            <path d="M88 76 Q120 96 152 76 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="1.8" />
          </g>
        </svg>
      );

    case "habitsLoop":
      return (
        <svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <GrainDef id="g-habits" />
          <rect width="240" height="180" fill="#FAF1DF" />
          <g filter="url(#g-habits)">
            <line x1="28" y1="146" x2="212" y2="146" stroke="#D5CBB7" strokeWidth="2" />
            <line x1="28" y1="146" x2="212" y2="46" stroke="#C85A32" strokeWidth="2.5" strokeDasharray="6 6" />
            <path d="M28 146 Q136 144 204 28" fill="none" stroke="#1D4D4F" strokeWidth="8" strokeLinecap="round" />
            <circle cx="204" cy="28" r="10" fill="#C85A32" stroke="#1A1916" strokeWidth="2" />
            <g fill="#E5D5BA" stroke="#1A1916" strokeWidth="1.3">
              <rect x="38" y="136" width="18" height="10" rx="2" />
              <rect x="64" y="132" width="18" height="14" rx="2" />
              <rect x="90" y="124" width="18" height="22" rx="2" />
              <rect x="116" y="110" width="18" height="36" rx="2" />
              <rect x="142" y="88" width="18" height="58" rx="2" />
              <rect x="168" y="58" width="18" height="88" rx="2" />
            </g>
          </g>
        </svg>
      );

    case "dushyantaAvatar":
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect width="120" height="120" fill="#1D4D4F" />
          <circle cx="60" cy="54" r="30" fill="#F2D7B6" />
          <path d="M30 46 L42 20 L60 34 L78 20 L90 46 Z" fill="#E8B955" stroke="#1A1916" strokeWidth="2" />
          <circle cx="60" cy="30" r="4" fill="#C85A32" />
          <circle cx="50" cy="56" r="2.6" fill="#1A1916" />
          <circle cx="70" cy="56" r="2.6" fill="#1A1916" />
          <path d="M52 68 Q60 63 68 68" fill="none" stroke="#1A1916" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M24 120 C24 88 96 88 96 120 Z" fill="#C85A32" />
        </svg>
      );

    case "yamaAvatar":
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect width="120" height="120" fill="#2A344B" />
          <circle cx="60" cy="56" r="30" fill="#E7C8A3" />
          <path d="M32 48 Q60 12 88 48 Z" fill="#C85A32" stroke="#1A1916" strokeWidth="2" />
          <circle cx="60" cy="40" r="5" fill="#F5CA63" />
          <circle cx="50" cy="58" r="2.6" fill="#1A1916" />
          <circle cx="70" cy="58" r="2.6" fill="#1A1916" />
          <path d="M50 70 Q60 76 70 70" fill="none" stroke="#1A1916" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M24 120 C24 88 96 88 96 120 Z" fill="#1D4D4F" />
        </svg>
      );

    case "diary14":
      return (
        <svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="80" height="100" fill="#7094C2" />
          <path d="M0 72 Q25 56 50 72 T80 68 L80 100 L0 100 Z" fill="#1D4D4F" />
          <path d="M16 54 C6 54 6 38 20 36 C24 22 46 22 52 34 C66 34 72 48 64 54 Z" fill="#FAF6EE" />
          <rect x="33" y="36" width="14" height="14" rx="2" fill="#C85A32" />
        </svg>
      );
    case "diary15":
      return (
        <svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="80" height="100" fill="#81BCB0" />
          <circle cx="38" cy="46" r="22" fill="#FAF6EE" stroke="#1A1916" strokeWidth="3" />
          <line x1="54" y1="62" x2="72" y2="88" stroke="#1A1916" strokeWidth="6" strokeLinecap="round" />
          <line x1="25" y1="40" x2="50" y2="40" stroke="#1D4D4F" strokeWidth="2.2" />
          <line x1="25" y1="50" x2="46" y2="50" stroke="#1D4D4F" strokeWidth="2.2" />
        </svg>
      );
    case "diary16":
      return (
        <svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="80" height="100" fill="#862B4E" />
          <circle cx="22" cy="24" r="13" fill="#E89158" /><circle cx="22" cy="24" r="5" fill="#F8D86B" />
          <circle cx="54" cy="54" r="18" fill="#C85A32" /><circle cx="54" cy="54" r="7" fill="#FAF6EE" />
          <circle cx="18" cy="78" r="12" fill="#F2C864" />
        </svg>
      );
    case "diary17":
      return (
        <svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="80" height="100" fill="#1E5A91" />
          <path d="M22 -8 C4 20 68 30 52 58 C38 82 10 90 28 112" fill="none" stroke="#FAF6EE" strokeWidth="20" strokeLinecap="round" />
          <path d="M22 -8 C4 20 68 30 52 58 C38 82 10 90 28 112" fill="none" stroke="#C85A32" strokeWidth="12" strokeLinecap="round" />
        </svg>
      );
    case "diary18":
      return (
        <svg viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
          <rect width="80" height="100" fill="#C85A32" />
          <circle cx="40" cy="48" r="22" fill="#F5CB67" />
          <path d="M40 30 C48 42 50 52 40 60 C30 52 32 42 40 30 Z" fill="#1D4D4F" />
        </svg>
      );

    case "aiDiscovery":
      return <img src="/art/ai-discovery.jpg" alt="" className={className} />;
    case "aiStamp":
    default:
      return <img src="/art/ai-stamp.jpg" alt="" className={className} />;
  }
}
