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

import { buildAnimatedDeedSvg } from './PropertyArtworks.js';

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
 * Renders the luxury Deed Inspector artwork thumbnail (top/center of Deed card).
 * Checks CUSTOM_ASSETS.deeds[tileSlug] -> CUSTOM_ASSETS.deeds[tile.color] -> CUSTOM_ASSETS.deeds[tile.type]
 * and otherwise renders a bespoke animated landmark SVG diorama reactive to houses, hotel, monopoly & mortgage.
 */
export function renderDeedArtworkHtml(tile, houses = 0, accentHex = '#38bdf8', options = {}) {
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

    const mortgaged = Boolean(options.mortgaged);
    const monopoly = Boolean(options.monopoly);
    const svgInner = buildAnimatedDeedSvg(tile, houses, accentHex, options)
        || buildDeedPlaceholderSvg(tile, houses, accentHex);

    const stageBadge = mortgaged
        ? 'MORT'
        : tile.type === 'property'
            ? (houses === 5 ? 'HOTEL' : houses > 0 ? `${houses}H` : 'LOT')
            : tile.isAirport
                ? (tile.short || 'IATA')
                : tile.type === 'payday'
                    ? '+$200'
                    : tile.type.toUpperCase().slice(0, 6);

    const badgeClasses = mortgaged
        ? 'border-rose-400/65 text-rose-300'
        : tile.type === 'payday'
            ? 'border-emerald-400/50 text-emerald-300'
            : houses === 5 || monopoly
                ? 'border-amber-300 text-amber-200'
                : 'border-amber-400/35 text-amber-300';

    const frameBorder = mortgaged
        ? 'border-rose-500/55'
        : (monopoly || houses > 0)
            ? 'border-amber-400/75 shadow-[0_0_16px_rgba(245,158,11,0.28)]'
            : 'border-slate-700/80';

    return `
        <div class="w-24 h-24 rounded-xl overflow-hidden border ${frameBorder} bg-slate-950 shadow-inner shrink-0 relative flex items-center justify-center" title="${tile.name} — Animated Landmark Diorama">
            ${svgInner}
            <span class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/90 border ${badgeClasses} text-[8px] font-mono font-bold tracking-wide">${stageBadge}</span>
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

/**
 * Normalizes Classic & World Chance/Chest cards into a uniform display descriptor:
 * { title, category ('Profit'|'Movement'|'Tax'), motif }
 */
export function inferCardMetadata(card, deckType = 'chance', deckMode = 'classic') {
    const action = card?.action || 'cash';
    const rawCat = card?.category;
    let category = rawCat;
    if (!category) {
        if (action === 'tax' || action === 'property_tax' || action === 'repairs' || action === 'pay_all_players' || action === 'jail') {
            category = 'Tax';
        } else if (action === 'goto' || action === 'move_relative' || action === 'nearest_railroad' || action === 'nearest_utility') {
            category = 'Movement';
        } else {
            category = 'Profit';
        }
    }

    let title = card?.title;
    if (!title) {
        const titleByAction = {
            cash: deckType === 'chest' ? 'Community Windfall' : 'Bank Dividend',
            tax: 'Fine & Assessment',
            airport_bonus: 'Airport Hub Royalties',
            passive_dividend: 'Property Dividend',
            property_tax: 'Real Estate Tax',
            jail_free: deckMode === 'world' ? 'Diplomatic Immunity' : 'Get Out of Jail Free',
            jail: deckMode === 'world' ? 'Interpol Arrest Warrant' : 'Go Directly to Jail',
            repairs: 'Building Repairs',
            pay_all_players: 'Table Payout',
            collect_all_players: 'Table Collection',
            move_relative: 'Express Detour',
            goto: 'Direct Travel',
            nearest_railroad: deckMode === 'world' ? 'Express Flight' : 'Railroad Express',
            nearest_utility: deckMode === 'world' ? 'Global Utility Surge' : 'Utility Service Call'
        };
        title = titleByAction[action] || (deckType === 'chest' ? 'Community Chest' : 'Chance Card');
    }

    let motif = 'profit';
    if (action === 'jail') motif = 'jail';
    else if (action === 'jail_free') motif = 'jail_free';
    else if (action === 'airport_bonus' || action === 'nearest_railroad') motif = 'airport';
    else if (action === 'nearest_utility') motif = 'utility';
    else if (action === 'goto' || action === 'move_relative') motif = 'flight';
    else if (action === 'tax' || action === 'property_tax' || action === 'repairs' || action === 'pay_all_players') motif = 'tax';
    else motif = 'profit';

    return { title, category, motif };
}

/**
 * Built-in SVG artwork for the 4 distinct Chance / Community Chest card backs.
 */
export function renderCardBackSvg(deckType = 'chance', deckMode = 'classic') {
    const isWorld = deckMode === 'world';
    const isChest = deckType === 'chest';

    const themes = {
        classic_chance: {
            bg1: '#7c2d12', bg2: '#ea580c', accent: '#fde047', border: '#fbbf24',
            title: 'CHANCE', sub: 'CLASSIC EDITION', symbol: '?'
        },
        classic_chest: {
            bg1: '#0c4a6e', bg2: '#0284c7', accent: '#fde68a', border: '#38bdf8',
            title: 'COMMUNITY CHEST', sub: 'CLASSIC EDITION', symbol: 'chest'
        },
        world_chance: {
            bg1: '#3b0764', bg2: '#be123c', accent: '#fda4af', border: '#fb7185',
            title: 'WORLD CHANCE', sub: 'GLOBAL TRANSIT', symbol: 'compass'
        },
        world_chest: {
            bg1: '#064e3b', bg2: '#047857', accent: '#6ee7b7', border: '#34d399',
            title: 'WORLD CHEST', sub: 'SOVEREIGN VAULT', symbol: 'globe_vault'
        }
    };

    const key = `${isWorld ? 'world' : 'classic'}_${isChest ? 'chest' : 'chance'}`;
    const t = themes[key];

    let centerGlyph = '';
    if (t.symbol === '?') {
        centerGlyph = `
            <circle cx="150" cy="182" r="56" fill="rgba(15,23,42,0.35)" stroke="${t.accent}" stroke-width="3" stroke-dasharray="7 5"/>
            <text x="150" y="210" text-anchor="middle" font-size="88" font-weight="900" font-family="Georgia, serif" fill="${t.accent}">?</text>
        `;
    } else if (t.symbol === 'chest') {
        centerGlyph = `
            <circle cx="150" cy="182" r="58" fill="rgba(15,23,42,0.35)" stroke="${t.accent}" stroke-width="2.5"/>
            <rect x="108" y="164" width="84" height="52" rx="8" fill="#92400e" stroke="${t.accent}" stroke-width="3"/>
            <path d="M106 172 C106 146, 194 146, 194 172 Z" fill="#b45309" stroke="${t.accent}" stroke-width="3"/>
            <rect x="142" y="166" width="16" height="22" rx="4" fill="${t.accent}"/>
            <circle cx="150" cy="177" r="3.5" fill="#0f172a"/>
        `;
    } else if (t.symbol === 'compass') {
        centerGlyph = `
            <circle cx="150" cy="182" r="60" fill="rgba(15,23,42,0.42)" stroke="${t.accent}" stroke-width="2.5" stroke-dasharray="5 4"/>
            <polygon points="150,124 164,170 210,182 164,194 150,240 136,194 90,182 136,170" fill="${t.accent}" opacity="0.9"/>
            <circle cx="150" cy="182" r="14" fill="#0f172a" stroke="#ffffff" stroke-width="2.5"/>
        `;
    } else {
        centerGlyph = `
            <circle cx="150" cy="182" r="58" fill="rgba(15,23,42,0.42)" stroke="${t.accent}" stroke-width="2.5"/>
            <circle cx="150" cy="182" r="36" fill="none" stroke="${t.accent}" stroke-width="2.5"/>
            <ellipse cx="150" cy="182" rx="17" ry="36" fill="none" stroke="${t.accent}" stroke-width="2"/>
            <line x1="114" y1="182" x2="186" y2="182" stroke="${t.accent}" stroke-width="2"/>
            <path d="M120 165 H180 M120 199 H180" stroke="${t.accent}" stroke-width="1.5" opacity="0.8"/>
        `;
    }

    return `
        <svg viewBox="0 0 300 400" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="cb_${key}" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="${t.bg1}"/>
                    <stop offset="100%" stop-color="${t.bg2}"/>
                </linearGradient>
                <pattern id="pat_${key}" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <circle cx="12" cy="12" r="1.4" fill="rgba(255,255,255,0.14)"/>
                </pattern>
            </defs>
            <rect width="300" height="400" rx="20" fill="url(#cb_${key})"/>
            <rect width="300" height="400" rx="20" fill="url(#pat_${key})"/>
            <rect x="14" y="14" width="272" height="372" rx="14" fill="none" stroke="${t.border}" stroke-width="2.5" opacity="0.85"/>
            <rect x="22" y="22" width="256" height="356" rx="10" fill="none" stroke="${t.accent}" stroke-width="1" stroke-dasharray="4 4" opacity="0.55"/>
            ${centerGlyph}
            <text x="150" y="294" text-anchor="middle" font-size="21" font-weight="900" letter-spacing="2" font-family="system-ui, sans-serif" fill="#ffffff">${t.title}</text>
            <text x="150" y="318" text-anchor="middle" font-size="10.5" font-weight="700" letter-spacing="3" font-family="system-ui, sans-serif" fill="${t.accent}">${t.sub}</text>
        </svg>
    `;
}

/**
 * Custom built-in vector emblems for the revealed front face of Chance/Chest cards.
 */
export function renderCardFrontSvg(motif = 'profit') {
    const emblems = {
        profit: `
            <circle cx="70" cy="48" r="38" fill="rgba(16,185,129,0.14)" stroke="#34d399" stroke-width="1.5"/>
            <ellipse cx="55" cy="58" rx="18" ry="7" fill="#d97706" stroke="#fde68a" stroke-width="1.5"/>
            <ellipse cx="55" cy="50" rx="18" ry="7" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.5"/>
            <ellipse cx="55" cy="42" rx="18" ry="7" fill="#fbbf24" stroke="#ffffff" stroke-width="1.5"/>
            <path d="M74 60 L88 34 L100 44 M88 34 L88 64" fill="none" stroke="#34d399" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="98" cy="24" r="3" fill="#fde047"/>
        `,
        flight: `
            <circle cx="70" cy="48" r="38" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="1.5"/>
            <path d="M36 62 C55 24, 85 24, 104 62" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-dasharray="4 4"/>
            <path d="M54 52 L88 36 L72 60 L66 50 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.8" stroke-linejoin="round"/>
            <circle cx="40" cy="60" r="4" fill="#fbbf24"/>
            <circle cx="100" cy="60" r="4" fill="#34d399"/>
        `,
        airport: `
            <circle cx="70" cy="48" r="38" fill="rgba(14,165,233,0.15)" stroke="#38bdf8" stroke-width="1.5"/>
            <rect x="42" y="64" width="56" height="6" rx="3" fill="#64748b"/>
            <path d="M70 22 L75 42 L98 48 L98 54 L75 50 L73 60 L82 64 L82 68 L70 65 L58 68 L58 64 L67 60 L65 50 L42 54 L42 48 L65 42 Z" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
        `,
        utility: `
            <circle cx="70" cy="48" r="38" fill="rgba(20,184,166,0.15)" stroke="#2dd4bf" stroke-width="1.5"/>
            <circle cx="70" cy="48" r="24" fill="none" stroke="#5eead4" stroke-width="1.5" stroke-dasharray="5 3"/>
            <polygon points="73,24 54,51 68,51 64,72 87,44 72,44" fill="#fde047" stroke="#0f766e" stroke-width="1.5" stroke-linejoin="round"/>
        `,
        tax: `
            <circle cx="70" cy="48" r="38" fill="rgba(244,63,94,0.14)" stroke="#fb7185" stroke-width="1.5"/>
            <rect x="46" y="26" width="48" height="44" rx="6" fill="#1e293b" stroke="#fb7185" stroke-width="2"/>
            <line x1="54" y1="38" x2="86" y2="38" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="54" y1="48" x2="78" y2="48" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round"/>
            <text x="70" y="65" text-anchor="middle" font-size="14" font-weight="900" fill="#fb7185">-$$$</text>
        `,
        jail_free: `
            <circle cx="70" cy="48" r="38" fill="rgba(251,191,36,0.16)" stroke="#fbbf24" stroke-width="1.5"/>
            <rect x="44" y="28" width="52" height="38" rx="6" fill="#1e3a8a" stroke="#fbbf24" stroke-width="2"/>
            <circle cx="70" cy="45" r="9" fill="none" stroke="#fde047" stroke-width="2"/>
            <path d="M56 58 H84" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/>
        `,
        jail: `
            <circle cx="70" cy="48" r="38" fill="rgba(239,68,68,0.16)" stroke="#ef4444" stroke-width="1.5"/>
            <rect x="44" y="25" width="52" height="46" rx="6" fill="#0f172a" stroke="#f87171" stroke-width="2"/>
            <line x1="56" y1="26" x2="56" y2="70" stroke="#cbd5e1" stroke-width="3.5"/>
            <line x1="70" y1="26" x2="70" y2="70" stroke="#cbd5e1" stroke-width="3.5"/>
            <line x1="84" y1="26" x2="84" y2="70" stroke="#cbd5e1" stroke-width="3.5"/>
            <circle cx="62" cy="48" r="6" fill="none" stroke="#ef4444" stroke-width="2.5"/>
            <circle cx="78" cy="48" r="6" fill="none" stroke="#ef4444" stroke-width="2.5"/>
        `
    };
    const inner = emblems[motif] || emblems.profit;
    return `<svg viewBox="0 0 140 96" class="w-32 h-22 mx-auto drop-shadow-lg" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}