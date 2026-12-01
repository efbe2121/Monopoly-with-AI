import { COLOR_STYLES } from '../../data/board.js';

/**
 * Represents a single space on either the 40-tile Classic board
 * or the 96-tile World Edition double-ring board.
 */
export class Tile {
    constructor(data) {
        this.id = data.id;
        this.row = data.row;
        this.col = data.col;
        this.side = data.side;
        this.ring = data.ring || 'outer';
        this.type = data.type;
        this.name = data.name;
        this.short = data.short;
        this.subtitle = data.subtitle || '';
        this.color = data.color || null;
        this.flag = data.flag || '';
        this.isAirport = Boolean(data.isAirport);
        this.price = data.price || 0;
        this.rents = data.rents || null;
        this.houseCost = data.houseCost || 0;
        this.mortgage = data.mortgage || Math.floor((data.price || 0) / 2);
        this.amount = data.amount || 0;
        this.utilityKind = data.utilityKind || null;
    }

    isOwnable() {
        return this.type === 'property' || this.type === 'railroad' || this.type === 'utility';
    }

    getColorStyle() {
        return this.color ? COLOR_STYLES[this.color] || null : null;
    }

    getUnmortgageCost() {
        return Math.ceil(this.mortgage * 1.1);
    }

    getMortgageInterestFee() {
        return Math.ceil(this.mortgage * 0.1);
    }

    /**
     * Computes rent for this tile given current game ownership, board config, and last dice roll.
     * - Classic Railroads: $25 * 2^(count-1) ($25 / $50 / $100 / $200)
     * - World Edition Airports: Additive $50 * count ($50 -> $600 across 12 Airports)
     * - Classic Utilities: 4x (1) / 10x (2) dice
     * - World Edition Utilities: 4x (1) / 10x (2) / 20x (3) / 30x (4) dice
     */
    calculateRent(gameState, diceTotal = 7, overrideMultiplier = null) {
        const own = gameState.ownership[this.id];
        if (!own || own.mortgaged) return 0;

        const cfg = gameState.boardConfig || {};

        if (this.type === 'railroad') {
            const count = gameState.getOwnedTypeCount(own.ownerId, 'railroad');
            let base;
            if (cfg.railroadRentMode === 'additive') {
                const perOwned = cfg.railroadAdditivePerOwned || 50;
                base = perOwned * Math.max(1, count);
            } else {
                base = 25 * Math.pow(2, Math.max(0, count - 1));
            }
            return overrideMultiplier ? base * overrideMultiplier : base;
        }

        if (this.type === 'utility') {
            if (overrideMultiplier) {
                return diceTotal * overrideMultiplier;
            }
            const count = gameState.getOwnedTypeCount(own.ownerId, 'utility');
            const mults = Array.isArray(cfg.utilityMultipliers) && cfg.utilityMultipliers.length > 0
                ? cfg.utilityMultipliers
                : [4, 10];
            const mult = mults[Math.min(Math.max(1, count), mults.length) - 1];
            return diceTotal * mult;
        }

        if (this.type === 'property') {
            const houses = own.houses || 0;
            if (houses > 0) {
                return this.rents[Math.min(houses, 5)];
            }
            if (gameState.hasFullColorSet(own.ownerId, this.color)) {
                return this.rents[0] * 2;
            }
            return this.rents[0];
        }

        return 0;
    }
}