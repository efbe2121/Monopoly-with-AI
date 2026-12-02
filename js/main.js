import { GameState } from './models/GameState.js';
import { SoundManager } from './services/SoundManager.js';
import { CardDatabase } from './services/CardDatabase.js';
import { AgentMaster } from './services/AgentMaster.js';
import { BoardTalk } from './services/BoardTalk.js';
import { BuildEngine } from './engines/BuildEngine.js';
import { TradeEngine } from './engines/TradeEngine.js';
import { TurnEngine } from './engines/TurnEngine.js';
import { BoardRenderer } from './ui/BoardRenderer.js';
import { UIManager } from './ui/UIManager.js';

/**
 * Top-level OOP Application Controller orchestrating Classic (40-tile) & World Edition (86-tile)
 * matches, Main Menu, Roll-Off & Celebration stage, Double-Door transitions, collapsible AI Console
 * drawer, and all AI engines.
 */
class MonopolyApp {
    constructor() {
        this.sound = new SoundManager();
        this.cardDb = new CardDatabase();
        this.state = null;
        this.agentMaster = null;
        this.boardTalk = null;
        this.buildEngine = null;
        this.tradeEngine = null;
        this.turnEngine = null;
        this.boardRenderer = null;
        this.ui = null;
        this.customAgentRoles = {};
        this._isTransitioning = false;
        this._escBound = false;
    }

    async init() {
        this.exposeWindowHandlers();
        this.bindGlobalShortcuts();
        this.resetGame(false);
        this.ui.showScreen('menu');
        this.ui.syncMainMenuInputs();

        await this.agentMaster.loadEnvConfig();
        this.ui.syncMainMenuInputs();
        this.ui.renderAll();
        this.bindApiKeyInputs();

        try {
            await this.cardDb.load();
        } catch (err) {
            const banner = document.getElementById('card-db-error-banner');
            if (banner) {
                banner.classList.remove('hidden');
                banner.textContent = `⚠️ Could not load card JSON databases (${err.message}). Launch via ./start_monopoly.command or python3 server.py.`;
            }
        }
    }

    bindGlobalShortcuts() {
        if (this._escBound) return;
        this._escBound = true;
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.setMasterConsoleOpen(false);
                this.ui?.closePortfolioModal();
            }
        });
    }

    setMasterConsoleOpen(isOpen) {
        const panel = document.getElementById('master-console-panel');
        const backdrop = document.getElementById('console-drawer-backdrop');
        const toggleBtn = document.getElementById('btn-toggle-console');
        if (!panel) return;

        panel.classList.toggle('hidden', !isOpen);
        backdrop?.classList.toggle('hidden', !isOpen);
        if (toggleBtn) {
            toggleBtn.classList.toggle('bg-amber-500/20', isOpen);
            toggleBtn.classList.toggle('border-amber-300', isOpen);
        }
    }

    resetGame(preserveSettings = true) {
        const prevSettings = preserveSettings && this.state ? { ...this.state.settings } : {};
        this.state = new GameState(prevSettings);

        const uiCallbacks = {
            renderAll: () => this.ui?.renderAll(),
            renderBoard: () => this.boardRenderer?.renderBoard(),
            renderBoardCenter: () => this.boardRenderer?.renderCenterHub(),
            renderPlayersRoster: () => this.ui?.renderPlayersRoster(),
            renderRollOffScreen: () => this.ui?.renderRollOffScreen(),
            triggerRollOffCelebration: (winner) => this.ui?.triggerRollOffCelebration(winner),
            transitionToBoardWithDoors: () => this.ui?.transitionToBoardWithDoors(),
            selectTile: (id) => {
                if (this.boardRenderer) this.boardRenderer.selectedTileId = id;
            },
            triggerSpeechBubble: (agentId, text) => this.boardRenderer?.triggerSpeechBubble(agentId, text),
            addFeedMessage: (sender, color, avatar, text) => this.ui?.addFeedMessage(sender, color, avatar, text),
            addMasterThoughtLog: (agent, thought) => this.ui?.addMasterThoughtLog(agent, thought),
            setLlmStatus: (label, pulsing) => this.ui?.setLlmStatus(label, pulsing),
            updateJsonViewer: (obj) => this.ui?.updateJsonViewer(obj),
            showGameOver: (winner) => this.ui?.showGameOver(winner),
            showToast: (msg) => this.ui?.showToast(msg),
            spawnCashPopup: (playerId, delta, label) => this.ui?.spawnCashPopup(playerId, delta, label),
            showJailCutscene: (player, reason, stampText) => this.ui?.showJailCutscene(player, reason, stampText),
            showCardReveal: (player, deckType, deckMode, card) => this.ui?.showCardReveal(player, deckType, deckMode, card)
        };

        this.agentMaster = new AgentMaster(this.state, uiCallbacks);
        this.boardTalk = new BoardTalk(this.state, this.agentMaster, this.sound, uiCallbacks);
        this.buildEngine = new BuildEngine(this.state, this.sound, uiCallbacks);
        this.tradeEngine = new TradeEngine(this.state, this.agentMaster, this.boardTalk, this.sound, uiCallbacks);
        this.turnEngine = new TurnEngine(
            this.state,
            this.cardDb,
            this.buildEngine,
            this.tradeEngine,
            this.agentMaster,
            this.boardTalk,
            this.sound,
            uiCallbacks
        );
        this.boardRenderer = new BoardRenderer(this.state, this.buildEngine, uiCallbacks);
        this.ui = new UIManager(this.state, this.boardRenderer, this.buildEngine, this.tradeEngine, this.agentMaster);

        this.setMasterConsoleOpen(false);
        document.getElementById('gameover-modal')?.classList.add('hidden');
        document.getElementById('gameover-modal')?.classList.remove('flex');

        const thoughtsEl = document.getElementById('console-tab-thoughts');
        if (thoughtsEl) {
            thoughtsEl.innerHTML = `
                <div class="p-2.5 rounded-xl bg-slate-950/80 border border-amber-400/35 text-xs text-slate-200">
                    <div class="font-extrabold text-[11px] text-amber-300 mb-0.5">★ MATCH READY</div>
                    ${this.state.boardConfig.name} (${this.state.tiles.length} tiles) initialized!
                </div>
            `;
        }

        this.boardTalk.setRecipient('all');
        this.boardTalk.render();
        this.ui.renderAll();
        const firstAi = this.state.getActiveAis()[0] || this.state.players[0];
        this.ui.updateJsonViewer(this.agentMaster.buildCompactGameState(firstAi));
    }

    bindApiKeyInputs() {
        ['marcus', 'evelyn', 'leo', 'shared'].forEach(id => {
            const el = document.getElementById(`api-key-${id}`);
            if (!el || !this.agentMaster) return;
            el.value = this.agentMaster.apiKeys[id] || '';
            const hasEnv = Boolean(this.agentMaster.envKeys[id]);
            if (hasEnv) {
                const label = id === 'shared' ? 'Fallback Shared' : id[0].toUpperCase() + id.slice(1);
                el.placeholder = `${label}: loaded from .env (override optional)`;
            }
            if (!el.dataset.bound) {
                el.dataset.bound = '1';
                el.addEventListener('input', (e) => {
                    this.agentMaster.setApiKey(id, e.target.value);
                    this.updateEnvStatusBadge();
                });
            }
        });

        const modelSelect = document.getElementById('gemini-model-select');
        if (modelSelect && this.agentMaster) {
            const activeModel = this.agentMaster.model;
            if (activeModel && !Array.from(modelSelect.options).some(o => o.value === activeModel)) {
                const opt = document.createElement('option');
                opt.value = activeModel;
                opt.textContent = activeModel;
                modelSelect.prepend(opt);
            }
            modelSelect.value = activeModel;
            if (!modelSelect.dataset.bound) {
                modelSelect.dataset.bound = '1';
                modelSelect.addEventListener('change', (e) => {
                    this.agentMaster.setModel(e.target.value);
                    this.ui.showToast(`Model switched to ${e.target.value}`);
                });
            }
        }
        this.updateEnvStatusBadge();
    }

    updateEnvStatusBadge() {
        const badge = document.getElementById('env-keys-status');
        if (!badge || !this.agentMaster) return;
        const activeCount = ['marcus', 'evelyn', 'leo'].filter(id => Boolean(this.agentMaster.getApiKeyForAgent(id))).length;
        const hasGroq = Boolean(this.agentMaster.groqApiKey && this.agentMaster.groqModels?.length);
        const groqSuffix = hasGroq ? ` + Groq (${this.agentMaster.groqModels.length})` : '';
        badge.textContent = activeCount > 0
            ? `${activeCount}/3 agents keyed${groqSuffix}`
            : hasGroq
                ? 'Groq failover active'
                : 'No keys yet (Heuristic mode)';
        badge.className = activeCount === 3 || hasGroq
            ? 'text-[10px] font-mono text-emerald-400'
            : activeCount > 0
                ? 'text-[10px] font-mono text-amber-300'
                : 'text-[10px] font-mono text-slate-500';
    }

    applyMenuSettings() {
        if (this.state.settingsLocked) return;
        const startingMoneyEl = document.getElementById('setting-starting-money');
        const bankHousesEl = document.getElementById('setting-bank-houses');
        const bankHotelsEl = document.getElementById('setting-bank-hotels');
        const freeParkingEl = document.getElementById('setting-free-parking');

        if (startingMoneyEl && bankHousesEl && bankHotelsEl && freeParkingEl) {
            this.state.applyPreGameSettings({
                boardMode: this.state.boardMode,
                startingMoney: startingMoneyEl.value,
                bankHouses: bankHousesEl.value,
                bankHotels: bankHotelsEl.value,
                freeParkingPotRule: freeParkingEl.checked
            });
        }

        const rolesMap = this.agentMaster?.rolesMap || {};
        for (const agentId of ['marcus', 'evelyn', 'leo']) {
            const selectEl = document.getElementById(`setting-role-${agentId}`);
            if (!selectEl || !selectEl.value) continue;
            const roleName = selectEl.value;
            const roleDef = rolesMap[roleName];
            if (roleDef) {
                this.agentMaster.applyRoleToAgent(agentId, roleName, roleDef);
                this.customAgentRoles[agentId] = roleName;
            }
        }
    }

    exposeWindowHandlers() {
        window.appSelectBoardMode = (mode) => {
            if (this.state.settingsLocked) return;
            this.state.setBoardMode(mode, true);
            this.boardRenderer.selectedTileId = this.state.boardConfig.defaultSelectedTileId;
            this.ui.syncMainMenuInputs();
            this.ui.renderAll();
            this.ui.showToast(`Switched to ${this.state.boardConfig.name} (${this.state.tiles.length} tiles)`);
        };

        window.appInspectTile = (tileId) => {
            this.boardRenderer.selectedTileId = tileId;
            this.boardRenderer.renderBoard();
            this.ui.renderTileInspector();
        };

        window.appOnRoleSelectChange = (agentId) => {
            this.ui.updateRoleCardPreview(agentId);
        };

        window.appApplyDifficultyPreset = (mode) => {
            this.ui.applyDifficultyPreset(mode);
        };

        window.appStartMatch = async (event) => {
            if (event) event.preventDefault();
            if (this._isTransitioning || this.state.settingsLocked) return;
            this._isTransitioning = true;

            this.applyMenuSettings();
            this.state.lockAndStartGame();
            this.boardRenderer.selectedTileId = this.state.boardConfig.defaultSelectedTileId;
            this.sound.playCoin();

            await this.ui.runDoorTransition('open', () => {
                this.ui.showScreen('rolloff');
                this.ui.renderAll();
            });
            this._isTransitioning = false;

            await this.turnEngine.runTurnOrderRollOff();
        };

        window.appConfirmFirstTurn = () => this.turnEngine.confirmFirstTurn();

        window.appOpenPortfolioModal = () => this.ui.openPortfolioModal();
        window.appClosePortfolioModal = () => this.ui.closePortfolioModal();
        window.appSaveMatch = () => this.saveMatchToStorage();
        window.appResumeSavedMatch = () => this.resumeSavedMatch();
        window.appDeleteSavedMatch = () => this.deleteSavedMatch();
        window.appExitToMenu = async () => {
            if (this._isTransitioning) return;
            this._isTransitioning = true;
            this.setMasterConsoleOpen(false);
            this.ui.closePortfolioModal();
            document.getElementById('gameover-modal')?.classList.add('hidden');
            document.getElementById('gameover-modal')?.classList.remove('flex');

            await this.ui.runDoorTransition('close', () => {
                this.resetGame(true);
                this.ui.showScreen('menu');
            });

            await this.agentMaster.loadEnvConfig();
            const rolesMap = this.agentMaster.rolesMap || {};
            for (const [agentId, roleName] of Object.entries(this.customAgentRoles)) {
                if (rolesMap[roleName]) {
                    this.agentMaster.applyRoleToAgent(agentId, roleName, rolesMap[roleName]);
                }
            }
            this.ui.syncMainMenuInputs();
            this.ui.renderAll();
            this.bindApiKeyInputs();
            this._isTransitioning = false;
        };

        window.appResetGame = () => window.appExitToMenu();

        window.appRollDice = () => this.turnEngine.rollDiceForHuman();
        window.appPayBail = () => this.turnEngine.payBail(this.state.getCurrentPlayer());
        window.appUseJailCard = () => this.turnEngine.useJailFreeCard(this.state.getCurrentPlayer());
        window.appBuyLanded = () => this.turnEngine.humanBuyLandedTile();
        window.appAuctionLanded = () => this.turnEngine.humanDeclineAndAuction();
        window.appEndTurn = () => this.turnEngine.humanEndTurn();
        window.appConfirmNextTurn = () => this.turnEngine.confirmNextTurn();

        window.appSubmitAuctionBid = (amt) => this.turnEngine.submitHumanAuctionBid(amt);
        window.appSubmitAuctionPass = () => this.turnEngine.submitHumanAuctionPass();
        window.appSubmitTradeInfluence = (txt) => this.tradeEngine.submitHumanTradeInfluence(txt);
        window.appRespondHumanTrade = (accepted) => this.turnEngine.respondToIncomingHumanTrade(accepted);
        window.appCompleteDebt = () => this.turnEngine.completeHumanDebtResolution();
        window.appDeclareBankruptcy = () => this.turnEngine.declareHumanBankruptcyEarly();

        window.appOpenBuildModal = () => this.ui.openBuildModal();
        window.appCloseBuildModal = () => this.ui.closeBuildModal();
        window.appBuildHouse = (tileId) => {
            const res = this.buildEngine.buildOnTile('human', tileId);
            if (!res.ok) this.ui.showToast(res.message);
            this.ui.renderBuildModalList();
            this.ui.renderAll();
        };
        window.appSellHouse = (tileId) => {
            const res = this.buildEngine.sellBuildingOnTile('human', tileId);
            if (!res.ok) this.ui.showToast(res.message);
            this.ui.renderBuildModalList();
            this.ui.renderAll();
        };
        window.appMortgageTile = (tileId) => {
            const res = this.buildEngine.mortgageTile('human', tileId);
            if (!res.ok) this.ui.showToast(res.message);
            this.ui.renderBuildModalList();
            this.ui.renderAll();
        };
        window.appUnmortgageTile = (tileId) => {
            const res = this.buildEngine.unmortgageTile('human', tileId);
            if (!res.ok) this.ui.showToast(res.message);
            this.ui.renderBuildModalList();
            this.ui.renderAll();
        };

        window.appOpenTradeModal = () => this.ui.openTradeModal();
        window.appCloseTradeModal = () => this.ui.closeTradeModal();
        window.appSelectTradePartner = (aiId) => this.ui.selectTradePartner(aiId);

        window.appSubmitHumanTrade = async () => {
            const errEl = document.getElementById('trade-validation-msg');
            const btn = document.getElementById('btn-submit-trade');
            const offerCash = Number(document.getElementById('trade-offer-cash').value) || 0;
            const requestCash = Number(document.getElementById('trade-request-cash').value) || 0;
            const offerJailCards = Number(document.getElementById('trade-offer-jail').value) || 0;
            const requestJailCards = Number(document.getElementById('trade-request-jail').value) || 0;
            const offerPropertyIds = Array.from(document.querySelectorAll('input[name="offer-prop"]:checked')).map(el => Number(el.value));
            const requestPropertyIds = Array.from(document.querySelectorAll('input[name="request-prop"]:checked')).map(el => Number(el.value));

            const validation = this.tradeEngine.validateTrade(
                this.state.getPlayer('human'),
                this.state.getPlayer(this.ui.selectedTradePartnerId),
                { offerCash, requestCash, offerJailCards, requestJailCards, offerPropertyIds, requestPropertyIds }
            );
            if (!validation.ok) {
                errEl.textContent = validation.message;
                errEl.classList.remove('hidden');
                return;
            }
            errEl.classList.add('hidden');

            btn.disabled = true;
            btn.textContent = 'Announcing & Evaluating...';
            this.ui.closeTradeModal();

            await this.tradeEngine.proposeHumanToAiTrade(this.ui.selectedTradePartnerId, {
                offerCash,
                requestCash,
                offerJailCards,
                requestJailCards,
                offerPropertyIds,
                requestPropertyIds
            });

            btn.disabled = false;
            btn.textContent = 'Announce & Propose Trade';
        };

        window.appSetTalkRecipient = (id) => this.boardTalk.setRecipient(id);
        window.appOnTalkDraftInput = (val) => {
            if (this.state) this.state.boardTalkDraft = val;
        };

        window.appSendQuickBanter = (phrase) => {
            const input = document.getElementById('board-talk-input');
            if (this.state) this.state.boardTalkDraft = phrase;
            if (input) input.value = phrase;
            window.appHandleBoardTalkSubmit(new Event('submit'));
        };

        window.appHandleBoardTalkSubmit = async (event) => {
            if (event) event.preventDefault();
            const input = document.getElementById('board-talk-input');
            const text = (input?.value ?? this.state?.boardTalkDraft ?? '').trim();
            if (!text) return;

            if (input) input.value = '';
            if (this.state) this.state.boardTalkDraft = '';
            const btnStart = document.getElementById('btn-send-talk');
            if (btnStart) {
                btnStart.disabled = true;
                btnStart.textContent = '...';
            }
            try {
                await this.boardTalk.submitHumanMessage(text);
            } finally {
                const btnEnd = document.getElementById('btn-send-talk');
                if (btnEnd) {
                    btnEnd.disabled = false;
                    btnEnd.textContent = 'Send';
                }
            }
        };

        window.appSwitchConsoleTab = (tab) => {
            ['thoughts', 'personas', 'json'].forEach(t => {
                document.getElementById(`console-tab-${t}`)?.classList.toggle('hidden', t !== tab);
                const btn = document.getElementById(`tab-btn-${t}`);
                if (!btn) return;
                btn.className = t === tab
                    ? 'py-1.5 rounded-lg text-[10px] sm:text-[11px] font-bold bg-gradient-to-b from-amber-500/30 to-amber-600/20 text-amber-200 border border-amber-400/45 shadow-sm transition'
                    : 'py-1.5 rounded-lg text-[10px] sm:text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition';
            });
            if (tab === 'json') {
                const firstAi = this.state.getActiveAis()[0] || this.state.players[0];
                this.ui.updateJsonViewer(this.agentMaster.buildCompactGameState(firstAi));
            }
        };

        window.appToggleSound = () => {
            const on = this.sound.toggle();
            document.getElementById('icon-sound-on')?.classList.toggle('hidden', !on);
            document.getElementById('icon-sound-off')?.classList.toggle('hidden', on);
            const menuSoundBtn = document.getElementById('btn-menu-sound');
            if (menuSoundBtn) menuSoundBtn.textContent = on ? '🔊 Sound' : '🔇 Muted';
            this.ui.showToast(on ? 'Sound effects enabled' : 'Sound effects muted');
        };

        window.appToggleMasterConsole = () => {
            const panel = document.getElementById('master-console-panel');
            if (!panel) return;
            this.setMasterConsoleOpen(panel.classList.contains('hidden'));
        };

        window.appOpenRulesModal = () => {
            const m = document.getElementById('rules-modal');
            m?.classList.remove('hidden');
            m?.classList.add('flex');
        };

        window.appCloseRulesModal = () => {
            const m = document.getElementById('rules-modal');
            m?.classList.add('hidden');
            m?.classList.remove('flex');
        };

        window.appCopyStateJson = () => {
            const viewer = document.getElementById('raw-json-viewer');
            if (!viewer) return;
            navigator.clipboard?.writeText(viewer.textContent || '');
            this.ui.showToast('State JSON copied to clipboard');
        };
    }

    /**
     * #5 Manually snapshots the current match into localStorage (zero background autosaving).
     */
    saveMatchToStorage() {
        const safePhases = new Set(['PRE_ROLL', 'LANDED', 'AWAITING_FIRST_TURN', 'AWAITING_NEXT_TURN', 'GAME_OVER']);
        if (!this.state?.settingsLocked || !safePhases.has(this.state.turnPhase)) {
            this.ui.showToast('Finish the current roll, trade, or auction before saving!');
            return;
        }
        try {
            const snapshot = this.state.serializeMatch(this.boardRenderer?.selectedTileId ?? null);
            localStorage.setItem('gemini_monopoly_saved_match_v1', JSON.stringify(snapshot));
            this.sound.playPayDay?.() || this.sound.playCoin();
            this.ui.renderResumeBanner();
            this.ui.showToast(`💾 Match saved (Round ${this.state.round})!`);
        } catch (err) {
            console.error('[SaveMatch]', err);
            this.ui.showToast('Unable to save match to localStorage.');
        }
    }

    deleteSavedMatch() {
        try {
            localStorage.removeItem('gemini_monopoly_saved_match_v1');
            this.ui.renderResumeBanner();
            this.ui.showToast('🗑️ Saved match deleted.');
        } catch (err) {
            console.error('[DeleteMatch]', err);
        }
    }

    async resumeSavedMatch() {
        if (this._isTransitioning) return;
        let snap = null;
        try {
            const raw = localStorage.getItem('gemini_monopoly_saved_match_v1');
            if (raw) snap = JSON.parse(raw);
        } catch {
            snap = null;
        }
        if (!snap || snap.version !== 1) {
            this.ui.showToast('No valid saved match found.');
            this.ui.renderResumeBanner();
            return;
        }

        this._isTransitioning = true;
        try {
            this.state.restoreFromSnapshot(snap);
            this.ui.closePortfolioModal();
            document.getElementById('gameover-modal')?.classList.add('hidden');
            document.getElementById('gameover-modal')?.classList.remove('flex');
            if (this.boardRenderer) {
                this.boardRenderer.selectedTileId = snap.selectedTileId ?? this.state.boardConfig.defaultSelectedTileId;
            }
            const thoughtsLog = document.getElementById('console-tab-thoughts');
            if (thoughtsLog) thoughtsLog.innerHTML = '';

            this.ui.addFeedMessage(
                'Save Loaded',
                'text-emerald-300',
                '💾',
                `Resumed saved ${this.state.boardConfig.name} match at Round ${this.state.round}.`
            );

            await this.ui.transitionToBoardWithDoors();
            this._isTransitioning = false;

            const activePlayer = this.state.getCurrentPlayer();
            if (activePlayer?.isAI && this.state.turnPhase === 'PRE_ROLL') {
                await this.turnEngine.runAiAgentTurn(activePlayer);
            }
        } catch (err) {
            this._isTransitioning = false;
            console.error('[ResumeMatch]', err);
            this.ui.showToast('Failed to restore saved match snapshot.');
        }
    }
}

const bootMonopolyApp = () => {
    if (window.monopolyApp) return;
    const app = new MonopolyApp();
    window.monopolyApp = app;
    app.init();
};

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootMonopolyApp);
} else {
    bootMonopolyApp();
}