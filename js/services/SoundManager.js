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
}
