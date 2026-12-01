/**
 * Visual asset registry & crisp built-in SVG placeholders.
 *
 * When you are ready to drop custom artwork into ./assets/, just add its
 * path to CUSTOM_ASSETS below (no 404 console errors while using placeholders!).
 *
 * Recommended folder layout:
 *   assets/bg/board-bg.png         (already wired in css/style.css)
 *   assets/avatars/human.png       (custom player portraits)
 *   assets/deeds/zurich.png        (per-tile or per-country isometric art)
 *   assets/ui/logo-tophat.png      (brand logo)
 */

export const CUSTOM_ASSETS = {
    ui: {
        // logo: './assets/ui/logo-tophat.png',
        // cornerDice: './assets/ui/corner-dice.png',
    },
    avatars: {
        // human: './assets/avatars/human.png',
        // marcus: './assets/avatars/marcus.png',
        // evelyn: './assets/avatars/evelyn.png',
        // leo: './assets/avatars/leo.png',
    },
    // Register by tile slug (e.g. 'boardwalk', 'zurich', 'tokyo') OR by color/country key (e.g. 'darkblue', 'switzerland', 'airport', 'utility')
    deeds: {
        // boardwalk: './assets/deeds/boardwalk.png',
        // zurich: './assets/deeds/zurich.png',
    }
};

export function slugifyTileName(name) {
    return String(name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
}

/**
 * Renders a circular player avatar (uses CUSTOM_ASSETS.avatars[id] if configured,
 * otherwise a polished gradient medallion with the player's avatar emoji).
 */
export function renderPlayerAvatarHtml(player, sizeClass = 'w-10 h-10 text-lg', extraClass = '') {
    if (!player) return '';
    const customSrc = CUSTOM_ASSETS.avatars?.[player.id];
    if (customSrc) {
        return `
            <div class="${sizeClass} rounded-full overflow-hidden ring-2 ring-white/25 shadow-lg shrink-0 bg-slate-900 ${extraClass}">
                <img src="${customSrc}" alt="${player.name}" class="w-full h-full object-cover" />
            </div>
        `;
    }
    return `
        <div class="${sizeClass} rounded-full ${player.badgeBg} flex items-center justify-center shadow-lg ring-2 ring-white/25 shrink-0 relative overflow-hidden ${extraClass}">
            <span class="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-black/35 pointer-events-none"></span>
            <span class="relative drop-shadow">${player.avatar}</span>
        </div>
    `;
}

/**
 * Renders the luxury Deed Inspector artwork thumbnail (left column of Deed card).
 * Checks CUSTOM_ASSETS.deeds[tileSlug] -> CUSTOM_ASSETS.deeds[tile.color] -> CUSTOM_ASSETS.deeds[tile.type]
 * and otherwise renders a crisp isometric SVG diorama matching the tile's color & building stage.
 */
export function renderDeedArtworkHtml(tile, houses = 0, accentHex = '#38bdf8') {
    if (!tile) return '';
    const slug = slugifyTileName(tile.name);
    const customSrc = CUSTOM_ASSETS.deeds?.[slug]
        || (tile.color && CUSTOM_ASSETS.deeds?.[tile.color])
        || (tile.isAirport && CUSTOM_ASSETS.deeds?.airport)
        || CUSTOM_ASSETS.deeds?.[tile.type];

    if (customSrc) {
        return `
            <div class="w-24 h-24 rounded-xl overflow-hidden border border-slate-600/60 bg-slate-950/90 shadow-lg shrink-0 relative">
                <img src="${customSrc}" alt="${tile.name}" class="w-full h-full object-cover" />
            </div>
        `;
    }

    const svgInner = buildDeedPlaceholderSvg(tile, houses, accentHex);
    const stageBadge = tile.type === 'property'
        ? (houses === 5 ? 'HOTEL' : houses > 0 ? `${houses}H` : 'LOT')
        : tile.isAirport
            ? 'IATA'
            : tile.type === 'payday'
                ? '+$200'
                : tile.type.toUpperCase().slice(0, 6);

    const badgeClasses = tile.type === 'payday'
        ? 'border-emerald-400/50 text-emerald-300'
        : 'border-amber-400/35 text-amber-300';

    return `
        <div class="w-24 h-24 rounded-xl overflow-hidden border border-slate-700/80 bg-gradient-to-br from-slate-900 via-[#0d182e] to-slate-950 shadow-inner shrink-0 relative flex items-center justify-center" title="Placeholder artwork (drop custom art in assets/deeds/)">
            ${svgInner}
            <span class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/85 border ${badgeClasses} text-[8px] font-mono font-bold tracking-wide">${stageBadge}</span>
        </div>
    `;
}

function buildDeedPlaceholderSvg(tile, houses, accentHex) {
    const color = accentHex || '#38bdf8';

    if (tile.type === 'railroad') {
        if (tile.isAirport) {
            return `
                <svg viewBox="0 0 96 96" class="w-full h-full">
                    <defs>
                        <radialGradient id="apGlow" cx="50%" cy="40%" r="60%">
                            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.35"/>
                            <stop offset="100%" stop-color="#091224" stop-opacity="0"/>
                        </radialGradient>
                    </defs>
                    <rect width="96" height="96" fill="url(#apGlow)"/>
                    <polygon points="48,78 14,60 48,44 82,60" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="1.2"/>
                    <line x1="28" y1="64" x2="68" y2="54" stroke="#facc15" stroke-width="2" stroke-dasharray="4 3"/>
                    <path d="M48 20 L53 38 L70 43 L70 47 L53 45 L51 56 L58 60 L58 63 L48 61 L38 63 L38 60 L45 56 L43 45 L26 47 L26 43 L43 38 Z" fill="#e2e8f0" stroke="#0f172a" stroke-width="1"/>
                </svg>
            `;
        }
        return `
            <svg viewBox="0 0 96 96" class="w-full h-full">
                <polygon points="48,78 14,62 48,46 82,62" fill="#1e293b" stroke="#94a3b8" stroke-opacity="0.45" stroke-width="1.2"/>
                <rect x="26" y="34" width="44" height="24" rx="5" fill="#475569" stroke="#cbd5e1" stroke-width="1.4"/>
                <rect x="31" y="39" width="14" height="9" rx="2" fill="#38bdf8" fill-opacity="0.75"/>
                <rect x="51" y="39" width="14" height="9" rx="2" fill="#38bdf8" fill-opacity="0.75"/>
                <circle cx="35" cy="60" r="4" fill="#f59e0b"/>
                <circle cx="61" cy="60" r="4" fill="#f59e0b"/>
            </svg>
        `;
    }

    if (tile.type === 'utility') {
        return `
            <svg viewBox="0 0 96 96" class="w-full h-full">
                <circle cx="48" cy="46" r="30" fill="#0f766e" fill-opacity="0.22" stroke="#2dd4bf" stroke-opacity="0.45" stroke-width="1.5"/>
                <polygon points="52,18 32,50 47,50 43,76 64,43 49,43" fill="#fbbf24" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
        `;
    }

    if (tile.type === 'property') {
        const isHotel = houses >= 5;
        const towerH = isHotel ? 42 : houses >= 3 ? 34 : houses >= 1 ? 26 : 18;
        const towerY = 62 - towerH;
        const roofColor = isHotel ? '#f59e0b' : color;
        return `
            <svg viewBox="0 0 96 96" class="w-full h-full">
                <defs>
                    <radialGradient id="propGlow" cx="50%" cy="35%" r="60%">
                        <stop offset="0%" stop-color="${color}" stop-opacity="0.38"/>
                        <stop offset="100%" stop-color="#091224" stop-opacity="0"/>
                    </radialGradient>
                </defs>
                <rect width="96" height="96" fill="url(#propGlow)"/>
                <!-- Isometric Ground Pad -->
                <polygon points="48,80 12,62 48,44 84,62" fill="#13223b" stroke="${color}" stroke-opacity="0.55" stroke-width="1.4"/>
                <polygon points="48,74 20,60 48,46 76,60" fill="#1e293b" stroke="#94a3b8" stroke-opacity="0.25"/>
                <!-- Isometric Main Building -->
                <polygon points="48,${towerY + 10} 28,${towerY + 2} 28,60 48,68" fill="#1e3a5f" stroke="#0f172a" stroke-width="1"/>
                <polygon points="48,${towerY + 10} 68,${towerY + 2} 68,60 48,68" fill="#0f2544" stroke="#0f172a" stroke-width="1"/>
                <polygon points="48,${towerY - 6} 28,${towerY + 2} 48,${towerY + 10} 68,${towerY + 2}" fill="${roofColor}" stroke="#fde68a" stroke-opacity="0.5" stroke-width="1"/>
                <!-- Warm Lit Windows -->
                <rect x="33" y="${towerY + 14}" width="4" height="5" rx="0.8" fill="#fde68a" opacity="0.85"/>
                <rect x="40" y="${towerY + 17}" width="4" height="5" rx="0.8" fill="#fde68a" opacity="0.85"/>
                <rect x="52" y="${towerY + 17}" width="4" height="5" rx="0.8" fill="#fbbf24" opacity="0.75"/>
                <rect x="59" y="${towerY + 14}" width="4" height="5" rx="0.8" fill="#fbbf24" opacity="0.75"/>
                ${isHotel ? `<circle cx="48" cy="${towerY - 10}" r="3.5" fill="#fbbf24" stroke="#fffbeb" stroke-width="1"/>` : ''}
            </svg>
        `;
    }

    // Special / Corner tiles
    const icon = tile.type === 'go'
        ? '🏁'
        : tile.type === 'jail'
            ? '⛓️'
            : tile.type === 'parking'
                ? '🅿️'
                : tile.type === 'payday'
                    ? '💵'
                    : tile.type === 'innergate'
                        ? '🌐'
                        : tile.type === 'transithub'
                            ? '🧭'
                            : tile.type === 'chance'
                                ? '❓'
                                : tile.type === 'chest'
                                    ? '📦'
                                    : tile.type === 'tax'
                                        ? '💸'
                                        : '🚓';
    return `<div class="text-3xl drop-shadow-lg">${icon}</div>`;
}