
import * as THREE from 'three';

export class Tunnel {
    constructor(scene) {
        this.scene = scene;

        // Create DataTexture for waveform
        const dataSize = 256;
        this.waveData = new Float32Array(dataSize);
        this.waveTexture = new THREE.DataTexture(this.waveData, dataSize, 1, THREE.RedFormat, THREE.FloatType);
        this.waveTexture.needsUpdate = true;

        this.uniforms = {
            uTime: { value: 0 },
            uBass: { value: 0 },
            uMid: { value: 0 },
            uHigh: { value: 0 },
            uSpeed: { value: 0 },
            uRotation: { value: 0 },
            uShockwave: { value: 0 },
            uWaveform: { value: this.waveTexture } // Bind texture
        };

        this.mesh = this.createTunnel();
        this.scene.add(this.mesh);

        this.wireframeMesh = this.createWireframeTunnel();
        this.scene.add(this.wireframeMesh);
    }

    createTunnel() {
        // Inner Liquid Tunnel - LARGER for more presence
        const geometry = new THREE.CylinderGeometry(15, 15, 100, 128, 128, true); // Increased from 10 to 15
        geometry.rotateX(-Math.PI / 2);

        const vertexShader = `
            varying vec2 vUv;
            varying vec3 vPos;
            uniform float uTime;
            uniform float uBass;
            uniform float uMid;
            uniform float uSpeed;
            uniform float uRotation;
            uniform float uShockwave;
            uniform sampler2D uWaveform;

            // Simplex noise function (simplified)
            vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
            vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
            vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }
            float snoise(vec2 v) {
                const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
                vec2 i  = floor(v + dot(v, C.yy) );
                vec2 x0 = v - i + dot(i, C.xx);
                vec2 i1;
                i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
                vec4 x12 = x0.xyxy + C.xxzz;
                x12.xy -= i1;
                i = mod289(i);
                vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
                vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
                m = m*m ;
                return 105.0 * dot( m*m, vec3( dot(p.x,x0), dot(p.y,x12.xy), dot(p.z,x12.zw) ) );
            }

            void main() {
                vUv = uv;
                vPos = position;
                
                vec3 pos = position;
                
                // Rotation logic
                float c = cos(uRotation);
                float s = sin(uRotation);
                float x = pos.x;
                float y = pos.y;
                pos.x = x * c - y * s;
                pos.y = x * s + y * c;

                // EXTREME WIREFRAME VORTEX LOGIC
                
                // 1. Spiral Coordinate System
                float angle = vUv.x * 6.28318;
                float twist = vUv.y * 20.0 + uTime * 4.0; // Fast twist
                float spiralAngle = angle + twist;
                
                // 2. Waveform Sampling
                // Wrap waveform around the spiral
                float waveIndex = fract(spiralAngle / 6.28318);
                float waveVal = texture2D(uWaveform, vec2(waveIndex, 0.0)).r;
                
                // 3. UNCAPPED DISPLACEMENT
                // Base radius - larger for more impressive visuals
                float r = 12.0; // Increased from 8.0 
                
                // Audio reactivity - AMPLIFIED
                float bassKick = uBass * uBass * 50.0; // Increased from 30.0 for more dramatic pulses
                float waveKick = waveVal * (15.0 + bassKick); // Increased from 10.0
                
                r += waveKick;
                
                // 4. Jitter/Glitch on high frequencies - MORE INTENSE
                float jitter = snoise(vec2(pos.z * 0.5, uTime * 20.0)) * uHigh * 3.5; // Increased from 2.0
                r += jitter;

                // 5. Apply to position
                pos.x = cos(angle) * r;
                pos.y = sin(angle) * r;

                gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
            }
        `;

        const fragmentShader = `
            varying vec2 vUv;
            varying vec3 vPos;
            uniform float uTime;
            uniform float uBass;
            uniform float uMid;
            uniform float uHigh;
            uniform float uSpeed;
            uniform float uShockwave;
            uniform sampler2D uWaveform;

            void main() {
                // Re-calculate spiral for coloring
                float angle = vUv.x * 6.28318;
                float twist = vUv.y * 20.0 + uTime * 4.0;
                float spiralAngle = angle + twist;
                float waveIndex = fract(spiralAngle / 6.28318);
                
                // Sample waveform
                float waveVal = texture2D(uWaveform, vec2(waveIndex, 0.0)).r;
                
                // WIREFRAME GENERATION
                // We use UVs to draw lines. 
                // vUv.x is around the tube, vUv.y is along the tube.
                
                // 1. Longitudinal Lines (The Spiral) - BRIGHTER
                float lineX = step(0.9, fract(vUv.x * 32.0)); // 32 lines around
                
                // 2. Latitudinal Lines (The Rings)
                // Move them with speed
                float lineY = step(0.95, fract(vUv.y * 20.0 + uTime * uSpeed * 5.0));
                
                // 3. Oscilloscope Trace (The Waveform itself)
                // We draw a line where the spiral angle matches the waveform value
                // This creates a "ribbon" of the waveform
                float waveLine = 1.0 - smoothstep(0.0, 0.1, abs(waveVal));
                
                // COLOR PALETTE: NEON CYBERPUNK
                vec3 black = vec3(0.0);
                vec3 cyan = vec3(0.0, 1.0, 1.0);
                vec3 magenta = vec3(1.0, 0.0, 1.0);
                vec3 white = vec3(1.0);
                
                vec3 color = black;
                
                // Base Grid - MUCH BRIGHTER
                color += cyan * lineX * 1.2; // Increased from 0.5
                color += magenta * lineY * 1.2; // Increased from 0.5
                
                // Intense Waveform Glow - EVEN MORE INTENSE
                // Mix cyan and magenta based on wave value
                vec3 waveColor = mix(cyan, magenta, abs(waveVal) * 2.0);
                color += waveColor * waveLine * (4.0 + uBass * 8.0); // Increased from 2.0+bass*5.0
                
                // Intersections glow white - SUPER BRIGHT
                color += white * lineX * lineY * (2.0 + uHigh * 15.0); // Increased intensity
                
                // Shockwave Flash (Invert colors)
                if (uShockwave > 0.1) {
                    color = vec3(1.0) - color;
                }

                // Distance Fog (Sharp dropoff to black)
                float fog = smoothstep(90.0, 40.0, abs(vPos.z));
                
                gl_FragColor = vec4(color * fog, 1.0);
            }
        `;

        const material = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: vertexShader,
            fragmentShader: fragmentShader,
            side: THREE.BackSide,
            wireframe: false
        });

        return new THREE.Mesh(geometry, material);
    }

    createWireframeTunnel() {
        // Outer Wireframe Cage - LARGER and BRIGHTER
        const geometry = new THREE.CylinderGeometry(16.5, 16.5, 100, 16, 32, true); // 1.1x larger than inner
        geometry.rotateX(-Math.PI / 2);

        const material = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            wireframe: true,
            transparent: true,
            opacity: 0.15 // Increased from 0.05 for more visibility
        });

        return new THREE.Mesh(geometry, material);
    }

    update(audioData, speed) {
        this.uniforms.uTime.value += 0.01;
        this.uniforms.uBass.value = audioData.bass;
        this.uniforms.uMid.value = audioData.mid;
        this.uniforms.uHigh.value = audioData.high;
        this.uniforms.uSpeed.value = speed;

        // Update Waveform Texture
        if (audioData.waveform) {
            // Copy waveform data to texture
            for (let i = 0; i < 256; i++) {
                this.waveData[i] = audioData.waveform[i];
            }
            this.waveTexture.needsUpdate = true;
        }

        // Shockwave logic (trigger on bass hit)
        if (audioData.bass > 0.5) {
            this.uniforms.uShockwave.value = 0.5;
        } else {
            this.uniforms.uShockwave.value *= 0.9; // Decay
        }

        // Rotate tunnel FASTER for more dynamic motion
        this.uniforms.uRotation.value += 0.015 + (speed * 0.02); // Increased from 0.005

        // Sync wireframe rotation
        this.wireframeMesh.rotation.z = this.uniforms.uRotation.value;
        this.wireframeMesh.position.z = (this.uniforms.uTime.value * 10) % 10; // Parallax effect
    }
}

