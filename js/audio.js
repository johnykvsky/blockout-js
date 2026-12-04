/**
 * BlockOut JS - Web Audio Sound Effects Manager
 * Prefetches raw WAV buffers immediately on startup and decodes on AudioContext init.
 */

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.rawBuffers = {};
        this.buffers = {};
        this.enabled = true;
        this.volume = 0.8;
        this.gainNode = null;
        this.initialized = false;

        this.soundFiles = {
            step: 'assets/sounds/blub.wav',
            rotate: 'assets/sounds/wozz.wav',
            drop: 'assets/sounds/tchh.wav',
            line: 'assets/sounds/line.wav',
            line2: 'assets/sounds/line2.wav',
            empty: 'assets/sounds/empty.wav',
            empty2: 'assets/sounds/empty2.wav',
            hit: 'assets/sounds/hit.wav',
            level: 'assets/sounds/level.wav',
            level2: 'assets/sounds/level2.wav',
            gameOver: 'assets/sounds/welldone.wav',
            gameOver2: 'assets/sounds/welldone2.wav'
        };

        // Start fetching raw audio files immediately so first user interaction has zero delay
        this.prefetchAllSounds();
    }

    async prefetchSound(name, url) {
        try {
            const resp = await fetch(url);
            if (!resp.ok) {
                throw new Error(`HTTP ${resp.status}`);
            }
            const arrayBuffer = await resp.arrayBuffer();
            this.rawBuffers[name] = arrayBuffer;

            if (this.ctx && !this.buffers[name]) {
                await this._decode(name, arrayBuffer);
            }
        } catch (e) {
            console.warn(`Failed to fetch audio: ${url}`, e);
        }
    }

    prefetchAllSounds() {
        for (const [name, url] of Object.entries(this.soundFiles)) {
            this.prefetchSound(name, url);
        }
    }

    async _decode(name, arrayBuffer) {
        if (!this.ctx || !arrayBuffer) return;
        try {
            // Slice a copy so decodeAudioData never detaches cached raw buffer if retried
            const copy = arrayBuffer.slice(0);
            this.buffers[name] = await this.ctx.decodeAudioData(copy);
        } catch (e) {
            console.warn(`Failed to decode audio: ${name}`, e);
        }
    }

    init() {
        if (this.initialized) return;
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.ctx = new AudioContext();
                this.gainNode = this.ctx.createGain();
                this.gainNode.gain.value = this.volume;
                this.gainNode.connect(this.ctx.destination);

                // Decode any already-prefetched sounds immediately
                for (const [name, raw] of Object.entries(this.rawBuffers)) {
                    if (!this.buffers[name]) {
                        this._decode(name, raw);
                    }
                }
            }
            this.initialized = true;
        } catch (e) {
            console.warn('Web Audio API not supported', e);
        }
    }

    resume() {
        if (!this.initialized) {
            this.init();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    playSound(name) {
        if (!this.enabled) return;
        this.resume();
        if (!this.ctx || !this.buffers[name]) return;

        try {
            const source = this.ctx.createBufferSource();
            source.buffer = this.buffers[name];
            source.connect(this.gainNode);
            source.start(0);
        } catch (_) {
            // Ignore minor audio dispatch errors
        }
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, vol));
        if (this.gainNode) {
            this.gainNode.gain.value = this.volume;
        }
    }

    setEnabled(enabled) {
        this.enabled = !!enabled;
    }

    playStep() { this.playSound('step'); }
    playRotate() { this.playSound('rotate'); }
    playDrop() { this.playSound('drop'); }
    playLine(multi = false) { this.playSound(multi && this.buffers.line2 ? 'line2' : 'line'); }
    playEmpty(special = false) { this.playSound(special && this.buffers.empty2 ? 'empty2' : 'empty'); }
    playHit() { this.playSound('hit'); }
    playLevel(high = false) { this.playSound(high && this.buffers.level2 ? 'level2' : 'level'); }
    playGameOver(isRecord = false) { this.playSound(isRecord && this.buffers.gameOver2 ? 'gameOver2' : 'gameOver'); }
}
