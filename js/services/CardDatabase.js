/**
 * Loads Chance and Community Chest card databases for both Classic (16+16)
 * and World Edition (32+32) from external JSON files.
 */
export class CardDatabase {
    constructor() {
        this.decks = {
            classic: { chance: [], chest: [] },
            world: { chance: [], chest: [] }
        };
        this.chanceCards = [];
        this.chestCards = [];
        this.loaded = false;
        this.loadError = null;
    }

    async load() {
        try {
            const [chanceRes, chestRes, wChanceRes, wChestRes] = await Promise.all([
                fetch('./data/chance.json'),
                fetch('./data/chest.json'),
                fetch('./data/world_chance.json').catch(() => null),
                fetch('./data/world_chest.json').catch(() => null)
            ]);
            if (!chanceRes.ok || !chestRes.ok) {
                throw new Error(`Failed to fetch Classic card JSON databases (HTTP ${chanceRes.status} / ${chestRes.status})`);
            }
            this.decks.classic.chance = await chanceRes.json();
            this.decks.classic.chest = await chestRes.json();
            this.chanceCards = this.decks.classic.chance;
            this.chestCards = this.decks.classic.chest;

            if (wChanceRes?.ok && wChestRes?.ok) {
                this.decks.world.chance = await wChanceRes.json();
                this.decks.world.chest = await wChestRes.json();
            } else {
                console.warn('[CardDatabase] world_chance.json / world_chest.json not found — World mode will fall back to classic cards.');
                this.decks.world.chance = this.decks.classic.chance;
                this.decks.world.chest = this.decks.classic.chest;
            }

            this.loaded = true;
            this.loadError = null;
        } catch (err) {
            this.loadError = err.message || 'Unable to fetch chance/chest JSON files';
            console.error('[CardDatabase]', err);
            throw err;
        }
    }

    drawRandom(deckType, deckMode = 'classic') {
        const mode = deckMode === 'world' ? 'world' : 'classic';
        const bucket = this.decks[mode] || this.decks.classic;
        const pool = deckType === 'chest' ? bucket.chest : bucket.chance;
        if (!pool || pool.length === 0) return null;
        const index = Math.floor(Math.random() * pool.length);
        return pool[index];
    }
}