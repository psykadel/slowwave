export class GameLogic {
    constructor(visualEngine, audioEngine) {
        this.visualEngine = visualEngine;
        this.audioEngine = audioEngine;

        // Initial state will now be set by the reset method
        this.state = {}; // Initialize to an empty object or null, reset() will populate it

        this.score = 0;
        this.isGameOver = false;

        this.keys = {
            ArrowUp: false,
            ArrowDown: false,
            ArrowLeft: false,
            ArrowRight: false
        };

        window.addEventListener('keydown', (e) => this.onKeyDown(e));
        window.addEventListener('keyup', (e) => this.onKeyUp(e));

        // Check for debug mode
        const urlParams = new URLSearchParams(window.location.search);
        this.debugMode = urlParams.get('debug') === 'true';
        if (this.debugMode) {
            console.log("DEBUG MODE ACTIVE: Invincibility Enabled");
        }

        // Touch controls
        this.isTouching = false;
        this.targetX = 0;
        this.targetY = 0;

        // Bind methods to ensure 'this' context
        this.handleTouchStart = this.handleTouchStart.bind(this);
        this.handleTouchMove = this.handleTouchMove.bind(this);
        this.handleTouchEnd = this.handleTouchEnd.bind(this);

        // Add passive: false to prevent scrolling while playing
        window.addEventListener('touchstart', this.handleTouchStart, { passive: false });
        window.addEventListener('touchmove', this.handleTouchMove, { passive: false });
        window.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    }

    handleTouchStart(e) {
        if (e.touches.length > 0) {
            this.isTouching = true;
            this.updateTouchTarget(e.touches[0]);
        }
    }

    handleTouchMove(e) {
        if (e.touches.length > 0) {
            e.preventDefault(); // Prevent scrolling
            this.isTouching = true;
            this.updateTouchTarget(e.touches[0]);
        }
    }

    updateTouchTarget(touch) {
        const gameCoords = this.visualEngine.getGameCoordinates(touch.clientX, touch.clientY);
        this.targetX = gameCoords.x;
        this.targetY = gameCoords.y;
    }

    handleTouchEnd(e) {
        this.isTouching = false;
    }

    reset() {
        this.state = {
            playerX: 0,
            playerY: 0,
            speed: 0.3, // Slower start
            rotation: 0
        };
        this.score = 0;
        this.isGameOver = false;
        this.isLevelComplete = false; // New flag for win sequence
        this.startTime = Date.now(); // Track start time for grace period
        document.getElementById('score-display').innerText = '0';
        this.visualEngine.reset();

        // Reset touch state
        this.isTouching = false;
        this.targetX = 0;
        this.targetY = 0;
    }

    onKeyDown(e) {
        if (this.keys.hasOwnProperty(e.code)) {
            this.keys[e.code] = true;
        }
    }

    onKeyUp(e) {
        if (this.keys.hasOwnProperty(e.code)) {
            this.keys[e.code] = false;
        }
    }

    update(audioData) {
        if (this.isGameOver) return;

        // Check for Song End (Win Condition)
        if (!this.isLevelComplete && this.audioEngine.isSongFinished() && Date.now() - this.startTime > 5000) {
            // Wait at least 5 seconds to avoid instant win on start glitch
            this.gameWin();
            return;
        }

        // If level is complete, just update visuals (fly into the void)
        if (this.isLevelComplete) {
            this.state.speed += 0.01; // Warp speed
            this.visualEngine.render(this.state, audioData); // Keep rendering
            return;
        }

        // Movement
        const speed = 0.15;

        // Keyboard Controls
        if (this.keys.ArrowUp) this.state.playerY += speed;
        if (this.keys.ArrowDown) this.state.playerY -= speed;
        if (this.keys.ArrowLeft) this.state.playerX -= speed;
        if (this.keys.ArrowRight) this.state.playerX += speed;

        // Touch Controls (Direct Tracking)
        if (this.isTouching) {
            const lerpFactor = 0.2;
            const dx = this.targetX - this.state.playerX;
            const dy = this.targetY - this.state.playerY;
            this.state.playerX += dx * lerpFactor;
            this.state.playerY += dy * lerpFactor;
        }

        // Bounds
        const limit = 4;
        this.state.playerX = Math.max(-limit, Math.min(limit, this.state.playerX));
        this.state.playerY = Math.max(-limit, Math.min(limit, this.state.playerY));

        // Speed increase over time
        this.state.speed += 0.0002;

        // Camera/World Rotation
        this.state.rotation = this.state.speed * 0.5;

        // Update Progress Bar
        const duration = this.audioEngine.getProgress();
        if (duration > 0) {
            const elapsed = (Date.now() - this.startTime) / 1000;
            const progress = Math.min(100, (elapsed / duration) * 100);
            document.getElementById('progress-bar').style.width = `${progress}%`;
        }

        // Collision Check (Collection Logic)
        const hitObstacle = this.visualEngine.checkCollisions();

        if (hitObstacle) {
            const points = hitObstacle.points || 50;
            this.score += points;

            const scoreDisplay = document.getElementById('score-display');
            scoreDisplay.innerText = `DATA: ${this.score}`;

            scoreDisplay.style.textShadow = `0 0 30px ${hitObstacle.type === 'blue' ? '#00ffff' : '#ff0044'}`;
            setTimeout(() => scoreDisplay.style.textShadow = '', 200);

            this.visualEngine.triggerCollectionEffect(hitObstacle);
            this.visualEngine.obstacleManager.removeObstacle(hitObstacle);
        }
    }

    gameWin() {
        if (this.isLevelComplete || this.isGameOver) return; // Prevent multiple calls
        this.isLevelComplete = true;

        // 1. Trigger Visual Sequence
        this.visualEngine.triggerWinSequence();

        // 2. Stop Audio
        this.audioEngine.stop();

        // 3. Delay UI to let the effect breathe (2.5 seconds)
        setTimeout(() => {
            this.isGameOver = true; // This will trigger main.js to show UI
        }, 2500);
    }
}
