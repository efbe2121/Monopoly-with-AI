/**
 * Web Audio API synthesizer for zero-dependency game sound effects.
 */
export class SoundManager {
    constructor() {
        this.enabled = true;
        this.audioCtx = null;
    }

    playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.08) {
        if (!this.enabled) return;
        try {
            if (!this.audioCtx) {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return;
                this.audioCtx = new Ctx();
            }
            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume();
            }
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
            gain.gain.setValueAtTime(gainVal, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start();
            osc.stop(this.audioCtx.currentTime + duration);
        } catch {
            // Ignore audio restrictions before user gesture
        }
    }

    playDice() {
        this.playTone(280, 0.07, 'triangle', 0.09);
        setTimeout(() => this.playTone(360, 0.07, 'triangle', 0.09), 70);
        setTimeout(() => this.playTone(440, 0.1, 'triangle', 0.09), 140);
    }

    playCoin() {
        this.playTone(880, 0.09, 'sine', 0.08);
        setTimeout(() => this.playTone(1174.66, 0.18, 'sine', 0.09), 80);
    }

    playAlert() {
        this.playTone(220, 0.15, 'sawtooth', 0.06);
        setTimeout(() => this.playTone(180, 0.22, 'sawtooth', 0.06), 120);
    }

    playChat() {
        this.playTone(660, 0.08, 'sine', 0.05);
        setTimeout(() => this.playTone(880, 0.11, 'sine', 0.05), 70);
    }

    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    /**
     * Ensures an active AudioContext or returns null if disabled/unsupported.
     */
    getContext() {
        if (!this.enabled) return null;
        try {
            if (!this.audioCtx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return null;
                this.audioCtx = new AudioCtx();
            }
            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume();
            }
            return this.audioCtx;
        } catch {
            return null;
        }
    }

    /**
     * Synthesized sweeping police siren + heavy metallic cell-door clang.
     */
    playPoliceSirenAndSlam() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        // Two-cycle wailing siren
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.34);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.68);
        osc.frequency.exponentialRampToValueAtTime(980, now + 1.02);
        osc.frequency.exponentialRampToValueAtTime(500, now + 1.38);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1900, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.065, now + 0.06);
        gain.gain.setValueAtTime(0.06, now + 1.15);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.48);

        // Heavy metallic jail-door slam timed with bar drop (~0.26s)
        const slamAt = now + 0.26;
        const freqs = [110, 207, 342, 518];
        freqs.forEach((f, idx) => {
            const mOsc = ctx.createOscillator();
            const mGain = ctx.createGain();
            mOsc.type = idx % 2 === 0 ? 'square' : 'triangle';
            mOsc.frequency.setValueAtTime(f, slamAt);
            mOsc.frequency.exponentialRampToValueAtTime(f * 0.72, slamAt + 0.36);

            mGain.gain.setValueAtTime(0.001, slamAt);
            mGain.gain.linearRampToValueAtTime(0.08 / (idx + 1), slamAt + 0.01);
            mGain.gain.exponentialRampToValueAtTime(0.001, slamAt + 0.38);

            mOsc.connect(mGain);
            mGain.connect(ctx.destination);
            mOsc.start(slamAt);
            mOsc.stop(slamAt + 0.4);
        });
    }

    /**
     * Soft paper whoosh + Profit chime / Movement shimmer / Tax sting on 3D card flip.
     */
    playCardFlip(category = 'Profit') {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        // Soft filtered noise whoosh for the physical card flip
        const bufLen = Math.floor(ctx.sampleRate * 0.16);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(900, now);
        bp.frequency.exponentialRampToValueAtTime(2400, now + 0.15);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.07, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(now);

        // Reveal sting/chime timed with flip halfway point (+0.26s)
        const revealAt = now + 0.26;
        if (category === 'Tax') {
            [310, 233].forEach((freq, idx) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(freq, revealAt + idx * 0.11);
                g.gain.setValueAtTime(0.055, revealAt + idx * 0.11);
                g.gain.exponentialRampToValueAtTime(0.001, revealAt + idx * 0.11 + 0.2);
                o.connect(g);
                g.connect(ctx.destination);
                o.start(revealAt + idx * 0.11);
                o.stop(revealAt + idx * 0.11 + 0.22);
            });
        } else if (category === 'Movement') {
            [523, 659, 784].forEach((freq, idx) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'triangle';
                o.frequency.setValueAtTime(freq, revealAt + idx * 0.065);
                g.gain.setValueAtTime(0.055, revealAt + idx * 0.065);
                g.gain.exponentialRampToValueAtTime(0.001, revealAt + idx * 0.065 + 0.16);
                o.connect(g);
                g.connect(ctx.destination);
                o.start(revealAt + idx * 0.065);
                o.stop(revealAt + idx * 0.065 + 0.18);
            });
        } else {
            // Profit / Positive chime
            [659, 880, 1175].forEach((freq, idx) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'sine';
                o.frequency.setValueAtTime(freq, revealAt + idx * 0.06);
                g.gain.setValueAtTime(0.065, revealAt + idx * 0.06);
                g.gain.exponentialRampToValueAtTime(0.001, revealAt + idx * 0.06 + 0.2);
                o.connect(g);
                g.connect(ctx.destination);
                o.start(revealAt + idx * 0.06);
                o.stop(revealAt + idx * 0.06 + 0.22);
            });
        }
    }

    /**
     * Bright ascending fanfare for GO Salary (+$200 / +$400).
     */
    playGoSalary() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
        notes.forEach((freq, idx) => {
            const t = now + idx * 0.07;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.085, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.24);
        });
    }

    /**
     * Crisp two-note cash register chime for Pay Day (+$200) and Dividends.
     */
    playPayDay() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [987.77, 1318.51].forEach((freq, idx) => { // B5 -> E6
            const t = now + idx * 0.085;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.09, t + 0.01);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.3);
        });
    }

    /**
     * Wooden thud for House construction.
     */
    playBuildHouse() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(68, now + 0.13);
        g.gain.setValueAtTime(0.13, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
    }

    /**
     * Rich brass chord for Hotel upgrade.
     */
    playBuildHotel() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [261.63, 329.63, 392.0, 523.25].forEach(freq => {
            const osc = ctx.createOscillator();
            const flt = ctx.createBiquadFilter();
            const g = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, now);
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(1400, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.04, now + 0.04);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            osc.connect(flt);
            flt.connect(g);
            g.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.45);
        });
    }

    /**
     * Crisp tick for each Bank Auction bid.
     */
    playAuctionTick() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.045);
        g.gain.setValueAtTime(0.06, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
    }

    /**
     * Double gavel bang when Auction property is sold.
     */
    playAuctionGavel() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [0, 0.14].forEach(offset => {
            const t = now + offset;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(210, t);
            osc.frequency.exponentialRampToValueAtTime(72, t + 0.11);
            g.gain.setValueAtTime(0.14, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.13);
        });
    }

    /**
     * Bright coin cascade when Rent is collected.
     */
    playRentCollected() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [880, 1174.66, 1396.91, 1760].forEach((freq, idx) => {
            const t = now + idx * 0.05;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.065, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.2);
        });
    }

    /**
     * Sharp paying sting when Rent, Tax, Fine, or Fee is paid.
     */
    playRentOrTaxPaid() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [392, 293.66].forEach((freq, idx) => {
            const t = now + idx * 0.09;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t);
            const flt = ctx.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(1100, t);
            g.gain.setValueAtTime(0.055, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
            osc.connect(flt);
            flt.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.18);
        });
    }

    /**
     * Warm handshake major-7 chord when Trade is accepted.
     */
    playTradeAccepted() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [349.23, 440, 523.25, 659.25].forEach((freq, idx) => {
            const t = now + idx * 0.04;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.06, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.4);
        });
    }

    /**
     * Dramatic descending drop when a player goes Bankrupt.
     */
    playBankruptcy() {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [293.66, 261.63, 220, 146.83].forEach((freq, idx) => {
            const t = now + idx * 0.14;
            const osc = ctx.createOscillator();
            const flt = ctx.createBiquadFilter();
            const g = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t);
            if (idx === 3) osc.frequency.exponentialRampToValueAtTime(92, t + 0.35);
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(760, t);
            g.gain.setValueAtTime(0.07, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + (idx === 3 ? 0.38 : 0.15));
            osc.connect(flt);
            flt.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + (idx === 3 ? 0.4 : 0.17));
        });
    }
}
