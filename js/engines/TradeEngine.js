/**
 * Manages Monopoly trades with mandatory table-wide announcement, parallel AI
 * commentary/influence, human influence on AI-to-AI trades, strict strategic
 * valuation, and mortgaged-property transfer fees.
 */
export class TradeEngine {
    constructor(gameState, agentMaster, boardTalk, sound, uiCallbacks) {
        this.state = gameState;
        this.agentMaster = agentMaster;
        this.boardTalk = boardTalk;
        this.sound = sound;
        this.ui = uiCallbacks;
        this._humanInfluenceResolver = null;
    }

    describeTradeSide(propertyIds = [], cash = 0, jailCards = 0) {
        const parts = [];
        if (propertyIds.length > 0) {
            parts.push(propertyIds.map(id => {
                const t = this.state.getTile(id);
                const mort = this.state.ownership[id]?.mortgaged ? ' [MORTGAGED]' : '';
                return `${t.name}${mort}`;
            }).join(', '));
        }
        if (cash > 0) parts.push(`$${cash}`);
        if (jailCards > 0) parts.push(`${jailCards}× Get Out of Jail Free`);
        return parts.join(' + ') || 'Nothing';
    }

    /**
     * Validates that neither side includes improved properties (houses/hotels on any lot in the group).
     */
    validateTrade(fromPlayer, toPlayer, offer) {
        if (!fromPlayer || !toPlayer || fromPlayer.id === toPlayer.id) {
            return { ok: false, message: 'Invalid trading partners.' };
        }
        if (fromPlayer.bankrupt || toPlayer.bankrupt) {
            return { ok: false, message: 'Cannot trade with a bankrupt player.' };
        }

        const offerCash = Math.max(0, Math.floor(Number(offer.offerCash) || 0));
        const requestCash = Math.max(0, Math.floor(Number(offer.requestCash) || 0));
        const offerJailCards = Math.max(0, Math.floor(Number(offer.offerJailCards) || 0));
        const requestJailCards = Math.max(0, Math.floor(Number(offer.requestJailCards) || 0));
        const offerProps = (offer.offerPropertyIds || []).map(Number);
        const requestProps = (offer.requestPropertyIds || []).map(Number);

        if (offerCash > fromPlayer.cash) return { ok: false, message: `${fromPlayer.name} only has $${fromPlayer.cash}.` };
        if (requestCash > toPlayer.cash) return { ok: false, message: `${toPlayer.name} only has $${toPlayer.cash}.` };
        if (offerJailCards > fromPlayer.getOutOfJailCards) return { ok: false, message: `${fromPlayer.name} lacks Get Out of Jail Free card.` };
        if (requestJailCards > toPlayer.getOutOfJailCards) return { ok: false, message: `${toPlayer.name} lacks Get Out of Jail Free card.` };

        for (const id of offerProps) {
            const tile = this.state.getTile(id);
            const own = this.state.ownership[id];
            if (!tile || !own || own.ownerId !== fromPlayer.id) {
                return { ok: false, message: `${fromPlayer.name} does not own tile #${id}.` };
            }
            if (tile.color && this.state.hasAnyHousesInGroup(tile.color)) {
                return { ok: false, message: `Sell all buildings in ${tile.color} group before trading ${tile.name}.` };
            }
        }

        for (const id of requestProps) {
            const tile = this.state.getTile(id);
            const own = this.state.ownership[id];
            if (!tile || !own || own.ownerId !== toPlayer.id) {
                return { ok: false, message: `${toPlayer.name} does not own tile #${id}.` };
            }
            if (tile.color && this.state.hasAnyHousesInGroup(tile.color)) {
                return { ok: false, message: `Sell all buildings in ${tile.color} group before trading ${tile.name}.` };
            }
        }

        const fromHasAnything = offerCash > 0 || offerProps.length > 0 || offerJailCards > 0;
        const toHasAnything = requestCash > 0 || requestProps.length > 0 || requestJailCards > 0;
        if (!fromHasAnything && !toHasAnything) {
            return { ok: false, message: 'Trade must include at least one asset or cash.' };
        }
        if (!fromHasAnything || !toHasAnything) {
            return { ok: false, message: 'Both sides must offer something (no one-sided giveaways).' };
        }

        return {
            ok: true,
            normalized: {
                fromPlayerId: fromPlayer.id,
                targetPlayerId: toPlayer.id,
                offerPropertyIds: offerProps,
                offerCash,
                offerJailCards,
                requestPropertyIds: requestProps,
                requestCash,
                requestJailCards
            }
        };
    }

    /**
     * Announces a proposed trade to the entire table and gathers parallel influence comments
     * from all bystander AI agents (and optionally from the Human player on AI-to-AI trades).
     */
    async broadcastAndGatherInfluence(fromPlayer, toPlayer, trade, allowHumanInfluence = false) {
        const giveDesc = this.describeTradeSide(trade.offerPropertyIds, trade.offerCash, trade.offerJailCards);
        const getDesc = this.describeTradeSide(trade.requestPropertyIds, trade.requestCash, trade.requestJailCards);
        const announcement = `📢 TRADE ON THE TABLE: ${fromPlayer.name} offers [${giveDesc}] to ${toPlayer.name} for [${getDesc}].`;

        this.ui.addFeedMessage('Table Announcement', 'text-amber-300', '📣', announcement);
        this.boardTalk.appendMessage({
            senderId: 'system',
            senderName: 'Table Announcer',
            avatar: '📣',
            colorClass: 'text-amber-300',
            target: 'all',
            text: announcement
        });
        this.sound.playChat();

        const bystanders = this.state.getActiveAis().filter(
            ai => ai.id !== fromPlayer.id && ai.id !== toPlayer.id
        );

        // Gather parallel AI bystander influence comments
        const bystanderComments = await this.agentMaster.gatherTradeInfluenceParallel(
            bystanders,
            fromPlayer,
            toPlayer,
            trade,
            giveDesc,
            getDesc
        );

        for (const item of bystanderComments) {
            const agent = this.state.getPlayer(item.agentId);
            if (!agent || !item.comment) continue;
            this.boardTalk.appendMessage({
                senderId: agent.id,
                senderName: agent.name,
                avatar: agent.avatar,
                colorClass: agent.textClass,
                target: toPlayer.id,
                text: item.comment
            });
            this.ui.triggerSpeechBubble(agent.id, item.comment);
            this.ui.addFeedMessage(`${agent.name} (Influence)`, agent.textClass, agent.avatar, `"${item.comment}"`);
            if (item.thought) {
                this.ui.addMasterThoughtLog(agent, `[Table Influence] ${item.thought}`);
            }
        }

        let humanInfluenceNote = '';
        if (allowHumanInfluence && !this.state.getPlayer('human').bankrupt) {
            humanInfluenceNote = await this.waitForHumanTradeInfluence(fromPlayer, toPlayer, giveDesc, getDesc);
            if (humanInfluenceNote) {
                this.boardTalk.appendMessage({
                    senderId: 'human',
                    senderName: 'You',
                    avatar: '🎩',
                    colorClass: 'text-cyan-400',
                    target: toPlayer.id,
                    text: humanInfluenceNote
                });
                this.ui.addFeedMessage('You (Influence)', 'text-cyan-400', '🎩', `"${humanInfluenceNote}"`);
            }
        }

        return {
            giveDesc,
            getDesc,
            tableInfluence: [
                ...bystanderComments.map(c => ({ speaker: this.state.getPlayer(c.agentId)?.name, message: c.comment })),
                ...(humanInfluenceNote ? [{ speaker: 'You (Human)', message: humanInfluenceNote }] : [])
            ]
        };
    }

    waitForHumanTradeInfluence(fromPlayer, toPlayer, giveDesc, getDesc) {
        return new Promise(resolve => {
            const prevPhase = this.state.turnPhase;
            this.state.pendingTrade = {
                type: 'AI_TO_AI_DEBATE',
                fromPlayerId: fromPlayer.id,
                targetPlayerId: toPlayer.id,
                giveDesc,
                getDesc
            };
            this.state.turnPhase = 'TRADE_DEBATE';
            this.ui.renderAll();

            this._humanInfluenceResolver = (commentText) => {
                this._humanInfluenceResolver = null;
                this.state.pendingTrade = null;
                this.state.turnPhase = prevPhase;
                resolve((commentText || '').trim());
            };
        });
    }

    submitHumanTradeInfluence(commentText) {
        if (this._humanInfluenceResolver) {
            this._humanInfluenceResolver(commentText);
        }
    }

    /**
     * Full Human -> AI trade pipeline: validate -> announce -> parallel AI influence -> target AI strict evaluation -> execute.
     */
    async proposeHumanToAiTrade(targetAiId, rawOffer) {
        const human = this.state.getPlayer('human');
        const targetAi = this.state.getPlayer(targetAiId);
        const validation = this.validateTrade(human, targetAi, rawOffer);
        if (!validation.ok) return validation;

        const trade = validation.normalized;
        const { tableInfluence } = await this.broadcastAndGatherInfluence(human, targetAi, trade, false);

        const evaluation = await this.agentMaster.evaluateTrade(human, targetAi, trade, tableInfluence);
        this.ui.addMasterThoughtLog(targetAi, evaluation.masterThought);

        this.boardTalk.appendMessage({
            senderId: targetAi.id,
            senderName: targetAi.name,
            avatar: targetAi.avatar,
            colorClass: targetAi.textClass,
            target: 'human',
            text: evaluation.tableTalk
        });
        this.ui.triggerSpeechBubble(targetAi.id, evaluation.tableTalk);
        this.ui.addFeedMessage(`${targetAi.name} (${targetAi.role})`, targetAi.textClass, targetAi.avatar, `"${evaluation.tableTalk}"`);

        if (evaluation.accept) {
            this.executeTradeTransfer(human, targetAi, trade);
            targetAi.adjustGrudge(human.id, 1);
            this.sound.playTradeAccepted?.() || this.sound.playCoin();
            this.ui.addFeedMessage('Trade Closed', 'text-emerald-400', '🤝', `${targetAi.name} accepted your trade!`);
            this.ui.showToast(`Trade accepted by ${targetAi.name}!`);
        } else {
            this.sound.playAlert();
            this.ui.addFeedMessage('Trade Rejected', 'text-rose-400', '✋', `${targetAi.name} declined your trade.`);
            this.ui.showToast(`${targetAi.name} declined your offer.`);
        }

        this.ui.renderAll();
        return { ok: true, accepted: evaluation.accept };
    }

    /**
     * Full AI -> AI or AI -> Human trade pipeline.
     */
    async handleAiProposedTrade(fromAi, rawOffer) {
        const target = this.state.getPlayer(rawOffer.targetPlayerId);
        const validation = this.validateTrade(fromAi, target, rawOffer);
        if (!validation.ok) return false;
        const trade = validation.normalized;

        if (!target.isAI) {
            // AI -> Human: announce & gather bystander AI table influence first, then show Accept/Decline banner to human
            await this.broadcastAndGatherInfluence(fromAi, target, trade, false);
            this.state.pendingTrade = {
                type: 'INCOMING_HUMAN_TRADE',
                ...trade
            };
            this.state.turnPhase = 'AWAITING_HUMAN_TRADE';
            this.sound.playCoin();
            this.ui.renderAll();
            return 'AWAITING_HUMAN';
        }

        // AI -> AI: announce, gather bystander AI + human influence, then target AI evaluates strictly
        const { tableInfluence } = await this.broadcastAndGatherInfluence(fromAi, target, trade, true);
        const evaluation = await this.agentMaster.evaluateTrade(fromAi, target, trade, tableInfluence);
        this.ui.addMasterThoughtLog(target, evaluation.masterThought);

        this.boardTalk.appendMessage({
            senderId: target.id,
            senderName: target.name,
            avatar: target.avatar,
            colorClass: target.textClass,
            target: fromAi.id,
            text: evaluation.tableTalk
        });
        this.ui.triggerSpeechBubble(target.id, evaluation.tableTalk);
        this.ui.addFeedMessage(`${target.name} (${target.role})`, target.textClass, target.avatar, `"${evaluation.tableTalk}"`);

        if (evaluation.accept) {
            this.executeTradeTransfer(fromAi, target, trade);
            this.sound.playTradeAccepted?.() || this.sound.playCoin();
            this.ui.addFeedMessage('Deal Closed', 'text-purple-300', '🤝', `${fromAi.name} & ${target.name} finalized their trade!`);
        } else {
            this.sound.playAlert();
            this.ui.addFeedMessage('Deal Rejected', 'text-slate-400', '✋', `${target.name} rejected ${fromAi.name}'s proposal.`);
        }

        this.ui.renderAll();
        return 'RESOLVED';
    }

    /**
     * Transfers cash, Get Out of Jail Free cards, and properties (applying Monopoly's 10% mortgaged transfer interest rule).
     */
    executeTradeTransfer(fromPlayer, toPlayer, trade) {
        const fromBefore = fromPlayer.cash;
        const toBefore = toPlayer.cash;

        fromPlayer.cash -= trade.offerCash;
        toPlayer.cash += trade.offerCash;
        toPlayer.cash -= trade.requestCash;
        fromPlayer.cash += trade.requestCash;

        fromPlayer.getOutOfJailCards -= (trade.offerJailCards || 0);
        toPlayer.getOutOfJailCards += (trade.offerJailCards || 0);
        toPlayer.getOutOfJailCards -= (trade.requestJailCards || 0);
        fromPlayer.getOutOfJailCards += (trade.requestJailCards || 0);

        const transferList = (propIds, newOwner) => {
            for (const id of propIds) {
                const own = this.state.ownership[id];
                if (!own) continue;
                own.ownerId = newOwner.id;
                if (own.mortgaged) {
                    const tile = this.state.getTile(id);
                    const fee = tile.getMortgageInterestFee();
                    if (newOwner.cash >= fee) {
                        newOwner.cash -= fee;
                        this.ui.addFeedMessage('Mortgage Transfer', 'text-amber-300', '🏦', `${newOwner.name} paid $${fee} (10% fee) on mortgaged ${tile.name}.`);
                    }
                }
            }
        };

        transferList(trade.offerPropertyIds, toPlayer);
        transferList(trade.requestPropertyIds, fromPlayer);

        const fromDelta = fromPlayer.cash - fromBefore;
        const toDelta = toPlayer.cash - toBefore;
        if (fromDelta !== 0) this.ui.spawnCashPopup?.(fromPlayer.id, fromDelta, 'Trade');
        if (toDelta !== 0) this.ui.spawnCashPopup?.(toPlayer.id, toDelta, 'Trade');
    }
}
