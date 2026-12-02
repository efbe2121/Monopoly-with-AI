import { BOARD_CONFIGS, RAW_BOARD_TILES, WORLD_BOARD_TILES } from '../../data/board.js';
import { Tile } from './Tile.js';
import { HumanPlayer, AIAgent, DEFAULT_AI_CONFIGS } from './Player.js';

/**
 * Central OOP state container for both Classic (40-tile) and World Edition (86-tile) Monopoly matches.
 */
export class GameState {
    constructor(settings = {}) {
        const mode = settings.boardMode === 'world' ? 'world' : 'classic';
        this.boardMode = mode;
        this.boardConfig = { ...BOARD_CONFIGS[mode] };
        const rawTiles = mode === 'world' ? WORLD_BOARD_TILES : RAW_BOARD_TILES;
        this.tiles = rawTiles.map(t => new Tile(t));

        this.settings = {
            boardMode: mode,
            startingMoney: Number(settings.startingMoney) > 0 ? Number(settings.startingMoney) : this.boardConfig.defaultStartingMoney,
            bankHouses: Number.isFinite(Number(settings.bankHouses)) ? Math.max(0, Number(settings.bankHouses)) : this.boardConfig.defaultBankHouses,
            bankHotels: Number.isFinite(Number(settings.bankHotels)) ? Math.max(0, Number(settings.bankHotels)) : this.boardConfig.defaultBankHotels,
            freeParkingPotRule: Boolean(settings.freeParkingPotRule)
        };
        this.settingsLocked = false;
        this.round = 1;
        this.currentPlayerIndex = 0;
        this.turnPhase = 'SETUP'; // SETUP | TURN_ORDER_ROLL | AWAITING_FIRST_TURN | PRE_ROLL | MOVING | LANDED | AUCTION | DEBT_RESOLUTION | TRADE_DEBATE | AWAITING_HUMAN_TRADE | AI_THINKING | AWAITING_NEXT_TURN | GAME_OVER
        this.dice = [1, 1];
        this.doublesCount = 0;
        this.extraRollPending = false;
        this.turnOrderRollState = null;
        this.pendingNextTurn = null;
        this.boardTalkRecipient = 'all';
        this.boardTalkDraft = '';
        this.bankHousesAvailable = this.settings.bankHouses;
        this.bankHotelsAvailable = this.settings.bankHotels;
        this.freeParkingPot = 0;
        this.pendingTrade = null;
        this.pendingAuction = null;
        this.pendingDebt = null; // { playerId, amount, creditorId, reason }

        this.players = [
            new HumanPlayer(this.settings.startingMoney),
            ...DEFAULT_AI_CONFIGS.map(cfg => new AIAgent(cfg, this.settings.startingMoney))
        ];

        // tileId -> { ownerId: string, houses: number (0..4, 5=hotel), mortgaged: boolean }
        this.ownership = {};

        this.feed = [
            {
                sender: 'Agent Master',
                color: 'text-amber-300',
                avatar: '🧠',
                text: `${this.boardConfig.name} configured ($${this.settings.startingMoney} cash, ${this.settings.bankHouses}H/${this.settings.bankHotels}Ht). Ready to launch!`
            }
        ];

        this.boardTalkHistory = this._buildInitialBoardTalk(mode);
        this.masterLogs = [];
        this.netWorthSnapshots = [];
        this.tileRentEarned = {};
        this.playerStats = {};
    }

    _buildInitialBoardTalk(mode) {
        return [
            {
                senderId: 'marcus',
                senderName: 'Marcus',
                avatar: '🦈',
                colorClass: 'text-rose-400',
                target: 'all',
                text: mode === 'world'
                    ? 'Hope you packed a passport—Zurich and New York already have my name on them.'
                    : 'Hope you brought deep pockets today—Boardwalk already has my name on it.'
            },
            {
                senderId: 'evelyn',
                senderName: 'Evelyn',
                avatar: '📊',
                colorClass: 'text-emerald-400',
                target: 'all',
                text: 'Overconfidence has a 74% bankruptcy rate, Marcus. Let the numbers talk.'
            }
        ];
    }

    isWorldMode() {
        return this.boardMode === 'world';
    }

    getTileCount() {
        return this.tiles.length;
    }

    getGoSalary() {
        return this.boardConfig?.goSalary || 200;
    }

    getPayDayTileId() {
        return Number.isFinite(this.boardConfig?.payDayTileId) ? this.boardConfig.payDayTileId : null;
    }

    getPayDaySalary() {
        return Number(this.boardConfig?.payDaySalary) || 0;
    }

    getJailTileId() {
        return Number.isFinite(this.boardConfig?.jailTileId) ? this.boardConfig.jailTileId : 10;
    }

    setBoardMode(mode, applyBoardDefaults = true) {
        if (this.settingsLocked) return false;
        const resolved = mode === 'world' ? 'world' : 'classic';
        this.boardMode = resolved;
        this.boardConfig = { ...BOARD_CONFIGS[resolved] };
        this.settings.boardMode = resolved;
        const rawTiles = resolved === 'world' ? WORLD_BOARD_TILES : RAW_BOARD_TILES;
        this.tiles = rawTiles.map(t => new Tile(t));
        this.ownership = {};
        this.boardTalkHistory = this._buildInitialBoardTalk(resolved);

        if (applyBoardDefaults) {
            this.settings.startingMoney = this.boardConfig.defaultStartingMoney;
            this.settings.bankHouses = this.boardConfig.defaultBankHouses;
            this.settings.bankHotels = this.boardConfig.defaultBankHotels;
            this.bankHousesAvailable = this.settings.bankHouses;
            this.bankHotelsAvailable = this.settings.bankHotels;
            this.players.forEach(p => {
                p.cash = this.settings.startingMoney;
                p.pos = 0;
                p.passiveTurnCount = 0;
                if (p.netWorthHistory) p.netWorthHistory = [this.settings.startingMoney];
            });
        }
        return true;
    }

    applyPreGameSettings({ boardMode, startingMoney, bankHouses, bankHotels, freeParkingPotRule }) {
        if (this.settingsLocked) return false;
        if (boardMode && boardMode !== this.boardMode) {
            this.setBoardMode(boardMode, false);
        }
        this.settings.startingMoney = Math.max(100, Math.floor(Number(startingMoney) || this.boardConfig.defaultStartingMoney));
        this.settings.bankHouses = Math.max(0, Math.floor(Number(bankHouses) ?? this.boardConfig.defaultBankHouses));
        this.settings.bankHotels = Math.max(0, Math.floor(Number(bankHotels) ?? this.boardConfig.defaultBankHotels));
        this.settings.freeParkingPotRule = Boolean(freeParkingPotRule);

        this.bankHousesAvailable = this.settings.bankHouses;
        this.bankHotelsAvailable = this.settings.bankHotels;
        this.players.forEach(p => {
            p.cash = this.settings.startingMoney;
            p.passiveTurnCount = 0;
            if (p.netWorthHistory) p.netWorthHistory = [this.settings.startingMoney];
        });
        return true;
    }

    lockAndStartGame() {
        this.settingsLocked = true;
        this.turnPhase = 'TURN_ORDER_ROLL';
        this.ensureTelemetryInitialized();
        this.recordRoundTelemetry();
        const aiSummary = this.getActiveAis()
            .map(a => `${a.name}: ${a.role} (Lv.${a.difficultyLevel})`)
            .join(' | ');
        const payDayNote = this.getPayDaySalary() > 0 ? ` • Pay Day +$${this.getPayDaySalary()}` : '';
        const worldNote = this.isWorldMode()
            ? ` • GO +$${this.boardConfig.goSalary}${payDayNote} • Passive +$${this.boardConfig.passiveIncomeAmount}/unmortgaged deed every ${this.boardConfig.passiveIncomeInterval} turns`
            : '';
        this.feed.push({
            sender: 'System',
            color: 'text-emerald-300',
            avatar: '🔒',
            text: `${this.boardConfig.name} (${this.boardConfig.tileCount} tiles) started! $${this.settings.startingMoney} start • ${this.settings.bankHouses}H/${this.settings.bankHotels}Ht${worldNote} • ${this.settings.freeParkingPotRule ? 'Free Parking Pot ON' : 'Official Free Parking'} • AI: ${aiSummary}.`
        });
    }

    getTile(id) {
        return this.tiles[id] || null;
    }

    getRailroadTileIds() {
        return this.tiles.filter(t => t.type === 'railroad').map(t => t.id);
    }

    getUtilityTileIds() {
        return this.tiles.filter(t => t.type === 'utility').map(t => t.id);
    }

    getCurrentPlayer() {
        return this.players[this.currentPlayerIndex];
    }

    getPlayer(id) {
        return this.players.find(p => p.id === id) || null;
    }

    getActivePlayers() {
        return this.players.filter(p => !p.bankrupt);
    }

    getActiveAis() {
        return this.players.filter(p => p.isAI && !p.bankrupt);
    }

    getUnmortgagedOwnedCount(playerId) {
        return this.getPlayerOwnedTiles(playerId).filter(t => !this.ownership[t.id]?.mortgaged).length;
    }

    /**
     * Computes live economic scale and housing/hotel scarcity dynamically for either
     * Classic (40 tiles / 22 buildable lots) or World Edition (86 tiles / 47 buildable lots).
     */
    getEconomyProfile() {
        const startingMoney = this.settings.startingMoney || this.boardConfig.defaultStartingMoney;
        const cashScale = Number((startingMoney / 1500).toFixed(2));
        const configuredHouses = this.settings.bankHouses;
        const configuredHotels = this.settings.bankHotels;
        const housesLeft = this.bankHousesAvailable;
        const hotelsLeft = this.bankHotelsAvailable;
        const buildableLotCount = this.tiles.filter(t => t.type === 'property').length;
        const maxBoardHouses = buildableLotCount * 4;
        const maxBoardHotels = buildableLotCount;
        const baselineHouses = this.boardConfig.defaultBankHouses;
        const baselineHotels = this.boardConfig.defaultBankHotels;

        let housingScarcity = 'PLENTIFUL';
        if (configuredHouses === 0) housingScarcity = 'DISABLED';
        else if (housesLeft === 0) housingScarcity = 'DEPLETED';
        else if (housesLeft <= Math.max(4, Math.floor(configuredHouses * 0.25))) housingScarcity = 'CRITICAL';
        else if (housesLeft <= Math.floor(configuredHouses * 0.5)) housingScarcity = 'MODERATE';

        let hotelScarcity = 'PLENTIFUL';
        if (configuredHotels === 0) hotelScarcity = 'DISABLED';
        else if (hotelsLeft === 0) hotelScarcity = 'DEPLETED';
        else if (hotelsLeft <= Math.max(2, Math.floor(configuredHotels * 0.25))) hotelScarcity = 'SCARCE';

        let housingMeta = 'CLASSIC_SUPPLY';
        let housingMetaAdvice = `Standard ${baselineHouses}H/${baselineHotels}Ht-scale supply: housing shortages are possible; fast cheap builds and 4-house locks are viable.`;
        if (configuredHouses === 0) {
            housingMeta = 'NO_HOUSING';
            housingMetaAdvice = `0 Houses configured: monopolies cap at 2x base rent; ${this.boardConfig.railroadLabel}s, Utilities, and high-base properties dominate.`;
        } else if (configuredHouses >= maxBoardHouses && configuredHotels >= maxBoardHotels) {
            housingMeta = 'UNLIMITED_SUPPLY';
            housingMetaAdvice = `${configuredHouses} Houses & ${configuredHotels} Hotels configured (exceeds ${buildableLotCount}-lot board max): housing-shortage blockades are IMPOSSIBLE! Push straight to Hotels and prioritize high-ceiling sets.`;
        } else if (configuredHouses >= maxBoardHouses && configuredHotels < maxBoardHotels) {
            housingMeta = 'HOTEL_BOTTLENECK';
            housingMetaAdvice = `${configuredHouses} Houses allow unlimited 4-house builds, but only ${configuredHotels} Hotels exist: race for Hotels early or dominate 4-house sets.`;
        } else if (configuredHouses < baselineHouses || (configuredHotels > 0 && configuredHotels < baselineHotels)) {
            housingMeta = 'TIGHT_SCARCITY';
            housingMetaAdvice = `Tight supply (${configuredHouses}H / ${configuredHotels}Ht): extreme housing race! Favor cheap fast sets and lock 4 houses early to starve rivals.`;
        } else if (configuredHouses > Math.round(baselineHouses * 1.4)) {
            housingMeta = 'ABUNDANT_SUPPLY';
            housingMetaAdvice = `Abundant supply (${configuredHouses}H / ${configuredHotels}Ht): housing shortages are unlikely; favor strong rent sets and upgrade to Hotels.`;
        }

        const active = this.getActivePlayers();
        let totalRentExposure = 0;
        let developedLots = 0;
        for (const [tileIdStr, own] of Object.entries(this.ownership)) {
            if (own.mortgaged) continue;
            const tile = this.getTile(Number(tileIdStr));
            if (!tile) continue;
            if ((own.houses || 0) > 0) developedLots++;
            totalRentExposure += tile.calculateRent(this, 7);
        }

        const sortedByNetWorth = [...active].sort((a, b) => b.getNetWorth(this) - a.getNetWorth(this));
        const leader = sortedByNetWorth[0] || null;
        const airportCount = this.getRailroadTileIds().length;
        const perAirport = this.boardConfig.railroadAdditivePerOwned || 50;
        const payDayTileId = this.getPayDayTileId();
        const payDaySalary = this.getPayDaySalary();

        return {
            boardMode: this.boardMode,
            boardName: this.boardConfig.name,
            tileCount: this.tiles.length,
            goSalary: this.boardConfig.goSalary,
            payDaySalary,
            payDayRule: payDayTileId !== null && payDaySalary > 0
                ? `Pay Day (Tile ${payDayTileId}): +$${payDaySalary} whenever passing or landing`
                : 'None',
            passiveIncomeRule: this.boardConfig.passiveIncomeAmount > 0
                ? `+$${this.boardConfig.passiveIncomeAmount} per unmortgaged property every ${this.boardConfig.passiveIncomeInterval} turns (houses do not increase it, no cap)`
                : 'None',
            railroadRule: this.boardConfig.railroadRentMode === 'additive'
                ? `${airportCount} International Airports: additive $${perAirport} x owned ($${perAirport} to $${airportCount * perAirport})`
                : '4 Railroads: $25 / $50 / $100 / $200',
            utilityRule: `${this.getUtilityTileIds().length} Utilities: ${this.boardConfig.utilityMultipliers.map(m => `${m}x`).join(' / ')} dice roll`,
            startingMoney,
            cashScale,
            configuredHouses,
            configuredHotels,
            housesLeft,
            hotelsLeft,
            housingScarcity,
            hotelScarcity,
            housingMeta,
            housingMetaAdvice,
            developedLots,
            averageBoardRent: Math.round(totalRentExposure / this.tiles.length),
            boardLeaderId: leader?.id || null,
            boardLeaderName: leader?.name || null,
            boardLeaderNetWorth: leader ? leader.getNetWorth(this) : 0
        };
    }

    getGroupTiles(color) {
        if (!color) return [];
        return this.tiles.filter(t => t.color === color);
    }

    getOwnedTypeCount(playerId, type) {
        return this.tiles.filter(t => t.type === type && this.ownership[t.id]?.ownerId === playerId).length;
    }

    getPlayerOwnedTiles(playerId) {
        return this.tiles.filter(t => this.ownership[t.id]?.ownerId === playerId);
    }

    hasFullColorSet(playerId, color) {
        if (!color || color === 'railroad' || color === 'airport' || color === 'utility') return false;
        const group = this.getGroupTiles(color);
        return group.length > 0 && group.every(t => this.ownership[t.id]?.ownerId === playerId);
    }

    hasAnyMortgagedInGroup(color) {
        return this.getGroupTiles(color).some(t => this.ownership[t.id]?.mortgaged);
    }

    hasAnyHousesInGroup(color) {
        return this.getGroupTiles(color).some(t => (this.ownership[t.id]?.houses || 0) > 0);
    }

    hasPotentialSet(playerId, color) {
        if (!color || color === 'railroad' || color === 'airport' || color === 'utility') return false;
        const group = this.getGroupTiles(color);
        const ownedCount = group.filter(t => this.ownership[t.id]?.ownerId === playerId).length;
        return ownedCount >= group.length - 1 && ownedCount < group.length;
    }

    /**
     * Checks if a property can have a house/hotel built under official even-building & bank supply rules.
     */
    canBuildOnTile(playerId, tileId) {
        const tile = this.getTile(tileId);
        const player = this.getPlayer(playerId);
        const own = this.ownership[tileId];
        if (!tile || !player || !own || tile.type !== 'property') return { ok: false, reason: 'Invalid property' };
        if (own.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
        if (!this.hasFullColorSet(playerId, tile.color)) return { ok: false, reason: 'Incomplete country/color set' };
        if (this.hasAnyMortgagedInGroup(tile.color)) return { ok: false, reason: 'Mortgaged property in group' };

        const currentLevel = own.houses || 0;
        if (currentLevel >= 5) return { ok: false, reason: 'Already has Hotel' };
        if (player.cash < tile.houseCost) return { ok: false, reason: 'Insufficient cash' };

        // Even building rule: cannot exceed minimum house count in color/country set
        const groupLevels = this.getGroupTiles(tile.color).map(t => this.ownership[t.id]?.houses || 0);
        const minLevel = Math.min(...groupLevels);
        if (currentLevel > minLevel) return { ok: false, reason: 'Must build evenly across set' };

        // Bank inventory check
        if (currentLevel === 4) {
            if (this.bankHotelsAvailable <= 0) return { ok: false, reason: 'No hotels left in Bank' };
        } else {
            if (this.bankHousesAvailable <= 0) return { ok: false, reason: 'No houses left in Bank' };
        }

        return { ok: true, isHotelUpgrade: currentLevel === 4 };
    }

    /**
     * Checks if a building on a tile can be sold back to the bank under official even-selling rules.
     */
    canSellBuildingOnTile(playerId, tileId) {
        const tile = this.getTile(tileId);
        const own = this.ownership[tileId];
        if (!tile || !own || own.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
        const currentLevel = own.houses || 0;
        if (currentLevel <= 0) return { ok: false, reason: 'No buildings to sell' };

        const groupLevels = this.getGroupTiles(tile.color).map(t => this.ownership[t.id]?.houses || 0);
        const maxLevel = Math.max(...groupLevels);
        if (currentLevel < maxLevel) return { ok: false, reason: 'Must sell evenly across set' };

        if (currentLevel === 5 && this.bankHousesAvailable < 4) {
            return { ok: true, fullHotelLiquidationNeeded: true };
        }
        return { ok: true, fullHotelLiquidationNeeded: false };
    }

    /**
     * #7 Ensures portfolio telemetry structures exist for every player.
     */
    ensureTelemetryInitialized() {
        if (!Array.isArray(this.netWorthSnapshots)) this.netWorthSnapshots = [];
        if (!this.tileRentEarned || typeof this.tileRentEarned !== 'object') this.tileRentEarned = {};
        if (!this.playerStats || typeof this.playerStats !== 'object') this.playerStats = {};
        for (const p of this.players) {
            if (!this.playerStats[p.id]) {
                this.playerStats[p.id] = {
                    rentCollected: 0,
                    rentPaid: 0,
                    dividendsEarned: 0,
                    jailVisits: 0
                };
            }
        }
    }

    recordRoundTelemetry() {
        this.ensureTelemetryInitialized();
        const values = {};
        for (const p of this.players) {
            values[p.id] = p.bankrupt ? 0 : p.getNetWorth(this);
        }
        const existingIdx = this.netWorthSnapshots.findIndex(s => s.round === this.round);
        if (existingIdx >= 0) {
            this.netWorthSnapshots[existingIdx] = { round: this.round, values };
        } else {
            this.netWorthSnapshots.push({ round: this.round, values });
        }
    }

    recordRentPayment(payerId, ownerId, tileId, amount) {
        const amt = Math.max(0, Number(amount) || 0);
        if (amt <= 0) return;
        this.ensureTelemetryInitialized();
        if (tileId !== null && tileId !== undefined) {
            this.tileRentEarned[tileId] = (this.tileRentEarned[tileId] || 0) + amt;
        }
        if (payerId && this.playerStats[payerId]) {
            this.playerStats[payerId].rentPaid += amt;
        }
        if (ownerId && this.playerStats[ownerId]) {
            this.playerStats[ownerId].rentCollected += amt;
        }
    }

    recordDividendEarned(playerId, amount) {
        const amt = Math.max(0, Number(amount) || 0);
        if (amt <= 0 || !playerId) return;
        this.ensureTelemetryInitialized();
        if (this.playerStats[playerId]) {
            this.playerStats[playerId].dividendsEarned += amt;
        }
    }

    recordJailVisit(playerId) {
        if (!playerId) return;
        this.ensureTelemetryInitialized();
        if (this.playerStats[playerId]) {
            this.playerStats[playerId].jailVisits += 1;
        }
    }

    /**
     * #5 Creates a JSON-serializable snapshot of the complete match state (manual save only).
     */
    serializeMatch(selectedTileId = null) {
        this.ensureTelemetryInitialized();
        this.recordRoundTelemetry();
        return {
            version: 1,
            savedAt: Date.now(),
            boardMode: this.boardMode,
            settings: { ...this.settings },
            round: this.round,
            currentPlayerIndex: this.currentPlayerIndex,
            turnPhase: this.turnPhase,
            dice: [...this.dice],
            doublesCount: this.doublesCount,
            extraRollPending: Boolean(this.extraRollPending),
            bankHousesAvailable: this.bankHousesAvailable,
            bankHotelsAvailable: this.bankHotelsAvailable,
            freeParkingPot: this.freeParkingPot,
            pendingNextTurn: this.pendingNextTurn ? { ...this.pendingNextTurn } : null,
            selectedTileId,
            ownership: JSON.parse(JSON.stringify(this.ownership)),
            feed: JSON.parse(JSON.stringify(this.feed)),
            boardTalkHistory: JSON.parse(JSON.stringify(this.boardTalkHistory)),
            masterLogs: JSON.parse(JSON.stringify(this.masterLogs)),
            netWorthSnapshots: JSON.parse(JSON.stringify(this.netWorthSnapshots)),
            tileRentEarned: JSON.parse(JSON.stringify(this.tileRentEarned)),
            playerStats: JSON.parse(JSON.stringify(this.playerStats)),
            players: this.players.map(p => ({
                id: p.id,
                name: p.name,
                avatar: p.avatar,
                isAI: Boolean(p.isAI),
                colorHex: p.colorHex,
                colorClass: p.colorClass,
                textClass: p.textClass,
                borderClass: p.borderClass,
                badgeBg: p.badgeBg,
                pos: p.pos,
                cash: p.cash,
                inJail: Boolean(p.inJail),
                jailTurns: p.jailTurns || 0,
                getOutOfJailCards: p.getOutOfJailCards || 0,
                bankrupt: Boolean(p.bankrupt),
                passiveTurnCount: p.passiveTurnCount || 0,
                role: p.role,
                difficulty: p.difficulty,
                difficultyLevel: p.difficultyLevel,
                personaPrompt: p.personaPrompt,
                reserveFloor: p.reserveFloor,
                colorBias: p.colorBias,
                simParams: p.simParams ? { ...p.simParams } : null,
                turnsTaken: p.turnsTaken || 0,
                netWorthHistory: Array.isArray(p.netWorthHistory) ? [...p.netWorthHistory] : [],
                grudgeLedger: p.grudgeLedger ? { ...p.grudgeLedger } : {}
            }))
        };
    }

    /**
     * #5 Restores a complete saved match snapshot into this GameState instance.
     */
    restoreFromSnapshot(snap) {
        if (!snap || snap.version !== 1 || !Array.isArray(snap.players)) {
            throw new Error('Invalid or incompatible saved match snapshot.');
        }

        const mode = snap.boardMode === 'world' ? 'world' : 'classic';
        this.settingsLocked = false;
        this.setBoardMode(mode, true);

        const s = snap.settings || {};
        this.settings = {
            boardMode: mode,
            startingMoney: Number(s.startingMoney) || this.boardConfig.defaultStartingMoney,
            bankHouses: Number(s.bankHouses) ?? this.boardConfig.defaultBankHouses,
            bankHotels: Number(s.bankHotels) ?? this.boardConfig.defaultBankHotels,
            freeParkingPotRule: Boolean(s.freeParkingPotRule)
        };
        this.settingsLocked = true;

        this.round = Number(snap.round) || 1;
        this.currentPlayerIndex = Math.max(0, Math.min(snap.players.length - 1, Number(snap.currentPlayerIndex) || 0));
        this.turnPhase = snap.turnPhase || 'PRE_ROLL';
        this.turnOrderRollState = null;
        this.dice = Array.isArray(snap.dice) && snap.dice.length === 2 ? [...snap.dice] : [1, 1];
        this.doublesCount = Number(snap.doublesCount) || 0;
        this.extraRollPending = Boolean(snap.extraRollPending);
        this.bankHousesAvailable = Number(snap.bankHousesAvailable) ?? this.settings.bankHouses;
        this.bankHotelsAvailable = Number(snap.bankHotelsAvailable) ?? this.settings.bankHotels;
        this.freeParkingPot = Number(snap.freeParkingPot) || 0;
        this.pendingTrade = null;
        this.pendingAuction = null;
        this.pendingDebt = null;
        this.pendingNextTurn = snap.pendingNextTurn ? { ...snap.pendingNextTurn } : null;

        const maxTileIdx = Math.max(0, this.tiles.length - 1);
        this.players = snap.players.map(sp => {
            const cash = Number(sp.cash) || 0;
            const p = sp.isAI
                ? new AIAgent({
                    id: sp.id,
                    name: sp.name,
                    avatar: sp.avatar,
                    colorHex: sp.colorHex || '#fbbf24',
                    textClass: sp.textClass,
                    borderClass: sp.borderClass,
                    badgeBg: sp.badgeBg,
                    role: sp.role,
                    difficulty: sp.difficulty,
                    difficultyLevel: sp.difficultyLevel,
                    personaPrompt: sp.personaPrompt,
                    reserveFloor: sp.reserveFloor,
                    colorBias: sp.colorBias,
                    simParams: sp.simParams || {}
                }, cash)
                : new HumanPlayer(cash);

            p.pos = Math.max(0, Math.min(maxTileIdx, Number(sp.pos) || 0));
            p.cash = cash;
            p.inJail = Boolean(sp.inJail);
            p.jailTurns = Number(sp.jailTurns) || 0;
            p.getOutOfJailCards = Number(sp.getOutOfJailCards) || 0;
            p.bankrupt = Boolean(sp.bankrupt);
            p.passiveTurnCount = Number(sp.passiveTurnCount) || 0;
            if (p.isAI) {
                p.turnsTaken = Number(sp.turnsTaken) || 0;
                p.netWorthHistory = Array.isArray(sp.netWorthHistory) ? [...sp.netWorthHistory] : [p.cash];
                p.grudgeLedger = sp.grudgeLedger ? { ...sp.grudgeLedger } : {};
            }
            return p;
        });

        this.ownership = snap.ownership ? JSON.parse(JSON.stringify(snap.ownership)) : {};
        this.feed = Array.isArray(snap.feed) ? JSON.parse(JSON.stringify(snap.feed)) : [];
        this.boardTalkHistory = Array.isArray(snap.boardTalkHistory) ? JSON.parse(JSON.stringify(snap.boardTalkHistory)) : [];
        this.masterLogs = Array.isArray(snap.masterLogs) ? JSON.parse(JSON.stringify(snap.masterLogs)) : [];
        this.netWorthSnapshots = Array.isArray(snap.netWorthSnapshots) ? JSON.parse(JSON.stringify(snap.netWorthSnapshots)) : [];
        this.tileRentEarned = snap.tileRentEarned ? JSON.parse(JSON.stringify(snap.tileRentEarned)) : {};
        this.playerStats = snap.playerStats ? JSON.parse(JSON.stringify(snap.playerStats)) : {};
        this.ensureTelemetryInitialized();
        this.recordRoundTelemetry();
    }
}