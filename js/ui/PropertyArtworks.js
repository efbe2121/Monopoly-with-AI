/**
 * Bespoke Animated SVG Landmark Diorama Engine for Gemini Monopoly.
 *
 * Covers 100% of tiles across both editions with zero external image dependencies:
 *  - 47 World Edition Cities across all 20 Countries (Gedung Sate, Monas, Pura Ulun Danu,
 *    Eiffel Tower, Tokyo Tower + Mt. Fuji, Sydney Opera House, Sagrada Familia, Duomo,
 *    Big Ben + London Eye, Statue of Liberty, Pyramids of Giza, Grossmunster, etc.)
 *  - 11 International Airports with custom terminal silhouettes, rotating radar, runway
 *    approach lights, climbing jetliner & illuminated IATA code signs (CGK, DXB, JFK, etc.)
 *  - 4 World Utilities + 2 Classic Utilities (Hydro Dam, Solar Tower, Subsea Fiber,
 *    Orbital Satellite, Electric Tesla Station, Water Works)
 *  - 22 Classic Monopoly Streets (Mediterranean Ave Lighthouse to Boardwalk Casino Dome)
 *  - 4 Classic Railroads with puffing steam locomotives & line heralds
 *  - Special & Corner tiles (GO, Pay Day, Jail, Interpol/Go To Jail, Parking, Chance, Chest, Tax)
 *
 * Reactive Gameplay States:
 *  - 1..4 Houses: Lit miniature isometric villas with rising chimney smoke
 *  - Hotel (5): Twin Art-Deco luxury hotel pavilions + sweeping golden sky searchlights
 *  - Monopoly: Orbiting golden diamond aura around the isometric plinth
 *  - Mortgaged: Extinguished lights, falling night rain & flickering neon MORTGAGED seal
 */

const STYLE_ELEMENT_ID = 'property-artworks-diorama-styles';

/**
 * Injects GPU-accelerated SVG keyframe animations into <head> once so css/style.css
 * never needs to be modified.
 */
export function ensurePropertyArtworkStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ELEMENT_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = `
        @keyframes paStarTwinkle {
            0%, 100% { opacity: 0.25; transform: scale(0.85); }
            50% { opacity: 1; transform: scale(1.25); }
        }
        @keyframes paShootingStar {
            0%, 74% { transform: translate(0px, 0px); opacity: 0; }
            77% { opacity: 0.95; }
            88% { transform: translate(66px, 24px); opacity: 0; }
            100% { transform: translate(66px, 24px); opacity: 0; }
        }
        @keyframes paCloudSlow {
            0% { transform: translateX(-48px); opacity: 0; }
            15% { opacity: 0.30; }
            85% { opacity: 0.30; }
            100% { transform: translateX(132px); opacity: 0; }
        }
        @keyframes paCloudFast {
            0% { transform: translateX(-54px); opacity: 0; }
            20% { opacity: 0.20; }
            80% { opacity: 0.20; }
            100% { transform: translateX(136px); opacity: 0; }
        }
        @keyframes paSteamRise {
            0% { transform: translate(0px, 0px) scale(0.55); opacity: 0; }
            25% { opacity: 0.45; }
            100% { transform: translate(9px, -15px) scale(1.85); opacity: 0; }
        }
        @keyframes paBeaconRing {
            0% { transform: scale(0.25); opacity: 0.9; }
            80% { opacity: 0.15; }
            100% { transform: scale(1.9); opacity: 0; }
        }
        @keyframes paOrbCascade {
            0%, 100% { fill: #fde047; transform: scale(1); }
            45% { fill: #ffffff; transform: scale(1.3); }
        }
        @keyframes paFlagWave {
            0%, 100% { transform: skewY(-4deg) scaleX(1); }
            50% { transform: skewY(6deg) scaleX(0.88); }
        }
        @keyframes paPoolRipple {
            0% { transform: scale(0.45); opacity: 0.85; }
            100% { transform: scale(1.6); opacity: 0; }
        }
        @keyframes paFountainJet {
            0%, 100% { transform: scaleY(0.75); opacity: 0.68; }
            50% { transform: scaleY(1.22); opacity: 1; }
        }
        @keyframes paCarLeft {
            0% { transform: translate(0px, 0px); opacity: 0; }
            12% { opacity: 1; }
            88% { opacity: 1; }
            100% { transform: translate(40px, 19px); opacity: 0; }
        }
        @keyframes paCarRight {
            0% { transform: translate(0px, 0px); opacity: 0; }
            12% { opacity: 1; }
            88% { opacity: 1; }
            100% { transform: translate(-40px, 19px); opacity: 0; }
        }
        @keyframes paBoatGlide {
            0%, 100% { transform: translateX(-8px) translateY(0px); }
            50% { transform: translateX(9px) translateY(-1.5px); }
        }
        @keyframes paPlaneTakeoff {
            0% { transform: translate(-34px, 18px) scale(0.75); opacity: 0; }
            15% { opacity: 1; }
            85% { opacity: 1; }
            100% { transform: translate(46px, -24px) scale(1.05); opacity: 0; }
        }
        @keyframes paTrainChug {
            0%, 100% { transform: translateX(-3px); }
            50% { transform: translateX(3px); }
        }
        @keyframes paWheelSpin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
        }
        @keyframes paWindowBreath {
            0%, 100% { opacity: 0.95; }
            50% { opacity: 0.42; }
        }
        @keyframes paChimneyPuff {
            0% { transform: translate(0px, 0px) scale(0.6); opacity: 0.72; }
            100% { transform: translate(3px, -8px) scale(1.65); opacity: 0; }
        }
        @keyframes paBeamLeft {
            0%, 100% { transform: rotate(-16deg); opacity: 0.55; }
            50% { transform: rotate(18deg); opacity: 0.30; }
        }
        @keyframes paBeamRight {
            0%, 100% { transform: rotate(16deg); opacity: 0.55; }
            50% { transform: rotate(-18deg); opacity: 0.30; }
        }
        @keyframes paMonoOrbit {
            from { stroke-dashoffset: 24; }
            to { stroke-dashoffset: 0; }
        }
        @keyframes paDataFlow {
            from { stroke-dashoffset: 28; }
            to { stroke-dashoffset: 0; }
        }
        @keyframes paRainFall {
            from { transform: translate(4px, -18px); }
            to { transform: translate(-6px, 18px); }
        }
        @keyframes paNeonFlicker {
            0%, 19%, 21%, 62%, 64%, 100% { opacity: 0.96; }
            20%, 63% { opacity: 0.44; }
        }
        @keyframes paPopIn {
            0% { transform: scale(0.75) translateY(3px); opacity: 0; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
        }

        .pa-star-1 { transform-box: fill-box; transform-origin: center; animation: paStarTwinkle 2.6s ease-in-out infinite; }
        .pa-star-2 { transform-box: fill-box; transform-origin: center; animation: paStarTwinkle 3.4s ease-in-out 1.1s infinite; }
        .pa-shoot { animation: paShootingStar 5.2s ease-out infinite; }
        .pa-cloud-1 { animation: paCloudSlow 12s linear infinite; }
        .pa-cloud-2 { animation: paCloudFast 16s linear 4s infinite; }
        .pa-steam-1 { transform-box: fill-box; transform-origin: center; animation: paSteamRise 3.2s ease-out infinite; }
        .pa-steam-2 { transform-box: fill-box; transform-origin: center; animation: paSteamRise 3.2s ease-out 1.6s infinite; }
        .pa-beacon-1 { transform-box: fill-box; transform-origin: center; animation: paBeaconRing 2.6s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
        .pa-beacon-2 { transform-box: fill-box; transform-origin: center; animation: paBeaconRing 2.6s cubic-bezier(0.16, 1, 0.3, 1) 1.3s infinite; }
        .pa-orb { transform-box: fill-box; transform-origin: center; animation: paOrbCascade 1.8s ease-in-out infinite; }
        .pa-flag { transform-box: fill-box; transform-origin: left center; animation: paFlagWave 1.5s ease-in-out infinite; }
        .pa-ripple-1 { transform-box: fill-box; transform-origin: center; animation: paPoolRipple 2.2s ease-out infinite; }
        .pa-ripple-2 { transform-box: fill-box; transform-origin: center; animation: paPoolRipple 2.2s ease-out 1.1s infinite; }
        .pa-fountain { transform-box: fill-box; transform-origin: bottom center; animation: paFountainJet 0.95s ease-in-out infinite; }
        .pa-car-l { animation: paCarLeft 3.8s linear infinite; }
        .pa-car-r { animation: paCarRight 4.4s linear 1.4s infinite; }
        .pa-boat { animation: paBoatGlide 4.2s ease-in-out infinite; }
        .pa-plane { animation: paPlaneTakeoff 3.6s ease-in-out infinite; }
        .pa-train { animation: paTrainChug 1.6s ease-in-out infinite; }
        .pa-spin { transform-box: fill-box; transform-origin: center; animation: paWheelSpin 9s linear infinite; }
        .pa-spin-fast { transform-box: fill-box; transform-origin: center; animation: paWheelSpin 3.2s linear infinite; }
        .pa-win-a { animation: paWindowBreath 3.2s ease-in-out infinite; }
        .pa-win-b { animation: paWindowBreath 4.1s ease-in-out 1.5s infinite; }
        .pa-smoke { transform-box: fill-box; transform-origin: center; animation: paChimneyPuff 2.1s ease-out infinite; }
        .pa-beam-l { transform-origin: 23px 68px; animation: paBeamLeft 3.4s ease-in-out infinite; }
        .pa-beam-r { transform-origin: 97px 68px; animation: paBeamRight 3.8s ease-in-out infinite; }
        .pa-mono-ring { stroke-dasharray: 6 6; animation: paMonoOrbit 1.4s linear infinite; }
        .pa-flow { stroke-dasharray: 7 7; animation: paDataFlow 1.2s linear infinite; }
        .pa-rain { animation: paRainFall 0.75s linear infinite; }
        .pa-neon { animation: paNeonFlicker 3.5s infinite; }
        .pa-pop { transform-origin: center bottom; animation: paPopIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    `;
    document.head.appendChild(style);
}

function normalizeSlug(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
}

// ============================================================================
// Reusable Architectural & Diorama Primitives
// ============================================================================

function renderBackdrop(kind, accentHex, mortgaged) {
    if (kind === 'volcano') {
        return `
            ${!mortgaged ? `
                <circle class="pa-steam-1" cx="38" cy="42" r="3.6" fill="#cbd5e1"/>
                <circle class="pa-steam-2" cx="40" cy="42" r="3.0" fill="#e2e8f0"/>
            ` : ''}
            <path d="M0 68 L16 47 L31 43 L45 43 L58 52 L78 45 L97 39 L120 55 L120 76 L0 76 Z" fill="#132242" stroke="${accentHex}" stroke-opacity="0.25" stroke-width="0.7"/>
            <path d="M0 72 L24 56 L48 61 L72 52 L102 58 L120 66 L120 80 L0 80 Z" fill="#0c172e"/>
        `;
    }
    if (kind === 'fuji') {
        return `
            <circle cx="92" cy="24" r="9" fill="#fda4af" opacity="${mortgaged ? '0.18' : '0.45'}"/>
            <path d="M4 72 L30 39 L40 39 L66 72 Z" fill="#172554" stroke="#93c5fd" stroke-opacity="0.3" stroke-width="0.7"/>
            <polygon points="30,39 40,39 46,47 41,46 37,49 33,46 25,47" fill="#f8fafc" opacity="0.9"/>
            <path d="M0 73 L22 61 L55 66 L88 57 L120 68 L120 80 L0 80 Z" fill="#0b152b"/>
        `;
    }
    if (kind === 'alps') {
        return `
            <polygon points="0,72 20,38 38,56 56,31 76,55 96,35 120,66 120,78 0,78" fill="#162647" stroke="#bae6fd" stroke-opacity="0.28" stroke-width="0.7"/>
            <polygon points="20,38 26,48 20,46 14,48" fill="#f1f5f9" opacity="0.88"/>
            <polygon points="56,31 63,43 56,40 49,43" fill="#f8fafc" opacity="0.92"/>
            <polygon points="96,35 103,46 96,43 89,46" fill="#f1f5f9" opacity="0.88"/>
        `;
    }
    if (kind === 'desert') {
        return `
            <circle cx="92" cy="24" r="10" fill="#fde047" opacity="${mortgaged ? '0.15' : '0.35'}"/>
            <path d="M0 70 Q30 56 60 64 T120 60 L120 80 L0 80 Z" fill="#451a03" opacity="0.75"/>
            <path d="M0 74 Q42 63 82 70 T120 68 L120 82 L0 82 Z" fill="#78350f" opacity="0.55"/>
        `;
    }
    if (kind === 'harbor') {
        return `
            <path d="M0 64 L18 55 L42 60 L78 52 L106 58 L120 63 L120 76 L0 76 Z" fill="#0f1d38"/>
            <rect x="0" y="65" width="120" height="16" fill="#072f49" opacity="0.7"/>
            <line x1="8" y1="69" x2="112" y2="69" stroke="#38bdf8" stroke-opacity="0.25" stroke-width="0.7" stroke-dasharray="6 4"/>
        `;
    }
    if (kind === 'metropolis') {
        return `
            <g fill="#0e1b34" stroke="#475569" stroke-opacity="0.25" stroke-width="0.5">
                <rect x="10" y="46" width="11" height="28"/>
                <rect x="23" y="39" width="10" height="35"/>
                <rect x="86" y="41" width="11" height="33"/>
                <rect x="99" y="48" width="10" height="26"/>
            </g>
        `;
    }
    return `
        <path d="M0 70 L24 54 L50 61 L78 50 L104 58 L120 65 L120 78 L0 78 Z" fill="#0e1b35"/>
    `;
}

function renderGroundPad(surface, padStroke, mortgaged) {
    let innerFill = '#0f292e';
    let detail = '';
    if (surface === 'water' || surface === 'canal') {
        innerFill = '#083344';
        detail = `
            <polygon points="60,109 16,87.5 60,67 104,87.5" fill="#0369a1" opacity="0.48"/>
            ${!mortgaged ? `<ellipse class="pa-ripple-1" cx="60" cy="94" rx="14" ry="4.5" fill="none" stroke="#7dd3fc" stroke-opacity="0.45" stroke-width="0.7"/>` : ''}
        `;
    } else if (surface === 'desert') {
        innerFill = '#451a03';
        detail = `<polygon points="60,108 18,87.5 60,68 102,87.5" fill="#92400e" opacity="0.45"/>`;
    } else if (surface === 'snow') {
        innerFill = '#1e293b';
        detail = `<polygon points="60,108 18,87.5 60,68 102,87.5" fill="#cbd5e1" opacity="0.22"/>`;
    } else if (surface === 'runway') {
        innerFill = '#111827';
        detail = `
            <line x1="20" y1="93" x2="98" y2="79" stroke="#334155" stroke-width="7" stroke-linecap="round"/>
            <line x1="22" y1="93" x2="96" y2="79" stroke="#facc15" stroke-width="1.1" stroke-dasharray="4 3"/>
        `;
    } else if (surface === 'plaza') {
        innerFill = '#0f2f2a';
        detail = `
            <polygon points="60,108 47,102 54,82 66,82 73,102" fill="#1e293b"/>
            <polygon points="60,105 53,101 57,85 63,85 67,101" fill="#0284c7"/>
        `;
    }
    return `
        <polygon points="60,114 6,88 60,64 114,88" fill="#16243d" stroke="${padStroke}" stroke-width="1.4" stroke-opacity="0.88"/>
        <polygon points="60,109 15,87.5 60,66.5 105,87.5" fill="${innerFill}"/>
        ${detail}
    `;
}

function renderMiniHouse(cx, cy, winFill, delay = '0s') {
    return `
        <g class="pa-pop">
            <circle class="pa-smoke" style="animation-delay:${delay}" cx="${cx + 3}" cy="${cy - 8.5}" r="1.4" fill="#e2e8f0"/>
            <polygon points="${cx},${cy + 4} ${cx - 6},${cy + 1} ${cx - 6},${cy - 5} ${cx},${cy - 2}" fill="#e2e8f0" stroke="#0f172a" stroke-width="0.6"/>
            <polygon points="${cx},${cy + 4} ${cx + 6},${cy + 1} ${cx + 6},${cy - 5} ${cx},${cy - 2}" fill="#cbd5e1" stroke="#0f172a" stroke-width="0.6"/>
            <rect x="${cx + 2}" y="${cy - 8}" width="1.7" height="3" fill="#9f1239"/>
            <polygon points="${cx},${cy - 8.5} ${cx - 7},${cy - 4.5} ${cx},${cy - 1} ${cx + 7},${cy - 4.5}" fill="#10b981" stroke="#6ee7b7" stroke-width="0.5"/>
            <rect class="pa-win-a" x="${cx - 4}" y="${cy - 3.2}" width="2" height="2.4" rx="0.4" fill="${winFill}"/>
            <rect class="pa-win-b" x="${cx + 2}" y="${cy - 3.2}" width="2" height="2.4" rx="0.4" fill="${winFill}"/>
        </g>
    `;
}

function renderHotelOverlay(uid) {
    return `
        <g class="pa-pop">
            <polygon class="pa-beam-l" points="23,68 8,2 38,2" fill="url(#beam_${uid})"/>
            <polygon class="pa-beam-r" points="97,68 82,2 112,2" fill="url(#beam_${uid})"/>
            <rect x="13" y="72" width="17" height="13" rx="1" fill="#fef3c7" stroke="#78350f" stroke-width="0.7"/>
            <polygon points="11,72 21.5,66 32,72" fill="#d97706" stroke="#fde68a" stroke-width="0.6"/>
            <rect class="pa-win-a" x="15.5" y="75" width="2.8" height="3.2" fill="#f59e0b"/>
            <rect class="pa-win-b" x="20" y="75" width="2.8" height="3.2" fill="#f59e0b"/>
            <rect class="pa-win-a" x="24.5" y="75" width="2.8" height="3.2" fill="#f59e0b"/>
            <rect x="90" y="72" width="17" height="13" rx="1" fill="#fef3c7" stroke="#78350f" stroke-width="0.7"/>
            <polygon points="88,72 98.5,66 109,72" fill="#d97706" stroke="#fde68a" stroke-width="0.6"/>
            <rect class="pa-win-b" x="92.5" y="75" width="2.8" height="3.2" fill="#f59e0b"/>
            <rect class="pa-win-a" x="97" y="75" width="2.8" height="3.2" fill="#f59e0b"/>
            <rect class="pa-win-b" x="101.5" y="75" width="2.8" height="3.2" fill="#f59e0b"/>
        </g>
    `;
}

function renderMortgagedOverlay() {
    return `
        <rect width="120" height="120" fill="#020617" opacity="0.48"/>
        <g class="pa-rain" stroke="#94a3b8" stroke-width="0.65" stroke-opacity="0.48" stroke-linecap="round">
            <line x1="18" y1="10" x2="12" y2="24"/><line x1="44" y1="6" x2="38" y2="20"/>
            <line x1="70" y1="14" x2="64" y2="28"/><line x1="96" y1="8" x2="90" y2="22"/>
            <line x1="28" y1="46" x2="22" y2="60"/><line x1="58" y1="48" x2="52" y2="62"/>
            <line x1="86" y1="42" x2="80" y2="56"/><line x1="108" y1="52" x2="102" y2="66"/>
            <line x1="24" y1="80" x2="18" y2="94"/><line x1="76" y1="82" x2="70" y2="96"/>
        </g>
        <g class="pa-neon" transform="translate(60, 62) rotate(-15)">
            <rect x="-42" y="-9.5" width="84" height="19" rx="4" fill="#450a0a" fill-opacity="0.92" stroke="#fb7185" stroke-width="1.4"/>
            <text x="0" y="3.5" text-anchor="middle" fill="#fecdd3" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="800" letter-spacing="1">MORTGAGED</text>
        </g>
    `;
}

function renderBeacon(cx, cy, mortgaged, color = '#fde047') {
    if (mortgaged) return `<circle cx="${cx}" cy="${cy}" r="1.6" fill="#475569"/>`;
    return `
        <circle class="pa-beacon-1" cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${color}" stroke-width="0.85"/>
        <circle class="pa-beacon-2" cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${color}" stroke-width="0.65"/>
        <circle class="pa-orb" cx="${cx}" cy="${cy}" r="1.8" fill="#ffffff"/>
    `;
}

function renderFountain(cx, cy, mortgaged) {
    if (mortgaged) return '';
    return `
        <ellipse class="pa-ripple-1" cx="${cx}" cy="${cy}" rx="4.2" ry="1.8" fill="none" stroke="#bae6fd" stroke-width="0.7"/>
        <ellipse class="pa-ripple-2" cx="${cx}" cy="${cy}" rx="4.2" ry="1.8" fill="none" stroke="#7dd3fc" stroke-width="0.6"/>
        <g class="pa-fountain">
            <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 6.5}" stroke="#e0f2fe" stroke-width="1.2" stroke-linecap="round"/>
            <circle cx="${cx}" cy="${cy - 7.5}" r="0.9" fill="#ffffff"/>
        </g>
    `;
}

function renderTrees(pairs = [[34, 83], [86, 83]]) {
    return pairs.map(([x, y]) => `
        <circle cx="${x}" cy="${y}" r="2.8" fill="#059669"/>
        <circle cx="${x}" cy="${y - 2}" r="1.9" fill="#34d399"/>
    `).join('');
}

function renderBoulevardTraffic(mortgaged, mode = 'cars') {
    if (mortgaged) return '';
    if (mode === 'boat') {
        return `
            <g class="pa-boat">
                <polygon points="48,96 64,96 61,99 51,99" fill="#f8fafc" stroke="#0f172a" stroke-width="0.5"/>
                <polygon points="56,89 56,95.5 62,95" fill="#fde68a" opacity="0.9"/>
            </g>
        `;
    }
    return `
        <g class="pa-car-l">
            <circle cx="15" cy="91.5" r="1.15" fill="#fde047"/>
            <circle cx="17.2" cy="92.5" r="0.85" fill="#fef08a"/>
        </g>
        <g class="pa-car-r">
            <circle cx="105" cy="91.5" r="1.15" fill="#fb7185"/>
            <circle cx="102.8" cy="92.5" r="0.85" fill="#fda4af"/>
        </g>
    `;
}

function composeDiorama({
    uid,
    accentHex = '#38bdf8',
    backdrop = 'hills',
    surface = 'grass',
    traffic = 'cars',
    houses = 0,
    mortgaged = false,
    monopoly = false,
    allowBuildings = true,
    landmarkSvg = ''
}) {
    const isHotel = allowBuildings && houses >= 5 && !mortgaged;
    const isMonopoly = (monopoly || (allowBuildings && houses > 0)) && !mortgaged;
    const winFill = mortgaged ? '#334155' : (isHotel ? '#fef08a' : '#fde68a');
    const horizonColor = mortgaged ? '#334155' : (isHotel || isMonopoly ? '#f59e0b' : accentHex);
    const padStroke = mortgaged ? '#64748b' : (isMonopoly || isHotel ? '#fbbf24' : accentHex);

    const housePlots = (allowBuildings && !mortgaged && houses > 0 && houses < 5) ? [
        houses >= 1 ? renderMiniHouse(27, 89, winFill, '0s') : '',
        houses >= 2 ? renderMiniHouse(93, 89, winFill, '0.6s') : '',
        houses >= 3 ? renderMiniHouse(41, 96, winFill, '1.1s') : '',
        houses >= 4 ? renderMiniHouse(79, 96, winFill, '1.6s') : ''
    ].join('') : '';

    return `
        <svg viewBox="0 0 120 120" class="w-full h-full select-none" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="sky_${uid}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#050a18"/>
                    <stop offset="58%" stop-color="#101c38"/>
                    <stop offset="100%" stop-color="${horizonColor}" stop-opacity="0.48"/>
                </linearGradient>
                <linearGradient id="beam_${uid}" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stop-color="#fde047" stop-opacity="0.65"/>
                    <stop offset="100%" stop-color="#fde047" stop-opacity="0"/>
                </linearGradient>
                <linearGradient id="shoot_${uid}" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stop-color="#fde047" stop-opacity="0"/>
                    <stop offset="100%" stop-color="#fef9c3" stop-opacity="0.95"/>
                </linearGradient>
            </defs>

            <rect width="120" height="120" fill="url(#sky_${uid})"/>

            <circle class="pa-star-1" cx="18" cy="15" r="0.95" fill="#fef9c3"/>
            <circle class="pa-star-2" cx="38" cy="10" r="0.85" fill="#bae6fd"/>
            <circle class="pa-star-1" cx="84" cy="12" r="1.05" fill="#fef9c3"/>
            <circle class="pa-star-2" cx="104" cy="20" r="0.9" fill="#bae6fd"/>
            ${!mortgaged ? `<line class="pa-shoot" x1="12" y1="8" x2="24" y2="12.5" stroke="url(#shoot_${uid})" stroke-width="1.2" stroke-linecap="round"/>` : ''}

            ${renderBackdrop(backdrop, accentHex, mortgaged)}

            <g class="pa-cloud-1" fill="#e2e8f0">
                <ellipse cx="18" cy="34" rx="10" ry="2.5"/>
                <ellipse cx="23" cy="33" rx="6" ry="2"/>
            </g>
            <g class="pa-cloud-2" fill="#cbd5e1">
                <ellipse cx="14" cy="48" rx="13" ry="2.2"/>
            </g>

            ${isMonopoly ? `<polygon class="pa-mono-ring" points="60,116.5 3,88 60,61.5 117,88" fill="none" stroke="#fbbf24" stroke-width="1.3"/>` : ''}
            ${renderGroundPad(surface, padStroke, mortgaged)}

            ${landmarkSvg}
            ${renderBoulevardTraffic(mortgaged, traffic)}
            ${isHotel ? renderHotelOverlay(uid) : ''}
            ${housePlots}
            ${mortgaged ? renderMortgagedOverlay() : ''}
        </svg>
    `;
}

// ============================================================================
// 47 World Edition City Landmark Builders (20 Countries)
// ============================================================================

const CITY_LANDMARKS = {
    // --- VIETNAM ---
    da_nang: ({ win, m }) => ({
        backdrop: 'hills', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Golden Bridge (Cau Vang) + Stone Hands -->
            <path d="M22 68 Q60 50 98 68" fill="none" stroke="#fbbf24" stroke-width="3.6" stroke-linecap="round"/>
            <path d="M22 66 Q60 48 98 66" fill="none" stroke="#fef08a" stroke-width="1.1"/>
            <path d="M35 84 L35 64 C32 59 41 59 39 64 L39 84 Z" fill="#94a3b8" stroke="#334155" stroke-width="0.6"/>
            <path d="M81 84 L81 64 C79 59 88 59 85 64 L85 84 Z" fill="#94a3b8" stroke="#334155" stroke-width="0.6"/>
            <!-- Dragon Bridge Arch Glow -->
            <path d="M28 80 Q44 70 60 80 T92 80" fill="none" stroke="#f59e0b" stroke-width="2"/>
            ${renderBeacon(60, 56, m, '#fde047')}
        `
    }),
    hanoi: ({ win, m }) => ({
        backdrop: 'hills', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Hoan Kiem Turtle Tower (Thap Rua) & Red The Huc Bridge -->
            <path d="M18 89 Q36 81 50 86" fill="none" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round"/>
            <ellipse cx="60" cy="84" rx="16" ry="5" fill="#15803d"/>
            <rect x="52" y="66" width="16" height="16" fill="#fef3c7" stroke="#78350f" stroke-width="0.7"/>
            <polygon points="49,66 60,61 71,66" fill="#b91c1c"/>
            <rect x="54" y="56" width="12" height="10" fill="#fde68a" stroke="#78350f" stroke-width="0.6"/>
            <polygon points="51,56 60,51 69,56" fill="#b91c1c"/>
            <rect x="56.5" y="48" width="7" height="8" fill="#fef3c7"/>
            <polygon points="54,48 60,42 66,48" fill="#dc2626" stroke="#fde047" stroke-width="0.5"/>
            <rect class="pa-win-a" x="58.5" y="71" width="3" height="6" rx="1.2" fill="${win}"/>
            ${renderBeacon(60, 41, m)}
        `
    }),

    // --- INDONESIA ---
    bandung: ({ win, winOp, m }) => {
        const orbs = [26.5, 23.8, 21.1, 18.4, 15.7, 13.0].map((cy, idx) =>
            `<circle class="${m ? '' : 'pa-orb'}" style="animation-delay:${(idx * 0.18).toFixed(2)}s" cx="60" cy="${cy}" r="1.4" fill="#fde047" stroke="#92400e" stroke-width="0.45"/>`
        ).join('');
        return {
            backdrop: 'volcano', surface: 'plaza', traffic: 'cars',
            svg: `
                ${renderBeacon(60, 18, m)}
                <g>
                    <rect x="22" y="58" width="76" height="22" rx="1" fill="#f1f5f9" stroke="#1e293b" stroke-width="0.8"/>
                    <line x1="21" y1="68" x2="99" y2="68" stroke="#94a3b8" stroke-width="0.8"/>
                    <polygon points="18,58 30,48 90,48 102,58" fill="#e11d48" stroke="#fbbf24" stroke-width="0.65"/>
                    ${[26, 32, 38, 78.4, 84.4, 90.4].map((x, idx) => `
                        <rect class="${idx % 2 === 0 ? 'pa-win-a' : 'pa-win-b'}" x="${x}" y="61" width="3.4" height="4.5" rx="0.6" fill="${win}" opacity="${winOp}"/>
                        <path d="M${x} 78 L${x} 72.5 A1.8 1.8 0 0 1 ${x + 3.6} 72.5 L${x + 3.6} 78 Z" fill="${win}" opacity="${winOp}"/>
                    `).join('')}
                    <rect x="46" y="53" width="28" height="28" rx="1" fill="#ffffff" stroke="#334155" stroke-width="0.85"/>
                    <path d="M54 81 L54 70 A6 6 0 0 1 66 70 L66 81 Z" fill="#1e293b" stroke="#fbbf24" stroke-width="0.8"/>
                    <path class="pa-win-a" d="M56.2 81 L56.2 71 A3.8 3.8 0 0 1 63.8 71 L63.8 81 Z" fill="${win}" opacity="${winOp}"/>
                    <polygon points="43,53 50,46 70,46 77,53" fill="#be123c" stroke="#fbbf24" stroke-width="0.6"/>
                    <rect x="50" y="40" width="20" height="6" fill="#f1f5f9" stroke="#334155" stroke-width="0.7"/>
                    <polygon points="47,40 53,34 67,34 73,40" fill="#be123c" stroke="#fbbf24" stroke-width="0.6"/>
                    <rect x="54" y="30" width="12" height="4" fill="#f8fafc" stroke="#334155" stroke-width="0.6"/>
                    <polygon points="51,30 60,26.5 69,30" fill="#e11d48" stroke="#fde047" stroke-width="0.65"/>
                    <line x1="60" y1="8.5" x2="60" y2="27.5" stroke="#fde047" stroke-width="1.5" stroke-linecap="round"/>
                    ${orbs}
                    <polygon points="60,6.5 58.4,10 61.6,10" fill="#fef08a"/>
                </g>
                ${!m ? `
                    <line x1="41" y1="71" x2="41" y2="84" stroke="#cbd5e1" stroke-width="0.8"/>
                    <g class="pa-flag">
                        <rect x="41.4" y="71.2" width="5.5" height="1.9" fill="#ef4444"/>
                        <rect x="41.4" y="73.1" width="5.5" height="1.9" fill="#f8fafc"/>
                    </g>
                ` : ''}
                ${renderTrees([[35, 82.5], [85, 82.5]])}
                ${renderFountain(60, 96, m)}
            `
        };
    },
    bali: ({ win, m }) => ({
        backdrop: 'volcano', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Pura Ulun Danu 5-Tier Meru Pagoda & Split Candi Bentar Gate -->
            <ellipse cx="60" cy="84" rx="19" ry="5.5" fill="#14532d" stroke="#fbbf24" stroke-width="0.6"/>
            <rect x="53" y="72" width="14" height="10" fill="#78350f" stroke="#fbbf24" stroke-width="0.6"/>
            ${[[46, 72, 28], [48, 64, 24], [50, 56, 20], [52.5, 48, 15], [55, 40, 10]].map(([x, y, w]) => `
                <polygon points="${x - 3},${y} ${x + 3},${y - 5} ${x + w - 3},${y - 5} ${x + w + 3},${y}" fill="#1e293b" stroke="#f59e0b" stroke-width="0.6"/>
            `).join('')}
            <line x1="60" y1="29" x2="60" y2="35" stroke="#fde047" stroke-width="1.3"/>
            <!-- Split Candi Bentar Gate -->
            <polygon points="28,88 35,88 35,66 31,72 28,76" fill="#9a3412" stroke="#fdba74" stroke-width="0.5"/>
            <polygon points="92,88 85,88 85,66 89,72 92,76" fill="#9a3412" stroke="#fdba74" stroke-width="0.5"/>
            <rect class="pa-win-a" x="58" y="75" width="4" height="6" fill="${win}"/>
            ${renderBeacon(60, 29, m)}
        `
    }),
    jakarta: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Monas Marble Obelisk & Blazing Gold Flame + Bundaran HI Fountain -->
            <polygon points="44,82 76,82 70,74 50,74" fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>
            <polygon points="40,74 80,74 72,67 48,67" fill="#f8fafc" stroke="#64748b" stroke-width="0.7"/>
            <polygon points="56.5,67 63.5,67 61.8,24 58.2,24" fill="#f1f5f9" stroke="#94a3b8" stroke-width="0.6"/>
            <rect x="55.5" y="22" width="9" height="2.6" rx="0.6" fill="#fbbf24"/>
            <path d="M60 12 C64 16 63.5 20 60 22 C56.5 20 56 16 60 12 Z" fill="#fde047" stroke="#f59e0b" stroke-width="0.6"/>
            ${renderBeacon(60, 16, m, '#fde047')}
            <rect x="27" y="54" width="10" height="24" rx="1" fill="#1e3a8a" stroke="#38bdf8" stroke-width="0.5"/>
            <rect class="pa-win-a" x="29" y="57" width="6" height="2" fill="${win}"/>
            <rect class="pa-win-b" x="29" y="62" width="6" height="2" fill="${win}"/>
            <rect x="83" y="50" width="10" height="28" rx="1" fill="#1e3a8a" stroke="#38bdf8" stroke-width="0.5"/>
            <rect class="pa-win-b" x="85" y="54" width="6" height="2" fill="${win}"/>
            <rect class="pa-win-a" x="85" y="59" width="6" height="2" fill="${win}"/>
            ${renderFountain(60, 96, m)}
        `
    }),

    // --- INDIA ---
    bengaluru: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Vidhana Soudha Neo-Dravidian Domes & Tech Towers -->
            <rect x="24" y="60" width="72" height="20" fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>
            <rect x="44" y="52" width="32" height="28" fill="#f8fafc" stroke="#334155" stroke-width="0.7"/>
            <path d="M49 52 C49 36 71 36 71 52 Z" fill="#f59e0b" stroke="#fef08a" stroke-width="0.7"/>
            <path d="M28 60 C28 51 38 51 38 60 Z" fill="#d97706"/>
            <path d="M82 60 C82 51 92 51 92 60 Z" fill="#d97706"/>
            ${[48, 54, 60, 66, 72].map(x => `<line x1="${x}" y1="56" x2="${x}" y2="79" stroke="#94a3b8" stroke-width="1.2"/>`).join('')}
            <rect class="pa-win-a" x="30" y="65" width="8" height="6" fill="${win}"/>
            <rect class="pa-win-b" x="82" y="65" width="8" height="6" fill="${win}"/>
            ${renderBeacon(60, 36, m)}
            ${renderTrees([[36, 84], [84, 84]])}
        `
    }),
    mumbai: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Gateway of India Basalt Arch -->
            <rect x="30" y="46" width="60" height="36" fill="#d97706" stroke="#78350f" stroke-width="0.8"/>
            <rect x="28" y="42" width="64" height="5" fill="#f59e0b" stroke="#fef3c7" stroke-width="0.6"/>
            <path d="M48 82 L48 61 A12 12 0 0 1 72 61 L72 82 Z" fill="#082f49" stroke="#fde68a" stroke-width="0.9"/>
            <path class="pa-win-a" d="M35 82 L35 68 A4.5 4.5 0 0 1 44 68 L44 82 Z" fill="${win}"/>
            <path class="pa-win-b" d="M76 82 L76 68 A4.5 4.5 0 0 1 85 68 L85 82 Z" fill="${win}"/>
            ${[32, 46, 74, 88].map(x => `<polygon points="${x - 2},42 ${x},33 ${x + 2},42" fill="#fbbf24"/>`).join('')}
            ${renderBeacon(60, 36, m)}
        `
    }),

    // --- EGYPT ---
    luxor: ({ win, m }) => ({
        backdrop: 'desert', surface: 'desert', traffic: 'cars',
        svg: `
            <!-- Luxor Temple Pylons & Twin Obelisks -->
            <polygon points="24,82 48,82 44,48 28,48" fill="#d97706" stroke="#78350f" stroke-width="0.8"/>
            <polygon points="72,82 96,82 92,48 76,48" fill="#d97706" stroke="#78350f" stroke-width="0.8"/>
            <rect x="50" y="58" width="20" height="24" fill="#92400e"/>
            <rect class="pa-win-a" x="55" y="64" width="10" height="18" fill="${win}"/>
            <!-- Twin Golden-Tipped Obelisks -->
            <polygon points="35,84 39,84 38,26 36,26" fill="#fde68a" stroke="#92400e" stroke-width="0.5"/>
            <polygon points="35.5,26 37,20 38.5,26" fill="#fef08a"/>
            <polygon points="81,84 85,84 84,30 82,30" fill="#fde68a" stroke="#92400e" stroke-width="0.5"/>
            <polygon points="81.5,30 83,24 84.5,30" fill="#fef08a"/>
            ${renderBeacon(37, 20, m)}
        `
    }),
    cairo: ({ m }) => ({
        backdrop: 'desert', surface: 'desert', traffic: 'cars',
        svg: `
            <!-- Great Pyramids of Giza & Golden Capstone -->
            <polygon points="16,84 44,46 62,84" fill="#b45309" stroke="#fde68a" stroke-width="0.6"/>
            <polygon points="44,46 62,84 72,80" fill="#78350f"/>
            <polygon points="42,86 72,34 96,86" fill="#d97706" stroke="#fde047" stroke-width="0.7"/>
            <polygon points="72,34 96,86 106,81" fill="#92400e"/>
            <polygon points="67.5,42 72,34 76.5,42" fill="#fef08a"/>
            <!-- Sphinx -->
            <rect x="26" y="83" width="16" height="5" rx="2" fill="#f59e0b"/>
            <circle cx="41" cy="80" r="3.2" fill="#fbbf24"/>
            ${renderBeacon(72, 34, m)}
        `
    }),

    // --- MEXICO ---
    cancun: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Chichen Itza El Castillo Stepped Mayan Pyramid -->
            ${[[26, 80, 68, 6], [32, 74, 56, 6], [38, 68, 44, 6], [44, 62, 32, 6], [49, 56, 22, 6]].map(([x, y, w, h]) =>
            `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d6d3d1" stroke="#57534e" stroke-width="0.6"/>`
        ).join('')}
            <polygon points="53,86 67,86 63,56 57,56" fill="#a8a29e" stroke="#44403c" stroke-width="0.5"/>
            <rect x="53" y="47" width="14" height="9" fill="#e7e5e4" stroke="#57534e" stroke-width="0.6"/>
            <rect class="pa-win-a" x="58" y="50" width="4" height="6" fill="${win}"/>
            ${renderBeacon(60, 44, m, '#34d399')}
            ${renderTrees([[22, 85], [98, 85]])}
        `
    }),
    mexico_city: ({ win, m }) => ({
        backdrop: 'volcano', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Palacio de Bellas Artes Golden Dome & Angel of Independence -->
            <rect x="22" y="64" width="42" height="17" fill="#f8fafc" stroke="#475569" stroke-width="0.7"/>
            <path d="M29 64 C29 49 57 49 57 64 Z" fill="#f59e0b" stroke="#fde047" stroke-width="0.7"/>
            <rect class="pa-win-a" x="28" y="69" width="8" height="7" fill="${win}"/>
            <rect class="pa-win-b" x="48" y="69" width="8" height="7" fill="${win}"/>
            <!-- Angel Column -->
            <rect x="78" y="76" width="14" height="8" fill="#e2e8f0" stroke="#475569" stroke-width="0.6"/>
            <rect x="83" y="34" width="4" height="42" fill="#cbd5e1" stroke="#475569" stroke-width="0.5"/>
            <polygon points="85,23 80,31 90,31" fill="#fde047"/>
            <circle cx="85" cy="24" r="2.2" fill="#fef08a"/>
            ${renderBeacon(85, 23, m)}
        `
    }),

    // --- BRAZIL ---
    rio_de_janeiro: ({ m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Corcovado Peak + Christ the Redeemer + Sugarloaf -->
            <path d="M26 88 L46 44 L68 88 Z" fill="#14532d" stroke="#4ade80" stroke-opacity="0.35" stroke-width="0.7"/>
            <path d="M64 88 Q82 54 98 88 Z" fill="#166534"/>
            <!-- Christ Statue -->
            <rect x="44.3" y="28" width="3.4" height="16" rx="1" fill="#f8fafc"/>
            <rect x="37" y="31" width="18" height="2.6" rx="1" fill="#f8fafc"/>
            <circle cx="46" cy="25.8" r="2.1" fill="#ffffff"/>
            <!-- Cable Car Line -->
            <line x1="55" y1="62" x2="82" y2="66" stroke="#fde047" stroke-width="0.6" stroke-dasharray="2 2"/>
            ${renderBeacon(46, 26, m, '#fef08a')}
        `
    }),
    sao_paulo: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'water', traffic: 'cars',
        svg: `
            <!-- Octavio Frias X-Pylon Cable-Stayed Bridge & Skyscrapers -->
            <rect x="20" y="42" width="12" height="36" fill="#1e293b" stroke="#64748b" stroke-width="0.6"/>
            <rect class="pa-win-a" x="23" y="47" width="6" height="2" fill="${win}"/>
            <rect class="pa-win-b" x="23" y="54" width="6" height="2" fill="${win}"/>
            <rect x="88" y="38" width="13" height="40" fill="#1e293b" stroke="#64748b" stroke-width="0.6"/>
            <rect class="pa-win-b" x="91" y="44" width="7" height="2" fill="${win}"/>
            <!-- X Pylon -->
            <line x1="48" y1="86" x2="68" y2="30" stroke="#facc15" stroke-width="3" stroke-linecap="round"/>
            <line x1="72" y1="86" x2="52" y2="30" stroke="#eab308" stroke-width="3" stroke-linecap="round"/>
            ${[26, 34, 42, 78, 86, 94].map(x => `<line x1="60" y1="38" x2="${x}" y2="78" stroke="#fde047" stroke-opacity="0.65" stroke-width="0.7"/>`).join('')}
            <line x1="18" y1="78" x2="102" y2="78" stroke="#e2e8f0" stroke-width="2.4"/>
            ${renderBeacon(60, 29, m)}
        `
    }),

    // --- TURKEY ---
    antalya: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Hadrian's Triple Roman Gate & Yivli Minare -->
            <rect x="24" y="56" width="54" height="26" fill="#f1f5f9" stroke="#475569" stroke-width="0.8"/>
            <rect x="22" y="52" width="58" height="4.5" fill="#fbbf24"/>
            ${[29, 46, 63].map((x, i) => `<path class="${i === 1 ? 'pa-win-a' : 'pa-win-b'}" d="M${x} 82 L${x} 66 A5 5 0 0 1 ${x + 10} 66 L${x + 10} 82 Z" fill="${win}"/>`).join('')}
            <!-- Fluted Minaret -->
            <rect x="86" y="32" width="6" height="50" fill="#dc2626" stroke="#fca5a5" stroke-width="0.5"/>
            <polygon points="85,32 89,22 93,32" fill="#38bdf8"/>
            ${renderBeacon(89, 22, m)}
        `
    }),
    istanbul: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Hagia Sophia Grand Dome & 4 Slender Minarets -->
            <rect x="34" y="58" width="52" height="24" fill="#fde68a" stroke="#92400e" stroke-width="0.7"/>
            <path d="M40 58 C40 36 80 36 80 58 Z" fill="#ef4444" stroke="#fde047" stroke-width="0.8"/>
            <path d="M28 66 C28 55 42 55 42 66 Z" fill="#dc2626"/>
            <path d="M78 66 C78 55 92 55 92 66 Z" fill="#dc2626"/>
            ${[24, 36, 84, 96].map(x => `
                <rect x="${x - 1.6}" y="28" width="3.2" height="54" fill="#f8fafc" stroke="#475569" stroke-width="0.5"/>
                <polygon points="${x - 2.4},28 ${x},19 ${x + 2.4},28" fill="#ef4444"/>
            `).join('')}
            <rect class="pa-win-a" x="54" y="64" width="12" height="12" rx="6" fill="${win}"/>
            ${renderBeacon(60, 35, m)}
        `
    }),

    // --- POLAND ---
    krakow: ({ win, m }) => ({
        backdrop: 'hills', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- St. Mary's Asymmetric Brick Gothic Towers & Cloth Hall -->
            <rect x="24" y="66" width="42" height="16" fill="#fef3c7" stroke="#92400e" stroke-width="0.7"/>
            <rect class="pa-win-a" x="28" y="71" width="6" height="8" rx="3" fill="${win}"/>
            <rect class="pa-win-b" x="39" y="71" width="6" height="8" rx="3" fill="${win}"/>
            <rect class="pa-win-a" x="50" y="71" width="6" height="8" rx="3" fill="${win}"/>
            <rect x="68" y="38" width="11" height="44" fill="#b91c1c" stroke="#450a0a" stroke-width="0.6"/>
            <polygon points="66.5,38 73.5,16 80.5,38" fill="#1e293b" stroke="#fbbf24" stroke-width="0.6"/>
            <circle cx="73.5" cy="24" r="2.2" fill="#fde047"/>
            <rect x="83" y="46" width="10" height="36" fill="#991b1b" stroke="#450a0a" stroke-width="0.6"/>
            <polygon points="82,46 88,31 94,46" fill="#b45309"/>
            ${renderBeacon(73.5, 16, m)}
        `
    }),
    warsaw: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Palace of Culture & Science Stepped Clock Spire -->
            <rect x="30" y="66" width="60" height="16" fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>
            <rect x="40" y="52" width="40" height="14" fill="#f1f5f9" stroke="#475569" stroke-width="0.7"/>
            <rect x="49" y="32" width="22" height="34" fill="#f8fafc" stroke="#334155" stroke-width="0.8"/>
            <circle class="pa-win-a" cx="60" cy="40" r="4" fill="${win}" stroke="#0f172a" stroke-width="0.6"/>
            <polygon points="54,32 60,18 66,32" fill="#cbd5e1" stroke="#475569" stroke-width="0.6"/>
            <line x1="60" y1="9" x2="60" y2="18" stroke="#f43f5e" stroke-width="1.4"/>
            ${renderBeacon(60, 9, m, '#fb7185')}
        `
    }),

    // --- SPAIN ---
    seville: ({ win, m }) => ({
        backdrop: 'hills', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Plaza de Espana Brick Pavilion, Canal Bridge & La Giralda -->
            <rect x="20" y="58" width="56" height="22" fill="#ea580c" stroke="#fde047" stroke-width="0.6"/>
            <path d="M32 88 Q48 74 64 88" fill="none" stroke="#fef08a" stroke-width="2.6"/>
            <rect class="pa-win-a" x="28" y="64" width="8" height="9" rx="4" fill="${win}"/>
            <rect class="pa-win-b" x="44" y="64" width="8" height="9" rx="4" fill="${win}"/>
            <rect class="pa-win-a" x="60" y="64" width="8" height="9" rx="4" fill="${win}"/>
            <!-- Giralda Bell Tower -->
            <rect x="81" y="28" width="12" height="52" fill="#d97706" stroke="#78350f" stroke-width="0.7"/>
            <rect x="84" y="20" width="6" height="8" fill="#fbbf24"/>
            <polygon points="87,13 84,20 90,20" fill="#fde047"/>
            ${renderBeacon(87, 13, m)}
        `
    }),
    barcelona: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Sagrada Familia 4 Honeycomb Spires & Central Star -->
            <rect x="32" y="58" width="56" height="24" fill="#d6d3d1" stroke="#57534e" stroke-width="0.7"/>
            <polygon points="48,58 60,20 72,58" fill="#f59e0b" stroke="#fef08a" stroke-width="0.6"/>
            ${[38, 49, 71, 82].map((x, idx) => `
                <path d="M${x - 4} 68 Q${x - 3} 32 ${x} 24 Q${x + 3} 32 ${x + 4} 68 Z" fill="#eab308" stroke="#78350f" stroke-width="0.6"/>
                <circle class="${idx % 2 === 0 ? 'pa-win-a' : 'pa-win-b'}" cx="${x}" cy="24" r="1.8" fill="#fef08a"/>
            `).join('')}
            <circle class="pa-win-a" cx="60" cy="66" r="5.5" fill="${win}" stroke="#78350f" stroke-width="0.7"/>
            ${renderBeacon(60, 18, m, '#fef08a')}
        `
    }),
    madrid: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Puerta de Alcala 5-Bay Triumphal Granite Arch -->
            <rect x="22" y="50" width="76" height="32" fill="#e2e8f0" stroke="#475569" stroke-width="0.8"/>
            <polygon points="42,50 60,38 78,50" fill="#cbd5e1" stroke="#fbbf24" stroke-width="0.7"/>
            ${[31, 49, 67].map((x, i) => `
                <path class="${i === 1 ? 'pa-win-a' : 'pa-win-b'}" d="M${x} 82 L${x} 62 A6 6 0 0 1 ${x + 12} 62 L${x + 12} 82 Z" fill="${win}" stroke="#334155" stroke-width="0.6"/>
            `).join('')}
            ${renderBeacon(60, 35, m)}
            ${renderFountain(60, 96, m)}
        `
    }),

    // --- ITALY ---
    venice: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'canal', traffic: 'boat',
        svg: `
            <!-- Rialto Arch Bridge & St. Mark's Campanile -->
            <path d="M18 86 Q48 64 78 86" fill="none" stroke="#f8fafc" stroke-width="5" stroke-linecap="round"/>
            <polygon points="36,74 48,66 60,74" fill="#e2e8f0" stroke="#475569" stroke-width="0.6"/>
            <rect x="82" y="28" width="11" height="54" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7"/>
            <rect class="pa-win-a" x="84" y="30" width="7" height="7" fill="${win}"/>
            <polygon points="80.5,28 87.5,14 94.5,28" fill="#10b981" stroke="#fde047" stroke-width="0.6"/>
            ${renderBeacon(87.5, 13, m)}
        `
    }),
    milan: ({ win, m }) => ({
        backdrop: 'alps', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Duomo di Milano Marble Gothic Pinnacles & Golden Madonnina -->
            <polygon points="20,82 20,62 60,36 100,62 100,82" fill="#f8fafc" stroke="#64748b" stroke-width="0.8"/>
            ${[28, 38, 48, 60, 72, 82, 92].map((x, idx) => {
            const top = x === 60 ? 15 : (Math.abs(x - 60) < 15 ? 32 : 44);
            return `<line x1="${x}" y1="62" x2="${x}" y2="${top}" stroke="#e2e8f0" stroke-width="1.6"/>`;
        }).join('')}
            <circle class="pa-win-a" cx="60" cy="58" r="5" fill="${win}" stroke="#475569" stroke-width="0.6"/>
            <rect class="pa-win-b" x="55" y="68" width="10" height="14" fill="${win}"/>
            ${renderBeacon(60, 14, m)}
        `
    }),

    // --- CHINA ---
    beijing: ({ win, m }) => ({
        backdrop: 'hills', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Temple of Heaven Triple Cobalt-Blue Circular Roofs -->
            <rect x="28" y="76" width="64" height="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.6"/>
            <rect x="38" y="62" width="44" height="14" fill="#dc2626" stroke="#fbbf24" stroke-width="0.6"/>
            <polygon points="28,62 42,54 78,54 92,62" fill="#1d4ed8" stroke="#fde047" stroke-width="0.6"/>
            <rect x="44" y="48" width="32" height="6" fill="#b91c1c"/>
            <polygon points="35,48 47,40 73,40 85,48" fill="#1d4ed8" stroke="#fde047" stroke-width="0.6"/>
            <polygon points="43,40 60,26 77,40" fill="#1e40af" stroke="#fde047" stroke-width="0.7"/>
            <rect class="pa-win-a" x="56" y="66" width="8" height="10" fill="${win}"/>
            ${renderBeacon(60, 24, m)}
        `
    }),
    shanghai: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Oriental Pearl Tower + Shanghai Bund Skyline -->
            <rect x="68" y="34" width="11" height="48" rx="2" fill="#0284c7" stroke="#7dd3fc" stroke-width="0.6"/>
            <polygon points="84,82 95,82 92,38 87,38" fill="#1e3a8a" stroke="#60a5fa" stroke-width="0.6"/>
            <rect class="pa-win-b" x="70.5" y="40" width="6" height="3" fill="${win}"/>
            <!-- Oriental Pearl -->
            <line x1="36" y1="84" x2="44" y2="62" stroke="#cbd5e1" stroke-width="2.2"/>
            <line x1="52" y1="84" x2="44" y2="62" stroke="#cbd5e1" stroke-width="2.2"/>
            <line x1="44" y1="12" x2="44" y2="82" stroke="#e2e8f0" stroke-width="2.4"/>
            <circle cx="44" cy="56" r="7.5" fill="#e11d48" stroke="#fda4af" stroke-width="0.8"/>
            <circle cx="44" cy="33" r="5.2" fill="#f43f5e" stroke="#fda4af" stroke-width="0.8"/>
            ${renderBeacon(44, 12, m, '#fda4af')}
        `
    }),

    // --- SOUTH KOREA ---
    busan: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Gwangan Diamond Suspension Bridge & Marine City Towers -->
            <rect x="20" y="42" width="9" height="36" rx="2" fill="#1e3a8a" stroke="#38bdf8" stroke-width="0.5"/>
            <rect class="pa-win-a" x="22" y="47" width="5" height="2" fill="${win}"/>
            <line x1="42" y1="44" x2="42" y2="82" stroke="#e2e8f0" stroke-width="2.5"/>
            <line x1="84" y1="44" x2="84" y2="82" stroke="#e2e8f0" stroke-width="2.5"/>
            <path d="M18 68 Q42 46 63 68 Q84 46 106 68" fill="none" stroke="#38bdf8" stroke-width="1.3"/>
            <line x1="16" y1="72" x2="106" y2="72" stroke="#f8fafc" stroke-width="2.2"/>
            ${renderBeacon(42, 43, m, '#38bdf8')}
        `
    }),
    seoul: ({ win, m }) => ({
        backdrop: 'hills', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- N Seoul Tower on Namsan + Gyeongbokgung Palace Gate -->
            <rect x="57.5" y="22" width="5" height="44" fill="#e2e8f0" stroke="#475569" stroke-width="0.6"/>
            <rect x="51" y="34" width="18" height="8" rx="3" fill="#2563eb" stroke="#93c5fd" stroke-width="0.8"/>
            <line x1="60" y1="10" x2="60" y2="22" stroke="#38bdf8" stroke-width="1.5"/>
            <!-- Palace Gate -->
            <rect x="34" y="68" width="52" height="14" fill="#78350f" stroke="#fbbf24" stroke-width="0.6"/>
            <path d="M28 68 Q60 58 92 68 Z" fill="#1e293b" stroke="#60a5fa" stroke-width="0.8"/>
            <path class="pa-win-a" d="M54 82 L54 73 A6 6 0 0 1 66 73 L66 82 Z" fill="${win}"/>
            ${renderBeacon(60, 10, m, '#60a5fa')}
        `
    }),

    // --- AUSTRALIA ---
    brisbane: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Story Bridge Steel Cantilever & Skyneedle -->
            <polyline points="18,74 42,48 60,64 78,48 102,74" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-linejoin="round"/>
            <line x1="42" y1="48" x2="42" y2="82" stroke="#cbd5e1" stroke-width="2.4"/>
            <line x1="78" y1="48" x2="78" y2="82" stroke="#cbd5e1" stroke-width="2.4"/>
            <line x1="16" y1="74" x2="104" y2="74" stroke="#38bdf8" stroke-width="2"/>
            <rect x="92" y="34" width="4" height="44" fill="#e2e8f0"/>
            <rect class="pa-win-a" x="90" y="42" width="8" height="4" rx="1" fill="${win}"/>
            ${renderBeacon(94, 32, m, '#38bdf8')}
        `
    }),
    melbourne: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Flinders Street Station Golden Dome + Eureka Gold Crown Tower -->
            <rect x="76" y="26" width="15" height="54" fill="#0369a1" stroke="#7dd3fc" stroke-width="0.6"/>
            <rect x="76" y="26" width="15" height="9" fill="#fbbf24"/>
            <rect x="22" y="60" width="52" height="22" fill="#d97706" stroke="#fef08a" stroke-width="0.7"/>
            <path d="M32 60 C32 42 56 42 56 60 Z" fill="#15803d" stroke="#fde047" stroke-width="0.7"/>
            <circle class="pa-win-a" cx="44" cy="66" r="3.5" fill="${win}"/>
            ${renderBeacon(44, 42, m)}
        `
    }),
    sydney: ({ m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Sydney Harbour Bridge Arch & Opera House White Shells -->
            <path d="M18 74 Q58 34 98 74" fill="none" stroke="#64748b" stroke-width="2.8"/>
            <line x1="16" y1="74" x2="100" y2="74" stroke="#94a3b8" stroke-width="1.8"/>
            <polygon points="28,84 48,84 40,56" fill="#f8fafc" stroke="#38bdf8" stroke-width="0.6"/>
            <polygon points="44,84 68,84 58,48" fill="#ffffff" stroke="#38bdf8" stroke-width="0.7"/>
            <polygon points="64,84 86,84 78,54" fill="#f1f5f9" stroke="#38bdf8" stroke-width="0.6"/>
            ${renderBeacon(58, 46, m, '#7dd3fc')}
        `
    }),

    // --- CANADA ---
    montreal: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'cars',
        svg: `
            <!-- Biosphere Geodesic Lattice Dome & Notre-Dame Twin Towers -->
            <circle cx="44" cy="60" r="20" fill="#0ea5e9" fill-opacity="0.18" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="3 2"/>
            <ellipse cx="44" cy="60" rx="10" ry="20" fill="none" stroke="#7dd3fc" stroke-width="0.8"/>
            <line x1="24" y1="60" x2="64" y2="60" stroke="#7dd3fc" stroke-width="0.8"/>
            <rect x="74" y="42" width="9" height="40" fill="#475569" stroke="#cbd5e1" stroke-width="0.6"/>
            <rect x="87" y="42" width="9" height="40" fill="#475569" stroke="#cbd5e1" stroke-width="0.6"/>
            <rect class="pa-win-a" x="76.5" y="48" width="4" height="7" fill="${win}"/>
            <rect class="pa-win-b" x="89.5" y="48" width="4" height="7" fill="${win}"/>
            ${renderBeacon(44, 39, m, '#38bdf8')}
        `
    }),
    vancouver: ({ win, m }) => ({
        backdrop: 'alps', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Canada Place 5 White Sails & Harbour Centre Lookout -->
            <rect x="20" y="76" width="62" height="8" fill="#1e293b" stroke="#94a3b8" stroke-width="0.6"/>
            ${[24, 35, 46, 57, 68].map(x => `<polygon points="${x},76 ${x + 10},76 ${x + 5},54" fill="#f8fafc" stroke="#38bdf8" stroke-width="0.5"/>`).join('')}
            <rect x="87" y="36" width="7" height="46" fill="#cbd5e1" stroke="#475569" stroke-width="0.6"/>
            <ellipse class="pa-win-a" cx="90.5" cy="36" rx="8" ry="3.2" fill="${win}" stroke="#e11d48" stroke-width="0.8"/>
            ${renderBeacon(90.5, 29, m, '#fb7185')}
        `
    }),
    toronto: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- CN Tower SkyPod & Rogers Centre Dome -->
            <path d="M24 82 C24 66 54 66 54 82 Z" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8"/>
            <polygon points="65,84 73,84 70.5,20 67.5,20" fill="#e2e8f0" stroke="#475569" stroke-width="0.6"/>
            <rect class="pa-win-a" x="62" y="34" width="14" height="6" rx="3" fill="${win}" stroke="#be123c" stroke-width="0.8"/>
            <line x1="69" y1="8" x2="69" y2="20" stroke="#f43f5e" stroke-width="1.5"/>
            <rect x="84" y="50" width="12" height="32" fill="#1e3a8a" stroke="#60a5fa" stroke-width="0.5"/>
            ${renderBeacon(69, 8, m, '#fb7185')}
        `
    }),

    // --- GERMANY ---
    hamburg: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Elbphilharmonie Wave-Crested Glass Hall atop Brick Base -->
            <rect x="26" y="64" width="68" height="18" fill="#9a3412" stroke="#431407" stroke-width="0.8"/>
            <path d="M26 64 L26 44 Q38 52 50 40 Q64 51 78 38 Q88 48 94 42 L94 64 Z" fill="#38bdf8" fill-opacity="0.78" stroke="#e0f2fe" stroke-width="0.9"/>
            <rect class="pa-win-a" x="34" y="69" width="6" height="6" fill="${win}"/>
            <rect class="pa-win-b" x="56" y="69" width="8" height="6" fill="${win}"/>
            <rect class="pa-win-a" x="80" y="69" width="6" height="6" fill="${win}"/>
            ${renderBeacon(78, 37, m, '#bae6fd')}
        `
    }),
    frankfurt: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Commerzbank Spire, Messeturm Pyramid & Romerberg Gables -->
            <rect x="34" y="30" width="16" height="52" fill="#334155" stroke="#fbbf24" stroke-width="0.7"/>
            <line x1="42" y1="14" x2="42" y2="30" stroke="#fde047" stroke-width="1.5"/>
            <rect x="56" y="36" width="14" height="46" fill="#475569" stroke="#cbd5e1" stroke-width="0.6"/>
            <polygon points="56,36 63,24 70,36" fill="#f59e0b"/>
            <polygon points="74,82 74,66 81,58 88,66 88,82" fill="#b91c1c" stroke="#fde68a" stroke-width="0.6"/>
            <rect class="pa-win-a" x="38" y="38" width="8" height="3" fill="${win}"/>
            <rect class="pa-win-b" x="38" y="48" width="8" height="3" fill="${win}"/>
            ${renderBeacon(42, 14, m)}
        `
    }),
    munich: ({ win, m }) => ({
        backdrop: 'alps', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Frauenkirche Twin Copper Onion Domes & Town Hall -->
            <rect x="34" y="36" width="13" height="46" fill="#d97706" stroke="#78350f" stroke-width="0.7"/>
            <circle cx="40.5" cy="33" r="6.5" fill="#10b981" stroke="#6ee7b7" stroke-width="0.7"/>
            <rect x="54" y="36" width="13" height="46" fill="#d97706" stroke="#78350f" stroke-width="0.7"/>
            <circle cx="60.5" cy="33" r="6.5" fill="#10b981" stroke="#6ee7b7" stroke-width="0.7"/>
            <rect x="72" y="56" width="22" height="26" fill="#cbd5e1" stroke="#475569" stroke-width="0.6"/>
            <polygon points="78,56 83,38 88,56" fill="#334155"/>
            <rect class="pa-win-a" x="38" y="46" width="5" height="9" rx="2" fill="${win}"/>
            <rect class="pa-win-b" x="58" y="46" width="5" height="9" rx="2" fill="${win}"/>
            ${renderBeacon(50, 26, m)}
        `
    }),

    // --- FRANCE ---
    nice: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Hotel Negresco Pink Belle Epoque Dome & Riviera Palms -->
            <rect x="26" y="56" width="68" height="24" rx="1" fill="#fffbeb" stroke="#64748b" stroke-width="0.7"/>
            <path d="M44 56 C44 38 76 38 76 56 Z" fill="#ec4899" stroke="#fbcfe8" stroke-width="0.8"/>
            <rect class="pa-win-a" x="32" y="62" width="7" height="8" fill="${win}"/>
            <rect class="pa-win-b" x="56" y="62" width="8" height="10" fill="${win}"/>
            <rect class="pa-win-a" x="81" y="62" width="7" height="8" fill="${win}"/>
            ${renderBeacon(60, 36, m, '#fbcfe8')}
            ${renderTrees([[22, 83], [98, 83]])}
        `
    }),
    paris: ({ m }) => ({
        backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Eiffel Tower Lattice Silhouette & Sparkling Apex Beacon -->
            <path d="M36 84 Q53 58 57.5 16 L62.5 16 Q67 58 84 84 L74 84 Q60 66 46 84 Z" fill="#b45309" stroke="#fde68a" stroke-width="0.85"/>
            <path d="M48 84 A12 10 0 0 1 72 84" fill="#0f2f2a" stroke="#fbbf24" stroke-width="0.8"/>
            <rect x="44" y="62" width="32" height="3" rx="1" fill="#fbbf24"/>
            <rect x="50" y="44" width="20" height="2.6" rx="1" fill="#fde047"/>
            <line x1="60" y1="8" x2="60" y2="16" stroke="#fef08a" stroke-width="1.5"/>
            ${[36, 48, 55, 68].map((y, i) => `<circle class="pa-orb" style="animation-delay:${i * 0.25}s" cx="60" cy="${y}" r="1.1" fill="#ffffff"/>`).join('')}
            ${renderBeacon(60, 9, m, '#fef08a')}
            ${renderTrees([[28, 84], [92, 84]])}
        `
    }),

    // --- JAPAN ---
    kyoto: ({ win, m }) => ({
        backdrop: 'fuji', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- 5-Story Pagoda & Vermilion Torii Gate -->
            <rect x="64" y="34" width="16" height="48" fill="#78350f"/>
            ${[74, 65, 56, 47, 38].map((y, idx) => {
            const w = 30 - idx * 2.4;
            const x = 72 - w / 2;
            return `<polygon points="${x - 3},${y} ${x + 3},${y - 4.5} ${x + w - 3},${y - 4.5} ${x + w + 3},${y}" fill="#1e293b" stroke="#f43f5e" stroke-width="0.65"/>`;
        }).join('')}
            <line x1="72" y1="22" x2="72" y2="34" stroke="#fde047" stroke-width="1.4"/>
            <!-- Torii Gate -->
            <rect x="26" y="62" width="3" height="24" fill="#ef4444"/>
            <rect x="43" y="62" width="3" height="24" fill="#ef4444"/>
            <path d="M21 61 Q36 58 51 61 L49 64 L23 64 Z" fill="#dc2626" stroke="#fde047" stroke-width="0.5"/>
            <rect x="24" y="67" width="24" height="2.2" fill="#ef4444"/>
            <rect class="pa-win-a" x="69" y="76" width="6" height="6" fill="${win}"/>
            ${renderBeacon(72, 22, m, '#fda4af')}
        `
    }),
    osaka: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Osaka Castle White & Gold Tenshu Keep with Teal Roofs -->
            <polygon points="28,84 92,84 84,70 36,70" fill="#64748b" stroke="#cbd5e1" stroke-width="0.7"/>
            <rect x="42" y="44" width="36" height="26" fill="#f8fafc" stroke="#fbbf24" stroke-width="0.7"/>
            <polygon points="34,62 44,56 76,56 86,62" fill="#14b8a6" stroke="#fde047" stroke-width="0.6"/>
            <polygon points="38,50 47,44 73,44 82,50" fill="#0d9488" stroke="#fde047" stroke-width="0.6"/>
            <polygon points="44,44 60,31 76,44" fill="#14b8a6" stroke="#fde047" stroke-width="0.8"/>
            <rect class="pa-win-a" x="55" y="50" width="10" height="5" fill="${win}"/>
            ${renderBeacon(60, 30, m)}
        `
    }),
    tokyo: ({ m }) => ({
        backdrop: 'fuji', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Red & White Tokyo Tower Spire -->
            <polygon points="42,84 78,84 62,14 58,14" fill="#ef4444" stroke="#f8fafc" stroke-width="0.8"/>
            <rect x="49" y="56" width="22" height="5" rx="1" fill="#f8fafc" stroke="#dc2626" stroke-width="0.6"/>
            <rect x="54" y="34" width="12" height="4" rx="1" fill="#ffffff"/>
            <line x1="60" y1="7" x2="60" y2="14" stroke="#f8fafc" stroke-width="1.5"/>
            ${renderBeacon(60, 8, m, '#fda4af')}
        `
    }),

    // --- UNITED KINGDOM ---
    edinburgh: ({ win, m }) => ({
        backdrop: 'hills', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Edinburgh Castle atop Volcanic Crag + Scott Spire -->
            <polygon points="18,86 32,58 84,58 98,86" fill="#334155" stroke="#64748b" stroke-width="0.7"/>
            <rect x="34" y="42" width="44" height="18" fill="#cbd5e1" stroke="#1e293b" stroke-width="0.7"/>
            ${[34, 42, 50, 58, 66, 74].map(x => `<rect x="${x}" y="38" width="4" height="4" fill="#e2e8f0"/>`).join('')}
            <polygon points="84,60 90,26 96,60" fill="#475569" stroke="#fde68a" stroke-width="0.5"/>
            <rect class="pa-win-a" x="44" y="48" width="6" height="6" fill="${win}"/>
            <rect class="pa-win-b" x="62" y="48" width="6" height="6" fill="${win}"/>
            ${renderBeacon(90, 25, m)}
        `
    }),
    london: ({ win, m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Rotating London Eye + Big Ben Elizabeth Clock Tower -->
            <g class="${m ? '' : 'pa-spin'}" style="transform-origin:42px 54px">
                <circle cx="42" cy="54" r="19" fill="none" stroke="#bae6fd" stroke-width="1.3"/>
                <line x1="42" y1="35" x2="42" y2="73" stroke="#7dd3fc" stroke-width="0.7"/>
                <line x1="23" y1="54" x2="61" y2="54" stroke="#7dd3fc" stroke-width="0.7"/>
                <line x1="28.5" y1="40.5" x2="55.5" y2="67.5" stroke="#7dd3fc" stroke-width="0.7"/>
                <line x1="55.5" y1="40.5" x2="28.5" y2="67.5" stroke="#7dd3fc" stroke-width="0.7"/>
            </g>
            <line x1="34" y1="84" x2="42" y2="54" stroke="#cbd5e1" stroke-width="1.6"/>
            <line x1="50" y1="84" x2="42" y2="54" stroke="#cbd5e1" stroke-width="1.6"/>
            <!-- Big Ben -->
            <rect x="74" y="28" width="14" height="56" fill="#d97706" stroke="#78350f" stroke-width="0.8"/>
            <rect x="73" y="34" width="16" height="14" fill="#fef3c7" stroke="#92400e" stroke-width="0.7"/>
            <circle class="pa-win-a" cx="81" cy="41" r="4.8" fill="${win}" stroke="#0f172a" stroke-width="0.8"/>
            <polygon points="74,28 81,12 88,28" fill="#334155" stroke="#fde047" stroke-width="0.7"/>
            ${renderBeacon(81, 12, m)}
        `
    }),

    // --- UNITED STATES ---
    los_angeles: ({ win, m }) => ({
        backdrop: 'hills', surface: 'plaza', traffic: 'cars',
        svg: `
            <!-- Griffith Observatory Domes, Palms & Premiere Hill Sign -->
            <text x="60" y="48" text-anchor="middle" fill="#f8fafc" font-size="6.5" font-weight="900" letter-spacing="1.2" opacity="0.85">HOLLYWOOD</text>
            <rect x="26" y="64" width="68" height="16" rx="1" fill="#f8fafc" stroke="#64748b" stroke-width="0.7"/>
            <path d="M46 64 C46 48 74 48 74 64 Z" fill="#b45309" stroke="#fde68a" stroke-width="0.7"/>
            <path d="M28 64 C28 56 40 56 40 64 Z" fill="#d97706"/>
            <path d="M80 64 C80 56 92 56 92 64 Z" fill="#d97706"/>
            <rect class="pa-win-a" x="55" y="69" width="10" height="8" fill="${win}"/>
            ${renderBeacon(60, 48, m)}
            ${renderTrees([[22, 83], [98, 83]])}
        `
    }),
    san_francisco: ({ m }) => ({
        backdrop: 'harbor', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Golden Gate Bridge Art-Deco Towers & Suspension Cables -->
            <rect x="33" y="26" width="6" height="58" fill="#ea580c" stroke="#fed7aa" stroke-width="0.6"/>
            <rect x="81" y="26" width="6" height="58" fill="#ea580c" stroke="#fed7aa" stroke-width="0.6"/>
            <path d="M12 58 Q24 44 36 28 Q60 66 84 28 Q96 44 108 58" fill="none" stroke="#f97316" stroke-width="1.8"/>
            ${[46, 55, 64, 73].map(x => `<line x1="${x}" y1="48" x2="${x}" y2="70" stroke="#fdba74" stroke-width="0.6"/>`).join('')}
            <line x1="12" y1="70" x2="108" y2="70" stroke="#dc2626" stroke-width="2.8"/>
            ${renderBeacon(36, 25, m, '#fdba74')}
        `
    }),
    new_york: ({ win, m }) => ({
        backdrop: 'metropolis', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Empire State Spire & Statue of Liberty with Golden Torch -->
            <rect x="66" y="26" width="18" height="56" fill="#334155" stroke="#94a3b8" stroke-width="0.7"/>
            <rect x="70" y="18" width="10" height="8" fill="#cbd5e1"/>
            <line x1="75" y1="8" x2="75" y2="18" stroke="#fde047" stroke-width="1.5"/>
            <rect class="pa-win-a" x="70" y="34" width="10" height="3" fill="${win}"/>
            <rect class="pa-win-b" x="70" y="44" width="10" height="3" fill="${win}"/>
            <!-- Statue of Liberty -->
            <rect x="32" y="68" width="16" height="16" fill="#94a3b8" stroke="#475569" stroke-width="0.6"/>
            <polygon points="35,68 45,68 43,44 37,44" fill="#34d399" stroke="#a7f3d0" stroke-width="0.6"/>
            <circle cx="40" cy="40" r="3.2" fill="#34d399"/>
            <line x1="43" y1="45" x2="47" y2="31" stroke="#34d399" stroke-width="2" stroke-linecap="round"/>
            <circle cx="47" cy="29.5" r="2.2" fill="#fde047"/>
            ${renderBeacon(47, 29.5, m, '#fde047')}
        `
    }),

    // --- SWITZERLAND ---
    geneva: ({ win, m }) => ({
        backdrop: 'alps', surface: 'water', traffic: 'boat',
        svg: `
            <!-- Soaring Jet d'Eau Water Plume on Lake Geneva & St. Pierre Spire -->
            <rect x="24" y="56" width="24" height="24" fill="#cbd5e1" stroke="#475569" stroke-width="0.7"/>
            <polygon points="31,56 36,34 41,56" fill="#10b981"/>
            <rect class="pa-win-a" x="32" y="63" width="8" height="8" fill="${win}"/>
            ${!m ? `
                <g class="pa-fountain">
                    <path d="M74 88 Q74 40 74 18" stroke="#e0f2fe" stroke-width="3.4" stroke-linecap="round"/>
                    <path d="M74 20 Q64 34 60 52 M74 20 Q84 34 88 52" fill="none" stroke="#bae6fd" stroke-width="1.3" opacity="0.8"/>
                </g>
                <ellipse class="pa-ripple-1" cx="74" cy="88" rx="9" ry="3" fill="none" stroke="#7dd3fc" stroke-width="0.8"/>
            ` : ''}
        `
    }),
    zurich: ({ win, m }) => ({
        backdrop: 'alps', surface: 'snow', traffic: 'cars',
        svg: `
            <!-- Grossmunster Twin Towers & Swiss Gold Bullion Vault Glow -->
            <rect x="34" y="48" width="52" height="34" fill="#e2e8f0" stroke="#475569" stroke-width="0.8"/>
            <rect x="34" y="28" width="14" height="54" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>
            <rect x="72" y="28" width="14" height="54" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>
            <path d="M34 28 C34 17 48 17 48 28 Z" fill="#b91c1c" stroke="#fde047" stroke-width="0.7"/>
            <path d="M72 28 C72 17 86 17 86 28 Z" fill="#b91c1c" stroke="#fde047" stroke-width="0.7"/>
            <!-- Swiss Gold Vault Door -->
            <circle cx="60" cy="68" r="8" fill="#fbbf24" stroke="#78350f" stroke-width="1"/>
            <circle class="pa-win-a" cx="60" cy="68" r="4" fill="${win}"/>
            ${renderBeacon(60, 20, m, '#fde047')}
        `
    })
};

// ============================================================================
// 22 Classic Monopoly Street Landmark Builders
// ============================================================================

function buildClassicStreetLandmark(slug, { win, m }) {
    const map = {
        mediterranean_avenue: {
            backdrop: 'harbor', surface: 'water', traffic: 'boat',
            svg: `
                <polygon points="54,82 66,82 63,34 57,34" fill="#f8fafc" stroke="#78350f" stroke-width="0.7"/>
                <rect x="56.5" y="48" width="7" height="6" fill="#dc2626"/>
                <rect class="pa-win-a" x="57" y="28" width="6" height="6" fill="${win}" stroke="#451a03" stroke-width="0.6"/>
                <polygon points="55,28 60,21 65,28" fill="#8B4513"/>
                <rect x="30" y="64" width="20" height="18" fill="#a16207" stroke="#451a03" stroke-width="0.6"/>
                ${renderBeacon(60, 29, m)}
            `
        },
        baltic_avenue: {
            backdrop: 'harbor', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="28" y="50" width="44" height="32" fill="#92400e" stroke="#451a03" stroke-width="0.8"/>
                <polygon points="26,50 50,38 74,50" fill="#78350f" stroke="#fde68a" stroke-width="0.6"/>
                <rect class="pa-win-a" x="34" y="56" width="8" height="8" fill="${win}"/>
                <rect class="pa-win-b" x="56" y="56" width="8" height="8" fill="${win}"/>
                <polyline points="82,82 82,42 98,34" fill="none" stroke="#cbd5e1" stroke-width="2"/>
                ${renderBeacon(98, 34, m)}
            `
        },
        oriental_avenue: {
            backdrop: 'harbor', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="34" y="56" width="52" height="26" fill="#f8fafc" stroke="#0284c7" stroke-width="0.7"/>
                <polygon points="26,56 40,46 80,46 94,56" fill="#38bdf8" stroke="#fde047" stroke-width="0.7"/>
                <polygon points="38,46 60,32 82,46" fill="#0284c7" stroke="#fde047" stroke-width="0.7"/>
                <circle class="pa-orb" cx="34" cy="61" r="2.2" fill="#ef4444"/>
                <circle class="pa-orb" cx="86" cy="61" r="2.2" fill="#ef4444"/>
                <rect class="pa-win-a" x="54" y="64" width="12" height="14" fill="${win}"/>
                ${renderBeacon(60, 31, m, '#7dd3fc')}
            `
        },
        vermont_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="32" y="58" width="56" height="24" fill="#f8fafc" stroke="#475569" stroke-width="0.7"/>
                <polygon points="28,58 60,44 92,58" fill="#0284c7"/>
                <rect x="54" y="34" width="12" height="24" fill="#ffffff" stroke="#475569" stroke-width="0.6"/>
                <polygon points="53,34 60,16 67,34" fill="#38bdf8"/>
                <circle class="pa-win-a" cx="60" cy="41" r="3" fill="${win}"/>
                ${renderTrees([[24, 83], [96, 83]])}
            `
        },
        connecticut_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="26" y="54" width="68" height="28" fill="#b91c1c" stroke="#e2e8f0" stroke-width="0.7"/>
                <rect x="50" y="30" width="20" height="52" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>
                <polygon points="48,30 60,18 72,30" fill="#0ea5e9"/>
                <circle class="pa-win-a" cx="60" cy="40" r="4.2" fill="${win}"/>
                <path d="M55 82 L55 70 A5 5 0 0 1 65 70 L65 82 Z" fill="#1e293b"/>
                ${renderBeacon(60, 18, m, '#7dd3fc')}
            `
        },
        st_charles_place: {
            backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="28" y="46" width="64" height="36" fill="#ec4899" stroke="#fbcfe8" stroke-width="0.7"/>
                <polygon points="25,46 34,36 86,36 95,46" fill="#334155" stroke="#f9a8d4" stroke-width="0.6"/>
                <line x1="26" y1="64" x2="94" y2="64" stroke="#1e293b" stroke-width="2"/>
                ${[35, 56, 77].map(x => `<rect class="pa-win-a" x="${x}" y="50" width="8" height="11" fill="${win}"/>`).join('')}
                ${renderFountain(60, 96, m)}
            `
        },
        states_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="24" y="60" width="72" height="22" fill="#f8fafc" stroke="#475569" stroke-width="0.7"/>
                <path d="M44 60 C44 36 76 36 76 60 Z" fill="#ec4899" stroke="#fbcfe8" stroke-width="0.8"/>
                ${[34, 46, 58, 70, 82].map(x => `<line x1="${x}" y1="62" x2="${x}" y2="81" stroke="#94a3b8" stroke-width="1.5"/>`).join('')}
                ${renderBeacon(60, 34, m, '#fbcfe8')}
            `
        },
        virginia_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="26" y="54" width="68" height="28" fill="#be185d" stroke="#fce7f3" stroke-width="0.7"/>
                <polygon points="44,54 60,42 76,54" fill="#ffffff" stroke="#ec4899" stroke-width="0.7"/>
                ${[48, 56, 64, 72].map(x => `<rect x="${x - 1}" y="54" width="2.2" height="28" fill="#f8fafc"/>`).join('')}
                <rect class="pa-win-a" x="32" y="61" width="7" height="9" fill="${win}"/>
                <rect class="pa-win-b" x="81" y="61" width="7" height="9" fill="${win}"/>
                ${renderTrees([[22, 83], [98, 83]])}
            `
        },
        st_james_place: {
            backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="28" y="48" width="64" height="34" fill="#c2410c" stroke="#fed7aa" stroke-width="0.7"/>
                <rect x="50" y="32" width="20" height="50" fill="#ea580c" stroke="#fde68a" stroke-width="0.7"/>
                <circle class="pa-win-a" cx="60" cy="42" r="4" fill="${win}"/>
                <path d="M55 82 L55 69 A5 5 0 0 1 65 69 L65 82 Z" fill="#1e293b"/>
                ${renderBeacon(60, 29, m, '#fdba74')}
            `
        },
        tennessee_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="26" y="52" width="68" height="30" fill="#1e293b" stroke="#fb923c" stroke-width="0.8"/>
                <rect x="38" y="38" width="44" height="14" rx="2" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
                <text x="60" y="47.5" text-anchor="middle" fill="#0f172a" font-size="7.5" font-weight="900">GRAND</text>
                <rect class="pa-win-a" x="52" y="62" width="16" height="20" fill="${win}"/>
                ${renderBeacon(60, 35, m)}
            `
        },
        new_york_avenue: {
            backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="34" y="48" width="52" height="34" fill="#ea580c" stroke="#fed7aa" stroke-width="0.7"/>
                <rect x="44" y="32" width="32" height="16" fill="#f97316" stroke="#fde68a" stroke-width="0.7"/>
                <polygon points="52,32 60,14 68,32" fill="#fbbf24"/>
                <rect class="pa-win-a" x="42" y="55" width="36" height="4" fill="${win}"/>
                <rect class="pa-win-b" x="42" y="65" width="36" height="4" fill="${win}"/>
                ${renderBeacon(60, 14, m)}
            `
        },
        kentucky_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <!-- Twin Spires Grandstand -->
                <rect x="24" y="62" width="72" height="20" fill="#f8fafc" stroke="#dc2626" stroke-width="0.8"/>
                <polygon points="34,62 42,26 50,62" fill="#dc2626" stroke="#fde047" stroke-width="0.6"/>
                <polygon points="70,62 78,26 86,62" fill="#dc2626" stroke="#fde047" stroke-width="0.6"/>
                <rect class="pa-win-a" x="52" y="67" width="16" height="10" fill="${win}"/>
                ${renderBeacon(42, 25, m)}
            `
        },
        indiana_avenue: {
            backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="44" y="72" width="32" height="10" fill="#cbd5e1" stroke="#475569" stroke-width="0.7"/>
                <polygon points="55,72 65,72 62,22 58,22" fill="#f1f5f9" stroke="#dc2626" stroke-width="0.7"/>
                <circle cx="60" cy="18" r="3.2" fill="#fde047"/>
                ${renderBeacon(60, 18, m)}
                ${renderFountain(60, 96, m)}
            `
        },
        illinois_avenue: {
            backdrop: 'harbor', surface: 'water', traffic: 'boat',
            svg: `
                <rect x="34" y="28" width="20" height="54" fill="#1e293b" stroke="#f87171" stroke-width="0.7"/>
                <line x1="39" y1="14" x2="39" y2="28" stroke="#f8fafc" stroke-width="1.3"/>
                <line x1="49" y1="14" x2="49" y2="28" stroke="#f8fafc" stroke-width="1.3"/>
                <rect x="64" y="38" width="18" height="44" rx="4" fill="#dc2626" stroke="#fecaca" stroke-width="0.6"/>
                <rect class="pa-win-a" x="38" y="36" width="12" height="3" fill="${win}"/>
                <rect class="pa-win-b" x="38" y="48" width="12" height="3" fill="${win}"/>
                ${renderBeacon(44, 14, m, '#fca5a5')}
            `
        },
        atlantic_avenue: {
            backdrop: 'harbor', surface: 'water', traffic: 'boat',
            svg: `
                <g class="${m ? '' : 'pa-spin'}" style="transform-origin:44px 52px">
                    <circle cx="44" cy="52" r="17" fill="none" stroke="#facc15" stroke-width="1.5"/>
                    <line x1="44" y1="35" x2="44" y2="69" stroke="#fde047" stroke-width="0.8"/>
                    <line x1="27" y1="52" x2="61" y2="52" stroke="#fde047" stroke-width="0.8"/>
                </g>
                <line x1="36" y1="82" x2="44" y2="52" stroke="#cbd5e1" stroke-width="1.6"/>
                <line x1="52" y1="82" x2="44" y2="52" stroke="#cbd5e1" stroke-width="1.6"/>
                <rect x="68" y="46" width="22" height="36" fill="#eab308" stroke="#fef08a" stroke-width="0.7"/>
                <rect class="pa-win-a" x="72" y="54" width="14" height="6" fill="${win}"/>
            `
        },
        ventnor_avenue: {
            backdrop: 'harbor', surface: 'water', traffic: 'cars',
            svg: `
                <rect x="26" y="52" width="68" height="30" rx="2" fill="#fef9c3" stroke="#eab308" stroke-width="0.8"/>
                <rect x="46" y="38" width="28" height="44" rx="2" fill="#facc15" stroke="#78350f" stroke-width="0.7"/>
                <rect class="pa-win-a" x="52" y="46" width="16" height="8" fill="${win}"/>
                ${renderTrees([[22, 83], [98, 83]])}
                ${renderBeacon(60, 35, m)}
            `
        },
        marvin_gardens: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <path d="M34 78 C34 44 86 44 86 78 Z" fill="#fef08a" fill-opacity="0.32" stroke="#facc15" stroke-width="1.2"/>
                <line x1="60" y1="48" x2="60" y2="78" stroke="#fde047" stroke-width="1"/>
                ${renderTrees([[30, 82], [90, 82], [44, 86], [76, 86]])}
                ${renderFountain(60, 95, m)}
            `
        },
        pacific_avenue: {
            backdrop: 'harbor', surface: 'water', traffic: 'boat',
            svg: `
                <rect x="30" y="44" width="60" height="38" fill="#059669" stroke="#6ee7b7" stroke-width="0.8"/>
                <polygon points="26,44 60,28 94,44" fill="#047857" stroke="#fde047" stroke-width="0.7"/>
                <rect class="pa-win-a" x="38" y="52" width="12" height="10" fill="${win}"/>
                <rect class="pa-win-b" x="70" y="52" width="12" height="10" fill="${win}"/>
                ${renderBeacon(60, 27, m, '#6ee7b7')}
            `
        },
        north_carolina_avenue: {
            backdrop: 'harbor', surface: 'water', traffic: 'boat',
            svg: `
                <polygon points="52,84 68,84 63,28 57,28" fill="#f8fafc" stroke="#065f46" stroke-width="0.7"/>
                <polygon points="54,70 66,62 65,54 55,62" fill="#059669"/>
                <polygon points="56,48 64,42 63.5,35 56.5,41" fill="#059669"/>
                <rect class="pa-win-a" x="56.5" y="22" width="7" height="6" fill="${win}"/>
                ${renderBeacon(60, 24, m)}
            `
        },
        pennsylvania_avenue: {
            backdrop: 'hills', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="22" y="58" width="76" height="24" fill="#f8fafc" stroke="#059669" stroke-width="0.8"/>
                <path d="M44 58 C44 32 76 32 76 58 Z" fill="#ffffff" stroke="#10b981" stroke-width="0.9"/>
                ${[30, 40, 50, 60, 70, 80, 90].map(x => `<line x1="${x}" y1="60" x2="${x}" y2="81" stroke="#cbd5e1" stroke-width="1.4"/>`).join('')}
                ${renderBeacon(60, 30, m)}
                ${renderFountain(60, 96, m)}
            `
        },
        park_place: {
            backdrop: 'metropolis', surface: 'plaza', traffic: 'cars',
            svg: `
                <rect x="36" y="24" width="48" height="58" rx="1.5" fill="#1e3a8a" stroke="#fbbf24" stroke-width="0.9"/>
                <polygon points="36,24 60,12 84,24" fill="#f59e0b" stroke="#fef08a" stroke-width="0.7"/>
                ${[32, 42, 52, 62].map((y, i) => `<rect class="${i % 2 === 0 ? 'pa-win-a' : 'pa-win-b'}" x="44" y="${y}" width="32" height="3.5" fill="${win}"/>`).join('')}
                ${renderTrees([[26, 84], [94, 84]])}
                ${renderBeacon(60, 12, m)}
            `
        },
        boardwalk: {
            backdrop: 'harbor', surface: 'water', traffic: 'boat',
            svg: `
                <!-- Iconic Atlantic City Grand Casino-Resort Dome & Boardwalk Wheel -->
                <g class="${m ? '' : 'pa-spin'}" style="transform-origin:30px 54px">
                    <circle cx="30" cy="54" r="13" fill="none" stroke="#fbbf24" stroke-width="1.3"/>
                    <line x1="30" y1="41" x2="30" y2="67" stroke="#fde047" stroke-width="0.7"/>
                    <line x1="17" y1="54" x2="43" y2="54" stroke="#fde047" stroke-width="0.7"/>
                </g>
                <rect x="44" y="48" width="52" height="34" fill="#1d4ed8" stroke="#fde047" stroke-width="0.9"/>
                <path d="M52 48 C52 24 88 24 88 48 Z" fill="#f59e0b" stroke="#fef08a" stroke-width="0.9"/>
                <rect class="pa-win-a" x="52" y="56" width="36" height="5" fill="${win}"/>
                <rect class="pa-win-b" x="52" y="66" width="36" height="5" fill="${win}"/>
                ${renderBeacon(70, 23, m, '#fef08a')}
            `
        }
    };
    return map[slug] || map.boardwalk;
}

// ============================================================================
// Airports (11 World IATA), Railroads (4 Classic), Utilities (6) & Special Tiles
// ============================================================================

function buildAirportDiorama(tile, uid, { mortgaged = false, ownedCount = 0 }) {
    const code = (tile.short || 'AIR').toUpperCase();
    const terminalStyles = {
        CGK: '#e11d48', DXB: '#f59e0b', GRU: '#65a30d', WAW: '#f43f5e',
        MAD: '#eab308', FCO: '#10b981', ICN: '#38bdf8', YYZ: '#be123c',
        CDG: '#6366f1', LHR: '#8b5cf6', JFK: '#2563eb'
    };
    const roofTint = terminalStyles[code] || '#0284c7';
    const win = mortgaged ? '#334155' : '#bae6fd';

    const landmarkSvg = `
        <!-- Terminal Concourse & Control Tower -->
        <rect x="20" y="62" width="54" height="14" rx="2" fill="#1e293b" stroke="${roofTint}" stroke-width="0.9"/>
        <path d="M16 62 Q47 52 78 62 Z" fill="${roofTint}" stroke="#e0f2fe" stroke-width="0.6"/>
        <rect class="pa-win-a" x="25" y="66" width="44" height="4" rx="1" fill="${win}"/>

        <!-- ATC Control Tower & Spinning Radar -->
        <polygon points="82,78 90,78 88,36 84,36" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>
        <polygon points="79,36 93,36 95,28 77,28" fill="#0f172a" stroke="#38bdf8" stroke-width="0.9"/>
        <g class="${mortgaged ? '' : 'pa-spin-fast'}" style="transform-origin:86px 24px">
            <ellipse cx="86" cy="24" rx="5" ry="1.6" fill="none" stroke="#fde047" stroke-width="1"/>
        </g>

        <!-- IATA Illuminated Sign -->
        <rect x="24" y="42" width="28" height="11" rx="2.5" fill="#020617" stroke="#38bdf8" stroke-width="0.9"/>
        <text x="38" y="50" text-anchor="middle" fill="#fde047" font-family="JetBrains Mono, monospace" font-size="8" font-weight="800">${code}</text>

        <!-- Climbing Jetliner -->
        ${!mortgaged ? `
            <g class="pa-plane">
                <path d="M44 40 L62 33 L65 35 L52 41 L57 46 L54 47 L47 42 L40 44 L38 42 Z" fill="#f8fafc" stroke="#0284c7" stroke-width="0.6"/>
            </g>
        ` : ''}
        ${ownedCount >= 3 ? renderBeacon(86, 22, mortgaged, '#38bdf8') : ''}
    `;

    return composeDiorama({
        uid, accentHex: roofTint, backdrop: 'metropolis', surface: 'runway',
        traffic: 'none', mortgaged, monopoly: ownedCount >= 6, allowBuildings: false, landmarkSvg
    });
}

function buildRailroadDiorama(tile, uid, { mortgaged = false, ownedCount = 0 }) {
    const slug = normalizeSlug(tile.name);
    const herald = slug.includes('reading') ? 'RDG' : slug.includes('penn') ? 'PRR' : slug.includes('short') ? 'SL' : 'B&O';

    const landmarkSvg = `
        <!-- Steel Truss Bridge & Puffing Steam Locomotive -->
        <line x1="12" y1="80" x2="108" y2="80" stroke="#94a3b8" stroke-width="2.6"/>
        <polyline points="16,80 28,64 44,80 60,64 76,80 92,64 104,80" fill="none" stroke="#64748b" stroke-width="1.2"/>
        <g class="${mortgaged ? '' : 'pa-train'}">
            ${!mortgaged ? `
                <circle class="pa-steam-1" cx="74" cy="48" r="3.4" fill="#e2e8f0"/>
                <circle class="pa-steam-2" cx="72" cy="50" r="2.6" fill="#cbd5e1"/>
            ` : ''}
            <rect x="34" y="62" width="44" height="14" rx="2" fill="#1e293b" stroke="#fbbf24" stroke-width="0.9"/>
            <rect x="34" y="56" width="16" height="20" rx="1.5" fill="#b91c1c" stroke="#fde68a" stroke-width="0.7"/>
            <rect x="70" y="53" width="5" height="9" fill="#475569"/>
            <circle cx="42" cy="78" r="3.4" fill="#f59e0b"/>
            <circle cx="56" cy="78" r="3.4" fill="#f59e0b"/>
            <circle cx="70" cy="78" r="3.4" fill="#f59e0b"/>
            <text x="58" y="71.5" text-anchor="middle" fill="#fde047" font-family="JetBrains Mono, monospace" font-size="7" font-weight="800">${herald}</text>
            ${!mortgaged ? `<polygon points="78,68 106,60 106,76" fill="#fde047" opacity="0.32"/>` : ''}
        </g>
    `;

    return composeDiorama({
        uid, accentHex: '#64748b', backdrop: 'hills', surface: 'plaza',
        traffic: 'none', mortgaged, monopoly: ownedCount >= 4, allowBuildings: false, landmarkSvg
    });
}

function buildUtilityDiorama(tile, uid, { mortgaged = false, ownedCount = 0 }) {
    const slug = normalizeSlug(tile.name);
    const kind = tile.utilityKind || (slug.includes('water') || slug.includes('hydro') ? 'water' : 'electric');
    let landmarkSvg = '';
    let backdrop = 'hills';
    let surface = 'plaza';

    if (kind === 'satellite') {
        backdrop = 'metropolis';
        landmarkSvg = `
            <path d="M10 92 Q60 66 110 92" fill="#0284c7" fill-opacity="0.45" stroke="#38bdf8" stroke-width="1.5"/>
            <g class="${mortgaged ? '' : 'pa-boat'}">
                <rect x="54" y="34" width="12" height="10" rx="2" fill="#f8fafc" stroke="#fbbf24" stroke-width="0.8"/>
                <rect x="30" y="36" width="22" height="6" fill="#1d4ed8" stroke="#7dd3fc" stroke-width="0.6"/>
                <rect x="68" y="36" width="22" height="6" fill="#1d4ed8" stroke="#7dd3fc" stroke-width="0.6"/>
                <line x1="60" y1="44" x2="60" y2="54" stroke="#fde047" stroke-width="1.2"/>
            </g>
            ${renderBeacon(60, 54, mortgaged, '#38bdf8')}
        `;
    } else if (kind === 'fiber') {
        surface = 'water';
        landmarkSvg = `
            <path d="M16 84 C42 66, 78 96, 104 72" fill="none" stroke="#0f766e" stroke-width="4.5" stroke-linecap="round"/>
            <path class="${mortgaged ? '' : 'pa-flow'}" d="M16 84 C42 66, 78 96, 104 72" fill="none" stroke="#2dd4bf" stroke-width="2.2" stroke-linecap="round"/>
            <rect x="48" y="48" width="24" height="18" rx="3" fill="#0f172a" stroke="#2dd4bf" stroke-width="1"/>
            <text x="60" y="59.5" text-anchor="middle" fill="#5eead4" font-family="JetBrains Mono, monospace" font-size="7" font-weight="800">100Tb</text>
            ${renderBeacon(60, 44, mortgaged, '#2dd4bf')}
        `;
    } else if (slug.includes('solar')) {
        backdrop = 'desert';
        surface = 'desert';
        landmarkSvg = `
            <polygon points="56,82 64,82 61.5,28 58.5,28" fill="#e2e8f0" stroke="#475569" stroke-width="0.6"/>
            <circle cx="60" cy="24" r="5" fill="#fef08a"/>
            ${[26, 38, 76, 88].map(x => `<polygon points="${x},84 ${x + 9},81 ${x + 11},86 ${x + 2},89" fill="#0284c7" stroke="#bae6fd" stroke-width="0.5"/>`).join('')}
            ${renderBeacon(60, 24, mortgaged, '#fde047')}
        `;
    } else if (kind === 'water') {
        surface = 'water';
        landmarkSvg = `
            <polygon points="26,56 94,56 86,84 34,84" fill="#cbd5e1" stroke="#475569" stroke-width="0.8"/>
            <path class="${mortgaged ? '' : 'pa-flow'}" d="M48 58 L44 88 M60 58 L60 90 M72 58 L76 88" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
            ${renderBeacon(60, 50, mortgaged, '#38bdf8')}
        `;
    } else {
        landmarkSvg = `
            <rect x="34" y="58" width="52" height="24" fill="#1e293b" stroke="#2dd4bf" stroke-width="0.8"/>
            <polygon points="62,20 44,50 58,50 53,76 76,44 61,44" fill="#fde047" stroke="#0f172a" stroke-width="1"/>
            ${renderBeacon(60, 24, mortgaged, '#fde047')}
        `;
    }

    return composeDiorama({
        uid, accentHex: '#14b8a6', backdrop, surface,
        traffic: 'none', mortgaged, monopoly: ownedCount >= 2, allowBuildings: false, landmarkSvg
    });
}

function buildSpecialDiorama(tile, uid, accentHex) {
    const type = tile.type;
    let landmarkSvg = '';
    if (type === 'payday') {
        landmarkSvg = `
            <rect x="34" y="46" width="52" height="32" rx="4" fill="#065f46" stroke="#34d399" stroke-width="1.4"/>
            <circle cx="60" cy="62" r="9" fill="#10b981" stroke="#fde047" stroke-width="1"/>
            <text x="60" y="65.5" text-anchor="middle" fill="#fef08a" font-family="JetBrains Mono, monospace" font-size="11" font-weight="900">$</text>
            ${renderBeacon(60, 36, false, '#34d399')}
        `;
    } else if (type === 'go') {
        landmarkSvg = `
            <circle cx="60" cy="54" r="22" fill="#f59e0b" fill-opacity="0.2" stroke="#fbbf24" stroke-width="1.5"/>
            <text x="60" y="59" text-anchor="middle" fill="#fde047" font-size="18" font-weight="900">GO</text>
            <path class="pa-flow" d="M34 78 L86 78" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>
        `;
    } else if (type === 'jail' || type === 'gotojail') {
        landmarkSvg = `
            <rect x="36" y="38" width="48" height="44" rx="3" fill="#0f172a" stroke="#94a3b8" stroke-width="1.4"/>
            ${[46, 55, 65, 74].map(x => `<line x1="${x}" y1="39" x2="${x}" y2="81" stroke="#cbd5e1" stroke-width="2.4"/>`).join('')}
            ${type === 'gotojail' ? renderBeacon(60, 30, false, '#ef4444') : ''}
        `;
    } else {
        const label = type === 'tax' ? `-$${tile.amount || ''}` : tile.short || tile.name;
        landmarkSvg = `
            <circle cx="60" cy="54" r="22" fill="#1e293b" stroke="${accentHex}" stroke-width="1.4"/>
            <text x="60" y="57.5" text-anchor="middle" fill="#f8fafc" font-family="JetBrains Mono, monospace" font-size="10" font-weight="800">${label.slice(0, 7)}</text>
        `;
    }
    return composeDiorama({
        uid, accentHex, backdrop: 'hills', surface: 'plaza',
        traffic: 'cars', allowBuildings: false, landmarkSvg
    });
}

// ============================================================================
// Main Entry Point
// ============================================================================

/**
 * Generates a bespoke animated SVG diorama string for any tile in Classic or World Edition.
 */
export function buildAnimatedDeedSvg(tile, houses = 0, accentHex = '#38bdf8', options = {}) {
    if (!tile) return '';
    ensurePropertyArtworkStyles();

    const slug = normalizeSlug(tile.name);
    const uid = `pa_${tile.id ?? slug}`;
    const mortgaged = Boolean(options.mortgaged);
    const monopoly = Boolean(options.monopoly);
    const ownedCount = Number(options.ownedCount) || 0;

    if (tile.type === 'railroad') {
        return tile.isAirport
            ? buildAirportDiorama(tile, uid, { mortgaged, ownedCount })
            : buildRailroadDiorama(tile, uid, { mortgaged, ownedCount });
    }

    if (tile.type === 'utility') {
        return buildUtilityDiorama(tile, uid, { mortgaged, ownedCount });
    }

    if (tile.type === 'property') {
        const win = mortgaged ? '#334155' : (houses >= 5 ? '#fef08a' : '#fde68a');
        const winOp = mortgaged ? '0.42' : '0.95';
        const ctx = { win, winOp, m: mortgaged, houses, accentHex };

        const builder = CITY_LANDMARKS[slug];
        const spec = builder ? builder(ctx) : buildClassicStreetLandmark(slug, ctx);

        return composeDiorama({
            uid,
            accentHex,
            backdrop: spec.backdrop || 'hills',
            surface: spec.surface || 'plaza',
            traffic: spec.traffic || 'cars',
            houses,
            mortgaged,
            monopoly,
            allowBuildings: true,
            landmarkSvg: spec.svg
        });
    }

    return buildSpecialDiorama(tile, uid, accentHex);
}