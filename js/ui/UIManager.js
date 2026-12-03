import { COLOR_STYLES } from '../../data/board.js';
import { getDifficultyBadgeStyle } from '../models/Player.js';
import {
    renderPlayerAvatarHtml,
    renderDeedArtworkHtml,
    inferCardMetadata,
    renderCardBackSvg,
    renderCardFrontSvg
} from './AssetPlaceholders.js';

/**
 * Manages Main Menu, Roll-Off & Celebration screen, Double-Door transitions,
 * Cyber-Navy & Gold center-hub roster, Top/Bottom Deed Inspector with artwork,
 * Trade Modal, Build & Mortgage Modal, and Toast/Logs.
 */
export class UIManager {
    constructor(gameState, boardRenderer, buildEngine, tradeEngine, agentMaster) {
        this.state = gameState;
        this.boardRenderer = boardRenderer;
        this.buildEngine = buildEngine;
        this.tradeEngine = tradeEngine;
        this.agentMaster = agentMaster;
        this.selectedTradePartnerId = 'marcus';
        this.currentScreen = 'menu';
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    showScreen(screenName) {
        this.currentScreen = screenName;
        const map = {
            menu: 'screen-main-menu',
            rolloff: 'screen-rolloff',
            board: 'screen-board'
        };
        for (const [key, elId] of Object.entries(map)) {
            const el = document.getElementById(elId);
            if (!el) continue;
            el.classList.toggle('hidden', key !== screenName);
        }
    }

    /**
     * Plays the Double-Door Opening or Closing transition using the exact
     * .door-overlay / .is-visible / .doors-closed / .doors-open CSS classes.
     */
    async runDoorTransition(direction, onCovered) {
        const overlay = document.getElementById('door-overlay');
        if (!overlay) {
            if (onCovered) onCovered();
            return;
        }

        overlay.classList.remove('doors-closed');
        overlay.classList.add('doors-open', 'is-visible');
        void overlay.offsetWidth;

        overlay.classList.remove('doors-open');
        overlay.classList.add('doors-closed');
        await this.sleep(800);

        if (onCovered) onCovered();
        await this.sleep(direction === 'close' ? 240 : 180);

        overlay.classList.remove('doors-closed');
        overlay.classList.add('doors-open');
        await this.sleep(800);

        overlay.classList.remove('is-visible');
    }

    async transitionToBoardWithDoors() {
        await this.runDoorTransition('open', () => {
            this.showScreen('board');
            this.renderAll();
        });
    }

    syncMainMenuInputs() {
        const isWorld = this.state.isWorldMode();
        const tileCount = this.state.getTileCount();

        const startEl = document.getElementById('setting-starting-money');
        const housesEl = document.getElementById('setting-bank-houses');
        const hotelsEl = document.getElementById('setting-bank-hotels');
        const fpEl = document.getElementById('setting-free-parking');
        if (startEl) startEl.value = this.state.settings.startingMoney;
        if (housesEl) housesEl.value = this.state.settings.bankHouses;
        if (hotelsEl) hotelsEl.value = this.state.settings.bankHotels;
        if (fpEl) fpEl.checked = this.state.settings.freeParkingPotRule;

        const labelH = document.getElementById('label-bank-houses');
        const labelHt = document.getElementById('label-bank-hotels');
        if (labelH) labelH.textContent = `Bank Houses (${isWorld ? 'World: 80' : 'Classic: 32'})`;
        if (labelHt) labelHt.textContent = `Bank Hotels (${isWorld ? 'World: 30' : 'Classic: 12'})`;

        const menuBadge = document.getElementById('menu-edition-badge');
        if (menuBadge) {
            menuBadge.textContent = isWorld ? `${tileCount}-Tile World Edition` : '40-Tile Official Rules';
        }

        const classicBtn = document.getElementById('btn-mode-classic');
        const worldBtn = document.getElementById('btn-mode-world');
        if (classicBtn && worldBtn) {
            classicBtn.className = !isWorld
                ? 'text-left p-3.5 rounded-2xl border-2 border-amber-400 bg-slate-900/85 shadow-glow-amber transition'
                : 'text-left p-3.5 rounded-2xl border-2 border-slate-700/80 bg-slate-950/75 hover:border-amber-400/60 transition';
            worldBtn.className = isWorld
                ? 'text-left p-3.5 rounded-2xl border-2 border-sky-400 bg-sky-950/45 shadow-glow-cyan transition'
                : 'text-left p-3.5 rounded-2xl border-2 border-slate-700/80 bg-slate-950/75 hover:border-sky-400/60 transition';
        }

        this.renderRoleSelectors();
        this.renderResumeBanner();
    }

    /**
     * #5 Displays or hides the Main Menu Resume banner when a manual localStorage save exists.
     */
    renderResumeBanner() {
        const banner = document.getElementById('resume-saved-banner');
        if (!banner) return;

        let snap = null;
        try {
            const raw = localStorage.getItem('gemini_monopoly_saved_match_v1');
            if (raw) snap = JSON.parse(raw);
        } catch {
            snap = null;
        }

        if (!snap || snap.version !== 1 || !Array.isArray(snap.players) || snap.players.length === 0) {
            banner.classList.add('hidden');
            banner.innerHTML = '';
            return;
        }

        const human = snap.players.find(p => p.id === 'human') || snap.players[0];
        const isWorld = snap.boardMode === 'world';
        const editionLabel = isWorld ? '🌍 World Edition (86 Tiles)' : '🏛️ Classic Edition (40 Tiles)';
        const savedDate = snap.savedAt ? new Date(snap.savedAt).toLocaleString([], {
            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
        }) : 'Saved manually';

        banner.className = 'p-3.5 rounded-2xl border border-emerald-400/55 bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-slate-950/90 flex flex-wrap items-center justify-between gap-3 shadow-lg';
        banner.innerHTML = `
            <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-xs font-extrabold text-emerald-300">💾 Saved Match Ready</span>
                    <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-700 text-slate-200">${editionLabel}</span>
                </div>
                <div class="text-[11px] text-slate-300 font-mono">
                    Round ${snap.round || 1} • Your Cash: <span class="text-emerald-300 font-bold">$${human?.cash ?? 0}</span> • Saved ${this.boardRenderer.escapeHtml(savedDate)}
                </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="window.appDeleteSavedMatch()"
                    class="px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900/90 border border-rose-500/45 text-xs font-bold text-rose-200 transition"
                    title="Delete saved match">
                    🗑️ Delete
                </button>
                <button type="button" onclick="window.appResumeSavedMatch()"
                    class="px-4 py-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 border border-emerald-300/50 text-xs font-extrabold text-slate-950 shadow-lg transition">
                    ▶ Resume Saved Match
                </button>
            </div>
        `;
    }

    renderRollOffScreen() {
        const rollState = this.state.turnOrderRollState;
        const gridEl = document.getElementById('rolloff-cards-grid');
        const headlineEl = document.getElementById('rolloff-headline');
        const pillEl = document.getElementById('rolloff-edition-pill');
        const celebBanner = document.getElementById('rolloff-celebration-banner');
        const celebText = document.getElementById('rolloff-celebration-text');
        if (!rollState || !gridEl) return;

        if (pillEl) {
            pillEl.textContent = `🎲 ${this.state.boardConfig.name} (${this.state.tiles.length} Tiles) • Turn-Order Roll-Off`;
        }
        if (headlineEl) headlineEl.textContent = rollState.headline || 'Rolling 2 dice...';

        gridEl.innerHTML = rollState.entries.map(entry => {
            const p = this.state.getPlayer(entry.playerId);
            if (!p) return '';
            const isRolling = entry.status === 'rolling';
            const isTied = entry.status === 'tied';
            const isDone = entry.status === 'done';
            const isWinner = rollState.celebrating && rollState.winnerId === p.id;

            const cardClass = isWinner
                ? 'border-amber-400 bg-slate-900/90 celebrate-winner-card'
                : isRolling
                    ? 'border-amber-400 ring-2 ring-amber-400/60 bg-slate-900'
                    : isTied
                        ? 'border-rose-400/75 bg-rose-950/40'
                        : isDone && entry.rank === 1
                            ? 'border-sky-400/80 bg-slate-900/85'
                            : 'border-slate-700/80 bg-slate-950/80';

            return `
                <div class="p-4 rounded-2xl border-2 ${cardClass} flex flex-col items-center gap-2 transition">
                    ${renderPlayerAvatarHtml(p, 'w-12 h-12 text-2xl')}
                    <div>
                        <div class="text-sm font-extrabold ${p.textClass}">${this.boardRenderer.escapeHtml(p.name)}</div>
                        <div class="text-[10px] text-slate-400">${this.boardRenderer.escapeHtml(p.role)}</div>
                    </div>
                    <div class="flex items-center gap-2 mt-1">
                        <span class="w-9 h-9 rounded-xl bg-slate-950 border border-slate-700 font-mono text-base font-extrabold text-white flex items-center justify-center ${isRolling ? 'dice-rolling border-amber-400' : ''}">
                            ${isRolling ? '🎲' : (entry.d1 ?? '–')}
                        </span>
                        <span class="w-9 h-9 rounded-xl bg-slate-950 border border-slate-700 font-mono text-base font-extrabold text-white flex items-center justify-center ${isRolling ? 'dice-rolling border-amber-400' : ''}">
                            ${isRolling ? '🎲' : (entry.d2 ?? '–')}
                        </span>
                    </div>
                    <div class="text-xs font-mono ${isTied ? 'text-rose-300 font-bold' : isDone ? 'text-amber-300 font-extrabold' : 'text-slate-400'}">
                        ${isDone ? `#${entry.rank} • Total ${entry.total}` : isTied ? `TIE (${entry.total})` : isRolling ? 'Rolling...' : entry.total !== null ? `Total: ${entry.total}` : 'Waiting...'}
                    </div>
                </div>
            `;
        }).join('');

        if (celebBanner && celebText) {
            if (rollState.celebrating && rollState.winnerId) {
                const winner = this.state.getPlayer(rollState.winnerId);
                celebText.textContent = `🎉 ${winner.avatar} ${winner.name} wins the Roll-Off and takes Turn #1!`;
                celebBanner.classList.remove('hidden');
            } else {
                celebBanner.classList.add('hidden');
            }
        }
    }

    triggerRollOffCelebration(_winner) {
        const colors = ['#fbbf24', '#38bdf8', '#34d399', '#f43f5e', '#a855f7', '#f97316'];
        for (let i = 0; i < 42; i++) {
            const bit = document.createElement('div');
            bit.className = 'confetti-bit';
            bit.style.left = `${Math.random() * 100}vw`;
            bit.style.backgroundColor = colors[i % colors.length];
            bit.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 180)}px`);
            bit.style.setProperty('--rot', `${Math.round(320 + Math.random() * 480)}deg`);
            bit.style.setProperty('--dur', `${(1.6 + Math.random() * 1.1).toFixed(2)}s`);
            document.body.appendChild(bit);
            setTimeout(() => bit.remove(), 2900);
        }
    }

    renderAll() {
        this.boardRenderer.renderBoard();
        this.renderPlayersRoster();
        this.renderTileInspector();
        this.renderAgentPersonas();
        this.updateHeaderBadges();
    }

    renderAgentPersonas() {
        const container = document.getElementById('console-tab-personas');
        if (!container) return;
        const ais = this.state.players.filter(p => p.isAI);
        const econ = this.state.getEconomyProfile();
        container.innerHTML = ais.map(ai => {
            const effFloor = ai.getEffectiveReserveFloor(this.state);
            const diffStyle = getDifficultyBadgeStyle(ai.difficultyLevel);
            const sp = ai.simParams || {};
            return `
            <div class="p-3 rounded-xl bg-slate-950/75 border ${ai.borderClass}">
                <div class="flex items-center justify-between gap-1.5 mb-1.5 flex-wrap">
                    <div class="flex items-center gap-2">
                        ${renderPlayerAvatarHtml(ai, 'w-6 h-6 text-xs')}
                        <span class="text-xs font-bold ${ai.textClass}">${this.boardRenderer.escapeHtml(ai.name)} — ${this.boardRenderer.escapeHtml(ai.role)}</span>
                    </div>
                    <span class="text-[9px] font-mono px-1.5 py-0.5 rounded-full border ${diffStyle.badgeClass}">${diffStyle.label} • ${this.boardRenderer.escapeHtml(ai.difficulty || 'Medium')}</span>
                </div>
                <p class="text-[11px] text-slate-300 leading-relaxed">${this.boardRenderer.escapeHtml(ai.personaPrompt)}</p>
                <div class="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-mono text-sky-300/85">
                    <span title="Base $${ai.reserveFloor} scaled to $${econ.startingMoney} start">Floor $${effFloor}</span>
                    <span>•</span>
                    <span>Bias ${ai.colorBias ?? 0.5}</span>
                    <span>•</span>
                    <span>MaxH ${sp.max_house ?? 5}</span>
                    <span>•</span>
                    <span>Meta: ${econ.housingMeta}</span>
                </div>
            </div>
        `;
        }).join('');
    }

    updateHeaderBadges() {
        const cfg = this.state.boardConfig;
        const isWorld = this.state.isWorldMode();
        const tileCount = this.state.getTileCount();
        const airportCount = this.state.getRailroadTileIds().length;
        const payDaySalary = this.state.getPayDaySalary();

        const editionBadge = document.getElementById('header-edition-badge');
        if (editionBadge) {
            editionBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${isWorld ? 'bg-sky-400' : 'bg-amber-400'} animate-pulse"></span> ${isWorld ? `${tileCount}-Tile World Edition` : '40-Tile Official Rules'}`;
            editionBadge.className = isWorld
                ? 'hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-400/35'
                : 'hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-400/35';
        }

        const editionSub = document.getElementById('header-edition-subtitle');
        if (editionSub) {
            const payDayLabel = payDaySalary > 0 ? ` • Pay Day +$${payDaySalary}` : '';
            editionSub.textContent = isWorld
                ? `20 Countries • ${airportCount} Int'l Airports ($${cfg.railroadAdditivePerOwned}×owned) • GO +$${cfg.goSalary}${payDayLabel} • +$${cfg.passiveIncomeAmount}/deed every ${cfg.passiveIncomeInterval} turns`
                : 'OOP Multi-Agent Architecture • Parallel API Keys • Live Table Debate';
        }

        const jackpotEl = document.getElementById('header-jackpot');
        if (jackpotEl) {
            jackpotEl.textContent = this.state.settings.freeParkingPotRule
                ? `$${this.state.freeParkingPot}`
                : 'Official ($0)';
        }
        const roundEl = document.getElementById('turn-counter-badge');
        if (roundEl) roundEl.textContent = `Round ${this.state.round}`;

        const bankEl = document.getElementById('header-bank-supply');
        if (bankEl) {
            bankEl.textContent = `🏠 ${this.state.bankHousesAvailable} • 🏨 ${this.state.bankHotelsAvailable}`;
        }
    }

    renderPlayersRoster() {
        const rosterEl = document.getElementById('players-roster');
        if (!rosterEl) return;

        const isWorld = this.state.isWorldMode();
        const passiveAmt = this.state.boardConfig?.passiveIncomeAmount || 0;

        rosterEl.innerHTML = this.state.players.map((p, idx) => {
            const isCurrent = idx === this.state.currentPlayerIndex && !p.bankrupt;
            const owned = this.state.getPlayerOwnedTiles(p.id);
            const unmortgagedCount = this.state.getUnmortgagedOwnedCount(p.id);
            const netWorth = p.getNetWorth(this.state);
            const passivePayout = isWorld && passiveAmt > 0 ? unmortgagedCount * passiveAmt : 0;

            const cardHighlight = p.bankrupt
                ? 'bg-slate-950/45 border-slate-800/70 opacity-45'
                : isCurrent
                    ? 'bg-gradient-to-r from-sky-950/80 via-slate-900/90 to-slate-900/85 border-sky-400/75 shadow-glow-cyan'
                    : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700';

            const roleTitle = `${p.role}${p.isAI ? ` • Lv.${p.difficultyLevel}` : ''} • Net: $${netWorth}`;

            return `
                <div data-player-card-id="${p.id}" class="p-1.5 rounded-xl border transition min-w-0 ${cardHighlight}" title="${this.boardRenderer.escapeHtml(roleTitle)}">
                    <div class="flex items-center gap-1.5">
                        ${renderPlayerAvatarHtml(p, 'w-7 h-7 text-xs shrink-0', isCurrent ? 'ring-amber-300' : '')}
                        <div class="min-w-0 flex-1 leading-tight">
                            <div class="flex items-center gap-1 flex-wrap">
                                <span class="text-[11px] font-extrabold ${p.textClass}">${p.name}</span>
                                ${p.inJail ? '<span class="text-[9px] px-1 rounded bg-rose-500/20 text-rose-300 font-bold">JAIL</span>' : ''}
                                ${p.getOutOfJailCards > 0 ? `<span class="text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-300 font-bold">🎫×${p.getOutOfJailCards}</span>` : ''}
                                ${p.bankrupt ? '<span class="text-[9px] px-1 rounded bg-slate-800 text-slate-400 font-bold">OUT</span>' : ''}
                            </div>
                            <div class="font-mono text-xs font-extrabold text-white">$${p.cash}</div>
                        </div>
                    </div>
                    <div class="mt-1 text-[9px] text-slate-400 leading-tight truncate">
                        ${owned.length} deeds${isWorld && passivePayout > 0 ? ` • <span class="text-emerald-300">+$${passivePayout}/2t</span>` : ''} • Net $${netWorth}
                    </div>
                    ${owned.length > 0 ? `
                        <div class="flex flex-wrap gap-1 mt-1 pt-1 border-t border-slate-800/80">
                            ${owned.map(t => {
                const st = COLOR_STYLES[t.color] || COLOR_STYLES.railroad;
                const own = this.state.ownership[t.id];
                const houses = own?.houses || 0;
                const mort = own?.mortgaged ? ' (M)' : '';
                return `
                                    <span onclick="window.appInspectTile(${t.id})" title="${this.boardRenderer.escapeHtml(t.name)}"
                                        class="cursor-pointer px-1.5 py-0.5 rounded text-[9px] font-semibold ${st.bg} ${st.text} ${own?.mortgaged ? 'opacity-50 line-through' : ''}">
                                        ${t.flag ? `${t.flag} ` : ''}${t.short}${houses ? (houses === 5 ? '·🏨' : '·' + houses + 'H') : ''}${mort}
                                    </span>
                                `;
            }).join('')}
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');
    }

    renderTileInspector() {
        const tile = this.state.getTile(this.boardRenderer.selectedTileId) || this.state.getTile(0);
        const container = document.getElementById('tile-inspector-content');
        if (!tile || !container) return;

        const own = this.state.ownership[tile.id];
        const owner = own ? this.state.getPlayer(own.ownerId) : null;
        const isWorld = this.state.isWorldMode();
        const cfg = this.state.boardConfig;

        if (tile.type === 'property') {
            const style = COLOR_STYLES[tile.color] || COLOR_STYLES.brown;
            const isHumanOwner = owner?.id === 'human';
            const ringLabel = isWorld ? (tile.ring === 'inner' ? 'Inner Ring' : 'Outer Ring') : '';
            const isMonopoly = Boolean(owner && this.state.hasFullColorSet(owner.id, tile.color) && !this.state.hasAnyMortgagedInGroup(tile.color));
            const artworkHtml = renderDeedArtworkHtml(tile, own?.houses || 0, style.hex, {
                mortgaged: Boolean(own?.mortgaged),
                monopoly: isMonopoly
            });

            container.innerHTML = `
                <div class="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950/75 shadow-inner">
                    <div class="tile-color-bar px-3 py-2 ${style.bg} ${style.text} flex items-center justify-between gap-2">
                        <span class="font-extrabold text-xs tracking-tight">${tile.flag ? `${tile.flag} ` : ''}${tile.name}</span>
                        <span class="text-[10px] font-extrabold uppercase opacity-95">${style.label}</span>
                    </div>
                    <div class="p-3 space-y-2 text-[11px]">
                        <div class="flex flex-col items-center gap-2">
                            ${artworkHtml}
                            <div class="w-full min-w-0 space-y-1">
                                ${ringLabel ? `<div class="flex justify-between gap-1"><span class="text-slate-400">Zone:</span><span class="font-mono text-amber-300 font-semibold">${ringLabel} #${tile.id}</span></div>` : ''}
                                <div class="flex justify-between gap-1"><span class="text-slate-400">Price / Mort:</span><span class="font-mono font-bold text-white">$${tile.price} / $${tile.mortgage}</span></div>
                                <div class="flex justify-between gap-1"><span class="text-slate-400">Base / Set (2×):</span><span class="font-mono text-sky-300">$${tile.rents[0]} / $${tile.rents[0] * 2}</span></div>
                                <div class="flex justify-between gap-1"><span class="text-slate-400">🏨 Hotel Rent:</span><span class="font-mono font-bold text-amber-300">$${tile.rents[5]}</span></div>
                                <div class="flex justify-between gap-1"><span class="text-slate-400">House Cost:</span><span class="font-mono text-slate-200">$${tile.houseCost}</span></div>
                            </div>
                        </div>
                        <div class="px-2 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 flex justify-between items-center text-[10px]">
                            <span class="text-slate-400">1H / 2H / 3H / 4H:</span>
                            <span class="font-mono font-semibold text-emerald-300">$${tile.rents[1]} / $${tile.rents[2]} / $${tile.rents[3]} / $${tile.rents[4]}</span>
                        </div>
                        ${isWorld ? `<div class="flex justify-between text-[10px]"><span class="text-slate-400">Passive Dividend:</span><span class="font-mono text-emerald-300">+$${cfg.passiveIncomeAmount} / ${cfg.passiveIncomeInterval} turns</span></div>` : ''}
                        <div class="pt-1.5 border-t border-slate-800 flex justify-between items-center">
                            <span class="text-slate-400 flex items-center gap-1">👤 Owner:</span>
                            <span class="font-bold ${owner ? owner.textClass : 'text-slate-300'}">
                                ${owner ? `${owner.avatar} ${owner.name}${own.mortgaged ? ' [MORTGAGED]' : ` (${this.buildEngine.formatBuildingLabel(own.houses)})`}` : 'Unowned'}
                            </span>
                        </div>
                        ${isHumanOwner ? `
                            <div class="pt-1 flex gap-1.5">
                                ${own.mortgaged
                        ? `<button onclick="window.appUnmortgageTile(${tile.id})" class="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold text-white">Unmortgage ($${tile.getUnmortgageCost()})</button>`
                        : `<button onclick="window.appMortgageTile(${tile.id})" class="flex-1 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-[10px] font-bold text-white">Mortgage (+$${tile.mortgage})</button>`
                    }
                            </div>
                        ` : ''}
                        ${this.renderSetTrackerHtml(tile)}
                    </div>
                </div>
            `;
        } else if (tile.type === 'railroad') {
            const isAirport = Boolean(tile.isAirport);
            const airportCount = this.state.getRailroadTileIds().length;
            const perAirport = cfg.railroadAdditivePerOwned || 50;
            const maxAirportRent = airportCount * perAirport;
            const ownedCount = owner ? this.state.getOwnedTypeCount(owner.id, 'railroad') : 0;
            const artworkHtml = renderDeedArtworkHtml(tile, 0, isAirport ? '#0284c7' : '#64748b', {
                mortgaged: Boolean(own?.mortgaged),
                ownedCount
            });
            const rentLine = cfg.railroadRentMode === 'additive'
                ? `<div class="flex justify-between gap-1"><span class="text-slate-400">Rent:</span><span class="font-mono text-amber-300 font-semibold">$${perAirport}×owned ($${perAirport}→$${maxAirportRent})</span></div>`
                : `<div class="flex justify-between gap-1"><span class="text-slate-400">1–4 Owned:</span><span class="font-mono text-amber-300">$25/$50/$100/$200</span></div>`;
            container.innerHTML = `
                <div class="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950/75 shadow-inner">
                    <div class="tile-color-bar px-3 py-2 ${isAirport ? 'bg-sky-700' : 'bg-slate-700'} text-white flex items-center justify-between">
                        <span class="font-extrabold text-xs">${isAirport ? '✈️' : '🚂'} ${tile.name} ${isAirport ? `(${tile.short})` : ''}</span>
                        <span class="text-[10px] font-bold uppercase">${isAirport ? "Int'l Airport" : 'Railroad'}</span>
                    </div>
                    <div class="p-3 space-y-2 text-[11px]">
                        <div class="flex flex-col items-center gap-2">
                            ${artworkHtml}
                            <div class="w-full min-w-0 space-y-1">
                                <div class="flex justify-between gap-1"><span class="text-slate-400">Price / Mort:</span><span class="font-mono font-bold text-white">$${tile.price} / $${tile.mortgage}</span></div>
                                ${rentLine}
                                ${isWorld ? `<div class="flex justify-between gap-1"><span class="text-slate-400">Passive:</span><span class="font-mono text-emerald-300">+$${cfg.passiveIncomeAmount} / ${cfg.passiveIncomeInterval}t</span></div>` : ''}
                            </div>
                        </div>
                        <div class="pt-1.5 border-t border-slate-800 flex justify-between">
                            <span class="text-slate-400">👤 Owner:</span>
                            <span class="font-bold ${owner ? owner.textClass : 'text-slate-300'}">${owner ? `${owner.avatar} ${owner.name}${own.mortgaged ? ' [MORTGAGED]' : ''}` : 'Unowned'}</span>
                        </div>
                        ${this.renderSetTrackerHtml(tile)}
                    </div>
                </div>
            `;
        } else if (tile.type === 'utility') {
            const mults = cfg.utilityMultipliers || [4, 10];
            const ownedCount = owner ? this.state.getOwnedTypeCount(owner.id, 'utility') : 0;
            const artworkHtml = renderDeedArtworkHtml(tile, 0, '#0d9488', {
                mortgaged: Boolean(own?.mortgaged),
                ownedCount
            });
            container.innerHTML = `
                <div class="rounded-xl overflow-hidden border border-teal-700/70 bg-slate-950/75 shadow-inner">
                    <div class="tile-color-bar px-3 py-2 bg-teal-700 text-white flex items-center justify-between">
                        <span class="font-extrabold text-xs">⚡ ${tile.name}</span>
                        <span class="text-[10px] font-bold uppercase">Utility</span>
                    </div>
                    <div class="p-3 space-y-2 text-[11px]">
                        <div class="flex flex-col items-center gap-2">
                            ${artworkHtml}
                            <div class="w-full min-w-0 space-y-1">
                                <div class="flex justify-between gap-1"><span class="text-slate-400">Price / Mort:</span><span class="font-mono font-bold text-white">$${tile.price} / $${tile.mortgage}</span></div>
                                ${mults.map((m, idx) => `
                                    <div class="flex justify-between gap-1"><span class="text-slate-400">${idx + 1} Owned:</span><span class="font-mono ${idx === mults.length - 1 ? 'text-amber-300 font-bold' : 'text-teal-300'}">${m}× Dice</span></div>
                                `).join('')}
                            </div>
                        </div>
                        <div class="pt-1.5 border-t border-slate-800 flex justify-between">
                            <span class="text-slate-400">👤 Owner:</span>
                            <span class="font-bold ${owner ? owner.textClass : 'text-slate-300'}">${owner ? `${owner.avatar} ${owner.name}${own.mortgaged ? ' [MORTGAGED]' : ''}` : 'Unowned'}</span>
                        </div>
                        ${this.renderSetTrackerHtml(tile)}
                    </div>
                </div>
            `;
        } else {
            const goSal = this.state.getGoSalary();
            const payDaySal = this.state.getPayDaySalary();
            const deckHintChance = isWorld ? 'data/world_chance.json (32 cards)' : 'data/chance.json';
            const deckHintChest = isWorld ? 'data/world_chest.json (32 cards)' : 'data/chest.json';
            const artworkHtml = renderDeedArtworkHtml(tile, 0, tile.type === 'payday' ? '#10b981' : '#f59e0b');
            const titleClass = tile.type === 'payday' ? 'text-emerald-300' : 'text-amber-200';
            container.innerHTML = `
                <div class="p-3 rounded-xl bg-slate-950/75 border ${tile.type === 'payday' ? 'border-emerald-500/45' : 'border-slate-700/80'} text-xs flex flex-col items-center text-center gap-2">
                    ${artworkHtml}
                    <div class="w-full space-y-1 min-w-0">
                        <div class="font-extrabold ${titleClass}">${tile.name}</div>
                        <p class="text-slate-300 text-[11px] leading-snug">
                            ${tile.type === 'go' ? `Collect $${goSal} salary every time you pass or land on GO.` : ''}
                            ${tile.type === 'payday' ? `Collect $${payDaySal} Pay Day bonus every time you pass or land on this Inner Ring corner (Tile ${tile.id}).` : ''}
                            ${tile.type === 'jail' ? 'Just Visiting unless sent here by Go To Jail, Interpol, 3 doubles, or a card.' : ''}
                            ${tile.type === 'innergate' ? 'Southeast corner checkpoint of the Inner Ring.' : ''}
                            ${tile.type === 'transithub' ? 'Safe international resting hub on the Inner Ring.' : ''}
                            ${tile.type === 'parking' ? (this.state.settings.freeParkingPotRule ? `Claim accumulated pot ($${this.state.freeParkingPot}).` : `${tile.name}: safe resting space.`) : ''}
                            ${tile.type === 'gotojail' ? `Go directly to Jail (Tile ${this.state.getJailTileId()}). Do not pass GO, do not collect $${goSal}.` : ''}
                            ${tile.type === 'chance' ? `Draws a random card from ${deckHintChance}.` : ''}
                            ${tile.type === 'chest' ? `Draws a random card from ${deckHintChest}.` : ''}
                            ${tile.type === 'tax' ? `Pay $${tile.amount} tax.` : ''}
                        </p>
                    </div>
                </div>
            `;
        }
    }

    renderSetTrackerHtml(tile) {
        if (!tile) return '';
        let siblings = [];
        let title = '';

        if (tile.type === 'property' && tile.color) {
            siblings = this.state.getGroupTiles(tile.color);
            const st = COLOR_STYLES[tile.color] || COLOR_STYLES.brown;
            title = `${tile.flag ? `${tile.flag} ` : ''}${tile.country || st.label}`;
        } else if (tile.type === 'railroad') {
            siblings = this.state.getRailroadTileIds().map(id => this.state.getTile(id)).filter(Boolean);
            title = tile.isAirport ? "✈️ Int'l Airports" : '🚂 Railroads';
        } else if (tile.type === 'utility') {
            siblings = this.state.getUtilityTileIds().map(id => this.state.getTile(id)).filter(Boolean);
            title = '⚡ Utilities';
        }
        if (siblings.length === 0) return '';

        const currentOwn = this.state.ownership[tile.id];
        const refOwner = currentOwn ? this.state.getPlayer(currentOwn.ownerId) : null;
        const ownedMatchCount = refOwner
            ? siblings.filter(s => this.state.ownership[s.id]?.ownerId === refOwner.id).length
            : siblings.filter(s => Boolean(this.state.ownership[s.id])).length;
        const isFullMonopoly = tile.type === 'property' && refOwner && this.state.hasFullColorSet(refOwner.id, tile.color);

        const pillsHtml = siblings.map(sib => {
            const sibOwn = this.state.ownership[sib.id];
            const sibOwner = sibOwn ? this.state.getPlayer(sibOwn.ownerId) : null;
            const isCurrent = sib.id === tile.id;
            const houses = sibOwn?.houses || 0;
            const statusChip = !sibOwner
                ? '<span class="text-[9px] text-slate-500">Free</span>'
                : sibOwn.mortgaged
                    ? `<span class="text-[9px] font-mono text-rose-400 font-bold">${sibOwner.avatar} [M]</span>`
                    : `<span class="text-[9px] font-mono ${sibOwner.textClass} font-bold">${sibOwner.avatar}${houses > 0 ? (houses === 5 ? ' 🏨' : ` ${houses}H`) : ''}</span>`;

            return `
                <button type="button" onclick="window.appInspectTile(${sib.id})"
                    class="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border text-left transition ${isCurrent
                    ? 'border-amber-400/80 bg-slate-800/95'
                    : 'border-slate-800 bg-slate-900/75 hover:border-slate-600'
                }">
                    <span class="text-[10px] font-semibold ${isCurrent ? 'text-amber-200' : 'text-slate-200'} truncate">
                        ${sib.flag ? `${sib.flag} ` : ''}${this.boardRenderer.escapeHtml(sib.short || sib.name)}
                    </span>
                    ${statusChip}
                </button>
            `;
        }).join('');

        return `
            <div class="pt-2 border-t border-slate-800 space-y-1.5">
                <div class="flex items-center justify-between gap-1 text-[10px]">
                    <span class="font-extrabold text-slate-300 truncate">${this.boardRenderer.escapeHtml(title)} (${ownedMatchCount}/${siblings.length}${refOwner ? '' : ' owned'})</span>
                    ${isFullMonopoly ? '<span class="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/60 text-amber-300 font-black text-[9px]">👑 MONOPOLY</span>' : ''}
                </div>
                <div class="grid ${siblings.length >= 6 ? 'grid-cols-2' : 'grid-cols-1'} gap-1 max-h-36 overflow-y-auto pr-0.5">
                    ${pillsHtml}
                </div>
            </div>
        `;
    }

    renderRoleSelectors() {
        const presetsEl = document.getElementById('settings-difficulty-presets');
        const listEl = document.getElementById('settings-agent-roles');
        if (!presetsEl || !listEl) return;

        const rolesMap = this.agentMaster?.rolesMap || {};
        const entries = Object.entries(rolesMap);
        const locked = this.state.settingsLocked;

        const levelGroups = new Map();
        for (const [roleName, def] of entries) {
            const lvl = Number(def.difficulty_level) || 3;
            const diffLabel = def.difficulty || `Level ${lvl}`;
            if (!levelGroups.has(lvl)) {
                levelGroups.set(lvl, { level: lvl, label: diffLabel, roles: [] });
            }
            levelGroups.get(lvl).roles.push({ roleName, def });
        }
        const sortedGroups = Array.from(levelGroups.values()).sort((a, b) => a.level - b.level);
        sortedGroups.forEach(g => g.roles.sort((a, b) => a.roleName.localeCompare(b.roleName)));

        const presetButtons = [
            { mode: 'env', label: '↺ .env Default' },
            ...sortedGroups.map(g => ({
                mode: String(g.level),
                label: g.level === 5 ? '🔥 Lv.5 Nightmare' : `Lv.${g.level} ${g.label}`
            })),
            { mode: 'random', label: '🎲 Random Mix' }
        ];

        presetsEl.innerHTML = presetButtons.map(btn => `
            <button type="button" data-diff-preset="${btn.mode}" onclick="window.appApplyDifficultyPreset('${btn.mode}')"
                ${locked ? 'disabled' : ''}
                class="px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[10px] font-semibold text-amber-200 transition disabled:opacity-40 disabled:cursor-not-allowed">
                ${this.boardRenderer.escapeHtml(btn.label)}
            </button>
        `).join('');

        const optionsHtml = sortedGroups.map(g => `
            <optgroup label="Lv.${g.level} — ${this.boardRenderer.escapeHtml(g.label)}">
                ${g.roles.map(({ roleName }) =>
            `<option value="${this.boardRenderer.escapeHtml(roleName)}">${this.boardRenderer.escapeHtml(roleName)}</option>`
        ).join('')}
            </optgroup>
        `).join('');

        const ais = this.state.players.filter(p => p.isAI);
        listEl.innerHTML = ais.map(ai => `
            <div class="p-2.5 rounded-xl bg-slate-900/75 border ${ai.borderClass} space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        ${renderPlayerAvatarHtml(ai, 'w-7 h-7 text-sm')}
                        <span class="text-xs font-extrabold ${ai.textClass}">${this.boardRenderer.escapeHtml(ai.name)}</span>
                        <span id="setting-diff-${ai.id}" class="text-[10px] font-mono px-2 py-0.5 rounded-full border"></span>
                    </div>
                    <select id="setting-role-${ai.id}" onchange="window.appOnRoleSelectChange('${ai.id}')"
                        ${locked ? 'disabled' : ''}
                        class="min-w-[200px] px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:border-amber-400 disabled:opacity-50">
                        ${optionsHtml || `<option value="${this.boardRenderer.escapeHtml(ai.role)}">${this.boardRenderer.escapeHtml(ai.role)}</option>`}
                    </select>
                </div>
                <div id="setting-stats-${ai.id}" class="text-[10px] font-mono text-sky-300/85"></div>
                <p id="setting-desc-${ai.id}" class="text-[11px] text-slate-400 leading-snug"></p>
            </div>
        `).join('');

        for (const ai of ais) {
            const selectEl = document.getElementById(`setting-role-${ai.id}`);
            if (selectEl) {
                const matchOpt = Array.from(selectEl.options).find(o => o.value.toLowerCase() === (ai.role || '').toLowerCase());
                if (matchOpt) selectEl.value = matchOpt.value;
            }
            this.updateRoleCardPreview(ai.id);
        }
    }

    updateRoleCardPreview(agentId) {
        const selectEl = document.getElementById(`setting-role-${agentId}`);
        const diffEl = document.getElementById(`setting-diff-${agentId}`);
        const statsEl = document.getElementById(`setting-stats-${agentId}`);
        const descEl = document.getElementById(`setting-desc-${agentId}`);
        if (!selectEl || !diffEl || !statsEl || !descEl) return;

        const ai = this.state.getPlayer(agentId);
        const roleName = selectEl.value || ai?.role;
        const roleDef = this.agentMaster?.rolesMap?.[roleName];

        const lvl = roleDef?.difficulty_level ?? ai?.difficultyLevel ?? 3;
        const diffText = roleDef?.difficulty || ai?.difficulty || 'Medium';
        const diffStyle = getDifficultyBadgeStyle(lvl);
        diffEl.textContent = `${diffStyle.label} • ${diffText}`;
        diffEl.className = `text-[10px] font-mono px-2 py-0.5 rounded-full border ${diffStyle.badgeClass}`;

        const floor = roleDef?.reserve_floor ?? ai?.reserveFloor ?? 200;
        const bias = roleDef?.color_bias ?? ai?.colorBias ?? 0.5;
        const sp = roleDef?.sim_params || ai?.simParams || {};
        statsEl.textContent = `Base Floor $${floor} • Color Bias ${bias} • Max Houses ${sp.max_house ?? 5} • Trade Prop ${sp.trade_prop ?? 0.5}`;
        descEl.textContent = roleDef?.behaviours || ai?.personaPrompt || '';
    }

    applyDifficultyPreset(mode) {
        if (this.state.settingsLocked) return;
        const rolesMap = this.agentMaster?.rolesMap || {};
        const entries = Object.entries(rolesMap);
        if (entries.length === 0) return;

        const ais = this.state.players.filter(p => p.isAI);
        if (mode === 'env') {
            for (const ai of ais) {
                const envRole = this.agentMaster?.envBehaviors?.[ai.id]?.role;
                const selectEl = document.getElementById(`setting-role-${ai.id}`);
                if (selectEl && envRole) {
                    const match = Array.from(selectEl.options).find(o => o.value.toLowerCase() === envRole.toLowerCase());
                    if (match) selectEl.value = match.value;
                    this.updateRoleCardPreview(ai.id);
                }
            }
            this.showToast('Restored .env default personalities');
            return;
        }

        let pool = entries.map(([name]) => name);
        if (mode !== 'random') {
            const targetLevel = Number(mode);
            const exact = entries.filter(([, def]) => Number(def.difficulty_level) === targetLevel).map(([name]) => name);
            if (exact.length > 0) pool = exact;
        }

        const shuffled = [...pool].sort(() => Math.random() - 0.5);
        ais.forEach((ai, idx) => {
            const chosen = shuffled[idx % shuffled.length];
            const selectEl = document.getElementById(`setting-role-${ai.id}`);
            if (selectEl && chosen) {
                selectEl.value = chosen;
                this.updateRoleCardPreview(ai.id);
            }
        });

        const label = mode === 'random' ? 'Random Mix' : `Level ${mode}`;
        this.showToast(`Assigned ${label} AI personalities!`);
    }

    openTradeModal() {
        const activeAis = this.state.getActiveAis();
        if (activeAis.length === 0) return;
        if (!activeAis.some(a => a.id === this.selectedTradePartnerId)) {
            this.selectedTradePartnerId = activeAis[0].id;
        }
        document.getElementById('trade-validation-msg').classList.add('hidden');
        document.getElementById('trade-offer-cash').value = 0;
        document.getElementById('trade-request-cash').value = 0;
        document.getElementById('trade-offer-jail').value = 0;
        document.getElementById('trade-request-jail').value = 0;
        this.renderTradeModalContents();
        const modal = document.getElementById('trade-modal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closeTradeModal() {
        const modal = document.getElementById('trade-modal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    selectTradePartner(aiId) {
        this.selectedTradePartnerId = aiId;
        this.renderTradeModalContents();
    }

    renderTradeModalContents() {
        const human = this.state.getPlayer('human');
        const activeAis = this.state.getActiveAis();
        const targetAi = activeAis.find(a => a.id === this.selectedTradePartnerId) || activeAis[0];

        document.getElementById('trade-partner-selector').innerHTML = activeAis.map(ai => `
            <button type="button" onclick="window.appSelectTradePartner('${ai.id}')"
                class="p-2.5 rounded-xl border text-left transition ${ai.id === targetAi.id ? `${ai.borderClass} bg-slate-800 shadow-lg` : 'border-slate-800 bg-slate-950/60 hover:bg-slate-800/60'}">
                <div class="text-xs font-bold ${ai.textClass}">${ai.avatar} ${ai.name}</div>
                <div class="text-[10px] text-slate-400">${ai.role} • $${ai.cash}</div>
            </button>
        `).join('');

        document.getElementById('trade-human-cash-avail').textContent = `Max: $${human.cash}`;
        document.getElementById('trade-target-label').textContent = `${targetAi.name} Gives`;
        document.getElementById('trade-ai-cash-avail').textContent = `Max: $${targetAi.cash}`;
        document.getElementById('trade-offer-jail').max = human.getOutOfJailCards;
        document.getElementById('trade-request-jail').max = targetAi.getOutOfJailCards;

        const isTradeable = (t) => !t.color || !this.state.hasAnyHousesInGroup(t.color);
        const humanProps = this.state.getPlayerOwnedTiles('human').filter(isTradeable);
        const aiProps = this.state.getPlayerOwnedTiles(targetAi.id).filter(isTradeable);

        const renderCheckbox = (tile, name) => {
            const st = COLOR_STYLES[tile.color] || COLOR_STYLES.railroad;
            const mort = this.state.ownership[tile.id]?.mortgaged ? ' [MORT]' : '';
            return `
                <label class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 cursor-pointer text-xs">
                    <div class="flex items-center gap-2">
                        <input type="checkbox" name="${name}" value="${tile.id}" class="rounded accent-amber-500" />
                        <span class="w-2.5 h-2.5 rounded-full ${st.bg}"></span>
                        <span class="text-slate-200 font-medium">${tile.flag ? `${tile.flag} ` : ''}${tile.name}${mort}</span>
                    </div>
                    <span class="font-mono text-[11px] text-slate-400">$${tile.price}</span>
                </label>
            `;
        };

        document.getElementById('trade-human-props').innerHTML = humanProps.length
            ? humanProps.map(t => renderCheckbox(t, 'offer-prop')).join('')
            : '<p class="text-[11px] text-slate-500 italic">No unimproved tradeable properties.</p>';

        document.getElementById('trade-ai-props').innerHTML = aiProps.length
            ? aiProps.map(t => renderCheckbox(t, 'request-prop')).join('')
            : '<p class="text-[11px] text-slate-500 italic">No unimproved tradeable properties.</p>';
    }

    openBuildModal() {
        this.renderBuildModalList();
        const modal = document.getElementById('build-modal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closeBuildModal() {
        const modal = document.getElementById('build-modal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    renderBuildModalList() {
        const owned = this.state.getPlayerOwnedTiles('human');
        const container = document.getElementById('build-list');
        const bankSummary = document.getElementById('build-bank-summary');
        if (bankSummary) {
            bankSummary.textContent = `Bank Supply: ${this.state.bankHousesAvailable} Houses • ${this.state.bankHotelsAvailable} Hotels`;
        }

        if (owned.length === 0) {
            container.innerHTML = `<p class="text-xs text-slate-400 italic py-4 text-center">You don't own any properties yet.</p>`;
            return;
        }

        container.innerHTML = owned.map(tile => {
            const own = this.state.ownership[tile.id];
            const style = tile.getColorStyle() || COLOR_STYLES.railroad;
            const houses = own.houses || 0;
            const buildCheck = tile.type === 'property' ? this.state.canBuildOnTile('human', tile.id) : { ok: false, reason: 'Not buildable' };
            const sellCheck = tile.type === 'property' ? this.state.canSellBuildingOnTile('human', tile.id) : { ok: false };
            const mortCheck = this.buildEngine.canMortgageTile('human', tile.id);
            const unmortCheck = this.buildEngine.canUnmortgageTile('human', tile.id);

            return `
                <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/85 border border-slate-700/80">
                    <div>
                        <div class="flex items-center gap-2">
                            <span class="w-3 h-3 rounded-full ${style.bg}"></span>
                            <span class="text-xs font-bold text-white">${tile.flag ? `${tile.flag} ` : ''}${tile.name}</span>
                            ${own.mortgaged ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 font-bold">MORTGAGED</span>' : ''}
                        </div>
                        <div class="text-[10px] text-slate-400 mt-0.5">
                            ${tile.type === 'property'
                    ? `${this.buildEngine.formatBuildingLabel(houses)} • House $${tile.houseCost}`
                    : `Mortgage $${tile.mortgage}`}
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                        ${tile.type === 'property' ? `
                            <button onclick="window.appBuildHouse(${tile.id})" ${!buildCheck.ok ? 'disabled' : ''} title="${buildCheck.reason || 'Build'}"
                                class="px-2.5 py-1 rounded-lg text-[10px] font-bold ${buildCheck.ok ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">
                                +${houses === 4 ? '🏨 Hotel' : '🏠'} ($${tile.houseCost})
                            </button>
                            <button onclick="window.appSellHouse(${tile.id})" ${!sellCheck.ok ? 'disabled' : ''} title="${sellCheck.reason || 'Sell'}"
                                class="px-2 py-1 rounded-lg text-[10px] font-bold ${sellCheck.ok ? 'bg-slate-700 hover:bg-slate-600 text-white' : 'bg-slate-900 text-slate-600 cursor-not-allowed'}">
                                -Sell
                            </button>
                        ` : ''}
                        ${own.mortgaged
                    ? `<button onclick="window.appUnmortgageTile(${tile.id})" ${!unmortCheck.ok ? 'disabled' : ''} class="px-2 py-1 rounded-lg text-[10px] font-bold ${unmortCheck.ok ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Unmort ($${tile.getUnmortgageCost()})</button>`
                    : `<button onclick="window.appMortgageTile(${tile.id})" ${!mortCheck.ok ? 'disabled' : ''} title="${mortCheck.reason || 'Mortgage'}" class="px-2 py-1 rounded-lg text-[10px] font-bold ${mortCheck.ok ? 'bg-rose-700 hover:bg-rose-600 text-white' : 'bg-slate-900 text-slate-600 cursor-not-allowed'}">Mort (+$${tile.mortgage})</button>`
                }
                    </div>
                </div>
            `;
        }).join('');
    }

    addFeedMessage(sender, color, avatar, text) {
        this.state.feed.push({ sender, color, avatar, text });
        if (this.state.feed.length > 50) this.state.feed.shift();
        this.boardRenderer.renderCenterHub();
    }

    addMasterThoughtLog(agent, thought) {
        const logContainer = document.getElementById('console-tab-thoughts');
        if (!logContainer) return;
        const card = document.createElement('div');
        card.className = `p-2.5 rounded-xl bg-slate-950/80 border ${agent.borderClass || 'border-amber-400/35'} text-xs space-y-1 shadow-sm`;
        card.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                    ${renderPlayerAvatarHtml(agent, 'w-5 h-5 text-[10px]')}
                    <span class="font-bold text-[11px] ${agent.textClass || 'text-amber-300'}">${agent.name} • R${this.state.round}</span>
                </div>
                <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700/80 text-sky-300">AGENT LOG</span>
            </div>
            <p class="text-[11px] text-slate-300 leading-relaxed">${this.boardRenderer.escapeHtml(thought)}</p>
        `;
        logContainer.prepend(card);
    }

    setLlmStatus(label, pulsing) {
        const pill = document.getElementById('llm-status-pill');
        if (!pill) return;
        pill.textContent = label;
        pill.className = `text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${pulsing
            ? 'bg-sky-500/20 text-sky-300 border-sky-400/45 animate-pulse'
            : label === 'HEURISTIC'
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
            }`;
    }

    updateJsonViewer(obj) {
        const viewer = document.getElementById('raw-json-viewer');
        if (viewer) viewer.textContent = JSON.stringify(obj, null, 2);
    }

    showGameOver(winner) {
        document.getElementById('winner-title').textContent = `${winner.avatar} ${winner.name} Wins the Board!`;
        document.getElementById('winner-subtitle').textContent =
            `${winner.name} (${winner.role}) outlasted the table on ${this.state.boardConfig.name} with $${winner.getNetWorth(this.state)} net worth.`;

        const sorted = [...this.state.players].sort((a, b) => b.getNetWorth(this.state) - a.getNetWorth(this.state));
        document.getElementById('final-standings').innerHTML = sorted.map((p, idx) => `
            <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/85 border border-slate-800 text-xs">
                <span class="font-semibold ${p.textClass}">#${idx + 1} ${p.avatar} ${p.name}</span>
                <span class="font-mono text-slate-300">${p.bankrupt ? 'BANKRUPT' : '$' + p.getNetWorth(this.state)}</span>
            </div>
        `).join('');

        const awardsEl = document.getElementById('gameover-awards');
        if (awardsEl) {
            const stats = this.state.playerStats || {};
            const getStat = (pid, key) => stats[pid]?.[key] || 0;

            const rentEntries = Object.entries(this.state.tileRentEarned || {})
                .map(([tid, total]) => ({ tile: this.state.getTile(Number(tid)), total: Number(total) || 0 }))
                .filter(item => item.tile && item.total > 0)
                .sort((a, b) => b.total - a.total);
            const lethal = rentEntries[0];

            const rentMogul = [...this.state.players].sort((a, b) => getStat(b.id, 'rentCollected') - getStat(a.id, 'rentCollected'))[0];
            const dividendKing = [...this.state.players].sort((a, b) => getStat(b.id, 'dividendsEarned') - getStat(a.id, 'dividendsEarned'))[0];
            const jailBird = [...this.state.players].sort((a, b) => getStat(b.id, 'jailVisits') - getStat(a.id, 'jailVisits'))[0];

            const awards = [
                {
                    icon: '🏆',
                    label: 'Champion',
                    value: `${winner.avatar} ${winner.name} ($${winner.getNetWorth(this.state)})`,
                    cls: winner.textClass
                },
                {
                    icon: '💀',
                    label: 'Most Lethal Property',
                    value: lethal
                        ? `${lethal.tile.flag ? lethal.tile.flag + ' ' : ''}${lethal.tile.name} ($${lethal.total} rent)`
                        : 'No rent collected',
                    cls: 'text-rose-300'
                },
                {
                    icon: '💸',
                    label: 'Rent Mogul',
                    value: rentMogul ? `${rentMogul.avatar} ${rentMogul.name} ($${getStat(rentMogul.id, 'rentCollected')})` : '—',
                    cls: rentMogul?.textClass || 'text-emerald-300'
                },
                {
                    icon: '💰',
                    label: 'Dividend King',
                    value: dividendKing ? `${dividendKing.avatar} ${dividendKing.name} ($${getStat(dividendKing.id, 'dividendsEarned')})` : '—',
                    cls: dividendKing?.textClass || 'text-amber-300'
                },
                {
                    icon: '⛓️',
                    label: 'Most Time in Jail',
                    value: jailBird ? `${jailBird.avatar} ${jailBird.name} (${getStat(jailBird.id, 'jailVisits')}×)` : '—',
                    cls: jailBird?.textClass || 'text-slate-300'
                }
            ];

            awardsEl.innerHTML = `
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 mb-1.5">🏅 Post-Game Match Awards</div>
                ${awards.map(a => `
                    <div class="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-950/75 border border-slate-800/80 text-[11px]">
                        <span class="text-slate-300 font-semibold">${a.icon} ${a.label}</span>
                        <span class="font-bold font-mono ${a.cls}">${this.boardRenderer.escapeHtml(a.value)}</span>
                    </div>
                `).join('')}
            `;
        }

        const modal = document.getElementById('gameover-modal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    /**
     * #7 Opens the Quick Portfolio modal with live SVG Net Worth Graph, Most Lethal Properties, and Player Financial Table.
     */
    openPortfolioModal() {
        this.renderPortfolioModalBody();
        const modal = document.getElementById('portfolio-modal');
        if (!modal) return;
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closePortfolioModal() {
        const modal = document.getElementById('portfolio-modal');
        if (!modal) return;
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    renderPortfolioModalBody() {
        const body = document.getElementById('portfolio-modal-body');
        const sub = document.getElementById('portfolio-subtitle');
        if (!body) return;

        if (sub) {
            sub.textContent = `${this.state.boardConfig?.name || 'Monopoly'} • Round ${this.state.round} Live Analytics`;
        }

        const seriesColors = {
            human: '#22d3ee',
            marcus: '#fbbf24',
            evelyn: '#34d399',
            leo: '#fb7185'
        };

        // Build clean round-by-round point list including live current round state
        const rawSnaps = Array.isArray(this.state.netWorthSnapshots) ? [...this.state.netWorthSnapshots] : [];
        const liveValues = {};
        for (const p of this.state.players) {
            liveValues[p.id] = p.bankrupt ? 0 : p.getNetWorth(this.state);
        }
        if (rawSnaps.length === 0) {
            rawSnaps.push({ round: this.state.round, values: liveValues });
        } else {
            const last = rawSnaps[rawSnaps.length - 1];
            if (last.round === this.state.round) {
                rawSnaps[rawSnaps.length - 1] = { round: this.state.round, values: liveValues };
            } else {
                rawSnaps.push({ round: this.state.round, values: liveValues });
            }
        }

        const points = rawSnaps.length === 1
            ? [rawSnaps[0], { round: rawSnaps[0].round, values: liveValues }]
            : rawSnaps;

        let maxVal = 500;
        for (const pt of points) {
            for (const p of this.state.players) {
                const v = Number(pt.values?.[p.id]) || 0;
                if (v > maxVal) maxVal = v;
            }
        }
        const yMax = Math.ceil(maxVal / 500) * 500;
        const W = 600;
        const H = 190;
        const padL = 52;
        const padR = 16;
        const padT = 16;
        const padB = 28;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        const xForIdx = (idx) => points.length <= 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
        const yForVal = (val) => padT + plotH - (Math.max(0, val) / yMax) * plotH;

        const gridLines = [0, 0.25, 0.5, 0.75, 1].map(frac => {
            const val = Math.round(yMax * frac);
            const y = yForVal(val).toFixed(1);
            return `
                <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(148,163,184,0.16)" stroke-dasharray="3 3"/>
                <text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" font-size="9" font-family="monospace" fill="#94a3b8">$${val}</text>
            `;
        }).join('');

        const roundStep = Math.max(1, Math.ceil(points.length / 8));
        const xLabels = points.map((pt, idx) => {
            if (idx !== 0 && idx !== points.length - 1 && idx % roundStep !== 0) return '';
            const x = xForIdx(idx).toFixed(1);
            return `<text x="${x}" y="${H - 8}" text-anchor="middle" font-size="9" font-family="monospace" fill="#94a3b8">R${pt.round}</text>`;
        }).join('');

        const polylines = this.state.players.map(p => {
            const color = seriesColors[p.id] || '#e2e8f0';
            const coords = points.map((pt, idx) => `${xForIdx(idx).toFixed(1)},${yForVal(pt.values?.[p.id] || 0).toFixed(1)}`);
            const lastPt = points[points.length - 1];
            const lx = xForIdx(points.length - 1).toFixed(1);
            const ly = yForVal(lastPt.values?.[p.id] || 0).toFixed(1);
            return `
                <polyline fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${coords.join(' ')}" />
                <circle cx="${lx}" cy="${ly}" r="3.8" fill="${color}" stroke="#020617" stroke-width="1.5" />
            `;
        }).join('');

        const legendHtml = this.state.players.map(p => `
            <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold ${p.textClass}">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${seriesColors[p.id] || '#e2e8f0'}"></span>
                ${p.avatar} ${this.boardRenderer.escapeHtml(p.name)}
            </span>
        `).join('');

        const stats = this.state.playerStats || {};
        const lethalTiles = Object.entries(this.state.tileRentEarned || {})
            .map(([tid, total]) => ({ tile: this.state.getTile(Number(tid)), total: Number(total) || 0 }))
            .filter(item => item.tile && item.total > 0)
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);

        const lethalHtml = lethalTiles.length > 0
            ? lethalTiles.map((item, idx) => {
                const own = this.state.ownership[item.tile.id];
                const owner = own ? this.state.getPlayer(own.ownerId) : null;
                const st = COLOR_STYLES[item.tile.color] || COLOR_STYLES.railroad;
                return `
                    <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="text-[11px] font-mono text-slate-500">#${idx + 1}</span>
                            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${st.bg}"></span>
                            <span class="font-bold text-slate-100 truncate">${item.tile.flag ? item.tile.flag + ' ' : ''}${this.boardRenderer.escapeHtml(item.tile.name)}</span>
                            ${owner ? `<span class="text-[10px] ${owner.textClass}">(${owner.avatar} ${this.boardRenderer.escapeHtml(owner.name)})</span>` : ''}
                        </div>
                        <span class="font-mono font-extrabold text-rose-300">$${item.total}</span>
                    </div>
                `;
            }).join('')
            : '<p class="text-[11px] text-slate-500 italic px-1">No rent has been paid on any property yet.</p>';

        const rowsHtml = [...this.state.players]
            .sort((a, b) => b.getNetWorth(this.state) - a.getNetWorth(this.state))
            .map(p => {
                const nw = p.bankrupt ? 0 : p.getNetWorth(this.state);
                const assets = Math.max(0, nw - Math.max(0, p.cash));
                const ps = stats[p.id] || {};
                return `
                    <tr class="border-t border-slate-800/80">
                        <td class="py-2 pr-2 font-bold ${p.textClass}">${p.avatar} ${this.boardRenderer.escapeHtml(p.name)}${p.bankrupt ? ' <span class="text-[9px] text-rose-400">[OUT]</span>' : ''}</td>
                        <td class="py-2 px-2 text-right font-mono text-white">$${p.cash}</td>
                        <td class="py-2 px-2 text-right font-mono text-slate-300">$${assets}</td>
                        <td class="py-2 px-2 text-right font-mono font-bold text-amber-300">$${nw}</td>
                        <td class="py-2 px-2 text-right font-mono text-emerald-300">+$${ps.rentCollected || 0}</td>
                        <td class="py-2 px-2 text-right font-mono text-rose-300">-$${ps.rentPaid || 0}</td>
                        <td class="py-2 px-2 text-right font-mono text-sky-300">+$${ps.dividendsEarned || 0}</td>
                        <td class="py-2 pl-2 text-right font-mono text-slate-400">${ps.jailVisits || 0}×</td>
                    </tr>
                `;
            }).join('');

        body.innerHTML = `
            <div class="p-3.5 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">📈 Net Worth Trajectory</span>
                    <div class="flex flex-wrap items-center gap-3">${legendHtml}</div>
                </div>
                <svg viewBox="0 0 ${W} ${H}" class="w-full h-44 overflow-visible" xmlns="http://www.w3.org/2000/svg">
                    ${gridLines}
                    ${xLabels}
                    ${polylines}
                </svg>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-1 gap-3">
                <div class="p-3.5 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-2">
                    <div class="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">💀 Most Lethal Properties (Rent Extracted)</div>
                    <div class="space-y-1.5">${lethalHtml}</div>
                </div>
            </div>

            <div class="p-3.5 rounded-2xl bg-slate-950/85 border border-slate-800 overflow-x-auto">
                <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 mb-2">💼 Player Financial Ledger</div>
                <table class="w-full text-[11px]">
                    <thead class="text-[10px] uppercase text-slate-400">
                        <tr>
                            <th class="text-left pb-1.5">Player</th>
                            <th class="text-right pb-1.5 px-2">Cash</th>
                            <th class="text-right pb-1.5 px-2">Deeds/Bldg</th>
                            <th class="text-right pb-1.5 px-2">Net Worth</th>
                            <th class="text-right pb-1.5 px-2">Rent In</th>
                            <th class="text-right pb-1.5 px-2">Rent Out</th>
                            <th class="text-right pb-1.5 px-2">Dividends</th>
                            <th class="text-right pb-1.5 pl-2">Jail</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        `;
    }

    showToast(msg) {
        const toast = document.getElementById('toast-banner');
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.remove('hidden');
        clearTimeout(window._toastTimer);
        window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
    }

    /**
     * #3 Player-card anchored floating cash badge (+$400 GO, -$350 Rent, etc.) in a fixed viewport overlay.
     */
    spawnCashPopup(playerId, delta, label = '') {
        const amt = Math.round(Number(delta) || 0);
        if (!playerId || amt === 0) return;
        const layer = document.getElementById('floating-cash-layer');
        const cardEl = document.querySelector(`#players-roster [data-player-card-id="${playerId}"]`);
        if (!layer || !cardEl) return;

        const rect = cardEl.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        window._cashPopupSeq = window._cashPopupSeq || {};
        const seq = (window._cashPopupSeq[playerId] || 0) % 4;
        window._cashPopupSeq[playerId] = seq + 1;

        const isPositive = amt > 0;
        const absText = `${isPositive ? '+' : '-'}$${Math.abs(amt)}`;
        const badge = document.createElement('div');
        badge.className = `cash-float-badge inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-mono font-black shadow-xl backdrop-blur-sm ${isPositive
                ? 'bg-emerald-950/95 border-emerald-400/80 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.45)]'
                : 'bg-rose-950/95 border-rose-400/80 text-rose-300 shadow-[0_0_14px_rgba(244,63,94,0.45)]'
            }`;

        const xOffset = (seq - 1.5) * 10;
        const yOffset = seq * 12;
        badge.style.left = `${Math.round(rect.left + rect.width * 0.54 + xOffset)}px`;
        badge.style.top = `${Math.round(rect.top + 6 + yOffset)}px`;

        const tagHtml = label
            ? `<span class="text-[9px] font-sans font-bold uppercase tracking-wider px-1.5 py-0.2 rounded ${isPositive ? 'bg-emerald-500/25 text-emerald-200' : 'bg-rose-500/25 text-rose-200'}">${this.boardRenderer.escapeHtml(label)}</span>`
            : '';
        badge.innerHTML = `<span>${absText}</span>${tagHtml}`;

        layer.appendChild(badge);
        setTimeout(() => badge.remove(), 1500);
    }

    /**
     * #1 "Go To Jail" Stage Spotlight, Police Strobe & Iron Bars Cutscene (~2.5s auto-dismiss, click anywhere to skip).
     */
    showJailCutscene(player, reason = 'Sent directly to Jail!', stampText = 'GO TO JAIL') {
        const overlay = document.getElementById('jail-cutscene-overlay');
        const stage = document.getElementById('jail-cutscene-stage');
        if (!overlay || !stage || !player) return Promise.resolve();

        const barsHtml = Array.from({ length: 6 }, () => '<span class="jail-iron-bar"></span>').join('');
        stage.innerHTML = `
            <div class="jail-stage-shake flex flex-col items-center">
                <div class="relative mb-5">
                    <div class="w-32 h-32 rounded-2xl bg-slate-900/90 border border-slate-500/70 flex items-center justify-center shadow-[0_0_55px_rgba(254,249,195,0.28)]">
                        ${renderPlayerAvatarHtml(player, 'w-24 h-24 text-5xl', 'ring-4 ring-white/85')}
                    </div>
                    <div class="jail-bars-cage">${barsHtml}</div>
                </div>
                <div class="jail-stamp-badge px-5 py-1.5 rounded-xl border-4 border-rose-500 bg-rose-950/90 text-rose-200 font-black tracking-widest text-lg sm:text-xl uppercase shadow-[0_0_25px_rgba(244,63,94,0.65)]">
                    🚨 ${this.boardRenderer.escapeHtml(stampText)}
                </div>
                <div class="mt-3 text-base font-extrabold ${player.textClass}">${this.boardRenderer.escapeHtml(player.name)}</div>
                <p class="mt-1 text-xs sm:text-sm text-slate-200 max-w-sm leading-snug">${this.boardRenderer.escapeHtml(reason)}</p>
                <div class="mt-4 text-[10px] uppercase tracking-widest text-slate-400/90">Click anywhere to skip</div>
            </div>
        `;

        overlay.classList.remove('hidden');
        overlay.classList.add('flex');

        return new Promise(resolve => {
            let done = false;
            const cleanup = () => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                overlay.removeEventListener('click', cleanup);
                overlay.classList.add('hidden');
                overlay.classList.remove('flex');
                resolve();
            };
            const timer = setTimeout(cleanup, 2500);
            overlay.addEventListener('click', cleanup);
        });
    }

    /**
     * #2 Centered 3D Card-Flip Reveal with custom SVG deck back & vector front emblem (~2.4s auto-dismiss, click anywhere to skip).
     */
    showCardReveal(player, deckType, deckMode, card) {
        const overlay = document.getElementById('card-flip-overlay');
        const container = document.getElementById('card-flip-container');
        if (!overlay || !container || !card) return Promise.resolve();

        const isWorld = deckMode === 'world';
        const isChest = deckType === 'chest';
        const deckLabel = isWorld
            ? (isChest ? 'World Chest' : 'World Chance')
            : (isChest ? 'Community Chest' : 'Chance');

        const meta = inferCardMetadata(card, deckType, deckMode);
        const catStyle = meta.category === 'Tax'
            ? 'bg-rose-500/20 text-rose-300 border-rose-400/50'
            : meta.category === 'Movement'
                ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50';
        const frameBorder = meta.category === 'Tax'
            ? 'border-rose-400/65'
            : meta.category === 'Movement'
                ? 'border-sky-400/65'
                : 'border-amber-400/75';

        container.innerHTML = `
            <div class="mb-3 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900/95 border border-slate-700/80 shadow-lg">
                ${renderPlayerAvatarHtml(player, 'w-6 h-6 text-xs')}
                <span class="text-xs font-extrabold ${player.textClass}">${this.boardRenderer.escapeHtml(player.name)}</span>
                <span class="text-[11px] text-slate-300">drew ${this.boardRenderer.escapeHtml(deckLabel)}</span>
            </div>
            <div class="card-flip-scene">
                <div id="active-card-flip-inner" class="card-flip-inner">
                    <div class="card-face card-face-back shadow-2xl border-2 border-amber-300/60 bg-slate-950">
                        ${renderCardBackSvg(deckType, deckMode)}
                    </div>
                    <div class="card-face card-face-front shadow-2xl border-2 ${frameBorder} bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 p-5 flex flex-col justify-between text-center">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-700 text-amber-200">${this.boardRenderer.escapeHtml(deckLabel)}</span>
                            <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${catStyle}">${this.boardRenderer.escapeHtml(meta.category)}</span>
                        </div>
                        <div class="my-2 flex items-center justify-center">
                            ${renderCardFrontSvg(meta.motif)}
                        </div>
                        <div class="space-y-2">
                            <h3 class="text-base font-black text-white leading-tight">${this.boardRenderer.escapeHtml(meta.title)}</h3>
                            <p class="text-xs text-slate-200 leading-relaxed px-1">${this.boardRenderer.escapeHtml(card.text)}</p>
                        </div>
                        <div class="pt-2 border-t border-slate-800/80 text-[10px] uppercase tracking-widest text-slate-400">
                            Click anywhere to continue
                        </div>
                    </div>
                </div>
            </div>
        `;

        overlay.classList.remove('hidden');
        overlay.classList.add('flex');

        const flipTimer = setTimeout(() => {
            const inner = document.getElementById('active-card-flip-inner');
            if (inner) inner.classList.add('is-flipped');
        }, 160);

        return new Promise(resolve => {
            let done = false;
            const cleanup = () => {
                if (done) return;
                done = true;
                clearTimeout(flipTimer);
                clearTimeout(autoTimer);
                overlay.removeEventListener('click', cleanup);
                overlay.classList.add('hidden');
                overlay.classList.remove('flex');
                resolve();
            };
            const autoTimer = setTimeout(cleanup, 2400);
            overlay.addEventListener('click', cleanup);
        });
    }
}