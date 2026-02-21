import * as Tone from 'tone';

export class AudioEngine {
    constructor() {
        this.analyser = new Tone.Analyser("fft", 256);
        this.waveform = new Tone.Waveform(256); // Add waveform analyser
        this.player = null;
        this.isInitialized = false;
    }

    async init() {
        if (this.isInitialized) return;

        console.log("Starting Audio Engine...");

        // 1. Start Audio Context (Must be first)
        try {
            await Promise.race([
                Tone.start(),
                new Promise((_, reject) => setTimeout(() => reject(new Error("Tone.start timeout")), 2000))
            ]);
            console.log("Audio Context Started");
        } catch (e) {
            console.warn("Tone.start failed or timed out", e);
            // Continue anyway, browser might have auto-started or we can try again later
        }

        // 2. Load Audio Buffer
        console.log("Loading Audio...");
        try {
            await this.loadAudio("music/slowwave.mp3");
            console.log("Audio Loaded");
        } catch (e) {
            console.error("Audio Load Failed", e);
            // Create a dummy player so the game doesn't crash
            this.createDummyPlayer();
        }

        this.isInitialized = true;
    }

    loadAudio(url) {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error("Audio load timeout"));
            }, 5000); // 5 second timeout for loading

            this.player = new Tone.Player({
                url: url,
                loop: false, // GAME ENDS ON SONG END
                autostart: false,
                onload: () => {
                    clearTimeout(timeout);
                    this.player.connect(this.analyser);
                    this.player.connect(this.waveform); // Connect to waveform
                    this.player.toDestination();
                    resolve();
                },
                onstop: () => {
                    // This might trigger on manual stop too, so we need to be careful
                    // But for now, we can check player state in GameLogic
                },
                onerror: (e) => {
                    clearTimeout(timeout);
                    reject(e);
                }
            });
        });
    }

    isSongFinished() {
        if (!this.isInitialized || !this.player) return false;
        // If player is loaded, started, but state is 'stopped', song is done
        // Tone.Player.state returns 'started' or 'stopped'
        return this.player.loaded && this.player.state === 'stopped';
    }

    getProgress() {
        if (!this.isInitialized || !this.player || !this.player.loaded) return 0;

        // Safety check for buffer (needed for dummy player or if loading failed weirdly)
        if (!this.player.buffer) return 0;

        return this.player.buffer.duration;
    }

    createDummyPlayer() {
        // Fallback oscillator if mp3 fails
        console.log("Creating fallback audio...");
        const osc = new Tone.Oscillator().toDestination();
        // Mock the player interface
        this.player = {
            start: () => osc.start(),
            stop: () => osc.stop(),
            loaded: true,
            state: 'started', // Mock state
            buffer: { duration: 60 } // Mock duration (1 minute)
        };
        // Connect osc to analyser so visuals still work (somewhat)
        osc.connect(this.analyser);
        osc.connect(this.waveform);
    }

    async start() {
        if (this.isInitialized && this.player && this.player.loaded) {
            // Ensure context is running (sometimes it suspends)
            if (Tone.context.state !== 'running') {
                console.log("Resuming Audio Context...");
                await Tone.context.resume();
            }

            console.log("Starting Player...");
            this.player.start();
        } else {
            console.warn("Cannot start audio: Not initialized or player not loaded");
        }
    }

    stop() {
        if (this.isInitialized) {
            this.player.stop();
        }
    }

    getAudioData() {
        if (!this.isInitialized) return { bass: 0, mid: 0, high: 0, waveform: [] };

        const values = this.analyser.getValue();
        const bass = this.getAverage(values, 0, 5);
        const mid = this.getAverage(values, 6, 15);
        const high = this.getAverage(values, 16, 50);

        const wave = this.waveform.getValue(); // Get waveform data

        // Normalize (FFT values are in dB, usually -100 to 0)
        // We want 0 to 1 range for visuals
        return {
            bass: Math.max(0, (bass + 100) / 50),
            mid: Math.max(0, (mid + 100) / 50),
            high: Math.max(0, (high + 100) / 50),
            waveform: wave // Array of -1 to 1 values
        };
    }
    getAverage(values, start, end) {
        let sum = 0;
        for (let i = start; i < end; i++) {
            sum += values[i];
        }
        return sum / (end - start);
    }
}
