/**
 * Enforces official Monopoly building (even-building, bank house/hotel supply)
 * and mortgage/unmortgage rules.
 */
export class BuildEngine {
    constructor(gameState, sound, uiCallbacks) {
        this.state = gameState;
        this.sound = sound;
        this.ui = uiCallbacks;
    }

    formatBuildingLabel(houses) {
        if (!houses || houses <= 0) return '0 Houses';
        if (houses >= 5) return '🏨 Hotel';
        return `${houses} House${houses > 1 ? 's' : ''}`;
    }

    formatBuildingIcons(houses) {
        if (!houses || houses <= 0) return '';
        if (houses >= 5) return '🏨';
        return '🏠'.repeat(houses);
    }

    getBuildableTiles(playerId) {
        return this.state.getPlayerOwnedTiles(playerId).filter(tile =>
            this.state.canBuildOnTile(playerId, tile.id).ok
        );
    }

    buildOnTile(playerId, tileId) {
        const check = this.state.canBuildOnTile(playerId, tileId);
        if (!check.ok) {
            return { ok: false, message: check.reason };
        }
        const player = this.state.getPlayer(playerId);
        const tile = this.state.getTile(tileId);
        const own = this.state.ownership[tileId];

        player.cash -= tile.houseCost;
        if (check.isHotelUpgrade) {
            // Upgrade 4 houses -> 1 Hotel: return 4 houses to bank, consume 1 hotel
            this.state.bankHousesAvailable += 4;
            this.state.bankHotelsAvailable -= 1;
            own.houses = 5;
        } else {
            this.state.bankHousesAvailable -= 1;
            own.houses = (own.houses || 0) + 1;
        }

        if (check.isHotelUpgrade) {
            this.sound.playBuildHotel?.();
        } else {
            this.sound.playBuildHouse?.();
        }
        this.ui.spawnCashPopup?.(player.id, -tile.houseCost, check.isHotelUpgrade ? 'Hotel' : 'Build');
        const label = this.formatBuildingLabel(own.houses);
        this.ui.addFeedMessage(player.name, player.textClass, '🏠', `Built ${label} on ${tile.name} for $${tile.houseCost}.`);
        return { ok: true, level: own.houses };
    }

    sellBuildingOnTile(playerId, tileId) {
        const check = this.state.canSellBuildingOnTile(playerId, tileId);
        if (!check.ok) return { ok: false, message: check.reason };

        const player = this.state.getPlayer(playerId);
        const tile = this.state.getTile(tileId);
        const own = this.state.ownership[tileId];
        const refundPerLevel = Math.floor(tile.houseCost / 2);

        if (own.houses === 5) {
            if (this.state.bankHousesAvailable >= 4) {
                // Downgrade Hotel -> 4 houses
                this.state.bankHotelsAvailable += 1;
                this.state.bankHousesAvailable -= 4;
                own.houses = 4;
                player.cash += refundPerLevel;
                this.sound.playCoin();
                this.ui.spawnCashPopup?.(player.id, refundPerLevel, 'Sell');
                this.ui.addFeedMessage(player.name, player.textClass, '💰', `Sold Hotel on ${tile.name} (downgraded to 4 houses) for $${refundPerLevel}.`);
                return { ok: true, refund: refundPerLevel };
            } else {
                // Bank lacks 4 houses: must sell Hotel + all houses on this tile back to bank
                const levelsSold = 5;
                const totalRefund = levelsSold * refundPerLevel;
                this.state.bankHotelsAvailable += 1;
                own.houses = 0;
                player.cash += totalRefund;
                this.sound.playCoin();
                this.ui.spawnCashPopup?.(player.id, totalRefund, 'Sell');
                this.ui.addFeedMessage(player.name, player.textClass, '💰', `Bank house shortage: liquidated Hotel & houses on ${tile.name} for $${totalRefund}.`);
                return { ok: true, refund: totalRefund };
            }
        } else {
            own.houses -= 1;
            this.state.bankHousesAvailable += 1;
            player.cash += refundPerLevel;
            this.sound.playCoin();
            this.ui.spawnCashPopup?.(player.id, refundPerLevel, 'Sell');
            this.ui.addFeedMessage(player.name, player.textClass, '💰', `Sold 1 house on ${tile.name} for $${refundPerLevel}.`);
            return { ok: true, refund: refundPerLevel };
        }
    }

    canMortgageTile(playerId, tileId) {
        const tile = this.state.getTile(tileId);
        const own = this.state.ownership[tileId];
        if (!tile || !own || own.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
        if (own.mortgaged) return { ok: false, reason: 'Already mortgaged' };
        if (tile.type === 'property' && this.state.hasAnyHousesInGroup(tile.color)) {
            return { ok: false, reason: 'Sell all buildings in this color group first' };
        }
        return { ok: true };
    }

    mortgageTile(playerId, tileId) {
        const check = this.canMortgageTile(playerId, tileId);
        if (!check.ok) return { ok: false, message: check.reason };
        const player = this.state.getPlayer(playerId);
        const tile = this.state.getTile(tileId);
        this.state.ownership[tileId].mortgaged = true;
        player.cash += tile.mortgage;
        this.sound.playCoin();
        this.ui.spawnCashPopup?.(player.id, tile.mortgage, 'Mortgage');
        this.ui.addFeedMessage(player.name, player.textClass, '🏦', `Mortgaged ${tile.name} for $${tile.mortgage}.`);
        return { ok: true, amount: tile.mortgage };
    }

    canUnmortgageTile(playerId, tileId) {
        const tile = this.state.getTile(tileId);
        const player = this.state.getPlayer(playerId);
        const own = this.state.ownership[tileId];
        if (!tile || !player || !own || own.ownerId !== playerId) return { ok: false, reason: 'Not owner' };
        if (!own.mortgaged) return { ok: false, reason: 'Not mortgaged' };
        const cost = tile.getUnmortgageCost();
        if (player.cash < cost) return { ok: false, reason: `Need $${cost} to unmortgage` };
        return { ok: true, cost };
    }

    unmortgageTile(playerId, tileId) {
        const check = this.canUnmortgageTile(playerId, tileId);
        if (!check.ok) return { ok: false, message: check.reason };
        const player = this.state.getPlayer(playerId);
        const tile = this.state.getTile(tileId);
        player.cash -= check.cost;
        this.state.ownership[tileId].mortgaged = false;
        this.sound.playRentOrTaxPaid?.() || this.sound.playCoin();
        this.ui.spawnCashPopup?.(player.id, -check.cost, 'Unmort');
        this.ui.addFeedMessage(player.name, player.textClass, '🔓', `Unmortgaged ${tile.name} for $${check.cost} (incl. 10% interest).`);
        return { ok: true, cost: check.cost };
    }

    /**
     * Automatically sells buildings evenly & mortgages properties for an AI player trying to cover debt.
     */
    autoLiquidateForAI(player, targetCash = 0) {
        let safety = 0;
        while (player.cash < targetCash && safety < 100) {
            safety++;
            // 1. Sell buildings evenly from lowest-priority/highest-level properties
            const sellable = this.state.getPlayerOwnedTiles(player.id)
                .filter(t => this.state.canSellBuildingOnTile(player.id, t.id).ok)
                .sort((a, b) => (this.state.ownership[b.id].houses - this.state.ownership[a.id].houses) || (a.houseCost - b.houseCost));

            if (sellable.length > 0) {
                this.sellBuildingOnTile(player.id, sellable[0].id);
                continue;
            }

            // 2. Mortgage non-monopoly properties first, then others
            const mortgageable = this.state.getPlayerOwnedTiles(player.id)
                .filter(t => this.canMortgageTile(player.id, t.id).ok)
                .sort((a, b) => {
                    const aMono = this.state.hasFullColorSet(player.id, a.color) ? 1 : 0;
                    const bMono = this.state.hasFullColorSet(player.id, b.color) ? 1 : 0;
                    return aMono - bMono || a.mortgage - b.mortgage;
                });

            if (mortgageable.length > 0) {
                this.mortgageTile(player.id, mortgageable[0].id);
                continue;
            }
            break;
        }
    }
}
