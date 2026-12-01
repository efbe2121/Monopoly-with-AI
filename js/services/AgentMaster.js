/**
 * Orchestrates Gemini API calls with per-agent API keys so agents can think,
 * debate trades, and reply in Board Talk genuinely in parallel.
 */

import { VoiceDirector } from './VoiceDirector.js';

// Which field holds the spoken line per AI call, plus temperature / retry policy
const TALK_SPECS = {
    decideAiTurn: { field: 'tableTalk', temperature: 0.5, retry: false },
    auctionValuation: { field: 'tableTalk', temperature: 0.5, retry: false },
    evaluateTrade: { field: 'tableTalk', temperature: 0.5, retry: false },
    tradeInfluence: { field: 'comment', temperature: 0.9, retry: true },
    boardTalk: { field: 'message', temperature: 0.9, retry: true },
    aiToAiReply: { field: 'message', temperature: 0.9, retry: true }
};

export const DEFAULT_FALLBACK_MODELS = [
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
];
export const HARD_AI_TIMEOUT_MS = 12000;
export const GROQ_FAILOVER_TIMEOUT_MS = 6000;

export class AgentMaster {
    constructor(gameState, uiCallbacks) {
        this.state = gameState;
        this.ui = uiCallbacks;
        this.model = 'gemini-3.5-flash-lite';
        this.fallbackModels = [...DEFAULT_FALLBACK_MODELS];
        this.totalTimeoutMs = HARD_AI_TIMEOUT_MS;
        this.groqApiKey = '';
        this.groqModels = ['openai/gpt-oss-120b'];
        this.envKeys = {
            marcus: '',
            evelyn: '',
            leo: '',
            shared: ''
        };
        this.envBehaviors = {
            marcus: {},
            evelyn: {},
            leo: {}
        };
        this.rolesMap = {};
        this.apiKeys = {
            marcus: '',
            evelyn: '',
            leo: '',
            shared: ''
        };
        this.envLoaded = false;
        this.voice = new VoiceDirector(() => this.rolesMap);
        this.loadSavedKeys();
    }

    /**
     * Loads per-agent API keys and agent behaviors from .env (via /api/env endpoint on server.py,
     * with direct ./.env fallback for generic static servers).
     */
    async loadEnvConfig() {
        try {
            const res = await fetch('./api/env');
            if (res.ok) {
                const cfg = await res.json();
                this.envKeys.marcus = (cfg.marcus || '').trim();
                this.envKeys.evelyn = (cfg.evelyn || '').trim();
                this.envKeys.leo = (cfg.leo || '').trim();
                this.envKeys.shared = (cfg.shared || '').trim();
                if (cfg.roles && typeof cfg.roles === 'object') {
                    this.rolesMap = cfg.roles;
                }
                if (cfg.behaviors) {
                    this.envBehaviors = { ...this.envBehaviors, ...cfg.behaviors };
                }
                if (cfg.model) {
                    this.applyEnvModel(cfg.model);
                }
                if (Array.isArray(cfg.fallbackModels)) {
                    this.fallbackModels = cfg.fallbackModels;
                }
                if (Number.isFinite(cfg.timeoutMs) && cfg.timeoutMs > 0) {
                    this.totalTimeoutMs = Math.min(HARD_AI_TIMEOUT_MS, Math.max(1000, cfg.timeoutMs));
                }
                if (typeof cfg.groqApiKey === 'string') {
                    this.groqApiKey = cfg.groqApiKey.trim();
                }
                if (Array.isArray(cfg.groqModels)) {
                    this.groqModels = Array.from(new Set(cfg.groqModels.map(m => String(m).trim()).filter(Boolean)));
                }
                this.envLoaded = true;
                this.applyEnvBehaviors(this.state);
                return this.envKeys;
            }
        } catch {
            // Fall through to ./.env parse fallback
        }

        try {
            const [rawRes, rolesRes] = await Promise.all([
                fetch('./.env'),
                fetch('./data/roles.json').catch(() => null)
            ]);
            const rolesMap = rolesRes && rolesRes.ok ? await rolesRes.json() : {};
            if (rolesMap && typeof rolesMap === 'object') {
                this.rolesMap = rolesMap;
            }

            if (rawRes.ok) {
                const text = await rawRes.text();
                for (const rawLine of text.split(/\r?\n/)) {
                    const line = rawLine.trim();
                    if (!line || line.startsWith('#') || !line.includes('=')) continue;
                    const idx = line.indexOf('=');
                    const k = line.slice(0, idx).trim();
                    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
                    if (k === 'MARCUS_API_KEY') this.envKeys.marcus = v;
                    if (k === 'EVELYN_API_KEY') this.envKeys.evelyn = v;
                    if (k === 'LEO_API_KEY') this.envKeys.leo = v;
                    if (k === 'SHARED_API_KEY') this.envKeys.shared = v;
                    if (k === 'GEMINI_MODEL' && v) {
                        this.applyEnvModel(v);
                    }
                    if (k === 'GEMINI_FALLBACK_MODELS') {
                        this.fallbackModels = v.split(',').map(s => s.trim()).filter(Boolean);
                    }
                    if (k === 'GEMINI_TIMEOUT_MS' && v) {
                        const parsedTimeout = Number(v);
                        if (Number.isFinite(parsedTimeout) && parsedTimeout > 0) {
                            this.totalTimeoutMs = Math.min(HARD_AI_TIMEOUT_MS, Math.max(1000, parsedTimeout));
                        }
                    }
                    if (k === 'GROQ_API_KEY') this.groqApiKey = v;
                    if (k === 'GROQ_MODELS' || k === 'GROQ_MODEL' || k === 'GROQ_FALLBACK_MODELS') {
                        const parsed = v.split(',').map(s => s.trim()).filter(Boolean);
                        if (k === 'GROQ_FALLBACK_MODELS') {
                            this.groqModels = Array.from(new Set([...this.groqModels, ...parsed]));
                        } else if (parsed.length > 0) {
                            this.groqModels = Array.from(new Set(parsed));
                        }
                    }

                    for (const agentId of ['marcus', 'evelyn', 'leo']) {
                        const prefix = agentId.toUpperCase();
                        if (k === `${prefix}_ROLE` && v) {
                            const matchedKey = Object.keys(rolesMap).find(r => r.toLowerCase() === v.toLowerCase())
                                || Object.keys(rolesMap).find(r => String(rolesMap[r]?.former_name || '').toLowerCase() === v.toLowerCase());
                            const roleDef = matchedKey ? rolesMap[matchedKey] : null;
                            this.envBehaviors[agentId].role = matchedKey || v;
                            if (roleDef) {
                                if (Number.isFinite(roleDef.difficulty_level)) {
                                    this.envBehaviors[agentId].difficultyLevel = roleDef.difficulty_level;
                                }
                                if (roleDef.difficulty) {
                                    this.envBehaviors[agentId].difficulty = roleDef.difficulty;
                                }
                                if (Number.isFinite(roleDef.reserve_floor)) {
                                    this.envBehaviors[agentId].reserveFloor = roleDef.reserve_floor;
                                }
                                if (Number.isFinite(roleDef.color_bias)) {
                                    this.envBehaviors[agentId].colorBias = roleDef.color_bias;
                                }
                                if (Array.isArray(roleDef.favored_colors)) {
                                    this.envBehaviors[agentId].favoredColors = roleDef.favored_colors;
                                }
                                if (roleDef.behaviours) {
                                    this.envBehaviors[agentId].personaPrompt = roleDef.behaviours;
                                }
                                if (roleDef.sim_params && typeof roleDef.sim_params === 'object') {
                                    this.envBehaviors[agentId].simParams = { ...roleDef.sim_params };
                                }
                            }
                        }
                        if (k === `${prefix}_BEHAVIOR` && v) this.envBehaviors[agentId].personaPrompt = v;
                        if (k === `${prefix}_RESERVE_FLOOR` && v && !Number.isNaN(Number(v))) {
                            this.envBehaviors[agentId].reserveFloor = Number(v);
                        }
                        if (k === `${prefix}_COLOR_BIAS` && v && !Number.isNaN(Number(v))) {
                            this.envBehaviors[agentId].colorBias = Number(v);
                        }
                        if (k === `${prefix}_FAVORED_COLORS` && v) {
                            this.envBehaviors[agentId].favoredColors = v.split(',').map(c => c.trim().toLowerCase()).filter(Boolean);
                        }
                    }
                }
                this.envLoaded = true;
                this.applyEnvBehaviors(this.state);
            }
        } catch {
            // Ignore if .env is unavailable
        }
        return this.envKeys;
    }

    /**
     * Applies a role definition (from data/roles.json) directly onto a live AI agent.
     */
    applyRoleToAgent(agentId, roleName, roleDef) {
        const agent = this.state?.getPlayer(agentId);
        if (!agent || !roleDef) return;
        const resolvedName = roleName || agent.role;
        agent.role = resolvedName;
        if (Number.isFinite(roleDef.difficulty_level)) agent.difficultyLevel = roleDef.difficulty_level;
        if (roleDef.difficulty) agent.difficulty = roleDef.difficulty;
        if (roleDef.behaviours) agent.personaPrompt = roleDef.behaviours;
        if (Number.isFinite(roleDef.reserve_floor)) agent.reserveFloor = roleDef.reserve_floor;
        if (Number.isFinite(roleDef.color_bias)) agent.colorBias = roleDef.color_bias;
        agent.favoredColors = Array.isArray(roleDef.favored_colors) ? [...roleDef.favored_colors] : [];
        agent.simParams = roleDef.sim_params && typeof roleDef.sim_params === 'object'
            ? { ...roleDef.sim_params }
            : {};

        this.envBehaviors[agentId] = {
            role: resolvedName,
            difficultyLevel: agent.difficultyLevel,
            difficulty: agent.difficulty,
            personaPrompt: agent.personaPrompt,
            reserveFloor: agent.reserveFloor,
            colorBias: agent.colorBias,
            favoredColors: agent.favoredColors,
            simParams: agent.simParams
        };
    }

    applyEnvBehaviors(gameState) {
        if (!gameState) return;
        for (const agentId of ['marcus', 'evelyn', 'leo']) {
            const agent = gameState.getPlayer(agentId);
            const beh = this.envBehaviors[agentId];
            if (!agent || !beh) continue;
            if (beh.role) agent.role = beh.role;
            if (Number.isFinite(beh.difficultyLevel)) agent.difficultyLevel = beh.difficultyLevel;
            if (beh.difficulty) agent.difficulty = beh.difficulty;
            if (beh.personaPrompt) agent.personaPrompt = beh.personaPrompt;
            if (Number.isFinite(beh.reserveFloor)) agent.reserveFloor = beh.reserveFloor;
            if (Number.isFinite(beh.colorBias)) agent.colorBias = beh.colorBias;
            if (Array.isArray(beh.favoredColors)) {
                agent.favoredColors = beh.favoredColors;
            }
            if (beh.simParams && typeof beh.simParams === 'object') {
                agent.simParams = { ...beh.simParams };
            }
        }
    }

    loadSavedKeys() {
        try {
            const raw = localStorage.getItem('gemini_monopoly_keys_v2');
            if (raw) {
                const parsed = JSON.parse(raw);
                this.apiKeys = { ...this.apiKeys, ...parsed };
            }
            const savedModel = localStorage.getItem('gemini_monopoly_model_v2');
            if (savedModel) this.model = savedModel;
        } catch {
            // Ignore storage errors
        }
    }

    setApiKey(agentId, key) {
        this.apiKeys[agentId] = (key || '').trim();
        try {
            localStorage.setItem('gemini_monopoly_keys_v2', JSON.stringify(this.apiKeys));
        } catch {
            // Ignore storage errors
        }
    }

    applyEnvModel(envModel) {
        const cleanEnvModel = (envModel || '').trim();
        if (!cleanEnvModel) return;
        try {
            const savedModel = localStorage.getItem('gemini_monopoly_model_v2');
            const lastEnvModel = localStorage.getItem('gemini_monopoly_last_env_model_v2');
            if (!savedModel || cleanEnvModel !== lastEnvModel) {
                this.model = cleanEnvModel;
                localStorage.setItem('gemini_monopoly_model_v2', cleanEnvModel);
                localStorage.setItem('gemini_monopoly_last_env_model_v2', cleanEnvModel);
            }
        } catch {
            this.model = cleanEnvModel;
        }
    }

    setModel(modelName) {
        this.model = (modelName || 'gemini-3.5-flash-lite').trim();
        try {
            localStorage.setItem('gemini_monopoly_model_v2', this.model);
        } catch {
            // Ignore storage errors
        }
    }

    buildGenerationConfig(thinkingLevel, responseSchema) {
        const cfg = {
            responseMimeType: 'application/json',
            responseSchema
        };
        if (thinkingLevel) {
            cfg.thinkingConfig = { thinkingLevel };
        }
        return cfg;
    }

    buildPayloadForModel(basePayload, model) {
        const payload = structuredClone(basePayload);
        if (!payload.generationConfig) payload.generationConfig = {};

        if (model.startsWith('gemini-2.5')) {
            // 2.5 uses thinkingBudget instead of thinkingLevel
            delete payload.generationConfig.thinkingConfig;
            payload.generationConfig.thinkingConfig = { thinkingBudget: 0 };
        } else if (model.startsWith('gemma-4')) {
            // Omit thinkingConfig on Gemma 4 for fast default
            delete payload.generationConfig.thinkingConfig;
        } else if (!/gemini-3(\.\d+)?/i.test(model)) {
            delete payload.generationConfig.thinkingConfig;
        }
        if (/^gemini-3/i.test(model)) delete payload.generationConfig.temperature;
        return payload;
    }

    parseJsonResponseText(rawText) {
        const cleaned = String(rawText || '')
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
        return JSON.parse(cleaned);
    }

    formatWithSource(text, sourceLabel) {
        const clean = (text || '').trim();
        return clean ? `${clean} [${sourceLabel}]` : '';
    }

    logAiError(agent, actionLabel, err) {
        const agentId = agent?.id || agent || 'unknown';
        const msg = err?.message || String(err);
        console.error(`[AI ERROR][${agentId}][${actionLabel}][model=${this.model}] ${msg}`, err);
        if (agent && typeof agent === 'object' && this.ui?.addMasterThoughtLog) {
            this.ui.addMasterThoughtLog(agent, `[AI Error • ${actionLabel}] ${msg} (fell back to heuristic)`);
        }
    }

    getApiKeyForAgent(agentId) {
        return (
            this.apiKeys[agentId] ||
            this.envKeys[agentId] ||
            this.apiKeys.shared ||
            this.envKeys.shared ||
            ''
        ).trim();
    }

    hasAiCredentialFor(agentId) {
        return Boolean(this.getApiKeyForAgent(agentId) || (this.groqApiKey && this.groqModels.length > 0));
    }

    buildGroqPayload(basePayload, groqModel) {
        const systemParts = (basePayload?.systemInstruction?.parts || [])
            .map(p => p?.text || '')
            .filter(Boolean);
        const userParts = (basePayload?.contents || [])
            .flatMap(c => c?.parts || [])
            .map(p => p?.text || '')
            .filter(Boolean);

        const schema = basePayload?.generationConfig?.responseSchema;
        const schemaHint = schema
            ? `\n\nReturn ONLY a single valid JSON object (no markdown fences or prose) conforming to this JSON schema:\n${JSON.stringify(schema)}`
            : '\n\nReturn ONLY a single valid JSON object.';

        const messages = [];
        if (systemParts.length > 0 || schema) {
            messages.push({
                role: 'system',
                content: `${systemParts.join('\n')}${schemaHint}`
            });
        }
        messages.push({
            role: 'user',
            content: userParts.join('\n')
        });

        return {
            model: groqModel,
            messages,
            response_format: { type: 'json_object' },
            temperature: basePayload?.generationConfig?.temperature ?? 0.3
        };
    }

    async callGroqFailover(agentId, basePayload, deadline, effectiveBudgetMs, actionLabel) {
        const groqList = Array.from(new Set((this.groqModels || []).filter(Boolean)));
        if (!this.groqApiKey || groqList.length === 0) return null;
        let lastGroqErr = null;

        for (let idx = 0; idx < groqList.length; idx++) {
            const remainingMs = deadline - Date.now();
            if (remainingMs < 1200) {
                throw lastGroqErr || new Error(`Aborted Groq failover (${remainingMs}ms left)`);
            }
            const groqModel = groqList[idx];
            const modelsLeft = groqList.length - idx;
            const perAttemptMs = modelsLeft > 1
                ? Math.min(remainingMs, Math.max(1500, Math.floor(remainingMs / modelsLeft)))
                : remainingMs;

            try {
                const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${this.groqApiKey}`
                    },
                    body: JSON.stringify(this.buildGroqPayload(basePayload, groqModel)),
                    signal: AbortSignal.timeout(perAttemptMs)
                });

                if (res.ok) {
                    const result = await res.json();
                    const text = result?.choices?.[0]?.message?.content;
                    if (!text) {
                        throw new Error(`Empty Groq response (${groqModel})`);
                    }
                    const parsed = this.parseJsonResponseText(text);
                    parsed._sourceModel = `Groq: ${groqModel}`;
                    console.info(`[AI FAILOVER SUCCEEDED][${agentId}][${actionLabel}] Resolved via Groq (${groqModel}) in ${effectiveBudgetMs - (deadline - Date.now())}ms`);
                    return parsed;
                }

                const errText = await res.text().catch(() => '');
                let detail = errText || res.statusText;
                try {
                    const errJson = JSON.parse(errText);
                    if (errJson?.error?.message) detail = errJson.error.message;
                } catch {
                    // Keep raw text
                }
                lastGroqErr = new Error(`Groq HTTP ${res.status} (${groqModel}): ${detail}`);
                console.error(`[GROQ API FAIL][${agentId}][${actionLabel}] ${lastGroqErr.message}`);
            } catch (err) {
                lastGroqErr = err;
                console.error(`[GROQ API ERROR][${agentId}][${actionLabel}][model=${groqModel}][budgetLeft=${Math.max(0, deadline - Date.now())}ms]`, err);
            }
        }

        throw lastGroqErr || new Error(`Groq failover failed for ${agentId}`);
    }

    async callGeminiForAgent(
        agentId,
        basePayload,
        maxRetries = 1,
        actionLabel = 'turn',
        maxTotalMs = this.totalTimeoutMs,
        voiceContext = {}
    ) {
        const spec = TALK_SPECS[actionLabel];
        const agent = this.state?.getPlayer?.(agentId);
        if (!spec || !agent || voiceContext?.skipVoice) {
            return this._callProviders(agentId, basePayload, maxRetries, actionLabel, maxTotalMs);
        }

        const mergedContext = { state: this.state, ...voiceContext };

        const run = (avoid = [], budget = maxTotalMs) => this._callProviders(
            agentId,
            this.voice.decoratePayload(basePayload, agent, actionLabel, spec.temperature, avoid, mergedContext),
            maxRetries, actionLabel, budget
        );

        let res = await run();
        let line = typeof res?.[spec.field] === 'string' ? res[spec.field].trim() : '';

        // Too close to something this agent already said: one quick retry (talk-only calls)
        if (line && spec.retry && this.voice.isRepetitive(agentId, line)) {
            try {
                const retry = await run([line], 5000);
                const retryLine = typeof retry?.[spec.field] === 'string' ? retry[spec.field].trim() : '';
                if (retryLine && !this.voice.isRepetitive(agentId, retryLine)) {
                    res = retry;
                    line = retryLine;
                }
            } catch (_) { /* keep the original reply */ }
        }

        if (line) {
            res[spec.field] = this.voice.applyTic(agent, line);
            this.voice.record(agentId, res[spec.field]);
        }
        return res;
    }

    async _callProviders(agentId, basePayload, _maxRetries = 1, actionLabel = 'turn', maxTotalMs = this.totalTimeoutMs) {
        const apiKey = this.getApiKeyForAgent(agentId);
        const hasGroq = Boolean(this.groqApiKey && this.groqModels.length > 0);
        if (!apiKey && !hasGroq) {
            const err = new Error(`No Google or Groq API key configured for ${agentId}`);
            console.warn(`[AI WARN][${agentId}][${actionLabel}] ${err.message}`);
            throw err;
        }

        const effectiveBudgetMs = Math.min(HARD_AI_TIMEOUT_MS, Math.max(1000, Number(maxTotalMs) || HARD_AI_TIMEOUT_MS));
        const deadline = Date.now() + effectiveBudgetMs;
        let lastError = null;

        if (apiKey) {
            const googleDeadline = deadline;
            const modelsToTry = Array.from(new Set([this.model, ...this.fallbackModels].filter(Boolean)));

            for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
                const googleRemainingMs = googleDeadline - Date.now();
                if (googleRemainingMs <= 150) {
                    lastError = lastError || new Error(`Google AI budget exhausted; failing over to Groq`);
                    break;
                }

                const model = modelsToTry[mIdx];
                const modelsLeft = modelsToTry.length - mIdx;
                const perModelTimeoutMs = modelsLeft > 1
                    ? Math.min(googleRemainingMs, Math.max(900, Math.floor(googleRemainingMs * 0.55)))
                    : googleRemainingMs;

                const body = JSON.stringify(this.buildPayloadForModel(basePayload, model));
                const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

                try {
                    const res = await fetch(apiUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-goog-api-key': apiKey
                        },
                        body,
                        signal: AbortSignal.timeout(perModelTimeoutMs)
                    });

                    if (res.ok) {
                        const result = await res.json();
                        const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
                        if (!text) {
                            throw new Error(`Empty candidate response (${model})`);
                        }
                        const parsed = this.parseJsonResponseText(text);
                        parsed._sourceModel = model;
                        if (mIdx > 0) {
                            console.info(`[AI FALLBACK SUCCEEDED][${agentId}][${actionLabel}] Resolved using ${model} (${effectiveBudgetMs - (deadline - Date.now())}ms)`);
                        }
                        return parsed;
                    }

                    const errText = await res.text().catch(() => '');
                    let detail = errText || res.statusText;
                    try {
                        const errJson = JSON.parse(errText);
                        if (errJson?.error?.message) detail = errJson.error.message;
                    } catch {
                        // Keep raw response text
                    }
                    lastError = new Error(`HTTP ${res.status} (${model}): ${detail}`);
                    console.error(`[AI API FAIL][${agentId}][${actionLabel}] ${lastError.message}`);
                } catch (err) {
                    lastError = err;
                    console.error(`[AI API ERROR][${agentId}][${actionLabel}][model=${model}][budgetLeft=${Math.max(0, deadline - Date.now())}ms]`, err);
                }
            }
        }

        if (hasGroq) {
            try {
                const groqBudgetMs = GROQ_FAILOVER_TIMEOUT_MS;
                const groqDeadline = Date.now() + groqBudgetMs;
                const groqResult = await this.callGroqFailover(agentId, basePayload, groqDeadline, groqBudgetMs, actionLabel);
                if (groqResult) return groqResult;
            } catch (groqErr) {
                lastError = groqErr;
            }
        }

        throw lastError || new Error(`All providers failed within ${effectiveBudgetMs}ms for ${agentId}`);
    }

    getRecentBoardTalkSummary(limit = 8) {
        return (this.state.boardTalkHistory || []).slice(-limit).map(m => ({
            from: m.senderName,
            to: m.target === 'all' ? 'Everyone' : m.target,
            message: m.text
        }));
    }

    buildCompactGameState(activeAi) {
        const tile = this.state.getTile(activeAi.pos);
        const econ = this.state.getEconomyProfile();
        const effectiveFloor = activeAi.getEffectiveReserveFloor(this.state);

        const buildable = this.state.getPlayerOwnedTiles(activeAi.id)
            .filter(t => this.state.canBuildOnTile(activeAi.id, t.id).ok)
            .map(t => ({
                id: t.id,
                name: t.name,
                color: t.color,
                houseCost: t.houseCost,
                currentLevel: this.state.ownership[t.id]?.houses || 0
            }));

        const mortgageable = this.state.getPlayerOwnedTiles(activeAi.id)
            .filter(t => {
                const own = this.state.ownership[t.id];
                return own && !own.mortgaged && (!t.color || !this.state.hasAnyHousesInGroup(t.color));
            })
            .map(t => ({ id: t.id, name: t.name, mortgageCash: t.mortgage }));

        const unmortgageable = this.state.getPlayerOwnedTiles(activeAi.id)
            .filter(t => this.state.ownership[t.id]?.mortgaged && activeAi.cash >= t.getUnmortgageCost())
            .map(t => ({ id: t.id, name: t.name, unmortgageCost: t.getUnmortgageCost() }));

        return {
            round: this.state.round,
            economyAndSupply: {
                startingMoney: econ.startingMoney,
                cashScaleVsStandard1500: econ.cashScale,
                configuredBankHouses: econ.configuredHouses,
                configuredBankHotels: econ.configuredHotels,
                bankHousesAvailable: econ.housesLeft,
                bankHotelsAvailable: econ.hotelsLeft,
                housingScarcity: econ.housingScarcity,
                hotelScarcity: econ.hotelScarcity,
                housingMeta: econ.housingMeta,
                housingMetaAdvice: econ.housingMetaAdvice,
                averageBoardRent: econ.averageBoardRent,
                boardLeader: { id: econ.boardLeaderId, name: econ.boardLeaderName, netWorth: econ.boardLeaderNetWorth },
                freeParkingRule: this.state.settings.freeParkingPotRule ? 'Tax Pot' : 'Official ($0)'
            },
            freeParkingPot: this.state.settings.freeParkingPotRule ? this.state.freeParkingPot : 0,
            recentBoardTalk: this.getRecentBoardTalkSummary(8),
            activeAgent: {
                id: activeAi.id,
                name: activeAi.name,
                role: activeAi.role,
                difficultyLevel: activeAi.difficultyLevel,
                difficulty: activeAi.difficulty,
                colorBias: activeAi.colorBias,
                simParams: activeAi.simParams,
                persona: activeAi.personaPrompt,
                baseReserveFloorAt1500: activeAi.reserveFloor,
                effectiveReserveFloorForThisMatch: effectiveFloor,
                turnsTaken: activeAi.turnsTaken,
                momentumState: activeAi.getMomentumState(),
                grudgeLedger: activeAi.grudgeLedger,
                cash: activeAi.cash,
                netWorth: activeAi.getNetWorth(this.state),
                position: activeAi.pos,
                landedTile: { id: tile.id, name: tile.name, type: tile.type, color: tile.color, price: tile.price },
                ownedProperties: this.state.getPlayerOwnedTiles(activeAi.id).map(t => ({
                    id: t.id,
                    name: t.name,
                    color: t.color,
                    price: t.price,
                    mortgaged: Boolean(this.state.ownership[t.id]?.mortgaged),
                    houses: this.state.ownership[t.id]?.houses || 0,
                    hasMonopoly: this.state.hasFullColorSet(activeAi.id, t.color)
                }))
            },
            otherPlayers: this.state.getActivePlayers()
                .filter(p => p.id !== activeAi.id)
                .map(p => ({
                    id: p.id,
                    name: p.name,
                    cash: p.cash,
                    netWorth: p.getNetWorth(this.state),
                    inJail: p.inJail,
                    ownedProperties: this.state.getPlayerOwnedTiles(p.id).map(t => ({
                        id: t.id,
                        name: t.name,
                        color: t.color,
                        price: t.price,
                        mortgaged: Boolean(this.state.ownership[t.id]?.mortgaged),
                        houses: this.state.ownership[t.id]?.houses || 0
                    }))
                })),
            eliminatedPlayers: (this.state.players || [])
                .filter(p => p.bankrupt)
                .map(p => p.name),
            availableActions: {
                canBuyLandedTile: tile.isOwnable() && !this.state.ownership[tile.id] && activeAi.cash >= tile.price && !activeAi.inJail,
                landedTilePrice: tile.price || 0,
                buildableTiles: buildable,
                mortgageableTiles: mortgageable,
                unmortgageableTiles: unmortgageable
            }
        };
    }

    async decideAiTurn(aiPlayer) {
        this.ui.setLlmStatus(`${aiPlayer.name.toUpperCase()} THINKING`, true);
        const compactState = this.buildCompactGameState(aiPlayer);
        const econ = compactState.economyAndSupply;
        this.ui.updateJsonViewer(compactState);

        const sp = aiPlayer.simParams || {};

        const activeRivals = this.state.getActiveAis().filter(a => a.id !== aiPlayer.id);
        const allowBanter = activeRivals.length > 0 && Math.random() < 0.25;
        const rivalNames = activeRivals.map(a => a.name).join(', ');
        const banterInstruction = activeRivals.length === 0
            ? `All other AI players are BANKRUPT and eliminated—only the Human player remains. Do NOT mention or address any eliminated AI.`
            : allowBanter
                ? `Call out one active rival AI by name (${rivalNames}) to taunt or react to their board position.`
                : `Speak ONLY to the room—do NOT mention any rival AI's name (${rivalNames}).`;

        const systemInstruction = `You are playing Monopoly as ${aiPlayer.name} (${aiPlayer.role} — Difficulty Lv.${aiPlayer.difficultyLevel} "${aiPlayer.difficulty}"): ${aiPlayer.personaPrompt}

PERSONALITY TUNING (FROM SIMULATION PROFILE):
- Color Bias: ${aiPlayer.colorBias} (dynamically evaluate board opportunities & ROI rather than fixed static colors; higher bias = stronger commitment once targeting a viable set).
- Max House Strategy: ${sp.max_house ?? 5} ${(sp.max_house ?? 5) === 4 ? '(willing to hold 4 houses to choke rivals when bank houses are scarce, but upgrade to hotels if supply is UNLIMITED/ABUNDANT)' : '(upgrades through to Hotels)'}.
- Trade Propensity: ${sp.trade_prop ?? 0.5} | Buy Style: ${sp.buy_style || 'standard'} | Jail Style: ${sp.jail || 'normal'}.

MATCH ECONOMY & BANK SUPPLY ADAPTATION (CRITICAL):
- Starting Money is $${econ.startingMoney} (${econ.cashScaleVsStandard1500}x standard $1,500). Your reserve floor has been scaled to $${compactState.activeAgent.effectiveReserveFloorForThisMatch} — adapt your aggression, liquidity buffer, and cash trade expectations to this economy!
- Match Housing Meta: ${econ.housingMeta} — ${econ.housingMetaAdvice}
- Live Bank Supply: ${econ.bankHousesAvailable}/${econ.configuredBankHouses} Houses left (${econ.housingScarcity}) | ${econ.bankHotelsAvailable}/${econ.configuredBankHotels} Hotels left (${econ.hotelScarcity}).
  * If housingMeta is UNLIMITED_SUPPLY (e.g. 150 houses / 50 hotels), NEVER hold 4 houses hoping to starve opponents — upgrade straight to Hotels and value high-ceiling expensive color sets (Red/Yellow/Green/Dark Blue) much higher!
  * If housingMeta is TIGHT_SCARCITY (<32 houses), rush cheap builds (Brown/Light Blue/Pink/Orange) and hold 4 houses to choke rivals!
  * If housingScarcity is DISABLED or DEPLETED, monopolies max at 2x base rent, so Railroads & Utilities gain huge value!
  * If hotelScarcity is DISABLED or DEPLETED, 4 houses is the ceiling.

Choose your optimal, in-character actions:
1. "buy": true ONLY if availableActions.canBuyLandedTile is true and buying fits your persona, economy scale, and strategy (false sends it to Bank Auction).
2. "buildTileId": ONE id from availableActions.buildableTiles or null.
3. "mortgageTileIds": optional array of tile IDs from availableActions.mortgageableTiles ONLY if your strategy uses leverage (e.g. leverage/endgame) to fund builds/liquidity; usually [].
4. "unmortgageTileIds": optional array of tile IDs from availableActions.unmortgageableTiles when cash is comfortably above your effective reserve floor; usually [].
5. "proposeTrade": boolean (true at most 25% of turns when a smart strategic trade exists). Never trade properties in a color group with houses.
6. "tableTalk": 1 punchy, in-character sentence to the table. ${banterInstruction}
7. "masterThought": 1 concise strategic explanation mentioning economy/supply or persona reasoning.`;

        const payload = {
            contents: [{ parts: [{ text: JSON.stringify(compactState) }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: this.buildGenerationConfig('MINIMAL', {
                type: 'OBJECT',
                properties: {
                    buy: { type: 'BOOLEAN' },
                    buildTileId: { type: 'INTEGER', nullable: true },
                    mortgageTileIds: { type: 'ARRAY', items: { type: 'INTEGER' } },
                    unmortgageTileIds: { type: 'ARRAY', items: { type: 'INTEGER' } },
                    proposeTrade: { type: 'BOOLEAN' },
                    tradeOffer: {
                        type: 'OBJECT',
                        nullable: true,
                        properties: {
                            targetPlayerId: { type: 'STRING' },
                            offerPropertyIds: { type: 'ARRAY', items: { type: 'INTEGER' } },
                            offerCash: { type: 'INTEGER' },
                            requestPropertyIds: { type: 'ARRAY', items: { type: 'INTEGER' } },
                            requestCash: { type: 'INTEGER' }
                        }
                    },
                    tableTalk: { type: 'STRING' },
                    masterThought: { type: 'STRING' }
                },
                required: ['buy', 'buildTileId', 'proposeTrade', 'tableTalk', 'masterThought']
            })
        };

        try {
            const decision = await this.callGeminiForAgent(
                aiPlayer.id,
                payload,
                1,
                'decideAiTurn',
                this.totalTimeoutMs,
                { state: this.state }
            );
            this.ui.setLlmStatus('ONLINE', false);
            decision.tableTalk = this.formatWithSource(decision.tableTalk, decision._sourceModel || this.model);
            return decision;
        } catch (err) {
            this.logAiError(aiPlayer, 'decideAiTurn', err);
            this.ui.setLlmStatus('HEURISTIC', false);
            return this.runFallbackTurn(aiPlayer);
        }
    }

    /**
     * Evaluates an AI bidder's maximum willingness-to-pay for a Bank Auction using thinkingLevel LOW,
     * falling back cleanly to the computed heuristic cap when offline or on error.
     */
    async evaluateAuctionValuation(aiPlayer, tile, heuristicMaxBid) {
        const effectiveFloor = aiPlayer.getEffectiveReserveFloor(this.state);
        const maxSafeCash = Math.max(0, Math.floor(aiPlayer.cash - effectiveFloor * (aiPlayer.simParams?.fav_floor_mult ?? 0.5)));
        if (!this.hasAiCredentialFor(aiPlayer.id) || maxSafeCash < 10) {
            return {
                maxBid: Math.min(heuristicMaxBid, maxSafeCash),
                tableTalk: '',
                masterThought: `[Heuristic Auction • ${aiPlayer.role}] Max bid $${Math.min(heuristicMaxBid, maxSafeCash)} on ${tile.name}.`
            };
        }

        this.ui.setLlmStatus(`${aiPlayer.name.toUpperCase()} AUCTION`, true);
        const econ = this.state.getEconomyProfile();
        const context = {
            economyAndSupply: {
                startingMoney: econ.startingMoney,
                cashScale: econ.cashScale,
                bankHousesAvailable: econ.housesLeft,
                bankHotelsAvailable: econ.hotelsLeft,
                housingMeta: econ.housingMeta,
                housingMetaAdvice: econ.housingMetaAdvice,
                boardLeaderId: econ.boardLeaderId
            },
            bidder: {
                id: aiPlayer.id,
                name: aiPlayer.name,
                role: aiPlayer.role,
                difficultyLevel: aiPlayer.difficultyLevel,
                colorBias: aiPlayer.colorBias,
                persona: aiPlayer.personaPrompt,
                momentumState: aiPlayer.getMomentumState(),
                cash: aiPlayer.cash,
                effectiveReserveFloor: effectiveFloor,
                maxSafeCash,
                heuristicMaxBid,
                grudgeLedger: aiPlayer.grudgeLedger,
                ownedProperties: this.state.getPlayerOwnedTiles(aiPlayer.id).map(t => ({
                    id: t.id, name: t.name, color: t.color, price: t.price
                }))
            },
            auctionTile: {
                id: tile.id,
                name: tile.name,
                type: tile.type,
                color: tile.color,
                listPrice: tile.price,
                houseCost: tile.houseCost || 0,
                completesYourSet: this.state.hasPotentialSet(aiPlayer.id, tile.color),
                blocksRivalSet: this.state.getActivePlayers().some(p => p.id !== aiPlayer.id && this.state.hasPotentialSet(p.id, tile.color))
            }
        };

        const systemInstruction = `You are ${aiPlayer.name} (${aiPlayer.role} — Lv.${aiPlayer.difficultyLevel}): ${aiPlayer.personaPrompt}
Evaluate your MAXIMUM auction bid in $10 increments for ${tile.name} (list $${tile.price}).
Rules:
- Respect housingMeta (${econ.housingMeta}): ${econ.housingMetaAdvice}
- Never exceed maxSafeCash ($${maxSafeCash}) and stay true to your role's auction style & denial instincts.
Return JSON:
- "maxBid": integer between 0 and ${maxSafeCash}
- "tableTalk": 1 crisp in-character sentence (under 110 chars) about this auction lot
- "masterThought": 1 brief strategic note explaining your ceiling.`;

        const payload = {
            contents: [{ parts: [{ text: JSON.stringify(context) }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: this.buildGenerationConfig('LOW', {
                type: 'OBJECT',
                properties: {
                    maxBid: { type: 'INTEGER' },
                    tableTalk: { type: 'STRING' },
                    masterThought: { type: 'STRING' }
                },
                required: ['maxBid', 'tableTalk', 'masterThought']
            })
        };

        try {
            const res = await this.callGeminiForAgent(
                aiPlayer.id,
                payload,
                0,
                'auctionValuation',
                this.totalTimeoutMs,
                { state: this.state }
            );
            this.ui.setLlmStatus('ONLINE', false);
            const rawMax = Number(res.maxBid);
            const clampedMax = Number.isFinite(rawMax) ? Math.max(0, Math.min(maxSafeCash, Math.floor(rawMax))) : heuristicMaxBid;
            return {
                maxBid: clampedMax,
                tableTalk: this.formatWithSource(res.tableTalk, res._sourceModel || this.model),
                masterThought: `[Auction Bid Cap $${clampedMax}] ${res.masterThought || ''}`.trim()
            };
        } catch (err) {
            this.logAiError(aiPlayer, 'auctionValuation', err);
            this.ui.setLlmStatus('HEURISTIC', false);
            return {
                maxBid: Math.min(heuristicMaxBid, maxSafeCash),
                tableTalk: '',
                masterThought: `[Heuristic Auction Fallback • ${aiPlayer.role}] Max bid $${Math.min(heuristicMaxBid, maxSafeCash)} on ${tile.name}.`
            };
        }
    }

    runFallbackTurn(aiPlayer) {
        const tile = this.state.getTile(aiPlayer.pos);
        const econ = this.state.getEconomyProfile();
        const effectiveFloor = aiPlayer.getEffectiveReserveFloor(this.state);
        const roleLower = (aiPlayer.role || '').toLowerCase();
        const sp = aiPlayer.simParams || {};
        const canBuy = tile.isOwnable() && !this.state.ownership[tile.id] && aiPlayer.cash >= tile.price && !aiPlayer.inJail;

        let buy = false;
        const mortgageTileIds = [];
        const unmortgageTileIds = [];

        if (canBuy) {
            const completesSet = this.state.hasPotentialSet(aiPlayer.id, tile.color);
            const blocksRival = this.state.getActivePlayers().some(
                p => p.id !== aiPlayer.id && this.state.hasPotentialSet(p.id, tile.color)
            );
            const isTransit = tile.type === 'railroad' || tile.type === 'utility';
            const housesDisabled = econ.housingScarcity === 'DISABLED' || econ.housingScarcity === 'DEPLETED';
            const favFloorMult = sp.fav_floor_mult ?? 0.45;
            const highBiasColor = (aiPlayer.colorBias ?? 0.5) >= 0.6
                && ['orange', 'red', 'yellow', 'green', 'darkblue'].includes(tile.color);

            if (sp.buy_style === 'auction' || roleLower.includes('auction sniper')) {
                buy = completesSet && aiPlayer.cash - tile.price >= effectiveFloor * favFloorMult;
            } else if (sp.contrarian || roleLower.includes('contrarian')) {
                buy = (isTransit || blocksRival || highBiasColor)
                    && aiPlayer.cash - tile.price >= effectiveFloor * Math.max(0.4, favFloorMult);
            } else if (housesDisabled && isTransit) {
                buy = aiPlayer.cash - tile.price >= effectiveFloor * favFloorMult;
            } else if (completesSet || (blocksRival && (sp.poison || (sp.deny ?? 0.8) >= 1.1))) {
                buy = aiPlayer.cash - tile.price >= Math.min(50, effectiveFloor * favFloorMult);
            } else if (highBiasColor) {
                buy = aiPlayer.cash - tile.price >= effectiveFloor * Math.max(0.55, favFloorMult + 0.25);
            } else {
                buy = aiPlayer.cash - tile.price >= effectiveFloor;
            }
        }

        const projectedCash = aiPlayer.cash - (buy ? tile.price : 0);
        let buildCandidates = this.state.getPlayerOwnedTiles(aiPlayer.id)
            .filter(t => this.state.canBuildOnTile(aiPlayer.id, t.id).ok);

        const shortageViable = econ.housingMeta === 'TIGHT_SCARCITY' || econ.housingMeta === 'CLASSIC_SUPPLY';
        const maxHouseCap = sp.max_house ?? 5;
        if (maxHouseCap < 5 && shortageViable) {
            const cappedBuilds = buildCandidates.filter(t => (this.state.ownership[t.id]?.houses || 0) < maxHouseCap);
            if (cappedBuilds.length > 0 || econ.housingScarcity === 'CRITICAL' || econ.housingScarcity === 'MODERATE') {
                buildCandidates = cappedBuilds;
            }
        }

        const baseBuildMult = Number.isFinite(sp.build_mult) ? sp.build_mult : 0.75;
        const scarcityRush = (econ.housingScarcity === 'CRITICAL' || econ.housingScarcity === 'MODERATE' || econ.housingMeta === 'TIGHT_SCARCITY' || econ.housingMeta === 'HOTEL_BOTTLENECK');
        const buildReserveFactor = scarcityRush ? baseBuildMult * 0.6 : baseBuildMult;
        const affordableBuilds = buildCandidates.filter(
            t => projectedCash - t.houseCost >= Math.round(effectiveFloor * buildReserveFactor)
        );

        let buildTileId = affordableBuilds.length > 0 ? affordableBuilds[0].id : null;

        if (!buildTileId && buildCandidates.length > 0 && (sp.leverage || sp.endgame || roleLower.includes('financier') || roleLower.includes('closer'))) {
            const nextBuild = buildCandidates[0];
            const standaloneMortgageable = this.state.getPlayerOwnedTiles(aiPlayer.id).find(t => {
                const own = this.state.ownership[t.id];
                return own && !own.mortgaged && !this.state.hasFullColorSet(aiPlayer.id, t.color)
                    && (!t.color || !this.state.hasAnyHousesInGroup(t.color));
            });
            if (standaloneMortgageable && projectedCash + standaloneMortgageable.mortgage >= nextBuild.houseCost + 60) {
                mortgageTileIds.push(standaloneMortgageable.id);
                buildTileId = nextBuild.id;
            }
        }

        for (const ownedTile of this.state.getPlayerOwnedTiles(aiPlayer.id)) {
            const own = this.state.ownership[ownedTile.id];
            if (own?.mortgaged && projectedCash - ownedTile.getUnmortgageCost() >= effectiveFloor + Math.round(100 * econ.cashScale)) {
                unmortgageTileIds.push(ownedTile.id);
                break;
            }
        }

        const houseNote = econ.housingScarcity === 'DISABLED'
            ? 'No houses in Bank—prioritizing raw rent & transit!'
            : econ.housingScarcity === 'CRITICAL'
                ? `Only ${econ.housesLeft} houses left in Bank!`
                : `Scaled floor $${effectiveFloor} (${econ.cashScale}x).`;

        const talk = this.buildClassicPersonaTalk(aiPlayer, tile, econ, { buy, buildTileId, effectiveFloor });

        return {
            buy,
            buildTileId,
            mortgageTileIds,
            unmortgageTileIds,
            proposeTrade: false,
            tradeOffer: null,
            tableTalk: this.formatWithSource(talk, 'Reserved'),
            masterThought: `[Classic Persona Mode • ${aiPlayer.role} (Lv.${aiPlayer.difficultyLevel})] ${houseNote} Evaluated ${tile.name}.`
        };
    }

    buildClassicPersonaTalk(aiPlayer, tile, econ, { buy, buildTileId, effectiveFloor }) {
        const sp = aiPlayer.simParams || {};
        const roleLower = (aiPlayer.role || '').toLowerCase();

        if (buy) {
            if (sp.poison || roleLower.includes('cartel')) return `Locking down ${tile.name}—nobody completes a set here without paying my price.`;
            if (sp.kingmaker || sp.endgame) return `Securing ${tile.name} to tighten my grip on the board.`;
            if (sp.contrarian || (sp.noise ?? 0) >= 0.2) return `Surprise pickup on ${tile.name}—let's see the table adjust!`;
            if (sp.vulture) return `Clean pickup on ${tile.name} while everyone else bleeds cash.`;
            return `Claiming ${tile.name}. ${econ.housingScarcity === 'CRITICAL' ? 'Locking down value before houses vanish!' : ''}`.trim();
        }
        if (buildTileId !== null) {
            if ((sp.max_house ?? 5) === 4 && (econ.housingMeta === 'CLASSIC_SUPPLY' || econ.housingMeta === 'TIGHT_SCARCITY')) {
                return `Stacking 4 houses strategically—good luck finding supply at the Bank.`;
            }
            if (sp.endgame) return `Ramping up rent pressure (${econ.housesLeft} houses left in Bank).`;
            return `Developing my monopoly (${econ.housesLeft} houses left in Bank).`;
        }
        if (sp.buy_style === 'auction') {
            return `Send ${tile.name} to auction—let's discover what the table will really pay.`;
        }
        if (effectiveFloor >= 300) {
            return `Keeping liquidity safely above my $${effectiveFloor} floor.`;
        }
        return `Passing on sticker price for ${tile.name}—send it to auction!`;
    }

    /**
     * Computes strategic monopoly & equity metrics scaled to startingMoney and Bank house/hotel supply.
     */
    analyzeTradeMath(fromPlayer, toPlayer, trade) {
        const econ = this.state.getEconomyProfile();
        const housesDisabled = econ.housingScarcity === 'DISABLED' || econ.housingScarcity === 'DEPLETED';

        const valueOf = (propIds, cash, jailCards) => {
            const propVal = propIds.reduce((sum, id) => {
                const t = this.state.getTile(id);
                const own = this.state.ownership[id];
                let base = own?.mortgaged ? t.mortgage * 0.85 : t.price;
                if (housesDisabled && (t.type === 'railroad' || t.type === 'utility')) {
                    base *= 1.35;
                }
                return sum + base;
            }, 0);
            return Math.round(propVal + cash + jailCards * Math.round(50 * econ.cashScale));
        };

        const toReceivesValue = valueOf(trade.offerPropertyIds, trade.offerCash, trade.offerJailCards || 0);
        const toGivesValue = valueOf(trade.requestPropertyIds, trade.requestCash, trade.requestJailCards || 0);

        const completesColorFor = (player, gainedIds) => gainedIds.some(id => {
            const t = this.state.getTile(id);
            if (!t.color || t.color === 'railroad' || t.color === 'utility') return false;
            const group = this.state.getGroupTiles(t.color);
            return group.every(g => this.state.ownership[g.id]?.ownerId === player.id || gainedIds.includes(g.id));
        });

        const proposerCompletesMonopoly = completesColorFor(fromPlayer, trade.requestPropertyIds);
        const targetCompletesMonopoly = completesColorFor(toPlayer, trade.offerPropertyIds);

        return {
            toReceivesValue,
            toGivesValue,
            netFaceValueDelta: toReceivesValue - toGivesValue,
            proposerCompletesMonopoly,
            targetCompletesMonopoly,
            postTradeCash: toPlayer.cash + trade.offerCash - trade.requestCash,
            cashScale: econ.cashScale,
            housingScarcity: econ.housingScarcity,
            hotelScarcity: econ.hotelScarcity,
            housesDisabled,
            proposerIsLeader: fromPlayer.id === econ.boardLeaderId
        };
    }

    /**
     * Parallel table influence: all bystander AI agents react simultaneously using their own API keys.
     */
    async gatherTradeInfluenceParallel(bystanders, fromPlayer, toPlayer, trade, giveDesc, getDesc) {
        if (!bystanders || bystanders.length === 0) return [];
        this.ui.setLlmStatus('TABLE DEBATE', true);

        const math = this.analyzeTradeMath(fromPlayer, toPlayer, trade);
        const econ = this.state.getEconomyProfile();
        const jobs = bystanders.map(async (agent) => {
            const context = {
                economyAndSupply: {
                    startingMoney: econ.startingMoney,
                    housingScarcity: econ.housingScarcity,
                    hotelScarcity: econ.hotelScarcity,
                    boardLeaderId: econ.boardLeaderId
                },
                you: {
                    id: agent.id,
                    name: agent.name,
                    role: agent.role,
                    persona: agent.personaPrompt,
                    momentumState: agent.getMomentumState(),
                    cash: agent.cash
                },
                tradeProposal: {
                    from: fromPlayer.name,
                    to: toPlayer.name,
                    fromGives: giveDesc,
                    toGives: getDesc,
                    proposerCompletesMonopoly: math.proposerCompletesMonopoly,
                    targetCompletesMonopoly: math.targetCompletesMonopoly
                }
            };
            const systemInstruction = `You are ${agent.name} (${agent.role}) watching a Monopoly trade between ${fromPlayer.name} and ${toPlayer.name}.
You want to protect your own winning odds by influencing ${toPlayer.name} (warn them if the trade creates a dangerous monopoly for ${fromPlayer.name}, or stir the pot in-character).
Return JSON with:
- "comment": 1 crisp sentence spoken to the table (under 140 chars) trying to influence ${toPlayer.name}.
- "thought": 1 brief private strategic note explaining your angle.`;

            const payload = {
                contents: [{ parts: [{ text: JSON.stringify(context) }] }],
                systemInstruction: { parts: [{ text: systemInstruction }] },
                generationConfig: this.buildGenerationConfig('LOW', {
                    type: 'OBJECT',
                    properties: {
                        comment: { type: 'STRING' },
                        thought: { type: 'STRING' }
                    },
                    required: ['comment', 'thought']
                })
            };

            try {
                const res = await this.callGeminiForAgent(
                    agent.id,
                    payload,
                    0,
                    'tradeInfluence',
                    this.totalTimeoutMs,
                    { listener: toPlayer, state: this.state }
                );
                return {
                    agentId: agent.id,
                    comment: this.formatWithSource(res.comment, res._sourceModel || this.model),
                    thought: res.thought
                };
            } catch (err) {
                this.logAiError(agent, 'tradeInfluence', err);
                return this.fallbackTradeInfluence(agent, fromPlayer, toPlayer, math);
            }
        });

        const results = await Promise.all(jobs);
        this.ui.setLlmStatus('ONLINE', false);
        return results;
    }

    fallbackTradeInfluence(agent, fromPlayer, toPlayer, math) {
        let comment = this.voice.pickVariant(agent.id, [
            `${toPlayer.name}, check the rent tables carefully before signing that.`,
            `${toPlayer.name}, read the fine print on that rent table first.`,
            `Slow down, ${toPlayer.name}. Do the rent math before you sign.`,
            `${toPlayer.name}, I'd count the equity twice before agreeing.`
        ]);
        if (math.proposerCompletesMonopoly && !math.targetCompletesMonopoly) {
            comment = math.housesDisabled
                ? `Careful ${toPlayer.name}, even without houses that still doubles ${fromPlayer.name}'s rent!`
                : `Don't do it, ${toPlayer.name}! You're handing ${fromPlayer.name} a full monopoly!`;
        } else if (math.netFaceValueDelta < -Math.round(80 * math.cashScale)) {
            comment = `${toPlayer.name}, you're giving away way too much equity in that deal!`;
        } else if (math.targetCompletesMonopoly) {
            comment = `Wait—if ${toPlayer.name} takes this, they complete a set. Everyone watch out!`;
        }
        return {
            agentId: agent.id,
            comment: this.formatWithSource(comment, 'Reserved'),
            thought: `[Heuristic Influence] ${agent.name} reacted to trade (proposerMonopoly=${math.proposerCompletesMonopoly}).`
        };
    }

    /**
     * Target AI agent evaluates the trade strictly using math, monopoly impact, persona, and table influence comments.
     */
    async evaluateTrade(fromPlayer, toAi, trade, tableInfluence = []) {
        this.ui.setLlmStatus(`${toAi.name.toUpperCase()} EVALUATING`, true);
        const math = this.analyzeTradeMath(fromPlayer, toAi, trade);
        const econ = this.state.getEconomyProfile();
        const effectiveFloor = toAi.getEffectiveReserveFloor(this.state);

        const context = {
            economyAndSupply: {
                startingMoney: econ.startingMoney,
                cashScaleVsStandard1500: econ.cashScale,
                bankHousesAvailable: econ.housesLeft,
                configuredBankHouses: econ.configuredHouses,
                bankHotelsAvailable: econ.hotelsLeft,
                configuredBankHotels: econ.configuredHotels,
                housingScarcity: econ.housingScarcity,
                hotelScarcity: econ.hotelScarcity,
                housingMeta: econ.housingMeta,
                housingMetaAdvice: econ.housingMetaAdvice,
                boardLeaderId: econ.boardLeaderId
            },
            evaluator: {
                id: toAi.id,
                name: toAi.name,
                role: toAi.role,
                difficultyLevel: toAi.difficultyLevel,
                difficulty: toAi.difficulty,
                colorBias: toAi.colorBias,
                persona: toAi.personaPrompt,
                momentumState: toAi.getMomentumState(),
                cash: toAi.cash,
                effectiveReserveFloor: effectiveFloor,
                grudgeTowardProposer: toAi.grudgeLedger[fromPlayer.id] || 0,
                ownedProperties: this.state.getPlayerOwnedTiles(toAi.id).map(t => ({
                    id: t.id, name: t.name, color: t.color, price: t.price, mortgaged: Boolean(this.state.ownership[t.id]?.mortgaged)
                }))
            },
            proposer: {
                id: fromPlayer.id,
                name: fromPlayer.name,
                cash: fromPlayer.cash,
                netWorth: fromPlayer.getNetWorth(this.state)
            },
            proposedTrade: {
                youReceiveProperties: trade.offerPropertyIds.map(id => this.state.getTile(id).name),
                youReceiveCash: trade.offerCash,
                youReceiveJailCards: trade.offerJailCards || 0,
                youGiveProperties: trade.requestPropertyIds.map(id => this.state.getTile(id).name),
                youGiveCash: trade.requestCash,
                youGiveJailCards: trade.requestJailCards || 0
            },
            strategicMath: math,
            tableInfluenceComments: tableInfluence
        };
        this.ui.updateJsonViewer(context);

        const systemInstruction = `You are ${toAi.name} (${toAi.role}: ${toAi.personaPrompt}) strictly evaluating a Monopoly trade offer from ${fromPlayer.name}.
CRITICAL RULES:
- Match Starting Money is $${econ.startingMoney} (${econ.cashScale}x standard). Your effective cash reserve floor is $${effectiveFloor}.
- Match Housing Meta: ${econ.housingMeta} — ${econ.housingMetaAdvice}
- Bank Supply: ${econ.housesLeft}/${econ.configuredHouses} Houses (${econ.housingScarcity}), ${econ.hotelsLeft}/${econ.configuredHotels} Hotels (${econ.hotelScarcity}). If houses are DISABLED or DEPLETED, monopolies max at 2x base rent while Railroads/Utilities are worth much more; if UNLIMITED_SUPPLY (e.g. 150 houses / 50 hotels), any completed monopoly has an unrestricted path to Hotels, making giving away a monopoly especially dangerous!
- Do NOT accept bad or lopsided trades!
- If ${fromPlayer.name} completes a monopoly while you do NOT, REJECT unless houses are disabled OR you receive massive compensation scaled to this economy.
- Consider tableInfluenceComments from rivals AND your own persona mechanics (grudges, anti-leader balance, cash predation, etc.).
Return JSON:
- "accept": boolean
- "tableTalk": 1 sharp in-character sentence announcing your decision.
- "masterThought": 1 concise strategic note explaining the exact math, supply/economy, and influence reasoning.`;

        const payload = {
            contents: [{ parts: [{ text: JSON.stringify(context) }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: this.buildGenerationConfig('LOW', {
                type: 'OBJECT',
                properties: {
                    accept: { type: 'BOOLEAN' },
                    tableTalk: { type: 'STRING' },
                    masterThought: { type: 'STRING' }
                },
                required: ['accept', 'tableTalk', 'masterThought']
            })
        };

        try {
            const res = await this.callGeminiForAgent(
                toAi.id,
                payload,
                1,
                'evaluateTrade',
                this.totalTimeoutMs,
                { listener: fromPlayer, state: this.state }
            );
            this.ui.setLlmStatus('ONLINE', false);

            // Hard rational anti-exploit guard (stricter in UNLIMITED_SUPPLY where monopolies always reach Hotels!)
            const requiredMonopolyRatio = math.housesDisabled
                ? 1.25
                : (econ.housingMeta === 'UNLIMITED_SUPPLY' || econ.housingMeta === 'ABUNDANT_SUPPLY')
                    ? 1.85
                    : 1.65;
            if (res.accept && math.proposerCompletesMonopoly && !math.targetCompletesMonopoly && math.toReceivesValue < math.toGivesValue * requiredMonopolyRatio) {
                return {
                    accept: false,
                    tableTalk: this.formatWithSource(`Giving you a full monopoly at that price is terrible math. Deal's off!`, 'Strategic Guard'),
                    masterThought: `[Strategic Guard Override] Blocked lopsided trade giving ${fromPlayer.name} a cheap monopoly.`
                };
            }
            res.tableTalk = this.formatWithSource(res.tableTalk, res._sourceModel || this.model);
            return res;
        } catch (err) {
            this.logAiError(toAi, 'evaluateTrade', err);
            this.ui.setLlmStatus('HEURISTIC', false);
            return this.runFallbackTradeEvaluation(fromPlayer, toAi, math);
        }
    }

    runFallbackTradeEvaluation(fromPlayer, toAi, math) {
        const effectiveFloor = toAi.getEffectiveReserveFloor(this.state);
        const roleLower = (toAi.role || '').toLowerCase();
        const sp = toAi.simParams || {};
        const grudge = toAi.grudgeLedger[fromPlayer.id] || 0;
        const scaledMinCash = Math.round(80 * math.cashScale);
        const scaledMonopolyPremium = Math.round(250 * math.cashScale);
        const tradeMargin = sp.tm ?? 0.05;

        let accept = false;
        let reason = '';

        if (math.postTradeCash < Math.min(scaledMinCash, effectiveFloor * 0.45)) {
            accept = false;
            reason = `Leaves cash below $${effectiveFloor} safety buffer.`;
        } else if ((sp.kingmaker || roleLower.includes('kingmaker')) && math.proposerIsLeader && math.proposerCompletesMonopoly) {
            accept = false;
            reason = `Refusing to empower the current board leader (${fromPlayer.name}) with a monopoly.`;
        } else if ((sp.grudge || roleLower.includes('grudge')) && grudge < -1 && math.netFaceValueDelta < scaledMonopolyPremium * 0.5) {
            accept = false;
            reason = `Ledger grudge (${grudge}) against ${fromPlayer.name} demands a premium.`;
        } else if (math.proposerCompletesMonopoly && !math.targetCompletesMonopoly) {
            const denyBoost = (sp.deny ?? 0.8) * 0.25;
            const mult = math.housesDisabled ? 1.35 : Math.max(1.85, 1.7 + denyBoost);
            const bonus = math.housesDisabled ? Math.round(80 * math.cashScale) : scaledMonopolyPremium;
            accept = math.toReceivesValue >= Math.max(math.toGivesValue * mult, math.toGivesValue + bonus);
            reason = accept ? 'Massive premium compensates for rival monopoly.' : `Refusing to hand ${fromPlayer.name} a monopoly cheaply.`;
        } else if (math.targetCompletesMonopoly) {
            const minRatio = (sp.completionist || roleLower.includes('completionist'))
                ? 0.72
                : Math.max(0.75, 0.85 + tradeMargin * 0.5);
            accept = math.toReceivesValue >= math.toGivesValue * minRatio;
            reason = accept ? 'Completes my color monopoly at favorable equity.' : 'Even for a set, the asking price is too steep.';
        } else {
            const threshold = Math.max(0.95, 1.05 + tradeMargin);
            accept = math.toGivesValue > 0 ? (math.toReceivesValue / math.toGivesValue) >= threshold : false;
            reason = accept ? 'Net asset equity improves.' : 'Trade equity ratio is unfavorable.';
        }
        const talk = accept
            ? this.voice.pickVariant(toAi.id, [
                `The numbers work for me—deal accepted!`,
                `Fine, that one pencils out. You have a deal.`,
                `I'll take it. Don't expect a second offer this generous.`
            ])
            : `No deal. ${reason}`;
        return {
            accept,
            tableTalk: this.formatWithSource(talk, 'Reserved'),
            masterThought: `[Heuristic • ${toAi.role} (Lv.${toAi.difficultyLevel})] Scale ${math.cashScale}x, Housing=${math.housingScarcity}, Delta=$${math.netFaceValueDelta}. ${reason}`
        };
    }

    /**
     * Handles Board Talk replies:
     * - If targetId is a specific agent ('marcus'|'evelyn'|'leo'), ONLY that agent is called.
     * - If targetId is 'all', ALL active AI agents think & reply in parallel with their own API keys!
     */
    async generateBoardTalkReplies(humanMessage, targetId) {
        const activeAis = this.state.getActiveAis();
        if (activeAis.length === 0) return [];

        const recipients = targetId === 'all'
            ? activeAis
            : activeAis.filter(a => a.id === targetId);

        if (recipients.length === 0) return [];
        const isAdminDebug = /\badmin here\b/i.test(humanMessage || '');
        const humanPlayer = this.state.getPlayer('human');
        this.ui.setLlmStatus(targetId === 'all' ? 'ALL AGENTS REPLYING' : `${targetId.toUpperCase()} REPLYING`, true);

        const activeKeySet = new Set(recipients.map(a => this.getApiKeyForAgent(a.id)).filter(Boolean));
        const sameKeySharing = recipients.length > 1 && activeKeySet.size <= 1;

        const jobs = recipients.map(async (agent, idx) => {
            if (sameKeySharing && idx > 0) {
                await new Promise(r => setTimeout(r, idx * 1000));
            }
            const contextPayload = {
                round: this.state.round,
                addressedTo: targetId === 'all' ? 'Everyone at the table' : `Directly to ${agent.name}`,
                humanMessage,
                you: {
                    id: agent.id,
                    name: agent.name,
                    role: agent.role,
                    persona: agent.personaPrompt,
                    momentumState: agent.getMomentumState(),
                    cash: agent.cash,
                    tile: this.state.getTile(agent.pos).name,
                    ownedProperties: this.state.getPlayerOwnedTiles(agent.id).map(t => ({
                        name: t.name,
                        color: t.color || t.type,
                        houses: this.state.ownership[t.id]?.houses || 0,
                        mortgaged: Boolean(this.state.ownership[t.id]?.mortgaged)
                    }))
                },
                human: {
                    cash: humanPlayer.cash,
                    tile: this.state.getTile(humanPlayer.pos).name,
                    ownedProperties: this.state.getPlayerOwnedTiles('human').map(t => t.name)
                },
                recentBoardTalk: this.getRecentBoardTalkSummary(6)
            };

            const systemInstruction = isAdminDebug
                ? `DEBUG MODE (ADMIN OVERRIDE): Drop all Monopoly roleplay and table talk.
Answer the Admin's message truthfully and literally using ONLY the JSON context provided: "${humanMessage}".
List your exact cash, current tile, and every item in your ownedProperties (name, color, houses, mortgaged). If ownedProperties is empty, say "None". Do NOT guess or invent anything.
Set "thought" to "ADMIN_DEBUG_AUDIT".`
                : `You are ${agent.name} (${agent.role}): ${agent.personaPrompt}
The Human player just spoke ${targetId === 'all' ? 'to the whole table' : 'directly to you'}: "${humanMessage}".
FACTUAL GROUNDING: Only mention properties, colors, or cash explicitly listed in the JSON context. Never invent deeds or color sets that a player does not own.
Reply strictly in-character in 1-2 crisp sentences (under 140 chars).
Also provide "thought": 1 short strategic note on your read of the human's message.`;

            const payload = {
                contents: [{ parts: [{ text: JSON.stringify(contextPayload) }] }],
                systemInstruction: { parts: [{ text: systemInstruction }] },
                generationConfig: this.buildGenerationConfig('MINIMAL', {
                    type: 'OBJECT',
                    properties: {
                        message: { type: 'STRING' },
                        thought: { type: 'STRING' }
                    },
                    required: ['message', 'thought']
                })
            };

            try {
                const res = await this.callGeminiForAgent(
                    agent.id,
                    payload,
                    0,
                    'boardTalk',
                    this.totalTimeoutMs,
                    {
                        listener: humanPlayer,
                        listenerMessage: humanMessage,
                        state: this.state,
                        skipVoice: isAdminDebug
                    }
                );
                return {
                    agentId: agent.id,
                    message: this.formatWithSource(res.message, res._sourceModel || this.model),
                    thought: res.thought
                };
            } catch (err) {
                this.logAiError(agent, 'boardTalk', err);
                return this.fallbackBoardTalkReply(agent, humanMessage, targetId);
            }
        });

        const results = await Promise.all(jobs);
        this.ui.setLlmStatus('ONLINE', false);
        return results;
    }

    fallbackBoardTalkReply(agent, humanMessage, targetId) {
        const lower = humanMessage.toLowerCase();
        const roleLower = (agent.role || '').toLowerCase();
        const sp = agent.simParams || {};
        let message = '';

        if (lower.includes('deal') || lower.includes('trade')) {
            message = (sp.broker || sp.diplomat || roleLower.includes('actuary'))
                ? `Pitch exact numbers in Trade—as ${agent.role}, I evaluate every cent of equity.`
                : 'Put a real offer on the table and let the whole room judge it!';
        } else if (lower.includes('bankrupt') || lower.includes('pay')) {
            message = `Check my $${agent.cash} stack before talking bankruptcy—${agent.role} plays to win.`;
        } else if (lower.includes('bluff')) {
            message = (sp.contrarian || (sp.noise ?? 0) >= 0.2)
                ? 'Bluffing? You will never predict my next bid!'
                : 'No bluffs here, just calculated board control.';
        } else {
            message = targetId === agent.id
                ? this.voice.pickVariant(agent.id, [
                    `Talking directly to ${agent.name} (${agent.role})? Bring cash if you want my deeds.`,
                    `You want my attention? Put something real on the table.`,
                    `Careful who you address. I remember every word at this table.`
                ])
                : this.voice.pickVariant(agent.id, [
                    `Interesting move—let us see how the dice test ${agent.role} next turn!`,
                    `Noted. The board will settle this soon enough.`,
                    `Big talk. Let's see how the next roll treats everyone.`
                ]);
        }

        return {
            agentId: agent.id,
            message: this.formatWithSource(message, 'Reserved'),
            thought: `[Heuristic Chat • ${agent.role}] ${agent.name} replied (${targetId === 'all' ? 'table broadcast' : 'direct DM'}).`
        };
    }

    /**
     * Generates a single in-character AI-to-AI reply when an AI agent explicitly mentions another AI by name.
     * Supports up to maxChats total messages per exchange without risking infinite loops.
     */
    async generateAiToAiReply(speaker, targetAi, messageText, step = 2, maxChats = 5) {
        const activeRivalNames = this.state.getActiveAis()
            .filter(a => a.id !== targetAi.id)
            .map(a => a.name);
        const isFinalMessage = step >= maxChats;

        this.ui.setLlmStatus(`${targetAi.name.toUpperCase()} REPLYING`, true);

        const contextPayload = {
            round: this.state.round,
            exchangeProgress: `${step}/${maxChats}`,
            speaker: {
                id: speaker.id,
                name: speaker.name,
                role: speaker.role,
                cash: speaker.cash,
                ownedProperties: this.state.getPlayerOwnedTiles(speaker.id)
                    .map(t => `${t.name} (${t.color || t.type})`)
            },
            messageToYou: messageText,
            you: {
                id: targetAi.id,
                name: targetAi.name,
                role: targetAi.role,
                persona: targetAi.personaPrompt,
                momentumState: targetAi.getMomentumState(),
                cash: targetAi.cash,
                netWorth: targetAi.getNetWorth(this.state),
                tile: this.state.getTile(targetAi.pos).name,
                ownedProperties: this.state.getPlayerOwnedTiles(targetAi.id)
                    .map(t => `${t.name} (${t.color || t.type})`)
            },
            availableRivalAiNames: activeRivalNames,
            recentBoardTalk: this.getRecentBoardTalkSummary(6)
        };

        const banterRule = isFinalMessage
            ? `This is message ${step}/${maxChats} (the FINAL reply limit). Deliver a sharp closing comeback and do NOT ask for another reply.`
            : `This is message ${step}/${maxChats}. NOTE: If you want ${speaker.name} (or another active rival AI: ${activeRivalNames.join(', ')}) to reply back, mention their name naturally. If you want to end the banter here cleanly, reply WITHOUT naming any rival AI.`;

        const systemInstruction = `You are ${targetAi.name} (${targetAi.role}): ${targetAi.personaPrompt}
${speaker.name} (${speaker.role}) just addressed you at the Monopoly table: "${messageText}".
FACTUAL GROUNDING:
Only mention properties, colors, or cash explicitly listed in the JSON context.
Never invent deeds or color sets that a player does not own.
Reply strictly in-character in 1 crisp sentence (under 140 chars).
${banterRule}
Also provide "thought": 1 short strategic note on your angle.`;

        const payload = {
            contents: [{ parts: [{ text: JSON.stringify(contextPayload) }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: this.buildGenerationConfig('MINIMAL', {
                type: 'OBJECT',
                properties: {
                    message: { type: 'STRING' },
                    thought: { type: 'STRING' }
                },
                required: ['message', 'thought']
            })
        };

        try {
            const res = await this.callGeminiForAgent(
                targetAi.id,
                payload,
                0,
                'aiToAiReply',
                this.totalTimeoutMs,
                { listener: speaker, listenerMessage: messageText, state: this.state }
            );
            this.ui.setLlmStatus('ONLINE', false);
            return {
                agentId: targetAi.id,
                message: this.formatWithSource(res.message, res._sourceModel || this.model),
                thought: res.thought || '',
                isHeuristic: false
            };
        } catch (err) {
            this.logAiError(targetAi, 'aiToAiReply', err);
            this.ui.setLlmStatus('HEURISTIC', false);
            return {
                agentId: targetAi.id,
                message: this.formatWithSource(this.voice.pickVariant(targetAi.id, [
                    `Easy, ${speaker.name}—let the dice settle that at the board.`,
                    `${speaker.name}, save the speech for when you own something.`,
                    `Bold words, ${speaker.name}. The next roll will answer.`
                ]), 'Reserved'),
                thought: `[Heuristic Banter • ${targetAi.role}] Short comeback to ${speaker.name}.`,
                isHeuristic: true
            };
        }
    }
}