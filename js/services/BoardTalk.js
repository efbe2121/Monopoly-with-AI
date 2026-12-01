/**
 * Handles interactive Board Talk messaging:
 * supports broadcasting to @All (parallel replies from all AI agents)
 * or targeting a single specific agent (@Marcus, @Evelyn, @Leo).
 */
export class BoardTalk {
    constructor(gameState, agentMaster, sound, uiCallbacks) {
        this.state = gameState;
        this.agentMaster = null; // Wired after AgentMaster construction if needed
        this._agentMaster = agentMaster;
        this.sound = sound;
        this.ui = uiCallbacks;
        this.selectedRecipient = 'all';
    }

    setAgentMaster(agentMaster) {
        this._agentMaster = agentMaster;
    }

    setRecipient(recipientId) {
        this.selectedRecipient = recipientId;
        if (this.state) {
            this.state.boardTalkRecipient = recipientId;
        }
        this.ui.renderBoardCenter?.();
    }

    appendMessage(entry) {
        this.state.boardTalkHistory.push(entry);
        if (this.state.boardTalkHistory.length > 60) {
            this.state.boardTalkHistory.shift();
        }
        this.render();
    }

    findMentionedAi(messageText, excludeAgentId) {
        if (!messageText || !this.state) return null;
        const activeAis = this.state.getActiveAis().filter(a => a.id !== excludeAgentId && !a.bankrupt);
        let earliest = null;
        let earliestIdx = Infinity;

        for (const ai of activeAis) {
            const match = messageText.match(new RegExp(`\\b${ai.name}\\b`, 'i'));
            if (match && match.index < earliestIdx) {
                earliestIdx = match.index;
                earliest = ai;
            }
        }
        return earliest;
    }

    async runAiBanterChain(initialSpeaker, initialText, maxChats = 5, holdMs = 1100) {
        if (!initialSpeaker || !initialText || !this.state) return;
        const stateSnapshot = this.state;
        let chatCount = 1;
        let currentSpeaker = initialSpeaker;
        let currentText = initialText;

        while (chatCount < maxChats && this.state === stateSnapshot && this.state.turnPhase !== 'GAME_OVER') {
            const responder = this.findMentionedAi(currentText, currentSpeaker.id);
            if (!responder || responder.bankrupt) break;

            // Avoid multi-turn heuristic loops if no API key is configured for follow-ups
            const hasKey = Boolean(this._agentMaster.hasAiCredentialFor(responder.id));
            if (!hasKey && chatCount > 1) break;

            await new Promise(resolve => setTimeout(resolve, holdMs));
            if (this.state !== stateSnapshot || this.state.turnPhase === 'GAME_OVER' || responder.bankrupt) break;

            chatCount += 1;
            const rep = await this._agentMaster.generateAiToAiReply(currentSpeaker, responder, currentText, chatCount, maxChats);
            if (this.state !== stateSnapshot || this.state.turnPhase === 'GAME_OVER') break;
            if (!rep?.message) break;

            this.appendMessage({
                senderId: responder.id,
                senderName: responder.name,
                avatar: responder.avatar,
                colorClass: responder.textClass,
                target: currentSpeaker.id,
                text: rep.message
            });
            this.ui.triggerSpeechBubble(responder.id, rep.message);
            this.ui.addFeedMessage(
                `${responder.name} (${responder.role}) → @${currentSpeaker.name}`,
                responder.textClass,
                responder.avatar,
                `"${rep.message}"`
            );
            this.sound.playChat();
            if (rep.thought) {
                this.ui.addMasterThoughtLog(responder, `[AI Banter ${chatCount}/${maxChats}] ${rep.thought}`);
            }

            if (rep.isHeuristic) break;
            currentSpeaker = responder;
            currentText = rep.message;
        }
    }

    async submitHumanMessage(rawText) {
        const text = (rawText || '').trim();
        if (!text) return;

        const stateSnapshot = this.state;
        const targetId = this.selectedRecipient;
        this.state.boardTalkDraft = '';
        this.appendMessage({
            senderId: 'human',
            senderName: 'You',
            avatar: '🎩',
            colorClass: 'text-cyan-400',
            target: targetId,
            text
        });
        const targetLabel = targetId === 'all'
            ? 'You (@All)'
            : `You (→ @${targetId[0].toUpperCase() + targetId.slice(1)})`;
        this.ui.addFeedMessage(targetLabel, 'text-cyan-400', '💬', `"${text}"`);
        this.sound.playChat();

        // Hold 1s before sending to AI models for quota pacing
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (this.state !== stateSnapshot) return;

        const replies = await this._agentMaster.generateBoardTalkReplies(text, targetId);
        if (this.state !== stateSnapshot) return;
        for (const rep of replies) {
            const agent = this.state.getPlayer(rep.agentId);
            if (!agent || agent.bankrupt || !rep.message) continue;

            this.appendMessage({
                senderId: agent.id,
                senderName: agent.name,
                avatar: agent.avatar,
                colorClass: agent.textClass,
                target: targetId === 'all' ? 'all' : 'human',
                text: rep.message
            });
            this.ui.triggerSpeechBubble(agent.id, rep.message);
            this.ui.addFeedMessage(`${agent.name} (${agent.role})`, agent.textClass, agent.avatar, `"${rep.message}"`);
            if (rep.thought) {
                this.ui.addMasterThoughtLog(agent, `[Board Talk] ${rep.thought}`);
            }
        }
        if (replies.length > 0) this.sound.playChat();
    }

    render() {
        const streamEl = document.getElementById('board-talk-stream');
        if (!streamEl || !this.state) return;

        streamEl.innerHTML = this.state.boardTalkHistory.map(m => {
            const isHuman = m.senderId === 'human';
            const isSystem = m.senderId === 'system';
            let targetBadge = '';
            if (m.target === 'all' && !isSystem) {
                targetBadge = `<span class="text-[9px] px-1.5 py-0.2 rounded bg-slate-800/80 text-slate-300 font-mono">@All</span>`;
            } else if (m.target && m.target !== 'all') {
                targetBadge = `<span class="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono">→ @${this.escapeHtml(m.target)}</span>`;
            }

            const cardStyle = isSystem
                ? 'bg-amber-950/35 border-amber-500/40'
                : isHuman
                    ? 'bg-cyan-950/35 border-cyan-500/35 ml-3'
                    : 'bg-[#050f0c]/90 border-emerald-800/70 mr-2';

            return `
                <div class="p-2.5 rounded-xl border ${cardStyle} text-xs space-y-1">
                    <div class="flex items-center justify-between gap-1">
                        <div class="flex items-center gap-1.5">
                            <span class="text-sm">${m.avatar}</span>
                            <span class="font-bold text-[11px] ${m.colorClass}">${this.escapeHtml(m.senderName)}</span>
                            ${targetBadge}
                        </div>
                    </div>
                    <p class="text-[11px] text-slate-200 leading-relaxed break-words">${this.escapeHtml(m.text)}</p>
                </div>
            `;
        }).join('');

        streamEl.scrollTop = streamEl.scrollHeight;
    }

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
}
