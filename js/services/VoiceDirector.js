/**
 * VoiceDirector
 * Turns the `speaking` block in data/roles.json into prompt guidance and keeps
 * a per-agent memory so AI personalities stay in voice WITHOUT repeating lines.
 *
 *  - buildVoiceBlock():   voice/tone/rules + mood_variants + mirror + 2 random style samples + recent lines
 *  - isRepetitive():      cheap similarity check against the agent's recent lines
 *  - applyTic():          rare, code-controlled catchphrase (mood-aware for Streak Tilter)
 *  - pickVariant():       non-repeating pick for hardcoded fallback lines
 *
 * `speaking.lines[event]` may be a string OR an array of strings; arrays give more variety.
 */

const STOP = new Set([
    'the', 'and', 'you', 'your', 'for', 'that', 'this', 'with', 'are', 'but', 'not', 'was', 'have',
    'has', 'its', 'just', 'now', 'all', 'can', 'will', 'out', 'get', 'got', 'one', 'too', 'her',
    'his', 'they', 'them', 'our', 'from', 'then', 'than', 'what', 'when', 'who', 'how', 'why', 'let'
]);

// Which sample events are most relevant for each kind of AI call.
const EVENT_HINTS = {
    decideAiTurn: ['buy', 'build', 'rent_paid', 'rent_collected', 'setback'],
    auctionValuation: ['auction'],
    tradeInfluence: ['trade_offer'],
    evaluateTrade: ['trade_offer'],
    boardTalk: [],
    aiToAiReply: []
};

const MOOD_GUIDANCE = {
    hot: 'HOT STREAK — You are winning and riding high. Speak cocky, loud, and as if victory is already guaranteed.',
    steady: 'STEADY — Things are even. Keep your speech plain, grounded, and one move at a time.',
    tilt: 'ON TILT — You just took a painful hit. Sound frantic, desperate, shorter, and louder; NEVER speak calmly while on tilt.'
};

const MIRROR_GUIDANCE = {
    to_aggressive_players: 'Match an aggressive, bold, high-stakes register with punchy confidence.',
    to_analytical_players: 'Match a calm, quantitative, probability-focused analytical register.',
    to_flatterers: 'Match a warm, smooth, flattering, conspiratorial register.'
};

const HISTORY_CAP = 12;
const COMPARE_WINDOW = 8;
const TIC_PROBABILITY = 0.15;
const TIC_MIN_GAP = 8; // lines an agent must speak before a tic can fire again

const tokens = (t) => String(t || '')
    .toLowerCase()
    .replace(/\[[^\]]*\]\s*$/, '') // drop trailing "[model]" source label
    .replace(/[^a-z0-9$'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

const contentSet = (t) => new Set(tokens(t).filter(w => w.length > 2 && !STOP.has(w)));

const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};

export class VoiceDirector {
    /** @param {() => Object} getRolesMap  returns the roles.json map (may change after env load) */
    constructor(getRolesMap) {
        this.getRolesMap = getRolesMap || (() => ({}));
        this.history = new Map(); // agentId -> [{ text }]
        this.sinceTic = new Map(); // agentId -> lines since last tic
    }

    reset() {
        this.history.clear();
        this.sinceTic.clear();
    }

    /** Finds a role by current name, case-insensitive name, or former_name (old preset names). */
    resolveRole(roleName) {
        const map = this.getRolesMap() || {};
        if (!roleName) return null;
        const target = String(roleName).toLowerCase();
        const keys = Object.keys(map);
        const key = keys.find(k => k === roleName)
            || keys.find(k => k.toLowerCase() === target)
            || keys.find(k => String(map[k]?.former_name || '').toLowerCase() === target);
        return key ? { name: key, def: map[key] } : null;
    }

    getSpeaking(agent) {
        return this.resolveRole(agent?.role)?.def?.speaking || null;
    }

    getRecentLines(agentId, n = 5) {
        return (this.history.get(agentId) || []).slice(-n).map(e => e.text);
    }

    record(agentId, text) {
        const clean = String(text || '').replace(/\s*\[[^\]]*\]\s*$/, '').trim();
        if (!clean) return;
        const list = this.history.get(agentId) || [];
        list.push({ text: clean });
        if (list.length > HISTORY_CAP) list.shift();
        this.history.set(agentId, list);
    }

    /** Maps an agent's live momentum state ('HOT_STREAK' | 'STEADY' | 'TILT') to roles.json mood_variants keys. */
    getMoodKey(agent) {
        const raw = typeof agent?.getMomentumState === 'function'
            ? agent.getMomentumState()
            : 'STEADY';
        if (raw === 'HOT_STREAK') return 'hot';
        if (raw === 'TILT') return 'tilt';
        return 'steady';
    }

    /** Classifies an AI player into one of The Chameleon's mirror archetypes. */
    classifyAiArchetype(player) {
        if (!player || !player.isAI) return null;
        const sp = player.simParams || {};
        const roleDef = this.resolveRole(player.role)?.def;
        const blob = `${player.role || ''} ${roleDef?.speaking?.tone || ''} ${roleDef?.speaking?.voice || ''}`.toLowerCase();

        if (
            sp.broker || sp.diplomat || sp.vulture ||
            /\b(flatter|charm|broker|diplomat|treaty|vulture|sympath|warm|polite|conspirat)\b/.test(blob)
        ) {
            return 'to_flatterers';
        }
        if (
            sp.noise === 0 || sp.kingmaker || sp.buy_style === 'auction' ||
            /\b(analyst|actuary|theorist|financier|sniper|quantitat|analytic|equilibrium|neutral|evidence)\b/.test(blob)
        ) {
            return 'to_analytical_players';
        }
        if (
            (sp.auc_mult ?? 0) >= 1.0 || (sp.build_mult ?? 1) <= 0.1 ||
            sp.poison || sp.momentum || sp.contrarian || (player.aggression ?? 0) >= 0.65 ||
            /\b(shark|boss|gambler|wildcard|tilter|closer|aggress|swagger|loud|bold|dominat|volatile)\b/.test(blob)
        ) {
            return 'to_aggressive_players';
        }
        return null;
    }

    /** Classifies a free-form message (e.g. from the Human player) into a Chameleon mirror archetype. */
    classifyMessageTone(text) {
        const raw = String(text || '').trim();
        if (!raw) return null;
        const lower = raw.toLowerCase();

        if (/\b(friend|please|fair|win-win|ally|alliance|partner|team|nice|kind|thanks|thank|help|between us|mutual)\b/.test(lower)) {
            return 'to_flatterers';
        }
        if (/(%|roi|odds|probab|math|expected|equity|ratio|yield|margin|payback|calculat|statist|\bev\b)/.test(lower)) {
            return 'to_analytical_players';
        }
        const exclamations = (raw.match(/!/g) || []).length;
        const uppercaseWords = (raw.match(/\b[A-Z]{3,}\b/g) || []).length;
        if (
            exclamations >= 2 || uppercaseWords >= 2 ||
            /\b(crush|bankrupt|pay up|destroy|beat|dominat|war|fight|take everything|rookie|loser|no chance|owned)\b/.test(lower)
        ) {
            return 'to_aggressive_players';
        }
        return null;
    }

    /**
     * Resolves which `speaking.mirror` register The Chameleon should adopt for this call.
     * Priority: explicit AI listener -> tone of incoming message -> standout board leader -> neutral.
     */
    resolveMirrorTarget(agent, voiceContext = {}) {
        const listener = voiceContext?.listener || null;
        const listenerMessage = voiceContext?.listenerMessage || '';
        const gameState = voiceContext?.state || null;

        if (listener && listener.id !== agent?.id) {
            if (listener.isAI) {
                const key = this.classifyAiArchetype(listener);
                if (key) {
                    return { key, sourceLabel: `${listener.name} (${listener.role})` };
                }
            } else {
                const msgKey = this.classifyMessageTone(listenerMessage);
                if (msgKey) {
                    return { key: msgKey, sourceLabel: `${listener.name}'s tone` };
                }
            }
        }

        if (listenerMessage) {
            const msgKey = this.classifyMessageTone(listenerMessage);
            if (msgKey) {
                return { key: msgKey, sourceLabel: 'the message tone' };
            }
        }

        // Fall back to mirroring the current board leader if one clearly leads
        if (gameState && typeof gameState.getActivePlayers === 'function') {
            const active = gameState.getActivePlayers();
            if (active.length >= 2) {
                const ranked = [...active].sort((a, b) => b.getNetWorth(gameState) - a.getNetWorth(gameState));
                const leader = ranked[0];
                const runnerUp = ranked[1];
                const hasClearLead = leader && runnerUp && leader.getNetWorth(gameState) > runnerUp.getNetWorth(gameState);
                if (hasClearLead && leader.id !== agent?.id && leader.isAI) {
                    const key = this.classifyAiArchetype(leader);
                    if (key) {
                        return { key, sourceLabel: `board leader ${leader.name} (${leader.role})` };
                    }
                }
            }
        }

        return { key: null, sourceLabel: null };
    }

    /** True when `text` is too close to something this agent recently said. */
    isRepetitive(agentId, text) {
        const tk = tokens(text);
        if (tk.length === 0) return false;
        const joined = tk.join(' ');
        const opening = tk.slice(0, 3).join(' ');
        const set = contentSet(text);
        const recent = (this.history.get(agentId) || []).slice(-COMPARE_WINDOW);

        for (const prev of recent) {
            const ptk = tokens(prev.text);
            if (ptk.join(' ') === joined) return true;
            if (tk.length >= 3 && ptk.length >= 3 && ptk.slice(0, 3).join(' ') === opening) return true;
            const pset = contentSet(prev.text);
            if (set.size >= 3 && pset.size >= 3) {
                let inter = 0;
                for (const w of set) if (pset.has(w)) inter++;
                const jaccard = inter / (set.size + pset.size - inter);
                if (jaccard >= 0.6) return true;
            }
        }
        return false;
    }

    /** Builds the extra system-prompt block for one call. Returns '' if there is nothing to add. */
    buildVoiceBlock(agent, actionLabel, avoid = [], voiceContext = {}) {
        const sp = this.getSpeaking(agent);
        const parts = [];

        if (sp) {
            const style = [
                sp.voice && `Voice: ${sp.voice}`,
                sp.tone && `Tone: ${sp.tone}.`,
                sp.length && `Preferred length: ${sp.length} (the task's own length limit always wins).`
            ].filter(Boolean).join(' ');
            if (style) parts.push(`VOICE — ${style}`);
            if (Array.isArray(sp.rules) && sp.rules.length) {
                parts.push(`Voice rules: ${sp.rules.join('; ')}.`);
            }

            // Wire up mood_variants (e.g. The Streak Tilter)
            if (sp.mood_variants && typeof sp.mood_variants === 'object') {
                const moodKey = this.getMoodKey(agent);
                const moodSample = sp.mood_variants[moodKey];
                const moodGuide = MOOD_GUIDANCE[moodKey] || '';
                if (moodSample || moodGuide) {
                    parts.push(
                        `CURRENT MOOD (${moodKey.toUpperCase()}): ${moodGuide}` +
                        (moodSample ? ` Attitude reference (do NOT copy verbatim): "${moodSample}"` : '')
                    );
                }
            }

            // Wire up mirror (e.g. The Chameleon)
            if (sp.mirror && typeof sp.mirror === 'object') {
                const { key: mirrorKey, sourceLabel } = this.resolveMirrorTarget(agent, voiceContext);
                const mirrorSample = mirrorKey ? sp.mirror[mirrorKey] : null;
                if (mirrorKey && mirrorSample) {
                    const guide = MIRROR_GUIDANCE[mirrorKey] || 'Echo the listener’s register.';
                    parts.push(
                        `MIRROR MODE (mirroring ${sourceLabel}): ${guide} ` +
                        `Attitude reference (do NOT copy verbatim): "${mirrorSample}"`
                    );
                } else {
                    parts.push(
                        'MIRROR MODE (NEUTRAL): Nobody strongly stands out right now — keep your register neutral, mild, and agreeable.'
                    );
                }
            }

            const samples = this.pickSamples(sp, actionLabel, 2);
            if (samples.length) {
                parts.push(
                    'Attitude samples from this character (NEVER reuse or lightly reword them; write a NEW line in the same voice):\n' +
                    samples.map(s => ` - "${s}"`).join('\n')
                );
            }
        }

        const recent = this.getRecentLines(agent.id, 5);
        const banned = [...recent, ...avoid].filter(Boolean);
        if (banned.length) {
            parts.push(
                'Lines you already said (do NOT repeat their wording, opening words, or sentence shape):\n' +
                banned.map(l => ` - "${l}"`).join('\n')
            );
        }

        if (parts.length === 0) return '';
        parts.push(
            'FRESHNESS: anchor your line on one concrete specific from the JSON context (a tile, an amount, a rival, a property, your cash). ' +
            'Vary your opening word and sentence structure each time. Do not use catchphrases; those are added separately.'
        );
        return parts.join('\n');
    }

    pickSamples(sp, actionLabel, count) {
        const lines = sp?.lines || {};
        const hints = EVENT_HINTS[actionLabel] || [];
        const pool = [];
        for (const [event, val] of Object.entries(lines)) {
            for (const s of (Array.isArray(val) ? val : [val])) {
                if (typeof s === 'string' && s.trim()) pool.push({ event, text: s.trim() });
            }
        }
        if (pool.length === 0) return [];
        const preferred = shuffle(pool.filter(p => hints.includes(p.event)));
        const rest = shuffle(pool.filter(p => !hints.includes(p.event)));
        return [...preferred, ...rest].slice(0, count).map(p => p.text);
    }

    /** Returns a cloned payload with the voice block appended and (optionally) a temperature set. */
    decoratePayload(basePayload, agent, actionLabel, temperature, avoid = [], voiceContext = {}) {
        const payload = structuredClone(basePayload);
        const block = this.buildVoiceBlock(agent, actionLabel, avoid, voiceContext);
        if (block) {
            if (!payload.systemInstruction) payload.systemInstruction = { parts: [] };
            if (!Array.isArray(payload.systemInstruction.parts)) payload.systemInstruction.parts = [];
            payload.systemInstruction.parts.push({ text: block });
        }
        if (Number.isFinite(temperature)) {
            payload.generationConfig = { ...(payload.generationConfig || {}), temperature };
        }
        return payload;
    }

    /** Occasionally appends one of the character's tics. Code-controlled so it stays rare & mood-consistent. */
    applyTic(agent, text) {
        const sp = this.getSpeaking(agent);
        let tics = Array.isArray(sp?.tics) ? sp.tics.filter(t => typeof t === 'string' && t.trim()) : [];
        if (!tics.length || !text) return text;

        // Keep Streak Tilter's tics aligned with their current mood
        if (sp?.mood_variants) {
            const moodKey = this.getMoodKey(agent);
            if (moodKey === 'hot') {
                const hotTics = tics.filter(t => !/tilt/i.test(t));
                if (hotTics.length) tics = hotTics;
            } else if (moodKey === 'tilt') {
                const tiltTics = tics.filter(t => !/on fire/i.test(t));
                if (tiltTics.length) tics = tiltTics;
            } else {
                return text; // Stay plain while steady
            }
        }

        const lower = text.toLowerCase();
        const alreadyHasTic = tics.some(t => lower.includes(t.toLowerCase().replace(/[.!?]+$/, '')));
        const gap = this.sinceTic.get(agent.id) ?? 99;
        if (alreadyHasTic) {
            this.sinceTic.set(agent.id, 0);
            return text;
        }
        this.sinceTic.set(agent.id, gap + 1);
        if (gap < TIC_MIN_GAP || Math.random() > TIC_PROBABILITY) return text;

        const tic = tics[Math.floor(Math.random() * tics.length)].trim();
        if (text.length + tic.length + 1 > 170) return text;
        this.sinceTic.set(agent.id, 0);
        const base = /[.!?…"”]$/.test(text) ? text : `${text}.`;
        return `${base} ${tic}`;
    }

    /** Picks a variant not said recently by this agent, and records it. */
    pickVariant(agentId, variants) {
        const list = (variants || []).filter(Boolean);
        if (list.length === 0) return '';
        const recent = new Set(this.getRecentLines(agentId, COMPARE_WINDOW));
        const fresh = list.filter(v => !recent.has(v));
        const pool = fresh.length ? fresh : list;
        const choice = pool[Math.floor(Math.random() * pool.length)];
        this.record(agentId, choice);
        return choice;
    }
}