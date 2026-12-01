import { renderPlayerAvatarHtml } from './AssetPlaceholders.js';

/**
 * Renders both the 40-tile 11x11 Classic Monopoly board and the 96-tile 14x14
 * World Edition double-ring board (52 Outer + 44 Inner) in the luxury Cyber-Navy
 * & Gold theme with glowing Gateway Arrows, country flags, IATA airports,
 * building indicators, circular tokens, and the frosted-glass Center Hub.
 */
export class BoardRenderer {
    constructor(gameState, buildEngine, callbacks) {
        this.state = gameState;
        this.buildEngine = buildEngine;
        this.callbacks = callbacks;
        this.selectedTileId = gameState?.boardConfig?.defaultSelectedTileId ?? 39;
        this.activeSpeechBubbles = {};
    }

    triggerSpeechBubble(agentId, text) {
        this.activeSpeechBubbles[agentId] = {
            text: text.length > 72 ? text.slice(0, 69) + '...' : text,
            expiresAt: Date.now() + 5200
        };
        this.renderBoard();
        clearTimeout(window[`_bubbleTimer_${agentId}`]);
        window[`_bubbleTimer_${agentId}`] = setTimeout(() => {
            delete this.activeSpeechBubbles[agentId];
            this.renderBoard();
        }, 5250);
    }

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    captureChatInputState() {
        const input = document.getElementById('board-talk-input');
        if (!input) return null;
        this.state.boardTalkDraft = input.value;
        if (document.activeElement !== input) return null;
        return {
            selStart: input.selectionStart,
            selEnd: input.selectionEnd
        };
    }

    restoreChatInputState(chatFocusState) {
        if (!chatFocusState) return;
        const input = document.getElementById('board-talk-input');
        if (!input) return;
        input.focus();
        if (chatFocusState.selStart !== null && chatFocusState.selEnd !== null) {
            input.setSelectionRange(chatFocusState.selStart, chatFocusState.selEnd);
        }
    }

    renderBoard() {
        const boardEl = document.getElementById('monopoly-board');
        if (!boardEl) return;

        const isWorld = this.state.isWorldMode();
        boardEl.classList.toggle('monopoly-board-world', isWorld);
        boardEl.classList.toggle('monopoly-board', !isWorld);

        const chatFocusState = this.captureChatInputState();
        let html = '';
        for (const tile of this.state.tiles) {
            html += this.renderSingleTile(tile, isWorld);
        }
        const centerClass = isWorld ? 'board-center-world' : 'board-center';
        html += `<div id="board-center-hub" class="${centerClass} rounded-xl bg-[#0a1324]/92 backdrop-blur-md border border-slate-700/75 p-2.5 sm:p-3.5 flex flex-col justify-between overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"></div>`;
        boardEl.innerHTML = html;
        this.renderCenterHub(chatFocusState);
    }

    getSpecialIcon(tile) {
        if (tile.type === 'chance') return '❓';
        if (tile.type === 'chest') return '📦';
        if (tile.type === 'tax') return '💸';
        if (tile.type === 'railroad') return tile.isAirport ? '✈️' : '🚂';
        if (tile.type === 'utility') {
            if (tile.utilityKind === 'water') return '💧';
            if (tile.utilityKind === 'fiber') return '🌐';
            if (tile.utilityKind === 'satellite') return '🛰️';
            return '⚡';
        }
        return '';
    }

    getCornerIcon(tile) {
        if (tile.type === 'go') return '🏁';
        if (tile.type === 'jail') return '⛓️';
        if (tile.type === 'parking') return tile.ring === 'inner' ? '🏛️' : '🅿️';
        if (tile.type === 'innergate') return '🌐';
        if (tile.type === 'transithub') return '🧭';
        return '🚓';
    }

    renderSingleTile(tile, isWorld = false) {
        const own = this.state.ownership[tile.id];
        const owner = own ? this.state.getPlayer(own.ownerId) : null;
        const playersHere = this.state.players.filter(p => !p.bankrupt && p.pos === tile.id);
        const isSelected = this.selectedTileId === tile.id;
        const style = tile.getColorStyle();
        const speakingPlayer = playersHere.find(
            p => this.activeSpeechBubbles[p.id] && this.activeSpeechBubbles[p.id].expiresAt > Date.now()
        );

        let ringClass = 'border-slate-700/75';
        if (owner) ringClass = owner.borderClass;
        if (isSelected) ringClass = 'border-amber-300 ring-2 ring-amber-400/70 shadow-glow-amber';

        const innerRingClass = isWorld && tile.ring === 'inner' ? 'tile-inner-ring' : '';
        const mortgagedClass = own?.mortgaged ? 'tile-mortgaged opacity-75' : '';
        const housesHtml = own?.houses
            ? `<span class="${isWorld ? 'text-[6px] sm:text-[7px]' : 'text-[7px] sm:text-[8px]'} leading-none tracking-tighter drop-shadow">${this.buildEngine.formatBuildingIcons(own.houses)}</span>`
            : '';

        const isJailTile = tile.id === this.state.getJailTileId();
        const tokensHtml = this.renderTokens(playersHere, isJailTile, isWorld);
        const bubbleHtml = speakingPlayer ? `
            <div class="speech-bubble-float absolute -top-11 left-1/2 -translate-x-1/2 z-40 w-36 sm:w-44 px-2.5 py-1 rounded-xl bg-slate-950/95 border border-amber-400/75 shadow-2xl pointer-events-none text-center">
                <div class="text-[9px] font-extrabold ${speakingPlayer.textClass}">${speakingPlayer.avatar} ${speakingPlayer.name}</div>
                <div class="text-[9px] text-slate-100 leading-tight line-clamp-2">"${this.escapeHtml(this.activeSpeechBubbles[speakingPlayer.id].text)}"</div>
            </div>
        ` : '';

        const ownerDotHtml = owner
            ? `<div class="absolute top-0.5 right-0.5 ${isWorld ? 'w-1.5 h-1.5' : 'w-2 h-2'} rounded-full ${owner.badgeBg} ring-1 ring-slate-950 z-10" title="Owned by ${owner.name}${own.mortgaged ? ' (Mortgaged)' : ''}"></div>`
            : '';

        let gatewayHtml = '';
        if (isWorld) {
            if (tile.id === 0) {
                gatewayHtml = `<span class="pointer-events-none absolute -left-2 top-1/2 -translate-y-1/2 z-30 px-1 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black leading-none shadow-glow-amber">◀</span>`;
            } else if (tile.id === 20) {
                gatewayHtml = `<span title="Crosses into Inner Ring" class="pointer-events-none absolute -right-2.5 top-1/2 -translate-y-1/2 z-30 px-1 py-0.5 rounded-full bg-sky-400 text-slate-950 text-[7px] font-black leading-none shadow-glow-cyan">▶ IN</span>`;
            } else if (tile.id === 21) {
                gatewayHtml = `<span title="Inner Ring Path" class="pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-2 z-30 px-1 py-0.5 rounded-full bg-sky-400 text-slate-950 text-[8px] font-black leading-none shadow-glow-cyan">▼</span>`;
            } else if (tile.id === 64) {
                gatewayHtml = `<span title="Exits to Outer Ring" class="pointer-events-none absolute -left-2.5 top-1/2 -translate-y-1/2 z-30 px-1 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[7px] font-black leading-none shadow-glow-amber">◀ OUT</span>`;
            } else if (tile.id === 95) {
                gatewayHtml = `<span title="Advances straight to GO (+$300)" class="pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-2 z-30 px-1 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[7px] font-black leading-none shadow-glow-emerald">▼ GO</span>`;
            }
        }

        const priceTextSize = isWorld ? 'text-[6px] sm:text-[7px]' : 'text-[7px] sm:text-[8px]';
        const priceOrRent = tile.price
            ? (own?.mortgaged
                ? `<span class="${priceTextSize} font-mono text-rose-400 font-bold leading-none">MORT</span>`
                : owner
                    ? `<span class="${priceTextSize} font-mono ${owner.textClass} font-bold leading-none">$${tile.calculateRent(this.state, this.state.dice[0] + this.state.dice[1])}</span>`
                    : `<span class="${priceTextSize} font-mono text-slate-400 leading-none">$${tile.price}</span>`)
            : (tile.type === 'tax'
                ? `<span class="${priceTextSize} font-mono text-rose-300 leading-none">-$${tile.amount}</span>`
                : '');

        // Corner layout
        if (tile.side === 'corner') {
            const cornerIcon = this.getCornerIcon(tile);
            const cornerBorder = tile.type === 'innergate' && !isSelected ? 'border-sky-400/80' : ringClass;
            return `
                <div onclick="window.appInspectTile(${tile.id})" title="${this.escapeHtml(tile.name)}"
                    style="grid-row: ${tile.row}; grid-column: ${tile.col};"
                    class="board-tile tile-corner-surface relative rounded-md sm:rounded-lg ${innerRingClass} border ${cornerBorder} flex flex-col items-center justify-between p-0.5 sm:p-1 cursor-pointer select-none overflow-visible">
                    ${bubbleHtml}
                    ${gatewayHtml}
                    <div class="${isWorld ? 'text-[6.5px] sm:text-[8px]' : 'text-[8px] sm:text-[10px]'} font-extrabold text-amber-200 tracking-tight text-center leading-none">${tile.short}</div>
                    <div class="${isWorld ? 'text-xs sm:text-sm' : 'text-base sm:text-xl'} leading-none">${cornerIcon}</div>
                    <div class="${isWorld ? 'text-[5.5px] sm:text-[6.5px]' : 'text-[7px] sm:text-[8px]'} text-sky-300/80 text-center leading-none">${tile.subtitle}</div>
                    ${tokensHtml}
                </div>
            `;
        }

        const isHorizontalSide = tile.side === 'left' || tile.side === 'right';
        const specialIcon = this.getSpecialIcon(tile);
        const flagBadge = isWorld && tile.type === 'property' && tile.flag
            ? `<span class="text-[7px] sm:text-[8px] leading-none">${tile.flag}</span>`
            : '';
        const nameSize = isWorld ? 'text-[6px] sm:text-[7px]' : 'text-[7px] sm:text-[8.5px]';
        const iconSize = isWorld ? 'text-[8px] sm:text-[9px]' : 'text-[10px] sm:text-xs';

        if (!isHorizontalSide) {
            const barSize = isWorld ? 'h-1.5 sm:h-2' : 'h-2.5 sm:h-3';
            const barHtml = style ? `
                <div class="tile-color-bar ${barSize} w-full ${style.bg} flex items-center justify-center px-0.5 shrink-0 ${tile.side === 'bottom' ? 'rounded-t-[5px]' : 'rounded-b-[5px]'}">
                    ${housesHtml}
                </div>` : '';

            const bodyHtml = `
                <div class="flex-1 flex flex-col items-center justify-center text-center px-0.5 py-0.5 min-h-0">
                    ${specialIcon ? `<span class="${iconSize} leading-none">${specialIcon}</span>` : flagBadge}
                    <span class="${nameSize} font-bold text-slate-100 leading-[1.02] line-clamp-2">${tile.short}</span>
                    ${priceOrRent}
                    ${tokensHtml}
                </div>
            `;

            return `
                <div onclick="window.appInspectTile(${tile.id})" title="${this.escapeHtml(tile.name)}"
                    style="grid-row: ${tile.row}; grid-column: ${tile.col};"
                    class="board-tile tile-outer-surface relative rounded-md sm:rounded-lg ${innerRingClass} border ${ringClass} ${mortgagedClass} flex flex-col justify-between cursor-pointer select-none overflow-visible">
                    ${bubbleHtml}
                    ${gatewayHtml}
                    ${ownerDotHtml}
                    ${tile.side === 'bottom' ? barHtml + bodyHtml : bodyHtml + barHtml}
                </div>
            `;
        } else {
            const barSize = isWorld ? 'w-1.5 sm:w-2' : 'w-2.5 sm:w-3';
            const barHtml = style ? `
                <div class="tile-color-bar ${barSize} h-full ${style.bg} flex flex-col items-center justify-center py-0.5 shrink-0 ${tile.side === 'left' ? 'rounded-r-[5px]' : 'rounded-l-[5px]'}">
                    ${housesHtml}
                </div>` : '';

            const bodyHtml = `
                <div class="flex-1 flex items-center justify-between px-0.5 sm:px-1 py-0.5 min-w-0 gap-0.5">
                    <div class="flex flex-col items-center justify-center text-center min-w-0 flex-1">
                        ${specialIcon ? `<span class="${iconSize} leading-none">${specialIcon}</span>` : flagBadge}
                        <span class="${nameSize} font-bold text-slate-100 leading-[1.02] line-clamp-2">${tile.short}</span>
                        ${priceOrRent}
                    </div>
                    ${tokensHtml}
                </div>
            `;

            return `
                <div onclick="window.appInspectTile(${tile.id})" title="${this.escapeHtml(tile.name)}"
                    style="grid-row: ${tile.row}; grid-column: ${tile.col};"
                    class="board-tile tile-outer-surface relative rounded-md sm:rounded-lg ${innerRingClass} border ${ringClass} ${mortgagedClass} flex flex-row justify-between cursor-pointer select-none overflow-visible">
                    ${bubbleHtml}
                    ${gatewayHtml}
                    ${ownerDotHtml}
                    ${gatewayHtml}
                    ${tile.side === 'left' ? bodyHtml + barHtml : barHtml + bodyHtml}
                </div>
            `;
        }
    }

    renderTokens(playersHere, isJailTile, isWorld = false) {
        if (!playersHere || playersHere.length === 0) return `<div class="${isWorld ? 'min-h-[8px]' : 'min-h-[12px]'}"></div>`;
        const currentId = this.state.getCurrentPlayer()?.id;
        const tokenSize = isWorld ? 'w-3 h-3 sm:w-3.5 sm:h-3.5 text-[7px] sm:text-[8px]' : 'w-3.5 h-3.5 sm:w-4 sm:h-4 text-[8px] sm:text-[10px]';
        return `
            <div class="flex flex-wrap items-center justify-center gap-0.5 z-10">
                ${playersHere.map(p => {
            const isTurn = currentId === p.id;
            const jailRing = isJailTile && p.inJail ? 'ring-2 ring-rose-500' : 'ring-1 ring-slate-950';
            return `
                        <span title="${p.name}${p.inJail ? ' (In Jail)' : ''}"
                            class="${tokenSize} rounded-full ${p.badgeBg} flex items-center justify-center shadow ${jailRing} ${isTurn ? 'token-active ring-2 ring-amber-200' : ''}">
                            ${p.avatar}
                        </span>
                    `;
        }).join('')}
            </div>
        `;
    }

    renderCenterHub(inheritedChatFocus = null) {
        const centerEl = document.getElementById('board-center-hub');
        if (!centerEl) return;

        const chatFocusState = inheritedChatFocus || this.captureChatInputState();

        const currentPlayer = this.state.getCurrentPlayer();
        const isHumanTurn = !currentPlayer.isAI;
        const landedTile = this.state.getTile(currentPlayer.pos);
        const canBuy = isHumanTurn && this.state.turnPhase === 'LANDED' && landedTile.isOwnable() && !this.state.ownership[landedTile.id] && currentPlayer.cash >= landedTile.price && !currentPlayer.inJail;
        const mustAuction = isHumanTurn && this.state.turnPhase === 'LANDED' && landedTile.isOwnable() && !this.state.ownership[landedTile.id] && !currentPlayer.inJail;
        const isRollingDice = this.state.turnPhase === 'MOVING' || Boolean(this.state.turnOrderRollState?.activePlayerId);
        const bannerPlayer = this.state.turnPhase === 'TURN_ORDER_ROLL' && this.state.turnOrderRollState?.activePlayerId
            ? (this.state.getPlayer(this.state.turnOrderRollState.activePlayerId) || currentPlayer)
            : currentPlayer;

        const recipient = this.state.boardTalkRecipient || 'all';
        const chatPlaceholder = recipient === 'all'
            ? 'Talk to everyone at the table...'
            : `Direct message @${recipient[0].toUpperCase() + recipient.slice(1)}...`;

        const pillClass = (id, inactiveTextClass) => id === recipient
            ? 'px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-amber-500/25 text-amber-200 border border-amber-400/55 shadow-sm transition'
            : `px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-semibold bg-slate-900/90 ${inactiveTextClass} border border-slate-700/80 hover:border-amber-400/40 transition`;

        centerEl.innerHTML = `
            <!-- Top Turn Banner, Bank Supply & Dice -->
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-700/60 shrink-0">
                <div class="flex items-center gap-2.5">
                    ${renderPlayerAvatarHtml(bannerPlayer, 'w-10 h-10 text-lg')}
                    <div>
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-sm sm:text-base font-extrabold ${bannerPlayer.textClass} tracking-tight">
                                ${this.state.turnPhase === 'TURN_ORDER_ROLL' ? `Opening Roll: ${bannerPlayer.name}` : `${bannerPlayer.name}'s Turn`}
                            </span>
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-700 text-slate-300 font-medium">${bannerPlayer.role}</span>
                        </div>
                        <p class="text-[10px] sm:text-[11px] text-slate-400">${this.getPhaseDescription(bannerPlayer)}</p>
                    </div>
                </div>

                <div class="flex items-center gap-2">
                    <!-- Bank Supply Counter -->
                    <div class="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/85 border border-slate-700/75 text-[10px] font-mono">
                        <span title="Houses available in Bank">🏠 <b class="text-sky-300">${this.state.bankHousesAvailable}</b></span>
                        <span class="text-slate-600">•</span>
                        <span title="Hotels available in Bank">🏨 <b class="text-amber-300">${this.state.bankHotelsAvailable}</b></span>
                    </div>

                    <!-- Dice -->
                    <div class="flex items-center gap-1.5">
                        <div class="die-box ${isRollingDice ? 'dice-rolling' : ''} w-8 h-8 rounded-xl bg-gradient-to-b from-slate-800 to-slate-950 border border-slate-600/80 flex items-center justify-center font-mono text-sm font-extrabold text-white shadow-inner">
                            ${this.state.dice[0]}
                        </div>
                        <div class="die-box ${isRollingDice ? 'dice-rolling' : ''} w-8 h-8 rounded-xl bg-gradient-to-b from-slate-800 to-slate-950 border border-slate-600/80 flex items-center justify-center font-mono text-sm font-extrabold text-white shadow-inner">
                            ${this.state.dice[1]}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Interactive Phase Banners -->
            ${this.renderActiveBanner()}

            <!-- Unified Live Logs & Table Chat Feed -->
            <div id="table-talk-feed" class="flex-1 my-2 overflow-y-auto space-y-1.5 pr-1 text-[11px] sm:text-xs min-h-0">
                ${this.state.feed.slice().reverse().map(item => `
                    <div class="flex items-start gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800/70">
                        <span class="text-xs sm:text-sm shrink-0 mt-0.5">${item.avatar}</span>
                        <div class="min-w-0 flex-1 leading-snug">
                            <span class="font-bold ${item.color}">${item.sender}:</span>
                            <span class="text-slate-200 break-words">${this.escapeHtml(item.text)}</span>
                        </div>
                    </div>
                `).join('')}
            </div>

            <!-- Unified Chat Bar -->
            <div class="pt-2 pb-2 border-t border-slate-700/60 space-y-1.5 shrink-0">
                <div class="flex items-center justify-between gap-1 flex-wrap">
                    <div class="flex items-center gap-1 flex-wrap">
                        <span class="text-[9px] sm:text-[10px] text-slate-400 font-semibold">Chat:</span>
                        <button type="button" onclick="window.appSetTalkRecipient('all')" id="recipient-pill-all" class="${pillClass('all', 'text-slate-300')}">@All</button>
                        <button type="button" onclick="window.appSetTalkRecipient('marcus')" id="recipient-pill-marcus" class="${pillClass('marcus', 'text-rose-300')}">🦈 @Marcus</button>
                        <button type="button" onclick="window.appSetTalkRecipient('evelyn')" id="recipient-pill-evelyn" class="${pillClass('evelyn', 'text-emerald-300')}">📊 @Evelyn</button>
                        <button type="button" onclick="window.appSetTalkRecipient('leo')" id="recipient-pill-leo" class="${pillClass('leo', 'text-amber-300')}">🎲 @Leo</button>
                    </div>
                    <div class="hidden sm:flex items-center gap-1">
                        <button type="button" onclick="window.appSendQuickBanter('Pay up! 💸')"
                            class="px-2 py-0.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[9px] text-amber-200 transition">Pay up! 💸</button>
                        <button type="button" onclick="window.appSendQuickBanter('Let\'s make a deal 🤝')"
                            class="px-2 py-0.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[9px] text-sky-200 transition">Deal 🤝</button>
                        <button type="button" onclick="window.appSendQuickBanter('Bluffing!')"
                            class="px-2 py-0.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[9px] text-purple-200 transition">Bluffing!</button>
                    </div>
                </div>
                <form onsubmit="window.appHandleBoardTalkSubmit(event)" class="flex items-center gap-2">
                    <input id="board-talk-input" type="text" maxlength="200" autocomplete="off"
                        value="${this.escapeHtml(this.state.boardTalkDraft || '')}"
                        oninput="window.appOnTalkDraftInput(this.value)"
                        placeholder="${this.escapeHtml(chatPlaceholder)}"
                        class="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-slate-950/90 border border-slate-700/90 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400" />
                    <button id="btn-send-talk" type="submit"
                        class="gold-cta-btn px-4 py-1.5 rounded-full text-xs font-extrabold shrink-0">
                        Send
                    </button>
                </form>
            </div>

            <!-- Action Controls Bar -->
            <div class="pt-2 border-t border-slate-700/60 flex flex-wrap items-center justify-center gap-1.5 shrink-0">
                ${this.renderActionButtons(currentPlayer, isHumanTurn, landedTile, canBuy, mustAuction)}
            </div>
        `;

        this.restoreChatInputState(chatFocusState);
    }

    renderActiveBanner() {
        const phase = this.state.turnPhase;

        if (phase === 'AWAITING_FIRST_TURN') {
            const firstP = this.state.getCurrentPlayer();
            return `
                <div class="my-1.5 p-3 rounded-xl bg-gradient-to-r from-slate-900/95 via-[#111f38]/95 to-slate-900/95 border border-amber-400/50 shadow-glow-amber flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div class="min-w-0">
                        <div class="text-xs font-extrabold text-amber-200">
                            🏁 Ready to Start! — ${firstP.avatar} ${this.escapeHtml(firstP.name)} goes first
                        </div>
                        <p class="text-[10px] sm:text-[11px] text-slate-300">
                            ${this.state.boardConfig.name} (${this.state.tiles.length} tiles) is ready. Confirm below to begin Turn 1.
                        </p>
                    </div>
                    <button onclick="window.appConfirmFirstTurn()"
                        class="gold-cta-btn px-4 py-1.5 rounded-full text-xs font-extrabold shrink-0">
                        Start 1st Turn: ${this.escapeHtml(firstP.name)} →
                    </button>
                </div>
            `;
        }

        if (phase === 'AWAITING_NEXT_TURN' && this.state.pendingNextTurn) {
            const finishedP = this.state.getPlayer(this.state.pendingNextTurn.finishedPlayerId);
            const nextP = this.state.getPlayer(this.state.pendingNextTurn.nextPlayerId);
            return `
                <div class="my-1.5 p-2.5 rounded-xl bg-slate-900/90 border border-sky-400/45 shadow-glow-cyan flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div class="min-w-0">
                        <div class="text-xs font-extrabold text-sky-200">
                            ✅ ${finishedP ? `${finishedP.avatar} ${this.escapeHtml(finishedP.name)}'s turn finished` : 'Turn finished'}
                        </div>
                        <p class="text-[10px] sm:text-[11px] text-slate-300">
                            Review the logs & board state below, then confirm to start <b>${nextP ? `${nextP.avatar} ${this.escapeHtml(nextP.name)}'s` : 'the next'}</b> turn.
                        </p>
                    </div>
                    <button onclick="window.appConfirmNextTurn()"
                        class="gold-cta-btn px-4 py-1.5 rounded-full text-xs font-extrabold shrink-0">
                        Next Turn: ${nextP ? `${nextP.avatar} ${this.escapeHtml(nextP.name)}` : 'Continue'} →
                    </button>
                </div>
            `;
        }

        if (phase === 'AUCTION' && this.state.pendingAuction) {
            const auc = this.state.pendingAuction;
            const tile = this.state.getTile(auc.tileId);
            const leader = auc.highestBidderId ? this.state.getPlayer(auc.highestBidderId) : null;
            const minBid = auc.awaitingHumanMinBid;

            return `
                <div class="my-1.5 p-2.5 rounded-xl bg-amber-950/45 border border-amber-400/55 shadow-lg space-y-2">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-extrabold text-amber-200">🔨 Bank Auction: ${tile.name} (List $${tile.price})</span>
                        <span class="text-xs font-mono font-bold text-emerald-300">
                            ${leader ? `High Bid: $${auc.highestBid} (${leader.name})` : 'No bids yet'}
                        </span>
                    </div>
                    ${minBid ? `
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-[11px] text-slate-200">Your turn to bid (Min: <b>$${minBid}</b>):</span>
                            <div class="flex items-center gap-1.5">
                                <button onclick="window.appSubmitAuctionBid(${minBid})" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white">Bid $${minBid}</button>
                                <button onclick="window.appSubmitAuctionBid(${minBid + 40})" class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white">+$50 ($${minBid + 40})</button>
                                <button onclick="window.appSubmitAuctionPass()" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300">Pass</button>
                            </div>
                        </div>
                    ` : `<p class="text-[11px] text-amber-200/80">AI agents are placing bids...</p>`}
                </div>
            `;
        }

        if (phase === 'TRADE_DEBATE' && this.state.pendingTrade?.type === 'AI_TO_AI_DEBATE') {
            const tr = this.state.pendingTrade;
            const fromP = this.state.getPlayer(tr.fromPlayerId);
            const toP = this.state.getPlayer(tr.targetPlayerId);
            return `
                <div class="my-1.5 p-2.5 rounded-xl bg-indigo-950/65 border border-purple-400/50 shadow-lg space-y-2">
                    <div class="text-xs font-extrabold text-purple-200">📢 Table Trade Debate: ${fromP.name} ↔ ${toP.name}</div>
                    <p class="text-[11px] text-slate-200">
                        <b>${fromP.name}</b> offers [${this.escapeHtml(tr.giveDesc)}] for <b>${toP.name}</b>'s [${this.escapeHtml(tr.getDesc)}].
                    </p>
                    <div class="flex items-center gap-1.5">
                        <input id="human-trade-influence-input" type="text" maxlength="140"
                            placeholder="Warn ${toP.name} or influence the deal..."
                            class="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-purple-500/40 text-xs text-white focus:outline-none" />
                        <button onclick="window.appSubmitTradeInfluence(document.getElementById('human-trade-influence-input').value)"
                            class="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-[11px] font-bold text-white">
                            Speak & Decide
                        </button>
                        <button onclick="window.appSubmitTradeInfluence('')"
                            class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300">
                            Skip
                        </button>
                    </div>
                </div>
            `;
        }

        if (phase === 'AWAITING_HUMAN_TRADE' && this.state.pendingTrade?.type === 'INCOMING_HUMAN_TRADE') {
            const tr = this.state.pendingTrade;
            const ai = this.state.getPlayer(tr.fromPlayerId);
            const giveNames = tr.offerPropertyIds.map(id => this.state.getTile(id).name).join(', ');
            const wantNames = tr.requestPropertyIds.map(id => this.state.getTile(id).name).join(', ');
            return `
                <div class="my-1.5 p-2.5 rounded-xl bg-indigo-950/65 border border-purple-400/50 shadow-lg">
                    <div class="text-xs font-extrabold text-purple-200 mb-1">🤝 Trade Proposal from ${ai.avatar} ${ai.name}</div>
                    <div class="grid grid-cols-2 gap-2 text-[11px] my-1.5">
                        <div class="p-1.5 rounded-lg bg-slate-950/75">
                            <span class="text-emerald-400 font-bold block">You Receive:</span>
                            <span class="text-slate-200">${[giveNames, tr.offerCash > 0 ? '$' + tr.offerCash : ''].filter(Boolean).join(' + ') || 'Nothing'}</span>
                        </div>
                        <div class="p-1.5 rounded-lg bg-slate-950/75">
                            <span class="text-rose-400 font-bold block">You Give:</span>
                            <span class="text-slate-200">${[wantNames, tr.requestCash > 0 ? '$' + tr.requestCash : ''].filter(Boolean).join(' + ') || 'Nothing'}</span>
                        </div>
                    </div>
                    <div class="flex items-center justify-end gap-2 mt-2">
                        <button onclick="window.appRespondHumanTrade(false)" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200">Decline</button>
                        <button onclick="window.appRespondHumanTrade(true)" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white">Accept Deal</button>
                    </div>
                </div>
            `;
        }

        if (phase === 'DEBT_RESOLUTION' && this.state.pendingDebt) {
            const debt = this.state.pendingDebt;
            const human = this.state.getPlayer('human');
            const needed = Math.max(0, debt.amount - human.cash);
            return `
                <div class="my-1.5 p-2.5 rounded-xl bg-rose-950/65 border border-rose-500/60 shadow-lg space-y-2">
                    <div class="text-xs font-extrabold text-rose-200">⚠️ Debt Alert: Owe $${debt.amount} (${debt.reason})</div>
                    <p class="text-[11px] text-slate-200">Your cash: <b>$${human.cash}</b>. Sell buildings or mortgage properties to raise <b>$${needed}</b> more.</p>
                    <div class="flex items-center gap-2">
                        <button onclick="window.appOpenBuildModal()" class="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-[11px] font-bold text-white">Manage Assets</button>
                        <button onclick="window.appCompleteDebt()" ${needed > 0 ? 'disabled' : ''} class="px-3 py-1 rounded-lg text-[11px] font-bold ${needed === 0 ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Pay $${debt.amount}</button>
                        <button onclick="window.appDeclareBankruptcy()" class="px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-[11px] font-bold text-white">Bankrupt</button>
                    </div>
                </div>
            `;
        }

        return '';
    }

    renderActionButtons(currentPlayer, isHumanTurn, landedTile, canBuy, mustAuction) {
        const phase = this.state.turnPhase;
        if (phase === 'SETUP' || phase === 'TURN_ORDER_ROLL') return '';

        if (phase === 'AWAITING_FIRST_TURN') {
            return `
                <button onclick="window.appConfirmFirstTurn()"
                    class="gold-cta-btn px-5 py-1.5 rounded-full text-xs font-extrabold">
                    Start 1st Turn: ${currentPlayer.avatar} ${this.escapeHtml(currentPlayer.name)} →
                </button>
            `;
        }

        const buttons = [];
        if (isHumanTurn && phase === 'PRE_ROLL') {
            buttons.push(`
                <button onclick="window.appRollDice()" class="gold-cta-btn px-4 py-1.5 rounded-full text-xs font-extrabold">
                    🎲 Roll Dice
                </button>
            `);
            if (currentPlayer.inJail) {
                buttons.push(`
                    <button onclick="window.appPayBail()" class="px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white transition">
                        Pay $50 Bail
                    </button>
                `);
                if (currentPlayer.getOutOfJailCards > 0) {
                    buttons.push(`
                        <button onclick="window.appUseJailCard()" class="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition">
                            🎫 Use Jail Card
                        </button>
                    `);
                }
            }
        }

        if (canBuy) {
            buttons.push(`
                <button onclick="window.appBuyLanded()" class="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white shadow-glow-emerald transition">
                    Buy ${landedTile.short} ($${landedTile.price})
                </button>
            `);
        }

        if (mustAuction) {
            buttons.push(`
                <button onclick="window.appAuctionLanded()" class="px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white transition">
                    🔨 Auction
                </button>
            `);
        }

        if (isHumanTurn && (phase === 'PRE_ROLL' || phase === 'LANDED')) {
            buttons.push(`
                <button onclick="window.appOpenBuildModal()" class="px-3 py-1.5 rounded-full bg-indigo-600/90 hover:bg-indigo-500 text-xs font-bold text-white transition">
                    🏠 Build / Mortgage
                </button>
                <button onclick="window.appOpenTradeModal()" class="px-3 py-1.5 rounded-full bg-purple-600/90 hover:bg-purple-500 text-xs font-bold text-white transition">
                    🤝 Trade
                </button>
            `);
        }

        if (isHumanTurn && phase === 'LANDED') {
            buttons.push(`
                <button onclick="window.appEndTurn()" class="px-4 py-1.5 rounded-full bg-slate-700 hover:bg-slate-600 border border-slate-500/50 text-xs font-extrabold text-white transition">
                    ${this.state.extraRollPending && !currentPlayer.inJail ? 'Roll Doubles Again →' : 'End Turn →'}
                </button>
            `);
        }

        if (phase === 'AWAITING_NEXT_TURN') {
            const nextP = this.state.getPlayer(this.state.pendingNextTurn?.nextPlayerId);
            buttons.push(`
                <button onclick="window.appConfirmNextTurn()"
                    class="gold-cta-btn px-5 py-1.5 rounded-full text-xs font-extrabold">
                    Next Turn: ${nextP ? `${nextP.avatar} ${this.escapeHtml(nextP.name)}` : 'Continue'} →
                </button>
            `);
            return buttons.join('');
        }

        if (currentPlayer.isAI && phase !== 'AWAITING_HUMAN_TRADE' && phase !== 'TRADE_DEBATE' && phase !== 'AUCTION' && phase !== 'GAME_OVER') {
            buttons.push(`
                <div class="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-950/75 border border-sky-400/35 text-xs text-sky-200">
                    <span class="w-2 h-2 rounded-full bg-sky-400 animate-ping"></span>
                    <span>${currentPlayer.name} is thinking...</span>
                </div>
            `);
        }

        return buttons.join('');
    }

    getPhaseDescription(player) {
        const phase = this.state.turnPhase;
        if (phase === 'SETUP') return 'Configure match rules in the Main Menu';
        if (phase === 'TURN_ORDER_ROLL') return 'Rolling 2 dice to decide who goes first (ties re-roll)';
        if (phase === 'AWAITING_FIRST_TURN') return 'Confirm to begin the opening turn';
        if (phase === 'AWAITING_NEXT_TURN') return 'Review turn outcome, then click Next Turn to continue';
        if (phase === 'GAME_OVER') return 'Match complete!';
        if (phase === 'AUCTION') return 'Bank Auction in progress';
        if (phase === 'TRADE_DEBATE') return 'Table commenting on proposed trade';
        if (phase === 'AWAITING_HUMAN_TRADE') return 'Review incoming trade proposal';
        if (phase === 'DEBT_RESOLUTION') return 'Liquidate assets to pay owed debt';
        if (player.isAI) return 'AI Agent active';
        if (phase === 'PRE_ROLL') return player.inJail ? 'In Jail — Pay $50, use card, or roll doubles' : 'Roll dice to advance';
        if (phase === 'MOVING') return `Moving around the ${this.state.tiles.length}-tile board...`;
        if (phase === 'LANDED') return 'Buy/Auction landed space, build, trade, or end turn';
        return '';
    }
}