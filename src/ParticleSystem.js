
import * as THREE from 'three';

export class ParticleSystem {
    constructor(scene) {
        this.scene = scene;
        this.particles = null;
        this.count = 1000;
        this.init();
    }

    init() {
        this.particles = [];
        this.count = 600; // Reduced from 1200 so obstacles stand out more

        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(this.count * 3);

        for (let i = 0; i < this.count; i++) {
            this.resetParticle(i, positions, true);
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        this.material = new THREE.PointsMaterial({
            color: 0xffaa00, // Gold/Orange base - distinct from obstacles
            size: 0.2,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending
        });

        this.mesh = new THREE.Points(geometry, this.material);
        this.scene.add(this.mesh);

        // EXPLOSION SYSTEM
        this.explosions = [];
        this.explosionGeo = new THREE.BufferGeometry();
        this.explosionCount = 1000; // Max particles for explosions
        this.explosionPositions = new Float32Array(this.explosionCount * 3);
        this.explosionColors = new Float32Array(this.explosionCount * 3);
        this.explosionSizes = new Float32Array(this.explosionCount);

        this.explosionGeo.setAttribute('position', new THREE.BufferAttribute(this.explosionPositions, 3));
        this.explosionGeo.setAttribute('color', new THREE.BufferAttribute(this.explosionColors, 3));
        this.explosionGeo.setAttribute('size', new THREE.BufferAttribute(this.explosionSizes, 1));

        // Shader material for explosions to handle size and color per particle
        this.explosionMat = new THREE.ShaderMaterial({
            uniforms: {
                pointTexture: { value: new THREE.TextureLoader().load('https://threejs.org/examples/textures/sprites/spark1.png') }
            },
            vertexShader: `
                attribute float size;
                attribute vec3 color;
                varying vec3 vColor;
                void main() {
                    vColor = color;
                    vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
                    gl_PointSize = size * ( 300.0 / -mvPosition.z );
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform sampler2D pointTexture;
                varying vec3 vColor;
                void main() {
                    gl_FragColor = vec4( vColor, 1.0 );
                    gl_FragColor = gl_FragColor * texture2D( pointTexture, gl_PointCoord );
                }
            `,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            transparent: true
        });

        this.explosionMesh = new THREE.Points(this.explosionGeo, this.explosionMat);
        this.scene.add(this.explosionMesh);

        // Initialize explosion particles off-screen
        for (let i = 0; i < this.explosionCount; i++) {
            this.explosionPositions[i * 3] = 9999;
            this.explosionSizes[i] = 0;
        }
    }

    resetParticle(index, positions, initial = false) {
        positions[index * 3] = (Math.random() - 0.5) * 20; // x
        positions[index * 3 + 1] = (Math.random() - 0.5) * 20; // y
        positions[index * 3 + 2] = initial ? (Math.random() - 0.5) * 100 - 50 : -100; // z
    }

    triggerExplosion(position, colorHex) {
        const color = new THREE.Color(colorHex);
        const particleCount = 50; // Particles per explosion

        // Find available particles
        let spawned = 0;
        for (let i = 0; i < this.explosionCount; i++) {
            if (this.explosionSizes[i] <= 0) { // Inactive particle
                this.explosionPositions[i * 3] = position.x;
                this.explosionPositions[i * 3 + 1] = position.y;
                this.explosionPositions[i * 3 + 2] = position.z;

                this.explosionColors[i * 3] = color.r;
                this.explosionColors[i * 3 + 1] = color.g;
                this.explosionColors[i * 3 + 2] = color.b;

                this.explosionSizes[i] = Math.random() * 0.5 + 0.2;

                // Velocity stored in a separate array or object would be better, 
                // but for simplicity let's use a simple expansion in update
                // We'll attach velocity to the 'explosions' array which tracks active bursts?
                // Actually, let's just use a simple particle object approach for the logic
                // and map it to the buffer.

                // Re-thinking: BufferGeometry is fast but complex for dynamic lifetimes.
                // Let's use a hybrid. We'll track active particles in a JS array and update the buffer.
                this.explosions.push({
                    index: i,
                    vx: (Math.random() - 0.5) * 0.5,
                    vy: (Math.random() - 0.5) * 0.5,
                    vz: (Math.random() - 0.5) * 0.5 + 0.5, // Forward momentum
                    life: 1.0
                });

                spawned++;
                if (spawned >= particleCount) break;
            }
        }
    }

    update(deltaTime, audioData, speed) {
        // ... Existing background particle update ...
        const positions = this.mesh.geometry.attributes.position.array;

        for (let i = 0; i < this.count; i++) {
            let z = positions[i * 3 + 2];
            z += (speed * 20 + 10) * deltaTime;
            if (audioData.high > 0.1) {
                positions[i * 3] += (Math.random() - 0.5) * 0.2 * audioData.high;
                positions[i * 3 + 1] += (Math.random() - 0.5) * 0.2 * audioData.high;
            }
            if (z > 5) {
                z = -100;
                positions[i * 3] = (Math.random() - 0.5) * 20;
                positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
            }
            positions[i * 3 + 2] = z;
        }
        this.mesh.geometry.attributes.position.needsUpdate = true;
        this.mesh.material.size = 0.2 + audioData.bass * 0.3;
        this.mesh.material.opacity = 0.4 + audioData.mid * 0.2;
        const hue = 0.08 + audioData.bass * 0.15;
        this.mesh.material.color.setHSL(hue, 1.0, 0.5);

        // UPDATE EXPLOSIONS
        for (let i = this.explosions.length - 1; i >= 0; i--) {
            const p = this.explosions[i];
            p.life -= deltaTime * 1.5; // Fade out speed

            if (p.life <= 0) {
                this.explosionSizes[p.index] = 0; // Hide
                this.explosions.splice(i, 1);
                continue;
            }

            // Move
            this.explosionPositions[p.index * 3] += p.vx;
            this.explosionPositions[p.index * 3 + 1] += p.vy;
            this.explosionPositions[p.index * 3 + 2] += p.vz;

            // Shrink
            this.explosionSizes[p.index] *= 0.95;
        }

        this.explosionGeo.attributes.position.needsUpdate = true;
        this.explosionGeo.attributes.size.needsUpdate = true;
        this.explosionGeo.attributes.color.needsUpdate = true;
    }
}
