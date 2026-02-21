import * as THREE from 'three';
import { EffectComposer, RenderPass, BloomEffect, EffectPass, ChromaticAberrationEffect, ScanlineEffect, VignetteEffect } from 'postprocessing';
import { Tunnel } from './Tunnel.js?v=4';
import { ObstacleManager } from './ObstacleManager.js?v=4';
import { ParticleSystem } from './ParticleSystem.js?v=4';
import { SpectrumBorder } from './SpectrumBorder.js?v=4';

export class VisualEngine {
    constructor() {
        this.container = document.getElementById('canvas-container');

        // Scene Setup
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x000000, 0.02);

        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.z = 5;

        this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.container.appendChild(this.renderer.domElement);

        // Objects
        this.tunnel = new Tunnel(this.scene);
        this.playerMesh = this.createPlayer();
        this.scene.add(this.playerMesh);

        this.obstacleManager = new ObstacleManager(this.scene);
        this.particleSystem = new ParticleSystem(this.scene);

        // Spectrum Border (HUD)
        this.scene.add(this.camera); // Ensure camera is in scene for children to render
        this.spectrumBorder = new SpectrumBorder(this.camera);

        // Post Processing
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));

        // Balanced Post-Processing for Clarity
        this.bloom = new BloomEffect({
            intensity: 0.8, // Further reduced from 1.5 for clarity
            luminanceThreshold: 0.3, // Higher threshold = only brightest elements bloom
            luminanceSmoothing: 0.5,
            mipmapBlur: true
        });

        this.chromaticAberration = new ChromaticAberrationEffect({
            offset: new THREE.Vector2(0.003, 0.003) // Was 0.001, now 3x stronger
        });

        const scanlines = new ScanlineEffect({ density: 2.0, opacity: 0.5 }); // Intensified
        const vignette = new VignetteEffect({ eskil: false, offset: 0.05, darkness: 0.7 }); // Darker vignette

        this.composer.addPass(new EffectPass(this.camera, this.bloom, this.chromaticAberration, scanlines, vignette));

        // Resize Handler
        window.addEventListener('resize', () => this.onResize());

        this.clock = new THREE.Clock();
    }

    createPlayer() {
        const group = new THREE.Group();

        // Scale down entire player for more compact size
        group.scale.set(0.5, 0.5, 0.5);

        // PSYCHEDELIC CORE with Rainbow Shader
        const coreGeo = new THREE.IcosahedronGeometry(0.5, 1);
        const coreMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uBass: { value: 0 },
                uHigh: { value: 0 }
            },
            vertexShader: `
                varying vec3 vPosition;
                varying vec3 vNormal;
                uniform float uTime;
                uniform float uBass;
                
                void main() {
                    vPosition = position;
                    vNormal = normal;
                    
                    // Ripple displacement
                    vec3 pos = position;
                    float ripple = sin(position.x * 5.0 + uTime * 3.0) * 
                                   cos(position.y * 5.0 + uTime * 2.0) * 
                                   sin(position.z * 5.0 + uTime * 4.0);
                    pos += normal * ripple * 0.1 * (1.0 + uBass * 0.5);
                    
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                }
            `,
            fragmentShader: `
                varying vec3 vPosition;
                varying vec3 vNormal;
                uniform float uTime;
                uniform float uBass;
                uniform float uHigh;
                
                vec3 hsv2rgb(vec3 c) {
                    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
                }
                
                void main() {
                    // Rainbow cycling based on position and time
                    float hue = fract(
                        vPosition.x * 0.5 + 
                        vPosition.y * 0.5 + 
                        vPosition.z * 0.5 + 
                        uTime * 0.3
                    );
                    
                    // Saturation and brightness pulse
                    float sat = 1.0;
                    float val = 0.8 + uBass * 0.5 + uHigh * 0.3;
                    
                    vec3 color = hsv2rgb(vec3(hue, sat, val));
                    
                    // Edge glow
                    float fresnel = pow(1.0 - abs(dot(vNormal, vec3(0, 0, 1))), 3.0);
                    color += fresnel * vec3(1.0) * 0.5;
                    
                    gl_FragColor = vec4(color, 1.0);
                }
            `,
            side: THREE.DoubleSide
        });
        this.coreMesh = new THREE.Mesh(coreGeo, coreMat);
        this.coreMaterial = coreMat; // Save reference for animation
        group.add(this.coreMesh);

        // Multiple Rainbow Rings at different angles and sizes
        this.playerRings = [];
        const ringConfigs = [
            { radius: 0.7, tube: 0.04, rotation: [0, 0, 0], speed: 2 },
            { radius: 0.9, tube: 0.03, rotation: [Math.PI / 2, 0, 0], speed: -3 },
            { radius: 1.1, tube: 0.02, rotation: [0, Math.PI / 2, 0], speed: 1.5 },
            { radius: 1.3, tube: 0.025, rotation: [Math.PI / 4, Math.PI / 4, 0], speed: -2 },
            { radius: 1.5, tube: 0.02, rotation: [0, Math.PI / 4, Math.PI / 4], speed: 2.5 }
        ];

        ringConfigs.forEach((config, i) => {
            const ringGeo = new THREE.TorusGeometry(config.radius, config.tube, 16, 100);
            const ringMat = new THREE.ShaderMaterial({
                uniforms: {
                    uTime: { value: 0 },
                    uOffset: { value: i * 0.2 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    varying vec2 vUv;
                    uniform float uTime;
                    uniform float uOffset;
                    
                    vec3 hsv2rgb(vec3 c) {
                        vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                        vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                        return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
                    }
                    
                    void main() {
                        float hue = fract(vUv.x + uTime * 0.2 + uOffset);
                        vec3 color = hsv2rgb(vec3(hue, 1.0, 1.0));
                        gl_FragColor = vec4(color, 1.0);
                    }
                `,
                side: THREE.DoubleSide
            });

            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.set(config.rotation[0], config.rotation[1], config.rotation[2]);
            ring.userData.rotationSpeed = config.speed;
            ring.userData.material = ringMat;
            this.playerRings.push(ring);
            group.add(ring);
        });

        // Subtle Point Light (Rainbow cycling) - Reduced for player core visibility
        const light = new THREE.PointLight(0xffffff, 2.5, 15); // Further reduced for better visibility of psychedelic details
        this.playerLight = light;
        group.add(light);

        // Particle Aura (orbiting particles)
        const auraCount = 200;
        const auraGeo = new THREE.BufferGeometry();
        const auraPositions = new Float32Array(auraCount * 3);

        for (let i = 0; i < auraCount; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI * 2;
            const radius = 1.5 + Math.random() * 0.5;

            auraPositions[i * 3] = Math.sin(theta) * Math.cos(phi) * radius;
            auraPositions[i * 3 + 1] = Math.sin(theta) * Math.sin(phi) * radius;
            auraPositions[i * 3 + 2] = Math.cos(theta) * radius;
        }

        auraGeo.setAttribute('position', new THREE.BufferAttribute(auraPositions, 3));

        const auraMat = new THREE.PointsMaterial({
            size: 0.15, // Was 0.08, almost 2x bigger
            color: 0xffffff,
            transparent: true,
            opacity: 0.35, // Further reduced for player core clarity
            blending: THREE.AdditiveBlending
        });

        this.playerAura = new THREE.Points(auraGeo, auraMat);
        this.playerAura.userData.time = 0;
        group.add(this.playerAura);

        // ENHANCED Trajectory Beam (Rainbow animated, thicker, more visible)
        const beamGeo = new THREE.CylinderGeometry(0.12, 0.18, 50, 12, 1, true); // Thicker and widens toward front
        beamGeo.rotateX(-Math.PI / 2);
        const beamMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uPulse: { value: 0 } // For audio-reactive pulsing
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                uniform float uTime;
                uniform float uPulse;
                
                vec3 hsv2rgb(vec3 c) {
                    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
                }
                
                void main() {
                    // Faster color cycling and more stripes for vibrancy
                    float hue = fract(vUv.y * 3.0 - uTime * 0.8);
                    vec3 color = hsv2rgb(vec3(hue, 1.0, 1.0));
                    
                    // Brighter and with pulsing
                    float alpha = (0.5 + uPulse * 0.3) * (1.0 - vUv.y * 0.5); // Brighter base + pulse
                    
                    // Add animated stripes for more vibe
                    float stripe = sin(vUv.y * 20.0 - uTime * 5.0) * 0.5 + 0.5;
                    alpha *= 0.8 + stripe * 0.4;
                    
                    gl_FragColor = vec4(color, alpha);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
        });
        this.beam = new THREE.Mesh(beamGeo, beamMat);
        this.beam.position.z = -25;
        this.beamMaterial = beamMat;
        group.add(this.beam);

        return group;
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.composer.setSize(window.innerWidth, window.innerHeight);
    }

    reset() {
        this.obstacleManager.reset();
        this.trailPoints = [];
        this.engineParticles = [];
    }

    render(gameState, audioData) {
        const deltaTime = this.clock.getDelta();

        // Update Player Visuals
        this.playerMesh.position.x = gameState.playerX;
        this.playerMesh.position.y = gameState.playerY;

        const time = this.clock.getElapsedTime();

        // **PSYCHEDELIC CORE ANIMATION**
        // Update core shader uniforms
        this.coreMaterial.uniforms.uTime.value = time;
        this.coreMaterial.uniforms.uBass.value = audioData.bass;
        this.coreMaterial.uniforms.uHigh.value = audioData.high;

        // Spin core rapidly
        this.coreMesh.rotation.x += 0.05 + audioData.high * 0.1;
        this.coreMesh.rotation.y += 0.08 + audioData.bass * 0.1;

        // Pulse core size
        const coreScale = 1.0 + audioData.bass * 0.3;
        this.coreMesh.scale.set(coreScale, coreScale, coreScale);

        // **RAINBOW RINGS ANIMATION**
        this.playerRings.forEach((ring, i) => {
            // Update ring shader time
            ring.userData.material.uniforms.uTime.value = time;

            // Rotate each ring at different speeds
            const speed = ring.userData.rotationSpeed;
            ring.rotation.x += speed * deltaTime + audioData.high * 0.05;
            ring.rotation.y += speed * deltaTime * 0.5 + audioData.mid * 0.05;
            ring.rotation.z += speed * deltaTime * 0.3;

            // Pulse sizes slightly
            const ringScale = 1.0 + audioData.bass * 0.15;
            ring.scale.set(ringScale, ringScale, ringScale);
        });

        // **PARTICLE AURA ANIMATION**
        this.playerAura.userData.time += deltaTime * 2.0;
        this.playerAura.rotation.y += deltaTime * 0.5;
        this.playerAura.rotation.x += deltaTime * 0.3;

        // Swirl particles
        const positions = this.playerAura.geometry.attributes.position.array;
        for (let i = 0; i < positions.length / 3; i++) {
            const theta = this.playerAura.userData.time + i * 0.1;
            const radius = 1.5 + Math.sin(i * 0.5 + time) * 0.3;

            const x = positions[i * 3];
            const y = positions[i * 3 + 1];
            const z = positions[i * 3 + 2];

            // Rotate around player
            const angle = theta * 0.5;
            positions[i * 3] = x * Math.cos(angle) - z * Math.sin(angle);
            positions[i * 3 + 2] = x * Math.sin(angle) + z * Math.cos(angle);
        }
        this.playerAura.geometry.attributes.position.needsUpdate = true;

        // Pulse aura particles
        this.playerAura.material.size = 0.08 + audioData.bass * 0.1;

        // **BEAM ANIMATION** - Enhanced trajectory visibility
        this.beamMaterial.uniforms.uTime.value = time;
        this.beamMaterial.uniforms.uPulse.value = audioData.bass + audioData.mid * 0.5; // Audio-reactive pulsing

        // **PLAYER LIGHT - Rainbow Cycle** - Further reduced for core visibility
        const hue = (time * 0.2) % 1.0;
        this.playerLight.color.setHSL(hue, 1.0, 0.5);
        this.playerLight.intensity = 2 + audioData.bass * 2; // Further reduced to show psychedelic details

        // Update Spectrum Border
        if (this.spectrumBorder) {
            this.spectrumBorder.update(this.clock.getElapsedTime(), audioData);
        }

        // Camera Rotation (Disorienting effect)
        this.camera.rotation.z = gameState.rotation;

        // Update Tunnel
        this.tunnel.update(audioData, gameState.speed);

        // Update Obstacles & Particles
        this.obstacleManager.update(deltaTime, audioData, gameState.speed);
        this.particleSystem.update(deltaTime, audioData, gameState.speed);

        // Subtle Audio-Reactive Post-Processing
        // Bass -> Gentle bloom pulse (minimal for clarity)
        // DECAY LOGIC for "Juice"
        if (this.bloom.intensity > 0.8) {
            this.bloom.intensity *= 0.9; // Fast decay
        } else {
            this.bloom.intensity = 0.8 + audioData.bass * 1.2; // Base level
        }

        // Highs -> Chromatic Aberration Glitch
        const baseGlitch = audioData.high * 0.01;
        if (this.chromaticAberration.offset.x > baseGlitch) {
            const current = this.chromaticAberration.offset.x * 0.9; // Decay
            this.chromaticAberration.offset.set(current, current);
        } else {
            this.chromaticAberration.offset.set(baseGlitch, baseGlitch);
        }

        // Camera Shake / Movement
        let shakeX = 0;
        let shakeY = 0;
        if (this.cameraShake > 0) {
            shakeX = (Math.random() - 0.5) * this.cameraShake;
            shakeY = (Math.random() - 0.5) * this.cameraShake;
            this.cameraShake *= 0.9; // Decay
        }

        this.camera.position.x = gameState.playerX * 0.3 + shakeX;
        this.camera.position.y = gameState.playerY * 0.3 + shakeY;

        // Rotate camera slightly with the tunnel for disorientation
        if (gameState.rotation) {
            this.camera.rotation.z = Math.sin(this.clock.getElapsedTime() * 0.5) * 0.2 + (gameState.playerX * -0.05);
        }

        // Removed Audio Shake (Explosive) to reduce foreground distraction

        // Dynamic Bloom
        // Accessing bloom effect from composer passes is tricky without reference,
        // but we can just assume it's the last pass for now or store it.
        // For simplicity, let's just rely on the shader intensity.

        // Render
        this.composer.render();
    }

    checkCollisions(radius = 1.0) {
        // Use coreMesh for collision to avoid beam/rays triggering it
        return this.obstacleManager.checkCollision(this.coreMesh, radius);
    }

    triggerCollectionEffect(obstacle) {
        // 1. Particle Explosion
        const obsPos = new THREE.Vector3();
        obstacle.mesh.getWorldPosition(obsPos);
        const color = obstacle.type === 'blue' ? 0x00ffff : 0xff0044;
        this.particleSystem.triggerExplosion(obsPos, color);

        // 2. Screen Shake / Glitch (Chromatic Aberration)
        // Spike the offset, it will decay in render loop (we need to add decay logic there)
        this.chromaticAberration.offset.set(0.05, 0.05); // BIG glitch

        // 3. Bloom Flash
        this.bloom.intensity = 3.0; // BLINDING flash

        // 4. Camera Shake (add to a shake timer/magnitude)
        this.cameraShake = 0.5;

        // 5. Data Absorption Effect (2D UI)
        this.createAbsorptionEffect(obsPos, obstacle.type === 'blue' ? '#00ffff' : '#ff0044');
    }

    triggerWinSequence() {
        // Dramatic finale when player completes the level
        console.log("triggerWinSequence() called");

        // 1. MASSIVE Bloom for "warp speed" effect
        this.bloom.intensity = 5.0;

        // 2. Extreme Chromatic Aberration for psychedelic effect
        this.chromaticAberration.offset.set(0.1, 0.1);

        // 3. Camera shake
        this.cameraShake = 1.0;

        // The rest of the animation will happen via the speed increase in GameLogic
        // which will make the tunnel/obstacles fly by faster (warp speed)
    }


    createAbsorptionEffect(worldPos, color) {
        // Project world position to screen coordinates
        const vector = worldPos.clone();
        vector.project(this.camera);

        const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-(vector.y * 0.5) + 0.5) * window.innerHeight;

        const scoreEl = document.getElementById('score-display');
        const uiLayer = document.getElementById('ui-layer');

        if (!scoreEl || !uiLayer) return;

        const rect = scoreEl.getBoundingClientRect();
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        // OPTIMIZATION: Reduced count further for performance
        const particleCount = 15;
        const fragment = document.createDocumentFragment();
        const particles = [];

        for (let i = 0; i < particleCount; i++) {
            const el = document.createElement('div');
            el.innerText = Math.random() > 0.5 ? '1' : '0';

            el.style.position = 'absolute';
            el.style.color = color;
            el.style.fontFamily = "'Rajdhani', monospace";
            el.style.fontWeight = '900';

            // Large sizes
            const size = 2.0 + Math.random() * 3.0;
            el.style.fontSize = `${size}rem`;

            // OPTIMIZATION: Simpler shadow (fewer layers)
            el.style.textShadow = `0 0 20px ${color}`;

            el.style.left = `${x}px`;
            el.style.top = `${y}px`;
            el.style.pointerEvents = 'none';
            el.style.zIndex = '1000';

            // OPTIMIZATION: Hardware acceleration hint
            el.style.willChange = 'transform, opacity';

            const spreadX = (Math.random() - 0.5) * 600;
            const spreadY = (Math.random() - 0.5) * 600;
            const rotation = (Math.random() - 0.5) * 720;

            el.style.transform = `translate(-50%, -50%) scale(0.2) rotate(0deg)`;
            el.style.opacity = '1';

            // VISIBILITY: Slower transitions for better tracking
            el.style.transition = `
                transform 1.2s cubic-bezier(0.1, 0.9, 0.2, 1), 
                opacity 1.2s ease, 
                left 1.2s cubic-bezier(0.5, 0, 0.2, 1), 
                top 1.2s cubic-bezier(0.5, 0, 0.2, 1)
            `;

            // Store animation data
            particles.push({ el, spreadX, spreadY, rotation });
            fragment.appendChild(el);
        }

        // Batch append
        uiLayer.appendChild(fragment);

        // Force reflow once
        uiLayer.offsetHeight;

        // Single animation trigger
        requestAnimationFrame(() => {
            particles.forEach(p => {
                // Explode
                p.el.style.transform = `translate(-50%, -50%) translate(${p.spreadX}px, ${p.spreadY}px) scale(1.5) rotate(${p.rotation}deg)`;

                // Suck in
                setTimeout(() => {
                    if (p.el.parentNode) {
                        p.el.style.left = `${targetX}px`;
                        p.el.style.top = `${targetY}px`;
                        // VISIBILITY: Keep them larger (scale 0.4) and opaque (opacity 0.8)
                        p.el.style.transform = `translate(-50%, -50%) scale(0.4) rotate(${p.rotation + 360}deg)`;
                        p.el.style.opacity = '0.8';
                    }
                }, 300); // Longer hang time

                // Cleanup
                setTimeout(() => {
                    if (p.el.parentNode) p.el.remove();
                }, 1400);
            });

            // Pulse score (once)
            setTimeout(() => {
                // VISIBILITY: Pulse with the specific COLOR
                scoreEl.style.transform = 'scale(2.0)';
                scoreEl.style.textShadow = `0 0 50px ${color}, 0 0 20px ${color}`; // Intense colored glow
                scoreEl.style.color = color; // Change text color to match

                setTimeout(() => {
                    scoreEl.style.transform = 'scale(1)';
                    scoreEl.style.textShadow = '0 0 10px rgba(255, 255, 255, 0.5)';
                    scoreEl.style.color = '#ffffff';
                }, 300);
            }, 1200); // Synced with arrival
        });
    }

    getGameCoordinates(clientX, clientY) {
        // Normalize coordinates to -1 to 1
        const mouse = new THREE.Vector2();
        mouse.x = (clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(clientY / window.innerHeight) * 2 + 1;

        // Unproject to get a point in world space
        const vector = new THREE.Vector3(mouse.x, mouse.y, 0.5);
        vector.unproject(this.camera);

        // Calculate direction from camera to this point
        const dir = vector.sub(this.camera.position).normalize();

        // Find intersection with z=0 plane (where player is)
        // Ray: P = Origin + t * Dir
        // We want P.z = 0
        // 0 = Origin.z + t * Dir.z
        // t = -Origin.z / Dir.z

        const distance = -this.camera.position.z / dir.z;
        const pos = this.camera.position.clone().add(dir.multiplyScalar(distance));

        return { x: pos.x, y: pos.y };
    }
}
