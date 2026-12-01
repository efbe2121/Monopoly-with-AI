/**
 * Base class representing any participant at the Monopoly table.
 */
export class Player {
    constructor({
        id,
        name,
        role,
        isAI,
        avatar,
        colorHex,
        badgeBg,
        borderClass,
        textClass,
        cash = 1500
    }) {
        this.id = id;
        this.name = name;
        this.role = role;
        this.isAI = isAI;
        this.avatar = avatar;
        this.colorHex = colorHex;
        this.badgeBg = badgeBg;
        this.borderClass = borderClass;
        this.textClass = textClass;
        this.cash = cash;
        this.pos = 0;
        this.inJail = false;
        this.jailTurns = 0;
        this.getOutOfJailCards = 0;
        this.bankrupt = false;
        this.passiveTurnCount = 0;
    }

    getNetWorth(gameState) {
        if (this.bankrupt) return 0;
        let total = this.cash;
        for (const tile of gameState.getPlayerOwnedTiles(this.id)) {
            const own = gameState.ownership[tile.id];
            total += own.mortgaged ? tile.mortgage : tile.price;
            total += (own.houses || 0) * (tile.houseCost || 0);
        }
        return total;
    }

    /**
     * Total liquidatable value (cash + mortgageable properties + half of building value).
     */
    getLiquidationPotential(gameState) {
        let total = this.cash;
        for (const tile of gameState.getPlayerOwnedTiles(this.id)) {
            const own = gameState.ownership[tile.id];
            total += (own.houses || 0) * Math.floor((tile.houseCost || 0) / 2);
            if (!own.mortgaged) {
                total += tile.mortgage;
            }
        }
        return total;
    }
}

export class HumanPlayer extends Player {
    constructor(startingCash) {
        super({
            id: 'human',
            name: 'You',
            role: 'Human Tycoon',
            isAI: false,
            avatar: '🎩',
            colorHex: '#38bdf8',
            badgeBg: 'bg-cyan-500',
            borderClass: 'border-cyan-500/50',
            textClass: 'text-cyan-400',
            cash: startingCash
        });
    }
}

export function getDifficultyBadgeStyle(level) {
    const lvl = Number(level) || 3;
    if (lvl <= 1) return { label: 'Lv.1', badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35' };
    if (lvl === 2) return { label: 'Lv.2', badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' };
    if (lvl === 3) return { label: 'Lv.3', badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35' };
    if (lvl === 4) return { label: 'Lv.4', badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35' };
    return { label: 'Lv.5', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/45' };
}

export class AIAgent extends Player {
    constructor(config, startingCash) {
        super({ ...config, isAI: true, cash: startingCash });
        this.difficultyLevel = config.difficultyLevel ?? 3;
        this.difficulty = config.difficulty || 'Medium';
        this.personaPrompt = config.personaPrompt;
        this.reserveFloor = config.reserveFloor;
        this.colorBias = Number.isFinite(config.colorBias) ? config.colorBias : 0.5;
        this.simParams = config.simParams ? { ...config.simParams } : {};
        this.favoredColors = config.favoredColors || [];
        this.aggression = config.aggression || 0.5;
        this.apiKey = config.apiKey || '';
        this.turnsTaken = 0;
        this.netWorthHistory = [startingCash];
        this.grudgeLedger = {}; // playerId -> numeric standing (< 0 grudge, > 0 friendly)
    }

    getMomentumState() {
        if (this.netWorthHistory.length < 3) return 'STEADY';
        const recent = this.netWorthHistory.slice(-3);
        const d1 = recent[1] - recent[0];
        const d2 = recent[2] - recent[1];
        if (d1 > 0 && d2 > 0) return 'HOT_STREAK';
        if (d1 < -50 || d2 < -80) return 'TILT';
        return 'STEADY';
    }

    recordTurnSnapshot(gameState) {
        this.turnsTaken += 1;
        this.netWorthHistory.push(this.getNetWorth(gameState));
        if (this.netWorthHistory.length > 15) this.netWorthHistory.shift();
    }

    adjustGrudge(playerId, delta) {
        if (!playerId || playerId === this.id) return;
        this.grudgeLedger[playerId] = (this.grudgeLedger[playerId] || 0) + delta;
    }

    /**
     * Scales base reserveFloor (calibrated for $1,500 starting cash) dynamically
     * for custom startingMoney, Momentum mood, and Bank housing availability.
     */
    getEffectiveReserveFloor(gameState) {
        const startMoney = gameState?.settings?.startingMoney || 1500;
        const cashScale = Math.max(0.25, startMoney / 1500);
        let floor = Math.round((this.reserveFloor || 200) * cashScale);

        const roleLower = (this.role || '').toLowerCase();
        if (this.simParams?.momentum || roleLower.includes('momentum') || roleLower.includes('tilter')) {
            const mood = this.getMomentumState();
            if (mood === 'HOT_STREAK') floor = Math.max(Math.round(75 * cashScale), floor - Math.round(100 * cashScale));
            else if (mood === 'TILT') floor = Math.max(Math.round(75 * cashScale), Math.round(floor * 0.65));
        }

        // If bank has 0 houses allowed, no reason to hoard excessive build reserves
        if (gameState && gameState.settings.bankHouses === 0) {
            floor = Math.round(floor * 0.75);
        }

        // Prevent a high-floor persona from being completely paralyzed in low-starting-money games
        const maxEarlyCap = Math.round(startMoney * 0.55);
        if (this.turnsTaken < 3 && floor > maxEarlyCap) {
            floor = maxEarlyCap;
        }
        return Math.max(25, floor);
    }
}

export const DEFAULT_AI_CONFIGS = [
    {
        id: 'marcus',
        name: 'Marcus',
        role: 'The Overreaching Shark',
        difficultyLevel: 3,
        difficulty: 'Medium',
        avatar: '🦈',
        colorHex: '#f43f5e',
        badgeBg: 'bg-rose-500',
        borderClass: 'border-rose-500/50',
        textClass: 'text-rose-400',
        reserveFloor: 250,
        colorBias: 0.75,
        favoredColors: [],
        aggression: 0.85,
        simParams: {
            auc_mult: 1.05, auc_fav: 0.3, build_mult: 0, max_house: 5, tm: 0.1,
            deny: 1.3, trade_prop: 0.5, share: 0.2, noise: 0.1, fav_floor_mult: 0.3,
            complete_mult: 1, jail: 'normal'
        },
        personaPrompt: 'Aggressive but imperfect real-estate predator. Dynamically locks onto high-rent, high-upside color groups on the board and likes to pressure opponents, but often overestimates premium properties and commits cash too early.'
    },
    {
        id: 'evelyn',
        name: 'Evelyn',
        role: 'The ROI Analyst',
        difficultyLevel: 4,
        difficulty: 'Hard',
        avatar: '📊',
        colorHex: '#10b981',
        badgeBg: 'bg-emerald-500',
        borderClass: 'border-emerald-500/50',
        textClass: 'text-emerald-400',
        reserveFloor: 250,
        colorBias: 0.65,
        favoredColors: [],
        aggression: 0.4,
        simParams: {
            auc_mult: 0.85, auc_fav: 0.1, build_mult: 0.6, max_house: 5, tm: 0.1,
            deny: 0.8, trade_prop: 0.5, share: 0.4, noise: 0, fav_floor_mult: 0.5,
            complete_mult: 1, jail: 'normal'
        },
        personaPrompt: 'Highly disciplined risk analyst. Dynamically targets whichever color groups offer the highest expected ROI based on purchase cost, expected rent, landing frequency, set progress, and liquidity risk.'
    },
    {
        id: 'leo',
        name: 'Leo',
        role: 'The Impulsive Gambler',
        difficultyLevel: 1,
        difficulty: 'Very Easy',
        avatar: '🎲',
        colorHex: '#f59e0b',
        badgeBg: 'bg-amber-500',
        borderClass: 'border-amber-500/50',
        textClass: 'text-amber-400',
        reserveFloor: 225,
        colorBias: 0.3,
        favoredColors: [],
        aggression: 0.65,
        simParams: {
            auc_mult: 0.95, auc_fav: 0.35, build_mult: 0.5, max_house: 5, tm: 0,
            deny: 0.65, trade_prop: 0.68, share: 0.35, noise: 0.3, fav_floor_mult: 0.28,
            complete_mult: 1, jail: 'normal'
        },
        personaPrompt: 'Chaotic, impulsive gambler with low long-term color loyalty. Changes priorities frequently and sometimes buys or bids on whatever color group feels exciting in the moment.'
    }
];