
import * as THREE from 'three';
import { AudioEngine } from './AudioEngine.js?v=4';
import { VisualEngine } from './VisualEngine.js?v=4';
import { GameLogic } from './GameLogic.js?v=4';

class Slowwave {
    constructor() {
        this.audioEngine = new AudioEngine();
        this.visualEngine = new VisualEngine();
        this.gameLogic = new GameLogic(this.visualEngine, this.audioEngine);

        this.isGameActive = false;
        this.bindUI();
        this.animate = this.animate.bind(this);

        // Start animation loop immediately for background
        this.animate();
    }

    bindUI() {
        const startBtn = document.getElementById('start-btn');
        const restartBtn = document.getElementById('restart-btn');
        const startScreen = document.getElementById('start-screen');
        const gameOverScreen = document.getElementById('game-over-screen');
        const scoreDisplay = document.getElementById('score-display');

        startBtn.addEventListener('click', async () => {
            // Prevent double-clicking
            if (startBtn.disabled) return;
            startBtn.disabled = true;
            startBtn.style.opacity = '0.5';
            startBtn.style.cursor = 'not-allowed';

            try {
                // Force a timeout on the UI side as well
                const initPromise = this.audioEngine.init();
                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error("Initialization timeout")), 8000)
                );

                await Promise.race([initPromise, timeoutPromise]);

            } catch (e) {
                console.error("Initialization warning:", e);
                // Proceed anyway
            } finally {
                startScreen.classList.add('hidden');
                scoreDisplay.style.opacity = 1;
                this.startGame();
            }
        });

        restartBtn.addEventListener('click', () => {
            gameOverScreen.classList.remove('visible');
            this.startGame();
        });
    }

    startGame() {
        this.isGameActive = true;
        this.gameLogic.reset();
        this.audioEngine.start();
    }

    gameOver() {
        try {
            console.log("gameOver() called", {
                isGameActive: this.isGameActive,
                isLevelComplete: this.gameLogic.isLevelComplete,
                score: this.gameLogic.score
            });

            this.isGameActive = false;
            this.audioEngine.stop();

            const gameOverScreen = document.getElementById('game-over-screen');
            if (!gameOverScreen) {
                console.error("game-over-screen element not found!");
                return;
            }

            // Trigger reflow to enable transition
            void gameOverScreen.offsetWidth;

            // Add visible class for fade-in
            gameOverScreen.classList.add('visible');

            // Determine if Win or Loss
            const title = gameOverScreen.querySelector('h1');
            const restartBtn = document.getElementById('restart-btn');
            const finalScore = document.getElementById('final-score');

            if (!title || !restartBtn || !finalScore) {
                console.error("Missing game-over screen elements", { title, restartBtn, finalScore });
                return;
            }

            if (this.gameLogic.isLevelComplete) {
                title.innerText = "UPLOAD COMPLETE";
                title.setAttribute('data-text', "UPLOAD COMPLETE");
                restartBtn.innerText = "REPLAY TRACK";
            } else {
                title.innerText = "DISCONNECTED";
                title.setAttribute('data-text', "DISCONNECTED");
                restartBtn.innerText = "RECONNECT";
            }

            finalScore.innerText = `DATA COLLECTED: ${Math.floor(this.gameLogic.score)}`;
            console.log("gameOver() completed successfully");
        } catch (error) {
            console.error("Error in gameOver():", error);
            throw error; // Re-throw so the main error handler can catch it
        }
    }

    animate() {
        requestAnimationFrame(this.animate);

        try {
            let audioData;
            let gameState;

            if (this.isGameActive) {
                audioData = this.audioEngine.getAudioData();
                this.gameLogic.update(audioData);
                gameState = this.gameLogic.state;

                if (this.gameLogic.isGameOver) {
                    this.gameOver();
                }
            } else if (this.gameLogic.isLevelComplete && !this.gameLogic.isGameOver) {
                // Win sequence in progress - keep rendering with current state
                audioData = { bass: 0, mid: 0, high: 0, raw: [] };
                gameState = this.gameLogic.state; // Use the current game state (warp speed)
            } else {
                // Idle / Background Mode
                audioData = { bass: 0, mid: 0, high: 0, raw: [] };
                // Simulate slow movement
                gameState = {
                    playerX: Math.sin(Date.now() * 0.001) * 2,
                    playerY: Math.cos(Date.now() * 0.0013) * 2,
                    speed: 0.5,
                    rotation: 0
                };
            }

            this.visualEngine.render(gameState, audioData);
        } catch (e) {
            console.error("Game Loop Error:", e);
            this.isGameActive = false; // Stop game to prevent spam

            // Display error to user for debugging
            const startScreen = document.getElementById('start-screen');
            startScreen.classList.remove('hidden');
            const subtitle = startScreen.querySelector('.subtitle');
            if (subtitle) {
                subtitle.innerText = "ERROR: " + e.message;
                subtitle.style.color = "red";
            }
        }
    }
}

new Slowwave();
