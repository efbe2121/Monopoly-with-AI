import { inferCardMetadata } from '../ui/AssetPlaceholders.js';

/**
 * Runs the Monopoly turn lifecycle for both the 40-tile Classic Board
 * and the 86-tile World Edition double-ring board:
 * Turn-order roll-off & celebration, first-turn confirmation, World passive dividends,
 * Doubles & 3-doubles speeding, Jail rules, step movement + GO ($200/$400) & Pay Day ($200),
 * Chance/Chest JSON draws, Property buy vs Live Auction, Debt resolution,
 * and Bankruptcy transfer.
 */
export class TurnEngine {
    constructor(gameState, cardDb, buildEngine, tradeEngine, agentMaster, boardTalk, sound, uiCallbacks) {
        this.state = gameState;
        this.cardDb = cardDb;
        this.buildEngine = buildEngine;
        this.tradeEngine = tradeEngine;
        this.agentMaster = agentMaster;
        this.boardTalk = boardTalk;
        this.sound = sound;
        this.ui = uiCallbacks;
        this._auctionResolver = null;
        this._debtResolver = null;
        this._nextTurnResolver = null;
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    canPlayerBuyTile(player, tile) {
        if (!player || !tile || !tile.isOwnable()) return false;
        if (this.state.ownership[tile.id]) return false;
        return player.cash >= tile.price;
    }

    canCurrentHumanBuyLandedTile() {
        const player = this.state.getCurrentPlayer();
        if (!player || player.isAI) return false;
        return this.canPlayerBuyTile(player, this.state.getTile(player.pos));
    }

    async rollDiceForHuman() {
        const player = this.state.getCurrentPlayer();
        if (!this.state.settingsLocked || this.state.turnPhase !== 'PRE_ROLL' || player.isAI) return;
        await this.executeRollAndMove(player);
    }

    payBail(player) {
        if (!player.inJail) return false;
        if (player.cash < 50) {
            if (!player.isAI) this.ui.showToast('Not enough cash ($50) to pay bail!');
            return false;
        }
        player.cash -= 50;
        player.inJail = false;
        player.jailTurns = 0;
        if (this.state.settings.freeParkingPotRule) this.state.freeParkingPot += 50;
        this.sound.playRentOrTaxPaid?.() || this.sound.playCoin();
        this.ui.spawnCashPopup?.(player.id, -50, 'Bail');
        this.ui.addFeedMessage(player.name, player.textClass, player.avatar, 'Paid $50 bail and left Jail.');
        this.ui.renderAll();
        return true;
    }

    useJailFreeCard(player) {
        if (!player.inJail || player.getOutOfJailCards <= 0) return false;
        player.getOutOfJailCards -= 1;
        player.inJail = false;
        player.jailTurns = 0;
        this.sound.playCoin();
        this.ui.addFeedMessage(player.name, player.textClass, '🎫', `${player.name} used a Get Out of Jail Free card!`);
        this.ui.renderAll();
        return true;
    }

    async sendToJail(player, reason = 'Sent directly to Jail!', stampText = 'GO TO JAIL') {
        if (this.sound.playPoliceSirenAndSlam) this.sound.playPoliceSirenAndSlam();
        else this.sound.playAlert();
        player.pos = this.state.getJailTileId(); // 10 on Classic, 12 on World Edition
        player.inJail = true;
        player.jailTurns = 0;
        this.state.doublesCount = 0;
        this.state.extraRollPending = false;
        this.state.recordJailVisit?.(player.id);
        this.ui.addFeedMessage(player.name, player.textClass, '🚓', reason);
        this.ui.renderAll();
        if (this.ui.showJailCutscene) {
            await this.ui.showJailCutscene(player, reason, stampText);
        }
    }

    /**
     * World Edition Passive Income:
     * Every 2 turns taken by a player, pay $5 per UNMORTGAGED property owned (no cap; houses do not increase it).
     * Runs once at the start of a player's turn (not on bonus doubles rolls).
     */
    processStartOfTurnPassiveIncome(player) {
        if (!player || player.bankrupt) return;
        const cfg = this.state.boardConfig || {};
        const amount = Number(cfg.passiveIncomeAmount) || 0;
        const interval = Number(cfg.passiveIncomeInterval) || 0;
        if (amount <= 0 || interval <= 0) return;

        player.passiveTurnCount = (player.passiveTurnCount || 0) + 1;
        if (player.passiveTurnCount % interval !== 0) return;

        const unmortgagedCount = this.state.getUnmortgagedOwnedCount(player.id);
        if (unmortgagedCount <= 0) return;

        const payout = unmortgagedCount * amount;
        player.cash += payout;
        this.state.recordDividendEarned?.(player.id, payout);
        this.sound.playPayDay?.() || this.sound.playCoin();
        this.ui.spawnCashPopup?.(player.id, payout, 'Dividend');
        this.ui.addFeedMessage(
            player.name,
            player.textClass,
            '💰',
            `Passive Dividend: +$${payout} (${unmortgagedCount} unmortgaged ${unmortgagedCount === 1 ? 'deed' : 'deeds'} × $${amount}).`
        );
    }

    /**
     * Checks whether advancing forward from startPos to targetId crosses or lands on checkpointId.
     */
    didForwardJumpHit(startPos, targetId, checkpointId) {
        if (checkpointId === null || checkpointId === undefined) return false;
        const len = this.state.tiles.length;
        const dist = (targetId - startPos + len) % len;
        if (dist === 0) return false;
        const distToCheckpoint = (checkpointId - startPos + len) % len;
        return distToCheckpoint > 0 && distToCheckpoint <= dist;
    }

    /**
     * Rolls two fair 6-sided dice and returns individual faces, sum, and doubles flag.
     */
    rollTwoDice() {
        const d1 = Math.floor(Math.random() * 6) + 1;
        const d2 = Math.floor(Math.random() * 6) + 1;
        return { d1, d2, total: d1 + d2, isDoubles: d1 === d2 };
    }

    /**
     * Opening roll-off with 2 dice to decide who goes 1st, 2nd, 3rd, and 4th.
     * Any tied players automatically re-roll until every rank is uniquely decided.
     * After locking order, plays the winner celebration, swings doors open to the Main Board,
     * and pauses at AWAITING_FIRST_TURN for player confirmation.
     */
    async runTurnOrderRollOff() {
        const stateSnapshot = this.state;
        const players = [...this.state.players];
        if (players.length === 0) return;

        this.state.turnPhase = 'TURN_ORDER_ROLL';
        this.state.turnOrderRollState = {
            headline: 'Rolling 2 dice to decide starting turn order...',
            activePlayerId: null,
            celebrating: false,
            winnerId: null,
            entries: players.map(p => ({
                playerId: p.id,
                d1: null,
                d2: null,
                total: null,
                status: 'waiting', // waiting | rolling | rolled | tied | done
                rank: null
            }))
        };
        this.ui.addFeedMessage('Turn Order', 'text-amber-300', '🎲', 'Opening dice roll-off started! Highest 2-dice total goes first (ties re-roll).');
        this.ui.renderAll();
        this.ui.renderRollOffScreen?.();

        const getEntry = (id) => stateSnapshot.turnOrderRollState?.entries.find(e => e.playerId === id);
        const latestScores = new Map();
        let toRoll = [...players];
        let isReroll = false;

        while (toRoll.length > 0) {
            if (this.state !== stateSnapshot) return;

            for (const p of toRoll) {
                if (this.state !== stateSnapshot) return;
                const entry = getEntry(p.id);
                if (entry) {
                    entry.status = 'rolling';
                    entry.d1 = null;
                    entry.d2 = null;
                    entry.total = null;
                }
                stateSnapshot.turnOrderRollState.activePlayerId = p.id;
                stateSnapshot.turnOrderRollState.headline = isReroll
                    ? `⚡ Tie-breaker: ${p.name} is re-rolling...`
                    : `${p.avatar} ${p.name} is rolling 2 dice...`;
                this.sound.playDice();
                this.ui.renderRollOffScreen?.();
                this.ui.renderBoardCenter?.();

                await this.sleep(450);
                if (this.state !== stateSnapshot) return;

                const { d1, d2, total } = this.rollTwoDice();
                stateSnapshot.dice = [d1, d2];
                latestScores.set(p.id, total);
                if (entry) {
                    entry.d1 = d1;
                    entry.d2 = d2;
                    entry.total = total;
                    entry.status = 'rolled';
                }
                stateSnapshot.turnOrderRollState.activePlayerId = null;
                this.sound.playTone(480 + total * 22, 0.08, 'sine', 0.045);
                this.ui.addFeedMessage(
                    p.name,
                    p.textClass,
                    '🎲',
                    `${isReroll ? '[Tie-breaker] ' : ''}Rolled ${d1} + ${d2} = ${total}.`
                );
                this.ui.renderRollOffScreen?.();
                this.ui.renderBoardCenter?.();

                await this.sleep(360);
            }

            // Group ALL players globally by their latest dice total so re-rolls can beat or tie higher rolls
            const globalBuckets = new Map();
            for (const p of players) {
                const score = latestScores.get(p.id);
                if (!globalBuckets.has(score)) globalBuckets.set(score, []);
                globalBuckets.get(score).push(p);
            }

            const tiedBuckets = Array.from(globalBuckets.entries())
                .filter(([, bucket]) => bucket.length > 1)
                .sort((a, b) => b[0] - a[0]);

            if (tiedBuckets.length === 0) break;

            toRoll = [];
            const tieAnnouncements = [];
            for (const [score, bucket] of tiedBuckets) {
                for (const tiedPlayer of bucket) {
                    const entry = getEntry(tiedPlayer.id);
                    if (entry) entry.status = 'tied';
                    toRoll.push(tiedPlayer);
                }
                tieAnnouncements.push(`${bucket.map(tp => tp.name).join(' & ')} (${score})`);
            }

            const tieText = tieAnnouncements.join(', ');
            stateSnapshot.turnOrderRollState.headline = `⚡ Tie at ${tieText}! Re-rolling...`;
            this.sound.playAlert();
            this.ui.addFeedMessage('Tie Detected!', 'text-amber-300', '⚡', `${tieText} tied — re-rolling to break the tie!`);
            this.ui.renderRollOffScreen?.();
            this.ui.renderBoardCenter?.();
            await this.sleep(720);
            isReroll = true;
        }

        if (this.state !== stateSnapshot) return;
        const orderedPlayers = [...players].sort((a, b) => (latestScores.get(b.id) || 0) - (latestScores.get(a.id) || 0));

        orderedPlayers.forEach((p, idx) => {
            const entry = getEntry(p.id);
            if (entry) {
                entry.rank = idx + 1;
                entry.status = 'done';
            }
        });
        stateSnapshot.turnOrderRollState.headline = `🏆 Order Locked! ${orderedPlayers[0].avatar} ${orderedPlayers[0].name} goes first!`;
        stateSnapshot.turnOrderRollState.winnerId = orderedPlayers[0].id;
        this.state.players = orderedPlayers;
        this.state.currentPlayerIndex = 0;

        const summary = orderedPlayers.map((p, i) => `#${i + 1} ${p.name}`).join(' → ');
        this.sound.playCoin();
        this.ui.addFeedMessage('Turn Order Set', 'text-emerald-400', '🏆', summary);
        this.ui.renderRollOffScreen?.();
        this.ui.renderAll();

        // Pause briefly, then trigger winner celebration & confetti
        await this.sleep(650);
        if (this.state !== stateSnapshot) return;

        stateSnapshot.turnOrderRollState.celebrating = true;
        this.ui.renderRollOffScreen?.();
        this.ui.triggerRollOffCelebration?.(orderedPlayers[0]);
        this.sound.playTone(660, 0.12, 'triangle', 0.06);
        await this.sleep(160);
        this.sound.playTone(880, 0.18, 'triangle', 0.07);

        await this.sleep(2100);
        if (this.state !== stateSnapshot) return;

        // Transition to Main Board (with Door Opening animation if available)
        this.state.turnOrderRollState = null;
        this.state.turnPhase = 'AWAITING_FIRST_TURN';
        if (this.ui.transitionToBoardWithDoors) {
            await this.ui.transitionToBoardWithDoors();
        } else {
            this.ui.renderAll();
        }
    }

    /**
     * Called when the player confirms "Start 1st Turn" on the Main Board after Roll-Off celebration.
     */
    async confirmFirstTurn() {
        if (this.state.turnPhase !== 'AWAITING_FIRST_TURN') return;
        const firstPlayer = this.state.getCurrentPlayer();
        if (!firstPlayer) return;

        this.state.turnPhase = 'PRE_ROLL';
        this.state.recordRoundTelemetry?.();
        this.processStartOfTurnPassiveIncome(firstPlayer);
        this.ui.addFeedMessage('Match Live', 'text-emerald-400', '🎬', `${firstPlayer.avatar} ${firstPlayer.name} begins Turn 1!`);
        this.ui.renderAll();

        if (firstPlayer.isAI) {
            await this.runAiAgentTurn(firstPlayer);
        }
    }

    async executeRollAndMove(player) {
        this.state.turnPhase = 'MOVING';
        this.ui.renderBoardCenter();
        this.sound.playDice();

        const diceEls = document.querySelectorAll('.die-box');
        diceEls.forEach(el => el.classList.add('dice-rolling'));
        await this.sleep(420);

        const { d1, d2, total, isDoubles } = this.rollTwoDice();
        this.state.dice = [d1, d2];

        diceEls.forEach(el => el.classList.remove('dice-rolling'));
        this.ui.renderBoardCenter();

        // Handle Jail logic
        if (player.inJail) {
            if (isDoubles) {
                player.inJail = false;
                player.jailTurns = 0;
                this.state.doublesCount = 0;
                this.state.extraRollPending = false; // Official rule: rolling doubles to exit Jail does NOT give another roll
                this.ui.addFeedMessage(player.name, player.textClass, player.avatar, `Rolled doubles (${d1}+${d2}) to break out of Jail!`);
            } else {
                player.jailTurns += 1;
                if (player.jailTurns >= 3) {
                    this.ui.addFeedMessage(player.name, player.textClass, player.avatar, `Failed 3rd Jail roll (${d1}+${d2}) — must pay $50 fine and move ${total}.`);
                    player.inJail = false;
                    player.jailTurns = 0;
                    this.sound.playRentOrTaxPaid?.();
                    await this.chargePlayer(player, 50, null, 'Mandatory $50 Jail fine', 'Bail');
                    if (player.bankrupt || this.state.turnPhase === 'GAME_OVER') return;
                } else {
                    this.ui.addFeedMessage(player.name, player.textClass, player.avatar, `Rolled ${d1}+${d2} — remains in Jail (Attempt ${player.jailTurns}/3).`);
                    this.state.extraRollPending = false;
                    this.state.turnPhase = 'LANDED';
                    this.ui.renderAll();
                    return;
                }
            }
        } else {
            // Normal board roll: check 3 consecutive doubles
            if (isDoubles) {
                this.state.doublesCount += 1;
                if (this.state.doublesCount >= 3) {
                    this.ui.addFeedMessage(player.name, player.textClass, player.avatar, `Rolled ${d1}+${d2} — 3 consecutive doubles! Speeding straight to Jail!`);
                    await this.sendToJail(player, 'Caught speeding (3 doubles in a row) — Go directly to Jail!', 'CAUGHT SPEEDING — 3 DOUBLES');
                    this.state.turnPhase = 'LANDED';
                    this.ui.renderAll();
                    return;
                }
                this.state.extraRollPending = true;
            } else {
                this.state.doublesCount = 0;
                this.state.extraRollPending = false;
            }
        }

        this.ui.addFeedMessage(player.name, player.textClass, player.avatar, `Rolled ${d1} + ${d2} = ${total}${isDoubles && !player.inJail && this.state.extraRollPending ? ' (Doubles — Roll Again!)' : ''}.`);

        await this.movePlayerSteps(player, total);
        await this.resolveTileLanding(player);
    }

    async movePlayerSteps(player, steps) {
        const len = this.state.tiles.length;
        const goSalary = this.state.getGoSalary();
        const payDayTileId = this.state.getPayDayTileId();
        const payDaySalary = this.state.getPayDaySalary();
        const hopMs = this.state.isWorldMode() ? 65 : 85;
        const direction = steps >= 0 ? 1 : -1;
        const count = Math.abs(steps);

        for (let i = 0; i < count; i++) {
            player.pos = (player.pos + direction + len) % len;
            let passedReward = null;
            if (direction > 0 && player.pos === 0) {
                player.cash += goSalary;
                this.sound.playGoSalary?.() || this.sound.playCoin();
                passedReward = { amount: goSalary, label: 'GO' };
                this.ui.addFeedMessage(player.name, player.textClass, '💵', `${player.name} passed GO and collected $${goSalary}!`);
            } else if (direction > 0 && payDayTileId !== null && payDaySalary > 0 && player.pos === payDayTileId) {
                player.cash += payDaySalary;
                this.sound.playPayDay?.() || this.sound.playCoin();
                passedReward = { amount: payDaySalary, label: 'Pay Day' };
                this.ui.addFeedMessage(player.name, player.textClass, '💵', `${player.name} passed Pay Day and collected $${payDaySalary}!`);
            }
            this.sound.playTone(400 + i * 18, 0.04, 'sine', 0.03);
            this.ui.renderBoard();
            this.ui.renderPlayersRoster();
            if (passedReward) {
                this.ui.spawnCashPopup?.(player.id, passedReward.amount, passedReward.label);
            }
            await this.sleep(hopMs);
        }
    }

    async resolveTileLanding(player, overrideRentMult = null) {
        const tile = this.state.getTile(player.pos);
        this.ui.selectTile(tile.id);

        if (tile.type === 'go') {
            this.ui.addFeedMessage(player.name, player.textClass, '🏁', `Landed on GO (+$${this.state.getGoSalary()})!`);
        } else if (tile.type === 'payday') {
            const payDaySalary = this.state.getPayDaySalary();
            this.ui.addFeedMessage(player.name, player.textClass, '💵', `Landed on Pay Day (+$${payDaySalary})!`);
        } else if (tile.type === 'jail') {
            this.ui.addFeedMessage(player.name, player.textClass, '⛓️', 'Just Visiting Jail.');
        } else if (tile.type === 'innergate') {
            this.ui.addFeedMessage(player.name, player.textClass, '🌐', `Passed through ${tile.name} on the Inner Ring!`);
        } else if (tile.type === 'transithub') {
            this.ui.addFeedMessage(player.name, player.textClass, '🧭', `Resting safely at ${tile.name}.`);
        } else if (tile.type === 'gotojail') {
            const stampText = (this.state.isWorldMode() || (tile.name || '').toLowerCase().includes('interpol'))
                ? 'INTERPOL DETENTION'
                : 'GO TO JAIL';
            await this.sendToJail(player, `🚨 Landed on ${tile.name} — Sent directly to Jail!`, stampText);
        } else if (tile.type === 'parking') {
            if (this.state.settings.freeParkingPotRule && this.state.freeParkingPot > 0) {
                const pot = this.state.freeParkingPot;
                player.cash += pot;
                this.state.freeParkingPot = 0;
                this.sound.playPayDay?.() || this.sound.playCoin();
                this.ui.spawnCashPopup?.(player.id, pot, 'Pot');
                this.ui.addFeedMessage(player.name, player.textClass, '🅿️', `Claimed the ${tile.name} pot of $${pot}!`);
            } else {
                this.ui.addFeedMessage(player.name, player.textClass, '🅿️', `Resting at ${tile.name}.`);
            }
        } else if (tile.type === 'tax') {
            this.sound.playRentOrTaxPaid?.() || this.sound.playAlert();
            this.ui.addFeedMessage(player.name, player.textClass, '💸', `Assessed $${tile.amount} for ${tile.name}.`);
            if (this.state.settings.freeParkingPotRule) this.state.freeParkingPot += tile.amount;
            await this.chargePlayer(player, tile.amount, null, tile.name, 'Tax');
        } else if (tile.type === 'chance' || tile.type === 'chest') {
            await this.triggerCardDraw(player, tile.type);
        } else if (tile.isOwnable()) {
            const own = this.state.ownership[tile.id];
            if (!own) {
                const icon = tile.isAirport ? '✈️' : tile.type === 'railroad' ? '🚂' : tile.type === 'utility' ? '⚡' : '🏷️';
                this.ui.addFeedMessage(player.name, player.textClass, icon, `Landed on unowned ${tile.name} ($${tile.price}).`);
            } else if (own.ownerId === player.id) {
                this.ui.addFeedMessage(player.name, player.textClass, player.avatar, `Landed on own property (${tile.name}).`);
            } else if (own.mortgaged) {
                this.ui.addFeedMessage(player.name, player.textClass, '🏦', `${tile.name} is mortgaged — $0 rent owed.`);
            } else {
                const owner = this.state.getPlayer(own.ownerId);
                let diceTotal = this.state.dice[0] + this.state.dice[1];
                if (tile.type === 'utility' && overrideRentMult) {
                    const u1 = Math.floor(Math.random() * 6) + 1;
                    const u2 = Math.floor(Math.random() * 6) + 1;
                    diceTotal = u1 + u2;
                    this.ui.addFeedMessage('Utility Roll', 'text-teal-300', '🎲', `${player.name} threw ${u1}+${u2}=${diceTotal} for Chance Utility rent (${overrideRentMult}×)!`);
                }
                const rent = tile.calculateRent(this.state, diceTotal, overrideRentMult);
                if (owner.id === 'human' && player.id !== 'human') {
                    this.sound.playRentCollected?.() || this.sound.playCoin();
                } else {
                    this.sound.playRentOrTaxPaid?.() || this.sound.playAlert();
                }
                this.ui.addFeedMessage(player.name, player.textClass, '💸', `Owes $${rent} rent to ${owner.name} for ${tile.name}.`);
                await this.chargePlayer(player, rent, owner, `Rent on ${tile.name}`, 'Rent', tile.id);
            }
        }

        if (!player.bankrupt && this.state.turnPhase !== 'GAME_OVER') {
            this.state.turnPhase = 'LANDED';
        }
        this.ui.renderAll();
    }

    async triggerCardDraw(player, deckType) {
        const deckMode = this.state.boardConfig?.deckMode || 'classic';
        const card = this.cardDb.drawRandom(deckType, deckMode);
        if (!card) return;

        const goSalary = this.state.getGoSalary();
        const payDayTileId = this.state.getPayDayTileId();
        const payDaySalary = this.state.getPayDaySalary();
        const deckLabel = deckMode === 'world'
            ? (deckType === 'chest' ? 'World Chest' : 'World Chance')
            : (deckType === 'chest' ? 'Community Chest' : 'Chance');
        const icon = deckType === 'chest' ? '📦' : '🎴';
        const meta = inferCardMetadata(card, deckType, deckMode);
        const catTag = meta.category ? ` [${meta.category}]` : '';
        this.ui.addFeedMessage(`${deckLabel}${catTag}`, 'text-amber-300', icon, `${player.name} drew: "${card.text}"`);
        this.sound.playCardFlip?.(meta.category);
        if (this.ui.showCardReveal) {
            await this.ui.showCardReveal(player, deckType, deckMode, card);
        } else {
            await this.sleep(380);
        }

        switch (card.action) {
            case 'cash':
                player.cash += card.amount;
                this.sound.playCoin();
                this.ui.spawnCashPopup?.(player.id, card.amount, 'Card');
                break;

            case 'tax':
                this.sound.playRentOrTaxPaid?.();
                if (this.state.settings.freeParkingPotRule) this.state.freeParkingPot += card.amount;
                await this.chargePlayer(player, card.amount, null, `${deckLabel} Fee`, 'Tax');
                break;

            case 'airport_bonus': {
                const count = this.state.getOwnedTypeCount(player.id, 'railroad');
                const perAirport = card.amountPerAirport || 50;
                const bonus = count * perAirport;
                if (bonus > 0) {
                    player.cash += bonus;
                    this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, bonus, 'Airports');
                    this.ui.addFeedMessage('Airport Royalties', 'text-sky-300', '✈️', `${player.name} owns ${count} airport(s) → Collected $${bonus}!`);
                } else {
                    this.ui.addFeedMessage('Airport Royalties', 'text-slate-400', '✈️', `${player.name} owns 0 airports → $0 collected.`);
                }
                break;
            }

            case 'passive_dividend': {
                const unmortgaged = this.state.getUnmortgagedOwnedCount(player.id);
                const perProp = card.amountPerProperty || 5;
                const payout = unmortgaged * perProp;
                if (payout > 0) {
                    player.cash += payout;
                    this.state.recordDividendEarned?.(player.id, payout);
                    this.sound.playPayDay?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, payout, 'Dividend');
                    this.ui.addFeedMessage('Bonus Dividend', 'text-emerald-300', '💰', `${player.name} collected $${payout} (${unmortgaged} unmortgaged deeds × $${perProp})!`);
                } else {
                    this.ui.addFeedMessage('Bonus Dividend', 'text-slate-400', '💰', `${player.name} has 0 unmortgaged deeds → $0 collected.`);
                }
                break;
            }

            case 'property_tax': {
                const ownedCount = this.state.getPlayerOwnedTiles(player.id).length;
                const perProp = card.amountPerProperty || 15;
                const totalTax = ownedCount * perProp;
                this.ui.addFeedMessage('Asset Tax', 'text-amber-300', '🏛️', `${player.name} owns ${ownedCount} properties → Asset tax bill: $${totalTax}.`);
                if (totalTax > 0) {
                    this.sound.playRentOrTaxPaid?.();
                    if (this.state.settings.freeParkingPotRule) this.state.freeParkingPot += totalTax;
                    await this.chargePlayer(player, totalTax, null, `${deckLabel} Asset Tax`, 'Tax');
                }
                break;
            }

            case 'jail_free':
                player.getOutOfJailCards += 1;
                this.sound.playCoin();
                break;

            case 'jail':
                await this.sendToJail(player, `${player.name} sent straight to Jail by ${deckLabel}!`, 'CARD ARREST');
                break;

            case 'repairs': {
                let houses = 0;
                let hotels = 0;
                for (const tile of this.state.getPlayerOwnedTiles(player.id)) {
                    const lvl = this.state.ownership[tile.id]?.houses || 0;
                    if (lvl === 5) hotels += 1;
                    else houses += lvl;
                }
                const fee = houses * card.perHouse + hotels * card.perHotel;
                this.ui.addFeedMessage('Repairs', 'text-amber-300', '🔧', `${player.name} owns ${houses} houses & ${hotels} hotels → Total repair bill: $${fee}.`);
                if (fee > 0) {
                    this.sound.playRentOrTaxPaid?.();
                    if (this.state.settings.freeParkingPotRule) this.state.freeParkingPot += fee;
                    await this.chargePlayer(player, fee, null, `${deckLabel} Repairs`, 'Repairs');
                }
                break;
            }

            case 'pay_all_players': {
                this.sound.playRentOrTaxPaid?.();
                const others = this.state.getActivePlayers().filter(p => p.id !== player.id);
                for (const other of others) {
                    if (player.bankrupt) break;
                    await this.chargePlayer(player, card.amount, other, `${deckLabel} Table payout`, 'Card');
                }
                break;
            }

            case 'collect_all_players': {
                this.sound.playRentCollected?.();
                const others = this.state.getActivePlayers().filter(p => p.id !== player.id);
                for (const other of others) {
                    await this.chargePlayer(other, card.amount, player, `${deckLabel} Table gift`, 'Card');
                }
                break;
            }

            case 'move_relative': {
                await this.movePlayerSteps(player, card.steps);
                await this.resolveTileLanding(player);
                break;
            }

            case 'goto': {
                const startPos = player.pos;
                const targetId = Math.max(0, Math.min(this.state.tiles.length - 1, Number(card.target) || 0));
                const dist = (targetId - startPos + this.state.tiles.length) % this.state.tiles.length;
                const shouldCollectPayDay = (card.collectPayDay ?? card.collectGo) && payDayTileId !== null && payDaySalary > 0;

                if (card.collectGo && this.didForwardJumpHit(startPos, targetId, 0)) {
                    player.cash += goSalary;
                    this.sound.playGoSalary?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, goSalary, 'GO');
                    this.ui.addFeedMessage(
                        player.name,
                        player.textClass,
                        '💵',
                        targetId === 0 ? `Advanced to GO and collected $${goSalary}!` : `Collected $${goSalary} passing GO!`
                    );
                }
                if (shouldCollectPayDay && this.didForwardJumpHit(startPos, targetId, payDayTileId)) {
                    player.cash += payDaySalary;
                    this.sound.playPayDay?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, payDaySalary, 'Pay Day');
                    this.ui.addFeedMessage(
                        player.name,
                        player.textClass,
                        '💵',
                        targetId === payDayTileId ? `Advanced to Pay Day and collected $${payDaySalary}!` : `Collected $${payDaySalary} passing Pay Day!`
                    );
                }
                if (dist > 0) {
                    player.pos = targetId;
                    this.ui.renderBoard();
                }
                await this.resolveTileLanding(player);
                break;
            }

            case 'nearest_railroad': {
                const startPos = player.pos;
                const rrs = this.state.getRailroadTileIds();
                if (rrs.length === 0) break;
                const nextRr = rrs.find(id => id > startPos) ?? rrs[0];
                if (this.didForwardJumpHit(startPos, nextRr, 0)) {
                    player.cash += goSalary;
                    this.sound.playGoSalary?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, goSalary, 'GO');
                    this.ui.addFeedMessage(player.name, player.textClass, '💵', `Collected $${goSalary} passing GO!`);
                }
                if (payDayTileId !== null && payDaySalary > 0 && this.didForwardJumpHit(startPos, nextRr, payDayTileId)) {
                    player.cash += payDaySalary;
                    this.sound.playPayDay?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, payDaySalary, 'Pay Day');
                    this.ui.addFeedMessage(player.name, player.textClass, '💵', `Collected $${payDaySalary} passing Pay Day!`);
                }
                player.pos = nextRr;
                this.ui.renderBoard();
                await this.resolveTileLanding(player, card.rentMultiplier || 2);
                break;
            }

            case 'nearest_utility': {
                const startPos = player.pos;
                const utils = this.state.getUtilityTileIds();
                if (utils.length === 0) break;
                const nextUtil = utils.find(id => id > startPos) ?? utils[0];
                if (this.didForwardJumpHit(startPos, nextUtil, 0)) {
                    player.cash += goSalary;
                    this.sound.playGoSalary?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, goSalary, 'GO');
                    this.ui.addFeedMessage(player.name, player.textClass, '💵', `Collected $${goSalary} passing GO!`);
                }
                if (payDayTileId !== null && payDaySalary > 0 && this.didForwardJumpHit(startPos, nextUtil, payDayTileId)) {
                    player.cash += payDaySalary;
                    this.sound.playPayDay?.() || this.sound.playCoin();
                    this.ui.spawnCashPopup?.(player.id, payDaySalary, 'Pay Day');
                    this.ui.addFeedMessage(player.name, player.textClass, '💵', `Collected $${payDaySalary} passing Pay Day!`);
                }
                player.pos = nextUtil;
                this.ui.renderBoard();
                await this.resolveTileLanding(player, card.diceMultiplier || 10);
                break;
            }
        }
    }

    /**
     * Charges a player; if cash goes negative, triggers asset liquidation (AI auto / Human interactive modal)
     * before declaring bankruptcy.
     */
    async chargePlayer(player, amount, creditor, reason, popupLabel = '', rentTileId = null) {
        if (player.bankrupt || amount <= 0) return;

        const label = popupLabel || (creditor ? 'Rent' : 'Tax');
        const applyPayment = () => {
            player.cash -= amount;
            this.ui.spawnCashPopup?.(player.id, -amount, label);
            if (creditor && !creditor.bankrupt) {
                creditor.cash += amount;
                this.ui.spawnCashPopup?.(creditor.id, amount, label);
            }
            if (rentTileId !== null && rentTileId !== undefined && creditor) {
                this.state.recordRentPayment?.(player.id, creditor.id, rentTileId, amount);
            }
        };

        if (player.cash >= amount) {
            applyPayment();
            return;
        }

        // Player needs to raise funds
        if (player.isAI) {
            this.buildEngine.autoLiquidateForAI(player, amount);
            if (player.cash >= amount) {
                applyPayment();
                return;
            }
            await this.handleBankruptcy(player, creditor, reason);
        } else {
            // Human interactive debt resolution if they have liquidatable assets
            if (player.getLiquidationPotential(this.state) >= amount) {
                await this.waitForHumanDebtResolution(player, amount, reason);
                if (player.cash >= amount) {
                    applyPayment();
                    return;
                }
            }
            await this.handleBankruptcy(player, creditor, reason);
        }
    }

    waitForHumanDebtResolution(player, amount, reason) {
        return new Promise(resolve => {
            const prevPhase = this.state.turnPhase;
            this.state.pendingDebt = { playerId: player.id, amount, reason };
            this.state.turnPhase = 'DEBT_RESOLUTION';
            this.ui.renderAll();

            this._debtResolver = () => {
                this._debtResolver = null;
                this.state.pendingDebt = null;
                this.state.turnPhase = prevPhase;
                resolve();
            };
        });
    }

    completeHumanDebtResolution() {
        const debt = this.state.pendingDebt;
        const human = this.state.getPlayer('human');
        if (!debt || !this._debtResolver) return;
        if (human.cash < debt.amount) {
            this.ui.showToast(`Raise $${debt.amount - human.cash} more to pay ${debt.reason}, or declare bankruptcy.`);
            return;
        }
        this._debtResolver();
    }

    declareHumanBankruptcyEarly() {
        if (this._debtResolver) this._debtResolver();
    }

    async handleBankruptcy(player, creditor, reason) {
        player.bankrupt = true;
        const remainingCash = Math.max(0, player.cash);
        player.cash = 0;

        // Return any remaining houses/hotels on owned properties to bank
        const ownedTiles = this.state.getPlayerOwnedTiles(player.id);
        for (const tile of ownedTiles) {
            const own = this.state.ownership[tile.id];
            if (own.houses === 5) {
                this.state.bankHotelsAvailable += 1;
            } else if (own.houses > 0) {
                this.state.bankHousesAvailable += own.houses;
            }
            own.houses = 0;
        }

        if (creditor && !creditor.bankrupt) {
            creditor.cash += remainingCash;
            if (remainingCash > 0) this.ui.spawnCashPopup?.(creditor.id, remainingCash, 'Seized');
            creditor.getOutOfJailCards += player.getOutOfJailCards;
            player.getOutOfJailCards = 0;
            let totalMortFees = 0;
            for (const tile of ownedTiles) {
                const own = this.state.ownership[tile.id];
                own.ownerId = creditor.id;
                if (own.mortgaged) {
                    const fee = tile.getMortgageInterestFee();
                    if (creditor.cash >= fee) {
                        creditor.cash -= fee;
                        totalMortFees += fee;
                    }
                }
            }
            if (totalMortFees > 0) this.ui.spawnCashPopup?.(creditor.id, -totalMortFees, 'Mort Fee');
            this.ui.addFeedMessage('BANKRUPTCY', 'text-rose-400', '💀', `${player.name} went bankrupt to ${creditor.name} (${reason})! All assets transferred to ${creditor.name}.`);
        } else {
            player.getOutOfJailCards = 0;
            for (const tile of ownedTiles) {
                delete this.state.ownership[tile.id];
            }
            this.ui.addFeedMessage('BANKRUPTCY', 'text-rose-400', '💀', `${player.name} went bankrupt to the Bank (${reason})! Properties returned to Bank.`);
        }

        this.sound.playBankruptcy?.() || this.sound.playAlert();
        this.state.extraRollPending = false;
        this.checkVictoryCondition();
    }

    checkVictoryCondition() {
        const alive = this.state.getActivePlayers();
        if (alive.length <= 1) {
            this.state.turnPhase = 'GAME_OVER';
            this.state.recordRoundTelemetry?.();
            this.ui.showGameOver(alive[0] || this.state.players[0]);
            return true;
        }
        return false;
    }

    /**
     * Official Monopoly Auction when landed unowned property is declined.
     */
    async runAuction(tile, startingPlayerId) {
        const participants = this.state.getActivePlayers();
        if (participants.length === 0) return;

        this.state.pendingAuction = {
            tileId: tile.id,
            highestBid: 0,
            highestBidderId: null,
            passedIds: new Set(),
            aiAuctionPlans: {},
            activeIndex: participants.findIndex(p => p.id === startingPlayerId)
        };
        if (this.state.pendingAuction.activeIndex < 0) this.state.pendingAuction.activeIndex = 0;

        this.state.turnPhase = 'AUCTION';
        this.ui.addFeedMessage('Auction Started', 'text-amber-300', '🔨', `${tile.name} (Value $${tile.price}) is up for Bank Auction!`);
        this.ui.renderAll();

        while (this.state.pendingAuction) {
            const auc = this.state.pendingAuction;
            const remaining = participants.filter(p => !auc.passedIds.has(p.id));

            if (remaining.length === 0) {
                this.ui.addFeedMessage('Auction Closed', 'text-slate-400', '🔨', `No bids placed for ${tile.name}. Remains unowned.`);
                break;
            }
            if (remaining.length === 1 && auc.highestBidderId === remaining[0].id) {
                const winner = remaining[0];
                winner.cash -= auc.highestBid;
                this.state.ownership[tile.id] = { ownerId: winner.id, houses: 0, mortgaged: false };
                for (const p of participants) {
                    if (p.isAI && p.id !== winner.id && auc.passedIds.has(p.id)) {
                        p.adjustGrudge(winner.id, -1);
                    }
                }
                this.sound.playAuctionGavel?.() || this.sound.playCoin();
                this.ui.spawnCashPopup?.(winner.id, -auc.highestBid, 'Auction');
                this.ui.addFeedMessage('Auction Sold!', 'text-emerald-400', '🔨', `${winner.name} won ${tile.name} at auction for $${auc.highestBid}!`);
                break;
            }

            const bidder = participants[auc.activeIndex % participants.length];
            auc.activeIndex = (auc.activeIndex + 1) % participants.length;

            if (auc.passedIds.has(bidder.id) || auc.highestBidderId === bidder.id) {
                continue;
            }

            const minBid = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
            if (bidder.cash < minBid) {
                auc.passedIds.add(bidder.id);
                this.ui.addFeedMessage(bidder.name, bidder.textClass, '🔨', `Passed on ${tile.name} (insufficient cash).`);
                continue;
            }

            if (bidder.isAI) {
                if (!auc.aiAuctionPlans[bidder.id]) {
                    const heuristicMax = this.computeAiMaxAuctionBid(bidder, tile);
                    const plan = await this.agentMaster.evaluateAuctionValuation(bidder, tile, heuristicMax);
                    auc.aiAuctionPlans[bidder.id] = plan;
                    if (plan.masterThought) {
                        this.ui.addMasterThoughtLog(bidder, plan.masterThought);
                    }
                    if (plan.tableTalk) {
                        this.ui.triggerSpeechBubble(bidder.id, plan.tableTalk);
                    }
                } else {
                    await this.sleep(260);
                }
                const maxWilling = auc.aiAuctionPlans[bidder.id].maxBid;
                if (minBid <= maxWilling) {
                    auc.highestBid = minBid;
                    auc.highestBidderId = bidder.id;
                    this.sound.playAuctionTick?.() || this.sound.playTone(620, 0.06, 'sine', 0.04);
                    this.ui.addFeedMessage(bidder.name, bidder.textClass, '🔨', `Bid $${minBid} for ${tile.name}!`);
                } else {
                    auc.passedIds.add(bidder.id);
                    this.ui.addFeedMessage(bidder.name, bidder.textClass, '🔨', `Passed on ${tile.name} at $${minBid}.`);
                }
                this.ui.renderBoardCenter();
            } else {
                const action = await this.waitForHumanAuctionInput(tile, minBid);
                if (action.type === 'bid' && action.amount >= minBid && bidder.cash >= action.amount) {
                    auc.highestBid = action.amount;
                    auc.highestBidderId = bidder.id;
                    this.sound.playAuctionTick?.() || this.sound.playTone(720, 0.07, 'sine', 0.05);
                    this.ui.addFeedMessage('You', 'text-cyan-400', '🔨', `Bid $${action.amount} for ${tile.name}!`);
                } else {
                    auc.passedIds.add(bidder.id);
                    this.ui.addFeedMessage('You', 'text-cyan-400', '🔨', `Passed on ${tile.name}.`);
                }
                this.ui.renderBoardCenter();
            }
        }

        this.state.pendingAuction = null;
        this.state.turnPhase = 'LANDED';
        this.ui.renderAll();
    }

    computeAiMaxAuctionBid(aiPlayer, tile) {
        const econ = this.state.getEconomyProfile();
        const cfg = this.state.boardConfig || {};
        const effectiveFloor = aiPlayer.getEffectiveReserveFloor(this.state);
        const roleLower = (aiPlayer.role || '').toLowerCase();
        const sp = aiPlayer.simParams || {};
        const housesDisabled = econ.housingScarcity === 'DISABLED' || econ.housingScarcity === 'DEPLETED';

        let valuation = tile.price * (sp.auc_mult ?? 1.0);
        if (housesDisabled && (tile.type === 'railroad' || tile.type === 'utility')) {
            valuation *= 1.35;
        }
        // In World Edition, 11 International Airports pay additive $50 x owned (up to $550)!
        if (tile.type === 'railroad' && cfg.railroadRentMode === 'additive') {
            const ownedAirports = this.state.getOwnedTypeCount(aiPlayer.id, 'railroad');
            if (ownedAirports >= 2) {
                valuation *= 1 + Math.min(0.45, ownedAirports * 0.06);
            }
        }
        if (tile.type === 'utility' && this.state.isWorldMode()) {
            const ownedUtils = this.state.getOwnedTypeCount(aiPlayer.id, 'utility');
            if (ownedUtils >= 2) valuation *= 1.25;
        }

        if (this.state.hasPotentialSet(aiPlayer.id, tile.color)) {
            const completeMult = sp.complete_mult ?? 1.15;
            const metaMult = housesDisabled ? 1.2 : (econ.housingMeta === 'UNLIMITED_SUPPLY' ? 1.55 : 1.35);
            valuation *= Math.max(metaMult, completeMult * 1.15);
        } else if (tile.type === 'property' && tile.color) {
            const group = this.state.getGroupTiles(tile.color);
            const unownedInGroup = group.filter(g => !this.state.ownership[g.id]).length;
            const ownInGroup = group.filter(g => this.state.ownership[g.id]?.ownerId === aiPlayer.id).length;
            if (ownInGroup > 0 && unownedInGroup + ownInGroup === group.length) {
                valuation *= 1 + (sp.auc_fav ?? 0.2) * (aiPlayer.colorBias ?? 0.5);
            }
        }

        // Board-agnostic adaptation to starting Bank House/Hotel supply meta
        if (tile.type === 'property') {
            if (econ.housingMeta === 'UNLIMITED_SUPPLY' && tile.price >= 240) {
                valuation *= 1.2;
            } else if (econ.housingMeta === 'TIGHT_SCARCITY' && tile.price <= 200) {
                valuation *= 1.2;
            }
        }

        if (econ.housingScarcity === 'CRITICAL') {
            valuation *= 1.1;
        }

        // Denial value if another player is 1 away from monopoly
        const leaderThreat = econ.boardLeaderId && econ.boardLeaderId !== aiPlayer.id
            && this.state.hasPotentialSet(econ.boardLeaderId, tile.color);
        const blocksRival = this.state.getActivePlayers().some(
            p => p.id !== aiPlayer.id && this.state.hasPotentialSet(p.id, tile.color)
        );
        const denyFactor = sp.deny ?? 0.85;
        if (leaderThreat && (sp.kingmaker || roleLower.includes('kingmaker') || roleLower.includes('leader breaker'))) {
            valuation *= Math.max(1.25, 1 + denyFactor * 0.35);
        } else if (blocksRival) {
            valuation *= 1 + denyFactor * 0.2;
        }

        if (sp.contrarian || roleLower.includes('contrarian')) valuation *= 1.12;
        if (sp.vulture && aiPlayer.cash > econ.averageBoardRent * 3) valuation *= 0.95;

        if (sp.noise && sp.noise > 0) {
            const jitter = 1 + (Math.random() * 2 - 1) * Math.min(0.25, sp.noise * 0.5);
            valuation *= jitter;
        }

        const favFloorMult = sp.fav_floor_mult ?? 0.5;
        const maxSafeCash = Math.max(0, aiPlayer.cash - effectiveFloor * favFloorMult);
        return Math.min(Math.floor(valuation), Math.floor(maxSafeCash));
    }

    waitForHumanAuctionInput(tile, minBid) {
        return new Promise(resolve => {
            this.state.pendingAuction.awaitingHumanMinBid = minBid;
            this.ui.renderBoardCenter();
            this._auctionResolver = (result) => {
                this._auctionResolver = null;
                if (this.state.pendingAuction) this.state.pendingAuction.awaitingHumanMinBid = null;
                resolve(result);
            };
        });
    }

    submitHumanAuctionBid(amount) {
        if (this._auctionResolver) {
            this._auctionResolver({ type: 'bid', amount: Math.floor(Number(amount) || 0) });
        }
    }

    submitHumanAuctionPass() {
        if (this._auctionResolver) {
            this._auctionResolver({ type: 'pass' });
        }
    }

    // Human Controls on LANDED phase
    humanBuyLandedTile() {
        const player = this.state.getCurrentPlayer();
        const tile = this.state.getTile(player.pos);
        if (player.isAI || this.state.turnPhase !== 'LANDED' || !this.canPlayerBuyTile(player, tile)) return;

        player.cash -= tile.price;
        this.state.ownership[tile.id] = { ownerId: player.id, houses: 0, mortgaged: false };
        this.sound.playCoin();
        this.ui.spawnCashPopup?.(player.id, -tile.price, 'Buy');
        this.ui.addFeedMessage(player.name, player.textClass, '🏷️', `Purchased ${tile.name} for $${tile.price}!`);
        this.ui.renderAll();
    }

    async humanDeclineAndAuction() {
        const player = this.state.getCurrentPlayer();
        const tile = this.state.getTile(player.pos);
        if (player.isAI || this.state.turnPhase !== 'LANDED' || !tile.isOwnable() || this.state.ownership[tile.id]) return;
        await this.runAuction(tile, player.id);
    }

    async humanEndTurn() {
        const player = this.state.getCurrentPlayer();
        if (player.isAI || this.state.turnPhase !== 'LANDED') return;

        // Official rule: if human passed on buying an unowned property, it goes to Auction before ending turn!
        const tile = this.state.getTile(player.pos);
        if (tile.isOwnable() && !this.state.ownership[tile.id] && !player.inJail) {
            await this.runAuction(tile, player.id);
        }

        if (this.state.extraRollPending && !player.inJail && !player.bankrupt) {
            this.state.extraRollPending = false;
            this.state.turnPhase = 'PRE_ROLL';
            this.ui.addFeedMessage(player.name, player.textClass, '🎲', `${player.name} rolled doubles and rolls again!`);
            this.ui.renderAll();
            return;
        }

        await this.advanceToNextPlayer();
    }

    getNextActivePlayer() {
        const len = this.state.players.length;
        if (len === 0) return null;
        let nextIdx = (this.state.currentPlayerIndex + 1) % len;
        let checked = 0;
        while (this.state.players[nextIdx]?.bankrupt && checked < len) {
            nextIdx = (nextIdx + 1) % len;
            checked += 1;
        }
        return this.state.players[nextIdx] || null;
    }

    /**
     * Pauses after an AI agent's turn so the player can review all events/logs
     * before clicking Next Turn to advance.
     */
    async waitForNextTurnConfirmation(finishedAiPlayer) {
        if (this.state.turnPhase === 'GAME_OVER' || this.checkVictoryCondition()) return false;
        const stateSnapshot = this.state;
        const nextPlayer = this.getNextActivePlayer();
        this.state.pendingNextTurn = {
            finishedPlayerId: finishedAiPlayer?.id || null,
            nextPlayerId: nextPlayer?.id || null
        };
        this.state.turnPhase = 'AWAITING_NEXT_TURN';
        this.ui.renderAll();

        return new Promise(resolve => {
            this._nextTurnResolver = () => {
                this._nextTurnResolver = null;
                if (this.state === stateSnapshot) {
                    stateSnapshot.pendingNextTurn = null;
                }
                resolve(this.state === stateSnapshot);
            };
        });
    }

    confirmNextTurn() {
        if (this._nextTurnResolver) {
            this._nextTurnResolver();
        } else if (this.state.turnPhase === 'AWAITING_NEXT_TURN') {
            this.advanceToNextPlayer();
        }
    }

    async advanceToNextPlayer() {
        if (this.checkVictoryCondition()) return;

        let nextIdx = (this.state.currentPlayerIndex + 1) % this.state.players.length;
        while (this.state.players[nextIdx].bankrupt) {
            nextIdx = (nextIdx + 1) % this.state.players.length;
        }
        if (nextIdx <= this.state.currentPlayerIndex) {
            this.state.round += 1;
            this.state.recordRoundTelemetry?.();
        }

        this.state.currentPlayerIndex = nextIdx;
        this.state.doublesCount = 0;
        this.state.extraRollPending = false;
        this.state.pendingNextTurn = null;
        this.state.turnPhase = 'PRE_ROLL';

        const nextPlayer = this.state.getCurrentPlayer();
        this.processStartOfTurnPassiveIncome(nextPlayer);
        this.ui.renderAll();

        if (nextPlayer.isAI) {
            await this.runAiAgentTurn(nextPlayer);
        }
    }

    async runAiAgentTurn(aiPlayer) {
        if (aiPlayer.bankrupt || this.state.turnPhase === 'GAME_OVER') return;

        do {
            if (this.state.turnPhase === 'GAME_OVER' || this.checkVictoryCondition()) return;
            if (aiPlayer.bankrupt) break;
            this.state.turnPhase = 'AI_THINKING';
            this.ui.renderBoardCenter();

            // Role-aware & economy-aware Jail strategy before rolling
            if (aiPlayer.inJail) {
                const econ = this.state.getEconomyProfile();
                const effectiveFloor = aiPlayer.getEffectiveReserveFloor(this.state);
                const roleLower = (aiPlayer.role || '').toLowerCase();
                const boardDangerous = econ.developedLots >= 4 || econ.averageBoardRent >= aiPlayer.cash * 0.15;
                const wantsToStay = (aiPlayer.simParams?.jail === 'strategic' || roleLower.includes('jail'))
                    && boardDangerous && econ.developedLots >= 2;

                if (!wantsToStay && !boardDangerous) {
                    if (aiPlayer.getOutOfJailCards > 0) {
                        this.useJailFreeCard(aiPlayer);
                        await this.sleep(300);
                    } else if (aiPlayer.cash - 50 >= effectiveFloor) {
                        this.payBail(aiPlayer);
                        await this.sleep(300);
                    }
                } else if (wantsToStay) {
                    this.ui.addFeedMessage(aiPlayer.name, aiPlayer.textClass, '⛓️', `${aiPlayer.name} strategically stays in Jail to dodge high board rents.`);
                }
            }

            await this.executeRollAndMove(aiPlayer);
            if (this.state.turnPhase === 'GAME_OVER' || this.checkVictoryCondition()) return;
            if (aiPlayer.bankrupt) break;

            this.state.turnPhase = 'AI_THINKING';
            this.ui.renderBoardCenter();

            const decision = await this.agentMaster.decideAiTurn(aiPlayer);
            this.ui.addMasterThoughtLog(aiPlayer, decision.masterThought);

            if (Array.isArray(decision.mortgageTileIds)) {
                for (const mId of decision.mortgageTileIds) {
                    this.buildEngine.mortgageTile(aiPlayer.id, Number(mId));
                }
            }

            const landedTile = this.state.getTile(aiPlayer.pos);
            if (landedTile.isOwnable() && !this.state.ownership[landedTile.id] && !aiPlayer.inJail) {
                if (decision.buy && this.canPlayerBuyTile(aiPlayer, landedTile)) {
                    aiPlayer.cash -= landedTile.price;
                    this.state.ownership[landedTile.id] = { ownerId: aiPlayer.id, houses: 0, mortgaged: false };
                    this.sound.playCoin();
                    this.ui.spawnCashPopup?.(aiPlayer.id, -landedTile.price, 'Buy');
                    this.ui.addFeedMessage(aiPlayer.name, aiPlayer.textClass, '🏷️', `Bought ${landedTile.name} for $${landedTile.price}!`);
                } else {
                    await this.runAuction(landedTile, aiPlayer.id);
                    if (this.state.turnPhase === 'GAME_OVER' || this.checkVictoryCondition()) return;
                    if (aiPlayer.bankrupt) break;
                }
            }

            // Build houses/hotels if valid and affordable
            if (decision.buildTileId !== null && decision.buildTileId !== undefined) {
                this.buildEngine.buildOnTile(aiPlayer.id, Number(decision.buildTileId));
            }

            // Unmortgage requested tiles or when cash exceeds scaled reserve floor
            const effectiveFloor = aiPlayer.getEffectiveReserveFloor(this.state);
            const econ = this.state.getEconomyProfile();
            if (Array.isArray(decision.unmortgageTileIds)) {
                for (const uId of decision.unmortgageTileIds) {
                    const t = this.state.getTile(Number(uId));
                    if (t && aiPlayer.cash - t.getUnmortgageCost() >= effectiveFloor * 0.7) {
                        this.buildEngine.unmortgageTile(aiPlayer.id, t.id);
                    }
                }
            }
            for (const tile of this.state.getPlayerOwnedTiles(aiPlayer.id)) {
                const own = this.state.ownership[tile.id];
                if (own.mortgaged && aiPlayer.cash - tile.getUnmortgageCost() >= effectiveFloor + Math.round(100 * econ.cashScale)) {
                    this.buildEngine.unmortgageTile(aiPlayer.id, tile.id);
                    break;
                }
            }

            aiPlayer.recordTurnSnapshot(this.state);

            // Table talk (+ up to 5-chat AI-to-AI banter when an AI names a rival)
            if (decision.tableTalk) {
                this.ui.addFeedMessage(`${aiPlayer.name} (${aiPlayer.role})`, aiPlayer.textClass, aiPlayer.avatar, `"${decision.tableTalk}"`);
                this.boardTalk.appendMessage({
                    senderId: aiPlayer.id,
                    senderName: aiPlayer.name,
                    avatar: aiPlayer.avatar,
                    colorClass: aiPlayer.textClass,
                    target: 'all',
                    text: decision.tableTalk
                });
                this.ui.triggerSpeechBubble(aiPlayer.id, decision.tableTalk);
                this.ui.renderAll();
                await this.boardTalk.runAiBanterChain(aiPlayer, decision.tableTalk, 5, 1100);
                if (this.state.turnPhase === 'GAME_OVER' || this.checkVictoryCondition()) return;
            } else {
                this.ui.renderAll();
            }
            await this.sleep(350);

            // Propose trade if valid
            if (decision.proposeTrade && decision.tradeOffer) {
                const status = await this.tradeEngine.handleAiProposedTrade(aiPlayer, decision.tradeOffer);
                if (status === 'AWAITING_HUMAN') {
                    return; // Pauses until human accepts or declines incoming offer
                }
                await this.sleep(350);
            }

            if (this.state.extraRollPending && !aiPlayer.inJail && !aiPlayer.bankrupt) {
                this.state.extraRollPending = false;
                this.ui.addFeedMessage(aiPlayer.name, aiPlayer.textClass, '🎲', `${aiPlayer.name} rolled doubles — taking bonus roll!`);
                await this.sleep(350);
                continue;
            }
            break;
        } while (true);

        if (this.state.turnPhase === 'GAME_OVER' || this.checkVictoryCondition()) return;
        const shouldContinue = await this.waitForNextTurnConfirmation(aiPlayer);
        if (!shouldContinue) return;
        await this.advanceToNextPlayer();
    }

    async respondToIncomingHumanTrade(accepted) {
        const trade = this.state.pendingTrade;
        if (!trade || trade.type !== 'INCOMING_HUMAN_TRADE') return;

        const fromAi = this.state.getPlayer(trade.fromPlayerId);
        const human = this.state.getPlayer('human');

        if (accepted) {
            if (human.cash < trade.requestCash) {
                this.ui.showToast('You no longer have enough cash for this trade!');
                return;
            }
            this.tradeEngine.executeTradeTransfer(fromAi, human, trade);
            this.sound.playTradeAccepted?.() || this.sound.playCoin();
            this.ui.addFeedMessage('You', 'text-cyan-400', '🤝', `Accepted ${fromAi.name}'s trade offer!`);
        } else {
            this.ui.addFeedMessage('You', 'text-cyan-400', '✋', `Declined ${fromAi.name}'s trade offer.`);
        }

        this.state.pendingTrade = null;
        this.ui.renderAll();

        if (this.state.extraRollPending && !fromAi.inJail && !fromAi.bankrupt) {
            await this.runAiAgentTurn(fromAi);
        } else {
            const shouldContinue = await this.waitForNextTurnConfirmation(fromAi);
            if (!shouldContinue) return;
            await this.advanceToNextPlayer();
        }
    }
}